import test from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { configured, organize } from '../server/ai.ts'

test('未配置模型时拒绝请求，配置后仅发送学习原文，不接受附加字段', async () => {
  delete process.env.AI_URL
  assert.equal(configured(), false)
  await assert.rejects(() => organize({ text: '原文' }), /未配置/)
  const bodies: string[] = []
  const model = createServer((req, res) => {
    let body = ''
    req.on('data', (b) => (body += b))
    req.on('end', () => {
      bodies.push(body)
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { content: '模型建议稿' } }] }))
    })
  }).listen(0, '127.0.0.1')
  await once(model, 'listening')
  try {
    const address = model.address()
    assert.ok(address && typeof address !== 'string')
    process.env.AI_URL = 'http://127.0.0.1:' + address.port + '/v1/chat/completions'
    process.env.AI_MODEL = 'mock'
    process.env.AI_KEY = 'only-in-header'
    await assert.rejects(() => organize({ text: '原文', diary: '私密样本' }))
    const result = await organize({ text: '原文' })
    assert.equal(bodies.length, 1)
    assert.equal(JSON.parse(bodies[0]).messages[1].content, '原文')
    assert.doesNotMatch(bodies[0], /私密样本|only-in-header/)
    assert.deepEqual(result, { text: '模型建议稿' })
  } finally {
    model.close()
  }
})
