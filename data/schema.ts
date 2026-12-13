import { z } from 'zod';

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

const positive = z.number().positive();
const money = z.number().nonnegative();
const shape = z.strictObject({ cpu: positive, gib: positive, hour: positive });
const common = {
  monthly: money.describe('Monthly plan charge, before usage'),
  included: money.optional().describe('Usage credit purchased with the plan'),
  plan: short.optional(),
  max_hours: positive.optional(),
  max_concurrency: z.int().positive().optional(),
  minimum_seconds: positive.optional(),
  increment_seconds: positive.optional(),
  expires: z.iso.date().optional(),
  per_run: money.optional(),
};
const Rate = z.union([
  z.strictObject({ unavailable: short }),
  z.strictObject({ ...common, unit: shape }),
  z.strictObject({ ...common, sizes: z.array(shape).min(1) }),
  z
    .strictObject({
      ...common,
      cpu_hour: money,
      active: z.boolean().optional(),
      cpu_floor: z.number().min(0).max(1).optional(),
      gib_hour: money.optional(),
      gb_hour: money.optional(),
      memory_minimum_seconds: positive.optional(),
      disk_gib_hour: money.optional(),
      disk_gb_hour: money.optional(),
      minimum_disk_gib: positive.optional(),
      minimum_disk_gb: positive.optional(),
      gb_per_cpu: positive.optional(),
      cpu_options: z.array(positive).min(1).optional(),
      included_cpu_hours: money.optional(),
      included_gib_hours: money.optional(),
      included_disk_hours: money.optional(),
    })
    .refine(
      (r) => (r.gib_hour === undefined) !== (r.gb_hour === undefined),
      'Specify exactly one RAM rate',
    )
    .refine(
      (r) => r.disk_gib_hour === undefined || r.disk_gb_hour === undefined,
      'Use one disk unit',
    )
    .refine(
      (r) => !!r.cpu_options === !!r.gb_per_cpu && (!r.gb_per_cpu || r.gb_hour !== undefined),
      'CPU options require GB per CPU and a decimal GB rate',
    )
    .refine(
      (r) => r.included_gib_hours === undefined || r.gib_hour !== undefined,
      'GiB allowance requires a GiB rate',
    )
    .refine(
      (r) => r.minimum_disk_gb === undefined || r.disk_gb_hour !== undefined,
      'GB minimum requires GB disk pricing',
    )
    .refine(
      (r) => r.minimum_disk_gib === undefined || r.disk_gib_hour !== undefined,
      'GiB minimum requires GiB disk pricing',
    )
    .refine((r) => r.cpu_floor === undefined || r.active, 'CPU floor requires active billing'),
]);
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
  billing: z.strictObject({
    checked_at: z.iso.date(),
    sources: z.array(z.url({ protocol: /^https$/ })).min(1),
    note: z.string().trim().min(1).max(800),
    currency: z.enum(['USD', 'EUR']),
    base: Rate,
    network: Rate.optional(),
    long: Rate.optional(),
    rl: Rate.optional(),
  }),
  startup_claim: short,
  evidence: Evidence,
});
export type Profile = z.infer<typeof Profile>;
