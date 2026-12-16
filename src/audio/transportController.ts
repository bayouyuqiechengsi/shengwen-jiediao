export interface TransportScheduler {
  play(): void
  pause(): void
}

export interface TransportAudio {
  pause(): void
  resume(): Promise<void>
}

export interface TransportController {
  markPlaying(): void
  markStopped(): void
  pause(): void
  toggle(): Promise<boolean>
  isPlaying(): boolean
}

export function createTransportController(options: {
  scheduler: () => TransportScheduler | undefined
  audio: TransportAudio
  onChange?: (playing: boolean) => void
}): TransportController {
  let playing = false

  function update(next: boolean) {
    playing = next
    options.onChange?.(next)
  }

  function pause() {
    if (!playing) return
    options.scheduler()?.pause()
    options.audio.pause()
    update(false)
  }

  return {
    markPlaying: () => update(true),
    markStopped: () => update(false),
    pause,
    async toggle() {
      if (playing) {
        pause()
        return false
      }
      const scheduler = options.scheduler()
      if (!scheduler) return false
      await options.audio.resume()
      scheduler.play()
      update(true)
      return true
    },
    isPlaying: () => playing,
  }
}
