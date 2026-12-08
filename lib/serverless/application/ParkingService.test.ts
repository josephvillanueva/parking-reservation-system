import { beforeEach, describe, expect, it } from "vitest"
import { DomainError } from "../domain/errors"
import { ParkingType, VehicleSize } from "../domain/sizes"
import { ParkingService } from "./ParkingService"
import { InMemoryParkingStore } from "./testing/InMemoryParkingStore"

const t0 = new Date("2026-01-05T08:00:00Z")
const at = (hours: number, minutes = 0) =>
  new Date(t0.getTime() + hours * 3_600_000 + minutes * 60_000)

async function rejection(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError)
    return error as DomainError
  }
  throw new Error("expected the promise to reject")
}

describe("ParkingService", () => {
  let store: InMemoryParkingStore
  let service: ParkingService
  let lot: ReturnType<InMemoryParkingStore["addLot"]>

  // Slot 0: small, far. Slot 1: medium, near. Slot 2: large, nearest.
  beforeEach(() => {
    store = new InMemoryParkingStore()
    service = new ParkingService(store, () => at(0))
    lot = store.addLot([
      { type: ParkingType.SP, distances: [30] },
      { type: ParkingType.MP, distances: [10] },
      { type: ParkingType.LP, distances: [5] },
    ])
  })

  const park = (plateNumber: string, size: number, checkInTime?: Date) =>
    service.park({
      parkingLotId: lot.lotId,
      entryPointId: lot.entryPointIds[0]!,
      plateNumber,
      size,
      checkInTime,
    })

  describe("park", () => {
    it("puts the vehicle in the nearest fitting slot and records the stay", async () => {
      const vehicleId = await park(" ABC123 ", VehicleSize.M)
      const vehicle = store.vehicle(vehicleId)
      expect(vehicle).toMatchObject({
        plateNumber: "ABC123",
        size: VehicleSize.M,
        parkingSlotId: lot.slotIds[2],
        checkInTime: at(0),
        lastEntryPointId: lot.entryPointIds[0],
        lastParkingLotId: lot.lotId,
      })
      expect(store.slot(lot.slotIds[2]!).isAvailable).toBe(false)
    })

    it("validates input before touching the store", async () => {
      expect((await rejection(park("", VehicleSize.S))).message).toBe(
        "Plate number must contain 1 to 20 characters."
      )
      expect((await rejection(park("A", 9))).message).toBe("Select a valid vehicle size.")
      expect(store.counts().vehicles).toBe(0)
    })

    it("rejects an entry point from another lot", async () => {
      const other = store.addLot([{ type: ParkingType.SP, distances: [1] }])
      const error = await rejection(
        service.park({
          parkingLotId: lot.lotId,
          entryPointId: other.entryPointIds[0]!,
          plateNumber: "A",
          size: VehicleSize.S,
        })
      )
      expect(error).toMatchObject({ code: "NOT_FOUND", message: "Entry point not found for this parking lot." })
    })

    it("reports a full lot without creating the vehicle", async () => {
      await park("L1", VehicleSize.L)
      const error = await rejection(park("L2", VehicleSize.L))
      expect(error).toMatchObject({ code: "CONFLICT", message: "No available parking slot." })
      expect(store.counts().vehicles).toBe(1)
    })

    it("rejects a vehicle that is already parked", async () => {
      await park("ABC123", VehicleSize.S)
      expect((await rejection(park("ABC123", VehicleSize.S))).message).toBe("A vehicle is still parked.")
    })

    it("falls back to the next best slot when the first choice was just taken", async () => {
      store.simulateConcurrentClaim(lot.slotIds[2]!)
      const vehicleId = await park("ABC123", VehicleSize.S)
      expect(store.vehicle(vehicleId).parkingSlotId).toBe(lot.slotIds[1])
    })

    it("gives concurrent requests different slots and never double-books", async () => {
      const results = await Promise.allSettled(
        ["A", "B", "C", "D"].map((plate) => park(plate, VehicleSize.S))
      )
      const parked = results.filter((r) => r.status === "fulfilled").map((r) => r.value)
      const slots = parked.map((id) => store.vehicle(id).parkingSlotId)
      expect(parked).toHaveLength(3)
      expect(new Set(slots).size).toBe(3)
      const failure = results.find((r) => r.status === "rejected")
      expect(failure?.status === "rejected" && failure.reason.message).toBe("No available parking slot.")
    })

    it("rolls back the whole transaction when a rule fails midway", async () => {
      const vehicleId = await park("ABC123", VehicleSize.S)
      await service.unpark({ parkingSlotId: lot.slotIds[2]!, checkOutTime: at(2) })
      const before = store.vehicle(vehicleId)
      await rejection(park("ABC123", VehicleSize.S, at(1)))
      expect(store.vehicle(vehicleId)).toEqual(before)
    })

    it("continues the stay for a vehicle returning within the hour", async () => {
      const vehicleId = await park("ABC123", VehicleSize.S)
      await service.unpark({ parkingSlotId: lot.slotIds[2]!, checkOutTime: at(2) })
      await park("ABC123", VehicleSize.S, at(2, 30))
      expect(store.vehicle(vehicleId)).toMatchObject({
        isContinuousRate: true,
        checkInTime: at(0),
        lastCheckInTime: at(2, 30),
      })
    })
  })

  describe("unpark", () => {
    it("charges the fee, frees the slot and keeps the vehicle record", async () => {
      const vehicleId = await park("ABC123", VehicleSize.S)
      expect(await service.unpark({ parkingSlotId: lot.slotIds[2]!, checkOutTime: at(4) })).toBe(vehicleId)
      expect(store.vehicle(vehicleId)).toMatchObject({
        parkingSlotId: null,
        checkOutTime: at(4),
        lastBillPaid: 140,
        totalContinuousBill: 140,
        hoursParked: 4,
      })
      expect(store.slot(lot.slotIds[2]!).isAvailable).toBe(true)
    })

    it("bills a split continuous stay like one straight stay", async () => {
      const vehicleId = await park("ABC123", VehicleSize.S)
      await service.unpark({ parkingSlotId: lot.slotIds[2]!, checkOutTime: at(2) })
      await park("ABC123", VehicleSize.S, at(2, 30))
      await service.unpark({ parkingSlotId: lot.slotIds[2]!, checkOutTime: at(6) })
      // 2 h + 3.5 h (billed as 4 h): 6 h in a large slot.
      expect(store.vehicle(vehicleId).totalContinuousBill).toBe(40 + 3 * 100)
    })

    it("reports an empty slot", async () => {
      const error = await rejection(service.unpark({ parkingSlotId: lot.slotIds[0]! }))
      expect(error).toMatchObject({ code: "NOT_FOUND", message: "There is no vehicle parked." })
    })

    it("rejects a check-out before the check-in and changes nothing", async () => {
      const vehicleId = await park("ABC123", VehicleSize.S, at(5))
      const error = await rejection(service.unpark({ parkingSlotId: lot.slotIds[2]!, checkOutTime: at(4) }))
      expect(error.message).toBe("Check out time should be later than previous check in time.")
      expect(store.vehicle(vehicleId).parkingSlotId).toBe(lot.slotIds[2])
    })
  })

  describe("quoteFee", () => {
    it("quotes the fee without changing state", async () => {
      const vehicleId = await park("ABC123", VehicleSize.S)
      expect(await service.quoteFee(vehicleId, at(5))).toBe(240)
      expect(store.vehicle(vehicleId).checkOutTime).toBeNull()
    })

    it("refuses to quote a vehicle that is not parked", async () => {
      const vehicleId = await park("ABC123", VehicleSize.S)
      await service.unpark({ parkingSlotId: lot.slotIds[2]!, checkOutTime: at(1) })
      expect((await rejection(service.quoteFee(vehicleId, at(2)))).code).toBe("NOT_FOUND")
      expect((await rejection(service.quoteFee(999, at(2)))).code).toBe("NOT_FOUND")
    })
  })

  describe("createParkingLot", () => {
    it("creates the entrances and slots from a validated plan", async () => {
      const before = store.counts()
      await new ParkingService(store, () => at(0), () => 42).createParkingLot({
        smallSlots: 2,
        mediumSlots: 3,
        largeSlots: 4,
        entryPoints: 5,
      })
      const after = store.counts()
      expect(after.lots - before.lots).toBe(1)
      expect(after.entryPoints - before.entryPoints).toBe(5)
      expect(after.slots - before.slots).toBe(9)
    })

    it("rejects an invalid layout without writing anything", async () => {
      const before = store.counts()
      await rejection(
        service.createParkingLot({ smallSlots: 1, mediumSlots: 1, largeSlots: 1, entryPoints: 2 })
      )
      expect(store.counts()).toEqual(before)
    })
  })
})
