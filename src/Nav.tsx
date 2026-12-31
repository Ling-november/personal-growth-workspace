import { useState } from 'react'
import {
  ChevronDown,
  ArrowUp,
  Pin,
  BookOpen,
  Layers,
  LayoutDashboard,
  Target,
  CalendarDays,
  Folder,
  Lock,
  Radio,
  Network,
  Lightbulb,
  Brain,
  Users,
  Compass,
  FileText,
  BriefcaseBusiness,
  History,
  Sparkles,
  MessagesSquare,
  Settings,
  AlarmClock,
  NotebookPen,
  Newspaper,
  SquareCheckBig,
  PanelsTopLeft,
  Workflow,
  ScrollText,
  GraduationCap,
  UserRound,
  HardDrive,
  Smartphone,
  Link2,
  SlidersHorizontal,
  FolderKanban,
  type LucideIcon,
} from 'lucide-react'
import { useSpace, type Page } from './state'
type Nav = [string, LucideIcon, Page?]
const groups: [string, Nav[]][] = [
  [
    '工作空间',
    [
      ['今日总览', LayoutDashboard, 'home'],
      ['智能简报', Newspaper],
      ['通知中心', AlarmClock],
    ],
  ],
  [
    '计划与执行',
    [
      ['成长规划', Target, 'goal'],
      ['学习计划', GraduationCap],
      ['任务与日历', SquareCheckBig, 'task'],
      ['重要日程', CalendarDays],
      ['项目中心', Folder, 'project'],
    ],
  ],
  [
    '学习与积累',
    [
      ['学习记录', NotebookPen, 'study'],
      ['私人日记', Lock, 'diary'],
      ['知识库', BookOpen],
      ['技术经验', Layers],
      ['技术决策', Workflow],
      ['能力地图', Network],
      ['能力验证', ScrollText],
    ],
  ],
  [
    '探索与创造',
    [
      ['信息雷达', Radio],
      ['信息收集箱', FolderKanban, 'opportunity'],
      ['思考实验室', Brain],
      ['灵感孵化器', Lightbulb],
      ['人物与团队', Users],
      ['探索挑战', Compass],
    ],
  ],
  [
    '成长与发展',
    [
      ['成长时间轴', History],
      ['领导与协作', Users],
      ['作品集', PanelsTopLeft],
      ['职业规划', BriefcaseBusiness],
      ['报告与复盘', FileText, 'report'],
      ['成长分析', Layers],
    ],
  ],
  [
    'AI 助手',
    [
      ['AI 个人导师', Sparkles],
      ['导师对话', MessagesSquare],
      ['AI 设置', SlidersHorizontal],
    ],
  ],
  [
    '系统与服务',
    [
      ['个人档案', UserRound],
      ['信息源', Radio],
      ['外部服务', Link2],
      ['GitHub动态', History],
      ['自动化设置', Settings],
      ['运行日志', HardDrive],
      ['手机连接', Smartphone],
    ],
  ],
]
function useLocal(key: string, defaultValue: string[] = []): [string[], (v: string[]) => void] {
  const [a, set] = useState<string[]>(
    () => JSON.parse(localStorage.getItem(key) || 'null') || defaultValue,
  )
  return [
    a,
    (v: string[]) => {
      set(v)
      localStorage.setItem(key, JSON.stringify(v))
    },
  ]
}
export function Navigation({ current }: { current: string }) {
  const w = useSpace(),
    [edit, set] = useState(false),
    [pins, pin] = useLocal('pinned'),
    [folds, fold] = useLocal('folded', ['AI 助手', '系统与服务']),
    [order, sort] = useLocal(
      'ordered',
      groups.flatMap((x) => x[1].map((v) => v[0])),
    )
  const nodes = groups.flatMap((x) => x[1])
  const list = (items: Nav[], top = false) =>
    items.map(([name, Icon, page], i) => (
      <div className="navItem" key={name}>
        <button
          className={'navLink ' + (name === current ? 'active' : '')}
          title={name}
          onClick={() => (page ? w.go(page) : w.go('entry', name))}
        >
          <Icon />
          <span>{name}</span>
        </button>
        {edit && (
          <>
            <button
              className={'icon ' + (pins.includes(name) ? 'gold' : '')}
              title="切换置顶"
              onClick={() => pin(pins.includes(name) ? pins.filter((x) => x !== name) : [name, ...pins])}
            >
              <Pin />
            </button>
            <button
              className="icon"
              title="上移"
              disabled={!i}
              onClick={() => {
                if (!i) return
                const a = [...(top ? pins : order)]
                const k = a.indexOf(name),
                  j = a.indexOf(items[i - 1][0])
                ;[a[j], a[k]] = [a[k], a[j]]
                if (top) pin(a)
                else sort(a)
              }}
            >
              <ArrowUp />
            </button>
          </>
        )}
      </div>
    ))
  return (
    <nav className="navV2">
      <button className="navConfig" onClick={() => set(!edit)}>
        <SlidersHorizontal />
        {edit ? '完成排序' : '自定义导航'}
      </button>
      {pins.length > 0 && (
        <div className="navGroup">
          <small>常用置顶</small>
          {list(pins.map((n) => nodes.find((x) => x[0] === n)!).filter(Boolean), true)}
        </div>
      )}
      {groups.map(([label, pages]) => {
        const closed = folds.includes(label) && !edit
        return (
          <div className="navGroup" key={label}>
            <button
              className="navHead"
              onClick={() => fold(closed ? folds.filter((x) => x !== label) : [...folds, label])}
            >
              {label}
              <ChevronDown style={{ transform: closed ? 'rotate(-90deg)' : '' }} />
            </button>
            <div className={closed ? 'folded' : ''}>
              {list(
                pages
                  .filter((x) => !pins.includes(x[0]))
                  .sort((a, b) => order.indexOf(a[0]) - order.indexOf(b[0])),
              )}
            </div>
          </div>
        )
      })}
    </nav>
  )
}
