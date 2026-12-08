// Takes what inject.js passes on, keeps attendance and basic profile details
// in the extension's own storage on this computer, and relays the popup's Refresh button.
(() => {
  const store = chrome.storage.local;
  const name = (u) => String(u).split('?')[0].split('/').pop();
  const typeOf = (t, n) => /prac|lab/i.test(t || '') ? 'Practical' : /extra/i.test(t || n || '') ? 'Extra Curricular' : 'Theory';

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
        const types = Array.isArray(c.courseTypeDetails) ? c.courseTypeDetails : [];
        if (types.length) for (const t of types)
          rows.push({ name: c.courseName, code: c.courseCode || '', type: typeOf(t.attendanceType), att: +t.subjectClassesAttended || 0, cond: +t.subjectClassesHeld || 0 });
        else
          rows.push({ name: c.courseName, code: c.courseCode || '', type: typeOf('', c.courseName), att: +c.totalHoursAttended || 0, cond: +c.totalHoursScheduled || 0 });
      }
      if (rows.length) store.set({ attendance: { rows, at } });
    } else if (ep === 'getAttendanceCount' && j && j.scheduledHours != null) {
      store.set({ overall: { present: j.presentCount, held: j.scheduledHours, pct: j.overallPercentage, at } });
    } else if (ep === 'getLastSinkDateTime' && j && Array.isArray(j.lastSinkDate)) {
      const [y, mo, d, h = 0, mi = 0] = j.lastSinkDate;
      store.set({ cueSync: new Date(y, mo - 1, d, h, mi).getTime() });
    } else if (ep === 'getPerDayAttendanceCount' && Array.isArray(j)) {
      const marked = j.filter((d) => d && d.date && ((+d.presentCount || 0) + (+d.absentCount || 0) + (+d.cocurricularCount || 0) + (+d.medicalLeaveCount || 0)) > 0)
        .map((d) => String(d.date).slice(0, 10)).sort();
      if (marked.length) store.set({ lastMarked: marked[marked.length - 1] });
    } else if (ep === 'getStudentSemesters' && Array.isArray(j)) {
      const cur = j.find((s) => s.isCurrent) || j[0];
      if (cur) store.set({ semester: cur.sessionName });
    } else if (ep === 'getPerDayAttendanceDetails' && Array.isArray(j)) {
      store.get({ days: {} }, ({ days }) => {
        for (const r of j) {
          if (!r.attendanceDate) continue;
          const k = r.attendanceDate + '|' + r.periodStartTime + '|' + r.courseCode;
          days[k] = { d: r.attendanceDate, t: r.periodStartTime, n: r.courseName, s: r.status, ty: r.attendanceType };
        }
        const keys = Object.keys(days).sort().slice(-400);
        const trimmed = {}; keys.forEach((k) => (trimmed[k] = days[k]));
        store.set({ days: trimmed });
      });
    } else if (/getStudentClass$/.test(ep) && j && j.label) {
      store.get({ profile: {} }, ({ profile }) => store.set({ profile: { ...profile, Class: j.label }, cueClass: j.label }));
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
