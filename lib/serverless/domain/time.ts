import { DomainError } from "./errors"

export const MS_PER_HOUR = 3_600_000

/** Exact elapsed hours, including fractions. `end` must not precede `start`. */
export function elapsedHours(start: Date, end: Date): number {
  const elapsedMs = end.getTime() - start.getTime()
  if (Number.isNaN(elapsedMs)) {
    throw new DomainError("INVALID_INPUT", "Enter a valid date and time.")
  }
  if (elapsedMs < 0) {
    throw new RangeError("elapsedHours: end precedes start")
  }
  return elapsedMs / MS_PER_HOUR
}

/** Elapsed time rounded up to whole hours, the unit every fee is charged in. */
export function billableHours(start: Date, end: Date): number {
  return Math.ceil(elapsedHours(start, end))
}
