export type ParkingLotQuery = {
  id?: string
}

// The size enums are owned by the domain layer and shared with the UI.
export { ParkingType, VehicleSize } from "../lib/serverless/domain/sizes"
