import type { ActivityDatum } from '../../audio/uploadAnalyzer'
import type { AppMode } from '../../domain/music'

export interface ExportInput {
  stageSvg: SVGSVGElement | string
  title: string
  mode: AppMode
  duration: number
  bpm: number
  createdAt?: string
  instruments?: string[]
  activity?: ActivityDatum[]
}

export type Rasterize = (svg: string, width: number, height: number) => Promise<Blob>

const escapeXml = (value: string) => value
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;')

function formatDuration(seconds: number) {
  const safe = Math.max(0, Math.round(seconds))
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`
}

function inlineStage(stage: SVGSVGElement | string) {
  if (typeof stage === 'string') return stage
  const clone = stage.cloneNode(true) as SVGSVGElement
  const originals = [stage, ...stage.querySelectorAll<SVGElement>('*')]
  const clones = [clone, ...clone.querySelectorAll<SVGElement>('*')]
  const properties = ['fill', 'stroke', 'stroke-width', 'opacity', 'font-family', 'font-size', 'font-weight']
  originals.forEach((original, index) => {
    const target = clones[index]
    if (!target) return
    const computed = getComputedStyle(original)
    const declarations = properties.map((property) => `${property}:${computed.getPropertyValue(property)}`).join(';')
    target.setAttribute('style', `${target.getAttribute('style') ?? ''};${declarations}`)
  })
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  return new XMLSerializer().serializeToString(clone)
}

export function buildRawSvg(input: ExportInput) {
  const stage = inlineStage(input.stageSvg)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900">
  <rect width="1600" height="900" fill="#080b12"/>
  <svg x="0" y="22" width="1600" height="856" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid meet">${stage}</svg>
</svg>`
}

function donutMarkup(activity: readonly ActivityDatum[]) {
  const total = activity.reduce((sum, item) => sum + Math.max(0, item.activity), 0) || 1
  let offset = 0
  const circles = activity.map((item) => {
    const share = Math.max(0, item.activity) / total
    const circle = `<circle cx="900" cy="1190" r="64" pathLength="1" fill="none" stroke="${escapeXml(item.color)}" stroke-width="18" stroke-dasharray="${share} ${1 - share}" stroke-dashoffset="${-offset}" opacity="${0.4 + item.confidence * 0.6}"/>`
    offset += share
    return circle
  }).join('')
  return `<g aria-label="声音活动占比"><text x="805" y="1085" class="caption">声音活动占比</text>${circles}</g>`
}

function legendMarkup(instruments: readonly string[]) {
  const items = instruments.slice(0, 6).map((name, index) => (
    `<g transform="translate(${670 + (index % 3) * 125} ${1125 + Math.floor(index / 3) * 52})"><circle r="5" fill="${['#f0bc64', '#ef7d6c', '#9d78df', '#78c5a6', '#72a9d8', '#c9d1dc'][index]}"/><text x="14" y="6" class="legend">${escapeXml(name)}</text></g>`
  )).join('')
  return `<g aria-label="演奏音色"><text x="670" y="1085" class="caption">演奏音色</text>${items}</g>`
}

export function buildMagazineSvg(input: ExportInput) {
  const stage = inlineStage(input.stageSvg)
  const summary = input.mode === 'analyze'
    ? donutMarkup(input.activity ?? [])
    : legendMarkup(input.instruments ?? [])
  const date = input.createdAt ?? new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date()).replaceAll('/', '.')

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350">
  <style>
    .title{font:600 64px "Noto Serif SC","Songti SC",serif;fill:#f4efe5;letter-spacing:2px}
    .meta,.caption,.legend{font-family:"Inter","PingFang SC",sans-serif;fill:#a8b2c1}.meta{font-size:20px;letter-spacing:2px}.caption{font-size:18px;letter-spacing:3px}.legend{font-size:18px}
  </style>
  <rect width="1080" height="1350" fill="#080b12"/>
  <text x="60" y="82" class="meta">声纹解调 / SONIC PATTERN</text>
  <svg x="60" y="130" width="960" height="760" viewBox="0 0 1200 640" preserveAspectRatio="xMidYMid slice">${stage}</svg>
  <line x1="60" y1="930" x2="1020" y2="930" stroke="#34404e"/>
  <text x="60" y="1020" class="title">${escapeXml(input.title)}</text>
  <text x="64" y="1072" class="meta">${input.bpm} BPM  ·  ${formatDuration(input.duration)}  ·  ${escapeXml(date)}</text>
  <text x="60" y="1235" class="caption">实时动画生成 / 非预渲染视频</text>
  ${summary}
  <text x="1020" y="1290" text-anchor="end" class="meta">NO. ${escapeXml(input.mode.toUpperCase())}</text>
</svg>`
}

async function rasterizeInBrowser(svg: string, width: number, height: number) {
  const source = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(source)
  try {
    const image = new Image()
    image.src = url
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('浏览器无法创建导出画布')
    context.drawImage(image, 0, 0, width, height)
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('PNG 生成失败')), 'image/png')
    })
  } finally {
    URL.revokeObjectURL(url)
  }
}

export function renderRawPng(input: ExportInput, rasterize: Rasterize = rasterizeInBrowser) {
  return rasterize(buildRawSvg(input), 1600, 900)
}

export function renderMagazineCard(input: ExportInput, rasterize: Rasterize = rasterizeInBrowser) {
  return rasterize(buildMagazineSvg(input), 1080, 1350)
}
