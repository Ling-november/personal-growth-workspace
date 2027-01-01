import { Voice } from './Voice'
import { useState, type FormEvent } from 'react'
import { Plus, Sparkles, Trash2, Download, RefreshCw } from 'lucide-react'
import { labels, monday, descendants, projectStatus, setProjectStatus, type Draft, type Row } from '../shared/model'
import { useSpace, api, ModalBox } from './state'
import { reports } from '../shared/modules'
import { Extra, RowActions } from './Extra'
import { Progress } from './elements'

export function Generate() {
  const w = useSpace(),
    [group, setGroup] = useState('个人日报'),
    [project, setP] = useState(''),
    [date, setD] = useState(w.today),
    [due, setE] = useState(w.today)
  const matches = w.rows.filter(
    (x) => x.kind === 'study' && x.date >= date && x.date <= due && (!project || x.project === project),
  )
  return (
    <ModalBox title="生成报告">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          w.run(async () => {
            const r = await api<Row>('report', { group, date, due, project })
            await w.reload()
            w.open(r)
            w.notify('已生成草稿，请核对原始记录')
          })
        }}
      >
        <div className="pad formGrid">
          <label className="full">
            报告模板
            <select
              value={group}
              onChange={(e) => {
                setGroup(e.target.value)
                const g = e.target.value
                const month = Number(w.today.slice(5, 7))
                const step = g === '季度报告' ? 3 : g === '学期总结' ? 6 : 12
                setD(
                  g === '个人日报'
                    ? w.today
                    : g.includes('周报')
                      ? monday(w.today)
                      : g === '月报'
                        ? w.today.slice(0, 8) + '01'
                        : w.today.slice(0, 5) +
                          String(Math.floor((month - 1) / step) * step + 1).padStart(2, '0') +
                          '-01',
                )
                setE(w.today)
              }}
            >
              {reports.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label>
            开始日期
            <input type="date" required value={date} onChange={(e) => setD(e.target.value)} />
          </label>
          <label>
            结束日期
            <input type="date" required value={due} onChange={(e) => setE(e.target.value)} />
          </label>
          <label className="full">
            按项目筛选
            <select value={project} onChange={(e) => setP(e.target.value)}>
              <option value="">全部项目</option>
              {w.rows
                .filter((x) => x.kind === 'project')
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
            </select>
          </label>
          <div className="tip full">
            区间内有 {matches.length}{' '}
            条学习记录。已完成任务以勾选日期为准，计划单独列出。私人日记不会参与生成。
          </div>
        </div>
        <footer>
          <button className="btn primary" disabled={w.busy}>
            生成草稿
          </button>
        </footer>
      </form>
    </ModalBox>
  )
}
export function Editor({ initial }: { initial: Draft }) {
  const w = useSpace(),
    [d, update] = useState(initial),
    [suggest, setSuggest] = useState(''),
    [asking, setAsking] = useState(false)
  const k = d.kind,
    report = k === 'report',
    study = k === 'study',
    diary = k === 'diary',
    task = k === 'task',
    goal = k === 'goal',
    project = k === 'project',
    opp = k === 'opportunity',
    item = k === 'item'
  const [dictating, setDictating] = useState(false)
  const [field, chooseField] = useState<'title' | 'body'>(
    study || diary || report || initial.title ? 'body' : 'title',
  )
  const [filename, setName] = useState(
    w.settings.filename
      .replaceAll('{日期}', d.due || w.today)
      .replaceAll('{标题}', d.title || '')
      .replaceAll('{开始}', d.date || ''),
  )
  const set = (change: Partial<Row>) => update((old) => ({ ...old, ...change }))
  const value = (key: keyof Row) => String(d[key] ?? '')
  const input = (
    key: keyof Row,
    label: string,
    type = 'text',
    wide = false,
    required = false,
    placeholder = '',
  ) => (
    <label className={wide ? 'full' : ''}>
      {label}
      <input
        onFocus={() => { if (key === 'title' && !dictating) chooseField('title') }}
        type={type}
        value={value(key)}
        required={required}
        placeholder={placeholder}
        maxLength={key === 'title' ? 160 : 2000}
        onChange={(e) => set({ [key]: e.target.value })}
      />
    </label>
  )
  const select = (key: keyof Row, label: string, items: string[], wide = false) => (
    <label className={wide ? 'full' : ''}>
      {label}
      <select value={value(key) || items[0]} onChange={(e) => set({ [key]: e.target.value })}>
        {items.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  )
  const assoc = (key: 'project' | 'goal' | 'task' | 'parent', label: string, wide = false) => {
    const options = w.rows.filter(
      (x) =>
        x.kind === (key === 'parent' ? 'goal' : key) &&
        (key === 'project' || !d.project || d.project === x.project) &&
        !(key === 'parent' && d.id && descendants(w.rows, d.id).has(x.id)),
    )
    return (
      <label className={wide ? 'full' : ''}>
        {label}
        <select
          value={value(key)}
          required={item}
          onChange={(e) => {
            const id = e.target.value
            if (key === 'project') set({ project: id, parent: '', goal: '', task: '' })
            else set({ [key]: id, project: w.lookup(id)?.project ?? d.project })
          }}
        >
          <option value="">{item ? '请选择项目' : '不关联'}</option>
          {options.map((x) => (
            <option key={x.id} value={x.id}>
              {x.title}
            </option>
          ))}
        </select>
      </label>
    )
  }
  function dismiss() {
    if (w.busy) return
    if (
      (JSON.stringify(initial) === JSON.stringify(d) && !suggest) ||
      confirm('放弃编辑并关闭？未保存的内容将丢失。')
    )
      w.open(null)
  }
  const points = d.points || []
  function changePoint(i: number, x: Partial<Row['points'][number]>) {
    set({ points: points.map((p, j) => (i === j ? { ...p, ...x } : p)) })
  }
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (asking || dictating) return
    await w.run(async () => {
      const title = d.title?.trim() || (study || diary ? d.body?.trim().split('\n')[0].slice(0, 50) : '')
      await w.save({ ...d, title })
      if (d.quick) window.dispatchEvent(new Event('quick-saved'))
      w.open(null)
      w.notify(report && d.confirmed ? '报告已确认' : '已保存' + labels[k])
    })
  }
  async function download(format: string) {
    const saved = await w.save(d)
    update(saved)
    const name = (filename || saved.title).replace(/[<>:"/\\|?*]/g, '_')
    const resp = await fetch(
      '/api/report/' + saved.id + '/' + format + '?name=' + encodeURIComponent(name),
    )
    if (!resp.ok) throw Error((await resp.json()).error)
    const link = document.createElement('a')
    link.download = name + '.' + format
    link.href = URL.createObjectURL(await resp.blob())
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 30000)
    w.notify('已保存并导出 ' + format.toUpperCase())
  }
  return (
    <ModalBox
      close={dismiss}
      title={(d.id ? '编辑' : '新建') + (item || k === 'entry' ? d.group : labels[k])}
      wide={report || goal || k === 'entry' || opp}
    >
      <form onSubmit={submit}>
        <div className="pad formGrid">
          {diary && (
            <div className="tip full">
              仅在私人日记中可见。日记不参与全局搜索、报告、普通导出或 AI 整理。
            </div>
          )}
          {report && (
            <div className="tip full">
              {d.group}　{d.date} 至 {d.due}　{w.lookup(d.project)?.title || '全部项目'} ·{' '}
              {d.confirmed ? '已确认' : '草稿'}
            </div>
          )}
          {!w.runtime.remote && <div className="full voiceTools">
            <Voice pending={setDictating} target={field === 'title' ? ' · 标题' : ' · 正文'}
              insert={text => {
                update(old => {
                  if (field === 'body') return {...old, body: old.body ? old.body + '\n' + text : text}
                  const title = (old.title || '') + text
                  return {...old, title: title.slice(0,160),
                    body: title.length > 160 ? [old.body, title.slice(160)].filter(Boolean).join('\n') : old.body}
                })
                chooseField('body')
              }} />
            <small>点标题或正文选择输入位置 · Ctrl + Shift + 空格</small>
          </div>}
          {input(
            'title',
            study || diary
              ? '标题（可选）'
              : task
                ? '任务名称'
                : project
                  ? '项目名称'
                  : goal
                    ? '目标名称'
                    : '标题',
            'text',
            true,
            !study && !diary,
            study || diary ? '留空使用正文首行' : '',
          )}
          {project && (
            <label>
              状态
              <select aria-label="状态" value={projectStatus(d)} onChange={(e) => set(setProjectStatus(d, e.target.value))}>
                {['进行中', '未开始', '暂停', '已完成', '归档', '放弃'].map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          )}
          {(goal || d.group === '学习计划') &&
            select('status', '状态', ['进行中', '暂停', '已完成', '归档', '放弃'])}
          {project && input('role', '个人职责')}
          {project && input('stack', '技术栈 / 团队成员', 'text', true)}
          {goal &&
            select('group', '计划周期', [
              '长期愿景',
              '大学四年',
              '年度目标',
              '学期计划',
              '月度计划',
              '周计划',
              '每日计划',
            ])}
          {(study || task || goal || item || (k === 'entry' && d.group !== '信息源')) &&
            assoc('project', '关联项目', item)}
          {goal && assoc('parent', '上级目标')}
          {task && assoc('goal', '关联目标')}
          {study && assoc('task', '关联任务')}
          {(goal || diary || study || (k === 'entry' && d.group !== '信息源')) &&
            input('date', goal ? '开始日期' : '记录日期', 'date', !goal && k !== 'entry', !goal)}
          {(task || goal || opp || project || (k === 'entry' && d.group !== '信息源')) &&
            input('due', '截止日期', 'date', project)}
          {(task || goal || d.group === '学习计划') && select('priority', '优先级', ['高', '中', '低'])}
          {goal && input('criteria', '完成标准', 'text', true)}
          {task && (
            <>
              <label className="inline">
                <input
                  type="checkbox"
                  checked={d.focus === w.today}
                  onChange={(e) => set({ focus: e.target.checked ? w.today : '' })}
                />
                今日重点（最多三件）
              </label>
              <label className="inline">
                <input
                  type="checkbox"
                  checked={!!d.done}
                  onChange={(e) => set({ done: e.target.checked ? w.today : '' })}
                />
                已完成 {d.done}
              </label>
            </>
          )}
          {opp && (
            <label>
              站内提醒
              <select value={d.remind ?? -1} onChange={(e) => set({ remind: Number(e.target.value) })}>
                {[-1, 0, 1, 2, 3, 7, 14, 30].map((n) => (
                  <option key={n} value={n}>
                    {n < 0 ? '不提醒' : n === 0 ? '截止当天' : '提前 ' + n + ' 天'}
                  </option>
                ))}
              </select>
            </label>
          )}
          {opp && input('source', '信息来源', 'text', false, false, '未知')}
          {opp && (
            <label className="inline">
              <input
                type="checkbox"
                checked={!!d.starred}
                onChange={(e) => set({ starred: e.target.checked })}
              />
              加入收藏
            </label>
          )}
          {k === 'entry' && (
            <>
              <label className="inline">
                <input
                  type="checkbox"
                  checked={!!d.starred}
                  onChange={(e) => set({ starred: e.target.checked })}
                />
                收藏
              </label>
              {input('source', '来源')}
            </>
          )}
          {(opp || item || k === 'entry') && input('url', '原始链接', 'url', true, false, 'https://')}
          <label className="full">
            {study
              ? '学习内容 · 支持 Markdown 文本'
              : diary
                ? '日记正文'
                : report
                  ? '报告正文'
                  : goal
                    ? '动机、阻碍和下一步'
                    : '详细描述'}
            <textarea
              placeholder={study && d.task ? '这次做了什么？\n看到了什么结果，或卡在哪里？\n下一步打算试什么？' : ''}
              required={diary || study || report}
              onFocus={() => { if (!dictating) chooseField('body') }}
              value={value('body')}
              rows={report ? 12 : study || diary ? 7 : 3}
              maxLength={100000}
              onChange={(e) => set({ body: e.target.value })}
            />
          </label>
          {!diary && <Extra d={d} set={set} />}
          {d.id && !diary && <RowActions row={d as Row} />}
          {study &&
            (w.ai ? (
              <div className="full ai">
                <button
                  className="btn"
                  type="button"
                  disabled={asking || !d.body?.trim()}
                  onClick={() =>
                    w.run(async () => {
                      if (!confirm('只将当前学习内容发送到配置的模型服务。确认不含敏感信息并继续？'))
                        return
                      setAsking(true)
                      try {
                        setSuggest((await api<{ text: string }>('organize', { text: d.body })).text)
                      } finally {
                        setAsking(false)
                      }
                    })
                  }
                >
                  <Sparkles />
                  {asking ? '正在整理…' : 'AI 整理'}
                </button>
                {suggest && (
                  <>
                    <label>
                      建议稿 · 请逐项检查事实
                      <textarea rows={6} value={suggest} onChange={(e) => setSuggest(e.target.value)} />
                    </label>
                    <button
                      className="text"
                      type="button"
                      onClick={() => {
                        set({ body: suggest })
                        setSuggest('')
                      }}
                    >
                      采用建议稿，继续编辑
                    </button>
                  </>
                )}
              </div>
            ) : (
              <small className="full">当前使用本地记录。配置模型后可选用 AI 整理。</small>
            ))}
          {goal && (
            <div className="full points">
              <h3>里程碑与权重</h3>
              <p>
                完成进度 = 已完成权重 ÷ 全部权重。每项关联任务计 1，包含下级目标。没有任务或里程碑时为
                0%。
              </p>
              {d.id && <Progress row={{ ...w.lookup(d.id)!, points }} />}
              {points.map((p, i) => (
                <div className="inline" key={i}>
                  <input
                    type="checkbox"
                    aria-label="里程碑完成"
                    checked={p.done}
                    onChange={(e) => changePoint(i, { done: e.target.checked })}
                  />
                  <input
                    required
                    placeholder="里程碑名称"
                    maxLength={120}
                    value={p.name}
                    onChange={(e) => changePoint(i, { name: e.target.value })}
                  />
                  <input
                    aria-label="权重"
                    type="number"
                    min="0.01"
                    step="0.01"
                    max="10000"
                    required
                    value={p.weight || ''}
                    onChange={(e) => changePoint(i, { weight: Number(e.target.value) })}
                  />
                  <button
                    type="button"
                    className="icon"
                    aria-label="移除里程碑"
                    onClick={() => set({ points: points.filter((_, j) => j !== i) })}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="text"
                onClick={() => set({ points: [...points, { name: '', done: false, weight: 1 }] })}
              >
                <Plus />
                添加里程碑
              </button>
            </div>
          )}
          {report && (
            <>
              <details className="full">
                <summary>核对来源（{d.refs?.length}）</summary>
                {d.refs?.map((id, i) => {
                  const x = w.lookup(id)
                  return (
                    <p key={id}>
                      [{i + 1}]{' '}
                      {x
                        ? x.title + ' · ' + (x.done || x.date || x.due) + ' ' + x.body
                        : '来源已移至回收站'}
                    </p>
                  )
                })}
              </details>
              <label className="inline full">
                <input
                  type="checkbox"
                  checked={!!d.confirmed}
                  onChange={(e) => set({ confirmed: e.target.checked })}
                />
                我已核对内容，确认此报告
              </label>
              <label className="full">
                文件名（不含扩展名）
                <input maxLength={120} value={filename} onChange={(e) => setName(e.target.value)} />
              </label>
              <div className="actions full wrap">
                {['md', 'pdf', 'docx'].map((f) => (
                  <button
                    type="button"
                    className="btn"
                    key={f}
                    disabled={w.busy}
                    onClick={() => w.run(() => download(f))}
                  >
                    <Download />
                    {f === 'md' ? 'Markdown' : f.toUpperCase()}
                  </button>
                ))}
                {!d.confirmed && (
                  <button
                    type="button"
                    className="text"
                    onClick={() =>
                      w.run(async () => {
                        if (!confirm('按当前记录重新生成并覆盖此草稿？')) return
                        const r = await api<Row>('report', d)
                        update(r)
                        await w.reload()
                        w.notify('已重新生成')
                      })
                    }
                  >
                    <RefreshCw />
                    重新生成
                  </button>
                )}
              </div>
              <small className="full">导出会同时保存当前内容。文件仅下载到本机。</small>
            </>
          )}
        </div>
        <footer>
          {d.id && (
            <button
              type="button"
              className="text danger push"
              onClick={() =>
                w.run(async () => {
                  if (confirm('移到回收站？')) {
                    await w.save(d, true)
                    w.open(null)
                    if (project) w.go('project')
                    w.notify('已移到回收站')
                  }
                })
              }
            >
              <Trash2 />
              删除
            </button>
          )}
          <button className="btn" type="button" onClick={dismiss}>
            取消
          </button>
          <button className="btn primary" disabled={w.busy || asking || dictating}>
            {report ? (d.confirmed ? '确认保存' : '保存草稿') : '保存'}
          </button>
        </footer>
      </form>
    </ModalBox>
  )
}
