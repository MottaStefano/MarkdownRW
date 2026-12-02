// Formatting toolbar shared by the visual and the source editor.
import { icon } from './icons.js'
import { h, openMenu, openTablePicker, openSymbolPicker, alertMenuItems } from './dialogs.js'
import { t, kbd } from '../i18n/i18n.js'

const STYLES = [
  { id: 0, label: t('Testo normale'), shortcut: kbd('Ctrl+Alt+0') },
  { id: 1, label: t('Titolo 1'), shortcut: kbd('Ctrl+Alt+1') },
  { id: 2, label: t('Titolo 2'), shortcut: kbd('Ctrl+Alt+2') },
  { id: 3, label: t('Titolo 3'), shortcut: kbd('Ctrl+Alt+3') },
  { id: 4, label: t('Titolo 4'), shortcut: kbd('Ctrl+Alt+4') },
  { id: 5, label: t('Titolo 5'), shortcut: kbd('Ctrl+Alt+5') },
  { id: 6, label: t('Titolo 6'), shortcut: kbd('Ctrl+Alt+6') },
  { id: 'code', label: t('Blocco di codice'), shortcut: kbd('Ctrl+Alt+C') },
]

const escapeHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const TOGGLES = ['bold', 'italic', 'underline', 'strike', 'superscript', 'subscript', 'highlight', 'code', 'bulletList', 'orderedList', 'taskList', 'link']

export class Toolbar {
  constructor(root, app) {
    this.app = app
    this.root = root
    this.buttons = new Map()
    root.innerHTML = ''
    root.setAttribute('role', 'toolbar')
    root.setAttribute('aria-label', t('Formattazione'))

    const group = (cls, ...items) => h('div', { class: 'tb-group ' + cls }, ...items)
    const btn = (id, ic, label, shortcut, onClick) => {
      const b = h('button', {
        class: 'tb-btn',
        type: 'button',
        title: shortcut ? `${label} (${kbd(shortcut)})` : label,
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
    this.styleBtn = h('button', { class: 'tb-style', type: 'button', title: t('Stile del paragrafo'), 'aria-haspopup': 'menu' }, h('span', { class: 'tb-style-label' }, t('Testo normale')), h('span', { class: 'caret', html: icon('chevronDown', 12) }))
    this.styleBtn.addEventListener('mousedown', (e) => e.preventDefault())
    this.styleBtn.addEventListener('click', () => {
      const st = app.activeState()
      const current = st.codeBlock ? 'code' : st.heading
      openMenu(
        this.styleBtn,
        STYLES.map((s) => ({
          html: `<span class="style-preview style-${s.id}">${escapeHtml(s.label)}</span>`,
          shortcut: s.shortcut,
          checked: s.id === current,
          onClick: () => (s.id === 'code' ? app.format('codeBlock') : app.format('heading', s.id)),
        })),
      )
    })

    root.append(
      group('g-history', btn('undo', 'undo', t('undo::Annulla'), 'Ctrl+Z'), btn('redo', 'redo', t('Ripeti'), 'Ctrl+Y')),
      group('g-style', this.styleBtn),
      group(
        'g-inline',
        btn('bold', 'bold', t('Grassetto'), 'Ctrl+B'),
        btn('italic', 'italic', t('Corsivo'), 'Ctrl+I'),
        btn('underline', 'underline', t('Sottolineato'), 'Ctrl+U'),
        btn('strike', 'strike', t('Barrato'), 'Ctrl+Maiusc+X'),
        btn('superscript', 'superscript', t('Apice'), 'Ctrl+.'),
        btn('subscript', 'subscript', t('Pedice'), 'Ctrl+,'),
        optional(btn('highlight', 'highlight', t('Evidenziato'), 'Ctrl+Maiusc+H')),
        btn('code', 'code', t('Codice in linea'), 'Ctrl+E'),
        optional(btn('clearFormatting', 'clear', t('Cancella formattazione'))),
      ),
      group(
        'g-lists',
        btn('bulletList', 'bulletList', t('Elenco puntato'), 'Ctrl+Maiusc+8'),
        btn('orderedList', 'orderedList', t('Elenco numerato'), 'Ctrl+Maiusc+7'),
        btn('taskList', 'taskList', t('Elenco di attività (caselle)'), 'Ctrl+Maiusc+9'),
        optional(btn('outdent', 'outdent', t('Riduci rientro'), 'Maiusc+Tab')),
        optional(btn('indent', 'indent', t('Aumenta rientro'), 'Tab')),
      ),
      group(
        'g-blocks',
        btn('blockquote', 'quote', t('Citazione'), 'Ctrl+Maiusc+B'),
        dropBtn('alert', 'callout', t('Riquadro (Nota, Suggerimento, Attenzione…)'), (b) =>
          openMenu(b, alertMenuItems((type) => app.format('alert', type), app.activeState().alert)),
        ),
        btn('codeBlock', 'codeBlock', t('Blocco di codice'), 'Ctrl+Alt+C'),
        dropBtn('table', 'table', t('Tabella'), (b) => this.openTableMenu(b)),
        btn('link', 'link', t('Link'), 'Ctrl+K', () => app.command('link')),
        btn('image', 'image', t('Immagine'), null, () => app.command('image')),
        btn('comment', 'comment', t('Nuovo commento'), 'Ctrl+Alt+M', () => app.command('comment')),
        dropBtn('math', 'formula', t('Formula matematica'), (b) =>
          openMenu(b, [
            { label: t('Formula nel testo') + '  ($…$)', icon: 'formula', shortcut: kbd('Ctrl+Maiusc+M'), onClick: () => app.command('math') },
            { label: t('Formula a blocco') + '  ($$…$$)', icon: 'formula', onClick: () => app.command('mathBlock') },
          ]),
        ),
        btn('symbols', 'symbol', t('Simboli speciali'), null, (b) => openSymbolPicker(b, (ch) => app.format('insertText', ch))),
        dropBtn('insertMore', 'more', t('Altro'), (b) =>
          openMenu(b, [
            { label: t('Evidenziato'), icon: 'highlight', shortcut: kbd('Ctrl+Maiusc+H'), onClick: () => app.format('highlight') },
            { label: t('Cancella formattazione'), icon: 'clear', onClick: () => app.format('clearFormatting') },
            { label: t('Aumenta rientro'), icon: 'indent', shortcut: kbd('Tab'), onClick: () => app.format('indent') },
            { label: t('Riduci rientro'), icon: 'outdent', shortcut: kbd('Maiusc+Tab'), onClick: () => app.format('outdent') },
            '-',
            { label: t('Linea orizzontale'), icon: 'hr', onClick: () => app.format('hr') },
            { label: t('Interruzione di pagina (PDF)'), icon: 'pageBreak', onClick: () => app.format('pageBreak') },
            '-',
            { label: t('Trova e sostituisci'), icon: 'search', shortcut: kbd('Ctrl+F'), onClick: () => app.command('find') },
            { label: t('Struttura del documento'), icon: 'outline', shortcut: kbd('Ctrl+Maiusc+O'), onClick: () => app.command('toggleOutline') },
            { label: t('Vista a pagine'), icon: 'pages', shortcut: kbd('Ctrl+Maiusc+P'), checked: !!app.settings.showPages, onClick: () => app.command('togglePages') },
            { label: t('Imposta pagina…'), icon: 'pdf', onClick: () => app.command('pageSetup') },
            { label: t('Copia come testo formattato (Word, e-mail)'), icon: 'copy', onClick: () => app.command('copyHtml') },
          ]),
        ),
      ),
      h('div', { class: 'tb-spacer' }),
      group(
        'g-view',
        optional(btn('find', 'search', t('Trova e sostituisci'), 'Ctrl+F', () => app.command('find'))),
        optional(btn('outline', 'outline', t('Struttura del documento'), 'Ctrl+Maiusc+O', () => app.command('toggleOutline'))),
        optional(btn('pages', 'pages', t('Vista a pagine: i fogli come nel PDF'), 'Ctrl+Maiusc+P', () => app.command('togglePages'))),
        optional(btn('comments', 'comments', t('Commenti a margine'), null, () => app.command('toggleComments'))),
      ),
    )

    const modes = [
      ['wysiwyg', 'modeRendered', t('Impaginato'), t('Vista impaginata: leggi e modifica il documento formattato ({key})', { key: kbd('Ctrl+1') })],
      ['source', 'modeSource', t('Sorgente'), t('Vista sorgente: il testo Markdown originale ({key})', { key: kbd('Ctrl+2') })],
      ['split', 'modeSplit', t('Affiancato'), t('Sorgente e anteprima affiancate ({key})', { key: kbd('Ctrl+3') })],
    ]
    this.modeBtns = new Map()
    const seg = h('div', { class: 'mode-switch', role: 'radiogroup', 'aria-label': t('Vista') })
    for (const [id, ic, label, title] of modes) {
      const b = h('button', { class: 'mode-btn', type: 'button', role: 'radio', title, 'data-mode': id, html: icon(ic, 16) + `<span>${escapeHtml(label)}</span>` })
      b.addEventListener('click', () => app.setMode(id))
      this.modeBtns.set(id, b)
      seg.append(b)
    }
    const pdf = h('button', { class: 'tb-pdf', type: 'button', title: t('Esporta in PDF ({key})', { key: kbd('Ctrl+Maiusc+E') }), html: icon('pdf', 16) + '<span>PDF</span>' })
    pdf.addEventListener('click', () => app.command('exportPdf'))
    root.append(group('g-mode', seg), group('g-pdf', pdf))
  }

  openTableMenu(anchor) {
    const app = this.app
    const st = app.activeState()
    const extra =
      st.table && app.mode === 'wysiwyg'
        ? [
            { label: t('Inserisci riga sopra'), icon: 'arrowUp', onClick: () => app.format('tableAddRowBefore') },
            { label: t('Inserisci riga sotto'), icon: 'arrowDown', onClick: () => app.format('tableAddRowAfter') },
            { label: t('Inserisci colonna a sinistra'), icon: 'outdent', onClick: () => app.format('tableAddColBefore') },
            { label: t('Inserisci colonna a destra'), icon: 'indent', onClick: () => app.format('tableAddColAfter') },
            '-',
            { label: t('Allinea colonna a sinistra'), icon: 'alignLeft', onClick: () => app.format('tableAlign', 'left') },
            { label: t('Allinea colonna al centro'), icon: 'alignCenter', onClick: () => app.format('tableAlign', 'center') },
            { label: t('Allinea colonna a destra'), icon: 'alignRight', onClick: () => app.format('tableAlign', 'right') },
            '-',
            { label: t('Elimina riga'), icon: 'trash', onClick: () => app.format('tableDeleteRow') },
            { label: t('Elimina colonna'), icon: 'trash', onClick: () => app.format('tableDeleteCol') },
            { label: t('Elimina tabella'), icon: 'trash', onClick: () => app.format('tableDelete') },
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

  setCommentsActive(on) {
    const b = this.buttons.get('comments')
    b.classList.toggle('is-active', on)
    b.setAttribute('aria-pressed', on ? 'true' : 'false')
  }

  setPagesActive(on) {
    const b = this.buttons.get('pages')
    b.classList.toggle('is-active', on)
    b.setAttribute('aria-pressed', on ? 'true' : 'false')
  }
}
