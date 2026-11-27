// Shared helpers of the stress tests.
import fs from 'node:fs'
import path from 'node:path'
import { getSchema } from '@tiptap/core'
import { createExtensions } from '../../src/editor/extensions.js'
import { createEditorMarkdownIt } from '../../src/markdown/md-editor.js'
import { collectFootnoteLabels } from '../../src/markdown/plugins/footnote-editor.js'
import { normalizeText } from '../../src/markdown/text-io.js'
import { fingerprint } from '../../src/markdown/fingerprint.js'

export const schema = getSchema(createExtensions())

// Renderer used only to compare the *meaning* of two markdown texts.
const md = createEditorMarkdownIt()
md.renderer.rules.math_inline = (t, i) => `<m>${t[i].content}</m>`
md.renderer.rules.math_block = (t, i) => `<M>${t[i].content}</M>`
md.renderer.rules.footnote_ref = (t, i) => `<fn>${t[i].meta.label}</fn>`
md.renderer.rules.footnote_def = (t, i) => `<fd>${t[i].content}</fd>`
md.renderer.rules.emoji = (t, i) => `<e>${t[i].markup}</e>`
export function render(text) {
  return md
    .render(text, { footnoteLabels: collectFootnoteLabels(text) })
    .replace(/\s+/g, ' ')
    .replace(/> </g, '><')
    .replace(/<(p|h\d|li|td|th)> /g, '<$1>')
    .replace(/ <\/(p|h\d|li|td|th)>/g, '</$1>')
    .trim()
}

// ---------------------------------------------------------------- HTML comparison
//
// Canonical form of rendered HTML: the nesting order of inline tags
// (<b><a>x</a></b> / <a><b>x</b></a>), tag case and white space do not count;
// empty elements (<a name="x"></a>) and non-breaking spaces do.

const NBSP = String.fromCharCode(0xa0)
const EMPTY_INVISIBLE = new Set('em strong i b s del sup sub ins u mark span'.split(' '))
const INLINE_TAGS = new Set(
  'a abbr b bdi bdo big cite code del dfn em font i ins kbd mark q s samp small span strike strong sub sup time tt u var'.split(' '),
)

export function htmlCanon(html) {
  // "> [!NOTE]" is an alert for the editor (and GitHub), with or without a hard break after it
  // (also in a paragraph of its own, and in any letter case)
  html = html.replace(
    /<blockquote>\s*<p>\[!(note|tip|important|warning|caution)\](?:\s*<br\s*\/?>|\s*<\/p>\s*<p>)?/gi,
    (_m, kind) => '<blockquote><p>[!' + kind.toUpperCase() + '] ',
  )
  const root = document.createElement('div')
  root.innerHTML = html
  let s = ''
  let cur = null
  let pendingSpace = false
  const close = () => {
    if (cur !== null) s += ']'
    cur = null
  }
  const space = () => {
    if (pendingSpace && !s.endsWith('(')) s += ' '
    pendingSpace = false
  }
  const marksKey = (marks) => [...new Set(marks)].sort().join('+')
  const walk = (node, marks) => {
    if (node.nodeType === 3) {
      const key = marksKey(marks)
      for (const ch of node.data) {
        if (/\s/.test(ch) && ch !== NBSP) {
          pendingSpace = true
          continue
        }
        space()
        if (cur !== key) {
          close()
          if (key) {
            s += '[' + key + ':'
            cur = key
          }
        }
        s += ch
      }
      return
    }
    if (node.nodeType === 8) {
      space()
      close()
      s += '<!--' + node.data.trim() + '-->'
      return
    }
    if (node.nodeType !== 1) return
    const tag = node.tagName.toLowerCase()
    // (a line break in the description of an image is a space)
    const value = (a) => (tag === 'img' && a.name === 'alt' ? a.value.split(/\s+/).join(' ') : a.value)
    const attrs = [...node.attributes].map((a) => a.name + '=' + JSON.stringify(value(a))).sort().join(',')
    const key = tag + (attrs ? '{' + attrs + '}' : '')
    if (tag === 'pre') {
      close()
      pendingSpace = false
      const code = node.querySelector('code')
      s += '<pre' + (code && code.className ? '.' + code.className : '') + '>⟦' + node.textContent + '⟧'
    } else if (!node.childNodes.length) {
      // formatting around nothing is invisible
      if (!attrs && EMPTY_INVISIBLE.has(tag)) return
      space()
      close()
      // a line break looks the same inside or outside bold/italic
      s += '<' + key + (marks.length && tag !== 'br' ? '|' + marksKey(marks) : '') + '/>'
    } else if (INLINE_TAGS.has(tag)) {
      // an address linked to itself is the same as the bare address (GitHub links both)
      const href = tag === 'a' ? node.getAttribute('href') || '' : null
      const linked = node.textContent.trim()
      const self = href !== null && (href === linked || href === 'mailto:' + linked)
      node.childNodes.forEach((c) => walk(c, self ? marks : [...marks, key]))
    } else {
      close()
      pendingSpace = false
      s += '<' + key + '>('
      node.childNodes.forEach((c) => walk(c, marks))
      close()
      pendingSpace = false
      s += ')'
    }
  }
  root.childNodes.forEach((c) => walk(c, []))
  close()
  return s
}

function renderRaw(text) {
  return md.render(text, { footnoteLabels: collectFootnoteLabels(text) })
}

/** null when the two markdown texts render the same; otherwise the first difference. */
export function meaningDiff(a, b) {
  const ra = renderRaw(a)
  const rb = renderRaw(b)
  if (ra === rb) return null
  return firstDiff(htmlCanon(ra), htmlCanon(rb))
}

/** Lists the markdown files of the corpus (MDRW_CORPUS = folders separated by ";"). */
export function corpusFiles() {
  const roots = (process.env.MDRW_CORPUS || 'node_modules').split(';').filter(Boolean)
  const out = []
  const walk = (dir, depth) => {
    let entries
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true })
    } catch {
      return
    }
    for (const e of entries) {
      const p = path.join(dir, e.name)
      if (e.isDirectory()) {
        const skip = ['.git', '$RECYCLE.BIN', 'System Volume Information', '.venv', 'venv', 'site-packages']
        if (depth > 0 || roots.length > 1 || process.env.MDRW_CORPUS) skip.push('node_modules')
        if (depth < 12 && !skip.includes(e.name)) walk(p, depth + 1)
      } else if (/\.(md|markdown|mdown|mkd)$/i.test(e.name)) {
        out.push(p)
      }
    }
  }
  for (const r of roots) walk(path.resolve(r), 0)
  const max = Number(process.env.MDRW_CORPUS_MAX || 0)
  return max ? out.slice(0, max) : out
}

export function readText(file) {
  const buf = fs.readFileSync(file)
  let raw
  if (buf[0] === 0xff && buf[1] === 0xfe) raw = buf.toString('utf16le')
  else raw = buf.toString('utf8')
  return normalizeText(raw).text
}

// Deterministic random numbers (mulberry32)
export function rng(seed) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.int = (n) => Math.floor(next() * n)
  next.pick = (arr) => arr[Math.floor(next() * arr.length)]
  return next
}

// Canonical form of a document (see src/markdown/fingerprint.js)
export const canon = (node, opts) => fingerprint(node, opts)

/** Position of the first difference between two strings, with some context. */
export function firstDiff(a, b, ctx = 70) {
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (i === a.length && i === b.length) return null
  return { at: i, a: a.slice(Math.max(0, i - ctx), i + ctx), b: b.slice(Math.max(0, i - ctx), i + ctx) }
}
