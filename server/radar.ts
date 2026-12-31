import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { load } from 'cheerio'
import { XMLParser } from 'fast-xml-parser'
import { publicText } from './public.ts'
import { Store, Invalid, ensure } from './store.ts'
import { day, type Row, type Draft } from '../shared/model.ts'
import { words, includes } from '../shared/insights.ts'
import { presets } from '../shared/modules.ts'
export interface Hit {
  title: string
  url: string
  body: string
  published: string
}
const clean = (s: unknown) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
function plain(s: unknown) {
  const $ = load(String(s ?? ''))
  $('style,script,noscript,iframe,form').remove()
  return clean($.text()).slice(0, 1400)
}
function link(raw: string, base: string) {
  try {
    if (!raw || raw.startsWith('#')) return ''
    const u = new URL(raw, base)
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return ''
    for (const k of u.searchParams.keys()) if (/^utm_|^fbclid$/i.test(k)) u.searchParams.delete(k)
    return u.href.slice(0, 2000)
  } catch {
    return ''
  }
}
export async function article(url: string) {
  const r = await publicText(url),
    $ = load(r.text)
  $('style,script,iframe,noscript,nav,form').remove()
  const title = clean(
    $('meta[property="og:title"]').attr('content') || $('title').text() || $('h1').first().text(),
  )
  ensure(title && !/登录|sign in|验证码|access denied/i.test(title), '未取得可用公开标题，请手填')
  return {
    title: title.slice(0, 160),
    url: r.url,
    body: clean(
      $('meta[name="description"],meta[property="og:description"]').first().attr('content') ||
        $('article p,main p').first().text(),
    ).slice(0, 1800),
  }
}
export function parseSource(text: string, base: string, type: string, selector = ''): Hit[] {
  const list: Hit[] = []
  function push(title: unknown, url: unknown, body: unknown = '', date: unknown = '') {
    const href = link(String(url || ''), base),
      name = clean(title).slice(0, 160)
    if (!href || !name || list.some((x) => x.url === href)) return
    list.push({ title: name, url: href, body: plain(body), published: clean(date).slice(0, 70) })
  }
  if (type === 'RSS / Atom') {
    ensure(!/<!DOCTYPE|<!ENTITY/i.test(text), '源含不支持的 XML 声明')
    const feed = new XMLParser({
      ignoreAttributes: false,
      parseTagValue: false,
      processEntities: false,
      removeNSPrefix: true,
    }).parse(text)
    const entries = feed.rss?.channel?.item || feed.feed?.entry || feed.RDF?.item || []
    for (const x of [entries].flat().slice(0, 100)) {
      const links = [x.link].flat(),
        l = links.find((l) => l?.['@_rel'] === 'alternate') || links[0]
      push(
        plain(x.title?.['#text'] || x.title),
        l?.['@_href'] || l?.['#text'] || l,
        x.description || x.summary?.['#text'] || x.summary || x.content?.['#text'] || x.content,
        x.pubDate || x.published || x.date,
      )
    }
  } else if (type === '公开 JSON' || type === 'GitHub 发布') {
    const json = JSON.parse(text)
    const array = Array.isArray(json) ? json : json.items || json.data || json.jobs || json.results || []
    ensure(Array.isArray(array), '未找到可识别的 JSON 数组')
    for (const x of array.slice(0, 100))
      push(
        x.title || x.name || x.tag_name,
        x.html_url || x.url || x.link,
        x.description || x.body || x.summary,
        x.published_at || x.publication_date || x.published || x.created_at,
      )
  } else {
    const $ = load(text),
      host = new URL(base).hostname
    $('style,script,noscript,iframe,form').remove()
    ensure(!selector || /^[\w.# -]{1,80}$/.test(selector), '仅支持简单 CSS 类、标签和 ID 选择器')
    const sel =
      selector ||
      (
        {
          'www.szpu.edu.cn': 'a[href*="info/"]',
          'www.robomaster.com': 'a[href*="/announcement/"]',
          'www.szcec.com': 'a[href]',
        } as Record<string, string>
      )[host] ||
      'article a[href],main a[href],li a[href]'
    $(sel)
      .toArray()
      .slice(0, 600)
      .forEach((x) => {
        const a = $(x),
          s = clean(a.text())
        if (s.length < 6 || (host === 'www.szcec.com' && !/\d+月\d+日/.test(s))) return
        const headline = clean(
          a.attr('title') || a.find('h2,h3,h4,.title,.tit').first().text() || s.split(' ')[0],
        )
        const date = s.match(/20\d\d[.\-/]\d\d[.\-/]\d\d/)?.[0]
        push(
          headline.length >= 5 ? headline : s,
          a.attr('href'),
          s === headline ? '' : s,
          host === 'www.szcec.com' ? '' : date,
        )
      })
  }
  ensure(list.length, '未找到可用条目，可能为空、需登录或网页结构已改变')
  return list
}
export function preset(i: number): Draft {
  const p = presets[i]
  ensure(p, '来源不存在')
  const [title, url, type, group, tag] = p
  return {
    kind: 'entry',
    group: '信息源',
    title,
    url,
    meta: { 采集类型: type, 信息类型: group, 技术方向: tag, 启用: '否', 刷新间隔小时: '24' },
  }
}
export async function collect(src: Draft) {
  const url = src.url || ''
  // 只有固定的公开项目可用本机 CLI 配额，不向任意来源传递授权。
  const r =
    process.env.GH_BIN &&
    url === 'https://api.github.com/repos/opencv/opencv/releases' &&
    src.meta?.采集类型 === 'GitHub 发布'
      ? {
          url,
          text: (
            await promisify(execFile)(
              process.env.GH_BIN,
              ['api', '--hostname', 'github.com', 'repos/opencv/opencv/releases'],
              { windowsHide: true, timeout: 25000, maxBuffer: 3500000 },
            )
          ).stdout,
        }
      : await publicText(url)
  const hits = parseSource(r.text, r.url, src.meta?.采集类型 || '网页', src.meta?.选择器)
  const terms = words(src.meta?.关键词)
  return hits
    .filter((x) => !terms.length || terms.some((w) => includes(x.title + ' ' + x.body, w)))
    .slice(0, 15)
}
export function ingest(db: Store, src: Row, hits: Hit[]) {
  const rows = db.rows().filter((x) => x.kind === 'opportunity')
  let added = 0
  const normalize = (s: string) => s.toLowerCase().replace(/[\s\p{P}]/gu, '')
  for (const h of hits) {
    const match = rows.find(
      (x) =>
        x.url === h.url ||
        (normalize(x.title).length >= 10 &&
          normalize(x.title) === normalize(h.title) &&
          (!x.meta.发布时间 || !h.published || x.meta.发布时间.slice(0, 4) === h.published.slice(0, 4))),
    )
    const proof = src.title + ' · ' + h.url
    if (match) {
      if (!match.deleted && !match.meta.证据来源?.includes(h.url) && match.url !== h.url) {
        match.meta.证据来源 = [match.meta.证据来源, proof].filter(Boolean).join('\n').slice(0, 6000)
        Object.assign(match, db.save(match))
      }
      continue
    }
    rows.push(
      db.save({
        kind: 'opportunity',
        title: h.title,
        url: h.url,
        body: h.body,
        date: day(),
        source: src.title,
        meta: {
          信息类型: src.meta.信息类型 || '技术资讯',
          技术方向: src.meta.技术方向 || '',
          发布时间: h.published,
          采集时间: new Date().toISOString(),
          证据来源: proof,
          核验状态: '待核验',
        },
      }),
    )
    added++
  }
  return added
}
export function log(db: Store, name: string, detail: string, ok = true) {
  const list = JSON.parse(db.runtime('logs') || '[]')
  db.put(
    'logs',
    JSON.stringify([{ time: new Date().toISOString(), name, detail, ok }, ...list].slice(0, 150)),
  )
}
export const message = (e: unknown) =>
  e instanceof Invalid ? e.message : '来源不可用，请检查网址、网络与数据格式'
const locks = new Set<string>()
export async function refreshSource(db: Store, id: string, test = false) {
  const src = db.rows().find((x) => !x.deleted && x.id === id && x.group === '信息源')
  ensure(src, '未找到来源')
  ensure(!locks.has(id), '当前来源正在采集')
  locks.add(id)
  const saveStatus = (detail: string, ok: boolean) => {
    const current = db.rows().find((x) => x.id === id && !x.deleted)
    if (!current || current.updated !== src.updated) return
    const now = new Date().toISOString()
    db.save({
      ...current,
      meta: {
        ...current.meta,
        最近尝试: now,
        最近成功: ok ? now : current.meta.最近成功 || '',
        最近错误: ok ? '' : detail,
        上次采集: test ? current.meta.上次采集 || '' : now,
        运行状态: detail,
      },
    })
    log(db, src.title, detail, ok)
  }
  try {
    const hits = await collect(src)
    return db.transaction(() => {
      ensure(
        db.rows().some((x) => x.id === id && x.updated === src.updated && !x.deleted),
        '来源已改变，请重试',
      )
      const n = test ? 0 : ingest(db, src, hits)
      const detail = (test ? '连接成功，' : '') + '匹配 ' + hits.length + ' 条，新增 ' + n + ' 条'
      saveStatus(detail, true)
      return { detail, preview: hits.slice(0, 3) }
    })
  } catch (e) {
    saveStatus(message(e), false)
    throw new Invalid(message(e))
  } finally {
    locks.delete(id)
  }
}
