import { ParkingType } from "./sizes"

/** Covers the first FLAT_RATE_HOURS of a stay. */
export const FLAT_RATE = 40
export const FLAT_RATE_HOURS = 3
/** Charged per full 24-hour block once a stay is longer than a day. */
export const DAILY_RATE = 5000
export const HOURS_PER_DAY = 24

export const HOURLY_RATE: Readonly<Record<ParkingType, number>> = {
  [ParkingType.SP]: 20,
  [ParkingType.MP]: 60,
  [ParkingType.LP]: 100,
}

export interface FeeInput {
  slotType: ParkingType
  /** Whole billable hours (already rounded up). */
  hours: number
  /**
   * True when the hours continue an earlier visit of the same stay: the flat
   * rate was already paid, so every hour is charged at the hourly rate.
   */
  continuous: boolean
}

/**
 * Fee for a block of whole hours.
 *
 * - New stay: the flat rate covers the first 3 hours, then the slot's hourly
 *   rate applies up to and including hour 24.
 * - Over 24 hours (or exactly 24 on a continuous stay): 5,000 per full
 *   24-hour block plus the hourly rate for the remainder; no flat rate.
 * - Continuous stay under 24 hours: hourly rate only.
 */
export function calculateFee({ slotType, hours, continuous }: FeeInput): number {
  if (!Number.isInteger(hours) || hours < 0) {
    throw new RangeError(`calculateFee: hours must be a non-negative integer, got ${hours}`)
  }
  const hourlyRate = HOURLY_RATE[slotType]

  const chargedByTheDay = continuous ? hours >= HOURS_PER_DAY : hours > HOURS_PER_DAY
  if (chargedByTheDay) {
    const days = Math.floor(hours / HOURS_PER_DAY)
    return days * DAILY_RATE + (hours - days * HOURS_PER_DAY) * hourlyRate
  }

  if (continuous) return hours * hourlyRate
  if (hours <= FLAT_RATE_HOURS) return FLAT_RATE
  return FLAT_RATE + (hours - FLAT_RATE_HOURS) * hourlyRate
}
