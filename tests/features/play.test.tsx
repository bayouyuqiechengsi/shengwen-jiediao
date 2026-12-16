import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { PlayPanel } from '../../src/features/play/PlayPanel'
import type { AudioEngine } from '../../src/audio/audioEngine'

function engine(): AudioEngine {
  return {
    clock: { now: () => 0 },
    unlock: vi.fn(async () => undefined),
    isUnlocked: () => true,
    loadSamples: vi.fn(async () => ({ loaded: [], failed: [] })),
    playEvent: vi.fn(async () => true),
    playBuffer: vi.fn(async () => undefined),
    pause: vi.fn(),
    seek: vi.fn(),
    subscribeErrors: vi.fn(() => () => undefined),
    dispose: vi.fn(),
  }
}

describe('PlayPanel', () => {
  it('maps Q/W/E/R/T to the five exact pentatonic degrees', () => {
    const audio = engine()
    const onVisualEvent = vi.fn()
    render(<PlayPanel audioEngine={audio} onVisualEvent={onVisualEvent} />)

    for (const key of ['q', 'w', 'e', 'r', 't']) fireEvent.keyDown(window, { key })

    expect(onVisualEvent.mock.calls.map(([event]) => event.scaleDegree)).toEqual([
      'gong', 'shang', 'jue', 'zhi', 'yu',
    ])
    expect(audio.playEvent).toHaveBeenCalledTimes(5)
  })

  it('selects all six instrument banks with number keys and ignores key repeat', () => {
    const onVisualEvent = vi.fn()
    render(<PlayPanel audioEngine={engine()} onVisualEvent={onVisualEvent} />)

    fireEvent.keyDown(window, { key: '6' })
    expect(screen.getByRole('button', { name: /磬/ })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.keyDown(window, { key: 'q', repeat: true })
    expect(onVisualEvent).not.toHaveBeenCalled()
    fireEvent.keyDown(window, { key: 'q' })
    expect(onVisualEvent.mock.calls[0][0].instrument).toBe('qing')
  })

  it('records every press in time order and returns one score for shared replay', () => {
    let now = 10
    const onReplay = vi.fn()
    render(<PlayPanel audioEngine={engine()} now={() => now} onReplay={onReplay} />)

    fireEvent.click(screen.getByRole('button', { name: '开始录制' }))
    fireEvent.keyDown(window, { key: 'q' })
    now = 10.42
    fireEvent.keyDown(window, { key: 'w' })
    fireEvent.click(screen.getByRole('button', { name: '停止录制' }))
    fireEvent.click(screen.getByRole('button', { name: '回放录制' }))

    const score = onReplay.mock.calls[0][0]
    const events = score.tracks.flatMap((track: { events: unknown[] }) => track.events)
    expect(events).toHaveLength(2)
    expect(events.map((event: { startTime: number }) => event.startTime)).toEqual([0, 0.42])
    expect(score.mode).toBe('play')
  })

  it('supports touch notes and disables only a missing instrument', () => {
    const onVisualEvent = vi.fn()
    render(
      <PlayPanel
        audioEngine={engine()}
        onVisualEvent={onVisualEvent}
        disabledInstruments={['pipa']}
      />,
    )

    expect(screen.getByRole('button', { name: /琵琶.*音色加载失败/ })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: '宫 Q' }))
    expect(onVisualEvent.mock.calls[0][0].scaleDegree).toBe('gong')
    expect(screen.getByRole('button', { name: /古筝/ })).not.toBeDisabled()
  })
})
