import { open } from './view.mjs'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const engine = process.env.ENGINE || 'gpu'
const { page, browser } = await open(engine === 'gl' ? '?engine=webgl' : '')
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
const btn = (name) => page.getByRole('button', { name, exact: true })
const click = async (name) => btn(name).first().click({ timeout: 6000 })
const shot = async (name) => {
  await page.waitForTimeout(550)
  await page.screenshot({ path: 'artifacts/' + engine + '-' + name + '.png' })
}
page.on('dialog', (dialog) => dialog.accept())
try {
  await page
    .getByText(engine === 'gl' ? 'WebGL2' : 'WebGPU', { exact: false })
    .first()
    .waitFor({ timeout: 8000 })
  await click('显示网格')
  await click('碰撞体预览')
  await shot('grid')
  await click('碰撞体预览')
  await click('显示网格')
  await click('NPC')
  await page.getByLabel('对象名称').fill('导游')
  await click('复制 Ctrl+D')
  await click('撤销 Ctrl+Z')
  await click('资源库')
  await click('新建资源')
  await shot('library')
  await click('蓝图')
  await click('添加全局事件')
  await shot('graph')
  await click('场景')
  await click('地图与笔刷')
  await click('＋ 水面')
  await page.locator('canvas').click({ position: { x: 200, y: 450 } })
  await shot('paint')
  await click('返回对象')
  const download = page.waitForEvent('download', { timeout: 15000 })
  await page.keyboard.press('Control+s')
  const file = await download
  assert.match(file.suggestedFilename(), /\.bole$/)
  const path = 'artifacts/' + engine + '-work.bole'
  await file.saveAs(path)
  const p = JSON.parse(readFileSync(path, 'utf8'))
  assert.equal(p.rules.length, 1)
  assert(p.layers.at(-1).strokes.length > 0)
  assert(p.objects.some((a) => a.name === '导游'))
  await page.locator('.project').click()
  await click('新建空白工程')
  await shot('blank')
  await page.locator('.project').click()
  const chooser = page.waitForEvent('filechooser')
  await click('打开 .bole')
  await (await chooser).setFiles(path)
  await page.getByText('导游', { exact: true }).first().waitFor({ timeout: 7000 })
  await click('本机保存')
  await page.waitForTimeout(700)
  await page.reload()
  await page.getByText('导游', { exact: true }).first().waitFor()
  await click('试玩录制')
  await page.waitForTimeout(1300)
  await click('开始录制')
  await page.keyboard.down('w')
  await page.waitForTimeout(550)
  await page.keyboard.up('w')
  await page.waitForTimeout(400)
  await click('停止录制')
  await click('镜头关键帧')
  await shot('timeline')
  await click('回放')
  await page.waitForTimeout(1450)
  const exported = page.waitForEvent('download', { timeout: 90000 })
  await click('导出 MP4')
  const output = await Promise.race([
    exported,
    page
      .locator('.toast')
      .filter({ hasNotText: '已导出' })
      .waitFor({ timeout: 90000 })
      .then(async () => {
        throw Error(await page.locator('.toast').innerText())
      }),
  ])
  await output.saveAs('artifacts/' + engine + '-output.mp4')
  console.log('exported', output.suggestedFilename())
  assert.deepEqual(errors, [])
} finally {
  await shot('last')
  await browser.close()
}
