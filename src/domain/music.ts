export type AppMode = 'play' | 'analyze' | 'ai'

export type EventSource = 'human' | 'analysis' | 'ai'

export type InstrumentId = 'guzheng' | 'pipa' | 'daruan' | 'sheng' | 'xiao' | 'qing'

export type AnalysisChannelId = 'melody' | 'bass' | 'percussion' | 'sustain' | 'texture'

export type SoundLayerId = InstrumentId | AnalysisChannelId

export type ScaleDegree = 'gong' | 'shang' | 'jue' | 'zhi' | 'yu'

export interface PhraseStep {
  midi: number
  beats: number
  accent: number
}

export interface PhraseMotion {
  key: string
  beatMs: number
  steps: PhraseStep[]
}

export interface MusicEvent {
  id: string
  source: EventSource
  instrument: SoundLayerId
  startTime: number
  duration: number
  midi: number
  pitch: string
  frequency: number
  scaleDegree: ScaleDegree
  velocity: number
  confidence: number
  visualPreset: string
  visualTimestamp?: number
  phraseStep?: boolean
  phrase?: PhraseMotion
}

export interface MusicTrack {
  instrument: SoundLayerId
  events: MusicEvent[]
}

export interface Score {
  id: string
  title: string
  mode: AppMode
  duration: number
  bpm: number
  root: string
  scale: 'pentatonic'
  tracks: MusicTrack[]
}

const POLYGON_SIDES: Record<ScaleDegree, 3 | 4 | 5 | 6 | 7> = {
  gong: 3,
  shang: 4,
  jue: 5,
  zhi: 6,
  yu: 7,
}

export function polygonSides(degree: ScaleDegree): 3 | 4 | 5 | 6 | 7 {
  return POLYGON_SIDES[degree]
}

export function sortEvents(score: Score): MusicEvent[] {
  return score.tracks
    .flatMap((track) => track.events)
    .map((event, index) => ({ event, index }))
    .sort((left, right) => left.event.startTime - right.event.startTime || left.index - right.index)
    .map(({ event }) => event)
}
