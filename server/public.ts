import { lookup } from 'node:dns/promises'
import { request } from 'node:https'
import ipaddr from 'ipaddr.js'
import { ensure, Invalid } from './store.ts'

export function publicAddress(address: string) {
  const ip = ipaddr.process(address.replace(/^\[|\]$/g, ''))
  return ip.range() === 'unicast' && !address.startsWith('169.254.')
}
export async function publicText(raw: string, redirects = 0): Promise<{ url: string; text: string }> {
  const url = new URL(raw)
  ensure(
    url.protocol === 'https:' && !url.port && !url.username && !url.password,
    '采集只允许标准端口的 HTTPS 公开网址',
  )
  const host = url.hostname.replace(/^\[|\]$/g, '')
  ensure(
    !ipaddr.isValid(host) && host.includes('.') && !/\.(local|internal|localhost|home|lan)$/i.test(host),
    '不支持内网、裸 IP 或本机地址',
  )
  const answers = await lookup(host, { all: true })
  ensure(answers.length && answers.every((x) => publicAddress(x.address)), '地址指向非公开网络')
  const node = answers.find((x) => x.family === 4) || answers[0]
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: 'GET',
        agent: false,
        family: node.family,
        lookup: (_h, _o, cb) => cb(null, node.address, node.family),
        headers: {
          Accept:
            'text/html, application/json, application/xml, application/rss+xml, application/atom+xml, text/plain',
          'User-Agent': 'GrowthWorkspace/2 (+personal-reader)',
          'Accept-Encoding': 'identity',
        },
        signal: AbortSignal.timeout(16000),
      },
      (res) => {
        const code = res.statusCode || 0
        if ([301, 302, 303, 307, 308].includes(code) && res.headers.location && redirects < 3) {
          res.destroy()
          try {
            resolve(publicText(new URL(res.headers.location, url).href, redirects + 1))
          } catch {
            reject(new Invalid('重定向地址无效'))
          }
          return
        }
        if (code !== 200) {
          res.destroy()
          reject(new Invalid('来源返回 HTTP ' + code + (code === 403 ? '，可能需要授权或已限流' : '')))
          return
        }
        const type = res.headers['content-type'] || ''
        if (!/html|json|xml|text\/plain/i.test(type)) {
          res.destroy()
          reject(new Invalid('不支持的远程文件类型'))
          return
        }
        const parts: Buffer[] = []
        let size = 0
        res.on('data', (b: Buffer) => {
          size += b.length
          if (size > 3500000) {
            reject(new Invalid('响应超过 3.5 MB'))
            res.destroy()
          } else parts.push(b)
        })
        res.on('error', () => reject(new Invalid('来源传输中断')))
        res.on('end', () => {
          const raw = Buffer.concat(parts)
          const charset = /gbk|gb2312|gb18030/i.test(type + raw.subarray(0, 700).toString())
            ? 'gb18030'
            : 'utf-8'
          resolve({ url: url.href, text: new TextDecoder(charset).decode(raw) })
        })
      },
    )
    req.on('error', () => reject(new Invalid('来源超时、网络或 TLS 连接失败')))
    req.end()
  })
}
