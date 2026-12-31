import { Store, ensure } from './store.ts'
import { day, shift } from '../shared/model.ts'
const db = new Store(process.argv[2] === 'demo' ? 'data/demo' : undefined)
try {
  db.transaction(() => {
    switch (process.argv[2]) {
      case 'init':
        console.log('数据库已就绪', db.dir)
        break
      case 'backup':
        console.log('完整备份已保存', db.backup())
        break
      case 'restore':
        ensure(process.argv[4] === '--confirm', '恢复会替换当前库。请核对备份文件名并传入 --confirm')
        db.restore(process.argv[3])
        console.log('已恢复')
        break
      case 'demo': {
        ensure(
          !db.rows().length && !db.rows(true).length,
          '演示命令仅支持空库，请使用独立的 GROWTH_DATA',
        )
        const project = db.save({
          kind: 'project',
          title: '示例 · 视觉追踪实验',
          role: '测试',
          stack: 'Python、OpenCV',
        }).id
        const goal = db.save({
          kind: 'goal',
          project,
          title: '示例 · 验证不同光照下的跟踪效果',
          group: '学期计划',
        }).id
        for (const [i, title] of [
          '整理测试视频',
          '对照不同曝光参数',
          '记录误检场景',
          '撰写复现说明',
        ].entries()) {
          db.save({
            kind: 'task',
            title: '示例 · ' + title,
            project,
            goal,
            due: shift(day(), i === 3 ? 1 : 0),
            focus: i === 1 ? day() : '',
            done: i === 0 ? day() : '',
          })
        }
        console.log('示例已写入独立测试库，请勿用于真实报告')
        break
      }
      default:
        throw Error('未知命令')
    }
  })
} finally {
  db.db.close()
}
