import { chromium } from 'playwright-core'
import { mkdirSync, existsSync } from 'node:fs'
mkdirSync('artifacts', { recursive: true })
const chrome = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
export async function open(query = '', width = 1500, height = 920) {
  const browser = await chromium.launch({
    executablePath: existsSync(chrome) ? chrome : undefined,
    headless: true,
    args: ['--enable-unsafe-webgpu', '--enable-unsafe-swiftshader', '--no-first-run'],
  })
  const page = await browser.newPage({ viewport: { width, height }, acceptDownloads: true })
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type()) || m.text().includes('Babylon'))
      console.log(m.type(), m.text().slice(0, 500))
  })
  page.on('pageerror', (e) => console.log('PAGE ERROR', e.message, e.stack))
  page.on('requestfailed', (r) => console.log('FAILED', r.url().slice(0, 150)))
  await page.goto('http://127.0.0.1:5230/' + query, { timeout: 60000 })
  await page.waitForTimeout(3800)
  console.log((await page.locator('body').innerText()).slice(0, 400))
  return { browser, page }
}
if (process.argv[1].endsWith('view.mjs')) {
  const { browser, page } = await open(process.argv[2] || '')
  await page.screenshot({ path: 'artifacts/' + (process.argv[3] || 'studio') + '.png' })
  await browser.close()
}
