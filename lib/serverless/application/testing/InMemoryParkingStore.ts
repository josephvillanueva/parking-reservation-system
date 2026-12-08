import type { SlotCandidate } from "../../domain/allocation"
import type { ParkingLotPlan } from "../../domain/parkingLot"
import type { ParkingType } from "../../domain/sizes"
import type { StayEnd, StayStart } from "../../domain/stay"
import type { NewVehicle, ParkingStore, SlotRecord, UnitOfWork, VehicleRecord } from "../ports"

interface StoredVehicle extends Omit<VehicleRecord, "parkingSlotId"> {
  lastEntryPointId: number | null
  lastBillPaid: number | null
}

interface StoredSlot extends SlotRecord {
  vehicleId: number | null
  /** Distance by entry point id. */
  distances: Map<number, number>
}

interface Snapshot {
  vehicles: Map<number, StoredVehicle>
  slots: Map<number, StoredSlot>
  entryPoints: Map<number, { parkingLotId: number; name: string }>
  lots: Set<number>
  nextId: number
}

function cloneSnapshot(source: Snapshot): Snapshot {
  return {
    vehicles: new Map([...source.vehicles].map(([id, v]) => [id, { ...v }])),
    slots: new Map(
      [...source.slots].map(([id, s]) => [id, { ...s, distances: new Map(s.distances) }])
    ),
    entryPoints: new Map([...source.entryPoints].map(([id, e]) => [id, { ...e }])),
    lots: new Set(source.lots),
    nextId: source.nextId,
  }
}

/**
 * In-memory ParkingStore and UnitOfWork for unit tests. Transactions run one at
 * a time against a copy of the state that is committed only on success, which
 * mirrors the serialization the real row locks provide.
 * `simulateConcurrentClaim` lets a test model another request taking a slot
 * between the unlocked candidate read and the row lock.
 */
export class InMemoryParkingStore implements UnitOfWork {
  private state: Snapshot = {
    vehicles: new Map(),
    slots: new Map(),
    entryPoints: new Map(),
    lots: new Set(),
    nextId: 1,
  }
  private queue: Promise<unknown> = Promise.resolve()
  private readonly claimedElsewhere = new Set<number>()

  get reader(): ParkingStore {
    return this.storeFor(this.state)
  }

  transaction<T>(work: (store: ParkingStore) => Promise<T>): Promise<T> {
    const run = async () => {
      const draft = cloneSnapshot(this.state)
      const result = await work(this.storeFor(draft))
      this.state = draft
      return result
    }
    const result = this.queue.then(run, run)
    this.queue = result.catch(() => undefined)
    return result
  }

  // Test helpers -----------------------------------------------------------

  addLot(slots: Array<{ type: ParkingType; distances: number[] }>, entryPoints = 1) {
    const lotId = this.state.nextId++
    this.state.lots.add(lotId)
    const entryPointIds = Array.from({ length: entryPoints }, (_, index) => {
      const id = this.state.nextId++
      this.state.entryPoints.set(id, { parkingLotId: lotId, name: `Entry ${index}` })
      return id
    })
    const slotIds = slots.map(({ type, distances }) => {
      const id = this.state.nextId++
      this.state.slots.set(id, {
        id,
        type,
        parkingLotId: lotId,
        isAvailable: true,
        vehicleId: null,
        distances: new Map(entryPointIds.map((entryId, index) => [entryId, distances[index] ?? 0])),
      })
      return id
    })
    return { lotId, entryPointIds, slotIds }
  }

  vehicle(id: number) {
    const vehicle = this.state.vehicles.get(id)
    if (!vehicle) throw new Error(`No vehicle ${id}`)
    return { ...vehicle, parkingSlotId: this.slotOf(this.state, id) }
  }

  slot(id: number) {
    const slot = this.state.slots.get(id)
    if (!slot) throw new Error(`No slot ${id}`)
    return slot
  }

  counts() {
    return {
      lots: this.state.lots.size,
      entryPoints: this.state.entryPoints.size,
      slots: this.state.slots.size,
      vehicles: this.state.vehicles.size,
    }
  }

  /**
   * The slot still looks available to unlocked reads, but is found taken once
   * a transaction locks it, as if another request committed in between.
   */
  simulateConcurrentClaim(slotId: number) {
    this.claimedElsewhere.add(slotId)
  }

  // ParkingStore over one snapshot -------------------------------------------

  private slotOf(state: Snapshot, vehicleId: number): number | null {
    for (const slot of state.slots.values()) if (slot.vehicleId === vehicleId) return slot.id
    return null
  }

  private toRecord(state: Snapshot, vehicle: StoredVehicle | undefined): VehicleRecord | null {
    if (!vehicle) return null
    return { ...vehicle, parkingSlotId: this.slotOf(state, vehicle.id) }
  }

  private storeFor(state: Snapshot): ParkingStore {
    const slotRecord = (slot: StoredSlot | undefined): SlotRecord | null =>
      slot
        ? { id: slot.id, type: slot.type, parkingLotId: slot.parkingLotId, isAvailable: slot.isAvailable }
        : null
    const requireVehicle = (id: number) => {
      const vehicle = state.vehicles.get(id)
      if (!vehicle) throw new Error(`No vehicle ${id}`)
      return vehicle
    }
    const requireSlot = (id: number) => {
      const slot = state.slots.get(id)
      if (!slot) throw new Error(`No slot ${id}`)
      return slot
    }

    return {
      entryPointExists: async (parkingLotId, entryPointId) =>
        state.entryPoints.get(entryPointId)?.parkingLotId === parkingLotId,

      findAvailableSlots: async (parkingLotId, entryPointId) => {
        const candidates: SlotCandidate[] = []
        for (const slot of state.slots.values()) {
          const distance = slot.distances.get(entryPointId)
          if (slot.parkingLotId === parkingLotId && slot.isAvailable && distance !== undefined) {
            candidates.push({ slotId: slot.id, slotType: slot.type, distance })
          }
        }
        return candidates
      },

      lockSlot: async (slotId) => {
        const slot = state.slots.get(slotId)
        if (slot && this.claimedElsewhere.has(slotId)) slot.isAvailable = false
        return slotRecord(slot)
      },

      findSlot: async (slotId) => slotRecord(state.slots.get(slotId)),

      lockVehicleByPlate: async (plateNumber) =>
        this.toRecord(
          state,
          [...state.vehicles.values()].find((vehicle) => vehicle.plateNumber === plateNumber)
        ),

      lockVehicleInSlot: async (slotId) => {
        const vehicleId = state.slots.get(slotId)?.vehicleId
        return vehicleId ? this.toRecord(state, state.vehicles.get(vehicleId)) : null
      },

      findVehicle: async (vehicleId) => this.toRecord(state, state.vehicles.get(vehicleId)),

      insertVehicle: async (vehicle: NewVehicle) => {
        const id = state.nextId++
        state.vehicles.set(id, { ...vehicle, id, lastBillPaid: null })
        return id
      },

      updateVehicleStay: async (vehicleId, stay: StayStart & { lastEntryPointId: number }) => {
        Object.assign(requireVehicle(vehicleId), stay)
      },

      recordCheckOut: async (vehicleId, stayEnd: StayEnd) => {
        Object.assign(requireVehicle(vehicleId), stayEnd)
      },

      occupySlot: async (slotId, vehicleId) => {
        Object.assign(requireSlot(slotId), { vehicleId, isAvailable: false })
      },

      releaseSlot: async (slotId) => {
        Object.assign(requireSlot(slotId), { vehicleId: null, isAvailable: true })
      },

      insertParkingLot: async (plan: ParkingLotPlan) => {
        const lotId = state.nextId++
        state.lots.add(lotId)
        const entryIds = plan.entryPointNames.map((name) => {
          const id = state.nextId++
          state.entryPoints.set(id, { parkingLotId: lotId, name })
          return id
        })
        for (const planned of plan.slots) {
          const id = state.nextId++
          state.slots.set(id, {
            id,
            type: planned.type,
            parkingLotId: lotId,
            isAvailable: true,
            vehicleId: null,
            distances: new Map(entryIds.map((entryId, index) => [entryId, planned.distances[index] ?? 0])),
          })
        }
        return lotId
      },
    }
  }
}
