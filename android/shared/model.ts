import { z } from 'zod'

export const kinds = [
  'project',
  'goal',
  'task',
  'study',
  'item',
  'opportunity',
  'report',
  'entry',
  'diary',
] as const
export type Kind = (typeof kinds)[number]
export const labels: Record<Kind, string> = {
  project: '项目',
  goal: '目标',
  task: '任务',
  study: '学习记录',
  item: '项目条目',
  opportunity: '机会',
  report: '报告',
  diary: '私人日记',
  entry: '条目',
}
export const dates = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
export const day = (time = new Date()) => dates.format(time)
export function shift(d: string, n: number) {
  return new Date(Date.parse(d + 'T00:00Z') + n * 86400000).toISOString().slice(0, 10)
}
export const monday = (d: string) => shift(d, -((new Date(d).getUTCDay() + 6) % 7))
export const todayText = (d: string) =>
  d.replace(/^(\d+)-0?(\d+)-0?(\d+)$/, '$1年$2月$3日') +
  '  星期' +
  '日一二三四五六'[new Date(d).getUTCDay()]
export const shTime = (time = new Date()) =>
  new Date(time.getTime() + 8 * 3600000).toISOString().slice(11, 16)
const date = z.union([z.literal(''), z.iso.date()]).default('')
const str = z.string().max(2000).default('')
const id = z.union([z.literal(''), z.uuid()]).default('')
const flag = z.boolean().default(false)
export const fields = z.object({
  kind: z.enum(kinds),
  meta: z.record(z.string().max(80), z.string().max(80000)).default({}),
  links: z.array(z.uuid()).max(300).default([]),
  attachments: z
    .array(z.object({ id: z.uuid(), name: z.string().max(180) }))
    .max(24)
    .default([]),
  history: z
    .array(
      z.object({
        at: z.string(),
        title: z.string(),
        body: z.string(),
        meta: z.record(z.string(), z.string()),
      }),
    )
    .default([]),
  title: z.string().trim().min(1).max(160),
  body: z.string().max(100000).default(''),
  project: id,
  goal: id,
  task: id,
  parent: id,
  date,
  due: date,
  focus: date,
  done: date,
  group: z.string().max(40).default(''),
  priority: z.enum(['高', '中', '低']).default('中'),
  status: z.enum(['进行中', '暂停', '已完成', '归档', '放弃']).default('进行中'),
  criteria: str,
  role: str,
  stack: str,
  source: str,
  url: str.refine((v) => !v || (/^https?:\/\//i.test(v) && URL.canParse(v))),
  starred: flag,
  remind: z.int().min(-1).max(365).default(-1),
  points: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(120),
        weight: z.number().positive().max(10000),
        done: z.boolean(),
      }),
    )
    .max(200)
    .default([]),
  confirmed: flag,
  refs: z.array(z.uuid()).default([]),
  period: z.string().max(60).default(''),
})
export const schema = fields.extend({
  id: z.uuid(),
  updated: z.iso.datetime(),
  deleted: z.string().max(30),
})
export type Row = z.infer<typeof schema>
export type Draft = Partial<Row> & { kind: Kind; quick?: boolean }
// 用已有的暂停状态和附加字段区分未启动的项目，保持 Windows V2 备份兼容。
export function projectStatus(d: Draft) {
  return d.kind === 'project' && d.status === '暂停' && d.meta?.未开始 === '是'
    ? '未开始'
    : d.status || '进行中'
}
export function setProjectStatus(d: Draft, value: string): Partial<Row> {
  const meta = { ...d.meta }
  if (value === '未开始') meta.未开始 = '是'
  else delete meta.未开始
  return { status: value === '未开始' ? '暂停' : fields.shape.status.parse(value), meta }
}
export const widgets = ['今日任务', '快速记录', '进行中的项目', '目标进度', '关注机会']
export const settingsSchema = z.object({
  v2: z.record(z.string().max(120), z.string().max(30000)).default({}),
  daily: z.boolean(),
  weekly: z.boolean(),
  dailyTime: z.iso.time({ precision: -1 }),
  weeklyTime: z.iso.time({ precision: -1 }),
  order: z
    .array(z.enum(widgets))
    .refine((a) => a.length === widgets.length && new Set(a).size === widgets.length),
  hidden: z.array(z.enum(widgets)),
  filename: z.string().max(100),
  fromDaily: date,
  fromWeekly: date,
})
export type Settings = z.infer<typeof settingsSchema>
export const defaults: Settings = {
  v2: {},
  daily: false,
  weekly: false,
  dailyTime: '22:00',
  weeklyTime: '21:00',
  order: widgets,
  hidden: [],
  filename: '{日期}{标题}',
  fromDaily: '',
  fromWeekly: '',
}
export function descendants(rows: Row[], root: string) {
  const ids = new Set([root])
  for (let n = 0; n !== ids.size;) {
    n = ids.size
    for (const r of rows) if (r.kind === 'goal' && ids.has(r.parent) && !r.deleted) ids.add(r.id)
  }
  return ids
}
export function progress(rows: Row[], owner: Row) {
  const tree = owner.kind === 'goal' ? descendants(rows, owner.id) : null
  let done = 0,
    total = 0
  for (const x of rows) {
    if (x.deleted) continue
    if (x.kind === 'task' && (tree ? tree.has(x.goal) : x.project === owner.id)) {
      total++
      if (x.done) done++
    }
    if (tree?.has(x.id))
      for (const p of x.points) {
        total += p.weight
        if (p.done) done += p.weight
      }
  }
  return {
    done: +done.toFixed(3),
    total: +total.toFixed(3),
    pct: total ? Math.round((done * 100) / total) : 0,
  }
}
export const active = (r: Row) => !r.deleted
export const pending = (r: Row) => active(r) && r.kind === 'task' && !r.done
export const important = (r: Row, t: string) =>
  r.kind === 'task' && (r.due === t || r.focus === t || r.done === t)
export const soon = (r: Row, t: string) => pending(r) && r.due >= t && r.due <= shift(t, 6)
export const alerts = (rows: Row[], t: string) =>
  rows.filter(
    (r) =>
      active(r) &&
      ((pending(r) && r.due && r.due <= t) ||
        (r.kind === 'opportunity' && r.remind >= 0 && r.due >= t && r.due <= shift(t, r.remind))),
  )
