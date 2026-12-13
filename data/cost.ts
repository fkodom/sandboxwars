import benchmarks from './benchmarks.json' with { type: 'json' };
import type { Profile } from './schema';
import type { Selection } from './contract';

const GB = 2 ** 30 / 1e9;
const cents = (n: number) => Math.round(n * 100) / 100;
export function assumptions(workload: Selection['workload']) {
  const { runs, cpu, gib, seconds } = benchmarks.workloads[workload];
  return `${runs.toLocaleString('en-US')} × ${seconds < 60 ? seconds + 's' : seconds / 60 + ' min'} · ${cpu} vCPU at ${benchmarks.active_fraction * 100}% · ${gib} GiB RAM · ${benchmarks.disk_gib} GiB temporary disk`;
}

export function estimate(p: Profile, s: Selection, date: string) {
  const b = p.billing;
  const network = s.hardRequirements.some(
    (k) => k === 'network_isolation' || k === 'egress_allowlist',
  );
  const r =
    (network && b.network) ||
    (s.workload === 'long-agents' && b.long) ||
    (s.workload === 'rl' && b.rl) ||
    b.base;
  const { cpu, gib, seconds, runs } = benchmarks.workloads[s.workload];
  const plan = ('plan' in r && r.plan) || p.plan;
  const unavailable = (reason: string) => ({
    plan,
    concurrency: undefined,
    duration: undefined,
    facts: { cost_unavailable: reason },
  });
  if ('unavailable' in r) return unavailable(r.unavailable);
  if (r.expires && date > r.expires) return unavailable('Rates expired on ' + r.expires);
  const limits = p.limits;
  const duration = r.max_hours ?? limits.max_session_hours;
  const concurrency = r.max_concurrency ?? limits.max_concurrency;
  if (typeof duration === 'number' && seconds > duration * 3600)
    return unavailable('Session exceeds plan limit');
  if (typeof concurrency === 'number' && runs * seconds > concurrency * 30 * 86400)
    return unavailable('Monthly runs exceed concurrency limit');
  if (
    (typeof limits.max_vcpu === 'number' && cpu > limits.max_vcpu) ||
    (typeof limits.max_memory_gib === 'number' && gib > limits.max_memory_gib)
  )
    return unavailable('Workload exceeds machine limits');
  const step = r.increment_seconds ?? 1;
  const billed = Math.ceil(Math.max(seconds, r.minimum_seconds ?? 0) / step) * step;
  const hours = (billed * runs) / 3600;
  let usage = 0;
  if ('unit' in r) {
    const units = Math.ceil(Math.max(cpu / r.unit.cpu, gib / r.unit.gib));
    usage = units * r.unit.hour * hours;
  } else if ('sizes' in r) {
    const fits = r.sizes.filter((m) => m.cpu >= cpu && m.gib >= gib);
    if (!fits.length) return unavailable('No published machine fits');
    usage = Math.min(...fits.map((m) => m.hour)) * hours;
  } else {
    const active = r.active ? Math.max(r.cpu_floor ?? 0, benchmarks.active_fraction) : 1;
    let ram = r.gb_hour !== undefined ? gib * GB : gib;
    let allocated = cpu;
    if (r.cpu_options && r.gb_per_cpu) {
      allocated = Math.min(...r.cpu_options.filter((v) => v >= cpu && v * r.gb_per_cpu! >= ram));
      if (!Number.isFinite(allocated)) return unavailable('No published machine fits');
      ram = allocated * r.gb_per_cpu;
    }
    const disk =
      r.disk_gb_hour !== undefined
        ? Math.max(benchmarks.disk_gib * GB, r.minimum_disk_gb ?? 0)
        : Math.max(benchmarks.disk_gib, r.minimum_disk_gib ?? 0);
    const cpuHours = (r.active ? cpu : allocated) * active * hours;
    const memoryHours = (Math.max(billed, r.memory_minimum_seconds ?? 0) * runs) / 3600;
    usage =
      Math.max(0, cpuHours - (r.included_cpu_hours ?? 0)) * r.cpu_hour +
      Math.max(0, ram * memoryHours - (r.included_gib_hours ?? 0)) * (r.gib_hour ?? r.gb_hour!) +
      Math.max(0, disk * hours - (r.included_disk_hours ?? 0)) *
        (r.disk_gib_hour ?? r.disk_gb_hour ?? 0);
  }
  usage += runs * (r.per_run ?? 0);
  const fx = b.currency === 'EUR' ? benchmarks.fx.usd_per_eur : 1;
  const total = r.monthly + Math.max(0, usage - (r.included ?? 0));
  return {
    plan,
    concurrency,
    duration,
    facts: {
      estimated_monthly_usd: cents(total * fx),
      monthly_minimum_usd: cents(r.monthly * fx),
      metered_usd: cents(usage * fx),
      included_usd: cents((r.included ?? 0) * fx),
    },
  };
}
