import assert from 'node:assert/strict';
import { test } from 'node:test';
import { build } from 'esbuild';
import { roster, Profile } from '../data/schema.ts';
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
const input = {
  fighterIds: ['boat', 'modal'],
  selection: { workload: 'rl', priorities: ['cost-efficiency'], hardRequirements: [] },
};
const make = (selection) =>
  judge.buildJudgeRequest({ ...input, selection: { ...input.selection, ...selection } });
test('one binary question, estimated pricing only for cost, no dossiers', () => {
  const request = make({});
  assert.deepEqual(Object.keys(request.questions), ['winner']);
  assert.deepEqual(Object.keys(request.questions.winner.criteria), ['A', 'B']);
  assert.ok(request.state.providers.A.facts.estimated_monthly_usd);
  assert.equal(request.state.providers.A.facts.startup_claim, undefined);
  const quick = make({ priorities: ['claimed-speed'] });
  assert.equal(quick.state.providers.A.facts.estimated_monthly_usd, undefined);
  assert.ok(quick.state.providers.A.facts.startup_claim);
  assert.deepEqual(request, judge.buildJudgeRequest({ ...input, fighterIds: ['modal', 'boat'] }));
});
test('all matchups have small requests, including combined priorities and every must-have', () => {
  const rules = [
    'hosted',
    'free_tier',
    'self_hosted',
    'byoc',
    'gpu',
    'custom_images',
    'persistent_filesystem',
    'shared_filesystem',
    'memory_snapshot_or_live_resume',
    'egress_allowlist',
    'network_isolation',
    'secrets_management',
    'filesystem_snapshots',
    'exposed_https_service',
  ];
  for (const [i, a] of roster.entries())
    for (const b of roster.slice(i + 1)) {
      const request = judge.buildJudgeRequest({
        fighterIds: [a, b],
        selection: {
          ...input.selection,
          hardRequirements: rules,
          priorities: ['claimed-speed', 'cost-efficiency'],
        },
      });
      assert.ok(Buffer.byteLength(JSON.stringify(request)) < 6000);
      assert.doesNotMatch(JSON.stringify(request), /https:\/\//);
    }
});
test('documented support qualifies across tiers and two failures yield neither', () => {
  for (const [a, b, winner] of [
    [true, true, null],
    [true, false, 'A'],
    [false, true, 'B'],
    [false, false, 'neither'],
  ]) {
    const req = make({
      priorities: ['claimed-speed'],
      hardRequirements: ['memory_snapshot_or_live_resume'],
    });
    req.state.providers.A.facts.memory_snapshots = a;
    req.state.providers.B.facts.memory_snapshots = b;
    assert.equal(judge.summarizeJudge(req)?.winner ?? null, winner);
  }
});
test('strict Jev response validation keeps close calls and rejects invalid choices', () => {
  const answer = {
    type: 'choice',
    choice: 'B',
    confidence: 0.02,
    probabilities: { A: 0.49, B: 0.51 },
  };
  const response = {
    model: judge.MODEL,
    usage: { input_tokens: 42, output_tokens: 15 },
    answers: { winner: answer },
  };
  assert.equal(
    judge.summarizeJudge(
      make({ priorities: ['claimed-speed'] }),
      judge.validateJudgeResponse(response),
    ).winner,
    'B',
  );
  for (const change of [
    { choice: 'A' },
    { choice: 'tie' },
    { probabilities: { A: 0.1, B: 0.2 } },
    { probabilities: { A: 0.2, B: 0.8, C: 0 } },
  ]) {
    assert.throws(() =>
      judge.validateJudgeResponse({ ...response, answers: { winner: { ...answer, ...change } } }),
    );
  }
});
test('profile rejects extra fields, negative fees, invented units and unbounded prose', async () => {
  const { default: p } = await import('../data/matrix/boat.json', { with: { type: 'json' } });
  for (const value of ['partial', 'unknown'])
    assert.equal(
      Profile.safeParse({ ...p, features: { ...p.features, gpu: value } }).success,
      false,
    );
  for (const change of [
    { hourly_rate: 12 },
    { monthly_usd: -1 },
    { granularity: 'week' },
    { plan: 'x'.repeat(101) },
  ]) {
    assert.equal(
      Profile.safeParse({
        ...p,
        pricing: {
          ...p.pricing,
          scenarios: { ...p.pricing.scenarios, rl: { ...p.pricing.scenarios.rl, ...change } },
        },
      }).success,
      false,
    );
  }
});

test('Archil replaces Docker and qualifies for concurrent writable mounts in either corner', () => {
  const selection = { ...input.selection, hardRequirements: ['shared_filesystem'] };
  for (const fighterIds of [
    ['archil', 'vercel'],
    ['vercel', 'archil'],
  ]) {
    const summary = judge.summarizeJudge(judge.buildJudgeRequest({ fighterIds, selection }));
    assert.equal(summary.winnerFighterId, 'archil');
    assert.equal(summary.decision.reason, 'requirements');
    assert.equal(summary.rawWinner, null);
  }
  assert.throws(() => judge.buildJudgeRequest({ fighterIds: ['docker', 'archil'], selection }));
});
test('free tier filters locally and never changes commercial judging for eligible pairs', () => {
  const compare = (fighterIds, hardRequirements = []) =>
    judge.buildJudgeRequest({ fighterIds, selection: { ...input.selection, hardRequirements } });
  for (const id of roster) {
    const packet = compare([id, id === 'boat' ? 'modal' : 'boat']);
    assert.doesNotMatch(
      JSON.stringify(judge.modelRequest(packet).state.providers),
      /free_tier|\bfree\b|trial|one-time|allowance/i,
    );
  }
  for (const [ids, winner] of [
    [['boat', 'vercel'], 'B'],
    [['boat', 'e2b'], 'neither'],
    [['archil', 'boxd'], 'A'],
  ]) {
    const result = judge.summarizeJudge(compare(ids, ['free_tier']));
    assert.equal(result.winner, winner);
    assert.equal(result.rawWinner, null);
  }
  const ids = ['modal', 'vercel'];
  const qualified = compare(ids, ['free_tier']);
  assert.equal(judge.summarizeJudge(qualified).winner, judge.summarizeJudge(compare(ids)).winner);
  assert.deepEqual(judge.modelRequest(qualified), judge.modelRequest(compare(ids)));
  assert.equal(qualified.state.providers.B.plan, 'Pro (iad1)');
  assert.equal(qualified.state.providers.B.facts.estimated_monthly_usd, 2552.01);
});
test('required outbound controls use the matching Boat plan for cost', () => {
  for (const rule of ['network_isolation', 'egress_allowlist']) {
    const { A } = make({ hardRequirements: [rule] }).state.providers;
    assert.equal(A.facts.estimated_monthly_usd, 500);
    assert.equal(A.facts.max_concurrency, 1150);
    assert.match(A.plan, /500/);
  }
  assert.equal(make({ workload: 'one-shot' }).state.providers.A.facts.estimated_monthly_usd, 20);
});

function pricing(
  a,
  b,
  workload = 'one-shot',
  priorities = ['cost-efficiency'],
  hardRequirements = [],
) {
  return judge.buildJudgeRequest(
    { fighterIds: [a, b], selection: { workload, priorities, hardRequirements } },
    '2026-12-12',
  );
}
test('all pairs and all workload costs settle locally in either order', () => {
  const counts = {};
  for (const workload of ['one-shot', 'short-agents', 'long-agents', 'rl']) {
    for (const [i, a] of roster.entries())
      for (const b of roster.slice(i + 1)) {
        const request = pricing(a, b, workload);
        const result = judge.summarizeJudge(request);
        const other = judge.summarizeJudge(judge.reverseJudgeRequest(request));
        assert.equal(result.rawWinner, null);
        assert.equal(
          result.winnerFighterId ?? result.winner,
          other.winnerFighterId ?? other.winner,
        );
        const [x, y] = Object.values(result.providers).map((p) => p.cost.monthly);
        if (x === undefined || y === undefined) assert.equal(result.decision.reason, 'unpriced');
        else if (result.winner === 'tie') assert.ok(Math.max(x, y) <= Math.min(x, y) * 1.05 + 1e-8);
        else assert.equal(result.winner, x < y ? 'A' : 'B');
        counts[result.decision.reason] = (counts[result.decision.reason] ?? 0) + 1;
      }
  }
  console.log('All-pairs cost evaluations', counts);
  assert.equal(
    Object.values(counts).reduce((n, x) => n + x, 0),
    roster.length * (roster.length - 1) * 2,
  );
});
test('house ratings are opt-in, ordered, and cheaper than a Jev call', () => {
  assert.equal(make({}).state.providers.A.facts.vibes_tier, undefined);
  assert.equal(make({}).state.providers.A.facts.shit_talk_penalty, undefined);
  for (const [field, order] of [
    ['vibes_tier', ['boat', 'modal', 'cloudflare', 'vercel', 'daytona', 'aws']],
    ['shit_talk_penalty', ['exe', 'modal', 'boat']],
  ]) {
    for (let i = 1; i < order.length; i++) {
      const request = pricing(order[i - 1], order[i], 'rl', [field]);
      for (const q of [request, judge.reverseJudgeRequest(request)]) {
        const result = judge.summarizeJudge(q);
        assert.equal(result.winnerFighterId, order[i - 1]);
        assert.equal(result.rawWinner, null);
        assert.equal(result.providers.A[field], q.state.providers.A.facts[field]);
      }
    }
  }
  assert.equal(judge.summarizeJudge(pricing('exe', 'archil', 'rl', ['vibes_tier'])).winner, 'tie');
  const both = ['vibes_tier', 'shit_talk_penalty'];
  assert.equal(judge.summarizeJudge(pricing('exe', 'vercel', 'rl', both)).winnerFighterId, 'exe');
  assert.equal(judge.summarizeJudge(make({ priorities: both })), null);
  assert.equal(
    judge.summarizeJudge(
      make({ priorities: ['shit_talk_penalty'], hardRequirements: ['talk_2', 'vibes_S'] }),
    ).winnerFighterId,
    'boat',
  );
  assert.equal(judge.summarizeJudge(make({ hardRequirements: ['talk_0'] })).winner, 'neither');
  for (const hardRequirements of [
    ['talk_1', 'talk_2'],
    ['vibes_S', 'vibes_F'],
  ])
    assert.throws(() => make({ hardRequirements }));
});
test('E2B one-shot regression with network and credentials', () => {
  const wins = [];
  for (const opponent of ['freestyle', 'boxd', 'cloudflare', 'daytona', 'gcp', 'modal', 'vercel']) {
    const request = pricing(
      'e2b',
      opponent,
      'one-shot',
      ['cost-efficiency'],
      ['hosted', 'network_isolation', 'secrets_management'],
    );
    const result = judge.summarizeJudge(request);
    if (result.winnerFighterId === 'e2b') wins.push(opponent);
    assert.equal(result.decision.reason, opponent === 'gcp' ? 'requirements' : 'cost');
  }
  assert.deepEqual(wins, ['freestyle', 'cloudflare', 'gcp', 'vercel']);
});
test('cost tolerance, dominance and tradeoffs use selected priorities', () => {
  const req = pricing('e2b', 'daytona');
  const { A, B } = req.state.providers;
  A.facts.estimated_monthly_usd = 10;
  B.facts.estimated_monthly_usd = 10.5;
  assert.equal(judge.summarizeJudge(req).decision.reason, 'cost-tie');
  B.facts.estimated_monthly_usd = 10.51;
  assert.equal(judge.summarizeJudge(req).winner, 'A');
  const dual = pricing(
    'boat',
    'daytona',
    'short-agents',
    ['cost-efficiency', 'custom-environments'],
    ['network_isolation'],
  );
  assert.equal(judge.summarizeJudge(dual).winnerFighterId, 'daytona');
  dual.state.providers.B.facts.custom_images = false;
  assert.equal(judge.summarizeJudge(dual), null);
  assert.deepEqual(judge.modelRequest(dual).state.providers.A.facts, {
    custom_images: true,
    estimated_monthly_usd: 500,
  });
});

test('zero dollar estimates tie and receipts preserve the reviewed calculation', () => {
  const result = judge.summarizeJudge(pricing('gcp', 'modal'));
  assert.equal(result.winner, 'tie');
  for (const p of Object.values(result.providers)) {
    assert.equal(p.cost.monthly, 0);
    assert.match(p.cost.detail, /\$/);
  }
  const rl = judge.summarizeJudge(pricing('boat', 'tensorlake', 'rl'));
  assert.equal(rl.providers.B.plan, 'Pro');
  assert.equal(rl.providers.B.cost.monthly, 807.08);
  assert.match(rl.providers.B.cost.detail, /0\.042/);
});
