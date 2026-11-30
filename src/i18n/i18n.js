// Interface language. The Italian text is the key (and the Italian version):
// t('Salva con nome…') looks it up in the dictionary of the current language
// and falls back to the key itself. Placeholders: t('Pagina {n} di {m}', { n, m }).
//
// The language is fixed for the lifetime of the page: the main process tells
// it synchronously through the preload (window.mdrw.language), and a change of
// language reloads the windows, so t() may also be called at module level.
import en from '../../electron/locales/en.json'
import fr from '../../electron/locales/fr.json'
import es from '../../electron/locales/es.json'
import de from '../../electron/locales/de.json'
import zh from '../../electron/locales/zh.json'

export const LANGUAGES = [
  { id: 'it', name: 'Italiano', locale: 'it-IT' },
  { id: 'en', name: 'English', locale: 'en-US' },
  { id: 'fr', name: 'Français', locale: 'fr-FR' },
  { id: 'es', name: 'Español', locale: 'es-ES' },
  { id: 'de', name: 'Deutsch', locale: 'de-DE' },
  { id: 'zh', name: '简体中文', locale: 'zh-CN' },
]

const DICTS = { it: null, en, fr, es, de, zh }

// Keyboard keys as Windows names them in each language.
const KEYS = {
  en: { Maiusc: 'Shift', Canc: 'Del', Invio: 'Enter', Spazio: 'Space', Fine: 'End', PagSu: 'PgUp', PagGiù: 'PgDn', più: 'Plus', meno: 'Minus' },
  fr: { Maiusc: 'Maj', Canc: 'Suppr', Invio: 'Entrée', Esc: 'Échap', Spazio: 'Espace', Home: 'Origine', Fine: 'Fin', PagSu: 'PgPréc', PagGiù: 'PgSuiv', più: 'Plus', meno: 'Moins' },
  es: { Maiusc: 'Mayús', Canc: 'Supr', Invio: 'Intro', Spazio: 'Espacio', Home: 'Inicio', Fine: 'Fin', PagSu: 'RePág', PagGiù: 'AvPág', più: 'Más', meno: 'Menos' },
  de: { Ctrl: 'Strg', Maiusc: 'Umschalt', Canc: 'Entf', Invio: 'Eingabe', Spazio: 'Leertaste', Home: 'Pos1', Fine: 'Ende', PagSu: 'Bild↑', PagGiù: 'Bild↓', più: 'Plus', meno: 'Minus' },
  zh: { Maiusc: 'Shift', Canc: 'Delete', Invio: 'Enter', Spazio: '空格', Fine: 'End', PagSu: 'PgUp', PagGiù: 'PgDn', più: '加号', meno: '减号' },
}

export function normalizeLanguage(code) {
  const c = String(code || '').toLowerCase().slice(0, 2)
  return c in DICTS ? c : null
}

function initialLanguage() {
  const w = typeof window !== 'undefined' ? window : null
  const fromMain = w && w.mdrw && w.mdrw.language
  if (fromMain) return normalizeLanguage(fromMain) || 'en'
  // automated tests: the original (Italian) texts
  if (import.meta.env && import.meta.env.MODE === 'test') return 'it'
  const query = w && w.location && new URLSearchParams(w.location.search).get('lang')
  const nav = typeof navigator !== 'undefined' ? navigator.languages || [navigator.language] : []
  for (const l of [query, ...nav]) if (normalizeLanguage(l)) return normalizeLanguage(l)
  return 'en'
}

let current = initialLanguage()
let dict = DICTS[current]

export function setLanguage(code) {
  current = normalizeLanguage(code) || 'it'
  dict = DICTS[current]
}

export function language() {
  return current
}

// BCP 47 tag for dates, numbers and sorting
export function locale() {
  return LANGUAGES.find((l) => l.id === current).locale
}

function fill(s, vars) {
  if (!vars) return s
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m))
}

// A key may start with a context ('undo::Annulla' vs 'Annulla' = Cancel) when
// one Italian word needs two translations; the Italian text is what follows '::'.
export function t(key, vars) {
  const s = (dict && dict[key]) || key.replace(/^[a-z]+::/, '')
  return fill(s, vars)
}

// Singular/plural: tn('{n} parola', '{n} parole', n). {n} is formatted for the language.
export function tn(one, other, n, vars) {
  const form = new Intl.PluralRules(locale()).select(n) === 'one' ? one : other
  return t(form, { n: n.toLocaleString(locale()), ...vars })
}

// Shortcut as shown to the user: kbd('Ctrl+Maiusc+P') -> 'Strg+Umschalt+P'
export function kbd(shortcut) {
  const map = KEYS[current]
  if (!map || !shortcut) return shortcut
  return shortcut.replace(/[A-Za-zÀ-ÿ]+/g, (k) => map[k] || k)
}
