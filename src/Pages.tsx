import { useState, type ReactNode } from 'react'
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Search,
  Download,
  Archive,
  LockKeyhole,
  HardDrive,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
  Sparkles,
} from 'lucide-react'
import { labels, shift, monday, projectStatus, important, soon, type Row } from '../shared/model'
import { filterText, api, useSpace, type Page } from './state'
import { RowActions } from './Extra'
import { Blank, Heading, List, Trash, Progress, Entry } from './elements'

export const names: Record<Page, string> = {
  entry: '成长档案',
  home: '今日总览',
  goal: '成长规划',
  task: '任务与日历',
  project: '项目中心',
  study: '学习记录',
  diary: '私人日记',
  opportunity: '信息收集箱',
  report: '报告与复盘',
  settings: '设置',
  trash: '回收站',
}
export function Title({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="pageTitle">
      <h1>{title}</h1>
      <div className="actions">{children}</div>
    </div>
  )
}
function Calendar({ items, date, set }: { items: Row[]; date: string; set: (s: string) => void }) {
  const w = useSpace(),
    start = date.slice(0, 7) + '-01',
    first = monday(start),
    month = (n: number) => {
      const d = new Date(start)
      d.setUTCMonth(d.getUTCMonth() + n)
      set(d.toISOString().slice(0, 10))
    }
  return (
    <div className="card calendar">
      <div className="cardTitle">
        <h2>
          {start.slice(0, 4)} 年 {Number(start.slice(5, 7))} 月
        </h2>
        <div className="actions">
          <button className="icon" aria-label="上月" onClick={() => month(-1)}>
            <ChevronLeft />
          </button>
          <button className="btn" onClick={() => set(w.today)}>
            今天
          </button>
          <button className="icon" aria-label="下月" onClick={() => month(1)}>
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="month">
        {Array.from('一二三四五六日', (s) => (
          <span key={s}>{s}</span>
        ))}
        {Array.from({ length: 42 }, (_, i) => {
          const d = shift(first, i),
            list = items.filter((x) => x.due === d)
          return (
            <button
              className={
                (d === date ? 'selected ' : '') +
                (d === w.today ? 'current ' : '') +
                (d.slice(0, 7) === start.slice(0, 7) ? '' : 'faint')
              }
              key={d}
              onClick={() => set(d)}
            >
              <b>{Number(d.slice(-2))}</b>
              {list.length > 0 && <span>{list.length} 项</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}
function GoalTree({ rows, level = 0, parent = '' }: { rows: Row[]; level?: number; parent?: string }) {
  const w = useSpace()
  return (
    <>
      {rows
        .filter((x) => x.parent === parent || (!parent && !rows.some((y) => x.parent === y.id)))
        .map((r) => (
          <div key={r.id} className={level && level < 5 ? 'indent' : ''}>
            <Entry row={r} />
            <div className="actions subactions">
              <button
                className="text"
                onClick={() => w.create('goal', { project: r.project, parent: r.id })}
              >
                ＋ 子目标
              </button>
              <button
                className="text"
                onClick={() => w.create('task', { project: r.project, goal: r.id })}
              >
                ＋ 任务
              </button>
            </div>
            <GoalTree rows={rows} level={level + 1} parent={r.id} />
          </div>
        ))}
    </>
  )
}
export function Collection({ page, view }: { page: Exclude<Page, 'home' | 'settings'>; view: string }) {
  const w = useSpace(),
    [q, query] = useState(''),
    [sort, order] = useState('最近更新'),
    [date, setD] = useState(w.today),
    [project, setP] = useState('')
  const filters: Partial<Record<Page, string[]>> = {
    task: ['全部', '今日', '今日完成', '本周', '本月', '即将截止', '逾期', '未安排', '已完成', '月历'],
    diary: ['全部', '回收站'],
    opportunity: ['全部', '已收藏', '已过期'],
    goal: ['全部', '进行中', '已完成', '暂停', '归档', '放弃'],
    project: ['全部', '进行中', '未开始', '已完成', '暂停', '归档', '放弃'],
    report: [
      '全部',
      '草稿',
      '已确认',
      '个人日报',
      'RM 战队周报',
      '个人成长周报',
      '月报',
      '季度报告',
      '学期总结',
      '年度回顾',
    ],
  }
  const [tab, set] = useState(view || '全部'),
    diary = page === 'diary',
    trash = page === 'trash',
    cal = tab === '月历',
    t = w.today
  const [size, limit] = useState(30)
  const data = (diary ? w.journals : trash ? w.all : w.rows).filter(
    (r) =>
      (trash ? !!r.deleted : r.kind === page && (!diary || !!r.deleted === (tab === '回收站'))) &&
      filterText(r, q) &&
      (!project || r.project === project),
  )
  const list = data.filter((x) => {
    switch (tab) {
      case '今日':
        return important(x, t) && !x.done
      case '今日完成':
        return x.done === t
      case '本周':
        return x.due >= monday(t) && x.due <= shift(monday(t), 6)
      case '本月':
        return x.due.startsWith(t.slice(0, 7))
      case '月历':
        return x.due === date
      case '即将截止':
        return soon(x, t)
      case '逾期':
        return !x.done && x.due && x.due < t
      case '已过期':
        return x.due && x.due < t
      case '未安排':
        return !x.due && !x.done
      case '已完成':
        return page === 'task' ? x.done : x.status === tab
      case '已收藏':
        return x.starred
      case '草稿':
        return !x.confirmed
      case '已确认':
        return x.confirmed
      case '全部':
      case '回收站':
        return true
      default:
        return page === 'project' ? projectStatus(x) === tab : x.group === tab || x.status === tab
    }
  })
  if (sort === '截止日期') list.sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
  if (sort === '记录日期') list.sort((a, b) => b.date.localeCompare(a.date))
  if (sort === '优先级') list.sort((a, b) => '高中低'.indexOf(a.priority) - '高中低'.indexOf(b.priority))
  if (sort === '名称') list.sort((a, b) => a.title.localeCompare(b.title, 'zh'))
  const add = () => !trash && w.create(page, { ...(cal ? { due: date } : {}), project })
  const cta = trash ? '' : page === 'report' ? '生成报告' : '新建' + labels[page]
  return (
    <>
      <Title title={names[page]}>
        {!trash && (
          <button className="btn primary" onClick={add}>
            <Plus />
            {cta}
          </button>
        )}
      </Title>
      {diary && (
        <p className="tip">
          <LockKeyhole />
          独立保存在本机。不会进入全局搜索、报告、AI 整理或普通导出。完整本机备份包含日记。
        </p>
      )}
      {page === 'goal' && (
        <p className="tip">
          目标进度包含所有下级任务和里程碑。每项任务计 1，里程碑按自定权重计算。目标状态由你确认。
        </p>
      )}
      {page === 'report' && (
        <p className="tip">
          仅引用学习记录与任务。生成后请核对来源，编辑后可导出 Markdown、PDF 或 DOCX。
          <button className="text" onClick={() => w.go('settings')}>
            设置定时生成
          </button>
        </p>
      )}
      {page === 'opportunity' && (
        <p className="tip">手动收集真实信息。开启提醒后，可在页面顶部的铃铛中查看临近截止的机会。</p>
      )}
      <div className="card library">
        <div className="filters">
          <label className="searchBox">
            <Search />
            <input
              placeholder={'搜索' + names[page]}
              value={q}
              onChange={(e) => query(e.target.value)}
            />
          </label>
          {['study', 'goal', 'task', 'report'].includes(page) && (
            <select aria-label="筛选项目" value={project} onChange={(e) => setP(e.target.value)}>
              <option value="">全部项目</option>
              {w.rows
                .filter((x) => x.kind === 'project')
                .map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
          )}
          <select aria-label="排序" value={sort} onChange={(e) => order(e.target.value)}>
            {[
              '最近更新',
              '名称',
              ...(['task', 'goal', 'opportunity', 'project'].includes(page)
                ? ['截止日期']
                : ['记录日期']),
              ...(page === 'task' || page === 'goal' ? ['优先级'] : []),
            ].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        {filters[page] && (
          <div className="tabs">
            {filters[page]?.map((x) => (
              <button key={x} className={tab === x ? 'on' : ''} onClick={() => set(x)}>
                {x}
              </button>
            ))}
          </div>
        )}
        {cal && (
          <>
            <Calendar
              items={[
                ...data,
                ...w.rows.filter((r) => r.group === '重要日程').map((r) => ({ ...r, due: r.date })),
              ]}
              date={date}
              set={setD}
            />
            <div className="actions">
              <h3>{date} · 截止任务</h3>
              <button className="text" onClick={() => w.create('entry', { group: '重要日程', date })}>
                ＋ 日程
              </button>
            </div>
            {w.rows
              .filter((r) => r.group === '重要日程' && r.date === date)
              .map((x) => (
                <Entry key={x.id} row={x} />
              ))}
          </>
        )}
        {trash || tab === '回收站' ? (
          <Trash items={list} />
        ) : !list.length ? (
          <Blank
            art
            text={q || tab !== '全部' ? '当前条件下暂无记录' : '暂无' + labels[page]}
            onClick={add}
            cta={cta}
          />
        ) : page === 'goal' ? (
          <GoalTree rows={list} />
        ) : (
          <>
            <List items={list.slice(0, size)} />
            {list.length > size && (
              <button className="btn" onClick={() => limit(size + 30)}>
                还有 {list.length - size} 项 · 加载更多
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}
export function Project({ row: p }: { row: Row }) {
  const w = useSpace(),
    [tab, set] = useState('任务')
  const data = w.rows.filter(
    (x) => x.project === p.id && (x.kind === 'item' ? x.group : labels[x.kind]) === tab,
  )
  function create() {
    w.create(tab === '目标' ? 'goal' : tab === '任务' ? 'task' : tab === '学习记录' ? 'study' : 'item', {
      project: p.id,
      ...(tab === '任务' && projectStatus(p) === '未开始' ? { due: '' } : {}),
      ...(['资料', '问题', '复盘'].includes(tab) ? { group: tab } : {}),
    })
  }
  return (
    <>
      <button className="text" onClick={() => w.go('project')}>
        <ArrowLeft />
        项目中心
      </button>
      <Title title={p.title}>
        <button className="btn" onClick={() => w.open(p)}>
          <Pencil />
          编辑项目
        </button>
      </Title>
      <section className="card projectInfo">
        <RowActions row={p} />
        <h3>
          {projectStatus(p)} {p.due && ' · 截止 ' + p.due}
        </h3>
        {projectStatus(p) === '未开始' && (
          <p className="tip">准备开始时，点「编辑项目」改为「进行中」，再给第一项任务点星。截止日期可以留空。</p>
        )}
        {p.meta.里程碑 && <p className="pre">里程碑　{p.meta.里程碑}</p>}
        {p.meta.下一步 && <p>下一步　{p.meta.下一步}</p>}
        <p>{p.body || '可以通过编辑项目补充目标和概览。'}</p>
        <p>
          个人职责　{p.role || '未填写'}　 ·　技术栈 / 团队　{p.stack || '未填写'}
        </p>
        <Progress row={p} />
        <small>进度按本项目已完成任务数 ÷ 全部有效任务数计算。</small>
      </section>
      <section className="card library">
        <div className="tabs">
          {['任务', '目标', '资料', '问题', '复盘', '学习记录'].map((s) => (
            <button key={s} className={s === tab ? 'on' : ''} onClick={() => set(s)}>
              {s}
            </button>
          ))}
        </div>
        <button className="text" onClick={create}>
          <Plus />
          添加{tab}
        </button>
        {tab === '目标' && data.length ? (
          <GoalTree rows={data} />
        ) : (
          <List items={data} empty={'项目尚无' + tab} />
        )}
      </section>
    </>
  )
}
export function SettingsPage() {
  const w = useSpace(),
    [s, set] = useState(w.settings),
    [file, choose] = useState('')
  return (
    <>
      <Title title="设置" />
      <div className="actions wrap settingsLinks">
        {['手机连接', '个人档案', '自动化设置', '信息源', 'AI 设置', '外部服务', '运行日志'].map((n) => (
          <button key={n} className="btn" onClick={() => w.go('entry', n)}>
            {n}
          </button>
        ))}
      </div>
      <div className="setGrid">
        <div className="card settings">
          <Heading title="定时草稿" icon={Timer} />
          <p>按北京时间运行，从开启当天开始。服务重启后自动补生成，只创建草稿。</p>
          {(['daily', 'weekly'] as const).map((key) => {
            const clock = key === 'daily' ? 'dailyTime' : 'weeklyTime'
            return (
              <div className="schedule" key={key}>
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={s[key]}
                    onChange={(e) => set({ ...s, [key]: e.target.checked })}
                  />
                  {key === 'daily' ? '个人日报 · 每天' : 'RM 战队周报 · 周日'}
                </label>
                <input
                  type="time"
                  value={s[clock]}
                  required
                  onChange={(e) => set({ ...s, [clock]: e.target.value })}
                />
              </div>
            )
          })}
          <label>
            导出文件名模板
            <input value={s.filename} onChange={(e) => set({ ...s, filename: e.target.value })} />
          </label>
          <small>可用变量　{'{日期}　{开始}　{标题}'}</small>
          <button className="btn primary" onClick={() => w.run(() => w.configure(s))}>
            保存设置
          </button>
        </div>
        <div className="card settings">
          <Heading title="本地数据与备份" icon={HardDrive} />
          <p>
            每天首次运行时自动备份，保留最近 30 份自动副本。完整备份包含日记，请妥善保管 {w.runtime.shared ? 'D:/PersonalGrowthWorkspace/data/backups' : 'data/backups'}
            中的文件。
          </p>
          <div className="actions wrap">
            <button
              className="btn"
              onClick={() =>
                w.run(async () => {
                  await api('backup', {})
                  await w.reload()
                  w.notify('完整备份已保存到本机')
                })
              }
            >
              <Archive />
              立即备份
            </button>
            <a className="btn" href="/api/export" download>
              <Download />
              普通导出 JSON
            </a>
          </div>
          <small>普通导出不含日记、回收站和密钥，不能用于整库恢复。</small>
          <label>
            从本机完整备份恢复
            <select value={file} onChange={(e) => choose(e.target.value)}>
              <option value="">选择备份</option>
              {w.backups.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <button
            className="btn danger"
            disabled={!file}
            onClick={() =>
              w.run(async () => {
                const word = prompt(
                  '将替换当前全部数据（含私人日记）。系统会先保存恢复前副本。输入“恢复”继续。',
                )
                if (word === null) return
                await api('restore', { name: file, confirm: word })
                location.reload()
              })
            }
          >
            恢复所选备份
          </button>
        </div>
        <div className="card settings">
          <Heading title="AI 整理" icon={Sparkles} />
          <h3>{w.ai ? '已配置模型接口' : '未配置 · 本地模式'}</h3>
          <p>
            在服务端 .env 设置 AI_URL、AI_MODEL 和可选
            AI_KEY，再重启服务。仅在学习记录中主动发送所填正文。不会自动写入任务。
          </p>
        </div>
        <div className="card settings">
          <Heading title="工作空间" icon={ShieldCheck} />
          <p>
            本机访问 · 北京时间 · 浅色模式
            <br />
            中文 PDF 字体{w.pdf ? '已找到' : '未找到，请配置 PDF_FONT'}
            <br />
            版本 2.0.0
          </p>
          <button className="btn" onClick={() => w.open('customize')}>
            <SlidersHorizontal />
            自定义总览
          </button>
        </div>
      </div>
    </>
  )
}
