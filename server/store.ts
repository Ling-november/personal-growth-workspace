import { sharedData } from './shared-data.ts'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID, createHash } from 'node:crypto'
import { mkdirSync, writeFileSync, readFileSync, readdirSync, renameSync, unlinkSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { privateModules } from '../shared/modules.ts'
import { z } from 'zod'
import {
  schema,
  fields,
  settingsSchema,
  defaults,
  day,
  descendants,
  type Draft,
  type Row,
  type Settings,
} from '../shared/model.ts'

export class Invalid extends Error {}
export function ensure(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Invalid(message)
}
const backupSchema = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  files: z
    .array(z.object({ id: z.uuid(), name: z.string(), payload: z.string(), mime: z.string() }))
    .default([]),
  runtime: z.array(z.object({ key: z.string(), value: z.string() })).default([]),
  rows: z.array(schema),
  journals: z.array(schema),
  settings: settingsSchema,
})
const digest = (s: string) => createHash('sha256').update(s).digest('hex')
function validate(r: Row, rows: Row[]) {
  if (r.kind === 'diary') {
    ensure(r.date && r.body.trim(), '请填写日记日期和内容')
    return
  }
  if (r.group === '重要日程' && r.meta.开始时间 && r.meta.结束时间)
    ensure(r.meta.开始时间 < r.meta.结束时间, '同一天的日程结束时间需晚于开始时间')
  const linked = (id: string, kind: string) => {
    const p = rows.find((x) => x.id === id && x.kind === kind)
    ensure(p && (!p.deleted || r.deleted), '请先恢复或重新选择关联记录')
    return p
  }
  if (r.kind === 'entry' && r.group === '能力地图') {
    const walk = (id: string, seen: Set<string>) => {
      ensure(id !== r.id, '技能前置关系不能成环')
      if (seen.has(id)) return
      seen.add(id)
      const v = rows.find((x) => x.id === id && x.group === '能力地图')
      if (v) for (const p of (v.meta.前置 || '').split(',').filter(Boolean)) walk(p, seen)
    }
    for (const k of (r.meta.前置 || '').split(',').filter(Boolean)) walk(k, new Set())
  }
  if (r.project) linked(r.project, 'project')
  for (const key of ['goal', 'task', 'parent'] as const) {
    if (!r[key]) continue
    const other = linked(r[key], key === 'task' ? 'task' : 'goal')
    ensure(other.project === r.project, '关联记录必须属于同一项目，请先调整关联关系')
  }
  if (r.parent) ensure(!descendants(rows, r.id).has(r.parent), '目标不能循环关联')
  if (r.kind === 'item') ensure(r.project, '请选择所属项目')
  if (r.kind === 'study') ensure(r.date && r.body.trim(), '请填写学习日期和内容')
  if (r.kind === 'opportunity' && r.remind >= 0) ensure(r.due, '开启提醒前请选择截止日期')
  if (r.kind === 'goal' && r.date && r.due) ensure(r.date <= r.due, '开始时间应早于截止时间')
  if (r.kind === 'report') ensure(r.date && r.due && r.date <= r.due, '报告日期范围无效')
  if (!r.deleted && r.focus && r.kind === 'task')
    ensure(
      rows.filter((x) => !x.deleted && x.kind === 'task' && x.focus === r.focus).length <= 3,
      '每天最多选择三件重点',
    )
}
export class Store {
  db: DatabaseSync
  dir: string
  shared: boolean
  constructor(dir?: string) {
    const id = dir === undefined ? process.env.GROWTH_SHARED_ID : ''
    const location = dir ?? (process.env.GROWTH_DATA || 'data')
    this.shared = !!id
    this.dir = resolve(id ? sharedData(id, location, process.env.GROWTH_VOLUME) : location)
    mkdirSync(join(this.dir, 'backups'), { recursive: true, mode: 0o700 })
    this.db = new DatabaseSync(join(this.dir, 'workspace.sqlite'))
    this.db.exec('PRAGMA busy_timeout=5000;')
    if (this.shared) {
      ensure(this.db.prepare('PRAGMA user_version').get()?.user_version === 2, '共享数据库版本不匹配')
      ensure(this.db.prepare('PRAGMA quick_check').get()?.quick_check === 'ok', '共享数据库检查失败')
      ensure(this.db.prepare('PRAGMA journal_mode=DELETE').get()?.journal_mode === 'delete',
        '无法启用双系统事务日志')
      this.db.exec('PRAGMA synchronous=EXTRA;')
    } else this.db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
    const version = this.db.prepare('PRAGMA user_version').get()!.user_version
    ensure(Number(version) <= 2, '数据库版本过高，请升级程序')
    if (!version)
      this.db.exec(`BEGIN IMMEDIATE;
   CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY, content TEXT NOT NULL CHECK(json_valid(content)));
   CREATE UNIQUE INDEX IF NOT EXISTS period_key ON records(json_extract(content,'$.period')) WHERE json_extract(content,'$.period')<>'';
   CREATE TABLE IF NOT EXISTS journals(id TEXT PRIMARY KEY,content TEXT NOT NULL CHECK(json_valid(content)));
   CREATE TABLE IF NOT EXISTS config(id INTEGER PRIMARY KEY, content TEXT NOT NULL);
   PRAGMA user_version=1; COMMIT;`)
    if (Number(version) < 2)
      this.transaction(() => {
        if (Number(version) === 1) this.backup('before')
        this.db.exec(
          'CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,name TEXT,mime TEXT,payload TEXT); CREATE TABLE IF NOT EXISTS runtime(key TEXT PRIMARY KEY,value TEXT); PRAGMA user_version=2;',
        )
      })
  }
  runtime(key: string) {
    return String(this.db.prepare('SELECT value FROM runtime WHERE key=?').get(key)?.value || '')
  }
  put(key: string, value: string) {
    this.db.prepare('INSERT OR REPLACE INTO runtime VALUES (?,?)').run(key, value)
  }
  transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const result = fn()
      this.db.exec('COMMIT')
      return result
    } catch (e) {
      this.db.exec('ROLLBACK')
      throw e
    }
  }
  rows(privateOnly = false): Row[] {
    const data = this.db
      .prepare(
        'SELECT content FROM ' +
          (privateOnly ? 'journals' : 'records') +
          " ORDER BY json_extract(content,'$.updated') DESC, rowid DESC",
      )
      .all()
    return data
      .map(
        (x) =>
          ({
            meta: {},
            links: [],
            attachments: [],
            history: [],
            ...JSON.parse(String(x.content)),
          }) as Row,
      )
      .filter((x) => (x.kind === 'diary') === privateOnly)
  }
  settings(): Settings {
    const x = this.db.prepare('SELECT content FROM config WHERE id=1').get()
    return x ? settingsSchema.parse(JSON.parse(String(x.content))) : defaults
  }
  config(s: Settings) {
    this.db
      .prepare('INSERT OR REPLACE INTO config VALUES(1,?)')
      .run(JSON.stringify(settingsSchema.parse(s)))
  }
  configure(input: Settings, now = day()) {
    const s = settingsSchema.parse(input),
      old = this.settings()
    this.config({
      ...s,
      fromDaily: s.daily ? old.fromDaily || now : '',
      fromWeekly: s.weekly ? old.fromWeekly || now : '',
    })
  }
  write(r: Row) {
    this.db
      .prepare(
        'INSERT OR REPLACE INTO ' + (r.kind === 'diary' ? 'journals' : 'records') + ' VALUES(?,?)',
      )
      .run(r.id, JSON.stringify(r))
  }
  save(d: Draft, trash?: boolean, internal = false, now = new Date()) {
    const priv = d.kind === 'diary',
      rows = this.rows(priv),
      prev = rows.find((x) => x.id === d.id)
    ensure(!d.id || (prev && prev.kind === d.kind), '记录不存在')
    ensure(!prev || prev.updated === d.updated, '记录已更新，请刷新页面后再试')
    ensure(!prev?.deleted || trash === false, '请先从回收站恢复')
    ensure(trash === undefined || prev, '操作无效')
    const data = fields.parse(trash === undefined ? d : prev)
    ensure(data.kind !== 'report' || internal || prev, '请从真实记录生成报告')
    const row: Row = {
      ...data,
      id: prev?.id || randomUUID(),
      updated: now.toISOString(),
      deleted: trash ? now.toISOString() : '',
      done: data.kind === 'task' && data.done ? prev?.done || day(now) : '',
      focus: data.kind === 'task' ? data.focus : '',
      refs: internal ? data.refs : prev?.refs || [],
      period: internal ? data.period : prev?.period || '',
    }
    row.history = prev?.history || []
    if (
      prev &&
      trash === undefined &&
      (prev.kind === 'report' || prev.group === '思考实验室') &&
      (prev.body !== row.body ||
        prev.title !== row.title ||
        JSON.stringify(prev.meta) !== JSON.stringify(row.meta))
    )
      row.history = [
        { at: prev.updated, title: prev.title, body: prev.body, meta: prev.meta },
        ...row.history,
      ].slice(0, 30)
    if (prev && prev.kind === 'entry') ensure(prev.group === row.group, '不允许更改记录分区')
    if (row.kind === 'entry' && privateModules.includes(row.group)) row.meta.隐私 = '仅本人'
    if (
      row.kind === 'entry' &&
      row.group === '能力地图' &&
      Number(row.meta.当前等级?.[1] || 0) > Number(prev?.meta.当前等级?.[1] || 0)
    )
      ensure(row.meta.掌握证据?.trim() || row.meta.本人确认 === '是', '请填写证据或确认评级')
    if (!trash)
      for (const file of row.attachments)
        ensure(this.db.prepare('SELECT 1 FROM files WHERE id=?').get(file.id), '附件不存在')
    if (row.kind === 'entry' && row.group === '信息源') {
      ensure(row.url.startsWith('https://'), '请填写可公开访问的 HTTPS 地址')
      ensure(Number(row.meta.刷新间隔小时 || 24) >= 1, '更新间隔至少 1 小时')
    }
    const next = [...rows.filter((x) => x.id !== row.id), row]
    if (!trash) validate(row, next)
    for (const ref of next.filter(
      (x) => !x.deleted && [x.project, x.task, x.goal, x.parent].includes(row.id),
    )) {
      ensure(!trash, '仍有关联的「' + ref.title + '」，请先解除关联或移入回收站')
      validate(ref, next)
    }
    this.write(row)
    return row
  }
  list() {
    return readdirSync(join(this.dir, 'backups'))
      .filter((x) => /^(auto|manual|before)-[0-9T-]+\.backup$/.test(x))
      .sort((a, b) => b.slice(b.indexOf('-')).localeCompare(a.slice(a.indexOf('-'))))
  }
  backup(mode: 'auto' | 'manual' | 'before' = 'manual', date = day()) {
    const name = mode + '-' + date + (mode === 'auto' ? '' : 'T' + Date.now()) + '.backup'
    const file = join(this.dir, 'backups', name)
    const upgraded = Number(this.db.prepare('PRAGMA user_version').get()?.user_version) === 2
    const raw = JSON.stringify({
      version: upgraded ? 2 : 1,
      files: upgraded ? this.db.prepare('SELECT * FROM files').all() : [],
      runtime: upgraded
        ? this.db.prepare("SELECT * FROM runtime WHERE key NOT LIKE 'session:%'").all()
        : [],
      rows: this.rows(),
      journals: this.rows(true),
      settings: this.settings(),
    })
    writeFileSync(file + '.tmp', digest(raw) + '\n' + raw, { mode: 0o600, flush: true })
    renameSync(file + '.tmp', file)
    if (mode === 'auto')
      for (const old of this.list()
        .filter((s) => s.startsWith('auto-'))
        .slice(30))
        unlinkSync(join(this.dir, 'backups', old))
    return name
  }
  restore(name: string) {
    ensure(this.list().includes(name), '未找到备份文件')
    const file = readFileSync(join(this.dir, 'backups', name), 'utf8'),
      raw = file.slice(65)
    ensure(digest(raw) === file.slice(0, 64), '备份校验失败，原数据未改动')
    const b = backupSchema.parse(JSON.parse(raw))
    ensure(
      b.rows.every((r) => r.kind !== 'diary') && b.journals.every((r) => r.kind === 'diary'),
      '隐私分区错误',
    )
    const all = [...b.rows, ...b.journals]
    ensure(new Set(all.map((x) => x.id)).size === all.length, '标识重复')
    for (const row of all) if (!row.deleted) validate(row, b.rows)
    this.backup('before')
    this.db.exec('DELETE FROM records;DELETE FROM journals;DELETE FROM config;')
    this.db.exec('DELETE FROM files;DELETE FROM runtime;')
    for (const f of b.files)
      this.db.prepare('INSERT INTO files VALUES (?,?,?,?)').run(f.id, f.name, f.mime, f.payload)
    for (const x of b.runtime) this.put(x.key, x.value)
    for (const r of all.reverse()) this.write(r)
    this.config(b.settings)
  }
}
