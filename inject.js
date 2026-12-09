// Runs inside the CUE page. Copies the attendance responses CUE receives to content.js,
// and can ask CUE's attendance service for fresh numbers using the session CUE already has.
// The sign-in token stays inside this page: it is never stored or sent anywhere else.
(() => {
  if (window.__cueGrab) return;
  window.__cueGrab = true;
  const API = 'https://espro.christuniversity.in:84/Protected/';
  const ATT = API + 'ClassRoomAttendanceServices/Student/StudentAttendance/';
  const base = window.fetch.bind(window);
  let auth = '', lastAuto = 0, busy = false;
  const send = (m) => { try { window.postMessage({ __cueGrab: 1, ...m }, location.origin); } catch (e) {} };
  const authOf = (h) => {
    try {
      if (!h) return '';
      if (typeof h.get === 'function') return h.get('authorization') || '';
      for (const k in h) if (/^authorization$/i.test(k)) return h[k];
    } catch (e) {}
    return '';
  };
  const pass = (url, status, text) => {
    if (String(url).startsWith(API) && text && text.length < 3e6) send({ kind: 'json', url: String(url), status, text });
  };

  window.fetch = async function (input, init) {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input && input.url;
    const a = authOf(init && init.headers) || (input && input.headers ? authOf(input.headers) : '');
    if (a && String(url).startsWith(API)) {
      const first = !auth;
      auth = a;
      if (first || Date.now() - lastAuto > 120000) { lastAuto = Date.now(); setTimeout(() => refresh('auto'), 800); }
    }
    const res = await base(input, init);
    try { if (String(url).startsWith(API)) res.clone().text().then((t) => pass(url, res.status, t)).catch(() => {}); } catch (e) {}
    return res;
  };

  const post = async (path, q, body) => {
    const r = await base(ATT + path + (q ? '?' + new URLSearchParams(q) : ''), {
      method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth }, body: body ? JSON.stringify(body) : '{}'
    });
    const t = await r.text();
    pass(r.url, r.status, t);
    if (!r.ok) throw new Error(r.status === 401 ? 'signed-out' : 'HTTP ' + r.status);
    return JSON.parse(t);
  };

  async function refresh(why) {
    if (busy) return;
    if (!auth) { send({ kind: 'status', state: 'no-session' }); return; }
    busy = true;
    send({ kind: 'status', state: 'refreshing', why });
    try {
      const sems = await post('getStudentSemesters');
      const cur = (Array.isArray(sems) && (sems.find((s) => s.isCurrent) || sems[0])) || null;
      if (!cur) throw new Error('no semester');
      const q = { sessionId: cur.sessionId, studentDurationDetailId: cur.studentDurationDetailId };
      await Promise.all([post('getCourseWiseAttendance', q), post('getAttendanceCount', q), post('getLastSinkDateTime', q),
        // which days actually have attendance marked, so "counts as of" is the last marked day
        post('getPerDayAttendanceCount', null, { ...q, startDate: '', endDate: '', filterType: 'ALL' }).catch(() => {})]);
      // class and section (e.g. "6BBA B BYC"), used to pick the timetable; optional
      try {
        const r = await base(API + 'ClassTimetableServices/Student/StudentTimeTable/getStudentClass', {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: auth }, body: '{}' });
        pass(r.url, r.status, await r.text());
      } catch (e) {}
      send({ kind: 'status', state: 'ok', why });
    } catch (e) {
      send({ kind: 'status', state: 'error', msg: String(e && e.message || e) });
    } finally { busy = false; }
  }

  window.addEventListener('message', (e) => {
    if (e.source === window && e.data && e.data.__cueGrabCmd === 'refresh') refresh('button');
  });
})();
