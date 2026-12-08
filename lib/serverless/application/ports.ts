import type { SlotCandidate } from "../domain/allocation"
import type { ParkingLotPlan } from "../domain/parkingLot"
import type { ParkingType, VehicleSize } from "../domain/sizes"
import type { StayEnd, StayStart, VehicleStay } from "../domain/stay"

/**
 * Persistence ports for the parking use cases. The TypeORM adapter lives in
 * lib/serverless/infrastructure; tests use an in-memory fake. Methods named
 * `lock*` must take a row lock that is held until the transaction ends.
 */

export interface VehicleRecord extends VehicleStay {
  id: number
  plateNumber: string
  size: VehicleSize
}

export interface SlotRecord {
  id: number
  type: ParkingType
  parkingLotId: number
  isAvailable: boolean
}

export interface NewVehicle extends StayStart {
  plateNumber: string
  size: VehicleSize
  lastEntryPointId: number
}

export interface ParkingStore {
  entryPointExists(parkingLotId: number, entryPointId: number): Promise<boolean>
  /** Available slots of the lot with their distance from the given entrance. */
  findAvailableSlots(parkingLotId: number, entryPointId: number): Promise<SlotCandidate[]>
  lockSlot(slotId: number): Promise<SlotRecord | null>
  findSlot(slotId: number): Promise<SlotRecord | null>
  lockVehicleByPlate(plateNumber: string): Promise<VehicleRecord | null>
  lockVehicleInSlot(slotId: number): Promise<VehicleRecord | null>
  findVehicle(vehicleId: number): Promise<VehicleRecord | null>
  insertVehicle(vehicle: NewVehicle): Promise<number>
  updateVehicleStay(vehicleId: number, stay: StayStart & { lastEntryPointId: number }): Promise<void>
  recordCheckOut(vehicleId: number, stayEnd: StayEnd): Promise<void>
  occupySlot(slotId: number, vehicleId: number): Promise<void>
  releaseSlot(slotId: number): Promise<void>
  insertParkingLot(plan: ParkingLotPlan): Promise<number>
}

export interface UnitOfWork {
  /** Runs `work` in one database transaction; rolls back if it throws. */
  transaction<T>(work: (store: ParkingStore) => Promise<T>): Promise<T>
  /** Store for reads that need no transaction. */
  readonly reader: ParkingStore
}
