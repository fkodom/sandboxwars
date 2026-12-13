import benchmarks from './benchmarks.json' with { type: 'json' };
import type { Profile } from './schema';
import type { Selection } from './contract';

export function assumptions(workload: Selection['workload']) {
  const { runs, cpu, gib, seconds } = benchmarks.workloads[workload];
  return `${runs.toLocaleString('en-US')} × ${seconds < 60 ? seconds + 's' : seconds / 60 + ' min'} · ${cpu} vCPU at ${benchmarks.active_fraction * 100}% · ${gib} GiB RAM · ${benchmarks.disk_gib} GiB temporary disk`;
}

export function estimate(p: Profile, s: Selection, date: string) {
  const { pricing, limits } = p;
  const override = pricing.overrides?.find(({ any_of }) =>
    any_of.some((rule) => s.hardRequirements.includes(rule)),
  );
  const price = (override ?? pricing).scenarios[s.workload];
  const unavailable = (reason: string) => ({
    plan: p.plan,
    concurrency: undefined,
    duration: undefined,
    facts: { cost_unavailable: reason },
  });
  if (pricing.benchmark_version !== benchmarks.version) return unavailable('Benchmark has changed');
  if (pricing.expires && date > pricing.expires)
    return unavailable('Rates expired on ' + pricing.expires);
  if ('unavailable' in price) return unavailable(price.unavailable);
  const { cpu, gib, seconds, runs } = benchmarks.workloads[s.workload];
  const duration = price.max_hours ?? limits.max_session_hours;
  const concurrency = price.max_concurrency ?? limits.max_concurrency;
  if (typeof duration === 'number' && seconds > duration * 3600)
    return unavailable('Session exceeds plan limit');
  if (typeof concurrency === 'number' && runs * seconds > concurrency * 30 * 86400)
    return unavailable('Monthly runs exceed concurrency limit');
  if (
    (typeof limits.max_vcpu === 'number' && cpu > limits.max_vcpu) ||
    (typeof limits.max_memory_gib === 'number' && gib > limits.max_memory_gib)
  )
    return unavailable('Workload exceeds machine limits');
  return {
    plan: price.plan,
    concurrency,
    duration,
    facts: {
      estimated_monthly_usd: price.monthly_usd,
      calculation: price.calculation,
    },
  };
}
