import { useState } from 'react'
import { analyzeUpload, type ActivityDatum, type AnalysisResult } from '../../audio/uploadAnalyzer'
import { saveProject } from '../../audio/projectStore'
import type { InstrumentId, Score, SoundLayerId } from '../../domain/music'
import { publicAsset } from '../../lib/publicAsset'
import { InstrumentDonut } from './InstrumentDonut'

function activityFromReference(score: Score): ActivityDatum[] {
  const labels: Record<SoundLayerId, string> = {
    guzheng: '古筝', pipa: '琵琶', daruan: '大阮', sheng: '笙', xiao: '洞箫', qing: '磬',
    melody: '旋律', bass: '低频', percussion: '打击', sustain: '持续音', texture: '纹理',
  }
  const colors: Record<SoundLayerId, string> = {
    guzheng: '#f0bc64', pipa: '#ef7d6c', daruan: '#9d78df', sheng: '#78c5a6',
    xiao: '#72a9d8', qing: '#c9d1dc', melody: '#f0bc64', bass: '#9d78df',
    percussion: '#ef7d6c', sustain: '#78c5a6', texture: '#72a9d8',
  }
  return score.tracks.map((track) => ({
    id: track.instrument,
    label: labels[track.instrument],
    color: colors[track.instrument],
    activity: track.events.reduce((sum, event) => sum + event.velocity, 0),
    confidence: track.events.length
      ? track.events.reduce((sum, event) => sum + event.confidence, 0) / track.events.length
      : 0,
  }))
}

async function defaultReferenceLoader(): Promise<AnalysisResult> {
  const response = await fetch(publicAsset('data/reference-score.json'))
  if (!response.ok) throw new Error('默认曲数据加载失败')
  const score = await response.json() as Score
  return {
    id: 'reference-chunjiang-huayueye',
    title: '春江花月夜',
    analysisKind: 'reference-preset',
    confirmedInstruments: ['guzheng'] as InstrumentId[],
    disclaimer: '默认示例按古筝主奏层呈现；未声称自动识别出其他乐器。',
    metadata: {
      fileName: 'chunjiang-huayueye.mp3', mimeType: 'audio/mpeg', size: 0,
      duration: score.duration,
    },
    activity: activityFromReference(score),
    score,
    audioUrl: publicAsset('audio/reference/chunjiang-huayueye.mp3'),
  }
}

export interface AnalyzePanelProps {
  analyzeFile?: (file: File) => Promise<AnalysisResult>
  fetchReference?: () => Promise<AnalysisResult>
  onPlay?: (result: AnalysisResult) => void
  onSeek?: (seconds: number, result: AnalysisResult) => void
  onFilter?: (id: SoundLayerId | undefined) => void
}

export function AnalyzePanel({
  analyzeFile = analyzeUpload,
  fetchReference = defaultReferenceLoader,
  onPlay,
  onSeek,
  onFilter,
}: AnalyzePanelProps) {
  const [result, setResult] = useState<AnalysisResult>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [selected, setSelected] = useState<SoundLayerId>()
  const [position, setPosition] = useState(0)

  async function commit(operation: () => Promise<AnalysisResult>) {
    setBusy(true)
    setError('')
    try {
      const next = await operation()
      setResult(next)
      setPosition(0)
      void saveProject(next).catch(() => undefined)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '分析失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  async function handleUpload(file?: File) {
    if (!file) return
    await commit(async () => {
      const next = await analyzeFile(file)
      if (typeof URL.createObjectURL === 'function') next.audioUrl = URL.createObjectURL(file)
      return next
    })
  }

  return (
    <section className="analyze-panel" aria-label="音乐解析">
      <div className="analyze-panel__banks">
        <article>
          <h2>示例曲库</h2>
          <p>《春江花月夜》· 古筝主奏预分析</p>
          <button type="button" disabled={busy} onClick={() => void commit(fetchReference)}>
            载入《春江花月夜》
          </button>
        </article>
        <article>
          <h2>上传音乐</h2>
          <p>浏览器本地解析 MP3 / WAV，保存完整事件时间序列。</p>
          <label>
            <span>上传 MP3 或 WAV</span>
            <input
              type="file"
              accept="audio/mpeg,audio/wav,.mp3,.wav"
              disabled={busy}
              onChange={(event) => void handleUpload(event.target.files?.[0])}
            />
          </label>
        </article>
      </div>

      {busy && <p role="status">正在解析声音结构…</p>}
      {error && <p role="alert">{error}；已保留上一次成功结果。</p>}

      {result && (
        <div className="analysis-result">
          <header>
            <div><small>当前项目</small><h2>{result.title}</h2></div>
            <button type="button" onClick={() => onPlay?.(result)}>播放可视化</button>
          </header>
          <p className="analysis-result__disclaimer">{result.disclaimer}</p>
          {result.metadata.reselectionRequired && (
            <p>为控制本地占用，只保存了分析数据；下次播放时需重新选择原音频。</p>
          )}
          <label className="analysis-timeline">
            <span>播放位置 {Math.round(position)} 秒</span>
            <input
              type="range" min="0" max={result.score.duration} step="0.1" value={position}
              onChange={(event) => {
                const seconds = Number(event.target.value)
                setPosition(seconds)
                onSeek?.(seconds, result)
              }}
            />
          </label>
          <InstrumentDonut
            data={result.activity}
            selected={selected}
            onSelect={(id) => {
              const next = selected === id ? undefined : id
              setSelected(next)
              onFilter?.(next)
            }}
          />
        </div>
      )}
    </section>
  )
}
