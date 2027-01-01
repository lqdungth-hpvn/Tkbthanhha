/* Xuất TKB theo bố cục mẫu "TKB toàn phân hiệu": Thứ | Buổi | Tiết | các lớp.
   mode 'full'   : admin, 6 sheet (TKB, Xem theo lớp, Xem theo GV, Tổng hợp GV, Danh sách GV, Phòng học), công thức nối nhau.
   mode 'viewer' : người xem, 3 sheet (TKB, Xem theo lớp, Xem theo GV); tra cứu nằm trong cột ẩn của chính sheet.
   mode 'tkb'    : một sheet TKB (giá trị tĩnh), dùng cho xuất theo đợt kèm mục lục.
   Buổi chiều của một thứ chỉ hiện khi thứ đó có tiết chiều được phân công. Có mục cho tkb-data.json. */
(function (root) {
'use strict';
const C = typeof module !== 'undefined' ? require('./core.js') : root.Core;
const duty = (g, isGvcn) => C.duties(g, isGvcn);
/* chỉ số ngày (từ 0) theo cấu hình đơn vị */
const dayIdx = () => C.DAYS.map((d, i) => i);
/* SPLIT: số tiết sáng. Tiết chiều có số tiết > SPLIT. CHI_D: chỉ số ngày có tiết chiều. CHI_K: số tiết chiều lớn nhất */
let SPLIT = 0, CHI_D = new Set(), CHI_K = 0;
const tNo = k => +k.split('|')[2];
const syncCfg = data => {
  SPLIT = C.PERIODS.length;
  const ks = Object.keys(data.grid);
  CHI_D = new Set(ks.filter(k => tNo(k) > SPLIT).map(k => +k.split('|')[1] - 2));
  CHI_K = Math.max(0, ...ks.map(k => tNo(k) - SPLIT));
};
/* chỉ số tiết (từ 0) của cả lưới: tiết sáng, rồi tiết chiều */
const perIdx = () => Array.from({ length: SPLIT + CHI_K }, (_, i) => i);
const sessions = (d, N) => (CHI_D.has(d) && N > SPLIT ? [[0, SPLIT], [SPLIT, N]] : [[0, N]]);
const gapOf = arr => { const on = arr.map((v, i) => (v ? i : -1)).filter(i => i >= 0); return on.length ? on[on.length - 1] - on[0] + 1 - arr.reduce((a, b) => a + b, 0) : 0; };
const FONT = 'Times New Roman', COLS = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const T = "'TKB toàn phân hiệu'", PH = "'Phòng học'", DS = "'Danh sách GV'";
/* cột lớp đầu tiên là D (A: Thứ, B: Buổi, C: Tiết) */
const CC = 3;
/* chiều rộng cột của sheet xem theo lớp / GV */
const VW = 28;

function dates(start) {
  const [y, m, d] = start.split('-').map(Number);
  return dayIdx().map(i => { const x = new Date(Date.UTC(y, m - 1, d + i)); return { dm: `${String(x.getUTCDate()).padStart(2, '0')}/${String(x.getUTCMonth() + 1).padStart(2, '0')}`, y: x.getUTCFullYear() }; });
}
const usedDays = data => dayIdx().filter(d => Object.keys(data.grid).some(k => +k.split('|')[1] === d + 2));
function title(data) {
  const ds = dates(data.start), u = usedDays(data), a = ds[u[0] || 0], b = ds[u.length ? u[u.length - 1] : ds.length - 1];
  return `Tuần ${data.week} (${a.dm}/${a.y} - ${b.dm}/${b.y})`;
}
const cellText = v => !v ? '' : v[1] ? `${v[0]}\n${v[1]}` : v[0];
const isoVi = iso => iso.split('-').reverse().join('/');
const isoAdd = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); };
/* số dòng ước lượng của một ô, và chiều cao dòng vừa chữ */
const textLines = (text, width, size) => {
  const cap = Math.max(4, Math.floor(width * 11 / size));
  return String(text == null ? '' : text).split('\n').reduce((a, s) => a + Math.max(1, Math.ceil(s.length / cap)), 0);
};
const rowH = (texts, width, size, min) => Math.max(min, Math.ceil(Math.max(1, ...texts.map(t => textLines(t, width, size))) * size * 1.35) + 8);

/* Nhãn một đợt: "Đợt 11: Từ tuần 14-16 (từ 07/12/2026 đến 25/12/2026), nghỉ ngày ..."
   g = {idx, wFrom, wTo, first, last} với first/last là dữ liệu tuần đầu/cuối của đợt; nghi = ngày nghỉ lễ */
function dotLabel(g, nghi) {
  const ds0 = dates(g.first.start), u0 = usedDays(g.first), ds1 = dates(g.last.start), u1 = usedDays(g.last);
  const a = ds0[u0[0] || 0], b = ds1[u1.length ? u1[u1.length - 1] : ds1.length - 1];
  const lo = g.first.start, hi = isoAdd(g.last.start, 6);
  const hol = (nghi || []).filter(h => h.tu && h.den && h.tu <= hi && h.den >= lo).sort((x, y) => (x.tu < y.tu ? -1 : 1))
    .map(h => (h.tu === h.den ? isoVi(h.tu) : isoVi(h.tu) + '–' + isoVi(h.den)) + (h.ten ? ' (' + h.ten + ')' : ''));
  const wl = g.wFrom === g.wTo ? `Tuần ${g.wFrom}` : `Từ tuần ${g.wFrom}-${g.wTo}`;
  return `${g.idx ? `Đợt ${g.idx}: ` : ''}${wl} (từ ${a.dm}/${a.y} đến ${b.dm}/${b.y})` + (hol.length ? `, nghỉ ngày ${hol.join(', ')}` : '');
}

function workbook(ExcelJS, data, opt = {}) {
  const mode = opt.mode || 'full', VIEW = mode === 'viewer', FULL = mode === 'full';
  syncCfg(data);
  const U = C.U(), DAYS = dayIdx(), PER = perIdx(), N = PER.length, D = DAYS.length, T5 = SPLIT - 1;
  const ccD = U.chaoCoThu - 2, ccP = U.chaoCoTiet - 1;
  const wb = opt.wb || new ExcelJS.Workbook();
  wb.calcProperties.fullCalcOnLoad = true;
  const thin = { style: 'thin' }, box = { top: thin, left: thin, bottom: thin, right: thin };
  const fill = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + c } });
  const center = { horizontal: 'center', vertical: 'middle', wrapText: true };
  const put = (ws, ref, value, o = {}) => {
    const c = ws.getCell(ref);
    c.value = value;
    c.font = { name: FONT, size: o.size || 12, bold: !!o.bold, italic: !!o.italic, color: o.color ? { argb: 'FF' + o.color } : undefined };
    if (o.align !== null) c.alignment = o.align || center;
    if (o.border) c.border = o.border;
    if (o.fill) c.fill = fill(o.fill);
    return c;
  };
  const f = (formula, result) => ({ formula, result });
  const page = (ws, area, extra) => { ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, margins: { left: .3, right: .3, top: .4, bottom: .4, header: .2, footer: .2 }, printArea: area, ...extra }; };
  const name = Object.fromEntries(data.gv.map(g => [g.ma, g.ten]));
  const lops = data.lop, n = lops.length, gvs = data.gv, m = gvs.length;
  const gvcnOf = code => lops.find(l => l.gvcn === code);
  const colOf = i => COLS(CC + i);            // cột của lớp thứ i
  const C0 = colOf(0), Lc = colOf(n - 1), Z = COLS(D), HL = COLS(Math.max(CC + n - 1, 10));
  /* một lưới cho cả sáng và chiều: cell(lớp, ngày chỉ số, tiết chỉ số từ 0) */
  const cell = (lop, d, p) => data.grid[`${lop}|${d + 2}|${p + 1}`];
  const when = opt.label || title(data);

  /* Tra cứu cho các sheet xem: sheet Phòng học / Danh sách GV (full), hoặc cột ẩn trên chính sheet xem (viewer) */
  const L0 = 2 * D + 4, lk = i => COLS(L0 + i);
  const LS = VIEW ? { pre: '', lop: lk(0), ten: lk(1), phong: lk(2), ma: lk(3) } : { pre: PH + '!', lop: 'A', ten: 'B', phong: 'C', ma: 'D' };
  const TS = VIEW ? { pre: '', ma: lk(4), ten: lk(5) } : { pre: DS + '!', ten: 'B', ma: 'D' };
  const rg = (s, col, k) => `${s.pre}$${col}$2:$${col}$${k + 1}`;
  const putLk = (s, i, r, v) => put(s, lk(i) + (r + 2), v, { align: null });
  const writeLops = s => lops.forEach((l, r) => { putLk(s, 0, r, l.lop); putLk(s, 1, r, name[l.gvcn] || ''); putLk(s, 2, r, l.phong); putLk(s, 3, r, l.gvcn); });
  const writeTeachers = s => gvs.forEach((g, r) => { putLk(s, 4, r, g.ma); putLk(s, 5, r, g.ten); });
  const hideLk = s => { for (let i = 0; i < 6; i++) s.getColumn(L0 + i + 1).hidden = true; };

  /* Bố cục hàng: sáng 1..SPLIT; chiều chỉ với ngày có tiết chiều */
  const LAY = [];
  DAYS.forEach(d => {
    for (let p = 0; p < SPLIT; p++) LAY.push({ d, p, buoi: 'Sáng', label: p + 1 });
    if (CHI_D.has(d)) for (let k = 0; k < CHI_K; k++) LAY.push({ d, p: SPLIT + k, buoi: 'Chiều', label: k + 1 });
  });
  const rowOf = new Map(LAY.map((e, i) => [e.d + '|' + e.p, 6 + i]));
  /* vùng dòng của từng ngày và từng buổi (để gộp ô) */
  const span = new Map();
  LAY.forEach((e, i) => {
    const r = 6 + i;
    for (const k of ['d' + e.d, e.d + '|' + e.buoi]) { const s = span.get(k); span.set(k, s ? [s[0], r] : [r, r]); }
  });
  const lastRow = 5 + LAY.length;

  /* 1. TKB toàn phân hiệu */
  const ws = wb.addWorksheet(opt.name || 'TKB toàn phân hiệu', { views: [{ state: 'frozen', xSplit: 3, ySplit: 5 }] });
  ws.getColumn(1).width = 9; ws.getColumn(2).width = 8; ws.getColumn(3).width = 7;
  for (let i = 0; i < n; i++) ws.getColumn(CC + 1 + i).width = 15.5;
  const rightCol = COLS(Math.max(CC + 1, CC + n - 6));
  ws.mergeCells('A1:C1'); put(ws, 'A1', U.tenTrungTam.toUpperCase(), { bold: true, align: { horizontal: 'left' } });
  ws.mergeCells(`${rightCol}1:${HL}1`);
  if (opt.label) { put(ws, `${rightCol}1`, opt.label, { size: 11, bold: true, italic: true, align: { horizontal: 'right', vertical: 'middle', wrapText: true } }); ws.getRow(1).height = 30; }
  else put(ws, `${rightCol}1`, 'Từ ' + when.charAt(0).toLowerCase() + when.slice(1), { italic: true, align: { horizontal: 'right' } });
  ws.mergeCells(`A2:${HL}2`); put(ws, 'A2', `THỜI KHOÁ BIỂU NĂM HỌC ${U.namHoc} - ${U.buoiHoc.toUpperCase()}`, { size: 18, bold: true, color: '1F3864' });
  ws.mergeCells(`A3:${HL}3`); put(ws, 'A3', U.dongDiaDiem, { size: 14, bold: true });
  ws.mergeCells('A4:C4'); put(ws, 'A4', 'Phòng/GVCN', { size: 11, border: box, fill: 'D9E1F2' });
  put(ws, 'A5', 'Thứ', { size: 11, bold: true, border: box, fill: 'D9E1F2' });
  put(ws, 'B5', 'Buổi', { size: 11, bold: true, border: box, fill: 'D9E1F2' });
  put(ws, 'C5', 'Tiết', { size: 11, bold: true, border: box, fill: 'D9E1F2' });
  lops.forEach((l, i) => {
    const c = colOf(i);
    const head = `${l.phong} - ${l.gvcn}`;
    put(ws, c + '4', FULL ? f(`${PH}!C${i + 2}&" - "&${PH}!D${i + 2}`, head) : head, { size: 11, border: box, fill: 'D9E1F2' });
    put(ws, c + '5', l.lop, { size: 11, bold: true, border: box, fill: 'D9E1F2' });
  });
  LAY.forEach((e, i) => {
    const r = 6 + i, day = span.get('d' + e.d), blk = span.get(e.d + '|' + e.buoi);
    const top = i === 0 || LAY[i - 1].d !== e.d ? { style: 'medium' } : thin;
    const border = { ...box, top };
    /* dòng cao đủ cho ô hai dòng (môn + giáo viên), không cắt chữ */
    ws.getRow(r).height = 36;
    put(ws, 'A' + r, r === day[0] ? `Thứ ${e.d + 2}` : null, { size: 11, bold: true, border });
    put(ws, 'B' + r, r === blk[0] ? e.buoi : null, { size: 11, bold: true, border });
    put(ws, 'C' + r, e.label, { size: 11, border });
    lops.forEach((l, k) => {
      const v = cell(l.lop, e.d, e.p);
      put(ws, colOf(k) + r, cellText(v) || null, { size: 11, border, fill: v && v[0] === 'CHÀO CỜ' ? 'FCE4D6' : v && v[0] === 'SH' ? 'E2EFDA' : null });
    });
  });
  DAYS.forEach(d => { const s = span.get('d' + d); if (s) ws.mergeCells(`A${s[0]}:A${s[1]}`); });
  for (const [k, s] of span) if (k.includes('|') && s[0] !== s[1]) ws.mergeCells(`B${s[0]}:B${s[1]}`);
  [24, 34, 27, 26, 24].forEach((h, i) => { if (!(opt.label && i === 0)) ws.getRow(i + 1).height = h; });
  page(ws, `A1:${HL}${lastRow}`);

  /* Hoàn tất: bỏ dyDescent (Excel cắt chữ) và trả về bản để bảo vệ */
  const finish = () => {
    wb.worksheets.forEach(s => { s.properties.dyDescent = undefined; });
    return { wb, protect: async () => { for (const s of ['Xem TKB lớp', 'Xem TKB giáo viên', 'Tổng hợp GV']) { const sh = wb.getWorksheet(s); if (sh) await sh.protect('0000', { spinCount: 1000, formatCells: true, formatColumns: true, formatRows: true }); } } };
  };
  if (mode === 'tkb') return finish();

  /* 2, 3. Xem theo lớp / giáo viên: hàng là tiết sáng và tiết chiều của cả lưới */
  const rowLabel = p => (p < SPLIT ? p + 1 : `Chiều ${p - SPLIT + 1}`);
  const viewSheet = (sheet, heading, widthA, sub, label, choice, list) => {
    const v = wb.addWorksheet(sheet);
    v.getColumn(1).width = widthA; for (let c = 2; c <= D + 1; c++) v.getColumn(c).width = VW;
    v.mergeCells(`A1:${Z}1`); put(v, 'A1', heading, { size: 18, bold: true, color: '1F3864' });
    v.mergeCells(`A2:${Z}2`); put(v, 'A2', sub, { italic: true });
    put(v, 'A3', label, { bold: true });
    const b3 = put(v, 'B3', choice, { bold: true, fill: 'FFF2CC', border: box });
    b3.protection = { locked: false };
    b3.dataValidation = { type: 'list', allowBlank: false, formulae: [list] };
    ['Tiết', ...C.DAYS.map(d => 'Thứ ' + d)].forEach((t, i) => put(v, COLS(i) + '4', t, { bold: true, size: 13, border: box, fill: 'D9E1F2' }));
    for (const p of PER) put(v, 'A' + (5 + p), rowLabel(p), { bold: true, size: 13, border: box });
    [36, 26, 30, 30].forEach((h, i) => v.getRow(i + 1).height = h);
    return v;
  };
  const wide = { verticalCentered: true, margins: { left: .79, right: .79, top: .79, bottom: .79, header: .3, footer: .3 } };
  const first = lops[0];
  const vl = viewSheet('Xem TKB lớp', 'XEM THỜI KHOÁ BIỂU THEO LỚP', 12, f(`"Lớp "&B3&" - Năm học ${U.namHoc} - ${U.buoiHoc} - ${when}"`, `Lớp ${first.lop} - Năm học ${U.namHoc} - ${U.buoiHoc} - ${when}`), 'Chọn lớp:', first.lop, rg(LS, LS.lop, n));
  put(vl, 'C3', 'Phòng học:', { bold: true }); put(vl, 'D3', f(`INDEX(${rg(LS, LS.phong, n)},MATCH($B$3,${rg(LS, LS.lop, n)},0))`, first.phong));
  put(vl, 'E3', 'GVCN:', { bold: true }); put(vl, 'F3', f(`INDEX(${rg(LS, LS.ten, n)},MATCH($B$3,${rg(LS, LS.lop, n)},0))`, name[first.gvcn] || ''));
  const lopTexts = PER.map(() => []);
  for (const p of PER) DAYS.forEach(d => {
    const r = rowOf.get(d + '|' + p);
    if (r === undefined) { put(vl, COLS(d + 1) + (5 + p), null, { size: 13, border: box }); return; }
    const txt = cellText(cell(first.lop, d, p));
    lopTexts[p].push(txt);
    put(vl, COLS(d + 1) + (5 + p), f(`INDEX(${T}!$${C0}$${r}:$${Lc}$${r},MATCH($B$3,${T}!$${C0}$5:$${Lc}$5,0))&""`, txt), { size: 13, border: box });
  });
  for (const p of PER) vl.getRow(5 + p).height = rowH(lopTexts[p], VW, 13, 50);
  if (VIEW) { writeLops(vl); hideLk(vl); }
  page(vl, `A1:${Z}${4 + N}`, wide);

  const g0 = gvs[0].ma;
  const vg = viewSheet('Xem TKB giáo viên', 'XEM THỜI KHOÁ BIỂU THEO GIÁO VIÊN', 17, f(`"Thời khoá biểu GV: "&INDEX(${rg(TS, TS.ten, m)},MATCH($B$3,${rg(TS, TS.ma, m)},0))&" - ${when}"`, `Thời khoá biểu GV: ${gvs[0].ten} - ${when}`), 'Chọn giáo viên:', g0, rg(TS, TS.ma, m));
  let count = 0;
  const gvTexts = PER.map(() => []);
  for (const p of PER) DAYS.forEach(d => {
    const r = rowOf.get(d + '|' + p), cellRef = COLS(d + 1) + (5 + p);
    if (r === undefined) { put(vg, cellRef, null, { size: 13, border: box }); return; }
    const row = `${T}!$${C0}$${r}:$${Lc}$${r}`, helper = COLS(D + 3 + d) + (5 + p);
    const idx = lops.findIndex(l => { const v = cell(l.lop, d, p); return v && v[1] === g0; }) + 1;
    if (idx && cell(lops[idx - 1].lop, d, p)[0] !== 'SH') count++;
    put(vg, helper, f(`SUMPRODUCT((RIGHT(${row},LEN($B$3)+1)=CHAR(10)&$B$3)*(COLUMN(${row})-${CC}))`, idx), { color: 'FFFFFF', align: null });
    const at = `INDEX(${row},${helper})`;
    let formula = `IF(${helper}=0,"",INDEX(${T}!$${C0}$5:$${Lc}$5,${helper})&" "&LEFT(${at},FIND(CHAR(10),${at})-1))`;
    let result = idx ? `${lops[idx - 1].lop} ${cell(lops[idx - 1].lop, d, p)[0]}` : '';
    if (d === ccD && p === ccP && data.chaoCo) {
      formula = `IF(COUNTIF(${rg(LS, LS.ma, n)},$B$3)>0,"CHÀO CỜ ("&INDEX(${rg(LS, LS.lop, n)},MATCH($B$3,${rg(LS, LS.ma, n)},0))&")",${formula})`;
      if (gvcnOf(g0)) result = `CHÀO CỜ (${gvcnOf(g0).lop})`;
    }
    gvTexts[p].push(result);
    put(vg, cellRef, f(formula, result), { size: 13, border: box });
  });
  const tot = 5 + N, box5 = `B5:${Z}${4 + N}`;
  put(vg, 'A' + tot, 'Số tiết thực dạy:', { bold: true }); put(vg, 'B' + tot, f(`COUNTIF(${box5},"?*")-COUNTIF(${box5},"* SH")-COUNTIF(${box5},"CHÀO CỜ*")`, count), { bold: true });
  vg.getRow(tot).height = 30;
  for (const p of PER) vg.getRow(5 + p).height = rowH(gvTexts[p], VW, 13, 46);
  for (let c = D + 2; c <= 2 * D + 3; c++) vg.getColumn(c).hidden = true;
  if (VIEW) { writeLops(vg); writeTeachers(vg); hideLk(vg); }
  page(vg, `A1:${Z}${tot}`, wide);

  if (FULL) {
  /* 4. Tổng hợp GV: số tiết không tính SH và chào cờ; tiết trống, buổi 1 tiết, tiết 5 tính theo thời gian có mặt */
  const th = wb.addWorksheet('Tổng hợp GV', { views: [{ state: 'frozen', xSplit: 3, ySplit: 4 }] });
  /* cột: 4 cột đầu, D cột ngày, rồi các cột cộng từ J0 */
  const J0 = 4 + D, iKn = J0 + 1, iCn = J0 + 2, iTkn = J0 + 3, iTong = J0 + 4, iBuoi = J0 + 5, iGap = J0 + 6, iOne = J0 + 7, iLast = J0 + 8, iHas = J0 + 9, iNote = J0 + 10;
  const LC = COLS(iNote), [cJ, cK, cL, cM] = [J0, iKn, iCn, iTkn].map(COLS), dEnd = COLS(J0 - 1), cP = COLS(iGap), cQ = COLS(iOne), cS = COLS(iHas);
  [5, 24, 11, 9, ...DAYS.map(() => 7), 9, 10, 9, 10, 10, 8, 8, 9, 8, 10, 22].forEach((w, i) => th.getColumn(i + 1).width = w);
  th.mergeCells(`A1:${LC}1`); put(th, 'A1', 'TỔNG HỢP SỐ TIẾT CỦA TỪNG GIÁO VIÊN', { size: 16, bold: true, color: '1F3864' });
  th.mergeCells(`A2:${LC}2`); put(th, 'A2', `${U.tenDiaDiem} - Năm học ${U.namHoc} - ${when}`, { italic: true });
  th.mergeCells(`A3:${LC}3`); put(th, 'A3', 'Số tiết dạy không tính SH và chào cờ. Tiết/tuần = Thực dạy + Kiêm nhiệm. Tiết trống, buổi 1 tiết, tiết 5 tính theo thời gian có mặt tại trường.', { size: 11, italic: true });
  ['STT', 'Họ và tên', 'Viết tắt', 'GVCN lớp', ...C.DAYS.map(d => 'Thứ ' + d), 'Thực dạy', 'Kiêm nhiệm khác', 'Chủ nhiệm', 'Tổng kiêm nhiệm', 'Tổng tiết/tuần', 'Số buổi dạy', 'Tiết trống', 'Buổi chỉ 1 tiết', `Số tiết ${SPLIT}`, `GVCN có tiết Thứ ${U.chaoCoThu}`, 'Ghi chú']
    .forEach((t, i) => put(th, COLS(i) + '4', t, { bold: true, size: 11, border: box, fill: 'D9E1F2' }));
  [32, 24, 22, 50].forEach((h, i) => th.getRow(i + 1).height = h);
  const H = iNote + 2, GAP = H + D * N, PRES = GAP + D; // cột phụ (ẩn)
  const totals = Array(iNote + 1).fill(0);
  gvs.forEach((g, k) => {
    const r = 5 + k, own = lops.filter(l => l.gvcn === g.ma), cl = own[0];
    const at = (d, p) => lops.map(l => cell(l.lop, d, p)).filter(v => v && v[1] === g.ma);
    const grid = DAYS.map(d => PER.map(p => at(d, p).length));
    const taught = DAYS.map(d => PER.reduce((a, p) => a + at(d, p).filter(v => v[0] !== 'SH').length, 0));
    const presence = grid.map((x, d) => { const y = x.slice(); if (d === ccD && cl && data.chaoCo) y[ccP]++; return y; });
    const num = presence.map(x => x.reduce((a, b) => a + b, 0));
    const gap = presence.map((x, d) => sessions(d, N).reduce((a, [s, e]) => a + gapOf(x.slice(s, e)), 0));
    DAYS.forEach(d => {
      const h = p => COLS(H + d * N + p) + r;
      grid[d].forEach((v, p) => {
        const gr = rowOf.get(d + '|' + p);
        if (gr === undefined) { put(th, h(p), v, { align: null }); return; }
        put(th, h(p), f(`SUMPRODUCT((RIGHT(${T}!$${C0}$${gr}:$${Lc}$${gr},LEN($C${r})+1)=CHAR(10)&$C${r})*1)`, v), { align: null });
      });
      const has = p => d === ccD && p === ccP && data.chaoCo ? `(${h(p)}+($D${r}<>""))>0` : `${h(p)}>0`;
      /* tiết cuối và tiết đầu có mặt */
      const pres = COLS(PRES + d) + r, gc = COLS(GAP + d) + r;
      put(th, pres, f(`SUM(${h(0)}:${h(N - 1)})` + (d === ccD && data.chaoCo ? `+($D${r}<>"")` : ''), num[d]), { align: null });
      /* tiết trống tính riêng cho từng buổi */
      const parts = sessions(d, N).map(([s, e]) => {
        let lastF = String(s), firstF = String(e);
        for (let p = s; p < e; p++) lastF = `IF(${has(p)},${p + 1},${lastF})`;
        for (let p = e - 1; p >= s; p--) firstF = `IF(${has(p)},${p + 1},${firstF})`;
        const cnt = `SUM(${h(s)}:${h(e - 1)})`;
        return `IF(${cnt}=0,0,${lastF}-${firstF}+1-${cnt})`;
      });
      put(th, gc, f(parts.join('+'), gap[d]), { align: null });
    });
    const sum = a => a.reduce((x, y) => x + y, 0), n5 = sum(grid.map(x => x[T5])), du = duty(g, own.length > 0), total = sum(taught);
    /* dòng đầu và cuối của ngày d trên sheet TKB (để đếm SH trong cả ngày) */
    const dayRows = d => span.get('d' + d);
    const vals = [k + 1, g.ten, g.ma, own.map(l => l.lop).join(', '),
      ...DAYS.map(d => f(`SUM(${COLS(H + d * N)}${r}:${COLS(H + N - 1 + d * N)}${r})-COUNTIF(${T}!$${C0}$${dayRows(d)[0]}:$${Lc}$${dayRows(d)[1]},"SH"&CHAR(10)&$C${r})`, taught[d])),
      f(`SUM(E${r}:${dEnd}${r})`, total), du.khac, du.cn, f(`${cK}${r}+${cL}${r}`, du.tong), f(`${cJ}${r}+${cM}${r}`, total + du.tong),
      f(`COUNTIF(E${r}:${dEnd}${r},">0")`, taught.filter(x => x).length), f(`SUM(${COLS(GAP)}${r}:${COLS(GAP + D - 1)}${r})`, sum(gap)),
      f(`COUNTIF(${COLS(PRES)}${r}:${COLS(PRES + D - 1)}${r},1)`, num.filter(x => x === 1).length), f(DAYS.map(d => COLS(H + d * N + T5) + r).join('+'), n5),
      f(`IF(D${r}="","",IF(${COLS(4 + ccD)}${r}>0,"Có","Không"))`, cl ? (taught[ccD] ? 'Có' : 'Không') : ''), g.loai && g.loai !== 'Cơ hữu' ? g.loai : ''];
    vals.forEach((v, i) => {
      const c = put(th, COLS(i) + r, v === '' ? null : v, { size: 11, border: box, bold: i === iTong, fill: i === iKn || i === iCn ? 'FFF2CC' : null, align: i === 1 || i === iNote ? { vertical: 'middle' } : center });
      if (i === iKn || i === iCn) c.protection = { locked: false };
      totals[i] += typeof v === 'number' ? v : v && typeof v.result === 'number' ? v.result : 0;
    });
    th.getRow(r).height = 20;
  });
  const end = 4 + m, tr = end + 1;
  put(th, 'B' + tr, 'Tổng cộng', { bold: true, border: box });
  for (const i of [...DAYS.map(d => 4 + d), J0, iKn, iCn, iTkn, iTong, iGap, iOne, iLast]) put(th, COLS(i) + tr, f(`SUM(${COLS(i)}5:${COLS(i)}${end})`, totals[i]), { bold: true, border: box });
  th.getRow(tr).height = 22;
  for (let i = H; i < PRES + D; i++) th.getColumn(i + 1).hidden = true;
  const warn = (ref, formula, color) => th.addConditionalFormatting({ ref, rules: [{ type: 'expression', formulae: [formula], priority: 1, style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FF' + color } } } }] });
  warn(`${cP}5:${cP}${end}`, `${cP}5>2`, 'F8CBAD'); warn(`${cQ}5:${cQ}${end}`, `${cQ}5>0`, 'FFE699'); warn(`${cS}5:${cS}${end}`, `${cS}5="Không"`, 'FFE699');
  page(th, `A1:${LC}${tr}`, { fitToHeight: 0 });

  /* 5. Danh sách GV, 6. Phòng học: cột và dòng tự vừa chữ */
  const table = (sheet, head, rows, minW) => {
    const s = wb.addWorksheet(sheet);
    const all = [head, ...rows].map(r => r.map(v => (v === '' || v == null ? '' : String(v))));
    const widths = head.map((_, i) => Math.min(48, Math.max(minW[i], Math.ceil(Math.max(...all.map(r => Math.max(...r[i].split('\n').map(x => x.length)))) * 1.1) + 3)));
    widths.forEach((w, i) => s.getColumn(i + 1).width = w);
    [head, ...rows].forEach((row, r) => {
      row.forEach((v, i) => put(s, COLS(i) + (r + 1), v === '' ? null : v, { bold: r === 0, border: box, fill: r === 0 ? 'D9E1F2' : null, align: r === 0 || typeof v === 'number' || /^P\.|^\d+A/.test(v) ? center : { vertical: 'middle', horizontal: 'left', wrapText: true, indent: 1 } }));
      s.getRow(r + 1).height = Math.max(r === 0 ? 30 : 22, ...all[r].map((t, i) => Math.ceil(textLines(t, widths[i], 12) * 12 * 1.35) + 8));
    });
    page(s, `A1:${COLS(head.length - 1)}${rows.length + 1}`, { orientation: 'portrait', fitToHeight: 0 });
  };
  table('Danh sách GV', ['STT', 'Họ và tên', 'Viết tắt', 'Mã tra cứu (theo TKB)', 'Ghi chú'], gvs.map((g, i) => [i + 1, g.ten, g.ma, g.ma, g.loai && g.loai !== 'Cơ hữu' ? g.loai : '']), [7, 30, 15, 26, 24]);
  table('Phòng học', ['Lớp', 'Giáo viên chủ nhiệm', 'Phòng học', 'Viết tắt GVCN', 'Ghi chú'], lops.map(l => [l.lop, name[l.gvcn] || '', l.phong, l.gvcn, '']), [9, 30, 13, 18, 20]);
  }
  return finish();
}

/* Xuất nhiều đợt: mỗi đợt một sheet "TKB toàn phân hiệu" (A4 ngang, vừa trang), đầu tiên là trang mục lục có liên kết.
   groups: [{sheet, label, data}] với data là dữ liệu của tuần đầu đợt. */
function multiWorkbook(ExcelJS, groups) {
  const wb = new ExcelJS.Workbook();
  const U = C.U(), cv = wb.addWorksheet('Mục lục');
  cv.getColumn(1).width = 7; cv.getColumn(2).width = 120;
  const st = (c, o) => { c.font = { name: FONT, size: o.size || 12, bold: !!o.bold, italic: !!o.italic, color: o.color ? { argb: 'FF' + o.color } : undefined, underline: !!o.underline }; c.alignment = { horizontal: o.h || 'left', vertical: 'middle', wrapText: true }; return c; };
  cv.mergeCells('A1:B1'); st(cv.getCell('A1'), { bold: true, size: 14, h: 'center' }).value = U.tenTrungTam.toUpperCase();
  cv.mergeCells('A2:B2'); st(cv.getCell('A2'), { bold: true, size: 16, color: '1F3864', h: 'center' }).value = `THỜI KHOÁ BIỂU NĂM HỌC ${U.namHoc} - ${U.buoiHoc.toUpperCase()}`;
  cv.mergeCells('A3:B3'); st(cv.getCell('A3'), { bold: true, size: 13, h: 'center' }).value = U.dongDiaDiem;
  cv.mergeCells('A5:B5'); st(cv.getCell('A5'), { bold: true, size: 13 }).value = 'MỤC LỤC (bấm vào tên để mở sheet)';
  cv.getRow(1).height = 26; cv.getRow(2).height = 30; cv.getRow(3).height = 24; cv.getRow(5).height = 26;
  groups.forEach((g, i) => {
    const r = 6 + i;
    st(cv.getCell('A' + r), { h: 'center' }).value = i + 1;
    const c = st(cv.getCell('B' + r), { color: '0563C1', underline: true });
    c.value = { text: g.label, hyperlink: `#'${g.sheet}'!A1`, tooltip: 'Mở ' + g.sheet };
    cv.getRow(r).height = Math.max(22, Math.ceil(textLines(g.label, 120, 12) * 12 * 1.35) + 8);
  });
  cv.pageSetup = { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 1, horizontalCentered: true, printArea: `A1:B${5 + groups.length}` };
  for (const g of groups) workbook(ExcelJS, g.data, { mode: 'tkb', wb, name: g.sheet, label: g.label });
  return { wb, protect: async () => {} };
}

/* Một mục trong tkb-data.json của app xem TKB */
function viewerEntry(data) {
  syncCfg(data);
  const u = usedDays(data), ds = dates(data.start), RAW = [];
  let per = 0;
  dayIdx().forEach(d => perIdx().forEach(p => {
    const row = data.lop.map(l => { const v = data.grid[`${l.lop}|${d + 2}|${p + 1}`]; if (v) per = Math.max(per, p + 1); return !v ? '' : v[1] ? v.join('-') : v[0]; });
    /* tiết chiều chỉ ghi khi ngày đó có tiết chiều */
    if (p >= SPLIT && !row.some(Boolean)) return;
    RAW.push(`${d + 2}.${p + 1}:${row.join('|')}`);
  }));
  const name = Object.fromEntries(data.gv.map(g => [g.ma, g.ten]));
  return { CLASSES: data.lop.map(l => l.lop), RAW, ROOM: Object.fromEntries(data.lop.map(l => [l.lop, [l.phong, l.gvcn]])), TEACHERS: data.gv.map(g => [g.ma, g.ten, g.loai === 'Cơ hữu' ? '' : g.loai]),
    GVCN_FULL: Object.fromEntries(data.lop.map(l => [l.gvcn, name[l.gvcn] || ''])), DAYS: u.map(d => `Thứ ${d + 2}`), DATES: u.map(d => ds[d].dm), TITLE: title(data), PER: per };
}

const api = { workbook, multiWorkbook, dotLabel, viewerEntry, title, dates };
if (typeof module !== 'undefined') module.exports = api; else root.Export = api;
})(this);
