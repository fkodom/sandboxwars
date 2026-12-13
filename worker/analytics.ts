import type { MiddlewareHandler } from 'hono';
import { z } from 'zod';

export type AnalyticsBindings = {
  ANALYTICS_ENABLED?: string;
  API_ANALYTICS?: AnalyticsEngineDataset;
};
export type AnalyticsVariables = { analyticsCacheHit?: boolean };

const routes = ['health', 'catalog', 'evaluations', 'fights', 'admin', 'unknown'] as const;
const methods = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'OTHER'] as const;
const eventSchema = z.strictObject({
  route: z.enum(routes),
  method: z.enum(methods),
  status: z.number().int().min(100).max(599),
  latencyMs: z.number().finite().min(0),
  cacheHit: z.union([z.literal(-1), z.literal(0), z.literal(1)]),
});

function routeLabel(path: string): (typeof routes)[number] {
  for (const route of ['health', 'catalog', 'evaluations', 'fights'] as const)
    if (path === `/api/${route}`) return route;
  if (path.startsWith('/api/fights/')) return 'fights';
  if (path === '/api/admin' || path.startsWith('/api/admin/')) return 'admin';
  return 'unknown';
}

/**
 * Approximate operational telemetry, never the source of fighter records.
 * Dataset v1: blob1 event version, blob2 route, blob3 method; index1 route;
 * double1 HTTP status, double2 latency in ms, double3 cache (-1 unknown, 0 miss,
 * 1 hit), double4 request count. Keep column positions stable when querying.
 * writeDataPoint is synchronous; Workers handles delivery in the background.
 * https://developers.cloudflare.com/analytics/analytics-engine/get-started/
 */
export function apiAnalytics(): MiddlewareHandler<{
  Bindings: AnalyticsBindings;
  Variables: AnalyticsVariables;
}> {
  return async (context, next) => {
    if (context.env.ANALYTICS_ENABLED !== 'true' || !context.env.API_ANALYTICS) {
      await next();
      return;
    }
    const start = performance.now();
    let escapedError = false;
    try {
      await next();
    } catch (error) {
      escapedError = true;
      throw error;
    } finally {
      // Collection failures must never replace the application's response/error.
      try {
        const cacheHit = context.get('analyticsCacheHit');
        const method = context.req.method;
        const event = eventSchema.parse({
          route: routeLabel(context.req.path),
          method: methods.includes(method as (typeof methods)[number]) ? method : 'OTHER',
          status: escapedError ? 500 : context.res.status,
          latencyMs: Math.max(0, performance.now() - start),
          cacheHit: cacheHit === true ? 1 : cacheHit === false ? 0 : -1,
        });
        context.env.API_ANALYTICS.writeDataPoint({
          blobs: ['api_request_v1', event.route, event.method],
          doubles: [event.status, event.latencyMs, event.cacheHit, 1],
          indexes: [event.route],
        });
      } catch {
        // No raw error logging: errors may contain request data or credentials.
      }
    }
  };
}
