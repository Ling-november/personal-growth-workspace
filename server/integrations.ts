import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { Store, ensure, Invalid } from './store.ts'
import { day, shift, type Draft, type Row } from '../shared/model.ts'
import { allowed } from '../shared/insights.ts'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import ical, { type VEvent } from 'node-ical'
import { z } from 'zod'

let processing = false
export async function upload(db: Store, input: unknown) {
  const { name, data, ocr } = z
    .object({ name: z.string().min(1).max(160), data: z.string().max(8000000), ocr: z.boolean() })
    .strict()
    .parse(input)
  const buf = Buffer.from(data, 'base64')
  ensure(
    buf.length && buf.length <= 5 * 1024 * 1024 && !/[\/\\\x00-\x1f]/.test(name),
    '文件名或大小无效，最大 5 MB',
  )
  const ext = name.split('.').pop()?.toLowerCase()
  const mime =
    ext === 'png' && buf.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
      ? 'image/png'
      : ['jpg', 'jpeg'].includes(ext || '') && buf.subarray(0, 3).toString('hex') === 'ffd8ff'
        ? 'image/jpeg'
        : ext === 'pdf' && buf.subarray(0, 5).toString() === '%PDF-'
          ? 'application/pdf'
          : ['md', 'txt', 'cpp', 'py', 'log'].includes(ext || '') && !buf.includes(0)
            ? 'text/plain'
            : ''
  ensure(mime, '文件后缀与内容不符，支持 PNG、JPEG、PDF、纯文本或代码')
  ensure(!processing, '正在解析另一个文件')
  let text = ''
  processing = true
  try {
    text = await new Promise<string>((resolve, reject) => {
      const job = spawn(
        process.execPath,
        [
          '--max-old-space-size=300',
          fileURLToPath(new URL('./extract.ts', import.meta.url)),
          mime,
          ocr ? 'yes' : 'no',
          db.dir,
        ],
        {
          windowsHide: true,
          timeout: 60000,
          env: {
            SystemRoot: process.env.SystemRoot,
            PATH: process.env.PATH,
            TEMP: process.env.TEMP,
            TMP: process.env.TMP,
          },
        },
      )
      const parts: Buffer[] = []
      job.stdout.on('data', (b) => parts.push(b))
      job.stderr.resume()
      job.on('error', reject)
      job.stdin.on('error', () => {})
      job.on('close', (code) => {
        if (code !== 0) reject(new Invalid('文件解析失败，请检查内容、图片尺寸或改用纯文本'))
        else
          resolve(
            Buffer.concat(parts).toString().split('--GROWTH-TEXT--').slice(1).join('--GROWTH-TEXT--'),
          )
      })
      job.stdin.end(buf)
    })
    if (ocr && mime.startsWith('image/')) ensure(text.trim(), '未识别到文字，请换清晰图片')
  } finally {
    processing = false
  }
  const id = randomUUID()
  db.db.prepare('INSERT INTO files VALUES (?,?,?,?)').run(id, name, mime, buf.toString('base64'))
  return { id, name, text: text.slice(0, 35000) }
}
export function calendar(rows: Row[]) {
  const escape = (s: string) =>
    s
      .replaceAll('\\', '\\\\')
      .replace(/\r?\n/g, '\\n')
      .replace(/[,;]/g, (c) => '\\' + c)
  const date = (s: string) => s.replaceAll('-', '')
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Growth//CN']
  for (const r of rows.filter(allowed)) {
    const d = r.group === '重要日程' ? r.date : r.due
    const dates =
      r.kind === 'opportunity'
        ? [d, r.meta.活动日期]
        : r.kind === 'task' || r.group === '重要日程'
          ? [d]
          : []
    dates.forEach((v, i) => {
      if (!v || !z.iso.date().safeParse(v).success) return
      const clock = /^([01]\d|2[0-3]):[0-5]\d$/.test(r.meta.开始时间) ? r.meta.开始时间 : ''
      const start =
        'DTSTART' +
        (clock
          ? ';TZID=Asia/Shanghai:' + date(v) + 'T' + clock.replace(':', '') + '00'
          : ';VALUE=DATE:' + date(v))
      lines.push(
        'BEGIN:VEVENT',
        'UID:' + r.id + '-' + i + '@growth',
        'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
        start,
        ...(clock && /^([01]\d|2[0-3]):[0-5]\d$/.test(r.meta.结束时间)
          ? ['DTEND;TZID=Asia/Shanghai:' + date(v) + 'T' + r.meta.结束时间.replace(':', '') + '00']
          : clock
            ? ['DURATION:PT1H']
            : ['DTEND;VALUE=DATE:' + date(shift(v, 1))]),
        'SUMMARY:' + escape((r.kind === 'opportunity' ? (i ? '活动 · ' : '报名截止 · ') : '') + r.title),
        'LOCATION:' + escape(r.meta.地点 || ''),
        'END:VEVENT',
      )
    })
  }
  return [...lines, 'END:VCALENDAR', ''].join('\r\n')
}
export function readCalendar(raw: unknown): Draft[] {
  const text = z.string().max(350000).parse(raw)
  ensure(text.includes('BEGIN:VCALENDAR'), '请选择有效 ICS 文件')
  const events = Object.values(ical.sync.parseICS(text))
    .filter((e): e is VEvent => e?.type === 'VEVENT' && e.start instanceof Date)
    .slice(0, 150)
  return events.map((e) => ({
    kind: 'entry',
    group: '重要日程',
    title: String(e.summary || '未命名日程').slice(0, 160),
    date:
      e.datetype === 'date'
        ? new Date(e.start.getTime() - e.start.getTimezoneOffset() * 60000).toISOString().slice(0, 10)
        : day(e.start),
    meta: {
      UID: String(e.uid),
      地点: String(e.location || ''),
      开始时间: e.datetype === 'date' ? '' : new Date(+e.start + 28800000).toISOString().slice(11, 16),
    },
  }))
}

export async function github(repo: string, from: string, project: string) {
  const token = process.env.GITHUB_TOKEN
  ensure(token || process.env.GH_BIN, '需要在服务端配置 GITHUB_TOKEN 或 GH_BIN')
  async function get(path: string) {
    if (!token && process.env.GH_BIN) {
      try {
        const { stdout } = await promisify(execFile)(
          process.env.GH_BIN,
          ['api', '--hostname', 'github.com', path],
          { windowsHide: true, maxBuffer: 5000000, timeout: 20000 },
        )
        return JSON.parse(stdout)
      } catch {
        ensure(false, 'GitHub CLI 访问失败，请核对授权或网络')
      }
    }
    const res = await fetch('https://api.github.com/' + path, {
      headers: { Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token },
      redirect: 'error',
      signal: AbortSignal.timeout(20000),
    })
    ensure(res.ok, 'GitHub 访问失败，HTTP ' + res.status)
    return (await res.json()) as any
  }
  const me = await get('user')
  if (!repo) {
    const list = await get('user/repos?sort=updated&per_page=100')
    return { user: me.login, repos: list.map((r: any) => r.full_name) }
  }
  ensure(
    !repo.split('/').some((x) => x === '..' || x === '.') &&
      /^[\w.-]+\/[\w.-]+$/.test(repo) &&
      z.iso.date().safeParse(from).success,
    '请选择仓库与开始日期',
  )
  const root = 'repos/' + repo + '/'
  const since = new Date(from + 'T00:00:00+08:00').toISOString()
  const commits = await get(
    root + 'commits?per_page=100&since=' + since + '&author=' + encodeURIComponent(me.login),
  )
  const issues = await get(
    root + 'issues?state=all&per_page=100&since=' + since + '&creator=' + encodeURIComponent(me.login),
  )
  const drafts: Draft[] = []
  for (const e of [...commits, ...issues]) {
    const date = day(new Date(e.commit?.author?.date || e.created_at))
    if (date < from) continue
    drafts.push({
      kind: 'entry',
      group: 'GitHub动态',
      project,
      date,
      url: e.html_url,
      title: String(e.title || e.commit?.message)
        .split('\n')[0]
        .slice(0, 160),
      meta: {
        仓库: repo,
        作者: me.login,
        活动类型: e.commit ? '提交' : e.pull_request ? 'PR' : 'Issue',
        隐私: '仅本人',
      },
    })
  }
  return { user: me.login, drafts }
}
