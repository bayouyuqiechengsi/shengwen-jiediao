import * as Tone from 'tone'
import { INSTRUMENTS, type InstrumentDefinition } from '../domain/instruments'
import type { InstrumentId, MusicEvent } from '../domain/music'

const BASE_MIDI: Record<InstrumentId, number> = {
  guzheng: 66,
  pipa: 66,
  daruan: 49,
  sheng: 66,
  xiao: 66,
  qing: 72,
}

export interface AudioBackend {
  now(): number
  unlock(): Promise<void>
  load(url: string): Promise<unknown>
  playSample(sample: unknown, event: MusicEvent, baseMidi: number): void
  playPhraseVoice(event: MusicEvent): void
  setInstrumentVolume(instrument: InstrumentId, volume: number): void
  playBuffer(url: string, offset: number): Promise<void>
  pause(): void
  resume(): Promise<void>
  seek(seconds: number): void
  stopInstrument(instrument: InstrumentId): void
  dispose(): void
}

export interface SampleFailure {
  instrument: InstrumentId
  message: string
}

export interface SampleLoadResult {
  loaded: InstrumentId[]
  failed: InstrumentId[]
}

export interface AudioEngine {
  readonly clock: { now(): number }
  unlock(): Promise<void>
  isUnlocked(): boolean
  loadSamples(instruments?: readonly InstrumentDefinition[]): Promise<SampleLoadResult>
  playEvent(event: MusicEvent): Promise<boolean>
  playBuffer(url: string, offset?: number): Promise<void>
  pause(): void
  resume(): Promise<void>
  seek(seconds: number): void
  stopInstrument(instrument: InstrumentId): void
  setInstrumentVolume(instrument: InstrumentId, volume: number): void
  subscribeErrors(listener: (failure: SampleFailure) => void): () => void
  dispose(): void
}

class ToneBackend implements AudioBackend {
  private referencePlayer?: Tone.Player
  private referenceBuffer?: AudioBuffer
  private referenceOffset = 0
  private referenceStartedAt = 0
  private referencePlaying = false
  private transientPlayers = new Map<Tone.Player, InstrumentId>()
  private phraseVoices = new Map<Tone.Synth, InstrumentId>()
  private instrumentVolumes = new Map<InstrumentId, number>()
  private instrumentOutputs = new Map<InstrumentId, Tone.Gain>()

  now() {
    return Tone.now()
  }

  async unlock() {
    await Tone.start()
  }

  load(url: string) {
    return Tone.ToneAudioBuffer.load(url)
  }

  private outputFor(instrument: InstrumentId) {
    const existing = this.instrumentOutputs.get(instrument)
    if (existing) return existing
    const output = new Tone.Gain(this.instrumentVolumes.get(instrument) ?? 1).toDestination()
    this.instrumentOutputs.set(instrument, output)
    return output
  }

  playSample(sample: unknown, event: MusicEvent, baseMidi: number) {
    const instrument = event.instrument as InstrumentId
    const player = new Tone.Player(sample as AudioBuffer).connect(this.outputFor(instrument))
    player.playbackRate = 2 ** ((event.midi - baseMidi) / 12)
    player.volume.value = -18 + event.velocity * 15
    player.fadeIn = instrument === 'xiao' ? 0.055 : 0.012
    player.fadeOut = Math.min(0.12, event.duration / 2)
    this.transientPlayers.set(player, instrument)
    player.start(undefined, 0, Math.max(0.08, event.duration))
    window.setTimeout(() => {
      this.transientPlayers.delete(player)
      player.dispose()
    }, Math.max(600, event.duration * 1200))
  }

  playPhraseVoice(event: MusicEvent) {
    const oscillatorByInstrument: Record<InstrumentId, 'triangle' | 'sine' | 'square'> = {
      guzheng: 'triangle', pipa: 'triangle', daruan: 'sine', sheng: 'square', xiao: 'sine', qing: 'sine',
    }
    const synth = new Tone.Synth({
      oscillator: { type: oscillatorByInstrument[event.instrument as InstrumentId] },
      envelope: {
        attack: event.instrument === 'sheng' || event.instrument === 'xiao' ? 0.08 : 0.006,
        decay: 0.12,
        sustain: event.instrument === 'sheng' || event.instrument === 'xiao' ? 0.62 : 0.24,
        release: 0.18,
      },
    }).connect(this.outputFor(event.instrument as InstrumentId))
    synth.volume.value = -24 + event.velocity * 5
    const instrument = event.instrument as InstrumentId
    this.phraseVoices.set(synth, instrument)
    synth.triggerAttackRelease(event.frequency, Math.max(0.12, event.duration))
    window.setTimeout(() => {
      this.phraseVoices.delete(synth)
      synth.dispose()
    }, Math.max(800, event.duration * 1_400))
  }

  setInstrumentVolume(instrument: InstrumentId, volume: number) {
    const normalized = Math.min(1, Math.max(0, volume))
    this.instrumentVolumes.set(instrument, normalized)
    this.instrumentOutputs.get(instrument)?.gain.rampTo(normalized, .05)
  }

  async playBuffer(url: string, offset: number) {
    this.stopReferencePlayer()
    this.referenceBuffer = await Tone.ToneAudioBuffer.load(url)
    this.referenceOffset = Math.max(0, offset)
    this.startReferencePlayer()
  }

  pause() {
    if (!this.referencePlaying) return
    this.referenceOffset += Math.max(0, Tone.now() - this.referenceStartedAt)
    this.stopReferencePlayer()
  }

  async resume() {
    if (!this.referenceBuffer || this.referencePlaying) return
    this.startReferencePlayer()
  }

  seek(seconds: number) {
    const wasPlaying = this.referencePlaying
    this.stopReferencePlayer()
    this.referenceOffset = Math.max(0, seconds)
    if (wasPlaying) this.startReferencePlayer()
  }

  stopInstrument(instrument: InstrumentId) {
    for (const [player, playerInstrument] of this.transientPlayers) {
      if (playerInstrument !== instrument) continue
      player.stop()
      player.dispose()
      this.transientPlayers.delete(player)
    }
    for (const [synth, voiceInstrument] of this.phraseVoices) {
      if (voiceInstrument !== instrument) continue
      synth.triggerRelease()
      this.phraseVoices.delete(synth)
      window.setTimeout(() => synth.dispose(), 220)
    }
  }

  private startReferencePlayer() {
    if (!this.referenceBuffer) return
    const player = new Tone.Player(this.referenceBuffer).toDestination()
    this.referencePlayer = player
    this.referenceStartedAt = Tone.now()
    this.referencePlaying = true
    player.start(undefined, this.referenceOffset)
  }

  private stopReferencePlayer() {
    if (this.referencePlayer) {
      if (this.referencePlaying) this.referencePlayer.stop()
      this.referencePlayer.dispose()
    }
    this.referencePlayer = undefined
    this.referencePlaying = false
  }

  dispose() {
    this.stopReferencePlayer()
    for (const player of this.transientPlayers.keys()) player.dispose()
    this.transientPlayers.clear()
    for (const synth of this.phraseVoices.keys()) synth.dispose()
    this.phraseVoices.clear()
    for (const output of this.instrumentOutputs.values()) output.dispose()
    this.instrumentOutputs.clear()
  }
}

export function createAudioEngine(options: { backend?: AudioBackend } = {}): AudioEngine {
  const backend = options.backend ?? new ToneBackend()
  const samples = new Map<InstrumentId, unknown>()
  const failed = new Set<InstrumentId>()
  const errorListeners = new Set<(failure: SampleFailure) => void>()
  let unlocked = false
  let referenceRequest = 0

  function report(failure: SampleFailure) {
    for (const listener of errorListeners) listener(failure)
  }

  return {
    clock: { now: () => backend.now() },
    async unlock() {
      await backend.unlock()
      unlocked = true
    },
    isUnlocked: () => unlocked,
    async loadSamples(instruments = INSTRUMENTS) {
      const result: SampleLoadResult = { loaded: [], failed: [] }
      await Promise.all(instruments.map(async (instrument) => {
        try {
          const sample = await backend.load(instrument.sampleUrl)
          samples.set(instrument.id, sample)
          failed.delete(instrument.id)
          result.loaded.push(instrument.id)
        } catch (error) {
          failed.add(instrument.id)
          result.failed.push(instrument.id)
          report({
            instrument: instrument.id,
            message: error instanceof Error ? error.message : '音色加载失败',
          })
        }
      }))
      return result
    },
    async playEvent(event) {
      if (!unlocked) throw new Error('Audio is locked; call unlock() from a user gesture first')
      if (!(event.instrument in BASE_MIDI)) return false
      const instrument = event.instrument as InstrumentId
      const sample = samples.get(instrument)
      const hasSample = Boolean(sample) && !failed.has(instrument)
      if (hasSample) backend.playSample(sample, event, BASE_MIDI[instrument])
      if (event.phraseStep && !hasSample) backend.playPhraseVoice(event)
      return hasSample || Boolean(event.phraseStep)
    },
    async playBuffer(url, offset = 0) {
      if (!unlocked) throw new Error('Audio is locked; call unlock() from a user gesture first')
      const request = ++referenceRequest
      await backend.playBuffer(url, offset)
      if (request !== referenceRequest) backend.pause()
    },
    pause: () => {
      referenceRequest += 1
      backend.pause()
    },
    resume: () => backend.resume(),
    seek: (seconds) => {
      referenceRequest += 1
      backend.seek(seconds)
    },
    stopInstrument: (instrument) => backend.stopInstrument(instrument),
    setInstrumentVolume: (instrument, volume) => backend.setInstrumentVolume(instrument, volume),
    subscribeErrors(listener) {
      errorListeners.add(listener)
      return () => errorListeners.delete(listener)
    },
    dispose() {
      referenceRequest += 1
      backend.dispose()
      samples.clear()
      errorListeners.clear()
    },
  }
}
