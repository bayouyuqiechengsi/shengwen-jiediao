import { describe, expect, it } from 'vitest'
import { buildPhraseTrace, pentatonicPointIndex } from '../../src/visual/phraseGeometry'
import type { PhraseMotion } from '../../src/domain/music'

const phrase: PhraseMotion = {
  key: 'a',
  beatMs: 200,
  steps: [
    { midi: 66, beats: 1, accent: 1.6 },
    { midi: 70, beats: .5, accent: .7 },
    { midi: 73, beats: 1, accent: 1.25 },
    { midi: 68, beats: .5, accent: .8 },
  ],
}

describe('phrase geometry', () => {
  it('maps the pentatonic notes to five stable corners', () => {
    expect([66, 68, 70, 73, 75].map(pentatonicPointIndex)).toEqual([0, 1, 2, 3, 4])
  })

  it('retains every visited rhythm point and marks stronger notes', () => {
    const trace = buildPhraseTrace(phrase, .72, 64)

    expect(trace.vertices).toHaveLength(5)
    expect(trace.points.length).toBeGreaterThan(4)
    expect(trace.path).toMatch(/^M .+ L /)
    expect(trace.points.some((point) => point.accent > 1)).toBe(true)
    expect(trace.current).toEqual(expect.objectContaining({ x: expect.any(Number), y: expect.any(Number) }))
  })

  it('produces different routes for different keyed phrases', () => {
    const alternate: PhraseMotion = {
      ...phrase,
      key: 's',
      steps: [
        { midi: 75, beats: 1.5, accent: 1.7 },
        { midi: 68, beats: .5, accent: .7 },
        { midi: 66, beats: 1, accent: 1.2 },
      ],
    }

    expect(buildPhraseTrace(phrase, 1.2).path).not.toBe(buildPhraseTrace(alternate, 1.2).path)
  })
})
