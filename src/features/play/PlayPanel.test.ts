import { describe, expect, it } from 'vitest'
import { nextRhythmGridTime, quantizeMidiToPentatonic, quantizedPhraseSteps } from './PlayPanel'

describe('shared accompaniment rhythm and harmony', () => {
  it('moves out-of-mode notes onto the F-sharp pentatonic pitch classes', () => {
    expect(quantizeMidiToPentatonic(53)).toBe(54)
    expect(quantizeMidiToPentatonic(72)).toBe(73)
    expect(quantizeMidiToPentatonic(79)).toBe(80)
    expect(quantizeMidiToPentatonic(70)).toBe(70)
  })

  it('keeps every speed setting on the shared sixteenth-note grid', () => {
    const source = [
      { midi: 53, beats: .5, accent: 1 },
      { midi: 72, beats: 1, accent: 1.2 },
      { midi: 79, beats: 1.5, accent: .8 },
    ]
    for (const speed of [50, 75, 100, 125, 150]) {
      const steps = quantizedPhraseSteps(source, speed)
      for (const step of steps) {
        expect(step.beats * 4).toBe(Math.round(step.beats * 4))
        expect([1, 3, 6, 8, 10]).toContain((step.midi % 12 + 12) % 12)
      }
    }
  })

  it('sends nearby key presses to one common upcoming beat point', () => {
    const origin = 10
    const first = nextRhythmGridTime(10.19, origin, 84)
    const second = nextRhythmGridTime(10.22, origin, 84)
    expect(first).toBe(second)
    expect(first).toBeGreaterThanOrEqual(10.22)
  })
})
