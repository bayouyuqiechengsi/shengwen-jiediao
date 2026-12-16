import type { ActivityDatum } from '../../audio/uploadAnalyzer'
import type { SoundLayerId } from '../../domain/music'

export interface InstrumentDonutProps {
  data: readonly ActivityDatum[]
  selected?: SoundLayerId
  onSelect?: (id: SoundLayerId) => void
}

export function InstrumentDonut({ data, selected, onSelect }: InstrumentDonutProps) {
  const total = data.reduce((sum, item) => sum + Math.max(0, item.activity), 0)
  if (total <= 0) return <p className="donut-empty">暂无可显示的活动数据</p>

  let offset = 0
  const segments = data.map((item) => {
    const share = Math.max(0, item.activity) / total
    const segment = { ...item, share, offset }
    offset += share
    return segment
  })

  return (
    <section className="instrument-donut" aria-label="声音活动占比">
      <svg viewBox="0 0 120 120" role="img" aria-label="各声音通道活动占比环形图">
        <circle className="instrument-donut__track" cx="60" cy="60" r="42" pathLength="1" />
        {segments.map((item) => (
          <g key={item.id}>
            <circle
              className="instrument-donut__segment"
              cx="60" cy="60" r="42" pathLength="1"
              stroke={item.color}
              strokeDasharray={`${item.share} ${1 - item.share}`}
              strokeDashoffset={-item.offset}
              opacity={0.4 + item.confidence * 0.6}
            />
            <circle
              className="instrument-donut__confidence"
              cx="60" cy="60" r="50" pathLength="1"
              stroke={item.color}
              strokeDasharray={`${item.share * item.confidence} ${1 - item.share * item.confidence}`}
              strokeDashoffset={-item.offset}
            />
          </g>
        ))}
      </svg>
      <div className="instrument-donut__legend">
        {segments.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={selected === item.id}
            aria-label={`${item.label}，活动占比 ${Math.round(item.share * 100)}%，置信度 ${Math.round(item.confidence * 100)}%`}
            data-share={String(Number(item.share.toFixed(4)))}
            data-confidence={String(item.confidence)}
            onClick={() => onSelect?.(item.id)}
          >
            <span aria-hidden="true" style={{ background: item.color }} />
            {item.label}
            <small>{Math.round(item.share * 100)}%</small>
          </button>
        ))}
      </div>
    </section>
  )
}
