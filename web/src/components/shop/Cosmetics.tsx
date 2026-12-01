/**
 * Cosméticos equipados do Shop T3 renderizados pelo site
 * (nick colorido, moldura sobre o avatar, título, banner, entrada no lobby).
 * Um único request para N jogadores: GET /api/shop-t3/equipped?ids=…
 */
import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery } from '@tanstack/react-query'
import * as api from '@/services/api'
import type { ShopT3Equipped } from '@/services/api'

export const shopAssetUrl = (p: string) => `/shop-t3/assets/${p}`

/** Mapa jogadorId → equipamentos (cache de 1 min, compartilhado entre telas) */
export function useEquipped(ids: Array<number | string | null | undefined>) {
  const clean = Array.from(new Set(ids.map((x) => Number(x)).filter((x) => Number.isInteger(x) && x > 0))).sort((a, b) => a - b)
  const { data } = useQuery({
    queryKey: ['shop-t3-equipped', clean.join(',')],
    queryFn: () => api.shopT3Equipped(clean),
    enabled: clean.length > 0,
    staleTime: 60_000,
  })
  const players = data?.players ?? {}
  return (id: number | string | null | undefined): ShopT3Equipped => players[String(Number(id))] ?? {}
}

/** Quantidade de slots da vitrine de medalhas (3 padrão + comprados no Shop) */
export function useShowcaseSlots(id: number | string | null | undefined) {
  const n = Number(id)
  const { data } = useQuery({
    queryKey: ['shop-t3-equipped', String(n)],
    queryFn: () => api.shopT3Equipped([n]),
    enabled: Number.isInteger(n) && n > 0,
    staleTime: 60_000,
  })
  return Math.min(5, Math.max(3, Number(data?.showcaseSlots?.[String(n)] ?? 3)))
}

/** Nick com a cor/efeito equipado (CT Cyan, TR Orange, Holo, Pulsewave) */
export function Nick({ eq, children, style }: { eq?: ShopT3Equipped; children: ReactNode; style?: CSSProperties }) {
  const effect = eq?.name?.effect
  return (
    <span className={effect ? `cos-nick is-${effect}` : undefined} style={style}>
      {children}
    </span>
  )
}

/** Título equipado (pequeno, abaixo/ao lado do nick) */
export function CosTitle({ eq, style }: { eq?: ShopT3Equipped; style?: CSSProperties }) {
  if (!eq?.title?.effect) return null
  return <span className='cos-title' style={style}>{eq.title.effect}</span>
}

/** Envolve um avatar já existente e sobrepõe a moldura SVG equipada (+ balão de emote) */
export function FramedAvatar({
  eq,
  size,
  children,
  emoteArt,
}: {
  eq?: ShopT3Equipped
  size: number
  children: ReactNode
  /** arte do emote ativo deste jogador (balão por 3s) */
  emoteArt?: string | null
}) {
  const frame = eq?.frame?.frame
  const bubble = emoteArt ? <EmoteBubble art={emoteArt} size={size} /> : null
  if (!frame) {
    if (!bubble) return <>{children}</>
    return <span className='cos-emote-anchor'>{children}{bubble}</span>
  }
  return (
    <span className='cos-framed' style={{ width: size, height: size }}>
      <span className='cos-framed__inner'>{children}</span>
      <img src={frame} alt='' aria-hidden className='cos-framed__frame' />
      {bubble}
    </span>
  )
}

/**
 * Balão de reação acima do avatar.
 * Renderizado via portal em posição fixa: nenhum contêiner com overflow/clip o corta
 * (ex.: o card do capitão). Acompanha scroll/resize enquanto está visível.
 */
export function EmoteBubble({ art, size }: { art: string; size: number }) {
  // 3x o tamanho original (era max(44, size*0.95))
  const w = Math.max(132, Math.round(size * 2.85))
  const anchorRef = useRef<HTMLSpanElement | null>(null)
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)

  useLayoutEffect(() => {
    const anchor = anchorRef.current?.parentElement
    if (!anchor) return
    const update = () => {
      const r = anchor.getBoundingClientRect()
      setPos({ x: r.left + r.width / 2, y: r.top })
    }
    update()
    window.addEventListener('scroll', update, true)
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update, true)
      window.removeEventListener('resize', update)
    }
  }, [])

  return (
    <>
      <span ref={anchorRef} aria-hidden style={{ position: 'absolute', width: 0, height: 0 }} />
      {pos &&
        createPortal(
          <span
            className='cos-emote-bubble'
            style={{ width: w, height: w, left: pos.x, top: Math.max(8 + w, pos.y - 12) - w }}
            role='img'
            aria-label='Reação'
          >
            <img src={shopAssetUrl(art)} alt='' />
          </span>,
          document.body
        )}
    </>
  )
}

const EMOTE_SHOW_MS = 3000

/**
 * Reações em tempo quase real (polling de 1s) enquanto `enabled`.
 * Retorna a arte do emote ativo de cada jogador (some após 3s).
 */
export function useEmoteFeed(enabled: boolean) {
  const [active, setActive] = useState<Record<number, { art: string; until: number; id: number }>>({})
  const sinceRef = useRef(0)
  const primed = useRef(false)

  useEffect(() => {
    if (!enabled) return
    let stop = false
    let timer = 0
    const tick = async () => {
      try {
        const { events } = await api.shopT3RecentEmotes(sinceRef.current)
        if (stop) return
        if (events.length) {
          sinceRef.current = Math.max(sinceRef.current, ...events.map((e) => e.id))
          // na 1ª busca só sincroniza o cursor (não mostra reações antigas)
          if (primed.current) {
            const now = Date.now()
            setActive((prev) => {
              const next = { ...prev }
              for (const e of events) next[e.jogadorId] = { art: e.art, until: now + EMOTE_SHOW_MS, id: e.id }
              return next
            })
          }
        }
        primed.current = true
      } catch {
        /* offline: tenta de novo no próximo tick */
      }
      if (!stop) timer = window.setTimeout(tick, 1000)
    }
    tick()
    return () => { stop = true; window.clearTimeout(timer) }
  }, [enabled])

  // limpa balões vencidos
  useEffect(() => {
    const ids = Object.keys(active)
    if (!ids.length) return
    const soonest = Math.min(...ids.map((k) => active[Number(k)].until))
    const t = window.setTimeout(() => {
      const now = Date.now()
      setActive((prev) => Object.fromEntries(Object.entries(prev).filter(([, v]) => v.until > now)))
    }, Math.max(50, soonest - Date.now()))
    return () => window.clearTimeout(t)
  }, [active])

  /** Mostra imediatamente o emote enviado por mim (sem esperar o polling) */
  const showLocal = (jogadorId: number, art: string, id: number) => {
    sinceRef.current = Math.max(sinceRef.current, id)
    setActive((prev) => ({ ...prev, [jogadorId]: { art, until: Date.now() + EMOTE_SHOW_MS, id } }))
  }

  return { emoteOf: (id: number | null | undefined) => (id ? active[Number(id)]?.art ?? null : null), showLocal }
}

/** Fundo de banner equipado (para cabeçalhos de perfil).
 *  O escurecimento cobre só a faixa do avatar/nome (esquerda) para a arte aparecer. */
export function bannerStyle(eq?: ShopT3Equipped): CSSProperties | undefined {
  if (!eq?.banner?.art) return undefined
  return {
    backgroundImage: `linear-gradient(90deg, color-mix(in srgb, var(--bg-panel) 88%, transparent) 0%, color-mix(in srgb, var(--bg-panel) 45%, transparent) 30%, transparent 55%), url("${shopAssetUrl(eq.banner.art)}")`,
    backgroundSize: 'cover',
    backgroundPosition: 'center 40%',
    minHeight: 210,
  }
}
