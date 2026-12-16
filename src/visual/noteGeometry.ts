import { polygonSides, type MusicEvent, type SoundLayerId } from '../domain/music'

const COLOR_TOKENS: Record<SoundLayerId, string> = {
  guzheng: 'var(--instrument-guzheng)',
  pipa: 'var(--instrument-pipa)',
  daruan: 'var(--instrument-daruan)',
  sheng: 'var(--instrument-sheng)',
  xiao: 'var(--instrument-xiao)',
  qing: 'var(--instrument-qing)',
  melody: 'var(--channel-melody)',
  bass: 'var(--channel-bass)',
  percussion: 'var(--channel-percussion)',
  sustain: 'var(--channel-sustain)',
  texture: 'var(--channel-texture)',
}

export interface NoteGeometry {
  sides: 3 | 4 | 5 | 6 | 7
  size: number
  y: number
  points: string
  color: string
  opacity: number
}

export interface EventProjection {
  x: number
  y: number
  scale: number
  opacity: number
  depth: number
}

const clamp = (value: number, minimum: number, maximum: number) => (
  Math.min(maximum, Math.max(minimum, value))
)

export function polygonVertices(sides: number, radius: number): Array<[number, number]> {
  return Array.from({ length: sides }, (_, index) => {
    const angle = -Math.PI / 2 + index * (Math.PI * 2 / sides)
    return [
      Number((Math.cos(angle) * radius).toFixed(4)),
      Number((Math.sin(angle) * radius).toFixed(4)),
    ]
  })
}

export function velocityToSize(velocity: number) {
  return 18 + clamp(velocity, 0, 1) * 34
}

export function pitchToY(midi: number) {
  return clamp(520 - (midi - 36) * 8, 48, 592)
}

export function instrumentColor(instrument: SoundLayerId) {
  return COLOR_TOKENS[instrument]
}

export function durationWindow(age: number, duration: number) {
  const onsetAge = Math.max(0, age)
  return {
    onsetAge,
    endAge: Number(Math.max(0, onsetAge - Math.max(0, duration)).toFixed(4)),
  }
}

export function projectEvent(
  event: MusicEvent,
  options: { age: number; view: 'front' | 'timeline'; horizon?: number },
): EventProjection {
  const horizon = options.horizon ?? 18
  const depth = clamp(options.age / horizon, 0, 1)
  const pitchY = pitchToY(event.midi)
  if (options.view === 'timeline') {
    return {
      x: 1120 - depth * 1040,
      y: pitchY,
      scale: 0.82 - depth * 0.24,
      opacity: 0.95 - depth * 0.72,
      depth,
    }
  }

  const nearX = clamp(600 + (event.midi - 66) * 24, 220, 980)
  const nearY = clamp(pitchY + 120, 250, 560)
  return {
    x: nearX + (600 - nearX) * depth,
    y: nearY + (125 - nearY) * depth,
    scale: 1 - depth * 0.74,
    opacity: 0.96 - depth * 0.76,
    depth,
  }
}

export function buildNoteGeometry(event: MusicEvent): NoteGeometry {
  const sides = polygonSides(event.scaleDegree)
  const size = velocityToSize(event.velocity)
  return {
    sides,
    size,
    y: pitchToY(event.midi),
    points: polygonVertices(sides, size).map(([x, y]) => `${x},${y}`).join(' '),
    color: instrumentColor(event.instrument),
    opacity: clamp(0.35 + event.confidence * 0.65, 0.35, 1),
  }
}
