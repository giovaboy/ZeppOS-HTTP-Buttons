import { BaseApp } from "@zeppos/zml/base-app"
import { writeFileSync, readFileSync, statSync, rmSync } from "@zos/fs"
import { log } from "@zos/utils"
import { getDeviceInfo } from "@zos/device"
import { logs, logsEnabled, MEM_TRACE } from "./config.js"
import { memorySnapshot, dataFilesText } from "./utils/memory.js"

const logger = log.getLogger("http-buttons-app")

// Log levels of this build (config.js LOG_LEVEL), read once: app.js's own
// methods don't call module functions shared with the pages
// (field-notes.md, "app.js and undefined names")
const LOG_TRACE = logs('trace')
const LOG_INFO = logs('info')
// false only with LOG_LEVEL 'off' (public releases): no line leaves the watch
const LOG_WARN = logs('warn')

// Watch lines waiting at most for the phone (the oldest are dropped)
const REMOTE_LOG_MAX = 100
// A batch unanswered this long goes again, as it was (same id: the phone
// skips one it stored already). The answer, not the batch, was what got lost
// as the buttons page closed (the phone had the lines); at 90 s the lines of
// a minute and a half piled up meanwhile and the oldest were dropped
const REMOTE_LOG_LOST_MS = 20000
// Lines still waiting when the app closes: sent at the next start
const PENDING_LOG_FILE = 'pending_log.json'
// Before each request ZML shakes hands with the phone, 5 s by default: with
// the phone busy (a burst of presses, a file transfer) requests failed with
// "shake timeout after 5121ms". 20 s worked in zeppamp (field-notes.md,
// "Messaging")
const SHAKE_TIMEOUT_MS = 20000
// The memory test's files (config.js MEM_TRACE; utils/remote-log.js memTrace,
// memTraceCard)
const MEM_FILE = 'memtrace.json'
const MEM_CARD_FILE = 'memtrace_card.json'
const MEM_KEEP = 12

App(
  BaseApp({
    globalData: {},
    onCreate(options) {
      // On the app's messaging object, beside ZML's requestTimeout (60 s);
      // the pages' requests go through it too
      if (this.messaging) this.messaging.shakeTimeout = SHAKE_TIMEOUT_MS
      this._loadPendingLog()
      this.remoteLog(`app started${this.messaging ? '' : ' (no messaging object: shake timeout left at 5 s)'}`)
      if (MEM_TRACE) {
        this._loadMemTrace()
        this._memTrace('created')
        this.remoteLog(`[mem] the watch's files: ${dataFilesText()}`)
      }
    },

    onDestroy(options) {
      if (MEM_TRACE) this._memTrace('closing')
      this._savePendingLog()
    },

    // ── Memory test (config.js MEM_TRACE, temporary) ─────────────────
    // The app's own lines, as utils/remote-log.js memTrace does for the pages
    // (its list of kept lines in globalData, shared with them)
    _memTrace(where) {
      const line = `[mem] app ${where}: ${memorySnapshot()}`
      this.remoteLog(line)
      try {
        const kept = this.globalData.memKept || (this.globalData.memKept = [])
        kept.push(`${new Date().toTimeString().slice(0, 8)} ${line}`)
        if (kept.length > MEM_KEEP) kept.splice(0, kept.length - MEM_KEEP)
        writeFileSync({ path: MEM_FILE, data: JSON.stringify(kept), options: { encoding: 'utf8' } })
      } catch (e) { /* the line went to the phone anyway */ }
    },

    // The lines kept in the files: the pages' last ones (said again: a crash
    // lost what wasn't sent; the phone keeps a line twice if it had it), and
    // the card's (it can't reach the phone). Both files then removed
    _loadMemTrace() {
      const take = (path, mark) => {
        try {
          if (!statSync({ path })) return
          const kept = JSON.parse(readFileSync({ path, options: { encoding: 'utf8' } }) || '[]')
          rmSync({ path })
          if (Array.isArray(kept)) kept.forEach((l) => this.remoteLog(`${l} ${mark}`))
        } catch (e) { /* none kept */ }
      }
      take(MEM_FILE, '(kept from the last run)')
      take(MEM_CARD_FILE, '(from the card)')
    },

    // The watch's name for the PC's files (logging.md "Lines to the PC": one
    // file per watch): its model and the last 6 of its uuid (getDeviceInfo,
    // API 4.2), e.g. amazfit-cheetah-2-ultra-a1b2c3; '' before. Only the
    // file's name: the uuid isn't logged
    _deviceTag() {
      if (this._devTag === undefined) {
        let tag = ''
        try {
          const info = getDeviceInfo() || {}
          const model = String(info.deviceName || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 24)
          const id = String(info.uuid || '').replace(/[^A-Za-z0-9]/g, '').slice(-6).toLowerCase()
          tag = [model, id].filter(Boolean).join('-')
        } catch (e) { tag = '' }
        this._devTag = tag
      }
      return this._devTag
    },

    // Files pushed by the phone (the snapshots of image buttons). ZML
    // registers this app-level handler at start; it stays for the app's life,
    // unlike a page's onReceivedFile, whose offFile() in the page's onDestroy
    // detaches the inbox for the whole app. The page showing the buttons
    // registers itself in globalData.onIncomingFile.
    onReceivedFile(file) {
      const handler = this.globalData && this.globalData.onIncomingFile
      if (typeof handler === 'function') handler(file)
      else this.devLog(`file ${file && file.fileName} arrived with no page to show it`)
    },

    // ── Media events ─────────────────────────────────────────
    // The player and the recorder (utils/audio-play.js, utils/audio-test.js)
    // get these app functions as their listeners, never a page's: the player
    // is kept in globalData beyond its page, and a page's own listeners kept
    // each closed audio page in memory for the app's life (+9 to +88 KB per
    // page, field-notes.md "Memory"). Each event goes to the handlers of the
    // page open now (globalData.media.handlers[kind], set by the page and
    // dropped as it closes). One function per kind and event, made once
    _mediaRelay(kind, ev) {
      const g = this.globalData
      const relays = g.mediaRelays || (g.mediaRelays = {})
      const key = kind + '.' + ev
      if (!relays[key]) {
        relays[key] = (...args) => {
          const all = g.media && g.media.handlers
          const h = all && all[kind]
          if (h && typeof h[ev] === 'function') return h[ev](...args)
        }
      }
      return relays[key]
    },

    // ── Remote log ───────────────────────────────────────────
    // Watch lines sent to the phone's Logs box (settings page, [w] prefix):
    // shared rule ../_shared/zeppos-ai-doc/logging.md. Three levels: devLog
    // (trace: diagnostics), remoteLog (info: main events), warnLog (problems,
    // always). Pages reach them through utils/remote-log.js.

    remoteLog(msg) {
      if (LOG_INFO) this._sendLog(msg)
      else if (LOG_WARN) logger.log(msg)
    },

    warnLog(msg) {
      if (LOG_WARN) this._sendLog(msg)
      else if (LOG_WARN) logger.log(msg)
    },

    devLog(msg) {
      if (LOG_TRACE) this._sendLog(msg)
      else if (LOG_WARN) logger.log(msg)
    },

    // Lines carry the watch time (its clock runs ~2 s behind the phone's).
    // If the phone can't be reached they wait (up to REMOTE_LOG_MAX) and go
    // with the next line.
    _sendLog(msg) {
      logger.log(`[remote] ${msg}`)
      const queue = this._remoteLog || (this._remoteLog = [])
      queue.push(`${new Date().toTimeString().slice(0, 8)} ${msg}`)
      if (queue.length > REMOTE_LOG_MAX) queue.splice(0, queue.length - REMOTE_LOG_MAX)
      this._flushRemoteLog()
    },

    // One batch at a time, each with its id. A batch refused, or unanswered
    // after REMOTE_LOG_LOST_MS (checked on the next line: a timer would die
    // with the page that started it), goes again as it was, before any new
    // line; the phone skips an id it has
    _flushRemoteLog() {
      const sending = this._remoteLogSending
      if (sending && Date.now() - sending.at > REMOTE_LOG_LOST_MS) {
        this._remoteLogSending = null
        this._remoteLogRetry = sending
      }
      if (this._remoteLogSending) return
      let batch = this._remoteLogRetry
      this._remoteLogRetry = null
      if (!batch) {
        if (!this._remoteLog || !this._remoteLog.length) return
        if (!this._logRun) { this._logRun = Date.now().toString(36); this._logSeq = 0 }
        batch = { id: `${this._logRun}.${++this._logSeq}`, lines: this._remoteLog.splice(0) }
      }
      batch.at = Date.now()
      this._remoteLogSending = batch
      let sent
      try { sent = this.request({ method: 'debug.deviceLog', params: { lines: batch.lines, batch: batch.id, device: logsEnabled() ? this._deviceTag() : undefined } }) } catch (e) { sent = Promise.reject(e) }
      Promise.resolve(sent).then(
        () => { if (this._remoteLogSending === batch) { this._remoteLogSending = null; this._flushRemoteLog() } },
        () => { if (this._remoteLogSending === batch) { this._remoteLogSending = null; this._remoteLogRetry = batch } },
      )
    },

    // The lines not confirmed by the phone (waiting, or in a batch still
    // unanswered) go to a small file at close... Leaving the unanswered batch
    // out lost the last "[page] closed" line twice on the device: it is kept,
    // and the phone skips a line "from the last run" it already has.
    _savePendingLog() {
      try {
        const sending = this._remoteLogSending
        const retry = this._remoteLogRetry
        const lines = [].concat(retry ? retry.lines : [], sending ? sending.lines : [], this._remoteLog || [])
        if (!lines.length) return
        writeFileSync({
          path: PENDING_LOG_FILE,
          data: JSON.stringify(lines.slice(-REMOTE_LOG_MAX)),
          options: { encoding: 'utf8' },
        })
      } catch (e) { /* never throw from the logger */ }
    },

    // ...and are queued again at the next start, marked as from before
    _loadPendingLog() {
      try {
        if (!statSync({ path: PENDING_LOG_FILE })) return
        // A release build after a test one: the lines it left are dropped
        if (!LOG_WARN) { rmSync({ path: PENDING_LOG_FILE }); return }
        const text = readFileSync({ path: PENDING_LOG_FILE, options: { encoding: 'utf8' } })
        rmSync({ path: PENDING_LOG_FILE })
        const lines = JSON.parse(text || '[]')
        if (Array.isArray(lines) && lines.length) {
          this._remoteLog = lines.map((l) => `${l} (from the last run)`).slice(-REMOTE_LOG_MAX)
        }
      } catch (e) { /* never throw from the logger */ }
    },
  })
);
