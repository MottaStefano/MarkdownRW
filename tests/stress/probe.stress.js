import { it } from 'vitest'
import fs from 'node:fs'
import { schema, meaningDiff, canon } from './helpers.js'
import { markdownToDoc } from '../../src/markdown/parse.js'
import { docToMarkdown } from '../../src/markdown/serialize.js'

// A tool to look at single cases: writes, for every text of the file given by
// PROBE (cases separated by a line "====="), what a full rewrite gives and
// whether it reads back as the same document. The result goes to PROBE + '.out'.
//   PROBE=casi.txt npx vitest run --config vitest.stress.config.js tests/stress/probe.stress.js
it.skipIf(!process.env.PROBE)('probe', () => {
  const out = []
  const cases = fs.readFileSync(process.env.PROBE, 'utf8').replace(/\r\n/g, '\n').split(/^=====\n/m)
  for (const text of cases) {
    const { doc } = markdownToDoc(text, schema)
    const fresh = docToMarkdown(doc, null)
    const doc2 = markdownToDoc(fresh, schema).doc
    const same = canon(doc) === canon(doc2)
    out.push(
      'SRC   ' + JSON.stringify(text) + '\nFRESH ' + JSON.stringify(fresh) + '\nSAME  ' + same + ' html ' + JSON.stringify(meaningDiff(text, fresh)) +
        (same && !process.env.PROBE_CANON ? '' : '\n  C1 ' + canon(doc) + '\n  C2 ' + canon(doc2)),
    )
  }
  fs.writeFileSync(process.env.PROBE + '.out', out.join('\n') + '\n')
})
