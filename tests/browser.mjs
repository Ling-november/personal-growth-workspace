// 启动临时服务与独立数据库，永不写入日常使用的数据目录。
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { createServer } from 'node:net'
const socket = createServer().listen(0, '127.0.0.1')
await once(socket, 'listening')
const port = socket.address().port
await new Promise((r) => socket.close(r))
const dir = mkdtempSync(join(tmpdir(), 'growth-browser-'))
const artifacts = process.env.QA_OUT || join(dir, 'qa')
mkdirSync(artifacts, { recursive: true })
const child = spawn(process.execPath, ['server/index.ts'], {
  windowsHide: true,
  env: { ...process.env, GROWTH_DATA: dir, PORT: String(port), AI_URL: '', AI_KEY: '', AI_MODEL: '' },
})
const base = 'http://127.0.0.1:' + port
let browser
try {
  child.stderr.on('data', (x) => console.error(String(x)))
  await Promise.race([
    once(child.stdout, 'data'),
    delay(10000).then(() => {
      throw Error('本地服务未启动')
    }),
  ])
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
  const p = await browser.newPage({ viewport: { width: 1366, height: 900 } })
  p.setDefaultTimeout(7500)
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  const shot = (name) => p.screenshot({ path: join(artifacts, name + '.png') })
  const btn = (name) => p.getByRole('button', { name, exact: true }).first().click()
  const nav = (name) => p.locator('aside').getByText(name, { exact: true }).click()
  const input = (name) => p.getByLabel(name, { exact: true }).first()
  const close = () => p.getByRole('dialog').waitFor({ state: 'hidden' })
  const save = async () => {
    await btn('保存')
    await close()
  }
  const read = async () => await (await fetch(base + '/api/state')).json()
  await p.goto(base)
  await p.locator('main').waitFor()
  await shot('start')
  await btn('新建项目')
  await input('项目名称').fill('浏览器测试项目')
  await save()
  await p.locator('.entry strong').filter({ hasText: '浏览器测试项目' }).click()
  await btn('目标')
  await btn('添加目标')
  await input('目标名称').fill('验证相机')
  await save()
  await btn('任务')
  await btn('添加任务')
  await input('任务名称').fill('测试中文输入')
  await p.locator('form select').nth(1).selectOption({ label: '验证相机' })
  await save()
  await btn('完成任务')
  await p.getByText('100%', { exact: true }).waitFor()
  await btn('添加任务')
  await input('任务名称').fill('等待标注')
  await save()
  await btn('添加任务')
  await input('任务名称').fill('记录参数')
  await save()
  await p.getByRole('button', { name: '设为今日重点' }).first().click()
  await p.getByRole('button', { name: '取消重点' }).waitFor()
  for (const name of ['资料', '问题', '复盘']) {
    await btn(name)
    await btn('添加' + name)
    await input('标题').fill('模拟' + name)
    await save()
  }
  await p.locator('.tabs').getByText('学习记录').click()
  await btn('添加学习记录')
  await p.locator('form select').nth(1).selectOption({ label: '测试中文输入' })
  await p.locator('textarea').first().fill('图像测试，仍需验证。')
  await save()
  await nav('私人日记')
  await btn('新建私人日记')
  await p.locator('textarea').first().fill('私密样本乙')
  await save()
  assert.ok(!JSON.stringify(await read()).includes('私密样本乙'))
  assert.ok(!(await (await fetch(base + '/api/export')).text()).includes('私密样本乙'))
  await nav('今日总览')
  await p.locator('.quick textarea').fill('快速输入的原文')
  await btn('完整编辑')
  await save()
  assert.equal(await p.locator('.quick textarea').inputValue(), '')
  await nav('信息收集箱')
  await btn('新建机会')
  await input('标题').fill('模拟截止提醒')
  await input('截止日期').fill((await read()).today)
  await p.locator('form select').first().selectOption('1')
  await p.getByRole('checkbox', { name: '加入收藏' }).check()
  await save()
  await btn('提醒')
  await p.locator('.result').filter({ hasText: '模拟截止提醒' }).waitFor()
  await p.keyboard.press('Escape')
  await nav('今日总览')
  await p.waitForTimeout(200)
  await shot('filled')
  await p.keyboard.press('Control+k')
  await p.locator('input').last().fill('图像测试')
  await p.locator('.result').first().waitFor()
  await p.keyboard.press('Escape')
  await nav('报告与复盘')
  await btn('生成报告')
  await p.locator('form select').first().selectOption({ label: 'RM 战队周报' })
  await btn('生成草稿')
  const body = await p.locator('textarea').inputValue()
  assert.match(body, /图像测试/)
  assert.doesNotMatch(body, /私密样本乙/)
  assert.doesNotMatch(body.split('第二点')[0], /等待标注/)
  assert.match(body.split('第一点')[1], /测试中文输入/)
  await shot('draft')
  for (const [name, ext] of [
    ['Markdown', 'md'],
    ['PDF', 'pdf'],
    ['DOCX', 'docx'],
  ]) {
    const dl = p.waitForEvent('download')
    await btn(name)
    const download = await dl
    assert.match(download.suggestedFilename(), /战队周报/)
    await download.saveAs(join(artifacts, 'report.' + ext))
  }
  await btn('保存草稿')
  await close()
  await nav('设置')
  await btn('立即备份')
  await p.locator('option').filter({ hasText: 'manual-' }).waitFor({ state: 'attached' })
  await nav('今日总览')
  for (const width of [1024, 768, 390, 360]) {
    await p.setViewportSize({ width, height: 844 })
    const narrow = width <= 900
    for (const name of [
      '今日总览',
      '成长规划',
      '项目中心',
      '学习记录',
      '私人日记',
      '报告与复盘',
      '信息收集箱',
      '回收站',
      '设置',
      '任务与日历',
    ]) {
      if (narrow) await btn('打开导航')
      await nav(name)
      if (name === '任务与日历') await btn('月历')
      if (name === '今日总览' || name === '任务与日历') await shot(name + width)
      assert.ok(
        await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        name + ' overflow ' + width,
      )
    }
  }
  await btn('新建任务')
  await input('任务名称').fill('窄屏日历测试')
  await save()
  assert.ok((await read()).rows.some((x) => x.title === '窄屏日历测试'))
  await btn('打开导航')
  await nav('设置')
  const backup = (await read()).backups.find((x) => x.startsWith('manual-'))
  await p.locator('main select').first().selectOption(backup)
  p.once('dialog', async (d) => d.accept('恢复'))
  const restored = p.waitForEvent('load')
  await btn('恢复所选备份')
  await restored
  assert.ok(!(await read()).rows.some((x) => x.title === '窄屏日历测试'))
  assert.ok((await read()).rows.some((x) => x.title === '测试中文输入'))
  assert.deepEqual(errors, [])
  console.log(
    '通过 · 项目、目标、任务、资料、问题、复盘、记录、日记隔离、搜索、报告下载、备份、四种屏宽和手机月历',
  )
} finally {
  await browser?.close()
  if (child.exitCode === null) {
    child.kill()
    await once(child, 'exit').catch(() => {})
  }
  rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 })
}
