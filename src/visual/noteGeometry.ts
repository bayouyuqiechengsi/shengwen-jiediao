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

interface SpatialLane {
  x: number
  y: number
  timelineY: number
  scale: number
  spreadX: number
  spreadY: number
  pitchX: number
  pitchY: number
  pitchCenter: number
}

const SPATIAL_LANES: Record<SoundLayerId, SpatialLane> = {
  guzheng: { x: 600, y: 335, timelineY: 310, scale: 1.48, spreadX: 24, spreadY: 12, pitchX: 70, pitchY: -30, pitchCenter: 70 },
  pipa: { x: 350, y: 265, timelineY: 245, scale: 1.72, spreadX: 270, spreadY: 110, pitchX: 8, pitchY: -3.5, pitchCenter: 70 },
  daruan: { x: 310, y: 425, timelineY: 405, scale: 1.84, spreadX: 230, spreadY: 72, pitchX: 6, pitchY: -2.5, pitchCenter: 49 },
  sheng: { x: 610, y: 560, timelineY: 545, scale: 1.78, spreadX: 470, spreadY: 8, pitchX: 5, pitchY: -1, pitchCenter: 70 },
  xiao: { x: 610, y: 540, timelineY: 525, scale: 1.34, spreadX: 170, spreadY: 18, pitchX: 5, pitchY: -1.5, pitchCenter: 70 },
  qing: { x: 930, y: 285, timelineY: 330, scale: 1.76, spreadX: 210, spreadY: 130, pitchX: 4, pitchY: -2, pitchCenter: 75 },
  melody: { x: 600, y: 335, timelineY: 310, scale: 1.48, spreadX: 24, spreadY: 12, pitchX: 70, pitchY: -30, pitchCenter: 70 },
  bass: { x: 310, y: 425, timelineY: 405, scale: 1.72, spreadX: 230, spreadY: 72, pitchX: 6, pitchY: -2.5, pitchCenter: 49 },
  percussion: { x: 930, y: 285, timelineY: 330, scale: 1.7, spreadX: 210, spreadY: 130, pitchX: 4, pitchY: -2, pitchCenter: 75 },
  sustain: { x: 610, y: 560, timelineY: 545, scale: 1.7, spreadX: 470, spreadY: 8, pitchX: 5, pitchY: -1, pitchCenter: 70 },
  texture: { x: 610, y: 540, timelineY: 525, scale: 1.4, spreadX: 170, spreadY: 18, pitchX: 5, pitchY: -1.5, pitchCenter: 70 },
}

function stableNoise(value: string, salt: number) {
  let hash = 2166136261 ^ salt
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return ((hash >>> 0) % 10_000) / 9_999
}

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
  const lane = SPATIAL_LANES[event.instrument]
  const pitchOffset = event.midi - lane.pitchCenter
  const jitterX = (stableNoise(event.id, 17) - .5) * lane.spreadX
  const jitterY = (stableNoise(event.id, 53) - .5) * lane.spreadY
  if (options.view === 'timeline') {
    return {
      x: 1120 - depth * 1040,
      y: clamp(lane.timelineY + pitchOffset * lane.pitchY + jitterY * .45, 62, 568),
      scale: lane.scale * (.88 - depth * .3),
      opacity: 0.96 - depth * 0.68,
      depth,
    }
  }

  const nearX = clamp(lane.x + pitchOffset * lane.pitchX + jitterX, 115, 1085)
  const nearY = clamp(lane.y + pitchOffset * lane.pitchY + jitterY, 90, 560)
  const farX = 600 + (lane.x - 600) * .3
  const farY = 125 + (lane.y - 320) * .22
  return {
    x: nearX + (farX - nearX) * depth,
    y: nearY + (farY - nearY) * depth,
    scale: lane.scale * (1 - depth * .62),
    opacity: 0.98 - depth * 0.7,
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
