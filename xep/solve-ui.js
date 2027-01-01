/* Màn hình "Xếp TKB" */
(function () {
'use strict';
const C = window.Core;
let week = null, running = null, view = { by: 'all', who: '' }, lastError = '';
let ui;

const weekData = w => { const s = ui.state(); if (!s.weeks) s.weeks = {}; return s.weeks[w] || null; };
function ensureWeek(w) {
  const s = ui.state();
  if (!weekData(w)) {
    const prev = Object.keys(s.weeks).map(Number).filter(x => x < +w).sort((a, b) => b - a)[0];
    let start = '';
    if (prev !== undefined && s.weeks[prev].start) { const d = new Date(s.weeks[prev].start + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 7 * (w - prev)); start = d.toISOString().slice(0, 10); }
    s.weeks[w] = { start, khung: JSON.parse(JSON.stringify(s.khung)), chaoCo: true, sh: true, chieu: true, seconds: 120 };
  }
  for (const l of s.lop) if (!s.weeks[w].khung[l.lop] && s.khung[l.lop]) s.weeks[w].khung[l.lop] = s.khung[l.lop].slice();
  return s.weeks[w];
}
function input(wk) {
  const s = ui.state(), eff = C.effective(s, week);
  const rows = eff.rows.filter(r => wk.sh || r.mon !== 'SH');
  const u = C.solverUnit();
  return { week: +week, chaoCo: wk.chaoCo, sh: wk.sh, rows, rieng: s.rieng, chung: s.chung,
    classes: s.lop.map(l => ({ lop: l.lop, gvcn: l.gvcn, khung: C.DAYS.map((d, i) => +(wk.khung[l.lop] || [])[i] || 0) })), ...(u ? { u } : {}),
    /* buổi chiều thứ 5 là một phần của cùng bộ xếp (tiết 6–8) */
    chieu: wk.chieu ? { sessions: C.chiSessions(s).filter(x => Object.keys(x.fixed).length).map(x => ({ day: x.thu, periods: x.soTiet, fixed: x.fixed })), mon: C.CHIEU.mon } : null };
}
function problems(wk) {
  const s = ui.state(), eff = C.effective(s, week);
  const sub = { ...s, pccm: eff.rows.filter(r => wk.sh || r.mon !== 'SH'), changes: [], khung: wk.khung, chaoCo: wk.chaoCo, sh: wk.sh };
  const v = C.validate(sub, week);
  const errors = eff.errors.concat(v.errors);
  if (!s.chung.some(r => r.bat !== false)) errors.push('Không có quy tắc chung nào đang bật (tab Ràng buộc).');
  return { errors, warns: v.warns };
}

function start(wk) {
  if (!ui.state().rieng.some(r => r.bat !== false) && !confirm('CHƯA có ràng buộc riêng của giáo viên (lịch cố định, ngày nghỉ, tiết tránh). TKB xếp ra sẽ bỏ qua các yêu cầu này. Vẫn xếp?')) return;
  const cfg = input(wk), sig = JSON.stringify(cfg);
  const M = SolverLib().build(cfg);
  if (M.errors.length) { lastError = M.errors.join(' '); return ui.render(); }
  lastError = '';
  const code = `const Lib=(${SolverLib.toString()})();onmessage=e=>{const{cfg,seed,ms}=e.data;const r=Lib.Engine(Lib.build(cfg),seed).solve(ms,(f,c)=>postMessage({f,c}));postMessage({done:{grid:r.grid,report:r.report,cost:r.cost}})}`;
  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
  const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  const run = running = { workers: [], done: [], f: 0, best: null, week, failed: 0, n };
  const hardCount = r => r.report.filter(x => x.hard).length;
  const finish = () => {
    if (running !== run || run.done.length + run.failed < n) return;
    stop();
    if (!run.done.length) { lastError = 'Bộ xếp không chạy được trong trình duyệt này.'; return ui.render(); }
    const best = run.done.sort((a, b) => hardCount(a) - hardCount(b) || a.cost - b.cost)[0];
    const s = ui.state();
    s.weeks[run.week].result = { ...best, at: Date.now(), sig, unknown: M.unknown,
      lop: JSON.parse(JSON.stringify(s.lop)), gv: JSON.parse(JSON.stringify(s.gv)), chaoCo: wk.chaoCo, start: wk.start };
    ui.save(); ui.render();
  };
  try {
    for (let i = 0; i < n; i++) {
      const w = new Worker(url);
      w.onmessage = e => {
        if (running !== run) return;
        if (e.data.done) { run.done.push(e.data.done); finish(); }
        else { run.f = Math.max(run.f, e.data.f); const bar = document.getElementById('progress'); if (bar) bar.value = run.f; }
      };
      w.onerror = () => { run.failed++; finish(); };
      w.postMessage({ cfg, seed: (Date.now() + i * 7919) >>> 0, ms: wk.seconds * 1000 });
      run.workers.push(w);
    }
  } catch (e) { stop(); lastError = 'Không khởi động được bộ xếp: ' + e.message; }
  URL.revokeObjectURL(url);
  ui.render();
}
function stop() { if (running) running.workers.forEach(w => w.terminate()); running = null; }

/* ---------- Kết quả ---------- */
function gridTable(res, view) {
  const { h } = ui, lops = res.lop.map(l => l.lop), get = (l, d, p) => res.grid[`${l}|${d}|${p}`];
  const slots = [];
  C.allSlots().forEach(([d, p]) => { if (lops.some(l => get(l, d, p))) slots.push([d, p]); });
  /* hàng tiết: tiết 6–8 chỉ hiện khi có tiết chiều */
  const PER = C.PERIODS.concat(Object.keys(res.grid).some(k => +k.split('|')[2] > C.PERIODS.length) ? C.AFTER.periods : []);
  const td = v => h('td', { class: v ? (v[0] === 'SH' ? 'sh' : v[0] === 'CHÀO CỜ' ? 'cc' : '') : 'none' }, v ? [h('div', null, v[0]), h('div', { class: 'muted' }, v[1])] : '');
  if (view.by === 'all') return h('div', { class: 'scroll' }, h('table', { class: 'tkb' },
    h('thead', null, h('tr', null, h('th', null, 'Thứ'), h('th', null, 'Tiết'), lops.map(l => h('th', null, l)))),
    h('tbody', null, slots.map(([d, p], i) => h('tr', { class: !i || slots[i - 1][0] !== d ? 'day' : '' }, h('th', null, String(d)), h('th', null, String(p)), lops.map(l => td(get(l, d, p))))))));
  const find = (d, p) => {
    if (view.by === 'lop') return get(view.who, d, p);
    if (d === C.U().chaoCoThu && p === C.U().chaoCoTiet && res.chaoCo) { const l = res.lop.find(x => x.gvcn === view.who); if (l) return ['CHÀO CỜ', l.lop]; }
    const l = lops.find(x => { const v = get(x, d, p); return v && v[1] === view.who; });
    return l ? [get(l, d, p)[0], l] : null;
  };
  return h('div', { class: 'scroll' }, h('table', { class: 'tkb' },
    h('thead', null, h('tr', null, h('th', null, 'Tiết'), C.DAYS.map(d => h('th', null, 'Thứ ' + d)))),
    h('tbody', null, PER.map(p => h('tr', null, h('th', null, String(p)), C.DAYS.map(d => td(view.who ? find(d, p) : null)))))));
}
function exportData(res, wk) {
  const now = ui.state().gv.filter(g => g.ma), have = new Set(now.map(g => g.ma));
  const inGrid = new Set(Object.values(res.grid).map(v => v[1]));
  const gv = C.sortTeachers(now.concat(res.gv.filter(g => !have.has(g.ma) && inGrid.has(g.ma))).map(g => ({ ...g })));
  return { week: +week, start: wk.start, grid: res.grid, lop: res.lop, gv, chaoCo: res.chaoCo };
}
function okToExport(res, wk) {
  if (!wk.start) { alert('Nhập ngày Thứ 2 của tuần trước khi xuất.'); return false; }
  const hard = res.report.filter(r => r.hard).length;
  return !hard || confirm(`TKB còn ${hard} điểm chưa đạt quy tắc bắt buộc. Vẫn xuất?`);
}
const tag = wk => wk.start.slice(2).replace(/-/g, '');
async function excel(res, wk) {
  if (!okToExport(res, wk)) return;
  try {
    const out = window.Export.workbook(ExcelJS, exportData(res, wk));
    await out.protect();
    ui.download(`TKB_${C.fileTag()}_Tuan${week}_${tag(wk)}.xlsx`, new Blob([await out.wb.xlsx.writeBuffer()]));
  } catch (e) { alert('Không xuất được Excel: ' + e.message); }
}
function json(res, wk, old) {
  if (!okToExport(res, wk)) return;
  const entry = window.Export.viewerEntry(exportData(res, wk));
  const same = x => (x.TITLE || '').split(' (')[0] === entry.TITLE.split(' (')[0];
  const listed = old ? old.filter(x => !same(x)).concat(entry) : [entry];
  ui.download('tkb-data.json', new Blob([JSON.stringify({ list: listed })], { type: 'application/json' }));
}
/* Đẩy TKB tuần lên trang Xem TKB (máy chủ ghi tkb-data.json rồi tự triển khai lại) */
async function publish(res, wk) {
  if (!okToExport(res, wk)) return;
  const tok = window.adminToken ? window.adminToken() : '';
  if (!tok) { alert('Phiên đăng nhập đã hết. Tải lại trang và đăng nhập lại.'); return; }
  try {
    const entry = window.Export.viewerEntry(exportData(res, wk));
    const r = await fetch('/api/publish', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok }, body: JSON.stringify({ entry }) });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401) { alert('Phiên đăng nhập đã hết. Hãy đăng nhập lại.'); return window.adminLogout(); }
    if (!r.ok) throw new Error(j.error || ('mã lỗi ' + r.status));
    /* tuần đã công bố là số liệu chính thức: cập nhật thống kê ngay, không cần bấm Chốt tuần */
    const st = ui.state(); if (!st.kho) st.kho = {};
    st.kho[week] = window.Stats.snapshot(st, week, { ...res, start: wk.start || res.start }, Date.now());
    ui.save(); ui.render();
    alert(`Đã đẩy ${entry.TITLE} lên Xem TKB. Trang Xem TKB cập nhật sau khoảng 1 phút.`);
  } catch (e) { alert('Không đẩy được lên Xem TKB: ' + e.message); }
}
function mergeJson(res, wk) {
  const inp = ui.h('input', { type: 'file', accept: '.json' });
  inp.onchange = async () => {
    try {
      const j = JSON.parse(await inp.files[0].text()), list = Array.isArray(j.list) ? j.list : [j];
      if (!list.every(x => x && x.CLASSES && x.RAW)) throw new Error('không đúng định dạng tkb-data.json');
      json(res, wk, list);
    } catch (e) { alert('Không đọc được tệp: ' + e.message); }
  };
  inp.click();
}

function bySelect() {
  const { h } = ui;
  const el = h('select', { 'aria-label': 'Cách xem', onchange: e => { view = { by: e.target.value, who: '' }; ui.render(); } },
    [['all', 'Tất cả lớp'], ['lop', 'Theo lớp'], ['gv', 'Theo giáo viên']].map(([v, t]) => h('option', { value: v }, t)));
  el.value = view.by; return el;
}
function results(wk) {
  const { h, btn, select } = ui, res = wk.result;
  if (!res) return [];
  const hard = res.report.filter(r => r.hard), soft = res.report.filter(r => !r.hard);
  const gaps = hard.filter(r => r.text.includes('tiết trống trong tuần'));
  const stale = res.sig !== JSON.stringify(input(wk));
  const who = view.by === 'lop' ? res.lop.map(l => l.lop) : res.gv.map(g => g.ma);
  return [
    h('section', null, h('h2', null, `Kết quả tuần ${week}`),
      gaps.length ? h('div', { class: 'err' }, h('b', null, 'Không giữ được mức tiết trống tối đa cho: '), gaps.map(r => r.text).join('; '), '. Thầy thử xếp "Kỹ (5 phút)"; vẫn còn thì cần nới ràng buộc.') : null,
      stale ? h('div', { class: 'warn' }, 'Phân công, ràng buộc hoặc khung tiết đã đổi sau lần xếp này. Nên xếp lại.') : null,
      hard.length ? h('div', { class: 'err' }, h('b', null, 'Cần xem lại ràng buộc và điều chỉnh. '), `Chưa đạt ${hard.length} điểm BẮT BUỘC. App không tự nới: sửa phân công, khung tiết hoặc ràng buộc rồi xếp lại, hoặc chấp nhận và xuất.`, h('ul', null, hard.map(r => h('li', null, r.text))))
        : h('div', { class: 'ok' }, '✓ Đạt mọi quy tắc bắt buộc.'),
      soft.length ? h('details', { open: true }, h('summary', null, `${soft.length} điểm ưu tiên chưa đạt`), h('ul', null, soft.map(r => h('li', null, r.text)))) : h('div', { class: 'ok' }, '✓ Đạt mọi ưu tiên.'),
      res.unknown && res.unknown.length ? h('div', { class: 'warn' }, 'Quy tắc bộ xếp chưa hiểu (không áp dụng): ' + res.unknown.join('; ')) : null,
      h('div', { class: 'bar' }, hard.length ? btn('Sửa ràng buộc', () => ui.goto('rules')) : null,
        btn('Xem thử trên web', () => preview(res, wk)), btn('Đẩy lên Xem TKB', () => publish(res, wk), 'pri'), btn('Xuất Excel', () => excel(res, wk)), btn('Xuất tkb-data.json (chỉ tuần này)', () => json(res, wk)), btn('Gộp vào tkb-data.json đang có', () => mergeJson(res, wk)))),
    h('section', null,
      h('div', { class: 'bar' }, bySelect(),
        view.by !== 'all' ? select(view.who, who, view.by === 'lop' ? 'Chọn lớp' : 'Chọn giáo viên', v => { view.who = v; ui.render(); }) : null),
      gridTable(res, view)),
    chiSection(res)
  ];
}
/* Xem thử: đặt bản nháp vào sessionStorage rồi mở trang xem ở chế độ ?xemthu (không ghi lên hệ thống) */
function preview(res, wk) {
  if (!wk.start) { alert('Nhập ngày Thứ 2 của tuần trước khi xem thử.'); return; }
  const entry = window.Export.viewerEntry(exportData(res, wk));
  sessionStorage.setItem('tkb-xem-thu', JSON.stringify(entry));
  window.open('../index.html?xemthu=1', '_blank');
}
/* lệnh xếp tay: thêm một tiết chiều (lớp, thứ, tiết chiều, môn). Giáo viên theo môn; không trùng giáo viên cùng tiết */
function chiAdd(res, mons) {
  const { h } = ui, NM = C.PERIODS.length, lops = res.lop.map(l => l.lop);
  const selL = h('select', { 'aria-label': 'Lớp' }, lops.map(l => h('option', { value: l }, l)));
  const selD = h('select', { 'aria-label': 'Thứ' }, C.DAYS.map(d => h('option', { value: d }, 'Thứ ' + d)));
  const selT = h('select', { 'aria-label': 'Tiết chiều' }, [1, 2, 3, 4].map(k => h('option', { value: k }, 'Chiều ' + k)));
  const selM = h('select', { 'aria-label': 'Môn' }, mons.map(m => h('option', { value: m }, m)));
  const go = () => {
    const l = selL.value, d = +selD.value, t = NM + +selT.value, m = selM.value, gv = C.CHIEU.mon[m], key = `${l}|${d}|${t}`;
    if (res.grid[key]) return alert(`${l} đã có tiết thứ ${d} chiều ${t - NM}.`);
    const clash = lops.find(x => { const v = res.grid[`${x}|${d}|${t}`]; return v && v[1] === gv; });
    if (clash) return alert(`Giáo viên ${gv} đã dạy ${clash} thứ ${d} chiều ${t - NM}.`);
    res.grid[key] = [m, gv]; res.edited = true; ui.save(); ui.render();
  };
  return h('div', { class: 'bar' }, h('span', null, 'Thêm tiết chiều tay: '), selL, selD, selT, selM, h('button', { onclick: go }, 'Thêm tiết'));
}
/* sửa tay môn của các tiết chiều đã xếp; giáo viên theo môn (C.CHIEU.mon). Thêm hoặc xoá từng tiết. */
function chiSection(res) {
  const { h } = ui, keys = Object.keys(res.grid).filter(k => +k.split('|')[2] > C.PERIODS.length).sort();
  const mons = Object.keys(C.CHIEU.mon);
  return h('section', null, h('h2', null, 'Sửa tay buổi chiều'), chiAdd(res, mons),
    h('p', { class: 'muted' }, 'Đổi môn tiết chiều; giáo viên theo môn. Sau khi sửa, điểm kiểm tra có thể không còn đúng: nên xếp lại hoặc kiểm tra lại.'),
    h('div', { class: 'scroll' }, h('table', null, h('tbody', null, keys.map(k => {
      const [l, d, p] = k.split('|'), cur = res.grid[k];
      const sel = h('select', { 'aria-label': `Môn ${l} thứ ${d} tiết ${p}`, onchange: e => { const m = e.target.value; res.grid[k] = [m, C.CHIEU.mon[m]]; res.edited = true; ui.save(); ui.render(); } },
        (mons.includes(cur[0]) ? mons : [cur[0], ...mons]).map(m => h('option', { value: m }, m)));
      sel.value = cur[0];
      const del = h('button', { onclick: () => { delete res.grid[k]; res.edited = true; ui.save(); ui.render(); } }, 'Xoá');
      return h('tr', null, h('td', null, l), h('td', null, 'Thứ ' + d), h('td', null, 'Chiều ' + (+p - C.PERIODS.length)), h('td', null, sel), h('td', { class: 'muted' }, cur[1] || ''), h('td', null, del));
    })))));
}

function screen() {
  const { h, btn } = ui, s = ui.state();
  if (!s.pccm.length) return [h('section', null, 'Chưa có dữ liệu. Vào tab "Dữ liệu" để tải mẫu Excel trước.')];
  const head = h('section', null, h('h2', null, 'Cấu hình tuần'),
    h('div', { class: 'bar' },
      h('label', null, 'Tuần số ', h('input', { value: week ?? '', size: 4, inputmode: 'numeric', disabled: !!running, onchange: e => { const v = e.target.value.trim(); week = /^\d+$/.test(v) && +v > 0 ? +v : null; lastError = ''; ui.render(); } })),
      Object.keys(s.weeks || {}).length ? h('span', { class: 'muted' }, 'Đã mở: ', Object.keys(s.weeks).map(w => btn(w, () => { if (!running) { week = +w; lastError = ''; ui.render(); } }))) : null));
  if (week === null) return [head];
  const wk = ensureWeek(week), set = (k, v) => { wk[k] = v; ui.save(); ui.render(); };
  const check = (label, key) => h('label', null, h('input', { type: 'checkbox', checked: wk[key], onchange: e => set(key, e.target.checked) }), ' ' + label);
  const p = problems(wk);
  const time = h('select', { onchange: e => set('seconds', +e.target.value), 'aria-label': 'Thời gian xếp' }, [[30, 'Nhanh (30 giây)'], [120, 'Thường (2 phút)'], [300, 'Kỹ (5 phút)']].map(([v, t]) => h('option', { value: v }, t)));
  time.value = String(wk.seconds);
  head.append(...[
    h('div', { class: 'bar' }, h('label', null, 'Ngày Thứ 2 ', h('input', { type: 'date', value: wk.start, onchange: e => set('start', e.target.value) })), check('Có chào cờ', 'chaoCo'), check('Có sinh hoạt (SH)', 'sh'), check('Có buổi chiều (theo danh sách ở Đơn vị)', 'chieu')),
    h('details', null, h('summary', null, 'Số tiết từng buổi của tuần này (0 là nghỉ)'),
      h('div', { class: 'bar' }, btn('Lấy lại khung mặc định', () => set('khung', JSON.parse(JSON.stringify(s.khung))))),
      h('div', { class: 'scroll' }, h('table', null, h('thead', null, h('tr', null, h('th', null, 'Lớp'), C.DAYS.map(d => h('th', null, 'Thứ ' + d)))),
        h('tbody', null, s.lop.map(l => { const k = wk.khung[l.lop] || (wk.khung[l.lop] = C.DAYS.map(() => 0)); return h('tr', null, h('td', null, l.lop), C.DAYS.map((d, i) => h('td', null, h('input', { value: k[i] || 0, inputmode: 'numeric', 'aria-label': `${l.lop} thứ ${d} tuần ${week}`, onchange: e => { const v = +e.target.value; if (Number.isInteger(v) && v >= 0 && v <= C.PERIODS.length) { k[i] = v; ui.save(); } ui.render(); } })))); }))))),
    h('div', { class: 'muted' }, `Đang áp dụng ${s.chung.filter(r => r.bat !== false).length} quy tắc chung, ${s.rieng.filter(r => r.bat !== false).length} ràng buộc riêng.`),
    s.rieng.length ? null : h('div', { class: 'warn' }, 'Chưa có ràng buộc riêng. Vào tab Ràng buộc, bấm "Nạp ràng buộc từ Excel".'),
    p.errors.length ? h('div', { class: 'err' }, h('b', null, 'Chưa xếp được tuần này. Cần xem lại ràng buộc và điều chỉnh (phân công, khung tiết, ràng buộc).'), h('ul', null, p.errors.map(e => h('li', null, e)))) : h('div', { class: 'ok' }, '✓ Dữ liệu tuần này khớp khung tiết.'),
    p.warns.length ? h('div', { class: 'warn' }, h('ul', null, p.warns.map(e => h('li', null, e)))) : null,
    lastError ? h('div', { class: 'err' }, lastError) : null,
    running ? h('div', { class: 'bar' }, h('progress', { id: 'progress', max: 1, value: running.f }), h('span', null, `Đang xếp tuần ${running.week}…`), btn('Dừng', () => { stop(); ui.render(); }))
      : h('div', { class: 'bar' }, time, p.errors.length ? h('span', { class: 'muted' }, 'Chưa xếp được.') : btn(wk.result ? 'Xếp lại' : 'Xếp TKB', () => start(wk), 'pri'))].filter(Boolean));
  return [head, ...results(wk)];
}

window.SolveGrid = gridTable;
window.SolveViews = helpers => { ui = helpers; return { solve: screen }; };
})();
