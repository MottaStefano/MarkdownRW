// Special characters for the "Simboli" picker: [character, Italian name/keywords].
import { t } from '../i18n/i18n.js'

export const SYMBOL_GROUPS = [
  {
    name: t('Comuni'),
    items: [
      ['©', t('copyright')], ['®', t('registrato')], ['™', t('marchio trademark')], ['°', t('gradi')], ['±', t('più o meno')],
      ['×', t('per moltiplicazione')], ['÷', t('diviso divisione')], ['…', t('puntini sospensione')], ['–', t('trattino medio en dash')],
      ['—', t('lineetta em dash')], ['«', t('virgolette caporali aperte')], ['»', t('virgolette caporali chiuse')], ['“', t('virgolette alte aperte')],
      ['”', t('virgolette alte chiuse')], ['‘', t('apice aperto')], ['’', t('apostrofo apice chiuso')], ['•', t('punto elenco')], ['·', t('punto centrale')],
      ['§', t('paragrafo sezione')], ['¶', t('pilcrow paragrafo')], ['†', t('croce obelisco')], ['‡', t('doppia croce')], ['‰', t('per mille')],
      ['€', t('euro')], ['£', t('sterlina')], ['$', t('dollaro')], ['¥', t('yen')], ['¢', t('centesimo')], ['№', t('numero')], ['✓', t('spunta check')],
      ['✗', t('croce no')], ['★', t('stella piena')], ['☆', t('stella vuota')], ['♥', t('cuore')], ['☐', t('casella vuota')], ['☑', t('casella spuntata')],
    ],
  },
  {
    name: t('Frecce'),
    items: [
      ['←', t('freccia sinistra')], ['→', t('freccia destra')], ['↑', t('freccia su')], ['↓', t('freccia giù')], ['↔', t('freccia doppia orizzontale')],
      ['↕', t('freccia doppia verticale')], ['⇐', t('freccia doppia sinistra implicato')], ['⇒', t('implica freccia doppia destra')],
      ['⇔', t('se e solo se equivalenza')], ['↗', t('freccia nord est')], ['↘', t('freccia sud est')], ['↙', t('freccia sud ovest')],
      ['↖', t('freccia nord ovest')], ['⟶', t('freccia lunga destra reazione')], ['⟵', t('freccia lunga sinistra')], ['⇌', t('equilibrio reazione')],
      ['⇄', t('frecce opposte')], ['↻', t('ricarica ciclo orario')], ['↺', t('ciclo antiorario')], ['↵', t('invio a capo')], ['➜', t('freccia piena')],
    ],
  },
  {
    name: t('Matematica'),
    items: [
      ['≈', t('circa approssimato')], ['≠', t('diverso')], ['≤', t('minore uguale')], ['≥', t('maggiore uguale')], ['≪', t('molto minore')],
      ['≫', t('molto maggiore')], ['≡', t('identico congruente')], ['∝', t('proporzionale')], ['∞', t('infinito')], ['√', t('radice')],
      ['∛', t('radice cubica')], ['∑', t('sommatoria')], ['∏', t('produttoria')], ['∫', t('integrale')], ['∮', t('integrale curvilineo')],
      ['∂', t('derivata parziale')], ['∆', t('delta incremento')], ['∇', t('nabla gradiente')], ['∈', t('appartiene')], ['∉', t('non appartiene')],
      ['∋', t('contiene')], ['⊂', t('sottoinsieme')], ['⊃', t('sovrainsieme')], ['⊆', t('sottoinsieme uguale')], ['⊇', t('sovrainsieme uguale')],
      ['∪', t('unione')], ['∩', t('intersezione')], ['∅', t('insieme vuoto')], ['∀', t('per ogni')], ['∃', t('esiste')], ['∄', t('non esiste')],
      ['¬', t('negazione not')], ['∧', t('and congiunzione')], ['∨', t('or disgiunzione')], ['⊕', t('xor somma diretta')], ['⊗', t('prodotto tensoriale')],
      ['∠', t('angolo')], ['⊥', t('perpendicolare')], ['∥', t('parallelo')], ['∼', t('tilde simile')], ['≅', t('congruente')], ['∴', t('quindi')],
      ['∵', t('poiché')], ['ℕ', t('naturali')], ['ℤ', t('interi')], ['ℚ', t('razionali')], ['ℝ', t('reali')], ['ℂ', t('complessi')], ['ℏ', t('h tagliato planck')],
      ['½', t('un mezzo')], ['⅓', t('un terzo')], ['¼', t('un quarto')], ['¾', t('tre quarti')], ['⅔', t('due terzi')],
    ],
  },
  {
    name: t('Apici e pedici'),
    items: [
      ['⁰', t('apice 0')], ['¹', t('apice 1')], ['²', t('apice 2 quadrato')], ['³', t('apice 3 cubo')], ['⁴', t('apice 4')], ['⁵', t('apice 5')],
      ['⁶', t('apice 6')], ['⁷', t('apice 7')], ['⁸', t('apice 8')], ['⁹', t('apice 9')], ['⁺', t('apice più')], ['⁻', t('apice meno')], ['ⁿ', t('apice n')],
      ['₀', t('pedice 0')], ['₁', t('pedice 1')], ['₂', t('pedice 2')], ['₃', t('pedice 3')], ['₄', t('pedice 4')], ['₅', t('pedice 5')], ['₆', t('pedice 6')],
      ['₇', t('pedice 7')], ['₈', t('pedice 8')], ['₉', t('pedice 9')], ['₊', t('pedice più')], ['₋', t('pedice meno')],
    ],
  },
  {
    name: t('Greco'),
    items: [
      ['α', t('alfa')], ['β', t('beta')], ['γ', t('gamma')], ['δ', t('delta')], ['ε', t('epsilon')], ['ζ', t('zeta')], ['η', t('eta')], ['θ', t('theta')],
      ['ι', t('iota')], ['κ', t('kappa')], ['λ', t('lambda')], ['μ', t('mu micro')], ['ν', t('nu')], ['ξ', t('xi')], ['ο', t('omicron')], ['π', t('pi greco')],
      ['ρ', t('rho')], ['σ', t('sigma')], ['τ', t('tau')], ['υ', t('upsilon')], ['φ', t('phi fi')], ['χ', t('chi')], ['ψ', t('psi')], ['ω', t('omega')],
      ['Γ', t('gamma maiuscola')], ['Δ', t('delta maiuscola')], ['Θ', t('theta maiuscola')], ['Λ', t('lambda maiuscola')], ['Ξ', t('xi maiuscola')],
      ['Π', t('pi maiuscola')], ['Σ', t('sigma maiuscola')], ['Φ', t('phi maiuscola')], ['Ψ', t('psi maiuscola')], ['Ω', t('omega maiuscola ohm')],
    ],
  },
  {
    name: t('Scienza e unità'),
    items: [
      ['Å', t('angstrom')], ['µ', t('micro')], ['℃', t('gradi celsius')], ['℉', t('gradi fahrenheit')], ['Ω', t('ohm')], ['‰', t('per mille')],
      ['⌀', t('diametro')], ['ℓ', t('litro elle')], ['㎎', t('milligrammi')], ['㎖', t('millilitri')], ['†', t('deceduto')], ['♂', t('maschio')],
      ['♀', t('femmina')], ['⚠', t('attenzione pericolo')], ['☢', t('radioattivo')], ['☣', t('rischio biologico')], ['⚡', t('alta tensione')],
      ['⌚', t('orologio')], ['☎', t('telefono')], ['✉', t('busta email')],
    ],
  },
  {
    name: t('Emoji'),
    items: [
      ['✅', t('fatto check verde')], ['❌', t('errore croce rossa')], ['⚠️', t('attenzione')], ['💡', t('idea lampadina')], ['📌', t('puntina')],
      ['📝', t('nota appunti')], ['🔥', t('fuoco')], ['👍', t('pollice su ok')], ['👎', t('pollice giù')], ['🚀', t('razzo')], ['⭐', t('stella')],
      ['❓', t('domanda')], ['❗', t('esclamazione')], ['📎', t('graffetta allegato')], ['📅', t('calendario data')], ['🔗', t('link')],
      ['📊', t('grafico')], ['🧪', t('provetta esperimento')], ['🔬', t('microscopio')], ['💻', t('computer')], ['🙂', t('sorriso')], ['😀', t('felice')],
    ],
  },
]
