import { DomainError } from "./errors"
import type { VehicleSize } from "./sizes"
import { isVehicleSize } from "./sizes"

export const MAX_PLATE_NUMBER_LENGTH = 20

export function normalizePlateNumber(raw: string): string {
  const plateNumber = raw.trim()
  if (!plateNumber || plateNumber.length > MAX_PLATE_NUMBER_LENGTH) {
    throw new DomainError(
      "INVALID_INPUT",
      `Plate number must contain 1 to ${MAX_PLATE_NUMBER_LENGTH} characters.`
    )
  }
  return plateNumber
}

export function parseVehicleSize(raw: number): VehicleSize {
  if (!isVehicleSize(raw)) {
    throw new DomainError("INVALID_INPUT", "Select a valid vehicle size.")
  }
  return raw
}
