import { DataSource } from "typeorm"
import { EntryPoint } from "../entities/EntryPoint"
import { EntryPointToParkingSlotDistance } from "../entities/EntryPointToParkingSlotDistance"
import { ParkingLot } from "../entities/ParkingLot"
import { ParkingSlot } from "../entities/ParkingSlot"
import { User } from "../entities/User"
import { Vehicle } from "../entities/Vehicle"

export const AppDataSource = new DataSource({
  type: "postgres",
  host: process.env.DB_HOST,
  database: process.env.DB_NAME,
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  port: 5432,
  entities: [
    User,
    EntryPoint,
    ParkingSlot,
    Vehicle,
    ParkingLot,
    EntryPointToParkingSlotDistance,
  ],
  synchronize: process.env.NODE_ENV !== "production",
  logging: process.env.NODE_ENV === "development",
})


let initialization: Promise<DataSource> | null = null

/**
 * Connects the shared data source once per server instance. Concurrent
 * requests share the same pending connection, and a failed attempt is
 * retried on the next request instead of being silently ignored.
 */
export function getDataSource(): Promise<DataSource> {
  if (AppDataSource.isInitialized) return Promise.resolve(AppDataSource)
  if (!initialization) {
    initialization = AppDataSource.initialize().catch((error: unknown) => {
      initialization = null
      throw error
    })
  }
  return initialization
}
