import { chromium } from 'playwright-core'
import { existsSync, mkdirSync } from 'node:fs'
mkdirSync('artifacts', { recursive: true })
const executablePath = 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'
const browser = await chromium.launch({ executablePath, headless: true })
const context = await browser.newContext()
const page = await context.newPage({ viewport: { width: 1440, height: 900 } })
await page.goto('http://127.0.0.1:5230/')
await page.evaluate(() => indexedDB.deleteDatabase('bole-video-workbench-v1'))
await page.reload()
await page.getByText('3D 视频工作台').waitFor()
await page.getByRole('button', { name: '素材库', exact: true }).click()
await page.screenshot({ path: 'artifacts/material-library.png' })
const chooser = page.waitForEvent('filechooser')
await page.getByRole('button', { name: '导入模型素材', exact: true }).click()
await (await chooser).setFiles('H:/Code_GPT/BoleMKT_hub/0B-3D视频工作台/web/artifacts/松果信使-P6.2角色.glb')
await page.waitForTimeout(1000)
const imported = page.getByText('松果信使-P6.2角色.glb', { exact: true })
await imported.waitFor()
await page.screenshot({ path: 'artifacts/material-imported.png' })
await page.getByRole('button', { name: '主角', exact: true }).click()
await page.getByRole('button', { name: '放置主角', exact: true }).click()
await page.getByRole('button', { name: '场景', exact: true }).click()
await page.waitForTimeout(1000)
await page.screenshot({ path: 'artifacts/material-placed.png' })
console.log(
  'objects',
  await page.locator('.entry').count(),
  'assets',
  await page.locator('.assetChooser').count(),
)
await browser.close()
