import { useCallback, useRef, useState } from 'react'
import type { MusicEvent, MusicTrack, Score, SoundLayerId } from '../../domain/music'

export interface PerformanceRecorder {
  isRecording: boolean
  events: MusicEvent[]
  start(): void
  record(event: MusicEvent): void
  updateDuration(id: string, duration: number): void
  stop(): void
  clear(): void
  toScore(): Score
}

export function usePerformanceRecorder(now: () => number = () => performance.now() / 1000): PerformanceRecorder {
  const [events, setEvents] = useState<MusicEvent[]>([])
  const [isRecording, setIsRecording] = useState(false)
  const recordingRef = useRef(false)
  const startedAt = useRef(0)

  const start = useCallback(() => {
    startedAt.current = now()
    recordingRef.current = true
    setIsRecording(true)
  }, [now])

  const record = useCallback((event: MusicEvent) => {
    if (!recordingRef.current) return
    const recorded = { ...event, startTime: Number((now() - startedAt.current).toFixed(3)) }
    setEvents((current) => [...current, recorded].sort((a, b) => a.startTime - b.startTime))
  }, [now])

  const stop = useCallback(() => {
    recordingRef.current = false
    setIsRecording(false)
  }, [])

  const updateDuration = useCallback((id: string, duration: number) => {
    setEvents((current) => current.map((event) => (
      event.id === id ? { ...event, duration: Number(duration.toFixed(3)) } : event
    )))
  }, [])

  const clear = useCallback(() => {
    recordingRef.current = false
    setIsRecording(false)
    setEvents([])
  }, [])

  const toScore = useCallback((): Score => {
    const grouped = new Map<SoundLayerId, MusicEvent[]>()
    for (const event of events) {
      grouped.set(event.instrument, [...(grouped.get(event.instrument) ?? []), event])
    }
    const tracks: MusicTrack[] = [...grouped.entries()].map(([instrument, trackEvents]) => ({
      instrument,
      events: trackEvents,
    }))
    const duration = events.reduce((latest, event) => (
      Math.max(latest, event.startTime + event.duration)
    ), 0)
    return {
      id: `performance-${Date.now()}`,
      title: '我的声纹演奏',
      mode: 'play',
      duration,
      bpm: 84,
      root: 'F#',
      scale: 'pentatonic',
      tracks,
    }
  }, [events])

  return { isRecording, events, start, record, updateDuration, stop, clear, toScore }
}
