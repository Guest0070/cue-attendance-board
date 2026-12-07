importScripts('refresh.js');
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg && msg.type === 'cue-refresh') {
    cueRefresh().then((m) => reply({ msg: m }), () => reply({ msg: 'Couldn’t reach CUE.' }));
    return true;
  }
});
