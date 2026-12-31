// 单次文件解析在独立进程执行，避免不可信文件拖垮主服务。
import { mkdirSync, copyFileSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const data: Buffer[] = []
for await (const chunk of process.stdin) data.push(chunk)
const buf = Buffer.concat(data)
const [mime, ocr, dir] = process.argv.slice(2)
let text = ''
if (mime.startsWith('image/')) {
  const { loadImage } = await import('@napi-rs/canvas')
  const image = await loadImage(buf)
  if (image.width * image.height > 12000000) throw Error('size')
  if (ocr === 'yes') {
    const { createWorker } = await import('tesseract.js')
    const langPath = join(dir, 'ocr-cache')
    mkdirSync(langPath, { recursive: true })
    for (const code of ['chi_sim', 'eng']) {
      const name = code + '.traineddata.gz'
      copyFileSync(
        join(require('@tesseract.js-data/' + code).langPath, '../4.0.0_best_int', name),
        join(langPath, name),
      )
    }
    const worker = await createWorker('chi_sim+eng', 1, { langPath, cacheMethod: 'none' })
    try {
      text = (await worker.recognize(buf)).data.text
    } finally {
      await worker.terminate()
    }
  }
} else if (mime === 'application/pdf') {
  const { PDFParse } = await import('pdf-parse')
  const doc = new PDFParse({ data: new Uint8Array(buf) })
  try {
    text = (await doc.getText({ first: 25 })).text
  } finally {
    await doc.destroy()
  }
} else text = new TextDecoder('utf8', { fatal: true }).decode(buf)
process.stdout.write('\n--GROWTH-TEXT--' + text.slice(0, 35000))
