// Formatting toolbar shared by the visual and the source editor.
import { icon } from './icons.js'
import { h, openMenu, openTablePicker, openSymbolPicker, alertMenuItems } from './dialogs.js'

const STYLES = [
  { id: 0, label: 'Testo normale', shortcut: 'Ctrl+Alt+0' },
  { id: 1, label: 'Titolo 1', shortcut: 'Ctrl+Alt+1' },
  { id: 2, label: 'Titolo 2', shortcut: 'Ctrl+Alt+2' },
  { id: 3, label: 'Titolo 3', shortcut: 'Ctrl+Alt+3' },
  { id: 4, label: 'Titolo 4', shortcut: 'Ctrl+Alt+4' },
  { id: 5, label: 'Titolo 5', shortcut: 'Ctrl+Alt+5' },
  { id: 6, label: 'Titolo 6', shortcut: 'Ctrl+Alt+6' },
  { id: 'code', label: 'Blocco di codice', shortcut: 'Ctrl+Alt+C' },
]

const TOGGLES = ['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'highlight', 'code', 'bulletList', 'orderedList', 'taskList', 'link']

export class Toolbar {
  constructor(root, app) {
    this.app = app
    this.root = root
    this.buttons = new Map()
    root.innerHTML = ''
    root.setAttribute('role', 'toolbar')
    root.setAttribute('aria-label', 'Formattazione')

    const group = (cls, ...items) => h('div', { class: 'tb-group ' + cls }, ...items)
    const btn = (id, ic, label, shortcut, onClick) => {
      const b = h('button', {
        class: 'tb-btn',
        type: 'button',
        title: shortcut ? `${label} (${shortcut})` : label,
        'aria-label': label,
        'data-id': id,
        html: icon(ic),
      })
      b.addEventListener('mousedown', (e) => e.preventDefault())
      b.addEventListener('click', () => (onClick ? onClick(b) : app.format(id)))
      this.buttons.set(id, b)
      return b
    }
    const optional = (b) => {
      b.classList.add('tb-optional')
      return b
    }
    const dropBtn = (id, ic, label, onClick) => {
      const b = btn(id, ic, label, null, onClick)
      b.classList.add('has-caret')
      b.insertAdjacentHTML('beforeend', `<span class="caret">${icon('chevronDown', 12)}</span>`)
      b.setAttribute('aria-haspopup', 'menu')
      return b
    }

    // paragraph style dropdown
    this.styleBtn = h('button', { class: 'tb-style', type: 'button', title: 'Stile del paragrafo', 'aria-haspopup': 'menu' }, h('span', { class: 'tb-style-label' }, 'Testo normale'), h('span', { class: 'caret', html: icon('chevronDown', 12) }))
    this.styleBtn.addEventListener('mousedown', (e) => e.preventDefault())
    this.styleBtn.addEventListener('click', () => {
      const st = app.activeState()
      const current = st.codeBlock ? 'code' : st.heading
      openMenu(
        this.styleBtn,
        STYLES.map((s) => ({
          html: `<span class="style-preview style-${s.id}">${s.label}</span>`,
          shortcut: s.shortcut,
          checked: s.id === current,
          onClick: () => (s.id === 'code' ? app.format('codeBlock') : app.format('heading', s.id)),
        })),
      )
    })

    root.append(
      group('g-history', btn('undo', 'undo', 'Annulla', 'Ctrl+Z'), btn('redo', 'redo', 'Ripeti', 'Ctrl+Y')),
      group('g-style', this.styleBtn),
      group(
        'g-inline',
        btn('bold', 'bold', 'Grassetto', 'Ctrl+B'),
        btn('italic', 'italic', 'Corsivo', 'Ctrl+I'),
        btn('underline', 'underline', 'Sottolineato', 'Ctrl+U'),
        btn('strike', 'strike', 'Barrato', 'Ctrl+Maiusc+X'),
        btn('superscript', 'superscript', 'Apice', 'Ctrl+.'),
        btn('subscript', 'subscript', 'Pedice', 'Ctrl+,'),
        optional(btn('highlight', 'highlight', 'Evidenziato', 'Ctrl+Maiusc+H')),
        btn('code', 'code', 'Codice in linea', 'Ctrl+E'),
        optional(btn('clearFormatting', 'clear', 'Cancella formattazione')),
      ),
      group(
        'g-lists',
        btn('bulletList', 'bulletList', 'Elenco puntato', 'Ctrl+Maiusc+8'),
        btn('orderedList', 'orderedList', 'Elenco numerato', 'Ctrl+Maiusc+7'),
        btn('taskList', 'taskList', 'Elenco di attività (caselle)', 'Ctrl+Maiusc+9'),
        optional(btn('outdent', 'outdent', 'Riduci rientro', 'Maiusc+Tab')),
        optional(btn('indent', 'indent', 'Aumenta rientro', 'Tab')),
      ),
      group(
        'g-blocks',
        btn('blockquote', 'quote', 'Citazione', 'Ctrl+Maiusc+B'),
        dropBtn('alert', 'callout', 'Riquadro (Nota, Suggerimento, Attenzione…)', (b) =>
          openMenu(b, alertMenuItems((t) => app.format('alert', t), app.activeState().alert)),
        ),
        btn('codeBlock', 'codeBlock', 'Blocco di codice', 'Ctrl+Alt+C'),
        dropBtn('table', 'table', 'Tabella', (b) => this.openTableMenu(b)),
        btn('link', 'link', 'Link', 'Ctrl+K', () => app.command('link')),
        btn('image', 'image', 'Immagine', null, () => app.command('image')),
        dropBtn('math', 'formula', 'Formula matematica', (b) =>
          openMenu(b, [
            { label: 'Formula nel testo  ($…$)', icon: 'formula', shortcut: 'Ctrl+Maiusc+M', onClick: () => app.command('math') },
            { label: 'Formula a blocco  ($$…$$)', icon: 'formula', onClick: () => app.command('mathBlock') },
          ]),
        ),
        btn('symbols', 'symbol', 'Simboli speciali', null, (b) => openSymbolPicker(b, (ch) => app.format('insertText', ch))),
        dropBtn('insertMore', 'more', 'Altro', (b) =>
          openMenu(b, [
            { label: 'Evidenziato', icon: 'highlight', shortcut: 'Ctrl+Maiusc+H', onClick: () => app.format('highlight') },
            { label: 'Cancella formattazione', icon: 'clear', onClick: () => app.format('clearFormatting') },
            { label: 'Aumenta rientro', icon: 'indent', shortcut: 'Tab', onClick: () => app.format('indent') },
            { label: 'Riduci rientro', icon: 'outdent', shortcut: 'Maiusc+Tab', onClick: () => app.format('outdent') },
            '-',
            { label: 'Linea orizzontale', icon: 'hr', onClick: () => app.format('hr') },
            { label: 'Interruzione di pagina (PDF)', icon: 'pageBreak', onClick: () => app.format('pageBreak') },
            '-',
            { label: 'Trova e sostituisci', icon: 'search', shortcut: 'Ctrl+F', onClick: () => app.command('find') },
            { label: 'Struttura del documento', icon: 'outline', shortcut: 'Ctrl+Maiusc+O', onClick: () => app.command('toggleOutline') },
            { label: 'Vista a pagine', icon: 'pages', shortcut: 'Ctrl+Maiusc+P', checked: !!app.settings.showPages, onClick: () => app.command('togglePages') },
            { label: 'Imposta pagina…', icon: 'pdf', onClick: () => app.command('pageSetup') },
            { label: 'Copia come testo formattato (Word, e-mail)', icon: 'copy', onClick: () => app.command('copyHtml') },
          ]),
        ),
      ),
      h('div', { class: 'tb-spacer' }),
      group(
        'g-view',
        optional(btn('find', 'search', 'Trova e sostituisci', 'Ctrl+F', () => app.command('find'))),
        optional(btn('outline', 'outline', 'Struttura del documento', 'Ctrl+Maiusc+O', () => app.command('toggleOutline'))),
        optional(btn('pages', 'pages', 'Vista a pagine: i fogli come nel PDF', 'Ctrl+Maiusc+P', () => app.command('togglePages'))),
      ),
    )

    const modes = [
      ['wysiwyg', 'modeRendered', 'Impaginato', 'Vista impaginata: leggi e modifica il documento formattato (Ctrl+1)'],
      ['source', 'modeSource', 'Sorgente', 'Vista sorgente: il testo Markdown originale (Ctrl+2)'],
      ['split', 'modeSplit', 'Affiancato', 'Sorgente e anteprima affiancate (Ctrl+3)'],
    ]
    this.modeBtns = new Map()
    const seg = h('div', { class: 'mode-switch', role: 'radiogroup', 'aria-label': 'Vista' })
    for (const [id, ic, label, title] of modes) {
      const b = h('button', { class: 'mode-btn', type: 'button', role: 'radio', title, 'data-mode': id, html: icon(ic, 16) + `<span>${label}</span>` })
      b.addEventListener('click', () => app.setMode(id))
      this.modeBtns.set(id, b)
      seg.append(b)
    }
    const pdf = h('button', { class: 'tb-pdf', type: 'button', title: 'Esporta in PDF (Ctrl+Maiusc+E)', html: icon('pdf', 16) + '<span>PDF</span>' })
    pdf.addEventListener('click', () => app.command('exportPdf'))
    root.append(group('g-mode', seg), group('g-pdf', pdf))
  }

  openTableMenu(anchor) {
    const app = this.app
    const st = app.activeState()
    const extra =
      st.table && app.mode === 'wysiwyg'
        ? [
            { label: 'Inserisci riga sopra', icon: 'arrowUp', onClick: () => app.format('tableAddRowBefore') },
            { label: 'Inserisci riga sotto', icon: 'arrowDown', onClick: () => app.format('tableAddRowAfter') },
            { label: 'Inserisci colonna a sinistra', icon: 'outdent', onClick: () => app.format('tableAddColBefore') },
            { label: 'Inserisci colonna a destra', icon: 'indent', onClick: () => app.format('tableAddColAfter') },
            '-',
            { label: 'Allinea colonna a sinistra', icon: 'alignLeft', onClick: () => app.format('tableAlign', 'left') },
            { label: 'Allinea colonna al centro', icon: 'alignCenter', onClick: () => app.format('tableAlign', 'center') },
            { label: 'Allinea colonna a destra', icon: 'alignRight', onClick: () => app.format('tableAlign', 'right') },
            '-',
            { label: 'Elimina riga', icon: 'trash', onClick: () => app.format('tableDeleteRow') },
            { label: 'Elimina colonna', icon: 'trash', onClick: () => app.format('tableDeleteCol') },
            { label: 'Elimina tabella', icon: 'trash', onClick: () => app.format('tableDelete') },
          ]
        : []
    openTablePicker(anchor, (size) => app.format('table', size), extra)
  }

  update(st, { mode, readOnly }) {
    for (const id of TOGGLES) {
      const b = this.buttons.get(id)
      if (!b) continue
      const on = !!st[id]
      b.classList.toggle('is-active', on)
      b.setAttribute('aria-pressed', on ? 'true' : 'false')
    }
    this.buttons.get('blockquote').classList.toggle('is-active', st.blockquote && !st.alert)
    this.buttons.get('alert').classList.toggle('is-active', !!st.alert)
    this.buttons.get('codeBlock').classList.toggle('is-active', !!st.codeBlock)
    this.buttons.get('table').classList.toggle('is-active', !!st.table)
    this.buttons.get('undo').disabled = !st.canUndo || readOnly
    this.buttons.get('redo').disabled = !st.canRedo || readOnly
    const style = st.codeBlock ? STYLES[7] : STYLES.find((s) => s.id === st.heading) || STYLES[0]
    this.styleBtn.querySelector('.tb-style-label').textContent = style.label
    for (const [id, b] of this.modeBtns) {
      b.classList.toggle('is-active', id === mode)
      b.setAttribute('aria-checked', id === mode ? 'true' : 'false')
    }
    this.root.classList.toggle('is-readonly', !!readOnly)
  }

  setOutlineActive(on) {
    this.buttons.get('outline').classList.toggle('is-active', on)
  }

  setPagesActive(on) {
    const b = this.buttons.get('pages')
    b.classList.toggle('is-active', on)
    b.setAttribute('aria-pressed', on ? 'true' : 'false')
  }
}
