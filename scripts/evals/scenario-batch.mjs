// UI-shaped inputs. Titles only label the report, never the model request.
import { build } from 'esbuild';
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
import { isDeepStrictEqual as same } from 'node:util';
const { outputFiles } = await build({
  entryPoints: ['worker/judge.ts'],
  bundle: true,
  write: false,
  platform: 'node',
  format: 'esm',
});
const judge = await import(
  'data:text/javascript;base64,' + Buffer.from(outputFiles[0].contents).toString('base64')
);
const cost = 'cost-efficiency',
  speed = 'claimed-speed',
  recovery = 'workspace-recovery',
  images = 'custom-environments',
  network = 'outbound-network-control';
const ram = 'memory_snapshot_or_live_resume',
  disk = 'filesystem_snapshots',
  persist = 'persistent_filesystem',
  preview = 'exposed_https_service',
  secrets = 'secrets_management',
  allow = 'egress_allowlist',
  isolate = 'network_isolation',
  custom = 'custom_images';
const scenarios = [
  [
    'Resume a coding agent cheaply',
    'long-agents',
    [cost],
    [ram],
    'e2b:modal e2b:vercel boat:daytona archil:vercel',
  ],
  [
    'Keep a preview alive',
    'long-agents',
    [cost, recovery],
    [preview, persist],
    'exe:boat cloudflare:daytona gcp:vercel e2b:freestyle',
  ],
  [
    'Private enterprise workspace',
    'long-agents',
    [network, cost],
    ['byoc', secrets, allow],
    'e2b:daytona boxd:tensorlake exe:modal aws:gcp',
  ],
  [
    'Recover an interrupted project',
    'long-agents',
    [recovery],
    [disk, ram],
    'e2b:daytona prime-intellect:boxd aws:modal freestyle:boat',
  ],
  [
    'Run a custom GPU notebook',
    'long-agents',
    [cost, images],
    ['gpu', custom],
    'modal:prime-intellect cloudflare:freestyle e2b:daytona tensorlake:modal',
  ],
  [
    'Self-host a coding assistant',
    'long-agents',
    [recovery, network],
    ['self_hosted', persist],
    'boat:e2b boxd:tensorlake modal:vercel boxd:exe',
  ],
  [
    'Fast restricted tool calls',
    'short-agents',
    [speed, network],
    [],
    'cloudflare:vercel e2b:daytona boat:boxd aws:gcp',
  ],
  [
    'Disposable PR previews',
    'short-agents',
    [speed, cost],
    [preview, custom],
    'vercel:cloudflare e2b:modal exe:freestyle gcp:boat',
  ],
  [
    'Restore a repository between jobs',
    'short-agents',
    [recovery],
    [persist],
    'e2b:vercel daytona:boat aws:gcp modal:prime-intellect',
  ],
  [
    'Authenticated browser tasks',
    'short-agents',
    [speed, network],
    [secrets, allow],
    'freestyle:daytona e2b:boxd gcp:exe cloudflare:modal',
  ],
  [
    'Low-cost hosted agents',
    'short-agents',
    [cost],
    ['hosted'],
    'boat:modal tensorlake:vercel aws:cloudflare daytona:exe',
  ],
  [
    'Isolated build workers',
    'short-agents',
    [images, network],
    [isolate, custom],
    'vercel:e2b gcp:e2b aws:tensorlake boxd:daytona',
  ],
  [
    'Cheap CPU rollout forks',
    'rl',
    [cost, recovery],
    [disk],
    'modal:boat prime-intellect:daytona aws:e2b freestyle:tensorlake',
  ],
  [
    'Parallel rollout starts',
    'rl',
    [speed, cost],
    [custom],
    'prime-intellect:freestyle daytona:modal cloudflare:boxd vercel:aws',
  ],
  [
    'Checkpointed simulations',
    'rl',
    [recovery, speed],
    [ram, custom],
    'prime-intellect:modal gcp:daytona boat:vercel e2b:tensorlake',
  ],
  [
    'Private training environments',
    'rl',
    [cost, network],
    ['byoc', isolate],
    'daytona:tensorlake e2b:boxd exe:vercel boat:cloudflare',
  ],
  [
    'Bring a simulator image',
    'rl',
    [images, cost],
    ['hosted'],
    'aws:daytona prime-intellect:boat modal:freestyle gcp:cloudflare',
  ],
  [
    'Restore rollout state',
    'rl',
    [recovery],
    [disk, persist],
    'boxd:aws e2b:freestyle boat:daytona vercel:modal',
  ],
  [
    'One-off data transform',
    'one-shot',
    [cost, speed],
    [],
    'aws:gcp cloudflare:vercel daytona:modal e2b:boat',
  ],
  [
    'Run an untrusted snippet',
    'one-shot',
    [network],
    [isolate],
    'exe:boxd aws:gcp cloudflare:boat freestyle:vercel',
  ],
  [
    'Run a packaged script',
    'one-shot',
    [speed, images],
    [custom],
    'daytona:e2b gcp:modal aws:boxd freestyle:prime-intellect',
  ],
  [
    'One-time GPU inference',
    'one-shot',
    [cost],
    ['gpu'],
    'modal:daytona tensorlake:prime-intellect gcp:e2b cloudflare:aws',
  ],
  [
    'Fetch from a private API',
    'one-shot',
    [network, cost],
    [allow, secrets],
    'aws:boat exe:vercel e2b:cloudflare boxd:modal',
  ],
  [
    'Use a custom toolchain',
    'one-shot',
    [images],
    ['hosted'],
    'aws:daytona aws:modal aws:gcp vercel:cloudflare',
  ],
];
const mode = process.argv[2] ?? 'plan';
assert.ok(['plan', 'run', 'report'].includes(mode));
const dir = process.argv[3] ?? '.eval-cache/scenarios-' + Date.now();
const jobs = [];
for (const [i, [title, workload, priorities, hardRequirements, pairs]] of scenarios.entries()) {
  for (const pair of pairs.split(' ')) {
    const input = {
      fighterIds: pair.split(':'),
      selection: { workload, priorities, hardRequirements },
    };
    const req = judge.buildJudgeRequest(input);
    const local = judge.summarizeJudge(req);
    const { A, B } = req.state.providers;
    const reversed = judge.reverseJudgeRequest(req);
    const other = judge.summarizeJudge(reversed);
    assert.equal(other?.winnerFighterId ?? other?.winner, local?.winnerFighterId ?? local?.winner);
    jobs.push({
      id: i + 1 + '-' + A.fighterId + '-' + B.fighterId,
      title,
      input,
      req,
      reversed,
      local: local?.winnerFighterId ?? local?.winner ?? null,
      equal: same(A.facts, B.facts),
      runs: [],
    });
  }
}
const live = jobs.filter((j) => !j.local);
assert.equal(new Set(jobs.map((j) => judge.canonical(j.req))).size, jobs.length);
console.log({
  cases: jobs.length,
  local: jobs.length - live.length,
  draws: jobs.filter((j) => j.local === 'tie').length,
  features: jobs.filter((j) => judge.summarizeJudge(j.req)?.decision.reason === 'feature').length,
  neither: jobs.filter((j) => j.local === 'neither').length,
  judge: live.length,
  equal: live.filter((j) => j.equal).length,
  plannedCalls: live.length * 3,
});
if (mode === 'plan') process.exit(0);
assert.ok(live.length * 3 <= 240);
if (mode === 'run') {
  assert.ok(process.env.TYPESAFE_API_KEY);
  await mkdir(dir, { recursive: true });
  console.log(dir);
}
for (const pass of [0, 1, 2]) {
  for (const [idx, j] of live.entries()) {
    const request = pass === 2 || pass === idx % 2 ? j.req : j.reversed;
    const file = dir + '/' + j.id + '-' + pass + '.json';
    let record;
    try {
      record = JSON.parse(await readFile(file, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT' || mode !== 'run') throw e;
      const start = Date.now();
      const res = await fetch('https://api.typesafe.ai/v1/systemone', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + process.env.TYPESAFE_API_KEY,
          'Content-Type': 'application/json',
        },
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify(judge.modelRequest(request)),
      });
      if (!res.ok) throw Error('TypeSafe HTTP ' + res.status);
      const response = judge.validateJudgeResponse(await res.json());
      record = {
        request,
        response,
        ms: Date.now() - start,
        dataset: judge.DATASET_HASH,
        version: judge.PROMPT_VERSION,
      };
      await writeFile(file, JSON.stringify(record), { flag: 'wx' });
    }
    assert.deepEqual(record.request, request);
    assert.equal(record.dataset, judge.DATASET_HASH);
    assert.equal(record.version, judge.PROMPT_VERSION);
    const { response, ms } = record;
    const winner = judge.summarizeJudge(
      request,
      judge.validateJudgeResponse(response),
    ).winnerFighterId;
    j.runs[pass === 2 ? 2 : request === j.req ? 0 : 1] = {
      winner,
      ms,
      ...response.usage,
      ...response.answers.winner,
    };
  }
  console.log('Finished pass', pass + 1);
}
await writeFile(
  dir + '/results.json',
  JSON.stringify(
    jobs.map(({ req, reversed, ...job }) => ({ ...job, providers: req.state.providers })),
    null,
    2,
  ),
);
console.log(
  'Stable across orders',
  live.filter((j) => j.runs[0].winner === j.runs[1].winner).length,
  'repeatable',
  live.filter((j) => j.runs[0].winner === j.runs[2].winner).length,
);
