import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Card } from '@/components/ui/Card'
import { LEVEL_COLOR_BY_ID } from '@/components/profile/PlayerProfilePreview'
import { useAuth } from '@/hooks/useAuth'
import { FramedAvatar, Nick, shopAssetUrl, useEmoteFeed, useEquipped } from '@/components/shop/Cosmetics'
import { normalizeTirarTimeEquipment, tirarTimeTitle } from './TirarTimeCosmetics'
import { useQuery } from '@tanstack/react-query'
import type { ShopT3Equipped } from '@/services/api'
import * as api from '@/services/api'
import type { MixMapCard, MixMapPlayerStats, MixPlayer, TirarMixSnapshot } from '@/services/api'

type Team = 'A' | 'B'
type MixPhase = TirarMixSnapshot['fase']
const CAPTAIN_SLOT_BTN_CLASS =
  '!text-xs sm:!text-sm min-h-[32px] sm:min-h-[34px] !px-3 sm:!px-4'

// T3: Time A joga de TR (utility-orange) e Time B de CT (ct-cyan), como no CS2
const TEAM_META: Record<Team, { color: string; soft: string; border: string; side: 'TR' | 'CT' }> = {
  A: {
    color: 'var(--utility-orange)',
    soft: 'color-mix(in srgb, var(--utility-orange) 13%, transparent)',
    border: 'color-mix(in srgb, var(--utility-orange) 35%, transparent)',
    side: 'TR',
  },
  B: {
    color: 'var(--ct-cyan)',
    soft: 'color-mix(in srgb, var(--ct-cyan) 13%, transparent)',
    border: 'color-mix(in srgb, var(--ct-cyan) 35%, transparent)',
    side: 'CT',
  },
}

const PHASE_LABELS: Record<MixPhase, string> = {
  aguardando_capitaes: 'Aguardando capitães',
  aguardando_inicio: 'Aguardando capitães iniciarem',
  countdown: 'Contagem regressiva',
  dice: 'Lançamento de dados',
  draft: 'Picks em andamento',
  finalizado: 'Times definidos',
}

const MAP_CANONICAL_ORDER = [
  'de_ancient',
  'de_anubis',
  'de_cache',
  'de_dust2',
  'de_inferno',
  'de_mirage',
  'de_nuke',
  'de_overpass',
]

function toNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  const normalized = String(value ?? '')
    .trim()
    .replace(',', '.')
    .replace(/[^0-9.-]/g, '')
  const n = Number(normalized)
  return Number.isFinite(n) ? n : 0
}

function normalizeLevel(value: unknown): number {
  const n = toNumber(value)
  return Math.max(0, Math.min(15, Math.round(n)))
}

function levelAccentColor(level: number): string {
  return LEVEL_COLOR_BY_ID[level] || '#a78bfa'
}

function playerNameWithLevel(player?: { nome?: string | null; level?: unknown } | null, fallback = 'Sem capitão') {
  const nome = String(player?.nome || '').trim()
  if (!nome) return fallback
  const lv = normalizeLevel((player as any)?.level)
  return `${nome} (LV ${lv})`
}

function onlineLastSeenLabel(value?: string | null) {
  if (!value) return 'Online agora'
  const ts = new Date(value).getTime()
  if (!Number.isFinite(ts)) return 'Online agora'
  const now = Date.now()
  const days = Math.floor((now - ts) / (24 * 60 * 60 * 1000))
  if (days <= 0) return 'Ativo: hoje'
  if (days === 1) return 'Ativo: ontem'
  if (days < 7) return `Ativo: ${days}d`
  return `Ativo: ${new Date(ts).toLocaleDateString('pt-BR')}`
}

function formatKda(value: unknown): string {
  if (value == null) return '0.00'
  const raw = String(value).trim()
  if (!raw) return '0.00'
  const normalized = raw.replace(',', '.')
  const n = Number(normalized)
  if (!Number.isFinite(n)) return '0.00'
  return n.toFixed(2)
}

function avatarSrc(player?: MixPlayer | null) {
  const raw = String(player?.imagem || '').trim()
  if (!raw) return ''
  if (/^https?:\/\//i.test(raw)) return raw
  if (raw.startsWith('/')) return raw
  return `/${raw}`
}

function initials(name: string) {
  const chunks = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  const a = chunks[0]?.[0] || '?'
  const b = chunks[1]?.[0] || ''
  return `${a}${b}`.toUpperCase()
}

function phaseText(phase?: MixPhase | null) {
  if (!phase) return '—'
  return PHASE_LABELS[phase] ?? phase
}

function mapLabel(mapa?: string | null) {
  const raw = String(mapa || '')
  if (!raw) return '—'
  return raw.replace(/^de_/i, '').replace(/_/g, ' ').toUpperCase()
}

function normalizeDie(value?: number | null): 1 | 2 | 3 | 4 | 5 | 6 {
  if (value && value >= 1 && value <= 6) return value as 1 | 2 | 3 | 4 | 5 | 6
  return 1
}

function Die3D({
  value,
  rolling,
  color,
}: {
  value?: number | null
  rolling?: boolean
  color: string
}) {
  const safe = normalizeDie(value)
  return (
    <div className='tmx-die-stage'>
      <div
        className={`tmx-die-cube show-${safe} ${rolling ? 'is-rolling' : ''} ${value == null ? 'is-empty' : ''}`}
        style={{ ['--tmx-die-accent' as any]: color }}
      >
        <div className='tmx-die-face one'>
          <div className='tmx-die-dot one-1' />
        </div>
        <div className='tmx-die-face two'>
          <div className='tmx-die-dot two-1' />
          <div className='tmx-die-dot two-2' />
        </div>
        <div className='tmx-die-face three'>
          <div className='tmx-die-dot three-1' />
          <div className='tmx-die-dot three-2' />
          <div className='tmx-die-dot three-3' />
        </div>
        <div className='tmx-die-face four'>
          <div className='tmx-die-dot four-1' />
          <div className='tmx-die-dot four-2' />
          <div className='tmx-die-dot four-3' />
          <div className='tmx-die-dot four-4' />
        </div>
        <div className='tmx-die-face five'>
          <div className='tmx-die-dot five-1' />
          <div className='tmx-die-dot five-2' />
          <div className='tmx-die-dot five-3' />
          <div className='tmx-die-dot five-4' />
          <div className='tmx-die-dot five-5' />
        </div>
        <div className='tmx-die-face six'>
          <div className='tmx-die-dot six-1' />
          <div className='tmx-die-dot six-2' />
          <div className='tmx-die-dot six-3' />
          <div className='tmx-die-dot six-4' />
          <div className='tmx-die-dot six-5' />
          <div className='tmx-die-dot six-6' />
        </div>
      </div>
    </div>
  )
}

function PlayerChip({
  player,
  team,
  captain = false,
  compact = false,
  action,
  eq,
  emoteArt,
}: {
  player: MixPlayer
  team: Team
  captain?: boolean
  compact?: boolean
  action?: ReactNode
  eq?: ShopT3Equipped
  emoteArt?: string | null
}) {
  const meta = TEAM_META[team]
  const avatar = avatarSrc(player)
  const level = normalizeLevel((player as any)?.level)
  const levelColor = levelAccentColor(level)
  const displayEq = normalizeTirarTimeEquipment(eq ?? {})
  const equippedTitle = tirarTimeTitle(displayEq)
  return (
    <div
      className={`tmx-chip ${displayEq.pick ? 'cos-card-art' : ''}`}
      style={{
        border: `1px solid ${displayEq.pick ? 'color-mix(in srgb, var(--gold) 55%, transparent)' : meta.border}`,
        background: displayEq.pick
          ? `linear-gradient(90deg, color-mix(in srgb, var(--bg-void) 82%, transparent) 0%, color-mix(in srgb, var(--bg-void) 55%, transparent) 55%, color-mix(in srgb, var(--bg-void) 20%, transparent) 100%), url("${shopAssetUrl(displayEq.pick.art)}") center/cover`
          : captain
          ? `linear-gradient(135deg, ${meta.soft}, rgba(255,255,255,0.03))`
          : 'rgba(255,255,255,0.025)',
        minHeight: compact ? 44 : 62,
      }}
    >
      <FramedAvatar eq={displayEq} size={compact ? 38 : 50} emoteArt={emoteArt}>
      {avatar ? (
        <img
          src={avatar}
          alt={player.nome}
          className='tmx-avatar'
          style={{ width: compact ? 30 : 40, height: compact ? 30 : 40 }}
          onError={(e) => {
            ;(e.target as HTMLImageElement).style.display = 'none'
          }}
        />
      ) : (
        <div
          className='tmx-avatar'
          style={{
            width: compact ? 30 : 40,
            height: compact ? 30 : 40,
            background: `linear-gradient(135deg, ${meta.color}, color-mix(in srgb, ${meta.color} 60%, transparent))`,
          }}
        >
          {initials(player.nome)}
        </div>
      )}
      </FramedAvatar>
      <div style={{ minWidth: 0, flex: 1 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, marginBottom: 5 }}>
          <div
            style={{
              color: 'var(--ink)',
              fontSize: compact ? 13 : 16,
              fontWeight: 700,
              fontFamily: "'Rajdhani',sans-serif",
              lineHeight: 1.2,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              minWidth: 0,
            }}
          >
            {captain && <span title='Capitão' aria-label='Capitão' style={{ color: 'var(--gold)', marginRight: 5 }}>♛</span>}
            <Nick eq={displayEq}>{player.nome}</Nick>
          </div>
          <span
            style={{
              color: levelColor,
              border: `1px solid color-mix(in srgb, ${levelColor} 53%, transparent)`,
              background: `color-mix(in srgb, ${levelColor} 10%, transparent)`,
              boxShadow: `0 0 10px color-mix(in srgb, ${levelColor} 13%, transparent) inset`,
              borderRadius: 'var(--radius-sm)',
              fontSize: compact ? 9 : 10,
              fontWeight: 800,
              fontFamily: "'Orbitron',monospace",
              letterSpacing: 0.5,
              padding: compact ? '1px 5px' : '1px 6px',
              flexShrink: 0,
              lineHeight: 1.25,
            }}
          >
            LV {level}
          </span>
        </div>
        {equippedTitle && (
          <span className='cos-title' style={{ marginBottom: 5, maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {equippedTitle}
          </span>
        )}
        <div
          style={{
            color: 'var(--ink-muted)',
            fontSize: compact ? 11 : 12,
            fontFamily: "'Rajdhani',sans-serif",
            display: 'flex',
            gap: 6,
            alignItems: 'center',
            flexWrap: 'wrap',
          }}
        >
          <span className='tmx-stat-chip'>
            K/D/A <b>{formatKda(player.kda_player)}</b>
          </span>
          <span className='tmx-stat-chip'>
            ADR <b>{toNumber(player.adr).toFixed(1)}</b>
          </span>
        </div>
      </div>
      {action ? (
        <div
          style={{
            marginLeft: 'auto',
            marginRight: 4,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            flexShrink: 0,
          }}
        >
          {action}
        </div>
      ) : null}
    </div>
  )
}

function EmptySlot({ team, label, action }: { team: Team; label: string; action?: ReactNode }) {
  return (
    <div
      className='tmx-chip'
      style={{
        border: `1px dashed ${TEAM_META[team].border}`,
        background: 'rgba(255,255,255,0.015)',
        minHeight: 58,
      }}
    >
      <div className='tmx-avatar tmx-avatar-empty' />
      <div
        style={{
          color: 'var(--ink-muted)',
          fontSize: 12,
          fontFamily: "'Rajdhani',sans-serif",
          letterSpacing: 0.8,
        }}
      >
        {label}
      </div>
      {action ? (
        <div
          style={{
            marginLeft: 'auto',
            marginRight: 4,
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'flex-end',
          }}
        >
          {action}
        </div>
      ) : null}
    </div>
  )
}

function TeamHeader({ team, captainName, vsArt }: { team: Team; captainName?: string | null; vsArt?: string | null }) {
  const isA = team === 'A'
  const safeCaptain = String(captainName || '').trim()
  const title = safeCaptain ? `Time ${safeCaptain}` : `Time ${team}`
  return (
    <div
      className={`tmx-team-title ${isA ? 'is-red' : 'is-blue'}`}
      style={
        vsArt
          ? {
              backgroundImage: `linear-gradient(90deg, color-mix(in srgb, var(--bg-void) 78%, transparent) 0%, color-mix(in srgb, var(--bg-void) 35%, transparent) 60%, transparent 100%), url("${shopAssetUrl(vsArt)}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
            }
          : undefined
      }
    >
      <div className='tmx-team-title-main'>{title}</div>
      <span className='tmx-side-tag' style={{ color: TEAM_META[team].color, borderColor: TEAM_META[team].border }}>
        {TEAM_META[team].side}
      </span>
    </div>
  )
}


/** Botão "Sair" compacto, junto do jogador/capitão que está na sessão. */
function LeaveButton({ busy, onClick }: { busy: boolean; onClick: () => void }) {
  return (
    <button
      type='button'
      className='tmx-leave-btn'
      disabled={busy}
      onClick={(e) => { e.stopPropagation(); onClick() }}
      title='Sair da sessão'
    >
      {busy ? 'Saindo...' : 'Sair'}
    </button>
  )
}

// ── T3 · Pick Mix: barra de etapas, timer, equilíbrio, menu e VS ─────────────
const DRAFT_STEPS = ['Capitães', 'Lobby', 'Picks', 'Mapa', 'Pronto'] as const

function StepBar({ current, children }: { current: number; children?: ReactNode }) {
  return (
    <div className='tmx-stepbar ma-panel'>
      <ol className='tmx-steps' aria-label='Etapas do draft'>
        {DRAFT_STEPS.map((label, i) => {
          const state = i < current ? 'is-done' : i === current ? 'is-current' : ''
          return (
            <li key={label} className={`tmx-step ${state}`} aria-current={i === current ? 'step' : undefined}>
              <span className='tmx-step-dot'>{i < current ? '✓' : i + 1}</span>
              <span className='tmx-step-label'>{label}</span>
            </li>
          )
        })}
      </ol>
      {children ? <div className='tmx-step-info'>{children}</div> : null}
    </div>
  )
}

/** Anel de timer: esvazia conforme os segundos acabam; fica vermelho nos últimos 5s. */
function TimerRing({ seconds, total, color }: { seconds: number; total: number; color: string }) {
  const r = 17
  const c = 2 * Math.PI * r
  const pct = total > 0 ? Math.max(0, Math.min(1, seconds / total)) : 0
  const ringColor = seconds <= 5 ? 'var(--negative)' : color
  return (
    <span className='tmx-timer-ring' role='timer' aria-label={`${seconds} segundos`}>
      <svg width='42' height='42' viewBox='0 0 42 42' aria-hidden>
        <circle cx='21' cy='21' r={r} style={{ fill: 'none', stroke: 'var(--bg-raised)', strokeWidth: 3 }} />
        <circle
          cx='21'
          cy='21'
          r={r}
          style={{
            fill: 'none',
            stroke: ringColor,
            strokeWidth: 3,
            strokeDasharray: c,
            strokeDashoffset: c * (1 - pct),
            strokeLinecap: 'round',
            transform: 'rotate(-90deg)',
            transformOrigin: 'center',
            transition: 'stroke-dashoffset 1s linear, stroke var(--dur-base)',
          }}
        />
      </svg>
      <b style={{ color: ringColor }}>{seconds}</b>
    </span>
  )
}

type BalanceSide = { players: MixPlayer[] }
/** Força estimada do time = soma de (ADR/100 + K/D/A) dos jogadores já no time. */
function teamStrength(side: BalanceSide) {
  return side.players.reduce((acc, p) => acc + toNumber(p.adr) / 100 + toNumber(p.kda_player), 0)
}

function BalanceMeter({ a, b, nameA, nameB }: { a: BalanceSide; b: BalanceSide; nameA: string; nameB: string }) {
  const sa = teamStrength(a)
  const sb = teamStrength(b)
  const total = sa + sb
  if (!a.players.length || !b.players.length || total <= 0) return null
  const pa = Math.round((sa / total) * 100)
  const pb = 100 - pa
  const diff = Math.abs(pa - pb)
  const verdict = diff <= 6 ? 'Equilibrado' : `Vantagem ${pa > pb ? nameA : nameB}`
  return (
    <div className='tmx-balance' title='Força = soma de ADR/100 + K/D/A dos jogadores de cada time'>
      <div className='tmx-balance-head'>
        <span className='ma-eyebrow ma-eyebrow--plain'>Equilíbrio A × B</span>
        <span style={{ color: diff <= 6 ? 'var(--positive)' : 'var(--ink-muted)', fontWeight: 700, fontSize: 13 }}>{verdict}</span>
      </div>
      <div className='tmx-balance-track'>
        <span style={{ width: `${pa}%`, background: TEAM_META.A.color }} />
        <span style={{ flex: 1, background: TEAM_META.B.color }} />
        <i style={{ left: '50%' }} />
      </div>
      <div className='tmx-balance-foot'>
        <span style={{ color: TEAM_META.A.color }}>{pa}% · {nameA}</span>
        <span style={{ color: TEAM_META.B.color }}>{nameB} · {pb}%</span>
      </div>
    </div>
  )
}

/** Tela de "VS" com os capitães quando os dois times fecham. */
function VersusOverlay({
  captainA,
  captainB,
  nameA,
  nameB,
  onClose,
  vsArt,
}: {
  captainA: MixPlayer | null
  captainB: MixPlayer | null
  nameA: string
  nameB: string
  onClose: () => void
  vsArt?: string | null
}) {
  useEffect(() => {
    const t = window.setTimeout(onClose, 3800)
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { window.clearTimeout(t); window.removeEventListener('keydown', onKey) }
  }, [onClose])
  const side = (team: Team, cap: MixPlayer | null, name: string) => {
    const av = avatarSrc(cap)
    return (
      <div className={`tmx-vs-side is-${team}`} style={{ ['--team' as string]: TEAM_META[team].color }}>
        {av ? <img src={av} alt='' className='tmx-vs-avatar' /> : <div className='tmx-vs-avatar'>{initials(cap?.nome || team)}</div>}
        <span className='tmx-vs-tag'>{TEAM_META[team].side}</span>
        <b className='tmx-vs-name'>{name}</b>
      </div>
    )
  }
  return (
    <div
      className='tmx-vs-overlay'
      role='dialog'
      aria-label='Times definidos'
      onClick={onClose}
      style={vsArt ? { backgroundImage: `linear-gradient(color-mix(in srgb, var(--bg-void) 70%, transparent), color-mix(in srgb, var(--bg-void) 88%, transparent)), url("${vsArt}")`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
    >
      {side('A', captainA, nameA)}
      <div className='tmx-vs-mark'>VS</div>
      {side('B', captainB, nameB)}
      <span className='tmx-vs-hint'>Times definidos · clique para continuar</span>
    </div>
  )
}

type TeamAggregateStats = {
  playersCount: number
  avgAdr: number
  avgKda: number
  avgWinRate: number
}

type TeamTopMapStat = {
  mapa: string
  playersWithData: number
  totalPlayers: number
  totalPartidas: number
  totalVitorias: number
  combinedWinRate: number
  avgIndividualWinRate: number
}

function toPercent(value: number, max: number) {
  if (!Number.isFinite(value) || value <= 0 || !Number.isFinite(max) || max <= 0) return 0
  return Math.max(0, Math.min(100, (value / max) * 100))
}

function TeamAggregateCard({
  team,
  stats,
  maxAdr,
  maxKda,
}: {
  team: Team
  stats: TeamAggregateStats
  maxAdr: number
  maxKda: number
}) {
  const accent = team === 'A' ? 'var(--utility-orange)' : 'var(--ct-cyan)'
  const adrPct = toPercent(stats.avgAdr, maxAdr)
  const kdaPct = toPercent(stats.avgKda, maxKda)
  const wrPct = toPercent(stats.avgWinRate, 100)
  if (stats.playersCount === 0) return null
  return (
    <div className='tmx-agg-card'>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          borderRadius: 'var(--radius-full)',
          padding: '3px 10px',
          border: `1px solid color-mix(in srgb, ${accent} 33%, transparent)`,
          color: 'var(--ink)',
          background: `color-mix(in srgb, ${accent} 13%, transparent)`,
          fontSize: 12,
          fontFamily: "'Rajdhani',sans-serif",
          fontWeight: 800,
        }}
      >
        Estatísticas agregadas do time
      </div>
      <div className='tmx-agg-sub'>
        ADR médio, K/D/A médio e win rate do grupo. Atualiza conforme jogadores entram.
      </div>
      <div className='tmx-agg-divider' />

      <div className='tmx-agg-row'>
        <div className='tmx-agg-row-head'>
          <span>ADR médio do time</span>
          <b>{stats.avgAdr.toFixed(1)}</b>
        </div>
        <div className='tmx-agg-bar'>
          <div className='tmx-agg-fill is-adr' style={{ width: `${adrPct}%` }} />
        </div>
      </div>

      <div className='tmx-agg-row'>
        <div className='tmx-agg-row-head'>
          <span>K/D/A médio</span>
          <b>{stats.avgKda.toFixed(2)}</b>
        </div>
        <div className='tmx-agg-bar'>
          <div className='tmx-agg-fill is-kda' style={{ width: `${kdaPct}%` }} />
        </div>
      </div>

      <div className='tmx-agg-row'>
        <div className='tmx-agg-row-head'>
          <span>Win rate médio</span>
          <b>{stats.avgWinRate.toFixed(0)}%</b>
        </div>
        <div className='tmx-agg-bar'>
          <div className='tmx-agg-fill is-wr' style={{ width: `${wrPct}%` }} />
        </div>
      </div>

      <div className='tmx-agg-foot'>{stats.playersCount}/5 jogadores considerados</div>
    </div>
  )
}

function TeamTopMapsCard({
  team,
  maps,
}: {
  team: Team
  maps: TeamTopMapStat[]
}) {
  const accent = team === 'A' ? 'var(--utility-orange)' : 'var(--ct-cyan)'
  return (
    <div className='tmx-topmaps-card'>
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          borderRadius: 'var(--radius-full)',
          padding: '3px 10px',
          border: `1px solid color-mix(in srgb, ${accent} 33%, transparent)`,
          color: '#ffffff',
          background: `color-mix(in srgb, ${accent} 13%, transparent)`,
          fontSize: 12,
          fontFamily: "'Rajdhani',sans-serif",
          fontWeight: 800,
        }}
      >
        Média do TOP 3 melhores mapas do time
      </div>
      <div className='tmx-topmaps-sub'>
        Média dos mapas com maiores winrates do jogadores.
      </div>
      <div className='tmx-agg-divider' />

      {maps.length === 0 ? (
        <div className='tmx-topmaps-empty'>
          Ainda não há histórico de mapas suficiente para o time.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {maps.map((item, index) => (
            <div key={`${team}-top-map-${item.mapa}-${index}`} className='tmx-topmap-row'>
              <div className='tmx-topmap-head'>
                <div>
                  <span className='tmx-topmap-rank'>#{index + 1}</span> {mapLabel(item.mapa)}
                </div>
                <b>{item.combinedWinRate.toFixed(1)}%</b>
              </div>
              <div className='tmx-agg-bar'>
                <div
                  className='tmx-agg-fill is-topmap'
                  style={{ width: `${toPercent(item.combinedWinRate, 100)}%` }}
                />
              </div>
              <div className='tmx-topmap-meta'>
                {item.playersWithData}/{item.totalPlayers} jogadores · {item.totalPartidas} partidas ·{' '}
                {item.totalVitorias} vitórias · WR médio individual {item.avgIndividualWinRate.toFixed(1)}%
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function MapStatsProjection({
  mapCard,
  teamNames,
  onClose,
}: {
  mapCard: MixMapCard
  teamNames: Record<Team, string>
  onClose: () => void
}) {
  const buildRows = (team: Team) => {
    const stats = [...(mapCard.stats?.[team] || [])]
    const ordered = stats.sort((a, b) => {
      if (b.partidas !== a.partidas) return b.partidas - a.partidas
      if (b.vitorias !== a.vitorias) return b.vitorias - a.vitorias
      return b.winRate - a.winRate
    })
    return Array.from({ length: 5 }, (_, idx) => ordered[idx] || null)
  }

  const teamRowsA = buildRows('A')
  const teamRowsB = buildRows('B')

  const renderRow = (row: MixMapPlayerStats | null, idx: number, side: Team) => {
    const tone = side === 'A' ? 'var(--utility-orange)' : 'var(--ct-cyan)'
    if (!row) {
      return (
        <div key={`${side}-empty-${idx}`} className='tmx-proj-player is-empty'>
          <div className='tmx-proj-player-name'>Jogador {idx + 1}</div>
          <div className='tmx-proj-player-stats'>Sem dados para este mapa</div>
        </div>
      )
    }
    return (
      <div key={`${side}-${row.jogador_id}-${idx}`} className='tmx-proj-player'>
        <div className='tmx-proj-player-name' style={{ color: tone }}>
          {idx + 1}. {row.nome}
        </div>
        <div className='tmx-proj-player-stats'>
          <span>
            Partidas <b>{row.partidas}</b>
          </span>
          <span>
            Vitórias <b>{row.vitorias}</b>
          </span>
          <span>
            Win rate <b>{row.winRate.toFixed(1)}%</b>
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className='tmx-proj-overlay' onClick={onClose}>
      <div className='tmx-proj-modal' onClick={(e) => e.stopPropagation()}>
        <div className='tmx-proj-door left' />
        <div className='tmx-proj-door right' />

        <div className='tmx-proj-head'>
          <div>
            <div className='tmx-proj-kicker'>DESEMPENHO DOS JOGADORES</div>
            <div className='tmx-proj-title'>{mapLabel(mapCard.mapa)}</div>
          </div>
          <button type='button' className='tmx-proj-close' onClick={onClose}>
            Fechar
          </button>
        </div>

        <div className='tmx-proj-grid'>
          <div className='tmx-proj-team is-red'>
            <div className='tmx-proj-team-title'>{teamNames.A}</div>
            {teamRowsA.map((row, idx) => renderRow(row, idx, 'A'))}
          </div>
          <div className='tmx-proj-team is-blue'>
            <div className='tmx-proj-team-title'>{teamNames.B}</div>
            {teamRowsB.map((row, idx) => renderRow(row, idx, 'B'))}
          </div>
        </div>
      </div>
    </div>
  )
}

function AcceptMatchModal({
  accept,
  isParticipant,
  busy,
  onAccept,
}: {
  accept: TirarMixSnapshot['accept']
  isParticipant: boolean
  busy: boolean
  onAccept: () => void
}) {
  const [secondsLeft, setSecondsLeft] = useState(accept.secondsLeft)

  // Sincroniza com o servidor a cada poll e faz a contagem regressiva local de 1s.
  useEffect(() => {
    setSecondsLeft(accept.secondsLeft)
  }, [accept.secondsLeft])

  useEffect(() => {
    const id = window.setInterval(() => {
      setSecondsLeft((s) => Math.max(0, s - 1))
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  const total = accept.total || 0
  const aceitos = accept.acceptedCount || 0
  const jaAceitei = accept.meAceitou

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 120,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'rgba(0,0,0,.72)',
        backdropFilter: 'blur(6px)',
        padding: 16,
      }}
    >
      <div
        style={{
          width: 'min(560px, 96vw)',
          borderRadius: 'var(--radius-lg)',
          border: '2px solid #16a34a',
          background: 'linear-gradient(180deg, rgba(8,30,16,.98), rgba(4,16,9,.98))',
          boxShadow: '0 0 0 1px rgba(34,197,94,.25), 0 24px 80px rgba(0,0,0,.7), 0 0 36px rgba(34,197,94,.35)',
          padding: '22px 22px 24px',
          textAlign: 'center',
        }}
      >
        <div
          style={{
            fontFamily: "'Orbitron',monospace",
            fontWeight: 900,
            letterSpacing: 2,
            fontSize: 'clamp(18px,2.6vw,24px)',
            color: 'var(--positive)',
            textShadow: '0 0 16px color-mix(in srgb, var(--positive) 50%, transparent)',
          }}
        >
          A SUA PARTIDA ESTÁ PRONTA!
        </div>
        <div
          style={{
            marginTop: 6,
            fontFamily: "'Rajdhani',sans-serif",
            fontWeight: 700,
            color: 'var(--ink-muted)',
            fontSize: 14,
          }}
        >
          {aceitos}/{total} aceitaram · {secondsLeft}s
        </div>

        <div
          style={{
            height: 6,
            borderRadius: 'var(--radius-xs)',
            background: 'rgba(255,255,255,.12)',
            overflow: 'hidden',
            margin: '12px auto 0',
            maxWidth: 360,
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${total ? (aceitos / total) * 100 : 0}%`,
              background: 'linear-gradient(90deg,#16a34a,var(--positive))',
              borderRadius: 'var(--radius-xs)',
              transition: 'width .3s ease',
            }}
          />
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 10,
            margin: '18px 0 6px',
          }}
        >
          {accept.players.map((p) => {
            const avatar = avatarSrc(p as unknown as MixPlayer)
            return (
              <div
                key={`accept-${p.jogador_id}`}
                title={p.nome}
                style={{
                  width: 78,
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 5,
                  opacity: p.aceitou ? 1 : 0.5,
                }}
              >
                <div style={{ position: 'relative' }}>
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={p.nome}
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: `2px solid ${p.aceitou ? 'var(--positive)' : 'rgba(255,255,255,.25)'}`,
                        boxShadow: p.aceitou ? '0 0 12px color-mix(in srgb, var(--positive) 50%, transparent)' : 'none',
                      }}
                      onError={(e) => {
                        ;(e.target as HTMLImageElement).style.display = 'none'
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 46,
                        height: 46,
                        borderRadius: '50%',
                        background: 'rgba(255,255,255,.08)',
                        border: `2px solid ${p.aceitou ? 'var(--positive)' : 'rgba(255,255,255,.25)'}`,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontFamily: "'Orbitron',monospace",
                        fontWeight: 800,
                        fontSize: 13,
                        color: 'var(--ink)',
                      }}
                    >
                      {initials(p.nome)}
                    </div>
                  )}
                  <span
                    style={{
                      position: 'absolute',
                      right: -2,
                      bottom: -2,
                      width: 18,
                      height: 18,
                      borderRadius: '50%',
                      background: p.aceitou ? '#16a34a' : 'rgba(20,20,20,.9)',
                      border: '2px solid rgba(4,16,9,1)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 11,
                      color: 'var(--ink)',
                      fontWeight: 900,
                    }}
                  >
                    {p.aceitou ? '✓' : '…'}
                  </span>
                </div>
                <div
                  style={{
                    fontFamily: "'Rajdhani',sans-serif",
                    fontWeight: 700,
                    fontSize: 11,
                    color: p.aceitou ? '#fff' : 'rgba(255,255,255,.55)',
                    maxWidth: 78,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {p.is_capitao ? '★ ' : ''}
                  {p.nome}
                </div>
              </div>
            )
          })}
        </div>

        {isParticipant ? (
          <Btn
            color='#16a34a'
            size='lg'
            className='!text-base min-h-[48px] !px-8 mt-2'
            disabled={jaAceitei || busy}
            onClick={onAccept}
          >
            {jaAceitei ? '✓ VOCÊ ACEITOU' : busy ? 'ACEITANDO...' : 'ACEITAR'}
          </Btn>
        ) : (
          <div
            style={{
              marginTop: 8,
              fontFamily: "'Rajdhani',sans-serif",
              fontWeight: 700,
              color: 'var(--ink-muted)',
              fontSize: 13,
            }}
          >
            Aguardando os jogadores aceitarem a partida...
          </div>
        )}
      </div>
    </div>
  )
}

export default function TirarTimePage() {
  const { isLogged, isAdmin } = useAuth()

  const [snapshot, setSnapshot] = useState<TirarMixSnapshot | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' | '' }>({
    msg: '',
    type: '',
  })
  const [rollingTeam, setRollingTeam] = useState<Team | null>(null)
  const [pickAnimId, setPickAnimId] = useState<number | null>(null)
  const [diceDisplay, setDiceDisplay] = useState<Record<Team, { d1: number | null; d2: number | null }>>({
    A: { d1: null, d2: null },
    B: { d1: null, d2: null },
  })
  const [mapStatsOpen, setMapStatsOpen] = useState<Record<string, boolean>>({})
  const [mapProjectionKey, setMapProjectionKey] = useState<string | null>(null)
  const [mapImageTry, setMapImageTry] = useState<Record<string, number>>({})
  const [vsSeenFor, setVsSeenFor] = useState<number | null>(null)
  const timerTotalRef = useRef<{ key: string; total: number }>({ key: '', total: 20 })

  const mountedRef = useRef(true)
  const pollLockRef = useRef(false)
  const previousPoolRef = useRef<number[]>([])
  const toastTimerRef = useRef<number | null>(null)
  const diceSpinTimerRef = useRef<number | null>(null)

  const showToast = useCallback((msg: string, type: 'ok' | 'err') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToast({ msg, type })
    toastTimerRef.current = window.setTimeout(() => {
      setToast({ msg: '', type: '' })
    }, 2600)
  }, [])

  const clearDiceSpin = useCallback(() => {
    if (diceSpinTimerRef.current) {
      window.clearInterval(diceSpinTimerRef.current)
      diceSpinTimerRef.current = null
    }
  }, [])

  const applySnapshot = useCallback((next: TirarMixSnapshot) => {
    const nextPool = next.pool.map((p) => Number(p.jogador_id))
    const removed = previousPoolRef.current.find((id) => !nextPool.includes(id))
    if (removed) {
      setPickAnimId(removed)
      window.setTimeout(() => {
        setPickAnimId((current) => (current === removed ? null : current))
      }, 720)
    }
    previousPoolRef.current = nextPool
    if (next.fase !== 'dice' && next.mapDraft?.stage !== 'dice') setRollingTeam(null)
    setSnapshot(next)
    setError('')
  }, [])

  const randomDice = useCallback(() => Math.floor(Math.random() * 6) + 1, [])

  const mapImageCandidates = useCallback((m: MixMapCard) => {
    const mapKey = String(m?.mapa || '').trim().toLowerCase()
    const rawImage = String(m?.image || '').trim()
    const cleanRaw = rawImage.replace(/^\/+/, '')
    const normalizedImage = !cleanRaw
      ? ''
      : /^https?:\/\//i.test(rawImage)
      ? rawImage
      : cleanRaw.startsWith('uploads/')
      ? `/${cleanRaw}`
      : cleanRaw.startsWith('de_')
      ? `/uploads/mapas/${cleanRaw}`
      : `/uploads/mapas/${cleanRaw}`

    const list = [
      `/uploads/mapas/${mapKey}.png`,
      `/uploads/mapas/${mapKey}.jpg`,
      `/uploads/mapas/${mapKey}.jpeg`,
      `/uploads/mapas/${mapKey}.webp`,
      normalizedImage,
      cleanRaw ? `/${cleanRaw}` : '',
    ].filter(Boolean)

    return Array.from(new Set(list))
  }, [])

  const bootstrap = useCallback(async () => {
    if (!isLogged) {
      setLoading(false)
      setSnapshot(null)
      return
    }
    setLoading(true)
    try {
      const snap = await api.mixSessaoAtual()
      if (!mountedRef.current) return
      applySnapshot(snap)
    } catch (err: any) {
      if (!mountedRef.current) return
      setError(err?.message || 'Erro ao carregar sessão de tirar time.')
    } finally {
      if (mountedRef.current) setLoading(false)
    }
  }, [applySnapshot, isLogged])

  const refreshSnapshot = useCallback(
    async (sessionId?: number) => {
      if (!isLogged || pollLockRef.current) return
      pollLockRef.current = true
      try {
        const snap = await api.mixSnapshot(sessionId)
        if (!mountedRef.current) return
        applySnapshot(snap)
      } catch {
        // polling silencioso
      } finally {
        pollLockRef.current = false
      }
    },
    [applySnapshot, isLogged]
  )

  useEffect(() => {
    mountedRef.current = true
    bootstrap()
    return () => {
      mountedRef.current = false
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
      clearDiceSpin()
    }
  }, [bootstrap, clearDiceSpin])

  useEffect(() => {
    if (!snapshot || rollingTeam) return
    const diceSource = snapshot.mapDraft?.stage && snapshot.mapDraft.stage !== 'idle'
      ? snapshot.mapDraft.dice
      : snapshot.dice
    setDiceDisplay({
      A: { d1: diceSource.a.d1, d2: diceSource.a.d2 },
      B: { d1: diceSource.b.d1, d2: diceSource.b.d2 },
    })
  }, [
    rollingTeam,
    snapshot?.dice.a.d1,
    snapshot?.dice.a.d2,
    snapshot?.dice.b.d1,
    snapshot?.dice.b.d2,
    snapshot?.mapDraft?.stage,
    snapshot?.mapDraft?.dice.a.d1,
    snapshot?.mapDraft?.dice.a.d2,
    snapshot?.mapDraft?.dice.b.d1,
    snapshot?.mapDraft?.dice.b.d2,
  ])

  useEffect(() => {
    clearDiceSpin()
    if (!rollingTeam) return
    diceSpinTimerRef.current = window.setInterval(() => {
      setDiceDisplay((prev) => ({
        ...prev,
        [rollingTeam]: { d1: randomDice(), d2: randomDice() },
      }))
    }, 95)
    return clearDiceSpin
  }, [clearDiceSpin, randomDice, rollingTeam])

  useEffect(() => {
    if (!isLogged || !snapshot?.id) return
    const sessionId = snapshot.id
    // Pausa o poll quando a aba está em segundo plano: ninguém está vendo o
    // draft, então não há motivo para continuar batendo no servidor a cada
    // 1.2s. Ao voltar o foco, refaz o snapshot na hora para não ficar
    // desatualizado.
    const poll = () => {
      if (document.hidden) return
      refreshSnapshot(sessionId)
    }
    const pollId = window.setInterval(poll, 1200)
    const hbId = window.setInterval(() => {
      if (document.hidden) return
      api.mixHeartbeat().catch(() => {})
    }, 25000)
    const onVisibilityChange = () => {
      if (!document.hidden) {
        refreshSnapshot(sessionId)
        api.mixHeartbeat().catch(() => {})
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      window.clearInterval(pollId)
      window.clearInterval(hbId)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [isLogged, refreshSnapshot, snapshot?.id])

  useEffect(() => {
    if (!snapshot || snapshot.mapDraft?.stage === 'idle') {
      setMapStatsOpen({})
      setMapProjectionKey(null)
      setMapImageTry({})
    }
  }, [snapshot?.id, snapshot?.mapDraft?.stage])

  // Após concluir os vetos dos mapas, recarrega a página depois de 1 minuto para
  // limpar o estado/cache e não ficar travado na tela de conclusão.
  useEffect(() => {
    const vetosConcluidos =
      snapshot?.fase === 'finalizado' && snapshot?.mapDraft?.stage === 'done'
    if (!vetosConcluidos) return
    const timer = window.setTimeout(() => {
      window.location.reload()
    }, 60_000)
    return () => window.clearTimeout(timer)
  }, [snapshot?.id, snapshot?.fase, snapshot?.mapDraft?.stage])

  useEffect(() => {
    if (!mapProjectionKey || !snapshot?.mapDraft?.maps?.length) return
    const exists = snapshot.mapDraft.maps.some((m) => m.mapa === mapProjectionKey)
    if (!exists) setMapProjectionKey(null)
  }, [mapProjectionKey, snapshot?.mapDraft?.maps])

  useEffect(() => {
    if (!mapProjectionKey) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMapProjectionKey(null)
        setMapStatsOpen({})
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mapProjectionKey])

  const runAction = useCallback(
    async (id: string, fn: () => Promise<TirarMixSnapshot>, okMsg?: string) => {
      setBusy(id)
      try {
        const next = await fn()
        if (!mountedRef.current) return
        applySnapshot(next)
        if (okMsg) showToast(okMsg, 'ok')
      } catch (err: any) {
        if (!mountedRef.current) return
        showToast(err?.message || 'Erro ao executar ação.', 'err')
      } finally {
        if (id === 'roll') setRollingTeam(null)
        if (mountedRef.current) setBusy('')
      }
    },
    [applySnapshot, showToast]
  )

  const rollWithAnimation = useCallback(
    async (team: Team) => {
      if (!snapshot?.id || busy) return
      const startedAt = Date.now()
      setRollingTeam(team)
      setBusy('roll')
      try {
        const next = await api.mixRolarDados(snapshot.id)
        const elapsed = Date.now() - startedAt
        const minAnimationMs = 950
        const waitMs = Math.max(0, minAnimationMs - elapsed)
        if (waitMs > 0) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, waitMs))
        }
        if (!mountedRef.current) return
        applySnapshot(next)
        showToast('Dado lançado.', 'ok')
      } catch (err: any) {
        if (!mountedRef.current) return
        showToast(err?.message || 'Erro ao lançar dados.', 'err')
      } finally {
        clearDiceSpin()
        if (mountedRef.current) {
          setRollingTeam(null)
          setBusy('')
        }
      }
    },
    [applySnapshot, busy, clearDiceSpin, showToast, snapshot?.id]
  )

  const myTeam = snapshot?.me.team || null
  const isCaptain = snapshot?.me.role === 'capitao'
  const mapStage = snapshot?.mapDraft?.stage || 'idle'
  const isMapFlow = !!snapshot && mapStage !== 'idle'

  const canManageCaptainSlots =
    !!snapshot && snapshot.fase !== 'draft' && snapshot.fase !== 'finalizado'
  const canShowCaptainEnter = (team: Team) =>
    canManageCaptainSlots && snapshot?.me.role !== 'capitao' && !snapshot?.teams[team].captain
  const canShowCaptainLeave = (team: Team) =>
    canManageCaptainSlots && isCaptain && myTeam === team && !!snapshot?.teams[team].captain

  const canEnterPlayer =
    !!snapshot && snapshot.fase !== 'draft' && snapshot.fase !== 'finalizado'

  const canLeave = !!snapshot && snapshot.me.role !== 'fora'
  const canCreateSession = isAdmin && !!snapshot

  const canStart =
    !!snapshot &&
    isCaptain &&
    (snapshot.fase === 'aguardando_inicio' || snapshot.fase === 'countdown')

  const canRoll =
    !!snapshot &&
    isCaptain &&
    myTeam !== null &&
    ((snapshot.fase === 'dice' && snapshot.dice.turn === myTeam) ||
      (snapshot.mapDraft?.stage === 'dice' && snapshot.mapDraft.dice.turn === myTeam)) &&
    busy !== 'roll'

  const canPick = useMemo(() => {
    return !!snapshot && snapshot.fase === 'draft' && isCaptain && snapshot.draft.pickTurn === myTeam
  }, [isCaptain, myTeam, snapshot])
  const canBanMap =
    !!snapshot &&
    isCaptain &&
    myTeam !== null &&
    snapshot.mapDraft?.stage === 'veto' &&
    snapshot.mapDraft.veto.turn === myTeam &&
    !busy

  // Etapa atual da barra: Capitães → Lobby → Picks → Mapa → Pronto
  const captainsCount = (snapshot?.teams?.A?.captain ? 1 : 0) + (snapshot?.teams?.B?.captain ? 1 : 0)
  const stepIndex = !snapshot
    ? 0
    : isMapFlow
    ? mapStage === 'done'
      ? 4
      : 3
    : snapshot.fase === 'finalizado'
    ? 3
    : snapshot.fase === 'draft' || snapshot.fase === 'dice'
    ? 2
    : snapshot.fase === 'aguardando_capitaes' && captainsCount < 2
    ? 0
    : 1

  // Timer da vez (pick ou veto) e o total observado para o anel
  const turnTeam: Team | null = isMapFlow
    ? mapStage === 'veto'
      ? (snapshot?.mapDraft?.veto.turn as Team | null) ?? null
      : null
    : snapshot?.fase === 'draft'
    ? (snapshot.draft.pickTurn as Team | null) ?? null
    : null
  const turnSeconds = isMapFlow ? snapshot?.mapDraft?.vetoSecondsLeft ?? 0 : snapshot?.draft.pickSecondsLeft ?? 0
  const turnKey = `${isMapFlow ? 'veto' : 'pick'}-${turnTeam}-${(snapshot?.teams?.A?.picks?.length ?? 0) + (snapshot?.teams?.B?.picks?.length ?? 0)}-${snapshot?.mapDraft?.maps?.filter((m) => m.banido).length ?? 0}`
  if (turnTeam && timerTotalRef.current.key !== turnKey) {
    timerTotalRef.current = { key: turnKey, total: Math.max(turnSeconds, 1) }
  }
  const turnTotal = Math.max(timerTotalRef.current.total, turnSeconds, 1)

  const firstFreeSlot = (() => {
    const used = new Set((snapshot?.pool || []).map((p: any) => Number(p?.pool_slot)))
    for (let i = 1; i <= 8; i += 1) if (!used.has(i)) return i
    return null
  })()
  const meInPool = !!snapshot && snapshot.me.role !== 'fora'
  const showVersus =
    !!snapshot &&
    snapshot.fase === 'finalizado' &&
    !!snapshot.teams.A.captain &&
    !!snapshot.teams.B.captain &&
    vsSeenFor !== snapshot.id

  const inSession = !!snapshot && snapshot.me.role !== 'fora'
  const { emoteOf, showLocal } = useEmoteFeed(isLogged && !!snapshot)
  const { data: shopMe } = useQuery({ queryKey: ['shop-t3-me'], queryFn: api.shopT3Me, enabled: isLogged, staleTime: 60_000 })
  const { data: shopCatalog } = useQuery({ queryKey: ['shop-t3-catalog'], queryFn: api.shopT3Catalog, staleTime: 300_000 })
  const myEmotes = (shopCatalog?.items ?? []).filter((i) => i.kind === 'emote' && shopMe?.ownedItemIds.includes(i.id))
  const [emoteCooldown, setEmoteCooldown] = useState(false)
  const sendEmote = async (emoteId: string) => {
    if (emoteCooldown) return
    setEmoteCooldown(true)
    window.setTimeout(() => setEmoteCooldown(false), 2500)
    try {
      const { event } = await api.shopT3SendEmote(emoteId)
      showLocal(event.jogadorId, event.art, event.id)
    } catch (e: any) {
      showToast(e?.message || 'Não foi possível enviar o emote.', 'err')
    }
  }

  const equippedOf = useEquipped([
    snapshot?.teams?.A?.captain?.jogador_id,
    snapshot?.teams?.B?.captain?.jogador_id,
    ...(snapshot?.teams?.A?.picks || []).map((p) => p.jogador_id),
    ...(snapshot?.teams?.B?.picks || []).map((p) => p.jogador_id),
    ...(snapshot?.pool || []).map((p) => p.jogador_id),
  ])

  const poolSlots = useMemo(() => {
    const slotMap = new Map<number, MixPlayer>()
    const overflow: MixPlayer[] = []

    for (const player of snapshot?.pool || []) {
      const slot = Number((player as any)?.pool_slot)
      if (Number.isInteger(slot) && slot >= 1 && slot <= 8 && !slotMap.has(slot)) {
        slotMap.set(slot, player)
      } else {
        overflow.push(player)
      }
    }

    for (let slot = 1; slot <= 8; slot += 1) {
      if (!slotMap.has(slot) && overflow.length) {
        slotMap.set(slot, overflow.shift() as MixPlayer)
      }
    }

    return Array.from({ length: 8 }, (_, idx) => ({
      slot: idx + 1,
      player: slotMap.get(idx + 1) || null,
    }))
  }, [snapshot?.pool])

  const poolCount = snapshot?.pool.length ?? 0
  const readyLabel = snapshot ? `${snapshot.start.readyCount}/2` : '0/2'
  const phaseLabel = !snapshot
    ? '—'
    : isMapFlow
    ? mapStage === 'countdown'
      ? 'Transição para veto'
      : mapStage === 'dice'
      ? 'Dados do veto'
      : mapStage === 'veto'
      ? 'Vetos de mapas'
      : 'Mapa definido'
    : phaseText(snapshot?.fase)
  const phaseBadge = !snapshot
    ? '—'
    : isMapFlow
    ? mapStage === 'countdown'
      ? 'pré-veto'
      : mapStage === 'dice'
      ? 'dados do veto'
      : mapStage === 'veto'
      ? 'vetos ativos'
      : 'mapa final'
    : phaseText(snapshot.fase)
  const phaseDescription = !snapshot
    ? 'Crie uma sessão e defina os capitães para iniciar.'
    : isMapFlow
    ? mapStage === 'countdown'
      ? `Vetos iniciam em ${snapshot?.mapDraft?.countdownSeconds ?? 0}s.`
      : mapStage === 'dice'
      ? 'Capitães lançam os dados para definir quem veta primeiro.'
      : mapStage === 'veto'
      ? 'Capitães alternam vetos até restar apenas um mapa.'
      : `Mapa definido: ${mapLabel(snapshot?.mapDraft?.selectedMap)}.`
    : snapshot.fase === 'aguardando_capitaes'
    ? 'Aguardando dois capitães entrarem na sessão.'
    : snapshot.fase === 'aguardando_inicio'
    ? 'Capitães definidos. Ambos devem iniciar para liberar os dados.'
    : snapshot.fase === 'countdown'
    ? `Contagem regressiva ativa: ${snapshot.start.countdownSeconds}s para iniciar.`
    : snapshot.fase === 'dice'
    ? 'Capitães lançam os dados para definir a ordem dos picks.'
    : snapshot.fase === 'draft'
    ? 'Capitães escolhem alternadamente até fechar os dois times.'
    : 'Times completos e prontos para jogar.'
  const pickPhaseTitle = snapshot?.fase === 'dice' ? 'FASE DE DADOS' : 'FASE DE PICKS ESTRATÉGICOS'
  const pickPhaseDescription =
    snapshot?.fase === 'draft'
      ? 'Capitães se alternam nas escolhas até completar os dois times.'
      : snapshot?.fase === 'dice'
      ? 'Lance os dados para definir quem faz a primeira escolha.'
      : snapshot?.fase === 'countdown'
      ? `Partida iniciando em ${snapshot.start.countdownSeconds}s.`
      : snapshot?.fase === 'aguardando_inicio'
      ? 'Aguardando os capitães confirmarem o início da rodada.'
      : snapshot?.fase === 'aguardando_capitaes'
      ? 'É necessário 8 jogadores e 2 capitães para iniciar o processo de definição dos times.'
      : snapshot?.fase === 'finalizado'
      ? 'Escolhas concluídas.'
      : 'Acompanhe a definição dos times.'

  const orderedMapCards = useMemo(() => {
    const maps = snapshot?.mapDraft?.maps || []
    const orderIndex = new Map(MAP_CANONICAL_ORDER.map((name, index) => [name, index]))

    return [...maps].sort((a, b) => {
      const ai = orderIndex.get(String(a.mapa || '').toLowerCase())
      const bi = orderIndex.get(String(b.mapa || '').toLowerCase())
      if (ai != null && bi != null) return ai - bi
      if (ai != null) return -1
      if (bi != null) return 1
      return String(a.mapa || '').localeCompare(String(b.mapa || ''))
    })
  }, [snapshot?.mapDraft?.maps])

  const teamCaptainName = (team: Team) =>
    String(snapshot?.teams?.[team]?.captain?.nome || '')
      .trim()

  const teamDisplayName = (team: Team) => {
    const cap = teamCaptainName(team)
    return cap ? `Time ${cap}` : `Time ${team}`
  }

  const teamKeyFromValue = (value?: string | null): Team | null =>
    value === 'A' || value === 'B' ? value : null

  const teamDisplayFromKey = (value?: string | null) => {
    const key = teamKeyFromValue(value)
    return key ? teamDisplayName(key) : `Time ${value || '?'}`
  }
  const captainNameFromKey = (value?: string | null) => {
    const key = teamKeyFromValue(value)
    if (!key) return null
    const captain = snapshot?.teams?.[key]?.captain || null
    return playerNameWithLevel(captain, `Time ${key}`)
  }

  const aggregateForTeam = useCallback(
    (team: Team): TeamAggregateStats => {
      const captain = snapshot?.teams?.[team]?.captain || null
      const picks = snapshot?.teams?.[team]?.picks || []
      const players = [captain, ...picks].filter(Boolean) as MixPlayer[]
      const playersCount = players.length
      if (!playersCount) {
        return {
          playersCount: 0,
          avgAdr: 0,
          avgKda: 0,
          avgWinRate: 0,
        }
      }

      const sumAdr = players.reduce((acc, p) => acc + toNumber(p.adr), 0)
      const sumKda = players.reduce((acc, p) => acc + toNumber(p.kda_player), 0)
      const sumWr = players.reduce((acc, p) => {
        const matches = toNumber(p.qtd_partidas)
        const wins = toNumber(p.vitorias)
        if (matches <= 0) return acc
        return acc + (wins / matches) * 100
      }, 0)

      return {
        playersCount,
        avgAdr: sumAdr / playersCount,
        avgKda: sumKda / playersCount,
        avgWinRate: sumWr / playersCount,
      }
    },
    [snapshot?.teams]
  )

  const teamAggregate = useMemo(
    () => ({
      A: aggregateForTeam('A'),
      B: aggregateForTeam('B'),
    }),
    [aggregateForTeam]
  )

  const aggregateScale = useMemo(() => {
    const maxAdr = Math.max(70, teamAggregate.A.avgAdr, teamAggregate.B.avgAdr)
    const maxKda = Math.max(1.2, teamAggregate.A.avgKda, teamAggregate.B.avgKda)
    return { maxAdr, maxKda }
  }, [teamAggregate])

  const topMapsByTeam = useMemo(() => {
    const buildTopMaps = (team: Team): TeamTopMapStat[] => {
      const mapCards = snapshot?.mapDraft?.maps || []
      const teamPlayerCount =
        (snapshot?.teams?.[team]?.captain ? 1 : 0) + (snapshot?.teams?.[team]?.picks?.length || 0)
      const totalPlayers = Math.max(1, teamPlayerCount)

      return mapCards
        .map((mapCard) => {
          const rows = mapCard.stats?.[team] || []
          const validRows = rows.filter((r) => toNumber(r.partidas) > 0)
          const playersWithData = validRows.length
          const totalPartidas = validRows.reduce((acc, r) => acc + toNumber(r.partidas), 0)
          const totalVitorias = validRows.reduce((acc, r) => acc + toNumber(r.vitorias), 0)
          const combinedWinRate = totalPartidas > 0 ? (totalVitorias / totalPartidas) * 100 : 0
          const avgIndividualWinRate =
            playersWithData > 0
              ? validRows.reduce((acc, r) => acc + toNumber(r.winRate), 0) / playersWithData
              : 0

          return {
            mapa: mapCard.mapa,
            playersWithData,
            totalPlayers,
            totalPartidas,
            totalVitorias,
            combinedWinRate,
            avgIndividualWinRate,
          }
        })
        .filter((m) => m.playersWithData > 0)
        .sort((a, b) => {
          if (b.playersWithData !== a.playersWithData) return b.playersWithData - a.playersWithData
          if (b.totalPartidas !== a.totalPartidas) return b.totalPartidas - a.totalPartidas
          if (b.totalVitorias !== a.totalVitorias) return b.totalVitorias - a.totalVitorias
          if (b.avgIndividualWinRate !== a.avgIndividualWinRate) return b.avgIndividualWinRate - a.avgIndividualWinRate
          return b.combinedWinRate - a.combinedWinRate
        })
        .slice(0, 3)
        .sort((a, b) => {
          if (b.combinedWinRate !== a.combinedWinRate) return b.combinedWinRate - a.combinedWinRate
          if (b.avgIndividualWinRate !== a.avgIndividualWinRate) return b.avgIndividualWinRate - a.avgIndividualWinRate
          return b.totalPartidas - a.totalPartidas
        })
    }

    return {
      A: buildTopMaps('A'),
      B: buildTopMaps('B'),
    }
  }, [
    snapshot?.mapDraft?.maps,
    snapshot?.teams?.A?.captain,
    snapshot?.teams?.A?.picks,
    snapshot?.teams?.B?.captain,
    snapshot?.teams?.B?.picks,
  ])

  const mapProjectionCard = useMemo(() => {
    if (!mapProjectionKey) return null
    return snapshot?.mapDraft?.maps?.find((m) => m.mapa === mapProjectionKey) || null
  }, [mapProjectionKey, snapshot?.mapDraft?.maps])

  const closeMapProjection = useCallback(() => {
    setMapProjectionKey(null)
    setMapStatsOpen({})
  }, [])

  if (!isLogged) {
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          minHeight: '50vh',
          color: 'var(--ink-muted)',
          fontFamily: "'Rajdhani',sans-serif",
        }}
      >
        Faça login para usar o sistema de tirar time.
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <style>{`
        .tmx-grid {
          display: grid;
          grid-template-columns: minmax(280px, 0.95fr) minmax(620px, 1.7fr) minmax(280px, 0.95fr);
          gap: 14px;
          align-items: stretch;
        }
        .tmx-side-panel {
          min-height: 500px;
          backdrop-filter: blur(6px);
          box-shadow: inset 0 0 28px rgba(7,12,30,0.44);
        }
        .tmx-side-panel.is-red {
          background: linear-gradient(180deg, color-mix(in srgb, var(--utility-orange) 20%, transparent), rgba(9,14,35,0.86) 28%, rgba(9,14,35,0.985)) !important;
          border-color: color-mix(in srgb, var(--utility-orange) 40%, transparent) !important;
        }
        .tmx-side-panel.is-blue {
          background: linear-gradient(180deg, color-mix(in srgb, var(--ct-cyan) 20%, transparent), rgba(9,14,35,0.86) 28%, rgba(9,14,35,0.985)) !important;
          border-color: color-mix(in srgb, var(--ct-cyan) 40%, transparent) !important;
        }
        .tmx-center-panel {
          background: radial-gradient(circle at 50% 0%, rgba(255,255,255,0.08), transparent 32%), linear-gradient(180deg, rgba(255,255,255,0.06), rgba(9,14,35,0.94) 20%, rgba(9,14,35,0.995)) !important;
          border-color: rgba(139,92,246,0.26) !important;
          box-shadow: inset 0 0 34px rgba(7,12,30,0.48);
        }
        .tmx-chip {
          border-radius: 12px;
          padding: 7px 10px;
          display: flex;
          gap: 10px;
          align-items: center;
          overflow: hidden;
        }
        .tmx-stat-chip {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          padding: 2px 7px;
          border-radius: 999px;
          border: 1px solid var(--line-strong);
          background: rgba(0,0,0,0.24);
          line-height: 1;
        }
        .tmx-stat-chip b {
          color: #fff;
          font-size: 1.02em;
          letter-spacing: .5px;
        }
        .tmx-action-btn {
          min-height: 30px;
          padding: 0 11px !important;
          font-size: 12px !important;
          letter-spacing: .5px;
          border-radius: 9px !important;
        }
        .tmx-action-btn:hover:not(:disabled) {
          transform: translateY(-1px);
          filter: brightness(1.08);
        }
        .tmx-team-title {
          border-radius: 14px;
          padding: 12px 14px;
          border: 1px solid var(--line-strong);
          background: linear-gradient(135deg, rgba(255,255,255,0.08), rgba(255,255,255,0.02));
        }
        .tmx-team-title.is-red {
          border-color: color-mix(in srgb, var(--utility-orange) 52%, transparent);
          box-shadow: inset 0 0 22px color-mix(in srgb, var(--utility-orange) 10%, transparent), 0 0 12px color-mix(in srgb, var(--utility-orange) 16%, transparent);
        }
        .tmx-team-title.is-blue {
          border-color: color-mix(in srgb, var(--ct-cyan) 52%, transparent);
          box-shadow: inset 0 0 22px color-mix(in srgb, var(--ct-cyan) 10%, transparent), 0 0 12px color-mix(in srgb, var(--ct-cyan) 16%, transparent);
        }
        .tmx-team-title-kicker {
          font-family: 'Rajdhani', sans-serif;
          font-size: 10px;
          letter-spacing: 1.8px;
          color: var(--ink-muted);
          margin-bottom: 3px;
          font-weight: 700;
        }
        .tmx-team-title-main {
          font-family: 'Orbitron', monospace;
          font-size: 23px;
          letter-spacing: .9px;
          line-height: 1.1;
          font-weight: 800;
          color: #fff;
          margin-bottom: 4px;
          text-transform: none;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .tmx-team-title-sub {
          font-family: 'Rajdhani', sans-serif;
          font-size: 11px;
          letter-spacing: .7px;
          color: var(--ink-muted);
          font-weight: 700;
        }
        .tmx-team-title.is-red .tmx-team-title-main {
          text-shadow: 0 0 18px color-mix(in srgb, var(--utility-orange) 35%, transparent);
        }
        .tmx-team-title.is-blue .tmx-team-title-main {
          text-shadow: 0 0 18px color-mix(in srgb, var(--ct-cyan) 35%, transparent);
        }
        .tmx-team-column {
          min-height: 100%;
          display: flex;
          flex-direction: column;
        }
        .tmx-agg-card {
          margin-top: 12px;
          border-radius: 13px;
          border: 1px solid var(--line-strong);
          background: linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.02));
          padding: 11px 12px 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          min-height: 180px;
        }
        .tmx-topmaps-card {
          margin-top: 10px;
          border-radius: 13px;
          border: 1px solid var(--line-strong);
          background: linear-gradient(180deg, rgba(255,255,255,0.08), rgba(255,255,255,0.02));
          padding: 11px 12px 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
          flex: 1;
          min-height: 132px;
        }
        .tmx-topmaps-sub {
          color: rgba(255,255,255,0.88);
          font-family: 'Rajdhani', sans-serif;
          font-size: 13px;
          line-height: 1.28;
          font-weight: 700;
        }
        .tmx-topmaps-empty {
          color: rgba(255,255,255,0.82);
          font-family: 'Rajdhani', sans-serif;
          font-size: 13px;
          line-height: 1.3;
          font-weight: 700;
        }
        .tmx-topmap-row {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }
        .tmx-topmap-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          color: #fff;
          font-family: 'Rajdhani', sans-serif;
          font-size: 13.5px;
          font-weight: 800;
          letter-spacing: .35px;
        }
        .tmx-topmap-head b {
          font-family: 'Orbitron', monospace;
          font-size: 13px;
          letter-spacing: .4px;
          color: #fff;
        }
        .tmx-topmap-rank {
          color: rgba(255,255,255,0.84);
          font-size: 12px;
          font-weight: 900;
          margin-right: 3px;
        }
        .tmx-agg-fill.is-topmap {
          background: var(--ct-cyan);
        }
        .tmx-topmap-meta {
          color: rgba(255,255,255,0.82);
          font-family: 'Rajdhani', sans-serif;
          font-size: 12px;
          line-height: 1.28;
          font-weight: 700;
        }
        .tmx-agg-sub {
          color: var(--ink-muted);
          font-family: 'Rajdhani', sans-serif;
          font-size: 13px;
          line-height: 1.28;
          font-weight: 600;
        }
        .tmx-agg-divider {
          border-top: 1px solid var(--line-strong);
          margin: 2px 0 1px;
        }
        .tmx-agg-row {
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .tmx-agg-row-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          color: #fff;
          font-family: 'Rajdhani', sans-serif;
          font-size: 13px;
          font-weight: 700;
        }
        .tmx-agg-row-head b {
          font-family: 'Orbitron', monospace;
          font-size: 13px;
          letter-spacing: .5px;
        }
        .tmx-agg-bar {
          height: 5px;
          border-radius: 999px;
          background: rgba(255,255,255,0.16);
          overflow: hidden;
        }
        .tmx-agg-fill {
          height: 100%;
          border-radius: inherit;
          transition: width .25s ease;
        }
        .tmx-agg-fill.is-adr {
          background: #8b7dff;
        }
        .tmx-agg-fill.is-kda {
          background: #34d399;
        }
        .tmx-agg-fill.is-wr {
          background: #f59e0b;
        }
        .tmx-agg-foot {
          margin-top: auto;
          color: var(--ink-muted);
          font-family: 'Rajdhani', sans-serif;
          font-size: 12px;
          letter-spacing: .4px;
          font-weight: 700;
        }
        .tmx-avatar {
          flex-shrink: 0;
          border-radius: 50%;
          object-fit: cover;
          border: 2px solid rgba(255,255,255,0.2);
          background: rgba(255,255,255,0.08);
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: 'Orbitron', monospace;
          color: #fff;
          font-size: 12px;
          font-weight: 700;
        }
        .tmx-avatar-empty {
          width: 34px;
          height: 34px;
          border: 2px dashed rgba(255,255,255,0.18);
          background: transparent;
        }
        .tmx-pool {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        .tmx-slot-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 10px;
        }
        .tmx-slot-card {
          border-radius: 12px;
          border: 1px solid var(--line-strong);
          background: linear-gradient(145deg, rgba(255,255,255,0.04), rgba(255,255,255,0.01));
          padding: 8px;
          min-height: 120px;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }
        .tmx-slot-empty {
          border: 1px dashed rgba(255,255,255,0.2);
          background: rgba(255,255,255,0.015);
        }
        .tmx-slot-head {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 6px;
        }
        .tmx-slot-index {
          color: rgba(255,255,255,0.8);
          font-family: 'Orbitron', monospace;
          font-size: 11px;
          letter-spacing: .8px;
          font-weight: 700;
        }
        .tmx-slot-status {
          color: var(--ink-muted);
          font-family: 'Rajdhani', sans-serif;
          font-size: 11px;
          letter-spacing: .6px;
          font-weight: 700;
        }
        .tmx-slot-meta {
          margin-top: auto;
          color: var(--ink-muted);
          font-family: 'Rajdhani', sans-serif;
          font-size: 12px;
          font-weight: 700;
          line-height: 1.25;
        }
        .tmx-slot-join-btn {
          margin-top: auto;
          border: 1px solid color-mix(in srgb, var(--ct-cyan) 45%, transparent);
          background: color-mix(in srgb, var(--ct-cyan) 12%, transparent);
          color: #8be9ff;
          border-radius: 8px;
          height: 30px;
          font-family: 'Rajdhani', sans-serif;
          font-size: 12px;
          letter-spacing: .4px;
          font-weight: 800;
          cursor: pointer;
          transition: all .2s ease;
        }
        .tmx-slot-join-btn:hover:not(:disabled) {
          border-color: color-mix(in srgb, var(--ct-cyan) 80%, transparent);
          background: color-mix(in srgb, var(--ct-cyan) 20%, transparent);
          color: #d8fbff;
        }
        .tmx-slot-join-btn:disabled {
          opacity: .45;
          cursor: not-allowed;
        }
        .tmx-pool-card {
          border-radius: 12px;
          border: 1px solid var(--line);
          background: linear-gradient(145deg, rgba(255,255,255,0.04), rgba(255,255,255,0.01));
          padding: 10px 10px;
          color: #fff;
          transition: transform .2s ease, border-color .2s ease, filter .2s ease, opacity .2s ease;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          gap: 6px;
          text-align: center;
          min-height: 140px;
        }
        .tmx-pool-card:hover {
          transform: translateY(-2px);
          border-color: color-mix(in srgb, var(--brand) 48%, transparent);
        }
        .tmx-pool-card.is-locked {
          cursor: not-allowed;
          opacity: .55;
          filter: grayscale(.4);
          transform: none;
        }
        .tmx-pool-card.is-picked {
          animation: pickSoul .72s cubic-bezier(.2,.8,.2,1) forwards;
        }
        @keyframes pickSoul {
          0% { opacity: 1; transform: translateY(0) scale(1); filter: saturate(1) grayscale(0); }
          40% { opacity: 1; transform: translateY(-8px) scale(1.03); filter: saturate(1.15) grayscale(0); }
          100% { opacity: 0; transform: translateY(-22px) scale(.88); filter: saturate(0) grayscale(1); }
        }
        .tmx-dice-row {
          display: flex;
          gap: 12px;
          align-items: center;
        }
        .tmx-die-value {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 20px;
          color: var(--ink-muted);
          font-size: 12px;
          font-family: 'Orbitron', monospace;
          font-weight: 700;
          letter-spacing: .2px;
        }
        .tmx-die-stage {
          width: 58px;
          height: 58px;
          perspective: 760px;
          position: relative;
        }
        .tmx-die-cube {
          width: 58px;
          height: 58px;
          position: relative;
          transform-style: preserve-3d;
          transition: transform 1s;
        }
        .tmx-die-cube.is-empty {
          opacity: .36;
          filter: saturate(.4);
        }
        .tmx-die-cube.is-rolling {
          filter: drop-shadow(0 0 8px rgba(255,255,255,0.28));
        }
        .tmx-die-cube.is-rolling .tmx-die-face {
          animation: tmxDiceFaceFlicker .12s linear infinite;
        }
        @keyframes tmxDiceFaceFlicker {
          0% { filter: brightness(.95); }
          50% { filter: brightness(1.06); }
          100% { filter: brightness(.92); }
        }
        .tmx-die-face {
          position: absolute;
          background: linear-gradient(145deg, rgba(255,255,255,.98), rgba(233,242,255,.94));
          border-radius: 8px;
          width: 58px;
          height: 58px;
          border: 1px solid rgba(255,255,255,.7);
          box-shadow: inset -6px 5px 12px rgba(10,17,40,.24), inset 3px -3px 6px rgba(255,255,255,.65);
          backface-visibility: hidden;
        }
        .tmx-die-face.one { transform: translateZ(29px); }
        .tmx-die-face.two { transform: rotateX(90deg) translateZ(29px); }
        .tmx-die-face.three { transform: rotateY(90deg) translateZ(29px); }
        .tmx-die-face.four { transform: rotateY(-90deg) translateZ(29px); }
        .tmx-die-face.five { transform: rotateX(-90deg) translateZ(29px); }
        .tmx-die-face.six { transform: rotateY(180deg) translateZ(29px); }

        .tmx-die-cube.show-1 { transform: rotateX(0deg) rotateY(0deg); }
        .tmx-die-cube.show-2 { transform: rotateX(-90deg) rotateY(0deg); }
        .tmx-die-cube.show-3 { transform: rotateX(0deg) rotateY(-90deg); }
        .tmx-die-cube.show-4 { transform: rotateX(0deg) rotateY(90deg); }
        .tmx-die-cube.show-5 { transform: rotateX(90deg) rotateY(0deg); }
        .tmx-die-cube.show-6 { transform: rotateX(180deg) rotateY(0deg); }

        .tmx-die-dot {
          position: absolute;
          width: 11px;
          height: 11px;
          margin: -5px 3px 3px -5px;
          border-radius: 50%;
          background: var(--tmx-die-accent, #f25f5c);
          box-shadow: inset 2px 2px 3px rgba(0,0,0,.35);
        }
        .two-1, .three-1, .four-1, .five-1, .six-1 { top: 20%; left: 20%; }
        .four-3, .five-3, .six-4 { top: 20%; left: 80%; }
        .one-1, .three-2, .five-5 { top: 50%; left: 50%; }
        .four-2, .five-2, .six-3 { top: 80%; left: 20%; }
        .two-2, .three-3, .four-4, .five-4, .six-6 { top: 80%; left: 80%; }
        .six-2 { top: 50%; left: 20%; }
        .six-5 { top: 50%; left: 80%; }

        .tmx-box-spaced {
          padding: 12px 14px !important;
        }
        .tmx-dice-area-shell {
          box-shadow: none !important;
        }
        .tmx-dice-captains-grid {
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px !important;
        }
        .tmx-dice-captain-card {
          min-height: 142px;
          display: flex;
          flex-direction: column;
          justify-content: flex-start;
          gap: 8px;
        }
        .tmx-dice-captain-card .tmx-die-stage {
          width: 64px;
          height: 64px;
        }
        .tmx-dice-captain-card .tmx-die-cube {
          width: 64px;
          height: 64px;
        }
        .tmx-dice-captain-card .tmx-die-face {
          width: 64px;
          height: 64px;
        }
        .tmx-dice-captain-card .tmx-die-face.one { transform: translateZ(32px); }
        .tmx-dice-captain-card .tmx-die-face.two { transform: rotateX(90deg) translateZ(32px); }
        .tmx-dice-captain-card .tmx-die-face.three { transform: rotateY(90deg) translateZ(32px); }
        .tmx-dice-captain-card .tmx-die-face.four { transform: rotateY(-90deg) translateZ(32px); }
        .tmx-dice-captain-card .tmx-die-face.five { transform: rotateX(-90deg) translateZ(32px); }
        .tmx-dice-captain-card .tmx-die-face.six { transform: rotateY(180deg) translateZ(32px); }
        .tmx-dice-captain-card .tmx-die-dot {
          width: 12px;
          height: 12px;
          margin: -6px 3px 3px -6px;
        }
        .tmx-dice-captain-card .tmx-die-value {
          color: rgba(255,255,255,0.9);
          font-size: 14px;
          min-width: 24px;
        }
        .tmx-dice-captain-card .tmx-dice-row {
          gap: 12px;
        }
        .tmx-caption {
          color: var(--ink-muted);
          font-size: 12px;
          font-family: 'Rajdhani', sans-serif;
          letter-spacing: .7px;
          line-height: 1.35;
        }
        .tmx-map-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
          align-items: stretch;
        }
        .tmx-map-card {
          border-radius: 13px;
          border: 1px solid var(--line-strong);
          background: linear-gradient(170deg, rgba(255,255,255,.06), rgba(255,255,255,.02));
          padding: 10px 10px 13px;
          display: flex;
          flex-direction: column;
          gap: 9px;
          transition: transform .2s ease, border-color .2s ease, filter .2s ease;
          cursor: pointer;
          min-height: 206px;
        }
        .tmx-map-card:hover {
          transform: none;
          border-color: color-mix(in srgb, var(--brand) 45%, transparent);
        }
        .tmx-map-card.is-disabled {
          cursor: default;
        }
        .tmx-map-card.is-banned {
          filter: grayscale(1) saturate(.35);
          opacity: .68;
        }
        .tmx-map-card.is-selected {
          border-color: color-mix(in srgb, var(--brand) 86%, transparent);
          box-shadow: 0 0 0 1px color-mix(in srgb, var(--brand) 48%, transparent), 0 0 22px color-mix(in srgb, var(--brand) 32%, transparent);
          background: linear-gradient(170deg, color-mix(in srgb, var(--brand) 16%, transparent), rgba(129,140,248,.08));
        }
        .tmx-map-topline {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 8px;
          min-height: 26px;
        }
        .tmx-map-stats-btn {
          border: 1px solid var(--line-strong);
          background: rgba(255,255,255,.05);
          color: #fff;
          border-radius: 7px;
          padding: 4px 10px;
          font-size: 11px;
          font-family: 'Rajdhani', sans-serif;
          letter-spacing: 0.8px;
          font-weight: 800;
          cursor: pointer;
          line-height: 1;
        }
        .tmx-map-stats-btn:hover {
          filter: brightness(1.08);
        }
        .tmx-map-media {
          position: relative;
          border-radius: 10px;
          border: 1px solid var(--line-strong);
          overflow: hidden;
          height: 150px;
          background: linear-gradient(180deg, rgba(7,11,24,.7), rgba(7,11,24,.96));
        }
        .tmx-map-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: opacity .45s ease, filter .45s ease, transform .45s ease;
          display: block;
        }
        .tmx-map-media.is-stats .tmx-map-img {
          opacity: .17;
          filter: grayscale(.5) blur(1.6px);
          transform: scale(1.03);
        }
        .tmx-map-door {
          position: absolute;
          top: 0;
          width: 50%;
          height: 100%;
          transition: transform .52s cubic-bezier(.2,.7,.2,1), opacity .52s ease;
          opacity: 0;
          pointer-events: none;
        }
        .tmx-map-door.left {
          left: 0;
          background: linear-gradient(90deg, color-mix(in srgb, var(--utility-orange) 80%, transparent), color-mix(in srgb, var(--utility-orange) 32%, transparent));
          transform: translateX(-102%);
        }
        .tmx-map-door.right {
          right: 0;
          background: linear-gradient(270deg, color-mix(in srgb, var(--ct-cyan) 80%, transparent), color-mix(in srgb, var(--ct-cyan) 32%, transparent));
          transform: translateX(102%);
        }
        .tmx-map-media.is-stats .tmx-map-door {
          opacity: .88;
          transform: translateX(0);
        }
        .tmx-map-stats-panel {
          position: absolute;
          inset: 0;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          padding: 10px;
          opacity: 0;
          transition: opacity .32s ease .2s;
          pointer-events: none;
        }
        .tmx-map-media.is-stats .tmx-map-stats-panel {
          opacity: 1;
        }
        .tmx-map-stat-col {
          overflow-y: auto;
          overflow-x: hidden;
          display: flex;
          flex-direction: column;
          gap: 6px;
          justify-content: center;
        }
        .tmx-map-stat-row {
          font-family: 'Rajdhani', sans-serif;
          font-size: 11.5px;
          line-height: 1.2;
          color: rgba(255,255,255,.95);
          white-space: normal;
          overflow-wrap: anywhere;
        }
        .tmx-map-stat-row.left b {
          color: var(--utility-orange);
        }
        .tmx-map-stat-row.right {
          text-align: right;
        }
        .tmx-map-stat-row.right b {
          color: var(--ct-cyan);
        }
        .tmx-proj-overlay {
          position: fixed;
          inset: 0;
          z-index: 85;
          background: rgba(2,6,18,0.72);
          backdrop-filter: blur(7px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }
        .tmx-proj-modal {
          position: relative;
          width: min(980px, 100%);
          max-height: min(88vh, 760px);
          border-radius: 16px;
          border: 1px solid var(--line-strong);
          background: linear-gradient(180deg, rgba(9,15,36,0.96), rgba(8,12,28,0.98));
          box-shadow: 0 24px 80px rgba(0,0,0,.45), inset 0 0 24px rgba(255,255,255,.04);
          overflow: hidden;
          isolation: isolate;
        }
        .tmx-proj-door {
          position: absolute;
          top: 0;
          width: 50%;
          height: 100%;
          pointer-events: none;
          z-index: 3;
          opacity: .88;
          animation-duration: .62s;
          animation-timing-function: cubic-bezier(.2,.7,.2,1);
          animation-fill-mode: forwards;
        }
        .tmx-proj-door.left {
          left: 0;
          background: linear-gradient(90deg, color-mix(in srgb, var(--utility-orange) 82%, transparent), color-mix(in srgb, var(--utility-orange) 34%, transparent));
          animation-name: tmxProjDoorLeft;
        }
        .tmx-proj-door.right {
          right: 0;
          background: linear-gradient(270deg, color-mix(in srgb, var(--ct-cyan) 82%, transparent), color-mix(in srgb, var(--ct-cyan) 34%, transparent));
          animation-name: tmxProjDoorRight;
        }
        @keyframes tmxProjDoorLeft {
          from { transform: translateX(0); opacity: .9; }
          to { transform: translateX(-104%); opacity: 0; }
        }
        @keyframes tmxProjDoorRight {
          from { transform: translateX(0); opacity: .9; }
          to { transform: translateX(104%); opacity: 0; }
        }
        .tmx-proj-head {
          position: relative;
          z-index: 2;
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 12px;
          padding: 14px 16px 12px;
          border-bottom: 1px solid var(--line-strong);
          background: rgba(255,255,255,0.03);
        }
        .tmx-proj-kicker {
          color: var(--ink-muted);
          font-family: 'Rajdhani', sans-serif;
          font-size: 11px;
          letter-spacing: 1.6px;
          font-weight: 800;
          margin-bottom: 2px;
        }
        .tmx-proj-title {
          color: #fff;
          font-family: 'Orbitron', monospace;
          font-size: 24px;
          font-weight: 900;
          letter-spacing: .8px;
          line-height: 1.1;
          text-transform: lowercase;
        }
        .tmx-proj-close {
          border: 1px solid var(--line-strong);
          background: rgba(255,255,255,.08);
          color: #fff;
          border-radius: 10px;
          padding: 7px 12px;
          font-family: 'Rajdhani', sans-serif;
          font-size: 13px;
          font-weight: 800;
          letter-spacing: .6px;
          cursor: pointer;
        }
        .tmx-proj-close:hover {
          filter: brightness(1.08);
        }
        .tmx-proj-grid {
          position: relative;
          z-index: 1;
          padding: 14px 16px 16px;
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 12px;
          opacity: 0;
          transform: translateY(8px) scale(.985);
          animation: tmxProjContent .36s ease .18s forwards;
          overflow: auto;
          max-height: calc(min(88vh, 760px) - 86px);
        }
        @keyframes tmxProjContent {
          from { opacity: 0; transform: translateY(8px) scale(.985); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .tmx-proj-team {
          border-radius: 12px;
          border: 1px solid var(--line-strong);
          background: rgba(255,255,255,.03);
          padding: 10px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }
        .tmx-proj-team.is-red {
          border-color: color-mix(in srgb, var(--utility-orange) 44%, transparent);
          background: linear-gradient(180deg, color-mix(in srgb, var(--utility-orange) 12%, transparent), rgba(9,14,35,.55));
        }
        .tmx-proj-team.is-blue {
          border-color: color-mix(in srgb, var(--ct-cyan) 44%, transparent);
          background: linear-gradient(180deg, color-mix(in srgb, var(--ct-cyan) 12%, transparent), rgba(9,14,35,.55));
        }
        .tmx-proj-team-title {
          color: #fff;
          font-family: 'Orbitron', monospace;
          font-size: 16px;
          font-weight: 800;
          letter-spacing: .6px;
          margin-bottom: 2px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .tmx-proj-player {
          border-radius: 10px;
          border: 1px solid var(--line-strong);
          background: rgba(255,255,255,.05);
          padding: 8px 10px;
          display: flex;
          flex-direction: column;
          gap: 4px;
        }
        .tmx-proj-player.is-empty {
          opacity: .7;
          border-style: dashed;
        }
        .tmx-proj-player-name {
          color: #fff;
          font-family: 'Rajdhani', sans-serif;
          font-size: 13px;
          font-weight: 800;
          line-height: 1.2;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .tmx-proj-player-stats {
          color: rgba(255,255,255,.9);
          font-family: 'Rajdhani', sans-serif;
          font-size: 12px;
          font-weight: 700;
          line-height: 1.25;
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
        }
        .tmx-proj-player-stats b {
          color: #fff;
          font-family: 'Orbitron', monospace;
          font-size: 12px;
        }
        .tmx-map-ban-x {
          position: absolute;
          inset: 0;
          display: grid;
          place-items: center;
          color: rgba(255,92,92,.95);
          font-size: 62px;
          font-family: 'Orbitron', monospace;
          font-weight: 900;
          text-shadow: 0 0 16px rgba(255,72,72,.45);
          pointer-events: none;
        }
        .tmx-map-meta {
          display: flex;
          justify-content: center;
          align-items: center;
          gap: 0;
          text-align: center;
        }
        .tmx-map-name {
          color: #fff;
          font-family: 'Orbitron', monospace;
          font-weight: 800;
          font-size: 16px;
          letter-spacing: .7px;
          line-height: 1.15;
          text-transform: lowercase;
        }
        .tmx-map-tag {
          color: var(--ink-muted);
          font-family: 'Rajdhani', sans-serif;
          font-size: 12px;
          font-weight: 700;
        }
        .tmx-map-dice-card .tmx-die-stage {
          width: 74px;
          height: 74px;
        }
        .tmx-map-dice-card .tmx-die-cube {
          width: 74px;
          height: 74px;
        }
        .tmx-map-dice-card .tmx-die-face {
          width: 74px;
          height: 74px;
          border-radius: 10px;
        }
        .tmx-map-dice-card .tmx-die-face.one { transform: translateZ(37px); }
        .tmx-map-dice-card .tmx-die-face.two { transform: rotateX(90deg) translateZ(37px); }
        .tmx-map-dice-card .tmx-die-face.three { transform: rotateY(90deg) translateZ(37px); }
        .tmx-map-dice-card .tmx-die-face.four { transform: rotateY(-90deg) translateZ(37px); }
        .tmx-map-dice-card .tmx-die-face.five { transform: rotateX(-90deg) translateZ(37px); }
        .tmx-map-dice-card .tmx-die-face.six { transform: rotateY(180deg) translateZ(37px); }
        .tmx-map-dice-card .tmx-die-dot {
          width: 13px;
          height: 13px;
          margin: -6px 3px 3px -6px;
        }
        .tmx-map-dice-card .tmx-die-value {
          font-size: 15px;
          min-width: 22px;
        }
        .tmx-map-dice-card .tmx-dice-row {
          gap: 14px;
        }
        @media (max-width: 1520px) {
          .tmx-map-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (max-width: 1280px) {
          .tmx-map-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 1200px) {
          .tmx-grid {
            grid-template-columns: 1fr;
          }
          .tmx-side-panel {
            min-height: 0;
          }
          .tmx-map-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .tmx-pool {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .tmx-slot-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (max-width: 980px) {
          .tmx-dice-captains-grid {
            grid-template-columns: 1fr;
          }
          .tmx-pool {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .tmx-slot-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .tmx-proj-grid {
            grid-template-columns: 1fr;
          }
        }
        @media (max-width: 760px) {
          .tmx-map-grid {
            grid-template-columns: 1fr;
          }
          .tmx-map-name {
            font-size: 20px;
          }
          .tmx-pool-card {
            min-height: 132px;
          }
          .tmx-proj-overlay {
            padding: 10px;
          }
          .tmx-proj-head {
            padding: 12px 12px 10px;
          }
          .tmx-proj-title {
            font-size: 19px;
          }
          .tmx-proj-grid {
            padding: 10px 12px 12px;
          }
        }
        @media (max-width: 520px) {
          .tmx-pool {
            grid-template-columns: 1fr;
          }
          .tmx-slot-grid {
            grid-template-columns: 1fr;
          }
        }

        /* ── T3 · Pick Mix ───────────────────────────────────────── */
        .tmx-strip { position: relative; z-index: 30; isolation: isolate; min-height: 64px; padding: 12px 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; border-radius: var(--radius-lg); }
        .tmx-more-menu { position: absolute; right: 0; top: calc(100% + 6px); z-index: 40; min-width: 210px; padding: 6px; background: var(--bg-raised); border: 1px solid var(--line-strong); border-radius: var(--radius-md); box-shadow: var(--elev-1); animation: fadeIn var(--dur-base) var(--ease-snap) both; }
        .tmx-more-menu button { display: block; width: 100%; text-align: left; padding: 9px 12px; border: 0; background: transparent; border-radius: var(--radius-sm); font: 700 14px var(--font-ui); cursor: pointer; }
        .tmx-more-menu button:hover:not(:disabled) { background: var(--bg-panel); }
        .tmx-more-menu button:disabled { opacity: .5; cursor: not-allowed; }

        .tmx-stepbar { display: flex; align-items: center; justify-content: space-between; gap: 14px 20px; flex-wrap: wrap; padding: 12px 16px; border-radius: var(--radius-lg); }
        .tmx-steps { display: flex; align-items: center; gap: 0; list-style: none; margin: 0; padding: 0; flex-wrap: wrap; }
        .tmx-step { display: flex; align-items: center; gap: 8px; color: var(--ink-faint); font: 700 13px var(--font-ui); letter-spacing: .06em; text-transform: uppercase; }
        .tmx-step + .tmx-step::before { content: ''; width: 26px; height: 2px; margin: 0 10px; background: var(--line-strong); border-radius: 2px; }
        .tmx-step.is-done + .tmx-step::before, .tmx-step.is-current::before { background: var(--brand); }
        .tmx-step-dot { width: 24px; height: 24px; border-radius: 50%; display: grid; place-items: center; border: 1px solid var(--line-strong); font: 800 11px var(--font-display); color: var(--ink-faint); transition: all var(--dur-base) var(--ease-snap); }
        .tmx-step.is-done { color: var(--ink-muted); }
        .tmx-step.is-done .tmx-step-dot { background: color-mix(in srgb, var(--brand) 18%, transparent); border-color: var(--brand); color: var(--brand); }
        .tmx-step.is-current { color: var(--ink); }
        .tmx-step.is-current .tmx-step-dot { background: linear-gradient(135deg, var(--brand-deep), var(--brand)); border-color: transparent; color: var(--bg-void); box-shadow: var(--glow-brand); }
        .tmx-step-info { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; color: var(--ink-muted); font: 600 14px var(--font-ui); }
        .tmx-step-action { display: inline-flex; align-items: center; gap: 10px; color: var(--ink); }
        .tmx-timer-ring { position: relative; width: 42px; height: 42px; display: inline-grid; place-items: center; }
        .tmx-timer-ring svg { position: absolute; inset: 0; }
        .tmx-timer-ring b { position: relative; font: 800 13px var(--font-display); }

        .tmx-side-tag { margin-left: auto; padding: 2px 8px; border: 1px solid; border-radius: var(--radius-xs); font: 800 11px var(--font-display); letter-spacing: .1em; }
        .tmx-team-title { display: flex; align-items: center; gap: 8px; }
        .tmx-side-panel { transition: box-shadow var(--dur-base) var(--ease-snap), border-color var(--dur-base) var(--ease-snap); }
        .tmx-side-panel.is-red.is-turn { box-shadow: 0 0 26px color-mix(in srgb, var(--utility-orange) 35%, transparent); border-color: var(--utility-orange) !important; }
        .tmx-side-panel.is-blue.is-turn { box-shadow: 0 0 26px color-mix(in srgb, var(--ct-cyan) 35%, transparent); border-color: var(--ct-cyan) !important; }

        .tmx-lobby-cta { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 16px; border: 1px dashed var(--line-strong); border-radius: var(--radius-md); color: var(--ink-muted); font: 600 14px var(--font-ui); }
        .tmx-leave-btn { padding: 6px 12px; border-radius: var(--radius-sm); border: 1px solid color-mix(in srgb, var(--negative) 45%, transparent); background: color-mix(in srgb, var(--negative) 10%, transparent); color: var(--negative); font: 700 12px var(--font-ui); letter-spacing: .08em; text-transform: uppercase; cursor: pointer; transition: background var(--dur-fast), transform var(--dur-fast); }
        .tmx-leave-btn:hover:not(:disabled) { background: color-mix(in srgb, var(--negative) 20%, transparent); transform: translateY(-1px); }
        .tmx-leave-btn:disabled { opacity: .5; cursor: not-allowed; }
        .tmx-lobby-cell { position: relative; display: flex; }
        .tmx-lobby-cell > .tmx-lobby-card { flex: 1; }
        .tmx-lobby-cell > .tmx-leave-btn { position: absolute; top: 8px; right: 8px; z-index: 2; padding: 3px 8px; font-size: 11px; }
        .tmx-lobby-cell.is-me > .tmx-lobby-card { border-color: var(--brand); box-shadow: 0 0 14px color-mix(in srgb, var(--brand) 22%, transparent); }
        .tmx-lobby-you { font: 800 11px var(--font-ui); letter-spacing: .12em; text-transform: uppercase; color: var(--brand); }
        .tmx-lobby-empty { padding: 28px 12px; text-align: center; color: var(--ink-faint); font: 600 14px var(--font-ui); border: 1px dashed var(--line); border-radius: var(--radius-md); }
        .tmx-lobby-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; }
        .tmx-lobby-card { position: relative; display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 14px 10px 12px; background: var(--bg-raised); border: 1px solid var(--line); border-radius: var(--radius-md); color: var(--ink); cursor: default; transition: transform var(--dur-fast) ease-out, border-color var(--dur-fast), box-shadow var(--dur-fast); }
        .tmx-lobby-card:disabled { opacity: 1; }
        .tmx-lobby-card.is-pickable { cursor: pointer; }
        .tmx-lobby-card.is-pickable:hover { transform: translateY(-2px); border-color: var(--pick-color); box-shadow: 0 0 18px color-mix(in srgb, var(--pick-color) 30%, transparent); }
        .tmx-lobby-card.is-picked { animation: tmxPickOut var(--dur-slow) var(--ease-snap) forwards; }
        .tmx-lobby-name { max-width: 100%; font: 800 15px var(--font-ui); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .tmx-lobby-level { padding: 1px 6px; border: 1px solid; border-radius: var(--radius-xs); font: 800 11px var(--font-display); }
        .tmx-lobby-stats { display: flex; gap: 10px; font: 600 12px var(--font-ui); color: var(--ink-muted); }
        .tmx-lobby-stats b { font-family: var(--font-mono); color: var(--ink); }
        .tmx-lobby-pick { margin-top: 2px; font: 800 11px var(--font-ui); letter-spacing: .1em; text-transform: uppercase; color: var(--pick-color); }
        @keyframes tmxPickOut { to { opacity: 0; transform: scale(.85) translateY(-8px); } }

        .tmx-pick-arrive { animation: tmxArrive var(--dur-slow) var(--ease-snap) both; border-radius: var(--radius-md); }
        .tmx-pick-arrive.is-A { --from: 60px; --flash: var(--utility-orange); }
        .tmx-pick-arrive.is-B { --from: -60px; --flash: var(--ct-cyan); }
        @keyframes tmxArrive {
          0% { opacity: 0; transform: translateX(var(--from)) scale(.92); }
          60% { opacity: 1; transform: none; box-shadow: 0 0 0 2px var(--flash), 0 0 22px var(--flash); }
          100% { box-shadow: none; }
        }

        .tmx-balance { padding: 12px 14px; border: 1px solid var(--line); border-radius: var(--radius-md); background: var(--bg-panel); }
        .tmx-balance-head, .tmx-balance-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
        .tmx-balance-foot { margin-top: 6px; font: 700 12px var(--font-mono); }
        .tmx-balance-track { position: relative; display: flex; gap: 2px; height: 6px; margin-top: 8px; border-radius: var(--radius-full); overflow: hidden; }
        .tmx-balance-track span { transition: width var(--dur-slow) var(--ease-snap); }
        .tmx-balance-track i { position: absolute; top: -2px; bottom: -2px; width: 2px; background: var(--ink); transform: translateX(-1px); opacity: .6; }

        .tmx-vs-overlay { position: fixed; inset: 0; z-index: 120; display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 24px; padding: 24px; background: color-mix(in srgb, var(--bg-void) 88%, transparent); backdrop-filter: blur(8px); cursor: pointer; animation: fadeIn var(--dur-base) ease-out both; }
        .tmx-vs-side { display: flex; flex-direction: column; align-items: center; gap: 10px; animation: tmxVsIn 700ms var(--ease-snap) both; }
        .tmx-vs-side.is-A { --vs-from: -80px; }
        .tmx-vs-side.is-B { --vs-from: 80px; }
        .tmx-vs-avatar { width: 132px; height: 132px; border-radius: 50%; object-fit: cover; border: 3px solid var(--team); box-shadow: 0 0 40px color-mix(in srgb, var(--team) 45%, transparent); display: grid; place-items: center; font: 900 36px var(--font-display); background: var(--bg-raised); color: var(--team); }
        .tmx-vs-tag { font: 900 13px var(--font-display); letter-spacing: .2em; color: var(--team); }
        .tmx-vs-name { font: 900 clamp(18px, 2.6vw, 28px) var(--font-display); text-transform: uppercase; text-align: center; color: var(--ink); }
        .tmx-vs-mark { font: 900 clamp(48px, 8vw, 96px) var(--font-display); color: var(--brand); text-shadow: var(--glow-brand); animation: maStamp var(--dur-slow) var(--ease-snap) 200ms both; }
        .tmx-vs-hint { grid-column: 1 / -1; text-align: center; color: var(--ink-faint); font: 600 13px var(--font-ui); }
        @keyframes tmxVsIn { from { opacity: 0; transform: translateX(var(--vs-from)); } to { opacity: 1; transform: none; } }
        @media (prefers-reduced-motion: reduce) {
          .tmx-pick-arrive, .tmx-lobby-card.is-picked, .tmx-vs-side, .tmx-vs-mark { animation: fadeIn var(--dur-base) both !important; }
        }
      `}</style>

      {/* Faixa compacta: título + ações (o espaço vai para o draft) */}
      <div className='tmx-strip ma-panel'>
        <div aria-hidden style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 'inherit', zIndex: -1 }}>
          <div className='ma-hero__grid' />
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 14, minWidth: 0, flexWrap: 'wrap' }}>
          <h1 className='ma-title' style={{ fontSize: 22, margin: 0 }}>
            PICK <span className='kw'>MIX</span>
          </h1>
          <span className='ma-eyebrow ma-eyebrow--plain' style={{ whiteSpace: 'nowrap' }}>5×5 · só jogadores online</span>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {isAdmin && (
            <button
              type='button'
              className='ma-btn ma-btn--sm'
              disabled={!canCreateSession || loading || !!busy}
              onClick={() => runAction('new-session', () => api.mixSessaoNova(), 'Nova sessão criada. Estado da sessão resetado.')}
            >
              {busy === 'new-session' ? 'Resetando...' : 'Nova sessão'}
            </button>
          )}
        </div>
      </div>

      {/* Barra de etapas no lugar dos cards Fase / Iniciar / Vez / Timer */}
      <StepBar current={stepIndex}>
        <span className='tmx-step-desc'>{phaseDescription}</span>
        {!isMapFlow && (snapshot?.fase === 'aguardando_inicio' || snapshot?.fase === 'countdown') && (
          <span className='tmx-step-action'>
            <span className='ma-mono' style={{ color: 'var(--ink-muted)' }}>Prontos {readyLabel}</span>
            {snapshot?.fase === 'countdown' && (
              <span className='ma-mono' style={{ color: 'var(--gold)' }}>começa em {snapshot.start.countdownSeconds}s</span>
            )}
            {canStart && (
              <button
                type='button'
                className='ma-btn ma-btn--primary ma-btn--sm'
                disabled={!!busy}
                onClick={() => runAction('start', () => api.mixIniciar(snapshot?.id), 'Start confirmado.')}
              >
                {busy === 'start' ? 'Pendente...' : 'Iniciar'}
              </button>
            )}
          </span>
        )}
        {isMapFlow && mapStage === 'countdown' && (
          <span className='ma-mono' style={{ color: 'var(--gold)' }}>vetos em {snapshot?.mapDraft?.countdownSeconds ?? 0}s</span>
        )}
        {turnTeam && (
          <span className='tmx-step-action'>
            <span style={{ fontWeight: 700 }}>
              {isMapFlow ? 'Veto' : 'Pick'} de <b style={{ color: TEAM_META[turnTeam].color }}>{teamDisplayName(turnTeam)}</b>
            </span>
            <TimerRing seconds={turnSeconds} total={turnTotal} color={TEAM_META[turnTeam].color} />
          </span>
        )}
      </StepBar>

      {inSession && (
        <div className='tmx-emote-bar ma-panel' aria-label='Reações'>
          <span className='ma-eyebrow' style={{ marginRight: 4 }}>Reações</span>
          {myEmotes.length === 0 ? (
            <span style={{ color: 'var(--ink-muted)', fontSize: 13, fontWeight: 600 }}>
              Compre emotes no Shop (aba Pick Mix) para reagir no draft.
            </span>
          ) : (
            myEmotes.map((e) => (
              <button
                key={e.id}
                type='button'
                className='tmx-emote-btn'
                title={`${e.name} — aparece sobre seu avatar por 3s`}
                aria-label={`Enviar ${e.name}`}
                disabled={emoteCooldown}
                onClick={() => sendEmote(e.id)}
              >
                <img src={shopAssetUrl(e.art)} alt='' />
              </button>
            ))
          )}
        </div>
      )}

      {loading ? (
        <div
          style={{
            textAlign: 'center',
            color: 'var(--ink-muted)',
            fontFamily: "'Rajdhani',sans-serif",
            padding: 36,
          }}
        >
          Carregando sessão de tirar time...
        </div>
      ) : (
        <div className='tmx-grid'>
          <Card
            className={`tmx-side-panel is-red ${turnTeam === 'A' ? 'is-turn' : ''}`}
            style={{
              border: `1px solid ${TEAM_META.A.border}`,
              padding: '14px 14px 16px',
            }}
          >
            <div className='tmx-team-column'>
              <TeamHeader team='A' captainName={snapshot?.teams.A.captain?.nome} vsArt={equippedOf(snapshot?.teams.A.captain?.jogador_id).vs?.art} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
                {snapshot?.teams.A.captain ? (
                  <PlayerChip
                    player={snapshot.teams.A.captain}
                    team='A'
                    captain
                    eq={equippedOf(snapshot.teams.A.captain.jogador_id)}
                    emoteArt={emoteOf(snapshot.teams.A.captain.jogador_id)}
                    action={
                      canShowCaptainLeave('A') ? (
                        <LeaveButton busy={busy === 'leave'} onClick={() => runAction('leave', () => api.mixSair(), 'Você saiu da sessão.')} />
                      ) : null
                    }
                  />
                ) : (
                  <EmptySlot
                    team='A'
                    label='Aguardando capitão'
                    action={
                      canShowCaptainEnter('A') ? (
                        <Btn
                          color={TEAM_META.A.color}
                          variant='outline'
                          size='lg'
                          className={CAPTAIN_SLOT_BTN_CLASS}
                          disabled={loading || !!busy}
                          onClick={() =>
                            runAction(
                              'join-cap-A',
                              () => api.mixEntrar('capitao', null, 'A'),
                              'Você entrou como capitão do Time A.'
                            )
                          }
                        >
                          {busy === 'join-cap-A' ? 'ENTRANDO...' : 'Entrar'}
                        </Btn>
                      ) : null
                    }
                  />
                )}
                {Array.from({ length: 4 }, (_, idx) => snapshot?.teams.A.picks[idx] || null).map(
                  (p, idx) =>
                    p ? (
                      <div
                        key={`A-${p.jogador_id}`}
                        className={pickAnimId === p.jogador_id ? `tmx-pick-arrive is-A ${normalizeTirarTimeEquipment(equippedOf(p.jogador_id)).pick ? 'cos-pick-card' : ''}` : undefined}
                        style={pickAnimId === p.jogador_id && normalizeTirarTimeEquipment(equippedOf(p.jogador_id)).pick ? { ['--pick-art' as string]: `url("${shopAssetUrl(normalizeTirarTimeEquipment(equippedOf(p.jogador_id)).pick!.art)}")` } : undefined}
                      >
                        <PlayerChip player={p} team='A' compact eq={equippedOf(p.jogador_id)} emoteArt={emoteOf(p.jogador_id)} />
                      </div>
                    ) : (
                      <EmptySlot key={`A-empty-${idx}`} team='A' label={`Jogador ${idx + 2}`} />
                    )
                )}
              </div>
              <TeamAggregateCard
                team='A'
                stats={teamAggregate.A}
                maxAdr={aggregateScale.maxAdr}
                maxKda={aggregateScale.maxKda}
              />
              {teamAggregate.A.playersCount > 0 && <TeamTopMapsCard team='A' maps={topMapsByTeam.A} />}
            </div>
          </Card>

          <Card
            className='tmx-center-panel'
            title={isMapFlow ? 'Vetos dos mapas' : 'Seleção de jogadores'}
            badge={phaseBadge}
            badgeColor='var(--brand)'
            style={{ minHeight: isMapFlow ? 0 : 470, padding: '14px 16px 18px' }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {isMapFlow ? (
                <>
                  <div style={{ textAlign: 'center', padding: '2px 8px 4px' }}>
                    <div
                      style={{
                        color: 'var(--ink-muted)',
                        fontFamily: "'Rajdhani',sans-serif",
                        letterSpacing: 1.4,
                        fontSize: 12,
                        fontWeight: 800,
                      }}
                    >
                      READY · VETO DE MAPAS · JOGAR
                    </div>
                    <div
                      style={{
                        color: 'var(--ink-muted)',
                        fontFamily: "'Rajdhani',sans-serif",
                        fontSize: 12,
                        marginTop: 2,
                      }}
                    >
                      Aguarde enquanto os capitães vetam os mapas
                    </div>
                  </div>

                  <div
                    className='tmx-box-spaced tmx-dice-area-shell'
                    style={{
                      borderRadius: 'var(--radius-md)',
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                    }}
                  >
                    <div
                      className='tmx-dice-captains-grid'
                      style={{
                        display: 'grid',
                        gap: 10,
                        alignItems: 'center',
                      }}
                    >
                      {(['A', 'B'] as Team[]).map((team) => {
                        const data = team === 'A' ? snapshot?.mapDraft?.dice.a : snapshot?.mapDraft?.dice.b
                        const visual = team === 'A' ? diceDisplay.A : diceDisplay.B
                        const captain = snapshot?.teams[team].captain
                        const isTurn = snapshot?.mapDraft?.stage === 'dice' && snapshot.mapDraft.dice.turn === team
                        return (
                          <div
                            key={`map-dice-${team}`}
                            className='tmx-map-dice-card tmx-dice-captain-card'
                            style={{
                              borderRadius: 'var(--radius-md)',
                              border: `1px solid ${TEAM_META[team].border}`,
                              background: TEAM_META[team].soft,
                              padding: 12,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: 2,
                              }}
                            >
                              <div
                                style={{
                                  color: TEAM_META[team].color,
                                  fontSize: 13,
                                  fontFamily: "'Rajdhani',sans-serif",
                                  fontWeight: 700,
                                  letterSpacing: 0.7,
                                  maxWidth: '74%',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {teamDisplayName(team)}
                              </div>
                              <div
                                style={{
                                  color: 'var(--ink-muted)',
                                  fontSize: 11,
                                  fontFamily: "'Rajdhani',sans-serif",
                                  maxWidth: '45%',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {playerNameWithLevel(captain, 'Sem capitão')}
                              </div>
                            </div>
                            <div className='tmx-dice-row'>
                              <Die3D
                                value={visual.d1}
                                rolling={rollingTeam === team}
                                color={TEAM_META[team].color}
                              />
                              <span className='tmx-die-value'>{visual.d1 ?? '-'}</span>
                              <Die3D
                                value={visual.d2}
                                rolling={rollingTeam === team}
                                color={TEAM_META[team].color}
                              />
                              <span className='tmx-die-value'>{visual.d2 ?? '-'}</span>
                              <div
                                style={{
                                  marginLeft: 'auto',
                                  fontFamily: "'Orbitron',monospace",
                                  fontSize: 34,
                                  color: TEAM_META[team].color,
                                  fontWeight: 700,
                                  minWidth: 60,
                                  textAlign: 'right',
                                }}
                              >
                                {rollingTeam === team ? '…' : data?.total ?? '—'}
                              </div>
                            </div>
                            {canRoll && myTeam === team && (
                              <div style={{ marginTop: 8 }}>
                                <Btn
                                  color={TEAM_META[team].color}
                                  size='lg'
                                  className='tmx-action-btn'
                                  disabled={!!busy}
                                  onClick={() => rollWithAnimation(team)}
                                >
                                  {busy === 'roll' ? 'Rolando...' : 'Lançar dados'}
                                </Btn>
                              </div>
                            )}
                            {isTurn && !canRoll && (
                              <div
                                style={{
                                  marginTop: 7,
                                  color: 'var(--gold)',
                                  fontSize: 11,
                                  fontFamily: "'Rajdhani',sans-serif",
                                  fontWeight: 700,
                                }}
                              >
                                Vez de {playerNameWithLevel(captain, `Time ${team}`)}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      color: 'var(--ink-muted)',
                      fontSize: 13,
                      fontFamily: "'Rajdhani',sans-serif",
                      padding: '6px 4px 2px 4px',
                    }}
                  >
                    <span>
                      {orderedMapCards.filter((m) => !m.banido).length} mapas restantes
                    </span>
                    {mapStage === 'countdown' && (
                      <span style={{ color: 'var(--gold)' }}>
                        Vetos iniciam em <b>{snapshot?.mapDraft?.countdownSeconds ?? 0}s</b>
                      </span>
                    )}
                    {mapStage === 'veto' && snapshot?.mapDraft?.veto.turn && (
                      <span style={{ color: 'var(--ink)' }}>
                        Vez de{' '}
                        <b style={{ color: TEAM_META[snapshot.mapDraft.veto.turn].color }}>
                          {teamDisplayName(snapshot.mapDraft.veto.turn)}
                        </b>{' '}
                        · {snapshot.mapDraft.vetoSecondsLeft}s
                      </span>
                    )}
                  </div>

                  <div className='tmx-map-grid'>
                    {orderedMapCards.map((m) => {
                      const statsOpen = !!mapStatsOpen[m.mapa]
                      const locked = mapStage !== 'veto' || !canBanMap || m.banido || m.selected
                      const mapKey = String(m.mapa || '').toLowerCase()
                      const candidates = mapImageCandidates(m)
                      const tryIndex = mapImageTry[mapKey] || 0
                      const imgSrc = candidates[Math.min(tryIndex, Math.max(0, candidates.length - 1))]
                      return (
                        <div
                          key={`map-${m.id}`}
                          className={`tmx-map-card ${m.banido ? 'is-banned' : ''} ${
                            m.selected ? 'is-selected' : ''
                          } ${locked ? 'is-disabled' : ''}`}
                          onClick={() => {
                            if (locked) return
                            runAction(
                              `ban-${m.mapa}`,
                              () => api.mixBanMapa(m.mapa, snapshot?.id),
                              `${mapLabel(m.mapa)} vetado.`
                            )
                          }}
                        >
                          <div className='tmx-map-topline'>
                            <span className='tmx-map-tag'>
                              {m.banido
                                ? `Vetado · ${teamDisplayFromKey(m.banidoPorTeam)}`
                                : m.selected
                                ? 'Mapa escolhido'
                                : `Disponível ${mapStage === 'veto' ? '· clique para vetar' : ''}`}
                            </span>
                            <button
                              type='button'
                              className='tmx-map-stats-btn'
                              onClick={(e) => {
                                e.stopPropagation()
                                const willOpen = !statsOpen
                                setMapStatsOpen(willOpen ? { [m.mapa]: true } : {})
                                setMapProjectionKey(willOpen ? m.mapa : null)
                              }}
                            >
                              Stats
                            </button>
                          </div>

                          <div className={`tmx-map-media ${statsOpen ? 'is-stats' : ''}`}>
                            <img
                              src={imgSrc}
                              alt={m.mapa}
                              className='tmx-map-img'
                              onError={() => {
                                if (!candidates.length) return
                                setMapImageTry((prev) => {
                                  const current = prev[mapKey] || 0
                                  if (current >= candidates.length - 1) return prev
                                  return { ...prev, [mapKey]: current + 1 }
                                })
                              }}
                            />
                            <div className='tmx-map-door left' />
                            <div className='tmx-map-door right' />
                            <div className='tmx-map-stats-panel'>
                              <div className='tmx-map-stat-col'>
                                {(m.stats.A || []).map((p) => (
                                  <div key={`sa-${m.mapa}-${p.jogador_id}`} className='tmx-map-stat-row left'>
                                    <b>{p.nome}</b> partidas: {p.partidas}, vitórias: {p.vitorias}, win{' '}
                                    {p.winRate.toFixed(1)}%
                                  </div>
                                ))}
                              </div>
                              <div className='tmx-map-stat-col'>
                                {(m.stats.B || []).map((p) => (
                                  <div key={`sb-${m.mapa}-${p.jogador_id}`} className='tmx-map-stat-row right'>
                                    {p.winRate.toFixed(1)}% win, vitórias: {p.vitorias}, partidas:{' '}
                                    {p.partidas} <b>{p.nome}</b>
                                  </div>
                                ))}
                              </div>
                            </div>
                            {m.banido && <div className='tmx-map-ban-x'>×</div>}
                          </div>

                          <div className='tmx-map-meta'>
                            <div className='tmx-map-name'>{mapLabel(m.mapa)}</div>
                          </div>
                        </div>
                      )
                    })}
                  </div>

                  {mapStage === 'done' && snapshot?.mapDraft?.selectedMap && (
                    <div
                      style={{
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid color-mix(in srgb, var(--brand) 50%, transparent)',
                        background: 'linear-gradient(135deg, color-mix(in srgb, var(--brand) 16%, transparent), color-mix(in srgb, var(--ct-cyan) 12%, transparent))',
                        color: '#f5e9ff',
                        fontFamily: "'Rajdhani',sans-serif",
                        fontWeight: 700,
                        fontSize: 16,
                        lineHeight: 1.35,
                        padding: '14px 18px',
                      }}
                    >
                      O mapa escolhido do mix foi: <b>{mapLabel(snapshot.mapDraft.selectedMap)}</b>. Bom jogo!
                    </div>
                  )}
                </>
              ) : (
                <>

                  {snapshot?.fase === 'dice' && (
                  <div
                    className='tmx-box-spaced tmx-dice-area-shell'
                    style={{
                      borderRadius: 'var(--radius-md)',
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                    }}
                  >
                    <div
                      className='tmx-dice-captains-grid'
                      style={{
                        display: 'grid',
                        gap: 10,
                        alignItems: 'center',
                      }}
                    >
                      {(['A', 'B'] as Team[]).map((team) => {
                        const data = team === 'A' ? snapshot?.dice.a : snapshot?.dice.b
                        const visual = team === 'A' ? diceDisplay.A : diceDisplay.B
                        const captain = snapshot?.teams[team].captain
                        const isTurn = snapshot?.fase === 'dice' && snapshot.dice.turn === team
                        return (
                          <div
                            key={`dice-${team}`}
                            className='tmx-dice-captain-card'
                            style={{
                              borderRadius: 'var(--radius-md)',
                              border: `1px solid ${TEAM_META[team].border}`,
                              background: TEAM_META[team].soft,
                              padding: 12,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                marginBottom: 2,
                              }}
                            >
                              <div
                                style={{
                                  color: TEAM_META[team].color,
                                  fontSize: 13,
                                  fontFamily: "'Rajdhani',sans-serif",
                                  fontWeight: 700,
                                  letterSpacing: 0.7,
                                  maxWidth: '74%',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {teamDisplayName(team)}
                              </div>
                              <div
                                style={{
                                  color: 'var(--ink-muted)',
                                  fontSize: 11,
                                  fontFamily: "'Rajdhani',sans-serif",
                                  maxWidth: '45%',
                                  whiteSpace: 'nowrap',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                }}
                              >
                                {playerNameWithLevel(captain, 'Sem capitão')}
                              </div>
                            </div>
                            <div className='tmx-dice-row'>
                              <Die3D
                                value={visual.d1}
                                rolling={rollingTeam === team}
                                color={TEAM_META[team].color}
                              />
                              <span className='tmx-die-value'>{visual.d1 ?? '-'}</span>
                              <Die3D
                                value={visual.d2}
                                rolling={rollingTeam === team}
                                color={TEAM_META[team].color}
                              />
                              <span className='tmx-die-value'>{visual.d2 ?? '-'}</span>
                              <div
                                style={{
                                  marginLeft: 'auto',
                                  fontFamily: "'Orbitron',monospace",
                                  fontSize: 24,
                                  color: TEAM_META[team].color,
                                  fontWeight: 700,
                                  minWidth: 48,
                                  textAlign: 'right',
                                }}
                              >
                                {rollingTeam === team ? '…' : data?.total ?? '—'}
                              </div>
                            </div>
                            {canRoll && myTeam === team && (
                              <div style={{ marginTop: 8 }}>
                                <Btn
                                  color={TEAM_META[team].color}
                                  size='lg'
                                  className='tmx-action-btn'
                                  disabled={!!busy}
                                  onClick={() => rollWithAnimation(team)}
                                >
                                  {busy === 'roll' ? 'Rolando...' : 'Lançar dados'}
                                </Btn>
                              </div>
                            )}
                            {isTurn && !canRoll && (
                              <div
                                style={{
                                  marginTop: 7,
                                  color: 'var(--gold)',
                                  fontSize: 11,
                                  fontFamily: "'Rajdhani',sans-serif",
                                  fontWeight: 700,
                                }}
                              >
                                Vez de {playerNameWithLevel(captain, `Time ${team}`)}
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                  )}

                  <BalanceMeter
                    a={{ players: [snapshot?.teams.A.captain, ...(snapshot?.teams.A.picks || [])].filter(Boolean) as MixPlayer[] }}
                    b={{ players: [snapshot?.teams.B.captain, ...(snapshot?.teams.B.picks || [])].filter(Boolean) as MixPlayer[] }}
                    nameA={teamDisplayName('A')}
                    nameB={teamDisplayName('B')}
                  />

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                      flexWrap: 'wrap',
                      color: 'var(--ink-muted)',
                      fontSize: 13,
                      fontFamily: "'Rajdhani',sans-serif",
                      padding: '6px 4px 2px 4px',
                    }}
                  >
                    <span><b className='ma-mono' style={{ color: 'var(--ink)' }}>{poolCount}/8</b> no lobby</span>
                    {snapshot?.fase === 'draft' && snapshot.draft.pickTurn && (
                      <span style={{ color: 'var(--ink)' }}>
                        Vez de{' '}
                        <b style={{ color: TEAM_META[snapshot.draft.pickTurn].color }}>
                          {teamDisplayName(snapshot.draft.pickTurn)}
                        </b>{' '}
                        · {snapshot.draft.pickSecondsLeft}s
                      </span>
                    )}
                  </div>

                  {canEnterPlayer && !meInPool && firstFreeSlot !== null && (
                    <div className='tmx-lobby-cta'>
                      <span>{poolCount === 0 ? 'Ninguém no lobby ainda.' : `${8 - poolCount} vaga(s) restante(s).`}</span>
                      <button
                        type='button'
                        className='ma-btn ma-btn--primary'
                        disabled={!!busy}
                        onClick={() => runAction(`join-player-${firstFreeSlot}`, () => api.mixEntrar('jogador', firstFreeSlot))}
                      >
                        {busy === `join-player-${firstFreeSlot}` ? 'Entrando...' : 'Entrar no lobby'}
                      </button>
                    </div>
                  )}

                  {poolCount === 0 && !(canEnterPlayer && !meInPool) && snapshot?.fase !== 'finalizado' && (
                    <div className='tmx-lobby-empty'>Aguardando jogadores entrarem no lobby.</div>
                  )}

                  {poolCount > 0 && (
                  <div className='tmx-lobby-grid ma-stagger'>
                    {poolSlots.filter(({ player }) => !!player).map(({ slot, player: p }) => {
                      const player = p as MixPlayer
                      const level = normalizeLevel((player as any)?.level)
                      const levelColor = levelAccentColor(level)
                      const isPicking = busy === `pick-${player.jogador_id}`
                      const pickLocked = !canPick || isPicking
                      const isAnim = pickAnimId === player.jogador_id
                      const isMe = !!snapshot?.me.jogador_id && Number(snapshot.me.jogador_id) === Number(player.jogador_id)
                      const playerEq = equippedOf(player.jogador_id)
                      const displayEq = normalizeTirarTimeEquipment(playerEq)
                      const equippedTitle = tirarTimeTitle(displayEq)
                      return (
                        <div key={`pool-${slot}-${player.jogador_id}`} className={`tmx-lobby-cell ${isMe ? 'is-me' : ''}`}>
                        {isMe && snapshot?.me.role === 'jogador' && (
                          <LeaveButton busy={busy === 'leave'} onClick={() => runAction('leave', () => api.mixSair(), 'Você saiu da sessão.')} />
                        )}
                        <button
                          type='button'
                          disabled={pickLocked}
                          className={`tmx-lobby-card ${canPick ? 'is-pickable' : ''} ${isAnim ? 'is-picked' : ''} ${
                            playerEq.entry ? `cos-entry-${playerEq.entry.effect}` : ''
                          }`}
                          style={{
                            ['--pick-color' as string]: snapshot?.draft.pickTurn ? TEAM_META[snapshot.draft.pickTurn as Team].color : 'var(--brand)',
                            ...(displayEq.pick
                              ? {
                                  background: `linear-gradient(0deg, color-mix(in srgb, var(--bg-void) 88%, transparent) 0%, color-mix(in srgb, var(--bg-void) 45%, transparent) 60%, color-mix(in srgb, var(--bg-void) 15%, transparent) 100%), url("${shopAssetUrl(displayEq.pick.art)}") center/cover`,
                                  borderColor: 'color-mix(in srgb, var(--gold) 55%, transparent)',
                                }
                              : {}),
                          }}
                          onClick={() =>
                            runAction(`pick-${player.jogador_id}`, () => api.mixPick(player.jogador_id, snapshot?.id), `${player.nome} foi selecionado.`)
                          }
                        >
                          <FramedAvatar eq={displayEq} size={64} emoteArt={emoteOf(player.jogador_id)}>
                          {avatarSrc(player) ? (
                            <img
                              src={avatarSrc(player)}
                              alt=''
                              className='tmx-avatar'
                              style={{ width: 52, height: 52 }}
                              onError={(e) => { ;(e.target as HTMLImageElement).style.display = 'none' }}
                            />
                          ) : (
                            <div className='tmx-avatar' style={{ width: 52, height: 52, background: 'linear-gradient(135deg,var(--brand-deep),var(--brand))' }}>
                              {initials(player.nome)}
                            </div>
                          )}
                          </FramedAvatar>
                          <span className='tmx-lobby-name'><Nick eq={displayEq}>{player.nome}</Nick></span>
                          {equippedTitle && <span className='cos-title' style={{ maxWidth: '90%', overflow: 'hidden', textOverflow: 'ellipsis' }}>{equippedTitle}</span>}
                          <span className='tmx-lobby-level' style={{ color: levelColor, borderColor: `color-mix(in srgb, ${levelColor} 50%, transparent)` }}>LV {level}</span>
                          <span className='tmx-lobby-stats'>
                            <span>ADR <b>{toNumber(player.adr).toFixed(1)}</b></span>
                            <span>K/D/A <b>{formatKda(player.kda_player)}</b></span>
                          </span>
                          {isMe && <span className='tmx-lobby-you'>Você</span>}
                          {canPick && <span className='tmx-lobby-pick'>{isPicking ? 'Escolhendo...' : 'Escolher'}</span>}
                        </button>
                        </div>
                      )
                    })}
                  </div>
                  )}

                  {snapshot?.fase === 'finalizado' && (
                    <div
                      style={{
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid color-mix(in srgb, var(--positive) 35%, transparent)',
                        background: 'color-mix(in srgb, var(--positive) 9%, transparent)',
                        color: 'var(--positive)',
                        fontFamily: "'Rajdhani',sans-serif",
                        fontWeight: 700,
                        fontSize: 16,
                        lineHeight: 1.35,
                        padding: '14px 18px',
                      }}
                    >
                      Times definidos, bom jogo a todos!
                    </div>
                  )}
                </>
              )}
            </div>
          </Card>

          <Card
            className={`tmx-side-panel is-blue ${turnTeam === 'B' ? 'is-turn' : ''}`}
            style={{
              border: `1px solid ${TEAM_META.B.border}`,
              padding: '14px 14px 16px',
            }}
          >
            <div className='tmx-team-column'>
              <TeamHeader team='B' captainName={snapshot?.teams.B.captain?.nome} vsArt={equippedOf(snapshot?.teams.B.captain?.jogador_id).vs?.art} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 10 }}>
                {snapshot?.teams.B.captain ? (
                  <PlayerChip
                    player={snapshot.teams.B.captain}
                    team='B'
                    captain
                    eq={equippedOf(snapshot.teams.B.captain.jogador_id)}
                    emoteArt={emoteOf(snapshot.teams.B.captain.jogador_id)}
                    action={
                      canShowCaptainLeave('B') ? (
                        <LeaveButton busy={busy === 'leave'} onClick={() => runAction('leave', () => api.mixSair(), 'Você saiu da sessão.')} />
                      ) : null
                    }
                  />
                ) : (
                  <EmptySlot
                    team='B'
                    label='Aguardando capitão'
                    action={
                      canShowCaptainEnter('B') ? (
                        <Btn
                          color={TEAM_META.B.color}
                          variant='outline'
                          size='lg'
                          className={CAPTAIN_SLOT_BTN_CLASS}
                          disabled={loading || !!busy}
                          onClick={() =>
                            runAction(
                              'join-cap-B',
                              () => api.mixEntrar('capitao', null, 'B'),
                              'Você entrou como capitão do Time B.'
                            )
                          }
                        >
                          {busy === 'join-cap-B' ? 'ENTRANDO...' : 'Entrar'}
                        </Btn>
                      ) : null
                    }
                  />
                )}
                {Array.from({ length: 4 }, (_, idx) => snapshot?.teams.B.picks[idx] || null).map(
                  (p, idx) =>
                    p ? (
                      <div
                        key={`B-${p.jogador_id}`}
                        className={pickAnimId === p.jogador_id ? `tmx-pick-arrive is-B ${normalizeTirarTimeEquipment(equippedOf(p.jogador_id)).pick ? 'cos-pick-card' : ''}` : undefined}
                        style={pickAnimId === p.jogador_id && normalizeTirarTimeEquipment(equippedOf(p.jogador_id)).pick ? { ['--pick-art' as string]: `url("${shopAssetUrl(normalizeTirarTimeEquipment(equippedOf(p.jogador_id)).pick!.art)}")` } : undefined}
                      >
                        <PlayerChip player={p} team='B' compact eq={equippedOf(p.jogador_id)} emoteArt={emoteOf(p.jogador_id)} />
                      </div>
                    ) : (
                      <EmptySlot key={`B-empty-${idx}`} team='B' label={`Jogador ${idx + 2}`} />
                    )
                )}
              </div>
              <TeamAggregateCard
                team='B'
                stats={teamAggregate.B}
                maxAdr={aggregateScale.maxAdr}
                maxKda={aggregateScale.maxKda}
              />
              {teamAggregate.B.playersCount > 0 && <TeamTopMapsCard team='B' maps={topMapsByTeam.B} />}
            </div>
          </Card>
        </div>
      )}

      <Card title='Jogadores Online' titleStyle={{ paddingLeft: 5, marginTop: 2 }}>
        
        {(snapshot?.online || []).length === 0 ? (
          <div
            style={{
              color: 'var(--ink-muted)',
              fontFamily: "'Rajdhani',sans-serif",
              fontSize: 13,
            }}
          >
            Nenhum jogador online no momento.
          </div>
        ) : (
          <div style={{ maxHeight: 325, overflowY: 'auto', padding: '0 5px' }}>
            {(snapshot?.online || []).map((p) => {
              const level = normalizeLevel((p as any)?.level)
              const levelColor = levelAccentColor(level)
              const avatar = avatarSrc(p as any)
              return (
                <div
                  key={`online-${p.id}-${p.usuario_id}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '9px 10px',
                    borderRadius: 0,
                    marginBottom: 4,
                    background: 'transparent',
                    borderBottom: '1px solid var(--line)',
                  }}
                >
                  {avatar ? (
                    <img
                      src={avatar}
                      alt={p.nome}
                      className='tmx-avatar'
                      style={{ width: 32, height: 32 }}
                      onError={(e) => {
                        ;(e.target as HTMLImageElement).style.display = 'none'
                      }}
                    />
                  ) : (
                    <div
                      className='tmx-avatar'
                      style={{
                        width: 32,
                        height: 32,
                        background: 'linear-gradient(135deg,var(--ct-cyan),#818cf8)',
                      }}
                    >
                      {initials(p.nome)}
                    </div>
                  )}
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                      <div
                        style={{
                          color: 'var(--ink)',
                          fontFamily: "'Rajdhani',sans-serif",
                          fontWeight: 700,
                          fontSize: 13,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          minWidth: 0,
                        }}
                      >
                        {p.nome}
                      </div>
                      <span
                        style={{
                          color: levelColor,
                          border: `1px solid color-mix(in srgb, ${levelColor} 53%, transparent)`,
                          background: `color-mix(in srgb, ${levelColor} 10%, transparent)`,
                          boxShadow: `0 0 10px color-mix(in srgb, ${levelColor} 13%, transparent) inset`,
                          borderRadius: 'var(--radius-sm)',
                          fontSize: 11,
                          fontWeight: 800,
                          fontFamily: "'Orbitron',monospace",
                          letterSpacing: 0.5,
                          padding: '1px 6px',
                          flexShrink: 0,
                          lineHeight: 1.25,
                        }}
                      >
                        LV {level}
                      </span>
                    </div>
                    <div
                      style={{
                        color: 'var(--ink-muted)',
                        fontFamily: "'Rajdhani',sans-serif",
                        fontSize: 11,
                        marginTop: 2,
                      }}
                    >
                      {onlineLastSeenLabel(p.last_seen)}
                    </div>
                  </div>
                  <div
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: 'var(--positive)',
                      boxShadow: '0 0 5px var(--positive)',
                      flexShrink: 0,
                    }}
                  />
                </div>
              )
            })}
          </div>
        )}
      </Card>

      {showVersus && snapshot && (
        <VersusOverlay
          captainA={snapshot.teams.A.captain}
          captainB={snapshot.teams.B.captain}
          nameA={teamDisplayName('A')}
          nameB={teamDisplayName('B')}
          onClose={() => setVsSeenFor(snapshot.id)}
          vsArt={(() => {
            const v = equippedOf(snapshot.teams.A.captain?.jogador_id).vs || equippedOf(snapshot.teams.B.captain?.jogador_id).vs
            return v ? shopAssetUrl(v.art) : null
          })()}
        />
      )}

      {mapProjectionCard && (
        <MapStatsProjection
          mapCard={mapProjectionCard}
          teamNames={{ A: teamDisplayName('A'), B: teamDisplayName('B') }}
          onClose={closeMapProjection}
        />
      )}

      {error && (
        <div
          style={{
            borderRadius: 'var(--radius-md)',
            border: '1px solid color-mix(in srgb, var(--negative) 35%, transparent)',
            background: 'color-mix(in srgb, var(--negative) 10%, transparent)',
            color: '#fda4af',
            padding: '10px 12px',
            fontFamily: "'Rajdhani',sans-serif",
            fontSize: 13,
            fontWeight: 700,
          }}
        >
          {error}
        </div>
      )}

      {toast.msg && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            borderRadius: 'var(--radius-md)',
            border: `1px solid ${toast.type === 'ok' ? 'var(--positive)' : 'var(--negative)'}`,
            background: toast.type === 'ok' ? 'color-mix(in srgb, var(--positive) 15%, transparent)' : 'color-mix(in srgb, var(--negative) 15%, transparent)',
            color: toast.type === 'ok' ? 'var(--positive)' : 'var(--negative)',
            padding: '10px 16px',
            fontFamily: "'Rajdhani',sans-serif",
            fontWeight: 700,
            fontSize: 13,
            zIndex: 50,
            backdropFilter: 'blur(10px)',
          }}
        >
          {toast.msg}
        </div>
      )}
    </div>
  )
}
