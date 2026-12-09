// Timetable import: turns a CSV or Excel file into weekly class slots.
// Understands three layouts:
//   1. Grid with days down the first column and times across the top
//   2. Grid with days across the top and times down the first column
//   3. A list with Day, Time (or Start) and Subject columns
// Exposes window.TTImport = { readFile, parseGrid, template }.
(() => {
  // whole day names and their usual short forms only, so "Monitoring" or "Sunil" isn't a day
  const DAY = /^(mon(day)?|tue(s|sday)?|wed(nesday)?|thu(r|rs|rsday)?|fri(day)?|sat(urday)?|sun(day)?)\.?$/i;
  const DAYNUM = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
  const SKIP = /^(-+|—|–|x|nil|none|free|break|lunch|lunch break|recess|tea break|library|na|n\/a)$/i;
  const pad = (n) => String(n).padStart(2, '0');
  const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();

  const dayOf = (v) => {
    const s = clean(v).toLowerCase();
    if (!DAY.test(s)) return null;
    return DAYNUM[s.slice(0, 3)];
  };

  // "10:00 - 11:00", "10.00-11.00", "10 AM", "1:00 PM to 2:00 PM", or an Excel time fraction
  function parseTimes(v) {
    // an Excel time (fraction of a day), or a date with a time (the fraction after the day count)
    if (typeof v === 'number' && v >= 0 && (v < 1 || v % 1 > 1e-9)) {
      const m = Math.round((v % 1) * 1440) % 1440;
      return { start: m, end: null };
    }
    // "10.30" is a time, "a.m." is not: only a dot between digits becomes a colon
    const s = clean(v).toLowerCase().replace(/(\d)\.(\d)/g, '$1:$2');
    const re = /(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.?|p\.m\.?)?/g;
    const all = [];
    let m;
    while ((m = re.exec(s))) {
      let h = +m[1];
      const mm = +(m[2] || 0);
      if (h > 23 || mm > 59) continue;
      const ap = m[3] ? m[3][0] : '';
      if (ap === 'p' && h < 12) h += 12;
      if (ap === 'a' && h === 12) h = 0;
      all.push({ h, mm, ap, strong: !!(m[2] || m[3]) });
    }
    // "Period 1 (9:00-10:00)": prefer numbers written as times over bare numbers
    // "9-10 AM": the am/pm written once at the end belongs to both ends of the range
    if (all.length === 2 && !all[0].ap && all[1].ap && !/[a-z]/.test(s.replace(/am|pm|a\.m\.?|p\.m\.?|to/g, ''))) {
      const a = all[0], b = all[1];
      if (b.ap === 'p' && a.h < 12 && a.h + 12 <= b.h) a.h += 12;
      a.ap = b.ap; a.strong = true;
    }
    const strong = all.filter((t) => t.strong);
    // "Period 1", "Lecture 2": a bare number next to words is a label, not a time
    // "Slot 9-10" is a time; "Period 1-2" or "Lecture 3" is a label
    if (!strong.length && /[a-z]{3,}/.test(s.replace(/am|pm|to/g, '')) && (/period|lecture|hour|session|class|lec/.test(s) || !/\d{1,2}\s*(-|–|to)\s*\d{1,2}/.test(s))) return null;
    const out = (strong.length ? strong : all).slice(0, 2);
    if (!out.length) return null;
    // college hours: a bare 1:00–6:59 is afternoon (7:00 stays morning)
    const fix = (t, prev) => {
      let h = t.h;
      if (!t.ap && h >= 1 && h <= 6) h += 12;
      if (prev != null && h * 60 + t.mm <= prev && h < 12) h += 12;
      return h * 60 + t.mm;
    };
    const start = fix(out[0]);
    const end = out[1] ? fix(out[1], start) : null;
    return { start, end };
  }
  const hhmm = (m) => pad(Math.floor(m / 60) % 24) + ':' + pad(m % 60);

  // Build classes from a 2D array of cells
  function parseGrid(rows) {
    rows = rows.map((r) => (Array.isArray(r) ? r : [])).filter((r) => r.some((c) => clean(c)));
    if (!rows.length) return { error: 'The file looks empty.' };
    const W = rows.reduce((w, r) => Math.max(w, r.length), 0);
    const cell = (r, c) => (rows[r] && rows[r][c] != null ? rows[r][c] : '');
    const items = [];
    const add = (d, t, subj) => {
      const s = clean(subj);
      if (!s || SKIP.test(s) || d == null || !t) return;
      const dur = t.end != null && t.end > t.start ? t.end - t.start : 60;
      const hours = Math.max(1, Math.min(4, Math.round(dur / 60)));
      for (let i = 0; i < hours; i++) items.push({ d, t: hhmm(t.start + i * 60), subj: s });
    };

    // layout 3: list with headers
    for (let r = 0; r < Math.min(rows.length, 5); r++) {
      const h = rows[r].map((c) => clean(c).toLowerCase());
      const iD = h.findIndex((x) => /^day/.test(x)), iT = h.findIndex((x) => /^(time|start|from|slot|period)/.test(x)),
        iS = h.findIndex((x) => /^(subject|course|class|paper|name)/.test(x));
      if (iD >= 0 && iT >= 0 && iS >= 0) {
        const iE = h.findIndex((x) => /^(end|to|till)/.test(x));
        for (let k = r + 1; k < rows.length; k++) {
          const t = parseTimes(cell(k, iT));
          if (t && iE >= 0 && t.end == null) { const e = parseTimes(cell(k, iE)); if (e) t.end = e.start; }
          add(dayOf(cell(k, iD)), t, cell(k, iS));
        }
        return finish(items, 'list');
      }
    }

    // layout 1: days down a column
    let best = { n: 0 };
    for (let c = 0; c < Math.min(W, 3); c++) {
      const n = rows.filter((r) => dayOf(r[c]) != null).length;
      if (n > best.n) best = { n, c, kind: 'rows' };
    }
    for (let r = 0; r < Math.min(rows.length, 6); r++) {
      const n = rows[r].filter((x) => dayOf(x) != null).length;
      if (n > best.n) best = { n, r, kind: 'cols' };
    }
    if (best.n < 1) return { error: 'Couldn’t find day names (Mon, Tue…) in the file. Put days in the first column or first row, or use Day, Time and Subject columns.' };

    if (best.kind === 'rows') {
      const dc = best.c;
      const first = rows.findIndex((r) => dayOf(r[dc]) != null);
      // the header with times is the nearest row above the first day that has times in it
      let hr = -1;
      for (let r = first - 1; r >= 0; r--) if (rows[r].some((x, i) => i !== dc && parseTimes(x))) { hr = r; break; }
      if (hr < 0) return { error: 'Found the days, but no row of times above them (like 9:00–10:00, 10:00–11:00…).' };
      const times = rows[hr].map((x, i) => (i === dc ? null : parseTimes(x)));
      for (let r = first; r < rows.length; r++) {
        const d = dayOf(rows[r][dc]);
        if (d == null) continue;
        for (let c = 0; c < W; c++) if (c !== dc && times[c]) add(d, times[c], cell(r, c));
      }
      return finish(items, 'days down the side');
    }

    const hr = best.r;
    const days = rows[hr].map(dayOf);
    for (let r = hr + 1; r < rows.length; r++) {
      const tc = rows[r].findIndex((x, i) => days[i] == null && parseTimes(x));
      if (tc < 0) continue;
      const t = parseTimes(rows[r][tc]);
      for (let c = 0; c < W; c++) if (days[c] != null) add(days[c], t, cell(r, c));
    }
    return finish(items, 'days across the top');
  }

  function finish(items, layout) {
    const seen = new Set();
    items = items.filter((x) => { const k = x.d + '|' + x.t + '|' + x.subj.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
    if (!items.length) return { error: 'Read the layout, but found no classes in it.' };
    return { items, layout };
  }

  function parseCSV(text) {
    const rows = [[]];
    let cur = '', q = false;
    const head = text.split('\n')[0], n = (re) => (head.match(re) || []).length;
    const sep = n(/\t/g) > n(/,/g) && n(/\t/g) >= n(/;/g) ? '\t' : n(/;/g) > n(/,/g) ? ';' : ',';
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (q) {
        if (ch === '"' && text[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') q = false; else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === sep) { rows[rows.length - 1].push(cur); cur = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; rows[rows.length - 1].push(cur); cur = ''; rows.push([]); }
      else cur += ch;
    }
    rows[rows.length - 1].push(cur);
    return rows;
  }

  async function readFile(file) {
    const name = (file.name || '').toLowerCase();
    if (file.size > 5 * 1024 * 1024) return { error: 'That file is over 5 MB, too big for a timetable. Save just the timetable sheet and import that.' };
    if (/\.(xlsx|xlsm|xls|ods)$/.test(name)) {
      if (!window.XLSX) return { error: 'The Excel reader didn’t load. Save the sheet as CSV and import that instead.' };
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: false });
      // use the sheet that looks most like a timetable
      let best = null;
      for (const sn of wb.SheetNames) {
        const ws = wb.Sheets[sn];
        // a two-hour lab merged across two time columns: give every cell of the merge its value
        for (const m of ws['!merges'] || []) {
          if ((m.e.r - m.s.r + 1) * (m.e.c - m.s.c + 1) > 64) continue;
          const top = ws[XLSX.utils.encode_cell(m.s)];
          if (!top) continue;
          for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) if (r !== m.s.r || c !== m.s.c) ws[XLSX.utils.encode_cell({ r, c })] = { ...top };
        }
        // don't build a million empty rows for a sheet whose range runs far past its content
        const ref = ws['!ref'] && XLSX.utils.decode_range(ws['!ref']);
        if (ref && (ref.e.r > 2000 || ref.e.c > 200)) { ref.e.r = Math.min(ref.e.r, 2000); ref.e.c = Math.min(ref.e.c, 200); ws['!ref'] = XLSX.utils.encode_range(ref); }
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
        const res = parseGrid(rows);
        if (!res.error && (!best || res.items.length > best.items.length)) best = { ...res, sheet: sn };
        if (!best && sn === wb.SheetNames[wb.SheetNames.length - 1]) best = res;
      }
      return best || { error: 'No sheets found in the file.' };
    }
    return parseGrid(parseCSV(await file.text()));
  }

  const template = 'Day,9:00-10:00,10:00-11:00,11:00-12:00,12:00-13:00,13:00-14:00,14:00-15:00,15:00-16:00\n' +
    'Monday,,Financial Modelling,Derivatives,,Lunch,Global Business Finance,Corporate Valuation\n' +
    'Tuesday,,Predictive Analytics,,,Lunch,,Management Accounting\n' +
    'Wednesday,,Financial Modelling,Derivatives,,Lunch,,Law Governance and Ethics\n' +
    'Thursday,,Management Accounting,Derivatives,,Law Governance and Ethics,Project,Global Business Finance\n' +
    'Friday,,Management Accounting,Financial Modelling,,Predictive Analytics,,Corporate Valuation\n' +
    'Saturday,Corporate Valuation,,Law Governance and Ethics,Global Business Finance,,,\n';

  window.TTImport = { readFile, parseGrid, parseCSV, template };
})();
