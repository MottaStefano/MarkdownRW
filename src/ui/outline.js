// "Struttura" side panel: clickable list of the document headings.
import { h } from './dialogs.js'
import { t } from '../i18n/i18n.js'

export class Outline {
  constructor(root, { onPick }) {
    this.root = root
    this.onPick = onPick
    this.list = h('nav', { class: 'outline-list', 'aria-label': t('Struttura del documento') })
    root.append(h('div', { class: 'outline-title' }, t('Struttura')), this.list)
    this.lastKey = ''
  }

  update(headings) {
    // positions are part of the key: after edits above a heading the
    // entries must point to the new position
    const key = headings.map((x) => `${x.level}:${x.pos ?? x.line}:${x.text}`).join('\n')
    if (key === this.lastKey) return
    this.lastKey = key
    this.list.innerHTML = ''
    if (!headings.length) {
      this.list.append(h('p', { class: 'outline-empty' }, t('Nessun titolo nel documento. Usa "Titolo 1, 2, 3…" dal menu degli stili per creare la struttura.')))
      return
    }
    const min = Math.min(...headings.map((x) => x.level))
    for (const item of headings) {
      const b = h(
        'button',
        { class: `outline-item level-${item.level}`, type: 'button', style: `padding-left:${10 + (item.level - min) * 14}px`, title: item.text },
        item.text || t('(titolo vuoto)'),
      )
      b.addEventListener('click', () => this.onPick(item))
      this.list.append(b)
    }
  }
}
