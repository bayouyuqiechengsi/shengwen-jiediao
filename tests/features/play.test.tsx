import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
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
    resume: vi.fn(async () => undefined),
    seek: vi.fn(),
    stopInstrument: vi.fn(),
    subscribeErrors: vi.fn(() => () => undefined),
    dispose: vi.fn(),
  }
}

describe('PlayPanel', () => {
  afterEach(() => vi.useRealTimers())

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

  it('maps every accompaniment instrument directly to non-overlapping keys', () => {
    const onVisualEvent = vi.fn()
    render(<PlayPanel audioEngine={engine()} onVisualEvent={onVisualEvent} />)

    for (const key of ['a', 'z', 'y', 'g', 'b']) {
      fireEvent.keyDown(window, { key })
      fireEvent.keyUp(window, { key })
    }

    expect(onVisualEvent.mock.calls.map(([event]) => event.instrument)).toEqual([
      'pipa', 'daruan', 'sheng', 'xiao', 'qing',
    ])
    expect(screen.getByText('A S D F')).toBeInTheDocument()
    expect(screen.getByText('Z X C V')).toBeInTheDocument()
  })

  it('loops a preset phrase while held and reports its exact release duration', () => {
    vi.useFakeTimers()
    let now = 10
    const audio = engine()
    const onVisualEvent = vi.fn()
    const onVisualEventEnd = vi.fn()
    render(
      <PlayPanel
        audioEngine={audio}
        now={() => now}
        onVisualEvent={onVisualEvent}
        onVisualEventEnd={onVisualEventEnd}
      />,
    )

    fireEvent.keyDown(window, { key: 'a' })
    vi.advanceTimersByTime(620)
    expect(audio.playEvent).toHaveBeenCalledTimes(3)
    expect(onVisualEvent.mock.calls[0][0].instrument).toBe('pipa')
    expect(onVisualEvent.mock.calls[0][0].visualPreset).toBe('pipa-burst')

    now = 10.72
    fireEvent.keyUp(window, { key: 'a' })
    expect(onVisualEventEnd).toHaveBeenCalledWith(expect.any(String), 0.72)
    const callsAtRelease = vi.mocked(audio.playEvent).mock.calls.length
    vi.advanceTimersByTime(1_000)
    expect(audio.playEvent).toHaveBeenCalledTimes(callsAtRelease)
  })

  it('records every press in time order and returns one score for shared replay', () => {
    let now = 10
    const onReplay = vi.fn()
    render(<PlayPanel audioEngine={engine()} now={() => now} onReplay={onReplay} />)

    fireEvent.click(screen.getByRole('button', { name: '开始录制' }))
    fireEvent.keyDown(window, { key: 'q' })
    fireEvent.keyUp(window, { key: 'q' })
    now = 10.42
    fireEvent.keyDown(window, { key: 'a' })
    now = 11.08
    fireEvent.keyUp(window, { key: 'a' })
    fireEvent.click(screen.getByRole('button', { name: '停止录制' }))
    fireEvent.click(screen.getByRole('button', { name: '回放录制' }))

    const score = onReplay.mock.calls[0][0]
    const events = score.tracks.flatMap((track: { events: unknown[] }) => track.events)
    expect(events).toHaveLength(2)
    expect(events.map((event: { startTime: number }) => event.startTime)).toEqual([0, 0.42])
    expect(events[1].duration).toBe(0.66)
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

    expect(screen.getAllByRole('button', { name: /琵琶.*音色加载失败/ })).toHaveLength(4)
    expect(screen.getAllByRole('button', { name: /琵琶.*音色加载失败/ }).every((button) => button.hasAttribute('disabled'))).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: '宫 Q' }))
    expect(onVisualEvent.mock.calls[0][0].scaleDegree).toBe('gong')
    expect(screen.getByRole('button', { name: '宫 Q' })).not.toBeDisabled()
  })
})
