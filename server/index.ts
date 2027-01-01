import { installVoice } from './voice.ts'
import express from 'express'
import { spawn } from 'node:child_process'
import type { ErrorRequestHandler } from 'express'
import { appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { Store, Invalid, ensure } from './store.ts'
import { day, active } from '../shared/model.ts'
import { compose } from './report.ts'
import { configured, organize } from './ai.ts'
import { render, font } from './files.ts'

import { Mobile, remote } from './mobile.ts'
import { chat, usage, reserve } from './mentor.ts'
import { allowed, digest, challenge } from '../shared/insights.ts'
import { calendar, readCalendar, github, upload } from './integrations.ts'
import { article, refreshSource, log as jobLog, preset } from './radar.ts'
import { background, scheduled, channel } from './jobs.ts'
const mobile = new Mobile()
const port = Number(process.env.PORT || 3210)
const db = new Store()
const app = express()
app.disable('x-powered-by')
app.use((req, res, next) => {
  const hosts = remote(req) ? [mobile.address] : ['127.0.0.1:' + port, 'localhost:' + port]
  const host = req.get('host') || ''
  res.set({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data:; object-src 'none'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  })
  if (
    !hosts.includes(host) ||
    (remote(req) && /^\/api\/(?:mobile|backup|restore|settings|channel|github)/i.test(req.path)) ||
    (req.get('origin') && req.get('origin') !== (remote(req) ? 'https://' : 'http://') + host) ||
    (req.path.startsWith('/api/') && req.get('sec-fetch-site') === 'cross-site') ||
    (req.method === 'POST' && !req.is('application/json'))
  ) {
    res.status(403).json({ error: '仅允许本机同源访问' })
    return
  }
  next()
})
app.use(express.json({ limit: '9mb' }))
installVoice(app)
let running = false
let maintenance = ''
function log(source: string, e: unknown) {
  const line =
    new Date().toISOString() + ' ' + source + ' ' + (e instanceof Error ? e.name : 'Error') + '\n'
  console.error(line)
  try {
    appendFileSync(join(db.dir, 'errors.log'), line)
  } catch {}
}
function jobs() {
  try {
    scheduled(db)
    if (!running) {
      running = true
      background(db)
        .catch(() => jobLog(db, '后台更新', '本轮失败，将在下一轮重试', false))
        .finally(() => (running = false))
    }
    maintenance = ''
  } catch (e) {
    try {
      jobLog(db, '计划任务', '运行失败，下一分钟重试', false)
    } catch {}
    log('schedule', e)
    maintenance = '备份或定时任务异常，请检查数据目录和可用空间'
  }
}
app.get('/api/health', (_, res) => res.json({ service: 'growth-workspace', pid: process.pid, shared: db.shared }))
app.get('/api/state', (req, res) =>
  res.json({
    rows: db.rows(),
    runtime: {
      remote: remote(req),
      shared: db.shared,
      logs: JSON.parse(db.runtime('logs') || '[]'),
      last: db.runtime('lastTick'),
      usage: usage(db),
      github: !!(process.env.GITHUB_TOKEN || process.env.GH_BIN),
      email: !!process.env.SMTP_HOST,
      webhook: !!process.env.NOTIFY_WEBHOOK,
      embedding: !!process.env.EMBED_URL,
      model: process.env.AI_MODEL || '',
      provider:
        process.env.AI_URL && URL.canParse(process.env.AI_URL)
          ? new URL(process.env.AI_URL).hostname
          : '',
    },
    settings: db.settings(),
    today: day(),
    ai: configured(),
    pdf: !!font(),
    backups: db.list(),
    maintenance,
  }),
)
app.get('/api/diary', (_, res) => res.json(db.rows(true)))
app.post(['/api/save', '/api/diary'], (req, res) => {
  const { data, trash } = req.body
  ensure((data.kind === 'diary') === (req.path === '/api/diary'), '记录分区错误')
  const row = db.transaction(() => db.save(data, z.boolean().optional().parse(trash)))
  res.json(row)
})
app.post('/api/settings', (req, res) => {
  db.transaction(() => db.configure(req.body))
  jobs()
  res.json({ ok: true })
})
app.post('/api/backup', (_, res) => res.json({ name: db.transaction(() => db.backup()) }))
app.post('/api/restore', (req, res) => {
  ensure(req.body.confirm === '恢复', '输入确认词后再恢复')
  db.transaction(() => db.restore(req.body.name))
  res.json({ ok: true })
})
app.get('/api/export', (_, res) => {
  res.attachment('growth-' + day() + '.json').json({
    version: 2,
    rows: db
      .rows()
      .filter(allowed)
      .map(({ history: _h, ...r }) => r),
  })
})
app.post('/api/organize', async (req, res) => {
  if (configured()) reserve(db)
  res.json(await organize(req.body))
})
app.post('/api/chat', async (req, res) => res.json(await chat(db, req.body)))
app.post('/api/upload', async (req, res) => res.json(await upload(db, req.body)))
app.get('/api/files/:id', (req, res) => {
  const f = db.db.prepare('SELECT * FROM files WHERE id=?').get(req.params.id)
  ensure(f, '文件不存在')
  res
    .attachment(String(f.name))
    .type('application/octet-stream')
    .send(Buffer.from(String(f.payload), 'base64'))
})
app.get('/api/calendar', (_, res) =>
  res.attachment('growth.ics').type('text/calendar').send(calendar(db.rows())),
)
app.post('/api/calendar', (req, res) => res.json(readCalendar(req.body.text)))
app.post('/api/github', async (req, res) =>
  res.json(await github(req.body.repo, req.body.from, req.body.project)),
)
app.post('/api/article', async (req, res) => res.json(await article(z.url().parse(req.body.url))))
app.post('/api/source', async (req, res) => {
  const { id, test, index } = req.body
  if (index !== undefined) {
    const src = preset(index)
    ensure(!db.rows().some((r) => !r.deleted && r.group === '信息源' && r.url === src.url), '已经添加')
    res.json(db.save(src))
    return
  }
  res.json(await refreshSource(db, id, !!test))
})
app.post('/api/channel', async (req, res) => {
  await channel(z.enum(['邮件', 'Webhook']).parse(req.body.name), '成长工作台 · 通知测试')
  res.json({ ok: true })
})
app.get('/api/mobile', (_, res) => res.json(mobile.status()))
app.post('/api/mobile', async (req, res) => {
  if (req.body.stop) {
    mobile.close()
    res.json(mobile.status())
  } else res.json(await mobile.start(req.body.ip, app))
})
app.post('/api/generate', (req, res) => {
  const s = db.settings(),
    rows = db.rows().filter(active)
  const draft =
    req.body.type === '简报' ? digest(rows, s) : challenge(rows, s, day(), Number(req.body.offset || 0))
  const existing = rows.find((r) => r.group === draft.group && r.date === draft.date)
  const saved = db.save(
    {
      ...existing,
      ...draft,
      meta: draft.meta || {},
      period:
        existing?.period ||
        (draft.group === '智能简报' ? 'digest' : 'challenge') +
          draft.date +
          (existing ? '' : Date.now()),
    },
    undefined,
    true,
  )
  res.json(saved)
})
app.post('/api/batch', (req, res) => {
  const list = z
    .array(
      z.object({ kind: z.enum(['entry', 'task', 'goal', 'item']), title: z.string() }).passthrough(),
    )
    .max(150)
    .parse(req.body)
  const result = db.transaction(() =>
    list.map((d) => {
      ensure(!d.id, '只能批量新增')
      return db.save(d)
    }),
  )
  res.json(result)
})
app.post('/api/report', (req, res) => {
  const saved = db.transaction(() => {
    const rows = db.rows(),
      data = compose(rows, req.body, db.settings().v2.报告模板)
    if (req.body.id) {
      const old = rows.find((x) => active(x) && x.id === req.body.id && x.kind === 'report')
      ensure(old && !old.confirmed, '已确认的报告请先转为草稿')
      return db.save({ ...old, ...data, updated: req.body.updated, period: old.period }, undefined, true)
    }
    return db.save(data, undefined, true)
  })
  res.json(saved)
})
app.get('/api/report/:id/:format', async (req, res) => {
  const r = db.rows().find((x) => x.id === req.params.id)
  ensure(r, '找不到此报告')
  const format = req.params.format
  const bytes = await render(r, format)
  const name =
    (String(req.query.name || r.title)
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .slice(0, 120) || '报告') +
    '.' +
    format
  res.type(format).attachment(name).send(bytes)
})
app.use('/api', (_, res) => res.status(404).json({ error: '接口不存在' }))
app.use(express.static(process.env.TEST_DIST || 'dist'))
const handle: ErrorRequestHandler = (e, req, res, _next) => {
  const known = e instanceof Invalid || e instanceof z.ZodError
  if (!known) log(req.route?.path || 'api', e)
  const message =
    e instanceof Invalid
      ? e.message
      : e instanceof z.ZodError
        ? '请检查必填项、日期、字数或链接格式（网址应以 http 或 https 开头）'
        : '操作失败，请检查数据目录或字体配置后重试'
  res.status(known ? 400 : 500).json({ error: message })
}
app.use(handle)
if (!existsSync('dist/index.html')) console.warn('请先运行 npm run build')
const url = 'http://127.0.0.1:' + port
const launch = process.argv.includes('--open') && process.platform === 'win32'
function openBrowser() {
  spawn('explorer.exe', [url], { windowsHide: true, stdio: 'ignore' })
    .on('error', () => console.warn('请在浏览器访问 ' + url))
    .unref()
}
app.listen(port, '127.0.0.1', async (err?: Error) => {
  if (err) {
    db.db.close()
    if (launch && (err as NodeJS.ErrnoException).code === 'EADDRINUSE') {
      const info = await fetch(url + '/api/health', {
        redirect: 'error',
        signal: AbortSignal.timeout(1500),
      })
        .then((r) => r.json() as Promise<{ service: string; shared?: boolean }>)
        .catch(() => null)
      if (info?.service === 'growth-workspace' && !!info.shared === db.shared) {
        openBrowser()
        return
      }
    }
    console.error('无法启动，请检查端口是否被占用。', err.message)
    process.exitCode = 1
    return
  }
  jobs()
  setInterval(jobs, 60_000).unref()
  console.log('成长工作台 ' + url)
  if (launch) openBrowser()
})
