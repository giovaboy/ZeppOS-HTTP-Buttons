import { MEM_TRACE } from '../config.js'
// What the settings page adds (Add Page, Add Row, "+"); the example config is
// DEFAULT_DATA below. Colors as numbers here: the COLOR_* constants are
// declared further down. The palette's blue 0x0884d0 and green 0x3cb371,
// white text, the example's dark background 856343 (0x0d1117) and radius 18.
// The URL answers "Customize me, add more buttons and pages, in the ZEPP
// applications settings." (base64 decoded by httpbin).
const NEW_URL = "https://httpbin.io/base64/Q3VzdG9taXplIG1lLCBhZGQgbW9yZSBidXR0b25zIGFuZCBwYWdlcywgaW4gdGhlIFpFUFAgYXBwbGljYXRpb25zIHNldHRpbmdzLg%3D%3D";
const newButton = (text, color, w) => ({ text, spacer: false, w, radius: 18, back_color: color, text_color: 0xffffff, request: { method: "GET", url: NEW_URL, response_style: 0 } });
export const DEFAULT_SPACER = { text: "SPACER", spacer: true, w: 100, request: {} };
// "+" in a row: a blue button (widths over 100% in a row are shared evenly)
export const DEFAULT_BUTTON = newButton("New button", 0x0884d0, 50);
export const DEFAULT_INPUT = { text: "Click me!", spacer: false, w: "33.33", request: {method: "GET", url: "https://httpbin.io/anything/{input}", response_style: 2, "parse_result": "url"}, input: true, keyboard_type: 0 };
// Add Row: one blue button across the row
export const DEFAULT_ROW = { h: 50, buttons: [newButton("New button", 0x0884d0, 100)] };
// Add Page: two buttons side by side, centered on the screen (an empty row
// above and below: 20/50/30, the title taking the top 50 px). It used to be one row of a spacer, a grey "Click me!" and
// an input button, uncolored and stuck to the left.
export const DEFAULT_PAGE = { back_color: 856343, text_color: 16777215, rows: [
  { h: 20, buttons: [DEFAULT_SPACER] },
  { h: 50, buttons: [newButton("Button 1", 0x0884d0, 50), newButton("Button 2", 0x3cb371, 50)] },
  { h: 30, buttons: [DEFAULT_SPACER] }
] };

export const DEFAULT_DATA = {"variables":{"city":"London"},"pages":[{"title":"👋 Welcome","back_color":856343,"text_color":16777215,"rows":[{"h":50,"buttons":[{"text":"🐱 Cat fact","w":50,"radius":18,"back_color":32896,"text_color":16777215,"request":{"method":"GET","url":"https://catfact.ninja/fact","parse_result":"fact","response_style":0}},{"text":"😂 Dad joke","w":50,"radius":18,"back_color":16766720,"text_color":856343,"request":{"method":"GET","url":"https://icanhazdadjoke.com/","headers":"{\"Accept\": \"application/json\"}","parse_result":"joke","response_style":0}}]},{"h":50,"buttons":[{"text":"⌨ Echo your text","w":100,"radius":18,"back_color":558288,"text_color":16777215,"input":true,"keyboard_type":0,"request":{"method":"GET","url":"https://httpbin.io/anything/{input}","parse_result":"url","response_style":0}}]}]},{"title":"⚙ Features","back_color":856343,"text_color":16777215,"rows":[{"h":25,"buttons":[{"text":"GET","w":33,"radius":18,"back_color":3978097,"text_color":16777215,"request":{"method":"GET","url":"https://httpbin.io/get","parse_result":"url","response_style":1}},{"text":"POST","w":33,"radius":18,"back_color":16542032,"text_color":16777215,"request":{"method":"POST","url":"https://httpbin.io/post","body":"{\"hello\": \"world\"}","parse_result":"json","response_style":1}},{"text":"UUID","w":34,"radius":18,"back_color":8388736,"text_color":16777215,"request":{"method":"GET","url":"https://httpbin.io/uuid","parse_result":"uuid","response_style":2}}]},{"h":25,"buttons":[{"spacer":true,"w":25,"request":{}},{"text":"City = {city}","w":75,"radius":18,"back_color":4915330,"text_color":16777215,"request":{"method":"GET","url":"https://httpbin.io/anything/{city}","parse_result":"url","response_style":0}}]},{"h":25,"buttons":[{"text":"🎯 JSON path","w":100,"radius":18,"back_color":6970061,"text_color":16777215,"request":{"method":"GET","url":"https://httpbin.io/json","parse_result":"slideshow.slides[1].title","response_style":0}}]},{"h":25,"buttons":[{"text":"My headers","w":100,"radius":18,"back_color":14423100,"text_color":16777215,"request":{"method":"GET","url":"https://httpbin.io/headers","headers":"{\"X-Demo\": \"HTTP-Buttons\"}","parse_result":"headers","response_style":0}}]}]},{"title":"🔐 Auth","back_color":856343,"text_color":16777215,"rows":[{"h":50,"buttons":[{"text":"Digest","w":50,"radius":18,"back_color":15631086,"text_color":16777215,"request":{"method":"GET","url":"https://httpbin.io/digest-auth/auth/user/pass","auth":"Digest","user":"user","pass":"pass","response_style":2}},{"text":"Basic","w":50,"radius":18,"back_color":16776960,"text_color":8421504,"request":{"method":"GET","url":"https://httpbin.io/basic-auth/user/pass","auth":"Basic","user":"user","pass":"pass","response_style":2}}]},{"h":50,"buttons":[{"text":"Bearer","w":100,"radius":18,"back_color":558288,"text_color":16777215,"request":{"method":"GET","url":"https://httpbin.io/bearer","auth":"Bearer","token":"demo123","response_style":2}}]}]},{"title":"🖼️ Image","back_color":856343,"text_color":16777215,"rows":[{"h":100,"buttons":[{"text":"📷 Load PNG","w":100,"radius":18,"back_color":3978097,"text_color":16777215,"request":{"method":"GET","url":"https://httpbin.io/image/png","response_style":4}}]}]}]};

// EXPERIMENT: the test MP3s of this repo (test-audio/), as the watch downloads them
const TEST_AUDIO = "https://raw.githubusercontent.com/giovaboy/ZeppOS-HTTP-Buttons/main/test-audio/";

// Hardcoded test suite loaded on the watch when the "Test mode" switch is ON
// (see setting/index.js). Exercises methods, auth (incl. Digest with query
// string + SHA-256), response styles, images (PNG/JPEG, landscape/portrait for
// centering, a non-image for graceful failure), and edge cases (5xx, timeout,
// redirect, {input} in body), the two-step session flow (login → token
// extract → {{token}} injection → main, flat + nested path, plus logout),
// parse_result path expressions (index, negative index, [*], filters), and
// async-job polling (extract → {{job}} → until, plus the attempts limit).
// Mostly against httpbin.io; the camera button uses the {cam}/{user}/{pass}
// variables below.
// The test suite (settings: Test mode). Six of its buttons go on the shortcut
// card ("card": true; ⑫'s six instead while config.js MEM_TRACE is on): a
// plain result, "no notification", an input, a small
// and a large image, a poll
export const TEST_DATA = {
  variables: { cam: "192.168.1.1:8443", user: "admin", pass: "password" },
  pages: [
    { title: "① Methods", back_color: 856343, text_color: 16777215, rows: [
      { h: 33, buttons: [
        { text: "GET", w: 33, radius: 14, card: !MEM_TRACE, back_color: 3978097, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/get", parse_result: "url", response_style: 0 } },
        { text: "POST", w: 33, radius: 14, back_color: 558288, text_color: 16777215, request: { method: "POST", url: "https://httpbin.io/post", body: '{"hello": "world"}', parse_result: "json", response_style: 0 } },
        { text: "PUT", w: 34, radius: 14, back_color: 8388736, text_color: 16777215, request: { method: "PUT", url: "https://httpbin.io/put", body: '{"a": 1}', parse_result: "json", response_style: 0 } }
      ] },
      { h: 33, buttons: [
        { text: "DELETE", w: 50, radius: 14, back_color: 16542032, text_color: 16777215, request: { method: "DELETE", url: "https://httpbin.io/delete", parse_result: "url", response_style: 0 } },
        { text: "PATCH", w: 50, radius: 14, back_color: 4915330, text_color: 16777215, request: { method: "PATCH", url: "https://httpbin.io/patch", body: '{"b": 2}', parse_result: "json", response_style: 0 } }
      ] },
      { h: 34, buttons: [
        { text: "Headers", w: 100, radius: 14, back_color: 32896, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/headers", headers: '{"X-Test": "HTTP-Buttons"}', parse_result: "headers", response_style: 0 } }
      ] }
    ] },
    { title: "② Auth", back_color: 856343, text_color: 16777215, rows: [
      { h: 33, buttons: [
        { text: "Basic", w: 50, radius: 14, back_color: 16776960, text_color: 8421504, request: { method: "GET", url: "https://httpbin.io/basic-auth/user/pass", auth: "Basic", user: "user", pass: "pass", parse_result: "authenticated", response_style: 2 } },
        { text: "Bearer", w: 50, radius: 14, back_color: 558288, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/bearer", auth: "Bearer", token: "demo123", parse_result: "token", response_style: 2 } }
      ] },
      { h: 33, buttons: [
        { text: "Digest", w: 50, radius: 14, back_color: 15631086, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/digest-auth/auth/user/pass", auth: "Digest", user: "user", pass: "pass", parse_result: "authenticated", response_style: 2 } },
        { text: "Digest ?q", w: 50, radius: 14, back_color: 14423100, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/digest-auth/auth/user/pass?ch=1", auth: "Digest", user: "user", pass: "pass", parse_result: "authenticated", response_style: 2 } }
      ] },
      { h: 34, buttons: [
        { text: "Digest 256", w: 50, radius: 14, back_color: 8388736, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/digest-auth/auth/user/pass/SHA-256", auth: "Digest", user: "user", pass: "pass", parse_result: "authenticated", response_style: 2 } },
        { text: "Digest 256?q", w: 50, radius: 14, back_color: 8388736, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/digest-auth/auth/user/pass/SHA-256?ch=1", auth: "Digest", user: "user", pass: "pass", parse_result: "authenticated", response_style: 2 } }
      ] }
    ] },
    { title: "③ Styles", back_color: 856343, text_color: 16777215, rows: [
      { h: 50, buttons: [
        { text: "Sys Toast", w: 50, radius: 14, back_color: 32896, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/uuid", parse_result: "uuid", response_style: 1 } },
        { text: "Custom", w: 50, radius: 14, back_color: 4915330, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/uuid", parse_result: "uuid", response_style: 0 } }
      ] },
      { h: 50, buttons: [
        { text: "Modal", w: 50, radius: 14, back_color: 14423100, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/uuid", parse_result: "uuid", response_style: 2 } },
        { text: "Silent", w: 50, radius: 14, card: !MEM_TRACE, back_color: 8421504, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/status/200", response_style: 3 } }
      ] }
    ] },
    { title: "④ Images", back_color: 856343, text_color: 16777215, rows: [
      { h: 33, buttons: [
        { text: "PNG", w: 50, radius: 14, card: !MEM_TRACE, back_color: 3978097, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/image/png", response_style: 4 } },
        { text: "JPEG", w: 50, radius: 14, back_color: 16542032, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/image/jpeg", response_style: 4 } }
      ] },
      { h: 33, buttons: [
        { text: "Landscape", w: 50, radius: 14, card: !MEM_TRACE, back_color: 558288, text_color: 16777215, request: { method: "GET", url: "https://dummyimage.com/600x200/1e3a5f/ffffff.png", response_style: 4 } },
        { text: "Portrait", w: 50, radius: 14, back_color: 558288, text_color: 16777215, request: { method: "GET", url: "https://dummyimage.com/200x600/1e3a5f/ffffff.png", response_style: 4 } }
      ] },
      { h: 34, buttons: [
        { text: "Not img", w: 50, radius: 14, back_color: 9109504, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/html", response_style: 4 } },
        { text: "📷 Cam ch…", w: 50, radius: 14, back_color: 8388736, text_color: 16777215, input: true, keyboard_type: 1, request: { method: "GET", url: "https://{cam}/snapshot?channel={input}", auth: "Digest", user: "{user}", pass: "{pass}", response_style: 4 } }
      ] }
    ] },
    { title: "⑤ Edge & Input", back_color: 856343, text_color: 16777215, rows: [
      { h: 33, buttons: [
        { text: "500", w: 33, radius: 14, back_color: 9109504, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/status/500", response_style: 0 } },
        // timeout: 5000 exercises the per-button override: /delay/10 always
        // outlasts it, so this fails deterministically with the timeout error.
        { text: "Timeout", w: 33, radius: 14, back_color: 9109504, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/delay/10", timeout: 5000, response_style: 0 } },
        { text: "Redirect", w: 34, radius: 14, back_color: 4915330, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/redirect/1", parse_result: "url", response_style: 0 } }
      ] },
      { h: 33, buttons: [
        { text: "⌨ Body in", w: 50, radius: 14, back_color: 558288, text_color: 16777215, input: true, keyboard_type: 0, request: { method: "POST", url: "https://httpbin.io/anything", body: '{"msg": "{input}"}', parse_result: "json", response_style: 0 } },
        { text: "⌨ Echo", w: 50, radius: 14, card: !MEM_TRACE, back_color: 558288, text_color: 16777215, input: true, keyboard_type: 0, request: { method: "GET", url: "https://httpbin.io/anything/{input}", parse_result: "url", response_style: 0 } }
      ] },
      { h: 34, buttons: [
        { text: "Var: {cam}", w: 100, radius: 14, back_color: 4915330, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/anything/{cam}", parse_result: "url", response_style: 0 } }
      ] }
    ] },
    // Two-step session flow: a preliminary login request yields a token that is
    // extracted from its response and injected into the main request via the
    // {{token}} placeholder. httpbin.io stands in for a real login endpoint —
    // /uuid returns a fresh value; echoing it back through /anything proves it
    // was carried across the two requests.
    { title: "⑥ Session", back_color: 856343, text_color: 16777215, rows: [
      // Flat path: extract "uuid" from the login response, reuse it (ttl 60s).
      { h: 33, buttons: [
        { text: "Flat token", w: 100, radius: 14, back_color: 558288, text_color: 16777215, request: {
          method: "GET", url: "https://httpbin.io/anything/{{token}}", parse_result: "url", response_style: 2,
          session: {
            login: { method: "GET", url: "https://httpbin.io/uuid" },
            extract: { path: "uuid", as: "token", ttl: 60 }
          }
        } }
      ] },
      // Nested path: POST a known object, extract json.session.sid from the echo.
      { h: 33, buttons: [
        { text: "Nested path", w: 100, radius: 14, back_color: 8388736, text_color: 16777215, request: {
          method: "GET", url: "https://httpbin.io/anything/{{sid}}", parse_result: "url", response_style: 2,
          session: {
            login: { method: "POST", url: "https://httpbin.io/anything", body: '{"session":{"sid":"nested-abc123"}}' },
            extract: { path: "json.session.sid", as: "sid", ttl: 60 }
          }
        } }
      ] },
      // logout mode "each": login → main → logout every press (no reuse).
      { h: 34, buttons: [
        { text: "With logout", w: 100, radius: 14, back_color: 4915330, text_color: 16777215, request: {
          method: "GET", url: "https://httpbin.io/anything/{{token}}", parse_result: "url", response_style: 2,
          session: {
            login: { method: "GET", url: "https://httpbin.io/uuid" },
            extract: { path: "uuid", as: "token" },
            logout: { method: "POST", url: "https://httpbin.io/anything", headers: '{"X-Logout":"{{token}}"}', mode: "each" }
          }
        } }
      ] }
    ] },
    // parse_result path expressions, all against the deterministic /json
    // "slideshow" document (slides is a 2-element array): plain index,
    // negative index, [*] fan-out, filter in both the bare and JSONPath
    // spellings, and a bare key exercising the loose deep-search fallback.
    { title: "⑦ Parse", back_color: 856343, text_color: 16777215, rows: [
      { h: 33, buttons: [
        { text: "[0]", w: 50, radius: 14, back_color: 3978097, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/json", parse_result: "slideshow.slides[0].title", response_style: 0 } },
        { text: "[-1]", w: 50, radius: 14, back_color: 558288, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/json", parse_result: "slideshow.slides[-1].title", response_style: 0 } }
      ] },
      { h: 33, buttons: [
        { text: "[*]", w: 50, radius: 14, back_color: 8388736, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/json", parse_result: "slideshow.slides[*].title", response_style: 0 } },
        { text: "[?==]", w: 50, radius: 14, back_color: 16542032, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/json", parse_result: "slideshow.slides[?title==Overview].items", response_style: 0 } }
      ] },
      { h: 34, buttons: [
        { text: "?(@.==)", w: 50, radius: 14, back_color: 14423100, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/json", parse_result: "slideshow.slides[?(@.type=='all')].title", response_style: 0 } },
        { text: "Loose key", w: 50, radius: 14, back_color: 32896, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/json", parse_result: "author", response_style: 0 } }
      ] }
    ] },
    // Async job + polling. httpbin fakes the job flow: /uuid is the "start job"
    // response, the poll echoes the extracted id back — ready on the first
    // attempt, so this exercises the mechanics (extract → {{job}} → until), not
    // the waiting. The second button polls for a field /get never returns,
    // exercising the attempts limit (3 × 2 s → "Poll: not ready…").
    { title: "⑧ Poll", back_color: 856343, text_color: 16777215, rows: [
      { h: 50, buttons: [
        { text: "Poll ok", w: 100, radius: 14, card: !MEM_TRACE, back_color: 558288, text_color: 16777215, request: {
          method: "GET", url: "https://httpbin.io/uuid", parse_result: "url", response_style: 2,
          poll: {
            extract: { path: "uuid", as: "job" },
            url: "https://httpbin.io/anything/{{job}}", every: 2000, max: 5, until: "url"
          }
        } }
      ] },
      { h: 50, buttons: [
        { text: "Poll never", w: 100, radius: 14, back_color: 9109504, text_color: 16777215, request: {
          method: "GET", url: "https://httpbin.io/uuid", response_style: 0,
          poll: { url: "https://httpbin.io/get", every: 2000, max: 3, until: "missing" }
        } }
      ] }
    ] },
    // EXPERIMENT: record on the watch, POST from the phone in every standard
    // way (raw bytes, multipart, base64 JSON) to the echo server, and check
    // what it got (utils/audio-test.js, app-side/audio-test.js). Test mode
    // only: `audio_test` is not part of the config schema
    { title: "⑨ Audio (test)", back_color: 856343, text_color: 16777215, rows: [
      { h: 50, buttons: [
        { text: "🎤 3 s", w: 50, radius: 14, back_color: 14423100, text_color: 16777215, audio_test: { seconds: 3 }, request: { method: "POST", url: "https://httpbin.io/anything", response_style: 2 } },
        { text: "🎤 10 s", w: 50, radius: 14, back_color: 9109504, text_color: 16777215, audio_test: { seconds: 10 }, request: { method: "POST", url: "https://httpbin.io/anything", response_style: 2 } }
      ] },
      { h: 50, buttons: [
        { text: "🎤 30 s", w: 50, radius: 14, back_color: 8388736, text_color: 16777215, audio_test: { seconds: 30 }, request: { method: "POST", url: "https://httpbin.io/anything", response_style: 2 } },
        { text: "🔊 Last rec", w: 50, radius: 14, back_color: 3978097, text_color: 16777215, audio_last: true, request: { method: "GET", url: "", response_style: 3 } }
      ] }
    ] },
    // EXPERIMENT: an audio file from an HTTP call, played on the watch. Down
    // the image path (one file at a time), not converted: request.audio_play
    // (utils/audio-play.js). The files are this repo's test-audio/ (tones
    // made for the test), at the bitrates and sample rates to try
    { title: "⑩ Play (test)", back_color: 856343, text_color: 16777215, rows: [
      { h: 33, buttons: [
        { text: "🔊 32k 16kHz", w: 50, radius: 14, back_color: 558288, text_color: 16777215, request: { method: "GET", url: TEST_AUDIO + "chime-32k-mono-16khz.mp3", response_style: 4, audio_play: true } },
        { text: "🔊 64k 22kHz", w: 50, radius: 14, back_color: 558288, text_color: 16777215, request: { method: "GET", url: TEST_AUDIO + "chime-64k-mono-22khz.mp3", response_style: 4, audio_play: true } }
      ] },
      { h: 33, buttons: [
        { text: "🔊 128k st.", w: 50, radius: 14, back_color: 3978097, text_color: 16777215, request: { method: "GET", url: TEST_AUDIO + "chime-128k-stereo-44khz.mp3", response_style: 4, audio_play: true } },
        { text: "🔊 320k st.", w: 50, radius: 14, back_color: 3978097, text_color: 16777215, request: { method: "GET", url: TEST_AUDIO + "chime-320k-stereo-44khz.mp3", response_style: 4, audio_play: true } }
      ] },
      { h: 34, buttons: [
        { text: "🔊 20 s", w: 50, radius: 14, back_color: 8388736, text_color: 16777215, request: { method: "GET", url: TEST_AUDIO + "melody-20s-64k-mono-22khz.mp3", response_style: 4, audio_play: true } },
        { text: "Not audio", w: 50, radius: 14, back_color: 9109504, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/html", response_style: 4, audio_play: true } }
      ] }
    ] },
    // Recording and playing as a user sets them up in the settings
    // (request.audio, PLAY_AUDIO): the button's own request, its answer through
    // parse_result. httpbin.io echoes what it got: the size of the multipart
    // body, the raw body's type, a field of the JSON body
    { title: "⑪ Audio buttons", back_color: 856343, text_color: 16777215, rows: [
      { h: 33, buttons: [
        { text: "🎤 multipart", w: 50, radius: 14, back_color: 14423100, text_color: 16777215, request: { method: "POST", url: "https://httpbin.io/anything", audio: { seconds: 10, send_as: "multipart", field: "file" }, parse_result: "headers.Content-Length[0]", response_style: 2 } },
        { text: "🎤 raw", w: 50, radius: 14, back_color: 14423100, text_color: 16777215, request: { method: "POST", url: "https://httpbin.io/anything", audio: { seconds: 10, send_as: "raw" }, parse_result: "headers.Content-Type[0]", response_style: 2 } }
      ] },
      { h: 33, buttons: [
        { text: "🎤 JSON", w: 50, radius: 14, back_color: 8388736, text_color: 16777215, request: { method: "POST", url: "https://httpbin.io/anything", body: '{"audio":"{audio}","lang":"it"}', audio: { seconds: 10, send_as: "json" }, parse_result: "json.lang", response_style: 2 } },
        { text: "🎤 Bearer", w: 50, radius: 14, back_color: 8388736, text_color: 16777215, request: { method: "POST", url: "https://httpbin.io/bearer", auth: "Bearer", token: "demo123", audio: { seconds: 5, send_as: "raw" }, parse_result: "authenticated", response_style: 2 } }
      ] },
      { h: 34, buttons: [
        { text: "🔊 Play audio", w: 100, radius: 14, back_color: 558288, text_color: 16777215, request: { method: "GET", url: TEST_AUDIO + "chime-64k-mono-22khz.mp3", response_style: 5 } }
      ] }
    ] },
    // TEMPORARY (memory test, 2026-12-03, config.js MEM_TRACE): fast, slow, two
    // errors, an image, a recording; on the card in place of the six usual
    // ones while MEM_TRACE is on. Out once the test is done
    { title: "⑫ Memory test", back_color: 856343, text_color: 16777215, rows: [
      { h: 33, buttons: [
        { text: "⚡ Fast", w: 50, radius: 14, card: MEM_TRACE, back_color: 3978097, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/uuid", parse_result: "uuid", response_style: 0 } },
        { text: "🐢 Slow 5 s", w: 50, radius: 14, card: MEM_TRACE, back_color: 558288, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/delay/5", parse_result: "url", response_style: 0 } }
      ] },
      { h: 33, buttons: [
        { text: "❌ Error 500", w: 50, radius: 14, card: MEM_TRACE, back_color: 9109504, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/status/500", response_style: 0 } },
        { text: "❌ No host", w: 50, radius: 14, card: MEM_TRACE, back_color: 9109504, text_color: 16777215, request: { method: "GET", url: "https://no-such-host.invalid/", response_style: 0 } }
      ] },
      { h: 34, buttons: [
        { text: "📷 Image", w: 50, radius: 14, card: MEM_TRACE, back_color: 8388736, text_color: 16777215, request: { method: "GET", url: "https://httpbin.io/image/png", response_style: 4 } },
        { text: "🎤 Rec & send", w: 50, radius: 14, card: MEM_TRACE, back_color: 14423100, text_color: 16777215, request: { method: "POST", url: "https://httpbin.io/anything", audio: { seconds: 5, send_as: "raw" }, parse_result: "headers.Content-Type[0]", response_style: 2 } }
      ] }
    ] }
  ]
};

// Keyboard types for input buttons
export const KB_TYPE_CHAR = 0;     // text (abc/ABC/symbols, switchable at runtime)
export const KB_TYPE_NUMERIC = 1;  // 123

// HTTP fetch timeout (ms) applied to every request fired from the watch and to
// the SHOW_IMAGE download on the phone side. Overridable globally
// (data.timeout) and per button (request.timeout), clamped to [MIN, MAX].
// MAX matches zml's 60 s watch↔phone RPC window: each RPC gets RPC_MARGIN of
// extra headroom above the fetch timeout so the fetch — whose error carries the
// clear "timeout in N ms" cause — always fires first, not the messaging layer.
export const DEFAULT_REQUEST_TIMEOUT_MS = 10000;
export const MIN_REQUEST_TIMEOUT_MS = 1000;
export const MAX_REQUEST_TIMEOUT_MS = 60000;
export const REQUEST_TIMEOUT_RPC_MARGIN_MS = 5000;

// Longest result text shown on the watch (characters, then "…"). The custom
// toast shows 7 rows; a longer text only costs memory in the TEXT widget and
// its layout. The full size is in the log line of the press.
export const RESULT_TEXT_MAX = 1024;

// The animation of a button while its request runs (config `loading_style`,
// utils/button-loader.js)
export const LOADING_STYLE_BORDER = 'border';  // dots running round the border
export const LOADING_STYLE_PULSE = 'pulse';    // the border breathing (default)
export const LOADING_STYLE_CORNER = 'corner';  // the spinner in the top-right corner

// Presses waiting behind a running one, per button: later taps queue (none
// lost) instead of piling up requests in flight (~10 KB each on the device)
export const MAX_WAITING_PRESSES = 10;

export const BTN_RADIUS = 12;
export const BTN_PADDING = 12;
export const ROW_PADDING = 12;


export const COLOR_WHITE = 0xffffff;
export const COLOR_BLACK = 0x000000;
export const COLOR_ORANGE = 0xFFA500;
export const COLOR_ORANGE2 = 0xfc6950;
export const COLOR_RED = 0x8B0000;
export const COLOR_GREEN = 0x3cb371;
export const COLOR_BLUE = 0x0884d0;
export const COLOR_YELLOW = 0xFFFF00;
export const COLOR_INDIGO = 0x4B0082;
export const COLOR_VIOLET = 0xEE82EE;
export const COLOR_GRAY = 0x808080;
export const COLOR_GRAY_TOAST = 0x626262;

export const COLOR_DARK_RED = 0x8B0000;
// A true red for the settings palette: COLOR_RED is the same dark red (the
// watch draws error toasts with it), so the palette had two identical swatches
// and no red
export const COLOR_BRIGHT_RED = 0xFF0000;
export const COLOR_CRIMSON = 0xDC143C;
export const COLOR_PINK = 0xFFC0CB;
export const COLOR_HOT_PINK = 0xFF69B4;
export const COLOR_DARK_ORANGE = 0xFF8C00;
export const COLOR_CORAL = 0xFF7F50;
export const COLOR_TOMATO = 0xFF6347;
export const COLOR_GOLD = 0xFFD700;
export const COLOR_KHAKI = 0xF0E68C;
export const COLOR_DARK_GREEN = 0x006400;
export const COLOR_LIME = 0x00FF00;
export const COLOR_OLIVE = 0x808000;
export const COLOR_TEAL = 0x008080;
export const COLOR_MINT = 0x98FF98;
export const COLOR_NAVY = 0x000080;
export const COLOR_SKY_BLUE = 0x87CEEB;
export const COLOR_CYAN = 0x00FFFF;
export const COLOR_TURQUOISE = 0x40E0D0;
export const COLOR_PURPLE = 0x800080;
export const COLOR_MAGENTA = 0xFF00FF;
export const COLOR_LAVENDER = 0xE6E6FA;
export const COLOR_BROWN = 0xA52A2A;
export const COLOR_TAN = 0xD2B48C;
export const COLOR_BEIGE = 0xF5F5DC;
export const COLOR_LIGHT_GRAY = 0xD3D3D3;
export const COLOR_DARK_GRAY = 0xA9A9A9;
export const COLOR_SILVER = 0xC0C0C0;

export const CUSTOM_TOAST = 0
export const SYSTEM_TOAST = 1
export const SYSTEM_MODAL = 2
export const NO_NOTIFICATION = 3
export const SHOW_IMAGE = 4 // GET an image (PNG/JPEG/…), convert it on the phone side, push it to the watch and show it fullscreen
// GET an audio file (MP3), push it to the watch as it is and play it (page/run)
export const PLAY_AUDIO = 5

// request.audio: record on the watch before sending, the recording (as an Ogg
// Opus file) in the body. send_as: 'multipart' (the file in the form field
// `field`), 'raw' (the body is the file, audio/ogg) or 'json' (the button's
// body with {audio} replaced by the file in base64)
export const AUDIO_SEND_AS = ['multipart', 'raw', 'json']
export const AUDIO_DEFAULT = { seconds: 15, send_as: 'multipart', field: 'file' }
export const AUDIO_SECONDS = [5, 10, 15, 30]
// A button that records (request.audio) or plays (PLAY_AUDIO, or the test
// suite's flags): it runs on page/run, its own screen
export const isAudioButton = (b) => !!b && !b.spacer && !!(b.audio_test || b.audio_last ||
  (b.request && (b.request.audio || b.request.audio_play || Number(b.request.response_style) === PLAY_AUDIO)))

/** HELPERS */

/**
 * Multiplies/Divides each component (red, green, blue) of a hexadecimal color by a multiplier.
 * @param {number} hex_color - The hexadecimal color to multiply.
 * @param {number} multiplier - The multiplier/divider. [example 1]: 1.3 = +30% [example 2]: 0.7 = -30%.
 * @return {string} The resulting hexadecimal color after multiplication.
 */
export function multiplyHexColor(hex_color, multiplier) {
  hex_color = Math.floor(hex_color).toString(16).padStart(6, "0"); // @fix 1.0.6

  let r = parseInt(hex_color.substring(0, 2), 16);
  let g = parseInt(hex_color.substring(2, 4), 16);
  let b = parseInt(hex_color.substring(4, 6), 16);

  r = Math.min(Math.round(r * multiplier), 255);
  g = Math.min(Math.round(g * multiplier), 255);
  b = Math.min(Math.round(b * multiplier), 255);

  const result = "0x" + ((r << 16) | (g << 8) | b).toString(16).padStart(6, "0");
  return result;
}

/**
 * Adjusts the brightness of a hexadecimal color based on a multiplier.
 * If any color component (red, green, blue) is at its maximum value (255) and the multiplier is greater than 1, the color is made dimmer by dividing it by the multiplier.
 * Otherwise, the color is made brighter by multiplying it by the multiplier.
 * @param {number} hex_color - The hexadecimal color to adjust. This should be a number that will be converted to a hexadecimal string.
 * @param {number} multiplier - The factor by which to adjust the brightness of the color. If greater than 1, the color will be made brighter, unless any color component is already at its maximum value. If less than 1, the color will be made dimmer.
 * @return {string} The resulting hexadecimal color after adjustment.
 */
export function btnPressColor(hex_color, multiplier) { // @add 1.0.6
  hex_color = Math.floor(hex_color).toString(16).padStart(6, "0");

  let r = parseInt(hex_color.substring(0, 2), 16);
  let g = parseInt(hex_color.substring(2, 4), 16);
  let b = parseInt(hex_color.substring(4, 6), 16);

  // check if any of the color components are at their maximum value
  if (r === 255 || g === 255 || b === 255) {
    // and if so + the multiplier is greater than 1, divide the color
    if (multiplier > 1) {
      return multiplyHexColor("0x" + hex_color, 1 / multiplier); // inverse
    }
  }
  // otherwise usual multiplication
  return multiplyHexColor("0x" + hex_color, multiplier);
}