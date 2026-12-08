import type { DataSource, EntityManager } from "typeorm"
import { QueryFailedError } from "typeorm"
import type {
  NewVehicle,
  ParkingStore,
  SlotRecord,
  UnitOfWork,
  VehicleRecord,
} from "../application/ports"
import type { SlotCandidate } from "../domain/allocation"
import { DomainError } from "../domain/errors"
import type { ParkingLotPlan } from "../domain/parkingLot"
import type { StayEnd, StayStart } from "../domain/stay"
import { EntryPoint } from "../entities/EntryPoint"
import { EntryPointToParkingSlotDistance } from "../entities/EntryPointToParkingSlotDistance"
import { ParkingLot } from "../entities/ParkingLot"
import { ParkingSlot } from "../entities/ParkingSlot"
import { Vehicle } from "../entities/Vehicle"

const PG_UNIQUE_VIOLATION = "23505"

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof QueryFailedError &&
    (error.driverError as { code?: string } | undefined)?.code === PG_UNIQUE_VIOLATION
  )
}

/**
 * ParkingStore over a TypeORM EntityManager. Locking reads use
 * `SELECT ... FOR UPDATE` on a single table (PostgreSQL rejects FOR UPDATE on
 * the nullable side of an outer join), so related rows are read separately.
 */
export class TypeOrmParkingStore implements ParkingStore {
  constructor(private readonly manager: EntityManager) {}

  async entryPointExists(parkingLotId: number, entryPointId: number): Promise<boolean> {
    return this.manager.exists(EntryPoint, {
      where: { id: entryPointId, parkingLot: { id: parkingLotId } },
    })
  }

  async findAvailableSlots(parkingLotId: number, entryPointId: number): Promise<SlotCandidate[]> {
    const rows = await this.manager
      .createQueryBuilder(EntryPointToParkingSlotDistance, "distance")
      .innerJoin("distance.parkingSlot", "slot")
      .select("slot.id", "slotId")
      .addSelect("slot.type", "slotType")
      .addSelect("distance.distance", "distance")
      .where("distance.entryPointId = :entryPointId", { entryPointId })
      .andWhere("slot.parkingLotId = :parkingLotId", { parkingLotId })
      .andWhere("slot.isAvailable = true")
      .getRawMany<{ slotId: number; slotType: string; distance: string }>()

    return rows.map((row) => ({
      slotId: Number(row.slotId),
      slotType: Number(row.slotType),
      distance: Number(row.distance),
    }))
  }

  private async readSlot(slotId: number, lock: boolean): Promise<SlotRecord | null> {
    const query = this.manager
      .createQueryBuilder(ParkingSlot, "slot")
      .select("slot.id", "id")
      .addSelect("slot.type", "type")
      .addSelect("slot.isAvailable", "isAvailable")
      .addSelect("slot.parkingLotId", "parkingLotId")
      .where("slot.id = :slotId", { slotId })
    if (lock) query.setLock("pessimistic_write")

    const row = await query.getRawOne<{
      id: number
      type: string
      isAvailable: boolean
      parkingLotId: number
    }>()
    if (!row) return null
    return {
      id: Number(row.id),
      type: Number(row.type),
      parkingLotId: Number(row.parkingLotId),
      isAvailable: row.isAvailable,
    }
  }

  lockSlot(slotId: number): Promise<SlotRecord | null> {
    return this.readSlot(slotId, true)
  }

  findSlot(slotId: number): Promise<SlotRecord | null> {
    return this.readSlot(slotId, false)
  }

  private async readVehicle(
    where: { id: number } | { plateNumber: string },
    lock: boolean
  ): Promise<VehicleRecord | null> {
    const query = this.manager
      .createQueryBuilder(Vehicle, "vehicle")
      .addSelect("vehicle.lastParkingLotId", "vehicle_lastParkingLotId")
    if ("id" in where) query.where("vehicle.id = :id", where)
    else query.where("vehicle.plateNumber = :plateNumber", where)
    if (lock) query.setLock("pessimistic_write")

    const { entities, raw } = await query.getRawAndEntities<{
      vehicle_lastParkingLotId: number | null
    }>()
    const vehicle = entities[0]
    if (!vehicle) return null
    const lastParkingLotId = raw[0]?.vehicle_lastParkingLotId ?? null

    // The slot owns the join column, so look it up from that side.
    const slot = await this.manager
      .createQueryBuilder(ParkingSlot, "slot")
      .select("slot.id", "id")
      .where("slot.vehicleId = :vehicleId", { vehicleId: vehicle.id })
      .getRawOne<{ id: number }>()

    return {
      id: vehicle.id,
      plateNumber: vehicle.plateNumber,
      size: Number(vehicle.size),
      parkingSlotId: slot ? Number(slot.id) : null,
      lastParkingLotId: lastParkingLotId === null ? null : Number(lastParkingLotId),
      checkInTime: vehicle.checkInTime,
      lastCheckInTime: vehicle.lastCheckInTime,
      checkOutTime: vehicle.checkOutTime,
      hoursParked: vehicle.hoursParked,
      totalContinuousBill: vehicle.totalContinuousBill,
      isContinuousRate: vehicle.isContinuousRate,
    }
  }

  lockVehicleByPlate(plateNumber: string): Promise<VehicleRecord | null> {
    return this.readVehicle({ plateNumber }, true)
  }

  async lockVehicleInSlot(slotId: number): Promise<VehicleRecord | null> {
    const raw = await this.manager
      .createQueryBuilder(ParkingSlot, "slot")
      .select("slot.vehicleId", "vehicleId")
      .where("slot.id = :slotId", { slotId })
      .getRawOne<{ vehicleId: number | null }>()
    return raw?.vehicleId ? this.readVehicle({ id: Number(raw.vehicleId) }, true) : null
  }

  findVehicle(vehicleId: number): Promise<VehicleRecord | null> {
    return this.readVehicle({ id: vehicleId }, false)
  }

  async insertVehicle(vehicle: NewVehicle): Promise<number> {
    const { lastEntryPointId, lastParkingLotId, ...columns } = vehicle
    try {
      const saved = await this.manager.save(
        this.manager.create(Vehicle, {
          ...columns,
          lastEntryPoint: { id: lastEntryPointId },
          lastParkingLot: lastParkingLotId === null ? null : { id: lastParkingLotId },
        })
      )
      return saved.id
    } catch (error) {
      // Another request registered the same plate since we looked it up.
      if (isUniqueViolation(error)) {
        throw new DomainError("CONFLICT", "This vehicle was just parked by another request.")
      }
      throw error
    }
  }

  async updateVehicleStay(
    vehicleId: number,
    stay: StayStart & { lastEntryPointId: number }
  ): Promise<void> {
    const { lastEntryPointId, lastParkingLotId, ...columns } = stay
    await this.manager.update(Vehicle, vehicleId, {
      ...columns,
      lastEntryPoint: { id: lastEntryPointId },
      lastParkingLot: lastParkingLotId === null ? null : { id: lastParkingLotId },
    })
  }

  async recordCheckOut(vehicleId: number, stayEnd: StayEnd): Promise<void> {
    await this.manager.update(Vehicle, vehicleId, stayEnd)
  }

  async occupySlot(slotId: number, vehicleId: number): Promise<void> {
    await this.manager.update(ParkingSlot, slotId, { vehicle: { id: vehicleId }, isAvailable: false })
  }

  async releaseSlot(slotId: number): Promise<void> {
    await this.manager.update(ParkingSlot, slotId, { vehicle: null, isAvailable: true })
  }

  async insertParkingLot(plan: ParkingLotPlan): Promise<number> {
    const lot = await this.manager.save(
      this.manager.create(ParkingLot, { entryPointsCount: plan.entryPointNames.length })
    )
    const entryPoints = await this.manager.save(
      plan.entryPointNames.map((name) => this.manager.create(EntryPoint, { name, parkingLot: lot }))
    )
    const slots = await this.manager.save(
      plan.slots.map(({ type }) => this.manager.create(ParkingSlot, { type, parkingLot: lot }))
    )
    await this.manager.save(
      plan.slots.flatMap(({ distances }, slotIndex) =>
        entryPoints.map((entryPoint, entryIndex) =>
          this.manager.create(EntryPointToParkingSlotDistance, {
            parkingSlot: slots[slotIndex],
            entryPoint,
            distance: distances[entryIndex],
          })
        )
      )
    )
    return lot.id
  }
}

export class TypeOrmUnitOfWork implements UnitOfWork {
  constructor(private readonly dataSource: DataSource) {}

  get reader(): ParkingStore {
    return new TypeOrmParkingStore(this.dataSource.manager)
  }

  transaction<T>(work: (store: ParkingStore) => Promise<T>): Promise<T> {
    // READ COMMITTED is enough: every row a decision depends on is locked
    // with FOR UPDATE, which re-reads the latest committed version.
    return this.dataSource.transaction("READ COMMITTED", (manager) =>
      work(new TypeOrmParkingStore(manager))
    )
  }
}
