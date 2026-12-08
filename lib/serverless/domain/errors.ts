/**
 * Business-rule failures. The GraphQL layer translates the code into either a
 * `{ errorMessage }` result (park and unpark) or a GraphQL error code, so the
 * message must always be safe to show to an operator.
 */
export type DomainErrorCode = "INVALID_INPUT" | "NOT_FOUND" | "CONFLICT" | "FORBIDDEN"

export class DomainError extends Error {
  readonly code: DomainErrorCode

  constructor(code: DomainErrorCode, message: string) {
    super(message)
    this.name = "DomainError"
    this.code = code
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError
}
