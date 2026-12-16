import { describe, expect, it, vi } from 'vitest'
import { createTransportController } from '../../src/audio/transportController'

describe('spacebar transport controller', () => {
  it('stays paused until the user explicitly resumes', async () => {
    vi.useFakeTimers()
    const scheduler = { play: vi.fn(), pause: vi.fn() }
    const audio = { pause: vi.fn(), resume: vi.fn(async () => undefined) }
    const states: boolean[] = []
    const transport = createTransportController({
      scheduler: () => scheduler,
      audio,
      onChange: (playing) => states.push(playing),
    })
    transport.markPlaying()

    await transport.toggle()
    expect(scheduler.pause).toHaveBeenCalledTimes(1)
    expect(audio.pause).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(5_000)
    expect(audio.resume).not.toHaveBeenCalled()
    expect(scheduler.play).not.toHaveBeenCalled()

    await transport.toggle()
    expect(audio.resume).toHaveBeenCalledTimes(1)
    expect(scheduler.play).toHaveBeenCalledTimes(1)
    expect(states.at(-1)).toBe(true)
    vi.useRealTimers()
  })
})
