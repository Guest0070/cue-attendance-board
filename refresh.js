// Shared by the popup and the board: ask an open CUE tab to fetch fresh numbers,
// or open CUE in the background so it fetches as soon as it loads.
const CUE_URL = 'https://cue.christuniversity.in/';
async function cueRefresh() {
  const tabs = await chrome.tabs.query({ url: CUE_URL + '*' });
  if (!tabs.length) {
    await chrome.tabs.create({ url: CUE_URL + 'main/home', active: false });
    return 'Opened CUE in a background tab. If you’re signed in there, the numbers arrive in a few seconds; if not, sign in.';
  }
  for (const t of tabs) {
    try { await chrome.tabs.sendMessage(t.id, { refresh: 1 }); return 'Asking CUE for fresh numbers…'; } catch (e) {}
  }
  return 'Reload your CUE tab once (it was open before the extension was installed), then refresh.';
}
