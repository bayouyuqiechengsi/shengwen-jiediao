import { useEffect, useMemo, useRef, useState } from 'react'
import type { MusicEvent } from '../domain/music'
import { animateAttackRing, animateInstrumentEvent } from './instrumentAnimations'
import { buildNoteGeometry } from './noteGeometry'
import { TimeSliceManager } from './timeSlices'

export type StageView = 'front' | 'timeline'

export interface VisualStageProps {
  events: readonly MusicEvent[]
  view?: StageView
  title?: string
}

function InstrumentMotif({ event, size }: { event: MusicEvent; size: number }) {
  const reach = Math.max(28, size * 1.35)
  switch (event.instrument) {
    case 'guzheng':
      return <path className="visual-event__motif" d={`M ${-reach} -12 Q 0 -28 ${reach} -12 M ${-reach} -4 Q 0 -20 ${reach} -4 M ${-reach} 4 Q 0 -12 ${reach} 4`} />
    case 'pipa':
      return <path className="visual-event__motif" d={`M -${reach} 0 L -${size} 0 M ${size} 0 L ${reach} 0 M 0 -${reach} L 0 -${size} M 0 ${size} L 0 ${reach}`} />
    case 'daruan':
      return <circle className="visual-event__motif" r={reach} />
    case 'sheng':
      return <path className="visual-event__motif" d={`M -24 18 V -18 M -12 18 V -32 M 0 18 V -42 M 12 18 V -28 M 24 18 V -14`} />
    case 'xiao':
      return <path className="visual-event__motif" d={`M ${-reach} 12 C ${-reach / 2} -28 ${reach / 2} 38 ${reach} -8`} />
    case 'qing':
      return <><circle className="visual-event__motif" r={reach * .78} /><circle className="visual-event__motif" r={reach} /></>
    default:
      return <circle className="visual-event__motif" r={reach * .8} />
  }
}

function EventTrace({ event }: { event: MusicEvent }) {
  const geometry = buildNoteGeometry(event)
  const nodeRef = useRef<SVGGElement>(null)
  const attackRef = useRef<SVGCircleElement>(null)
  const [showAttack, setShowAttack] = useState(true)
  const x = 90 + ((event.startTime % 24) / 24) * 1020

  useEffect(() => {
    if (nodeRef.current) animateInstrumentEvent(nodeRef.current, event)
    if (attackRef.current) animateAttackRing(attackRef.current, event)
    const timeout = window.setTimeout(() => setShowAttack(false), 780)
    return () => window.clearTimeout(timeout)
  }, [event])

  return (
    <g
      data-instrument={event.instrument}
      data-preset={event.visualPreset}
      transform={`translate(${x} ${geometry.y})`}
    >
      <g
        ref={nodeRef}
        className="visual-event"
        style={{ color: geometry.color, opacity: geometry.opacity }}
      >
        <line className="visual-event__stem" x1="0" y1="0" x2="0" y2={Math.min(110, 28 + event.duration * 60)} />
        <InstrumentMotif event={event} size={geometry.size} />
        <polygon className="visual-event__glyph" points={geometry.points} />
        <circle className="visual-event__core" r="2.7" />
        {showAttack && (
          <circle
            ref={attackRef}
            className="visual-event__attack"
            r={geometry.size * 0.72}
          />
        )}
      </g>
    </g>
  )
}

export function VisualStage({ events, view = 'front', title = '实时声纹空间' }: VisualStageProps) {
  const { liveEvents, aggregateCount } = useMemo(() => {
    const manager = new TimeSliceManager()
    manager.rebuild(events)
    return {
      liveEvents: manager.liveEvents().slice(-40),
      aggregateCount: manager.snapshot().aggregate.eventCount,
    }
  }, [events])

  return (
    <section className="visual-stage" data-view={view} aria-label={title}>
      <div className="visual-stage__grid" aria-hidden="true" />
      <svg
        className="visual-stage__svg"
        viewBox="0 0 1200 640"
        role="img"
        aria-label={`${title}，当前显示 ${liveEvents.length} 个事件`}
      >
        <defs>
          <filter id="note-glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="3.5" result="blur" />
            <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
          <linearGradient id="stage-fade" x1="0" x2="1">
            <stop offset="0" stopColor="#080b12" stopOpacity="0.9" />
            <stop offset="0.18" stopColor="#080b12" stopOpacity="0" />
            <stop offset="0.82" stopColor="#080b12" stopOpacity="0" />
            <stop offset="1" stopColor="#080b12" stopOpacity="0.9" />
          </linearGradient>
        </defs>
        <g className="visual-stage__camera">
          {liveEvents.map((event) => <EventTrace key={event.id} event={event} />)}
        </g>
        <rect className="visual-stage__edge-fade" width="1200" height="640" fill="url(#stage-fade)" />
      </svg>
      <div className="visual-stage__axis" aria-hidden="true">
        <span>0s</span><span>4s</span><span>8s</span><span>12s</span><span>16s</span><span>20s</span>
      </div>
      {aggregateCount > 0 && (
        <p className="visual-stage__archive">更早的 {aggregateCount} 个事件已折叠为声纹层</p>
      )}
    </section>
  )
}
