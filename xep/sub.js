/* Dạy thay, đổi giờ khi giáo viên nghỉ (theo đặc tả quy tắc phân công). Không phụ thuộc giao diện. */
(function (root) {
'use strict';
const C = typeof module !== 'undefined' ? require('./core.js') : root.Core;

const LOAI = { CONG_TAC: ['Công tác (không thù lao)', false], BOI_DUONG: ['Được cử đi bồi dưỡng', false], KHAM_CHUA_BENH: ['Khám, chữa bệnh có xác nhận', false],
  THAI_SAN_NAM: ['Thai sản (nam)', false], THAI_SAN_NU: ['Thai sản (nữ)', false], VIEC_RIENG: ['Việc riêng hoặc khác', true] };
const STATUS = { de_xuat: 'Đề xuất', cho_dong_y: 'Chờ đồng ý', da_duyet: 'Đã duyệt', da_thuc_hien: 'Đã thực hiện', huy: 'Huỷ' };
const APPROVED = ['da_duyet', 'da_thuc_hien'];
const TIER = { 1: 'Dạy thay cùng môn (đang thiếu giờ)', 2: 'Dạy thay cùng môn (đủ giờ)', 3: 'Dạy thay gần chuyên môn', 4: 'Đổi giờ', 5: 'Chuyển tiết sang buổi sau', 6: 'Ban Giám đốc dạy thay (chọn tay)', 7: 'Chưa có phương án' };
const key = (lop, d, p) => `${lop}|${d}|${p}`;
const at = (w, d, p) => w * 100 + d * 10 + p;
const cfgOf = state => ({ soTuanTim: 2, tuanNghi: '', ngayNghi: '', ...(state.cfg || {}) });

/* ---------- Môn ---------- */
function subject(mon, lopSubjects) {
  const m = C.txt(mon).replace(/^Lí/, 'Lý').replace(/^Hóa/, 'Hoá');
  /* chuyên đề chung của một nhóm môn (ví dụ CNCĐ): lấy môn trong nhóm mà lớp đang học */
  const gop = C.words(C.U().gop), own = gop.filter(x => !/CĐ$/.test(x));
  if (/CĐ$/.test(m) && gop.includes(m) && own.length) return [...own].reverse().find(x => lopSubjects && lopSubjects.has(x)) || own[0];
  return m.replace(/CĐ$/, '');
}
const subjectList = s => C.txt(s).split(/[,;]/).map(x => x.trim()).filter(Boolean).map(x => subject(x));

/* Môn được dạy của một người: ô "Môn được dạy" nếu có ghi; để trống thì lấy theo phân công chuyên môn (trừ SH) */
function assigned(state, ma) {
  const out = new Set();
  for (const r of state.pccm.concat(state.changes || [])) {
    if (r.gv !== ma || !r.mon || r.mon === 'SH') continue;
    out.add(subject(r.mon, new Set(state.pccm.filter(x => x.lop === r.lop).map(x => x.mon))));
  }
  return [...out].sort((a, b) => a.localeCompare(b, 'vi'));
}
const teachable = (state, g) => { const own = subjectList(g.mon); return own.length ? own : assigned(state, g.ma); };

/* ---------- Lịch và TKB nguồn ---------- */
const iso = d => d.toISOString().slice(0, 10);
function weekStart(state, w) {
  const own = (state.kho[w] && state.kho[w].start) || (state.weeks[w] && state.weeks[w].start);
  if (own) return own;
  const known = [...Object.entries(state.kho), ...Object.entries(state.weeks)].filter(([, v]) => v.start).map(([k, v]) => [+k, v.start]);
  if (!known.length) return '';
  const [k, s] = known.sort((a, b) => Math.abs(a[0] - w) - Math.abs(b[0] - w))[0];
  const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 7 * (w - k)); return iso(d);
}
function dateOf(state, w, d) {
  const s = weekStart(state, w); if (!s) return '';
  const x = new Date(s + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + d - 2); return iso(x).split('-').reverse().join('/');
}
const holidayWeek = (state, w) => { const s = C.txt(cfgOf(state).tuanNghi); return s !== '' && C.inWeek(s, w); };
function holiday(state, w, d) {
  if (holidayWeek(state, w)) return true;
  const day = dateOf(state, w, d);
  return !!day && C.txt(cfgOf(state).ngayNghi).split(/[,;\s]+/).filter(Boolean).some(x => x.split('/').map(n => n.padStart(2, '0')).join('/') === day);
}
/* TKB đã chốt là chính thức; chưa có thì mượn TKB gần nhất và gắn nhãn tạm */
function base(state, w) {
  if (state.kho[w]) return { ...state.kho[w], tam: false };
  const own = state.weeks[w] && state.weeks[w].result;
  if (own) return { ...own, tam: true, from: +w };
  const pick = obj => Object.keys(obj).map(Number).filter(k => obj[k]).sort((a, b) => (a > w) - (b > w) || Math.abs(a - w) - Math.abs(b - w))[0];
  const k = pick(state.kho);
  if (k !== undefined) return { ...state.kho[k], tam: true, from: k };
  const r = Object.fromEntries(Object.entries(state.weeks).filter(([, v]) => v.result).map(([x, v]) => [x, v.result]));
  const j = pick(r);
  return j === undefined ? null : { ...r[j], tam: true, from: j };
}

/* Áp các điều chỉnh của tuần w lên lưới TKB (không sửa lưới gốc) */
function apply(grid, list, w) {
  const g = { ...grid };
  for (const a of list) {
    if (a.tuan === w) {
      const k = key(a.lop, a.thu, a.tiet);
      if ((a.kieu === 'thay' || a.kieu === 'bgd') && a.gv) g[k] = [a.mon, a.gv];
      else if (a.kieu === 'doi') g[k] = [a.tra.mon, a.gv];
      else if (a.kieu === 'chuyen' || a.kieu === 'none') delete g[k];
      else if (a.kieu === 'quanly' && g[k] && a.mon === 'SH') g[k] = ['SH', a.gv];
    }
    if (a.tra && a.tra.tuan === w && (a.kieu === 'doi' || a.kieu === 'chuyen')) g[key(a.lop, a.tra.thu, a.tra.tiet)] = [a.mon, a.gvNghi];
  }
  return g;
}
const live = list => list.filter(a => a.trangThai !== 'huy');
const approved = list => list.filter(a => APPROVED.includes(a.trangThai));

function onLeave(state, gv, w, d, p) {
  const t = at(w, d, p);
  return state.nghi.some(s => !s.huy && s.gv === gv && at(s.tw, s.td, s.tp) <= t && t <= at(s.dw, s.dd, s.dp));
}

/* ---------- Ngữ cảnh tính toán ---------- */
function context(state, list) {
  const bases = new Map(), grids = new Map(), info = Object.fromEntries(state.gv.filter(g => g.ma).map(g => [g.ma, g]));
  const getBase = w => { if (!bases.has(w)) bases.set(w, base(state, w)); return bases.get(w); };
  const grid = w => { if (!grids.has(w)) grids.set(w, apply((getBase(w) || { grid: {} }).grid, list, w)); return grids.get(w); };
  const lops = w => (getBase(w) || { lop: [] }).lop.map(l => l.lop);
  const teaching = (gv, w, d, p) => { const g = grid(w); return lops(w).some(l => { const v = g[key(l, d, p)]; return v && v[1] === gv; }); };
  const isHead = (gv, w) => (getBase(w) || { lop: [] }).lop.some(l => l.gvcn === gv);
  const busy = (gv, w, d, p) => teaching(gv, w, d, p) || (d === C.U().chaoCoThu && p === C.U().chaoCoTiet && !!(getBase(w) || {}).chaoCo && isHead(gv, w)) ||
    list.some(a => a.kieu === 'quanly' && a.gv === gv && a.tuan === w && a.thu === d && a.tiet === p);
  const taught = (gv, w) => Object.values(grid(w)).filter(v => v[1] === gv && v[0] !== 'SH').length;
  const total = (gv, w) => { const g = info[gv] || { ma: gv }, x = C.duties(g, isHead(gv, w)); return taught(gv, w) + x.tong; };
  const present = (gv, w, d) => C.PERIODS.filter(p => busy(gv, w, d, p));
  const classSubjects = (w, lop) => new Set([...state.pccm.filter(r => r.lop === lop).map(r => r.mon), ...Object.entries(grid(w)).filter(([k]) => k.startsWith(lop + '|')).map(([, v]) => v[0])]);
  return { state, list, info, base: getBase, grid, lops, busy, taught, total, present, classSubjects, isHead };
}
const regular = g => g && g.ma && (!g.loai || g.loai === 'Cơ hữu');

/* ---------- Các tiết cần xử lý của một phiếu nghỉ ---------- */
function lessons(state, slip) {
  const out = [];
  for (let w = slip.tw; w <= slip.dw; w++) {
    const b = base(state, w); if (!b) continue;
    const inSlip = (d, p) => at(slip.tw, slip.td, slip.tp) <= at(w, d, p) && at(w, d, p) <= at(slip.dw, slip.dd, slip.dp);
    for (const d of C.DAYS) {
      if (holiday(state, w, d)) continue;
      for (const p of C.PERIODS) {
        if (!inSlip(d, p)) continue;
        for (const l of b.lop) {
          const v = b.grid[key(l.lop, d, p)];
          if (v && v[1] === slip.gv) out.push({ tuan: w, thu: d, tiet: p, lop: l.lop, mon: v[0], tam: b.tam });
          else if (d === C.U().chaoCoThu && p === C.U().chaoCoTiet && b.chaoCo && l.gvcn === slip.gv) out.push({ tuan: w, thu: d, tiet: p, lop: l.lop, mon: 'CHÀO CỜ', tam: b.tam });
        }
      }
    }
  }
  return out;
}

/* ---------- Ứng viên cho một tiết ---------- */
function candidates(state, slip, L, list) {
  const x = context(state, list), cfg = cfgOf(state), A = slip.gv, w = L.tuan;
  const b = x.base(w); if (!b) return [];
  const subs = x.classSubjects(w, L.lop), mon = subject(L.mon, subs);
  const pay = LOAI[slip.loai] ? LOAI[slip.loai][1] : true;
  const taughtClass = gv => Object.entries(b.grid).some(([k, v]) => k.startsWith(L.lop + '|') && v[1] === gv);
  const times = gv => state.dc.filter(a => a.gv === gv && (a.kieu === 'thay' || a.kieu === 'bgd') && APPROVED.includes(a.trangThai)).length;
  const free = gv => !x.busy(gv, w, L.thu, L.tiet) && !onLeave(state, gv, w, L.thu, L.tiet);
  const limit = gv => { const n = C.norm(x.info[gv]); return n === '' ? Infinity : n * C.U().tranPT / 100; };
  const rank = (gv, after) => { const n = C.norm(x.info[gv]), t = x.total(gv, w); return [n !== '' && t < n ? 0 : 1, taughtClass(gv) ? 0 : 1, x.present(gv, w, L.thu).length ? 0 : 1, t, times(gv), after || 0]; };
  const teachers = state.gv.filter(g => regular(g) && g.ma !== A);
  if (L.mon === 'SH' || L.mon === 'CHÀO CỜ')
    return teachers.filter(g => !g.cv && free(g.ma)).map(g => ({ kieu: 'quanly', bac: 0, gv: g.ma, tra: null, tong: x.total(g.ma, w), r: rank(g.ma) })).sort(order);
  const out = [];
  const sub = (g, field) => (field === 'mon' ? teachable(state, g) : subjectList(g[field])).includes(mon);
  for (const g of teachers) {
    if (!free(g.ma) || x.total(g.ma, w) + 1 > limit(g.ma)) continue;
    const n = C.norm(g), t = x.total(g.ma, w);
    if (g.cv) { if (sub(g, 'mon')) out.push({ kieu: 'bgd', bac: 6, gv: g.ma, tra: null, tong: t + 1, r: rank(g.ma) }); continue; }
    if (sub(g, 'mon')) out.push({ kieu: 'thay', bac: n !== '' && t < n ? 1 : 2, gv: g.ma, tra: null, tong: t + 1, r: rank(g.ma) });
    else if (sub(g, 'gan')) out.push({ kieu: 'thay', bac: 3, gv: g.ma, tra: null, tong: t + 1, r: rank(g.ma) });
  }
  /* gần chuyên môn chỉ dùng khi không ai cùng môn dạy được */
  if (out.some(o => o.bac < 3)) for (let i = out.length - 1; i >= 0; i--) if (out[i].bac === 3) out.splice(i, 1);

  if (pay || slip.dongY) {
    const end = at(slip.dw, slip.dd, slip.dp);
    const touched = new Set(live(list).flatMap(a => [a.tra && `${a.tra.tuan}|${key(a.lop, a.tra.thu, a.tra.tiet)}`, `${a.tuan}|${key(a.lop, a.thu, a.tiet)}`].filter(Boolean)));
    let weeks = 0, move = false;
    for (let w2 = w; weeks <= cfg.soTuanTim && w2 <= slip.dw + 20; w2++) {
      if (w2 > w && holidayWeek(state, w2)) continue;
      weeks++;
      const b2 = x.base(w2); if (!b2) continue;
      const g2 = x.grid(w2);
      for (const d of C.DAYS) {
        if (holiday(state, w2, d)) continue;
        const attends = C.PERIODS.filter(p => b2.grid[key(L.lop, d, p)]);
        for (const p of C.PERIODS) {
          if (at(w2, d, p) <= end || touched.has(`${w2}|${key(L.lop, d, p)}`)) continue;
          if (x.busy(A, w2, d, p) || onLeave(state, A, w2, d, p)) continue;
          const v = g2[key(L.lop, d, p)];
          const after = at(w2, d, p);
          if (!v) {
            if (!move && attends.length) { out.push({ kieu: 'chuyen', bac: 5, gv: '', tra: { tuan: w2, thu: d, tiet: p, mon: '' }, tong: x.total(A, w), r: [0, 0, 0, 0, 0, after] }); move = true; }
            continue;
          }
          const B = v[1], g = x.info[B];
          if (v[0] === 'SH' || v[0] === 'CHÀO CỜ' || B === A || !regular(g) || g.cv || !free(B)) continue;
          if (x.total(B, w) + (w2 === w ? 0 : 1) > limit(B)) continue;
          /* nghỉ đột xuất: không bắt người khác đến sớm hơn lịch của họ */
          if (slip.dotXuat && !x.present(B, w, L.thu).some(q => q <= L.tiet)) continue;
          out.push({ kieu: 'doi', bac: 4, gv: B, tra: { tuan: w2, thu: d, tiet: p, mon: v[0] }, tong: x.total(B, w) + (w2 === w ? 0 : 1), r: rank(B, after) });
        }
      }
    }
  }
  return out.map(o => ({ ...o, order: (pay ? [4, 5, 1, 2, 3, 6] : [1, 2, 3, 4, 5, 6]).indexOf(o.bac) })).sort(order);
}
function order(a, b) {
  if ((a.order || 0) !== (b.order || 0)) return (a.order || 0) - (b.order || 0);
  for (let i = 0; i < a.r.length; i++) if (a.r[i] !== b.r[i]) return a.r[i] - b.r[i];
  return a.gv.localeCompare(b.gv, 'vi') || (a.tra && b.tra ? at(a.tra.tuan, a.tra.thu, a.tra.tiet) - at(b.tra.tuan, b.tra.thu, b.tra.tiet) : 0);
}

function warnings(state, slip, L, o, list) {
  const out = [];
  if (L.tam) out.push('TKB tạm (tuần chưa chốt)');
  if (!o.gv || o.kieu === 'quanly') return out;
  const x = context(state, list.concat(entry(state, slip, L, o, 'x'))), g = x.info[o.gv], n = C.norm(g);
  if (n !== '') {
    let over = 0;
    for (const w of new Set([...Object.keys(state.kho).map(Number), L.tuan])) over += Math.max(0, x.total(o.gv, w) - n);
    if (over > C.U().tranNam) out.push(`Luỹ kế dạy thêm dự kiến ${over} tiết, vượt ${C.U().tranNam}`);
  }
  return out;
}
function entry(state, slip, L, o, id) {
  const pay = LOAI[slip.loai] ? LOAI[slip.loai][1] : true;
  return { id, phieu: slip.id, tuan: L.tuan, thu: L.thu, tiet: L.tiet, lop: L.lop, mon: L.mon, gvNghi: slip.gv, kieu: o.kieu, bac: o.bac, gv: o.gv, tra: o.tra, tong: o.tong ?? '',
    canDongY: (o.kieu === 'doi' || o.kieu === 'chuyen') && !pay, canhBao: [], trangThai: 'de_xuat' };
}
const NONE = { kieu: 'none', bac: 7, gv: '', tra: null };

/* Đề xuất cho cả phiếu: tiết ít ứng viên xếp trước, có quay lui. Bậc 6 không tự chọn. */
function propose(state, slip) {
  const others = live(state.dc).filter(a => a.phieu !== slip.id);
  const auto = (L, list) => candidates(state, slip, L, list).filter(o => o.bac !== 6);
  const todo = lessons(state, slip).map(L => ({ L, n: auto(L, others).length })).sort((a, b) => a.n - b.n).map(t => t.L);
  let nodes = 0, best = null;
  const run = (i, chosen, missing) => {
    if (best && missing >= best.missing) return false;
    if (i === todo.length) { best = { chosen: chosen.slice(), missing }; return missing === 0; }
    const L = todo[i], opts = auto(L, others.concat(chosen));
    for (const o of opts.slice(0, 4)) {
      if (++nodes > 400 && best) return false;
      chosen.push(entry(state, slip, L, o, `${slip.id}-${i}`));
      const ok = run(i + 1, chosen, missing);
      chosen.pop();
      if (ok) return true;
    }
    if (!opts.length || nodes <= 400) { chosen.push(entry(state, slip, L, NONE, `${slip.id}-${i}`)); const ok = run(i + 1, chosen, missing + 1); chosen.pop(); if (ok) return true; }
    return false;
  };
  run(0, [], 0);
  const res = (best ? best.chosen : []).sort((a, b) => at(a.tuan, a.thu, a.tiet) - at(b.tuan, b.thu, b.tiet) || a.lop.localeCompare(b.lop));
  for (const a of res) {
    const rest = others.concat(res.filter(x => x !== a));
    a.canhBao = warnings(state, slip, { ...a, tam: (base(state, a.tuan) || {}).tam }, a, rest);
    if (a.kieu === 'none') a.canhBao.push(reason(state, slip, a));
  }
  return res;
}
function reason(state, slip, a) {
  const b = base(state, a.tuan), mon = subject(a.mon, context(state, []).classSubjects(a.tuan, a.lop));
  const same = state.gv.filter(g => regular(g) && g.ma !== slip.gv && teachable(state, g).includes(mon));
  const pay = LOAI[slip.loai] ? LOAI[slip.loai][1] : true;
  return [!b ? 'chưa có TKB' : null, same.length ? `người cùng môn ${mon} đều bận, nghỉ hoặc vượt ${C.U().tranPT}% định mức` : `chưa có giáo viên nào khác được ghi dạy môn ${mon}`,
    pay || slip.dongY ? 'không còn tiết đổi phù hợp' : 'người nghỉ chưa đồng ý đổi giờ'].filter(Boolean).join('; ');
}

/* TKB gốc đã đổi so với lúc đề xuất */
function mismatch(state, a) {
  const b = base(state, a.tuan); if (!b) return true;
  if (a.mon !== 'CHÀO CỜ') { const v = b.grid[key(a.lop, a.thu, a.tiet)]; if (!v || v[0] !== a.mon || v[1] !== a.gvNghi) return true; }
  if (a.tra) {
    const b2 = base(state, a.tra.tuan), v = b2 && b2.grid[key(a.lop, a.tra.thu, a.tra.tiet)];
    if (a.kieu === 'doi' && (!v || v[0] !== a.tra.mon || v[1] !== a.gv)) return true;
    if (a.kieu === 'chuyen' && v) return true;
  }
  return false;
}

const stale = (state, a) => a.trangThai !== 'huy' && a.trangThai !== 'da_thuc_hien' && mismatch(state, a);
/* Chỉ áp dòng đã duyệt còn khớp TKB gốc ở cả hai đầu, không ghi đè TKB đã xếp lại */
const usable = state => approved(state.dc).filter(a => !mismatch(state, a));

/* Số lần dạy thay, đổi giờ đã duyệt của từng người trong tuần w */
function counts(dc, w) {
  const out = {}, add = (gv, k) => { if (!gv) return; (out[gv] = out[gv] || { thay: 0, doi: 0 })[k]++; };
  for (const a of approved(dc)) {
    if (a.tuan === w && (a.kieu === 'thay' || a.kieu === 'bgd')) add(a.gv, 'thay');
    if (a.tuan === w && (a.kieu === 'doi' || a.kieu === 'chuyen')) { add(a.gvNghi, 'doi'); add(a.gv, 'doi'); }
  }
  return out;
}

const api = { LOAI, STATUS, TIER, NONE, key, cfgOf, subject, subjectList, assigned, teachable, weekStart, dateOf, holiday, base, apply, live, approved, onLeave, lessons, candidates, propose, entry, warnings, reason, mismatch, stale, usable, counts, context };
if (typeof module !== 'undefined') module.exports = api; else root.Sub = api;
})(this);
