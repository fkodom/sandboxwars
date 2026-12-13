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
  assert.equal(quote('vercel').estimated_monthly_usd, 20);
  assert.equal(quote('cloudflare').estimated_monthly_usd, 5);
  assert.ok(quote('gcp', 'long-agents').cost_unavailable);
  assert.ok(quote('aws', 'rl').cost_unavailable);
  assert.match(quote('prime-intellect', 'rl', [], '2026-12-23').cost_unavailable, /expired/);
});
test('recurring allowances, shared memory and cheaper plans match worked examples', () => {
  assert.equal(quote('modal').estimated_monthly_usd, 0);
  assert.equal(quote('modal', 'short-agents').estimated_monthly_usd, 9.66);
  assert.equal(quote('gcp').estimated_monthly_usd, 0);
  assert.equal(quote('gcp', 'short-agents').estimated_monthly_usd, 31.08);
  assert.equal(quote('freestyle', 'long-agents').estimated_monthly_usd, 60.31);
  assert.equal(quote('freestyle', 'rl').estimated_monthly_usd, 1309.18);
  assert.equal(quote('tensorlake', 'rl').estimated_monthly_usd, 807.08);
});
test('profiles require all four scenarios, current version, USD cents and a calculation or reason', () => {
  const p = JSON.parse(readFileSync('data/matrix/boat.json', 'utf8'));
  const { pricing } = p;
  const valid = (change) => Profile.safeParse({ ...p, pricing: { ...pricing, ...change } }).success;
  assert.ok(valid({}));
  for (const change of [
    { currency: 'EUR' },
    { benchmark_version: 0 },
    { sources: [] },
    { scenarios: {} },
    { overrides: [{ any_of: ['free_tier'], scenarios: pricing.scenarios }] },
    { overrides: [{ any_of: ['not_a_rule'], scenarios: pricing.scenarios }] },
  ])
    assert.equal(valid(change), false);
  for (const patch of [
    { monthly_usd: 0.001 },
    { monthly_usd: -5 },
    { plan: '' },
    { calculation: ' ' },
    { unavailable: 'no' },
  ])
    assert.equal(
      valid({ scenarios: { ...pricing.scenarios, rl: { ...pricing.scenarios.rl, ...patch } } }),
      false,
    );
});
