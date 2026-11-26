// GitHub-compatible math syntax for markdown-it.
//   inline:  $...$   $`...`$   $$...$$ (inside a paragraph)
//   block:   $$ ... $$ on their own lines (``` math fences are handled as fences)
// Produces tokens:
//   math_inline  (content = TeX, markup = '$' | '$`' | '$$')
//   math_block   (content = TeX, markup = '$$', map = [start, end])

const DOLLAR = 0x24
const BACKTICK = 0x60
const BACKSLASH = 0x5c

function isSpace(code) {
  return code === 0x20 || code === 0x09 || code === 0x0a || code === 0x0d
}

function isDigit(code) {
  return code >= 0x30 && code <= 0x39
}

function mathInline(state, silent) {
  const src = state.src
  const start = state.pos
  const max = state.posMax
  if (src.charCodeAt(start) !== DOLLAR) return false

  // $`...`$
  if (src.charCodeAt(start + 1) === BACKTICK) {
    const end = src.indexOf('`$', start + 2)
    if (end < 0 || end + 2 > max) return false
    if (!silent) {
      const token = state.push('math_inline', 'math', 0)
      token.markup = '$`'
      token.content = src.slice(start + 2, end)
    }
    state.pos = end + 2
    return true
  }

  // $$...$$ inside a paragraph (display style)
  if (src.charCodeAt(start + 1) === DOLLAR) {
    let pos = start + 2
    while (pos < max) {
      const idx = src.indexOf('$$', pos)
      if (idx < 0 || idx + 2 > max) return false
      if (src.charCodeAt(idx - 1) === BACKSLASH) {
        pos = idx + 1
        continue
      }
      const content = src.slice(start + 2, idx)
      if (!content.trim()) return false
      if (!silent) {
        const token = state.push('math_inline', 'math', 0)
        token.markup = '$$'
        token.content = content
      }
      state.pos = idx + 2
      return true
    }
    return false
  }

  // $...$ : opening $ followed by non-space, closing $ preceded by non-space
  // and not followed by a digit (so "$5 and $10" stays text).
  if (start + 1 >= max || isSpace(src.charCodeAt(start + 1))) return false
  let pos = start + 1
  while (pos < max) {
    const ch = src.charCodeAt(pos)
    if (ch === BACKSLASH) {
      pos += 2
      continue
    }
    if (ch === DOLLAR) {
      const prev = src.charCodeAt(pos - 1)
      const after = pos + 1 < max ? src.charCodeAt(pos + 1) : -1
      if (!isSpace(prev) && !isDigit(after) && pos > start + 1) {
        if (!silent) {
          const token = state.push('math_inline', 'math', 0)
          token.markup = '$'
          token.content = src.slice(start + 1, pos)
        }
        state.pos = pos + 1
        return true
      }
    }
    pos++
  }
  return false
}

function mathBlock(state, startLine, endLine, silent) {
  let pos = state.bMarks[startLine] + state.tShift[startLine]
  let max = state.eMarks[startLine]
  if (state.sCount[startLine] - state.blkIndent >= 4) return false
  if (pos + 2 > max) return false
  if (state.src.charCodeAt(pos) !== DOLLAR || state.src.charCodeAt(pos + 1) !== DOLLAR) return false

  const firstRest = state.src.slice(pos + 2, max)
  let firstLine = firstRest.trim()
  let lastLine = ''
  let found = false
  let nextLine = startLine

  if (firstLine.length >= 2 && firstLine.endsWith('$$')) {
    // single line: $$ x $$
    firstLine = firstLine.slice(0, -2).trim()
    found = true
  } else {
    for (nextLine = startLine + 1; nextLine < endLine; nextLine++) {
      pos = state.bMarks[nextLine] + state.tShift[nextLine]
      max = state.eMarks[nextLine]
      if (pos < max && state.sCount[nextLine] < state.blkIndent) break
      const line = state.src.slice(pos, max).trim()
      if (line.endsWith('$$')) {
        lastLine = line.slice(0, -2).trim()
        found = true
        break
      }
    }
  }
  if (!found) return false
  if (silent) return true

  const parts = []
  if (firstLine) parts.push(firstLine)
  if (nextLine > startLine + 1) {
    parts.push(state.getLines(startLine + 1, nextLine, state.blkIndent, false))
  }
  if (lastLine) parts.push(lastLine)

  state.line = nextLine + 1
  const token = state.push('math_block', 'math', 0)
  token.block = true
  token.content = parts.join('\n')
  token.markup = '$$'
  token.map = [startLine, state.line]
  return true
}

export function mathPlugin(md) {
  md.inline.ruler.after('escape', 'math_inline', mathInline)
  md.block.ruler.before('fence', 'math_block', mathBlock, {
    alt: ['paragraph', 'reference', 'blockquote', 'list'],
  })
}
