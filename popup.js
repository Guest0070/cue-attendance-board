const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const P = (v) => (isFinite(v) ? (v * 100).toFixed(2) + '%' : '—');
const ago = (t) => { const s = Math.round((Date.now() - t) / 1000); return s < 60 ? 'just now' : s < 3600 ? Math.round(s / 60) + ' min ago' : s < 86400 ? Math.round(s / 3600) + ' h ago' : new Date(t).toLocaleString(); };
const when = (t) => new Date(t).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const cls = (v, x) => (!isFinite(v) ? '' : v < x - 1e-9 ? 'red' : v < x + 0.02 ? 'amb' : 'ok');
let D = {};

const calc = (a, c, x) => ({
  now: c ? a / c : NaN,
  bunk: c && a / c >= x ? Math.floor(a / x - c + 1e-9) : 0,
  need: c && a / c < x ? Math.ceil((x * c - a) / (1 - x) - 1e-9) : 0
});

function statusLine() {
  const s = D.status;
  if (!s || Date.now() - s.at > 120000) return '';
  if (s.state === 'refreshing') return 'Fetching from CUE…';
  if (s.state === 'no-session') return 'CUE is open but hasn’t loaded anything yet. Click around in CUE once, then refresh.';
  if (s.state === 'error') return /signed-out|401/.test(s.msg) ? 'CUE signed you out. Sign in again, then refresh.' : 'CUE didn’t answer (' + s.msg + '). It may be down for maintenance.';
  return '';
}

// the target of the board profile linked to CUE, so popup and board agree
const linked = () => (D.board && Array.isArray(D.board.profiles) ? D.board.profiles.find((p) => p && p.cue) : null);
const target = () => +(linked() || {}).target || D.target || 75;
function render() {
  const x = target() / 100, A = D.attendance;
  $('#tgt').value = target();
  const st = statusLine();
  if (!A || !A.rows?.length) {
    $('#meta').textContent = st || 'Nothing fetched yet';
    $('#att').innerHTML = `<div class="empty"><b>Sign in to CUE, then press Refresh now.</b><br>Any CUE page works. The extension asks CUE for your attendance using the session you’re already signed in with.</div>`;
  } else {
    let a = 0, c = 0;
    A.rows.forEach((r) => { a += r.att; c += r.cond; });
    // CUE's own overall figure is the official one; use it when it's there
    if (D.overall && D.overall.held != null) { a = +D.overall.present; c = +D.overall.held; }
    const O = calc(a, c, x);
    $('#meta').textContent = st || `${D.semester ? D.semester + ' · ' : ''}fetched ${ago(A.at)}${D.cueSync ? ' · CUE last synced ' + when(D.cueSync) : ''}`;
    $('#att').innerHTML = `<div class="hero"><div><div class="lbl">Overall</div><div class="big ${cls(O.now, x)}">${isFinite(O.now) ? (O.now * 100).toFixed(2) + '<small>%</small>' : '—'}</div><div class="lbl">${a} attended of ${c} held</div></div>
      <div class="fact"><b class="${O.now >= x && O.bunk ? '' : 'red'}">${O.now >= x ? O.bunk : O.need}</b><span>${O.now >= x ? 'classes you can bunk in a row' : 'classes to attend in a row to reach ' + (x * 100) + '%'}</span></div></div>
      <h2>By subject</h2><table><thead><tr><th>Subject</th><th>Att/Held</th><th>Now</th><th>Bunk now</th><th>Need</th></tr></thead><tbody>
      ${A.rows.map((r) => { const s = calc(r.att, r.cond, x); return `<tr><td>${esc(r.name)}${r.type !== 'Theory' ? ` <span class="lbl">(${esc(r.type)})</span>` : ''}</td><td>${r.att}/${r.cond}</td><td class="${cls(s.now, x)}">${P(s.now)}</td><td>${s.bunk}</td><td>${s.need || '—'}</td></tr>`; }).join('')}
      </tbody></table>`;
  }
  // latest marked day from CUE's daily log, if the attendance page was opened
  const days = Object.values(D.days || {});
  if (days.length) {
    const dates = [...new Set(days.map((d) => d.d))].sort().slice(-2).reverse();
    $('#recent').innerHTML = `<h2>Latest marked classes</h2>` + dates.map((dt) => {
      const l = days.filter((d) => d.d === dt).sort((a, b) => String(a.t || '').localeCompare(String(b.t || '')));
      return `<div class="lbl" style="margin-top:6px">${esc(new Date(dt + 'T00:00').toLocaleDateString([], { weekday: 'short', day: 'numeric', month: 'short' }))}</div>` +
        l.map((d) => `<div><span class="pa ${d.s === 'P' ? 'P' : 'A'}">${esc(d.s)}</span>${esc(d.t)} ${esc(d.n)}</div>`).join('');
    }).join('') + '<p class="lbl">Updates when you open CUE’s attendance page.</p>';
  } else $('#recent').innerHTML = '';
  const f = D.profile || {};
  const ents = Object.entries(f).filter(([, v]) => v);
  $('#prof').innerHTML = ents.length
    ? `<dl>${ents.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
    : '<p class="lbl">Appears once CUE has been opened.</p>';
  $('#log').innerHTML = (D.log || []).map((l) => `${esc(new Date(l.at).toLocaleTimeString())} ${esc(l.status)} ${esc(l.ep)}`).join('<br>') || 'Nothing seen yet.';
}

function load() { chrome.storage.local.get(null, (d) => { D = d; render(); }); }
// a refresh writes several keys at once: read storage once for the batch
let loadT = 0;
chrome.storage.onChanged.addListener(() => { clearTimeout(loadT); loadT = setTimeout(load, 80); });
load();

const flash = (t) => { $('#msg').textContent = t; clearTimeout(flash.t); flash.t = setTimeout(() => ($('#msg').textContent = ''), 5000); };
const copy = (t, ok) => navigator.clipboard.writeText(t).then(() => flash(ok), () => flash('Copy was blocked.'));

$('#tgt').addEventListener('change', (e) => {
  const v = +e.target.value;
  if (!(v > 0 && v < 100)) return;
  chrome.storage.local.get(['board'], ({ board }) => {
    const p = board && Array.isArray(board.profiles) && board.profiles.find((q) => q && q.cue);
    if (p) { p.target = v; board.savedAt = Date.now(); chrome.storage.local.set({ board, target: v }); } else chrome.storage.local.set({ target: v });
  });
});

$('#refresh').addEventListener('click', async () => flash(await cueRefresh()));
$('#board').addEventListener('click', () => chrome.tabs.create({ url: 'https://guest0070.github.io/cue-attendance-board/' }));

$('#copyJson').addEventListener('click', () => copy(JSON.stringify({ attendance: D.attendance || null, overall: D.overall || null, profile: D.profile || null }, null, 2), 'Copied as JSON.'));
$('#copyLog').addEventListener('click', () => copy((D.log || []).map((l) => `${new Date(l.at).toISOString()} ${l.status} ${l.ep}`).join('\n'), 'List copied.'));
// clears what was fetched from CUE; the board (profiles, timetables, plans) is kept
const CUE_KEYS = ['attendance', 'overall', 'log', 'days', 'profile', 'status', 'cueSync', 'lastMarked', 'lastMarkedAt', 'lastMarkedReg', 'cueClass', 'cueClassReg', 'semester'];
let clearArmed = 0;
$('#clear').addEventListener('click', (e) => {
  if (Date.now() - clearArmed > 4000) { clearArmed = Date.now(); e.target.textContent = 'Click again to clear'; setTimeout(() => (e.target.textContent = 'Clear saved data'), 4000); return; }
  clearArmed = 0; e.target.textContent = 'Clear saved data';
  chrome.storage.local.remove(CUE_KEYS, () => flash('Cleared the CUE data. Your board is kept.'));
});
