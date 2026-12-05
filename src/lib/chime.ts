/**
 * Alerta sonoro curto (dois tons) gerado com Web Audio — sem arquivo de áudio.
 *
 * Os navegadores só liberam som depois de uma interação do usuário: o
 * contexto de áudio é criado/retomado no primeiro toque ou clique na página.
 */
type AudioContextCtor = typeof AudioContext

let context: AudioContext | null = null
let unlockInstalled = false

function audioContextCtor(): AudioContextCtor | undefined {
  if (typeof window === 'undefined') return undefined
  return (
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: AudioContextCtor }).webkitAudioContext
  )
}

/** Prepara o áudio para tocar após a primeira interação do usuário. */
export function installAudioUnlock(): void {
  if (unlockInstalled || typeof window === 'undefined') return
  unlockInstalled = true
  const unlock = () => {
    const Ctor = audioContextCtor()
    if (!Ctor) return
    try {
      context ??= new Ctor()
      void context.resume().catch(() => undefined)
    } catch {
      // Sem áudio disponível: segue sem som.
    }
    window.removeEventListener('pointerdown', unlock)
    window.removeEventListener('keydown', unlock)
  }
  window.addEventListener('pointerdown', unlock, { passive: true })
  window.addEventListener('keydown', unlock)
}

/** Toca o alerta; não faz nada se o áudio ainda não foi liberado. */
export function playChime(): void {
  if (!context || context.state !== 'running') return
  const start = context.currentTime
  const tones: Array<[frequency: number, offset: number]> = [
    [880, 0],
    [1320, 0.16],
  ]
  for (const [frequency, offset] of tones) {
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sine'
    oscillator.frequency.value = frequency
    gain.gain.setValueAtTime(0.0001, start + offset)
    gain.gain.exponentialRampToValueAtTime(0.25, start + offset + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.35)
    oscillator.connect(gain).connect(context.destination)
    oscillator.start(start + offset)
    oscillator.stop(start + offset + 0.4)
  }
}
