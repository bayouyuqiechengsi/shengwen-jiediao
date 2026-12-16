import Meyda from 'meyda'
import type {
  AnalysisChannelId,
  InstrumentId,
  MusicEvent,
  MusicTrack,
  ScaleDegree,
  Score,
  SoundLayerId,
} from '../domain/music'

const CHANNELS: ReadonlyArray<{ id: AnalysisChannelId; label: string; color: string }> = [
  { id: 'melody', label: '弹拨旋律', color: '#f0bc64' },
  { id: 'bass', label: '低频厚音', color: '#9d78df' },
  { id: 'percussion', label: '瞬态敲击', color: '#ef7d6c' },
  { id: 'sustain', label: '持续气息', color: '#78c5a6' },
  { id: 'texture', label: '噪声纹理', color: '#72a9d8' },
]

const DEGREE_OFFSETS: ReadonlyArray<{ offset: number; degree: ScaleDegree }> = [
  { offset: 0, degree: 'gong' },
  { offset: 2, degree: 'shang' },
  { offset: 4, degree: 'jue' },
  { offset: 7, degree: 'zhi' },
  { offset: 9, degree: 'yu' },
]

export interface DecodedAudio {
  sampleRate: number
  duration: number
  channels: Float32Array[]
}

export interface ActivityDatum {
  id: SoundLayerId
  label: string
  activity: number
  confidence: number
  color: string
}

export interface AnalysisResult {
  id: string
  title: string
  analysisKind: 'reference-preset' | 'five-channel-fallback'
  confirmedInstruments: InstrumentId[]
  disclaimer: string
  metadata: {
    fileName: string
    mimeType: string
    size: number
    duration: number
    reselectionRequired?: boolean
  }
  activity: ActivityDatum[]
  score: Score
  audioUrl?: string
}

export interface AnalyzeUploadOptions {
  maxBytes?: number
  decodeAudio?: (file: File) => Promise<DecodedAudio>
}

const DEFAULT_MAX_BYTES = 80 * 1024 * 1024
const FRAME_SIZE = 2048
const HOP_SIZE = 1024

async function decodeInBrowser(file: File): Promise<DecodedAudio> {
  const AudioContextClass = window.AudioContext
  if (!AudioContextClass) throw new Error('当前浏览器不支持音频解析')
  const context = new AudioContextClass()
  try {
    const audioBuffer = await context.decodeAudioData(await file.arrayBuffer())
    return {
      sampleRate: audioBuffer.sampleRate,
      duration: audioBuffer.duration,
      channels: Array.from({ length: audioBuffer.numberOfChannels }, (_, index) => (
        new Float32Array(audioBuffer.getChannelData(index))
      )),
    }
  } finally {
    await context.close()
  }
}

function mixToMono(channels: readonly Float32Array[]) {
  const length = Math.max(0, ...channels.map((channel) => channel.length))
  const mono = new Float32Array(length)
  for (const channel of channels) {
    for (let index = 0; index < channel.length; index += 1) mono[index] += channel[index] / channels.length
  }
  return mono
}

function estimateFrequency(frame: Float32Array, sampleRate: number) {
  let crossings = 0
  for (let index = 1; index < frame.length; index += 1) {
    if ((frame[index - 1] <= 0 && frame[index] > 0) || (frame[index - 1] >= 0 && frame[index] < 0)) crossings += 1
  }
  const estimate = crossings * sampleRate / (2 * frame.length)
  return Math.min(1_800, Math.max(55, estimate || 220))
}

function pentatonicPitch(frequency: number) {
  const rawMidi = Math.round(69 + 12 * Math.log2(frequency / 440))
  let best = { midi: rawMidi, degree: 'gong' as ScaleDegree, distance: Number.POSITIVE_INFINITY }
  for (let midi = rawMidi - 6; midi <= rawMidi + 6; midi += 1) {
    const relative = ((midi - 66) % 12 + 12) % 12
    const match = DEGREE_OFFSETS.find(({ offset }) => offset === relative)
    if (match && Math.abs(midi - rawMidi) < best.distance) {
      best = { midi, degree: match.degree, distance: Math.abs(midi - rawMidi) }
    }
  }
  const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
  return {
    midi: best.midi,
    degree: best.degree,
    pitch: `${names[((best.midi % 12) + 12) % 12]}${Math.floor(best.midi / 12) - 1}`,
    frequency: 440 * 2 ** ((best.midi - 69) / 12),
  }
}

function classifyFrame(
  centroid: number,
  zcr: number,
  flatness: number,
  frequency: number,
  sustainRatio: number,
): AnalysisChannelId {
  const noisy = flatness > .24 || zcr > .12
  if (frequency < 175 && flatness < .3) return 'bass'
  if (sustainRatio < .42 && (noisy || centroid > 80)) return 'percussion'
  if (noisy) return 'texture'
  if (sustainRatio > .68) return 'sustain'
  return 'melody'
}

function frameRms(frame: Float32Array) {
  if (!frame.length) return 0
  let energy = 0
  for (const sample of frame) energy += sample * sample
  return Math.sqrt(energy / frame.length)
}

export async function analyzeUpload(file: File, options: AnalyzeUploadOptions = {}): Promise<AnalysisResult> {
  const supportedType = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav'].includes(file.type)
  const supportedExtension = /\.(mp3|wav)$/i.test(file.name)
  if (!supportedType || !supportedExtension) throw new Error('仅支持 MP3 或 WAV 音频文件')
  if (file.size > (options.maxBytes ?? DEFAULT_MAX_BYTES)) throw new Error('音频文件过大，请选择更小的文件')

  let decoded: DecodedAudio
  try {
    decoded = await (options.decodeAudio ?? decodeInBrowser)(file)
  } catch (error) {
    const detail = error instanceof Error ? `：${error.message}` : ''
    throw new Error(`无法解析音频${detail}`)
  }
  if (!decoded.channels.length || decoded.duration <= 0) throw new Error('无法解析音频：音轨为空')

  const mono = mixToMono(decoded.channels)
  const events: MusicEvent[] = []
  let previousRms = 0
  Meyda.bufferSize = FRAME_SIZE
  Meyda.sampleRate = decoded.sampleRate

  for (let offset = 0; offset + FRAME_SIZE <= mono.length; offset += HOP_SIZE) {
    const frame = mono.slice(offset, offset + FRAME_SIZE)
    const features = Meyda.extract(['rms', 'spectralCentroid', 'spectralFlatness', 'zcr'], frame)
    const rms = features?.rms ?? 0
    const centroid = features?.spectralCentroid ?? 0
    const flatness = features?.spectralFlatness ?? 1
    const zcr = (features?.zcr ?? 0) / FRAME_SIZE
    const isFirstAudibleFrame = events.length === 0 && rms > 0.015
    const isOnset = rms > 0.018 && (isFirstAudibleFrame || rms > previousRms * 1.22)
    if (isOnset) {
      const estimatedFrequency = estimateFrequency(frame, decoded.sampleRate)
      const envelopeRms = [0, 2, 4, 6, 8].map((hop) => {
        const frameOffset = offset + HOP_SIZE * hop
        return frameRms(mono.slice(frameOffset, Math.min(mono.length, frameOffset + FRAME_SIZE)))
      })
      const peakRms = Math.max(...envelopeRms, .001)
      const sustainRatio = envelopeRms.at(-1)! / peakRms
      const instrument = classifyFrame(centroid, zcr, flatness, estimatedFrequency, sustainRatio)
      const pitch = pentatonicPitch(estimatedFrequency)
      const startTime = offset / decoded.sampleRate
      events.push({
        id: `analysis-${events.length}-${Math.round(startTime * 1000)}`,
        source: 'analysis',
        instrument,
        startTime,
        duration: Math.max(0.12, Math.min(1.2, HOP_SIZE / decoded.sampleRate * 4)),
        midi: pitch.midi,
        pitch: pitch.pitch,
        frequency: pitch.frequency,
        scaleDegree: pitch.degree,
        velocity: Math.min(1, Math.max(0.2, rms * 5)),
        confidence: 0.45 + Math.min(0.3, rms * 2),
        visualPreset: `analysis-${instrument}`,
      })
    }
    previousRms = rms
  }

  if (events.length === 0) {
    const pitch = pentatonicPitch(220)
    events.push({
      id: 'analysis-fallback-0', source: 'analysis', instrument: 'texture', startTime: 0,
      duration: Math.min(1, decoded.duration), midi: pitch.midi, pitch: pitch.pitch,
      frequency: pitch.frequency, scaleDegree: pitch.degree, velocity: 0.25,
      confidence: 0.3, visualPreset: 'analysis-texture',
    })
  }

  events.sort((left, right) => left.startTime - right.startTime)
  for (let index = 0; index < events.length; index += 1) {
    const nextStart = events[index + 1]?.startTime ?? decoded.duration
    events[index].duration = Math.max(.18, Math.min(3.2, nextStart - events[index].startTime))
  }
  const tracks: MusicTrack[] = CHANNELS.map(({ id }) => ({
    instrument: id,
    events: events.filter((event) => event.instrument === id),
  }))
  const activity = CHANNELS.map((channel) => {
    const channelEvents = events.filter((event) => event.instrument === channel.id)
    return {
      ...channel,
      activity: channelEvents.reduce((sum, event) => sum + event.velocity, 0),
      confidence: channelEvents.length
        ? channelEvents.reduce((sum, event) => sum + event.confidence, 0) / channelEvents.length
        : 0,
    }
  })
  const id = `upload-${Date.now()}-${Math.round(decoded.duration * 1000)}`

  return {
    id,
    title: file.name.replace(/\.(mp3|wav)$/i, ''),
    analysisKind: 'five-channel-fallback',
    confirmedInstruments: [],
    disclaimer: '每个事件都会保留音高，再依据频谱亮度、噪声比例、低频位置、衰减速度与持续性分配为弹拨旋律、低频厚音、瞬态敲击、持续气息和噪声纹理。浏览器端区分的是音色质感，不代表精确乐器分离、名称识别或多轨源分离。',
    metadata: {
      fileName: file.name,
      mimeType: file.type,
      size: file.size,
      duration: decoded.duration,
      reselectionRequired: file.size > 12 * 1024 * 1024,
    },
    activity,
    score: {
      id: `${id}-score`, title: file.name, mode: 'analyze', duration: decoded.duration,
      bpm: 84, root: 'F#', scale: 'pentatonic', tracks,
    },
  }
}
