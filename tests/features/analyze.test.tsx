import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { AnalyzePanel } from '../../src/features/analyze/AnalyzePanel'
import { InstrumentDonut } from '../../src/features/analyze/InstrumentDonut'
import type { AnalysisResult } from '../../src/audio/uploadAnalyzer'

const activity = [
  { id: 'guzheng' as const, label: '古筝', activity: 75, confidence: 0.2, color: '#f0bc64' },
  { id: 'pipa' as const, label: '琵琶', activity: 25, confidence: 0.9, color: '#ef7d6c' },
]

const successful: AnalysisResult = {
  id: 'project-success',
  title: '保留的成功分析',
  analysisKind: 'five-channel-fallback',
  confirmedInstruments: [],
  disclaimer: '这些是声学通道，不代表精确乐器分离。',
  metadata: { fileName: 'good.mp3', mimeType: 'audio/mpeg', size: 4, duration: 12 },
  activity: [
    { id: 'melody', label: '旋律', activity: 1, confidence: 0.6, color: '#f0bc64' },
  ],
  score: {
    id: 'score', title: '保留的成功分析', mode: 'analyze', duration: 12, bpm: 84,
    root: 'F#', scale: 'pentatonic', tracks: [],
  },
}

describe('InstrumentDonut', () => {
  it('sizes by activity, exposes confidence separately, and filters on click', () => {
    const onSelect = vi.fn()
    render(<InstrumentDonut data={activity} onSelect={onSelect} />)

    const guzheng = screen.getByRole('button', { name: /古筝/ })
    const pipa = screen.getByRole('button', { name: /琵琶/ })
    expect(guzheng).toHaveAttribute('data-share', '0.75')
    expect(pipa).toHaveAttribute('data-share', '0.25')
    expect(guzheng).toHaveAttribute('data-confidence', '0.2')
    expect(pipa).toHaveAttribute('data-confidence', '0.9')
    fireEvent.click(pipa)
    expect(onSelect).toHaveBeenCalledWith('pipa')
  })

  it('renders an explicit empty state for all-zero activity', () => {
    render(<InstrumentDonut data={activity.map((item) => ({ ...item, activity: 0 }))} />)
    expect(screen.getByText('暂无可显示的活动数据')).toBeInTheDocument()
  })
})

describe('AnalyzePanel', () => {
  it('preserves the last successful result when a later upload fails', async () => {
    const analyzeFile = vi.fn(async (file: File) => {
      if (file.name === 'bad.mp3') throw new Error('无法解析音频')
      return successful
    })
    render(<AnalyzePanel analyzeFile={analyzeFile} />)
    const input = screen.getByLabelText('上传 MP3 或 WAV')

    fireEvent.change(input, { target: { files: [new File(['good'], 'good.mp3', { type: 'audio/mpeg' })] } })
    expect(await screen.findByText('保留的成功分析')).toBeInTheDocument()

    fireEvent.change(input, { target: { files: [new File(['bad'], 'bad.mp3', { type: 'audio/mpeg' })] } })
    expect(await screen.findByRole('alert')).toHaveTextContent('无法解析音频')
    expect(screen.getByText('保留的成功分析')).toBeInTheDocument()
  })

  it('loads the reference bank but waits for an explicit playback gesture', async () => {
    const onPlay = vi.fn()
    const fetchReference = vi.fn(async () => successful)
    render(<AnalyzePanel fetchReference={fetchReference} onPlay={onPlay} />)

    fireEvent.click(screen.getByRole('button', { name: '载入《春江花月夜》' }))
    await waitFor(() => expect(fetchReference).toHaveBeenCalled())
    expect(onPlay).not.toHaveBeenCalled()
    fireEvent.click(await screen.findByRole('button', { name: '播放可视化' }))
    expect(onPlay).toHaveBeenCalledWith(successful)
  })
})
