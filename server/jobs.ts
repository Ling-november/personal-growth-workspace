import { Store, Invalid, ensure } from './store.ts'
import { active, day, monday, shift, shTime, type Row } from '../shared/model.ts'
import { digest, challenge } from '../shared/insights.ts'
import { notices, quiet } from '../shared/notices.ts'
import { reports } from '../shared/modules.ts'
import { compose, tick } from './report.ts'
import { log, refreshSource } from './radar.ts'
export function range(group: string, d: string) {
  if (group.includes('周报')) return monday(d)
  if (group === '月报') return d.slice(0, 8) + '01'
  const m = Number(d.slice(5, 7)),
    step = group === '季度报告' ? 3 : group === '学期总结' ? 6 : 12
  return d.slice(0, 5) + String(Math.floor((m - 1) / step) * step + 1).padStart(2, '0') + '-01'
}
export function scheduled(db: Store, now = new Date()) {
  const today = day(now),
    time = shTime(now),
    prefs = db.settings(),
    s = prefs.v2
  const count = db.rows().length,
    backup = !db.list().includes('auto-' + today + '.backup')
  tick(db, now)
  db.transaction(() => {
    const rows = db.rows(),
      items = rows.filter(active)
    if (backup) log(db, '自动备份', '每日完整副本已写入')
    if (rows.length > count) log(db, '日报与战队周报', '新增 ' + (rows.length - count) + ' 份草稿')
    const periods = new Set(rows.map((r) => r.period))
    for (const r of items) {
      if (r.group === '智能简报') periods.add('digest' + r.date)
      if (r.group === '探索挑战') periods.add('challenge' + r.date)
    }
    const start = db.runtime('cursor') || today
    const end = time >= (s.简报时间 || '07:30') ? today : shift(today, -1)
    let last = start
    for (let d = start, n = 0; d <= today && n < 40; d = shift(d, 1), n++) {
      last = d
      const write = (period: string, draft: Parameters<typeof db.save>[0]) => {
        if (periods.has(period)) return
        db.save({ ...draft, period }, undefined, true, now)
        log(db, draft.title || '生成草稿', '已生成 ' + d)
        periods.add(period)
      }
      if (d <= end && s.每日简报 !== '关闭' && !periods.has('digest' + d))
        write(
          'digest' + d,
          digest(
            items.filter((x) => x.kind !== 'entry' || !x.date || x.date <= d),
            prefs,
            d,
          ),
        )
      if (
        d === today &&
        s.每周挑战 !== '关闭' &&
        Number(s.每周探索分钟 || 60) > 0 &&
        !periods.has('challenge' + monday(d))
      )
        write('challenge' + monday(d), challenge(items, prefs, d))
      for (const group of reports.slice(2)) {
        if (
          !s[group] ||
          s[group] > d ||
          range(group, d) === range(group, shift(d, 1)) ||
          (d === today && time < (s.报告时间 || '22:00')) ||
          periods.has(group + d)
        )
          continue
        write(group + d, compose(items, { group, date: range(group, d), due: d }, s.报告模板))
      }
    }
    db.put('cursor', last)
    for (const x of items.filter(
      (r) =>
        r.kind === 'opportunity' &&
        r.status !== '归档' &&
        (r.meta.活动日期 || r.due) &&
        (r.meta.活动日期 || r.due) < today,
    ))
      db.save({ ...x, status: '归档' })
    db.put('lastTick', now.toISOString())
  })
}
export async function channel(which: string, text: string) {
  if (which === 'Webhook') {
    const url = process.env.NOTIFY_WEBHOOK
    ensure(url && new URL(url).protocol === 'https:', '请在服务端配置 HTTPS Webhook')
    const r = await fetch(url, {
      method: 'POST',
      redirect: 'error',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(15000),
    })
    ensure(r.ok, 'Webhook 未确认接收')
  } else {
    ensure(
      process.env.SMTP_HOST &&
        process.env.SMTP_USER &&
        process.env.SMTP_PASSWORD &&
        process.env.NOTIFY_TO,
      '请配置邮件服务',
    )
    const nodemailer = await import('nodemailer')
    const mail = nodemailer.default.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: (process.env.SMTP_PORT || '465') === '465',
      requireTLS: true,
      connectionTimeout: 15000,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
    })
    await mail.sendMail({
      from: process.env.SMTP_USER,
      to: process.env.NOTIFY_TO,
      subject: '成长工作台提醒',
      text,
    })
  }
}
export async function background(db: Store) {
  const prefs = db.settings().v2,
    t = day(),
    clock = shTime()
  const rows = db.rows().filter(active)
  const due = rows.filter(
    (x) =>
      x.group === '信息源' &&
      x.meta.启用 === '是' &&
      (!x.meta.上次采集 ||
        Date.now() - Date.parse(x.meta.上次采集) >
          (x.meta.最近错误 ? 15 * 60000 : Math.max(1, Number(x.meta.刷新间隔小时 || 24)) * 3600000)),
  )
  for (const src of due.slice(0, 3))
    try {
      await refreshSource(db, src.id)
    } catch {
      /* 状态已由来源写入 */
    }
  if (quiet(clock, prefs.免打扰开始 || '22:30', prefs.免打扰结束 || '07:00')) return
  const messages = notices(rows, t)
  for (const key of ['Webhook', '邮件']) {
    if (prefs[key] !== '开启' || !messages.length) continue
    const fingerprint =
      t +
      messages
        .map((x) => x.r.id + x.text)
        .sort()
        .join()
    if (
      db.runtime('sent' + key) === fingerprint ||
      Date.now() - Number(db.runtime('last' + key)) <
        60000 * Math.max(15, Number(prefs.通知间隔分钟 || 60))
    )
      continue
    db.put('last' + key, String(Date.now()))
    try {
      await channel(key, '成长工作台有 ' + messages.length + ' 条提醒，请打开工作台查看。')
      db.put('sent' + key, fingerprint)
      log(db, key, '已发送提醒数量')
    } catch (e) {
      log(db, key, e instanceof Invalid ? e.message : '连接失败，下个间隔重试', false)
    }
  }
}
export function calendarDraft(r: Row) {
  return {
    kind: 'entry' as const,
    group: '重要日程',
    title: r.title,
    date: r.meta.活动日期 || r.due || day(),
    links: [r.id],
  }
}
