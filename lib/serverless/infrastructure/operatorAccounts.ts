import type { DataSource } from "typeorm"
import { validateOperatorRegistration } from "../domain/operator"
import type { OperatorRegistration } from "../domain/operator"
import { User } from "../entities/User"

/** Arbitrary constant key for the transaction-scoped advisory lock. */
const REGISTRATION_LOCK_KEY = 7_041_001

/**
 * Creates the operator account if none exists. The advisory lock serializes
 * concurrent registrations so the "first account only" rule cannot be raced.
 */
export function registerFirstOperator(
  dataSource: DataSource,
  input: OperatorRegistration,
  hashPassword: (password: string) => Promise<string>
): Promise<User> {
  return dataSource.transaction(async (manager) => {
    await manager.query("SELECT pg_advisory_xact_lock($1)", [REGISTRATION_LOCK_KEY])
    const { password, ...profile } = validateOperatorRegistration(input, await manager.count(User))
    return manager.save(manager.create(User, { ...profile, password: await hashPassword(password) }))
  })
}
