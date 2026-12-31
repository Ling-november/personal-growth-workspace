import { allowed, dateOf } from '../shared/insights.ts'
import { reports } from '../shared/modules.ts'
import { z } from 'zod'
import { day, monday, shift, shTime, active, type Row } from '../shared/model.ts'
import { Store, ensure } from './store.ts'
const query = z.object({
  group: z.enum(reports),
  date: z.iso.date(),
  due: z.iso.date(),
  project: z.string().default(''),
})
export function compose(rows: Row[], input: unknown, template = '') {
  const q = query.parse(input)
  ensure(q.date <= q.due, '开始日期不能晚于结束日期')
  const inRange = (v: string) => v >= q.date && v <= q.due
  const data = rows.filter((x) => active(x) && allowed(x) && (!q.project || x.project === q.project))
  const study = data
    .filter((x) => x.kind === 'study' && inRange(x.date))
    .sort((a, b) => a.date.localeCompare(b.date))
  const done = data.filter((x) => x.kind === 'task' && inRange(x.done))
  const plan = data.filter(
    (x) =>
      x.kind === 'task' &&
      !x.done &&
      (inRange(x.focus) || inRange(x.due) || study.some((s) => s.task === x.id)),
  )
  const project = (x: Row) =>
    rows.find((y) => y.id === x.project && y.kind === 'project' && allowed(y))?.title
  const refs: string[] = []
  function list(items: Row[], dateKey: 'done' | 'date' | 'due') {
    return (
      items
        .map((x) => {
          refs.push(x.id)
          return (
            '[' +
            refs.length +
            '] ' +
            (x[dateKey] || '未定日期') +
            (project(x) ? ' · ' + project(x) : '') +
            '　' +
            (x.kind === 'study' ? x.body : x.title)
          )
        })
        .join('\n') || '本期暂无相关记录。'
    )
  }
  const title = q.group
  let body = [
    q.date + (q.date === q.due ? '' : ' 至 ' + q.due),
    '第一点，已完成的任务\n' + list(done, 'done'),
    '第二点，学习记录原文\n' + list(study, 'date'),
    '第三点，待完成与计划事项\n' + list(plan, 'due'),
  ].join('\n\n')
  const extras = data.filter(
    (x) =>
      (x.kind === 'entry' && x.meta.报告 === '允许' && inRange(dateOf(x))) ||
      (x.kind === 'opportunity' && x.meta.报告 === '允许' && inRange(dateOf(x))),
  )
  const github = extras.filter((x) => x.group === 'GitHub动态')
  if (github.length) body += '\n\n第四点，代码仓库活动\n' + list(github, 'date')
  if (q.group !== 'RM 战队周报' && q.group !== '个人日报') {
    const total = study.reduce((n, x) => n + Number(x.meta.实际分钟 || 0), 0)
    body +=
      '\n\n学习时间与任务变化\n已登记 ' +
      total +
      ' 分钟，完成任务 ' +
      done.length +
      ' 项，待办 ' +
      plan.length +
      ' 项。'
    for (const r of extras.filter((x) => x.group !== 'GitHub动态')) {
      refs.push(r.id)
      body +=
        '\n\n[' +
        refs.length +
        '] ' +
        (r.group || '机会') +
        ' · ' +
        r.title +
        '\n' +
        r.body.slice(0, 1200)
    }
    const projects = rows.filter(
      (x) =>
        allowed(x) &&
        x.kind === 'project' &&
        (!q.project || x.id === q.project) &&
        done.some((t) => t.project === x.id),
    )
    body +=
      '\n\n项目进展\n' +
      (projects
        .map((x) => x.title + ' · 本期完成 ' + done.filter((t) => t.project === x.id).length + ' 项任务')
        .join('\n') || '暂无已完成的关联任务。')
    const previous = shift(q.date, -1 - Math.round((Date.parse(q.due) - Date.parse(q.date)) / 86400000))
    const n = data.filter((x) => x.kind === 'task' && x.done >= previous && x.done < q.date).length
    body +=
      '\n\n与前一等长区间相比，已完成任务数变化 ' +
      (done.length - n) +
      ' 项。\n下一阶段建议\n' +
      (plan.length ? '先核对未完成任务的阻碍与优先级。' : '选择一个已完成事项，补充可复用的验证证据。')
  }
  if (template && q.group !== 'RM 战队周报')
    body =
      template
        .replaceAll('{标题}', title)
        .replaceAll('{日期}', q.due)
        .replaceAll('{正文}', () => body) + (template.includes('{正文}') ? '' : '\n' + body)
  return { ...q, kind: 'report' as const, title, body, refs }
}
export function tick(store: Store, now = new Date()) {
  store.transaction(() => {
    const today = day(now)
    if (!store.list().includes('auto-' + today + '.backup')) store.backup('auto', today)
    const s = store.settings(),
      rows = store.rows()
    const seen = new Set(rows.map((r) => r.period))
    let changed = false
    for (const weekly of [false, true]) {
      const key = weekly ? 'fromWeekly' : 'fromDaily',
        time = weekly ? s.weeklyTime : s.dailyTime
      if (!(weekly ? s.weekly : s.daily) || !s[key]) continue
      let end = weekly ? shift(monday(s[key]), 6) : s[key]
      for (let i = 0; i < 120 && (end < today || (end === today && shTime(now) >= time)); i++) {
        const period = (weekly ? 'week' : 'day') + end
        if (!seen.has(period)) {
          const draft = compose(
            rows,
            {
              group: weekly ? 'RM 战队周报' : '个人日报',
              date: weekly ? shift(end, -6) : end,
              due: end,
            },
            s.v2.报告模板,
          )
          store.save({ ...draft, period }, undefined, true, now)
          seen.add(period)
        }
        changed = true
        s[key] = shift(end, 1)
        end = shift(end, weekly ? 7 : 1)
      }
    }
    if (changed) store.config(s)
  })
}
