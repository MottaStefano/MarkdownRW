// Footnote support for the *editor* tokenizer.
// Unlike markdown-it-footnote (used for the preview), definitions stay in place as a
// single `footnote_def` block token holding the raw source, so the editor can keep
// them verbatim, and references become `footnote_ref` tokens (only for labels that
// are actually defined, like GitHub).

const DEF_RE = /^\[\^([^\]\s]+)\]:/
const BLOCK_START_RE = /^(#{1,6}(\s|$)|>|[-*+](\s|$)|\d{1,9}[.)](\s|$)|```|~~~|\$\$|<[A-Za-z!/?]|\|)/
const THEMATIC_RE = /^((\*\s*){3,}|(-\s*){3,}|(_\s*){3,})$/

export function collectFootnoteLabels(src) {
  const labels = new Set()
  const re = /^[ \t]{0,3}\[\^([^\]\s]+)\]:/gm
  let m
  while ((m = re.exec(src))) labels.add(m[1])
  return labels
}

function footnoteDef(state, startLine, endLine, silent) {
  const start = state.bMarks[startLine] + state.tShift[startLine]
  const max = state.eMarks[startLine]
  if (state.sCount[startLine] - state.blkIndent >= 4) return false
  const m = DEF_RE.exec(state.src.slice(start, max))
  if (!m) return false
  if (silent) return true

  let last = startLine
  let nextLine = startLine + 1
  while (nextLine < endLine) {
    if (state.isEmpty(nextLine)) {
      nextLine++
      continue
    }
    if (state.sCount[nextLine] < state.blkIndent) break
    const indent = state.sCount[nextLine] - state.blkIndent
    if (indent >= 4) {
      last = nextLine
      nextLine++
      continue
    }
    // after a blank line only indented content belongs to the footnote
    if (state.isEmpty(nextLine - 1)) break
    const text = state.src.slice(state.bMarks[nextLine] + state.tShift[nextLine], state.eMarks[nextLine])
    if (DEF_RE.test(text) || BLOCK_START_RE.test(text) || THEMATIC_RE.test(text.trim())) break
    last = nextLine // lazy continuation line
    nextLine++
  }

  state.line = last + 1
  const token = state.push('footnote_def', '', 0)
  token.block = true
  token.map = [startLine, state.line]
  token.content = state.getLines(startLine, state.line, state.blkIndent, false)
  token.meta = { label: m[1] }
  return true
}

function footnoteRef(state, silent) {
  const src = state.src
  const start = state.pos
  const max = state.posMax
  if (start + 3 >= max + 1) return false
  if (src.charCodeAt(start) !== 0x5b /* [ */ || src.charCodeAt(start + 1) !== 0x5e /* ^ */) return false
  let pos = start + 2
  while (pos < max) {
    const ch = src.charCodeAt(pos)
    if (ch === 0x20 || ch === 0x0a || ch === 0x09) return false
    if (ch === 0x5d /* ] */) break
    pos++
  }
  if (pos === start + 2 || pos >= max) return false
  const label = src.slice(start + 2, pos)
  const labels = state.env && state.env.footnoteLabels
  if (!labels || !labels.has(label)) return false
  if (!silent) {
    const token = state.push('footnote_ref', '', 0)
    token.meta = { label }
    token.markup = `[^${label}]`
  }
  state.pos = pos + 1
  return true
}

export function footnoteEditorPlugin(md) {
  md.block.ruler.before('reference', 'footnote_def', footnoteDef, {
    alt: ['paragraph', 'reference'],
  })
  md.inline.ruler.before('link', 'footnote_ref', footnoteRef)
}
