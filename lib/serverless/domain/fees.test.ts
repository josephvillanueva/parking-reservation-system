import { describe, expect, it } from "vitest"
import { calculateFee, DAILY_RATE, FLAT_RATE } from "./fees"
import { ParkingType } from "./sizes"

const fee = (slotType: ParkingType, hours: number, continuous = false) =>
  calculateFee({ slotType, hours, continuous })

describe("calculateFee for a new stay", () => {
  it.each([0, 1, 2, 3])("charges only the flat rate for %i hours", (hours) => {
    for (const slotType of [ParkingType.SP, ParkingType.MP, ParkingType.LP]) {
      expect(fee(slotType, hours)).toBe(FLAT_RATE)
    }
  })

  it.each([
    [ParkingType.SP, 4, 60],
    [ParkingType.SP, 5, 80],
    [ParkingType.SP, 6, 100],
    [ParkingType.SP, 24, 460],
    [ParkingType.MP, 4, 100],
    [ParkingType.MP, 5, 160],
    [ParkingType.MP, 6, 220],
    [ParkingType.MP, 24, 1300],
    [ParkingType.LP, 4, 140],
    [ParkingType.LP, 5, 240],
    [ParkingType.LP, 6, 340],
    [ParkingType.LP, 24, 2140],
  ])("adds the hourly rate after the flat window (type %i, %i h = %i)", (slotType, hours, expected) => {
    expect(fee(slotType, hours)).toBe(expected)
  })

  it("treats exactly 24 hours as an hourly stay, not a daily block", () => {
    expect(fee(ParkingType.SP, 24)).toBeLessThan(DAILY_RATE)
  })

  it.each([
    [ParkingType.SP, 25, 5020],
    [ParkingType.SP, 26, 5040],
    [ParkingType.SP, 27, 5060],
    [ParkingType.SP, 48, 10_000],
    [ParkingType.SP, 49, 10_020],
    [ParkingType.SP, 72, 15_000],
    [ParkingType.SP, 73, 15_020],
    [ParkingType.MP, 25, 5060],
    [ParkingType.MP, 26, 5120],
    [ParkingType.MP, 27, 5180],
    [ParkingType.MP, 48, 10_000],
    [ParkingType.MP, 49, 10_060],
    [ParkingType.MP, 72, 15_000],
    [ParkingType.MP, 73, 15_060],
    [ParkingType.LP, 25, 5100],
    [ParkingType.LP, 26, 5200],
    [ParkingType.LP, 27, 5300],
    [ParkingType.LP, 48, 10_000],
    [ParkingType.LP, 49, 10_100],
    [ParkingType.LP, 72, 15_000],
    [ParkingType.LP, 73, 15_100],
  ])("charges full 24-hour blocks plus hourly remainder (type %i, %i h = %i)", (slotType, hours, expected) => {
    expect(fee(slotType, hours)).toBe(expected)
  })
})

describe("calculateFee for a continuous stay", () => {
  it("never charges the flat rate again", () => {
    expect(fee(ParkingType.SP, 0, true)).toBe(0)
    expect(fee(ParkingType.SP, 1, true)).toBe(20)
    expect(fee(ParkingType.MP, 2, true)).toBe(120)
    expect(fee(ParkingType.LP, 23, true)).toBe(2300)
  })

  it("switches to daily blocks at exactly 24 hours", () => {
    expect(fee(ParkingType.SP, 24, true)).toBe(DAILY_RATE)
    expect(fee(ParkingType.LP, 25, true)).toBe(DAILY_RATE + 100)
  })
})

describe("calculateFee input checks", () => {
  it.each([-1, 1.5, Number.NaN])("rejects %s hours", (hours) => {
    expect(() => fee(ParkingType.SP, hours)).toThrow(RangeError)
  })
})
