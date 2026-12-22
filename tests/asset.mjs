import { open } from './view.mjs'
import assert from 'node:assert/strict'
const { page, browser } = await open('', 1366, 768)
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
try {
  const button = (n) => page.getByRole('button', { name: n, exact: true }).first().click({ timeout: 6000 })
  await button('角色')
  const file = page.waitForEvent('filechooser')
  await button('导入模型')
  await (await file).setFiles(process.argv[2])
  await page
    .getByText(/个片段/)
    .first()
    .waitFor({ timeout: 20000 })
  console.log(
    await page
      .getByText(/个片段/)
      .first()
      .innerText(),
  )
  await page.waitForTimeout(1400)
  await page.locator('.right select').nth(1).selectOption({ index: 1 })
  await page.getByLabel('预览动画').check()
  await page.waitForTimeout(700)
  await page.getByLabel('预览动画').uncheck()
  await button('聚焦 F')
  await page.waitForTimeout(600)
  await page.screenshot({ path: 'artifacts/model-' + (process.argv[3] || '1') + '.png' })
  await button('本机保存')
  await page.waitForTimeout(1800)
  await page.reload()
  await button('角色')
  await page
    .getByText(/个片段/)
    .first()
    .waitFor({ timeout: 20000 })
  await page.waitForTimeout(1600)
  await page.screenshot({ path: 'artifacts/reloaded-' + (process.argv[3] || '1') + '.png' })
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
