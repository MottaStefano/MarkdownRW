// Platform layer: Electron (window.mdrw from the preload script) or a browser fallback.
import { t } from '../i18n/i18n.js'

const api = typeof window !== 'undefined' ? window.mdrw : null

export const isDesktop = !!api

const SETTINGS_KEY = 'mdrw.settings'
let fileHandle = null

function download(name, data, type) {
  const blob = new Blob([data], { type })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.append(a)
  a.click()
  setTimeout(() => {
    URL.revokeObjectURL(a.href)
    a.remove()
  }, 1000)
}

function pickWithInput(accept) {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = accept
    input.addEventListener('change', () => resolve(input.files[0] || null), { once: true })
    input.click()
  })
}

const web = {
  async getInitialDocument() {
    return null
  },
  async openDialog() {
    try {
      if (window.showOpenFilePicker) {
        const [handle] = await window.showOpenFilePicker({
          types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown', '.mdown', '.mkd', '.txt'] } }],
        })
        const file = await handle.getFile()
        fileHandle = handle
        return { path: null, name: file.name, text: await file.text(), encoding: 'utf8', bom: false }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return null
    }
    const file = await pickWithInput('.md,.markdown,.mdown,.mkd,.txt,text/markdown,text/plain')
    if (!file) return null
    fileHandle = null
    return { path: null, name: file.name, text: await file.text(), encoding: 'utf8', bom: false }
  },
  async openPath() {
    return null
  },
  async save(payload) {
    if (fileHandle) {
      const w = await fileHandle.createWritable()
      await w.write(payload.text)
      await w.close()
      return { ok: true, path: null, name: fileHandle.name }
    }
    return web.saveAs(payload)
  },
  async saveAs(payload) {
    const name = payload.suggestedName || t('documento') + '.md'
    try {
      if (window.showSaveFilePicker) {
        const handle = await window.showSaveFilePicker({
          suggestedName: name,
          types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md'] } }],
        })
        fileHandle = handle
        return web.save(payload)
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return { ok: false, canceled: true }
    }
    download(name, payload.text, 'text/markdown')
    return { ok: true, path: null, name }
  },
  setDirty() {},
  setTitle(title) {
    document.title = title
  },
  setDocInfo() {},
  saveRecovery() {},
  clearRecovery() {},
  async newWindow() {
    window.open(location.href.split('?')[0], '_blank')
  },
  async exportPdf() {
    return { ok: false, web: true }
  },
  async printDoc() {
    return { ok: false, web: true }
  },
  async exportHtml({ html, suggestedName }) {
    download(suggestedName || t('documento') + '.html', html, 'text/html')
    return { ok: true }
  },
  async pickImage() {
    return null
  },
  async pickFile() {
    return null
  },
  async savePastedImage() {
    return null
  },
  async importImage() {
    return null
  },
  getPathForFile() {
    return null
  },
  async getSettings() {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
    } catch {
      return {}
    }
  },
  async setSettings(patch) {
    try {
      const current = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, ...patch }))
    } catch {
      /* ignore */
    }
    return patch
  },
  async openExternal(url) {
    window.open(url, '_blank', 'noopener')
  },
  async openLocal() {},
  async showInFolder() {},
  async getAppInfo() {
    return { version: '1.0.0', desktop: false }
  },
  async getDefaultAppStatus() {
    return { supported: false }
  },
  async openDefaultApps() {},
  onMenu() {},
  onOpenDocument() {},
  onExternalChange() {},
  onSaveAndClose() {},
  onLanguageChanged() {},
  reloadWindow() {
    location.reload()
  },
  closeWindow() {
    window.close()
  },
  setNativeTheme() {},
}

const desktop = api && {
  getInitialDocument: () => api.getInitialDocument(),
  openDialog: (opts) => api.openDialog(opts),
  openPath: (p, opts) => api.openPath(p, opts),
  save: (payload) => api.save(payload),
  saveAs: (payload) => api.saveAs(payload),
  setDirty: (d) => api.setDirty(d),
  setTitle: () => {},
  setDocInfo: (info) => api.setDocInfo(info),
  saveRecovery: (data) => api.saveRecovery(data),
  clearRecovery: (id) => api.clearRecovery(id),
  newWindow: (p) => api.newWindow(p),
  exportPdf: (job) => api.exportPdf(job),
  printDoc: (job) => api.printDoc(job),
  exportHtml: (payload) => api.exportHtml(payload),
  pickImage: () => api.pickImage(),
  pickFile: () => api.pickFile(),
  savePastedImage: (payload) => api.savePastedImage(payload),
  importImage: (payload) => api.importImage(payload),
  getPathForFile: (file) => api.getPathForFile(file),
  getSettings: () => api.getSettings(),
  setSettings: (s) => api.setSettings(s),
  openExternal: (url) => api.openExternal(url),
  openLocal: (p) => api.openLocal(p),
  showInFolder: () => api.showInFolder(),
  getAppInfo: () => api.getAppInfo(),
  getDefaultAppStatus: () => api.getDefaultAppStatus(),
  openDefaultApps: () => api.openDefaultApps(),
  onMenu: (cb) => api.onMenu(cb),
  onOpenDocument: (cb) => api.onOpenDocument(cb),
  onExternalChange: (cb) => api.onExternalChange(cb),
  onSaveAndClose: (cb) => api.onSaveAndClose(cb),
  onLanguageChanged: (cb) => api.onLanguageChanged(cb),
  reloadWindow: () => api.reloadWindow(),
  closeWindow: () => api.closeWindow(),
  setNativeTheme: (t) => api.setNativeTheme(t),
}

export const platform = desktop || web
