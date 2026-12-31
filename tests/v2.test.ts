import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, existsSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { Store } from '../server/store.ts'
import { day, defaults, shift } from '../shared/model.ts'
import { scheduled } from '../server/jobs.ts'
import { ingest, parseSource } from '../server/radar.ts'
import { publicAddress, publicText } from '../server/public.ts'
import { compose } from '../server/report.ts'
import { chat } from '../server/mentor.ts'
import { calendar, readCalendar, upload } from '../server/integrations.ts'
import { matchJobs, recommend, digest, allowed } from '../shared/insights.ts'
import { fields } from '../shared/model.ts'
import { randomUUID } from 'node:crypto'
const dirs: string[] = [],
  stores: Store[] = []
const dir = () => {
  const p = mkdtempSync(join(tmpdir(), 'growth-check-'))
  dirs.push(p)
  return p
}
function make(p = dir()) {
  const db = new Store(p)
  stores.push(db)
  return db
}
afterEach(() => {
  for (const db of stores.splice(0)) db.db.close()
  for (const p of dirs.splice(0)) rmSync(p, { recursive: true, force: true, maxRetries: 3 })
})
test('旧版数据库原样读取，自动迁移前备份及跨版本恢复', () => {
  const path = dir(),
    db = new DatabaseSync(join(path, 'workspace.sqlite'))
  db.exec(
    'CREATE TABLE records(id TEXT PRIMARY KEY, content TEXT);CREATE TABLE journals(id TEXT PRIMARY KEY, content TEXT);CREATE TABLE config(id INTEGER PRIMARY KEY, content TEXT);PRAGMA user_version=1;',
  )
  const old = {
    ...fields.parse({ kind: 'project', title: '原项目' }),
    id: randomUUID(),
    updated: new Date().toISOString(),
    deleted: '',
  }
  const raw = JSON.stringify(old, (k, v) =>
    ['meta', 'links', 'history', 'attachments'].includes(k) ? undefined : v,
  )
  db.prepare('INSERT INTO records VALUES(?,?)').run(old.id, raw)
  db.close()
  const s = make(path)
  assert.equal(s.db.prepare('SELECT content FROM records').get()?.content, raw)
  assert.equal(s.rows()[0].title, '原项目')
  assert.ok(existsSync(join(path, 'backups', s.list()[0])))
  s.transaction(() => s.restore(s.list()[0]))
  assert.equal(s.rows()[0].id, old.id)
})
test('隔离私密数据、来源与回收，保留历史', async () => {
  const s = make()
  const diary = s.save({ kind: 'diary', title: '秘密', body: '私人', date: day() })
  const person = s.save({
    kind: 'entry',
    group: '人物与团队',
    title: '联系',
    meta: { 私人联系方式: '禁止发出' },
  })
  const record = s.save({
    kind: 'study',
    date: day(),
    title: '仅个人',
    body: '个人内容',
    meta: { 隐私: '仅本人' },
  })
  assert.equal(s.rows().filter(allowed).length, 0)
  for (const r of [diary, person, record])
    await assert.rejects(() => chat(s, { mode: '导师', question: '查询', ids: [r.id] }))
  const report = s.save(compose(s.rows(), { group: '月报', date: day(), due: day() }), undefined, true)
  assert.doesNotMatch(report.body, /私人|联系|个人内容/)
  const changed = s.save({ ...report, body: '修改后' })
  assert.equal(changed.history[0].body, report.body)
  assert.ok(s.save(changed, true).deleted)
})
test('周期任务多次运行、跨期补生成、临期归档与模板', () => {
  const db = make()
  db.configure({
    ...defaults,
    v2: { 月报: '2026-05-01', 季度报告: '2026-05-01', 报告模板: '标题 {标题} {正文}' },
  })
  db.save({ kind: 'opportunity', title: '结束', due: '2026-06-18' })
  scheduled(db, new Date('2026-06-29T05:00Z'))
  for (let n = 0; n < 2; n++) scheduled(db, new Date('2026-07-01T06:00Z'))
  assert.equal(db.rows().filter((x) => x.group === '智能简报').length, 3)
  assert.equal(db.rows().filter((x) => x.kind === 'report').length, 2)
  assert.ok(
    db
      .rows()
      .find((x) => x.kind === 'report')
      ?.body.startsWith('标题'),
  )
  assert.equal(db.rows().find((x) => x.kind === 'opportunity')?.status, '归档')
})
test('RSS、Atom、公开页面、跨源去重、来源错误与网络限制', async () => {
  const db = make()
  const src = db.save({ kind: 'entry', group: '信息源', title: '本地测试', url: 'https://example.com' })
  const items = parseSource(
    '<rss><channel><item><title>相机标定课程与视觉检测实验</title><link>https://example.com/a</link></item></channel></rss>',
    'https://example.com',
    'RSS / Atom',
  )
  const atom = parseSource(
    '<feed><entry><title>相机标定课程与视觉检测实验</title><link href="https://example.org/b" /></entry></feed>',
    'https://example.org',
    'RSS / Atom',
  )
  assert.equal(ingest(db, src, items), 1)
  assert.equal(ingest(db, src, atom), 0)
  assert.match(db.rows().find((x) => x.kind === 'opportunity')!.meta.证据来源, /example.org/)
  assert.throws(() => parseSource('<html/>', 'https://example.com', '网页'))
  for (const host of [
    '127.0.0.1',
    '::1',
    '10.0.0.8',
    '::ffff:192.168.1.1',
    '169.254.169.254',
    'fe80::1',
  ])
    assert.equal(publicAddress(host), false)
  await assert.rejects(() => publicText('https://localhost'))
  await assert.rejects(() => publicText('https://127.0.0.1:3210'))
})
test('自定义技能与前置环、岗位样本、预算和推荐', () => {
  const db = make()
  const s = db.save({ kind: 'entry', group: '能力地图', title: 'OpenCV' })
  assert.throws(() => db.save({ ...s, meta: { 当前等级: 'L3' } }))
  const a = db.save({ kind: 'entry', group: '能力地图', title: '标定', meta: { 前置: s.id } })
  assert.throws(() => db.save({ ...s, meta: { 前置: a.id } }))
  const job = db.save({ kind: 'entry', group: '职业规划', title: '视觉', meta: { 硬性要求: 'OpenCV' } })
  assert.equal(matchJobs(job, db.rows())[0].state, '尚未掌握')
  db.save({ kind: 'opportunity', title: 'OpenCV 新版本' })
  db.save({ kind: 'task', title: '学习', due: day(), meta: { 预计分钟: '150' } })
  assert.match(recommend(db.rows(), defaults)[0].reason, /OpenCV/)
  assert.match(digest(db.rows(), defaults).body!, /超出 30/)
})
test('ICS 日期与中文、附件校验和恢复', async () => {
  const db = make()
  db.save({ kind: 'task', title: '中文同步', due: shift(day(), 1) })
  const event = readCalendar(calendar(db.rows()))[0]
  assert.equal(event.title, '中文同步')
  assert.equal(event.date, shift(day(), 1))
  const data = Buffer.from('测试文本').toString('base64')
  await assert.rejects(() => upload(db, { data, name: 'x.png', ocr: false }))
  const file = await upload(db, { data, name: '笔记.txt', ocr: false })
  const r = db.save({ kind: 'entry', group: '知识库', title: '知识', attachments: [file] })
  const name = db.backup()
  db.transaction(() => db.restore(name))
  assert.equal(db.rows()[0].attachments[0].id, r.attachments[0].id)
  assert.equal(db.db.prepare('SELECT payload FROM files').get()?.payload, data)
})
test('无模型、本机错误、预算保护', async () => {
  const db = make()
  delete process.env.AI_URL
  const body = { mode: '导师', question: '怎么做', ids: [] }
  assert.equal((await chat(db, body)).ai, false)
  const srv = createServer((_, r) => r.writeHead(500).end()).listen(0, '127.0.0.1')
  await once(srv, 'listening')
  try {
    const addr = srv.address()
    assert.ok(addr && typeof addr !== 'string')
    process.env.AI_URL = 'http://127.0.0.1:' + addr.port
    process.env.AI_MODEL = 'test'
    process.env.AI_MONTHLY_CALLS = '1'
    await assert.rejects(() => chat(db, body), /模型连接失败/)
    await assert.rejects(() => chat(db, body), /上限/)
  } finally {
    srv.close()
  }
})
