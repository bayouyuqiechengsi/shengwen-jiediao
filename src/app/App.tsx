import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { createAudioEngine } from '../audio/audioEngine'
import { createEventScheduler, type EventScheduler } from '../audio/eventScheduler'
import { createTransportController } from '../audio/transportController'
import type { AnalysisResult } from '../audio/uploadAnalyzer'
import { INSTRUMENTS } from '../domain/instruments'
import { sortEvents, type InstrumentId, type MusicEvent, type Score } from '../domain/music'
import { AiPlaceholder } from '../features/ai/AiPlaceholder'
import { AnalyzePanel } from '../features/analyze/AnalyzePanel'
import { ExportDialog } from '../features/export/ExportDialog'
import type { ExportInput } from '../features/export/renderExport'
import { EventDataTable } from '../features/data/EventDataTable'
import { PlayPanel } from '../features/play/PlayPanel'
import { VisualStage, type StageView } from '../visual/VisualStage'
import { appReducer, initialAppState } from './appReducer'

const DEGREE_SEQUENCE = ['gong', 'shang', 'jue', 'zhi', 'yu'] as const
const MIDI_SEQUENCE = [66, 68, 70, 73, 75]

const PREVIEW_EVENTS: MusicEvent[] = Array.from({ length: 28 }, (_, index) => {
  const instrument = INSTRUMENTS[index % INSTRUMENTS.length]
  const degreeIndex = index % DEGREE_SEQUENCE.length
  const midi = MIDI_SEQUENCE[degreeIndex] + (Math.floor(index / 5) % 3 - 1) * 12
  return {
    id: `preview-${index}`,
    source: 'human',
    instrument: instrument.id,
    startTime: index * 0.72,
    duration: 0.35 + (index % 4) * 0.16,
    midi,
    pitch: 'preview',
    frequency: 440 * 2 ** ((midi - 69) / 12),
    scaleDegree: DEGREE_SEQUENCE[degreeIndex],
    velocity: 0.42 + (index % 5) * 0.12,
    confidence: 0.88,
    visualPreset: instrument.visualPreset,
  }
})

export function App() {
  const [state, dispatch] = useReducer(appReducer, initialAppState)
  const audioEngine = useMemo(() => createAudioEngine(), [])
  const schedulerRef = useRef<EventScheduler>(undefined)
  const analyzeOffsetRef = useRef(0)
  const analyzeProjectRef = useRef('')
  const [entering, setEntering] = useState(false)
  const [entryError, setEntryError] = useState('')
  const [audioStatus, setAudioStatus] = useState('等待用户开启声音')
  const [disabledInstruments, setDisabledInstruments] = useState<InstrumentId[]>([])
  const [events, setEvents] = useState<MusicEvent[]>([])
  const [view, setView] = useState<StageView>('front')
  const [exportInput, setExportInput] = useState<ExportInput>()
  const [currentTitle, setCurrentTitle] = useState('即时声纹练习')
  const [currentActivity, setCurrentActivity] = useState<AnalysisResult['activity']>([])
  const [transportPlaying, setTransportPlaying] = useState(false)
  const [dataOpen, setDataOpen] = useState(false)
  const [eventLog, setEventLog] = useState<MusicEvent[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('shengwen:event-log') ?? '[]') as MusicEvent[]
    } catch {
      return []
    }
  })
  const transport = useMemo(() => createTransportController({
    scheduler: () => schedulerRef.current,
    audio: audioEngine,
    onChange: setTransportPlaying,
  }), [audioEngine])

  useEffect(() => () => {
    schedulerRef.current?.dispose()
    audioEngine.dispose()
  }, [audioEngine])

  useEffect(() => {
    localStorage.setItem('shengwen:event-log', JSON.stringify(eventLog))
  }, [eventLog])

  useEffect(() => {
    if (!state.entered) return
    function handleSpace(event: KeyboardEvent) {
      if (event.code !== 'Space') return
      if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLButtonElement) return
      event.preventDefault()
      void transport.toggle()
    }
    window.addEventListener('keydown', handleSpace)
    return () => window.removeEventListener('keydown', handleSpace)
  }, [state.entered, transport])

  async function enterExperience() {
    setEntering(true)
    setEntryError('')
    try {
      await audioEngine.unlock()
      const loaded = await audioEngine.loadSamples()
      setDisabledInstruments(loaded.failed)
      setAudioStatus(loaded.failed.length ? `${loaded.failed.length} 个音色未能加载` : '声音已开启')
      dispatch({ type: 'enter' })
    } catch (error) {
      setEntryError(error instanceof Error ? error.message : '浏览器未能开启声音，请重试')
    } finally {
      setEntering(false)
    }
  }

  function pushVisualEvent(event: MusicEvent) {
    const visualEvent = { ...event, startTime: performance.now() / 1000, visualTimestamp: performance.now() / 1000 }
    setEvents((current) => [...current, visualEvent])
    setEventLog((current) => [...current, visualEvent])
  }

  function finishVisualEvent(id: string, duration: number) {
    const update = (event: MusicEvent) => event.id === id ? { ...event, duration } : event
    setEvents((current) => current.map(update))
    setEventLog((current) => current.map(update))
  }

  async function playScore(score: Score, audioUrl?: string, offset = 0) {
    schedulerRef.current?.dispose()
    if (!audioEngine.isUnlocked()) return
    const now = performance.now() / 1000
    setEvents(sortEvents(score).filter((event) => event.startTime <= offset).map((event) => ({
      ...event,
      visualTimestamp: now - Math.max(0, offset - event.startTime),
    })))
    const scheduler = createEventScheduler(audioEngine.clock, sortEvents(score))
    scheduler.subscribe(({ event }) => {
      const visualEvent = { ...event, visualTimestamp: performance.now() / 1000 }
      setEvents((current) => [...current, visualEvent])
      if (!audioUrl) setEventLog((current) => [...current, visualEvent])
      if (!audioUrl) void audioEngine.playEvent(event)
    })
    schedulerRef.current = scheduler
    scheduler.play(offset)
    transport.markPlaying()
    if (audioUrl) await audioEngine.playBuffer(audioUrl, offset)
  }

  function replayPerformance(score: Score) {
    setCurrentTitle(score.title)
    setEventLog(sortEvents(score))
    void playScore(score)
  }

  function playAnalysis(result: AnalysisResult) {
    const offset = analyzeProjectRef.current === result.id ? analyzeOffsetRef.current : 0
    analyzeProjectRef.current = result.id
    setCurrentTitle(result.title)
    setCurrentActivity(result.activity)
    setEventLog(sortEvents(result.score))
    void playScore(result.score, result.audioUrl, offset)
  }

  function seekAnalysis(seconds: number, result: AnalysisResult) {
    analyzeProjectRef.current = result.id
    analyzeOffsetRef.current = seconds
    schedulerRef.current?.stop()
    transport.markStopped()
    audioEngine.pause()
    audioEngine.seek(seconds)
    const now = performance.now() / 1000
    setEvents(sortEvents(result.score).filter((event) => event.startTime <= seconds).map((event) => ({
      ...event,
      visualTimestamp: now - Math.max(0, seconds - event.startTime),
    })))
  }

  function openExport() {
    const stage = document.querySelector<SVGSVGElement>('.visual-stage__svg')
    if (!stage) return
    setExportInput({
      stageSvg: stage,
      title: currentTitle,
      mode: state.mode,
      duration: schedulerRef.current?.currentTime() ?? 0,
      bpm: 84,
      instruments: INSTRUMENTS.filter((item) => !disabledInstruments.includes(item.id)).map((item) => item.label),
      activity: currentActivity,
    })
  }

  if (!state.entered) {
    return (
      <main className="entry-screen">
        <div className="entry-screen__visual" aria-hidden="true">
          {DEGREE_SEQUENCE.map((degree, index) => <span key={degree} data-sides={index + 3} />)}
        </div>
        <div className="entry-screen__content">
          <p>声音成为形状，时间成为空间</p>
          <h1>声纹解调</h1>
          <p>以五声音阶和中国器乐音色为起点的实时视听演奏与音乐解析工具。</p>
          <button type="button" disabled={entering} onClick={() => void enterExperience()}>
            {entering ? '正在开启声音…' : '进入体验'}
          </button>
          <small>点击后开启浏览器音频；不会自动播放。</small>
          {entryError && <p role="alert">{entryError}</p>}
        </div>
      </main>
    )
  }

  const stageEvents = events.length ? events : PREVIEW_EVENTS

  return (
    <main className="app-shell">
      <header className="app-header">
        <button className="wordmark" type="button" onClick={() => dispatch({ type: 'select-mode', mode: 'play' })}>声纹解调</button>
        <nav aria-label="模式选择">
          {(['play', 'analyze', 'ai'] as const).map((mode) => (
            <button key={mode} type="button" aria-pressed={state.mode === mode} onClick={() => {
              schedulerRef.current?.stop()
              transport.markStopped()
              audioEngine.pause()
              dispatch({ type: 'select-mode', mode })
            }}>
              {mode === 'play' ? 'PLAY' : mode === 'analyze' ? 'ANALYZE' : 'AI COMPOSE'}
            </button>
          ))}
        </nav>
        <div className="app-header__tools">
          <span className="audio-status">● {audioStatus}</span>
          <button type="button" onClick={openExport}>导出</button>
        </div>
      </header>

      <section className="stage-wrap" aria-label="声纹可视化工作区">
        <VisualStage events={stageEvents} view={view} title={events.length ? currentTitle : '交互预览'} />
        {!events.length && <span className="stage-wrap__preview-label">交互预览 · 按 Q–T 开始演奏</span>}
      </section>

      <aside className="right-rail" aria-label="视图与项目控制">
        <div className="view-switcher" role="group" aria-label="舞台视图">
          <button type="button" aria-pressed={view === 'front'} onClick={() => setView('front')}>FRONT</button>
          <button type="button" aria-pressed={view === 'timeline'} onClick={() => setView('timeline')}>TIMELINE</button>
        </div>
        <div className="right-rail__meta"><small>当前作品</small><strong>{currentTitle}</strong><span>{state.mode === 'play' ? '自由演奏' : state.mode === 'analyze' ? '音乐解析' : '未来功能预览'}</span></div>
        <div className="right-rail__actions">
          <button type="button" disabled={!schedulerRef.current} onClick={() => void transport.toggle()}>{transportPlaying ? '暂停 · Space' : '继续 · Space'}</button>
          <button type="button" aria-expanded={dataOpen} onClick={() => setDataOpen((open) => !open)}>事件数据 · {eventLog.length}</button>
        </div>
        <div className="geometry-legend" aria-label="五声音级形状">
          {['宫 · 3', '商 · 4', '角 · 5', '徵 · 6', '羽 · 7'].map((item) => <span key={item}>{item}</span>)}
        </div>
      </aside>

      {state.mode === 'play' && <PlayPanel audioEngine={audioEngine} onVisualEvent={pushVisualEvent} onVisualEventEnd={finishVisualEvent} onReplay={replayPerformance} disabledInstruments={disabledInstruments} />}
      {state.mode === 'analyze' && <AnalyzePanel onPlay={playAnalysis} onSeek={seekAnalysis} />}
      {state.mode === 'ai' && <AiPlaceholder />}
      {exportInput && <ExportDialog input={exportInput} onClose={() => setExportInput(undefined)} />}
      {dataOpen && <aside className="event-log-panel"><button type="button" aria-label="关闭事件数据" onClick={() => setDataOpen(false)}>×</button><EventDataTable events={eventLog} /></aside>}
    </main>
  )
}
