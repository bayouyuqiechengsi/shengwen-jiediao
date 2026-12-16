import { useState } from 'react'
import { renderMagazineCard, renderRawPng, type ExportInput } from './renderExport'

export interface ExportDialogProps {
  input: ExportInput
  onClose?: () => void
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
}

export function ExportDialog({ input, onClose }: ExportDialogProps) {
  const [busy, setBusy] = useState<'card' | 'raw'>()
  const [error, setError] = useState('')

  async function perform(kind: 'card' | 'raw') {
    setBusy(kind)
    setError('')
    try {
      const blob = kind === 'card'
        ? await renderMagazineCard(input)
        : await renderRawPng(input)
      download(blob, `声纹解调-${kind === 'card' ? '声音卡片' : '原图'}.png`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : '导出失败')
    } finally {
      setBusy(undefined)
    }
  }

  return (
    <section className="export-dialog" role="dialog" aria-modal="true" aria-labelledby="export-title">
      <header>
        <div><small>EXPORT</small><h2 id="export-title">保存这一刻的声纹</h2></div>
        {onClose && <button type="button" aria-label="关闭导出" onClick={onClose}>×</button>}
      </header>
      <div className="export-dialog__options">
        <article>
          <h3>杂志声音卡片</h3>
          <p>固定 4:5 竖版，含作品名、速度、时长及模式摘要。</p>
          <button type="button" disabled={Boolean(busy)} onClick={() => void perform('card')}>
            {busy === 'card' ? '正在生成…' : '导出卡片 PNG'}
          </button>
        </article>
        <article>
          <h3>声纹原图</h3>
          <p>只保留可视化画面，不包含导航、按钮与分析面板。</p>
          <button type="button" disabled={Boolean(busy)} onClick={() => void perform('raw')}>
            {busy === 'raw' ? '正在生成…' : '导出原图 PNG'}
          </button>
        </article>
      </div>
      {error && <p role="alert">{error}。项目仍已保留，可以重试。</p>}
    </section>
  )
}
