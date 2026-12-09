// Build switches for the whole app: watch, side service, settings page.
// Shared rule for every ZeppOS project: ../_shared/zeppos-ai-doc/logging.md
// The Logs box is the zeppos-logs package (github giovaboy/zeppos-logs,
// README there)
import { createLogConfig } from 'zeppos-logs/config'

// Developer build: the Logs box may show server addresses (whole URLs, query
// values and known secrets still scrubbed). Never in a build given to others
export const DEV = false

// How much goes to the phone's Logs box (settings page):
//   'trace' everything, the diagnostic lines too (devLog / vlog): test builds
//   'info'  the main events (a press and its outcome) and the problems: builds
//           given to someone helping with a problem
//   'warn'  only the problems
//   'off'   PUBLIC RELEASES: nothing is logged, no line goes to the phone, and
//           the settings page has no Logs box. A user with a problem reports
//           it; one willing to help gets a test build with the logs on
export const LOG_LEVEL = 'off'

// Memory test (done 2026-12-03, results in field-notes.md "Memory"): the
// whole of getPerformance('memory') (utils/memory.js memorySnapshot) at info, as each page's code loads, is
// built and closes, the card's build / onResume / onDestroy, each button's
// request sent and answered, a recording's start and end, a file transfer's
// start and end (utils/remote-log.js memTrace). The last lines also go to a
// file on the watch, said again at the next start (they outlive a crash; the
// card can't reach the phone: its lines wait in a file of their own). With
// it, add the app.json permission device:os.bg_service (getAllAppServices,
// else its part of the line says why it failed). Off outside a memory test
export const MEM_TRACE = false

// Lines to the PC: the settings page's Logs card takes the PC's address, and
// the phone sends every line of the Logs box there too (log-sink.py on the
// PC writes them to ../_shared/device-logs/http-buttons-<watch>.log); with
// it, Detailed logs (trace without a rebuild) and Mark. In every build with
// logs, never in a public release ('off')
export const LOG_TO_PC = LOG_LEVEL !== 'off'

// The log configuration, given to every part of zeppos-logs (config: LOGS):
// a setting made by a call here would be dropped from the bundles that use
// none of this module's exports (field-notes.md "Zeus build")
export const LOGS = createLogConfig({ level: LOG_LEVEL, dev: DEV, toPc: LOG_TO_PC })

// logs(level): lines of that level are logged now (Detailed logs included);
// buildLogs(level): by the build itself (buildLogs('warn') false: 'off', no
// Logs box, nothing sent); logsPrivate(): addresses in the Logs box,
// developer builds with trace only. Passwords, tokens, header secrets,
// variable values: never, in any build (app-side/log.js scrubLog)
export const { logs, buildLogs, logsPrivate } = LOGS
