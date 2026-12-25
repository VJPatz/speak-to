import type { MicVAD } from '@ricky0123/vad-web'

/** Live microphone: voice activity per 32 ms frame, plus the audio itself. */
export class Mic {
  private vad: MicVAD | null = null
  private frames: Float32Array[] = []
  private recording = false
  private voiced = false
  onFrame: (voice: boolean, level: number) => void = () => {}

  async open() {
    const { MicVAD: V } = await import('@ricky0123/vad-web')
    // Absolute, because the runtime would resolve a relative path against its own script.
    const base = new URL(`${import.meta.env.BASE_URL}vendor/vad/`, location.href).href
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
    })
    this.vad = await V.new({
      model: 'v5',
      baseAssetPath: base,
      onnxWASMBasePath: base,
      startOnLoad: true,
      getStream: async () => stream,
      pauseStream: async (s) => s.getTracks().forEach((t) => t.stop()),
      resumeStream: async (s) => s,
      ortConfig: (ort) => {
        ort.env.wasm.numThreads = 1
        ort.env.logLevel = 'error'
      },
      onFrameProcessed: (p, frame) => this.frame(p.isSpeech, frame),
      onSpeechStart: () => {},
      onSpeechEnd: () => {},
      onVADMisfire: () => {},
      onSpeechRealStart: () => {},
    })
  }

  private frame(p: number, frame: Float32Array) {
    // Two thresholds stop the state from flickering.
    this.voiced = p > (this.voiced ? 0.35 : 0.55)
    let sum = 0
    for (const x of frame) sum += x * x
    if (this.recording) {
      this.frames.push(frame.slice())
      if (this.frames.length > 4000) this.frames.shift()
    }
    this.onFrame(this.voiced, Math.min(1, Math.sqrt(sum / frame.length) * 9))
  }

  start() {
    this.frames = []
    this.recording = true
  }
  stop() {
    this.recording = false
  }

  /** The turn so far, without long silences, which can upset the recogniser. */
  audio(speech: { start: number; end: number }[], openedAt: number): Float32Array | null {
    if (!speech.length || !this.frames.length) return null
    const all = new Float32Array(this.frames.reduce((n, f) => n + f.length, 0))
    let o = 0
    for (const f of this.frames) {
      all.set(f, o)
      o += f.length
    }
    const at = (ms: number) => Math.max(0, Math.min(all.length, Math.round(((ms - openedAt) / 1000) * 16000)))
    const spans: [number, number][] = []
    for (const s of speech) {
      const a = at(s.start - 350),
        b = at(s.end + 350)
      const prev = spans.at(-1)
      if (prev && a <= prev[1] + 4000) prev[1] = b
      else spans.push([a, b])
    }
    // Half a second of quiet at the end keeps the final word intact.
    const out = new Float32Array(Math.max(24000, spans.reduce((n, [a, b]) => n + b - a, 0) + 8000))
    let w = 0
    for (const [a, b] of spans) {
      out.set(all.subarray(a, b), w)
      w += b - a
    }
    return out
  }

  async close() {
    this.onFrame = () => {}
    try {
      await this.vad?.destroy()
    } catch {
      /* already closed */
    }
    this.vad = null
  }
}
