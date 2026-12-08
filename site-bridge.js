// Runs only on the board website (GitHub Pages). Hands it the live numbers this
// extension has stored, and passes its Refresh button on. Nothing else is shared.
(() => {
  document.documentElement.dataset.cueExt = '1';
  const KEYS = ['attendance', 'cueSync', 'status', 'overall', 'cueClass', 'lastMarked'];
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
      chrome.runtime.sendMessage({ type: 'cue-refresh' }, (r) =>
        window.postMessage({ __cueReply: m.id, msg: (r && r.msg) || 'Asked CUE for fresh numbers.' }, location.origin));
  });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sendAll); else sendAll();
})();
