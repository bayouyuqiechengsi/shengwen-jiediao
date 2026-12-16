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
