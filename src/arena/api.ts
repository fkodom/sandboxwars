import { z } from 'zod';
import {
  AnswerSchema,
  FightResponseSchema,
  PacketSchema,
  FightInputSchema,
  SelectionSchema,
  distinct,
  fighterId,
  workload,
  priority,
  requirement,
  WORKLOADS,
  PRIORITIES,
  HARD_REQUIREMENTS,
  MODEL,
  PROMPT_VERSION,
} from '../../data/contract';
import type { FightInput } from '../../data/contract';
export {
  FightInputSchema,
  SelectionSchema,
  WORKLOADS,
  PRIORITIES,
  HARD_REQUIREMENTS,
} from '../../data/contract';
export type { Selection, FightInput, ChoiceAnswer } from '../../data/contract';
const providerChoices = [
  ['freestyle', 'Freestyle VMs', 'Freestyle VMs'],
  ['daytona', 'Daytona Sandboxes', 'Daytona sandboxes'],
  ['e2b', 'E2B Sandbox', 'E2B sandboxes'],
  ['tensorlake', 'Tensorlake Sandboxes', 'Tensorlake Sandboxes'],
  ['vercel', 'Vercel Sandbox', 'Vercel Sandbox'],
  ['modal', 'Modal Sandboxes', 'Modal Sandboxes'],
  ['cloudflare', 'Cloudflare Sandbox SDK', 'Cloudflare Sandbox'],
  ['boxd', 'boxd', 'Boxd'],
  ['prime-intellect', 'Prime Sandboxes', 'Prime Sandboxes'],
  ['archil', 'Archil Sandboxes', 'Archil Sandboxes'],
  ['boat', 'Boat', 'Boat'],
  ['aws', 'Amazon Bedrock AgentCore Code Interpreter', 'AgentCore Code Interpreter'],
  ['gcp', 'Cloud Run sandboxes', 'Cloud Run sandboxes'],
  ['exe', 'exe.dev Standalone VMs', 'exe.dev Standalone VMs'],
];
const exactChoices = (choices: Record<string, string>) =>
  z
    .record(z.string(), z.string())
    .refine(
      (value) =>
        Object.keys(value).length === Object.keys(choices).length &&
        Object.keys(choices).every((k) => Object.hasOwn(value, k)),
    );
const TapeEntrySchema = z.strictObject({ status: z.string(), value: z.string().nullable() });
const TapeSchema = z.strictObject({
  network_isolation: TapeEntrySchema,
  snapshots: TapeEntrySchema,
  gpu_availability: TapeEntrySchema,
  max_session_duration: TapeEntrySchema,
  plan: TapeEntrySchema,
});
export type TapeEntry = z.infer<typeof TapeEntrySchema>;
export const CatalogSchema = z.strictObject({
  datasetHash: z.string().regex(/^[a-f0-9]{64}$/),
  promptVersion: z.string(),
  model: z.string(),
  providers: z
    .array(
      z.strictObject({
        fighterId,
        name: z.string(),
        productScope: z.string(),
        tape: TapeSchema.optional(),
      }),
    )
    .length(providerChoices.length)
    .refine((p) => distinct(p.map((x) => x.fighterId))),
  workloads: exactChoices(WORKLOADS),
  priorities: exactChoices(PRIORITIES),
  hardRequirements: exactChoices(HARD_REQUIREMENTS),
  priorityWeights: z.literal('equal'),
  maxPriorities: z.literal(2),
});
export type Catalog = z.infer<typeof CatalogSchema>;
// Manual preview options only: this value never signals a successful API connection.
export const FALLBACK_CATALOG: Catalog = {
  datasetHash: '0'.repeat(64),
  promptVersion: PROMPT_VERSION,
  model: MODEL,
  providers: providerChoices.map(([fighterId, name, productScope]) => ({
    fighterId,
    name,
    productScope,
  })),
  workloads: WORKLOADS,
  priorities: PRIORITIES,
  hardRequirements: HARD_REQUIREMENTS,
  priorityWeights: 'equal',
  maxPriorities: 2,
};
export const FightResultSchema = FightResponseSchema.strict();
export type FightResult = z.infer<typeof FightResultSchema>;
export const InterpretationSchema = z
  .strictObject({
    version: z.literal('interpretation-v1'),
    status: z.enum(['ready', 'needs-clarification', 'unsupported']),
    confirmationRequired: z.literal(true),
    selection: z.strictObject({
      workload: workload.nullable(),
      priorities: z.array(priority).max(5).refine(distinct),
      hardRequirements: z.array(requirement).max(requirement.options.length).refine(distinct),
    }),
    chips: z.array(
      z.strictObject({
        kind: z.enum(['workload', 'priority', 'hard-requirement']),
        id: z.string(),
        label: z.string(),
        editable: z.literal(true),
      }),
    ),
    unresolved: z.array(z.string()),
    clarification: z.string().nullable(),
    unsupported: z.strictObject({ originalText: z.string(), message: z.string() }).nullable(),
    judgments: z.record(z.string(), AnswerSchema),
  })
  .refine(
    (value) =>
      value.status !== 'ready' ||
      (SelectionSchema.safeParse(value.selection).success &&
        value.unresolved.length === 0 &&
        value.unsupported === null),
    'Ready interpretations must contain a complete, resolved selection',
  );
export type Interpretation = z.infer<typeof InterpretationSchema>;
export type ApiErrorReason =
  | 'invalid-input'
  | 'unavailable'
  | 'rate-limited'
  | 'conflict'
  | 'invalid-response'
  | 'not-found'
  | 'gone'
  | 'network';
export class ApiError extends Error {
  constructor(
    public status: number,
    public reason: ApiErrorReason,
    public retryAfter: number | null = null,
  ) {
    super(
      {
        'invalid-input': 'Check your selections and try again.',
        unavailable: 'The arena service is unavailable.',
        'rate-limited': 'Please wait before trying again.',
        conflict: 'This fight request conflicts with an earlier submission.',
        'invalid-response': 'The arena returned an invalid response.',
        'not-found': 'That fight could not be found.',
        gone: 'The research has been updated since this fight.',
        network: 'Could not reach the arena service.',
      }[reason],
    );
    this.name = 'ApiError';
  }
}
function validate<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new ApiError(0, 'invalid-input');
  return result.data;
}
function retryDelay(value: string | null) {
  if (!value) return null;
  if (/^\d+$/.test(value)) return Math.min(Number(value), 86400);
  const date = Date.parse(value);
  return Number.isFinite(date)
    ? Math.min(86400, Math.max(0, Math.ceil((date - Date.now()) / 1000)))
    : null;
}
async function request<T>(path: string, schema: z.ZodType<T>, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { ...init, credentials: 'same-origin', redirect: 'error' });
  } catch (error) {
    if (init.signal?.aborted || (error instanceof Error && error.name === 'AbortError'))
      throw error;
    throw new ApiError(0, 'network');
  }
  if (!response.ok) {
    await response.body?.cancel();
    throw new ApiError(
      response.status,
      response.status === 429
        ? 'rate-limited'
        : response.status === 409
          ? 'conflict'
          : response.status === 400
            ? 'invalid-input'
            : response.status === 410
              ? 'gone'
              : 'unavailable',
      retryDelay(response.headers.get('Retry-After')),
    );
  }
  try {
    if (
      response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !==
      'application/json'
    )
      throw new Error();
    const reader = response.body?.getReader();
    if (!reader) throw new Error();
    let bytes = 0;
    const chunks: Uint8Array[] = [];
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > 262144) {
          await reader.cancel();
          throw new Error();
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return schema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body)));
  } catch (error) {
    if (init.signal?.aborted || (error instanceof Error && error.name === 'AbortError'))
      throw error;
    throw new ApiError(response.status, 'invalid-response');
  }
}
export function getCatalog(signal?: AbortSignal): Promise<Catalog> {
  return request('/api/catalog', CatalogSchema, { signal });
}
export function interpretText(text: string, signal?: AbortSignal): Promise<Interpretation> {
  const input = validate(z.strictObject({ text: z.string().trim().min(1).max(2000) }), { text });
  return request('/api/interpret', InterpretationSchema, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}
export async function submitFight(
  input: FightInput,
  idempotencyKey: string,
  signal?: AbortSignal,
): Promise<FightResult> {
  const parsed = validate(FightInputSchema, input);
  const key = validate(z.uuid(), idempotencyKey).toLowerCase();
  const result = await request('/api/fights', FightResultSchema, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify(parsed),
  });
  const pair = [...parsed.fighterIds].sort();
  if (
    result.providers.A.fighterId !== pair[0] ||
    result.providers.B.fighterId !== pair[1] ||
    result.fight.id !== key ||
    !(['A', 'B'] as const).every(
      (side) =>
        Object.keys(result.requirements[side]).length ===
          parsed.selection.hardRequirements.length &&
        parsed.selection.hardRequirements.every((id) =>
          Object.hasOwn(result.requirements[side], id),
        ),
    )
  )
    throw new ApiError(200, 'invalid-response');
  return result;
}

const fightPath = (id: string) => `/api/fights/${encodeURIComponent(validate(z.uuid(), id))}`;
export const SharedFightSchema = z.strictObject({
  input: FightInputSchema,
  result: FightResultSchema,
});
export type SharedFight = z.infer<typeof SharedFightSchema>;
// A recorded fight, for shared links. The stored result is shown as-is, never re-judged.
// On these read routes a 404 means the fight is unknown, not that the API is disabled.
const missing = (failure: unknown) =>
  failure instanceof ApiError && failure.status === 404 ? new ApiError(404, 'not-found') : failure;
export async function getFight(id: string, signal?: AbortSignal): Promise<SharedFight> {
  const shared = await request(fightPath(id), SharedFightSchema, { signal }).catch((failure) => {
    throw missing(failure);
  });
  if (shared.result.fight.id !== id.toLowerCase()) throw new ApiError(200, 'invalid-response');
  return shared;
}
export const CaseFileSchema = z.strictObject({
  fightId: z.uuid(),
  datasetHash: z.string(),
  scenario: z.strictObject({
    workload: z.string(),
    priorities: z.record(z.string(), z.string()),
    requirements: z.record(z.string(), z.string()),
    priorityWeights: z.literal('equal'),
  }),
  providers: z.strictObject({ A: PacketSchema, B: PacketSchema }),
});
export type CaseFile = z.infer<typeof CaseFileSchema>;
export type Packet = z.infer<typeof PacketSchema>;
export function getCaseFile(id: string, signal?: AbortSignal): Promise<CaseFile> {
  return request(`${fightPath(id)}/case`, CaseFileSchema, { signal }).catch((failure) => {
    throw missing(failure);
  });
}
