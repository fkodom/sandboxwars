import { defineConfig, loadEnv } from 'vite';
import { webAnalytics } from './scripts/api/web-analytics';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

// One HTML page per route; Cloudflare serves about.html at /about and arena.html at /arena.
export default defineConfig(({ mode }) => ({
  // Scoped to the browser build; the Worker keeps its own entry.
  environments: {
    client: {
      build: {
        rollupOptions: {
          input: { index: 'index.html', about: 'about.html', arena: 'arena.html' },
        },
      },
    },
  },
  plugins: [
    react(),
    cloudflare(mode === 'release' ? { configPath: './wrangler.release.jsonc' } : {}),
    webAnalytics(loadEnv(mode, process.cwd(), 'CF_WEB_ANALYTICS_TOKEN').CF_WEB_ANALYTICS_TOKEN),
  ],
}));
