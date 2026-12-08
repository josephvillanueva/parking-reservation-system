# Architecture

Slotwise is a single Next.js 15 application (pages router). The browser UI and
the GraphQL API ship together; the API runs as one Next.js API route backed by
PostgreSQL. This document describes the server side, where the business rules
live. Decisions are recorded as ADRs in [`docs/adr/`](adr/).

## Layers

```
pages/api/graphql/index.ts        HTTP entry point: Apollo Server, context, error formatting
        |
lib/serverless/graphql/           Resolvers, input types, context, error mapping (thin)
        |
lib/serverless/application/       Use cases (ParkingService) and persistence ports
        |                \
lib/serverless/domain/     lib/serverless/infrastructure/
  pure business rules        TypeORM adapter, data source, migrations, account registration
                                    |
                           lib/serverless/entities/   TypeORM entities, also GraphQL object types
```

Dependencies point inward. The domain layer imports nothing from Next.js,
TypeGraphQL, TypeORM or Node APIs, so every rule is a plain function that can
be tested without a database. The application layer depends on the domain and
on port interfaces (`application/ports.ts`), never on TypeORM. Infrastructure
implements those ports.

| Layer | Responsibility | Test strategy |
| --- | --- | --- |
| `domain/` | Slot allocation, fees, continuous-stay rules, check-in and check-out validation, lot layout, plate and size validation, registration rules | Pure unit tests |
| `application/` | Load state, apply rules, persist, all inside one transaction; re-check slot choice under a row lock | Unit tests against an in-memory fake of the ports |
| `infrastructure/` | SQL, row locks, transactions, unique-violation mapping, migrations | Exercised by the build and type checks; needs a database to run |
| `graphql/` | Map arguments to commands, map results and errors to the API shape | Error mapping unit tests |
| `config.ts` | Validate environment variables once, with every problem listed | Unit tests |

## Request flow: parking a vehicle

1. `POST /api/graphql` reaches the handler. Only `POST` and `OPTIONS` are
   accepted, Apollo's CSRF prevention requires a JSON content type.
2. The context factory validates server configuration (first request only),
   connects the shared data source, reads the signed session cookie and
   creates a `ParkingService` over a `TypeOrmUnitOfWork`.
3. TypeGraphQL's `@Authorized()` rejects anonymous callers.
4. `ParkingLotResolver.park` passes the arguments to `ParkingService.park`.
5. `ParkingService.park`:
   1. normalizes the plate number and validates the size (domain);
   2. opens a `READ COMMITTED` transaction;
   3. checks the entry point belongs to the lot;
   4. locks the vehicle row by plate (`SELECT ... FOR UPDATE`) and asks the
      domain how the visit starts (`beginStay`): new stay, new stay for a
      returning vehicle, or continuation of the previous stay;
   5. reads available slots with their distance from the entrance and ranks
      them (`rankSlotCandidates`: nearest, then smallest fitting size, then
      lowest id);
   6. locks the best candidate and re-checks it is still free; if a concurrent
      request took it, moves on to the next candidate;
   7. inserts or updates the vehicle and marks the slot occupied;
   8. commits, returning the vehicle id.
6. The resolver loads the vehicle with its slot and entrance and returns
   `{ vehicle }`. A rule violation (no free slot, back-dated time, vehicle
   already parked) is returned as `{ errorMessage }` instead.

`unpark` locks the slot, then the vehicle in it, asks the domain for the
check-out result (`endStay`: fee, running total, hours parked), saves it and
frees the slot. `getFeeToPay` runs the same fee rule read-only.

## Data model

```
ParkingLot 1 --- * EntryPoint
ParkingLot 1 --- * ParkingSlot
EntryPoint 1 --- * EntryPointToParkingSlotDistance * --- 1 ParkingSlot
ParkingSlot 0..1 --- 0..1 Vehicle        (parking_slot."vehicleId", unique)
Vehicle * --- 0..1 EntryPoint            (last entrance used)
Vehicle * --- 0..1 ParkingLot            (last lot used)
User                                     (operator accounts)
```

- Slot and vehicle sizes share one ordinal scale (1 small, 2 medium, 3 large)
  stored as PostgreSQL enums; a vehicle fits a slot when `slot >= vehicle`.
- `Vehicle` keeps the billing state of its current or latest stay:
  `checkInTime` (start of the stay), `lastCheckInTime` (start of the current
  visit), `checkOutTime`, exact `hoursParked`, `totalContinuousBill`,
  `lastBillPaid` and `isContinuousRate`.
- `NUMERIC` columns are converted to numbers by a column transformer
  (`infrastructure/numericColumn.ts`) because node-postgres returns them as
  strings.

## Key decisions and trade-offs

- **Pure domain layer** ([ADR 0001](adr/0001-pure-domain-layer.md)). Rules are
  functions over plain data. Trade-off: a small mapping layer between
  entities and domain records in the TypeORM adapter.
- **Row locks instead of serializable transactions**
  ([ADR 0002](adr/0002-transactions-and-row-locking.md)). Each decision reads
  the rows it depends on with `FOR UPDATE`, so two requests can never take the
  same slot, and no retry loop is needed for serialization failures.
- **Validated configuration** ([ADR 0003](adr/0003-validated-configuration.md)).
  One zod schema; validation on first use keeps `next build` free of secrets.
- **Migrations outside development** ([ADR 0004](adr/0004-schema-migrations.md)).
  `synchronize` only runs with `NODE_ENV=development`.
- **Errors by category** ([ADR 0005](adr/0005-error-handling.md)). Domain errors
  carry a code; park and unpark keep their `{ errorMessage, vehicle }` shape;
  unexpected errors are masked in production.
- **Fee rules** ([ADR 0006](adr/0006-fee-rules.md)). Existing amounts are kept
  and pinned by tests; one billing bug for returning vehicles was fixed.

## Deliberately out of scope

- `middleware.ts` answers every request with `503` to keep public deployments
  offline. It is intentional and unchanged.
- The browser UI still treats GraphQL data as loosely typed (`any`); ESLint
  enforces `no-explicit-any` for server code only.
- Lot listing queries load every slot to count them. That is fine at the
  current scale (at most 60 slots per lot) and is the first thing to revisit
  if lots grow.
