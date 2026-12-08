import { DataSource } from "typeorm"
import type { DataSourceOptions } from "typeorm"
import { databaseConfig } from "../config"
import { EntryPoint } from "../entities/EntryPoint"
import { EntryPointToParkingSlotDistance } from "../entities/EntryPointToParkingSlotDistance"
import { ParkingLot } from "../entities/ParkingLot"
import { ParkingSlot } from "../entities/ParkingSlot"
import { User } from "../entities/User"
import { Vehicle } from "../entities/Vehicle"
import { InitialSchema1796688000000 } from "./migrations/1796688000000-InitialSchema"

export const entities = [
  User,
  EntryPoint,
  ParkingSlot,
  Vehicle,
  ParkingLot,
  EntryPointToParkingSlotDistance,
]

/** Listed explicitly (not globbed) so the bundled API route can resolve them. */
export const migrations = [InitialSchema1796688000000]

type Overrides = Partial<Pick<DataSourceOptions, "synchronize" | "logging">>

export function createDataSource(overrides: Overrides = {}): DataSource {
  const config = databaseConfig()
  return new DataSource({
    type: "postgres",
    host: config.database.host,
    port: config.database.port,
    database: config.database.name,
    username: config.database.user,
    password: config.database.password,
    entities,
    migrations,
    // Only local development auto-syncs the schema. Every other environment
    // runs the reviewed migrations with `yarn db:migrate` (see ADR 0004).
    synchronize: config.isDevelopment,
    logging: config.isDevelopment ? ["error", "warn", "migration"] : ["error"],
    ...overrides,
  })
}

let dataSource: DataSource | null = null
let initialization: Promise<DataSource> | null = null

/**
 * Connects the shared data source once per server instance. Concurrent
 * requests share the same pending connection, and a failed attempt is
 * retried on the next request instead of being cached.
 */
export function getDataSource(): Promise<DataSource> {
  if (dataSource?.isInitialized) return Promise.resolve(dataSource)
  if (!initialization) {
    dataSource ??= createDataSource()
    initialization = dataSource.initialize().catch((error: unknown) => {
      initialization = null
      throw error
    })
  }
  return initialization
}
