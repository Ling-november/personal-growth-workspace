// 显式运行才访问预置公开来源，不使用正式记录。
import { presets } from '../shared/modules.ts'
import { collect, preset, ingest } from '../server/radar.ts'
import { Store } from '../server/store.ts'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const dir = mkdtempSync(join(tmpdir(), 'growth-live-'))
const db = new Store(dir)
let success = 0
try {
  for (let i = 0; i < presets.length; i += 3) {
    await Promise.all(
      presets.slice(i, i + 3).map(async ([name], j) => {
        const src = db.save(preset(i + j))
        try {
          const rows = await collect(src)
          if (!rows.length) throw Error('空结果')
          const count = db.transaction(() => ingest(db, src, rows))
          if (db.transaction(() => ingest(db, src, rows)) !== 0) throw Error('重复采集')
          console.log(name, '匹配', rows.length, '新增', count, '重复刷新无新增')
          success++
        } catch (e) {
          console.error(name, e.message)
        }
      }),
    )
  }
  console.log('成功', success, '/', presets.length)
  if (success !== presets.length) process.exitCode = 1
} finally {
  db.db.close()
  rmSync(dir, { recursive: true, force: true })
}
