export interface Figurinha {
  id?: number
  slot: number
  nome: string
  imagem?: string
  raridade: 'normal' | 'epica' | 'lendaria' | 'mitica' | 'god'
  possui: boolean
}

export interface SlotView extends Figurinha {
  nova?: boolean
}

export interface OpenedPackCard {
  key: string
  id: number
  nome: string
  imagem?: string
  raridade: Figurinha['raridade']
  isDuplicate: boolean
  isNew: boolean
}

export const RARITY_STYLE: Record<
  Figurinha['raridade'],
  { color: string; label: string; glow: string; infoLabel: string }
> = {
  normal: {
    color: 'var(--rarity-normal)',
    label: 'Normal',
    glow: 'color-mix(in srgb, var(--rarity-normal) 20%, transparent)',
    infoLabel: 'Carta Normal',
  },
  epica: {
    color: 'var(--rarity-epic)',
    label: 'Épica',
    glow: 'color-mix(in srgb, var(--rarity-epic) 30%, transparent)',
    infoLabel: 'Carta Épica',
  },
  lendaria: {
    color: 'var(--rarity-legendary)',
    label: 'Lendária',
    glow: 'color-mix(in srgb, var(--rarity-legendary) 35%, transparent)',
    infoLabel: 'Carta Lendária',
  },
  mitica: {
    color: 'var(--rarity-mythic)',
    label: 'Mítica',
    glow: 'color-mix(in srgb, var(--rarity-mythic) 35%, transparent)',
    infoLabel: 'Carta Mítica',
  },
  god: {
    color: 'var(--rarity-god)',
    label: 'GOD',
    glow: 'color-mix(in srgb, var(--rarity-god) 50%, transparent)',
    infoLabel: 'Carta God',
  },
}
