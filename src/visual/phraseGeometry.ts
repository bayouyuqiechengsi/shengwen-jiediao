import type { PhraseMotion } from '../domain/music'

const PENTATONIC_OFFSETS = [0, 2, 4, 7, 9] as const

export interface PhraseTracePoint {
  x: number
  y: number
  midi: number
  accent: number
  time: number
  corner: number
}

export interface PhraseTrace {
  vertices: Array<{ x: number; y: number }>
  points: PhraseTracePoint[]
  path: string
  current: { x: number; y: number }
}

const rounded = (value: number) => Number(value.toFixed(3))

export function pentatonicPointIndex(midi: number) {
  const pitchClass = ((midi - 66) % 12 + 12) % 12
  let bestIndex = 0
  let bestDistance = Number.POSITIVE_INFINITY
  for (let index = 0; index < PENTATONIC_OFFSETS.length; index += 1) {
    const direct = Math.abs(pitchClass - PENTATONIC_OFFSETS[index])
    const distance = Math.min(direct, 12 - direct)
    if (distance < bestDistance) {
      bestDistance = distance
      bestIndex = index
    }
  }
  return bestIndex
}

export function buildPhraseTrace(phrase: PhraseMotion, elapsedSeconds: number, radius = 58): PhraseTrace {
  const vertices = Array.from({ length: 5 }, (_, index) => {
    const angle = -Math.PI / 2 + index * Math.PI * 2 / 5
    return { x: rounded(Math.cos(angle) * radius), y: rounded(Math.sin(angle) * radius) }
  })
  if (!phrase.steps.length) return { vertices, points: [], path: '', current: { x: 0, y: 0 } }

  const elapsedMs = Math.max(0, elapsedSeconds * 1_000)
  const points: PhraseTracePoint[] = []
  let time = 0
  let stepIndex = 0
  while (time <= elapsedMs && points.length < 96) {
    const step = phrase.steps[stepIndex % phrase.steps.length]
    const corner = pentatonicPointIndex(step.midi)
    const vertex = vertices[corner]
    points.push({ ...vertex, midi: step.midi, accent: step.accent, time: time / 1_000, corner })
    time += Math.max(1, phrase.beatMs * step.beats)
    stepIndex += 1
  }

  const last = points.at(-1) ?? { ...vertices[0], midi: phrase.steps[0].midi, accent: phrase.steps[0].accent, time: 0, corner: 0 }
  const activeStep = phrase.steps[(stepIndex - 1 + phrase.steps.length) % phrase.steps.length]
  const nextStep = phrase.steps[stepIndex % phrase.steps.length]
  const nextVertex = vertices[pentatonicPointIndex(nextStep.midi)]
  const segmentMs = Math.max(1, phrase.beatMs * activeStep.beats)
  const progress = Math.min(1, Math.max(0, (elapsedMs - last.time * 1_000) / segmentMs))
  const current = {
    x: rounded(last.x + (nextVertex.x - last.x) * progress),
    y: rounded(last.y + (nextVertex.y - last.y) * progress),
  }
  const path = points.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ')

  return { vertices, points, path, current }
}
