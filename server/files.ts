import { existsSync } from 'node:fs'
import PDFDocument from 'pdfkit'
import { Document, Packer, Paragraph, TextRun } from 'docx'
import { ensure } from './store.ts'
import type { Row } from '../shared/model.ts'

export function font() {
  const options = [
    [process.env.PDF_FONT, process.env.PDF_FAMILY],
    ['C:/Windows/Fonts/msyh.ttc', 'MicrosoftYaHei'],
    ['C:/Windows/Fonts/simsun.ttc', 'SimSun'],
    ['/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 'NotoSansCJKsc-Regular'],
    ['/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc', 'WenQuanYiZenHei'],
  ]
  return options.find(([path]) => path && existsSync(path))
}
export async function render(r: Row, format: string): Promise<Buffer> {
  ensure(r.kind === 'report' && !r.deleted, '只能导出有效报告')
  if (format === 'md') return Buffer.from('# ' + r.title + '\n\n' + r.body.replace(/\n/g, '  \n') + '\n')
  if (format === 'docx') {
    const children = [r.title, ...r.body.split(/\r?\n/)].map(
      (text, i) =>
        new Paragraph({
          spacing: { after: 100, line: 375 },
          children: [
            new TextRun({
              text,
              font: { ascii: 'Calibri', eastAsia: '微软雅黑', hAnsi: 'Calibri' },
              color: '000000',
              size: i ? 23 : 34,
              bold: !i,
            }),
          ],
        }),
    )
    return Packer.toBuffer(new Document({ sections: [{ children }] }))
  }
  ensure(format === 'pdf', '不支持此格式')
  const selected = font()
  ensure(selected?.[0], '找不到中文字体，请在 .env 中设置 PDF_FONT 和 PDF_FAMILY')
  const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: r.title } })
  const chunks: Buffer[] = []
  const result = new Promise<Buffer>((resolve, reject) => {
    doc.on('data', (b) => chunks.push(b))
    doc.once('end', () => resolve(Buffer.concat(chunks)))
    doc.once('error', reject)
  })
  if (selected[1]) doc.font(selected[0], selected[1])
  else doc.font(selected[0])
  doc.fontSize(18).text(r.title).moveDown(0.6)
  doc.fontSize(11).text(r.body, { lineGap: 6 })
  doc.end()
  return result
}
