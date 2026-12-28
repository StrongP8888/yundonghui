// 迷你高球：所有人的球同時在同一個洞上打，球會互撞。三洞由左往右：風車、彈珠台、火山。手指往後拉再放開（彈弓），球停了才能再打。
// 街機邏輯：只有「拉」一個動作；三洞各考一件事（等空檔、挑路線、抓力道）；先進洞的分多，還可以順手把別人的球撞飛；
// 太大力會「涮壺」彈出洞、太小力會滾回腳邊，剛好最難；最後一洞分數加倍，落後的隊還有機會翻盤。
// 座標：x 由左往右是前進方向，z 往鏡頭。三塊果嶺一次全部蓋好，換洞只是鏡頭平移。下面的機關位置都是「離果嶺中心多遠」。
const CX = [-20, 0, 20], HW = 8, HD = 4.5, FY = 0.5, BR = 0.23;                              /* 三塊果嶺中心的 x；半寬、半深；果嶺高度；球半徑 */
const V0 = 2, V1 = 12, MU = 3.3, GR = 14, CAN = 0.5, REST = 0.8;                             /* 出桿球速 = V0 + V1 × 力道；滾動減速度；空中重力；球速低於 CAN 就能打；撞邊框剩幾成 */
const HR = 0.36, FAST = 6, DISH = 1.05, SUCK = 4.6;                                          /* 進洞半徑；太快會涮壺的球速；洞口周圍的淺碟半徑和往洞裡滾的加速度 */
const HOLE = [[5.5, 1.3], [5.9, -0.5], [3.7, 0]];                                            /* 三個洞口的位置 */
const WX = 1, GZ = 1.2, GH = 1.25, WT = 0.17, ML = 2.85, MH = 2.95, MA = 0.34, MW = 1.05, TOW = [2.25, -0.05, 0.78], C45 = Math.SQRT1_2;   /* 風車洞：隔牆的 x、缺口中心和半寬、牆的半厚；葉片長、軸心高、葉片掃到地面的角度範圍、轉速；塔的位置和半徑 */
const BUMP = [[-2.7, -1.9], [-1.5, 1.1], [0.5, -2.7], [1.1, -0.2], [3.1, -2], [3.3, 1.2]], BMR = 0.52, POND = [0.9, 3.05, 2.7, 1.12];     /* 彈珠台：彈簧墊的位置和半徑；水池的中心和兩個半徑 */
const HILL = 3.3, RIM = 1, HILLH = 1.55, PIT = 0.5, GA = 8.2;                             /* 火山：山腳半徑、火山口半徑、山高、火山口往下凹多深、斜坡的重力 */
const LIM = 22, AFTER = 9, LEAST = 20, HOLD = 1, MOVE = 1.7, LAST = 1.6, NAME = ['風車', '彈珠台', '火山'], NO = ['第一洞', '第二洞', '最後一洞'], TIP = ['看準葉片的空檔再出桿', '避開彈簧墊和水池', '力道剛好才停得在山頂'];
const PLAY = 0, IN = 1, WET = 2;                                                            /* 球的狀態：場上、進洞、落水 */
const hillH = r => (r >= HILL ? 0 : r > RIM ? (HILLH * (HILL - r)) / (HILL - RIM) : HILLH - PIT * (1 - r / RIM)); // 離火山口 r 公尺的地面有多高
const groundAt = (lv, x, z) => FY + (lv === 2 ? hillH(Math.hypot(x - CX[2] - HOLE[2][0], z - HOLE[2][1])) : 0); // 地面高度：只有火山那一洞不是平的
export default {
  id: 'golf', name: '迷你高球', tag: '往後拉再放開', mode: 'pull', secs: 78, time: 'late', at: '17:40', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false, lift: -0.2,
  how: '手指往後拉再放開，把球打進洞。球停了才能再打',
  awards: [['一桿進洞獎', 'gfAce', 1, n => `一桿進洞 ${n} 次`], ['水鬼獎', 'gfWater', 3, n => `把球打進水裡 ${n} 次`], ['撞球高手獎', 'gfBump', 4, n => `把別人的球撞飛 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), idx = ps.map(p => team[p.team].indexOf(p));
    // ph：0 打球中、1 這一洞結束（停一下）、2 換洞中。lt：這一洞開始後幾秒，dl：幾秒結束。wa：風車角度。bh：每個彈簧墊上次被撞的時間
    // x、y、z、vx、vy、vz：球（x 是世界座標）；air 在空中；md 球的狀態；tm 狀態計時；rk 這一洞第幾個進；sh 這一洞打了幾桿；sk 總桿數；sc 個人分數；dx、dz 上一桿的方向；ns 出桿次數、nb 被撞飛次數、rb 滾回來次數、tp 換位置次數（畫面用來判斷「剛剛發生了」）
    // ev：畫面要放特效的事件 { id, t 時間, k 種類, x, y, z, i 選手 }；rec：每洞紀錄（第一個進洞的秒數、進洞人數、總桿數）
    const st = { t: 0, lv: 0, ph: 0, pt: 0, lt: 0, dl: LIM, over: 0, fin: 0, pts: [0, 0], wa: rng() * 6.28, bh: BUMP.map(() => -9), x: Z(), y: Z(FY), z: Z(), vx: Z(), vy: Z(), vz: Z(), air: Z(), md: Z(), tm: Z(), rk: Z(), sh: Z(), sk: Z(), sc: Z(), last: Z(), dx: Z(1), dz: Z(), ns: Z(), nb: Z(), rb: Z(), tp: Z(), ev: [], rec: [] };
    const px = Z(), pz = Z(), drv = Z(-1), vic = ps.map(() => null), cool = Z(), lip = Z(), top = Z(), hop = Z(), was = Z(1), log = { bump: 0, own: 0, lip: 0, cup: 0, back: 0, mill: 0, boing: 0, wet: 0, ace: 0, gift: 0, near: 0 }; // px、pz：上一桿的位置；hop：這一桿連撞幾個彈簧墊；drv：這顆球現在是被誰打動的；vic：被誰從多遠的地方撞開
    const bt = ps.map(() => ({ s: 0.1 + rng() * 0.8, c: 0, aim: 0, up: 0 })); let eid = 0;
    const ev = (k, i, x = st.x[i], y = st.y[i], z = st.z[i]) => { st.ev.push({ id: ++eid, t: st.t, k, x, y, z, i }); if (st.ev.length > 24) st.ev.shift(); };
    const hole = () => [CX[st.lv] + HOLE[st.lv][0], HOLE[st.lv][1]], dist = i => { const [hx, hz] = hole(); return Math.hypot(st.x[i] - hx, st.z[i] - hz); }, ground = (x, z) => groundAt(st.lv, x, z);
    const speed = i => Math.hypot(st.vx[i], st.vz[i]), busy = i => st.md[i] !== PLAY || !!st.air[i] || speed(i) > CAN || (st.lv === 2 && dist(i) < HILL - 0.05); // 山坡上的球一定還會滾，不算停
    const flip = rng() < 0.5 ? 1 : 0, COL = N <= 4 ? 1 : N <= 8 ? 2 : 3, slot = (i, lv) => { const q = idx[i] * 2 + ((ps[i].team + flip + lv + idx[i]) % 2), c = q % COL, rows = Math.ceil((KN * 2) / COL), gap = Math.min(2.2, 7 / Math.max(1, rows - 1 + (COL > 1 ? 0.5 : 0))); return [CX[lv] - 7.2 + c * 1.2 + (COL === 1 ? 0.6 : 0) + (lv === 2 ? 1 : 0), ((q - c) / COL - (rows - 1) / 2 + (COL > 1 ? (c % 2) * 0.5 - 0.25 : 0)) * gap + 0.25]; }; // 開球位置：人多就排兩三行、前後錯開；紅白交錯，每一洞對調、每一場抽籤誰先，才公平
    const line = lv => ps.forEach((p, i) => { [st.x[i], st.z[i]] = slot(i, lv); st.y[i] = FY; st.vx[i] = st.vy[i] = st.vz[i] = st.air[i] = st.md[i] = st.tm[i] = st.rk[i] = st.sh[i] = st.last[i] = st.dz[i] = lip[i] = top[i] = cool[i] = hop[i] = 0; st.dx[i] = 1; px[i] = st.x[i]; pz[i] = st.z[i]; drv[i] = -1; vic[i] = null; was[i] = 1; st.tp[i]++; Object.assign(bt[i], { c: 0.6 + rng() * 1.2, aim: 0, up: 0 }); });
    const open = () => { st.ph = 0; st.pt = st.lt = 0; st.dl = LIM; st.fin = 0; st.rec.push({ f: 0, n: 0, k: 0 }); env.pads(); };
    const give = (p, v) => { v *= st.lv === 2 ? 2 : 1; st.sc[p.i] += v; st.last[p.i] += v; st.pts[p.team] += v; return v; };
    const goal = p => { // 進洞：照順序 5、4、3、2 分，一桿進洞多 2 分
      const i = p.i, o = st.rec[st.lv], ace = st.sh[i] === 1, q = vic[i]; st.md[i] = IN; st.tm[i] = 0; st.air[i] = 0; st.rk[i] = ++st.fin; const v = give(p, ([5, 4, 3][st.fin - 1] ?? 2) + (ace ? 2 : 0)); o.n++; o.k += st.sh[i]; if (st.fin === 1) { o.f = st.lt; st.dl = Math.min(st.dl, Math.max(LEAST, st.lt + AFTER)); }
      if (ace) { log.ace++; env.note(p, 'gfAce'); } env.pop(p, ace ? '一桿進洞！' : `+${v}`, ace || st.fin === 1 ? 'big' : 'good'); env.fx(p, 'good', ace ? '一桿進洞！' : `第 ${st.fin} 個進洞！`); env.sfx(ace || st.fin === 1 ? 'win' : 'ding'); ev(ace ? 'ace' : 'in', i, ...[hole()[0], ground(...hole()), hole()[1]]);
      if (q && q.by !== i && drv[i] === q.by) { log.gift++; env.pop(ps[q.by], '送人進洞', 'bad'); } vic[i] = null; env.pads();
    };
    const shot = (p, x, y, pw) => { const i = p.i, v = V0 + V1 * K.sat(pw), l = Math.hypot(x, y) || 1; px[i] = st.x[i]; pz[i] = st.z[i]; st.dx[i] = x / l; st.dz[i] = -y / l; st.vx[i] = st.dx[i] * v; st.vz[i] = st.dz[i] * v; drv[i] = i; vic[i] = null; top[i] = hop[i] = 0; st.sh[i]++; st.sk[i]++; st.ns[i]++; was[i] = 1; env.sfx('crack'); if (pw > 0.8) env.sfx('whoosh'); ev('hit', i); env.pads(); }; // 畫面往上＝世界 -Z
    const bounce = (i, nx, nz, e) => { const d = st.vx[i] * nx + st.vz[i] * nz; if (d >= 0) return 0; st.vx[i] -= (1 + e) * d * nx; st.vz[i] -= (1 + e) * d * nz; return -d; };
    const seg = (i, x0, z0, x1, z1) => { const X = st.x[i], P = st.z[i], lx = x1 - x0, lz = z1 - z0, u = K.sat(((X - x0) * lx + (P - z0) * lz) / (lx * lx + lz * lz)), dx = X - x0 - lx * u, dz = P - z0 - lz * u, d = Math.hypot(dx, dz) || 1e-6, m = BR + WT; if (d >= m) return; st.x[i] += (dx / d) * (m - d); st.z[i] += (dz / d) * (m - d); if (bounce(i, dx / d, dz / d, REST) > 2) env.sfx('soft'); };
    const blade = a => { for (let k = 0; k < 4; k++) { const th = ((((a + k * 1.5708) % 6.2832) + 9.4248) % 6.2832) - 3.1416; if (Math.abs(th) < MA) return Math.tan(th) * (MH - 0.3); } return null; }; // 現在有沒有葉片掃過地面：回傳它在軌跡上的位置（沿著 -45 度那條線）
    line(0); open();

    const step = (p, dt) => { // 一顆球走一小步
      const i = p.i, c = CX[st.lv], [hx, hz] = hole(); cool[i] -= dt; lip[i] -= dt; let v = speed(i);
      if (st.air[i]) { st.vy[i] -= GR * dt; st.y[i] += st.vy[i] * dt; }
      else {
        let ax = 0, az = 0; const dx = hx - st.x[i], dz = hz - st.z[i], d = Math.hypot(dx, dz) || 1e-6;
        if (st.lv < 2) { if (d < DISH && v < FAST) { ax = (dx / d) * SUCK; az = (dz / d) * SUCK; } } else if (d < HILL) { const s = d > RIM ? (-HILLH / (HILL - RIM)) * GA : (PIT / RIM) * GA * 1.15; ax = (dx / d) * s; az = (dz / d) * s; if (d > RIM && d < HILL - 0.5) top[i] = Math.max(top[i], 1); }
        if (v < MU * dt && Math.hypot(ax, az) < MU) { st.vx[i] = st.vz[i] = 0; } else { const k = Math.max(0, 1 - (MU * dt) / (v || 1)); st.vx[i] = st.vx[i] * k + ax * dt; st.vz[i] = st.vz[i] * k + az * dt; }
      }
      if (!st.air[i] && !st.vx[i] && !st.vz[i]) { if (st.lv === 0) mill(p); return; }
      const y0 = ground(st.x[i], st.z[i]); st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt; const lx = st.x[i] - c, W = HW - BR, D = HD - BR; let hit = 0;
      if (Math.abs(lx) > W) { const s = Math.sign(lx); st.x[i] = c + s * W; hit = bounce(i, -s, 0, REST); } if (Math.abs(st.z[i]) > D) { const s = Math.sign(st.z[i]); st.z[i] = s * D; hit = Math.max(hit, bounce(i, 0, -s, REST)); } if (hit > 2) { env.sfx('soft'); if (hit > 5) ev('wall', i); }
      const g = ground(st.x[i], st.z[i]), low = st.y[i] < g + 0.4; if (st.air[i]) { if (st.y[i] <= g) { st.y[i] = g; if (st.vy[i] < -2.6) { st.vy[i] *= -0.38; st.vx[i] *= 0.8; st.vz[i] *= 0.8; ev('land', i); } else { st.air[i] = 0; st.vy[i] = 0; } } } else st.y[i] = g;
      if (st.lv === 0 && low) { seg(i, c + WX, -HD, c + WX, GZ - GH - WT); seg(i, c + WX, GZ + GH + WT, c + WX, HD); const dx = st.x[i] - c - TOW[0], dz = st.z[i] - TOW[1], d = Math.hypot(dx, dz) || 1e-6, m = TOW[2] + BR; if (d < m) { st.x[i] += (dx / d) * (m - d); st.z[i] += (dz / d) * (m - d); bounce(i, dx / d, dz / d, REST); } mill(p); }
      if (st.lv === 1 && low) {
        for (let k = 0; k < BUMP.length; k++) { const dx = st.x[i] - c - BUMP[k][0], dz = st.z[i] - BUMP[k][1], d = Math.hypot(dx, dz) || 1e-6, m = BMR + BR; if (d >= m) continue; const a = (rng() - 0.5) * 0.3, nx = (dx * Math.cos(a) - dz * Math.sin(a)) / d, nz = (dx * Math.sin(a) + dz * Math.cos(a)) / d, q = speed(i); st.x[i] = c + BUMP[k][0] + (dx / d) * m; st.z[i] = BUMP[k][1] + (dz / d) * m; bounce(i, nx, nz, 1); const w = K.clamp(q * 1.15, 5.2, 10) / (speed(i) || 1); st.vx[i] *= w; st.vz[i] *= w; st.bh[k] = st.t; log.boing++; env.sfx('boing'); ev('boing', i); if (++hop[i] === 3) env.pop(p, '連彈三下', 'good'); }
        if (!st.air[i] && ((st.x[i] - c - POND[0]) / POND[2]) ** 2 + ((st.z[i] - POND[1]) / POND[3]) ** 2 < 0.94) { st.md[i] = WET; st.tm[i] = 0.8; st.vx[i] = st.vz[i] = 0; vic[i] = null; log.wet++; env.note(p, 'gfWater'); env.pop(p, '噗通', 'bad'); env.fx(p, 'bad', '落水！'); env.sfx('splash'); ev('wet', i); env.pads(); return; }
      }
      const d = dist(i); v = speed(i);
      if (d < HR && low && lip[i] <= 0 && st.ph === 0) { if (v < FAST) return goal(p); lip[i] = 0.7; st.air[i] = 1; st.vy[i] = st.lv === 2 ? 4.2 : 3.2; const a = (rng() - 0.5) * 1.1, q = st.lv === 2 ? 0.95 : 0.6, x = st.vx[i], z = st.vz[i]; st.vx[i] = (x * Math.cos(a) - z * Math.sin(a)) * q; st.vz[i] = (x * Math.sin(a) + z * Math.cos(a)) * q; log.lip++; if (st.lv < 2) log.cup++; env.pop(p, st.lv === 2 ? '飛過頭' : '涮壺！', 'bad'); env.fx(p, 'bad', '太大力！'); env.sfx('boing'); ev('lip', i); }
      if (st.lv === 2 && top[i] === 1 && d > HILL + 0.1 && st.x[i] < c + HOLE[2][0] && st.vx[i] < 0) { top[i] = 2; st.rb[i]++; ev('rb', i); log.back++; env.pop(p, '滾回來了', 'bad'); env.fx(p, 'bad', '滾回來了'); env.sfx('fall'); }
    };
    const mill = p => { const i = p.i; if (cool[i] > 0 || st.y[i] > FY + 0.5) return; const s = blade(st.wa); if (s == null) return; const bx = CX[0] + WX - s * C45, bz = GZ - s * C45, d = Math.hypot(st.x[i] - bx, st.z[i] - bz); if (d > BR + 0.26) return; cool[i] = 0.5; st.vx[i] = -4.2 - rng() * 1.6; st.vz[i] = -2.2 + rng() * 1.8; st.vy[i] = 4.6; st.air[i] = 1; vic[i] = null; log.mill++; env.pop(p, '被打飛', 'bad'); env.fx(p, 'bad', '被風車打飛！'); env.sfx('bump'); ev('mill', i); env.pads(); }; // 葉片往左掃，把球整顆打回開球區
    const knock = (a, b) => { // 兩顆球相撞：等重彈性碰撞。跑得快的那顆是「撞人的」，它的主人要負責
      const dx = st.x[b] - st.x[a], dz = st.z[b] - st.z[a], d = Math.hypot(dx, dz); if (d >= BR * 2 || Math.abs(st.y[a] - st.y[b]) > BR * 1.6) return; const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0, k = (BR * 2 - d) / 2; st.x[a] -= nx * k; st.z[a] -= nz * k; st.x[b] += nx * k; st.z[b] += nz * k;
      const r = (st.vx[a] - st.vx[b]) * nx + (st.vz[a] - st.vz[b]) * nz; if (r <= 0) return; const va = speed(a), vb = speed(b), q = r * 0.97; st.vx[a] -= q * nx; st.vz[a] -= q * nz; st.vx[b] += q * nx; st.vz[b] += q * nz; if (r < 0.8) return;
      const [w, l] = va > vb ? [a, b] : [b, a], by = drv[w]; env.sfx('tick'); if (r > 2.5) { env.sfx('thud'); ev('clack', w, (st.x[a] + st.x[b]) / 2, st.y[a] + BR, (st.z[a] + st.z[b]) / 2); } if (by >= 0 && by !== l && Math.min(va, vb) < Math.max(va, vb) * 0.6) { drv[l] = by; vic[l] = { by, d: dist(l) }; }
    };
    const kicked = i => { const q = vic[i]; if (!q || dist(i) - q.d < 1.5) return; vic[i] = null; const p = ps[i], o = ps[q.by]; st.nb[i]++; env.fx(p, 'bad', '被撞飛！'); ev('bump', i); if (o.team === p.team) { log.own++; env.pop(o, '自己人！', 'bad'); } else { log.bump++; env.note(o, 'gfBump'); env.pop(o, '撞飛', 'good'); env.fx(o, 'good', '撞飛對手！'); } };

    // ── 電腦選手 ── s 是技術值（跟隊伍無關）。先想一下、瞄一下（瞄準線看得到），再走跟真人一樣的 input
    const clear = (x0, z0, x1, z1) => { const c = CX[1], lx = x1 - x0, lz = z1 - z0, L = lx * lx + lz * lz || 1; for (const [bx, bz] of BUMP) { const u = K.sat(((c + bx - x0) * lx + (bz - z0) * lz) / L); if (Math.hypot(x0 + lx * u - c - bx, z0 + lz * u - bz) < BMR + BR + 0.05) return 0; } for (let k = 1; k < 12; k++) { const x = x0 + (lx * k) / 12, z = z0 + (lz * k) / 12; if (((x - c - POND[0]) / (POND[2] + 0.3)) ** 2 + ((z - POND[1]) / (POND[3] + 0.3)) ** 2 < 1) return 0; } return 1; };
    const VIA = [[-4, 0], [-3.6, 2.4], [-0.6, -0.9], [-0.2, 1.3], [2.1, 1], [2.3, -1], [4.6, 0], [-4.6, -3.4], [-1, -3.6], [4.6, -3.2], [5, 2.8]];
    const pick = (p, b) => { // 決定往哪打、要多快：回傳 [目標 x, 目標 z, 到那裡還要剩多少球速]
      const i = p.i, c = CX[st.lv], [hx, hz] = hole(), x = st.x[i], z = st.z[i], lx = x - c;
      if (st.lv === 0) { if (lx > WX) return [hx, hz, 3]; const at = z + ((hz - z) * (WX - lx)) / (hx - x); if (Math.abs(at - GZ) < GH - 0.35 && lx < WX - 0.6) return [hx, hz, 3]; if (lx > WX - 1.3 && Math.abs(z - GZ) > 0.6) return [c + WX - 2.6, GZ, 0]; return [c + WX, GZ, 5]; }
      if (st.lv === 1) { if (clear(x, z, hx, hz) || rng() < 0.3 - 0.25 * b.s) return [hx, hz, 3]; let best = null, bv = 99; for (const [vx, vz] of VIA) { const X = c + vx, d = Math.hypot(X - x, vz - z); if (d < 1.2 || !clear(x, z, X, vz)) continue; const v = Math.hypot(X - hx, vz - hz) + (clear(X, vz, hx, hz) ? 0 : 3) + rng() * 2; if (v < bv) { bv = v; best = [X, vz, 0.6]; } } return best || [hx, hz, 3]; }
      return [hx, hz, 0];
    };
    const plan = (p, b) => {
      const i = p.i, [tx, tz, va] = pick(p, b), dx = tx - st.x[i], dz = tz - st.z[i], d = Math.hypot(dx, dz) || 1, sm = 1.15 - b.s; let v = va * va + 2 * MU * d; if (st.lv === 2) v = (2.6 + b.up) ** 2 + 2 * MU * Math.max(0, d - RIM) + (d > RIM ? 2 * GA * HILLH : 0);
      const a = Math.atan2(dz, dx) + K.gauss(rng) * (0.035 + 0.13 * sm), q = Math.sqrt(v) * (1 + K.gauss(rng) * (0.05 + 0.11 * sm) - (st.lv === 2 && !b.up ? 0.15 : 0)) * (rng() < 0.1 ? 1.7 : 1); b.ax = Math.cos(a); b.ay = -Math.sin(a); b.ap = K.clamp((q - V0) / V1, 0.09, 1); b.aim = b.a0 = 0.4 + rng() * 0.4; b.wob = (rng() - 0.5) * 1.1; b.wait = 1.5; b.te = K.gauss(rng) * 0.3 * sm;
    };

    return {
      st, log, bt, busy, get over() { return st.over > 0; },
      hud() {
        const left = Math.ceil(st.dl - st.lt), v = [0, 1].map(t => Math.min(99, Math.round((st.pts[t] * KN) / n[t]))), o = { a: v[0], b: v[1], unit: '分', tag: NO[st.lv], say: st.ph === 0 && st.lt > 2.6 ? '' : NAME[st.lv], tone: st.lv === 2 ? 'yel' : '' }; o.list = ps.map(p => [p, st.sc[p.i]]).sort((a, b) => b[1] - a[1] || st.sk[a[0].i] - st.sk[b[0].i] || a[0].i - b[0].i).map(([p, s]) => [p, String(s)]); if (!o.say) o.tag = '';
        if (st.over || (st.ph === 1 && st.lv === 2)) return { ...o, tag: v[0] === v[1] ? '同分' : '', say: v[0] === v[1] ? '桿數少的贏' : '三洞打完', tone: 'dark' }; if (st.ph === 1) return { ...o, say: '這洞結束', tone: 'dark' }; if (st.lv === 2 && st.ph === 0 && st.lt > 1.2 && st.lt < 2.6) return { ...o, say: '分數加倍' }; if (st.ph === 0 && left <= 5) return { ...o, tag: '', say: `還有${Math.max(1, left)}秒`, tone: 'stop' }; return o;
      },
      pad(p) { const i = p.i, m = st.md[i], o = { mode: 'pull', off: true }; return m === IN ? { ...o, big: '進', tone: 'win', hint: `進洞！第 ${st.rk[i]} 個` } : st.ph ? { ...o, big: '等', tone: 'next', hint: st.ph === 2 ? `${NAME[st.lv]}：${TIP[st.lv]}` : '這一洞結束，準備下一洞' } : m === WET ? { ...o, big: '濕', tone: 'stop', hint: '落水了，回到上一桿的位置' } : busy(i) ? { ...o, big: '等', hint: '球停了才能再打' } : { mode: 'pull', big: '拉', tone: 'go', hint: '往後拉瞄準，放開出桿' }; },
      input(p, e) { if (e.k !== 'pull' || st.ph || busy(p.i)) return; shot(p, e.x, e.y, e.p); },
      bot(p, dt) {
        const i = p.i, b = bt[i], a = p.an; if (st.ph || busy(i)) { a.b = a.x = a.y = 0; b.aim = 0; if (b.c < 0.2) b.c = 0.25 + rng() * 0.7 * (1.3 - b.s); return; }
        if (b.aim > 0) { // 瞄準中：方向從旁邊慢慢轉到定位、力道慢慢拉滿
          b.aim -= dt; const u = K.sat(b.aim / b.a0), w = b.wob * u * u, k = b.ap * (1 - 0.75 * u), c = Math.cos(w), s = Math.sin(w); a.b = 1; a.x = (b.ax * c - b.ay * s) * k; a.y = (b.ay * c + b.ax * s) * k; if (b.aim > 0) return;
          if (st.lv === 0 && b.wait > 0) { const d = (CX[0] + WX - st.x[i]) / (b.ax || 1e-3), v = V0 + V1 * b.ap, q = v * v - 2 * MU * d; if (d > 0 && d < 9 && q > 0) { const t = (v - Math.sqrt(q)) / MU + b.te; if (blade(st.wa + MW * t) != null) { b.wait -= dt; b.aim = 1e-4; return; } } } // 風車：算球滾到缺口的時候葉片在不在，會估錯
          a.b = 0; if (st.lv === 2) b.up = b.up || 0.01; this.input(p, { k: 'pull', x: b.ax, y: b.ay, p: b.ap }); if (st.lv === 2) b.up += 0.7; b.c = 0; return;
        }
        a.b = 0; if ((b.c -= dt) <= 0) plan(p, b);
      },
      update(dt) {
        st.t += dt; st.pt += dt; st.wa += MW * dt;
        if (st.ph === 1) { if (st.lv === 2) { if (st.pt > LAST) st.over = 1; } else if (st.pt > HOLD) { st.lv++; st.ph = 2; st.pt = st.lt = 0; line(st.lv); env.sfx('flip'); if (st.lv === 2) { env.sfx('boost'); env.say('最後一洞，分數加倍'); } env.pads(); } }
        else if (st.ph === 2) { if (st.pt > MOVE) { open(); env.sfx('whistle'); } }
        else {
          const w = st.dl - st.lt; st.lt += dt; const left = st.dl - st.lt; if (left <= 5 && Math.ceil(left) !== Math.ceil(w) && left > 0) env.sfx('tick');
          if (st.fin === N || left <= 0) { st.ph = 1; st.pt = 0; for (const p of ps) if (st.md[p.i] !== IN && dist(p.i) < 1.5) { log.near++; const v = give(p, 1); env.pop(p, `差一點 +${v}`, ''); } env.sfx(st.lv === 2 ? 'win' : 'good'); env.pads(); }
        }
        if (st.ph === 2) return;
        for (const p of ps) { const i = p.i; if (st.md[i] === PLAY) continue; st.tm[i] += st.md[i] === IN ? dt : -dt; if (st.md[i] === WET && st.tm[i] <= 0) { st.md[i] = PLAY; st.x[i] = px[i]; st.z[i] = pz[i]; st.y[i] = ground(px[i], pz[i]); drv[i] = -1; env.sfx('pop'); ev('back', i); env.pads(); } }
        const S = 3, h = dt / S; for (let k = 0; k < S; k++) { for (const p of ps) if (st.md[p.i] === PLAY) step(p, h); for (let a = 0; a < N; a++) if (st.md[a] === PLAY) for (let b = a + 1; b < N; b++) if (st.md[b] === PLAY) knock(a, b); }
        for (const p of ps) { const i = p.i; if (st.md[i] !== PLAY) continue; kicked(i); const b = busy(i) ? 1 : 0; if (b !== was[i]) { was[i] = b; env.pads(); } }
      },
      // 同分時總桿數少的贏：把平均桿數變成零頭（一桿 0.01 分），不會影響真正的分數差
      score() { const v = [0, 1].map(t => Math.round((st.pts[t] * KN) / n[t])), k = [0, 1].map(t => team[t].reduce((s, p) => s + st.sk[p.i], 0) / n[t]); const tb = v[0] === v[1] && v[0] > 0 && Math.abs(k[0] - k[1]) > 1e-4; /* 同分才比桿數；兩隊都 0 分就是平手，不然不出桿的那隊反而贏 */ return { team: v.map((x, t) => x - (tb ? k[t] / 100 : 0)), show: v.map(x => String(Math.min(99, x))), unit: tb ? '同分，桿數少的贏' : '分', eps: 1e-6, stat: new Map(ps.map((p, i) => [p, st.sc[i]])), statUnit: '分', statName: '拿下' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, CS = N <= 2 ? 1.34 : N <= 4 ? 1.18 : N <= 8 ? 0.96 : 0.82, HP = Math.PI / 2, TAU = Math.PI * 2, OFF = 0.36 + 0.3 * CS, own = [], keep = m => (own.push(m), m);
    const v = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(1, 1, 1), C = new T.Color(), UP = new T.Vector3(0, 1, 0);
    const RED = '#e2362a', WHT = '#fbf8f0', BLU = '#2f6fc4', YEL = '#ffd23f', WOOD = '#d9b27c', WOOD2 = '#c08f55', TURF = ['#4cba53', '#5ecb62'], LINE = ['#ff3b22', '#2563d8'], DECK = -HD - 1.25;
    const flat = g => g.rotateX(-HP), basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, k, cast = false) => { const e = new T.InstancedMesh(g, m, k); e.frustumCulled = false; e.castShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s = 1, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, S.setScalar(s))); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };

    // ── 三塊果嶺：架高的木頭台子、一條深一條淺的草皮、白色護欄、開球墊、洞口的淺碟 ──
    V.kit(k => {
      const disc = (x, z, r, c, y = 0.02) => k.add('paint', flat(new T.CircleGeometry(r, 44)), mx(x, FY + y, z), c);
      CX.forEach((c, j) => {
        k.add('matte', G.box(HW * 2 + 0.9, FY, HD * 2 + 0.9, 0.08), mx(c, FY / 2 - 0.02, 0), WOOD2, { ao: 0.35 }); for (let i = 0; i < 16; i++) k.add('matte', G.box(1.0, 0.06, HD * 2, 0.01), mx(c - HW + 0.5 + i, FY - 0.03, 0), TURF[i % 2]);
        for (let i = 0; i < 17; i++) k.add('matte', G.box(0.07, FY - 0.1, 0.05, 0.02), mx(c - HW + i, FY / 2, HD + 0.46), '#a87643');
        for (const s of [-1, 1]) { for (let i = 0; i < 8; i++) k.add('gloss', G.box(1.98, 0.34, 0.3, 0.1), mx(c - HW + 1 + i * 2, FY + 0.13, s * (HD + 0.15)), i % 4 === 3 ? [RED, BLU, '#f08a24'][j] : WHT); for (let i = 0; i < 5; i++) k.add('gloss', G.box(0.3, 0.34, 1.86, 0.1), mx(c + s * (HW + 0.15), FY + 0.13, -HD + 0.94 + i * 1.78), i === 2 ? [RED, BLU, '#f08a24'][j] : WHT); for (const q of [-1, 1]) k.add('gloss', G.ball(0.27, 16, 12), mx(c + s * (HW + 0.15), FY + 0.24, q * (HD + 0.15)), YEL); }
        const tx = c - 6.6 + (j === 2 ? 1 : 0); const tw = N > 8 ? 3.6 : 2.5; k.add('paint', flat(new T.PlaneGeometry(tw, 8.7)), mx(tx - 1.25 + tw / 2, FY + 0.012, 0), '#2f8f45'); k.add('paint', flat(new T.PlaneGeometry(0.09, 8.7)), mx(tx - 1.25 + tw, FY + 0.016, 0), '#ffffff'); for (let i = 0; i < 4; i++) k.add('paint', flat(new T.CircleGeometry(0.2, 3)), mx(tx - 0.88 + tw, FY + 0.016, -3.3 + i * 2.2), '#c9f0c0');
        if (j < 2) { const [hx, hz] = HOLE[j]; disc(c + hx, hz, DISH + 0.1, '#7ddb78', 0.014); disc(c + hx, hz, DISH * 0.72, '#97e88d', 0.018); disc(c + hx, hz, HR + 0.09, '#ffffff', 0.022); disc(c + hx, hz, HR + 0.01, '#12241a', 0.026); }
        // 觀眾木棧台：進洞的人站在這裡看
        k.add('matte', G.box(HW * 2 + 0.9, FY - 0.02, 1.35, 0.06), mx(c, FY / 2 - 0.01, DECK), WOOD, { ao: 0.3 }); for (let i = 0; i < 24; i++) k.add('matte', G.box(0.66, 0.05, 1.28, 0.02), mx(c - HW + 0.33 + i * 0.695, FY - 0.01, DECK), i % 2 ? '#e2bf8b' : '#d5ab72'); for (let i = 0; i < 9; i++) k.add('matte', G.cyl(0.05, 0.05, 0.75, 8), mx(c - HW + i * 2, FY + 0.35, DECK - 0.62), WHT); for (const y of [0.35, 0.7]) k.add('matte', G.cyl(0.035, 0.035, HW * 2, 8), mx(c, FY + y, DECK - 0.62, 0, 0, HP), WHT);
      });
      // 第一洞：紅白磚的隔牆、風車的塔
      { const c = CX[0] + WX, wall = (z0, z1) => { const m = Math.max(1, Math.round((z1 - z0) / 0.72)), l = (z1 - z0) / m; for (let i = 0; i < m; i++) k.add('gloss', G.box(WT * 2, 0.46, l - 0.02, 0.06), mx(c, FY + 0.2, z0 + (i + 0.5) * l), i % 2 ? WHT : RED); }; wall(-HD, GZ - GH); wall(GZ + GH, HD); for (const s of [-1, 1]) { k.add('gloss', G.cyl(0.2, 0.22, 0.62, 16), mx(c, FY + 0.28, GZ + s * (GH + 0.03)), YEL); k.add('gloss', G.ball(0.2, 14, 10), mx(c, FY + 0.6, GZ + s * (GH + 0.03)), YEL); }
        for (let i = 0; i < 3; i++) k.add('paint', flat(new T.CircleGeometry(0.26, 3)), mx(c - 2.4 + i * 0.62, FY + 0.016, GZ), '#d8f7cf');
        const x = CX[0] + TOW[0], z = TOW[1], H = MH; k.add('matte', G.lathe([[0, 0], [TOW[2] + 0.06, 0], [TOW[2] + 0.06, 0.2], [TOW[2] - 0.02, 0.24], [0.5, H - 0.35], [0, H - 0.35]], 10), mx(x, FY, z), '#fff4df', { ao: 0.12 }); for (const [y, r] of [[0.95, 0.72], [1.85, 0.625]]) k.add('gloss', G.tor(r, 0.05, 8, 28), mx(x, FY + y, z, HP), RED);
        k.at(mx(x, FY, z, 0, 0.2), q => { q.add('matte', G.box(0.46, 0.78, 0.12, 0.05), mx(0, 0.5, 0.71, -0.1), '#8a5a34'); q.add('gloss', G.ball(0.04), mx(0.14, 0.5, 0.79), YEL); q.add('matte', G.box(0.34, 0.36, 0.1, 0.04), mx(0, 1.42, 0.62, -0.1), '#fff'); q.add('matte', G.box(0.26, 0.28, 0.11, 0.03), mx(0, 1.42, 0.625, -0.1), '#58b4dc'); });
        k.at(mx(x, FY + H, z, 0, -Math.PI / 4), q => { q.add('gloss', G.box(1.02, 0.78, 1.5, 0.2), mx(0, 0, 0.18), '#c9372c'); q.add('gloss', G.cone(0.82, 0.72, 4), mx(0, 0.72, 0.1, 0, Math.PI / 4), '#a92a22'); q.add('gloss', G.ball(0.12), mx(0, 1.12, 0.1), YEL); q.add('metal', G.cyl(0.11, 0.11, 1.2, 12), mx(0, 0, 1.25, HP), '#8e99a6'); }); }
      // 第二洞：水池的沙邊
      k.add('paint', flat(new T.CircleGeometry(1, 48)), mx(CX[1] + POND[0], FY + 0.014, POND[1] - 0.02, 0, 0, 0, POND[2] + 0.2, 1, POND[3] + 0.2), '#f2dca4');
      for (const [bx, bz] of BUMP) disc(CX[1] + bx, bz, BMR + 0.24, '#3a9c47', 0.014);
      // 第三洞：火山
      { const x = CX[2] + HOLE[2][0], z = HOLE[2][1]; disc(x, z, HILL + 0.22, '#3f9e49', 0.014); k.add('matte', G.lathe([[HILL + 0.05, 0], [(HILL + RIM) / 2, HILLH / 2], [RIM + 0.04, HILLH - 0.02], [RIM, HILLH + 0.01]], 40), mx(x, FY, z), '#a5cf63', { top: '#e8683a' }); k.add('matte', new T.LatheGeometry([[RIM, HILLH + 0.01], [HR, HILLH - PIT * (1 - HR / RIM)]].map(p => new T.Vector2(...p)), 40), mx(x, FY, z), '#ffb03a', { top: '#ff6a2a' });
        for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.35, l = [1.3, 0.65, 1.0, 0.55, 1.5, 0.7, 1.15, 0.6][i], w = [0.24, 0.17, 0.2, 0.15, 0.26, 0.18, 0.22, 0.16][i], sl = Math.atan2(HILLH, HILL - RIM), at = (d, sx, sy, sz) => { const r = RIM + d * Math.cos(sl); return mx(x + Math.cos(a) * r, FY + HILLH - d * Math.sin(sl), z + Math.sin(a) * r).multiply(mx(0, 0, 0, 0, -a, 0)).multiply(mx(0, 0, 0, 0, 0, HP - sl)).multiply(mx(0, 0, 0, 0, 0, 0, sx, sy, sz)); }; k.add('gloss', G.cap(w, l, 6, 14), at(l / 2, 0.12, 1, 1), '#ff7a2a'); k.add('gloss', G.ball(w * 1.35, 16, 10), at(l, 0.13, 1.15, 1), '#ff7a2a'); k.add('gloss', G.cap(w * 0.45, l * 0.7, 6, 10), at(l * 0.35, 0.36, 1, 1), '#ffc23a'); } // 岩漿：貼著山坡流下來，尾端比較胖
        k.add('gloss', G.tor(RIM + 0.02, 0.1, 10, 40), mx(x, FY + HILLH - 0.01, z, HP), '#ff7a2a');
        k.add('glow', new T.RingGeometry(HR - 0.01, HR + 0.09, 40).rotateX(-HP), mx(x, FY + HILLH - PIT * (1 - HR / RIM) + 0.02, z), '#fff0b0'); k.add('matte', flat(new T.CircleGeometry(HR, 40)), mx(x, FY + HILLH - PIT * (1 - HR / RIM) + 0.012, z), '#2a0f0a'); }
      // 果嶺之間和外圍：灌木、大高爾夫球、球具袋、小石頭
      const bush = (x, z, r, i) => { k.add('matte', G.puff(r, 2, 0.12, i), mx(x, r * 0.62, z), ['#3f9b4a', '#4caf57', '#358a42'][i % 3], { ao: 0.3 }); k.add('matte', G.puff(r * 0.7, 2, 0.12, i + 4), mx(x + r * 0.8, r * 0.45, z + 0.15), '#57b862', { ao: 0.3 }); };
      [[-9.9, -2.4, 0.6], [-10.2, 3.2, 0.7], [10.1, -2.4, 0.6], [9.8, 3.4, 0.8], [-29.6, -3, 0.8], [-29.7, 3, 0.7], [29.8, -2.4, 0.6], [29.7, 3.2, 0.8]].forEach(([x, z, r], i) => bush(x, z, r, i));
      for (const x of [-10, 10]) { k.add('gloss', G.cyl(0.14, 0.34, 0.6, 16), mx(x, 0.3, 0), YEL); k.add('gloss', G.ball(0.72, 26, 18), mx(x, 1.22, 0), '#ffffff'); for (let i = 0; i < 46; i++) { const b = 1 - (2 * (i + 0.5)) / 46, a = i * 2.39996, s = Math.sqrt(1 - b * b); k.add('matte', G.ball(0.07, 8, 6), mx(x + Math.cos(a) * s * 0.69, 1.22 + b * 0.69, Math.sin(a) * s * 0.69), '#d5dde4'); } }
    });

    // 洞名牌：自己畫的貼圖，立在每塊果嶺後面的右邊
    const sign = (a, b, c) => { const e = document.createElement('canvas'); e.width = 640; e.height = 200; const g = e.getContext('2d'); g.fillStyle = '#fffaf0'; g.beginPath(); g.roundRect(4, 4, 632, 192, 34); g.fill(); g.fillStyle = c; g.beginPath(); g.roundRect(16, 16, 608, 168, 26); g.fill(); g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillStyle = '#fffaf0'; g.font = '900 56px "YDH"'; g.fillText(a, 320, 52); g.font = '900 96px "YDH"'; g.fillText(b, 320, 128); const t = keep(new T.CanvasTexture(e)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return keep(new T.MeshBasicMaterial({ map: t, transparent: true })); };
    CX.forEach((c, j) => { const x = c + 5.3, z = DECK - 1.15; V.kit(k => { for (const s of [-1, 1]) k.add('matte', G.cyl(0.07, 0.08, 2.3, 10), mx(x + s * 1.35, 1.15, z), WOOD2); k.add('matte', G.box(3.5, 1.14, 0.12, 0.05), mx(x, 2.05, z), WOOD); }); const m = V.mesh(new T.PlaneGeometry(3.3, 1.03), sign(NO[j], NAME[j], [RED, BLU, '#e07a14'][j]), { cast: false }); m.position.set(x, 2.05, z + 0.08); });

    // 會動的道具：風車葉片、彈簧墊、水、旗子、小鴨
    const mill = V.kit(k => { for (let q = 0; q < 4; q++) k.at(mx(0, 0, 0, 0, 0, q * HP), e => { e.add('matte', G.box(0.13, ML - 0.1, 0.1, 0.03), mx(0, -ML / 2, 0), '#8a5a34'); e.add('matte', G.box(0.66, ML - 0.85, 0.05, 0.02), mx(0, -ML / 2 - 0.32, 0.02), q % 2 ? '#ff6b57' : '#fffaf0'); for (const s of [-1, 1]) e.add('matte', G.box(0.06, ML - 0.8, 0.1, 0.02), mx(s * 0.34, -ML / 2 - 0.32, 0.03), '#8a5a34'); for (let i = 0; i < 6; i++) e.add('matte', G.box(0.72, 0.06, 0.1, 0.02), mx(0, -0.74 - i * 0.405, 0.03), '#8a5a34'); }); k.add('gloss', G.cyl(0.3, 0.3, 0.24, 20), mx(0, 0, 0.08, HP), YEL); k.add('gloss', G.ball(0.17, 14, 10), mx(0, 0, 0.24), RED); }); mill.position.set(CX[0] + WX, FY + MH, GZ); mill.rotation.order = 'YXZ'; mill.rotation.y = -Math.PI / 4;
    const bumps = BUMP.map(([x, z], j) => { const c = [RED, '#ffb01f', '#8b5cf0', '#ff5fa2', '#18a8c9', '#ff7a2a'][j], g = V.kit(k => { for (let q = 0; q < 3; q++) k.add('metal', G.tor(0.34, 0.045, 8, 24), mx(0, 0.06 + q * 0.09, 0, HP), '#c3ccd6'); k.add('gloss', G.cyl(BMR, BMR, 0.2, 30), mx(0, 0.38, 0), c); k.add('gloss', G.tor(BMR - 0.02, 0.07, 10, 32), mx(0, 0.38, 0, HP), '#ffffff'); k.add('gloss', new T.SphereGeometry(BMR - 0.08, 26, 10, 0, TAU, 0, HP), mx(0, 0.46, 0, 0, 0, 0, 1, 0.42, 1), c); k.add('gloss', new T.CircleGeometry(0.17, 5).rotateX(-HP), mx(0, 0.67, 0), YEL); }); g.position.set(CX[1] + x, FY, z); return g; });
    const wm = keep(V.toy({ vertexColors: false, color: '#35b4ec', roughness: 0.14, world: true, key: 'gfwater', rim: 0.7, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6,
      fs: `{ vec2 q = vW.xz; vec2 d = vec2(vn(q * 1.6 + uTime * .5), vn(q * 1.6 - uTime * .4 + 7.)) - .5; float c = abs(vn(q * 2.2 + d * 2. + uTime * .35) - .5) + abs(vn(q * 2.4 - d * 2. - uTime * .3 + 3.) - .5); diffuseColor.rgb += vec3(.5, .62, .6) * smoothstep(.17, .02, c) * .6; diffuseColor.rgb *= .9 + .2 * vn(q * .8 + uTime * .1); }`,
      fsN: `{ vec2 q = vW.xz * 2.2; float e = .12, t = uTime * .8; float a = vn(q + t), b = vn(q + vec2(e, 0.) + t), c = vn(q + vec2(0., e) + t); vec3 nw = normalize(vec3((a - b) * 1.3, 1., (a - c) * 1.3)); normal = normalize((viewMatrix * vec4(nw, 0.)).xyz); }` }));
    const water = V.mesh(flat(new T.CircleGeometry(1, 56)), wm, { cast: false }); water.scale.set(POND[2], 1, POND[3]); water.position.set(CX[1] + POND[0], FY + 0.03, POND[1]);
    const duck = V.kit(k => { k.add('gloss', G.ball(0.55, 20, 14), mx(0, 0.18, 0, 0, 0, 0, 1.2, 0.75, 0.95), '#ffd83d'); k.add('gloss', G.ball(0.36, 18, 12), mx(0.34, 0.72, 0), '#ffd83d'); k.add('gloss', G.cone(0.15, 0.3, 12), mx(0.74, 0.68, 0, 0, 0, -HP, 1, 1, 1.3), '#ff8a2e'); k.add('gloss', G.cone(0.2, 0.42, 10), mx(-0.66, 0.38, 0, 0, 0, 0.9), '#ffd83d'); for (const q of [-1, 1]) { k.add('gloss', G.ball(0.055), mx(0.58, 0.83, q * 0.19), '#1b1b22'); k.add('gloss', G.ball(0.26), mx(-0.08, 0.28, q * 0.48, 0, 0, 0, 1.2, 0.7, 0.5), '#ffc51f'); } }); duck.scale.setScalar(0.62);
    const flags = CX.map((c, j) => { const g = V.kit(k => { for (let q = 0; q < 6; q++) k.add('gloss', G.cyl(0.045, 0.045, 0.34, 10), mx(0, 0.17 + q * 0.34, 0), q % 2 ? RED : WHT); k.add('gloss', G.ball(0.09), mx(0, 2.08, 0), YEL); }), sh = new T.Shape(); sh.moveTo(0, 0); sh.lineTo(1.05, -0.3); sh.lineTo(0, -0.62); const f = new T.Mesh(new T.ShapeGeometry(sh), keep(V.toy({ vertexColors: false, color: [RED, '#2f6fc4', '#ff9a1f'][j], side: T.DoubleSide, roughness: 0.6, key: 'gflag' }))); f.castShadow = true; f.position.y = 1.98; g.add(f); g.position.set(c + HOLE[j][0], groundAt(j, c + HOLE[j][0], HOLE[j][1]) + 0.02, HOLE[j][1]); return { g, f, w: 0 }; });

    // 球：紅隊紅底白條，白隊白底藍點；滾起來看得出在轉
    const ballG = t => { const g = new T.SphereGeometry(BR, 26, 18).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3), a = C.clone(), b = C.clone(); a.set(t ? '#ffffff' : '#f0372a'); b.set(t ? '#2563d8' : '#fff6e8'); for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 / BR, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / BR, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3 / BR, on = t ? Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) > 0.9 : Math.abs(y) < 0.16, q = on ? b : a; for (let k = 0; k < 3; k++) c.set([q.r, q.g, q.b], (i + k) * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
    const bm = keep(V.toy({ roughness: 0.25, key: 'gfball', rim: 1.4 })), balls = [0, 1].map(t => inst(ballG(t), bm, 16, true)), trail = inst(new T.SphereGeometry(BR, 12, 8), basic({ opacity: 0.4 }), 110), dots = inst(flat(new T.CircleGeometry(0.1, 14)), mark({ opacity: 0.95 }), 16 * 26), heads = inst(flat(new T.CircleGeometry(0.3, 3)), mark({ opacity: 1 }), 34), ready = inst(flat(new T.RingGeometry(0.34, 0.42, 30)), mark({ opacity: 0.95, polygonOffsetFactor: -6 }), 32), ALL = [...balls, trail, dots, heads, ready], roll = ps.map(() => new T.Quaternion());
    // 推桿：掛在角色身上，繞著肩膀前面的一點擺動
    const putterG = (() => { const k = new V.Kit(3), c = Math.cos(0.42), s = Math.sin(0.42), at = d => mx(0, -d * c, d * s, -0.42); k.add('a', G.cyl(0.022, 0.018, 0.66, 8), at(0.5), '#dfe6ee'); k.add('a', G.cyl(0.036, 0.03, 0.26, 10), at(0.2), '#2b2f38'); k.add('a', G.box(0.3, 0.1, 0.11, 0.03), mx(0, -0.84 * c + 0.02, 0.84 * s), '#ffb01f'); return k.build({ a: keep(V.toy({ roughness: 0.35, key: 'gput' })) }).children[0]; })();
    const A = ps.map(p => V.actor(p)), club = A.map(a => { const m = new T.Mesh(putterG.geometry, putterG.material); m.castShadow = true; m.position.set(0, 0.86, 0.13); a.g.add(m); return m; }), staff = V.npc(4);
    const W = ps.map((p, i) => ({ x: game.st.x[i], z: game.st.z[i] - OFF, y: FY, ry: 0, f: Math.PI, ph: 0, sp: 0, sw: 9, sg: 1, bk: 0, ns: 0, nb: 0, rb: 0, tp: game.st.tp[i], mood: 0, md: '' })); for (const a of A) a.g.scale.setScalar(CS);
    const podium = V.kit(k => { k.add('matte', G.box(11.6, 0.3, 4, 0.08), mx(0, 0.15, 0), '#dfeaf4', { ao: 0.2 }); for (const s of [-1, 1]) { k.add('matte', G.box(5.6, 0.05, 3.7, 0.02), mx(s * 2.85, 0.29, 0), s < 0 ? '#ff9a8d' : '#8db9ee'); k.add('matte', G.box(5.2, 0.45, 1.5, 0.08), mx(s * 2.85, 0.5, -1.05), s < 0 ? '#e2574a' : '#4a86d4'); } }), PDX = 20, PDZ = 10.2; podium.position.set(PDX, 0, PDZ); podium.visible = false;
    let lv = -1, seen = 0, vt = 0, cx = CX[0], smoke = 0; V.light(CX[0], 0, 11);
    const stand = (st, i, w) => { // 站在球的哪一邊：跟瞄準方向垂直，優先站在遠離鏡頭那一側，臉才會朝觀眾、也不擋球
      const an = ps[i].an, on = an && an.b & 1 && Math.hypot(an.x, an.y) > 0.03, dx = on ? an.x : st.dx[i], dz = on ? -an.y : st.dz[i]; if (!on && !st.sh[i]) return Math.PI; const l = Math.hypot(dx, dz) || 1, a = Math.atan2(dz / l, -dx / l), b = a + Math.PI, near = q => Math.cos(q) + 0.35 * Math.cos(q - w.f) * -1; return near(a) < near(b) ? a : b; };
    const over = (st, x, z) => { // 角色腳下的高度：踩過護欄、隔牆、彈簧墊會墊高，走進水池會變矮
      let y = groundAt(st.lv, x, z); const c = CX[st.lv], lx = x - c; if (Math.abs(z) > HD - 0.05 && Math.abs(z) < HD + 0.4) y += 0.3; if (st.lv === 0 && Math.abs(lx - WX) < 0.4 && Math.abs(z - GZ) > GH - 0.1) y += 0.44; if (st.lv === 1) { for (const [bx, bz] of BUMP) if (Math.hypot(lx - bx, z - bz) < BMR + 0.12) y += 0.62; if (((lx - POND[0]) / POND[2]) ** 2 + ((z - POND[1]) / POND[3]) ** 2 < 0.95) y -= 0.3; } return y; };
    const fxs = e => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, e.y, e.z, v2), x = q.x, y = q.y, z = q.z, tc = e.i >= 0 && ps[e.i].team ? '#8fc1ff' : '#ff8375';
      if (e.k === 'hit') { V.fx.dust(x, y + 0.05, z, 3, { c: '#d9f5cf', s: 0.12 }); } else if (e.k === 'wall') V.fx.dust(x, y + 0.1, z, 3, { c: '#ffffff', s: 0.12 }); else if (e.k === 'land') V.fx.dust(x, y + 0.05, z, 5, { c: '#d9f5cf', s: 0.15 });
      else if (e.k === 'clack') { V.fx.pop(x, y, z, '#ffffff', 8, { v: 3, s: 0.06 }); V.fx.ring(x, z, '#ffffff', 0.7, y, 0.3); } else if (e.k === 'bump') { V.fx.pop(x, y + 0.2, z, '#ffd23f', 14, { v: 3.6, s: 0.075 }); V.fx.pop(x, y + 0.2, z, tc, 10, { v: 3 }); V.dir.shake(0.14); }
      else if (e.k === 'boing') { V.fx.pop(x, y + 0.3, z, '#ffe15a', 8, { v: 3.4, s: 0.06 }); V.fx.ring(x, z, '#ffffff', 1, y + 0.05, 0.35); } else if (e.k === 'mill') { V.fx.pop(x, y + 0.4, z, '#ffffff', 14, { v: 4.2, up: 2.4, s: 0.07 }); V.fx.dust(x, y + 0.2, z, 7, { c: '#ffffff', s: 0.2, v: 2 }); V.dir.shake(0.18); }
      else if (e.k === 'lip') { V.fx.pop(x, y + 0.2, z, '#ffffff', 10, { v: 2.6, up: 2.2, s: 0.06 }); V.fx.ring(x, z, '#ffffff', 0.9, y + 0.05, 0.4); } else if (e.k === 'back') V.fx.dust(x, y + 0.2, z, 5, { c: '#ffffff', s: 0.17 });
      else if (e.k === 'wet') { V.fx.pop(x, y + 0.1, z, '#bfe9ff', 20, { v: 2.6, up: 4.2, g: 11, s: 0.08, hdr: 1.2 }); V.fx.pop(x, y + 0.1, z, '#ffffff', 10, { v: 1.4, up: 5.4, g: 11, s: 0.065, hdr: 1.2 }); V.fx.ring(x, z, '#ffffff', 1.1, y + 0.06, 0.6); }
      else if (e.k === 'in' || e.k === 'ace') { const ace = e.k === 'ace', j = game.st.lv; flags[j].w = 1; V.fx.ring(x, z, '#ffffff', 1.4, y + 0.06, 0.5); if (j === 2) { for (const [c, n, u] of [['#ff6a1f', 26, 7], ['#ffd23f', 18, 8.5], ['#ff3b1a', 14, 5.5]]) V.fx.pop(x, y + 0.2, z, c, ace ? n * 2 : n, { v: 2.2, up: u, g: 9, s: 0.12 }); V.fx.dust(x, y + 0.4, z, 8, { c: '#8d7f7a', s: 0.4, up: 3.2, v: 0.8 }); V.dir.shake(ace ? 0.4 : 0.2); } else { V.fx.pop(x, y + 0.2, z, '#ffd23f', 14, { v: 3, up: 3 }); V.fx.confetti(x, y + 0.6, z, ace ? 90 : 26, 1.4, { up: 3.4 }); } if (ace) { V.fx.confetti(x, y + 1.5, z, 90, 4, { up: 4 }); V.stage.flash(0.16); V.dir.shake(0.3); } }
    };

    return {
      names: true, nameUp: -0.12,
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, fxOn = dt > 0 && live; vt += dt; podium.visible = res; for (const m of ALL) m.count = 0; Q.identity();
        const key = res ? 9 : st.lv; if (key !== lv) { lv = key; res ? V.light(PDX, PDZ, 9) : V.light(CX[lv], -0.3, 11); }
        for (const e of st.ev) if (e.id > seen) { seen = e.id; if (fxOn) fxs(e); }
        mill.rotation.z = -(st.wa + (rest || res ? vt * MW : 0)); bumps.forEach((g, j) => { const u = st.t - st.bh[j], k = u < 0.5 ? Math.cos(u * 26) * Math.exp(-u * 7) : 0; g.scale.set(1 + 0.24 * k, 1 - 0.42 * k, 1 + 0.24 * k); });
        { const a = vt * 0.35; duck.position.set(CX[1] + POND[0] + Math.cos(a) * 1.5, FY - 0.02 + Math.sin(vt * 1.7) * 0.03, POND[1] + Math.sin(a) * 0.35); duck.rotation.y = -a - HP; duck.rotation.z = Math.sin(vt * 1.9) * 0.06; }
        flags.forEach((o, j) => { o.w = Math.max(0, o.w - dt * 0.8); o.g.rotation.z = Math.sin(vt * 24) * 0.22 * o.w; o.f.rotation.y = Math.sin(vt * 2.2 + j) * 0.22 - 0.1; });
        if (dt > 0 && (st.lv === 2 || res) && (smoke -= dt) < 0) { smoke = 0.13; const q = V.w(CX[2] + HOLE[2][0], FY + HILLH + 0.3, HOLE[2][1], v2); V.fx.dust(q.x, q.y, q.z, 1, { c: '#b9aca6', s: 0.36, up: 2.4, v: 0.35 }); }

        ps.forEach((p, i) => {
          const a = A[i], w = W[i], md = live ? st.md[i] : PLAY, sv = live ? Math.hypot(st.vx[i], st.vz[i]) : 0, bx = st.x[i], by = st.y[i], bz = st.z[i], an = p.an, l = an && an.b & 1 && !res ? Math.min(1, Math.hypot(an.x, an.y)) : 0, can = live && !st.ph && !game.busy(i); a.update(dt); w.mood = Math.max(0, w.mood - dt); w.sw += dt;
          if (res) { const j = team[p.team].indexOf(p), n = team[p.team].length, s = p.team ? 1 : -1, win = info.win < 0 || info.win === p.team, back = n > 4 && j >= 4, k = back ? j - 4 : j, c = n > 4 ? (back ? n - 4 : 4) : n; club[i].visible = false; win ? a.cheer() : a.slump(); a.face = win ? V.FACE.happy : V.FACE.sad; a.g.scale.setScalar(N <= 4 ? 1.36 : N <= 8 ? 1.25 : 1.15); a.at(PDX + s * (2.85 + (n > 1 ? (k - (c - 1) / 2) * 1.3 : 0) - (n < 4 ? (4 - n) * 0.32 : 0)), back ? 0.73 : 0.32, PDZ + (back ? -1.05 : n > 4 ? 0.95 : 0.7), 0); a.apply(dt); return; }
          if (w.tp !== st.tp[i]) { w.tp = st.tp[i]; w.x = bx; w.z = bz - OFF; w.f = Math.PI; w.sw = 9; w.mood = 0; w.y = FY; w.ry = 0; a.idle().apply(1); }
          if (w.ns !== st.ns[i]) { w.ns = st.ns[i]; w.sw = 0; w.sh = 1; } if (w.nb !== st.nb[i]) { w.nb = st.nb[i]; w.mood = 0.9; w.md = 'shock'; } if (w.rb !== st.rb[i]) { w.rb = st.rb[i]; w.mood = 1.3; w.md = 'sad'; }
          if (st.air[i] && live && st.lv === 0) { w.mood = 0.6; w.md = 'shock'; } if (md === WET) { w.mood = 0.4; w.md = 'sad'; }

          // 走到哪裡：平常站在自己的球旁邊；球在滾就追著跑；進洞先原地歡呼，再跑到後面的木棧台上看
          w.f = U.angDamp(w.f, stand(st, i, w), can ? 9 : 3, dt); let gx = bx + Math.sin(w.f) * OFF, gz = bz + Math.cos(w.f) * OFF, top = 5.2, hold = 0; const swing = w.sw < 0.42, party = md === IN && st.tm[i] < 1.3;
          if (md === IN) { gx = CX[st.lv] + 2.8 - (st.rk[i] - 1) * Math.min(1.25, 10.2 / Math.max(1, N - 1)); gz = DECK; top = 7; if (party) hold = 1; } else if (live && sv > CAN) { top = Math.min(5.6, 1.4 + sv); if (Math.hypot(gx - w.x, gz - w.z) < 1.1) hold = 1; } else top = 7.5; if (swing || md === WET || rest || (w.mood > 0.3 && w.md === 'shock' && md === PLAY && !can)) hold = 1;
          const ox = w.x, oz = w.z; let dx = gx - w.x, dz = gz - w.z; const d = Math.hypot(dx, dz), go = hold ? 0 : Math.min(d, Math.min(top, d * 9) * dt); if (d > 1e-4) { w.x += (dx / d) * go; w.z += (dz / d) * go; } if (rest) { w.x = gx; w.z = gz; }
          if (st.lv === 0) { const tx = w.x - CX[0] - TOW[0], tz = w.z - TOW[1], td = Math.hypot(tx, tz) || 1, m = TOW[2] + 0.3; if (td < m) { w.x += (tx / td) * (m - td); w.z += (tz / td) * (m - td) + (hold ? 0 : dt * 3 * (tz < 0 ? -1 : 1)); } }
          const sp = dt > 0 ? Math.hypot(w.x - ox, w.z - oz) / dt : 0; w.sp = U.damp(w.sp, sp, 14, dt); w.ph += w.sp * dt * (3.4 / CS); w.y = U.damp(w.y, over(st, w.x, w.z), 16, dt);
          const run = w.sp > 0.9 && !rest, ball = Math.atan2(bx - w.x, bz - w.z), fc = run ? Math.atan2(dx, dz) : md === IN ? 0 : ball; w.ry = U.angDamp(w.ry, fc, run ? 14 : 12, dt); club[i].visible = md !== IN; const pt = club[i]; let grip = 0;
          if (party) { a.cheer(9); a.face = V.FACE.happy; } else if (run) { a.run(w.ph, U.sat(w.sp / 5) * 0.7 + 0.25, 0.22); a.face = md === IN ? V.FACE.happy : w.mood > 0 ? V.FACE.shock : V.FACE.effort; } else if (md === IN) { a.cheer(4); a.face = V.FACE.happy; }
          else if (w.mood > 0 && w.md === 'shock') { a.shock(); a.face = V.FACE.shock; } else if (w.mood > 0) { a.slump(); a.face = V.FACE.sad; }
          else if (live && st.ph === 1) { a.slump(); a.face = V.FACE.sad; } else { a.idle(0.3).r(0, -0.05).j(9, -0.32, 0, 0.13).j(12, -0.32, 0, -0.13).j(10, 0.52).j(13, 0.52).j(11, -0.2).j(14, -0.2).j(1, 0.3).j(2, 0.02); a.kk = 18; grip = 1; a.face = l || swing ? V.FACE.effort : V.FACE.focus; if (!swing && live && !can && sv > 1) a.Tg[4] += U.clamp(Math.sin(ball - w.ry), -0.5, 0.5); }
          // 推桿：瞄準時往後舉（越用力舉越高），出桿往前揮
          const side = Math.sign((l ? an.x : st.dx[i]) * Math.cos(w.ry) - (l ? -an.y : st.dz[i]) * Math.sin(w.ry)) || 1; if (l) { w.bk = U.damp(w.bk, 0.25 + 0.95 * l, 12, dt); w.sg = side; } const u = w.sw, g = swing ? (u < 0.07 ? U.lerp(-w.bk, 0, u / 0.07) : u < 0.16 ? U.lerp(0, w.bk * 1.1 + 0.3, (u - 0.07) / 0.09) : (w.bk * 1.1 + 0.3) * (1 - (u - 0.16) / 0.26)) : l ? -w.bk : 0; if (!swing && !l) w.bk = U.damp(w.bk, 0.3, 5, dt);
          pt.rotation.set(0, 0, g * w.sg); if (grip) { pt.position.set(-0.14 * w.sg * (swing ? 0 : 1), 0.83, 0.13); a.Tg[4] += -g * w.sg * 0.25; } else { pt.rotation.set(run ? -1.3 : -0.5, 0, 0.3); pt.position.set(-0.32, 0.66, 0.12); }
          a.at(w.x, w.y, w.z, w.ry); a.apply(dt); if (grip) { a.g.updateMatrixWorld(true); for (const s of [1, -1]) a.grab(s, v3.set(s * 0.02, s > 0 ? -0.14 : -0.22, s > 0 ? 0.06 : 0.1).applyMatrix4(pt.matrixWorld)); }

          // 球
          const m = balls[p.team]; if (sv > 0.05 && dt > 0) roll[i].premultiply(Q2.setFromAxisAngle(v.set(st.vz[i] / sv, 0, -st.vx[i] / sv), (sv / BR) * dt)); Q.copy(roll[i]);
          if (md === IN) { const t = st.tm[i], [hx, hz] = HOLE[st.lv]; if (t < 0.4) put(m, U.lerp(bx, CX[st.lv] + hx, U.sat(t * 9)), by + BR - 5 * t * t, U.lerp(bz, hz, U.sat(t * 9)), 1 - t * 0.6); } else if (md === WET) { const t = 0.8 - st.tm[i]; if (t < 0.4) put(m, bx, by + BR - t * 1.4, bz, 1 - t * 0.7); } else put(m, bx, by + BR + 0.03, bz, 1); Q.identity();
          if (live && md === PLAY && sv > 6) for (let k = 1; k <= 6; k++) put(trail, bx - st.vx[i] * k * 0.018, by + BR - st.vy[i] * k * 0.018, bz - st.vz[i] * k * 0.018, 1 - k * 0.12, p.team ? '#9cc4ff' : '#ff8a7a');
          if (md !== PLAY || (live && st.ph === 1)) return;
          if (can || rest) put(ready, bx, by + 0.05, bz, l ? 1.1 : 1 + Math.sin(vt * 5 + i) * 0.06, YEL);
          if (l > 0.05) { // 瞄準線：虛線＋箭頭，越用力越長。白色的底讓紅藍兩色在草地上都看得清楚
            const L = 0.7 + l * 5.2, ux = an.x / l, uz = -an.y / l, f = (vt * 1.6) % 0.42; for (let s = 0.42 + f; s < L; s += 0.42) { const x = bx + ux * s, z = bz + uz * s, y = groundAt(st.lv, x, z) + 0.05; put(dots, x, y, z, 1.25, '#ffffff'); put(dots, x, y + 0.012, z, 0.86, LINE[p.team]); }
            Q.setFromAxisAngle(UP, Math.atan2(-uz, ux)); const x = bx + ux * L, z = bz + uz * L, y = groundAt(st.lv, x, z) + 0.06; put(heads, x, y, z, 1.35, '#ffffff'); put(heads, x, y + 0.014, z, 0.92, LINE[p.team]); Q.identity(); }
        });
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0 && !res; }

        staff.update(dt); staff.g.scale.setScalar(1.05); staff.at(CX[res ? 2 : st.lv] + HW + 1.75, 0, -5.4, -0.35); st.fin && live ? staff.cheer(5) : staff.idle(1).j(6, -0.2, 0, -2.3 + Math.sin(vt * 4) * 0.25); staff.face = V.FACE.happy; staff.apply(dt);
        cx = U.damp(cx, CX[st.lv], 5, dt); V.world.excite = rest ? 0.15 : res ? 0.9 : st.lv === 2 ? 0.8 : st.fin ? 0.65 : 0.4;
      },
      cam(st, mode) {
        if (mode === 'result') { V.lens(11, 16, 0.2); return V.shot([PDX, 3.3, PDZ + 11.2], [PDX, 1.35, PDZ - 0.4], 40); }
        if (mode === 'title') { V.lens(40, 60, 0.05); return V.shot([-8, 17, 40], [-4, 0.5, 0], 38); }
        const D = 31, e = 0.75, x = cx - 0.95; V.lens(D, 40, 0.05); return Object.assign(V.shot([x, FY + D * Math.sin(e), D * Math.cos(e) - 0.3], [x, FY, -0.3], 22.5), { k: st.ph === 2 ? 6 : 4 });
      },
      end() { for (const m of own) m.dispose(); putterG.geometry.dispose(); },
    };
  },
};
