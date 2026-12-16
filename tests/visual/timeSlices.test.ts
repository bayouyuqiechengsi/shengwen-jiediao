import { createElement } from 'react'
import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import referenceScore from '../../public/data/reference-score.json'
import { VisualStage } from '../../src/visual/VisualStage'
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
    expect(container.querySelectorAll('.visual-event').length).toBeLessThanOrEqual(40)
  })
})
