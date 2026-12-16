import type { MusicEvent } from '../domain/music'

export interface AudioClock {
  now(): number
}

export interface ScheduledEvent {
  event: MusicEvent
  scheduledTime: number
}

export type SchedulerListener = (dispatch: ScheduledEvent) => void

export interface EventScheduler {
  play(from?: number): void
  pause(): void
  seek(seconds: number): void
  stop(): void
  subscribe(listener: SchedulerListener): () => void
  currentTime(): number
  dispose(): void
}

export interface SchedulerOptions {
  lookAhead?: number
  interval?: number
}

export function createEventScheduler(
  clock: AudioClock,
  inputEvents: readonly MusicEvent[],
  options: SchedulerOptions = {},
): EventScheduler {
  const lookAhead = options.lookAhead ?? 0.08
  const interval = options.interval ?? 0.025
  const events = inputEvents
    .map((event, index) => ({ event, index }))
    .sort((left, right) => left.event.startTime - right.event.startTime || left.index - right.index)
    .map(({ event }) => event)
  const listeners = new Set<SchedulerListener>()

  let position = 0
  let startedAt = 0
  let cursor = 0
  let timer: ReturnType<typeof setInterval> | undefined

  const isPlaying = () => timer !== undefined

  function findCursor(time: number) {
    let low = 0
    let high = events.length
    while (low < high) {
      const middle = Math.floor((low + high) / 2)
      if (events[middle].startTime < time) low = middle + 1
      else high = middle
    }
    return low
  }

  function currentTime() {
    return isPlaying() ? Math.max(0, clock.now() - startedAt) : position
  }

  function tick() {
    const now = currentTime()
    const horizon = now + lookAhead
    while (cursor < events.length && events[cursor].startTime <= horizon) {
      const event = events[cursor]
      cursor += 1
      const dispatch = { event, scheduledTime: Math.max(clock.now(), startedAt + event.startTime) }
      for (const listener of listeners) listener(dispatch)
    }
  }

  function pause() {
    if (!isPlaying()) return
    position = currentTime()
    clearInterval(timer)
    timer = undefined
  }

  function seek(seconds: number) {
    const target = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
    position = target
    cursor = findCursor(target)
    if (isPlaying()) startedAt = clock.now() - target
    tick()
  }

  function play(from?: number) {
    if (from !== undefined) {
      const wasPlaying = isPlaying()
      if (wasPlaying) pause()
      seek(from)
    }
    if (isPlaying()) return
    startedAt = clock.now() - position
    timer = setInterval(tick, interval * 1000)
    tick()
  }

  function stop() {
    pause()
    position = 0
    cursor = 0
  }

  return {
    play,
    pause,
    seek,
    stop,
    currentTime,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    dispose() {
      pause()
      listeners.clear()
    },
  }
}
