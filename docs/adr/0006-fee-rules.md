# ADR 0006: Fee rules kept, one returning-vehicle bug fixed

Status: accepted (2026-12-08)

## Context

Moving fee logic into `domain/fees.ts` and `domain/stay.ts` required stating
the rules exactly. The existing hourly table (`tests/rate.test.ts`) was the
contract for amounts.

## Decision

Amounts are unchanged and every previous expectation is kept in
`domain/fees.test.ts`:

- New stay: 40 flat for up to 3 hours, then the slot's hourly rate (20, 60,
  100) up to and including hour 24 (24 hours in a small slot costs 460).
- Over 24 hours: 5,000 per full 24-hour block plus the hourly rate for the
  remainder, without the flat rate.
- Continuous stay (re-entry within one hour, rounded up, of the last
  check-out at the same lot): hours already parked count toward the 3-hour
  flat window, the flat rate is not charged again, and exactly 24 hours in one
  visit already counts as a daily block.

One behavior changed. The old checkout used the continuous-stay formula for
any vehicle that had ever checked out, because it keyed on a stored previous
check-out time rather than on `isContinuousRate`. A vehicle returning after
more than an hour therefore paid 0 for a visit of up to 3 hours and was
undercharged for longer visits. Billing now keys on `isContinuousRate`, so a
returning vehicle on a new stay pays exactly what a first-time vehicle pays.

Two smaller validation changes came with the move: the "check-in after the
previous check-out" rule also applies when no explicit check-in time is
sent, and `getFeeToPay` rejects a check-out time before the current check-in
instead of measuring the absolute difference, and returns `NOT_FOUND` for a
vehicle that is not parked instead of 0.

## Consequences

- Splitting a continuous stay into several visits never costs more than
  parking straight through; a test pins this.
- Daily blocks on a continuous stay are counted from the current visit's
  hours only. That matches the previous behavior and is left as is.
- The `Vehicle.totalBill` GraphQL field, unused by the UI, keeps its old
  calculation and is marked deprecated in favour of `getFeeToPay`.
