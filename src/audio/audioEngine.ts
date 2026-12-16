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
  playBuffer(url: string, offset: number): Promise<void>
  pause(): void
  seek(seconds: number): void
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
  seek(seconds: number): void
  subscribeErrors(listener: (failure: SampleFailure) => void): () => void
  dispose(): void
}

class ToneBackend implements AudioBackend {
  private referencePlayer?: Tone.Player
  private transientPlayers = new Set<Tone.Player>()

  now() {
    return Tone.now()
  }

  async unlock() {
    await Tone.start()
  }

  load(url: string) {
    return Tone.ToneAudioBuffer.load(url)
  }

  playSample(sample: unknown, event: MusicEvent, baseMidi: number) {
    const player = new Tone.Player(sample as AudioBuffer).toDestination()
    player.playbackRate = 2 ** ((event.midi - baseMidi) / 12)
    player.volume.value = -18 + event.velocity * 15
    player.fadeOut = Math.min(0.12, event.duration / 2)
    this.transientPlayers.add(player)
    player.start(undefined, 0, Math.max(0.08, event.duration))
    window.setTimeout(() => {
      this.transientPlayers.delete(player)
      player.dispose()
    }, Math.max(600, event.duration * 1200))
  }

  async playBuffer(url: string, offset: number) {
    this.referencePlayer?.dispose()
    const player = new Tone.Player().toDestination()
    await player.load(url)
    this.referencePlayer = player
    player.start(undefined, Math.max(0, offset))
  }

  pause() {
    this.referencePlayer?.stop()
  }

  seek(seconds: number) {
    this.referencePlayer?.seek(Math.max(0, seconds))
  }

  dispose() {
    this.referencePlayer?.dispose()
    for (const player of this.transientPlayers) player.dispose()
    this.transientPlayers.clear()
  }
}

export function createAudioEngine(options: { backend?: AudioBackend } = {}): AudioEngine {
  const backend = options.backend ?? new ToneBackend()
  const samples = new Map<InstrumentId, unknown>()
  const failed = new Set<InstrumentId>()
  const errorListeners = new Set<(failure: SampleFailure) => void>()
  let unlocked = false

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
      if (!sample || failed.has(instrument)) return false
      backend.playSample(sample, event, BASE_MIDI[instrument])
      return true
    },
    async playBuffer(url, offset = 0) {
      if (!unlocked) throw new Error('Audio is locked; call unlock() from a user gesture first')
      await backend.playBuffer(url, offset)
    },
    pause: () => backend.pause(),
    seek: (seconds) => backend.seek(seconds),
    subscribeErrors(listener) {
      errorListeners.add(listener)
      return () => errorListeners.delete(listener)
    },
    dispose() {
      backend.dispose()
      samples.clear()
      errorListeners.clear()
    },
  }
}
