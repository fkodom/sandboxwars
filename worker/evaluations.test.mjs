import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { build } from 'esbuild';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const temporary = await mkdtemp(join(tmpdir(), 'sandboxwars-evaluations-'));
after(() => rm(temporary, { recursive: true, force: true }));
async function bundle(entry, name) {
  const outfile = join(temporary, name + '.mjs');
  await build({ entryPoints: [entry], outfile, bundle: true, platform: 'node', format: 'esm' });
  return import(pathToFileURL(outfile).href);
}
const { evaluate } = await bundle('worker/evaluations.ts', 'evaluations');
const judge = await bundle('worker/judge.ts', 'judge');
const worker = (await bundle('worker/index.ts', 'index')).default;
const input = {
  fighterIds: ['e2b', 'daytona'],
  selection: {
    workload: 'rl',
    priorities: ['cost-efficiency', 'claimed-speed'],
    hardRequirements: [],
  },
};
const normalized = judge.normalizeSelection(input);
function payload(req, choice = 'A') {
  return {
    model: req.model,
    usage: { input_tokens: 100, output_tokens: 30 },
    answers: {
      winner: {
        type: 'choice',
        choice,
        confidence: 1,
        probabilities: { A: Number(choice === 'A'), B: Number(choice === 'B') },
      },
    },
  };
}
async function harness(options = {}) {
  const sqlite = new DatabaseSync(':memory:');
  for (const file of await readdir('migrations'))
    if (file.endsWith('.sql')) sqlite.exec(await readFile('migrations/' + file, 'utf8'));
  const calls = { inference: 0, limits: [], queries: 0 };
  const db = {
    prepare(sql) {
      calls.queries++;
      if (options.storageFailure) throw Error('D1 unavailable');
      let params = [];
      const statement = {
        bind(...values) {
          params = values;
          return statement;
        },
        async raw() {
          return sqlite
            .prepare(sql)
            .all(...params)
            .map((row) => Object.values(row));
        },
        async all() {
          return { success: true, results: sqlite.prepare(sql).all(...params), meta: {} };
        },
        async run() {
          const meta = sqlite.prepare(sql).run(...params);
          return { success: true, results: [], meta };
        },
      };
      return statement;
    },
  };
  const env = {
    API_ENABLED: 'true',
    EVALUATION_CACHE_EPOCH: '1',
    JEV_DAILY_LIMIT: '100',
    EVALUATIONS_DB: db,
    TYPESAFE_API_KEY: 'test-secret',
    INTERPRET_RATE_LIMITER: {
      async limit(v) {
        calls.limits.push(v);
        return { success: options.allowed !== false };
      },
    },
  };
  const transport = async (_url, init) => {
    assert.equal(init.redirect, 'manual');
    calls.inference++;
    if (options.ask) return options.ask(JSON.parse(init.body), calls.inference);
    return Response.json(options.invalid ? { bad: true } : payload(JSON.parse(init.body)), {
      status: options.status ?? 200,
    });
  };
  return {
    env,
    calls,
    sqlite,
    transport,
    run: (value = input, headers = {}) =>
      evaluate(
        new Request('https://sandboxwars.dev/api/evaluations', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '203.0.113.5',
            ...headers,
          },
          body: JSON.stringify(value),
        }),
        env,
        transport,
      ),
  };
}
test('first evaluation persists validated raw request/response; equivalent ordering hits cache without quota', async () => {
  const h = await harness();
  const first = await h.run();
  assert.equal(first.status, 200);
  const a = await first.json();
  assert.equal(a.cache.hit, false);
  const second = await h.run({
    ...input,
    fighterIds: [...input.fighterIds].reverse(),
    selection: { ...input.selection, priorities: [...input.selection.priorities].reverse() },
  });
  assert.equal(second.status, 200);
  const b = await second.json();
  assert.equal(b.cache.hit, true);
  assert.equal(a.cache.key, b.cache.key);

  assert.equal(h.calls.inference, 1);
  assert.equal(h.calls.limits.length, 1);
  assert.match(h.calls.limits[0].key, /sandboxwars:jev:/);
  const row = h.sqlite.prepare('select * from evaluations').get();
  assert.deepEqual(JSON.parse(row.normalized_request), normalized);
  assert.equal(JSON.parse(row.judge_request).model, judge.MODEL);
});
test('epoch and selector changes invalidate', async () => {
  const h = await harness();
  await h.run();
  h.env.EVALUATION_CACHE_EPOCH = '2';
  await h.run();
  await h.run({ ...input, selection: { ...input.selection, workload: 'one-shot' } });
  assert.equal(h.calls.inference, 3);
});
test('storage outage avoids paid inference and invalid persisted response fails closed', async () => {
  const down = await harness({ storageFailure: true });
  assert.equal((await down.run()).status, 503);
  assert.equal(down.calls.inference, 0);
  const h = await harness();
  await h.run();
  h.sqlite.prepare('update evaluations set judge_response=?').run('{"invalid":true}');
  assert.equal((await h.run()).status, 503);
  assert.equal(h.calls.inference, 1);
});
test('invalid/upstream failed responses never populate cache; quota denied does not call upstream', async () => {
  for (const options of [{ invalid: true }, { status: 503 }, { allowed: false }]) {
    const h = await harness(options);
    assert.equal((await h.run()).status, options.allowed === false ? 429 : 502);
    assert.equal(h.sqlite.prepare('select count(*) as n from evaluations').get().n, 0);
    if (options.allowed === false) assert.equal(h.calls.inference, 0);
  }
});
test('persisted normalized input is validated before reuse', async () => {
  const h = await harness();
  await h.run();
  h.sqlite
    .prepare('update evaluations set normalized_request=?')
    .run(JSON.stringify({ ...input, extra: true }));
  assert.equal((await h.run()).status, 503);
  assert.equal(h.calls.inference, 1);
});
test('request validation precedes cache and quota; bounded streams reject oversized bodies', async () => {
  const h = await harness();
  for (const value of [
    { ...input, extra: true },
    { ...input, fighterIds: ['e2b', 'e2b'] },
    { ...input, selection: { ...input.selection, priorities: ['unknown'] } },
  ])
    assert.equal((await h.run(value)).status, 400);
  assert.equal((await h.run(input, { 'Content-Type': 'text/plain' })).status, 415);
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('x'.repeat(8193)));
      c.close();
    },
  });
  const response = await evaluate(
    new Request('https://sandboxwars.dev/api/evaluations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: stream,
      duplex: 'half',
    }),
    h.env,
    h.transport,
  );
  assert.equal(response.status, 413);
  assert.equal(h.calls.queries, 0);
  assert.equal(h.calls.inference, 0);
});
test('Hono preserves health, disabled API and JSON method/not-found responses', async () => {
  const h = await harness();
  for (const path of ['/api/health', '/api/catalog']) {
    const r = await worker.fetch(new Request('https://sandboxwars.dev' + path), h.env);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('Content-Type'), /json/);
  }
  for (const path of ['/api/health', '/api/catalog'])
    assert.equal(
      (await worker.fetch(new Request('https://sandboxwars.dev' + path, { method: 'POST' }), h.env))
        .status,
      405,
    );
  assert.equal(
    (await worker.fetch(new Request('https://sandboxwars.dev/api/evaluations'), h.env)).status,
    405,
  );
  h.env.API_ENABLED = 'false';
  for (const path of ['/api/catalog', '/api/evaluations', '/api/nope'])
    assert.equal(
      (await worker.fetch(new Request('https://sandboxwars.dev' + path), h.env)).status,
      404,
    );
  assert.equal(
    (
      await worker.fetch(
        new Request('https://sandboxwars.dev/api/health', { method: 'HEAD' }),
        h.env,
      )
    ).status,
    200,
  );
});
test('cache key depends on global evidence, model, prompt and epoch', async () => {
  const request = judge.buildJudgeRequest(normalized),
    key = await judge.judgeCacheKey(request, '1');
  assert.notEqual(key, await judge.judgeCacheKey({ ...request, model: 'future-model' }, '1'));
  assert.notEqual(key, await judge.judgeCacheKey(request, '2'));
  assert.notEqual(
    key,
    await judge.judgeCacheKey(
      {
        ...request,
        state: {
          ...request.state,
          scenario: { ...request.state.scenario, workload: 'changed evidence' },
        },
      },
      '1',
    ),
  );
});
test('concurrent misses return the first persisted valid result', async () => {
  const h = await harness();
  let arrivals = 0,
    open;
  const gate = new Promise((resolve) => {
    open = resolve;
  });
  const seen = [];
  const transport = async (_url, init) => {
    seen.push(init.body);
    const slot = ++arrivals;

    if (arrivals === 2) open();
    await gate;
    return Response.json(payload(JSON.parse(init.body), slot === 1 ? 'A' : 'B'));
  };
  const req = () =>
    new Request('https://sandboxwars.dev/api/evaluations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
      body: JSON.stringify(input),
    });
  const [a, b] = await Promise.all([
    evaluate(req(), h.env, transport),
    evaluate(req(), h.env, transport),
  ]);
  assert.equal(a.status, 200);
  assert.equal(b.status, 200);
  assert.equal((await a.json()).winner, (await b.json()).winner);
  assert.ok(arrivals === 2);
  // Every distinct judge request is persisted once, whichever caller got there first.
  const rows = h.sqlite.prepare('select count(*) as n from evaluations').get().n;
  assert.equal(rows, new Set(seen).size);
});
test('timeout cancels the upstream attempts and never caches them', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = await harness();
  let start;
  const started = new Promise((resolve) => {
    start = resolve;
  });
  let attempts = 0;
  const promise = evaluate(
    new Request('https://sandboxwars.dev/api/evaluations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.5' },
      body: JSON.stringify(input),
    }),
    h.env,
    async (_url, { signal }) => {
      if (++attempts === 1) start();
      return new Promise((_resolve, reject) =>
        signal.addEventListener('abort', () => reject(Error('aborted')), { once: true }),
      );
    },
  );
  await started;
  t.mock.timers.tick(8001);
  assert.equal((await promise).status, 504);
  assert.equal(attempts, 1);
  assert.equal(h.sqlite.prepare('select count(*) as n from evaluations').get().n, 0);
});
test('requirements alone decide without credentials, quota or a fabricated model response', async () => {
  const h = await harness();
  delete h.env.TYPESAFE_API_KEY;
  for (const [fighterIds, expected] of [
    [['aws', 'modal'], 'modal'],
    [['aws', 'boat'], 'boat'],
  ]) {
    const res = await h.run({
      fighterIds,
      selection: { ...input.selection, hardRequirements: ['filesystem_snapshots'] },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.rawWinner, null);
    assert.equal(body.winnerFighterId, expected);
    assert.equal(body.decision.reason, 'requirements');
  }
  assert.equal(h.calls.inference, 0);
  assert.equal(h.calls.limits.length, 0);
});
test('daily allowance: cache hits are free; a fresh judgment past the limit waits until UTC midnight', async () => {
  const h = await harness();
  h.env.JEV_DAILY_LIMIT = '1';
  assert.equal((await h.run()).status, 200);
  // Same matchup and card: served from cache, allowance untouched.
  assert.equal((await h.run()).status, 200);
  const usage = () => h.sqlite.prepare('select * from jev_usage').all();
  assert.equal(usage().length, 1);
  assert.equal(usage()[0].count, 1);
  assert.doesNotMatch(JSON.stringify(usage()), /203\.0\.113\.5/);
  const before = h.calls.inference;
  const refused = await h.run({ ...input, fighterIds: ['e2b', 'modal'] });
  assert.equal(refused.status, 429);
  assert.match((await refused.json()).error, /Daily judgment limit/);
  const retryAfter = Number(refused.headers.get('Retry-After'));
  assert.ok(retryAfter > 0 && retryAfter <= 86400);
  assert.equal(h.calls.inference, before);
  // Another visitor has their own allowance.
  const other = await h.run(
    { ...input, fighterIds: ['e2b', 'modal'] },
    {
      'CF-Connecting-IP': '198.51.100.7',
    },
  );
  assert.equal(other.status, 200);
});
test('daily allowance fails closed when the limit is missing or storage fails', async () => {
  const h = await harness();
  delete h.env.JEV_DAILY_LIMIT;
  assert.equal((await h.run()).status, 503);
  assert.equal(h.calls.inference, 0);
});
test('daily cleanup drops past allowances and unreusable cache rows only', async () => {
  const { purgeStaleRows } = await bundle('worker/maintenance.ts', 'maintenance');
  const h = await harness();
  assert.equal((await h.run()).status, 200);
  const now = Date.now();
  const today = new Date(now).toISOString().slice(0, 10);
  const yesterday = new Date(now - 86_400_000).toISOString().slice(0, 10);
  const insertUsage = h.sqlite.prepare(
    'insert into jev_usage (visitor, day, count) values (?, ?, ?)',
  );
  insertUsage.run('old-visitor', yesterday, 5);
  insertUsage.run('today-visitor', today, 2);
  const current = h.sqlite.prepare('select count(*) n from evaluations').get().n;
  const stale = h.sqlite.prepare('select * from evaluations limit 1').get();
  h.sqlite
    .prepare(
      `insert into evaluations (cache_key, normalized_request, judge_request, judge_response,
        dataset_hash, prompt_version, model, cache_epoch, created_at)
       values (?, ?, ?, ?, 'old-dataset', ?, ?, ?, ?)`,
    )
    .run(
      'f'.repeat(64),
      stale.normalized_request,
      stale.judge_request,
      stale.judge_response,
      stale.prompt_version,
      stale.model,
      stale.cache_epoch,
      stale.created_at,
    );
  const result = await purgeStaleRows(h.env, now);
  assert.deepEqual(result, { usage: 1, evaluations: 1 });
  const visitors = h.sqlite.prepare('select visitor from jev_usage').all();
  assert.ok(visitors.some((row) => row.visitor === 'today-visitor'));
  assert.ok(!visitors.some((row) => row.visitor === 'old-visitor'));
  assert.equal(h.sqlite.prepare('select count(*) n from evaluations').get().n, current);
  assert.equal(typeof worker.scheduled, 'function');
});

test('equal facts and single-feature wins bypass Jev, quota and evaluation storage', async () => {
  const h = await harness();
  delete h.env.TYPESAFE_API_KEY;
  for (const [pair, priority, winner, reason, feature] of [
    [['e2b', 'vercel'], 'workspace-recovery', 'tie', 'equal'],
    [['boxd', 'e2b'], 'cost-efficiency', 'boxd', 'cost'],
    [['boat', 'vercel'], 'cost-efficiency', 'vercel', 'requirements'],
    [['aws', 'daytona'], 'custom-environments', 'daytona', 'feature', 'custom_images'],
    [['exe', 'boxd'], 'outbound-network-control', 'boxd', 'feature', 'egress_allowlist'],
  ]) {
    for (const fighterIds of [pair, [...pair].reverse()]) {
      const response = await h.run({
        fighterIds,
        selection: {
          workload: 'one-shot',
          priorities: [priority],
          hardRequirements: reason === 'requirements' ? ['free_tier'] : [],
        },
      });
      assert.equal(response.status, 200);
      const result = await response.json();
      assert.equal(result.winnerFighterId ?? result.winner, winner);
      assert.equal(result.decision.reason, reason);
      assert.equal(result.decision.feature, feature);
      assert.equal(result.rawWinner, null);
      assert.equal(result.usage.input_tokens, 0);
    }
  }
  assert.equal(h.calls.inference, 0);
  assert.equal(h.calls.limits.length, 0);
  assert.equal(h.calls.queries, 0);
});
test('Jev sees differing features and billing context, scorecard retains shared must-haves', async () => {
  const h = await harness();
  const res = await h.run({
    fighterIds: ['e2b', 'modal'],
    selection: {
      workload: 'long-agents',
      priorities: ['claimed-speed', 'cost-efficiency'],
      hardRequirements: ['memory_snapshot_or_live_resume'],
    },
  });
  const result = await res.json();
  assert.equal(result.decision.reason, 'judge');
  assert.equal(result.requirements.A.memory_snapshot_or_live_resume.choice, 'fits');
  const request = JSON.parse(
    h.sqlite.prepare('select judge_request from evaluations').get().judge_request,
  );
  assert.ok(request.state.scenario.requirements.memory_snapshot_or_live_resume);
  for (const p of Object.values(request.state.providers)) {
    assert.deepEqual(Object.keys(p).sort(), ['facts']);
    assert.equal(p.facts.memory_snapshots, undefined);
    assert.equal(p.facts.persistent_filesystem, undefined);
    assert.equal(p.facts.pause_resume, undefined);
    assert.equal(p.facts.idle_compute_billed, undefined);
    assert.ok(p.facts.estimated_monthly_usd);
    assert.equal(p.facts.monthly_minimum_usd, undefined);
  }
  assert.equal(h.calls.inference, 1);
});
test('review uses winning probability, reverses both labels and facts, and caches the complete ruling', async () => {
  for (const [probability, second, reason] of [
    [0.65, 'B', 'judge'],
    [0.64, 'B', 'judge'],
    [0.64, 'A', 'split'],
    [0.5, 'A', 'split'],
  ]) {
    const requests = [];
    const h = await harness({
      ask(req, n) {
        requests.push(req);
        const data = payload(req, n === 1 ? 'A' : second);
        if (n === 1)
          Object.assign(data.answers.winner, {
            probabilities: { A: probability, B: 1 - probability },
            confidence: 2 * probability - 1,
          });
        return Response.json(data);
      },
    });
    const result = await (await h.run()).json();
    const count = probability < 0.65 ? 2 : 1;
    assert.equal(result.decision.reason, reason);
    assert.equal(result.winner, reason === 'split' ? 'insufficient' : 'A');
    assert.equal(result.winnerFighterId, reason === 'split' ? null : normalized.fighterIds[0]);
    assert.deepEqual(result.usage, { input_tokens: 100 * count, output_tokens: 30 * count });
    if (count === 2) {
      for (const [a, b] of [
        ['A', 'B'],
        ['B', 'A'],
      ]) {
        assert.deepEqual(requests[0].state.providers[a], requests[1].state.providers[b]);
        assert.equal(
          requests[0].questions.winner.criteria[a],
          requests[1].questions.winner.criteria[b],
        );
      }
      assert.equal(result.decision.review.choice, second === 'B' ? 'A' : 'B');
      assert.equal(result.decision.review.probabilities[result.decision.review.choice], 1);
    } else assert.equal(result.decision.review, undefined);
    const cached = await (await h.run()).json();
    assert.equal(cached.cache.hit, true);
    assert.deepEqual(cached.decision, result.decision);
    assert.equal(h.calls.inference, count);
    assert.equal(h.calls.limits.length, count);
  }
});
test('a failed review cannot publish or cache a one-sided verdict', async () => {
  const h = await harness({
    ask(req, n) {
      const data = payload(req, 'B');
      data.answers.winner.probabilities = { A: 0.4, B: 0.6 };
      return Response.json(n === 2 ? {} : data);
    },
  });
  assert.equal((await h.run()).status, 502);
  assert.equal(h.sqlite.prepare('select count(*) as n from evaluations').get().n, 0);
  assert.equal((await h.run()).status, 200);
  assert.equal(h.calls.inference, 4);
});
