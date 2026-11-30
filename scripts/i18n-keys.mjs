// Translation keys used by the source: every literal passed to t() / tn().
// `node scripts/i18n-keys.mjs` lists the problems (keys missing from a
// dictionary, unused entries, placeholders that differ, calls with a non-literal
// argument); `--write-missing` adds the missing keys with an empty value.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
export const LOCALES = ['en', 'fr', 'es', 'de', 'zh']
const SOURCES = ['src', 'electron']

function files(dir) {
  const out = []
  for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, f.name)
    if (f.isDirectory()) out.push(...files(p))
    else if (/\.(js|cjs|mjs)$/.test(f.name)) out.push(p)
  }
  return out
}

const LIT = String.raw`('(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|` + '`(?:[^`\\\\$]|\\\\.)*`)'
const CALL = new RegExp(String.raw`(?<![\w.$])(t|tn)\(\s*` + LIT + String.raw`(?:\s*,\s*` + LIT + ')?', 'g')
const ANY_CALL = /(?<![\w.$])(t|tn)\(\s*(?=[^\s'"`)])/g

const unquote = (lit) => {
  if (lit[0] === '`') return lit.slice(1, -1).replace(/\\(.)/g, '$1')
  return JSON.parse(lit[0] === "'" ? '"' + lit.slice(1, -1).replace(/\\'/g, "'").replace(/"/g, '\\"') + '"' : lit)
}

export function collectKeys() {
  const keys = new Map() // key -> [file:line]
  const dynamic = []
  for (const dir of SOURCES)
    for (const file of files(path.join(ROOT, dir))) {
      if (/i18n\.(js|cjs)$/.test(file)) continue
      const src = fs.readFileSync(file, 'utf8')
      const rel = path.relative(ROOT, file).split(path.sep).join('/')
      const lineOf = (i) => src.slice(0, i).split('\n').length
      for (const m of src.matchAll(CALL)) {
        const found = [m[2]]
        if (m[1] === 'tn') {
          if (!m[3]) dynamic.push(`${rel}:${lineOf(m.index)} tn() without two literal forms`)
          else found.push(m[3])
        }
        for (const lit of found) {
          const key = unquote(lit)
          if (!keys.has(key)) keys.set(key, [])
          keys.get(key).push(`${rel}:${lineOf(m.index)}`)
        }
      }
      for (const m of src.matchAll(ANY_CALL)) {
        const line = src.slice(src.lastIndexOf('\n', m.index) + 1, src.indexOf('\n', m.index))
        dynamic.push(`${rel}:${lineOf(m.index)} ${line.trim().slice(0, 120)}`)
      }
    }
  return { keys, dynamic }
}

export const placeholders = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',')

export function readDict(lang) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'electron', 'locales', lang + '.json'), 'utf8'))
}

export function check() {
  const { keys, dynamic } = collectKeys()
  const problems = { missing: {}, unused: {}, placeholders: {}, empty: {} }
  for (const lang of LOCALES) {
    const dict = readDict(lang)
    problems.missing[lang] = [...keys.keys()].filter((k) => !(k in dict))
    problems.unused[lang] = Object.keys(dict).filter((k) => !keys.has(k))
    problems.empty[lang] = Object.keys(dict).filter((k) => keys.has(k) && !dict[k])
    problems.placeholders[lang] = Object.keys(dict).filter((k) => dict[k] && placeholders(k) !== placeholders(dict[k]))
  }
  return { keys, dynamic, problems }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { keys, dynamic, problems } = check()
  if (process.argv.includes('--list')) {
    const list = {}
    for (const [k, where] of keys) list[k] = where
    console.log(JSON.stringify(list, null, 1))
    process.exit(0)
  }
  if (process.argv.includes('--write-missing'))
    for (const lang of LOCALES) {
      const dict = readDict(lang)
      for (const k of keys.keys()) if (!(k in dict)) dict[k] = ''
      fs.writeFileSync(path.join(ROOT, 'electron', 'locales', lang + '.json'), JSON.stringify(dict, null, 2) + '\n')
    }
  console.log(`${keys.size} keys`)
  if (dynamic.length) console.log('non-literal calls:\n  ' + dynamic.join('\n  '))
  for (const [kind, byLang] of Object.entries(problems))
    for (const [lang, list] of Object.entries(byLang)) if (list.length) console.log(`${lang} ${kind}: ${list.length}` + (list.length < 15 ? '\n  ' + list.join('\n  ') : ''))
}
