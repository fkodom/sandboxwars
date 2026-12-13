import { Hono } from 'hono';
import { z } from 'zod';
import { apiAnalytics, type AnalyticsVariables } from './analytics';
import { fight, fightRecord } from './fights';
import { admin } from './admin';
import { interpret } from './interpret';
import { evaluate } from './evaluations';
import { getCatalog } from './catalog';
import { purgeStaleRows } from './maintenance';

export const app = new Hono<{ Bindings: Env; Variables: AnalyticsVariables }>();
app.use('*', async (context, next) => {
  context.header('Cache-Control', 'no-store');
  await next();
});
app.use('/api/*', apiAnalytics());
app.route('/api/admin', admin);
app.all('/api/health', (context) => {
  if (!['GET', 'HEAD'].includes(context.req.method))
    return context.json({ error: 'Method not allowed' }, 405, { Allow: 'GET, HEAD' });
  return context.req.method === 'HEAD'
    ? context.body(null, 200)
    : context.json({ status: 'ok', service: 'sandboxwars' });
});
app.all('/api/interpret', (context) => interpret(context.req.raw, context.env));
app.all('/api/catalog', (context) => {
  if (String(context.env.API_ENABLED) !== 'true') return context.json({ error: 'Not found' }, 404);
  if (!['GET', 'HEAD'].includes(context.req.method))
    return context.json({ error: 'Method not allowed' }, 405, { Allow: 'GET, HEAD' });
  return context.req.method === 'HEAD' ? context.body(null, 200) : context.json(getCatalog());
});
const cacheTelemetrySchema = z.object({ cache: z.object({ hit: z.boolean() }) });
for (const [path, handler] of [
  ['/api/evaluations', evaluate],
  ['/api/fights', fight],
] as const) {
  app.all(path, async (context) => {
    const response = await handler(context.req.raw, context.env);
    if (response.ok && String(context.env.ANALYTICS_ENABLED) === 'true') {
      try {
        const result = cacheTelemetrySchema.safeParse(await response.clone().json());
        if (result.success) context.set('analyticsCacheHit', result.data.cache.hit);
      } catch {
        // Optional telemetry must never change the API response.
      }
    }
    return response;
  });
}
app.all('/api/fights/:id', (context) =>
  fightRecord(context.req.raw, context.env, context.req.param('id'), 'result'),
);
app.all('/api/fights/:id/case', (context) =>
  fightRecord(context.req.raw, context.env, context.req.param('id'), 'case'),
);
app.notFound((context) => context.json({ error: 'Not found' }, 404));
app.onError(() =>
  Response.json(
    { error: 'Service unavailable' },
    { status: 503, headers: { 'Cache-Control': 'no-store' } },
  ),
);
export default {
  fetch: app.fetch,
  // Daily Cron Trigger: drop past days' allowances and unreusable cache rows.
  scheduled(_controller, env, context) {
    context.waitUntil(purgeStaleRows(env));
  },
} satisfies ExportedHandler<Env>;
