import { type MouseEvent, useState } from 'react'
import { prefersReducedMotion } from '@/hooks/useCounter'
import { RARITY_STYLE, type SlotView } from './types'
import { updateHoloPointerVars } from './utils'
import ZeusStormOverlay from './ZeusStormOverlay'

export default function AlbumCard({
  slot,
  onClick,
  onAcknowledgeNew,
}: {
  slot: SlotView
  onClick: () => void
  onAcknowledgeNew: (figurinhaId: number) => void
}) {
  const rarity = RARITY_STYLE[slot.raridade]

  const [flipping, setFlipping] = useState(false)

  // Tilt 3D (até 6°) + ponteiro do holo
  const onMouseMove = (e: MouseEvent<HTMLButtonElement>) => {
    updateHoloPointerVars(e.currentTarget, e.clientX, e.clientY)
    if (prefersReducedMotion() || flipping) return
    const r = e.currentTarget.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width
    const py = (e.clientY - r.top) / r.height
    e.currentTarget.style.setProperty('--tilt-x', `${(0.5 - py) * 12}deg`)
    e.currentTarget.style.setProperty('--tilt-y', `${(px - 0.5) * 12}deg`)
  }
  const onMouseLeave = (e: MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.setProperty('--tilt-x', '0deg')
    e.currentTarget.style.setProperty('--tilt-y', '0deg')
  }

  // Clique: vira (flip 480ms) e então abre o detalhe
  const handleClick = () => {
    if (!slot.possui || prefersReducedMotion()) return onClick()
    setFlipping(true)
    window.setTimeout(() => { setFlipping(false); onClick() }, 480)
  }

  const onMouseEnter = () => {
    if (slot.nova && slot.id) {
      onAcknowledgeNew(slot.id)
    }
  }

  return (
    <button
      type='button'
      onClick={handleClick}
      onMouseMove={onMouseMove}
      onMouseLeave={onMouseLeave}
      onMouseEnter={onMouseEnter}
      className={`ma-album-slot ${slot.raridade} ${slot.nova ? 'is-new' : ''} ${slot.possui ? 'has' : ''} ${flipping ? 'is-flipping' : ''}`}
      title={slot.nome || `Figurinha ${slot.slot}`}
      aria-label={`Slot ${slot.slot} ${slot.nome}`}
    >
      <span className='rarity'>{rarity.label}</span>
      <span className='num'>{slot.slot}</span>
      {slot.nova && slot.possui && <span className='ma-badge ma-badge--t3 ma-slot-season'>T3</span>}

      {slot.possui ? (
        <>
          {slot.imagem ? (
            <img
              src={slot.imagem}
              alt={slot.nome}
              loading='lazy'
              decoding='async'
              onError={(e) => {
                ;(e.target as HTMLImageElement).style.display = 'none'
              }}
            />
          ) : (
            <div className='ma-album-slot-empty'>
              Figurinha
              <br />
              {slot.slot}
            </div>
          )}
          <div className='ma-holo' aria-hidden='true' />
          <ZeusStormOverlay active={slot.raridade === 'god'} />
        </>
      ) : (
        <div className='ma-album-slot-empty'>
          Figurinha
          <br />
          {slot.slot}
        </div>
      )}
    </button>
  )
}
