// Writes THIRD_PARTY_NOTICES.md: the license of every npm package whose code
// or styles end up in the app. Run with `npm run notices` after changing the
// dependencies. The list comes from the source maps of a renderer build (only
// what is really bundled), plus the style sheets imported as text.
// Electron's and Chromium's licenses are shipped by electron-builder next to
// the executable (LICENSE.electron.txt, LICENSES.chromium.html).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'mdrw-notices-'))
execSync(`npx vite build --sourcemap --outDir "${out}" --emptyOutDir --logLevel error`, { cwd: root, stdio: 'inherit' })

const names = new Set(['github-markdown-css', 'katex'])
const walk = (dir) => {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f)
    if (fs.statSync(p).isDirectory()) walk(p)
    else if (p.endsWith('.map'))
      for (const s of JSON.parse(fs.readFileSync(p, 'utf8')).sources) {
        const m = s.split('\\').join('/').match(/node_modules\/((?:@[^/]+\/)?[^/]+)/g)
        if (m) names.add(m[m.length - 1].slice('node_modules/'.length))
      }
  }
}
walk(out)
fs.rmSync(out, { recursive: true, force: true })

const guessLicense = (text) =>
  /MIT License|Permission is hereby granted, free of charge/i.test(text) ? 'MIT' : /ISC License/i.test(text) ? 'ISC' : 'see text'

const packages = [...names].sort().map((name) => {
  const dir = path.join(root, 'node_modules', name)
  const pj = JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8'))
  const file = fs.readdirSync(dir).find((f) => /^(licen[cs]e|copying)/i.test(f))
  const text = file ? fs.readFileSync(path.join(dir, file), 'utf8').trim() : ''
  let license = typeof pj.license === 'string' && pj.license ? pj.license : pj.license && pj.license.type
  if (!license) license = guessLicense(text)
  let repo = pj.repository && (typeof pj.repository === 'string' ? pj.repository : pj.repository.url)
  if (repo) repo = repo.replace(/^git\+/, '').replace(/\.git$/, '').replace(/^git:\/\//, 'https://').replace(/^github:/, 'https://github.com/')
  if (repo && !/^https?:/.test(repo)) repo = 'https://github.com/' + repo
  return { name, version: pj.version, license, repo, text }
})

const lines = [
  '# Third-party notices',
  '',
  'Markdown RW is released under the MIT License (see `LICENSE`). The application bundles the open-source packages listed below, each under its own license. The full text of each license follows the summary.',
  '',
  'Electron and Chromium are distributed under their own licenses, which are installed next to the program (`LICENSE.electron.txt` and `LICENSES.chromium.html`).',
  '',
  '`elkjs` (used only by Mermaid diagrams that request the ELK layout) is distributed, unmodified, under the Eclipse Public License 2.0. Its source code is available at https://github.com/kieler/elkjs.',
  '',
  '`dompurify` is dual-licensed; it is used here under the Apache License 2.0.',
  '',
  '| Package | Version | License |',
  '|---|---|---|',
  ...packages.map((p) => `| ${p.repo ? `[${p.name}](${p.repo})` : p.name} | ${p.version} | ${p.license} |`),
  '',
]
for (const p of packages) {
  lines.push(`## ${p.name} ${p.version}`, '', `License: ${p.license}${p.repo ? ` · Source: ${p.repo}` : ''}`, '')
  if (p.text) lines.push('```text', p.text.replace(/```/g, "'''"), '```', '')
  else lines.push('(No license file in the package; see the source repository.)', '')
}
fs.writeFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), lines.join('\n'))
console.log(`THIRD_PARTY_NOTICES.md: ${packages.length} packages`)
