import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'
import { strict as assert } from 'node:assert'
mkdirSync('artifacts', { recursive: true })
const engines = [
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
]
for (const [i, executablePath] of engines.entries()) {
  if (!existsSync(executablePath)) continue
  const browser = await chromium.launch({ executablePath, headless: true })
  const page = await browser.newPage()
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  try {
    const nav = async (name) =>
      page.getByRole('button', { name, exact: true }).first().click({ timeout: 7000 })
    await page.goto(process.env.BASE || 'http://127.0.0.1:5230/')
    await page
      .locator('.vlabel')
      .filter({ hasText: /WebGL2|WebGPU/ })
      .waitFor({ timeout: 18000 })
    for (const [width, height] of [
      [1920, 1080],
      [1366, 768],
      [1080, 1920],
    ]) {
      await page.setViewportSize({ width, height })
      await page.waitForTimeout(1200)
      const el = page.locator('canvas')
      const rect = await el.boundingBox()
      assert(rect.width > 500 && rect.height > 400)
      await page.screenshot({ path: 'artifacts/layout-' + i + '-' + width + '.png' })
      await nav('竖屏预览')
      await page.waitForTimeout(200)
      const portrait = await el.boundingBox()
      assert(Math.abs(portrait.width / portrait.height - 9 / 16) < 0.01)
      await nav('竖屏预览')
      console.log(
        browser.version(),
        width,
        height,
        Math.round(rect.width),
        Math.round(rect.height),
        await page.locator('.vlabel').innerText(),
      )
    }
    await nav('试玩录制')
    await page
      .getByRole('button', { name: /松木湾 · 取货/ })
      .first()
      .click()
    await page.waitForTimeout(1300)
    await nav('导出 MP4')
    await nav('取消导出')
    await page.locator('.export').waitFor({ state: 'hidden', timeout: 10000 })
    await nav('返回场景')
    await page.locator('.vlabel').waitFor()
    assert.deepEqual(errors, [])
    console.log('导出取消后已恢复场景')
  } finally {
    await browser.close()
  }
}
