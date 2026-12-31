import { test, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, copyFileSync, appendFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Store } from '../server/store.ts'
import { compose, tick } from '../server/report.ts'
import { organize } from '../server/ai.ts'
import { render, font } from '../server/files.ts'
import { day, progress, defaults, shift, alerts } from '../shared/model.ts'

const opened: Store[] = []
function open(dir = mkdtempSync(join(tmpdir(), 'growth-test-'))) {
  const s = new Store(dir)
  opened.push(s)
  return s
}
afterEach(() => {
  for (const s of opened) s.db.close()
  for (const s of opened) rmSync(s.dir, { recursive: true, force: true })
  opened.length = 0
})
const t = day()
test('关联项目和多层目标按权重计算，阻止循环和错误关联', () => {
  const db = open()
  const p = db.save({ kind: 'project', title: '项目一' })
  const root = db.save({ kind: 'goal', title: '总目标', project: p.id })
  const child = db.save({
    kind: 'goal',
    title: '子目标',
    project: p.id,
    parent: root.id,
    points: [{ name: '里程碑', weight: 3, done: true }],
  })
  assert.throws(() => db.save({ ...root, parent: child.id }))
  assert.throws(() => db.save({ kind: 'task', goal: child.id, title: '错误关联' }))
  const a = db.save({ kind: 'task', goal: child.id, project: p.id, title: '验证' })
  assert.equal(progress(db.rows(), root).pct, 75)
  const b = db.save({ ...a, done: t })
  assert.equal(progress(db.rows(), p).pct, 100)
  assert.equal(progress(db.rows(), root).pct, 100)
  const trash = db.save(b, true)
  assert.equal(progress(db.rows(), p).total, 0)
  db.save(trash, false)
  assert.equal(progress(db.rows(), p).done, 1)
  assert.throws(() => db.save(p, true))
})
test('日记隔离、报告日期和完成状态', async () => {
  const db = open()
  const task = db.save({ kind: 'task', title: '等待测试', due: t })
  db.save({ kind: 'task', title: '确实完成', done: t })
  db.save({ kind: 'diary', title: '私人', body: '仅自己可见', date: t })
  db.save({ kind: 'study', title: '原文', body: '今天观察到现象', date: t, task: task.id })
  db.save({ kind: 'study', title: '过去', body: '上月资料', date: shift(t, -30) })
  assert.doesNotMatch(JSON.stringify(db.rows()), /仅自己可见/)
  const r = compose([...db.rows(), ...db.rows(true)], { group: '个人日报', date: t, due: t })
  assert.match(r.body, /观察到现象/)
  assert.doesNotMatch(r.body, /仅自己可见|上月资料/)
  assert.doesNotMatch(r.body.split('第二点')[0], /等待测试/)
  assert.match(r.body.split('第二点')[0], /确实完成/)
  assert.match(r.body.split('第三点')[1], /等待测试/)
  const p = db.save({ kind: 'project', title: '第二个项目' })
  db.save({ kind: 'study', title: '第二项目', body: '仅限第二项目', date: t, project: p.id })
  const separate = compose(db.rows(), { group: 'RM 战队周报', date: t, due: t, project: p.id })
  assert.match(separate.body, /仅限第二项目/)
  assert.doesNotMatch(separate.body, /等待测试|确实完成|观察到现象/)
  await assert.rejects(() => organize({ text: '学习', diary: '禁止' }))
})
test('定时去重、上海日界、启动补生成、不改编辑稿', () => {
  const db = open()
  db.configure({ ...defaults, daily: true, weekly: true }, '2026-01-02')
  const now = new Date('2026-01-04T14:20:00Z')
  tick(db, now)
  assert.equal(db.rows().length, 4)
  const first = db.rows()[0]
  db.save({ ...first, body: '手动修改' })
  tick(db, now)
  assert.equal(db.rows().length, 4)
  assert.ok(db.rows().some((r) => r.body === '手动修改'))
  tick(db, new Date('2026-01-05T16:00:00Z'))
  assert.equal(db.rows().length, 5)
  assert.equal(db.list().length, 2)
})
test('重启、全量恢复到空库及损坏保护', () => {
  const s = open(),
    dest = open()
  s.save({ kind: 'project', title: '原项目' })
  s.save({ kind: 'diary', title: '个人', body: '秘密', date: t })
  const name = s.transaction(() => s.backup())
  s.db.close()
  opened.shift()
  const restart = open(s.dir)
  assert.equal(restart.rows()[0].title, '原项目')
  const path = join(dest.dir, 'backups', name)
  copyFileSync(join(s.dir, 'backups', name), path)
  dest.transaction(() => dest.restore(name))
  assert.deepEqual(dest.rows(), restart.rows())
  assert.deepEqual(dest.rows(true), restart.rows(true))
  appendFileSync(path, '!')
  assert.throws(() => dest.transaction(() => dest.restore(name)))
  assert.equal(dest.rows().length, 1)
})
test('重点上限与截止提醒', () => {
  const s = open()
  for (let i = 0; i < 3; i++) s.save({ kind: 'task', title: '测试' + i, focus: t })
  assert.throws(() => s.save({ kind: 'task', title: '第四项', focus: t }))
  s.save({ kind: 'opportunity', title: '提醒', due: shift(t, 2), remind: 2 })
  assert.equal(alerts(s.rows(), t).length, 1)
})
test('中文报告输出与类型限制', async () => {
  const s = open()
  const r = s.save(
    { ...compose([], { group: 'RM 战队周报', date: t, due: t }), body: '中文记录' },
    undefined,
    true,
  )
  assert.match((await render(r, 'md')).toString(), /中文记录/)
  assert.equal((await render(r, 'docx')).toString('ascii', 0, 2), 'PK')
  if (font()) assert.equal((await render(r, 'pdf')).toString('ascii', 0, 4), '%PDF')
  await assert.rejects(() => render({ ...r, kind: 'diary' }, 'md'))
})
