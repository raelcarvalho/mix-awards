/**
 * MIX AWARDS T3 — componentes do GUIA-UI-UX-T3.md
 * (tilt holo, scramble, contadores de placar, kill feed, skeleton,
 *  toasts de conquista, barra de XP, scoreboard, comparação de jogadores)
 */
import {
  createContext, CSSProperties, MouseEvent, ReactNode, useCallback, useContext,
  useEffect, useMemo, useRef, useState,
} from 'react'
import { prefersReducedMotion } from '@/hooks/useCounter'

// ─── Tilt 3D + reflexo holo ─────────────────────────────────────────────────
/** Tilt até `max` graus seguindo o mouse (120ms). `holo` 0..1 = intensidade do reflexo. */
export function useTilt(max = 6) {
  const onMouseMove = useCallback((e: MouseEvent<HTMLElement>) => {
    if (prefersReducedMotion()) return
    const el = e.currentTarget
    const r = el.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width
    const py = (e.clientY - r.top) / r.height
    el.style.transform = `perspective(800px) rotateX(${(0.5 - py) * max * 2}deg) rotateY(${(px - 0.5) * max * 2}deg)`
    el.style.setProperty('--hx', `${px * 100}%`)
    el.style.setProperty('--hy', `${py * 100}%`)
    el.style.setProperty('--x', `${e.clientX - r.left}px`)
    el.style.setProperty('--y', `${e.clientY - r.top}px`)
  }, [max])
  const onMouseLeave = useCallback((e: MouseEvent<HTMLElement>) => {
    e.currentTarget.style.transform = ''
  }, [])
  return { onMouseMove, onMouseLeave }
}

export function TiltCard({ children, max = 6, holo = 0.5, god = false, className = '', style }: {
  children: ReactNode; max?: number; holo?: number; god?: boolean; className?: string; style?: CSSProperties
}) {
  const tilt = useTilt(max)
  return (
    <div {...tilt} className={`ma-tilt ${holo > 0 ? 'ma-sheen' : ''} ${god ? 'ma-sheen--god' : ''} ${className}`}
      style={{ ['--holo' as string]: holo, ...style }}>
      {children}
    </div>
  )
}

// ─── Título com caracteres embaralhando (600ms) ─────────────────────────────
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#$%&@'
export function ScrambleText({ text, duration = 600, className, style }: {
  text: string; duration?: number; className?: string; style?: CSSProperties
}) {
  const [out, setOut] = useState(text)
  useEffect(() => {
    if (prefersReducedMotion()) { setOut(text); return }
    let raf = 0
    const start = performance.now()
    const tick = (t: number) => {
      const locked = Math.floor(((t - start) / duration) * text.length)
      setOut(text.split('').map((c, i) => (i < locked || c === ' ' ? c : GLYPHS[(Math.random() * GLYPHS.length) | 0])).join(''))
      if (locked < text.length) raf = requestAnimationFrame(tick)
      else setOut(text)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [text, duration])
  return <span className={className} style={style} aria-label={text}>{out}</span>
}

// ─── Contador com dígitos rolando como placar ───────────────────────────────
export function RollingNumber({ value, className, style }: { value: number; className?: string; style?: CSSProperties }) {
  const [shown, setShown] = useState(0)
  useEffect(() => {
    if (prefersReducedMotion()) { setShown(value); return }
    const id = requestAnimationFrame(() => setShown(value))
    return () => cancelAnimationFrame(id)
  }, [value])
  const digits = String(Math.max(0, Math.round(shown))).padStart(String(Math.round(value)).length, '0').split('')
  return (
    <span className={className} style={{ display: 'inline-flex', fontVariantNumeric: 'tabular-nums', ...style }} aria-label={String(value)}>
      {digits.map((d, i) => (
        <span key={i} style={{ display: 'inline-block', height: '1em', lineHeight: 1, overflow: 'hidden' }}>
          <span style={{
            display: 'flex', flexDirection: 'column',
            transform: `translateY(-${Number(d) * 10}%)`,
            transition: `transform 600ms var(--ease-snap) ${i * 40}ms`,
          }}>
            {Array.from({ length: 10 }, (_, n) => <span key={n} style={{ height: '1em' }}>{n}</span>)}
          </span>
        </span>
      ))}
    </span>
  )
}

// ─── Eyebrow ───────────────────────────────────────────────────────────────
export function Eyebrow({ children, accent, live }: { children: ReactNode; accent?: string; live?: boolean }) {
  return (
    <span className={`ma-eyebrow ${live ? 'ma-eyebrow--plain' : ''}`} style={accent ? { ['--eyebrow-accent' as string]: accent } : undefined}>
      {live && <><span style={{ color: accent ?? 'var(--brand)', fontSize: 9 }}>◆</span><span className="ma-live-dot" /></>}
      {children}
    </span>
  )
}

/** Título "palavra 1 em ink + palavra-chave em brand/gold" */
export function T3Title({ first, accent, gold, size = 'clamp(22px,3vw,30px)', as: Tag = 'h1' }: {
  first: string; accent: string; gold?: boolean; size?: string; as?: 'h1' | 'h2'
}) {
  return (
    <Tag className={`ma-title ${gold ? 'ma-title--gold' : ''} m-0 leading-tight`} style={{ fontSize: size }}>
      {first} <span className="kw">{accent}</span>
    </Tag>
  )
}

// ─── Kill feed ─────────────────────────────────────────────────────────────
export type KillEvent = { id: string | number; actor: string; icon: string; text: string; color?: string }
export function KillFeed({ events }: { events: KillEvent[] }) {
  if (!events.length) return null
  const loop = [...events, ...events]
  return (
    <div className="ma-killfeed" aria-label="Eventos recentes">
      <div className="ma-killfeed__track">
        {loop.map((ev, i) => (
          <span key={`${ev.id}-${i}`} className="ma-kill" aria-hidden={i >= events.length}>
            <b>{ev.actor}</b>
            <span style={{ color: ev.color ?? 'var(--brand)' }}>{ev.icon}</span>
            {ev.text}
          </span>
        ))}
      </div>
    </div>
  )
}

// ─── Skeleton ──────────────────────────────────────────────────────────────
export function Skeleton({ h = 16, w = '100%', r, style }: { h?: number | string; w?: number | string; r?: string; style?: CSSProperties }) {
  return <div className="ma-skeleton" style={{ height: h, width: w, borderRadius: r, ...style }} aria-hidden />
}
export function SkeletonList({ rows = 6, h = 44 }: { rows?: number; h?: number }) {
  return (
    <div className="flex flex-col gap-2" role="status" aria-label="Carregando">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} h={h} r="var(--radius-md)" />)}
    </div>
  )
}

// ─── Toasts de conquista ───────────────────────────────────────────────────
type Achievement = { id: number; title: string; desc?: string; icon?: string; leaving?: boolean }
const AchCtx = createContext<(a: Omit<Achievement, 'id'>) => void>(() => {})
export const useAchievement = () => useContext(AchCtx)

export function AchievementProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Achievement[]>([])
  const seq = useRef(0)
  const push = useCallback((a: Omit<Achievement, 'id'>) => {
    const id = ++seq.current
    setItems((l) => [...l, { ...a, id }])
    window.setTimeout(() => setItems((l) => l.map((x) => (x.id === id ? { ...x, leaving: true } : x))), 4200)
    window.setTimeout(() => setItems((l) => l.filter((x) => x.id !== id)), 4450)
  }, [])
  useEffect(() => {
    const onEvt = (e: Event) => push((e as CustomEvent).detail)
    window.addEventListener('ma:achievement', onEvt)
    return () => window.removeEventListener('ma:achievement', onEvt)
  }, [push])
  return (
    <AchCtx.Provider value={push}>
      {children}
      <div className="ma-toast-stack" role="status" aria-live="polite">
        {items.map((a) => (
          <div key={a.id} className={`ma-toast ${a.leaving ? 'ma-toast--out' : ''}`}>
            <span style={{ fontSize: 24, color: 'var(--gold)' }}>{a.icon ?? '🏆'}</span>
            <div>
              <div className="ma-eyebrow" style={{ ['--eyebrow-accent' as string]: 'var(--gold)' }}>Achievement unlocked</div>
              <div className="font-orbitron font-bold text-[14px]" style={{ color: 'var(--ink)' }}>{a.title}</div>
              {a.desc && <div className="text-[13px] font-medium" style={{ color: 'var(--ink-muted)' }}>{a.desc}</div>}
            </div>
          </div>
        ))}
      </div>
    </AchCtx.Provider>
  )
}
/** Dispara um toast de conquista de qualquer lugar (inclusive fora do React). */
export const announceAchievement = (a: Omit<Achievement, 'id'>) =>
  window.dispatchEvent(new CustomEvent('ma:achievement', { detail: a }))

// ─── Barra de XP ───────────────────────────────────────────────────────────
export function XpBar({ level, xp, xpToNext, label }: { level: number; xp: number; xpToNext: number; label?: string }) {
  const pct = xpToNext > 0 ? Math.min(100, (xp / xpToNext) * 100) : 0
  const prev = useRef(xp)
  const [gain, setGain] = useState<number | null>(null)
  const [levelFlash, setLevelFlash] = useState(false)
  const prevLevel = useRef(level)
  useEffect(() => {
    if (xp > prev.current) {
      setGain(xp - prev.current)
      const t = setTimeout(() => setGain(null), 1200)
      prev.current = xp
      return () => clearTimeout(t)
    }
    prev.current = xp
  }, [xp])
  useEffect(() => {
    if (prevLevel.current > 0 && level > prevLevel.current) {
      setLevelFlash(true)
      announceAchievement({ title: `Level ${level}`, desc: 'Você subiu de level!', icon: '▲' })
      const t = setTimeout(() => setLevelFlash(false), 900)
      prevLevel.current = level
      return () => clearTimeout(t)
    }
    prevLevel.current = level
  }, [level])
  return (
    <div className="flex items-center gap-2 min-w-[120px]" title={label ?? `${xp}/${xpToNext} XP`}>
      {levelFlash && <div className="ma-levelup-flash" />}
      <span key={level} className={`font-orbitron font-bold text-[11px] ${levelFlash ? 'ma-stamp' : ''}`}
        style={{ color: 'var(--brand)', padding: '2px 5px', border: '1px solid var(--brand)', borderRadius: 'var(--radius-xs)' }}>
        LV {level}
      </span>
      <div className="ma-xp flex-1" role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className="ma-xp__fill" style={{ width: `${pct}%` }} />
        {gain != null && <span className="ma-xp__float">+{gain} XP</span>}
      </div>
    </div>
  )
}

// ─── Scoreboard estilo TAB ─────────────────────────────────────────────────
export type ScoreRow = {
  id: string | number; name: string; kills?: number; deaths?: number; assists?: number
  adr?: number; kast?: number; hs?: number; rating?: number; mvp?: boolean; onClick?: () => void
}
export function Scoreboard({ side, title, score, rows }: { side: 'ct' | 'tr'; title: string; score?: number | string; rows: ScoreRow[] }) {
  const color = side === 'ct' ? 'var(--ct-cyan)' : 'var(--utility-orange)'
  const fmt = (n?: number, d = 0) => (n == null || Number.isNaN(n) ? '—' : n.toFixed(d))
  return (
    <div className="ma-panel overflow-hidden" style={{ ['--side' as string]: color }}>
      <div className="ma-sb-head">
        <span>{side === 'ct' ? 'CT' : 'TR'} · {title}</span>
        {score != null && <span style={{ fontSize: 22 }}>{score}</span>}
      </div>
      <div className="overflow-x-auto">
        <table className={`ma-scoreboard ma-scoreboard--${side}`}>
          <thead><tr><th>Jogador</th><th>K</th><th>D</th><th>A</th><th>ADR</th><th>KAST</th><th>HS%</th><th>Rating</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const kd = r.deaths ? (r.kills ?? 0) / r.deaths : r.kills ?? 0
              return (
                <tr key={r.id} onClick={r.onClick} className={r.onClick ? 'ma-crosshair' : undefined}>
                  <td>
                    {r.mvp && <span title="MVP" style={{ color: 'var(--gold)', marginRight: 6 }}>★</span>}
                    {r.name}
                  </td>
                  <td>{fmt(r.kills)}</td>
                  <td>{fmt(r.deaths)}</td>
                  <td>{fmt(r.assists)}</td>
                  <td>{fmt(r.adr, 1)}</td>
                  <td>{r.kast != null ? `${fmt(r.kast, 0)}%` : '—'}</td>
                  <td>{r.hs != null ? `${fmt(r.hs, 0)}%` : '—'}</td>
                  <td style={{ color: kd >= 1 ? 'var(--positive)' : 'var(--negative)' }}>{fmt(r.rating, 2)}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

// ─── Comparação de jogadores (radar ADR, KAST, HS%, K/D, Impact) ───────────
export type CompareStats = { name: string; adr: number; kast: number; hs?: number; kd: number; impact: number }
const AXES: { key: keyof Omit<CompareStats, 'name'>; label: string; max: number; fmt: (n: number) => string }[] = [
  { key: 'adr', label: 'ADR', max: 120, fmt: (n) => n.toFixed(1) },
  { key: 'kast', label: 'KAST', max: 100, fmt: (n) => `${n.toFixed(0)}%` },
  { key: 'hs', label: 'HS%', max: 100, fmt: (n) => `${n.toFixed(0)}%` },
  { key: 'kd', label: 'K/D', max: 2, fmt: (n) => n.toFixed(2) },
  { key: 'impact', label: 'Impact', max: 2, fmt: (n) => n.toFixed(2) },
]
export function PlayerCompare({ a, b, colorA = 'var(--ct-cyan)', colorB = 'var(--utility-orange)' }: {
  a: CompareStats; b: CompareStats; colorA?: string; colorB?: string
}) {
  // Eixos sem dado (ex.: HS% quando a partida não registra) ficam de fora
  const axes = AXES.filter((ax) => a[ax.key] != null && b[ax.key] != null)
  const series = useMemo(() => [a, b].map((p, i) => ({
    label: p.name, color: i === 0 ? colorA : colorB,
    values: axes.map((ax) => {
      const cap = Math.max(ax.max, a[ax.key] || 0, b[ax.key] || 0)
      return Math.min(1, Math.max(0, (p[ax.key] || 0) / cap))
    }),
  })), [a, b, colorA, colorB, axes.length])
  return (
    <div className="ma-panel p-4 grid gap-4 md:grid-cols-[1fr_auto_1fr] items-center">
      <CompareCol p={a} other={b} color={colorA} align="right" axes={axes} />
      <div className="justify-self-center"><CompareRadar labels={axes.map((x) => x.label)} series={series} size={240} /></div>
      <CompareCol p={b} other={a} color={colorB} align="left" axes={axes} />
    </div>
  )
}
function CompareCol({ p, other, color, align, axes }: { p: CompareStats; other: CompareStats; color: string; align: 'left' | 'right'; axes: typeof AXES }) {
  return (
    <div style={{ textAlign: align }}>
      <div className="font-orbitron font-black text-[16px] uppercase mb-2" style={{ color }}>{p.name}</div>
      {axes.map((ax) => {
        const better = (p[ax.key] || 0) > (other[ax.key] || 0)
        return (
          <div key={ax.key} className="flex gap-3 py-1" style={{ justifyContent: align === 'right' ? 'flex-end' : 'flex-start', borderTop: '1px solid var(--line)' }}>
            <span className="ma-eyebrow ma-eyebrow--plain">{ax.label}</span>
            <span className="ma-mono" style={{ color: better ? 'var(--positive)' : 'var(--ink)' }}>{ax.fmt(p[ax.key] || 0)}</span>
          </div>
        )
      })}
    </div>
  )
}

// ─── Sparkline (últimas 5 partidas) ────────────────────────────────────────
export function Sparkline({ values, w = 56, h = 18 }: { values: number[]; w?: number; h?: number }) {
  if (values.length < 2) return null
  const min = Math.min(...values), max = Math.max(...values)
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - ((v - min) / (max - min || 1)) * (h - 2) - 1}`).join(' ')
  const up = values[values.length - 1] >= values[0]
  return (
    <svg className="ma-spark" width={w} height={h} aria-hidden style={{ overflow: 'visible' }}>
      <polyline points={pts} style={{ fill: 'none', stroke: up ? 'var(--positive)' : 'var(--negative)', strokeWidth: 1.5 }} />
    </svg>
  )
}

// ─── Partículas douradas (reward) ──────────────────────────────────────────
export function GoldParticles({ count = 40 }: { count?: number }) {
  const parts = useMemo(() => Array.from({ length: count }, (_, i) => ({
    i, left: Math.random() * 100, delay: Math.random() * 600, dur: 1400 + Math.random() * 1200, dx: (Math.random() - 0.5) * 120, size: 3 + Math.random() * 4,
  })), [count])
  if (prefersReducedMotion()) return null
  return (
    <div className="ma-particles" aria-hidden>
      {parts.map((p) => (
        <span key={p.i} className="ma-particle" style={{
          left: `${p.left}%`, width: p.size, height: p.size, animationDuration: `${p.dur}ms`, animationDelay: `${p.delay}ms`,
          ['--dx' as string]: `${p.dx}px`,
        }} />
      ))}
    </div>
  )
}

function CompareRadar({ labels, series, size }: { labels: string[]; series: { label: string; color: string; values: number[] }[]; size: number }) {
  const c = size / 2, r = size * 0.36, n = labels.length
  const pt = (i: number, v: number) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2
    return [c + r * v * Math.cos(a), c + r * v * Math.sin(a)] as const
  }
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={series.map((s) => s.label).join(' x ')}>
      {[0.25, 0.5, 0.75, 1].map((k) => (
        <polygon key={k} points={labels.map((_, i) => pt(i, k).join(',')).join(' ')} style={{ fill: 'none', stroke: 'var(--line)' }} />
      ))}
      {labels.map((_, i) => { const [x, y] = pt(i, 1); return <line key={i} x1={c} y1={c} x2={x} y2={y} style={{ stroke: 'var(--line)' }} /> })}
      {series.map((s) => (
        <polygon key={s.label} points={s.values.map((v, i) => pt(i, v).join(',')).join(' ')}
          style={{ fill: `color-mix(in srgb, ${s.color} 18%, transparent)`, stroke: s.color, strokeWidth: 1.5, transition: 'all 480ms var(--ease-snap)' }} />
      ))}
      {labels.map((l, i) => {
        const [x, y] = pt(i, 1.2)
        return <text key={l} x={x} y={y + 4} textAnchor="middle" style={{ fill: 'var(--ink-muted)', font: '700 11px var(--font-ui)' }}>{l}</text>
      })}
    </svg>
  )
}
