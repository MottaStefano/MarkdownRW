// Markdown text  ->  ProseMirror (TipTap) document.
//
// The document is split into top-level blocks using markdown-it's source maps.
// Every top-level node of the resulting doc corresponds to exactly one source
// "segment", so that the serializer can write untouched blocks back verbatim.
// Constructs the visual editor cannot represent faithfully become `mdRaw` nodes
// that keep their original source.
import { editorMarkdownIt } from './md-editor.js'
import { collectFootnoteLabels } from './plugins/footnote-editor.js'

export class Unsupported extends Error {}

// ---------------------------------------------------------------- front matter

const YAML_FM = /^---[ \t]*\n((?:[^\n]*\n)*?)(?:---|\.\.\.)[ \t]*(?:\n|$)/
const TOML_FM = /^\+\+\+[ \t]*\n((?:[^\n]*\n)*?)\+\+\+[ \t]*(?:\n|$)/

export function matchFrontMatter(text) {
  let m = YAML_FM.exec(text)
  if (m) {
    const first = m[1].split('\n').find((l) => l.trim() && !l.trim().startsWith('#'))
    if (first === undefined || /^[\w"'.-][^:\n]*:/.test(first.trim())) return m[0]
    return null
  }
  m = TOML_FM.exec(text)
  return m ? m[0] : null
}

// ---------------------------------------------------------------- helpers

const ALERT_RE = /^\[!(note|tip|important|warning|caution)\]$/i
const TASK_RE = /^\[([ xX])\](?=\s|$)/
const TAG_RE = /^<(\/?)([A-Za-z][A-Za-z0-9-]*)((?:\s[^>]*)?)>$/
const BR_RE = /^<br\s*\/?>$/i
const VOID_TAGS = new Set(['br', 'img', 'hr', 'wbr', 'input', 'area', 'base', 'col', 'embed', 'link', 'meta', 'source', 'track', 'param'])
const MARK_TAGS = {
  sup: 'superscript',
  sub: 'subscript',
  ins: 'underline',
  u: 'underline',
  mark: 'highlight',
  b: 'bold',
  strong: 'bold',
  i: 'italic',
  em: 'italic',
  s: 'strike',
  del: 'strike',
  strike: 'strike',
}

export function rawNode(source, kind = 'unknown') {
  return { type: 'mdRaw', attrs: { source: source.replace(/\n+$/, ''), kind } }
}

export function classifyHtml(src) {
  const s = src.trim()
  if (/^<!--[\s\S]*-->$/.test(s)) return 'comment'
  if (
    /^<(div|p|span|hr|br)\b[^>]*(page-break-(after|before)\s*:\s*always|break-(after|before)\s*:\s*page)[^>]*>(\s*<\/\1>)?$/i.test(s)
  )
    return 'pagebreak'
  return 'html'
}

function stripTrailingNewline(s) {
  return s.endsWith('\n') ? s.slice(0, -1) : s
}

function textNode(text, marks) {
  const node = { type: 'text', text }
  if (marks.length) node.marks = marks.map(cloneMark)
  return node
}

function withMarks(node, marks) {
  if (marks.length) node.marks = marks.map(cloneMark)
  return node
}

function cloneMark(m) {
  return m.attrs ? { type: m.type, attrs: { ...m.attrs } } : { type: m.type }
}

function popMarkType(stack, type) {
  for (let i = stack.length - 1; i >= 0; i--) {
    if (stack[i].type === type) {
      stack.splice(i, 1)
      return
    }
  }
}

function removeMarkObject(stack, obj) {
  const i = stack.lastIndexOf(obj)
  if (i >= 0) stack.splice(i, 1)
}

// Pairs inline HTML tags (<sup>…</sup>, <kbd>…</kbd>…) inside one inline token.
function analyzeHtmlInline(children) {
  const result = new Map()
  const stack = []
  children.forEach((t, i) => {
    if (t.type !== 'html_inline') return
    const m = TAG_RE.exec(t.content.trim())
    if (!m) return
    const closing = m[1] === '/'
    const name = m[2].toLowerCase()
    const attrs = m[3] || ''
    if (VOID_TAGS.has(name) || /\/\s*$/.test(attrs)) return
    if (!closing) {
      stack.push({ name, index: i, attrs, raw: t.content.trim() })
      return
    }
    for (let k = stack.length - 1; k >= 0; k--) {
      if (stack[k].name === name) {
        const open = stack[k]
        stack.length = k
        const mark = markForTag(name, open.attrs, open.raw)
        result.set(open.index, { open: true, mark })
        result.set(i, { open: false, mark })
        break
      }
    }
  })
  return result
}

function markForTag(name, attrs, raw) {
  const type = MARK_TAGS[name]
  if (type && !attrs.trim()) {
    if (type === 'underline') return { type, attrs: { tag: name } }
    if (type === 'bold' || type === 'italic' || type === 'strike') return { type, attrs: { html: name } }
    return { type }
  }
  return { type: 'htmlMark', attrs: { tag: name, open: raw } }
}

// ---------------------------------------------------------------- inline

export function convertInline(children) {
  const out = []
  if (!children) return out
  const marks = []
  const htmlPairs = analyzeHtmlInline(children)
  for (let k = 0; k < children.length; k++) {
    const t = children[k]
    switch (t.type) {
      case 'text':
        if (t.content) out.push(textNode(t.content, marks))
        break
      case 'softbreak':
        out.push(withMarks({ type: 'softBreak' }, marks))
        break
      case 'hardbreak':
        out.push(withMarks({ type: 'hardBreak' }, marks))
        break
      case 'code_inline':
        if (t.content) out.push(textNode(t.content, [...marks, { type: 'code' }]))
        else out.push(withMarks({ type: 'htmlInline', attrs: { html: t.markup + t.markup } }, marks))
        break
      case 'em_open':
        marks.push({ type: 'italic' })
        break
      case 'em_close':
        popMarkType(marks, 'italic')
        break
      case 'strong_open':
        marks.push({ type: 'bold' })
        break
      case 'strong_close':
        popMarkType(marks, 'bold')
        break
      case 's_open':
        marks.push({ type: 'strike' })
        break
      case 's_close':
        popMarkType(marks, 'strike')
        break
      case 'link_open':
        marks.push({
          type: 'link',
          attrs: {
            href: t.attrGet('href') || '',
            title: t.attrGet('title') || null,
            auto: t.markup === 'linkify' ? 'linkify' : t.markup === 'autolink' ? 'autolink' : null,
          },
        })
        break
      case 'link_close':
        popMarkType(marks, 'link')
        break
      case 'image':
        out.push(
          withMarks(
            {
              type: 'image',
              attrs: { src: t.attrGet('src') || '', alt: t.content || '', title: t.attrGet('title') || null },
            },
            marks,
          ),
        )
        break
      case 'html_inline': {
        const pair = htmlPairs.get(k)
        if (pair) {
          if (pair.open) marks.push(pair.mark)
          else removeMarkObject(marks, pair.mark)
        } else if (BR_RE.test(t.content.trim())) {
          out.push(withMarks({ type: 'hardBreak', attrs: { html: t.content } }, marks))
        } else {
          out.push(withMarks({ type: 'htmlInline', attrs: { html: t.content } }, marks))
        }
        break
      }
      case 'math_inline':
        out.push(withMarks({ type: 'mathInline', attrs: { latex: t.content, syntax: t.markup } }, marks))
        break
      case 'footnote_ref':
        out.push(withMarks({ type: 'footnoteRef', attrs: { label: t.meta.label } }, marks))
        break
      case 'emoji':
        out.push(withMarks({ type: 'emoji', attrs: { name: t.markup, char: t.content } }, marks))
        break
      default:
        throw new Unsupported('inline token ' + t.type)
    }
  }
  return out
}

function inlineContent(children) {
  const content = convertInline(children)
  return content.length ? content : undefined
}

// ---------------------------------------------------------------- blocks

function paragraph(children) {
  const node = { type: 'paragraph' }
  const content = inlineContent(children)
  if (content) node.content = content
  return node
}

function codeBlock(text, language, fence, info) {
  const node = { type: 'codeBlock', attrs: { language: language || null, fence, info: info || null } }
  const body = stripTrailingNewline(text)
  if (body) node.content = [{ type: 'text', text: body }]
  return node
}

function makeBlockquote(content) {
  const attrs = { alert: null }
  const first = content[0]
  if (first && first.type === 'paragraph' && first.content && first.content.length) {
    const t0 = first.content[0]
    const t1 = first.content[1]
    if (
      t0.type === 'text' &&
      !t0.marks &&
      ALERT_RE.test(t0.text.trim()) &&
      (!t1 || t1.type === 'softBreak' || t1.type === 'hardBreak')
    ) {
      attrs.alert = ALERT_RE.exec(t0.text.trim())[1].toLowerCase()
      first.content = first.content.slice(t1 ? 2 : 1)
      if (!first.content.length) content.shift()
    }
  }
  if (!content.length) content.push({ type: 'paragraph' })
  return { type: 'blockquote', attrs, content }
}

function taskMatch(inlineTok) {
  const c = inlineTok.children
  return !!(c && c.length && c[0].type === 'text' && TASK_RE.test(c[0].content))
}

function stripTask(inlineTok) {
  const c = inlineTok.children
  const m = TASK_RE.exec(c[0].content)
  const checked = m[1] !== ' '
  c[0].content = c[0].content.slice(3).replace(/^[ \t]/, '')
  if (!c[0].content) c.shift()
  while (c.length && c[0].type === 'softbreak') c.shift()
  return checked
}

function parseList(st) {
  const open = st.tokens[st.i]
  const ordered = open.type === 'ordered_list_open'
  const closeType = ordered ? 'ordered_list_close' : 'bullet_list_close'
  const level = open.level

  let tight = true
  let items = 0
  let tasks = 0
  for (let j = st.i + 1; j < st.tokens.length; j++) {
    const t = st.tokens[j]
    if (t.type === closeType && t.level === level) break
    if (t.type === 'list_item_open' && t.level === level + 1) {
      items++
      const p = st.tokens[j + 1]
      const inl = st.tokens[j + 2]
      if (p && p.type === 'paragraph_open' && inl && inl.type === 'inline' && taskMatch(inl)) tasks++
    }
    if (t.type === 'paragraph_open' && t.level === level + 2 && !t.hidden) tight = false
  }
  const isTask = tasks > 0 && tasks === items
  if (tasks > 0 && !isTask) throw new Unsupported('mixed task list')
  if (isTask && ordered) throw new Unsupported('ordered task list')

  st.i++
  const content = []
  let delimiter = null
  while (st.i < st.tokens.length && st.tokens[st.i].type !== closeType) {
    const itemOpen = st.tokens[st.i]
    if (itemOpen.type !== 'list_item_open') throw new Unsupported('unexpected ' + itemOpen.type)
    if (ordered && delimiter === null) delimiter = itemOpen.markup || '.'
    const checked = isTask ? stripTask(st.tokens[st.i + 2]) : null
    st.i++
    const children = parseBlocks(st, 'list_item_close')
    if (!children.length) children.push({ type: 'paragraph' })
    if (children[0].type !== 'paragraph') throw new Unsupported('list item starting with ' + children[0].type)
    content.push(isTask ? { type: 'taskItem', attrs: { checked }, content: children } : { type: 'listItem', content: children })
  }
  st.i++
  if (ordered) {
    const start = open.attrGet('start')
    return {
      type: 'orderedList',
      attrs: { start: start != null ? Number(start) : 1, tight, delimiter: delimiter || '.' },
      content,
    }
  }
  return { type: isTask ? 'taskList' : 'bulletList', attrs: { tight, bullet: open.markup || '-' }, content }
}

function parseAlign(style) {
  const m = /text-align\s*:\s*(left|center|right)/i.exec(style || '')
  return m ? m[1].toLowerCase() : null
}

function parseTable(st) {
  st.i++ // table_open
  const rows = []
  while (st.i < st.tokens.length) {
    const tok = st.tokens[st.i]
    if (tok.type === 'table_close') {
      st.i++
      break
    }
    if (tok.type === 'thead_open' || tok.type === 'tbody_open' || tok.type === 'thead_close' || tok.type === 'tbody_close') {
      st.i++
      continue
    }
    if (tok.type !== 'tr_open') throw new Unsupported('table token ' + tok.type)
    st.i++
    const cells = []
    while (st.tokens[st.i] && st.tokens[st.i].type !== 'tr_close') {
      const cellOpen = st.tokens[st.i]
      const inline = st.tokens[st.i + 1]
      if (cellOpen.type !== 'th_open' && cellOpen.type !== 'td_open') throw new Unsupported('cell ' + cellOpen.type)
      st.i += 3
      cells.push({
        type: cellOpen.type === 'th_open' ? 'tableHeader' : 'tableCell',
        attrs: { align: parseAlign(cellOpen.attrGet('style')) },
        content: [paragraph(inline && inline.children)],
      })
    }
    st.i++ // tr_close
    rows.push({ type: 'tableRow', content: cells })
  }
  if (!rows.length) throw new Unsupported('empty table')
  return { type: 'table', content: rows }
}

function parseBlock(st) {
  const tok = st.tokens[st.i]
  switch (tok.type) {
    case 'paragraph_open': {
      const inline = st.tokens[st.i + 1]
      st.i += 3
      return paragraph(inline.children)
    }
    case 'heading_open': {
      const inline = st.tokens[st.i + 1]
      st.i += 3
      const node = { type: 'heading', attrs: { level: Number(tok.tag.slice(1)) } }
      const content = inlineContent(inline.children)
      if (content) node.content = content
      return node
    }
    case 'blockquote_open': {
      st.i++
      return makeBlockquote(parseBlocks(st, 'blockquote_close'))
    }
    case 'bullet_list_open':
    case 'ordered_list_open':
      return parseList(st)
    case 'code_block':
      st.i++
      return codeBlock(tok.content, null, '', null)
    case 'fence': {
      st.i++
      const info = tok.info.trim()
      const lang = info.split(/\s+/)[0] || ''
      if (lang.toLowerCase() === 'math') {
        return { type: 'mathBlock', attrs: { latex: stripTrailingNewline(tok.content), syntax: 'fence', fence: tok.markup } }
      }
      return codeBlock(tok.content, lang, tok.markup, info)
    }
    case 'hr':
      st.i++
      return { type: 'horizontalRule', attrs: { markup: tok.markup } }
    case 'html_block':
      st.i++
      return rawNode(tok.content, classifyHtml(tok.content))
    case 'math_block':
      st.i++
      return { type: 'mathBlock', attrs: { latex: tok.content, syntax: 'dollars', fence: '$$' } }
    case 'footnote_def':
      st.i++
      return rawNode(tok.content, 'footnote')
    case 'table_open':
      return parseTable(st)
    default:
      throw new Unsupported('block token ' + tok.type)
  }
}

function parseBlocks(st, closeType) {
  const out = []
  while (st.i < st.tokens.length) {
    const tok = st.tokens[st.i]
    if (closeType && tok.type === closeType) {
      st.i++
      return out
    }
    out.push(parseBlock(st))
  }
  if (closeType) throw new Unsupported('unclosed ' + closeType)
  return out
}

function groupTopLevel(tokens) {
  const groups = []
  let i = 0
  while (i < tokens.length) {
    const t = tokens[i]
    if (t.nesting === 1) {
      let depth = 0
      let j = i
      for (; j < tokens.length; j++) {
        depth += tokens[j].nesting
        if (depth === 0) break
      }
      groups.push({ map: t.map, tokens: tokens.slice(i, j + 1) })
      i = j + 1
    } else {
      groups.push({ map: t.map, tokens: [t] })
      i++
    }
  }
  return groups
}

// ---------------------------------------------------------------- HTML wrappers

// <details> … </details> or <div align="center"> … </div> spanning several
// markdown blocks (separated by blank lines) are kept together as one protected
// block, so they display like on GitHub. Long regions are left alone, so a
// document entirely wrapped in a <div> stays editable.
const WRAPPER_TAGS = 'details|div|section|article|aside|figure|center|nav|header|footer|main|dl|table|blockquote|picture'
const WRAPPER_OPEN = new RegExp(`<(?:${WRAPPER_TAGS})(?:\\s[^>]*)?>`, 'gi')
const WRAPPER_CLOSE = new RegExp(`</(?:${WRAPPER_TAGS})\\s*>`, 'gi')
const MAX_WRAPPER_LINES = 80

function tagBalance(src) {
  const s = src.replace(/<!--[\s\S]*?-->/g, '')
  return (s.match(WRAPPER_OPEN) || []).length - (s.match(WRAPPER_CLOSE) || []).length
}

function mergeHtmlWrappers(spans, sourceOf) {
  const isHtml = (sp) => sp.tokens && sp.tokens.length === 1 && sp.tokens[0].type === 'html_block'
  const out = []
  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i]
    if (isHtml(sp)) {
      let balance = tagBalance(sourceOf(sp))
      if (balance > 0) {
        let j = i + 1
        while (j < spans.length && balance > 0 && spans[j].end - sp.start <= MAX_WRAPPER_LINES) {
          if (spans[j].raw === 'frontmatter') break
          if (isHtml(spans[j])) balance += tagBalance(sourceOf(spans[j]))
          j++
        }
        if (balance <= 0 && j - 1 > i) {
          out.push({ start: sp.start, end: spans[j - 1].end, raw: 'html' })
          i = j - 1
          continue
        }
      }
    }
    out.push(sp)
  }
  return out
}

// ---------------------------------------------------------------- public API

function tokenize(text) {
  const md = editorMarkdownIt()
  const fm = matchFrontMatter(text)
  const tokSrc = fm ? fm.replace(/[^\n]/g, '') + text.slice(fm.length) : text
  const env = { footnoteLabels: collectFootnoteLabels(text) }
  return { tokens: md.parse(tokSrc, env), fm }
}

/** Converts a markdown fragment (e.g. pasted text) to a list of block JSON nodes. */
export function markdownToBlocksJSON(text) {
  const { tokens } = tokenize(text)
  const out = []
  for (const g of groupTopLevel(tokens)) {
    try {
      out.push(...parseBlocks({ tokens: g.tokens, i: 0 }, null))
    } catch (err) {
      if (!(err instanceof Unsupported)) throw err
      const lines = text.split('\n')
      out.push(rawNode(g.map ? lines.slice(g.map[0], g.map[1]).join('\n') : '', 'unknown'))
    }
  }
  return out
}

/**
 * Parses markdown into a ProseMirror document for the given schema.
 * Returns { doc, meta } where meta holds what the serializer needs to keep
 * untouched blocks byte-identical.
 */
export function markdownToDoc(text, schema) {
  const { tokens, fm } = tokenize(text)

  const lineStarts = [0]
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) lineStarts.push(i + 1)
  const nLines = lineStarts.length
  const lineEndOffset = (l) => (l + 1 < nLines ? lineStarts[l + 1] - 1 : text.length)
  const isBlank = (l) => text.slice(lineStarts[l], lineEndOffset(l)).trim() === ''

  const spans = []
  let cursor = 0
  if (fm) {
    const fmLines = fm.split('\n').length - (fm.endsWith('\n') ? 1 : 0)
    spans.push({ start: 0, end: fmLines, raw: 'frontmatter' })
    cursor = fmLines
  }
  const addGap = (from, to) => {
    let a = from
    let b = to
    while (a < b && isBlank(a)) a++
    while (b > a && isBlank(b - 1)) b--
    if (a < b) spans.push({ start: a, end: b, raw: 'refdef' })
  }

  let mappable = true
  for (const g of groupTopLevel(tokens)) {
    if (!g.map || g.map[0] < cursor) {
      mappable = false
      break
    }
    let [s, e] = g.map
    while (e > s + 1 && isBlank(e - 1)) e--
    addGap(cursor, s)
    spans.push({ start: s, end: e, tokens: g.tokens })
    cursor = e
  }

  const makeNode = (json, fallbackSource) => {
    try {
      const node = schema.nodeFromJSON(json)
      node.check()
      return node
    } catch (err) {
      const node = schema.nodeFromJSON(rawNode(fallbackSource, 'unknown'))
      return node
    }
  }

  if (!mappable) {
    // Should not happen; degrade gracefully without block preservation.
    const nodes = []
    try {
      for (const json of parseBlocks({ tokens, i: 0 }, null)) nodes.push(makeNode(json, ''))
    } catch {
      nodes.push(makeNode(rawNode(text, 'unknown'), text))
    }
    if (!nodes.length) nodes.push(schema.nodes.paragraph.create())
    return { doc: schema.topNodeType.create(null, nodes), meta: null }
  }
  addGap(cursor, nLines)

  const allSpans = mergeHtmlWrappers(spans, (sp) => text.slice(lineStarts[sp.start], lineEndOffset(sp.end - 1)))

  const nodes = []
  const segments = []
  for (const sp of allSpans) {
    const source = text.slice(lineStarts[sp.start], lineEndOffset(sp.end - 1))
    let json
    if (sp.raw) {
      json = rawNode(source, sp.raw)
    } else {
      try {
        const st = { tokens: sp.tokens, i: 0 }
        const out = parseBlocks(st, null)
        if (out.length !== 1) throw new Unsupported('segment produced ' + out.length + ' nodes')
        json = out[0]
      } catch (err) {
        if (!(err instanceof Unsupported)) console.warn('[markdown] parse fallback:', err)
        json = rawNode(source, 'unknown')
      }
    }
    nodes.push(makeNode(json, source))
    segments.push({ source, start: sp.start, end: sp.end })
  }

  const seps = segments.map((seg, k) =>
    k === 0 ? '' : text.slice(lineEndOffset(segments[k - 1].end - 1), lineStarts[seg.start]),
  )
  const leading = segments.length ? text.slice(0, lineStarts[segments[0].start]) : ''
  const trailing = segments.length ? text.slice(lineEndOffset(segments[segments.length - 1].end - 1)) : ''

  if (!nodes.length) nodes.push(schema.nodes.paragraph.create())
  const doc = schema.topNodeType.create(null, nodes)
  return {
    doc,
    meta: {
      segments,
      seps,
      leading,
      trailing: segments.length ? trailing : '\n',
      nodes: segments.length ? nodes : [],
    },
  }
}
