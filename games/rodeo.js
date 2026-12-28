// 牛仔競技：每人騎一頭機械牛，牛往哪邊歪、手機就往哪邊歪；喊「抓緊」就用力搖。撐越久分越多，撐過 8 秒另外加分。
// 街機邏輯：平衡遊戲那一路——跟著牛歪就坐得穩，跟不上抓力就掉，掉光就飛出去；騎越久牛越兇，摔下來又從溫馴的牛開始，所以強的人也會摔、弱的人也騎得到。
// 高潮：全場的牛同時大迴旋（搖不夠 4 下就飛出去），最後 10 秒瘋牛時間分數加倍，落後的隊還有機會。
const SECS = 55, MAD = 10, PRE = 0.9, TURN = 1.3, NEED = 4, NEEDH = 8, NEEDK = 6; // 總秒數、瘋牛時間幾秒、大迴旋預告幾秒、轉幾秒、要抓緊幾下（電腦選手）；真人用搖的要 8 下（手機一來一回算兩下，所以是四個來回）、用按的要 6 下，不然隨便晃兩下就過關，沒有人會飛出去
const LOOK = 0.25, LEAN = 0.35, GAP0 = 1.4, GAP1 = 0.55, TOL0 = 0.4, TOL1 = 0.28, FULL = 17; // 牛頭先甩幾秒、歪過去幾秒、換方向的間隔（溫馴→最兇）、容許差距（溫馴→最兇）、騎幾秒牛會到最兇
const DROP = 0.5, DROPK = 1.25, HEAL = 0.32, FLY = 0.8, DIZZY = 0.7, CLIMB = 1.1, SP = 2.2, G0 = 1.75, BACK = 1.2, ZB = -3.2; // 抓力每秒掉多少（基本＋差距×倍率）、每秒回復、飛、暈、爬回去各幾秒；牛的左右間距、中間留多寬、後排墊多高、後排的 z
const LZ = [2.75, 4.0, 3.95, 4.9]; // 四種落地方式的 z：0 頭插乾草堆、1 趴成大字、2 坐著冒金星、3 掛在前面的圍欄上
export default {
  id: 'rodeo', name: '牛仔競技', tag: '別被牛甩下來', mode: 'tilt', secs: SECS, time: 'golden', at: '18:50', place: { x: 0, z: 0, ry: 0 }, replay: false, late: true, open: true,
  how: '牛往哪邊歪，手機就跟著歪。喊「抓緊」就用力搖',
  awards: [['八秒牛仔', 'rdEight', 2, n => `撐過 8 秒 ${n} 次`], ['拋物線獎', 'rdFly', 5, n => `被甩飛 ${n} 次`], ['黏在牛上獎', 'rdSpin', 3, n => `大迴旋沒掉 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), Z = (v = 0) => ps.map(() => v);
    // 每人一個固定的位置：3 個人以上分前後兩排，後排墊高、左右錯開半格，所以每個人前面都有自己的一條「落地跑道」
    const slot = ps.map(p => { const j = team[p.team].indexOf(p), c = n[p.team] > 2 ? Math.ceil(n[p.team] / 2) : n[p.team], b = j >= c ? 1 : 0; return { x: (p.team ? 1 : -1) * (G0 + (j % c) * SP + (b ? SP / 2 : 0)), y: b ? BACK : 0, z: b ? ZB : 0, b }; });
    // s：0 騎著、1 飛在空中、2 落地暈、3 跑回去爬上牛；te 進入這個狀態的時間、du 這次飛幾秒、k 落地方式、far 大迴旋甩的（飛比較遠）
    // B 牛的歪度、T 騎士的重心、nx 下一個歪度、pv 牛頭正在預告、gr 抓力、sd 往哪一側滑、lv 牛的等級 0～3、ride 這次騎了幾秒、shk 這次大迴旋抓緊幾下、nd 這次要幾下、hat 帽子飛掉的時間（-1 還戴著）、joy 八秒後得意幾秒
    const st = { t: 0, s: Z(), te: Z(-9), du: Z(FLY), k: Z(), far: Z(), lx: slot.map(q => q.x), B: Z(), T: Z(), nx: Z(), pv: Z(), gr: Z(1), sd: Z(1), lv: Z(), ride: Z(), shk: Z(), nd: Z(NEED), hat: Z(-1), joy: Z(), sp: { on: 0, t0: -9, no: 0 }, mad: false, tip: '', tone: '', tipT: 0, ev: [] };
    const pts = Z(), acc = Z(), best = Z(), nx8 = Z(8), tx = Z(), seg = ps.map(() => ({ f: 0, to: 0, t0: -9 })), nt = ps.map(() => 0.9 + rng() * 0.8), mid = Z(-9), low = Z(), hist = ps.map(() => new Float32Array(32)), judged = Z(1), STEP = [-0.8, -0.4, 0, 0.4, 0.8]; let tick = 0, eid = 0;
    const spins = [11, 23, 35, 47].map((t, i) => t + (rng() - 0.5) * (i === 3 ? 0.6 : 1.6)), log = { fall: Z(), spinFall: [], spinOn: [], rides: 0, eights: 0, solo: Z() }; // 最後一次排在瘋牛時間的口令收掉之後
    const bt = ps.map(() => { const s = rng(); return { s, at: 1e9, aim: 0, fix: 0, x: 0, q: [], key: false }; });
    const ev = (k, i = -1) => st.ev.push({ id: eid++, t: st.t, k, i }), lag = p => (p.bot ? 0 : 0.04 + Math.min(0.2, (p.rtt || 0) / 2000)), hard = i => (st.mad ? 1 : K.sat(st.ride[i] / FULL)), tip = (s, tone, d) => { st.tip = s; st.tone = tone; st.tipT = d; };
    const calm = (i, wait) => { seg[i] = { f: st.B[i], to: 0, t0: st.t }; st.pv[i] = 0; st.nx[i] = 0; nt[i] = st.t + wait; };
    const buck = (p, far) => { // 被甩下來
      const i = p.i; best[i] = Math.max(best[i], st.ride[i]); log.fall[i]++; log.rides++; if (st.ride[i] >= 8) log.eights++; if (!far) log.solo[i]++;
      const r = rng(); st.k[i] = far ? (r < 0.45 ? 0 : r < 0.75 ? 3 : 2) : r < 0.36 ? 0 : r < 0.62 ? 1 : r < 0.86 ? 2 : 3; st.s[i] = 1; st.te[i] = st.t; st.du[i] = far ? FLY + 0.2 : FLY; st.far[i] = far ? 1 : 0; st.lx[i] = slot[i].x + (rng() - 0.5) * 0.16; if (st.hat[i] < 0) st.hat[i] = st.t; st.ride[i] = 0; st.lv[i] = st.mad ? 3 : 0; st.gr[i] = 1; low[i] = 0; nx8[i] = 8; st.joy[i] = 0; calm(i, 9);
      env.note(p, 'rdFly'); env.pop(p, '飛了！', 'bad'); env.fx(p, 'bad', '飛了！'); env.sfx('fall'); ev(far ? 'far' : 'fly', i); env.pads();
    };
    const squeeze = p => { const i = p.i, S = st.sp; if (!S.on || st.s[i] || judged[i]) return; const c = ++st.shk[i], nd = st.nd[i]; if (c < nd) env.fx(p, 'go', `${c} 下`); else if (c === nd) { env.fx(p, 'good', '抓牢了'); env.sfx('tick'); env.pads(); } ev('grip', i); };
    const val = t => { let s = 0; for (const p of team[t]) s += pts[p.i]; return Math.round(s / n[t]); };
    return {
      st, slot, log, bt, pts, best, LZ, BACK, ZB, SP, FLY, DIZZY, CLIMB, PRE, TURN, NEED, MAD, get over() { return false; },
      hud: () => ({ a: val(0), b: val(1), unit: '分', say: st.tip, tone: st.tip ? st.tone : '' }),
      pad(p) {
        const i = p.i, o = { mode: 'any', lr: '抓緊' };
        if (st.s[i]) return { ...o, big: '飛', tone: 'stop', hint: '被甩下來了，馬上爬回去' };
        if (st.sp.on) return st.shk[i] >= st.nd[i] ? { ...o, big: '穩', tone: 'go', hint: '抓牢了！撐到牛停下來' } : st.nd[i] === NEEDK ? { ...o, big: '抓', tone: 'stop', hint: '快連點「抓緊」！' } : { ...o, big: '搖', tone: 'stop', hint: '用力搖！抓緊！' };
        return low[i] ? { ...o, big: '險', tone: 'next', hint: '快掉了！跟著牛歪' } : { ...o, big: '歪', tone: 'go', hint: p.touch ? '牛往哪邊歪，就按那一邊' : '牛往哪邊歪，手機跟著歪' };
      },
      analog(p, a) { const x = K.clamp(a.x || 0, -1, 1), m = Math.abs(x); tx[p.i] = x; if (m > 0.02 && m < 0.98) mid[p.i] = st.t; }, // mid：上次收到「不是 -1、0、1」的傾斜是什麼時候，用來認出按鍵玩家
      input(p, e) { if (e.k === 'shake' || e.k === 'swing') squeeze(p); },
      bot(p, dt) {
        const i = p.i, b = bt[i], S = st.sp; if (st.t >= SECS) return;
        if (S.on) { // 大迴旋：技術好的搖得夠，差的常常愣住或搖太慢
          if (b.no !== S.no) { b.no = S.no; const bad = rng() < 0.28 + 0.4 * (1 - b.s), c = bad ? Math.floor(rng() * NEED) : NEED + Math.floor(rng() * 3), a = S.t0 + 0.3 + 0.3 * (1 - b.s) + rng() * 0.15; b.q = Array.from({ length: c }, (_, k) => a + ((k + rng() * 0.5) * 1.35) / Math.max(4, c)); }
          while (b.q.length && st.t >= b.q[0]) { b.q.shift(); this.input(p, { k: 'shake', p: 0.7 }); } b.x = 0; b.at = 1e9; b.fix = 0; this.analog(p, { x: 0 }); return;
        }
        if (st.s[i]) { b.x = 0; b.at = 1e9; b.fix = 0; this.analog(p, { x: 0 }); return; }
        if (st.pv[i] && b.seen !== nt[i]) { // 看到牛頭甩過去：過一下才反應，角度抓不準，偶爾歪錯邊
          b.seen = nt[i]; const h = hard(i), g = st.nx[i], wrong = rng() < 0.04 + 0.07 * (1 - b.s) + 0.09 * h; b.at = st.t + 0.15 + 0.3 * (1 - b.s) + rng() * 0.1 + h * 0.06; b.aim = wrong ? (g ? -g : rng() < 0.5 ? -0.8 : 0.8) : g + K.gauss(rng) * (0.09 + 0.1 * (1 - b.s)) * (1 + 0.5 * h); b.fix = wrong ? b.at + 0.4 + 0.35 * (1 - b.s) : 0; b.real = g;
        }
        if (st.t >= b.at) { b.x = b.aim; b.at = 1e9; } if (b.fix && st.t >= b.fix) { b.x = b.real; b.fix = 0; }
        this.analog(p, { x: b.key ? (Math.abs(b.x) > 0.2 ? Math.sign(b.x) : 0) : K.clamp(b.x, -1, 1) });
      },
      update(dt) {
        st.t += dt; const t = st.t, S = st.sp, end = t >= SECS; tick++; st.tipT -= dt; if (st.tipT <= 0) st.tip = ''; if (st.ev.length && t - st.ev[0].t > 1) st.ev = st.ev.filter(e => t - e.t <= 1);
        if (!st.mad && t >= SECS - MAD) { st.mad = true; for (const p of ps) st.lv[p.i] = 3; tip('瘋牛時間　分數加倍', 'yel', 1.7); env.sfx('boost'); env.sfx('horn'); ev('mad'); env.pads(); }
        // ── 大迴旋：全場的牛同一個時間 ──
        if (!S.on && spins.length && t >= spins[0]) { spins.shift(); S.on = 1; S.t0 = t; S.no++; for (const p of ps) { st.shk[p.i] = 0; st.nd[p.i] = p.bot ? NEED : p.touch || t - mid[p.i] > 1.2 ? NEEDK : NEEDH; judged[p.i] = st.s[p.i] ? 1 : 0; if (!st.s[p.i]) calm(p.i, 9); } log.spinOn.push(ps.filter(p => !st.s[p.i]).length); log.spinFall.push(0); tip('抓緊！', 'stop', PRE + TURN); env.sfx('moo'); ev('pre'); env.pads(); }
        if (S.on === 1 && t >= S.t0 + PRE) { S.on = 2; env.sfx('whoosh'); env.sfx('rev'); ev('spin'); }
        if (S.on === 2) {
          for (const p of ps) { const i = p.i; if (judged[i] || t < S.t0 + PRE + TURN + lag(p)) continue; judged[i] = 1; if (st.shk[i] < st.nd[i]) { log.spinFall[log.spinFall.length - 1]++; buck(p, true); } else { env.note(p, 'rdSpin'); env.pop(p, '撐住了', 'good'); env.fx(p, 'good', '撐住了！'); st.gr[i] = 1; calm(i, 0.7 + rng() * 0.5); } }
          if (t >= S.t0 + PRE + TURN && ps.every(p => judged[p.i])) { S.on = 0; ev('stop'); env.pads(); }
        }
        for (const p of ps) {
          const i = p.i, u = t - st.te[i]; st.joy[i] = Math.max(0, st.joy[i] - dt); st.T[i] += (tx[i] - st.T[i]) * (1 - Math.exp(-dt * 13));
          if (st.s[i] === 1 && u >= st.du[i]) { st.s[i] = 2; st.te[i] = t; env.sfx(st.k[i] === 0 ? 'soft' : st.k[i] === 3 ? 'boing' : 'thud'); ev('land', i); }
          else if (st.s[i] === 2 && u >= (st.far[i] ? DIZZY - 0.2 : DIZZY)) { st.s[i] = 3; st.te[i] = t; ev('up', i); }
          else if (st.s[i] === 3 && u >= CLIMB && !S.on && !end) { st.s[i] = 0; st.te[i] = t; st.hat[i] = -1; st.gr[i] = 1; st.T[i] = tx[i]; calm(i, 0.8 + rng() * 0.4); env.sfx('jump'); ev('on', i); env.pads(); } // 大迴旋轉到一半不能爬上去，先在旁邊等
          // 牛的歪度：先甩頭預告，再歪過去
          const q = seg[i], h = hard(i); if (!st.s[i] && !S.on && !end) {
            if (!st.pv[i] && t >= nt[i] - LOOK) { let g; do g = STEP[Math.floor(rng() * 5)]; while (Math.abs(g - q.to) < 0.1); st.nx[i] = g; st.pv[i] = 1; }
            if (st.pv[i] && t >= nt[i]) { seg[i] = { f: st.B[i], to: st.nx[i], t0: t }; st.pv[i] = 0; nt[i] = t + K.lerp(GAP0, GAP1, h) * (0.92 + rng() * 0.16); }
          }
          if (end && seg[i].to) calm(i, 99); { const g = seg[i]; st.B[i] = K.lerp(g.f, g.to, K.smooth(0, 1, (t - g.t0) / LEAN)); } hist[i][tick & 31] = st.B[i];
          if (st.s[i] || end) continue;
          // 分數與八秒
          acc[i] += dt * (st.mad ? 2 : 1); while (acc[i] >= 1) { acc[i]--; pts[i]++; } st.ride[i] += dt; best[i] = Math.max(best[i], st.ride[i]); const lv = st.mad ? 3 : Math.min(3, Math.floor(st.ride[i] / 8)); if (lv !== st.lv[i]) st.lv[i] = lv;
          if (st.ride[i] >= nx8[i]) { nx8[i] += 8; pts[i] += 2; st.joy[i] = 0.9; env.note(p, 'rdEight'); env.pop(p, '八秒！', 'big'); env.fx(p, 'good', '八秒！加 2 分'); env.sfx('ding'); ev('eight', i); }
          if (S.on) continue;
          // 抓力：重心跟牛差太多就一直掉。拿「玩家看到的那一刻」的牛來比，扣掉網路延遲
          const Bq = hist[i][(tick - Math.round(lag(p) * 60)) & 31], key = p.touch || t - mid[i] > 1.2, x = st.T[i], d = Math.abs(x - Bq), tol = K.lerp(TOL0, TOL1, h), ok = d <= tol || (key && (Math.abs(Bq) > 0.2 ? x * Bq > 0 && Math.abs(x) > 0.3 : Math.abs(x) < 0.5)); // 按鍵玩家只有 -1、0、1：方向對就算坐穩
          if (ok) st.gr[i] = Math.min(1, st.gr[i] + HEAL * dt); else { if (st.gr[i] > 0.85) st.sd[i] = Math.abs(Bq) > 0.3 ? Math.sign(Bq) : Math.sign(x) || 1; st.gr[i] -= dt * (DROP + DROPK * Math.min(1, d - tol)) * (st.mad ? 1.5 : 1 + 0.3 * h); }
          const lo = low[i] ? st.gr[i] < 0.55 : st.gr[i] < 0.4; if (lo !== !!low[i]) { low[i] = lo ? 1 : 0; if (lo) { env.fx(p, 'bad', '快掉了'); if (st.hat[i] < 0) { st.hat[i] = t; ev('hat', i); } } else if (t - st.hat[i] > 1) st.hat[i] = -1; env.pads(); }
          if (st.gr[i] <= 0) buck(p, false);
        }
      },
      score() { // 看板同分就比「全隊最長的一次連續騎乘」
        const v = [val(0), val(1)], top = [0, 1].map(k => Math.max(0, ...team[k].map(p => best[p.i]))), d = top[0] - top[1], tb = v[0] === v[1] && v[0] > 0 && Math.abs(d) > 1e-6, r = [...v]; if (tb) r[d > 0 ? 0 : 1] += 0.5;
        return { team: r, show: v.map(String), unit: tb ? '同分，比誰騎最久' : '分', eps: 0.25, stat: new Map(ps.map((p, i) => [p, best[i]])), statUnit: '秒', statName: '最久騎了' };
      },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, { slot, LZ, BACK, ZB, SP, CLIMB, PRE, TURN } = game, N = ps.length, big = Math.max(team[0].length, team[1].length), TAU = Math.PI * 2, HP = Math.PI / 2, RED = '#e2362a', BLUE = '#2456a6', TC = [RED, BLUE], GY = 0.14, PY = 0.66, SC = 1.32, BC = 0.7 * SC, RAIL = 0.95; // GY 泥地高度、PY 牛的轉軸離墊子多高、BC 角色身體中心離腳多高
    const v = new T.Vector3(), w = new T.Vector3(), c0 = new T.Vector3(), c1 = new T.Vector3(), M = new T.Matrix4(), M2 = new T.Matrix4(), M3 = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), junk = [], ALL = [], keep = o => (junk.push(o), o);
    const mat = o => keep(V.toy(o)), basic = o => keep(new T.MeshBasicMaterial({ vertexColors: true, ...o })), flat = g => g.rotateX(-HP);
    const inst = (g, m, k, cast = true) => { const e = new T.InstancedMesh(g, m, k); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); ALL.push(e); return V.add(e); }, put = (e, m, c = '#ffffff') => { if (e.count >= e.instanceMatrix.count) return; e.setMatrixAt(e.count, m); e.setColorAt(e.count, C.set(c)); e.count++; };
    const loc = (x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => M.compose(v.set(x, y, z), Q2.setFromEuler(E.set(rx, ry, rz)), typeof s === 'number' ? S.setScalar(s) : s), sub = (e, base, c, ...a) => put(e, M2.multiplyMatrices(base, loc(...a)), c);
    const merge = fn => { const k = new V.Kit(9), o = {}; fn((g, m, c, q) => k.add('a', g, m, c, q)); k.build({ a: Object.assign(basic({}), { userData: {} }) }).traverse(e => { if (e.isMesh) o.g = e.geometry; }); return o.g; };
    const canvas = (cw, ch, fn) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; fn(c.getContext('2d'), cw, ch); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return keep(t); };
    const maxX = Math.max(...slot.map(q => Math.abs(q.x))), XW = Math.max(7.4, maxX + 2.6), ZT = -6.6, ZF = LZ[3]; let sd = 11; const rn = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);

    // ───── 泥土場地：兩種深淺的土、耙過的痕跡 ─────
    V.M.dirt = V.toy({ roughness: 0.95, key: 'rdirt', rim: 0.25, world: true, fs: 'float q1 = vn(vW.xz * .9), q2 = vn(vW.xz * 3.7 + 9.), q3 = sin(vW.z * 9. + vn(vW.xz * .7) * 5.); diffuseColor.rgb *= .9 + .2 * q1 + .12 * q2 + .035 * q3;' });
    const WD = '#c08850', WL = '#e2ae74', WK = '#98653a';
    const bale = a => { a(G.box(1.02, 0.6, 0.68, 0.07, 3), mx(0, 0.3, 0), '#dfae45', { top: '#f6d272' }); for (const x of [-0.24, 0.24]) a(G.box(0.045, 0.62, 0.7, 0.02), mx(x, 0.3, 0), '#a8482e'); for (let i = 0; i < 26; i++) { const s = rn() < 0.5 ? 1 : -1; i % 2 ? a(G.box(0.022, 0.022, 0.24, 0.005, 1), mx((rn() - 0.5) * 0.9, 0.61, (rn() - 0.5) * 0.5, rn() * 0.5, rn() * 3, 0), '#ffe694') : a(G.box(0.2, 0.02, 0.02, 0.005, 1), mx((rn() - 0.5) * 0.8, 0.08 + rn() * 0.46, s * 0.345, 0, rn() * 0.6 - 0.3, rn() * 0.8 - 0.4), i % 4 ? '#ffe28a' : '#c4912f'); } };
    const barrel = a => { a(G.lathe([[0.001, 0], [0.34, 0], [0.42, 0.24], [0.44, 0.46], [0.42, 0.68], [0.34, 0.92], [0.29, 0.92], [0.29, 0.8], [0.001, 0.8]], 22), null, '#b5713a', { top: '#cc8a4c' }); for (const [y, r] of [[0.13, 0.388], [0.32, 0.436], [0.6, 0.436], [0.8, 0.388]]) a(G.cyl(r + 0.012, r + 0.012, 0.055, 22, true), mx(0, y, 0), '#4a5560'); for (let i = 0; i < 11; i++) { const q = (i / 11) * TAU; a(G.box(0.012, 0.3, 0.012, 0.004, 1), mx(Math.cos(q) * 0.44, 0.46, Math.sin(q) * 0.44), '#7d4a22'); } a(G.cyl(0.285, 0.285, 0.02, 20), mx(0, 0.82, 0), '#2c1a10'); };
    const front = new T.Group(); V.add(front);
    const fence = (k, x0, x1, z, rails) => { const c = Math.max(1, Math.round((x1 - x0) / 2.1)); for (let i = 0; i <= c; i++) { const x = U.lerp(x0, x1, i / c), h = Math.max(...rails) + 0.24; k.add('matte', G.cyl(0.085, 0.1, h, 9), mx(x, GY + h / 2, z, (rn() - 0.5) * 0.05, rn(), (rn() - 0.5) * 0.05), WD); k.add('matte', G.cone(0.1, 0.08, 9), mx(x, GY + h + 0.03, z), WL); } for (const y of rails) for (let i = 0; i < c; i++) k.add('matte', G.cyl(0.06, 0.065, (x1 - x0) / c + 0.12, 8), mx(U.lerp(x0, x1, (i + 0.5) / c), GY + y + (rn() - 0.5) * 0.03, z + 0.05, 0, 0, HP + (rn() - 0.5) * 0.02), i % 2 ? WL : '#d29a60'); };
    V.kit(k => {
      k.add('dirt', G.box(XW * 2 + 1.2, GY, 13.6, 0.06), mx(0, GY / 2, -0.4), '#f2bd84');
      for (let i = 0; i < 34; i++) k.add('matte', G.puff(0.05 + rn() * 0.05, 1, 0.3, i), mx((rn() - 0.5) * XW * 2, GY + 0.01, 6 - rn() * 11), rn() < 0.5 ? '#a8724a' : '#e3bd90');
      // 後面：四根橫桿的圍欄、閘門、墊高的木台（後排的牛站在上面）
      fence(k, -XW, -2.5, ZT, [0.4, 0.8, 1.2]); fence(k, 2.5, XW, ZT, [0.4, 0.8, 1.2]);
      for (const s of [-1, 1]) { const c = Math.max(2, Math.round(XW / 1.0)); for (let i = 0; i <= 4; i++) k.add('matte', G.cyl(0.085, 0.1, 1.44, 9), mx(s * XW, GY + 0.7, U.lerp(ZT, ZF, i / 4)), WD); for (const y of [0.4, 0.8, 1.2]) k.add('matte', G.cyl(0.06, 0.065, ZF - ZT, 8), mx(s * XW, GY + y, (ZT + ZF) / 2, HP), y > 1 ? WL : '#d29a60');
        for (let i = 0; i < Math.floor((XW - 2.6) / 2.05); i++) k.at(mx(s * (3.7 + i * 2.05), GY, ZT - 0.55), q => { const col = i % 2 ? '#fbf8f0' : s < 0 ? RED : BLUE, tr = i % 2 ? (s < 0 ? RED : BLUE) : '#fbf8f0'; for (const x of [-0.98, 0.98]) q.add('matte', G.box(0.17, 2.7, 0.17, 0.03), mx(x, 1.35, 0), WK); for (const y of [0.35, 0.85, 1.35, 1.85, 2.3]) q.add('matte', G.box(1.8, 0.24, 0.08, 0.03), mx(0, y, 0), col); q.add('matte', G.box(2.35, 0.16, 0.09, 0.03), mx(0, 1.33, 0.07, 0, 0, 0.82), tr); q.add('matte', G.box(2.2, 0.2, 0.3, 0.04), mx(0, 2.72, 0), WL); q.add('matte', G.cyl(0.27, 0.27, 0.05, 20), mx(0, 1.33, 0.14, HP), '#ffd23f'); q.add('matte', G.cyl(0.2, 0.2, 0.06, 20), mx(0, 1.33, 0.145, HP), WK); }); }
      if (big > 2) for (const s of [-1, 1]) { const xs = slot.filter(q => q.b && q.x * s > 0).map(q => Math.abs(q.x)); if (!xs.length) continue; const a = Math.min(...xs) - 1.2, b = Math.max(...xs) + 1.2, W = b - a, X = (s * (a + b)) / 2, c = Math.round(W / 0.3); k.add('matte', G.box(W, BACK - 0.06, 2.4, 0.03), mx(X, GY + BACK / 2 - 0.03, ZB), WK); for (let i = 0; i < c; i++) k.add('matte', G.box(W / c - 0.02, 0.07, 2.5, 0.015), mx(X - W / 2 + ((i + 0.5) * W) / c, GY + BACK - 0.035, ZB), i % 3 ? WL : '#d29a60'); k.add('matte', G.box(W, 0.26, 0.05, 0.02), mx(X, GY + BACK - 0.24, ZB + 1.24), s < 0 ? RED : BLUE); for (let i = 0, m = Math.round(W / 0.55); i < m; i++) k.add('matte', G.cyl(0.1, 0.1, 0.03, 5), mx(X - W / 2 + ((i + 0.5) * W) / m, GY + BACK - 0.24, ZB + 1.27, HP), '#fbf8f0'); }
      // 拱門：兩根大柱子加橫樑，招牌另外貼
      for (const s of [-1, 1]) { k.add('matte', G.cyl(0.2, 0.25, 4.55, 12), mx(s * 2.55, GY + 2.275, ZT - 0.5), WD, { top: WL }); k.add('matte', G.cyl(0.3, 0.32, 0.4, 12), mx(s * 2.55, GY + 0.2, ZT - 0.5), WK); for (const y of [2.2, 2.4]) k.add('matte', G.tor(0.215, 0.035, 6, 16), mx(s * 2.55, GY + y, ZT - 0.5, HP), '#f0dcae'); }
      k.add('matte', G.cyl(0.15, 0.15, 6.2, 12), mx(0, GY + 4.5, ZT - 0.5, 0, 0, HP), WD); k.add('matte', G.cyl(0.12, 0.12, 5.4, 12), mx(0, GY + 2.6, ZT - 0.5, 0, 0, HP), WD); k.add('matte', G.box(5.3, 1.86, 0.14, 0.06), mx(0, GY + 3.55, ZT - 0.42), '#6b3d1f');
      for (let i = 0; i < 38; i++) { const L = 2 * (5.1 + 1.66), d = (i / 38) * L, x = d < 5.1 ? d - 2.55 : d < 6.76 ? 2.55 : d < 11.86 ? 2.55 - (d - 6.76) : -2.55, y = d < 5.1 ? 0.83 : d < 6.76 ? 0.83 - (d - 5.1) : d < 11.86 ? -0.83 : -0.83 + (d - 11.86); k.add('glow', G.ball(0.055, 8, 6), mx(x, GY + 3.55 + y, ZT - 0.3), i % 2 ? '#fff0b0' : '#ffb545'); }
      for (let i = 0; i < 2; i++) k.at(mx((i ? 1 : -1) * 1.2, GY, ZT - 0.5), q => { for (const y of [0.4, 0.9, 1.4, 1.9]) q.add('matte', G.box(2.25, 0.2, 0.08, 0.03), mx(0, y, 0), '#fbf8f0'); q.add('matte', G.box(2.5, 0.15, 0.09, 0.03), mx(0, 1.15, 0.07, 0, 0, i ? 0.6 : -0.6), RED); });
      // 每頭牛底下的充氣墊和柱子
      slot.forEach((q, i) => { const tm = ps[i].team; k.at(mx(q.x, GY + q.y, q.z), a => { for (let j = 0; j < 10; j++) a.add('gloss', G.tor(0.8, 0.22, 10, 6, TAU / 10 - 0.02), mx(0, 0.17, 0, HP, 0, (j * TAU) / 10, 1, 1, 0.8), tm ? (j % 2 ? '#2f6fd0' : '#fdfbf5') : j % 2 ? '#ff8f7d' : '#e8392c'); a.add('gloss', G.cyl(0.74, 0.74, 0.12, 30), mx(0, 0.1, 0), tm ? '#dbe8f7' : '#ffc9bf'); a.add('metal', G.cyl(0.13, 0.17, PY - 0.05, 14), mx(0, PY / 2, 0), '#aeb6bf'); for (let j = 0; j < 4; j++) a.add('matte', G.tor(0.17, 0.05, 7, 18), mx(0, 0.24 + j * 0.095, 0, HP), '#2f3742'); }); });
      // 場邊的草捆、木桶、仙人掌、馬車輪
      const B = (x, z, y = 0, r = 0) => k.at(mx(x, GY + y, z, 0, r), q => bale((...a) => q.add('matte', ...a))), K = (x, z, s = 1) => k.at(mx(x, GY, z, 0, x, 0, s), q => barrel((...a) => q.add('matte', ...a)));
      const cactus = (x, z, s, r) => k.at(mx(x, GY, z, 0, r, 0, s), q => { const P = (g, m) => q.add('matte', g, m, '#3f9a55', { top: '#6cc46e' }); P(G.cap(0.24, 1.5, 6, 12), mx(0, 0.95, 0)); for (const [e, y, h] of [[-1, 0.85, 0.55], [1, 1.1, 0.45]]) { P(G.cap(0.14, 0.3, 5, 10), mx(e * 0.36, y, 0, 0, 0, HP)); P(G.cap(0.14, h, 5, 10), mx(e * 0.56, y + h / 2, 0)); } for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; q.add('matte', G.box(0.02, 1.5, 0.02, 0.005, 1), mx(Math.cos(a) * 0.238, 0.95, Math.sin(a) * 0.238), '#c9efb0'); } q.add('matte', G.puff(0.11, 1, 0.3, 2), mx(0, 1.98, 0), '#ff6f91'); q.add('matte', G.cyl(0.32, 0.26, 0.26, 14), mx(0, 0.1, 0), '#c8643c'); });
      const wheel = (x, z, r, ry) => k.at(mx(x, GY + r * 0.97, z, -0.16, ry), q => { q.add('matte', G.tor(r, 0.07, 8, 30), null, RED); q.add('metal', G.tor(r + 0.05, 0.035, 6, 30), null, '#5b6570'); for (let i = 0; i < 5; i++) q.add('matte', G.cyl(0.035, 0.035, r * 2, 7), mx(0, 0, 0, 0, 0, (i / 5) * Math.PI), WL); q.add('matte', G.cyl(0.14, 0.14, 0.2, 14), mx(0, 0, 0, HP), WK); });
      for (const s of [-1, 1]) { const x = s * (XW - 0.85); B(x - s * 0.1, -4.4, 0, 0.2 * s); B(x - s * 0.15, -5.4, 0, -0.1); B(x - s * 0.1, -4.9, 0.6, 0.12); K(x + s * 0.2, -2.9, 1.05); K(x - s * 0.55, -3.3, 0.95); cactus(x + s * 0.25, 1.4, 1.15, s * 0.4); wheel(s * (XW - 0.25), -0.6, 0.72, -s * 1.1); B(x + s * 0.1, 3.7, 0, s * 0.5); cactus(s * 3.35, ZT + 0.65, 0.9, -s * 0.3); B(s * (XW + 1.0), -6.0, 0, 0.3); if (N < 7) { B(s * 4.6, -4.7, 0, s * 0.25); B(s * 5.7, -4.9, 0, -s * 0.1); B(s * 5.1, -4.8, 0.6, s * 0.05); K(s * 3.6, -4.2, 1); wheel(s * 6.2, -3.4, 0.62, s * 0.3); } }
    });
    { const k = new V.Kit(3); fence(k, -XW, XW, ZF, [0.45, RAIL]); k.build(V.M, { parent: front }); }
    const SM = mat({ vertexColors: false, roughness: 0.7, rim: 0.3, key: 'rsign', emissive: '#ffffff', emissiveIntensity: 0.4, map: canvas(1024, 314, (g, cw, ch) => { g.fillStyle = '#8c5229'; g.fillRect(0, 0, cw, ch); for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#94592e' : '#824a24'; g.fillRect(0, (i * ch) / 6, cw, ch / 6 - 3); } g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 250px "YDH Num"'; g.lineJoin = 'round'; g.lineWidth = 34; g.strokeStyle = '#4a1f10'; g.strokeText('RODEO', cw / 2, ch / 2 + 12, 720); g.fillStyle = '#ffe9b8'; g.fillText('RODEO', cw / 2, ch / 2 + 12, 720); g.fillStyle = '#ffd23f'; for (const x of [76, cw - 76]) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - HP, r = i % 2 ? 24 : 58; g.lineTo(x + Math.cos(a) * r, ch / 2 + Math.sin(a) * r); } g.fill(); } }) }); SM.emissiveMap = SM.map; const sign = V.mesh(new T.PlaneGeometry(4.9, 1.5), SM, { cast: false }); sign.position.set(0, GY + 3.55, ZT - 0.34);
    // 三角彩旗：從拱門拉到兩邊的竿子，風吹會擺
    { const k = new V.Kit(4), poles = [2.55, 2.55 + (XW - 2.55) * 0.5, XW], tri = new T.CylinderGeometry(0.17, 0.17, 0.012, 3).rotateX(HP).rotateZ(Math.PI); for (const s of [-1, 1]) for (let j = 0; j < 2; j++) { const a = poles[j], b = poles[j + 1], c = Math.max(4, Math.round((b - a) / 0.42)), ya = j ? 4.1 : 4.35, yb = 4.1; for (let i = 0; i <= c; i++) { const u = i / c, x = U.lerp(a, b, u), y = U.lerp(ya, yb, u) - 4 * 0.5 * u * (1 - u); k.add('f', tri, mx(s * x, GY + y - 0.17, ZT - 0.5, 0, 0, 0, 1, 1.35, 1), ['#ef3b2e', '#fffaf0', '#2f66c8'][i % 3]); if (i) { const u0 = (i - 1) / c, xp = U.lerp(a, b, u0), yp = U.lerp(ya, yb, u0) - 2 * u0 * (1 - u0); k.add('r', G.cyl(0.014, 0.014, Math.hypot(x - xp, y - yp) + 0.02, 5), mx(s * (x + xp) / 2, GY + (y + yp) / 2, ZT - 0.5, 0, 0, HP + s * Math.atan2(y - yp, x - xp)), '#fff3d8'); } } }
      V.add(k.build({ f: mat({ roughness: 0.8, key: 'flag', side: T.DoubleSide, vs: 'transformed.z += sin(uTime * 3.2 + position.x * 2.1) * .07;' }), r: V.M.matte })); V.kit(q => { for (const s of [-1, 1]) for (const x of poles.slice(1)) { q.add('matte', G.cyl(0.055, 0.07, 4.2, 8), mx(s * x, GY + 2.1, ZT - 0.5), '#fbf8f0'); q.add('gloss', G.ball(0.11, 10, 8), mx(s * x, GY + 4.24, ZT - 0.5), '#ffd23f'); } }); }
    const lane = inst(merge(bale), mat({ roughness: 0.85, key: 'bale' }), 16), squash = ps.map(() => 9), bench = V.kit(k => { for (const s of [-1, 1]) for (let y = 0; y < 2; y++) for (let i = 0; i < 5; i++) k.at(mx(s * (0.75 + i * 1.06), GY + y * 0.6, 2.35, 0, (i % 2 ? 1 : -1) * 0.04), q => bale((...a) => q.add('matte', ...a))); }); bench.visible = false; // bench：結果畫面後排踩的草捆

    // ───── 機械牛：身體、頭、角、眼睛、尾巴各一組，全場共用幾何 ─────
    const tube = (P, r, n = 12) => new T.TubeGeometry(new T.CatmullRomCurve3(P.map(p => new T.Vector3(...p))), n, r, 8), bm = mat({ roughness: 0.42, key: 'bull', rim: 1.3 });
    const body = inst(merge(a => { a(G.ball(0.5, 28, 20), mx(0, 0, -0.05, 0, 0, 0, 0.92, 0.86, 1.5), '#b26a3a', { top: '#e09a5c' }); a(G.ball(0.4, 22, 16), mx(0, 0.1, 0.42, 0, 0, 0, 1.0, 0.95, 0.85), '#b26a3a', { top: '#e09a5c' }); a(G.ball(0.38, 20, 14), mx(0, -0.14, -0.05, 0, 0, 0, 0.9, 0.86, 1.45), '#f0c896'); for (const s of [-1, 1]) for (const z of [-0.45, 0.38]) { a(G.cap(0.12, 0.2, 5, 10), mx(s * 0.3, -0.36, z, z > 0 ? -0.5 : 0.45, 0, s * 0.18), '#9c5a30'); a(G.cyl(0.1, 0.125, 0.13, 12), mx(s * 0.335, -0.56, z + (z > 0 ? 0.13 : -0.12), z > 0 ? -0.5 : 0.45, 0, s * 0.18), '#2f2320'); } }), bm, 16);
    const cloth = inst(merge(a => { a(new T.CylinderGeometry(0.475, 0.475, 0.66, 26, 1, true, -1.25, 2.5).rotateX(-HP).scale(1, 0.95, 1), mx(0, 0.015, -0.1), '#ffffff'); }), mat({ roughness: 0.8, key: 'cloth', side: T.DoubleSide }), 16), trim = inst(merge(a => { for (const z of [-0.41, 0.21]) a(new T.TorusGeometry(0.48, 0.028, 7, 26, 2.5).rotateZ(HP - 1.25).scale(1, 0.95, 1), mx(0, 0.015, z), '#fff0c8'); a(tube([[-0.42, 0.24, 0.24], [0, 0.5, 0.26], [0.42, 0.24, 0.24]], 0.04), null, '#ecd29a'); a(tube([[0, 0.48, 0.26], [0.02, 0.66, 0.2], [-0.03, 0.62, 0.12]], 0.035), null, '#ecd29a'); }), bm, 16);
    const head = inst(merge(a => { a(G.ball(0.36, 24, 18), mx(0, 0, 0.12, 0, 0, 0, 1.0, 0.95, 0.95), '#b26a3a', { top: '#e09a5c' }); a(G.ball(0.27, 22, 16), mx(0, -0.14, 0.4, 0, 0, 0, 1.12, 0.78, 0.85), '#ffd9b4'); for (const s of [-1, 1]) { a(G.ball(0.055, 10, 8), mx(s * 0.11, -0.1, 0.605, 0, 0, 0, 1, 1.25, 0.5), '#4a2a1c'); a(G.ball(0.12, 12, 8), mx(s * 0.42, 0.1, 0.02, 0, 0, s * -0.35, 1.45, 0.6, 0.5), '#c47a48'); a(G.box(0.24, 0.075, 0.08, 0.03), mx(s * 0.14, 0.245, 0.385, -0.35, 0, s * 0.5), '#3a2018'); } a(G.puff(0.15, 1, 0.3, 3), mx(0, 0.33, 0.12), '#5a3018'); a(new T.TorusGeometry(0.1, 0.022, 8, 20), mx(0, -0.25, 0.6, 0.35), '#ffd23f'); a(tube([[-0.13, -0.28, 0.52], [0, -0.24, 0.6], [0.13, -0.28, 0.52]], 0.018), null, '#5a3018'); }), bm, 16);
    const horn = inst(merge(a => { for (const s of [-1, 1]) { const p = [[0.24, 0.24, 0.06], [0.46, 0.3, 0.08], [0.6, 0.44, 0.12], [0.62, 0.62, 0.16]]; p.forEach(([x, y, z], i) => { if (i < 3) a(tube([[s * x, y, z], [s * (x + p[i + 1][0]) / 2, (y + p[i + 1][1]) / 2 - 0.02, (z + p[i + 1][2]) / 2], [s * p[i + 1][0], p[i + 1][1], p[i + 1][2]]], 0.085 - i * 0.02, 5), null, '#ffffff'); }); a(G.cone(0.05, 0.16, 9), mx(s * 0.61, 0.69, 0.175, 0.15, 0, s * 0.1), '#ffffff'); a(G.ball(0.085, 10, 8), mx(s * 0.24, 0.24, 0.06), '#ffffff'); } }), mat({ roughness: 0.3, key: 'horn', rim: 1.4 }), 16);
    const eye = inst(merge(a => { for (const s of [-1, 1]) { a(G.ball(0.105, 14, 12), mx(s * 0.145, 0.12, 0.37, 0, 0, 0, 1, 1.1, 0.75), '#ffffff'); a(G.ball(0.048, 10, 8), mx(s * 0.12, 0.115, 0.442, 0, 0, 0, 1, 1.15, 0.5), '#1a0f0c'); } }), basic({}), 16, false), tail = inst(merge(a => { a(tube([[0, 0, 0], [0, 0.16, -0.18], [0, 0.1, -0.4]], 0.035), null, '#9c5a30'); a(G.puff(0.1, 1, 0.3, 5), mx(0, 0.06, -0.46, 0, 0, 0, 1, 1.3, 1), '#3a2018'); }), bm, 16);
    const TINT = ['#ffffff', '#6f6474', '#ffe0b8', '#b08878'], HORN = ['#fff6e0', '#ffe07a', '#ff9a3a', '#ff3a26'], EYE = ['#ffffff', '#fff0a0', '#ffb648', '#ff2a18'];

    // ───── 牛仔帽、星星、乾草屑、腳下的圈 ─────
    const hat = inst(merge(a => { const b = new T.CylinderGeometry(0.55, 0.55, 0.035, 36, 1), p = b.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); p.setXYZ(i, x * 1.06, p.getY(i) + 0.42 * x * x - 0.12 * z * z, z * 0.98); } b.computeVertexNormals(); a(b, null, '#dba262'); a(G.lathe([[0.001, 0.36], [0.12, 0.35], [0.26, 0.42], [0.33, 0.36], [0.39, 0.08], [0.4, 0]], 28), null, '#dba262', { top: '#f6c684' }); }), mat({ roughness: 0.75, key: 'hat', side: T.DoubleSide }), 18), hband = inst(G.cyl(0.392, 0.408, 0.09, 28, true).translate(0, 0.07, 0), mat({ vertexColors: false, roughness: 0.6, key: 'hband' }), 18);
    const star = inst(new T.OctahedronGeometry(0.085, 0), mat({ vertexColors: false, color: '#ffd23f', roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.8, key: 'dstar' }), 96), straw = inst(G.box(0.03, 0.34, 0.03, 0.01, 1), mat({ vertexColors: false, color: '#ffd968', roughness: 0.8, key: 'straw' }), 180), mark = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o })), ring = inst(flat(new T.RingGeometry(0.5, 0.62, 36)), mark({ opacity: 0.95 }), 16, false), disc = inst(flat(new T.CircleGeometry(0.5, 30)), mark({ opacity: 0.3 }), 16, false);

    // ───── 人 ─────
    const A = ps.map(p => V.actor(p)), LP = ps.map(() => new T.Vector3()), LQ = ps.map(() => new T.Quaternion()), ty = ps.map(() => 0), hv = ps.map(() => new T.Vector3()), wait = ps.map(() => 0), BM = ps.map(() => new T.Matrix4()), hm = ps.map(() => new T.Matrix4()); for (const a of A) a.g.scale.setScalar(SC);
    const clown = V.npc({ h: 9, s: 2, c: 0, a: 7 }), kg = V.mesh(merge(barrel), bm), CZ = 0.75, K = { s: 0, t: 0, x: 0, z: CZ, tg: -1, r: 0, y: 0 }; clown.g.scale.setScalar(SC); clown.pal[5].set('#ff6a1f'); clown.pal[1].set('#4ac3ff'); clown.pal[2].set('#ffe04a'); clown.pal[4].set('#ff3a2a'); clown.pal[6].set('#ff5fa2'); clown.pal[7].set('#ff5fa2');
    { const nose = new T.Mesh(G.ball(0.075, 14, 12), mat({ vertexColors: false, color: '#ff2a20', roughness: 0.25, key: 'nose' })), tie = new T.Mesh(merge(a => { for (const s of [-1, 1]) a(G.cone(0.09, 0.16, 10), mx(s * 0.08, 0, 0, 0, 0, s * HP), '#ff5fa2'); a(G.ball(0.045, 10, 8), null, '#ffd23f'); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) a(G.ball(0.038, 8, 6), mx(s * 0.09, -0.09 - i * 0.09, 0.02 - i * 0.004), i % 2 ? '#ffffff' : '#ff3a2a'); }), bm); nose.position.set(0, 0.225, 0.36); clown.bones[2].add(nose); tie.position.set(0, 0.2, 0.155); clown.bones[1].add(tie); nose.castShadow = tie.castShadow = true; }
    V.light(0, -0.5, Math.max(9, maxX + 4)); let clock = 0, seen = -1, zoom = 0, puffT = 0;
    const row = p => { const j = team[p.team].indexOf(p), c = team[p.team].length, k = c > 4 ? Math.ceil(c / 2) : c, r = Math.floor(j / k), s = p.team ? 1 : -1; return [s * ((big < 3 ? 1.0 : 0.72) + (j % k) * 1.12 + r * 0.5), r]; };
    // 把角色放到「身體中心在 c、方向是 q」的位置（飛行、倒插、掛著都用這個）；h：以腳算起多高的那一點當中心
    const place = (a, c, q, h = BC) => { a.g.quaternion.copy(q); w.set(0, -h, 0).applyQuaternion(q); a.g.position.copy(c).add(w); };
    const LAND = [[Math.PI + 0.12, 1.12], [HP, 0.4], [0, 0.6], [1.95, RAIL + GY + 0.13]], landAt = (st, i, o) => o.set(st.lx[i], LAND[st.k[i]][1], LZ[st.k[i]] + (st.k[i] === 3 ? 0.2 : 0)), seatY = i => GY + slot[i].y + PY + 1.0;
    const stars3 = (x, y, z, r = 0.42) => { for (let k = 0; k < 3; k++) { const g = clock * 6 + (k / 3) * TAU; put(star, loc(x + Math.cos(g) * r, y + Math.sin(g * 2) * 0.04, z + Math.sin(g) * r, 0, g * 2, 0, 1.15)); } };
    const kick = (a, s, amp, k) => a.j(9, -amp + Math.sin(s) * k, 0, 0.35).j(12, -amp - Math.sin(s) * k, 0, -0.35).j(10, 0.7 + Math.cos(s) * 0.6).j(13, 0.7 - Math.cos(s) * 0.6);
    const fx = (e, st) => { const i = e.i, q = slot[i]; if (e.k === 'spin') { V.dir.shake(0.55); V.stage.flash(0.16, [1, 0.9, 0.7]); for (const s of slot) V.fx.dust(s.x, GY + s.y + 0.2, s.z, 7, { v: 3, s: 0.2, c: '#e2b483' }); }
      else if (e.k === 'pre') { V.dir.shake(0.15); for (const s of slot) V.fx.dust(s.x, GY + s.y + 1.2, s.z + 1.2, 3, { v: 0.9, s: 0.12, c: '#ffffff', vz: 1.6 }); } else if (e.k === 'mad') { V.stage.flash(0.14, [1, 0.45, 0.3]); V.dir.shake(0.4); }
      else if (e.k === 'fly' || e.k === 'far') { V.fx.dust(q.x, GY + q.y + 1.5, q.z, 6, { v: 2.2, s: 0.16, c: '#fff1d8' }); V.dir.shake(e.k === 'far' ? 0.22 : 0.1); } else if (e.k === 'on') V.fx.dust(q.x, GY + q.y + 0.3, q.z, 4, { v: 1.4, c: '#e2b483' });
      else if (e.k === 'eight') { V.fx.pop(q.x, GY + q.y + 2.6, q.z + 0.2, '#ffd23f', 30, { v: 4.4, up: 2.2, s: 0.085, hdr: 2.2 }); V.fx.ring(q.x, q.z, '#ffd23f', 1.7, GY + q.y + 0.35, 0.6); for (const s of [-1, 1]) V.fx.dust(q.x + s * 0.15, GY + q.y + PY + 0.45, q.z + 1.35, 4, { v: 0.6, vx: s * 1.6, vz: 1.8, s: 0.12, c: '#ffffff' }); }
      else if (e.k === 'land') { const x = st.lx[i], z = LZ[st.k[i]]; if (st.k[i] === 0) { squash[i] = 0; V.fx.pop(x, 0.9, z, '#ffd968', 26, { v: 3.6, up: 3.2, s: 0.06, hdr: 1 }); V.fx.dust(x, 0.7, z, 6, { v: 1.8, c: '#ffe9a8' }); } else V.fx.dust(x, GY + 0.1, z, 9, { v: 2.4, s: 0.18, c: '#e2b483' }); V.dir.shake(st.far[i] ? 0.24 : 0.12); } };
    const hatAt = i => { M3.copy(A[i].bones[2].matrixWorld).multiply(loc(0, 0.45, -0.03, -0.1, 0, 0, 1)); return M3; };

    const self = {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, t = st.t, SPN = st.sp, su = live && SPN.on ? t - SPN.t0 : -1; clock += dt; for (const e of ALL) e.count = 0; if (dt && live) for (const e of st.ev) if (e.id > seen) { seen = e.id; fx(e, st); }
        front.visible = !res; bench.visible = res && big > 4; const turn = su > PRE ? U.sat((su - PRE) / TURN) : 0, yaw = TAU * 4 * (turn < 0.5 ? 2 * turn * turn * 0.98 + turn * 0.02 : 1 - (2 * (1 - turn) ** 2 * 0.98 + (1 - turn) * 0.02)), fast = turn > 0 && turn < 1 ? Math.sin(turn * Math.PI) : 0; puffT += dt; const puff = dt && puffT > 0.09; if (puff) puffT = 0; zoom = U.damp(zoom, su >= 0 || (live && t - SPN.t0 < PRE + TURN + 1.3) ? 1 : 0, 3.2, dt);
        ps.forEach((p, i) => {
          const a = A[i], q = slot[i], by = GY + q.y, lv = rest ? 0 : st.lv[i], s = live ? st.s[i] : 0, u = t - st.te[i], bB = live ? st.B[i] : Math.sin(clock * 1.1 + i) * 0.12, wild = live && !s ? 0.5 + 0.5 * U.sat(st.ride[i] / 16) + (st.mad ? 0.4 : 0) : 0.18, ph = clock * (rest || res ? 2.2 : 5.2 + lv * 1.5) + i * 1.9, pitch = su >= 0 && su < PRE ? 0.28 + Math.sin(clock * 34) * 0.04 : Math.sin(ph) * 0.17 * wild * (1 - fast), bob = Math.abs(Math.sin(ph * 0.5)) * 0.1 * wild, side = su < 0 && live && st.pv[i] ? st.nx[i] - bB : 0;
          // ── 牛 ──
          Q.setFromEuler(E.set(0, yaw, 0)); Q.multiply(Q2.setFromEuler(E.set(pitch, 0, -bB * 0.78, 'ZXY'))); E.order = 'XYZ'; const bs = BM[i].compose(v.set(q.x + bB * 0.18, by + PY, q.z), Q, S.setScalar(1.08)); bs.multiply(M2.makeTranslation(0, 0.48 + bob, 0)); const tint = TINT[(i * 3 + (i >> 1)) % 4]; put(body, bs, tint); put(cloth, bs, p.team ? '#f6f8fb' : RED); put(trim, bs, p.team ? '#7fa6e8' : '#ffffff');
          ty[i] = U.damp(ty[i], side ? U.clamp(side * 1.3, -1.15, 1.15) : bB * 0.45, side ? 22 : 9, dt); const hb = M3.multiplyMatrices(bs, loc(0, 0.16 + (su >= 0 && su < PRE ? -0.16 : 0), 0.82, 0.12 - pitch * 0.8, ty[i], -ty[i] * 0.35)); hm[i].copy(hb); put(head, hm[i], tint); put(horn, hm[i], HORN[lv]); put(eye, hm[i], EYE[lv]); sub(tail, bs, tint, 0, 0.12, -0.74, Math.sin(clock * 9 + i) * 0.3 - 0.1, Math.sin(clock * 7 + i) * 0.6, 0);
          if (puff && live && (lv === 3 || (lv === 2 && Math.sin(clock * 5 + i) > 0.6)) && (i + Math.floor(clock * 11)) % 3 === 0) { w.set((clock * 11) % 2 < 1 ? -0.12 : 0.12, -0.08, 0.64).applyMatrix4(hm[i]); V.fx.dust(w.x, w.y, w.z, 1, { v: 0.3, up: 0.9, vz: 1, s: 0.11, c: st.mad ? '#ffd9c8' : '#ffffff' }); } if (puff && fast > 0.3 && (i + Math.floor(clock * 11)) % 2) V.fx.dust(q.x, by + 0.25, q.z, 1, { v: 3, s: 0.17, c: '#e2b483' });
          // ── 騎士 ──
          a.update(dt); squash[i] += dt; let hon = true, face = V.FACE.focus, fx0 = 0;
          if (res) {
            const [X, r] = row(p), win = info.win < 0 || info.win === p.team; a.g.quaternion.identity(); a.at(X, GY + (r ? 1.22 : 0), r ? 2.35 : 3.75, 0); win ? a.cheer() : a.slump().j(2, -0.5).j(1, -0.1); a.face = win ? V.FACE.happy : V.FACE.sad; a.apply(dt); a.g.updateMatrixWorld(true);
            if (win) { const k = (clock * 0.62 + i * 0.37) % 1, h = k < 0.62 ? Math.sin((k / 0.62) * Math.PI) : 0; M3.copy(hatAt(i)); M3.premultiply(M2.makeTranslation(0, h * 1.25, 0)); if (h) M3.multiply(loc(0, 0, 0, 0, k * 14, Math.sin(k * 20) * 0.35)); put(hat, M3); put(hband, M3, p.team ? '#3f7fe0' : RED); }
            else for (let k = 0; k < 9; k++) { const g = k * 2.4 + i, hd = k < 6; M3.copy(a.bones[hd ? 2 : 1].matrixWorld).multiply(hd ? loc(Math.cos(g) * 0.2, 0.56 + (k % 2) * 0.05, Math.sin(g) * 0.2, Math.sin(g) * 0.8, 0, -Math.cos(g) * 0.8, 1.1) : loc((k - 7) * 0.17, 0.08 + (k % 2) * 0.1, 0.15, 1.0, 0, (k - 7) * 0.9, 0.9)); put(straw, M3); } return;
          }
          if (s === 0) {
            // 騎著：抓力越低，整個人越往牛的側邊滑下去
            const gr = live ? st.gr[i] : 1, sl = U.smooth(0, 1, 1 - gr), phi = st.sd[i] * sl * 1.45, L = live ? st.T[i] : 0, hug = su >= 0, bad = gr < 0.4; w.set(Math.sin(phi) * 0.5, Math.cos(phi) * 0.47 - 0.02, -0.12).applyMatrix4(bs); c0.copy(w);
            Q.setFromEuler(E.set(0, yaw, 0)); Q.multiply(Q2.setFromEuler(E.set(hug ? 0.3 + pitch * 0.5 : -pitch * 0.55, 0, -L * 0.62 - phi * 0.8))); if (fast) Q.multiply(Q2.setFromEuler(E.set(-0.5 * fast, 0, 0))); 
            if (wait[i] && live) { const k = U.sat(u / 0.28); c0.lerpVectors(LP[i], c0, k); c0.y += Math.sin(k * Math.PI) * 0.7; if (k >= 1) wait[i] = 0; } place(a, c0, Q, 0.44 * SC); a.kk = hug ? 40 : 26; a.z();
            if (bad) { const f = clock * 24 + i; kick(a, f, 0.5, 0.8); a.j(9, 0, 0, 0.45).j(12, 0, 0, -0.45).j(1, 0.15, 0, st.sd[i] * 0.3).j(2, -0.2, Math.sin(f) * 0.2).j(3, -1.2, 0, 1.6 + Math.sin(f) * 0.5).j(4, -0.3); face = V.FACE.shock; } else {
              a.j(9, -0.35, 0, 1.22).j(12, -0.35, 0, -1.22).j(10, 0.15, 0, -0.95).j(13, 0.15, 0, 0.95).j(11, -0.2).j(14, -0.2);
              if (hug) { a.j(1, 0.62).j(2, -0.45, Math.sin(clock * 31) * 0.12 * (1 + fast), 0).j(3, -1.7).j(6, -1.7); face = st.shk[i] >= st.nd[i] ? V.FACE.effort : V.FACE.shock; if (t - SPN.t0 < 0.25) face = V.FACE.shock; }
              else { a.j(1, 0.08 + pitch * 0.5, 0, -L * 0.25).j(2, -0.12, 0, L * 0.2).j(3, -0.35, 0, 2.35 + Math.sin(ph) * 0.28).j(4, -0.5 - Math.sin(ph + 1) * 0.3); face = !live ? V.FACE.idle : st.joy[i] > 0 ? V.FACE.happy : gr < 0.75 ? V.FACE.effort : V.FACE.focus; if (live && st.joy[i] > 0) a.j(3, 0, 0, 0.3); } }
            a.face = face; a.apply(dt); a.g.updateMatrixWorld(true); w.set(-0.02, 0.6, 0.24).applyMatrix4(bs); a.grab(-1, w); if (hug) { w.set(0.12, 0.55, 0.34).applyMatrix4(bs); a.grab(1, w); } fx0 = 1;
          } else if (s === 1) {
            // 飛：身體中心走拋物線，邊飛邊翻跟斗，最後剛好轉到落地的角度
            const k = U.sat(u / st.du[i]), [ang, ] = LAND[st.k[i]], n = st.far[i] ? 2 : 1, h = (st.far[i] ? 3.9 : 1.9) - q.y * 0.45; c0.set(q.x, seatY(i), q.z); landAt(st, i, c1); c0.lerp(c1, k); c0.y += 4 * h * k * (1 - k); Q.setFromEuler(E.set((ang + TAU * n) * (0.15 * k + 0.85 * k), Math.sin(k * Math.PI) * 0.7 * (i % 2 ? 1 : -1), 0)); place(a, c0, Q); a.z(); const f = clock * 26 + i; a.kk = 34; kick(a, f, 0.3, 0.9); a.j(9, 0, 0, 0.35).j(12, 0, 0, -0.35).j(3, Math.sin(f) * 0.7, 0, 2.0).j(6, -Math.sin(f) * 0.7, 0, -2.0).j(2, -0.2); a.face = V.FACE.shock; a.apply(dt); a.g.updateMatrixWorld(true);
            if (puff || (dt && st.far[i])) V.fx.dust(c0.x, c0.y, c0.z, 1, { v: 0.3, up: 0.1, s: st.far[i] ? 0.17 : 0.13, c: p.team ? '#dfeaff' : '#ffd0c4' }); hon = false;
          } else if (s === 2) {
            const k = st.k[i], f = clock * 22 + i, bump = Math.exp(-u * 7) * Math.sin(u * 30) * 0.12; landAt(st, i, c0); Q.setFromEuler(E.set(LAND[k][0] + (k === 0 ? Math.sin(clock * 9) * 0.06 : 0), 0, k === 0 ? Math.sin(clock * 11 + i) * 0.1 : k === 2 ? Math.sin(clock * 7) * 0.12 : 0)); c0.y += k === 1 ? Math.max(0, bump) : bump * 0.5; place(a, c0, Q); a.z(); a.kk = 30; face = V.FACE.dizzy;
            if (k === 0) { kick(a, f, 0.25, 0.95); a.j(9, 0, 0, 0.3).j(12, 0, 0, -0.3).j(3, 0.2, 0, 1.3).j(6, 0.2, 0, -1.3).j(4, -0.6).j(7, -0.6); } // 頭插進乾草堆，兩隻腳在外面亂踢
            else if (k === 1) { a.j(3, -0.1, 0, 2.2).j(6, -0.1, 0, -2.2).j(9, 0.05, 0, 0.7).j(12, 0.05, 0, -0.7).j(2, -1.42).j(1, -0.32); stars3(c0.x, 1.15, c0.z + 0.6, 0.4); }
            else if (k === 2) { a.j(9, -1.5, 0, 0.42).j(12, -1.5, 0, -0.42).j(10, 0.12).j(13, 0.12).j(3, 0.35, 0, 0.45).j(6, 0.35, 0, -0.45).j(1, 0.1, 0, Math.sin(clock * 7) * 0.12).j(2, 0.05, 0, Math.sin(clock * 7 + 1) * 0.3); stars3(c0.x, c0.y + 0.98, c0.z + 0.05, 0.46); }
            else { a.j(9, -1.9 + Math.sin(f * 0.4) * 0.12, 0, 0.12).j(12, -1.9 - Math.sin(f * 0.4) * 0.12, 0, -0.12).j(10, 0.2).j(13, 0.2).j(3, -1.95 + Math.sin(clock * 5) * 0.2, 0, 0.15).j(6, -1.95 - Math.sin(clock * 5) * 0.2, 0, -0.15).j(1, -0.1).j(2, -1.5); stars3(c0.x, c0.y + 0.55, c0.z + 0.6, 0.4); }
            a.face = face; a.apply(dt); a.g.updateMatrixWorld(true); hon = false; LP[i].copy(a.g.position); LQ[i].copy(Q);
          } else {
            // 爬起來、跑回去、跳上牛；剛好碰到大迴旋就先在旁邊等
            const k = U.sat((u - 0.12) / 0.62), dx = q.x - st.lx[i], z0 = st.k[i] === 3 ? LZ[3] - 0.45 : LZ[st.k[i]] - 0.3, z1 = q.z + 1.32; c1.set(q.x + 0.05, by, z1); const hold = SPN.on, jp = hold ? 0 : U.sat((u - 0.76) / (CLIMB - 0.76)); c0.set(U.lerp(st.lx[i], c1.x, k), U.lerp(GY, by, U.smooth(0.62, 0.95, k)) + (q.b ? Math.sin(U.sat((k - 0.6) / 0.4) * Math.PI) * 0.5 : 0) + (u < 0.24 ? Math.sin((u / 0.24) * Math.PI) * 0.3 : 0), U.lerp(z0, z1, k)); if (st.k[i] < 2 && k < 0.4 && st.k[i] !== 1) c0.y += 0.35 * (1 - k / 0.4);
            Q2.setFromEuler(E.set(0, Math.PI + dx * 0.3, 0)); if (u < 0.14) { Q.slerpQuaternions(LQ[i], Q2, u / 0.14); c0.lerpVectors(LP[i], w.copy(c0), u / 0.14); } else Q.copy(Q2);
            if (jp > 0) { w.set(0, 0.46, -0.12).applyMatrix4(bs); w.y -= 0.44 * SC; c0.lerpVectors(c1, w, jp); c0.y += Math.sin(jp * Math.PI) * 0.75; Q.slerp(Q2.setFromEuler(E.set(0, 0.01, 0)), U.smooth(0.2, 0.95, jp)); a.jump(1 - jp * 0.5).j(9, 0, 0, jp * 0.9).j(12, 0, 0, -jp * 0.9); face = V.FACE.happy; } else if (k < 1) { a.run(u * 30, 1, 0.25); face = V.FACE.effort; } else { a.idle(0.4).j(3, 0, 0, 2.2).j(6, 0, 0, -2.2); face = V.FACE.shock; Q.setFromEuler(E.set(0, 0.6, 0)); }
            wait[i] = hold && k >= 1 ? 1 : jp > 0 ? 0 : wait[i]; a.g.quaternion.copy(Q); a.g.position.copy(c0); LP[i].copy(c0); LP[i].y += 0.44 * SC; a.face = face; a.apply(dt); a.g.updateMatrixWorld(true); hon = jp > 0.5; fx0 = 2;
          }
          // ── 帽子：戴著、甩飛、掉在地上 ──
          const off = live && st.hat[i] >= 0 && !(s === 3 && hon); if (!off) { hatAt(i); if (fast) M3.multiply(loc(0, 0.16 * fast + Math.abs(Math.sin(clock * 37 + i)) * 0.12, 0, Math.sin(clock * 29) * 0.3 * fast, 0, Math.sin(clock * 23 + i) * 0.35 * fast)); hv[i].setFromMatrixPosition(M3); put(hat, M3); put(hband, M3, p.team ? '#3f7fe0' : RED); }
          else { const k = t - st.hat[i], sgn = i % 2 ? 1 : -1; if (k < 2.2) { const y = Math.max(GY + 0.08, hv[i].y + 4.6 * k - 5.2 * k * k), e = Math.min(k, 1.35), fl = y <= GY + 0.09; put(hat, loc(hv[i].x + sgn * 1.9 * e, y, hv[i].z + 1.5 * e, fl ? 0 : k * 9, k * 7, fl ? 0 : Math.sin(k * 6) * 0.7, SC * (1 - U.smooth(1.9, 2.2, k)))); put(hband, M, p.team ? '#3f7fe0' : RED); } }
          // ── 腳下的圈：騎著畫在墊子前面，飛出去畫在落地的地方 ──
          const rx = s === 1 || s === 2 ? st.lx[i] : s === 3 ? a.g.position.x : q.x, rz = s === 1 || s === 2 ? LZ[st.k[i]] : s === 3 ? a.g.position.z : q.z, ry = s === 1 || s === 2 || s === 3 ? (s === 3 && fx0 && q.b && a.g.position.z < ZB + 1.3 ? by : GY) + 0.02 : by + 0.02, rs = s ? 1 : 1.72; put(ring, loc(rx, ry, rz, 0, 0, 0, rs), p.team ? '#ffffff' : '#ff2a1a'); put(disc, loc(rx, ry, rz, 0, 0, 0, rs), TC[p.team]);
          const sq = squash[i] < 0.4 ? Math.sin((squash[i] / 0.4) * Math.PI) * 0.28 : 0; S.set(1 + sq * 0.4, 1 - sq, 1 + sq * 0.4); put(lane, M.compose(v.set(q.x, GY, LZ[0]), Q2.setFromEuler(E.set(0, Math.sin(i * 2.3) * 0.14, 0)), S));
        });
        if (dt) clownAct(st, dt, live, res, su);
        for (const e of ALL) { e.visible = e.count > 0; if (!e.visible) continue; e.instanceMatrix.needsUpdate = true; if (e.instanceColor) e.instanceColor.needsUpdate = true; }
        V.world.excite = rest ? 0.12 : res ? 0.9 : su >= 0 ? 1 : st.mad ? 0.85 : 0.35;
      },
      cam(st, mode) {
        const F = 30, th = Math.tan((F * Math.PI) / 360) * 1.778;
        if (mode === 'result') { const hw = big > 4 ? 0.72 + 3 * 1.12 + 1.2 : big > 2 ? 0.72 + (big - 1) * 1.12 + 0.8 : 3.0, d = big > 4 ? hw / th + 3.2 : Math.max(9.8, hw / th + 1.6); V.lens(d, 14, 0.18); return V.shot([0, 1.5 + d * 0.13, 3.6 + d], [0, big > 4 ? 2.1 : 1.6, 3.2], F); }
        const d = Math.max(15.4, (maxX + 0.95) / th + U.lerp(5.3, 3.9, U.sat((maxX - 5) / 4.5))) * (mode === 'title' || mode === 'try' ? 0.97 : 1 + 0.09 * zoom); V.lens(d, 26, 0.07); return Object.assign(V.shot([Math.sin(clock * 0.25) * 0.15, 1.5 + d * 0.33, d * 0.955], [0, 1.15 + zoom * 0.2 + d * 0.06, 0.2], F), { k: 4 });
      }, names: true, nameUp: () => 0.42, end() { for (const j of junk) j.dispose(); },
    }; return self;

    // ───── 小丑老師：躲在木桶裡探頭；有人飛出去就跑去扶；大迴旋被牛屁股掃到，連人帶桶滾出去 ─────
    function clownAct(st, dt, live, res, su) {
      const a = clown; a.update(dt); K.t += dt; const set = s => { K.s = s; K.t = 0; }, u = K.t; let bx = 0, by = GY, bz = CZ, roll = 0, bq = false; a.g.quaternion.identity();
      if (live && su > PRE + 0.3 && su < PRE + 0.6 && K.s !== 4) { set(4); K.x = 0; V.fx.dust(0, 0.6, CZ, 10, { v: 3, c: '#e2b483' }); V.dir.shake(0.2); }
      if (K.s === 0) { // 躲著：每隔幾秒探頭
        const c = u % 3.4, up = su >= 0 && su < PRE + 0.3 ? 1 : live || res ? U.smooth(0.7, 1.0, c) - U.smooth(2.5, 2.7, c) : U.smooth(0.7, 1.0, c) - U.smooth(3.1, 3.3, c); a.at(0, GY + U.lerp(-1.1, -0.18, up), CZ, Math.sin(clock * 1.7) * 0.7 * up); a.idle(0.6).j(3, -2.6 * up, 0, 0.3).j(6, res ? -2.6 : -0.9, 0, -0.2).j(4, -0.5 + Math.sin(clock * 10) * 0.4).j(7, -1); a.face = su >= 0 ? V.FACE.shock : V.FACE.happy; a.g.visible = up > 0.02;
        if (live && u > 0.8 && su < 0) { let tg = -1; ps.forEach((p, i) => { if (st.s[i] === 1 && Math.abs(st.lx[i]) < 7 && (tg < 0 || Math.abs(st.lx[i]) < Math.abs(st.lx[tg]))) tg = i; }); if (tg >= 0) { K.tg = tg; K.x = st.lx[tg] - Math.sign(st.lx[tg]) * 1.3; K.z = Math.min(4.0, LZ[st.k[tg]] - 0.1); set(1); } } }
      else if (K.s === 1 || K.s === 3) { // 跑過去／跑回來
        a.g.visible = true; const D = Math.hypot(K.x, K.z - CZ), k = U.sat(u / Math.max(0.35, D / 7.5)), e = K.s === 1 ? k : 1 - k, h = Math.sin(U.sat(e * 4) * Math.PI) * 0.8; a.at(K.x * e, GY + h, U.lerp(CZ, K.z, e), Math.atan2(K.x * (K.s === 1 ? 1 : -1), (K.z - CZ) * (K.s === 1 ? 1 : -1))); a.run(clock * 30, 1, 0.3).j(3, -1.6, 0, 0.6).j(6, -1.6, 0, -0.6); a.face = K.s === 1 ? V.FACE.shock : V.FACE.happy; if (k >= 1) set(K.s === 1 ? 2 : 0); }
      else if (K.s === 2) { a.at(K.x, GY, K.z, K.x < st.lx[K.tg] ? 1.0 : -1.0); a.z().j(1, 0.55).j(2, -0.3).j(3, -1.5 + Math.sin(clock * 16) * 0.35, 0, 0.1).j(6, -1.5 - Math.sin(clock * 16) * 0.35, 0, -0.1).j(9, -0.4).j(12, -0.4).j(10, 0.6).j(13, 0.6).r(0, -0.06 + Math.abs(Math.sin(clock * 12)) * 0.1, 0); a.kk = 24; a.face = V.FACE.shock; if (u > 0.5 && st.s[K.tg] !== 2 && st.s[K.tg] !== 1) set(3); }
      else { // 4：連桶一起滾到圍欄前面，暈一下，再扛回去
        bq = true; const k = U.easeOut(u / 1.1), back = U.sat((u - 2.5) / 0.8), z = U.lerp(CZ, 3.95, k); a.g.visible = true;
        if (u < 2.1) { roll = k * TAU * 2; const hop = Math.abs(Math.sin(k * 9)) * 0.55 * (1 - k); bz = z; by = GY + 0.44 + hop; Q.setFromEuler(E.set(roll, 0, 0)).multiply(Q2.setFromEuler(E.set(0, 0, -HP))); kg.quaternion.copy(Q); w.set(0, -0.46, 0).applyQuaternion(Q); kg.position.set(0, by, bz).add(w); place(a, c0.set(0.05, by, bz), Q, 0.62 * SC); a.z().j(3, -2.7 + Math.sin(clock * 25) * 0.4, 0, 0.5).j(6, -2.7 - Math.sin(clock * 25) * 0.4, 0, -0.5).j(2, -0.2); kick(a, clock * 24, 0.2, 0.6); a.kk = 30; a.face = u > 1 ? V.FACE.dizzy : V.FACE.shock; if (u > 1) { a.bones[2].getWorldPosition(w); stars3(w.x + 0.2, w.y + 0.55, w.z, 0.4); } else if (Math.sin(clock * 40) > 0.3) V.fx.dust(0, GY + 0.1, bz, 1, { v: 1.4, s: 0.16, c: '#e2b483' }); }
        else { bz = U.lerp(3.95, CZ, back); by = GY + (back > 0 && back < 1 ? 0.18 + Math.abs(Math.sin(back * 14)) * 0.1 : 0); kg.position.set(0, by, bz); kg.rotation.set(0, 0, 0); a.at(0, by + (back > 0 ? 0 : -0.1), bz, back > 0 ? Math.PI : 0); back > 0 ? a.run(clock * 30, 1, 0.1) : a.idle().j(2, 0, 0, Math.sin(clock * 9) * 0.4); a.face = V.FACE.dizzy; if (u > 3.35) set(0); } }
      if (!bq) { kg.position.set(0, GY, CZ); kg.rotation.set(0, 0, Math.sin(clock * 24) * (K.s === 0 && u % 3.4 > 0.45 && u % 3.4 < 0.75 ? 0.06 : 0)); } a.apply(dt);
    }
  },
};
