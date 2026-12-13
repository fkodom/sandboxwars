import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate } from '../data/cost.ts';
import { Profile } from '../data/schema.ts';
import { readFileSync } from 'node:fs';
function quote(id, workload = 'one-shot', rules = [], date = '2026-12-12') {
  const p = JSON.parse(readFileSync('data/matrix/' + id + '.json', 'utf8'));
  return estimate(p, { workload, hardRequirements: rules }, date).facts;
}
test('sanity checks for monthly rates, minimums, units and workload upgrades', () => {
  assert.equal(quote('e2b').estimated_monthly_usd, 0.69);
  assert.equal(quote('e2b', 'long-agents').estimated_monthly_usd, 242.16);
  assert.equal(quote('boxd').estimated_monthly_usd, 0.39);
  assert.equal(quote('daytona').estimated_monthly_usd, 0.48);
  assert.equal(quote('freestyle').estimated_monthly_usd, 50);
  assert.equal(quote('exe', 'long-agents').estimated_monthly_usd, 99);
  assert.equal(quote('boat', 'rl').estimated_monthly_usd, 175);
  assert.equal(quote('boat', 'rl', ['network_isolation']).estimated_monthly_usd, 500);
  assert.equal(quote('vercel').metered_usd, 1.95);
  assert.equal(quote('cloudflare').estimated_monthly_usd, 5);
  assert.ok(quote('gcp', 'long-agents').cost_unavailable);
  assert.ok(quote('aws', 'rl').cost_unavailable);
  assert.match(quote('prime-intellect', 'rl', [], '2026-12-23').cost_unavailable, /expired/);
});
test('round each execution before summing and apply CPU floor, credits, and starts', () => {
  const p = JSON.parse(readFileSync('data/matrix/boxd.json', 'utf8'));
  const rate = {
    monthly: 3,
    included: 1,
    per_run: 0.002,
    active: true,
    cpu_floor: 0.8,
    cpu_hour: 0.12,
    gib_hour: 0.03,
    increment_seconds: 60,
  };
  p.billing = { ...p.billing, currency: 'USD', base: rate };
  assert.equal(
    estimate(p, { workload: 'one-shot', hardRequirements: [] }, '2026-12-12').facts
      .estimated_monthly_usd,
    6.6,
  );
  assert.ok(Profile.safeParse(p).success);
  for (const patch of [
    { gb_hour: 0.3 },
    { cpu_hour: -1 },
    { cpu_floor: 2 },
    { increment_seconds: 0 },
    { unit: { cpu: 1, gib: 2, hour: 0.03 } },
    { cpu_options: [1, 2] },
  ]) {
    assert.equal(
      Profile.safeParse({ ...p, billing: { ...p.billing, base: { ...rate, ...patch } } }).success,
      false,
    );
  }
});
