import { ReactNode, CSSProperties, MouseEvent } from 'react'

/** Spotlight radial seguindo o mouse (--x/--y) — usado por .ma-card */
export function trackSpotlight(e: MouseEvent<HTMLElement>) {
  const el = e.currentTarget
  const r = el.getBoundingClientRect()
  el.style.setProperty('--x', `${e.clientX - r.left}px`)
  el.style.setProperty('--y', `${e.clientY - r.top}px`)
}

// ─── Card ───────────────────────────────────────────────────────────────────
interface CardProps {
  title?: string
  sub?: string
  badge?: string
  badgeColor?: string
  action?: ReactNode
  centerTitle?: boolean
  headerGap?: number | string
  children: ReactNode
  className?: string
  style?: CSSProperties
  titleStyle?: CSSProperties
}

export function Card({
  title,
  sub,
  badge,
  badgeColor = 'var(--brand)',
  action,
  centerTitle = false,
  headerGap = 20,
  children,
  className = '',
  style,
  titleStyle,
}: CardProps) {
  return (
    <div
      className={`ma-panel flex flex-col ${className}`}
      style={{ padding: 'var(--space-6)', borderRadius: 'var(--radius-lg)', ...style }}
    >
      {(title || badge || action) && (
        <div
          className={centerTitle ? 'relative' : 'flex justify-between items-start'}
          style={{ marginBottom: typeof headerGap === 'number' ? `${headerGap}px` : headerGap }}
        >
          <div style={centerTitle ? { textAlign: 'center', width: '100%' } : undefined}>
            {sub && (
              <p className="ma-eyebrow mb-1"
                style={{ justifyContent: centerTitle ? 'center' : undefined }}>
                {sub}
              </p>
            )}
            {title && (
              <h2
                className="text-lg font-bold text-white font-rajdhani"
                style={{ textAlign: centerTitle ? 'center' : undefined, ...titleStyle }}
              >
                {title}
              </h2>
            )}
          </div>
          <div
            className="flex gap-2 items-center"
            style={centerTitle ? { position: 'absolute', right: 0, top: 0 } : undefined}
          >
            {badge && (
              <span className="ma-badge" style={{ color: badgeColor }}>
                {badge}
              </span>
            )}
            {action}
          </div>
        </div>
      )}
      {children}
    </div>
  )
}

// ─── StatCard ────────────────────────────────────────────────────────────────
interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  icon?: string
  color?: string
}

export function StatCard({ label, value, sub, icon, color = 'var(--brand)' }: StatCardProps) {
  // Número em ink; só Gold usa a cor gold. Delta/contexto na cor do papel.
  const isGold = color === 'var(--gold)'
  return (
    <div className="ma-card ma-chamfer ma-stat-card overflow-hidden cursor-default" onMouseMove={trackSpotlight}
      style={{ ['--role' as string]: color }}>
      <div className="flex justify-between items-start mb-3">
        <span className="ma-eyebrow" style={{ ['--eyebrow-accent' as string]: color }}>{label}</span>
        {icon && <span className="text-xl">{icon}</span>}
      </div>
      <div className="ma-stat" style={{ fontSize: 28, lineHeight: '32px', color: isGold ? 'var(--gold)' : 'var(--ink)', marginBottom: 6 }}>
        {value}
      </div>
      {sub && <div className="text-[13px] font-bold font-rajdhani" style={{ color }}>{sub}</div>}
      <div className="ma-stat-card__bar" />
    </div>
  )
}

// ─── Btn ─────────────────────────────────────────────────────────────────────
interface BtnProps {
  children: ReactNode
  onClick?: () => void
  color?: string
  variant?: 'solid' | 'outline' | 'ghost'
  disabled?: boolean
  fullWidth?: boolean
  size?: 'sm' | 'md' | 'lg'
  type?: 'button' | 'submit'
  className?: string
}

const SIZE_CLASS = { sm: 'ma-btn--sm', md: '', lg: '' }

/**
 * Botão T3: primário (brand), gold (economia) ou secundário (borda line-strong).
 * `color` é mapeado para a variante: brand → primário, gold → gold, demais → secundário colorido.
 */
export function Btn({
  children, onClick, color = 'var(--brand)',
  variant = 'solid', disabled, fullWidth,
  size = 'md', type = 'button', className = '',
}: BtnProps) {
  const isGold = color === 'var(--gold)'
  const isBrand = color === 'var(--brand)'
  const variantClass =
    variant === 'solid' && isBrand ? 'ma-btn--primary'
    : isGold && variant !== 'ghost' ? 'ma-btn--gold'
    : ''
  const style: CSSProperties = {}
  if (!variantClass) {
    if (variant === 'ghost') style.borderColor = 'transparent'
    else if (variant === 'solid') { style.borderColor = color; style.background = `color-mix(in srgb, ${color} 14%, transparent)` }
    if (!isBrand) style.color = color
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled}
      className={`ma-btn ${variantClass} ${SIZE_CLASS[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      style={style}>
      {children}
    </button>
  )
}

// ─── Toast ───────────────────────────────────────────────────────────────────
export function Toast({ msg, type }: { msg: string; type: 'ok' | 'err' | '' }) {
  if (!msg) return null
  const color = type === 'ok' ? 'var(--positive)' : 'var(--negative)'
  return (
    <div
      className="fixed bottom-8 left-1/2 -translate-x-1/2 px-6 py-3 font-rajdhani font-bold text-sm tracking-wide z-50 backdrop-blur-md"
      style={{
        borderRadius: 'var(--radius-md)',
        background: `color-mix(in srgb, ${color} 15%, var(--bg-panel))`,
        border: `1px solid ${color}`,
        color,
        boxShadow: `0 0 24px color-mix(in srgb, ${color} 13%, transparent)`,
      }}
    >
      {msg}
    </div>
  )
}
