import { describe, expect, it } from "vitest"
import { DomainError } from "./errors"
import { ParkingType } from "./sizes"
import { beginStay, endStay, isContinuousReEntry, quoteFee } from "./stay"
import type { VehicleStay } from "./stay"

const LOT = 7
const t0 = new Date("2026-01-05T08:00:00Z")
const at = (hours: number, minutes = 0) =>
  new Date(t0.getTime() + hours * 3_600_000 + minutes * 60_000)

/** A vehicle that left LOT at `checkOutTime` after one stay. */
function departed(overrides: Partial<VehicleStay> = {}): VehicleStay {
  return {
    parkingSlotId: null,
    lastParkingLotId: LOT,
    checkInTime: t0,
    lastCheckInTime: t0,
    checkOutTime: at(2),
    hoursParked: 2,
    totalContinuousBill: 40,
    isContinuousRate: false,
    ...overrides,
  }
}

function expectDomainError(fn: () => unknown, code: DomainError["code"], message: string) {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError)
    expect((error as DomainError).code).toBe(code)
    expect((error as DomainError).message).toBe(message)
    return
  }
  throw new Error("expected a DomainError")
}

describe("isContinuousReEntry", () => {
  it("is false without a previous check-out", () => {
    expect(isContinuousReEntry(null, t0)).toBe(false)
  })

  it.each([
    [0, true],
    [1, true],
    [59, true],
    [60, true],
    [61, false],
    [180, false],
  ])("re-entry %i minutes after leaving is continuous: %s", (minutes, expected) => {
    expect(isContinuousReEntry(t0, at(0, minutes))).toBe(expected)
  })
})

describe("beginStay", () => {
  it("starts a fresh stay for a first visit", () => {
    expect(beginStay(null, LOT, t0)).toEqual({
      lastParkingLotId: LOT,
      checkInTime: t0,
      lastCheckInTime: t0,
      checkOutTime: null,
      hoursParked: 0,
      totalContinuousBill: 0,
      isContinuousRate: false,
    })
  })

  it("rejects a vehicle that is still parked", () => {
    expectDomainError(
      () => beginStay(departed({ parkingSlotId: 3 }), LOT, at(5)),
      "CONFLICT",
      "A vehicle is still parked."
    )
  })

  it("continues the stay when the vehicle returns within one hour", () => {
    const stay = beginStay(departed(), LOT, at(2, 45))
    expect(stay).toMatchObject({
      isContinuousRate: true,
      checkInTime: t0,
      lastCheckInTime: at(2, 45),
      hoursParked: 2,
      totalContinuousBill: 40,
    })
  })

  it("starts a new stay when the vehicle returns after more than one hour", () => {
    const stay = beginStay(departed(), LOT, at(3, 1))
    expect(stay).toMatchObject({
      isContinuousRate: false,
      checkInTime: at(3, 1),
      lastCheckInTime: at(3, 1),
      hoursParked: 0,
      totalContinuousBill: 0,
    })
  })

  it("starts a fresh stay in a different lot, even within the hour", () => {
    const stay = beginStay(departed(), LOT + 1, at(2, 10))
    expect(stay).toEqual(beginStay(null, LOT + 1, at(2, 10)))
  })

  it("rejects a back-dated check-in before the previous check-out", () => {
    expectDomainError(
      () => beginStay(departed(), LOT, at(1, 59)),
      "INVALID_INPUT",
      "Check in time should be later than previous check out time."
    )
  })

  it("accepts a back-dated check-in after the previous check-out", () => {
    expect(beginStay(departed(), LOT, at(2)).isContinuousRate).toBe(true)
  })

  it("rejects an invalid date", () => {
    expectDomainError(() => beginStay(null, LOT, new Date("nope")), "INVALID_INPUT", "Enter a valid check in time.")
  })
})

describe("quoteFee", () => {
  const parked = (overrides: Partial<VehicleStay> = {}): VehicleStay => ({
    ...departed(),
    parkingSlotId: 1,
    checkOutTime: null,
    hoursParked: 0,
    totalContinuousBill: 0,
    ...overrides,
  })

  it("rounds a partial hour up", () => {
    expect(quoteFee(parked(), ParkingType.SP, at(3, 1))).toBe(60)
  })

  it("charges the flat rate for an instant check-out", () => {
    expect(quoteFee(parked(), ParkingType.LP, t0)).toBe(40)
  })

  it("rejects a check-out before the visit started", () => {
    expectDomainError(
      () => quoteFee(parked(), ParkingType.SP, at(-1)),
      "INVALID_INPUT",
      "Check out time should be later than previous check in time."
    )
  })

  it("charges a returning, non-continuous vehicle like a new stay", () => {
    const returning = parked({ checkInTime: at(10), lastCheckInTime: at(10), checkOutTime: at(2) })
    expect(quoteFee(returning, ParkingType.SP, at(12))).toBe(40)
    expect(quoteFee(returning, ParkingType.SP, at(15))).toBe(80)
  })

  describe("on a continuous stay", () => {
    // Parked 2 h (paid 40), left, came back 30 minutes later.
    const continuing = (overrides: Partial<VehicleStay> = {}) =>
      parked({
        isContinuousRate: true,
        checkInTime: t0,
        lastCheckInTime: at(2, 30),
        checkOutTime: at(2),
        hoursParked: 2,
        totalContinuousBill: 40,
        ...overrides,
      })

    it("is free while the whole stay is inside the flat-rate window", () => {
      expect(quoteFee(continuing(), ParkingType.SP, at(3, 30))).toBe(0)
    })

    it("charges only hours beyond the flat-rate window", () => {
      // 2 h before + 2 h now = 4 h; one hour beyond the window.
      expect(quoteFee(continuing(), ParkingType.SP, at(4, 30))).toBe(20)
    })

    it("costs the same in total as parking straight through", () => {
      const straightThrough = quoteFee(parked(), ParkingType.MP, at(6))
      const firstVisit = quoteFee(parked(), ParkingType.MP, at(2))
      const secondVisit = quoteFee(
        continuing({ lastCheckInTime: at(2), checkOutTime: at(2) }),
        ParkingType.MP,
        at(6)
      )
      expect(firstVisit + secondVisit).toBe(straightThrough)
    })

    it("charges every hour once the window was used up earlier", () => {
      expect(quoteFee(continuing({ hoursParked: 5 }), ParkingType.LP, at(4, 30))).toBe(200)
    })

    it("charges a daily block for 24 hours or more in one visit", () => {
      expect(quoteFee(continuing({ hoursParked: 3 }), ParkingType.SP, at(26, 30))).toBe(5000)
    })
  })
})

describe("endStay", () => {
  it("records the fee, running total and exact hours parked", () => {
    const stay: VehicleStay = {
      ...departed(),
      parkingSlotId: 1,
      isContinuousRate: true,
      lastCheckInTime: at(2, 30),
      checkOutTime: at(2),
    }
    expect(endStay(stay, ParkingType.SP, at(3, 30))).toEqual({
      checkOutTime: at(3, 30),
      lastBillPaid: 0,
      totalContinuousBill: 40,
      hoursParked: 3,
    })
    // 2.5 h rounds up to 3; with the 2 h before, two hours fall past the window.
    expect(endStay(stay, ParkingType.SP, at(5))).toMatchObject({
      lastBillPaid: 40,
      totalContinuousBill: 80,
      hoursParked: 4.5,
    })
  })
})
