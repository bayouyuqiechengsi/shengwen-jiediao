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
  beatMs: number
}

const PHRASE_KEYS: readonly PhraseKey[] = [
  { key: 'a', instrument: 'pipa', label: '轮指', beatMs: 260, steps: [{ midi: 66, beats: 1, accent: 1.6 }, { midi: 70, beats: 1, accent: .72 }, { midi: 73, beats: .5, accent: 1.18 }, { midi: 70, beats: 1, accent: .78 }] },
  { key: 's', instrument: 'pipa', label: '扫弦', beatMs: 230, steps: [{ midi: 73, beats: 1.5, accent: 1.7 }, { midi: 70, beats: .5, accent: .7 }, { midi: 68, beats: .5, accent: .86 }, { midi: 66, beats: 1, accent: 1.24 }] },
  { key: 'd', instrument: 'pipa', label: '挑轮', beatMs: 190, steps: [{ midi: 66, beats: .5, accent: 1.45 }, { midi: 73, beats: 1, accent: .76 }, { midi: 70, beats: .5, accent: 1.2 }, { midi: 75, beats: 1.5, accent: .9 }] },
  { key: 'f', instrument: 'pipa', label: '滚奏', beatMs: 160, steps: [{ midi: 68, beats: .5, accent: 1.25 }, { midi: 70, beats: .5, accent: .78 }, { midi: 73, beats: .5, accent: .92 }, { midi: 75, beats: 1, accent: 1.55 }] },
  { key: 'z', instrument: 'daruan', label: '低音型一', beatMs: 420, steps: [{ midi: 49, beats: 1.5, accent: 1.7 }, { midi: 56, beats: .5, accent: .68 }, { midi: 53, beats: 1, accent: 1.15 }, { midi: 51, beats: 1, accent: .82 }] },
  { key: 'x', instrument: 'daruan', label: '低音型二', beatMs: 380, steps: [{ midi: 49, beats: 1, accent: 1.5 }, { midi: 53, beats: 1, accent: .75 }, { midi: 56, beats: 2, accent: 1.3 }, { midi: 53, beats: .5, accent: .7 }] },
  { key: 'c', instrument: 'daruan', label: '切分低音', beatMs: 320, steps: [{ midi: 56, beats: .5, accent: 1.25 }, { midi: 49, beats: 1.5, accent: 1.65 }, { midi: 53, beats: .5, accent: .72 }, { midi: 51, beats: 1, accent: 1.05 }] },
  { key: 'v', instrument: 'daruan', label: '行进低音', beatMs: 300, steps: [{ midi: 49, beats: 1, accent: 1.4 }, { midi: 51, beats: 1, accent: .8 }, { midi: 53, beats: 1, accent: 1.08 }, { midi: 56, beats: 1, accent: .9 }] },
  { key: 'y', instrument: 'sheng', label: '和声云一', beatMs: 680, steps: [{ midi: 66, beats: 2, accent: 1.45 }, { midi: 73, beats: 1, accent: .78 }, { midi: 70, beats: 1.5, accent: 1.12 }] },
  { key: 'u', instrument: 'sheng', label: '和声云二', beatMs: 620, steps: [{ midi: 70, beats: 1, accent: 1.28 }, { midi: 75, beats: 2.5, accent: 1.52 }, { midi: 73, beats: .5, accent: .72 }] },
  { key: 'i', instrument: 'sheng', label: '和声云三', beatMs: 590, steps: [{ midi: 66, beats: 1.5, accent: 1.35 }, { midi: 70, beats: .5, accent: .74 }, { midi: 75, beats: 2, accent: 1.58 }] },
  { key: 'g', instrument: 'xiao', label: '气息句一', beatMs: 500, steps: [{ midi: 66, beats: 1.5, accent: 1.35 }, { midi: 68, beats: .5, accent: .68 }, { midi: 70, beats: 1, accent: .92 }, { midi: 73, beats: 2, accent: 1.42 }] },
  { key: 'h', instrument: 'xiao', label: '气息句二', beatMs: 540, steps: [{ midi: 73, beats: 2, accent: 1.5 }, { midi: 70, beats: 1, accent: .76 }, { midi: 68, beats: .5, accent: .7 }, { midi: 66, beats: 1.5, accent: 1.18 }] },
  { key: 'j', instrument: 'xiao', label: '回声句', beatMs: 610, steps: [{ midi: 66, beats: 1, accent: 1.25 }, { midi: 73, beats: 2, accent: 1.55 }, { midi: 70, beats: 1.5, accent: .84 }] },
  { key: 'b', instrument: 'qing', label: '清磬', beatMs: 720, steps: [{ midi: 72, beats: 1, accent: 1.7 }, { midi: 79, beats: 3, accent: .75 }] },
  { key: 'n', instrument: 'qing', label: '双磬', beatMs: 600, steps: [{ midi: 72, beats: 1, accent: 1.65 }, { midi: 75, beats: .5, accent: .72 }, { midi: 79, beats: 2.5, accent: 1.3 }] },
  { key: 'm', instrument: 'qing', label: '远磬', beatMs: 820, steps: [{ midi: 79, beats: 2.5, accent: 1.55 }, { midi: 72, beats: 1.5, accent: .7 }] },
] as const

const PHRASE_GROUPS: ReadonlyArray<{ instrument: Exclude<InstrumentId, 'guzheng'>; keys: string }> = [
  { instrument: 'pipa', keys: 'A S D F' },
  { instrument: 'daruan', keys: 'Z X C V' },
  { instrument: 'sheng', keys: 'Y U I' },
  { instrument: 'xiao', keys: 'G H J' },
  { instrument: 'qing', keys: 'B N M' },
]

const DEGREE_BY_STEP: readonly ScaleDegree[] = ['gong', 'shang', 'jue', 'zhi', 'yu']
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
        step="5"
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

  const startPhrase = useCallback((key: string) => {
    const phrase = phraseByKey.get(key)
    if (!phrase || heldPhrases.current.has(key)) return
    const definition = getInstrument(phrase.instrument)
    const speed = phraseSpeedsRef.current[phrase.instrument] / 100
    const effectiveBeatMs = Math.round(phrase.beatMs / speed)
    eventSequence += 1
    const eventId = `phrase-${eventSequence}`
    const visualEvent: MusicEvent = {
      id: eventId,
      source: 'human',
      instrument: phrase.instrument,
      startTime: 0,
      duration: 30,
      midi: phrase.steps[0].midi,
      pitch: '预设乐句',
      frequency: 440 * 2 ** ((phrase.steps[0].midi - 69) / 12),
      scaleDegree: 'gong',
      velocity: 0.82,
      confidence: 1,
      visualPreset: definition.visualPreset,
      phrase: { key: phrase.key, beatMs: effectiveBeatMs, steps: phrase.steps.map((step) => ({ ...step })) },
    }
    const held: HeldPhrase = { eventId, instrument: phrase.instrument, startedAt: nowSeconds() }
    heldPhrases.current.set(key, held)
    recorder.record(visualEvent)
    onVisualEventRef.current?.(visualEvent)
    setMessage(`${definition.label} · ${phrase.label}（松键结束）`)

    let step = 0
    const playStep = () => {
      if (!heldPhrases.current.has(key)) return
      const phraseStep = phrase.steps[step % phrase.steps.length]
      const midi = phraseStep.midi
      const stepDuration = effectiveBeatMs * phraseStep.beats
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
      held.timer = window.setTimeout(playStep, stepDuration)
    }
    playStep()
  }, [audioEngine, nowSeconds, phraseByKey, recorder.record])

  const stopPhrase = useCallback((key: string) => {
    const held = heldPhrases.current.get(key)
    if (!held) return
    if (held.timer) window.clearTimeout(held.timer)
    const duration = Number(Math.max(0.08, nowSeconds() - held.startedAt).toFixed(3))
    heldPhrases.current.delete(key)
    audioEngine.stopInstrument(held.instrument)
    recorder.updateDuration(held.eventId, duration)
    onVisualEventEndRef.current?.(held.eventId, duration)
    setMessage(`${getInstrument(held.instrument).label} · 乐句完成 ${duration.toFixed(2)}s`)
  }, [audioEngine, nowSeconds, recorder.updateDuration])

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
      for (const [key] of heldPhrases.current) stopPhrase(key)
    }
  }, [phraseByKey, startPhrase, stopPhrase, triggerMelody])

  return (
    <section className="play-panel" aria-label="自由演奏">
      <div className="instrument-bank" aria-label="键盘音色映射">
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
              <small>{usesBackupVoice ? '采样不可用 · 使用合成备用音色' : '按住播放预设乐句'}</small>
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
