/**
 * MIX AWARDS T3 · Conquistas do perfil
 *
 * Tudo é derivado de dados reais já carregados no perfil:
 *  - estatísticas da temporada do jogador (kills, first kills, KAST, vitórias…)
 *  - estatísticas de TODOS os jogadores da temporada → "% de jogadores que têm"
 *  - partidas do jogador (recordes por partida e sequência de vitórias)
 *  - missões do level e progresso do álbum (quando disponível)
 */
import { DragEvent, MouseEvent, ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { announceAchievement } from '@/components/t3'
import { prefersReducedMotion } from '@/hooks/useCounter'

// ─── Tipos de entrada ───────────────────────────────────────────────────────
export type AchPlayer = {
  id?: number | string
  nome?: string
  kills?: unknown
  mortes?: unknown
  assistencias?: unknown
  vitorias?: unknown
  qtd_partidas?: unknown
  first_kill?: unknown
  multi_kill?: unknown
  kast?: unknown
  pontos?: unknown
}
export type AchMatch = {
  partida_ganha?: unknown
  kills_jogador?: unknown
  mortes_jogador?: unknown
  assistencias_jogador?: unknown
  adr_jogador?: unknown
  kast_jogador?: unknown
  resultado_time1?: unknown
  resultado_time2?: unknown
  score_time_1?: unknown
  score_time_2?: unknown
}
export type AchMission = { id: number | string; name: string; description?: string; progress: number; target: number; completed: boolean }

type Rarity = 'normal' | 'epica' | 'lendaria' | 'mitica' | 'god'
type Category = 'Combate' | 'Consistência' | 'Social' | 'Temporada' | 'Coleção'

export type Achievement = {
  id: string
  name: string
  desc: string
  icon: string
  category: Category
  rarity: Rarity
  value: number
  target: number
  unit: string
  unlocked: boolean
  /** % de jogadores da temporada que têm (só para conquistas baseadas na temporada) */
  pctPlayers: number | null
}

const RARITY_META: Record<Rarity, { label: string; color: string }> = {
  normal: { label: 'Normal', color: 'var(--rarity-normal)' },
  epica: { label: 'Épica', color: 'var(--rarity-epic)' },
  lendaria: { label: 'Lendária', color: 'var(--rarity-legendary)' },
  mitica: { label: 'Mítica', color: 'var(--rarity-mythic)' },
  god: { label: 'GOD', color: 'var(--rarity-god)' },
}
const RARITY_ORDER: Rarity[] = ['normal', 'epica', 'lendaria', 'mitica', 'god']

const n = (v: unknown) => {
  const x = Number(String(v ?? '').replace(',', '.'))
  return Number.isFinite(x) ? x : 0
}
const kd = (p: AchPlayer) => (n(p.mortes) > 0 ? n(p.kills) / n(p.mortes) : n(p.kills))

/** Mix Rating por partida (mesma fórmula do detalhe da partida; 1.00 = média) */
export function matchRating(m: AchMatch): number | null {
  const rounds = n(m.resultado_time1 ?? m.score_time_1) + n(m.resultado_time2 ?? m.score_time_2)
  if (!rounds) return null
  const kpr = n(m.kills_jogador) / rounds
  const dpr = n(m.mortes_jogador) / rounds
  const apr = n(m.assistencias_jogador) / rounds
  const impact = 2.13 * kpr + 0.42 * apr - 0.41
  return Math.max(0, 0.0073 * n(m.kast_jogador) + 0.3591 * kpr - 0.5329 * dpr + 0.2372 * impact + 0.0032 * n(m.adr_jogador) + 0.1587)
}

function bestWinStreak(matches: AchMatch[]) {
  let best = 0
  let cur = 0
  // partidas vêm da mais recente para a mais antiga; a ordem não muda a maior sequência
  for (const m of matches) {
    const won = m.partida_ganha === true || m.partida_ganha === 1 || m.partida_ganha === '1' || m.partida_ganha === 'true'
    cur = won ? cur + 1 : 0
    best = Math.max(best, cur)
  }
  return best
}

// ─── Catálogo ──────────────────────────────────────────────────────────────
type SeasonDef = {
  id: string; name: string; desc: string; icon: string; category: Category; rarity: Rarity; unit: string; target: number
  /** valor do jogador para esta conquista (aplicado a todos para calcular a %) */
  get: (p: AchPlayer, rank: number) => number
}

const SEASON_DEFS: SeasonDef[] = [
  { id: 'first-blood', name: 'Primeiro Sangue', desc: 'Faça o primeiro abate de um round', icon: '🩸', category: 'Combate', rarity: 'normal', unit: 'first kills', target: 1, get: (p) => n(p.first_kill) },
  { id: 'entry-king', name: 'Entry King', desc: '20 first kills na temporada', icon: '♚', category: 'Combate', rarity: 'lendaria', unit: 'first kills', target: 20, get: (p) => n(p.first_kill) },
  { id: 'matador', name: 'Matador', desc: '100 abates na temporada', icon: '✚', category: 'Combate', rarity: 'epica', unit: 'kills', target: 100, get: (p) => n(p.kills) },
  { id: 'exterminador', name: 'Exterminador', desc: '300 abates na temporada', icon: '☠', category: 'Combate', rarity: 'mitica', unit: 'kills', target: 300, get: (p) => n(p.kills) },
  { id: 'multi', name: 'Multi Kill', desc: '25 rounds com 2+ abates', icon: '✶', category: 'Combate', rarity: 'epica', unit: 'multi kills', target: 25, get: (p) => n(p.multi_kill) },
  { id: 'kast-70', name: 'Regular', desc: 'KAST médio de 70% (mín. 5 partidas)', icon: '◎', category: 'Consistência', rarity: 'epica', unit: '% KAST', target: 70, get: (p) => (n(p.qtd_partidas) >= 5 ? n(p.kast) : 0) },
  { id: 'kast-80', name: 'Pilar do Time', desc: 'KAST médio de 80% (mín. 5 partidas)', icon: '⬢', category: 'Consistência', rarity: 'lendaria', unit: '% KAST', target: 80, get: (p) => (n(p.qtd_partidas) >= 5 ? n(p.kast) : 0) },
  { id: 'kd-12', name: 'Positivo', desc: 'K/D de 1.20 (mín. 10 partidas)', icon: '▲', category: 'Consistência', rarity: 'lendaria', unit: 'K/D', target: 1.2, get: (p) => (n(p.qtd_partidas) >= 10 ? kd(p) : 0) },
  { id: 'estreante', name: 'Estreante', desc: 'Jogue seu primeiro mix', icon: '◆', category: 'Social', rarity: 'normal', unit: 'mixes', target: 1, get: (p) => n(p.qtd_partidas) },
  { id: 'frequentador', name: 'Frequentador', desc: 'Jogue 10 mixes', icon: '◈', category: 'Social', rarity: 'epica', unit: 'mixes', target: 10, get: (p) => n(p.qtd_partidas) },
  { id: 'veterano', name: 'Veterano', desc: 'Jogue 30 mixes', icon: '✪', category: 'Social', rarity: 'mitica', unit: 'mixes', target: 30, get: (p) => n(p.qtd_partidas) },
  { id: 'parceiro', name: 'Parceiro', desc: '50 assistências na temporada', icon: '🤝', category: 'Social', rarity: 'epica', unit: 'assistências', target: 50, get: (p) => n(p.assistencias) },
  { id: 'top10', name: 'Top 10', desc: 'Esteja entre os 10 primeiros do ranking', icon: '🏅', category: 'Temporada', rarity: 'lendaria', unit: 'posição', target: 1, get: (_p, rank) => (rank > 0 && rank <= 10 ? 1 : 0) },
  { id: 'top1', name: 'Rei da Temporada', desc: 'Termine em 1º no ranking', icon: '♛', category: 'Temporada', rarity: 'god', unit: 'posição', target: 1, get: (_p, rank) => (rank === 1 ? 1 : 0) },
]

export function computeAchievements(opts: {
  player: AchPlayer | null
  allPlayers: AchPlayer[]
  matches: AchMatch[]
  seasonId: number
  album?: { obtidas: number; total: number } | null
}): Achievement[] {
  const { player, allPlayers, matches, seasonId, album } = opts
  if (!player) return []
  const ranked = [...allPlayers].sort((a, b) => n(b.pontos) - n(a.pontos))
  const rankOf = (p: AchPlayer) => ranked.findIndex((x) => String(x.id) === String(p.id) || (x.nome && x.nome === p.nome)) + 1
  const myRank = rankOf(player)
  const playing = allPlayers.filter((p) => n(p.qtd_partidas) > 0)

  const list: Achievement[] = SEASON_DEFS.map((d) => {
    const value = d.get(player, myRank)
    const have = playing.length ? playing.filter((p) => d.get(p, rankOf(p)) >= d.target).length : 0
    return {
      id: d.id, name: d.name, desc: d.desc, icon: d.icon, category: d.category, rarity: d.rarity, unit: d.unit,
      value, target: d.target, unlocked: value >= d.target,
      pctPlayers: playing.length ? (have / playing.length) * 100 : null,
    }
  })

  // Temporada: presença
  list.push({
    id: `season-${seasonId}`, name: `Temporada ${seasonId}`, desc: `Jogue ao menos um mix na Temporada ${seasonId}`, icon: 'T' + seasonId,
    category: 'Temporada', rarity: 'normal', unit: 'mixes', value: n(player.qtd_partidas), target: 1, unlocked: n(player.qtd_partidas) >= 1,
    pctPlayers: allPlayers.length ? (playing.length / allPlayers.length) * 100 : null,
  })

  // Recordes por partida e sequência (sem % de jogadores: só temos as partidas deste jogador)
  const maxKills = Math.max(0, ...matches.map((m) => n(m.kills_jogador)))
  const maxAdr = Math.max(0, ...matches.map((m) => n(m.adr_jogador)))
  const maxRating = Math.max(0, ...matches.map((m) => matchRating(m) ?? 0))
  const streak = bestWinStreak(matches)
  list.push(
    { id: 'noite-insana', name: 'Noite Insana', desc: '30 abates em uma partida', icon: '🔥', category: 'Combate', rarity: 'god', unit: 'kills', value: maxKills, target: 30, unlocked: maxKills >= 30, pctPlayers: null },
    { id: 'dano-bruto', name: 'Dano Bruto', desc: 'ADR de 120 em uma partida', icon: '💥', category: 'Combate', rarity: 'lendaria', unit: 'ADR', value: maxAdr, target: 120, unlocked: maxAdr >= 120, pctPlayers: null },
    { id: 'mvp-rating', name: 'Alto Impacto', desc: 'Rating 1.30 em uma partida', icon: '★', category: 'Consistência', rarity: 'mitica', unit: 'rating', value: maxRating, target: 1.3, unlocked: maxRating >= 1.3, pctPlayers: null },
    { id: 'streak-3', name: 'Em Chamas', desc: '3 vitórias seguidas', icon: '⚡', category: 'Consistência', rarity: 'epica', unit: 'vitórias seguidas', value: streak, target: 3, unlocked: streak >= 3, pctPlayers: null },
    { id: 'streak-5', name: 'Imparável', desc: '5 vitórias seguidas', icon: '⚡', category: 'Consistência', rarity: 'mitica', unit: 'vitórias seguidas', value: streak, target: 5, unlocked: streak >= 5, pctPlayers: null },
  )

  // Coleção (álbum) — só quando o progresso do álbum está disponível
  if (album && album.total > 0) {
    const pct = (album.obtidas / album.total) * 100
    ;([
      ['col-25', 'Colecionador', 25, 'epica'],
      ['col-50', 'Meio Caminho', 50, 'lendaria'],
      ['col-90', 'Coleção 90%', 90, 'god'],
    ] as const).forEach(([id, name, t, rarity]) =>
      list.push({ id, name, desc: `Complete ${t}% do álbum`, icon: '▣', category: 'Coleção', rarity, unit: '% do álbum', value: pct, target: t, unlocked: pct >= t, pctPlayers: null }),
    )
  }
  return list
}

// ─── Vitrine (3 slots, arrastável) + "nova" pisca uma vez ──────────────────
const showcaseKey = (pid: unknown) => `mixawards:t3:vitrine:${pid}`
const seenKey = (pid: unknown) => `mixawards:t3:conquistas-vistas:${pid}`

export function useShowcase(playerId: unknown, achievements: Achievement[], isOwn: boolean, maxSlots = 3) {
  const unlocked = useMemo(() => achievements.filter((a) => a.unlocked), [achievements])
  const [ids, setIds] = useState<string[]>([])
  useEffect(() => {
    let saved: string[] = []
    try { saved = JSON.parse(localStorage.getItem(showcaseKey(playerId)) || '[]') } catch { saved = [] }
    const valid = saved.filter((id) => unlocked.some((a) => a.id === id))
    // padrão: as 3 mais raras desbloqueadas
    const next = valid.length
      ? valid.slice(0, maxSlots)
      : [...unlocked].sort((a, b) => RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity)).slice(0, maxSlots).map((a) => a.id)
    // só atualiza se mudou (evita loop de render quando a lista é recriada)
    setIds((prev) => (prev.length === next.length && prev.every((x, i) => x === next[i]) ? prev : next))
  }, [playerId, unlocked, maxSlots])
  const save = (next: string[]) => {
    setIds(next)
    if (isOwn) localStorage.setItem(showcaseKey(playerId), JSON.stringify(next))
  }
  const toggle = (id: string) => {
    if (!isOwn) return
    if (ids.includes(id)) save(ids.filter((x) => x !== id))
    else save([...ids, id].slice(-maxSlots))
  }
  const move = (from: number, to: number) => {
    if (!isOwn || from === to) return
    const next = [...ids]
    const [x] = next.splice(from, 1)
    next.splice(to, 0, x)
    save(next)
  }
  return { ids, toggle, move, unlocked }
}

/** Conquistas desbloqueadas desde a última visita: piscam uma vez e (se próprio) abrem toast */
export function useNewAchievements(playerId: unknown, achievements: Achievement[], isOwn: boolean) {
  const [fresh, setFresh] = useState<Set<string>>(new Set())
  const done = useRef<string>('')
  useEffect(() => {
    if (!achievements.length || !playerId) return
    const sig = `${playerId}:${achievements.filter((a) => a.unlocked).map((a) => a.id).join(',')}`
    if (done.current === sig) return
    done.current = sig
    const key = seenKey(playerId)
    const raw = localStorage.getItem(key)
    const unlockedIds = achievements.filter((a) => a.unlocked).map((a) => a.id)
    if (raw === null) {
      // primeira visita: registra sem alarde
      localStorage.setItem(key, JSON.stringify(unlockedIds))
      return
    }
    let seen: string[] = []
    try { seen = JSON.parse(raw) } catch { seen = [] }
    const news = unlockedIds.filter((id) => !seen.includes(id))
    if (news.length) {
      setFresh(new Set(news))
      if (isOwn) {
        news.slice(0, 3).forEach((id, i) => {
          const a = achievements.find((x) => x.id === id)
          if (a) window.setTimeout(() => announceAchievement({ title: a.name, desc: a.desc, icon: a.icon }), 400 + i * 700)
        })
      }
      localStorage.setItem(key, JSON.stringify(unlockedIds))
    }
  }, [achievements, playerId, isOwn])
  return fresh
}

// ─── Medalha ───────────────────────────────────────────────────────────────
function tilt(e: MouseEvent<HTMLElement>) {
  if (prefersReducedMotion()) return
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  const px = (e.clientX - r.left) / r.width
  const py = (e.clientY - r.top) / r.height
  el.style.setProperty('--rx', `${(0.5 - py) * 12}deg`)
  el.style.setProperty('--ry', `${(px - 0.5) * 12}deg`)
  el.style.setProperty('--mx', `${px * 100}%`)
  el.style.setProperty('--my', `${py * 100}%`)
}
function untilt(e: MouseEvent<HTMLElement>) {
  e.currentTarget.style.setProperty('--rx', '0deg')
  e.currentTarget.style.setProperty('--ry', '0deg')
}

const fmtPct = (p: number | null) => (p == null ? null : `${p.toFixed(p < 1 ? 2 : p < 10 ? 1 : 0).replace('.', ',')}%`)
const fmtVal = (v: number, unit: string) => (unit === 'K/D' || unit === 'rating' ? v.toFixed(2) : Math.floor(v).toString())

function tooltipOf(a: Achievement) {
  const pct = fmtPct(a.pctPlayers)
  return `${a.name} · ${RARITY_META[a.rarity].label}\n${a.desc}${pct ? `\n${pct} dos jogadores da temporada têm` : ''}${a.unlocked ? '' : `\nProgresso: ${fmtVal(a.value, a.unit)}/${fmtVal(a.target, a.unit)} ${a.unit}`}`
}

export function Medal({ a, size = 56, fresh = false }: { a: Achievement; size?: number; fresh?: boolean }) {
  const meta = RARITY_META[a.rarity]
  return (
    <span
      className={`ach-medal r-${a.rarity} ${a.unlocked ? '' : 'is-locked'} ${fresh ? 'is-fresh' : ''}`}
      style={{ width: size, height: size, ['--rc' as string]: meta.color, fontSize: size * 0.42 }}
      aria-hidden
    >
      <span className='ach-medal-icon'>{a.icon}</span>
    </span>
  )
}

export function ShowcaseSlots({
  achievements,
  ids,
  total,
  isOwn,
  onMove,
  onMore,
  fresh,
  unlockedCount,
  totalCount,
  slots = 3,
}: {
  achievements: Achievement[]
  ids: string[]
  total: number
  isOwn: boolean
  onMove: (from: number, to: number) => void
  onMore: () => void
  fresh: Set<string>
  unlockedCount: number
  totalCount: number
  slots?: number
}) {
  const dragFrom = useRef<number | null>(null)
  const items = ids.map((id) => achievements.find((a) => a.id === id)).filter(Boolean) as Achievement[]
  const rest = Math.max(0, total - items.length)
  return (
    <div className='ach-showcase-wrap'>
    <button type='button' className='ach-showcase-label' onClick={onMore} title='Ver todas as conquistas'>
      <span className='ma-eyebrow'>Conquistas</span>
      <b className='ma-mono'>{unlockedCount}/{totalCount}</b>
    </button>
    <div className='ach-showcase' aria-label='Vitrine de conquistas'>
      {Array.from({ length: slots }, (_, i) => i).map((i) => {
        const a = items[i]
        return (
          <div
            key={i}
            className={`ach-slot ${a ? '' : 'is-empty'}`}
            draggable={!!a && isOwn}
            onDragStart={() => { dragFrom.current = i }}
            onDragOver={(e: DragEvent) => { if (isOwn) e.preventDefault() }}
            onDrop={() => { if (dragFrom.current != null && items[i]) onMove(dragFrom.current, i); dragFrom.current = null }}
            title={a ? `${tooltipOf(a)}

Clique para ver todas` : isOwn ? 'Fixe uma conquista na coleção (☆)' : 'Vazio'}
            onClick={onMore}
            onMouseMove={tilt}
            onMouseLeave={untilt}
          >
            {a ? <Medal a={a} fresh={fresh.has(a.id)} /> : <span className='ach-slot-plus'>+</span>}
          </div>
        )
      })}
      {rest > 0 && (
        <button type='button' className='ach-more' onClick={onMore} title='Ver todas as conquistas'>
          +{rest}
        </button>
      )}
    </div>
    </div>
  )
}

/** Coleção completa em modal (único ponto de entrada além da vitrine). */
export function AchievementsModal({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  // portal no <body>: o <main> do layout tem z-index menor que o menu lateral
  return createPortal(
    <div className='ach-modal-backdrop' onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className='ach-modal' role='dialog' aria-modal='true' aria-label='Conquistas'>
        <div className='ach-modal-head'>
          <h2 className='ma-title' style={{ fontSize: 20, margin: 0 }}>Coleção de <span className='kw'>conquistas</span></h2>
          <button type='button' className='ma-btn ma-btn--icon' style={{ width: 36, height: 36, fontSize: 20 }} onClick={onClose} aria-label='Fechar'>×</button>
        </div>
        <div className='ach-modal-body'>{children}</div>
      </div>
    </div>,
    document.body
  )
}

// ─── Aba Conquistas ────────────────────────────────────────────────────────
type SubTab = 'favoritas' | 'conquistas' | 'temporadas' | 'figurinhas'

export function AchievementsTab({
  achievements,
  showcaseIds,
  onTogglePin,
  isOwn,
  fresh,
  missions,
  missionsFooter,
}: {
  achievements: Achievement[]
  showcaseIds: string[]
  onTogglePin: (id: string) => void
  isOwn: boolean
  fresh: Set<string>
  missions: AchMission[]
  missionsFooter?: React.ReactNode
}) {
  const [sub, setSub] = useState<SubTab>('conquistas')
  const [cat, setCat] = useState<Category | 'Todas'>('Todas')
  const [onlyUnlocked, setOnlyUnlocked] = useState(false)
  const unlocked = achievements.filter((a) => a.unlocked).length
  const pct = achievements.length ? Math.round((unlocked / achievements.length) * 100) : 0

  const filtered = achievements
    .filter((a) => (sub === 'favoritas' ? showcaseIds.includes(a.id) : true))
    .filter((a) => (sub === 'temporadas' ? a.category === 'Temporada' : sub === 'figurinhas' ? a.category === 'Coleção' : true))
    .filter((a) => (cat === 'Todas' || sub !== 'conquistas' ? true : a.category === cat))
    .filter((a) => (onlyUnlocked ? a.unlocked : true))
    .sort((a, b) => Number(b.unlocked) - Number(a.unlocked) || RARITY_ORDER.indexOf(b.rarity) - RARITY_ORDER.indexOf(a.rarity))

  const SUBS: [SubTab, string][] = [['favoritas', 'Favoritas'], ['conquistas', 'Conquistas'], ['temporadas', 'Temporadas'], ['figurinhas', 'Figurinhas']]
  const CATS: (Category | 'Todas')[] = ['Todas', 'Combate', 'Consistência', 'Social', 'Temporada', 'Coleção']

  return (
    <div className='ach-tab'>
      <div className='ach-progress ma-panel'>
        <div>
          <span className='ma-eyebrow'>Progresso geral</span>
          <div className='ma-stat' style={{ fontSize: 26, lineHeight: '32px', marginTop: 4 }}>
            {unlocked}/{achievements.length} <span style={{ color: 'var(--ink-muted)', fontSize: 16 }}>conquistas · {pct}%</span>
          </div>
        </div>
        <div className='ach-progress-bar'><span style={{ width: `${pct}%` }} /></div>
      </div>

      <div className='ma-tabs' role='tablist' style={{ marginTop: 14 }}>
        {SUBS.map(([key, label]) => (
          <button key={key} role='tab' aria-selected={sub === key} className='ma-tab' onClick={() => setSub(key)}>
            {label}
          </button>
        ))}
      </div>

      {(
        <>
          {sub === 'conquistas' && (
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 12 }}>
              {CATS.map((c) => (
                <button key={c} type='button' className={`ach-chip ${cat === c ? 'is-on' : ''}`} onClick={() => setCat(c)}>{c}</button>
              ))}
              <label className='ach-check'>
                <input type='checkbox' checked={onlyUnlocked} onChange={(e) => setOnlyUnlocked(e.target.checked)} /> Só desbloqueadas
              </label>
            </div>
          )}
          <div className='ach-grid' style={{ marginTop: 14 }}>
            {filtered.length === 0 && (
              <div className='ach-empty'>
                {sub === 'favoritas' ? 'Nenhuma conquista fixada na vitrine.' : sub === 'figurinhas' ? 'Progresso do álbum indisponível para este perfil.' : 'Nada por aqui ainda.'}
              </div>
            )}
            {filtered.map((a) => {
              const meta = RARITY_META[a.rarity]
              const pinned = showcaseIds.includes(a.id)
              const p = a.target > 0 ? Math.min(100, (a.value / a.target) * 100) : 0
              const pctTxt = fmtPct(a.pctPlayers)
              return (
                <div
                  key={a.id}
                  className={`ach-card r-${a.rarity} ${a.unlocked ? '' : 'is-locked'} ${fresh.has(a.id) ? 'is-fresh' : ''}`}
                  style={{ ['--rc' as string]: meta.color }}
                  title={tooltipOf(a)}
                  onMouseMove={tilt}
                  onMouseLeave={untilt}
                >
                  {pctTxt && <span className='ach-pct'>{pctTxt}</span>}
                  {isOwn && a.unlocked && (
                    <button
                      type='button'
                      className={`ach-pin ${pinned ? 'is-on' : ''}`}
                      onClick={() => onTogglePin(a.id)}
                      title={pinned ? 'Remover da vitrine' : 'Fixar na vitrine'}
                      aria-pressed={pinned}
                    >
                      {pinned ? '★' : '☆'}
                    </button>
                  )}
                  <Medal a={a} fresh={fresh.has(a.id)} />
                  <b className='ach-name'>{a.name}</b>
                  <span className='ach-rarity' style={{ color: meta.color }}>{meta.label}</span>
                  {a.unlocked ? (
                    <span className='ach-desc'>{a.desc}</span>
                  ) : (
                    <>
                      <span className='ach-bar'><span style={{ width: `${p}%` }} /></span>
                      <span className='ach-count'>{fmtVal(a.value, a.unit)}/{fmtVal(a.target, a.unit)} {a.unit}</span>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
