import { Hono } from 'hono';
import { z } from 'zod';
import { and, count, desc, eq, lt, or, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { evaluations, fights } from './db/schema';
import { PROVIDERS } from './catalog';
import { CacheKeySchema, FightIdSchema, FightRowSchema } from './fights';

const counter = z.number().int().nonnegative();
const FighterStatsSchema = z.strictObject({
  fighterId: z.string(),
  wins: counter,
  losses: counter,
  ties: counter,
  inconclusive: counter,
});
const SummarySchema = z.strictObject({
  fights: counter,
  evaluations: counter,
  fighters: z.array(FighterStatsSchema),
});
const CursorSchema = z.strictObject({ createdAt: z.iso.datetime(), id: FightIdSchema });
const QuerySchema = z.strictObject({
  limit: z
    .string()
    .regex(/^\d{1,3}$/)
    .transform(Number)
    .pipe(z.number().int().min(1).max(100))
    .optional(),
  cursor: z
    .string()
    .min(1)
    .max(512)
    .regex(/^[A-Za-z0-9_-]+$/)
    .optional(),
});
const ListItemSchema = FightRowSchema.omit({ normalizedRequest: true, responseSnapshot: true });
const ListSchema = z.strictObject({
  fights: z.array(ListItemSchema),
  nextCursor: z.string().nullable(),
});
const encodeCursor = (value: z.infer<typeof CursorSchema>) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const decodeCursor = (value: string) =>
  CursorSchema.parse(JSON.parse(atob(value.replace(/-/g, '+').replace(/_/g, '/'))));

async function authorized(authorization: string | undefined, secret: string): Promise<boolean> {
  const supplied = z
    .string()
    .max(4096)
    .regex(/^Bearer [^\s]+$/)
    .safeParse(authorization);
  if (!supplied.success) return false;
  const encoder = new TextEncoder();
  const [actual, expected] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(supplied.data.slice(7))),
    crypto.subtle.digest('SHA-256', encoder.encode(secret)),
  ]);
  // Workers provides constant-time comparison; the fixed-size fallback permits
  // the same route to run in the Node test harness with standard Web Crypto.
  if (typeof crypto.subtle.timingSafeEqual === 'function')
    return crypto.subtle.timingSafeEqual(actual, expected);
  const a = new Uint8Array(actual),
    b = new Uint8Array(expected);
  let different = 0;
  for (let i = 0; i < 32; i++) different |= a[i] ^ b[i];
  return different === 0;
}

export const admin = new Hono<{ Bindings: Env }>();
admin.use('*', async (context, next) => {
  context.header('Cache-Control', 'no-store');
  if (String(context.env.API_ENABLED) !== 'true' || String(context.env.ADMIN_ENABLED) !== 'true')
    return context.json({ error: 'Not found' }, 404);
  if (!context.env.ADMIN_API_KEY?.trim())
    return context.json({ error: 'Management unavailable' }, 503);
  if (!(await authorized(context.req.header('Authorization'), context.env.ADMIN_API_KEY)))
    return context.json({ error: 'Unauthorized' }, 401, { 'WWW-Authenticate': 'Bearer' });
  if (!context.env.EVALUATIONS_DB)
    return context.json({ error: 'Management storage unavailable' }, 503);
  await next();
});
admin.all('/summary', async (context) => {
  if (context.req.method !== 'GET')
    return context.json({ error: 'Method not allowed' }, 405, { Allow: 'GET' });
  if (!z.strictObject({}).safeParse(context.req.query()).success)
    return context.json({ error: 'Invalid query' }, 400);
  const db = drizzle(context.env.EVALUATIONS_DB);
  const stats = z.array(FighterStatsSchema).parse(
    await db.all(sql`
    SELECT fighter_id AS fighterId,
      SUM(CASE WHEN outcome = 'win' AND winner_fighter_id = fighter_id THEN 1 ELSE 0 END) AS wins,
      SUM(CASE WHEN outcome = 'win' AND winner_fighter_id != fighter_id THEN 1 ELSE 0 END) AS losses,
      SUM(CASE WHEN outcome = 'tie' THEN 1 ELSE 0 END) AS ties,
      SUM(CASE WHEN outcome IN ('insufficient', 'neither') THEN 1 ELSE 0 END) AS inconclusive
    FROM (
      SELECT fighter_a AS fighter_id, winner_fighter_id, outcome FROM fights
      UNION ALL
      SELECT fighter_b AS fighter_id, winner_fighter_id, outcome FROM fights
    ) GROUP BY fighter_id ORDER BY fighter_id`),
  );
  const byId = new Map(stats.map((value) => [value.fighterId, value]));
  for (const fighterId of Object.keys(PROVIDERS))
    if (!byId.has(fighterId))
      byId.set(fighterId, { fighterId, wins: 0, losses: 0, ties: 0, inconclusive: 0 });
  const [fightCount, evaluationCount] = await Promise.all([
    db.select({ n: count() }).from(fights).get(),
    db.select({ n: count() }).from(evaluations).get(),
  ]);
  return context.json(
    SummarySchema.parse({
      fights: fightCount?.n,
      evaluations: evaluationCount?.n,
      fighters: [...byId.values()].sort((a, b) => a.fighterId.localeCompare(b.fighterId)),
    }),
  );
});
admin.all('/fights', async (context) => {
  if (context.req.method !== 'GET')
    return context.json({ error: 'Method not allowed' }, 405, { Allow: 'GET' });
  let query: z.infer<typeof QuerySchema>, cursor: z.infer<typeof CursorSchema> | undefined;
  try {
    query = QuerySchema.parse(context.req.query());
    cursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    if (
      [...new URL(context.req.url).searchParams.keys()].length !==
      Object.keys(context.req.query()).length
    )
      throw new Error('Duplicate query');
  } catch {
    return context.json({ error: 'Invalid query' }, 400);
  }
  const limit = query.limit ?? 25;
  const db = drizzle(context.env.EVALUATIONS_DB);
  const rows = await db
    .select({
      id: fights.id,
      fighterA: fights.fighterA,
      fighterB: fights.fighterB,
      winnerFighterId: fights.winnerFighterId,
      outcome: fights.outcome,
      workload: fights.workload,
      cacheKey: fights.cacheKey,
      datasetHash: fights.datasetHash,
      createdAt: fights.createdAt,
    })
    .from(fights)
    .where(
      cursor
        ? or(
            lt(fights.createdAt, cursor.createdAt),
            and(eq(fights.createdAt, cursor.createdAt), lt(fights.id, cursor.id)),
          )
        : undefined,
    )
    .orderBy(desc(fights.createdAt), desc(fights.id))
    .limit(limit + 1)
    .all();
  const page = rows.slice(0, limit);
  const last = page.at(-1);
  return context.json(
    ListSchema.parse({
      fights: page,
      nextCursor:
        rows.length > limit && last
          ? encodeCursor({ id: last.id, createdAt: last.createdAt })
          : null,
    }),
  );
});
admin.all('/evaluations/:cacheKey', async (context) => {
  if (context.req.method !== 'DELETE')
    return context.json({ error: 'Method not allowed' }, 405, { Allow: 'DELETE' });
  const path = z.strictObject({ cacheKey: CacheKeySchema }).safeParse(context.req.param());
  if (!path.success || !z.strictObject({}).safeParse(context.req.query()).success)
    return context.json({ error: 'Invalid cache key or query' }, 400);
  const deleted = await drizzle(context.env.EVALUATIONS_DB)
    .delete(evaluations)
    .where(eq(evaluations.cacheKey, path.data.cacheKey))
    .returning({ cacheKey: evaluations.cacheKey })
    .all();
  return context.json(
    z.strictObject({ cacheKey: CacheKeySchema, deleted: z.boolean() }).parse({
      cacheKey: path.data.cacheKey,
      deleted: deleted.length > 0,
    }),
  );
});
admin.notFound((context) => context.json({ error: 'Not found' }, 404));
admin.onError(() =>
  Response.json(
    { error: 'Management storage unavailable' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  ),
);
