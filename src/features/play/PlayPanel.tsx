import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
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

export interface PlayPanelProps {
  audioEngine: AudioEngine
  onVisualEvent?: (event: MusicEvent) => void
  onReplay?: (score: Score) => void
  disabledInstruments?: readonly InstrumentId[]
  now?: () => number
}

let eventSequence = 0

export function PlayPanel({
  audioEngine,
  onVisualEvent,
  onReplay,
  disabledInstruments = [],
  now,
}: PlayPanelProps) {
  const [instrument, setInstrument] = useState<InstrumentId>('guzheng')
  const [message, setMessage] = useState('键盘 Q–T 演奏五声音阶')
  const recorder = usePerformanceRecorder(now)
  const liveKeys = useRef(new Set<string>())

  const triggerNote = useCallback((key: string) => {
    const note = NOTES.find((item) => item.key === key)
    if (!note || disabledInstruments.includes(instrument)) return
    const definition = getInstrument(instrument)
    eventSequence += 1
    const event: MusicEvent = {
      id: `live-${eventSequence}`,
      source: 'human',
      instrument,
      startTime: 0,
      duration: 0.46,
      midi: note.midi,
      pitch: note.pitch,
      frequency: note.frequency,
      scaleDegree: note.degree,
      velocity: 0.78,
      confidence: 1,
      visualPreset: definition.visualPreset,
    }
    void audioEngine.playEvent(event).then((played) => {
      if (!played) setMessage(`${definition.label}音色暂不可用`)
    }).catch(() => setMessage('请先点击“进入体验”开启声音'))
    recorder.record(event)
    onVisualEvent?.(event)
    setMessage(`${definition.label} · ${note.label}`)
  }, [audioEngine, disabledInstruments, instrument, onVisualEvent, recorder])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      const key = event.key.toLowerCase()
      if (event.repeat || liveKeys.current.has(key)) return
      if (/^[1-6]$/.test(key)) {
        const next = INSTRUMENTS[Number(key) - 1]
        if (next && !disabledInstruments.includes(next.id)) setInstrument(next.id)
        return
      }
      if (NOTES.some((note) => note.key === key)) {
        liveKeys.current.add(key)
        triggerNote(key)
      }
    }
    function handleKeyUp(event: KeyboardEvent) {
      liveKeys.current.delete(event.key.toLowerCase())
    }
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
    }
  }, [disabledInstruments, triggerNote])

  return (
    <section className="play-panel" aria-label="自由演奏">
      <div className="instrument-bank" role="group" aria-label="乐器音色">
        {INSTRUMENTS.map((item, index) => {
          const disabled = disabledInstruments.includes(item.id)
          return (
            <button
              key={item.id}
              type="button"
              className="instrument-bank__item"
              aria-pressed={instrument === item.id}
              aria-label={disabled ? `${item.label}，音色加载失败` : `${item.label}，数字键 ${index + 1}`}
              disabled={disabled}
              onClick={() => setInstrument(item.id)}
              style={{ '--instrument-color': item.color } as CSSProperties}
            >
              <span>{index + 1}</span>
              <strong>{item.label}</strong>
              <small>{disabled ? '加载失败' : item.role}</small>
            </button>
          )
        })}
      </div>

      <div className="performance-status" aria-live="polite">{message}</div>

      <div className="note-tray" role="group" aria-label="五声音阶触摸键">
        {NOTES.map((note) => (
          <button
            key={note.key}
            type="button"
            className="note-pad"
            aria-label={`${note.label} ${note.key.toUpperCase()}`}
            data-sides={polygonSides(note.degree)}
            onClick={() => triggerNote(note.key)}
          >
            <span className="note-pad__shape" aria-hidden="true">{polygonSides(note.degree)}</span>
            <strong>{note.label}</strong>
            <kbd>{note.key.toUpperCase()}</kbd>
          </button>
        ))}
      </div>

      <div className="record-controls" aria-label="录制控制">
        {!recorder.isRecording ? (
          <button type="button" onClick={recorder.start}>开始录制</button>
        ) : (
          <button type="button" onClick={recorder.stop}>停止录制</button>
        )}
        <button
          type="button"
          disabled={recorder.events.length === 0 || recorder.isRecording}
          onClick={() => onReplay?.(recorder.toScore())}
        >
          回放录制
        </button>
        <button type="button" disabled={recorder.events.length === 0} onClick={recorder.clear}>清空</button>
        <span>{recorder.events.length} 个事件</span>
      </div>
    </section>
  )
}
