// Markdown RW — Electron main process.
const { app, BrowserWindow, ipcMain, dialog, Menu, shell, nativeTheme, session, screen } = require('electron')
const path = require('node:path')
const fs = require('node:fs')
const { execFile } = require('node:child_process')
const { fixOutlineTitles } = require('./pdf-outline.cjs')
const { decodeBuffer, encodeText, looksBinary } = require('./encoding.cjs')
const { t, language, setLanguage, resolveLanguage, LANGUAGES } = require('./i18n.cjs')

const PRELOAD = path.join(__dirname, 'preload.cjs')
const RENDERER_DIR = path.join(__dirname, '..', 'dist', 'renderer')
const DEV_URL = process.env.MDRW_DEV_SERVER || null
const ICON = path.join(__dirname, 'icon.png')
// (a function: the filter names follow the interface language)
const mdFilters = () => [
  { name: 'Markdown', extensions: ['md', 'markdown', 'mdown', 'mkd', 'mkdn', 'mdwn', 'mdtxt', 'mdtext'] },
  { name: t('Testo'), extensions: ['txt'] },
  { name: t('Tutti i file'), extensions: ['*'] },
]
const IMAGE_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'ico']
const TEXT_FILE = /\.(md|markdown|mdown|mkd|mkdn|mdwn|mdtxt|mdtext|txt|text)$/i
// Linked files of these types are opened with their default program; any other
// type (programs, scripts, installers…) is only shown in its folder.
const SAFE_OPEN_EXT = new Set([
  'pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'tif', 'tiff', 'txt', 'csv', 'tsv', 'json', 'xml',
  'yaml', 'yml', 'log', 'docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'odt', 'ods', 'odp', 'rtf', 'epub', 'mp3', 'mp4',
  'wav', 'ogg', 'webm', 'mov', 'm4a', 'zip',
])

// Installed from the Microsoft Store (MSIX package): Windows gives the app its
// own identity, the "package family name" <name>_<publisher id>, made from
// the name and publisher in the package manifest (next to the app folder).
const STORE_PACKAGE = (() => {
  if (!process.windowsStore) return null
  try {
    const manifest = fs.readFileSync(path.join(path.dirname(process.execPath), '..', 'AppxManifest.xml'), 'utf8')
    const identity = /<Identity\b[^>]*>/.exec(manifest)[0]
    const attr = (n) => new RegExp(`\\b${n}="([^"]*)"`).exec(identity)[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&')
    const appId = /<Application\b[^>]*\bId="([^"]+)"/.exec(manifest)[1]
    // publisher id: Crockford base32 of the first 8 bytes of SHA-256(UTF-16 publisher)
    const hash = require('node:crypto').createHash('sha256').update(Buffer.from(attr('Publisher'), 'utf16le')).digest()
    let bits = ''
    for (let i = 0; i < 8; i++) bits += hash[i].toString(2).padStart(8, '0')
    bits += '0'
    let id = ''
    for (let i = 0; i < 65; i += 5) id += '0123456789abcdefghjkmnpqrstvwxyz'[parseInt(bits.slice(i, i + 5), 2)]
    const family = `${attr('Name')}_${id}`
    return { family, aumid: `${family}!${appId}` }
  } catch {
    return null
  }
})()

// the Store package has its own id: setting another one would split the taskbar button
if (!process.windowsStore) app.setAppUserModelId('it.markdownrw.app')
if (process.env.MDRW_USER_DATA) app.setPath('userData', process.env.MDRW_USER_DATA)

// ================================================================ settings

const SETTINGS_FILE = () => path.join(app.getPath('userData'), 'settings.json')
// keys owned by the main process: never overwritten by a window's settings
const MAIN_KEYS = ['recent', 'windowBounds', 'lastDir']
let settings = {}

function loadSettings() {
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS_FILE(), 'utf8')) || {}
  } catch {
    settings = {}
  }
  if (!Array.isArray(settings.recent)) settings.recent = []
}

// interface language: the setting ('auto' = the Windows display language)
function applyLanguageSetting() {
  let system = []
  try {
    system = app.getPreferredSystemLanguages()
  } catch {
    /* ignore */
  }
  setLanguage(resolveLanguage(settings.language || 'auto', [...system, app.getLocale()]))
}

// a new language: the menu is rebuilt and every window reloads its interface
// (keeping the document, its changes and the view)
function changeLanguage(value) {
  settings.language = value
  saveSettings()
  const before = language()
  applyLanguageSetting()
  buildMenu()
  if (language() === before) return
  for (const st of docs.values()) {
    if (st.win && !st.win.isDestroyed()) st.win.webContents.send('app:language', language())
  }
}

function saveSettings() {
  try {
    fs.mkdirSync(path.dirname(SETTINGS_FILE()), { recursive: true })
    fs.writeFileSync(SETTINGS_FILE(), JSON.stringify(settings, null, 2))
  } catch (err) {
    console.error('settings', err)
  }
}

function addRecent(p) {
  settings.recent = [p, ...settings.recent.filter((x) => x.toLowerCase() !== p.toLowerCase())].slice(0, 12)
  saveSettings()
  buildMenu()
  try {
    app.addRecentDocument(p)
  } catch {
    /* ignore */
  }
}

// ================================================================ files

function friendlyFsError(err, p) {
  const name = p ? path.basename(p) : null
  switch (err && err.code) {
    case 'EBUSY':
    case 'EPERM':
      return name
        ? t('Impossibile scrivere "{name}": è aperto in un altro programma oppure è di sola lettura.', { name })
        : t('Impossibile scrivere il file: è aperto in un altro programma oppure è di sola lettura.')
    case 'EACCES':
      return name ? t('Permesso negato per "{name}".', { name }) : t('Permesso negato per il file.')
    case 'ENOENT':
      return name ? t('"{name}" non esiste (forse è stato spostato o eliminato).', { name }) : t('il file non esiste (forse è stato spostato o eliminato).')
    case 'ENOSPC':
      return t('Spazio su disco esaurito.')
    default:
      return String((err && err.message) || err)
  }
}

async function readDocument(p) {
  const stat = await fs.promises.stat(p)
  if (!stat.isFile()) throw Object.assign(new Error(t('Non è un file')), { code: 'EISDIR' })
  if (stat.size > 50 * 1024 * 1024) throw new Error(t('Il file è troppo grande (oltre 50 MB).'))
  const buf = await fs.promises.readFile(p)
  const d = decodeBuffer(buf)
  return { path: p, name: path.basename(p), text: d.text, bom: d.bom, encoding: d.encoding, invalid: d.invalid, binary: looksBinary(d.text) }
}

// ================================================================ recovery of unsaved changes

const RECOVERY_DIR = () => path.join(app.getPath('userData'), 'recovery')
const RECOVERY_ID = /^[a-z0-9-]{6,48}$/i

function writeRecovery(data) {
  try {
    fs.mkdirSync(RECOVERY_DIR(), { recursive: true })
    const file = path.join(RECOVERY_DIR(), data.id + '.json')
    fs.writeFileSync(file + '.tmp', JSON.stringify({ ...data, savedAt: Date.now() }))
    fs.renameSync(file + '.tmp', file)
  } catch (err) {
    console.error('recovery', err)
  }
}

function removeRecovery(id) {
  if (!id || !RECOVERY_ID.test(id)) return
  try {
    fs.rmSync(path.join(RECOVERY_DIR(), id + '.json'), { force: true })
  } catch {
    /* ignore */
  }
}

function readRecovery(id) {
  if (!id || !RECOVERY_ID.test(id)) return null
  try {
    return JSON.parse(fs.readFileSync(path.join(RECOVERY_DIR(), id + '.json'), 'utf8'))
  } catch {
    return null
  }
}

function pendingRecoveries() {
  try {
    return fs
      .readdirSync(RECOVERY_DIR())
      .filter((f) => f.endsWith('.json'))
      .map((f) => readRecovery(f.slice(0, -5)))
      .filter((r) => r && typeof r.text === 'string')
  } catch {
    return []
  }
}

async function recoveredPayload(r) {
  let doc = { path: null, name: r.name || untitledName(), text: '', encoding: r.encoding || 'utf8', bom: !!r.bom }
  if (r.path) {
    try {
      doc = await readDocument(r.path)
    } catch {
      doc = { ...doc, name: path.basename(r.path) }
    }
  }
  return { ...doc, recovered: { id: r.id, text: r.text, eol: r.eol, savedAt: r.savedAt } }
}

// The recovery file is not deleted here: the reopened window keeps using the
// same id and removes it only when the changes are saved or discarded.
async function restoreRecoveries() {
  let n = 0
  for (const r of pendingRecoveries()) {
    createWindow(await recoveredPayload(r))
    n++
  }
  return n
}

// ================================================================ windows & document state

const docs = new Map() // webContents.id -> state

// Name of a new, untitled document, in the interface language. The page sends
// the same translated name (doc:info), so reusableWindow can compare with it.
const untitledName = () => t('Senza titolo') + '.md'

function stateFor(sender) {
  return docs.get(sender.id)
}

function samePath(a, b) {
  return !!a && !!b && path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase()
}

function windowForPath(p) {
  for (const st of docs.values()) if (samePath(st.path, p) && !st.win.isDestroyed()) return st.win
  return null
}

function updateTitle(st) {
  if (!st || st.win.isDestroyed()) return
  st.win.setTitle(`${st.dirty ? '● ' : ''}${st.name} — Markdown RW`)
}

function setDocument(st, doc) {
  unwatch(st)
  st.path = doc.path || null
  st.name = doc.name || (doc.path ? path.basename(doc.path) : untitledName())
  st.encoding = doc.encoding || 'utf8'
  st.bom = !!doc.bom
  st.lastText = doc.text
  st.dirty = false
  if (st.path) {
    watch(st)
    addRecent(st.path)
  }
  updateTitle(st)
}

function watch(st) {
  if (!st.path) return
  const p = st.path
  const listener = async (curr, prev) => {
    if (st.watching !== p || st.win.isDestroyed()) return
    if (curr.mtimeMs === prev.mtimeMs && curr.size === prev.size) return
    if (!curr.mtimeMs) return // file deleted or renamed
    try {
      const doc = await readDocument(p)
      if (doc.text === st.lastText) return
      st.lastText = doc.text
      st.encoding = doc.encoding
      st.bom = doc.bom
      st.win.webContents.send('doc:external-change', doc)
    } catch {
      /* file temporarily unavailable */
    }
  }
  st.watching = p
  st.watchListener = listener
  fs.watchFile(p, { interval: 1000 }, listener)
}

function unwatch(st) {
  // remove only this window's listener: another window may watch the same file
  if (st.watching && st.watchListener) fs.unwatchFile(st.watching, st.watchListener)
  st.watching = null
  st.watchListener = null
}

function loadPage(win, page) {
  if (DEV_URL) return win.loadURL(DEV_URL.replace(/\/$/, '') + '/' + page)
  return win.loadFile(path.join(RENDERER_DIR, page))
}

function secureWebContents(wc) {
  wc.on('will-navigate', (e, url) => {
    if (DEV_URL && url.startsWith(DEV_URL)) return
    e.preventDefault()
  })
  wc.setWindowOpenHandler(({ url }) => {
    if (/^https?:|^mailto:/i.test(url)) shell.openExternal(url)
    return { action: 'deny' }
  })
}

function saveBounds(win) {
  if (win.isDestroyed() || win.isMinimized()) return
  const maximized = win.isMaximized()
  const b = maximized ? settings.windowBounds || win.getNormalBounds() : win.getBounds()
  settings.windowBounds = { ...b, maximized }
  saveSettings()
}

// Saved position only if it is still on one of the attached screens
// (after undocking a laptop the window could otherwise open off-screen).
function visiblePosition(b) {
  if (b.x == null || b.y == null) return null
  const w = b.width || 1200
  const visible = screen.getAllDisplays().some(({ workArea: a }) => {
    return b.x < a.x + a.width - 100 && b.x + w > a.x + 100 && b.y >= a.y - 20 && b.y < a.y + a.height - 100
  })
  return visible ? { x: b.x, y: b.y } : null
}

function createWindow(initial = null) {
  const b = settings.windowBounds || {}
  const others = BrowserWindow.getAllWindows().filter((w) => !w.isDestroyed() && w.isVisible())
  const offset = others.length ? 26 * Math.min(others.length, 8) : 0
  const pos = visiblePosition(b)
  const win = new BrowserWindow({
    width: b.width || 1200,
    height: b.height || 860,
    x: pos ? pos.x + offset : undefined,
    y: pos ? pos.y + offset : undefined,
    minWidth: 640,
    minHeight: 420,
    show: false,
    title: 'Markdown RW',
    icon: fs.existsSync(ICON) ? ICON : undefined,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0d1117' : '#ffffff',
    webPreferences: {
      preload: PRELOAD,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: settings.spellcheck !== false,
    },
  })
  const id = win.webContents.id
  const st = {
    win,
    id,
    path: null,
    name: untitledName(),
    dirty: false,
    encoding: 'utf8',
    bom: false,
    lastText: null,
    initial,
    forceClose: false,
  }
  docs.set(id, st)
  if (initial && initial.path) setDocument(st, initial)
  else if (initial && initial.guide) st.name = t('Guida a Markdown RW') + '.md'
  if (initial && initial.recovered) {
    // unsaved changes restored after a crash: closing must ask, and the
    // recovery copy is kept until the page has stored it again
    st.dirty = true
    st.recoveryId = initial.recovered.id || null
    if (!initial.path && initial.name) st.name = initial.name
  }
  updateTitle(st)

  if (b.maximized && !others.length) win.maximize()
  win.once('ready-to-show', () => win.show())
  secureWebContents(win.webContents)
  setupContextMenu(win)

  let boundsTimer = null
  const onBounds = () => {
    clearTimeout(boundsTimer)
    boundsTimer = setTimeout(() => saveBounds(win), 400)
  }
  win.on('resize', onBounds)
  win.on('move', onBounds)
  win.on('close', (e) => {
    saveBounds(win)
    if (st.forceClose || !st.dirty) return
    e.preventDefault()
    const choice = dialog.showMessageBoxSync(win, {
      type: 'warning',
      buttons: [t('Salva'), t('Non salvare'), t('Annulla')],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      title: 'Markdown RW',
      message: t('Salvare le modifiche a "{name}"?', { name: st.name }),
      detail: t('Se non le salvi, andranno perse.'),
    })
    if (choice === 0) win.webContents.send('app:save-and-close')
    else if (choice === 1) {
      st.forceClose = true
      st.discarded = true
      win.close()
    }
  })
  // Windows is shutting down: never block it with a question; unsaved
  // changes stay in the recovery folder and are offered at the next start.
  win.on('query-session-end', () => {
    st.forceClose = true
  })
  win.on('closed', () => {
    unwatch(st)
    if (!st.dirty || st.discarded) removeRecovery(st.recoveryId)
    docs.delete(id)
  })
  win.webContents.on('render-process-gone', async (_e, details) => {
    if (details.reason === 'clean-exit' || win.isDestroyed()) return
    const r = readRecovery(st.recoveryId)
    st.initial = r ? await recoveredPayload(r) : st.path ? await readDocument(st.path).catch(() => null) : null
    // with a recovery copy the window still holds unsaved changes
    st.dirty = !!r
    st.ready = false
    updateTitle(st)
    loadPage(win, 'index.html')
  })

  loadPage(win, 'index.html')
  if (process.env.MDRW_CAPTURE) scheduleCapture(win)
  if (process.env.MDRW_E2E) scheduleE2E(win, st)
  return win
}

// Automated end-to-end tests: runs a script inside the window and writes its result.
let e2eStarted = false

function scheduleE2E(win, st) {
  // the script runs in the first window only (it may open other windows)
  if (e2eStarted) return
  e2eStarted = true
  // a script that reloads the page (a change of language) returns
  // { reloading: true }: it runs again once the page has loaded
  const run = () => {
    setTimeout(async () => {
      let result
      try {
        result = await win.webContents.executeJavaScript(fs.readFileSync(process.env.MDRW_E2E, 'utf8'), true)
      } catch (err) {
        result = { error: String((err && err.stack) || err) }
      }
      if (result && result.reloading) return win.webContents.once('did-finish-load', run)
      fs.writeFileSync(process.env.MDRW_E2E_OUT, JSON.stringify(result, null, 2))
      st.forceClose = true
      app.exit(0)
    }, 1500)
  }
  win.webContents.once('did-finish-load', run)
}

// A window showing an untouched, untitled document (the start screen) can be
// reused instead of leaving it empty behind a new window.
function reusableWindow() {
  for (const st of docs.values()) {
    if (st.win.isDestroyed() || !st.ready || st.path || st.dirty || st.name !== untitledName()) continue
    if (st.win.webContents.isLoading()) continue
    return st
  }
  return null
}

// Paths being opened right now: a double request (double click, two events)
// must not create two windows for the same file.
const opening = new Set()
const openKey = (p) => path.resolve(p).toLowerCase()

async function openFileInNewWindow(p) {
  const existing = windowForPath(p)
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.focus()
    return existing
  }
  const key = openKey(p)
  if (opening.has(key)) return null
  opening.add(key)
  try {
    const doc = await readDocument(p)
    const free = reusableWindow()
    if (free) {
      setDocument(free, doc)
      free.win.webContents.send('doc:open', doc)
      if (free.win.isMinimized()) free.win.restore()
      free.win.focus()
      return free.win
    }
    return createWindow(doc)
  } catch (err) {
    // (not showErrorBox: it stops every window until it is closed)
    dialog.showMessageBox({ type: 'error', title: 'Markdown RW', message: t('Impossibile aprire il file'), detail: friendlyFsError(err, p), buttons: ['OK'] })
    return null
  } finally {
    opening.delete(key)
  }
}

function filesFromArgv(argv, cwd) {
  const args = argv.slice(app.isPackaged ? 1 : 2)
  const out = []
  for (const a of args) {
    if (!a || a.startsWith('-')) continue
    const p = path.resolve(cwd || process.cwd(), a)
    try {
      if (fs.statSync(p).isFile()) out.push(p)
    } catch {
      /* not a file */
    }
  }
  return out
}

// ================================================================ context menu / spellcheck

function setupContextMenu(win) {
  win.webContents.on('context-menu', (_e, params) => {
    const items = []
    if (params.misspelledWord) {
      for (const s of params.dictionarySuggestions.slice(0, 6)) {
        items.push({ label: s, click: () => win.webContents.replaceMisspelling(s) })
      }
      if (!params.dictionarySuggestions.length) items.push({ label: t('Nessun suggerimento'), enabled: false })
      items.push({
        label: t('Aggiungi al dizionario'),
        click: () => win.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      })
      items.push({ type: 'separator' })
    }
    if (params.isEditable) {
      items.push(
        { label: t('Taglia'), role: 'cut', enabled: params.editFlags.canCut },
        { label: t('Copia'), role: 'copy', enabled: params.editFlags.canCopy },
        { label: t('Incolla'), role: 'paste', enabled: params.editFlags.canPaste },
        { label: t('Incolla come testo semplice'), role: 'pasteAndMatchStyle', enabled: params.editFlags.canPaste },
        { type: 'separator' },
        { label: t('Seleziona tutto'), role: 'selectAll' },
      )
    } else if (params.selectionText) {
      items.push({ label: t('Copia'), role: 'copy' })
    }
    if (items.length) Menu.buildFromTemplate(items).popup({ window: win })
  })
}

function setupSpellchecker() {
  try {
    session.defaultSession.setSpellCheckerEnabled(settings.spellcheck !== false)
    const available = session.defaultSession.availableSpellCheckerLanguages || []
    const wanted = ['it-IT', 'it', 'en-US', 'en-GB'].filter((l) => !available.length || available.includes(l))
    if (wanted.length) session.defaultSession.setSpellCheckerLanguages(wanted.slice(0, 2))
  } catch {
    /* the OS spellchecker is used on Windows */
  }
}

// ================================================================ PDF & print

const printJobs = new Map()
const printWaiters = new Map()

const PAGE_SIZES = { A3: [297, 420], A4: [210, 297], A5: [148, 210], B5: [176, 250], Letter: [215.9, 279.4], Legal: [215.9, 355.6], Tabloid: [279.4, 431.8] }

async function withPrintWindow(job, fn) {
  const pw = new BrowserWindow({
    show: false,
    width: 1000,
    height: 1300,
    webPreferences: { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  })
  const id = pw.webContents.id
  secureWebContents(pw.webContents)
  printJobs.set(id, job)
  try {
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(t('Tempo scaduto durante la preparazione del documento.'))), 90000)
      printWaiters.set(id, (info) => {
        clearTimeout(timer)
        if (info && info.ok === false) reject(new Error(info.error || t('Errore di impaginazione')))
        else resolve(info || {})
      })
    })
    await loadPage(pw, 'print.html')
    const info = await ready
    return await fn(pw, info)
  } finally {
    printJobs.delete(id)
    printWaiters.delete(id)
    if (!pw.isDestroyed()) pw.destroy()
  }
}

function pdfOptions(job) {
  const g = job.geometry
  const o = job.options || {}
  const inch = (mm) => Math.max(0, mm) / 25.4
  const small = 'font-family:Segoe UI,Arial,sans-serif;font-size:8pt;color:#6e7781;width:100%;'
  // the translated sentence is escaped, then the page number elements go in its placeholders
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const pageOf = esc(t('Pagina {n} di {m}', { n: '\u0001', m: '\u0002' }))
    .replace('\u0001', '<span class="pageNumber"></span>')
    .replace('\u0002', '<span class="totalPages"></span>')
  return {
    pageSize: { width: inch(g.width), height: inch(g.height) },
    landscape: false,
    margins: { top: inch(g.margins.top), bottom: inch(g.margins.bottom), left: inch(g.margins.left), right: inch(g.margins.right) },
    printBackground: o.background !== false,
    displayHeaderFooter: !!(o.pageNumbers || o.headerTitle),
    headerTemplate: o.headerTitle
      ? `<div style="${small}padding:0 ${g.margins.right}mm 0 ${g.margins.left}mm;text-align:right;"><span class="title"></span></div>`
      : '<span></span>',
    footerTemplate: o.pageNumbers
      ? `<div style="${small}text-align:center;">${pageOf}</div>`
      : '<span></span>',
    generateDocumentOutline: o.outline !== false,
    generateTaggedPDF: true,
    preferCSSPageSize: false,
  }
}

function renderPdf(job) {
  return withPrintWindow(job, async (pw, info) => {
    const data = await pw.webContents.printToPDF(pdfOptions(job))
    return job.options && job.options.outline === false ? data : fixOutlineTitles(data, info.headings)
  })
}

function printJob(job) {
  const g = job.geometry
  const px = (mm) => Math.round((mm * 96) / 25.4)
  return withPrintWindow(
    job,
    (pw) =>
      new Promise((resolve) => {
        pw.webContents.print(
          {
            silent: false,
            printBackground: job.options.background !== false,
            pageSize: { width: Math.round(g.width * 1000), height: Math.round(g.height * 1000) },
            margins: { marginType: 'custom', top: px(g.margins.top), bottom: px(g.margins.bottom), left: px(g.margins.left), right: px(g.margins.right) },
          },
          (success, reason) => resolve(success || reason === 'cancelled' ? { ok: true } : { ok: false, error: reason }),
        )
      }),
  )
}

// ================================================================ IPC

function senderWindow(e) {
  return BrowserWindow.fromWebContents(e.sender)
}

function relativeForDoc(st, target) {
  if (!st.path) return target.replace(/\\/g, '/')
  const rel = path.relative(path.dirname(st.path), target)
  if (!rel || path.isAbsolute(rel) || /^[a-zA-Z]:/.test(rel)) return target.replace(/\\/g, '/')
  return rel.split(path.sep).join('/')
}

function imageFolderFor(st, folder) {
  let f = String(folder || 'images').trim()
  if (!f || path.isAbsolute(f) || f.split(/[\\/]/).includes('..')) f = 'images'
  return path.join(path.dirname(st.path), f)
}

async function uniquePath(dir, base, ext) {
  let p = path.join(dir, `${base}.${ext}`)
  for (let i = 2; fs.existsSync(p); i++) p = path.join(dir, `${base}-${i}.${ext}`)
  return p
}

function stamp() {
  const d = new Date()
  const z = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}`
}

// Writes through a temporary file in the same folder, then replaces the
// original: a full disk or a crash never leaves a truncated document.
// If the file cannot be replaced (locked by another program), writes in place.
async function writeFileSafely(p, buf) {
  const tmp = path.join(path.dirname(p), `.${path.basename(p)}.${process.pid}.mdrw-tmp`)
  try {
    await fs.promises.writeFile(tmp, buf)
  } catch (err) {
    if (err.code === 'ENOSPC') throw err
    await fs.promises.writeFile(p, buf)
    return
  }
  try {
    await fs.promises.rename(tmp, p)
  } catch (err) {
    await fs.promises.rm(tmp, { force: true }).catch(() => {})
    if (err.code === 'ENOSPC') throw err
    await fs.promises.writeFile(p, buf)
  }
}

async function writeDocument(st, p, payload) {
  const enc = encodeText(payload.text, payload.encoding || st.encoding, payload.bom)
  try {
    await writeFileSafely(p, enc.buf)
  } catch (err) {
    return { ok: false, error: friendlyFsError(err, p) }
  }
  const changedPath = !samePath(st.path, p)
  if (changedPath) unwatch(st)
  st.path = p
  st.name = path.basename(p)
  st.encoding = enc.encoding
  st.bom = !!payload.bom
  st.lastText = payload.text
  st.dirty = false
  if (changedPath) watch(st)
  addRecent(p)
  updateTitle(st)
  return { ok: true, path: p, name: st.name, encoding: enc.encoding, converted: !!enc.converted }
}

async function saveAs(e, payload) {
  const st = stateFor(e.sender)
  const win = senderWindow(e)
  const dir = st.path ? path.dirname(st.path) : settings.lastDir || app.getPath('documents')
  const name = st.path ? path.basename(st.path) : payload.suggestedName || untitledName()
  const res = await dialog.showSaveDialog(win, { title: t('Salva con nome'), defaultPath: path.join(dir, name), filters: mdFilters() })
  if (res.canceled || !res.filePath) return { ok: false, canceled: true }
  let p = res.filePath
  if (!path.extname(p)) p += '.md'
  settings.lastDir = path.dirname(p)
  return writeDocument(st, p, payload)
}

function registerIpc() {
  ipcMain.handle('doc:initial', (e) => {
    const st = stateFor(e.sender)
    if (!st) return null
    const init = st.initial
    st.initial = null
    st.ready = true
    return init
  })

  ipcMain.handle('doc:open-dialog', async (e, opts = {}) => {
    const st = stateFor(e.sender)
    const res = await dialog.showOpenDialog(senderWindow(e), {
      title: t('Apri'),
      defaultPath: st.path ? path.dirname(st.path) : settings.lastDir || app.getPath('documents'),
      filters: mdFilters(),
      properties: ['openFile', 'multiSelections'],
    })
    if (res.canceled || !res.filePaths.length) return null
    settings.lastDir = path.dirname(res.filePaths[0])
    let result = null
    for (const [i, p] of res.filePaths.entries()) {
      if (i === 0 && opts.reuse && !windowForPath(p)) {
        try {
          const doc = await readDocument(p)
          setDocument(st, doc)
          result = doc
        } catch (err) {
          return { error: friendlyFsError(err, p) }
        }
      } else {
        await openFileInNewWindow(p)
      }
    }
    return result
  })

  ipcMain.handle('doc:open-path', async (e, p, opts = {}) => {
    const st = stateFor(e.sender)
    if (typeof p !== 'string' || !p) return null
    if (opts.reload) {
      if (!st.path) return null
      try {
        const doc = await readDocument(st.path)
        setDocument(st, doc)
        return doc
      } catch (err) {
        return { error: friendlyFsError(err, st.path) }
      }
    }
    // only text documents (or files the user already chose from a dialog)
    const chosenBefore = (settings.recent || []).some((r) => samePath(r, p))
    if (!TEXT_FILE.test(p) && !chosenBefore) return { error: t('Si possono aprire solo file Markdown o di testo.') }
    const existing = windowForPath(p)
    if (existing) {
      if (existing.webContents.id !== e.sender.id) existing.focus()
      return null
    }
    if (opts.reuse) {
      const key = openKey(p)
      if (opening.has(key)) return null
      opening.add(key)
      try {
        const doc = await readDocument(p)
        setDocument(st, doc)
        return doc
      } catch (err) {
        return { error: friendlyFsError(err, p) }
      } finally {
        opening.delete(key)
      }
    }
    // a file that cannot be read: the window that asked shows the reason
    try {
      const stat = await fs.promises.stat(p)
      if (!stat.isFile()) throw Object.assign(new Error(t('Non è un file')), { code: 'EISDIR' })
    } catch (err) {
      return { error: friendlyFsError(err, p) }
    }
    await openFileInNewWindow(p)
    return null
  })

  ipcMain.handle('doc:save', async (e, payload) => {
    const st = stateFor(e.sender)
    if (!st.path) return saveAs(e, payload)
    return writeDocument(st, st.path, payload)
  })

  ipcMain.handle('doc:save-as', (e, payload) => saveAs(e, payload))

  ipcMain.on('doc:dirty', (e, dirty) => {
    const st = stateFor(e.sender)
    if (!st) return
    st.dirty = !!dirty
    updateTitle(st)
  })

  ipcMain.on('recovery:save', (e, data) => {
    const st = stateFor(e.sender)
    if (!st || !data || typeof data.id !== 'string' || !RECOVERY_ID.test(data.id) || typeof data.text !== 'string') return
    if (st.recoveryId && st.recoveryId !== data.id) removeRecovery(st.recoveryId)
    st.recoveryId = data.id
    writeRecovery({ id: data.id, path: st.path, name: st.name, text: data.text, eol: data.eol, bom: !!data.bom, encoding: data.encoding })
  })

  ipcMain.on('recovery:clear', (e, id) => {
    const st = stateFor(e.sender)
    removeRecovery(id)
    if (st && st.recoveryId === id) st.recoveryId = null
  })

  ipcMain.on('doc:info', (e, info) => {
    const st = stateFor(e.sender)
    if (!st || st.path || !info || typeof info.name !== 'string') return
    st.name = info.name.slice(0, 200)
    updateTitle(st)
  })

  ipcMain.handle('win:new', async (_e, arg) => {
    if (arg && typeof arg.path === 'string') await openFileInNewWindow(arg.path)
    else createWindow(arg && arg.guide ? { guide: true } : null)
  })

  // a change of language: the page is loaded again (location.reload() can
  // hang the page while it unloads)
  ipcMain.on('win:reload', (e) => {
    const st = stateFor(e.sender)
    if (!st) return
    st.ready = false
    loadPage(st.win, 'index.html')
  })

  ipcMain.on('win:close-confirmed', (e) => {
    const st = stateFor(e.sender)
    if (!st) return
    st.forceClose = true
    st.win.close()
  })

  ipcMain.handle('pdf:export', async (e, job) => {
    const st = stateFor(e.sender)
    const base = st.path ? st.path.replace(/\.[^.\\/]+$/, '') : path.join(settings.lastDir || app.getPath('documents'), (job.suggestedName || t('documento') + '.pdf').replace(/\.pdf$/i, ''))
    const res = await dialog.showSaveDialog(senderWindow(e), {
      title: t('Esporta in PDF'),
      defaultPath: base + '.pdf',
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    })
    if (res.canceled || !res.filePath) return { ok: false, canceled: true }
    try {
      const data = await renderPdf(job)
      await fs.promises.writeFile(res.filePath, data)
    } catch (err) {
      return { ok: false, error: friendlyFsError(err, res.filePath) }
    }
    if (job.options && job.options.openAfter) shell.openPath(res.filePath)
    return { ok: true, path: res.filePath }
  })

  ipcMain.handle('pdf:print', async (_e, job) => {
    try {
      return await printJob(job)
    } catch (err) {
      return { ok: false, error: String(err.message || err) }
    }
  })

  ipcMain.handle('print:job', (e) => printJobs.get(e.sender.id) || null)
  ipcMain.on('print:ready', (e, info) => {
    const w = printWaiters.get(e.sender.id)
    if (w) w(info)
  })

  ipcMain.handle('html:export', async (e, { html, suggestedName }) => {
    const st = stateFor(e.sender)
    const base = st.path ? st.path.replace(/\.[^.\\/]+$/, '') + '.html' : path.join(settings.lastDir || app.getPath('documents'), suggestedName || t('documento') + '.html')
    const res = await dialog.showSaveDialog(senderWindow(e), { title: t('Esporta in HTML'), defaultPath: base, filters: [{ name: t('Pagina web'), extensions: ['html'] }] })
    if (res.canceled || !res.filePath) return { ok: false, canceled: true }
    try {
      await fs.promises.writeFile(res.filePath, html, 'utf8')
    } catch (err) {
      return { ok: false, error: friendlyFsError(err, res.filePath) }
    }
    return { ok: true, path: res.filePath }
  })

  ipcMain.handle('image:pick', async (e) => {
    const st = stateFor(e.sender)
    const res = await dialog.showOpenDialog(senderWindow(e), {
      title: t('Scegli un\'immagine'),
      defaultPath: st.path ? path.dirname(st.path) : app.getPath('pictures'),
      filters: [{ name: t('Immagini'), extensions: IMAGE_EXT }, { name: t('Tutti i file'), extensions: ['*'] }],
      properties: ['openFile'],
    })
    if (res.canceled || !res.filePaths.length) return null
    return relativeForDoc(st, res.filePaths[0])
  })

  ipcMain.handle('file:pick', async (e) => {
    const st = stateFor(e.sender)
    const res = await dialog.showOpenDialog(senderWindow(e), {
      title: t('Scegli il file da collegare'),
      defaultPath: st.path ? path.dirname(st.path) : app.getPath('documents'),
      filters: mdFilters(),
      properties: ['openFile'],
    })
    if (res.canceled || !res.filePaths.length) return null
    return relativeForDoc(st, res.filePaths[0])
  })

  ipcMain.handle('image:save-pasted', async (e, { bytes, ext, folder }) => {
    const st = stateFor(e.sender)
    if (!st.path) return { error: t('Salva prima il documento.') }
    try {
      const dir = imageFolderFor(st, folder)
      await fs.promises.mkdir(dir, { recursive: true })
      const safeExt = IMAGE_EXT.includes(String(ext).toLowerCase()) ? String(ext).toLowerCase() : 'png'
      const p = await uniquePath(dir, `${t('immagine')}-${stamp()}`, safeExt)
      await fs.promises.writeFile(p, Buffer.from(bytes))
      return { relPath: relativeForDoc(st, p) }
    } catch (err) {
      return { error: friendlyFsError(err) }
    }
  })

  ipcMain.handle('image:import', async (e, { path: src, folder }) => {
    const st = stateFor(e.sender)
    if (!st.path || typeof src !== 'string') return null
    const docDir = path.dirname(st.path)
    const rel = path.relative(docDir, src)
    if (rel && !rel.startsWith('..') && !path.isAbsolute(rel)) return { relPath: rel.split(path.sep).join('/') }
    try {
      const dir = imageFolderFor(st, folder)
      await fs.promises.mkdir(dir, { recursive: true })
      const ext = path.extname(src).slice(1).toLowerCase() || 'png'
      const base = path.basename(src, path.extname(src)).replace(/[^\w\-. ]+/g, '_') || t('immagine')
      const p = await uniquePath(dir, base, ext)
      await fs.promises.copyFile(src, p)
      return { relPath: relativeForDoc(st, p) }
    } catch (err) {
      return { error: friendlyFsError(err, src) }
    }
  })

  ipcMain.handle('settings:get', () => ({ ...settings }))
  // read synchronously by the preload, before the page's scripts run
  ipcMain.on('app:language', (e) => {
    e.returnValue = language()
  })
  ipcMain.handle('settings:set', (e, s) => {
    if (!s || typeof s !== 'object') return settings
    const theme = settings.theme || 'system'
    const lang = settings.language || 'auto'
    for (const [k, v] of Object.entries(s)) if (!MAIN_KEYS.includes(k)) settings[k] = v
    // from the settings dialog
    if ((settings.language || 'auto') !== lang) changeLanguage(settings.language)
    saveSettings()
    // the theme changed from a window (the button in its status bar): the menu
    // and the other windows follow
    const now = settings.theme || 'system'
    if (now !== theme && ['system', 'light', 'dark'].includes(now)) {
      nativeTheme.themeSource = now
      for (const st of docs.values()) {
        if (st.win && !st.win.isDestroyed() && st.win.webContents !== e.sender) st.win.webContents.send('menu', 'theme', now)
      }
      buildMenu()
    }
    try {
      session.defaultSession.setSpellCheckerEnabled(settings.spellcheck !== false)
    } catch {
      /* ignore */
    }
    return settings
  })

  ipcMain.on('app:native-theme', (_e, theme) => {
    if (['system', 'light', 'dark'].includes(theme)) nativeTheme.themeSource = theme
  })

  ipcMain.handle('app:open-external', (_e, url) => {
    if (typeof url === 'string' && /^(https?:|mailto:|tel:)/i.test(url)) return shell.openExternal(url)
    return null
  })

  ipcMain.handle('app:open-local', async (e, p) => {
    const win = senderWindow(e)
    if (typeof p !== 'string') return null
    // network paths (\\server\share) are never opened from a document link
    if (/^(\\\\|\/\/)/.test(p)) {
      dialog.showMessageBox(win, { type: 'warning', message: t('Per sicurezza i collegamenti a percorsi di rete non vengono aperti.'), detail: p })
      return null
    }
    let stat = null
    try {
      stat = fs.statSync(p)
    } catch {
      dialog.showMessageBox(win, { type: 'info', message: t('Il file collegato non esiste.'), detail: p })
      return null
    }
    if (stat.isDirectory()) return shell.openPath(p)
    const ext = path.extname(p).slice(1).toLowerCase()
    if (SAFE_OPEN_EXT.has(ext)) return shell.openPath(p)
    shell.showItemInFolder(p)
    dialog.showMessageBox(win, {
      type: 'info',
      message: t('Il file collegato è stato mostrato nella sua cartella.'),
      detail: t('Per sicurezza Markdown RW non apre direttamente i file di tipo ".{ext}" collegati nei documenti.', { ext: ext || '?' }) + `\n\n${p}`,
    })
    return null
  })

  ipcMain.handle('app:show-in-folder', (e) => {
    const st = stateFor(e.sender)
    if (st && st.path) shell.showItemInFolder(st.path)
  })

  ipcMain.handle('app:info', () => ({ version: app.getVersion(), desktop: true, electron: process.versions.electron }))

  ipcMain.handle('app:default-status', () => defaultAppStatus())
  ipcMain.handle('app:open-default-apps', () =>
    shell
      .openExternal(
        STORE_PACKAGE
          ? 'ms-settings:defaultapps?registeredAUMID=' + encodeURIComponent(STORE_PACKAGE.aumid)
          : 'ms-settings:defaultapps?registeredAppUser=' + encodeURIComponent('Markdown RW'),
      )
      .catch(() => shell.openExternal('ms-settings:defaultapps')),
  )

  // Automated tests only (MDRW_E2E): the open windows and the memory in use.
  ipcMain.handle('e2e:info', () => {
    if (!process.env.MDRW_E2E) return null
    return {
      windows: BrowserWindow.getAllWindows().map((w) => w.getTitle()),
      memoryMB: Math.round(app.getAppMetrics().reduce((sum, m) => sum + m.memory.workingSetSize, 0) / 1024),
      store: STORE_PACKAGE,
      userData: app.getPath('userData'),
      argv: process.argv,
    }
  })

  // Automated tests only (MDRW_E2E): a picture of the window, and the PDF of a
  // print job, written where the test asks (no dialog).
  ipcMain.handle('e2e:capture', async (e, file) => {
    if (!process.env.MDRW_E2E || typeof file !== 'string') return false
    const img = await e.sender.capturePage()
    fs.writeFileSync(file, img.toPNG())
    return true
  })
  ipcMain.handle('e2e:pdf', async (_e, job, file) => {
    if (!process.env.MDRW_E2E || typeof file !== 'string') return false
    fs.writeFileSync(file, await renderPdf(job))
    return true
  })

  // Automated tests only (MDRW_E2E): real keyboard/mouse input events.
  ipcMain.handle('e2e:input', async (e, events) => {
    if (!process.env.MDRW_E2E || !Array.isArray(events)) return false
    for (const ev of events) {
      e.sender.sendInputEvent(ev)
      await new Promise((r) => setTimeout(r, ev.delay || 12))
    }
    return true
  })
}

// ================================================================ default app (.md)

function regQuery(key, value) {
  return new Promise((resolve) => {
    const args = value ? ['query', key, '/v', value] : ['query', key, '/ve']
    execFile('reg', args, { windowsHide: true, timeout: 4000 }, (err, stdout) => {
      if (err) return resolve(null)
      const m = /REG_SZ\s+(.+)/i.exec(stdout)
      resolve(m ? m[1].trim() : null)
    })
  })
}

async function defaultAppStatus() {
  if (process.platform !== 'win32' || !app.isPackaged) return { supported: false }
  // Only an explicit user choice counts: without it Windows 11 asks which app
  // to use at the first double click, even if the installer registered ours.
  const base = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\FileExts\\.md\\'
  const progId = (await regQuery(base + 'UserChoiceLatest', 'ProgId')) || (await regQuery(base + 'UserChoice', 'ProgId'))
  let isDefault = !!progId && /^MarkdownRW/i.test(progId)
  if (!isDefault && STORE_PACKAGE && progId && /^AppX/i.test(progId)) {
    // the file types of a Store app get a generated name ("AppX…"): its key says which app it is
    const aumid = await regQuery(`HKCU\\Software\\Classes\\${progId}\\Application`, 'AppUserModelID')
    isDefault = !!aumid && aumid.toLowerCase().startsWith(STORE_PACKAGE.family.toLowerCase() + '!')
  }
  return { supported: true, progId, isDefault }
}

// ================================================================ menu

function buildMenu() {
  const send = (id, arg) => (_item, win) => {
    const w = win || BrowserWindow.getFocusedWindow()
    if (w && !w.isDestroyed()) w.webContents.send('menu', id, arg)
  }
  const cmd = (label, id, accelerator, arg) => ({ label, click: send(id, arg), accelerator })
  // formatting shortcuts are handled by the editors themselves: only shown in the menu
  const fmt = (label, id, accelerator, arg) => ({ label, click: send(id, arg), accelerator, registerAccelerator: false })
  const sep = { type: 'separator' }
  const recent = settings.recent || []
  const theme = settings.theme || 'system'

  const template = [
    {
      label: t('&File'),
      submenu: [
        cmd(t('Nuovo'), 'new', 'CmdOrCtrl+N'),
        cmd(t('Apri…'), 'open', 'CmdOrCtrl+O'),
        {
          label: t('Apri recenti'),
          submenu: recent.length
            ? [
                ...recent.map((p) => ({ label: p.replace(/&/g, '&&'), click: send('openRecent', p) })),
                sep,
                {
                  label: t('Cancella elenco'),
                  click: () => {
                    settings.recent = []
                    saveSettings()
                    buildMenu()
                  },
                },
              ]
            : [{ label: t('Nessun file recente'), enabled: false }],
        },
        sep,
        cmd(t('Salva'), 'save', 'CmdOrCtrl+S'),
        cmd(t('Salva con nome…'), 'saveAs', 'CmdOrCtrl+Shift+S'),
        cmd(t('Ricarica dal disco'), 'reload'),
        sep,
        cmd(t('Esporta in PDF…'), 'exportPdf', 'CmdOrCtrl+Shift+E'),
        cmd(t('Esporta in HTML…'), 'exportHtml'),
        cmd(t('Copia come testo formattato (per Word / e-mail)'), 'copyHtml'),
        cmd(t('Imposta pagina…'), 'pageSetup'),
        cmd(t('Stampa…'), 'print', 'CmdOrCtrl+P'),
        sep,
        {
          label: t('Mostra nella cartella'),
          click: (_i, win) => {
            const st = win && docs.get(win.webContents.id)
            if (st && st.path) shell.showItemInFolder(st.path)
          },
        },
        cmd(t('Impostazioni…'), 'settings'),
        sep,
        { label: t('Chiudi finestra'), role: 'close', accelerator: 'CmdOrCtrl+W' },
        { label: t('Esci'), role: 'quit', accelerator: 'CmdOrCtrl+Q' },
      ],
    },
    {
      label: t('&Modifica'),
      submenu: [
        fmt(t('undo::Annulla'), 'undo', 'CmdOrCtrl+Z'),
        fmt(t('Ripeti'), 'redo', 'CmdOrCtrl+Y'),
        sep,
        { label: t('Taglia'), role: 'cut' },
        { label: t('Copia'), role: 'copy' },
        { label: t('Incolla'), role: 'paste' },
        { label: t('Incolla come testo semplice'), role: 'pasteAndMatchStyle', accelerator: 'CmdOrCtrl+Shift+V' },
        { label: t('Seleziona tutto'), role: 'selectAll' },
        sep,
        cmd(t('Trova…'), 'find', 'CmdOrCtrl+F'),
        cmd(t('Sostituisci…'), 'replace', 'CmdOrCtrl+H'),
        cmd(t('Trova successivo'), 'findNext', 'F3'),
        cmd(t('Trova precedente'), 'findPrev', 'Shift+F3'),
      ],
    },
    {
      label: t('F&ormato'),
      submenu: [
        fmt(t('Grassetto'), 'bold', 'CmdOrCtrl+B'),
        fmt(t('Corsivo'), 'italic', 'CmdOrCtrl+I'),
        fmt(t('Sottolineato'), 'underline', 'CmdOrCtrl+U'),
        fmt(t('Barrato'), 'strike', 'CmdOrCtrl+Shift+X'),
        fmt(t('Apice'), 'superscript', 'CmdOrCtrl+.'),
        fmt(t('Pedice'), 'subscript', 'CmdOrCtrl+,'),
        fmt(t('Evidenziato'), 'highlight', 'CmdOrCtrl+Shift+H'),
        fmt(t('Codice in linea'), 'code', 'CmdOrCtrl+E'),
        sep,
        fmt(t('Testo normale'), 'heading', 'CmdOrCtrl+Alt+0', 0),
        ...[1, 2, 3, 4, 5, 6].map((n) => fmt(t('Titolo {n}', { n }), 'heading', `CmdOrCtrl+Alt+${n}`, n)),
        sep,
        fmt(t('Elenco puntato'), 'bulletList', 'CmdOrCtrl+Shift+8'),
        fmt(t('Elenco numerato'), 'orderedList', 'CmdOrCtrl+Shift+7'),
        fmt(t('Elenco di attività'), 'taskList', 'CmdOrCtrl+Shift+9'),
        fmt(t('Aumenta rientro'), 'indent'),
        fmt(t('Riduci rientro'), 'outdent'),
        sep,
        fmt(t('Citazione'), 'blockquote', 'CmdOrCtrl+Shift+B'),
        fmt(t('Blocco di codice'), 'codeBlock', 'CmdOrCtrl+Alt+C'),
        sep,
        fmt(t('Cancella formattazione'), 'clearFormatting'),
      ],
    },
    {
      label: t('&Inserisci'),
      submenu: [
        fmt(t('Link…'), 'link', 'CmdOrCtrl+K'),
        cmd(t('Immagine…'), 'image'),
        cmd(t('Tabella'), 'table'),
        cmd(t('Formula nel testo…'), 'math', 'CmdOrCtrl+Shift+M'),
        cmd(t('Formula a blocco…'), 'mathBlock'),
        cmd(t('Simbolo…'), 'symbols'),
        cmd(t('Nuovo commento'), 'comment', 'CmdOrCtrl+Alt+M'),
        sep,
        {
          label: t('Riquadro'),
          submenu: [
            ['note', t('Nota')],
            ['tip', t('Suggerimento')],
            ['important', t('Importante')],
            ['warning', t('Attenzione')],
            ['caution', t('Cautela')],
          ].map(([id, label]) => fmt(label, 'alert', undefined, id)),
        },
        fmt(t('Linea orizzontale'), 'hr'),
        fmt(t('Interruzione di pagina'), 'pageBreak'),
      ],
    },
    {
      label: t('&Visualizza'),
      submenu: [
        cmd(t('Impaginato'), 'mode', 'CmdOrCtrl+1', 'wysiwyg'),
        cmd(t('Sorgente'), 'mode', 'CmdOrCtrl+2', 'source'),
        cmd(t('Affiancato'), 'mode', 'CmdOrCtrl+3', 'split'),
        sep,
        cmd(t('Vista a pagine'), 'togglePages', 'CmdOrCtrl+Shift+P'),
        cmd(t('Imposta pagina…'), 'pageSetup'),
        cmd(t('Commenti a margine'), 'toggleComments'),
        sep,
        cmd(t('Struttura del documento'), 'toggleOutline', 'CmdOrCtrl+Shift+O'),
        cmd(t('Sola lettura'), 'toggleReadOnly'),
        sep,
        cmd(t('Ingrandisci testo'), 'zoomIn', 'CmdOrCtrl+Plus'),
        cmd(t('Riduci testo'), 'zoomOut', 'CmdOrCtrl+-'),
        cmd(t('Dimensione normale'), 'zoomReset', 'CmdOrCtrl+0'),
        sep,
        {
          label: t('Tema'),
          submenu: [
            cmd(t('Passa da chiaro a scuro'), 'toggleTheme', 'CmdOrCtrl+Shift+D'),
            sep,
            ...[
              ['system', t('Come il sistema')],
              ['light', t('Chiaro')],
              ['dark', t('Scuro')],
            ].map(([id, label]) => ({
              label,
              type: 'radio',
              checked: theme === id,
              click: () => {
                settings.theme = id
                saveSettings()
                nativeTheme.themeSource = id
                for (const st of docs.values()) st.win.webContents.send('menu', 'theme', id)
                buildMenu()
              },
            })),
          ],
        },
        {
          // the language names are written in their own language
          label: language() === 'en' ? 'Language' : t('Lingua') + ' (Language)',
          submenu: [
            { label: t('Automatica (lingua di Windows)'), type: 'radio', checked: !settings.language || settings.language === 'auto', click: () => changeLanguage('auto') },
            sep,
            ...LANGUAGES.map((l) => ({
              label: l.name,
              type: 'radio',
              checked: settings.language === l.id,
              click: () => changeLanguage(l.id),
            })),
          ],
        },
        sep,
        { label: t('Schermo intero'), role: 'togglefullscreen' },
        { label: t('Strumenti per sviluppatori'), role: 'toggleDevTools', accelerator: 'CmdOrCtrl+Shift+I' },
      ],
    },
    {
      label: t('&Aiuto'),
      submenu: [
        cmd(t('Guida a Markdown RW'), 'guide', 'F1'),
        cmd(t('Apri i file .md con Markdown RW…'), 'defaultApp'),
        {
          label: t('Sintassi Markdown di GitHub (sito web)'),
          // the GitHub page in the interface language
          click: () => shell.openExternal(`https://docs.github.com/${language()}/get-started/writing-on-github/getting-started-with-writing-and-formatting-on-github/basic-writing-and-formatting-syntax`),
        },
        sep,
        cmd(t('Informazioni su Markdown RW'), 'about'),
      ],
    },
  ]
  Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}

// ================================================================ command line export & debug capture

function parseCli(argv) {
  const args = argv.slice(app.isPackaged ? 1 : 2)
  const i = args.indexOf('--export-pdf')
  if (i < 0) return null
  const get = (flag) => {
    const k = args.indexOf(flag)
    return k >= 0 ? args[k + 1] : null
  }
  const input = args[i + 1]
  return {
    input: input ? path.resolve(input) : null,
    output: get('--out') ? path.resolve(get('--out')) : null,
    page: get('--page') || 'A4',
    landscape: args.includes('--landscape'),
    margin: Number(get('--margin') || 20),
    font: args.includes('--serif') ? 'serif' : 'sans',
    fontSize: Number(get('--font-size') || 11),
    pageNumbers: !args.includes('--no-page-numbers'),
    outline: !args.includes('--no-outline'),
  }
}

let cliRunning = false

async function runCli(cli) {
  cliRunning = true
  let writing = null // the output file, once the PDF is ready
  try {
    if (!cli.input) throw new Error(t('Uso: "Markdown RW" --export-pdf file.md [--out file.pdf] [--page A4|A3|A5|B5|Letter|Legal|Tabloid|LxAmm] [--landscape] [--margin mm] [--serif] [--font-size pt]'))
    const doc = await readDocument(cli.input)
    let size = PAGE_SIZES[cli.page]
    const custom = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)(?:mm)?$/i.exec(cli.page)
    if (custom) size = [Number(custom[1]), Number(custom[2])]
    if (!size) throw new Error(t('Formato pagina sconosciuto: {page}', { page: cli.page }))
    let [w, h] = size
    if (cli.landscape) [w, h] = [h, w]
    const m = cli.margin
    const options = {
      background: true,
      pageNumbers: cli.pageNumbers,
      headerTitle: false,
      outline: cli.outline,
      font: cli.font,
      fontSize: cli.fontSize,
      frontMatter: false,
    }
    const job = {
      markdown: doc.text,
      baseUrl: require('node:url').pathToFileURL(path.dirname(cli.input) + path.sep).href,
      title: path.basename(cli.input).replace(/\.[^.]+$/, ''),
      options,
      geometry: { width: w, height: h, margins: { top: m, right: m, bottom: Math.max(m, cli.pageNumbers ? 14 : 0), left: m } },
    }
    const data = await renderPdf(job)
    const out = cli.output || cli.input.replace(/\.[^.\\/]+$/, '') + '.pdf'
    // In one go: written in pieces while the app is closing (its only window,
    // the hidden one that made the PDF, is gone), a large file was cut short.
    writing = out
    fs.writeFileSync(out, data)
    console.log(t('PDF creato: {path}', { path: out }))
    app.exit(0)
  } catch (err) {
    let message = err && err.code ? friendlyFsError(err, writing || cli.input) : (err && err.message) || String(err)
    if (writing && err && err.code === 'ENOENT') message = t('La cartella di destinazione non esiste: {folder}', { folder: path.dirname(writing) })
    console.error(t('Errore: {message}', { message }))
    app.exit(1)
  }
}

function scheduleCapture(win) {
  win.webContents.once('did-finish-load', () => {
    setTimeout(async () => {
      try {
        const img = await win.webContents.capturePage()
        fs.writeFileSync(process.env.MDRW_CAPTURE, img.toPNG())
      } catch (err) {
        console.error('capture failed', err)
      }
      if (process.env.MDRW_CAPTURE_EXIT) app.exit(0)
    }, Number(process.env.MDRW_CAPTURE_DELAY || 2500))
  })
}

// ================================================================ startup

const cli = parseCli(process.argv)
const gotLock = cli ? true : app.requestSingleInstanceLock()
if (!gotLock) app.quit()

app.on('second-instance', async (_e, argv, cwd) => {
  const files = filesFromArgv(argv, cwd)
  if (files.length) {
    for (const f of files) await openFileInNewWindow(f)
    return
  }
  const win = BrowserWindow.getAllWindows().find((w) => !w.isDestroyed())
  if (win) {
    if (win.isMinimized()) win.restore()
    win.focus()
  } else createWindow()
})

app.on('window-all-closed', () => {
  // (an export from the command line ends by itself, when the file is written)
  if (cliRunning) return
  if (process.platform !== 'darwin') app.quit()
})

app.whenReady().then(async () => {
  loadSettings()
  applyLanguageSetting()
  nativeTheme.themeSource = settings.theme || 'system'
  registerIpc()
  if (cli) return runCli(cli)
  setupSpellchecker()
  buildMenu()
  const restored = process.env.MDRW_E2E && !process.env.MDRW_E2E_RESTORE ? 0 : await restoreRecoveries()
  const files = filesFromArgv(process.argv, process.cwd())
  if (process.env.MDRW_OPEN) files.push(path.resolve(process.env.MDRW_OPEN))
  if (files.length) for (const f of files) await openFileInNewWindow(f)
  else if (!restored) createWindow()
})
