// The keyboard the app draws, for watches without the system one
// (createKeyboard, API_LEVEL 4.0+; utils/keyboard.js). Used by the buttons
// page (page/index.[pf].layout.js) and by the page the shortcut card opens
// (page/run.js). Ported from Spark Controller's (utils/app-keyboard.js there,
// 2026-12-02), laid out as the system's QWERTY: ten keys across, 80 px
// high, the letters alone on black; the text above them (wrapped, its lines
// going up, a blinking cursor at its end) and a backspace; ?123 / ABC,
// space and done below. Shift stays on until tapped again; a swipe right or
// the back button cancels; backspace held repeats.
// Not widget.KEYBOARD (the keyboard here before): its font differs by watch
// (on the Cheetah 2 Ultra digits, punctuation, C and F only), it draws at
// most 32 keys and none added later, no images, 8-bit values (field-notes.md
// in ../_shared/zeppos-ai-doc). Here: TEXT widgets (the system font, every
// character), and over them all a clear rect taking the touches, the key
// found from where the finger is (a TEXT or IMG keeps the touches on it from
// a widget under it).
// It takes the page's onGesture / onKey while open and lets them go
// (offGesture / offKey) as it closes (page/run.js listens again); it locks
// the page's scrolling while open. Never logs the text, only its length.
import ui, { getTextLayout } from '@zos/ui'
import { px } from '@zos/utils'
import { getDeviceInfo, SCREEN_SHAPE_SQUARE } from '@zos/device'
import { setScrollLock } from '@zos/page'
import { onGesture, offGesture, onKey, offKey, GESTURE_RIGHT, KEY_BACK, KEY_EVENT_CLICK } from '@zos/interaction'
import { KB_TYPE_NUMERIC } from './constants.js'
import { devLog, logs } from './remote-log.js'

// As kb_*.png (white keys, the shift on in the system keyboard's blue, as
// the cursor)
const COLOR = { bg: 0x000000, text: 0xffffff, accent: 0x1e88e5, surface: 0x333333 }

// Design units (px() at drawing: design constants, dw 480 / 390). rows: the
// three rows' centres; bottom: the last row's centre and its three keys' x;
// back: the backspace's centre; text: the band above the keys, lastY its
// last line's centre (the lines before it go up, as the system's); topY: how
// high its first line comes, scrolled down by the finger
const GEO = {
  round: {
    keyW: 48, keyH: 80, rows: [192, 272, 352], letter: 40,
    text: { x: 92, w: 286, lastY: 128, size: 32, topY: 30 },
    back: [405, 128], bottom: { y: 430, x: [157, 240, 323] },
  },
  square: {
    keyW: 39, keyH: 80, rows: [160, 240, 320], letter: 36,
    text: { x: 12, w: 290, lastY: 70, size: 32, topY: 8 },
    back: [345, 70], bottom: { y: 405, x: [100, 195, 290] },
  },
}
// Each row's keys, and where the first one's centre is (in key widths)
const LETTERS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']
const NUMBERS = ['1234567890', '#/:;()&$@', '-.,?!\'"_']
const FIRST = [0.5, 1, 1.5]   // row 3 from the shift's place
const SWIPE = 40               // a press moved this far: a swipe, no key
// Backspace held: one more character off every REPEAT_MS after HOLD_MS
const HOLD_MS = 400
const REPEAT_MS = 120
// The cursor: on and off every BLINK_MS, on while typing
const BLINK_MS = 530

// The one open (closeAppKeyboard, from a page going)
let current = null

// keyboardType: a button's (KB_TYPE_NUMERIC opens on the numbers). y: where
// the screen the keyboard covers starts (the buttons page scrolls one page
// per screen height). onOpen / onClose run once, as it shows and as it goes
// (before onSubmit / onCancel). Send → onSubmit(text); a swipe right or
// back → onCancel(). Returns { close() } (closed without onSubmit /
// onCancel, onClose still run).
export function openAppKeyboard({ keyboardType, y = 0, onSubmit, onCancel, onOpen, onClose }) {
  closeAppKeyboard()
  const info = getDeviceInfo()
  const W = info.width, H = info.height
  const g = GEO[info.screenShape === SCREEN_SHAPE_SQUARE ? 'square' : 'round']
  const y0 = Math.round(y)
  const P = (v) => px(v)
  const keyW = P(g.keyW), keyH = P(g.keyH)
  const rowY = g.rows.map(P)
  const top = rowY[0] - keyH / 2
  const bottomTop = rowY[2] + keyH / 2
  const bx = g.bottom.x.map(P), by = P(g.bottom.y)
  let text = ''
  let numbers = keyboardType === KB_TYPE_NUMERIC
  let upper = false
  let done = false
  const made = []
  const add = (type, opts) => { const w = ui.createWidget(type, opts); made.push(w); return w }
  const lockScroll = (lock) => { try { setScrollLock({ lock }) } catch (e) { /* scrolls */ } }
  if (typeof onOpen === 'function') { try { onOpen() } catch (e) { /* the page's */ } }
  lockScroll(true)

  // Row r's characters on the page shown: row 3 of the letters starts after
  // the shift
  const rowChars = (r) => {
    const s = (numbers ? NUMBERS : LETTERS)[r]
    return r === 2 && !numbers ? [''].concat(s.split('')) : s.split('')
  }
  const keyX = (r, i) => (FIRST[r] + i) * keyW

  // Every widget is drawn y0 lower than the screen's coordinates below
  // (the buttons page's screen); the touches come in the screen's (field
  // notes), or the page's past the first screen: brought back to the screen's
  const local = (v) => (v >= H ? v - y0 : v)

  // The screen under it (the page's widgets out of sight)
  add(ui.widget.FILL_RECT, { x: 0, y: y0, w: W, h: H, color: COLOR.bg })
  // The text: its lines (wrapped here, measured, so the cursor knows where
  // the last one ends), the last beside the backspace, the others above it
  const textSize = P(g.text.size), textW = P(g.text.w), textCx = P(g.text.x) + textW / 2
  const lineH = Math.ceil(textSize * 1.35)
  const lastY = P(g.text.lastY)
  // The band's bottom: the text's box ends there, scrolled by `scroll` px
  // (0: its end shown); what goes lower hides under the cover
  const bandBottom = Math.round(lastY + lineH / 2)
  const textOpts = {
    x: P(g.text.x) - P(8), y: y0, w: textW + P(16), h: bandBottom, text: '',
    text_size: textSize, color: COLOR.text, align_h: ui.align.CENTER_H, align_v: ui.align.BOTTOM, text_style: ui.text_style.WRAP,
  }
  const line = add(ui.widget.TEXT, Object.assign({}, textOpts))
  const cursorH = Math.round(textSize * 1.1)
  const cursorOpts = { x: textCx, y: y0 + Math.round(lastY - cursorH / 2), w: P(3), h: cursorH, color: COLOR.accent }
  const cursor = add(ui.widget.FILL_RECT, Object.assign({}, cursorOpts))
  // The cover: the keys' part of the screen, over the text scrolled down
  add(ui.widget.FILL_RECT, { x: 0, y: y0 + bandBottom, w: W, h: H - bandBottom, color: COLOR.bg })
  // The key pressed: a lighter round rect under its letter
  const hiOpts = { x: -W, y: y0, w: keyW, h: keyH - P(16), radius: P(14), color: COLOR.surface }
  const hi = add(ui.widget.FILL_RECT, Object.assign({}, hiOpts))
  // The images keep their own size (not scaled)
  add(ui.widget.IMG, { x: P(g.back[0]) - 24, y: y0 + P(g.back[1]) - 20, w: 48, h: 40, src: 'kb_back.png' })
  // The keys' letters: row 3 has eight places (the shift's, on the numbers
  // page a character's)
  const cells = [10, 9, 8].map((n, r) => {
    const out = []
    for (let i = 0; i < n; i++) {
      out.push(add(ui.widget.TEXT, {
        x: Math.round(keyX(r, i) - keyW / 2), y: y0 + Math.round(rowY[r] - P(32)), w: keyW, h: P(64), text: '',
        text_size: P(g.letter), color: COLOR.text, align_h: ui.align.CENTER_H, align_v: ui.align.CENTER_V,
      }))
    }
    return out
  })
  const shift = add(ui.widget.IMG, { x: Math.round(keyX(2, 0) - 20), y: y0 + Math.round(rowY[2] - 20), w: 40, h: 40, src: 'kb_shift.png' })
  const mode = add(ui.widget.TEXT, {
    x: bx[0] - P(40), y: y0 + by - P(28), w: P(80), h: P(56), text: '',
    text_size: P(28), color: COLOR.text, align_h: ui.align.CENTER_H, align_v: ui.align.CENTER_V,
  })
  add(ui.widget.IMG, { x: bx[1] - 32, y: y0 + by - 12, w: 64, h: 24, src: 'kb_space.png' })
  add(ui.widget.IMG, { x: bx[2] - 24, y: y0 + by - 24, w: 48, h: 48, src: 'kb_ok.png' })
  // Over everything: the touches (the page's widgets and the keyboard's own
  // get none)
  const touch = add(ui.widget.FILL_RECT, { x: 0, y: y0, w: W, h: H, color: COLOR.bg, alpha: 0 })

  // A line's width (0 if it can't be measured)
  const width = (s) => { try { return getTextLayout(s, { text_size: textSize, text_width: 0, wrapped: 0 }).width || 0 } catch (e) { return 0 } }
  // With the spaces at its end (the measure leaves them out): measured with
  // a "|" after them, less the "|"
  const lineWidth = (s) => (/[  ]$/.test(s) ? Math.max(0, width(s + '|') - width('|')) : width(s))
  // The text in lines as wide as the band at most: broken after the last
  // space that fits, or (a word longer than a line) where it stops fitting.
  // From the last line of the time before when the text still begins with
  // the lines before it (typing, deleting on the last line): only that one
  // measured again
  let wrapped = { lines: [''] }
  const wrap = (s) => {
    const before = wrapped.lines.slice(0, -1)
    const head = before.join('')
    const lines = s.startsWith(head) ? before.slice() : []
    let cur = ''
    for (const ch of Array.from(s.slice(lines.length ? head.length : 0))) {
      const next = cur + ch
      if (cur && ch !== ' ' && width(next) > textW) {
        const sp = cur.lastIndexOf(' ')
        if (sp >= 0 && sp < cur.length - 1) { lines.push(cur.slice(0, sp + 1)); cur = cur.slice(sp + 1) + ch }
        else { lines.push(cur); cur = ch }
      } else cur = next
    }
    lines.push(cur)
    wrapped = { lines }
    return lines
  }
  // The cursor after the last line's end (the lines are centred); on now,
  // blinking from BLINK_MS after the last key
  let typedAt = 0
  let cursorOn = true
  // Scrolled down by the finger this far (px); at most so that the first
  // line comes to topY. Any edit shows the end again (scroll 0)
  let scroll = 0
  let scrollMax = 0
  const place = () => {
    textOpts.y = y0 + bandBottom - textOpts.h + scroll
    line.setProperty(ui.prop.MORE, Object.assign({}, textOpts))
    cursorOpts.y = y0 + Math.round(lastY - cursorH / 2 + scroll)
    cursor.setProperty(ui.prop.MORE, Object.assign({}, cursorOpts))
  }
  const scrollTo = (s) => {
    const v = Math.round(Math.max(0, Math.min(scrollMax, s)))
    if (v === scroll) return
    scroll = v
    place()
  }
  const showText = () => {
    // The last line's spaces at its end shown as no-break ones: centred and
    // measured with them, so the cursor goes past a space just typed
    const lines = wrap(text).slice()
    const last = lines[lines.length - 1].replace(/ +$/, (m) => m.replace(/ /g, ' '))
    lines[lines.length - 1] = last
    textOpts.text = lines.join('\n')
    // The box as high as the lines (measured; or lineH each), the band's at
    // least
    let h = 0
    try { h = getTextLayout(textOpts.text, { text_size: textSize, text_width: textOpts.w, wrapped: 1 }).height || 0 } catch (e) { h = 0 }
    textOpts.h = Math.max(bandBottom, Math.round(h || lines.length * lineH))
    scrollMax = Math.max(0, textOpts.h - (bandBottom - P(g.text.topY)))
    scroll = 0
    cursorOpts.x = Math.round(textCx + lineWidth(last) / 2 + P(2))
    place()
    if (!cursorOn) { cursorOn = true; cursor.setProperty(ui.prop.VISIBLE, true) }
    typedAt = Date.now()
  }
  const blink = setInterval(() => {
    if (done || Date.now() - typedAt < BLINK_MS) return
    cursorOn = !cursorOn
    try { cursor.setProperty(ui.prop.VISIBLE, cursorOn) } catch (e) { /* gone */ }
  }, BLINK_MS)
  // The page's characters on the keys (only those that change)
  const shownChars = [[], [], []]
  const showKeys = () => {
    cells.forEach((row, r) => {
      const chars = rowChars(r)
      row.forEach((cell, i) => {
        const c = chars[i] || ''
        const t = upper ? c.toUpperCase() : c
        if (shownChars[r][i] !== t) { cell.setProperty(ui.prop.TEXT, t); shownChars[r][i] = t }
      })
    })
    shift.setProperty(ui.prop.VISIBLE, !numbers)
    if (!numbers) shift.setProperty(ui.prop.SRC, upper ? 'kb_shift_on.png' : 'kb_shift.png')
    mode.setProperty(ui.prop.TEXT, numbers ? 'ABC' : '?123')
  }

  // What is at (x, y) (the screen's): { ch } a character, or { fn: 'shift' |
  // 'mode' | 'space' | 'back' | 'ok' }, with the centre and width of its
  // highlight
  const keyAt = (x, y) => {
    if (y < top) return x >= P(g.back[0]) - P(40) ? { fn: 'back', cx: P(g.back[0]), cy: P(g.back[1]), w: P(72) } : null
    if (y >= bottomTop) {
      const fn = x < (bx[0] + bx[1]) / 2 ? 'mode' : x < (bx[1] + bx[2]) / 2 ? 'space' : 'ok'
      const k = ['mode', 'space', 'ok'].indexOf(fn)
      return { fn, cx: bx[k], cy: by, w: P(fn === 'space' ? 96 : 72) }
    }
    const r = Math.max(0, Math.min(2, Math.floor((y - top) / keyH)))
    const chars = rowChars(r)
    const i = Math.max(0, Math.min(chars.length - 1, Math.round(x / keyW - FIRST[r])))
    const at = { cx: keyX(r, i), cy: rowY[r], w: keyW }
    if (r === 2 && !numbers && i === 0) return Object.assign(at, { fn: 'shift' })
    return Object.assign(at, { ch: upper ? chars[i].toUpperCase() : chars[i] })
  }
  // Lit: moved under the key; off: moved off the screen (one call each)
  const highlight = (k) => {
    if (k) Object.assign(hiOpts, { x: Math.round(k.cx - k.w / 2), y: y0 + Math.round(k.cy - hiOpts.h / 2), w: Math.round(k.w) })
    else hiOpts.x = -W
    hi.setProperty(ui.prop.MORE, Object.assign({}, hiOpts))
  }

  let repeat = null
  const stopRepeat = () => { if (repeat) { clearTimeout(repeat.t); clearInterval(repeat.i); repeat = null } }
  const close = () => {
    if (done) return false
    done = true
    if (current === handle) current = null
    stopRepeat()
    clearInterval(blink)
    lockScroll(false)
    try { offGesture() } catch (e) { /* none */ }
    try { offKey() } catch (e) { /* none */ }
    made.forEach((w) => { try { ui.deleteWidget(w) } catch (e) { /* gone */ } })
    made.length = 0
    if (typeof onClose === 'function') { try { onClose() } catch (e) { /* the page's */ } }
    return true
  }
  const cancel = () => {
    if (!close()) return
    if (logs('trace')) devLog('[kb] app keyboard: cancelled')
    if (typeof onCancel === 'function') onCancel()
  }
  const press = (k) => {
    if (!k) return
    if (k.ch != null) {
      text += k.ch
    } else if (k.fn === 'space') {
      text += ' '
    } else if (k.fn === 'back') {
      const c = Array.from(text); c.pop(); text = c.join('')
    } else if (k.fn === 'shift') { upper = !upper; showKeys(); return }
    else if (k.fn === 'mode') { numbers = !numbers; showKeys(); return }
    else if (k.fn === 'ok') {
      const t = text
      if (!close()) return
      if (logs('trace')) devLog(`[kb] app keyboard: ${Array.from(t).length} characters`)
      if (typeof onSubmit === 'function') onSubmit(t)
      return
    }
    showText()
  }

  // The touch: pressed, the key lit; moved, the one under the finger lit;
  // lifted, typed, unless the finger went far (a swipe). The backspace acts
  // as the finger lands, and again and again while held. On the text (above
  // the keys, not the backspace) the finger scrolls it
  let down = null
  let cur = null
  const pos = (e) => (e && typeof e.x === 'number' && typeof e.y === 'number' ? { x: e.x, y: local(e.y) } : null)
  touch.addEventListener(ui.event.CLICK_DOWN, (e) => {
    const p = pos(e)
    if (!p) return
    cur = keyAt(p.x, p.y)
    down = { x: p.x, y: p.y, back: !!(cur && cur.fn === 'back') }
    stopRepeat()
    if (!cur && p.y < top) down.scroll = scroll
    if (down.back) {
      press(cur)
      repeat = { t: setTimeout(() => { repeat.i = setInterval(() => { if (!text) { stopRepeat(); return } press({ fn: 'back' }) }, REPEAT_MS) }, HOLD_MS), i: null }
    }
    if (done) return
    highlight(cur)
  })
  touch.addEventListener(ui.event.MOVE, (e) => {
    const p = pos(e)
    if (!p || !down) return
    if (down.scroll != null) { scrollTo(down.scroll + p.y - down.y); return }
    const k = keyAt(p.x, p.y)
    if (!k || !cur || k.cx !== cur.cx || k.cy !== cur.cy) { cur = k; highlight(k) }
  })
  touch.addEventListener(ui.event.CLICK_UP, (e) => {
    if (done) return
    stopRepeat()
    highlight(null)
    const p = pos(e)
    const from = down
    down = null
    if (!from || from.scroll != null || from.back) return
    if (p && Math.max(Math.abs(p.x - from.x), Math.abs(p.y - from.y)) > P(SWIPE)) return
    press(p ? keyAt(p.x, p.y) : cur)
  })
  // Every swipe taken while open (the page under it stays as it is); a swipe
  // right cancels, as the back button
  onGesture({ callback: (ev) => { if (ev === GESTURE_RIGHT) cancel(); return true } })
  onKey({ callback: (key, ev) => { if (key === KEY_BACK && ev === KEY_EVENT_CLICK) { cancel(); return true } return false } })

  showKeys()
  showText()
  const handle = { close }
  current = handle
  return handle
}

// The open keyboard closed (a page going): no onSubmit / onCancel
export function closeAppKeyboard() {
  if (current) current.close()
}
