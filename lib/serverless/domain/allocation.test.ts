import { describe, expect, it } from "vitest"
import { rankSlotCandidates, selectNearestSlot } from "./allocation"
import type { SlotCandidate } from "./allocation"
import { ParkingType, VehicleSize } from "./sizes"

const slot = (slotId: number, slotType: ParkingType, distance: number): SlotCandidate => ({
  slotId,
  slotType,
  distance,
})

describe("selectNearestSlot", () => {
  it("picks the slot closest to the entrance", () => {
    const candidates = [slot(1, ParkingType.SP, 30), slot(2, ParkingType.SP, 10), slot(3, ParkingType.SP, 20)]
    expect(selectNearestSlot(candidates, VehicleSize.S)?.slotId).toBe(2)
  })

  it("lets small vehicles use any slot size", () => {
    expect(selectNearestSlot([slot(1, ParkingType.LP, 1)], VehicleSize.S)?.slotId).toBe(1)
    expect(selectNearestSlot([slot(1, ParkingType.MP, 1)], VehicleSize.S)?.slotId).toBe(1)
  })

  it("keeps medium vehicles out of small slots", () => {
    const candidates = [slot(1, ParkingType.SP, 1), slot(2, ParkingType.MP, 50), slot(3, ParkingType.LP, 40)]
    expect(selectNearestSlot(candidates, VehicleSize.M)?.slotId).toBe(3)
  })

  it("allows large vehicles only in large slots", () => {
    const candidates = [slot(1, ParkingType.SP, 1), slot(2, ParkingType.MP, 2), slot(3, ParkingType.LP, 99)]
    expect(selectNearestSlot(candidates, VehicleSize.L)?.slotId).toBe(3)
  })

  it("prefers the smaller slot on equal distance", () => {
    const candidates = [slot(1, ParkingType.LP, 10), slot(2, ParkingType.MP, 10), slot(3, ParkingType.SP, 10)]
    expect(selectNearestSlot(candidates, VehicleSize.S)?.slotId).toBe(3)
  })

  it("breaks a full tie on the lowest slot id", () => {
    const candidates = [slot(9, ParkingType.SP, 10), slot(4, ParkingType.SP, 10)]
    expect(selectNearestSlot(candidates, VehicleSize.S)?.slotId).toBe(4)
  })

  it("returns null when nothing fits", () => {
    expect(selectNearestSlot([slot(1, ParkingType.SP, 1)], VehicleSize.L)).toBeNull()
    expect(selectNearestSlot([], VehicleSize.S)).toBeNull()
  })
})

describe("rankSlotCandidates", () => {
  it("orders every fitting slot best first without mutating the input", () => {
    const candidates = [slot(1, ParkingType.LP, 5), slot(2, ParkingType.SP, 1), slot(3, ParkingType.MP, 5)]
    const snapshot = [...candidates]
    expect(rankSlotCandidates(candidates, VehicleSize.M).map((c) => c.slotId)).toEqual([3, 1])
    expect(candidates).toEqual(snapshot)
  })
})
