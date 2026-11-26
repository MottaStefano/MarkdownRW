// Text file decoding/encoding with byte-exact round trips (pure Node, testable).

const CP1252 = {
  0x20ac: 0x80, 0x201a: 0x82, 0x0192: 0x83, 0x201e: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02c6: 0x88,
  0x2030: 0x89, 0x0160: 0x8a, 0x2039: 0x8b, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93,
  0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02dc: 0x98, 0x2122: 0x99, 0x0161: 0x9a, 0x203a: 0x9b,
  0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f,
}

/**
 * Decodes a text file. Returns { text, bom, encoding, invalid } where
 * `invalid` is the number of byte sequences that could not be read when a
 * mostly-UTF-8 file contains a few broken bytes.
 */
function decodeBuffer(buf) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(buf.subarray(3)), bom: true, encoding: 'utf8', invalid: 0 }
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(buf.subarray(2)), bom: true, encoding: 'utf16le', invalid: 0 }
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(buf.subarray(2)), bom: true, encoding: 'utf16be', invalid: 0 }
  }
  try {
    return { text: new TextDecoder('utf-8', { fatal: true }).decode(buf), bom: false, encoding: 'utf8', invalid: 0 }
  } catch {
    /* not valid UTF-8 */
  }
  // A UTF-8 file with a few stray bytes stays UTF-8 (readable accents);
  // a file without valid multi-byte sequences is a legacy Windows-1252 file.
  const lossy = new TextDecoder('utf-8').decode(buf)
  let invalid = 0
  let multibyte = 0
  for (const ch of lossy) {
    const c = ch.codePointAt(0)
    if (c === 0xfffd) invalid++
    else if (c > 0x7f) multibyte++
  }
  if (multibyte > 0 && multibyte >= 2 * invalid) return { text: lossy, bom: false, encoding: 'utf8', invalid }
  return { text: new TextDecoder('windows-1252').decode(buf), bom: false, encoding: 'windows-1252', invalid: 0 }
}

function encodeCp1252(text) {
  const out = Buffer.alloc(text.length)
  let n = 0
  for (const ch of text) {
    const c = ch.codePointAt(0)
    if (c < 0x80 || (c >= 0xa0 && c <= 0xff)) out[n++] = c
    else if (CP1252[c] != null) out[n++] = CP1252[c]
    // bytes 81, 8D, 8F, 90, 9D are undefined in Windows-1252 and decode to
    // U+0081… : map them back so the file round-trips byte for byte
    else if (c >= 0x80 && c <= 0x9f) out[n++] = c
    else return null
  }
  return out.subarray(0, n)
}

function encodeText(text, encoding, bom) {
  if (encoding === 'windows-1252') {
    const b = encodeCp1252(text)
    if (b) return { buf: b, encoding }
    return { buf: Buffer.from(text, 'utf8'), encoding: 'utf8', converted: true }
  }
  if (encoding === 'utf16le') return { buf: Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]), encoding }
  if (encoding === 'utf16be') {
    const b = Buffer.from(text, 'utf16le')
    b.swap16()
    return { buf: Buffer.concat([Buffer.from([0xfe, 0xff]), b]), encoding }
  }
  const body = Buffer.from(text, 'utf8')
  return { buf: bom ? Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), body]) : body, encoding: 'utf8' }
}

module.exports = { decodeBuffer, encodeText, encodeCp1252 }
