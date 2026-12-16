import type { MusicEvent, SoundLayerId } from '../domain/music'

export interface TimeSlice {
  index: number
  startTime: number
  events: MusicEvent[]
}

export interface AggregateSlice {
  eventCount: number
  byInstrument: Partial<Record<SoundLayerId, number>>
}

export interface TimeSliceSnapshot {
  detailed: TimeSlice[]
  aggregate: AggregateSlice
}

export interface TimeSliceOptions {
  sliceDuration?: number
  maxDetailedSlices?: number
  maxLiveNodes?: number
}

export class TimeSliceManager {
  private readonly sliceDuration: number
  private readonly maxDetailedSlices: number
  private readonly maxLiveNodes: number
  private detailed = new Map<number, TimeSlice>()
  private aggregate: AggregateSlice = { eventCount: 0, byInstrument: {} }

  constructor(options: TimeSliceOptions = {}) {
    this.sliceDuration = options.sliceDuration ?? 4
    this.maxDetailedSlices = options.maxDetailedSlices ?? 12
    this.maxLiveNodes = options.maxLiveNodes ?? 400
  }

  add(event: MusicEvent) {
    const index = Math.floor(event.startTime / this.sliceDuration)
    const slice = this.detailed.get(index) ?? {
      index,
      startTime: index * this.sliceDuration,
      events: [],
    }
    slice.events.push(event)
    this.detailed.set(index, slice)
    this.compactSlices()
  }

  private compactSlices() {
    const indices = [...this.detailed.keys()].sort((a, b) => a - b)
    while (indices.length > this.maxDetailedSlices) {
      const index = indices.shift()
      if (index === undefined) break
      const slice = this.detailed.get(index)
      if (!slice) continue
      for (const event of slice.events) {
        this.aggregate.eventCount += 1
        this.aggregate.byInstrument[event.instrument] = (
          this.aggregate.byInstrument[event.instrument] ?? 0
        ) + 1
      }
      this.detailed.delete(index)
    }
  }

  liveEvents() {
    return [...this.detailed.values()]
      .sort((left, right) => left.index - right.index)
      .flatMap((slice) => slice.events)
      .sort((left, right) => left.startTime - right.startTime)
      .slice(-this.maxLiveNodes)
  }

  snapshot(): TimeSliceSnapshot {
    return {
      detailed: [...this.detailed.values()].sort((left, right) => left.index - right.index),
      aggregate: {
        eventCount: this.aggregate.eventCount,
        byInstrument: { ...this.aggregate.byInstrument },
      },
    }
  }

  rebuild(events: readonly MusicEvent[], currentTime = Number.POSITIVE_INFINITY) {
    this.detailed.clear()
    this.aggregate = { eventCount: 0, byInstrument: {} }
    for (const event of events) {
      if (event.startTime <= currentTime) this.add(event)
    }
  }
}
