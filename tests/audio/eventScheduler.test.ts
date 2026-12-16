import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createEventScheduler, type AudioClock } from '../../src/audio/eventScheduler'
import type { MusicEvent } from '../../src/domain/music'

function note(id: string, startTime: number): MusicEvent {
  return {
    id,
    source: 'analysis',
    instrument: 'guzheng',
    startTime,
    duration: 0.3,
    midi: 66,
    pitch: 'F#4',
    frequency: 369.99,
    scaleDegree: 'gong',
    velocity: 0.7,
    confidence: 0.9,
    visualPreset: 'guzheng-string',
  }
}

describe('EventScheduler', () => {
  let seconds = 0
  let clock: AudioClock

  beforeEach(() => {
    seconds = 0
    clock = { now: () => seconds }
    vi.useFakeTimers()
  })

  afterEach(() => vi.useRealTimers())

  function advance(by: number) {
    seconds += by
    vi.advanceTimersByTime(by * 1000)
  }

  it('dispatches chronological and simultaneous events in stable order', () => {
    const scheduler = createEventScheduler(clock, [
      note('late', 0.3),
      note('same-a', 0.2),
      note('early', 0.1),
      note('same-b', 0.2),
    ], { lookAhead: 0.04, interval: 0.02 })
    const dispatched: string[] = []
    scheduler.subscribe(({ event }) => dispatched.push(event.id))

    scheduler.play(0)
    advance(0.08)
    expect(dispatched).toEqual(['early'])
    advance(0.1)
    expect(dispatched).toEqual(['early', 'same-a', 'same-b'])
    advance(0.1)
    expect(dispatched).toEqual(['early', 'same-a', 'same-b', 'late'])
  })

  it('pauses and resumes from the audio clock without duplicating notes', () => {
    const scheduler = createEventScheduler(clock, [note('a', 0.1), note('b', 0.5)])
    const dispatched: string[] = []
    scheduler.subscribe(({ event }) => dispatched.push(event.id))

    scheduler.play(0)
    advance(0.12)
    scheduler.pause()
    advance(1)
    expect(scheduler.currentTime()).toBeCloseTo(0.12)
    expect(dispatched).toEqual(['a'])

    scheduler.play()
    advance(0.4)
    expect(dispatched).toEqual(['a', 'b'])
  })

  it('seeks without replaying past events and stop resets to zero', () => {
    const scheduler = createEventScheduler(clock, [
      note('past', 0.2),
      note('future', 1.1),
    ], { lookAhead: 0.05, interval: 0.02 })
    const dispatched: string[] = []
    scheduler.subscribe(({ event }) => dispatched.push(event.id))

    scheduler.seek(1)
    scheduler.play()
    advance(0.08)
    expect(dispatched).toEqual(['future'])
    expect(dispatched).not.toContain('past')

    scheduler.stop()
    expect(scheduler.currentTime()).toBe(0)
    scheduler.play()
    advance(0.18)
    expect(dispatched).toContain('past')
  })
})
