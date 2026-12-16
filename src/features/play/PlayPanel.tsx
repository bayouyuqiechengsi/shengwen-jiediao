import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { AudioEngine } from '../../audio/audioEngine'
import { getInstrument, INSTRUMENTS } from '../../domain/instruments'
import type { InstrumentId, MusicEvent, ScaleDegree, Score } from '../../domain/music'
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
  pattern: readonly number[]
  stepMs: number
}

const PHRASE_KEYS: readonly PhraseKey[] = [
  { key: 'a', instrument: 'pipa', label: '轮指', pattern: [66, 70, 73, 70], stepMs: 260 },
  { key: 's', instrument: 'pipa', label: '扫弦', pattern: [73, 70, 68, 66], stepMs: 220 },
  { key: 'd', instrument: 'pipa', label: '挑轮', pattern: [66, 73, 70, 75], stepMs: 180 },
  { key: 'f', instrument: 'pipa', label: '滚奏', pattern: [68, 70, 73, 75], stepMs: 150 },
  { key: 'z', instrument: 'daruan', label: '低音型一', pattern: [49, 56, 53, 51], stepMs: 420 },
  { key: 'x', instrument: 'daruan', label: '低音型二', pattern: [49, 53, 56, 53], stepMs: 380 },
  { key: 'c', instrument: 'daruan', label: '切分低音', pattern: [56, 49, 53, 51], stepMs: 320 },
  { key: 'v', instrument: 'daruan', label: '行进低音', pattern: [49, 51, 53, 56], stepMs: 300 },
  { key: 'y', instrument: 'sheng', label: '和声云一', pattern: [66, 73, 70], stepMs: 720 },
  { key: 'u', instrument: 'sheng', label: '和声云二', pattern: [70, 75, 73], stepMs: 680 },
  { key: 'i', instrument: 'sheng', label: '和声云三', pattern: [66, 70, 75], stepMs: 640 },
  { key: 'g', instrument: 'xiao', label: '气息句一', pattern: [66, 68, 70, 73], stepMs: 520 },
  { key: 'h', instrument: 'xiao', label: '气息句二', pattern: [73, 70, 68, 66], stepMs: 560 },
  { key: 'j', instrument: 'xiao', label: '回声句', pattern: [66, 73, 70], stepMs: 620 },
  { key: 'b', instrument: 'qing', label: '清磬', pattern: [72, 79], stepMs: 760 },
  { key: 'n', instrument: 'qing', label: '双磬', pattern: [72, 75, 79], stepMs: 620 },
  { key: 'm', instrument: 'qing', label: '远磬', pattern: [79, 72], stepMs: 900 },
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
  const nowSeconds = useCallback(() => now?.() ?? performance.now() / 1000, [now])
  const recorder = usePerformanceRecorder(nowSeconds)
  const liveKeys = useRef(new Set<string>())
  const heldPhrases = useRef(new Map<string, HeldPhrase>())
  const phraseByKey = useMemo(() => new Map(PHRASE_KEYS.map((phrase) => [phrase.key, phrase])), [])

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
    onVisualEvent?.(event)
    setMessage(`古筝主旋律 · ${note.label}`)
  }, [audioEngine, disabledInstruments, onVisualEvent, recorder.record])

  const startPhrase = useCallback((key: string) => {
    const phrase = phraseByKey.get(key)
    if (!phrase || heldPhrases.current.has(key) || disabledInstruments.includes(phrase.instrument)) return
    const definition = getInstrument(phrase.instrument)
    eventSequence += 1
    const eventId = `phrase-${eventSequence}`
    const visualEvent: MusicEvent = {
      id: eventId,
      source: 'human',
      instrument: phrase.instrument,
      startTime: 0,
      duration: 30,
      midi: phrase.pattern[0],
      pitch: '预设乐句',
      frequency: 440 * 2 ** ((phrase.pattern[0] - 69) / 12),
      scaleDegree: 'gong',
      velocity: 0.82,
      confidence: 1,
      visualPreset: definition.visualPreset,
    }
    const held: HeldPhrase = { eventId, instrument: phrase.instrument, startedAt: nowSeconds() }
    heldPhrases.current.set(key, held)
    recorder.record(visualEvent)
    onVisualEvent?.(visualEvent)
    setMessage(`${definition.label} · ${phrase.label}（松键结束）`)

    let step = 0
    const playStep = () => {
      if (!heldPhrases.current.has(key)) return
      const midi = phrase.pattern[step % phrase.pattern.length]
      const audioEvent: MusicEvent = {
        ...visualEvent,
        id: `${eventId}-step-${step}`,
        duration: Math.max(0.14, phrase.stepMs / 1000 * 0.92),
        midi,
        frequency: 440 * 2 ** ((midi - 69) / 12),
        scaleDegree: DEGREE_BY_STEP[step % DEGREE_BY_STEP.length],
      }
      void audioEngine.playEvent(audioEvent)
      step += 1
      held.timer = window.setTimeout(playStep, phrase.stepMs)
    }
    playStep()
  }, [audioEngine, disabledInstruments, nowSeconds, onVisualEvent, phraseByKey, recorder.record])

  const stopPhrase = useCallback((key: string) => {
    const held = heldPhrases.current.get(key)
    if (!held) return
    if (held.timer) window.clearTimeout(held.timer)
    const duration = Number(Math.max(0.08, nowSeconds() - held.startedAt).toFixed(3))
    heldPhrases.current.delete(key)
    audioEngine.stopInstrument(held.instrument)
    recorder.updateDuration(held.eventId, duration)
    onVisualEventEnd?.(held.eventId, duration)
    setMessage(`${getInstrument(held.instrument).label} · 乐句完成 ${duration.toFixed(2)}s`)
  }, [audioEngine, nowSeconds, onVisualEventEnd, recorder.updateDuration])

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
        <article className="instrument-keymap instrument-keymap--melody">
          <span>主旋律</span><strong>古筝</strong><kbd>Q W E R T</kbd><small>五声音阶</small>
        </article>
        {PHRASE_GROUPS.map((group) => {
          const definition = getInstrument(group.instrument)
          const disabled = disabledInstruments.includes(group.instrument)
          return (
            <article
              key={group.instrument}
              className="instrument-keymap"
              data-instrument={group.instrument}
              style={{ '--instrument-color': definition.color } as CSSProperties}
            >
              <span>{definition.role}</span><strong>{definition.label}</strong><kbd>{group.keys}</kbd>
              <small>{disabled ? '音色加载失败' : '按住播放预设乐句'}</small>
              <div className="instrument-keymap__touch" aria-label={`${definition.label}预设乐句`}>
                {PHRASE_KEYS.filter((item) => item.instrument === group.instrument).map((phrase) => (
                  <button
                    key={phrase.key}
                    type="button"
                    disabled={disabled}
                    aria-label={`${definition.label} ${phrase.key.toUpperCase()} ${disabled ? '音色加载失败' : phrase.label}`}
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
