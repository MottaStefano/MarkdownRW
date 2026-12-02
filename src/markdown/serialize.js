// ProseMirror (TipTap) document  ->  Markdown text.
//
// Top-level nodes that are still identical to what the parser produced are written
// back with their original source text (byte for byte, including the blank lines
// that separated them). Only edited or new blocks are serialized.
import { MarkdownSerializerState } from 'prosemirror-markdown'
import { Fragment } from '@tiptap/pm/model'
import emojiNames from 'markdown-it-emoji/lib/data/full.mjs'
import { markdownToDoc, matchFrontMatter } from './parse.js'
import { editorMarkdownIt } from './md-editor.js'
import { fingerprint } from './fingerprint.js'

const chr = (code) => String.fromCharCode(code)
const TAIL = 256 // characters of the output kept at hand (see MdState.append)

// Placeholders of emphasis delimiters (Unicode non-characters, never in a text)
const TOKEN_START = chr(0xfdd0)
const TOKEN_END = chr(0xfdd1)
const TOKEN_RE = new RegExp(TOKEN_START + '([oc])([esd])([*_~])' + TOKEN_END, 'g')
const TOKEN_CHARS = new RegExp('[' + TOKEN_START + TOKEN_END + ']', 'g')

// Invisible spaces written as entities
const SPACE_ENTITIES = { [chr(0xa0)]: '&nbsp;', [chr(0x2002)]: '&ensp;', [chr(0x2003)]: '&emsp;', [chr(0x2009)]: '&thinsp;' }
const SPACE_RE = new RegExp('[' + Object.keys(SPACE_ENTITIES).join('') + ']', 'g')

const ALNUM = /[A-Za-z0-9]/
// Placeholders of the brackets of a pandoc citation (see citationBrackets)
const CITE_OPEN = chr(0xfdd2)
const CITE_CLOSE = chr(0xfdd3)
const CITE_RE = new RegExp('[' + CITE_OPEN + CITE_CLOSE + ']', 'g')
const unplaceCitation = (c) => (c === CITE_OPEN ? '[' : ']')
const CITATION_KEY = /(?:^|[\s;-])@[\p{L}\p{N}_]/u
// what CommonMark accepts as <address@example.com>
const EMAIL_AUTOLINK =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$/

class MdState extends MarkdownSerializerState {
  constructor(nodes, marks, options) {
    super(nodes, marks, options)
    this.lineStart = false // true right after a soft/hard line break
    this.inTable = false
    this.tail = '' // the last characters of `out` (see append)
  }

  // Everything is written through append(): it keeps a copy of the last
  // characters, so that looking at the end of the output ("is this the start
  // of a line?") does not read the whole text written so far. Reading a string
  // that has just been appended to costs its full length: once per line, on a
  // paragraph of 100 000 lines, it took minutes.
  append(str) {
    if (!str) return
    this.out += str
    this.tail = str.length >= TAIL ? str.slice(-TAIL) : (this.tail + str).slice(-TAIL)
  }

  /** Replaces the whole output (rare: reads it all). */
  setOut(str) {
    this.out = str
    this.tail = str.slice(-TAIL)
  }

  atBlank() {
    return this.out.length === 0 || this.tail.charCodeAt(this.tail.length - 1) === 10
  }


  // The methods of the base class that write, on top of append()
  flushClose(size = 2) {
    if (!this.closed) return
    if (!this.atBlank()) this.append('\n')
    if (size > 1) {
      const delimMin = this.delim.replace(/\s+$/, '')
      for (let i = 1; i < size; i++) this.append(delimMin + '\n')
    }
    this.closed = null
  }

  write(content) {
    this.flushClose()
    if (this.delim && this.atBlank()) this.append(this.delim)
    if (content) this.append(content)
  }

  ensureNewLine() {
    if (!this.atBlank()) this.append('\n')
  }

  /** Spaces at the end of the current line are removed (not its "> " or its indentation). */
  trimLineEnd() {
    const m = /[ \t]+$/.exec(this.tail)
    if (!m) return
    const nl = this.tail.lastIndexOf('\n')
    const line = this.tail.slice(nl + 1, m.index)
    const longLine = nl < 0 && this.out.length > this.tail.length
    if (!longLine && (!line || /^[> \t]*$/.test(line))) return
    this.setOut(this.out.slice(0, this.out.length - m[0].length))
  }

  text(text, escape = true) {
    if (this.inTable && !escape && text) text = text.replace(/\|/g, '\\|')
    // a line break inside `code` is read as a space
    if (!escape && text) text = text.replace(/\u0002/g, ' ')
    // line breaks inside a text node are characters, not new lines (see renderInline)
    if (escape && text && /[\n\r]/.test(text)) text = text.replace(/\r\n?|\n/g, '\u0002')
    if (this.lineStart && text) {
      if (!escape) {
        this.lineStart = false
      } else {
        const prev = this.atBlockStart
        const before = this.out.length
        this.atBlockStart = true
        this.writeLines(text, escape)
        this.atBlockStart = prev
        // spaces at the start of a line are dropped: the line has not started yet
        if (this.out.length > before) this.lineStart = false
        return
      }
    }
    this.writeLines(text, escape)
  }

  // What the base class does in text(), without its searches over all the
  // text written so far (far too slow for a paragraph of thousands of lines).
  writeLines(text, escape) {
    const lines = text.split('\n')
    for (let i = 0; i < lines.length; i++) {
      this.write()
      // "!" before a link would make it an image
      if (!escape && lines[i][0] === '[' && this.tail.endsWith('!') && !this.tail.endsWith('\\!')) {
        this.setOut(this.out.slice(0, -1) + '\\!')
      }
      this.append(escape ? this.esc(lines[i], this.atBlockStart) : lines[i])
      if (i !== lines.length - 1) this.append('\n')
    }
  }

  // One "$" in a paragraph is text ("costa 5$"). Two can be read as the ends of
  // a formula, also when they are in different pieces of text or next to a
  // real formula: then all of them are escaped.
  // (a "$" inside `code`, in an address or in a formula cannot be escaped, but
  // it can end a formula that a "$" of the text would start)
  renderInline(parent, fromBlockStart = true) {
    const count = (s) => (String(s || '').match(/\$/g) || []).length
    let plain = 0
    let other = 0
    let lineBreaks = false
    parent.forEach((child) => {
      if (child.isText) {
        if (/[\n\r]/.test(child.text)) lineBreaks = true
        if (child.marks.some((m) => m.type.name === 'code')) other += count(child.text)
        else plain += count(child.text)
      } else if (child.type.name === 'mathInline') other++
      else if (child.type.name === 'htmlInline') other += count(child.attrs.html)
      else if (child.type.name === 'image') {
        plain += count(child.attrs.alt)
        other += count(child.attrs.src) + count(child.attrs.title)
      }
      for (const m of child.marks) if (m.type.name === 'link') other += count(m.attrs.href) + count(m.attrs.title)
    })
    // Two adjustments before writing:
    //  - line breaks inside a text node (from "&#10;", or code turned into a
    //    paragraph) are characters, not new lines: they get a placeholder;
    //  - a line break carries a mark only when the mark goes on at both sides:
    //    emphasis must not start or end at the end of a line ("<sub>" alone on
    //    a line would even be read as an HTML block).
    const isBreak = (n) => n.type.name === 'softBreak' || n.type.name === 'hardBreak'
    const across = (index, dir) => {
      for (let k = index + dir; k >= 0 && k < parent.childCount; k += dir) if (!isBreak(parent.child(k))) return parent.child(k)
      return null
    }
    let changed = false
    const kids = []
    parent.forEach((child, _offset, index) => {
      let node = child
      if (child.isText && lineBreaks && /[\n\r]/.test(child.text)) node = child.withText(child.text.replace(/\r\n?|\n/g, '\u0002'))
      else if (isBreak(child) && child.marks.length) {
        const before = across(index, -1)
        const after = across(index, 1)
        const marks = child.marks.filter((m) => before && after && m.isInSet(before.marks) && m.isInSet(after.marks))
        if (marks.length !== child.marks.length) node = child.mark(marks)
      }
      if (node !== child) changed = true
      kids.push(node)
    })
    if (changed && !parent.type.spec.code) parent = parent.copy(Fragment.fromArray(kids))

    const prev = this.escapeDollars
    this.escapeDollars = plain >= 1 && plain + other >= 2
    this.writeInline(parent, fromBlockStart)
    this.escapeDollars = prev
  }

  // The inline content of a block, mark by mark. Like the base class, with
  // these differences: the marks that are already open stay open whenever the
  // next piece of text has them too, whatever their order (they are all
  // "mixable": the only one that is not, `code`, is written around its text);
  // the spaces at the ends of marked text are found on the whole text, not on
  // its first line.
  writeInline(parent, fromBlockStart) {
    this.atBlockStart = fromBlockStart
    const active = []
    let trailing = ''
    const spec = (mark) => this.getMark(mark.type.name)
    const progress = (node, index) => {
      let marks = node ? node.marks : []
      const inner = marks.length ? marks[marks.length - 1] : null
      const noEsc = !!inner && spec(inner).escape === false
      let outer = noEsc ? marks.slice(0, -1) : marks.slice()

      // open marks that go on, in the order they were opened, then the new ones
      const ordered = []
      for (const a of active) {
        const k = outer.findIndex((m) => m.eq(a))
        if (k < 0) break
        ordered.push(outer[k])
        outer.splice(k, 1)
      }
      let keep = ordered.length
      outer = ordered.concat(outer)

      let leading = trailing
      trailing = ''
      // white space at the ends of marked text goes outside the marks
      if (node && node.isText && marks.length > keep && spec(marks[marks.length - 1]).expelEnclosingWhitespace) {
        const m = /^(\s*)([\s\S]*)$/.exec(node.text)
        if (m[1]) {
          leading += m[1]
          node = m[2] ? node.withText(m[2]) : null
        }
      }
      if (node && node.isText && marks.length) {
        for (let i = marks.length - 1; i >= 0; i--) {
          if (!spec(marks[i]).expelEnclosingWhitespace) break
          if (!this.isMarkAhead(parent, index + 1, marks[i])) {
            const m = /^([\s\S]*?)(\s*)$/.exec(node.text)
            if (m[2]) {
              trailing = m[2]
              node = m[1] ? node.withText(m[1]) : null
            }
            break
          }
        }
      }
      // (only spaces: nothing to open or close for them)
      if (!node && index < parent.childCount) {
        if (leading) this.text(leading)
        return
      }

      while (active.length > keep) this.text(this.markString(active.pop(), false, parent, index), false)
      if (leading) this.text(leading)
      if (!node) return
      while (active.length < outer.length) {
        const add = outer[active.length]
        active.push(add)
        this.text(this.markString(add, true, parent, index), false)
        this.atBlockStart = false
      }
      if (noEsc && node.isText) {
        this.text(this.markString(inner, true, parent, index) + node.text + this.markString(inner, false, parent, index + 1), false)
      } else {
        this.render(node, parent, index)
      }
      this.atBlockStart = false
    }
    parent.forEach((node, _offset, index) => progress(node, index))
    progress(null, parent.childCount)
    this.atBlockStart = false
  }

  esc(str, startOfLine = false) {
    str = str.replace(TOKEN_CHARS, '')
    if (startOfLine) str = str.replace(/^[ \t]+/, '')
    // "_" is literal only between two letters or digits (snake_case). The base
    // class also keeps it next to another "_": "__init__" would become emphasis.
    str = str.replace(/_/g, (m, i) => (i > 0 && i + 1 < str.length && ALNUM.test(str[i - 1]) && ALNUM.test(str[i + 1]) ? m : '\u0003'))
    str = super.esc(str, startOfLine)
    str = str.replace(/\u0003/g, '\\_')
    // the brackets of a citation (see citationBrackets) are written as they are
    str = str.replace(CITE_RE, unplaceCitation)
    // ":smile:" typed as text is not an emoji
    str = str.replace(/:(?=([A-Za-z0-9_+-]+):)/g, (m, name) => (Object.hasOwn(emojiNames, name) ? '\\:' : m))
    // Inside the text of a link or the description of an image an address is
    // not a link of its own, but the parser looks for one all the same and can
    // take the closing bracket into it: "https\://" is not an address for it.
    if (this.inLinkText) str = str.replace(/([A-Za-z][A-Za-z0-9+.-]*):(?=\/\/)/g, '$1\\:')
    if (startOfLine) {
      str = str
        .replace(/^(\d{1,9})([.)])(?=[ \t]|$)/, '$1\\$2') // "2024." / "1)" would start a list
        .replace(/^\+(?=[ \t]|$)/, '\\+') // "+" alone or followed by a tab
        .replace(/^\+\+\+([ \t]*)$/, '\\+++$1') // fence of a TOML front matter
        .replace(/^(=+)(\s*)$/, '\\$1$2') // would underline a setext heading
    }
    // inline HTML / autolinks, entities, math delimiters, table pipes
    // (also at the end: with what follows it could be read as <tag> or <address>)
    str = str.replace(/<(?=[A-Za-z/!?]|$)/g, '\\<')
    str = str.replace(/&(?=#?[A-Za-z0-9]+;)/g, '\\&')
    if (this.escapeDollars) str = str.replace(/\$/g, '\\$')
    if (this.inTable) str = str.replace(/\|/g, '\\|')
    // invisible spaces are written as entities: they stay visible in the source
    // and are not lost when they are the only content of a paragraph
    str = str.replace(SPACE_RE, (c) => SPACE_ENTITIES[c])
    return str.replace(/\u0002/g, '&#10;').replace(/\u0001/g, '&#13;')
  }
}

// ---------------------------------------------------------------- emphasis delimiters
//
// *, ** and ~~ only work where the "flanking" rules of CommonMark allow them:
// "Bussi*<sup>†</sup>*" or "**18.42***†*" are not read back as emphasis.
// The mark serializers therefore write placeholders. When the block is complete
// every pair gets its own character (the one of the source, or *), else the
// other one (_ / *), else the HTML tag (<em>, <strong>, <del>): the first that
// is read back correctly in that position.

const EMPHASIS_TAG = { e: 'em', s: 'strong', d: 'del' }

function emphasisMark(kind) {
  const write = (state, mark, open) => {
    const tag = mark.attrs.html || (state.options.htmlEmphasis ? EMPHASIS_TAG[kind] : null)
    if (tag) return (open ? '<' : '</') + tag + '>'
    const ch = kind === 'd' ? '~' : mark.attrs.markup === '_' ? '_' : '*'
    return TOKEN_START + (open ? 'o' : 'c') + kind + ch + TOKEN_END
  }
  return {
    open: (state, mark) => write(state, mark, true),
    close: (state, mark) => write(state, mark, false),
    mixable: true,
    expelEnclosingWhitespace: true,
  }
}

// Same classification as the parser (markdown-it): Unicode white space,
// punctuation and symbols; the ends of the text count as white space.
function charClass(codePoint) {
  if (codePoint === undefined) return 'space'
  const c = codePoint
  if ((c >= 0x2000 && c <= 0x200a) || (c >= 9 && c <= 13) || c === 0x20 || c === 0xa0 || c === 0x1680 || c === 0x202f || c === 0x205f || c === 0x3000) {
    return 'space'
  }
  return /[\p{P}\p{S}]/u.test(String.fromCodePoint(c)) ? 'punct' : 'other'
}

function lastCodePoint(s) {
  if (!s) return undefined
  const c = s.charCodeAt(s.length - 1)
  if ((c & 0xfc00) === 0xdc00 && s.length > 1) return s.codePointAt(s.length - 2)
  return c
}

// "_foo _" is not emphasis: spaces just before a closing delimiter move after it
// (they stay inside when the emphasis goes on in the next node, but that node
// may have closed it to open another mark).
function moveSpacesOutside(items) {
  // …text␠* → …text*␠   (also a line end with the "> " or the indentation of the next line)
  for (let i = 1; i < items.length; i++) {
    const it = items[i]
    const prev = items[i - 1]
    if (typeof it === 'string' || it.open || typeof prev !== 'string') continue
    const m = /(?:[ \t]*\n[> \t]*|[ \t]+)$/.exec(prev)
    if (!m) continue
    const rest = prev.slice(0, m.index)
    // not the indentation or the "> " at the start of a line; not after a hard break
    if (!rest || /(^|\n)[> \t]*$/.test(rest) || (m[0].includes('\n') && rest.endsWith('\\'))) continue
    let j = i
    while (j + 1 < items.length && typeof items[j + 1] !== 'string' && !items[j + 1].open) j++
    items[i - 1] = rest
    // (spaces at the end of a line are dropped: two of them would be a hard line break)
    if (j + 1 >= items.length) continue
    if (typeof items[j + 1] !== 'string') items.splice(j + 1, 0, m[0])
    else if (m[0].includes('\n') || !items[j + 1].startsWith('\n')) items[j + 1] = m[0] + items[j + 1]
  }
  // *␠text → ␠*text   (a delimiter followed by a space or a line end opens nothing)
  for (let i = items.length - 2; i >= 0; i--) {
    const it = items[i]
    const next = items[i + 1]
    if (typeof it === 'string' || !it.open || typeof next !== 'string') continue
    const m = /^(?:[ \t]*\n[> \t]*|[ \t]+)/.exec(next)
    if (!m || m[0].length === next.length) continue
    let j = i
    while (j > 0 && typeof items[j - 1] !== 'string' && items[j - 1].open) j--
    items[i + 1] = next.slice(m[0].length)
    if (j > 0 && typeof items[j - 1] === 'string') items[j - 1] += m[0]
    else if (j > 0 || m[0].includes('\n')) items.splice(j, 0, m[0])
  }
}

// <sup></sup>: a mark around something that wrote nothing
// (not "\<sup></sup>": there the first tag is text with an escaped "<")
const EMPTY_TAGS = /(?<!\\)<(sup|sub|ins|u|mark)><\/\1>/g

function resolveEmphasis(src) {
  if (src.indexOf('></') >= 0) src = src.replace(EMPTY_TAGS, '')
  if (src.indexOf(TOKEN_START) < 0) return src
  // text pieces and delimiter tokens, in order
  const items = []
  let last = 0
  let m
  TOKEN_RE.lastIndex = 0
  while ((m = TOKEN_RE.exec(src))) {
    if (m.index > last) items.push(src.slice(last, m.index))
    items.push({ open: m[1] === 'o', kind: m[2], pref: m[3], pair: null })
    last = TOKEN_RE.lastIndex
  }
  if (last < src.length) items.push(src.slice(last))
  moveSpacesOutside(items)

  // pair every opening delimiter with its closing one (mode 0: own character,
  // 1: the other character, 2: HTML tag)
  const stacks = { e: [], s: [], d: [] }
  let pairs = 0
  for (const it of items) {
    if (typeof it === 'string') continue
    if (it.open) {
      stacks[it.kind].push(it)
    } else {
      const o = stacks[it.kind].pop()
      it.pair = { kind: it.kind, pref: o ? o.pref : it.pref, mode: o ? 0 : 2 }
      if (o) o.pair = it.pair
      pairs++
    }
  }
  for (const k of Object.keys(stacks)) for (const o of stacks[k]) o.pair = { kind: o.kind, pref: o.pref, mode: 2 }

  // emphasis around nothing (a line break that is not written, an empty
  // formula) would leave "****" in the text
  for (let i = 0; i + 1 < items.length; ) {
    const a = items[i]
    const blank = typeof items[i + 1] === 'string' && !items[i + 1].trim() ? 1 : 0
    const b = items[i + 1 + blank]
    if (typeof a !== 'string' && a.open && b && typeof b !== 'string' && !b.open && a.pair === b.pair) {
      items.splice(i + 1 + blank, 1)
      items.splice(i, 1)
      i = Math.max(0, i - 1)
    } else i++
  }

  const marker = (p) => (p.mode === 2 ? '' : p.kind === 'd' ? '~' : p.mode === 0 ? p.pref : p.pref === '*' ? '_' : '*')
  const textOf = (it) => {
    if (typeof it === 'string') return it
    const ch = marker(it.pair)
    if (!ch) return (it.open ? '<' : '</') + EMPHASIS_TAG[it.pair.kind] + '>'
    return it.pair.kind === 'e' ? ch : ch + ch
  }

  for (let guard = 0; guard < 2 * pairs + 3; guard++) {
    let changed = false
    const bump = (p) => {
      if (p.mode < 2) {
        p.mode = p.kind === 'd' ? 2 : p.mode + 1
        changed = true
      }
    }
    const openNow = [] // the emphasis open at this point of the text
    const track = (tok) => {
      if (tok.open) openNow.push(tok.pair)
      else if (openNow.includes(tok.pair)) openNow.splice(openNow.indexOf(tok.pair), 1)
    }
    for (let i = 0; i < items.length; ) {
      const it = items[i]
      const ch = typeof it === 'string' ? '' : marker(it.pair)
      if (!ch) {
        if (typeof it !== 'string') track(it)
        i++
        continue
      }
      // a run of delimiters written with the same character
      let j = i
      while (j + 1 < items.length && typeof items[j + 1] !== 'string' && marker(items[j + 1].pair) === ch) j++
      const run = items.slice(i, j + 1)
      const before = charClass(i > 0 ? lastCodePoint(textOf(items[i - 1])) : undefined)
      const after = charClass(j + 1 < items.length ? textOf(items[j + 1]).codePointAt(0) : undefined)
      const left = after !== 'space' && (after !== 'punct' || before !== 'other')
      const right = before !== 'space' && (before !== 'punct' || after !== 'other')
      const canOpen = left && (ch !== '_' || !right || before === 'punct')
      const canClose = right && (ch !== '_' || !left || after === 'punct')
      // "**a***b*": a run that closes one emphasis and opens another is ambiguous
      let closed = false
      let mixed = false
      for (const tok of run) {
        if (!tok.open) closed = true
        else if (closed) {
          bump(tok.pair)
          mixed = true
        }
      }
      if (!mixed) {
        for (const tok of run) if (tok.open ? !canOpen : !canClose) bump(tok.pair)
        // "**a*<br>*b**": the second "*" could also close: it would be read as
        // the end of the bold that is still open, not as the start of italic
        if (canClose && openNow.some((p) => marker(p) === ch)) {
          for (const tok of run) if (tok.open) bump(tok.pair)
        }
      }
      run.forEach(track)
      i = j + 1
    }
    if (!changed) break
  }
  return items.map(textOf).join('')
}

// ---------------------------------------------------------------- helpers

// Link and image addresses are written as they are: the parser undoes
// backslash escapes and entities, so "\" and "&name;" are escaped.
function formatUrl(href) {
  href = (href || '').replace(/\r?\n/g, '%0A').replace(/&(?=#?[A-Za-z0-9]+;)/g, '\\&')
  // spaces need the <…> form (a Windows path, a file name with spaces)
  if (/[\s<>]/.test(href)) return '<' + href.replace(/[<>\\]/g, '\\$&') + '>'
  return href.replace(/[()\\]/g, '\\$&')
}

function formatTitle(title) {
  if (!title) return ''
  return ` "${title.replace(/["\\]/g, '\\$&').replace(/&(?=#?[A-Za-z0-9]+;)/g, '\\&').replace(/\n{2,}/g, '\n')}"`
}

// `code`: longer fences when the text contains backticks. One space is added
// on both sides when the parser would otherwise strip one (text that begins
// and ends with a space) or read a backtick of the text as part of the fence.
function backticksFor(node, side) {
  const ticks = /`+/g
  let m
  let len = 0
  const text = node.isText ? node.text : ''
  while ((m = ticks.exec(text))) len = Math.max(len, m[0].length)
  // ("only spaces" means the space character: a non-breaking space is text)
  const pad = len > 0 || (text.startsWith(' ') && text.endsWith(' ') && /[^ ]/.test(text))
  let result = pad && side > 0 ? ' `' : '`'
  for (let i = 0; i < len; i++) result += '`'
  if (pad && side < 0) result += ' '
  return result
}

function autolinkKind(mark, parent, index, strict) {
  if (mark.attrs.title) return null
  const href = mark.attrs.href || ''
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href)) return null
  const content = parent.child(index)
  if (!content.isText || content.marks.length !== 1 || content.marks[0] !== mark) return null
  if (index + 1 < parent.childCount && mark.isInSet(parent.child(index + 1).marks)) return null
  const text = content.text
  const auto = mark.attrs.auto
  // links typed/pasted as plain URLs are written as bare URLs (GitHub autolinks them)
  const canBeBare = () => bareSafe(text) && (!strict || bareBoundaries(parent, index))
  const bareOk = auto !== 'autolink' && /^(https?:\/\/|mailto:)[^\s<>]*[A-Za-z0-9/#=_-]$/.test(href) && canBeBare()
  // <…> is a valid autolink only for a 2-32 letter scheme and no spaces (not "D:/file.md")
  const angleOk = /^[a-zA-Z][a-zA-Z0-9+.-]{1,31}:[^\s<>]*$/.test(href)
  if (text === href) return bareOk ? 'bare' : angleOk ? 'angle' : null
  if ('mailto:' + text === href && /^[^\s<>@]+@[^\s<>@]+$/.test(text)) {
    if (auto === 'linkify' && canBeBare()) return 'bare'
    return EMAIL_AUTOLINK.test(text) ? 'angle' : null
  }
  if (auto === 'linkify' && ('http://' + text === href || 'https://' + text === href)) return canBeBare() ? 'bare' : null
  return null
}

// A bare URL is written without escaping: it must not contain anything that
// markdown would read as formatting…
function bareSafe(text) {
  if (/[*`[\]\\$|]|~~/.test(text)) return false
  for (let i = text.indexOf('_'); i >= 0; i = text.indexOf('_', i + 1)) {
    if (i === 0 || i === text.length - 1 || !ALNUM.test(text[i - 1]) || !ALNUM.test(text[i + 1])) return false
  }
  return true
}

// …and what is written around it must not be read as part of the URL
// ("https://x.y\]" would include the backslash of the escaped bracket). This is
// checked only when the plain form was not read back correctly: next to other
// text, a bare address is usually what the source had.
function bareBoundaries(parent, index) {
  const prev = index > 0 ? parent.child(index - 1) : null
  const next = index + 1 < parent.childCount ? parent.child(index + 1) : null
  const isSoftBreak = (n) => n.type.name === 'softBreak'
  // (plain spaces only: a non-breaking space is written "&nbsp;", which an
  // address would take in)
  if (prev && !isSoftBreak(prev) && !(prev.isText && /[ \t\n(]$/.test(prev.text))) return false
  if (next && !isSoftBreak(next) && !(next.isText && /^[.,;:!?)]*([ \t\n]|$)/.test(next.text))) return false
  return true
}

// Text that contains a web address ("see http://x.y/a_b*"): the parser reads
// the address from the raw source, backslashes included, so it is written
// apart from the rest: bare when nothing around it or in it needs escaping,
// else as <address> (it is a link on GitHub in both cases).
const SCHEME_BEFORE = /(?:^|[^a-z0-9.+-])([a-z][a-z0-9.+-]*)$/i

// The addresses the parser would find in a text: [start, end] pairs
// (same search as its "linkify" rule: a known scheme before "://").
function findAddresses(text) {
  const out = []
  let linkify = null
  let from = 0
  for (let at = text.indexOf('://'); at >= 0; at = text.indexOf('://', at + 3)) {
    if (at < from) continue
    const scheme = SCHEME_BEFORE.exec(text.slice(from, at))
    if (!scheme) continue
    const start = at - scheme[1].length
    let match = null
    try {
      linkify = linkify || editorMarkdownIt().linkify
      match = linkify.matchAtStart(text.slice(start))
    } catch {
      match = null
    }
    if (!match || match.lastIndex <= scheme[1].length + 3) continue
    let end = start + match.lastIndex
    while (end > start && text[end - 1] === '*') end--
    out.push([start, end])
    from = end
  }
  return out
}

// Escapes a text that may contain addresses; `startOfLine` as for esc().
// `endsBlock`: nothing is written after this text (no closing delimiter, no
// other node): an address at its very end is then followed by the end of the line.
function escapeText(state, text, startOfLine, endsBlock = false) {
  const special = (s) => s.replace(/\n/g, '\u0002').replace(/\r/g, '\u0001')
  const addresses = text.indexOf('://') < 0 ? [] : findAddresses(text)
  if (!addresses.length) return state.esc(special(text), startOfLine)
  const strict = !!state.options.strictLinks
  let out = ''
  let pos = 0
  for (const [start, end] of addresses) {
    if (start > pos) out += state.esc(special(text.slice(pos, start)), startOfLine && !out)
    const url = text.slice(start, end)
    const after = text.slice(end)
    // what follows the address must not be read as part of it: white space, or
    // punctuation and then white space ("…/x_y." at the end of a sentence)
    const free = /^[.,;:!?)]*[ \t\n]/.test(after) || (endsBlock && /^[.,;:!?)]*$/.test(after))
    const plain = !strict && free && bareSafe(url)
    if (plain && state.options.report) state.options.report.bare = true
    const written = plain || /[\s<>]/.test(url) ? url : '<' + url + '>'
    out += state.inTable ? written.replace(/\|/g, '\\|') : written
    pos = end
  }
  if (pos < text.length) out += state.esc(special(text.slice(pos)), startOfLine && !out)
  return out
}

// Citations of pandoc and Quarto ("[@Smith_2020]", "[see @a; @b, p. 3]", also
// over two lines of the file) are written as they are: "\[@Smith_2020\]" would
// no longer be a citation. Their brackets stay escaped only where they could
// make a link: followed by "(" or "[" (a link, a footnote), or by ":" at the
// start of a line (a link definition). Found once per paragraph: for each text
// of the paragraph, the positions of its brackets that are those of a citation.
const citationCache = new WeakMap()

function citationBrackets(parent) {
  let map = citationCache.get(parent)
  if (map) return map
  map = new Map()
  citationCache.set(parent, map)
  // the paragraph on one line: what is not plain text stands for what it writes
  let flat = ''
  const owners = [] // for each character of `flat`: [index of the text, offset in it], or null
  parent.forEach((child, _offset, index) => {
    if (child.isText) {
      const code = child.marks.some((m) => m.type.name === 'code')
      const link = child.marks.some((m) => m.type.name === 'link')
      if (!code && !link) {
        flat += child.text
        for (let k = 0; k < child.text.length; k++) owners.push([index, k])
      } else {
        flat += (link ? '[' : 'x') + 'x'.repeat(child.text.length - 1)
        for (let k = 0; k < child.text.length; k++) owners.push(null)
      }
      return
    }
    const name = child.type.name
    flat += name === 'softBreak' ? '\n' : name === 'footnoteRef' ? '[' : name === 'image' ? '!' : '￼'
    owners.push(null)
  })
  if (flat.indexOf('@') < 0) return map
  const add = ([index, k]) => {
    if (!map.has(index)) map.set(index, new Set())
    map.get(index).add(k)
  }
  const pair = /\[([^[\]￼]*?)\]/g
  let m
  while ((m = pair.exec(flat))) {
    const open = m.index
    const close = open + m[0].length - 1
    if (!CITATION_KEY.test(m[1].replace(/\n/g, ' '))) continue
    const next = flat[close + 1]
    if (next === '(' || next === '[') continue
    if (next === ':' && (open === 0 || flat[open - 1] === '\n')) continue
    if (!owners[open] || !owners[close]) continue
    add(owners[open])
    add(owners[close])
  }
  return map
}

function writeText(state, node, parent, index) {
  let text = node.text
  const cite = parent ? citationBrackets(parent).get(index) : null
  if (cite) {
    let marked = ''
    for (let k = 0; k < text.length; k++) marked += cite.has(k) ? (text[k] === '[' ? CITE_OPEN : CITE_CLOSE) : text[k]
    text = marked
  }
  if (text.indexOf('://') < 0) {
    state.text(text)
    return
  }
  const endsBlock = !node.marks.length && !!parent && index === parent.childCount - 1
  // (a bracket inside an address is written raw, as the address is)
  const out = escapeText(state, text, state.atBlockStart || state.lineStart, endsBlock).replace(CITE_RE, unplaceCitation)
  if (!out) return
  // already escaped: written as it is (not through text(), which escapes again)
  state.lineStart = false
  state.write(out)
}

// Marks written as HTML tags nest in any order ("mixable"): a tag that is
// already open stays open when another mark starts or ends inside it.
function htmlPair(tag) {
  return { open: `<${tag}>`, close: `</${tag}>`, mixable: true }
}

// ---------------------------------------------------------------- serializers

const markSerializers = {
  italic: emphasisMark('e'),
  bold: emphasisMark('s'),
  strike: emphasisMark('d'),
  underline: {
    open: (_s, mark) => `<${mark.attrs.tag || 'ins'}>`,
    close: (_s, mark) => `</${mark.attrs.tag || 'ins'}>`,
    mixable: true,
    expelEnclosingWhitespace: true,
  },
  superscript: htmlPair('sup'),
  subscript: htmlPair('sub'),
  highlight: htmlPair('mark'),
  htmlMark: {
    open: (_s, mark) => mark.attrs.open || `<${mark.attrs.tag}>`,
    close: (_s, mark) => `</${mark.attrs.tag}>`,
    mixable: true,
  },
  link: {
    open(state, mark, parent, index) {
      const kind = autolinkKind(mark, parent, index, !!state.options.strictLinks)
      state.inAutolink = kind || undefined
      state.inLinkText = !kind
      if (kind === 'bare' && state.options.report) state.options.report.bare = true
      return kind === 'bare' ? '' : kind === 'angle' ? '<' : '['
    },
    close(state, mark) {
      const kind = state.inAutolink
      state.inAutolink = undefined
      state.inLinkText = false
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
    const start = state.out.length
    state.renderInline(node, false)
    // "#" at the end of the title (alone or after a space) would be read as the
    // optional closing sequence of the heading
    if (state.out.length > start && /#[ \t]*$/.test(state.tail)) {
      const title = state.out.slice(start)
      const fixed = title.replace(/(^| )(#+)([ \t]*)$/, '$1\\$2$3')
      if (fixed !== title) state.setOut(state.out.slice(0, start) + fixed)
    }
    state.closeBlock(node)
  },
  blockquote(state, node) {
    state.wrapBlock('> ', null, node, () => {
      if (node.attrs.alert) {
        state.write('[!' + node.attrs.alert.toUpperCase() + ']')
        // the text of the alert goes on the next line; anything else (a rule, a
        // list, a heading…) after an empty line, or "[!NOTE]" would become a
        // heading or the first line of that block
        const first = node.firstChild
        if (first && first.type.name === 'paragraph' && !isBlankParagraph(first)) state.ensureNewLine()
        else state.closeBlock(node)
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
  bulletList(state, node, parent, index) {
    separateLists(state, node, parent, index)
    const bullet = node.attrs.bullet || '-'
    state.renderList(node, '  ', () => bullet + ' ')
  },
  taskList(state, node, parent, index) {
    separateLists(state, node, parent, index)
    const bullet = node.attrs.bullet || '-'
    state.renderList(node, '  ', () => bullet + ' ')
  },
  orderedList(state, node, parent, index) {
    separateLists(state, node, parent, index)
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
    // the description is read as markdown: its special characters are escaped
    // (the pipes of a table cell are escaped once, by text())
    const inTable = state.inTable
    const inLinkText = state.inLinkText
    state.inTable = false
    state.inLinkText = true
    const alt = state.esc((node.attrs.alt || '').replace(/\s*\n\s*/g, ' ').trim(), false)
    state.inTable = inTable
    state.inLinkText = inLinkText
    state.text('![' + alt + '](' + formatUrl(node.attrs.src) + formatTitle(node.attrs.title) + ')', false)
  },
  hardBreak(state, node, parent, index) {
    // tables and ATX headings are single-line: use the HTML line break
    if (state.inTable || parent.type.name === 'heading') {
      state.write(node.attrs.html || '<br>')
      return
    }
    // "<br>" as written in the source, but not as the first thing of a block:
    // alone on the first line it would be read as an HTML block
    let first = true
    for (let i = 0; i < index; i++) {
      const before = parent.child(i)
      if (!(before.type === node.type || before.type.name === 'softBreak' || (before.isText && !/[^ \t\n\r]/.test(before.text)))) first = false
    }
    if (node.attrs.html && !first) {
      state.text(node.attrs.html, false)
      return
    }
    // a line break needs something after it: at the end of a block the
    // backslash would stay there as text
    for (let i = index + 1; i < parent.childCount; i++) {
      const next = parent.child(i)
      // (spaces in `code` are written: they are not "nothing")
      const isCode = next.isText && next.marks.some((m) => m.type.name === 'code')
      const blank = next.type === node.type || next.type.name === 'softBreak' || (next.isText && !isCode && !/[^ \t\n\r]/.test(next.text))
      if (!blank) {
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
    // two spaces before the end of the line would make it a hard line break
    state.trimLineEnd()
    state.write('\n')
    state.lineStart = true
  },
  text(state, node, parent, index) {
    if (state.inAutolink) state.text(node.text, false)
    // (inside the text of a link an address is not a link of its own)
    else if (node.marks.some((m) => m.type.name === 'link')) state.text(node.text)
    else writeText(state, node, parent, index)
  },
  mathInline(state, node, parent, index) {
    let tex = (node.attrs.latex || '').replace(/\n/g, ' ')
    if (!tex.trim()) return // an empty formula cannot be written
    let syntax = node.attrs.syntax || '$'
    if (syntax === '$') {
      tex = tex.trim()
      // $…$ is not read as a formula when a digit follows it ("$x$2"), and ends
      // at the first "$" of the text: the form $`…`$ has no such limits
      const next = index + 1 < parent.childCount ? parent.child(index + 1) : null
      const digitAfter = !!(next && next.isText && /^[0-9]/.test(next.text))
      if (tex.includes('$') || tex.startsWith('`') || tex.endsWith('\\') || digitAfter) syntax = '$`'
    }
    if (syntax === '$`' && tex.includes('`$')) syntax = '$'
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

// In a tight list a block follows the text of its item without a blank line
// (a blank line would make the whole list "loose", with paragraph spacing).
// That is possible only for the blocks that can interrupt a paragraph: a table,
// a rule, a formula or HTML would be read as part of the paragraph (or turn it
// into a heading), and so would a numbered list that does not start from 1.
// A paragraph that writes nothing: empty, or only spaces and line breaks
function isBlankParagraph(node) {
  if (node.type.name !== 'paragraph') return false
  let blank = true
  node.forEach((child) => {
    if (child.isText) {
      if (/[^ \t\n\r]/.test(child.text) || child.marks.some((m) => m.type.name === 'code')) blank = false
    } else if (child.type.name !== 'softBreak' && child.type.name !== 'hardBreak') blank = false
  })
  return blank
}

function followsWithoutBlankLine(prev, child) {
  const p = prev.type.name
  const c = child.type.name
  // after a block that ends on its own line anything can start
  if (p === 'heading' || p === 'horizontalRule' || p === 'codeBlock' || p === 'mathBlock') return true
  // code and headings never continue what is above them
  if (c === 'codeBlock' || c === 'heading') return p === 'paragraph' || p === 'blockquote' || LIST_TYPES.has(p)
  // (a table can follow the text directly, as a quote can: GitHub reads both)
  if (p === 'paragraph' && (c === 'blockquote' || c === 'table')) return true
  // a list after text, or after a list with another marker ("- a" then "* b":
  // with the same marker they would be one list)
  if (LIST_TYPES.has(c) && (p === 'paragraph' || (LIST_TYPES.has(p) && listMarker(prev) !== listMarker(child)))) {
    const itemHasText = !!(child.firstChild && child.firstChild.firstChild && !isBlankParagraph(child.firstChild.firstChild))
    return itemHasText && (c !== 'orderedList' || (child.attrs.start ?? 1) === 1)
  }
  return false
}

function renderItemContent(state, node, parent) {
  const tight = !!(parent && parent.attrs.tight)
  node.forEach((child, _o, i) => {
    if (i > 0) {
      const prev = node.child(i - 1)
      // an item that starts with another block ("- - x", "- # T"): its first
      // paragraph is empty, and after a blank line the block would not be in the item
      // (the first line of a task item is never empty: it holds the "[ ]")
      const emptyStart = i === 1 && isBlankParagraph(prev) && node.type.name !== 'taskItem'
      // (decided here: left alone, a nested list would always follow without a blank line)
      state.flushClose(emptyStart || (tight && followsWithoutBlankLine(prev, child)) ? 1 : 2)
    }
    state.render(child, node, i)
  })
}

// Two lists of the same kind, one after the other inside a quote or a list
// item, would be read back as one list: an empty comment keeps them apart.
function separateLists(state, node, parent, index) {
  if (!parent || parent.type.name === 'doc') return
  // (an empty paragraph between the two writes nothing)
  let k = index - 1
  while (k >= 0 && isBlankParagraph(parent.child(k))) k--
  if (k < 0 || !listsWouldMerge(parent.child(k), node)) return
  state.write('<!-- -->')
  state.closeBlock(parent)
}

function renderCell(parentState, cell) {
  const parts = []
  cell.forEach((block, _o, i) => {
    const sub = new MdState(parentState.nodes, parentState.marks, parentState.options)
    sub.inTable = true
    if (block.isTextblock) sub.renderInline(block, false)
    else sub.render(block, cell, i)
    // delimiters are chosen here: the cell is padded with spaces afterwards
    parts.push(resolveEmphasis(sub.out).replace(/\n+/g, ' ').trim())
  })
  return parts.filter((p, i) => p || i === 0).join('<br>')
}

const OPTIONS = { tightLists: true, hardBreakNodeName: 'hardBreak', strict: false }

// opts.htmlEmphasis: <em>/<strong>/<del> instead of * ** ~~
// opts.strictLinks: bare addresses only between spaces
function renderBlock(node, parent, index, opts = {}) {
  const report = { bare: false }
  const state = new MdState(nodeSerializers, markSerializers, { ...OPTIONS, ...opts, report })
  state.render(node, parent, index)
  return {
    text: resolveEmphasis(state.out).replace(/[ \t\r\n]+$/, ''),
    emphasis: state.out.indexOf(TOKEN_START) >= 0,
    bare: report.bare,
  }
}

/** Serializes one block node (with its children) to markdown, without trailing newline. */
export function serializeBlock(node, parent = null, index = 0) {
  return renderBlock(node, parent, index).text
}

// ---------------------------------------------------------------- self-check

const checked = new WeakMap()
const definitionChecks = new WeakMap()

// Two blocks written one after the other, with a separator: read back as the same two blocks?
function pairReadsBack(a, aText, sep, b, bText) {
  try {
    const labels = []
    for (const n of [a, b]) {
      n.descendants((d) => {
        if (d.type.name === 'footnoteRef') labels.push(d.attrs.label)
      })
    }
    const front = a.type.name === 'mdRaw' && a.attrs.kind === 'frontmatter'
    const { doc } = markdownToDoc(aText + sep + bText + '\n', b.type.schema, { footnoteLabels: labels, fragment: !front })
    const opts = { dropListSeparators: true, ignoreSelfLinks: true }
    return doc.childCount === 2 && fingerprint(doc.child(0), opts) === fingerprint(a, opts) && fingerprint(doc.child(1), opts) === fingerprint(b, opts)
  } catch {
    return false
  }
}

function readsBack(node, text) {
  try {
    const labels = []
    node.descendants((n) => {
      if (n.type.name === 'footnoteRef') labels.push(n.attrs.label)
    })
    const { doc } = markdownToDoc(text + '\n', node.type.schema, { footnoteLabels: labels, fragment: node.type.name !== 'mdRaw' })
    // (an address is read as a link whether it was one or not: what counts is
    // that nothing else is taken into it)
    const opts = { dropListSeparators: true, ignoreSelfLinks: true }
    // (link definitions added after the block, to resolve its links, are more blocks)
    let blocks = 0
    doc.forEach((n) => {
      if (!(n.type.name === 'mdRaw' && n.attrs.kind === 'refdef' && node.type.name !== 'mdRaw')) blocks++
    })
    return blocks === 1 && fingerprint(doc.firstChild, opts) === fingerprint(node, opts)
  } catch {
    return true
  }
}

/**
 * Like serializeBlock, for the top-level blocks of a document. Emphasis and
 * bare addresses have many corner cases in markdown: a block that contains some
 * is read back and, if it is not the same block, written again in a stricter
 * form (addresses as <…> or [text](…), then emphasis as HTML tags) until it is.
 * The result is remembered (nodes never change).
 */
export function serializeBlockChecked(node) {
  const known = checked.get(node)
  if (known !== undefined) return known
  const first = renderBlock(node, null, 0)
  let out = first.text
  if ((first.emphasis || first.bare) && !readsBack(node, out)) {
    const attempts = []
    if (first.bare) attempts.push({ strictLinks: true })
    if (first.emphasis) attempts.push({ htmlEmphasis: true })
    if (first.bare && first.emphasis) attempts.push({ htmlEmphasis: true, strictLinks: true })
    for (const opts of attempts) {
      const safe = renderBlock(node, null, 0, opts).text
      if (readsBack(node, safe)) {
        out = safe
        break
      }
    }
  }
  checked.set(node, out)
  return out
}

/** Serializes a slice / fragment of blocks (used for copy as markdown). */
export function serializeFragment(fragment) {
  const pieces = []
  fragment.forEach((node) => {
    if (node.isBlock) {
      const s = serializeBlockChecked(node)
      if (s) pieces.push(s)
    } else {
      pieces.push(node.textContent)
    }
  })
  return pieces.join('\n\n')
}

// ---------------------------------------------------------------- whole document

const LIST_TYPES = new Set(['bulletList', 'orderedList', 'taskList'])

// Two lists of the same kind separated only by blank lines are read back as a
// single list: an empty HTML comment keeps them apart (as in CommonMark).
function listsWouldMerge(a, b) {
  if (!a || !b) return false
  const ka = listMarker(a)
  return !!ka && ka === listMarker(b)
}

// "-", "*", "+" for bullet and task lists, "." or ")" for numbered ones; also
// for a list kept as protected block (one with normal and task items together)
function listMarker(node) {
  const name = node.type.name
  if (name === 'bulletList' || name === 'taskList') return node.attrs.bullet || '-'
  if (name === 'orderedList') return node.attrs.delimiter || '.'
  if (name === 'mdRaw' && node.attrs.kind === 'unknown') {
    const m = /^ {0,3}(?:([-*+])|\d{1,9}([.)]))(?:[ \t]|\n|$)/.exec(node.attrs.source || '')
    if (m) return m[1] || m[2]
  }
  return null
}

// An indented source (a paragraph with leading spaces, an indented code block)
// placed after a list or a footnote would be read as part of it.
function absorbsIndented(node) {
  return !!node && (LIST_TYPES.has(node.type.name) || (node.type.name === 'mdRaw' && node.attrs.kind === 'footnote'))
}

// A block that the end of the file closed (code fence or comment left open):
// with something after it, it must be closed explicitly.
function closeOpenEnded(node, source) {
  const name = node.type.name
  if (name === 'codeBlock' || name === 'mathBlock') {
    const fresh = serializeBlock(node)
    const lines = source.split('\n')
    const fence = /^\s{0,3}(`{3,}|~{3,}|\$\$)/.exec(lines[0])
    if (!fence) return source // indented code
    const ch = fence[1][0] === '$' ? '\\$\\$' : fence[1][0] + '{' + fence[1].length + ',}'
    const closed = lines.length > 1 && new RegExp('^\\s{0,3}' + ch + '\\s*$').test(lines[lines.length - 1])
    return closed ? source : fresh
  }
  if (name === 'mdRaw' && /^\s{0,3}<!--/.test(source) && !/-->/.test(source.replace(/^\s*<!--/, ''))) return source + '\n-->'
  return source
}

/**
 * Serializes the whole document. When `meta` (from markdownToDoc) is given,
 * untouched top-level blocks are emitted with their original source.
 * Returns { markdown, blockLines } where blockLines[i] = { index, line } gives
 * the 0-based line where top-level node `index` starts (for scroll sync).
 */
export function docToMarkdownWithMap(doc, meta, wantLines = true) {
  const preserve = !!meta
  // (kept with the document: building it at every call is slow on large files)
  const idIndex = preserve ? meta.idIndex || (meta.idIndex = new Map(meta.nodes.map((n, i) => [n, i]))) : null
  const findOriginal = (node, prev) => {
    if (!preserve) return -1
    const direct = idIndex.get(node)
    if (direct !== undefined) return direct
    // a block made again with the same content (after an undo), still in its place
    const next = meta.nodes[prev + 1]
    return next && next.eq(node) ? prev + 1 : -1
  }

  // Reference links ("[text][ref]") of untouched blocks depend on the link
  // definitions: when a definition is changed or removed, the source of such
  // a block is used only if it is still read as that block.
  const isDefinition = (n) => n.type.name === 'mdRaw' && n.attrs.kind === 'refdef'
  let definitions = null
  if (preserve) {
    const now = []
    doc.forEach((n) => isDefinition(n) && now.push(n.attrs.source))
    const then = meta.nodes.filter(isDefinition).map((n) => n.attrs.source)
    if (now.join('\n') !== then.join('\n')) definitions = now.join('\n\n')
  }

  // 1. what to write for every block
  const entries = []
  let prev = -1
  let prevNode = null
  let replacedPrev = false
  doc.forEach((node, _offset, index) => {
    let orig = findOriginal(node, prev)
    if (orig >= 0 && definitions !== null && node.type.name !== 'mdRaw') {
      const source = meta.segments[orig].source
      if (source.indexOf('[') >= 0) {
        let known = definitionChecks.get(node)
        if (!known || known.definitions !== definitions) {
          known = { definitions, ok: readsBack(node, source + '\n\n' + definitions) }
          definitionChecks.set(node, known)
        }
        if (!known.ok) orig = -1
      }
    }
    const first = entries.length === 0
    const inPlace = orig >= 0 && (first ? orig === 0 : prev >= 0 && orig === prev + 1)
    // sources that depend on what comes before are written again in a new position
    if (orig >= 0 && !inPlace && absorbsIndented(prevNode) && /^[ \t]/.test(meta.segments[orig].source)) orig = -1
    const piece = orig >= 0 ? meta.segments[orig].source : serializeBlockChecked(node)
    if (orig < 0 && !piece.trim()) return
    let sep
    if (first) sep = orig === 0 ? meta.leading : ''
    else if (inPlace) sep = meta.seps[orig]
    else sep = listsWouldMerge(prevNode, node) ? '\n\n<!-- -->\n\n' : '\n\n'
    // A block changed where it was (same kind of block, after the same block)
    // keeps the separators it had around it: no blank line between a comment
    // and the paragraph under it, two blank lines… when they are read back the same.
    const k = prev + 1
    const replaces = preserve && orig < 0 && !first && prev >= 0 && k < meta.nodes.length && meta.nodes[k].type === node.type
    const before = entries.length ? entries[entries.length - 1] : null
    if (replaces && meta.seps[k] !== sep && pairReadsBack(before.node, before.piece, meta.seps[k], node, piece)) sep = meta.seps[k]
    if (inPlace && replacedPrev && sep !== '\n\n' && !pairReadsBack(before.node, before.piece, sep, node, piece)) sep = '\n\n'
    entries.push({ index, node, orig, sep, piece })
    replacedPrev = replaces
    prev = replaces ? k : orig
    prevNode = node
  })

  // 2. the last block of the original file, when it is no longer the last one
  if (preserve && meta.segments.length) {
    const lastOrig = meta.segments.length - 1
    entries.forEach((e, k) => {
      if (e.orig === lastOrig && k < entries.length - 1) e.piece = closeOpenEnded(e.node, e.piece)
    })
  }

  const countNl = (s) => {
    let n = 0
    for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) n++
    return n
  }
  const build = () => {
    const parts = []
    let line = 0
    const blockLines = []
    for (const e of entries) {
      parts.push(e.sep, e.piece)
      if (!wantLines) continue
      line += countNl(e.sep)
      blockLines.push({ index: e.index, line })
      // (the lines of an untouched block are known from the file)
      const seg = e.orig >= 0 ? meta.segments[e.orig] : null
      line += seg && e.piece === seg.source ? seg.end - seg.start - 1 : countNl(e.piece)
    }
    let out = parts.join('')
    out += preserve ? meta.trailing : out ? '\n' : ''
    return { markdown: out, blockLines }
  }
  let result = build()

  // 3. a horizontal rule "---" on the first line, with another "---" further
  //    down, would be read as a YAML front matter: "***" is the same rule
  const top = entries[0]
  if (top && top.node.type.name === 'horizontalRule' && !top.sep && /^-{3}[ \t]*$/.test(top.piece) && matchFrontMatter(result.markdown)) {
    top.piece = '***'
    result = build()
  }
  return result
}

export function docToMarkdown(doc, meta) {
  return docToMarkdownWithMap(doc, meta, false).markdown
}
