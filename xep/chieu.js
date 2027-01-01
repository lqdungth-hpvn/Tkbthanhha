/* Xếp buổi chiều thứ 5 (C): Anh, Sử, SửCĐ. Mỗi lớp 3 tiết (tiết 1–3 buổi chiều), ít nhất 1 tiết Anh.
   Giáo viên chỉ dạy một lớp tại một thời điểm. Ràng buộc riêng của giáo viên KHÔNG áp dụng buổi chiều.
   Bài toán nhỏ nên duyệt toàn bộ tổ hợp (vét cạn), không dùng bộ xếp buổi sáng. */
(function () {
'use strict';

const CONFIG = {
  lops: ['10A10', '10A11'],
  periods: 3,          // số tiết chiều mỗi lớp
  minAnh: 1,           // ít nhất số tiết Anh
  teacher: { 'Anh': 'C.Nguyên', 'Sử': 'C.Thu', 'SửCĐ': 'C.Thu' },
  subjects: ['Anh', 'Sử', 'SửCĐ'],
};

/* mọi dãy môn độ dài `periods` (có thứ tự) thoả minAnh */
function options(cfg) {
  const out = [];
  const rec = cur => {
    if (cur.length === cfg.periods) { if (cur.filter(m => m === 'Anh').length >= cfg.minAnh) out.push(cur.slice()); return; }
    for (const m of cfg.subjects) { cur.push(m); rec(cur); cur.pop(); }
  };
  rec([]);
  return out;
}

/* Xếp toàn bộ lớp. Trả về {ok, grid, note} với grid[lop][tiet] = {mon, gv}. */
function solve(cfg = CONFIG) {
  const opts = options(cfg);
  const busy = new Map();                  // "gv|tiet" -> true
  const grid = {};
  const score = seq => new Set(seq).size;  // ưu tiên dãy có nhiều môn khác nhau
  const ordered = opts.slice().sort((a, b) => score(b) - score(a));

  const place = (i) => {
    if (i === cfg.lops.length) return true;
    const lop = cfg.lops[i];
    for (const seq of ordered) {
      const keys = seq.map((m, p) => `${cfg.teacher[m]}|${p + 1}`);
      if (keys.some(k => busy.has(k))) continue;
      keys.forEach(k => busy.set(k, true));
      grid[lop] = seq.map((m, p) => ({ mon: m, gv: cfg.teacher[m], tiet: p + 1 }));
      if (place(i + 1)) return true;
      keys.forEach(k => busy.delete(k));
      delete grid[lop];
    }
    return false;
  };

  const ok = place(0);
  return ok
    ? { ok: true, grid, note: 'Xếp được buổi chiều thứ 5 (C).' }
    : { ok: false, grid: {}, note: 'Không xếp được buổi chiều thứ 5 (C): cần xem lại môn hoặc giáo viên chiều thứ 5.' };
}

window.Chieu = { CONFIG, options, solve };
})();
