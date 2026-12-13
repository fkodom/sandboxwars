// Daily cleanup (Cron Trigger) so D1 does not grow without bound.
// Fight records stay: shared links read them, and /case never reads the cache.
import { DATASET_HASH, PROMPT_VERSION, MODEL } from './judge';
import { utcDay } from './usage';

const BATCH = 500;
const MAX_BATCHES = 40;

async function deleteInBatches(db: D1Database, sql: string, ...params: unknown[]) {
  let deleted = 0;
  for (let batch = 0; batch < MAX_BATCHES; batch++) {
    const { meta } = await db
      .prepare(sql)
      .bind(...params, BATCH)
      .run();
    deleted += meta.changes ?? 0;
    if ((meta.changes ?? 0) < BATCH) break;
  }
  return deleted;
}

export async function purgeStaleRows(
  env: Pick<Env, 'EVALUATIONS_DB' | 'EVALUATION_CACHE_EPOCH'>,
  now = Date.now(),
) {
  const db = env.EVALUATIONS_DB;
  // Allowances only matter for the current UTC day.
  const usage = await deleteInBatches(
    db,
    `DELETE FROM jev_usage WHERE rowid IN
       (SELECT rowid FROM jev_usage WHERE day < ? LIMIT ?)`,
    utcDay(now),
  );
  // The judge refuses to reuse rows from another dataset, prompt, model or epoch.
  const evaluations = await deleteInBatches(
    db,
    `DELETE FROM evaluations WHERE cache_key IN
       (SELECT cache_key FROM evaluations
        WHERE dataset_hash != ? OR prompt_version != ? OR model != ? OR cache_epoch != ?
        LIMIT ?)`,
    DATASET_HASH,
    PROMPT_VERSION,
    MODEL,
    String(env.EVALUATION_CACHE_EPOCH),
  );
  return { usage, evaluations };
}
