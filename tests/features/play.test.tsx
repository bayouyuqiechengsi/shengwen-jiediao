import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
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
    setInstrumentVolume: vi.fn(),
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
    vi.useFakeTimers()
    const onVisualEvent = vi.fn()
    render(<PlayPanel audioEngine={engine()} now={() => 10} onVisualEvent={onVisualEvent} />)

    for (const key of ['a', 'z', 'y', 'g', 'b']) {
      fireEvent.keyDown(window, { key })
      vi.advanceTimersByTime(1)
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
    vi.advanceTimersByTime(1_100)
    expect(audio.playEvent).toHaveBeenCalledTimes(2)
    expect(onVisualEvent.mock.calls[0][0].instrument).toBe('pipa')
    expect(onVisualEvent.mock.calls[0][0].visualPreset).toBe('pipa-burst')
    expect(onVisualEvent.mock.calls[0][0].phrase.steps).toHaveLength(8)
    expect(vi.mocked(audio.playEvent).mock.calls.every(([event]) => event.phraseStep)).toBe(true)

    now = 10.72
    fireEvent.keyUp(window, { key: 'a' })
    expect(onVisualEventEnd).toHaveBeenCalledWith(expect.any(String), 0.72)
    const callsAtRelease = vi.mocked(audio.playEvent).mock.calls.length
    vi.advanceTimersByTime(1_000)
    expect(audio.playEvent).toHaveBeenCalledTimes(callsAtRelease)
  })

  it('assigns different pitch-and-rhythm paths to different keys of one instrument', () => {
    vi.useFakeTimers()
    const onVisualEvent = vi.fn()
    render(<PlayPanel audioEngine={engine()} now={() => 10} onVisualEvent={onVisualEvent} />)

    fireEvent.keyDown(window, { key: 'a' })
    vi.advanceTimersByTime(1)
    fireEvent.keyUp(window, { key: 'a' })
    fireEvent.keyDown(window, { key: 's' })
    vi.advanceTimersByTime(1)
    fireEvent.keyUp(window, { key: 's' })

    const [aPhrase, sPhrase] = onVisualEvent.mock.calls.map(([event]) => event.phrase)
    expect(aPhrase.steps).not.toEqual(sPhrase.steps)
    expect(aPhrase.steps.some((step: { accent: number }) => step.accent > 1)).toBe(true)
    expect(sPhrase.steps.some((step: { beats: number }) => step.beats !== 1)).toBe(true)
  })

  it('does not release a held phrase when its visual event rerenders the parent', () => {
    vi.useFakeTimers()
    const audio = engine()
    function Harness() {
      const [, setEvents] = useState(0)
      return <PlayPanel audioEngine={audio} onVisualEvent={() => setEvents((count) => count + 1)} />
    }
    render(<Harness />)

    fireEvent.keyDown(window, { key: 'a' })
    vi.advanceTimersByTime(1_100)

    expect(audio.stopInstrument).not.toHaveBeenCalled()
    expect(audio.playEvent).toHaveBeenCalledTimes(2)
    fireEvent.keyUp(window, { key: 'a' })
    expect(audio.stopInstrument).toHaveBeenCalledWith('pipa')
  })

  it('records every press in time order and returns one score for shared replay', () => {
    vi.useFakeTimers()
    let now = 10
    const onReplay = vi.fn()
    render(<PlayPanel audioEngine={engine()} now={() => now} onReplay={onReplay} />)

    fireEvent.click(screen.getByRole('button', { name: '开始录制' }))
    fireEvent.keyDown(window, { key: 'q' })
    fireEvent.keyUp(window, { key: 'q' })
    now = 10.42
    fireEvent.keyDown(window, { key: 'a' })
    now = 10.54
    vi.advanceTimersByTime(120)
    now = 11.08
    fireEvent.keyUp(window, { key: 'a' })
    fireEvent.click(screen.getByRole('button', { name: '停止录制' }))
    fireEvent.click(screen.getByRole('button', { name: '回放录制' }))

    const score = onReplay.mock.calls[0][0]
    const events = score.tracks.flatMap((track: { events: unknown[] }) => track.events)
    expect(events).toHaveLength(2)
    expect(events.map((event: { startTime: number }) => event.startTime)).toEqual([0, 0.54])
    expect(events[1].duration).toBe(0.54)
    expect(score.mode).toBe('play')
  })

  it('keeps a missing sample playable through the synthesized backup voice', () => {
    vi.useFakeTimers()
    const onVisualEvent = vi.fn()
    render(
      <PlayPanel
        audioEngine={engine()}
        onVisualEvent={onVisualEvent}
        disabledInstruments={['pipa']}
      />,
    )

    const pipaButtons = screen.getAllByRole('button', { name: /琵琶.*备用音色/ })
    expect(pipaButtons).toHaveLength(4)
    expect(pipaButtons.every((button) => !button.hasAttribute('disabled'))).toBe(true)
    fireEvent.pointerDown(pipaButtons[0])
    vi.advanceTimersByTime(1)
    fireEvent.pointerUp(pipaButtons[0])
    expect(onVisualEvent.mock.calls[0][0].instrument).toBe('pipa')
    fireEvent.click(screen.getByRole('button', { name: '宫 Q' }))
    expect(onVisualEvent.mock.calls[1][0].scaleDegree).toBe('gong')
    expect(screen.getByRole('button', { name: '宫 Q' })).not.toBeDisabled()
  })

  it('provides one keyboard-accessible volume control for every instrument', () => {
    const audio = engine() as AudioEngine & { setInstrumentVolume: ReturnType<typeof vi.fn> }
    audio.setInstrumentVolume = vi.fn()
    render(<PlayPanel audioEngine={audio} />)

    expect(screen.getAllByRole('slider', { name: /音量/ })).toHaveLength(6)
    expect(screen.getByRole('slider', { name: '古筝音量' })).toHaveValue('90')
    expect(screen.getByRole('slider', { name: '琵琶音量' })).toHaveValue('42')
    expect(screen.getByRole('slider', { name: '笙音量' })).toHaveValue('24')
    fireEvent.change(screen.getByRole('slider', { name: '琵琶音量' }), { target: { value: '35' } })

    expect(audio.setInstrumentVolume).toHaveBeenCalledWith('pipa', .35)
    expect(screen.getByText('35%')).toBeInTheDocument()
  })

  it('lets each accompaniment instrument set a slower phrase tempo before playing', () => {
    vi.useFakeTimers()
    const audio = engine()
    const onVisualEvent = vi.fn()
    render(<PlayPanel audioEngine={audio} onVisualEvent={onVisualEvent} />)

    expect(screen.getAllByRole('slider', { name: /乐句速度/ })).toHaveLength(5)
    expect(screen.getByRole('slider', { name: '琵琶乐句速度' })).toHaveValue('75')
    fireEvent.change(screen.getByRole('slider', { name: '琵琶乐句速度' }), { target: { value: '50' } })
    fireEvent.keyDown(window, { key: 'a' })
    vi.advanceTimersByTime(800)

    expect(audio.playEvent).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(700)
    expect(audio.playEvent).toHaveBeenCalledTimes(2)
    expect(onVisualEvent.mock.calls[0][0].phrase.beatMs).toBe(714)
    expect(screen.getByText('0.50×')).toBeInTheDocument()
    fireEvent.keyUp(window, { key: 'a' })
  })
})
