/**
 * Síntesis ligera vía Web Audio API para el Buzzer activo durante simulación en vivo.
 * No suena fuera de simulación ni si el circuito eléctrico no entrega corriente al buzzer.
 */

class BuzzerAudioController {
  private ctx: AudioContext | null = null
  private osc: OscillatorNode | null = null
  private gain: GainNode | null = null
  private active = false

  update(shouldPlay: boolean, frequencyHz = 880): void {
    if (typeof window === 'undefined') return
    if (!shouldPlay) {
      this.stop()
      return
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      if (!this.ctx) this.ctx = new AudioCtx()
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume()
      }
      if (!this.active) {
        const osc = this.ctx.createOscillator()
        const gain = this.ctx.createGain()
        osc.type = 'square'
        osc.frequency.value = frequencyHz
        gain.gain.value = 0.035
        osc.connect(gain)
        gain.connect(this.ctx.destination)
        osc.start()
        this.osc = osc
        this.gain = gain
        this.active = true
      } else if (this.osc && this.ctx) {
        this.osc.frequency.setValueAtTime(frequencyHz, this.ctx.currentTime)
      }
    } catch {
      // Audio playback blocked by browser autoplay policy; fail silently
    }
  }

  stop(): void {
    if (!this.active) return
    try {
      this.osc?.stop()
      this.osc?.disconnect()
      this.gain?.disconnect()
    } catch {
      // Ignore already stopped
    }
    this.osc = null
    this.gain = null
    this.active = false
  }
}

export const buzzerAudio = new BuzzerAudioController()
