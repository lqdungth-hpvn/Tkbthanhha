/* Bộ xếp một tuần: mô phỏng luyện kim (tìm kiếm cục bộ). Chạy được trong Web Worker và Node. */
function SolverLib() {
'use strict';
const HARD = 1000, SOFT = { 1: 100, 2: 40, 3: 20, 4: 6, 5: 3 };
const RULES = [['sh', /^SH ở/], ['cd', /^Tiết CĐ/], ['gvcnMax', /^GVCN dạy Thứ \d/], ['single', /^Giáo viên không chỉ/], ['gap', /^Tiết trống tối đa/],
  ['perDay', /^Số tiết tối đa một môn/], ['van', /có 2 tiết liền/], ['allT5', /^Không để mọi tiết/], ['mathT5', /^Mỗi lớp tối đa số tiết/],
  ['five', /^Không giáo viên nào có \d/], ['spread', /^Môn từ 3 tiết/], ['adj', /^Hai tiết cùng môn/], ['t5', /^Mỗi giáo viên tối đa số tiết \d/],
  ['balance', /^Giảm tiết trống/], ['gvcnMon', /^GVCN có tiết dạy/], ['builtin', /^Không trùng giáo viên/], ['builtin', /^Đủ số tiết/], ['builtin', /^GVCN dự/]];
const BASE_UNIT = { thu7: false, soTiet: 5, chaoCoThu: 2, chaoCoTiet: 1, shThu: 0, shTiet: 0, lienTiet: ['Văn'], hanChe: ['Toán', 'Văn'], gop: ['CNCN', 'CNNN', 'CNCĐ'] };
const DN = d => 'Thứ ' + (d + 2);
const fam = (m, gop) => { if (gop.includes(m)) return gop[0]; const x = m.replace(/CĐ$/, '').replace(/^Lí$/, 'Lý').replace(/^Hoá$/, 'Hóa'); return gop.includes(x) ? gop[0] : x; };
const list = (s, max) => {
  s = String(s ?? '').trim();
  if (!s || s.toLowerCase() === 'tất cả') return Array.from({ length: max }, (_, i) => i + 1);
  const out = [];
  for (const p of s.split(/[,;]/)) { const m = p.trim().match(/^(\d+)(?:\s*[-–]\s*(\d+))?$/); if (m) for (let i = +m[1]; i <= +(m[2] || m[1]); i++) out.push(i); }
  return out;
};
const weekOk = (spec, w) => { const s = String(spec ?? '').trim().toLowerCase(); return !s || s === 'tất cả' || list(s, 0).includes(+w); };

/* cfg: {week, classes:[{lop,gvcn,khung:[số ngày]}], rows:PCCM của tuần, rieng, chung, chaoCo, sh, u: cấu hình đơn vị nếu khác mặc định} */
function build(cfg) {
  const u = { ...BASE_UNIT, ...(cfg.u || {}) };
  const D = u.thu7 ? 6 : 5, N = u.soTiet, ccD = u.chaoCoThu - 2, ccP = u.chaoCoTiet - 1;
  const famOf = m => fam(m, u.gop);
  const lien = u.lienTiet.map(famOf), hanChe = u.hanChe.map(famOf);
  const gvs = [], gi = new Map();
  const tid = n => { if (!gi.has(n)) { gi.set(n, gvs.length); gvs.push(n); } return gi.get(n); };
  const R = {}, unknown = [];
  for (const r of cfg.chung) {
    const k = (RULES.find(x => x[1].test(r.ten)) || [])[0];
    if (!k) { if (r.bat !== false) unknown.push(r.ten); continue; }
    if (r.bat === false) continue;
    R[k] = { w: r.muc === 'Bắt buộc' ? HARD : SOFT[r.tt] || 6, hard: r.muc === 'Bắt buộc', val: r.val === '' || r.val === undefined ? null : +r.val,
      mien: new Set(String(r.mien || '').split(/[,;]/).map(x => x.trim()).filter(Boolean)), ten: r.ten };
  }
  const errors = [];
  const classes = cfg.classes.map(c => {
    const slots = [];
    c.khung.slice(0, D).forEach((n, d) => { for (let t = 1; t <= Math.min(n, N); t++) if (!(cfg.chaoCo && d === ccD && t - 1 === ccP)) slots.push([d, t - 1]); });
    const lessons = [];
    for (const r of cfg.rows) if (r.lop === c.lop && (cfg.sh || r.mon !== 'SH')) for (let i = 0; i < r.tiet; i++) lessons.push({ mon: r.mon, g: tid(r.gv), fam: famOf(r.mon), cd: /CĐ$/.test(r.mon), sh: r.mon === 'SH' });
    if (lessons.length !== slots.length) errors.push(`Lớp ${c.lop}: ${lessons.length} tiết phân công, ${slots.length} ô trong khung.`);
    const fams = [...new Set(lessons.filter(l => !l.sh).map(l => l.fam))];
    lessons.forEach(l => l.f = l.sh ? -1 : fams.indexOf(l.fam));
    const lastD = Math.max(...slots.map(s => s[0])), lastT = Math.max(...slots.filter(s => s[0] === lastD).map(s => s[1]));
    /* buổi và tiết sinh hoạt: theo cấu hình, không có thì là tiết cuối tuần của lớp */
    const on = d => slots.filter(s => s[0] === d).map(s => s[1]);
    const shD = u.shThu && on(u.shThu - 2).length ? u.shThu - 2 : lastD;
    const shT = u.shTiet && on(shD).includes(u.shTiet - 1) ? u.shTiet - 1 : Math.max(...on(shD));
    return { lop: c.lop, gvcn: c.gvcn ? tid(c.gvcn) : -1, slots, lessons, fams, lastD, lastT, shD, shT, cc: (c.khung[ccD] || 0) > ccP };
  });
  const rieng = cfg.rieng.filter(r => r.bat !== false && weekOk(r.tuan, cfg.week));
  for (const r of rieng) { tid(r.gv); if (r.loai === 'Không trùng giờ') tid(r.val); }
  const T = gvs.map(() => ({ ban: [], max5: [], maxS: [], free: [], isGvcn: false }));
  for (const c of classes) if (c.gvcn >= 0) T[c.gvcn].isGvcn = true;
  const pairs = [];
  const W = r => r.muc === 'Bắt buộc' ? HARD : SOFT[r.tt] || 6;
  for (const r of rieng) {
    const t = T[gi.get(r.gv)], w = W(r), hard = r.muc === 'Bắt buộc';
    const days = list(r.thu, D + 1).filter(d => d >= 2).map(d => d - 2), ps = list(r.tiet, N).map(p => p - 1);
    if (r.loai === 'Nghỉ ngày') t.ban.push({ w, hard, sh: true, hit: (d) => days.includes(d), text: 'nghỉ ngày' });
    if (r.loai === 'Tránh tiết') t.ban.push({ w, hard, sh: false, hit: (d, p) => days.includes(d) && ps.includes(p), text: 'tránh tiết' });
    if (r.loai === 'Tối đa tiết 5/tuần') t.max5.push({ w, hard, val: +r.val });
    if (r.loai === 'Tối đa tiết/buổi') t.maxS.push({ w, hard, val: +r.val });
    if (r.loai === 'Nghỉ tự chọn') t.free.push({ w, hard, days, k: r.val === '' ? 1 : +r.val });
    if (r.loai === 'Không trùng giờ') pairs.push({ a: gi.get(r.gv), b: gi.get(r.val), w, hard });
  }
  // "Chỉ dạy trong": các dòng cùng giáo viên, cùng mức được cộng lại
  for (const g of gvs) for (const muc of ['Bắt buộc', 'Ưu tiên']) {
    const only = rieng.filter(r => r.gv === g && r.loai === 'Chỉ dạy trong' && r.muc === muc);
    if (!only.length) continue;
    const spec = only.map(r => [list(r.thu, D + 1).map(d => d - 2), list(r.tiet, N).map(p => p - 1)]);
    T[gi.get(g)].ban.push({ w: W(only[0]), hard: muc === 'Bắt buộc', sh: true, hit: (d, p) => !spec.some(([a, b]) => a.includes(d) && b.includes(p)), text: 'chỉ dạy trong lịch đăng ký' });
  }
  for (const c of classes) c.pen = c.lessons.map(l => c.slots.map(([d, p]) => T[l.g].ban.reduce((a, b) => a + ((b.sh || !l.sh) && b.hit(d, p) ? b.w : 0), 0)));
  const load = gvs.map(() => 0);
  classes.forEach(c => c.lessons.forEach(l => load[l.g]++));
  return { cfg, gvs, classes, T, pairs, R, load, errors, unknown, D, N, ccD, ccP, lien, hanChe };
}

function Engine(M, seed) {
  const { classes, gvs, T, R, pairs, load, D, N, ccD, ccP, lien, hanChe } = M;
  const S = D * N;
  let s = seed >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const ri = n => (rnd() * n) | 0;
  const G = gvs.length;
  const occ = gvs.map(() => new Int8Array(S));
  const at = classes.map(c => c.lessons.map((_, i) => i));   // at[c][ô] = chỉ số tiết
  const CH = gvs.map((_, g) => M.cfg.chaoCo && classes.some(c => c.gvcn === g && c.cc) ? 1 : 0);

  function init() {
    occ.forEach(o => o.fill(0));
    classes.forEach((c, i) => {
      const a = at[i];
      for (let k = a.length - 1; k > 0; k--) { const j = ri(k + 1);[a[k], a[j]] = [a[j], a[k]]; }
      a.forEach((l, k) => { const [d, p] = c.slots[k]; occ[c.lessons[l].g][d * N + p]++; });
    });
  }

  const famBuf = Array.from({ length: Math.max(1, ...classes.map(c => c.fams.length)) }, () => []);
  function classCost(ci, rep) {
    const c = classes[ci], a = at[ci];
    let cost = 0;
    const add = (rule, n, text) => { if (n > 0) { cost += rule.w * n; if (rep) rep.push({ hard: rule.hard, w: rule.w * n, text: `${c.lop}: ${text}` }); } };
    for (let i = 0; i < c.fams.length; i++) famBuf[i].length = 0;
    for (let k = 0; k < a.length; k++) {
      const l = c.lessons[a[k]], [d, p] = c.slots[k], pen = c.pen[a[k]][k];
      if (pen) { cost += pen; if (rep) for (const b of T[l.g].ban) if ((b.sh || !l.sh) && b.hit(d, p)) rep.push({ hard: b.hard, w: b.w, text: `${gvs[l.g]}: ${b.text}, đang xếp ${DN(d)} tiết ${p + 1} lớp ${c.lop}` }); }
      if (l.sh) {
        if (R.sh) { /* sai ngày: lỗi; đúng ngày nhưng không phải tiết cuối: ngoại lệ, chỉ nhường lịch cố định */
          if (d !== c.shD) add(R.sh, 2, `SH xếp ${DN(d)}, không phải ${c.shD === c.lastD ? 'ngày cuối tuần' : DN(c.shD)}`);
          else if (p !== c.shT) add({ w: R.sh.w * .5 + 30 * Math.max(0, Math.abs(c.shT - p) - 1), hard: false }, 1, `SH ở ${DN(d)} tiết ${p + 1} (ngoại lệ, không phải ${c.shT === c.lastT ? 'tiết cuối' : 'tiết ' + (c.shT + 1)})`); }
      } else famBuf[l.f].push(k);   // k tăng dần theo thời gian
    }
    for (let f = 0; f < c.fams.length; f++) {
      const ks = famBuf[f], name = c.fams[f], n = ks.length;
      let days = 0, t5 = 0, pairAdj = false, base = 0, cdBad = 0, same = 0, cdSeen = 0;
      for (let i = 0; i < n;) {
        const d = c.slots[ks[i]][0];
        let j = i; while (j < n && c.slots[ks[j]][0] === d) j++;
        const m = j - i; days++; same += m - 1;
        if (R.perDay && m > R.perDay.val) add(R.perDay, m - R.perDay.val, `${name} ${m} tiết trong ${DN(d)}`);
        for (let x = i; x < j - 1; x++) {
          if (c.slots[ks[x + 1]][1] === c.slots[ks[x]][1] + 1) pairAdj = true;
          else if (R.adj) add(R.adj, 1, `${name} hai tiết không liền nhau ${DN(d)}`);
        }
        i = j;
      }
      for (let i = 0; i < n; i++) {
        if (c.slots[ks[i]][1] === N - 1) t5++;
        if (c.lessons[a[ks[i]]].cd) cdSeen++; else { base++; cdBad += cdSeen; }
      }
      if (R.cd && cdBad) add(R.cd, cdBad, `${name}: tiết CĐ đứng trước tiết môn gốc`);
      if (R.van && lien.includes(name) && n >= 2 && !pairAdj) add(R.van, 1, `${name} không có 2 tiết liền nhau`);
      if (R.allT5 && t5 === n) add(R.allT5, 1, `mọi tiết ${name} đều ở tiết ${N}`);
      if (R.mathT5 && hanChe.includes(name) && t5 > R.mathT5.val) add(R.mathT5, t5 - R.mathT5.val, `${name} có ${t5} tiết ở tiết ${N}`);
      if (R.spread && n >= R.spread.val) { const need = lien.includes(name) ? 2 : R.spread.val; if (days < need) add(R.spread, need - days, `${name} ${n} tiết chỉ rải ${days} ngày`); }
      if (R.balance && !lien.includes(name) && !hanChe.includes(name) && same > 0) { cost += R.balance.w * same * .7; }
    }
    return cost;
  }

  function teacherCost(g, rep) {
    const o = occ[g], t = T[g], name = gvs[g];
    let cost = 0, gaps = 0, n5 = 0;
    const add = (rule, n, text) => { if (n > 0 && !(rule.mien && rule.mien.has(name))) { cost += rule.w * n; if (rep) rep.push({ hard: rule.hard, w: rule.w * n, text: `${name}: ${text}` }); } };
    const cnt = new Array(D).fill(0);
    for (let d = 0; d < D; d++) {
      let n = 0, first = -1, last = -1, teach = 0;
      for (let p = 0; p < N; p++) {
        let v = o[d * N + p];
        if (v > 1) { cost += HARD * (v - 1); if (rep) rep.push({ hard: true, w: HARD, text: `${name}: trùng giờ ${DN(d)} tiết ${p + 1}` }); }
        teach += v;
        if (p === ccP && d === ccD && CH[g]) v++;
        if (v) { n++; if (first < 0) first = p; last = p; }
      }
      cnt[d] = teach;
      if (o[d * N + N - 1]) n5++;
      if (d === ccD && t.isGvcn) {
        if (R.gvcnMax && teach > R.gvcnMax.val) add(R.gvcnMax, teach - R.gvcnMax.val, `chủ nhiệm dạy ${teach} tiết ${DN(d)}`);
        if (R.gvcnMon && !teach) add(R.gvcnMon, 1, `chủ nhiệm không có tiết dạy ${DN(d)}`);
      }
      if (!n) continue;
      gaps += last - first + 1 - n;
      if (R.single && n === 1) {
        if (R.single.mien.has(name)) { // được miễn: vẫn tránh rải lẻ, trừ buổi chỉ dự chào cờ
          if (!(d === ccD && CH[g] && !teach)) { cost += 60; if (rep) rep.push({ hard: false, w: 60, text: `${name}: ${DN(d)} chỉ có 1 tiết (được miễn)` }); }
        } else add(R.single, 1, `${DN(d)} chỉ có 1 tiết`);
      }
      if (R.five && n > (R.five.val || N - 1)) add(R.five, 1, `${DN(d)} ${n} tiết một buổi`);
      for (const m of t.maxS) if (teach > m.val) add(m, teach - m.val, `${DN(d)} dạy ${teach} tiết, giới hạn ${m.val}`);
      if (R.balance && n === 2) cost += R.balance.w * .3;
    }
    for (const m of t.max5) if (n5 > m.val) add(m, n5 - m.val, `${n5} tiết ${N}, giới hạn ${m.val}`);
    if (R.t5 && n5 > R.t5.val) add(R.t5, n5 - R.t5.val, `${n5} tiết ${N} trong tuần`);
    for (const f of t.free) {
      const sorted = f.days.map(d => cnt[d]).sort((x, y) => x - y).slice(0, f.k);
      const bad = sorted.filter(x => x > 0).length;
      if (bad) { cost += f.w * sorted.reduce((x, y) => x + y, 0); if (rep) rep.push({ hard: f.hard, w: f.w, text: `${name}: chưa có ${f.k} ngày nghỉ tự chọn` }); }
    }
    if (R.gap && gaps > R.gap.val) add(R.gap, gaps - R.gap.val, `${gaps} tiết trống trong tuần`);
    if (R.balance && gaps) cost += R.balance.w * gaps * gaps * Math.min(3, Math.max(.4, (load[g] / 10) ** 2));
    return cost;
  }

  function pairCost(pr, rep) {
    let n = 0;
    for (let k = 0; k < S; k++) if (occ[pr.a][k] && occ[pr.b][k]) n++;
    if (rep && n) rep.push({ hard: pr.hard, w: pr.w * n, text: `${gvs[pr.a]} trùng giờ ${gvs[pr.b]}: ${n} tiết` });
    return n * pr.w;
  }

  const cc = classes.map(() => 0), tc = gvs.map(() => 0), pc = pairs.map(() => 0);
  let total = 0;
  function full() {
    total = 0;
    classes.forEach((_, i) => total += cc[i] = classCost(i));
    for (let g = 0; g < G; g++) total += tc[g] = teacherCost(g);
    pairs.forEach((p, i) => total += pc[i] = pairCost(p));
    return total;
  }

  const slotIndex = classes.map(c => { const m = new Int16Array(S).fill(-1); c.slots.forEach(([d, p], k) => m[d * N + p] = k); return m; });
  function doSwap(ci, i, j) {
    const c = classes[ci], a = at[ci];
    const gx = c.lessons[a[i]].g, gy = c.lessons[a[j]].g, u = c.slots[i][0] * N + c.slots[i][1], v = c.slots[j][0] * N + c.slots[j][1];
    occ[gx][u]--; occ[gx][v]++; occ[gy][v]--; occ[gy][u]++;
    const x = a[i]; a[i] = a[j]; a[j] = x;
  }
  const same = (c, x, y) => c.lessons[x].g === c.lessons[y].g && c.lessons[x].mon === c.lessons[y].mon;

  /* đổi hai ô; kiểu chuỗi: kéo theo các lớp khác để giáo viên không bị trùng */
  function move(chain) {
    const ci = ri(classes.length), c = classes[ci], n = c.slots.length;
    let i = ri(n), j = ri(n);
    if (i === j || same(c, at[ci][i], at[ci][j])) return null;
    const moves = [[ci, i, j]];
    if (chain) {
      const u = c.slots[i][0] * N + c.slots[i][1], v = c.slots[j][0] * N + c.slots[j][1];
      const done = new Set([ci]), queue = [c.lessons[at[ci][i]].g, c.lessons[at[ci][j]].g];
      const seen = new Set(queue);
      while (queue.length) {
        const g = queue.pop();
        for (let k = 0; k < classes.length; k++) {
          if (done.has(k)) continue;
          const x = slotIndex[k][u], y = slotIndex[k][v];
          const lx = x >= 0 ? classes[k].lessons[at[k][x]] : null, ly = y >= 0 ? classes[k].lessons[at[k][y]] : null;
          if ((lx && lx.g === g) || (ly && ly.g === g)) {
            if (x < 0 || y < 0) return null;
            done.add(k); moves.push([k, x, y]);
            for (const l of [lx, ly]) if (!seen.has(l.g)) { seen.add(l.g); queue.push(l.g); }
          }
        }
        if (moves.length > 10) return null;
      }
    }
    return moves;
  }

  function step(temp) {
    const moves = move(rnd() < .25);
    if (!moves) return;
    const gs = [];
    for (const [ci, i, j] of moves) for (const k of [i, j]) { const g = classes[ci].lessons[at[ci][k]].g; if (!gs.includes(g)) gs.push(g); }
    for (const m of moves) doSwap(...m);
    let delta = 0;
    const nc = moves.map(([ci]) => { const v = classCost(ci); delta += v - cc[ci]; return v; });
    const nt = gs.map(g => { const v = teacherCost(g); delta += v - tc[g]; return v; });
    const np = [];
    pairs.forEach((p, k) => { if (gs.includes(p.a) || gs.includes(p.b)) { const v = pairCost(p); delta += v - pc[k]; np.push([k, v]); } });
    if (delta <= 0 || rnd() < Math.exp(-delta / temp)) {
      moves.forEach(([ci], k) => cc[ci] = nc[k]); gs.forEach((g, k) => tc[g] = nt[k]); np.forEach(([k, v]) => pc[k] = v);
      total += delta;
    } else for (let k = moves.length - 1; k >= 0; k--) doSwap(...moves[k]);
  }

  const snapshot = () => at.map(a => a.slice());
  function load_(sol) {
    occ.forEach(o => o.fill(0));
    sol.forEach((a, i) => a.forEach((l, k) => { at[i][k] = l; const [d, p] = classes[i].slots[k]; occ[classes[i].lessons[l].g][d * N + p]++; }));
    return full();
  }
  function report() {
    const rep = [];
    classes.forEach((_, i) => classCost(i, rep));
    for (let g = 0; g < G; g++) teacherCost(g, rep);
    pairs.forEach(p => pairCost(p, rep));
    return rep.sort((a, b) => (b.hard - a.hard) || (b.w - a.w));
  }
  function grid() {
    const out = {};
    classes.forEach((c, i) => at[i].forEach((l, k) => { const [d, p] = c.slots[k], x = c.lessons[l]; out[`${c.lop}|${d + 2}|${p + 1}`] = [x.mon, gvs[x.g]]; }));
    if (M.cfg.chaoCo) for (const c of classes) if (c.cc) out[`${c.lop}|${ccD + 2}|${ccP + 1}`] = ['CHÀO CỜ', ''];
    return out;
  }

  function solve(ms, progress) {
    init(); full();
    const t0 = Date.now(), T0 = 300, T1 = 1;
    let best = snapshot(), bestCost = total, frac = 0, temp = T0, it = 0, lastMsg = 0;
    while (frac < 1) {
      for (let k = 0; k < 2000; k++) { step(temp); if (total < bestCost - 1e-9 && frac > .5) { bestCost = total; best = snapshot(); } }
      it += 2000;
      const el = Date.now() - t0;
      frac = el / ms; temp = T0 * Math.pow(T1 / T0, Math.min(1, frac));
      if (total < bestCost) { bestCost = total; best = snapshot(); }
      if (progress && el - lastMsg > 500) { lastMsg = el; progress(Math.min(1, frac), bestCost); }
    }
    load_(best);
    return { sol: best, cost: total, grid: grid(), report: report(), iterations: it };
  }
  /* chấm một TKB có sẵn (cùng thước đo) */
  function score(g) {
    const sol = classes.map(c => {
      const used = new Set();
      return c.slots.map(([d, p]) => {
        const v = g[`${c.lop}|${d + 2}|${p + 1}`];
        const k = c.lessons.findIndex((l, i) => !used.has(i) && v && l.mon === v[0] && gvs[l.g] === v[1]);
        if (k < 0) throw new Error(`Không khớp PCCM: ${c.lop} Thứ ${d + 2} tiết ${p + 1}`);
        used.add(k); return k;
      });
    });
    const cost = load_(sol);
    return { cost, report: report(), grid: grid() };
  }
  return { solve, score };
}
return { build, Engine, HARD };
}
if (typeof module !== 'undefined') module.exports = SolverLib();
