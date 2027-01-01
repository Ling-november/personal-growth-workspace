import { createContext, useContext, type ReactNode } from 'react'
import type { Row, Settings, Draft, Kind } from '../shared/model'
export type Page =
  | 'entry'
  | 'home'
  | 'goal'
  | 'task'
  | 'project'
  | 'study'
  | 'diary'
  | 'opportunity'
  | 'report'
  | 'settings'
  | 'trash'
export type Modal = Draft | 'search' | 'alerts' | 'customize' | 'newReport' | null
export type State = {
  runtime: {
    remote: boolean
    shared?: boolean
    logs: { name: string; time: string; detail: string; ok: boolean }[]
    last: string
    usage: { month: string; used: number; calls: number; max: number }
    github: boolean
    email: boolean
    webhook: boolean
    embedding: boolean
    model: string
    provider: string
  }
  rows: Row[]
  settings: Settings
  today: string
  ai: boolean
  pdf: boolean
  backups: string[]
  maintenance: string
}
export type Workspace = State & {
  all: Row[]
  journals: Row[]
  go: (page: Page, id?: string) => void
  open: (modal: Modal) => void
  create: (kind: Kind, extra?: Partial<Row>) => void
  edit: (r: Row) => void
  notify: (msg: string) => void
  run: (fn: () => Promise<void>) => Promise<void>
  save: (d: Draft, trash?: boolean) => Promise<Row>
  busy: boolean
  reload: () => Promise<void>
  lookup: (id?: string) => Row | undefined
  configure: (s: Settings) => Promise<void>
}
export const Context = createContext<Workspace>(null!)
export const useSpace = () => useContext(Context)
export async function api<T = unknown>(url: string, data?: unknown): Promise<T> {
  let response
  try {
    response = await fetch(
      '/api/' + url,
      data === undefined
        ? {}
        : {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
          },
    )
  } catch {
    throw Error('无法连接本地服务，请检查服务后重试')
  }
  const result = await response.json()
  if (!response.ok) throw Error(result.error || '操作失败')
  return result
}
export function ModalBox({
  title,
  children,
  wide = false,
  close,
}: {
  title: string
  children: ReactNode
  wide?: boolean
  close?: () => void
}) {
  const w = useSpace()
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && close && !wide) close()
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={'dialog ' + (wide ? 'wide' : '')}
      >
        <header>
          <h2>{title}</h2>
          <button
            className="icon close"
            aria-label="关闭"
            onClick={() => (close ? close() : w.open(null))}
          >
            ×
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}
export const filterText = (r: Row, q: string) =>
  [
    r.title,
    r.body,
    r.role,
    r.stack,
    r.source,
    r.url,
    ...Object.values(r.meta || {}),
    ...r.attachments.map((x) => x.name),
    r.group,
    r.criteria,
    ...r.points.map((p) => p.name),
  ]
    .join(' ')
    .toLowerCase()
    .includes(q.trim().toLowerCase())
