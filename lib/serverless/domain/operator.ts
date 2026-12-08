import { DomainError } from "./errors"

export const USERNAME_LENGTH = { min: 3, max: 64 } as const
export const PASSWORD_LENGTH = { min: 12, max: 128 } as const

export interface OperatorRegistration {
  firstName: string
  lastName: string
  username: string
  password: string
}

/**
 * Normalizes and validates the operator account. Only the first account may
 * self-register; `existingAccounts` must be read inside the same transaction
 * (and lock) that inserts the account.
 */
export function validateOperatorRegistration(
  input: OperatorRegistration,
  existingAccounts: number
): OperatorRegistration {
  if (existingAccounts > 0) throw new DomainError("FORBIDDEN", "Registration is closed")

  const firstName = input.firstName.trim()
  const lastName = input.lastName.trim()
  const username = input.username.trim()
  const { password } = input

  if (!firstName || !lastName) {
    throw new DomainError("INVALID_INPUT", "First and last name are required")
  }
  if (username.length < USERNAME_LENGTH.min || username.length > USERNAME_LENGTH.max) {
    throw new DomainError(
      "INVALID_INPUT",
      `Username must contain ${USERNAME_LENGTH.min} to ${USERNAME_LENGTH.max} characters`
    )
  }
  if (password.length < PASSWORD_LENGTH.min || password.length > PASSWORD_LENGTH.max) {
    throw new DomainError(
      "INVALID_INPUT",
      `Password must contain ${PASSWORD_LENGTH.min} to ${PASSWORD_LENGTH.max} characters`
    )
  }
  return { firstName, lastName, username, password }
}
