/**
 * MIX AWARDS T3 · Shop de cosméticos e itens sociais (FASE 2 — integrado ao backend)
 *
 * Catálogo, preços, ofertas, inventário e equipamento vêm de /api/shop-t3/*.
 * Toda compra debita Gold REAL no servidor (transação + idempotência).
 * Nenhum item altera pontos, rating, XP ou estatísticas.
 * A compra de pacotes de figurinha continua no card da aba Pacotes (endpoints antigos).
 */
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { trackSpotlight } from '@/components/ui/Card'
import * as api from '@/services/api'
import type { ShopT3Item as Item } from '@/services/api'

type Tab = 'pacotes' | 'perfil' | 'pick' | 'social' | 'ofertas'
type Rarity = Item['rarity']

const TABS: { id: Tab; label: string }[] = [
  { id: 'pacotes', label: 'Pacotes' },
  { id: 'perfil', label: 'Perfil' },
  { id: 'pick', label: 'Pick Mix' },
  { id: 'social', label: 'Social' },
  { id: 'ofertas', label: 'Ofertas da semana' },
]

const RARITY: Record<Rarity, { label: string; color: string }> = {
  normal: { label: 'Normal', color: 'var(--rarity-normal)' },
  epic: { label: 'Épica', color: 'var(--rarity-epic)' },
  legendary: { label: 'Lendária', color: 'var(--rarity-legendary)' },
  mythic: { label: 'Mítica', color: 'var(--rarity-mythic)' },
  god: { label: 'GOD', color: 'var(--rarity-god)' },
}

const CONSUMABLE = ['social', 'gift', 'concept']
const EQUIPPABLE = ['frame', 'banner', 'name', 'title', 'entry', 'pick', 'vs', 'sound']

export const shopAsset = (p: string) => `/shop-t3/assets/${p}`
const money = (n: number) => new Intl.NumberFormat('pt-BR').format(n)
const newKey = () => (crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`)

function playSound(name: 'click' | 'comprar' | 'mvp', enabled: boolean, force = false) {
  if (!enabled && !force) return
  const a = new Audio(shopAsset(`audio/${name}.wav`))
  a.volume = 0.3
  a.play().catch(() => {})
}

export function ShopT3({
  packsSlot,
  playerName,
  avatarUrl,
  isLogged,
  onGoldChange,
}: {
  packsSlot: ReactNode
  playerName: string
  avatarUrl?: string | null
  isLogged: boolean
  onGoldChange: () => Promise<void> | void
}) {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>('pacotes')
  const [search, setSearch] = useState('')
  const [rarity, setRarity] = useState<'all' | Rarity>('all')
  const [selectedId, setSelectedId] = useState('frame-neon')
  const [buying, setBuying] = useState<Item | null>(null)
  const [soundOn, setSoundOn] = useState(false)
  const [note, setNote] = useState<{ msg: string; err?: boolean } | null>(null)
  const [busy, setBusy] = useState('')

  const { data: catalog } = useQuery({ queryKey: ['shop-t3-catalog'], queryFn: api.shopT3Catalog, staleTime: 60_000 })
  const { data: me } = useQuery({ queryKey: ['shop-t3-me'], queryFn: api.shopT3Me, enabled: isLogged })
  const items = catalog?.items ?? []
  const offers = catalog?.offers ?? {}

  useEffect(() => {
    if (!note) return
    const t = window.setTimeout(() => setNote(null), 3600)
    return () => window.clearTimeout(t)
  }, [note])

  const owned = new Set(me?.ownedItemIds ?? [])
  const equipped = me?.equippedBySlot ?? {}
  const owns = (id: string) => owned.has(id)
  const onOffer = (it: Item) => offers[it.id] !== undefined

  const visible = useMemo(() => {
    const q = search.trim().toLocaleLowerCase('pt-BR')
    return items
      .filter((it) => (tab === 'ofertas' ? offers[it.id] !== undefined : it.tab === tab))
      .filter((it) => rarity === 'all' || it.rarity === rarity)
      .filter((it) => !q || `${it.name} ${it.group} ${it.desc}`.toLocaleLowerCase('pt-BR').includes(q))
  }, [items, offers, tab, rarity, search])

  const selected = items.find((i) => i.id === selectedId) ?? visible[0]

  const refresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['shop-t3-me'] }),
      queryClient.invalidateQueries({ queryKey: ['shop-t3-equipped'] }),
      queryClient.invalidateQueries({ queryKey: ['shop-t3-profile-social'] }),
      queryClient.invalidateQueries({ queryKey: ['shop-t3-feed'] }),
      onGoldChange(),
    ])
  }

  const changeTab = (t: Tab) => {
    setTab(t)
    const first = items.find((i) => (t === 'ofertas' ? onOffer(i) : i.tab === t))
    if (first) setSelectedId(first.id)
    playSound('click', soundOn)
  }

  const actionLabel = (it: Item) => {
    if (it.locked) return it.kind === 'concept' ? 'Conceito' : 'Conquista'
    if (!isLogged) return 'Entre para comprar'
    if (it.requires && !owns(it.requires) && !owns(it.id)) return 'Exige 4º slot'
    if (owns(it.id) && !CONSUMABLE.includes(it.kind)) {
      if (!EQUIPPABLE.includes(it.kind)) return 'Adquirido'
      return equipped[it.kind] === it.id ? 'Desequipar' : 'Equipar'
    }
    return it.kind === 'gift' ? 'Presentear' : 'Comprar'
  }

  const blockedOf = (it: Item) =>
    !!it.locked || !isLogged || (!!it.requires && !owns(it.requires) && !owns(it.id)) ||
    (owns(it.id) && !CONSUMABLE.includes(it.kind) && !EQUIPPABLE.includes(it.kind))

  const handleAction = async (it: Item) => {
    if (blockedOf(it)) return
    if (owns(it.id) && EQUIPPABLE.includes(it.kind)) {
      const off = equipped[it.kind] === it.id
      setBusy(it.id)
      try {
        await api.shopT3Equip(it.kind, off ? null : it.id)
        await refresh()
        setNote({ msg: off ? `${it.name} removido.` : `${it.name} equipado.` })
        playSound('click', soundOn)
      } catch (e: any) {
        setNote({ msg: e?.message || 'Erro ao equipar.', err: true })
      } finally {
        setBusy('')
      }
      return
    }
    setBuying(it)
  }

  const confirmBuy = async (it: Item, extra: { recipientId?: number; giftItemId?: string; message?: string; targetId?: number }, key: string) => {
    setBusy(it.id)
    try {
      const r = await api.shopT3Purchase({ itemId: it.id, idempotencyKey: key, ...extra })
      await refresh()
      setBuying(null)
      playSound(it.kind === 'sound' ? 'mvp' : 'comprar', soundOn)
      setNote({
        msg:
          it.kind === 'gift' ? `🎁 Presente enviado! −${money(r.chargedGold)} gold`
          : it.effect === 'prank' ? 'Placa enviada — aparece quando o amigo aceitar.'
          : `✓ ${it.name} · −${money(r.chargedGold)} gold`,
      })
    } catch (e: any) {
      setNote({ msg: e?.message || 'Erro na compra.', err: true })
    } finally {
      setBusy('')
    }
  }

  return (
    <div className='shop3'>
      <section className='shop3-strip ma-panel'>
        <div className='shop3-strip__item'>
          <span className='ma-eyebrow ma-eyebrow--plain'>Itens adquiridos</span>
          <b>{isLogged ? owned.size : '—'}</b>
        </div>
        <div className='shop3-strip__item'>
          <span className='ma-eyebrow ma-eyebrow--plain'>Equipados</span>
          <b>{isLogged ? Object.keys(equipped).length : '—'}</b>
        </div>
        <span className='shop3-strip__note'>✓ Itens cosméticos e sociais — não alteram pontos, rating, XP ou estatísticas</span>
        <button type='button' className='ma-btn ma-btn--sm' aria-pressed={soundOn} onClick={() => setSoundOn((v) => !v)} title='Sons da loja (desligados por padrão)'>
          {soundOn ? '🔊 Som' : '🔇 Som'}
        </button>
      </section>

      {isLogged && me && <SocialInbox me={me} onChanged={refresh} setNote={setNote} />}

      <div className='ma-tabs' role='tablist' aria-label='Categorias do Shop'>
        {TABS.map((t) => (
          <button key={t.id} role='tab' aria-selected={tab === t.id} className='ma-tab' onClick={() => changeTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'pacotes' ? (
        packsSlot
      ) : (
        <>
          <div className='shop3-toolbar'>
            <input type='search' className='shop3-search' placeholder='Buscar moldura, emote, banner…' value={search} onChange={(e) => setSearch(e.target.value)} aria-label='Buscar itens' />
            <select className='shop3-select' value={rarity} onChange={(e) => setRarity(e.target.value as any)} aria-label='Filtrar raridade'>
              <option value='all'>Todas as raridades</option>
              {(Object.keys(RARITY) as Rarity[]).map((r) => <option key={r} value={r}>{RARITY[r].label}</option>)}
            </select>
            <span className='ma-mono' style={{ color: 'var(--ink-muted)' }}>{visible.length} {visible.length === 1 ? 'item' : 'itens'}</span>
            {tab === 'ofertas' && catalog?.offersEndAt && (
              <span className='shop3-offer-clock'>Até {new Date(catalog.offersEndAt).toLocaleDateString('pt-BR')}</span>
            )}
          </div>

          <div className='shop3-layout'>
            <div className='shop3-grid ma-stagger'>
              {!catalog && <div className='shop3-empty'>Carregando catálogo…</div>}
              {catalog && visible.length === 0 && <div className='shop3-empty'>Nada encontrado — tente outra busca ou raridade.</div>}
              {visible.map((it) => {
                const has = owns(it.id)
                const price = it.effectivePrice
                const meta = RARITY[it.rarity]
                const isEquipped = equipped[it.kind] === it.id
                return (
                  <article
                    key={it.id}
                    className={`shop3-card ma-card ${selected?.id === it.id ? 'is-selected' : ''}`}
                    style={{ ['--rc' as string]: meta.color }}
                    tabIndex={0}
                    onMouseEnter={() => setSelectedId(it.id)}
                    onFocus={() => setSelectedId(it.id)}
                    onMouseMove={trackSpotlight}
                  >
                    <div className='shop3-card__art'>
                      <img src={shopAsset(it.art)} alt='' loading='lazy' className={it.art.endsWith('.svg') ? 'is-vector' : ''} />
                      <span className='shop3-card__tag'>{it.tag ?? it.group}</span>
                      {has && <span className='shop3-card__owned'>{isEquipped ? 'Equipado' : 'Adquirido'}</span>}
                      {price < it.price && <span className='shop3-card__off'>−{Math.round((1 - price / it.price) * 100)}%</span>}
                    </div>
                    <div className='shop3-card__body'>
                      <span className='shop3-card__group'>{it.group}</span>
                      <h3>{it.name}</h3>
                      <p>{it.desc}</p>
                      <div className='shop3-card__foot'>
                        <span className='shop3-card__rarity' style={{ color: meta.color }}>◆ {meta.label}</span>
                        <span className='shop3-card__price'>
                          {it.locked ? 'Conquista' : (
                            <>
                              {price < it.price && <s>{money(it.price)}</s>}
                              {it.kind === 'gift' ? 'preço do item' : money(price)} {it.kind !== 'gift' && <small>gold</small>}
                            </>
                          )}
                        </span>
                      </div>
                      <button
                        type='button'
                        className={`ma-btn ma-btn--sm ${has ? '' : 'ma-btn--gold'} shop3-card__buy`}
                        disabled={blockedOf(it) || busy === it.id}
                        onClick={() => handleAction(it)}
                      >
                        {busy === it.id ? '…' : actionLabel(it)}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>

            {selected && (
              <LivePreview
                item={selected}
                playerName={playerName}
                avatarUrl={avatarUrl}
                actionLabel={actionLabel(selected)}
                blocked={blockedOf(selected) || busy === selected.id}
                onAction={() => handleAction(selected)}
                onPlayMvp={() => playSound('mvp', soundOn, true)}
              />
            )}
          </div>
        </>
      )}

      {buying && (
        <BuyDialog
          item={buying}
          items={items}
          gold={me?.gold ?? 0}
          myJogadorId={me?.jogadorId ?? 0}
          busy={busy === buying.id}
          onCancel={() => setBuying(null)}
          onConfirm={(extra, key) => confirmBuy(buying, extra, key)}
        />
      )}

      {note && <div className='shop3-note' role='status' style={note.err ? { borderColor: 'var(--negative)', color: 'var(--negative)' } : undefined}>{note.msg}</div>}
    </div>
  )
}

// ─── Pedidos de placa (consentimento) e minhas mensagens ativas ───────────
function SocialInbox({
  me, onChanged, setNote,
}: { me: api.ShopT3Me; onChanged: () => Promise<void>; setNote: (n: { msg: string; err?: boolean }) => void }) {
  const active = me.mySocial.filter((s) => s.status === 'ativo' || s.status === 'pendente_consentimento')
  if (!me.pendingConsents.length && !active.length) return null
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); await onChanged(); setNote({ msg: ok }) } catch (e: any) { setNote({ msg: e?.message || 'Erro.', err: true }) }
  }
  const label = (t: string) => (t === 'shout' ? 'Shoutout' : t === 'mural' ? 'Recado no mural' : 'Placa de zoeira')
  return (
    <section className='shop3-inbox ma-panel'>
      {me.pendingConsents.map((p) => (
        <div key={`p${p.id}`} className='shop3-inbox__row'>
          <span>🪧 <b>{p.autor}</b> quer colocar uma placa de zoeira no seu perfil{p.conteudo ? `: “${p.conteudo}”` : ''}</span>
          <span style={{ display: 'flex', gap: 6 }}>
            <button type='button' className='ma-btn ma-btn--sm' onClick={() => act(() => api.shopT3Consent(p.id, true), 'Placa aceita por 24h.')}>Aceitar</button>
            <button type='button' className='ma-btn ma-btn--sm' onClick={() => act(() => api.shopT3Consent(p.id, false), 'Placa recusada.')}>Recusar</button>
          </span>
        </div>
      ))}
      {active.map((s) => (
        <div key={`s${s.id}`} className='shop3-inbox__row'>
          <span>
            {label(s.tipo)} {s.status === 'pendente_consentimento' ? '· aguardando aceite' : s.expira_em ? `· até ${new Date(s.expira_em).toLocaleString('pt-BR', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' })}` : ''}
            {s.conteudo ? ` — “${s.conteudo}”` : ''}
          </span>
          <button type='button' className='ma-btn ma-btn--sm' onClick={() => act(() => api.shopT3RemoveSocial(s.id), 'Removido.')}>Remover</button>
        </div>
      ))}
    </section>
  )
}

// ─── Live preview ──────────────────────────────────────────────────────────
function LivePreview({
  item, playerName, avatarUrl, actionLabel, blocked, onAction, onPlayMvp,
}: {
  item: Item; playerName: string; avatarUrl?: string | null; actionLabel: string; blocked: boolean; onAction: () => void; onPlayMvp: () => void
}) {
  const meta = RARITY[item.rarity]
  const frame = item.frame || (item.rarity === 'god' ? 'prisma' : item.rarity === 'legendary' ? 'inferno' : item.rarity === 'mythic' ? 'circuito' : 'neon')
  const bannerBg = ['banner', 'vs', 'pick'].includes(item.kind)
    ? `linear-gradient(0deg, var(--bg-panel), transparent 70%), url("${shopAsset(item.art)}") center/cover`
    : 'linear-gradient(110deg, color-mix(in srgb, var(--brand-deep) 45%, var(--bg-raised)), var(--bg-raised))'
  const subtitle = item.kind === 'title' ? item.effect : item.kind === 'slot' ? `Vitrine de ${item.effect}` : 'Temporada 3'
  const line =
    item.kind === 'emote' ? `Reação no Pick Mix: ${String(item.effect).toUpperCase()}` :
    item.kind === 'social' ? (item.effect === 'shout' ? `KILL FEED · ${playerName}: sua mensagem aqui` : item.effect === 'mural' ? `MURAL · ${playerName}: seu recado em destaque` : 'Só aparece depois que o amigo aceitar') :
    item.kind === 'concept' ? 'Conceito visual sem apostas nem débito de Gold.' :
    item.kind === 'pick' ? `PICK MIX · O capitão escolheu ${playerName} ✦` :
    item.kind === 'vs' ? 'CT 5 × 5 TR · tela de confronto' : null

  return (
    <aside className='shop3-preview ma-panel' data-effect={item.kind === 'entry' ? item.effect : undefined} aria-live='polite'>
      <span className='ma-eyebrow'>Live preview</span>
      <div className='shop3-preview__banner' key={item.id + '-b'} style={{ background: bannerBg }}>
        <div className='shop3-preview__avatar'>
          {avatarUrl ? <img src={avatarUrl} alt='' className='shop3-preview__photo' /> : <span className='shop3-preview__photo is-initial'>{playerName.slice(0, 1).toUpperCase()}</span>}
          {item.kind === 'frame' || item.kind === 'pick' || item.rarity === 'god' ? (
            <img src={shopAsset(`frames/avatar-${frame}.svg`)} alt='' aria-hidden className='shop3-preview__frame' />
          ) : null}
        </div>
        <div className='shop3-preview__who'>
          <b className={`shop3-nick ${item.kind === 'name' ? `is-${item.effect}` : ''}`}>{playerName}</b>
          <span>{subtitle}</span>
        </div>
      </div>
      {item.kind === 'emote' && <img src={shopAsset(item.art)} alt='' className='shop3-preview__emote' />}
      {line && <div className='shop3-preview__line'>{line}</div>}
      <h4 className='shop3-preview__name'>{item.name}</h4>
      <p className='shop3-preview__desc'>{item.desc}</p>
      <div className='shop3-preview__meta'>
        <span style={{ color: meta.color, fontWeight: 800 }}>◆ {meta.label}</span>
        <span style={{ color: 'var(--gold)' }}>{item.locked ? 'Exclusivo' : item.kind === 'gift' ? 'Preço do item' : `${money(item.effectivePrice)} gold`}</span>
      </div>
      {item.kind === 'sound' && <button type='button' className='ma-btn ma-btn--sm' onClick={onPlayMvp}>▶ Ouvir vinheta</button>}
      <button type='button' className='ma-btn ma-btn--primary' disabled={blocked} onClick={onAction} style={{ width: '100%' }}>
        {actionLabel}
      </button>
    </aside>
  )
}

// ─── Modal de compra ───────────────────────────────────────────────────────
function BuyDialog({
  item, items, gold, myJogadorId, busy, onCancel, onConfirm,
}: {
  item: Item; items: Item[]; gold: number; myJogadorId: number; busy: boolean
  onCancel: () => void
  onConfirm: (extra: { recipientId?: number; giftItemId?: string; message?: string; targetId?: number }, key: string) => void
}) {
  // uma chave por abertura do modal: clicar 2x / reenviar não cobra em dobro
  const keyRef = useRef(newKey())
  const giftOptions = items.filter((i) => !i.locked && !CONSUMABLE.includes(i.kind))
  const [giftId, setGiftId] = useState(giftOptions[0]?.id ?? '')
  const [playerId, setPlayerId] = useState<number>(0)
  const [message, setMessage] = useState('')
  const [consent, setConsent] = useState(false)
  const needsPlayer = item.kind === 'gift' || item.effect === 'prank'
  const needsMessage = item.effect === 'mural' || item.effect === 'shout'
  const giftItem = items.find((i) => i.id === giftId)
  const price = item.kind === 'gift' ? Math.max(item.price, giftItem?.effectivePrice ?? 0) : item.effectivePrice
  const after = gold - price

  const { data: players = [] } = useQuery({
    queryKey: ['shop-t3-players'],
    enabled: needsPlayer,
    queryFn: async () => {
      const list = await api.listarJogadores().catch(() => [])
      return (Array.isArray(list) ? list : [])
        .map((j: any) => ({ id: Number(j.id), nome: String(j.nome || '') }))
        .filter((j) => j.id > 0 && j.id !== myJogadorId && j.nome)
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
    },
  })

  const valid =
    after >= 0 &&
    (!needsPlayer || playerId > 0) &&
    (!needsMessage || message.trim().length >= 3) &&
    (item.effect !== 'prank' || consent)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onCancel() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onCancel])

  const submit = () => {
    if (!valid || busy) return
    const extra: { recipientId?: number; giftItemId?: string; message?: string; targetId?: number } = {}
    if (item.kind === 'gift') { extra.recipientId = playerId; extra.giftItemId = giftId }
    if (item.effect === 'prank') { extra.targetId = playerId; if (message.trim()) extra.message = message.trim() }
    if (needsMessage) extra.message = message.trim()
    onConfirm(extra, keyRef.current)
  }

  return createPortal(
    <div className='ach-modal-backdrop' onClick={(e) => { if (e.target === e.currentTarget) onCancel() }}>
      <div className='shop3-dialog ma-panel' role='dialog' aria-modal='true' aria-label={item.kind === 'gift' ? 'Presentear' : 'Confirmar compra'}>
        <div className='shop3-dialog__head'>
          <span className='ma-eyebrow'>{item.kind === 'gift' ? 'Presentear um amigo' : 'Confirmar compra'}</span>
          <button type='button' className='ma-btn ma-btn--icon' style={{ width: 34, height: 34 }} onClick={onCancel} aria-label='Fechar'>×</button>
        </div>
        <div className='shop3-dialog__item'>
          <img src={shopAsset((item.kind === 'gift' && giftItem ? giftItem : item).art)} alt='' />
          <div>
            <b>{item.kind === 'gift' && giftItem ? giftItem.name : item.name}</b>
            <p>{item.kind === 'gift' && giftItem ? giftItem.desc : item.desc}</p>
          </div>
        </div>

        {item.kind === 'gift' && (
          <label className='shop3-field'>
            <span>Item do presente</span>
            <select className='shop3-select' value={giftId} onChange={(e) => setGiftId(e.target.value)}>
              {giftOptions.map((g) => <option key={g.id} value={g.id}>{g.name} · {money(Math.max(item.price, g.effectivePrice))} gold</option>)}
            </select>
          </label>
        )}
        {needsPlayer && (
          <label className='shop3-field'>
            <span>{item.kind === 'gift' ? 'Para quem' : 'Jogador da placa'}</span>
            <select className='shop3-select' value={playerId} onChange={(e) => setPlayerId(Number(e.target.value))}>
              <option value={0}>Selecione um jogador…</option>
              {players.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
            </select>
          </label>
        )}
        {(needsMessage || item.effect === 'prank') && (
          <label className='shop3-field'>
            <span>{item.effect === 'prank' ? 'Texto da placa (opcional)' : 'Mensagem'} ({message.length}/80)</span>
            <input className='shop3-search' value={message} onChange={(e) => setMessage(e.target.value.slice(0, 80))} placeholder='Mensagem curta' />
          </label>
        )}
        {item.effect === 'prank' && (
          <label className='shop3-consent'>
            <input type='checkbox' checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            Entendo que a placa só aparece se o jogador aceitar, e que ele pode removê-la de graça a qualquer momento.
          </label>
        )}

        <div className='shop3-dialog__sum'>
          <span>Preço</span><b style={{ color: 'var(--gold)' }}>{money(price)} gold</b>
          <span>Seu Gold</span><b>{money(gold)}</b>
          <span>Depois</span><b style={{ color: after < 0 ? 'var(--negative)' : 'var(--ink)' }}>{money(after)}</b>
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button type='button' className='ma-btn ma-btn--sm' onClick={onCancel}>Cancelar</button>
          <button type='button' className='ma-btn ma-btn--sm ma-btn--primary' disabled={!valid || busy} onClick={submit}>
            {busy ? 'Processando…' : after < 0 ? 'Gold insuficiente' : item.kind === 'gift' ? 'Enviar presente' : 'Confirmar compra'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
