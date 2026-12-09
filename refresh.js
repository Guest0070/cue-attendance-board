// Shared by the popup and the board: ask an open CUE tab to fetch fresh numbers,
// or open CUE in the background so it fetches as soon as it loads.
const CUE_URL = 'https://cue.christuniversity.in/';
async function cueRefresh() {
  const tabs = await chrome.tabs.query({ url: CUE_URL + '*' });
  // a CUE tab still loading has no url yet, only pendingUrl; don't open a second one
  const loading = (await chrome.tabs.query({})).some((t) => !t.url && String(t.pendingUrl || '').startsWith(CUE_URL));
  if (!tabs.length && (loading || Date.now() - (cueRefresh.opened || 0) < 15000)) return 'CUE is opening in a background tab. The numbers arrive once it has loaded.';
  if (!tabs.length) {
    cueRefresh.opened = Date.now();
    await chrome.tabs.create({ url: CUE_URL + 'main/home', active: false });
    return 'Opened CUE in a background tab. If you’re signed in there, the numbers arrive in a few seconds; if not, sign in.';
  }
  for (const t of tabs) {
    try { await chrome.tabs.sendMessage(t.id, { refresh: 1 }); return 'Asking CUE for fresh numbers…'; } catch (e) {}
  }
  return 'Reload your CUE tab once (it was open before the extension was installed), then refresh.';
}
