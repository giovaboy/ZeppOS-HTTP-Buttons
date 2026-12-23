import { gettext } from 'i18n'
import { DEFAULT_BUTTON, DEFAULT_ROW, DEFAULT_DATA, DEFAULT_PAGE,
  BTN_RADIUS, COLOR_BLACK, COLOR_BLUE, COLOR_GRAY, COLOR_GREEN, COLOR_INDIGO, COLOR_ORANGE, COLOR_ORANGE2,
  COLOR_RED, COLOR_VIOLET, COLOR_WHITE, COLOR_YELLOW,
  COLOR_DARK_RED, COLOR_BRIGHT_RED, COLOR_CRIMSON, COLOR_PINK, COLOR_HOT_PINK,
  COLOR_DARK_ORANGE, COLOR_CORAL, COLOR_TOMATO,
  COLOR_GOLD, COLOR_KHAKI,
  COLOR_DARK_GREEN, COLOR_LIME, COLOR_OLIVE, COLOR_TEAL, COLOR_MINT,
  COLOR_NAVY, COLOR_SKY_BLUE, COLOR_CYAN, COLOR_TURQUOISE,
  COLOR_PURPLE, COLOR_MAGENTA, COLOR_LAVENDER,
  COLOR_BROWN, COLOR_TAN, COLOR_BEIGE,
  COLOR_LIGHT_GRAY, COLOR_DARK_GRAY, COLOR_SILVER,
  SYSTEM_TOAST, CUSTOM_TOAST, SYSTEM_MODAL, NO_NOTIFICATION, SHOW_IMAGE, PLAY_AUDIO,
  AUDIO_DEFAULT, AUDIO_SECONDS,
  KB_TYPE_CHAR, KB_TYPE_NUMERIC, DEFAULT_REQUEST_TIMEOUT_MS,
  LOADING_STYLE_BORDER, LOADING_STYLE_PULSE, LOADING_STYLE_CORNER } from '../utils/constants.js'
import { logsSection, readLogLines } from 'zeppos-logs/settings'
import { LOGS } from '../config.js'
import { CARD_MAX, cardAllowed, cardButtons } from '../utils/card.js'
import { pageGrid, gridPercents, gridPadding, gridSpan, gridOverlaps, TITLE_H } from '../utils/grid.js'
import { unusedVariables } from '../utils/variables.js'

// Shown in the footer link and next to the README links. Keep in sync with
// package.json / app.json when bumping the app version. Calendar versions
// (since 2026.11.0, after 1.6.0): YEAR.MONTH.N, N from 0 within the month;
// app.json version.code goes up by one at every release.
const APP_VERSION = '2026.12.1';
const GITHUB_URL = 'https://github.com/giovaboy/ZeppOS-HTTP-Buttons';
// The Logs card's texts (zeppos-logs TEXTS ids) → this page's .po ids
const LOG_TEXTS = {
  LOGS: 'logs_title',
  LOGS_DESCRIPTION: 'logs_hint',
  LOGS_EMPTY: 'logs_empty',
  LOGS_COPY: 'logs_copy',
  LOGS_CLEAR: 'logs_clear',
  LOGS_DETAILED: 'logs_detailed',
  LOGS_DETAILED_NOTE: 'logs_detailed_note',
  LOGS_MARK: 'logs_mark',
  LOGS_MARK_NOTE: 'logs_mark_note',
  LOGS_TO_PC: 'logs_pc',
  LOGS_TO_PC_NOTE: 'logs_pc_note',
};

// === UTILITY FUNCTIONS ===
// Deep-clones a default template. The DEFAULT_* objects in constants.js are
// shared singletons, so they must never be inserted into state by reference.
function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

function tryParseJSON(json) {
  try {
    let o = JSON.parse(json);
    if (o && typeof o === "object") {
      return o;
    }
  } catch (e) {
    return null;
  }
  return null;
}

// An empty field shows a marker as its value ("**USER**", "**NO TEXT**"…).
// Confirming the field unchanged handed the marker back to onChange, and it
// was saved as the real value (a user name "**USER**" sent to the server):
// a marker means empty. A config that already holds one shows the same marker,
// so the user sees an empty field and can fill it.
const unmark = (value, ...markers) => {
  const v = value == null ? '' : String(value);
  return markers.some((m) => v === m || v === gettext(m)) ? '' : v;
}

// Every opening of the settings starts folded: the first build of this page
// (the module is loaded anew each time the settings are opened) forgets what
// was open last time (pages, rows, buttons, variables, the JSON, a pick or a
// question left open). Each removal builds the page again: the flag is down
// before the first one, so those builds don't start over.
let firstBuild = true;
const UI_SINGLE_KEYS = ['ui_vars_open', 'ui_json_open', 'ui_color_open', 'ui_move_open', 'ui_pick_open', 'ui_confirm', 'ui_notice'];
function forgetOpenState(storage, pages) {
  const keys = [...UI_SINGLE_KEYS];
  (pages || []).forEach((page, p) => {
    keys.push('ui_page_' + p);
    ((page && page.rows) || []).forEach((row, r) => {
      keys.push('ui_row_' + p + '_' + r);
      ((row && row.buttons) || []).forEach((b, i) => keys.push('ui_btn_' + p + '_' + r + '_' + i));
    });
  });
  keys.forEach((k) => { if (storage.getItem(k) != null) storage.removeItem(k); });
}

// The open pages, rows and buttons (keys ui_page_<p> / ui_row_<p>_<r> /
// ui_btn_<p>_<r>_<b> = 'true', by position). When pages or rows are deleted or moved, their state moves with
// them: by position alone the next page inherited a deleted page's state, and
// keys of deleted pages lingered.
// Closing a page closes its rows and their buttons, closing a row its
// buttons: opened again, they start folded. The inner ones first, the page or
// row itself last (each change builds the page again).
function collapseOpen(context, key, pindex, rindex) {
  const st = context.state.props.settingsStorage;
  const page = ((context.state.data && context.state.data.pages) || [])[pindex] || {};
  (page.rows || []).forEach((row, r) => {
    if (rindex !== undefined && r !== rindex) return;
    (row.buttons || []).forEach((b, i) => {
      const k = 'ui_btn_' + pindex + '_' + r + '_' + i;
      if (st.getItem(k) === 'true') st.removeItem(k);
    });
    const rk = 'ui_row_' + pindex + '_' + r;
    if (rindex === undefined && st.getItem(rk) === 'true') st.removeItem(rk);
  });
  st.setItem(key, 'false');
}

function openUiKeys(storage, pages) {
  const open = new Set();
  (pages || []).forEach((pg, p) => {
    if (storage.getItem('ui_page_' + p) === 'true') open.add('ui_page_' + p);
    ((pg && pg.rows) || []).forEach((row, r) => {
      if (storage.getItem('ui_row_' + p + '_' + r) === 'true') open.add('ui_row_' + p + '_' + r);
      ((row && row.buttons) || []).forEach((_, b) => {
        if (storage.getItem('ui_btn_' + p + '_' + r + '_' + b) === 'true') open.add('ui_btn_' + p + '_' + r + '_' + b);
      });
    });
  });
  return open;
}
// The open buttons of a row, moved from row (p, r) to row (np, nr)
function moveRowButtons(before, after, pages, p, r, np, nr) {
  const row = pages[p] && pages[p].rows && pages[p].rows[r];
  ((row && row.buttons) || []).forEach((_, b) => {
    if (before.has('ui_btn_' + p + '_' + r + '_' + b)) after.add('ui_btn_' + np + '_' + nr + '_' + b);
  });
}
// Write only what changes (each write rebuilds the page)
function applyUiKeys(storage, before, after) {
  before.forEach((k) => { if (!after.has(k)) storage.removeItem(k); });
  after.forEach((k) => { if (!before.has(k)) storage.setItem(k, 'true'); });
}
// order: for each new position, the old index that goes there
function pagesUiAfter(before, pages, order) {
  const after = new Set();
  order.forEach((oldP, newP) => {
    if (before.has('ui_page_' + oldP)) after.add('ui_page_' + newP);
    ((pages[oldP] && pages[oldP].rows) || []).forEach((_, r) => {
      if (before.has('ui_row_' + oldP + '_' + r)) after.add('ui_row_' + newP + '_' + r);
      moveRowButtons(before, after, pages, oldP, r, newP, r);
    });
  });
  return after;
}
function rowsUiAfter(before, pages, pindex, order) {
  const rowPrefix = 'ui_row_' + pindex + '_', btnPrefix = 'ui_btn_' + pindex + '_';
  const after = new Set([...before].filter((k) => !k.startsWith(rowPrefix) && !k.startsWith(btnPrefix)));
  order.forEach((oldR, newR) => {
    if (before.has(rowPrefix + oldR)) after.add(rowPrefix + newR);
    moveRowButtons(before, after, pages, pindex, oldR, pindex, newR);
  });
  return after;
}
function buttonsUiAfter(before, pindex, rindex, order) {
  const prefix = 'ui_btn_' + pindex + '_' + rindex + '_';
  const after = new Set([...before].filter((k) => !k.startsWith(prefix)));
  order.forEach((oldB, newB) => { if (before.has(prefix + oldB)) after.add(prefix + newB); });
  return after;
}
// [0..n-1] without one index, or with one index moved to another
const withoutIndex = (n, index) => [...Array(n).keys()].filter((i) => i !== index);
const movedIndex = (n, from, to) => {
  const order = [...Array(n).keys()];
  order.splice(to, 0, order.splice(from, 1)[0]);
  return order;
};

function toColor(num) {
  let colorString = undefined;
  if (num != null) {
    colorString = "#" + num.toString(16).padStart(6, '0');
  }
  return colorString;
}

// Request-timeout choices, stored in ms (what the fetch expects) but shown in
// seconds. The "default" entry (undefined) makes a button fall back to the
// global value — and the global select fall back to the app default (10 s).
// 60 s is the ceiling: beyond it the zml messaging window would fire first.
const timeoutLabel = (ms) => (ms / 1000) + ' s';
const timeoutRange = () => {
  return [
    { name: gettext('timeout_default'), value: undefined },
    ...[5, 10, 15, 20, 30, 45, 60].map((s) => ({ name: timeoutLabel(s * 1000), value: s * 1000 }))
  ];
}

// The names shown (translated: color_<name>, blanks as _)
const colors = () => {
  return COLOR_LIST.map((c) => ({ name: gettext('color_' + c.name.replace(/ /g, '_')), value: c.value }));
};
const COLOR_LIST = [
    { name: 'black', value: COLOR_BLACK },
    { name: 'white', value: COLOR_WHITE },
    { name: 'gray', value: COLOR_GRAY },

    { name: 'red', value: COLOR_BRIGHT_RED },
    { name: 'dark red', value: COLOR_DARK_RED },
    { name: 'crimson', value: COLOR_CRIMSON },
    { name: 'pink', value: COLOR_PINK },
    { name: 'hot pink', value: COLOR_HOT_PINK },

    { name: 'orange', value: COLOR_ORANGE },
    { name: 'orange2', value: COLOR_ORANGE2 },
    { name: 'dark orange', value: COLOR_DARK_ORANGE },
    { name: 'coral', value: COLOR_CORAL },
    { name: 'tomato', value: COLOR_TOMATO },

    { name: 'yellow', value: COLOR_YELLOW },
    { name: 'gold', value: COLOR_GOLD },
    { name: 'khaki', value: COLOR_KHAKI },

    { name: 'green', value: COLOR_GREEN },
    { name: 'dark green', value: COLOR_DARK_GREEN },
    { name: 'lime', value: COLOR_LIME },
    { name: 'olive', value: COLOR_OLIVE },
    { name: 'teal', value: COLOR_TEAL },
    { name: 'mint', value: COLOR_MINT },

    { name: 'blue', value: COLOR_BLUE },
    { name: 'navy', value: COLOR_NAVY },
    { name: 'sky blue', value: COLOR_SKY_BLUE },
    { name: 'cyan', value: COLOR_CYAN },
    { name: 'turquoise', value: COLOR_TURQUOISE },

    { name: 'indigo', value: COLOR_INDIGO },
    { name: 'violet', value: COLOR_VIOLET },
    { name: 'purple', value: COLOR_PURPLE },
    { name: 'magenta', value: COLOR_MAGENTA },
    { name: 'lavender', value: COLOR_LAVENDER },

    { name: 'brown', value: COLOR_BROWN },
    { name: 'tan', value: COLOR_TAN },
    { name: 'beige', value: COLOR_BEIGE },

    { name: 'light gray', value: COLOR_LIGHT_GRAY },
    { name: 'dark gray', value: COLOR_DARK_GRAY },
    { name: 'silver', value: COLOR_SILVER }
];

const responseStyles = () => [
  { name: gettext('system_toast'), value: SYSTEM_TOAST },
  { name: gettext('custom_toast'), value: CUSTOM_TOAST },
  { name: gettext('no_notification'), value: NO_NOTIFICATION },
  { name: gettext('system_modal'), value: SYSTEM_MODAL },
  { name: gettext('show_image'), value: SHOW_IMAGE },
  { name: gettext('play_audio'), value: PLAY_AUDIO }
];
// The stored style as a number, for the choice; unset is what the watch then
// shows, a system toast
const responseStyleValue = (style) =>
  (style === undefined || style === null || style === '') ? SYSTEM_TOAST : Number(style);
const keyboardTypes = () => {
  return [
    { name: gettext('kb_char'), value: KB_TYPE_CHAR },
    { name: gettext('kb_numeric'), value: KB_TYPE_NUMERIC }
  ];
}

// A color picker: collapsed, one line (a swatch of the current color, its
// name, a chevron); open, a grid of swatches, 8 per line, the current one with
// a blue border and a check. Picking closes it. One picker open at a time in
// the whole page (ui_color_open holds its id), so the page doesn't grow.
// Colors are stored as numbers, as before; one off the palette (set in the
// JSON) shows its own swatch and its hex code.
const COLOR_OPEN_KEY = 'ui_color_open';
const COLORS_PER_LINE = 8;
const isLight = (c) => {
  const n = Number(c) || 0;
  return (0.299 * ((n >> 16) & 0xff) + 0.587 * ((n >> 8) & 0xff) + 0.114 * (n & 0xff)) > 160;
};
const colorPicker = (context, id, title, current, onColor) => {
  const storage = context.state.props.settingsStorage;
  const open = storage.getItem(COLOR_OPEN_KEY) === id;
  const palette = colors();
  const has = current !== undefined && current !== null && current !== '';
  const value = has ? Number(current) : undefined;
  const match = palette.find((c) => c.value === value);
  const name = match ? match.name : (has ? toColor(value) : '—');
  const header = View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center', marginTop: '8px' } }, [
    View({ style: { width: '26px', minWidth: '26px', height: '26px', borderRadius: '6px', border: '1px solid #999', background: has ? toColor(value) : 'transparent', marginRight: '8px' } }, []),
    Text({ style: { flex: 1, fontSize: '15px' } }, [title + ': ' + name]),
    Button({
      label: open ? '▾' : '◂',
      style: { fontSize: '16px', fontWeight: '700', minWidth: '30px', width: '30px', height: '30px', borderRadius: '8px', background: '#e0e0e0', color: '#333', padding: '0', marginLeft: '4px' },
      onClick: () => open ? storage.removeItem(COLOR_OPEN_KEY) : storage.setItem(COLOR_OPEN_KEY, id)
    })
  ]);
  if (!open) return header;
  const lines = [];
  for (let i = 0; i < palette.length; i += COLORS_PER_LINE) lines.push(palette.slice(i, i + COLORS_PER_LINE));
  const grid = View({ style: { display: 'flex', flexDirection: 'column', marginTop: '4px' } }, lines.map((line) =>
    View({ style: { display: 'flex', flexDirection: 'row', marginTop: '4px' } }, [
      ...line.map((c, i) => View({ style: { flex: 1, marginLeft: i ? '4px' : '0' } }, [
        Button({
          label: c.value === value ? '✓' : '',
          onClick: () => {
            storage.removeItem(COLOR_OPEN_KEY);
            if (c.value !== value) onColor(c.value);
          },
          style: {
            width: '100%', minWidth: '0', height: '30px', padding: '0', borderRadius: '6px',
            background: toColor(c.value), color: isLight(c.value) ? '#000' : '#fff',
            border: c.value === value ? '3px solid ' + CHOICE_ACCENT : '1px solid #bbb',
            fontSize: '14px', fontWeight: '700'
          }
        })
      ])),
      // The last line keeps the swatches' width
      ...Array.from({ length: COLORS_PER_LINE - line.length }, () => View({ style: { flex: 1, marginLeft: '4px' } }, []))
    ])
  ));
  return View({}, [header, grid]);
}

// A choice among a few options, as in zeppamp's and zhue's settings pages: one
// button per option, the chosen one in the accent. A Select doesn't show its
// value in its closed state (the title had to carry it) and takes two lines.
// perRow buttons per line, sharing the width.
const CHOICE_ACCENT = '#409EFF';  // the page's blue (Add Page, links)
const choice = (options, chosen, onPick, perRow = options.length) => {
  const lines = [];
  for (let i = 0; i < options.length; i += perRow) lines.push(options.slice(i, i + perRow));
  return View({ style: { display: 'flex', flexDirection: 'column', marginTop: '4px' } }, lines.map((line) =>
    View({ style: { display: 'flex', flexDirection: 'row', marginTop: '6px' } }, line.map((o, i) =>
      View({ style: { flex: 1, marginLeft: i ? '6px' : '0' } }, [
        Button({
          label: o.name,
          onClick: () => { if (o.value !== chosen) onPick(o.value) },
          style: {
            width: '100%', fontSize: '13px', fontWeight: '500', borderRadius: '24px', padding: '6px 4px',
            background: o.value === chosen ? CHOICE_ACCENT : '#e0e0e0',
            color: o.value === chosen ? 'white' : '#333'
          }
        })
      ])
    ))
  ));
}

// A small grey label above a field or a choice
const fieldLabel = (text) => Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#666', padding: '8px 2px 0' } }, [text]);

// A text field under its label. Empty, its value is empty (the dialog opens
// with the hint, not with something to delete first: a dash as the value
// stayed in the dialog, seen on the phone) and it is drawn as a sunken white
// box of one line, as the quick picks' field, so it still shows and takes a
// tap. A dash or an old marker ("**USER**") a config may hold gives an empty
// value. onValue gets the cleaned text.
// secret (password, token): shown as dots, so it doesn't show on screen or in
// a screenshot; confirming the dots unchanged keeps the value, typing replaces
// it. A variable reference ("{ring_token}") isn't a secret and shows as is.
const EMPTY_FIELD = '—';
const EMPTY_FIELD_STYLE = { display: 'block', minHeight: '22px', boxSizing: 'border-box', color: COLOR_BLACK, fontSize: '14px',
  background: '#ffffff', border: '1px solid #b0b0b0', borderRadius: '8px', padding: '2px 6px', margin: '2px 0', boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.25)' };
// A URL one query parameter a line, for reading: the address, then "?a=1",
// "&b=2"… joinUrlLines puts it back together (a URL has no line breaks of its
// own, so every break, and the blanks around it, goes).
const urlLines = (url) => {
  const s = String(url || '');
  const q = s.indexOf('?');
  if (q < 0) return s;
  return s.slice(0, q) + '\n?' + s.slice(q + 1).split('&').join('\n&');
};
const joinUrlLines = (v) => String(v == null ? '' : v).replace(/[ \t]*\r?\n[ \t]*/g, '');
// `url`: shown one line per query parameter (urlLines), a line too long cut
// by the field's own ellipsis rather than wrapped; the breaks go on save
const textField = (label, value, placeholderKey, max, oldMarker, onValue, { secret = false, url = false } = {}) => {
  const current = unmark(value, EMPTY_FIELD, oldMarker);
  const masked = secret && current && current.indexOf('{') === -1 ? '•'.repeat(Math.min(current.length, 10)) : null;
  const shown = url && current ? urlLines(current) : current;
  return View({ style: { marginTop: '2px', marginBottom: '6px' } }, [
    fieldLabel(label),
    TextInput({
      bold: false,
      value: masked || shown || '',
      placeholder: gettext(placeholderKey),
      subStyle: !current ? EMPTY_FIELD_STYLE
        : url ? { color: COLOR_BLACK, fontSize: '14px', display: 'block', whiteSpace: 'pre', overflow: 'hidden', textOverflow: 'ellipsis' }
        : { color: COLOR_BLACK, fontSize: '14px', wordBreak: 'break-all' },
      ...(url ? { multiline: true, rows: 4 } : {}),
      // The line breaks count in the dialog, not in what is saved
      maxLength: url ? max + 40 : max,
      onChange: (v) => {
        if (masked && v === masked) return;
        const clean = unmark(url ? joinUrlLines(v) : v, EMPTY_FIELD, oldMarker);
        if (clean.length <= max) onValue(clean);
      }
    })
  ]);
};

// === LAYOUT BUILDER FUNCTIONS ===

// Destructive actions take two taps, as in zeppamp's and zhue's settings pages:
// the first stores what is asked (ui_confirm = an id), the page is built again
// with the question in red and the action + Cancel side by side, the second
// runs it. One question at a time; tapping the × again, Cancel, or any save
// (setItem) clears it. Replaces the disabled TextInput that opened the system's
// text-input dialog to ask, with OK on a field nobody types in.
const CONFIRM_KEY = 'ui_confirm';
const askingFor = (context, id) => context.state.props.settingsStorage.getItem(CONFIRM_KEY) === id;
// The round red ×: asks (or, asked already, takes the question back)
const deleteX = (context, id, style = {}) => Button({
  label: '×',
  style: { fontSize: '20px', fontWeight: '700', minWidth: '32px', width: '32px', height: '32px', borderRadius: '50%', background: '#db2c2c', color: 'white', padding: '0', flexShrink: 0, ...style },
  onClick: () => {
    const st = context.state.props.settingsStorage;
    if (askingFor(context, id)) st.removeItem(CONFIRM_KEY); else st.setItem(CONFIRM_KEY, id);
  }
});
// The question, shown under what it is about while it is asked
const confirmBar = (context, id, question, actionLabel, run) => !askingFor(context, id) ? [] : [
  View({ style: { display: 'flex', flexDirection: 'column', margin: '6px 0', padding: '8px', background: '#fdecea', border: '1px solid #f5c2c0', borderRadius: '8px' } }, [
    Text({ paragraph: true, style: { fontSize: '14px', color: '#b3261e', fontWeight: '600' } }, [question]),
    View({ style: { display: 'flex', flexDirection: 'row', marginTop: '8px' } }, [
      View({ style: { flex: 1 } }, [
        Button({
          label: actionLabel,
          style: { width: '100%', fontSize: '14px', fontWeight: '600', borderRadius: '24px', background: '#db2c2c', color: 'white' },
          onClick: () => { context.state.props.settingsStorage.removeItem(CONFIRM_KEY); run(); }
        })
      ]),
      View({ style: { flex: 1, marginLeft: '8px' } }, [
        Button({
          label: gettext('cancel'),
          style: { width: '100%', fontSize: '14px', fontWeight: '600', borderRadius: '24px', background: '#e0e0e0', color: '#333' },
          onClick: () => context.state.props.settingsStorage.removeItem(CONFIRM_KEY)
        })
      ])
    ])
  ])
];
const quoted = (name) => name ? ' "' + name + '"' : '';

// The three "Add" buttons, one colour each, so they are told apart at a glance
// (page, row, button nest in that order)
const ADD_PAGE_COLOR = '#409EFF';
const ADD_ROW_COLOR = '#2e8b57';
const ADD_BUTTON_COLOR = '#d97706';

// What a collapsed button card shows under its preview: what it does
// The request blocks the settings page can't edit (session login/logout, poll),
// so a button that has them doesn't look like a plain one
const jsonOnlyBlocks = (button) => {
  const r = (button && button.request) || {};
  return [r.session ? 'session' : null, r.poll ? 'poll' : null].filter(Boolean);
};
const jsonOnlyNote = (button) => {
  const blocks = jsonOnlyBlocks(button);
  return blocks.length ? [
    Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#8a6d3b', background: '#fff3cd', borderRadius: '6px', padding: '3px 6px', margin: '4px 0 0' } },
      [blocks.join(' · ') + ' — ' + gettext('json_only')])
  ] : [];
};

// A button going down over the rows below it (span) draws over the buttons
// of those rows in its way (the watch draws the later ones on top): a note on
// it, naming them, and on each of them, naming it. Both closed and open, as
// the JSON-only note
const slotName = (page, r, b) => {
  const button = page.rows[r].buttons[b] || {};
  return gettext('span_slot').replace('{r}', String(r + 1)).replace('{b}', String(b + 1)) + quoted(button.text);
};
const spanNote = (page, rindex, bindex) => {
  const notes = [];
  for (const o of gridOverlaps(page)) {
    if (o.r === rindex && o.b === bindex) {
      notes.push(gettext('span_over').replace('{list}', o.under.map((u) => slotName(page, u.r, u.b)).join(', ')));
    } else if (o.under.some((u) => u.r === rindex && u.b === bindex)) {
      notes.push(gettext('span_under').replace('{name}', slotName(page, o.r, o.b)));
    }
  }
  return notes.map((text) => Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#8a6d3b', background: '#fff3cd', borderRadius: '6px', padding: '3px 6px', margin: '4px 0 0' } }, [text]));
};
// A row with a taller button in its way, or one of whose buttons goes down
// over a button: a ⚠ beside delete, as a row over 100%
const rowInOverlap = (page, r) => gridOverlaps(page).some((o) => o.r === r || o.under.some((u) => u.r === r));

const buttonSummary = (button, span = 1) => {
  if (button.spacer) return gettext('is_spacer') + ' · ' + gettext('w') + button.w;
  const r = button.request || {};
  // A long URL (a whole paragraph in a query) filled the card: cut
  const url = r.url || '—';
  // A recording button, or one that plays its answer, says so first
  const audio = r.audio ? '🎤 ' : Number(r.response_style) === PLAY_AUDIO ? '🔊 ' : '';
  return audio + (r.method || 'GET') + ' ' + (url.length > 70 ? url.slice(0, 67) + '…' : url) +
    (span > 1 ? '  ·  ' + gettext('span_rows').replace('{n}', String(span)) : '') +
    (button.card && cardAllowed(button) ? '  ·  ' + gettext('on_card') : '');
};

// A button's card. Collapsed by default (ui_btn_<p>_<r>_<b>): the preview, what
// the button does, delete and the chevron; open: every field. With every field
// always shown, two buttons already made the page very long (seen on the phone).
const buildButtonView = (button, pindex, rindex, bindex, context) => {
  const page = context.state.data.pages[pindex];
  const buttonsInRow = page.rows[rindex].buttons.length;
  // The rows it can take: its own and the ones below it
  const rowsLeft = page.rows.length - rindex;
  const span = gridSpan(button, rindex, page.rows.length);
  const openKey = 'ui_btn_' + pindex + '_' + rindex + '_' + bindex;
  const open = context.state.props.settingsStorage.getItem(openKey) === 'true';
  return View(
    {
      style: {
        border: '1px solid #d5d5d5',
        borderRadius: '8px',
        padding: '6px',
        marginBottom: '6px',
        display: 'flex',
        flexDirection: 'column',
        // White: the row's content, against the row's grey
        background: '#ffffff'
      }
    },
    [
      // Top row: preview · reorder · delete.
      View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center' } }, [
        View({ style: { flex: 1 } }, [
          TextInput({
            placeholder: gettext('button_text'),
            bold: false,
            value: button.spacer ? gettext('**SPACER**') : button.text || gettext('**NO TEXT**'),
            labelStyle: { fontSize: '12px', display: 'none' },
            subStyle: {
              textAlign: 'center',
              fontSize: '16px',
              lineHeight: '32px',
              // != null / direct toColor, NOT ||: black is 0 (falsy).
              color: button.spacer ? toColor(COLOR_BLACK) : toColor(button.text_color != null ? button.text_color : COLOR_BLACK),
              background: button.spacer ? toColor(null) : toColor(button.back_color),
              borderRadius: button.radius ? (button.radius + 'px') : '0px'
            },
            maxLength: 200,
            onChange: (text) => {
              const t = unmark(text, '**NO TEXT**', '**SPACER**');
              if (t.length <= 200) context.editButton('text', t, pindex, rindex, bindex);
            }
          })
        ]),
        deleteX(context, 'btn:' + pindex + ':' + rindex + ':' + bindex, { marginLeft: '4px' }),
        Button({
          label: open ? '▾' : '◂',
          style: { fontSize: '18px', fontWeight: '700', minWidth: '32px', width: '32px', height: '32px', borderRadius: '8px', background: '#e0e0e0', color: '#333', padding: '0', marginLeft: '4px', flexShrink: 0 },
          onClick: () => context.state.props.settingsStorage.setItem(openKey, open ? 'false' : 'true')
        })
      ]),
      ...confirmBar(context, 'btn:' + pindex + ':' + rindex + ':' + bindex,
        gettext('delete_button') + quoted(button.spacer ? gettext('is_spacer') : button.text) + '?', gettext('delete_action'),
        () => context.deleteButton(pindex, rindex, bindex)),
      // Collapsed: one line saying what the button does, and nothing else
      ...(!open ? [
        Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#555', padding: '4px 4px 0', wordBreak: 'break-all' } }, [buttonSummary(button, span)]),
        ...jsonOnlyNote(button),
        ...spanNote(page, rindex, bindex)
      ] : [
      ...jsonOnlyNote(button),
      ...spanNote(page, rindex, bindex),
      // ---- open: every field ----
      // Position in the row, on its own line, as buttons folded like the
      // colours (as rows and pages): "Button position: 2 / 3"
      ...(buttonsInRow > 1 ? [
        movePicker(context, 'btn:' + pindex + ':' + rindex + ':' + bindex, gettext('button_position'), bindex, buttonsInRow,
          (to) => context.moveButton(pindex, rindex, bindex, to))
      ] : []),
      // Spacer, then the width (a spacer has one too); the radius and the text
      // size for a visible button. Each as its usual values plus a field
      Toggle({
        label: gettext('is_spacer'),
        value: button.spacer,
        subStyle: { color: '#333', fontSize: '10px' },
        onChange: (value) => context.editButton('spacer', value, pindex, rindex, bindex)
      }),
      quickPick({ label: gettext('button_width'), options: BUTTON_WIDTHS, value: Number(button.w), min: 1, max: 100,
        onValue: (value) => context.editButton('w', value, pindex, rindex, bindex) }),
      // How many rows it takes, down from its own (span): with rows below it,
      // for a visible button. The rows below leave it room with a spacer
      ...(!button.spacer && rowsLeft > 1 ? [
        View({ style: { marginTop: '14px' } }, [
          fieldLabel(gettext('button_span')),
          choice(Array.from({ length: rowsLeft }, (_, i) => ({ name: String(i + 1), value: i + 1 })), span,
            (n) => context.editButton('span', n, pindex, rindex, bindex), Math.min(rowsLeft, 5))
        ])
      ] : []),
      ...(button.spacer ? [] : [
        quickPick({ label: gettext('button_radius'), options: BUTTON_RADII, value: button.radius != null ? Number(button.radius) : undefined, min: 0, max: 100,
          onValue: (value) => context.editButton('radius', value, pindex, rindex, bindex) }),
        quickPick({ label: gettext('button_text_size'), options: textSizes(), value: button.text_size != null ? Number(button.text_size) : undefined, min: 10, max: 80, emptyIs: null,
          onValue: (value) => context.editButton('text_size', value, pindex, rindex, bindex) }),
        // The colors full width: open, their grid needs it
        colorPicker(context, 'btn:' + pindex + ':' + rindex + ':' + bindex + ':back', gettext('back_color'), button.back_color,
          (c) => context.editButton('back_color', c, pindex, rindex, bindex)),
        colorPicker(context, 'btn:' + pindex + ':' + rindex + ':' + bindex + ':text', gettext('text_color'), button.text_color,
          (c) => context.editButton('text_color', c, pindex, rindex, bindex))
      ]),
      // FUNCTIONS (hidden for spacers), below a divider. The URL first, full
      // width; method and timeout side by side; the choices as buttons (auth,
      // response, keyboard: a Select shows nothing closed and takes two lines);
      // every text field with its label (a value alone, e.g. "url", didn't say
      // which field it was).
      ...(button.spacer ? [] : [
        View({ style: { display: 'flex', flexDirection: 'column', borderTop: '1px solid #d5d5d5', marginTop: '8px', paddingTop: '2px' } }, [
          textField(gettext('field_url'), button.request.url, 'insert_url', 200, '**URL**',
            (v) => context.editButton('url', v.trim() || null, pindex, rindex, bindex), { url: true }),
          // Method and timeout as buttons, folded like the colours (one line
          // each, closed): the method rarely changes, the timeout is for few
          foldedChoice(context, 'btn:' + pindex + ':' + rindex + ':' + bindex + ':method', gettext('method_title'), HTTP_METHODS,
            String(button.request.method || 'GET').trim().toUpperCase(),
            (value) => context.editButton('method', value, pindex, rindex, bindex), 4),
          foldedChoice(context, 'btn:' + pindex + ':' + rindex + ':' + bindex + ':timeout', gettext('timeout'), timeoutRange(), button.request.timeout || undefined,
            (value) => context.editButton('timeout', value, pindex, rindex, bindex), 4,
            { other: button.request.timeout ? timeoutLabel(button.request.timeout) : '', note: gettext('timeout_button_hint') }),
          ...buildAuthFields(button, pindex, rindex, bindex, context),
          textField(gettext('field_headers'), button.request.headers, 'insert_headers', 200, '**HEADERS**',
            (v) => context.editButton('headers', v, pindex, rindex, bindex)),
          textField(gettext('field_body'), button.request.body, 'insert_body', 200, '**BODY**',
            (v) => context.editButton('body', v, pindex, rindex, bindex)),
          // What the press asks first: a text (Input, with its keyboard), a
          // recording; then how the answer shows, and what part of it
          View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center', marginTop: '6px' } }, [
            View({ style: { flex: 1 } }, [
              Toggle({
                label: gettext('is_input'),
                value: button.input,
                subStyle: { color: '#333', fontSize: '10px' },
                onChange: (value) => context.editButton('input', value, pindex, rindex, bindex)
              })
            ]),
            View({ style: { flex: 1, marginLeft: '8px' } }, button.input ? [
              choice([{ name: 'abc', value: KB_TYPE_CHAR }, { name: '123', value: KB_TYPE_NUMERIC }],
                Number(button.keyboard_type || KB_TYPE_CHAR),
                (value) => context.editButton('keyboard_type', value, pindex, rindex, bindex))
            ] : [])
          ]),
          ...buildAudioFields(button, pindex, rindex, bindex, context),
          // No style set: the watch shows a system toast
          fieldLabel(gettext('response_style')),
          choice(responseStyles(), responseStyleValue(button.request.response_style),
            (value) => context.editButton('response_style', value, pindex, rindex, bindex), 3),
          textField(gettext('field_parse_result'), button.request.parse_result, 'insert_parse_result', 200, '**parse_result**',
            (v) => context.editButton('parse_result', v, pindex, rindex, bindex)),
          Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#555', background: '#eef4fb', borderRadius: '6px', padding: '4px 6px', margin: '0 0 4px' } }, [gettext('parse_result_hint')]),
          // On the watch's shortcut card (app-widget/index.js), up to CARD_MAX
          ...(cardAllowed(button) ? [
            View({ style: { marginTop: '6px' } }, [
              Toggle({
                label: gettext('show_on_card'),
                value: !!button.card,
                subStyle: { color: '#333', fontSize: '10px' },
                onChange: (value) => context.setOnCard(pindex, rindex, bindex, value)
              })
            ])
          ] : [])
        ])
      ])
      ]) // ---- end of the open card ----
    ]
  );
};

// Record before sending (request.audio): the switch, then how long, how the
// recording goes in the request, the form field. The watch records on its own
// screen when the button is pressed, the phone wraps the recording in an Ogg
// Opus file and sends it with the button's URL, method, headers and auth
const AUDIO_NOTE_STYLE = { fontSize: '12px', color: '#555', background: '#eef4fb', borderRadius: '6px', padding: '4px 6px', margin: '4px 0 0' };
const buildAudioFields = (button, pindex, rindex, bindex, context) => {
  const a = button.request.audio;
  const edit = (key, value) => context.editButton(key, value, pindex, rindex, bindex);
  const playsAnswer = Number(button.request.response_style) === PLAY_AUDIO;
  return [
    View({ style: { marginTop: '6px' } }, [
      Toggle({
        label: gettext('record_audio'),
        value: !!a,
        subStyle: { color: '#333', fontSize: '10px' },
        onChange: (value) => edit('audio_on', value)
      })
    ]),
    ...(a ? [
      fieldLabel(gettext('audio_seconds')),
      choice(AUDIO_SECONDS.map((n) => ({ name: n + ' s', value: n })), Number(a.seconds) || AUDIO_DEFAULT.seconds,
        (value) => edit('audio_seconds', value)),
      fieldLabel(gettext('audio_send_as')),
      choice([
        { name: 'multipart', value: 'multipart' },
        { name: 'raw', value: 'raw' },
        { name: 'JSON', value: 'json' }
      ], a.send_as || AUDIO_DEFAULT.send_as, (value) => edit('audio_send_as', value)),
      ...((a.send_as || AUDIO_DEFAULT.send_as) === 'multipart' ? [
        textField(gettext('audio_field'), a.field, 'insert_audio_field', 40, '**file**',
          (v) => edit('audio_field', v.trim() || null))
      ] : []),
      Text({ align: 'left', paragraph: true, style: AUDIO_NOTE_STYLE }, [
        gettext((a.send_as || AUDIO_DEFAULT.send_as) === 'json' ? 'audio_note_json' :
          (a.send_as || AUDIO_DEFAULT.send_as) === 'raw' ? 'audio_note_raw' : 'audio_note_multipart')
      ]),
      // Input on too: the keyboard first, then the recording
      ...(button.input ? [
        Text({ align: 'left', paragraph: true, style: AUDIO_NOTE_STYLE }, [gettext('audio_note_input')])
      ] : []),
      ...(playsAnswer ? [
        Text({ align: 'left', paragraph: true, style: { ...AUDIO_NOTE_STYLE, background: '#fff3cd', color: '#8a6d3b' } }, [gettext('audio_note_no_play')])
      ] : [])
    ] : []),
    ...(!a && playsAnswer ? [
      Text({ align: 'left', paragraph: true, style: AUDIO_NOTE_STYLE }, [gettext('audio_note_play')])
    ] : [])
  ];
};

// Auth as choice buttons ("—" none, Basic, Bearer, Digest; none is stored as
// '--', as the Select did), then its fields: user and password, or the token
const buildAuthFields = (button, pindex, rindex, bindex, context) => {
  const auth = button.request.auth || '--';
  const fields = [
    fieldLabel(gettext('auth_title')),
    choice([
      { name: '—', value: '--' },
      { name: 'Basic', value: 'Basic' },
      { name: 'Bearer', value: 'Bearer' },
      { name: 'Digest', value: 'Digest' }
    ], auth, (value) => context.editButton('auth', value, pindex, rindex, bindex))
  ];
  if (auth === 'Basic' || auth === 'Digest') {
    fields.push(
      textField(gettext('field_user'), button.request.user, 'user', 200, '**USER**',
        (v) => context.editButton('user', v, pindex, rindex, bindex)),
      textField(gettext('field_pass'), button.request.pass, 'pass', 400, '**PASS**',
        (v) => context.editButton('pass', v, pindex, rindex, bindex), { secret: true })
    );
  }
  if (auth === 'Bearer') {
    fields.push(
      textField(gettext('field_token'), button.request.token, 'token', 512, '**TOKEN**',
        (v) => context.editButton('token', v, pindex, rindex, bindex), { secret: true })
    );
  }
  return fields;
};

// === MINIATURES of collapsed pages and rows ===
// Drawn from the watch's own grid (utils/grid.js, as page/index.[pf].layout.js
// draws it): rows share the screen by their height %, buttons share the row
// by their width % (sums over 100 split evenly), each button with its colors,
// text and radius; a spacer is an empty slot. The names alone said nothing of
// the sizes.
const MINI_SCREEN = 180;              // px, the page miniature's height
const MINI_SCALE = MINI_SCREEN / 480; // the default: a 480 px watch
// The watch's screen as the side service saved it (shape, width, height), or
// null before the watch ever asked for its config
const watchScreen = (storage) => {
  try {
    const s = JSON.parse(storage.getItem('watch_screen') || 'null');
    return s && (s.shape === 'round' || s.shape === 'square') && s.width > 0 && s.height > 0 ? s : null;
  } catch (e) { return null; }
};
const MINI_ROW_H = 34;                // px, the strip of a collapsed row
const colorOr = (c, fallback) => toColor(c !== undefined && c !== null && c !== '' ? Number(c) : fallback);
// A miniature button filling its slot: its colors, text and radius (watch px
// times scale)
const miniButton = (b, scale, mark = '') => View({ style: {
    width: '100%', height: '100%', boxSizing: 'border-box', overflow: 'hidden',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    background: colorOr(b.back_color, COLOR_GRAY),
    borderRadius: Math.round((b.radius != null ? Number(b.radius) : BTN_RADIUS) * scale) + 'px'
  } }, [
    Text({ style: { fontSize: '9px', lineHeight: '11px', color: colorOr(b.text_color, COLOR_WHITE), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', padding: '0 2px' } }, [(b.text || '') + mark])
  ]);

// A collapsed row: a strip of its buttons on the page's background, as wide
// as the phone's screen: the widths from the grid's percentages, the watch's
// space between buttons (scaled as a 480 px watch), little space above and
// below
const buildRowSummary = (row, page) => {
  if (!row.buttons || !row.buttons.length) {
    return Text({ align: 'center', style: { fontSize: '13px', color: '#666', padding: '4px 8px' } }, ['(no buttons)']);
  }
  const widths = gridPercents(row.buttons.map((b) => b.w));
  const padX = (gridPadding(page).x * MINI_SCALE).toFixed(1);
  // A strip is one row high: a button taking more rows says how many
  const rows = (page && page.rows) || [];
  const r = rows.indexOf(row);
  const spanMark = (b) => { const n = r < 0 ? 1 : gridSpan(b, r, rows.length); return n > 1 ? ' ↓' + n : ''; };
  return View({ style: { display: 'flex', flexDirection: 'row', height: MINI_ROW_H + 'px', margin: '4px 6px 2px', padding: '2px', borderRadius: '6px', overflow: 'hidden', background: colorOr(page && page.back_color, COLOR_BLACK) } },
    row.buttons.map((b, i) => View({ style: { width: widths[i] + '%', flex: '0 0 ' + widths[i] + '%', height: '100%', padding: '1px ' + padX + 'px', boxSizing: 'border-box' } },
      b.spacer ? [] : [miniButton(b, MINI_SCALE, spanMark(b))])));
};

// A number as its usual values (buttons) plus a field for any other one:
// row heights, button widths, radii, text sizes. The field takes "42,5" or
// "42.5" (a % or "px" after it is fine) between min and max; anything else is
// ignored. With `emptyIs` set, an empty field gives that value (Auto)
const quickPick = ({ label, options, value, onValue, min, max, emptyIs, marginBottom = '0' }) => {
  const chosen = options.some((o) => o.value === value) ? value : '__other__';
  // The field on the label's line, at its right: beside the buttons it was
  // squeezed to one digit a line (five buttons fill a phone's width)
  // Room above each block: its field touched the control above it
  return View({ style: { marginTop: '14px', marginBottom } }, [
    View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center' } }, [
      View({ style: { flex: 1, minWidth: 0 } }, [fieldLabel(label)]),
      View({ style: { width: '84px', minWidth: '84px', flexShrink: 0, marginLeft: '8px' } }, [
        TextInput({
          bold: false,
          // No value: "Auto", as the lit button says (empty, the box shrank to
          // a line); typing "auto" or emptying it gives Auto back
          value: value != null ? String(value) : (emptyIs !== undefined ? gettext('auto') : ''),
          placeholder: emptyIs !== undefined ? gettext('auto') : '',
          // A sunken white box (a border, a shadow inside at the top) against the
          // raised grey buttons beside it: it reads as a field to type in
          subStyle: { color: COLOR_BLACK, fontSize: '15px', textAlign: 'center', background: '#ffffff', border: '1px solid #b0b0b0', borderRadius: '8px', padding: '2px 4px', boxShadow: 'inset 0 2px 4px rgba(0, 0, 0, 0.25)' },
          maxLength: 6,
          onChange: (v) => {
            const text = String(v).trim();
            if ((!text || /^auto$/i.test(text) || text.toLowerCase() === gettext('auto').toLowerCase()) && emptyIs !== undefined) return onValue(emptyIs === null ? undefined : emptyIs);
            const n = Math.round(parseFloat(text.replace(',', '.').replace(/%|px/i, '')) * 100) / 100;
            if (n >= min && n <= max) onValue(n);
          }
        })
      ])
    ]),
    choice(options, chosen, onValue)
  ]);
};

// The usual values: rows' heights (% of the page), buttons' widths (% of the
// row), radii (px; 0 isn't one: the watch draws a 0 as 12) and text sizes (px;
// Auto is the watch's own, 1/16 of the screen's width)
const ROW_HEIGHTS = [{ name: '25%', value: 25 }, { name: '33%', value: 33.33 }, { name: '50%', value: 50 }, { name: '100%', value: 100 }];
const BUTTON_WIDTHS = [{ name: '25%', value: 25 }, { name: '33%', value: 33.33 }, { name: '50%', value: 50 }, { name: '66%', value: 66.66 }, { name: '100%', value: 100 }];
const BUTTON_RADII = [{ name: '12', value: 12 }, { name: '18', value: 18 }, { name: '24', value: 24 }, { name: '36', value: 36 }, { name: '50', value: 50 }];
const textSizes = () => [{ name: gettext('auto'), value: undefined }, { name: '24', value: 24 }, { name: '28', value: 28 }, { name: '32', value: 32 }, { name: '40', value: 40 }];

// Where an item goes, as buttons (1, 2, …, the current one in the accent),
// collapsed like the colors: moving is rare. One open at a time in the page
// (ui_move_open holds its id), closed by any reordering. `label` says what
// moves ("Row position: "); `onMove(to)`, 0-based. For pages, rows, buttons
const MOVE_OPEN_KEY = 'ui_move_open';
const movePicker = (context, id, label, index, count, onMove) => {
  const storage = context.state.props.settingsStorage;
  const open = storage.getItem(MOVE_OPEN_KEY) === id;
  const header = View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center', marginTop: '8px' } }, [
    Text({ style: { flex: 1, fontSize: '15px' } }, [label + (index + 1) + ' / ' + count]),
    Button({
      label: open ? '▾' : '◂',
      style: { fontSize: '16px', fontWeight: '700', minWidth: '30px', width: '30px', height: '30px', borderRadius: '8px', background: '#e0e0e0', color: '#333', padding: '0', marginLeft: '4px' },
      onClick: () => open ? storage.removeItem(MOVE_OPEN_KEY) : storage.setItem(MOVE_OPEN_KEY, id)
    })
  ]);
  if (!open) return header;
  return View({}, [
    header,
    choice(Array.from({ length: count }, (_, i) => ({ name: String(i + 1), value: i })), index, (to) => {
      storage.removeItem(MOVE_OPEN_KEY);
      onMove(to);
    }, Math.min(count, 5))
  ]);
};

// Widths of a row's buttons (spacers too) or heights of a page's rows adding
// up to more than 100%: the watch then makes them all equal (page/index
// layouts). A ⚠ beside delete says so, open or not; open, a note says by how
// much and what the watch does. Half a point of slack: 3 × 33.33 is 99.99,
// 33 + 33 + 34 is 100
const sumOf = (values) => Math.round(values.reduce((a, v) => a + (Number(v) || 0), 0) * 100) / 100;
const OVER_100 = 100.5;
const overIcon = () => Text({ style: { fontSize: '20px', color: '#d97706', marginLeft: '4px', lineHeight: '1' } }, ['⚠']);
const overNote = (key, sum, count) => Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#8a6d3b', background: '#fff3cd', borderRadius: '6px', padding: '4px 6px', margin: '4px 0' } }, [
  gettext(key).replace('{sum}', String(sum)).replace('{n}', String(count)).replace('{each}', String(Math.round(10000 / Math.max(1, count)) / 100))
]);

// A choice folded like the colours: one line ("Method: GET" and a chevron),
// open: its buttons, `perRow` a line; a pick folds it. One open at a time in
// the page (ui_pick_open), closed by any reordering. `other`: what the line
// says when the value isn't among the options (a timeout set in the JSON);
// `note`: a line under the buttons, when open
const PICK_OPEN_KEY = 'ui_pick_open';
const foldedChoice = (context, id, title, options, value, onPick, perRow = options.length, { other = '', note = '' } = {}) => {
  const storage = context.state.props.settingsStorage;
  const open = storage.getItem(PICK_OPEN_KEY) === id;
  const match = options.find((o) => o.value === value);
  const header = View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center', marginTop: '8px' } }, [
    Text({ style: { flex: 1, fontSize: '15px' } }, [title + ': ' + (match ? match.name : (other || String(value)))]),
    Button({
      label: open ? '▾' : '◂',
      style: { fontSize: '16px', fontWeight: '700', minWidth: '30px', width: '30px', height: '30px', borderRadius: '8px', background: '#e0e0e0', color: '#333', padding: '0', marginLeft: '4px' },
      onClick: () => open ? storage.removeItem(PICK_OPEN_KEY) : storage.setItem(PICK_OPEN_KEY, id)
    })
  ]);
  if (!open) return header;
  return View({}, [
    header,
    choice(options, match ? value : '__other__', (v) => { storage.removeItem(PICK_OPEN_KEY); onPick(v) }, perRow),
    ...(note ? [Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#666', padding: '6px 2px 0' } }, [note])] : [])
  ]);
};
const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'CONNECT'].map((m) => ({ name: m, value: m }));

// A row. Collapsed: only its miniature (the buttons on the page's colours),
// delete and the chevron beside it, as a collapsed page. Open: "Row N", delete
// and the chevron across the top; the height as the usual values plus a field
// for any other; the position as buttons, collapsed. The buttons' cards and
// Add Button follow (the page's builder adds them)
const buildRowView = (row, page, pindex, rindex, context, rowOpen) => {
  const chevron = Button({
    label: rowOpen ? '▾' : '◂',
    style: { fontSize: '18px', fontWeight: '700', minWidth: '32px', width: '32px', height: '32px', borderRadius: '8px', background: '#e0e0e0', color: '#333', padding: '0', marginLeft: '4px' },
    onClick: () => rowOpen ? collapseOpen(context, 'ui_row_' + pindex + '_' + rindex, pindex, rindex)
      : context.state.props.settingsStorage.setItem('ui_row_' + pindex + '_' + rindex, 'true')
  });
  const widths = sumOf((row.buttons || []).map((b) => b.w));
  const over = widths > OVER_100;
  const warn = over || rowInOverlap(page, rindex);
  // Delete's question right under the × (open: under the row's bar, before
  // the position and the height), as for pages and buttons
  const confirm = confirmBar(context, 'row:' + pindex + ':' + rindex, gettext('delete_row') + ' ' + (rindex + 1) + '?', gettext('delete_action'), () => context.deleteRow(pindex, rindex));
  if (!rowOpen) {
    return View({}, [
      View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center', paddingTop: '6px' } }, [
        View({ style: { flex: 1, minWidth: 0 } }, [buildRowSummary(row, page)]),
        ...(warn ? [overIcon()] : []),
        deleteX(context, 'row:' + pindex + ':' + rindex, { marginLeft: '4px' }),
        chevron
      ]),
      ...confirm
    ]);
  }
  const h = Number(row.h);
  return View({}, [
    // The row's title bar: on the row's own grey, lined up with what follows
    // (the × and chevron where a collapsed row has them), no line under it
    View({ style: { paddingTop: '6px', marginBottom: '6px', display: 'flex', flexDirection: 'row', alignItems: 'center' } }, [
      Text({ bold: true, style: { flex: 1, fontSize: '18px', paddingLeft: '2px' } }, [gettext('row_title') + ' ' + (rindex + 1)]),
      ...(warn ? [overIcon()] : []),
      deleteX(context, 'row:' + pindex + ':' + rindex, { marginLeft: '4px' }),
      chevron
    ]),
    ...confirm,
    ...(over ? [overNote('row_over_100', widths, row.buttons.length)] : []),
    ...(page.rows.length > 1 ? [
      movePicker(context, 'row:' + pindex + ':' + rindex, gettext('row_position'), rindex, page.rows.length, (to) => context.moveRow(pindex, rindex, to))
    ] : []),
    quickPick({ label: gettext('row_height'), options: ROW_HEIGHTS, value: h, min: 0.01, max: 100, marginBottom: '12px',
      onValue: (value) => context.editRow('h', value, pindex, rindex) }),
  ]);
};

// A collapsed page: a small screen with its title and buttons, each placed
// where the watch places it (utils/grid.js pageGrid, in miniature px). With
// the watch's screen known: a circle for a round one (the corners cut, as on
// the watch), its proportions for a square one (e.g. 390x450); else a
// rounded square.
const buildPageSummary = (page, screen) => {
  const H = MINI_SCREEN;
  const W = screen ? Math.round(MINI_SCREEN * screen.width / screen.height) : MINI_SCREEN;
  const scale = screen ? H / screen.height : MINI_SCALE;
  const round = !!screen && screen.shape === 'round';
  const titleH = (TITLE_H * scale).toFixed(1);
  const at = (x, y, w, h) => ({ position: 'absolute', left: x.toFixed(1) + 'px', top: y.toFixed(1) + 'px', width: Math.max(0, w).toFixed(1) + 'px', height: Math.max(0, h).toFixed(1) + 'px', boxSizing: 'border-box' });
  return View({ style: { display: 'flex', justifyContent: 'center', padding: '6px 0 2px' } }, [
    View({ style: {
      position: 'relative', width: W + 'px', height: H + 'px', borderRadius: round ? '50%' : (screen ? '16px' : '12px'), overflow: 'hidden',
      background: colorOr(page.back_color, COLOR_BLACK), border: '1px solid #bbb'
    } }, [
      ...(page.title ? [
        Text({ align: 'center', style: { position: 'absolute', left: '0', top: '0', width: W + 'px', height: titleH + 'px', lineHeight: titleH + 'px', fontSize: '11px', fontWeight: '600', color: colorOr(page.text_color, COLOR_WHITE), whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', padding: '0 4px', boxSizing: 'border-box' } }, [page.title])
      ] : []),
      ...pageGrid(page, W, H, scale).filter((s) => s.button && !s.button.spacer)
        .map((s) => View({ style: at(s.x, s.y, s.w, s.h) }, [miniButton(s.button, scale)]))
    ])
  ]);
};

// Page header. Title (editable, with the page's own colors as a preview) sits
// above the reorder select (hidden when there's a single page), with a collapse
// chevron on the right. The color/delete/add-row controls show only when open.
const buildPageView = (page, pindex, context, pageOpen, pageCount, screen) => {
  const chevron = Button({
    label: pageOpen ? '▾' : '◂',
    style: { fontSize: '18px', fontWeight: '700', minWidth: '32px', width: '32px', height: '32px', borderRadius: '8px', background: '#e0e0e0', color: '#333', padding: '0', marginLeft: '4px' },
    onClick: () => pageOpen ? collapseOpen(context, 'ui_page_' + pindex, pindex)
      : context.state.props.settingsStorage.setItem('ui_page_' + pindex, 'true')
  });
  const heights = sumOf((page.rows || []).map((r) => r.h));
  const over = heights > OVER_100;
  // Delete's question right under the × (open: under the title's line,
  // before the position and the colours), as for rows and buttons
  const confirm = confirmBar(context, 'page:' + pindex, gettext('delete_page') + quoted(page.title || String(pindex + 1)) + '?', gettext('delete_action'), () => context.deletePage(pindex));
  // Collapsed: only the miniature (it shows the title in its colors), with
  // delete and the chevron beside it; the title field, the position and the
  // colors are for the open page
  if (!pageOpen) {
    return View({}, [
      View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'flex-start' } }, [
        View({ style: { flex: 1 } }, [buildPageSummary(page, screen)]),
        View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center', paddingTop: '6px' } }, [
          ...(over ? [overIcon()] : []),
          deleteX(context, 'page:' + pindex, { marginLeft: '4px' }),
          chevron
        ])
      ]),
      ...confirm
    ]);
  }
  return View(
    {
      style: {
        borderBottom: '1px solid #eaeaea',
        padding: '6px 0',
        marginBottom: '6px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'stretch'
      }
    },
    [
      // Header line: title (+ reorder beneath it) and the collapse chevron.
      View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center' } }, [
        View({ style: { flex: 1, display: 'flex', flexDirection: 'column' } }, [
          TextInput({
            placeholder: gettext('page_title'),
            bold: true,
            value: page.title || gettext('**NO TEXT**'),
            subStyle: {
              textAlign: 'center',
              fontSize: '18px',
              lineHeight: '32px', // match the 32px delete/chevron buttons on this row
              // != null, NOT ||: black is 0 (falsy), so `back_color || WHITE`
              // would turn a black background white.
              color: toColor(page.text_color != null ? page.text_color : COLOR_BLACK),
              background: toColor(page.back_color != null ? page.back_color : COLOR_WHITE),
              borderRadius: '10px'
            },
            maxLength: 200,
            onChange: (title) => {
              const t = unmark(title, '**NO TEXT**');
              if (t.length <= 200) context.editPage('title', t, pindex);
            }
          }),
        ]),
        ...(over ? [overIcon()] : []),
        deleteX(context, 'page:' + pindex, { marginLeft: '4px' }),
        chevron
      ]),
      ...confirm,
      ...(over ? [overNote('page_over_100', heights, page.rows.length)] : []),
      // Position among the pages, as buttons folded like the colours (as rows
      // and buttons): "Page position: 2 / 3"
      ...(pageCount > 1 ? [
        movePicker(context, 'page:' + pindex, gettext('page_position'), pindex, pageCount, (to) => context.movePage(pindex, to))
      ] : []),
      // Editing controls, only when the page is expanded: page colors. (Add Row
      // lives at the bottom of the row list, like Add Page after the pages.)
      ...(pageOpen ? [
        colorPicker(context, 'page:' + pindex + ':back', gettext('back_color'), page.back_color,
          (c) => context.editPage('back_color', c, pindex)),
        colorPicker(context, 'page:' + pindex + ':text', gettext('title_color'), page.text_color,
          (c) => context.editPage('text_color', c, pindex))
      ] : [])
    ]
  );
};

// The app's logo, drawn like the miniatures: the icon's three buttons
// (assets/*/icon.png: "HT" and "TP" round, "Buttons" orange, in the palette's
// green, dark red and orange) in a line, without the icon's dark disc. Drawn,
// not an image: sharp at any size, nothing to load.
const LOGO_H = 64;   // px, the height of the three buttons (~325 px wide in all)
const appLogo = () => {
  const h = LOGO_H, gap = Math.round(h * 0.11) + "px";
  const label = (text) => Text({ style: { color: "white", fontSize: Math.round(h * 0.42) + "px", fontWeight: "500", lineHeight: "1" } }, [text]);
  const round = (text, color, first) => View({ style: {
    width: h + "px", height: h + "px", borderRadius: "50%", background: toColor(color), marginLeft: first ? "0" : gap,
    display: "flex", alignItems: "center", justifyContent: "center"
  } }, [label(text)]);
  return View({ style: { display: "flex", flexDirection: "row", alignItems: "center", justifyContent: "center" } }, [
    round("HT", COLOR_GREEN, true),
    round("TP", COLOR_RED, false),
    View({ style: {
      marginLeft: gap, height: h + "px", padding: "0 " + Math.round(h * 0.35) + "px", borderRadius: Math.round(h * 0.2) + "px",
      background: toColor(COLOR_ORANGE), display: "flex", alignItems: "center", justifyContent: "center"
    } }, [Text({ style: { color: "white", fontSize: Math.round(h * 0.5) + "px", fontWeight: "500", lineHeight: "1" } }, ["Buttons"])])
  ]);
};

// === MAIN APP ===

AppSettingsPage({
  state: {
    data: {},
    is_conf_error: false,
    props: {}
  },

  addGlobalVariable(key, val) {
    this.state.data.variables[key] = val;
    this.setItem();
  },
  editGlobalVariable(key, val) {
    this.state.data.variables[key] = val;
    this.setItem();
  },
  // A rename onto an existing name replaced that variable silently: refused,
  // like an empty name or one with braces (it is written {name} in requests).
  // The buttons using {oldkey} are not changed.
  editGlobalVariableKey(oldkey, newkey) {
    const name = String(newkey == null ? '' : newkey).trim();
    if (!name || name === oldkey) return;
    if (/[{}]/.test(name)) return this.notify('var_bad_name');
    if (Object.prototype.hasOwnProperty.call(this.state.data.variables, name)) return this.notify('var_exists');
    let temp = this.state.data.variables[oldkey];
    this.state.data.variables[name] = temp;
    delete this.state.data.variables[oldkey];
    this.setItem()
  },
  // A button on the shortcut card or off it; refused past CARD_MAX
  setOnCard(pindex, rindex, bindex, on) {
    const btn = this.state.data.pages[pindex].rows[rindex].buttons[bindex];
    if (on && !btn.card && cardButtons(this.state.data).length >= CARD_MAX) return this.notify('card_full');
    this.editButton('card', !!on, pindex, rindex, bindex);
  },
  // A message for the user (an i18n key), shown by the Toast at the bottom of
  // the page: a Toast returned from an onChange is not drawn
  notify(key) {
    this.state.props.settingsStorage.setItem('ui_notice', key);
  },
  deleteGlobalVariable(key) {
    delete this.state.data.variables[key]
    this.setItem()
  },
  // Global fetch timeout (data.timeout, ms). undefined = app default: delete
  // the key so the config doesn't carry a redundant value.
  // The buttons' loading animation (utils/button-loader.js); the default
  // (pulsing border) is stored as no key at all
  editLoadingStyle(style) {
    if (style && style !== LOADING_STYLE_PULSE) {
      this.state.data.loading_style = style;
    } else {
      delete this.state.data.loading_style;
    }
    this.setItem()
  },
  editGlobalTimeout(ms) {
    if (ms) {
      this.state.data.timeout = ms;
    } else {
      delete this.state.data.timeout;
    }
    this.setItem()
  },
  addPage(title) {
    let newPage = clone(DEFAULT_PAGE);
    newPage.title = title;
    this.state.data.pages.push(newPage);
    // Expand the freshly added page (pages are collapsed by default).
    this.state.props.settingsStorage.setItem('ui_page_' + (this.state.data.pages.length - 1), 'true');
    this.setItem()
  },
  editPage(prop, val, pindex) {
    switch (prop) {
      case 'title':
        this.state.data.pages[pindex].title = val
        break;
      case 'back_color':
        this.state.data.pages[pindex].back_color = val
        break;
      case 'text_color':
        this.state.data.pages[pindex].text_color = val
        break;
      case 'text_size':
        this.state.data.pages[pindex].text_size = val
        break;
    }
    this.setItem()
  },
  deletePage(index) {
    this.reorderPages(withoutIndex(this.state.data.pages.length, index))
  },
  // Moves the page (it used to swap it with the target, unlike rows and buttons)
  movePage(pindex, toindex) {
    const pages = this.state.data.pages;
    const to = Number(toindex);
    if (pindex < 0 || pindex >= pages.length || !(to >= 0) || to >= pages.length || pindex === to) return;
    this.reorderPages(movedIndex(pages.length, pindex, to))
  },
  // The pages in `order` (old indexes), their open state with them
  reorderPages(order) {
    const st = this.state.props.settingsStorage;
    if (st.getItem(COLOR_OPEN_KEY)) st.removeItem(COLOR_OPEN_KEY);
    if (st.getItem(MOVE_OPEN_KEY)) st.removeItem(MOVE_OPEN_KEY);
    if (st.getItem(PICK_OPEN_KEY)) st.removeItem(PICK_OPEN_KEY);
    const pages = this.state.data.pages;
    const before = openUiKeys(st, pages);
    applyUiKeys(st, before, pagesUiAfter(before, pages, order));
    this.state.data.pages = order.map((i) => pages[i]);
    this.setItem()
  },
  // The rows of a page in `order` (old indexes), their open state with them
  reorderRows(pindex, order) {
    const st = this.state.props.settingsStorage;
    if (st.getItem(COLOR_OPEN_KEY)) st.removeItem(COLOR_OPEN_KEY);
    if (st.getItem(MOVE_OPEN_KEY)) st.removeItem(MOVE_OPEN_KEY);
    if (st.getItem(PICK_OPEN_KEY)) st.removeItem(PICK_OPEN_KEY);
    const page = this.state.data.pages[pindex];
    const before = openUiKeys(st, this.state.data.pages);
    applyUiKeys(st, before, rowsUiAfter(before, this.state.data.pages, pindex, order));
    page.rows = order.map((i) => page.rows[i]);
    this.setItem()
  },
  addRow(pageindex) {
    let row = clone(DEFAULT_ROW);
    this.state.data.pages[pageindex].rows.push(row);
    this.setItem()
  },
  editRow(prop, val, pindex, rindex) {
    switch (prop) {
      case 'h':
        this.state.data.pages[pindex].rows[rindex].h = val;
        break;
    }
    this.setItem()
  },
  deleteRow(pindex, rindex) {
    this.reorderRows(pindex, withoutIndex(this.state.data.pages[pindex].rows.length, rindex))
  },
  swapRows(pindex, rindex, toindex) {
    const rows = this.state.data.pages[pindex].rows;
    if (rindex >= rows.length || toindex >= rows.length || rindex < 0 || toindex < 0 || rindex === toindex) {
      return;
    }
    const temp = rows[rindex];
    rows[rindex] = rows[toindex];
    rows[toindex] = temp;
    this.setItem();
  },
  moveRow(pindex, fromIndex, toIndex) {
    const rows = this.state.data.pages[pindex].rows;
    const to = Number(toIndex);
    if (fromIndex >= rows.length || !(to >= 0) || to >= rows.length || fromIndex < 0 || fromIndex === to) {
      return;
    }
    this.reorderRows(pindex, movedIndex(rows.length, fromIndex, to))
  },
  addButton(pageindex, rowindex) {
    let button = clone(DEFAULT_BUTTON);
    const buttons = this.state.data.pages[pageindex].rows[rowindex].buttons;
    buttons.push(button);
    // Open, to be edited (buttons are collapsed by default)
    this.state.props.settingsStorage.setItem('ui_btn_' + pageindex + '_' + rowindex + '_' + (buttons.length - 1), 'true');
    this.setItem()
  },
  editButton(prop, val, pindex, rindex, bindex) {
    const btn = this.state.data.pages[pindex].rows[rindex].buttons[bindex];
    switch (prop) {
      case 'text': btn.text = val; break;
      case 'spacer': btn.spacer = val; break;
      case 'w': btn.w = val; break;
      // 1 is the default: left out of the config
      case 'span': if (Number(val) > 1) btn.span = Number(val); else delete btn.span; break;
      case 'radius': btn.radius = val; break;
      case 'back_color': btn.back_color = val; break;
      case 'text_color': btn.text_color = val; break;
      case 'text_size': btn.text_size = val; break;
      case 'url': btn.request.url = val; break;
      case 'method': btn.request.method = val; break;
      case 'headers': btn.request.headers = val; break;
      case 'body': btn.request.body = val; break;
      case 'parse_result': btn.request.parse_result = val; break;
      case 'response_style': btn.request.response_style = val; break;
      // Recording: the block only while it's on (a config without it stays as
      // it was); on, a GET or HEAD becomes POST (the recording is a body)
      case 'audio_on':
        if (val) {
          btn.request.audio = { ...AUDIO_DEFAULT };
          const m = String(btn.request.method || 'GET').toUpperCase();
          if (m === 'GET' || m === 'HEAD') btn.request.method = 'POST';
        } else {
          delete btn.request.audio;
        }
        break;
      case 'audio_seconds': if (btn.request.audio) btn.request.audio.seconds = val; break;
      case 'audio_send_as': if (btn.request.audio) btn.request.audio.send_as = val; break;
      case 'audio_field': if (btn.request.audio) { if (val) btn.request.audio.field = val; else btn.request.audio.field = AUDIO_DEFAULT.field } break;
      // undefined (the "default" choice) is dropped by JSON.stringify in
      // setItem, so the key disappears from the config instead of lingering.
      case 'timeout': btn.request.timeout = val; break;
      case 'auth': btn.request.auth = val; break;
      case 'user': btn.request.user = val; break;
      case 'pass': btn.request.pass = val; break;
      case 'token': btn.request.token = val; break;
      case 'input': btn.input = val; break;
      case 'keyboard_type': btn.keyboard_type = val; break;
      // The key only when on: a config without cards stays as it was
      case 'card': if (val) btn.card = true; else delete btn.card; break;
    }
    this.setItem()
  },
  swapButtons(pindex, rindex, bindex, toindex) {
    const buttons = this.state.data.pages[pindex].rows[rindex].buttons;
    if (bindex >= buttons.length || toindex >= buttons.length || bindex < 0 || toindex < 0) {
      return;
    }
    const temp = buttons[bindex];
    buttons[bindex] = buttons[toindex];
    buttons[toindex] = temp;
    this.setItem();
  },
  moveButton(pindex, rindex, fromIndex, toIndex) {
    const buttons = this.state.data.pages[pindex].rows[rindex].buttons;
    const to = Number(toIndex);
    if (fromIndex >= buttons.length || !(to >= 0) || to >= buttons.length || fromIndex < 0 || fromIndex === to) {
      return;
    }
    this.reorderButtons(pindex, rindex, movedIndex(buttons.length, fromIndex, to))
  },
  deleteButton(pindex, rindex, bindex) {
    this.reorderButtons(pindex, rindex, withoutIndex(this.state.data.pages[pindex].rows[rindex].buttons.length, bindex))
  },
  // The buttons of a row in `order` (old indexes), their open state with them
  reorderButtons(pindex, rindex, order) {
    const st = this.state.props.settingsStorage;
    if (st.getItem(COLOR_OPEN_KEY)) st.removeItem(COLOR_OPEN_KEY);
    if (st.getItem(MOVE_OPEN_KEY)) st.removeItem(MOVE_OPEN_KEY);
    if (st.getItem(PICK_OPEN_KEY)) st.removeItem(PICK_OPEN_KEY);
    const row = this.state.data.pages[pindex].rows[rindex];
    const before = openUiKeys(st, this.state.data.pages);
    applyUiKeys(st, before, buttonsUiAfter(before, pindex, rindex, order));
    row.buttons = order.map((i) => row.buttons[i]);
    this.setItem()
  },
  setItem() {
    const newString = JSON.stringify(this.state.data)
    const st = this.state.props.settingsStorage
    // A question still asked is about a position that may have changed
    if (st.getItem(CONFIRM_KEY)) st.removeItem(CONFIRM_KEY)
    st.setItem('data', newString)
  },
  setState(props) {
    this.state.props = props
    const rawData = props.settingsStorage.getItem('data');
    const dt = tryParseJSON(rawData);

    if (dt) {
      this.state.is_conf_error = false;
      if (Array.isArray(dt)) {
        this.state.data = dt[0] || clone(DEFAULT_DATA);
      } else if (typeof dt === 'object') {
        this.state.data = dt;
      } else {
        this.state.is_conf_error = true;
        this.state.data = clone(DEFAULT_DATA);
      }
    } else if (rawData) {
      this.state.is_conf_error = true;
      this.state.data = clone(DEFAULT_DATA);
    } else {
      this.state.is_conf_error = false;
      this.state.data = clone(DEFAULT_DATA);
    }
  },
  deleteState() {
    this.state.data = clone(DEFAULT_DATA)
    this.setItem()
  },

  build(props) {
    this.setState(props)
    if (firstBuild) {
      firstBuild = false;
      forgetOpenState(props.settingsStorage, this.state.data && this.state.data.pages);
    }

    const contentItems = []
    const contentVariables = []

    // Welcome text
    // Header: the app's logo (it carries the name: no title under it) and
    // what the page is for
    const welcomeText = View({ style: { display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '16px 10px 8px' }}, [
      appLogo(),
      Text({ bold: false, align: 'center', paragraph: true, style: { fontSize: '14px', color: '#555', padding: '12px 4px 0' }},
        [gettext('welcome_text')])
    ])

    // "Add Page" button (kept as text, not a "+", because tapping it opens a
    // dialog to type the new page's title). Blue pill at the bottom of the
    // page-picker card.
    const addPageBTN = View({ style: { fontSize: '13px', fontWeight: '500', lineHeight: '35px', borderRadius: '30px', background: ADD_PAGE_COLOR, color: 'white', textAlign: 'center', padding: '0 20px' }}, [
      TextInput({
        label: gettext('add_page'),
        labelStyle: { fontWeight: '500', textAlign: 'center' },
        onChange: (title) => this.addPage(title)
      })
    ]);

    // Compact round "+" (styled text, not an emoji). Sits inline with the
    // Variables toggle. Auto-expands the list on add (see onClick).
    const addVariableBTN = Button({
      label: gettext('add_variable'),
      style: { fontSize: '13px', fontWeight: '500', borderRadius: '30px', background: toColor(COLOR_GREEN), color: 'white', padding: '4px 22px' },
      onClick: () => {
        let i = 1, key
        const vars = this.state.data.variables
        do {
          key = `var_${i}`
          i++
        } while (key in vars)
        // The "+" is only visible when the panel is already open, so no need to
        // force-expand here.
        this.addGlobalVariable(key, '')
      }
    });

    // A disabled TextInput (NOT a Button) on purpose: tapping it opens the
    // framework's native input dialog showing the placeholder as a confirm
    // ("delete storage?"), and onChange only fires once the user confirms.
    // A real Button would delete immediately with no confirmation — which we
    // don't want for a destructive action. Keep as-is.
    // Re-Init: two taps too (the question says what it does)
    const clearBTN = View({ style: { display: 'flex', flexDirection: 'column', marginTop: '18px' }}, [
      Button({
        label: gettext('delete_storage'),
        style: { width: '100%', fontSize: '14px', fontWeight: '600', borderRadius: '24px', background: '#db2c2c', color: 'white' },
        onClick: () => askingFor(this, 'reinit') ? props.settingsStorage.removeItem(CONFIRM_KEY) : props.settingsStorage.setItem(CONFIRM_KEY, 'reinit')
      }),
      ...confirmBar(this, 'reinit', gettext('reinit_question'), gettext('delete_storage'), () => this.deleteState())
    ]);

    // Collapsible advanced JSON editor. Pretty-printed + multi-line so users can
    // read it, select-all + copy for a backup, or paste an edited config back.
    // Saved automatically while the JSON parses; invalid JSON just toasts and is
    // not saved. Keeps the old "select all + copy" capability, made usable.
    const jsonOpen = props.settingsStorage.getItem('ui_json_open') === 'true';
    const confBTN = Section({ style: { marginTop: '12px', padding: '8px', border: '1px solid #d5d5d5', borderRadius: '12px', background: '#ffffff' }}, [
      View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center' }}, [
        Text({ bold: true, align: 'left', style: { flex: 1, fontSize: '16px' }}, [gettext('conf')]),
        Button({
          label: jsonOpen ? '▾' : '◂',
          style: { fontSize: '18px', fontWeight: '700', minWidth: '32px', width: '32px', height: '32px', borderRadius: '8px', background: '#e0e0e0', color: '#333', padding: '0', marginLeft: '4px' },
          onClick: () => this.state.props.settingsStorage.setItem('ui_json_open', jsonOpen ? 'false' : 'true')
        })
      ]),
      ...(jsonOpen ? [
        Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#666', padding: '4px 2px' }}, [gettext('conf_hint')]),
        TextInput({
          multiline: true,
          rows: 14,
          value: JSON.stringify(this.state.data, null, 2),
          // pre-wrap keeps the pretty-print line breaks/indentation in the inline
          // preview (default white-space:normal collapsed them onto one line).
          subStyle: { fontSize: '12px', color: COLOR_BLACK, whiteSpace: 'pre-wrap' },
          onChange: (value) => {
            // Saved only as the watch can use it: an object with a "pages"
            // list (the watch's own check). Anything else stays unsaved, with a
            // message (notify: a Toast returned from here isn't drawn)
            const parsed = tryParseJSON(value);
            if (parsed && !Array.isArray(parsed) && Array.isArray(parsed.pages)) {
              this.state.props.settingsStorage.setItem('data', JSON.stringify(parsed));
            } else if (value && value.trim()) {
              this.notify(parsed ? 'json_no_pages' : 'invalid_json');
            }
          }
        })
      ] : [])
    ]);

    const conf_error = View({ style: { padding: '12px 20px' }}, [
      Text({ bold: false, paragraph: true, style: { fontSize: '20px', padding: '12px 0', whiteSpace: 'pre-line' }},
        [gettext('config_error_text')]),
      View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center' }}, [
        View({ style: { fontSize: '12px', lineHeight: '35px', borderRadius: '30px', background: '#dedede', color: 'black', textAlign: 'left', padding: '0 15px', margin: '6px 0', width: '50%' }}, [
          TextInput({
            label: gettext('fix_conf'),
            subStyle: { display: 'none' },
            value: props.settingsStorage.getItem('data'),
            onChange: (value) => this.state.props.settingsStorage.setItem('data', value)
          })
        ]),
        clearBTN
      ])
    ]);

    // Test mode switch (bottom of the page): when ON, the watch loads the
    // hardcoded TEST_DATA suite instead of the user's config. Non-destructive —
    // the user's config is untouched and comes back when switched OFF.
    const testMode = props.settingsStorage.getItem('test_mode') === 'true'
    const testModeSwitch = View({ style: { marginTop: '12px', padding: '4px 12px', border: '1px solid #eaeaea', borderRadius: '6px', backgroundColor: testMode ? '#fff3cd' : 'white' }}, [
      Toggle({
        label: gettext('test_mode'),
        value: testMode,
        subStyle: { color: '#8a6d3b', fontSize: '12px' },
        onChange: (value) => this.state.props.settingsStorage.setItem('test_mode', value ? 'true' : 'false')
      }),
      Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#8a6d3b', padding: '2px 0 4px' }},
        [gettext('test_mode_hint')])
    ])

    // Global request timeout — how long every HTTP request (and the image
    // download) may run before failing. Each button's own Timeout select
    // overrides it. Shown as a card between the pages and the JSON editor.
    const globalTimeoutMs = this.state.data && this.state.data.timeout;
    const timeoutCard = Section({ style: { marginTop: '12px', padding: '8px', border: '1px solid #d5d5d5', borderRadius: '12px', background: '#ffffff' }}, [
      Text({ bold: true, align: 'left', style: { fontSize: '16px' }}, [gettext('timeout_global')]),
      // 8 choices, 4 per line ("default" is 10 s: the hint below says so;
      // longer, it would wrap in a quarter of the width)
      choice(
        timeoutRange(),
        globalTimeoutMs || undefined,
        (value) => this.editGlobalTimeout(value),
        4
      ),
      // A value set in the JSON that no button stands for
      ...(globalTimeoutMs && !timeoutRange().some((o) => o.value === globalTimeoutMs) ? [
        Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#333', padding: '6px 2px 0' }}, [gettext('timeout') + ': ' + timeoutLabel(globalTimeoutMs)])
      ] : []),
      Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#666', padding: '4px 2px' }}, [gettext('timeout_hint')]),
      Link({ source: GITHUB_URL + '#async-jobs-polling', style: { fontSize: '12px', color: '#409EFF' }}, [gettext('open_readme')])
    ])

    // The buttons' loading animation, for every button (config loading_style)
    const loadingStyles = [
      { name: gettext('loading_pulse'), value: LOADING_STYLE_PULSE },
      { name: gettext('loading_border'), value: LOADING_STYLE_BORDER },
      { name: gettext('loading_corner'), value: LOADING_STYLE_CORNER },
    ]
    const currentLoading = (this.state.data && this.state.data.loading_style) || LOADING_STYLE_PULSE
    const loadingCard = Section({ style: { marginTop: '12px', padding: '8px', border: '1px solid #d5d5d5', borderRadius: '12px', background: '#ffffff' }}, [
      Text({ bold: true, align: 'left', style: { fontSize: '16px' }}, [gettext('loading_style')]),
      choice(loadingStyles, currentLoading, (value) => this.editLoadingStyle(value)),
      Text({ align: 'left', paragraph: true, style: { fontSize: '12px', color: '#666', padding: '4px 2px' }}, [gettext('loading_hint')])
    ])

    // Logs box (shared rule, ../_shared/zeppos-ai-doc/logging.md; the
    // zeppos-logs package): the latest watch ([w]) and phone lines, already
    // scrubbed by the side service, in a multi-line TextInput (a Text can't
    // be selected; its changes are ignored), Clear, and the PC's address,
    // Detailed logs and Mark. Empty in public releases. Each log write
    // rebuilds this page while it is open. Texts: this page's .po ids
    const logLineCount = readLogLines(props).length
    const logNote = { fontSize: '12px', color: '#666', padding: '4px 2px' }
    const logItems = logsSection({
      config: LOGS,
      props,
      t: (id) => gettext(LOG_TEXTS[id] || id),
      ui: {
        title: (text) => Text({ bold: true, align: 'left', style: { fontSize: '16px' }}, [text + ' (' + logLineCount + ')']),
        note: (text) => Text({ align: 'left', paragraph: true, style: logNote }, [text]),
        button: (label, onClick) => View({ style: { display: 'flex', justifyContent: 'center', margin: '8px 0 2px' }}, [
          Button({
            label,
            style: { fontSize: '13px', fontWeight: '500', borderRadius: '30px', background: '#ababab', color: 'white', padding: '4px 22px' },
            onClick
          })
        ]),
        colors: { text: '#000000', textSecondary: '#666666' },
        fonts: { label: '14px', mono: '11px' },
      },
    })
    const logsCard = logItems.length > 0 && Section({ style: { marginTop: '12px', padding: '8px', border: '1px solid #d5d5d5', borderRadius: '12px', background: '#ffffff' }}, logItems)

    // Footer — GitHub link (app name + version), same shape as the sibling
    // companion apps' settings footers.
    const footer = View({ style: { marginTop: '30px', marginBottom: '20px', textAlign: 'center', padding: '15px', borderTop: '1px solid #dee2e6' }}, [
      Link({ source: GITHUB_URL, style: { fontSize: '12px', color: '#6c757d' }}, [gettext('title_text') + ' v' + APP_VERSION]),
      Text({ style: { fontSize: '16px', color: '#adb5bd', marginTop: '5px' }}, [' | ' + gettext('made_with_love')])
    ])

    // === DYNAMIC LAYOUT BUILDING ===

    if (this.state.data) {
      const variables = this.state.data.variables || {};

      // [redesign step 4] Collapse the variables list behind a toggle so it
      // doesn't push the page picker far down; state in the UI-only key.
      const varCount = Object.keys(variables).length;
      // The ones no button's requests use ({name} in none of the fields the
      // watch fills, utils/variables.js): counted in the header, marked in
      // the list
      const unused = unusedVariables(this.state.data);
      const varsOpen = this.state.props.settingsStorage.getItem('ui_vars_open') === 'true';
      // Header: "Variables: (N)" label with a ▾/◂ chevron (a button, so it always
      // reflects the real open state) — matching the page and row headers. The
      // "+" add button lives at the bottom of the list (shown only when open).
      contentVariables.push(
        View({ style: { display: 'flex', flexDirection: 'row', alignItems: 'center' } }, [
          Text({ bold: true, align: 'left', style: { flex: 1, fontSize: '16px' } }, [gettext('variables') + ' (' + varCount + (unused.size ? ', ' + unused.size + ' ' + gettext('vars_unused') : '') + ')']),
          Button({
            label: varsOpen ? '▾' : '◂',
            style: { fontSize: '18px', fontWeight: '700', minWidth: '32px', width: '32px', height: '32px', borderRadius: '8px', background: '#e0e0e0', color: '#333', padding: '0', marginLeft: '4px' },
            onClick: () => this.state.props.settingsStorage.setItem('ui_vars_open', varsOpen ? 'false' : 'true')
          })
        ])
      );

      if (varsOpen) {
        Object.entries(variables)
        .sort(([keyA], [keyB]) => keyA.localeCompare(keyB))
        .forEach(([vindex, value]) => {
          contentVariables.push(
            View({ style: { borderTop: '1px solid #eaeaea', padding: '6px 0 6px 10px', display: 'flex', flexDirection: 'row', alignItems: 'center' }}, [
              View({ style: { flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'start' }}, [
                TextInput({
                  label: vindex,
                  placeholder: vindex,
                  bold: false,
                  value: value,
                  labelStyle: { fontWeight: '500' },
                  subStyle: { fontSize: '14px', color: COLOR_BLACK, background: COLOR_WHITE },
                  maxLength: 200,
                  onChange: (val) => {
                    if (val == null) return
                    if (val === vindex) return
                    if (val.length <= 200) {
                      this.editGlobalVariable(vindex, val)
                    }
                  }
                }),
                ...(unused.has(vindex) ? [
                  Text({ align: 'left', style: { fontSize: '12px', color: '#8a6d3b', background: '#fff3cd', borderRadius: '6px', padding: '2px 6px', margin: '2px 0 0' } },
                    [gettext('var_unused').replace('{name}', '{' + vindex + '}')])
                ] : [])
              ]),
              View({ style: { fontSize: '12px', fontWeight: '500', lineHeight: '35px', borderRadius: '30px', background: '#7cad9dff', color: 'white', textAlign: 'left', padding: '0 15px', margin: '0 5px 0 0' }}, [
                TextInput({
                  label: gettext('edit_variable'),
                  labelStyle: { textAlign: 'center' },
                  subStyle: { display: 'none' },
                  value: vindex,
                  onChange: (newValue) => {
                    if (newValue == null) return
                    if (newValue === vindex) return
                    this.editGlobalVariableKey(vindex, newValue)
                  }
                })
              ]),
              deleteX(this, 'var:' + vindex)
            ])
          )
          contentVariables.push(...confirmBar(this, 'var:' + vindex, gettext('delete_variable_q') + quoted(vindex) + '?', gettext('delete_action'), () => this.deleteGlobalVariable(vindex)))
        });
        // "+" add-variable button at the bottom of the (open) list.
        contentVariables.push(
          View({ style: { display: 'flex', justifyContent: 'center', margin: '8px 0 2px' }}, [addVariableBTN])
        );
      }

      // === BUILD PAGES/ROWS/BUTTONS WITH HELPER FUNCTIONS ===
      const pages = this.state.data.pages || [];

      // "Pages: (n)" header between the variables block and the pages list.
      contentItems.push(
        Text({ bold: true, align: 'left', paragraph: true, style: { fontSize: '16px', padding: '4px 4px' } }, [gettext('pages') + ' (' + pages.length + ')'])
      );

      // Pages are collapsible cards (like rows) — no picker. All pages render,
      // each collapsed by default (ui_page_<i>); open one to edit it. Collapsed
      // shows a summary of its buttons (one line per row).
      for (let [pindex, page] of pages.entries()) {
        const pageOpen = this.state.props.settingsStorage.getItem('ui_page_' + pindex) === 'true';
        const pageChildren = [
          buildPageView(page, pindex, this, pageOpen, pages.length, watchScreen(props.settingsStorage))
        ];
        if (pageOpen) {
          for (let [rindex, row] of page.rows.entries()) {
            // Each row is itself collapsible: open → button editors; collapsed →
            // a one-line summary of the button names. UI-only key, default closed.
            const rowOpen = this.state.props.settingsStorage.getItem('ui_row_' + pindex + '_' + rindex) === 'true';
            const rowChildren = [
              buildRowView(row, page, pindex, rindex, this, rowOpen)
            ];
            if (rowOpen) {
              for (let [bindex, button] of row.buttons.entries()) {
                rowChildren.push(buildButtonView(button, pindex, rindex, bindex, this));
              }
              // Add Button under the buttons, centered, like Add Row under the
              // rows and Add Page under the pages (it was a "+" in the row's bar)
              rowChildren.push(
                View({ style: { display: 'flex', justifyContent: 'center', margin: '4px 0 2px' }}, [
                  Button({
                    label: gettext('add_button'),
                    style: { fontSize: '13px', fontWeight: '500', borderRadius: '30px', background: ADD_BUTTON_COLOR, color: 'white', padding: '4px 22px' },
                    onClick: () => this.addButton(pindex, rindex)
                  })
                ])
              );
            }
            pageChildren.push(
              View({ style: { border: '1px solid #c9c9c9', borderRadius: '10px', padding: '0 6px 6px', marginBottom: '10px', background: '#f0f0f0', overflow: 'hidden' }}, rowChildren)
            );
          }
          // Add Row at the bottom of the rows (like Add Page after the pages).
          pageChildren.push(
            View({ style: { display: 'flex', justifyContent: 'center', margin: '8px 0 2px' }}, [
              Button({
                label: gettext('add_row'),
                style: { fontSize: '13px', fontWeight: '500', borderRadius: '30px', background: ADD_ROW_COLOR, color: 'white', padding: '4px 22px' },
                onClick: () => this.addRow(pindex)
              })
            ])
          );
        }
        contentItems.push(
          Section({ style: { marginBottom: '12px', padding: '8px', border: '1px solid #d5d5d5', borderRadius: '12px', background: '#ffffff' }}, pageChildren)
        );
      }

      // Add Page at the bottom (always reachable, even with 0 pages).
      contentItems.push(
        View({ style: { display: 'flex', justifyContent: 'center', margin: '10px 0' }}, [addPageBTN])
      );
    }

    // === FINAL RENDERING ===

    if (this.state.is_conf_error === true) {
      return View({ style: { padding: '12px 20px' }}, [conf_error, logsCard])
    } else {
      return View({ style: { padding: '12px 5px' }}, [
        welcomeText,
        // Variables in a card Section; the "Variables (N)" toggle inside is the
        // header (collapsed by default), so the Section itself has no title.
        contentVariables.length > 0 && Section({ style: { marginTop: '12px', padding: '8px', border: '1px solid #d5d5d5', borderRadius: '12px', background: '#ffffff' }},
          [...contentVariables]),
        ...contentItems,
        timeoutCard,
        loadingCard,
        confBTN,
        clearBTN,
        testModeSwitch,
        // Not in public releases (config.js LOG_LEVEL 'off')
        logsCard,
        footer,
        // Rendered here (a Toast returned from an onChange is ignored): the
        // message set by notify() (JSON editor, variable rename)
        Toast({
          message: gettext(props.settingsStorage.getItem('ui_notice') || 'invalid_json'),
          // The default 2 s was too short to read a sentence (seen on the phone)
          duration: 6000,
          visible: !!props.settingsStorage.getItem('ui_notice'),
          onClose: () => this.state.props.settingsStorage.removeItem('ui_notice')
        })
      ])
    }
  }
})