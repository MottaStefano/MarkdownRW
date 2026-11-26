// Chromium sometimes writes the bookmark (outline) title of a heading twice
// ("RisultatiRisultati") when the heading is moved to the next page.
// This rewrites such titles in place, keeping every byte offset unchanged:
// the shorter string is padded with whitespace *outside* the string token,
// which is valid PDF syntax, so the xref table stays correct.

function decodeLiteral(body) {
  const bytes = []
  for (let i = 0; i < body.length; i++) {
    const c = body[i]
    if (c !== '\\') {
      bytes.push(c.charCodeAt(0) & 0xff)
      continue
    }
    const n = body[++i]
    if (n === undefined) break
    const map = { n: 10, r: 13, t: 9, b: 8, f: 12, '(': 40, ')': 41, '\\': 92 }
    if (n in map) bytes.push(map[n])
    else if (/[0-7]/.test(n)) {
      let oct = n
      while (oct.length < 3 && /[0-7]/.test(body[i + 1] || '')) oct += body[++i]
      bytes.push(parseInt(oct, 8) & 0xff)
    } else if (n === '\r' || n === '\n') {
      if (n === '\r' && body[i + 1] === '\n') i++
    } else bytes.push(n.charCodeAt(0) & 0xff)
  }
  return bytes
}

function bytesToText(bytes) {
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let s = ''
    for (let i = 2; i + 1 < bytes.length; i += 2) s += String.fromCharCode((bytes[i] << 8) | bytes[i + 1])
    return { text: s, utf16: true }
  }
  return { text: String.fromCharCode(...bytes), utf16: false }
}

function textToBytes(text, utf16) {
  if (!utf16) return [...text].map((c) => c.charCodeAt(0) & 0xff)
  const out = [0xfe, 0xff]
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    out.push(c >> 8, c & 0xff)
  }
  return out
}

function encodeLiteral(bytes) {
  let s = '('
  for (const b of bytes) {
    if (b === 40 || b === 41 || b === 92) s += '\\' + String.fromCharCode(b)
    else if (b < 32 || b > 126) s += '\\' + b.toString(8).padStart(3, '0')
    else s += String.fromCharCode(b)
  }
  return s + ')'
}

function encodeHex(bytes) {
  return '<' + bytes.map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join('') + '>'
}

const norm = (s) => s.replace(/\s+/g, ' ').trim()

function fixOutlineTitles(buffer, headings) {
  if (!headings || !headings.length) return buffer
  const known = new Set(headings.map(norm))
  const src = buffer.toString('latin1')
  let changed = 0
  const out = src.replace(/\/Title\s*(\((?:\\[\s\S]|[^\\)])*\)|<[0-9A-Fa-f\s]*>)/g, (match, token) => {
    const hex = token[0] === '<'
    const bytes = hex
      ? (token.slice(1, -1).replace(/\s+/g, '').match(/../g) || []).map((x) => parseInt(x, 16))
      : decodeLiteral(token.slice(1, -1))
    const { text, utf16 } = bytesToText(bytes)
    if (text.length < 2 || text.length % 2) return match
    const half = text.slice(0, text.length / 2)
    if (half + half !== text || known.has(norm(text)) || !known.has(norm(half))) return match
    const newBytes = textToBytes(half, utf16)
    const replacement = match.slice(0, match.length - token.length) + (hex ? encodeHex(newBytes) : encodeLiteral(newBytes))
    if (replacement.length > match.length) return match
    changed++
    return replacement + ' '.repeat(match.length - replacement.length)
  })
  return changed ? Buffer.from(out, 'latin1') : buffer
}

module.exports = { fixOutlineTitles }
