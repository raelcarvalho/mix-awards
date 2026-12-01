import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Card, Btn } from '@/components/ui/Card'
import { useRef } from 'react'
import { sanitizeRounds } from '@/lib/rounds'
import { LEVEL_COLOR_BY_ID } from '@/components/profile/PlayerProfilePreview'
import { useAuth } from '@/hooks/useAuth'
import * as api from '@/services/api'
import { CURRENT_SEASON_ID, parseSeasonId, SEASON_OPTIONS } from '@/config/season'

interface PartidaRaw {
  id: number
  codigo?: number | string
  mapa?: string
  nome_time1?: string
  nome_time2?: string
  time_a?: string
  time_b?: string
  resultado_time1?: number | string
  resultado_time2?: number | string
  score_time_1?: number | string
  score_time_2?: number | string
  data?: string
  created_at?: string
}

interface Partida {
  id: number
  codigo: string
  mapa: string
  timeA: string
  timeB: string
  scoreA: number | null
  scoreB: number | null
  data: string
  ts: number
}

type SeasonDropdownOption = {
  value: string | number
  label: string
}

interface PartidaDetalhe {
  partida: {
    codigo?: number
    mapa?: string
    nome_time1?: string
    nome_time2?: string
    resultado_time1?: number
    resultado_time2?: number
    data?: string
    created_at?: string
    rounds?: Array<{ w: 'A' | 'B'; side: 'CT' | 'TR'; mode: string; alive: number }> | null
  }
  jogadores: Array<{
    hs?: number | string
    k1?: number | string
    k2?: number | string
    k3?: number | string
    k4?: number | string
    k5?: number | string
    defuse?: number | string
    bombe?: number | string
    damage?: number | string
    rounds_played?: number | string
    nome?: string
    jogadores_id?: string
    time?: string
    jogador_imagem?: string
    jogador_level?: number | string
    level?: number | string
    nivel?: number | string
    level_antes?: number | string
    level_depois?: number | string
    kills?: number | string
    assistencias?: number | string
    mortes?: number | string
    adr?: number | string
    kast?: number | string
    flash_assist?: number | string
    first_kill?: number | string
    multi_kill?: number | string
    kda_player?: number | string
    pontos?: number | string
    partida_ganha?: number | boolean
  }>
}

const DASHBOARD_OPEN_PARTIDA_CODE_KEY = 'dashboard_open_partida_codigo'

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(String(value).replace(',', '.').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

// Mix Rating: aproximação do HLTV Rating 2.0 com os dados disponíveis (1.00 = média)
function mixRating(j: PartidaDetalhe['jogadores'][number], fallbackRounds: number) {
  const r = toNumber(j.rounds_played) || fallbackRounds
  if (!r) return null
  const kpr = (toNumber(j.kills) ?? 0) / r
  const dpr = (toNumber(j.mortes) ?? 0) / r
  const apr = (toNumber(j.assistencias) ?? 0) / r
  const impact = 2.13 * kpr + 0.42 * apr - 0.41
  const v =
    0.0073 * (toNumber(j.kast) ?? 0) +
    0.3591 * kpr -
    0.5329 * dpr +
    0.2372 * impact +
    0.0032 * (toNumber(j.adr) ?? 0) +
    0.1587
  return Math.max(0, v)
}

const RATING_BANDS: Array<{ label: string; range: string; color: string }> = [
  { label: 'Baixo', range: '< 0.85', color: 'var(--negative)' },
  { label: 'Okay', range: '0.85 – 1.09', color: 'var(--ink-muted)' },
  { label: 'Alto', range: '1.10 – 1.29', color: 'var(--positive)' },
  { label: 'Alto impacto', range: '≥ 1.30', color: 'var(--positive)' },
]

function ratingColor(v: number) {
  if (v >= 1.1) return 'var(--positive)'
  if (v >= 0.85) return 'var(--ink)'
  return 'var(--negative)'
}

/**
 * Swing estimado: quanto o jogador mudou, em média, a chance de vitória do time por round (em p.p.).
 * O swing "real" exige eventos por round de cada jogador, que a importação não traz; esta é uma
 * estimativa calibrada contra o Swing da GamersClub a partir de KAST, ADR e (K + A − D) por round.
 */
function mixSwing(j: PartidaDetalhe['jogadores'][number], fallbackRounds: number) {
  const r = toNumber(j.rounds_played) || fallbackRounds
  if (!r) return null
  const kast = (toNumber(j.kast) ?? 0) / 100
  const adr = (toNumber(j.adr) ?? 0) / 100
  const net = ((toNumber(j.kills) ?? 0) + (toNumber(j.assistencias) ?? 0) - (toNumber(j.mortes) ?? 0)) / r
  const v = 23.45 * kast + 0.34 * net + 9.47 * adr - 21.44
  return Math.max(-15, Math.min(15, v))
}

/** Cabeçalho com (i) que abre uma explicação ao passar o mouse, focar ou tocar. */
function InfoHeader({ label, children, align = 'center' }: { label: string; children: ReactNode; align?: 'center' | 'left' }) {
  const [open, setOpen] = useState(false)
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 4, justifyContent: align === 'left' ? 'flex-start' : 'center', cursor: 'help' }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      {label}
      <button
        type="button"
        aria-label={`O que é ${label}?`}
        aria-expanded={open}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => { e.stopPropagation(); setOpen((v) => !v) }}
        style={{
          width: 14, height: 14, borderRadius: '50%', border: '1px solid currentColor', background: 'transparent',
          color: 'inherit', fontSize: 9, lineHeight: '12px', fontFamily: 'var(--font-ui)', fontWeight: 700, cursor: 'help', padding: 0,
        }}
      >
        i
      </button>
      {open && (
        <span
          role="tooltip"
          style={{
            position: 'absolute', top: 'calc(100% + 8px)', left: '50%', transform: 'translateX(-50%)', zIndex: 30,
            width: 260, padding: '12px 14px', textAlign: 'left', textTransform: 'none', letterSpacing: 0,
            background: 'var(--bg-raised)', border: '1px solid var(--line-strong)', borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--elev-1)', fontFamily: 'var(--font-ui)', fontSize: 13, fontWeight: 500, color: 'var(--ink-muted)', lineHeight: 1.4,
            animation: 'fadeIn var(--dur-fast) ease-out both',
          }}
        >
          {children}
        </span>
      )}
    </span>
  )
}

function RatingExplainer() {
  return (
    <>
      <strong style={{ display: 'block', color: 'var(--ink)', fontFamily: 'var(--font-display)', fontSize: 12, letterSpacing: '.08em', marginBottom: 6 }}>MIX RATING</strong>
      Mede o impacto do jogador na partida. <b style={{ color: 'var(--ink)' }}>1.00 é a média</b>: acima disso, ele rendeu
      mais que um jogador médio. Calculado com KPR, DPR, KAST, ADR e impacto. A cor mostra a faixa:
      <span style={{ display: 'grid', gap: 4, marginTop: 10, paddingTop: 8, borderTop: '1px solid var(--line)' }}>
        {RATING_BANDS.map((b) => (
          <span key={b.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ width: 3, height: 14, background: b.color, borderRadius: 2 }} />
            <span style={{ flex: 1, color: b.color, fontWeight: 700 }}>{b.label}</span>
            <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--ink)', fontSize: 12 }}>{b.range}</span>
          </span>
        ))}
      </span>
    </>
  )
}

function SwingExplainer() {
  return (
    <>
      <strong style={{ display: 'block', color: 'var(--ink)', fontFamily: 'var(--font-display)', fontSize: 12, letterSpacing: '.08em', marginBottom: 6 }}>SWING</strong>
      Quanto o jogador mudou, em média, a chance de vitória do time a cada round.
      <span style={{ display: 'block', marginTop: 6 }}>
        <b style={{ color: 'var(--positive)' }}>Positivo</b>: aumentou a chance. <b style={{ color: 'var(--negative)' }}>Negativo</b>: diminuiu.
      </span>
      <span style={{ display: 'block', marginTop: 8, paddingTop: 8, borderTop: '1px solid var(--line)', fontSize: 12, color: 'var(--ink-faint)' }}>
        Estimativa a partir de KAST, ADR e (K + A − D) por round — a importação não traz os eventos de cada round por jogador.
      </span>
    </>
  )
}

// ── Ícones de fim de round (SVG, traço 1.5px) ──
/** Normaliza o winnerMode da GC (kill, target_bombed, bomb_defused, time…) */
function roundMode(raw: string): 'elimination' | 'bomb_exploded' | 'bomb_defused' | 'time' {
  const m = String(raw || '').toLowerCase()
  if (m.includes('defus')) return 'bomb_defused'
  if (m.includes('explod') || m.includes('bomb')) return 'bomb_exploded'
  if (m.includes('time') || m.includes('saved')) return 'time'
  return 'elimination'
}

function RoundEndIcon({ mode: rawMode, size = 18 }: { mode: string; size?: number }) {
  const mode = roundMode(rawMode)
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true }
  if (mode === 'bomb_exploded')
    return (
      <svg {...common}>
        <path d="M12 2l1.8 4.6L18 4.5l-1.6 4.6L21 10.5l-4.4 1.6L18.5 17l-4.6-2L12 19.5 10.1 15l-4.6 2 1.9-4.9L3 10.5l4.6-1.4L6 4.5l4.2 2.1z" fill="currentColor" fillOpacity={0.25} />
        <circle cx="12" cy="11" r="2.2" fill="currentColor" />
      </svg>
    )
  if (mode === 'bomb_defused')
    return (
      <svg {...common}>
        {/* alicate cortando o fio da bomba */}
        <path d="M3 21l7.5-7.5M10.5 21L3 13.5" />
        <circle cx="12.5" cy="11.5" r="1.4" fill="currentColor" />
        <path d="M13.5 10.5L19 5a2 2 0 0 0-2.8-2.8l-4.8 4.8" fill="currentColor" fillOpacity={0.25} />
        <path d="M13.5 12.5L19 18a2 2 0 0 1-2.8 2.8l-4-4" fill="currentColor" fillOpacity={0.25} />
        <path d="M17 11h5" strokeDasharray="2 2" />
      </svg>
    )
  if (mode === 'time')
    return (
      <svg {...common}>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2.5M10 2h4M12 2v3" />
      </svg>
    )
  // eliminação: caveira
  return (
    <svg {...common}>
      <path d="M12 3a7 7 0 0 0-7 7c0 2.4 1.2 4.1 3 5.2V18a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.8c1.8-1.1 3-2.8 3-5.2a7 7 0 0 0-7-7z" fill="currentColor" fillOpacity={0.2} />
      <circle cx="9.2" cy="10.5" r="1.6" fill="currentColor" />
      <circle cx="14.8" cy="10.5" r="1.6" fill="currentColor" />
      <path d="M10.5 19v2M13.5 19v2M11.2 14.2h1.6" />
    </svg>
  )
}

const ROUND_MODE_LABEL: Record<string, string> = {
  elimination: 'Eliminação',
  bomb_exploded: 'Bomba explodiu',
  bomb_defused: 'Bomba desarmada',
  time: 'Tempo esgotado',
}

function RoundTimeline({
  rounds,
  nameA,
  nameB,
}: {
  rounds: NonNullable<PartidaDetalhe['partida']['rounds']>
  nameA: string
  nameB: string
}) {
  const half = Math.min(12, rounds.length)
  let sa = 0
  let sb = 0
  const placar = rounds.map((r) => (r.w === 'A' ? ++sa : ++sb, `${sa}–${sb}`))
  const teamColor = (w: 'A' | 'B') => (w === 'A' ? 'var(--ct-cyan)' : 'var(--utility-orange)')

  const chip = (r: (typeof rounds)[number], i: number) => {
    const side = r.side === 'CT' ? 'var(--ct-cyan)' : 'var(--utility-orange)'
    const winner = r.w === 'A' ? nameA : nameB
    const modeLabel = ROUND_MODE_LABEL[roundMode(r.mode)]
    return (
      <div
        key={i}
        title={`Round ${i + 1} · ${winner} venceu de ${r.side} · ${modeLabel} · ${r.alive} vivo(s) · placar ${placar[i]}`}
        style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3, cursor: 'default', flexShrink: 0 }}
      >
        <div
          style={{
            width: 38,
            height: 38,
            display: 'grid',
            placeItems: 'center',
            color: side,
            background: `color-mix(in srgb, ${side} 16%, var(--bg-panel))`,
            border: `1px solid color-mix(in srgb, ${side} 55%, transparent)`,
            borderBottom: `4px solid ${teamColor(r.w)}`,
            borderRadius: 'var(--radius-sm)',
            position: 'relative',
          }}
        >
          <RoundEndIcon mode={r.mode} size={22} />
          {r.alive > 0 && (
            <span
              style={{
                position: 'absolute', top: -6, right: -6, minWidth: 15, height: 15, padding: '0 3px',
                borderRadius: 'var(--radius-full)', background: 'var(--bg-void)', border: `1px solid ${side}`,
                color: 'var(--ink)', fontSize: 11, lineHeight: '13px', fontFamily: 'var(--font-mono)', fontWeight: 600, textAlign: 'center',
              }}
            >
              {r.alive}
            </span>
          )}
        </div>
        <span style={{ fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--ink-faint)' }}>{i + 1}</span>
      </div>
    )
  }

  const legendItem = (mode: string) => (
    <span key={mode} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: 'var(--ink-muted)' }}>
      <RoundEndIcon mode={mode} size={18} />
      {ROUND_MODE_LABEL[mode]}
    </span>
  )

  return (
    <div className="ma-panel" style={{ padding: '14px 16px', marginBottom: 12 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 12, flexWrap: 'wrap' }}>
        <span className="ma-eyebrow">Rounds</span>
        <span style={{ display: 'flex', gap: 14, fontSize: 12, fontWeight: 600 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink-muted)' }}>
            <span style={{ width: 12, height: 3, background: 'var(--ct-cyan)', borderRadius: 2 }} />{nameA}
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--ink-muted)' }}>
            <span style={{ width: 12, height: 3, background: 'var(--utility-orange)', borderRadius: 2 }} />{nameB}
          </span>
        </span>
      </div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'nowrap', overflowX: 'auto', alignItems: 'flex-start', padding: '6px 6px 4px 0' }}>
        {rounds.slice(0, half).map((r, i) => chip(r, i))}
        {rounds.length > half && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', margin: '0 6px', gap: 3 }}>
            <div style={{ width: 2, height: 38, background: 'var(--line-strong)' }} />
            <span style={{ fontSize: 11, color: 'var(--ink-faint)', fontFamily: 'var(--font-display)', letterSpacing: '.1em' }}>
              {placar[half - 1]}
            </span>
          </div>
        )}
        {rounds.slice(half).map((r, i) => chip(r, i + half))}
      </div>
      <div style={{ display: 'flex', gap: 16, marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--line)', fontSize: 12, fontWeight: 600, flexWrap: 'wrap', alignItems: 'center' }}>
        {['elimination', 'bomb_exploded', 'bomb_defused', 'time'].map(legendItem)}
        <span style={{ color: 'var(--ink-muted)' }}>
          Ícone na cor do lado vencedor (<span style={{ color: 'var(--ct-cyan)' }}>CT</span> / <span style={{ color: 'var(--utility-orange)' }}>TR</span>) · número = vivos no fim do round
        </span>
      </div>
    </div>
  )
}

function readPlayerLevel(player: PartidaDetalhe['jogadores'][number]) {
  const row = player as any
  const raw =
    row?.level_depois ??
    row?.levelDepois ??
    row?.jogador_level ??
    row?.level ??
    row?.nivel ??
    row?.level_antes ??
    row?.levelAntes
  const n = toNumber(raw)
  return n === null ? 0 : Math.max(0, Math.trunc(n))
}

function levelAccentColor(level: number) {
  const lv = Math.max(0, Math.min(15, Math.round(level)))
  return LEVEL_COLOR_BY_ID[lv] || '#a78bfa'
}

function calculateTeamStrength(teamPlayers: PartidaDetalhe['jogadores']) {
  if (!Array.isArray(teamPlayers) || teamPlayers.length === 0) return 0

  return teamPlayers.reduce((acc, player) => {
    const level = Math.max(0, readPlayerLevel(player))
    // Base igual por jogador + ganho suavizado por level (log), para evitar distorção por outlier.
    const levelBoost = 0.28 * Math.log1p(level) + 0.015 * Math.sqrt(level)
    return acc + 1 + levelBoost
  }, 0)
}

function calculateWinProbabilityByLevels(
  teamAPlayers: PartidaDetalhe['jogadores'],
  teamBPlayers: PartidaDetalhe['jogadores']
) {
  const strengthA = calculateTeamStrength(teamAPlayers)
  const strengthB = calculateTeamStrength(teamBPlayers)
  const total = strengthA + strengthB

  if (total <= 0) return { probA: 50, probB: 50 }

  const rawA = (strengthA / total) * 100
  const probA = Number(Math.max(5, Math.min(95, rawA)).toFixed(2))
  const probB = Number((100 - probA).toFixed(2))
  return { probA, probB }
}

function normalizeMap(value?: string) {
  const raw = String(value || '').trim()
  if (!raw) return 'SEM MAPA'
  return raw.replace(/^de_/i, '').toUpperCase()
}

function normalizeDate(value?: string) {
  if (!value) return '-'
  const ts = new Date(value).getTime()
  if (!Number.isFinite(ts)) return '-'
  return new Date(ts).toLocaleDateString('pt-BR')
}

function normalizeDateTime(value?: string) {
  if (!value) return '-'
  const ts = new Date(value).getTime()
  if (!Number.isFinite(ts)) return '-'
  return new Date(ts).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function estimateDurationMinutes(scoreA: number | null, scoreB: number | null) {
  if (scoreA === null || scoreB === null) return null
  const rounds = Math.max(0, scoreA + scoreB)
  if (!rounds) return null
  return Math.max(20, Math.round(rounds * 1.9))
}

function normalizeTeamKey(value?: string) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\btime\b/g, '')
    .replace(/[^a-z0-9]/g, '')
}

function selectTeamAvatar(teamName: string, players: PartidaDetalhe['jogadores']) {
  const key = normalizeTeamKey(teamName)
  const withImage = players.filter((p) => String(p.jogador_imagem || '').trim())
  if (!withImage.length) return undefined

  if (key) {
    const matched = withImage.find((p) => {
      const playerKey = normalizeTeamKey(String(p.nome || p.jogadores_id || ''))
      return !!playerKey && (playerKey === key || playerKey.includes(key) || key.includes(playerKey))
    })
    if (matched?.jogador_imagem) return matched.jogador_imagem
  }

  return withImage[0].jogador_imagem
}

function normalizePartida(raw: PartidaRaw): Partida {
  const scoreA = toNumber(raw.resultado_time1 ?? raw.score_time_1)
  const scoreB = toNumber(raw.resultado_time2 ?? raw.score_time_2)

  return {
    id: raw.id,
    codigo: String(raw.codigo ?? '-'),
    mapa: normalizeMap(raw.mapa),
    timeA: String(raw.nome_time1 || raw.time_a || 'Time A'),
    timeB: String(raw.nome_time2 || raw.time_b || 'Time B'),
    scoreA,
    scoreB,
    data: normalizeDate(raw.data || raw.created_at),
    ts: (() => {
      const t = new Date(raw.data || raw.created_at || '').getTime()
      return Number.isFinite(t) ? t : 0
    })(),
  }
}

function scoreColor(scoreA: number | null, scoreB: number | null) {
  if (scoreA === null || scoreB === null) return 'rgba(255,255,255,.55)'
  if (scoreA > scoreB) return 'var(--positive)'
  if (scoreA < scoreB) return 'var(--negative)'
  return 'var(--gold)'
}

function pointsFromPartida(
  jogador: PartidaDetalhe['jogadores'][number],
  partida: PartidaDetalhe['partida']
) {
  const kills = toNumber(jogador.kills) ?? 0
  const fk = toNumber(jogador.first_kill) ?? 0
  const adr = toNumber(jogador.adr) ?? 0
  const scoreA = toNumber(partida.resultado_time1) ?? 0
  const scoreB = toNumber(partida.resultado_time2) ?? 0
  const vencedor = scoreA === scoreB ? null : scoreA > scoreB ? 'A' : 'B'

  let adrPts = 5
  if (adr > 100) adrPts = 20
  else if (adr >= 50) adrPts = 10

  const winPts = vencedor && String(jogador.time || '').toUpperCase() === vencedor ? 20 : 10
  return kills + fk + adrPts + winPts
}

function Toast({
  msg,
  ok,
}: {
  msg: string
  ok: boolean
}) {
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 32,
        left: '50%',
        transform: 'translateX(-50%)',
        background: ok ? 'color-mix(in srgb, var(--positive) 15%, transparent)' : 'color-mix(in srgb, var(--negative) 15%, transparent)',
        border: `1px solid ${ok ? 'var(--positive)' : 'var(--negative)'}`,
        borderRadius: 'var(--radius-md)',
        padding: '12px 24px',
        color: ok ? 'var(--positive)' : 'var(--negative)',
        fontFamily: "'Rajdhani',sans-serif",
        fontWeight: 700,
        fontSize: 14,
        zIndex: 200,
        backdropFilter: 'blur(12px)',
      }}
    >
      {msg}
    </div>
  )
}

function SeasonDropdown({
  value,
  options,
  onChange,
  width = 116,
  buttonHeight = 38,
  optionHeight = 36,
  selectedFontSize = 12,
  optionFontSize = 12,
  title,
}: {
  value: string | number
  options: SeasonDropdownOption[]
  onChange: (nextValue: string) => void
  width?: number
  buttonHeight?: number
  optionHeight?: number
  selectedFontSize?: number
  optionFontSize?: number
  title?: string
}) {
  const [open, setOpen] = useState(false)
  const wrapperRef = useRef<HTMLDivElement | null>(null)
  const selected =
    options.find((opt) => String(opt.value) === String(value))?.label ||
    options[0]?.label ||
    ''

  useEffect(() => {
    const onDocMouseDown = (event: MouseEvent) => {
      if (!wrapperRef.current) return
      if (!wrapperRef.current.contains(event.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocMouseDown)
    return () => {
      document.removeEventListener('mousedown', onDocMouseDown)
    }
  }, [])

  return (
    <div ref={wrapperRef} style={{ position: 'relative', width }} title={title}>
      <button
        type='button'
        onClick={() => setOpen((prev) => !prev)}
        style={{
          width: '100%',
          height: buttonHeight,
          display: 'grid',
          gridTemplateColumns: '1fr 34px',
          alignItems: 'center',
          background: 'linear-gradient(180deg, rgba(26,31,58,.94), rgba(20,24,48,.96))',
          border: '1px solid rgba(139,92,246,.62)',
          borderRadius: 'var(--radius-md)',
          color: '#f3f4ff',
          cursor: 'pointer',
          overflow: 'hidden',
          boxShadow: '0 0 0 1px rgba(109,40,217,.18) inset',
        }}
      >
        <span
          style={{
            padding: '0 12px',
            textAlign: 'left',
            fontFamily: "'Rajdhani',sans-serif",
            fontSize: selectedFontSize,
            fontWeight: 800,
            letterSpacing: 0.4,
            textTransform: 'uppercase',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            color: '#f8fafc',
          }}
        >
          {selected}
        </span>
        <span
          style={{
            height: '100%',
            borderLeft: '1px solid rgba(139,92,246,.5)',
            display: 'grid',
            placeItems: 'center',
            color: '#e2e8ff',
            fontSize: 14,
            lineHeight: 1,
          }}
          aria-hidden
        >
          {open ? '▲' : '▼'}
        </span>
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 5px)',
            right: 0,
            width: '100%',
            zIndex: 80,
            background: 'linear-gradient(180deg, rgba(24,30,58,.98), rgba(18,24,48,.98))',
            border: '1px solid rgba(139,92,246,.72)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 14px 30px rgba(3,6,20,.6)',
            overflow: 'hidden',
          }}
        >
          {options.map((opt, idx) => {
            const isSelected = String(opt.value) === String(value)
            return (
              <button
                key={String(opt.value)}
                type='button'
                onClick={() => {
                  onChange(String(opt.value))
                  setOpen(false)
                }}
                style={{
                  width: '100%',
                  height: optionHeight,
                  border: 0,
                  borderBottom:
                    idx < options.length - 1
                      ? '1px solid rgba(255,255,255,.08)'
                      : 'none',
                  background: isSelected ? 'rgba(97,125,181,.35)' : 'transparent',
                  color: '#f8fafc',
                  cursor: 'pointer',
                  textAlign: 'left',
                  padding: '0 12px',
                  fontFamily: "'Rajdhani',sans-serif",
                  fontSize: optionFontSize,
                  fontWeight: 800,
                  letterSpacing: 0.45,
                  textTransform: 'uppercase',
                  lineHeight: 1,
                }}
                onMouseEnter={(e) => {
                  ;(e.currentTarget as HTMLButtonElement).style.background =
                    'rgba(97,125,181,.38)'
                }}
                onMouseLeave={(e) => {
                  ;(e.currentTarget as HTMLButtonElement).style.background =
                    isSelected ? 'rgba(97,125,181,.35)' : 'transparent'
                }}
              >
                {opt.label}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function DetailModal({
  detalhe,
  loading,
  onClose,
}: {
  detalhe: PartidaDetalhe | null
  loading: boolean
  onClose: () => void
}) {
  const [expanded, setExpanded] = useState<string | null>(null)
  const scoreA = toNumber(detalhe?.partida?.resultado_time1)
  const scoreB = toNumber(detalhe?.partida?.resultado_time2)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
  // Remove round de faca/aquecimento: só contam scoreA + scoreB rounds
  const rounds = sanitizeRounds(detalhe?.partida?.rounds, scoreA, scoreB)
  const jogadores = Array.isArray(detalhe?.jogadores) ? detalhe.jogadores : []
  const timeAByField = jogadores.filter((j) => String(j.time || '').toUpperCase() === 'A')
  const timeBByField = jogadores.filter((j) => String(j.time || '').toUpperCase() === 'B')
  const timeA =
    timeAByField.length + timeBByField.length > 0
      ? timeAByField
      : jogadores.filter((j) => Number(j.partida_ganha || 0) > 0)
  const timeB =
    timeAByField.length + timeBByField.length > 0
      ? timeBByField
      : jogadores.filter((j) => Number(j.partida_ganha || 0) <= 0)
  const teamAName = String(detalhe?.partida?.nome_time1 || 'Time A')
  const teamBName = String(detalhe?.partida?.nome_time2 || 'Time B')
  const teamAAvatar = selectTeamAvatar(teamAName, timeA)
  const teamBAvatar = selectTeamAvatar(teamBName, timeB)
  const { probA, probB } = calculateWinProbabilityByLevels(timeA, timeB)
  const durationMin = estimateDurationMinutes(scoreA, scoreB)
  const matchStatus =
    scoreA !== null && scoreB !== null ? 'Finalizado' : scoreA !== null || scoreB !== null ? 'Em andamento' : '-'

  const playerPoints = (j: PartidaDetalhe['jogadores'][number]) => {
    const ptsRaw = toNumber(j.pontos)
    return ptsRaw === null ? pointsFromPartida(j, detalhe?.partida || {}) : ptsRaw
  }

  const renderTeamTable = (
    teamPlayers: PartidaDetalhe['jogadores'],
    accent: string
  ) => {
    const sortedPlayers = [...teamPlayers].sort(
      (a, b) => (playerPoints(b) ?? 0) - (playerPoints(a) ?? 0)
    )
    const cols = '21% 8% 8% 5% 5% 5% 5% 7% 6% 6% 6% 5% 7% 3%'
    const totalRounds = (scoreA ?? 0) + (scoreB ?? 0)
    // Scoreboard estilo TAB: CT = ct-cyan, TR = utility-orange; MVP com estrela dourada
    const mvpPoints = Math.max(...jogadores.map((p) => playerPoints(p) ?? 0))
    const headerStyle = {
      fontSize: 11,
      color: 'var(--ink-faint)',
      letterSpacing: '0.15em',
      fontFamily: 'var(--font-display)',
      fontWeight: 700,
      textTransform: 'uppercase' as const,
      lineHeight: 1.2,
      textAlign: 'center' as const,
      padding: '0 2px',
      minWidth: 0,
    }

    return (
      <div style={{ width: '100%' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: cols,
            alignItems: 'center',
            padding: '6px 2px 8px',
            borderBottom: `2px solid ${accent}`,
            marginBottom: 4,
          }}
        >
          {[
            'JOGADOR',
            'RATING',
            'SWING',
            'K',
            'A',
            'D',
            'DIFF',
            'ADR',
            'KDR',
            'HS%',
            'KAST',
            'FK',
            'PONTOS',
            '',
          ].map((h, idx) => (
            <span
              key={h}
              style={{
                ...headerStyle,
                textAlign: idx === 0 ? 'left' : 'center',
                overflow: 'visible',
              }}
            >
              {h === 'RATING' ? (
                <InfoHeader label="RATING"><RatingExplainer /></InfoHeader>
              ) : h === 'SWING' ? (
                <InfoHeader label="SWING"><SwingExplainer /></InfoHeader>
              ) : (
                h
              )}
            </span>
          ))}
        </div>

        {teamPlayers.length === 0 ? (
          <div
            style={{
              padding: '12px 10px',
              borderRadius: 'var(--radius-md)',
              border: '1px dashed rgba(255,255,255,.16)',
              color: 'var(--ink-muted)',
              fontFamily: "'Rajdhani',sans-serif",
              fontWeight: 700,
              fontSize: 12,
            }}
          >
            Sem jogadores neste time.
          </div>
        ) : (
          sortedPlayers.map((j, idx) => {
            const name = String(j.nome || j.jogadores_id || 'Jogador')
            const level = readPlayerLevel(j)
            const levelColor = levelAccentColor(level)
            const points = playerPoints(j)
            const isMvp = (points ?? 0) > 0 && points === mvpPoints
            const rowKey = `${accent}-${name}-${idx}`
            const isOpen = expanded === rowKey
            const k = toNumber(j.kills) ?? 0
            const d = toNumber(j.mortes) ?? 0
            const diff = k - d
            const rating = mixRating(j, totalRounds)
            const swing = mixSwing(j, totalRounds)
            const hsPct = k > 0 && toNumber(j.hs) !== null && toNumber(j.rounds_played) ? Math.round(((toNumber(j.hs) ?? 0) / k) * 100) : null
            const hasAdvanced = (toNumber(j.rounds_played) ?? 0) > 0
            const groups: Array<{ title: string; items: Array<[string, unknown, string]> }> = [
              ...(true
                ? [
                    {
                      title: 'Rounds com abates',
                      items: [
                        ['1K', j.k1, 'Rounds com 1 abate'],
                        ['2K', j.k2, 'Rounds com 2 abates'],
                        ['3K', j.k3, 'Rounds com 3 abates'],
                        ['4K', j.k4, 'Rounds com 4 abates'],
                        ['ACE', j.k5, 'Rounds com 5 abates'],
                      ] as Array<[string, unknown, string]>,
                    },
                    {
                      title: 'Mira e dano',
                      items: [
                        ['Headshots', j.hs, 'Abates com headshot'],
                        ['Dano total', j.damage, 'Dano causado aos inimigos na partida (o ADR é esse valor ÷ rounds)'],
                      ] as Array<[string, unknown, string]>,
                    },
                    {
                      title: 'Bomba',
                      items: [
                        ['Plantou', j.bombe, 'Bombas plantadas'],
                        ['Desarmou', j.defuse, 'Bombas desarmadas'],
                      ] as Array<[string, unknown, string]>,
                    },
                  ]
                : []),
              {
                title: 'Outros',
                items: [
                  ['Flash assist', j.flash_assist, 'Inimigos cegados que morreram para o time'],
                  ['Multi kill', j.multi_kill, 'Rounds com 2+ abates'],
                  ['Rounds', j.rounds_played || totalRounds, 'Rounds jogados'],
                ],
              },
            ]
            return (
              <div key={rowKey}>
              <div
                className="ma-rank-row"
                onClick={() => setExpanded(isOpen ? null : rowKey)}
                style={{
                  cursor: 'pointer',
                  ['--tier' as string]: accent,
                  display: 'grid',
                  gridTemplateColumns: cols,
                  alignItems: 'center',
                  padding: '8px 2px',
                  borderBottom: '1px solid var(--line)',
                }}
              >
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    minWidth: 0,
                    paddingRight: 4,
                  }}
                >
                  {j.jogador_imagem ? (
                    <img
                      src={j.jogador_imagem}
                      alt={name}
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        objectFit: 'cover',
                        border: `1px solid color-mix(in srgb, ${accent} 40%, transparent)`,
                        flexShrink: 0,
                      }}
                      onError={(e) => {
                        ;(e.target as HTMLImageElement).style.display = 'none'
                      }}
                    />
                  ) : (
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        background: 'rgba(255,255,255,.06)',
                        border: '1px solid var(--line-strong)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: 'var(--ink)',
                        fontSize: 12,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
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
                        letterSpacing: 0.6,
                        padding: '1px 6px',
                        flexShrink: 0,
                        lineHeight: 1.25,
                      }}
                    >
                      LV {level}
                    </span>
                    <span
                      style={{
                        color: 'var(--ink)',
                        fontSize: 15,
                        fontWeight: 700,
                        fontFamily: "'Rajdhani',sans-serif",
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        minWidth: 0,
                      }}
                      title={name}
                    >
                      {isMvp && <span title="MVP" style={{ color: 'var(--gold)', marginRight: 6 }}>★</span>}
                      {name}
                    </span>
                  </div>
                </div>

                <div style={{ textAlign: 'center', minWidth: 0 }}>
                  {rating === null ? (
                    <span style={{ color: 'var(--ink-muted)' }}>-</span>
                  ) : (
                    <>
                      <div style={{ color: ratingColor(rating), fontSize: 15, fontWeight: 800, fontFamily: 'var(--font-mono)' }}>
                        {rating.toFixed(2)}
                      </div>
                      <div style={{ height: 3, margin: '2px auto 0', width: '70%', background: 'rgba(255,255,255,.1)', borderRadius: 2 }}>
                        <div style={{ height: '100%', width: `${Math.min(100, (rating / 2) * 100)}%`, background: ratingColor(rating), borderRadius: 2 }} />
                      </div>
                    </>
                  )}
                </div>
                <div style={{ textAlign: 'center', minWidth: 0 }}>
                  {swing === null ? (
                    <span style={{ color: 'var(--ink-muted)' }}>-</span>
                  ) : (
                    <span
                      title="Swing estimado (ver ⓘ no cabeçalho)"
                      style={{
                        display: 'inline-block',
                        padding: '2px 6px',
                        borderRadius: 'var(--radius-xs)',
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600,
                        fontSize: 13,
                        color: swing >= 0 ? 'var(--positive)' : 'var(--negative)',
                        background: `color-mix(in srgb, ${swing >= 0 ? 'var(--positive)' : 'var(--negative)'} 12%, transparent)`,
                        border: `1px solid color-mix(in srgb, ${swing >= 0 ? 'var(--positive)' : 'var(--negative)'} 40%, transparent)`,
                      }}
                    >
                      {swing >= 0 ? '+' : '−'}{Math.abs(swing).toFixed(1).replace('.', ',')}%
                    </span>
                  )}
                </div>
                {[
                  k,
                  toNumber(j.assistencias),
                  d,
                  diff,
                  toNumber(j.adr),
                  d > 0 ? (k / d).toFixed(2) : k.toFixed(2),
                  hsPct === null ? '-' : `${hsPct}%`,
                  `${toNumber(j.kast) ?? 0}%`,
                  toNumber(j.first_kill),
                  points,
                ].map((v, i) => (
                  <span
                    key={i}
                    style={{
                      color:
                        i === 9
                          ? 'var(--brand)'
                          : i === 3
                            ? diff > 0
                              ? 'var(--positive)'
                              : diff < 0
                                ? 'var(--negative, #ff5c6c)'
                                : 'var(--ink)'
                            : i === 4 && Number(v) >= 100
                              ? 'var(--utility-orange)'
                              : 'var(--ink)',
                      fontSize: 13,
                      fontFamily: i === 9 ? 'var(--font-display)' : 'var(--font-mono)',
                      fontWeight: i === 9 ? 800 : 600,
                      textAlign: 'center',
                      minWidth: 0,
                    }}
                  >
                    {i === 3 && diff > 0 ? `+${diff}` : (v as any) ?? '-'}
                  </span>
                ))}
                <span
                  title={isOpen ? 'Fechar detalhes' : 'Ver detalhes'}
                  style={{
                    justifySelf: 'center',
                    width: 22,
                    height: 22,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    border: '1px solid var(--line-strong)',
                    borderRadius: 4,
                    color: 'var(--ink)',
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  {isOpen ? '×' : '+'}
                </span>
              </div>
              {isOpen && (
                <div
                  style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 10,
                    padding: '10px 8px',
                    background: 'rgba(255,255,255,.03)',
                    borderBottom: '1px solid var(--line)',
                  }}
                >
                  {groups.map((g) => (
                    <div
                      key={g.title}
                      style={{
                        flex: `${g.items.length} 1 0`,
                        minWidth: 140,
                        border: '1px solid var(--line)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '6px 8px',
                      }}
                    >
                      <div style={{ ...headerStyle, fontSize: 10, textAlign: 'left', marginBottom: 6 }}>{g.title}</div>
                      <div style={{ display: 'flex', justifyContent: 'space-around', gap: 8 }}>
                        {g.items.map(([label, val, tip]) => (
                          <div key={label} title={tip} style={{ textAlign: 'center', cursor: 'help' }}>
                            <div style={{ color: 'var(--ink)', fontFamily: 'var(--font-mono)', fontSize: 15, fontWeight: 700 }}>
                              {!hasAdvanced && g.title !== 'Outros' ? '-' : toNumber(val) ?? 0}
                            </div>
                            <div style={{ color: 'var(--ink-muted)', fontSize: 11, fontWeight: 600 }}>{label}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                  {!hasAdvanced && (
                    <div style={{ width: '100%', color: 'var(--ink-muted)', fontSize: 11 }}>
                      "-" = dado não disponível: partida importada antes da atualização.
                    </div>
                  )}
                </div>
              )}
              </div>
            )
          })
        )}
      </div>
    )
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'rgba(0,0,0,.78)',
          backdropFilter: 'blur(6px)',
        }}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Detalhes da partida ${teamAName} x ${teamBName}`}
        style={{
          position: 'relative',
          width: 'min(98vw,1080px)',
          maxHeight: '88vh',
          display: 'flex',
          flexDirection: 'column',
          background: 'var(--bg-panel)',
          border: '1px solid color-mix(in srgb, var(--brand) 35%, var(--line-strong))',
          borderRadius: 'var(--radius-lg)',
          boxShadow: 'var(--elev-1), 0 0 0 1px rgba(0,0,0,.4), var(--glow-brand)',
          boxSizing: 'border-box',
          overflow: 'hidden',
          animation: 'fadeInUp var(--dur-base) var(--ease-snap) both',
        }}
      >
        {/* Acento superior: CT → brand → TR */}
        <div aria-hidden style={{ height: 2, flexShrink: 0, background: 'linear-gradient(90deg, var(--ct-cyan), var(--brand), var(--utility-orange))' }} />

        {/* Barra fixa: não rola junto com o conteúdo */}
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '10px 14px 10px 20px',
            background: 'var(--bg-panel)',
            borderBottom: '1px solid var(--line)',
            boxShadow: scrolled ? '0 8px 18px rgba(0,0,0,.35)' : 'none',
            transition: 'box-shadow var(--dur-base) var(--ease-snap)',
            position: 'relative',
            zIndex: 2,
          }}
        >
          <span className="ma-eyebrow" style={{ flexShrink: 0 }}>
            Partida{detalhe?.partida?.codigo ? ` · ${detalhe.partida.codigo}` : ''}{detalhe?.partida?.mapa ? ` · ${String(detalhe.partida.mapa).replace(/^de_/i, '')}` : ''}
          </span>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              fontFamily: 'var(--font-ui)',
              fontWeight: 700,
              fontSize: 15,
              opacity: scrolled ? 1 : 0,
              transform: scrolled ? 'none' : 'translateY(-4px)',
              transition: 'opacity var(--dur-base) var(--ease-snap), transform var(--dur-base) var(--ease-snap)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
            }}
            aria-hidden={!scrolled}
          >
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--ink)' }}>{teamAName}</span>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--ct-cyan)' }}>{scoreA ?? '-'}</span>
            <span style={{ color: 'var(--ink-faint)', fontSize: 12 }}>×</span>
            <span style={{ fontFamily: 'var(--font-display)', fontWeight: 800, color: 'var(--utility-orange)' }}>{scoreB ?? '-'}</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--ink)' }}>{teamBName}</span>
          </div>
          <button
            onClick={onClose}
            aria-label="Fechar detalhes da partida"
            title="Fechar (Esc)"
            className="ma-btn ma-btn--icon"
            style={{ width: 36, height: 36, fontSize: 22, lineHeight: 1, flexShrink: 0 }}
          >
            ×
          </button>
        </div>

        <div
          onScroll={(e) => setScrolled((e.currentTarget as HTMLDivElement).scrollTop > 40)}
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '18px 16px 20px 20px',
            boxSizing: 'border-box',
            scrollbarGutter: 'stable',
          }}
        >
          {loading ? (
            <div
              style={{
                padding: 40,
                textAlign: 'center',
                color: 'var(--ink-muted)',
                fontFamily: "'Rajdhani',sans-serif",
              }}
            >
              Carregando detalhes da partida...
            </div>
          ) : !detalhe ? (
            <div
              style={{
                padding: 40,
                textAlign: 'center',
                color: 'var(--ink-muted)',
                fontFamily: "'Rajdhani',sans-serif",
              }}
            >
              Não foi possível carregar os detalhes.
            </div>
          ) : (
            <>
            <div
              style={{
                marginBottom: 18,
                border: '1px solid var(--line)',
                borderRadius: 'var(--radius-lg)',
                overflow: 'hidden',
                background: 'rgba(255,255,255,.02)',
              }}
            >
              <div
                style={{
                  position: 'relative',
                  padding: '16px 16px 14px',
                  borderBottom: '1px solid var(--line)',
                  background:
                    'linear-gradient(135deg, color-mix(in srgb, var(--ct-cyan) 12%, transparent) 0%, rgba(111,66,193,.08) 45%, rgba(34,197,94,.08) 100%)',
                }}
              >
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage:
                      'linear-gradient(rgba(255,255,255,.03) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.03) 1px, transparent 1px)',
                    backgroundSize: '30px 30px',
                    pointerEvents: 'none',
                  }}
                />
                <div
                  style={{
                    position: 'relative',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    flexWrap: 'wrap',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      flex: '1 1 260px',
                      minWidth: 220,
                    }}
                  >
                    <div
                      style={{
                        width: 50,
                        height: 50,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        border: '1px solid color-mix(in srgb, var(--ct-cyan) 42%, transparent)',
                        background: 'rgba(0,0,0,.24)',
                        flexShrink: 0,
                      }}
                    >
                      {teamAAvatar ? (
                        <img
                          src={teamAAvatar}
                          alt={teamAName}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--ink)',
                            fontSize: 18,
                            fontFamily: "'Orbitron',monospace",
                            fontWeight: 700,
                          }}
                        >
                          {teamAName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: 11,
                          letterSpacing: 1.4,
                          color: 'var(--ink-muted)',
                          fontFamily: "'Rajdhani',sans-serif",
                          fontWeight: 700,
                        }}
                      >
                        TIME A
                      </div>
                      <div
                        style={{
                          fontFamily: "'Rajdhani',sans-serif",
                          fontSize: 34,
                          color: 'var(--ink)',
                          fontWeight: 800,
                          lineHeight: 1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        <span style={{ color: 'var(--ct-cyan)', marginRight: 8 }}>{scoreA ?? '-'}</span>
                        {teamAName}
                      </div>
                    </div>
                  </div>

                  <div
                    style={{
                      fontFamily: "'Orbitron',monospace",
                      fontSize: 20,
                      color: 'rgba(255,255,255,.92)',
                      letterSpacing: 1.2,
                      fontWeight: 700,
                      padding: '0 4px',
                    }}
                  >
                    VS
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-end',
                      gap: 10,
                      flex: '1 1 260px',
                      minWidth: 220,
                    }}
                  >
                    <div style={{ minWidth: 0, textAlign: 'right' }}>
                      <div
                        style={{
                          fontSize: 11,
                          letterSpacing: 1.4,
                          color: 'var(--ink-muted)',
                          fontFamily: "'Rajdhani',sans-serif",
                          fontWeight: 700,
                        }}
                      >
                        TIME B
                      </div>
                      <div
                        style={{
                          fontFamily: "'Rajdhani',sans-serif",
                          fontSize: 34,
                          color: 'var(--ink)',
                          fontWeight: 800,
                          lineHeight: 1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                      >
                        <span style={{ color: 'var(--utility-orange)', marginRight: 8 }}>{scoreB ?? '-'}</span>
                        {teamBName}
                      </div>
                    </div>
                    <div
                      style={{
                        width: 50,
                        height: 50,
                        borderRadius: '50%',
                        overflow: 'hidden',
                        border: '1px solid color-mix(in srgb, var(--positive) 42%, transparent)',
                        background: 'rgba(0,0,0,.24)',
                        flexShrink: 0,
                      }}
                    >
                      {teamBAvatar ? (
                        <img
                          src={teamBAvatar}
                          alt={teamBName}
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <div
                          style={{
                            width: '100%',
                            height: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: 'var(--ink)',
                            fontSize: 18,
                            fontFamily: "'Orbitron',monospace",
                            fontWeight: 700,
                          }}
                        >
                          {teamBName.slice(0, 1).toUpperCase()}
                        </div>
                      )}
                    </div>
                  </div>

                </div>
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(4, minmax(150px, 1fr))',
                  gap: 10,
                }}
              >
                {[
                  { label: 'DATA', value: normalizeDateTime(detalhe.partida.data || detalhe.partida.created_at) },
                  { label: 'DURAÇÃO', value: durationMin ? `${durationMin} minutos` : '-' },
                  { label: 'ID DA PARTIDA', value: detalhe.partida.codigo ? String(detalhe.partida.codigo) : '-' },
                  { label: 'MAPA', value: String(detalhe.partida.mapa || '-') },
                  { label: 'TIPO', value: 'Competitivo' },
                  { label: 'STATUS', value: matchStatus },
                  {
                    label: 'PARTIDA NA GC',
                    value: 'Abrir na GamersClub ↗',
                    href: detalhe.partida.codigo
                      ? `https://gamersclub.com.br/lobby/match/${detalhe.partida.codigo}`
                      : undefined,
                  },
                  { label: 'DOWNLOAD', value: 'Demo indisponível' },
                ].map((item: { label: string; value: string; href?: string }) => (
                  <div
                    key={item.label}
                    style={{
                      border: '1px solid var(--line)',
                      borderRadius: 'var(--radius-md)',
                      background: 'rgba(255,255,255,.01)',
                      padding: '8px 10px',
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        fontSize: 11,
                        color: 'var(--ink-muted)',
                        letterSpacing: 1.1,
                        textTransform: 'uppercase',
                        fontFamily: "'Rajdhani',sans-serif",
                        fontWeight: 700,
                        marginBottom: 4,
                      }}
                    >
                      {item.label}
                    </div>
                    {item.href ? (
                      <a
                        href={item.href}
                        target='_blank'
                        rel='noopener noreferrer'
                        style={{
                          display: 'block',
                          color: 'var(--ct-cyan)',
                          fontSize: 15,
                          fontFamily: "'Rajdhani',sans-serif",
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          textDecoration: 'none',
                        }}
                        title={item.href}
                      >
                        {item.value}
                      </a>
                    ) : (
                      <div
                        style={{
                          color: 'var(--ink)',
                          fontSize: 15,
                          fontFamily: "'Rajdhani',sans-serif",
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={item.value}
                      >
                        {item.value}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div
              style={{
                border: '1px solid var(--line)',
                background: 'rgba(255,255,255,.02)',
                borderRadius: 'var(--radius-md)',
                padding: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginBottom: 10,
                }}
              >
                <div
                  style={{
                    fontFamily: "'Rajdhani',sans-serif",
                    fontSize: 34,
                    fontWeight: 800,
                    color: 'var(--ink)',
                    lineHeight: 1,
                    letterSpacing: 0.4,
                  }}
                >
                  <span style={{ color: 'var(--ct-cyan)', marginRight: 8 }}>{scoreA ?? '-'}</span>
                  {teamAName}
                </div>
                <div style={{ flex: '1 1 260px', minWidth: 220, maxWidth: 360 }}>
                  <div
                    style={{
                      textAlign: 'right',
                      fontSize: 11,
                      color: 'var(--ink-muted)',
                      letterSpacing: 0.8,
                      textTransform: 'uppercase',
                      fontFamily: "'Rajdhani',sans-serif",
                      fontWeight: 700,
                      marginBottom: 4,
                    }}
                  >
                    Probabilidade de vitória: {probA}%
                  </div>
                  <div
                    style={{
                      height: 4,
                      borderRadius: 'var(--radius-full)',
                      background: 'rgba(255,255,255,.12)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${probA}%`,
                        height: '100%',
                        background: 'var(--ct-cyan)',
                      }}
                    />
                  </div>
                </div>
              </div>
              {renderTeamTable(timeA, 'var(--ct-cyan)')}
            </div>

            <div style={{ height: 12 }} />
            {rounds.length > 0 && <RoundTimeline rounds={rounds} nameA={teamAName} nameB={teamBName} />}

            <div
              style={{
                border: '1px solid var(--line)',
                background: 'rgba(255,255,255,.02)',
                borderRadius: 'var(--radius-md)',
                padding: 12,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-end',
                  gap: 12,
                  flexWrap: 'wrap',
                  marginBottom: 10,
                }}
              >
                <div
                  style={{
                    fontFamily: "'Rajdhani',sans-serif",
                    fontSize: 34,
                    fontWeight: 800,
                    color: 'var(--ink)',
                    lineHeight: 1,
                    letterSpacing: 0.4,
                  }}
                >
                  <span style={{ color: 'var(--positive)', marginRight: 8 }}>{scoreB ?? '-'}</span>
                  {teamBName}
                </div>
                <div style={{ flex: '1 1 260px', minWidth: 220, maxWidth: 360 }}>
                  <div
                    style={{
                      textAlign: 'right',
                      fontSize: 11,
                      color: 'var(--ink-muted)',
                      letterSpacing: 0.8,
                      textTransform: 'uppercase',
                      fontFamily: "'Rajdhani',sans-serif",
                      fontWeight: 700,
                      marginBottom: 4,
                    }}
                  >
                    Probabilidade de vitória: {probB}%
                  </div>
                  <div
                    style={{
                      height: 4,
                      borderRadius: 'var(--radius-full)',
                      background: 'rgba(255,255,255,.12)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${probB}%`,
                        height: '100%',
                        background: 'var(--positive)',
                      }}
                    />
                  </div>
                </div>
              </div>
              {renderTeamTable(timeB, 'var(--utility-orange)')}
            </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Partidas Page ────────────────────────────────────────────────────────────
export function PartidasPage({ setPage }: { setPage: (p: any) => void }) {
  const { isAdmin } = useAuth()
  const [seasonId, setSeasonId] = useState<number>(CURRENT_SEASON_ID)
  const [search, setSearch] = useState('')
  const [deleting, setDeleting] = useState<number | null>(null)
  const [toast, setToast] = useState<{ msg: string; ok: boolean } | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detalhe, setDetalhe] = useState<PartidaDetalhe | null>(null)

  const showToast = (msg: string, ok = true) => {
    setToast({ msg, ok })
    setTimeout(() => setToast(null), 2500)
  }

  const {
    data: partidas = [],
    isPending: loading,
    refetch: load,
  } = useQuery({
    queryKey: ['partidas', seasonId],
    queryFn: async () => {
      try {
        const data = await api.listarPartidas(undefined, { seasonId })
        const list = Array.isArray(data) ? data : []
        return list.map((p) => normalizePartida(p as PartidaRaw))
      } catch {
        return [] as Partida[]
      }
    },
  })

  const del = async (id: number) => {
    if (!confirm('Excluir esta partida e recalcular o ranking?')) return
    setDeleting(id)
    try {
      await api.deletarPartida(id)
      showToast('Partida excluída e ranking recalculado.')
      await load()
    } catch (err: any) {
      showToast(err.message || 'Erro ao excluir', false)
    } finally {
      setDeleting(null)
    }
  }

  const openDetails = async (codigo: string) => {
    if (!String(codigo).trim() || String(codigo) === '-') {
      showToast('Partida sem código para consulta de detalhes.', false)
      return
    }
    setDetailOpen(true)
    setDetailLoading(true)
    setDetalhe(null)
    try {
      const res = await api.detalhesPartida(codigo)
      const partida = res?.partida ?? res?.resultados?.partida ?? {}
      const jogadores = Array.isArray(res?.jogadores)
        ? res.jogadores
        : Array.isArray(res?.resultados?.jogadores)
        ? res.resultados.jogadores
        : []
      setDetalhe({ partida, jogadores })
    } catch {
      setDetalhe(null)
    } finally {
      setDetailLoading(false)
    }
  }

  useEffect(() => {
    const codigo = localStorage.getItem(DASHBOARD_OPEN_PARTIDA_CODE_KEY)
    if (!codigo) return
    localStorage.removeItem(DASHBOARD_OPEN_PARTIDA_CODE_KEY)
    openDetails(codigo).catch(() => {})
  }, [])

  const filtered = useMemo(
    () =>
      partidas
        .filter(
          (p) =>
            p.codigo.includes(search) ||
            p.mapa.toLowerCase().includes(search.toLowerCase()) ||
            p.timeA.toLowerCase().includes(search.toLowerCase()) ||
            p.timeB.toLowerCase().includes(search.toLowerCase())
        )
        .sort((a, b) => b.ts - a.ts || b.id - a.id),
    [partidas, search]
  )

  const PAGE_SIZE = 20
  const [listPage, setListPage] = useState(1)
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(listPage, totalPages)
  const paginated = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  )

  useEffect(() => {
    setListPage(1)
  }, [search, seasonId])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        className="ma-hero"
        style={{
          position: 'relative',
          overflow: 'visible',
          background: 'var(--bg-panel)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px 28px',
        }}
      >
        <div className="ma-hero__grid" />
        <div className="ma-hero__vignette" />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 'var(--radius-lg)',
            backgroundImage:
              'linear-gradient(color-mix(in srgb, var(--utility-orange) 3%, transparent) 1px,transparent 1px),linear-gradient(90deg,color-mix(in srgb, var(--utility-orange) 3%, transparent) 1px,transparent 1px)',
            backgroundSize: '44px 44px',
            pointerEvents: 'none',
          }}
        />

        <div
          style={{
            position: 'relative',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 14,
            flexWrap: 'wrap',
          }}
        >
          <div>
            <div className="ma-eyebrow" style={{ marginBottom: 8 }}>
              Histórico
            </div>
            <h1 className="ma-title" style={{ fontSize: 'clamp(20px,3vw,26px)', margin: 0, lineHeight: 1.1 }}>
              PARTIDAS <span className="kw">IMPORTADAS</span>
            </h1>
            <div
              style={{
                fontSize: 13,
                color: 'var(--ink-muted)',
                marginTop: 5,
                fontFamily: "'Rajdhani',sans-serif",
              }}
            >
              {partidas.length} partidas registradas
            </div>
          </div>

          <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
            <SeasonDropdown
              value={seasonId}
              onChange={(nextValue) => setSeasonId(parseSeasonId(nextValue))}
              options={SEASON_OPTIONS.map((season) => ({ value: season.id, label: season.label }))}
              width={135}
              buttonHeight={38}
              optionHeight={36}
              selectedFontSize={12}
              optionFontSize={12}
              title='Filtro de temporada de partidas'
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder='Buscar código, mapa ou time...'
              style={{
                background: 'rgba(255,255,255,.05)',
                borderWidth: 1,
                borderStyle: 'solid',
                borderColor: 'var(--line-strong)',
                borderRadius: 'var(--radius-md)',
                padding: '8px 14px',
                color: 'var(--ink)',
                fontSize: 13,
                fontFamily: "'Rajdhani',sans-serif",
                outline: 'none',
                width: 240,
              }}
              onFocus={(e) => (e.target.style.borderColor = 'color-mix(in srgb, var(--utility-orange) 50%, transparent)')}
              onBlur={(e) => (e.target.style.borderColor = 'rgba(255,255,255,.12)')}
            />
            {isAdmin && (
              <Btn onClick={() => setPage('importar')} color='var(--utility-orange)'>
                + IMPORTAR
              </Btn>
            )}
          </div>
        </div>
      </div>

      {loading ? (
        <div
          style={{
            textAlign: 'center',
            padding: 60,
            color: 'var(--ink-muted)',
            fontFamily: "'Rajdhani',sans-serif",
          }}
        >
          Carregando partidas...
        </div>
      ) : filtered.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: 60,
            color: 'rgba(255,255,255,.2)',
            fontFamily: "'Rajdhani',sans-serif",
          }}
        >
          Nenhuma partida encontrada.
        </div>
      ) : (
        <Card title='Consulta de Partidas' titleStyle={{ paddingLeft: 5, marginTop: 2 }}>
          <div style={{ overflowX: 'auto' }}>
            <div style={{ minWidth: 980 }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns:
                    'minmax(90px,110px) minmax(70px,90px) minmax(180px,1fr) minmax(180px,1fr) minmax(90px,110px) minmax(100px,110px) minmax(90px,110px)',
                  gap: 8,
                  padding: '6px 12px',
                  marginBottom: 4,
                }}
              >
                {['CÓDIGO', 'MAPA', 'TIME A', 'TIME B', 'PLACAR', 'DATA', 'AÇÃO'].map((h) => (
                  <span
                    key={h}
                    style={{
                      fontSize: 14,
                      color: 'rgba(255,255,255,.25)',
                      letterSpacing: 1.5,
                      fontFamily: "'Rajdhani',sans-serif",
                      fontWeight: 700,
                    }}
                  >
                    {h}
                  </span>
                ))}
              </div>

              {paginated.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      'minmax(90px,110px) minmax(70px,90px) minmax(180px,1fr) minmax(180px,1fr) minmax(90px,110px) minmax(100px,110px) minmax(90px,110px)',
                    gap: 8,
                    padding: '10px 12px',
                    borderRadius: 'var(--radius-md)',
                    marginBottom: 4,
                    background: 'rgba(255,255,255,.025)',
                    border: '1px solid var(--line)',
                    alignItems: 'center',
                    transition: 'background .2s',
                  }}
                  onMouseEnter={(e) => {
                    ;(e.currentTarget as HTMLElement).style.background =
                      'rgba(255,255,255,.05)'
                  }}
                  onMouseLeave={(e) => {
                    ;(e.currentTarget as HTMLElement).style.background =
                      'rgba(255,255,255,.025)'
                  }}
                >
                  <span
                    style={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 13,
                      fontWeight: 600,
                      color: 'var(--ink-muted)',
                    }}
                  >
                    {p.codigo}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: 'var(--ink)',
                      fontFamily: "'Rajdhani',sans-serif",
                    }}
                  >
                    {p.mapa}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: 'var(--ink-muted)',
                      fontFamily: "'Rajdhani',sans-serif",
                    }}
                  >
                    {p.timeA}
                  </span>
                  <span
                    style={{
                      fontSize: 12,
                      color: 'rgb(255, 255, 255)',
                      fontFamily: "'Rajdhani',sans-serif",
                    }}
                  >
                    {p.timeB}
                  </span>
                  <span
                    style={{
                      fontFamily: "'Orbitron',monospace",
                      fontSize: 12,
                      color: scoreColor(p.scoreA, p.scoreB),
                      fontWeight: 700,
                    }}
                  >
                    {p.scoreA !== null && p.scoreB !== null
                      ? `${p.scoreA} × ${p.scoreB}`
                      : '-'}
                  </span>
                  <span
                    style={{
                      fontSize: 14,
                      color: 'var(--ink-muted)',
                      fontFamily: "'Rajdhani',sans-serif",
                    }}
                  >
                    {p.data}
                  </span>

                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button
                      onClick={() => openDetails(p.codigo)}
                      style={{
                        background: 'color-mix(in srgb, var(--ct-cyan) 12%, transparent)',
                        border: '1px solid color-mix(in srgb, var(--ct-cyan) 30%, transparent)',
                        color: 'var(--ct-cyan)',
                        borderRadius: 'var(--radius-sm)',
                        padding: '5px 10px',
                        fontSize: 11,
                        fontWeight: 700,
                        cursor: 'pointer',
                        fontFamily: "'Rajdhani',sans-serif",
                        letterSpacing: 1,
                      }}
                    >
                      DETALHES
                    </button>
                    {isAdmin && (
                      <button
                        onClick={() => del(p.id)}
                        disabled={deleting === p.id}
                        style={{
                          background: 'color-mix(in srgb, var(--negative) 10%, transparent)',
                          border: '1px solid color-mix(in srgb, var(--negative) 30%, transparent)',
                          color: 'var(--negative)',
                          borderRadius: 'var(--radius-sm)',
                          width: 28,
                          height: 26,
                          cursor: deleting === p.id ? 'not-allowed' : 'pointer',
                          opacity: deleting === p.id ? 0.6 : 1,
                        }}
                      >
                        {deleting === p.id ? '…' : '✕'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {totalPages > 1 && (
            <div
              style={{
                display: 'flex',
                justifyContent: 'center',
                alignItems: 'center',
                gap: 10,
                padding: '14px 0 6px',
              }}
            >
              <button
                onClick={() => setListPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1}
                style={{
                  background: 'color-mix(in srgb, var(--utility-orange) 10%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--utility-orange) 30%, transparent)',
                  color: 'var(--utility-orange)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '6px 14px',
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: "'Rajdhani',sans-serif",
                  letterSpacing: 1,
                  cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
                  opacity: currentPage <= 1 ? 0.4 : 1,
                }}
              >
                ← ANTERIOR
              </button>
              <span
                style={{
                  fontSize: 12,
                  color: 'var(--ink-muted)',
                  fontFamily: "'Orbitron',monospace",
                  fontWeight: 700,
                }}
              >
                {currentPage} / {totalPages}
              </span>
              <button
                onClick={() => setListPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage >= totalPages}
                style={{
                  background: 'color-mix(in srgb, var(--utility-orange) 10%, transparent)',
                  border: '1px solid color-mix(in srgb, var(--utility-orange) 30%, transparent)',
                  color: 'var(--utility-orange)',
                  borderRadius: 'var(--radius-sm)',
                  padding: '6px 14px',
                  fontSize: 11,
                  fontWeight: 700,
                  fontFamily: "'Rajdhani',sans-serif",
                  letterSpacing: 1,
                  cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer',
                  opacity: currentPage >= totalPages ? 0.4 : 1,
                }}
              >
                PRÓXIMA →
              </button>
            </div>
          )}
        </Card>
      )}

      {detailOpen && (
        <DetailModal
          detalhe={detalhe}
          loading={detailLoading}
          onClose={() => {
            setDetailOpen(false)
            setDetalhe(null)
          }}
        />
      )}

      {toast && <Toast msg={toast.msg} ok={toast.ok} />}
    </div>
  )
}

// ─── Importar Page ────────────────────────────────────────────────────────────
export function ImportarPage() {
  const { isAdmin, refreshGold } = useAuth()
  const [json, setJson] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; msg: string } | null>(null)

  const submit = async () => {
    if (!json.trim()) {
      setResult({ ok: false, msg: 'Cole o JSON da partida antes de importar.' })
      return
    }

    let payload
    try {
      payload = JSON.parse(json)
    } catch {
      setResult({ ok: false, msg: 'JSON inválido. Verifique o conteúdo copiado.' })
      return
    }

    setLoading(true)
    setResult(null)
    try {
      const data = await api.importarJson(payload)
      setResult({ ok: true, msg: data?.mensagem || 'Partida importada com sucesso!' })
      setJson('')
      await refreshGold().catch(() => {})
    } catch (err: any) {
      setResult({ ok: false, msg: err.message || 'Erro ao importar partida.' })
    } finally {
      setLoading(false)
    }
  }

  if (!isAdmin)
    return (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          height: '50vh',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div
          style={{
            fontFamily: "'Orbitron',monospace",
            fontSize: 18,
            color: 'rgba(255,255,255,.15)',
            letterSpacing: 4,
          }}
        >
          ACESSO NEGADO
        </div>
        <div
          style={{
            fontSize: 13,
            color: 'var(--ink-muted)',
            fontFamily: "'Rajdhani',sans-serif",
          }}
        >
          Apenas administradores podem importar partidas.
        </div>
      </div>
    )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 920 }}>
      <div
        style={{
          background: 'linear-gradient(135deg,color-mix(in srgb, var(--ct-cyan) 8%, transparent),color-mix(in srgb, var(--brand) 6%, transparent))',
          border: '1px solid color-mix(in srgb, var(--ct-cyan) 20%, transparent)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px 28px',
        }}
      >
        <div
          style={{
            fontSize: 11,
            color: 'color-mix(in srgb, var(--ct-cyan) 70%, transparent)',
            letterSpacing: 3,
            textTransform: 'uppercase',
            marginBottom: 6,
            fontFamily: "'Rajdhani',sans-serif",
            fontWeight: 700,
          }}
        >
          ⬆ Admin
        </div>
        <h1
          style={{
            fontFamily: "'Orbitron',monospace",
            fontSize: 22,
            fontWeight: 900,
            color: 'var(--ink)',
            margin: 0,
            letterSpacing: 2,
          }}
        >
          IMPORTAR <span style={{ color: 'var(--ct-cyan)' }}>PARTIDA</span>
        </h1>
        <p
          style={{
            fontSize: 13,
            color: 'var(--ink-muted)',
            marginTop: 8,
            fontFamily: "'Rajdhani',sans-serif",
            lineHeight: 1.6,
          }}
        >
          Cole o JSON capturado pela aba <strong style={{ color: 'var(--ink)' }}>Network</strong>
          {' '}do DevTools na página de partida da GamersClub.
        </p>
        <div className='ma-badge ma-badge--t3' style={{ marginTop: 12 }}>
          Destino: Temporada {CURRENT_SEASON_ID}
        </div>
      </div>

      <Card title='Como Capturar o JSON' titleStyle={{ paddingLeft: 5, marginTop: 2 }}>
        <ol style={{ display: 'flex', flexDirection: 'column', gap: 3, paddingLeft: 10 }}>
          {[
            'Acesse a página da partida na GamersClub',
            'adicione o "/1" na frente da url da partida',
            'Exemplo: https://gamersclub.com.br/lobby/match/12345678/1',
            'Copie todos os dados e cole no campo abaixo, depois clique em Importar',
          ].map((step, i) => (
            <li
              key={i}
              style={{
                fontSize: 13,
                color: 'var(--ink-muted)',
                fontFamily: "'Rajdhani',sans-serif",
                lineHeight: 1.5,
              }}
            >
              <span style={{ color: 'var(--ct-cyan)', fontWeight: 700 }}>Passo {i + 1}:</span>{' '}
              {step}
            </li>
          ))}
        </ol>
      </Card>

      <Card title='JSON da Partida' titleStyle={{ paddingLeft: 5, marginTop: 2 }}>
        <textarea
          value={json}
          onChange={(e) => setJson(e.target.value)}
          placeholder='{"id": 12345678, "jogos": { "players": [...] }, ...}'
          rows={12}
          style={{
            width: '100%',
            background: 'rgba(0,0,0,.3)',
            borderWidth: 1,
            borderStyle: 'solid',
            borderColor: 'var(--line)',
            borderRadius: 'var(--radius-md)',
            padding: '14px 16px',
            color: 'var(--ink)',
            fontSize: 12,
            fontFamily: 'monospace',
            resize: 'vertical',
            outline: 'none',
            lineHeight: 1.6,
            marginBottom: 14,
          }}
          onFocus={(e) => (e.target.style.borderColor = 'color-mix(in srgb, var(--ct-cyan) 40%, transparent)')}
          onBlur={(e) => (e.target.style.borderColor = 'rgba(255,255,255,.1)')}
        />

        {result && (
          <div
            style={{
              marginBottom: 14,
              padding: '12px 16px',
              borderRadius: 'var(--radius-md)',
              background: result.ok ? 'color-mix(in srgb, var(--positive) 8%, transparent)' : 'color-mix(in srgb, var(--negative) 8%, transparent)',
              border: `1px solid color-mix(in srgb, ${result.ok ? 'var(--positive)' : 'var(--negative)'} 27%, transparent)`,
              color: result.ok ? 'var(--positive)' : 'var(--negative)',
              fontSize: 13,
              fontFamily: "'Rajdhani',sans-serif",
              fontWeight: 600,
            }}
          >
            {result.ok ? '✓ ' : '✕ '}
            {result.msg}
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Btn onClick={submit} disabled={loading || !json.trim()} color='var(--ct-cyan)' size='lg'>
            {loading ? 'IMPORTANDO...' : 'IMPORTAR PARTIDA'}
          </Btn>
          <Btn
            onClick={() => {
              setJson('')
              setResult(null)
            }}
            variant='outline'
            color='var(--negative)'
            size='lg'
          >
            LIMPAR
          </Btn>
        </div>
      </Card>
    </div>
  )
}
