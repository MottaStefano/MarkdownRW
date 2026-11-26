// Find & replace bar (works with the visual and the source editor).
import { icon } from './icons.js'
import { h } from './dialogs.js'

export class FindBar {
  constructor(root, app) {
    this.app = app
    this.root = root
    this.opts = { caseSensitive: false, wholeWord: false, regex: false }
    this.findIn = h('input', { type: 'text', class: 'find-input', placeholder: 'Trova', 'aria-label': 'Trova', spellcheck: 'false' })
    this.replaceIn = h('input', { type: 'text', class: 'find-input', placeholder: 'Sostituisci con', 'aria-label': 'Sostituisci con', spellcheck: 'false' })
    this.count = h('span', { class: 'find-count' })
    const optBtn = (key, ic, label) => {
      const b = h('button', { class: 'icon-btn small', type: 'button', title: label, 'aria-label': label, 'aria-pressed': 'false', html: icon(ic, 16) })
      b.addEventListener('click', () => {
        this.opts[key] = !this.opts[key]
        b.classList.toggle('is-active', this.opts[key])
        b.setAttribute('aria-pressed', String(this.opts[key]))
        this.run()
      })
      return b
    }
    const iconBtn = (ic, label, fn) => h('button', { class: 'icon-btn small', type: 'button', title: label, 'aria-label': label, html: icon(ic, 16), onclick: fn })
    this.replaceRow = h(
      'div',
      { class: 'find-row' },
      this.replaceIn,
      h('button', { class: 'btn small', type: 'button', onclick: () => this.replaceOne() }, 'Sostituisci'),
      h('button', { class: 'btn small', type: 'button', onclick: () => this.replaceAll() }, 'Sostituisci tutto'),
    )
    this.toggleReplaceBtn = iconBtn('chevronDown', 'Mostra sostituzione', () => this.setReplaceVisible(this.replaceRow.hidden))
    root.append(
      h(
        'div',
        { class: 'find-inner' },
        this.toggleReplaceBtn,
        h(
          'div',
          { class: 'find-rows' },
          h(
            'div',
            { class: 'find-row' },
            this.findIn,
            optBtn('caseSensitive', 'caseSensitive', 'Maiuscole/minuscole'),
            optBtn('wholeWord', 'wholeWord', 'Parola intera'),
            optBtn('regex', 'regex', 'Espressione regolare'),
            this.count,
            iconBtn('arrowUp', 'Precedente (Maiusc+Invio)', () => this.step(-1)),
            iconBtn('arrowDown', 'Successivo (Invio)', () => this.step(1)),
            iconBtn('close', 'Chiudi (Esc)', () => this.close()),
          ),
          this.replaceRow,
        ),
      ),
    )
    this.findIn.addEventListener('input', () => {
      clearTimeout(this.t)
      this.t = setTimeout(() => this.run(), 120)
    })
    this.findIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        this.step(e.shiftKey ? -1 : 1)
      } else if (e.key === 'Escape') {
        e.preventDefault()
        this.close()
      }
    })
    this.replaceIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault()
        if (e.ctrlKey) this.replaceAll()
        else this.replaceOne()
      } else if (e.key === 'Escape') {
        e.preventDefault()
        this.close()
      }
    })
    this.root.hidden = true
    this.setReplaceVisible(false)
  }

  get isOpen() {
    return !this.root.hidden
  }

  setReplaceVisible(on) {
    this.replaceRow.hidden = !on
    this.toggleReplaceBtn.classList.toggle('is-open', on)
    this.toggleReplaceBtn.title = on ? 'Nascondi sostituzione' : 'Mostra sostituzione'
  }

  open({ replace = false } = {}) {
    const sel = this.app.editor().getSelectionInfo()
    if (sel && sel.text && !sel.text.includes('\n') && sel.text.length < 200) this.findIn.value = sel.text
    this.root.hidden = false
    this.setReplaceVisible(replace || !this.replaceRow.hidden)
    this.findIn.focus()
    this.findIn.select()
    this.run()
  }

  close() {
    if (this.root.hidden) return
    this.root.hidden = true
    this.app.editor().clearSearch()
    this.app.editor().focus()
  }

  query() {
    return { term: this.findIn.value, ...this.opts, replace: this.replaceIn.value }
  }

  show(info) {
    if (!this.findIn.value) this.count.textContent = ''
    else if (!info || !info.count) this.count.textContent = 'Nessun risultato'
    else this.count.textContent = `${info.current >= 0 ? info.current + 1 : '–'} di ${info.count}`
    this.findIn.classList.toggle('no-results', !!this.findIn.value && (!info || !info.count))
  }

  run() {
    if (this.root.hidden) return
    this.show(this.app.editor().search(this.query()))
  }

  step(dir) {
    if (!this.findIn.value) return
    this.show(this.app.editor().searchNext(dir))
  }

  replaceOne() {
    if (this.app.readOnly) return
    this.show(this.app.editor().replace(this.replaceIn.value))
  }

  replaceAll() {
    if (this.app.readOnly || !this.findIn.value) return
    const res = this.app.editor().replaceAll(this.replaceIn.value)
    this.show(res)
    if (res && res.replaced) this.app.toast(`${res.replaced} sostituzioni eseguite`)
  }
}
