import { BaseApp } from "@zeppos/zml/base-app"
import { writeFileSync, readFileSync, statSync, rmSync } from "@zos/fs"
import { remoteLogApp } from "zeppos-logs/watch-app"
import { LOGS, MEM_TRACE } from "./config.js"
import { memorySnapshot, dataFilesText } from "./utils/memory.js"

// The Logs box's files and keys on the watch: the lines still waiting when
// the app closes, sent at the next start (the name kept from before the
// package), and Detailed logs as the phone last said, for the next start
const PENDING_LOG_FILE = 'pending_log.json'
const LOG_LEVEL_KEY = 'log_level'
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
    // The Logs box (zeppos-logs: remoteLog / warnLog / devLog, flushLog,
    // logCall, logStart / logClose; lines wait and go together at quiet
    // moments: a page opened, a press settled, a problem, 40 lines or the
    // oldest 30 s old, the phone's Mark). Pages reach them through
    // utils/remote-log.js
    ...remoteLogApp({
      config: LOGS,
      name: 'http-buttons-app',
      levelKey: LOG_LEVEL_KEY,
      pendingFile: PENDING_LOG_FILE,
    }),

    globalData: {},
    onCreate(options) {
      // On the app's messaging object, beside ZML's requestTimeout (60 s);
      // the pages' requests go through it too
      if (this.messaging) this.messaging.shakeTimeout = SHAKE_TIMEOUT_MS
      // Before the first line (Detailed logs as last told, the lines the
      // last run left)
      this.logStart()
      this.remoteLog(`app started${this.messaging ? '' : ' (no messaging object: shake timeout left at 5 s)'}`)
      if (MEM_TRACE) {
        this._loadMemTrace()
        this._memTrace('created')
        this.remoteLog(`[mem] the watch's files: ${dataFilesText()}`)
      }
    },

    onDestroy(options) {
      if (MEM_TRACE) this._memTrace('closing')
      // After the last line: what didn't reach the phone goes at the next start
      this.logClose()
    },

    // The phone's pushes: Detailed logs switched (log.level), Mark (log.flush)
    onCall(msg) {
      this.logCall(msg)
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
  })
);
