import { ReactNode } from 'react'

interface Props {
  eyebrow?: string
  title: string
  titleAccent?: string
  accentColor?: string
  subtitle?: string
  action?: ReactNode
  /** @deprecated T3: o fundo é sempre bg-panel + grade tática */
  gradient?: string
  borderColor?: string
}

/**
 * Cabeçalho de página T3: painel chanfrado, grade tática com vinheta brand 8%,
 * eyebrow com diamante e título "palavra branca + palavra-chave colorida".
 */
export function PageHeader({
  eyebrow,
  title,
  titleAccent,
  accentColor = 'var(--brand)',
  subtitle,
  action,
  borderColor,
}: Props) {
  return (
    <div
      className="ma-hero ma-panel ma-chamfer p-6 flex justify-between items-center gap-5 flex-wrap"
      style={{ borderColor: borderColor ?? 'var(--line)' }}
    >
      <div className="ma-hero__grid" />
      <div className="ma-hero__vignette" />

      <div style={{ position: 'relative', zIndex: 1 }}>
        {eyebrow && (
          <p className="ma-eyebrow mb-2" style={{ ['--eyebrow-accent' as string]: accentColor }}>
            {eyebrow.replace(/^[◆◈▸•·\s]+/, '')}
          </p>
        )}
        <h1 className="ma-title m-0 leading-tight" style={{ fontSize: 'clamp(20px, 3vw, 28px)' }}>
          {title}{' '}
          {titleAccent && <span style={{ color: accentColor }}>{titleAccent}</span>}
        </h1>
        {subtitle && (
          <p className="text-sm font-rajdhani font-medium mt-1.5" style={{ color: 'var(--ink-muted)' }}>
            {subtitle}
          </p>
        )}
      </div>

      {action && (
        <div style={{ position: 'relative', zIndex: 1, flexShrink: 0 }}>
          {action}
        </div>
      )}
    </div>
  )
}
