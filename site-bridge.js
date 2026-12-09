// Runs only on the board website (GitHub Pages). Hands it the live numbers this
// extension has stored, and passes its Refresh button on. Nothing else is shared.
(() => {
  document.documentElement.dataset.cueExt = '1';
  const KEYS = ['attendance', 'cueSync', 'status', 'overall', 'cueClass', 'cueClassReg', 'lastMarked', 'lastMarkedAt', 'lastMarkedReg'];
  const post = (data) => window.postMessage({ __cueLive: 1, data }, location.origin);
  const sendAll = () => chrome.storage.local.get(KEYS, post);
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    const o = {}; let hit = false;
    for (const k of KEYS) if (ch[k]) { o[k] = ch[k].newValue; hit = true; }
    if (hit) post(o);
  });
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (e.source !== window || !m || !m.__cueCmd) return;
    if (m.__cueCmd === 'get') sendAll();
    else if (m.__cueCmd === 'refresh')
      try {
        chrome.runtime.sendMessage({ type: 'cue-refresh' }, (r) => {
          const err = chrome.runtime.lastError;
          window.postMessage({ __cueReply: m.id, msg: err ? 'The extension was updated or reloaded. Reload this page, then refresh.' : (r && r.msg) || 'Asked CUE for fresh numbers.' }, location.origin);
        });
      } catch (x) {
        window.postMessage({ __cueReply: m.id, msg: 'The extension was updated or reloaded. Reload this page, then refresh.' }, location.origin);
      }
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sendAll); else sendAll();
})();
