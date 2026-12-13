import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { testD1 } from './test-d1.mjs';

const temporary = await mkdtemp(join(tmpdir(), 'sandboxwars-fights-'));
after(() => rm(temporary, { recursive: true, force: true }));
async function bundle(entry, name) {
  const outfile = join(temporary, name + '.mjs');
  await build({ entryPoints: [entry], outfile, bundle: true, platform: 'node', format: 'esm' });
  return import(pathToFileURL(outfile).href);
}
const { fight, fightRecord } = await bundle('worker/fights.ts', 'fights');
const { admin } = await bundle('worker/admin.ts', 'admin');
const input = {
  fighterIds: ['e2b', 'daytona'],
  selection: {
    workload: 'rl',
    priorities: ['claimed-speed', 'cost-efficiency'],
    hardRequirements: [],
  },
};
const ids = Array.from(
  { length: 10 },
  (_, i) => `12345678-1234-4234-8234-${String(i).padStart(12, '0')}`,
);
async function harness() {
  const h = await testD1();
  const calls = {
    inference: 0,
    fights: 0,
    paid: 0,
    get queries() {
      return h.calls.queries;
    },
  };
  const env = {
    API_ENABLED: 'true',
    ADMIN_ENABLED: 'true',
    ADMIN_API_KEY: 'test-secret',
    EVALUATION_CACHE_EPOCH: '1',
    JEV_DAILY_LIMIT: '100',
    EVALUATIONS_DB: h.db,
    TYPESAFE_API_KEY: 'test-jev',
    FIGHT_RATE_LIMITER: {
      async limit() {
        calls.fights++;
        return { success: true };
      },
    },
    INTERPRET_RATE_LIMITER: {
      async limit() {
        calls.paid++;
        return { success: true };
      },
    },
  };

  const transport = async (_, init) => {
    calls.inference++;
    const req = JSON.parse(init.body);
    return Response.json({
      model: req.model,
      usage: { input_tokens: 1, output_tokens: 1 },
      answers: {
        winner: { type: 'choice', choice: 'A', confidence: 1, probabilities: { A: 1, B: 0 } },
      },
    });
  };
  const request = (id = ids[0], value = input, headers = {}) =>
    new Request('https://sandboxwars.dev/api/fights', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '203.0.113.5',
        'Idempotency-Key': id,
        ...headers,
      },
      body: JSON.stringify(value),
    });
  const manage = (path, options = {}) =>
    admin.fetch(
      new Request('https://sandboxwars.dev' + path, {
        ...options,
        headers: { Authorization: 'Bearer test-secret', ...options.headers },
      }),
      env,
    );
  return {
    ...h,
    env,
    calls,
    transport,
    request,
    manage,
    run: (id, value, headers) => fight(request(id, value, headers), env, transport),
  };
}

test('fight replays are stable after cache/epoch changes; cached new runs count separately', async () => {
  const h = await harness();
  const first = await h.run();
  assert.equal(first.status, 200);
  const result = await first.json();
  assert.equal(h.calls.queries, 5);
  assert.equal(result.cache.hit, false);
  assert.equal((await h.run(ids[1])).status, 200);
  assert.equal(h.calls.queries, 5 + 3);
  assert.equal(h.sqlite.prepare('select count(*) n from fights').get().n, 2);

  assert.equal(h.calls.inference, 1);
  assert.equal(h.calls.fights, 2);
  h.env.EVALUATION_CACHE_EPOCH = '2';
  h.sqlite.exec('delete from evaluations');
  const retry = await h.run(ids[0], { ...input, fighterIds: [...input.fighterIds].reverse() });
  assert.deepEqual(await retry.json(), result);
  assert.equal(h.calls.inference, 1);
  assert.equal(h.calls.fights, 2);
  const conflict = await h.run(ids[0], {
    ...input,
    selection: { ...input.selection, workload: 'one-shot' },
  });
  assert.equal(conflict.status, 409);
  assert.equal(h.calls.fights, 2);
});

test('malformed inputs never touch storage or quota; new cached fights require quota', async () => {
  const h = await harness();
  assert.equal((await h.run('invalid')).status, 400);
  assert.equal((await h.run(ids[0], { ...input, prompt: 'raw secret' })).status, 400);
  assert.equal(h.calls.queries, 0);
  assert.equal(h.calls.fights, 0);
  await h.run();
  h.env.FIGHT_RATE_LIMITER.limit = async () => ({ success: false });
  assert.equal((await h.run(ids[1])).status, 429);
  assert.equal((await h.run(ids[0])).status, 200);
  assert.equal(h.sqlite.prepare('select count(*) n from fights').get().n, 1);
});

test('simultaneous same key records only one fight; failed inference records none', async () => {
  const h = await harness();
  const responses = await Promise.all([h.run(), h.run()]);
  assert.deepEqual(await responses[0].json(), await responses[1].json());
  assert.equal(h.sqlite.prepare('select count(*) n from fights').get().n, 1);
  const failed = await fight(
    h.request(ids[2], { ...input, selection: { ...input.selection, workload: 'one-shot' } }),
    h.env,
    async () => Response.json({ invalid: true }),
  );
  assert.equal(failed.status, 502);
  assert.equal(h.sqlite.prepare('select count(*) n from fights').get().n, 1);
});

test('admin auth fails closed before storage, including disabled and unconfigured cases', async () => {
  const h = await harness();
  assert.equal((await h.manage('/summary', { headers: { Authorization: '' } })).status, 401);
  assert.equal(
    (await h.manage('/summary', { headers: { Authorization: 'Bearer wrong' } })).status,
    401,
  );
  h.env.ADMIN_API_KEY = '';
  assert.equal((await h.manage('/summary')).status, 503);
  h.env.ADMIN_ENABLED = 'false';
  assert.equal((await h.manage('/summary')).status, 404);
  assert.equal(h.calls.queries, 0);
});

test('summary includes zero fighters and counts ties/inconclusive without losses; cache eviction preserves history', async () => {
  const h = await harness();
  await h.run(ids[0]);
  for (const [offset, winner] of ['tie', 'insufficient', 'neither'].entries()) {
    h.env.EVALUATION_CACHE_EPOCH = String(offset + 2);
    assert.equal((await h.run(ids[offset + 1])).status, 200);
    // Historical non-binary outcomes still contribute to the standings.
    h.sqlite
      .prepare('update fights set outcome=?,winner_fighter_id=null where id=?')
      .run(winner, ids[offset + 1]);
  }
  const response = await h.manage('/summary');
  assert.equal(response.status, 200);
  const summary = await response.json();
  assert.equal(summary.fights, 4);

  assert.equal(summary.evaluations, 4);
  const a = summary.fighters.find((r) => r.fighterId === 'daytona');
  const b = summary.fighters.find((r) => r.fighterId === 'e2b');
  assert.deepEqual(a, { fighterId: 'daytona', wins: 1, losses: 0, ties: 1, inconclusive: 2 });
  assert.deepEqual(b, { fighterId: 'e2b', wins: 0, losses: 1, ties: 1, inconclusive: 2 });
  assert.ok(summary.fighters.some((r) => r.wins + r.losses + r.ties + r.inconclusive === 0));
  const key = h.sqlite.prepare('select cache_key from evaluations limit 1').get().cache_key;
  assert.deepEqual(await (await h.manage('/evaluations/' + key, { method: 'DELETE' })).json(), {
    cacheKey: key,
    deleted: true,
  });
  assert.equal(h.sqlite.prepare('select count(*) n from fights').get().n, 4);
  assert.equal(h.sqlite.prepare('select count(*) n from evaluations').get().n, 3);
});

test('admin pagination is bounded and cursor covers identical timestamps; invalid paths and queries fail', async () => {
  const h = await harness();
  for (const id of ids.slice(0, 3)) await h.run(id);
  h.sqlite.exec("update fights set created_at='2026-10-02T00:00:00.000Z'");
  const first = await (await h.manage('/fights?limit=2')).json();
  assert.equal(first.fights.length, 2);
  assert.ok(first.nextCursor);
  const second = await (await h.manage('/fights?limit=2&cursor=' + first.nextCursor)).json();
  assert.equal(second.fights.length, 1);
  assert.equal(second.nextCursor, null);
  assert.equal(new Set([...first.fights, ...second.fights].map((r) => r.id)).size, 3);
  for (const path of [
    '/fights?limit=101',
    '/fights?cursor=bad',
    '/fights?limit=1&limit=2',
    '/summary?sql=delete',
  ])
    assert.equal((await h.manage(path)).status, 400);
  assert.equal((await h.manage('/evaluations/invalid', { method: 'DELETE' })).status, 400);
  assert.equal((await h.manage('/summary', { method: 'DELETE' })).status, 405);
});

test('a concurrent conflicting idempotency key cannot overwrite its first event', async () => {
  const h = await harness();
  let arrivals = 0,
    release;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const transport = async (...args) => {
    if (++arrivals === 2) release();
    await gate;
    return h.transport(...args);
  };
  const changed = { ...input, selection: { ...input.selection, workload: 'one-shot' } };
  const results = await Promise.all([
    fight(h.request(ids[0]), h.env, transport),
    fight(h.request(ids[0], changed), h.env, transport),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
  assert.equal(h.sqlite.prepare('select count(*) n from fights').get().n, 1);
});

test('bounded streams fail before storage and corrupt snapshots fail without inference', async () => {
  const h = await harness();
  const stream = new ReadableStream({
    start(c) {
      c.enqueue(new TextEncoder().encode('x'.repeat(8193)));
      c.close();
    },
  });
  const response = await fight(
    new Request('https://sandboxwars.dev/api/fights', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': ids[0] },
      body: stream,
      duplex: 'half',
    }),
    h.env,
    h.transport,
  );
  assert.equal(response.status, 413);
  assert.equal(h.calls.queries, 0);
  await h.run();
  h.sqlite.prepare('update fights set response_snapshot=?').run('{"bad":true}');
  assert.equal((await h.run()).status, 503);
  assert.equal(h.calls.inference, 1);
  assert.equal(h.calls.fights, 1);
});

test('recorded fights are readable by id with their exact evidence packet', async () => {
  const h = await harness();
  const recorded = await (await h.run(ids[0])).json();
  const read = (id, view, method = 'GET') =>
    fightRecord(
      new Request(`https://sandboxwars.dev/api/fights/${id}${view === 'case' ? '/case' : ''}`, {
        method,
      }),
      h.env,
      id,
      view,
    );
  const shared = await read(ids[0], 'result');
  assert.equal(shared.status, 200);
  const body = await shared.json();
  assert.deepEqual(body.result, recorded);
  assert.deepEqual(body.input.selection, input.selection);
  assert.deepEqual([...body.input.fighterIds].sort(), [...input.fighterIds].sort());
  const packet = await read(ids[0], 'case');
  assert.equal(packet.status, 200);
  const file = await packet.json();
  assert.equal(file.fightId, ids[0]);
  assert.equal(file.datasetHash, recorded.cache.datasetHash);
  assert.ok(Object.hasOwn(file.scenario.priorities, 'cost-efficiency'));
  for (const side of ['A', 'B']) {
    assert.equal(file.providers[side].fighterId, recorded.providers[side].fighterId);
    assert.ok(file.providers[side].facts.estimated_monthly_usd);
    assert.ok(file.providers[side].facts.startup_claim);
  }
  assert.equal((await read(ids[5], 'result')).status, 404);
  assert.equal((await read('not-a-uuid', 'case')).status, 404);
  assert.equal((await read(ids[0], 'result', 'POST')).status, 405);
  h.sqlite.prepare('update fights set dataset_hash = ? where id = ?').run('old', ids[0]);
  assert.equal((await read(ids[0], 'case')).status, 410);
  assert.equal((await read(ids[0], 'result')).status, 200);
  h.env.API_ENABLED = 'false';
  assert.equal((await read(ids[0], 'result')).status, 404);
});

test('historical links preserve the original verdict after the matrix migration', async () => {
  const h = await harness();
  const { fight: record, cache, usage } = await (await h.run()).json();
  const old = {
    fight: record,
    cache: { ...cache, datasetHash: 'old', promptVersion: 'structured-pair-v2' },
    usage,
    providers: {
      A: { fighterId: 'daytona', name: 'Daytona' },
      B: { fighterId: 'e2b', name: 'E2B' },
    },
    rawWinner: {
      type: 'choice',
      choice: 'A',
      confidence: 0.1,
      probabilities: { A: 0.52, B: 0.48 },
    },
    decision: { reason: 'split', rules: [], orderCheck: 'disagreed' },
    winner: 'insufficient',
    winnerFighterId: null,
    requirements: { A: {}, B: {} },
    supportingEvidence: {},
    requirementConflict: false,
    requirementUncertain: false,
  };
  h.sqlite
    .prepare(
      "update fights set dataset_hash='old',outcome='insufficient',winner_fighter_id=null,response_snapshot=? where id=?",
    )
    .run(JSON.stringify(old), record.id);
  const result = await (await h.run()).json();
  assert.equal(result.winner, old.winner);
  assert.deepEqual(result.rawWinner, old.rawWinner);
  assert.equal(result.decision.reason, 'split');
  assert.equal(h.calls.inference, 1);
});

test('local decisions take only a fight lookup and insert', async () => {
  const h = await harness();
  const response = await h.run(ids[0], {
    ...input,
    selection: { ...input.selection, priorities: ['cost-efficiency'] },
  });
  assert.equal(response.status, 200);
  assert.equal(h.calls.queries, 2);
  assert.equal(h.calls.inference, 0);
});

test('edge cache isolates public results, versions the catalog and never bypasses API gates', async (t) => {
  const { app } = await bundle('worker/index.ts', 'routes');
  const h = await harness();
  const recorded = await (await h.run()).json();
  const entries = new Map();
  const pending = [];
  Object.defineProperty(globalThis, 'caches', {
    configurable: true,
    value: {
      default: {
        async match(url) {
          return entries.get(url)?.clone();
        },
        async put(url, value) {
          entries.set(url, value);
        },
      },
    },
  });
  t.after(() => delete globalThis.caches);
  const get = async (path, method = 'GET') => {
    const res = await app.fetch(
      new Request('https://sandboxwars.dev/api/' + path, { method }),
      h.env,
      {
        waitUntil(p) {
          pending.push(p);
        },
      },
    );
    await Promise.all(pending);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    return res;
  };
  const path = 'fights/' + ids[0];
  const before = h.calls.queries;
  assert.deepEqual((await (await get(path + '?ignored=1')).json()).result, recorded);
  assert.deepEqual((await (await get(path)).json()).result, recorded);
  assert.equal(h.calls.queries, before + 1);
  assert.equal([...entries.values()][0].headers.get('cache-control'), 'public, max-age=86400');
  assert.equal((await get(path, 'POST')).status, 405);
  assert.equal((await get('fights/' + ids[2])).status, 404);
  h.sqlite.prepare("update fights set dataset_hash='old'").run();
  assert.equal((await get(path + '/case')).status, 410);
  assert.equal(entries.size, 1);
  const catalog = await (await get('catalog')).json();
  const catalogKey = [...entries.keys()].find((k) => k.includes('/catalog/'));
  assert.ok(catalogKey.includes(catalog.datasetHash));
  assert.equal(entries.get(catalogKey).headers.get('cache-control'), 'public, max-age=3600');
  h.env.API_ENABLED = 'false';
  assert.equal((await get(path)).status, 404);
  assert.equal((await get('catalog')).status, 404);
  h.env.API_ENABLED = 'true';
  globalThis.caches.default.match = async () => {
    throw Error('offline');
  };
  globalThis.caches.default.put = async () => {
    throw Error('offline');
  };
  assert.deepEqual((await (await get(path)).json()).result, recorded);
});
