import { useRef, useState, type MouseEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Card, Btn } from '@/components/ui/Card'
import { useAuth } from '@/hooks/useAuth'
import { ShopT3 } from '@/components/shop/ShopT3'
import * as api from '@/services/api'

const PRICE_PACOTE = 20
const SHOP_BUY_BTN_CLASS =
  'min-h-[42px] sm:min-h-[46px] min-w-[132px] sm:min-w-[150px] !px-4 sm:!px-5 !text-sm sm:!text-[15px] tracking-wide'

function Toast({ msg, type }: { msg: string; type: 'ok' | 'err' | '' }) {
  if (!msg) return null
  return (
    <div
      style={{
        position: 'fixed',
        bottom: 32,
        left: '50%',
        transform: 'translateX(-50%)',
        background:
          type === 'ok' ? 'color-mix(in srgb, var(--positive) 15%, transparent)' : 'color-mix(in srgb, var(--negative) 15%, transparent)',
        border: `1px solid ${type === 'ok' ? 'var(--positive)' : 'var(--negative)'}`,
        borderRadius: 'var(--radius-md)',
        padding: '12px 24px',
        color: type === 'ok' ? 'var(--positive)' : 'var(--negative)',
        fontFamily: "'Rajdhani',sans-serif",
        fontWeight: 700,
        fontSize: 14,
        letterSpacing: 1,
        zIndex: 200,
        backdropFilter: 'blur(12px)',
        boxShadow: `0 0 24px ${
          type === 'ok' ? 'color-mix(in srgb, var(--positive) 20%, transparent)' : 'color-mix(in srgb, var(--negative) 20%, transparent)'
        }`,
      }}
    >
      {msg}
    </div>
  )
}

function BuyModal({
  gold,
  onClose,
  onBuy,
}: {
  gold: number
  onClose: () => void
  onBuy: (qty: number) => Promise<void>
}) {
  const [qty, setQty] = useState(1)
  const [loading, setLoading] = useState(false)
  const total = PRICE_PACOTE * qty
  const diff = gold - total
  const canBuy = diff >= 0 && !loading

  const confirm = async () => {
    setLoading(true)
    try {
      await onBuy(qty)
      onClose()
    } finally {
      setLoading(false)
    }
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
          background: 'rgba(0,0,0,.7)',
          backdropFilter: 'blur(4px)',
        }}
      />
      <div
        style={{
          position: 'relative',
          width: 'min(92vw,420px)',
          background: '#11182a',
          border: '1px solid color-mix(in srgb, var(--brand) 25%, transparent)',
          borderRadius: 'var(--radius-lg)',
          padding: '28px 26px',
          boxShadow: '0 20px 60px rgba(0,0,0,.5)',
        }}
      >
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: 14,
            right: 14,
            background: 'transparent',
            border: 'none',
            color: 'var(--ink-muted)',
            fontSize: 20,
            cursor: 'pointer',
          }}
        >
          ×
        </button>

        <div
          style={{
            fontFamily: "'Orbitron',monospace",
            fontSize: 15,
            fontWeight: 700,
            color: 'var(--ink)',
            letterSpacing: 2,
            marginBottom: 4,
          }}
        >
          COMPRAR PACOTES
        </div>
        <div
          style={{
            fontSize: 12,
            color: 'var(--ink-muted)',
            marginBottom: 24,
            fontFamily: "'Rajdhani',sans-serif",
          }}
        >
          Figurinhas colecionáveis · {PRICE_PACOTE} gold cada
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 16,
            marginBottom: 24,
            justifyContent: 'center',
          }}
        >
          <button
            onClick={() => setQty(Math.max(1, qty - 1))}
            style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(255,255,255,.06)',
              border: '1px solid var(--line-strong)',
              color: 'var(--ink)',
              fontSize: 22,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            −
          </button>
          <div
            style={{
              fontFamily: "'Orbitron',monospace",
              fontSize: 32,
              fontWeight: 900,
              color: 'var(--ink)',
              minWidth: 60,
              textAlign: 'center',
            }}
          >
            {qty}
          </div>
          <button
            onClick={() => setQty(Math.min(50, qty + 1))}
            style={{
              width: 44,
              height: 44,
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(255,255,255,.06)',
              border: '1px solid var(--line-strong)',
              color: 'var(--ink)',
              fontSize: 22,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            +
          </button>
        </div>

        <div
          style={{
            display: 'flex',
            gap: 8,
            marginBottom: 20,
            justifyContent: 'center',
          }}
        >
          {[1, 5, 10].map((n) => (
            <button
              key={n}
              onClick={() => setQty(n)}
              style={{
                background:
                  qty === n ? 'color-mix(in srgb, var(--brand) 20%, transparent)' : 'rgba(255,255,255,.05)',
                border: `1px solid ${
                  qty === n ? 'var(--brand)' : 'rgba(255,255,255,.1)'
                }`,
                borderRadius: 'var(--radius-sm)',
                padding: '7px 16px',
                color: qty === n ? 'var(--brand)' : 'rgba(255,255,255,.4)',
                fontSize: 13,
                fontWeight: 700,
                cursor: 'pointer',
                fontFamily: "'Rajdhani',sans-serif",
              }}
            >
              ×{n}
            </button>
          ))}
        </div>

        <div
          style={{
            background: 'rgba(0,0,0,.25)',
            border: '1px solid var(--line)',
            borderRadius: 'var(--radius-md)',
            padding: '14px 16px',
            marginBottom: 20,
          }}
        >
          {[
            {
              label: 'Preço unitário',
              value: `${PRICE_PACOTE} gold`,
              color: 'var(--ink-muted)',
            },
            {
              label: 'Seu saldo',
              value: `${gold.toLocaleString('pt-BR')} gold`,
              color: 'var(--ink-muted)',
            },
            {
              label: 'Total',
              value: `${total.toLocaleString('pt-BR')} gold`,
              color: 'var(--gold)',
            },
            {
              label: diff >= 0 ? 'Vai sobrar' : 'Faltam',
              value: `${Math.abs(diff).toLocaleString('pt-BR')} gold`,
              color: diff >= 0 ? 'var(--positive)' : 'var(--negative)',
            },
          ].map((row) => (
            <div
              key={row.label}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                marginBottom: 6,
                fontSize: 13,
                fontFamily: "'Rajdhani',sans-serif",
              }}
            >
              <span style={{ color: 'var(--ink-muted)' }}>{row.label}</span>
              <span style={{ fontWeight: 700, color: row.color }}>{row.value}</span>
            </div>
          ))}
        </div>

        <button
          onClick={confirm}
          disabled={!canBuy}
          style={{
            width: '100%',
            background: canBuy
              ? 'linear-gradient(135deg,var(--brand),#818cf8)'
              : 'rgba(255,255,255,.06)',
            border: 'none',
            borderRadius: 'var(--radius-md)',
            padding: '14px',
            color: canBuy ? '#fff' : 'rgba(255,255,255,.2)',
            fontWeight: 700,
            fontSize: 14,
            letterSpacing: 1.5,
            cursor: canBuy ? 'pointer' : 'not-allowed',
            fontFamily: "'Rajdhani',sans-serif",
            transition: 'all .2s',
          }}
        >
          {loading
            ? 'COMPRANDO...'
            : canBuy
            ? `COMPRAR AGORA · ${total.toLocaleString('pt-BR')} GOLD`
            : 'SALDO INSUFICIENTE'}
        </button>
      </div>
    </div>
  )
}

function Pack3DCard({
  frontSrc,
  backSrc,
  label,
  accent,
  fallbackIcon,
}: {
  frontSrc: string
  backSrc?: string
  label: string
  accent: string
  fallbackIcon: string
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [showBack, setShowBack] = useState(false)
  const [imgError, setImgError] = useState(false)

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!ref.current) return
    const r = ref.current.getBoundingClientRect()
    const nx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2)
    const ny = (e.clientY - (r.top + r.height / 2)) / (r.height / 2)
    ref.current.style.transform = `rotateY(${-nx * 14}deg) rotateX(${ny * 6}deg)`
  }

  const onLeave = () => {
    if (!ref.current) return
    ref.current.style.transform = 'rotateY(0deg) rotateX(0deg)'
  }

  const currentSrc = backSrc && showBack ? backSrc : frontSrc

  return (
    <div style={{ perspective: 1000 }} onMouseMove={onMove} onMouseLeave={onLeave}>
      <div
        ref={ref}
        onClick={() => {
          if (!backSrc) return
          setImgError(false)
          setShowBack((s) => !s)
        }}
        style={{
          width: 200,
          height: 270,
          borderRadius: 'var(--radius-lg)',
          background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 13%, transparent), color-mix(in srgb, ${accent} 4%, transparent))`,
          border: `1px solid color-mix(in srgb, ${accent} 27%, transparent)`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
          transition: 'transform .35s ease',
          boxShadow: `0 8px 32px color-mix(in srgb, ${accent} 13%, transparent)`,
          cursor: backSrc ? 'pointer' : 'default',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'conic-gradient(from 180deg, rgba(255,255,255,.08), rgba(0,255,255,.04), rgba(255,0,255,.04), rgba(255,255,255,.06))',
            mixBlendMode: 'overlay',
            pointerEvents: 'none',
          }}
        />

        {!imgError ? (
          <img
            key={currentSrc}
            src={currentSrc}
            alt={label}
            style={{
              maxWidth: '85%',
              maxHeight: '85%',
              objectFit: 'contain',
              position: 'relative',
              zIndex: 1,
            }}
            onError={() => setImgError(true)}
          />
        ) : (
          <div style={{ fontSize: 64, zIndex: 1, position: 'relative' }}>
            {fallbackIcon}
          </div>
        )}

        <div
          style={{
            position: 'absolute',
            top: 10,
            right: 10,
            padding: '2px 6px',
            borderRadius: 'var(--radius-sm)',
            fontSize: 11,
            letterSpacing: 1,
            fontWeight: 700,
            color: accent,
            border: `1px solid color-mix(in srgb, ${accent} 33%, transparent)`,
            background: 'rgba(0,0,0,.35)',
            fontFamily: "'Rajdhani',sans-serif",
          }}
        >
          {showBack ? 'VERSO' : 'FRENTE'}
        </div>

        <div
          style={{
            position: 'absolute',
            bottom: 10,
            left: 0,
            right: 0,
            textAlign: 'center',
            fontFamily: "'Rajdhani',sans-serif",
            fontWeight: 700,
            fontSize: 11,
            color: accent,
            letterSpacing: 2,
          }}
        >
          {label.toUpperCase()}
        </div>
      </div>
    </div>
  )
}

export default function ShopPage({ setPage }: { setPage: (p: any) => void }) {
  const { gold, refreshGold, isLogged, user } = useAuth()
  const queryClient = useQueryClient()
  const [buyModalOpen, setBuyModalOpen] = useState(false)
  const [toast, setToast] = useState<{ msg: string; type: 'ok' | 'err' | '' }>({
    msg: '',
    type: '',
  })

  const { data: pacotesFechados = 0, isLoading: loading } = useQuery({
    queryKey: ['shop-pacotes-fechados', isLogged],
    queryFn: async () => {
      try {
        const pacs = await api.listarPacotesFechados()
        const arr = pacs?.resultados?.pacotes ?? pacs?.pacotes ?? []
        return Array.isArray(arr) ? arr.length : pacs?.quantidade ?? 0
      } catch {
        return 0
      }
    },
  })

  const showToast = (msg: string, type: 'ok' | 'err') => {
    setToast({ msg, type })
    setTimeout(() => setToast({ msg: '', type: '' }), 2600)
  }

  const handleBuy = async (qty: number) => {
    try {
      await api.comprarPacotes(qty)
      await refreshGold()
      await queryClient.invalidateQueries({ queryKey: ['shop-pacotes-fechados'] })
      showToast(`✓ ${qty} pacote(s) comprado(s)!`, 'ok')
    } catch (err: any) {
      showToast(err.message || 'Erro na compra', 'err')
      throw err
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        className="ma-hero ma-chamfer"
        style={{
          background: 'var(--bg-panel)',
          border: '1px solid var(--line)',
          borderRadius: 'var(--radius-lg)',
          padding: '18px 22px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div className="ma-hero__grid" />
        <div className="ma-hero__vignette" />
        <div>
          <div className="ma-eyebrow" style={{ marginBottom: 8 }}>
            Loja
          </div>
          <h1 className="ma-title ma-title--gold" style={{ fontSize: 21, margin: 0, lineHeight: 1.1 }}>
            MIX <span style={{ color: 'var(--gold)' }}>SHOP</span>
          </h1>
          <div
            style={{
              fontSize: 13,
              color: 'var(--ink-muted)',
              marginTop: 4,
              fontFamily: "'Rajdhani',sans-serif",
            }}
          >
            Use seu Gold para comprar pacotes e itens
          </div>
        </div>

        <div
          style={{
            background: 'color-mix(in srgb, var(--gold) 10%, transparent)',
            border: '1px solid color-mix(in srgb, var(--gold) 30%, transparent)',
            borderRadius: 'var(--radius-md)',
            padding: '9px 14px',
            textAlign: 'center',
            minWidth: 116,
          }}
        >
          <div
            style={{
              fontSize: 11,
              color: 'color-mix(in srgb, var(--gold) 60%, transparent)',
              letterSpacing: 1.6,
              marginBottom: 3,
              fontFamily: "'Rajdhani',sans-serif",
              fontWeight: 700,
            }}
          >
            SEU SALDO
          </div>
          <div
            style={{
              fontFamily: "'Orbitron',monospace",
              fontSize: 20,
              fontWeight: 700,
              color: 'var(--gold)',
            }}
          >
            {gold.toLocaleString('pt-BR')}
          </div>
          <div
            style={{
              fontSize: 11,
              color: 'color-mix(in srgb, var(--gold) 82%, transparent)',
              fontFamily: "'Rajdhani',sans-serif",
              fontWeight: 700,
              letterSpacing: 0.8,
            }}
          >
            GOLD
          </div>
        </div>
      </div>

      {isLogged && (
        <div className='grid grid-cols-1 gap-3.5'>
          <div
            style={{
              background: 'color-mix(in srgb, var(--brand) 8%, transparent)',
              border: '1px solid color-mix(in srgb, var(--brand) 22%, transparent)',
              borderRadius: 'var(--radius-lg)',
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <img
                src='/uploads/figurinhas/pacote.png'
                alt='Pacote de figurinhas'
                style={{
                  width: 40,
                  height: 40,
                  objectFit: 'contain',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid color-mix(in srgb, var(--brand) 35%, transparent)',
                  background: 'rgba(255,255,255,.04)',
                  padding: 3,
                }}
              />
              <div>
                <div
                  style={{
                    fontSize: 11,
                    color: 'var(--ink-muted)',
                    letterSpacing: 1.5,
                    fontFamily: "'Rajdhani',sans-serif",
                    fontWeight: 700,
                    marginBottom: 3,
                  }}
                >
                  PACOTES FECHADOS
                </div>
                <div
                  style={{
                    fontFamily: "'Orbitron',monospace",
                    fontSize: 24,
                    fontWeight: 700,
                    color: 'var(--brand)',
                  }}
                >
                  {loading ? '—' : pacotesFechados}
                </div>
              </div>
            </div>
            <Btn
              onClick={() => setPage('album')}
              color='var(--brand)'
              size='lg'
              variant='outline'
              className='!text-sm sm:!text-[15px] min-h-[42px] sm:min-h-[46px] !px-4 sm:!px-5'
            >
              IR AO ÁLBUM →
            </Btn>
          </div>
        </div>
      )}

      <ShopT3
        playerName={String((user as any)?.nome || 'Jogador')}
        avatarUrl={(user as any)?.imagem || (user as any)?.jogador_imagem || null}
        isLogged={isLogged}
        onGoldChange={refreshGold}
        packsSlot={
      <Card
        title='Pacote de Figurinhas'
        titleStyle={{ paddingLeft: 5, marginTop: 2 }}
        badgeColor='var(--brand)'
      >
        <div className='grid grid-cols-1 xl:grid-cols-[220px_minmax(0,1fr)] gap-5 items-start'>
          <Pack3DCard
            frontSrc='/uploads/figurinhas/pacote.png'
            backSrc='/uploads/figurinhas/pacote_verso.png'
            label='Pacote de Figurinhas'
            accent='var(--brand)'
            fallbackIcon='📦'
          />
          <div>
            <p
              style={{
                fontSize: 18,
                color: 'var(--ink-muted)',
                fontFamily: "'Rajdhani',sans-serif",
                lineHeight: 1.6,
                marginBottom: 16,
              }}
            >
              Desbloqueie figurinhas com raridades variadas. Cada pacote contem 4 figurinhas. Clique no pacote
              para virar entre frente e verso.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              {[
                { label: 'Normal', pct: '60%', color: '#94a3b8' },
                { label: 'Épica', pct: '24%', color: 'var(--brand)' },
                { label: 'Lendária', pct: '12%', color: 'var(--gold)' },
                { label: 'Mítica', pct: '3%', color: '#ff22da' },
                { label: 'God', pct: '1%', color: '#2cadf8' },
              ].map((r) => (
                <div key={r.label} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <span
                    style={{
                      fontSize: 18,
                      color: r.color,
                      width: 65,
                      fontFamily: "'Rajdhani',sans-serif",
                      fontWeight: 700,
                    }}
                  >
                    {r.label}
                  </span>
                  <div
                    style={{
                      flex: 1,
                      height: 4,
                      background: 'rgba(255,255,255,.07)',
                      borderRadius: 'var(--radius-xs)',
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: r.pct,
                        background: r.color,
                        borderRadius: 'var(--radius-xs)',
                        boxShadow: `0 0 6px color-mix(in srgb, ${r.color} 53%, transparent)`,
                      }}
                    />
                  </div>
                  <span
                    style={{
                      fontSize: 11,
                      color: 'var(--ink-muted)',
                      width: 32,
                      textAlign: 'right',
                      fontFamily: "'Orbitron',monospace",
                    }}
                  >
                    {r.pct}
                  </span>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {isLogged ? (
                <>
                  <Btn
                    onClick={() => handleBuy(1).catch(() => {})}
                    color='var(--brand)'
                    size='lg'
                    className={SHOP_BUY_BTN_CLASS}
                  >
                    1 pacote · {PRICE_PACOTE}g
                  </Btn>
                  <Btn
                    onClick={() => handleBuy(5).catch(() => {})}
                    color='var(--brand)'
                    variant='outline'
                    size='lg'
                    className={SHOP_BUY_BTN_CLASS}
                  >
                    5 · {PRICE_PACOTE * 5}g
                  </Btn>
                  <Btn
                    onClick={() => handleBuy(10).catch(() => {})}
                    color='var(--brand)'
                    variant='outline'
                    size='lg'
                    className={SHOP_BUY_BTN_CLASS}
                  >
                    10 · {PRICE_PACOTE * 10}g
                  </Btn>
                  <Btn
                    onClick={() => setBuyModalOpen(true)}
                    color='var(--gold)'
                    variant='outline'
                    size='lg'
                    className={SHOP_BUY_BTN_CLASS}
                  >
                    Personalizado
                  </Btn>
                </>
              ) : (
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--ink-muted)',
                    fontFamily: "'Rajdhani',sans-serif",
                  }}
                >
                  Faça login para comprar
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>
        }
      />

      {buyModalOpen && (
        <BuyModal
          gold={gold}
          onClose={() => setBuyModalOpen(false)}
          onBuy={handleBuy}
        />
      )}
      <Toast msg={toast.msg} type={toast.type} />
    </div>
  )
}
