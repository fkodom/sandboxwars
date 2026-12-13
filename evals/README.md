# Matrix comparison checks

Run `npm test` for offline checks, including all 91 fighter pairs across four cost scenarios in both orders, schema validation, deterministic eligibility, request size, malformed answers, quota handling, replay and cache behavior.

`npm run eval:plan` prints eight matchups covering all 14 fighters without contacting Jev. The [pilot](../scripts/evals/binary-pilot.mjs) uses the Worker’s request builder and validator.

With an approved inference budget and a server-side `TYPESAFE_API_KEY`, `npm run eval:run` currently sends six paid requests and resolves five pairs locally. It reverses both the facts and answer labels for each matchup, then compares winner IDs. Raw requests and validated answers stay in ignored `.eval-cache/` files. Agreement measures order sensitivity. It cannot establish that a recommendation is correct.

The larger batch covers 96 fights. Run `node scripts/evals/scenario-batch.mjs plan` to count calls offline. The explicit `run` mode uses three paid calls per eligible pair. Use `report .eval-cache/scenarios-<timestamp>` to summarize a completed batch offline.
