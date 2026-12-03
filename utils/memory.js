// The app's memory, for trace lines (getPerformance, API 4.0; this app is
// compatible down to 3.0, where the export is missing: "mem n/a"). The limit an
// app meets is the system's memory, not a share per app (field-notes.md,
// "Memory").
import { getPerformance } from '@zos/app'
import { getAllAppServices } from '@zos/app-service'
import { readdirSync, statSync } from '@zos/fs'

// app.json appId: the app's entry in the list of running apps
const APP_ID = 1045755
const KB = (n) => Math.round((n || 0) / 1024)

// An error's text for a log line: QuickJS throws null when it can't even make
// the error (out of memory)
export function errorText(e) {
  if (e === null) return 'null (the JS ran out of memory)'
  if (e === undefined) return 'undefined'
  if (typeof e === 'string') return e
  if (e.message) return e.message
  if (e.status) return 'HTTP ' + e.status
  try { return JSON.stringify(e).slice(0, 200) } catch (x) { return String(e) }
}

// "mem 312 KB (peak 480), system 3100/5120 KB", or "mem n/a" before API 4.0
// (lines read "build: " with nothing after it on an API 3 watch)
export function memoryUsage() {
  try {
    if (typeof getPerformance !== 'function') return 'mem n/a'
    const memory = getPerformance('memory')
    const m = memory && memory.memory
    if (!m) return 'mem n/a'
    const apps = m.app || []
    const app = apps.find((a) => Number(a.appid) === APP_ID) || (apps.length === 1 ? apps[0] : null)
    let line = app ? `mem ${KB(app.used)} KB (peak ${KB(app.peak)})` : `mem: app not listed`
    if (m.system) line += `, system ${KB(m.system.used)}/${KB(m.system.total)} KB`
    return line
  } catch (e) {
    return `mem: ${errorText(e)}`
  }
}

// Size of a text for a log line: "812 B", "3.2 KB"
export function sizeText(chars) {
  if (!(chars >= 0)) return '? B'
  return chars < 1024 ? `${chars} B` : `${(chars / 1024).toFixed(1)} KB`
}

// ── Memory test (config.js MEM_TRACE, temporary) ─────────────────────────
// The whole of getPerformance('memory') in one line: the system's used /
// total and what no listed app accounts for; this app's used / peak and its
// 6 heaviest files (used/peak); every other app listed (used, peak, its 3
// heaviest files); every leaking entry (what the system lists as not yet
// released); the app services running (getAllAppServices). KB everywhere
const fileName = (f) => {
  const s = String(f || '?')
  const i = s.search(/(page|utils|app-widget|app-side)\//)
  return i >= 0 ? s.slice(i) : s.split('/').pop()
}
const topFiles = (modules, n) => (modules || []).slice()
  .sort((a, b) => (b.used || 0) - (a.used || 0)).slice(0, n)
  .map((x) => `${fileName(x.file)} ${KB(x.used)}${typeof x.peak === 'number' ? `/${KB(x.peak)}` : ''}`).join(', ')

export function memorySnapshot() {
  try {
    if (typeof getPerformance !== 'function') return 'mem n/a (no getPerformance before API 4.0)'
    const m = (getPerformance('memory') || {}).memory
    if (!m) return 'mem n/a'
    const sys = m.system || {}
    const apps = m.app || []
    const listed = apps.reduce((n, a) => n + (a.used || 0), 0)
    const mine = apps.find((a) => Number(a.appid) === APP_ID)
    const others = apps.filter((a) => a !== mine)
    let line = `system ${KB(sys.used)}/${KB(sys.total)} KB, not listed ${KB((sys.used || 0) - listed)} KB`
    line += mine ? `; app ${KB(mine.used)} KB peak ${KB(mine.peak)} [${topFiles(mine.modules, 6) || 'no files'}]` : '; app not listed'
    line += `; others: ${others.map((a) => `${a.appid} ${KB(a.used)} peak ${KB(a.peak)}${a.modules && a.modules.length ? ` [${topFiles(a.modules, 3)}]` : ''}`).join('; ') || 'none'}`
    line += `; leaking: ${(m.leaking || []).map((l) => `${Number(l.appid) === APP_ID ? 'this' : l.appid} ${KB(l.used)}${l.modules && l.modules.length ? ` [${topFiles(l.modules, 4)}]` : ''}`).join('; ') || 'none'}`
    let services = '?'
    try { services = (getAllAppServices() || []).join(', ') || 'none' } catch (e) { services = `? (${errorText(e)})` }
    return `${line}; services: ${services}`
  } catch (e) {
    return `mem: ${errorText(e)}`
  }
}

// The files in the app's data folder and their sizes (the watch keeps no
// localStorage: the config's copy, the log lines left at close, the last
// recording, the memory test's lines, the pictures and clips received in
// download/): "config_copy.json 5.1 KB, … ; download: 2 files, 240 KB"
export function dataFilesText() {
  const list = (dir) => {
    for (const p of dir === '' ? ['', '.', '/'] : [dir]) {
      try { const names = readdirSync({ path: p }); if (Array.isArray(names)) return { p, names } } catch (e) { /* next */ }
    }
    return null
  }
  const size = (path) => { try { const st = statSync({ path }); return st && st.size ? st.size : 0 } catch (e) { return 0 } }
  try {
    const root = list('')
    if (!root) return 'data folder not readable'
    const prefix = root.p && root.p !== '/' && root.p !== '.' ? root.p + '/' : ''
    const files = root.names.filter((n) => n !== 'download').map((n) => `${n} ${sizeText(size(prefix + n))}`)
    const dl = list('download')
    let dlText = 'download: none'
    if (dl) {
      const bytes = dl.names.reduce((s, n) => s + size('download/' + n), 0)
      dlText = `download: ${dl.names.length} files, ${sizeText(bytes)}`
    }
    return `${files.join(', ') || 'no files'}; ${dlText}`
  } catch (e) {
    return `data folder: ${errorText(e)}`
  }
}
