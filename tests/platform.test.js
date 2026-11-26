import { describe, it, expect, afterEach } from 'vitest'
import { createRequire } from 'node:module'
import { setDocumentBase, resolveAssetUrl, resolveLocalPath } from '../src/app/assets.js'
import { renderMarkdown } from '../src/markdown/render.js'

const require = createRequire(import.meta.url)
const { decodeBuffer, encodeText } = require('../electron/encoding.cjs')

describe('file encoding', () => {
  const roundTrip = (buf) => {
    const d = decodeBuffer(buf)
    return { d, out: encodeText(d.text, d.encoding, d.bom).buf }
  }

  it('keeps UTF-8, UTF-8 with BOM and UTF-16 byte for byte', () => {
    const samples = [
      Buffer.from('# Città “bella”\r\n', 'utf8'),
      Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from('perché €\n', 'utf8')]),
      Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('# Titolo àè\r\n', 'utf16le')]),
    ]
    for (const buf of samples) expect(roundTrip(buf).out.equals(buf)).toBe(true)
  })

  it('keeps a Windows-1252 file byte for byte, including undefined bytes', () => {
    const buf = Buffer.from([0x43, 0x69, 0x74, 0x74, 0xe0, 0x20, 0x80, 0x20, 0x81, 0x8d, 0x8f, 0x90, 0x9d, 0x20, 0x93, 0x78, 0x94])
    const { d, out } = roundTrip(buf)
    expect(d.encoding).toBe('windows-1252')
    expect(out.equals(buf)).toBe(true)
  })

  it('reads a UTF-8 file with a stray byte as UTF-8', () => {
    const buf = Buffer.concat([Buffer.from('perché è così ', 'utf8'), Buffer.from([0x92]), Buffer.from(' fine', 'utf8')])
    const { d, out } = roundTrip(buf)
    expect(d.encoding).toBe('utf8')
    expect(d.invalid).toBe(1)
    expect(d.text).toBe('perché è così \uFFFD fine')
    // accents are not double-encoded on save
    expect(out.toString('utf8')).toBe('perché è così \uFFFD fine')
  })
})

describe('asset paths', () => {
  afterEach(() => setDocumentBase(null))

  it('never loads network paths', () => {
    setDocumentBase('D:\\docs\\note.md')
    for (const src of ['//server/share/x.png', '\\\\server\\share\\x.png', 'file://server/share/x.png']) {
      expect(resolveAssetUrl(src)).toBe('')
      expect(resolveLocalPath(src)).toBe(null)
    }
  })

  it('resolves local paths, also in folders with # in the name', () => {
    setDocumentBase('D:\\Progetti C#\\note.md')
    expect(resolveAssetUrl('img/a b.png')).toBe('file:///D:/Progetti%20C%23/img/a%20b.png')
    expect(resolveLocalPath('altro.md')).toBe('D:\\Progetti C#\\altro.md')
    expect(resolveLocalPath('altro.md#sezione')).toBe('D:\\Progetti C#\\altro.md')
    expect(resolveAssetUrl('C:\\Immagini\\x.png')).toBe('file:///C:/Immagini/x.png')
  })
})

describe('rendered images', () => {
  afterEach(() => setDocumentBase(null))

  it('keeps relative and absolute local images, drops network ones', () => {
    setDocumentBase('D:\\docs\\note.md')
    const html = renderMarkdown(
      '![rel](img/a.png) ![abs](C:/foto/b.png) ![url](file:///C:/foto/c.png) ![net](//server/s/x.png)\n\n<img src="\\\\server\\s\\y.png" alt="net2">\n',
    )
    const box = document.createElement('div')
    box.innerHTML = html
    const src = (alt) => box.querySelector(`img[alt="${alt}"]`).getAttribute('src')
    expect(src('rel')).toBe('file:///D:/docs/img/a.png')
    expect(src('abs')).toBe('file:///C:/foto/b.png')
    expect(src('url')).toBe('file:///C:/foto/c.png')
    expect(box.querySelector('img[alt="net"]').hasAttribute('src')).toBe(false)
    expect(box.querySelector('img[alt="net2"]').hasAttribute('src')).toBe(false)
    expect(box.querySelector('img[alt="rel"]').getAttribute('data-src')).toBe('img/a.png')
  })
})
