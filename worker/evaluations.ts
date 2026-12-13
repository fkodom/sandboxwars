import { z } from 'zod';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { evaluations as rows } from './db/schema';
import { BodyLimitError, readBounded, visitorIP } from './http';
import { spendDailyAllowance } from './usage';
import {
  normalizeSelection,
  buildJudgeRequest,
  modelRequest,
  reverseJudgeRequest,
  needsReview,
  validateJudgeResponse,
  summarizeJudge,
  judgeCacheKey,
  DATASET_HASH,
  PROMPT_VERSION,
  MODEL,
  MAX_JUDGE_RESPONSE_BYTES,
} from './judge';
import type { JudgeResponse } from './judge';

const HEADERS = { 'Cache-Control': 'no-store' };
const MAX_BODY_BYTES = 8192;
const TIMEOUT_MS = 8000;
const cacheRowSchema = z.strictObject({
  cacheKey: z.string().regex(/^[a-f0-9]{64}$/),
  normalizedRequest: z.string(),
  judgeRequest: z.string(),
  judgeResponse: z.string(),
  datasetHash: z.string(),
  promptVersion: z.string(),
  model: z.string(),
  cacheEpoch: z.string(),
  createdAt: z.iso.datetime(),
});
function error(status: number, message: string, headers = {}) {
  return Response.json({ error: message }, { status, headers: { ...HEADERS, ...headers } });
}

export async function evaluate(
  request: Request,
  env: Env,
  transport: typeof fetch = fetch,
): Promise<Response> {
  if (String(env.API_ENABLED) !== 'true') return error(404, 'Not found');
  if (request.method !== 'POST') return error(405, 'Method not allowed', { Allow: 'POST' });
  if (
    request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !==
    'application/json'
  )
    return error(415, 'Use application/json');
  const length = request.headers.get('Content-Length');
  if (length !== null && (!/^\d+$/.test(length) || Number(length) > MAX_BODY_BYTES))
    return error(413, 'Request body too large');
  let normalized: ReturnType<typeof normalizeSelection>;
  try {
    normalized = normalizeSelection(JSON.parse(await readBounded(request.body, MAX_BODY_BYTES)));
  } catch (failure) {
    return error(
      failure instanceof BodyLimitError ? 413 : 400,
      failure instanceof BodyLimitError ? 'Request body too large' : 'Invalid evaluation request',
    );
  }
  if (!env.EVALUATIONS_DB) return error(503, 'Evaluation storage unavailable');
  const epoch = String(env.EVALUATION_CACHE_EPOCH);
  const db = drizzle(env.EVALUATIONS_DB);
  const judgeRequest = buildJudgeRequest(normalized);
  const key = await judgeCacheKey(judgeRequest, epoch);
  const reply = (
    summary: ReturnType<typeof summarizeJudge>,
    hit = false,
    createdAt = new Date().toISOString(),
  ) =>
    Response.json(
      {
        ...summary,
        cache: {
          key,
          hit,
          createdAt,
          datasetHash: DATASET_HASH,
          promptVersion: PROMPT_VERSION,
          model: MODEL,
          epoch,
        },
      },
      { headers: HEADERS },
    );
  const local = summarizeJudge(judgeRequest);
  if (local) return reply(local);
  const body = JSON.stringify(modelRequest(judgeRequest));
  const spendQuota = async () => {
    const ip = visitorIP(request.headers.get('CF-Connecting-IP'));
    if (!ip || !env.TYPESAFE_API_KEY?.trim() || !env.INTERPRET_RATE_LIMITER)
      return error(503, 'Evaluation unavailable');
    try {
      const limit = await env.INTERPRET_RATE_LIMITER.limit({
        key: `sandboxwars:jev:${ip.toLowerCase()}`,
      });
      if (limit.success !== true)
        return error(429, 'Too many judgment requests; try again in a minute', {
          'Retry-After': '60',
        });
      const daily = await spendDailyAllowance(env, ip);
      return daily.allowed
        ? null
        : error(429, 'Daily judgment limit reached; try again after midnight UTC', {
            'Retry-After': String(daily.retryAfter),
          });
    } catch {
      return error(503, 'Evaluation unavailable');
    }
  };
  const find = () => db.select().from(rows).where(eq(rows.cacheKey, key)).get();
  const load = (stored: typeof rows.$inferSelect, hit: boolean): Response => {
    const row = cacheRowSchema.parse(stored);
    // Revalidate persisted results against this exact request before reuse.
    if (
      row.cacheKey !== key ||
      JSON.stringify(normalizeSelection(JSON.parse(row.normalizedRequest))) !==
        JSON.stringify(normalized) ||
      row.judgeRequest !== body ||
      row.datasetHash !== DATASET_HASH ||
      row.promptVersion !== PROMPT_VERSION ||
      row.model !== MODEL ||
      row.cacheEpoch !== epoch
    )
      throw new Error('Invalid cached evaluation');
    const ballots: unknown = JSON.parse(row.judgeResponse);
    if (!Array.isArray(ballots)) throw new Error('Invalid ballots');
    const first = validateJudgeResponse(ballots[0]);
    if (ballots.length !== (needsReview(first) ? 2 : 1)) throw new Error('Invalid review count');
    const review = ballots.length === 2 ? validateJudgeResponse(ballots[1]) : undefined;
    return reply(summarizeJudge(judgeRequest, first, review), hit, row.createdAt);
  };
  try {
    const row = await find();
    // Valid cache hits do not spend the shared paid-inference quota.
    if (row) return load(row, true);
  } catch {
    return error(503, 'Evaluation storage unavailable');
  }
  const ask = async (body: string): Promise<JudgeResponse | Response> => {
    const refused = await spendQuota();
    if (refused) return refused;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await transport('https://api.typesafe.ai/v1/systemone', {
        method: 'POST',
        // Workers supports manual/follow only; reject redirects via the status check.
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${env.TYPESAFE_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body,
      });
      if (!response.ok) {
        await response.body?.cancel();
        return error(502, 'Evaluation service unavailable');
      }
      if (
        response.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase() !==
        'application/json'
      ) {
        await response.body?.cancel();
        return error(502, 'Invalid evaluation service response');
      }
      return validateJudgeResponse(
        JSON.parse(await readBounded(response.body, MAX_JUDGE_RESPONSE_BYTES)),
      );
    } catch {
      return error(
        controller.signal.aborted ? 504 : 502,
        controller.signal.aborted ? 'Evaluation timed out' : 'Invalid evaluation service response',
      );
    } finally {
      clearTimeout(timer);
    }
  };
  const first = await ask(body);
  if (first instanceof Response) return first;
  const ballots = [first];
  if (needsReview(first)) {
    const second = await ask(JSON.stringify(modelRequest(reverseJudgeRequest(judgeRequest))));
    if (second instanceof Response) return second;
    ballots.push(second);
  }
  try {
    // Concurrent misses may make duplicate upstream calls. Unique-key insertion
    // preserves the first persisted valid result; every caller returns that row.
    const inserted = await db
      .insert(rows)
      .values({
        cacheKey: key,
        normalizedRequest: JSON.stringify(normalized),
        judgeRequest: body,
        judgeResponse: JSON.stringify(ballots),
        datasetHash: DATASET_HASH,
        promptVersion: PROMPT_VERSION,
        model: MODEL,
        cacheEpoch: epoch,
        createdAt: new Date().toISOString(),
      })
      .onConflictDoNothing()
      .returning()
      .get();
    // Only a concurrent insert needs a lookup of the winning record.
    const row = inserted ?? (await find());
    if (!row) throw new Error('Missing persisted evaluation');
    return load(row, false);
  } catch {
    return error(503, 'Evaluation storage unavailable');
  }
}
