// Stress test on real markdown files (by default every .md under node_modules;
// set MDRW_CORPUS to other folders, separated by ";").
//
// For every file:
//  identity  the untouched document is written back byte for byte
//  meaning   a full re-serialization renders the same HTML
//  canon     …and is read back as the same document
//  stable    a second re-serialization gives the same text
//  splice    re-serializing one single block (as after an edit) changes nothing else
import { describe, it, expect } from 'vitest'
import fs from 'node:fs'
import { schema, meaningDiff, corpusFiles, readText, canon, firstDiff, rng } from './helpers.js'
import { markdownToDoc } from '../../src/markdown/parse.js'
import { docToMarkdown } from '../../src/markdown/serialize.js'

const SPLICE_MAX = Number(process.env.MDRW_SPLICE_MAX || 25)
// an address is the same text with or without its link (GitHub links both)
const CANON = { ignoreSelfLinks: true }
const files = corpusFiles()

describe('real markdown files', () => {
  const report = {
    files: files.length,
    bytes: 0,
    blocks: 0,
    spliced: 0,
    errors: [],
    identity: [],
    meaning: [],
    canon: [],
    stable: [],
    splice: [],
    raw: {},
    rawSamples: {},
    slow: [],
  }
  const snippet = (s, n = 160) => (s.length > n ? s.slice(0, n) + '…' : s)

  files.forEach((file, fileIndex) => {
    let text
    try {
      text = readText(file)
    } catch (err) {
      report.errors.push({ file, err: String(err) })
      return
    }
    report.bytes += text.length
    try {
      const t0 = performance.now()
      const { doc, meta } = markdownToDoc(text, schema)
      const t1 = performance.now()
      report.blocks += doc.childCount
      if (!meta) report.errors.push({ file, err: 'no meta (unmappable document)' })

      for (const fb of (meta && meta.fallbacks) || []) {
        report.raw[fb.reason] = (report.raw[fb.reason] || 0) + 1
        const list = (report.rawSamples[fb.reason] ||= [])
        if (list.length < 4) list.push({ file, source: snippet(fb.source, 200) })
      }

      if (meta && docToMarkdown(doc, meta) !== text) report.identity.push({ file })

      const t2 = performance.now()
      const fresh = docToMarkdown(doc, null)
      const t3 = performance.now()
      if (t1 - t0 > 400 || t3 - t2 > 400) report.slow.push({ file, size: text.length, parse: Math.round(t1 - t0), serialize: Math.round(t3 - t2) })

      const md1 = meaningDiff(text, fresh)
      if (md1) report.meaning.push({ file, diff: md1 })

      const doc2 = markdownToDoc(fresh, schema).doc
      const c1 = canon(doc, CANON)
      const c2 = canon(doc2, CANON)
      if (c1 !== c2) report.canon.push({ file, diff: firstDiff(c1, c2) })
      else {
        const again = docToMarkdown(doc2, null)
        if (again !== fresh) report.stable.push({ file, diff: firstDiff(fresh, again) })
      }

      // one block at a time, as if it had been edited
      if (meta && meta.nodes.length) {
        const rand = rng(fileIndex + 1)
        const n = meta.nodes.length
        const picks = new Set()
        if (n <= SPLICE_MAX) for (let k = 0; k < n; k++) picks.add(k)
        else while (picks.size < SPLICE_MAX) picks.add(rand.int(n))
        for (const k of picks) {
          const dummy = schema.nodes.horizontalRule.create({ markup: '\u0000' + k })
          const meta2 = { ...meta, nodes: meta.nodes.map((node, i) => (i === k ? dummy : node)) }
          const out = docToMarkdown(doc, meta2)
          report.spliced++
          if (out === text) continue
          const htmlDiff = meaningDiff(text, out)
          const cOut = canon(markdownToDoc(out, schema).doc, CANON)
          if (htmlDiff || cOut !== c1) {
            report.splice.push({
              file,
              block: k,
              type: meta.nodes[k].type.name,
              source: snippet(meta.segments[k].source, 300),
              html: htmlDiff,
              canon: cOut !== c1 ? firstDiff(c1, cOut) : null,
            })
          }
        }
      }
    } catch (err) {
      report.errors.push({ file, err: String(err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err) })
    }
  })

  const out = process.env.MDRW_STRESS_REPORT
  if (out) fs.writeFileSync(out, JSON.stringify(report, null, 1))
  const summary = {
    files: report.files,
    MB: +(report.bytes / 1e6).toFixed(1),
    blocks: report.blocks,
    spliced: report.spliced,
    errors: report.errors.length,
    identity: report.identity.length,
    meaning: report.meaning.length,
    canon: report.canon.length,
    stable: report.stable.length,
    splice: report.splice.length,
    raw: report.raw,
    slow: report.slow.length,
  }
  console.log('CORPUS ' + JSON.stringify(summary))

  it('parses and serializes every file without errors', () => {
    expect(report.errors).toEqual([])
  })
  it('keeps untouched documents byte-identical', () => {
    expect(report.identity).toEqual([])
  })
  it('re-serialized documents keep their meaning', () => {
    expect(report.meaning.map((m) => m.file)).toEqual([])
    expect(report.canon.map((m) => m.file)).toEqual([])
  })
  it('re-serialization is stable', () => {
    expect(report.stable.map((m) => m.file)).toEqual([])
  })
  it('editing one block does not change the others', () => {
    expect(report.splice.map((m) => m.file + '#' + m.block)).toEqual([])
  })
})
