import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { build } from 'esbuild';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Bundle dependencies so tests exercise the actual Hono entry point without live services.
const compiled = await mkdtemp(join(tmpdir(), 'sandboxwars-worker-test-'));
after(() => rm(compiled, { recursive: true, force: true }));
await build({
  entryPoints: ['worker/index.ts', 'worker/interpret.ts', 'worker/catalog.ts'],
  outdir: compiled,
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'silent',
});
await writeFile(join(compiled, 'package.json'), '{"type":"module"}');
const api = await import(pathToFileURL(join(compiled, 'interpret.js')).href);
const worker = (await import(pathToFileURL(join(compiled, 'index.js')).href)).default;
const catalog = await import(pathToFileURL(join(compiled, 'catalog.js')).href);

function payload(overrides = {}) {
  const answers = Object.fromEntries(
    Object.entries(api.buildQuestions()).map(([id, question]) => {
      const choice =
        overrides[id] ??
        (id === 'workload'
          ? 'rl'
          : id === 'coverage'
            ? 'supported'
            : ['priority:cost-efficiency', 'priority:claimed-speed'].includes(id)
              ? 'yes'
              : 'no');
      return [
        id,
        {
          type: 'choice',
          choice,
          confidence: 1,
          probabilities: Object.fromEntries(
            Object.keys(question.criteria).map((option) => [option, Number(option === choice)]),
          ),
        },
      ];
    }),
  );
  return { model: api.MODEL, answers, usage: { input_tokens: 300, output_tokens: 100 } };
}
function request({
  method = 'POST',
  body = JSON.stringify({ text: 'RL, cost efficient and fast' }),
  headers = {},
  ip = '203.0.113.5',
} = {}) {
  return new Request('https://sandboxwars.dev/api/interpret', {
    method,
    ...(method === 'GET' || method === 'HEAD' ? {} : { body }),
    headers: {
      'Content-Type': 'application/json',
      ...(ip === null ? {} : { 'CF-Connecting-IP': ip }),
      ...headers,
    },
    ...(body instanceof ReadableStream ? { duplex: 'half' } : {}),
  });
}
function harness({
  enabled = 'true',
  success = true,
  output = payload(),
  upstreamStatus = 200,
  secret = 'test-only-key',
  dailyLimit = '100',
} = {}) {
  const calls = { limits: [], inference: [] };
  const usage = { count: 0 };
  const env = {
    INTERPRET_ENABLED: enabled,
    TYPESAFE_API_KEY: secret,
    JEV_DAILY_LIMIT: dailyLimit,
    // Minimal D1 stand-in for the daily allowance upsert.
    EVALUATIONS_DB: {
      prepare: () => ({
        bind: () => ({
          all: async () => ({ results: [{ count: ++usage.count }] }),
        }),
      }),
    },
    INTERPRET_RATE_LIMITER: {
      async limit(value) {
        calls.limits.push(value);
        return { success };
      },
    },
  };
  const transport = async (url, options) => {
    assert.equal(options.redirect, 'manual');
    calls.inference.push({ url, options });
    return Response.json(output, { status: upstreamStatus });
  };
  return {
    calls,
    usage,
    env,
    transport,
    run: (input) => api.interpret(input ?? request(), env, transport),
  };
}

test('Worker selector vocabulary stays aligned with catalog', () => {
  assert.deepEqual(Object.keys(api.WORKLOADS), Object.keys(catalog.WORKLOADS));
  assert.deepEqual(Object.keys(api.PRIORITIES), Object.keys(catalog.PRIORITIES));
  assert.deepEqual(Object.keys(api.HARD_REQUIREMENTS), Object.keys(catalog.HARD_REQUIREMENTS));

  assert('filesystem_snapshots' in api.HARD_REQUIREMENTS);
  assert('exposed_https_service' in api.HARD_REQUIREMENTS);
  assert.equal(api.PRIORITIES['claimed-speed'], catalog.PRIORITIES['claimed-speed']);
});
test('disabled route preserves API404 and makes zero binding/inference calls', async () => {
  const h = harness({ enabled: 'false' });
  assert.equal((await h.run()).status, 404);
  assert.equal((await worker.fetch(request(), h.env)).status, 404);
  assert.equal(
    (await worker.fetch(new Request('https://sandboxwars.dev/api/other'), h.env)).status,
    404,
  );
  assert.deepEqual(h.calls, { limits: [], inference: [] });
});
test('existing GET/HEAD health and method behavior are preserved', async () => {
  const env = harness().env;
  const health = await worker.fetch(new Request('https://sandboxwars.dev/api/health'), env);
  assert.deepEqual(await health.json(), { status: 'ok', service: 'sandboxwars' });
  assert.equal(health.headers.get('Cache-Control'), 'no-store');
  const head = await worker.fetch(
    new Request('https://sandboxwars.dev/api/health', { method: 'HEAD' }),
    env,
  );
  assert.equal(await head.text(), '');
  assert.equal(
    (await worker.fetch(new Request('https://sandboxwars.dev/api/health', { method: 'POST' }), env))
      .status,
    405,
  );
});
test('accepted request consumes one allowance and sends one bounded pinned-model request', async () => {
  const h = harness();
  const response = await h.run();
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.equal(body.status, 'ready');
  assert.equal(body.confirmationRequired, true);
  assert.deepEqual(body.selection, {
    workload: 'rl',
    priorities: ['cost-efficiency', 'claimed-speed'],
    hardRequirements: [],
  });
  assert.equal(body.chips.length, 3);
  assert.ok(body.chips.every((chip) => chip.editable));
  assert.deepEqual(h.calls.limits, [{ key: 'sandboxwars:jev:203.0.113.5' }]);
  assert.equal(h.calls.inference.length, 1);
  const call = h.calls.inference[0];
  assert.equal(call.url, 'https://api.typesafe.ai/v1/systemone');
  const sent = JSON.parse(call.options.body);
  assert.equal(sent.model, api.MODEL);
  assert.equal(Object.keys(sent.questions).length, 21);
  assert.deepEqual(Object.keys(sent.state), [
    'requestText',
    'supportedPriorities',
    'supportedHardRequirements',
  ]);
});
test('rate-limit denial makes zero inference calls and carries retry hint', async () => {
  const h = harness({ success: false });
  const response = await h.run();
  assert.equal(response.status, 429);
  assert.equal(response.headers.get('Retry-After'), '60');
  assert.equal(h.calls.limits.length, 1);
  assert.equal(h.calls.inference.length, 0);
});
test('missing IP and client identity overrides fail closed before quota', async () => {
  const h = harness();
  assert.equal(
    (
      await h.run(
        request({
          ip: null,
          headers: { 'X-Forwarded-For': '203.0.113.5', 'X-Test-IP': '203.0.113.5' },
        }),
      )
    ).status,
    503,
  );
  assert.equal((await h.run(request({ ip: '203.0.113.5, 203.0.113.6' }))).status, 503);
  assert.deepEqual(h.calls, { limits: [], inference: [] });
});
test('missing secret or failed binding makes zero inference calls', async () => {
  const absent = harness({ secret: '' });
  assert.equal((await absent.run()).status, 503);
  assert.equal(absent.calls.limits.length, 0);
  const h = harness();
  h.env.INTERPRET_RATE_LIMITER.limit = async () => {
    throw Error('binding unavailable');
  };
  assert.equal((await h.run()).status, 503);
  assert.equal(h.calls.inference.length, 0);
});
test('method, content type, malformed JSON/schema/length fail before quota', async () => {
  for (const [input, status] of [
    [request({ method: 'GET' }), 405],
    [request({ headers: { 'Content-Type': 'text/plain' } }), 415],
    [request({ body: '{' }), 400],
    [request({ body: 'null' }), 400],
    [request({ body: '[]' }), 400],
    [request({ body: JSON.stringify({ text: '   ' }) }), 400],
    [request({ body: JSON.stringify({ text: 22 }) }), 400],
    [request({ body: JSON.stringify({ text: 'ok', identity: 'public override' }) }), 400],
    [request({ body: JSON.stringify({ text: 'x'.repeat(api.MAX_TEXT_LENGTH + 1) }) }), 400],
    [request({ headers: { 'Content-Length': '9000' } }), 413],
  ]) {
    const h = harness();
    assert.equal((await h.run(input)).status, status);
    assert.deepEqual(h.calls, { limits: [], inference: [] });
  }
});
test('actual streamed bytes bound cannot be bypassed by missing/false length, including multibyte', async () => {
  for (const headers of [{}, { 'Content-Length': '1' }]) {
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(JSON.stringify({ text: '🙂'.repeat(2100) })));
        controller.close();
      },
    });
    const h = harness();
    assert.equal((await h.run(request({ body, headers }))).status, 413);
    assert.deepEqual(h.calls, { limits: [], inference: [] });
  }
});
test('supported hard requirement produces an editable typed chip', async () => {
  const h = harness({ output: payload({ 'requirement:custom_images': 'yes' }) });
  const body = await (await h.run()).json();
  assert.deepEqual(body.selection.hardRequirements, ['custom_images']);
  assert.ok(
    body.chips.some((chip) => chip.kind === 'hard-requirement' && chip.id === 'custom_images'),
  );
});
test('ambiguous workload stays null; no fallback workload/priority invented', async () => {
  const output = payload({
    workload: 'ambiguous',
    'priority:cost-efficiency': 'no',
    'priority:claimed-speed': 'no',
  });
  const body = await (await harness({ output }).run()).json();
  assert.equal(body.status, 'needs-clarification');
  assert.equal(body.selection.workload, null);
  assert.deepEqual(body.selection.priorities, []);
  assert.ok(body.unresolved.includes('workload'));
  assert.ok(body.unresolved.includes('priorities'));
});
test('low probability/confidence choices stay unresolved', async () => {
  const output = payload();
  output.answers.workload.confidence = 0.5;
  const body = await (await harness({ output }).run()).json();
  assert.equal(body.selection.workload, null);
  assert.equal(body.status, 'needs-clarification');
});
test('unsupported conditions keep original text visible and block ready', async () => {
  const h = harness({ output: payload({ coverage: 'unsupported' }) });
  const text = 'RL cheap and fast but HIPAA and 128 GB memory required';
  const body = await (await h.run(request({ body: JSON.stringify({ text }) }))).json();
  assert.equal(body.status, 'unsupported');
  assert.equal(body.unsupported.originalText, text);
});
test('more than two priorities is unsupported without silently dropping any', async () => {
  const body = await (
    await harness({ output: payload({ 'priority:workspace-recovery': 'yes' }) }).run()
  ).json();
  assert.equal(body.status, 'unsupported');
  assert.equal(body.selection.priorities.length, 3);
  assert.ok(body.unresolved.includes('priority-count'));
});
test('upstream failures consume quota once, never retry, never leak error details', async () => {
  for (const upstreamStatus of [302, 401, 422, 429, 529]) {
    const h = harness({ upstreamStatus, output: { error: 'test-only-key: private details' } });
    const response = await h.run();
    assert.equal(response.status, 502);
    assert.ok(!(await response.text()).includes('test-only-key'));
    assert.equal(h.calls.limits.length, 1);
    assert.equal(h.calls.inference.length, 1);
  }
});
test('malformed upstream model, keys, options, distributions, usage and confidence rejected', async () => {
  const mutate = [
    (output) => {
      output.model = 'jev-latest';
    },
    (output) => {
      delete output.answers.coverage;
    },
    (output) => {
      output.answers.extra = output.answers.workload;
    },
    (output) => {
      output.answers.workload.choice = 'invented';
    },
    (output) => {
      output.answers.workload.confidence = NaN;
    },
    (output) => {
      output.answers.workload.probabilities.rl = 0.3;
    },
    (output) => {
      delete output.answers.workload.probabilities.ambiguous;
    },
    (output) => {
      output.answers.workload.probabilities['one-shot'] = 2;
    },
    (output) => {
      output.usage.input_tokens = -1;
    },
    (output) => {
      output.answers.workload.type = 'score';
    },
  ];
  for (const change of mutate) {
    const output = payload();
    change(output);
    const h = harness({ output });
    assert.equal((await h.run()).status, 502);
    assert.equal(h.calls.inference.length, 1);
  }
});
test('oversized or non-JSON upstream response rejected', async () => {
  for (const response of [
    new Response('x'.repeat(65537), { headers: { 'Content-Type': 'application/json' } }),
    new Response('<html>bad</html>'),
  ]) {
    const h = harness();
    assert.equal((await api.interpret(request(), h.env, async () => response)).status, 502);
    assert.equal(h.calls.limits.length, 1);
  }
});
test('rounded choice distributions remain raw and require feasible exact mass', () => {
  const questions = {
    pick: { type: 'choice', instructions: 'Select', criteria: { a: 'A', b: 'B', c: 'C' } },
  };
  const value = {
    model: api.MODEL,
    usage: { input_tokens: 1, output_tokens: 1 },
    answers: {
      pick: {
        type: 'choice',
        choice: 'a',
        confidence: 0,
        probabilities: { a: 0.33, b: 0.33, c: 0.33 },
      },
    },
  };
  const validated = api.validateResponse(value, questions);
  assert.deepEqual(validated.pick.probabilities, { a: 0.33, b: 0.33, c: 0.33 });
  value.answers.pick.probabilities = { a: 0.3, b: 0.3, c: 0.3 };
  assert.throws(() => api.validateResponse(value, questions), /distribution/);
});
test('timeout aborts the only upstream attempt', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = harness();
  let started;
  const dispatched = new Promise((resolve) => {
    started = resolve;
  });
  let attempts = 0;
  const responsePromise = api.interpret(request(), h.env, async (_url, { signal }) => {
    attempts++;
    started();
    return new Promise((_resolve, reject) =>
      signal.addEventListener('abort', () => reject(Error('aborted')), { once: true }),
    );
  });
  await dispatched;
  t.mock.timers.tick(8001);
  assert.equal((await responsePromise).status, 504);
  assert.equal(attempts, 1);
  assert.equal(h.calls.limits.length, 1);
});

test('equivalent IPv6 identities normalize to the same quota key; invalid IP rejected', async () => {
  const h = harness();
  await h.run(request({ ip: '2001:0db8:0:0:0:0:0:1' }));
  await h.run(request({ ip: '2001:db8::1' }));
  assert.equal(h.calls.limits[0].key, h.calls.limits[1].key);
  for (const ip of ['bad', ':', '999.1.1.1', '01.2.3.4']) {
    const invalid = harness();
    assert.equal((await invalid.run(request({ ip }))).status, 503);
    assert.deepEqual(invalid.calls, { limits: [], inference: [] });
  }
});
test('enabled Worker route dispatches to interpreter with a mocked fetch', async (t) => {
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++;
    return Response.json(payload());
  });
  const h = harness();
  const response = await worker.fetch(request(), h.env);
  assert.equal(response.status, 200);
  assert.equal(calls, 1);
  assert.equal(h.calls.limits.length, 1);
});
