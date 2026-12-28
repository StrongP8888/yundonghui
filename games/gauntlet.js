// 大闖關：電視闖關節目式的三關障礙賽。旋轉棒、浮板池、大擺錘，由左往右闖，掉下水就回這一關的起點。
// 街機邏輯：只靠「跳」一個動作就能玩、三關各考一件事（抓時機、看清楚、等空檔）、失敗馬上再來、
// 藍鍵可以把對手撲下水（撲空自己會衝出去）、最後一關分數加倍，落後的隊還有機會翻盤。
// 座標：x 由左往右是前進方向，z 往鏡頭。三關共用一條 66 公尺長的賽道，一次全部蓋好，換關只是鏡頭平移。
const PX = [-33, -12, 9, 30], PW = 3, HD = 3.6, FY = 0.8, WY = 0.26, BW = 1.3;            /* 四座安全平台的左緣、寬度；可以走的半深度；舞台高度、水面高度；第三關長橋的半寬 */
const SPD = 5, JV = 8.25, GR = 29.1, R = 0.4, DIVE = 7.4, DT = 0.28;                         /* 跑速；起跳速度和重力（跳高 1.1、滯空 0.55 秒）；身體半徑；撲的速度和時間 */
const BARX = [-27, -21, -15], BARR = 2.92, BARW = [1.5, -1.95, 2.4];                     /* 第一關：三根旋轉棒的轉軸位置、半徑、轉速（弧度／秒，負的是反方向） */
const ROWS = 5, COLS = 4, BD = 0.85, RX = r => -9 + (r + 1) * 1.583 + (r + 0.5) * 1.7, CZ = c => (c - 1.5) * 2.3;   /* 第二關：浮板 5 排 4 列、半邊長、第幾排的 x、第幾列的 z */
const PENX = [15.2, 19.1, 23, 26.9], PENT = [2.9, 2.55, 2.25, 2], PENL = 3.7, PENY = 5.4, PENA = 1.05, PENR = 0.72;   /* 第三關：四顆擺錘的位置、來回一趟的秒數、桿長、吊點高度、擺幅（弧度）、球半徑 */
const LIM = 20, AFTER = 8, HOLD = 0.6, MOVE = 1.6, LAST = 1.2, NAME = ['旋轉棒', '浮板池', '大擺錘'], NO = ['第一關', '第二關', '最後一關'], BIG = ['一', '二', '三'], TIP = ['跳過轉過來的棒子', '一直晃的浮板會沉', '看準擺錘的空檔衝過去'];
const RUN = 0, FLY = 1, PRONE = 2, STUN = 3, WET = 4, DONE = 5;                            /* 選手狀態：跑跳、撲出去、趴著、被打暈、落水、過關 */
export default {
  id: 'gauntlet', name: '大闖關', tag: '跳過機關衝終點', mode: 'stick', btn: ['跳', '撲'], secs: 66, time: 'noon', at: '12:20', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false, lift: -0.34,
  how: '搖桿跑，黃鍵跳過機關。藍鍵往前撲，可以把對手撞下去',
  awards: [['闖關王', 'gtFirst', 2, n => `${n} 關第一個衝過`], ['落湯雞獎', 'gtSplash', 4, n => `掉進水裡 ${n} 次`], ['撲街高手獎', 'gtShove', 3, n => `把對手撲倒 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), idx = ps.map(p => team[p.team].indexOf(p));
    const fake = []; for (let r = 0; r < ROWS; r++) { const f = [0, 0, 0, 0], k = rng() < 0.55 ? 2 : 1; for (let c = 0; c < k; ) { const q = Math.floor(rng() * COLS); if (!f[q]) { f[q] = 1; c++; } } fake.push(...f); } // 每一排有一到兩塊假浮板，其餘是真的
    // ph：0 開放闖關、1 這一關結束（停一下）、2 換關中。lt：這一關開始後幾秒。ba、pa：旋轉棒和擺錘現在的角度。bo：每塊浮板往下沉了多少
    // md：選手狀態（上面那六種）、tm：這個狀態還剩幾秒、inv：無敵還剩幾秒、bl：重生閃爍、rk：這一關第幾個過關、nj／nw／nd／nh／tp：跳、落水、撲、被打、瞬移的次數（畫面用來判斷「剛剛發生了」）
    const st = { t: 0, lv: 0, ph: 0, pt: 0, lt: 0, dl: LIM, over: 0, fin: 0, pts: [0, 0], ba: [0.6, 2.2, 1], pa: PENX.map(() => 0), fake, bo: fake.map(() => 0), bt: fake.map(() => -1), bn: fake.map(() => 0),
      x: Z(), y: Z(FY), z: Z(), vx: Z(), vy: Z(), vz: Z(), h: Z(Math.PI / 2), air: Z(), md: Z(), tm: Z(), inv: Z(), bl: Z(), cd: Z(), rk: Z(), sc: Z(), last: Z(), nj: Z(), nl: Z(), nw: Z(), nd: Z(), nh: Z(), tp: Z(), rec: [] };
    const buf = Z(), coy = Z(), hitBy = Z(), ov = fake.map(() => 0), bph = PENX.map(() => rng() * 6.28), bt = ps.map(() => ({ s: 0.1 + rng() * 0.82 }));
    st.ba = BARX.map(() => rng() * Math.PI);
    const board = (x, z, m = 0.16) => { const r = Math.round((x - RX(0)) / 3.283), c = Math.round(z / 2.3 + 1.5); return r < 0 || r >= ROWS || c < 0 || c >= COLS || Math.abs(x - RX(r)) > BD + m || Math.abs(z - CZ(c)) > BD + m * 2 ? -1 : r * COLS + c; };
    const ground = (x, z) => { // 這個位置腳下的高度；水面回傳 -9。邊緣多給 0.1～0.16 公尺，虛擬搖桿不精準，寬一點才公平
      for (const a of PX) if (x >= a - 0.1 && x <= a + PW + 0.1) return Math.abs(z) <= HD + 0.15 ? FY : -9;
      if (x < -33 || x > 33) return -9; if (x < -12) return Math.abs(z) <= HD + 0.15 ? FY : -9; if (x > 12) return Math.abs(z) <= BW + 0.12 ? FY : -9;
      const b = board(x, z); return b < 0 || st.bo[b] > 0.5 ? -9 : FY - st.bo[b];
    };
    const slot = (i, lv) => { const j = idx[i], t = ps[i].team, flip = (t + lv + j) % 2, two = KN > 4, rows = two ? KN : KN * 2, r = two ? j : j * 2 + flip, gap = Math.min(1.05, 6.1 / Math.max(1, rows - 1)); return [PX[lv] + (two ? 0.75 + flip * 1.05 : KN > 1 ? 0.95 + flip * 0.85 : 1.35), (r - (rows - 1) / 2) * gap]; }; // 起點排隊：紅白交錯，每一關前後對調，才公平
    const reset = i => { st.md[i] = RUN; st.tm[i] = st.vx[i] = st.vy[i] = st.vz[i] = st.air[i] = st.cd[i] = buf[i] = coy[i] = 0; st.y[i] = FY; st.h[i] = Math.PI / 2; st.tp[i]++; Object.assign(bt[i], { nx: 0, w: st.ph ? rng() * 0.5 * (1.4 - bt[i].s) : 0, id: '', at: 9, go: 0, row: -1, tb: -1 }); };
    const line = lv => ps.forEach((p, i) => { [st.x[i], st.z[i]] = slot(i, lv); reset(i); st.rk[i] = 0; st.inv[i] = st.bl[i] = 0; });
    const open = () => { st.ph = 0; st.pt = 0; st.lt = 0; st.dl = LIM; st.fin = 0; st.rec.push({ f: 0, n: 0, w: 0 }); env.pads(); };
    const splash = p => { const i = p.i; st.md[i] = WET; st.tm[i] = 0.8; st.vx[i] = st.vz[i] = st.vy[i] = 0; st.air[i] = 0; st.y[i] = WY; { const q = st.x[i], z = st.z[i], s = z < 0 ? -1 : 1, onP = PX.some(a => q > a - 0.4 && q < a + PW + 0.4); if (q < -12 || onP) st.z[i] = s * Math.max(Math.abs(z), 4.7); else if (q > 12) st.z[i] = s * Math.max(Math.abs(z), 2); } st.nw[i]++; st.rec[st.lv].w++; env.sfx('splash'); env.fx(p, 'bad', '落水！'); env.note(p, 'gtSplash'); env.pads(); };
    const knock = (p, dx, dz, dist, up, stun, word) => { const i = p.i; st.md[i] = STUN; st.tm[i] = stun; st.inv[i] = stun + 0.35; st.vx[i] = dx * dist * 4.2; st.vz[i] = dz * dist * 4.2; st.vy[i] = up; st.air[i] = 1; st.nh[i]++; env.fx(p, 'bad', word); env.pads(); };
    const goal = p => { const i = p.i; st.md[i] = DONE; st.tm[i] = 0; st.inv[i] = st.bl[i] = 0; st.rk[i] = ++st.fin; const g = [5, 4, 3][st.fin - 1] ?? 2, v = g * (st.lv === 2 ? 2 : 1); st.sc[i] += v; st.last[i] = v; st.pts[p.team] += v; const o = st.rec[st.lv]; o.n++;
      if (st.fin === 1) { o.f = st.lt; st.dl = Math.min(st.dl, st.lt + AFTER); env.note(p, 'gtFirst'); env.sfx('win'); } else env.sfx('ding'); env.pop(p, `+${v}`, st.fin === 1 ? 'big' : 'good'); env.fx(p, 'good', `第 ${st.fin} 個過關！`); env.pads(); };
    const jump = i => { st.vy[i] = JV; st.air[i] = 1; buf[i] = coy[i] = 0; st.nj[i]++; env.sfx('jump'); };
    line(0); open();

    // ── 電腦選手 ── s 是技術值（跟隊伍無關）：越高越準、越少猶豫。搖桿方向和按鍵都跟真人走同一條路
    const steer = (p, tx, tz, k = 1) => { const dx = tx - st.x[p.i], dz = tz - st.z[p.i], d = Math.hypot(dx, dz) || 1, m = Math.min(1, d * 2.2) * k; p.an.x = (dx / d) * m; p.an.y = (-dz / d) * m; };
    const G1 = (sd, s) => K.gauss(rng) * sd * (1.15 - s);
    const botBar = (p, b, api) => { // 旋轉棒：算出 0.2 秒後棒子會不會掃到自己，會的話跳。每一次只判斷一次早晚，所以會跳太早、太晚或忘記跳
      const i = p.i, x = st.x[i], z = st.z[i]; if (b.lane == null) b.lane = z; const k = BARX.findIndex(a => a + 3 > x), lane = Math.abs(b.lane) < 0.9 ? (b.lane < 0 ? -0.95 : 0.95) : b.lane; steer(p, x + 3, lane, 0.68 + 0.24 * b.s);
      if (k < 0) return; const dx = x - BARX[k], w = BARW[k], left = (px, pz) => { const th = Math.atan2(pz, px), d = w > 0 ? th - st.ba[k] : st.ba[k] - th; return (((d % Math.PI) + Math.PI) % Math.PI) / Math.abs(w); };
      if (Math.hypot(dx, z) > BARR + 1.5) { if (b.nx !== k + 1) { b.nx = k + 1; b.w = 0.32 + rng() * 1.1 * (1.3 - b.s); } }
      if (b.w > 0 && dx < -BARR - 0.5) return steer(p, x, lane, 1); // 在棒子外面先看一下
      const T = left(dx + st.vx[i] * 0.25, z + st.vz[i] * 0.25), id = k + ':' + Math.round((st.ba[k] + w * T) / Math.PI); if (T > 1 || st.air[i]) return;
      if (b.id !== id) { b.id = id; b.at = rng() < 0.05 + 0.24 * (1 - b.s) ? -1 : 0.23 + G1(0.16, b.s); } if (b.at > 0 && T <= b.at && Math.hypot(dx, z) < BARR + 0.6) { b.at = -1; api.input(p, { k: 'a', d: 1 }); }
    };
    const botPad = (p, b, api) => { // 浮板：先挑下一排要跳哪一塊（技術好的認得出會晃的假浮板），走到邊緣起跳，空中朝目標修正
      const i = p.i, x = st.x[i], z = st.z[i], cur = board(x, z), row = cur >= 0 ? Math.floor(cur / COLS) : x > 8 ? ROWS : x < RX(0) - 1 ? -1 : b.row; if (st.air[i]) return b.tx != null ? steer(p, b.tx, b.tz) : 0;
      if (row !== b.row || b.tb === -1) { b.row = row; b.w = 0.13 + rng() * 0.75 * (1.2 - b.s); b.off = 0.4 + G1(0.3, b.s); b.tb = -2; if (row + 1 < ROWS) { let best = 9e9; for (let c = 0; c < COLS; c++) { const q = (row + 1) * COLS + c; let v = Math.abs(CZ(c) - z) * 0.9 + rng() * 1.6 + st.bn[q] * 0.7 + (st.bo[q] > 0.3 ? 6 : 0); if (st.fake[q] && (b['k' + q] || rng() < 0.2 + 0.74 * b.s)) v += 20; if (v < best) { best = v; b.tb = q; } } } b.tx = b.tb >= 0 ? RX(row + 1) : 9.9; b.tz = b.tb >= 0 ? CZ(b.tb % COLS) + G1(0.45, b.s) : K.clamp(z, -3, 3); if (cur >= 0 && st.fake[cur]) { b['k' + cur] = 1; b.w = 0.05; } }
      const edge = row < 0 ? -9 : RX(Math.max(0, row)) + BD, lim = row < 0 ? HD - 0.3 : 9, wz = K.clamp(b.tz, -lim, lim), far = Math.abs(wz - z), mid = cur >= 0 ? RX(row) - 0.35 : edge - 1.3;
      if (b.w > 0) return steer(p, mid, row < 0 ? wz : z, 0.8); if (far > 1.5 && (cur < 0 || Math.abs(z - CZ(cur % COLS)) < BD - 0.25)) return steer(p, Math.min(x, edge - 0.6), z + Math.sign(wz - z), 0.8);
      steer(p, x + 3, z + (b.tz - z) * 0.9); if (x > edge - b.off && b.off > -0.3) api.input(p, { k: 'a', d: 1 });
    };
    const pz = (k, t) => PENL * Math.sin(PENA * Math.sin((t * 6.2832) / PENT[k] + bph[k]));
    const botPen = (p, b, api) => { // 擺錘：站在前面等，估一下衝過去的那半秒會不會被掃到。技術差的時間估得不準
      const i = p.i, x = st.x[i], z = st.z[i], k = PENX.findIndex(a => a + 1.05 > x); if (b.lane3 == null) b.lane3 = (rng() - 0.5) * 1.5; const lz = b.lane3; if (k < 0) return steer(p, x + 3, lz);
      const stop = PENX[k] - 1.55; if (b.nx !== k + 1) { b.nx = k + 1; b.go = 0; b.w = 0.17 + rng() * 0.45; b.e = G1(0.14, b.s); b.imp = 2.2 + rng() * 2.5; }
      if (!b.go && x > stop - 0.35) { b.imp -= 1 / 60; if (b.w <= 0) { let safe = 1; const t0 = st.t + b.e, d0 = (PENX[k] - 1.1 - x) / SPD + 0.1; for (let u = Math.max(0, d0 - 0.05); u < d0 + 0.5; u += 0.06) if (Math.abs(pz(k, t0 + u) - z) < PENR + R + 0.05) safe = 0; if (safe || b.imp < 0) b.go = 1; else if (rng() < 0.02) b.e = G1(0.14, b.s); } }
      b.go ? steer(p, x + 3, lz) : steer(p, stop, lz, 0.9);
    };

    return {
      st, get over() { return st.over > 0; }, slot,
      hud() {
        const left = Math.ceil(st.dl - st.lt), o = { a: Math.round((st.pts[0] * KN) / n[0]), b: Math.round((st.pts[1] * KN) / n[1]), unit: '分', tag: NO[st.lv], say: st.ph === 0 && st.lt > 3 ? '' : NAME[st.lv], tone: st.lv === 2 ? 'yel' : '' }; o.list = ps.map(p => [p, st.sc[p.i]]).sort((a, b) => b[1] - a[1] || a[0].i - b[0].i).map(([p, v]) => [p, String(v)]);
        if (st.over || (st.ph === 1 && st.lv === 2)) return { ...o, say: '闖關結束', tone: 'dark' }; if (st.ph === 1) return { ...o, say: '這關結束', tone: 'dark' }; if (st.lv === 2 && (st.ph === 2 || st.lt < 2)) return { ...o, say: '分數加倍' }; if (st.ph === 0 && left <= 5) return { ...o, say: `還有${Math.max(1, left)}秒`, tone: 'stop' }; return o;
      },
      pad(p) { const i = p.i, m = st.md[i], o = { mode: 'stick', a: '跳', b: '撲' }; return m === DONE ? { ...o, big: '過', tone: 'win', hint: `過關！第 ${st.rk[i]} 個` } : st.ph ? { ...o, big: BIG[st.lv], tone: 'next', hint: st.ph === 2 ? TIP[st.lv] : '這一關結束，準備下一關' } : m === WET ? { ...o, big: '濕', tone: 'stop', hint: '落水了，馬上回起點' } : m === STUN ? { ...o, big: '暈', tone: 'stop', hint: '被打到了，等一下' } : { ...o, big: BIG[st.lv], tone: 'go', hint: TIP[st.lv] }; },
      input(p, ev) {
        const i = p.i, m = st.md[i]; if (!ev.d || st.ph) return;
        if (ev.k === 'a' && m !== WET) { if ((m === RUN || m === DONE) && (!st.air[i] || coy[i] > 0)) jump(i); else buf[i] = 0.14; } // 還沒落地就按：先記著，落地馬上再跳
        if (ev.k === 'b' && m === RUN && st.cd[i] <= 0) { const a = p.an, big = Math.hypot(a.x, a.y) > 0.3; if (big) st.h[i] = Math.atan2(a.x, -a.y); st.md[i] = FLY; st.tm[i] = DT; st.cd[i] = 1; hitBy[i] = 0; st.vx[i] = Math.sin(st.h[i]) * DIVE; st.vz[i] = Math.cos(st.h[i]) * DIVE; st.vy[i] = Math.max(st.vy[i] * 0.4, st.air[i] ? 1.6 : 3.4); st.air[i] = 1; st.nd[i]++; env.sfx('whoosh'); }
      },
      bot(p, dt) {
        const i = p.i, b = bt[i], m = st.md[i]; p.an.x = p.an.y = 0; b.w = Math.max(0, (b.w || 0) - dt); if (st.ph || m === WET || m === STUN) return; if (m === DONE) { if (b.dx == null || b.dl !== st.lv) { b.dl = st.lv; b.dx = PX[st.lv + 1] + 1.3 + rng() * 1.2; b.dz = (rng() - 0.5) * 6; } return steer(p, b.dx, b.dz, Math.hypot(b.dx - st.x[i], b.dz - st.z[i]) < 0.3 ? 0 : 0.7); }
        [botBar, botPad, botPen][st.lv](p, b, this);
        if (!st.air[i] && st.cd[i] <= 0 && rng() < dt * 5) for (const q of ps) { if (q.team === p.team || st.md[q.i] >= WET || st.inv[q.i] > 0) continue; const dx = st.x[q.i] - st.x[i], dz = st.z[q.i] - st.z[i], d = Math.hypot(dx, dz); if (d < 1.7 && d > 0.3 && dx > -0.4 && rng() < 0.12) { p.an.x = dx / d; p.an.y = -dz / d; this.input(p, { k: 'b', d: 1 }); break; } } // 旁邊有對手，偶爾撲一下
      },
      update(dt) {
        st.t += dt; st.pt += dt; for (let k = 0; k < 3; k++) st.ba[k] += BARW[k] * dt; for (let k = 0; k < 4; k++) st.pa[k] = PENA * Math.sin((st.t * 6.2832) / PENT[k] + bph[k]);
        // 換關流程：停一下 → 全部送到下一關起點、鏡頭平移 → 開放
        if (st.ph === 1) { if (st.lv === 2) { if (st.pt > LAST) st.over = 1; } else if (st.pt > HOLD) { st.lv++; st.ph = 2; st.pt = st.lt = 0; line(st.lv); env.sfx('flip'); if (st.lv === 2) { env.sfx('boost'); env.say('最後一關，分數加倍'); } env.pads(); } }
        else if (st.ph === 2) { if (st.pt > MOVE) { open(); env.sfx('whistle'); } }
        else { const was = st.dl - st.lt; st.lt += dt; const left = st.dl - st.lt; if (left <= 5 && Math.ceil(left) !== Math.ceil(was) && left > 0) env.sfx('tick'); if (st.fin === N || left <= 0) { st.ph = 1; st.pt = 0; env.sfx(st.lv === 2 ? 'win' : 'good'); env.pads(); } }
        // 浮板：假的踩上去 0.5 秒後沉、2.5 秒後浮回來；真的微微下沉，站四個人以上會慢慢沉
        st.bn.fill(0); for (let i = 0; i < N; i++) if (!st.air[i] && st.md[i] < WET) { const b = board(st.x[i], st.z[i]); if (b >= 0) st.bn[b]++; }
        for (let b = 0; b < st.bo.length; b++) {
          if (st.fake[b]) { if (st.bt[b] < 0 && st.bn[b]) st.bt[b] = 0; if (st.bt[b] >= 0) { st.bt[b] += dt; const u = st.bt[b]; st.bo[b] = u < 0.5 ? 0.05 + u * 0.12 : u < 2.5 ? Math.min(0.95, 0.11 + (u - 0.5) * 2.2) : Math.max(0, 0.95 - (u - 2.5) * 2); if (u > 2.98) { st.bt[b] = -1; st.bo[b] = 0; } } }
          else { ov[b] = K.clamp(ov[b] + (st.bn[b] >= 4 ? 0.42 : -0.7) * dt, 0, 0.75); st.bo[b] += (Math.min(3, st.bn[b]) * 0.035 + ov[b] - st.bo[b]) * (1 - Math.exp(-dt * 12)); }
        }
        for (const p of ps) {
          const i = p.i; for (const k of ['inv', 'bl', 'cd']) st[k][i] = Math.max(0, st[k][i] - dt); buf[i] = Math.max(0, buf[i] - dt); coy[i] = Math.max(0, coy[i] - dt); let m = st.md[i]; if (m && m !== DONE) st.tm[i] -= dt;
          if (m === WET) { if (st.tm[i] <= 0 && st.ph === 0) { reset(i); st.x[i] = PX[st.lv] + 0.7 + rng() * 1.4; st.z[i] = (rng() - 0.5) * 5.6; st.inv[i] = st.bl[i] = 1; env.sfx('pop'); env.pads(); } continue; }
          if (m === FLY && st.tm[i] <= 0) { m = st.md[i] = PRONE; st.tm[i] = 0.45; } else if ((m === PRONE || m === STUN) && st.tm[i] <= 0 && !st.air[i]) { m = st.md[i] = RUN; env.pads(); }
          const ok = !st.ph && (m === RUN || m === DONE), mag = Math.max(1, Math.hypot(p.an.x, p.an.y)), ax = ok ? (p.an.x / mag) * SPD : 0, az = ok ? (-p.an.y / mag) * SPD : 0, rate = m === FLY ? 0 : m === STUN ? 4.2 : m === PRONE ? 16 : st.air[i] ? 5 : 15, e = 1 - Math.exp(-dt * rate); st.vx[i] += (ax - st.vx[i]) * e; st.vz[i] += (az - st.vz[i]) * e; // 空中的轉向比較鈍，但是推得動
          if (ok && buf[i] > 0 && !st.air[i]) jump(i); if (ok && Math.hypot(ax, az) > 0.8) st.h[i] = K.angDamp(st.h[i], Math.atan2(ax, az), st.air[i] ? 7 : 16, dt);
          let x = st.x[i] + st.vx[i] * dt, z = st.z[i] + st.vz[i] * dt; const lo = m === DONE ? PX[st.lv + 1] + 0.3 : PX[st.lv] + 0.3; if (x < lo) { x = lo; st.vx[i] = Math.max(0, st.vx[i]); } if (x > PX[st.lv + 1] + PW - 0.35) x = PX[st.lv + 1] + PW - 0.35;
          if (st.lv === 0) for (const q of BARX) { const dx = x - q, d = Math.hypot(dx, z); if (d < 0.75 && d > 1e-3 && st.y[i] < FY + 0.9) { x = q + (dx / d) * 0.75; z = (z / d) * 0.75; if (Math.abs(z) < 0.3) z += (z < 0 ? -1 : 1) * dt * 3; } } // 轉軸是實心的，會自動滑過去
          if ((m === RUN || m === DONE) && !st.air[i] && board(st.x[i], st.z[i]) < 0 && ground(x, z) < 0 && !(st.lv === 1 && x > -9 && x < 8.9)) { // 用走的不會掉出舞台和橋的兩側（邊緣有充氣護欄）：只有跳、撲、被機關打到才會
            if (ground(x, st.z[i]) > 0) { z = st.z[i]; st.vz[i] = 0; } else { x = st.x[i]; if (st.lv === 2 && ax > 1) z = st.z[i] - Math.sign(st.z[i]) * dt * 3.2; if (ground(x, z) < 0) z = st.z[i]; } // 第三關的平台比橋寬：往右推會自己滑到橋頭
          }
          st.x[i] = x; st.z[i] = z; let g = ground(x, z);
          if (!st.air[i]) { if (g < 0) { st.air[i] = 1; st.vy[i] = 0; coy[i] = m === RUN ? 0.1 : 0; } else st.y[i] = g; }
          if (st.air[i]) { const y0 = st.y[i]; st.vy[i] -= GR * dt; st.y[i] += st.vy[i] * dt; if (g > 0 && st.vy[i] <= 0 && st.y[i] <= g && y0 >= g - 0.28) { st.y[i] = g; st.vy[i] = 0; st.air[i] = 0; st.nl[i]++; if (buf[i] > 0 && ok) jump(i); } }
          if (st.y[i] < WY + 0.06) { splash(p); continue; } if (st.ph || m === DONE) continue;
          if (!st.air[i] && x > PX[st.lv + 1] + 0.15 && (m === RUN || m === PRONE)) { goal(p); continue; }
          if (st.lv === 0 && st.inv[i] <= 0 && st.y[i] < FY + 0.5) for (let k = 0; k < 3; k++) { const dx = x - BARX[k], c = Math.cos(st.ba[k]), s = Math.sin(st.ba[k]), al = dx * c + z * s, off = -dx * s + z * c; if (Math.abs(al) > BARR + 0.2 || Math.abs(off) > 0.5 || Math.abs(al) < 0.4) continue; const w = Math.sign(BARW[k] * al); knock(p, -s * w - 0.45, c * w * 1.1, 2.5, 5.2, 0.7, '被掃到！'); env.pop(p, '哎呀', 'bad'); env.sfx('boing'); break; }
          if (st.lv === 2 && st.inv[i] <= 0) for (let k = 0; k < 4; k++) { const bz = PENL * Math.sin(st.pa[k]), by = PENY - PENL * Math.cos(st.pa[k]), dy = K.clamp(by, st.y[i] + 0.3, st.y[i] + 1.4) - by; if (Math.hypot(x - PENX[k], z - bz, dy) > PENR + 0.3) continue; const w = Math.cos((st.t * 6.2832) / PENT[k] + bph[k]) >= 0 ? 1 : -1; knock(p, (x - PENX[k]) * 0.25, w, 3.4, 8, 1.2, '被打飛！'); env.pop(p, '飛走了', 'bad'); env.sfx('bump'); break; }
        }
        for (const p of ps) { const i = p.i; if (st.md[i] !== FLY || hitBy[i]) continue; for (const q of ps) { const j = q.i; if (q.team === p.team || st.md[j] >= WET || st.inv[j] > 0) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d > 0.95 || Math.abs(st.y[j] - st.y[i]) > 0.9) continue; hitBy[i] = 1; const a = st.h[i], l = Math.hypot(Math.sin(a) + dx * 0.5, Math.cos(a) + dz * 0.5) || 1; knock(q, (Math.sin(a) + dx * 0.5) / l, (Math.cos(a) + dz * 0.5) / l, 1.8, 3, 0.5, '被撲倒！'); st.vx[i] *= 0.35; st.vz[i] *= 0.35; env.pop(p, '撲！', 'good'); env.note(p, 'gtShove'); env.sfx('thud'); break; } }
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { // 人跟人互相擠開，但是不會把人擠下水；過關的人不擋還沒過關的人
          if (st.md[i] === WET || st.md[j] === WET || (st.md[i] === DONE) !== (st.md[j] === DONE) || Math.abs(st.y[i] - st.y[j]) > 0.8) continue; let dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2) continue; if (d < 1e-3) { dx = 0; dz = 1; d = 1; } const k = (Math.min(0.12, R * 2 - Math.min(d, R * 2)) / 2 || 0.01) / d;
          for (const [q, s] of [[i, -1], [j, 1]]) { const lo = st.md[q] === DONE ? PX[st.lv + 1] : PX[st.lv], x = K.clamp(st.x[q] + dx * k * s, lo + 0.3, PX[st.lv + 1] + PW - 0.35), z = st.z[q] + dz * k * s; if (st.air[q] || ground(x, z) > 0) { st.x[q] = x; st.z[q] = z; } }
        }
      },
      score() { const v = [0, 1].map(t => (st.pts[t] * KN) / n[t]); return { team: v, show: v.map(x => String(Math.round(x))), unit: '分', eps: 0.5, stat: new Map(ps.map((p, i) => [p, st.sc[i]])), statUnit: '分', statName: '拿下' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, CS = N <= 4 ? 1.36 : N <= 8 ? 1.3 : 1.2, HP = Math.PI / 2, v = new T.Vector3(), v2 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(1, 1, 1), E = new T.Euler(), own = [], keep = m => (own.push(m), m), few = N <= 4;
    const RED = '#ee4035', WHT = '#fbf8f0', BLU = '#2f78d6', YEL = '#ffcf33', TEAL = '#38c9b4', VIO = '#9a7cf2', CHAIN = [RED, WHT, BLU, WHT], WX = 36, WZ = 6.7, WR = 4.2;
    // 水：低粗糙度，加一點起伏、磁磚格線和水光。顏色跟波紋都在著色器裡算
    const wm = keep(V.toy({ vertexColors: false, color: '#35b4ec', roughness: 0.16, world: true, key: 'gwater', rim: 0.7,
      fs: `{ vec2 q = vW.xz; vec2 d = vec2(vn(q * .9 + uTime * .5), vn(q * .9 - uTime * .4 + 7.)) - .5; vec2 g = abs(fract((q + d * .5) / 1.1) - .5); float l = smoothstep(.46, .49, max(g.x, g.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .9, 1.), l * .22); float c = abs(vn(q * 1.5 + d * 2. + uTime * .35) - .5) + abs(vn(q * 1.7 - d * 2. - uTime * .3 + 3.) - .5); diffuseColor.rgb += vec3(.5, .62, .6) * smoothstep(.17, .02, c) * .55; diffuseColor.rgb *= .9 + .2 * vn(q * .35 + uTime * .1); }`,
      fsN: `{ vec2 q = vW.xz * 1.6; float e = .12, t = uTime * .8; float a = vn(q + t), b = vn(q + vec2(e, 0.) + t), c = vn(q + vec2(0., e) + t); vec3 nw = normalize(vec3((a - b) * 1.3, 1., (a - c) * 1.3)); normal = normalize((viewMatrix * vec4(nw, 0.)).xyz); }` }));
    const sh = new T.Shape(), a4 = [[1, 1], [-1, 1], [-1, -1], [1, -1]]; a4.forEach(([sx, sz], i) => { sh.absarc(sx * (WX - WR), sz * (WZ - WR), WR, i * HP, (i + 1) * HP, false); }); const water = V.mesh(new T.ShapeGeometry(sh, 10).rotateX(-HP), wm, { cast: false }); water.position.y = WY;

    V.kit(k => {
      const chainX = (x0, x1, y, z, r, cs = CHAIN, l0 = 1.5) => { const m = Math.max(1, Math.round((x1 - x0) / l0)), l = (x1 - x0) / m; for (let i = 0; i < m; i++) k.add('gloss', G.cap(r, Math.max(0.02, l - r * 1.35), 6, 14), mx(x0 + (i + 0.5) * l, y, z, 0, 0, HP), cs[i % cs.length]); }, chainZ = (z0, z1, y, x, r, cs = CHAIN, l0 = 1.5) => { const m = Math.max(1, Math.round((z1 - z0) / l0)), l = (z1 - z0) / m; for (let i = 0; i < m; i++) k.add('gloss', G.cap(r, Math.max(0.02, l - r * 1.35), 6, 14), mx(x, y, z0 + (i + 0.5) * l, HP), cs[i % cs.length]); };
      // 池邊：胖胖的白色充氣圈，每隔一段一節藍色
      const pr = 0.3, py = 0.24, C2 = [WHT, WHT, '#7cc4f5']; for (const s of [-1, 1]) { chainX(-(WX - WR), WX - WR, py, s * WZ, pr, C2, 2.1); chainZ(-(WZ - WR), WZ - WR, py, s * WX, pr, C2, 1.7); } a4.forEach(([sx, sz], i) => { for (let q = 0; q < 3; q++) k.add('gloss', G.tor(WR, pr, 10, 8, HP / 3 + 0.02), mx(sx * (WX - WR), py, -sz * (WZ - WR), -HP, 0, 0).multiply(mx(0, 0, 0, 0, 0, i * HP + (q * HP) / 3)), C2[q]); });
      // 四座安全平台
      PX.forEach((x, j) => { const cx = x + PW / 2, last = j === 3; k.add('matte', G.box(PW, FY, 7.7, 0.12), mx(cx, FY / 2, 0), '#e9f1f7', { ao: 0.35 }); for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) k.add('matte', G.box(0.98, 0.05, 0.93, 0.02), mx(x + 0.5 + c, FY - 0.012, -3.27 + r * 0.934), last ? ((r + c) % 2 ? '#2b2f38' : WHT) : (r + c) % 2 ? '#6db7ee' : '#8fcbf5'); for (const s of [-1, 1]) chainX(x + 0.05, x + PW - 0.05, FY - 0.02, s * 3.93, 0.29, CHAIN, 0.98); for (let i = 0; i < 3; i++) k.add('matte', G.box(0.9, 0.4, 0.08, 0.03), mx(x + 0.5 + i, 0.42, 3.85), [YEL, BLU, YEL][i]); });
      chainZ(-3.7, 3.7, FY, -33.1, 0.29); chainZ(-3.7, 3.7, FY, 33.1, 0.29); for (const s of [-1, 1]) chainZ(s > 0 ? 1.75 : -3.7, s > 0 ? 3.7 : -1.75, FY + 0.02, 12.02, 0.2, [RED, WHT], 0.65);
      for (const x of [-9.06, 8.94 + 0.12]) k.add('matte', G.box(0.16, 0.055, 7.3, 0.02), mx(x + (x < 0 ? 0 : 0.03), FY - 0.008, 0), YEL); // 要起跳的邊緣：黃色警示邊
      // 第一關：海綿墊舞台
      k.add('matte', G.box(18, FY, 7.7, 0.1), mx(-21, FY / 2, 0), '#2aa895', { ao: 0.35 }); for (let c = 0; c < 12; c++) for (let r = 0; r < 5; r++) k.add('matte', G.box(1.48, 0.05, 1.44, 0.02), mx(-29.25 + c * 1.5, FY - 0.012, -2.92 + r * 1.46), (r + c) % 2 ? TEAL : '#5fd8c6'); for (const s of [-1, 1]) chainX(-30, -12, FY - 0.02, s * 3.93, 0.29); for (let i = 0; i < 12; i++) k.add('matte', G.cyl(0.24, 0.24, 0.08, 18), mx(-29.25 + i * 1.5, 0.42, 3.84, HP), i % 2 ? YEL : WHT);
      BARX.forEach((x, j) => { k.add('gloss', G.cyl(0.5, 0.62, 0.16, 26), mx(x, FY + 0.07, 0), '#3b4a5c'); k.add('paint', new T.RingGeometry(BARR - 0.1, BARR + 0.02, 56).rotateX(-HP), mx(x, FY + 0.018, 0), '#ffffff'); const w = BARW[j] > 0 ? 1 : -1; for (let i = 0; i < 4; i++) { const a = i * HP + HP / 2, q = new T.CircleGeometry(0.24, 3).rotateX(-HP); k.add('paint', q, mx(x + Math.cos(a) * 2.2, FY + 0.02, Math.sin(a) * 2.2, 0, -a - w * HP, 0), '#ffffff'); } }); // 地上的箭頭：棒子往哪邊轉
      // 第三關：長橋、橋墩、每顆擺錘底下的警示條
      k.add('matte', G.box(18, 0.34, BW * 2 + 0.16, 0.08), mx(21, FY - 0.17, 0), '#7a5fd0', { ao: 0.2 }); for (let c = 0; c < 18; c++) { const x = 12.5 + c, hot = PENX.some(p => Math.abs(p - x) < 0.75); for (let r = 0; r < 2; r++) k.add('matte', G.box(0.97, 0.05, 1.28, 0.02), mx(x, FY - 0.012, r - 0.5 + (r ? 0.15 : -0.15)), hot ? ((r + c) % 2 ? '#ff8f5a' : '#ffe3a1') : (r + c) % 2 ? VIO : '#b6a0fa'); } for (const s of [-1, 1]) chainX(12.2, 29.95, FY - 0.03, s * (BW + 0.16), 0.15, CHAIN, 0.99);
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add('gloss', G.cyl(0.17, 0.2, 0.6, 12), mx(13.6 + i * 3, 0.32, s * 0.9), '#e9f1f7');
      // 擺錘的吊架：柱子都立在橋的後面，往前伸出一根橫樑貫穿整座橋，才不會擋到橋面
      const X0 = 12.6, X1 = 29.4, Y = PENY + 0.22; for (const y of [0, 0.42]) k.add('gloss', G.cyl(0.085, 0.085, X1 - X0 + 0.6, 12), mx(21, Y + y, 0, 0, 0, HP), WHT); for (let i = 0; i < 22; i++) k.add('gloss', G.cyl(0.045, 0.045, 0.62, 6), mx(X0 + 0.4 + i * 0.762, Y + 0.21, 0, 0, 0, i % 2 ? 0.95 : -0.95), RED);
      for (const x of [X0, X1]) { for (let q = 0; q < 7; q++) k.add('gloss', G.cyl(0.17, 0.17, (Y + 0.5) / 7 + 0.01, 14), mx(x, ((q + 0.5) * (Y + 0.5)) / 7, -4.7), q % 2 ? WHT : RED); k.add('gloss', G.ball(0.24), mx(x, Y + 0.55, -4.7), YEL); k.add('gloss', G.cyl(0.45, 0.5, 0.4, 18), mx(x, 0.32, -4.7), BLU); for (const y of [0, 0.42]) k.add('gloss', G.cyl(0.085, 0.085, 4.7, 10), mx(x, Y + y, -2.35, HP), WHT); k.add('gloss', G.cyl(0.08, 0.08, 2.4, 10), mx(x, Y - 0.85, -3.85, 0.785), RED); }
      for (const x of [X0, X1]) k.add('gloss', G.ball(0.24), mx(x, Y + 0.44, 0), YEL);
      // 起點拱門：立在平台後緣，正面朝觀眾
      PX.forEach((x, j) => { const cx = x + PW / 2, z = -4.15, c = [RED, BLU, VIO, YEL][j]; for (const s of [-1, 1]) for (let q = 0; q < 4; q++) k.add('gloss', G.cap(0.24, 0.42, 6, 14), mx(cx + s * 1.62, FY - 0.1 + q * 0.72, z), q % 2 ? WHT : c); for (let q = 0; q < 7; q++) { const a = ((q + 0.5) / 7) * Math.PI; k.add('gloss', G.ball(0.29, 14, 10), mx(cx + Math.cos(a) * 1.62, FY + 2.5 + Math.sin(a) * 1.0, z), q % 2 ? WHT : c); } k.add('matte', G.box(3.1, 1.02, 0.12, 0.05), mx(cx, FY + 2.5, z + 0.24), WHT); });
      // 場邊：救生椅、海灘傘、毛巾架、交通錐、救生圈
      for (const [x, c] of [[-10.5, RED], [10.5, BLU]]) { for (const [a, b] of [[-0.45, -0.4], [0.45, -0.4], [-0.45, 0.4], [0.45, 0.4]]) k.add('matte', G.cyl(0.05, 0.06, 1.7, 8), mx(x + a, 0.85, -8.3 + b), WHT); k.add('matte', G.box(1.15, 0.12, 1.05, 0.04), mx(x, 1.7, -8.3), '#d9b27c'); k.add('matte', G.box(1.15, 0.7, 0.1, 0.04), mx(x, 2.15, -8.78), '#d9b27c'); for (let i = 0; i < 4; i++) k.add('matte', G.box(0.8, 0.06, 0.07, 0.02), mx(x, 0.35 + i * 0.36, -7.88), '#d9b27c'); k.add('gloss', G.cyl(0.03, 0.03, 2, 6), mx(x + 0.75, 2.4, -8.5), WHT); for (let i = 0; i < 8; i++) k.add('matte', new T.ConeGeometry(1.25, 0.55, 3, 1, false, (i / 8) * 6.2832, 6.2832 / 8), mx(x + 0.75, 3.5, -8.5), i % 2 ? WHT : c); }
      for (const [x, z] of [[-30, -7.8], [-23, -7.9], [-3, -7.8], [3.5, -7.8], [17, -7.8], [25, -7.7]]) { k.add('gloss', G.cone(0.24, 0.62, 14), mx(x, 0.35, z), '#ff8a3d'); k.add('gloss', G.cyl(0.165, 0.2, 0.12, 14), mx(x, 0.36, z), WHT); k.add('gloss', G.box(0.56, 0.06, 0.56, 0.02), mx(x, 0.03, z), '#ff8a3d'); }
      for (const [x, z, r] of [[-26, 6.72, 0.1], [-16, 6.72, -0.2], [0, 6.75, 0.15], [15, 6.72, -0.1], [27, 6.72, 0.2], [-19, -6.72, 0], [6.5, -6.72, 0.1], [21, -6.72, 0]]) for (let q = 0; q < 8; q++) k.add('gloss', G.tor(0.4, 0.13, 8, 5, HP / 2 + 0.02), mx(x, 0.62, z, HP + r, 0, (q * HP) / 2), q % 2 ? WHT : RED);
    });

    // 招牌：自己畫的貼圖
    const sign = (a, b, c) => { const e = document.createElement('canvas'); e.width = 512; e.height = 160; const g = e.getContext('2d'); g.fillStyle = c; g.beginPath(); g.roundRect(6, 6, 500, 148, 26); g.fill(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#fffaf0'; if (b) { g.font = '900 58px "YDH"'; g.fillText(a, 256, 44); g.font = '900 86px "YDH"'; g.fillText(b, 256, 110); } else { g.font = '900 128px "YDH"'; g.fillText(a, 256, 86); } const t = keep(new T.CanvasTexture(e)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return keep(new T.MeshBasicMaterial({ map: t, transparent: true })); };
    [[NO[0], NAME[0], '#e2362a'], [NO[1], NAME[1], '#2f78d6'], [NO[2], NAME[2], '#7a5fd0'], ['終點', '', '#e08a00']].forEach(([a, b, c], j) => { const m = V.mesh(new T.PlaneGeometry(3, 0.94), sign(a, b, c), { cast: false }); m.position.set(PX[j] + PW / 2, FY + 2.5, -4.15 + 0.31); });

    // 旋轉棒：粗海綿棒＋中央轉軸
    const bars = BARX.map((x, j) => { const g = V.kit(k => { for (const s of [-1, 1]) { for (let q = 0; q < 5; q++) { const l = (BARR - 0.3) / 5; k.add('gloss', G.cyl(0.23, 0.23, l, 18), mx(s * (0.3 + (q + 0.5) * l), 0.42, 0, 0, 0, HP), q % 2 ? WHT : [YEL, '#ff7a3d', '#ff4f8b'][j]); } k.add('gloss', G.ball(0.23, 18, 14), mx(s * (BARR - 0.02), 0.42, 0), [YEL, '#ff7a3d', '#ff4f8b'][j]); } k.add('gloss', G.cyl(0.36, 0.42, 0.85, 22), mx(0, 0.52, 0), BLU); k.add('gloss', G.cyl(0.38, 0.38, 0.1, 22), mx(0, 0.72, 0), WHT); k.add('gloss', G.ball(0.34, 18, 12), mx(0, 0.95, 0), YEL); k.add('gloss', G.ball(0.1), mx(0, 1.3, 0), RED); }); g.position.set(x, FY, 0); return g; });
    // 浮板：有厚度的方墊。真假共用外形，假的顏色稍微深一點、一直輕輕晃
    const pg = (() => { const k = new V.Kit(3); k.add('a', G.box(1.7, 0.6, 1.7, 0.16, 3), mx(0, -0.3, 0), '#e6e6e6', { ao: 0.25 }); k.add('a', G.box(1.42, 0.06, 1.42, 0.03), mx(0, 0.0, 0), '#ffffff'); for (const s of [-1, 1]) { k.add('a', G.box(1.2, 0.03, 0.09, 0.01), mx(0, 0.03, s * 0.36), '#fff3c4'); k.add('a', G.box(0.09, 0.03, 1.2, 0.01), mx(s * 0.36, 0.03, 0), '#fff3c4'); } return k.build({ a: keep(V.toy({ roughness: 0.42, key: 'gpad' })) }).children[0]; })();
    const pads = new T.InstancedMesh(pg.geometry, pg.material, ROWS * COLS); pads.castShadow = pads.receiveShadow = true; pads.frustumCulled = false; V.add(pads); game.st.fake.forEach((f, b) => pads.setColorAt(b, new T.Color(f ? '#f0ac1c' : '#ffcb30'))); const tl = game.st.fake.map(() => [0, 0]);
    // 擺錘：吊桿＋大海灘球
    const pens = PENX.map((x, j) => { const g = V.kit(k => { k.add('metal', G.cyl(0.06, 0.06, PENL - PENR, 10), mx(0, -(PENL - PENR) / 2, 0), '#9aa6b5'); k.add('gloss', G.cyl(0.17, 0.17, 0.34, 14), mx(0, 0, 0, 0, 0, HP), YEL); k.add('gloss', G.cyl(0.2, 0.3, 0.22, 16), mx(0, -PENL + PENR + 0.02, 0), '#3b4a5c'); for (let q = 0; q < 8; q++) k.add('gloss', new T.SphereGeometry(PENR, 5, 16, (q / 8) * 6.2832, 6.2832 / 8), mx(0, -PENL, 0), q % 2 ? WHT : [RED, BLU, '#ff7a3d', '#e0368c'][j]); k.add('gloss', G.tor(PENR + 0.01, 0.07, 8, 36), mx(0, -PENL, 0, HP), YEL); }); g.position.set(x, PENY, 0); return g; });
    // 池子裡的黃色小鴨
    const ducks = [[-19, -5.6, 1], [-4.5, 5.5, 0.9], [4.6, -5.6, 1.15], [24.5, 5.2, 1], [18, -4.9, 0.85]].map(([x, z, s], j) => { const g = V.kit(k => { k.add('gloss', G.ball(0.55, 20, 14), mx(0, 0.18, 0, 0, 0, 0, 1.2, 0.75, 0.95), '#ffd83d'); k.add('gloss', G.ball(0.36, 18, 12), mx(0.34, 0.72, 0), '#ffd83d'); k.add('gloss', G.cone(0.15, 0.3, 12), mx(0.74, 0.68, 0, 0, 0, -HP, 1, 1, 1.3), '#ff8a2e'); k.add('gloss', G.cone(0.2, 0.42, 10), mx(-0.66, 0.38, 0, 0, 0, 0.9), '#ffd83d'); for (const q of [-1, 1]) { k.add('gloss', G.ball(0.055), mx(0.58, 0.83, q * 0.19), '#1b1b22'); k.add('gloss', G.ball(0.26), mx(-0.08, 0.28, q * 0.48, 0, 0, 0, 1.2, 0.7, 0.5), '#ffc51f'); } }); g.position.set(x, WY, z); g.scale.setScalar(s); g.rotation.y = j * 1.3; return g; });
    // 頒獎台：平常收起來，比完才出現（放在第三關前面的草地上）
    const PDX = 20, PDZ = 10.2, podium = V.kit(k => { k.add('matte', G.box(11.6, 0.3, 4, 0.08), mx(0, 0.15, 0), '#dfeaf4', { ao: 0.2 }); for (const s of [-1, 1]) { k.add('matte', G.box(5.6, 0.05, 3.7, 0.02), mx(s * 2.85, 0.29, 0), s < 0 ? '#ff9a8d' : '#8db9ee'); k.add('matte', G.box(5.2, 0.45, 1.5, 0.08), mx(s * 2.85, 0.5, -1.05), s < 0 ? '#e2574a' : '#4a86d4'); } }); podium.position.set(PDX, 0, PDZ); podium.visible = false;

    const A = ps.map(p => V.actor(p)), ph = ps.map(() => 0), sq = ps.map(() => 0), spin = ps.map(() => 0), pv = ps.map((p, i) => ({ nj: 0, nl: 0, nw: 0, nh: 0, nd: 0, tp: game.st.tp[i] })), staff = [V.npc(1), V.npc(4), V.npc(6)]; let lv = -1, phs = 0, rec = 0, vt = 0, wx = PX[0], ww = 24, dt0 = 0; for (const a of A) a.g.scale.setScalar(CS);
    const fly = (a, u) => { a.kk = 40; return a.z().r(0, 0.42, -0.62, 1.38 + u * 0.12).j(3, -2.85, 0, 0.25).j(6, -2.85, 0, -0.25).j(4, -0.1).j(7, -0.1).j(2, -0.75).j(9, 0.15, 0, 0.12).j(12, 0.05, 0, -0.12).j(10, 0.35).j(13, 0.15).j(11, 0.7).j(14, 0.7); };          /* 撲：身體打橫、雙手往前伸 */
    const prone = a => { a.kk = 24; return a.z().r(0, 0.2, -0.62, 1.52).j(3, -2.6, 0, 0.7).j(6, -2.6, 0, -0.7).j(4, -0.4).j(7, -0.4).j(2, -0.5).j(9, 0.1, 0, 0.3).j(12, 0.1, 0, -0.3).j(10, 0.25).j(13, 0.6 + 0.4 * Math.sin(a.t * 12)); };     /* 趴在地上 */
    const swim = a => { const s = Math.sin(a.t * 13); a.kk = 26; return a.z().j(3, -0.4, 0, 2.2 + s * 0.6).j(6, -0.4, 0, -2.2 + s * 0.6).j(4, -0.5).j(7, -0.5).j(2, -0.25, s * 0.3).r(0, Math.sin(a.t * 6) * 0.07, 0, 0, 0, s * 0.12); };
    const pt = (x, y, z) => V.w(x, y, z, v2);
    V.light(PX[0] + 12, 0, 14);
    return {
      names: true,
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, fxOn = dt > 0 && mode === 'play'; vt += dt; dt0 = dt; podium.visible = res;
        if (res) { if (lv !== 9) { lv = 9; V.light(PDX, PDZ, 9); } } else if (st.lv !== lv) { lv = st.lv; V.light(PX[lv] + 12, 0, 14); }
        bars.forEach((g, j) => { g.rotation.y = -(st.ba[j] + (rest ? vt * BARW[j] : 0)); }); pens.forEach((g, j) => { g.rotation.x = rest ? -PENA * Math.sin((vt * 6.2832) / PENT[j] + j) : -st.pa[j]; });
        ducks.forEach((g, j) => { g.position.y = WY + Math.sin(vt * 1.7 + j * 2) * 0.05; g.rotation.y = j * 1.3 + Math.sin(vt * 0.35 + j) * 0.7; g.rotation.z = Math.sin(vt * 1.9 + j) * 0.06; });
        for (let b = 0; b < pads.count; b++) { // 浮板：往有人站的那一邊歪，假的自己一直晃
          let tx = 0, tz = 0; const r = Math.floor(b / COLS), bx = RX(r), bz = CZ(b % COLS), f = st.fake[b]; if (st.bn[b] && live) for (let i = 0; i < N; i++) if (!st.air[i] && Math.abs(st.x[i] - bx) < 1.1 && Math.abs(st.z[i] - bz) < 1.1) { tx += (st.z[i] - bz) * 0.07; tz -= (st.x[i] - bx) * 0.07; } const q = tl[b]; q[0] = U.damp(q[0], U.clamp(tx, -0.16, 0.16), 9, dt); q[1] = U.damp(q[1], U.clamp(tz, -0.16, 0.16), 9, dt);
          const w = f ? 0.05 : 0.008, y = FY - 0.03 - st.bo[b] + (f ? Math.sin(vt * 4.2 + b * 2) * 0.035 : Math.sin(vt * 1.5 + b) * 0.008); pads.setMatrixAt(b, M.compose(v.set(bx, y, bz), Q.setFromEuler(E.set(q[0] + Math.sin(vt * 5 + b) * w, 0, q[1] + Math.cos(vt * 4.4 + b * 1.7) * w)), S.set(1, 1, 1)));
        } pads.instanceMatrix.needsUpdate = true;
        ps.forEach((p, i) => {
          const a = A[i], o = pv[i], m = live ? st.md[i] : RUN, sp = live && !st.ph ? Math.hypot(st.vx[i], st.vz[i]) : 0, air = live && st.air[i]; let x = st.x[i], y = st.y[i], z = st.z[i], ry = rest ? HP * 0.45 : st.h[i]; a.update(dt); ph[i] += sp * dt * (3.6 / CS); a.g.visible = true;
          if (res) {
            const j = team[p.team].indexOf(p), n = team[p.team].length, s = p.team ? 1 : -1, w = info.win < 0 || info.win === p.team, back = n > 4 && j >= 4, k = back ? j - 4 : j, c = n > 4 ? (back ? n - 4 : 4) : n; x = PDX + s * (2.85 + (k - (c - 1) / 2) * 1.3 * (n > 1 ? 1 : 0) - (n < 4 ? (4 - n) * 0.32 : 0)); z = PDZ + (back ? -1.05 : n > 4 ? 0.95 : 0.7); y = back ? 0.73 : 0.32; w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; a.g.scale.setScalar(CS * 0.96); a.at(x, y, z, 0); a.apply(dt); return;
          }
          if (o.tp !== st.tp[i]) { o.tp = st.tp[i]; spin[i] = 0; a.idle().apply(1); if (fxOn) { pt(x, y + 0.5, z); V.fx.dust(v2.x, v2.y, v2.z, N > 8 ? 5 : 9, { c: '#ffffff', s: 0.24, v: 1.6 }); } }
          if (m === WET) { y = WY - 0.66 * CS; ry = 0.25; swim(a); a.face = V.FACE.shock; }
          else if (m === FLY) { fly(a, 1); a.face = V.FACE.effort; } else if (m === PRONE) { air ? fly(a, 1) : prone(a); a.face = V.FACE.dizzy; }
          else if (m === STUN) { if (air) { spin[i] += dt * 11; a.shock().r(0, 0.5 * Math.sin(Math.min(1.57, spin[i])), 0, -spin[i]); a.kk = 60; } else { spin[i] = 0; a.shock(); } a.face = V.FACE.dizzy; ry = Math.atan2(-st.vx[i], -st.vz[i]); if (!air) ry = st.h[i]; }
          else if (air) { a.jump(U.clamp(0.75 + st.vy[i] * 0.03, 0.35, 1)).j(1, 0.12); a.face = st.vy[i] > 0 ? V.FACE.effort : V.FACE.focus; }
          else if (sp > 0.6) { a.run(ph[i], U.sat(sp / SPD) * 0.75 + 0.2, 0.28); a.face = m === DONE ? V.FACE.happy : V.FACE.effort; }
          else if (m === DONE || (live && st.ph === 1 && m === DONE)) { a.cheer(); ry = 0; a.face = V.FACE.happy; } else if (live && st.ph === 1) { a.slump(); a.face = V.FACE.sad; } else { a.idle(); a.face = live ? V.FACE.focus : V.FACE.idle; }
          if (m !== STUN && spin[i]) { spin[i] = 0; a.P[48] = 0; }
          if (st.bl[i] > 0 && live) a.g.visible = Math.sin(st.bl[i] * 38) > -0.35; // 剛重生：閃爍
          if (o.nj !== st.nj[i]) { o.nj = st.nj[i]; sq[i] = -1; if (fxOn) { pt(x, y + 0.05, z); V.fx.dust(v2.x, v2.y, v2.z, 4, { c: '#ffffff', s: 0.13 }); } }
          if (o.nl !== st.nl[i]) { o.nl = st.nl[i]; sq[i] = 1; if (fxOn) { pt(x, y + 0.05, z); V.fx.dust(v2.x, v2.y, v2.z, 3, { c: '#ffffff', s: 0.12 }); } }
          if (o.nd !== st.nd[i]) { o.nd = st.nd[i]; if (fxOn) { pt(x, y + 0.2, z); V.fx.dust(v2.x, v2.y, v2.z, 6, { c: '#ffffff', s: 0.17 }); } }
          if (o.nh !== st.nh[i]) { o.nh = st.nh[i]; if (fxOn) { pt(x, y + 0.7, z); V.fx.pop(v2.x, v2.y, v2.z, '#ffe15a', 12, { v: 3.2 }); V.dir.shake(st.lv === 2 ? 0.34 : 0.16); } }
          if (o.nw !== st.nw[i]) { o.nw = st.nw[i]; if (fxOn) { pt(x, WY, z); V.fx.pop(v2.x, v2.y + 0.1, v2.z, '#bfe9ff', 20, { v: 3, up: 4.4, g: 11, s: 0.085, hdr: 1.2 }); V.fx.pop(v2.x, v2.y + 0.1, v2.z, '#ffffff', 10, { v: 1.6, up: 5.6, g: 11, s: 0.07, hdr: 1.2 }); V.fx.ring(v2.x, v2.z, '#e8f8ff', 1.5, WY + 0.04, 0.6); V.fx.ring(v2.x, v2.z, '#ffffff', 0.9, WY + 0.05, 0.4); } }
          sq[i] = U.damp(sq[i], 0, 11, dt); a.g.scale.set(CS * (1 + sq[i] * 0.1), CS * (1 - sq[i] * 0.16), CS * (1 + sq[i] * 0.1)); a.at(x, y, z, ry); a.apply(dt);
        });
        // 場邊：兩個救生員、一個在終點揮手的工作人員
        staff.forEach((a, j) => { a.update(dt); a.g.scale.setScalar(1.1); if (j < 2) { a.at([-10.5, 10.5][j], 1.76, -8.25, [-0.3, 0.3][j]); } else a.at(PX[Math.min(3, (res ? 3 : st.lv + 1))] + 1.5, 0, -7.7, 0); if (res || (live && st.fin && j === 2)) a.cheer(5); else if (j < 2) a.idle(1).j(6, -1.9 + Math.sin(vt * 3 + j) * 0.12, 0, -0.35).j(7, -1.5); else a.idle(1); a.face = V.FACE.happy; a.apply(dt); });
        // 第一個過關、換關：彩帶和閃光
        const k = st.lv * 2 + (st.rec[st.lv]?.f ? 1 : 0); if (fxOn && k > rec && k % 2) { pt(PX[st.lv + 1] + 1.5, 3.6, -0.5); V.fx.confetti(v2.x, v2.y, v2.z, st.lv === 2 ? 170 : 80, 4, { up: 1.5, d: 4 }); V.stage.flash(st.lv === 2 ? 0.2 : 0.1); } rec = Math.max(rec, k); if (fxOn && st.ph !== phs) { phs = st.ph; if (st.ph === 0 && st.lv) V.stage.flash(0.22); }
        // 人少的時候鏡頭拉近，跟著還在跑的人左右平移；人多就固定框住整關
        const L0 = PX[Math.min(2, st.lv)]; let a0 = L0, w0 = 24; if (few && live && st.ph !== 2) { let lo = 99, hi = -99; for (let i = 0; i < N; i++) { lo = Math.min(lo, st.x[i]); hi = Math.max(hi, st.x[i]); } w0 = U.clamp(hi - lo + 9.5, 18.5, 24); a0 = U.clamp((lo + hi) / 2 + 1.2 - w0 / 2, L0 - 0.3, L0 + 24.3 - w0); } else if (few && live) w0 = 18.5; if (rest) w0 = 17; const kk = st.ph === 2 ? 5 : 2; wx = U.damp(wx, a0, kk, dt); ww = U.damp(ww, w0, kk, dt);
        V.world.excite = rest ? 0.15 : res ? 0.9 : st.lv === 2 ? 0.8 : st.fin ? 0.65 : 0.4;
      },
      cam(st, mode) {
        if (mode === 'result') { V.lens(11, 16, 0.2); return V.shot([PDX, 3.3, PDZ + 11.2], [PDX, 1.35, PDZ - 0.4], 40); }
        if (mode === 'title') { V.lens(40, 60, 0.05); return V.shot([-6, 17, 40], [-2, 0.5, 0], 38); }
        const cx = wx + ww / 2, D = (ww * 0.5 + 0.75) / 0.476 + 2.8, e = 0.69, near = (24 - ww) * 0.07; V.lens(D, 34, 0.08); return Object.assign(V.shot([cx, 0.8 + D * Math.sin(e), D * Math.cos(e) + near], [cx, 0.8, -0.5 + near], 30), { k: st.ph === 2 ? 5 : 4 });
      },
      end() { for (const m of own) m.dispose(); pg.geometry.dispose(); },
    };
  },
};
