// Stress test: every example of the CommonMark specification must
//  1. come back byte-for-byte when untouched,
//  2. keep the same meaning (same HTML) when fully re-serialized,
//  3. be stable when re-serialized twice.
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { getSchema } from '@tiptap/core'
import { createExtensions } from '../src/editor/extensions.js'
import { markdownToDoc } from '../src/markdown/parse.js'
import { docToMarkdown } from '../src/markdown/serialize.js'
import { createEditorMarkdownIt } from '../src/markdown/md-editor.js'
import { collectFootnoteLabels } from '../src/markdown/plugins/footnote-editor.js'

const schema = getSchema(createExtensions())
const examples = JSON.parse(fs.readFileSync(path.join(__dirname, 'spec', 'commonmark-0.31.2.json'), 'utf8'))

const md = createEditorMarkdownIt()
md.renderer.rules.math_inline = (t, i) => `<m>${t[i].content}</m>`
md.renderer.rules.math_block = (t, i) => `<M>${t[i].content}</M>`
md.renderer.rules.footnote_ref = (t, i) => `<fn>${t[i].meta.label}</fn>`
md.renderer.rules.footnote_def = (t, i) => `<fd>${t[i].content}</fd>`
md.renderer.rules.emoji = (t, i) => `<e>${t[i].markup}</e>`
const render = (text) =>
  md
    .render(text, { footnoteLabels: collectFootnoteLabels(text) })
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .replace(/<(p|h\d)> /g, '<$1>')
    .trim()

// Known, intentional differences after a full re-serialization (same visual result):
//  168 / 413: equivalent nesting order of emphasis / <del>
//  484 / 487: links with empty text are dropped
const KNOWN = new Set([168, 413, 484, 487])

describe('CommonMark spec examples', () => {
  const identity = []
  const meaning = []
  const stable = []
  for (const ex of examples) {
    const text = ex.markdown
    let doc, meta
    try {
      ;({ doc, meta } = markdownToDoc(text, schema))
    } catch (err) {
      identity.push({ n: ex.example, err: String(err) })
      continue
    }
    if (docToMarkdown(doc, meta) !== text) identity.push({ n: ex.example })
    const fresh = docToMarkdown(doc, null)
    if (render(fresh) !== render(text)) {
      if (!KNOWN.has(ex.example)) meaning.push({ n: ex.example, section: ex.section, text, fresh })
    }
    else {
      const again = docToMarkdown(markdownToDoc(fresh, schema).doc, null)
      if (again !== fresh) stable.push({ n: ex.example, fresh, again })
    }
  }
  if (process.env.MDRW_SPEC_REPORT) {
    fs.writeFileSync(process.env.MDRW_SPEC_REPORT, JSON.stringify({ identity, meaning, stable }, null, 1))
  }

  it('keeps untouched documents byte-identical', () => {
    expect(identity).toEqual([])
  })
  it('re-serialized documents keep their meaning', () => {
    expect(meaning.map((m) => m.n)).toEqual([])
  })
  it('re-serialization is stable', () => {
    expect(stable.map((m) => m.n)).toEqual([])
  })
})
