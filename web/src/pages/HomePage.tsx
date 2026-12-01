import { useEffect, useMemo, useRef, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { sanitizeRounds } from '@/lib/rounds'
import { Eyebrow, KillFeed, KillEvent, RollingNumber, ScrambleText, Skeleton, TiltCard } from '@/components/t3'

/** Banner "Nova temporada" em gold por 7 dias a partir do lançamento da T3 */
const T3_LAUNCH = new Date('2026-11-23T00:00:00-03:00').getTime()
const isNewSeasonWindow = () => Date.now() - T3_LAUNCH < 7 * 24 * 60 * 60 * 1000
import { Card, trackSpotlight } from '@/components/ui/Card'
import { PlayerAvatar } from '@/components/ui/PlayerAvatar'
import { useAuth } from '@/hooks/useAuth'
import { prefersReducedMotion, useAnimIn, useCounter } from '@/hooks/useCounter'
import * as api from '@/services/api'
import { CURRENT_SEASON_ID } from '@/config/season'

interface Jogador {
  id: number
  nome: string
  kills?: string
  pontos?: string
  qtd_partidas?: string
  gold?: number | string
  imagem?: string
}

interface Partida {
  id: number
  codigo?: number
  mapa?: string
  created_at?: string
  data?: string
  nome_time1?: string
  nome_time2?: string
  time_a?: string
  time_b?: string
  score_time_1?: number | string
  score_time_2?: number | string
  resultado_time1?: number | string
  resultado_time2?: number | string
  partida_ganha?: boolean | number | string
  rounds?: Array<{ w?: string; side?: string; mode?: string; alive?: number }> | null
}

type AlbumFigurinha = {
  possui?: boolean
  raridade?: string
}

type HomeStat = {
  label: string
  value: number
  suffix: '' | 'K' | '%'
  icon: string
  color: string
  sub: string
}

type MapStat = {
  name: string
  matches: number
  winRate: number
  color: string
  image: string
  /** rounds vencidos por lado, somados de todas as partidas do mapa que têm rounds salvos */
  ctRounds: number
  trRounds: number
  matchesWithRounds: number
}

type RankingEntry = {
  pos: number
  id: number
  name: string
  pts: number
  avatar: string
  color: string
  online: boolean
  imagem?: string
}

type RecentEntry = {
  map: string
  result: string
  resultTone: 'win-a' | 'win-b' | 'draw' | 'na'
  teamA: string
  teamB: string
  date: string
}

type OnlinePlayer = {
  id: number
  nome: string
  imagem?: string
  lastSeen?: string
}

const MAP_COLORS = ['var(--utility-orange)'] // T3: % de pick de mapa = utility-orange
const RANK_COLORS = ['var(--gold)', 'var(--rarity-normal)', 'var(--utility-orange)', 'var(--brand)', 'var(--brand)'] // ouro, prata, bronze

function fmtInt(n: number) {
  return Number.isFinite(n) ? n.toLocaleString('pt-BR') : '0'
}

function toNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const n = Number(String(value).replace(',', '.').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : null
}

function parseMatchTs(value?: string) {
  if (!value) return 0
  const raw = String(value).trim()
  if (!raw) return 0
  const direct = new Date(raw).getTime()
  if (Number.isFinite(direct)) return direct

  const m = raw.match(
    /^(\d{2})\/(\d{2})\/(\d{4})(?:[ ,T](\d{2}):(\d{2})(?::(\d{2}))?)?$/
  )
  if (m) {
    const day = Number(m[1])
    const month = Number(m[2]) - 1
    const year = Number(m[3])
    const hour = Number(m[4] || 0)
    const min = Number(m[5] || 0)
    const sec = Number(m[6] || 0)
    const parsed = new Date(year, month, day, hour, min, sec).getTime()
    return Number.isFinite(parsed) ? parsed : 0
  }

  return 0
}

function readMatchDateField(p: Partida): string {
  const raw = String(p.created_at || p.data || '').trim()
  if (!raw) return ''
  return raw
}

function formatMatchDate(value?: string) {
  const ts = parseMatchTs(value)
  if (!ts) return '-'
  return new Date(ts).toLocaleDateString('pt-BR')
}

function readScoreA(p: Partida): number | null {
  return toNumber(p.score_time_1 ?? p.resultado_time1)
}

function readScoreB(p: Partida): number | null {
  return toNumber(p.score_time_2 ?? p.resultado_time2)
}

function readTeamA(p: Partida): string {
  const row = p as any
  return String(row.nome_time1 || row.nome_time_1 || row.time_a || row.timeA || 'Time')
}

function readTeamB(p: Partida): string {
  const row = p as any
  return String(row.nome_time2 || row.nome_time_2 || row.time_b || row.timeB || 'Time')
}

function mapImage(name: string) {
  const n = name.toLowerCase()
  if (n.includes('ancient')) return '/uploads/mapas/de_ancient.png'
  if (n.includes('anubis')) return '/uploads/mapas/de_anubis.png'
  if (n.includes('cache')) return '/uploads/mapas/de_cache.png'
  if (n.includes('dust2') || n.includes('dust_2') || n.includes('dust')) return '/uploads/mapas/de_dust2.png'
  if (n.includes('inferno')) return '/uploads/mapas/de_inferno.png'
  if (n.includes('mirage')) return '/uploads/mapas/de_mirage.png'
  if (n.includes('nuke')) return '/uploads/mapas/de_nuke.png'
  if (n.includes('overpass')) return '/uploads/mapas/de_overpass.png'
  return '/uploads/mapas/de_ancient.png'
}

function relativeDate(value?: string) {
  if (!value) return '-'
  const ts = new Date(value).getTime()
  if (!Number.isFinite(ts)) return '-'
  const now = Date.now()
  const days = Math.floor((now - ts) / (24 * 60 * 60 * 1000))
  if (days <= 0) return 'hoje'
  if (days === 1) return 'ontem'
  if (days < 7) return `${days}d`
  return new Date(ts).toLocaleDateString('pt-BR')
}

function HomeStatCard({ stat, delay }: { stat: HomeStat; delay: number }) {
  const ready = useAnimIn(delay)
  const scaled = stat.suffix === 'K' ? Math.round((stat.value / 1000) * 10) : stat.value
  const val = useCounter(scaled, ready)
  const display =
    stat.suffix === 'K' ? `${(val / 10).toFixed(1)}K` : stat.suffix === '%' ? `${val}%` : fmtInt(val)
  // Número em ink; só Gold usa gold. Barra de 2px na cor do papel; progresso real quando houver (álbum).
  const isGold = stat.color === 'var(--gold)'
  return (
    <div className="ma-card ma-chamfer ma-stat-card" onMouseMove={trackSpotlight}
      style={{ ['--role' as string]: stat.color, opacity: ready ? 1 : 0, transition: 'opacity var(--dur-slow) var(--ease-snap), transform var(--dur-fast) ease-out, border-color var(--dur-fast)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
        <span className="ma-eyebrow" style={{ ['--eyebrow-accent' as string]: stat.color }}>{stat.label}</span>
        <span style={{ fontSize: 20 }}>{stat.icon}</span>
      </div>
      <div className="ma-stat" style={{ color: isGold ? 'var(--gold)' : 'var(--ink)', marginBottom: 4 }}>{display}</div>
      <div style={{ fontSize: 13, color: 'var(--ink-muted)', fontWeight: 600 }}>{stat.sub}</div>
      <div className="ma-stat-card__bar" style={stat.suffix === '%' ? { right: 'auto', width: `${Math.min(100, stat.value)}%` } : undefined} />
    </div>
  )
}

function MapDomainCard({ m, onOpen }: { m: MapStat; onOpen: () => void }) {
  const total = m.ctRounds + m.trRounds
  const ct = total > 0 ? Math.round((m.ctRounds / total) * 100) : 0
  const tr = total > 0 ? 100 - ct : 0
  return (
    <button
      type="button"
      onClick={onOpen}
      className="ma-card ma-map-card"
      onMouseMove={trackSpotlight}
      aria-label={`${m.name}: ${total ? `${ct}% CT, ${tr}% TR em ${total} rounds` : 'sem rounds registrados'}. Abrir partidas`}
      style={{ padding: 0, overflow: 'hidden', textAlign: 'left', cursor: 'pointer', color: 'inherit', borderRadius: 'var(--radius-md)' }}
    >
      <div style={{ position: 'relative', height: 142, overflow: 'hidden' }}>
        <img
          src={m.image}
          alt=""
          className="ma-map-thumb"
          style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
          onError={(e) => { ;(e.currentTarget as HTMLImageElement).src = '/uploads/mapas/de_ancient.png' }}
        />
        <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(0deg, var(--bg-panel) 0%, transparent 60%)' }} />
        <span className="ma-title" style={{ position: 'absolute', left: 14, bottom: 10, fontSize: 20 }}>
          {m.name.replace(/^de_/i, '')}
        </span>
        <span className="ma-mono" style={{ position: 'absolute', right: 12, bottom: 12, color: 'var(--ink-muted)', fontSize: 12 }}>
          {m.matches} {m.matches === 1 ? 'partida' : 'partidas'}
        </span>
      </div>
      <div style={{ padding: '10px 14px 13px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 7 }}>
          <span className="ma-eyebrow ma-eyebrow--plain" style={{ letterSpacing: '.1em' }}>Rounds vencidos</span>
          <span className="ma-eyebrow ma-eyebrow--plain" style={{ letterSpacing: '.1em' }}>CT × TR</span>
        </div>
        {total > 0 ? (
          <>
            <div style={{ display: 'flex', gap: 2, height: 5 }}>
              <span style={{ width: `${ct}%`, background: 'var(--ct-cyan)', borderRadius: 'var(--radius-full) 0 0 var(--radius-full)', transition: 'width var(--dur-slow) var(--ease-snap)' }} />
              <span style={{ flex: 1, background: 'var(--utility-orange)', borderRadius: '0 var(--radius-full) var(--radius-full) 0' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 7 }}>
              <span className="ma-mono" style={{ color: 'var(--ct-cyan)', fontSize: 12 }}>{ct}% CT</span>
              <span className="ma-mono" style={{ color: 'var(--ink-faint)', fontSize: 11 }}>
                {total} rounds{m.matchesWithRounds < m.matches ? ` · ${m.matchesWithRounds}/${m.matches} partidas` : ''}
              </span>
              <span className="ma-mono" style={{ color: 'var(--utility-orange)', fontSize: 12 }}>{tr}% TR</span>
            </div>
          </>
        ) : (
          <>
            <div style={{ height: 5, background: 'var(--bg-raised)', borderRadius: 'var(--radius-full)' }} />
            <div className="ma-mono" style={{ marginTop: 7, color: 'var(--ink-faint)', fontSize: 12 }}>Sem rounds registrados</div>
          </>
        )}
      </div>
    </button>
  )
}

function MapPanel({ maps, setPage }: { maps: MapStat[]; setPage: (p: any) => void }) {
  return (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
        <div>
          <span className="ma-eyebrow">Domínio de mapas</span>
          <h2 className="ma-title" style={{ fontSize: 'clamp(18px, 1.9vw, 23px)', margin: '6px 0 0' }}>
            Mapas <span className="kw">em destaque</span>
          </h2>
        </div>
        <button
          type="button"
          onClick={() => setPage('partidas')}
          style={{ background: 'none', border: 'none', color: 'var(--brand)', font: '700 13px var(--font-ui)', letterSpacing: '.04em', cursor: 'pointer', padding: '6px 0' }}
        >
          ABRIR PARTIDAS →
        </button>
      </div>
      {maps.length === 0 ? (
        <div className="ma-panel" style={{ padding: 20, textAlign: 'center', color: 'var(--ink-muted)', borderRadius: 'var(--radius-lg)' }}>
          Nenhuma partida importada para calcular mapas.
        </div>
      ) : (
        <div className="ma-stagger" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 13 }}>
          {maps.map((m) => (
            <MapDomainCard key={m.name} m={m} onOpen={() => setPage('partidas')} />
          ))}
        </div>
      )}
      <p style={{ marginTop: 10, fontSize: 12, color: 'var(--ink-faint)', fontWeight: 600 }}>
        Percentual de rounds vencidos por cada lado, somando os rounds registrados das partidas da temporada.
      </p>
    </section>
  )
}

function RankingPanel({ ranking, setPage }: { ranking: RankingEntry[]; setPage: (p: any) => void }) {
  return (
    <Card
      title="Top 5 jogadores"
      titleStyle={{ paddingLeft: 5, marginTop: 2 }}
      style={{ minHeight: 392 }}
      action={
        <button
          onClick={() => setPage('ranking')}
          style={{
            background: 'transparent',
            border: '1px solid color-mix(in srgb, var(--gold) 20%, transparent)',
            color: 'var(--gold)',
            borderRadius: 'var(--radius-sm)',
            padding: '4px 10px',
            fontSize: 11,
            fontWeight: 700,
            cursor: 'pointer',
            fontFamily: "'Rajdhani',sans-serif",
            letterSpacing: 1,
          }}
        >
          VER TODOS →
        </button>
      }
    >
      {ranking.length < 3 ? (
        <div style={{ textAlign: 'center', padding: 20, color: 'var(--ink-muted)', fontFamily: "'Rajdhani',sans-serif" }}>
          Ranking insuficiente para montar o pódio.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 10, marginBottom: 14 }}>
            {[ranking[1], ranking[0], ranking[2]].map((p, pi) => {
              const isCenter = pi === 1
              const heights = [64, 84, 54]
              return (
                <div key={p.id} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
                  {isCenter && <span className="ma-crown-drop" style={{ fontSize: 18, color: 'var(--gold)' }}>♛</span>}
                  <PlayerAvatar
                    nome={p.name}
                    imagem={p.imagem}
                    color={p.color}
                    size={isCenter ? 48 : 38}
                    showGlow={isCenter}
                  />
                  <div
                    style={{
                      fontSize: 11,
                      color: 'var(--ink-muted)',
                      textAlign: 'center',
                      maxWidth: 72,
                      fontFamily: "'Rajdhani',sans-serif",
                      fontWeight: 600,
                    }}
                  >
                    {p.name}
                  </div>
                  <div
                    style={{
                      background: `color-mix(in srgb, ${p.color} 9%, transparent)`,
                      border: `1px solid color-mix(in srgb, ${p.color} 20%, transparent)`,
                      borderRadius: 'var(--radius-sm)',
                      padding: '2px 7px',
                      fontFamily: "'Orbitron',monospace",
                      fontSize: 11,
                      fontWeight: 700,
                      color: p.color,
                    }}
                  >
                    {fmtInt(p.pts)}
                  </div>
                  <div
                    className="ma-podium-rise"
                    style={{
                      width: 46,
                      height: heights[pi],
                      background: `linear-gradient(180deg,color-mix(in srgb, ${p.color} 16%, transparent),color-mix(in srgb, ${p.color} 4%, transparent))`,
                      border: `1px solid color-mix(in srgb, ${p.color} 16%, transparent)`,
                      borderBottom: 'none',
                      borderRadius: 'var(--radius-xs) var(--radius-xs) 0 0',
                      animationDelay: `${pi * 80}ms`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: 14,
                      fontWeight: 900,
                      color: p.color,
                      fontFamily: 'var(--font-display)',
                    }}
                  >
                    {p.pos}
                  </div>
                </div>
              )
            })}
          </div>

          {ranking.slice(3).map((p) => (
            <div
              key={p.id}
              className="ma-rank-row ma-crosshair"
              onClick={() => setPage('ranking')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '7px 12px',
                borderRadius: 'var(--radius-sm)',
                marginBottom: 4,
                background: 'var(--bg-raised)',
                border: '1px solid var(--line)',
              }}
            >
              <span
                style={{
                  fontSize: 11,
                  color: 'var(--ink-faint)',
                  width: 18,
                  textAlign: 'center',
                  fontWeight: 700,
                }}
              >
                #{p.pos}
              </span>
              <PlayerAvatar nome={p.name} imagem={p.imagem} color={p.color} size={28} />
              <div style={{ flex: 1, fontSize: 12, fontWeight: 700, color: 'var(--ink)', fontFamily: "'Rajdhani',sans-serif" }}>{p.name}</div>
              <div
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: p.online ? 'var(--positive)' : 'rgba(255,255,255,.15)',
                  boxShadow: p.online ? '0 0 5px var(--positive)' : 'none',
                }}
              />
              <div className="ma-mono" style={{ color: 'var(--brand)' }}>{fmtInt(p.pts)}</div>
            </div>
          ))}
        </>
      )}
    </Card>
  )
}

function RecentMatchesPanel({ recent }: { recent: RecentEntry[] }) {
  return (
    <Card title="Últimas Partidas" titleStyle={{ paddingLeft: 5, marginTop: 2 }}>
      {recent.length === 0 ? (
        <div style={{ textAlign: 'center', padding: 20, color: 'var(--ink-muted)', fontFamily: "'Rajdhani',sans-serif" }}>
          Nenhuma partida recente encontrada.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <div style={{ minWidth: 620 }}>
            <div style={{ display: 'grid', gridTemplateColumns: '100px 120px 1fr 1fr 80px', gap: 6, padding: '3px 10px', marginBottom: 4 }}>
              {['MAPA', 'RESULTADO', 'TIME ', 'TIME ', 'DATA'].map((h, idx) => (
                <span
                  key={`${h}-${idx}`}
                  style={{
                    fontSize: 13,
                    color: 'rgb(255, 255, 255)',
                    letterSpacing: 1.5,
                    fontFamily: "'Rajdhani',sans-serif",
                    fontWeight: 700,
                  }}
                >
                  {h}
                </span>
              ))}
            </div>
            {recent.map((m, i) => (
              <div
                key={`${m.map}-${i}`}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '100px 120px 1fr 1fr 80px',
                  gap: 6,
                  padding: '9px 10px',
                  borderRadius: 'var(--radius-sm)',
                  marginBottom: 4,
                  background: 'rgba(255,255,255,.03)',
                  border: '1px solid rgba(72, 235, 39, 0.05)',
                  alignItems: 'center',
                  transition: 'background .2s',
                  cursor: 'default',
                }}
                onMouseEnter={(e) => {
                  const el = e.currentTarget as HTMLElement
                  el.style.background = 'rgba(255,255,255,.06)'
                }}
                onMouseLeave={(e) => {
                  const el = e.currentTarget as HTMLElement
                  el.style.background = 'rgba(43, 255, 15, 0.03)'
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--ink)', fontFamily: "'Rajdhani',sans-serif" }}>{m.map}</span>
                <span
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color:
                      m.resultTone === 'win-a'
                        ? 'var(--positive)'
                        : m.resultTone === 'win-b'
                        ? '#ff5e14f5'
                        : m.resultTone === 'draw'
                        ? 'var(--gold)'
                        : 'rgba(255,255,255,.45)',
                    fontFamily: "'Rajdhani',sans-serif",
                    letterSpacing: 1,
                  }}
                >
                  {m.result}
                </span>
                <span
                  style={{
                    fontSize: 15,
                    color: 'rgb(255, 250, 250)',
                    fontFamily: "'Rajdhani',sans-serif",
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {m.teamA}
                </span>
                <span
                  style={{
                    fontSize: 15,
                    color: 'rgb(255, 255, 255)',
                    fontFamily: "'Rajdhani',sans-serif",
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {m.teamB}
                </span>
                <span style={{ fontSize: 17, color: 'rgb(255, 255, 255)', fontFamily: "'Rajdhani',sans-serif" }}>{m.date}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  )
}

function OnlinePlayersPanel({ players }: { players: OnlinePlayer[] }) {
  return (
    <Card title="Jogadores Online" titleStyle={{ paddingLeft: 5, marginTop: 2 }}>
      {players.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '14px 8px',
            color: 'var(--ink-muted)',
            fontFamily: "'Rajdhani',sans-serif",
          }}
        >
          Nenhum jogador online no momento.
        </div>
      ) : (
        <div style={{ maxHeight: 325, overflowY: 'auto', padding: '0 5px' }}>
          {players.map((p, i) => (
            <div
              key={`${p.id}-${i}`}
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
              <PlayerAvatar nome={p.nome} imagem={p.imagem} color="var(--positive)" size={30} />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div
                  style={{
                    fontSize: 13,
                    color: 'var(--ink)',
                    fontWeight: 700,
                    fontFamily: "'Rajdhani',sans-serif",
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    lineHeight: 1.1,
                  }}
                >
                  {p.nome}
                </div>
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--ink-muted)',
                    fontFamily: "'Rajdhani',sans-serif",
                    marginTop: 2,
                  }}
                >
                  {p.lastSeen ? `Ativo: ${relativeDate(p.lastSeen)}` : 'Online agora'}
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
          ))}
        </div>
      )}
    </Card>
  )
}

export default function HomePage({ setPage }: { setPage: (p: any) => void }) {
  const { isAdmin, isLogged, user, jogadorId } = useAuth()

  const { data: homeData, isPending: loading, error: homeError } = useQuery({
    queryKey: ['home-dashboard', isLogged, user?.nome, jogadorId],
    queryFn: async () => {
      const onlinePromise = isLogged
        ? api
            .mixHeartbeat()
            .catch(() => null)
            .then(() => api.mixOnline().catch(() => []))
        : Promise.resolve([])

      const [jogs, parts, albumRaw, onlineRaw] = await Promise.all([
        api.listarJogadores({ seasonId: CURRENT_SEASON_ID }).catch((e: any) => {
          throw new Error(e?.message || 'Erro ao carregar ranking')
        }),
        api.listarPartidas(undefined, { seasonId: CURRENT_SEASON_ID }).catch((e: any) => {
          throw new Error(e?.message || 'Erro ao carregar partidas')
        }),
        isLogged ? api.meuAlbum().catch(() => null) : Promise.resolve(null),
        onlinePromise,
      ])

      const ranking = [...(Array.isArray(jogs) ? jogs : [])].sort(
        (a, b) => Number(b.pontos || 0) - Number(a.pontos || 0)
      )

      const recents = [...(Array.isArray(parts) ? parts : [])].sort((a, b) => {
        const ta = parseMatchTs(String(a?.created_at || a?.data || ''))
        const tb = parseMatchTs(String(b?.created_at || b?.data || ''))
        return tb - ta
      })

      const onlineList = (Array.isArray(onlineRaw) ? onlineRaw : [])
        .map((o: any, idx: number) => ({
          id: Number(o?.jogador_id || o?.id || idx + 1),
          nome: String(o?.nome || '').trim(),
          imagem:
            String(o?.imagem || o?.jogador_imagem || o?.avatar || '').trim() || undefined,
          lastSeen: String(o?.last_seen || '').trim() || undefined,
        }))
        .filter((o) => !!o.nome)

      if (isLogged && user?.nome) {
        const myName = String(user.nome).trim().toLowerCase()
        const myJogadorId = Number(jogadorId || (user as any)?.jogador_id || 0)
        const alreadyExists = onlineList.some((o) => {
          const sameId = myJogadorId > 0 && Number(o.id) === myJogadorId
          const sameName = String(o.nome || '').trim().toLowerCase() === myName
          return sameId || sameName
        })

        if (!alreadyExists) {
          onlineList.unshift({
            id: myJogadorId > 0 ? myJogadorId : Number((user as any)?.id || Date.now()),
            nome: String(user.nome),
            imagem:
              String(
                (user as any)?.imagem ||
                  (user as any)?.jogador_imagem ||
                  (user as any)?.avatar ||
                  ''
              ).trim() || undefined,
            lastSeen: new Date().toISOString(),
          })
        }
      }

      let album = { obtidas: 0, total: 0, lendarias: 0, pacotesAbertos: 0 }
      if (albumRaw) {
        const payload = (albumRaw as any)?.resultados ?? albumRaw
        const figurinhas: AlbumFigurinha[] = Array.isArray(payload?.figurinhas)
          ? payload.figurinhas
          : []
        const obtidas =
          Number(payload?.progresso?.obtidas ?? 0) ||
          figurinhas.filter((f) => !!f.possui).length
        const total = Number(payload?.progresso?.total ?? figurinhas.length)
        const lendarias = figurinhas.filter((f) => {
          const raridade = String(f?.raridade || '').toLowerCase()
          return !!f.possui && ['lendaria', 'mitica', 'god'].includes(raridade)
        }).length

        album = { obtidas, total, lendarias, pacotesAbertos: Math.floor(obtidas / 4) }
      }

      return { jogadores: ranking, partidas: recents, onlinePlayers: onlineList, album }
    },
  })

  const jogadores = homeData?.jogadores ?? []
  const partidas = homeData?.partidas ?? []
  const onlinePlayers = homeData?.onlinePlayers ?? []
  const album = homeData?.album ?? { obtidas: 0, total: 0, lendarias: 0, pacotesAbertos: 0 }
  const fetchError = homeError ? (homeError as any)?.message || 'Falha ao carregar dashboard' : ''

  const totalPartidas = partidas.length
  const totalGold = jogadores.reduce((sum, j) => sum + Number(j.gold || 0), 0)
  const albumPct = album.total > 0 ? Math.round((album.obtidas / album.total) * 100) : 0

  const partidasSemana = useMemo(() => {
    const limit = Date.now() - 7 * 24 * 60 * 60 * 1000
    return partidas.filter((p) => {
      const ts = parseMatchTs(readMatchDateField(p))
      return Number.isFinite(ts) && ts >= limit
    }).length
  }, [partidas])

  const mapStats = useMemo<MapStat[]>(() => {
    const acc = new Map<string, { matches: number; ct: number; tr: number; withRounds: number }>()
    for (const p of partidas) {
      const mapName = String(p.mapa || '').trim()
      if (!mapName) continue
      const e = acc.get(mapName) ?? { matches: 0, ct: 0, tr: 0, withRounds: 0 }
      e.matches += 1
      const rounds = sanitizeRounds(p.rounds, readScoreA(p), readScoreB(p))
      if (rounds.length) {
        e.withRounds += 1
        for (const r of rounds) {
          const side = String(r?.side || '').toUpperCase()
          if (side === 'CT') e.ct += 1
          else if (side === 'TR' || side === 'T') e.tr += 1
        }
      }
      acc.set(mapName, e)
    }

    return [...acc.entries()]
      .sort((a, b) => b[1].matches - a[1].matches)
      .slice(0, 6)
      .map(([name, e], idx) => ({
        name,
        matches: e.matches,
        winRate: totalPartidas > 0 ? Math.round((e.matches / totalPartidas) * 100) : 0,
        color: MAP_COLORS[idx % MAP_COLORS.length],
        image: mapImage(name),
        ctRounds: e.ct,
        trRounds: e.tr,
        matchesWithRounds: e.withRounds,
      }))
  }, [partidas, totalPartidas])

  const ranking = useMemo<RankingEntry[]>(() => {
    return jogadores.slice(0, 5).map((j, idx) => ({
      pos: idx + 1,
      id: j.id,
      name: j.nome,
      pts: Number(j.pontos || 0),
      avatar: j.nome?.[0]?.toUpperCase() ?? '?',
      color: RANK_COLORS[idx % RANK_COLORS.length],
      online: idx % 2 === 0,
      imagem: j.imagem,
    }))
  }, [jogadores])

  const recent = useMemo<RecentEntry[]>(() => {
    return partidas.slice(0, 5).map((p) => {
      const scoreA = readScoreA(p)
      const scoreB = readScoreB(p)
      const teamA = readTeamA(p)
      const teamB = readTeamB(p)

      let result = 'N/A'
      let resultTone: RecentEntry['resultTone'] = 'na'
      if (scoreA !== null && scoreB !== null) {
        if (scoreA > scoreB) {
          result = `${scoreA} x ${scoreB}`
          resultTone = 'win-a'
        } else if (scoreB > scoreA) {
          result = `${scoreA} x ${scoreB}`
          resultTone = 'win-b'
        } else {
          result = `${scoreA} x ${scoreB}`
          resultTone = 'draw'
        }
      }

      return {
        map: p.mapa || 'Sem mapa',
        result,
        resultTone,
        teamA,
        teamB,
        date: formatMatchDate(readMatchDateField(p)),
      }
    })
  }, [partidas])

  const heroStats = [
    { label: 'Jogadores', value: jogadores.length },
    { label: 'Partidas', value: totalPartidas },
    { label: 'Figurinhas', value: album.total },
  ]

  // MVP = maior média de pontos por partida (mesmo critério do Ranking › Média)
  const avgPts = (j: Jogador) => {
    const parts = Number(j.qtd_partidas || 0)
    return parts > 0 ? Number(j.pontos || 0) / parts : 0
  }
  const mvp = jogadores.length ? [...jogadores].sort((a, b) => avgPts(b) - avgPts(a))[0] : undefined

  // Kill feed: eventos reais — resultados de partidas recentes + líderes de kills
  // Shoutouts comprados no Shop T3 (ativos por 1h) entram no kill feed
  const { data: shoutouts = [] } = useQuery({
    queryKey: ['shop-t3-feed'],
    queryFn: async () => (await api.shopT3Feed()).items,
    refetchInterval: 60_000,
  })

  const killFeed = useMemo<KillEvent[]>(() => {
    const evs: KillEvent[] = shoutouts.map((sh) => ({
      id: `shout-${sh.id}`,
      actor: sh.autor,
      icon: '📣',
      text: sh.conteudo || '',
      color: 'var(--gold)',
    }))
    for (const p of partidas.slice(0, 8)) {
      const a = readScoreA(p), b = readScoreB(p)
      if (a === null || b === null) continue
      const winner = a >= b ? readTeamA(p) : readTeamB(p)
      evs.push({ id: `p${p.id}`, actor: winner, icon: '⌖', text: `${Math.max(a, b)}×${Math.min(a, b)} na ${p.mapa || 'partida'}`, color: 'var(--positive)' })
    }
    const topKills = [...jogadores].sort((x, y) => Number(y.kills || 0) - Number(x.kills || 0)).slice(0, 4)
    for (const j of topKills) {
      evs.push({ id: `k${j.id}`, actor: j.nome, icon: '✚', text: `${fmtInt(Number(j.kills || 0))} kills na temporada`, color: 'var(--utility-orange)' })
    }
    if (album.pacotesAbertos > 0) evs.push({ id: 'packs', actor: 'Álbum', icon: '▣', text: `${fmtInt(album.pacotesAbertos)} pacotes abertos`, color: 'var(--gold)' })
    return evs
  }, [partidas, jogadores, album.pacotesAbertos, shoutouts])

  const homeStats: HomeStat[] = [
    {
      label: 'Partidas',
      value: totalPartidas,
      suffix: '',
      icon: '⚔️',
      color: 'var(--ct-cyan)',
      sub: `+${fmtInt(partidasSemana)} essa semana`,
    },
    {
      label: 'Gold Total',
      value: totalGold,
      suffix: 'K',
      icon: '🪙',
      color: 'var(--gold)',
      sub: 'em circulação',
    },
    {
      label: 'Pacotes Abertos',
      value: album.pacotesAbertos,
      suffix: '',
      icon: '📦',
      color: 'var(--brand)',
      sub: `${fmtInt(album.lendarias)} lendárias`,
    },
    {
      label: 'Álbum',
      value: albumPct,
      suffix: '%',
      icon: '📋',
      color: 'var(--positive)',
      sub: `${fmtInt(album.obtidas)}/${fmtInt(album.total)} figurinhas`,
    },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* ── HERO T3: season reveal ─────────────────────────────── */}
      <section className="ma-hero ma-panel ma-chamfer" style={{ padding: 'var(--space-8)' }}>
        <div className="ma-hero__grid" />
        <div className="ma-hero__vignette" />
        <div className="ma-hero__radar" />
        <div className="ma-hero__scan" />

        <div className="flex flex-wrap items-center justify-between gap-6">
          <div style={{ minWidth: 0 }}>
            <div className="flex items-center gap-3 flex-wrap mb-3">
              <Eyebrow live accent="var(--brand)">TEMPORADA 3 · ATIVA</Eyebrow>
              {isNewSeasonWindow() && <span className="ma-new-season">NOVA TEMPORADA</span>}
            </div>
            <h1 className="ma-title m-0" style={{ fontSize: 'clamp(30px, 5vw, 48px)', lineHeight: 1.05 }}>
              <ScrambleText text="MIX" /> <span className="kw"><ScrambleText text="AWARDS" /></span>
            </h1>
            <p className="font-medium" style={{ fontSize: 15, color: 'var(--ink-muted)', marginTop: 10, marginBottom: 22, maxWidth: 420, lineHeight: 1.5 }}>
              Plataforma gamificada de estatísticas, ranking e álbum de figurinhas baseada em suas partidas reais.
            </p>
            <div className="flex gap-2.5 flex-wrap">
              {isAdmin ? (
                <>
                  <button className="ma-btn ma-btn--primary" onClick={() => setPage('importar')}>Importar partida</button>
                  <button className="ma-btn" onClick={() => setPage('dashboard')}>Meu dashboard</button>
                </>
              ) : (
                <button className="ma-btn ma-btn--primary" onClick={() => setPage('dashboard')}>Meu dashboard</button>
              )}
            </div>

            <div className="flex gap-8 flex-wrap" style={{ marginTop: 'var(--space-8)' }}>
              {heroStats.map((s) => (
                <div key={s.label}>
                  <div className="ma-eyebrow ma-eyebrow--plain">{s.label}</div>
                  <div className="ma-stat" style={{ fontSize: 30, lineHeight: '36px' }}>
                    {loading ? <Skeleton h={30} w={70} /> : <RollingNumber value={s.value} />}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {mvp && (
            <TiltCard max={6} holo={0.6} className="ma-panel ma-chamfer" style={{ width: 240, padding: 'var(--space-4)', borderColor: 'var(--gold)', boxShadow: 'var(--glow-gold)' }}>
              <div className="ma-eyebrow" style={{ ['--eyebrow-accent' as string]: 'var(--gold)' }}>MVP · Top 1 média</div>
              <div className="ma-crosshair" onClick={() => setPage('ranking')} style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
                <span className="ma-avatar-ring" style={{ ['--tier' as string]: 'var(--gold)' }}>
                  <PlayerAvatar nome={mvp.nome} imagem={mvp.imagem} size={56} color="var(--gold)" />
                </span>
                <div style={{ minWidth: 0 }}>
                  <div className="font-orbitron font-black uppercase" style={{ fontSize: 16, color: 'var(--ink)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <span className="ma-crown-drop" style={{ color: 'var(--gold)' }}>♛</span> {mvp.nome}
                  </div>
                  <div className="ma-mono" style={{ color: 'var(--ink-muted)' }}>{fmtInt(Math.round(avgPts(mvp)))} pts/partida</div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2" style={{ marginTop: 14 }}>
                <div className="ma-raised" style={{ padding: '8px 10px' }}>
                  <div className="ma-eyebrow ma-eyebrow--plain">Kills</div>
                  <div className="font-orbitron font-bold" style={{ fontSize: 16 }}>{fmtInt(Number(mvp.kills || 0))}</div>
                </div>
                <div className="ma-raised" style={{ padding: '8px 10px' }}>
                  <div className="ma-eyebrow ma-eyebrow--plain">Partidas</div>
                  <div className="font-orbitron font-bold" style={{ fontSize: 16 }}>{fmtInt(Number(mvp.qtd_partidas || 0))}</div>
                </div>
              </div>
            </TiltCard>
          )}
        </div>
      </section>

      <KillFeed events={killFeed} />

      <div className="grid gap-3.5 grid-cols-1 xl:grid-cols-4 items-start">
        <div className="xl:col-span-3 flex flex-col gap-3.5">
          <div className="grid gap-3.5 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
            {homeStats.slice(0, 3).map((s, i) => (
              <HomeStatCard key={s.label} stat={s} delay={i * 80} />
            ))}
          </div>

          {!!fetchError && (
            <div
              style={{
                background: 'color-mix(in srgb, var(--negative) 8%, transparent)',
                border: '1px solid color-mix(in srgb, var(--negative) 30%, transparent)',
                borderRadius: 'var(--radius-md)',
                padding: '10px 14px',
                color: '#fda4af',
                fontFamily: "'Rajdhani',sans-serif",
                fontSize: 13,
                fontWeight: 700,
              }}
            >
              Falha ao carregar dados do dashboard: {fetchError}
            </div>
          )}

          <MapPanel maps={mapStats} setPage={setPage} />
          <RecentMatchesPanel recent={recent} />
        </div>

        <div className="xl:col-span-1 flex flex-col gap-3.5">
          <HomeStatCard stat={homeStats[3]} delay={240} />
          <RankingPanel ranking={ranking} setPage={setPage} />
          <OnlinePlayersPanel players={onlinePlayers} />
        </div>
      </div>
    </div>
  )
}
