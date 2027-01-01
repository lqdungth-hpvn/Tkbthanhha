/* Màn hình "Dạy thay" */
(function () {
'use strict';
const C = window.Core, S = window.Sub;
let ui, draft = null, openId = null;
const state = () => ui.state();
const uid = () => 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1000);
const when = (w, d, p) => `T${w} · Thứ ${d}${p ? ' tiết ' + p : ''}${S.dateOf(state(), w, d) ? ' (' + S.dateOf(state(), w, d).slice(0, 5) + ')' : ''}`;
const same = (a, o) => a.kieu === o.kieu && a.gv === o.gv && JSON.stringify(a.tra || null) === JSON.stringify(o.tra || null);
const sel = (value, opts, label, on) => { const e = ui.h('select', { 'aria-label': label, onchange: ev => on(ev.target.value) }, opts.map(([v, t]) => ui.h('option', { value: v }, t))); e.value = value; return e; };

function describe(a) {
  if (a.kieu === 'none') return 'Không có người thay (lớp nghỉ tiết này)';
  if (a.kieu === 'quanly') return `${a.gv} quản lý lớp (không tính tiết)`;
  if (a.kieu === 'doi') return `Đổi giờ với ${a.gv}: ${a.gv} dạy ${a.tra.mon} tiết này, ${a.gvNghi} trả ${when(a.tra.tuan, a.tra.thu, a.tra.tiet)}`;
  if (a.kieu === 'chuyen') return `Chuyển sang ${when(a.tra.tuan, a.tra.thu, a.tra.tiet)}`;
  return `${a.gv} dạy thay${a.kieu === 'bgd' ? ' (BGĐ)' : a.bac === 3 ? ' (gần chuyên môn)' : ''}`;
}
const label = o => o.kieu === 'quanly' ? `${o.gv} quản lý lớp` : o.kieu === 'none' ? 'Không có người thay'
  : o.kieu === 'doi' ? `Đổi giờ: ${o.gv} (${o.tra.mon}), trả ${when(o.tra.tuan, o.tra.thu, o.tra.tiet)}`
  : o.kieu === 'chuyen' ? `Chuyển sang ${when(o.tra.tuan, o.tra.thu, o.tra.tiet)}` : `${o.kieu === 'bgd' ? 'BGĐ' : o.bac === 3 ? 'Thay (gần môn)' : 'Thay'}: ${o.gv} · ${o.tong} tiết`;

function propose(slip) {
  const s = state(), mine = s.dc.filter(a => a.phieu === slip.id);
  if (mine.some(a => S.approved([a]).length) && !confirm('Phiếu này có dòng đã duyệt. Đề xuất lại sẽ thay toàn bộ, kể cả dòng đã duyệt. Tiếp tục?')) return;
  if (!S.lessons(s, slip).length) return alert('Không tìm thấy tiết nào của giáo viên này trong khoảng nghỉ (hoặc chưa có TKB để tra).');
  const res = S.propose(s, slip);
  s.dc = s.dc.filter(a => a.phieu !== slip.id).concat(res);
  openId = slip.id; ui.save(); ui.render();
}
function cancel(slip) {
  if (!confirm(`Huỷ phiếu nghỉ của ${slip.gv}? Các phương án của phiếu chuyển sang "Huỷ", TKB trở lại như gốc.`)) return;
  slip.huy = true; state().dc.forEach(a => { if (a.phieu === slip.id) a.trangThai = 'huy'; });
  ui.save(); ui.render();
}

function form() {
  const { h, btn } = ui, s = state();
  const weeks = Object.keys(s.kho).map(Number);
  if (!draft) { const w = weeks.length ? Math.max(...weeks) : ''; draft = { gv: '', loai: 'CONG_TAC', tw: w, td: 2, tp: 1, dw: w, dd: 2, dp: C.PERIODS.length, dongY: false, dotXuat: false }; }
  const d = draft;
  const week = (key, name) => h('input', { value: d[key], size: 3, inputmode: 'numeric', 'aria-label': name, onchange: e => { d[key] = /^\d+$/.test(e.target.value.trim()) ? +e.target.value : ''; if (key === 'tw' && (d.dw === '' || d.dw < d.tw)) d.dw = d.tw; ui.render(); } });
  const pick = (key, list, name, prefix) => sel(String(d[key]), list.map(v => [String(v), prefix + v]), name, v => { d[key] = +v; ui.render(); });
  const check = (key, text) => h('label', null, h('input', { type: 'checkbox', checked: d[key], onchange: e => { d[key] = e.target.checked; ui.render(); } }), ' ' + text);
  const add = () => {
    if (!d.gv || d.tw === '' || d.dw === '') return alert('Chọn giáo viên và ghi số tuần.');
    if (d.dw * 100 + d.dd * 10 + d.dp < d.tw * 100 + d.td * 10 + d.tp) return alert('Thời điểm kết thúc đang trước thời điểm bắt đầu.');
    const slip = { ...d, id: uid() };
    s.nghi.unshift(slip); draft = null; ui.save(); propose(slip);
  };
  return h('section', null, h('h2', null, 'Phiếu nghỉ mới'),
    h('div', { class: 'bar' }, sel(d.gv, [['', 'Chọn giáo viên'], ...s.gv.filter(g => g.ma).map(g => [g.ma, g.ma])], 'Người nghỉ', v => { d.gv = v; ui.render(); }),
      sel(d.loai, Object.entries(S.LOAI).map(([k, v]) => [k, v[0]]), 'Loại nghỉ', v => { d.loai = v; ui.render(); })),
    h('div', { class: 'bar' }, h('span', null, 'Từ tuần'), week('tw', 'Từ tuần'), pick('td', C.DAYS, 'Từ thứ', 'Thứ '), pick('tp', C.PERIODS, 'Từ tiết', 'Tiết ')),
    h('div', { class: 'bar' }, h('span', null, 'Đến tuần'), week('dw', 'Đến tuần'), pick('dd', C.DAYS, 'Đến thứ', 'Thứ '), pick('dp', C.PERIODS, 'Đến tiết', 'Tiết ')),
    h('div', { class: 'bar' }, S.LOAI[d.loai][1] ? h('span', { class: 'muted' }, 'Loại này người nghỉ trả tiết: xét đổi giờ trước.') : check('dongY', 'Người nghỉ đồng ý đổi giờ nếu không có người thay'), check('dotXuat', 'Nghỉ đột xuất (báo dưới 1 ngày)')),
    h('div', { class: 'bar' }, btn('Lập phiếu và đề xuất', add, 'pri')),
    h('div', { class: 'muted' }, 'App chỉ lưu loại nghỉ, không ghi lý do chi tiết.'));
}

function detail(slip) {
  const { h, btn } = ui, s = state();
  const rows = s.dc.filter(a => a.phieu === slip.id);
  if (!rows.length) return h('div', { class: 'muted' }, 'Chưa có phương án. Bấm "Đề xuất".');
  return h('div', { class: 'scroll' }, h('table', { class: 'subs' },
    h('thead', null, h('tr', null, ['Tiết vắng', 'Lớp, môn', 'Phương án', 'Trạng thái', 'Lưu ý'].map(t => h('th', null, t)))),
    h('tbody', null, rows.map(a => {
      const L = { tuan: a.tuan, thu: a.thu, tiet: a.tiet, lop: a.lop, mon: a.mon, tam: (S.base(s, a.tuan) || {}).tam };
      const done = a.trangThai === 'da_thuc_hien', off = a.trangThai === 'huy';
      const opts = off ? [] : S.candidates(s, slip, L, S.live(s.dc).filter(x => x !== a));
      /* tối đa 3 phương án cho mỗi tiết, thêm Ban Giám đốc để chọn tay */
      const shown = a.kieu === 'quanly' || L.mon === 'SH' || L.mon === 'CHÀO CỜ' ? opts : opts.filter(o => o.bac !== 6).slice(0, 3).concat(opts.filter(o => o.bac === 6));
      const valid = a.kieu === 'none' || opts.some(o => same(a, o));
      const list = shown.concat(S.NONE);
      if (!list.some(o => same(a, o))) list.unshift(a);
      const cur = list.findIndex(o => same(a, o));
      const choose = i => {
        const e = S.entry(s, slip, L, list[+i], a.id);
        e.canhBao = S.warnings(s, slip, L, e, S.live(s.dc).filter(x => x !== a));
        Object.assign(a, e); ui.save(); ui.render();
      };
      const status = v => {
        if (S.approved([{ trangThai: v }]).length && !done && !valid) alert('Phương án này không còn hợp lệ. Chọn phương án khác rồi mới duyệt.');
        else { a.trangThai = v; ui.save(); }
        ui.render();
      };
      const notes = a.canhBao.slice();
      if (!off && !done && (!valid || S.stale(s, a))) notes.unshift('CẦN KIỂM TRA LẠI: TKB, lịch nghỉ hoặc phương án khác đã đổi');
      if (a.canDongY) notes.push('Cần người nghỉ đồng ý');
      return h('tr', { class: off ? 'off' : a.kieu === 'none' ? 'flag' : '' },
        h('td', null, when(a.tuan, a.thu, a.tiet)), h('td', null, `${a.lop} · ${a.mon}`),
        h('td', { class: 'plan' }, off || done || S.approved([a]).length ? describe(a) : sel(String(cur), list.map((o, i) => [String(i), label(o)]), `Phương án ${a.lop} thứ ${a.thu} tiết ${a.tiet}`, choose),
          a.kieu === 'doi' && !(off || done || S.approved([a]).length) ? h('div', { class: 'muted' }, describe(a)) : null),
        h('td', null, sel(a.trangThai, Object.entries(S.STATUS), `Trạng thái ${a.lop} thứ ${a.thu} tiết ${a.tiet}`, status)),
        h('td', { class: 'note' }, notes.map(n => h('div', { class: n.startsWith('CẦN') ? 'err' : 'muted' }, n))));
    }))));
}

/* ---------- Phiếu in ---------- */
async function print(slips) {
  const s = state(), head = ['Người nghỉ', 'Tuần', 'Thứ', 'Ngày', 'Tiết', 'Lớp', 'Môn', 'Phương án', 'Trạng thái'];
  const ids = new Set(slips.map(x => x.id));
  const rows = s.dc.filter(a => ids.has(a.phieu) && a.trangThai !== 'huy').sort((a, b) => a.tuan - b.tuan || a.thu - b.thu || a.tiet - b.tiet);
  if (!rows.length) return alert('Chưa có phương án nào để in.');
  const teacher = [], klass = [];
  for (const a of S.approved(rows)) {
    const d = (w, t) => [w, t, S.dateOf(s, w, t)];
    const L = [...d(a.tuan, a.thu), a.tiet, a.lop];
    if (a.kieu === 'thay' || a.kieu === 'bgd') { teacher.push([a.gv, ...L, a.mon, `Dạy thay ${a.gvNghi}`]); klass.push([...L, `${a.mon}: ${a.gv} dạy thay ${a.gvNghi}`]); }
    else if (a.kieu === 'quanly') { teacher.push([a.gv, ...L, a.mon, `Quản lý lớp thay ${a.gvNghi}`]); klass.push([...L, `${a.mon}: ${a.gv} quản lý lớp`]); }
    else if (a.kieu === 'none') klass.push([...L, `Nghỉ tiết ${a.mon}`]);
    else {
      const L2 = [...d(a.tra.tuan, a.tra.thu), a.tra.tiet, a.lop];
      if (a.kieu === 'doi') { teacher.push([a.gv, ...L, a.tra.mon, `Đổi giờ với ${a.gvNghi}: dạy tiết này thay cho ${when(a.tra.tuan, a.tra.thu, a.tra.tiet)}`]); klass.push([...L, `Học ${a.tra.mon} (${a.gv}) thay ${a.mon}`]); }
      else klass.push([...L, `Không học ${a.mon}, chuyển sang ${when(a.tra.tuan, a.tra.thu, a.tra.tiet)}`]);
      teacher.push([a.gvNghi, ...L2, a.mon, `Trả tiết nghỉ ${when(a.tuan, a.thu, a.tiet)}`]); klass.push([...L2, `Học ${a.mon} (${a.gvNghi})`]);
    }
  }
  const byWho = (x, y) => String(x[0]).localeCompare(String(y[0]), 'vi') || x[1] - y[1] || x[2] - y[2] || x[4] - y[4];
  try {
    const wb = window.StatsExport.listWorkbook(ExcelJS, [
      { name: 'Phiếu phân công', title: 'PHIẾU PHÂN CÔNG DẠY THAY, ĐỔI GIỜ', head, widths: [13, 7, 6, 12, 6, 8, 10, 62, 13], sign: true,
        rows: rows.map(a => [a.gvNghi, a.tuan, a.thu, S.dateOf(s, a.tuan, a.thu), a.tiet, a.lop, a.mon, describe(a), S.STATUS[a.trangThai]]) },
      { name: 'Báo giáo viên', title: 'DANH SÁCH BÁO GIÁO VIÊN (đã duyệt)', head: ['Giáo viên', 'Tuần', 'Thứ', 'Ngày', 'Tiết', 'Lớp', 'Môn', 'Nội dung'], widths: [13, 7, 6, 12, 6, 8, 10, 62], rows: teacher.sort(byWho) },
      { name: 'Báo lớp', title: 'DANH SÁCH BÁO LỚP (đã duyệt)', head: ['Tuần', 'Thứ', 'Ngày', 'Tiết', 'Lớp', 'Nội dung'], widths: [7, 6, 12, 6, 8, 70], rows: klass.sort((x, y) => String(x[4]).localeCompare(String(y[4])) || x[0] - y[0] || x[1] - y[1] || x[3] - y[3]) }]);
    ui.download(`TKB_${C.fileTag()}_DayThay_${ui.stamp()}.xlsx`, new Blob([await wb.xlsx.writeBuffer()]));
  } catch (e) { alert('Không xuất được Excel: ' + e.message); }
}

function screen() {
  const { h, btn } = ui, s = state();
  if (!Object.keys(s.kho).length && !Object.values(s.weeks).some(w => w.result)) return [h('section', null, 'Chưa có TKB để tra tiết vắng. Vào tab "Xếp TKB" xếp và đẩy lên Xem TKB trước.')];
  const staff = s.gv.filter(g => g.ma && (!g.loai || g.loai === 'Cơ hữu'));
  const missing = staff.filter(g => !S.teachable(s, g).length).length;
  const field = (g, key, name, size, hint) => h('input', { value: g[key] ?? '', placeholder: hint, size, 'aria-label': `${name} ${g.ma}`, onchange: e => { g[key] = C.txt(e.target.value); ui.save(); ui.render(); } });
  const cfg = S.cfgOf(s), setCfg = (k, v) => { s.cfg = { ...cfg, [k]: v }; ui.save(); ui.render(); };
  return [
    missing ? h('section', { class: 'warn' }, `${missing} giáo viên cơ hữu chưa có môn trong phân công chuyên môn và chưa ghi "Môn được dạy" nên chưa được đề xuất dạy thay.`) : null,
    form(),
    h('section', null, h('h2', null, 'Phiếu nghỉ đã lập'),
      !s.nghi.length ? h('div', { class: 'muted' }, 'Chưa có phiếu.') : h('div', null,
        h('div', { class: 'bar' }, btn('In tất cả phiếu còn hiệu lực', () => print(s.nghi.filter(x => !x.huy)))),
        s.nghi.map(p => {
          const rows = s.dc.filter(a => a.phieu === p.id), ok = S.approved(rows).length, none = rows.filter(a => a.kieu === 'none' && a.trangThai !== 'huy').length;
          return h('div', { class: 'slip' },
            h('div', { class: 'bar' }, h('b', null, p.gv), h('span', null, `${S.LOAI[p.loai][0]} · ${when(p.tw, p.td, p.tp)} → ${when(p.dw, p.dd, p.dp)}`),
              p.huy ? h('span', { class: 'err' }, 'Đã huỷ') : h('span', { class: 'muted' }, `${rows.length} tiết, ${ok} đã duyệt${none ? `, ${none} chưa có người` : ''}`)),
            h('div', { class: 'bar' }, btn(openId === p.id ? 'Ẩn' : 'Mở', () => { openId = openId === p.id ? null : p.id; ui.render(); }),
              p.huy ? null : btn('Đề xuất', () => propose(p)), p.huy ? null : btn('In phiếu', () => print([p])), p.huy ? null : btn('Huỷ phiếu', () => cancel(p), 'del')),
            openId === p.id ? detail(p) : null);
        }))),
    h('section', null, h('h2', null, 'Môn được dạy'),
      h('div', { class: 'muted' }, 'Để trống thì app lấy theo phân công chuyên môn (chữ mờ trong ô). Chỉ ghi khi muốn khác: ghi vào là thay cho danh sách lấy tự động, cách nhau dấu phẩy, ví dụ: Toán, Tin. CNCN và CNNN là hai môn khác nhau; chuyên đề (CĐ) tính theo môn gốc. "Môn gần" chỉ ghi khi đã được xác nhận. Người có chức vụ Giám đốc, Phó giám đốc chỉ được chọn tay.'),
      h('details', null, h('summary', null, `${staff.length - missing}/${staff.length} giáo viên cơ hữu đã có môn`),
        h('div', { class: 'scroll' }, h('table', { class: 'stat' }, h('thead', null, h('tr', null, ['Giáo viên', 'Môn được dạy', 'Môn gần đã xác nhận', 'Chức vụ'].map(t => h('th', null, t)))),
          h('tbody', null, staff.map(g => h('tr', null, h('td', null, g.ma), h('td', null, field(g, 'mon', 'Môn được dạy', 22, S.assigned(s, g.ma).join(', '))), h('td', null, field(g, 'gan', 'Môn gần', 14)),
            h('td', null, sel(g.cv || '', [['', 'Giáo viên'], ['Giám đốc', 'Giám đốc'], ['Phó giám đốc', 'Phó giám đốc']], `Chức vụ ${g.ma}`, v => { g.cv = v; ui.save(); ui.render(); }))))))))),
    h('section', null, h('h2', null, 'Lịch năm học và cấu hình'),
      h('div', { class: 'bar' }, h('label', null, 'Số tuần tìm đổi ', h('input', { value: cfg.soTuanTim, size: 2, inputmode: 'numeric', onchange: e => { const v = +e.target.value; setCfg('soTuanTim', Number.isInteger(v) && v >= 0 ? v : 2); } })),
        h('label', null, 'Tuần nghỉ (Tết…) ', h('input', { value: cfg.tuanNghi, size: 8, placeholder: '23, 24', onchange: e => setCfg('tuanNghi', C.txt(e.target.value)) })),
        h('label', null, 'Ngày nghỉ lẻ ', h('input', { value: cfg.ngayNghi, size: 24, placeholder: '30/04/2027, 03/05/2027', onchange: e => setCfg('ngayNghi', C.txt(e.target.value)) }))))
  ].filter(Boolean);
}
window.SubViews = helpers => { ui = helpers; return { sub: screen }; };
})();
