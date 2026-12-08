import { DomainError } from "./errors"
import { calculateFee, FLAT_RATE_HOURS } from "./fees"
import type { ParkingType } from "./sizes"
import { billableHours, elapsedHours } from "./time"

/** A vehicle that re-enters within this many hours of leaving continues its stay. */
export const CONTINUOUS_STAY_WINDOW_HOURS = 1

/**
 * The billing state of one vehicle, as persisted between visits. A stay can
 * span several visits when the vehicle returns within the continuous window.
 */
export interface VehicleStay {
  /** Slot currently occupied, or null when the vehicle is not parked. */
  parkingSlotId: number | null
  lastParkingLotId: number | null
  /** Start of the stay. Kept across visits of a continuous stay. */
  checkInTime: Date
  /** Start of the current (or most recent) visit. */
  lastCheckInTime: Date | null
  /** End of the most recent visit. */
  checkOutTime: Date | null
  /** Exact hours parked across the visits of the current stay. */
  hoursParked: number
  /** Fees paid across the visits of the current stay. */
  totalContinuousBill: number
  isContinuousRate: boolean
}

/** Stay fields to persist when a vehicle parks. */
export type StayStart = Omit<VehicleStay, "parkingSlotId">

/** Stay fields to persist when a vehicle leaves. */
export interface StayEnd {
  checkOutTime: Date
  lastBillPaid: number
  totalContinuousBill: number
  hoursParked: number
}

export function isContinuousReEntry(previousCheckOut: Date | null, entryTime: Date): boolean {
  if (!previousCheckOut) return false
  // Re-entry time is rounded up to whole hours, so anything up to and
  // including exactly 60 minutes after leaving counts as continuous.
  return billableHours(previousCheckOut, entryTime) <= CONTINUOUS_STAY_WINDOW_HOURS
}

function freshStay(parkingLotId: number, entryTime: Date): StayStart {
  return {
    lastParkingLotId: parkingLotId,
    checkInTime: entryTime,
    lastCheckInTime: entryTime,
    checkOutTime: null,
    hoursParked: 0,
    totalContinuousBill: 0,
    isContinuousRate: false,
  }
}

/**
 * Decides how a visit starts: a brand-new stay, a new stay for a returning
 * vehicle, or the continuation of the previous stay.
 *
 * @param previous the vehicle's stored state, or null for a first visit
 */
export function beginStay(
  previous: VehicleStay | null,
  parkingLotId: number,
  entryTime: Date
): StayStart {
  if (Number.isNaN(entryTime.getTime())) {
    throw new DomainError("INVALID_INPUT", "Enter a valid check in time.")
  }
  if (!previous) return freshStay(parkingLotId, entryTime)
  if (previous.parkingSlotId !== null) {
    throw new DomainError("CONFLICT", "A vehicle is still parked.")
  }
  // A visit to a different lot never continues a stay from another lot.
  if (previous.lastParkingLotId !== parkingLotId) return freshStay(parkingLotId, entryTime)

  if (previous.checkOutTime && entryTime < previous.checkOutTime) {
    throw new DomainError(
      "INVALID_INPUT",
      "Check in time should be later than previous check out time."
    )
  }

  if (isContinuousReEntry(previous.checkOutTime, entryTime)) {
    return {
      lastParkingLotId: parkingLotId,
      checkInTime: previous.checkInTime,
      lastCheckInTime: entryTime,
      checkOutTime: previous.checkOutTime,
      hoursParked: previous.hoursParked,
      totalContinuousBill: previous.totalContinuousBill,
      isContinuousRate: true,
    }
  }

  return { ...freshStay(parkingLotId, entryTime), checkOutTime: previous.checkOutTime }
}

function assertExitAfterEntry(stay: VehicleStay, exitTime: Date): void {
  if (Number.isNaN(exitTime.getTime())) {
    throw new DomainError("INVALID_INPUT", "Enter a valid check out time.")
  }
  const visitStart = stay.lastCheckInTime ?? stay.checkInTime
  if (exitTime < visitStart) {
    throw new DomainError(
      "INVALID_INPUT",
      "Check out time should be later than previous check in time."
    )
  }
}

/**
 * Fee for the current visit if the vehicle leaves at `exitTime`.
 *
 * On a continuous stay the hours already parked count toward the flat-rate
 * window and the flat rate is not charged again, so splitting a stay into
 * several visits never costs more than parking straight through.
 */
export function quoteFee(stay: VehicleStay, slotType: ParkingType, exitTime: Date): number {
  assertExitAfterEntry(stay, exitTime)

  if (!stay.isContinuousRate || !stay.lastCheckInTime) {
    return calculateFee({
      slotType,
      hours: billableHours(stay.checkInTime, exitTime),
      continuous: false,
    })
  }

  const visitHours = billableHours(stay.lastCheckInTime, exitTime)
  const hoursBeforeVisit = Math.ceil(stay.hoursParked)
  if (Math.ceil(stay.hoursParked + visitHours) <= FLAT_RATE_HOURS) return 0

  // Only the part of this visit beyond the flat-rate window is charged.
  const flatHoursLeft = Math.max(0, FLAT_RATE_HOURS - hoursBeforeVisit)
  return calculateFee({ slotType, hours: visitHours - flatHoursLeft, continuous: true })
}

export function endStay(stay: VehicleStay, slotType: ParkingType, exitTime: Date): StayEnd {
  const fee = quoteFee(stay, slotType, exitTime)
  return {
    checkOutTime: exitTime,
    lastBillPaid: fee,
    totalContinuousBill: stay.totalContinuousBill + fee,
    hoursParked:
      stay.hoursParked + elapsedHours(stay.lastCheckInTime ?? stay.checkInTime, exitTime),
  }
}
