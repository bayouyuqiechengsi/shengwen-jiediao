import type { MusicEvent, SoundLayerId } from '../../domain/music'

const LABELS: Record<SoundLayerId, string> = {
  guzheng: '古筝', pipa: '琵琶', daruan: '大阮', sheng: '笙', xiao: '洞箫', qing: '磬',
  melody: '旋律', bass: '低频', percussion: '打击', sustain: '持续音', texture: '纹理',
}

export function serializeEventLog(events: readonly MusicEvent[]) {
  return JSON.stringify(events, null, 2)
}

function downloadLog(events: readonly MusicEvent[]) {
  const blob = new Blob([serializeEventLog(events)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `声纹解调-事件数据-${Date.now()}.json`
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

export function EventDataTable({ events }: { events: readonly MusicEvent[] }) {
  const visible = events.slice(-100).reverse()
  return (
    <section className="event-data-table" aria-label="完整音乐事件数据">
      <header>
        <div><small>EVENT LOG</small><strong>{events.length} 条完整事件</strong></div>
        <button type="button" disabled={!events.length} onClick={() => downloadLog(events)}>导出 JSON</button>
      </header>
      <div className="event-data-table__scroll">
        <table>
          <thead><tr><th>时间</th><th>声部</th><th>音/乐句</th><th>时长</th><th>置信度</th></tr></thead>
          <tbody>
            {visible.map((event) => (
              <tr key={event.id}>
                <td>{event.startTime.toFixed(2)}s</td>
                <td>{LABELS[event.instrument]}</td>
                <td>{event.pitch}</td>
                <td>{event.duration.toFixed(2)}s</td>
                <td>{Math.round(event.confidence * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {events.length > visible.length && <p>表格显示最近 100 条；JSON 保留全部 {events.length} 条。</p>}
    </section>
  )
}
