import assert from 'node:assert/strict';
import { test, after, afterEach } from 'node:test';
import { build } from 'esbuild';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
const temp = await mkdtemp(join(tmpdir(), 'arena-api-'));
after(() => rm(temp, { recursive: true, force: true }));
async function bundle(entry, name) {
  const outfile = join(temp, `${name}.mjs`);
  await build({ entryPoints: [entry], outfile, bundle: true, platform: 'node', format: 'esm' });
  return import(pathToFileURL(outfile).href);
}
const api = await bundle('src/arena/api.ts', 'api');
const worker = await bundle('worker/catalog.ts', 'catalog');
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
const key = '12345678-1234-4234-8234-123456789abc';
const input = {
  fighterIds: ['e2b', 'daytona'],
  selection: { workload: 'rl', priorities: ['cost-efficiency'], hardRequirements: [] },
};
const answer = (choice = 'A') => ({
  type: 'choice',
  choice,
  confidence: 1,
  probabilities: { [choice]: 1 },
});
function result() {
  return {
    winner: 'A',
    winnerFighterId: 'daytona',
    rawWinner: answer(),
    providers: {
      A: { fighterId: 'daytona', name: 'Daytona' },
      B: { fighterId: 'e2b', name: 'E2B' },
    },
    requirements: { A: {}, B: {} },
    usage: { input_tokens: 10, output_tokens: 5 },
    cache: {
      key: 'a'.repeat(64),
      hit: false,
      createdAt: '2026-10-03T12:00:00.000Z',
      datasetHash: 'b'.repeat(64),
      promptVersion: 'structured-pair-v2',
      model: 'jev-1.13.0',
      epoch: '1',
    },
    fight: { id: key, createdAt: '2026-10-03T12:00:00.000Z' },
  };
}
test('manual catalog stays aligned with worker choices and providers', () => {
  const real = worker.getCatalog();
  // Tale-of-the-tape facts are server research; the offline fallback omits them.
  assert.ok(real.providers.every((provider) => provider.tape));
  assert.deepEqual(
    api.FALLBACK_CATALOG.providers.map((p) => p.fighterId),
    real.providers.map((p) => p.fighterId),
  );
  for (const field of [
    'workloads',
    'priorities',
    'hardRequirements',
    'maxPriorities',
    'priorityWeights',
  ])
    assert.deepEqual(api.FALLBACK_CATALOG[field], real[field]);
  assert.deepEqual(api.CatalogSchema.parse(real), real);
});
test('catalog forwards cancellation signal and validates successful payload', async () => {
  const controller = new AbortController();
  globalThis.fetch = async (path, init) => {
    assert.equal(path, '/api/catalog');
    assert.equal(init.signal, controller.signal);
    return Response.json(worker.getCatalog());
  };
  assert.equal((await api.getCatalog(controller.signal)).providers.length, 14);
});
test('fight validates input before contacting service', async () => {
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error();
  };
  for (const invalid of [
    { ...input, fighterIds: ['e2b', 'e2b'] },
    { ...input, fighterIds: ['docker', 'modal'] },
    { ...input, selection: { ...input.selection, priorities: [] } },
    { ...input, selection: { ...input.selection, priorities: ['claimed-speed', 'claimed-speed'] } },
    { ...input, selection: { ...input.selection, hardRequirements: ['unknown'] } },
  ])
    await assert.rejects(
      api.submitFight(invalid, key),
      (e) => e instanceof api.ApiError && e.reason === 'invalid-input',
    );
  await assert.rejects(api.submitFight(input, 'not-a-uuid'), (e) => e.reason === 'invalid-input');
  assert.equal(calls, 0);
});
test('fight preserves canonical server sides and sends idempotency key', async () => {
  globalThis.fetch = async (path, init) => {
    assert.equal(path, '/api/fights');
    assert.equal(init.method, 'POST');
    assert.equal(init.headers['Idempotency-Key'], key);
    assert.deepEqual(JSON.parse(init.body), input);
    return Response.json(result());
  };
  const response = await api.submitFight(input, key.toUpperCase());
  assert.equal(response.providers.A.fighterId, 'daytona');
  assert.equal(response.rawWinner.choice, 'A');
});
test('fight rejects wrong fighters, fight id, unknown keys and unsafe evidence URLs', async () => {
  for (const mutate of [
    (r) => {
      r.providers.B.fighterId = 'modal';
    },
    (r) => {
      r.fight.id = '12345678-1234-4234-8234-123456789abd';
    },
    (r) => {
      r.unexpected = true;
    },
    (r) => {
      r.providers.A.sources = ['javascript:alert(1)'];
    },
    (r) => {
      r.requirements.A.gpu = answer('fits');
    },
  ]) {
    const response = result();
    mutate(response);
    globalThis.fetch = async () => Response.json(response);
    await assert.rejects(api.submitFight(input, key), (e) => e.reason === 'invalid-response');
  }
});
test('errors sanitize server messages and preserve rate-limit metadata', async () => {
  globalThis.fetch = async () =>
    Response.json(
      { error: 'secret upstream data <script>' },
      { status: 429, headers: { 'Retry-After': '60' } },
    );
  await assert.rejects(
    api.getCatalog(),
    (e) =>
      e.status === 429 &&
      e.retryAfter === 60 &&
      e.reason === 'rate-limited' &&
      !e.message.includes('secret'),
  );
  globalThis.fetch = async () => Response.json({ error: 'Disabled' }, { status: 404 });
  await assert.rejects(api.getCatalog(), (e) => e.status === 404 && e.reason === 'unavailable');
  globalThis.fetch = async () => Response.json({ error: 'conflict' }, { status: 409 });
  await assert.rejects(api.submitFight(input, key), (e) => e.reason === 'conflict');
});
test('malformed JSON, content type and bounded oversized responses fail safely', async () => {
  for (const response of [
    new Response('{', { headers: { 'Content-Type': 'application/json' } }),
    new Response('<html/>'),
    new Response(' '.repeat(262145), { headers: { 'Content-Type': 'application/json' } }),
  ]) {
    globalThis.fetch = async () => response;
    await assert.rejects(api.getCatalog(), (e) => e.reason === 'invalid-response');
  }
});
test('abort is preserved and network failures receive safe errors', async () => {
  const controller = new AbortController();
  controller.abort();
  globalThis.fetch = async () => {
    throw new DOMException('Aborted', 'AbortError');
  };
  await assert.rejects(api.getCatalog(controller.signal), (e) => e.name === 'AbortError');
  globalThis.fetch = async () => {
    throw new Error('sensitive connection detail');
  };
  await assert.rejects(
    api.getCatalog(),
    (e) => e.reason === 'network' && !e.message.includes('sensitive'),
  );
});
test('interpret validates text and retains unsupported suggestions for review', async () => {
  let called = 0;
  globalThis.fetch = async (path, init) => {
    called++;
    assert.equal(path, '/api/interpret');
    assert.equal(JSON.parse(init.body).text, 'GPU training');
    return Response.json({
      version: 'interpretation-v1',
      status: 'unsupported',
      confirmationRequired: true,
      selection: { workload: null, priorities: [], hardRequirements: ['gpu'] },
      chips: [{ kind: 'hard-requirement', id: 'gpu', label: 'GPU availability', editable: true }],
      unresolved: ['workload'],
      clarification: 'Review selectors',
      unsupported: { originalText: 'GPU training', message: 'Unsupported request' },
      judgments: {},
    });
  };
  await assert.rejects(
    async () => api.interpretText(' '.repeat(5)),
    (e) => e.reason === 'invalid-input',
  );
  await assert.rejects(
    async () => api.interpretText('x'.repeat(2001)),
    (e) => e.reason === 'invalid-input',
  );
  assert.equal(called, 0);
  assert.equal((await api.interpretText(' GPU training ')).status, 'unsupported');
  assert.equal(called, 1);
});

test('real matrix packets and verdicts satisfy the browser contract', async () => {
  const judge = await bundle('worker/judge.ts', 'judge');
  const ids = Object.keys(worker.PROVIDERS);
  for (const [i, id] of ids.entries()) {
    const req = judge.buildJudgeRequest({ ...input, fighterIds: [id, ids[(i + 1) % ids.length]] });
    const summary = judge.summarizeJudge(req, {
      answers: { winner: answer() },
      usage: result().usage,
    });
    const parsed = api.FightResultSchema.parse({ ...result(), ...summary });
    assert.ok(parsed.providers.A.sources.length);
    api.CaseFileSchema.parse({ fightId: key, datasetHash: worker.DATASET_HASH, ...req.state });
  }
});
test('ready interpretations require valid resolved selections', async () => {
  const interpretation = await bundle('worker/interpret.ts', 'interpret');
  const questions = interpretation.buildQuestions();
  const answers = Object.fromEntries(
    Object.entries(questions).map(([id, question]) => {
      const choice =
        id === 'workload'
          ? 'rl'
          : id === 'coverage'
            ? 'supported'
            : id === 'priority:cost-efficiency'
              ? 'yes'
              : 'no';
      return [
        id,
        {
          type: 'choice',
          choice,
          confidence: 1,
          probabilities: Object.fromEntries(
            Object.keys(question.criteria).map((option) => [option, option === choice ? 1 : 0]),
          ),
        },
      ];
    }),
  );
  const ready = interpretation.composeInterpretation('CPU rollouts with cost efficiency', answers);
  assert.equal(ready.status, 'ready');
  assert.deepEqual(api.InterpretationSchema.parse(ready), ready);
  for (const mutate of [
    (value) => {
      value.selection.priorities = [];
    },
    (value) => {
      value.selection.priorities = ['cost-efficiency', 'claimed-speed', 'workspace-recovery'];
    },
    (value) => {
      value.selection.workload = null;
    },
    (value) => {
      value.unresolved = ['workload'];
    },
    (value) => {
      value.unsupported = { originalText: 'request', message: 'Unsupported' };
    },
  ]) {
    const malformed = structuredClone(ready);
    mutate(malformed);
    globalThis.fetch = async () => Response.json(malformed);
    await assert.rejects(
      api.interpretText('request'),
      (error) => error.reason === 'invalid-response',
    );
    // Suggestions remain reviewable when the worker explicitly requests clarification.
    malformed.status = 'needs-clarification';
    assert.equal(api.InterpretationSchema.safeParse(malformed).success, true);
  }
});

test('fight requirements must exactly match both requested provider sides', async () => {
  const request = { ...input, selection: { ...input.selection, hardRequirements: ['gpu'] } };
  const valid = result();
  valid.requirements = { A: { gpu: { choice: 'uncertain' } }, B: { gpu: { choice: 'fits' } } };
  globalThis.fetch = async () => Response.json(valid);
  assert.deepEqual((await api.submitFight(request, key)).requirements, valid.requirements);
  for (const mutate of [
    (value) => {
      delete value.requirements.A.gpu;
    },
    (value) => {
      delete value.requirements.B.gpu;
    },
    (value) => {
      value.requirements.A.hosted = answer('fits');
    },
    (value) => {
      value.requirements.B = { hosted: answer('fits') };
    },
  ]) {
    const malformed = structuredClone(valid);
    mutate(malformed);
    globalThis.fetch = async () => Response.json(malformed);
    await assert.rejects(
      api.submitFight(request, key),
      (error) => error.reason === 'invalid-response',
    );
  }
});
test('shared fights validate ids, map missing fights and reject mismatched records', async () => {
  await assert.rejects(api.getFight('not-a-uuid'), (e) => e.reason === 'invalid-input');
  globalThis.fetch = async () => Response.json({ error: 'Not found' }, { status: 404 });
  await assert.rejects(api.getFight(key), (e) => e.reason === 'not-found');
  globalThis.fetch = async (path) => {
    assert.equal(path, `/api/fights/${key}`);
    return Response.json({ input, result: result() });
  };
  assert.equal((await api.getFight(key)).result.fight.id, key);
  const other = '12345678-1234-4234-8234-000000000000';
  globalThis.fetch = async () => Response.json({ input, result: result() });
  await assert.rejects(api.getFight(other), (e) => e.reason === 'invalid-response');
});
test('case files map retired research', async () => {
  globalThis.fetch = async () => Response.json({ error: 'retired' }, { status: 410 });
  await assert.rejects(api.getCaseFile(key), (e) => e.reason === 'gone');
});
