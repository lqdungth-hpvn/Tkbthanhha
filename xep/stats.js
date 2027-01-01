/* Kho TKB đã chốt và thống kê luỹ kế: không phụ thuộc giao diện */
(function (root) {
'use strict';
const C = typeof module !== 'undefined' ? require('./core.js') : root.Core;
const Sub = typeof module !== 'undefined' ? require('./sub.js') : root.Sub;
/* TKB đã chốt cộng các dạy thay, đổi giờ đã duyệt */
const adjusted = (s, dc) => ({ ...s, grid: Sub.apply(s.grid, Sub.approved(dc || []), s.week) });
const clone = x => JSON.parse(JSON.stringify(x));
const addDays = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
const inNghi = (nghi, date) => nghi.some(n => n.tu && n.den && date >= n.tu && date <= n.den);

/* Trừ ngày nghỉ lễ: bỏ các ô TKB của ngày đó, giảm kế hoạch lớp-môn và định mức GV tương ứng.
   full = cả tuần là ngày nghỉ (không tính tuần đó). Không đổi TKB hiển thị. */
function holidayAdj(s, nghi) {
  const list = nghi || [];
  if (!s.start || !list.length) return { snap: s, full: false };
  const days = [...new Set(Object.keys(s.grid).map(k => +k.split('|')[1]))];
  const hol = new Set(days.filter(d => inNghi(list, addDays(s.start, d - 2))));
  if (!hol.size) return { snap: s, full: false };
  const gv = s.gv.map(g => ({ ...g })), at = Object.fromEntries(gv.map((g, i) => [g.ma, i]));
  const plan = s.plan.slice(), grid = {};
  for (const [k, v] of Object.entries(s.grid)) {
    const [lop, d] = k.split('|');
    if (!hol.has(+d)) { grid[k] = v; continue; }
    if (v[0] !== 'SH' && !v[0].startsWith('CHÀO')) {
      plan.push({ lop, mon: v[0], tiet: -1 });
      const g = v[1] && at[v[1]] !== undefined ? gv[at[v[1]]] : null;
      if (g && g.dm !== '') g.dm -= 1;
    }
  }
  return { snap: { ...s, grid, plan, gv }, full: days.every(d => hol.has(d)) };
}

/* Bản chụp một tuần lúc chốt: sửa phân công, giáo viên sau này không làm đổi số liệu cũ */
function snapshot(state, week, res, at) {
  const now = Object.fromEntries(state.gv.filter(g => g.ma).map(g => [g.ma, g]));
  const old = Object.fromEntries(res.gv.filter(g => g.ma).map(g => [g.ma, g]));
  const used = new Set(Object.values(res.grid).map(v => v[1]).filter(Boolean));
  const mas = new Set([...Object.keys(now), ...used]);
  /* định mức, kiêm nhiệm riêng của tuần này (nhập ở tab Phân công); ô để trống = lấy theo giáo viên */
  const wo = (state.weekGv || {})[week] || {};
  const gv = C.sortTeachers([...mas].map(ma => {
    const base = now[ma] || old[ma] || { ma, ten: ma, loai: 'Cơ hữu' };
    const ov = wo[ma] || {}, g = { ...base };
    for (const k of ['dm', 'kn', 'cn']) if (ov[k] !== undefined) g[k] = ov[k];
    const d = C.duties(g, res.lop.some(l => l.gvcn === ma));
    return { ma, ten: g.ten, loai: g.loai, kn: d.khac, cn: d.cn, dm: C.norm(g) };
  }));
  const plan = state.pccm.filter(r => r.mon !== 'SH' && res.lop.some(l => l.lop === r.lop)).map(r => ({ lop: r.lop, mon: r.mon, tiet: +r.tiet || 0 }));
  /* buổi chiều đã nằm trong lưới xếp: mỗi tiết chiều là 1 tiết trong kế hoạch của lớp */
  const grid = { ...res.grid };
  for (const [k, x] of Object.entries(res.grid)) {
    const [lop, , p] = k.split('|');
    if (+p > C.PERIODS.length && x[1]) plan.push({ lop, mon: x[0], tiet: 1 });
  }
  return { week: +week, start: res.start || '', chaoCo: !!res.chaoCo, cc: [C.U().chaoCoThu, C.U().chaoCoTiet], n: C.PERIODS.length, grid: clone(grid), lop: clone(res.lop), gv, plan,
    hard: res.report.filter(r => r.hard).map(r => r.text), at };
}

/* Số liệu từng giáo viên trong một tuần. Thực dạy không tính SH, chào cờ; tiết trống, tiết 5 tính theo thời gian có mặt */
function weekTeachers(s) {
  /* ngày, tiết: theo cấu hình hiện tại, cộng thêm những gì có trong bản chụp */
  const keys = Object.keys(s.grid).map(k => k.split('|'));
  const span = (now, i) => [...new Set([...now, ...keys.map(k => +k[i])])].sort((a, b) => a - b);
  const days = span(C.DAYS, 1), periods = span(C.PERIODS, 2), [ccT, ccP] = s.cc || [2, 1];
  /* ngày có buổi chiều (có ô tiết sau tiết sáng) thì tách hai buổi */
  const chiDays = new Set(keys.filter(k => +k[2] > (s.n || 5)).map(k => +k[1]));
  const morning = periods.filter(p => p <= (s.n || 5)), afternoon = periods.filter(p => p > (s.n || 5));
  return s.gv.map(g => {
    let taught = 0, gap = 0, t5 = 0;
    for (const d of days) {
      /* ngày có buổi chiều: tiết trống giữa sáng và chiều không tính là tiết trống */
      const groups = chiDays.has(d) ? [morning, afternoon] : [periods];
      for (const grp of groups) {
        if (!grp.length) continue;
        const on = grp.map(p => {
          let here = false;
          for (const l of s.lop) { const v = s.grid[`${l.lop}|${d}|${p}`]; if (v && v[1] === g.ma) { here = true; if (v[0] !== 'SH') taught++; } }
          if (d === ccT && p === ccP && s.chaoCo && s.lop.some(l => l.gvcn === g.ma)) here = true;
          return here;
        });
        const first = on.indexOf(true), last = on.lastIndexOf(true);
        if (first >= 0) gap += last - first + 1 - on.filter(Boolean).length;
        const t5i = grp.indexOf(s.n || 5);
        if (t5i >= 0 && on[t5i]) t5++;
      }
    }
    const kntong = g.kn + g.cn, tong = taught + kntong;
    return { ma: g.ma, ten: g.ten, loai: g.loai, taught, kn: g.kn, cn: g.cn, kntong, tong, dm: g.dm, diff: g.dm === '' ? '' : tong - g.dm, gap, t5 };
  });
}
function weekClasses(s) {
  const rows = new Map();
  const row = (lop, mon) => { const k = lop + '|' + mon; if (!rows.has(k)) rows.set(k, { lop, mon, kh: 0, th: 0 }); return rows.get(k); };
  for (const r of s.plan) row(r.lop, r.mon).kh += r.tiet;
  for (const [k, v] of Object.entries(s.grid)) if (v[1] && v[0] !== 'SH') row(k.split('|')[0], v[0]).th++;
  return [...rows.values()];
}

const weeksIn = (kho, from, to) => Object.keys(kho || {}).map(Number).sort((a, b) => a - b).filter(w => (from === '' || w >= +from) && (to === '' || w <= +to));

/* Cộng dồn các tuần đã chốt trong khoảng [from, to], đã trừ ngày nghỉ lễ */
function aggregate(kho, from = '', to = '', dc = [], nghi = []) {
  const teachers = new Map(), classes = new Map(), weekRows = [], classRows = [], counted = [];
  for (const w of weeksIn(kho, from, to)) {
    const hz = holidayAdj(adjusted(kho[w], dc), nghi);
    if (hz.full) continue;
    counted.push(w);
    const snap = hz.snap, extra = Sub.counts(dc, w);
    for (const t0 of weekTeachers(snap)) {
      const t = { ...t0, thay: 0, doi: 0, ...(extra[t0.ma] || {}) };
      weekRows.push({ week: w, ...t });
      let a = teachers.get(t.ma);
      if (!a) teachers.set(t.ma, a = { ma: t.ma, n: 0, taught: 0, kntong: 0, tong: 0, dm: '', diff: '', gap: 0, t5: 0, thay: 0, doi: 0, weeks: {} });
      a.ten = t.ten; a.loai = t.loai; a.n++; a.weeks[w] = t;
      for (const k of ['taught', 'kntong', 'tong', 'gap', 't5', 'thay', 'doi']) a[k] += t[k];
      for (const k of ['dm', 'diff']) if (t[k] !== '') a[k] = (a[k] === '' ? 0 : a[k]) + t[k];
    }
    for (const c of weekClasses(snap)) {
      classRows.push({ week: w, ...c });
      const k = c.lop + '|' + c.mon;
      if (!classes.has(k)) classes.set(k, { lop: c.lop, mon: c.mon, kh: 0, th: 0 });
      const a = classes.get(k); a.kh += c.kh; a.th += c.th;
    }
  }
  const lopOrder = [...new Set(counted.flatMap(w => kho[w].lop.map(l => l.lop)))];
  return { weeks: counted, weekRows, classRows,
    teachers: C.sortTeachers([...teachers.values()]),
    classes: [...classes.values()].sort((a, b) => lopOrder.indexOf(a.lop) - lopOrder.indexOf(b.lop) || a.mon.localeCompare(b.mon, 'vi')) };
}

const api = { adjusted, holidayAdj, addDays, snapshot, weekTeachers, weekClasses, weeksIn, aggregate };
if (typeof module !== 'undefined') module.exports = api; else root.Stats = api;
})(this);
