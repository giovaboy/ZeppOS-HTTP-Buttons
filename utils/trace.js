// The pages' part of the Logs box (zeppos-logs/watch-page): every page opened
// writes "> page <name> <what it shows>" at info, tells the app it changed
// page (a batch in flight then goes again: its answer is lost) and has the
// waiting lines sent a second after it opens. Imported by every page: each
// page bundle has its own copy of ZML's BasePage, the mixin is registered in
// each. Not by the card's modules (utils/remote-log.js says why).
import { pageLogs } from 'zeppos-logs/watch-page'
import { LOGS } from '../config.js'

const page = pageLogs(LOGS)
export const { trace, traceKey } = page

// The page's params, short: a button's run "p0r1b2" (as the [btn] lines tag
// it), the buttons page "refreshed=1"
function describe(params) {
  // No params arrive as the string "undefined"
  if (!params || params === 'undefined' || params === 'null') return ''
  let p = params
  try { p = typeof params === 'string' ? JSON.parse(params) : params } catch (e) { return String(params).slice(0, 30) }
  if (!p || typeof p !== 'object') return String(p).slice(0, 30)
  if ([p.p, p.r, p.b].every((n) => Number.isInteger(n))) return `p${p.p}r${p.r}b${p.b}${p.from ? ` from ${String(p.from).slice(0, 10)}` : ''}`
  return ''
}

page.register({ describe })
