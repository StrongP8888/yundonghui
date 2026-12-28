// 放煙火：日本夏天的壓軸「花火大会」。夜空裡用星星排出一幅圖，全隊各守一支竹筒，手指往下拉、放開，煙火就往上飛，炸在星星上就點亮它。
// 街機邏輯：只有「拉」一個動作，看著大螢幕上的圈去對星星；兩隊搶同一批星星，先炸到的先贏；想瞄準一點就會瞄太久，
// 拉著不放超過 3 秒，煙火在筒子裡炸開，本人變成爆炸頭（會騙人的是自己的貪心）；最後一幅每顆 2 分，落後的隊還追得回來。
// 座標：發射筒、煙火、星星全部在同一個直立的平面（z = Z0），鏡頭正對著它，所以「手指往哪拉」和「畫面上往哪飛」完全一致，不用換算。
const SECS = 60, Z0 = -6, D0 = 5, D1 = 17, PMIN = 0.15, TILT = (70 * Math.PI) / 180;       /* 總秒數；平面的 z；炸開距離 = D0 + D1 × 力道；力道太小不算；最多歪幾度 */
const RELOAD = 0.9, HOLD = 3, WARN = 2, DUD = 1.8, AFRO = 4.6;                              /* 出手間隔；拉多久會在筒子裡炸開；第幾秒手機先震一下；炸了幾秒不能射；爆炸頭總共留幾秒 */
const BR = 1.5, BRF = 1.9, STEAL = 0.6;                                                     /* 爆炸半徑（平常、壓軸）；星星被別隊點亮幾秒內炸到算「慢一步」 */
const SCH = [0, 11.5, 23, 34.5, 46], REST = 1.2, Y0 = 7.1, Y1 = 19.1;                           /* 每一幅最晚的出場時間；一幅結束後亮多久才換下一幅；圖案的高度範圍 */
const TWIN = 2.3, RAY = Math.PI / 180;                                                      /* 雙子星的間距：每幅圖都有一兩對靠得很近的星星，對準中間可以一發兩顆 */

// 圖案：座標 0～1（v 往上）。pair 是左右對稱的一對（只寫左邊那顆），前面的先用，所以 6 顆星也看得出輪廓；art 是連線用的線稿（畫面先淡淡畫出來，完成時整幅亮）
const PIC = {
  fish: { name: '金魚', w: 17, h: 10.5, pts: [[0, 0.5], [0.145, 0.53], [0.3, 0.92], [0.3, 0.08], [1, 0.97], [1, 0.03], [0.62, 0.5], [0.5, 0.78], [0.5, 0.22], [0.11, 0.78], [0.11, 0.22], [0.86, 0.5], [0.8, 0.8]] },
  neko: { name: '招財貓', w: 14, h: 12, pair: [[0.14, 1], [0, 0.42], [0.42, 0], [0.3, 0.48], [0.28, 0.86], [0.14, 0.14]], one: S => [S < 8 ? [0.5, 0.8] : [0.5, 0.3]] },
  fuji: { name: '富士山', w: 19, h: 10.5, pair: [[0, 0], [0.44, 1], [0.24, 0.44], [0.385, 0.6], [0.12, 0.16], [0.3, 0]], one: () => [[0.5, 0.74]] },
  kiku: { name: '菊花', w: 12, h: 12, ring: S => [[S - 1, 1], [1, 0]] },
  heart: { name: '愛心', w: 14, h: 12, pair: [[0.27, 1], [0, 0.7], [0.41, 0.92], [0.22, 0.33], [0.36, 0.16], [0.09, 0.52]], one: S => (S % 2 ? [[0.5, 0]] : [[0.5, 0], [0.5, 0.76]]) },
  taikiku: { name: '大菊', w: 12, h: 12, ring: S => { const k = Math.round(S * 0.32); return [[S - k, 1], [k, 0.42]]; } },
};
const ORDER = ['fish', 'neko', 'fuji', 'kiku'];
function layout(id, S, W, rng) { // 一幅圖的星星位置（公尺）。隨機左右翻面、圓形的隨機轉一個角度，兩隊才公平
  const d = PIC[id], wide = d.ring ? 1 : 1 + 0.25 * Math.max(0, Math.min(1, (W - 19) / 21)), w = Math.min(d.w * wide, W - 1), h = d.h, mir = rng() < 0.5 ? -1 : 1, rot = rng() * 6.283, cy = (Y0 + Y1) / 2, out = []; let uv = [];
  if (d.ring) for (const [n, r] of d.ring(S)) for (let i = 0; i < n; i++) { const g = r === 1 ? TWIN / (h / 2) : 0, a = rot + (g ? (i ? g + ((i - 1) / (n - 1)) * (6.283 - g) : 0) : (i / n) * 6.283 + 0.35); uv.push([0.5 + 0.5 * r * Math.sin(a), 0.5 + 0.5 * r * Math.cos(a)]); }
  else if (d.pts) uv = d.pts.slice(0, S);
  else { const one = d.one(S).slice(0, S); uv.push(...one); for (const [u, v] of d.pair.slice(0, (S - one.length) >> 1)) uv.push([u, v], [1 - u, v]); }
  for (const [u, v] of uv) out.push({ x: (u - 0.5) * w * mir, y: cy + (v - 0.5) * h, o: -1, lt: 0, at: 0 });
  return { s: out, w, h, cy, mir, rot };
}
export default {
  id: 'hanabi', name: '放煙火', tag: '瞄準星星發射', mode: 'pull', even: true, late: true, secs: SECS, time: 'dusk', at: '20:00', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false, lift: 0, liftIn: 0.32,
  how: '手指往下拉再放開。煙火炸在星星上就點亮它',
  awards: [['煙火師', 'hnStar', 8, n => `點亮 ${n} 顆星`], ['一石二鳥獎', 'hnMulti', 2, n => `一發點亮兩顆 ${n} 次`], ['爆炸頭獎', 'hnDud', 2, n => `在筒子裡炸開 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v);
    const W = K.clamp(16 + 1.5 * N, 18, 40), S0 = Math.round(5 + N / 2.6), CS = N <= 2 ? 2.4 : N <= 4 ? 2.2 : N <= 8 ? 2 : N <= 12 ? 1.75 : 1.55, MY = 0.92 * CS; // W 發射筒整排多寬；S0 一幅幾顆星；CS 人和筒子放大幾倍；MY 筒口高度
    const slot = Z(); { const L = [team[0].slice(), team[1].slice()]; let k = 0, t = n[0] >= n[1] ? 0 : 1; while (L[0].length || L[1].length) { if (!L[t].length) t ^= 1; slot[L[t].shift().i] = k++; t ^= 1; } } // 紅白交錯
    const x0 = slot.map(s => ((s + 0.5) / N - 0.5) * W);
    // 選手：cd 還要幾秒才能再射、sw 出手後幾秒、hd 已經拉著幾秒、bk 炸到自己還剩幾秒、ba 炸到自己之後幾秒（爆炸頭）、q 先記下來的那一發、k 射了幾發、sc 得分、nl 點亮幾顆、md 最近一發的結果（1 點亮 2 沒中 3 慢一步）、mt 那是幾秒前
    // pic：現在這幅圖 { id 第幾幅, k 圖案, v 一顆幾分, R 爆炸半徑, fin 壓軸, s 星星 [{ x, y, o 誰的（-1 還沒亮）, lt 幾秒點亮的, at 這幅圖出場幾秒後才出現 }], t 出場幾秒, dl 最晚幾秒結束, done 結束了, win 哪一隊點得多（-1 平）, dt 結束幾秒 }
    // b：飛在空中的煙火 { id, i 誰射的, t, T 飛多久, x0 y0 起點, x1 y1 炸開的位置, p 力道 }；ev：給畫面放特效的事件
    const st = { t: 0, end: 0, pts: [0, 0], cd: Z(), sw: Z(9), hd: Z(), bk: Z(), ba: Z(99), q: ps.map(() => null), k: Z(), sc: Z(), nl: Z(), md: Z(), mt: Z(9), pic: null, no: 0, b: [], ev: [] };
    const log = { pics: [], hit: 0, shot: 0, multi: 0, dud: 0, steal: 0, two: 0, over: 0 }; let bid = 0, eid = 0, reg = -1, heart = 0, sPyu = 0, sBoom = 0; // log：平衡測試用，畫面不讀
    const ev = (k, x, y, i = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, y, i, o }); if (st.ev.length > 60) st.ev.shift(); };
    const spawn = (k, dl, fin = 0) => { const S = fin ? Math.ceil(S0 * 1.3) : S0, L = layout(k, S, W, rng), span = fin ? K.clamp(2 + N * 0.4, 3, 8) : K.clamp((N - 4) * 0.34, 0, 4), m = Math.ceil(S * 0.5), od = L.s.map(s => [rng(), s]).sort((a, b) => a[0] - b[0]); od.forEach(([, s], j) => { s.at = j < m ? 0 : (span * (j - m + 1)) / (S - m); }); for (const s of L.s) for (const o of L.s) if (o !== s && Math.hypot(o.x - s.x, o.y - s.y) < 2.7) s.at = o.at = Math.min(s.at, o.at); /* 人多的時候星星分批亮起來，不然十幾個人兩三秒就搶光 */ st.pic = { id: ++st.no, k, v: fin ? 2 : 1, R: fin ? BRF : BR, fin, t: 0, dl, done: 0, win: -1, dt: 0, ...L }; ev('pic', 0, L.cy, -1, fin); env.sfx(fin ? 'horn' : 'chime'); if (fin) env.pads(); };
    const next = () => { if (reg < 3) { reg++; spawn(ORDER[reg], SCH[reg + 1] - REST); } else if (!heart && st.t < SCH[4] - REST - 5) { heart = 1; spawn('heart', SCH[4] - REST); } else { reg = 4; spawn('taikiku', 99, 1); } }; /* 前面幾幅提早點完就直接進壓軸，不讓大家對著空空的天空等到第 46 秒；壓軸也點完整場就提早結束 */
    const finish = () => { const q = st.pic, c = [0, 1].map(t => q.s.filter(s => s.o === t).length); q.done = 1; q.dt = 0; q.win = c[0] === c[1] ? -1 : c[0] > c[1] ? 0 : 1; if (q.win >= 0) st.pts[q.win] += q.fin ? 4 : 2; log.pics.push({ k: q.k, r: (c[0] + c[1]) / q.s.length, len: q.t, full: c[0] + c[1] === q.s.length }); env.sfx('taiko'); ev('done', 0, q.cy, -1, q.win); };

    // 瞄準：手指方向 (x, y) 和力道 → 炸開的位置。真人和電腦用同一套；畫面上的圈也是用這一支算的，所以圈在哪就炸在哪。往上拉也當成往上射
    const aim = (i, x, y, pw) => { const a = K.clamp(Math.atan2(x, Math.abs(y)), -TILT, TILT), l = D0 + D1 * K.sat(pw); return { a, l, x: x0[i] + Math.sin(a) * l, y: MY + Math.cos(a) * l }; };
    const shoot = (i, a, pw) => {
      const l = D0 + D1 * pw; st.b.push({ id: ++bid, i, t: 0, T: 0.7 + 0.4 * pw, x0: x0[i], y0: MY, x1: x0[i] + Math.sin(a) * l, y1: MY + Math.cos(a) * l, p: pw }); st.k[i]++; st.cd[i] = RELOAD; st.sw[i] = 0; st.q[i] = null; log.shot++; ev('shot', x0[i], MY, i, a); if (st.t - sPyu > 0.1) { sPyu = st.t; env.sfx('pyu'); }
    };
    const burst = b => { // 炸開：範圍裡還沒亮的星星全部變成這一隊的
      const p = ps[b.i], i = b.i, t = p.team, q = st.pic; let got = 0, late = 0, near = 9; if (st.t - sBoom > 0.09) { sBoom = st.t; env.sfx('hanabi'); }
      if (q && !q.done) for (const s of q.s) { if (s.at > q.t) continue; const d = Math.hypot(s.x - b.x1, s.y - b.y1); if (d <= q.R) { if (s.o < 0) { s.o = t; s.lt = st.t; got++; env.note(p, 'hnStar'); ev('lit', s.x, s.y, i, q.fin); } else if (s.o !== t && st.t - s.lt < STEAL) late = 1; } else if (s.o < 0) near = Math.min(near, d - q.R); }
      ev('boom', b.x1, b.y1, i, got); st.mt[i] = 0;
      if (got) { const v = got * q.v; st.pts[t] += v; st.sc[i] += v; st.nl[i] += got; st.md[i] = 1; log.hit++; if (got > 1) { log.multi++; env.note(p, 'hnMulti'); } env.sfx('ding'); env.pop(p, `+${v}`, got > 1 ? 'big' : 'good'); env.fx(p, 'good', `+${v}`); }
      else if (late) { st.md[i] = 3; log.steal++; env.pop(p, '慢一步', 'bad'); env.fx(p, 'bad', '被搶走'); } else { st.md[i] = 2; if (near < 0.8) env.pop(p, '差一點', ''); }
    };
    const dud = p => { const i = p.i; st.bk[i] = DUD; st.ba[i] = 0; st.hd[i] = 0; st.q[i] = null; log.dud++; env.sfx('boom'); env.note(p, 'hnDud'); env.pop(p, '爆炸頭！', 'big'); env.fx(p, 'bad', '炸開了！'); ev('dud', x0[i], MY, i); env.pads(); };

    // 電腦選手：s 技術值（0～1）；先挑星星、瞄一下、再射。技術差的偶爾猶豫太久，在筒子裡炸開
    const bt = ps.map(() => { const s = rng(); return { s, ea: K.lerp(7, 4.2, s) * RAY, ep: K.lerp(0.09, 0.06, s), hes: s < 0.6 ? K.lerp(0.08, 0.03, s / 0.6) : 0, c: 0.3 + rng() * 1.2, a: 0, a0: 1, tg: null, x: 0, y: 1, p: 0.5 }; });
    const pick = p => { let best = null, m = 1e9; const q = st.pic; for (const s of q.s) { if (s.o >= 0 || s.at > q.t - 0.15) continue; let c = Math.hypot(s.x - x0[p.i], s.y - MY) + rng() * (N <= 2 ? 14 : 5); if (team[p.team].some(o => o !== p && bt[o.i].a > 0 && bt[o.i].tg === s) || st.b.some(o => ps[o.i].team === p.team && Math.hypot(o.x1 - s.x, o.y1 - s.y) < q.R)) c += 40; if (c < m) { m = c; best = s; } } return m > 40 && !q.fin && rng() < 0.85 ? null : best; }; // 隊友都在瞄了：先等等，壓軸就不管了
    const line = (p, b) => { const q = st.pic, g = b.tg, m = q.s.find(s => s !== g && s.o < 0 && s.at <= q.t && Math.hypot(s.x - g.x, s.y - g.y) < q.R * 1.75), k = m && rng() < 0.35 + 0.5 * b.s ? 0.5 : 0, dx = K.lerp(g.x, m?.x ?? 0, k) - x0[p.i], dy = K.lerp(g.y, m?.y ?? 0, k) - MY, d = Math.hypot(dx, dy), a = K.clamp(Math.atan2(dx, dy) + K.gauss(rng) * b.ea, -TILT, TILT); b.x = Math.sin(a); b.y = Math.cos(a); b.p = K.clamp(((d - D0) / D1) * (1 + K.gauss(rng) * b.ep), PMIN + 0.01, 1); };
    return {
      st, log, bt, W, CS, MY, x0, S0, aim, PIC, layout, get over() { const q = st.pic; return !!(q?.fin && q.done && q.dt > 1.5 && !st.b.length && !st.end); },
      hud() { const v = [0, 1].map(t => Math.min(99, Math.round((st.pts[t] * KN) / n[t]))), q = st.pic, o = { a: v[0], b: v[1], unit: '分', say: '', tone: '' }; return !q ? o : q.done && q.dt < 0.8 ? { ...o, say: PIC[q.k].name, tone: q.win === 0 ? 'red' : q.win === 1 ? 'white' : 'yel' } : q.fin && !q.done && q.t < 2 ? { ...o, say: '壓軸　一顆 2 分', tone: 'yel' } : o; },
      pad(p) { const o = { mode: 'pull', big: '拉', tone: 'go' }; return st.end ? { ...o, big: '停', tone: '', off: true, hint: '時間到，看最後幾發' } : st.bk[p.i] > 0 ? { ...o, big: '爆', tone: 'stop', off: true, hint: '瞄太久，在筒子裡炸開了！三秒內要放開' } : { ...o, hint: st.pic?.fin ? '壓軸！一顆 2 分' : '手指往下拉、放開就發射。拉越長飛越高' }; },
      input(p, e) {
        const i = p.i, an = p.an; if (e.k !== 'pull' || st.end || st.bk[i] > 0) return; st.hd[i] = 0; let { x, y, p: pw } = e;
        if (!p.bot && an.b && Math.hypot(an.x - x * pw, an.y - y * pw) < 0.04) { x = an.x; y = an.y; pw = Math.hypot(x, y); } // 放開那一下和瞄準線四捨五入的方式不同，以畫面上那個圈為準
        if (pw < PMIN) return; const { a } = aim(i, x, y, pw); if (st.cd[i] > 0) { st.q[i] = { a, p: pw }; return; } shoot(i, a, pw); // 還在裝填：先記著，時間到自動射出去
      },
      bot(p, dt) {
        const i = p.i, b = bt[i], an = p.an, q = st.pic, off = () => { an.b = an.x = an.y = 0; b.a = 0; }; if (st.end || st.bk[i] > 0) { off(); b.c = Math.max(b.c, 0.3 + b.s * 0.3); return; }
        if (b.a <= 0) { an.b = 0; if ((b.c -= dt) > 0 || !q || q.done || q.t < 0.25) return; b.tg = pick(p); if (!b.tg) { b.c = 0.25; return; } line(p, b); b.h = rng() < b.hes ? 1 : 0; b.a = b.a0 = b.h ? HOLD + 0.5 : (0.5 + rng() * 0.8) * (q.fin ? 0.75 : 1); b.r = 0; b.w = rng() * 6; }
        if (b.tg.o >= 0 && !b.r && !q.done) { b.r = 1; if (rng() < 0.8) { const g = pick(p); if (g) { b.tg = g; line(p, b); b.a = Math.max(b.a, 0.3); } } } // 目標被搶走：多半會換一顆
        b.a -= dt; const u = Math.max(0, b.a / b.a0), k = b.h ? 0.09 * Math.sin(st.t * 5 + b.w) : 0.16 * u * Math.sin(b.w + u * 5), a = Math.atan2(b.x, b.y) + k, pw = b.p * (1 - 0.6 * (b.h ? 0 : u * u)); an.b = 1; an.x = Math.sin(a) * pw; an.y = Math.cos(a) * pw; if (b.a > 0) return;
        off(); if (q.done) { b.c = 0.2; return; } b.c = (q.fin ? 0.4 : 0.9) + rng() * (q.fin ? 0.5 : 1.3 + N * 0.06); this.input(p, { k: 'pull', x: b.x, y: b.y, p: b.p });
      },
      update(dt) {
        st.t += dt; if (!st.pic) next();
        if (!st.end && st.t >= SECS - 1e-6) { st.end = 1; ps.forEach((p, i) => { const q = st.q[i]; if (q) shoot(i, q.a, q.p); }); env.pads(); } // 時間到：記著的那一發馬上射出去
        for (const p of ps) {
          const i = p.i, an = p.an; st.sw[i] += dt; st.mt[i] += dt; st.ba[i] += dt; st.cd[i] = Math.max(0, st.cd[i] - dt);
          if (st.bk[i] > 0) { st.bk[i] = Math.max(0, st.bk[i] - dt); st.hd[i] = 0; if (st.bk[i] <= 0) env.pads(); continue; }
          if (!st.end && an.b & 1 && Math.hypot(an.x, an.y) >= PMIN - 0.01) { const h = st.hd[i]; st.hd[i] += dt; if (h < WARN && st.hd[i] >= WARN) { env.fx(p, 'go', '快放開！'); env.sfx('tick'); } if (st.hd[i] > HOLD) { dud(p); continue; } } else st.hd[i] = 0;
          const q = st.q[i]; if (q && st.cd[i] <= 0) shoot(i, q.a, q.p);
        }
        const hit = []; for (const b of st.b) { b.t += dt; if (b.t >= b.T) hit.push(b); } // 同一格炸開的：抽籤決定先後
        if (hit.length) { st.b = st.b.filter(b => b.t < b.T); for (let k = hit.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [hit[k], hit[j]] = [hit[j], hit[k]]; } hit.forEach(burst); }
        const q = st.pic; q.t += dt; if (!q.done) { if (q.s.every(s => s.o >= 0) || (st.end ? !st.b.length : st.t >= q.dl)) finish(); } else { q.dt += dt; if (q.dt >= REST && !q.fin) next(); }
      },
      // 隊伍分數：點亮的分數＋完成獎勵（人數不同就照人數補回來）。看板同分比平均每人射幾發，少的贏；兩隊都 0 分是平手
      score() { const v = [0, 1].map(t => Math.round((st.pts[t] * KN) / n[t])), r = [0, 1].map(t => team[t].reduce((s, p) => s + st.k[p.i], 0) / n[t]), tb = v[0] === v[1] && v[0] > 0 && Math.abs(r[0] - r[1]) > 1e-6; return { team: v.map((x, t) => x - (tb ? r[t] * 0.001 : 0)), show: v.map(x => String(Math.min(99, x))), unit: tb ? '同分，比誰打得準' : '分', eps: 1e-7, stat: new Map(ps.map((p, i) => [p, st.nl[i]])), statUnit: '顆', statName: '點亮' }; },
    };
  },
  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, { x0, CS, MY, W, S0, PIC, aim, layout } = game, N = ps.length, HP = Math.PI / 2, TAU = Math.PI * 2, junk = [], keep = m => (junk.push(m), m);
    const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), FWD = new T.Vector3(0, 0, 1);
    const RED = '#e2362a', TC = ['#ff3524', '#a9d2ff'], AIMC = ['#ff6a50', '#8ec2ff'], GOLD = '#ffc860', DIST = 60, CY = 11.5, HALF = 14, FOV = (Math.atan(HALF / DIST) * 360) / Math.PI, XW = HALF * 16 / 9;
    V.stage.time('dusk', { az: 22, el: 40, sun: '#ffeeda', si: 3.7, top: '#060b26', mid: '#0e1947', hor: '#28306f', gnd: '#151b3c', env: 1.15, fog: '#1b2454', fd: 0.0016, rim: '#a9bcff', ri: 0.75, ex: 1.12, glow: [180, -40], cloud: '#39427c' }); // 夜空要暗煙火才亮；人是被河堤上的燈從觀眾這邊照亮的。換下一款時引擎會自己換回去
    const hidden = V.world.g.visible; V.world.g.visible = false; // 這一款不在操場上：把學校整座收起來，自己做河堤（end() 會放回去）
    const basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, ...o })), toy = o => keep(V.toy({ vertexColors: false, ...o }));
    const inst = (g, m, k, cast = false, ro = 0) => { const e = new T.InstancedMesh(g, m, k); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = cast; e.count = 0; e.renderOrder = ro; e.setColorAt(0, C.set('#ffffff')); V.add(e); ALL.push(e); return e; }, ALL = [];
    const put = (m, x, y, z, s, c, k = 1) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c).multiplyScalar(k)); m.count++; };
    const rotZ = a => Q.setFromAxisAngle(FWD, a);
    const canvas = (a, b, fn) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d'), tex = keep(new T.CanvasTexture(c)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; g.textAlign = 'center'; g.textBaseline = 'middle'; fn(g); return tex; }, FONT = px => `900 ${px}px "YDH"`;
    const plate = (a, b, tex, o = {}) => { const m = V.mesh(new T.PlaneGeometry(a, b), basic({ map: tex, ...o }), { cast: false }); m.receiveShadow = false; return m; };

    // ── 光點：煙火用的兩組粒子。burst 炸開的（位置在顯示卡上用公式算，不用逐格更新），dyn 每格重排的（升空的火花尾巴、引線、瞄準虛線、星星的光暈） ──
    const PF = 'varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = max(0., 1. - d); gl_FragColor = vec4(vC * (a * a * .9 + smoothstep(.45, .1, d)), 1.); }';
    const glow = { transparent: true, depthWrite: false, fog: false, toneMapped: false, blending: T.AdditiveBlending, fragmentShader: PF }, uH = { value: 700 }, uT = { value: 0 };
    const NB = 15000, bA = new Float32Array(NB * 3), bV = new Float32Array(NB * 3), bC = new Float32Array(NB * 3), bT = new Float32Array(NB * 4).fill(-99), bg = new T.BufferGeometry(), bat = [['position', bA, 3], ['aV', bV, 3], ['aC', bC, 3], ['aT', bT, 4]].map(([k, a, n]) => { const q = new T.BufferAttribute(a, n); bg.setAttribute(k, q); return q; }); let bi = 0;
    const bp = V.add(new T.Points(bg, keep(new T.ShaderMaterial({ ...glow, uniforms: { uT, uH }, vertexShader: `attribute vec3 aV, aC; attribute vec4 aT; uniform float uT, uH; varying vec3 vC;
      void main(){ float g = uT - aT.x, l = aT.y, u = g / l; vec3 p = position; float s = 0.; if (g > 0. && u < 1.) { float k = 2.7; p += aV * (1. - exp(-k * g)) / k; p.y -= .5 * g * g * 1.5; float tw = u > .55 ? .55 + .45 * sin(g * 46. + aT.w * 6.28) : 1.; s = aT.z * (1. - u * u * .7); vC = mix(mix(aC * .4 + vec3(.34, .28, .2), aC, smoothstep(0., .2, u)), vec3(1., .55, .16), smoothstep(.62, 1., u) * .5) * (1. - smoothstep(.45, 1., u)) * tw * fract(aT.w * 7.) * mix(.55, 1.5, smoothstep(.02, .28, u)); } else { p = vec3(0., -999., 0.); vC = vec3(0.); }
      vec4 m = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * m; gl_PointSize = max(1.5, s * uH / -m.z); }` })))); bp.frustumCulled = false; bp.renderOrder = 6;
    const addB = (x, y, z, vx, vy, vz, c, t, life, size) => { const i = bi, r = Math.random(); bi = (bi + 1) % NB; bA.set([x, y, z], i * 3); bV.set([vx, vy, vz], i * 3); bC.set([c.r, c.g, c.b], i * 3); bT.set([t, life, size, 0.143 * (0.55 + 0.45 * r) + Math.floor(r * 9)], i * 4); };
    const flushB = (a, n) => { for (const q of bat) { if (a + n <= NB) q.addUpdateRange(a * q.itemSize, n * q.itemSize); else { q.addUpdateRange(a * q.itemSize, (NB - a) * q.itemSize); q.addUpdateRange(0, (a + n - NB) * q.itemSize); } q.needsUpdate = true; } };
    const C1 = new T.Color(), C2 = new T.Color(), LITE = N > 8 ? 0.62 : N > 4 ? 0.8 : 1, DIM = N > 8 ? 0.62 : N > 4 ? 0.8 : 0.95; /* 人多時每一發的光點少一點、暗一點，不然疊在一起整片變白 */
    const boom = (x, y, z, c1, c2, R, o = {}) => { // 菊花煙火：往四面八方的光條（每條 4 個光點拖尾），R 是散開的半徑；big 是壓軸的兩層
      const a = bi; let n = 0; for (const [r, k, col] of o.big ? [[R, 92, c1], [R * 0.55, 46, c2]] : [[R, 74, c1]]) { const e = o.e ?? DIM * (o.big ? 0.75 : 1); C1.set(col).multiplyScalar(1.45 * e); C2.set(c2).multiplyScalar(1.15 * e); const m = Math.round(k * (o.k ?? LITE)), off = Math.random() * 6; for (let i = 0; i < m; i++) { const b = 1 - (2 * (i + 0.5)) / m, h = i * 2.39996 + off, s = Math.sqrt(1 - b * b), sp = r * 2.7 * (0.93 + Math.random() * 0.14), cc = i % 4 === 3 ? C2 : C1, lf = (o.life ?? 1.25) * (0.85 + Math.random() * 0.3); for (let j = 0; j < 4; j++) { addB(x, y, z, Math.cos(h) * s * sp, b * sp, Math.sin(h) * s * sp, cc, clock + j * 0.045, lf, (o.s ?? 0.62) * (1 - j * 0.17)); n++; } } } flushB(a, n);
    };
    const ND = 3200, dA = new Float32Array(ND * 3), dC = new Float32Array(ND * 3), dS = new Float32Array(ND), dg = new T.BufferGeometry(), dat = [['position', dA, 3], ['aC', dC, 3], ['aS', dS, 1]].map(([k, a, n]) => { const q = new T.BufferAttribute(a, n); q.setUsage(T.DynamicDrawUsage); dg.setAttribute(k, q); return q; }); let dn = 0;
    const dp = V.add(new T.Points(dg, keep(new T.ShaderMaterial({ ...glow, uniforms: { uH }, vertexShader: 'attribute vec3 aC; attribute float aS; uniform float uH; varying vec3 vC; void main(){ vC = aC; vec4 m = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * m; gl_PointSize = aS * uH / -m.z; }' })))); dp.frustumCulled = false; dp.renderOrder = 7;
    const dot = (x, y, z, s, c, k = 1) => { if (dn >= ND) return; C.set(c); dA[dn * 3] = x; dA[dn * 3 + 1] = y; dA[dn * 3 + 2] = z; dC[dn * 3] = C.r * k; dC[dn * 3 + 1] = C.g * k; dC[dn * 3 + 2] = C.b * k; dS[dn++] = s; };

    // ── 河：映著煙火的光。uL 每一道倒影的位置和亮度，前 6 道是煙火、後 3 道是屋形船 ──
    const RL = Array.from({ length: 9 }, () => new T.Vector4(0, 0, 1.4, 0)), RC = Array.from({ length: 9 }, () => new T.Color()); let ri = 0;
    const river = V.mesh(new T.PlaneGeometry(200, 34).rotateX(-HP), keep(new T.ShaderMaterial({ fog: false, uniforms: { uT, uL: { value: RL }, uC: { value: RC } }, vertexShader: 'varying vec3 vP; void main(){ vec4 p = modelMatrix * vec4(position, 1.); vP = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
      fragmentShader: `varying vec3 vP; uniform float uT; uniform vec4 uL[9]; uniform vec3 uC[9]; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1.)), f.x), f.y); }
        void main(){ float r = vn(vec2(vP.x * .5 + uT * .25, vP.z * 2.1 - uT * .9)) * .6 + vn(vec2(vP.x * 1.3 - uT * .3, vP.z * 4.3 + uT * .7)) * .4; float d = cameraPosition.z - vP.z, x = vP.x * ${DIST.toFixed(1)} / d + (r - .5) * 1.1; vec3 c = mix(vec3(.012, .03, .11), vec3(.035, .075, .22), smoothstep(-8., -38., vP.z)) * (.75 + .6 * r) + vec3(.10, .14, .30) * smoothstep(.7, .86, r) * .5;
          for (int i = 0; i < 9; i++) { float e = (x - uL[i].x) / uL[i].z; c += uC[i] * uL[i].y * exp(-e * e) * (.18 + smoothstep(.38, .75, r)); } gl_FragColor = vec4(c, 1.); }` })), { cast: false }); river.position.set(0, -1.25, Z0 - 1.2 - 17); river.receiveShadow = false;

    // ── 不會動的：河堤、野餐墊、對岸、山、橋、木架 ──
    { // 河堤：一條沿著 x 的剖面，前面是觀眾坐的草坡
      const prof = [[-2.1, -1.5], [-1.5, -0.7], [-0.95, -0.06], [0, 0], [1.6, 0], [2.4, -0.35], [3.1, -0.85], [9, -1.0], [16, -1.2]], nx = 130, p = [], ix = [], L = prof.length; for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * 150; for (const [z, y] of prof) p.push(x, y + (y < -0.02 ? 0.12 * Math.sin(x * 1.7 + z * 3) : 0), Z0 + z + 0.12 * Math.sin(x * 0.9)); } for (let i = 0; i < nx; i++) for (let j = 0; j < L - 1; j++) { const q = i * L + j; ix.push(q, q + 1, q + L, q + 1, q + L + 1, q + L); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); V.mesh(g, toy({ color: '#3f8330', roughness: 0.95, key: 'hnbank', world: true, rim: 0.2, side: T.DoubleSide, fs: 'diffuseColor.rgb *= (.7 + .5 * vn(vW.xz * vec2(1.6, 5.))) * (.85 + .3 * vn(vW.xz * .4)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .33, .17), smoothstep(.55, .75, vn(vec2(vW.x * .8, vW.z * 2.)) * smoothstep(1.6, .4, abs(vW.z + 5.6))) * .5);' }), { cast: false });
      const bl = inst(G.cone(0.07, 0.5, 4), toy({ roughness: 0.9, key: 'hnblade', rim: 0.5 }), 420); ALL.pop(); let r = 7; const rn = () => ((r = (r * 16807) % 2147483647) / 2147483647); for (let i = 0; i < 420; i++) { const back = i % 3 === 0, x = (rn() - 0.5) * 56; Q.setFromEuler(E.set((rn() - 0.5) * 0.6, rn() * 6, (rn() - 0.5) * 0.7)); put(bl, x, back ? 0.08 : -0.12, Z0 + (back ? -0.9 : 1.9) + rn() * 0.5, 0.8 + rn() * 0.9, ['#5fae3f', '#79c04a', '#468f35'][i % 3]); } Q.identity(); }
    const hill = (z, pts, c) => { const s = new T.Shape(); s.moveTo(-90, -3); const cv = new T.CatmullRomCurve3(pts.map(([x, y]) => new T.Vector3(x, y, 0))); for (const q of cv.getPoints(90)) s.lineTo(q.x, q.y); s.lineTo(90, -3); const m = V.mesh(new T.ShapeGeometry(s), basic({ color: c, transparent: false, depthWrite: true }), { cast: false }); m.position.set(0, -1, z); m.receiveShadow = false; };
    hill(-60, [[-90, 4], [-62, 7.5], [-44, 5], [-26, 8.6], [-8, 5.2], [12, 7], [30, 9.6], [48, 6], [66, 8], [90, 5]], '#1a2358'); hill(-52, [[-90, 3], [-60, 3.6], [-40, 5.4], [-20, 3], [4, 4.4], [24, 2.8], [44, 4.8], [70, 3], [90, 4]], '#111a45');
    V.kit(k => {
      const dk = '#2a3470'; k.add('matte', G.box(170, 1.6, 3, 0.1, 1), mx(0, -0.9, -42.5), '#121a40'); // 對岸
      for (let i = 0; i < 8; i++) { const x = -52 + i * 15; k.add('matte', G.box(1.3, 3.4, 1.4, 0.1, 1), mx(x, 0.1, -36), dk); k.add('matte', new T.TorusGeometry(6.6, 0.36, 6, 20, Math.PI), mx(x + 7.5, 0.6, -36, 0, 0, 0, 1, 0.36, 1), dk); } k.add('matte', G.box(130, 0.55, 1.8, 0.1, 1), mx(0, 3.05, -36), '#3a468c'); for (let i = 0; i < 65; i++) k.add('matte', G.box(0.12, 0.75, 0.12, 0.02, 1), mx(-64 + i * 2, 3.65, -35.3), dk); k.add('matte', G.box(130, 0.12, 0.16, 0.03, 1), mx(0, 4.02, -35.3), '#3a468c'); // 橋
      for (let i = 0; i < 17; i++) { const x = -60 + i * 7.5; k.add('matte', G.cyl(0.06, 0.08, 1.5, 6), mx(x, 4.6, -35.3), dk); k.add('glow', G.ball(0.26, 10, 8), mx(x, 5.4, -35.3), '#ffd690'); } for (let i = 0; i < 44; i++) { const h = Math.sin(i * 91.7) * 4375.3, r = h - Math.floor(h); k.add('glow', G.box(0.34, 0.3, 0.05, 0.02, 1), mx(-66 + i * 3.05 + r * 2, 0.35 + r * 0.8, -40.9), r > 0.5 ? '#ffb95e' : '#ffe3ae'); } // 橋燈、對岸人家的窗
      for (let i = 0; i < 9; i++) { const x = -24 + i * 6; k.add('gloss', G.box(5.5, 0.05, 3.1, 0.02, 1), mx(x, -0.78, Z0 + 4.7, 0.03, (i % 3 - 1) * 0.04), i % 2 ? '#2f7de0' : '#3b8df0'); } // 藍色野餐墊
    });
    const rig = V.kit(k => { for (const p of ps) { const x = x0[p.i]; k.at(mx(x, 0, Z0, 0, 0, 0, CS), e => { const c = p.team ? '#f3f6ff' : RED; e.add('matte', G.box(0.86, 0.07, 0.5, 0.02), mx(0, 0.035, 0), '#b98650'); for (const z of [-0.23, 0.23]) { for (const s of [-1, 1]) e.add('matte', G.box(0.07, 0.66, 0.06, 0.02), mx(s * 0.17, 0.33, z, 0, 0, s * 0.5), '#d9a866'); e.add('gloss', G.cyl(0.055, 0.055, 0.07, 12), mx(0, 0.6, z + 0.03 * Math.sign(z), HP), c); } }); } }); // 筒子的木架（兩側交叉的腳＋轉軸）

    // ── 招牌：直幡、燈籠、「たまや〜」 ──
    const XS = XW - 1.9, vert = (g, s, x, y, st) => { [...s].forEach((c, i) => { if (c === '〜') { g.save(); g.translate(x, y + i * st); g.rotate(HP); g.scale(1, -1); g.fillText(c, 0, 0); g.restore(); } else g.fillText(c, x, y + i * st); }); };
    const nob = plate(1.5, 6.2, canvas(256, 1058, g => { g.fillStyle = '#e8392c'; g.fillRect(0, 0, 256, 1058); g.fillStyle = '#fff8ea'; g.fillRect(0, 0, 256, 62); g.fillRect(0, 996, 256, 62); g.font = FONT(204); vert(g, '花火大会', 128, 184, 232); }), { transparent: false, depthWrite: true, side: T.DoubleSide }); nob.position.set(-XS + 0.1, 3.95, Z0 - 0.5); nob.geometry.translate(0, 0, 0);
    const LAN = [], nl = N > 8 ? 3 : 5; for (const s of [-1, 1]) for (let i = 0; i < nl; i++) { const u = (i + 0.7) / nl; LAN.push([s * (XS - 1.2 - u * nl * 1.55), 7.1 - Math.sin(u * Math.PI) * 0.75 - u * 0.5, i % 2]); }
    V.kit(k => { k.add('gloss', G.cyl(0.08, 0.1, 7.9, 10), mx(-XS - 0.78, 3.9, Z0 - 0.52), '#e9d2a0'); k.add('gloss', G.cyl(0.05, 0.05, 1.8, 8), mx(-XS + 0.02, 7.12, Z0 - 0.52, 0, 0, HP), '#e9d2a0'); k.add('gloss', G.ball(0.17), mx(-XS - 0.78, 7.95, Z0 - 0.52), '#ffd23f'); k.add('gloss', G.cyl(0.08, 0.1, 7.9, 10), mx(XS + 0.6, 3.9, Z0 - 0.7), '#e9d2a0'); for (const s of [-1, 1]) { const e = s * (XS - 1.2 - nl * 1.55); k.add('gloss', G.cyl(0.07, 0.09, 7, 10), mx(e, 3.4, Z0 - 0.9), '#c9a56a'); const a = new T.Vector3(s < 0 ? -XS - 0.78 : XS + 0.6, 7.7, Z0 - 0.85), b = new T.Vector3(e, 6.9, Z0 - 0.9); k.add('matte', new T.TubeGeometry(new T.QuadraticBezierCurve3(a, a.clone().lerp(b, 0.5).setY(6.6), b), 16, 0.035, 5), null, '#f1ead8'); } });
    const lanT = [0, 1].map(t => canvas(512, 256, g => { g.fillStyle = t ? '#fff6e0' : '#ff3d28'; g.fillRect(0, 0, 512, 256); g.strokeStyle = t ? 'rgba(190,120,50,.35)' : 'rgba(110,0,0,.35)'; g.lineWidth = 5; for (let y = 30; y < 240; y += 26) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); } g.fillStyle = t ? '#e2261a' : '#fff6e0'; g.font = FONT(128); for (const x of [128, 384]) g.fillText('祭', x, 130); })), lanG = new T.SphereGeometry(0.62, 22, 16).scale(1, 1.14, 1), lan = [0, 1].map(t => inst(lanG, basic({ map: lanT[t], transparent: false, depthWrite: true, toneMapped: false, color: new T.Color(1.25, 1.2, 1.15) }), 12)), cap = inst(G.cyl(0.3, 0.3, 0.12, 14), toy({ color: '#2a2326', roughness: 0.4, key: 'hncap' }), 24);
    const tama = plate(2.7, 7.6, canvas(300, 844, g => { g.fillStyle = '#fff8ea'; g.beginPath(); g.roundRect(8, 8, 284, 828, 42); g.fill(); g.strokeStyle = '#e2261a'; g.lineWidth = 16; g.stroke(); g.fillStyle = '#e2261a'; g.font = FONT(196); vert(g, 'たまや〜', 150, 124, 196); }), { side: T.DoubleSide }); tama.renderOrder = 9; tama.visible = false; let tamaT = 9;

    // ── 屋形船 ──
    const boats = [[-15, -25, 1.5, 0.35], [6, -31, 1.4, -0.28], [19, -22.5, 1.45, 0.22]].map(([x, z, s, sp], j) => { const g = V.kit(k => {
      k.add('gloss', G.box(7.6, 0.6, 1.9, 0.25), mx(0, 0.15, 0), '#6b3a22'); k.add('gloss', G.cone(0.62, 1.9, 4), mx(4.4, 0.36, 0, 0, 0, -HP + 0.22, 1, 1, 1.4), '#6b3a22'); k.add('gloss', G.box(7.8, 0.14, 2, 0.05), mx(0, 0.48, 0), '#e8b768'); k.add('glow', G.box(5.8, 0.72, 1.5, 0.04), mx(-0.3, 0.9, 0), '#ffb648'); for (let i = 0; i <= 8; i++) k.add('matte', G.box(0.11, 0.8, 1.62, 0.02), mx(-3.2 + i * 0.725, 0.9, 0), '#5a2f1c'); k.add('matte', G.box(5.9, 0.07, 1.62, 0.02), mx(-0.3, 0.9, 0), '#5a2f1c');
      k.add('gloss', G.box(6.7, 0.18, 2.3, 0.08), mx(-0.3, 1.36, 0), '#33406e'); k.add('gloss', G.box(5.9, 0.2, 1.5, 0.09), mx(-0.3, 1.54, 0), '#40508a'); for (let i = 0; i < 10; i++) k.add('glow', G.ball(0.17, 10, 8), mx(-3.4 + i * 0.69, 1.18, 1.16, 0, 0, 0, 1, 1.25, 1), i % 2 ? '#fff1cf' : '#ff4a30'); }, { cast: false }); g.scale.setScalar(s); return { g, x, z, sp, j }; });

    // ── 觀眾：坐在野餐墊上的背影，圖完成時會舉手 ──
    const FANS = []; for (let q = 0; q < 2; q++) for (let i = 0; i < 30; i++) { const h = Math.sin(i * 12.9 + q * 78.2) * 43758.5, r = h - Math.floor(h); if (r > 0.16) FANS.push([(i - 14.5) * 1.62 + (r - 0.5) * 0.7 + q * 0.8, Z0 + 4 + q * 1.3, r]); }
    const fm = toy({ roughness: 0.8, key: 'hnfan', rim: 1.5 }), fb = inst(G.cap(0.36, 0.34, 5, 12), fm, 70), fh = inst(G.ball(0.36, 14, 10), fm, 70), fa = inst(G.cap(0.09, 0.42, 4, 8), fm, 70), fu = inst(G.cyl(0.36, 0.36, 0.04, 18).rotateX(HP), fm, 70), CROWD = [fb, fh, fa, fu];

    // ── 筒子、引線、星星、線稿、瞄準圈 ──
    const tubeG = (() => { const k = new V.Kit(3); k.add('t', G.lathe([[0.001, -0.62], [0.15, -0.62], [0.16, -0.58], [0.15, -0.3], [0.165, -0.28], [0.165, -0.24], [0.15, -0.22], [0.15, 0.06], [0.165, 0.08], [0.165, 0.12], [0.15, 0.14], [0.155, 0.3], [0.115, 0.3], [0.11, 0.1], [0.001, 0.1]], 22), null, '#ffffff'); return k.build({ t: V.M.matte }).children[0].geometry; })();
    const tube = inst(tubeG, toy({ roughness: 0.42, key: 'hntube', rim: 1.3 }), 16, true), tband = inst(new T.CylinderGeometry(0.168, 0.168, 0.15, 22, 1, true), toy({ roughness: 0.35, key: 'hnband' }), 32), hole = inst(new T.CircleGeometry(0.115, 18).rotateX(-HP), basic({ color: '#120c10', transparent: false, depthWrite: true }), 16), bead = inst(G.ball(0.05, 8, 6), toy({ roughness: 0.6, key: 'hnfuse', color: '#f4e3bd' }), 16 * 13);
    const starG = (() => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU, r = i % 2 ? 0.52 : 1; s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r, Math.cos(a) * r); } s.closePath(); return new T.ShapeGeometry(s); })(), starB = inst(starG, basic({ toneMapped: false }), 48, false, 8), starF = inst(starG, basic({ toneMapped: false }), 48, false, 9);
    const seg = inst(new T.PlaneGeometry(1, 1), basic({ blending: T.AdditiveBlending, toneMapped: false }), 520, false, 3), ringH = inst(new T.RingGeometry(0.9, 1, 48), basic({ toneMapped: false }), 34, false, 10), ringB = inst(new T.RingGeometry(0.945, 1, 40), basic({ toneMapped: false, opacity: 0.6 }), 60, false, 5), foot = inst(new T.RingGeometry(0.44, 0.58, 34).rotateX(-HP), basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), 40);
    const tag = ps.map(p => { if (p.bot) return null; const s = p.name || String(p.num), t = canvas(360, 110, g => { g.fillStyle = p.team ? '#2f6fd8' : RED; g.beginPath(); g.roundRect(5, 5, 350, 100, 34); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.stroke(); g.fillStyle = '#ffffff'; g.font = `900 62px "YDH","PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif`; g.fillText(s, 180, 58, 320); }), m = plate(3.7, 1.13, t, { toneMapped: false }); m.renderOrder = 11; m.visible = false; return m; });

    // 線稿：把每幅圖的控制點連成平滑的線（第三個數字 1 是尖角）。先淡淡地畫，完成時整幅亮
    const smooth = P => { const out = []; let run = [P[0]]; for (let i = 1; i < P.length; i++) { run.push(P[i]); if (P[i][2] || i === P.length - 1) { const c = run.length < 3 ? null : new T.CatmullRomCurve3(run.map(q => new T.Vector3(q[0], q[1], 0))), l = c ? c.getPoints(run.length * 4).map(q => [q.x, q.y]) : run; out.push(l); run = [P[i]]; } } return out; }, circ = (u, y, r, asp = 1, n = 40, a0 = 0, a1 = TAU) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [u + Math.sin(a) * r, y + Math.cos(a) * r * asp]; });
    const both = l => [...l, ...l.map(q => q.map(([a, b, c]) => [1 - a, b, c]))], ART = {
      fish: () => [[[0, 0.5], [0.11, 0.78], [0.3, 0.92], [0.5, 0.78], [0.62, 0.5, 1], [0.5, 0.22], [0.3, 0.08], [0.11, 0.22], [0, 0.5]], [[0.62, 0.5, 1], [0.7, 0.7], [0.8, 0.82], [1, 0.97, 1], [0.91, 0.72], [0.86, 0.5, 1], [0.91, 0.28], [1, 0.03, 1], [0.8, 0.18], [0.7, 0.3], [0.62, 0.5]], [[0.2, 0.86], [0.33, 1.07], [0.5, 1.02], [0.5, 0.78]], [[0.25, 0.74], [0.31, 0.5], [0.25, 0.26]], [[0.34, 0.44], [0.45, 0.3], [0.44, 0.48], [0.34, 0.44]], [[0.7, 0.5], [0.8, 0.62], [0.9, 0.82]], [[0.7, 0.5], [0.8, 0.38], [0.9, 0.18]]],
      neko: () => [[[0.14, 1, 1], [0.28, 0.86, 1], [0.5, 0.82], [0.72, 0.86, 1], [0.86, 1, 1], [0.93, 0.7], [1, 0.42], [0.86, 0.14], [0.58, 0], [0.42, 0], [0.14, 0.14], [0, 0.42], [0.07, 0.7], [0.14, 1]], [[0.4, 0.2], [0.45, 0.14], [0.5, 0.21, 1], [0.55, 0.14], [0.6, 0.2]], ...both([[[0.21, 0.44], [0.3, 0.53], [0.39, 0.44]], [[0.14, 0.33], [-0.1, 0.38]], [[0.14, 0.25], [-0.09, 0.2]]]), [[1.05, 0.62], [1.03, 0.8], [1.12, 0.9], [1.21, 0.8], [1.19, 0.62], [1.12, 0.58], [1.05, 0.62]], [[1.09, 0.87], [1.09, 0.78]], [[1.15, 0.87], [1.15, 0.78]]],
      fuji: () => [[[0, 0, 1], [0.12, 0.16], [0.24, 0.44], [0.34, 0.74], [0.44, 1, 1], [0.56, 1, 1], [0.66, 0.74], [0.76, 0.44], [0.88, 0.16], [1, 0, 1], [0, 0, 1]], [[0.29, 0.58, 1], [0.34, 0.68, 1], [0.385, 0.6, 1], [0.44, 0.73, 1], [0.5, 0.66, 1], [0.56, 0.73, 1], [0.615, 0.6, 1], [0.66, 0.68, 1], [0.71, 0.58, 1]], circ(0.86, 0.84, 0.075, 1.8, 24)],
      kiku: () => [circ(0.5, 0.5, 0.5), ...Array.from({ length: 12 }, (_, i) => { const a = ((i + 0.5) / 12) * TAU, d = 0.21, p = (r, q) => [0.5 + Math.sin(a + q) * r, 0.5 + Math.cos(a + q) * r]; return [p(0.09, 0), p(0.26, -d), p(0.39, -d * 0.8), p(0.45, 0), p(0.39, d * 0.8), p(0.26, d), p(0.09, 0)]; })],
      heart: () => [[[0.5, 0, 1], [0.36, 0.16], [0.22, 0.33], [0.06, 0.52], [0, 0.72], [0.1, 0.94], [0.27, 1], [0.42, 0.92], [0.5, 0.76, 1], [0.58, 0.92], [0.73, 1], [0.9, 0.94], [1, 0.72], [0.94, 0.52], [0.78, 0.33], [0.64, 0.16], [0.5, 0, 1]]],
      taikiku: () => [circ(0.5, 0.5, 0.5, 1, 56), circ(0.5, 0.5, 0.21), ...Array.from({ length: 24 }, (_, i) => { const a = (i / 24) * TAU; return [[0.5 + Math.sin(a) * 0.25, 0.5 + Math.cos(a) * 0.25], [0.5 + Math.sin(a) * 0.45, 0.5 + Math.cos(a) * 0.45]]; }), ...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU; return [[0.5 + Math.sin(a) * 0.05, 0.5 + Math.cos(a) * 0.05], [0.5 + Math.sin(a) * 0.17, 0.5 + Math.cos(a) * 0.17]]; })],
    };
    const segs = new Map(), segOf = q => { if (!segs.has(q.id)) { const L = []; for (const l of ART[q.k]()) for (const s of smooth(l)) for (let i = 1; i < s.length; i++) { const f = p => [(p[0] - 0.5) * q.w * q.mir, q.cy + (p[1] - 0.5) * q.h], a = f(s[i - 1]), b = f(s[i]), d = Math.hypot(b[0] - a[0], b[1] - a[1]); if (d > 0.02) L.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d + 0.05, Math.atan2(b[1] - a[1], b[0] - a[0])]); } segs.set(q.id, L); } return segs.get(q.id); };
    const shells = [], demo = { id: -1, k: 'fish', R: BR, v: 1, fin: 0, t: 9, done: 0, win: -1, dt: 0, ...layout('fish', S0, W, () => 0.7) }; // 練習畫面用的圖：射中會亮一下再熄掉

    // ── 人 ──
    const A = ps.map(p => V.actor(p)), O = ps.map(() => ({ ry: Math.PI, a: 0, sh: null, on: 0, ax: 0, ay: 0 })), ash = new T.Color('#8a7f7c'), skin = A.map(a => a.pal[0].clone()), burstG = (() => { // 爆炸頭：頭髮往四面八方炸開，髮尾焦成灰色（用本人的髮色，膚色也照舊，只有臉上沾煤灰）
      const k = new V.Kit(3), n = 40, up = new T.Vector3(0, 1, 0), d = new T.Vector3(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1); k.add('t', G.ball(0.4, 16, 12), mx(0, 0.1, -0.07), '#ffffff'); for (let i = 0; i < n; i++) { const b = 1 - (2 * (i + 0.5)) / n, h = i * 2.39996, e = Math.sqrt(1 - b * b), x = Math.cos(h) * e, z = Math.sin(h) * e; if (b < -0.35 || (z > 0.2 && b < 0.42)) continue; const l = 0.5 + 0.16 * Math.sin(i * 7.3); d.set(x * 1.05, b + 0.12, z).normalize(); q.setFromUnitVectors(up, d); k.add('t', G.cone(0.13, l, 7), new T.Matrix4().compose(new T.Vector3(d.x, d.y, d.z).multiplyScalar(0.3 + l / 2).add(new T.Vector3(0, 0.07, -0.06)), q, one), '#ffffff', i % 2 ? { top: '#b9b2b0' } : {}); } return k.build({ t: V.M.matte }).children[0].geometry; })();
    const sootT = canvas(256, 256, g => { const blob = (x, y, r, k) => { const q = g.createRadialGradient(x, y, r * 0.35, x, y, r); q.addColorStop(0, `rgba(38,34,38,${k})`); q.addColorStop(1, 'rgba(38,34,38,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }; for (const [x, y, r, k] of [[46, 168, 40, 0.9], [70, 190, 30, 0.8], [206, 158, 34, 0.85], [188, 184, 24, 0.7], [150, 48, 40, 0.9], [118, 40, 28, 0.75], [132, 140, 20, 0.85], [30, 96, 26, 0.7], [232, 92, 24, 0.7], [92, 222, 28, 0.7]]) blob(x, y, r, k); g.strokeStyle = 'rgba(38,34,38,.75)'; g.lineWidth = 9; g.lineCap = 'round'; for (const [x, y] of [[176, 150], [192, 160], [52, 140]]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y - 12); g.stroke(); } }), sootM = A.map(() => basic({ map: sootT, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
    const smut = A.map((a, i) => { const m = new T.Mesh(a.fm.geometry, sootM[i]); m.renderOrder = -1; m.visible = false; a.bones[2].add(m); return m; }), afro = A.map(a => { const m = new T.Mesh(burstG, keep(V.toy({ roughness: 0.9, rim: 1.8, key: 'hnafro', color: a.pal[5].clone().lerp(ash, 0.12) }))); m.position.set(0, 0.27, 0); m.visible = false; a.bones[2].add(m); return m; }), dirty = (i, k) => { A[i].pal[0].copy(skin[i]).lerp(ash, k * 0.22); smut[i].visible = k > 0.01; sootM[i].opacity = k; }; for (const a of A) a.g.scale.setScalar(CS);
    const uchi = [0, 1].map(t => canvas(256, 256, g => { g.fillStyle = t ? '#ffffff' : '#ff3d28'; g.beginPath(); g.arc(128, 128, 126, 0, TAU); g.fill(); g.strokeStyle = t ? '#2f6fd8' : '#ffffff'; g.lineWidth = 12; g.stroke(); g.fillStyle = t ? '#2f6fd8' : '#ffffff'; g.font = FONT(150); g.fillText('祭', 128, 134); })), fanM = uchi.map(t => inst(new T.CircleGeometry(0.42, 30), basic({ map: t, side: T.DoubleSide, transparent: false, depthWrite: true, alphaTest: 0.5 }), 16)), fanH = inst(G.cyl(0.03, 0.03, 0.42, 8), toy({ color: '#e9c98a', roughness: 0.5, key: 'hnstick' }), 16);
    const bench = V.kit(k => { for (const t of [-1, 1]) { k.add('gloss', G.box(6, 1.16, 1.3, 0.08), mx(t * 3.65, 0.58, Z0 - 0.3), t < 0 ? RED : '#2456a6'); k.add('gloss', G.box(6.1, 0.1, 1.4, 0.04), mx(t * 3.65, 1.2, Z0 - 0.3), '#ffffff'); } }); bench.visible = false;
    const lamp = V.add(new T.PointLight('#ffffff', 0, 60, 1)); lamp.position.set(0, 9, Z0 + 5); let lampK = 0, flashT = 0, clock = 0, seen = 0, wasRes = false, sm = 0, hype = 0, rb = 0.2; const fake = []; V.light(0, Z0 + 1, Math.max(12, W / 2 + 2));

    const light = (x, c, k) => { RL[ri].set(x, k, 1.6, 0); RC[ri].set(c); ri = (ri + 1) % 6; lamp.color.set(c); lamp.position.x = x; lampK = Math.max(lampK, k); };
    const blow = (x, y, t, fin, got) => { boom(x, y, Z0 - 0.3, TC[t], GOLD, fin ? 3.7 : got ? 2.9 : 2.3, { big: fin, s: fin ? 0.72 : 0.64, life: fin ? 1.5 : 1.2 }); rings.push([x, y, fin ? BRF : BR, clock, t]); light(x, TC[t], fin ? 1.5 : 1); if (clock - flashT > 0.45) { flashT = clock; V.stage.flash(N > 4 ? 0.012 : 0.02, t ? [0.75, 0.86, 1] : [1, 0.75, 0.66]); } }, rings = []; // 畫面微亮：隔 0.45 秒以上才閃一次，而且很淡，不會一直閃
    const fxs = (e, st) => {
      const t = e.i >= 0 ? ps[e.i].team : 0;
      if (e.k === 'shot') { const s = Math.sin(e.o), c = Math.cos(e.o); V.fx.pop(e.x + s * 0.4, e.y + 0.3, Z0 + 0.2, '#ffd27a', 9, { v: 3.4 * CS * 0.6, up: 3 * c, s: 0.09 * CS * 0.6 }); V.fx.dust(e.x, e.y, Z0 + 0.1, 4, { c: '#c9c3d8', s: 0.2 * CS, up: 1.6 }); }
      else if (e.k === 'boom') { blow(e.x, e.y, t, st.pic?.fin, e.o); hype = Math.max(hype, 0.25); }
      else if (e.k === 'lit') { for (let i = 0; i < 1; i++) V.fx.pop(e.x, e.y, Z0 + 0.4, t ? '#dcebff' : '#ff8a70', 12, { v: 4.6, s: 0.1, up: 0.5 }); }
      else if (e.k === 'dud') { const y = MY; V.fx.dust(e.x, y, Z0 + 0.5, 20, { c: '#2b2630', s: 0.42 * CS, v: 1.7 * CS, up: 2.4 }); V.fx.dust(e.x - 0.6 * CS, 1.2 * CS, Z0 + 0.8, 12, { c: '#3a343f', s: 0.36 * CS, v: 1.2 * CS, up: 1.6 }); V.fx.pop(e.x, y, Z0 + 0.4, '#ff8a2a', 26, { v: 7, up: 3, s: 0.15 }); light(e.x, '#ff7a30', 1.6); V.dir.shake(N > 8 ? 0.25 : 0.4); hype = Math.max(hype, 0.8); }
      else if (e.k === 'done') { tamaT = 0; hype = 2; light(0, e.o < 0 ? GOLD : TC[e.o], 1.6); flashT = clock; V.stage.flash(0.05, e.o === 0 ? [1, 0.72, 0.62] : e.o === 1 ? [0.78, 0.88, 1] : [1, 0.92, 0.7]); const q = st.pic; if (q) for (const s of q.s) if (s.o >= 0) V.fx.pop(s.x, s.y, Z0 + 0.3, GOLD, 5, { v: 3, s: 0.09 }); if (q?.fin) { for (let i = 0; i < 7; i++) fake.push({ x: (i - 3) * 6, y: 11 + (i % 2) * 6, at: clock + 0.1 + i * 0.13, t: e.o < 0 ? i % 2 : e.o }); V.dir.shake(0.4); } }
      else if (e.k === 'pic' && e.o) { V.dir.shake(0.3); hype = 2; }
    };
    const FX = [0.86, 0.95, 0.8, 0.6, 0.74, 0.46, 0.5, 0.36, 0.22, 0.26, 0.1, 0.36], fuseAt = (i, u, out) => { const n = FX.length / 2 - 1, k = Math.min(n - 1e-4, Math.max(0, u) * n), j = Math.floor(k), f = k - j, q = f * f * (3 - 2 * f); out.x = x0[i] + (U.lerp(FX[j * 2], FX[j * 2 + 2], f) - 0) * 0.92 * CS; out.y = U.lerp(FX[j * 2 + 1], FX[j * 2 + 3], q) * CS * 0.92; return out; }, fp = { x: 0, y: 0 }; // 引線：從外面繞一圈接到筒子

    return {
      names: true, nameUp: p => 0.16 + 0.5 * Math.min(1, afro[p.i].scale.x * (afro[p.i].visible ? 1 : 0)),
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, on = dt > 0 && live; clock += dt; uT.value = clock; const cam = V.stage.views[0].cam; uH.value = V.stage.pipe.h * cam.projectionMatrix.elements[5] * 0.5; hype = Math.max(0, hype - dt); tamaT += dt; for (const m of ALL) m.count = 0; dn = 0; Q.identity(); let tick = false; if (dt > 0 && (sm -= dt) <= 0) { sm = 0.09; tick = true; }
        if (res && !wasRes) { wasRes = true; V.light(0, Z0 + 0.6, 9); bench.visible = Math.max(team[0].length, team[1].length) > 4; rig.visible = false; for (const a of A) a.g.scale.setScalar(1.3); }
        for (const e of st.ev) if (e.id > seen) { seen = e.id; if (on) fxs(e, st); }
        const pic = st.pic || demo;

        // ── 天上：線稿、星星 ──
        if (!res) {
          const q = pic, dn2 = q.done ? U.sat(1 - (q.dt - 0.9) / 0.4) : 0, f = q.done ? dn2 : U.sat(q.t / 0.5), lc = q.done ? (q.win < 0 ? '#ffd76a' : TC[q.win]) : '#6f8fe8', lk = q.done ? 1.7 * f * (0.8 + 0.2 * Math.sin(q.dt * 26)) : 0.42 * f, th = q.done ? 0.3 : 0.1; if (f > 0.01) { let j = 0; const L = segOf(q), show = q.done ? L.length * U.sat(q.dt / 0.28) : L.length * U.sat(q.t / 0.7); for (const [x, y, l, a] of L) { if (j++ > show) break; rotZ(a); put(seg, x, y, Z0 - 0.5, S.set(l, th, 1), lc, lk); } Q.identity(); }
          q.s.forEach((s, j) => {
            const age = q.t - s.at, tw = Math.sin(clock * 5 + j * 2.1), big = q.fin ? 1.12 : 1; if (age <= 0) { dot(s.x, s.y, Z0, 0.7, '#8fa8ff', 0.5 * f); return; }
            if (s.o < 0) { const k = (0.86 + 0.09 * tw) * U.back(U.sat(age / 0.35)) * big * f; if (q.done) { dot(s.x, s.y, Z0, 0.8, '#8fa8ff', 0.6 * f); return; } rotZ(0.12 * Math.sin(clock * 1.7 + j)); put(starB, s.x, s.y, Z0, k * 1.22, '#8a5c08', 1); put(starF, s.x, s.y, Z0 + 0.02, k * 0.94, '#ffe27a', 1.05 + 0.25 * tw); dot(s.x, s.y, Z0 - 0.1, 4.2 * k, '#ffc94a', 0.2 + 0.08 * tw); Q.identity(); return; }
            const g = st.pic ? st.t - s.lt : clock - s.lt, k = (1.02 + 0.55 * Math.exp(-g * 5) + (q.done ? 0.16 * Math.abs(Math.sin(q.dt * 9)) : 0)) * big * Math.min(1, f * 1.5); rotZ(g < 0.5 ? (0.5 - g) * 6 : 0); put(starB, s.x, s.y, Z0, k * 1.24, s.o ? '#2f7bff' : '#ffffff', 1.1); put(starF, s.x, s.y, Z0 + 0.02, k * 0.93, s.o ? '#e4f1ff' : '#ff1a0a', s.o ? 1 : 0.92); dot(s.x, s.y, Z0 - 0.1, 4.6 * k, TC[s.o], s.o ? 0.26 : 0.3); Q.identity();
          });
          for (let j = rings.length - 1; j >= 0; j--) { const [x, y, R, t0, t] = rings[j], u = (clock - t0) / 0.32; if (u >= 1) { rings.splice(j, 1); continue; } put(ringB, x, y, Z0 + 0.1, R * (0.55 + 0.45 * U.easeOut(u)), AIMC[t], 1.8 * (1 - u)); } // 炸開那一下的範圍圈
          for (const b of [...st.b, ...(rest ? shells : [])]) { const t = ps[b.i].team, dx = b.x1 - b.x0, dy = b.y1 - b.y0; for (let j = 0; j < 15; j++) { const s = b.t - j * 0.028; if (s < 0) break; const u = Math.min(1, s / b.T), q = Math.sin(j * 7.3 + b.id * 3 + clock * 40) * 0.11 * Math.min(1, j / 3); dot(b.x0 + dx * u + q, b.y0 + dy * u - j * j * 0.006, Z0 + 0.1, j ? 0.62 - j * 0.028 : 1.25, j ? (j % 3 ? '#ffb44a' : TC[t]) : '#fff3d0', j ? 1.5 * (1 - j / 16) : 2); } }
        }
        // 練習：放開手也射一發給他看（規則還沒在跑，這裡自己演）
        if (rest) { ps.forEach((p, i) => { const o = O[i], an = p.an; if (an.b & 1) { o.on = 1; o.ax = an.x; o.ay = an.y; } else if (o.on) { o.on = 0; const l = Math.hypot(o.ax, o.ay); if (l >= PMIN) { const q = aim(i, o.ax, o.ay, l); shells.push({ id: i, i, t: 0, T: 0.7 + 0.4 * l, x0: x0[i], y0: MY, x1: q.x, y1: q.y }); fxs({ k: 'shot', x: x0[i], y: MY, i, o: q.a }, st); } } }); for (const s of demo.s) if (s.o >= 0 && clock - s.lt > 1.6) s.o = -1; for (let j = shells.length - 1; j >= 0; j--) { const b = shells[j]; b.t += dt; if (b.t >= b.T) { shells.splice(j, 1); let got = 0; for (const s of demo.s) if (Math.hypot(s.x - b.x1, s.y - b.y1) <= BR) { s.o = ps[b.i].team; s.lt = clock; got++; } blow(b.x1, b.y1, ps[b.i].team, 0, got); } } }

        // ── 人和筒子 ──
        ps.forEach((p, i) => {
          const a = A[i], o = O[i], t = p.team, an = p.an, x = x0[i], ba = live ? st.ba[i] : 99, bk = live ? st.bk[i] : 0, hd = live ? st.hd[i] : 0, sw = live ? st.sw[i] : 9, mt = live ? st.mt[i] : 9, md = st.md[i]; a.update(dt); let l = !res && !st.end && !bk && an.b & 1 ? Math.min(1, Math.hypot(an.x, an.y)) : 0; if (l < PMIN) l = 0;
          let soot = ba < DUD ? 1 : ba < DUD + 0.9 ? 1 - (ba - DUD) / 0.9 : 0, hair = ba < AFRO ? U.back(U.sat((ba - 0.08) / 0.3)) * (1 - U.smooth(AFRO - 0.7, AFRO, ba)) : 0;
          if (res) { // 結果：轉過來排好。贏的拿團扇歡呼，輸的頂著爆炸頭
            const j = team[t].indexOf(p), n = team[t].length, win = info.win < 0 || info.win === t, r = j >= 4 ? 1 : 0, m = r ? n - 4 : Math.min(4, n), k = r ? j - 4 : j; a.at((t ? 1 : -1) * (0.95 + k * Math.min(1.45, 5 / m) + (n < 3 ? 0.5 : 0) + r * 0.6), r ? 1.25 : 0, Z0 + (r ? -0.3 : 1.15), 0); a.face = win ? V.FACE.happy : (a.t * 0.9 + i) % 1 < 0.14 ? V.FACE.blink : V.FACE.shock; soot = win ? 0 : 1; hair = win ? 0 : n > 4 ? 0.72 : 0.9;
            if (win) { const lo = n > 4 && !r ? 1 : 0, fs = lo ? 0.72 : 1; a.idle(0.3).j(6, lo ? -1.5 : -2.75, 0, (lo ? -0.75 : -0.3) + Math.sin(a.t * 9 + i) * 0.28).j(7, -0.15).j(3, -2.6 - Math.sin(a.t * 9 + i) * 0.25, 0, 0.4).r(0, Math.abs(Math.sin(a.t * 6 + i)) * 0.16, 0); a.kk = 24; a.apply(dt); a.g.updateMatrixWorld(true); a.hand(-1, w); rotZ(Math.sin(a.t * 9 + i) * 0.3 + 0.15); put(fanH, w.x, w.y + 0.14 * fs, w.z + 0.02, 1.2 * fs); put(fanM[t], w.x - 0.1, w.y + 0.72 * fs, w.z + 0.06, 1.15 * fs); Q.identity(); } else { a.slump().j(2, -0.62).j(1, -0.15); a.apply(dt); if (tick && Math.random() < 0.25) V.fx.dust(a.g.position.x, a.g.position.y + 2.7, a.g.position.z - 0.1, 1, { c: '#5a5262', s: 0.2, up: 1.2, v: 0.2 }); }
            dirty(i, soot); afro[i].visible = hair > 0.02; afro[i].scale.setScalar(Math.max(0.01, hair)); return;
          }
          const q = l ? aim(i, an.x, an.y, l) : null, want = st.q[i] && live ? st.q[i].a : q ? q.a : sw < 0.4 ? o.a : 0; o.a = U.damp(o.a, want, q ? 26 : 9, dt); let ry = Math.PI, y = 0, X = x - 0.66 * CS; const shake = hd > WARN ? (hd - WARN) * Math.sin(clock * 55 + i) : 0;
          if (bk > 0) { // 爆炸頭：轉過來給大家看，兩顆白眼睛眨啊眨，吐一口煙
            ry = 0; if (ba < 0.35) { a.shock(); a.face = V.FACE.shock; y = Math.sin((ba / 0.35) * Math.PI) * 0.3 * CS; } else { const s = Math.sin(ba * 5) * 0.05; a.z().j(3, 0, 0, 0.55 + s).j(6, 0, 0, -0.55 - s).j(4, -0.25).j(7, -0.25).j(9, 0, 0, 0.12).j(12, 0, 0, -0.12).j(2, -0.05, 0, Math.sin(ba * 6) * 0.13).j(1, 0.03); a.kk = 14; a.face = (ba * 2.6) % 1 < 0.22 ? V.FACE.blink : V.FACE.shock; } if (on && tick && ba > 0.75 && ba < 1.25) V.fx.dust(X + 0.1, 1.08 * CS, Z0 + 0.15 + 0.5 * CS, 2, { c: '#8d8798', s: 0.13 * CS, up: 0.5, v: 0.5, vx: 0.8 });
          } else if (ba < DUD + 0.55) { ry = 0.6; a.idle(0.2).j(2, 0, Math.sin(ba * 42) * 0.75, 0).j(3, -0.4, 0, 0.3).j(6, -0.4, 0, -0.3); a.kk = 40; a.face = V.FACE.effort; } // 甩甩頭
          else if (q) { ry = Math.PI - 0.55 - q.a * 0.35; a.squat(0.35 + 0.3 * l).j(3, -1.55, 0, -0.1).j(6, -1.55, 0, 0.35).j(4, 0.25).j(7, 0.25).j(2, -0.42).r(0, 0, 0, 0, shake * 0.1, shake * 0.07); a.kk = 24; a.face = hd > WARN ? V.FACE.shock : V.FACE.focus; } // 扶著筒子瞄
          else if (sw < 0.42) { a.squat(0.55).j(3, -2.6, 0, 0.7).j(6, -2.6, 0, -0.7).j(4, -2).j(7, -2).j(2, 0.1); a.kk = 34; a.face = V.FACE.effort; ry = Math.PI + 0.35; } // 射出去的瞬間摀耳朵
          else if (md === 3 && mt < 1.1) { const c = mt * 15, k = Math.max(0, Math.sin(c)), m = Math.max(0, -Math.sin(c)); ry = 0.35; a.z().j(3, 0.25, 0, 0.5).j(6, 0.25, 0, -0.5).j(4, -1.3).j(7, -1.3).j(9, -1.15 * k).j(10, 1.5 * k).j(12, -1.15 * m).j(13, 1.5 * m).j(1, 0.12, Math.sin(c) * 0.12).j(2, 0.05, 0, Math.sin(c) * 0.1).r(0, Math.abs(Math.sin(c)) * 0.08, 0); a.kk = 40; a.face = V.FACE.effort; if (on && tick) V.fx.dust(X, 0.05, Z0 + 0.5, 2, { c: '#c9b58a', s: 0.12 * CS }); } // 慢一步：氣得跺腳
          else if (md === 1 && mt < 0.75) { a.cheer(9); a.face = V.FACE.happy; ry = Math.PI + Math.sin(mt * 8) * 0.4; y = Math.abs(Math.sin(mt * 8.4)) * 0.22 * CS; }
          else if (rest) { a.idle(0.8); a.face = V.FACE.happy; ry = 0.15; if (mode === 'title' || !p.bot) ry = o.on ? Math.PI : 0.15; }
          else if (hype > 1 && st.pic?.done) { a.cheer(7); a.face = V.FACE.happy; } else { a.idle(0.6).j(2, -0.38).j(1, -0.08); a.face = V.FACE.idle; }
          o.ry = U.angDamp(o.ry, ry, 15, dt); const grow = bk > 0 ? U.back(U.sat(ba / 0.25)) * U.sat(bk / 0.2) * (N > 8 ? 0.42 : 0.3) : 0; a.g.scale.setScalar(CS * (1 + grow)); a.at(X, y, Z0 + 0.12 + grow, o.ry); dirty(i, soot); afro[i].visible = hair > 0.02; afro[i].scale.setScalar(Math.max(0.01, hair)); a.apply(dt); if (on && tick && hair > 0.5 && ba > 0.3 && Math.random() < 0.6) V.fx.dust(X, y + 2.05 * CS, Z0, 1, { c: '#6b6474', s: 0.15 * CS, up: 1.5, v: 0.25 });
          put(foot, X, 0.03, Z0 + 0.12, CS * (p.bot ? 0.95 : 1.15), t ? '#ffffff' : '#ff4a36', 1); if (t) put(foot, X, 0.034, Z0 + 0.12, CS * (p.bot ? 0.8 : 0.96), '#3f86ff');

          // 筒子：跟著瞄準轉；射出去往下一沉；快爆的時候變紅、脹起來
          const kick = sw < 0.3 ? Math.sin((sw / 0.3) * Math.PI) * 0.17 : 0, hot = hd > HOLD - 0.5 ? 0.5 + 0.5 * Math.sin(clock * 42) : 0, fat = 1 + (hd > WARN ? (hd - WARN) * 0.16 : 0) + (sw < 0.12 ? 0.12 : 0) + shake * 0.05, py = 0.6 * CS - kick * CS, ca = Math.cos(o.a), sa = Math.sin(o.a); rotZ(-o.a); C1.set(ba < 1.6 ? '#4a4038' : '#c3d15e').lerp(C2.set('#ff2a12'), hot); const at = h => [x + sa * h * CS - sa * kick * 0, py + ca * h * CS];
          put(tube, x, py, Z0, S.set(CS * fat, CS * (2 - fat) * 0.5 + CS * 0.5, CS * fat), C1); const [ux, uy] = at(0.21), [mxx, my] = at(0.305), [lx, ly] = at(-0.4); put(tband, ux, uy, Z0, S.set(CS * fat, CS * 1.05, CS * fat), t ? '#f4f8ff' : '#ff3322'); put(tband, lx, ly, Z0, S.set(CS * fat, CS, CS * fat), t ? '#3f86ff' : '#ff3322'); put(hole, mxx, my, Z0, CS * fat); Q.identity();
          if (sw < 0.12) dot(mxx + sa * 0.3, my + ca * 0.4, Z0 + 0.3, 2.6 * CS * (1 - sw / 0.14), '#ffb850', 1.6);
          // 引線：平常整條，拉著的時候從外面往筒子燒
          const burn = U.sat(hd / HOLD); if (ba > 1.6) for (let j = 0; j < 12; j++) { const u = (j + 0.5) / 12; if (u < burn) continue; fuseAt(i, u, fp); put(bead, fp.x, fp.y, Z0 + 0.42 * CS * 0.6, CS * (p.bot ? 0.85 : 1), hot > 0.5 ? '#ff6a50' : '#fff2cf'); }
          if (hd > 0.03) { fuseAt(i, burn, fp); const k = p.bot ? 0.75 : 1.1, z = Z0 + 0.32 * CS; dot(fp.x, fp.y, z, (1 + 0.25 * Math.sin(clock * 60 + i)) * 0.62 * CS * k, hd > HOLD - 0.5 ? '#ff4a20' : '#ffc050', 2.2); for (let j = 0; j < 6; j++) { const u = (clock * 4 + j * 0.37 + i * 0.2) % 1, h = j * 2.4 + Math.floor(clock * 4 + j * 0.37) * 1.7; dot(fp.x + Math.cos(h) * u * 0.42 * CS, fp.y + Math.sin(h) * u * 0.42 * CS - u * u * 0.14 * CS, z, 0.17 * CS * k * (1 - u * 0.6), '#ffe08a', 2 * (1 - u)); } }

          // 瞄準線：虛線＋爆炸範圍的圈。圈在哪就炸在哪
          const lab = tag[i]; if (lab) lab.visible = false; const qd = live && st.q[i] && !l ? aim(i, Math.sin(st.q[i].a), Math.cos(st.q[i].a), st.q[i].p) : null, g = q || qd; if (!g) return; const R = pic.R, me = !p.bot, col = hd > HOLD - 0.5 && hot > 0.5 ? '#ff2a12' : AIMC[t], gx = g.x - x, gy = g.y - MY, L = Math.hypot(gx, gy), step = me ? 0.62 : 0.8, n = Math.floor((L - R - 0.5) / step);
          for (let j = 1; j <= n; j++) { const u = (0.5 + j * step - ((clock * 1.6) % 1) * step) / L; dot(x + gx * u, MY + gy * u, Z0 + 0.2, me ? 0.46 : 0.26, col, me ? 1.5 : 0.8); }
          if (me) { const k = 1 + 0.02 * Math.sin(clock * 9); put(ringH, g.x, g.y, Z0 + 0.3, R * 1.03 * k, '#ffffff'); put(ringH, g.x, g.y, Z0 + 0.32, R * 0.98 * k, col, 1.1); dot(g.x, g.y, Z0 + 0.3, 0.6, '#ffffff', 1.4); if (lab) { lab.visible = true; lab.position.set(g.x, g.y + (g.y > 18.5 ? -R - 0.8 : R + 0.8), Z0 + 0.4); } } else put(ringB, g.x, g.y, Z0 + 0.2, R, col, 0.9);
        });

        // ── 結果：背後放贏的那一隊顏色的大煙火；壓軸完成的齊放 ──
        if (res && dt > 0 && (rb -= dt) <= 0) { rb = 0.42 + Math.random() * 0.35; const t = info.win < 0 ? Math.floor(Math.random() * 2) : info.win, x = (Math.random() - 0.5) * 17, y = 5.6 + Math.random() * 3.6; boom(x, y, Z0 - 9, TC[t], GOLD, 3.1 + Math.random() * 1.2, { big: 1, life: 1.9, s: 0.42, k: 0.9, e: 0.95 }); light(x, TC[t], 1.2); }
        for (let j = fake.length - 1; j >= 0; j--) if (clock >= fake[j].at) { const f = fake[j]; fake.splice(j, 1); if (!res) { boom(f.x, f.y, Z0 - 2, TC[f.t], GOLD, 4.6, { big: 1, life: 1.8, s: 0.75, k: 0.8 }); light(f.x, TC[f.t], 1.5); } }
        for (let j = 0; j < 6; j++) RL[j].y *= Math.exp(-dt * 2.6); lampK *= Math.exp(-dt * 4.5); lamp.intensity = lampK * 26;

        // ── 河上和岸邊 ──
        for (const b of boats) { const s = 26, x = ((((b.x + clock * b.sp + s) % (2 * s)) + 2 * s) % (2 * s)) - s; b.g.position.set(x, -1.05 + Math.sin(clock * 1.1 + b.j) * 0.07, b.z); b.g.rotation.y = b.sp < 0 ? Math.PI : 0; b.g.rotation.z = Math.sin(clock * 0.9 + b.j * 2) * 0.012; RL[6 + b.j].set((x * DIST) / (DIST + Z0 - b.z), 0.42, 2.9, 0); RC[6 + b.j].set('#ff9a3a'); }
        for (const [x, y, k] of LAN) { const s = Math.sin(clock * 1.3 + x) * 0.07; rotZ(s); put(lan[k], x + s * 0.6, y - 0.75, Z0 - 0.85, 1); put(cap, x + s * 0.2, y - 0.03, Z0 - 0.85, 1); put(cap, x + s, y - 1.47, Z0 - 0.85, 1); dot(x + s * 0.6, y - 0.75, Z0 - 0.7, 3, k ? '#ffb45a' : '#ff5a30', 0.22); } Q.identity(); nob.rotation.y = Math.sin(clock * 1.6) * 0.13;
        const ex = hype > 1 || (st.end && live) ? 1 : 0; if (!res) FANS.forEach(([x, z, r], j) => { const b = ex * Math.abs(Math.sin(clock * (6 + r * 3) + j)) * 0.16, c = ['#2c3a78', '#4a2b5e', '#283f66', '#5a2f44', '#26505a'][Math.floor(r * 37) % 5], y = -0.62 + b; put(fb, x, y + 0.3, z, S.set(1, 1, 0.8), c); put(fh, x + 0.03, y + 1.02, z, 1, r > 0.75 ? '#4a372e' : '#241c26'); if (r > 0.55) { rotZ((r > 0.8 ? 1 : -1) * (ex ? 0.25 : 1.1) + Math.sin(clock * (ex ? 9 : 2.4) + j) * 0.2); const u = r > 0.8 ? 1 : -1; put(fa, x - u * 0.42, y + (ex ? 1 : 0.62), z, 1, '#7d5a56'); if (r > 0.7) put(fu, x - u * (ex ? 0.52 : 0.85), y + (ex ? 1.62 : 0.92), z + 0.05, 1, r > 0.85 ? '#c9483a' : '#8fb0e0'); Q.identity(); } });
        const tu = tamaT < 0.18 ? U.back(tamaT / 0.18) : tamaT < 1.05 ? 1 : 1 - U.sat((tamaT - 1.05) / 0.18); tama.visible = live && tu > 0.01 && tamaT < 1.3; if (tama.visible) { tama.position.set(XS - 0.2, -3.2 + 8 * tu, Z0 + 2); tama.rotation.z = Math.sin(clock * 16) * 0.05; }

        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } dg.setDrawRange(0, dn); for (const q of dat) { q.clearUpdateRanges(); q.addUpdateRange(0, dn * q.itemSize); q.needsUpdate = true; } dp.visible = dn > 0; V.world.excite = rest ? 0.15 : res ? 0.95 : hype > 0.6 ? 0.95 : st.pic?.fin ? 0.8 : 0.4;
      },
      cam(st, mode) { // 固定機位，正對那個平面
        if (mode === 'result') { const k = Math.max(team[0].length, team[1].length), d = k > 4 ? 12 : k > 2 ? 11 : 10; V.lens(d, 40, 0.08); return V.shot([0, 2.9, Z0 + 1 + d], [0, 2.35, Z0], 41); }
        V.lens(DIST, 90, 0.02); return V.shot([0, CY, Z0 + DIST], [0, CY, Z0], FOV);
      },
      end() { V.world.g.visible = hidden; for (const j of junk) j.dispose(); burstG.dispose(); },
    };
  },
};
