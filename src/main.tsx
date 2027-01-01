import { useEffect, useState, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import {
  Bell,
  PanelLeft,
  Plus,
  ChevronDown,
  Search,
  Menu,
  LayoutDashboard,
  Settings,
  ChevronRight,
  Database,
  BookOpenText,
  SquareCheckBig,
} from 'lucide-react'
import { active, alerts, labels, day, type Kind, type Row } from '../shared/model'
import {
  Context,
  ModalBox,
  useSpace,
  api,
  filterText,
  type State,
  type Modal,
  type Page,
  type Workspace,
} from './state'
import { Home, Customize } from './Home'
import { Editor, Generate } from './Editor'
import { Collection, Project, SettingsPage, names } from './Pages'
import { icons, Blank, pageIcons } from './elements'
import { Navigation } from './Nav'
import { Hub, SummaryStrip } from './Hub'
import { Sparkles, Moon, Sun, Lightbulb, BookOpen, CalendarDays } from 'lucide-react'
import { notices, quiet } from '../shared/notices'
import { shTime } from '../shared/model'
import './style.css'
import './v2.css'

const navIcons = {
  ...pageIcons,
  home: LayoutDashboard,
  settings: Settings,
  task: SquareCheckBig,
  study: BookOpenText,
}
function SearchDialog({ notification = false }: { notification?: boolean }) {
  const w = useSpace(),
    [q, query] = useState(''),
    [cap, limit] = useState(50)
  const data = notification
    ? alerts(w.rows, w.today)
    : q.trim()
      ? w.rows.filter((r) => filterText(r, q))
      : w.rows.slice(0, 8)
  return (
    <ModalBox title={notification ? '截止提醒' : '全局搜索'} close={() => w.open(null)}>
      <div className="pad">
        {!notification && (
          <label className="searchBox">
            <Search />
            <input
              autoFocus
              value={q}
              onChange={(e) => query(e.target.value)}
              placeholder="搜索项目、任务、目标、记录、报告或机会"
            />
          </label>
        )}
        <p>
          {notification
            ? '已到期的任务和开启提醒的机会'
            : q
              ? '找到 ' + data.length + ' 条非私密记录'
              : '最近更新 · 不搜索私人日记'}
        </p>
        {data.length ? (
          data.slice(0, cap).map((r) => {
            const Icon = icons[r.kind]
            return (
              <button key={r.id} className="result" onClick={() => w.edit(r)}>
                <Icon />
                <span>
                  {r.title}
                  <small>
                    {r.kind === 'entry' ? r.group : labels[r.kind]}　{r.due || r.date}
                  </small>
                </span>
                <ChevronRight />
              </button>
            )
          })
        ) : (
          <Blank text={notification ? '暂无截止提醒' : '没有找到相关记录'} />
        )}
        {data.length > cap && (
          <button className="text" onClick={() => limit(cap + 50)}>
            加载更多
          </button>
        )}
        {notification && (
          <button className="text" onClick={() => w.go('entry', '通知中心')}>
            全部通知
          </button>
        )}
      </div>
    </ModalBox>
  )
}
function App() {
  const [data, setData] = useState<State>(),
    [journals, setJ] = useState<Row[]>([]),
    [page, setPage] = useState<Page>('home'),
    [view, setView] = useState(''),
    [modal, open] = useState<Modal>(null)
  const [small, collapse] = useState(localStorage.getItem('collapsed') === '1'),
    [mobile, drawer] = useState(false),
    [menu, drop] = useState(false)
  const [msg, show] = useState(''),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [loading, load] = useState(false)
  const [dark, setDark] = useState(localStorage.getItem('mode') === 'dark')
  useEffect(() => {
    document.documentElement.dataset.mode = dark ? 'dark' : 'light'
    localStorage.setItem('mode', dark ? 'dark' : 'light')
  }, [dark])
  const timer = useRef(0),
    lock = useRef(false),
    current = useRef(page)
  function notify(s: string) {
    show(s)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => show(''), 3400)
  }
  async function reload() {
    const state = await api<State>('state')
    setData(state)
    const pref = state.settings.v2
    if (
      pref.浏览器通知 === '开启' &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      !quiet(shTime(), pref.免打扰开始 || '22:30', pref.免打扰结束 || '07:00')
    ) {
      const n = notices(state.rows.filter(active), state.today).length
      if (
        n &&
        Date.now() - Number(localStorage.getItem('lastNotice')) >
          60000 * Math.max(15, Number(pref.通知间隔分钟 || 60))
      )
        try {
          new Notification('成长工作台', { body: '有 ' + n + ' 条提醒待查看' })
          localStorage.setItem('lastNotice', String(Date.now()))
        } catch {}
    }
    if (current.current === 'diary') {
      const diaries = await api<Row[]>('diary')
      if (current.current === 'diary') setJ(diaries)
    }
    fail('')
  }
  function refresh() {
    reload()
      .catch((e) => fail(e.message))
      .finally(() => load(false))
  }
  useEffect(() => {
    refresh()
    const visible = () => {
      if (!document.hidden) refresh()
    }
    document.addEventListener('visibilitychange', visible)
    const clock = setInterval(() => {
      if (!document.hidden && !lock.current) refresh()
    }, 60000)
    return () => {
      clearInterval(clock)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [])
  function go(p: Page, id = '') {
    load(p === 'diary' && page !== 'diary')
    if (p !== 'diary') setJ([])
    current.current = p
    setPage(p)
    setView(id)
    open(null)
    drop(false)
    drawer(false)
    window.scrollTo(0, 0)
    if (p === 'diary') refresh()
  }
  function create(kind: Kind, extra: Partial<Row> = {}) {
    drop(false)
    const t = data?.today || day()
    open(
      kind === 'report'
        ? 'newReport'
        : {
            kind,
            priority: '中',
            status: '进行中',
            group: kind === 'goal' ? '长期愿景' : '',
            date: ['study', 'diary', 'goal'].includes(kind) ? t : '',
            due: kind === 'task' ? t : '',
            ...extra,
          },
    )
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (modal && typeof modal === 'object')
          document.querySelector<HTMLButtonElement>('.close')?.click()
        else open(null)
        drawer(false)
        drop(false)
        return
      }
      if (modal || e.isComposing) return
      const typing = ['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (!typing && e.key === '/')) {
        e.preventDefault()
        drop(false)
        open('search')
      }
      if (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault()
        create('task')
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  async function run(fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    wait(true)
    try {
      await fn()
    } catch (e) {
      notify(e instanceof Error ? e.message : '未完成，请重试')
    } finally {
      lock.current = false
      wait(false)
    }
  }
  if (!data)
    return (
      <div className="startup">
        <img src="/logo.svg" />
        {error || '正在打开本地工作台…'}
        {error && (
          <button className="btn" onClick={refresh}>
            重试
          </button>
        )}
      </div>
    )
  const rows = data.rows.filter(active),
    lookup = (id?: string) => rows.find((r) => r.id === id)
  const w: Workspace = {
    ...data,
    all: data.rows,
    rows,
    journals,
    open,
    go,
    create,
    notify,
    run,
    busy,
    reload,
    lookup,
    edit: (r) => (r.kind === 'project' ? go('project', r.id) : open(r)),
    save: async (d, trash) => {
      const result = await api<Row>(d.kind === 'diary' ? 'diary' : 'save', { data: d, trash })
      await reload()
      return result
    },
    configure: async (s) => {
      await api('settings', s)
      await reload()
      notify('设置已保存')
    },
  }
  const counts = notices(rows, data.today).length
  const currentName = page === 'entry' ? view.split(':')[0] : names[page]
  const selected = page === 'project' ? lookup(view) : null
  const nav = (p: Page) => {
    const Icon = navIcons[p]
    return (
      <button
        key={p}
        title={names[p]}
        className={'navLink ' + (p === page ? 'active' : '')}
        onClick={() => go(p)}
      >
        <Icon />
        <span>{names[p]}</span>
      </button>
    )
  }
  return (
    <Context.Provider value={w}>
      <div className={'shell ' + (small ? 'compact ' : '') + (mobile ? 'drawer' : '')}>
        {mobile && <div className="shade" onClick={() => drawer(false)} />}
        <aside>
          <button className="brand" onClick={() => go('home')}>
            <img src="/logo.svg" />
            <strong>成长工作台</strong>
          </button>
          <Navigation current={currentName} />
          <div className="navEnd">
            {nav('trash')}
            {nav('settings')}
            <div className="status" title="数据保存在本机">
              <span>
                <Database />
              </span>
              <div>
                <b>{w.runtime.shared ? '双系统共享' : '本地工作空间'}</b>
                <small>
                  <i />
                  {error ? '连接中断' : w.runtime.shared ? 'Data 盘已连接' : '本地存储正常'}
                </small>
              </div>
            </div>
          </div>
        </aside>
        <div className="content">
          <header className="top">
            <button
              className="icon desktop"
              aria-label="折叠导航"
              onClick={() => {
                collapse(!small)
                localStorage.setItem('collapsed', small ? '0' : '1')
              }}
            >
              <PanelLeft />
            </button>
            <button className="icon mobile" aria-label="打开导航" onClick={() => drawer(true)}>
              <Menu />
            </button>
            <i className="divider" />
            <span className="crumb">工作台</span>
            <ChevronRight className="crumb" size={15} />
            <b>{currentName}</b>
            <div className="spacer" />
            <button
              className="icon mentorIcon"
              aria-label="调用个人导师"
              title="AI 个人导师"
              onClick={() => go('entry', 'AI 个人导师' + (selected ? ':' + selected.id : ''))}
            >
              <Sparkles />
            </button>
            <button
              className="icon themeToggle"
              aria-label="切换深浅模式"
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
            <button className="global" onClick={() => open('search')} aria-label="全局搜索">
              <Search />
              <span>搜索工作台…</span>
              <kbd>Ctrl K</kbd>
            </button>
            <button className="icon bell" aria-label="提醒" onClick={() => open('alerts')}>
              <Bell />
              {counts > 0 && <i />}
            </button>
            <div className="addWrap">
              <button className="btn primary quickAdd" onClick={() => drop(!menu)}>
                <Plus />
                <span>快速新增</span>
                <ChevronDown />
              </button>
              {menu && (
                <>
                  <div className="clickout" onClick={() => drop(false)} />
                  <div className="dropdown">
                    {(
                      ['task', 'goal', 'project', 'study', 'diary', 'opportunity', 'report'] as Kind[]
                    ).map((k) => {
                      const Icon = icons[k]
                      return (
                        <button key={k} onClick={() => create(k)}>
                          <Icon />
                          {k === 'report' ? '生成报告' : labels[k]}
                          {k === 'task' && <kbd>N</kbd>}
                        </button>
                      )
                    })}
                    {(['知识库', '灵感孵化器', '重要日程'] as const).map((g, i) => (
                      <button key={g} onClick={() => create('entry', { group: g, date: w.today })}>
                        {[<BookOpen />, <Lightbulb />, <CalendarDays />][i]}
                        {g}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </header>
          <main>
            {(error || w.maintenance) && (
              <p className="tip danger">
                {error || w.maintenance}
                <button className="text" onClick={refresh}>
                  重试
                </button>
              </p>
            )}
            {loading ? (
              <div className="card blank">正在读取…</div>
            ) : page === 'home' ? (
              <>
                <Home />
                <SummaryStrip />
              </>
            ) : page === 'entry' ? (
              <Hub key={view} view={view} />
            ) : page === 'settings' ? (
              <SettingsPage />
            ) : selected ? (
              <Project row={selected} />
            ) : (
              <Collection key={page + view} page={page} view={view} />
            )}
          </main>
        </div>
        {modal === 'newReport' ? (
          <Generate />
        ) : modal === 'customize' ? (
          <Customize />
        ) : modal === 'search' || modal === 'alerts' ? (
          <SearchDialog notification={modal === 'alerts'} />
        ) : modal ? (
          <Editor key={modal.id || modal.kind + modal.group} initial={modal} />
        ) : null}
        {msg && (
          <div className="toast" role="status">
            {msg}
          </div>
        )}
      </div>
    </Context.Provider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
