export const CURRENT_SEASON_ID = 3
export const SUPPORTED_SEASON_IDS = [3, 2, 1]
export const SEASON_OPTIONS = SUPPORTED_SEASON_IDS.map((id) => ({ id, label: `Temporada ${id}` }))

export function parseSeasonId(value: unknown): number {
  const seasonId = Number(value)
  return SUPPORTED_SEASON_IDS.includes(seasonId) ? seasonId : CURRENT_SEASON_ID
}
