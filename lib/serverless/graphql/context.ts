import type { NextApiRequest, NextApiResponse } from "next"
import type { DataSource } from "typeorm"
import type { ParkingService } from "../application/ParkingService"
import { DomainError } from "../domain/errors"

/** Per-request GraphQL context, built in pages/api/graphql. */
export interface GraphQLContext {
  req: NextApiRequest
  res: NextApiResponse
  /** Signed-in operator, or null for anonymous requests. */
  userId: number | null
  dataSource: DataSource
  parking: ParkingService
}

export function requireUser(context: GraphQLContext): number {
  if (!context.userId) throw new DomainError("FORBIDDEN", "Authentication required")
  return context.userId
}
