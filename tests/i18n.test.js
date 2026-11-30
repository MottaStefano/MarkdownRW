// Interface languages: every text of the interface is translated in every
// dictionary, with the same placeholders; t(), tn() and kbd() behave.
import { describe, it, expect, afterEach } from 'vitest'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { check, LOCALES, ROOT } from '../scripts/i18n-keys.mjs'
import { t, tn, kbd, setLanguage, locale, LANGUAGES, normalizeLanguage } from '../src/i18n/i18n.js'

const require = createRequire(import.meta.url)
const main = require('../electron/i18n.cjs')

describe('dictionaries', () => {
  const { keys, dynamic, problems } = check()

  it('the source calls t() / tn() only with literal texts', () => {
    expect(dynamic).toEqual([])
    expect(keys.size).toBeGreaterThan(500)
  })

  for (const lang of LOCALES) {
    it(`${lang}: every key translated, no leftovers, same placeholders`, () => {
      expect(problems.missing[lang]).toEqual([])
      expect(problems.empty[lang]).toEqual([])
      expect(problems.unused[lang]).toEqual([])
      expect(problems.placeholders[lang]).toEqual([])
    })

    it(`${lang}: menu access keys (&) kept`, () => {
      const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'electron', 'locales', lang + '.json'), 'utf8'))
      for (const [k, v] of Object.entries(dict)) {
        const amp = (s) => s.replace(/&&/g, '').split('&').length - 1
        expect([k, amp(v)]).toEqual([k, amp(k)])
      }
    })

    it(`${lang}: names used for files have no forbidden characters`, () => {
      const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'electron', 'locales', lang + '.json'), 'utf8'))
      for (const k of ['Senza titolo', 'Guida a Markdown RW', 'documento', 'immagine']) expect(dict[k]).not.toMatch(/[\\/:*?"<>|]/)
      for (const k of ['documento', 'immagine']) expect(dict[k]).toMatch(/^[A-Za-z][A-Za-z0-9_-]*$/)
    })

    it(`${lang}: the guide exists and keeps the structure of the Italian one`, () => {
      const read = (l) => fs.readFileSync(path.join(ROOT, 'docs', 'guide', l + '.md'), 'utf8')
      const shape = (s) => ({
        headings: (s.match(/^#{1,6} /gm) || []).length,
        fences: (s.match(/^```/gm) || []).length,
        alerts: (s.match(/^> \[!\w+\]/gm) || []).length,
        tables: (s.match(/^\|\s*:?-{3,}/gm) || []).length,
      })
      const guide = read(lang)
      expect(guide).not.toEqual(read('it'))
      expect(shape(guide)).toEqual(shape(read('it')))
    })
  }
})

describe('t / tn / kbd', () => {
  afterEach(() => setLanguage('it'))

  it('Italian is the key itself; contexts are stripped', () => {
    setLanguage('it')
    expect(t('Salva')).toBe('Salva')
    expect(t('Pagina {n} di {count}', { n: 2, count: 5 })).toBe('Pagina 2 di 5')
    expect(t('undo::Annulla')).toBe('Annulla')
    expect(tn('{n} parola', '{n} parole', 1)).toBe('1 parola')
    expect(tn('{n} parola', '{n} parole', 12000)).toBe('12.000 parole')
  })

  it('other languages', () => {
    setLanguage('en')
    expect(t('undo::Annulla')).not.toBe(t('Annulla'))
    expect(t('Pagina {n} di {count}', { n: 2, count: 5 })).toMatch(/2.*5/)
    expect(tn('{n} parola', '{n} parole', 1200)).toMatch(/^1,200 /)
    expect(kbd('Ctrl+Maiusc+P')).toBe('Ctrl+Shift+P')
    setLanguage('de')
    expect(kbd('Ctrl+Maiusc+P')).toBe('Strg+Umschalt+P')
    expect(locale()).toBe('de-DE')
    setLanguage('xx')
    expect(t('Salva')).toBe('Salva')
  })

  it('language codes and the system language', () => {
    expect(LANGUAGES.map((l) => l.id)).toEqual(['it', ...LOCALES])
    expect(normalizeLanguage('zh-Hans-CN')).toBe('zh')
    expect(normalizeLanguage('pt-BR')).toBe(null)
    expect(main.resolveLanguage('auto', ['pt-BR', 'fr-CA', 'en-US'])).toBe('fr')
    expect(main.resolveLanguage('auto', ['ja-JP'])).toBe('en')
    expect(main.resolveLanguage(undefined, ['it-IT'])).toBe('it')
    expect(main.resolveLanguage('de', ['it-IT'])).toBe('de')
  })

  it('main process and interface share the dictionaries', () => {
    main.setLanguage('fr')
    setLanguage('fr')
    expect(main.t('Salva con nome…')).toBe(t('Salva con nome…'))
    main.setLanguage('it')
  })
})
