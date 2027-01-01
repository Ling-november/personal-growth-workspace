import { Voice } from './Voice'
import { useState, useEffect } from 'react'
import {
  CalendarDays,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  FolderClosed,
  Inbox,
  Maximize2,
  Plus,
  Send,
  SquareCheckBig,
  Target,
  ChevronDown,
  CheckCircle2,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  Star,
  ClipboardList,
  FilePenLine,
} from 'lucide-react'
import { important, shift, soon, monday, todayText, widgets } from '../shared/model'
import { useSpace, ModalBox } from './state'
import { Entry, Heading, Blank, More, TaskLine } from './elements'
import { Ridge } from './art'
export function Customize() {
  const w = useSpace(),
    [cfg, set] = useState(w.settings)
  function move(i: number, n: number) {
    const order = [...cfg.order]
    order.splice(i + n, 0, ...order.splice(i, 1))
    set({ ...cfg, order })
  }
  return (
    <ModalBox title="自定义总览">
      <div className="pad">
        <p>勾选要展示的模块，用箭头调整顺序。</p>
        {cfg.order.map((x, i) => (
          <div className="entry" key={x}>
            <label className="inline grow">
              <input
                type="checkbox"
                checked={!cfg.hidden.includes(x)}
                onChange={() =>
                  set({
                    ...cfg,
                    hidden: cfg.hidden.includes(x)
                      ? cfg.hidden.filter((h) => h !== x)
                      : [...cfg.hidden, x],
                  })
                }
              />
              {x}
            </label>
            <button className="icon" aria-label="上移" disabled={!i} onClick={() => move(i, -1)}>
              <ArrowUp />
            </button>
            <button
              className="icon"
              aria-label="下移"
              disabled={i === cfg.order.length - 1}
              onClick={() => move(i, 1)}
            >
              <ArrowDown />
            </button>
          </div>
        ))}
      </div>
      <footer>
        <button className="btn" onClick={() => set({ ...cfg, hidden: [], order: widgets })}>
          恢复默认
        </button>
        <button
          className="btn primary"
          onClick={() =>
            w.run(async () => {
              await w.configure(cfg)
              w.open(null)
            })
          }
        >
          保存布局
        </button>
      </footer>
    </ModalBox>
  )
}
function Quick() {
  const [dictating, setDictating] = useState(false)
  const w = useSpace(),
    [body, set] = useState(''),
    [project, choose] = useState('')
  useEffect(() => {
    function reset() {
      set('')
    }
    window.addEventListener('quick-saved', reset)
    return () => window.removeEventListener('quick-saved', reset)
  }, [])
  function submit() {
    if (dictating) return
    if (!body.trim()) {
      w.notify('请先写下学习内容')
      return
    }
    w.run(async () => {
      await w.save({
        kind: 'study',
        date: w.today,
        title: body.trim().split('\n')[0].slice(0, 50),
        body,
        project,
      })
      set('')
      w.notify('已保存到学习记录')
    })
  }
  return (
    <section className="card quick">
      <Heading title="快速记录" icon={FilePenLine}>
        <Voice pending={setDictating} insert={text => set(old => old ? old + '\n' + text : text)} />
        <button
          disabled={dictating}
          className="icon"
          aria-label="完整编辑"
          title="完整编辑 · 关联任务或 AI 整理"
          onClick={() => w.open({ kind: 'study', date: w.today, body, project, quick: true })}
        >
          <Maximize2 />
        </button>
      </Heading>
      <textarea
        value={body}
        onChange={(e) => set(e.target.value)}
        placeholder={'今天学到了什么？\n记下进展、问题或下一步想法…'}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') submit()
        }}
      />
      <div className="quickRow">
        <label className="selectLite">
          <FolderClosed />
          <span>{w.lookup(project)?.title || '关联项目'}</span>
          <ChevronDown />
          <select
            value={project}
            aria-label="关联项目"
            onChange={(e) => (e.target.value === 'new' ? w.create('project') : choose(e.target.value))}
          >
            <option value="">不关联项目</option>
            {w.rows
              .filter((x) => x.kind === 'project')
              .map((x) => (
                <option value={x.id} key={x.id}>
                  {x.title}
                </option>
              ))}
            <option value="new">＋ 新建项目</option>
          </select>
        </label>
        <button className="btn primary" onClick={submit} disabled={w.busy || dictating} title="Ctrl + Enter">
          <Send />
          保存记录
        </button>
      </div>
    </section>
  )
}
function DayTasks() {
  const w = useSpace(),
    [d, choose] = useState(w.today),
    [focus, setFocus] = useState(false)
  useEffect(() => {
    choose(w.today)
    setFocus(false)
  }, [w.today])
  const start = monday(d),
    items = w.rows
      .filter((x) => important(x, d) && (!focus || x.focus === d))
      .sort(
        (a, b) => Number(b.focus === d) - Number(a.focus === d) || Number(!!a.done) - Number(!!b.done),
      )
  const focusCount = w.rows.filter((x) => x.kind === 'task' && x.focus === w.today).length
  return (
    <section className="card dayTasks">
      <Heading title={d === w.today ? '今日任务' : d.slice(5) + ' 任务'} icon={SquareCheckBig}>
        {d === w.today ? (
          <button
            title="只看今日重点"
            className={'focusFilter ' + (focus ? 'on' : '')}
            onClick={() => setFocus(!focus)}
          >
            <Star />
            重点 {focusCount}/3
          </button>
        ) : (
          <button className="text" onClick={() => choose(w.today)}>
            回今天
          </button>
        )}
        <More action={() => w.go('task')} />
      </Heading>
      <div className="week">
        <button
          className="icon"
          aria-label="上周"
          onClick={() => {
            setFocus(false)
            choose(shift(d, -7))
          }}
        >
          <ChevronLeft />
        </button>
        {Array.from({ length: 7 }, (_, i) => {
          const date = shift(start, i)
          return (
            <button
              key={date}
              className={date === d ? 'selected' : date === w.today ? 'current' : ''}
              onClick={() => {
                choose(date)
                setFocus(false)
              }}
            >
              <span>周{'一二三四五六日'[i]}</span>
              <b>{Number(date.slice(-2))}</b>
            </button>
          )
        })}
        <button
          className="icon"
          aria-label="下周"
          onClick={() => {
            setFocus(false)
            choose(shift(d, 7))
          }}
        >
          <ChevronRight />
        </button>
      </div>
      {items.length ? (
        <>
          <div className="taskScroll">
            {items.map((r) => (
              <TaskLine row={r} key={r.id} />
            ))}
          </div>
          <button className="text addLine" onClick={() => w.create('task', { due: d })}>
            <Plus />
            新建任务
          </button>
        </>
      ) : (
        <Blank
          art
          text={
            focus ? '给任务点亮星标，即可设为今日重点' : (d === w.today ? '今天' : '这天') + '还没有任务'
          }
          cta="新建任务"
          onClick={() => w.create('task', { due: d, focus: focus ? d : '' })}
        />
      )}
    </section>
  )
}
export function Home() {
  const w = useSpace(),
    t = w.today,
    h = Number(new Date(Date.now() + 28800000).toISOString().slice(11, 13))
  const projects = w.rows.filter((x) => x.kind === 'project' && x.status === '进行中')
  const goals = w.rows.filter((x) => x.kind === 'goal' && x.status === '进行中' && !x.parent)
  const tasks = w.rows.filter((x) => important(x, t))
  const opp = w.rows
    .filter(
      (x) =>
        x.kind === 'opportunity' &&
        x.status !== '归档' &&
        x.meta.阅读状态 !== '忽略' &&
        (!x.due || x.due >= t),
    )
    .sort((a, b) => Number(b.starred) - Number(a.starred) || (a.due || '9').localeCompare(b.due || '9'))
  const stats = [
    {
      title: '今日待办',
      n: tasks.filter((x) => !x.done).length,
      icon: ClipboardList,
      goto: 'task' as const,
      view: '今日',
    },
    {
      title: '今日完成',
      n: tasks.filter((x) => x.done === t).length,
      icon: CheckCircle2,
      goto: 'task' as const,
      view: '今日完成',
    },
    {
      title: '进行中项目',
      n: projects.length,
      icon: FolderClosed,
      goto: 'project' as const,
      view: '进行中',
    },
    {
      title: '即将截止',
      n: w.rows.filter((x) => soon(x, t)).length,
      icon: CalendarClock,
      goto: 'task' as const,
      view: '即将截止',
    },
  ]
  const contents = [
    <DayTasks />,
    <Quick />,
    ...[projects, goals, opp].map((data, i) => {
      const k = (['project', 'goal', 'opportunity'] as const)[i]
      return (
        <section className="card mini">
          <Heading title={widgets[i + 2]} icon={[FolderClosed, Target, Inbox][i]}>
            <More action={() => w.go(k)} />
          </Heading>
          {data.length ? (
            data.slice(0, 4).map((x) => <Entry compact key={x.id} row={x} />)
          ) : (
            <Blank
              text={['暂无进行中的项目', '还没有进行中的目标', '暂无待关注的机会'][i]}
              cta={['新建项目', '添加目标', '收集机会'][i]}
              onClick={() => w.create(k)}
            />
          )}
        </section>
      )
    }),
  ]
  return (
    <>
      <section className="hero">
        <Ridge />
        <div className="hello">
          <h1>
            {h < 6 ? '夜深了' : h < 12 ? '上午好' : h < 13 ? '中午好' : h < 18 ? '下午好' : '晚上好'}
            ，欢迎回来
          </h1>
          <p>
            <CalendarDays />
            {todayText(t)}
          </p>
        </div>
        <div className="stats">
          {stats.map(({ title, n, icon: Icon, goto, view }, i) => (
            <button key={title} onClick={() => w.go(goto, view)}>
              <span className={'tile t' + i}>
                <Icon />
              </span>
              <span>
                {title}
                <b>{n}</b>
              </span>
            </button>
          ))}
        </div>
        <button
          className="heroEdit"
          title="自定义总览"
          aria-label="自定义总览"
          onClick={() => w.open('customize')}
        >
          <SlidersHorizontal />
        </button>
      </section>
      <div className="dashboard">
        {w.settings.order
          .filter((name) => !w.settings.hidden.includes(name))
          .map((name) => (
            <div className="widget" key={name}>
              {contents[widgets.indexOf(name)]}
            </div>
          ))}
      </div>
    </>
  )
}
