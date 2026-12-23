// Where the config's variables go: the watch puts each {name} into these
// fields of a button's requests (utils/button-request.js), the settings page
// marks the variables no button uses. Plain JS, no @zos imports: the settings
// page uses it too.

// The request fields a {name} (and {input}, {{token}}) is put into
export const DESCRIPTOR_FIELDS = ['url', 'method', 'headers', 'body', 'auth', 'user', 'pass', 'token']

// Every request a button can fire: its own, the session's login and logout,
// the polling one
function buttonRequests(button) {
  const request = button && button.request
  if (!request || typeof request !== 'object') return []
  const session = request.session || {}
  return [request, session.login, session.logout, request.poll].filter((r) => r && typeof r === 'object')
}

// The names among `variables` that no button's requests use (spacers fire
// nothing), as a Set
export function unusedVariables(config) {
  const names = Object.keys((config && config.variables) || {})
  const unused = new Set(names)
  if (!names.length) return unused
  for (const page of (config && config.pages) || []) {
    for (const row of (page && page.rows) || []) {
      for (const button of (row && row.buttons) || []) {
        if (!button || button.spacer) continue
        for (const r of buttonRequests(button)) {
          for (const f of DESCRIPTOR_FIELDS) {
            const v = r[f]
            if (typeof v !== 'string' || v.indexOf('{') === -1) continue
            for (const name of unused) if (v.indexOf('{' + name + '}') !== -1) unused.delete(name)
            if (!unused.size) return unused
          }
        }
      }
    }
  }
  return unused
}
