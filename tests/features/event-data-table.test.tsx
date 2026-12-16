import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EventDataTable, serializeEventLog } from '../../src/features/data/EventDataTable'
import type { MusicEvent } from '../../src/domain/music'

function event(index: number): MusicEvent {
  return {
    id: `logged-${index}`, source: 'human', instrument: 'guzheng', startTime: index / 10,
    duration: .4, midi: 66, pitch: 'F#4', frequency: 369.99, scaleDegree: 'gong',
    velocity: .7, confidence: 1, visualPreset: 'guzheng-string',
  }
}

describe('EventDataTable', () => {
  it('keeps the full event log while virtualizing the visible rows', () => {
    const events = Array.from({ length: 405 }, (_, index) => event(index))
    render(<EventDataTable events={events} />)

    expect(screen.getByText('405 条完整事件')).toBeInTheDocument()
    expect(screen.getAllByRole('row')).toHaveLength(101)
    expect(JSON.parse(serializeEventLog(events))).toHaveLength(405)
  })
})
