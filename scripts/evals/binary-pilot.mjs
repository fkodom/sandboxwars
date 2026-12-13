// Evaluate the actual Worker prompt, bypassing application caching and paid calls by default.
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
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
const cases = [
  ['boat', 'modal', 'rl', 'cost-efficiency'],
  ['e2b', 'vercel', 'short-agents', 'workspace-recovery'],
  ['aws', 'daytona', 'one-shot', 'custom-environments'],
  ['boxd', 'boat', 'long-agents', 'outbound-network-control'],
  ['cloudflare', 'exe', 'long-agents', 'cost-efficiency'],
  ['prime-intellect', 'freestyle', 'short-agents', 'claimed-speed'],
  ['gcp', 'tensorlake', 'one-shot', 'workspace-recovery'],
  ['archil', 'modal', 'one-shot', 'cost-efficiency'],
];
const live = process.argv[2] === 'run';
const dir = '.eval-cache/matrix-' + Date.now();
if (live) {
  if (!process.env.TYPESAFE_API_KEY) throw Error('Set TYPESAFE_API_KEY to run live comparisons');
  await mkdir(dir, { recursive: true });
}
let stable = 0,
  compared = 0;
for (const [a, b, workload, priority] of cases) {
  const request = judge.buildJudgeRequest({
    fighterIds: [a, b],
    selection: { workload, priorities: [priority], hardRequirements: [] },
  });
  const local = judge.summarizeJudge(request);
  if (local) {
    console.log(a, b, priority, local.decision.reason, local.winnerFighterId ?? local.winner);
    continue;
  }
  compared++;
  if (!live) {
    console.log(
      a,
      b,
      workload,
      priority,
      JSON.stringify(judge.modelRequest(request)).length,
      'characters',
    );
    continue;
  }
  const picks = [];
  for (let i = 0; i < 2; i++) {
    const res = await fetch('https://api.typesafe.ai/v1/systemone', {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + process.env.TYPESAFE_API_KEY,
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify(judge.modelRequest(request)),
    });
    if (!res.ok) throw Error('TypeSafe HTTP ' + res.status);
    const response = judge.validateJudgeResponse(await res.json());
    picks.push(judge.summarizeJudge(request, response).winnerFighterId);
    await writeFile(`${dir}/${a}-${b}-${i}.json`, JSON.stringify({ request, response }, null, 2));
    const { providers } = request.state;
    const { criteria } = request.questions.winner;
    [providers.A, providers.B] = [providers.B, providers.A];
    [criteria.A, criteria.B] = [criteria.B, criteria.A];
  }
  console.log(a, b, priority, picks);
  if (picks[0] === picks[1]) stable++;
}
console.log(
  live
    ? `${stable}/${compared} consistent across orders. Results in ${dir}`
    : `${2 * compared} planned requests. No inference performed.`,
);
