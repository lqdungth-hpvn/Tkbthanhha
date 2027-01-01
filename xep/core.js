/* Xử lý dữ liệu: không phụ thuộc giao diện */
(function (root) {
'use strict';
/* DAYS, PERIODS và đơn vị được đổi tại chỗ theo cấu hình (useUnit), mọi nơi dùng chung một mảng */
const DAYS = [2, 3, 4, 5, 6], PERIODS = [1, 2, 3, 4, 5];
/* Buổi chiều: AFTER.periods là các tiết chiều (đánh số tiếp sau tiết sáng), đặt theo số tiết lớn nhất của các buổi (useUnit) */
const AFTER = { periods: [] };
const allSlots = () => [...DAYS.flatMap(d => PERIODS.map(p => [d, p])), ...AFTER.periods.flatMap(p => chiDays().map(d => [d, p]))];
/* Buổi chiều mặc định: mỗi dòng là một buổi (thứ, số tiết, lớp hoặc khối, môn theo tiết 1..n).
   Ví dụ lop "10" là mọi lớp 10*, "10A10" là đúng lớp đó. */
const CHIEU_DEFAULT = () => [{ thu: 5, soTiet: 3, lop: '10A10', mon: 'Sử, SửCĐ, Anh' }, { thu: 5, soTiet: 3, lop: '10A11', mon: 'Anh, Anh, Sử' }];
/* giáo viên dạy từng môn buổi chiều */
const CHIEU = { mon: { 'Anh': 'C.Nguyên', 'Sử': 'C.Thu', 'SửCĐ': 'C.Thu' } };
const UNIT = { tenTrungTam: 'Trung tâm GDNN-GDTX Nam Sách', tenDiaDiem: 'Phân hiệu Thanh Hà', dongDiaDiem: 'HỌC TẠI PHÂN HIỆU (THANH HÀ)',
  tenTep: 'T.Ha', namHoc: '2026-2027', buoiHoc: 'Học sáng', thu7: false, soTiet: 5, chaoCoThu: 2, chaoCoTiet: 1, shThu: 0, shTiet: 0,
  dinhMuc: 17, giamCN: 4, tranPT: 150, tranNam: 200, lienTiet: 'Văn', hanChe: 'Toán, Văn', gop: 'CNCN, CNNN, CNCĐ' };
let unit = { ...UNIT };
const whole = (v, lo, hi, d) => v !== '' && v !== null && Number.isInteger(+v) && +v >= lo && +v <= hi ? +v : d;
function cleanUnit(raw) {
  const u = { ...UNIT };
  for (const [k, v] of Object.entries(raw || {})) if (k in UNIT) u[k] = typeof UNIT[k] === 'string' ? String(v ?? '').normalize('NFC').trim() : v;
  u.thu7 = u.thu7 === true || /^(có|true|1)$/i.test(String(u.thu7));
  u.soTiet = whole(u.soTiet, 3, 8, 5);
  const last = u.thu7 ? 7 : 6;
  u.chaoCoThu = whole(u.chaoCoThu, 2, last, 2); u.chaoCoTiet = whole(u.chaoCoTiet, 1, u.soTiet, 1);
  u.shThu = whole(u.shThu, 2, last, 0); u.shTiet = whole(u.shTiet, 1, u.soTiet, 0);
  for (const k of ['dinhMuc', 'giamCN', 'tranNam']) u[k] = whole(u[k], 0, 2000, UNIT[k]);
  u.tranPT = whole(u.tranPT, 100, 400, UNIT.tranPT);
  return u;
}
const fill = (a, from, to) => { a.length = 0; for (let i = from; i <= to; i++) a.push(i); };
function useUnit(state) {
  unit = cleanUnit(state && state.cfg && state.cfg.dv);
  fill(DAYS, 2, unit.thu7 ? 7 : 6); fill(PERIODS, 1, unit.soTiet);
  chiState = state || null;
  const np = Math.max(0, ...chiRows(state).map(r => +r.soTiet || 0).filter(n => n <= 4));
  fill(AFTER.periods, unit.soTiet + 1, unit.soTiet + np);
  return unit;
}
const words = s => String(s ?? '').split(/[,;]/).map(x => x.trim()).filter(Boolean);
/* Buổi chiều: dòng trong state.chieu (hoặc mặc định). chiState là state đang dùng, để allSlots biết các thứ có chiều */
let chiState = null;
const chiRows = (state = chiState) => (state && Array.isArray(state.chieu) ? state.chieu : CHIEU_DEFAULT());
/* đối chiếu lớp: {thu, soTiet, fixed: {lớp: [môn tiết 1..n]}}; lop là tên lớp hoặc tiền tố khối (10 = mọi lớp 10*) */
function chiSessions(state = chiState) {
  const lops = ((state || chiState || {}).lop || []).map(l => l.lop);
  return chiRows(state).map(r => {
    const toks = words(r.lop), fixed = {};
    for (const l of lops) if (toks.some(t => l === t || l.startsWith(t))) fixed[l] = words(r.mon);
    return { thu: +r.thu, soTiet: +r.soTiet, fixed, raw: r };
  });
}
const chiDays = (state = chiState) => [...new Set(chiSessions(state).filter(s => Object.keys(s.fixed).length).map(s => s.thu))].sort((a, b) => a - b);
const fileTag = () => unit.tenTep.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').replace(/[^A-Za-z0-9.-]/g, '') || 'DonVi';
/* phần cấu hình bộ xếp cần; trả về null nếu giống mặc định */
function solverUnit() {
  const pick = u => ({ thu7: u.thu7, soTiet: u.soTiet, chaoCoThu: u.chaoCoThu, chaoCoTiet: u.chaoCoTiet, shThu: u.shThu, shTiet: u.shTiet, lienTiet: words(u.lienTiet), hanChe: words(u.hanChe), gop: words(u.gop) });
  const x = pick(unit);
  return JSON.stringify(x) === JSON.stringify(pick(UNIT)) ? null : x;
}
const TYPES = ['Nghỉ ngày', 'Nghỉ tự chọn', 'Tránh tiết', 'Chỉ dạy trong', 'Tối đa tiết 5/tuần', 'Tối đa tiết/buổi', 'Không trùng giờ'];
const LEVELS = ['Bắt buộc', 'Ưu tiên'];
const txt = v => v === undefined || v === null ? '' : String(v).normalize('NFC').replace(/Hòa/g, 'Hoà').replace(/Thủy/g, 'Thuỷ').replace(/[ \t]+/g, ' ').trim();
const num = v => { const s = txt(v); if (s === '') return ''; const n = Number(s); return Number.isFinite(n) ? n : s; };
// Excel tiếng Việt có thể đổi "3,5" thành số thập phân 3.5
const listText = v => typeof v === 'number' && !Number.isInteger(v) ? String(v).replace('.', ', ') : txt(v);

const emptyState = () => ({ v: 1, weeks: {}, pccm: [], changes: [], gv: [], lop: [], khung: {}, rieng: [], chung: [], kho: {}, nghi: [], dc: [], cfg: {} });

function numberList(s, all) {
  s = txt(s);
  if (s === '' || s.toLowerCase() === 'tất cả') return { ok: true, list: all.slice() };
  const out = [];
  for (const part of s.split(/[,;]/)) {
    const m = part.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/);
    if (!m) return { ok: false, list: [] };
    const a = +m[1], b = m[2] ? +m[2] : a;
    for (let i = a; i <= b; i++) { if (all.length && !all.includes(i)) return { ok: false, list: [] }; out.push(i); }
  }
  return { ok: true, list: out };
}
const ALLWEEKS = [];
function inWeek(spec, week) {
  const r = numberList(spec, ALLWEEKS);
  const s = txt(spec).toLowerCase();
  return s === '' || s === 'tất cả' ? true : r.list.includes(+week);
}

/* PCCM áp dụng cho một tuần = PCCM gốc + các dòng thay đổi của tuần đó.
   Mọi dòng thay đổi cùng (lớp, môn) thay thế toàn bộ phân công gốc của (lớp, môn) đó. */
function effective(state, week) {
  let rows = state.pccm.map(r => ({ ...r }));
  const errors = [];
  if (week === '' || week === null || week === undefined) return { rows, errors };
  const groups = new Map();
  for (const c of state.changes) {
    if (!txt(c.tuan) || !inWeek(c.tuan, week)) continue;
    const k = c.lop + '|' + c.mon;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(c);
  }
  for (const list of groups.values()) {
    const { lop, mon } = list[0];
    const base = rows.filter(r => r.lop === lop && r.mon === mon);
    const total = base.reduce((a, r) => a + (+r.tiet || 0), 0);
    if (list.length > 1 && list.some(c => c.tiet === '')) {
      errors.push(`Thay đổi ${lop} ${mon}: có nhiều dòng thì mỗi dòng phải ghi số tiết.`); continue;
    }
    const add = list.map(c => ({ lop, mon, gv: c.gv, tiet: c.tiet === '' ? total : +c.tiet, changed: true })).filter(r => r.tiet !== 0);
    if (!base.length && add.some(r => !r.tiet)) errors.push(`Thay đổi ${lop} ${mon}: môn chưa có trong PCCM gốc, cần ghi số tiết.`);
    rows = rows.filter(r => !(r.lop === lop && r.mon === mon)).concat(add);
  }
  return { rows, errors };
}

const M = 'Bắt buộc', U = 'Ưu tiên';
/* tên quy tắc sinh theo cấu hình; bộ xếp nhận quy tắc qua phần chữ cố định trong tên */
const ruleRows = u => { const n = u.soTiet, cc = 'Thứ ' + u.chaoCoThu, v = words(u.lienTiet), h = words(u.hanChe); return [
  ['Không trùng giáo viên, không trùng lớp', M], ['Đủ số tiết từng môn từng lớp theo PCCM', M], ['Tiết CĐ sau các tiết môn gốc', M],
  ['GVCN dự chào cờ và SH', M], [`SH ở ${u.shThu ? 'Thứ ' + u.shThu : u.thu7 ? 'buổi cuối tuần' : 'Thứ 6'} ${u.shTiet ? 'tiết ' + u.shTiet : 'tiết ' + n}`, M, '', '', 'Trừ khi vướng lịch cố định'], [`GVCN dạy ${cc} tối đa`, M, '', 3],
  ['Giáo viên không chỉ có 1 tiết trong một buổi', M], ['Tiết trống tối đa mỗi giáo viên/tuần', M, '', 2],
  ['Số tiết tối đa một môn/buổi/lớp', M, '', 2], [`${v.join(', ') || 'Môn chọn'} có 2 tiết liền nhau`, M], [`Không để mọi tiết của một môn ở tiết ${n}`, M],
  [`Mỗi lớp tối đa số tiết ${h[0] || 'môn chọn'} ở tiết ${n}${h.length > 1 ? '; ' + h.slice(1).join(', ') + ' tương tự' : ''}`, M, '', 1], [`Không giáo viên nào có ${n} tiết/buổi`, U, 1, n - 1],
  ['Môn từ 3 tiết/tuần rải ít nhất số ngày', U, 4, 3, v.length ? `${v.join(', ')} được 2 ngày` : ''], ['Hai tiết cùng môn trong một buổi liền nhau', U, 4],
  [`Mỗi giáo viên tối đa số tiết ${n}/tuần (tính cả SH)`, U, 3, 2], ['Giảm tiết trống, chia đều; giãn môn; giảm buổi chỉ 2 tiết', U, 4],
  [`GVCN có tiết dạy ${cc}`, U, 4]]; };
const defaultRules = () => ruleRows(unit).map(([ten, muc, tt = '', val = '', note = '']) => ({ ten, muc, tt, val, note, bat: true, mien: '' }));
/* cơ hữu trước, rồi thỉnh giảng, nghỉ thai sản; trong nhóm xếp ABC theo tên rồi họ đệm; dòng mới chưa nhập để trên cùng */
const collator = new Intl.Collator('vi');
const group = g => g.loai === 'Nghỉ thai sản' ? 2 : g.loai === 'Thỉnh giảng' ? 1 : 0;
const nameKey = g => { const w = String(g.ten || String(g.ma).replace(/^[CT]\./, '')).normalize('NFC').trim().split(/\s+/); return [w[w.length - 1], ...w.slice(0, -1)]; };
function compareTeachers(a, b) {
  if (!a.ma || !b.ma) return (a.ma ? 1 : 0) - (b.ma ? 1 : 0);
  if (group(a) !== group(b)) return group(a) - group(b);
  const x = nameKey(a), y = nameKey(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const c = collator.compare(x[i] || '', y[i] || ''); if (c) return c; }
  return collator.compare(a.ma, b.ma);
}
const sortTeachers = list => list.sort(compareTeachers);
const blank = v => v === undefined || v === null || v === '';
const duties = (g, isGvcn) => { const khac = blank(g.kn) ? 0 : +g.kn || 0, cn = blank(g.cn) ? (isGvcn ? unit.giamCN : 0) : +g.cn || 0; return { khac, cn, tong: khac + cn }; };
/* định mức tiết/tuần: để trống thì cơ hữu theo cấu hình, thỉnh giảng mặc định 0 (vẫn sửa được), loại khác không tính */
const norm = g => !blank(g.dm) ? +g.dm || 0 : g.loai === 'Thỉnh giảng' ? 0 : g.loai && g.loai !== 'Cơ hữu' ? '' : unit.dinhMuc;
const exempt = r => txt(r.mien).split(/[,;]/).map(x => x.trim()).filter(Boolean);
const sum = a => a.reduce((x, y) => x + y, 0);
const hasCC = k => (+k[unit.chaoCoThu - 2] || 0) >= unit.chaoCoTiet;
const slotsOfClass = (state, lop) => { const k = state.khung[lop]; return k ? sum(DAYS.map((d, i) => +k[i] || 0)) - (hasCC(k) && state.chaoCo !== false ? 1 : 0) : null; };
const byClass = rows => rows.reduce((m, r) => (m[r.lop] = (m[r.lop] || 0) + (+r.tiet || 0), m), {});
const byTeacher = rows => rows.reduce((m, r) => (m[r.gv] = (m[r.gv] || 0) + (+r.tiet || 0), m), {});

/* Số ô tối đa một giáo viên có thể dạy theo ràng buộc bắt buộc (cận trên) */
function capacity(state, gv, week) {
  const max = DAYS.map((d, i) => Math.max(0, ...Object.values(state.khung).map(k => +k[i] || 0)));
  const rs = state.rieng.filter(r => r.bat !== false && r.gv === gv && r.muc === 'Bắt buộc' && inWeek(r.tuan, week === '' ? -1 : week));
  const only = rs.filter(r => r.loai === 'Chỉ dạy trong');
  const last = PERIODS.length;
  let perSession = last, t5cap = 99;
  for (const r of rs) {
    if (r.loai === 'Tối đa tiết/buổi' && r.val !== '') perSession = Math.min(perSession, +r.val);
    if (r.loai === 'Tối đa tiết 5/tuần' && r.val !== '') t5cap = Math.min(t5cap, +r.val);
  }
  const hit = (r, d, t) => numberList(r.thu, DAYS).list.includes(d) && numberList(r.tiet, PERIODS).list.includes(t);
  const per = {}; let n5 = 0;
  DAYS.forEach((d, i) => {
    let n = 0, has5 = false;
    for (let t = 1; t <= max[i]; t++) {
      if (d === unit.chaoCoThu && t === unit.chaoCoTiet && state.chaoCo !== false) continue;
      if (rs.some(r => r.loai === 'Nghỉ ngày' && numberList(r.thu, DAYS).list.includes(d))) continue;
      if (rs.some(r => r.loai === 'Tránh tiết' && hit(r, d, t))) continue;
      if (only.length && !only.some(r => hit(r, d, t))) continue;
      if (t === last) has5 = true; else n++;
    }
    if (has5) n5++;
    per[d] = { n, has5 };
  });
  let t5left = t5cap;
  const day = {};
  for (const d of DAYS) {
    let n = per[d].n;
    if (per[d].has5 && t5left > 0 && n < perSession) { n++; t5left--; }
    day[d] = Math.min(n, perSession);
  }
  for (const r of rs.filter(r => r.loai === 'Nghỉ tự chọn')) {
    const ds = numberList(r.thu, DAYS).list.map(d => day[d]).sort((a, b) => a - b);
    let k = r.val === '' ? 1 : +r.val;
    let total = sum(Object.values(day));
    return total - sum(ds.slice(0, k));
  }
  return sum(Object.values(day));
}

function validate(state, week) {
  const errors = [], warns = [];
  const eff = effective(state, week);
  errors.push(...eff.errors);
  const gvs = new Set(state.gv.map(g => g.ma)), lops = new Set(state.lop.map(l => l.lop));
  const seen = new Set();
  for (const r of eff.rows) {
    const id = `${r.lop} ${r.mon} ${r.gv}`;
    if (!r.lop || !r.mon || !r.gv) errors.push(`PCCM thiếu lớp, môn hoặc giáo viên: "${id.trim()}".`);
    if (r.lop && !lops.has(r.lop)) errors.push(`PCCM: lớp ${r.lop} không có trong danh sách lớp.`);
    if (r.gv && !gvs.has(r.gv)) errors.push(`PCCM: "${r.gv}" không có trong danh sách giáo viên.`);
    /* 0 tiết buổi sáng là môn đã chuyển hết sang buổi chiều (vd SửCĐ 10A10): không báo lỗi */
    if (r.tiet === 0) continue;
    if (!Number.isInteger(r.tiet) || r.tiet < 0) errors.push(`PCCM ${id}: số tiết phải là số nguyên không âm.`);
    if (seen.has(id)) warns.push(`PCCM có dòng trùng: ${id}.`);
    seen.add(id);
  }
  for (const g of state.gv) if (!/^[CT]\./.test(g.ma)) errors.push(`Giáo viên "${g.ma}" thiếu tiền tố C. hoặc T.`);
  const cls = byClass(eff.rows);
  for (const l of state.lop) {
    const need = slotsOfClass(state, l.lop);
    if (need === null) { errors.push(`Lớp ${l.lop} chưa có khung tiết.`); continue; }
    if (DAYS.some((d, i) => +state.khung[l.lop][i] > PERIODS.length)) errors.push(`Lớp ${l.lop}: khung có buổi nhiều hơn ${PERIODS.length} tiết (xem tab Đơn vị).`);
    const have = cls[l.lop] || 0;
    if (have !== need) errors.push(`Lớp ${l.lop}: phân công ${have} tiết, khung có ${need} tiết (đã trừ chào cờ), ${have > need ? 'thừa' : 'thiếu'} ${Math.abs(have - need)}.`);
    const sh = eff.rows.filter(r => r.lop === l.lop && r.mon === 'SH');
    if (state.sh === false) continue;
    if (!sh.length) warns.push(`Lớp ${l.lop} chưa có tiết SH.`);
    else if (sh.some(r => r.gv !== l.gvcn)) warns.push(`Lớp ${l.lop}: tiết SH không khớp giáo viên chủ nhiệm ${l.gvcn}.`);
  }
  for (const [i, r] of state.rieng.entries()) {
    if (r.bat === false) continue;
    const at = `Ràng buộc riêng dòng ${i + 1} (${r.gv || '?'}, ${r.loai || '?'})`;
    if (!gvs.has(r.gv)) errors.push(`${at}: giáo viên không có trong danh sách.`);
    if (!TYPES.includes(r.loai)) errors.push(`${at}: loại không hợp lệ.`);
    if (!LEVELS.includes(r.muc)) errors.push(`${at}: mức phải là Bắt buộc hoặc Ưu tiên.`);
    if (!numberList(r.thu, DAYS).ok) errors.push(`${at}: cột Thứ ghi 2–${DAYS[DAYS.length - 1]}, cách nhau dấu phẩy.`);
    if (!numberList(r.tiet, PERIODS).ok) errors.push(`${at}: cột Tiết ghi 1–${PERIODS.length}, cách nhau dấu phẩy.`);
    if (!numberList(r.tuan, ALLWEEKS).ok) errors.push(`${at}: cột Tuần ghi "Tất cả" hoặc số tuần.`);
    if (['Nghỉ ngày', 'Nghỉ tự chọn'].includes(r.loai) && ['', 'tất cả'].includes(txt(r.thu).toLowerCase())) errors.push(`${at}: cần ghi rõ Thứ.`);
    if (r.loai.startsWith('Tối đa') && !(Number.isInteger(r.val) && r.val >= 0)) errors.push(`${at}: cần ghi Giá trị là số.`);
    if (r.loai === 'Không trùng giờ' && !gvs.has(r.val)) errors.push(`${at}: Giá trị phải là giáo viên trong danh sách.`);
  }
  /* buổi chiều: thứ, số tiết, môn đủ theo tiết và có giáo viên, mỗi lớp không hai buổi cùng thứ */
  const seenCh = new Set();
  for (const s of chiSessions(state)) {
    const at = `Buổi chiều thứ ${s.thu} (${s.raw.lop || '?'})`;
    if (!DAYS.includes(s.thu)) errors.push(`${at}: thứ phải là ngày học trong tuần.`);
    if (!(s.soTiet >= 1 && s.soTiet <= 4)) errors.push(`${at}: số tiết từ 1 đến 4.`);
    if (!Object.keys(s.fixed).length) warns.push(`${at}: không khớp lớp nào.`);
    for (const [l, mons] of Object.entries(s.fixed)) {
      if (mons.length !== s.soTiet) errors.push(`${at}: lớp ${l} có ${mons.length} môn nhưng ${s.soTiet} tiết.`);
      for (const m of mons) if (!CHIEU.mon[m]) errors.push(`${at}: môn "${m}" chưa có giáo viên buổi chiều.`);
      const k = l + '|' + s.thu;
      if (seenCh.has(k)) errors.push(`Lớp ${l} có hai buổi chiều cùng thứ ${s.thu}.`);
      seenCh.add(k);
    }
  }
  for (const r of state.chung) for (const g of exempt(r)) if (!gvs.has(g)) errors.push(`Quy tắc "${r.ten}": "${g}" ở cột Miễn áp dụng không có trong danh sách giáo viên.`);
  const tc = byTeacher(eff.rows);
  if (Object.keys(state.khung).length) for (const [g, n] of Object.entries(tc)) {
    const c = capacity(state, g, week);
    /* không chặn xếp: bộ xếp vẫn chạy và báo điểm bắt buộc không đạt, để thầy điều chỉnh ràng buộc */
    if (n > c) warns.push(`Cần xem lại ràng buộc: ${g} có ${n} tiết nhưng ràng buộc bắt buộc chỉ còn tối đa ${c} ô.`);
  }
  return { errors, warns };
}

/* ---------- Đọc Excel ---------- */
const aoa = (XLSX, ws) => XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: true });
function table(XLSX, wb, name, need) {
  const ws = wb.Sheets[name];
  if (!ws) return null;
  const rows = aoa(XLSX, ws);
  const head = (rows[0] || []).map(txt);
  const miss = need.filter(h => !head.includes(h));
  if (miss.length) throw new Error(`Sheet "${name}" thiếu cột: ${miss.join(', ')}.`);
  return rows.slice(1).filter(r => r.some(c => txt(c) !== '')).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] === undefined ? '' : r[i]])));
}
const isTemplate = wb => !!wb.Sheets['PCCM'];
const isTimetable = wb => !!wb.Sheets['TKB toàn phân hiệu'];

/* Trả về các phần có trong tệp mẫu; phần không có thì giữ nguyên */
function readTemplate(XLSX, wb) {
  const out = {};
  let t;
  if ((t = table(XLSX, wb, 'DonVi', ['Mã', 'Giá trị']))) out.dv = cleanUnit(Object.fromEntries(t.map(r => [txt(r['Mã']), txt(r['Giá trị'])])));
  if ((t = table(XLSX, wb, 'PCCM', ['Lớp', 'Môn', 'Giáo viên', 'Số tiết/tuần'])))
    out.pccm = t.map(r => ({ lop: txt(r['Lớp']), mon: txt(r['Môn']), gv: txt(r['Giáo viên']), tiet: num(r['Số tiết/tuần']) }));
  if ((t = table(XLSX, wb, 'GhiChuThayDoi', ['Tuần', 'Lớp', 'Môn', 'Giáo viên', 'Số tiết/tuần'])))
    out.changes = t.map(r => ({ tuan: listText(r['Tuần']), lop: txt(r['Lớp']), mon: txt(r['Môn']), gv: txt(r['Giáo viên']), tiet: num(r['Số tiết/tuần']), note: txt(r['Ghi chú']) }));
  if ((t = table(XLSX, wb, 'GiaoVien', ['Viết tắt', 'Họ và tên', 'Loại'])))
    out.gv = t.map(r => ({ ma: txt(r['Viết tắt']), ten: txt(r['Họ và tên']), loai: txt(r['Loại']), ...('Kiêm nhiệm khác' in r ? { kn: num(r['Kiêm nhiệm khác']) } : {}), ...('Chủ nhiệm' in r ? { cn: num(r['Chủ nhiệm']) } : {}), ...('Định mức' in r ? { dm: num(r['Định mức']) } : {}), ...('Chức vụ' in r ? { cv: txt(r['Chức vụ']) } : {}), ...('Môn được dạy' in r ? { mon: txt(r['Môn được dạy']) } : {}), ...('Môn gần chuyên môn' in r ? { gan: txt(r['Môn gần chuyên môn']) } : {}) }));
  if ((t = table(XLSX, wb, 'Lop', ['Lớp', 'Giáo viên chủ nhiệm', 'Phòng'])))
    out.lop = t.map(r => ({ lop: txt(r['Lớp']), gvcn: txt(r['Giáo viên chủ nhiệm']), phong: txt(r['Phòng']) }));
  if ((t = table(XLSX, wb, 'KhungTuan', ['Lớp', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6'])))
    out.khung = Object.fromEntries(t.map(r => [txt(r['Lớp']), [2, 3, 4, 5, 6, 7].filter(d => d < 7 || 'Thứ 7' in r).map(d => +r['Thứ ' + d] || 0)]));
  if ((t = table(XLSX, wb, 'RangBuocRieng', ['Giáo viên', 'Loại', 'Thứ', 'Tiết', 'Giá trị', 'Mức', 'Thứ tự ưu tiên', 'Tuần'])))
    out.rieng = t.map(r => ({ gv: txt(r['Giáo viên']), loai: txt(r['Loại']), thu: listText(r['Thứ']), tiet: listText(r['Tiết']), val: num(r['Giá trị']), muc: txt(r['Mức']), tt: num(r['Thứ tự ưu tiên']), tuan: listText(r['Tuần']) || 'Tất cả', note: txt(r['Ghi chú']), bat: txt(r['Bật']).toLowerCase() !== 'không' }));
  if ((t = table(XLSX, wb, 'QuyTacChung', ['Quy tắc', 'Mức', 'Thứ tự ưu tiên', 'Tham số'])))
    out.chung = t.map(r => ({ ten: txt(r['Quy tắc']), muc: txt(r['Mức']), tt: num(r['Thứ tự ưu tiên']), val: num(r['Tham số']), note: txt(r['Ghi chú']), bat: txt(r['Bật']).toLowerCase() !== 'không', mien: txt(r['Miễn áp dụng']) }));
  return out;
}

function splitCell(s) {
  const raw = String(s).normalize('NFC').trim();
  let i = raw.lastIndexOf('\n'), j = i;
  if (i < 0) { i = raw.lastIndexOf('-'); j = i; }
  return i < 0 ? null : [txt(raw.slice(0, i).replace(/[-\n]+$/, '')), txt(raw.slice(j + 1))];
}

/* Đọc lưới "TKB toàn phân hiệu": lấy số tiết từng giáo viên trên từng lớp */
function readTimetable(XLSX, wb) {
  const ws = wb.Sheets['TKB toàn phân hiệu'];
  if (!ws) throw new Error('Tệp không có sheet "TKB toàn phân hiệu".');
  const rows = aoa(XLSX, ws);
  const h = rows.findIndex(r => txt(r[1]) === 'Tiết');
  if (h < 0) throw new Error('Không tìm thấy hàng tiêu đề (cột B ghi "Tiết").');
  const cols = [];
  rows[h].forEach((c, i) => { if (i > 1 && txt(c)) cols.push([i, txt(c)]); });
  const count = new Map(), khung = {}, gvcn = {}, bad = [];
  cols.forEach(([, l]) => khung[l] = DAYS.map(() => 0));
  let day = 0;
  for (const r of rows.slice(h + 1)) {
    const m = txt(r[0]).match(/[2-7]/);
    if (m) day = +m[0];
    const p = +r[1];
    if (!day || !Number.isInteger(p) || p < 1) continue;
    if (!DAYS.includes(day) || !PERIODS.includes(p)) { if (cols.some(([i]) => txt(r[i]))) bad.push(`Thứ ${day} tiết ${p}: ngoài số ngày, số tiết đã cấu hình ở tab Đơn vị`); continue; }
    for (const [i, lop] of cols) {
      if (!txt(r[i])) continue;
      khung[lop][day - 2] = Math.max(khung[lop][day - 2], p);
      if (txt(r[i]).toUpperCase() === 'CHÀO CỜ') continue;
      const c = splitCell(r[i]);
      if (!c || !/^[CT]\./.test(c[1])) { bad.push(`${lop} Thứ ${day} tiết ${p}: "${txt(r[i])}"`); continue; }
      const k = [lop, c[0], c[1]].join('|');
      count.set(k, (count.get(k) || 0) + 1);
      if (c[0] === 'SH') gvcn[lop] = c[1];
    }
  }
  const order = cols.map(c => c[1]);
  const pccm = [...count].map(([k, n]) => { const [lop, mon, gv] = k.split('|'); return { lop, mon, gv, tiet: n }; })
    .sort((a, b) => order.indexOf(a.lop) - order.indexOf(b.lop) || (a.mon === 'SH') - (b.mon === 'SH') || a.mon.localeCompare(b.mon, 'vi'));
  if (!pccm.length) throw new Error('Không đọc được tiết nào trong lưới TKB.');
  const out = { pccm, khung, bad };
  const dv = wb.Sheets['Danh sách GV'] && table(XLSX, wb, 'Danh sách GV', ['Họ và tên', 'Viết tắt']);
  if (dv) out.gv = dv.filter(r => /^[CT]\./.test(txt(r['Viết tắt']))).map(r => {
    const note = txt(r['Ghi chú']);
    return { ma: txt(r['Viết tắt']), ten: txt(r['Họ và tên']), loai: /thỉnh/i.test(note) ? 'Thỉnh giảng' : /thai sản/i.test(note) ? 'Nghỉ thai sản' : 'Cơ hữu' };
  });
  const ph = wb.Sheets['Phòng học'] && table(XLSX, wb, 'Phòng học', ['Lớp', 'Phòng học']);
  out.lop = order.map(l => { const r = (ph || []).find(x => txt(x['Lớp']) === l) || {}; return { lop: l, gvcn: gvcn[l] || txt(r['Viết tắt GVCN']), phong: txt(r['Phòng học']) }; });
  return out;
}

function diffPccm(a, b) {
  const map = rows => rows.reduce((m, r) => (m.set(`${r.lop} · ${r.mon} · ${r.gv}`, (m.get(`${r.lop} · ${r.mon} · ${r.gv}`) || 0) + (+r.tiet || 0)), m), new Map());
  const x = map(a), y = map(b), out = [];
  for (const k of new Set([...x.keys(), ...y.keys()]))
    if ((x.get(k) || 0) !== (y.get(k) || 0)) out.push(`${k}: ${x.get(k) || 0} → ${y.get(k) || 0}`);
  return out;
}

/* ---------- Ghi Excel (mẫu nhập) ---------- */
function writeTemplate(XLSX, state) {
  const wb = XLSX.utils.book_new();
  const side = { style: 'thin', color: { rgb: 'B0B0B0' } };
  const style = head => ({ font: { name: 'Times New Roman', sz: 12, bold: head }, alignment: { vertical: 'top', wrapText: true }, border: { top: side, bottom: side, left: side, right: side }, ...(head ? { fill: { fgColor: { rgb: 'D9E1F2' } } } : {}) });
  const add = (name, head, rows, widths) => {
    const data = [head, ...rows];
    const ws = {};
    data.forEach((r, i) => head.forEach((_, j) => {
      const v = r[j] === undefined || r[j] === null ? '' : r[j];
      const cell = v && typeof v === 'object' ? { t: 'n', v: v.v, f: v.f } : typeof v === 'number' ? { t: 'n', v } : { t: 's', v: String(v) };
      cell.s = style(i === 0);
      ws[XLSX.utils.encode_cell({ r: i, c: j })] = cell;
    }));
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: data.length - 1, c: head.length - 1 } });
    ws['!cols'] = widths.map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, name);
  };
  add('PCCM', ['Lớp', 'Môn', 'Giáo viên', 'Số tiết/tuần'], state.pccm.map(r => [r.lop, r.mon, r.gv, r.tiet]), [10, 12, 16, 14]);
  add('GhiChuThayDoi', ['Tuần', 'Lớp', 'Môn', 'Giáo viên', 'Số tiết/tuần', 'Ghi chú'], state.changes.map(r => [r.tuan, r.lop, r.mon, r.gv, r.tiet, r.note]), [12, 10, 12, 16, 14, 40]);
  const last = Math.max(state.pccm.length + 1, 1000), tc = byTeacher(state.pccm);
  add('Đối chiếu', ['Giáo viên', 'Số tiết/tuần'], state.gv.map((g, i) => [g.ma, { v: tc[g.ma] || 0, f: `SUMIFS(PCCM!$D$2:$D$${last},PCCM!$C$2:$C$${last},A${i + 2})` }]), [16, 14]);
  add('GiaoVien', ['Viết tắt', 'Họ và tên', 'Loại', 'Kiêm nhiệm khác', 'Chủ nhiệm', 'Định mức', 'Chức vụ', 'Môn được dạy', 'Môn gần chuyên môn'], state.gv.map(g => [g.ma, g.ten, g.loai, g.kn ?? '', g.cn ?? '', g.dm ?? '', g.cv ?? '', g.mon ?? '', g.gan ?? '']), [16, 30, 18, 18, 12, 12, 16, 24, 20]);
  add('Lop', ['Lớp', 'Giáo viên chủ nhiệm', 'Phòng'], state.lop.map(l => [l.lop, l.gvcn, l.phong]), [10, 24, 10]);
  add('KhungTuan', ['Lớp', ...DAYS.map(d => 'Thứ ' + d)], state.lop.map(l => [l.lop, ...DAYS.map((d, i) => (state.khung[l.lop] || [])[i] || 0)]), [10, ...DAYS.map(() => 9)]);
  add('RangBuocRieng', ['Giáo viên', 'Loại', 'Thứ', 'Tiết', 'Giá trị', 'Mức', 'Thứ tự ưu tiên', 'Tuần', 'Ghi chú', 'Bật'], state.rieng.map(r => [r.gv, r.loai, r.thu, r.tiet, r.val, r.muc, r.tt, r.tuan, r.note, r.bat === false ? 'Không' : 'Có']), [14, 22, 12, 12, 10, 12, 10, 10, 40, 8]);
  add('QuyTacChung', ['Quy tắc', 'Mức', 'Thứ tự ưu tiên', 'Tham số', 'Ghi chú', 'Bật', 'Miễn áp dụng'], state.chung.map(r => [r.ten, r.muc, r.tt, r.val, r.note, r.bat === false ? 'Không' : 'Có', r.mien]), [55, 12, 10, 10, 55, 8, 22]);
  add('DonVi', ['Mã', 'Giá trị'], Object.entries(unit).map(([k, v]) => [k, k === 'thu7' ? (v ? 'Có' : 'Không') : v]), [16, 50]);
  return wb;
}

const api = { UNIT, U: () => unit, useUnit, cleanUnit, solverUnit, fileTag, words, DAYS, PERIODS, AFTER, allSlots, CHIEU, CHIEU_DEFAULT, chiRows, chiSessions, chiDays, TYPES, LEVELS, emptyState, numberList, inWeek, effective, validate, capacity, byClass, byTeacher, slotsOfClass, isTemplate, isTimetable, readTemplate, readTimetable, diffPccm, writeTemplate, exempt, num, txt, defaultRules, sortTeachers, duties, norm };
if (typeof module !== 'undefined') module.exports = api; else root.Core = api;
})(this);
