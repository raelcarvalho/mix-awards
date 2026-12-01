import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { SkeletonList } from '@/components/t3'
import { CosTitle, FramedAvatar, Nick, useEquipped } from '@/components/shop/Cosmetics'
import { Card } from '@/components/ui/Card'
import * as api from '@/services/api'
import { LEVEL_COLOR_BY_ID, LEVEL_NAME_BY_ID } from '@/components/profile/PlayerProfilePreview'
import { CURRENT_SEASON_ID, parseSeasonId, SEASON_OPTIONS } from '@/config/season'

interface Jogador {
  id: number
  nome: string
  kills?: string | number
  adr?: string | number
  mortes?: string | number
  assistencias?: string | number
  vitorias?: string | number
  pontos?: string | number
  qtd_partidas?: string | number
  kda_player?: string | number
  kast?: string | number
  imagem?: string
  level?: string | number
  level_pontos?: string | number
  level_nome?: string
  level_tier?: string
}

type SortKey = 'level_pontos' | 'pontos' | 'pontos_total' | 'kills' | 'adr' | 'kda_player' | 'vitorias'

const SORT_OPTIONS: { key: SortKey; label: string; color: string }[] = [
  { key: 'pontos', label: 'Média', color: 'var(--brand)' },
  { key: 'pontos_total', label: 'Total', color: 'var(--brand)' },
  { key: 'level_pontos', label: 'XP Level', color: 'var(--ct-cyan)' },
  { key: 'adr', label: 'ADR', color: 'var(--gold)' },
  { key: 'kills', label: 'Kills', color: 'var(--ct-cyan)' },
  { key: 'kda_player', label: 'K/D', color: 'var(--utility-orange)' },
  { key: 'vitorias', label: 'Vitórias', color: 'var(--positive)' },
]

// T3: 1º gold, 2º prata (rarity-normal), 3º bronze (utility-orange); demais ink-muted
const ACCENT = ['var(--gold)', 'var(--rarity-normal)', 'var(--utility-orange)']
const posColor = (i: number) => ACCENT[i] ?? 'var(--ink-muted)'
const MEDALS = ['🥇', '🥈', '🥉']

function toNumber(value: unknown): number {
  if (value === null || value === undefined || value === '') return 0
  const n = Number(String(value).replace(',', '.').replace(/[^0-9.-]/g, ''))
  return Number.isFinite(n) ? n : 0
}

function fmt(value: number, decimals = 0) {
  if (!Number.isFinite(value)) return '0'
  return value.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })
}

function winRate(j: Jogador) {
  const wins = toNumber(j.vitorias)
  const matches = toNumber(j.qtd_partidas)
  if (!matches) return 0
  return Math.round((wins / matches) * 100)
}

function levelAccentColor(level: number) {
  const lv = Math.max(0, Math.min(15, Math.round(level)))
  return LEVEL_COLOR_BY_ID[lv] || '#a78bfa'
}

export default function RankingPage() {
  const [sortKey, setSortKey] = useState<SortKey>('pontos')
  const [seasonId, setSeasonId] = useState<number>(CURRENT_SEASON_ID)
  const [search, setSearch] = useState('')

  const { data: jogadores = [], isLoading: loading } = useQuery({
    queryKey: ['ranking-jogadores', seasonId],
    queryFn: async () => {
      const d = await api.listarJogadores({ seasonId })
      return Array.isArray(d) ? d : []
    },
  })

  const metricValue = (j: Jogador, key: SortKey) => {
    switch (key) {
      case 'pontos': {
        // Média = total de pontos da temporada ÷ nº de partidas
        const parts = toNumber(j.qtd_partidas)
        return parts > 0 ? Math.round(toNumber(j.pontos) / parts) : 0
      }
      case 'pontos_total':
        // Total = soma dos pontos da temporada (valor que vem do backend)
        return Math.round(toNumber(j.pontos))
      case 'level_pontos':
        return toNumber(j.level_pontos)
      case 'kills':
        return toNumber(j.kills)
      case 'adr':
        return toNumber(j.adr)
      case 'kda_player':
        return toNumber(j.kda_player)
      case 'vitorias':
        return toNumber(j.vitorias)
      default:
        return 0
    }
  }

  const sorted = useMemo(
    () =>
      [...jogadores]
        .filter((j) =>
          String(j.nome || '')
            .toLowerCase()
            .includes(search.toLowerCase())
        )
        .sort((a, b) => {
          const diff = metricValue(b, sortKey) - metricValue(a, sortKey)
          if (diff !== 0) return diff
          return toNumber(b.pontos) - toNumber(a.pontos)
        }),
    [jogadores, search, sortKey]
  )

  const top3 = sorted.slice(0, 3)
  const equippedOf = useEquipped(sorted.map((j) => j.id))

  // Destaque de stat: valor top de cada coluna em utility-orange
  const colMax = useMemo(() => {
    const max = (f: (j: Jogador) => number) => Math.max(0, ...sorted.map(f))
    return {
      adr: max((j) => toNumber(j.adr)),
      kills: max((j) => toNumber(j.kills)),
      kast: max((j) => toNumber(j.kast)),
      wr: max((j) => winRate(j)),
    }
  }, [sorted])
  const hi = (v: number, m: number) => (m > 0 && v === m ? 'var(--utility-orange)' : 'var(--ink)')
  const mono = { fontFamily: 'var(--font-mono)', fontWeight: 600, fontSize: 13, textAlign: 'right' as const, fontVariantNumeric: 'tabular-nums' as const }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        className="ma-hero ma-chamfer"
        style={{
          background: 'var(--bg-panel)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: '24px 28px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div className="ma-hero__grid" />
        <div className="ma-hero__vignette" />
        <div>
          <div className="ma-eyebrow" style={{ marginBottom: 8 }}>
            Temporada {seasonId}
          </div>
          <h1 className="ma-title ma-title--gold" style={{ fontSize: 'clamp(20px,3vw,26px)', margin: 0, lineHeight: 1.1 }}>
            RANKING DE <span style={{ color: 'var(--gold)' }}>JOGADORES</span>
          </h1>
          <div
            style={{
              fontSize: 13,
              color: 'var(--ink-muted)',
              marginTop: 6,
              fontFamily: "'Rajdhani',sans-serif",
            }}
          >
            {jogadores.length} jogadores · Ordenado por{' '}
            {SORT_OPTIONS.find((c) => c.key === sortKey)?.label}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <select
            value={seasonId}
            onChange={(e) => setSeasonId(parseSeasonId(e.target.value))}
            style={{
              background: 'rgba(255,255,255,.05)',
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: 'var(--line-strong)',
              borderRadius: 'var(--radius-md)',
              padding: '9px 12px',
              color: 'var(--ink)',
              fontSize: 13,
              fontFamily: "'Rajdhani',sans-serif",
              outline: 'none',
            }}
          >
            {SEASON_OPTIONS.map((season) => (
              <option key={season.id} value={season.id}>{season.label}</option>
            ))}
          </select>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder='Buscar jogador...'
            style={{
              background: 'rgba(255,255,255,.05)',
              borderWidth: 1,
              borderStyle: 'solid',
              borderColor: 'var(--line-strong)',
              borderRadius: 'var(--radius-md)',
              padding: '9px 14px',
              color: 'var(--ink)',
              fontSize: 13,
              fontFamily: "'Rajdhani',sans-serif",
              outline: 'none',
              width: 220,
            }}
            onFocus={(e) => (e.target.style.borderColor = 'color-mix(in srgb, var(--gold) 50%, transparent)')}
            onBlur={(e) => (e.target.style.borderColor = 'rgba(255,255,255,.12)')}
          />
        </div>
      </div>

      <div className="ma-tabs" role="tablist" aria-label="Ordenar ranking">
        {SORT_OPTIONS.map((col) => (
          <button
            key={col.key}
            role="tab"
            aria-selected={sortKey === col.key}
            className="ma-tab"
            onClick={() => setSortKey(col.key)}
          >
            {col.label.toUpperCase()}
          </button>
        ))}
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
          <SkeletonList rows={8} />
        </div>
      ) : (
        <>
          {top3.length >= 3 && (
            <Card title='Top 3 melhores jogadores da Temporada' titleStyle={{ paddingLeft: 5, marginTop: 2 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'flex-end',
                  gap: 12,
                  padding: '10px 0 4px',
                  flexWrap: 'wrap',
                }}
              >
                {[top3[1], top3[0], top3[2]].map((p, pi) => {
                  const isCenter = pi === 1
                  const color = ACCENT[isCenter ? 0 : pi === 0 ? 1 : 2]
                  const heights = [80, 110, 64]
                  const rank = pi === 1 ? 1 : pi === 0 ? 2 : 3
                  const metric = metricValue(p, sortKey)

                  return (
                    <div
                      key={p.id}
                      style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}
                    >
                      {isCenter && <span className="ma-crown-drop" style={{ fontSize: 24, color: 'var(--gold)' }}>♛</span>}
                      <div style={{ fontSize: isCenter ? 22 : 18 }}>{MEDALS[rank - 1]}</div>

                      {p.imagem ? (
                        <img
                          src={p.imagem}
                          alt={p.nome}
                          style={{
                            width: isCenter ? 64 : 50,
                            height: isCenter ? 64 : 50,
                            borderRadius: '50%',
                            objectFit: 'cover',
                            border: `3px solid ${color}`,
                            boxShadow: `0 0 ${isCenter ? 24 : 12}px color-mix(in srgb, ${color} 33%, transparent)`,
                          }}
                          onError={(e) => {
                            ;(e.target as HTMLImageElement).style.display = 'none'
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: isCenter ? 64 : 50,
                            height: isCenter ? 64 : 50,
                            borderRadius: '50%',
                            background: `color-mix(in srgb, ${color} 13%, transparent)`,
                            border: `3px solid ${color}`,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 900,
                            fontSize: isCenter ? 22 : 16,
                            color,
                            boxShadow: `0 0 ${isCenter ? 24 : 12}px color-mix(in srgb, ${color} 27%, transparent)`,
                          }}
                        >
                          {p.nome?.[0]?.toUpperCase()}
                        </div>
                      )}

                      <div
                        style={{
                          fontSize: isCenter ? 14 : 12,
                          fontWeight: 700,
                          color: 'var(--ink)',
                          textAlign: 'center',
                          maxWidth: 110,
                          fontFamily: "'Rajdhani',sans-serif",
                          lineHeight: 1.1,
                        }}
                      >
                        {p.nome}
                      </div>

                      <div
                        style={{
                          background: `color-mix(in srgb, ${color} 9%, transparent)`,
                          border: `1px solid color-mix(in srgb, ${color} 20%, transparent)`,
                          borderRadius: 'var(--radius-sm)',
                          padding: '3px 10px',
                          fontFamily: "'Orbitron',monospace",
                          fontSize: isCenter ? 13 : 11,
                          fontWeight: 700,
                          color,
                        }}
                      >
                        {fmt(metric)}
                      </div>

                      <div
                        className="ma-podium-rise"
                        style={{
                          width: 60,
                          height: heights[pi],
                          background: `color-mix(in srgb, ${color} 8%, transparent)`,
                          border: `1px solid color-mix(in srgb, ${color} 16%, transparent)`,
                          borderBottom: 'none',
                          borderRadius: 'var(--radius-sm) var(--radius-sm) 0 0',
                          animationDelay: `${pi * 80}ms`,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 18,
                          fontWeight: 900,
                          color,
                          fontFamily: 'var(--font-display)',
                        }}
                      >
                        {rank}
                      </div>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}

          <Card title='Classificação Completa' titleStyle={{ paddingLeft: 5, marginTop: 2 }}>
            
            <div style={{ overflowX: 'auto' }}>
              <div style={{ minWidth: 1080 }}>
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns:
                      '40px 50px minmax(170px,1fr) 70px 70px 70px 70px 70px 70px 70px 70px 70px 80px',
                    gap: 6,
                    padding: '6px 12px',
                    marginBottom: 4,
                  }}
                >
                  {['', ' ', 'JOGADOR', 'LEVEL', 'ADR', 'KILLS', 'ASSIST', 'DEATHS', 'KDR', 'KAST', 'PARTIDAS', 'WIN%', sortKey === 'pontos_total' ? 'TOTAL' : 'MÉDIA'].map((h, idx) => (
                    <span
                      key={h}
                      className="ma-eyebrow ma-eyebrow--plain"
                      style={{ justifyContent: idx >= 3 ? 'flex-end' : 'flex-start', letterSpacing: '.04em', whiteSpace: 'nowrap' }}
                    >
                      {h}
                    </span>
                  ))}
                </div>

                {sorted.map((j, i) => {
                  const color = posColor(i)
                  const isTop3 = i < 3
                  // coluna PTS acompanha o modo ativo: Total = soma; Média = soma ÷ partidas
                  const parts = toNumber(j.qtd_partidas)
                  const points =
                    sortKey === 'pontos_total'
                      ? Math.round(toNumber(j.pontos))
                      : parts > 0
                      ? Math.round(toNumber(j.pontos) / parts)
                      : 0
                  const kills = toNumber(j.kills)
                  const assists = toNumber(j.assistencias)
                  const deaths = toNumber(j.mortes)
                  const adr = toNumber(j.adr)
                  const kdr = toNumber(j.kda_player)
                  const kast = toNumber(j.kast)
                  const wr = winRate(j)
                  const levelValue = Math.max(0, Math.min(15, Math.round(toNumber(j.level))))
                  const levelColor = levelAccentColor(levelValue)
                  const levelName =
                    LEVEL_NAME_BY_ID[levelValue as keyof typeof LEVEL_NAME_BY_ID] || 'Newba'
                  const levelNameExact = String(j.level_nome || '').trim() || levelName
                  const levelIconUrl = `/level-icons/level-${levelValue}.png`

                  return (
                    <div
                      key={j.id}
                      className={`ma-rank-row ${i === 0 ? 'ma-rank-row--first' : ''}`}
                      style={{
                        ['--tier' as string]: levelColor,
                        display: 'grid',
                        gridTemplateColumns:
                          '40px 50px minmax(170px,1fr) 70px 70px 70px 70px 70px 70px 70px 70px 70px 80px',
                        gap: 6,
                        padding: '10px 12px',
                        borderRadius: 'var(--radius-md)',
                        marginBottom: 3,
                        border: `1px solid ${i === 0 ? 'var(--gold)' : 'var(--line)'}`,
                        alignItems: 'center',
                      }}
                    >
                      <span style={{ fontSize: i < 3 ? 18 : 12, textAlign: 'center' }}>
                        {i < 3 ? MEDALS[i] : ''}
                      </span>

                      <span
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 13,
                          fontWeight: 800,
                          color,
                        }}
                      >
                        #{i + 1}
                      </span>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, overflow: 'hidden' }}>
                        <FramedAvatar eq={equippedOf(j.id)} size={38}>
                        {j.imagem ? (
                          <img
                            src={j.imagem}
                            alt={j.nome}
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: '50%',
                              objectFit: 'cover',
                              flexShrink: 0,
                              border: `1px solid color-mix(in srgb, ${color} 33%, transparent)`,
                            }}
                            onError={(e) => {
                              ;(e.target as HTMLImageElement).style.display = 'none'
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 30,
                              height: 30,
                              borderRadius: '50%',
                              background: `color-mix(in srgb, ${color} 13%, transparent)`,
                              border: `1px solid color-mix(in srgb, ${color} 33%, transparent)`,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: 12,
                              fontWeight: 700,
                              color,
                              flexShrink: 0,
                            }}
                          >
                            {j.nome?.[0]?.toUpperCase()}
                          </div>
                        )}
                        </FramedAvatar>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: 13,
                              fontWeight: 700,
                              color: 'var(--ink)',
                              fontFamily: "'Rajdhani',sans-serif",
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              minWidth: 0,
                            }}
                          >
                            <span
                              style={{
                                whiteSpace: 'nowrap',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                minWidth: 0,
                              }}
                            >
                              <Nick eq={equippedOf(j.id)}>{j.nome}</Nick>
                            </span>
                            <CosTitle eq={equippedOf(j.id)} />
                            <span
                              style={{
                                color: levelColor,
                                border: `1px solid color-mix(in srgb, ${levelColor} 53%, transparent)`,
                                background: `color-mix(in srgb, ${levelColor} 10%, transparent)`,
                                borderRadius: 'var(--radius-sm)',
                                fontSize: 11,
                                fontWeight: 800,
                                fontFamily: "'Orbitron',monospace",
                                letterSpacing: 0.5,
                                padding: '1px 6px',
                                flexShrink: 0,
                                lineHeight: 1.2,
                                boxShadow: `0 0 10px color-mix(in srgb, ${levelColor} 13%, transparent) inset`,
                              }}
                            >
                              LV {fmt(levelValue)}
                            </span>
                          </div>
                          <div
                            style={{
                              fontSize: 11,
                              color: levelColor,
                              fontFamily: "'Rajdhani',sans-serif",
                              letterSpacing: 0.4,
                              textTransform: 'uppercase',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {levelNameExact}
                          </div>
                        </div>
                      </div>

                      <span
                        style={{
                          fontSize: 12,
                          color: levelColor,
                          fontFamily: "'Orbitron',monospace",
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <img
                          src={levelIconUrl}
                          alt={`Level ${levelValue}`}
                          style={{
                            width: 22,
                            height: 22,
                            objectFit: 'contain',
                            filter: `drop-shadow(0 0 6px color-mix(in srgb, ${levelColor} 53%, transparent))`,
                          }}
                        />
                        {fmt(levelValue)}
                      </span>
                      <span style={{ ...mono, color: hi(adr, colMax.adr) }}>
                        {fmt(adr, 1)}
                      </span>
                      <span style={{ ...mono, color: hi(kills, colMax.kills) }}>
                        {fmt(kills)}
                      </span>
                      <span style={{ ...mono, color: 'var(--ink-muted)' }}>
                        {fmt(assists)}
                      </span>
                      <span style={{ ...mono, color: 'var(--ink-muted)' }}>
                        {fmt(deaths)}
                      </span>
                      <span style={{ ...mono, color: kdr >= 1 ? 'var(--positive)' : 'var(--negative)' }}>
                        {fmt(kdr, 2)}
                      </span>
                      <span style={{ ...mono, color: hi(kast, colMax.kast) }}>
                        {kast ? `${fmt(kast)}%` : '0%'}
                      </span>
                      <span style={{ ...mono, color: 'var(--ink-muted)' }}>
                        {fmt(toNumber(j.qtd_partidas))}
                      </span>
                      <span style={{ ...mono, color: hi(wr, colMax.wr) }}>
                        {wr}%
                      </span>
                      <span
                        style={{
                          fontFamily: 'var(--font-display)',
                          fontSize: 14,
                          fontWeight: 800,
                          textAlign: 'right',
                          color: 'var(--brand)',
                        }}
                      >
                        {fmt(points)}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
