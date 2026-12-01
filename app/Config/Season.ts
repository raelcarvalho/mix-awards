export const CURRENT_SEASON_ID = 3
export const SUPPORTED_SEASON_IDS = [3, 2, 1]

export function parseSeasonId(value: unknown): number {
  const seasonId = Number(value)
  return SUPPORTED_SEASON_IDS.includes(seasonId) ? seasonId : CURRENT_SEASON_ID
}

export function seasonIdForNewImport(_matchDate?: unknown): number {
  return CURRENT_SEASON_ID
}
