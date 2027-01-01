/* Màn hình "Kho & thống kê" */
(function () {
'use strict';
const C = window.Core, S = window.Stats;
let from = '', to = '', metric = 'tong', shown = null, view = { by: 'all', who: '' };
let ui;
const METRICS = [['thay', 'Dạy thay'], ['doi', 'Đổi giờ'], ['tong', 'Tổng tiết'], ['taught', 'Thực dạy'], ['kntong', 'Kiêm nhiệm'], ['diff', 'Chênh so định mức'], ['gap', 'Tiết trống'], ['t5', 'Số tiết cuối buổi']];
const signed = v => v === '' ? '—' : v > 0 ? '+' + v : String(v);
const day = iso => iso ? iso.split('-').reverse().join('/') : 'chưa ghi ngày';

function weekExcel(raw) {
  const s = S.adjusted(raw, window.Sub.usable(ui.state()));
  if (!s.start) return alert('Tuần này chốt khi chưa ghi ngày Thứ 2. Vào tab Xếp TKB nhập ngày rồi chốt lại.');
  const out = window.Export.workbook(ExcelJS, { week: s.week, start: s.start, grid: s.grid, lop: s.lop, chaoCo: s.chaoCo,
    gv: s.gv.map(g => ({ ma: g.ma, ten: g.ten, loai: g.loai, kn: g.kn, cn: g.cn })) });
  out.protect().then(() => out.wb.xlsx.writeBuffer())
    .then(b => ui.download(`TKB_${C.fileTag()}_Tuan${s.week}_${s.start.slice(2).replace(/-/g, '')}.xlsx`, new Blob([b])))
    .catch(e => alert('Không xuất được Excel: ' + e.message));
}
async function rangeExcel(agg) {
  try {
    const kho = Object.fromEntries(Object.entries(ui.state().kho).map(([w, s]) => [w, S.adjusted(s, window.Sub.usable(ui.state()))]));
    const wb = window.StatsExport.statsWorkbook(ExcelJS, kho, agg);
    ui.download(`TKB_${C.fileTag()}_ThongKe_T${agg.weeks[0]}-T${agg.weeks[agg.weeks.length - 1]}_${ui.stamp()}.xlsx`, new Blob([await wb.xlsx.writeBuffer()]));
  } catch (e) { alert('Không xuất được Excel: ' + e.message); }
}
function unlock(w) {
  if (!confirm(`Bỏ chốt tuần ${w}? Tuần này không còn được cộng vào thống kê. Bản TKB đã chốt sẽ bị xoá khỏi kho.`)) return;
  delete ui.state().kho[w];
  if (shown === w) shown = null;
  ui.save(); ui.render();
}
function table(head, rows, cls) {
  const { h } = ui;
  return h('div', { class: 'scroll' }, h('table', { class: cls || 'stat' },
    h('thead', null, h('tr', null, head.map(t => h('th', null, t)))),
    h('tbody', null, rows.map(r => h('tr', null, r.map(v => h('td', null, v)))))));
}

function screen() {
  const { h, btn, select } = ui, kho = ui.state().kho || {};
  const all = S.weeksIn(kho, '', '');
  if (!all.length) return [h('section', null, 'Kho chưa có tuần nào. Vào tab "Xếp TKB", xếp xong bấm "Đẩy lên Xem TKB" để đưa vào kho. Bản xếp thử chưa đẩy thì không được tính.')];
  const agg = S.aggregate(kho, from, to, window.Sub.usable(ui.state()));
  const range = (label, value, set) => h('label', null, label + ' ', select(value, all.map(String), label === 'Từ tuần' ? 'đầu' : 'cuối', v => { set(v); ui.render(); }));
  const out = [
    h('section', null, h('h2', null, 'Các tuần đã chốt'),
      table(['Tuần', 'Ngày Thứ 2', 'Chưa đạt bắt buộc', ''], all.map(w => {
        const s = kho[w];
        return [String(w), day(s.start), String(s.hard.length),
          h('div', { class: 'bar tight' }, btn(shown === w ? 'Ẩn' : 'Xem', () => { shown = shown === w ? null : w; view = { by: 'all', who: '' }; ui.render(); }), btn('Excel', () => weekExcel(s)), btn('Bỏ chốt', () => unlock(w), 'del'))];
      })),
      h('div', { class: 'muted' }, 'Kho nằm trong trình duyệt này. Sau khi đẩy lên nên sao lưu ở tab Dữ liệu.'))
  ];
  const bad = window.Sub.approved(ui.state().dc).filter(a => window.Sub.mismatch(ui.state(), a));
  if (bad.length) out.push(h('section', { class: 'err' }, `${bad.length} dòng dạy thay, đổi giờ đã duyệt không còn khớp TKB (tuần đã xếp lại) nên chưa được tính. Vào tab Dạy thay kiểm tra các phiếu.`));
  if (shown !== null && kho[shown]) {
    const s = S.adjusted(kho[shown], window.Sub.usable(ui.state()));
    const by = h('select', { 'aria-label': 'Cách xem', onchange: e => { view = { by: e.target.value, who: '' }; ui.render(); } }, [['all', 'Tất cả lớp'], ['lop', 'Theo lớp'], ['gv', 'Theo giáo viên']].map(([v, t]) => h('option', { value: v }, t)));
    by.value = view.by;
    out.push(h('section', null, h('h2', null, `TKB đã chốt · tuần ${shown}`),
      h('div', { class: 'bar' }, by, view.by !== 'all' ? select(view.who, view.by === 'lop' ? s.lop.map(l => l.lop) : s.gv.map(g => g.ma), view.by === 'lop' ? 'Chọn lớp' : 'Chọn giáo viên', v => { view.who = v; ui.render(); }) : null),
      window.SolveGrid(s, view)));
  }
  out.push(h('section', null, h('h2', null, 'Thống kê theo giáo viên'),
    h('div', { class: 'bar' }, range('Từ tuần', from, v => from = v), range('Đến tuần', to, v => to = v),
      agg.weeks.length ? btn('Xuất Excel đợt này', () => rangeExcel(agg), 'pri') : null),
    !agg.weeks.length ? h('div', { class: 'warn' }, 'Không có tuần đã chốt trong khoảng này.') : h('div', null,
      h('div', { class: 'muted' }, `Cộng dồn ${agg.weeks.length} tuần: ${agg.weeks.join(', ')}. Tổng tiết = thực dạy + kiêm nhiệm; chênh = tổng tiết − định mức của các tuần đó. Đã tính các dạy thay, đổi giờ được duyệt.`),
      table(['Giáo viên', 'Số tuần', 'Thực dạy', 'Kiêm nhiệm', 'Tổng tiết', 'Định mức', 'Chênh', 'Tiết trống', `Tiết ${C.PERIODS.length}`, 'Dạy thay', 'Đổi giờ'],
        agg.teachers.map(t => [t.ma, String(t.n), String(t.taught), String(t.kntong), h('b', null, String(t.tong)), t.dm === '' ? '—' : String(t.dm),
          h('span', { class: t.diff > 0 ? 'warn' : t.diff < 0 ? 'err' : '' }, signed(t.diff)), String(t.gap), String(t.t5), String(t.thay), String(t.doi)])))));
  if (agg.weeks.length) {
    const m = h('select', { 'aria-label': 'Chỉ số', onchange: e => { metric = e.target.value; ui.render(); } }, METRICS.map(([v, t]) => h('option', { value: v }, t)));
    m.value = metric;
    const cell = v => v === undefined ? '' : metric === 'diff' ? signed(v) : String(v);
    out.push(h('section', null, h('h2', null, 'Từng tuần'), h('div', { class: 'bar' }, m),
      table(['Giáo viên', ...agg.weeks.map(w => 'T' + w), 'Cộng'], agg.teachers.map(t => [t.ma, ...agg.weeks.map(w => cell(t.weeks[w] && t.weeks[w][metric])), h('b', null, cell(t[metric]))]))));
    out.push(h('section', null, h('h2', null, 'Theo lớp và môn: thực học so với kế hoạch'),
      h('div', { class: 'muted' }, 'Kế hoạch lấy theo PCCM gốc lúc chốt từng tuần, không tính SH.'),
      h('details', null, h('summary', null, `${agg.classes.filter(c => c.th !== c.kh).length} dòng lệch kế hoạch, bấm để xem tất cả ${agg.classes.length} dòng`),
        table(['Lớp', 'Môn', 'Kế hoạch', 'Thực học', 'Chênh'], agg.classes.map(c => [c.lop, c.mon, String(c.kh), String(c.th), signed(c.th - c.kh)])))));
  }
  return out;
}

window.ArchiveViews = helpers => { ui = helpers; return { kho: screen }; };
})();
