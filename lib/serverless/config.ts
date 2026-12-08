import { z } from "zod"

const DEFAULT_POSTGRES_PORT = 5432

const required = (name: string) =>
  z.string({ error: `${name} is required` }).trim().min(1, `${name} is required`)

const databaseEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  DB_HOST: required("DB_HOST"),
  DB_PORT: z.coerce
    .number({ error: "DB_PORT must be a port number" })
    .int("DB_PORT must be a port number")
    .min(1, "DB_PORT must be a port number")
    .max(65_535, "DB_PORT must be a port number")
    .default(DEFAULT_POSTGRES_PORT),
  DB_NAME: required("DB_NAME"),
  DB_USER: required("DB_USER"),
  DB_PASS: required("DB_PASS"),
})

const serverEnvSchema = databaseEnvSchema.extend({
  SESSION_SECRET: z
    .string({ error: "SESSION_SECRET is required" })
    .min(32, "SESSION_SECRET must contain at least 32 characters"),
})

export interface DatabaseConfig {
  isProduction: boolean
  isDevelopment: boolean
  database: {
    host: string
    port: number
    name: string
    user: string
    password: string
  }
}

export interface ServerConfig extends DatabaseConfig {
  sessionSecret: string
}

export class ConfigError extends Error {
  constructor(readonly problems: string[]) {
    super(`Invalid server configuration:\n${problems.map((problem) => `  - ${problem}`).join("\n")}`)
    this.name = "ConfigError"
  }
}

type Env = Record<string, string | undefined>

function parse<Schema extends z.ZodType>(schema: Schema, env: Env): z.output<Schema> {
  // Treat empty strings like unset variables so defaults apply.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== ""))
  const result = schema.safeParse(cleaned)
  if (!result.success) {
    throw new ConfigError(result.error.issues.map((issue) => issue.message))
  }
  return result.data
}

function toDatabaseConfig(values: z.output<typeof databaseEnvSchema>): DatabaseConfig {
  return {
    isProduction: values.NODE_ENV === "production",
    isDevelopment: values.NODE_ENV === "development",
    database: {
      host: values.DB_HOST,
      port: values.DB_PORT,
      name: values.DB_NAME,
      user: values.DB_USER,
      password: values.DB_PASS,
    },
  }
}

/** Database settings only, for tools such as the migration script. Pure. */
export function parseDatabaseConfig(env: Env): DatabaseConfig {
  return toDatabaseConfig(parse(databaseEnvSchema, env))
}

/** Everything the web server needs. Pure, so it can be unit tested. */
export function parseServerConfig(env: Env): ServerConfig {
  const values = parse(serverEnvSchema, env)
  return { ...toDatabaseConfig(values), sessionSecret: values.SESSION_SECRET }
}

let cachedDatabase: DatabaseConfig | null = null
let cachedServer: ServerConfig | null = null

/**
 * Validated configuration, read once per process. Validation runs on first
 * use (the first API request or the migration script) rather than at import,
 * so `next build` works without database credentials or secrets.
 */
export function serverConfig(): ServerConfig {
  cachedServer ??= parseServerConfig(process.env)
  return cachedServer
}

export function databaseConfig(): DatabaseConfig {
  cachedDatabase ??= cachedServer ?? parseDatabaseConfig(process.env)
  return cachedDatabase
}
