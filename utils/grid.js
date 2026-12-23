// The buttons page's grid, worked out in one place: the watch's layouts
// (page/index.[pf].layout.js) draw the buttons from it, the settings page its
// miniatures. A page: the title's strip (if it has a title) on top, then the
// rows sharing the height left by their h %, each row's buttons sharing the
// width by their w %; sums over 100 are split evenly. A button can go down
// over the rows below its own (span). Each button keeps the page's padding on
// each side of its slot. Plain JS, no @zos imports: the settings page uses it
// too.

import { BTN_PADDING, ROW_PADDING } from './constants.js'

// Height of a page's title strip, in watch px
export const TITLE_H = 50

// Percentages as the grid uses them (rows' h, buttons' w): numbers (a missing
// or bad one is 0), all equal (two decimals) when they add up past 100
export function gridPercents(values) {
  const nums = values.map((v) => Number(v) || 0)
  if (nums.reduce((a, b) => a + b, 0) <= 100) return nums
  const even = Math.round(100 / nums.length * 100) / 100
  return nums.map(() => even)
}

// The space a page leaves on each side of a button, in watch px: x between
// the buttons of a row (button_padding), y between rows (row_padding)
export function gridPadding(page) {
  return {
    x: (page && Number(page.button_padding)) || BTN_PADDING,
    y: (page && Number(page.row_padding)) || ROW_PADDING,
  }
}

// How many rows a button takes, from its own (span, 1 by default) down: at
// most the rows left from row r, of rowCount; a spacer one (nothing to draw)
export function gridSpan(button, r, rowCount) {
  if (!button || button.spacer) return 1
  const n = Math.floor(Number(button.span)) || 1
  return Math.max(1, Math.min(n, rowCount - r))
}

// Every slot of a page, spacers too, in the config's order:
// [{ r, b, button, span, x, y, w, h }], the button's rectangle (its padding
// left out) from the page's top left corner. A button taking more rows
// (span) goes down over them: its height is theirs, the padding between them
// inside it; the rows below leave it room with a spacer (gridOverlaps finds
// the buttons in its way). width × height: the page's size; scale turns
// watch px (the padding, the title) into those units: 1 on the watch, the
// miniature's own on the phone.
export function pageGrid(page, width, height, scale = 1) {
  const rows = (page && page.rows) || []
  const pad = gridPadding(page)
  const padX = pad.x * scale, padY = pad.y * scale
  const top = page && page.title ? TITLE_H * scale : 0
  const space = height - top
  const heights = gridPercents(rows.map((row) => row && row.h))
  const slots = []
  let above = 0
  rows.forEach((row, r) => {
    const buttons = (row && row.buttons) || []
    const widths = gridPercents(buttons.map((button) => button && button.w))
    const y = top + space * above / 100
    let left = 0
    buttons.forEach((button, b) => {
      const span = gridSpan(button, r, rows.length)
      const tall = heights.slice(r, r + span).reduce((a, v) => a + v, 0)
      slots.push({
        r, b, button, span,
        x: width * left / 100 + padX,
        y: y + padY,
        w: width * widths[b] / 100 - padX * 2,
        h: space * tall / 100 - padY * 2,
      })
      left += widths[b]
    })
    above += heights[r]
  })
  return slots
}

// The buttons drawn over by a taller one (span): [{ r, b, under: [{ r, b }] }],
// one entry per taller button with a button (not a spacer) of a row it goes
// down over in its way, side by side by their slots (in % of the width, the
// padding left out; a hundredth of slack: 3 × 33.33 is 99.99)
export function gridOverlaps(page) {
  const slots = pageGrid(page, 100, 100, 0)
  const out = []
  for (const tall of slots) {
    if (tall.span < 2) continue
    const under = slots.filter((s) => s.r > tall.r && s.r < tall.r + tall.span && s.button && !s.button.spacer &&
      s.x < tall.x + tall.w - 0.01 && tall.x < s.x + s.w - 0.01)
    if (under.length) out.push({ r: tall.r, b: tall.b, under: under.map((s) => ({ r: s.r, b: s.b })) })
  }
  return out
}
