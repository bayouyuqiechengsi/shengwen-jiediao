import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { AudioEngine } from '../../audio/audioEngine'
import { getInstrument, INSTRUMENTS } from '../../domain/instruments'
import type { InstrumentId, MusicEvent, PhraseStep, ScaleDegree, Score } from '../../domain/music'
import { polygonSides } from '../../domain/music'
import { usePerformanceRecorder } from './usePerformanceRecorder'

const NOTES: ReadonlyArray<{
  key: string
  label: string
  degree: ScaleDegree
  midi: number
  pitch: string
  frequency: number
}> = [
  { key: 'q', label: '宫', degree: 'gong', midi: 66, pitch: 'F#4', frequency: 369.99 },
  { key: 'w', label: '商', degree: 'shang', midi: 68, pitch: 'G#4', frequency: 415.3 },
  { key: 'e', label: '角', degree: 'jue', midi: 70, pitch: 'A#4', frequency: 466.16 },
  { key: 'r', label: '徵', degree: 'zhi', midi: 73, pitch: 'C#5', frequency: 554.37 },
  { key: 't', label: '羽', degree: 'yu', midi: 75, pitch: 'D#5', frequency: 622.25 },
]

interface PhraseKey {
  key: string
  instrument: Exclude<InstrumentId, 'guzheng'>
  label: string
  steps: readonly PhraseStep[]
}

function makePhrase(notes: readonly number[], beats: readonly number[], accents: readonly number[]): PhraseStep[] {
  if (notes.length !== 8 || beats.length !== 8 || accents.length !== 8) {
    throw new Error('Accompaniment phrases must contain exactly eight notes')
  }
  return notes.map((midi, index) => ({ midi, beats: beats[index], accent: accents[index] }))
}

const PIPA_BEATS = [1, .5, .5, 1, 1, .5, .5, 3] as const
const PIPA_ACCENTS = [1.34, .7, 1.04, .72, .86, .68, 1.08, .92] as const
const BASS_BEATS = [1, 1, 1, 1, 1, 1, 1, 1] as const
const BASS_ACCENTS = [1.36, .7, 1.02, .72, 1.14, .68, .88, 1.18] as const
const PAD_BEATS = [2, 2, 2, 2, 2, 2, 2, 2] as const
const PAD_ACCENTS = [1.12, .72, .9, .68, 1.04, .7, .88, .82] as const
const BREATH_BEATS = [1, 1, 1, 1, 1, 1, 1, 1] as const
const BREATH_ACCENTS = [.96, .9, .94, .92, 1, .91, .95, .93] as const
const QING_BEATS = [1, 1, 2, 4, 1, 1, 2, 4] as const
const QING_ACCENTS = [1.28, .58, .82, .56, 1.08, .54, .76, .68] as const

const PHRASE_KEYS: readonly PhraseKey[] = [
  { key: 'a', instrument: 'pipa', label: '轮指', steps: makePhrase([66, 70, 73, 70, 68, 70, 73, 66], PIPA_BEATS, PIPA_ACCENTS) },
  { key: 's', instrument: 'pipa', label: '扫弦', steps: makePhrase([73, 75, 73, 70, 68, 70, 68, 66], PIPA_BEATS, PIPA_ACCENTS) },
  { key: 'd', instrument: 'pipa', label: '挑轮', steps: makePhrase([66, 73, 70, 75, 73, 70, 68, 66], PIPA_BEATS, PIPA_ACCENTS) },
  { key: 'f', instrument: 'pipa', label: '滚奏', steps: makePhrase([68, 70, 73, 75, 73, 70, 68, 66], PIPA_BEATS, PIPA_ACCENTS) },
  { key: 'z', instrument: 'daruan', label: '低音型一', steps: makePhrase([49, 54, 56, 54, 51, 49, 44, 42], BASS_BEATS, BASS_ACCENTS) },
  { key: 'x', instrument: 'daruan', label: '低音型二', steps: makePhrase([42, 49, 51, 54, 49, 51, 49, 42], BASS_BEATS, BASS_ACCENTS) },
  { key: 'c', instrument: 'daruan', label: '切分低音', steps: makePhrase([49, 49, 56, 54, 51, 54, 49, 42], BASS_BEATS, BASS_ACCENTS) },
  { key: 'v', instrument: 'daruan', label: '行进低音', steps: makePhrase([42, 44, 46, 49, 51, 49, 46, 42], BASS_BEATS, BASS_ACCENTS) },
  { key: 'y', instrument: 'sheng', label: '和声云一', steps: makePhrase([66, 70, 73, 70, 68, 70, 73, 66], PAD_BEATS, PAD_ACCENTS) },
  { key: 'u', instrument: 'sheng', label: '和声云二', steps: makePhrase([70, 73, 75, 73, 70, 68, 73, 66], PAD_BEATS, PAD_ACCENTS) },
  { key: 'i', instrument: 'sheng', label: '和声云三', steps: makePhrase([66, 73, 70, 75, 73, 70, 68, 66], PAD_BEATS, PAD_ACCENTS) },
  { key: 'g', instrument: 'xiao', label: '气息句一', steps: makePhrase([66, 68, 70, 73, 75, 73, 70, 66], BREATH_BEATS, BREATH_ACCENTS) },
  { key: 'h', instrument: 'xiao', label: '气息句二', steps: makePhrase([73, 75, 73, 70, 68, 70, 68, 66], BREATH_BEATS, BREATH_ACCENTS) },
  { key: 'j', instrument: 'xiao', label: '回声句', steps: makePhrase([66, 70, 73, 70, 75, 73, 68, 66], BREATH_BEATS, BREATH_ACCENTS) },
  { key: 'b', instrument: 'qing', label: '清磬', steps: makePhrase([73, 80, 75, 73, 80, 75, 73, 66], QING_BEATS, QING_ACCENTS) },
  { key: 'n', instrument: 'qing', label: '双磬', steps: makePhrase([73, 75, 80, 75, 73, 68, 73, 66], QING_BEATS, QING_ACCENTS) },
  { key: 'm', instrument: 'qing', label: '远磬', steps: makePhrase([80, 75, 73, 68, 75, 73, 68, 66], QING_BEATS, QING_ACCENTS) },
] as const

const PHRASE_GROUPS: ReadonlyArray<{ instrument: Exclude<InstrumentId, 'guzheng'>; keys: string }> = [
  { instrument: 'pipa', keys: 'A S D F' },
  { instrument: 'daruan', keys: 'Z X C V' },
  { instrument: 'sheng', keys: 'Y U I' },
  { instrument: 'xiao', keys: 'G H J' },
  { instrument: 'qing', keys: 'B N M' },
]

const DEGREE_BY_STEP: readonly ScaleDegree[] = ['gong', 'shang', 'jue', 'zhi', 'yu']
const PENTATONIC_PITCH_CLASSES = new Set([1, 3, 6, 8, 10])
const MASTER_BPM = 84
const GRID_DIVISIONS = 4
const EMPTY_DISABLED_INSTRUMENTS: readonly InstrumentId[] = []
const DEFAULT_INSTRUMENT_VOLUMES: Record<InstrumentId, number> = {
  guzheng: 90,
  pipa: 42,
  daruan: 36,
  sheng: 24,
  xiao: 30,
  qing: 22,
}
type AccompanimentInstrument = Exclude<InstrumentId, 'guzheng'>
const DEFAULT_PHRASE_SPEEDS: Record<AccompanimentInstrument, number> = {
  pipa: 75,
  daruan: 75,
  sheng: 75,
  xiao: 75,
  qing: 75,
}

export function quantizeMidiToPentatonic(midi: number) {
  for (let distance = 0; distance <= 6; distance += 1) {
    for (const candidate of distance ? [midi + distance, midi - distance] : [midi]) {
      if (PENTATONIC_PITCH_CLASSES.has((candidate % 12 + 12) % 12)) return candidate
    }
  }
  return midi
}

export function quantizedPhraseSteps(steps: readonly PhraseStep[], speedPercent: number): PhraseStep[] {
  const speed = Math.max(.5, Math.min(1.5, speedPercent / 100))
  return steps.map((step) => ({
    ...step,
    midi: quantizeMidiToPentatonic(step.midi),
    beats: Math.max(.25, Math.round((step.beats / speed) * GRID_DIVISIONS) / GRID_DIVISIONS),
  }))
}

export function nextRhythmGridTime(nowSeconds: number, originSeconds: number, bpm = MASTER_BPM) {
  const gridSeconds = 60 / bpm / GRID_DIVISIONS
  const gridIndex = Math.max(0, Math.ceil((nowSeconds - originSeconds) / gridSeconds - 1e-6))
  return originSeconds + gridIndex * gridSeconds
}

function InstrumentVolumeControl({
  instrument,
  label,
  value,
  onChange,
}: {
  instrument: InstrumentId
  label: string
  value: number
  onChange: (instrument: InstrumentId, value: number) => void
}) {
  return (
    <label className="instrument-volume">
      <span>音量</span>
      <input
        type="range"
        min="0"
        max="100"
        step="1"
        value={value}
        aria-label={`${label}音量`}
        onChange={(event) => onChange(instrument, Number(event.currentTarget.value))}
      />
      <output>{value}%</output>
    </label>
  )
}

function PhraseSpeedControl({
  instrument,
  label,
  value,
  onChange,
}: {
  instrument: AccompanimentInstrument
  label: string
  value: number
  onChange: (instrument: AccompanimentInstrument, value: number) => void
}) {
  return (
    <label className="instrument-volume instrument-speed">
      <span>速度</span>
      <input
        type="range"
        min="50"
        max="150"
        step="25"
        value={value}
        aria-label={`${label}乐句速度`}
        onChange={(event) => onChange(instrument, Number(event.currentTarget.value))}
      />
      <output>{(value / 100).toFixed(2)}×</output>
    </label>
  )
}

export interface PlayPanelProps {
  audioEngine: AudioEngine
  onVisualEvent?: (event: MusicEvent) => void
  onVisualEventEnd?: (id: string, duration: number) => void
  onReplay?: (score: Score) => void
  disabledInstruments?: readonly InstrumentId[]
  now?: () => number
}

interface HeldPhrase {
  eventId: string
  instrument: Exclude<InstrumentId, 'guzheng'>
  startedAt: number
  started: boolean
  down: boolean
  startTimer?: ReturnType<typeof window.setTimeout>
  timer?: ReturnType<typeof window.setTimeout>
}

let eventSequence = 0

export function PlayPanel({
  audioEngine,
  onVisualEvent,
  onVisualEventEnd,
  onReplay,
  disabledInstruments = EMPTY_DISABLED_INSTRUMENTS,
  now,
}: PlayPanelProps) {
  const [message, setMessage] = useState('主旋律 Q–T · 其余键控制预设乐句')
  const [instrumentVolumes, setInstrumentVolumes] = useState(DEFAULT_INSTRUMENT_VOLUMES)
  const [phraseSpeeds, setPhraseSpeeds] = useState(DEFAULT_PHRASE_SPEEDS)
  const phraseSpeedsRef = useRef(DEFAULT_PHRASE_SPEEDS)
  const nowSeconds = useCallback(() => now?.() ?? performance.now() / 1000, [now])
  const rhythmOrigin = useRef(nowSeconds())
  const recorder = usePerformanceRecorder(nowSeconds)
  const liveKeys = useRef(new Set<string>())
  const heldPhrases = useRef(new Map<string, HeldPhrase>())
  const onVisualEventRef = useRef(onVisualEvent)
  const onVisualEventEndRef = useRef(onVisualEventEnd)
  onVisualEventRef.current = onVisualEvent
  onVisualEventEndRef.current = onVisualEventEnd
  const phraseByKey = useMemo(() => new Map(PHRASE_KEYS.map((phrase) => [phrase.key, phrase])), [])

  useEffect(() => {
    for (const instrument of INSTRUMENTS) {
      audioEngine.setInstrumentVolume(instrument.id, instrumentVolumes[instrument.id] / 100)
    }
  }, [audioEngine])

  const changeInstrumentVolume = useCallback((instrument: InstrumentId, value: number) => {
    const normalized = Math.min(100, Math.max(0, value))
    setInstrumentVolumes((current) => ({ ...current, [instrument]: normalized }))
    audioEngine.setInstrumentVolume(instrument, normalized / 100)
  }, [audioEngine])

  const changePhraseSpeed = useCallback((instrument: AccompanimentInstrument, value: number) => {
    const normalized = Math.min(150, Math.max(50, value))
    phraseSpeedsRef.current = { ...phraseSpeedsRef.current, [instrument]: normalized }
    setPhraseSpeeds(phraseSpeedsRef.current)
  }, [])

  const triggerMelody = useCallback((key: string) => {
    const note = NOTES.find((item) => item.key === key)
    if (!note || disabledInstruments.includes('guzheng')) return
    eventSequence += 1
    const event: MusicEvent = {
      id: `live-${eventSequence}`,
      source: 'human',
      instrument: 'guzheng',
      startTime: 0,
      duration: 0.46,
      midi: note.midi,
      pitch: note.pitch,
      frequency: note.frequency,
      scaleDegree: note.degree,
      velocity: 0.78,
      confidence: 1,
      visualPreset: 'guzheng-string',
    }
    void audioEngine.playEvent(event).catch(() => setMessage('请先点击“进入体验”开启声音'))
    recorder.record(event)
    onVisualEventRef.current?.(event)
    setMessage(`古筝主旋律 · ${note.label}`)
  }, [audioEngine, disabledInstruments, recorder.record])

  const finishPhrase = useCallback((key: string) => {
    const held = heldPhrases.current.get(key)
    if (!held) return
    if (held.startTimer) window.clearTimeout(held.startTimer)
    if (held.timer) window.clearTimeout(held.timer)
    const duration = Number(Math.max(0.08, nowSeconds() - held.startedAt).toFixed(3))
    heldPhrases.current.delete(key)
    audioEngine.stopInstrument(held.instrument)
    if (held.started) {
      recorder.updateDuration(held.eventId, duration)
      onVisualEventEndRef.current?.(held.eventId, duration)
      setMessage(`${getInstrument(held.instrument).label} · 乐句完成 ${duration.toFixed(2)}s`)
    }
  }, [audioEngine, nowSeconds, recorder.updateDuration])

  const startPhrase = useCallback((key: string) => {
    const phrase = phraseByKey.get(key)
    if (!phrase || heldPhrases.current.has(key)) return
    const definition = getInstrument(phrase.instrument)
    const beatMs = Math.round(60_000 / MASTER_BPM)
    const normalizedSteps = quantizedPhraseSteps(phrase.steps, phraseSpeedsRef.current[phrase.instrument])
    const pressedAt = nowSeconds()
    const scheduledAt = nextRhythmGridTime(pressedAt, rhythmOrigin.current)
    eventSequence += 1
    const eventId = `phrase-${eventSequence}`
    const visualEvent: MusicEvent = {
      id: eventId,
      source: 'human',
      instrument: phrase.instrument,
      startTime: 0,
      duration: 30,
      midi: normalizedSteps[0].midi,
      pitch: '预设乐句',
      frequency: 440 * 2 ** ((normalizedSteps[0].midi - 69) / 12),
      scaleDegree: 'gong',
      velocity: 0.82,
      confidence: 1,
      visualPreset: definition.visualPreset,
      phrase: { key: phrase.key, beatMs, steps: normalizedSteps },
    }
    const held: HeldPhrase = { eventId, instrument: phrase.instrument, startedAt: scheduledAt, started: false, down: true }
    heldPhrases.current.set(key, held)
    setMessage(`${definition.label} · ${phrase.label}（等待下一 1/16 拍）`)

    const beginPhrase = () => {
      const active = heldPhrases.current.get(key)
      if (!active) return
      active.started = true
      active.startedAt = nowSeconds()
      recorder.record(visualEvent)
      onVisualEventRef.current?.(visualEvent)
      setMessage(`${definition.label} · ${phrase.label}（已对齐 ${MASTER_BPM} BPM）`)

      let step = 0
      const playStep = () => {
        const current = heldPhrases.current.get(key)
        if (!current) return
        if (!current.down && step > 0) {
          finishPhrase(key)
          return
        }
        const phraseStep = normalizedSteps[step % normalizedSteps.length]
        const midi = phraseStep.midi
        const stepDuration = beatMs * phraseStep.beats
        const audioEvent: MusicEvent = {
          ...visualEvent,
          id: `${eventId}-step-${step}`,
          duration: Math.max(0.14, stepDuration / 1000 * 0.92),
          midi,
          frequency: 440 * 2 ** ((midi - 69) / 12),
          scaleDegree: DEGREE_BY_STEP[step % DEGREE_BY_STEP.length],
          velocity: Math.min(1, .52 + phraseStep.accent * .28),
          phraseStep: true,
        }
        void audioEngine.playEvent(audioEvent)
        step += 1
        current.timer = window.setTimeout(playStep, stepDuration)
      }
      playStep()
    }
    held.startTimer = window.setTimeout(beginPhrase, Math.max(0, (scheduledAt - pressedAt) * 1_000))
  }, [audioEngine, finishPhrase, nowSeconds, phraseByKey, recorder.record])

  const stopPhrase = useCallback((key: string) => {
    const held = heldPhrases.current.get(key)
    if (!held) return
    held.down = false
    if (held.started) finishPhrase(key)
  }, [finishPhrase])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement) return
      const key = event.key.toLowerCase()
      if (event.repeat || liveKeys.current.has(key)) return
      if (NOTES.some((note) => note.key === key)) {
        liveKeys.current.add(key)
        triggerMelody(key)
      } else if (phraseByKey.has(key)) {
        liveKeys.current.add(key)
        startPhrase(key)
      }
    }
    function handleKeyUp(event: KeyboardEvent) {
      const key = event.key.toLowerCase()
      stopPhrase(key)
      liveKeys.current.delete(key)
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      for (const held of heldPhrases.current.values()) {
        if (held.startTimer) window.clearTimeout(held.startTimer)
        if (held.timer) window.clearTimeout(held.timer)
        audioEngine.stopInstrument(held.instrument)
      }
      heldPhrases.current.clear()
    }
  }, [audioEngine, phraseByKey, startPhrase, stopPhrase, triggerMelody])

  return (
    <section className="play-panel" aria-label="自由演奏">
      <div className="instrument-bank" aria-label="键盘音色映射">
        <section className="rhythm-master" aria-label="统一节拍与调式">
          <span>统一节拍</span><strong>{MASTER_BPM} BPM</strong>
          <div className="rhythm-master__ticks" aria-hidden="true"><i /><i /><i /><i /></div>
          <small>伴奏统一到 1/16 拍点 · F♯宫五声</small>
        </section>
        <article
          className="instrument-keymap instrument-keymap--melody"
          data-instrument="guzheng"
          style={{ '--instrument-color': getInstrument('guzheng').color } as CSSProperties}
        >
          <span>主旋律</span><strong>古筝</strong><kbd>Q W E R T</kbd><small>五声音阶</small>
          <InstrumentVolumeControl instrument="guzheng" label="古筝" value={instrumentVolumes.guzheng} onChange={changeInstrumentVolume} />
        </article>
        {PHRASE_GROUPS.map((group) => {
          const definition = getInstrument(group.instrument)
          const usesBackupVoice = disabledInstruments.includes(group.instrument)
          return (
            <article
              key={group.instrument}
              className="instrument-keymap"
              data-instrument={group.instrument}
              style={{ '--instrument-color': definition.color } as CSSProperties}
            >
              <span>{definition.role}</span><strong>{definition.label}</strong><kbd>{group.keys}</kbd>
              <small>{usesBackupVoice ? '采样不可用 · 使用合成备用音色' : '按住播放八音背景乐句'}</small>
              <InstrumentVolumeControl instrument={group.instrument} label={definition.label} value={instrumentVolumes[group.instrument]} onChange={changeInstrumentVolume} />
              <PhraseSpeedControl instrument={group.instrument} label={definition.label} value={phraseSpeeds[group.instrument]} onChange={changePhraseSpeed} />
              <div className="instrument-keymap__touch" aria-label={`${definition.label}预设乐句`}>
                {PHRASE_KEYS.filter((item) => item.instrument === group.instrument).map((phrase) => (
                  <button
                    key={phrase.key}
                    type="button"
                    aria-label={`${definition.label} ${phrase.key.toUpperCase()} ${usesBackupVoice ? '备用音色' : phrase.label}`}
                    onPointerDown={() => startPhrase(phrase.key)}
                    onPointerUp={() => stopPhrase(phrase.key)}
                    onPointerCancel={() => stopPhrase(phrase.key)}
                    onPointerLeave={() => stopPhrase(phrase.key)}
                  >
                    {phrase.key.toUpperCase()}
                  </button>
                ))}
              </div>
            </article>
          )
        })}
      </div>

      <div className="performance-status" aria-live="polite">{message}</div>

      <div className="note-tray" role="group" aria-label="古筝主旋律五声音阶">
        {NOTES.map((note) => (
          <button key={note.key} type="button" className="note-pad" aria-label={`${note.label} ${note.key.toUpperCase()}`} data-sides={polygonSides(note.degree)} onClick={() => triggerMelody(note.key)}>
            <span className="note-pad__shape" aria-hidden="true">{polygonSides(note.degree)}</span>
            <strong>{note.label}</strong><kbd>{note.key.toUpperCase()}</kbd>
          </button>
        ))}
      </div>

      <div className="record-controls" aria-label="录制控制">
        {!recorder.isRecording ? <button type="button" onClick={recorder.start}>开始录制</button> : <button type="button" onClick={recorder.stop}>停止录制</button>}
        <button type="button" disabled={recorder.events.length === 0 || recorder.isRecording} onClick={() => onReplay?.(recorder.toScore())}>回放录制</button>
        <button type="button" disabled={recorder.events.length === 0} onClick={recorder.clear}>清空</button>
        <span>{recorder.events.length} 个事件</span>
      </div>
    </section>
  )
}
