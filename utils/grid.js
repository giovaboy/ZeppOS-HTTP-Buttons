// The buttons page's grid, worked out in one place: the watch's layouts
// (page/index.[pf].layout.js) draw the buttons from it, the settings page its
// miniatures. A page: the title's strip (if it has a title) on top, then the
// rows sharing the height left by their h %, each row's buttons sharing the
// width by their w %; sums over 100 are split evenly. Each button keeps the
// page's padding on each side of its slot. Plain JS, no @zos imports: the
// settings page uses it too.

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

// Every slot of a page, spacers too, in the config's order:
// [{ r, b, button, x, y, w, h }], the button's rectangle (its padding left
// out) from the page's top left corner. width × height: the page's size;
// scale turns watch px (the padding, the title) into those units: 1 on the
// watch, the miniature's own on the phone.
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
    const h = space * heights[r] / 100
    let left = 0
    buttons.forEach((button, b) => {
      slots.push({
        r, b, button,
        x: width * left / 100 + padX,
        y: y + padY,
        w: width * widths[b] / 100 - padX * 2,
        h: h - padY * 2,
      })
      left += widths[b]
    })
    above += heights[r]
  })
  return slots
}
