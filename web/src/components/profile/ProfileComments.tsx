import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Card } from '@/components/ui/Card'
import * as api from '@/services/api'

interface Comentario {
  id: number
  texto: string
  created_at: string
  autor_id: number
  autor_nome: string
  autor_imagem?: string
}

const MAX = 500

function formatDate(v: string) {
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.toLocaleDateString('pt-BR')} às ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
}

export default function ProfileComments({
  jogadorId,
  isLogged,
  onGoldChange,
  isAdmin = false,
  myJogadorId = 0,
}: {
  jogadorId: number
  isLogged: boolean
  isAdmin?: boolean
  myJogadorId?: number
  onGoldChange?: () => void
}) {
  const qc = useQueryClient()
  const [page, setPage] = useState(1)
  const [texto, setTexto] = useState('')
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const { data, isPending } = useQuery({
    queryKey: ['perfil-comentarios', jogadorId, page],
    queryFn: () => api.listarComentarios(jogadorId, page),
    enabled: jogadorId > 0,
  })

  const comentarios: Comentario[] = data?.data ?? []
  const lastPage = Number(data?.lastPage || 1)
  const total = Number(data?.total || 0)
  const custo = Number(data?.custo || 10)

  const enviar = async () => {
    if (!texto.trim() || sending) return
    setSending(true)
    setMsg(null)
    try {
      await api.comentarPerfil(jogadorId, texto.trim())
      setTexto('')
      setPage(1)
      setMsg({ ok: true, text: `Comentário publicado (−${custo} gold).` })
      qc.invalidateQueries({ queryKey: ['perfil-comentarios', jogadorId] })
      onGoldChange?.()
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'Erro ao comentar.' })
    } finally {
      setSending(false)
    }
  }

  const excluir = async (id: number) => {
    if (!window.confirm('Excluir este comentário?')) return
    try {
      await api.excluirComentario(jogadorId, id)
      if (comentarios.length === 1 && page > 1) setPage(page - 1)
      qc.invalidateQueries({ queryKey: ['perfil-comentarios', jogadorId] })
    } catch (e: any) {
      setMsg({ ok: false, text: e?.message || 'Erro ao excluir.' })
    }
  }

  const pageBtn =(label: string, target: number, disabled: boolean) => (
    <button
      key={label}
      disabled={disabled}
      onClick={() => setPage(target)}
      style={{
        minWidth: 28,
        height: 26,
        padding: '0 8px',
        border: '1px solid var(--line-strong)',
        borderRadius: 4,
        background: target === page && label !== '<' && label !== '>' ? 'var(--brand)' : 'transparent',
        color: disabled ? 'var(--ink-faint)' : 'var(--ink)',
        cursor: disabled ? 'default' : 'pointer',
        fontWeight: 700,
      }}
    >
      {label}
    </button>
  )

  const pages = Array.from({ length: lastPage }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === lastPage || Math.abs(p - page) <= 2
  )

  return (
    <Card title="Comentários">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <span style={{ color: 'var(--ink-muted)', fontSize: 13 }}>
          {total} comentário{total === 1 ? '' : 's'}
        </span>
        {lastPage > 1 && (
          <div style={{ display: 'flex', gap: 4 }}>
            {pageBtn('<', page - 1, page <= 1)}
            {pages.map((p) => pageBtn(String(p), p, p === page))}
            {pageBtn('>', page + 1, page >= lastPage)}
          </div>
        )}
      </div>

      {isLogged ? (
        <div style={{ marginBottom: 16 }}>
          <textarea
            value={texto}
            maxLength={MAX}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Comentar..."
            rows={3}
            style={{
              width: '100%',
              resize: 'vertical',
              background: 'rgba(255,255,255,.04)',
              border: '1px solid var(--line-strong)',
              borderRadius: 'var(--radius-sm)',
              color: 'var(--ink)',
              padding: 10,
              fontFamily: 'inherit',
              fontSize: 14,
              boxSizing: 'border-box',
            }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, gap: 8 }}>
            <span style={{ fontSize: 12, color: msg ? (msg.ok ? 'var(--positive)' : 'var(--negative)') : 'var(--ink-faint)' }}>
              {msg?.text ?? `${texto.length}/${MAX}`}
            </span>
            <button
              onClick={enviar}
              disabled={!texto.trim() || sending}
              style={{
                padding: '6px 14px',
                borderRadius: 'var(--radius-sm)',
                border: 'none',
                background: 'var(--gold)',
                color: '#1a1a1a',
                fontWeight: 800,
                cursor: !texto.trim() || sending ? 'default' : 'pointer',
                opacity: !texto.trim() || sending ? 0.5 : 1,
              }}
            >
              {sending ? 'Enviando...' : `Comentar · ${custo} gold`}
            </button>
          </div>
        </div>
      ) : (
        <div style={{ color: 'var(--ink-muted)', fontSize: 13, marginBottom: 16 }}>Faça login para comentar.</div>
      )}

      {isPending ? (
        <div style={{ color: 'var(--ink-muted)', fontSize: 13 }}>Carregando...</div>
      ) : comentarios.length === 0 ? (
        <div style={{ color: 'var(--ink-muted)', fontSize: 13 }}>Nenhum comentário ainda. Seja o primeiro!</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {comentarios.map((c) => (
            <div key={c.id} style={{ display: 'flex', gap: 12 }}>
              {c.autor_imagem ? (
                <img src={c.autor_imagem} alt="" style={{ width: 36, height: 36, borderRadius: 4, objectFit: 'cover', flexShrink: 0 }} />
              ) : (
                <div style={{ width: 36, height: 36, borderRadius: 4, background: 'rgba(255,255,255,.08)', flexShrink: 0 }} />
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                  <span style={{ color: 'var(--ink)', fontWeight: 700, fontSize: 14 }}>{c.autor_nome}</span>
                  {(isAdmin || (myJogadorId > 0 && Number(c.autor_id) === myJogadorId)) && (
                    <button
                      onClick={() => excluir(c.id)}
                      title="Excluir comentário"
                      style={{ background: 'none', border: 'none', color: 'var(--ink-faint)', cursor: 'pointer', fontSize: 12 }}
                    >
                      Excluir
                    </button>
                  )}
                </div>
                <div style={{ color: 'var(--ink-faint)', fontSize: 12, marginBottom: 4 }}>{formatDate(c.created_at)}</div>
                <div style={{ color: 'var(--ink)', fontSize: 14, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{c.texto}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  )
}
