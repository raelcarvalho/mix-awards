import type { ShopT3Equipped } from '@/services/api'

const PICK_CHAMPION_ID = 'pick-champion'
const PRISMA_FRAME_ART = 'frames/avatar-prisma.svg'
const PRISMA_FRAME_URL = `/shop-t3/assets/${PRISMA_FRAME_ART}`

export function normalizeTirarTimeEquipment(eq: ShopT3Equipped): ShopT3Equipped {
  if (eq.pick?.id !== PICK_CHAMPION_ID) return eq

  const { pick: _pick, ...equipment } = eq
  return {
    ...equipment,
    frame: eq.frame ?? {
      id: PICK_CHAMPION_ID,
      art: PRISMA_FRAME_ART,
      frame: PRISMA_FRAME_URL,
    },
  }
}

export function tirarTimeTitle(eq: ShopT3Equipped): string | null {
  const title = eq.title?.effect?.trim()
  return title || null
}
