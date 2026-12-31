import { active, day, shift, monday, important, type Row, type Settings, type Draft } from './model.ts'
import { briefSections, levels, privateModules, skillNames } from './modules.ts'
export const allowed = (r: Row) =>
  active(r) && r.kind !== 'diary' && r.meta?.隐私 !== '仅本人' && !privateModules.includes(r.group)
export const words = (s = '') => [...new Set(s.split(/[,\s，、；;|/]+/).filter(Boolean))]
export function content(r: Row) {
  return [r.title, r.body, r.group, r.source, r.stack, ...Object.values(r.meta)].join(' ')
}
export const includes = (s: string, w: string) => s.toLowerCase().includes(w.toLowerCase())
export const display = (r: Row) => (r.kind === 'entry' ? r.group : r.title)
export const dateOf = (r: Row) => r.date || day(new Date(r.updated))
export const openRadar = (x: Row, t = day()) =>
  x.kind === 'opportunity' &&
  active(x) &&
  x.status !== '归档' &&
  x.meta.阅读状态 !== '忽略' &&
  (!x.due || x.due >= t || x.meta.活动日期 >= t)
export const needs = (r: Row) =>
  !r.meta.当前等级 || !r.meta.掌握证据 || r.meta.当前等级[1] < (r.meta.目标等级 || levels[3])[1]
export function matchJobs(r: Row, rows: Row[]) {
  const skills = rows.filter((x) => x.group === '能力地图')
  const requested = words(r.meta.技能清单)
  const terms = [...new Set([...requested, ...skillNames, ...skills.map((s) => s.title)])]
  return terms
    .filter(
      (t) => requested.includes(t) || includes([r.body, r.meta.硬性要求, r.meta.加分项].join(' '), t),
    )
    .map((t) => {
      const s = skills.find((x) => x.title.toLowerCase() === t.toLowerCase())
      const level = Number(s?.meta.当前等级?.[1] || 0)
      const proven =
        s &&
        (s.meta.掌握证据 ||
          rows.some(
            (x) => x.group === '能力验证' && x.links.includes(s.id) && x.meta.验证结果 === '通过',
          ))
      return {
        name: t,
        id: s?.id,
        where: includes(r.meta.硬性要求 || '', t)
          ? '硬性要求'
          : includes(r.meta.加分项 || '', t)
            ? '加分项'
            : '样本提及',
        state: !level ? '尚未掌握' : level < 3 ? '建议学习' : !proven ? '需要验证' : '已经掌握',
      }
    })
}
export function recommend(rows: Row[], settings: Settings, t = day()) {
  const focus = words([settings.v2.关注方向, settings.v2.兴趣爱好].filter(Boolean).join('、'))
  const targets = rows.filter((x) => x.kind === 'goal' || x.kind === 'project' || x.group === '能力地图')
  const feedback = rows.filter(
    (x) => x.kind === 'opportunity' && (x.starred || x.meta.阅读状态 === '忽略'),
  )
  return rows
    .filter((x) => openRadar(x, t))
    .map((r) => {
      const s = content(r)
      const hits = [...new Set([...focus, ...targets.map((x) => x.title)].filter((w) => includes(s, w)))]
      const gaps = targets.filter((x) => x.group === '能力地图' && needs(x) && hits.includes(x.title))
      const signal = feedback
        .filter(
          (f) =>
            (f.source && f.source === r.source) ||
            (f.meta.技术方向 && f.meta.技术方向 === r.meta.技术方向),
        )
        .reduce((n, f) => n + (f.starred ? 1 : -1), 0)
      const urgent = r.due && r.due >= t && r.due <= shift(t, 3)
      const rank =
        hits.length * 3 + (urgent ? 3 : 0) + (r.starred ? 4 : 0) + Math.max(-3, Math.min(3, signal))
      const category = urgent
        ? '立即行动'
        : r.due && r.due >= t
          ? '提前准备'
          : rank > 0
            ? '持续关注'
            : '暂时了解'
      const action =
        r.meta.信息类型 === '招聘'
          ? '对照岗位样本识别技能需求'
          : r.meta.信息类型 === '开源'
            ? '评估是否能用于现有项目'
            : '了解该方向的近期进展或参与条件'
      const reason =
        (hits.length ? '匹配 ' + hits.slice(0, 4).join('、') : '暂无直接匹配') +
        '。可尝试' +
        action +
        '。' +
        (gaps.length ? '先验证 ' + gaps.map((x) => x.title).join('、') : '能力要求需查阅原文') +
        '。' +
        (urgent
          ? '临近截止，优先核实。'
          : rank > 0
            ? '建议先花 10 分钟核对来源。'
            : '暂不占用本周计划。')
      return { r, rank, category, reason }
    })
    .sort(
      (a, b) =>
        b.rank - a.rank ||
        (b.r.meta.发布时间 || b.r.updated).localeCompare(a.r.meta.发布时间 || a.r.updated),
    )
}
export function trends(rows: Row[], t = day()) {
  const recent = rows.filter(
    (x) =>
      dateOf(x) >= shift(t, -6) &&
      dateOf(x) <= t &&
      (x.kind === 'opportunity' || x.group === '职业规划'),
  )
  const keywords = skillNames
    .map((name) => ({ name, n: recent.filter((x) => includes(content(x), name)).length }))
    .filter((x) => x.n)
    .sort((a, b) => b.n - a.n)
  return (
    '近七天收集 ' +
    recent.length +
    ' 条，招聘样本 ' +
    recent.filter((x) => x.group === '职业规划' || x.meta.信息类型 === '招聘').length +
    ' 条。' +
    (keywords.length
      ? '样本提及 ' +
        keywords
          .slice(0, 8)
          .map((x) => x.name + ' × ' + x.n)
          .join('、')
      : '暂无技能词频依据') +
    '。仅反映个人样本。'
  )
}
export function digest(rows: Row[], s: Settings, t = day()): Draft {
  rows = rows.filter(active)
  const p = rows
    .filter((x) => x.kind === 'task' && !x.done)
    .sort(
      (a, b) =>
        Number(b.focus === t) - Number(a.focus === t) ||
        '高中低'.indexOf(a.priority) - '高中低'.indexOf(b.priority) ||
        (a.due || '9').localeCompare(b.due || '9'),
    )
  const today = p.filter((x) => important(x, t))
  const study = rows.find((x) => x.kind === 'study' && x.date <= t)
  const weak = rows.filter(
    (x) =>
      x.group === '能力地图' &&
      (needs(x) ||
        rows.find((y) => y.group === '能力验证' && y.links.includes(x.id))?.meta.验证结果 === '需改进'),
  )
  const appointments = rows
    .filter((x) => x.group === '重要日程' && x.date === t && x.meta.开始时间)
    .sort((a, b) => a.meta.开始时间.localeCompare(b.meta.开始时间))
  const asMinutes = (v: string) => Number(v.slice(0, 2)) * 60 + Number(v.slice(3, 5))
  const meetingMinutes = appointments.reduce(
    (n, x) =>
      n + (x.meta.结束时间 ? Math.max(0, asMinutes(x.meta.结束时间) - asMinutes(x.meta.开始时间)) : 0),
    0,
  )
  const mins =
    meetingMinutes +
    today.reduce((a, x) => a + Number(x.meta.预计分钟 || 0), 0) +
    rows
      .filter(
        (x) => x.group === '学习计划' && x.status === '进行中' && (!x.due || x.due >= t) && x.date <= t,
      )
      .reduce((a, x) => a + Number(x.meta.每日分钟 || 0), 0)
  const budget = Number(s.v2.每日分钟 || 120)
  const picks = recommend(rows, s, t).slice(0, Number(s.v2.每日条数 || 4))
  const sections: string[][] = briefSections.map(() => [])
  const links: string[] = []
  const add = (i: number, x: Row, txt = x.title) => {
    sections[i].push(txt)
    links.push(x.id)
  }
  const top = [...today, ...p.filter((x) => !today.includes(x) && x.due && x.due < t)].slice(0, 3)
  top.forEach((x) => add(0, x))
  rows
    .filter((x) => x.group === '重要日程' && x.date === t)
    .slice(0, 3 - top.length)
    .forEach((x) => add(0, x))
  p.filter((x) => x.due && x.due <= shift(t, 6))
    .slice(0, 10)
    .forEach((x) => add(1, x, (x.due < t ? '逾期 ' : '') + x.due + ' ' + x.title))
  rows
    .filter((x) => x.kind === 'project' && x.status === '进行中')
    .slice(0, 8)
    .forEach((x) =>
      add(
        2,
        x,
        x.title + ' · ' + (x.meta.下一步 || p.find((y) => y.project === x.id)?.title || '待拆解任务'),
      ),
    )
  rows
    .filter((x) => x.meta.复习日期 && x.meta.复习日期 <= t)
    .slice(0, 10)
    .forEach((x) => add(3, x))
  picks.forEach(({ r, category, reason }) =>
    add(
      ['活动', '竞赛', '展会', '招聘', '学校通知'].includes(r.meta.信息类型) ? 5 : 4,
      r,
      category + ' · ' + r.title + '\n' + reason,
    ),
  )
  weak
    .slice(0, 5)
    .forEach((x) => add(6, x, x.title + ' · ' + (x.meta.掌握证据 ? '低于目标等级' : '缺少掌握证据')))
  const anchor = study || weak[0] || today[0] || rows.find((x) => x.kind === 'goal')
  if (anchor) {
    add(7, anchor, '关于「' + anchor.title + '」，什么反例能推翻当前判断？')
    add(8, anchor, '不看参考资料，用 10 分钟讲解「' + anchor.title + '」，列出无法解释的一步。')
  }
  sections[9].push(
    '已计划 ' +
      mins +
      ' / ' +
      budget +
      ' 分钟，' +
      (mins > budget ? '超出 ' + (mins - budget) + ' 分钟' : '未超预算') +
      '。另有 ' +
      today.filter((x) => !x.meta.预计分钟).length +
      ' 项任务未估时。',
  )
  appointments.forEach((x, i) => {
    const clash = appointments.slice(0, i).find((y) => y.meta.结束时间 > x.meta.开始时间)
    if (clash) add(9, x, '日程冲突 · ' + clash.title + ' 与 ' + x.title)
  })
  const order = s.v2.简报顺序?.split('|') || briefSections
  return {
    kind: 'entry',
    group: '智能简报',
    date: t,
    title: t + ' 成长简报',
    links: [...new Set(links)],
    body:
      order
        .map(
          (n) => '【' + n + '】\n' + (sections[briefSections.indexOf(n)]?.join('\n') || '暂无对应记录'),
        )
        .join('\n\n') +
      '\n\n' +
      trends(rows, t),
  }
}
const actions = [
  '复现一个最小实验并记录失败样本',
  '找一篇相邻专业文章，画一张概念对照表',
  '从雷达原始链接核对一个行业判断',
  '阅读一个开源仓库的贡献指南，写下可复现的问题',
  '组织一次项目进度讨论并记录分歧',
  '找一位潜在用户访谈并整理需求',
  '录制一段三分钟技术讲解，自查表达',
  '列出一个观点的反例并做小实验',
  '选一段读过的文字画一张分镜',
  '观察校园真实场景，记录三个使用障碍',
]
export function challenge(rows: Row[], s: Settings, t = day(), offset = 0): Draft {
  const i = (Math.floor(Date.parse(monday(t)) / 604800000) + offset) % actions.length
  const focus =
    rows.find((x) => x.kind === 'project' && x.status === '进行中') ||
    rows.find((x) => x.group === '能力地图' && needs(x))
  const mins = Math.min(Number(s.v2.每周探索分钟 || 60), 45)
  const point = focus?.title || words(s.v2.关注方向)[0] || '本周学习'
  return {
    kind: 'entry',
    group: '探索挑战',
    date: monday(t),
    due: shift(monday(t), 6),
    title: actions[i],
    links: focus ? [focus.id] : [],
    meta: {
      方向: [
        '技术深度',
        '跨领域学习',
        '行业见识',
        '开源贡献',
        '领导能力',
        '产品实践',
        '公开表达',
        '独立思考',
        '人文艺术',
        '社会体验',
      ][i],
      推荐原因: '结合「' + point + '」与每周可用时间',
      预期收获: '形成一份可以回看和验证的具体材料',
      步骤: '选取「' + point + '」中的一个小问题。' + actions[i] + '。留下材料，写下下一步。',
      预计分钟: String(mins),
      难度: mins < 25 ? '入门' : '适中',
      挑战状态: '待选择',
    },
    body: '完成后附上截图、实验记录或复盘。',
  }
}
