import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
import { get } from 'node:https'
async function free() {
  const socket = createServer().listen(0, '127.0.0.1')
  await once(socket, 'listening')
  const port = socket.address().port
  await new Promise((r) => socket.close(r))
  return port
}
const port = await free(),
  mp = await free()
const dir = mkdtempSync(join(tmpdir(), 'growth-qa-'))
const out = process.env.QA_OUT || join(dir, 'screens')
mkdirSync(out, { recursive: true })
const child = spawn(process.execPath, ['server/index.ts'], {
  windowsHide: true,
  env: {
    ...process.env,
    GROWTH_DATA: dir,
    PORT: String(port),
    MOBILE_PORT: String(mp),
    AI_URL: '',
    AI_MODEL: '',
    GITHUB_TOKEN: '',
    GH_BIN: '',
  },
})
const base = 'http://127.0.0.1:' + port
let browser, p
try {
  child.stderr.on('data', (x) => console.error(String(x)))
  await once(child.stdout, 'data')
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  p = await browser.newPage({ viewport: { width: 1400, height: 920 } })
  p.setDefaultTimeout(5500)
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  const post = async (path, data) => {
    const res = await fetch(base + '/api/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    const json = await res.json()
    assert.ok(res.ok, json.error)
    return json
  }
  const state = async () => await (await fetch(base + '/api/state')).json()
  const shot = (n) => p.screenshot({ path: join(out, n + '.png') })
  const btn = (name, scope = p) => scope.getByRole('button', { name, exact: true }).first().click()
  const nav = async (name) => {
    if (p.viewportSize().width <= 900) await btn('打开导航')
    const item = p.locator('aside .navLink').filter({ hasText: name }).first()
    const parent = item.locator('xpath=ancestor::*[contains(@class,"navGroup")]')
    if (!(await item.isVisible())) await parent.locator('.navHead').click()
    await item.click()
  }
  const modal = p.locator('[role=dialog]')
  const save = async () => {
    await btn('保存', modal)
    await modal.waitFor({ state: 'hidden' })
  }
  const newRecord = async (name, title) => {
    await nav(name)
    await btn('新增', p.locator('main'))
    await modal.getByLabel('标题', { exact: true }).fill(title)
  }
  await p.goto(base)
  await p.locator('main').waitFor()
  await newRecord('知识库', '测试标定知识')
  await modal.locator('textarea').first().fill('相机焦距')
  await save()
  await newRecord('能力地图', 'OpenCV')
  await modal.getByLabel('当前等级').selectOption({ label: 'L3 独立完成常见任务' })
  await modal.getByLabel('掌握证据').fill('测试用例')
  await save()
  await p.locator('.skillNode').first().click()
  await btn('我真的学会了吗', modal)
  await modal.getByLabel('答案与说明').fill('回归测试')
  await modal.getByLabel('验证结果').selectOption({ label: '通过' })
  await save()
  await newRecord('职业规划', '岗位样本')
  await modal.getByLabel('硬性要求').fill('OpenCV Linux')
  await save()
  await p.locator('.jobStats summary').first().click()
  await p.getByText(/硬性要求 · 已经掌握/).waitFor()
  await shot('jobs')
  await btn('建立目标')
  await save()
  await newRecord('思考实验室', '初步观点')
  await modal.getByLabel('初步判断').fill('假设一')
  await btn('30 天后回顾')
  await save()
  await newRecord('灵感孵化器', '设计想法')
  await modal.getByLabel('最小可用版本').fill('一个可验证的功能')
  await save()
  await p.locator('.kanban article button').click()
  await btn('转为项目')
  await save()
  await nav('项目中心')
  await p.locator('main .entry strong').first().click()
  await btn('＋ 访谈目标用户')
  await save()
  await btn('沉淀作品')
  await save()
  await nav('作品集')
  await p.getByLabel('加入作品集导出').check()
  const dl = p.waitForEvent('download')
  await p.locator('main').getByText('导出 1 项').click()
  await dl
  await newRecord('信息雷达', '学校活动测试')
  await modal.getByLabel('活动日期').fill((await state()).today)
  await save()
  await btn('加入日历', p.locator('main'))
  await save()
  await nav('AI 个人导师')
  await p.getByPlaceholder('你想验证什么？').fill('焦距')
  await p.getByPlaceholder('检索项目、标签、知识或经历').fill('标定')
  await p.locator('main input[type=checkbox]').last().check()
  await btn('查看授权摘录')
  await p
    .locator('.answer')
    .getByText(/相机焦距/)
    .waitFor()
  await nav('智能简报')
  await btn('重新生成')
  await p.getByText(/已更新建议/).waitFor()
  await shot('brief')
  await nav('报告与复盘')
  await btn('生成报告')
  await modal.locator('select').first().selectOption({ label: '年度回顾' })
  await btn('生成草稿')
  await modal.getByText('保存草稿').click()
  await modal.waitFor({ state: 'hidden' })
  await btn('切换深浅模式')
  await p.reload()
  await p.locator('main').waitFor()
  assert.equal(await p.locator('html').getAttribute('data-mode'), 'dark')
  await shot('dark')
  const names = await p.locator('aside .navGroup .navLink').allTextContents()
  for (const width of [1280, 390]) {
    await p.setViewportSize({ width, height: 860 })
    for (const n of names) {
      await nav(n)
      await p.waitForTimeout(45)
      const over = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)
      assert.ok(over <= 1, n + ' overflow ' + width + ' by ' + over)
      if (['信息雷达', '智能简报', '能力地图', '手机连接'].includes(n)) await shot(n + width)
    }
  }
  console.log('导航、深色模式与联动通过', names.length)
  const mobile = await post('mobile', { ip: '127.0.0.1' })
  await new Promise((resolve, reject) =>
    get(mobile.url + '/api/state', { rejectUnauthorized: false }, (r) => {
      try {
        assert.equal(r.socket.getPeerCertificate().fingerprint256, mobile.fingerprint)
        assert.equal(r.statusCode, 401)
        r.resume()
        resolve()
      } catch (e) {
        reject(e)
      }
    }).on('error', reject),
  )
  const phone = await browser.newPage({ ignoreHTTPSErrors: true, viewport: { width: 390, height: 844 } })
  phone.setDefaultTimeout(5500)
  await phone.goto(mobile.url)
  await phone.locator('input').fill(mobile.code)
  await phone.getByRole('button').click()
  await phone.locator('main').waitFor()
  assert.equal(await phone.evaluate(async () => (await fetch('/api/mobile')).status), 403)
  assert.equal(await phone.evaluate(async () => (await fetch('/api/state')).status), 200)
  await post('mobile', { stop: true })
  assert.deepEqual(errors, [])
  console.log('HTTPS 指纹、未配对拒绝、配对成功、手机权限限制和关闭通过')
} catch (e) {
  if (p) await p.screenshot({ path: join(out, 'failure.png') }).catch(() => {})
  throw e
} finally {
  await browser?.close()
  if (child.exitCode === null) {
    child.kill()
    await once(child, 'exit').catch(() => {})
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 4, retryDelay: 350 })
}
