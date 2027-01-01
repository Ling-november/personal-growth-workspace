import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { mkdtempSync, existsSync, writeFileSync, rmSync } from 'node:fs'
import { Store } from '../server/store.ts'

test('共享模式拒绝空库和丢失的分区，交替启动时保留修改和附件', () => {
  const dir = mkdtempSync(join(tmpdir(), 'dual-test-'))
  const id = randomUUID()
  process.env.GROWTH_DATA = dir
  process.env.GROWTH_SHARED_ID = id
  delete process.env.GROWTH_VOLUME
  try {
    assert.throws(() => new Store())
    writeFileSync(join(dir, 'workspace.id'), id)
    assert.throws(() => new Store())
    assert.ok(!existsSync(join(dir, 'workspace.sqlite')))
    const seed = new Store(dir)
    seed.db.close()
    const first = new Store()
    const fid = randomUUID()
    first.db.prepare('INSERT INTO files VALUES(?,?,?,?)').run(fid, 'a.txt','text/plain','YQ==')
    first.transaction(() => first.save({ kind: 'task', title: '第一步', attachments: [{ id: fid, name: 'a.txt' }] }))
    first.db.close()
    assert.ok(!existsSync(join(dir, 'workspace.sqlite-wal')))
    const second = new Store()
    assert.equal(second.rows()[0].attachments[0].id, fid)
    second.transaction(() => second.save({ ...second.rows()[0], title: '第二步' }))
    second.db.close()
    const again = new Store()
    assert.equal(again.rows()[0].title, '第二步')
    assert.equal(again.db.prepare('PRAGMA journal_mode').get()?.journal_mode, 'delete')
    again.db.close()
    writeFileSync(join(dir, 'workspace.id'), randomUUID())
    assert.throws(() => new Store(), /标识不匹配/)
  } finally { rmSync(dir, {recursive:true,force:true}) }
})
