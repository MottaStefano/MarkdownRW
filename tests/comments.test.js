// Comments (<!-- … -->) written from the margin, and pandoc citations kept as
// they are written when a paragraph is saved again.
import { describe, it, expect } from 'vitest'
import { getSchema } from '@tiptap/core'
import { EditorState, TextSelection, NodeSelection } from '@tiptap/pm/state'
import { createExtensions } from '../src/editor/extensions.js'
import { markdownToDoc } from '../src/markdown/parse.js'
import { docToMarkdown } from '../src/markdown/serialize.js'
import { fingerprint } from '../src/markdown/fingerprint.js'
import { commentText, writeComment, collectComments, placeComment, insertComment } from '../src/editor/comments.js'

const schema = getSchema(createExtensions())
const parse = (text) => markdownToDoc(text, schema).doc
const write = (doc) => docToMarkdown(doc, null)

/** A state with the cursor right after `before` (the first time it appears in the text). */
function stateAt(markdown, before, { at = 'end' } = {}) {
  const doc = parse(markdown)
  let pos = null
  doc.descendants((node, p) => {
    if (pos == null && node.isText && node.text.includes(before)) pos = p + node.text.indexOf(before) + (at === 'end' ? before.length : 0)
  })
  if (pos == null) throw new Error('not found: ' + before)
  return EditorState.create({ doc, selection: TextSelection.create(doc, pos) })
}

/** Adds a comment where the command would, saves, reopens: the text must read the same. */
function added(state, text) {
  const tr = insertComment(state, placeComment(state), text)
  expect(tr).not.toBe(null)
  const out = write(tr.doc)
  const back = parse(out)
  expect(fingerprint(back), out).toBe(fingerprint(tr.doc))
  return out
}

describe('comment text', () => {
  it('reads and writes HTML comments', () => {
    expect(commentText('<!--L29-36-->')).toBe('L29-36')
    expect(commentText('<!--\nSECTION 1\ntarget: 800\n-->')).toBe('SECTION 1\ntarget: 800')
    expect(commentText('<b>x</b>')).toBe(null)
    expect(writeComment('nota')).toBe('<!-- nota -->')
    expect(writeComment('L29-40', { inline: true, original: '<!--L29-36-->' })).toBe('<!--L29-40-->')
    expect(writeComment('a\nb')).toBe('<!--\na\nb\n-->')
    expect(writeComment('a\nb', { inline: true })).toBe('<!-- a b -->')
    // a comment ends at the first "-->"
    expect(writeComment('x --> y')).toBe('<!-- x -- > y -->')
    expect(writeComment('   ')).toBe('')
  })

  it('finds the comments of a document, not the separators of two lists', () => {
    const doc = parse('<!--\nhead\n-->\n\n# T\n\ntext [@a]<!--L1-2--> more\n\n- a\n\n<!-- -->\n\n- b\n')
    expect(collectComments(doc).map((c) => [c.inline, c.text])).toEqual([
      [false, 'head'],
      [true, 'L1-2'],
    ])
  })
})

describe('where a new comment goes', () => {
  it('after the cursor, inside the paragraph', () => {
    const out = added(stateAt('One two three.\n', 'One two'), 'nota')
    expect(out).toBe('One two<!-- nota --> three.\n')
    // a cursor inside a word: after the word
    expect(added(stateAt('a genuine discontinuity, and\n', 'genuine disc'), 'nota')).toBe('a genuine discontinuity<!-- nota -->, and\n')
  })

  it('never at the start of a line: a block before a paragraph, after the first word elsewhere', () => {
    expect(added(stateAt('First line.\n', 'First', { at: 'start' }), 'nota')).toBe('<!-- nota -->\n\nFirst line.\n')
    expect(added(stateAt('- first\n- second item\n', 'second', { at: 'start' }), 'nota')).toBe('- first\n- second<!-- nota --> item\n')
    expect(added(stateAt('> quoted text\n', 'quoted', { at: 'start' }), 'nota')).toBe('> quoted<!-- nota --> text\n')
    expect(added(stateAt('a  \nnext line\n', 'next', { at: 'start' }), 'nota')).toContain('next<!-- nota --> line')
  })

  it('at the start of a heading or of a table cell (not the start of a line of the file)', () => {
    expect(added(stateAt('# Title\n', 'Title', { at: 'start' }), 'nota')).toBe('# <!-- nota -->Title\n')
    expect(added(stateAt('| a | b |\n| - | - |\n| c | d |\n', 'c', { at: 'start' }), 'nota')).toContain('| <!-- nota -->c')
  })

  it('after a block of code, and after a selected block', () => {
    const code = added(stateAt('```\ncode\n```\n', 'code'), 'nota')
    expect(code).toBe('```\ncode\n```\n\n<!-- nota -->\n')
    const doc = parse('---\n\ntext\n')
    const state = EditorState.create({ doc, selection: NodeSelection.create(doc, 0) })
    expect(added(state, 'nota')).toBe('---\n\n<!-- nota -->\n\ntext\n')
  })

  it('keeps several lines in a comment of its own', () => {
    expect(added(stateAt('Para.\n', 'Para', { at: 'start' }), 'riga 1\nriga 2')).toBe('<!--\nriga 1\nriga 2\n-->\n\nPara.\n')
  })
})

describe('saving a paragraph that was changed', () => {
  it('keeps the separators it had: no blank line added after a comment above it', () => {
    const text = '<!-- note\n-->\nFirst para [@a] here.\n\n\nSecond.\n'
    const { doc, meta } = markdownToDoc(text, schema)
    let pos = null
    doc.descendants((n, p) => {
      if (pos == null && n.isText && n.text.includes('here')) pos = p + n.text.indexOf('here')
    })
    const state = EditorState.create({ doc })
    const tr = state.tr.insertText('really ', pos)
    expect(docToMarkdown(tr.doc, meta)).toBe('<!-- note\n-->\nFirst para [@a] really here.\n\n\nSecond.\n')
    // a separator that would no longer read back the same is not kept
    const tr2 = state.tr.replaceWith(pos - 11, pos + 9, schema.text('# not a heading'))
    const out = docToMarkdown(tr2.doc, meta)
    expect(fingerprint(parse(out))).toBe(fingerprint(tr2.doc))
  })
})

describe('pandoc citations', () => {
  const rewritten = (text) => {
    const doc = parse(text)
    const out = write(doc)
    expect(fingerprint(parse(out)), out).toBe(fingerprint(doc))
    return out
  }

  it('are written as they are when a paragraph is saved again', () => {
    const text = 'time [@Abramson_2024_Nature]<!--L29-36-->, a capability [see @a; @b, p. 3] and [-@c].\n'
    expect(rewritten(text)).toBe(text)
    expect(rewritten('- item [@Motta_2017_JCIM] one\n')).toBe('- item [@Motta_2017_JCIM] one\n')
    // over two lines of the file, and in a paragraph with code and links
    const two = 'matter [@Unke_2021_ChemRev;\n@Behler_2016_JCP] and `[@x]` and [@y](http://x.y) [@z].\n'
    expect(rewritten(two)).toBe(two)
  })

  it('stay escaped where they would make a link', () => {
    const doc = schema.nodeFromJSON({
      type: 'doc',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: '[@a]' }, { type: 'text', text: 'b', marks: [{ type: 'link', attrs: { href: 'http://x.y' } }] }] }],
    })
    const out = write(doc)
    expect(out).toBe('\\[@a\\][b](http://x.y)\n')
    expect(fingerprint(parse(out))).toBe(fingerprint(doc))
    expect(rewritten('\\[@a\\](not a link)\n')).toBe('\\[@a\\](not a link)\n')
    expect(rewritten('\\[@a\\]: not a definition\n')).toBe('\\[@a\\]: not a definition\n')
    // not a citation: escaped as before
    expect(rewritten('\\[a\\] b\n')).toBe('\\[a\\] b\n')
  })
})
