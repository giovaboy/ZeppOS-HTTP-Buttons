// The size of an image file in the watch's own format (what the phone's
// convert sends, .pngz, and the package's images): read from its header.
// Used when the IMG widget gives no size: on the Balance (API 3.7)
// getProperty(prop.W / prop.H) gave nothing, and an image drawn to the whole
// screen sat at its top (landscape) or left (portrait) edge.
//
// Header (64 bytes, a TGA with a 46-byte id): width at byte 12 (padded to a
// multiple of 16), height at 14; the id starts "SOMH", then the real width
// at byte 22 (little-endian). Checked on Zeus's images: 124×124 → 128 / 124
// / 124, 70×26 → 80 / 26 / 70; the phone's files have the same 64 bytes
// before 2 bytes per pixel of the padded width (600×200 → 243264 B).
import { openSync, readSync, closeSync, O_RDONLY } from '@zos/fs'

const HEAD = 24
const MAX_SIDE = 4096

// { w, h } or null; `src` data://… or a path in the app's data folder
export function imageFileSize(src) {
  try {
    const s = String(src || '')
    const path = s.startsWith('data://') ? s.slice('data://'.length) : s.replace(/^\/?data\//, '')
    const fd = openSync({ path, flag: O_RDONLY })
    let b
    try {
      const buf = new ArrayBuffer(HEAD)
      const got = readSync({ fd, buffer: buf })
      if (!got || got < HEAD) return null
      b = new Uint8Array(buf)
    } finally {
      closeSync(fd)
    }
    const u16 = (i) => b[i] | (b[i + 1] << 8)
    const tagged = b[18] === 0x53 && b[19] === 0x4f && b[20] === 0x4d && b[21] === 0x48
    const padded = u16(12)
    const h = u16(14)
    // The real width, if the id has it and it fits the padded one
    const real = tagged ? u16(22) : 0
    const w = real > 0 && real <= padded ? real : padded
    if (w > 0 && h > 0 && w <= MAX_SIDE && h <= MAX_SIDE) return { w, h }
  } catch (e) { /* not readable: none */ }
  return null
}
