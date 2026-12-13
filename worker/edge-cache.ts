import type { Context } from 'hono';
import type { AnalyticsVariables } from './analytics';

// Use a private cache key rather than the public URL. Browsers must still ask
// the Worker, so API switches and catalog version changes take effect immediately.
export async function cachedPublicJson(
  context: Context<{ Bindings: Env; Variables: AnalyticsVariables }>,
  key: string,
  seconds: number,
  load: () => Response | Promise<Response>,
): Promise<Response> {
  const cache = typeof caches === 'undefined' ? undefined : caches.default;
  if (!cache || context.req.raw.method !== 'GET') return load();
  const url = new URL('/__sw_cache/v1/' + key, context.req.url).href;
  try {
    const hit = await cache.match(url);
    if (hit) {
      context.set('analyticsCacheHit', true);
      return new Response(hit.body, {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
      });
    }
  } catch {
    // An unavailable edge cache must not make a public result unavailable.
  }
  const response = await load();
  if (response.status === 200) {
    context.set('analyticsCacheHit', false);
    const copy = response.clone();
    copy.headers.set('Cache-Control', 'public, max-age=' + seconds);
    context.executionCtx.waitUntil(cache.put(url, copy).catch(() => {}));
  }
  return response;
}
