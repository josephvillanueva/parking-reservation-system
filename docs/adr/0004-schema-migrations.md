# ADR 0004: Migrations outside development

Status: accepted (2026-12-08)

## Context

TypeORM `synchronize` ran whenever `NODE_ENV` was not `production`, and the
README asked for reviewed migrations in production, but the repository had
none and no way to run them.

## Decision

- `synchronize` is enabled only when `NODE_ENV=development` (`yarn dev`).
- `infrastructure/migrations/1796688000000-InitialSchema.ts` creates the
  current schema. Constraint and enum names follow TypeORM's default naming
  strategy, so later generated migrations diff cleanly.
- The baseline is adoptable: if every table already exists (a database
  created earlier by `synchronize`), it records itself as applied without
  changes; if only some exist it stops with an error instead of guessing.
- `scripts/migrate.ts` runs migrations through the app's data source with
  `synchronize` forced off: `yarn db:migrate`, `yarn db:migrate:revert`,
  `yarn db:migrate:status`. It runs TypeScript with `tsx` and needs only the
  `DB_*` variables.
- Migrations are listed explicitly in the data source rather than globbed, so
  the bundled API route can resolve them.

## Consequences

- Production schema changes are reviewed code applied as a deploy step.
- Developers still get automatic schema updates locally; a new entity change
  needs a matching migration before it ships.
