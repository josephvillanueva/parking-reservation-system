# ADR 0005: Error handling by category

Status: accepted (2026-12-08)

## Context

Resolvers mixed `{ errorMessage }` results, plain `Error` throws and
`findOneOrFail` exceptions. Database errors reached clients verbatim.

## Decision

- Business-rule failures throw `DomainError` with a code
  (`INVALID_INPUT`, `NOT_FOUND`, `CONFLICT`, `FORBIDDEN`) and an
  operator-safe message.
- `park` and `unpark` keep their public `{ errorMessage, vehicle }` shape: the
  resolver turns a `DomainError` into `errorMessage` and rethrows anything
  else.
- Every other operation lets the error propagate; Apollo's `formatError`
  (`graphql/errors.ts`) maps the domain code to a GraphQL code
  (`BAD_USER_INPUT`, `NOT_FOUND`, `CONFLICT`, `FORBIDDEN`).
- Errors raised deliberately by GraphQL or TypeGraphQL (syntax, validation,
  authorization) pass through unchanged.
- Anything else is unexpected: in production its message is replaced with
  `Internal server error`, and a plugin logs it once on the server.

## Consequences

- No error is swallowed, and only unexpected errors are logged.
- Clients can branch on `extensions.code` instead of message text.
