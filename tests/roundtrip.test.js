import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { getSchema } from '@tiptap/core'
import { EditorState } from '@tiptap/pm/state'
import { createExtensions } from '../src/editor/extensions.js'
import { markdownToDoc } from '../src/markdown/parse.js'
import { docToMarkdown, serializeBlock } from '../src/markdown/serialize.js'
import { createEditorMarkdownIt } from '../src/markdown/md-editor.js'
import { collectFootnoteLabels } from '../src/markdown/plugins/footnote-editor.js'
import { normalizeText, denormalizeText } from '../src/markdown/text-io.js'

const schema = getSchema(createExtensions())
const fixturesDir = path.join(__dirname, 'fixtures')
const fixtures = fs.readdirSync(fixturesDir).filter((f) => f.endsWith('.md'))

// Renderer used only to compare the *meaning* of two markdown texts.
const md = createEditorMarkdownIt()
md.renderer.rules.math_inline = (t, i) => `<m>${t[i].content}</m>`
md.renderer.rules.math_block = (t, i) => `<M>${t[i].content}</M>`
md.renderer.rules.footnote_ref = (t, i) => `<fn>${t[i].meta.label}</fn>`
md.renderer.rules.footnote_def = (t, i) => `<fd>${t[i].content}</fd>`
md.renderer.rules.emoji = (t, i) => `<e>${t[i].markup}</e>`
function render(text) {
  return md
    .render(text, { footnoteLabels: collectFootnoteLabels(text) })
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .trim()
}

function load(name) {
  return normalizeText(fs.readFileSync(path.join(fixturesDir, name), 'utf8')).text
}

describe.each(fixtures)('%s', (name) => {
  const text = load(name)
  const { doc, meta } = markdownToDoc(text, schema)

  it('serializes an untouched document byte-for-byte', () => {
    expect(docToMarkdown(doc, meta)).toBe(text)
  })

  it('fresh serialization renders the same HTML', () => {
    const fresh = docToMarkdown(doc, null)
    expect(render(fresh)).toBe(render(text))
  })

  it('fresh serialization is stable', () => {
    const fresh = docToMarkdown(doc, null)
    const again = markdownToDoc(fresh, schema)
    expect(docToMarkdown(again.doc, null)).toBe(fresh)
  })

  it('has no unexpected raw blocks', () => {
    const raws = []
    doc.descendants((n) => {
      if (n.type.name === 'mdRaw' && n.attrs.kind === 'unknown') raws.push(n.attrs.source.slice(0, 40))
    })
    // only the mixed task list of features.md is expected to stay raw
    expect(raws.length).toBeLessThanOrEqual(1)
  })
})

describe('editing', () => {
  const text = load('features.md')
  const { doc, meta } = markdownToDoc(text, schema)

  it('re-serializes only the edited block', () => {
    let target = -1
    doc.forEach((node, offset, index) => {
      if (target < 0 && node.type.name === 'paragraph' && node.textContent.startsWith('Paragrafo con')) target = offset
    })
    expect(target).toBeGreaterThan(0)
    const state = EditorState.create({ doc })
    const node = doc.nodeAt(target)
    const tr = state.tr.insertText(' AGGIUNTO', target + node.nodeSize - 1)
    const newDoc = tr.doc
    const out = docToMarkdown(newDoc, meta)
    const newNode = newDoc.nodeAt(target)
    const oldSource = meta.segments.find((s) => s.source.startsWith('Paragrafo con')).source
    const expected = text.replace(oldSource, serializeBlock(newNode))
    expect(out).toBe(expected)
    expect(out).toContain('con backslash. AGGIUNTO')
    // soft line breaks of the edited paragraph are kept
    expect(serializeBlock(newNode).split('\n').length).toBe(oldSource.split('\n').length)
  })

  it('keeps sup/sub/ins/mark as HTML', () => {
    const p = meta.segments.find((s) => s.source.startsWith('Paragrafo con')).source
    const node = markdownToDoc(p, schema).doc.firstChild
    const out = serializeBlock(node)
    expect(out).toContain('H<sub>2</sub>O')
    expect(out).toContain('mc<sup>2</sup>')
    expect(out).toContain('<ins>sottolineato</ins>')
    expect(out).toContain('<mark>evidenziato</mark>')
  })
})

describe('html wrappers', () => {
  it('keeps <details> and centered <div> regions together', () => {
    const text = [
      '<div align="center">',
      '',
      '# Titolo',
      '',
      'Testo **centrato**.',
      '',
      '</div>',
      '',
      'Paragrafo normale.',
      '',
      '<details>',
      '<summary>Apri</summary>',
      '',
      'Contenuto nascosto.',
      '',
      '</details>',
      '',
    ].join('\n')
    const { doc, meta } = markdownToDoc(text, schema)
    const types = []
    doc.forEach((n) => types.push(n.type.name + (n.type.name === 'mdRaw' ? ':' + n.attrs.kind : '')))
    expect(types).toEqual(['mdRaw:html', 'paragraph', 'mdRaw:html'])
    expect(doc.firstChild.attrs.source).toBe(text.split('\n').slice(0, 7).join('\n'))
    expect(docToMarkdown(doc, meta)).toBe(text)
  })

  it('does not swallow a whole document wrapped in a div', () => {
    const body = Array.from({ length: 60 }, (_, i) => `Paragrafo ${i}.`).join('\n\n')
    const text = `<div>\n\n${body}\n\n</div>\n`
    const { doc } = markdownToDoc(text, schema)
    expect(doc.childCount).toBeGreaterThan(50)
  })
})

describe('text io', () => {
  it('round-trips CRLF and BOM', () => {
    const raw = '﻿# Titolo\r\n\r\nTesto\r\n'
    const n = normalizeText(raw)
    expect(n).toEqual({ text: '# Titolo\n\nTesto\n', eol: '\r\n', bom: true })
    expect(denormalizeText(n.text, n)).toBe(raw)
  })
})

describe('new content', () => {
  it('serializes a document built in the editor', () => {
    const json = {
      type: 'doc',
      content: [
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Nuovo' }] },
        {
          type: 'paragraph',
          content: [
            { type: 'text', text: 'Acqua: H' },
            { type: 'text', text: '2', marks: [{ type: 'subscript' }] },
            { type: 'text', text: 'O, ' },
            { type: 'text', text: 'grassetto', marks: [{ type: 'bold' }] },
            { type: 'text', text: ' e * asterisco [x] <tag> & $a$ $b$' },
          ],
        },
        {
          type: 'bulletList',
          content: [
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: '- trattino' }] }] },
            { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'due' }] }] },
          ],
        },
        {
          type: 'table',
          content: [
            {
              type: 'tableRow',
              content: [
                { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'A|B' }] }] },
                { type: 'tableHeader', attrs: { align: 'center' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'C' }] }] },
              ],
            },
            {
              type: 'tableRow',
              content: [
                {
                  type: 'tableCell',
                  content: [
                    {
                      type: 'paragraph',
                      content: [{ type: 'text', text: 'x' }, { type: 'hardBreak', attrs: { html: '<br>' } }, { type: 'text', text: 'y' }],
                    },
                  ],
                },
                { type: 'tableCell', attrs: { align: 'center' }, content: [{ type: 'paragraph' }] },
              ],
            },
          ],
        },
      ],
    }
    const doc = schema.nodeFromJSON(json)
    const out = docToMarkdown(doc, null)
    expect(out).toBe(
      [
        '## Nuovo',
        '',
        'Acqua: H<sub>2</sub>O, **grassetto** e \\* asterisco \\[x\\] \\<tag> & \\$a\\$ \\$b\\$',
        '',
        '- \\- trattino',
        '- due',
        '',
        '| A\\|B   | C   |',
        '| ------ | :-: |',
        '| x<br>y |     |',
        '',
      ].join('\n'),
    )
    const back = markdownToDoc(out, schema).doc
    expect(back.toJSON()).toEqual(doc.toJSON())
  })
})
