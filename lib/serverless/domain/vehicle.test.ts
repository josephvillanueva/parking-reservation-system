import { describe, expect, it } from "vitest"
import { DomainError } from "./errors"
import { validateOperatorRegistration } from "./operator"
import { VehicleSize } from "./sizes"
import { normalizePlateNumber, parseVehicleSize } from "./vehicle"

describe("normalizePlateNumber", () => {
  it("trims surrounding whitespace", () => {
    expect(normalizePlateNumber("  ABC 123 ")).toBe("ABC 123")
  })

  it.each(["", "   ", "X".repeat(21)])("rejects %j", (raw) => {
    expect(() => normalizePlateNumber(raw)).toThrow(DomainError)
  })

  it("accepts exactly 20 characters", () => {
    expect(normalizePlateNumber("X".repeat(20))).toHaveLength(20)
  })
})

describe("parseVehicleSize", () => {
  it.each([VehicleSize.S, VehicleSize.M, VehicleSize.L])("accepts %i", (size) => {
    expect(parseVehicleSize(size)).toBe(size)
  })

  it.each([0, 4, 1.5, Number.NaN])("rejects %s", (size) => {
    expect(() => parseVehicleSize(size)).toThrow("Select a valid vehicle size.")
  })
})

describe("validateOperatorRegistration", () => {
  const input = { firstName: " Ada ", lastName: "Lovelace", username: " operator ", password: "a".repeat(12) }

  it("normalizes names and username", () => {
    expect(validateOperatorRegistration(input, 0)).toEqual({
      firstName: "Ada",
      lastName: "Lovelace",
      username: "operator",
      password: input.password,
    })
  })

  it("closes registration once an account exists", () => {
    expect(() => validateOperatorRegistration(input, 1)).toThrow(
      new DomainError("FORBIDDEN", "Registration is closed")
    )
  })

  it.each([
    [{ firstName: " " }, "First and last name are required"],
    [{ username: "ab" }, "Username must contain 3 to 64 characters"],
    [{ password: "short" }, "Password must contain 12 to 128 characters"],
    [{ password: "a".repeat(129) }, "Password must contain 12 to 128 characters"],
  ])("rejects %o", (override, message) => {
    expect(() => validateOperatorRegistration({ ...input, ...override }, 0)).toThrow(message)
  })
})
