import test from 'node:test'
import assert from 'node:assert/strict'
import { fields, projectStatus, setProjectStatus } from '../shared/model.ts'
import { digest } from '../shared/insights.ts'
import { defaults, schema } from '../shared/model.ts'
import { randomUUID } from 'node:crypto'

test('未开始的项目保留 V2 格式，不进入今日简报，开始后保留原有元数据', () => {
  const draft = fields.parse({ kind: 'project', title: '未来考核', meta: { 下一步: '阅读要求' } })
  const pending = schema.parse({
    ...draft, id: randomUUID(), updated: new Date().toISOString(), deleted: '',
    ...setProjectStatus(draft, '未开始'),
  })
  assert.equal(pending.status, '暂停')
  assert.equal(projectStatus(pending), '未开始')
  assert.ok(!digest([pending], defaults).links?.includes(pending.id))
  const started = schema.parse({ ...pending, ...setProjectStatus(pending, '进行中') })
  assert.equal(projectStatus(started), '进行中')
  assert.deepEqual(started.meta, draft.meta)
  assert.ok(digest([started], defaults).links?.includes(pending.id))
  assert.equal(projectStatus({ ...started, status: '暂停' }), '暂停')
})
