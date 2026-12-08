import type { ParkingType, VehicleSize } from "./sizes"
import { fitsSlot } from "./sizes"

export interface SlotCandidate {
  slotId: number
  slotType: ParkingType
  /** Distance from the entrance the vehicle is using. */
  distance: number
}

/**
 * Orders the slots a vehicle may take, best first: nearest to the entrance,
 * then the smallest slot that fits (keeping large slots free for large
 * vehicles), then the lowest slot id so the result is deterministic.
 *
 * Callers are expected to pass only currently available slots; the
 * orchestration layer still re-checks availability under a row lock because
 * the list can go stale before it is used.
 */
export function rankSlotCandidates(
  candidates: readonly SlotCandidate[],
  vehicleSize: VehicleSize
): SlotCandidate[] {
  return candidates
    .filter((candidate) => fitsSlot(vehicleSize, candidate.slotType))
    .sort(
      (a, b) =>
        a.distance - b.distance || a.slotType - b.slotType || a.slotId - b.slotId
    )
}

export function selectNearestSlot(
  candidates: readonly SlotCandidate[],
  vehicleSize: VehicleSize
): SlotCandidate | null {
  return rankSlotCandidates(candidates, vehicleSize)[0] ?? null
}
