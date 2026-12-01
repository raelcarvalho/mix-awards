import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import * as api from '@/services/api'

interface User {
  id: number
  nome: string
  email: string
  usuario_admin?: boolean
  steam_id?: string
  steam_profile_url?: string
  steam_persona?: string
  gc_id?: number
  gc_profile_url?: string
  gc_nick?: string
  gold?: number
  jogador_id?: number
  imagem?: string
  jogador_imagem?: string
  avatar?: string
  avatar_url?: string
  steam_avatar?: string
}

interface AuthCtx {
  user: User | null
  gold: number
  jogadorId: number | null
  isAdmin: boolean
  isLogged: boolean
  loading: boolean
  login: (email: string, senha: string) => Promise<void>
  logout: () => Promise<void>
  refreshGold: () => Promise<void>
  /** T3 · barra de XP do header */
  level: number
  levelPontos: number
}

const Ctx = createContext<AuthCtx>({} as AuthCtx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(api.getUser() as User | null)
  const [gold, setGold] = useState(0)
  const [level, setLevel] = useState(0)
  const [levelPontos, setLevelPontos] = useState(0)
  const [loading, setLoading] = useState(false)

  const refreshGold = useCallback(async () => {
    if (!api.getUser()) return
    try {
      const data = await api.meuGold()
      const resolvedNick = String(data.gc_nick || data.nome || '').trim()
      setGold(data.gold ?? 0)
      setLevel(Number(data.level) || 0)
      setLevelPontos(Number(data.level_pontos) || 0)
      setUser((prev) =>
        prev
          ? {
              ...prev,
              ...(resolvedNick ? { nome: resolvedNick, gc_nick: resolvedNick } : {}),
              gold: data.gold ?? prev.gold ?? 0,
              jogador_id:
                data.jogador_id ?? prev.jogador_id ?? undefined,
              imagem: data.imagem ?? prev.imagem,
              jogador_imagem: data.imagem ?? prev.jogador_imagem,
            }
          : prev
      )
      const u = api.getUser()
      if (u) {
        api.setAuth('', {
          ...u,
          ...(resolvedNick ? { nome: resolvedNick, gc_nick: resolvedNick } : {}),
          gold: data.gold,
          jogador_id: data.jogador_id ?? u.jogador_id,
          imagem: data.imagem ?? u.imagem,
          jogador_imagem: data.imagem ?? u.jogador_imagem,
        })
      }
    } catch {}
  }, [])

  useEffect(() => {
    if (api.getUser()) refreshGold()
  }, [refreshGold])

  const login = async (email: string, senha: string) => {
    setLoading(true)
    try {
      const data = await api.login(email, senha)
      const rawToken = data?.resultados?.token
      const token =
        (rawToken && typeof rawToken === 'object' ? rawToken.token : rawToken) ||
        data?.token?.token ||
        data?.token
      const usuario = data?.resultados?.usuario || data?.usuario
      if (usuario) {
        api.setAuth(token || '', usuario)
        setUser(usuario)
        await refreshGold()
      }
    } finally {
      setLoading(false)
    }
  }

  const logout = async () => {
    await api.logout()
    api.clearAuth()
    setUser(null)
    setGold(0)
  }

  return (
    <Ctx.Provider value={{
      user, gold,
      jogadorId: user?.jogador_id ?? null,
      isAdmin: !!user?.usuario_admin,
      isLogged: !!user,
      loading, login, logout, refreshGold, level, levelPontos,
    }}>
      {children}
    </Ctx.Provider>
  )
}

export const useAuth = () => useContext(Ctx)
