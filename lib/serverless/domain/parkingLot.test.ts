import { describe, expect, it } from "vitest"
import { DomainError } from "./errors"
import { entryPointName, planParkingLot } from "./parkingLot"
import { ParkingType } from "./sizes"

const layout = { smallSlots: 2, mediumSlots: 1, largeSlots: 1, entryPoints: 3 }

describe("planParkingLot", () => {
  it("names entrances A, B, C and gives every slot a distance to each", () => {
    let next = 0
    const plan = planParkingLot(layout, () => ++next)
    expect(plan.entryPointNames).toEqual(["Entry Point A", "Entry Point B", "Entry Point C"])
    expect(plan.slots.map((slot) => slot.type)).toEqual([
      ParkingType.SP,
      ParkingType.SP,
      ParkingType.MP,
      ParkingType.LP,
    ])
    expect(plan.slots[0]?.distances).toEqual([1, 2, 3])
    expect(plan.slots[3]?.distances).toEqual([10, 11, 12])
  })

  it("draws distances from 1 to 500", () => {
    const ranges: Array<[number, number]> = []
    planParkingLot(layout, (min, max) => {
      ranges.push([min, max])
      return min
    })
    expect(new Set(ranges.map(String))).toEqual(new Set(["1,500"]))
  })

  it("names the tenth entrance J", () => {
    expect(entryPointName(9)).toBe("Entry Point J")
  })

  it.each([
    [{ smallSlots: 0 }, "Small slot count must be a whole number from 1 to 20."],
    [{ mediumSlots: 21 }, "Medium slot count must be a whole number from 1 to 20."],
    [{ largeSlots: 1.5 }, "Large slot count must be a whole number from 1 to 20."],
    [{ entryPoints: 2 }, "Entry point count must be a whole number from 3 to 10."],
    [{ entryPoints: 11 }, "Entry point count must be a whole number from 3 to 10."],
  ])("rejects %o", (override, message) => {
    expect(() => planParkingLot({ ...layout, ...override })).toThrow(new DomainError("INVALID_INPUT", message))
  })
})
