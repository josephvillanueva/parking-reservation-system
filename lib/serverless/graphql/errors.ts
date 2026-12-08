import type { ApolloServerPlugin } from "@apollo/server"
import { GraphQLError } from "graphql"
import type { GraphQLFormattedError } from "graphql"
import { isDomainError } from "../domain/errors"
import type { DomainErrorCode } from "../domain/errors"

const GRAPHQL_CODE: Readonly<Record<DomainErrorCode, string>> = {
  INVALID_INPUT: "BAD_USER_INPUT",
  NOT_FOUND: "NOT_FOUND",
  CONFLICT: "CONFLICT",
  FORBIDDEN: "FORBIDDEN",
}

/**
 * The error a resolver (or the context factory) actually threw. GraphQL wraps
 * it in a GraphQLError that carries the path; Apollo does the same for
 * context failures, without a path.
 */
function unwrap(error: unknown): unknown {
  return error instanceof GraphQLError && error.originalError ? error.originalError : error
}

/**
 * Errors an operator may see: business-rule failures and errors GraphQL or
 * TypeGraphQL raise on purpose (syntax, validation, authorization).
 * Anything else is a bug or an infrastructure failure.
 */
export function isExpectedError(error: unknown): boolean {
  const original = unwrap(error)
  return isDomainError(original) || original instanceof GraphQLError
}

/**
 * Apollo `formatError`: gives domain errors a stable `extensions.code` and,
 * when `maskUnexpected` is set (production), replaces the message of any
 * unexpected error so database details never reach the client.
 */
export function createFormatError(maskUnexpected: boolean) {
  return (formatted: GraphQLFormattedError, error: unknown): GraphQLFormattedError => {
    const original = unwrap(error)
    if (isDomainError(original)) {
      return {
        ...formatted,
        message: original.message,
        extensions: { ...formatted.extensions, code: GRAPHQL_CODE[original.code] },
      }
    }
    if (original instanceof GraphQLError || !maskUnexpected) return formatted
    return {
      message: "Internal server error",
      locations: formatted.locations,
      path: formatted.path,
      extensions: { code: "INTERNAL_SERVER_ERROR" },
    }
  }
}

/** Logs unexpected errors once, server side; expected ones are not noise. */
export const unexpectedErrorLogger: ApolloServerPlugin = {
  async requestDidStart() {
    return {
      async didEncounterErrors({ errors }) {
        for (const error of errors) {
          if (!isExpectedError(error)) {
            console.error("[graphql] unexpected error", unwrap(error))
          }
        }
      },
    }
  },
}
