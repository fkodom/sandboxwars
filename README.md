# Sandbox Wars

The [arena](https://sandboxwars.dev/arena) compares two sandbox products for a workload. React renders the fights. A Cloudflare Worker checks the selected requirements, compares monthly estimates and resolves clear feature wins, asks Jev one A/B question for remaining tradeoffs, and stores judgments and fight history in D1. See the [API guide](worker/README.md) for configuration and local migrations.

## Contribute

[Update one profile, propose a provider, design a fighter or improve the app](CONTRIBUTING.md). The application and community data live together here. Start with the [issue form](https://github.com/pandemicsyn/sandboxwars/issues/new?template=provider.yml) if you prefer.

## Provider data

Each provider has one [JSON file](data/matrix) with its rates, features, limits and official sources. Read the [submission guide](data/CONTRIBUTING.md) and [generated comparison](data/README.md).

Run `npm run provider:check -- data/matrix/boxd.json` to validate a single file. A new candidate can be checked outside the roster before artwork exists. Maintainers add accepted IDs to `data/schema.ts` alongside fighter assets and callouts, then run `npm run catalog:generate` and `npm test`. Include the generated comparison, JSON Schema and Worker catalog in the backend change.

See [evaluation checks](evals/README.md) for the offline plan and opt-in live comparison.

## Development

Use Node.js 26 and npm.

```sh
npm ci
npm run db:migrate:local
npm run dev
```

Open `/arena` and choose Cost alone for a keyless local match. Free-text interpretation is off by default. Matchups requiring Jev need a server-side key. Vite runs both the frontend and Worker locally using Cloudflare's runtime.
`GET /api/health` returns service health; unknown API routes return JSON 404s.
Frontend navigation supports SPA fallback, including future shareable URLs.

```sh
npm run cf-typegen       # After changing Wrangler bindings/configuration
npm run typecheck
npm run deploy:dry-run
npm run preview         # Production build on localhost:4173
```

With the preview server running in another terminal:

```sh
npm run test:smoke
```

## Arena presentation

GCP’s Sunset Clause, Archil’s Force Unmount, Vercel’s Vendor Lock-In and Cloudflare’s Just a Moment… play after a requirements win or a winning probability of at least 80%. Enable Showboat on fighter selection to see these endings on any win by those fighters. This setting affects only playback. A replay keeps the stored verdict and rotates the dialogue without a new evaluation.

The four arenas have ambient lighting and motion, impact reactions and knockout states. See [stage art](output/arena-backgrounds) and [canvas effects](src/arena/scenery.ts). Pause motion or use the system reduced-motion preference for a static presentation.

## Character art and preview

The [fighter study](output/fighter-study/README.md) contains the complete versioned
roster, Judge Jev expressions, original generation prompts, and a standalone
animation preview. E2B v2 and Modal v1 define the approved visual style. Earlier
designs remain available; `roster.json` identifies the active sheets.

```sh
python3 -m http.server 4174 --bind 127.0.0.1 --directory output/fighter-study
```

Open http://127.0.0.1:4174 to compare fighters, inspect poses, and play the
3.5-second countdown/aftermath demo. These assets are checked in for development;
the live homepage links each fighter to the arena with that fighter preselected.

The public [create-sandbox-fighter skill](https://github.com/pandemicsyn/sandboxwars/blob/main/.agents/skills/create-sandbox-fighter/SKILL.md)
guides new characters and revisions through brand inspiration, reference-based
generation, frame metadata, and visual verification. In Codex, invoke it with,
for example: `Use $create-sandbox-fighter to add a character for PROVIDER.`
It also covers Judge Jev's separate expression sheet. The skill requires an
available image-generation tool to produce art; local previewing needs only Python.

## Deployment

### Social previews

The landing page ships Open Graph metadata for LinkedIn and a `summary_large_image`
card for X in the initial HTML. Both use absolute production URLs and descriptive
image alt text. The checked-in PNGs are ready to deploy:

- LinkedIn: `public/social/sandbox-wars-linkedin-v3.png` (1200 × 630).
- X: `public/social/sandbox-wars-x-v3.png` (1200 × 600).

The cards reuse the landing page's VRAM Exchange arena, Modal and Vercel sprites,
palette, copy and fonts. Their editable layout is in `output/social-cards/index.html`;
the renderer reads the active fighter frame metadata. Fonts and their OFL licenses
are bundled beside the layout, so rendering needs no font service or image API.

```sh
npx playwright install chromium  # Once per development machine
npm run social:render
```

Normal builds serve the committed images without launching a browser. `test:smoke`
checks the initial metadata and both images' HTTP responses, PNG dimensions and
size with crawler user agents. After deployment, use the
[LinkedIn Post Inspector](https://www.linkedin.com/post-inspector/) to refresh a
cached preview. Version image filenames and update `index.html` when replacing cards.

### Maintainer releases

The public configuration uses a placeholder database and has no production routes. PR checks have read-only permissions and no deployment credentials. Merging does not deploy.

Release from a trusted checkout of reviewed main. Copy `wrangler.jsonc` to the ignored `wrangler.release.jsonc`, set your Worker name, route, D1 binding, rate-limit namespaces and feature flags, and verify the account. Configure secrets directly in Cloudflare. Keep production values outside tracked files. See [Worker setup](worker/README.md) for migrations, quota and secret names.

Run `npm run deploy:dry-run` for a local packaging check. The maintainer command `npm run deploy` builds in release mode with the separate configuration and deploys through Wrangler. Verify with `npm run test:smoke -- https://your-domain.example`. Keep local tokens in ignored files and out of frontend variables.

## Secret scanning

Install [Gitleaks v8](https://github.com/gitleaks/gitleaks) (`brew install gitleaks`
on macOS), then run `npm install` or `npm run prepare` to enable the tracked
`.githooks/pre-commit` hook. The installer preserves an existing hook manager and
asks you to chain this hook instead. Git worktrees share the repository's local
hook configuration. CI and source archives skip local installation.

Every commit scans staged changes with the standard Gitleaks rules plus Jev/admin
key detection, with findings redacted. A missing scanner blocks commits. Empty
`.env.example` and `.dev.vars.example` templates are permitted; real secrets are
not. Run `npm run secrets:staged` manually or `npm run secrets:history` to audit
history. Hooks are a local safeguard, not server-side enforcement.

## License

[MIT](LICENSE). Bundled fonts retain their own licenses in [output/social-cards/fonts](output/social-cards/fonts). Provider names and trademarks belong to their respective owners.
