import { describe, expect, it } from "vitest"
import { ConfigError, parseDatabaseConfig, parseServerConfig } from "./config"

const valid = {
  NODE_ENV: "production",
  DB_HOST: "db.internal",
  DB_NAME: "parking",
  DB_USER: "parking",
  DB_PASS: "secret",
  SESSION_SECRET: "x".repeat(32),
}

function problems(env: Record<string, string | undefined>): string[] {
  try {
    parseServerConfig(env)
  } catch (error) {
    expect(error).toBeInstanceOf(ConfigError)
    return (error as ConfigError).problems
  }
  throw new Error("expected a ConfigError")
}

describe("parseServerConfig", () => {
  it("maps a complete environment", () => {
    expect(parseServerConfig(valid)).toEqual({
      isProduction: true,
      isDevelopment: false,
      database: { host: "db.internal", port: 5432, name: "parking", user: "parking", password: "secret" },
      sessionSecret: "x".repeat(32),
    })
  })

  it("defaults to development and accepts a custom port", () => {
    const config = parseServerConfig({ ...valid, NODE_ENV: undefined, DB_PORT: "6543" })
    expect(config.isDevelopment).toBe(true)
    expect(config.database.port).toBe(6543)
  })

  it("lists every problem at once", () => {
    expect(problems({ SESSION_SECRET: "short" })).toEqual([
      "DB_HOST is required",
      "DB_NAME is required",
      "DB_USER is required",
      "DB_PASS is required",
      "SESSION_SECRET must contain at least 32 characters",
    ])
  })

  it("treats empty and blank values as missing", () => {
    expect(problems({ ...valid, DB_HOST: "", DB_PASS: "  " })).toEqual([
      "DB_HOST is required",
      "DB_PASS is required",
    ])
  })

  it.each(["0", "70000", "abc", "5432.5"])("rejects DB_PORT=%s", (port) => {
    expect(problems({ ...valid, DB_PORT: port })).toEqual(["DB_PORT must be a port number"])
  })

  it("needs only the database variables for database tools", () => {
    const { SESSION_SECRET: _unused, ...databaseOnly } = valid
    expect(parseDatabaseConfig(databaseOnly).database.host).toBe("db.internal")
    expect(() => parseServerConfig(databaseOnly)).toThrow("SESSION_SECRET is required")
  })

  it("never echoes secret values in the error message", () => {
    expect.assertions(1)
    try {
      parseServerConfig({ ...valid, SESSION_SECRET: "leaky-secret" })
    } catch (error) {
      expect(String(error)).not.toContain("leaky-secret")
    }
  })
})
