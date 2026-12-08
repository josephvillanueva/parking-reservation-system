/**
 * Slot and vehicle sizes share one ordinal scale: a vehicle fits any slot
 * whose value is greater than or equal to its own. The numeric values are
 * persisted (as PostgreSQL enum labels) and exposed through GraphQL, so they
 * must not change.
 */
export enum ParkingType {
  SP = 1,
  MP = 2,
  LP = 3,
}

export enum VehicleSize {
  S = 1,
  M = 2,
  L = 3,
}

export function isVehicleSize(value: number): value is VehicleSize {
  return value === VehicleSize.S || value === VehicleSize.M || value === VehicleSize.L
}

export function fitsSlot(vehicleSize: VehicleSize, slotType: ParkingType): boolean {
  return slotType >= vehicleSize
}
