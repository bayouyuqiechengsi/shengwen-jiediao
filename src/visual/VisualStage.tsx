import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { MusicEvent, SoundLayerId } from '../domain/music'
import { animateAttackRing, animateInstrumentEvent } from './instrumentAnimations'
import { buildNoteGeometry, durationWindow, projectEvent, type EventProjection } from './noteGeometry'
import { buildPhraseTrace } from './phraseGeometry'

export type StageView = 'front' | 'timeline'

export interface VisualStageProps {
  events: readonly MusicEvent[]
  view?: StageView
  title?: string
}

const PHRASE_RADIUS: Partial<Record<SoundLayerId, number>> = {
  pipa: 82,
  daruan: 92,
  sheng: 44,
  xiao: 72,
  qing: 78,
}

function InstrumentTexture({ event, size }: { event: MusicEvent; size: number }) {
  const reach = Math.max(30, size * 1.4)
  switch (event.instrument) {
    case 'pipa':
      return <>
        {[0, 90, 180, 270].map((rotation) => (
          <polygon key={rotation} className="visual-event__texture-node" points={`0,${-reach} ${size * .34},${-size * .35} ${-size * .34},${-size * .35}`} transform={`rotate(${rotation})`} />
        ))}
      </>
    case 'daruan':
      return <>{[.58, .84, 1.1].map((ratio) => <circle key={ratio} className="visual-event__texture-node" r={reach * ratio} />)}</>
    case 'sheng':
      return <>{[-24, -12, 0, 12, 24].map((x, index) => <rect key={x} className="visual-event__texture-node" x={x - 3} y={-18 - index % 3 * 12} width="6" height={44 + index % 3 * 12} rx="3" />)}</>
    case 'xiao':
      return <>{[-10, 0, 10].map((offset) => <path key={offset} className="visual-event__texture-node" d={`M ${-reach} ${offset} C ${-reach / 2} ${-32 + offset} ${reach / 2} ${36 + offset} ${reach} ${-8 + offset}`} />)}</>
    case 'qing':
      return <>{[.6, .86, 1.12].map((ratio) => <circle key={ratio} className="visual-event__texture-node" r={reach * ratio} strokeDasharray={`${8 + ratio * 5} 7`} />)}</>
    case 'bass':
      return <g className="analysis-texture analysis-texture--bass">
        {[.5, .78, 1.06].map((ratio) => <ellipse key={ratio} className="visual-event__texture-node" rx={reach * ratio} ry={reach * ratio * .34} />)}
      </g>
    case 'percussion':
      return <g className="analysis-texture analysis-texture--percussion">
        {Array.from({ length: 10 }, (_, index) => <line key={index} className="visual-event__texture-node" x1="0" y1={-size * .28} x2="0" y2={-reach} transform={`rotate(${index * 36})`} />)}
      </g>
    case 'sustain':
      return <g className="analysis-texture analysis-texture--sustain">
        {[-18, -6, 6, 18].map((offset) => <path key={offset} className="visual-event__texture-node" d={`M ${offset} ${reach} C ${offset - 16} ${reach * .35} ${offset + 18} ${-reach * .35} ${offset} ${-reach}`} />)}
      </g>
    case 'texture':
      return <g className="analysis-texture analysis-texture--texture">
        {[-2, -1, 0, 1, 2].map((row) => <path key={row} className="visual-event__texture-node" d={`M ${-reach} ${row * 10} Q ${-reach / 2} ${row * 10 - 18} 0 ${row * 10} T ${reach} ${row * 10}`} />)}
      </g>
    default:
      return <>{[.55, .8, 1.05].map((ratio) => <circle key={ratio} className="visual-event__texture-node" r={reach * ratio} />)}</>
  }
}

function smoothPhrasePath(points: ReadonlyArray<{ x: number; y: number }>) {
  if (!points.length) return ''
  if (points.length === 1) return `M ${points[0].x} ${points[0].y}`
  let path = `M ${points[0].x} ${points[0].y}`
  for (let index = 1; index < points.length - 1; index += 1) {
    const point = points[index]
    const next = points[index + 1]
    path += ` Q ${point.x} ${point.y} ${(point.x + next.x) / 2} ${(point.y + next.y) / 2}`
  }
  const last = points.at(-1)!
  return `${path} T ${last.x} ${last.y}`
}

function linearPhrasePath(points: ReadonlyArray<{ x: number; y: number }>) {
  return points.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ')
}

function rollingWavePoints(phase: number, lane: number) {
  const halfWidth = 780
  const segments = 72
  return Array.from({ length: segments + 1 }, (_, index) => {
    const progress = index / segments
    const x = -halfWidth + progress * halfWidth * 2
    const envelope = .62 + .38 * Math.sin(progress * Math.PI)
    const y = lane
      + Math.sin(progress * Math.PI * 5.2 + phase) * 22 * envelope
      + Math.sin(progress * Math.PI * 11 - phase * .64) * 7
    return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) }
  })
}

function rollingWavePath(points: ReadonlyArray<{ x: number; y: number }>) {
  return points.map((point, index) => `${index ? 'L' : 'M'} ${point.x} ${point.y}`).join(' ')
}

function PhrasePointGlyph({
  instrument,
  x,
  y,
  accent,
  index,
  positionClass,
}: {
  instrument: SoundLayerId
  x: number
  y: number
  accent: number
  index: number
  positionClass: string
}) {
  const scale = .72 + Math.min(1.7, accent) * .24
  const transform = `translate(${x} ${y}) rotate(${index * 17}) scale(${scale})`
  const emphasis = accent > 1.1 ? ' is-accent' : ''

  switch (instrument) {
    case 'pipa':
      return (
        <g className={`phrase-trace__point phrase-glyph phrase-glyph--pipa${emphasis} ${positionClass}`} transform={transform}>
          {[0, 120, 240].map((rotation) => <polygon key={rotation} points="0,-9 4,-2 0,5 -4,-2" transform={`rotate(${rotation}) translate(0 -3)`} />)}
          {accent > 1.1 && <circle className="phrase-glyph__echo" r="13" />}
        </g>
      )
    case 'daruan':
      return (
        <g className={`phrase-trace__point phrase-glyph phrase-glyph--daruan${emphasis} ${positionClass}`} transform={transform}>
          <ellipse rx="10" ry="4.5" /><ellipse rx="16" ry="7.5" /><circle r="2.6" />
        </g>
      )
    case 'sheng':
      return (
        <g className={`phrase-trace__point phrase-glyph phrase-glyph--sheng${emphasis} ${positionClass}`} transform={`translate(${x} ${y}) scale(${scale})`}>
          {[-6, 0, 6].map((offset, pipeIndex) => <rect key={offset} x={offset - 1.7} y={-8 - pipeIndex * 3} width="3.4" height={16 + pipeIndex * 5} rx="1.7" />)}
        </g>
      )
    case 'xiao':
      return (
        <g className={`phrase-trace__point phrase-glyph phrase-glyph--xiao${emphasis} ${positionClass}`} transform={`translate(${x} ${y}) rotate(${index % 2 ? -14 : 14}) scale(${scale})`}>
          <path d="M -13 4 C -7 -11 7 -11 13 4" /><path d="M -9 8 C -4 -2 4 -2 9 8" />
        </g>
      )
    case 'qing':
      return (
        <g className={`phrase-trace__point phrase-glyph phrase-glyph--qing${emphasis} ${positionClass}`} transform={transform}>
          <circle r="8" /><circle r="15" />
          {[0, 90, 180, 270].map((rotation) => <line key={rotation} x1="0" y1="-18" x2="0" y2="-24" transform={`rotate(${rotation})`} />)}
        </g>
      )
    default:
      return <circle className={`phrase-trace__point${emphasis} ${positionClass}`} cx={x} cy={y} r={2.4 + accent * 1.8} />
  }
}

function PhraseCursor({ instrument, x, y }: { instrument: SoundLayerId; x: number; y: number }) {
  switch (instrument) {
    case 'pipa':
      return <polygon className="phrase-trace__cursor phrase-trace__cursor--pipa" points="0,-8 6,0 0,8 -6,0" transform={`translate(${x} ${y})`} />
    case 'daruan':
      return <ellipse className="phrase-trace__cursor phrase-trace__cursor--daruan" cx={x} cy={y} rx="11" ry="5" />
    case 'sheng':
      return <g className="phrase-trace__cursor phrase-trace__cursor--sheng" transform={`translate(${x} ${y})`}><rect x="-7" y="-9" width="4" height="18" rx="2" /><rect x="1" y="-13" width="4" height="26" rx="2" /></g>
    case 'xiao':
      return <path className="phrase-trace__cursor phrase-trace__cursor--xiao" d={`M ${x - 13} ${y + 3} Q ${x} ${y - 13} ${x + 13} ${y + 3}`} />
    case 'qing':
      return <circle className="phrase-trace__cursor phrase-trace__cursor--qing" cx={x} cy={y} r="11" />
    default:
      return <circle className="phrase-trace__cursor" cx={x} cy={y} r="5.6" />
  }
}

function PhraseTrace({ event, elapsed, size }: { event: MusicEvent; elapsed: number; size: number }) {
  if (!event.phrase) return null
  const radius = PHRASE_RADIUS[event.instrument] ?? 44 + size * .38
  const trace = buildPhraseTrace(event.phrase, Math.min(elapsed, event.duration), radius)
  const visiblePoints = trace.points.slice(-8)
  const pentagon = trace.vertices.map((point) => `${point.x},${point.y}`).join(' ')
  const path = event.instrument === 'xiao' ? smoothPhrasePath(visiblePoints) : linearPhrasePath(visiblePoints)
  const variant = event.phrase.key.charCodeAt(0) % 3
  const rotation = event.instrument === 'xiao' ? 0 : (variant - 1) * 7
  const phraseStyle = { '--phrase-rotation': `${rotation}deg` } as CSSProperties
  const xiaoWaves = event.instrument === 'xiao'
    ? [
        rollingWavePoints(elapsed * 2.25 + variant * .8, -16),
        rollingWavePoints(elapsed * 1.7 + variant * 1.2, 0),
        rollingWavePoints(elapsed * 1.28 + variant * .55, 17),
      ]
    : []
  return (
    <g className={`phrase-trace phrase-trace--${event.instrument} phrase-trace--variant-${variant}`} style={phraseStyle}>
      {event.instrument === 'xiao' && (
        <g className="phrase-wave-field" aria-hidden="true">
          {xiaoWaves.map((wave, waveIndex) => (
            <g className="phrase-wave-field__lane" key={waveIndex}>
              <path d={rollingWavePath(wave)} />
              <g className="phrase-wave-particles">
                {wave.filter((_, index) => index % 4 === waveIndex).map((point, pointIndex) => (
                  <circle
                    key={pointIndex}
                    cx={point.x}
                    cy={point.y}
                    r={waveIndex === 1 ? 1.8 : 1.2}
                  />
                ))}
              </g>
            </g>
          ))}
        </g>
      )}
      <polygon className="phrase-trace__field" points={pentagon} />
      {event.instrument === 'daruan' && <path className="phrase-trace__route phrase-trace__route--underlay" d={path} />}
      {event.instrument === 'sheng' && <path className="phrase-trace__route phrase-trace__route--parallel" d={path} transform="translate(0 -5)" />}
      {event.instrument === 'xiao' && <path className="phrase-trace__route phrase-trace__route--breath" d={path} transform="translate(0 6)" />}
      <path className="phrase-trace__route" d={path} />
      {visiblePoints.map((point, index) => (
        <PhrasePointGlyph
          key={`${point.time}-${index}`}
          instrument={event.instrument}
          x={point.x}
          y={point.y}
          accent={point.accent}
          index={index}
          positionClass={`${index === 0 ? 'is-start' : ''}${index === visiblePoints.length - 1 ? ' is-end' : ''}`}
        />
      ))}
      <PhraseCursor instrument={event.instrument} x={trace.current.x} y={trace.current.y} />
    </g>
  )
}

function DurationEndpoint({ event, projection, className }: { event: MusicEvent; projection: EventProjection; className: string }) {
  const geometry = buildNoteGeometry(event)
  const isMelody = event.instrument === 'guzheng' || event.instrument === 'melody'
  return (
    <g
      className={`visual-event__duration-endpoint ${className}`}
      transform={`translate(${projection.x} ${projection.y}) scale(${projection.scale * .62})`}
      style={{ color: geometry.color, opacity: projection.opacity }}
    >
      {isMelody
        ? <polygon points={geometry.points} />
        : <circle r={Math.max(12, geometry.size * .52)} />}
    </g>
  )
}

function EventTrace({ event, age, view }: { event: MusicEvent; age: number; view: StageView }) {
  const geometry = buildNoteGeometry(event)
  const nodeRef = useRef<SVGGElement>(null)
  const attackRef = useRef<SVGCircleElement>(null)
  const [showAttack, setShowAttack] = useState(true)
  const durationAges = durationWindow(age, Math.min(7, event.duration))
  const projection = projectEvent(event, { age: durationAges.onsetAge, view })
  const trailEnd = projectEvent(event, { age: durationAges.endAge, view })
  const isMelody = event.instrument === 'guzheng' || event.instrument === 'melody'
  const isLong = event.duration >= 0.8 && !event.phrase

  useEffect(() => {
    if (nodeRef.current) animateInstrumentEvent(nodeRef.current, event)
    if (attackRef.current) animateAttackRing(attackRef.current, event)
    const timeout = window.setTimeout(() => setShowAttack(false), 780)
    return () => window.clearTimeout(timeout)
  }, [event])

  return (
    <Fragment>
      {isLong && (
        <g style={{ color: geometry.color }}>
          <path
            className="visual-event__duration-path"
            d={`M ${projection.x} ${projection.y} Q ${(projection.x + trailEnd.x) / 2 + (view === 'front' ? 34 : 0)} ${(projection.y + trailEnd.y) / 2} ${trailEnd.x} ${trailEnd.y}`}
            style={{ opacity: Math.max(.16, projection.opacity * .45) }}
          />
          <DurationEndpoint event={event} projection={projection} className="is-start" />
          <DurationEndpoint event={event} projection={trailEnd} className="is-end" />
        </g>
      )}
      <g
        data-instrument={event.instrument}
        data-preset={event.visualPreset}
        transform={`translate(${projection.x} ${projection.y}) scale(${projection.scale})`}
        opacity={projection.opacity}
      >
        <g ref={nodeRef} className="visual-event" style={{ color: geometry.color, opacity: geometry.opacity }}>
          {event.phrase ? (
            <PhraseTrace event={event} elapsed={age} size={geometry.size} />
          ) : isMelody ? (
            <>
              <path className="visual-event__motif" d={`M ${-geometry.size * 1.4} -12 Q 0 -28 ${geometry.size * 1.4} -12 M ${-geometry.size * 1.4} -4 Q 0 -20 ${geometry.size * 1.4} -4`} />
              <polygon className="visual-event__glyph" points={geometry.points} />
            </>
          ) : (
            <InstrumentTexture event={event} size={geometry.size} />
          )}
          {!event.phrase && <circle className="visual-event__core" r="2.7" />}
          {showAttack && !event.phrase && <circle ref={attackRef} className="visual-event__attack" r={geometry.size * .72} />}
        </g>
      </g>
    </Fragment>
  )
}

export function VisualStage({ events, view = 'front', title = '实时声纹空间' }: VisualStageProps) {
  const [clock, setClock] = useState(() => performance.now() / 1000)
  const orderedEvents = useMemo(() => [...events].sort((left, right) => left.startTime - right.startTime), [events])
  const hasRealtimeEvents = orderedEvents.some((event) => event.visualTimestamp !== undefined)
  const latestScoreTime = orderedEvents.reduce((latest, event) => Math.max(latest, event.startTime), 0)
  const eventAge = (event: MusicEvent) => event.visualTimestamp !== undefined
    ? Math.max(0, clock - event.visualTimestamp)
    : Math.max(0, latestScoreTime - event.startTime)
  const liveEvents = orderedEvents.filter((event) => eventAge(event) - event.duration <= 18)
  const aggregateCount = orderedEvents.length - liveEvents.length

  useEffect(() => {
    if (!hasRealtimeEvents) return
    const timer = window.setInterval(() => setClock(performance.now() / 1000), 50)
    return () => window.clearInterval(timer)
  }, [hasRealtimeEvents])

  return (
    <section className="visual-stage" data-view={view} aria-label={title}>
      <div className="visual-stage__grid" aria-hidden="true" />
      <svg className="visual-stage__svg" viewBox="0 0 1200 640" role="img" aria-label={`${title}，当前显示 ${liveEvents.length} 个事件`}>
        <defs>
          <filter id="note-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id="stage-fade" x1="0" x2="1"><stop offset="0" stopColor="#080b12" stopOpacity=".88" /><stop offset=".15" stopColor="#080b12" stopOpacity="0" /><stop offset=".85" stopColor="#080b12" stopOpacity="0" /><stop offset="1" stopColor="#080b12" stopOpacity=".88" /></linearGradient>
        </defs>
        <g className="visual-stage__camera">
          {liveEvents.map((event) => {
            const age = eventAge(event)
            return <EventTrace key={event.id} event={event} age={age} view={view} />
          })}
        </g>
        <rect className="visual-stage__edge-fade" width="1200" height="640" fill="url(#stage-fade)" />
      </svg>
      <div className="visual-stage__axis" aria-hidden="true">
        {view === 'front'
          ? <><span>现在 / NEAR</span><span>声音向深处远去</span><span>18s / FAR</span></>
          : <><span>18s</span><span>12s</span><span>8s</span><span>4s</span><span>NOW</span></>}
      </div>
      {aggregateCount > 0 && <p className="visual-stage__archive">更早的 {aggregateCount} 个事件保留在数据记录中</p>}
    </section>
  )
}
