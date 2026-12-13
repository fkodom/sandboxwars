import { z } from 'zod';
import type { Plugin } from 'vite';

// Public site token, not an account API credential. Omit when Cloudflare injects
// the beacon automatically, so page views are not recorded twice.
export function webAnalytics(token: string | undefined): Plugin {
  const parsed = token
    ? z
        .string()
        .regex(/^[a-f0-9]{32}$/i)
        .parse(token)
    : undefined;
  return {
    name: 'sandboxwars-web-analytics',
    apply: 'build',
    transformIndexHtml() {
      if (!parsed) return [];
      return [
        {
          tag: 'script',
          attrs: {
            defer: true,
            src: 'https://static.cloudflareinsights.com/beacon.min.js',
            'data-cf-beacon': JSON.stringify({ token: parsed }),
          },
          injectTo: 'body',
        },
      ];
    },
  };
}
