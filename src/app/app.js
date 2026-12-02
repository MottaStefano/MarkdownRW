// Application controller: documents, modes, commands, dialogs, status bar.
import { WysiwygEditor } from '../editor/wysiwyg.js'
import { SourceEditor } from '../editor/source.js'
import { PreviewPane } from '../editor/preview.js'
import { PageView } from '../editor/pages.js'
import { CommentRail } from '../editor/comments.js'
import { Toolbar } from '../ui/toolbar.js'
import { FindBar } from '../ui/findbar.js'
import { Outline } from '../ui/outline.js'
import {
  h, linkDialog, imageDialog, mathDialog, pdfDialog, settingsDialog, aboutDialog, messageDialog,
  resolvePdfGeometry, DEFAULT_PDF_OPTIONS, isModalOpen, closePopover, openSymbolPicker, openModal,
} from '../ui/dialogs.js'
import { icon } from '../ui/icons.js'
import { platform, isDesktop } from './platform.js'
import { normalizeText, denormalizeText, textStats, markdownToPlainText } from '../markdown/text-io.js'
import { setDocumentBase, getDocumentBase, resolveAssetUrl, resolveLocalPath, isWebUrl } from './assets.js'
import { renderMarkdown, enhance, waitForImages } from '../markdown/render.js'
import { slugify } from '../markdown/plugins/render-extras.js'
import { t, tn, kbd, locale, language } from '../i18n/i18n.js'
import githubLightCss from 'github-markdown-css/github-markdown-light.css?inline'
import contentCss from '../styles/content.css?inline'
import guideIt from '../../docs/guide/it.md?raw'
import guideEn from '../../docs/guide/en.md?raw'
import guideFr from '../../docs/guide/fr.md?raw'
import guideEs from '../../docs/guide/es.md?raw'
import guideDe from '../../docs/guide/de.md?raw'
import guideZh from '../../docs/guide/zh.md?raw'

// the built-in guide, in the interface language
const guideText = { it: guideIt, en: guideEn, fr: guideFr, es: guideEs, de: guideDe, zh: guideZh }[language()] || guideEn

const DEFAULT_SETTINGS = {
  theme: 'system',
  defaultMode: 'wysiwyg',
  lastMode: 'wysiwyg',
  zoom: 100,
  pageWidth: 'normal',
  lineNumbers: false,
  wrap: true,
  spellcheck: true,
  openReadOnly: false,
  imageFolder: 'images',
  showOutline: false,
  showPages: false,
  showComments: true,
  pdf: { ...DEFAULT_PDF_OPTIONS },
}

const HEAVY_BLOCK = 6000 // pieces of one paragraph (see WysiwygEditor.heaviestBlock)
const PAGED_LIMIT = 2000 // top-level blocks: beyond, the page view would slow down typing
const MD_EXT = /\.(md|markdown|mdown|mkd|mkdn|mdwn|mdtxt|mdtext|txt)$/i
const MODE_LABELS = { wysiwyg: t('Impaginato'), source: t('Sorgente'), split: t('Affiancato') }
const untitledName = () => t('Senza titolo') + '.md'

const $ = (sel) => document.querySelector(sel)

function escapeHtml(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
}

function basename(p) {
  return p ? p.split(/[\\/]/).pop() : ''
}

export class App {
  constructor() {
    this.mode = 'wysiwyg'
    this.readOnly = false
    this.dirty = false
    this.outlineVisible = false
    this.doc = { path: null, name: untitledName(), eol: '\n', savedEol: '\n', bom: false, encoding: 'utf8', savedText: '' }
    this.settings = { ...DEFAULT_SETTINGS }
    this.uiFrame = 0
  }

  // ================================================================ startup

  async init() {
    const stored = (await platform.getSettings()) || {}
    this.settings = { ...DEFAULT_SETTINGS, ...stored, pdf: { ...DEFAULT_PDF_OPTIONS, ...(stored.pdf || {}) } }

    this.els = {
      toolbar: $('#toolbar'),
      findbar: $('#findbar'),
      banner: $('#banner'),
      workspace: $('#workspace'),
      outline: $('#outline'),
      paneW: $('#pane-wysiwyg'),
      paneS: $('#pane-source'),
      paneP: $('#pane-preview'),
      wysiwyg: $('#wysiwyg'),
      source: $('#source'),
      preview: $('#preview'),
      status: $('#statusbar'),
      welcome: $('#welcome'),
    }
    // the static labels of index.html, in the interface language
    this.els.paneW.setAttribute('aria-label', t('Documento impaginato'))
    this.els.paneS.setAttribute('aria-label', t('Sorgente Markdown'))
    this.els.paneP.setAttribute('aria-label', t('Anteprima'))
    const hooks = {
      onChange: () => this.onChange(),
      onSelection: () => this.scheduleUi(),
      command: (id) => this.command(id),
      openLink: (href) => this.openLink(href),
      editMath: (info) => this.editMath(info),
      saveImage: (file) => this.saveImage(file),
      importImage: (file) => this.importImage(file),
      dropFiles: (files) => this.dropFiles(files),
      // text typed in a protected block's source editor is a pending change
      rawInput: () => this.setDirty(true),
      editComment: (pos) => this.comments.edit(pos),
      documentReplaced: () => this.comments?.reset(),
    }
    this.wysiwyg = new WysiwygEditor(this.els.wysiwyg, { scrollEl: this.els.paneW, hooks })
    this.source = new SourceEditor(this.els.source, { hooks })
    this.source.setOptions({ lineNumbers: this.settings.lineNumbers, wrap: this.settings.wrap })
    this.preview = new PreviewPane(this.els.preview, this.els.paneP, { onLink: (href) => this.openLink(href) })
    this.toolbar = new Toolbar(this.els.toolbar, this)
    this.findbar = new FindBar(this.els.findbar, this)
    this.outline = new Outline(this.els.outline, { onPick: (item) => this.revealHeading(item) })
    this.buildStatusBar()
    this.buildLinkBubble()
    this.pages = new PageView({
      pane: this.els.paneW,
      editor: this.wysiwyg.editor,
      onChange: () => {
        this.updatePageInfo()
        this.comments?.schedule()
      },
    })
    this.comments = new CommentRail({
      pane: this.els.paneW,
      editor: this.wysiwyg.editor,
      pages: this.pages,
      readOnly: () => this.readOnly,
      notify: (message) => this.toast(message),
      onInput: () => this.setDirty(true),
    })
    this.els.paneW.addEventListener('scroll', () => this.pages.enabled && this.schedulePageInfo(), { passive: true })
    this.applyAppearance()
    this.bindGlobalEvents()

    platform.onMenu((id, arg) => this.command(id, arg))
    platform.onOpenDocument((doc) => this.openPayload(doc))
    platform.onExternalChange((doc) => this.onExternalChange(doc))
    platform.onSaveAndClose(async () => {
      if (await this.save()) platform.closeWindow()
    })

    platform.onLanguageChanged(() => this.reloadForLanguage())
    const reloaded = this.takeReloadState()
    // (asked also after a reload: it tells the main process the window is ready)
    const initial = await platform.getInitialDocument()
    if (reloaded) this.restoreReloadState(reloaded)
    else if (initial && initial.guide) this.openGuide()
    else if (initial && initial.recovered) this.loadRecovered(initial)
    else if (initial) this.loadDocument(initial)
    else if (!isDesktop && new URLSearchParams(location.search).has('guida')) this.openGuide()
    else this.loadDocument({ path: null, name: untitledName(), text: '' })
    this.setOutlineVisible(!!this.settings.showOutline)
    if (isDesktop) {
      setInterval(() => this.flushRecovery(), 20000)
      window.addEventListener('blur', () => this.flushRecovery())
    }
    document.body.classList.add('is-ready')
  }

  // ================================================================ change of language

  // The interface is built in one language: a new language reloads the page,
  // which finds the document, its unsaved changes, the view and the position
  // again (only the undo history is lost).
  reloadForLanguage() {
    const state = {
      doc: { ...this.doc },
      untitled: !this.doc.path && this.doc.name === untitledName(),
      text: this.dirty ? this.getMarkdown() : null,
      mode: this.mode,
      readOnly: this.readOnly,
      recoveryId: this.recoveryId,
      recoveryText: this.recoveryText,
      scroll: this.captureScroll(),
      outline: this.outlineVisible,
    }
    try {
      sessionStorage.setItem('mdrw-reload', JSON.stringify(state))
    } catch {
      return
    }
    platform.reloadWindow()
  }

  takeReloadState() {
    try {
      const raw = sessionStorage.getItem('mdrw-reload')
      sessionStorage.removeItem('mdrw-reload')
      return raw ? JSON.parse(raw) : null
    } catch {
      return null
    }
  }

  restoreReloadState(state) {
    const d = state.doc
    // the guide that was not changed comes back in the new language
    if (d.untitledGuide && state.text == null) return this.openGuide()
    const name = state.untitled ? untitledName() : d.untitledGuide ? t('Guida a Markdown RW') + '.md' : d.name
    this.loadDocument({ path: d.path, name, text: d.savedText, untitledGuide: d.untitledGuide })
    Object.assign(this.doc, d, { name })
    this.updateEncodingInfo()
    if (state.recoveryId) {
      this.recoveryId = state.recoveryId
      this.recoveryText = state.recoveryText
    }
    if (state.text != null) {
      this.wysiwyg.setMarkdown(state.text)
      this.source.setText(state.text)
      this.preview.invalidate()
      this.setDirty(true)
    }
    if (state.mode !== this.mode) this.applyMode(state.mode)
    this.setReadOnly(!!state.readOnly)
    this.applyPageView()
    this.afterChange()
    this.refreshOutline(true)
    this.updateTitle()
    this.updateWelcome()
    if (!this.doc.path) platform.setDocInfo({ name: this.doc.name })
    requestAnimationFrame(() => requestAnimationFrame(() => this.restoreScroll(state.scroll)))
  }

  // ================================================================ recovery of unsaved changes

  newRecoveryId() {
    if (this.recoveryId && this.recoveryText != null) platform.clearRecovery(this.recoveryId)
    this.recoveryId = 'r' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10)
    this.recoveryText = null
  }

  flushRecovery() {
    if (!isDesktop || !this.recoveryId) return
    if (this.dirty) {
      const md = this.getMarkdown()
      if (md === this.recoveryText) return
      platform.saveRecovery({ id: this.recoveryId, text: md, eol: this.doc.eol, bom: this.doc.bom, encoding: this.doc.encoding })
      this.recoveryText = md
    } else if (this.recoveryText != null) {
      platform.clearRecovery(this.recoveryId)
      this.recoveryText = null
    }
  }

  loadRecovered(payload) {
    const original = { ...payload }
    delete original.recovered
    this.loadDocument(original)
    // keep writing to the same recovery file: it is removed only once the
    // changes are saved or discarded
    if (payload.recovered.id) this.recoveryId = payload.recovered.id
    const n = normalizeText(payload.recovered.text || '')
    if (payload.recovered.eol) this.doc.eol = payload.recovered.eol
    this.wysiwyg.setMarkdown(n.text)
    this.source.setText(n.text)
    this.preview.invalidate()
    if (this.mode === 'split') this.preview.update(n.text, true)
    this.applyPageView()
    this.afterChange()
    this.refreshOutline(true)
    this.updateWelcome()
    if (!this.dirty) return
    const when = payload.recovered.savedAt ? new Date(payload.recovered.savedAt).toLocaleString(locale()) : ''
    const message = when
      ? t('Ho recuperato le modifiche non salvate del {when}, dopo una chiusura imprevista.', { when })
      : t('Ho recuperato le modifiche non salvate, dopo una chiusura imprevista.')
    this.showBanner('recovered', message, [
      { label: t('Salva'), onClick: () => this.save() },
      { label: t('Scarta le modifiche'), onClick: () => this.loadDocument(original) },
    ])
    this.flushRecovery()
  }

  // ================================================================ document state

  editor() {
    return this.mode === 'wysiwyg' ? this.wysiwyg : this.source
  }

  getMarkdown() {
    return this.mode === 'wysiwyg' ? this.wysiwyg.getMarkdown() : this.source.getText()
  }

  activeState() {
    return this.editor().getActiveState()
  }

  isReusable() {
    return !this.doc.path && !this.dirty && !this.getMarkdown().trim()
  }

  loadDocument(payload, { keepView = false } = {}) {
    this.newRecoveryId()
    this.hideBanner('recovered')
    const n = normalizeText(payload.text || '')
    const eol = payload.path ? n.eol : '\n'
    this.doc = {
      path: payload.path || null,
      name: payload.name || basename(payload.path) || untitledName(),
      eol,
      savedEol: eol,
      bom: !!payload.bom || n.bom,
      encoding: payload.encoding || 'utf8',
      savedText: n.text,
      untitledGuide: !!payload.untitledGuide,
      repair: payload.invalid > 0,
    }
    setDocumentBase(this.doc.path)
    if (!this.doc.path) platform.setDocInfo({ name: this.doc.name })
    this.updateEncodingInfo()
    const scroll = keepView ? this.captureScroll() : null
    this.wysiwyg.setMarkdown(n.text)
    this.source.setText(n.text)
    this.preview.invalidate()
    let wanted = keepView ? this.mode : this.settings.defaultMode === 'last' ? this.settings.lastMode || 'wysiwyg' : this.settings.defaultMode
    // thousands of lines with no empty line between them (a log, a list of
    // values) are one single paragraph: the source view handles it without effort
    const heavy = !keepView && wanted !== 'source' && this.wysiwyg.heaviestBlock() > HEAVY_BLOCK
    if (heavy) wanted = 'source'
    this.applyMode(wanted)
    this.warnPagesTooLong()
    this.setReadOnly(keepView ? this.readOnly : !!payload.binary || (isDesktop && !!this.settings.openReadOnly && !!this.doc.path))
    this.dirty = false
    platform.setDirty(false)
    this.updateTitle()
    this.afterChange()
    this.refreshOutline(true)
    this.scheduleUi()
    if (scroll) requestAnimationFrame(() => this.restoreScroll(scroll))
    else {
      this.els.paneW.scrollTop = 0
      this.els.paneP.scrollTop = 0
    }
    this.updateWelcome(true)
    this.hideBanner('encoding')
    this.hideBanner('binary')
    this.hideBanner('heavy')
    if (heavy) {
      this.showBanner('heavy', t('Questo documento contiene un paragrafo di migliaia di righe: è aperto nella vista Sorgente, dove resta fluido.'), [
        { label: t('Ho capito'), onClick: () => {} },
      ])
    }
    if (payload.binary) {
      // a program, an image or another non-text file with a .md name: one key
      // press and a save would ruin it
      this.showBanner('binary', t('Questo file non sembra un file di testo (contiene dati binari). Per non rovinarlo è aperto in sola lettura.'), [
        { label: t('Modifica comunque'), onClick: () => this.setReadOnly(false) },
      ])
    }
    if (payload.invalid > 0) {
      this.showBanner(
        'encoding',
        tn(
          'Il file non è UTF-8 valido: un carattere non leggibile è indicato con il simbolo �. Se salvi, il file verrà scritto in UTF-8 corretto con quel simbolo al loro posto.',
          'Il file non è UTF-8 valido: {n} caratteri non leggibili sono indicati con il simbolo �. Se salvi, il file verrà scritto in UTF-8 corretto con quel simbolo al loro posto.',
          payload.invalid,
        ),
        [{ label: t('Ho capito'), onClick: () => {} }],
      )
    }
    if (n.text.trim() === '' && !this.readOnly) requestAnimationFrame(() => this.editor().focus())
  }

  // ================================================================ start screen

  async updateWelcome(refresh = false) {
    const w = this.els.welcome
    if (refresh) this.welcomeDismissed = false
    if (!this.wysiwyg.editor.isEmpty) this.welcomeDismissed = true
    const show = this.mode === 'wysiwyg' && !this.doc.path && !this.doc.untitledGuide && !this.welcomeDismissed
    if (!show) {
      w.hidden = true
      return
    }
    if (refresh || w.hidden) await this.renderWelcome()
    w.hidden = !(this.mode === 'wysiwyg' && !this.doc.path && !this.welcomeDismissed && this.wysiwyg.editor.isEmpty)
  }

  async renderWelcome() {
    const w = this.els.welcome
    if (isDesktop) {
      const s = await platform.getSettings()
      this.settings.recent = (s && s.recent) || []
      if (!this.defaultStatus) this.defaultStatus = await platform.getDefaultAppStatus()
    }
    const recent = (this.settings.recent || []).slice(0, 8)
    const action = (ic, label, keys, fn) =>
      h('button', { class: 'welcome-action', type: 'button', onclick: fn }, h('span', { html: icon(ic, 18) }), h('span', {}, label), h('span', { class: 'kbd' }, keys))
    const dir = (p) => p.replace(/[\\/][^\\/]*$/, '')
    w.innerHTML = ''
    w.append(
      h(
        'div',
        { class: 'welcome-card' },
        h(
          'div',
          { class: 'welcome-actions' },
          action('open', t('Apri un file…'), kbd('Ctrl+O'), () => this.command('open')),
          action('help', t('Guida ed esempi'), kbd('F1'), () => this.command('guide')),
        ),
        recent.length
          ? h(
              'div',
              { class: 'welcome-recent' },
              h('div', { class: 'welcome-title' }, t('File recenti')),
              ...recent.map((p) =>
                h(
                  'button',
                  { class: 'recent-item', type: 'button', title: p, onclick: () => this.openPath(p) },
                  h('span', { class: 'recent-name' }, basename(p)),
                  h('span', { class: 'recent-dir' }, dir(p)),
                ),
              ),
            )
          : null,
        this.defaultStatus && this.defaultStatus.supported && !this.defaultStatus.isDefault
          ? h(
              'div',
              { class: 'welcome-tip' },
              h('span', {}, t('Vuoi aprire i file .md con un doppio clic? Imposta Markdown RW come app predefinita.')),
              h('button', { class: 'btn small', type: 'button', onclick: () => this.command('defaultApp') }, t('Imposta…')),
            )
          : null,
      ),
    )
  }

  async showDefaultAppHelp() {
    if (!isDesktop) {
      this.toast(t('Disponibile nell\'app desktop.'))
      return
    }
    const status = await platform.getDefaultAppStatus()
    this.defaultStatus = status
    const body = h(
      'div',
      { class: 'message' },
      status.isDefault
        ? h('p', {}, t('✓ Markdown RW è già l\'app predefinita per i file .md: un doppio clic su un file Markdown lo apre qui.'))
        : h('p', {}, t('Windows lascia scegliere a te il programma predefinito. Il modo più semplice: la prima volta che fai doppio clic su un file .md, Windows chiede quale app usare → scegli Markdown RW e poi "Sempre".')),
      h('p', {}, t('Oppure, dalle impostazioni di Windows:')),
      h(
        'ol',
        { class: 'steps' },
        h('li', {}, t('premi "Apri impostazioni": si apre la pagina di Markdown RW in Impostazioni → App → App predefinite;')),
        h('li', {}, t('fai clic sulla voce .md e scegli Markdown RW;')),
        h('li', {}, t('se usi anche l\'estensione .markdown, ripeti per quella.')),
      ),
      h('p', { class: 'muted' }, t('In alternativa: tasto destro su un file .md → Apri con → Scegli un\'altra app → Markdown RW → Sempre.')),
    )
    const go = await openModal({
      title: t('Aprire i file .md con Markdown RW'),
      width: 520,
      body,
      buttons: [
        { label: t('Chiudi'), value: false },
        { label: t('Apri impostazioni'), primary: true, value: true },
      ],
    })
    if (go) platform.openDefaultApps()
  }

  captureScroll() {
    return { w: this.els.paneW.scrollTop, line: this.mode === 'wysiwyg' ? null : this.source.getTopLine() }
  }

  restoreScroll(s) {
    this.els.paneW.scrollTop = s.w
    if (s.line != null) this.source.scrollToLine(s.line)
  }

  setDirty(dirty) {
    if (dirty === this.dirty) return
    this.dirty = dirty
    platform.setDirty(dirty)
    this.updateTitle()
    if (!dirty) {
      this.flushRecovery()
      this.hideBanner('recovered')
    }
  }

  updateTitle() {
    const name = this.doc.name
    platform.setTitle(`${this.dirty ? '● ' : ''}${name} — Markdown RW`)
    this.st.file.innerHTML = ''
    this.st.file.append(
      h('span', { class: 'sb-dot' + (this.dirty ? ' is-dirty' : ''), title: this.dirty ? t('Modifiche non salvate') : t('Salvato') }),
      h('span', { class: 'sb-name' }, this.doc.path || t('{name} (non salvato)', { name })),
    )
    this.st.file.title = this.doc.path ? t('Mostra il file nella cartella') : t('Il documento non è ancora stato salvato')
  }

  onChange() {
    if (this.mode === 'split') this.preview.update(this.source.getText())
    if (this.mode === 'wysiwyg') this.pages.docChanged()
    if (!this.els.welcome.hidden) this.updateWelcome()
    this.hideBanner('external')
    // The first change after a save marks the document as modified at once:
    // closing the window right after typing must still ask to save.
    if (!this.dirty) this.refreshDirty()
    this.scheduleUi()
    clearTimeout(this.changeTimer)
    this.changeTimer = setTimeout(() => this.afterChange(), 250)
  }

  /** Recomputes the modified state now; returns the current markdown. */
  refreshDirty() {
    const md = this.getMarkdown()
    const pending = this.mode === 'wysiwyg' && this.hasPendingEdits() && this.dirty
    this.setDirty(pending || md !== this.doc.savedText || this.doc.eol !== this.doc.savedEol)
    return md
  }

  /** Applies edits that are not yet in the document (open protected-block editors, a comment being written). */
  commitPending() {
    if (this.mode === 'wysiwyg') {
      this.wysiwyg.commitPendingEdits()
      this.comments.commit()
    }
  }

  hasPendingEdits() {
    return this.wysiwyg.hasPendingEdits() || this.comments.hasPending()
  }

  afterChange() {
    const md = this.refreshDirty()
    // counting the words of a very large document takes a while: not while typing
    clearTimeout(this.statsTimer)
    if (md.length > 1500000) this.statsTimer = setTimeout(() => this.updateStats(), 1500)
    else this.updateStats(md)
    if (this.outlineVisible) this.refreshOutline()
    if (this.pages.enabled && this.settings.pdf.headerTitle) this.pages.setTitle(this.docTitle())
  }

  updateStats(md = this.getMarkdown()) {
    const plain = this.mode === 'wysiwyg' ? this.wysiwyg.getPlainText() : markdownToPlainText(md)
    const { words, chars } = textStats(plain)
    this.st.words.textContent = `${tn('{n} parola', '{n} parole', words)} · ${tn('{n} carattere', '{n} caratteri', chars)}`
  }

  scheduleUi() {
    if (this.uiFrame) return
    this.uiFrame = 1
    queueMicrotask(() => {
      this.uiFrame = 0
      this.updateUi()
    })
  }

  updateUi() {
    let st
    try {
      st = this.activeState()
    } catch {
      return
    }
    this.lastState = st
    this.toolbar.update(st, { mode: this.mode, readOnly: this.readOnly })
    if (this.mode === 'wysiwyg') {
      this.st.cursor.hidden = true
    } else {
      const c = this.source.getCursorInfo()
      this.st.cursor.hidden = false
      this.st.cursor.textContent = t('Riga {line}, col {col}', { line: c.line, col: c.col })
    }
    this.updateLinkBubble(st)
  }

  // ================================================================ modes

  setMode(mode) {
    if (!MODE_LABELS[mode] || mode === this.mode) return
    const prev = this.mode
    let line = 0
    this.commitPending()
    if (prev === 'wysiwyg') {
      const { markdown, blockLines } = this.wysiwyg.getMarkdownWithMap()
      const idx = this.wysiwyg.getTopBlockIndex()
      const hit = blockLines.find((b) => b.index >= idx) || blockLines[blockLines.length - 1]
      line = hit ? hit.line : 0
      if (this.source.getText() !== markdown) this.source.setText(markdown)
    } else {
      line = this.source.getTopLine()
      if (mode === 'wysiwyg') {
        const text = this.source.getText()
        if (this.wysiwyg.getMarkdown() !== text) this.wysiwyg.setMarkdown(text)
      }
    }
    this.applyMode(mode)
    this.updateSettings({ lastMode: mode }, { silent: true })
    requestAnimationFrame(() => {
      if (mode === 'wysiwyg') this.wysiwyg.scrollToBlockIndex(this.wysiwyg.blockIndexForLine(line))
      else {
        this.source.scrollToLine(line)
        if (mode === 'split') requestAnimationFrame(() => this.preview.scrollToLine(line))
      }
      if (!isModalOpen()) this.editor().focus()
    })
    if (this.findbar.isOpen) {
      ;(prev === 'wysiwyg' ? this.wysiwyg : this.source).clearSearch()
      this.findbar.run()
    }
  }

  applyMode(mode) {
    this.mode = mode
    const ws = this.els.workspace
    ws.dataset.mode = mode
    this.els.paneW.hidden = mode !== 'wysiwyg'
    this.els.paneS.hidden = mode === 'wysiwyg'
    this.els.paneP.hidden = mode !== 'split'
    if (mode === 'split') this.preview.update(this.source.getText(), true)
    this.st.mode.textContent = MODE_LABELS[mode]
    // (the document of the visual editor may be a new one: its tables are fitted again)
    this.applyPageView()
    this.comments?.schedule()
    this.refreshOutline(true)
    this.scheduleUi()
    if (this.els.welcome) this.updateWelcome()
  }

  // ================================================================ formatting

  format(name, arg) {
    if (this.readOnly) {
      this.toast(t('Documento in sola lettura: clicca il lucchetto in basso a destra per modificarlo.'))
      return
    }
    this.editor().run(name, arg)
    this.scheduleUi()
  }

  async insertLink() {
    if (this.readOnly) return this.format('noop')
    const ed = this.editor()
    const info = ed.getSelectionInfo()
    const res = await linkDialog({
      text: info.text,
      href: info.link ? info.link.href : '',
      title: info.link ? info.link.title : '',
      canRemove: !!info.link,
      browse: isDesktop ? () => platform.pickFile() : null,
    })
    if (!res) return ed.focus()
    if (res.remove) return ed.run('unlink')
    ed.run('link', res)
  }

  async insertImage() {
    if (this.readOnly) return this.format('noop')
    const ed = this.editor()
    const img = ed.getSelectionInfo().image
    const res = await imageDialog({
      src: img ? img.src : '',
      alt: img ? img.alt : '',
      title: img ? img.title : '',
      browse: isDesktop ? () => platform.pickImage() : null,
      resolve: resolveAssetUrl,
    })
    if (!res) return ed.focus()
    ed.run('image', res)
  }

  async insertMath(display) {
    if (this.readOnly) return this.format('noop')
    const res = await mathDialog({ latex: '', display })
    if (res && res.latex) this.editor().run('math', { latex: res.latex, display: res.display })
    else this.editor().focus()
  }

  async editMath({ pos, latex, display }) {
    const res = await mathDialog({ latex, display, editing: true })
    if (res) this.wysiwyg.run('math', { pos, latex: res.latex })
  }

  // ================================================================ files

  suggestName() {
    if (this.doc.path) return this.doc.name
    const m = /^\s{0,3}#{1,6}\s+(.+?)\s*#*\s*$/m.exec(this.getMarkdown())
    const base = (m ? m[1].replace(/[*_`~]|<[^>]+>/g, '') : t('Senza titolo'))
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80)
    return (base || t('Senza titolo')) + '.md'
  }

  baseName() {
    const name = this.doc.path ? this.doc.name : this.suggestName()
    return name.replace(/\.[^.]+$/, '')
  }

  docTitle() {
    const headings = this.editor().getHeadings()
    const h1 = headings.find((x) => x.level === 1)
    return (h1 && h1.text.trim()) || this.baseName()
  }

  async save({ as = false } = {}) {
    this.commitPending()
    const md = this.refreshDirty()
    // Nothing changed: the file is left alone (writing it again would change its
    // date and, in a file with mixed line endings, make them all the same).
    // (a file with unreadable bytes is written again on request: saving repairs it)
    if (!as && this.doc.path && !this.dirty && !this.doc.repair) {
      this.toast(t('Nessuna modifica da salvare'), 1500)
      return true
    }
    const payload = {
      text: denormalizeText(md, { eol: this.doc.eol, bom: false }),
      bom: this.doc.bom,
      encoding: this.doc.encoding,
      suggestedName: this.suggestName(),
    }
    let res
    try {
      res = as || !this.doc.path ? await platform.saveAs(payload) : await platform.save(payload)
    } catch (err) {
      res = { ok: false, error: String(err.message || err) }
    }
    if (!res || !res.ok) {
      if (res && res.error) messageDialog({ title: t('Salvataggio non riuscito'), message: res.error })
      return false
    }
    const pathChanged = res.path && res.path !== this.doc.path
    if (res.path) this.doc.path = res.path
    if (res.name) this.doc.name = res.name
    if (res.encoding) this.doc.encoding = res.encoding
    this.doc.untitledGuide = false
    this.doc.repair = false
    this.doc.savedText = md
    this.doc.savedEol = this.doc.eol
    if (pathChanged) setDocumentBase(this.doc.path)
    this.setDirty(false)
    this.updateTitle()
    if (res.converted) this.toast(t('Il file è stato salvato con codifica UTF-8.'))
    else this.toast(t('Salvato'))
    return true
  }

  async confirmDiscard() {
    if (!this.dirty) return true
    const r = await messageDialog({
      title: t('Modifiche non salvate'),
      message: t('Salvare le modifiche a "{name}"?', { name: this.doc.name }),
      detail: t('Se non le salvi andranno perse.'),
      buttons: [
        { label: t('Annulla'), value: 'cancel' },
        { label: t('Non salvare'), value: 'discard' },
        { label: t('Salva'), primary: true, value: 'save' },
      ],
    })
    if (r === 'save') return this.save()
    return r === 'discard'
  }

  async newDocument() {
    if (isDesktop) return platform.newWindow()
    if (!(await this.confirmDiscard())) return
    this.loadDocument({ path: null, name: untitledName(), text: '' })
  }

  async openDialog() {
    if (!isDesktop && !(await this.confirmDiscard())) return
    const res = await platform.openDialog({ reuse: this.isReusable() })
    if (res && res.error) messageDialog({ title: t('Impossibile aprire il file'), message: res.error })
    else if (res && res.text != null) this.openPayload(res)
  }

  async openPath(p) {
    const res = await platform.openPath(p, { reuse: this.isReusable() })
    if (res && res.error) messageDialog({ title: t('Impossibile aprire il file'), message: res.error })
    else if (res && res.text != null) this.openPayload(res)
  }

  openPayload(payload) {
    if (!payload) return
    if (payload.guide) return this.openGuide()
    this.hideBanner('external')
    this.loadDocument(payload)
  }

  async reloadFromDisk() {
    if (!this.doc.path) return
    this.commitPending()
    this.refreshDirty()
    if (this.dirty) {
      const r = await messageDialog({
        title: t('Ricarica dal disco'),
        message: t('Ricaricare il file? Le modifiche non salvate andranno perse.'),
        buttons: [
          { label: t('Annulla'), value: false },
          { label: t('Ricarica'), primary: true, value: true },
        ],
      })
      if (!r) return
    }
    const res = await platform.openPath(this.doc.path, { reuse: true, reload: true })
    if (res && res.text != null) this.loadDocument(res, { keepView: true })
  }

  onExternalChange(payload) {
    if (!payload || payload.text == null) return
    const n = normalizeText(payload.text)
    if (n.text === this.doc.savedText) return
    // decide on the real state (the 250 ms update may not have run yet)
    if (this.mode === 'wysiwyg' && this.hasPendingEdits()) this.setDirty(true)
    else this.refreshDirty()
    if (!this.dirty) {
      this.loadDocument({ ...payload, path: this.doc.path, name: this.doc.name }, { keepView: true })
      this.toast(t('Il file è stato aggiornato perché modificato da un altro programma.'))
      return
    }
    this.showBanner(
      'external',
      t('Il file è stato modificato da un altro programma.'),
      [
        { label: t('Ricarica (perdi le tue modifiche)'), onClick: () => this.loadDocument({ ...payload, path: this.doc.path, name: this.doc.name }, { keepView: true }) },
        { label: t('Mantieni le mie modifiche'), onClick: () => {} },
      ],
    )
  }

  async dropFiles(files) {
    for (const f of files) {
      if (!MD_EXT.test(f.name)) {
        this.toast(t('"{name}" non è un file Markdown.', { name: f.name }))
        continue
      }
      if (isDesktop) {
        const p = platform.getPathForFile(f)
        if (p) await this.openPath(p)
      } else {
        if (!(await this.confirmDiscard())) return
        this.loadDocument({ path: null, name: f.name, text: await f.text() })
      }
    }
  }

  async ensureSavedForAssets() {
    if (this.doc.path) return true
    if (!isDesktop) {
      this.toast(t('Nella versione web le immagini vanno inserite con un indirizzo (pulsante Immagine).'))
      return false
    }
    const r = await messageDialog({
      title: t('Salva il documento'),
      message: t('Per aggiungere immagini il documento deve prima essere salvato: le immagini vengono copiate in una cartella accanto al file.'),
      buttons: [
        { label: t('Annulla'), value: false },
        { label: t('Salva…'), primary: true, value: true },
      ],
    })
    return r ? this.save() : false
  }

  async saveImage(file) {
    if (this.readOnly || !(await this.ensureSavedForAssets())) return null
    const bytes = new Uint8Array(await file.arrayBuffer())
    const ext = (file.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg').replace(/[^a-z0-9]/gi, '')
    const res = await platform.savePastedImage({ bytes, ext, folder: this.settings.imageFolder })
    if (res && res.error) messageDialog({ title: t('Immagine non salvata'), message: res.error })
    if (res && res.relPath) this.toast(t('Immagine salvata in {path}', { path: res.relPath }))
    return res ? res.relPath : null
  }

  async importImage(file) {
    if (this.readOnly) return null
    const p = platform.getPathForFile(file)
    if (!p) return this.saveImage(file)
    if (!(await this.ensureSavedForAssets())) return null
    const res = await platform.importImage({ path: p, folder: this.settings.imageFolder })
    return res ? res.relPath : null
  }

  openGuide() {
    const payload = { path: null, name: t('Guida a Markdown RW') + '.md', text: guideText, untitledGuide: true }
    if (isDesktop && !this.isReusable()) return platform.newWindow({ guide: true })
    this.loadDocument(payload)
  }

  // ================================================================ links & navigation

  openLink(href) {
    if (!href) return
    if (href.startsWith('#')) return this.scrollToAnchor(decodeURIComponent(href.slice(1)))
    if (isWebUrl(href)) return platform.openExternal(href)
    const local = resolveLocalPath(href)
    if (local) {
      if (MD_EXT.test(local)) return this.openPath(local)
      return platform.openLocal(local)
    }
    if (!this.doc.path && !/^[a-z][a-z0-9+.-]*:/i.test(href)) {
      this.toast(t('Salva il documento per poter aprire i link relativi.'))
      return
    }
    platform.openExternal(href)
  }

  scrollToAnchor(id) {
    const headings = this.editor().getHeadings()
    const used = new Map()
    for (const item of headings) {
      let slug = slugify(item.text) || 'sezione'
      const n = used.get(slug) || 0
      used.set(slug, n + 1)
      if (n) slug += '-' + n
      if (slug === id || slug === slugify(id)) return this.revealHeading(item)
    }
    this.toast(t('Sezione "#{id}" non trovata', { id }))
  }

  revealHeading(item) {
    if (this.mode === 'wysiwyg') this.wysiwyg.revealPos(item.pos)
    else {
      this.source.revealLine(item.line)
      if (this.mode === 'split') this.preview.scrollToLine(item.line)
    }
  }

  setOutlineVisible(on) {
    this.outlineVisible = on
    this.els.outline.hidden = !on
    this.toolbar.setOutlineActive(on)
    if (on) this.refreshOutline(true)
    if (this.settings.showOutline !== on) this.updateSettings({ showOutline: on }, { silent: true })
  }

  refreshOutline(force) {
    if (!this.outlineVisible) return
    if (force) this.outline.lastKey = null
    this.outline.update(this.editor().getHeadings())
  }

  // ================================================================ export

  printJob(options) {
    this.commitPending()
    return {
      markdown: this.getMarkdown(),
      baseUrl: getDocumentBase(),
      title: this.docTitle(),
      options,
      geometry: resolvePdfGeometry(options),
      suggestedName: this.baseName() + '.pdf',
    }
  }

  async exportPdf() {
    const options = await pdfDialog(this.settings.pdf)
    if (!options) return this.editor().focus()
    this.updateSettings({ pdf: options }, { silent: true })
    this.applyPageView()
    const job = this.printJob(options)
    if (!isDesktop) return this.printInBrowser(job)
    this.setBusy(t('Creazione del PDF…'))
    try {
      const res = await platform.exportPdf(job)
      if (res && res.ok) this.toast(t('PDF salvato: {path}', { path: res.path }), 5000)
      else if (res && res.error) messageDialog({ title: t('Esportazione non riuscita'), message: res.error })
    } finally {
      this.setBusy(null)
    }
  }

  async print() {
    if (!isDesktop) return this.printInBrowser(this.printJob(this.settings.pdf))
    const options = await pdfDialog(this.settings.pdf, { title: t('Stampa'), confirmLabel: t('Stampa…') })
    if (!options) return
    this.updateSettings({ pdf: options }, { silent: true })
    this.applyPageView()
    this.setBusy(t('Preparazione della stampa…'))
    try {
      const res = await platform.printDoc(this.printJob(options))
      if (res && res.error) messageDialog({ title: t('Stampa non riuscita'), message: res.error })
    } finally {
      this.setBusy(null)
    }
  }

  async printInBrowser(job) {
    const g = job.geometry
    const iframe = h('iframe', { class: 'print-frame', 'aria-hidden': 'true' })
    document.body.append(iframe)
    const doc = iframe.contentDocument
    const styles = [...document.querySelectorAll('style, link[rel="stylesheet"]')].map((n) => n.outerHTML).join('\n')
    doc.open()
    doc.write(
      `<!doctype html><html lang="${language()}" data-theme="light"><head><meta charset="utf-8"><title>${escapeHtml(job.title)}</title>${styles}` +
        `<style>@page{size:${g.width}mm ${g.height}mm;margin:${g.margins.top}mm ${g.margins.right}mm ${g.margins.bottom}mm ${g.margins.left}mm}</style></head>` +
        `<body class="print-body font-${job.options.font}" style="--print-font-size:${job.options.fontSize}pt"><article class="markdown-body"></article></body></html>`,
    )
    doc.close()
    const article = doc.querySelector('article')
    article.innerHTML = renderMarkdown(job.markdown, { frontMatter: job.options.frontMatter ? 'show' : 'hide' })
    await enhance(article, { dark: false })
    await waitForImages(article)
    iframe.contentWindow.focus()
    iframe.contentWindow.print()
    setTimeout(() => iframe.remove(), 2000)
  }

  async renderStandaloneHtml() {
    this.commitPending()
    const box = document.createElement('div')
    box.innerHTML = renderMarkdown(this.getMarkdown(), { frontMatter: 'hide' })
    await enhance(box, { dark: false })
    box.querySelectorAll('img[data-src]').forEach((img) => {
      img.setAttribute('src', img.getAttribute('data-src'))
      img.removeAttribute('data-src')
    })
    box.querySelectorAll('[data-href]').forEach((a) => a.removeAttribute('data-href'))
    box.querySelectorAll('[data-line]').forEach((n) => n.removeAttribute('data-line'))
    return box
  }

  async exportHtml() {
    const box = await this.renderStandaloneHtml()
    const hasMath = !!box.querySelector('.katex')
    const title = this.docTitle()
    const html = `<!doctype html>
<html lang="${language()}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
${hasMath ? '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.19.1/dist/katex.min.css">\n' : ''}<style>
${githubLightCss}
${contentCss}
body { margin: 0; background: #fff; }
.markdown-body { box-sizing: border-box; max-width: 980px; margin: 0 auto; padding: 45px; }
@media (max-width: 767px) { .markdown-body { padding: 15px; } }
</style>
</head>
<body>
<article class="markdown-body">
${box.innerHTML}
</article>
</body>
</html>
`
    const res = await platform.exportHtml({ html, suggestedName: this.baseName() + '.html' })
    if (res && res.ok && res.path) this.toast(t('HTML salvato: {path}', { path: res.path }), 5000)
    else if (res && res.error) messageDialog({ title: t('Esportazione non riuscita'), message: res.error })
  }

  async copyHtml() {
    const box = await this.renderStandaloneHtml()
    try {
      const html = `<div class="markdown-body">${box.innerHTML}</div>`
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([this.getMarkdown()], { type: 'text/plain' }),
        }),
      ])
      this.toast(t('Documento copiato: puoi incollarlo in Word, Outlook o in una e-mail.'))
    } catch (err) {
      messageDialog({ title: t('Copia non riuscita'), message: String(err.message || err) })
    }
  }

  // ================================================================ settings & appearance

  // Only the changed keys are sent: other windows (and the main process) may
  // have changed other settings in the meantime.
  async updateSettings(patch, { silent = false } = {}) {
    this.settings = { ...this.settings, ...patch }
    await platform.setSettings(patch)
    if (!silent) this.applyAppearance()
  }

  applyAppearance() {
    const s = this.settings
    const dark = s.theme === 'dark' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.pageWidth = s.pageWidth
    document.documentElement.style.setProperty('--zoom', String((s.zoom || 100) / 100))
    platform.setNativeTheme(s.theme)
    if (this.st) {
      this.st.theme.innerHTML = icon(dark ? 'sun' : 'moon', 14)
      const key = kbd('Ctrl+Maiusc+D')
      this.st.theme.title = dark ? t('Passa al tema chiaro ({key})', { key }) : t('Passa al tema scuro ({key})', { key })
      this.st.theme.setAttribute('aria-label', this.st.theme.title)
    }
    this.applyPageView()
    if (this.comments) this.comments.setEnabled(s.showComments !== false)
    if (this.toolbar) this.toolbar.setCommentsActive(s.showComments !== false)
    if (this.wysiwyg) this.wysiwyg.editor.view.dom.setAttribute('spellcheck', s.spellcheck ? 'true' : 'false')
    if (this.source) {
      this.source.view.contentDOM.setAttribute('spellcheck', s.spellcheck ? 'true' : 'false')
      this.source.setOptions({ lineNumbers: s.lineNumbers, wrap: s.wrap })
    }
  }

  async openSettings() {
    const res = await settingsDialog(this.settings, { desktop: isDesktop })
    if (!res) return
    const patch = Object.fromEntries(Object.entries(res).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(this.settings[k])))
    if (Object.keys(patch).length) await this.updateSettings(patch)
  }

  setZoom(delta) {
    const steps = [70, 80, 90, 100, 110, 120, 135, 150, 175, 200]
    const cur = this.settings.zoom || 100
    let i = steps.findIndex((s) => s >= cur)
    if (i < 0) i = steps.length - 1
    const next = delta === 0 ? 100 : steps[Math.max(0, Math.min(steps.length - 1, i + (delta > 0 ? 1 : -1)))]
    this.updateSettings({ zoom: next })
    this.toast(this.pages.enabled && this.mode === 'wysiwyg' ? t('Pagina al {n}%', { n: next }) : t('Testo al {n}%', { n: next }), 1200)
  }

  toggleTheme() {
    const dark = document.documentElement.dataset.theme === 'dark'
    return this.updateSettings({ theme: dark ? 'light' : 'dark' })
  }

  // ================================================================ page view

  // The sheets are those of the PDF options. A very long document stays in the
  // continuous view: dividing it into pages at every key press would be slow.
  applyPageView() {
    if (!this.pages) return
    const wanted = !!this.settings.showPages
    this.pagesTooLong = wanted && this.wysiwyg.editor.state.doc.childCount > PAGED_LIMIT
    const on = wanted && !this.pagesTooLong
    this.pages.configure(on ? this.settings.pdf : null, {
      zoom: (this.settings.zoom || 100) / 100,
      title: on && this.settings.pdf.headerTitle ? this.docTitle() : '',
    })
    this.toolbar.setPagesActive(wanted)
    this.updatePageInfo()
  }

  warnPagesTooLong() {
    if (this.pagesTooLong && this.mode === 'wysiwyg') this.toast(t('Documento molto lungo: la vista a pagine non è disponibile, resta la vista continua.'), 5000)
  }

  async togglePages() {
    const on = !this.settings.showPages
    if (on && this.mode !== 'wysiwyg') this.setMode('wysiwyg')
    const top = this.wysiwyg.getTopBlockIndex()
    await this.updateSettings({ showPages: on })
    requestAnimationFrame(() => this.wysiwyg.scrollToBlockIndex(top))
    if (on) this.warnPagesTooLong()
  }

  // ================================================================ comments

  /** A new comment (<!-- … -->) after the cursor: written in the margin, or in the source text. */
  async newComment() {
    if (this.readOnly) return this.format('noop')
    if (this.mode !== 'wysiwyg') return this.format('comment')
    if (this.settings.showComments === false) await this.updateSettings({ showComments: true })
    this.comments.create()
  }

  async toggleComments() {
    const on = this.settings.showComments === false
    if (on && this.mode !== 'wysiwyg') this.setMode('wysiwyg')
    await this.updateSettings({ showComments: on })
    this.toast(on ? t('Commenti a margine') : t('Commenti nel testo'), 1500)
  }

  async pageSetup() {
    const options = await pdfDialog(this.settings.pdf, { title: t('Imposta pagina'), confirmLabel: t('Applica') })
    if (!options) return this.editor().focus()
    const top = this.wysiwyg.getTopBlockIndex()
    await this.updateSettings({ pdf: options })
    if (this.mode === 'wysiwyg') requestAnimationFrame(() => this.wysiwyg.scrollToBlockIndex(top))
    this.editor().focus()
  }

  schedulePageInfo() {
    if (this.pageInfoFrame) return
    this.pageInfoFrame = requestAnimationFrame(() => {
      this.pageInfoFrame = 0
      this.updatePageInfo()
    })
  }

  updatePageInfo() {
    if (!this.st || !this.pages) return
    const wanted = !!this.settings.showPages
    const shown = this.pages.enabled && this.mode === 'wysiwyg'
    const b = this.st.pages
    b.classList.toggle('is-active', wanted)
    b.setAttribute('aria-pressed', wanted ? 'true' : 'false')
    const label = shown ? t('Pagina {n} di {m}', { n: this.pages.pageInView(), m: this.pages.count }) : t('Pagine')
    if (b.lastChild.textContent !== label) b.lastChild.textContent = label
    const key = kbd('Ctrl+Maiusc+P')
    b.title = wanted
      ? t('Vista a pagine attiva: clic per tornare alla vista continua ({key})', { key })
      : t('Vista a pagine: mostra i fogli come nel PDF ({key})', { key })
    this.st.paper.hidden = !shown
    if (shown) this.st.paper.textContent = this.pages.geometry.label
  }

  setReadOnly(on) {
    this.readOnly = on
    this.wysiwyg.setEditable(!on)
    this.source.setEditable(!on)
    document.body.classList.toggle('is-readonly', on)
    this.st.lock.innerHTML = icon(on ? 'lock' : 'unlock', 14) + `<span>${escapeHtml(on ? t('Sola lettura') : t('Modifica'))}</span>`
    this.st.lock.title = on ? t('Il documento è in sola lettura: clic per abilitare la modifica') : t('Clic per bloccare le modifiche (sola lettura)')
    if (on) this.comments?.commit()
    this.comments?.schedule()
    this.scheduleUi()
  }

  toggleReadOnly() {
    this.setReadOnly(!this.readOnly)
    this.toast(this.readOnly ? t('Sola lettura attiva') : t('Modifica abilitata'), 1500)
  }

  toggleEol() {
    this.doc.eol = this.doc.eol === '\r\n' ? '\n' : '\r\n'
    this.updateEncodingInfo()
    this.afterChange()
  }

  updateEncodingInfo() {
    // "\r" alone: old Mac files (a click switches to LF, then CRLF ⇄ LF)
    this.st.eol.textContent = this.doc.eol === '\r\n' ? 'CRLF' : this.doc.eol === '\r' ? 'CR' : 'LF'
    const names = { 'windows-1252': 'Windows-1252', utf16le: 'UTF-16 LE', utf16be: 'UTF-16 BE' }
    const enc = names[this.doc.encoding] || 'UTF-8'
    this.st.enc.textContent = enc + (this.doc.bom && enc === 'UTF-8' ? ' (BOM)' : '')
  }

  // ================================================================ chrome: status bar, toast, banner, bubble

  buildStatusBar() {
    const s = this.els.status
    this.st = {
      file: h('button', { class: 'sb-item sb-file', type: 'button', onclick: () => this.doc.path && platform.showInFolder() }),
      busy: h('span', { class: 'sb-item sb-busy', hidden: true }),
      words: h('span', { class: 'sb-item' }),
      cursor: h('span', { class: 'sb-item' }),
      mode: h('span', { class: 'sb-item sb-mode' }),
      enc: h('span', { class: 'sb-item', title: t('Codifica del file') }),
      eol: h('button', { class: 'sb-item', type: 'button', title: t('Fine riga del file (clic per cambiare tra Windows CRLF e Unix LF)'), onclick: () => this.toggleEol() }),
      lock: h('button', { class: 'sb-item sb-lock', type: 'button', onclick: () => this.toggleReadOnly() }),
      pages: h('button', { class: 'sb-item sb-pages', type: 'button', onclick: () => this.command('togglePages'), html: icon('pages', 14) + `<span>${escapeHtml(t('Pagine'))}</span>` }),
      paper: h('button', { class: 'sb-item', type: 'button', hidden: true, title: t('Formato, margini e carattere della pagina (gli stessi del PDF): clic per cambiarli'), onclick: () => this.command('pageSetup') }),
      theme: h('button', { class: 'sb-item sb-theme', type: 'button', onclick: () => this.command('toggleTheme') }),
    }
    s.append(
      this.st.file, h('span', { class: 'sb-spacer' }), this.st.busy, this.st.words, this.st.cursor, this.st.pages, this.st.paper,
      this.st.mode, this.st.enc, this.st.eol, this.st.lock, this.st.theme,
    )
    this.st.lock.innerHTML = icon('unlock', 14) + `<span>${escapeHtml(t('Modifica'))}</span>`
    this.updateEncodingInfo()
  }

  setBusy(text) {
    this.st.busy.hidden = !text
    this.st.busy.innerHTML = text ? `<span class="spinner"></span>${escapeHtml(text)}` : ''
    document.body.classList.toggle('is-busy', !!text)
  }

  toast(message, ms = 3000) {
    let box = document.getElementById('toasts')
    if (!box) {
      box = h('div', { id: 'toasts', 'aria-live': 'polite' })
      document.body.append(box)
    }
    const t = h('div', { class: 'toast' }, message)
    box.append(t)
    requestAnimationFrame(() => t.classList.add('show'))
    setTimeout(() => {
      t.classList.remove('show')
      setTimeout(() => t.remove(), 250)
    }, ms)
  }

  showBanner(id, message, actions = []) {
    const b = this.els.banner
    b.innerHTML = ''
    b.dataset.id = id
    b.append(
      h('span', { class: 'banner-text' }, message),
      ...actions.map((a) =>
        h(
          'button',
          {
            class: 'btn small',
            type: 'button',
            onclick: () => {
              this.hideBanner()
              a.onClick()
            },
          },
          a.label,
        ),
      ),
    )
    b.hidden = false
  }

  hideBanner(id) {
    if (id && this.els.banner.dataset.id !== id) return
    this.els.banner.hidden = true
  }

  buildLinkBubble() {
    this.bubble = h('div', { class: 'link-bubble', hidden: true, role: 'toolbar' })
    document.body.append(this.bubble)
    this.els.paneW.addEventListener('scroll', () => (this.bubble.hidden = true), { passive: true })
  }

  updateLinkBubble(st) {
    const b = this.bubble
    if (this.mode !== 'wysiwyg' || !st || !st.link || !this.wysiwyg.editor.isFocused) {
      b.hidden = true
      return
    }
    const info = this.wysiwyg.getSelectionInfo()
    const href = info.link ? info.link.href : ''
    const coords = this.wysiwyg.coordsOfSelection()
    if (!coords) {
      b.hidden = true
      return
    }
    b.innerHTML = ''
    const keep = (e) => e.preventDefault()
    const btn = (ic, label, fn) => {
      const x = h('button', { class: 'icon-btn small', type: 'button', title: label, 'aria-label': label, html: icon(ic, 15) })
      x.addEventListener('mousedown', keep)
      x.addEventListener('click', fn)
      return x
    }
    const url = h('button', { class: 'bubble-url', type: 'button', title: t('Apri il link (oppure {key}+clic sul testo)', { key: kbd('Ctrl') }) }, href || t('(vuoto)'))
    url.addEventListener('mousedown', keep)
    url.addEventListener('click', () => this.openLink(href))
    b.append(
      h('span', { class: 'bubble-icon', html: icon('link', 14) }),
      url,
      btn('external', t('Apri'), () => this.openLink(href)),
      this.readOnly ? null : btn('pencil', t('Modifica link'), () => this.insertLink()),
      this.readOnly ? null : btn('unlink', t('Rimuovi link'), () => this.format('unlink')),
    )
    b.hidden = false
    const w = b.offsetWidth
    b.style.left = Math.max(8, Math.min(coords.left - 12, window.innerWidth - w - 8)) + 'px'
    b.style.top = Math.min(coords.bottom + 8, window.innerHeight - 48) + 'px'
  }

  // ================================================================ commands & keyboard

  async command(id, arg) {
    closePopover()
    switch (id) {
      case 'new':
        return this.newDocument()
      case 'open':
        return this.openDialog()
      case 'openRecent':
        return this.openPath(arg)
      case 'save':
        return this.save()
      case 'saveAs':
        return this.save({ as: true })
      case 'reload':
        return this.reloadFromDisk()
      case 'exportPdf':
        return this.exportPdf()
      case 'exportHtml':
        return this.exportHtml()
      case 'print':
        return this.print()
      case 'copyHtml':
        return this.copyHtml()
      case 'find':
        return this.findbar.open()
      case 'replace':
        return this.findbar.open({ replace: true })
      case 'findNext':
        return this.findbar.isOpen ? this.findbar.step(1) : this.findbar.open()
      case 'findPrev':
        return this.findbar.isOpen ? this.findbar.step(-1) : this.findbar.open()
      case 'mode':
        return this.setMode(arg)
      case 'toggleMode':
        return this.setMode(this.mode === 'wysiwyg' ? 'source' : 'wysiwyg')
      case 'toggleOutline':
        return this.setOutlineVisible(!this.outlineVisible)
      case 'toggleReadOnly':
        return this.toggleReadOnly()
      case 'zoomIn':
        return this.setZoom(1)
      case 'zoomOut':
        return this.setZoom(-1)
      case 'zoomReset':
        return this.setZoom(0)
      case 'theme':
        return this.updateSettings({ theme: arg })
      case 'toggleTheme':
        return this.toggleTheme()
      case 'togglePages':
        return this.togglePages()
      case 'pageSetup':
        return this.pageSetup()
      case 'settings':
        return this.openSettings()
      case 'about':
        return aboutDialog(await platform.getAppInfo())
      case 'guide':
        return this.openGuide()
      case 'defaultApp':
        return this.showDefaultAppHelp()
      case 'link':
        return this.insertLink()
      case 'image':
        return this.insertImage()
      case 'math':
        return this.insertMath(false)
      case 'mathBlock':
        return this.insertMath(true)
      case 'symbols': {
        const anchor = this.toolbar.buttons.get('symbols')
        if (anchor) openSymbolPicker(anchor, (ch) => this.format('insertText', ch))
        return
      }
      case 'table':
        return this.format('table', arg || { rows: 3, cols: 3 })
      case 'comment':
        return this.newComment()
      case 'toggleComments':
        return this.toggleComments()
      default:
        return this.format(id, arg)
    }
  }

  bindGlobalEvents() {
    document.addEventListener('keydown', (e) => this.onKeydown(e))
    window.addEventListener('beforeunload', (e) => {
      if (!isDesktop && this.dirty) {
        e.preventDefault()
        e.returnValue = ''
      }
    })
    window.addEventListener('dragover', (e) => e.preventDefault())
    window.addEventListener('drop', (e) => {
      // drops on the text are already handled by the editors
      if (e.defaultPrevented) return
      e.preventDefault()
      const files = [...((e.dataTransfer && e.dataTransfer.files) || [])]
      if (files.length) this.dropFiles(files)
    })
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (this.settings.theme === 'system') this.applyAppearance()
    })
    window.addEventListener('resize', () => (this.bubble.hidden = true))
    this.els.paneW.addEventListener('click', (e) => {
      if (e.target === this.els.paneW || e.target.classList.contains('page') || e.target.classList.contains('page-holder')) this.wysiwyg.focus()
    })
  }

  onKeydown(e) {
    if (isModalOpen()) return
    const mod = e.ctrlKey || e.metaKey
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key
    if (e.key === 'Escape') {
      if (this.findbar.isOpen) {
        e.preventDefault()
        this.findbar.close()
      }
      return
    }
    // In the desktop app these shortcuts come from the native menu.
    if (isDesktop) return
    if (e.key === 'F3') {
      e.preventDefault()
      return this.command(e.shiftKey ? 'findPrev' : 'findNext')
    }
    if (mod && e.altKey && !e.shiftKey && key === 'm') {
      e.preventDefault()
      return this.command('comment')
    }
    if (!mod || e.altKey) return
    const map = {
      s: e.shiftKey ? 'saveAs' : 'save',
      o: e.shiftKey ? 'toggleOutline' : 'open',
      f: 'find',
      h: 'replace',
      p: 'print',
      '/': 'toggleMode',
      1: ['mode', 'wysiwyg'],
      2: ['mode', 'source'],
      3: ['mode', 'split'],
      '=': 'zoomIn',
      '+': 'zoomIn',
      '-': 'zoomOut',
      0: 'zoomReset',
    }
    if (e.shiftKey && key === 'e') map.e = 'exportPdf'
    if (e.shiftKey && key === 'p') map.p = 'togglePages'
    if (e.shiftKey && key === 'd') map.d = 'toggleTheme'
    if (e.shiftKey && key === 'm') map.m = 'math'
    const cmd = map[key]
    if (!cmd) return
    e.preventDefault()
    if (Array.isArray(cmd)) this.command(cmd[0], cmd[1])
    else this.command(cmd)
  }
}
