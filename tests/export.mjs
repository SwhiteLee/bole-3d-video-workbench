import { open } from './view.mjs'
const { page, browser } = await open('', 1440, 900)
const click = (name) => page.getByRole('button', { name, exact: true }).first().click()
try {
  page.on('dialog', (d) => d.accept())
  await page.locator('.project').click()
  const file = page.waitForEvent('filechooser')
  await click('打开 .bole')
  await (await file).setFiles('examples/松木湾工坊.bole')
  await page.waitForTimeout(800)
  await click('试玩录制')
  await page.getByRole('button', { name: /松木湾 · 取货/ }).click()
  await page.waitForTimeout(1500)
  await page.locator('input[aria-label="播放位置"]').focus()
  await page.keyboard.press('End')
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'artifacts/demo-end.png' })
  await click('导出 MP4')
  const download = await page.waitForEvent('download', { timeout: 160000 })
  await download.saveAs('examples/松木湾工坊.mp4')
} finally {
  await browser.close()
}
