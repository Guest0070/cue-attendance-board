// Runs only on the board website (GitHub Pages). Hands it the live numbers this
// extension has stored, keeps the saved board the same in the website and the extension,
// and passes its Refresh button on. Nothing leaves this browser.
(() => {
  document.documentElement.dataset.cueExt = '1';
  const KEYS = ['attendance', 'cueSync', 'status', 'overall', 'cueClass', 'cueClassReg', 'lastMarked', 'lastMarkedAt', 'lastMarkedReg'];
  const post = (data) => window.postMessage({ __cueLive: 1, data }, location.origin);
  const postBoard = (b) => { if (b && b.v === 2) window.postMessage({ __cueBoard: 1, board: b }, location.origin); };
  const sendAll = () => chrome.storage.local.get([...KEYS, 'board'], (d) => { const { board, ...live } = d; post(live); postBoard(board); });
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    const o = {}; let hit = false;
    for (const k of KEYS) if (ch[k]) { o[k] = ch[k].newValue; hit = true; }
    if (hit) post(o);
    if (ch.board && ch.board.newValue) postBoard(ch.board.newValue);
  });
  window.addEventListener('message', (e) => {
    const m = e.data;
    if (e.source !== window || !m || !m.__cueCmd) return;
    if (m.__cueCmd === 'get') sendAll();
    else if (m.__cueCmd === 'saveBoard') {
      const b = m.board;
      // only a newer board replaces the stored one
      if (b && b.v === 2 && Array.isArray(b.profiles)) chrome.storage.local.get('board', (d) => {
        if (!d.board || (+b.savedAt || 0) > (+d.board.savedAt || 0)) chrome.storage.local.set({ board: b });
      });
    }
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
