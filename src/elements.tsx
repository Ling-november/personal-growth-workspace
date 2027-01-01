import {
  ChevronRight,
  Plus,
  Star,
  FolderClosed,
  Link2,
  RotateCcw,
  Trash2,
  Square,
  SquareCheckBig,
  Flag,
  FileText,
  ClipboardList,
  Target,
  BookOpen,
  Inbox,
  LockKeyhole,
  NotebookPen,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { labels, progress, projectStatus, type Row, type Kind } from '../shared/model'
import { useSpace } from './state'
import { EmptyArt } from './art'

export const icons: Record<Kind, LucideIcon> = {
  entry: BookOpen,
  goal: Target,
  project: FolderClosed,
  task: SquareCheckBig,
  item: Link2,
  study: BookOpen,
  diary: LockKeyhole,
  report: FileText,
  opportunity: Inbox,
}
export function Heading({
  icon: Icon,
  title,
  children,
}: {
  icon: LucideIcon
  title: string
  children?: ReactNode
}) {
  return (
    <div className="cardTitle">
      <h2>
        <Icon />
        {title}
      </h2>
      <div className="actions">{children}</div>
    </div>
  )
}
export function More({ action, label = '查看全部' }: { action: () => void; label?: string }) {
  return (
    <button className="more" onClick={action}>
      {label}
      <ChevronRight size={15} />
    </button>
  )
}
export function Blank({
  text,
  onClick,
  cta,
  art,
  desc,
}: {
  text: string
  onClick?: () => void
  cta?: string
  art?: boolean
  desc?: string
}) {
  const Symbol = text.includes('项目')
    ? FolderClosed
    : text.includes('目标')
      ? Target
      : text.includes('机会')
        ? Inbox
        : null
  return (
    <div className="blank">
      {art ? <EmptyArt folder={text.includes('项目')} /> : Symbol ? <Symbol /> : null}
      <span>{text}</span>
      {desc && <small>{desc}</small>}
      {onClick && (
        <button className="text" onClick={onClick}>
          <Plus />
          {cta}
        </button>
      )}
    </div>
  )
}
export function Progress({ row }: { row: Row }) {
  const { rows } = useSpace(),
    p = progress(rows, row)
  return (
    <div className="progress">
      <div>
        <span style={{ width: p.pct + '%' }} />
      </div>
      <b>{p.pct}%</b>
      <small>
        {p.done} / {p.total} {row.kind === 'goal' ? '权重' : '任务'}
      </small>
    </div>
  )
}
export function TaskLine({ row: r }: { row: Row }) {
  const w = useSpace(),
    is = r.focus === w.today,
    p = w.lookup(r.project),
    g = w.lookup(r.goal)
  return (
    <div className={'taskLine ' + (r.done ? 'finished' : '')}>
      <button
        className="icon check"
        aria-label={r.done ? '重新打开' : '完成任务'}
        onClick={() =>
          w.run(async () => {
            await w.save({ ...r, done: r.done ? '' : w.today })
            w.notify(r.done ? '任务已重新打开' : '任务已完成，进度已更新')
          })
        }
      >
        {r.done ? <SquareCheckBig /> : <Square />}
      </button>
      <button className="lineMain" onClick={() => w.edit(r)}>
        <strong>{r.title}</strong>
        {(p || g || r.body) && <small>{[p?.title, g?.title, r.body].filter(Boolean).join(' · ')}</small>}
      </button>
      <button
        className="icon taskNote"
        aria-label={'写学习记录 · ' + r.title}
        title="写学习记录，自动关联此任务"
        onClick={() => w.create('study', { task: r.id, project: r.project, title: r.title })}
      >
        <NotebookPen />
      </button>
      <em className={'priority p' + r.priority}>
        <Flag size={13} />
        {r.priority}
      </em>
      <small className={r.due && r.due < w.today && !r.done ? 'danger' : ''}>
        {r.due ? r.due.slice(5) : is ? '无截止日' : '未安排'}
      </small>
      <button
        className={'icon ' + (is ? 'gold' : '')}
        aria-label={is ? '取消重点' : '设为今日重点'}
        title={is ? '取消重点' : '设为今日重点（最多三件）'}
        onClick={() =>
          w.run(async () => {
            await w.save({ ...r, focus: is ? '' : w.today })
            w.notify(is ? '已取消重点' : '已设为今日重点')
          })
        }
      >
        <Star fill={is ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}
export function Entry({ row: r, compact = false }: { row: Row; compact?: boolean }) {
  const w = useSpace(),
    Icon = icons[r.kind],
    prog = r.kind === 'goal' || r.kind === 'project',
    opp = r.kind === 'opportunity'
  if (r.kind === 'task') return <TaskLine row={r} />
  const meta = [
    r.kind === 'report' ? (r.confirmed ? '已确认' : '草稿') : null,
    r.group,
    w.lookup(r.project)?.title,
    r.kind === 'goal' ? w.lookup(r.parent)?.title : null,
    prog ? projectStatus(r) : null,
    opp ? r.source || '来源未知' : null,
    r.date,
    r.due ? '至 ' + r.due : opp ? '截止未知' : '',
  ].filter(Boolean)
  return (
    <div className="entry">
      {!compact && (
        <span className={'tile ' + r.kind}>
          <Icon />
        </span>
      )}
      <button className="lineMain" onClick={() => w.edit(r)}>
        <strong>{r.title}</strong>
        {meta.length > 0 && <small>{meta.join(' · ')}</small>}
        {!compact && r.body && <span className="excerpt">{r.body}</span>}
        {prog && <Progress row={r} />}
      </button>
      {r.url && (
        <a className="icon" aria-label="打开原始链接" href={r.url} target="_blank" rel="noreferrer">
          <Link2 />
        </a>
      )}
      {opp ? (
        <button
          className={'icon ' + (r.starred ? 'gold' : '')}
          title="切换收藏"
          onClick={() =>
            w.run(async () => {
              await w.save({ ...r, starred: !r.starred })
            })
          }
        >
          <Star fill={r.starred ? 'currentColor' : 'none'} />
        </button>
      ) : (
        <button className="icon" aria-label={'查看' + r.title} onClick={() => w.edit(r)}>
          <ChevronRight />
        </button>
      )}
    </div>
  )
}
export function List({ items, empty = '暂无记录' }: { items: Row[]; empty?: string }) {
  return items.length ? items.map((r) => <Entry row={r} key={r.id} />) : <Blank text={empty} />
}
export function Trash({ items }: { items: Row[] }) {
  const w = useSpace()
  return items.length ? (
    items.map((r) => (
      <div className="entry" key={r.id}>
        <div className="lineMain">
          <strong>{r.title}</strong>
          <small>{labels[r.kind]} · 已删除</small>
        </div>
        <button
          className="btn"
          onClick={() =>
            w.run(async () => {
              await w.save(r, false)
              w.notify('已恢复')
            })
          }
        >
          <RotateCcw />
          恢复
        </button>
      </div>
    ))
  ) : (
    <Blank text="回收站为空" />
  )
}
export const pageIcons = { ...icons, trash: Trash2, study: NotebookPen, task: ClipboardList }
