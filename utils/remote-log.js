// Lines for the phone's Logs box, written from pages and their modules. They go
// through the app (app.js, zeppos-logs remoteLogApp): its queue outlives the
// page, and the phone scrubs every line (app-side/log.js) before storing it.
//
// Never put in a line: the session token, the typed {input}, headers or bodies.
// Say what happened with numbers (time, size, status, memory). Guard costly
// lines (memory, sizes) with logs('trace'): read at each call, so Detailed
// logs (the phone's settings page) turns them on without a rebuild.
//
// The three functions below are zeppos-logs/watch-page's, written here: the
// card (app-widget) imports this module and utils/config-copy.js, and
// watch-page would bring ZML's BasePage into the card's bundle. The pages'
// own part of the package is utils/trace.js.
import { MEM_TRACE } from '../config.js'
import { writeFileSync, readFileSync, statSync } from '@zos/fs'
import { getLogger } from './logger.js'
import { memorySnapshot } from './memory.js'

export { logs } from '../config.js'

const logger = getLogger('http-buttons')

function app() {
  try { return getApp() } catch (e) { return null }
}

// Diagnostics (trace builds, or Detailed logs)
export function devLog(msg) {
  const a = app()
  if (a && a.devLog) a.devLog(msg)
  else logger.debug(msg)
}

// The main events (info and trace builds)
export function infoLog(msg) {
  const a = app()
  if (a && a.remoteLog) a.remoteLog(msg)
  else logger.info(msg)
}

// A problem: in every build but the public releases; sent at once
export function warnLog(msg) {
  const a = app()
  if (a && a.warnLog) a.warnLog(msg)
  else logger.warn(msg)
}

// The waiting lines to the phone now: at a quiet moment (a button's presses
// all settled), so the Logs box shows a press soon after it
export function flushLogs() {
  const a = app()
  if (a && a.flushLog) a.flushLog()
}

// ── Memory test (config.js MEM_TRACE, temporary) ─────────────────────────
// A line at info: "[mem] <who> <where>: <the whole memory>", measured before
// anything of the line is built. The last MEM_KEEP lines also go to MEM_FILE,
// rewritten from a list the app keeps (globalData), not read back each time
// (reading a JSON file costs far more than keeping it); the app says them
// again at its next start (app.js _loadMemTrace): a crash loses the lines
// not sent yet. The card can't reach the phone: its lines go only to
// MEM_CARD_FILE (read and written each time, the card being rare), said at
// the app's next start
export const MEM_FILE = 'memtrace.json'
export const MEM_CARD_FILE = 'memtrace_card.json'
const MEM_KEEP = 12
const MEM_CARD_KEEP = 30
const clock = () => new Date().toTimeString().slice(0, 8)

export function memTrace(who, where) {
  if (!MEM_TRACE) return
  const line = `[mem] ${who} ${where}: ${memorySnapshot()}`
  infoLog(line)
  const a = app()
  const g = a && a.globalData
  try {
    const kept = (g && (g.memKept || (g.memKept = []))) || []
    kept.push(`${clock()} ${line}`)
    if (kept.length > MEM_KEEP) kept.splice(0, kept.length - MEM_KEEP)
    writeFileSync({ path: MEM_FILE, data: JSON.stringify(kept), options: { encoding: 'utf8' } })
  } catch (e) { /* the line went to the phone anyway */ }
}

// The card's (no app to send through): only into its own file
export function memTraceCard(where) {
  if (!MEM_TRACE) return
  const line = `${clock()} [mem] card ${where}: ${memorySnapshot()}`
  try {
    let kept = []
    try { if (statSync({ path: MEM_CARD_FILE })) kept = JSON.parse(readFileSync({ path: MEM_CARD_FILE, options: { encoding: 'utf8' } }) || '[]') } catch (e) { kept = [] }
    if (!Array.isArray(kept)) kept = []
    kept.push(line)
    writeFileSync({ path: MEM_CARD_FILE, data: JSON.stringify(kept.slice(-MEM_CARD_KEEP)), options: { encoding: 'utf8' } })
  } catch (e) { /* lost */ }
}
