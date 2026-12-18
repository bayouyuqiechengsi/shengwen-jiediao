import { createElement } from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import referenceScore from '../../public/data/reference-score.json'
import { VisualStage } from '../../src/visual/VisualStage'
import { instrumentAnimationDuration } from '../../src/visual/instrumentAnimations'
import { TimeSliceManager } from '../../src/visual/timeSlices'
import type { MusicEvent, Score } from '../../src/domain/music'

function event(id: number, startTime = id): MusicEvent {
  return {
    id: `event-${id}`,
    source: 'analysis',
    instrument: 'guzheng',
    startTime,
    duration: 0.2,
    midi: 66,
    pitch: 'F#4',
    frequency: 369.99,
    scaleDegree: 'gong',
    velocity: 0.6,
    confidence: 0.8,
    visualPreset: 'guzheng-string',
  }
}

describe('TimeSliceManager', () => {
  it('matches a held phrase animation to its recorded duration', () => {
    expect(instrumentAnimationDuration({ ...event(0), duration: 2.4 })).toBe(2_400)
    expect(instrumentAnimationDuration({ ...event(0), duration: 0.2 })).toBe(520)
  })

  it('keeps no more than 12 detailed slices and folds older history', () => {
    const manager = new TimeSliceManager({ sliceDuration: 1, maxDetailedSlices: 12 })
    for (let index = 0; index < 30; index += 1) manager.add(event(index))

    const snapshot = manager.snapshot()
    expect(snapshot.detailed).toHaveLength(12)
    expect(snapshot.detailed[0].index).toBe(18)
    expect(snapshot.aggregate.eventCount).toBe(18)
  })

  it('never exposes more than 400 live SVG event nodes', () => {
    const manager = new TimeSliceManager({
      sliceDuration: 10,
      maxDetailedSlices: 12,
      maxLiveNodes: 400,
    })
    for (let index = 0; index < 900; index += 1) manager.add(event(index, index / 100))

    const events = manager.liveEvents()
    expect(events).toHaveLength(400)
    expect(events[0].id).toBe('event-500')
    expect(events.at(-1)?.id).toBe('event-899')
  })

  it('can rebuild state after a transport seek', () => {
    const manager = new TimeSliceManager()
    manager.add(event(1, 1))
    manager.add(event(2, 20))

    manager.rebuild([event(3, 3), event(4, 4)], 4)

    expect(manager.liveEvents().map((item) => item.id)).toEqual(['event-3', 'event-4'])
  })

  it('bounds the live SVG tree for the full 10-minute reference score', () => {
    const score = referenceScore as Score
    const events = score.tracks.flatMap((track) => track.events)
    const { container } = render(createElement(VisualStage, { events }))

    expect(events.length).toBeGreaterThan(1_500)
    expect(container.querySelectorAll('.visual-stage__svg *').length).toBeLessThanOrEqual(400)
    expect(container.querySelectorAll('.visual-event').length).toBeLessThanOrEqual(400)
  })

  it('keeps every event inside the 18-second depth horizon instead of dropping after 32 notes', () => {
    const rapidPassage = Array.from({ length: 72 }, (_, index) => event(index, index / 6))
    const { container } = render(createElement(VisualStage, { events: rapidPassage }))

    expect(container.querySelectorAll('.visual-event')).toHaveLength(72)
  })

  it('renders accompaniment as a texture cluster and a long note as a duration channel', () => {
    const longPhrase = {
      ...event(10, 0),
      instrument: 'pipa' as const,
      duration: 2.4,
      visualPreset: 'pipa-burst',
      phrase: {
        key: 'a', beatMs: 240,
        steps: [
          { midi: 66, beats: 1, accent: 1.6 },
          { midi: 70, beats: .5, accent: .7 },
          { midi: 73, beats: 1, accent: 1.2 },
        ],
      },
    }
    const { container } = render(createElement(VisualStage, { events: [longPhrase, event(11, 1.2)] }))

    expect(container.querySelector('[data-instrument="pipa"] .visual-event__glyph')).toBeNull()
    expect(container.querySelector('.phrase-trace__route')).not.toBeNull()
    expect(container.querySelectorAll('.phrase-trace__point').length).toBeGreaterThan(2)
    expect(container.querySelector('.phrase-trace__point.is-start')).not.toBeNull()
    expect(container.querySelector('.phrase-trace__point.is-end')).not.toBeNull()
    expect(container.querySelector('.phrase-trace__cursor')).not.toBeNull()
    expect(container.querySelector('.visual-event__duration-path')).toBeNull()
  })

  it('lets the xiao breath field roll across the full stage width', () => {
    const xiaoPhrase = {
      ...event(20, 0),
      instrument: 'xiao' as const,
      duration: 8,
      visualPreset: 'xiao-breath',
      phrase: {
        key: 'g', beatMs: 714,
        steps: Array.from({ length: 8 }, (_, index) => ({
          midi: [66, 68, 70, 73, 75, 73, 70, 66][index],
          beats: 1,
          accent: index === 0 ? 1.2 : .8,
        })),
      },
    }
    const { container } = render(createElement(VisualStage, { events: [xiaoPhrase] }))

    const waves = [...container.querySelectorAll<SVGPathElement>('.phrase-wave-field path')]
    const particles = [...container.querySelectorAll<SVGCircleElement>('.phrase-wave-particles circle')]
    expect(waves).toHaveLength(3)
    expect(waves.every((wave) => (wave.getAttribute('d')?.length ?? 0) > 900)).toBe(true)
    expect(particles.length).toBeGreaterThan(40)
  })

  it('uses different visual grammars for analyzed bass, percussion, sustain, and texture', () => {
    const channels = ['bass', 'percussion', 'sustain', 'texture'] as const
    const analysisEvents = channels.map((instrument, index) => ({
      ...event(30 + index, index * .1),
      instrument,
      visualPreset: `analysis-${instrument}`,
    }))
    const { container } = render(createElement(VisualStage, { events: analysisEvents }))

    for (const instrument of channels) {
      expect(container.querySelector(`[data-instrument="${instrument}"] .analysis-texture--${instrument}`)).not.toBeNull()
    }
  })
})
