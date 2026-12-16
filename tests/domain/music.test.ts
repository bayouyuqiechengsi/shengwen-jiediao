import { describe, expect, it } from 'vitest'
import { polygonSides, sortEvents, type ScaleDegree, type Score } from '../../src/domain/music'

const baseEvent = {
  source: 'human' as const,
  duration: 0.4,
  midi: 66,
  pitch: 'F#4',
  frequency: 369.99,
  scaleDegree: 'gong' as const,
  velocity: 0.7,
  confidence: 1,
  visualPreset: 'guzheng-pluck',
}

describe('sortEvents', () => {
  it('sorts events from every track and preserves simultaneous notes', () => {
    const score: Score = {
      id: 'score-1',
      title: '测试乐谱',
      mode: 'play',
      duration: 4,
      bpm: 84,
      root: 'F#',
      scale: 'pentatonic',
      tracks: [
        {
          instrument: 'guzheng',
          events: [
            { ...baseEvent, id: 'late', instrument: 'guzheng', startTime: 2 },
            { ...baseEvent, id: 'same-a', instrument: 'guzheng', startTime: 1 },
          ],
        },
        {
          instrument: 'sheng',
          events: [
            { ...baseEvent, id: 'same-b', instrument: 'sheng', startTime: 1 },
            { ...baseEvent, id: 'early', instrument: 'sheng', startTime: 0.5 },
          ],
        },
      ],
    }

    expect(sortEvents(score).map((event) => event.id)).toEqual([
      'early',
      'same-a',
      'same-b',
      'late',
    ])
  })
})

describe('polygonSides', () => {
  it.each([
    ['gong', 3],
    ['shang', 4],
    ['jue', 5],
    ['zhi', 6],
    ['yu', 7],
  ] satisfies Array<[ScaleDegree, number]>)('maps %s to %i sides', (degree, expected) => {
    expect(polygonSides(degree)).toBe(expected)
  })

  it('does not accept an unsupported seven-note scale degree', () => {
    // @ts-expect-error fa is intentionally outside the five-tone system
    const unsupported: ScaleDegree = 'fa'
    expect(unsupported).toBe('fa')
  })
})
