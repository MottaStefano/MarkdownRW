// Interface language for the main process (menus, system dialogs, PDF
// header and footer). Same dictionaries and rules as src/i18n/i18n.js: the
// Italian text is the key and the Italian version.
const DICTS = {
  it: null,
  en: require('./locales/en.json'),
  fr: require('./locales/fr.json'),
  es: require('./locales/es.json'),
  de: require('./locales/de.json'),
  zh: require('./locales/zh.json'),
}

const LANGUAGES = [
  { id: 'it', name: 'Italiano', locale: 'it-IT' },
  { id: 'en', name: 'English', locale: 'en-US' },
  { id: 'fr', name: 'Français', locale: 'fr-FR' },
  { id: 'es', name: 'Español', locale: 'es-ES' },
  { id: 'de', name: 'Deutsch', locale: 'de-DE' },
  { id: 'zh', name: '简体中文', locale: 'zh-CN' },
]

let current = 'it'
let dict = null

function normalizeLanguage(code) {
  const c = String(code || '').toLowerCase().slice(0, 2)
  return c in DICTS ? c : null
}

// 'auto' (or nothing): the first Windows display language we have, else English
function resolveLanguage(setting, systemLanguages) {
  if (setting && setting !== 'auto' && normalizeLanguage(setting)) return normalizeLanguage(setting)
  for (const l of systemLanguages || []) if (normalizeLanguage(l)) return normalizeLanguage(l)
  return 'en'
}

function setLanguage(code) {
  current = normalizeLanguage(code) || 'it'
  dict = DICTS[current]
}

function language() {
  return current
}

function locale() {
  return LANGUAGES.find((l) => l.id === current).locale
}

function t(key, vars) {
  // 'undo::Annulla': a context before '::' when one Italian word needs two translations
  const s = (dict && dict[key]) || key.replace(/^[a-z]+::/, '')
  if (!vars) return s
  return s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m))
}

function tn(one, other, n, vars) {
  const form = new Intl.PluralRules(locale()).select(n) === 'one' ? one : other
  return t(form, { n: n.toLocaleString(locale()), ...vars })
}

module.exports = { LANGUAGES, normalizeLanguage, resolveLanguage, setLanguage, language, locale, t, tn }
