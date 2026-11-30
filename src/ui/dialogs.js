// Modal dialogs, dropdown menus and popovers.
import { icon } from './icons.js'
import { SYMBOL_GROUPS } from './symbols.js'
import { renderKatex } from '../markdown/render.js'
import { ALERT_ICONS } from '../markdown/plugins/render-extras.js'
import { t, kbd, locale, language, LANGUAGES } from '../i18n/i18n.js'

export function h(tag, attrs = {}, ...children) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue
    if (k === 'class') e.className = v
    else if (k === 'html') e.innerHTML = v
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v)
    else if (k === 'dataset') Object.assign(e.dataset, v)
    else if (v === true) e.setAttribute(k, '')
    else e.setAttribute(k, v)
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue
    e.append(c instanceof Node ? c : document.createTextNode(String(c)))
  }
  return e
}

let openModals = 0
export const isModalOpen = () => openModals > 0

// ---------------------------------------------------------------- modal

export function openModal({ title, body, buttons = [], width = 520, className = '', initialFocus, onKeydown }) {
  return new Promise((resolve) => {
    const prevFocus = document.activeElement
    const backdrop = h('div', { class: 'modal-backdrop' })
    const close = (value) => {
      backdrop.remove()
      openModals--
      document.removeEventListener('keydown', onKey, true)
      prevFocus?.focus?.()
      resolve(value)
    }
    const footer = h('div', { class: 'modal-footer' })
    for (const b of buttons) {
      if (b === 'spacer') {
        footer.append(h('span', { class: 'spacer' }))
        continue
      }
      const btn = h('button', { class: 'btn' + (b.primary ? ' btn-primary' : '') + (b.danger ? ' btn-danger' : ''), type: 'button' }, b.label)
      btn.addEventListener('click', async () => {
        if (b.onClick) {
          const r = await b.onClick(close)
          if (r === false) return
          if (r !== undefined) return close(r)
        }
        if ('value' in b) close(typeof b.value === 'function' ? b.value() : b.value)
      })
      if (b.primary) btn.dataset.primary = '1'
      footer.append(btn)
    }
    const modal = h(
      'div',
      { class: 'modal ' + className, role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: `width:min(${width}px, calc(100vw - 32px))` },
      h('div', { class: 'modal-header' }, h('h2', {}, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('Chiudi'), html: icon('close'), onclick: () => close(null) })),
      h('div', { class: 'modal-body' }, body),
      buttons.length ? footer : null,
    )
    backdrop.append(modal)
    backdrop.addEventListener('mousedown', (e) => {
      if (e.target === backdrop) close(null)
    })
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        e.stopPropagation()
        close(null)
      } else if (e.key === 'Enter' && !e.shiftKey && e.target.tagName !== 'TEXTAREA' && e.target.tagName !== 'BUTTON') {
        const primary = footer.querySelector('[data-primary]')
        if (primary) {
          e.preventDefault()
          primary.click()
        }
      }
      onKeydown?.(e, close)
    }
    document.addEventListener('keydown', onKey, true)
    document.body.append(backdrop)
    openModals++
    requestAnimationFrame(() => {
      const target = initialFocus ? modal.querySelector(initialFocus) : modal.querySelector('input, textarea, select, button.btn-primary')
      target?.focus()
      if (target && target.select && target.tagName === 'INPUT') target.select()
    })
  })
}

function field(label, input, hint) {
  return h('label', { class: 'field' }, h('span', { class: 'field-label' }, label), input, hint ? h('span', { class: 'field-hint' }, hint) : null)
}

export function messageDialog({ title, message, detail, buttons }) {
  return openModal({
    title,
    width: 460,
    body: h('div', { class: 'message' }, h('p', {}, message), detail ? h('p', { class: 'muted' }, detail) : null),
    buttons: buttons || [{ label: t('OK'), primary: true, value: true }],
  })
}

// ---------------------------------------------------------------- link

export function linkDialog({ text = '', href = '', title = '', canRemove = false, browse }) {
  const textIn = h('input', { type: 'text', value: text, placeholder: t('Testo del link') })
  const hrefIn = h('input', { type: 'text', class: 'link-href', value: href, placeholder: t('https://… oppure percorso/file.md') })
  const titleIn = h('input', { type: 'text', value: title, placeholder: t('Facoltativo, compare passando sopra col mouse') })
  const row = h('div', { class: 'input-row' }, hrefIn)
  if (browse) {
    row.append(
      h('button', {
        class: 'btn',
        type: 'button',
        onclick: async () => {
          const p = await browse()
          if (p) {
            hrefIn.value = p
            if (!textIn.value) textIn.value = p.split('/').pop()
          }
        },
      }, t('Sfoglia…')),
    )
  }
  const buttons = []
  if (canRemove) buttons.push({ label: t('Rimuovi link'), danger: true, value: { remove: true } }, 'spacer')
  buttons.push(
    { label: t('Annulla'), value: null },
    {
      label: t('OK'),
      primary: true,
      onClick: () => {
        const v = hrefIn.value.trim()
        if (!v) {
          hrefIn.focus()
          hrefIn.classList.add('invalid')
          return false
        }
        return { text: textIn.value, href: v, title: titleIn.value.trim() }
      },
    },
  )
  return openModal({
    title: href ? t('Modifica link') : t('Inserisci link'),
    body: h('div', { class: 'form' }, field(t('Testo'), textIn), field(t('Indirizzo'), row, t('Un indirizzo web, un percorso relativo (es. docs/guida.md) o un\'ancora (es. #introduzione).')), field(t('Titolo'), titleIn)),
    buttons,
    // with text already selected, the next thing to type is the address
    initialFocus: text && !href ? '.link-href' : null,
  })
}

// ---------------------------------------------------------------- image

export function imageDialog({ src = '', alt = '', title = '', browse, resolve }) {
  const srcIn = h('input', { type: 'text', value: src, placeholder: t('percorso/immagine.png oppure https://…') })
  const altIn = h('input', { type: 'text', value: alt, placeholder: t('Descrizione dell\'immagine') })
  const titleIn = h('input', { type: 'text', value: title, placeholder: t('Facoltativo') })
  const preview = h('div', { class: 'image-preview' })
  const refresh = () => {
    preview.innerHTML = ''
    const v = srcIn.value.trim()
    if (v) preview.append(h('img', { src: resolve ? resolve(v) : v, alt: '' }))
  }
  srcIn.addEventListener('change', refresh)
  srcIn.addEventListener('input', () => {
    clearTimeout(srcIn._t)
    srcIn._t = setTimeout(refresh, 300)
  })
  refresh()
  const row = h('div', { class: 'input-row' }, srcIn)
  if (browse) {
    row.append(
      h('button', {
        class: 'btn',
        type: 'button',
        onclick: async () => {
          const p = await browse()
          if (p) {
            srcIn.value = p
            refresh()
          }
        },
      }, t('Sfoglia…')),
    )
  }
  return openModal({
    title: src ? t('Modifica immagine') : t('Inserisci immagine'),
    body: h('div', { class: 'form' }, field(t('Immagine'), row), field(t('Testo alternativo'), altIn), field(t('Titolo'), titleIn), preview),
    buttons: [
      { label: t('Annulla'), value: null },
      {
        label: t('OK'),
        primary: true,
        onClick: () => {
          const v = srcIn.value.trim()
          if (!v) {
            srcIn.classList.add('invalid')
            srcIn.focus()
            return false
          }
          return { src: v, alt: altIn.value.replace(/([\[\]\\])/g, '\\$1'), title: titleIn.value.trim() }
        },
      },
    ],
  })
}

// ---------------------------------------------------------------- math

const MATH_SNIPPETS = [
  ['x²', 'x^{2}'], ['xᵢ', 'x_{i}'], ['a/b', '\\frac{a}{b}'], ['√x', '\\sqrt{x}'], ['ⁿ√x', '\\sqrt[n]{x}'], ['∑', '\\sum_{i=1}^{n}'],
  ['∏', '\\prod_{i=1}^{n}'], ['∫', '\\int_{a}^{b}'], ['lim', '\\lim_{x \\to \\infty}'], ['∂', '\\partial'], ['∞', '\\infty'],
  ['α', '\\alpha'], ['β', '\\beta'], ['γ', '\\gamma'], ['δ', '\\delta'], ['Δ', '\\Delta'], ['θ', '\\theta'], ['λ', '\\lambda'],
  ['μ', '\\mu'], ['π', '\\pi'], ['σ', '\\sigma'], ['ω', '\\omega'], ['±', '\\pm'], ['×', '\\times'], ['·', '\\cdot'], ['≤', '\\leq'],
  ['≥', '\\geq'], ['≠', '\\neq'], ['≈', '\\approx'], ['→', '\\rightarrow'], ['⇌', '\\rightleftharpoons'], [t('media x̄'), '\\bar{x}'],
  [t('vettore'), '\\vec{v}'], ['( )', '\\left( \\right)'], [t('matrice'), '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}'],
  [t('sistema'), `\\begin{cases} x & \\text{${t('se')} } x > 0 \\\\ 0 & \\text{${t('altrimenti')}} \\end{cases}`], [t('testo'), `\\text{${t('testo')}}`],
  ['H₂O', '\\mathrm{H_2O}'],
]

export function mathDialog({ latex = '', display = false, editing = false }) {
  const ta = h('textarea', { class: 'math-input', rows: '4', spellcheck: 'false', placeholder: t('Scrivi la formula in LaTeX, ad esempio: E = mc^2') })
  ta.value = latex
  const preview = h('div', { class: 'math-preview' })
  let isDisplay = display
  const modeInline = h('button', { type: 'button', class: 'seg-btn' }, t('Nel testo'))
  const modeBlock = h('button', { type: 'button', class: 'seg-btn' }, t('A blocco (centrata)'))
  const setMode = (d) => {
    isDisplay = d
    modeInline.classList.toggle('is-active', !d)
    modeBlock.classList.toggle('is-active', d)
    refresh()
  }
  modeInline.onclick = () => setMode(false)
  modeBlock.onclick = () => setMode(true)
  const refresh = () => {
    const v = ta.value.trim()
    if (!v) {
      preview.innerHTML = ''
      preview.append(h('span', { class: 'muted' }, t('Anteprima della formula')))
      return
    }
    renderKatex(v, isDisplay, preview)
  }
  ta.addEventListener('input', refresh)
  const insertSnippet = (s) => {
    const { selectionStart: a, selectionEnd: b, value } = ta
    ta.value = value.slice(0, a) + s + value.slice(b)
    ta.focus()
    ta.selectionStart = ta.selectionEnd = a + s.length
    refresh()
  }
  const snippets = h(
    'div',
    { class: 'snippets' },
    MATH_SNIPPETS.map(([label, s]) => h('button', { type: 'button', class: 'chip', title: s, onclick: () => insertSnippet(s) }, label)),
  )
  setMode(display)
  return openModal({
    title: editing ? t('Modifica formula') : t('Inserisci formula'),
    width: 640,
    className: 'math-dialog',
    body: h(
      'div',
      { class: 'form' },
      editing ? null : h('div', { class: 'segmented' }, modeInline, modeBlock),
      ta,
      snippets,
      preview,
      h('p', { class: 'field-hint' }, t('Sintassi LaTeX, la stessa usata da GitHub ($…$ nel testo, $$…$$ a blocco). {key} per confermare.', { key: kbd('Ctrl+Invio') })),
    ),
    buttons: [
      { label: t('Annulla'), value: null },
      { label: editing ? t('Aggiorna') : t('Inserisci'), primary: true, onClick: () => ({ latex: ta.value.trim(), display: isDisplay }) },
    ],
    initialFocus: 'textarea',
    onKeydown: (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        document.querySelector('.math-dialog [data-primary]')?.click()
      }
    },
  })
}

// ---------------------------------------------------------------- floating menus & popovers

let activePopover = null

export function closePopover() {
  if (activePopover) {
    const p = activePopover
    activePopover = null
    p.close()
  }
}

export function openPopover(anchor, content, { className = '', align = 'start', onClose } = {}) {
  closePopover()
  const pop = h('div', { class: 'popover ' + className, role: 'menu' }, content)
  document.body.append(pop)
  const place = () => {
    const r = anchor.getBoundingClientRect()
    const pw = pop.offsetWidth
    const ph = pop.offsetHeight
    let left = align === 'end' ? r.right - pw : r.left
    left = Math.max(8, Math.min(left, window.innerWidth - pw - 8))
    let top = r.bottom + 4
    if (top + ph > window.innerHeight - 8) top = Math.max(8, r.top - ph - 4)
    pop.style.left = left + 'px'
    pop.style.top = top + 'px'
  }
  place()
  anchor.setAttribute('aria-expanded', 'true')
  const onDown = (e) => {
    if (!pop.contains(e.target) && !anchor.contains(e.target)) closePopover()
  }
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      closePopover()
      anchor.focus()
    }
  }
  setTimeout(() => {
    document.addEventListener('mousedown', onDown, true)
    document.addEventListener('keydown', onKey, true)
  })
  window.addEventListener('resize', closePopover, { once: true })
  activePopover = {
    el: pop,
    close() {
      pop.remove()
      anchor.setAttribute('aria-expanded', 'false')
      document.removeEventListener('mousedown', onDown, true)
      document.removeEventListener('keydown', onKey, true)
      onClose?.()
    },
  }
  return pop
}

/** items: { label, icon?, html?, shortcut?, checked?, disabled?, onClick } | '-' | { heading } */
export function openMenu(anchor, items, opts = {}) {
  const list = h('div', { class: 'menu' })
  const buttons = []
  for (const it of items) {
    if (it === '-') {
      list.append(h('div', { class: 'menu-sep' }))
      continue
    }
    if (it.heading) {
      list.append(h('div', { class: 'menu-heading' }, it.heading))
      continue
    }
    const b = h(
      'button',
      { class: 'menu-item' + (it.checked ? ' is-checked' : '') + (it.className ? ' ' + it.className : ''), type: 'button', role: 'menuitem', disabled: !!it.disabled },
      h('span', { class: 'menu-icon', html: it.icon ? icon(it.icon, 16) : it.iconHtml || (it.checked ? icon('check', 16) : '') }),
      it.html ? h('span', { class: 'menu-label', html: it.html }) : h('span', { class: 'menu-label' }, it.label),
      it.shortcut ? h('span', { class: 'menu-shortcut' }, it.shortcut) : null,
    )
    b.addEventListener('click', () => {
      closePopover()
      it.onClick?.()
    })
    buttons.push(b)
    list.append(b)
  }
  list.addEventListener('keydown', (e) => {
    const i = buttons.indexOf(document.activeElement)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      buttons[(i + 1) % buttons.length]?.focus()
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      buttons[(i - 1 + buttons.length) % buttons.length]?.focus()
    }
  })
  const pop = openPopover(anchor, list, opts)
  requestAnimationFrame(() => (buttons.find((b) => !b.disabled) || buttons[0])?.focus())
  return pop
}

export function alertMenuItems(onPick, current) {
  const items = [
    ['note', t('Nota')],
    ['tip', t('Suggerimento')],
    ['important', t('Importante')],
    ['warning', t('Attenzione')],
    ['caution', t('Cautela')],
  ].map(([id, label]) => ({
    label,
    iconHtml: `<span class="alert-icon alert-${id}">${ALERT_ICONS[id]}</span>`,
    checked: current === id,
    onClick: () => onPick(id),
  }))
  items.push('-', { label: t('Citazione semplice'), icon: 'quote', checked: current === '', onClick: () => onPick(null) })
  return items
}

// ---------------------------------------------------------------- table size picker

export function openTablePicker(anchor, onPick, extraItems = []) {
  const ROWS = 8
  const COLS = 10
  const label = h('div', { class: 'grid-label' }, t('Inserisci tabella'))
  const grid = h('div', { class: 'table-grid', style: `grid-template-columns: repeat(${COLS}, 18px)` })
  const cells = []
  const mark = (r, c) => {
    cells.forEach((cell) => cell.classList.toggle('on', cell._r <= r && cell._c <= c))
    label.textContent = t('{c} × {r}  (colonne × righe, la prima è l\'intestazione)', { c, r })
  }
  for (let r = 1; r <= ROWS; r++) {
    for (let c = 1; c <= COLS; c++) {
      const cell = h('button', { class: 'table-cell', type: 'button', 'aria-label': t('{c} colonne, {r} righe', { c, r }) })
      cell._r = r
      cell._c = c
      cell.addEventListener('mouseenter', () => mark(r, c))
      cell.addEventListener('focus', () => mark(r, c))
      cell.addEventListener('click', () => {
        closePopover()
        onPick({ rows: r, cols: c })
      })
      cells.push(cell)
      grid.append(cell)
    }
  }
  const content = h('div', { class: 'table-picker' }, label, grid)
  if (extraItems.length) {
    const menu = h('div', { class: 'menu' })
    for (const it of extraItems) {
      if (it === '-') {
        menu.append(h('div', { class: 'menu-sep' }))
        continue
      }
      menu.append(
        h(
          'button',
          {
            class: 'menu-item',
            type: 'button',
            onclick: () => {
              closePopover()
              it.onClick()
            },
          },
          h('span', { class: 'menu-icon', html: it.icon ? icon(it.icon, 16) : '' }),
          h('span', { class: 'menu-label' }, it.label),
        ),
      )
    }
    content.prepend(menu, h('div', { class: 'menu-sep' }))
  }
  return openPopover(anchor, content, { className: 'table-popover' })
}

// ---------------------------------------------------------------- symbol picker

const RECENT_KEY = 'mdrw.recentSymbols'

function loadRecent() {
  try {
    return JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
  } catch {
    return []
  }
}

export function openSymbolPicker(anchor, onPick) {
  const searchIn = h('input', { type: 'search', class: 'symbol-search', placeholder: t('Cerca un simbolo (es. freccia, alfa, gradi)…') })
  const tabs = h('div', { class: 'symbol-tabs' })
  const grid = h('div', { class: 'symbol-grid' })
  const nameLine = h('div', { class: 'symbol-name' }, t('Clicca un simbolo per inserirlo'))
  let group = 0
  const pick = (ch) => {
    const recent = [ch, ...loadRecent().filter((c) => c !== ch)].slice(0, 16)
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(recent))
    } catch {
      /* ignore */
    }
    onPick(ch)
  }
  const show = (items) => {
    grid.innerHTML = ''
    for (const [ch, name] of items) {
      const b = h('button', { class: 'symbol', type: 'button', title: name }, ch)
      b.addEventListener('mouseenter', () => (nameLine.textContent = `${ch}  ${name}`))
      b.addEventListener('click', () => pick(ch))
      grid.append(b)
    }
    if (!items.length) grid.append(h('div', { class: 'muted' }, t('Nessun simbolo trovato')))
  }
  const groups = [...SYMBOL_GROUPS]
  const recent = loadRecent()
  if (recent.length) {
    const all = new Map(SYMBOL_GROUPS.flatMap((g) => g.items))
    groups.unshift({ name: t('Recenti'), items: recent.map((c) => [c, all.get(c) || '']) })
  }
  const selectGroup = (i) => {
    group = i
    ;[...tabs.children].forEach((t, k) => t.classList.toggle('is-active', k === i))
    show(groups[i].items)
  }
  groups.forEach((g, i) => tabs.append(h('button', { type: 'button', class: 'tab', onclick: () => selectGroup(i) }, g.name)))
  searchIn.addEventListener('input', () => {
    const q = searchIn.value.trim().toLowerCase()
    if (!q) return selectGroup(group)
    ;[...tabs.children].forEach((t) => t.classList.remove('is-active'))
    show(SYMBOL_GROUPS.flatMap((g) => g.items).filter(([ch, name]) => name.toLowerCase().includes(q) || ch === q))
  })
  selectGroup(0)
  const pop = openPopover(anchor, h('div', { class: 'symbol-picker' }, searchIn, tabs, grid, nameLine), { className: 'symbol-popover', align: 'end' })
  requestAnimationFrame(() => searchIn.focus())
  return pop
}

// ---------------------------------------------------------------- PDF export

export const PAGE_SIZES = [
  { id: 'A4', label: 'A4', w: 210, h: 297 },
  { id: 'A3', label: 'A3', w: 297, h: 420 },
  { id: 'A5', label: 'A5', w: 148, h: 210 },
  { id: 'B5', label: 'B5', w: 176, h: 250 },
  { id: 'Letter', label: 'Letter (USA)', w: 215.9, h: 279.4 },
  { id: 'Legal', label: 'Legal (USA)', w: 215.9, h: 355.6 },
  { id: 'Tabloid', label: 'Tabloid', w: 279.4, h: 431.8 },
  { id: 'custom', label: t('Personalizzato') },
]

export const MARGIN_PRESETS = { normal: 20, narrow: 12.7, wide: 30, none: 0 }

export const DEFAULT_PDF_OPTIONS = {
  pageSize: 'A4',
  customWidth: 210,
  customHeight: 297,
  landscape: false,
  margins: 'normal',
  marginTop: 20,
  marginRight: 20,
  marginBottom: 20,
  marginLeft: 20,
  font: 'sans',
  fontSize: 11,
  headerTitle: false,
  pageNumbers: true,
  outline: true,
  background: true,
  frontMatter: false,
  openAfter: true,
}

export function resolvePdfGeometry(o) {
  const size = PAGE_SIZES.find((s) => s.id === o.pageSize) || PAGE_SIZES[0]
  let w = size.id === 'custom' ? Number(o.customWidth) || 210 : size.w
  let hgt = size.id === 'custom' ? Number(o.customHeight) || 297 : size.h
  if (o.landscape) [w, hgt] = [hgt, w]
  const m =
    o.margins === 'custom'
      ? { top: +o.marginTop || 0, right: +o.marginRight || 0, bottom: +o.marginBottom || 0, left: +o.marginLeft || 0 }
      : (() => {
          const v = MARGIN_PRESETS[o.margins] ?? 20
          return { top: v, right: v, bottom: v, left: v }
        })()
  if (o.headerTitle) m.top = Math.max(m.top, 14)
  if (o.pageNumbers) m.bottom = Math.max(m.bottom, 14)
  return { width: w, height: hgt, margins: m }
}

export function pdfDialog(initial, { title = t('Esporta in PDF'), confirmLabel = t('Esporta PDF…') } = {}) {
  const o = { ...DEFAULT_PDF_OPTIONS, ...(initial || {}) }
  const select = (options, value) => {
    const s = h('select')
    for (const [v, l] of options) s.append(h('option', { value: v, selected: v === value }, l))
    return s
  }
  const size = select(PAGE_SIZES.map((s) => [s.id, s.w ? `${s.label}  (${fmt(s.w)} × ${fmt(s.h)} mm)` : s.label]), o.pageSize)
  const cw = h('input', { type: 'number', min: '50', max: '2000', step: '1', value: o.customWidth })
  const ch = h('input', { type: 'number', min: '50', max: '2000', step: '1', value: o.customHeight })
  const customRow = h('div', { class: 'inline-fields' }, h('span', {}, t('Larghezza')), cw, h('span', {}, 'mm   ' + t('Altezza')), ch, h('span', {}, 'mm'))
  const portrait = h('button', { type: 'button', class: 'seg-btn' }, t('Verticale'))
  const landscape = h('button', { type: 'button', class: 'seg-btn' }, t('Orizzontale'))
  const margins = select(
    [
      ['normal', t('Normali ({size} mm)', { size: fmt(MARGIN_PRESETS.normal) })],
      ['narrow', t('Stretti ({size} mm)', { size: fmt(MARGIN_PRESETS.narrow) })],
      ['wide', t('Ampi ({size} mm)', { size: fmt(MARGIN_PRESETS.wide) })],
      ['none', t('Nessuno')],
      ['custom', t('Personalizzati…')],
    ],
    o.margins,
  )
  const mIn = ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'].map((k) =>
    h('input', { type: 'number', min: '0', max: '100', step: '0.5', value: o[k], 'data-key': k }),
  )
  const marginRow = h(
    'div',
    { class: 'margin-grid' },
    h('span', {}, t('Sopra')), mIn[0], h('span', {}, t('Sotto')), mIn[2],
    h('span', {}, t('Sinistra')), mIn[3], h('span', {}, t('Destra')), mIn[1],
    h('span', { class: 'field-hint' }, t('valori in millimetri')),
  )
  const font = select(
    [
      ['sans', t('Senza grazie (come GitHub)')],
      ['serif', t('Con grazie (stile libro)')],
    ],
    o.font,
  )
  const fontSize = select([9, 10, 10.5, 11, 12, 13, 14].map((n) => [String(n), fmt(n) + ' pt']), String(o.fontSize))
  const check = (label, key) => {
    const c = h('input', { type: 'checkbox', checked: !!o[key] })
    c.addEventListener('change', () => {
      o[key] = c.checked
      drawPreview()
    })
    return h('label', { class: 'check' }, c, h('span', {}, label))
  }
  const page = h('div', { class: 'page-shape' }, h('div', { class: 'page-content' }, h('div', { class: 'page-header-line' }), h('div', { class: 'page-lines' }), h('div', { class: 'page-footer-line' })))
  const geo = h('div', { class: 'page-geo' })
  function fmt(n) {
    return (Math.round(n * 10) / 10).toLocaleString(locale(), { useGrouping: false, maximumFractionDigits: 1 })
  }
  const drawPreview = () => {
    o.pageSize = size.value
    o.customWidth = +cw.value
    o.customHeight = +ch.value
    o.margins = margins.value
    mIn.forEach((i) => (o[i.dataset.key] = +i.value))
    o.font = font.value
    o.fontSize = +fontSize.value
    customRow.hidden = size.value !== 'custom'
    marginRow.hidden = margins.value !== 'custom'
    portrait.classList.toggle('is-active', !o.landscape)
    landscape.classList.toggle('is-active', o.landscape)
    const g = resolvePdfGeometry(o)
    const scale = 150 / Math.max(g.width, g.height)
    page.style.width = g.width * scale + 'px'
    page.style.height = g.height * scale + 'px'
    const inner = page.firstChild
    inner.style.inset = `${g.margins.top * scale}px ${g.margins.right * scale}px ${g.margins.bottom * scale}px ${g.margins.left * scale}px`
    inner.querySelector('.page-header-line').hidden = !o.headerTitle
    inner.querySelector('.page-footer-line').hidden = !o.pageNumbers
    geo.textContent = `${fmt(g.width)} × ${fmt(g.height)} mm`
  }
  portrait.onclick = () => {
    o.landscape = false
    drawPreview()
  }
  landscape.onclick = () => {
    o.landscape = true
    drawPreview()
  }
  ;[size, margins, font, fontSize].forEach((s) => s.addEventListener('change', drawPreview))
  ;[cw, ch, ...mIn].forEach((i) => i.addEventListener('input', drawPreview))
  drawPreview()

  const body = h(
    'div',
    { class: 'pdf-dialog-body' },
    h(
      'div',
      { class: 'form' },
      field(t('Formato pagina'), size),
      customRow,
      h('div', { class: 'field' }, h('span', { class: 'field-label' }, t('Orientamento')), h('div', { class: 'segmented' }, portrait, landscape)),
      field(t('Margini'), margins),
      marginRow,
      h('div', { class: 'two-cols' }, field(t('Carattere'), font), field(t('Dimensione testo'), fontSize)),
      h(
        'div',
        { class: 'checks' },
        check(t('Numeri di pagina in basso'), 'pageNumbers'),
        check(t('Titolo del documento in alto'), 'headerTitle'),
        check(t('Segnalibri dai titoli (indice del PDF)'), 'outline'),
        check(t('Stampa colori di sfondo (codice, tabelle)'), 'background'),
        check(t('Includi l\'intestazione YAML (front matter)'), 'frontMatter'),
        check(t('Apri il PDF al termine'), 'openAfter'),
      ),
    ),
    h('div', { class: 'pdf-preview' }, page, geo),
  )
  return openModal({
    title,
    width: 720,
    className: 'pdf-dialog',
    body,
    buttons: [
      { label: t('Annulla'), value: null },
      { label: confirmLabel, primary: true, onClick: () => ({ ...o }) },
    ],
    initialFocus: 'select',
  })
}

// ---------------------------------------------------------------- settings

export function settingsDialog(settings, { desktop }) {
  const s = { ...settings }
  const select = (options, value, onChange) => {
    const el = h('select')
    for (const [v, l] of options) el.append(h('option', { value: v, selected: v === value }, l))
    el.addEventListener('change', () => onChange(el.value))
    return el
  }
  const check = (label, key, hint) => {
    const c = h('input', { type: 'checkbox', checked: !!s[key] })
    c.addEventListener('change', () => (s[key] = c.checked))
    return h('label', { class: 'check' }, c, h('span', {}, label), hint ? h('span', { class: 'field-hint' }, hint) : null)
  }
  const body = h(
    'div',
    { class: 'form' },
    desktop
      ? field(
          language() === 'en' ? 'Language' : t('Lingua') + ' (Language)',
          select(
            [['auto', t('Automatica (lingua di Windows)')], ...LANGUAGES.map((l) => [l.id, l.name])],
            s.language || 'auto',
            (v) => (s.language = v),
          ),
        )
      : null,
    field(
      t('Tema'),
      select(
        [
          ['system', t('Come il sistema')],
          ['light', t('Chiaro')],
          ['dark', t('Scuro')],
        ],
        s.theme,
        (v) => (s.theme = v),
      ),
    ),
    field(
      t('Vista all\'apertura di un file'),
      select(
        [
          ['wysiwyg', t('Impaginato')],
          ['source', t('Sorgente')],
          ['split', t('Affiancato')],
          ['last', t('L\'ultima usata')],
        ],
        s.defaultMode,
        (v) => (s.defaultMode = v),
      ),
    ),
    field(
      t('Dimensione del testo nell\'editor'),
      select(
        [80, 90, 100, 110, 120, 135, 150].map((n) => [String(n), n + '%']),
        String(s.zoom),
        (v) => (s.zoom = +v),
      ),
    ),
    field(
      t('Larghezza della pagina'),
      select(
        [
          ['narrow', t('Stretta (come un libro)')],
          ['normal', t('Normale (come GitHub)')],
          ['wide', t('Ampia')],
        ],
        s.pageWidth,
        (v) => (s.pageWidth = v),
      ),
    ),
    h(
      'div',
      { class: 'checks' },
      check(t('Numeri di riga nella vista Sorgente'), 'lineNumbers'),
      check(t('A capo automatico nella vista Sorgente'), 'wrap'),
      check(t('Correttore ortografico'), 'spellcheck'),
      desktop ? check(t('Apri i file in sola lettura'), 'openReadOnly', t('Utile se usi l\'app soprattutto per leggere: il lucchetto in basso sblocca la modifica.')) : null,
    ),
    field(t('Cartella per le immagini incollate'), h('input', { type: 'text', value: s.imageFolder, oninput: (e) => (s.imageFolder = e.target.value.trim() || 'images') }), t('Relativa al file Markdown. Le immagini incollate con {key} vengono salvate lì.', { key: kbd('Ctrl+V') })),
  )
  return openModal({
    title: t('Impostazioni'),
    width: 560,
    body,
    buttons: [
      { label: t('Annulla'), value: null },
      { label: t('Salva'), primary: true, onClick: () => s },
    ],
  })
}

export function aboutDialog({ version, desktop }) {
  return openModal({
    title: t('Informazioni su Markdown RW'),
    width: 480,
    body: h(
      'div',
      { class: 'about' },
      h('div', { class: 'about-logo', html: '<span>M</span><span class="arrow">↓</span>' }),
      h('p', {}, h('strong', {}, 'Markdown RW'), ' ' + t('versione {version}', { version: version || '1.0.0' })),
      h('p', { class: 'muted' }, t('Lettore ed editor di file Markdown con vista impaginata in stile GitHub, vista sorgente, barra di formattazione ed esportazione in PDF.')),
      desktop ? null : h('p', { class: 'muted' }, t('Versione web: apri e salva i file con il browser.')),
      h('p', { class: 'muted' }, t('Software libero con licenza MIT.')),
      h(
        'details',
        { class: 'about-licenses' },
        h('summary', {}, t('Componenti open source')),
        h(
          'ul',
          {},
          ...[
            [t('Electron e Chromium'), t('MIT, BSD e altre')],
            ['TipTap, ProseMirror', 'MIT'],
            ['CodeMirror', 'MIT'],
            ['markdown-it, markdown-it-footnote, markdown-it-emoji', 'MIT'],
            ['KaTeX', 'MIT'],
            ['Mermaid', 'MIT'],
            ['highlight.js, lowlight', 'BSD-3-Clause, MIT'],
            ['DOMPurify', 'Apache-2.0 / MPL-2.0'],
            ['github-markdown-css', 'MIT'],
            [t('elkjs (disposizione ELK dei diagrammi)'), 'EPL-2.0'],
          ].map(([name, lic]) => h('li', {}, h('span', {}, name), h('span', { class: 'muted' }, lic))),
        ),
        h('p', { class: 'muted' }, t("L'elenco completo, con il testo delle licenze, è nel file THIRD_PARTY_NOTICES.md nella cartella del programma.")),
      ),
    ),
    buttons: [{ label: t('Chiudi'), primary: true, value: true }],
  })
}
