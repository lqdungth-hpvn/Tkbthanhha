/* Màn hình "Kho & thống kê" */
(function () {
'use strict';
const C = window.Core, S = window.Stats;
let from = '', to = '', tkbFrom = '', tkbTo = '', metric = 'tong', shown = null, view = { by: 'all', who: '' };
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
    const st = ui.state(), kho = {};
    for (const [w, s] of Object.entries(st.kho)) { const hz = S.holidayAdj(S.adjusted(s, window.Sub.usable(st)), st.nghiLe || []); if (!hz.full) kho[w] = hz.snap; }
    const wb = window.StatsExport.statsWorkbook(ExcelJS, kho, agg);
    ui.download(`TKB_${C.fileTag()}_ThongKe_T${agg.weeks[0]}-T${agg.weeks[agg.weeks.length - 1]}_${ui.stamp()}.xlsx`, new Blob([await wb.xlsx.writeBuffer()]));
  } catch (e) { alert('Không xuất được Excel: ' + e.message); }
}
/* Đợt trong tkb-data.json: mỗi mục là một đợt (START..END). Trả về hàm cho số thứ tự đợt của một ngày Thứ 2 (0 nếu không có). */
async function dotIndexer() {
  try {
    const r = await fetch('../tkb-data.json', { cache: 'no-store' });
    if (!r.ok) return () => 0;
    const j = await r.json(), list = Array.isArray(j.list) ? j.list : [j];
    return iso => list.findIndex(e => e.START && (e.END || e.START) >= iso && e.START <= iso) + 1;
  } catch (e) { return () => 0; }
}
/* Xuất theo đợt: các tuần liền nhau cùng một đợt thành một sheet; có trang mục lục liên kết tới các sheet */
async function dotExcel(kho, from, to) {
  try {
    const st = ui.state(), usable = window.Sub.usable(st), weeks = S.weeksIn(kho, from, to);
    if (!weeks.length) return alert('Không có tuần đã chốt trong khoảng này.');
    const idxOf = await dotIndexer(), groups = [];
    for (const w of weeks) {
      const s = S.adjusted(kho[w], usable);
      if (!s.start) return alert(`Tuần ${w} chưa ghi ngày Thứ 2. Vào tab Xếp TKB nhập ngày rồi chốt lại.`);
      const idx = idxOf(s.start), data = { week: s.week, start: s.start, grid: s.grid, lop: s.lop, chaoCo: s.chaoCo, gv: s.gv.map(g => ({ ma: g.ma, ten: g.ten, loai: g.loai, kn: g.kn, cn: g.cn })) };
      const g = groups[groups.length - 1];
      if (idx && g && g.idx === idx) { g.last = data; g.wTo = w; }
      else groups.push({ idx, wFrom: w, wTo: w, first: data, last: data });
    }
    const nghi = st.nghiLe || [], used = new Set();
    const list = groups.map(g => {
      const base = g.idx ? `Đợt ${g.idx}` : `Tuần ${g.wFrom}`;
      let nm = base, k = 2; while (used.has(nm)) nm = `${base} (${k++})`; used.add(nm);
      return { sheet: nm, label: window.Export.dotLabel(g, nghi), data: g.first };
    });
    const out = window.Export.multiWorkbook(ExcelJS, list);
    ui.download(`TKB_${C.fileTag()}_Tuan${weeks[0]}-${weeks[weeks.length - 1]}_${ui.stamp()}.xlsx`, new Blob([await out.wb.xlsx.writeBuffer()]));
  } catch (e) { alert('Không xuất được Excel: ' + e.message); }
}
function unlock(w) {
  if (!confirm(`Bỏ chốt tuần ${w}? Tuần này không còn được cộng vào thống kê. Bản TKB đã chốt sẽ bị xoá khỏi kho.`)) return;
  delete ui.state().kho[w];
  if (shown === w) shown = null;
  ui.save(); ui.render();
}
/* Nhập các tuần đã đẩy lên (tkb-data.json) vào kho của trình duyệt này.
   Mỗi tuần lập bản chụp như lúc chốt; kế hoạch lấy theo PCCM hiện tại. Tuần trùng số thì ghi thêm 0.5 (vd: tuần 18 đệm). */
async function importTkb() {
  try {
    const r = await fetch('../tkb-data.json', { cache: 'no-store' });
    if (!r.ok) throw new Error('không đọc được tkb-data.json (mã ' + r.status + ')');
    const j = await r.json(), st = ui.state();
    st.kho = st.kho || {};
    let n = 0, skip = 0;
    for (const e of (Array.isArray(j.list) ? j.list : [j])) {
      if (!e.START || !e.W0) continue;
      const end = e.END || e.START, weeks = [];
      for (let k = 0; S.addDays(e.START, 7 * k) <= end; k++) weeks.push({ k, mon: S.addDays(e.START, 7 * k) });
      for (const { k, mon } of weeks) {
        let key = +e.W0 + k;
        if (st.kho[key]) key += 0.5;
        if (st.kho[key]) { skip++; continue; }
        const grid = {};
        for (const line of e.RAW) {
          const i = line.indexOf(':'), [d, p] = line.slice(0, i).split('.');
          line.slice(i + 1).split('|').forEach((c, x) => {
            if (!c) return;
            const kk = e.CLASSES[x] + '|' + d + '|' + p;
            if (c === 'CHÀO CỜ') { grid[kk] = ['CHÀO CỜ', '']; return; }
            const q = c.lastIndexOf('-');
            grid[kk] = q < 0 ? [c, ''] : [c.slice(0, q), c.slice(q + 1)];
          });
        }
        const res = {
          grid, start: mon, chaoCo: Object.values(grid).some(v => v[0] === 'CHÀO CỜ'), report: [],
          lop: e.CLASSES.map(l => ({ lop: l, gvcn: e.ROOM[l][1], phong: e.ROOM[l][0] })),
          gv: e.TEACHERS.map(t => ({ ma: t[0], ten: t[1], loai: t[2] || 'Cơ hữu' })),
        };
        st.kho[key] = S.snapshot(st, key, res, Date.now());
        n++;
      }
    }
    ui.save(); ui.render();
    alert(`Đã nhập ${n} tuần vào kho. Bỏ qua ${skip} tuần đã có sẵn.`);
  } catch (e) { alert('Không nhập được: ' + e.message); }
}
function importSection() {
  const { h, btn } = ui;
  return h('section', null, h('h2', null, 'Nhập TKB đã đẩy lên'),
    h('div', { class: 'muted' }, 'Kho chỉ có các tuần đã chốt trong trình duyệt này. Bấm để đưa các tuần đã đẩy lên (tkb-data.json) vào kho để thống kê.'),
    h('div', { class: 'bar' }, btn('Nhập TKB từ tkb-data.json', importTkb, 'pri')));
}
/* Ngày nghỉ lễ: từ ngày – đến ngày, tên. Thống kê trừ các tiết của những ngày này. */
function nghiSection() {
  const { h, btn } = ui, list = ui.state().nghiLe || [];
  const tu = h('input', { type: 'date', 'aria-label': 'Từ ngày' }), den = h('input', { type: 'date', 'aria-label': 'Đến ngày' });
  const ten = h('input', { type: 'text', 'aria-label': 'Tên ngày nghỉ', placeholder: 'VD: Tết Dương lịch' });
  const add = () => {
    if (!tu.value || !den.value) return alert('Nhập từ ngày và đến ngày.');
    if (den.value < tu.value) return alert('Đến ngày phải sau hoặc bằng từ ngày.');
    const st = ui.state();
    st.nghiLe = [...(st.nghiLe || []), { tu: tu.value, den: den.value, ten: ten.value.trim() }];
    ui.save(); ui.render();
  };
  const del = i => { const st = ui.state(); st.nghiLe = st.nghiLe.filter((_, j) => j !== i); ui.save(); ui.render(); };
  return h('section', null, h('h2', null, 'Ngày nghỉ lễ'),
    h('div', { class: 'muted' }, 'Các tiết xếp vào ngày nghỉ không tính là thực dạy; kế hoạch lớp–môn và định mức GV giảm tương ứng. Tuần nghỉ cả tuần không được tính.'),
    h('div', { class: 'bar' }, tu, den, ten, btn('Thêm ngày nghỉ', add, 'pri')),
    list.length ? table(['Từ', 'Đến', 'Tên', ''], list.map((n, i) => [day(n.tu), day(n.den), n.ten || '', btn('Xoá', () => del(i), 'del')]))
      : h('div', { class: 'muted' }, 'Chưa có ngày nghỉ nào.'));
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
  if (!all.length) return [h('section', null, 'Kho chưa có tuần nào. Bấm nút nhập bên dưới để đưa các tuần đã đẩy lên vào kho, hoặc vào tab "Xếp TKB", xếp xong bấm "Đẩy lên Xem TKB".'), importSection(), nghiSection()];
  const agg = S.aggregate(kho, from, to, window.Sub.usable(ui.state()), ui.state().nghiLe || []);
  const range = (label, value, set) => h('label', null, label + ' ', select(value, all.map(String), label === 'Từ tuần' ? 'đầu' : 'cuối', v => { set(v); ui.render(); }));
  const out = [
    h('section', null, h('h2', null, 'Các tuần đã chốt'),
      table(['Tuần', 'Ngày Thứ 2', 'Chưa đạt bắt buộc', ''], all.map(w => {
        const s = kho[w];
        return [String(w), day(s.start), String(s.hard.length),
          h('div', { class: 'bar tight' }, btn(shown === w ? 'Ẩn' : 'Xem', () => { shown = shown === w ? null : w; view = { by: 'all', who: '' }; ui.render(); }), btn('Excel', () => weekExcel(s)), btn('Bỏ chốt', () => unlock(w), 'del'))];
      })),
      h('div', { class: 'muted' }, 'Kho nằm trong trình duyệt này. Sau khi đẩy lên nên sao lưu ở tab Dữ liệu.'),
      h('div', { class: 'bar' }, btn('Nhập TKB từ tkb-data.json', importTkb))),
    h('section', null, h('h2', null, 'Xuất TKB theo đợt'),
      h('div', { class: 'muted' }, 'Các tuần cùng một đợt xếp (một TKB áp dụng cho nhiều tuần) thành một sheet "TKB toàn phân hiệu", A4 ngang vừa trang. Có trang mục lục liên kết tới các sheet.'),
      h('div', { class: 'bar' }, range('Từ tuần', tkbFrom, v => tkbFrom = v), range('Đến tuần', tkbTo, v => tkbTo = v),
        btn('Xuất TKB theo đợt', () => dotExcel(kho, tkbFrom || all[0], tkbTo || all[all.length - 1]), 'pri'))),
    nghiSection()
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
