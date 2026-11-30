// Preload: the only bridge between the web page and the system.
// File paths for writing are always decided by the main process.
const { contextBridge, ipcRenderer, webUtils } = require('electron')

const on = (channel, cb) => {
  const handler = (_e, ...args) => cb(...args)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

let language = 'it'
try {
  language = ipcRenderer.sendSync('app:language') || 'it'
} catch {
  /* ignore */
}

contextBridge.exposeInMainWorld('mdrw', {
  // interface language, fixed for the lifetime of the page (see src/i18n/i18n.js)
  language,
  onLanguageChanged: (cb) => on('app:language', cb),
  getInitialDocument: () => ipcRenderer.invoke('doc:initial'),
  openDialog: (opts) => ipcRenderer.invoke('doc:open-dialog', opts || {}),
  openPath: (p, opts) => ipcRenderer.invoke('doc:open-path', p, opts || {}),
  save: (payload) => ipcRenderer.invoke('doc:save', payload),
  saveAs: (payload) => ipcRenderer.invoke('doc:save-as', payload),
  setDirty: (dirty) => ipcRenderer.send('doc:dirty', !!dirty),
  setDocInfo: (info) => ipcRenderer.send('doc:info', info),
  saveRecovery: (data) => ipcRenderer.send('recovery:save', data),
  clearRecovery: (id) => ipcRenderer.send('recovery:clear', id),
  newWindow: (arg) => ipcRenderer.invoke('win:new', arg || null),
  closeWindow: () => ipcRenderer.send('win:close-confirmed'),
  reloadWindow: () => ipcRenderer.send('win:reload'),
  exportPdf: (job) => ipcRenderer.invoke('pdf:export', job),
  printDoc: (job) => ipcRenderer.invoke('pdf:print', job),
  exportHtml: (payload) => ipcRenderer.invoke('html:export', payload),
  pickImage: () => ipcRenderer.invoke('image:pick'),
  pickFile: () => ipcRenderer.invoke('file:pick'),
  savePastedImage: (payload) => ipcRenderer.invoke('image:save-pasted', payload),
  importImage: (payload) => ipcRenderer.invoke('image:import', payload),
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || null
    } catch {
      return null
    }
  },
  getSettings: () => ipcRenderer.invoke('settings:get'),
  setSettings: (s) => ipcRenderer.invoke('settings:set', s),
  setNativeTheme: (t) => ipcRenderer.send('app:native-theme', t),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  openLocal: (p) => ipcRenderer.invoke('app:open-local', p),
  showInFolder: () => ipcRenderer.invoke('app:show-in-folder'),
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  getDefaultAppStatus: () => ipcRenderer.invoke('app:default-status'),
  openDefaultApps: () => ipcRenderer.invoke('app:open-default-apps'),
  onMenu: (cb) => on('menu', cb),
  onOpenDocument: (cb) => on('doc:open', cb),
  onExternalChange: (cb) => on('doc:external-change', cb),
  onSaveAndClose: (cb) => on('app:save-and-close', cb),
  getPrintJob: () => ipcRenderer.invoke('print:job'),
  printReady: (info) => ipcRenderer.send('print:ready', info),
  // used only by the automated tests (ignored by the main process otherwise)
  e2eInput: (events) => ipcRenderer.invoke('e2e:input', events),
  e2eInfo: () => ipcRenderer.invoke('e2e:info'),
  e2eCapture: (file) => ipcRenderer.invoke('e2e:capture', file),
  e2ePdf: (job, file) => ipcRenderer.invoke('e2e:pdf', job, file),
})
