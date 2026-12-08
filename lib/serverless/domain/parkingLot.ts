import { DomainError } from "./errors"
import { ParkingType } from "./sizes"

export const MIN_SLOTS_PER_SIZE = 1
export const MAX_SLOTS_PER_SIZE = 20
export const MIN_ENTRY_POINTS = 3
export const MAX_ENTRY_POINTS = 10
export const MIN_DISTANCE = 1
export const MAX_DISTANCE = 500

export interface ParkingLotLayout {
  smallSlots: number
  mediumSlots: number
  largeSlots: number
  entryPoints: number
}

export interface PlannedSlot {
  type: ParkingType
  /** Distance to each entry point, in the same order as `entryPointNames`. */
  distances: number[]
}

export interface ParkingLotPlan {
  entryPointNames: string[]
  slots: PlannedSlot[]
}

/** Returns an integer in [min, max]. Injected so plans are reproducible in tests. */
export type RandomInteger = (min: number, max: number) => number

export const randomInteger: RandomInteger = (min, max) =>
  Math.floor(Math.random() * (max - min + 1)) + min

function assertIntegerInRange(value: number, min: number, max: number, label: string): void {
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new DomainError("INVALID_INPUT", `${label} must be a whole number from ${min} to ${max}.`)
  }
}

/** Entry Point A, Entry Point B, ... */
export function entryPointName(index: number): string {
  return `Entry Point ${String.fromCharCode("A".charCodeAt(0) + index)}`
}

/**
 * Validates a requested layout and expands it into the entrances and slots to
 * create. Slots are listed small, then medium, then large; every slot gets a
 * random distance to every entrance.
 */
export function planParkingLot(
  layout: ParkingLotLayout,
  random: RandomInteger = randomInteger
): ParkingLotPlan {
  assertIntegerInRange(layout.smallSlots, MIN_SLOTS_PER_SIZE, MAX_SLOTS_PER_SIZE, "Small slot count")
  assertIntegerInRange(layout.mediumSlots, MIN_SLOTS_PER_SIZE, MAX_SLOTS_PER_SIZE, "Medium slot count")
  assertIntegerInRange(layout.largeSlots, MIN_SLOTS_PER_SIZE, MAX_SLOTS_PER_SIZE, "Large slot count")
  assertIntegerInRange(layout.entryPoints, MIN_ENTRY_POINTS, MAX_ENTRY_POINTS, "Entry point count")

  const entryPointNames = Array.from({ length: layout.entryPoints }, (_, index) =>
    entryPointName(index)
  )
  const slotTypes: ParkingType[] = [
    ...Array<ParkingType>(layout.smallSlots).fill(ParkingType.SP),
    ...Array<ParkingType>(layout.mediumSlots).fill(ParkingType.MP),
    ...Array<ParkingType>(layout.largeSlots).fill(ParkingType.LP),
  ]
  const slots = slotTypes.map((type) => ({
    type,
    distances: entryPointNames.map(() => random(MIN_DISTANCE, MAX_DISTANCE)),
  }))

  return { entryPointNames, slots }
}
