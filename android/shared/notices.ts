import { alerts, day, shift, type Row } from './model.ts'
export function notices(rows: Row[], today = day()) {
  const result = [...alerts(rows, today)].map((r) => ({
    r,
    text: r.kind === 'task' ? '任务到期' : '报名提醒',
  }))
  for (const r of rows) {
    if (r.meta.复习日期 && r.meta.复习日期 <= today) result.push({ r, text: '复习提醒' })
    if (
      (r.kind === 'project' || r.kind === 'goal') &&
      r.status === '进行中' &&
      r.due &&
      r.due <= shift(today, 3)
    )
      result.push({ r, text: '项目或目标临近截止' })
    if (r.kind === 'goal' && r.points.some((p) => !p.done) && r.due && r.due <= shift(today, 3))
      result.push({ r, text: '里程碑待核对' })
    if ((r.group === '重要日程' && r.date === today) || r.meta.活动日期 === today)
      result.push({ r, text: '今日日程' })
    if (day(new Date(r.updated)) === today) {
      if (r.kind === 'report' && !r.confirmed) result.push({ r, text: '报告草稿' })
      if (r.group === '智能简报') result.push({ r, text: '今日简报' })
      if (r.kind === 'opportunity' && r.meta.采集时间 && r.meta.阅读状态 !== '忽略')
        result.push({ r, text: '雷达更新' })
    }
  }
  return result
}
export function quiet(clock: string, from: string, to: string) {
  return from < to ? clock >= from && clock < to : clock >= from || clock < to
}
