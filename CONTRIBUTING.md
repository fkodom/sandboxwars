# Contributing to Sandbox Wars

Pick the smallest change that solves the problem. A typo can be a one-line GitHub edit. You can also [open an issue](https://github.com/pandemicsyn/sandboxwars/issues/new?template=provider.yml) with a link to the relevant docs.

## Change provider facts or propose a new provider

1. Edit **one JSON file** under [data/matrix](data/matrix), or copy [Daytona](data/matrix/daytona.json) to `data/candidates/<new-id>.json`.
2. Follow the [field and pricing guide](data/CONTRIBUTING.md). Link official sources for each factual change. Submit four monthly USD estimates with plans, worked calculations and any required upgrades. Give a reason for each unavailable price.
3. Open a pull request. GitHub validates the file and builds the comparison. Maintainers regenerate derived files before merging profile changes and coordinate fighter art separately.

A candidate stays off the live roster until reviewed. You can check one file locally with `npm run provider:check -- data/matrix/daytona.json`. The [research skill](.agents/skills/research-sandbox-provider/SKILL.md) is optional.

## Design a fighter

Start with a brief or submit art. Include the provider, visual references you may use, one distinctive silhouette, a signature move with four short lines and at least two victory lines. A finisher is optional. Give it a different visual payoff from the regular move. Aim jokes at the product.

The [fighter skill](.agents/skills/create-sandbox-fighter/SKILL.md) covers the study sheet and combat poses. Use the [local preview](DEVELOPMENT.md#character-art-and-preview) to check transitions, both corners and transparency. For generated assets, include the prompt and reference filenames in the PR description. Use original work and respect third-party licenses.

## Change the application

Use Node 26 and run `npm ci`, `npm run db:migrate:local`, then `npm run dev`. Open `/arena`, select **Cost** alone and try Daytona against E2B. This runs locally without a key. Use `npm run catalog:generate` after provider edits. Run `npm run validate`, `npm test` and `npm run build` before opening a PR. Document visible changes with a screenshot or short clip where useful.

Keep credentials, live configurations, databases, private logs and real evaluation responses out of commits and issues. The checks use local data and mocked model calls. Never run an unreviewed branch with production credentials. Report sensitive issues privately to the maintainer.

Your contributions are under the [MIT license](LICENSE). Only submit material you have the right to share. Bundled fonts retain their license notices. Provider trademarks belong to their respective owners.

Vibes and shit-talk are house opinions. Maintainers assign them in [data/ratings.ts](data/ratings.ts) when activating a fighter. Leave them out of provider JSON and evidence.
