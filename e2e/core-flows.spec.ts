import { expect, test } from '@playwright/test'

async function enter(page: import('@playwright/test').Page) {
  await page.goto('/')
  await page.getByRole('button', { name: '进入体验' }).click()
  await expect(page.getByRole('navigation', { name: '模式选择' })).toBeVisible()
}

test('desktop core creation, analysis, AI disclosure, and export flows', async ({ page }) => {
  await enter(page)
  await page.screenshot({ path: 'test-results/qa-desktop.png', fullPage: true })

  const pipaVolume = page.getByRole('slider', { name: '琵琶音量' })
  await expect(pipaVolume).toHaveValue('42')
  await pipaVolume.fill('35')
  await expect(pipaVolume).toHaveValue('35')
  const pipaSpeed = page.getByRole('slider', { name: '琵琶乐句速度' })
  await expect(pipaSpeed).toHaveValue('75')
  await pipaSpeed.fill('50')
  await expect(pipaSpeed).toHaveValue('50')
  await page.locator('.stage-wrap').click({ position: { x: 24, y: 24 } })

  await page.keyboard.press('q')
  await page.keyboard.up('q')
  await expect(page.getByText('古筝主旋律 · 宫')).toBeVisible()

  await page.keyboard.down('a')
  await page.waitForTimeout(620)
  await expect(page.locator('.phrase-trace__route')).toBeVisible()
  await expect(page.locator('.phrase-trace--pipa')).toBeVisible()
  await expect(page.locator('.phrase-glyph--pipa.is-accent').first()).toBeVisible()
  await page.keyboard.up('a')
  await expect(page.getByText(/琵琶 · 乐句完成/)).toBeVisible()
  await page.screenshot({ path: 'test-results/qa-phrase-path.png', fullPage: true })

  for (const [key, instrument] of [['z', 'daruan'], ['y', 'sheng'], ['g', 'xiao'], ['b', 'qing']] as const) {
    await page.keyboard.down(key)
    await page.waitForTimeout(220)
    await expect(page.locator(`.phrase-trace--${instrument}`).last()).toBeVisible()
    await expect(page.locator(`.phrase-glyph--${instrument}`).last()).toBeVisible()
    await page.keyboard.up(key)
  }
  await page.keyboard.press('q')
  await page.keyboard.press('t')
  await page.screenshot({ path: 'test-results/qa-instrument-grammar.png', fullPage: true })
  await page.getByRole('button', { name: 'TIMELINE' }).click()
  await expect(page.locator('.visual-stage')).toHaveAttribute('data-view', 'timeline')
  await page.screenshot({ path: 'test-results/qa-instrument-timeline.png', fullPage: true })
  await page.getByRole('button', { name: 'FRONT' }).click()

  await page.getByRole('button', { name: '开始录制' }).click()
  await page.keyboard.press('q')
  await page.keyboard.up('q')
  await page.keyboard.press('w')
  await page.keyboard.up('w')
  await page.getByRole('button', { name: '停止录制' }).click()
  await expect(page.getByText('2 个事件')).toBeVisible()
  await page.getByRole('button', { name: '回放录制' }).click()

  await page.getByRole('button', { name: 'ANALYZE' }).click()
  await page.getByRole('button', { name: '载入《春江花月夜》' }).click()
  await expect(page.getByRole('heading', { name: '春江花月夜' })).toBeVisible()
  await page.getByRole('button', { name: '播放可视化' }).click()
  await page.locator('.stage-wrap').click({ position: { x: 24, y: 24 } })
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: '继续 · Space' })).toBeVisible()
  await page.waitForTimeout(2_400)
  await expect(page.getByRole('button', { name: '继续 · Space' })).toBeVisible()
  await page.keyboard.press('Space')
  await expect(page.getByRole('button', { name: '暂停 · Space' })).toBeVisible()
  const guzhengSegment = page.getByRole('button', { name: /古筝，活动占比/ })
  await guzhengSegment.click()
  await expect(guzhengSegment).toHaveAttribute('aria-pressed', 'true')

  await page.getByLabel('上传 MP3 或 WAV').setInputFiles({
    name: 'invalid.txt', mimeType: 'text/plain', buffer: Buffer.from('not audio'),
  })
  await expect(page.getByRole('alert')).toContainText('仅支持 MP3 或 WAV')
  await expect(page.getByRole('heading', { name: '春江花月夜' })).toBeVisible()

  await page.getByLabel('上传 MP3 或 WAV').setInputFiles('public/audio/instruments/pipa-fs4.mp3')
  await expect(page.getByRole('heading', { name: 'pipa-fs4' })).toBeVisible()
  await expect(page.getByRole('button', { name: /旋律，活动占比/ })).toBeVisible()

  await page.getByRole('button', { name: 'AI COMPOSE' }).click()
  await expect(page.getByText(/当前版本只展示交互流程/)).toBeVisible()
  await expect(page.getByRole('button', { name: 'AI 续写功能开发中' })).toBeDisabled()

  await page.getByRole('button', { name: 'PLAY' }).click()
  await page.getByRole('button', { name: '导出' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()

  const rawDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出原图 PNG' }).click()
  expect((await rawDownload).suggestedFilename()).toContain('原图')

  const cardDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: '导出卡片 PNG' }).click()
  expect((await cardDownload).suggestedFilename()).toContain('声音卡片')
})

test('390px mobile keeps playback and touch performance usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await enter(page)
  await page.screenshot({ path: 'test-results/qa-mobile.png', fullPage: true })

  await expect(page.getByRole('button', { name: '宫 Q' })).toBeVisible()
  await page.getByRole('button', { name: '宫 Q' }).click()
  await expect(page.getByText('古筝主旋律 · 宫')).toBeVisible()
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  expect(overflow).toBeLessThanOrEqual(1)
})
