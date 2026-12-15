// Takes what inject.js passes on, keeps attendance and basic profile details
// in the extension's own storage on this computer, and relays the popup's Refresh button.
(() => {
  const store = chrome.storage.local;
  const name = (u) => String(u).split('?')[0].split('/').pop();
  // a CUE date as YYYY-MM-DD in local time: "2026-12-09", "2026-12-09T00:00:00", a timestamp or [y, m, d]
  const dayOf = (v) => {
    if (Array.isArray(v) && v.length >= 3) return `${v[0]}-${String(v[1]).padStart(2, '0')}-${String(v[2]).padStart(2, '0')}`;
    const s = String(v);
    if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?)?$/.test(s)) return s.slice(0, 10);
    const t = new Date(typeof v === 'number' ? v : s);
    if (isNaN(t)) return '';
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  };
  const typeOf = (t, n) => /prac|lab/i.test(t || '') ? 'Practical' : /extra/i.test(t || n || '') ? 'Extra Curricular' : 'Theory';

  // who is signed in to this CUE tab right now, read when the numbers arrive so they can't be
  // filed under someone who signed in earlier
  const who = () => {
    try {
      const root = JSON.parse(sessionStorage.getItem('persist:root') || 'null');
      const s = root && root.student && JSON.parse(root.student)?.student?.student;
      return s && s.registerNo ? { reg: String(s.registerNo), name: String(s.studentName || '') } : {};
    } catch (e) { return {}; }
  };

  function onJson(url, status, text) {
    let j; try { j = JSON.parse(text); } catch (e) { return; }
    const ep = name(url), at = Date.now();
    store.get({ log: [] }, ({ log }) => {
      log.unshift({ at, ep, status });
      store.set({ log: log.slice(0, 30) });
    });
    if (status !== 200) return;

    if (ep === 'getCourseWiseAttendance' && Array.isArray(j)) {
      const rows = [];
      for (const c of j) {
        if (!c || typeof c !== 'object') continue;
        const types = Array.isArray(c.courseTypeDetails) ? c.courseTypeDetails : [];
        const first = rows.length, tl = types.filter((t) => t && typeof t === 'object');
        // a course marked as Theory and Practical counts as one subject, as CUE totals it
        if (tl.length > 1)
          rows.push({ name: c.courseName, code: c.courseCode || '', type: [...new Set(tl.map((t) => typeOf(t.attendanceType)))].join(' + '),
            att: c.totalHoursAttended != null ? +c.totalHoursAttended || 0 : tl.reduce((n, t) => n + (+t.subjectClassesAttended || 0), 0),
            cond: c.totalHoursScheduled != null ? +c.totalHoursScheduled || 0 : tl.reduce((n, t) => n + (+t.subjectClassesHeld || 0), 0) });
        else if (tl.length) for (const t of tl)
          rows.push({ name: c.courseName, code: c.courseCode || '', type: typeOf(t.attendanceType), att: +t.subjectClassesAttended || 0, cond: +t.subjectClassesHeld || 0 });
        else
          rows.push({ name: c.courseName, code: c.courseCode || '', type: typeOf('', c.courseName), att: +c.totalHoursAttended || 0, cond: +c.totalHoursScheduled || 0 });
        // co-curricular hours always count. CUE's percentage includes them ("With Co-curricular"); its
        // attended hours may not, so they are added when the attended hours alone don't give that percentage
        const co = +c.cocurricularHours || 0;
        if (co > 0 && rows.length > first) {
          const held = +c.totalHoursScheduled || 0, got = +c.totalHoursAttended || 0, pct = +c.totalPercentage;
          const has = !held || !isFinite(pct) || Math.abs(got / held * 100 - pct) < 0.6;
          const r = rows.slice(first).find((r) => r.type === 'Theory') || rows[first];
          r.co = co;
          if (!has) r.att = Math.min(r.cond, r.att + co);
        }
      }
      if (rows.length) store.set({ attendance: { rows, at, ...who() } });
    } else if (ep === 'getAttendanceCount' && j && j.scheduledHours != null) {
      store.set({ overall: { present: j.presentCount, held: j.scheduledHours, pct: j.overallPercentage, co: +j.cocurricularCount || 0, medical: +j.medicalLeaveCount || 0, at } });
    } else if (ep === 'getLastSinkDateTime' && j && Array.isArray(j.lastSinkDate)) {
      const [y, mo, d, h = 0, mi = 0] = j.lastSinkDate;
      store.set({ cueSync: new Date(y, mo - 1, d, h, mi).getTime() });
    } else if (ep === 'getPerDayAttendanceCount' && Array.isArray(j)) {
      const marked = j.filter((d) => d && d.date && ((+d.presentCount || 0) + (+d.absentCount || 0) + (+d.cocurricularCount || 0) + (+d.medicalLeaveCount || 0)) > 0)
        .map((d) => dayOf(d.date)).filter(Boolean).sort();
      // stamped with this fetch, so the board can tell an old value from a fresh one
      if (marked.length) store.set({ lastMarked: marked[marked.length - 1], lastMarkedAt: at, lastMarkedReg: who().reg || '' });
      else store.remove(['lastMarked', 'lastMarkedAt', 'lastMarkedReg']);
    } else if (ep === 'getStudentSemesters' && Array.isArray(j)) {
      const cur = j.find((s) => s && s.isCurrent) || j[0];
      if (cur) store.set({ semester: cur.sessionName });
    } else if (ep === 'getPerDayAttendanceDetails' && Array.isArray(j)) {
      store.get({ days: {} }, ({ days }) => {
        for (const r of j) {
          if (!r || !r.attendanceDate) continue;
          const k = r.attendanceDate + '|' + r.periodStartTime + '|' + r.courseCode;
          days[k] = { d: r.attendanceDate, t: r.periodStartTime, n: r.courseName, s: r.status, ty: r.attendanceType };
        }
        const keys = Object.keys(days).sort().slice(-400);
        const trimmed = {}; keys.forEach((k) => (trimmed[k] = days[k]));
        store.set({ days: trimmed });
      });
    } else if (/getStudentClass$/.test(ep) && j && j.label) {
      store.get({ profile: {} }, ({ profile }) => store.set({ profile: { ...profile, Class: j.label }, cueClass: j.label, cueClassReg: who().reg || '' }));
    }
  }

  // Basic profile details CUE keeps for this tab. Only these fields are copied.
  function readProfile() {
    try {
      const root = JSON.parse(sessionStorage.getItem('persist:root') || 'null');
      if (!root || !root.student) return;
      const s = JSON.parse(root.student)?.student?.student;
      if (!s || !s.studentName) return;
      store.get({ profile: {} }, ({ profile }) => {
        const p = {
          ...profile,
          Name: s.studentName,
          'Register no.': s.registerNo,
          Programme: s.studentPrograme && s.studentPrograme.label,
          Campus: s.studentCampus && s.studentCampus.label,
          'University email': s.studentUniversityEmailId,
          Mobile: s.studentMobileNo
        };
        for (const k in p) if (p[k] == null || p[k] === '') delete p[k];
        if (JSON.stringify(p) !== JSON.stringify(profile)) store.set({ profile: p });
      });
    } catch (e) {}
  }

  window.addEventListener('message', (e) => {
    const m = e.data;
    if (e.source !== window || !m || m.__cueGrab !== 1) return;
    if (m.kind === 'json') onJson(m.url, m.status, m.text);
    else if (m.kind === 'status') store.set({ status: { state: m.state, msg: m.msg || '', at: Date.now() } });
  });

  chrome.runtime.onMessage.addListener((msg, _s, reply) => {
    if (msg && msg.refresh) { window.postMessage({ __cueGrabCmd: 'refresh' }, location.origin); readProfile(); reply({ ok: true }); }
  });

  if (location.hostname === 'cue.christuniversity.in') {
    readProfile();
    setInterval(readProfile, 15000);
  }
})();
