import { describe, expect, it } from 'vitest'
import {
  buildNoteGeometry,
  instrumentColor,
  pitchToY,
  polygonVertices,
  velocityToSize,
} from '../../src/visual/noteGeometry'
import type { InstrumentId, MusicEvent, ScaleDegree } from '../../src/domain/music'

const baseEvent: MusicEvent = {
  id: 'geometry-note',
  source: 'human',
  instrument: 'guzheng',
  startTime: 1,
  duration: 0.4,
  midi: 66,
  pitch: 'F#4',
  frequency: 369.99,
  scaleDegree: 'gong',
  velocity: 0.7,
  confidence: 1,
  visualPreset: 'guzheng-string',
}

describe('note geometry', () => {
  it.each([
    ['gong', 3],
    ['shang', 4],
    ['jue', 5],
    ['zhi', 6],
    ['yu', 7],
  ] satisfies Array<[ScaleDegree, number]>)('creates the exact %s polygon', (scaleDegree, sides) => {
    expect(buildNoteGeometry({ ...baseEvent, scaleDegree }).sides).toBe(sides)
  })

  it('returns stable vertices suitable for PNG export snapshots', () => {
    expect(polygonVertices(3, 10)).toEqual([
      [0, -10],
      [8.6603, 5],
      [-8.6603, 5],
    ])
    expect(polygonVertices(3, 10)).toEqual(polygonVertices(3, 10))
  })

  it('maps higher octaves upward and clamps the stage edges', () => {
    expect(pitchToY(72)).toBeLessThan(pitchToY(60))
    expect(pitchToY(200)).toBe(48)
    expect(pitchToY(0)).toBe(592)
  })

  it('clamps velocity into a readable glyph range', () => {
    expect(velocityToSize(-1)).toBe(18)
    expect(velocityToSize(0.5)).toBe(35)
    expect(velocityToSize(2)).toBe(52)
  })

  it('uses a deterministic token for every instrument', () => {
    const ids: InstrumentId[] = ['guzheng', 'pipa', 'daruan', 'sheng', 'xiao', 'qing']
    expect(ids.map(instrumentColor)).toEqual([
      'var(--instrument-guzheng)',
      'var(--instrument-pipa)',
      'var(--instrument-daruan)',
      'var(--instrument-sheng)',
      'var(--instrument-xiao)',
      'var(--instrument-qing)',
    ])
  })
})
