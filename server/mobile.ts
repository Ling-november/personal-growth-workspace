import { networkInterfaces } from 'node:os'
import { randomBytes, randomInt, X509Certificate, timingSafeEqual } from 'node:crypto'
import { createServer, type Server } from 'node:https'
import type { Express, Request } from 'express'
import { ensure } from './store.ts'
import QRCode from 'qrcode'
import selfsigned from 'selfsigned'
export function addresses() {
  return Object.values(networkInterfaces())
    .flat()
    .filter(
      (x) =>
        x?.family === 'IPv4' &&
        !x.internal &&
        /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(x.address),
    )
    .map((x) => x!.address)
}
export const remote = (req: Request) => !!(req.socket as { encrypted?: boolean }).encrypted
const login =
  '<!doctype html><html lang="zh"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>手机配对</title><body style="font:16px system-ui;background:#eef5ff;color:#17305b;padding:8vw"><h2>成长工作台 · 手机配对</h2><p>请先核对电脑显示的证书指纹，再输入本次配对码。</p><form action="/pair" method="post"><input style="font-size:20px;width:100%;padding:10px" name="code" type="password" inputmode="numeric" required autocomplete="off" placeholder="10 位配对码"><button style="font-size:16px;margin-top:20px;padding:12px;background:#2258cf;color:white;border:none;border-radius:6px">连接本机工作台</button></form></body></html>'
export class Mobile {
  server?: Server
  address = ''
  url = ''
  qr = ''
  code = ''
  fingerprint = ''
  until = 0
  failures = 0
  session = ''
  status() {
    return {
      addresses: addresses(),
      url: this.url,
      qr: this.qr,
      code: this.code,
      fingerprint: this.fingerprint,
      until: this.until,
    }
  }
  close() {
    this.server?.close()
    this.server?.closeAllConnections()
    this.server = undefined
    this.address = this.session = this.code = this.qr = this.url = this.fingerprint = ''
    this.until = 0
  }
  async start(ip: string, app: Express) {
    ensure(
      !this.server && (addresses().includes(ip) || ip === '127.0.0.1'),
      '请选择本机可用的局域网地址',
    )
    const port = Number(process.env.MOBILE_PORT || 3443)
    const cert = await selfsigned.generate([{ name: 'commonName', value: ip }], {
      keySize: 2048,
      algorithm: 'sha256',
      extensions: [
        { name: 'basicConstraints', cA: false },
        { name: 'subjectAltName', altNames: [{ type: 7, ip }] },
      ],
    })
    const addr = ip + ':' + port,
      url = 'https://' + addr
    const pin = String(randomInt(1000000000, 10000000000))
    const qr = await QRCode.toDataURL(url)
    const server = createServer(
      { cert: cert.cert, key: cert.private, minVersion: 'TLSv1.2' },
      (req, res) => {
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader(
          'Content-Security-Policy',
          "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
        )
        if (
          req.headers.host !== addr ||
          (req.headers.origin && req.headers.origin !== url) ||
          Date.now() > this.until
        ) {
          res.writeHead(403).end()
          return
        }
        if (this.session && req.headers.cookie?.split('; ').includes('__Host-growth=' + this.session)) {
          if (/^\/api\/(?:mobile|backup|restore|settings|channel|github)/.test(req.url || '')) {
            res
              .writeHead(403, { 'Content-Type': 'application/json' })
              .end('{"error":"该操作仅限电脑本机"}')
            return
          }
          app(req, res)
          return
        }
        res.setHeader('Content-Type', 'text/html;charset=utf-8')
        if (
          req.url === '/pair' &&
          req.method === 'POST' &&
          req.headers.origin === url &&
          this.code &&
          this.failures < 6
        ) {
          let raw = ''
          req.on('data', (chunk) => {
            if (raw.length < 100) raw += chunk
          })
          req.on('end', () => {
            const code = new URLSearchParams(raw).get('code') || ''
            if (
              !this.code ||
              this.failures >= 6 ||
              !/^\d{10}$/.test(code) ||
              !timingSafeEqual(Buffer.from(code), Buffer.from(pin))
            ) {
              this.failures++
              res.writeHead(403).end(login + '<p>配对码不正确或已锁定，请在电脑重新开启。</p>')
              return
            }
            this.session = randomBytes(32).toString('hex')
            this.code = ''
            res
              .writeHead(303, {
                'Set-Cookie':
                  '__Host-growth=' +
                  this.session +
                  '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800',
                Location: '/',
              })
              .end()
          })
          return
        }
        if (req.url === '/') {
          res.end(this.code ? login : '已配对或连接失效，请在电脑重新开启。')
          return
        }
        res.writeHead(401).end('请从首页配对')
      },
    )
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, ip, resolve)
    })
    this.server = server
    this.address = addr
    this.url = url
    this.code = pin
    this.failures = 0
    this.qr = qr
    this.fingerprint = new X509Certificate(cert.cert).fingerprint256
    this.until = Date.now() + 8 * 3600000
    setTimeout(() => {
      if (this.server === server) this.close()
    }, 8 * 3600000).unref()
    return this.status()
  }
}
