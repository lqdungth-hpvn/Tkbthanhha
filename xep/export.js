/* Xuất TKB một tuần: Excel đủ sheet như mẫu tuần 14, và mục cho tkb-data.json */
(function (root) {
'use strict';
const C = typeof module !== 'undefined' ? require('./core.js') : root.Core;
const duty = (g, isGvcn) => C.duties(g, isGvcn);
/* chỉ số ngày, tiết (từ 0) theo cấu hình đơn vị */
const dayIdx = () => C.DAYS.map((d, i) => i);
/* có buổi chiều thứ 5 thì thêm tiết 6–8 (chỉ số 5–7) vào danh sách tiết */
const perIdx = data => (data && data.chieu && data.chieu.ok ? [...C.PERIODS, ...C.AFTER.periods] : C.PERIODS).map((p, i) => i);
/* buổi sáng tách khỏi buổi chiều khi tính tiết trống và tiết cuối buổi (tiết 5) */
const SPLIT = C.PERIODS.length, CHI_D = C.DAYS.indexOf(C.AFTER.day);
const sessions = (d, N) => (d === CHI_D && N > SPLIT ? [[0, SPLIT], [SPLIT, N]] : [[0, N]]);
const gapOf = arr => { const on = arr.map((v, i) => (v ? i : -1)).filter(i => i >= 0); return on.length ? on[on.length - 1] - on[0] + 1 - arr.reduce((a, b) => a + b, 0) : 0; };
const FONT = 'Times New Roman', COLS = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
const T = "'TKB toàn phân hiệu'", PH = "'Phòng học'", DS = "'Danh sách GV'";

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

function workbook(ExcelJS, data) {
  const U = C.U(), DAYS = dayIdx(), PER = perIdx(data), D = DAYS.length, N = PER.length, Z = COLS(D), T5 = SPLIT - 1;
  const ccD = U.chaoCoThu - 2, ccP = U.chaoCoTiet - 1, lastRow = 5 + D * N;
  const wb = new ExcelJS.Workbook();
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
  const lops = data.lop, n = lops.length, L = COLS(n + 1), gvs = data.gv, m = gvs.length;
  const gvcnOf = code => lops.find(l => l.gvcn === code);
  /* tiết chiều thứ 5 (p từ 5) lấy từ kết quả xếp chiều, các tiết còn lại từ lưới sáng */
  const chi = data.chieu && data.chieu.ok ? data.chieu.grid : null;
  const cell = (lop, d, p) => {
    if (chi && d + 2 === C.AFTER.day && p + 1 > SPLIT) { const x = (chi[lop] || [])[p - SPLIT]; return x ? [x.mon, x.gv] : undefined; }
    return data.grid[`${lop}|${d + 2}|${p + 1}`];
  };
  const when = title(data);

  /* 1. TKB toàn phân hiệu */
  const ws = wb.addWorksheet('TKB toàn phân hiệu', { views: [{ state: 'frozen', xSplit: 2, ySplit: 5 }] });
  ws.getColumn(1).width = 9; ws.getColumn(2).width = 6;
  for (let i = 0; i < n; i++) ws.getColumn(3 + i).width = 15.5;
  /* ít lớp thì tiêu đề vẫn trải đủ rộng để không đè lên nhau */
  const HL = COLS(Math.max(n + 1, 9)), right = COLS(Math.max(6, n - 4));
  ws.mergeCells('A1:F1'); put(ws, 'A1', U.tenTrungTam.toUpperCase(), { bold: true, align: { horizontal: 'left' } });
  ws.mergeCells(`${right}1:${HL}1`); put(ws, `${right}1`, 'Từ ' + when.charAt(0).toLowerCase() + when.slice(1), { italic: true, align: { horizontal: 'right' } });
  ws.mergeCells(`A2:${HL}2`); put(ws, 'A2', `THỜI KHOÁ BIỂU NĂM HỌC ${U.namHoc} - ${U.buoiHoc.toUpperCase()}`, { size: 18, bold: true, color: '1F3864' });
  ws.mergeCells(`A3:${HL}3`); put(ws, 'A3', U.dongDiaDiem, { size: 14, bold: true });
  ws.mergeCells('A4:B4'); put(ws, 'A4', 'Phòng/GVCN', { size: 11, border: box, fill: 'D9E1F2' });
  put(ws, 'A5', 'Thứ', { size: 11, bold: true, border: box, fill: 'D9E1F2' }); put(ws, 'B5', 'Tiết', { size: 11, bold: true, border: box, fill: 'D9E1F2' });
  lops.forEach((l, i) => {
    const c = COLS(i + 2);
    put(ws, c + '4', f(`${PH}!C${i + 2}&" - "&${PH}!D${i + 2}`, `${l.phong} - ${l.gvcn}`), { size: 11, border: box, fill: 'D9E1F2' });
    put(ws, c + '5', l.lop, { size: 11, bold: true, border: box, fill: 'D9E1F2' });
  });
  DAYS.forEach(d => {
    const r0 = 6 + d * N;
    ws.mergeCells(`A${r0}:A${r0 + N - 1}`);
    for (let p = 0; p < N; p++) {
      const r = r0 + p, border = { ...box, top: p === 0 ? { style: 'medium' } : thin };
      ws.getRow(r).height = 34;
      put(ws, 'A' + r, p === 0 ? `Thứ ${d + 2}` : ws.getCell('A' + r0).value, { size: 11, bold: true, border });
      put(ws, 'B' + r, p + 1, { size: 11, border });
      lops.forEach((l, i) => {
        const v = cell(l.lop, d, p);
        put(ws, COLS(i + 2) + r, cellText(v) || null, { size: 11, border, fill: v && v[0] === 'CHÀO CỜ' ? 'FCE4D6' : v && v[0] === 'SH' ? 'E2EFDA' : null });
      });
    }
  });
  [24, 34, 27, 26, 24].forEach((h, i) => ws.getRow(i + 1).height = h);
  page(ws, `A1:${HL}${lastRow}`);

  /* 2, 3. Xem theo lớp / giáo viên */
  const viewSheet = (sheet, heading, widthA, height, sub, label, choice, list) => {
    const v = wb.addWorksheet(sheet);
    v.getColumn(1).width = widthA; for (let c = 2; c <= D + 1; c++) v.getColumn(c).width = 24;
    v.mergeCells(`A1:${Z}1`); put(v, 'A1', heading, { size: 18, bold: true, color: '1F3864' });
    v.mergeCells(`A2:${Z}2`); put(v, 'A2', sub, { italic: true });
    put(v, 'A3', label, { bold: true });
    const b3 = put(v, 'B3', choice, { bold: true, fill: 'FFF2CC', border: box });
    b3.protection = { locked: false };
    b3.dataValidation = { type: 'list', allowBlank: false, formulae: [list] };
    ['Tiết', ...C.DAYS.map(d => 'Thứ ' + d)].forEach((t, i) => put(v, COLS(i) + '4', t, { bold: true, size: 13, border: box, fill: 'D9E1F2' }));
    for (let p = 0; p < N; p++) { v.getRow(5 + p).height = height; put(v, 'A' + (5 + p), p + 1, { bold: true, size: 13, border: box }); }
    [36, 26, 30, 30].forEach((h, i) => v.getRow(i + 1).height = h);
    return v;
  };
  const wide = { verticalCentered: true, margins: { left: .79, right: .79, top: .79, bottom: .79, header: .3, footer: .3 } };
  const first = lops[0];
  const vl = viewSheet('Xem TKB lớp', 'XEM THỜI KHOÁ BIỂU THEO LỚP', 12, 66, f(`"Lớp "&B3&" - Năm học ${U.namHoc} - ${U.buoiHoc} - ${when}"`, `Lớp ${first.lop} - Năm học ${U.namHoc} - ${U.buoiHoc} - ${when}`), 'Chọn lớp:', first.lop, `${PH}!$A$2:$A$${n + 1}`);
  put(vl, 'C3', 'Phòng học:', { bold: true }); put(vl, 'D3', f(`INDEX(${PH}!$C$2:$C$${n + 1},MATCH($B$3,${PH}!$A$2:$A$${n + 1},0))`, first.phong));
  put(vl, 'E3', 'GVCN:', { bold: true }); put(vl, 'F3', f(`INDEX(${PH}!$B$2:$B$${n + 1},MATCH($B$3,${PH}!$A$2:$A$${n + 1},0))`, name[first.gvcn] || ''));
  for (const p of PER) DAYS.forEach(d => put(vl, COLS(d + 1) + (5 + p), f(`INDEX(${T}!$C$${6 + d * N + p}:$${L}$${6 + d * N + p},MATCH($B$3,${T}!$C$5:$${L}$5,0))&""`, cellText(cell(first.lop, d, p))), { size: 13, border: box }));
  page(vl, `A1:${Z}${4 + N}`, wide);

  const g0 = gvs[0].ma;
  const vg = viewSheet('Xem TKB giáo viên', 'XEM THỜI KHOÁ BIỂU THEO GIÁO VIÊN', 17, 62, f(`"Thời khoá biểu GV: "&INDEX(${DS}!$B$2:$B$${m + 1},MATCH($B$3,${DS}!$D$2:$D$${m + 1},0))&" - ${when}"`, `Thời khoá biểu GV: ${gvs[0].ten} - ${when}`), 'Chọn giáo viên:', g0, `${DS}!$D$2:$D$${m + 1}`);
  let count = 0;
  for (const p of PER) DAYS.forEach(d => {
    const r = 6 + d * N + p, row = `${T}!$C$${r}:$${L}$${r}`, helper = COLS(D + 3 + d) + (5 + p);
    const idx = lops.findIndex(l => { const v = cell(l.lop, d, p); return v && v[1] === g0; }) + 1;
    if (idx && cell(lops[idx - 1].lop, d, p)[0] !== 'SH') count++;
    put(vg, helper, f(`SUMPRODUCT((RIGHT(${row},LEN($B$3)+1)=CHAR(10)&$B$3)*(COLUMN(${row})-2))`, idx), { color: 'FFFFFF', align: null });
    const at = `INDEX(${row},${helper})`;
    let formula = `IF(${helper}=0,"",INDEX(${T}!$C$5:$${L}$5,${helper})&" "&LEFT(${at},FIND(CHAR(10),${at})-1))`;
    let result = idx ? `${lops[idx - 1].lop} ${cell(lops[idx - 1].lop, d, p)[0]}` : '';
    if (d === ccD && p === ccP && data.chaoCo) {
      formula = `IF(COUNTIF(${PH}!$D$2:$D$${n + 1},$B$3)>0,"CHÀO CỜ ("&INDEX(${PH}!$A$2:$A$${n + 1},MATCH($B$3,${PH}!$D$2:$D$${n + 1},0))&")",${formula})`;
      if (gvcnOf(g0)) result = `CHÀO CỜ (${gvcnOf(g0).lop})`;
    }
    put(vg, COLS(d + 1) + (5 + p), f(formula, result), { size: 13, border: box });
  });
  const tot = 5 + N, box5 = `B5:${Z}${4 + N}`;
  put(vg, 'A' + tot, 'Số tiết thực dạy:', { bold: true }); put(vg, 'B' + tot, f(`COUNTIF(${box5},"?*")-COUNTIF(${box5},"* SH")-COUNTIF(${box5},"CHÀO CỜ*")`, count), { bold: true });
  vg.getRow(tot).height = 30;
  for (let c = D + 2; c <= 2 * D + 3; c++) vg.getColumn(c).hidden = true;
  page(vg, `A1:${Z}${tot}`, wide);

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
      grid[d].forEach((v, p) => { const gr = 6 + d * N + p; put(th, h(p), f(`SUMPRODUCT((RIGHT(${T}!$C$${gr}:$${L}$${gr},LEN($C${r})+1)=CHAR(10)&$C${r})*1)`, v), { align: null }); });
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
    const vals = [k + 1, g.ten, g.ma, own.map(l => l.lop).join(', '),
      ...DAYS.map(d => f(`SUM(${COLS(H + d * N)}${r}:${COLS(H + N - 1 + d * N)}${r})-COUNTIF(${T}!$C$${6 + d * N}:$${L}$${5 + N + d * N},"SH"&CHAR(10)&$C${r})`, taught[d])),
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

  /* 5. Danh sách GV, 6. Phòng học */
  const table = (sheet, head, rows, widths) => {
    const s = wb.addWorksheet(sheet);
    widths.forEach((w, i) => s.getColumn(i + 1).width = w);
    [head, ...rows].forEach((row, r) => row.forEach((v, i) => put(s, COLS(i) + (r + 1), v === '' ? null : v, { bold: r === 0, border: box, fill: r === 0 ? 'D9E1F2' : null, align: r === 0 || typeof v === 'number' || /^P\.|^\d+A/.test(v) ? center : { vertical: 'middle', horizontal: 'left', indent: 1 } })));
    for (let r = 1; r <= rows.length + 1; r++) s.getRow(r).height = r === 1 ? 30 : 22;
    page(s, `A1:${COLS(head.length - 1)}${rows.length + 1}`, { orientation: 'portrait', fitToHeight: 0 });
  };
  table('Danh sách GV', ['STT', 'Họ và tên', 'Viết tắt', 'Mã tra cứu (theo TKB)', 'Ghi chú'], gvs.map((g, i) => [i + 1, g.ten, g.ma, g.ma, g.loai && g.loai !== 'Cơ hữu' ? g.loai : '']), [7, 30, 15, 26, 24]);
  table('Phòng học', ['Lớp', 'Giáo viên chủ nhiệm', 'Phòng học', 'Viết tắt GVCN', 'Ghi chú'], lops.map(l => [l.lop, name[l.gvcn] || '', l.phong, l.gvcn, '']), [9, 30, 13, 18, 20]);
  /* ExcelJS ghi mặc định dyDescent=55 làm Excel hiển thị lệch, cắt chữ: bỏ thuộc tính này */
  wb.worksheets.forEach(s => { s.properties.dyDescent = undefined; });
  return { wb, protect: async () => { for (const s of ['Xem TKB lớp', 'Xem TKB giáo viên', 'Tổng hợp GV']) await wb.getWorksheet(s).protect('0000', { spinCount: 1000, formatCells: true, formatColumns: true, formatRows: true }); } };
}

/* Một mục trong tkb-data.json của app xem TKB */
function viewerEntry(data) {
  const u = usedDays(data), ds = dates(data.start), RAW = [];
  let per = 0;
  dayIdx().forEach(d => perIdx().forEach(p => {
    const row = data.lop.map(l => { const v = data.grid[`${l.lop}|${d + 2}|${p + 1}`]; if (v) per = Math.max(per, p + 1); return !v ? '' : v[1] ? v.join('-') : v[0]; });
    RAW.push(`${d + 2}.${p + 1}:${row.join('|')}`);
  }));
  /* buổi chiều thứ 5 (C): tiết 6–8 của thứ 5, lấy từ kết quả xếp chiều nếu có */
  if (data.chieu && data.chieu.ok) {
    const { day, periods } = window.Core.AFTER;
    periods.forEach((p, k) => {
      const row = data.lop.map(l => { const x = (data.chieu.grid[l.lop] || [])[k]; return x ? [x.mon, x.gv].join('-') : ''; });
      if (row.some(Boolean)) { per = Math.max(per, p); RAW.push(`${day}.${p}:${row.join('|')}`); }
    });
  }
  const name = Object.fromEntries(data.gv.map(g => [g.ma, g.ten]));
  return { CLASSES: data.lop.map(l => l.lop), RAW, ROOM: Object.fromEntries(data.lop.map(l => [l.lop, [l.phong, l.gvcn]])), TEACHERS: data.gv.map(g => [g.ma, g.ten, g.loai === 'Cơ hữu' ? '' : g.loai]),
    GVCN_FULL: Object.fromEntries(data.lop.map(l => [l.gvcn, name[l.gvcn] || ''])), DAYS: u.map(d => `Thứ ${d + 2}`), DATES: u.map(d => ds[d].dm), TITLE: title(data), PER: per };
}

const api = { workbook, viewerEntry, title, dates };
if (typeof module !== 'undefined') module.exports = api; else root.Export = api;
})(this);
