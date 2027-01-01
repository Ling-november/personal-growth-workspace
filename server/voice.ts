import { spawn } from 'node:child_process'
import { homedir } from 'node:os'
import { join } from 'node:path'
import type { Express } from 'express'
import { remote } from './mobile.ts'

export function installVoice(app: Express) {
  let busy = false
  app.post('/api/voice', (req, res) => {
    if (remote(req)) return res.sendStatus(403)
    const pcm = req.body?.pcm
    if (typeof pcm !== 'string' || pcm.length > 2700000)
      return res.status(400).json({ error: '请每次说一分钟以内' })
    const samples = Buffer.from(pcm, 'base64')
    if (samples.length % 2 || samples.length < 9600)
      return res.status(400).json({ error: '录音太短，请再试一次' })
    if (busy) return res.status(409).json({ error: '上一段正在识别，请稍后再试' })
    busy = true
    const script = join(homedir(), '.local/opt/growth-dictation/transcribe.py')
    const child = spawn('/usr/bin/python3', ['-IS', script], {
      timeout: 45000, env: { ...process.env, OPENBLAS_NUM_THREADS: '1' },
      stdio: ['pipe', 'pipe', 'ignore'],
    })
    let output = ''
    child.stdout.setEncoding('utf8').on('data', chunk => { output += chunk })
    child.stdin.on('error', () => child.kill())
    child.on('error', () => { output = '' })
    res.on('close', () => { if (!res.writableEnded) child.kill() })
    child.on('close', code => {
      busy = false
      if (res.destroyed) return
      if (code !== 0) res.status(500).json({ error: '本地语音识别失败，请重试' })
      else if (!output.trim()) res.status(422).json({ error: '没有听清，请检查麦克风静音并重试' })
      else res.json({ text: output.trim() })
    })
    child.stdin.end(samples)
  })
}
