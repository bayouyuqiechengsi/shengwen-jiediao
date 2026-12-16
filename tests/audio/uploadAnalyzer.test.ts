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

function layeredTimbreAudio(): DecodedAudio {
  const sampleRate = 44_100
  const duration = 3
  const samples = new Float32Array(sampleRate * duration)
  let seed = 0x12345678
  const noise = () => {
    seed ^= seed << 13
    seed ^= seed >>> 17
    seed ^= seed << 5
    return ((seed >>> 0) / 0xffffffff) * 2 - 1
  }
  const writeSine = (from: number, to: number, frequency: number, amplitude: (time: number) => number) => {
    for (let index = Math.floor(from * sampleRate); index < Math.floor(to * sampleRate); index += 1) {
      const time = index / sampleRate - from
      samples[index] = Math.sin(time * Math.PI * 2 * frequency) * amplitude(time)
    }
  }
  const writeNoise = (from: number, to: number, level: number) => {
    for (let index = Math.floor(from * sampleRate); index < Math.floor(to * sampleRate); index += 1) {
      samples[index] = noise() * level
    }
  }

  writeSine(0, .42, 110, () => .18)
  writeNoise(.58, .7, .26)
  writeSine(.92, 1.42, 440, () => .16)
  writeNoise(1.64, 2.12, .12)
  writeSine(2.34, 2.95, 660, (time) => .22 * Math.exp(-time * 7))
  return { sampleRate, duration, channels: [samples] }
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

  it('recognizes a stable pitched line as a sustained timbre instead of collapsing every tonal event into melody', async () => {
    const result = await analyzeUpload(new File(['audio'], 'tonal.wav', { type: 'audio/wav' }), {
      decodeAudio: vi.fn(async () => tonalMelodyAudio()),
    })
    const sustain = result.score.tracks.find((track) => track.instrument === 'sustain')?.events ?? []

    expect(sustain.length).toBeGreaterThan(0)
    expect(sustain[0].duration).toBeGreaterThan(.8)
  })

  it('keeps pitch while distributing distinct timbres across all five visual layers', async () => {
    const result = await analyzeUpload(new File(['audio'], 'layers.wav', { type: 'audio/wav' }), {
      decodeAudio: vi.fn(async () => layeredTimbreAudio()),
    })
    const populated = result.score.tracks.filter((track) => track.events.length > 0)
    const events = populated.flatMap((track) => track.events)

    expect(populated.map((track) => track.instrument).sort()).toEqual([
      'bass', 'melody', 'percussion', 'sustain', 'texture',
    ])
    expect(events.every((event) => event.frequency > 0 && event.pitch.length > 0)).toBe(true)
  })
})
