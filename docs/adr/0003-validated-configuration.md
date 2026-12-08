# ADR 0003: One validated configuration module

Status: accepted (2026-12-08)

## Context

`process.env` was read in the data source, the session helpers and the API
route. A missing `SESSION_SECRET` silently made every session invalid, and a
missing database host surfaced as a driver error on the first query.

## Decision

- `lib/serverless/config.ts` validates the environment with zod and returns a
  typed object. All problems are reported at once, by variable name, without
  echoing values.
- `serverConfig()` (everything the web server needs) and `databaseConfig()`
  (enough for the migration script) parse once per process and cache.
- Validation runs on first use, not at import. The GraphQL context calls
  `serverConfig()` before anything else, so the first request fails fast with
  the full list. `next build` never imports configuration, so CI builds with
  only a placeholder `NEXT_PUBLIC_GRAPHQL_URL`.
- `DB_PORT` is optional and defaults to 5432.
- `NEXT_PUBLIC_GRAPHQL_URL` stays a direct `process.env` read in
  `apollo-client.ts`, because Next.js inlines public variables only for that
  literal form.

## Consequences

- Misconfiguration produces one readable error instead of a failed query or a
  silent logout.
- The API route reads `NODE_ENV` directly for Apollo options; Next.js fixes it
  at build time, so it cannot disagree with the validated value.
