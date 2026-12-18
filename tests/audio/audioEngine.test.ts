import { describe, expect, it, vi } from 'vitest'
import { createAudioEngine, type AudioBackend } from '../../src/audio/audioEngine'
import type { MusicEvent } from '../../src/domain/music'

const event: MusicEvent = {
  id: 'note-1',
  source: 'human',
  instrument: 'guzheng',
  startTime: 0,
  duration: 0.4,
  midi: 66,
  pitch: 'F#4',
  frequency: 369.99,
  scaleDegree: 'gong',
  velocity: 0.8,
  confidence: 1,
  visualPreset: 'guzheng-string',
}

function makeBackend(): AudioBackend {
  return {
    now: vi.fn(() => 12),
    unlock: vi.fn(async () => undefined),
    load: vi.fn(async (url: string) => ({ url })),
    playSample: vi.fn(),
    playPhraseVoice: vi.fn(),
    setInstrumentVolume: vi.fn(),
    playBuffer: vi.fn(async () => undefined),
    pause: vi.fn(),
    resume: vi.fn(async () => undefined),
    seek: vi.fn(),
    stopInstrument: vi.fn(),
    dispose: vi.fn(),
  }
}

describe('AudioEngine', () => {
  it('rejects playback until a user gesture unlocks audio', async () => {
    const backend = makeBackend()
    const engine = createAudioEngine({ backend })

    await expect(engine.playEvent(event)).rejects.toThrow('Audio is locked')
    expect(backend.playSample).not.toHaveBeenCalled()

    await engine.unlock()
    await engine.loadSamples()
    await expect(engine.playEvent(event)).resolves.toBe(true)
    expect(backend.playSample).toHaveBeenCalledTimes(1)
  })

  it('reports one missing sample while keeping other instruments playable', async () => {
    const backend = makeBackend()
    vi.mocked(backend.load).mockImplementation(async (url) => {
      if (url.includes('pipa')) throw new Error('404')
      return { url }
    })
    const errors: string[] = []
    const engine = createAudioEngine({ backend })
    engine.subscribeErrors((failure) => errors.push(failure.instrument))

    await engine.unlock()
    const result = await engine.loadSamples()

    expect(result.failed).toEqual(['pipa'])
    expect(result.loaded).toContain('guzheng')
    expect(errors).toEqual(['pipa'])
    await expect(engine.playEvent({ ...event, instrument: 'pipa' })).resolves.toBe(false)
    await expect(engine.playEvent(event)).resolves.toBe(true)
  })

  it('does not double a decoded phrase sample with a competing synth voice', async () => {
    const backend = makeBackend() as AudioBackend & { playPhraseVoice: ReturnType<typeof vi.fn> }
    backend.playPhraseVoice = vi.fn()
    const engine = createAudioEngine({ backend })
    await engine.unlock()
    await engine.loadSamples()

    await engine.playEvent({ ...event, id: 'phrase-step', instrument: 'pipa', phraseStep: true } as MusicEvent)

    expect(backend.playSample).toHaveBeenCalledTimes(1)
    expect(backend.playPhraseVoice).not.toHaveBeenCalled()
  })

  it('uses the phrase voice when an instrument sample cannot be decoded', async () => {
    const backend = makeBackend() as AudioBackend & { playPhraseVoice: ReturnType<typeof vi.fn> }
    backend.playPhraseVoice = vi.fn()
    vi.mocked(backend.load).mockRejectedValue(new Error('decode failed'))
    const engine = createAudioEngine({ backend })
    await engine.unlock()
    await engine.loadSamples()

    await expect(engine.playEvent({ ...event, instrument: 'daruan', phraseStep: true } as MusicEvent)).resolves.toBe(true)
    expect(backend.playPhraseVoice).toHaveBeenCalledTimes(1)
  })

  it('delegates reference transport and cleanup to the audio backend', async () => {
    const backend = makeBackend()
    const engine = createAudioEngine({ backend })
    await engine.unlock()

    await engine.playBuffer('/audio/reference/chunjiang-huayueye.mp3', 24)
    engine.pause()
    await engine.resume()
    engine.seek(30)
    engine.dispose()

    expect(backend.playBuffer).toHaveBeenCalledWith('/audio/reference/chunjiang-huayueye.mp3', 24)
    expect(backend.pause).toHaveBeenCalled()
    expect(backend.resume).toHaveBeenCalled()
    expect(backend.seek).toHaveBeenCalledWith(30)
    expect(backend.dispose).toHaveBeenCalled()
  })

  it('keeps a pause issued during loading after the late buffer request resolves', async () => {
    const backend = makeBackend()
    let finishLoading: (() => void) | undefined
    vi.mocked(backend.playBuffer).mockImplementation(() => new Promise<void>((resolve) => {
      finishLoading = resolve
    }))
    const engine = createAudioEngine({ backend })
    await engine.unlock()

    const pendingPlayback = engine.playBuffer('/audio/reference/chunjiang-huayueye.mp3')
    engine.pause()
    finishLoading?.()
    await pendingPlayback

    expect(backend.pause).toHaveBeenCalledTimes(2)
  })

  it('routes each instrument volume independently to the audio backend', () => {
    const backend = makeBackend() as AudioBackend & { setInstrumentVolume: ReturnType<typeof vi.fn> }
    backend.setInstrumentVolume = vi.fn()
    const engine = createAudioEngine({ backend }) as ReturnType<typeof createAudioEngine> & {
      setInstrumentVolume(instrument: string, volume: number): void
    }

    engine.setInstrumentVolume('pipa', .35)
    engine.setInstrumentVolume('daruan', .8)

    expect(backend.setInstrumentVolume).toHaveBeenNthCalledWith(1, 'pipa', .35)
    expect(backend.setInstrumentVolume).toHaveBeenNthCalledWith(2, 'daruan', .8)
  })
})
