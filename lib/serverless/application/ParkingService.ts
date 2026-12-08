import { rankSlotCandidates } from "../domain/allocation"
import { DomainError } from "../domain/errors"
import { planParkingLot, randomInteger } from "../domain/parkingLot"
import type { ParkingLotLayout, RandomInteger } from "../domain/parkingLot"
import { beginStay, endStay, quoteFee } from "../domain/stay"
import { normalizePlateNumber, parseVehicleSize } from "../domain/vehicle"
import type { UnitOfWork } from "./ports"

export interface ParkCommand {
  parkingLotId: number
  entryPointId: number
  plateNumber: string
  size: number
  checkInTime?: Date | null
}

export interface UnparkCommand {
  parkingSlotId: number
  checkOutTime?: Date | null
}

export type Clock = () => Date

/**
 * Parking use cases. Business rules live in lib/serverless/domain; this class
 * only loads state, applies the rules and persists the result inside one
 * transaction. Every command returns the id of the vehicle or lot it changed
 * so the caller can load whatever view it needs.
 */
export class ParkingService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly now: Clock = () => new Date(),
    private readonly random: RandomInteger = randomInteger
  ) {}

  async createParkingLot(layout: ParkingLotLayout): Promise<number> {
    const plan = planParkingLot(layout, this.random)
    return this.uow.transaction((store) => store.insertParkingLot(plan))
  }

  async park(command: ParkCommand): Promise<number> {
    const plateNumber = normalizePlateNumber(command.plateNumber)
    const size = parseVehicleSize(command.size)
    const entryTime = command.checkInTime ?? this.now()
    const { parkingLotId, entryPointId } = command

    return this.uow.transaction(async (store) => {
      if (!(await store.entryPointExists(parkingLotId, entryPointId))) {
        throw new DomainError("NOT_FOUND", "Entry point not found for this parking lot.")
      }

      // Lock the vehicle first so two requests for the same plate serialize,
      // and validate its stay before claiming a slot.
      const vehicle = await store.lockVehicleByPlate(plateNumber)
      const stay = beginStay(vehicle, parkingLotId, entryTime)

      // The candidate list is read without locks and may be stale by the time
      // it is used, so each choice is re-checked under a row lock. A slot
      // taken by a concurrent request is skipped in favour of the next best.
      const candidates = rankSlotCandidates(
        await store.findAvailableSlots(parkingLotId, entryPointId),
        size
      )
      let slotId: number | null = null
      for (const candidate of candidates) {
        const slot = await store.lockSlot(candidate.slotId)
        if (slot?.isAvailable) {
          slotId = slot.id
          break
        }
      }
      if (slotId === null) throw new DomainError("CONFLICT", "No available parking slot.")

      let vehicleId: number
      if (vehicle) {
        vehicleId = vehicle.id
        await store.updateVehicleStay(vehicleId, { ...stay, lastEntryPointId: entryPointId })
      } else {
        vehicleId = await store.insertVehicle({
          ...stay,
          plateNumber,
          size,
          lastEntryPointId: entryPointId,
        })
      }
      await store.occupySlot(slotId, vehicleId)
      return vehicleId
    })
  }

  async unpark(command: UnparkCommand): Promise<number> {
    const exitTime = command.checkOutTime ?? this.now()

    return this.uow.transaction(async (store) => {
      const slot = await store.lockSlot(command.parkingSlotId)
      const vehicle = slot ? await store.lockVehicleInSlot(slot.id) : null
      if (!slot || !vehicle) throw new DomainError("NOT_FOUND", "There is no vehicle parked.")

      await store.recordCheckOut(vehicle.id, endStay(vehicle, slot.type, exitTime))
      await store.releaseSlot(slot.id)
      return vehicle.id
    })
  }

  /** Fee the vehicle would pay if it left at `exitTime`. Read-only. */
  async quoteFee(vehicleId: number, exitTime: Date): Promise<number> {
    const vehicle = await this.uow.reader.findVehicle(vehicleId)
    if (!vehicle) throw new DomainError("NOT_FOUND", "Vehicle not found.")
    const slot =
      vehicle.parkingSlotId === null ? null : await this.uow.reader.findSlot(vehicle.parkingSlotId)
    if (!slot) throw new DomainError("NOT_FOUND", "There is no vehicle parked.")
    return quoteFee(vehicle, slot.type, exitTime)
  }
}
