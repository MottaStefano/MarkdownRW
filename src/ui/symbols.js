// Special characters for the "Simboli" picker: [character, Italian name/keywords].
export const SYMBOL_GROUPS = [
  {
    name: 'Comuni',
    items: [
      ['©', 'copyright'], ['®', 'registrato'], ['™', 'marchio trademark'], ['°', 'gradi'], ['±', 'più o meno'],
      ['×', 'per moltiplicazione'], ['÷', 'diviso divisione'], ['…', 'puntini sospensione'], ['–', 'trattino medio en dash'],
      ['—', 'lineetta em dash'], ['«', 'virgolette caporali aperte'], ['»', 'virgolette caporali chiuse'], ['“', 'virgolette alte aperte'],
      ['”', 'virgolette alte chiuse'], ['‘', 'apice aperto'], ['’', 'apostrofo apice chiuso'], ['•', 'punto elenco'], ['·', 'punto centrale'],
      ['§', 'paragrafo sezione'], ['¶', 'pilcrow paragrafo'], ['†', 'croce obelisco'], ['‡', 'doppia croce'], ['‰', 'per mille'],
      ['€', 'euro'], ['£', 'sterlina'], ['$', 'dollaro'], ['¥', 'yen'], ['¢', 'centesimo'], ['№', 'numero'], ['✓', 'spunta check'],
      ['✗', 'croce no'], ['★', 'stella piena'], ['☆', 'stella vuota'], ['♥', 'cuore'], ['☐', 'casella vuota'], ['☑', 'casella spuntata'],
    ],
  },
  {
    name: 'Frecce',
    items: [
      ['←', 'freccia sinistra'], ['→', 'freccia destra'], ['↑', 'freccia su'], ['↓', 'freccia giù'], ['↔', 'freccia doppia orizzontale'],
      ['↕', 'freccia doppia verticale'], ['⇐', 'freccia doppia sinistra implicato'], ['⇒', 'implica freccia doppia destra'],
      ['⇔', 'se e solo se equivalenza'], ['↗', 'freccia nord est'], ['↘', 'freccia sud est'], ['↙', 'freccia sud ovest'],
      ['↖', 'freccia nord ovest'], ['⟶', 'freccia lunga destra reazione'], ['⟵', 'freccia lunga sinistra'], ['⇌', 'equilibrio reazione'],
      ['⇄', 'frecce opposte'], ['↻', 'ricarica ciclo orario'], ['↺', 'ciclo antiorario'], ['↵', 'invio a capo'], ['➜', 'freccia piena'],
    ],
  },
  {
    name: 'Matematica',
    items: [
      ['≈', 'circa approssimato'], ['≠', 'diverso'], ['≤', 'minore uguale'], ['≥', 'maggiore uguale'], ['≪', 'molto minore'],
      ['≫', 'molto maggiore'], ['≡', 'identico congruente'], ['∝', 'proporzionale'], ['∞', 'infinito'], ['√', 'radice'],
      ['∛', 'radice cubica'], ['∑', 'sommatoria'], ['∏', 'produttoria'], ['∫', 'integrale'], ['∮', 'integrale curvilineo'],
      ['∂', 'derivata parziale'], ['∆', 'delta incremento'], ['∇', 'nabla gradiente'], ['∈', 'appartiene'], ['∉', 'non appartiene'],
      ['∋', 'contiene'], ['⊂', 'sottoinsieme'], ['⊃', 'sovrainsieme'], ['⊆', 'sottoinsieme uguale'], ['⊇', 'sovrainsieme uguale'],
      ['∪', 'unione'], ['∩', 'intersezione'], ['∅', 'insieme vuoto'], ['∀', 'per ogni'], ['∃', 'esiste'], ['∄', 'non esiste'],
      ['¬', 'negazione not'], ['∧', 'and congiunzione'], ['∨', 'or disgiunzione'], ['⊕', 'xor somma diretta'], ['⊗', 'prodotto tensoriale'],
      ['∠', 'angolo'], ['⊥', 'perpendicolare'], ['∥', 'parallelo'], ['∼', 'tilde simile'], ['≅', 'congruente'], ['∴', 'quindi'],
      ['∵', 'poiché'], ['ℕ', 'naturali'], ['ℤ', 'interi'], ['ℚ', 'razionali'], ['ℝ', 'reali'], ['ℂ', 'complessi'], ['ℏ', 'h tagliato planck'],
      ['½', 'un mezzo'], ['⅓', 'un terzo'], ['¼', 'un quarto'], ['¾', 'tre quarti'], ['⅔', 'due terzi'],
    ],
  },
  {
    name: 'Apici e pedici',
    items: [
      ['⁰', 'apice 0'], ['¹', 'apice 1'], ['²', 'apice 2 quadrato'], ['³', 'apice 3 cubo'], ['⁴', 'apice 4'], ['⁵', 'apice 5'],
      ['⁶', 'apice 6'], ['⁷', 'apice 7'], ['⁸', 'apice 8'], ['⁹', 'apice 9'], ['⁺', 'apice più'], ['⁻', 'apice meno'], ['ⁿ', 'apice n'],
      ['₀', 'pedice 0'], ['₁', 'pedice 1'], ['₂', 'pedice 2'], ['₃', 'pedice 3'], ['₄', 'pedice 4'], ['₅', 'pedice 5'], ['₆', 'pedice 6'],
      ['₇', 'pedice 7'], ['₈', 'pedice 8'], ['₉', 'pedice 9'], ['₊', 'pedice più'], ['₋', 'pedice meno'],
    ],
  },
  {
    name: 'Greco',
    items: [
      ['α', 'alfa'], ['β', 'beta'], ['γ', 'gamma'], ['δ', 'delta'], ['ε', 'epsilon'], ['ζ', 'zeta'], ['η', 'eta'], ['θ', 'theta'],
      ['ι', 'iota'], ['κ', 'kappa'], ['λ', 'lambda'], ['μ', 'mu micro'], ['ν', 'nu'], ['ξ', 'xi'], ['ο', 'omicron'], ['π', 'pi greco'],
      ['ρ', 'rho'], ['σ', 'sigma'], ['τ', 'tau'], ['υ', 'upsilon'], ['φ', 'phi fi'], ['χ', 'chi'], ['ψ', 'psi'], ['ω', 'omega'],
      ['Γ', 'gamma maiuscola'], ['Δ', 'delta maiuscola'], ['Θ', 'theta maiuscola'], ['Λ', 'lambda maiuscola'], ['Ξ', 'xi maiuscola'],
      ['Π', 'pi maiuscola'], ['Σ', 'sigma maiuscola'], ['Φ', 'phi maiuscola'], ['Ψ', 'psi maiuscola'], ['Ω', 'omega maiuscola ohm'],
    ],
  },
  {
    name: 'Scienza e unità',
    items: [
      ['Å', 'angstrom'], ['µ', 'micro'], ['℃', 'gradi celsius'], ['℉', 'gradi fahrenheit'], ['Ω', 'ohm'], ['‰', 'per mille'],
      ['⌀', 'diametro'], ['ℓ', 'litro elle'], ['㎎', 'milligrammi'], ['㎖', 'millilitri'], ['†', 'deceduto'], ['♂', 'maschio'],
      ['♀', 'femmina'], ['⚠', 'attenzione pericolo'], ['☢', 'radioattivo'], ['☣', 'rischio biologico'], ['⚡', 'alta tensione'],
      ['⌚', 'orologio'], ['☎', 'telefono'], ['✉', 'busta email'],
    ],
  },
  {
    name: 'Emoji',
    items: [
      ['✅', 'fatto check verde'], ['❌', 'errore croce rossa'], ['⚠️', 'attenzione'], ['💡', 'idea lampadina'], ['📌', 'puntina'],
      ['📝', 'nota appunti'], ['🔥', 'fuoco'], ['👍', 'pollice su ok'], ['👎', 'pollice giù'], ['🚀', 'razzo'], ['⭐', 'stella'],
      ['❓', 'domanda'], ['❗', 'esclamazione'], ['📎', 'graffetta allegato'], ['📅', 'calendario data'], ['🔗', 'link'],
      ['📊', 'grafico'], ['🧪', 'provetta esperimento'], ['🔬', 'microscopio'], ['💻', 'computer'], ['🙂', 'sorriso'], ['😀', 'felice'],
    ],
  },
]
