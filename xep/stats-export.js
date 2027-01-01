/* Xuất Excel thống kê theo đợt: tổng hợp bằng công thức trên các sheet số liệu */
(function (root) {
'use strict';
const FONT = 'Times New Roman';
const COL = i => { let s = ''; for (i++; i; i = (i - 1) / 26 | 0) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };

const C = typeof module !== 'undefined' ? require('./core.js') : root.Core;

function statsWorkbook(ExcelJS, kho, agg) {
  const U = C.U(), N = C.PERIODS.length;
  const wb = new ExcelJS.Workbook();
  wb.calcProperties.fullCalcOnLoad = true;
  const thin = { style: 'thin' }, box = { top: thin, left: thin, bottom: thin, right: thin };
  const range = agg.weeks.length > 1 ? `tuần ${agg.weeks[0]} đến tuần ${agg.weeks[agg.weeks.length - 1]}` : `tuần ${agg.weeks[0]}`;
  const sheet = (name, title, head, widths, rows, opt = {}) => {
    const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', xSplit: opt.freeze || 0, ySplit: 3 }] });
    widths.forEach((w, i) => ws.getColumn(i + 1).width = w);
    const put = (r, c, value, o = {}) => {
      const x = ws.getCell(r, c + 1);
      x.value = value === '' ? null : value;
      x.font = { name: FONT, size: o.size || 12, bold: !!o.bold, italic: !!o.italic };
      x.alignment = o.align || { horizontal: 'center', vertical: 'middle', wrapText: true };
      if (o.box !== false) x.border = box;
      if (o.fill) x.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF' + o.fill } };
    };
    ws.mergeCells(`A1:${COL(head.length - 1)}1`); put(1, 0, title, { size: 16, bold: true, box: false });
    ws.mergeCells(`A2:${COL(head.length - 1)}2`); put(2, 0, `${U.tenDiaDiem} - Năm học ${U.namHoc} - các tuần đã chốt: ${agg.weeks.join(', ')}`, { italic: true, box: false });
    head.forEach((t, i) => put(3, i, t, { bold: true, fill: 'D9E1F2' }));
    rows.forEach((row, k) => row.forEach((v, i) => put(4 + k, i, v, (opt.left || []).includes(i) ? { align: { vertical: 'middle' } } : {})));
    [30, 24, 34].forEach((h, i) => ws.getRow(i + 1).height = h);
    ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, printTitlesRow: '3:3', margins: { left: .5, right: .5, top: .6, bottom: .6, header: .3, footer: .3 } };
    ws.properties.dyDescent = undefined;
    return { ws, put };
  };
  const f = (formula, result) => ({ formula, result });
  const n = agg.weekRows.length, m = agg.classRows.length;
  const D = (col, len) => `'Theo tuần'!$${col}$4:$${col}$${len + 3}`, E = (col, len) => `'Lớp môn theo tuần'!$${col}$4:$${col}$${len + 3}`;

  /* cộng dồn giáo viên */
  const rows1 = agg.teachers.map((t, k) => {
    const r = 4 + k, sum = (col, v) => f(`SUMIFS(${D(col, n)},${D('B', n)},$C${r})`, v);
    const opt = (col, v) => f(`IF(COUNTIFS(${D('B', n)},$C${r},${D('I', n)},">=0")=0,"",SUMIFS(${D(col, n)},${D('B', n)},$C${r}))`, v);
    return [k + 1, t.ten, t.ma, f(`COUNTIF(${D('B', n)},$C${r})`, t.n), sum('D', t.taught), sum('G', t.kntong), sum('H', t.tong), opt('I', t.dm), opt('J', t.diff), sum('K', t.gap), sum('L', t.t5), sum('M', t.thay), sum('N', t.doi)];
  });
  const s1 = sheet('Cộng dồn GV', `THỐNG KÊ CỘNG DỒN THEO GIÁO VIÊN, ${range.toUpperCase()}`,
    ['STT', 'Họ và tên', 'Viết tắt', 'Số tuần', 'Thực dạy', 'Kiêm nhiệm', 'Tổng tiết', 'Định mức', 'Chênh so định mức', 'Tiết trống', `Số tiết ${N}`, 'Dạy thay', 'Đổi giờ'],
    [6, 26, 13, 9, 10, 11, 10, 10, 12, 10, 10, 10, 10], rows1, { left: [1], freeze: 3 });
  const end = 3 + agg.teachers.length, tr = end + 1;
  s1.put(tr, 1, 'Tổng cộng', { bold: true });
  for (const [i, k] of [[4, 'taught'], [5, 'kntong'], [6, 'tong'], [9, 'gap'], [10, 't5'], [11, 'thay'], [12, 'doi']]) s1.put(tr, i, f(`SUM(${COL(i)}4:${COL(i)}${end})`, agg.teachers.reduce((a, t) => a + t[k], 0)), { bold: true });

  sheet('Theo tuần', `SỐ LIỆU GIÁO VIÊN TỪNG TUẦN, ${range.toUpperCase()}`,
    ['Tuần', 'Viết tắt', 'Họ và tên', 'Thực dạy', 'Kiêm nhiệm khác', 'Chủ nhiệm', 'Tổng kiêm nhiệm', 'Tổng tiết', 'Định mức', 'Chênh', 'Tiết trống', `Số tiết ${N}`, 'Dạy thay', 'Đổi giờ'],
    [8, 13, 26, 10, 11, 10, 11, 10, 10, 9, 10, 10, 10, 10],
    agg.weekRows.map((t, k) => { const r = 4 + k; return [t.week, t.ma, t.ten, t.taught, t.kn, t.cn, f(`E${r}+F${r}`, t.kntong), f(`D${r}+G${r}`, t.tong), t.dm, f(`IF(I${r}="","",H${r}-I${r})`, t.diff), t.gap, t.t5, t.thay, t.doi]; }), { left: [2] });

  sheet('Lớp môn', `THỰC HỌC SO VỚI KẾ HOẠCH, ${range.toUpperCase()}`, ['Lớp', 'Môn', 'Kế hoạch', 'Thực học', 'Chênh'], [12, 18, 14, 14, 12],
    agg.classes.map((c, k) => { const r = 4 + k, s = col => `SUMIFS(${E(col, m)},${E('B', m)},$A${r},${E('C', m)},$B${r})`; return [c.lop, c.mon, f(s('D'), c.kh), f(s('E'), c.th), f(`D${r}-C${r}`, c.th - c.kh)]; }));
  sheet('Lớp môn theo tuần', 'SỐ LIỆU LỚP, MÔN TỪNG TUẦN', ['Tuần', 'Lớp', 'Môn', 'Kế hoạch', 'Thực học'], [10, 12, 18, 14, 14],
    agg.classRows.map(c => [c.week, c.lop, c.mon, c.kh, c.th]));

  for (const w of agg.weeks) {
    const s = kho[w], lops = s.lop.map(l => l.lop), rows = [];
    for (const d of C.DAYS) for (const p of C.PERIODS) rows.push([d, p, ...lops.map(l => { const v = s.grid[`${l}|${d}|${p}`]; return !v ? '' : v[1] ? v.join('\n') : v[0]; })]);
    const x = sheet('TKB tuần ' + w, `THỜI KHOÁ BIỂU TUẦN ${w}`, ['Thứ', 'Tiết', ...lops], [7, 6, ...lops.map(() => 13)], rows, { freeze: 2 });
    rows.forEach((_, i) => x.ws.getRow(4 + i).height = 34);
    x.ws.pageSetup.fitToHeight = 1;
  }
  return wb;
}

/* Các bảng danh sách để in: phiếu phân công, danh sách báo */
function listWorkbook(ExcelJS, sheets) {
  const wb = new ExcelJS.Workbook();
  const thin = { style: 'thin' }, box = { top: thin, left: thin, bottom: thin, right: thin };
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name);
    s.widths.forEach((w, i) => ws.getColumn(i + 1).width = w);
    const put = (r, c, v, o = {}) => {
      const x = ws.getCell(r, c + 1); x.value = v === '' ? null : v;
      x.font = { name: FONT, size: o.size || 12, bold: !!o.bold, italic: !!o.italic };
      x.alignment = { horizontal: o.left ? 'left' : 'center', vertical: 'middle', wrapText: true };
      if (o.box !== false) x.border = box;
    };
    const last = COL(s.head.length - 1);
    ws.mergeCells(`A1:${last}1`); put(1, 0, `${C.U().tenTrungTam} - ${C.U().tenDiaDiem}`.toUpperCase(), { bold: true, box: false });
    ws.mergeCells(`A2:${last}2`); put(2, 0, s.title, { size: 16, bold: true, box: false });
    s.head.forEach((t, i) => put(3, i, t, { bold: true }));
    s.rows.forEach((row, k) => { row.forEach((v, i) => put(4 + k, i, v, { left: typeof v === 'string' && v.length > 18 })); ws.getRow(4 + k).height = row.some((v, i) => String(v).length > s.widths[i] * 1.1) ? 36 : 22; });
    [22, 32, 24].forEach((h, i) => ws.getRow(i + 1).height = h);
    if (s.sign) { const r = 5 + s.rows.length, mid = COL(s.head.length - 2); ws.mergeCells(`A${r}:C${r}`); put(r, 0, 'Người lập', { bold: true, box: false }); ws.mergeCells(`${mid}${r}:${last}${r}`); put(r, s.head.length - 2, 'Người duyệt', { bold: true, box: false }); }
    ws.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, printTitlesRow: '3:3', margins: { left: .4, right: .4, top: .5, bottom: .5, header: .3, footer: .3 } };
    ws.properties.dyDescent = undefined;
  }
  return wb;
}

const api = { statsWorkbook, listWorkbook };
if (typeof module !== 'undefined') module.exports = api; else root.StatsExport = api;
})(this);
