/**
 * Sons curtos de UI (T3) — DESLIGADOS por padrão.
 * Sintetizados via WebAudio para não depender de arquivos MP3/OGG;
 * para usar assets, coloque em /public/sounds/{click,pack,legendary}.mp3 — eles têm prioridade.
 */
import { useCallback, useEffect, useState } from 'react'

const KEY = 'mixawards:sound'
type SoundName = 'click' | 'pack' | 'legendary'

export const isSoundEnabled = () => typeof window !== 'undefined' && localStorage.getItem(KEY) === '1'

export function useSoundEnabled(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(isSoundEnabled)
  useEffect(() => {
    const sync = () => setOn(isSoundEnabled())
    window.addEventListener('ma:sound', sync)
    return () => window.removeEventListener('ma:sound', sync)
  }, [])
  const set = useCallback((v: boolean) => {
    localStorage.setItem(KEY, v ? '1' : '0')
    window.dispatchEvent(new Event('ma:sound'))
  }, [])
  return [on, set]
}

let ctx: AudioContext | null = null
const TONES: Record<SoundName, [number, number, number][]> = {
  click: [[880, 0, 0.04]],
  pack: [[220, 0, 0.12], [330, 0.1, 0.12], [440, 0.2, 0.18]],
  legendary: [[523, 0, 0.14], [659, 0.12, 0.14], [784, 0.24, 0.14], [1047, 0.36, 0.4]],
}

export function playUiSound(name: SoundName) {
  if (!isSoundEnabled()) return
  const audio = new Audio(`/sounds/${name}.mp3`)
  audio.volume = 0.5
  audio.play().catch(() => synth(name))
}

function synth(name: SoundName) {
  try {
    ctx ??= new AudioContext()
    const now = ctx.currentTime
    for (const [freq, at, dur] of TONES[name]) {
      const o = ctx.createOscillator()
      const g = ctx.createGain()
      o.type = 'triangle'
      o.frequency.value = freq
      g.gain.setValueAtTime(0.0001, now + at)
      g.gain.exponentialRampToValueAtTime(0.12, now + at + 0.01)
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur)
      o.connect(g).connect(ctx.destination)
      o.start(now + at)
      o.stop(now + at + dur + 0.02)
    }
  } catch { /* sem áudio disponível */ }
}
