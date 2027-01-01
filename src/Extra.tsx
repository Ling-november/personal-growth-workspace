import { useState } from 'react'
import { Paperclip, Link2, Download } from 'lucide-react'
import { useSpace, api } from './state'
import { labels, shift, projectStatus, type Row, type Draft } from '../shared/model'
import { moduleFields, extraFields, options, privateModules, stages, checks } from '../shared/modules'
import { allowed, content, words, includes, matchJobs } from '../shared/insights'

export function file64(file: File) {
  if (file.size > 5242880) throw Error('文件超过 5 MB')
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1])
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
}
export function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 30000)
}
export const entry = (group: string, extra: Partial<Row> = {}): Draft => ({
  kind: 'entry',
  group,
  ...extra,
})
const short = [
  '启动',
  '进度百分比',
  '每日分钟',
  '预计分钟',
  '实际分钟',
  '复习间隔天数',
  '刷新间隔小时',
  '时间投入',
  '预计成本',
  '核实日期',
  '日期',
  '方向',
  '负责人',
  '目标职业',
  '行业',
  '企业',
  '岗位地点',
  '标签',
  '技术方向',
  '技能清单',
  '活动时间',
  '报名截止时间',
  '发布时间',
  '采集时间',
  '地点',
  '费用',
  '报名链接',
  '姓名',
  '身份',
  '难度',
  '选择器',
  '关键词',
  '分类',
  'GitHub 仓库',
  'GitHub 链接',
  '演示视频',
]
export function Extra({ d, set }: { d: Draft; set: (change: Partial<Row>) => void }) {
  const w = useSpace(),
    g = d.group || '',
    m = d.meta || {},
    k = d.kind
  const [q, search] = useState(''),
    [ocr, setOCR] = useState(false),
    [version, pick] = useState(0)
  const update = (key: string, value: string) => set({ meta: { ...m, [key]: value } })
  const links = d.links || []
  const skills = w.rows.filter((x) => x.group === '能力地图' && x.id !== d.id)
  const fields = k === 'entry' ? moduleFields[g] || [] : extraFields[k] || []
  const source = g === '信息源',
    privateOnly = privateModules.includes(g)
  const form = (name: string) => {
    const opts = options[name]
    const t = name.endsWith('日期')
      ? 'date'
      : name.endsWith('分钟') ||
          name.endsWith('小时') ||
          name.endsWith('天数') ||
          name.endsWith('百分比')
        ? 'number'
        : name === '开始时间' || name === '结束时间'
          ? 'time'
          : 'text'
    const multi = !opts && t === 'text' && !short.includes(name)
    return (
      <label key={name} className={multi ? 'full' : ''}>
        {name}
        {opts ? (
          <select value={m[name] || ''} onChange={(e) => update(name, e.target.value)}>
            <option value="">未设置</option>
            {opts.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        ) : multi ? (
          <textarea rows={2} value={m[name] || ''} onChange={(e) => update(name, e.target.value)} />
        ) : (
          <input
            value={m[name] || ''}
            type={t}
            min={t === 'number' ? 0 : undefined}
            max={name === '进度百分比' ? 100 : undefined}
            onChange={(e) => update(name, e.target.value)}
            placeholder={
              name === 'GitHub 仓库'
                ? '用户或组织/仓库'
                : name === '技能清单'
                  ? '用逗号分隔'
                  : k === 'opportunity'
                    ? '未知'
                    : ''
            }
          />
        )}
      </label>
    )
  }
  const reverse = w.rows.filter(
    (x) =>
      x.id !== d.id &&
      d.id &&
      (x.links.includes(d.id) || x.project === d.id || x.goal === d.id || x.task === d.id),
  )
  const files = d.attachments || []
  const canShare = !privateOnly && k !== 'report'
  return (
    <>
      {k !== 'report' && (
        <>
          {(k === 'entry' || k === 'opportunity') && (
            <div className="full actions wrap">
              {!source && (
                <button
                  disabled={!d.url}
                  className="btn"
                  type="button"
                  onClick={() =>
                    w.run(async () => {
                      const result = await api<Partial<Row>>('article', { url: d.url })
                      set({
                        title: d.title || result.title,
                        body: [d.body, result.body].filter(Boolean).join('\n'),
                      })
                      w.notify('已读取公开网页，保存前请核对')
                    })
                  }
                >
                  <Link2 />
                  读取公开网页
                </button>
              )}
              {g === '思考实验室' &&
                [7, 30, 90].map((n) => (
                  <button
                    type="button"
                    className="btn"
                    key={n}
                    onClick={() => update('复习日期', shift(w.today, n))}
                  >
                    {n} 天后回顾
                  </button>
                ))}
              {g === '能力地图' && <small>升级请填写证据，或勾选本人确认。不会根据时长自动评级。</small>}
            </div>
          )}
          {g === '知识库' && (
            <details className="full filePane">
              <summary>Markdown 预览</summary>
              {(d.body || '').split('\n').map((line, i) =>
                line.startsWith('# ') ? (
                  <h2 key={i}>{line.slice(2)}</h2>
                ) : line.startsWith('## ') ? (
                  <h3 key={i}>{line.slice(3)}</h3>
                ) : (
                  <p key={i} className="pre">
                    {line
                      .replace(/^[-*] /, '• ')
                      .split(/(\*\*.*?\*\*|`[^`]*`)/g)
                      .map((s, j) =>
                        s.startsWith('**') ? (
                          <b key={j}>{s.slice(2, -2)}</b>
                        ) : s.startsWith('`') ? (
                          <code key={j}>{s.slice(1, -1)}</code>
                        ) : (
                          s
                        ),
                      )}
                  </p>
                ),
              )}
            </details>
          )}
          {k === 'opportunity' && (
            <p className="tip full">
              正文可粘贴通知原文。海报可在下方附件区勾选本地 OCR 后导入。日期与报名条件请对照来源核实。
            </p>
          )}
          {fields.map(form)}
          {g === '能力地图' && (
            <>
              <label className="inline full">
                <input
                  type="checkbox"
                  checked={m.本人确认 === '是'}
                  onChange={(e) => update('本人确认', e.target.checked ? '是' : '否')}
                />
                本人确认当前评级
              </label>
              <label className="full">
                前置技能（按住 Ctrl 多选）
                <select
                  multiple
                  value={words(m.前置)}
                  onChange={(e) =>
                    update('前置', Array.from(e.target.selectedOptions, (x) => x.value).join(','))
                  }
                >
                  {skills.map((x) => (
                    <option value={x.id} key={x.id}>
                      {x.title}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          {!source && (
            <>
              {form('标签')}
              {['task', 'study', '能力验证', '技术经验'].includes(k === 'entry' ? g : k) &&
                form('AI参与')}
            </>
          )}
          {privateOnly ? (
            <p className="tip full">仅本人可见，不加入普通导出、报告或导师上下文。</p>
          ) : (
            <label className="inline">
              <input
                type="checkbox"
                checked={m.隐私 === '仅本人'}
                onChange={(e) => update('隐私', e.target.checked ? '仅本人' : '普通')}
              />
              仅本人可见
            </label>
          )}
          {canShare && (
            <>
              <label className="inline">
                <input
                  type="checkbox"
                  checked={m.时间轴 === '允许'}
                  onChange={(e) => update('时间轴', e.target.checked ? '允许' : '否')}
                />
                允许汇入成长时间轴
              </label>
              {['entry', 'opportunity'].includes(k) && (
                <label className="inline">
                  <input
                    type="checkbox"
                    checked={m.报告 === '允许'}
                    onChange={(e) => update('报告', e.target.checked ? '允许' : '否')}
                  />
                  允许引用到报告
                </label>
              )}
            </>
          )}
          {!source && (
            <details className="full filePane" open={k === 'entry' || k === 'opportunity'}>
              <summary>附件与文本导入 · {files.length} 个</summary>
              <label className="inline">
                <input type="checkbox" checked={ocr} onChange={(e) => setOCR(e.target.checked)} />
                本地 OCR 识别图片文字
              </label>
              <label className="btn fileBtn">
                <Paperclip />
                选择附件
                <input
                  type="file"
                  accept=".pdf,.txt,.md,.png,.jpg,.jpeg,.cpp,.py,.log"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (file)
                      w.run(async () => {
                        w.notify(ocr ? '正在本机识别，请稍候…' : '正在读取附件…')
                        const f = await api<{ id: string; name: string; text: string }>('upload', {
                          name: file.name,
                          data: await file64(file),
                          ocr,
                        })
                        set({
                          attachments: [...files, { id: f.id, name: f.name }],
                          title: d.title || file.name,
                          body: [d.body, f.text].filter(Boolean).join('\n').slice(0, 100000),
                        })
                        w.notify('附件已读取，保存前请检查正文')
                      })
                  }}
                />
              </label>
              <small>
                单个文件 ≤ 5 MB。PDF 提取前 25 页，文本直接追加到正文。图片识别后请人工核对。
              </small>
              {files.map((f) => (
                <div className="actions" key={f.id}>
                  <a className="text" href={'/api/files/' + f.id} download>
                    <Download />
                    {f.name}
                  </a>
                  <button
                    type="button"
                    className="text danger"
                    onClick={() => set({ attachments: files.filter((x) => x.id !== f.id) })}
                  >
                    解除关联
                  </button>
                </div>
              ))}
            </details>
          )}
          {!source && (
            <details className="full filePane">
              <summary>
                关联其他记录（已选 {links.length} · 反向 {reverse.length}）
              </summary>
              <input
                placeholder="搜索知识、技能、任务、项目或其他记录"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              {w.rows
                .filter(
                  (x) =>
                    x.id !== d.id &&
                    x.group !== '信息源' &&
                    (links.includes(x.id) || includes(x.title, q)),
                )
                .sort((a, b) => Number(links.includes(b.id)) - Number(links.includes(a.id)))
                .slice(0, 35)
                .map((x) => (
                  <label key={x.id} className="inline">
                    <input
                      type="checkbox"
                      checked={links.includes(x.id)}
                      onChange={(e) =>
                        set({
                          links: e.target.checked ? [...links, x.id] : links.filter((id) => id !== x.id),
                        })
                      }
                    />
                    {x.group || labels[x.kind]} · {x.title}
                  </label>
                ))}
            </details>
          )}
        </>
      )}
      {!!d.history?.length && (
        <details className="full filePane">
          <summary>版本历史（{d.history.length}）</summary>
          <select value={version} onChange={(e) => pick(+e.target.value)}>
            {d.history.map((h, i) => (
              <option key={i} value={i}>
                {new Date(h.at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
              </option>
            ))}
          </select>
          <p className="pre">
            {d.history[version].body +
              '\n' +
              Object.entries(d.history[version].meta)
                .map((x) => x.join(' · '))
                .join('\n')}
          </p>
          <button
            type="button"
            className="text"
            onClick={() => {
              const x = d.history![version]
              set({ body: x.body, meta: x.meta, title: x.title })
            }}
          >
            载入旧版到编辑框
          </button>
        </details>
      )}
      {k === 'report' && (
        <button
          className="text"
          type="button"
          onClick={() =>
            w.run(async () => {
              await navigator.clipboard.writeText(d.title + '\n' + d.body)
              w.notify('已复制')
            })
          }
        >
          复制报告正文
        </button>
      )}
    </>
  )
}
export function RowActions({ row: r }: { row: Row }) {
  const w = useSpace(),
    [check, setCheck] = useState(checks[0])
  const g = r.group,
    k = r.kind,
    m = r.meta || {}
  const links = [r.id],
    project = k === 'project' ? r.id : r.project
  const base = { links, project, date: w.today, title: r.title }
  const newEntry = (name: string, extra: Partial<Row> = {}) =>
    w.create('entry', { ...base, group: name, ...extra })
  const task = (title = r.title, due = r.due || w.today) => w.create('task', { ...base, title, due })
  const button = (label: string, fn: () => void) => (
    <button key={label} className="btn" type="button" onClick={fn}>
      {label}
    </button>
  )
  const add = (name: string, label = '转为' + name) =>
    button(label, () => newEntry(name, { body: r.body, url: r.url, source: r.source }))
  const related = w.rows.filter(
    (x) =>
      x.id !== r.id &&
      (r.links?.includes(x.id) ||
        x.links.includes(r.id) ||
        [r.project, r.task, r.goal].includes(x.id) ||
        [x.task, x.goal, x.project].includes(r.id)),
  )
  const keywords = words(m.标签 || m.根本原因 || r.title).filter((x) => x.length >= 2)
  const similar = w.rows
    .filter((x) => x.id !== r.id && x.group === g && keywords.some((t) => includes(content(x), t)))
    .slice(0, 5)
  const tasks = (m.会议纪要 || r.body || '')
    .split(/\n/)
    .filter((x) => /待办|行动|负责|需要|TODO|计划|明天|跟进/i.test(x))
  const issue = (r.body || '')
    .split(/\n/)
    .filter((x) => /错误|故障|报错|问题|失败|异常|bug|error/i.test(x))
    .join('\n')
  const gaps = matchJobs(r, w.rows).filter((x) => x.state !== '已经掌握')
  const validate = () =>
    newEntry('能力验证', {
      title: r.title + ' · ' + check,
      meta: { 验证类型: check, 验证结果: '待验证' },
      body:
        '请针对「' +
        r.title +
        '」' +
        [
          '用自己的话解释核心机制，并给一个反例。',
          '不参考现成实现，完成最小可运行示例并列出输入输出。',
          '复现一个错误，记录定位、修复与回归测试。',
          '迁移到另一个项目，解释需要修改的假设。',
          '向初学者做三分钟讲解，并回答两个追问。',
        ][checks.indexOf(check)],
    })
  const mentor = () => w.go('entry', 'AI 个人导师:' + r.id)
  const draft = (type: string) =>
    button(type, () => {
      const text = [
        r.title,
        ...[r.body, m.背景, m.个人职责, m.实际贡献, m.难点, m.解决方案, m.量化成果, r.url].filter(
          Boolean,
        ),
      ].join('\n')
      newEntry('知识库', {
        title: type + ' · ' + r.title,
        body:
          type === '技术面试追问'
            ? '在「' + r.title + '」中你具体负责哪一部分？如何复现和验证结果？有哪些替代方案？'
            : type === '简历素材'
              ? [r.title, m.个人职责, m.实际贡献, m.量化成果].filter(Boolean).join(' · ')
              : text,
      })
    })
  return (
    <div className="full rowTools">
      <small>以已保存的记录为准，跳转前请先保存修改。</small>
      <div className="actions wrap">
        {allowed(r) && g !== '智能简报' && button('请教导师', mentor)}
        {k === 'project' &&
          button('目标与里程碑', () =>
            w.create('goal', {
              ...base,
              points: (m.里程碑 || '')
                .split('\n')
                .filter(Boolean)
                .slice(0, 40)
                .map((name) => ({ name: name.slice(0, 120), done: false, weight: 1 })),
            }),
          )}
        {k === 'project' && (
          <>
            {button('添加项目任务', () => task('', projectStatus(r) === '未开始' ? '' : r.due || w.today))}
            {button('沉淀作品', () =>
              newEntry('作品集', {
                body: r.body,
                meta: {
                  背景: r.body.slice(0, 1000),
                  技术栈: r.stack,
                  个人职责: r.role,
                  'GitHub 链接': m['GitHub 仓库'] ? 'https://github.com/' + m['GitHub 仓库'] : '',
                },
              }),
            )}
            {add('成长时间轴', '记录经历')}
            {add('领导与协作', '记录协作')}
          </>
        )}
        {k === 'study' && (
          <>
            {add('知识库', '提取笔记')}
            {button('提取技术问题', () => newEntry('技术经验', { body: issue || r.body }))}
            {button('提取任务', () => task(tasks[0] || r.title))}
            {project &&
              button('项目进度草稿', () => w.create('item', { ...base, group: '复盘', body: r.body }))}
          </>
        )}
        {k === 'opportunity' && (
          <>
            {button('加入日历', () =>
              newEntry('重要日程', {
                date: m.活动日期 || r.due || w.today,
                meta: { 地点: m.地点 || '' },
              }),
            )}
            {button('创建任务', () => task())}
            {add('人物与团队', '保存主办方')}
            {add('成长时间轴', '记录参与')}
            {add('知识库', '活动复盘')}
            {add('职业规划', '转岗位样本')}
          </>
        )}
        {['技术经验', '知识库', '学习计划', '探索挑战', '能力地图', '思考实验室'].includes(g) &&
          button('创建后续任务', () => task(r.title, m.复习日期 || r.due || w.today))}
        {['技术经验', '知识库', '能力地图', '思考实验室'].includes(g) &&
          button('完成本次复习', () =>
            w.run(async () => {
              await w.save({
                ...r,
                meta: {
                  ...m,
                  练习日期: w.today,
                  复习日期: shift(w.today, Math.max(1, Number(m.复习间隔天数 || 7))),
                },
              })
              w.open(null)
              w.notify('下次复习已安排')
            }),
          )}
        {g === '能力地图' && (
          <>
            <select aria-label="验证类型" value={check} onChange={(e) => setCheck(e.target.value)}>
              {checks.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            {button('我真的学会了吗', validate)}
          </>
        )}
        {g === '能力验证' &&
          r.links
            .map((id) => w.lookup(id))
            .filter((x) => x?.group === '能力地图')
            .map((x) =>
              button('更新证据 · ' + x!.title, () =>
                w.open({
                  ...x!,
                  links: [...new Set([...x!.links, r.id])],
                  meta: {
                    ...x!.meta,
                    练习日期: w.today,
                    掌握证据: [
                      x!.meta.掌握证据,
                      r.title + ' · ' + (m.验证结果 || '待验证') + ' ' + (m.掌握证据 || ''),
                    ]
                      .filter(Boolean)
                      .join('\n'),
                  },
                }),
              ),
            )}
        {g === '灵感孵化器' &&
          button('转为项目', () =>
            w.create('project', {
              ...base,
              body: r.body,
              stack: m.技术方案,
              meta: {
                里程碑: m.最小可用版本 || '完成原型并验证需求',
                下一步: '验证目标用户的实际需求',
                任务草稿: '访谈目标用户\n开发最小原型\n收集反馈并复盘',
              },
            }),
          )}
        {g === '领导与协作' && (
          <>
            {button('拟定协作练习', () =>
              task(
                m.意见分歧
                  ? '对照分歧梳理共同目标并约定验证办法'
                  : m.反馈
                    ? '整理反馈并提出一项可检查的改进'
                    : '围绕「' + r.title + '」准备一次组内技术分享',
              ),
            )}
            {button('整理会议', () =>
              newEntry('领导与协作', {
                title: '会议整理 · ' + r.title,
                body: '会议原文\n' + (m.会议纪要 || r.body) + '\n行动项\n' + tasks.join('\n'),
              }),
            )}
            {tasks.map((t) => button('行动项 · ' + t.slice(0, 24), () => task(t.slice(0, 160))))}
          </>
        )}
        {g === '学习计划' &&
          button('新建阶段目标', () =>
            w.create('goal', {
              ...base,
              due: r.due,
              criteria: m.完成标准,
              body: m.计划步骤,
              points: (m.计划步骤 || '')
                .split('\n')
                .filter(Boolean)
                .slice(0, 25)
                .map((name) => ({ name: name.slice(0, 120), done: false, weight: 1 })),
            }),
          )}
        {g === '职业规划' &&
          button('生成学习目标', () =>
            w.create('goal', {
              ...base,
              title: '岗位准备 · ' + r.title,
              points: gaps.map((x) => ({ name: '独立验证 ' + x.name, weight: 1, done: false })),
              body: gaps.map((x) => x.name + ' · ' + x.state).join('\n'),
            }),
          )}
        {g === '作品集' && ['简历素材', '项目介绍', '技术面试追问', '经历总结'].map(draft)}
        {k === 'project' &&
          m.任务草稿
            ?.split('\n')
            .filter(Boolean)
            .map((t) => button('＋ ' + t, () => task(t)))}
        {k === 'entry' &&
          allowed(r) &&
          button('导出 Markdown', () =>
            download(
              r.title + '.md',
              '# ' +
                r.title +
                '\n\n' +
                r.body +
                '\n\n' +
                Object.entries(m)
                  .map((x) => x.join(' · '))
                  .join('\n\n'),
            ),
          )}
      </div>
      {related.length > 0 && (
        <details>
          <summary>关联与反向引用 · {related.length}</summary>
          {related.map((x) => button(x.title, () => w.edit(x)))}
        </details>
      )}
      {['技术经验', '知识库'].includes(g) && similar.length > 0 && (
        <details>
          <summary>相似条目 · {similar.length}</summary>
          {similar.map((x) => button(x.title, () => w.edit(x)))}
        </details>
      )}
    </div>
  )
}
export { stages }
