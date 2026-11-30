// "What you see is what you save": random editing sessions in the real visual
// editor (headless), on real documents. After every operation the document is
// saved as markdown and read back: it must be the same document.
//
//   MDRW_FUZZ_SEEDS   number of sessions per document (default 4)
//   MDRW_FUZZ_OPS     operations per session (default 120)
//   MDRW_FUZZ_SEED    first seed (default 1) – to replay one session
//   MDRW_FUZZ_DOCS    how many corpus files to use besides the fixtures (default 12)
//   MDRW_FUZZ_ONLY    run only the document whose path contains this text
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { TextSelection, NodeSelection } from '@tiptap/pm/state'
import { Fragment } from '@tiptap/pm/model'
import { WysiwygEditor } from '../../src/editor/wysiwyg.js'
import { markdownToDoc } from '../../src/markdown/parse.js'
import { serializeBlockChecked } from '../../src/markdown/serialize.js'
import { corpusFiles, readText, canon, firstDiff, rng } from './helpers.js'

// jsdom has no layout
window.requestAnimationFrame = () => 0
Range.prototype.getClientRects = () => []
Range.prototype.getBoundingClientRect = () => ({ top: 0, left: 0, right: 0, bottom: 0, width: 0, height: 0 })
Element.prototype.scrollIntoView = () => {}
document.elementFromPoint = () => null

const SEEDS = Number(process.env.MDRW_FUZZ_SEEDS || 4)
const OPS = Number(process.env.MDRW_FUZZ_OPS || 120)
const SEED0 = Number(process.env.MDRW_FUZZ_SEED || 1)
const NDOCS = Number(process.env.MDRW_FUZZ_DOCS || 12)
const ONLY = process.env.MDRW_FUZZ_ONLY || ''
const PROGRESS = process.env.MDRW_FUZZ_PROGRESS || ''

const chr = (c) => String.fromCodePoint(c)
const WORDS = ['alfa', 'beta', 'città', 'perché', 'H2O', 'x', 'il', 'e', 'Markdown', '42', 'snake_case', 'a_b', 'ΔG', chr(0x6f22) + chr(0x5b57), chr(0x1f600)]
const NASTY = [
  '*', '**', '***', '_', '__', '__init__', '_x_', '*y*', '**z**', '`', '``', '`c`', '~', '~~', '~~s~~', '#', '# ', '## T', '-', '- ', '+ ', '* ',
  '1. ', '2024.', '7) ', '> ', '>', '[', ']', '[x]', '[ ] ', '[a](b)', '![i](p.png)', '[^1]', '[r]: /u', '<', '>', '<b>', '</b>', '<br>', '<div>',
  '<!--', '-->', '&', '&amp;', '&nbsp;', '&#10;', '$', '$$', '$x$', '$a$ $b$', '|', '||', '| a | b |', '\\', '\\\\', '\\*', 'https://example.com',
  'http://a.b/c_d_e', 'www.example.org', 'a@b.co', 'mailto:x@y.z', ':smile:', ':', '---', '***', '___', '===', '=', '+', '+++', '  ', '\t',
  chr(0xa0), chr(0x2003), '"', "'", '(', ')', '((', '))', '{', '}', '^', '%', '!', '!!', '?', '.', ',', ';', '...', '<https://x.y>', '<span>',
  '</span>', '<sup>', '</sup>', 'a*b', 'a_b_c', '_ _', '* *', ' * ', ' _ ', '`` ` ``', '```', '~~~', '    ', '1.', '1)', '-x', '+x', '#x',
]
const SNIPPETS = [
  '# Titolo\n\nTesto **forte** e _corsivo_.',
  '- uno\n- due\n  - annidato\n- tre',
  '1. primo\n2. secondo',
  '- [ ] da fare\n- [x] fatto',
  '> citazione\n> su due righe',
  '> [!NOTE]\n> Una nota',
  '| a | b |\n|---|:-:|\n| 1 | 2 |',
  '```js\nconst a = 1\n```',
  '$$\nE = mc^2\n$$',
  'Formula $a^2 + b^2$ e H<sub>2</sub>O, x<sup>2</sup>, <mark>evidenziato</mark>, <ins>sottolineato</ins>.',
  '<div align="center">\n\nCentrato\n\n</div>',
  '---',
  'Riga uno\nriga due\\\nriga tre',
  '[link](https://example.com "titolo") e ![img](images/a.png)',
  'Nota[^n1].\n\n[^n1]: Testo della nota.',
  '<!-- commento -->',
  '***grassetto corsivo*** e ~~barrato~~ e `codice`',
]
const MARKS = ['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'highlight', 'code']
const ALERTS = ['note', 'tip', 'important', 'warning', 'caution', null]

function randomText(r) {
  const n = 1 + r.int(4)
  let s = ''
  for (let i = 0; i < n; i++) {
    const x = r()
    s += x < 0.45 ? r.pick(WORDS) : x < 0.85 ? r.pick(NASTY) : ' '
    if (r() < 0.5) s += ' '
  }
  return s
}

function textPositions(doc) {
  const out = []
  doc.descendants((node, pos) => {
    if (node.isTextblock) out.push({ from: pos + 1, to: pos + 1 + node.content.size, node })
    return true
  })
  return out
}

function pressKey(view, key, mods = {}) {
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, shiftKey: !!mods.shift, ctrlKey: !!mods.ctrl, altKey: !!mods.alt })
  return !!view.someProp('handleKeyDown', (f) => f(view, event))
}

function typeChars(view, text) {
  for (const ch of text) {
    const { from, to } = view.state.selection
    const deflt = () => view.state.tr.insertText(ch, from, to)
    const handled = view.someProp('handleTextInput', (f) => f(view, from, to, ch, deflt))
    if (!handled) view.dispatch(deflt())
  }
}

// One random operation. Returns a short description (for the report).
function randomOp(w, r) {
  const e = w.editor
  const view = e.view
  const doc = e.state.doc
  const blocks = textPositions(doc)
  const x = r()
  const pickBlock = () => r.pick(blocks)

  // ---- selection (often needed before a command)
  // never between the two halves of an emoji (a real cursor cannot be there)
  const whole = (pos) => {
    if (pos <= 0 || pos >= doc.content.size) return pos
    const pair = doc.textBetween(pos - 1, pos + 1, ' ', ' ')
    return pair.length === 2 && pair.codePointAt(0) > 0xffff ? pos + 1 : pos
  }
  const selectCursor = () => {
    if (!blocks.length) return 'cursor(none)'
    const b = pickBlock()
    const pos = whole(b.from + r.int(b.to - b.from + 1))
    view.dispatch(e.state.tr.setSelection(TextSelection.create(e.state.doc, pos)))
    return 'cursor@' + pos
  }
  const selectRange = () => {
    if (!blocks.length) return 'range(none)'
    const b = pickBlock()
    let a = b.from + r.int(b.to - b.from + 1)
    let c = b.from + r.int(b.to - b.from + 1)
    if (r() < 0.12) {
      const b2 = pickBlock()
      c = b2.from + r.int(b2.to - b2.from + 1)
    }
    if (a > c) [a, c] = [c, a]
    a = whole(a)
    c = Math.max(a, whole(c))
    view.dispatch(e.state.tr.setSelection(TextSelection.create(e.state.doc, a, c)))
    return 'range@' + a + '-' + c
  }
  const selectNode = () => {
    const nodes = []
    doc.descendants((node, pos) => {
      if (NodeSelection.isSelectable(node) && (node.isAtom || node.type.name === 'image')) nodes.push(pos)
      return true
    })
    if (!nodes.length) return selectCursor()
    const pos = r.pick(nodes)
    view.dispatch(e.state.tr.setSelection(NodeSelection.create(e.state.doc, pos)))
    return 'node@' + pos
  }

  if (x < 0.22) return selectCursor() + ' type ' + JSON.stringify((typeChars(view, (r.text = randomText(r))), r.text))
  if (x < 0.3) return selectRange() + ' type ' + JSON.stringify((typeChars(view, (r.text = randomText(r))), r.text))
  if (x < 0.42) {
    const mark = r.pick(MARKS)
    return selectRange() + ' ' + mark + ' ' + w.run(mark)
  }
  if (x < 0.47) {
    const sel = selectCursor()
    const key = r.pick(['Enter', 'Enter', 'Backspace', 'Delete', 'Tab', 'Shift-Tab', 'Shift-Enter', 'Mod-Enter'])
    let handled = e.commands.keyboardShortcut(key)
    if (!handled && key === 'Backspace') {
      const { $from, empty } = e.state.selection
      if (empty && $from.parentOffset > 0) {
        view.dispatch(e.state.tr.delete($from.pos - 1, $from.pos))
        handled = 'char'
      }
    }
    return sel + ' key ' + key + ' ' + handled
  }
  if (x < 0.52) {
    const sel = selectRange()
    return sel + ' delete ' + e.commands.deleteSelection()
  }
  if (x < 0.57) {
    const level = r.int(7)
    return selectCursor() + ' heading ' + level + ' ' + w.run('heading', level)
  }
  if (x < 0.64) {
    const cmd = r.pick(['bulletList', 'orderedList', 'taskList', 'indent', 'outdent', 'blockquote'])
    return (r() < 0.3 ? selectRange() : selectCursor()) + ' ' + cmd + ' ' + w.run(cmd)
  }
  if (x < 0.67) {
    const a = r.pick(ALERTS)
    return selectCursor() + ' alert ' + a + ' ' + w.run('alert', a)
  }
  if (x < 0.7) {
    const lang = r.pick([null, 'js', 'python', 'mermaid', ''])
    return selectCursor() + ' codeBlock ' + lang + ' ' + w.run('codeBlock', lang)
  }
  if (x < 0.73) return selectCursor() + ' ' + (r.cmd = r.pick(['hr', 'pageBreak'])) + ' ' + w.run(r.cmd)
  if (x < 0.76) {
    const arg = { rows: 1 + r.int(3), cols: 1 + r.int(3) }
    return selectCursor() + ' table ' + JSON.stringify(arg) + ' ' + w.run('table', arg)
  }
  if (x < 0.8) {
    const cmd = r.pick(['tableAddRowBefore', 'tableAddRowAfter', 'tableAddColBefore', 'tableAddColAfter', 'tableDeleteRow', 'tableDeleteCol', 'tableDelete', 'tableAlign'])
    const cells = blocks.filter((b) => {
      const $p = doc.resolve(b.from)
      return $p.depth > 1 && /^table(Cell|Header)$/.test($p.node($p.depth - 1).type.name)
    })
    if (!cells.length) return 'table-op(no table)'
    const b = r.pick(cells)
    view.dispatch(e.state.tr.setSelection(TextSelection.create(e.state.doc, b.from)))
    const arg = cmd === 'tableAlign' ? r.pick(['left', 'center', 'right', null]) : undefined
    return 'cell@' + b.from + ' ' + cmd + ' ' + arg + ' ' + w.run(cmd, arg)
  }
  if (x < 0.84) {
    const arg = {
      href: r.pick(['https://example.com', 'https://example.com/a_b_c', 'docs/guida utente.md', 'D:/a (1).md', '#sezione', 'mailto:a@b.co', 'http://x.y/?q=1&r=2', 'file with <angle>.md']),
      text: r() < 0.5 ? randomText(r) : '',
      title: r() < 0.25 ? r.pick(['titolo', 'con "virgolette"', "l'apostrofo", 'back\\slash']) : '',
    }
    return (r() < 0.5 ? selectRange() : selectCursor()) + ' link ' + JSON.stringify(arg) + ' ' + w.run('link', arg)
  }
  if (x < 0.855) return selectCursor() + ' unlink ' + w.run('unlink')
  if (x < 0.875) {
    const arg = {
      src: r.pick(['images/a.png', 'images/con spazi.png', 'C:\\foto\\b (2).jpg', 'https://example.com/i.png', 'a)b.png']),
      alt: r() < 0.6 ? randomText(r) : '',
      title: r() < 0.2 ? 'tit "olo"' : '',
    }
    return selectCursor() + ' image ' + JSON.stringify(arg) + ' ' + w.run('image', arg)
  }
  if (x < 0.895) {
    const arg = { latex: r.pick(['a^2+b^2', '\\frac{1}{2}', 'x_i', '5 $ 6', 'a|b', '`t`', 'E=mc^2\nx', '']), display: r() < 0.4 }
    return selectCursor() + ' math ' + JSON.stringify(arg) + ' ' + w.run('math', arg)
  }
  if (x < 0.915) {
    const snippet = r.pick(SNIPPETS)
    const sel = r() < 0.3 ? selectRange() : selectCursor()
    w.insertMarkdown(snippet)
    return sel + ' paste ' + JSON.stringify(snippet.slice(0, 30))
  }
  if (x < 0.93) return selectRange() + ' clearFormatting ' + w.run('clearFormatting')
  if (x < 0.945) {
    const sel = selectNode()
    const s = e.state.selection
    if (s instanceof NodeSelection && s.node.type.name === 'mdRaw') {
      const source = r.pick([
        '<!-- nota -->',
        '<div>\n\nx\n\n</div>',
        '[ref]: https://example.com',
        '---\ntitle: T\n---',
        '<details>\n<summary>S</summary>\n\nT\n\n</details>',
        'Testo **normale**',
        '- a\n- [ ] b',
      ])
      // inside a list or a quote, a link definition or a list with task and
      // normal items make the whole list a protected block when the file is reopened
      const nestedOnly = source.startsWith('[ref]') || source.startsWith('- a')
      if (nestedOnly && e.state.doc.resolve(s.from).depth > 0) return sel + ' raw-edit(skipped)'
      w.applyRawEdit(s.from, s.node, source)
      return sel + ' raw-edit ' + JSON.stringify(source.slice(0, 20))
    }
    return sel + ' delete-node ' + e.commands.deleteSelection()
  }
  if (x < 0.96) {
    const items = []
    doc.descendants((node, pos) => {
      if (node.type.name === 'taskItem') items.push(pos)
      return true
    })
    if (!items.length) return 'task(none)'
    const pos = r.pick(items)
    const node = doc.nodeAt(pos)
    view.dispatch(e.state.tr.setNodeMarkup(pos, undefined, { ...node.attrs, checked: !node.attrs.checked }))
    return 'task-toggle@' + pos
  }
  if (x < 0.98) return r.pick(['undo', 'undo', 'redo']) + ' ' + w.run(r() < 0.7 ? 'undo' : 'redo')
  // save, close and reopen: the session goes on from the saved text
  const text = w.getMarkdown()
  w.setMarkdown(text)
  return 'reopen'
}

// An HTML region with blank lines (<details> … </details>) is one protected
// block at the top level of a file and separate blocks inside a list. Blocks
// moved out of a list are joined again only when the file is reopened: for the
// comparison both forms are taken apart.
function splitRegions(doc, schema) {
  const out = []
  let changed = false
  doc.forEach((n) => {
    if (n.type.name === 'mdRaw' && n.attrs.kind === 'html' && /\n[ \t]*\n/.test(n.attrs.source)) {
      markdownToDoc(n.attrs.source, schema, { fragment: true, nested: true }).doc.forEach((part) => out.push(part))
      changed = true
    } else out.push(n)
  })
  return changed ? doc.copy(Fragment.fromArray(out)) : doc
}

function checkDocument(w) {
  const e = w.editor
  e.state.doc.check()
  const md = w.getMarkdown()
  const parsed = markdownToDoc(md, e.schema)
  const doc = splitRegions(e.state.doc, e.schema)
  const back = splitRegions(parsed.doc, e.schema)
  const opts = { dropListSeparators: true, ignoreSelfLinks: true, footnotesAsText: true }
  const c1 = canon(doc, opts)
  const c2 = canon(back, opts)
  if (c1 === c2) return null
  // the first top-level block that differs
  const a = []
  const b = []
  doc.forEach((n) => canon(n, opts) !== 'paragraph⟨⟩' && !(n.type.name === 'mdRaw' && n.attrs.source.trim() === '<!-- -->') && a.push(n))
  back.forEach((n) => canon(n, opts) !== 'paragraph⟨⟩' && !(n.type.name === 'mdRaw' && n.attrs.source.trim() === '<!-- -->') && b.push(n))
  let k = 0
  while (k < a.length && k < b.length && canon(a[k], opts) === canon(b[k], opts)) k++
  const node = a[k]
  return {
    block: k,
    type: node ? node.type.name : '(missing)',
    json: node ? JSON.stringify(node.toJSON()).slice(0, Number(process.env.MDRW_FUZZ_DUMP || 1500)) : null,
    written: node ? serializeBlockChecked(node).slice(0, Number(process.env.MDRW_FUZZ_DUMP || 600)) : null,
    prevType: k > 0 ? a[k - 1].type.name : null,
    diff: firstDiff(node ? canon(node, opts) : '', b[k] ? canon(b[k], opts) : ''),
    count: [a.length, b.length],
    fallbacks: ((parsed.meta && parsed.meta.fallbacks) || []).map((f) => f.reason).slice(0, 5),
  }
}

const docs = []
for (const f of fs.readdirSync(path.join(__dirname, '..', 'fixtures'))) docs.push(path.join(__dirname, '..', 'fixtures', f))
docs.push(path.join(__dirname, '..', '..', 'docs', 'guide', 'it.md'))
{
  const all = corpusFiles().filter((f) => {
    try {
      const size = fs.statSync(f).size
      return size > 300 && size < 25000
    } catch {
      return false
    }
  })
  const r = rng(12345)
  for (let i = 0; i < NDOCS && all.length; i++) docs.push(all.splice(r.int(all.length), 1)[0])
}

describe('random editing sessions', () => {
  const failures = []
  const errors = []
  let sessions = 0
  let ops = 0
  const host = document.createElement('div')
  document.body.appendChild(host)
  const w = new WysiwygEditor(host, { scrollEl: host, hooks: {} })
  w.editor.view.setProps({ handleScrollToSelection: () => true })

  const sources = [{ file: '(vuoto)', text: '' }]
  for (const file of docs) {
    if (ONLY && !file.includes(ONLY)) continue
    try {
      sources.push({ file, text: readText(file) })
    } catch {
      /* unreadable: skip */
    }
  }

  for (const { file, text } of sources) {
    for (let s = 0; s < SEEDS; s++) {
      const seed = SEED0 + s
      const r = rng(seed * 7919 + file.length)
      w.setMarkdown(text)
      sessions++
      const log = []
      for (let i = 0; i < OPS; i++) {
        let desc = ''
        // (to find an operation that never ends: the last line of this file)
        if (PROGRESS) fs.writeFileSync(PROGRESS, JSON.stringify({ file, seed, op: i, last: log.slice(-3) }))
        try {
          desc = randomOp(w, r)
        } catch (err) {
          errors.push({ file, seed, op: i, log: log.slice(-4), err: String(err && err.stack ? err.stack.split('\n').slice(0, 5).join(' | ') : err) })
          break
        }
        log.push(desc)
        ops++
        let bad = null
        try {
          bad = checkDocument(w)
        } catch (err) {
          errors.push({ file, seed, op: i, log: log.slice(-4), err: 'check: ' + String(err && err.stack ? err.stack.split('\n').slice(0, 5).join(' | ') : err) })
          break
        }
        // a list wrapped around the link definitions is a protected block when
        // the file is reopened (the definitions would be lost otherwise): expected
        if (bad && bad.fallbacks.includes('link definition inside a list or quote')) break
        // the same for a protected list (task and normal items together) that a
        // command moved inside another list
        if (bad && bad.fallbacks.includes('mixed task list') && /"type":"mdRaw","attrs":\{"source":"[^"]*","kind":"unknown"/.test(bad.json || '')) break
        if (bad) {
          failures.push({ file, seed, op: i, log: log.slice(-4), ...bad })
          break
        }
      }
    }
  }
  w.editor.destroy()

  const out = process.env.MDRW_STRESS_REPORT
  if (out) fs.writeFileSync(out, JSON.stringify({ sessions, ops, failures, errors }, null, 1))
  console.log('FUZZ ' + JSON.stringify({ documents: sources.length, sessions, ops, failures: failures.length, errors: errors.length }))

  it('never throws', () => {
    expect(errors.map((e) => e.err)).toEqual([])
  })
  it('saves what the editor shows', () => {
    expect(failures.map((f) => path.basename(f.file) + ' seed ' + f.seed + ' op ' + f.op + ' ' + f.type)).toEqual([])
  })
})
