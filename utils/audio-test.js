// EXPERIMENT (test mode only): record audio on the watch and POST it from the
// phone, to learn what can be done. A test-suite button with `audio_test`
// records (@zos/media RECORDER, OPUS only), moves the bytes to the phone as
// base64 parts over ZML messaging (the side service can't read a file it
// receives, nor upload one), and the phone tries the standard ways a service
// takes audio against an echo server (app-side/audio-test.js): raw binary
// body, multipart/form-data, base64 in JSON. The verdict per way is shown on
// the watch and logged.
//
// It goes to production only if all three ways work. Not in the settings page
// nor in the config schema until then.
//
// Logged (trace): recorder events and times, the file's size, bytes/s, its
// first bytes (is it an Ogg file?), each part's transfer time, memory. Never
// the audio itself.
import { deleteWidget } from '@zos/ui'
import { getText } from '@zos/i18n'
import { create, id, codec } from '@zos/media'
import { statSync, readFileSync, rmSync } from '@zos/fs'
import { bytesToBase64, hexHead } from './base64.js'
import { progressScreen } from './progress-screen.js'
import { playAudioFile, isAudioPlaying, stopAudioPlay, noteRecorderMade, releasePlayerForRecorder, releaseMedia, mediaMethods, availableText, setRecordingCheck, recordingOver, makePlayerAhead, relayed, setMediaHandlers, dropMediaHandlers } from './audio-play.js'
import { parseOpusFrames } from './opus-frames.js'
import { SYSTEM_MODAL } from './constants.js'
import { devLog, infoLog, warnLog, memTrace } from './remote-log.js'
import { memoryUsage, errorText, sizeText } from './memory.js'

const AUDIO_FILE = 'audio_test.opus'
const DEFAULT_SECONDS = 5
const MAX_SECONDS = 30
// Bytes per message to the phone (a multiple of 3: the parts' base64 joins
// into one text). ~12 KB of base64 each: 6 KB parts took 0.7–3 s each, the
// time going to the messages more than their size
const PART_BYTES = 9000
// No STOP event this long after stop(): the file is read anyway
const STOP_WAIT_MS = 3000
const NO_EVENTS_WAIT_MS = 800
// The phone's tests (several POSTs of the recording): the RPC window
const TESTS_RPC_MS = 120000

// The test running on this page (one at a time: the button's press queue
// holds the others), so the page's onDestroy can stop it
let current = null

// The recorder holds the microphone from the start until its file is read:
// meanwhile a file to play waits (utils/audio-play.js)
setRecordingCheck(() => !!current && !current.finished && !current.read)

// `hooks.onRecorded(bytes, run)`: a button's own request takes the recording
// (page/run) instead of the echo-server tests; it ends the run with
// run.finish(text, isError), text null when the request showed its result
export function runAudioTest(vm, button, pageid, label, done, hooks = {}) {
  if (current) {
    warnLog(`[audio] ${label}: another recording is running`)
    vm.showResult('A recording is already running', pageid, true, SYSTEM_MODAL)
    return done()
  }
  const opts = button.audio_test || {}
  const seconds = Math.min(MAX_SECONDS, Math.max(1, Number(opts.seconds) || DEFAULT_SECONDS))
  const tag = `[audio] ${label}`
  const run = current = { vm, tag, button, pageid, onRecorded: hooks.onRecorded || null, keepScreen: !!hooks.keepScreen, title: hooks.title || button.text || '', t0: Date.now(), tStart: 0, tStop: 0, stopped: false, finished: false, widgets: [], timers: [], recorder: null }
  devLog(`${tag}: test asked, ${seconds}s max; ${memoryUsage()}`)

  const finish = (text, isError) => {
    if (run.finished) return
    run.finished = true
    // keepScreen: the REC screen ("Sending…") stays until the page goes
    // (page/run opened by the buttons page goes straight back)
    cleanup(run, run.keepScreen)
    if (current === run) current = null
    recordingOver()
    if (text) vm.showResult(text, pageid, isError, SYSTEM_MODAL)
    done()
  }
  run.finish = finish

  // The last recording's file would be read if this one writes nothing
  try { if (statSync({ path: AUDIO_FILE })) rmSync({ path: AUDIO_FILE }) } catch (e) { /* not there */ }

  drawOverlay(run, seconds, () => stopRecording(run, 'tap'))

  let recorder
  try {
    recorder = run.recorder = getRecorder(tag)
  } catch (e) {
    warnLog(`${tag}: recorder not created: ${errorText(e)}`)
    // e.g. PERMISSION_DENIED device:os.mic without the app.json permission
    return finish(getText('audio_no_recorder') + '\n' + errorText(e), true)
  }
  const start = () => {
    if (run.finished) return
    try {
      recorder.setFormat(codec.OPUS, { target_file: 'data://' + AUDIO_FILE })
      recorder.start()
      devLog(`${tag}: start() called, status ${statusText(recorder)}`)
      memTrace(tag, `recording started (${seconds}s max)`)
    } catch (e) {
      warnLog(`${tag}: recording failed to start: ${errorText(e)}`)
      return finish(getText('audio_start_failed') + '\n' + errorText(e), true)
    }
    // The stop at the limit, from the start (the START event resets it). A
    // 10 s test stopped at 14.4 s on the 200 ms ticks below while a file
    // was coming in: its own timer
    run.limitTimer = setTimeout(() => stopRecording(run, 'limit'), seconds * 1000)
    run.timers.push(run.limitTimer)
  }
  // Playing while the recorder starts: the player then refused the next
  // file (status 7). Playback stops first, the recorder starts a moment later
  if (isAudioPlaying()) {
    devLog(`${tag}: playback stopped for the recording`)
    stopAudioPlay('a recording starts')
    run.timers.push(setTimeout(start, 400))
  } else {
    start()
  }
  run.seconds = seconds

  // The time on screen
  run.timers.push(setInterval(() => {
    if (run.stopped) return
    const from = run.tStart || run.t0
    const s = Math.min(seconds, (Date.now() - from) / 1000)
    if (run.screen) { run.screen.setValue(`${s.toFixed(1)} / ${seconds} s`); run.screen.setProgress(s / seconds) }
  }, 200))
}

// The last recording, played on the watch: the player with the watch's own
// OPUS, no phone involved (utils/audio-play.js)
export function playLastRecording(vm, pageid, label, done, onEnd, extra = {}) {
  if (current) {
    vm.showResult('A recording is running', pageid, true, SYSTEM_MODAL)
    done()
    return false
  }
  let st = null
  try { st = statSync({ path: AUDIO_FILE }) } catch (e) { st = null }
  if (!st || !st.size) {
    vm.showResult('No recording yet: record one with 🎤 first', pageid, true, SYSTEM_MODAL)
    done()
    return false
  }
  // Its length from its packets: the player gives 0 for the watch's own
  // recording, and the progress bar needs it
  let duration = 0
  try {
    const buf = readFileSync({ path: AUDIO_FILE })
    const f = buf ? parseOpusFrames(new Uint8Array(buf)) : null
    if (f && f.packets && f.parsed === f.total) duration = f.ms / 1000
    devLog(`[play] ${label}: the recording reads as ${f ? `${f.packets} packets, ${f.ms} ms` : 'nothing'}`)
  } catch (e) {
    devLog(`[play] ${label}: the recording's length not worked out: ${errorText(e)}`)
  }
  playAudioFile(vm, 'data://' + AUDIO_FILE, { tag: `[play] ${label}`, pageid, remove: false, label: 'Last recording', onEnd, duration, ...extra })
  done()
  return true
}

// The page goes away: the recording stops, nothing is sent. The recorder is
// kept for the next page, as the player is: the player made on one page
// played on the next one
// A key stopped it (page/run: SELECT, as a tap): true if a recording was running
export function stopRecordingNow(why) {
  const run = current
  if (!run || run.stopped || run.finished) return false
  stopRecording(run, why)
  return true
}

export function stopAudioTest() {
  // The page closes: its handlers of the recorder's events go
  dropMediaHandlers('recorder', recorderHandlers)
  recorderHandlers = null
  const run = current
  if (!run) return
  devLog(`${run.tag}: page closed during the test`)
  run.finished = true
  cleanup(run)
  current = null
}

// One recorder: on the watch a second create(id.RECORDER) on the same page
// gave nothing ("cannot read property 'addEventListener' of undefined").
// Its events go to the test running
// One recorder per page, made on the page: a second create(id.RECORDER) on
// one page gave nothing, and one kept from a page that had gone was no
// longer an object ("hmMedia object expected" on the Cheetah; the player
// kept so works: utils/audio-play.js appMedia)
let recorder = null
let recorderHandlers = null
function getRecorder(tag) {
  if (recorder) return recorder
  let r = create(id.RECORDER)
  // Nothing: the player may hold the audio (on the Balance only one of the two
  // could exist). It lets go (release(), where it has it), and again
  if (!r && releasePlayerForRecorder(tag)) {
    r = create(id.RECORDER)
    devLog(`${tag}: ${r ? 'recorder made after the player\'s release()' : 'still no recorder after the player\'s release()'}`)
  }
  if (!r) throw new Error('create(id.RECORDER) gave nothing')
  // The player, if it can't be made later, has the recorder let go: then a
  // new recorder is made for the next test
  noteRecorderMade((t) => {
    if (!recorder || current) return false
    const done = releaseMedia(recorder, t, 'recorder')
    recorder = null
    return done
  })
  devLog(`${tag}: recorder's functions: ${mediaMethods(r)}; ${availableText(r)}`)
  makePlayerAhead(tag)
  recorder = r
  devLog(`${tag}: recorder created`)
  return listenRecorder(r)
}

// This page's handlers of the recorder's events, through the app's relays
// (see utils/audio-play.js listenPlayer)
function listenRecorder(r) {
  const h = {}
  h.START = (result) => {
    const run = current
    if (!run || run.finished) return
    run.tStart = Date.now()
    devLog(`${run.tag}: START event (result ${result}) ${run.tStart - run.t0}ms after the press, status ${statusText(r)}`)
    if (result === false) {
      warnLog(`${run.tag}: the recorder did not start (permission? microphone busy?)`)
      return run.finish(getText('audio_not_started'), true)
    }
    // The limit counts from here
    if (run.limitTimer && !run.stopped) {
      clearTimeout(run.limitTimer)
      run.limitTimer = setTimeout(() => stopRecording(run, 'limit'), (run.seconds || DEFAULT_SECONDS) * 1000)
      run.timers.push(run.limitTimer)
    }
  }
  h.STOP = (result) => {
    const run = current
    if (!run || run.finished) return
    devLog(`${run.tag}: STOP event (result ${result}) ${run.tStop ? Date.now() - run.tStop : '?'}ms after stop(), file ${fileSize()} B`)
    afterStop(run, 'STOP event')
  }
  recorderHandlers = h
  setMediaHandlers('recorder', h)
  r.addEventListener(r.event.START, relayed('recorder', 'START', h.START))
  r.addEventListener(r.event.STOP, relayed('recorder', 'STOP', h.STOP))
  return r
}

function fileSize() {
  try { const st = statSync({ path: AUDIO_FILE }); return (st && st.size) || 0 } catch (e) { return 0 }
}

function statusText(recorder) {
  try {
    const s = recorder.getStatus()
    const st = recorder.state || {}
    const name = Object.keys(st).find((k) => st[k] === s)
    return name ? `${name} (${s})` : String(s)
  } catch (e) {
    return `? (${errorText(e)})`
  }
}

function stopRecording(run, why) {
  if (run.stopped || run.finished) return
  run.stopped = true
  run.tStop = Date.now()
  const recMs = run.tStop - (run.tStart || run.t0)
  run.recMs = recMs
  devLog(`${run.tag}: stop (${why}) after ${recMs}ms of recording${run.tStart ? '' : ' (no START event yet)'}`)
  if (run.screen) {
    // Sending: no more REC (nor its dot); the bar stays where it got
    run.screen.stopBlink(false)
    run.screen.setTitle('')
    run.screen.setValue(getText('run_sending'))
    run.screen.setNote('')
    run.screen.setStop('')
  }
  try { run.recorder.stop() } catch (e) { warnLog(`${run.tag}: stop() failed: ${errorText(e)}`) }
  // The file is read on the STOP event, or after this wait without one. A
  // recorder that sent no START sends no STOP either (an API 3 watch, whose
  // recorder has no getStatus): a short wait, then the size must hold
  const wait = run.tStart ? STOP_WAIT_MS : NO_EVENTS_WAIT_MS
  run.timers.push(setTimeout(() => afterStop(run, `no STOP event in ${wait}ms`), wait))
}

function afterStop(run, why) {
  if (run.read || run.finished) return
  // The STOP event can come without a stop() (the recorder gave up)
  if (!run.stopped) {
    run.stopped = true
    run.tStop = Date.now()
    run.recMs = run.tStop - (run.tStart || run.t0)
    warnLog(`${run.tag}: recording stopped by itself after ${run.recMs}ms`)
  }
  run.read = true
  waitForFile(run, why)
}

// On the watch the file was still being written after the STOP event (67 B
// read 9 ms after it, 4.7 KB a few seconds later for 3 s): read once its
// size held for two checks in a row
const SETTLE_CHECK_MS = 150
const SETTLE_MAX_MS = 5000
function waitForFile(run, why) {
  const t0 = Date.now()
  const sizes = [fileSize()]
  let same = 0
  const check = () => {
    if (run.finished) return
    const s = fileSize()
    if (s !== sizes[sizes.length - 1]) { sizes.push(s); same = 0 } else same++
    const waited = Date.now() - t0
    if ((same >= 2 && s > 0) || waited >= SETTLE_MAX_MS) {
      devLog(`${run.tag}: file ${sizes.join(' → ')} B, ${same >= 2 ? 'settled' : 'still changing'} after ${waited}ms`)
      return readRecording(run, why)
    }
    run.timers.push(setTimeout(check, SETTLE_CHECK_MS))
  }
  run.timers.push(setTimeout(check, SETTLE_CHECK_MS))
}

function readRecording(run, why) {
  const { vm, tag } = run
  const tRead = Date.now()
  // The file is final: the microphone is free, a file waiting can play
  recordingOver()
  let bytes
  try {
    const st = statSync({ path: AUDIO_FILE })
    if (!st || !st.size) {
      warnLog(`${tag}: no recording on file (${why}): ${st ? 'empty' : 'no file'}`)
      return run.finish(getText('audio_nothing'), true)
    }
    const buf = readFileSync({ path: AUDIO_FILE })
    if (!buf) throw new Error('file not read')
    bytes = new Uint8Array(buf)
  } catch (e) {
    warnLog(`${tag}: recording not read: ${errorText(e)}`)
    return run.finish(getText('audio_not_read') + '\n' + errorText(e), true)
  }
  const recS = (run.recMs || 0) / 1000
  const ogg = bytes.length >= 4 && bytes[0] === 0x4f && bytes[1] === 0x67 && bytes[2] === 0x67 && bytes[3] === 0x53
  run.ogg = ogg
  infoLog(`${tag}: recorded ${recS.toFixed(1)}s, ${sizeText(bytes.length)} (${recS > 0 ? Math.round(bytes.length / recS) : '?'} B/s), ` +
    `${ogg ? 'an Ogg file' : 'NOT an Ogg file'}; read in ${Date.now() - tRead}ms (${why})`)
  memTrace(tag, `recording over and read, ${sizeText(bytes.length)}`)
  devLog(`${tag}: first bytes ${hexHead(bytes, 32)}; ${memoryUsage()}`)
  if (!ogg) {
    // Length + range + packet, over and over (utils/opus-frames.js)?
    const f = parseOpusFrames(bytes)
    devLog(`${tag}: as length-prefixed Opus packets: ${f.packets} packets, ${f.ms} ms of audio, ${f.configs || 'none'}` +
      `${f.stereo ? ', stereo' : ', mono'}; ${f.parsed === f.total ? 'the whole file reads so' : `breaks at byte ${f.parsed} of ${f.total}`}`)
  }
  if (run.onRecorded) {
    try { run.onRecorded(bytes, run) } catch (e) { run.finish(getText('audio_send_failed') + '\n' + errorText(e), true) }
    return
  }
  sendParts(run, bytes)
}

// The recording to the phone, part after part (base64 in ZML messages).
// Resolves the id the phone keeps it under
export function sendAudioParts(vm, bytes, tag, isGone = () => false) {
  const total = bytes.length
  const n = Math.ceil(total / PART_BYTES)
  const id = String(Date.now())
  const tSend = Date.now()
  devLog(`${tag}: sending ${sizeText(total)} in ${n} parts`)
  memTrace(tag, `sending ${sizeText(total)} in ${n} parts`)
  let chain = Promise.resolve()
  for (let i = 0; i < n; i++) {
    chain = chain.then(() => {
      if (isGone()) throw new Error('page closed')
      const from = i * PART_BYTES
      const data = bytesToBase64(bytes, from, Math.min(total, from + PART_BYTES))
      const tPart = Date.now()
      return vm.request({ method: 'AUDIO_PART', params: { id, i, n, data } }).then((r) => {
        if (!r || !r.ok) throw new Error((r && r.error) || 'refused')
        devLog(`${tag}: part ${i + 1}/${n} (${sizeText(data.length)} base64) in ${Date.now() - tPart}ms`)
      }, (e) => {
        warnLog(`${tag}: part ${i + 1}/${n} failed after ${Date.now() - tPart}ms: ${errorText(e)}`)
        throw new Error(`Sending to the phone failed (part ${i + 1}/${n})`)
      })
    })
  }
  return chain.then(() => {
    const ms = Date.now() - tSend
    infoLog(`${tag}: ${sizeText(total)} on the phone in ${ms}ms (${ms > 0 ? Math.round(total * 1000 / ms) : '?'} B/s)`)
    memTrace(tag, `${n} parts on the phone`)
    return id
  })
}

// The recording to the phone, one part after the other
function sendParts(run, bytes) {
  const { vm, tag } = run
  const total = bytes.length
  const n = Math.ceil(total / PART_BYTES)
  const testId = String(Date.now())
  const tSend = Date.now()
  let i = 0
  const next = () => {
    if (run.finished) return
    if (i >= n) {
      memTrace(tag, `${n} parts on the phone`)
      return runTests(run, testId, total, Date.now() - tSend)
    }
    const from = i * PART_BYTES
    const data = bytesToBase64(bytes, from, Math.min(total, from + PART_BYTES))
    const tPart = Date.now()
    vm.request({ method: 'AUDIO_PART', params: { id: testId, i, n, data } })
      .then((r) => {
        if (!r || !r.ok) throw new Error((r && r.error) || 'refused')
        devLog(`${tag}: part ${i + 1}/${n} (${sizeText(data.length)} base64) in ${Date.now() - tPart}ms`)
        i++
        next()
      })
      .catch((e) => {
        warnLog(`${tag}: part ${i + 1}/${n} failed after ${Date.now() - tPart}ms: ${errorText(e)}`)
        run.finish(getText('audio_part_failed').replace('{i}', String(i + 1)).replace('{n}', String(n)), true)
      })
  }
  devLog(`${tag}: sending ${sizeText(total)} in ${n} parts`)
  memTrace(tag, `sending ${sizeText(total)} in ${n} parts`)
  next()
}

function runTests(run, testId, total, sendMs) {
  const { vm, tag } = run
  const button = run.button || {}
  const request = button.request || {}
  infoLog(`${tag}: ${sizeText(total)} on the phone in ${sendMs}ms (${sendMs > 0 ? Math.round(total * 1000 / sendMs) : '?'} B/s); phone tests start`)
  const tTests = Date.now()
  vm.request({
    method: 'AUDIO_TEST',
    params: { id: testId, size: total, url: request.url, field: (button.audio_test && button.audio_test.field) || 'file', ogg: run.ogg },
  }, { timeout: TESTS_RPC_MS })
    .then((r) => {
      devLog(`${tag}: phone tests answered in ${Date.now() - tTests}ms; ${memoryUsage()}`)
      run.finish(resultText(run, total, sendMs, r), !r || !r.ok || !r.allOk)
    })
    .catch((e) => {
      warnLog(`${tag}: phone tests failed after ${Date.now() - tTests}ms: ${errorText(e)}`)
      run.finish('Phone tests failed:\n' + errorText(e), true)
    })
}

// The result on the watch: a few short lines (a round screen narrows at the
// bottom; the long version was cut after its 4th line). The details, bytes
// and times of each POST, are in the log
//   ✓ raw  ✓ multi  ✓ JSON
//   3.0 s · Ogg 5.8 KB
//   to phone 2.7 s
// and, for each way that failed, "multi: HTTP 400"
function resultText(run, total, sendMs, r) {
  const rec = `${((run.recMs || 0) / 1000).toFixed(1)} s`
  const phone = `to phone ${(sendMs / 1000).toFixed(1)} s`
  if (!r || !r.ok) return `${(r && r.error) || 'Tests failed on the phone'}\n${rec} · ${sizeText(total)}`
  // An older phone side: its own text
  if (!Array.isArray(r.results)) return `${rec} · ${sizeText(total)}\n${phone}\n${r.summary || ''}`
  const marks = r.results.map((x) => `${x.ok ? '✓' : '✗'} ${x.name}`).join('  ')
  const sent = `${rec} · ${r.isOgg ? 'Ogg' : 'Opus'} ${sizeText(r.sentBytes || total)}`
  const fails = r.results.filter((x) => !x.ok).map((x) => `${x.name}: ${x.short}`)
  return [marks, sent, phone].concat(fails).join('\n')
}

// Full screen while recording: the time, and a tap anywhere stops
// The recording's screen (utils/progress-screen.js, the design guide's
// horizontal progress): "REC" with its red dot blinking, the time big, the
// bar up to the longest time, how to send or cancel, "Stop". Only Stop (and
// the select key, page/run) stops and sends: a tap elsewhere does nothing
function drawOverlay(run, seconds, onStop) {
  const screen = run.screen = progressScreen({
    title: getText('rec_title'),
    dot: true,
    value: `0.0 / ${seconds} s`,
    note: getText('rec_note'),
    stop: getText('stop'),
    onStop,
  })
  run.widgets.push(...screen.widgets)
  run.timeText = true
}

function cleanup(run, keepScreen = false) {
  if (run.screen) run.screen.stopBlink(false)
  run.timers.forEach((t) => { clearTimeout(t); clearInterval(t) })
  run.timers = []
  if (run.recorder && !run.stopped) {
    run.stopped = true
    try { run.recorder.stop() } catch (e) { /* already stopped */ }
  }
  if (keepScreen) return
  run.widgets.forEach((w) => { try { deleteWidget(w) } catch (e) { /* gone */ } })
  run.widgets = []
  run.timeText = run.hintText = null
  run.screen = null
}
