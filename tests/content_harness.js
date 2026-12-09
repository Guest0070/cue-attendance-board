// Runs content.js with a stand-in chrome.storage and page, feeds it one CUE response, prints storage.
const fs = require('fs'), vm = require('vm');
const [, , file, ep, body, session] = process.argv;
const store = {};
const listeners = [];
const chrome = { storage: { local: {
  get(k, cb) { const o = typeof k === 'object' && !Array.isArray(k) ? { ...k } : {}; for (const x in store) o[x] = store[x]; cb(o); },
  set(o) { Object.assign(store, o); }, remove(ks) { for (const k of [].concat(ks)) delete store[k]; } } },
  runtime: { onMessage: { addListener() {} } } };
const window = { addEventListener: (t, f) => listeners.push(f) };
const ctx = { chrome, window, location: { hostname: 'x', origin: 'https://cue' }, setInterval() {},
  sessionStorage: { getItem: () => session || null }, console };
vm.runInNewContext(fs.readFileSync(file, 'utf8'), ctx);
for (const f of listeners) f({ source: window, data: { __cueGrab: 1, kind: 'json', url: 'https://x/' + ep, status: 200, text: body } });
setTimeout(() => console.log(JSON.stringify(store)), 20);
