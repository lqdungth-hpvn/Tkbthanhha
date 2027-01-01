(function () {
'use strict';
const C = window.Core, KEY = 'tkb-phanhieu-v1';
let state = C.emptyState(), tab = 'data', week = '', filter = { lop: '', gv: '' }, storageOk = true, message = null;
const main = document.getElementById('main');
const useUnit = () => { const u = C.useUnit(state), t = `Xếp TKB · ${u.tenDiaDiem}`; document.title = t; document.querySelector('header h1').textContent = t; };

try { const s = localStorage.getItem(KEY); if (s) { state = { ...C.emptyState(), ...JSON.parse(s) }; if (state.pccm.length) tab = 'pccm'; } }
catch (e) { storageOk = false; }
useUnit();
/* đổi cấu hình: quy tắc cài sẵn chưa bị sửa tên thì đổi tên theo cấu hình mới */
function setUnit(patch) {
  const before = C.defaultRules();
  state.cfg = { ...state.cfg, dv: C.cleanUnit({ ...C.U(), ...patch }) };
  useUnit();
  const after = C.defaultRules();
  state.chung.forEach(r => {
    const i = before.findIndex(x => x.ten === r.ten); if (i < 0) return;
    r.ten = after[i].ten;
    if (r.note === before[i].note) r.note = after[i].note;
    if (/^Không giáo viên nào có/.test(r.ten) && r.val === before[i].val) r.val = after[i].val;
  });
}
function save(isBackup) {
  if (isBackup !== true) state.changedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(state)); storageOk = true; } catch (e) { storageOk = false; }
}

const ensureRules = () => { if (!state.chung.length) state.chung = C.defaultRules(); };
ensureRules();

/* giữ số tiết kiêm nhiệm đã điền khi nhập lại danh sách giáo viên */
function keepDuties(list) {
  const old = Object.fromEntries(state.gv.map(g => [g.ma, g]));
  return list.map(g => { const o = old[g.ma] || {}; return { ...g, kn: g.kn ?? o.kn ?? '', cn: g.cn ?? o.cn ?? '', dm: g.dm ?? o.dm ?? '', cv: g.cv ?? o.cv ?? '', mon: g.mon ?? o.mon ?? '', gan: g.gan ?? o.gan ?? '' }; });
}

/* dựng phần tử, không dùng innerHTML cho dữ liệu */
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (v !== false && v !== undefined) el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false));
  return el;
}
const btn = (label, fn, cls) => h('button', { class: cls || '', type: 'button', onclick: fn }, label);
const gvList = () => state.gv.map(g => g.ma);
const lopList = () => state.lop.map(l => l.lop);
const monList = () => [...new Set(state.pccm.map(r => r.mon))].sort((a, b) => a.localeCompare(b, 'vi'));

function field(row, key, opt = {}) {
  const done = v => { row[key] = opt.number ? C.num(v) : C.txt(v); save(); render(); };
  if (opt.options) {
    const list = opt.options.slice();
    if (row[key] !== '' && !list.includes(row[key])) list.push(row[key]);
    const sel = h('select', { onchange: e => done(e.target.value), 'aria-label': opt.label }, h('option', { value: '' }, ''), list.map(o => h('option', { value: o }, opt.text ? opt.text(o) : o)));
    sel.value = row[key] ?? '';
    return sel;
  }
  return h('input', { value: row[key] ?? '', onchange: e => done(e.target.value), inputmode: opt.number ? 'numeric' : false, list: opt.datalist, 'aria-label': opt.label });
}

/* bảng sửa trực tiếp */
function grid(rows, cols, opt = {}) {
  const shown = rows.map((r, i) => [r, i]).filter(([r]) => !opt.filter || opt.filter(r));
  return h('div', { class: 'scroll' }, h('table', null,
    h('thead', null, h('tr', null, cols.map(c => h('th', null, c.label)), h('th', null, ''))),
    h('tbody', null, shown.map(([row, i]) => h('tr', { class: [row.bat === false ? 'off' : '', opt.flag && opt.flag(row) ? 'flag' : ''].join(' ') },
      cols.map(c => h('td', { class: c.cls || '' }, c.toggle
        ? h('input', { type: 'checkbox', checked: row.bat !== false, 'aria-label': 'Bật', onchange: e => { row.bat = e.target.checked; save(); render(); } })
        : field(row, c.key, c))),
      h('td', null, btn('✕', () => { if (opt.remove) return opt.remove(row, i); if (confirm('Xoá dòng này?')) { rows.splice(i, 1); save(); render(); } }, 'del')))))));
}

/* ---------- Tệp ---------- */
const fileInput = document.getElementById('file'), restoreInput = document.getElementById('restore');
let fileMode = 'template';
function pick(mode) { fileMode = mode; fileInput.value = ''; fileInput.click(); }
fileInput.onchange = async () => {
  const f = fileInput.files[0]; if (!f) return;
  try {
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    ({ template: importTemplate, timetable: importTimetable, rules: importRules })[fileMode](wb, f.name);
  } catch (e) { message = { err: true, text: `Không đọc được "${f.name}": ${e.message}` }; render(); }
};
/* Sheet để trống: giữ nguyên phần đang có trong app */
const dropEmpty = part => Object.fromEntries(Object.entries(part).filter(([k, v]) => k === 'dv' || Object.keys(v).length));
function importTemplate(wb, name) {
  if (!C.isTemplate(wb)) throw new Error('Đây không phải mẫu nhập (không có sheet PCCM).');
  const part = dropEmpty(C.readTemplate(XLSX, wb));
  if (!Object.keys(part).some(k => k !== 'dv')) throw new Error('Mẫu chưa điền dữ liệu.');
  const names = { dv: 'Cấu hình đơn vị', pccm: 'PCCM', changes: 'Thay đổi theo tuần', gv: 'Giáo viên', lop: 'Lớp', khung: 'Khung tiết', rieng: 'Ràng buộc riêng', chung: 'Quy tắc chung' };
  const got = Object.keys(part).map(k => names[k]).join(', ');
  if (state.pccm.length && !confirm(`Thay các phần sau bằng nội dung trong "${name}": ${got}?`)) return;
  if (part.gv) part.gv = keepDuties(part.gv);
  const { dv, ...data } = part;
  if (dv) setUnit(dv);
  Object.assign(state, data); ensureRules(); save();
  message = { text: `Đã nhập từ "${name}": ${got}.` }; render();
}
function importTimetable(wb, name) {
  if (!C.isTimetable(wb)) throw new Error('Tệp không có sheet "TKB toàn phân hiệu".');
  const t = C.readTimetable(XLSX, wb);
  if (t.bad.length) throw new Error(`Có ${t.bad.length} ô không đúng dạng "Môn-GV", ví dụ ${t.bad.slice(0, 3).join('; ')}.`);
  const d = C.diffPccm(state.pccm, t.pccm);
  if (state.pccm.length && !confirm(`Lấy phân công, khung tiết, giáo viên, lớp từ "${name}".\n` +
    (d.length ? `${d.length} thay đổi so với PCCM đang có:\n${d.slice(0, 15).join('\n')}${d.length > 15 ? '\n…' : ''}` : 'PCCM không đổi.'))) return;
  state.pccm = t.pccm; state.khung = t.khung; state.lop = t.lop;
  if (t.gv) state.gv = keepDuties(t.gv);
  save();
  message = { text: `Đã lấy ${t.pccm.reduce((a, r) => a + r.tiet, 0)} tiết từ "${name}". Ràng buộc giữ nguyên.` }; render();
}
function importRules(wb, name) {
  const part = dropEmpty(C.readTemplate(XLSX, wb));
  if (!part.rieng && !part.chung) throw new Error('Tệp không có sheet ràng buộc (RangBuocRieng, QuyTacChung).');
  if (state.rieng.length && !confirm(`Thay ràng buộc đang có bằng ràng buộc trong "${name}"? Phân công, khung tiết, giáo viên, lớp giữ nguyên.`)) return;
  if (part.dv) setUnit(part.dv);
  if (part.rieng) state.rieng = part.rieng;
  if (part.chung) state.chung = part.chung;
  save();
  message = { text: `Đã nạp ${state.rieng.length} ràng buộc riêng và ${state.chung.length} quy tắc chung từ "${name}". PCCM giữ nguyên.` }; render();
}
function resetRules() {
  if (!confirm('Đưa quy tắc chung về bộ cài sẵn? Cột "Miễn áp dụng" được giữ lại.')) return;
  const old = Object.fromEntries(state.chung.map(r => [r.ten, r.mien]));
  state.chung = C.defaultRules().map(r => ({ ...r, mien: old[r.ten] || '' })); save(); render();
}
function removeTeacher(g, i) {
  const ma = g.ma;
  if (!ma) { state.gv.splice(i, 1); save(); return render(); }
  const mine = state.pccm.filter(r => r.gv === ma), list = mine.map(r => `${r.lop} ${r.mon} (${r.tiet})`);
  const total = mine.reduce((a, r) => a + (+r.tiet || 0), 0), cn = state.lop.filter(l => l.gvcn === ma).map(l => l.lop);
  if (!confirm(`Xoá giáo viên ${ma}?` + (list.length ? `\n${total} tiết cần giao lại: ${list.join(', ')}.` : '') + (cn.length ? `\nLớp ${cn.join(', ')} cần chủ nhiệm mới.` : '') + '\nRàng buộc riêng của người này cũng bị xoá.')) return;
  state.gv.splice(i, 1);
  mine.forEach(r => r.gv = '');
  state.changes = state.changes.filter(r => r.gv !== ma);
  state.rieng = state.rieng.filter(r => r.gv !== ma && !(r.loai === 'Không trùng giờ' && r.val === ma));
  state.lop.forEach(l => { if (l.gvcn === ma) l.gvcn = ''; });
  state.chung.forEach(r => r.mien = C.exempt(r).filter(x => x !== ma).join(', '));
  save();
  message = { text: `Đã xoá ${ma}.` + (list.length ? ` Cần giao lại ${total} tiết: ${list.join(', ')} (tab Phân công, dòng tô vàng).` : '') + (cn.length ? ` Chọn chủ nhiệm mới cho lớp ${cn.join(', ')}.` : ''), err: !!(list.length || cn.length) };
  render();
}
function removeClass(l, i) {
  const lop = l.lop, n = state.pccm.filter(r => r.lop === lop).reduce((a, r) => a + (+r.tiet || 0), 0);
  if (lop && !confirm(`Xoá lớp ${lop}? ${n} tiết phân công, khung tiết và thay đổi theo tuần của lớp này cũng bị xoá.`)) return;
  state.lop.splice(i, 1);
  if (lop) {
    state.pccm = state.pccm.filter(r => r.lop !== lop);
    state.changes = state.changes.filter(r => r.lop !== lop);
    delete state.khung[lop];
    Object.values(state.weeks || {}).forEach(w => delete w.khung[lop]);
    message = { text: `Đã xoá lớp ${lop} và ${n} tiết phân công.` };
  }
  save(); render();
}
const stamp = () => { const d = new Date(); return [d.getFullYear() % 100, d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join(''); };
const clock = () => new Date().toTimeString().slice(0, 5).replace(':', '');
function download(name, blob) {
  const a = h('a', { href: URL.createObjectURL(blob), download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportExcel() {
  const data = XLSX.write(C.writeTemplate(XLSX, state), { type: 'array', bookType: 'xlsx' });
  download(`TKB_${C.fileTag()}_MauNhap_${stamp()}_${clock()}.xlsx`, new Blob([data]));
}
async function exportSample(kind) {
  const label = { full: 'NhapDuLieu', rules: 'RangBuoc', tkb: 'TKBTuanTruoc' }[kind];
  const data = await Mau.build(ExcelJS, C, state, kind).xlsx.writeBuffer();
  download(`TKB_${C.fileTag()}_MauTrong${label}_${stamp()}.xlsx`, new Blob([data]));
}
function backup() {
  state.lastBackup = state.changedAt || (state.changedAt = Date.now()); save(true);
  download(`TKB_${C.fileTag()}_SaoLuu_${stamp()}_${clock()}.json`, new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
  render();
}
restoreInput.onchange = async () => {
  const f = restoreInput.files[0]; if (!f) return;
  try {
    const s = JSON.parse(await f.text());
    if (s.v !== 1 || !['pccm', 'changes', 'gv', 'lop', 'rieng', 'chung'].every(k => Array.isArray(s[k])) || typeof s.khung !== 'object') throw new Error('không phải tệp sao lưu của app này.');
    const lost = Object.keys(state.kho || {}).filter(w => !(s.kho || {})[w]);
    if (state.pccm.length && !confirm(`Ghi đè toàn bộ dữ liệu trên máy này bằng "${f.name}"?` + (lost.length ? `\nTệp này không có tuần đã chốt: ${lost.join(', ')}. Các tuần đó sẽ mất khỏi kho.` : ''))) return;
    state = { ...C.emptyState(), ...s }; useUnit(); ensureRules(); save(); message = { text: `Đã khôi phục từ "${f.name}".` };
  } catch (e) { message = { err: true, text: `Không khôi phục được: ${e.message}` }; }
  render();
};

/* ---------- Các màn hình ---------- */
function checkBox() {
  if (!state.pccm.length) return null;
  const { errors, warns } = C.validate(state, week);
  return h('section', null, h('h2', null, `Kiểm tra${week !== '' ? ` · tuần ${week}` : ' · PCCM gốc'}`),
    !errors.length && !warns.length ? h('div', { class: 'ok' }, '✓ Dữ liệu khớp khung tiết, không thấy lỗi.') : null,
    errors.length ? h('div', { class: 'err' }, `${errors.length} lỗi cần sửa trước khi xếp:`, h('ul', null, errors.map(e => h('li', null, e)))) : null,
    warns.length ? h('div', { class: 'warn' }, 'Lưu ý:', h('ul', null, warns.map(e => h('li', null, e)))) : null);
}
function select(value, options, all, on) {
  const s = h('select', { onchange: e => on(e.target.value), 'aria-label': all }, h('option', { value: '' }, all), options.map(o => h('option', { value: o }, o)));
  s.value = value; return s;
}

const views = {
  data() {
    return [
      h('section', null, h('h2', null, 'Nhập dữ liệu'),
        h('div', { class: 'bar' }, btn('Tải mẫu Excel đã điền', () => pick('template'), 'pri'), btn('Lấy từ TKB tuần trước', () => pick('timetable')), btn('Chỉ nạp ràng buộc', () => pick('rules'))),
        h('div', { class: 'muted' }, 'Lần đầu: chọn tệp TKB_T.Ha_MauNhap (có đủ PCCM và ràng buộc). "Lấy từ TKB tuần trước" chỉ thay PCCM, khung tiết, giáo viên, lớp. "Chỉ nạp ràng buộc" lấy ràng buộc từ mẫu và giữ nguyên PCCM.')),
      h('section', null, h('h2', null, 'Xuất file mẫu (trống)'),
        h('div', { class: 'bar' }, btn('Mẫu nhập dữ liệu', () => exportSample('full')), btn('Mẫu ràng buộc', () => exportSample('rules')), btn('Mẫu TKB tuần trước', () => exportSample('tkb'))),
        h('div', { class: 'muted' }, 'Mỗi mẫu dùng cho một nút nhập ở trên, có sẵn sheet "Hướng dẫn". Muốn tệp có sẵn dữ liệu đang dùng thì bấm "Xuất Excel để sửa".')),
      h('section', null, h('h2', null, 'Xuất và sao lưu'),
        h('div', { class: 'bar' }, btn('Xuất Excel để sửa', exportExcel), btn('Sao lưu (.json)', backup, 'pri'), btn('Khôi phục từ tệp', () => { restoreInput.value = ''; restoreInput.click(); })),
        h('div', { class: 'muted' }, 'Dữ liệu chỉ nằm trong trình duyệt này. Xoá dữ liệu duyệt web là mất, nên sao lưu sau mỗi lần sửa. ',
          state.lastBackup ? (state.changedAt > state.lastBackup ? 'Có thay đổi chưa sao lưu.' : 'Đã sao lưu bản mới nhất.') : 'Chưa sao lưu lần nào.')),
      checkBox()
    ];
  },
  pccm() {
    const eff = C.effective(state, week);
    const match = r => (!filter.lop || r.lop === filter.lop) && (!filter.gv || r.gv === filter.gv);
    const cols = [
      { key: 'lop', label: 'Lớp', options: lopList(), cls: 'cls' }, { key: 'mon', label: 'Môn', datalist: 'mons' },
      { key: 'gv', label: 'Giáo viên', options: gvList(), cls: 'gv' }, { key: 'tiet', label: 'Tiết/tuần', number: true }];
    const shown = eff.rows.filter(match);
    return [
      h('datalist', { id: 'mons' }, monList().map(m => h('option', { value: m }))),
      checkBox(),
      h('section', null, h('h2', null, 'Phân công chuyên môn'),
        h('div', { class: 'bar' },
          select(filter.lop, lopList(), 'Mọi lớp', v => { filter.lop = v; render(); }),
          select(filter.gv, gvList(), 'Mọi giáo viên', v => { filter.gv = v; render(); }),
          h('label', null, 'Xem tuần ', h('input', { value: week, size: 4, inputmode: 'numeric', onchange: e => { const v = e.target.value.trim(); week = /^\d+$/.test(v) ? v : ''; render(); } })),
          week === '' ? btn('+ Thêm dòng', () => { state.pccm.unshift({ lop: filter.lop, mon: '', gv: filter.gv, tiet: '' }); save(); render(); }) : null,
          h('span', { class: 'muted' }, `${shown.reduce((a, r) => a + (+r.tiet || 0), 0)} tiết đang hiện`)),
        week === '' ? grid(state.pccm, cols, { filter: match, flag: r => !r.gv })
          : h('div', null, h('div', { class: 'muted' }, `PCCM áp dụng cho tuần ${week} (chỉ xem). Dòng tô vàng là dòng đã đổi.`),
            h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, cols.map(c => h('th', null, c.label)))),
              h('tbody', null, shown.map(r => h('tr', { class: r.changed ? 'flag' : '' }, [r.lop, r.mon, r.gv, r.tiet].map(v => h('td', null, String(v)))))))))),
      h('section', null, h('h2', null, 'Thay đổi theo tuần'),
        h('div', { class: 'bar' }, btn('+ Thêm thay đổi', () => { state.changes.push({ tuan: week, lop: filter.lop, mon: '', gv: '', tiet: '', note: '' }); save(); render(); })),
        h('div', { class: 'muted' }, 'Ví dụ: tuần 20, lớp 10A7, môn Sử, giáo viên mới, số tiết để trống nếu không đổi. Chia một môn cho hai người: thêm hai dòng và ghi số tiết. Đổi lâu dài thì sửa thẳng ở bảng trên.'),
        grid(state.changes, [{ key: 'tuan', label: 'Tuần' }, cols[0], cols[1], cols[2], { key: 'tiet', label: 'Tiết/tuần', number: true }, { key: 'note', label: 'Ghi chú', cls: 'wide' }])),
      h('section', null, h('h2', null, 'Tổng tiết theo giáo viên'),
        h('div', { class: 'muted' }, `Thực dạy không tính tiết sinh hoạt (SH) và chào cờ. Tiết/tuần = Thực dạy + Kiêm nhiệm (kiêm nhiệm khác + chủ nhiệm). Ô chủ nhiệm để trống thì tính ${C.U().giamCN} tiết cho giáo viên chủ nhiệm. Ô định mức để trống thì giáo viên cơ hữu tính ${C.U().dinhMuc}; thỉnh giảng mặc định 0 (có thể sửa); nghỉ thai sản không tính.`),
        week === '' ? null : h('div', { class: 'muted' }, state.kho && state.kho[+week] ? `Tuần ${week} đã chốt: tiết thực dạy cố định, chỉ sửa định mức và kiêm nhiệm (ghi vào bản chốt).` : `Tuần ${week} chưa chốt: định mức và kiêm nhiệm nhập ở đây chỉ áp dụng cho tuần này; để trống thì lấy theo giáo viên.`),
        h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, ['Giáo viên', 'Thực dạy', 'Kiêm nhiệm khác', 'Chủ nhiệm', 'Tổng kiêm nhiệm', 'Tiết/tuần', 'Định mức', 'Phân công chuyên môn (lớp, số tiết)'].map(t => h('th', null, t)))),
          h('tbody', null, state.gv.filter(g => g.ma && (!filter.gv || g.ma === filter.gv)).map(g => {
            const subj = {}, own = state.lop.filter(l => l.gvcn === g.ma).map(l => l.lop);
            let taught = 0;
            eff.rows.filter(r => r.gv === g.ma && r.mon !== 'SH').forEach(r => { taught += +r.tiet || 0; (subj[r.mon] = subj[r.mon] || []).push(`${r.lop} (${r.tiet})`); });
            /* tuần đã chốt (có trong kho): tiết thực dạy cố định, sửa định mức/kiêm nhiệm trong bản chốt. Tuần khác: sửa riêng cho tuần */
            const wk = week === '' ? null : +week, kwk = wk !== null && state.kho && state.kho[wk] ? state.kho[wk] : null;
            const kg = kwk ? (kwk.gv.find(x => x.ma === g.ma) || null) : null;
            const wo = wk !== null && !kwk ? (state.weekGv && state.weekGv[wk] && state.weekGv[wk][g.ma]) || {} : {};
            const getv = key => wk === null ? g[key] : kwk ? (kg ? kg[key] : undefined) : wo[key];
            const valOf = key => { const x = getv(key); return x !== undefined && x !== null ? x : g[key]; };
            const setv = (key, v) => {
              if (wk === null) { g[key] = v; return; }
              if (kwk) { if (kg) kg[key] = v === '' ? 0 : v; return; }
              state.weekGv = state.weekGv || {}; state.weekGv[wk] = state.weekGv[wk] || {}; state.weekGv[wk][g.ma] = state.weekGv[wk][g.ma] || {};
              if (v === '') delete state.weekGv[wk][g.ma][key]; else state.weekGv[wk][g.ma][key] = v;
            };
            const taughtNow = kwk ? ((window.Stats.weekTeachers(kwk).find(t => t.ma === g.ma) || {}).taught || 0) : taught;
            const d = C.duties({ ...g, kn: valOf('kn'), cn: valOf('cn') }, own.length > 0);
            const input = (key, label, hint) => h('input', { value: getv(key) ?? '', placeholder: hint, size: 4, inputmode: 'numeric', disabled: false, 'aria-label': `${label} ${g.ma}`, onchange: e => { const v = C.num(e.target.value); if (v === '' || (typeof v === 'number' && v >= 0)) { setv(key, v); save(); } render(); } });
            return h('tr', null, h('td', null, g.ma), h('td', null, String(taughtNow)), h('td', null, input('kn', 'Kiêm nhiệm khác', '0')),
              h('td', null, input('cn', 'Chủ nhiệm', own.length ? String(C.U().giamCN) : '0'), own.length ? h('div', { class: 'muted' }, own.join(', ')) : null),
              h('td', null, String(d.tong)), h('td', null, h('b', null, String(taughtNow + d.tong))), h('td', null, input('dm', 'Định mức', String(C.norm({ loai: g.loai }) || '—'))),
              h('td', { class: 'duty' }, Object.entries(subj).map(([m, x]) => h('div', null, h('b', null, m + ': '), x.join(', ')))));
          })))))
    ];
  },
  rules() {
    const mine = r => !filter.gv || r.gv === filter.gv;
    return [
      checkBox(),
      !state.rieng.length ? h('section', { class: 'warn' }, 'Chưa có ràng buộc riêng của giáo viên (lịch cố định, ngày nghỉ, tiết tránh). Bấm "Nạp ràng buộc từ Excel" và chọn mẫu nhập.') : null,
      h('section', null, h('div', { class: 'bar' }, btn('Nạp ràng buộc từ Excel', () => pick('rules'), 'pri'), btn('Quy tắc chung cài sẵn', resetRules))),
      h('section', null, h('h2', null, 'Ràng buộc riêng theo giáo viên'),
        h('div', { class: 'bar' }, select(filter.gv, gvList(), 'Mọi giáo viên', v => { filter.gv = v; render(); }),
          btn('+ Thêm ràng buộc', () => { state.rieng.unshift({ gv: filter.gv, loai: '', thu: '', tiet: '', val: '', muc: 'Bắt buộc', tt: '', tuan: 'Tất cả', note: '', bat: true }); save(); render(); })),
        h('div', { class: 'muted' }, `Thứ 2–${C.DAYS[C.DAYS.length - 1]}, tiết 1–${C.PERIODS.length}, cách nhau dấu phẩy. Để trống hoặc "Tất cả" là mọi tiết. Tuần: "Tất cả" hoặc "20, 21". Ưu tiên: số nhỏ quan trọng hơn.`),
        grid(state.rieng, [{ key: 'bat', label: 'Bật', toggle: true }, { key: 'gv', label: 'Giáo viên', options: gvList(), cls: 'gv' }, { key: 'loai', label: 'Loại', options: C.TYPES, cls: 'type', text: t => t.replace('tiết 5', 'tiết ' + C.PERIODS.length) },
          { key: 'thu', label: 'Thứ' }, { key: 'tiet', label: 'Tiết' }, { key: 'val', label: 'Giá trị', number: true }, { key: 'muc', label: 'Mức', options: C.LEVELS, cls: 'gv' },
          { key: 'tt', label: 'Thứ tự', number: true }, { key: 'tuan', label: 'Tuần' }, { key: 'note', label: 'Ghi chú', cls: 'wide' }], { filter: mine })),
      h('section', null, h('h2', null, 'Quy tắc chung'),
        grid(state.chung, [{ key: 'bat', label: 'Bật', toggle: true }, { key: 'ten', label: 'Quy tắc', cls: 'wide' }, { key: 'muc', label: 'Mức', options: C.LEVELS, cls: 'gv' },
          { key: 'tt', label: 'Thứ tự', number: true }, { key: 'val', label: 'Tham số', number: true }, { key: 'mien', label: 'Miễn áp dụng', cls: 'mien' }, { key: 'note', label: 'Ghi chú', cls: 'wide' }]))
    ];
  },
  frame() {
    return [checkBox(), h('section', null, h('h2', null, 'Khung tiết mặc định (gồm chào cờ và SH)'),
      h('div', { class: 'muted' }, 'Số tiết mỗi buổi của từng lớp. Cấu hình riêng từng tuần sẽ làm cùng bộ xếp.'),
      h('div', { class: 'scroll' }, h('table', null,
        h('thead', null, h('tr', null, h('th', null, 'Lớp'), C.DAYS.map(d => h('th', null, 'Thứ ' + d)), h('th', null, 'Ô dạy'), h('th', null, 'PCCM'))),
        h('tbody', null, lopList().map(l => {
          const k = state.khung[l] || (state.khung[l] = C.DAYS.map(() => 0));
          const need = C.slotsOfClass(state, l), have = C.byClass(C.effective(state, week).rows)[l] || 0;
          return h('tr', null, h('td', null, l), C.DAYS.map((d, i) => h('td', null, h('input', { value: k[i] || 0, inputmode: 'numeric', 'aria-label': `${l} thứ ${d}`, onchange: e => { const v = +e.target.value; if (Number.isInteger(v) && v >= 0 && v <= C.PERIODS.length) { k[i] = v; save(); } render(); } }))),
            h('td', null, String(need)), h('td', { class: need === have ? 'ok' : 'err' }, String(have)));
        })))))];
  },
  unit() {
    const u = C.U();
    const set = (k, v) => { setUnit({ [k]: v }); save(); render(); };
    /* buổi chiều: sửa, thêm, xoá dòng; đổi tiết chiều ngay cho lưới */
    const chEdit = (i, k, v) => { state.chieu = C.chiRows(state).map(r => ({ ...r })); state.chieu[i][k] = v; useUnit(); save(); render(); };
    const chDel = i => { state.chieu = C.chiRows(state).filter((_, j) => j !== i).map(r => ({ ...r })); useUnit(); save(); render(); };
    const chAdd = () => { state.chieu = [...C.chiRows(state).map(r => ({ ...r })), { thu: 5, soTiet: 3, lop: '', mon: '' }]; useUnit(); save(); render(); };
    const row = (label, el, hint) => h('tr', null, h('td', null, label), h('td', null, el), h('td', { class: 'muted' }, hint || ''));
    const text = (k, label, hint) => row(label, h('input', { value: u[k], size: 34, 'aria-label': label, onchange: e => set(k, e.target.value) }), hint);
    const number = (k, label, hint) => row(label, h('input', { value: u[k], size: 5, inputmode: 'numeric', 'aria-label': label, onchange: e => set(k, e.target.value.trim()) }), hint);
    const choose = (k, label, opts, hint) => { const e = h('select', { 'aria-label': label, onchange: ev => set(k, +ev.target.value) }, opts.map(([v, t]) => h('option', { value: v }, t))); e.value = String(u[k]); return row(label, e, hint); };
    const days = C.DAYS.map(d => [d, 'Thứ ' + d]), periods = C.PERIODS.map(p => [p, 'Tiết ' + p]);
    const box = (title, ...rows) => h('section', null, h('h2', null, title), h('div', { class: 'scroll' }, h('table', null, h('tbody', null, rows))));
    return [
      checkBox(),
      box('Tên đơn vị (in trên Excel và tên tệp)',
        text('tenTrungTam', 'Tên trung tâm'), text('tenDiaDiem', 'Điểm trường, phân hiệu'), text('dongDiaDiem', 'Dòng địa điểm trên TKB'),
        text('tenTep', 'Tên ngắn trong tên tệp', 'Ví dụ T.Ha'), text('namHoc', 'Năm học'), text('buoiHoc', 'Buổi học', 'Ví dụ Học sáng')),
      box('Lịch tuần',
        row('Có học Thứ 7', h('input', { type: 'checkbox', checked: u.thu7, 'aria-label': 'Có học Thứ 7', onchange: e => set('thu7', e.target.checked) }), 'Bật xong nhớ điền số tiết Thứ 7 ở tab Khung tiết.'),
        number('soTiet', 'Số tiết tối đa một buổi', 'Từ 3 đến 8'),
        choose('chaoCoThu', 'Chào cờ: thứ', days), choose('chaoCoTiet', 'Chào cờ: tiết', periods),
        choose('shThu', 'Sinh hoạt: thứ', [[0, 'Buổi cuối tuần của lớp'], ...days]), choose('shTiet', 'Sinh hoạt: tiết', [[0, 'Tiết cuối buổi'], ...periods])),
      box('Buổi chiều (thêm theo thứ, số tiết, lớp hoặc khối)',
        ...C.chiRows(state).map((r, i) => {
          const sel = h('select', { 'aria-label': 'Thứ', onchange: e => chEdit(i, 'thu', +e.target.value) }, days.map(([v, t]) => h('option', { value: v }, t)));
          sel.value = String(r.thu);
          return h('tr', null, h('td', null, sel),
            h('td', null, h('input', { value: r.soTiet, size: 3, inputmode: 'numeric', 'aria-label': 'Số tiết', onchange: e => chEdit(i, 'soTiet', e.target.value.trim()) })),
            h('td', null, h('input', { value: r.lop, size: 12, 'aria-label': 'Lớp hoặc khối', onchange: e => chEdit(i, 'lop', e.target.value.trim()) })),
            h('td', null, h('input', { value: r.mon, size: 24, 'aria-label': 'Môn theo tiết', onchange: e => chEdit(i, 'mon', e.target.value.trim()) })),
            h('td', null, h('button', { onclick: () => chDel(i) }, 'Xoá')));
        }),
        h('tr', null, h('td', null, h('button', { onclick: chAdd }, 'Thêm buổi chiều'))),
        h('tr', null, h('td', { class: 'muted' }, 'Lớp ghi tên đầy đủ (10A10) hoặc khối (10 = mọi lớp 10*). Số môn ghi theo tiết 1, 2, 3…, phải bằng số tiết. Môn phải có giáo viên trong C.CHIEU.mon (core.js).'))),
      box('Định mức',
        number('dinhMuc', 'Định mức tiết/tuần', 'Áp cho giáo viên cơ hữu để trống ô định mức'), number('giamCN', 'Tiết tính cho chủ nhiệm'),
        number('tranPT', 'Trần dạy thay (% định mức)'), number('tranNam', 'Cảnh báo dạy thêm (tiết/năm)')),
      box('Môn trong quy tắc (cách nhau dấu phẩy)',
        text('lienTiet', 'Môn cần 2 tiết liền', 'Được rải ít nhất 2 ngày'), text('hanChe', 'Môn hạn chế tiết cuối'),
        text('gop', 'Các môn tính chung một nhóm', 'Môn đầu tiên đại diện cho nhóm'))
    ];
  },
  people() {
    return [checkBox(),
      h('section', null, h('h2', null, 'Giáo viên'),
        h('div', { class: 'bar' }, btn('+ Thêm giáo viên', () => { state.gv.unshift({ ma: '', ten: '', loai: 'Cơ hữu' }); save(); render(); })),
        h('div', { class: 'muted' }, 'Viết tắt luôn có C. hoặc T. Đổi viết tắt ở đây không tự đổi trong PCCM và ràng buộc.'),
        grid(state.gv, [{ key: 'ma', label: 'Viết tắt' }, { key: 'ten', label: 'Họ và tên', cls: 'wide' }, { key: 'loai', label: 'Loại', options: ['Cơ hữu', 'Thỉnh giảng', 'Nghỉ thai sản'], cls: 'gv' }], { remove: removeTeacher })),
      h('section', null, h('h2', null, 'Lớp, chủ nhiệm, phòng'),
        h('div', { class: 'bar' }, btn('+ Thêm lớp', () => { state.lop.push({ lop: '', gvcn: '', phong: '' }); save(); render(); })),
        grid(state.lop, [{ key: 'lop', label: 'Lớp' }, { key: 'gvcn', label: 'Giáo viên chủ nhiệm', options: gvList(), cls: 'gv' }, { key: 'phong', label: 'Phòng' }], { remove: removeClass }))];
  }
};
const TABS = [['data', 'Dữ liệu'], ['pccm', 'Phân công'], ['rules', 'Ràng buộc'], ['frame', 'Khung tiết'], ['people', 'Giáo viên, lớp'], ['unit', 'Đơn vị'], ['solve', 'Xếp TKB'], ['sub', 'Dạy thay'], ['kho', 'Kho & thống kê']];
window.AppViews = views;
function render() {
  C.sortTeachers(state.gv);
  Object.assign(views, window.SolveViews && window.SolveViews({ h, btn, select, download, save, render, state: () => state, stamp, say: (text, err) => { message = text ? { text, err } : null; }, goto: id => { tab = id; message = null; render(); window.scrollTo(0, 0); } }),
    window.ArchiveViews({ h, btn, select, download, save, render, state: () => state, stamp }),
    window.SubViews({ h, btn, select, download, save, render, state: () => state, stamp }));
  const y = window.scrollY;
  const xs = [...main.querySelectorAll('.scroll')].map(e => e.scrollLeft);
  document.getElementById('tabs').replaceChildren(...TABS.map(([id, label]) => btn(label, () => { tab = id; message = null; render(); window.scrollTo(0, 0); }, id === tab ? 'on' : '')));
  main.replaceChildren(...[
    !storageOk ? h('section', { class: 'err' }, 'Trình duyệt không cho lưu dữ liệu. Hãy sao lưu ra tệp trước khi đóng trang.') : null,
    message ? h('section', { class: message.err ? 'err' : 'ok' }, message.text) : null,
    ...views[tab]()].filter(Boolean));
  main.querySelectorAll('.scroll').forEach((e, i) => e.scrollLeft = xs[i] || 0);
  window.scrollTo(0, y);
}
render();
})();
