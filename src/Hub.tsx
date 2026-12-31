import { useState } from 'react'
import {
  ArrowRight,
  ChevronRight,
  Plus,
  RefreshCw,
  Star,
  ExternalLink,
  Check,
  Search,
  Radio,
  FileText,
  Network,
  Calendar,
  Download,
} from 'lucide-react'
import { api, filterText, useSpace } from './state'
import { Blank, Entry } from './elements'
import { Title } from './Pages'
import { labels, shift, type Row } from '../shared/model'
import {
  allowed,
  dateOf,
  recommend,
  trends,
  words,
  needs,
  matchJobs,
  openRadar,
  includes,
} from '../shared/insights'
import { aiLevels, moduleFields, skillNames, stages, levels, presets, options } from '../shared/modules'
import { notices } from '../shared/notices'
import { download } from './Extra'
import { Services, Preferences, Mobile, Mentor } from './Services'

export function SummaryStrip() {
  const w = useSpace(),
    b = w.rows.find((x) => x.group === '智能简报' && x.date === w.today)
  return (
    <div className="card summaryStrip">
      {['智能简报', '信息雷达', '能力地图', '手机连接'].map((n, i) => (
        <button key={n} onClick={() => w.go('entry', n)}>
          {[<FileText />, <Radio />, <Network />, <Calendar />][i]}
          {n}
          {i === 0 && b ? ' · 已更新' : ''}
          <ChevronRight />
        </button>
      ))}
    </div>
  )
}
function open(w: ReturnType<typeof useSpace>, g: string, meta: Record<string, string> = {}) {
  if (g === '信息雷达') {
    w.create('opportunity', { date: w.today })
    return
  }
  w.create('entry', {
    date: w.today,
    group: g,
    meta: {
      ...(g === '灵感孵化器'
        ? { 阶段: stages[0] }
        : g === '能力地图'
          ? { 当前等级: levels[0], 目标等级: levels[3] }
          : g === '知识库'
            ? { 阅读状态: '未整理' }
            : g === '信息源'
              ? { 启用: '否', 采集类型: 'RSS / Atom', 刷新间隔小时: '24' }
              : {}),
      ...meta,
    },
  })
}
function Brief({ challenge = false }: { challenge?: boolean }) {
  const w = useSpace(),
    [id, choose] = useState(''),
    [offset, setOffset] = useState(0)
  const rows = w.rows
      .filter((x) => x.group === (challenge ? '探索挑战' : '智能简报'))
      .sort((a, b) => b.date.localeCompare(a.date)),
    r = rows.find((x) => x.id === id) || rows[0]

  function generate() {
    w.run(async () => {
      if (r && challenge && r.meta.挑战状态 === '已完成') {
        open(w, '探索挑战')
        return
      }
      const newRow = await api<Row>('generate', {
        type: challenge ? '挑战' : '简报',
        offset: offset + 1,
      })
      setOffset(offset + 1)
      choose(newRow.id)
      await w.reload()
      w.notify('已更新建议')
    })
  }
  const mark = (key: string, value: string) =>
    w.run(async () => {
      await w.save({
        ...r,
        meta: { ...r.meta, [key]: value },
        ...(value === '推迟' ? { due: shift(r.due || w.today, 7) } : {}),
      })
    })
  return (
    <>
      <Title title={challenge ? '每周探索挑战' : '每日智能简报'}>
        <button className="btn primary" onClick={generate}>
          <RefreshCw />
          {challenge ? '换一项' : '重新生成'}
        </button>
      </Title>
      <div className="actions wrap settingsLinks">
        <select aria-label="历史" value={r?.id || ''} onChange={(e) => choose(e.target.value)}>
          {rows.map((x) => (
            <option key={x.id} value={x.id}>
              {x.date} · {x.title}
            </option>
          ))}
        </select>
        <button className="text" onClick={() => w.go('entry', '自动化设置')}>
          生成设置
        </button>
      </div>
      {!r ? (
        <div className="card">
          <Blank text="还没有生成记录" onClick={generate} cta="现在生成" />
        </div>
      ) : challenge ? (
        <div className="card settings">
          <small>
            本周建议 · {r.meta.挑战状态} · {r.meta.预计分钟} 分钟
          </small>
          <h2>{r.title}</h2>
          {Object.entries(r.meta)
            .filter(([k]) => k !== '挑战状态')
            .map(([k, v]) => (
              <p key={k}>
                <b>{k}　</b>
                {v}
              </p>
            ))}
          <div className="actions wrap">
            {['接受', '拒绝', '推迟'].map((x) => (
              <button key={x} className="btn" onClick={() => mark('挑战状态', x)}>
                {x}
              </button>
            ))}
            <button
              className="btn primary"
              onClick={() =>
                w.create('task', { title: r.title, body: r.meta.步骤, due: r.due, links: [r.id] })
              }
            >
              转为任务
            </button>
            <button className="text" onClick={() => w.edit(r)}>
              记录证据
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="tip">
            本地规则 · 依据生成时已有的记录汇总。接受建议不会改动计划，转为任务需另行保存。
          </div>
          <div className="briefGrid">
            {r.body.split('\n\n').map((block, i) => {
              const [head, ...detail] = block.split('\n'),
                key = '选择' + i,
                txt = detail.join('\n')
              return (
                <section className="card" key={i}>
                  <h3>{head.replace(/[【】]/g, '')}</h3>
                  <p className="pre">{txt}</p>
                  {txt && !txt.startsWith('暂无') && (
                    <div className="actions wrap">
                      {['接受', '忽略'].map((x) => (
                        <button
                          className={r.meta[key] === x ? 'btn primary' : 'text'}
                          key={x}
                          onClick={() => mark(key, r.meta[key] === x ? '' : x)}
                        >
                          {r.meta[key] === x ? '已' : ''}
                          {x}
                        </button>
                      ))}
                      <button
                        className="text"
                        onClick={() =>
                          w.create('task', {
                            title: txt.split('\n')[0].slice(0, 120),
                            body: txt,
                            links: [r.id],
                          })
                        }
                      >
                        转任务
                        <ArrowRight />
                      </button>
                    </div>
                  )}
                </section>
              )
            })}
          </div>
          <details className="card">
            <summary>查看依据 · {r.links.length}</summary>
            {r.links
              .map((x) => w.lookup(x))
              .filter(Boolean)
              .map((x) => (
                <Entry key={x!.id} row={x!} />
              ))}
          </details>
        </>
      )}
    </>
  )
}
function Sources() {
  const w = useSpace(),
    [preview, set] = useState<{ title: string; url: string }[]>([])
  const rows = w.rows.filter((x) => x.group === '信息源')
  function call(body: object) {
    w.run(async () => {
      try {
        const r = await api<{ detail?: string; preview?: typeof preview }>('source', body)
        set(r.preview || [])
        w.notify(r.detail || '已添加，默认不自动采集')
      } finally {
        await w.reload()
      }
    })
  }
  return (
    <>
      <Title title="信息来源管理">
        <button className="btn primary" onClick={() => open(w, '信息源')}>
          ＋ 新增来源
        </button>
      </Title>
      <div className="card settings">
        <p>
          添加来源后可测试连接，或手动刷新并保存条目。开启自动采集后由电脑后台更新。仅接入允许公开读取的
          HTTPS 页面。
        </p>
        <div className="actions wrap">
          {presets.map(([name, url], i) => (
            <button
              className="btn"
              key={url}
              disabled={w.busy || rows.some((x) => x.url === url)}
              onClick={() => call({ index: i })}
            >
              {rows.some((x) => x.url === url) ? <Check /> : <Plus />}
              {name}
            </button>
          ))}
        </div>
        {preview.map((x) => (
          <a className="text" href={x.url} key={x.url} target="_blank" rel="noreferrer">
            {x.title}
          </a>
        ))}
      </div>
      <div className="card library">
        {rows.length ? (
          rows.map((x) => (
            <div className="sourceRow" key={x.id}>
              <button className="lineMain" onClick={() => w.edit(x)}>
                <strong>{x.title}</strong>
                <small>
                  {x.meta.采集类型} · {x.meta.刷新间隔小时 || 24} 小时 · {x.meta.运行状态 || '尚未采集'}
                </small>
                <small>
                  最近成功　
                  {x.meta.最近成功
                    ? new Date(x.meta.最近成功).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })
                    : '未知'}
                </small>
              </button>
              <div className="actions wrap">
                <button
                  className="text"
                  onClick={() =>
                    w.run(async () => {
                      await w.save({
                        ...x,
                        meta: { ...x.meta, 启用: x.meta.启用 === '是' ? '否' : '是' },
                      })
                    })
                  }
                >
                  {x.meta.启用 === '是' ? '停用' : '启用'}
                </button>
                <button disabled={w.busy} className="btn" onClick={() => call({ id: x.id, test: true })}>
                  测试连接
                </button>
                <button disabled={w.busy} className="btn primary" onClick={() => call({ id: x.id })}>
                  刷新
                </button>
              </div>
            </div>
          ))
        ) : (
          <Blank text="还没有添加来源" />
        )}
        <button className="text" onClick={() => w.go('entry', '运行日志')}>
          查看抓取日志
        </button>
      </div>
    </>
  )
}
function Radar({ items }: { items: Row[] }) {
  const w = useSpace(),
    [tab, choose] = useState('推荐'),
    [direction, set] = useState(''),
    [region, city] = useState(''),
    [kind, type] = useState(''),
    [after, since] = useState(''),
    [limit, more] = useState(15)
  const ranked = recommend(w.rows, w.settings, w.today)
  const selected = items.filter(
    (x) =>
      (!direction || includes(x.meta.技术方向 || '', direction)) &&
      (!region || includes(x.meta.地点 || '', region)) &&
      (!kind || kind === x.meta.信息类型) &&
      (!after || (x.meta.活动日期 || x.due || '') >= after),
  )
  const hits =
    tab === '推荐'
      ? ranked
          .filter((x) => selected.includes(x.r))
          .slice(0, Number(w.settings.v2.每日条数 || 4))
          .map((x) => x.r)
      : selected.filter((r) =>
          tab === '收藏'
            ? r.starred
            : tab === '归档'
              ? r.status === '归档'
              : tab === '全部'
                ? openRadar(r, w.today)
                : r.meta.阅读状态 === tab,
        )
  return (
    <>
      <div className="filters">
        <input
          aria-label="技术方向"
          placeholder="技术方向"
          value={direction}
          onChange={(e) => set(e.target.value)}
        />
        <input placeholder="地区" value={region} onChange={(e) => city(e.target.value)} />
        <select value={kind} onChange={(e) => type(e.target.value)}>
          <option value="">全部类型</option>
          {options.信息类型.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <input
          aria-label="活动或截止日期起"
          title="活动或截止日期起"
          type="date"
          value={after}
          onChange={(e) => since(e.target.value)}
        />
      </div>
      <div className="tabs">
        {['推荐', '全部', '收藏', '稍后阅读', '忽略', '归档'].map((n) => (
          <button key={n} className={tab === n ? 'on' : ''} onClick={() => choose(n)}>
            {n}
          </button>
        ))}
      </div>
      <p className="tip">{trends(w.rows, w.today)}</p>
      {!hits.length && (
        <Blank
          text="当前条件下没有信息"
          desc="可手动录入、粘贴原文、识别海报，或添加公开来源。"
          cta="管理来源"
          onClick={() => w.go('entry', '信息源')}
        />
      )}
      {hits.slice(0, limit).map((r) => {
        const info = ranked.find((x) => x.r.id === r.id),
          m = r.meta
        function toggle(key: string) {
          w.run(async () => {
            await w.save({ ...r, meta: { ...m, 阅读状态: m.阅读状态 === key ? '未整理' : key } })
          })
        }
        return (
          <article className="radarRow" key={r.id}>
            <div className="actions wrap">
              <span className="tag">{info?.category || tab}</span>
              <small>
                {r.source || '来源未知'} · {m.核验状态 || '待核验'}　{m.发布时间 || '发布时间未知'}
              </small>
            </div>
            <button className="headline" onClick={() => w.edit(r)}>
              {r.title}
            </button>
            <p>{r.body.slice(0, 180)}</p>
            <small>
              活动 {m.活动日期 || '未知'}　报名截止 {r.due || '未知'}　地点 {m.地点 || '未知'}　费用{' '}
              {m.费用 || '未知'}
            </small>
            {info && <p className="reason">{info.reason}</p>}
            <div className="actions wrap">
              {r.url && (
                <a href={r.url} target="_blank" rel="noreferrer" className="text">
                  <ExternalLink />
                  原文
                </a>
              )}
              <button
                className={'text ' + (r.starred ? 'gold' : '')}
                onClick={() =>
                  w.run(async () => {
                    await w.save({ ...r, starred: !r.starred })
                  })
                }
              >
                <Star />
                {r.starred ? '已收藏' : '收藏'}
              </button>
              {['稍后阅读', '忽略'].map((n) => (
                <button className="text" key={n} onClick={() => toggle(n)}>
                  {m.阅读状态 === n ? '取消' : ''}
                  {n}
                </button>
              ))}
              <button
                className="text"
                onClick={() =>
                  w.create('task', { title: r.title, due: r.due || w.today, links: [r.id], body: r.url })
                }
              >
                创建任务
              </button>
              <button
                className="text"
                onClick={() =>
                  w.create('entry', {
                    group: '重要日程',
                    date: m.活动日期 || r.due || w.today,
                    title: r.title,
                    links: [r.id],
                  })
                }
              >
                加入日历
              </button>
            </div>
          </article>
        )
      })}
      {hits.length > limit && (
        <button className="text" onClick={() => more(limit + 15)}>
          加载更多
        </button>
      )}
    </>
  )
}
function Skills({ items }: { items: Row[] }) {
  const w = useSpace(),
    [tab, set] = useState('技能树'),
    [field, name] = useState('')
  const weak = items.filter(
    (x) =>
      needs(x) ||
      w.rows.find((y) => y.group === '能力验证' && y.links.includes(x.id))?.meta.验证结果 === '需改进',
  )
  const paths = (x: Row, seen = new Set<string>()): Row[] => {
    if (seen.has(x.id)) return []
    seen.add(x.id)
    return [
      ...words(x.meta.前置).flatMap((id) => {
        const p = w.lookup(id)
        return p ? paths(p, seen) : []
      }),
      x,
    ]
  }
  return (
    <>
      <div className="tabs">
        {['技能树', '列表', '薄弱项与路线'].map((x) => (
          <button key={x} className={tab === x ? 'on' : ''} onClick={() => set(x)}>
            {x}
          </button>
        ))}
      </div>
      <details className="filePane" open={!items.length}>
        <summary>从方向模板选择 · {skillNames.length} 项</summary>
        <div className="actions wrap">
          {skillNames.map((x) => (
            <button
              className="btn"
              key={x}
              disabled={items.some((s) => s.title === x)}
              onClick={() =>
                w.create('entry', {
                  group: '能力地图',
                  date: w.today,
                  title: x,
                  meta: { 分类: x, 当前等级: levels[0], 目标等级: levels[3] },
                })
              }
            >
              {x}
            </button>
          ))}
        </div>
      </details>
      <p>
        已记录 {items.length} 项技能，{weak.length} 项缺少证据或未达目标。等级由本人确认。
      </p>
      {tab === '列表'
        ? items.map((x) => <Entry key={x.id} row={x} />)
        : [...new Set(items.map((x) => x.meta.分类 || '未分类'))].map((cat) => (
            <div key={cat} className="skillGroup">
              <h3>{cat}</h3>
              {(tab === '技能树' ? items : weak)
                .filter((x) => (x.meta.分类 || '未分类') === cat)
                .map((x) => (
                  <div key={x.id} className="path">
                    {paths(x).map((p) => (
                      <button key={p.id} className="skillNode" onClick={() => w.edit(p)}>
                        <strong>{p.title}</strong>
                        <small>
                          {p.meta.当前等级 || '未定级'} → {p.meta.目标等级?.slice(0, 2) || '未设目标'}
                        </small>
                      </button>
                    ))}
                    <button
                      className="text"
                      onClick={() =>
                        w.create('entry', {
                          group: '能力验证',
                          title: x.title + ' · 独立实现',
                          date: w.today,
                          links: [x.id],
                          meta: { 验证类型: '独立实现', 验证结果: '待验证' },
                        })
                      }
                    >
                      发起验证
                    </button>
                  </div>
                ))}
            </div>
          ))}
      {tab === '薄弱项与路线' && (
        <p>建议依次验证左侧前置知识，再尝试目标技能。打开技能可选五类验证任务。</p>
      )}
      <div className="actions">
        <input placeholder="新增自定义分类" value={field} onChange={(e) => name(e.target.value)} />
        <button className="btn" onClick={() => open(w, '能力地图', { 分类: field })}>
          添加技能
        </button>
      </div>
    </>
  )
}
function Jobs({ items }: { items: Row[] }) {
  const w = useSpace(),
    freq = new Map<string, number>()
  const samples = items.filter((x) => x.body || x.meta.硬性要求 || x.meta.加分项)
  samples.forEach((r) =>
    matchJobs(r, w.rows).forEach((x) => freq.set(x.name, 1 + (freq.get(x.name) || 0))),
  )
  const dates = samples.map(dateOf).sort()
  return (
    <div className="jobStats">
      <h3>岗位样本 · {samples.length}</h3>
      <p>
        {dates.length ? dates[0] + ' 至 ' + dates.at(-1) : '请先导入真实岗位描述'}　
        {[...new Set(samples.map((x) => x.source || x.url || '手动录入'))].join('、')}
      </p>
      <div className="actions wrap">
        {[...freq.entries()]
          .sort((a, b) => b[1] - a[1])
          .map(([s, n]) => (
            <span className="tag" key={s}>
              {s} × {n}
            </span>
          ))}
      </div>
      <small>按样本中出现的技能词统计。不能据此推断整体需求或薪资。原始岗位和来源可点开核对。</small>
      {samples.map((r) => (
        <details key={r.id}>
          <summary>{r.title} · 岗位差距</summary>
          {matchJobs(r, w.rows).map((x) => (
            <div key={x.name} className="entry">
              <b>{x.name}</b>
              <small>
                {x.where} · {x.state}
              </small>
              <button
                className="text"
                onClick={() =>
                  w.create('goal', {
                    title: '验证 ' + x.name,
                    links: [r.id],
                    criteria: '不依赖示例独立实现并解释原理',
                  })
                }
              >
                建立目标
              </button>
            </div>
          ))}
          <p>建议项目练习　选择岗位原文中的一项要求，做可重复演示的最小实现，记录测试输入与局限。</p>
        </details>
      ))}
    </div>
  )
}
function Analytics() {
  const w = useSpace(),
    [days, set] = useState(30)
  const groups = Array.from({ length: 6 }, (_, i) => {
    const end = shift(w.today, (-(5 - i) * days) / 6),
      start = shift(end, 1 - days / 6)
    const rows = w.rows.filter((x) => {
      const d = x.done || dateOf(x)
      return d >= start && d <= end
    })
    return {
      start,
      end,
      counts: [
        rows.filter((x) => x.kind === 'study').reduce((n, x) => n + Number(x.meta.实际分钟 || 0), 0),
        rows.filter((x) => x.kind === 'task' && x.done).length,
        rows.filter((x) => x.kind === 'project' && x.status === '已完成').length,
        rows.filter((x) => x.group === '能力验证' && x.meta.验证结果 === '通过').length,
        rows.filter((x) => x.group === '知识库').length,
        rows.filter((x) => ['领导与协作', '成长时间轴'].includes(x.group)).length,
      ],
    }
  })
  return (
    <>
      <Title title="成长分析">
        <select value={days} onChange={(e) => set(+e.target.value)}>
          {[30, 90, 180, 360].map((n) => (
            <option key={n} value={n}>
              近 {n} 天
            </option>
          ))}
        </select>
      </Title>
      <p className="tip">
        仅统计已登记事实。学习时间取学习记录的实际分钟，项目完成按最近修改日期归组。空白时段表示没有相应记录。
      </p>
      <section className="card">
        <h3>技术任务与练习中的 AI 参与</h3>
        <div className="actions wrap">
          {aiLevels.map((n) => (
            <span key={n} className="tag">
              {n} ·{' '}
              {
                w.rows.filter(
                  (x) =>
                    x.meta.AI参与 === n && dateOf(x) >= shift(w.today, 1 - days) && dateOf(x) <= w.today,
                ).length
              }
            </span>
          ))}
        </div>
        <p>
          {w.rows.some((x) => ['无法独立解释', 'AI 生成主要代码'].includes(x.meta.AI参与))
            ? '建议挑选一项曾依赖 AI 的练习，在不看示例的情况下重新实现并解释。'
            : '依据本人标注的参与程度统计，不用于评定技能等级。'}
        </p>
      </section>
      <div className="briefGrid">
        {['学习分钟', '任务完成', '已完成项目', '验证通过', '新增知识', '协作与经历'].map((title, i) => (
          <section className="card" key={title}>
            <h3>
              {title} · {groups.reduce((n, g) => n + g.counts[i], 0)}
            </h3>
            <div className="bars">
              {groups.map((g) => (
                <div title={g.start + ' 至 ' + g.end} key={g.end}>
                  <b>{g.counts[i]}</b>
                  <i
                    style={{
                      height: (g.counts[i] * 95) / Math.max(1, ...groups.map((h) => h.counts[i])) + 'px',
                    }}
                  />
                  <small>{g.end.slice(5)}</small>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
export function Hub({ view }: { view: string }) {
  const w = useSpace(),
    [g, id] = view.split(':'),
    [q, setQ] = useState(''),
    [sort, order] = useState('最新'),
    [filter, tab] = useState('全部'),
    [page, next] = useState(1),
    [project, select] = useState(''),
    [month, time] = useState(''),
    [selected, pick] = useState<string[]>([]),
    [dimension, dim] = useState(''),
    [axis, direction] = useState('')
  const prefs = ['个人档案', '自动化设置', 'AI 设置']
  if (prefs.includes(g)) return <Preferences name={g} />
  if (g === '外部服务') return <Services />
  if (g === '手机连接') return <Mobile />
  if (g === '成长分析') return <Analytics />
  if (g === 'AI 个人导师') return <Mentor id={id} />
  if (g === '智能简报' || g === '探索挑战') return <Brief challenge={g === '探索挑战'} />
  if (g === '信息源') return <Sources />
  if (g === '运行日志')
    return (
      <>
        <Title title={g} />
        <div className="card">
          <p>
            最近检查　{new Date(w.runtime.last).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })} ·
            每分钟检查
          </p>
          {w.runtime.logs.map((l, i) => (
            <div className="entry" key={i}>
              <div className="lineMain">
                <strong>{l.name}</strong>
                <small>{new Date(l.time).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}</small>
              </div>
              <p className={l.ok ? '' : 'danger'}>{l.detail}</p>
            </div>
          ))}
        </div>
      </>
    )
  if (g === '通知中心') {
    const list = notices(w.rows, w.today)
    return (
      <>
        <Title title={g}>
          <button className="btn" onClick={() => w.go('entry', '自动化设置')}>
            通知设置
          </button>
        </Title>
        <div className="card">
          {!list.length && <Blank text="暂无提醒" />}
          {list.map(({ r, text }, i) => (
            <div key={i}>
              <span className="tag">{text}</span>
              <Entry row={r} />
            </div>
          ))}
        </div>
      </>
    )
  }
  const radar = g === '信息雷达',
    knowledge = g === '知识库',
    portfolio = g === '作品集',
    timeline = g === '成长时间轴',
    board = g === '灵感孵化器',
    chat = g === '导师对话'
  const data = w.rows.filter((x) =>
    radar
      ? x.kind === 'opportunity'
      : x.group === g || (timeline && x.meta.时间轴 === '允许' && allowed(x)),
  )
  const items = data.filter(
    (x) =>
      filterText(x, q) &&
      (!axis || includes(x.meta.方向 || '', axis)) &&
      (!dimension || x.meta.能力维度 === dimension) &&
      (!month || dateOf(x).startsWith(month)) &&
      (!project || x.project === project || x.id === project) &&
      (filter === '全部' ||
        filter === '关联视图' ||
        (filter === '收藏' && x.starred) ||
        x.meta.阅读状态 === filter ||
        (filter === '未整理' && !x.meta.阅读状态)),
  )
  if (sort === '名称') items.sort((a, b) => a.title.localeCompare(b.title, 'zh'))
  if (sort === '记录日期' || timeline) items.sort((a, b) => dateOf(b).localeCompare(dateOf(a)))
  if (sort === '截止日期') items.sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))
  const visible = items.slice((page - 1) * 12, page * 12)
  const files = items.filter((x) => allowed(x) && selected.includes(x.id))
  return (
    <>
      <Title title={g}>
        <div className="actions wrap">
          {radar && (
            <button className="btn" onClick={() => w.go('entry', '信息源')}>
              来源管理
            </button>
          )}
          <button
            className="btn primary"
            onClick={() =>
              chat
                ? w.go('entry', 'AI 个人导师')
                : g === 'GitHub动态'
                  ? w.go('entry', '外部服务')
                  : open(w, g)
            }
          >
            <Plus />
            {chat ? '新对话' : g === 'GitHub动态' ? '导入' : '新增'}
          </button>
        </div>
      </Title>
      {g === '能力地图' && (
        <button className="text" onClick={() => w.go('entry', '能力验证')}>
          查看历次验证
          <ArrowRight />
        </button>
      )}
      {g === '技术经验' && (
        <p className="tip">
          按根本原因统计重复问题　
          {[...new Set(items.map((x) => x.meta.根本原因).filter(Boolean))]
            .map((k) => k + ' × ' + items.filter((x) => x.meta.根本原因 === k).length)
            .join('、') || '暂无记录'}
        </p>
      )}
      <section className="card">
        <div className="filters">
          <label className="searchBox">
            <Search />
            <input
              placeholder="搜索标题、标签、正文或错误信息"
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                next(1)
              }}
            />
          </label>
          <select value={sort} onChange={(e) => order(e.target.value)}>
            {['最新', '记录日期', '名称', '截止日期'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          {!radar && (
            <select
              value={project}
              onChange={(e) => {
                select(e.target.value)
                next(1)
              }}
            >
              <option value="">全部项目</option>
              {w.rows
                .filter((x) => x.kind === 'project')
                .map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
          )}
          {(timeline || g === '职业规划' || g === 'GitHub动态') && (
            <input
              type="month"
              aria-label="筛选年月"
              value={month}
              onChange={(e) => {
                time(e.target.value)
                next(1)
              }}
            />
          )}
        </div>
        {timeline && (
          <div className="filters">
            <input
              placeholder="按方向筛选"
              value={axis}
              onChange={(e) => {
                direction(e.target.value)
                next(1)
              }}
            />
            <select
              value={dimension}
              onChange={(e) => {
                dim(e.target.value)
                next(1)
              }}
            >
              <option value="">全部能力维度</option>
              {options.能力维度.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
        )}
        {knowledge && (
          <div className="tabs">
            {['全部', '收藏', '稍后阅读', '未整理', '关联视图'].map((x) => (
              <button
                className={x === filter ? 'on' : ''}
                key={x}
                onClick={() => {
                  tab(x)
                  next(1)
                }}
              >
                {x}
              </button>
            ))}
          </div>
        )}
        {portfolio && (
          <div className="actions">
            <small>仅手动选择的非私密作品会导出</small>
            <button
              disabled={!files.length}
              className="btn"
              onClick={() =>
                download(
                  '作品集.md',
                  files
                    .map(
                      (x) =>
                        '## ' +
                        x.title +
                        '\n' +
                        x.body +
                        '\n' +
                        Object.entries(x.meta)
                          .filter(([k]) => moduleFields.作品集.includes(k))
                          .map((y) => y.join('　'))
                          .join('\n'),
                    )
                    .join('\n\n'),
                )
              }
            >
              <Download />
              导出 {files.length} 项
            </button>
          </div>
        )}
        {g === '职业规划' && <Jobs items={items} />}
        {radar ? (
          <Radar items={items} />
        ) : g === '能力地图' ? (
          <Skills items={items} />
        ) : board ? (
          <div className="kanban">
            {stages.map((s) => (
              <div key={s}>
                <h3>{s}</h3>
                {items
                  .filter((x) => (x.meta.阶段 || stages[0]) === s)
                  .map((r) => (
                    <article key={r.id}>
                      <button onClick={() => w.edit(r)}>{r.title}</button>
                      <select
                        value={s}
                        onChange={(e) => {
                          const stage = e.target.value
                          w.run(async () => {
                            await w.save({ ...r, meta: { ...r.meta, 阶段: stage } })
                          })
                        }}
                      >
                        {stages.map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                      </select>
                    </article>
                  ))}
                <button className="text" onClick={() => open(w, g, { 阶段: s })}>
                  ＋ 加入此列
                </button>
              </div>
            ))}
          </div>
        ) : (
          <>
            {!visible.length && <Blank text="暂无匹配的记录" />}
            {visible.map((r) => (
              <div key={r.id} className={timeline ? 'timelineRow' : 'listV2'}>
                {timeline && (
                  <small>
                    {dateOf(r)} · {r.meta.能力维度 || r.group || labels[r.kind]}
                  </small>
                )}
                {portfolio && allowed(r) && (
                  <label className="inline">
                    <input
                      type="checkbox"
                      checked={selected.includes(r.id)}
                      onChange={(e) =>
                        pick(e.target.checked ? [...selected, r.id] : selected.filter((x) => x !== r.id))
                      }
                    />
                    加入作品集导出
                  </label>
                )}
                <Entry row={r} />
                {filter === '关联视图' && (
                  <div className="path">
                    {w.rows
                      .filter((x) => r.links.includes(x.id) || x.links.includes(r.id))
                      .map((x) => (
                        <button key={x.id} className="text" onClick={() => w.edit(x)}>
                          ↔ {x.title}
                        </button>
                      ))}
                  </div>
                )}
                {chat && (
                  <button className="text" onClick={() => w.go('entry', 'AI 个人导师:' + r.id)}>
                    继续或重新生成
                  </button>
                )}
              </div>
            ))}
            {items.length > 12 && (
              <div className="actions">
                <button className="btn" disabled={page === 1} onClick={() => next(page - 1)}>
                  上页
                </button>
                {page} / {Math.ceil(items.length / 12)}
                <button
                  className="btn"
                  disabled={page * 12 >= items.length}
                  onClick={() => next(page + 1)}
                >
                  下页
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </>
  )
}
