// 卡丁車：操場上的單一畫面賽車。搖桿往哪推，車就往哪開，跑三圈，紅白兩隊比名次。黃鍵噴氮氣，藍鍵按住甩尾、放開噴射。
// 街機邏輯：俯瞰式賽車（一個畫面、大家擠在一起撞來撞去）＋甩尾蓄力噴射。落後的車比較快、氮氣一圈補一格，所以最後一圈還翻得了盤。
// 結構：TRK 是賽道中心線的表（規則和畫面共用）；make 是規則；view 是畫面。車用「沿中心線走了幾公尺 s」和「離中心線多遠 lat」記進度。
const LAPS = 3, SECS = 80, TAU = Math.PI * 2, HALF = 2.6, WALL = 3.05, TYRE = 4.3; // HALF 路的一半寬；WALL 車子中心最多能離中心線多遠（車身半寬 0.65＋緩衝草地）；TYRE 輪胎牆的中心
const VMAX = 10.6, ACC = 9, TURN = 3.4, NITRO = 1.1, SLIP = 0.9, CAR = 0.75, T1 = 0.7, T2 = 1.4; // 極速、加速、轉向角速度、氮氣秒數、打滑秒數、車的碰撞半徑、小噴射與大噴射要蓄多久
const wrap = a => { a %= TAU; return a > Math.PI ? a - TAU : a < -Math.PI ? a + TAU : a; }, mod = (a, n) => ((a % n) + n) % n;

// ───────── 賽道：控制點 → 平滑曲線 → 每 25 公分一點的表 ─────────
const TRK = (() => {
  const P = [[-9, 9.7], [0, 9.7], [8.5, 9.7], [15, 8.8], [19.4, 4.6], [20.4, -2], [19.2, -8], [15.4, -10.8], [11.6, -8.6], [10.9, -3.6], [8.6, 0.6], [4.6, 0.9], [2.2, -2.6], [0.6, -7.6], [-3.2, -10.6], [-7.4, -9], [-9.2, -5], [-12.2, -2.2], [-16.4, -1.9], [-20, 0.9], [-20.2, 5.9], [-15.6, 9.3]], m = P.length, raw = [];
  const mixp = (a, b, ta, tb, t) => [0, 1].map(k => ((tb - t) * a[k] + (t - ta) * b[k]) / (tb - ta)), gap = (a, b) => Math.sqrt(Math.hypot(a[0] - b[0], a[1] - b[1]));
  for (let i = 0; i < m; i++) { // 向心式 Catmull-Rom：控制點疏密不同也不會打結
    const [a, b, c, d] = [P[mod(i - 1, m)], P[i], P[(i + 1) % m], P[(i + 2) % m]], t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d);
    for (let j = 0; j < 60; j++) { const t = t1 + ((t2 - t1) * j) / 60, A1 = mixp(a, b, 0, t1, t), A2 = mixp(b, c, t1, t2, t), A3 = mixp(c, d, t2, t3, t); raw.push(mixp(mixp(A1, A2, 0, t2, t), mixp(A2, A3, t1, t3, t), t1, t2, t)); }
  }
  const N = 480, even = Q => { const n = Q.length, D = [0]; for (let i = 0; i < n; i++) D.push(D[i] + Math.hypot(Q[(i + 1) % n][0] - Q[i][0], Q[(i + 1) % n][1] - Q[i][1])); const L = D[n], o = []; let k = 0; for (let i = 0; i < N; i++) { const s = (i * L) / N; while (D[k + 1] <= s) k++; const u = (s - D[k]) / (D[k + 1] - D[k]), a = Q[k], b = Q[(k + 1) % n]; o.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); } return { o, L }; };
  let R = even(raw).o; for (let r = 0; r < 30; r++) R = R.map((p, i) => { const a = R[mod(i - 1, N)], b = R[(i + 1) % N]; return [p[0] * 0.5 + (a[0] + b[0]) * 0.25, p[1] * 0.5 + (a[1] + b[1]) * 0.25]; });
  const e = even(R), L = e.L, ds = L / N; let k0 = 0, bd = 9e9; e.o.forEach(([x, z], i) => { const d = Math.hypot(x - 7, z - 9.7); if (d < bd) { bd = d; k0 = i; } }); // 起跑線在長直線上 x＝7 的地方，從那裡開始算 s＝0
  const x = [], z = [], tx = [], tz = [], a = [], c = []; for (let i = 0; i < N; i++) { const p = e.o[(i + k0) % N]; x.push(p[0]); z.push(p[1]); }
  for (let i = 0; i < N; i++) { const p = mod(i - 1, N), q = (i + 1) % N, dx = x[q] - x[p], dz = z[q] - z[p], d = Math.hypot(dx, dz); tx.push(dx / d); tz.push(dz / d); a.push(Math.atan2(dx, dz)); }
  for (let i = 0; i < N; i++) c.push(wrap(a[(i + 4) % N] - a[mod(i - 4, N)]) / (8 * ds)); // 曲率：正負代表往哪邊彎，絕對值越大彎越急
  return { N, L, ds, x, z, tx, tz, a, c, k: s => mod(Math.round(s / ds), N), px(s, lat) { const k = this.k(s); return x[k] - tz[k] * lat; }, pz(s, lat) { const k = this.k(s); return z[k] + tx[k] * lat; } }; // lat 正的在車子前進方向的右手邊
})();
const L = TRK.L, PADS = [[20.5, 0], [57, -0.6], [84, 0.6]], STARS = [[11.5, -1.4], [11.5, 1.4], [33, 1.3], [47.5, -0.9], [70, -1.3], [91.5, 1.1]]; // 加速帶、星星：[離起跑線幾公尺, 偏多少]

export default {
  id: 'kart', name: '卡丁車', tag: '搖桿開車搶第一', mode: 'stick', btn: ['氮氣', '甩尾'], secs: SECS, time: 'noon', at: '12:00', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false, lift: -0.1, liftIn: 0.1,
  how: '搖桿往哪推，車就往哪開。黃鍵噴氮氣，藍鍵按住甩尾過彎',
  awards: [['甩尾王', 'drift', 4, n => `甩尾噴射 ${n} 次`], ['輪胎牆之友獎', 'wall', 6, n => `撞了 ${n} 次輪胎牆`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = v => ps.map(() => v || 0), shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const PT = pos => N - pos + (pos === 1 ? 1 : 0); // 名次分：第 1 名 N 分（冠軍多 1 分，兩隊才不會常常同分），第 2 名 N−2 分，一路到最後一名 0 分
    // 起跑排位用蛇形：甲乙乙甲甲乙乙甲…，誰是甲用抽的，兩隊平均排位一樣
    const q = team.map(t => shuffle([...t])), f = rng() < 0.5 ? 0 : 1, grid = []; for (let k = 0; grid.length < N; k++) { const t = [f, 1 - f, 1 - f, f][k % 4]; const p = q[t].pop() || q[1 - t].pop(); grid.push(p.i); }
    const st = {
      t: 0, first: -1, last: 0, end: 0, order: [...grid], pos: Z(), // first 第一名完賽的時間、last 有人進入最後一圈的時間、order 照名次排的編號、pos 每個人第幾名
      x: Z(), z: Z(), h: Z(), vx: Z(), vz: Z(), s: Z(), lat: Z(), yaw: Z(), lap: Z(1), fin: Z(), // h 車頭方向、s 沿中心線走了幾公尺、yaw 現在的轉向角速度、fin 完賽時間（0 還沒）
      gas: Z(1), nt: Z(), pt: Z(), tt: Z(), tk: Z(), dr: Z(), ch: Z(), sl: Z(), wt: Z(-9), bt: Z(-9), dry: Z(-9), // gas 氮氣格數；nt、pt、tt 氮氣、加速帶、甩尾噴射還剩幾秒（tk 1 小 2 大）；dr 甩尾中（正負＝往哪邊）；ch 蓄力；sl 打滑；wt 撞牆、bt 被撞、dry 沒氣的時間
      star: STARS.map(() => -9), by: STARS.map(() => -1), oil: [], oid: 0,
    };
    grid.forEach((i, k) => { const s = -1.7 - k * 1.25, lat = k % 2 ? 1.3 : -1.3; st.s[i] = s; st.lat[i] = lat; st.x[i] = TRK.px(s, lat); st.z[i] = TRK.pz(s, lat); st.h[i] = TRK.a[TRK.k(s)]; st.pos[i] = k + 1; });
    const imm = Z(), hum = ps.map(p => !p.bot), rub = Z(1), park = Z(), cool = Z(); let done = 0, cut = 0;
    // 電腦選手的個性：sk 技術 0～1（跟哪一隊無關）、off 習慣走哪一側、look 看多遠
    const bot = ps.map(() => { const sk = rng(); return { sk, v: 0.68 + 0.18 * sk, off: (rng() - 0.5) * 2.4, tgt: 0, look: 6 + rng() * 3, c: rng() * 0.2, err: 0, et: 0, em: 2 + rng() * 5, hold: 0, want: T1 + 0.05, wait: rng() * 1.2, see: 0 }; });
    const dead = i => st.fin[i] > 0;
    const oils = () => { // 每圈換位置：避開起跑直線、加速帶、星星，也不會憑空出現在車子前面
      st.oil = []; const want = 2 + (rng() < 0.5 ? 1 : 0); for (let k = 0; k < 60 && st.oil.length < want; k++) { const s = 15 + rng() * (L - 40), lat = (rng() - 0.5) * 3; if ([...PADS, ...STARS].some(([a]) => Math.abs(a - s) < 3.2) || st.oil.some(o => Math.abs(o.s - s) < 14) || ps.some(p => { const d = mod(s - st.s[p.i], L); return d < 9 || d > L - 2; })) continue; st.oil.push({ id: ++st.oid, s, lat, x: TRK.px(s, lat), z: TRK.pz(s, lat), t: st.t }); }
    };
    const slip = p => { const i = p.i; st.sl[i] = SLIP; imm[i] = SLIP + 1.2; st.dr[i] = 0; st.ch[i] = 0; st.nt[i] = 0; env.note(p, 'spin'); env.sfx('skid'); env.fx(p, 'bad', '打滑！'); env.pop(p, '打滑', 'bad'); env.pads(); };
    const wall = (p, hit) => { const i = p.i; if (st.t - st.wt[i] < 0.5) return; st.wt[i] = st.t; st.ch[i] = 0; env.note(p, 'wall'); if (hum[i]) { env.sfx('bump'); env.fx(p, 'bad', '撞牆'); } else if (hit > 5) env.sfx('soft'); };
    const kick = p => { // 放開甩尾鍵：看蓄了多久，決定噴多大
      const i = p.i, c = st.ch[i]; st.ch[i] = 0; st.dr[i] = 0; if (c < T1) return; const big = c >= T2; st.tk[i] = big ? 2 : 1; st.tt[i] = big ? 0.9 : 0.6; env.sfx(big ? 'boost' : 'whoosh'); env.fx(p, 'good', big ? '甩尾噴射！' : '小噴射'); if (big) { env.note(p, 'drift'); env.pop(p, '甩尾噴射', 'big'); } else if (hum[i]) env.pop(p, '小噴射', 'good');
    };
    const pass = p => { // 過起跑線
      const i = p.i; st.lap[i]++;
      if (st.lap[i] > LAPS) { st.fin[i] = st.t; park[i] = done++; st.nt[i] = st.tt[i] = st.pt[i] = st.sl[i] = st.dr[i] = st.ch[i] = 0; if (st.first < 0) { st.first = st.t; env.sfx('win'); } else env.sfx('good'); env.fx(p, 'good', `第 ${done} 名`); env.pop(p, `第 ${done} 名`, done <= 3 ? 'big' : 'good'); env.pads(); return; }
      st.gas[i] = Math.min(3, st.gas[i] + 1); env.fx(p, 'go', st.lap[i] === LAPS ? '最後一圈' : `第 ${st.lap[i]} 圈`); env.pop(p, st.lap[i] === LAPS ? '最後一圈' : `第 ${st.lap[i]} 圈`, 'good');
      if (st.lap[i] > cut) { cut = st.lap[i]; oils(); if (cut === LAPS) { st.last = st.t; env.sfx('lap'); } else env.sfx('ding'); } env.pads();
    };
    const rank = () => { st.order.sort((a, b) => (dead(a) ? (dead(b) ? park[a] - park[b] : -1) : dead(b) ? 1 : st.s[b] - st.s[a])); st.order.forEach((i, k) => { st.pos[i] = k + 1; }); };
    const locate = i => { // 只在目前位置前後一小段找最近的中心線點：切西瓜抄捷徑不會算進度
      const k0 = Math.round(st.s[i] / TRK.ds), x = st.x[i], z = st.z[i]; let bk = k0, bd = 9e9; for (let k = k0 - 16; k <= k0 + 32; k++) { const m = mod(k, TRK.N), dx = x - TRK.x[m], dz = z - TRK.z[m], d = dx * dx + dz * dz; if (d < bd) { bd = d; bk = k; } }
      const m = mod(bk, TRK.N), dx = x - TRK.x[m], dz = z - TRK.z[m]; st.s[i] = bk * TRK.ds + K.clamp(dx * TRK.tx[m] + dz * TRK.tz[m], -TRK.ds, TRK.ds); st.lat[i] = -dx * TRK.tz[m] + dz * TRK.tx[m]; return m;
    };
    const coast = (i, dt) => { // 跑完的車自己開到終點後面的路邊停好，早到的停前面
      const goal = LAPS * L + 22 - (park[i] >> 1) * 2.45, side = park[i] % 2 ? 2.75 : -2.75, left = Math.max(0, goal - st.s[i]), v = Math.min(Math.hypot(st.vx[i], st.vz[i]) + 6 * dt, VMAX, Math.sqrt(left * 13)), was = st.lat[i]; st.s[i] += v * dt; st.lat[i] += K.clamp(side - was, -1, 1) * Math.min(1, v / 4) * 2.6 * dt; const k = TRK.k(st.s[i]), u = st.s[i] / TRK.ds, a = mod(Math.floor(u), TRK.N), b = (a + 1) % TRK.N, w = u - Math.floor(u);
      const x = K.lerp(TRK.x[a], TRK.x[b], w) - TRK.tz[k] * st.lat[i], z = K.lerp(TRK.z[a], TRK.z[b], w) + TRK.tx[k] * st.lat[i]; st.x[i] = K.damp(st.x[i], x, 12, dt); st.z[i] = K.damp(st.z[i], z, 12, dt); st.vx[i] = TRK.tx[k] * v; st.vz[i] = TRK.tz[k] * v; st.h[i] = K.angDamp(st.h[i], TRK.a[k] + (side - st.lat[i]) * -0.12 * Math.min(1, v / 4), 6, dt); st.yaw[i] = 0;
    };
    const drive = (p, dt) => {
      const i = p.i, k = TRK.k(st.s[i]), slipping = st.sl[i] > 0, ax = p.an.x, az = -p.an.y, push = Math.hypot(ax, az), gas = slipping ? 0.6 : push < 0.25 ? 0 : K.sat(0.35 + (push - 0.25) * 1.2), sp = Math.hypot(st.vx[i], st.vz[i]), grass = Math.abs(st.lat[i]) > HALF - 0.1, boost = st.nt[i] > 0; let turn = 0, bend = 0, back = false;
      if (gas > 0 && !slipping) { // 車頭轉向搖桿的方向
        let to = Math.atan2(ax, az); const ahead = TRK.a[TRK.k(st.s[i] + sp * 0.22)], off = wrap(ahead - to), w = 1 - K.smooth(0.87, 1.2, Math.abs(off)); // 彎道輔助：推的方向跟賽道差 50 度以內，就往賽道方向帶一點；越靠近牆帶越多，而且往路中間帶
        const edge = K.smooth(1.3, WALL, Math.abs(st.lat[i])); to += off * w * (0.28 + 0.3 * edge) + Math.sign(st.lat[i]) * edge * w * 0.24; const d = wrap(to - st.h[i]); back = Math.abs(d) > 2.09; const rate = TURN * (1 - 0.22 * K.sat(sp / VMAX)) * (st.dr[i] ? 1.6 : 1) * (back ? 1.9 : 1); turn = K.clamp(d * 9, -rate, rate); bend = Math.abs(d);
      }
      st.yaw[i] = K.damp(st.yaw[i], turn, 26, dt); st.h[i] = wrap(st.h[i] + st.yaw[i] * dt);
      // 甩尾：按住 B。真的在轉彎（或人在彎道裡）才會蓄力
      if (!slipping && (p.an.b & 2) && sp > 4 && !back) { const sd = Math.abs(st.yaw[i]) > 0.25 ? Math.sign(st.yaw[i]) : Math.sign(st.dr[i]) || 1; if (!st.dr[i]) env.sfx('skid'); st.dr[i] = sd; if (Math.abs(st.yaw[i]) > 0.5 || Math.abs(TRK.c[k]) > 0.08) { const c0 = st.ch[i]; st.ch[i] = Math.min(2, c0 + dt * (1 + 0.35 * K.sat(Math.abs(st.yaw[i]) / 3))); if (hum[i] && ((c0 < T1 && st.ch[i] >= T1) || (c0 < T2 && st.ch[i] >= T2))) { env.sfx('tick'); env.fx(p, 'go', c0 < T1 ? '放開就噴' : '蓄滿了'); } } } else if (st.dr[i]) kick(p);
      const mul = Math.max(boost ? 1.45 : 1, st.pt[i] > 0 ? 1.35 : 1, st.tt[i] > 0 ? (st.tk[i] > 1 ? 1.35 : 1.25) : 1), top = VMAX * (p.bot ? bot[i].v : 1) * rub[i] * mul * (grass ? 0.55 + (mul > 1 ? 0.2 : 0) : 1) * (st.dr[i] ? 0.92 : 1) * (slipping ? 0.7 : 1) * (1 - 0.34 * K.sat((bend - 0.25) / 1.2));
      const want = back ? 2 : gas * top; let v = sp; if (v < want) v = Math.min(want, v + ACC * (boost ? 2 : mul > 1 ? 1.6 : 1) * (v < 4 ? 1.5 : 1) * dt); else v = Math.max(want, v - (back ? 26 : grass ? 15 : gas ? 8 : 6) * dt);
      let dir = sp > 0.3 ? Math.atan2(st.vx[i], st.vz[i]) : st.h[i]; if (!slipping) dir = K.angDamp(dir, st.h[i], sp < 3 ? 16 : st.dr[i] ? 5 : 8.5, dt); st.vx[i] = Math.sin(dir) * v; st.vz[i] = Math.cos(dir) * v; st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt;
    };
    const fence = p => { // 輪胎牆：推回來，往外的速度拿掉，撞得重才扣速度；輕輕擦到就順著牆滑
      const i = p.i, m = locate(i), lat = st.lat[i]; if (Math.abs(lat) <= WALL) return; const sg = Math.sign(lat), nx = -TRK.tz[m] * sg, nz = TRK.tx[m] * sg, over = Math.abs(lat) - WALL; st.x[i] -= nx * over; st.z[i] -= nz * over; st.lat[i] = sg * WALL; const out = st.vx[i] * nx + st.vz[i] * nz; if (out <= 0) return;
      st.vx[i] -= nx * out * 1.25; st.vz[i] -= nz * out * 1.25; if (out > 2.3 && st.t - st.wt[i] >= 0.5) { st.vx[i] *= 0.6; st.vz[i] *= 0.6; wall(p, out); } const d = wrap(TRK.a[m] - st.h[i]); if (Math.abs(d) < 1.7) st.h[i] = wrap(st.h[i] + d * 0.12); // 車頭順便轉正一點，不會一直頂著牆
    };
    const bumps = () => { for (let i = 0; i < N; i++) { if (dead(i)) continue; for (let j = i + 1; j < N; j++) { if (dead(j)) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d2 = dx * dx + dz * dz; if (d2 >= 4 * CAR * CAR) continue; const d = Math.sqrt(d2) || 0.01, nx = d2 ? dx / d : 1, nz = d2 ? dz / d : 0, a = st.nt[i] > 0 ? 2.4 : 1, b = st.nt[j] > 0 ? 2.4 : 1, wi = b / (a + b), wj = a / (a + b), o = 2 * CAR - d; st.x[i] -= nx * o * wi; st.z[i] -= nz * o * wi; st.x[j] += nx * o * wj; st.z[j] += nz * o * wj;
      const rel = (st.vx[i] - st.vx[j]) * nx + (st.vz[i] - st.vz[j]) * nz; if (rel <= 0) continue; const J = rel * 1.45 + (rel > 1.5 ? 0.8 : 0) + (a !== b ? 2 : 0); st.vx[i] -= nx * J * wi; st.vz[i] -= nz * J * wi; st.vx[j] += nx * J * wj; st.vz[j] += nz * J * wj; if (rel > 1.5) { for (const k of [i, j]) { if (st.t - st.bt[k] > 0.4 && hum[k]) env.sfx('bump'); st.bt[k] = st.t; } } } } }; // 噴氮氣的車比較重：自己不太被推，對方被推得遠
    return {
      st, trk: TRK, get over() { return st.end > 0 && st.t >= st.end; },
      hud() { const g = [0, 0]; ps.forEach((p, i) => { g[p.team] += PT(st.pos[i]); }); const f = st.first >= 0, wait = Math.ceil(st.first + 15 - st.t); return { a: Math.round((g[0] * KN) / n[0]), b: Math.round((g[1] * KN) / n[1]), unit: '分', say: f ? (wait > 0 && wait <= 10 && done < N ? `還有${wait}秒` : '') : st.last && st.t - st.last < 2.6 ? '最後一圈' : '', tone: f ? 'dark' : 'yel', list: st.order.map(i => [ps[i], dead(i) ? '完賽' : `${Math.min(LAPS, st.lap[i])}/${LAPS}`]) }; },
      pad(p) { const i = p.i, r = st.pos[i], o = { mode: 'stick', a: st.gas[i] ? '氮氣' : '沒氣', b: '甩尾' }; return dead(i) ? { ...o, big: String(r), tone: r <= 3 ? 'win' : '', hint: `跑完了！第 ${r} 名` } : st.sl[i] > 0 ? { ...o, big: '滑', tone: 'stop', hint: '踩到油漬，打滑了' } : { ...o, big: String(r), tone: 'go', hint: `第 ${st.lap[i]} 圈，共 ${LAPS} 圈｜氮氣 ${st.gas[i]} 格` }; },
      input(p, ev) { // A 氮氣是按下的瞬間；B 甩尾是按住，在 drive() 讀 p.an.b
        const i = p.i; if (ev.k !== 'a' || !ev.d || dead(i) || st.sl[i] > 0) return; if (st.nt[i] > 0.25) return; if (!st.gas[i]) { st.dry[i] = st.t; if (hum[i]) env.sfx('soft'); env.fx(p, 'bad', '沒氣'); return; }
        st.gas[i]--; st.nt[i] = NITRO; env.sfx('rev'); env.fx(p, 'go', '噴！'); if (hum[i]) env.pop(p, '氮氣！', 'good'); env.pads();
      },
      bot(p, dt) { // 電腦：瞄準前面幾公尺的中心線推搖桿，彎前甩尾、直線噴氮氣，偶爾推歪
        const i = p.i, b = bot[i], s = st.s[i], sp = Math.hypot(st.vx[i], st.vz[i]); if (dead(i)) return; b.c -= dt; b.em -= dt; b.et -= dt; b.wait -= dt;
        if (b.em <= 0) { b.em = 3 + rng() * 5 + b.sk * 3; if (rng() < 0.85 - b.sk * 0.5) { b.et = 0.25 + rng() * 0.3; b.err = (rng() < 0.5 ? -1 : 1) * (0.5 + rng() * 0.5); } if (rng() < 0.5) b.off = K.clamp(b.off + (rng() - 0.5) * 2, -1.5, 1.5); }
        if (b.c <= 0) { b.c = 0.12 + rng() * 0.1; b.tgt = b.off; const m = mod(s, L); for (const [k, [a, lat]] of STARS.entries()) if (st.gas[i] < 3 && st.t - st.star[k] > 3.6 && mod(a - m, L) < 11 && Math.abs(lat - st.lat[i]) < 0.6 + b.sk) b.tgt = lat; for (const [a, lat] of PADS) if (mod(a - m, L) < 10) b.tgt = lat; for (const o of st.oil) { const d = mod(o.s - m, L); if (d < 10 && d > 0) { if (b.see !== o.id) { b.see = o.id; b.dodge = rng() < 0.45 + 0.5 * b.sk; } if (b.dodge) b.tgt = K.clamp(st.lat[i] > o.lat ? o.lat + 2.1 : o.lat - 2.1, -2.4, 2.4); } } }
        const look = b.look * (0.62 + 0.38 * K.sat(sp / VMAX)), gx = TRK.px(s + look, b.tgt), gz = TRK.pz(s + look, b.tgt); let a = Math.atan2(gx - st.x[i], gz - st.z[i]); if (b.et > 0) a += b.err; p.an.x = Math.sin(a); p.an.y = -Math.cos(a);
        let near = 0, far = 0; for (let k = 1; k <= 5; k++) near = Math.max(near, Math.abs(TRK.c[TRK.k(s + k * 1.3)])); for (let k = 1; k <= 7; k++) far += Math.abs(TRK.c[TRK.k(s + k * 2)]) / 7;
        if (!b.hold && near > 0.13 && sp > 6.5 && b.wait <= 0) { b.hold = 1; b.want = rng() < b.sk * 0.45 ? T2 + 0.06 : T1 + 0.08; } else if (b.hold && (st.ch[i] >= b.want || (near < 0.07 && Math.abs(st.yaw[i]) < 0.6))) { b.hold = 0; b.wait = 0.25 + rng() * 0.9 * (1.2 - b.sk); } p.an.b = b.hold ? 2 : 0;
        if (st.gas[i] && st.nt[i] <= 0 && far < 0.075 && rng() < dt * (st.lap[i] >= LAPS ? 2.2 : 0.5)) this.input(p, { k: 'a', d: 1 });
      },
      update(dt) {
        st.t += dt; if (!cut) { cut = 1; oils(); } const c = Math.max(1, N - 1), far = Math.max(...st.s);
        for (const p of ps) { const i = p.i, w = 0.98 + (0.1 * (st.pos[i] - 1)) / c + 0.05 * K.sat((far - st.s[i]) / 12); rub[i] = K.damp(rub[i], w, 1.5, dt); const was = st.sl[i]; for (const k of ['nt', 'pt', 'tt', 'sl']) if (st[k][i] > 0) st[k][i] = Math.max(0, st[k][i] - dt); imm[i] = Math.max(0, imm[i] - dt); if (was > 0 && st.sl[i] <= 0) env.pads(); if (dead(i)) coast(i, dt); else drive(p, dt); } // 落後有風：第一名 -2%，最後一名 +8%，離領先者越遠再多一點，12 公尺以上加滿 5%
        bumps();
        for (const p of ps) {
          const i = p.i; if (dead(i)) continue; fence(p); const m = mod(st.s[i], L), lat = st.lat[i];
          for (const [a, l] of PADS) if (Math.abs(m - a) < 1 && Math.abs(lat - l) < 1.5) { if (st.pt[i] <= 0.3) { env.sfx('whoosh'); env.fx(p, 'good', '加速！'); } st.pt[i] = 0.8; }
          STARS.forEach(([a, l], k) => { if (st.t - st.star[k] < 4 || Math.abs(m - a) > 1.15 || Math.abs(lat - l) > 1.2) return; st.star[k] = st.t; st.by[k] = i; st.gas[i] = Math.min(3, st.gas[i] + 1); env.sfx('item'); env.fx(p, 'good', '氮氣 +1'); env.pop(p, '氮氣 +1', 'good'); env.pads(); });
          if (imm[i] <= 0) for (const o of st.oil) if (st.t - o.t > 0.4 && Math.hypot(st.x[i] - o.x, st.z[i] - o.z) < 0.85) { slip(p); break; }
          if (st.s[i] >= st.lap[i] * L) pass(p);
        }
        rank(); if (!st.end && (done === N || (st.first >= 0 && st.t >= st.first + 15))) st.end = st.t + (done === N ? 0.9 : 0.01);
      },
      score() { const pt = ps.map((p, i) => PT(st.pos[i])), g = [0, 0]; ps.forEach((p, i) => { g[p.team] += pt[i]; }); const v = [0, 1].map(t => (g[t] * KN) / n[t]); return { team: v, show: v.map(x => String(Math.round(x))), unit: '分', eps: 0.5, stat: new Map(ps.map((p, i) => [p, pt[i]])), statUnit: '分', statName: '拿到' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps } = env, N = ps.length, v = new T.Vector3(), v2 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), HID = new T.Matrix4().makeScale(0, 0, 0), junk = [], own = m => (junk.push(m), m);
    const RED = '#e2362a', WHT = '#fbf8f0', BLU = '#2456a6', INK = '#2b2f38', YEL = '#ffd23f', FLAT = -Math.PI / 2;
    const dist = (x, z) => { let d = 9e9; for (let i = 0; i < TRK.N; i++) d = Math.min(d, Math.hypot(x - TRK.x[i], z - TRK.z[i])); return d; }, at = (s, lat, y = 0) => v.set(TRK.px(s, lat), y, TRK.pz(s, lat)), inst = (g, m, n, o = {}) => { const e = new T.InstancedMesh(g, own(m), n); e.frustumCulled = false; e.castShadow = !!o.cast; e.receiveShadow = !!o.recv; for (let i = 0; i < n; i++) e.setMatrixAt(i, HID); return V.add(e); };
    const label = (w, h, draw, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; draw(g, w, h); const t = own(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return own(o.lit ? new T.MeshStandardMaterial({ map: t, roughness: 0.5, transparent: !!o.alpha, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }) : new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12 })); };

    // ───── 賽道：沿中心線鋪帶子。cols 是橫向切點，color(公尺, 橫向位置) 決定顏色，回傳 null 就不鋪 ─────
    const NUP = 'normal = normalize(vNormal);', ribbon = (cols, y, color) => { const pos = [], nor = [], col = []; for (let i = 0; i < TRK.N; i++) { const j = (i + 1) % TRK.N; for (let k = 0; k + 1 < cols.length; k++) { const a = cols[k], b = cols[k + 1], c = color((i + 0.5) * TRK.ds, (a + b) / 2, i); if (!c) continue; C.set(c); const P = [[i, a], [i, b], [j, a], [j, a], [i, b], [j, b]]; for (const [m, l] of P) { pos.push(TRK.x[m] - TRK.tz[m] * l, y, TRK.z[m] + TRK.tx[m] * l); nor.push(0, 1, 0); col.push(C.r, C.g, C.b); } } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); return g; };
    const po = k => ({ polygonOffset: true, polygonOffsetFactor: -k, polygonOffsetUnits: -k }), flat = (g, m) => { const e = V.mesh(g, m, { cast: false }); return e; };
    const bend = TRK.c.map((_, i) => { let m = 0; for (let k = -10; k <= 10; k++) m = Math.max(m, Math.abs(TRK.c[mod(i + k, TRK.N)])); return m > 0.085; });
    const asph = own(V.toy({ roughness: 0.93, rim: 0.12, key: 'kartroad', fsN: NUP, world: true, side: T.DoubleSide, ...po(6), fs: '{ float n = vn(vW.xz * 26.) * .5 + vn(vW.xz * 61.) * .5; diffuseColor.rgb *= (.86 + .26 * n) * (.94 + .12 * vn(vW.xz * .6)); }' })), dirt = own(V.toy({ roughness: 0.95, rim: 0.15, key: 'kartdirt', fsN: NUP, world: true, side: T.DoubleSide, ...po(4), fs: '{ diffuseColor.rgb *= .86 + .28 * vn(vW.xz * 9.); }' })), paint = own(V.toy({ roughness: 0.7, rim: 0.15, key: 'kartpaint', fsN: NUP, side: T.DoubleSide, ...po(10) }));
    flat(ribbon([-TYRE - 0.45, -HALF, HALF, TYRE + 0.45], 0.014, (s, l) => (Math.abs(l) < HALF ? null : '#a9c65c')), dirt); // 緩衝草地：比旁邊的草淺，一眼看出「這裡會變慢」
    flat(ribbon([-2.6, -1.9, -1.2, -0.5, 0.5, 1.2, 1.9, 2.6], 0.024, (s, l) => (Math.abs(l) > 1.9 ? '#5a606e' : Math.abs(l) > 1.2 ? '#525866' : Math.abs(l) > 0.5 ? '#4a4f5d' : '#525866')), asph); // 路面：車輪常壓的地方顏色比較深
    flat(ribbon([-2.86, -2.42], 0.034, (s, l, i) => (bend[i] ? (Math.floor(i / 4) % 2 ? RED : WHT) : null)), paint); flat(ribbon([2.42, 2.86], 0.034, (s, l, i) => (bend[i] ? (Math.floor(i / 4) % 2 ? RED : WHT) : null)), paint);
    flat(ribbon([-2.5, -2.36], 0.032, (s, l, i) => (bend[i] ? null : WHT)), paint); flat(ribbon([2.36, 2.5], 0.032, (s, l, i) => (bend[i] ? null : WHT)), paint); flat(ribbon([-0.06, 0.06], 0.032, (s, l, i) => (i % 10 < 5 && s > 3 && s < L - 22 ? '#d9dde4' : null)), paint);
    { const k = new V.Kit(2); // 起跑線格子、每台車的起跑格、加速帶底板
      const put = (w, d, s, lat, c, y = 0.036) => { const m = TRK.k(s); at(s, lat, y); k.add('paint', new T.PlaneGeometry(w, d).rotateX(FLAT), mx(v.x, v.y, v.z, 0, TRK.a[m]), c); };
      for (let i = 0; i < 12; i++) for (let j = 0; j < 3; j++) put(0.44, 0.4, 0.4 - j * 0.4, -2.42 + i * 0.44, (i + j) % 2 ? WHT : '#1d2027');
      for (let i = 0; i < Math.max(8, N); i++) { const s = -1.7 - i * 1.25 + 0.98, l = i % 2 ? 1.3 : -1.3; put(1.5, 0.08, s, l, WHT); put(0.08, 0.5, s - 0.25, l - 0.71, WHT); put(0.08, 0.5, s - 0.25, l + 0.71, WHT); }
      for (const [s, l] of PADS) put(2.5, 2.1, s, l, '#23406f', 0.037);
      V.add(k.build({ paint }, { cast: false }));
    }
    const board = (w, h, text, bg, fg, px = 150) => label(1024, Math.round((1024 * h) / w), (g, W, H) => { g.fillStyle = bg; g.fillRect(0, 0, W, H); g.strokeStyle = fg; g.lineWidth = 14; g.strokeRect(14, 14, W - 28, H - 28); g.fillStyle = fg; g.font = `900 ${px}px "YDH"`; g.fillText(text, W / 2, H / 2 + px * 0.04); }, { lit: true });
    const ground = (text, w, h, x, z, c, a = 1) => { const m = label(1024, Math.round((1024 * h) / w), (g, W, H) => { g.globalAlpha = a; g.fillStyle = c; g.font = `900 ${Math.round(H * 0.86)}px "YDH"`; g.fillText(text, W / 2, H / 2 + H * 0.03, W * 0.98); }), e = flat(new T.PlaneGeometry(w, h).rotateX(FLAT), m); e.position.set(x, 0.045, z); return e; };
    ground('起跑', 3, 1.5, 10.1, 9.7, WHT, 0.92); ground('卡丁車大賽', 8.6, 1.75, -6.6, 3.1, WHT, 0.85);

    // ───── 輪胎牆：紅白相間的甜甜圈，疊兩層。跟隔壁車道共用的地方不重複放 ─────
    const tyreG = new T.TorusGeometry(0.235, 0.135, 7, 12).rotateX(FLAT), W0 = [], W1 = []; for (const sd of [-1, 1]) { let lx = 99, lz = 99, c = 0; for (let i = 0; i < TRK.N; i++) { const x = TRK.x[i] - TRK.tz[i] * TYRE * sd, z = TRK.z[i] + TRK.tx[i] * TYRE * sd; if (Math.hypot(x - lx, z - lz) < 0.6 || dist(x, z) < TYRE - 0.12) continue; if ([...W0, ...W1].some(q => Math.hypot(q[0] - x, q[1] - z) < 0.5)) continue; lx = x; lz = z; (z > 11.6 ? W1 : W0).push([x, z, Math.floor(c++ / 3) % 2]); } }
    const stack = l => { const m = inst(tyreG, V.toy({ vertexColors: false, roughness: 0.62, key: 'tyre' }), l.length * 2, { cast: true, recv: true }); l.forEach(([x, z, c], i) => { for (const h of [0, 1]) { m.setMatrixAt(i * 2 + h, M.makeTranslation(x + (h ? Math.sin(i * 7) * 0.03 : 0), 0.13 + h * 0.25, z)); m.setColorAt(i * 2 + h, C.set(c ? '#f4f1e8' : '#d93a2e').multiplyScalar(h ? 1 : 0.86)); } }); return m; };
    stack(W0); const wallS = stack(W1); // wallS：靠鏡頭這一側，結果畫面會擋到腳，要收起來

    // ───── 場邊：龍門、維修區帳篷、彎道牌、三角錐、輪胎堆、揮旗的老師 ─────
    V.kit(k => {
      const gx = TRK.px(0, 0), gz = TRK.pz(0, 0); for (const z of [-4.75, 4.75]) { k.add('metal', G.cyl(0.11, 0.15, 3.5, 12), mx(gx, 1.75, gz + z), '#c9d0d8'); k.add('matte', G.box(0.7, 0.3, 0.7, 0.06), mx(gx, 0.15, gz + z), '#3b4a5c'); k.add('gloss', G.ball(0.2, 14, 10), mx(gx, 3.78, gz + z), YEL); }
      for (let i = 0; i < 20; i++) for (let j = 0; j < 2; j++) k.add('matte', G.box(0.36, 0.36, 9.5 / 20, 0.01, 1), mx(gx - 0.18 + j * 0.36, 3.42, gz - 4.75 + (i + 0.5) * (9.5 / 20)), (i + j) % 2 ? '#23262e' : WHT);
      const tent = (x, z, c) => { for (const a of [-1.45, 1.45]) for (const b of [-0.95, 0.95]) k.add('metal', G.cyl(0.045, 0.045, 1.9, 8), mx(x + a, 0.95, z + b), '#d3dadd'); k.add('matte', new T.ConeGeometry(2.35, 0.95, 4, 1, false, Math.PI / 4), mx(x, 2.38, z, 0, 0, 0, 0.98, 1, 0.68), c, { top: '#ffffff' }); for (const b of [-1.1, 1.1]) for (let i = 0; i < 8; i++) k.add('matte', G.box(0.4, 0.26, 0.04, 0.01, 1), mx(x - 1.4 + i * 0.4, 1.83, z + b), i % 2 ? '#ffffff' : c); k.add('matte', G.box(1.7, 0.07, 0.6, 0.02), mx(x, 0.72, z), '#d9b27c'); for (const a of [-0.7, 0.7]) k.add('metal', G.cyl(0.03, 0.03, 0.7, 6), mx(x + a, 0.35, z), '#8b93a1'); k.add('gloss', G.box(0.42, 0.28, 0.3, 0.05), mx(x - 0.4, 0.9, z), RED); k.add('metal', G.cyl(0.13, 0.13, 0.34, 14), mx(x + 0.35, 0.92, z), '#c9d0d8'); };
      tent(-4.3, -0.7, RED); tent(-27, 11.4, BLU); tent(26.6, 11.2, RED);
      const pile = (x, z, n = 4) => { for (let i = 0; i < n; i++) k.add('matte', G.tor(0.27, 0.13, 7, 14), mx(x + Math.sin(i * 5) * 0.04, 0.13 + i * 0.25, z, FLAT), i % 2 ? '#3a3e48' : INK); }, cone = (x, z) => { k.add('gloss', G.cone(0.2, 0.55, 14), mx(x, 0.32, z), '#ff8a3d'); k.add('gloss', G.cyl(0.115, 0.145, 0.1, 14), mx(x, 0.34, z), '#ffffff'); k.add('matte', G.box(0.46, 0.06, 0.46, 0.02), mx(x, 0.03, z), '#ff8a3d'); };
      for (const [x, z, n] of [[-6.6, -0.1, 4], [-7.2, 0.3, 3], [-6.6, 0.6, 2], [-2.1, -0.3, 3], [25.6, 5.6, 4], [26.2, 5.1, 3], [25.7, 4.8, 2], [-25.8, 7, 4], [-26.4, 6.6, 2]]) pile(x, z, n); for (const [x, z] of [[-1, 2.6], [-0.2, 3.2], [-1.2, 3.8], [15.4, -3.6], [15.5, -2.4], [15.4, -1.2], [15.2, 0], [4.6, -11.6], [5.6, -12.2], [6.6, -11.6], [25.4, -4], [25.4, -5.2], [25.4, -6.4], [-13, -9.4], [-12.4, -10.4], [-10.6, 2.2]]) if (dist(x, z) > 4.55) cone(x, z);
      const post = (x, z, w) => { for (const s of [-1, 1]) k.add('metal', G.cyl(0.05, 0.05, 1.3, 8), mx(x + s * w * 0.4, 0.65, z - 0.08), '#8b93a1'); }; for (const [x, z, w] of [[15.4, -15.8, 4.4], [-3.3, -15.8, 4.4], [-17, -7.6, 4.4]]) post(x, z, w);
    });
    const sign = (x, z, w, m) => { const b = V.mesh(G.box(w, 1.05, 0.1, 0.03), own(V.toy({ vertexColors: false, color: '#f4f1e8', roughness: 0.6, key: 'brd' }))); b.position.set(x, 1.15, z); b.rotation.x = -0.32; const e = new T.Mesh(new T.PlaneGeometry(w - 0.08, 0.97), m); e.position.z = 0.056; e.receiveShadow = true; b.add(e); }, arrows = label(1024, 230, (g, W, H) => { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { const x = 40 + i * 165; g.fillStyle = RED; g.beginPath(); g.moveTo(x + 90, 24); g.lineTo(x + 150, 24); g.lineTo(x + 60, H / 2); g.lineTo(x + 150, H - 24); g.lineTo(x + 90, H - 24); g.lineTo(x, H / 2); g.fill(); } }, { lit: true });
    sign(15.4, -15.8, 4.4, arrows); sign(-17, -7.6, 4.4, arrows); sign(-3.3, -15.8, 4.4, board(4.4, 1, '南部國小盃', BLU, '#ffffff', 150));
    const flagM = c => own(V.toy({ vertexColors: false, color: c, side: T.DoubleSide, roughness: 0.75, key: 'kflag', vs: 'float fx = position.x; transformed.z += sin(uTime * 7. - fx * 5.) * .13 * smoothstep(0., .9, fx);' })), chk = label(256, 176, (g, W, H) => { for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) { g.fillStyle = (i + j) % 2 ? '#1d2027' : '#ffffff'; g.fillRect((i * W) / 6, (j * H) / 4, W / 6 + 1, H / 4 + 1); } }, { lit: true }); chk.side = T.DoubleSide; const flagG = new T.PlaneGeometry(0.95, 0.65, 12, 4).translate(0.5, -0.36, 0), poleG = G.cyl(0.022, 0.022, 1.15, 6).translate(0, -0.4, 0), poleM = own(V.toy({ vertexColors: false, color: '#e9dcc0', roughness: 0.6, key: 'kpole' }));
    const crew = [[9, 15.2, 1, null], [5.5, -9.9, 4, YEL], [-13.6, -7.4, 7, YEL], [-2.3, 1.1, 2, '']].map(([x, z, look, c]) => { const a = V.npc(look), f = new T.Group(); if (c !== '') { const m = new T.Mesh(flagG, c ? flagM(c) : chk), p = new T.Mesh(poleG, poleM); m.castShadow = p.castShadow = true; f.add(m, p); f.position.set(0, -0.02, 0.05); f.rotation.set(Math.PI, 0, 0.2); a.bones[8].add(f); } return { a, x, z, fin: c === null, wave: c !== '' }; }); // 揮旗的老師：終點線的拿格子旗，彎道的拿黃旗；維修區還有一個

    // ───── 加速帶的箭頭、星星、油漬 ─────
    const chev = new T.Shape(); chev.moveTo(-0.95, -0.28); chev.lineTo(0, 0.34); chev.lineTo(0.95, -0.28); chev.lineTo(0.95, 0.06); chev.lineTo(0, 0.68); chev.lineTo(-0.95, 0.06); const arrow = inst(new T.ShapeGeometry(chev).rotateX(FLAT).rotateY(Math.PI), new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, ...po(14) }), PADS.length * 3), padAt = []; PADS.forEach(([s, l]) => { for (let j = 0; j < 3; j++) { const e = s - 0.75 + j * 0.66, m = TRK.k(e); at(e, l, 0.05); padAt.push(1); arrow.setMatrixAt(padAt.length - 1, M.compose(v, Q.setFromEuler(E.set(0, TRK.a[m], 0)), S.setScalar(1))); arrow.setColorAt(padAt.length - 1, C.set(YEL)); } });
    const sp5 = new T.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + Math.PI / 2, r = i % 2 ? 0.27 : 0.56; i ? sp5.lineTo(Math.cos(a) * r, Math.sin(a) * r) : sp5.moveTo(Math.cos(a) * r, Math.sin(a) * r); } sp5.closePath(); const starG = new T.ExtrudeGeometry(sp5, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 2 }).translate(0, 0, -0.08), stars = inst(starG, V.toy({ vertexColors: false, color: YEL, roughness: 0.22, emissive: '#c07800', emissiveIntensity: 0.75, key: 'kstar' }), STARS.length, { cast: true });
    const halo = inst(new T.RingGeometry(0.5, 0.64, 28).rotateX(FLAT), new T.MeshBasicMaterial({ color: '#fff0b0', transparent: true, opacity: 0.8, depthWrite: false, ...po(14) }), STARS.length);
    const blob = new T.Shape(); for (let i = 0; i <= 28; i++) { const a = (i / 28) * TAU, r = 0.98 + 0.13 * Math.sin(a * 3 + 1) + 0.08 * Math.sin(a * 5) + 0.06 * Math.cos(a * 2); i ? blob.lineTo(Math.cos(a) * r, Math.sin(a) * r) : blob.moveTo(Math.cos(a) * r, Math.sin(a) * r); } const oilG = new T.ShapeGeometry(blob).rotateX(FLAT), oilA = inst(oilG, new T.MeshStandardMaterial({ color: '#0d0b16', roughness: 0.06, metalness: 0.35, envMapIntensity: 1.7, ...po(16) }), 3), oilB = inst(oilG, new T.MeshBasicMaterial({ color: '#8d5bd6', transparent: true, opacity: 0.55, depthWrite: false, ...po(15) }), 3), oilC = inst(new T.RingGeometry(0.34, 0.46, 20, 1, 0.5, 2.2).rotateX(FLAT), new T.MeshBasicMaterial({ color: '#7fd8ff', transparent: true, opacity: 0.6, depthWrite: false, ...po(20) }), 3);

    // ───── 卡丁車：車頭朝 +Z。兩隊各一份合併好的車身，輪子、火焰、光圈用 InstancedMesh ─────
    const KS = 1.14, chassis = [0, 1].map(t => { const c = t ? WHT : RED, c2 = t ? BLU : WHT, c3 = t ? BLU : '#a81f18', k = new V.Kit(9);
      k.add('matte', G.box(0.84, 0.09, 1.66, 0.03), mx(0, 0.17, 0), INK); k.add('gloss', G.box(0.6, 0.24, 0.62, 0.1, 3), mx(0, 0.31, 0.62, 0.12), c, { ao: 0.15 }); k.add('gloss', G.box(0.2, 0.05, 0.6, 0.02), mx(0, 0.425, 0.62, 0.12), c2); // 底盤、車鼻
      k.add('gloss', G.box(1.26, 0.07, 0.27, 0.03), mx(0, 0.15, 0.93), c2); for (const s of [-1, 1]) { k.add('gloss', G.box(0.06, 0.22, 0.36, 0.02), mx(s * 0.62, 0.22, 0.91), c); k.add('gloss', G.box(0.27, 0.28, 0.74, 0.09, 3), mx(s * 0.47, 0.31, -0.03), c, { ao: 0.15 }); k.add('gloss', G.box(0.28, 0.07, 0.75, 0.03), mx(s * 0.472, 0.24, -0.03), c3); k.add('metal', G.cyl(0.055, 0.065, 0.42, 12), mx(s * 0.22, 0.4, -0.86, Math.PI / 2 - 0.12), '#c9d0d8'); k.add('matte', G.cyl(0.04, 0.04, 0.02, 10), mx(s * 0.22, 0.427, -1.075, Math.PI / 2 - 0.12), '#15171c'); k.add('metal', G.cyl(0.035, 0.035, 0.44, 8), mx(s * 0.43, 0.66, -0.82), '#8b93a1'); k.add('gloss', G.box(0.05, 0.24, 0.42, 0.02), mx(s * 0.62, 0.9, -0.86), c2); } // 前翼、側箱、排氣管、尾翼支架
      k.add('gloss', G.box(1.24, 0.06, 0.4, 0.025), mx(0, 0.9, -0.86, -0.16), c); k.add('matte', G.box(0.5, 0.12, 0.44, 0.05), mx(0, 0.25, -0.2), INK); k.add('matte', G.box(0.54, 0.5, 0.12, 0.06), mx(0, 0.5, -0.47, -0.16), INK); k.add('metal', G.box(0.46, 0.24, 0.26, 0.04), mx(0, 0.34, -0.66), '#8b93a1'); for (let i = 0; i < 3; i++) k.add('metal', G.box(0.48, 0.025, 0.28, 0.01, 1), mx(0, 0.29 + i * 0.07, -0.66), '#5b6270'); // 尾翼、座椅、引擎
      k.add('metal', G.cyl(0.025, 0.025, 0.42, 8), mx(0, 0.48, 0.33, -0.95), '#8b93a1'); k.add('gloss', G.tor(0.15, 0.03, 8, 20), mx(0, 0.62, 0.2, -0.62), INK); k.add('gloss', G.box(0.26, 0.04, 0.03, 0.01), mx(0, 0.62, 0.2, -0.62), '#8b93a1'); for (const z of [0.56, -0.58]) k.add('metal', G.cyl(0.04, 0.04, 1.0, 8), mx(0, 0.24, z, 0, 0, Math.PI / 2), '#8b93a1'); return k.build(V.M); }); // 方向盤、輪軸
    const numG = T.mergeGeometries([new T.PlaneGeometry(0.46, 0.36).rotateX(FLAT).rotateY(Math.PI).applyMatrix4(mx(0, 0.443, 0.65, 0.12)), new T.PlaneGeometry(0.52, 0.36).rotateX(FLAT).rotateY(Math.PI).applyMatrix4(mx(0, 0.936, -0.86, -0.16)), new T.PlaneGeometry(0.4, 0.26).rotateY(Math.PI / 2).translate(0.612, 0.33, -0.03), new T.PlaneGeometry(0.4, 0.26).rotateY(-Math.PI / 2).translate(-0.612, 0.33, -0.03)]);
    const K = ps.map((p, i) => {
      const g = new T.Group(), b = new T.Group(); g.add(b); for (const m of chassis[p.team].children) { const e = new T.Mesh(m.geometry, m.material); e.castShadow = e.receiveShadow = true; b.add(e); } const num = p.num ?? i + 1, d = new T.Mesh(numG, label(160, 120, (q, w, h) => { q.fillStyle = '#fffdf6'; q.beginPath(); q.roundRect(4, 4, w - 8, h - 8, 26); q.fill(); q.lineWidth = 9; q.strokeStyle = p.team ? BLU : '#1d2027'; q.stroke(); q.fillStyle = '#1d1b22'; q.font = '96px "YDH Num",Anton,Impact,sans-serif'; q.fillText(String(num), w / 2, h / 2 + 7); }, { lit: true, alpha: true })); b.add(d); g.scale.setScalar(KS); V.add(g);
      const a = V.actor(p); b.add(a.g); return { g, b, a, col: a.pal[4], ry: 0, roll: 0, pit: 0, dv: 0, spin: 0, steer: 0, em: 0, sk: 0, was: 0, wt: -9, bt: -9, nt: 0, fl: 0, lvl: 0, fin: 0, tt: 0 };
    });
    const wheelG = G.lathe([[0.001, -0.11], [0.13, -0.12], [0.2, -0.135], [0.255, -0.1], [0.262, 0], [0.255, 0.1], [0.2, 0.135], [0.13, 0.12], [0.001, 0.11]], 18).rotateZ(Math.PI / 2), wheels = inst(wheelG, V.toy({ vertexColors: false, color: '#24262d', roughness: 0.75, key: 'kwheel' }), N * 4, { cast: true, recv: true }), hubG = T.mergeGeometries([G.cyl(0.14, 0.14, 0.285, 14), G.box(0.07, 0.31, 0.24, 0.01, 1), G.box(0.24, 0.31, 0.07, 0.01, 1)].map(g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; })).rotateZ(Math.PI / 2), hubs = inst(hubG, V.toy({ vertexColors: false, color: '#ffffff', roughness: 0.35, key: 'khub' }), N * 4), AX = [[0.56, 0.56, 0.92], [-0.56, 0.56, 0.92], [0.57, -0.58, 1.06], [-0.57, -0.58, 1.06]]; ps.forEach((p, i) => { for (let j = 0; j < 4; j++) hubs.setColorAt(i * 4 + j, K[i].col); }); // 輪圈是每個人自己的重點色（跟鞋子一樣）
    const flameG = new T.ConeGeometry(0.15, 1, 10, 1, true).translate(0, 0.5, 0).rotateX(FLAT), flame = inst(flameG, new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false, transparent: true, opacity: 0.92, depthWrite: false, side: T.DoubleSide }), N * 4);
    const ring = inst(new T.RingGeometry(1.12, 1.3, 40).rotateX(FLAT), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false, ...po(18) }), N), ringOn = ps.map(() => false);
    const SKN = 420, skid = inst(new T.PlaneGeometry(0.19, 0.56).rotateX(FLAT), new T.MeshBasicMaterial({ color: '#15161b', transparent: true, opacity: 0.3, depthWrite: false, ...po(11) }), SKN); let skN = 0; // 煞車痕：固定數量輪流用
    const crown = V.kit(k => { k.add('gloss', G.cyl(0.24, 0.2, 0.13, 20), mx(0, 0.065, 0), YEL); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.add('gloss', G.cone(0.085, 0.24, 8), mx(Math.cos(a) * 0.19, 0.22, Math.sin(a) * 0.19), YEL); k.add('gloss', G.ball(0.045, 8, 6), mx(Math.cos(a) * 0.19, 0.35, Math.sin(a) * 0.19), i % 2 ? RED : '#58c4ff'); } }), podium = V.kit(k => { [[0, 0.56, YEL], [-1.6, 0.36, '#dfe5ea'], [1.6, 0.22, '#d9935a']].slice(0, N).forEach(([x, h, c]) => { k.add('gloss', G.box(1.5, h, 1.2, 0.05), mx(x, h / 2, 0), c, { ao: 0.15 }); k.add('matte', G.box(1.54, 0.06, 1.24, 0.02), mx(x, h, 0), '#fffdf6'); }); });
    const PX = -5, PZ = 12.2, starT = STARS.map(() => -9); let cx = 0, cz = 0, D = 52, ready = false, lead = -1, lastSeen = 0, winSeen = false, resOn = false; podium.position.set(PX, 0, PZ); podium.visible = false; if (N > 11) podium.add(...[-1, 1].map(s => { const k = new V.Kit(4), w = Math.max(1.5, Math.ceil((N - 11) / 2) * 1.35 + 0.3), x = s * (3.75 - 0.75 + w / 2); k.add('matte', G.box(w, 0.1, 0.8, 0.03), mx(x, 0.67, -1.9), '#d9b27c'); for (const e of [-1, 1]) k.add('matte', G.box(0.12, 0.64, 0.7, 0.02), mx(x + e * (w / 2 - 0.2), 0.32, -1.9), '#c79a62'); return k.build(V.M); }));
    V.light(0, 0, 30); V.world.focus(0, 90); // 植草只長在焦點附近，移到場外，草葉才不會從路面戳出來

    const sit = (a, k) => { // 坐在車裡：腿往前伸，身體跟著方向盤歪
      const s = k.steer; a.kk = 18; return a.z().r(0, -0.19, 0).j(9, -1.42, 0, 0.13).j(12, -1.42, 0, -0.13).j(10, 0.3).j(13, 0.3).j(1, 0.02 + k.pit * 0.8, s * 0.12, -s * 0.16).j(2, -0.06 - k.pit * 0.4, s * 0.4, -s * 0.1);
    };
    const view = {
      update(st, dt, mode, info = {}) {
        const res = mode === 'result', live = mode === 'play' || mode === 'replay', fx = dt > 0 && live, seenLap = st.last > 0;
        if (res && !resOn) { resOn = true; podium.visible = true; wallS.visible = false; for (const o of [flame, ring, crown, stars, halo]) o.visible = false; }
        for (let i = 0; i < N; i++) {
          const p = ps[i], k = K[i], a = k.a, fin = st.fin[i] > 0, sp = live ? Math.hypot(st.vx[i], st.vz[i]) : 0, sl = live ? st.sl[i] : 0, dr = live ? st.dr[i] : 0, hum = !p.bot; a.update(dt);
          if (res) { // 頒獎隊形：前三名站台子，其他人站兩邊，車停在後面
            const r = st.pos[i] - 1, w = info.win < 0 || info.win === p.team; if (a.g.parent !== V.root) V.root.add(a.g); let x, y = 0, z; if (r < 3) { x = r === 0 ? 0 : r === 1 ? -1.6 : 1.6; y = r === 0 ? 0.59 : r === 1 ? 0.39 : 0.25; z = 0.05; } else { const q = r - 3, sd = q % 2 ? 1 : -1, c = q >> 1, back = c >= 4; x = sd * (back ? 3.7 + (c - 4) * 1.25 : 3.05 + c * 1.25); z = back ? -1.9 : -0.35 - c * 0.12; if (back) y = 0.72; } // 站台子兩邊，人多第二排站長椅上，誰都不會被台子擋住
            a.at(PX + x, y, PZ + z, 0); w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; a.apply(dt);
            const n = Math.min(8, N), show = r < 8; k.g.visible = show; const cxr = PX + (r - (n - 1) / 2) * 1.85; k.g.position.set(cxr, 0, PZ - 5.2); k.g.rotation.y = 0.35; k.b.rotation.set(0, 0, 0); k.steer = 0; if (show) k.g.updateMatrix(); for (let j = 0; j < 4; j++) { if (show) { M.compose(v.set(AX[j][0], 0.25 * AX[j][2], AX[j][1]), Q.identity(), S.setScalar(AX[j][2])).premultiply(k.g.matrix); } else M.copy(HID); wheels.setMatrixAt(i * 4 + j, M); hubs.setMatrixAt(i * 4 + j, M); } continue;
          }
          k.roll = U.damp(k.roll, live ? U.clamp(st.yaw[i] * sp * 0.0055, -0.17, 0.17) : 0, 10, dt); const push = st.nt[i] > 0 ? -0.07 : 0; k.pit = U.damp(k.pit, live ? push : 0, 9, dt); k.dv = U.damp(k.dv, dr * 0.4, 9, dt); k.spin = sl > 0 ? U.easeOut(1 - sl / SLIP) * TAU * 2 : 0; k.steer = U.damp(k.steer, live && !fin ? U.clamp(st.yaw[i] * 0.34, -1, 1) : 0, 14, dt);
          const hit = st.t - Math.max(st.wt[i], st.bt[i]), jolt = live && hit < 0.35 ? Math.sin(hit * 40) * (1 - hit / 0.35) : 0, hum1 = Math.sin(st.t * 47 + i * 2) * 0.006 + (mode === 'title' || mode === 'try' ? Math.sin(a.t * 38) * 0.008 : 0), ry = st.h[i] + k.dv + k.spin;
          k.g.position.set(st.x[i], Math.abs(jolt) * 0.09, st.z[i]); k.g.rotation.y = ry; k.b.position.y = hum1; k.b.rotation.set(k.pit + jolt * 0.07, 0, k.roll + jolt * 0.06); k.g.updateMatrix(); k.was += (sp * dt) / 0.27;
          for (let j = 0; j < 4; j++) { const f = j < 2; M.compose(v.set(AX[j][0], 0.25 * AX[j][2], AX[j][1]), Q.setFromEuler(E.set(sl > 0 ? 0 : k.was % TAU, f ? k.steer * 0.5 - k.dv * 0.8 : 0, 0, 'YXZ')), S.setScalar(AX[j][2])).premultiply(k.g.matrix); wheels.setMatrixAt(i * 4 + j, M); hubs.setMatrixAt(i * 4 + j, M); }
          // 選手
          a.at(0, 0.03, -0.17, 0); sit(a, k); let grab = true;
          if (sl > 0) { a.j(3, -0.5, 0, 2.0).j(6, -0.5, 0, -2.0).j(4, -0.7).j(7, -0.7); grab = false; a.face = V.FACE.dizzy; } else if (live && fin) { const good = st.pos[i] <= Math.max(3, N / 2); if (good) { const u = Math.sin(a.t * 8 + i) * 0.25; a.j(3, -0.2, 0, 2.6 + u).j(6, -0.2, 0, -2.6 + u).j(4, -0.3).j(7, -0.3); grab = false; } a.face = good ? V.FACE.happy : V.FACE.sad; } else a.face = !live ? V.FACE.idle : st.t - st.wt[i] < 0.5 || st.t - st.bt[i] < 0.3 ? V.FACE.shock : st.nt[i] > 0 || st.tt[i] > 0 ? V.FACE.happy : dr ? V.FACE.effort : V.FACE.focus;
          if (!grab) a.kk = 26; a.apply(dt); if (grab && a.hop <= 0) { k.g.updateMatrixWorld(true); for (const s of [1, -1]) a.grab(s, k.b.localToWorld(v2.set(s * 0.14 * Math.cos(k.steer * 0.9), 0.63 - s * 0.1 * Math.sin(k.steer * 0.9), 0.17))); }
          // 氮氣火焰：外焰橘、內焰白藍，長度隨機抖
          const jet = live ? (st.nt[i] > 0 ? 1 : st.tt[i] > 0 ? 0.62 : st.pt[i] > 0 ? 0.4 : 0) : 0; k.fl = U.damp(k.fl, jet, 20, dt); for (let j = 0; j < 4; j++) { if (k.fl < 0.04) { flame.setMatrixAt(i * 4 + j, HID); continue; } const inn = j > 1, w = k.fl * (inn ? 0.6 : 1), l = w * (0.85 + 0.3 * Math.sin(st.t * 61 + j * 2 + i)) * (inn ? 0.7 : 1.15); M.compose(v.set(j % 2 ? 0.22 : -0.22, 0.43, -1.04), Q.setFromEuler(E.set(0, 0, 0)), S.set(w, w, l)).premultiply(k.g.matrix); flame.setMatrixAt(i * 4 + j, M); inn ? C.setRGB(2.2, 2.4, 3) : st.nt[i] > 0 ? C.setRGB(3.2, 1.1, 0.18) : st.tk[i] > 1 ? C.setRGB(0.4, 1.2, 3.2) : C.setRGB(3, 1.5, 0.3); flame.setColorAt(i * 4 + j, C); }
          // 腳下的光圈：真人玩家一直有（自己的重點色）；蓄力到位時變橘、變藍
          const lvl = dr ? (st.ch[i] >= T2 ? 2 : st.ch[i] >= T1 ? 1 : 0) : 0, on = (hum && !fin) || lvl > 0; if (on) { const pulse = lvl ? 1 + 0.07 * Math.sin(st.t * 30) : 1; ring.setMatrixAt(i, M.compose(v.set(st.x[i], 0.05, st.z[i]), Q.identity(), S.setScalar(pulse))); lvl === 2 ? C.setRGB(0.25, 0.9, 2.6) : lvl === 1 ? C.setRGB(2.6, 0.95, 0.1) : C.copy(k.col); ring.setColorAt(i, C); } else if (ringOn[i]) ring.setMatrixAt(i, HID); ringOn[i] = on;
          if (!fx) continue; // 以下是特效
          const bx = st.x[i] - Math.sin(ry) * 0.75, bz = st.z[i] - Math.cos(ry) * 0.75, grass = Math.abs(st.lat[i]) > HALF; k.em -= dt; k.sk -= sp * dt;
          if ((dr || sl > 0) && sp > 2.5) {
            if (k.em <= 0) { k.em = N > 10 ? 0.07 : 0.045; const w = V.w(bx, 0.08, bz, v2); V.fx.dust(w.x, w.y, w.z, 1, { c: lvl === 2 ? '#6fb8ff' : lvl === 1 ? '#ffab4a' : '#f4f4f6', s: 0.27, v: 0.7, up: 0.7 }); if (lvl) V.fx.pop(w.x, w.y + 0.05, w.z, lvl === 2 ? '#4aa8ff' : '#ff8a1f', 2, { v: 2.2, up: 1.4, s: 0.06, hdr: 3 }); }
            if (k.sk <= 0 && !grass) { k.sk = 0.36; const vd = Math.atan2(st.vx[i], st.vz[i]); for (const s of [-1, 1]) { skid.setMatrixAt(skN, M.compose(v.set(bx + Math.cos(ry) * 0.6 * s, 0.041, bz - Math.sin(ry) * 0.6 * s), Q.setFromEuler(E.set(0, vd, 0)), S.setScalar(1))); skN = (skN + 1) % SKN; } skid.instanceMatrix.needsUpdate = true; }
          } else if (grass && sp > 3 && k.em <= 0) { k.em = 0.09; const w = V.w(bx, 0.06, bz, v2); V.fx.dust(w.x, w.y, w.z, 1, { c: '#c9b57a', s: 0.2, v: 0.8 }); } else if (st.nt[i] > 0 && k.em <= 0) { k.em = 0.06; const w = V.w(bx, 0.4, bz, v2); V.fx.pop(w.x, w.y, w.z, '#ffb347', 1, { v: 1.4, up: 0.6, s: 0.08, hdr: 4 }); }
          if (st.nt[i] > k.nt + 0.5) { const w = V.w(bx, 0.2, bz, v2); V.fx.dust(w.x, w.y, w.z, 5, { c: '#ffffff', s: 0.22 }); if (hum) V.dir.shake(0.14); } k.nt = st.nt[i]; if (st.tt[i] > k.tt + 0.3 && st.tk[i] > 1) { const w = V.w(st.x[i], 0.1, st.z[i], v2); V.fx.ring(w.x, w.z, '#7cc4ff', 2.1, 0.08, 0.4); } k.tt = st.tt[i];
          if (st.wt[i] > k.wt) { k.wt = st.wt[i]; const m = TRK.k(st.s[i]), sg = Math.sign(st.lat[i]) * 0.9, w = V.w(st.x[i] - TRK.tz[m] * sg, 0.35, st.z[i] + TRK.tx[m] * sg, v2); V.fx.pop(w.x, w.y, w.z, '#2b2f38', 9, { v: 3, up: 2.2, s: 0.09, hdr: 1 }); V.fx.dust(w.x, 0.15, w.z, 4, { c: '#d9d2bf', s: 0.22 }); if (hum) V.dir.shake(0.22); } if (st.bt[i] > k.bt) { k.bt = st.bt[i]; const w = V.w(st.x[i], 0.5, st.z[i], v2); V.fx.pop(w.x, w.y, w.z, '#fff3c0', 6, { v: 2.6, s: 0.06, hdr: 2.4 }); }
          if (fin && !k.fin) { k.fin = 1; const w = V.w(TRK.px(0, 0), 3.2, TRK.pz(0, 0), v2); if (!winSeen) { winSeen = true; V.fx.confetti(w.x, w.y, w.z, 160, 8, { up: 1.4 }); V.stage.flash(0.4); V.dir.shake(0.25); } else V.fx.confetti(w.x, w.y, w.z, 22, 5, { up: 1 }); }
        }
        for (const m of [wheels, hubs, flame, ring]) m.instanceMatrix.needsUpdate = true; if (flame.instanceColor) flame.instanceColor.needsUpdate = true; if (ring.instanceColor) ring.instanceColor.needsUpdate = true;
        if (fx && seenLap && !lastSeen) { lastSeen = 1; V.stage.flash(0.5, [1, 0.9, 0.55]); V.dir.shake(0.2); }
        // 領先的人頭上有皇冠
        const L1 = st.order[0]; crown.visible = live && st.t > 1.5; if (crown.visible) { const k = K[L1], y = 1.72 * KS + 0.07 * Math.sin(st.t * 5); if (lead !== L1) { lead = L1; if (fx) { const w = V.w(k.g.position.x, y, k.g.position.z, v2); V.fx.pop(w.x, w.y, w.z, YEL, 8, { v: 1.6, s: 0.05 }); } } crown.position.set(k.g.position.x, y, k.g.position.z); crown.rotation.y = st.t * 2.2; }
        STARS.forEach(([s, l], j) => { const el = st.t - st.star[j], up = el < 0.22 ? 1 - el / 0.22 : el < 4 ? 0 : U.back((el - 4) / 0.35), k = Math.max(0, up); at(s, l, 0.78 + 0.1 * Math.sin(st.t * 3 + j) + (el < 0.22 ? el * 5 : 0)); const x = v.x, y = v.y, z = v.z; if (k < 0.02) stars.setMatrixAt(j, HID); else stars.setMatrixAt(j, M.compose(v, Q.setFromEuler(E.set(-0.72, Math.sin(st.t * 2.3 + j) * 0.75, st.t * 1.5 + j, 'YXZ')), S.setScalar(k * 1.2))); halo.setMatrixAt(j, k < 0.02 ? HID : M.compose(v2.set(x, 0.05, z), Q.identity(), S.setScalar(k))); if (fx && el >= 0 && st.star[j] > starT[j]) { starT[j] = st.star[j]; const w = V.w(x, y, z, v2); V.fx.pop(w.x, w.y, w.z, YEL, 14); } }); stars.instanceMatrix.needsUpdate = halo.instanceMatrix.needsUpdate = true;
        for (let j = 0; j < 3; j++) { const o = st.oil[j]; if (!o || res) { oilA.setMatrixAt(j, HID); oilB.setMatrixAt(j, HID); oilC.setMatrixAt(j, HID); continue; } const k = Math.max(0.01, U.back(U.sat((st.t - o.t) / 0.5))); Q.setFromEuler(E.set(0, o.id * 2.1, 0)); oilA.setMatrixAt(j, M.compose(v.set(o.x, 0.042, o.z), Q, S.setScalar(k * 0.92))); oilB.setMatrixAt(j, M.compose(v.set(o.x, 0.04, o.z), Q, S.setScalar(k * 1.06))); oilC.setMatrixAt(j, M.compose(v.set(o.x - 0.1, 0.046, o.z), Q, S.setScalar(k))); } oilA.instanceMatrix.needsUpdate = oilB.instanceMatrix.needsUpdate = oilC.instanceMatrix.needsUpdate = true;
        for (let j = 0; j < padAt.length; j++) { const u = 0.5 + 0.5 * Math.sin(st.t * 9 - (j % 3) * 1.5 + (live ? 0 : info.t || 0)); arrow.setColorAt(j, C.set(YEL).multiplyScalar(0.62 + 0.75 * u)); } arrow.instanceColor.needsUpdate = true;
        for (const [j, c] of crew.entries()) { const a = c.a, go = c.fin ? live && (st.t < 2.5 || st.first >= 0) : live; a.g.visible = !res; a.update(dt); a.at(c.x, 0, c.z, c.fin ? Math.PI : j === 3 ? 0.4 : 0.2); const w = Math.sin(a.t * (go ? 9 : 3) + j) * (go ? 0.5 : 0.15); if (c.wave) a.idle(0.6).j(6, -2.3, 0, -0.35 + w).j(7, -0.2).j(1, 0, w * 0.15); else live ? a.cheer(4) : a.idle(); a.face = V.FACE.happy; a.apply(dt); }
        V.world.excite = res ? 0.95 : !live ? 0.15 : st.first >= 0 ? 0.95 : seenLap ? 0.8 : 0.42;
        // ───── 鏡頭要框住誰：真人玩家（還在跑的）加上他們前面的路；沒有真人就框全部的車 ─────
        const hu = ps.some((p, i) => !p.bot && !st.fin[i]); let x0 = 99, x1 = -99, z0 = 99, z1 = -99; const inc = (x, z) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }; for (let i = 0; i < N; i++) { if ((hu && ps[i].bot) || (st.fin[i] && st.first >= 0 && st.order[N - 1] !== i && hu)) continue; inc(st.x[i], st.z[i]); if (!st.fin[i]) for (const e of [4, 8]) inc(TRK.px(st.s[i] + e, 0), TRK.pz(st.s[i] + e, 0)); }
        const f = frame(x0 - 2, x1 + 2, z0 - 5.6, z1 + 1.4), kd = ready ? (f[2] > D ? 4 : 1.1) : 99; if (dt > 0 || !ready) { cx = U.damp(cx, f[0], ready ? 4.5 : 99, dt || 1); cz = U.damp(cz, f[1], ready ? 4.5 : 99, dt || 1); D = U.damp(D, f[2], kd, dt || 1); ready = live || ready; }
        V.stage.shade(live ? cx : res ? PX : 0, 0, live ? cz : res ? PZ - 3 : 0, live ? Math.min(30, 4 * Math.ceil((D * 0.62) / 4)) : res ? 14 : 30);
      },
      cam(st, mode) {
        view.nameUp = mode === 'result' ? 0 : 0.62;
        if (mode === 'result') { const d = N <= 3 ? 8 : N <= 9 ? 10 : 12.3; V.lens(d, 18, 0.25); return V.shot([PX, 2.7, PZ + d - 0.6], [PX, N <= 3 ? 1.35 : 1.5, PZ - 1], 42); }
        if (mode === 'title' || mode === 'try') { const d = 38; V.lens(d, 34, 0.06); return V.shot([Math.sin(st.t * 0.2) * 0.6 - 0.5, d * SIN, d * COS + 4.6], [-0.5, 0, 4.6], FOV); }
        V.lens(D, 34, 0.06); return { ...V.shot([cx, D * SIN, cz + D * COS], [cx, 0, cz], FOV), k: 11 }; // 鏡頭只平移和遠近，角度固定：搖桿往上推永遠是往畫面遠處開
      }, names: true, nameUp: 0.62,
      end() { for (const m of junk) m.dispose(); for (const g of chassis) for (const m of g.children) m.geometry.dispose(); },
    };
    // 固定俯角 52 度，算「把這個範圍裝進畫面」要退多遠、對準哪裡。上面留給計分板、左邊留給排行榜，而且盡量不要拍到賽道以外的空地
    const PIT = (52 * Math.PI) / 180, SIN = Math.sin(PIT), COS = Math.cos(PIT), FOV = 32, TV = Math.tan((FOV * Math.PI) / 360), TH = (TV * 16) / 9, DMAX = 53, DMIN = 24, LIFT = -0.1, gk = sy => COS - SIN / Math.tan(PIT + Math.atan(-(sy - LIFT) * TV)), KT = gk(0.64), KB = gk(-0.9), KE = gk(-1), OUT = [0, 0, 0]; // gk(畫面高度)：畫面上那一條橫線，在地上離鏡頭中心多遠（乘上距離）
    const frame = (x0, x1, z0, z1) => {
      const zm = (z0 + z1) / 2, dz = (z1 - z0) / (KB - KT), wx = (x1 - x0) / (1.7 * TH); let d = U.clamp(Math.max(dz, wx + 1.5), DMIN, DMAX); const a = z1 - KB * d, b = z0 - KT * d; let z = (a + b) / 2; z = Math.max(Math.min(z, 17 - KE * d), -17.6 - KT * d);
      const hw = TH * (d - COS * (zm - z)), lo = -27.5 + hw, hi = 26.5 - hw; let x = (x0 + x1) / 2 - 0.07 * hw; x = lo < hi ? U.clamp(x, lo, hi) : -1.3; OUT[0] = x; OUT[1] = z; OUT[2] = d; return OUT;
    };
    return view;
  },
};
