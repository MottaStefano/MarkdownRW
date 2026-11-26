// ProseMirror (TipTap) document  ->  Markdown text.
//
// Top-level nodes that are still identical to what the parser produced are written
// back with their original source text (byte for byte, including the blank lines
// that separated them). Only edited or new blocks are serialized.
import { MarkdownSerializerState } from 'prosemirror-markdown'

class MdState extends MarkdownSerializerState {
  constructor(nodes, marks, options) {
    super(nodes, marks, options)
    this.lineStart = false // true right after a soft/hard line break
    this.inTable = false
  }

  text(text, escape = true) {
    if (this.inTable && !escape && text) text = text.replace(/\|/g, '\\|')
    // line breaks inside a text node (from &#10;) are characters, not new lines
    if (escape && text && /[\n\r]/.test(text)) text = text.replace(/\n/g, '\u0002').replace(/\r/g, '\u0001')
    if (this.lineStart && text) {
      this.lineStart = false
      if (escape) {
        const prev = this.atBlockStart
        this.atBlockStart = true
        super.text(text, escape)
        this.atBlockStart = prev
        return
      }
    }
    super.text(text, escape)
  }

  esc(str, startOfLine = false) {
    if (startOfLine) str = str.replace(/^[ \t]+/, '')
    str = super.esc(str, startOfLine)
    if (startOfLine) {
      str = str
        .replace(/^(\d{1,9})([.)])(?=[ \t]|$)/, '$1\\$2') // "2024." / "1)" would start a list
        .replace(/^\+(?=[ \t]|$)/, '\\+') // "+" alone or followed by a tab
        .replace(/^(=+)\s*$/, '\\$1')
    }
    // inline HTML / autolinks, entities, math delimiters, table pipes
    str = str.replace(/<(?=[A-Za-z/!?])/g, '\\<')
    str = str.replace(/&(?=#?[A-Za-z0-9]+;)/g, '\\&')
    if ((str.match(/\$/g) || []).length >= 2) str = str.replace(/\$/g, '\\$')
    if (this.inTable) str = str.replace(/\|/g, '\\|')
    return str.replace(/\u0002/g, '&#10;').replace(/\u0001/g, '&#13;')
  }
}

// ---------------------------------------------------------------- helpers

function formatUrl(href) {
  href = href || ''
  if (/\s|[<>]/.test(href)) return '<' + href.replace(/[<>\n]/g, (c) => encodeURIComponent(c)) + '>'
  return href.replace(/[()]/g, '\\$&')
}

function formatTitle(title) {
  return title ? ` "${title.replace(/["\\]/g, '\\$&')}"` : ''
}

function backticksFor(node, side) {
  const ticks = /`+/g
  let m
  let len = 0
  if (node.isText) while ((m = ticks.exec(node.text))) len = Math.max(len, m[0].length)
  let result = len > 0 && side > 0 ? ' `' : '`'
  for (let i = 0; i < len; i++) result += '`'
  if (len > 0 && side < 0) result += ' '
  return result
}

function autolinkKind(mark, parent, index) {
  if (mark.attrs.title) return null
  const href = mark.attrs.href || ''
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href)) return null
  const content = parent.child(index)
  if (!content.isText || content.marks.length !== 1 || content.marks[0] !== mark) return null
  if (index + 1 < parent.childCount && mark.isInSet(parent.child(index + 1).marks)) return null
  const text = content.text
  const auto = mark.attrs.auto
  // links typed/pasted as plain URLs are written as bare URLs (GitHub autolinks them)
  const bareOk = auto !== 'autolink' && /^(https?:\/\/|mailto:)[^\s<>]*[A-Za-z0-9/#=_-]$/.test(href)
  // <…> is a valid autolink only for a 2-32 letter scheme and no spaces (not "D:/file.md")
  const angleOk = /^[a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*$/.test(href)
  if (text === href) return bareOk ? 'bare' : angleOk ? 'angle' : null
  if ('mailto:' + text === href && /^[^\s<>@]+@[^\s<>@]+$/.test(text)) return auto === 'linkify' ? 'bare' : 'angle'
  if (auto === 'linkify' && ('http://' + text === href || 'https://' + text === href)) return 'bare'
  return null
}

function htmlPair(tag) {
  return { open: `<${tag}>`, close: `</${tag}>` }
}

function emphasisMark(md) {
  return {
    open: (_s, mark) => (mark.attrs.html ? `<${mark.attrs.html}>` : md),
    close: (_s, mark) => (mark.attrs.html ? `</${mark.attrs.html}>` : md),
    mixable: true,
    expelEnclosingWhitespace: true,
  }
}

// ---------------------------------------------------------------- serializers

const markSerializers = {
  italic: emphasisMark('*'),
  bold: emphasisMark('**'),
  strike: emphasisMark('~~'),
  underline: {
    open: (_s, mark) => `<${mark.attrs.tag || 'ins'}>`,
    close: (_s, mark) => `</${mark.attrs.tag || 'ins'}>`,
    expelEnclosingWhitespace: true,
  },
  superscript: htmlPair('sup'),
  subscript: htmlPair('sub'),
  highlight: htmlPair('mark'),
  htmlMark: {
    open: (_s, mark) => mark.attrs.open || `<${mark.attrs.tag}>`,
    close: (_s, mark) => `</${mark.attrs.tag}>`,
  },
  link: {
    open(state, mark, parent, index) {
      const kind = autolinkKind(mark, parent, index)
      state.inAutolink = kind || undefined
      return kind === 'bare' ? '' : kind === 'angle' ? '<' : '['
    },
    close(state, mark) {
      const kind = state.inAutolink
      state.inAutolink = undefined
      if (kind === 'bare') return ''
      if (kind === 'angle') return '>'
      return '](' + formatUrl(mark.attrs.href) + formatTitle(mark.attrs.title) + ')'
    },
    mixable: true,
  },
  code: {
    open: (_s, _m, parent, index) => backticksFor(parent.child(index), -1),
    close: (_s, _m, parent, index) => backticksFor(parent.child(index - 1), 1),
    escape: false,
  },
}

function writeFenced(state, fence, info, text) {
  state.write(fence + info + '\n')
  if (text) {
    state.text(text, false)
    // always end the last line: a trailing blank line in the code is kept
    state.write('\n')
  }
  state.write(fence)
}

const nodeSerializers = {
  paragraph(state, node) {
    state.renderInline(node)
    state.closeBlock(node)
  },
  heading(state, node) {
    state.write('#'.repeat(node.attrs.level) + ' ')
    state.renderInline(node, false)
    // a trailing " #" would be read as the optional closing sequence
    if (/ #+$/.test(state.out)) state.out = state.out.replace(/ (#+)$/, ' \\$1')
    state.closeBlock(node)
  },
  blockquote(state, node) {
    state.wrapBlock('> ', null, node, () => {
      if (node.attrs.alert) {
        state.write('[!' + node.attrs.alert.toUpperCase() + ']')
        state.ensureNewLine()
      }
      state.renderContent(node)
    })
  },
  codeBlock(state, node) {
    const text = node.textContent
    const lang = node.attrs.language || ''
    let info = node.attrs.info || lang
    if (lang && info.split(/\s+/)[0] !== lang) info = lang
    if (!lang && info && !node.attrs.info) info = ''
    const ch = node.attrs.fence && node.attrs.fence[0] === '~' ? '~' : '`'
    let len = Math.max(3, node.attrs.fence ? node.attrs.fence.length : 3)
    const re = ch === '`' ? /^\s{0,3}(`{3,})/gm : /^\s{0,3}(~{3,})/gm
    let m
    while ((m = re.exec(text))) len = Math.max(len, m[1].length + 1)
    writeFenced(state, ch.repeat(len), info, text)
    state.closeBlock(node)
  },
  horizontalRule(state, node) {
    state.write(node.attrs.markup || '---')
    state.closeBlock(node)
  },
  bulletList(state, node) {
    const bullet = node.attrs.bullet || '-'
    state.renderList(node, '  ', () => bullet + ' ')
  },
  taskList(state, node) {
    const bullet = node.attrs.bullet || '-'
    state.renderList(node, '  ', () => bullet + ' ')
  },
  orderedList(state, node) {
    const start = node.attrs.start ?? 1
    const delim = node.attrs.delimiter || '.'
    const maxW = String(start + node.childCount - 1).length
    state.renderList(node, ' '.repeat(maxW + 2), (i) => {
      const n = String(start + i)
      return n + delim + ' '.repeat(maxW + 1 - n.length)
    })
  },
  listItem(state, node, parent) {
    renderItemContent(state, node, parent)
  },
  taskItem(state, node, parent) {
    state.write(node.attrs.checked ? '[x] ' : '[ ] ')
    renderItemContent(state, node, parent)
  },
  image(state, node) {
    state.text('![' + (node.attrs.alt || '') + '](' + formatUrl(node.attrs.src) + formatTitle(node.attrs.title) + ')', false)
  },
  hardBreak(state, node, parent, index) {
    // tables and ATX headings are single-line: use the HTML line break
    if (state.inTable || parent.type.name === 'heading') {
      state.write(node.attrs.html || '<br>')
      return
    }
    if (node.attrs.html) {
      state.text(node.attrs.html, false)
      return
    }
    for (let i = index + 1; i < parent.childCount; i++) {
      if (parent.child(i).type !== node.type) {
        state.write('\\\n')
        state.lineStart = true
        return
      }
    }
  },
  softBreak(state, node, parent, index) {
    // tables and ATX headings are single-line
    if (state.inTable || parent.type.name === 'heading') {
      state.write(' ')
      return
    }
    if (state.atBlank() || index === parent.childCount - 1) return
    state.write('\n')
    state.lineStart = true
  },
  text(state, node) {
    state.text(node.text, !state.inAutolink)
  },
  mathInline(state, node) {
    let tex = (node.attrs.latex || '').replace(/\n/g, ' ')
    let syntax = node.attrs.syntax || '$'
    if (syntax === '$') {
      tex = tex.trim()
      if (tex.includes('$')) syntax = '$`'
    }
    const str = syntax === '$`' ? '$`' + tex + '`$' : syntax === '$$' ? '$$' + tex + '$$' : '$' + tex + '$'
    state.text(str, false)
  },
  mathBlock(state, node) {
    const tex = node.attrs.latex || ''
    if (node.attrs.syntax === 'fence') {
      const fence = node.attrs.fence && node.attrs.fence !== '$$' ? node.attrs.fence : '```'
      writeFenced(state, fence, 'math', tex)
    } else {
      writeFenced(state, '$$', '', tex)
    }
    state.closeBlock(node)
  },
  footnoteRef(state, node) {
    state.text('[^' + node.attrs.label + ']', false)
  },
  emoji(state, node) {
    state.text(':' + node.attrs.name + ':', false)
  },
  htmlInline(state, node) {
    state.text(node.attrs.html || '', false)
  },
  mdRaw(state, node) {
    state.text(node.attrs.source || '', false)
    state.closeBlock(node)
  },
  table(state, node) {
    const rows = []
    node.forEach((row) => {
      const cells = []
      row.forEach((cell) => {
        cells.push(renderCell(state, cell))
        for (let c = 1; c < (cell.attrs.colspan || 1); c++) cells.push('')
      })
      rows.push(cells)
    })
    const ncols = Math.max(1, ...rows.map((r) => r.length))
    const aligns = []
    node.firstChild.forEach((cell) => aligns.push(cell.attrs.align))
    const widths = Array.from({ length: ncols }, (_, i) =>
      Math.max(3, ...rows.map((r) => (r[i] || '').length)),
    )
    const pad = (s, w) => s + ' '.repeat(Math.max(0, w - s.length))
    const fmtRow = (cells) => '| ' + widths.map((w, i) => pad(cells[i] || '', w)).join(' | ') + ' |'
    const delimRow =
      '| ' +
      widths
        .map((w, i) => {
          const a = aligns[i]
          if (a === 'center') return ':' + '-'.repeat(w - 2) + ':'
          if (a === 'right') return '-'.repeat(w - 1) + ':'
          if (a === 'left') return ':' + '-'.repeat(w - 1)
          return '-'.repeat(w)
        })
        .join(' | ') +
      ' |'
    const lines = [fmtRow(rows[0]), delimRow, ...rows.slice(1).map(fmtRow)]
    // write() adds the container prefix ("> ", list indentation) but no escaping:
    // cell contents were already escaped by renderCell().
    lines.forEach((l, i) => {
      state.write(l)
      if (i < lines.length - 1) state.write('\n')
    })
    state.closeBlock(node)
  },
}

// In a tight list the blocks of one item are separated by a single newline:
// a blank line would make the whole list "loose" (paragraph spacing).
// Two consecutive paragraphs still need a blank line, or they would merge.
function renderItemContent(state, node, parent) {
  if (!parent || !parent.attrs.tight) {
    state.renderContent(node)
    return
  }
  node.forEach((child, _o, i) => {
    if (i > 0 && child.type.name !== 'paragraph') state.flushClose(1)
    state.render(child, node, i)
  })
}

function renderCell(parentState, cell) {
  const parts = []
  cell.forEach((block, _o, i) => {
    const sub = new MdState(parentState.nodes, parentState.marks, parentState.options)
    sub.inTable = true
    if (block.isTextblock) sub.renderInline(block, false)
    else sub.render(block, cell, i)
    parts.push(sub.out.replace(/\n+/g, ' ').trim())
  })
  return parts.filter((p, i) => p || i === 0).join('<br>')
}

const OPTIONS = { tightLists: true, hardBreakNodeName: 'hardBreak', strict: false }

/** Serializes one block node (with its children) to markdown, without trailing newline. */
export function serializeBlock(node, parent = null, index = 0) {
  const state = new MdState(nodeSerializers, markSerializers, { ...OPTIONS })
  state.render(node, parent, index)
  return state.out.replace(/\s+$/, '')
}

/** Serializes a slice / fragment of blocks (used for copy as markdown). */
export function serializeFragment(fragment) {
  const pieces = []
  fragment.forEach((node, _o, i) => {
    if (node.isBlock) {
      const s = serializeBlock(node, null, i)
      if (s) pieces.push(s)
    } else {
      pieces.push(node.textContent)
    }
  })
  return pieces.join('\n\n')
}

// Two lists of the same kind separated only by blank lines are read back as a
// single list: an empty HTML comment keeps them apart (as in CommonMark).
function listsWouldMerge(a, b) {
  if (!a || !b) return false
  const bulletish = (n) => n.type.name === 'bulletList' || n.type.name === 'taskList'
  if (bulletish(a) && bulletish(b)) return (a.attrs.bullet || '-') === (b.attrs.bullet || '-')
  if (a.type.name === 'orderedList' && b.type.name === 'orderedList') return (a.attrs.delimiter || '.') === (b.attrs.delimiter || '.')
  return false
}

/**
 * Serializes the whole document. When `meta` (from markdownToDoc) is given,
 * untouched top-level blocks are emitted with their original source.
 * Returns { markdown, blockLines } where blockLines[i] = { index, line } gives
 * the 0-based line where top-level node `index` starts (for scroll sync).
 */
export function docToMarkdownWithMap(doc, meta) {
  const preserve = !!meta
  const idIndex = preserve ? new Map(meta.nodes.map((n, i) => [n, i])) : null
  let jsonIndex = null
  const findOriginal = (node, prev) => {
    if (!preserve) return -1
    const direct = idIndex.get(node)
    if (direct !== undefined) return direct
    if (!jsonIndex) {
      jsonIndex = new Map()
      meta.nodes.forEach((n, i) => {
        const key = JSON.stringify(n.toJSON())
        if (!jsonIndex.has(key)) jsonIndex.set(key, [])
        jsonIndex.get(key).push(i)
      })
    }
    const list = jsonIndex.get(JSON.stringify(node.toJSON()))
    if (!list) return -1
    if (prev >= 0 && list.includes(prev + 1)) return prev + 1
    return list[0]
  }

  let out = ''
  let line = 0
  let prev = -1
  let first = true
  const blockLines = []
  const countNl = (s) => {
    let n = 0
    for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) n++
    return n
  }

  let prevNode = null
  doc.forEach((node, _offset, index) => {
    const orig = findOriginal(node, prev)
    const piece = orig >= 0 ? meta.segments[orig].source : serializeBlock(node, doc, index)
    if (orig < 0 && !piece.trim()) return
    let sep
    if (first) sep = orig === 0 ? meta.leading : ''
    else if (orig >= 0 && prev >= 0 && orig === prev + 1) sep = meta.seps[orig]
    else sep = listsWouldMerge(prevNode, node) ? '\n\n<!-- -->\n\n' : '\n\n'
    out += sep
    line += countNl(sep)
    blockLines.push({ index, line })
    out += piece
    line += countNl(piece)
    prev = orig
    prevNode = node
    first = false
  })
  out += preserve ? meta.trailing : out ? '\n' : ''
  return { markdown: out, blockLines }
}

export function docToMarkdown(doc, meta) {
  return docToMarkdownWithMap(doc, meta).markdown
}
