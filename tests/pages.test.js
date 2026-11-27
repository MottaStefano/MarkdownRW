// Page view: the sizes it gives to the sheet are those of the real PDF.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { pdfPageBox } from '../src/print/geometry.js'
import { tableFit } from '../src/print/fit.js'
import { getSchema } from '@tiptap/core'
import { createExtensions } from '../src/editor/extensions.js'
import { markdownToDoc } from '../src/markdown/parse.js'
import { sheetGeometry, pageCount, extraSpaces, SHEET_GAP } from '../src/editor/pages.js'
import { resolvePdfGeometry, DEFAULT_PDF_OPTIONS } from '../src/ui/dialogs.js'

const box = (options) => pdfPageBox(resolvePdfGeometry({ ...DEFAULT_PDF_OPTIONS, ...options }))

describe('text area of the PDF', () => {
  // Measured on PDFs made by the app: a bar as wide as the text gives the width
  // and the left margin, blocks of growing height tell how tall a page is.
  const measured = [
    ['A4, 20 mm', {}, 646, 974, 75, 75],
    ['A4, narrow margins', { margins: 'narrow' }, 699, 1023, 48, 48],
    ['A4, wide margins', { margins: 'wide' }, 569, 897, 113, 113],
    ['A4, no margins, no page numbers', { margins: 'none', pageNumbers: false }, 795, 1123, 0, 0],
    ['A4, no margins, page numbers', { margins: 'none', pageNumbers: true }, 795, 1071, 0, 0],
    ['A4 landscape', { landscape: true }, 974, 646, 75, 75],
    ['A5', { pageSize: 'A5' }, 411, 646, 75, 75],
    ['A3', { pageSize: 'A3' }, 974, 1439, 75, 75],
    ['Letter', { pageSize: 'Letter' }, 667, 907, 75, 75],
    ['Legal', { pageSize: 'Legal' }, 667, 1195, 75, 75],
    ['B5', { pageSize: 'B5' }, 517, 797, 75, 75],
    ['custom size and margins', { pageSize: 'custom', customWidth: 123, customHeight: 201, margins: 'custom', marginTop: 21.3, marginRight: 17.7, marginBottom: 23.1, marginLeft: 9.9 }, 362, 594, 37, 80],
    [
      'custom with the title at the top',
      { pageSize: 'custom', customWidth: 180.5, customHeight: 260.2, margins: 'custom', marginTop: 20.9, marginRight: 21.2, marginBottom: 15.05, marginLeft: 20.95, headerTitle: true },
      525, 850, 79, 79,
    ],
  ]
  for (const [name, options, width, height, left, top] of measured) {
    it(name, () => {
      const b = box(options)
      expect([b.contentWidth, b.contentHeight, b.left, b.top]).toEqual([width, height, left, top])
    })
  }

  it('is a little larger than the millimetres say, never smaller', () => {
    for (const [, options] of measured) {
      const g = resolvePdfGeometry({ ...DEFAULT_PDF_OPTIONS, ...options })
      const b = pdfPageBox(g)
      const mm = (v) => (v * 96) / 25.4
      const nominal = mm(g.width - g.margins.left - g.margins.right)
      expect(b.contentWidth).toBeGreaterThan(nominal)
      expect(b.contentWidth - nominal).toBeLessThan(4)
      expect(b.left + b.contentWidth + b.right).toBeCloseTo(b.width, 6)
      expect(b.top + b.contentHeight + b.bottom).toBeCloseTo(b.height, 6)
    }
  })

  it('does not fail on impossible margins', () => {
    const b = pdfPageBox({ width: 50, height: 50, margins: { top: 40, right: 40, bottom: 40, left: 40 } })
    expect(b.contentWidth).toBeGreaterThan(0)
    expect(b.contentHeight).toBeGreaterThan(0)
  })
})

describe('sheets of the page view', () => {
  it('uses the text area of the PDF and stacks the sheets with a gap', () => {
    const g = sheetGeometry({})
    expect([g.contentWidth, g.contentHeight, g.left, g.top]).toEqual([646, 974, 75, 75])
    expect(g.rowGap).toBeCloseTo(g.bottom + SHEET_GAP + g.top, 6)
    expect(g.pitch).toBeCloseTo(g.height + SHEET_GAP, 6)
    // from the first line of a page to the first of the next: one sheet and one gap
    expect(g.contentHeight + g.rowGap).toBeCloseTo(g.pitch, 6)
    expect(g.label).toBe('A4')
    expect(sheetGeometry({ landscape: true }).label).toBe('A4 orizzontale')
    expect(sheetGeometry({ pageSize: 'Letter' }).label).toBe('Letter')
    expect(sheetGeometry({ font: 'serif', fontSize: 12 })).toMatchObject({ serif: true, fontSize: 12 })
  })

  it('counts the pages from the height of the column', () => {
    const g = sheetGeometry({})
    expect(pageCount(0, g)).toBe(1)
    expect(pageCount(300, g)).toBe(1)
    expect(pageCount(g.contentHeight, g)).toBe(1)
    for (const n of [2, 3, 10, 250]) expect(pageCount(n * g.contentHeight + (n - 1) * g.rowGap, g)).toBe(n)
  })
})

describe('tables wider than the page', () => {
  it('are left alone when they fit', () => {
    expect(tableFit(600, 646)).toBe(null)
    expect(tableFit(646.5, 646)).toBe(null)
    expect(tableFit(0, 646)).toBe(null)
  })
  it('are scaled down, to half size at most', () => {
    expect(tableFit(800, 646)).toEqual({ zoom: 0.8, wrap: false })
    expect(tableFit(1292, 646)).toEqual({ zoom: 0.5, wrap: false })
    expect(tableFit(2000, 646)).toEqual({ zoom: 0.5, wrap: true })
  })
  it('never come out wider than the room they have', () => {
    for (let w = 650; w < 1290; w += 7.3) {
      const { zoom } = tableFit(w, 646)
      expect(w * zoom).toBeLessThanOrEqual(646)
    }
  })
})

describe('spaces that are one on paper', () => {
  const schema = getSchema(createExtensions())
  const spaces = (text) => {
    const { doc } = markdownToDoc(text, schema)
    return extraSpaces(doc).ranges.map(([from, to]) => doc.textBetween(from - 1, to + 1, '', '?'))
  }

  it('finds every space after the first of a run', () => {
    // (each range is shown with the character before and the one after it)
    expect(spaces('uno  due   tre')).toEqual(['  d', '   t'])
    expect(spaces('uno due tre')).toEqual([])
  })
  it('leaves the spaces inside code', () => {
    expect(spaces('prima `a   b` dopo')).toEqual([])
    expect(spaces('```\na    b\n```')).toEqual([])
  })
  it('joins the spaces at the two sides of a tag that is not shown', () => {
    const { doc } = markdownToDoc('uno <!-- nota --> due', schema)
    expect(extraSpaces(doc).ranges.length).toBe(1)
    expect(extraSpaces(markdownToDoc('uno <!-- nota -->due', schema).doc).ranges).toEqual([])
  })
  it('gives the same key until the spaces change', () => {
    const key = (text) => extraSpaces(markdownToDoc(text, schema).doc).key
    expect(key('a  b\n\nc')).toBe(key('a  b\n\ncambiato'))
    expect(key('a  b')).not.toBe(key('a   b'))
    expect(key('a b')).toBe('')
  })
})

describe('page view and print follow the same rules', () => {
  const print = readFileSync(join(process.cwd(), 'src/styles/print.css'), 'utf8')
  const pages = readFileSync(join(process.cwd(), 'src/styles/pages.css'), 'utf8')

  it('keeps headings with what follows and blocks in one piece', () => {
    expect(print).toMatch(/h6 \{ break-after: avoid-page; \}/)
    expect(pages).toMatch(/h6 \{ break-after: avoid; \}/)
    for (const selector of ['pre', 'blockquote', '.markdown-alert', 'img', 'tr']) {
      const rule = (css, prefix) => new RegExp(prefix.replace(/[.\\-]/g, '\\$&') + ' ' + selector.replace('.', '\\.') + '[,\\s][^{}]*\\{ break-inside: avoid; \\}|' + prefix.replace(/[.\\-]/g, '\\$&') + ' ' + selector.replace('.', '\\.') + ' \\{ break-inside: avoid; \\}').test(css)
      expect(rule(print, '.print-body .markdown-body'), 'print: ' + selector).toBe(true)
      expect(rule(pages, '.is-paged .md-editor'), 'page view: ' + selector).toBe(true)
    }
  })

  it('never lets the browser shrink the page: what is too wide is cut at the edge', () => {
    expect(print).toMatch(/\.print-body \.markdown-body \{ overflow-x: clip; \}/)
    expect(pages).toMatch(/\.is-paged \.md-editor \{ clip-path: inset\(/)
  })

  it('keeps a picture within one page', () => {
    expect(print).toMatch(/img \{[^}]*max-height: calc\(var\(--print-page-height/)
    expect(pages).toMatch(/img \{[^}]*max-height: calc\(var\(--sheet-content-h\)/)
  })
})
