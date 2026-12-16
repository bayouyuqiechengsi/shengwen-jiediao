import { describe, expect, it, vi } from 'vitest'
import {
  buildMagazineSvg,
  buildRawSvg,
  renderMagazineCard,
  renderRawPng,
  type ExportInput,
} from '../../src/features/export/renderExport'

const base: ExportInput = {
  stageSvg: '<svg data-export-stage viewBox="0 0 1200 640"><polygon id="artwork" /></svg>',
  title: '我的声纹作品',
  mode: 'play',
  duration: 12.4,
  bpm: 84,
  createdAt: '2026.12.16',
  instruments: ['古筝', '笙'],
}

describe('export rendering', () => {
  it('uses a fixed 4:5 portrait magazine composition with metadata', () => {
    const svg = buildMagazineSvg(base)
    expect(svg).toContain('width="1080"')
    expect(svg).toContain('height="1350"')
    expect(svg).toContain('我的声纹作品')
    expect(svg).toContain('84 BPM')
    expect(svg).toContain('00:12')
    expect(svg).toContain('2026.12.16')
  })

  it('uses a donut summary only for Analyze and a legend only for Play', () => {
    const analyze = buildMagazineSvg({
      ...base,
      mode: 'analyze',
      activity: [{ id: 'melody', label: '旋律', activity: 3, confidence: 0.7, color: '#f0bc64' }],
    })
    const play = buildMagazineSvg(base)

    expect(analyze).toContain('声音活动占比')
    expect(analyze).not.toContain('演奏音色')
    expect(play).toContain('演奏音色')
    expect(play).not.toContain('声音活动占比')
  })

  it('raw export contains only the stage artwork and excludes app chrome', () => {
    const svg = buildRawSvg(base)
    expect(svg).toContain('id="artwork"')
    expect(svg).not.toContain('PLAY')
    expect(svg).not.toContain('navigation')
    expect(svg).not.toContain('instrument-bank')
  })

  it('rasterizes card and raw exports at their deterministic dimensions', async () => {
    const rasterize = vi.fn(async () => new Blob(['png'], { type: 'image/png' }))

    const raw = await renderRawPng(base, rasterize)
    const card = await renderMagazineCard(base, rasterize)

    expect(raw.type).toBe('image/png')
    expect(card.type).toBe('image/png')
    expect(rasterize.mock.calls[0].slice(1)).toEqual([1600, 900])
    expect(rasterize.mock.calls[1].slice(1)).toEqual([1080, 1350])
  })
})
