import { EvaluationResponseSchema, FightResponseSchema } from '../data/contract';
import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { fights } from './db/schema';
import { evaluate } from './evaluations';
import { BodyLimitError, readBounded, visitorIP } from './http';
import { buildJudgeRequest, canonical, DATASET_HASH, normalizeSelection } from './judge';
import type { NormalizedSelection } from './judge';

export const FightIdSchema = z.uuid().transform((value) => value.toLowerCase());
export const CacheKeySchema = z.string().regex(/^[a-f0-9]{64}$/);
export const FightRowSchema = z.strictObject({
  id: FightIdSchema,
  normalizedRequest: z.string(),
  fighterA: z.string(),
  fighterB: z.string(),
  winnerFighterId: z.string().nullable(),
  outcome: z.enum(['win', 'tie', 'insufficient', 'neither']),
  workload: z.string(),
  cacheKey: CacheKeySchema,
  datasetHash: z.string(),
  responseSnapshot: z.string(),
  createdAt: z.iso.datetime(),
});
const headers = { 'Cache-Control': 'no-store' };
const error = (status: number, message: string, extra = {}) =>
  Response.json({ error: message }, { status, headers: { ...headers, ...extra } });

// A fight is one completed user run; an evaluation is reusable evidence work.
// Persist the response so an idempotent retry remains stable after cache eviction.
export async function fight(
  request: Request,
  env: Env,
  transport: typeof fetch = fetch,
): Promise<Response> {
  if (String(env.API_ENABLED) !== 'true') return error(404, 'Not found');
  if (request.method !== 'POST') return error(405, 'Method not allowed', { Allow: 'POST' });
  if (!z.strictObject({}).safeParse(Object.fromEntries(new URL(request.url).searchParams)).success)
    return error(400, 'Invalid query');
  const identifier = FightIdSchema.safeParse(request.headers.get('Idempotency-Key'));
  if (!identifier.success) return error(400, 'Provide a UUID Idempotency-Key');
  if (
    request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !==
    'application/json'
  )
    return error(415, 'Use application/json');
  const length = request.headers.get('Content-Length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > 8192))
    return error(413, 'Request body too large');
  let normalized: ReturnType<typeof normalizeSelection>;
  try {
    normalized = normalizeSelection(JSON.parse(await readBounded(request.body, 8192)));
  } catch (failure) {
    return error(
      failure instanceof BodyLimitError ? 413 : 400,
      failure instanceof BodyLimitError ? 'Request body too large' : 'Invalid evaluation request',
    );
  }
  if (!env.EVALUATIONS_DB) return error(503, 'Fight storage unavailable');
  const id = identifier.data;
  const canonicalRequest = canonical(normalized);
  const db = drizzle(env.EVALUATIONS_DB);
  const find = () => db.select().from(fights).where(eq(fights.id, id)).get();
  const respond = (stored: typeof fights.$inferSelect) => {
    const row = FightRowSchema.parse(stored);
    if (row.normalizedRequest !== canonicalRequest)
      return error(409, 'Idempotency-Key already used for a different fight');
    const snapshot = FightResponseSchema.parse(JSON.parse(row.responseSnapshot));
    if (
      row.id !== id ||
      snapshot.fight.id !== row.id ||
      snapshot.fight.createdAt !== row.createdAt ||
      row.workload !== normalized.selection.workload ||
      row.outcome !==
        (snapshot.winner === 'A' || snapshot.winner === 'B' ? 'win' : snapshot.winner) ||
      snapshot.providers.A.fighterId !== row.fighterA ||
      snapshot.providers.B.fighterId !== row.fighterB ||
      snapshot.winnerFighterId !== row.winnerFighterId ||
      snapshot.cache.key !== row.cacheKey ||
      snapshot.cache.datasetHash !== row.datasetHash
    )
      throw new Error('Invalid fight snapshot');
    return Response.json(snapshot, { headers });
  };
  try {
    const existing = await find();
    if (existing) return respond(existing);
  } catch {
    return error(503, 'Fight storage unavailable');
  }
  const ip = visitorIP(request.headers.get('CF-Connecting-IP'));
  if (!ip || !env.FIGHT_RATE_LIMITER) return error(503, 'Fight submissions unavailable');
  try {
    const quota = await env.FIGHT_RATE_LIMITER.limit({
      key: `sandboxwars:fights:${ip.toLowerCase()}`,
    });
    if (quota.success !== true)
      return error(429, 'Too many fights; try again in a minute', { 'Retry-After': '60' });
  } catch {
    return error(503, 'Fight submissions unavailable');
  }
  const evaluation = await evaluate(
    new Request(request.url, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify(normalized),
    }),
    env,
    transport,
  );
  if (!evaluation.ok) return evaluation;
  try {
    const result = EvaluationResponseSchema.parse(await evaluation.json());
    if (
      result.providers.A.fighterId !== normalized.fighterIds[0] ||
      result.providers.B.fighterId !== normalized.fighterIds[1]
    )
      throw new Error('Unexpected fighters');
    const createdAt = new Date().toISOString();
    const snapshot = FightResponseSchema.parse({ ...result, fight: { id, createdAt } });
    const inserted = await db
      .insert(fights)
      .values({
        id,
        normalizedRequest: canonicalRequest,
        fighterA: result.providers.A.fighterId,
        fighterB: result.providers.B.fighterId,
        winnerFighterId: result.winnerFighterId,
        outcome: result.winner === 'A' || result.winner === 'B' ? 'win' : result.winner,
        workload: normalized.selection.workload,
        cacheKey: result.cache.key,
        datasetHash: result.cache.datasetHash,
        responseSnapshot: JSON.stringify(snapshot),
        createdAt,
      })
      .onConflictDoNothing()
      .returning()
      .get();
    // Only a concurrent insert needs a lookup of the winning record.
    const stored = inserted ?? (await find());
    if (!stored) throw new Error('Missing fight');
    return respond(stored);
  } catch {
    return error(503, 'Fight storage unavailable');
  }
}

// Read-only views of a recorded fight: the stored result for shared links, and the
// full comparison behind a decision. The packet is rebuilt from the current dataset,
// so it is refused once the research has changed since the fight.
export async function fightRecord(
  request: Request,
  env: Env,
  id: string,
  view: 'result' | 'case',
): Promise<Response> {
  if (String(env.API_ENABLED) !== 'true') return error(404, 'Not found');
  if (!['GET', 'HEAD'].includes(request.method))
    return error(405, 'Method not allowed', { Allow: 'GET, HEAD' });
  const identifier = FightIdSchema.safeParse(id);
  if (!identifier.success) return error(404, 'Not found');
  if (!env.EVALUATIONS_DB) return error(503, 'Fight storage unavailable');
  let row: z.infer<typeof FightRowSchema>;
  try {
    const stored = await drizzle(env.EVALUATIONS_DB)
      .select()
      .from(fights)
      .where(eq(fights.id, identifier.data))
      .get();
    if (!stored) return error(404, 'Not found');
    row = FightRowSchema.parse(stored);
  } catch {
    return error(503, 'Fight storage unavailable');
  }
  let input: NormalizedSelection;
  let snapshot: z.infer<typeof FightResponseSchema>;
  try {
    input = normalizeSelection(JSON.parse(row.normalizedRequest));
    snapshot = FightResponseSchema.parse(JSON.parse(row.responseSnapshot));
    if (snapshot.fight.id !== row.id) throw new Error('Invalid fight snapshot');
  } catch {
    return error(503, 'Fight storage unavailable');
  }
  if (request.method === 'HEAD') return new Response(null, { headers });
  if (view === 'result') return Response.json({ input, result: snapshot }, { headers });
  if (row.datasetHash !== DATASET_HASH)
    return error(410, 'The research has been updated since this fight');
  const { state } = buildJudgeRequest(input, snapshot.fight.createdAt.slice(0, 10));
  return Response.json(
    {
      fightId: row.id,
      datasetHash: row.datasetHash,
      scenario: state.scenario,
      providers: state.providers,
    },
    { headers },
  );
}
