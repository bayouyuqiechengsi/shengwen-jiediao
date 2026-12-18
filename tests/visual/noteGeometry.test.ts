import { describe, expect, it } from 'vitest'
import {
  buildNoteGeometry,
  durationWindow,
  instrumentColor,
  pitchToY,
  polygonVertices,
  projectEvent,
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

  it('projects elapsed time into depth in Front and into a distinct horizontal Timeline view', () => {
    const recentFront = projectEvent(baseEvent, { age: 0.2, view: 'front' })
    const oldFront = projectEvent(baseEvent, { age: 12, view: 'front' })
    const recentTimeline = projectEvent(baseEvent, { age: 0.2, view: 'timeline' })
    const oldTimeline = projectEvent(baseEvent, { age: 12, view: 'timeline' })

    expect(oldFront.scale).toBeLessThan(recentFront.scale)
    expect(oldFront.opacity).toBeLessThan(recentFront.opacity)
    expect(oldFront.y).toBeLessThan(recentFront.y)
    expect(oldTimeline.x).toBeLessThan(recentTimeline.x)
    expect(oldTimeline).not.toEqual(oldFront)
  })

  it('composes each instrument in a readable stage zone instead of stacking every event at center', () => {
    const pipa = projectEvent({ ...baseEvent, id: 'pipa-zone', instrument: 'pipa', midi: 70 }, { age: 0, view: 'front' })
    const sheng = projectEvent({ ...baseEvent, id: 'sheng-zone', instrument: 'sheng', midi: 70 }, { age: 0, view: 'front' })
    const qing = projectEvent({ ...baseEvent, id: 'qing-zone', instrument: 'qing', midi: 75 }, { age: 0, view: 'front' })

    expect(pipa.x).toBeLessThan(520)
    expect(qing.x).toBeGreaterThan(760)
    expect(sheng.y).toBeGreaterThanOrEqual(540)
    expect(Math.min(pipa.scale, sheng.scale, qing.scale)).toBeGreaterThan(1.6)
  })

  it('keeps the sheng background layer in the lower quarter in Timeline view too', () => {
    const sheng = { ...baseEvent, id: 'sheng-timeline-zone', instrument: 'sheng' as const, midi: 70 }
    const recent = projectEvent(sheng, { age: 0, view: 'timeline' })
    const older = projectEvent(sheng, { age: 9, view: 'timeline' })

    expect(recent.y).toBeGreaterThanOrEqual(535)
    expect(older.y).toBe(recent.y)
    expect(older.x).toBeLessThan(recent.x)
  })

  it('spreads guzheng pitches diagonally from low-left to high-right', () => {
    const low = projectEvent({ ...baseEvent, id: 'guzheng-low', midi: 66 }, { age: 0, view: 'front' })
    const high = projectEvent({ ...baseEvent, id: 'guzheng-high', midi: 75 }, { age: 0, view: 'front' })

    expect(low.x).toBeLessThan(360)
    expect(low.y).toBeGreaterThan(430)
    expect(high.x).toBeGreaterThan(900)
    expect(high.y).toBeLessThan(210)
  })

  it('places the xiao breath lane one quarter up from the bottom', () => {
    const xiao = projectEvent({ ...baseEvent, id: 'xiao-lower-quarter', instrument: 'xiao', midi: 70 }, { age: 0, view: 'front' })
    const timelineXiao = projectEvent({ ...baseEvent, id: 'xiao-lower-quarter', instrument: 'xiao', midi: 70 }, { age: 0, view: 'timeline' })

    expect(xiao.y).toBeGreaterThanOrEqual(525)
    expect(xiao.y).toBeLessThanOrEqual(550)
    expect(timelineXiao.y).toBeGreaterThanOrEqual(515)
  })

  it('grows a sustained note from now to its onset, then moves the completed channel away', () => {
    expect(durationWindow(0.4, 2.4)).toEqual({ onsetAge: 0.4, endAge: 0 })
    expect(durationWindow(3, 2.4)).toEqual({ onsetAge: 3, endAge: 0.6 })
  })
})
