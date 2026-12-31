import { useEffect, useState } from 'react'
import {
  Smartphone,
  ArrowUp,
  ArrowDown,
  ShieldCheck,
  Calendar,
  GitBranch,
  Download,
  Send,
  Search,
  RefreshCw,
} from 'lucide-react'
import { api, useSpace } from './state'
import { Heading, Blank } from './elements'
import { Title } from './Pages'
import { labels, shift, type Draft } from '../shared/model'
import { allowed, content, includes, words } from '../shared/insights'
import { reports, briefSections, modes, dimensions } from '../shared/modules'
import { download } from './Extra'

type Connection = {
  addresses: string[]
  url: string
  code: string
  fingerprint: string
  qr: string
  until: number
}
export function Mobile() {
  const w = useSpace(),
    [state, set] = useState<Connection>(),
    [ip, choose] = useState('')
  const load = () =>
    w.run(async () => {
      const s = await api<Connection>('mobile')
      set(s)
      choose(ip || s.addresses[0] || '')
    })
  useEffect(() => {
    if (!w.runtime.remote) load()
  }, [])
  if (w.runtime.remote)
    return (
      <div className="card">
        <h2>已配对电脑</h2>
        <p>请在电脑端关闭连接。会话最长 8 小时。</p>
      </div>
    )
  return (
    <>
      <Title title="手机连接">
        <button className="btn" onClick={load}>
          <RefreshCw />
          刷新状态
        </button>
      </Title>
      <div className="setGrid">
        <section className="card settings">
          <Heading icon={Smartphone} title={state?.url ? '等待或已完成配对' : '本机专用 · 尚未共享'} />
          {!state ? (
            <p>正在读取网络…</p>
          ) : !state.url ? (
            <>
              <p>
                手机和电脑连接同一个可信的私人
                Wi-Fi。请勿在公共或校园共享网络直接开启。开启后仅在选中的地址提供临时 HTTPS 服务。
              </p>
              <select value={ip} onChange={(e) => choose(e.target.value)}>
                {state.addresses.map((a) => (
                  <option key={a}>{a}</option>
                ))}
              </select>
              {ip ? (
                <button
                  className="btn primary"
                  disabled={w.busy}
                  onClick={() =>
                    w.run(async () => {
                      if (confirm('仅在自己的可信局域网使用。开启最长 8 小时的 HTTPS 配对入口？'))
                        set(await api<Connection>('mobile', { ip }))
                    })
                  }
                >
                  开启手机配对
                </button>
              ) : (
                <p>未找到私人局域网地址。请连接 Wi-Fi 后刷新。</p>
              )}
            </>
          ) : (
            <>
              <img className="pairQR" alt="仅包含地址的配对二维码" src={state.qr} />
              <strong>{state.url}</strong>
              <p className="pre">证书 SHA-256 指纹　{state.fingerprint}</p>
              <h2>{state.code ? '一次性配对码　' + state.code : '配对码已使用'}</h2>
              <p>
                截止 {new Date(state.until).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })}
                ，刷新状态可确认是否配对。不要分享此页截图。
              </p>
              <button
                className="btn danger"
                onClick={() => w.run(async () => set(await api<Connection>('mobile', { stop: true })))}
              >
                关闭连接并注销手机
              </button>
            </>
          )}
        </section>
        <section className="card settings">
          <Heading icon={ShieldCheck} title="如何安全连接" />
          <p>
            1. 电脑保持开机并运行工作台。127.0.0.1 只代表当前设备，所以同一地址放在手机上不能连接电脑。
          </p>
          <p>2. 确认使用可信的私人网络。如果系统防火墙询问，仅允许专用网络。勿启用路由器端口转发。</p>
          <p>
            3. 开启后扫码，用手机浏览器核实地址和本次证书的 SHA-256
            指纹。自签证书可能触发警告。无法核对、指纹不同或浏览器阻止时不要继续，请改用 README 中的 USB
            方案或受信任证书。
          </p>
          <p>
            4.
            仅输入电脑上显示的一次性配对码。输错六次锁定，关闭连接后重新配对。仅允许一台已配对手机访问个人内容，不允许修改服务配置或执行恢复。
          </p>
          <p>
            5. 无法连接时检查同一网络、客户端隔离、专用网络防火墙与设备休眠。使用结束请立即关闭连接。
          </p>
        </section>
      </div>
    </>
  )
}
export function Preferences({ name }: { name: string }) {
  const w = useSpace(),
    [v, set] = useState(w.settings.v2),
    [answer, result] = useState('')
  const update = (k: string, x: string) => set((old) => ({ ...old, [k]: x }))
  const change = (k: string, def = '', type = 'text') => (
    <label key={k}>
      {k}
      {type === 'area' ? (
        <textarea rows={4} value={v[k] ?? def} onChange={(e) => update(k, e.target.value)} />
      ) : (
        <input
          type={type}
          min={k === '每日条数' ? 1 : 0}
          max={k === '每日条数' ? 12 : 10080}
          required={type === 'time' || type === 'number'}
          value={v[k] ?? def}
          onChange={(e) => update(k, e.target.value)}
        />
      )}
    </label>
  )
  const toggle = (k: string, def = false) => (
    <label key={k} className="inline">
      <input
        type="checkbox"
        checked={(v[k] || (def ? '开启' : '关闭')) === '开启'}
        onChange={async (e) => {
          const checked = e.target.checked
          if (
            k === '浏览器通知' &&
            checked &&
            (!('Notification' in window) || (await Notification.requestPermission()) !== 'granted')
          ) {
            w.notify('浏览器未允许通知')
            return
          }
          if (
            ['Webhook', '邮件'].includes(k) &&
            checked &&
            !confirm('允许后台向服务端指定的接收方发送提醒数量？不发送正文。')
          )
            return
          update(k, checked ? '开启' : '关闭')
        }}
      />
      {k}
    </label>
  )
  const order = v.简报顺序?.split('|') || briefSections
  function move(i: number, n: number) {
    const copy = [...order]
    copy.splice(i + n, 0, ...copy.splice(i, 1))
    update('简报顺序', copy.join('|'))
  }
  const rt = w.runtime
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        w.run(() => w.configure({ ...w.settings, v2: v }))
      }}
    >
      <Title title={name}>
        {!rt.remote && (
          <button className="btn primary" disabled={w.busy}>
            保存设置
          </button>
        )}
      </Title>
      {rt.remote && <p className="tip">配置变更仅允许在电脑本机执行。</p>}
      {name === '个人档案' ? (
        <div className="setGrid">
          <section className="card settings">
            <h2>个人背景</h2>
            <p>档案来自本人陈述，只用于规划和匹配，不作为已验证经历。不会自动发送给模型。</p>
            {['学习背景', '技术经历', '长期目标', '兴趣爱好'].map((k) => change(k, '', 'area'))}
          </section>
          <section className="card settings">
            <h2>关注方向与时间预算</h2>
            {change('关注方向', '', 'area')}
            {change('每日分钟', '120', 'number')}
            {change('每周探索分钟', '60', 'number')}
            {change('成长维度', dimensions.join('、'), 'area')}
            <p>关键词用逗号或空格分隔。收藏与忽略也会影响本地推荐。</p>
          </section>
        </div>
      ) : name === 'AI 设置' ? (
        <div className="setGrid">
          <section className="card settings">
            <h2>{w.ai ? '已配置 · ' + rt.model : '本地模式'}</h2>
            <p>
              服务　{rt.provider || '未配置'}　向量检索{rt.embedding ? '已配置' : '未配置'}
            </p>
            <p>
              {rt.usage.month} · 已发起 {rt.usage.calls} / {rt.usage.max} 次，导师接口已回报{' '}
              {rt.usage.used} 个词元。未返回用量的调用不计词元。
            </p>
            {toggle('先思考', true)}
            <small>开启后需先保存初步判断才能将该思考条目发给导师。</small>
            <button
              className="btn"
              type="button"
              onClick={() =>
                w.run(async () => {
                  if (!w.ai) {
                    result('未配置模型服务')
                    return
                  }
                  if (!confirm('向模型发送一句测试文字，可能计费。继续？')) return
                  result('')
                  await api('chat', {
                    mode: '导师',
                    question: '连接测试，请回复收到。',
                    probe: true,
                    ids: [],
                  })
                  result('已收到模型响应')
                })
              }
            >
              测试连接
            </button>
            <p>{answer}</p>
          </section>
          <section className="card settings">
            <h2>配置与隐私</h2>
            <p>
              在服务器 .env 中配置 AI_URL、AI_MODEL、AI_KEY、AI_TEMPERATURE、AI_MAX_TOKENS 与
              AI_MONTHLY_CALLS。接口使用完整聊天补全地址。重启后生效。
            </p>
            <p>
              密钥始终留在服务端。仅勾选的非私密正文会发送到模型。可选向量检索使用 EMBED_URL、EMBED_MODEL
              和独立的 EMBED_KEY。日记与私人联系方式禁止检索。
            </p>
          </section>
        </div>
      ) : (
        <div className="setGrid">
          <section className="card settings">
            <h2>简报与挑战</h2>
            {toggle('每日简报', true)}
            {change('简报时间', '07:30', 'time')}
            {change('每日条数', '4', 'number')}
            {toggle('每周挑战', true)}
            {change('每周探索分钟', '60', 'number')}
            {change('每日分钟', '120', 'number')}
            <details>
              <summary>调整简报顺序</summary>
              {order.map((s, i) => (
                <div key={s} className="entry">
                  <span className="grow">{s}</span>
                  <button className="icon" type="button" disabled={!i} onClick={() => move(i, -1)}>
                    <ArrowUp />
                  </button>
                  <button
                    className="icon"
                    type="button"
                    disabled={i === order.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown />
                  </button>
                </div>
              ))}
            </details>
          </section>
          <section className="card settings">
            <h2>定期报告</h2>
            <small>
              按自然周期最后一天生成。学期以 1–6 月和 7–12 月划分。战队周报与日报在「设置」中单独开启。
            </small>
            {reports.slice(2).map((n) => (
              <label className="inline" key={n}>
                <input
                  type="checkbox"
                  checked={!!v[n]}
                  onChange={(e) => update(n, e.target.checked ? w.today : '')}
                />
                {n}
              </label>
            ))}
            {change('报告时间', '22:00', 'time')}
            {change('报告模板', '{正文}', 'area')}
            <small>支持 {'{标题}、{日期}、{正文}'}。RM 模板保持简洁。</small>
          </section>
          <section className="card settings">
            <h2>通知与免打扰</h2>
            {toggle('浏览器通知')}
            {toggle('邮件')}
            {toggle('Webhook')}
            {change('免打扰开始', '22:30', 'time')}
            {change('免打扰结束', '07:00', 'time')}
            {change('通知间隔分钟', '60', 'number')}
            <p>邮件和 Webhook 需在服务端另行配置，间隔至少 15 分钟。浏览器通知需要页面运行。</p>
          </section>
        </div>
      )}
    </form>
  )
}
export function Services() {
  const w = useSpace(),
    [project, setP] = useState(''),
    [repo, select] = useState(''),
    [repos, setRepos] = useState<string[]>([]),
    [user, name] = useState(''),
    [from, since] = useState(shift(w.today, -7)),
    [drafts, show] = useState<Draft[]>([])
  const rt = w.runtime
  async function github(connect = false) {
    if (!rt.github) throw Error('请先设置服务端 GH_BIN 或 GITHUB_TOKEN')
    const result = await api<{ user: string; repos: string[]; drafts: Draft[] }>('github', {
      project,
      from,
      repo: connect ? '' : repo,
    })
    name(result.user)
    if (connect) setRepos(result.repos)
    else preview(result.drafts)
  }
  function preview(data: Draft[]) {
    const list = data.filter(
      (x, i) =>
        !w.rows.some(
          (r) =>
            (x.url && r.url === x.url && r.group === x.group) ||
            (x.meta?.UID && x.meta.UID === r.meta.UID),
        ) && data.findIndex((v) => v.title === x.title && v.date === x.date && v.url === x.url) === i,
    )
    show(list)
    w.notify('待确认 ' + list.length + ' 条，重复项已跳过')
  }
  function csv() {
    const quote = (s: string) =>
      '"' + (/^[=+@\-\t\r]/.test(s) ? "'" : '') + s.replaceAll('"', '""') + '"'
    download(
      '成长记录.csv',
      '\ufeff类型,标题,日期,正文,链接\r\n' +
        w.rows
          .filter(allowed)
          .map((x) => [x.group || labels[x.kind], x.title, x.date, x.body, x.url].map(quote).join(','))
          .join('\r\n'),
    )
  }
  return (
    <>
      <Title title="外部服务与数据交换" />
      <div className="setGrid">
        <section className="card settings">
          <Heading title="GitHub 活动" icon={GitBranch} />
          <p>
            {rt.github ? '已配置授权方式' : '未配置 · 仅电脑端使用'}。通过服务端令牌或已登录的 GitHub CLI
            主动获取仓库及本人活动。默认仅本人可见，导入后逐条决定是否授权报告。
          </p>
          <button disabled={rt.remote} className="btn" onClick={() => w.run(() => github(true))}>
            连接并读取仓库
          </button>
          {user && (
            <small>
              已连接 {user} · {repos.length} 个仓库
            </small>
          )}
          <label>
            所属项目
            <select
              value={project}
              onChange={(e) => {
                setP(e.target.value)
                select(w.lookup(e.target.value)?.meta['GitHub 仓库'] || '')
              }}
            >
              <option value="">不关联</option>
              {w.rows
                .filter((x) => x.kind === 'project')
                .map((x) => (
                  <option value={x.id} key={x.id}>
                    {x.title}
                  </option>
                ))}
            </select>
          </label>
          <label>
            仓库
            <input
              value={repo}
              list="repos"
              placeholder="组织或账号/仓库"
              onChange={(e) => select(e.target.value)}
            />
            <datalist id="repos">
              {repos.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </datalist>
          </label>
          <label>
            活动起始日期
            <input type="date" value={from} onChange={(e) => since(e.target.value)} />
          </label>
          <button
            className="btn primary"
            disabled={!repo || rt.remote}
            onClick={() => w.run(() => github())}
          >
            预览提交、PR 和 Issue
          </button>
        </section>
        <section className="card settings">
          <Heading title="日历与文件" icon={Calendar} />
          <a className="btn" href="/api/calendar" download>
            导出非私密 ICS 日历
          </a>
          <label>
            导入 ICS 预览
            <input
              type="file"
              accept=".ics"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f)
                  w.run(async () => {
                    if (f.size > 350000) throw Error('日历超过 350 KB')
                    preview(await api<Draft[]>('calendar', { text: await f.text() }))
                  })
              }}
            />
          </label>
          <button className="btn" onClick={csv}>
            <Download />
            导出非私密 CSV
          </button>
          <a className="btn" href="/api/export" download>
            普通 JSON 导出
          </a>
          <h3>外部通知</h3>
          <small>仅显式测试会发送一条测试消息。自动推送在自动化设置中启用。</small>
          {['邮件', 'Webhook'].map((x) => (
            <button
              className="btn"
              key={x}
              disabled={rt.remote || !(x === '邮件' ? rt.email : rt.webhook)}
              onClick={() =>
                w.run(async () => {
                  if (confirm('向已配置的' + x + '发送一条测试通知？')) {
                    await api('channel', { name: x })
                    w.notify('服务已确认接收')
                  }
                })
              }
            >
              测试{x}
              {(x === '邮件' ? rt.email : rt.webhook) ? '' : ' · 未配置'}
            </button>
          ))}
        </section>
      </div>
      {!!drafts.length && (
        <section className="card library">
          <h2>待导入 · {drafts.length}</h2>
          {drafts.map((x, i) => (
            <div className="entry" key={i}>
              <div className="lineMain">
                {x.title}
                <small>
                  {x.date} · {x.meta?.活动类型 || x.group}
                </small>
              </div>
              <button className="text" onClick={() => show(drafts.filter((a) => a !== x))}>
                移除
              </button>
            </div>
          ))}
          <button
            className="btn primary"
            onClick={() =>
              w.run(async () => {
                await api('batch', drafts)
                show([])
                await w.reload()
                w.notify('已导入')
              })
            }
          >
            确认导入
          </button>
        </section>
      )}
    </>
  )
}
export function Mentor({ id }: { id: string }) {
  const w = useSpace(),
    old = w.lookup(id),
    again = old?.group === '导师对话'
  const [q, setQ] = useState(again ? old.meta.提问 || '' : ''),
    [mode, setMode] = useState(
      again
        ? old.meta.模式 || modes[0]
        : old?.group === '能力验证'
          ? '能力验证反馈'
          : old?.group === '思考实验室'
            ? '苏格拉底式提问'
            : modes[0],
    ),
    [search, query] = useState(''),
    [semantic, toggle] = useState(false)
  const choices = w.rows.filter(allowed)
  const [ids, pick] = useState(
    choices.filter((x) => (again ? old.links.includes(x.id) : x.id === id)).map((x) => x.id),
  )
  const [answer, reply] = useState(again ? old.body : ''),
    [sources, refs] = useState(again ? old.links : []),
    [useHistory, history] = useState(false)
  const matches = choices.filter((x) => words(search).every((a) => includes(content(x), a))).slice(0, 30)
  const ai = w.ai
  function submit() {
    w.run(async () => {
      if (!q.trim()) throw Error('请填写问题')
      if (ids.length > 20) throw Error('一次最多授权 20 条')
      if (
        ai &&
        !confirm(
          '向配置的模型服务发送问题、所选 ' +
            ids.length +
            ' 条非私密资料的文本摘录' +
            (useHistory ? '和上一轮回答' : '') +
            '？可能产生费用。',
        )
      )
        return
      const data = await api<{ text: string; links: string[]; ai: boolean }>('chat', {
        question: q,
        mode,
        ids,
        semantic,
        previous: useHistory ? answer.slice(0, 6000) : '',
      })
      reply(data.text)
      refs(data.links)
      if (data.ai)
        await w.save({
          kind: 'entry',
          group: '导师对话',
          title: q.slice(0, 110),
          body: data.text,
          date: w.today,
          links: data.links,
          meta: { 模式: mode, 提问: q },
        })
    })
  }
  const suggestions = [
    '分析近期进步与薄弱项',
    '拆解下一周学习计划',
    '检查计划冲突与时间预算',
    '安排间隔复习',
    '提出技术追问',
    '分析 AI 依赖与独立实现能力',
    '质疑我的初步判断',
    '对比已收集的机会',
    '给出项目下一步',
    '检查个人事实的依据',
    '建议下一阶段重点',
    '基于证据做阶段总结',
  ]
  return (
    <>
      <Title title="AI 个人导师">
        <button className="btn" onClick={() => w.go('entry', '导师对话')}>
          历史对话
        </button>
      </Title>
      <div className="setGrid mentorGrid">
        <section className="card settings">
          <div className="actions wrap">
            <select value={mode} onChange={(e) => setMode(e.target.value)}>
              {modes.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <button className="text" onClick={() => w.go('entry', 'AI 设置')}>
              AI 设置
            </button>
          </div>
          <p className="tip">
            {ai
              ? '模型响应可能有误，请核实引文。每次发送前都会请求授权。'
              : '未配置模型。仅显示本地资料摘录，不会生成 AI 回答。'}
          </p>
          <select aria-label="问题模板" value="" onChange={(e) => setQ(e.target.value)}>
            <option value="">选择一个问题模板</option>
            {suggestions.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <textarea
            rows={4}
            placeholder="你想验证什么？"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {answer && ai && (
            <label className="inline">
              <input type="checkbox" checked={useHistory} onChange={(e) => history(e.target.checked)} />
              附上上一轮回答
            </label>
          )}
          <button className="btn primary" disabled={w.busy} onClick={submit}>
            <Send />
            {w.busy ? '处理中…' : ai ? (answer ? '继续或重新生成' : '发送问题') : '查看授权摘录'}
          </button>
          {answer && (
            <>
              <p className="pre answer">{answer}</p>
              <h3>本次检索来源</h3>
              {sources.length ? (
                sources.map((id, i) => (
                  <button
                    key={id}
                    className="text"
                    onClick={() => {
                      const x = w.lookup(id)
                      if (x) w.edit(x)
                    }}
                  >
                    [{i + 1}] {w.lookup(id)?.title || '来源已删除'}
                  </button>
                ))
              ) : (
                <p>未提供来源，不能作为个人事实。</p>
              )}
              <small>将内容载入草稿，核对后另行保存</small>
              <div className="actions wrap">
                {(['task', 'goal', 'study', 'entry'] as const).map((k) => (
                  <button
                    className="btn"
                    key={k}
                    onClick={() =>
                      w.create(k, {
                        title: q.slice(0, 100),
                        body: answer,
                        links: sources,
                        ...(k === 'entry' ? { group: '学习计划', date: w.today } : {}),
                      })
                    }
                  >
                    {k === 'entry' ? '学习计划' : labels[k]}
                  </button>
                ))}
                {choices
                  .filter((x) => sources.includes(x.id) && x.group === '能力地图')
                  .map((x) => (
                    <button
                      className="btn"
                      key={x.id}
                      onClick={() => w.open({ ...x, body: x.body + '\n待核对建议\n' + answer })}
                    >
                      核对 {x.title} 评级
                    </button>
                  ))}
              </div>
            </>
          )}
        </section>
        <section className="card settings">
          <h2>授权资料 · {ids.length} / 20</h2>
          <small>
            仅在所选范围检索，最多引用 8
            条。日记、联系人、私密条目及附件原文件不参与。模型输入包括附件已提取到正文的部分。
          </small>
          <label className="searchBox">
            <Search />
            <input
              value={search}
              onChange={(e) => query(e.target.value)}
              placeholder="检索项目、标签、知识或经历"
            />
          </label>
          {w.runtime.embedding && (
            <label className="inline">
              <input type="checkbox" checked={semantic} onChange={(e) => toggle(e.target.checked)} />
              授权向量接口对所选内容排序
            </label>
          )}
          <button className="text" onClick={() => pick([])}>
            清空选择
          </button>
          {!matches.length && <Blank text="暂无可用资料" />}
          {choices
            .filter((x) => ids.includes(x.id) && !matches.includes(x))
            .map((r) => (
              <button key={r.id} className="text" onClick={() => pick(ids.filter((x) => x !== r.id))}>
                已选 · {r.title} ×
              </button>
            ))}
          {matches.map((r) => (
            <label className="inline" key={r.id}>
              <input
                type="checkbox"
                checked={ids.includes(r.id)}
                onChange={(e) => pick(e.target.checked ? [...ids, r.id] : ids.filter((a) => a !== r.id))}
              />
              {r.group || labels[r.kind]} · {r.title}
            </label>
          ))}
        </section>
      </div>
    </>
  )
}
