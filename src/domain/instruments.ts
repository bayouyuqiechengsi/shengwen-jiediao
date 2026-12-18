import type { InstrumentId } from './music'
import { publicAsset } from '../lib/publicAsset'

export interface InstrumentDefinition {
  id: InstrumentId
  label: string
  englishLabel: string
  role: string
  color: string
  visualPreset: string
  sampleUrl: string
}

export const INSTRUMENTS: readonly InstrumentDefinition[] = [
  { id: 'guzheng', label: '古筝', englishLabel: 'Guzheng', role: '主旋律', color: '#f0bc64', visualPreset: 'guzheng-string', sampleUrl: publicAsset('audio/instruments/guzheng-fs4.mp3') },
  { id: 'pipa', label: '琵琶', englishLabel: 'Pipa', role: '装饰音', color: '#ef7d6c', visualPreset: 'pipa-burst', sampleUrl: publicAsset('audio/instruments/pipa-fs4.mp3') },
  { id: 'daruan', label: '大阮', englishLabel: 'Daruan', role: '中低音', color: '#9d78df', visualPreset: 'daruan-pulse', sampleUrl: publicAsset('audio/instruments/daruan-cs3.mp3') },
  { id: 'sheng', label: '笙', englishLabel: 'Sheng', role: '持续和声', color: '#78c5a6', visualPreset: 'sheng-cluster', sampleUrl: publicAsset('audio/instruments/sheng-fs4.mp3') },
  { id: 'xiao', label: '洞箫', englishLabel: 'Xiao', role: '气息回应', color: '#72a9d8', visualPreset: 'xiao-breath', sampleUrl: publicAsset('audio/instruments/xiao-fs4.mp3') },
  { id: 'qing', label: '磬', englishLabel: 'Qing', role: '段落重音', color: '#c9d1dc', visualPreset: 'qing-resonance', sampleUrl: publicAsset('audio/instruments/qing-c5-placeholder.mp3') },
] as const

export function getInstrument(id: InstrumentId): InstrumentDefinition {
  const instrument = INSTRUMENTS.find((item) => item.id === id)
  if (!instrument) throw new Error(`Unknown instrument: ${id}`)
  return instrument
}
