import { GraphQLError } from "graphql"
import { describe, expect, it } from "vitest"
import { DomainError } from "../domain/errors"
import { createFormatError, isExpectedError } from "./errors"

const resolverError = (original: Error) =>
  new GraphQLError(original.message, { path: ["park"], originalError: original })

const formatted = (error: GraphQLError) => ({ ...error.toJSON() })

describe("createFormatError", () => {
  const format = createFormatError(true)

  it("maps domain error codes to GraphQL codes and keeps the message", () => {
    const error = resolverError(new DomainError("INVALID_INPUT", "Entry point count must be a whole number from 3 to 10."))
    expect(format(formatted(error), error)).toMatchObject({
      message: "Entry point count must be a whole number from 3 to 10.",
      extensions: { code: "BAD_USER_INPUT" },
    })
    const forbidden = resolverError(new DomainError("FORBIDDEN", "Registration is closed"))
    expect(format(formatted(forbidden), forbidden).extensions?.code).toBe("FORBIDDEN")
  })

  it("passes deliberate GraphQL errors through", () => {
    const error = new GraphQLError("Access denied! You need to be authenticated", {
      extensions: { code: "UNAUTHENTICATED" },
    })
    expect(format(formatted(error), error)).toEqual(formatted(error))
  })

  it("masks unexpected errors in production", () => {
    const error = resolverError(new Error('relation "vehicle" does not exist'))
    const result = format(formatted(error), error)
    expect(result.message).toBe("Internal server error")
    expect(result.extensions).toEqual({ code: "INTERNAL_SERVER_ERROR" })
    expect(result.path).toEqual(["park"])
  })

  it("masks a failed context (for example invalid configuration)", () => {
    const error = new GraphQLError("Context creation failed: DB_HOST is required", {
      originalError: new Error("DB_HOST is required"),
      extensions: { code: "INTERNAL_SERVER_ERROR" },
    })
    expect(format(formatted(error), error).message).toBe("Internal server error")
  })

  it("keeps unexpected error details outside production", () => {
    const error = resolverError(new Error("boom"))
    expect(createFormatError(false)(formatted(error), error).message).toBe("boom")
  })
})

describe("isExpectedError", () => {
  it("separates operator-facing errors from bugs", () => {
    expect(isExpectedError(resolverError(new DomainError("CONFLICT", "No available parking slot.")))).toBe(true)
    expect(isExpectedError(new GraphQLError("Syntax Error"))).toBe(true)
    expect(isExpectedError(resolverError(new TypeError("x is undefined")))).toBe(false)
  })
})
