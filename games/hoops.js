// 三分球：全隊站在三分線外一起投，手指往後拉再放開就出手。籃下有一隻汽車行門口那種亂甩的充氣人，挺著的時候會把球拍飛。
// 街機邏輯：只有「拉」一個動作；方向會自動對準，要抓的是力道和時機（球飛到的時候充氣人要剛好軟著）；
// 碰到框的球會繞圈吊胃口；每五顆的最後一顆是花球（2 分）；連進三球會著火（每球多 1 分）；時間到還在空中的球照算（壓哨球）。
// 座標：兩個籃框左右並排、都面向鏡頭；選手站在自己籃框前面的弧線上，背對鏡頭往畫面上方投。
const SECS = 60, HZ = -5, RAD = 5.2, FY = 0.27, H = 3.08, RR = 0.5, BR = 0.27;              /* 總秒數；籃框的 z；三分線半徑；地板高度；籃框高度；籃框半徑；球半徑 */
const D0 = 2.2, D1 = 5.5, LOCK = 12, LOCKH = 26, SWISH = 0.38, RIM = 0.7, JIT = 0.1, GR = 14;           /* 落點距離 = D0 + D1 × 力道；差幾度以內自動對準（電腦、真人）；空心、碰框的範圍；每球的隨機偏差；重力 */
const GAP = 0.5, STUN = 1, SHIFT = 12, RUN = 0.6, FIRE = 3, LATE = 1.4;                              /* 出手間隔；被蓋火鍋後愣住幾秒；幾秒換一次位置；跑多久；連進幾球著火；時間到之後最多再等幾秒，框上的球一定要有結果 */
const MZ = 0.9, REACH = 1, UP = [1.3, 1.6], DN = [1.6, 1.2], WILD = 15, RISE = 0.1;         /* 充氣人在籃框前幾公尺、左右擋多寬；挺著幾秒、軟著幾秒（平常、最後 WILD 秒）；彈起來多久之後才擋得到 */
const BACK = 0.78, CZ = 0.95, HX = k => (k <= 2 ? 4.4 : k <= 4 ? 5.2 : 5.5);               /* 籃板在籃框後面幾公尺；出手時球在肩膀前面多遠的比例；籃框離中線多遠（人少就靠近一點） */
const ARC = k => (k <= 2 ? [3, 42] : k <= 4 ? [5, 53] : [k, 60]);                          /* 幾個投籃點、左右各張開幾度 */
const FLY = 0, ONRIM = 1, NET = 2, LOOSE = 3;                                              /* 球的狀態：飛、在框上、掉進網子、沒人管了 */
const RAY = Math.PI / 180, SE = 0.47, CE = 0.88;                                           /* SE、CE：鏡頭俯角的正弦、餘弦（把「畫面上看起來的方向」換算回來用） */
export default {
  id: 'hoops', name: '三分球', tag: '往後拉投三分', mode: 'pull', late: true, secs: SECS, time: 'dusk', at: '18:40', place: { x: 0, z: 0, ry: 0 }, replay: false, open: true,
  how: '手指往後拉瞄準籃框，放開出手。等充氣人軟下去再投',
  awards: [['神射手', 'hpSwish', 6, n => `空心進 ${n} 球`], ['火球男孩獎', 'hpFire', 2, n => `著火 ${n} 次`], ['打鐵獎', 'hpBrick', 8, n => `打鐵 ${n} 次`], ['火鍋受害者獎', 'hpBlocked', 4, n => `被充氣人蓋了 ${n} 次`], ['壓哨英雄', 'hpBuzzer', 1, () => '投進壓哨球']],

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), idx = ps.map(p => team[p.team].indexOf(p));
    const hx = [-HX(KN), HX(KN)], [M, WIDE] = ARC(KN), ang = s => (M === 1 ? 0 : -WIDE + (2 * WIDE * s) / (M - 1)) * RAY, spot = (t, s) => [hx[t] + Math.sin(ang(s)) * RAD, HZ + Math.cos(ang(s)) * RAD];
    const slot0 = p => Math.floor(((idx[p.i] + 0.5) * M) / n[p.team]);
    // 選手：sl 站第幾個投籃點、x/z 位置、mv 還要跑幾秒（ox、oz 從哪裡跑）、cd 還要等幾秒才能投、sw 出手後幾秒、k 投了幾球、str 連進幾球、fire 著火中、sc 得分、in 投進幾球、sh 空心幾球、md 最近一球的結果（1 進 2 沒進 3 被蓋 4 麵包球）、mt 那是幾秒前、rm 自己的球還在框上滾、q 太早放開先記下來的那一球
    // 充氣人（一隊一隻）：mu 1 挺著 0 軟著、mc 這個狀態過了幾秒、ml 這個狀態共幾秒、hit 上次拍到球是幾秒前、hs 往哪邊拍、hn 拍了幾球
    // 球 b：{ id, i 誰投的, s 狀態, t 這個狀態幾秒, T 飛多久, x0 y0 z0 出手點, x1 z1 落點, vy, tb 幾秒後經過充氣人（-1 不會經過）, m 花球, f 火球, e 離框心多遠, k 框上的花樣, a 角度, sp 轉的方向, d 框上待幾秒, g 會不會進, x y z, vx vz, l 還剩幾秒消失 }
    // net：每個籃框 { t 上次進球幾秒前, c 1 空心 2 碰框進, burn 還燒幾秒 }；ev：給畫面放特效的事件
    const st = { t: 0, end: 0, pts: [0, 0], sl: ps.map(slot0), x: Z(), z: Z(), ox: Z(), oz: Z(), mv: Z(), cd: Z(), sw: Z(9), k: Z(), str: Z(), fire: Z(), sc: Z(), in: Z(), sh: Z(), md: Z(), mt: Z(9), rm: Z(), q: ps.map(() => null), rot: 0, mu: [0, 0], mc: [0, 0], ml: [DN[0], DN[0]], hit: [9, 9], hs: [1, 1], hn: [0, 0], b: [], net: [0, 1].map(() => ({ t: 9, c: 0, burn: 0 })), ev: [] };
    ps.forEach((p, i) => { [st.x[i], st.z[i]] = spot(p.team, st.sl[i]); }); { const f = rng() < 0.5 ? 1 : 0; st.mu[f] = 1; st.ml[f] = UP[0]; st.mc[1 - f] = 0.15; } // 兩隻充氣人錯開半拍，抽籤決定哪一隻先挺起來
    const log = { shot: 0, made: 0, swish: 0, block: 0, fire: 0, buzz: 0, air: 0, rim: 0, rimIn: 0 }; let bid = 0, eid = 0; // log：平衡測試用，畫面不讀
    const ev = (k, x, y, z, i = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, y, z, i, o }); if (st.ev.length > 40) st.ev.shift(); };
    const wild = () => (st.t > SECS - WILD ? 1 : 0), len = u => (u ? UP : DN)[wild()];
    const upAt = (t, ahead) => { let u = st.mu[t], c = st.mc[t] + ahead, l = st.ml[t]; while (c >= l) { c -= l; u ^= 1; l = len(u); } return u && c > RISE ? 1 : 0; }; // 過 ahead 秒之後充氣人會不會擋球

    // 瞄準：手指方向 (x, y) 和力道 → 落點。跟籃框方向差不多就自動對準。畫面上籃框看起來比實際高，照著畫面瞄也要算對準，所以容許範圍是「實際方向」到「畫面上看起來的方向」再各加 LOCK 度
    // 真人的方向以「面向籃框」為準：不管站在弧線的哪裡，手指直直往後拉就是對著籃框（照畫面方向算的話，站兩邊的人要斜著拉才對得準，每次換位置角度又不一樣）。拇指拉不直，所以真人的範圍放寬到 LOCKH 度
    const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
    const aim = (i, x, y, pw) => {
      const p = ps[i], dx = hx[p.team] - st.x[i], dz = HZ - st.z[i], d = Math.hypot(dx, dz) || 1, a0 = Math.atan2(dx, -dz), a = Math.atan2(x, y) + (p.bot ? 0 : a0), a1 = Math.atan2(dx, -dz * SE + (H - 1.2) * CE), q = wrap(a - a0), w = wrap(a1 - a0), lk = (p.bot ? LOCK : LOCKH) * RAY, on = q > Math.min(0, w) - lk && q < Math.max(0, w) + lk;
      const l = D0 + D1 * K.sat(pw), ux = on ? dx / d : Math.sin(a), uz = on ? dz / d : -Math.cos(a), T = 0.8 + 0.25 * K.sat(pw); return { on, ux, uz, l, T, x: st.x[i] + ux * l, z: st.z[i] + uz * l, e: Math.hypot(st.x[i] + ux * l - hx[p.team], st.z[i] + uz * l - HZ), d };
    };
    const from = i => [st.x[i], FY + 2.35, st.z[i]];
    const shoot = (p, x, y, pw) => {
      const i = p.i, A = aim(i, x, y, pw), [x0, y0, z0] = from(i), ja = rng() * 6.283, jr = rng() * JIT, x1 = A.x + Math.cos(ja) * jr, z1 = A.z + Math.sin(ja) * jr, L = Math.hypot(x1 - x0, z1 - z0) || 1;
      const u = K.sat((A.d - MZ) / L), side = Math.hypot(x0 + (x1 - x0) * u - hx[p.team] - ((x0 - hx[p.team]) / A.d) * MZ, z0 + (z1 - z0) * u - HZ - ((z0 - HZ) / A.d) * MZ), tb = L > A.d - MZ - 0.15 && side < REACH ? u * A.T : -1; // 球什麼時候經過充氣人
      st.b.push({ id: ++bid, i, s: FLY, t: 0, T: A.T, x0, y0, z0, x1, z1, vy: (H - y0 + 0.5 * GR * A.T * A.T) / A.T, tb, m: st.k[i] % 5 === 4 ? 1 : 0, f: st.fire[i], e: Math.hypot(x1 - hx[p.team], z1 - HZ), k: 0, a: 0, sp: 1, d: 0, g: 0, x: x0, y: y0, z: z0, vx: (x1 - x0) / A.T, vz: (z1 - z0) / A.T, l: 1.7 });
      st.k[i]++; st.cd[i] = GAP; st.sw[i] = 0; st.q[i] = null; st.md[i] = 0; log.shot++; env.sfx('throw'); ev('shot', x0, y0, z0, i); env.pads();
    };
    const lose = (b, md, text) => { const p = ps[b.i], i = b.i, was = st.fire[i]; st.str[i] = 0; st.fire[i] = 0; st.md[i] = md; st.mt[i] = 0; env.pop(p, text, 'bad'); if (md === 3) { st.cd[i] = Math.max(st.cd[i], STUN); env.note(p, 'hpBlocked'); env.fx(p, 'bad', '被蓋火鍋！'); log.block++; } else { env.note(p, 'hpBrick'); env.fx(p, 'bad', b.e > RIM ? (b.o ? '太大力' : '太小力') : '彈出來了'); } if (was) { env.sfx('fall'); ev('out', st.x[i], 2, st.z[i], i); env.pads(); } };
    const made = (b, clean) => { // 進球：花球 2 分、一般 1 分，著火再加 1 分
      const p = ps[b.i], i = b.i, t = p.team, hot = st.fire[i], v = (b.m ? 2 : 1) + (hot ? 1 : 0), late = st.t >= SECS; st.sc[i] += v; st.pts[t] += v; st.in[i]++; st.str[i]++; st.md[i] = 1; st.mt[i] = 0; log.made++; if (clean) { st.sh[i]++; log.swish++; env.note(p, 'hpSwish'); }
      const lit = !hot && st.str[i] >= FIRE; if (lit) { st.fire[i] = 1; log.fire++; env.note(p, 'hpFire'); env.sfx('boost'); ev('fire', st.x[i], 1.6, st.z[i], i); env.pads(); } if (late) { log.buzz++; env.note(p, 'hpBuzzer'); env.sfx('win'); }
      Object.assign(st.net[t], { t: 0, c: clean ? 1 : 2 }); if (hot || lit) st.net[t].burn = 2; env.sfx('swish'); if (!clean || b.m) env.sfx('ding');
      env.pop(p, late ? '壓哨球！' : lit ? '著火了！' : b.m ? `花球 +${v}` : hot ? `火球 +${v}` : clean ? '空心！' : '進了', late || lit ? 'big' : clean || v > 1 ? 'good' : ''); env.fx(p, 'good', late ? '壓哨球！' : lit ? '著火了！' : clean ? `空心！+${v}` : `進了！+${v}`); ev(late ? 'buzz' : 'in', hx[t], H, HZ, i, clean ? 1 : 0);
      Object.assign(b, { s: NET, t: 0, x0: b.x, z0: b.z, y0: b.y });
    };
    const board = (b, t) => { if (b.z > HZ - BACK + BR * 0.6 || b.z < HZ - BACK - 0.5 || b.vz >= 0 || Math.abs(b.x - hx[t]) > 1.35 || b.y < H - 0.25 || b.y > H + 1.75) return false; b.z = HZ - BACK + BR * 0.6; b.vz = Math.abs(b.vz) * 0.55 + 0.8; b.vx *= 0.7; env.sfx('bump'); ev('board', b.x, b.y, b.z, b.i); return true; }; // 打板
    const rimPath = b => { // 球在框上：繞圈，或是一下一下地彈
      const t = ps[b.i].team, u = K.sat(b.t / b.d), X = hx[t]; if (b.k === 0) { const a = b.a + b.sp * (b.t * 8.5 - b.t * b.t * 1.6), w = K.sat((u - 0.62) / 0.38), r = K.lerp(RR, b.g ? 0.1 : RR + 0.34, w * w); b.x = X + Math.cos(a) * r; b.z = HZ + Math.sin(a) * r; b.y = H + BR * 0.75 + 0.05 * Math.sin(b.t * 19) - (b.g ? w * w * 0.2 : 0); return; }
      const N = b.k + 1, h = Math.min(N - 1e-4, u * N), j = Math.floor(h), f = h - j, pt = q => (q >= N ? (b.g ? [0, 0] : [Math.cos(b.a + q * 2.5) * (RR + 0.4), Math.sin(b.a + q * 2.5) * (RR + 0.4)]) : [Math.cos(b.a + q * 2.5 * b.sp) * RR, Math.sin(b.a + q * 2.5 * b.sp) * RR]), A = pt(j), B = pt(j + 1);
      b.x = X + K.lerp(A[0], B[0], f); b.z = HZ + K.lerp(A[1], B[1], f); b.y = H + BR * 0.8 + 4 * f * (1 - f) * 0.95 * 0.62 ** j; if (j !== b.h) { b.h = j; if (j) { env.sfx('tick'); ev('rim', b.x, H, b.z, b.i); } }
    };
    const step = (b, dt) => {
      const p = ps[b.i], t = p.team, i = b.i; b.t += dt;
      if (b.s === FLY) {
        const u = b.t / b.T; b.x = K.lerp(b.x0, b.x1, u); b.z = K.lerp(b.z0, b.z1, u); b.y = b.y0 + b.vy * b.t - 0.5 * GR * b.t * b.t;
        if (b.tb >= 0 && b.t >= b.tb) { b.tb = -1; if (st.mu[t] && st.mc[t] > RISE) { const s = rng() < 0.5 ? -1 : 1; Object.assign(b, { s: LOOSE, l: 2, vx: s * (2.5 + rng() * 5), vy: 6.5 + rng() * 2.5, vz: 4 + rng() * 5 }); st.hit[t] = 0; st.hs[t] = s; st.hn[t]++; lose(b, 3, '火鍋！'); env.sfx('boing'); ev('block', b.x, b.y, b.z, i, s); return; } }
        if (b.e > RIM) { const vy = b.vy - GR * b.t; if (board(b, t)) { b.vy = Math.min(vy * 0.5, 1); b.s = LOOSE; b.o = 1; lose(b, 2, '打鐵'); return; } }
        if (u < 1) return; b.vy -= GR * b.T;
        if (b.e <= SWISH) return made(b, true);
        if (b.e <= RIM) { const left = SECS + LATE - st.t; b.s = ONRIM; b.t = 0; b.a = Math.atan2(b.z1 - HZ, b.x1 - hx[t]); b.sp = rng() < 0.5 ? 1 : -1; b.k = Math.floor(rng() * 3); b.d = Math.max(0.1, Math.min(0.6 + rng() * 0.8, left)); b.g = rng() < 0.5 ? 1 : 0; b.h = 0; log.rim++; env.sfx('bump'); ev('rim', b.x, H, b.z, i, 1); rimPath(b); return; }
        b.s = LOOSE; b.o = Math.hypot(b.x1 - b.x0, b.z1 - b.z0) > RAD ? 1 : 0; log.air++; lose(b, 4, '麵包球'); return;
      }
      if (b.s === ONRIM) { rimPath(b); st.rm[i] = 0.1; if (b.t < b.d) return; if (b.g) { log.rimIn++; made(b, false); return; } const a = Math.atan2(b.z - HZ, b.x - hx[t]); Object.assign(b, { s: LOOSE, vx: Math.cos(a) * 1.8, vz: Math.sin(a) * 1.8, vy: 1.6, l: 1.5 }); lose(b, 2, '打鐵'); env.sfx('bump'); return; }
      if (b.s === NET) { const u = K.sat(b.t / 0.3); b.x = K.lerp(b.x0, hx[t], K.sat(u * 2)); b.z = K.lerp(b.z0, HZ, K.sat(u * 2)); b.y = K.lerp(b.y0, H - 0.75, u * (0.5 + 0.5 * u)); if (u >= 1) Object.assign(b, { s: LOOSE, l: 0.9, vx: (rng() - 0.5) * 1.2, vz: 0.8 + rng() * 0.8, vy: -3 }); return; }
      b.vy -= GR * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.l -= dt; board(b, t); if (b.y < FY + BR && b.vy < 0) { b.y = FY + BR; b.vy = b.vy < -1.5 ? -b.vy * 0.62 : 0; b.vx *= 0.8; b.vz *= 0.8; }
    };
    const rotate = () => { st.rot++; for (const p of ps) { const i = p.i; st.ox[i] = st.x[i]; st.oz[i] = st.z[i]; st.sl[i] = (st.sl[i] + M - 1) % M; st.mv[i] = RUN; } env.sfx('whoosh'); env.pads(); }; // 從上面看是順時針：每個人往畫面左邊移一格，最左邊的人衝到最右邊

    // 電腦選手：s 技術值；look 會不會看充氣人；er 力道誤差；te 估時機的誤差
    const bt = ps.map(() => { const s = rng(); return { s, look: K.lerp(0.55, 0.97, s), er: K.lerp(0.155, 0.088, s), c: 0.2 + rng() * 0.8, a: 0, w: 0, x: 0, y: 0, p: 0, see: 0, te: 0 }; });
    return {
      st, log, bt, hx, M, spot, aim, from, upAt, get over() { return false; },
      hud() { const v = [0, 1].map(t => Math.min(99, Math.round(st.pts[t] / n[t]))), w = st.t - (SECS - WILD), o = { a: v[0], b: v[1], unit: '分', say: '', tone: '' }; return w > 0 && w < 2.2 ? { ...o, say: '充氣人暴走', tone: 'yel' } : o; },
      pad(p) { const i = p.i, o = { mode: 'pull', tone: 'go' }; return st.end ? { ...o, big: '停', tone: '', off: true, hint: '時間到，看球進不進' } : st.mv[i] > 0 ? { ...o, big: '跑', tone: '', hint: '換位置，力道不變' } : st.fire[i] ? { ...o, big: '火', tone: 'win', hint: st.k[i] % 5 === 4 ? '著火的花球！進了 3 分' : '著火了！每球多 1 分' } : st.k[i] % 5 === 4 ? { ...o, big: '花', hint: '花球！進了 2 分' } : { ...o, big: '投', hint: '往後拉瞄準籃框，放開出手' }; },
      input(p, e) { const i = p.i; if (e.k !== 'pull' || st.end) return; if (st.cd[i] > 0 || st.mv[i] > 0) { const a0 = Math.atan2(hx[p.team] - st.x[i], st.z[i] - HZ); st.q[i] = { a: aim(i, e.x, e.y, e.p).on ? 0 : wrap(Math.atan2(e.x, e.y) - (p.bot ? a0 : 0)), p: e.p }; return; } shoot(p, e.x, e.y, e.p); }, // 太早放開：記下「跟籃框差幾度」和力道，時間到自動出手
      bot(p, dt) {
        const i = p.i, b = bt[i], an = p.an; if (st.mv[i] > 0 || st.end) { an.b = an.x = an.y = 0; b.a = 0; b.c = Math.max(b.c, 0.1); return; }
        if (b.a <= 0) { an.b = 0; if ((b.c -= dt) > 0) return; const dx = hx[p.team] - st.x[i], dz = HZ - st.z[i], a = Math.atan2(dx, -dz) + (rng() < 0.05 - 0.03 * b.s ? (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.5) : 0); b.x = Math.sin(a); b.y = Math.cos(a); b.p = K.clamp((RAD - D0) / D1 + K.gauss(rng) * b.er, 0.1, 1); b.a = b.a0 = 0.3 + rng() * 0.4; b.see = rng() < b.look ? 1 : 0; b.te = K.gauss(rng) * 0.15 * (1.3 - b.s); b.w = 0; }
        if (b.a > 0.001) b.a = Math.max(0.001, b.a - dt); const u = b.a / b.a0, k = b.p * (1 - 0.7 * u * u); an.b = 1; an.x = b.x * k; an.y = b.y * k; if (b.a > 0.001) return; // 瞄準中：力道慢慢拉滿
        if (b.see && SECS - st.t > 0.35 && (b.w += dt) < 2.4) { const tb = ((RAD - MZ) / RAD) * (0.8 + 0.25 * b.p); if (upAt(p.team, Math.max(0, tb + b.te)) || upAt(p.team, Math.max(0, tb + b.te - 0.16)) || upAt(p.team, tb + b.te + 0.1)) return; } // 會看的人：算球到的時候充氣人在不在；快結束了就不等
        an.b = an.x = an.y = 0; b.a = 0; b.c = 0.4 + rng() * 0.8; this.input(p, { k: 'pull', x: b.x, y: b.y, p: b.p });
      },
      update(dt) {
        const t0 = st.t; st.t += dt; if (!st.end && st.t >= SECS - 1e-6) { st.end = 1; st.q.fill(null); env.sfx('buzzer'); ev('horn', 0, 3, HZ - 1); env.pads(); }
        if (!st.end && Math.floor(st.t / SHIFT) > st.rot) rotate(); if (t0 < SECS - WILD && st.t >= SECS - WILD) env.sfx('horn');
        for (const t of [0, 1]) { st.hit[t] += dt; st.mc[t] += dt; if (st.mc[t] >= st.ml[t]) { st.mc[t] -= st.ml[t]; st.mu[t] ^= 1; st.ml[t] = len(st.mu[t]); ev(st.mu[t] ? 'rise' : 'flop', hx[t], 0.2, HZ + MZ, -1, t); } const q = st.net[t]; q.t += dt; q.burn = Math.max(0, q.burn - dt); }
        for (const p of ps) {
          const i = p.i; st.sw[i] += dt; st.mt[i] += dt; st.rm[i] = Math.max(0, st.rm[i] - dt); st.cd[i] = Math.max(0, st.cd[i] - dt);
          if (st.mv[i] > 0) { st.mv[i] = Math.max(0, st.mv[i] - dt); const u = K.easeIO(1 - st.mv[i] / RUN), [x, z] = spot(p.team, st.sl[i]), far = Math.abs(x - st.ox[i]) > 3.4 ? Math.sin(u * Math.PI) * 1.5 : 0; st.x[i] = K.lerp(st.ox[i], x, u); st.z[i] = K.lerp(st.oz[i], z, u) + far + Math.sin(u * Math.PI) * 0.25; if (st.mv[i] <= 0) { st.x[i] = x; st.z[i] = z; env.pads(); } } // 跑最遠的人從大家後面繞過去
          const q = st.q[i]; if (q && !st.end && st.cd[i] <= 0 && st.mv[i] <= 0) { const a = (p.bot ? Math.atan2(hx[p.team] - st.x[i], st.z[i] - HZ) : 0) + q.a; shoot(p, Math.sin(a), Math.cos(a), q.p); }
        }
        for (const b of st.b) step(b, dt); if (st.b.some(b => b.s === LOOSE && b.l <= 0)) st.b = st.b.filter(b => b.s !== LOOSE || b.l > 0);
      },
      // 隊伍分數＝平均每人得分（人數不同也公平）。看板同分就比空心球佔出手的比例；兩隊都 0 分是平手
      score() { const v = [0, 1].map(t => Math.round(st.pts[t] / n[t])), r = [0, 1].map(t => team[t].reduce((s, p) => s + st.sh[p.i], 0) / Math.max(1, team[t].reduce((s, p) => s + st.k[p.i], 0))), tb = v[0] === v[1] && v[0] > 0 && Math.abs(r[0] - r[1]) > 1e-6; return { team: v.map((x, t) => x + (tb ? r[t] * 0.5 : 0)), show: v.map(x => String(Math.min(99, x))), unit: tb ? '同分，比誰投得準' : '分', eps: 1e-7, stat: new Map(ps.map((p, i) => [p, st.sc[i]])), statUnit: '分', statName: '投進' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, { hx, M: SLOTS, spot } = game, KN = Math.max(team[0].length, team[1].length, 1), CS = KN <= 2 ? 1.5 : KN <= 4 ? 1.38 : 1.2, HP = Math.PI / 2, TAU = Math.PI * 2, junk = [], keep = m => (junk.push(m), m), flat = g => g.rotateX(-HP);
    const v = new T.Vector3(), w = new T.Vector3(), w2 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), YUP = new T.Vector3(0, 1, 0);
    const RED = '#e2362a', BLUE = '#2456a6', TC = [RED, BLUE], TB = ['#ff5a45', '#4c93f5'], ORANGE = '#ff7a22', OUT = spot(1, SLOTS - 1)[0] - hx[1], X1 = hx[1] + OUT + (KN <= 2 ? 1.6 : 1.15), ZB = -7.3, ZF = 3.3, NUM = '"YDH Num", Anton, Impact, sans-serif'; // X1：球場半寬；ZB、ZF：球場後緣、前緣
    const basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, k, cast = false) => { const e = new T.InstancedMesh(g, m, k); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    const canvas = (a, b, fn) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d'), tex = keep(new T.CanvasTexture(c)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; const draw = (...q) => { g.clearRect(0, 0, a, b); g.textAlign = 'center'; g.textBaseline = 'middle'; fn(g, ...q); tex.needsUpdate = true; }; return [tex, draw]; };
    const plate = (a, b, x, y, z, tex, o = {}) => { const m = V.mesh(new T.PlaneGeometry(a, b), basic({ map: tex, ...o }), { cast: false }); m.receiveShadow = false; m.position.set(x, y, z); return m; };
    // 天黑了，球場是大燈打亮的：場地、道具和人的顏色都調亮，不然會糊成一片
    const lit = (o, k) => V.toy({ ...o, fs: `diffuseColor.rgb *= ${k.toFixed(2)};` }); for (const m of [V.M.matte, V.M.gloss, V.M.paint]) junk.push(m); V.M.matte = lit({ roughness: 0.78, key: 'hpma' }, 1.7); V.M.gloss = lit({ roughness: 0.32, key: 'hpgl' }, 1.7); V.M.wood = lit({ roughness: 0.55, key: 'hpwood', rim: 0.35 }, 2.9); V.M.paint = lit({ roughness: 0.85, key: 'hppaint', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }, 1.9); V.M.paint.userData.noCast = true;
    const rack = (t, s) => { const a = Math.asin(Math.max(-1, Math.min(1, (spot(t, s)[0] - hx[t]) / RAD))) + (t ? 1 : -1) * (SLOTS > 4 ? OUT_A / (SLOTS - 1) : 0.24), R = RAD + 0.12; return [hx[t] + Math.sin(a) * R, HZ + Math.cos(a) * R, a]; }, OUT_A = Math.asin(OUT / RAD); // 球架放在兩個人中間、對著籃框

    // ── 不會動的：木地板、三分線、禁區、籃架、記分檯、看台、燈柱 ──
    const line = (k, a, b, x, z, c = '#ffffff', y = 0.012) => k.add('paint', flat(new T.PlaneGeometry(a, b)), mx(x, FY + y, z), c);
    V.kit(k => {
      let r = 11; const rn = () => ((r = (r * 16807) % 2147483647) / 2147483647), WOOD = ['#d99a58', '#e3a965', '#cf8f4e', '#dda05e', '#e8b170'];
      k.add('matte', G.box(X1 * 2 + 0.5, FY, ZF - ZB + 0.5, 0.05), mx(0, FY / 2 - 0.004, (ZF + ZB) / 2), '#7a4526'); const m = Math.round((X1 * 2) / 0.42), a = (X1 * 2) / m; for (let i = 0; i < m; i++) { let z = ZB; while (z < ZF - 0.01) { const l = ZF - z < 3.4 ? ZF - z : 2 + rn() * 2; k.add('wood', flat(new T.PlaneGeometry(a - 0.014, l - 0.014)), mx(-X1 + (i + 0.5) * a, FY + 0.003, z + l / 2), WOOD[Math.floor(rn() * 5)]); z += l; } }
      line(k, 0.1, ZF - ZB, 0, (ZF + ZB) / 2); line(k, X1 * 2, 0.1, 0, ZB + 0.08); for (const s of [-1, 1]) line(k, 0.1, ZF - ZB, s * (X1 - 0.08), (ZF + ZB) / 2);
      for (const t of [0, 1]) {
        const x = hx[t], c = TC[t]; line(k, 2.7, 4.7, x, -4.9, c); for (const s of [-1, 1]) line(k, 0.09, 4.7, x + s * 1.35, -4.9, '#ffffff', 0.016); line(k, 2.79, 0.09, x, -2.55, '#ffffff', 0.016); k.add('paint', flat(new T.CircleGeometry(1.3, 40, Math.PI, Math.PI)), mx(x, FY + 0.012, -2.55), c); k.add('paint', flat(new T.RingGeometry(1.26, 1.35, 44, 1, Math.PI, Math.PI)), mx(x, FY + 0.016, -2.55), '#ffffff');
        const A = OUT_A + 0.16, R = RAD - 0.55; k.add('paint', flat(new T.RingGeometry(R - 0.07, R + 0.07, 72, 1, Math.PI * 1.5 - A, A * 2)), mx(x, FY + 0.018, HZ), '#ffffff'); for (const s of [-1, 1]) { const z = HZ + Math.cos(A) * R; line(k, 0.14, z - ZB, x + s * Math.sin(A) * R, (z + ZB) / 2, '#ffffff', 0.018); } // 三分線：弧線接直線
        k.add('gloss', G.box(1.15, 0.8, 1.1, 0.14), mx(x, FY + 0.4, HZ - 2.05), c); k.add('gloss', G.box(1.2, 0.12, 1.15, 0.05), mx(x, FY + 0.84, HZ - 2.05), '#ffffff'); k.add('metal', G.box(0.26, 2.9, 0.26, 0.05), mx(x, FY + 2.1, HZ - 1.98), '#56647a'); k.add('metal', G.box(0.2, 0.2, 1.25, 0.05), mx(x, H + 0.5, HZ - BACK - 0.6), '#56647a'); k.add('metal', G.cyl(0.05, 0.05, 1.35, 10), mx(x, H - 0.05, HZ - BACK - 0.58, 0.95), '#8a97a8'); // 籃架
        k.add('gloss', G.box(1, 0.42, 0.86, 0.12), mx(x, FY + 0.21, HZ + MZ), '#2b3242'); k.add('gloss', G.tor(0.36, 0.06, 10, 26), mx(x, FY + 0.43, HZ + MZ, HP), '#ffd23f'); for (let i = 0; i < 4; i++) k.add('gloss', G.box(0.07, 0.22, 0.03, 0.01), mx(x - 0.24 + i * 0.16, FY + 0.2, HZ + MZ + 0.43), '#8a97a8'); // 鼓風機：充氣人的腳
      }
      // 記分檯：兩個半場中間
      k.add('gloss', G.box(2.1, 0.78, 0.7, 0.08), mx(0, FY + 0.39, -6.45), '#22304d'); k.add('gloss', G.box(2.24, 0.1, 0.86, 0.04), mx(0, FY + 0.81, -6.45), '#ffffff'); for (const s of [-1, 1]) k.add('metal', G.cyl(0.08, 0.1, 3.1, 12), mx(s * 0.98, FY + 1.55, -7.6), '#56647a'); k.add('gloss', G.box(2.5, 1.5, 0.3, 0.1), mx(0, 3.05, -7.6), '#182238'); for (const y of [3.84, 2.26]) k.add('gloss', G.box(2.66, 0.12, 0.38, 0.05), mx(0, y, -7.6), '#ffd23f');
      // 看台三排、兩邊的燈柱
      for (let q = 0; q < 3; q++) { k.add('matte', G.box(X1 * 2 + 1.6, 0.5 + q * 0.62, 0.95, 0.04), mx(0, 0.25 + q * 0.31, -8.9 - q * 0.95), ['#39465e', '#323e55', '#2b364b'][q]); k.add('matte', G.box(X1 * 2 + 1.6, 0.09, 0.42, 0.03), mx(0, 0.55 + q * 0.62, -8.75 - q * 0.95), '#c98b4d'); }
      for (const s of [-1, 1]) { const x = s * (X1 + 0.35); k.add('metal', G.cyl(0.09, 0.13, 7, 12), mx(x, 3.5, -7.9), '#56647a'); k.at(mx(x - s * 0.3, 6.9, -7.8, 0.35, -s * 0.3), e => { e.add('gloss', G.box(1.7, 0.72, 0.26, 0.06), mx(), '#2b3242'); for (let i = 0; i < 6; i++) e.add('glow', new T.CircleGeometry(0.19, 18), mx(-0.54 + (i % 3) * 0.54, i < 3 ? 0.17 : -0.17, 0.14), '#fff6da'); }); }
      // 每個投籃點一架球（架子不動，球會一顆一顆少掉）
      for (const t of [0, 1]) for (let s = 0; s < SLOTS; s++) { const [x, z, a] = rack(t, s); k.at(mx(x, FY, z, 0, a), e => { for (const q of [-1, 1]) { e.add('metal', G.cyl(0.025, 0.025, 1.3, 8), mx(q * 0.1, 0.5, 0, HP), '#dfe6ee'); for (const h of [-0.6, 0.6]) e.add('metal', G.cyl(0.028, 0.034, 0.52, 8), mx(q * 0.12, 0.25, h), '#8a97a8'); } e.add('gloss', G.box(0.34, 0.09, 0.07, 0.03), mx(0, 0.48, 0.66), TC[t]); }); }
    });

    // 招牌：自己畫的貼圖
    let floorT;
    { const [t1, d1] = canvas(1024, 170, g => { g.fillStyle = RED; g.beginPath(); g.roundRect(6, 6, 1012, 158, 30); g.fill(); g.strokeStyle = '#ffd23f'; g.lineWidth = 12; g.stroke(); g.fillStyle = '#ffffff'; g.font = `400 118px ${NUM}`; g.fillText('3-POINT CONTEST', 512, 90, 940); }); d1(); const a = Math.min(5, hx[1] * 2 - 3); plate(a, a * 0.166, 0, 4.34, -7.42, t1);
      const [t2, d2] = canvas(1536, 160, g => { g.fillStyle = '#ffffff'; g.font = `400 140px ${NUM}`; g.fillText('3-POINT CONTEST', 768, 86, 1480); }); d2(); const f = floorT = plate(9.6, 1, 0, FY + 0.03, ZF - 0.85, t2, { polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, opacity: 0.85 }); f.rotation.x = -HP; f.visible = KN > 2;
      for (const t of [0, 1]) { const [tx, d] = canvas(560, 190, g => { g.fillStyle = TC[t]; g.beginPath(); g.roundRect(6, 6, 548, 178, 26); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.stroke(); g.fillStyle = '#ffffff'; g.font = `400 142px ${NUM}`; g.fillText(t ? 'GUEST' : 'HOME', 280, 102, 480); }); d(); const x = (t ? 1 : -1) * (hx[1] + 2.75); V.kit(k => { for (const s of [-1, 1]) k.add('metal', G.cyl(0.06, 0.07, 2.9, 10), mx(x + s * 0.85, 1.45, -7.5), '#56647a'); }); plate(2.2, 0.75, x, 2.75, -7.4, tx); } }
    const [clockT, clockD] = canvas(480, 270, (g, s, a, b, hot) => { g.fillStyle = '#0d1424'; g.fillRect(0, 0, 480, 270); g.font = `400 200px ${NUM}`; g.fillStyle = hot ? '#ff4a35' : '#ffc832'; g.fillText(String(s), 240, 146); g.font = `400 92px ${NUM}`; g.fillStyle = '#ff7a68'; g.fillText(String(a), 66, 200); g.fillStyle = '#7fb4ff'; g.fillText(String(b), 414, 200); }); plate(2.3, 1.3, 0, 3.05, -7.43, clockT, { toneMapped: false }); let clockK = '';

    // ── 籃板、籃框、籃網（整組會被球撞得晃） ──
    const [netT, netD] = canvas(512, 256, g => { g.strokeStyle = '#ffffff'; g.lineWidth = 13; g.lineCap = 'round'; for (let i = -9; i < 18; i++) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(i * 64, 0); g.lineTo(i * 64 + s * 192, 256); g.stroke(); } for (const y of [6, 249]) { g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke(); } }); netD(); netT.wrapS = T.RepeatWrapping;
    const NS = 24, NR = 9, NL = 0.78, hoops = [0, 1].map(t => {
      const g = V.add(new T.Group()); g.position.set(hx[t], H, HZ - BACK); const kt = new V.Kit(3), fr = (a, b, x, y, z = 0, c = '#ffffff') => kt.add('gloss', G.box(a, b, 0.1, 0.03), mx(x, y, z), c); for (const s of [-1, 1]) { fr(2.6, 0.12, 0, 0.75 + s * 0.8); fr(0.12, 1.72, s * 1.28, 0.75); fr(0.09, 0.66, s * 0.46, 0.55, 0.02, TC[t]); } fr(1.0, 0.09, 0, 0.88, 0.02, TC[t]); fr(1.0, 0.09, 0, 0.22, 0.02, TC[t]);
      kt.add('gloss', G.tor(RR, 0.058, 12, 40), mx(0, 0, BACK, HP), '#ff5a14'); kt.add('gloss', G.box(0.34, 0.1, BACK - RR + 0.06, 0.03), mx(0, 0, (BACK - RR) / 2), '#ff5a14'); kt.add('gloss', G.box(0.5, 0.34, 0.1, 0.03), mx(0, 0.02, 0.06), '#ff5a14'); g.add(kt.build(V.M));
      const glass = new T.Mesh(new T.PlaneGeometry(2.5, 1.55), basic({ color: '#cfe6ff', opacity: 0.24, side: T.DoubleSide })); glass.position.set(0, 0.75, 0); g.add(glass); const led = new T.Mesh(new T.PlaneGeometry(2.8, 1.92), basic({ color: '#ff2a1a', opacity: 0, toneMapped: false })); led.position.set(0, 0.75, -0.07); g.add(led);
      const ng = new T.BufferGeometry(), nv = (NS + 1) * (NR + 1), pos = new Float32Array(nv * 3), uv = new Float32Array(nv * 2), ix = []; for (let j = 0; j <= NR; j++) for (let i = 0; i <= NS; i++) { const q = j * (NS + 1) + i; uv[q * 2] = i / NS; uv[q * 2 + 1] = 1 - j / NR; if (i < NS && j < NR) ix.push(q, q + NS + 1, q + 1, q + 1, q + NS + 1, q + NS + 2); } ng.setAttribute('position', new T.BufferAttribute(pos, 3)); ng.setAttribute('uv', new T.BufferAttribute(uv, 2)); ng.setIndex(ix);
      const nm = basic({ map: netT, side: T.DoubleSide, alphaTest: 0.25, transparent: false, depthWrite: true }), net = new T.Mesh(ng, nm); net.position.set(0, 0, BACK); net.frustumCulled = false; g.add(net); return { g, led, net, nm, pos, sh: 0, ph: t * 2 };
    });
    const setNet = (o, q, clean, clock) => { // 進球：網子先往下拉長、中間被球撐開，再彈回來；空心甩得比較大
      const pull = q < 1.2 ? Math.exp(-q * 3.4) * Math.cos(q * 13) * (clean ? 0.62 : 0.34) : 0, kick = q < 0.9 ? Math.sin(q * 15) * Math.exp(-q * 4.5) * (clean ? 0.3 : 0.12) : 0, by = q < 0.32 ? q / 0.32 : -1; let n = 0;
      for (let j = 0; j <= NR; j++) { const s = j / NR, bulge = by >= 0 ? 0.13 * Math.exp(-(((s - by) / 0.2) ** 2)) : 0, r = U.lerp(RR, 0.27, s ** 0.8) * (1 - 0.22 * Math.max(0, pull) * s) + bulge, sw = Math.sin(clock * 1.7 + o.ph) * 0.03 * s + kick * s * s; for (let i = 0; i <= NS; i++) { const a = (i / NS) * TAU; o.pos[n++] = Math.cos(a) * r + sw * 0.4; o.pos[n++] = -s * NL * (1 + pull) - 0.03; o.pos[n++] = Math.sin(a) * r + sw; } } o.net.geometry.attributes.position.needsUpdate = true; };

    // ── 充氣人：一根軟管子加兩隻手，每格重算中心線。挺著的時候從底下往上甩，軟掉就從腰折下去攤在地上 ──
    const tube = (n, seg, rad, mat) => { // 粗細可以變的軟管：c 中心線，at 每一節的右方向，fr 末端的右、上、前
      const c = Array.from({ length: n + 1 }, () => new T.Vector3()), at = c.map(() => new T.Vector3()), p = new Float32Array((n + 1) * (seg + 1) * 3), nn = new Float32Array(p.length), ix = [], g = new T.BufferGeometry(), d = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(); for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const q = i * (seg + 1) + j; ix.push(q, q + seg + 1, q + 1, q + 1, q + seg + 1, q + seg + 2); }
      g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(nn, 3)); g.setIndex(ix); const m = V.mesh(g, mat); m.frustumCulled = false; const fr = { r: new T.Vector3(), u: new T.Vector3(), f: new T.Vector3() };
      const build = (ref, k) => { a.copy(ref); for (let i = 0; i <= n; i++) { d.subVectors(c[Math.min(n, i + 1)], c[Math.max(0, i - 1)]).normalize(); a.addScaledVector(d, -a.dot(d)).normalize(); b.crossVectors(a, d); at[i].copy(a); const R = rad(i / n) * k; for (let j = 0; j <= seg; j++) { const h = (j / seg) * TAU, x = Math.cos(h), y = Math.sin(h), q = (i * (seg + 1) + j) * 3; nn[q] = a.x * x + b.x * y; nn[q + 1] = a.y * x + b.y * y; nn[q + 2] = a.z * x + b.z * y; p[q] = c[i].x + nn[q] * R; p[q + 1] = c[i].y + nn[q + 1] * R; p[q + 2] = c[i].z + nn[q + 2] * R; } } fr.r.copy(a); fr.u.copy(d); fr.f.copy(b); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; };
      return { m, c, at, fr, build };
    };
    const BL = 3.55, AL = 1.75, NB = 22, NA = 10, men = [0, 1].map(t => {
      const col = t ? '#b45cff' : '#3fe07a', mat = keep(V.toy({ vertexColors: false, color: col, roughness: 0.38, rim: 1.7, key: 'hpman', emissive: col, emissiveIntensity: 0.42 })), body = tube(NB, 18, s => (s > 0.93 ? 0.37 * Math.sqrt(Math.max(0, 1 - ((s - 0.93) / 0.07) ** 2)) : U.lerp(0.33, 0.37, U.smooth(0.6, 0.8, s)) * (0.96 + 0.04 * Math.sin(s * 34))), mat), arms = [-1, 1].map(() => tube(NA, 10, s => U.lerp(0.15, 0.1, s), mat));
      const face = V.add(new T.Group()), part = fn => { const k = new V.Kit(3); fn(k); const g = k.build(V.M); face.add(g); return g; };
      const wake = part(k => { for (const s of [-1, 1]) { k.add('gloss', G.ball(0.15, 18, 12), mx(s * 0.17, 0.1, 0.3, 0, 0, 0, 1, 1.25, 0.6), '#ffffff'); k.add('gloss', G.ball(0.07, 12, 8), mx(s * 0.15, 0.08, 0.385, 0, 0, 0, 1, 1.2, 0.5), '#17171f'); k.add('gloss', G.box(0.24, 0.06, 0.06, 0.02), mx(s * 0.18, 0.31, 0.33, 0, 0, s * 0.35), '#17171f'); } k.add('gloss', G.ball(0.2, 18, 12), mx(0, -0.24, 0.27, 0, 0, 0, 1.15, 0.85, 0.6), '#7d1f24'); k.add('gloss', G.box(0.3, 0.07, 0.06, 0.02), mx(0, -0.13, 0.385), '#ffffff'); });
      const limp = part(k => { for (const s of [-1, 1]) { k.add('gloss', G.ball(0.15, 18, 12), mx(s * 0.17, 0.08, 0.3, 0, 0, 0, 1, 1.1, 0.6), '#ffffff'); for (const q of [-1, 1]) k.add('gloss', G.box(0.2, 0.045, 0.04, 0.015), mx(s * 0.17, 0.08, 0.4, 0, 0, q * 0.785), '#17171f'); } k.add('gloss', G.box(0.34, 0.05, 0.05, 0.02), mx(0, -0.2, 0.36), '#7d1f24'); k.add('gloss', G.cap(0.075, 0.2, 6, 12), mx(0.08, -0.34, 0.37, 0.1), '#ff7d8a'); }); // 軟掉的時候：眼睛打叉、舌頭吐出來
      const hair = part(k => { for (let i = 0; i < 7; i++) { const a = (i / 6 - 0.5) * 2.3; k.add('gloss', G.cone(0.085, 0.52, 8), mx(Math.sin(a) * 0.36, 0.42 + Math.cos(a) * 0.2, 0, 0, 0, -a * 0.8), t ? '#ffd23f' : '#ff7a22'); } });
      const fingers = [0, 1].map(() => { const k = new V.Kit(3); for (let i = 0; i < 4; i++) { const a = (i - 1.5) * 0.5; k.add('gloss', G.cap(0.045, 0.24, 4, 8), mx(Math.sin(a) * 0.16, Math.cos(a) * 0.16, 0, 0, 0, -a), col); } return V.add(k.build(V.M)); });
      return { body, arms, face, wake, limp, hair, fingers, a: t ? 0 : 1, fold: t ? 0.5 : -0.5, up: -1, seed: t * 7.3 };
    });
    const dirv = new T.Vector3(), sidev = new T.Vector3(), XR = new T.Vector3(1, 0, 0);
    const poseMan = (o, t, st0, dt, res, rest, info) => {
      const u0 = (clock + t * 1.45) % 2.9, st = rest ? { mu: u0 < 1.3 ? [1, 1] : [0, 0], mc: [u0 % 1.3, u0 % 1.3], ml: [1.3, 1.3], hit: [9, 9], hs: [1, 1], t: clock } : st0; if (rest && u0 >= 1.3) { st.mc = [u0 - 1.3, u0 - 1.3]; st.ml = [1.6, 1.6]; } // 開賽前規則還沒在跑，自己照節拍甩給大家看
      const mu = res ? (info.win < 0 || info.win === t ? 1 : 0) : st.mu[t], mc = res ? 9 : st.mc[t], left = res ? 9 : st.ml[t] - mc; if (mu !== o.up) { o.up = mu; if (!mu) o.fold = (Math.sin(st.t * 3.1) > 0 ? 1 : -1) * (0.35 + 0.35 * Math.abs(Math.sin(st.t * 3.1))); } // fold：這一次往哪邊倒
      let a = mu ? U.back(U.sat(mc / 0.26)) : 1 - U.sat(mc / 0.36) ** 1.7; if (res) { o.a = U.damp(o.a, mu, 6, dt); a = o.a; } else o.a = a; if (!mu && left < 0.4 && mc > 0.4) a += 0.13 * Math.abs(Math.sin((0.4 - left) * 24)); // 快要彈起來之前先噗噗兩下，看得出來要挺了
      const c = clock * 1.15 + o.seed, hit = !res && st.hit[t] < 0.75 ? Math.exp(-st.hit[t] * 4.6) * Math.cos(st.hit[t] * 13) : 0, hs = st.hs[t], L = BL / NB, wild = U.sat(a), k = o.body.c, fs = Math.sin(o.fold), fc = Math.cos(o.fold), lo = FY + 0.27; k[0].set(hx[t], FY + 0.4, HZ + MZ);
      for (let i = 1; i <= NB; i++) { const s = i / NB, ph = (1 - a) * U.smooth(0.12, 0.42, s) * 2.75; dirv.set((0.52 * Math.sin(c * 7.2 - s * 4.2) + 0.2 * Math.sin(c * 12.7 - s * 7)) * s ** 0.8 * wild + hit * s * hs * 0.8 + Math.sin(ph) * fs, Math.cos(ph), 0.28 * Math.sin(c * 5.3 - s * 5 + 1) * s * wild - hit * s * 1.1 + Math.sin(ph) * fc).normalize(); const q = k[i].copy(k[i - 1]).addScaledVector(dirv, L); if (q.y < lo) { dirv.set(fs, 0, fc); q.copy(k[i - 1]).addScaledVector(dirv, L); q.y = Math.max(lo, k[i - 1].y - L * 0.8); } }
      o.body.build(XR, 0.8 + 0.2 * wild + (mu && mc < 0.4 ? 0.3 * Math.sin(mc * 30) * (0.4 - mc) : 0)); const { r, u, f } = o.body.fr, sh = Math.round(NB * 0.62);
      o.arms.forEach((q, j) => {
        const s = j ? 1 : -1, y = q.c; sidev.copy(o.body.at[sh]); y[0].copy(k[sh]).addScaledVector(sidev, s * 0.24); const wave = 0.75 + 0.75 * Math.sin(c * 8.3 + j * 2.4), smack = !res && st.hit[t] < 0.5 && hs === s ? 1.4 - st.hit[t] * 2.8 : 0;
        for (let i = 1; i <= NA; i++) { const e = i / NA, th = U.lerp(-1.2, wave + 1.15 * Math.sin(c * 13 - e * 5 + j) * e, wild) + smack; dirv.copy(sidev).multiplyScalar(s * Math.cos(th)).addScaledVector(YUP, Math.sin(th)); dirv.z += (0.3 * Math.sin(c * 9 + e * 3 + j) + 0.12) * wild + (1 - wild) * 0.35; y[i].copy(y[i - 1]).addScaledVector(dirv.normalize(), AL / NA); if (y[i].y < FY + 0.12) y[i].y = FY + 0.12; } q.build(o.body.at[sh], 0.8 + 0.2 * wild);
        const h = o.fingers[j]; h.position.copy(y[NA]); h.quaternion.setFromUnitVectors(YUP, w.subVectors(y[NA], y[NA - 1]).normalize());
      });
      o.face.position.copy(k[NB]).addScaledVector(u, -0.5); if (wild < 0.5 && f.y < 0) { f.negate(); r.negate(); } M.makeBasis(r, u, f); o.face.quaternion.setFromRotationMatrix(M); o.wake.visible = wild > 0.45; o.limp.visible = !o.wake.visible; o.hair.rotation.z = Math.sin(c * 11) * 0.12 * wild;
    };

    // ── 球：橘色黑線；花球紅白藍；火球 ──
    const ballM = (key, body, o = {}) => keep(V.toy({ vertexColors: false, roughness: 0.42, rim: 1.5, key: 'hpb' + key, vsHead: 'varying vec3 vL;', vs: 'vL = position;', fsHead: 'varying vec3 vL;', fs: `{ vec3 q = normalize(vL); ${body} float d = min(min(abs(q.x), abs(q.y)), min(abs(length(q.xz - vec2(1.02, 0.)) - .72), abs(length(q.xz + vec2(1.02, 0.)) - .72))); diffuseColor.rgb = mix(vec3(.045, .02, .02), c, smoothstep(.028, .06, d)); }`, ...o }));
    const ballG = new T.SphereGeometry(BR, 26, 18), B0 = inst(ballG, ballM('a', 'vec3 c = vec3(1., .33, .055);', { emissive: '#ff5a10', emissiveIntensity: 0.16 }), 220, true), B1 = inst(ballG, ballM('b', 'float h = mod(floor((atan(q.z, q.x) / 6.28318 + .5) * 9.), 3.); vec3 c = h < .5 ? vec3(.9, .05, .04) : h < 1.5 ? vec3(1.) : vec3(.05, .2, .85);', { emissive: '#ffffff', emissiveIntensity: 0.1 }), 60, true), B2 = inst(ballG, ballM('c', 'vec3 c = vec3(1., .5, .06);', { emissive: '#ff4a00', emissiveIntensity: 1.5 }), 60, true);
    const flameG = G.lathe([[0.001, 0], [0.2, 0.12], [0.24, 0.3], [0.16, 0.56], [0.06, 0.85], [0.001, 1.05]], 12), flame = inst(flameG, basic({ opacity: 0.85, toneMapped: false }), 260), core = inst(flameG, basic({ opacity: 0.95, toneMapped: false }), 260), puff = inst(new T.SphereGeometry(1, 12, 8), basic({ opacity: 0.32 }), 420), dots = inst(new T.SphereGeometry(1, 8, 6), basic({ opacity: 0.95, toneMapped: false }), 16 * 40), land = inst(flat(new T.RingGeometry(0.3, 0.42, 30)), basic({ opacity: 0.95, toneMapped: false, depthTest: false }), 20), foot = inst(flat(new T.RingGeometry(0.42, 0.54, 34)), mark({ opacity: 0.95 }), 36), disc = inst(flat(new T.CircleGeometry(0.42, 30)), mark({ opacity: 0.4 }), 20);
    const drop = inst(new T.OctahedronGeometry(0.1, 0), basic({ color: '#8fd4ff' }), 50), ALL = [B0, B1, B2, flame, core, puff, dots, land, foot, disc, drop];
    const fire = (x, y, z, s, k) => { const f = 0.85 + 0.25 * Math.sin(clock * 27 + k * 2.1) + 0.12 * Math.sin(clock * 41 + k); Q.setFromEuler(E.set(0, k, 0.14 * Math.sin(clock * 19 + k * 3))); put(flame, x, y, z, S.set(s, s * f, s), k % 2 ? '#ff5a12' : '#ff8a1c'); put(core, x, y + s * 0.04, z, S.set(s * 0.55, s * f * 0.62, s * 0.55), '#ffe27a'); Q.identity(); };

    // ── 觀眾：三排小人偶，進球會跳 ──
    const FANS = [], FC = ['#ff6f5e', '#5aa4ff', '#ffd23f', '#7ed07a', '#ff9f43', '#c58bff', '#ffffff', '#4fd3c4'], SKIN = ['#ffd7b5', '#f0bd90', '#c98a5c', '#8f5b3c', '#ffe2cc'], HAIR = ['#2b211f', '#5a3b29', '#d9a441', '#1c1a1f', '#a34a2a'];
    for (let q = 0; q < 3; q++) { const n = Math.round((X1 * 2 + 1) / 1.02); for (let i = 0; i < n; i++) { const h = Math.sin(i * 12.9 + q * 78.2) * 43758.5, r = h - Math.floor(h); if (r > 0.1) FANS.push([(i - (n - 1) / 2) * 1.02 + (r - 0.5) * 0.3 + (q % 2) * 0.4, 0.6 + q * 0.62, -8.75 - q * 0.95, r, FC[Math.floor(r * 97) % 8], SKIN[Math.floor(r * 53) % 5], HAIR[Math.floor(r * 31) % 5]]); } }
    const matF = keep(V.toy({ vertexColors: false, roughness: 0.65, key: 'hpfan', rim: 1.2, fs: 'diffuseColor.rgb *= 1.25;' })), fb = inst(G.cap(0.24, 0.4, 5, 12), matF, 90, true), fh = inst(G.ball(0.27, 14, 10), matF, 90), fr2 = inst(new T.SphereGeometry(0.29, 14, 8, 0, TAU, 0, 1.45), matF, 90), fa = inst(G.cap(0.075, 0.34, 4, 8), matF, 180), CROWD = [fb, fh, fr2, fa];

    // ── 人 ──
    const A = ps.map(p => V.actor(p)), W = ps.map(() => ({ ry: 0, ph: 0, hx: 0 })), ref = V.npc(3), girls = [V.npc(2), V.npc(7)], pom = girls.map((_, t) => { const m = keep(V.toy({ vertexColors: false, color: TB[t], roughness: 0.7, key: 'hppom', emissive: TB[t], emissiveIntensity: 0.15 })); return [0, 1].map(() => V.mesh(G.puff(0.3, 2, 0.3, 3 + t), m)); }); for (const a of A) a.g.scale.setScalar(CS); for (const a of [ref, ...girls]) a.g.scale.setScalar(1.3); for (const a of [...A, ref, ...girls]) { for (const c of a.pal) c.multiplyScalar(2.3); a.bib.material.color.setScalar(1.8); }
    const cup = V.kit(k => { k.add('gloss', G.lathe([[0.001, 0], [0.2, 0], [0.2, 0.06], [0.06, 0.13], [0.05, 0.26], [0.13, 0.32], [0.28, 0.48], [0.33, 0.74], [0.3, 0.74], [0.24, 0.5], [0.001, 0.4]], 28), null, '#ffc42e'); for (const s of [-1, 1]) k.add('gloss', G.tor(0.13, 0.03, 8, 20), mx(s * 0.36, 0.58, 0), '#ffc42e'); k.add('gloss', G.box(0.46, 0.14, 0.46, 0.03), mx(0, -0.07, 0), '#5a2f1c'); }); cup.visible = false; const bench = V.kit(k => { for (const t of [-1, 1]) { k.add('gloss', G.box(5.9, 0.72, 1.3, 0.08), mx(t * 3.55, FY + 0.36, -0.75), t < 0 ? RED : BLUE); k.add('gloss', G.box(6, 0.1, 1.4, 0.04), mx(t * 3.55, FY + 0.74, -0.75), '#ffffff'); } }); bench.visible = false; // 結果畫面後排站的台子
    let clock = 0, seen = 0, hype = 0, bonk = 0, wasRes = false, sm = 0; V.light(0, -3, X1 + 1.5);
    const fxs = e => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, e.y, e.z, w), x = q.x, y = q.y, z = q.z, t = e.i >= 0 ? ps[e.i].team : 0;
      if (e.k === 'shot') V.fx.dust(x, FY + 0.05, z, 3, { c: '#f0d9b8', s: 0.13 });
      else if (e.k === 'in' || e.k === 'buzz') {
        const o = hoops[t]; o.sh = Math.max(o.sh, e.o ? 0.1 : 0.3); hype = Math.max(hype, 0.5); if (e.o) { V.fx.ring(x, z, '#ffffff', 1.5, y + 0.03, 0.45); V.fx.ring(x, z, '#ffffff', 1.0, y - 0.55, 0.4); V.fx.pop(x, y - 0.5, z, '#ffffff', 10, { v: 2.6, s: 0.06 }); } else V.fx.pop(x, y - 0.4, z, ORANGE, 8, { v: 2.4, s: 0.06 });
        if (e.k === 'buzz') { V.stage.flash(0.1, [1, 0.94, 0.75]); V.fx.confetti(x, y + 0.6, z, 90, 3, { up: 4 }); V.dir.shake(0.3); hype = 3; }
      } else if (e.k === 'rim') { hoops[t].sh = Math.max(hoops[t].sh, e.o ? 0.5 : 0.28); V.fx.pop(x, y + 0.05, z, '#ffd9a0', e.o ? 8 : 4, { v: 2.2, s: 0.05 }); } else if (e.k === 'board') { hoops[t].sh = 0.8; V.fx.pop(x, y, z, '#ffffff', 8, { v: 2.6, s: 0.06 }); }
      else if (e.k === 'block') { V.fx.pop(x, y, z, '#ffffff', 18, { v: 5, s: 0.1 }); V.fx.pop(x, y, z, '#ffd23f', 14, { v: 4.2, s: 0.09 }); V.fx.ring(x, z, '#ffffff', 1.3, y, 0.35); V.dir.shake(KN <= 4 ? 0.22 : 0.1); hype = Math.max(hype, 0.7); }
      else if (e.k === 'fire') { V.fx.pop(x, y, z, '#ff6a1f', 26, { v: 4, up: 3.4, s: 0.11 }); V.fx.pop(x, y, z, '#ffd23f', 18, { v: 3, up: 4, s: 0.09 }); V.fx.ring(x, z, '#ff8a1c', 2, FY + 0.04, 0.5); hype = Math.max(hype, 1.4); if (KN <= 4) V.dir.shake(0.16); } else if (e.k === 'out') V.fx.dust(x, y, z, 9, { c: '#8f8a90', s: 0.26, up: 1.6 });
      else if (e.k === 'rise') V.fx.dust(x, FY + 0.4, z, 8, { c: '#ffffff', s: 0.24, v: 2.2 }); else if (e.k === 'flop') V.fx.dust(x, FY + 0.5, z + 0.3, 5, { c: '#ffffff', s: 0.2, v: 1.4 }); else if (e.k === 'horn') { V.stage.flash(0.16, [1, 0.6, 0.5]); V.dir.shake(0.25); hype = 2.5; }
    };
    // 鏡頭：俯角固定 28 度；左右剛好框住最外側的投籃點，上面留給計分板
    const FOV = 26, TN = Math.tan((FOV * Math.PI) / 360), D = (X1 - 0.15) / (TN * 1.7778 * 0.955), LY = (5.75 - 0.66 * D * TN) / CE, ZL = -2.5;
    const stretch = (a, k) => { a.bones[3].scale.y = a.bones[6].scale.y = k; }, mid = (a, up) => { a.g.updateMatrixWorld(true); a.hand(1, w); a.hand(-1, w2); w.add(w2).multiplyScalar(0.5); V.root.worldToLocal(w); w.y += up; return w; }; // stretch：手臂拉長一點才舉得過大頭；mid：兩手中間
    const headGrab = a => { a.Tg[9] = -2.5; a.Tg[11] = 0.55; a.Tg[12] = -2.1; a.Tg[18] = -2.5; a.Tg[20] = -0.55; a.Tg[21] = -2.1; }, ballOf = (i, st) => (st.k[i] % 5 === 4 ? B1 : st.fire[i] ? B2 : B0);

    return {
      names: true, nameUp: p => (game.st.fire[p.i] && !game.st.end ? 0.62 : 0.2),
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, on = dt > 0 && live; clock += dt; hype = Math.max(0, hype - dt); bonk = Math.max(0, bonk - dt); for (const m of ALL) m.count = 0; for (const m of CROWD) m.count = 0; Q.identity(); if (res && !wasRes) { wasRes = true; V.light(0, 0.5, 9); bench.visible = KN > 4; floorT.visible = false; }
        for (const e of st.ev) if (e.id > seen) { seen = e.id; if (on) fxs(e); } let tick = false; if (dt > 0 && (sm -= dt) <= 0) { sm = 0.11; tick = true; }

        ps.forEach((p, i) => {
          const a = A[i], o = W[i], t = p.team, an = p.an, l = an && an.b & 1 && !res && !st.end ? Math.min(1, Math.hypot(an.x, an.y)) : 0, hot = live && st.fire[i], sw = live ? st.sw[i] : 9, mt = live ? st.mt[i] : 9, md = st.md[i], x = st.x[i], z = st.z[i], home = Math.atan2(hx[t] - x, HZ - z); a.update(dt); a.mat.emissive.set(hot ? '#ff5a12' : '#000000'); a.mat.emissiveIntensity = 0.24 + 0.12 * Math.sin(clock * 9 + i); stretch(a, 1);
          if (res) { // 結果：轉過來排好；贏的隊把球頂在手指上轉，第一個人舉獎盃
            const j = team[t].indexOf(p), n = team[t].length, win = info.win < 0 || info.win === t, r = j >= 4 ? 1 : 0, m = r ? n - 4 : Math.min(4, n), k = r ? j - 4 : j; a.at((t ? 1 : -1) * (0.95 + k * Math.min(1.45, 5 / m) + (n < 3 ? 0.5 : 0) + r * 0.6), r ? FY + 0.79 : FY, r ? -0.7 : 1.3, 0); a.face = win ? V.FACE.happy : V.FACE.sad;
            if (!win) { a.slump(); a.apply(dt); return; }
            if (j === 0 && info.win >= 0) { stretch(a, 1.5); a.idle(0.3).j(3, -2.95, 0, 0.12).j(6, -2.95, 0, -0.12).j(4, 0.2).j(7, 0.2).r(0, Math.abs(Math.sin(a.t * 6)) * 0.12, 0); a.apply(dt); cup.visible = true; cup.position.copy(mid(a, 0.1)); cup.scale.setScalar(CS * 0.95); cup.rotation.y = clock * 1.6; return; }
            stretch(a, 1.45); a.idle(0.3).j(6, -2.9, 0, -0.22).j(7, 0.1).j(3, 0, 0, 0.9).j(4, -1.7).r(0, Math.abs(Math.sin(a.t * 5 + i)) * 0.06, 0); a.apply(dt); a.g.updateMatrixWorld(true); a.hand(-1, w); V.root.worldToLocal(w); Q.setFromAxisAngle(YUP, clock * 13 + i); put(j % 3 === 1 ? B1 : B0, w.x, w.y + BR * 0.95 + 0.07 * CS, w.z, 1); Q.identity(); return;
          }
          const run = live && st.mv[i] > 0, jump = sw < 0.5 ? Math.sin((sw / 0.5) * Math.PI) : 0, bb = Math.abs(Math.sin(clock * 5.4 + i * 1.3)); let ry = home, held = 0; // held：1 舉在頭上、2 運球、3 抱在胸前；bb：運球的高低
          if (run) { const dx = x - o.hx; o.ph += dt * 21; a.run(o.ph, 1, 0.35); a.face = V.FACE.effort; ry = Math.abs(dx) > 1e-4 ? Math.atan2(dx, 0) : o.ry; if (tick) { const q = V.w(x, FY + 0.05, z, w); V.fx.dust(q.x, q.y, q.z, 2, { c: '#f0d9b8', s: 0.16 }); } }
          else if (l > 0.03) { held = 1; stretch(a, 1.5); a.squat(0.35 + 0.75 * l); a.Tg[9] = a.Tg[18] = -2.95; a.Tg[11] = 0.02; a.Tg[20] = -0.02; a.Tg[12] = a.Tg[21] = -0.1; a.r(0, 0, 0, 0, 0, Math.sin(clock * 30 + i) * 0.018 * l); a.kk = 26; a.face = V.FACE.effort; const q = game.aim(i, an.x, an.y, l); ry = q.on ? home : Math.atan2(q.ux, q.uz); } // 越用力蹲越低
          else if (sw < 0.5) { stretch(a, 1.5); a.z().j(3, -2.75, 0, 0.1).j(6, -2.95, 0, -0.06).j(5, -0.4).j(8, 1.5).j(1, -0.06).j(2, -0.25).j(9, 0.12, 0, 0.06).j(12, 0.2, 0, -0.06).j(10, 0.35).j(13, 0.5).j(11, 0.5).j(14, 0.5); a.kk = 42; a.face = V.FACE.focus; } // 跳投：手腕往下壓
          else if (live && st.rm[i] > 0) { const c = Math.sin(clock * 11 + i); a.z().j(3, -1.75, 0, -0.42).j(6, -1.75, 0, 0.42).j(4, -1.1).j(7, -1.1).j(1, 0.1, 0, c * 0.2).j(2, -0.3, 0, c * 0.22).j(9, -0.35).j(12, -0.35).j(10, 0.6).j(13, 0.6).r(0, -0.06, 0, 0, 0, c * 0.13); a.kk = 20; a.face = V.FACE.shock; } // 球還在框上滾：雙手合十、跟著歪
          else if (live && md && mt < (md === 3 ? 1.05 : 0.8)) { // 有結果了：轉過來給觀眾看表情
            ry = home > 0 ? 0.25 : -0.25;
            if (md === 1) { const c = Math.abs(Math.sin(mt * 13)); a.z().j(6, -2.5 + c * 0.9, 0, -0.25).j(7, -1.2).j(3, -0.3, 0, 0.35).j(4, -1.8).j(1, 0.12).j(2, -0.1).j(9, -0.7 * c).j(10, 1.1 * c).r(0, c * 0.16, 0); a.kk = 30; a.face = V.FACE.happy; } // 握拳
            else if (md === 3) { a.shock(); a.face = V.FACE.shock; for (let q = 0; q < 3; q++) { const u = (mt * 1.5 + q / 3) % 1; put(drop, x + (q - 1) * (0.34 + u * 0.3) * CS, FY + (1.75 + 0.3 * Math.sin(u * 3)) * CS, z + 0.15, S.set(0.8, 1.5, 0.8).multiplyScalar(CS * (1 - u * 0.5))); } } // 被蓋：愣住冒汗
            else { a.squat(0.7).j(1, 0.25).j(2, 0.25, Math.sin(clock * 12) * 0.25); headGrab(a); a.kk = 22; a.face = md === 4 ? V.FACE.dizzy : V.FACE.sad; } // 抱頭
          } else if (rest) { held = 3; ry = 0; a.idle(0.7).j(3, -0.95, 0, -0.3).j(6, -0.95, 0, 0.3).j(4, -0.65).j(7, -0.65); a.face = V.FACE.idle; }
          else if (st.end) { a.idle(0.4).j(3, -1.2, 0, -0.3).j(6, -1.2, 0, 0.3).j(4, -1.5).j(7, -1.5); a.face = V.FACE.shock; }
          else { held = 2; a.idle(0.4).j(1, 0.16).j(6, -0.75 - bb * 0.35, 0, -0.35).j(7, -0.35 - bb * 0.4).j(9, -0.35).j(12, -0.35).j(10, 0.6).j(13, 0.6).r(0, -0.05, 0); a.kk = 22; a.face = hot ? V.FACE.happy : V.FACE.focus; }
          o.hx = x; o.ry = rest && l <= 0.03 ? 0 : U.angDamp(o.ry, ry, run ? 20 : l ? 24 : 13, dt); a.at(x, FY + jump * 0.42 * CS, z, o.ry); a.apply(dt); const c = Math.cos(o.ry), s = Math.sin(o.ry);
          // 手上的球
          const m = ballOf(i, st), pop = U.sat((sw - 0.32) / 0.14);
          if (held === 1) { const q = mid(a, BR * 0.78 + 0.13 * CS); Q.setFromEuler(E.set(-0.4, o.ry, 0)); put(m, q.x, q.y, q.z, pop); Q.identity(); if (hot) fire(q.x, q.y - 0.05, q.z, 0.85, i); } else if (held === 3) { const q = mid(a, 0.05); put(m, q.x, q.y, q.z + 0.12 * CS, 1); }
          else if (held === 2 && pop > 0) { const lx = -0.46 * CS, lz = 0.16 * CS, bx = x + lx * c + lz * s, bz = z - lx * s + lz * c, by = FY + BR + bb * (0.62 * CS - 0.2); Q.setFromEuler(E.set(clock * 5, o.ry, 0)); put(m, bx, by, bz, pop); Q.identity(); a.g.updateMatrixWorld(true); a.grab(-1, V.w(bx, Math.max(by + BR, FY + 0.5 * CS), bz, w), 0.8); if (hot) fire(bx, by, bz, 0.7, i); }
          if (hot) { const fk = KN > 4 ? 0.78 : 1, hy = FY + jump * 0.42 * CS + a.P[46] * CS + 1.42 * CS; for (let q = 0; q < 4; q++) { const g = q * 1.57 + 0.4; fire(x + Math.cos(g) * 0.2 * CS, hy - 0.02, z + Math.sin(g) * 0.2 * CS, (q ? 0.72 : 0.6) * CS * fk, i * 5 + q); } fire(x, hy + 0.05, z, 0.95 * CS * fk, i * 5 + 4); if (tick) { const q = V.w(x, hy + 0.9, z, w); V.fx.dust(q.x, q.y, q.z, 1, { c: '#5d5560', s: 0.3, up: 2.2, v: 0.3 }); } } // 著火：頭髮冒火冒煙
          put(disc, x, FY + 0.03, z, CS * 0.92, hot ? '#ff8a1c' : TC[t]); put(foot, x, FY + 0.034, z, CS * (l ? 1.1 : 0.98), hot ? '#ffc23a' : t ? '#ffffff' : TB[0]); if (t && !hot) put(foot, x, FY + 0.036, z, CS * (l ? 0.98 : 0.87), TB[1]);

          // 瞄準線：從手上畫到落點。對準籃框時變成一整條亮線，落點的圈變綠就是力道剛好
          if (l > 0.03 && !run) {
            const q = game.aim(i, an.x, an.y, l), [x0, y0, z0] = game.from(i), vy = (H - y0 + 0.5 * GR * q.T * q.T) / q.T, N = q.on ? 38 : 15, good = q.on && q.e < SWISH, col = good ? '#8dffa0' : q.on ? (t ? '#cfe4ff' : '#ffc9b8') : t ? '#8ab8ff' : '#ff9a86', r = (KN > 4 ? 0.042 : 0.05) * (q.on ? 1 : 1.3);
            for (let k = 1; k <= N; k++) { const u = k / N, f = u * q.T; put(dots, U.lerp(x0, q.x, u), y0 + vy * f - 0.5 * GR * f * f, U.lerp(z0, q.z, u), r * (0.65 + 0.5 * u), col); } put(land, q.x, H + 0.04, q.z, 0.9 + 0.08 * Math.sin(clock * 12), good ? '#5dff7a' : t ? '#cfe4ff' : '#ffb09c');
          }
        });

        // ── 飛在外面的球 ──
        if (live) for (const b of st.b) {
          const m = b.m ? B1 : b.f ? B2 : B0, k = b.s === LOOSE ? U.sat(b.l / 0.25) : 1; Q.setFromEuler(E.set(b.id + b.t * (b.s === FLY ? -11 : b.s === LOOSE ? 9 : 7), Math.atan2(b.vx, b.vz), 0, 'YXZ')); put(m, b.x, b.y, b.z, k); E.order = 'XYZ'; Q.identity();
          if (b.s === FLY) for (let j = 1; j <= (b.f ? 9 : 4); j++) { const s = b.t - j * 0.028; if (s < 0) break; const u = s / b.T; put(puff, U.lerp(b.x0, b.x1, u), b.y0 + b.vy * s - 0.5 * GR * s * s, U.lerp(b.z0, b.z1, u), BR * (b.f ? 1.25 - j * 0.1 : 0.85 - j * 0.15), b.f ? ['#ffd23f', '#ff9a1f', '#ff5a12', '#d8300c'][Math.min(3, j >> 1)] : '#ffe3c4'); }
          if (b.f && b.s < LOOSE) { fire(b.x, b.y - 0.08, b.z, 1.05, b.id); if (tick) { const q = V.w(b.x, b.y, b.z, w); V.fx.dust(q.x, q.y, q.z, 1, { c: '#6a5f66', s: 0.24, up: 0.8, v: 0.3 }); } }
          if (b.s === LOOSE && Math.hypot(b.x, b.z + 7) < 1 && b.y < 2.6 && !bonk) bonk = 1.2; // 球飛到記分檯，老師會嚇一跳
        }
        // 球架：這個位置的人還剩幾顆就放幾顆，最後一顆是花球
        for (const t of [0, 1]) for (let s = 0; s < SLOTS && !res; s++) { const p = team[t].find(q => st.sl[q.i] === s && !(live && st.mv[q.i] > 0)), [x, z, a] = rack(t, s); for (let j = p && live ? st.k[p.i] % 5 : 0; j < 5; j++) { const d = 0.52 - j * 0.26; Q.setFromEuler(E.set(0.5 + j, a, 0)); put(j === 4 ? B1 : B0, x - Math.sin(a) * d, FY + 0.62, z - Math.cos(a) * d, 0.5); } } Q.identity();

        // ── 籃框、籃網 ──
        hoops.forEach((o, t) => {
          const q = st.net[t], burn = live && q.burn > 0, end = live && st.end, hit = live && q.t < 0.5 ? 1 - q.t / 0.5 : 0; o.sh = U.damp(o.sh, 0, 3.2, dt); o.g.rotation.x = Math.sin(clock * 34) * 0.05 * o.sh; o.g.rotation.z = Math.sin(clock * 27) * 0.02 * o.sh; setNet(o, live ? q.t : 9, q.c === 1, clock); o.nm.color.set(burn ? '#ff9a3a' : '#ffffff');
          if (burn) for (let j = 0; j < 7; j++) { const a = (j / 7) * TAU + 0.3; fire(hx[t] + Math.cos(a) * RR * 0.92, H - 0.42 + (j % 2) * 0.25, HZ + Math.sin(a) * RR * 0.92, 0.8 * U.sat(q.burn * 2), j + t * 9); } o.led.material.color.set(end ? '#ff2a1a' : TB[t]); o.led.material.opacity = end ? 0.75 : hit * 0.6; // 時間到：籃板亮紅燈
        });
        men.forEach((o, t) => poseMan(o, t, st, dt, res, rest, info));

        // ── 場邊：記分檯的老師、啦啦隊、觀眾、大時鐘 ──
        ref.update(dt); ref.at(0, FY, -7.02, 0); if (bonk > 0) { ref.shock(); ref.face = V.FACE.dizzy; } else if (hype > 1 || res) { ref.cheer(6); ref.face = V.FACE.happy; } else { ref.idle(1); ref.face = V.FACE.idle; } ref.apply(dt);
        girls.forEach((a, t) => { a.update(dt); a.at((t ? 1 : -1) * Math.min(X1 - 0.7, hx[1] + 2.6), FY, -6.3, (t ? -1 : 1) * 0.2); a.cheer(hype > 0.4 || res ? 8 : 4.5); a.face = V.FACE.happy; a.apply(dt); a.g.updateMatrixWorld(true); pom[t].forEach((m, j) => { a.hand(j ? -1 : 1, w); m.position.copy(V.root.worldToLocal(w)); m.rotation.set(clock * 5, j, clock * 4); }); });
        const ex = res ? 1 : rest ? 0.2 : hype > 0 ? 1 : 0.35; FANS.forEach(([x, y, z, r, c, s, h], j) => { const b = Math.abs(Math.sin(clock * (4 + r * 3.5) + j)) * (0.06 + 0.26 * ex), up = r > 0.45 || ex > 0.9, sw = Math.sin(clock * 7 + j) * 0.15; put(fb, x, y + 0.42 + b, z, 1, c); put(fh, x, y + 1.08 + b, z, 1, s); put(fr2, x, y + 1.11 + b, z - 0.03, 1, h); for (const q of [-1, 1]) { Q.setFromEuler(E.set(0, 0, up ? -q * 0.45 + sw : q * 0.5)); put(fa, x + q * (up ? 0.36 : 0.3), y + (up ? 0.86 : 0.45) + b, z + 0.04, 1, up ? s : c); } Q.identity(); });
        const left = rest ? SECS : Math.max(0, Math.ceil(SECS - st.t)), hd = game.hud(), key = left + '|' + hd.a + '|' + hd.b; if (key !== clockK) { clockK = key; clockD(left, hd.a, hd.b, left <= 10); }
        for (const m of [...ALL, ...CROWD]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } V.world.excite = rest ? 0.15 : res ? 0.95 : st.end ? 1 : hype > 0 ? 0.9 : st.t > SECS - 10 ? 0.75 : 0.4;
      },
      cam(st, mode) {
        if (mode === 'result') { const d = KN > 4 ? 11.6 : KN > 2 ? 10.6 : 10; V.lens(d, 18, 0.12); return V.shot([0, 3.4, 1 + d], [0, 1.75, 0.2], 40); }
        const y = LY - (mode === 'title' || mode === 'try' ? (KN <= 2 ? 0.34 : 0.12) * D * TN : 0); V.lens(D, 60, 0.03); return V.shot([0, y + D * SE, ZL + D * CE], [0, y, ZL], FOV); // 開場時下面有說明紙條，整個畫面往上挪
      },
      end() { for (const j of junk) j.dispose(); },
    };
  },
};
