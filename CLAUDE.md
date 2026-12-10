@AGENTS.md

# n8n-nodes-fluentbooking — project rules

## What this is

- n8n community node for FluentBooking, the WordPress appointment scheduling plugin by WPManageNinja. Package `n8n-nodes-fluentbooking`, repo `otaku-solutions/n8n-nodes-fluentbooking`, MIT.
- Target: verified community node, installable on n8n Cloud.
- Shape: one action node (`nodes/Fluentbooking`, declarative with programmatic hooks), one trigger node (`nodes/FluentbookingTrigger`, n8n allows one per package) with two modes: polling (New Booking, Booking Cancelled; works on free sites) and webhook (`webhook.ts`: registers FluentBooking Pro webhook feeds, one per event). Both nodes have light versions 1 and 2 (n8n review 2026-12-08: optional fields in collections from version 2; version 1 keeps them top level). One credential (`credentials/FluentbookingApi.credentials.ts`).
- Built from the same template as `otaku-solutions/n8n-nodes-fluentcrm`: the shared files (`credentials/`, `nodes/*/shared/`, the trigger's poller) are copied from it, not imported, because verified nodes can't have runtime dependencies. Keep them in step: a fix in one package goes to the other.

## Read first

- `AGENTS.md` and `.agents/*.md`: n8n's own guidance on nodes, credentials, properties and versioning. Not repeated here; do not edit them.
- `.claude/rules/*.md`: FluentBooking API facts, vendor docs first, node UX, credentials and secrets, the build/lint/test gate, release and publish, branching.
- `docs/n8n-node-checklist.md`: every n8n requirement with its status in this repo. `docs/n8n/`: n8n's node docs and lint rules, copied.
- `docs/research/fluentbooking-api.md`: the build contract: connection, response shapes, the resource → operation map, verified quirks and open items. `docs/research/fluentbooking-routes.json`: every REST route, free and Pro, extracted from both plugins' route files (2.6.0); `test/operations.test.ts` checks every operation against it.

## Commands

`npm run dev` | `build` | `lint` | `lint:fix` | `test` | `release` (rules for each are in `.claude/rules/`).

## Work tracking

Beads (`bd`, prefix `fluentbooking`, DoltHub `chowderr/fluentbooking`). Start with `bd list --status in_progress`, then `bd ready`. Milestones: Foundation → MVP → Pro → Release. One draft PR per issue, stacked; Chowderr merges.
