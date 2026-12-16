import { describe, expect, it, vi } from 'vitest'
import { analyzeUpload, type DecodedAudio } from '../../src/audio/uploadAnalyzer'

function decodedAudio(): DecodedAudio {
  const samples = new Float32Array(44_100 * 2)
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.sin(index * 0.08) * 0.12
  }
  for (const offset of [2_000, 12_000, 25_000, 48_000, 70_000]) samples[offset] = 0.95
  return { sampleRate: 44_100, duration: 2, channels: [samples] }
}

function tonalMelodyAudio(): DecodedAudio {
  const sampleRate = 44_100
  const samples = new Float32Array(sampleRate * 2)
  for (let index = 0; index < samples.length; index += 1) {
    samples[index] = Math.sin(index / sampleRate * Math.PI * 2 * 440) * .18
  }
  return { sampleRate, duration: 2, channels: [samples] }
}

describe('analyzeUpload', () => {
  it.each([
    ['sample.mp3', 'audio/mpeg'],
    ['sample.wav', 'audio/wav'],
  ])('accepts %s and emits a fully ordered score', async (name, type) => {
    const result = await analyzeUpload(new File(['audio'], name, { type }), {
      decodeAudio: vi.fn(async () => decodedAudio()),
    })
    const events = result.score.tracks.flatMap((track) => track.events)
    const times = events.map((event) => event.startTime)

    expect(events.length).toBeGreaterThan(0)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(result.metadata.mimeType).toBe(type)
    expect(result.analysisKind).toBe('five-channel-fallback')
  })

  it('rejects non-audio, explicit oversized files, and decode failures', async () => {
    await expect(analyzeUpload(new File(['x'], 'notes.txt', { type: 'text/plain' })))
      .rejects.toThrow('仅支持 MP3 或 WAV')

    await expect(analyzeUpload(
      new File([new Uint8Array(101)], 'large.mp3', { type: 'audio/mpeg' }),
      { maxBytes: 100 },
    )).rejects.toThrow('音频文件过大')

    await expect(analyzeUpload(new File(['bad'], 'bad.wav', { type: 'audio/wav' }), {
      decodeAudio: vi.fn(async () => { throw new Error('decode exploded') }),
    })).rejects.toThrow('无法解析音频')
  })

  it('uses honest analysis channels when confidence is insufficient', async () => {
    const result = await analyzeUpload(new File(['audio'], 'mystery.mp3', { type: 'audio/mpeg' }), {
      decodeAudio: vi.fn(async () => decodedAudio()),
    })
    const instruments = new Set(result.score.tracks.map((track) => track.instrument))

    expect([...instruments].every((id) => (
      ['melody', 'bass', 'percussion', 'sustain', 'texture'].includes(id)
    ))).toBe(true)
    expect(result.confirmedInstruments).toEqual([])
    expect(result.disclaimer).toMatch(/不代表精确乐器分离/)
  })

  it('recognizes a stable pitched line as melody instead of treating every onset as percussion', async () => {
    const result = await analyzeUpload(new File(['audio'], 'tonal.wav', { type: 'audio/wav' }), {
      decodeAudio: vi.fn(async () => tonalMelodyAudio()),
    })
    const melody = result.score.tracks.find((track) => track.instrument === 'melody')?.events ?? []
    const percussion = result.score.tracks.find((track) => track.instrument === 'percussion')?.events ?? []

    expect(melody.length).toBeGreaterThan(0)
    expect(melody.length).toBeGreaterThan(percussion.length)
    expect(melody[0].duration).toBeGreaterThan(.8)
  })
})
