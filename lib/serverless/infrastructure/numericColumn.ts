import type { ValueTransformer } from "typeorm"

/**
 * node-postgres returns NUMERIC columns as strings to avoid precision loss.
 * Amounts and hours here are small, so converting to number at the entity
 * boundary keeps arithmetic and GraphQL Float output correct.
 */
export const numericColumn: ValueTransformer = {
  to: (value: number | null | undefined) => value,
  from: (value: string | number | null) => (value === null ? null : Number(value)),
}
