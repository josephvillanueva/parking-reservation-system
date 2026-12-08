# ADR 0001: Business rules in a pure domain layer

Status: accepted (2026-12-08)

## Context

Slot allocation lived in a TypeORM query inside `ParkingLotResolver`, fee
rules were split between `utils/rate.ts` and a method on the `Vehicle`
entity, and continuous-stay and time validation were inline in the `park` and
`unpark` resolvers. Only the hourly rate table had tests, and testing anything
else required a database.

## Decision

- `lib/serverless/domain/` holds every business rule as plain TypeScript with
  no framework imports: `allocation.ts`, `fees.ts`, `stay.ts`,
  `parkingLot.ts`, `vehicle.ts`, `operator.ts`, `time.ts`, `errors.ts`,
  `sizes.ts`.
- `lib/serverless/application/ParkingService.ts` orchestrates the use cases
  against port interfaces (`ports.ts`). It owns transaction boundaries and the
  lock-and-recheck loop, but no rules.
- `lib/serverless/infrastructure/TypeOrmParkingStore.ts` implements the ports.
- Resolvers translate GraphQL arguments into commands and load the view to
  return.
- The size enums moved to `domain/sizes.ts`; `src/types.ts` re-exports them
  for the UI.
- Commands return ids, not entities, so the domain never sees TypeORM objects
  and resolvers choose which relations to load.

## Consequences

- Rules are covered by fast unit tests, including edge cases (ties, size fit,
  24-hour blocks, the one-hour continuous window, back-dated times).
- Orchestration is tested with an in-memory fake that serializes
  transactions and can simulate a slot being taken between the candidate read
  and the lock.
- The adapter maps rows to domain records by hand. That is a little more code
  than active-record calls, but keeps the dependency direction clean.
- Entities no longer extend `BaseEntity`; all data access goes through the
  data source passed in the GraphQL context.
