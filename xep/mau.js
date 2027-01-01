/* Tạo tệp Excel mẫu (trống) cho ba kiểu nhập của app */
(function (root) {
'use strict';
const thin = { style: 'thin', color: { argb: 'FFB0B0B0' } }, box = { top: thin, bottom: thin, left: thin, right: thin };
const font = (o = {}) => ({ name: 'Times New Roman', size: 12, ...o });
const solid = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const ROWS = 30, BIG = 500;

function sheet(wb, name, head, widths, rows, blank = ROWS) {
  const ws = wb.addWorksheet(name, { views: [{ state: 'frozen', xSplit: 1, ySplit: 1 }], pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
  const data = [head, ...rows];
  while (data.length < blank + 1) data.push([]);
  data.forEach((r, i) => head.forEach((_, j) => {
    const c = ws.getCell(i + 1, j + 1);
    if (r[j] !== undefined && r[j] !== '') c.value = r[j];
    c.font = font({ bold: i === 0 }); c.border = box;
    c.alignment = { vertical: 'middle', wrapText: true, horizontal: i === 0 ? 'center' : undefined };
    if (i === 0) c.fill = solid('FFD9E1F2');
  }));
  widths.forEach((w, i) => ws.getColumn(i + 1).width = w);
  return ws;
}
function choose(ws, col, formula) {
  for (let r = 2; r <= BIG; r++) ws.getCell(`${col}${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: [formula], showErrorMessage: true, error: 'Chọn trong danh sách.' };
}
const list = a => `"${a.join(',')}"`;

function guide(ws, lines) {
  lines.forEach((r, i) => r.forEach((v, j) => {
    const c = ws.getCell(i + 1, j + 1), head = r[0] === 'Sheet' || r[0] === 'Loại ràng buộc';
    c.value = v; c.font = font({ bold: i === 0 || head, size: i === 0 ? 14 : 12, color: r.warn ? { argb: 'FFC00000' } : undefined });
    if (r.length > 1) { c.border = box; c.alignment = { vertical: 'top', wrapText: true }; }
    if (head) c.fill = solid('FFD9E1F2');
  }));
  [20, 70, 48].forEach((w, i) => ws.getColumn(i + 1).width = w);
}
const warn = text => Object.assign([text], { warn: true });
const cons = C => [['Loại ràng buộc', 'Điền cột nào'],
  ['Nghỉ ngày', `Thứ (ví dụ: 3, 5)`], ['Nghỉ tự chọn', 'Thứ được chọn; Giá trị = số ngày nghỉ'], ['Tránh tiết', 'Thứ và Tiết (ghi "Tất cả" nếu mọi ngày)'],
  ['Chỉ dạy trong', 'Thứ và Tiết được dạy'], ['Tối đa tiết 5/tuần', 'Giá trị = số tiết'], ['Tối đa tiết/buổi', 'Giá trị = số tiết'], ['Không trùng giờ', 'Giá trị = viết tắt giáo viên kia']];

function constraintSheets(C, wb, state, gvList) {
  const r = sheet(wb, 'RangBuocRieng', ['Giáo viên', 'Loại', 'Thứ', 'Tiết', 'Giá trị', 'Mức', 'Thứ tự ưu tiên', 'Tuần', 'Ghi chú', 'Bật'], [16, 22, 12, 12, 10, 12, 10, 10, 40, 8], []);
  if (gvList) choose(r, 'A', gvList);
  choose(r, 'B', list(C.TYPES)); choose(r, 'F', list(C.LEVELS)); choose(r, 'J', list(['Có', 'Không']));
  /* giữ quy tắc đang dùng (kể cả "Miễn áp dụng") để nạp mẫu không làm mất chỉnh sửa */
  const rules = state.chung.length ? state.chung : C.defaultRules();
  const q = sheet(wb, 'QuyTacChung', ['Quy tắc', 'Mức', 'Thứ tự ưu tiên', 'Tham số', 'Ghi chú', 'Bật', 'Miễn áp dụng'], [55, 12, 10, 10, 55, 8, 22],
    rules.map(x => [x.ten, x.muc, x.tt, x.val, x.note, x.bat === false ? 'Không' : 'Có', x.mien]), rules.length);
  choose(q, 'B', list(C.LEVELS)); choose(q, 'F', list(['Có', 'Không']));
}

/* kind: 'full' | 'rules' | 'tkb' */
function build(ExcelJS, C, state, kind) {
  const wb = new ExcelJS.Workbook();
  const u = C.U(), classes = state.lop.map(l => l.lop).filter(Boolean);
  if (kind === 'full') {
    guide(wb.addWorksheet('Hướng dẫn'), [['CÁCH NHẬP'],
      ['App: tab "Dữ liệu" > "Tải mẫu Excel đã điền".'],
      warn('Sheet có dữ liệu sẽ THAY phần tương ứng trong app. Sheet để trống thì app giữ nguyên phần đang có.'),
      ['Không đổi tên sheet, tên cột. Tên giáo viên luôn có C. hoặc T. và ghi giống nhau ở mọi sheet.'],
      ['Nên nhập GiaoVien và Lop trước để các ô chọn ở sheet khác có danh sách.'], [''],
      ['Sheet', 'Nội dung', 'Ví dụ một dòng'],
      ['GiaoVien', 'Danh sách giáo viên. Các cột tiết để trống thì app tính theo cấu hình.', 'C.An | Trần Thị An | Cơ hữu'],
      ['Lop', 'Lớp, giáo viên chủ nhiệm, phòng học.', '12A1 | C.An | P.1'],
      ['KhungTuan', 'Số tiết mỗi buổi của từng lớp, tính cả chào cờ và sinh hoạt.', '12A1 | 5 | 4 | 4 | 4 | 5'],
      ['PCCM', 'Mỗi dòng một lớp, một môn, một giáo viên. Sinh hoạt ghi môn SH. Chào cờ không ghi.', '12A1 | Toán | C.An | 3'],
      ['GhiChuThayDoi', 'Thay đổi phân công riêng một số tuần (không bắt buộc).', '21 | 12A1 | Toán | T.Bình | 3'],
      ['RangBuocRieng', 'Yêu cầu riêng của giáo viên.', 'C.An | Tránh tiết | 2 | 5 | | Bắt buộc | | Tất cả'],
      ['QuyTacChung', 'Quy tắc xếp chung, đã điền sẵn quy tắc đang dùng. Chỉ sửa Mức, Thứ tự ưu tiên, Tham số, Bật, Miễn áp dụng.', ''],
      ['DonVi', 'Tên đơn vị, năm học, số tiết, định mức. Chỉ sửa cột "Giá trị".', 'namHoc | 2026-2027'],
      [''], ...cons(C)]);
    const gvs = 'GiaoVien!$A$2:$A$500', lops = 'Lop!$A$2:$A$500';
    const p = sheet(wb, 'PCCM', ['Lớp', 'Môn', 'Giáo viên', 'Số tiết/tuần'], [10, 14, 18, 14], []); choose(p, 'A', lops); choose(p, 'C', gvs);
    const g = sheet(wb, 'GhiChuThayDoi', ['Tuần', 'Lớp', 'Môn', 'Giáo viên', 'Số tiết/tuần', 'Ghi chú'], [12, 10, 14, 18, 14, 40], []); choose(g, 'B', lops); choose(g, 'D', gvs);
    const t = sheet(wb, 'GiaoVien', ['Viết tắt', 'Họ và tên', 'Loại', 'Kiêm nhiệm khác', 'Chủ nhiệm', 'Định mức', 'Chức vụ', 'Môn được dạy', 'Môn gần chuyên môn'], [16, 30, 18, 18, 12, 12, 16, 24, 20], []); choose(t, 'C', list(['Cơ hữu', 'Thỉnh giảng', 'Nghỉ thai sản']));
    const l = sheet(wb, 'Lop', ['Lớp', 'Giáo viên chủ nhiệm', 'Phòng'], [10, 24, 10], []); choose(l, 'B', gvs);
    const k = sheet(wb, 'KhungTuan', ['Lớp', ...C.DAYS.map(d => 'Thứ ' + d)], [10, ...C.DAYS.map(() => 9)], []); choose(k, 'A', lops);
    constraintSheets(C, wb, state, gvs);
    sheet(wb, 'DonVi', ['Mã', 'Giá trị'], [16, 50], Object.entries(u).map(([a, v]) => [a, a === 'thu7' ? (v ? 'Có' : 'Không') : v]), Object.keys(u).length);
  } else if (kind === 'rules') {
    guide(wb.addWorksheet('Hướng dẫn'), [['CÁCH NHẬP RÀNG BUỘC'],
      ['App: tab "Dữ liệu" > "Chỉ nạp ràng buộc". PCCM, khung tiết, giáo viên, lớp giữ nguyên.'],
      warn('RangBuocRieng có dữ liệu sẽ thay toàn bộ ràng buộc riêng đang có. Để trống thì app giữ nguyên.'),
      ['QuyTacChung đã điền sẵn quy tắc đang dùng lúc xuất mẫu. Chỉ sửa chỗ cần đổi.'], [''], ...cons(C)]);
    const gv = state.gv.map(g => g.ma).filter(Boolean);
    constraintSheets(C, wb, state, gv.length ? `DanhMuc!$A$1:$A$${gv.length}` : null);
    if (gv.length) { const d = wb.addWorksheet('DanhMuc', { state: 'hidden' }); gv.forEach((m, i) => { const c = d.getCell(i + 1, 1); c.value = m; c.font = font(); }); }
  } else {
    guide(wb.addWorksheet('Hướng dẫn'), [['CÁCH NHẬP TKB TUẦN TRƯỚC'],
      ['App: tab "Dữ liệu" > "Lấy từ TKB tuần trước". Điền ở sheet "TKB toàn phân hiệu".'],
      ['Mỗi ô ghi Môn-GV, ví dụ Toán-C.An; tiết sinh hoạt ghi SH-C.An. Ô không học để trống.'],
      ['Sửa tên lớp ở hàng đầu cho đúng, xoá cột thừa (cột còn tên lớp sẽ được tạo thành lớp).'],
      warn('App thay phân công, khung tiết, lớp bằng nội dung lưới này.')]);
    const cols = classes.length ? classes : ['10A1', '10A2', '10A3', '10A4', '10A5'];
    const rows = [];
    C.DAYS.forEach(d => C.PERIODS.forEach(p => rows.push([p === C.PERIODS[0] ? 'Thứ ' + d : '', p,
      ...cols.map(() => d === u.chaoCoThu && p === u.chaoCoTiet && state.chaoCo !== false ? 'CHÀO CỜ' : '')])));
    const ws = sheet(wb, 'TKB toàn phân hiệu', ['Thứ', 'Tiết', ...cols], [9, 7, ...cols.map(() => 15)], rows, rows.length);
    ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }];
    const n = C.PERIODS.length;
    C.DAYS.forEach((d, i) => { if (n > 1) ws.mergeCells(2 + i * n, 1, 1 + (i + 1) * n, 1); });
    for (let r = 2; r <= rows.length + 1; r++) { ws.getRow(r).height = 24; for (let c = 1; c <= cols.length + 2; c++) ws.getCell(r, c).alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; }
  }
  wb.worksheets.forEach(s => { s.properties.dyDescent = undefined; });
  return wb;
}

const api = { build };
if (typeof module !== 'undefined') module.exports = api; else root.Mau = api;
})(this);
