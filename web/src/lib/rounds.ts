export type RawRound = { w?: string; side?: string; mode?: string; alive?: number | string }

/**
 * Remove rounds que não contam no placar (round de faca / aquecimento que a GC envia junto).
 *
 * Regra: a partida tem exatamente `scoreA + scoreB` rounds válidos. Se vierem mais, os
 * excedentes são descartados do início, priorizando entradas impossíveis num round real
 * (vencedor com 0 vivos).
 */
export function sanitizeRounds<T extends RawRound>(
  rounds: T[] | null | undefined,
  scoreA: number | null | undefined,
  scoreB: number | null | undefined
): T[] {
  const list = Array.isArray(rounds) ? [...rounds] : []
  const a = Number(scoreA)
  const b = Number(scoreB)
  if (!Number.isFinite(a) || !Number.isFinite(b) || a + b <= 0) return list
  const total = a + b

  while (list.length > total) {
    const extra = list.length - total
    // candidatos: só as primeiras `extra + 1` entradas (o lixo vem antes do 1º round real)
    const window = list.slice(0, extra + 1)
    const fakeIdx = window.findIndex((r) => Number(r?.alive) === 0)
    list.splice(fakeIdx >= 0 ? fakeIdx : 0, 1)
  }
  return list
}
