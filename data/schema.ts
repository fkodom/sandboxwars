import { z } from 'zod';
import benchmarks from './benchmarks.json' with { type: 'json' };

export const roster = [
  'freestyle',
  'daytona',
  'e2b',
  'tensorlake',
  'vercel',
  'modal',
  'cloudflare',
  'boxd',
  'prime-intellect',
  'archil',
  'boat',
  'aws',
  'gcp',
  'exe',
] as const;
const feature = z.boolean();
const limit = z.union([z.number().positive(), z.enum(['unknown', 'unlimited'])]);
const short = z.string().trim().min(1).max(100);
export const Evidence = z.strictObject({
  checked_at: z.iso.date(),
  sources: z
    .array(
      z.strictObject({
        url: z.url({ protocol: /^https$/ }),
        fields: z.array(short).min(1),
        note: z.string().min(1).max(350),
      }),
    )
    .min(1),
});

export const HARD_REQUIREMENTS = {
  hosted: 'Hosted service',
  free_tier:
    'Ongoing free sandbox usage, including recurring allowances. Trials and one-time credits do not qualify.',
  self_hosted: 'Self-hosted deployment',
  byoc: 'Bring your own cloud',
  gpu: 'GPU availability',
  custom_images: 'Custom container images',
  shared_filesystem:
    'Concurrent writable mounts of the same volume across sandboxes, including explicit sync',
  persistent_filesystem: 'Persistent filesystem',
  memory_snapshot_or_live_resume: 'Process memory snapshot or live resume',
  egress_allowlist: 'Outbound network allowlist',
  network_isolation: 'Disable outbound network access',
  secrets_management:
    'Secrets management: give sandboxed code or its outbound requests managed credentials; brokering that injects credentials without placing them in the sandbox counts',
  filesystem_snapshots:
    'Filesystem snapshots: save and restore or clone files; process memory is not required',
  exposed_https_service: 'Expose an HTTPS service running inside the sandbox to external clients',
} as const;

const quote = z.union([
  z.strictObject({ unavailable: z.string().trim().min(1).max(300) }),
  z.strictObject({
    monthly_usd: z.number().nonnegative().multipleOf(0.01),
    plan: short,
    calculation: z.string().trim().min(1).max(500),
    max_hours: z.number().positive().optional(),
    max_concurrency: z.int().positive().optional(),
  }),
]);
const scenarios = z.strictObject({
  'one-shot': quote,
  'short-agents': quote,
  'long-agents': quote,
  rl: quote,
});
const trigger = z
  .enum(Object.keys(HARD_REQUIREMENTS) as (keyof typeof HARD_REQUIREMENTS)[])
  .exclude(['free_tier']);
export const Profile = z.strictObject({
  $schema: z.literal('../provider.schema.json').optional(),
  id: z
    .string()
    .regex(/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/)
    .max(48),
  product: short,
  plan: short,
  features: z.strictObject({
    hosted: feature,
    free_tier: feature,
    self_hosted: feature,
    byoc: feature,
    gpu: feature,
    custom_images: feature,
    persistent_filesystem: feature,
    shared_filesystem: feature,
    filesystem_snapshots: feature,
    memory_snapshots: feature,
    pause_resume: feature,
    network_isolation: feature,
    egress_allowlist: feature,
    exposed_https_service: feature,
    secrets_management: feature,
  }),
  limits: z.strictObject({
    max_session_hours: limit,
    max_concurrency: limit,
    max_vcpu: limit,
    max_memory_gib: limit,
  }),
  pricing: z.strictObject({
    currency: z.literal('USD'),
    benchmark_version: z.literal(benchmarks.version),
    checked_at: z.iso.date(),
    expires: z.iso.date().optional(),
    sources: z.array(z.url({ protocol: /^https$/ })).min(1),
    scenarios,
    overrides: z
      .array(
        z.strictObject({
          any_of: z.array(trigger).min(1),
          scenarios,
        }),
      )
      .optional(),
  }),
  startup_claim: short,
  evidence: Evidence,
});
export type Profile = z.infer<typeof Profile>;
