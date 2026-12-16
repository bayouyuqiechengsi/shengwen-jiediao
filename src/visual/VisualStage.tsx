import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import type { MusicEvent } from '../domain/music'
import { animateAttackRing, animateInstrumentEvent } from './instrumentAnimations'
import { buildNoteGeometry, durationWindow, projectEvent, type EventProjection } from './noteGeometry'
import { TimeSliceManager } from './timeSlices'

export type StageView = 'front' | 'timeline'

export interface VisualStageProps {
  events: readonly MusicEvent[]
  view?: StageView
  title?: string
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
    default:
      return <>{[.55, .8, 1.05].map((ratio) => <circle key={ratio} className="visual-event__texture-node" r={reach * ratio} />)}</>
  }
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
  const isLong = event.duration >= 0.8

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
          {isMelody ? (
            <>
              <path className="visual-event__motif" d={`M ${-geometry.size * 1.4} -12 Q 0 -28 ${geometry.size * 1.4} -12 M ${-geometry.size * 1.4} -4 Q 0 -20 ${geometry.size * 1.4} -4`} />
              <polygon className="visual-event__glyph" points={geometry.points} />
            </>
          ) : (
            <InstrumentTexture event={event} size={geometry.size} />
          )}
          <circle className="visual-event__core" r="2.7" />
          {showAttack && <circle ref={attackRef} className="visual-event__attack" r={geometry.size * .72} />}
        </g>
      </g>
    </Fragment>
  )
}

export function VisualStage({ events, view = 'front', title = '实时声纹空间' }: VisualStageProps) {
  const [clock, setClock] = useState(() => performance.now() / 1000)
  const { liveEvents, aggregateCount } = useMemo(() => {
    const manager = new TimeSliceManager()
    manager.rebuild(events)
    return {
      liveEvents: manager.liveEvents().slice(-32),
      aggregateCount: manager.snapshot().aggregate.eventCount,
    }
  }, [events])
  const hasRealtimeEvents = liveEvents.some((event) => event.visualTimestamp !== undefined)
  const latestScoreTime = liveEvents.reduce((latest, event) => Math.max(latest, event.startTime), 0)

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
            const age = event.visualTimestamp !== undefined
              ? Math.max(0, clock - event.visualTimestamp)
              : Math.max(0, latestScoreTime - event.startTime)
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
