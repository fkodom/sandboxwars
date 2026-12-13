import { defineConfig } from 'drizzle-kit';

// Generate SQL locally; Wrangler applies these migrations to the bound D1 database.
export default defineConfig({
  dialect: 'sqlite',
  schema: './worker/db/schema.ts',
  out: './drizzle',
});
