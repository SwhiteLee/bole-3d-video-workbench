import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

mkdirSync('artifacts', { recursive: true })
const project = JSON.parse(readFileSync('examples/松木湾工坊.bole', 'utf8'))
const belt = project.objects.find((o) => o.kind === 'belt')
belt.path = [
  { x: -3.5, z: 2 },
  { x: 0.5, z: 2 },
  { x: 0.5, z: -1 },
  { x: -2, z: -1 },
]
belt.pathCuts = []
const fixture = 'artifacts/belt-segment-fixture.bole'
writeFileSync(fixture, JSON.stringify(project))

const browser = await chromium.launch({
  executablePath: 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  headless: true,
})
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
page.on('dialog', (dialog) => dialog.accept())
try {
  await page.goto('http://127.0.0.1:5230/')
  await page.getByText('3D 视频工作台').waitFor()
  await page.locator('.project').click()
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: '打开 .bole', exact: true }).click()
  await (await chooser).setFiles(fixture)
  await page.waitForTimeout(900)
  await page.locator('.entry').filter({ hasText: '原木输送线' }).click()
  assert(await page.getByRole('button', { name: 'Ctrl 点击删除传送带段', exact: true }).isDisabled())
  await page.getByRole('button', { name: '铺设传送带 · 4 点', exact: true }).click()
  const canvas = await page.locator('canvas').boundingBox()
  await page.keyboard.down('Control')
  await page.mouse.click(canvas.x + 380, canvas.y + 245)
  await page.keyboard.up('Control')
  await page.waitForTimeout(350)
  const download = page.waitForEvent('download')
  await page.keyboard.press('Control+s')
  const file = await download
  const savedPath = 'artifacts/belt-segment-saved.bole'
  await file.saveAs(savedPath)
  const saved = JSON.parse(readFileSync(savedPath, 'utf8'))
  const savedBelt = saved.objects.find((o) => o.kind === 'belt')
  assert(savedBelt)
  assert.equal(savedBelt.path.length, 4)
  assert.equal(savedBelt.pathCuts.length, 1)
  console.log('Ctrl-click segment deletion passed')
} finally {
  await browser.close()
}
