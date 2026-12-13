// Per-visitor daily allowance of fresh (paid) Jev judgments, counted in D1.
// Cache hits never reach this; the per-minute rate limiter still runs first.
const DAY_MS = 86_400_000;

export const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);
export const secondsUntilUtcMidnight = (now: number) =>
  Math.max(1, Math.ceil((DAY_MS - (now % DAY_MS)) / 1000));

// Day-salted so stored keys cannot be joined across days; raw IPs are never stored.
async function visitorKey(ip: string, day: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`sandboxwars:jev:${day}:${ip.toLowerCase()}`),
  );
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export type DailyAllowance = { allowed: true } | { allowed: false; retryAfter: number };

// Counts this judgment and reports whether it is within today's allowance.
// Throws when the limit is misconfigured or storage fails; callers fail closed.
export async function spendDailyAllowance(
  env: Pick<Env, 'EVALUATIONS_DB' | 'JEV_DAILY_LIMIT'>,
  ip: string,
  now = Date.now(),
): Promise<DailyAllowance> {
  const limit = Number(env.JEV_DAILY_LIMIT);
  if (!Number.isInteger(limit) || limit < 1) throw new Error('Invalid JEV_DAILY_LIMIT');
  if (!env.EVALUATIONS_DB) throw new Error('Usage storage unavailable');
  const day = utcDay(now);
  const { results } = await env.EVALUATIONS_DB.prepare(
    `INSERT INTO jev_usage (visitor, day, count) VALUES (?, ?, 1)
     ON CONFLICT (visitor, day) DO UPDATE SET count = count + 1
     RETURNING count`,
  )
    .bind(await visitorKey(ip, day), day)
    .all<{ count: number }>();
  const count = Number(results[0]?.count);
  if (!Number.isInteger(count)) throw new Error('Usage count unavailable');
  return count <= limit
    ? { allowed: true }
    : { allowed: false, retryAfter: secondsUntilUtcMidnight(now) };
}
