// 滾起司：英國鄉下的瘋狂傳統——一大輪起司從陡坡滾下去，一群人追著它衝下山。
// 街機邏輯：賭。跑得穩可以閃東西、撿小起司，但是最快只有 8.5；太快、踩到土丘、按「撲」就開始翻滾，
// 滾比跑快很多，可是幾乎不能轉彎、什麼都撿不到，前面有蕁麻也只能一頭栽進去。三趟一趟比一趟陡，想好好跑越來越難。
// 座標：x 往畫面右；z 是「沿著坡面往下走了幾公尺」，0 是山頂起跑線、LEN 是山腳終點線，再過去是平地（接人的壯漢、乾草捆）。坡的高低由畫面換算。
const LEN = 82, CATZ = LEN + 5.4, HAYZ = LEN + 9.6, LIM = 16, WAIT = 0.8, AFTER = 1.9, BACK = 1.1, LASTT = 1.8;            /* 坡長、壯漢站的地方、乾草牆、一趟最多幾秒、起司先跑幾秒、跑完停幾秒、回山頂幾秒、最後一趟跑完停幾秒 */
const GRAV = [3, 3.8, 4.6], PUSH = 3, RUNV = 8.5, OVER = 0.3, SIDE = 5, BRAKE = 10;                               /* 三趟的坡度加速、往下推再加多少、腳跟得上的極速、超過多久會摔、左右最快、煞車 */
const ROLLV = 12, ROLLA = 1.2, ROLLT = 2.5, UPT = 0.5, UPV = 4.5, SELFV = 5, DIVE = 4, DCD = 1.5;                 /* 滾的極速、滾的時候多加多少、滾多久自己站起來、按「站」要多久、站起來剩多少速度（按的／自己爬的）、撲加多少、撲的冷卻 */
const R = 0.5, MR = 0.75, SR = 0.95, NR = 1.15, STING = 1, CR = 0.62;                                            /* 半徑：人、土丘、羊、蕁麻；被刺幾秒；小起司撿得到的距離（再加人的半徑） */
const TEAZ = 36, CAMZ = LEN + 3;                                                                                 /* 端茶的觀眾站在哪、攝影師站在哪 */
const RUN = 0, ROLL = 1, OUCH = 2, DONE = 3;                                                                     /* 選手狀態：跑、滾、被蕁麻刺到、到終點 */
const MOUND = [7, 10, 14], SHEEP = [2, 3, 4], NETTLE = [3, 3, 4], NTH = ['第 1 趟', '第 2 趟', '第 3 趟'];
const ANG = [0.42, 0.5, 0.58];                                                                                   /* 畫面上三趟的坡度（弧度，約 24、29、33 度） */

export default {
  id: 'cheese', name: '滾起司', tag: '連滾帶爬追起司', mode: 'stick', btn: ['撲', '煞'], even: true, secs: 64, time: 'noon', at: '12:00', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false, lift: 0, liftIn: 0.1,
  how: '往下推搖桿衝下山。太快會開始滾，藍鍵煞住',
  awards: [['起司王', 'czWin', 1, n => `贏得 ${n} 輪起司`], ['滾地獎', 'czRoll', 6, n => `滾了 ${n} 次`], ['小起司獎', 'czMini', 3, n => `撿到 ${n} 顆小起司`], ['蕁麻獎', 'czNettle', 2, n => `被蕁麻刺到 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), W = K.clamp(10 + 1.2 * N, 12, 28), H = W / 2, idx = ps.map(p => team[p.team].indexOf(p)), sgn = () => (rng() < 0.5 ? -1 : 1);
    const NC = K.clamp(Math.round(N / 2), 3, 6), show = [0, 1, 2].map(k => [k, rng()]).sort((a, b) => a[1] - b[1]).map(q => q[0]); // 起司輪三趟各闖一種禍，順序隨機：0 飛進觀眾席打翻茶、1 撞倒攝影師、2 把壯漢當保齡球瓶
    // ph：0 等哨音、1 衝、2 這一趟結束（停一下）、3 回山頂。lt：哨音後幾秒。md 選手狀態、tm 這個狀態多久、up 正在站起來（剩幾秒）、ov 腳快跟不上了（0～1）、y／vy 被土丘彈起來的高度
    // rk 這一趟第幾名、sc 個人得分、nr／nn 滾了幾次、被刺幾次；fv 衝線的速度、kb 被哪個壯漢接、kh 把他撞倒了沒；ev 給畫面看的事件
    const st = { t: 0, W, lv: 0, ph: 0, pt: 0, lt: 0, fin: 0, over: 0, first: -1, pts: [0, 0], x: Z(), z: Z(), y: Z(), vx: Z(), vz: Z(), vy: Z(), md: Z(), tm: Z(), up: Z(), ov: Z(), cd: Z(), rk: Z(), sc: Z(), nr: Z(), nn: Z(), dv: Z(-9), fv: Z(), kb: Z(-1), kh: Z(), tx: Z(), tz: Z(),
      mo: [], sh: [], ne: [], mi: [], c: null, gag: 0, gs: 1, kx: Array.from({ length: NC }, (_, k) => (k - (NC - 1) / 2) * (W * 0.8 / NC)), kd: Array(NC).fill(0), ev: [] };
    const over = Z(), jolt = Z(), immune = Z(-1), sheepCd = Z(), log = { roll: Z(), race: Z(), len: [], win: Z(), mini: Z(), finT: [] }; let eid = 0, sT = -9; // log 是平衡測試用的統計，畫面不讀
    const ev = (k, x, z, i = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, z, i, o }); if (st.ev.length > 40) st.ev.shift(); }, sfx = (s, gap = 0.12) => { if (st.t - sT > gap) { sT = st.t; env.sfx(s); } }; // 十幾個人同時摔，聲音只出一次
    const lead = () => { let m = 0; for (let i = 0; i < N; i++) m = Math.max(m, Math.min(LEN + 2, st.z[i])); return m; };

    const lay = () => { // 每一趟重新排路上的東西：先放蕁麻、羊、土丘（彼此隔開），再撒小起司
      const lv = st.lv, all = [], put = (r, z0, z1, gap) => { let b = null, bs = -9; for (let k = 0; k < 14; k++) { const x = (rng() * 2 - 1) * (H - r - 0.3), z = z0 + rng() * (z1 - z0); let d = 9; for (const q of all) d = Math.min(d, Math.hypot(q[0] - x, q[1] - z) - q[2] - r); if (d > bs) { bs = d; b = [x, z, r]; } if (d > gap) break; } all.push(b); return b; };
      st.ne = Array.from({ length: NETTLE[lv] }, (_, k) => { const [x, z] = put(NR, 17 + k * 50 / NETTLE[lv], 28 + k * 50 / NETTLE[lv], 2); return { x, z }; });
      st.sh = Array.from({ length: SHEEP[lv] }, () => { const [x, z] = put(SR, 14, 74, 1.6), d = sgn(); return { x, z, y: 0, vx: 0, vz: 0, vy: 0, d, sp: 0.5 + rng() * 0.6, hit: 0, w: rng() * 3 }; });
      st.mo = Array.from({ length: MOUND[lv] }, () => { const [x, z] = put(MR, 9, 77, 1.1); return { x, z }; });
      st.mi = Array.from({ length: Math.max(4, Math.ceil(N * 0.75)) }, () => { const [x, z] = put(0.4, 12, 72, 0.7); return { x, z, by: -1 }; });
      st.gag = show[lv]; st.gs = sgn(); st.c = { x: 0, z: 1.6, y: 0, vx: 0, vz: 0, vy: 0, a: 0, s: 0, t: 0, x0: 0, z0: 0 };
    };
    const line = () => { // 一字排開，紅白交錯，每一趟左右對調
      ps.forEach((p, i) => { const t = p.team, j = idx[i], q = N < 2 ? 0 : ((j * 2 + (t + st.lv) % 2 + 0.5) / (KN * 2) - 0.5) * (W - 2.2); st.x[i] = q; st.z[i] = 0; for (const k of ['y', 'vx', 'vz', 'vy', 'md', 'tm', 'up', 'ov', 'rk', 'fv', 'kh', 'cd']) st[k][i] = 0; st.kb[i] = immune[i] = -1; over[i] = 0; Object.assign(bt[i], { plan: null, dive: 0, react: 0, see: {} }); }); st.kd.fill(0);
    };
    const roll = (p, why) => { const i = p.i; if (st.md[i] === ROLL) return; st.md[i] = ROLL; st.tm[i] = st.up[i] = 0; over[i] = st.ov[i] = 0; jolt[i] = 0.5; st.nr[i]++; bt[i].react = 0; env.note(p, 'czRoll'); ev('roll', st.x[i], st.z[i], i); sfx(why === 'dive' ? 'whoosh' : 'boing'); if (!p.bot) { env.pop(p, why === 'mound' ? '絆倒！' : why === 'dive' ? '撲！' : why === 'hit' ? '被撞倒！' : '滾了！', why === 'dive' ? 'good' : 'bad'); env.fx(p, why === 'dive' ? 'go' : 'bad', why === 'dive' ? '撲！' : '滾起來了'); } env.pads(); };
    const stand = (i, v) => { st.md[i] = RUN; st.tm[i] = st.up[i] = 0; st.vz[i] = Math.min(st.vz[i], v); st.vx[i] *= 0.3; over[i] = 0; env.pads(); };
    const finish = p => {
      const i = p.i, r = ++st.fin, v = (N <= 4 ? [5, 3] : [5, 3, 2])[r - 1] ?? 1; st.rk[i] = r; st.fv[i] = st.vz[i]; st.md[i] = DONE; st.tm[i] = st.up[i] = st.ov[i] = 0; st.sc[i] += v; st.pts[p.team] += v; log.finT.push(st.lt);
      let b = 0, bd = 9e9; for (let k = 0; k < NC; k++) { const d = Math.abs(st.kx[k] - st.x[i]) + (st.kd[k] > 0 ? 1.5 : 0); if (d < bd) { bd = d; b = k; } } st.kb[i] = b; st.kh[i] = 0;
      const s = r === 1 ? (st.x[i] < 0 ? -1 : 1) : 0; if (r === 1) { st.wx = s * (H - 2.4); st.tx[i] = st.wx; st.tz[i] = LEN + 2.9; } else { const m = Math.max(1, N - 1), q = -(H - 0.8) + ((r - 1.5) / m) * (W - 5.4); st.tx[i] = q * (st.wx < 0 ? -1 : 1); st.tz[i] = LEN + 7.7; }
      if (r === 1) { if (st.lv === 2) st.first = p.team; log.win[i]++; env.note(p, 'czWin'); env.sfx('win'); env.sfx('cheer'); ev('win', st.x[i], LEN, i); } else sfx('ding', 0.2); env.pop(p, r === 1 ? '第一！+5' : `+${v}`, r === 1 ? 'big' : 'good'); env.fx(p, 'good', `第 ${r} 名！`); env.pads();
    };

    // ── 電腦選手 ── g 是膽子（0 一路煞車、用跑的、繞去撿小起司；1 一路滾到底），s 是技術（看不看得到前面的蕁麻和羊、煞車煞得準不準）。都跟隊伍無關
    const bt = ps.map(() => ({ g: rng(), s: 0.15 + rng() * 0.75, plan: null, dive: 0, react: 0, see: {}, late: 0.2 + rng() * 0.4 }));
    const sees = (b, k) => (b.see[k] ??= rng() < 0.4 + 0.55 * b.s);
    lay(); line();

    return {
      st, log, get over() { return st.over > 0; },
      hud() { const s = st.ph === 3 || st.ph === 0 ? [st.lv ? '更陡了' : '追起司', st.lv ? 'yel' : '', NTH[st.lv]] : st.ph === 1 && st.lt > LIM - 3 ? [`還有${Math.max(1, Math.ceil(LIM - st.lt))}秒`, 'stop'] : ['', '']; return { a: Math.round((st.pts[0] * KN) / n[0]), b: Math.round((st.pts[1] * KN) / n[1]), unit: '分', say: s[0], tone: s[1], tag: s[2] || '' }; },
      pad(p) {
        const i = p.i, m = st.md[i], o = { mode: 'stick', a: '撲', b: '煞' }; if (m === DONE) return { ...o, big: String(st.rk[i]), tone: st.rk[i] === 1 ? 'win' : '', hint: st.rk[i] === 1 ? '第 1 名！起司是你的' : `第 ${st.rk[i]} 名` };
        if (st.ph === 2) return { ...o, big: '停', tone: 'stop', hint: '時間到，回山頂再來一趟' }; if (st.ph !== 1) return { ...o, big: '等', tone: 'stop', hint: '等起司先滾下去' };
        return m === ROLL ? { ...o, b: '站', big: '滾', tone: 'next', hint: '在滾了！按藍鍵站起來，或是就這樣滾下去' } : m === OUCH ? { ...o, big: '痛', tone: 'stop', hint: '被蕁麻刺到了' } : { ...o, big: '衝', tone: 'go', hint: '往下推衝下山。太快會開始滾，藍鍵煞車' };
      },
      input(p, e) {
        const i = p.i, m = st.md[i]; if (!e.d || st.ph !== 1) return;
        if (e.k === 'a' && m === RUN && st.cd[i] <= 0) { st.cd[i] = DCD; st.dv[i] = st.t; st.vz[i] = Math.min(ROLLV, st.vz[i] + DIVE); if (st.y[i] <= 0) { st.vy[i] = 3.4; st.y[i] = 0.01; } st.vx[i] = K.clamp(st.vx[i] * 0.6, -3, 3); roll(p, 'dive'); }
        if (e.k === 'b' && m === ROLL && !st.up[i]) { st.up[i] = UPT; env.sfx('skid'); env.fx(p, 'go', '站起來'); }
      },
      bot(p, dt) {
        const i = p.i, b = bt[i], an = p.an, m = st.md[i]; an.x = 0; an.y = -1; an.b = 0; if (st.ph !== 1 || m === DONE || m === OUCH) return; const x = st.x[i], z = st.z[i], v = st.vz[i], bold = b.g > 0.5, tap = k => this.input(p, { k, d: 1 });
        if (z > LEN - 6 && !b.dive) { b.dive = 1; if (rng() < 0.5) tap('a'); }
        if (m === ROLL) { b.react += dt; const w = bold ? 9 : b.late + (0.5 - b.g) * -0.3 + 0.35; an.x = -Math.sign(x) * (Math.abs(x) > H - 2 ? 1 : 0); if (b.react > w && z < LEN - 7) tap('b'); return; }
        if (!b.plan) { b.plan = { v: 7.1 + b.g * 1.6 + (rng() - 0.5) * 1.4 * (1 - b.s), go: 0.3 + rng() * 2.2, slip: rng() * 6 + 2.5 }; } b.plan.go -= dt; b.plan.slip -= dt;
        if (bold && b.plan.go <= 0 && b.g > 0.62 && z < LEN - 8) { tap('a'); b.plan.go = 0.6 + rng() * 2.5; return; }
        // 往哪邊跑：膽小的去撿小起司；看到前面有東西就閃
        let gx = x; if (b.g < 0.75) { let bs = 9e9; for (const q of st.mi) { if (q.by >= 0) continue; const dz = q.z - z, dx = Math.abs(q.x - x); if (dz < 0.3 || dz > 26) continue; const tight = dx / 4.4 - dz / Math.max(4, v); if (tight > (bold ? -0.3 : 0.1)) continue; const s = dz + dx * 0.8; if (s < bs) { bs = s; gx = q.x; } } }
        let dodge = 0; const look = 2 + v * (0.45 + 0.4 * b.s), haz = (x2, z2, r, k) => { const dz = z2 - z, dx = x2 - x; if (dz < -0.3 || dz > look || Math.abs(dx) > r + 0.65 || !sees(b, k)) return; dodge = dx > 0 ? -1 : 1; if (Math.abs(x2 + dodge * (r + 0.7)) > H - 0.4) dodge = -dodge; };
        st.mo.forEach((q, k) => haz(q.x, q.z, MR, 'm' + k)); st.sh.forEach((q, k) => haz(q.x, q.z, SR, 's' + k)); st.ne.forEach((q, k) => haz(q.x, q.z, NR, 'n' + k));
        an.x = dodge || K.clamp((gx - x) * 1.6, -1, 1); if (!bold) { if (v > b.plan.v && b.plan.slip > 0) an.b = 2; if (b.plan.slip < -0.8) b.plan.slip = 2.5 + rng() * 6; } // 每隔幾秒會忘記煞車，然後就滾起來了
      },
      update(dt) {
        st.t += dt; st.pt += dt; const g = GRAV[st.lv];
        if (st.ph === 0) { if (!st.c.s) { st.c.s = 1; st.c.vz = 5; ev('go', 0, 1); env.sfx('cowbell'); } if (st.pt > WAIT) { st.ph = 1; st.pt = st.lt = 0; env.sfx('whistle'); env.pads(); for (const p of ps) if (!p.bot) env.fx(p, 'go', '衝！'); } }
        else if (st.ph === 1) { st.lt += dt; if (st.fin === N || st.lt >= LIM) { st.ph = 2; st.pt = 0; log.len.push(st.lt); if (st.fin < N) env.sfx('buzzer'); env.pads(); } }
        else if (st.ph === 2) { if (st.lv === 2) { if (st.pt > LASTT) st.over = 1; } else if (st.pt > AFTER) { st.lv++; st.fin = 0; st.ph = 3; st.pt = 0; lay(); line(); env.sfx('flip'); env.say(`${NTH[st.lv]}，更陡`); env.pads(); } }
        else if (st.pt > BACK) { st.ph = 0; st.pt = 0; }

        // 起司輪：自己往下滾，離最前面的人太遠就慢一點（才會一直在畫面裡），永遠追不到
        const c = st.c; c.t += dt; if (c.s === 1) {
          const L0 = lead(), gap = c.z - L0, hold = st.gag === 0 && c.z > TEAZ - 8, want = hold ? K.clamp((TEAZ - 5 - c.z) * 3, 0.5, 9) : st.ph === 0 ? 7 : K.clamp(11.5 - (gap - 7.5) * 1.6, 3, 16) + (gap < 5 ? 6 : 0); c.vz = K.damp(c.vz, want, 3, dt); let ax = (rng() - 0.5) * 60; const side = st.gs * (H + 0.6), tg = st.gag === 0 ? side : st.gag === 1 ? st.gs * W * 0.27 : 0, from = st.gag === 0 ? TEAZ - 11 : LEN - 14; if (c.z > from) ax = K.clamp((tg - c.x) * 6 - c.vx * 3, -40, 40); c.vx = K.clamp(c.vx + ax * dt, -7, 7); c.x += c.vx * dt; c.z += c.vz * dt; if (st.gag !== 0 || c.z < from) if (Math.abs(c.x) > H - 0.7) { c.x = Math.sign(c.x) * (H - 0.7); c.vx *= -0.7; }
          c.a += (c.vz * dt) / 0.6; c.vy -= 16 * dt; c.y += c.vy * dt; if (c.y <= 0) { c.y = 0; c.vy = st.ph === 0 && c.t < 0.3 ? 0 : 2.5 + rng() * 3; if (st.ph === 1 && rng() < 0.3) ev('hop', c.x, c.z); } for (const q of st.sh) if (!q.vy && Math.hypot(q.x - c.x, q.z - c.z) < 1.3 && c.y < 1.2) { q.vy = 7; q.y = 0.01; q.vx = Math.sign(q.x - c.x || 1) * 4; q.vz = 3; q.hit = st.t; ev('baa', q.x, q.z); env.sfx('baa'); }
          const zt = st.gag === 1 ? CAMZ : CATZ - 0.6; if (st.gag === 0 ? c.z > TEAZ - 7 && L0 > TEAZ - 9 : c.z >= zt) { c.s = 2; c.t = 0; c.x0 = c.x; c.z0 = c.z; if (st.gag === 1) { ev('cam', c.x, c.z); env.sfx('crash'); } if (st.gag === 2) { ev('pins', c.x, c.z); env.sfx('crash'); for (let k = 0; k < NC; k++) if (Math.abs(st.kx[k] - c.x) < 4.6) st.kd[k] = 1.6; } }
        } else if (c.s === 2) { // 闖禍：0 飛過柵欄打翻茶；1、2 撞到人之後彈起來，掉在乾草上
          const u = c.t; c.a += dt * 14; if (st.gag === 0) { const k = Math.min(1, u / 0.6); c.x = K.lerp(c.x0, st.gs * (H + 1.9), k); c.z = K.lerp(c.z0, TEAZ + 0.6, k); c.y = 1.5 * k + 2.6 * Math.sin(k * Math.PI); if (u >= 0.6) { c.s = 3; c.t = 0; ev('tea', c.x, c.z); env.sfx('crash'); env.sfx('ting'); } } else { const k = Math.min(1, u / 1.1); c.x = K.lerp(c.x0, c.x0 * 0.6, k); c.z = K.lerp(c.z0, HAYZ, k); c.y = 1.3 * k + 4 * Math.sin(k * Math.PI); if (k >= 1) { c.s = 4; c.t = 0; } }
        } else if (c.s === 3) { c.a += dt * 12; c.x += st.gs * 5 * dt; c.z += 6 * dt; c.y = 1.5 + 5 * c.t - 8 * c.t * c.t; if (c.t > 1.4) c.s = 5; }
        // 羊：慢慢走，被撞就跳開
        for (const q of st.sh) { if (q.y > 0) { q.vy -= 18 * dt; q.y += q.vy * dt; q.x += q.vx * dt; q.z += q.vz * dt; if (q.y <= 0) { q.y = q.vy = 0; } } else { q.w -= dt; if (q.w < 0) { q.w = 2 + rng() * 3; if (rng() < 0.4) q.d = -q.d; } q.x += q.d * q.sp * dt; } if (Math.abs(q.x) > H - 1) { q.x = Math.sign(q.x) * (H - 1); q.d = -Math.sign(q.x); q.vx *= -0.5; } }
        for (let k = 0; k < NC; k++) st.kd[k] = Math.max(0, st.kd[k] - dt);
        for (let k = 0; k < NC; k++) { let bz = LEN - 16, x = (k - (NC - 1) / 2) * (W * 0.8 / NC); const home = x; if (st.kd[k] <= 0) { for (let i = 0; i < N; i++) if ((st.md[i] < DONE && st.z[i] > bz && Math.abs(st.x[i] - home) < W * 0.5 / NC + 0.6)) { bz = st.z[i]; x = st.x[i]; } st.kx[k] += K.clamp((x - st.kx[k]) * 5, -4, 4) * dt; } } // 壯漢看誰要衝過來就橫移去接

        for (const p of ps) {
          const i = p.i, m = st.md[i]; st.tm[i] += dt; st.cd[i] = Math.max(0, st.cd[i] - dt); sheepCd[i] = Math.max(0, sheepCd[i] - dt); if (st.ph === 0 || st.ph === 3) continue;
          if (st.y[i] > 0) { st.vy[i] -= 15 * dt; st.y[i] += st.vy[i] * dt; if (st.y[i] <= 0) st.y[i] = st.vy[i] = 0; }
          if (m === DONE) { // 過了終點：一頭撞進壯漢懷裡，停一下，再走到旁邊看別人出糗
            const b = st.kb[i]; if (!st.kh[i]) { st.z[i] += Math.max(5, st.vz[i]) * dt; st.x[i] += K.clamp((st.kx[b] - st.x[i]) * 9, -9, 9) * dt; if (st.z[i] >= CATZ - 0.75) { st.kh[i] = st.fv[i] > 9 || st.kd[b] > 0 ? 2 : 1; st.tm[i] = 0; if (st.kh[i] === 2) st.kd[b] = Math.max(st.kd[b], 1.25); ev('catch', st.x[i], st.z[i], i, st.kh[i]); sfx('thud', 0.08); } }
            else if (st.tm[i] < 1) { if (st.kh[i] === 2) st.z[i] = K.damp(st.z[i], CATZ + 1.3, 7, dt); } else { const dx = st.tx[i] - st.x[i], dz = st.tz[i] - st.z[i], d = Math.hypot(dx, dz), s = Math.min(d, 6.5 * dt); if (d > 0.02) { st.x[i] += (dx / d) * s; st.z[i] += (dz / d) * s; } st.vx[i] = d > 0.1 ? dx / d : 0; st.vz[i] = d > 0.1 ? dz / d : 0; } continue;
          }
          if (st.ph === 2) { st.vz[i] *= Math.exp(-5 * dt); st.vx[i] *= Math.exp(-5 * dt); st.z[i] += st.vz[i] * dt; continue; }
          log.race[i] += dt; if (m === ROLL) log.roll[i] += dt;
          const mg = Math.max(1, Math.hypot(p.an.x, p.an.y)), ax = p.an.x / mg, ay = -p.an.y / mg; let v = st.vz[i];
          if (m === OUCH) { v = 0; st.vx[i] = 0; const q = st.ne[immune[i]]; if (q) st.z[i] = K.damp(st.z[i], q.z + NR + 0.35, 9, dt); /* 踉蹌穿出來，在草叢前面跳腳才看得到 */ if (st.tm[i] >= STING) { st.md[i] = RUN; st.tm[i] = 0; v = 2; env.pads(); } }
          else if (m === ROLL) {
            if (st.up[i] > 0) { st.up[i] -= dt; v = K.damp(v, UPV, 5, dt); if (st.up[i] <= 0) { st.vz[i] = v; stand(i, UPV); v = st.vz[i]; } }
            else { v = Math.min(ROLLV, v + (g + ROLLA) * dt); if (st.tm[i] >= ROLLT) { st.vz[i] = v; stand(i, SELFV); v = st.vz[i]; } }
            jolt[i] -= dt; if (jolt[i] <= 0) { jolt[i] = 0.5; st.vx[i] += sgn() * (0.8 + rng() * 1.7); } st.vx[i] += (ax * SIDE * 0.2 - st.vx[i]) * (1 - Math.exp(-1.6 * dt));
          } else {
            const brake = p.an.b & 2; v += (brake ? -BRAKE : g + (ay > 0 ? PUSH * ay : 11 * ay)) * dt; v = K.clamp(v, 0, 9.4); st.vx[i] += (ax * SIDE - st.vx[i]) * (1 - Math.exp(-9 * dt));
            over[i] = v > RUNV ? over[i] + dt : Math.max(0, over[i] - dt * 2); st.ov[i] = K.sat((v - 6.5) / 2.2); if (over[i] > OVER) { st.vz[i] = v; roll(p, 'fast'); }
          }
          st.vz[i] = v; let x = st.x[i] + st.vx[i] * dt, z = st.z[i] + v * dt; if (Math.abs(x) > H - R) { x = Math.sign(x) * (H - R); if (Math.abs(st.vx[i]) > 2.5) { st.vx[i] *= -0.8; ev('bonk', x, z, i); sfx('bump'); } else st.vx[i] *= -0.3; } st.x[i] = x; st.z[i] = z;
          if (z >= LEN) { finish(p); continue; } if (st.md[i] === OUCH || st.y[i] > 0.9) continue;
          if (st.md[i] === RUN) for (const q of st.mi) if (q.by < 0 && Math.hypot(q.x - x, q.z - z) < CR + R) { q.by = i; st.sc[i]++; st.pts[p.team]++; log.mini[i]++; env.note(p, 'czMini'); env.pop(p, '+1', 'good'); env.fx(p, 'good', '小起司！'); env.sfx('item'); ev('mini', q.x, q.z, i); }
          for (const q of st.mo) if (Math.hypot(q.x - x, q.z - z) < MR + 0.15) { if (st.md[i] === RUN) { roll(p, 'mound'); st.vz[i] = Math.max(st.vz[i], 5); } if (st.y[i] <= 0) { st.y[i] = 0.01; st.vy[i] = 3 + st.vz[i] * 0.2; ev('mound', q.x, q.z, i); } }
          for (const q of st.sh) if (sheepCd[i] <= 0 && Math.hypot(q.x - x, q.z - z) < SR + R && q.y < 0.5) { const s = Math.sign(x - q.x || sgn()); sheepCd[i] = 0.7; st.vz[i] *= 0.5; st.vx[i] = s * 4.5; q.vx = -s * 3.5; q.vz = 2; q.vy = 6; q.y = 0.01; q.hit = st.t; q.d = -s; ev('baa', q.x, q.z, i); sfx('baa', 0.05); if (!p.bot) env.pop(p, '撞到羊', 'bad'); env.fx(p, 'bad', '撞到羊了'); }
          st.ne.forEach((q, k) => { const d = Math.hypot(q.x - x, q.z - z); if (immune[i] === k) { if (d > NR + 0.8) immune[i] = -1; } else if (d < NR + 0.1 && st.md[i] !== OUCH) { immune[i] = k; st.md[i] = OUCH; st.tm[i] = st.up[i] = st.ov[i] = 0; st.vz[i] = st.vx[i] = 0; st.nn[i]++; env.note(p, 'czNettle'); env.pop(p, '好痛！', 'bad'); env.fx(p, 'bad', '被蕁麻刺到'); sfx('bad'); ev('ouch', x, z, i); env.pads(); } });
        }
        if (st.ph === 1) for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { // 人撞人：推開；滾的撞到跑的，兩個一起滾（雪崩）
          if (st.md[i] === DONE || st.md[j] === DONE) continue; let dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || Math.abs(st.y[i] - st.y[j]) > 1) continue; if (d < 1e-3) { dx = 1; dz = 0; d = 1; } const o = (R * 2 - Math.min(d, R * 2)) * 0.5; dx /= d; dz /= d;
          for (const [q, s] of [[i, -1], [j, 1]]) if (st.md[q] !== OUCH) { st.x[q] = K.clamp(st.x[q] + dx * o * s, R - H, H - R); st.z[q] = Math.max(0, st.z[q] + dz * o * s * 0.5); st.vx[q] += dx * s * 0.6; }
          const a = st.md[i] === ROLL ? i : j, b = a === i ? j : i; if (st.md[a] === ROLL && st.md[b] === RUN && st.vz[a] - st.vz[b] > 4) { st.vz[b] = Math.max(st.vz[b], 6); st.vz[a] *= 0.8; roll(ps[b], 'hit'); }
        }
      },
      score() { const v = [0, 1].map(t => Math.round((st.pts[t] * KN) / n[t])), tie = v[0] === v[1] && v[0] > 0 && st.first >= 0; return { team: v.map((x, t) => x + (tie && st.first === t ? 0.5 : 0)), show: v.map(String), unit: tie ? '同分，比最後一趟' : '分', eps: 0.1, stat: new Map(ps.map((p, i) => [p, st.sc[i]])), statUnit: '分', statName: '拿下' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, W = game.st.W, H = W / 2, CS = N <= 4 ? 1.8 : N <= 8 ? 1.75 : 1.5, HP = Math.PI / 2, A0 = ANG[1], v = new T.Vector3(), v2 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), junk = [], keep = m => (junk.push(m), m), rnd = V.U.rng32(77);
    const RED = '#ee4035', WHT = '#fbf8f0', BLU = '#2f78d6', HAY = '#e8bd4e', WOOD = '#b98a58', STONE = '#b9b3a2';
    const hidden = V.world.g.visible; V.world.g.visible = false; // 這一款不在操場上：把學校收起來，自己做一座山坡（end() 會放回去）
    V.stage.time('noon', { az: 28, el: 52, sun: '#fff3d8', si: 3.5, mid: '#8cc7ea', hor: '#e3eef0', fog: '#cfe2e6', fd: 0.0042, cloud: '#f4f6f8' }); // 陰天裡透著陽光。太陽在觀眾這一側，坡面和臉才亮

    let ang = ANG[0]; /* 現在的坡度，換趟的時候整座山會變陡 */
    const at = (x, z, y = 0, o = v2) => (z < LEN ? o.set(x, (LEN - z) * Math.sin(ang) + y, (z - LEN) * Math.cos(ang)) : o.set(x, y, z - LEN)); // 規則的 (x, 沿坡 z, 離地高) → 場景座標
    // 山坡：一整組掛在 hill 底下，以山腳為軸轉成現在的坡度。裡面的座標：-Z 往上坡、Y 垂直坡面；up() 讓東西站直
    const hill = V.add(new T.Group()), up = (x, z, y = 0, ry = 0, s = 1) => mx(x, 0, z - LEN, -A0).multiply(mx(0, y, 0, 0, ry, 0, s));
    const grassFS = `{ vec2 q = vW.xz; float a = vn(q * .16) , b = vn(q * .7 + 9.), c = vn(q * 3.1); vec3 g = mix(vec3(.20, .45, .10), vec3(.42, .68, .17), a * .65 + b * .35); g *= .86 + .28 * c; float far = smoothstep(20., 34., abs(q.x) + max(0., -q.y - 120.)); vec2 f = q / vec2(26., 21.) + vec2(floor(q.y / 21.) * .37, 0.); vec2 id = floor(f), e = abs(fract(f) - .5); float r = h21(id + 3.); vec3 fld = mix(vec3(.30, .52, .16), vec3(.62, .68, .28), r) * (.9 + .2 * b); fld = mix(fld, vec3(.42, .42, .37), smoothstep(.482, .488, max(e.x, e.y))); diffuseColor.rgb = mix(g, fld, far * uF); float mud = smoothstep(.60, .82, vn(vec2(q.x * .9, q.y * .13) + 4.) * .75 + b * .3) * (1. - smoothstep(uH - 1.5, uH + .5, abs(q.x))) * (1. - uF); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .29, .15), mud * .55); }`;
    const grass = f => keep(V.toy({ vertexColors: false, roughness: 0.95, world: true, key: 'czg' + f, rim: 0.35, u: { uF: { value: f }, uH: { value: H } }, fsHead: 'uniform float uF, uH;', fs: grassFS }));
    { const g = new T.PlaneGeometry(H * 2 + 60, LEN + 40, 50, 46).rotateX(-HP), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i) - (LEN + 40) / 2 + 1, o = Math.max(0, Math.abs(x) - H - 5.5), k = Math.max(0, -z - LEN - 5); p.setY(i, -o * o * 0.17 - k * k * 0.05 + 0.1 * Math.sin(x * 0.7) * Math.sin(z * 0.45) * (Math.abs(x) > H ? 1 : 0.35) - 0.02); p.setZ(i, z); } g.computeVertexNormals(); hill.add(V.mesh(g, grass(0), { cast: false })); }
    { const m = V.mesh(new T.PlaneGeometry(520, 420).rotateX(-HP), grass(1), { cast: false }); m.position.set(0, -0.06, -120); const f = V.mesh(new T.PlaneGeometry(W + 16, 40).rotateX(-HP), grass(0), { cast: false }); f.position.set(0, -0.005, 19); }
    const hk = fn => { const k = new V.Kit(5); fn(k); return k.build(V.M, { parent: hill }); };
    hk(k => {
      for (const s of [-1, 1]) { const x = s * (H + 0.15); for (let z = 0; z <= LEN; z += 2.05) k.add('matte', G.box(0.17, 1.35, 0.17, 0.04), up(x, z, 0.6, 0), WOOD, { j: 0.12, ao: 0.3 }); for (const y of [0.5, 0.98]) for (let z = 0; z < LEN - 1; z += 4.1) k.add('matte', G.box(0.09, 0.17, 4.12, 0.03), mx(x - s * 0.1, y, z + 2.05 - LEN, 0, rnd() * 0.02 - 0.01), '#cfa06a', { j: 0.14 }); }
      // 觀眾的雨傘
      for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, z = 5 + i * 5.4, c = [['#7a5fd0', '#efe7ff'], ['#e08a00', '#fff1cf'], ['#1f9e8a', '#dff7f0'], ['#d9488f', '#ffe3ef']][i % 4]; k.at(up(s * (H + 3.3), z), q => { q.add('gloss', G.cyl(0.03, 0.03, 1.5, 6), mx(0, 2.6, 0), '#4a4a55'); for (let j = 0; j < 8; j++) q.add('matte', new T.ConeGeometry(1.15, 0.75, 3, 1, true, (j / 8) * 6.2832, 0.7854), mx(0, 3.4, 0), c[j % 2]); }); }
      k.at(up(0, -1.5), q => q.add('matte', G.box(2, 1.1, 1.1, 0.1), mx(0, 0.5, 0), HAY, { top: '#f6d880', ao: 0.2 })); // 主持人站的乾草捆
      // 山頂的門：兩根柱子
      k.at(up(0, -2.6), q => { for (const s of [-1, 1]) { q.add('matte', G.cyl(0.14, 0.17, 5.4, 10), mx(s * 5.1, 2.5, 0), WOOD); q.add('gloss', G.ball(0.26), mx(s * 5.1, 5.3, 0), '#f3c23c'); } });
    });
    const canvas = (w, h, fn) => { const e = document.createElement('canvas'); e.width = w; e.height = h; const g = e.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; fn(g); const t = keep(new T.CanvasTexture(e)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return keep(new T.MeshStandardMaterial({ map: t, roughness: 0.8, side: T.DoubleSide, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.18 })); };
    const FONT = n => `400 ${n}px "YDH Num"`;
    { const m = V.mesh(new T.PlaneGeometry(10, 1.6), canvas(1200, 192, g => { g.fillStyle = '#fff8e8'; g.fillRect(0, 0, 1200, 192); g.fillStyle = '#e08a00'; g.fillRect(0, 0, 1200, 14); g.fillRect(0, 178, 1200, 14); g.fillStyle = '#8a3b12'; g.font = FONT(140); g.fillText('CHEESE ROLLING', 600, 102); })); hill.add(m); m.matrixAutoUpdate = false; m.matrix.copy(up(0, -2.45, 4.65)); }
    { const ww = Math.round(W * 60), m = V.mesh(new T.PlaneGeometry(W, 2.2).rotateX(-HP), canvas(ww, 132, g => { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, ww, 132); g.fillStyle = '#23262e'; for (let i = 0; i * 22 < ww; i++) for (const [r, y] of [[0, 0], [1, 16], [0, 100], [1, 116]]) if ((i + r) % 2) g.fillRect(i * 22, y, 22, 16); g.fillStyle = '#d6322a'; g.font = FONT(66); const c = N > 4 ? 3 : 1; for (let i = 0; i < c; i++) g.fillText('FINISH', (ww * (i + 0.5)) / c, 70); }), { cast: false }); m.position.set(0, 0.035, 1.1); m.material.polygonOffset = true; m.material.polygonOffsetFactor = -4; }

    V.kit(k => {
      // 山腳：乾草捆堆成的牆，兩層，前後錯開
      const nb = Math.ceil((W + 5) / 1.72); for (let r = 0; r < 2; r++) for (let i = 0; i < nb - r; i++) { const x = (i - (nb - r - 1) / 2) * 1.72; if (r && Math.abs(x) < H - 0.6) continue; k.at(mx(x, 0.38 + r * 0.74, HAYZ - LEN + (rnd() - 0.5) * 0.2, 0, (rnd() - 0.5) * 0.12), q => { q.add('matte', G.box(1.66, 0.74, 0.95, 0.12), mx(), HAY, { top: '#f6d880', j: 0.1, ao: 0.25 }); for (const s of [-0.45, 0.45]) q.add('matte', G.box(0.05, 0.765, 0.98, 0.02), mx(s, 0, 0), '#a8762a'); }); }
      for (const s of [-1, 1]) { for (let z = 0.6; z < 9; z += 2) k.add('matte', G.box(0.17, 1.3, 0.17, 0.04), mx(s * (H + 0.15), 0.6, z), WOOD, { ao: 0.3 }); for (const y of [0.5, 0.98]) k.add('matte', G.box(0.09, 0.17, 9.2, 0.03), mx(s * (H + 0.05), y, 4.6), '#cfa06a'); for (const q of [0, 2.9]) k.add('matte', G.cyl(0.09, 0.1, 4.2, 8), mx(s * (H + 1.2 + q), 2.1, 0.4), WOOD); }
      // 遠處：連綿的丘陵、石牆、石頭農舍、樹
      for (const [x, z, r, h, c] of [[-120, -150, 80, 34, '#7fb35a'], [-60, -210, 90, 48, '#8fbb74'], [40, -220, 90, 44, '#96bf80'], [120, -160, 85, 36, '#7cb058'], [-190, -110, 80, 30, '#86b867'], [195, -110, 80, 28, '#8cbc6c'], [-95, -70, 34, 12, '#6ea847'], [98, -72, 36, 13, '#74ad4b']]) k.add('matte', G.ball(1, 40, 16), mx(x, -2, z, 0, 0, 0, r, h, r * 0.7), c);
      const house = (x, y, z, s, ry) => k.at(mx(x, y, z, 0, ry, 0, s), q => { q.add('matte', G.box(5, 3, 3.6, 0.1), mx(0, 1.5, 0), '#d8c9a4', { ao: 0.2 }); for (const f of [-1, 1]) q.add('matte', G.box(5.5, 0.22, 2.75, 0.05), mx(0, 3.75, f * 1.02, f * 0.72), '#7d7668'); for (const f of [-1, 1]) q.add('matte', new T.CylinderGeometry(0.01, 1.85, 1.5, 4, 1).rotateY(Math.PI / 4), mx(f * 2.45, 3.7, 0, 0, 0, 0, 0.12, 1, 1.35), '#d8c9a4'); q.add('matte', G.box(0.7, 1.7, 0.7, 0.05), mx(1.9, 4.8, 0), '#c4b48c'); q.add('gloss', G.box(0.8, 1.6, 0.1, 0.03), mx(0, 0.85, 1.83), '#3f7a5a'); for (const f of [-1.5, 1.5]) { q.add('gloss', G.box(0.95, 0.8, 0.1, 0.03), mx(f, 1.8, 1.83), '#fffaf0'); q.add('gloss', G.box(0.78, 0.63, 0.12, 0.02), mx(f, 1.8, 1.84), '#4b6c86'); } });
      for (const [x, z, s, r] of [[-44, -34, 2.3, 0.4], [-60, -44, 1.9, 0.7], [45, -30, 2.4, -0.5], [62, -46, 2, -0.2], [-80, -72, 2.6, 0.3], [84, -74, 2.6, -0.4]]) house(x, 0, z, s, r);
      for (let i = 0; i < 34; i++) { const s = i % 2 ? 1 : -1, x = s * (H + 24 + rnd() * 70), z = -8 - rnd() * 80, r = 2 + rnd() * 1.6; k.add('matte', G.cyl(0.3, 0.45, 2.4, 6), mx(x, 1.1, z), '#7b5a3c'); k.add('matte', G.puff(r, 1, 0.16, i), mx(x, 2.2 + r * 0.8, z), ['#3f8a3a', '#4f9a3e', '#6aa945'][i % 3], { top: '#86c25a' }); }
      for (const s of [-1, 1]) for (let i = 0; i < 40; i++) k.add('matte', G.puff(0.62, 0, 0.2, i), mx(s * (H + 21 + Math.sin(i * 0.5) * 1.2), 0.3, 12 - i * 1.25, 0, i, 0, 1.2, 1, 1), STONE, { j: 0.2 });
    });
    for (const s of [-1, 1]) { const m = V.mesh(new T.PlaneGeometry(3.3, 1.05), canvas(396, 126, g => { g.fillStyle = '#d6322a'; g.fillRect(0, 0, 396, 126); g.strokeStyle = '#fff8e8'; g.lineWidth = 8; g.strokeRect(8, 8, 380, 110); g.fillStyle = '#fff8e8'; g.font = FONT(92); g.fillText('FINISH', 198, 68); })); m.position.set(s * (H + 2.65), 3.5, 0.5); }

    const matte = keep(V.toy({ roughness: 0.8, key: 'czm' })), solo = fn => { const k = new V.Kit(3); fn(k); return k.build({ a: matte }).children[0].geometry; }, inst = (g, n, m = matte, parent = V.root) => { const e = new T.InstancedMesh(g, m, n); e.castShadow = e.receiveShadow = true; e.frustumCulled = false; parent.add(e); return e; };
    const put = (m, i, x, y, z, rx, ry, rz, s, sy = s) => m.setMatrixAt(i, M.compose(v.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(s, sy, s))), hide = (m, i) => m.setMatrixAt(i, M.makeScale(0, 0, 0));
    // 一叢一叢的草
    { const g = solo(k => { for (let i = 0; i < 6; i++) { const a = i * 1.05, r = 0.1 + (i % 2) * 0.08; k.add('a', G.cone(0.055, 0.42 + (i % 3) * 0.12, 4), mx(Math.cos(a) * r, 0.18, Math.sin(a) * r, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5), '#4f9a2c', { top: '#a5d65a' }); } }), n = 620, m = inst(g, n, matte, hill); m.castShadow = false; for (let i = 0; i < n; i++) { M.copy(up((rnd() * 2 - 1) * (H + 7), rnd() * (LEN + 3) - 3, 0, rnd() * 6, 0.6 + rnd() * 0.7)); m.setMatrixAt(i, M); } }
    // 觀眾：穿雨衣、戴毛帽，擠在柵欄外面。三個共用網格（身體、頭、帽子），上下跳寫在著色器裡
    { const bob = 'transformed.y += abs(sin(uTime * 7. + instanceMatrix[3][0] * 3.1 + instanceMatrix[3][2] * 1.7)) * (.03 + .3 * uCheer);', cm = keep(V.toy({ roughness: 0.6, key: 'czc', vs: bob })), body = solo(k => { k.add('a', G.cyl(0.2, 0.43, 1.02, 9), mx(0, 0.8, 0), '#ffffff', { ao: 0.25 }); for (const s of [-1, 1]) { k.add('a', G.cap(0.09, 0.5, 3, 6), mx(s * 0.36, 1.25, 0.12, -0.5, 0, s * -0.75), '#f4f4f4'); k.add('a', G.cyl(0.11, 0.12, 0.34, 7), mx(s * 0.17, 0.16, 0), '#3d4a42'); } }), head = solo(k => { k.add('a', G.ball(0.29, 12, 9), mx(0, 1.55, 0), '#ffffff'); for (const s of [-1, 1]) { k.add('a', G.ball(0.045, 6, 5), mx(s * 0.1, 1.57, 0.265), '#2a1a1c'); k.add('a', G.ball(0.09, 6, 5), mx(s * 0.53, 1.5, 0.27), '#ffffff'); } k.add('a', G.box(0.13, 0.07, 0.04, 0.02), mx(0, 1.44, 0.27), '#b5493f'); }), hat = solo(k => { k.add('a', new T.SphereGeometry(0.315, 12, 6, 0, 6.2832, 0, 1.45), mx(0, 1.6, -0.02), '#ffffff'); k.add('a', G.cyl(0.32, 0.32, 0.1, 12), mx(0, 1.63, -0.02), '#dedede'); k.add('a', G.ball(0.1, 7, 6), mx(0, 1.96, -0.02), '#fffbe8'); });
      const L = []; for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let z = 1 + r * 0.4; z < LEN; z += 1.35 + r * 0.25 + rnd() * 0.35) if (!(r < 2 && z > TEAZ - 1.4 && z < TEAZ + 4)) L.push(up(s * (H + 1.15 + r * 1.15 + rnd() * 0.3), z, r * 0.12, -s * (0.75 + rnd() * 0.5), 1.18 + rnd() * 0.2)); const n1 = L.length; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) L.push(mx(s * (H + 1 + (i % 2) * 1.1), 0, 1.4 + i * 0.95, 0, -s * 1.7, 0, 1.25));
      const coat = ['#ffc928', '#1fa58f', '#8a6be0', '#f08a2c', '#3f9bd8', '#e86fa6', '#7fb83c', '#ffd95a'], hats = ['#7a5fd0', '#f0a020', '#2f8f7a', '#e86fa6', '#4a6a94', '#d8d0b8'], skin = ['#ffd7b5', '#f6c49a', '#e2a877', '#c98a5c', '#8f5b3c', '#ffe2cc']; [[0, n1, hill], [n1, L.length, V.root]].forEach(([a, b, par]) => { [[body, coat], [head, skin], [hat, hats]].forEach(([g, pal], q) => { const m = inst(g, b - a, cm, par); m.castShadow = q === 0; for (let i = a; i < b; i++) { m.setMatrixAt(i - a, L[i]); m.setColorAt(i - a, C.set(pal[(i * 7 + (i >> 3) + q * 3) % pal.length])); } }); });
    }
    // 路上的東西
    const mound = inst(solo(k => { k.add('a', G.puff(0.82, 2, 0.1, 2), mx(0, 0, 0, 0, 0, 0, 1, 0.56, 1), '#6d4526', { top: '#a8703c' }); for (let i = 0; i < 9; i++) { const a = i * 0.7; k.add('a', G.cone(0.09, 0.4, 4), mx(Math.cos(a) * 0.85, 0.14, Math.sin(a) * 0.85, Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5), '#5aa632'); } for (let i = 0; i < 6; i++) k.add('a', G.puff(0.13, 0, 0.2, i), mx(Math.cos(i * 1.9) * 0.4, 0.38 - (i % 2) * 0.08, Math.sin(i * 1.9) * 0.4), '#8a5a30'); }), 16);
    const leafS = (() => { const s = new T.Shape(), n = 5; s.moveTo(0, 0); for (let i = 0; i < n; i++) { const u = (i + 0.6) / n, w = 0.17 * Math.sin(Math.PI * Math.min(0.96, u * 0.85 + 0.12)); s.lineTo(w + 0.05, u * 0.62 - 0.02); s.lineTo(w * 0.8, u * 0.62 + 0.03); } s.lineTo(0, 0.72); for (let i = n - 1; i >= 0; i--) { const u = (i + 0.6) / n, w = 0.17 * Math.sin(Math.PI * Math.min(0.96, u * 0.85 + 0.12)); s.lineTo(-w * 0.8, u * 0.62 + 0.03); s.lineTo(-w - 0.05, u * 0.62 - 0.02); } return new T.ShapeGeometry(s); })(), leafM = keep(V.toy({ roughness: 0.6, side: T.DoubleSide, key: 'czl', rim: 0.6 }));
    const nettle = inst(solo(k => { for (let i = 0; i < 17; i++) { const a = i * 2.4, r = 0.24 * Math.sqrt(i), h = 1.5 - r * 0.45 + (i % 3) * 0.12, x = Math.cos(a) * r, z = Math.sin(a) * r; k.add('a', G.cyl(0.03, 0.045, h, 5), mx(x, h / 2, z), '#2f6a2a'); for (let j = 0; j < 5; j++) { const y = h * (0.3 + j * 0.17), s = 1.05 - j * 0.11; for (const q of [0, 1]) k.add('a', leafS, mx(x, y, z, 0, a + j * 1.57 + q * Math.PI, 0).multiply(mx(0, 0, 0.03, 1.05, 0, 0, s)), j > 3 ? '#4f9a3c' : (i + j) % 2 ? '#17552a' : '#226b30'); } } }), 4, leafM);
    const mini = inst(solo(k => { k.add('a', G.cyl(0.42, 0.42, 0.27, 26), mx(0, 0, 0, HP), '#d81e2a'); k.add('a', G.tor(0.37, 0.09, 8, 26), mx(0, 0, 0.09), '#e8323a'); k.add('a', G.tor(0.37, 0.09, 8, 26), mx(0, 0, -0.09), '#e8323a'); for (const s of [-1, 1]) { k.add('a', G.cyl(0.25, 0.25, 0.03, 22), mx(0, 0, s * 0.15, HP), '#fff2c2'); k.add('a', new T.CylinderGeometry(0.2, 0.2, 0.04, 3, 1), mx(0, -0.02, s * 0.16, HP, 0, 0), '#ffc62e'); } }), 16, keep(V.toy({ roughness: 0.3, key: 'czr' })));
    const halo = inst(new T.RingGeometry(0.5, 0.66, 28).rotateX(-HP), 16, keep(new T.MeshBasicMaterial({ color: '#fff3a8', transparent: true, opacity: 0.8, depthWrite: false }))); halo.castShadow = false;
    const sheep = [0, 1, 2, 3].map(() => V.kit(k => { for (const [x, y, z, r] of [[0, 0.86, 0, 0.56], [0, 0.92, 0.4, 0.45], [0, 0.9, -0.42, 0.47], [0.26, 0.82, 0.1, 0.42], [-0.26, 0.82, 0.1, 0.42], [0, 1.15, -0.05, 0.42]]) k.add('matte', G.puff(r, 2, 0.12, x * 9 + z * 5), mx(x, y, z), '#fffaf0', { ao: 0.12 }); k.add('gloss', G.ball(0.27, 14, 10), mx(0, 1.12, 0.92, 0.3, 0, 0, 0.85, 1, 1.2), '#4a423e'); k.add('matte', G.puff(0.24, 1, 0.14, 4), mx(0, 1.38, 0.76), '#fffaf0'); for (const s of [-1, 1]) { k.add('gloss', G.ball(0.12, 8, 6), mx(s * 0.31, 1.2, 0.8, 0, 0, s * -0.4, 1.7, 0.6, 0.7), '#4a423e'); k.add('gloss', G.ball(0.085, 8, 7), mx(s * 0.13, 1.22, 1.13), '#ffffff'); k.add('gloss', G.ball(0.045, 7, 6), mx(s * 0.13, 1.22, 1.2), '#17151a'); for (const z of [-0.35, 0.38]) k.add('gloss', G.cyl(0.085, 0.075, 0.5, 8), mx(s * 0.26, 0.25, z), '#4a423e'); } }));

    // 起司輪：扁圓柱，淡橘黃、兩邊一圈白，綁紅色和藍色的緞帶。軸是 X，往前滾就是繞 X 轉
    const wheel = () => V.kit(k => { const q = 0.78, w = 0.56; k.add('gloss', G.cyl(q, q, w, 40), mx(0, 0, 0, 0, 0, HP), '#f7b23c'); for (const s of [-1, 1]) { k.add('gloss', G.tor(q - 0.06, 0.085, 10, 40), mx(s * (w / 2 - 0.03), 0, 0, 0, HP), '#fff8e6'); k.add('gloss', G.cyl(q - 0.12, q - 0.12, 0.03, 34), mx(s * (w / 2 + 0.01), 0, 0, 0, 0, HP), '#ffd27a'); k.add('gloss', G.box(0.05, q * 2 - 0.1, 0.17, 0.02), mx(s * (w / 2 + 0.03), 0, 0), '#e2362a'); k.add('gloss', G.box(0.05, 0.17, q * 2 - 0.1, 0.02), mx(s * (w / 2 + 0.035), 0, 0), '#2f6fd8'); k.add('gloss', G.ball(0.13, 12, 9), mx(s * (w / 2 + 0.07), 0, 0, 0, 0, 0, 0.6, 1, 1), '#e2362a'); } for (let i = 0; i < 4; i++) k.add('gloss', G.box(w + 0.02, 0.05, 0.17, 0.02), mx(0, 0, 0, (i * HP)).multiply(mx(0, q + 0.01, 0)), i % 2 ? '#2f6fd8' : '#e2362a'); });
    const tails = g => [0, 1, 2, 3].map(i => { const h = new T.Group(); h.rotation.x = i * HP + 0.4; const m = V.mesh(new T.BoxGeometry(0.16, 0.02, 0.85).translate(0, 0, -0.42), i % 2 ? rib[0] : rib[1]); m.position.set((i - 1.5) * 0.14, 0.78, 0); h.add(m); g.add(h); return m; }), rib = ['#2f6fd8', '#e2362a'].map(c => keep(V.toy({ vertexColors: false, color: c, roughness: 0.5, key: 'czb' })));
    const big = wheel(), prize = wheel(), tl = tails(big);
    // 結果畫面的乾草台
    const bench = V.kit(k => { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.add('matte', G.box(1.58, 0.72, 1.2, 0.12), mx(s * (3.35 + (i - 1.5) * 1.6), 0.36, 13.3), HAY, { top: '#f6d880', ao: 0.2, j: 0.08 }); }); bench.visible = false;

    // ── 人 ──
    const A = ps.map(p => V.actor(p)), mc = V.npc(6), men = Array.from({ length: game.st.kx.length }, (_, i) => V.npc([3, 8, 0, 9, 6, 3][i])), film = V.npc(8), lady = V.npc(5), pal = (a, o) => { for (const i in o) a.pal[i].set(o[i]); a.tm.color.set(o[6] || '#ffd23f'); };
    const on = (a, b, fn) => { const k = new V.Kit(4); fn(k); const g = k.build(V.M); a.bones[b].add(g); return g; }; // 掛在骨頭上的衣服和道具
    pal(mc, { 1: '#fdfbf4', 2: '#fdfbf4', 6: '#e2362a', 7: '#e2362a', 4: '#2b2a30' }); on(mc, 2, k => { k.add('gloss', G.cyl(0.52, 0.52, 0.045, 26), mx(0, 0.44, -0.03), '#26242b'); k.add('gloss', G.cyl(0.31, 0.29, 0.56, 24), mx(0, 0.72, -0.03), '#26242b'); k.add('gloss', G.cyl(0.302, 0.298, 0.11, 24), mx(0, 0.51, -0.03), '#e2362a'); }); on(mc, 0, k => k.add('matte', G.cyl(0.21, 0.34, 0.44, 20), mx(0, -0.14, 0), '#fdfbf4'));
    on(mc, 1, k => { for (const y of [0, 0.1, 0.2]) k.add('gloss', G.ball(0.022, 8, 6), mx(0, y, 0.175), '#e0a92c'); k.add('gloss', G.box(0.13, 0.07, 0.05, 0.02), mx(0, 0.24, 0.13), '#e2362a'); });
    men.forEach((a, i) => { pal(a, { 1: '#ff9a1f', 2: '#33404f', 6: '#ff9a1f', 7: '#33404f' }); a.big = CS * 1.28; }); pal(film, { 1: '#4d7f73', 2: '#5b5145', 6: '#4d7f73', 7: '#2f4d46' }); pal(lady, { 1: '#8a6be0', 2: '#8a6be0', 6: '#8a6be0', 7: '#5f43b5' });
    on(lady, 2, k => { k.add('matte', new T.SphereGeometry(0.4, 18, 8, 0, 6.2832, 0, 1.4), mx(0, 0.33, -0.02), '#f0a020'); k.add('matte', G.ball(0.12, 9, 7), mx(0, 0.75, -0.02), '#fffbe8'); }); on(lady, 0, k => k.add('gloss', G.cyl(0.2, 0.36, 0.42, 18), mx(0, -0.1, 0), '#8a6be0'));
    const cup = V.kit(k => { k.add('gloss', G.cyl(0.34, 0.2, 0.36, 22), mx(0, 0.2, 0), '#ffffff'); k.add('gloss', G.tor(0.12, 0.035, 7, 16), mx(0.36, 0.22, 0), '#ffffff'); k.add('gloss', G.cyl(0.31, 0.31, 0.02, 20), mx(0, 0.375, 0), '#9a5a26'); k.add('gloss', G.cyl(0.35, 0.35, 0.05, 22), mx(0, 0.34, 0), '#2f78d6'); }), dish = V.kit(k => k.add('gloss', G.cyl(0.5, 0.34, 0.06, 26), mx(), '#ffffff')), tri = V.kit(k => { k.add('gloss', G.box(0.62, 0.5, 0.85, 0.07), mx(0, 1.72, 0), '#30343d'); k.add('gloss', G.cyl(0.19, 0.22, 0.4, 18), mx(0, 1.72, -0.58, HP), '#15161a'); k.add('gloss', G.cyl(0.15, 0.15, 0.02, 18), mx(0, 1.72, -0.79, HP), '#7fc4ff'); for (const z of [-0.16, 0.26]) k.add('gloss', G.cyl(0.23, 0.23, 0.13, 20), mx(0, 2.12, z, 0, 0, HP), '#444a56'); k.add('gloss', G.ball(0.07, 8, 6), mx(0.2, 1.95, 0.43), '#ff4a3a'); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.add('metal', G.cyl(0.035, 0.035, 1.6, 7), mx(Math.sin(a) * 0.33, 0.74, Math.cos(a) * 0.33, -Math.cos(a) * 0.42, 0, Math.sin(a) * 0.42), '#c9ced6'); } }); tri.scale.setScalar(CS * 0.8);
    // 滾過的人身上黏著草和泥巴；被刺過的人屁股上黏著蕁麻葉
    const strawG = [solo(k => { for (let i = 0; i < 18; i++) { const a = i * 2.4, y = -0.12 + (i % 6) * 0.075; k.add('a', G.box(0.026, 0.19, 0.02, 0.008), mx(Math.sin(a) * 0.185, y, Math.cos(a) * 0.165, Math.sin(i * 3) * 1.2, a, Math.cos(i * 5) * 1.3), i % 3 ? '#f0cc5a' : '#5fae35'); } for (let i = 0; i < 5; i++) k.add('a', G.ball(0.06, 7, 6), mx(Math.sin(i * 1.3 + 0.4) * 0.17, i * 0.08 - 0.12, Math.cos(i * 1.3 + 0.4) * 0.15, 0, i * 1.3, 0, 1, 0.8, 0.45), '#7a4f2a'); }), solo(k => { for (let i = 0; i < 13; i++) { const a = i * 2.4, r = 0.13 + (i % 4) * 0.06; k.add('a', G.box(0.03, 0.27, 0.022, 0.008), mx(Math.sin(a) * r, 0.68 - r * 0.62, Math.cos(a) * r - 0.03, Math.cos(a) * 1.1, a, Math.sin(a) * -1 + 0.4), i % 3 ? '#f0cc5a' : '#5fae35'); } })], leafG = solo(k => { for (let i = 0; i < 4; i++) k.add('a', leafS, mx((i - 1.5) * 0.09, -0.04 + (i % 2) * 0.07, -0.16, -0.7 - (i % 2) * 0.5, 0, (i - 1.5) * -0.6, 0.55), i % 2 ? '#226b30' : '#2f8a3c'); });
    const straw = A.map(a => [1, 2].map((b, q) => { const m = new T.Mesh(strawG[q], matte); m.visible = false; m.receiveShadow = true; a.bones[b].add(m); return m; })), sting = A.map(a => { const m = new T.Mesh(leafG, leafM); m.visible = false; a.bones[0].add(m); return m; });
    const ringM = [RED, '#ffffff'].map(c => keep(new T.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.95, depthWrite: false }))), ringB = keep(new T.MeshBasicMaterial({ color: BLU, transparent: true, depthWrite: false })), rg = new T.RingGeometry(0.52, 0.72, 36).rotateX(-HP), rg2 = new T.RingGeometry(0.72, 0.82, 36).rotateX(-HP), rings = ps.map(p => { if (p.bot) return null; const g = V.add(new T.Group()); g.add(new T.Mesh(rg, ringM[p.team]), new T.Mesh(rg2, p.team ? ringB : ringM[1])); g.scale.setScalar(CS); g.renderOrder = 2; return g; });

    const ph = ps.map(() => 0), sp = ps.map(() => 0), base = ps.map(() => ({ y: 0 })), sq = ps.map(() => 0), was = ps.map(() => 0), cv = { y: 0, t: 9 }, mt = men.map(() => 9); let clock = 0, F = 0, evId = game.st.ev.length ? game.st.ev[game.st.ev.length - 1].id : 0, puff = 0, gagT = -1, gx = 0, gz = 0, wx = 0, phs = -1, hype = 0, wasRes = false, cx = 0, tail = 0, tea = 0, lv0 = 0;
    const tumble = (a, f, i, k = 1) => { const s = Math.sin(a.t * 17 + i), c = Math.cos(a.t * 13 + i * 2); a.kk = 60; return a.z().j(3, -0.9 + s * 0.8, 0, 1.6 + c * 0.6).j(6, -0.9 - c * 0.8, 0, -1.6 + s * 0.6).j(4, -0.5).j(7, -0.5).j(9, -0.75 + s * 0.7, 0, 0.5).j(12, -0.75 - s * 0.7, 0, -0.5).j(10, 0.7 + c * 0.5).j(13, 0.7 - c * 0.5).j(1, 0.3).j(2, 0.1).r(0, (0.62 - 0.62 * Math.cos(f)) * k, -0.62 * Math.sin(f), f, 0, Math.sin(a.t * 5 + i) * 0.3); }; // 翻跟斗：以身體中心為軸整個人翻，手腳甩開
    const lying = (a, y) => { a.kk = 18; return a.z().r(0, y, -0.55, 1.5).j(3, -2.3, 0, 0.8).j(6, -2.3, 0, -0.8).j(2, -0.6).j(9, 0.1, 0, 0.35).j(12, 0.1, 0, -0.35).j(10, 0.6 + 0.6 * Math.sin(a.t * 13)).j(13, 0.6 - 0.6 * Math.sin(a.t * 13)); };
    const sit = a => { a.kk = 14; return a.z().r(0, -0.4, 0, -0.06).j(9, -1.5, 0, 0.3).j(12, -1.5, 0, -0.3).j(10, 0.25).j(13, 0.25).j(11, -0.2).j(14, -0.2).j(3, -2.9, 0, 0.35).j(6, -2.9, 0, -0.35).j(2, -0.12, Math.sin(a.t * 2) * 0.15); };
    const hold = (a, g, y, z, sz) => { a.g.add(g); g.visible = true; g.position.set(0, y, z); g.rotation.set(0, HP, 0.0); g.scale.setScalar(sz); a.g.updateMatrixWorld(true); for (const s of [1, -1]) a.grab(s, a.g.localToWorld(v2.set(s * 0.3, y - 0.42 * sz, z))); }; // 把起司舉過頭
    const dust = (x, y, z, n, o) => V.fx.dust(x, y, z, n, o), bits = (x, y, z, n, vv = 3) => { V.fx.pop(x, y, z, '#7ed142', n, { v: vv, up: 3.2, g: 11, s: 0.1, hdr: 1 }); V.fx.pop(x, y, z, '#7a5230', Math.ceil(n / 2), { v: vv, up: 2.6, g: 11, s: 0.09, hdr: 1 }); }; // 草屑和泥巴

    return {
      names: true, nameUp: p => { const a = A[p.i], s = a.g.scale.y; a.bones[2].getWorldPosition(v2); return (base[p.i].y - v2.y) / s; }, // 翻滾的時候名牌留在同一個高度，不跟著轉
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, fxOn = dt > 0 && live; clock += dt; hype = Math.max(0, hype - dt * 0.6); let tick = false; if (dt > 0 && (puff -= dt) <= 0) { puff = 0.075; tick = true; }
        ang = st.ph === 3 && st.lv ? U.lerp(ANG[st.lv - 1], ANG[st.lv], U.easeOut(U.sat(st.pt / BACK))) : ANG[res ? 2 : st.lv]; hill.rotation.x = ang; prize.visible = false; bench.visible = res && Math.max(team[0].length, team[1].length) > 4;
        // ── 事件：上一格到現在發生了什麼 ──
        for (const e of st.ev) { if (e.id <= evId) continue; evId = e.id; const g = at(e.x, e.z, 0.4, v2), x = g.x, y = g.y, z = g.z; if (!fxOn && !(e.k === 'cam' || e.k === 'tea')) continue;
          if (e.k === 'roll') { bits(x, y + 0.3, z, N > 8 ? 6 : 11, 3.6); dust(x, y, z, 5, { c: '#d9e7b0', s: 0.22, v: 1.8 }); hype = Math.max(hype, 0.5); }
          else if (e.k === 'mound') { bits(x, y, z, 10, 3.8); dust(x, y, z, 4, { c: '#b98d5c', s: 0.25, v: 1.6 }); }
          else if (e.k === 'mini') { V.fx.pop(x, y + 0.7, z, '#ffd23f', 14, { v: 3.6, s: 0.09 }); }
          else if (e.k === 'ouch') { V.fx.pop(x, y + 0.9, z, '#ff4a3a', 14, { v: 4, s: 0.1 }); V.fx.pop(x, y + 0.6, z, '#2f8a3c', 12, { v: 3.5, s: 0.11, hdr: 1 }); V.dir.shake(0.1); }
          else if (e.k === 'baa') { dust(x, y + 0.4, z, 8, { c: '#ffffff', s: 0.28, v: 2 }); }
          else if (e.k === 'bonk') dust(x, y + 0.4, z, 4, { c: '#e6cfa6', s: 0.18 });
          else if (e.k === 'hop') { bits(x, y - 0.2, z, 6, 2.5); }
          else if (e.k === 'catch') { V.fx.pop(x, y + 0.9, z + 0.6, '#ffe15a', e.o === 2 ? 18 : 8, { v: 4, s: 0.1 }); if (e.o === 2) { dust(x, y, z + 1.2, 7, { c: '#f4dc92', s: 0.34, v: 2.4 }); V.fx.pop(x, y + 0.5, z + 1.5, '#f0cc5a', 18, { v: 4.6, up: 3, s: 0.09, hdr: 1 }); V.dir.shake(0.22); mt[st.kb[e.i]] = 0; } else V.dir.shake(0.08); }
          else if (e.k === 'win') { V.fx.confetti(0, 4.4, 2, 130, W * 0.7, { up: 1.4, d: 4 }); V.stage.flash(0.12); hype = 1; }
          else if (e.k === 'cam' || e.k === 'tea') { gagT = 0; gx = e.x; gz = e.z; if (fxOn) { V.dir.shake(0.4); V.fx.pop(x, y + 1.4, z, '#ffe15a', 24, { v: 5, s: 0.12 }); if (e.k === 'tea') { V.fx.pop(x, y + 2.2, z, '#a8652c', 40, { v: 4.4, up: 5, g: 10, s: 0.13, hdr: 1 }); } hype = 1; } }
          else if (e.k === 'pins') { mt.fill(-1); men.forEach((m, k) => { if (st.kd[k] > 1) mt[k] = 0; }); V.dir.shake(0.6); V.stage.flash(0.12); V.fx.pop(x, y + 1, z, '#ffe15a', 34, { v: 6.5, s: 0.13 }); dust(x, y, z, 14, { c: '#f4dc92', s: 0.4, v: 3 }); hype = 1; }
        }
        if (st.ph !== phs) { if (st.ph === 3 || (st.ph === 0 && st.lv === 0)) gagT = -1; phs = st.ph; }
        if (gagT >= 0) gagT += dt; for (let k = 0; k < mt.length; k++) if (mt[k] >= 0) mt[k] += dt;

        // ── 路上的東西 ──（結果畫面：輸的隊頭上頂小起司，所以小起司最後再放）
        const face = -0.35; for (let i = 0; i < mound.count; i++) { const q = st.mo[i]; if (!q || res) { hide(mound, i); continue; } at(q.x, q.z); put(mound, i, v2.x, v2.y - 0.05, v2.z, ang, i * 2.1, 0, 1); }
        for (let i = 0; i < nettle.count; i++) { const q = st.ne[i]; if (!q) { hide(nettle, i); continue; } at(q.x, q.z); let near = 0; for (let j = 0; j < N; j++) if (st.md[j] === OUCH && Math.hypot(st.x[j] - q.x, st.z[j] - q.z) < 2) near = 1; put(nettle, i, v2.x, v2.y - 0.05, v2.z, ang * 0.3 + Math.sin(clock * 1.7 + i) * 0.03, i * 1.3, near * Math.sin(clock * 32) * 0.1, 1.08); }
        for (let i = 0; i < mini.count; i++) { const q = st.mi[i]; if (!q || q.by >= 0 || res) { hide(mini, i); hide(halo, i); continue; } at(q.x, q.z); const b = Math.abs(Math.sin(clock * 3 + i)) * 0.18; put(mini, i, v2.x, v2.y + 0.68 + b, v2.z, face, Math.sin(clock * 2 + i) * 0.7, 0, 1.25); put(halo, i, v2.x, v2.y + 0.07, v2.z, ang, 0, 0, 1 + 0.12 * Math.sin(clock * 5 + i)); }
        sheep.forEach((g, i) => { const q = st.sh[i]; g.visible = !!q && !res; if (!g.visible) return; at(q.x, q.z, q.y); g.position.copy(v2); const air = q.y > 0; g.rotation.set(air ? Math.sin(q.y * 1.5) * 0.7 : 0, U.angDamp(g.rotation.y, q.d * 1.2, 5, dt), air ? Math.sin(clock * 16) * 0.25 : Math.sin(clock * 5 + i) * 0.03); g.scale.setScalar(1.12); });

        // ── 起司輪 ──
        const c = st.c; big.visible = !res && c.s < 5; if (big.visible) { if (c.s === 4) { big.position.set(c.x, 1.02, HAYZ - LEN); big.rotation.set(0, 0.4, HP * 0.9); } else { at(c.x, c.s ? c.z : 2.6, 0.95 + c.y); big.position.copy(v2); big.rotation.set(c.a, (c.s ? 0 : 0.75) + U.clamp(c.vx * 0.05, -0.4, 0.4) + (c.s > 1 ? c.t * 5 : 0), c.s === 1 ? Math.sin(clock * 9) * 0.1 : 0); } big.scale.setScalar(1.25); tl.forEach((m, i) => { m.rotation.x = -0.35 - 0.35 * Math.sin(clock * 21 + i * 1.6) * U.sat(c.vz / 8); m.rotation.y = Math.sin(clock * 15 + i) * 0.3 * U.sat(c.vz / 8); }); if (fxOn && tick && c.s === 1 && c.y < 0.2 && st.ph <= 1) { bits(big.position.x, big.position.y - 0.8, big.position.z, 3, 2.4); dust(big.position.x, big.position.y - 0.7, big.position.z - 0.6, 1, { c: '#d9e7b0', s: 0.26 }); } }

        // ── 主持人、壯漢、攝影師、端茶的觀眾 ──
        mc.update(dt); mc.g.scale.setScalar(CS * 0.82); at(0, -1.5); mc.at(v2.x, v2.y + 1.05, v2.z, 0); if (!c.s) { mc.idle(0.4).j(3, -0.2, 0, 2.3).j(6, -0.2, 0, -2.3); mc.face = V.FACE.happy; } else { mc.cheer(6); mc.face = V.FACE.happy; } mc.apply(dt);
        men.forEach((a, k) => { a.update(dt); a.g.visible = true; a.g.scale.set(a.big * 1.14, a.big, a.big * 1.1); const kd = live ? st.kd[k] : 0, x = st.kx[k]; let y = 0, z = CATZ - LEN, ry = Math.PI - (k % 2 ? 0.55 : -0.55), hug = -1; for (let i = 0; i < N; i++) if (live && st.md[i] === DONE && st.kb[i] === k && st.kh[i] === 1 && st.tm[i] < 1) hug = i;
          if (res) { a.g.visible = false; } else if (kd > 0) { const u = mt[k] >= 0 ? mt[k] : 9; y = Math.max(0, 5 * u - 9 * u * u) * 0.9; z += 0.6 * U.sat(u * 3); a.fall(1, -1); if (y > 0.05) a.j(3, Math.sin(clock * 20), 0, 0.6).j(6, -Math.sin(clock * 20), 0, -0.6); else a.j(10, 0.5 * Math.sin(clock * 9)).j(13, -0.5 * Math.sin(clock * 9)); a.face = V.FACE.dizzy; }
          else if (hug >= 0) { a.idle(0).j(3, -2.5, 0, 0.35).j(6, -2.5, 0, -0.35).j(4, -0.5).j(7, -0.5).j(2, -0.35).r(0, 0, 0, -0.12); a.kk = 26; a.face = V.FACE.happy; }
          else { const b = Math.sin(clock * 5 + k * 1.7); a.squat(0.55 + b * 0.12).z().r(0, -0.09 - b * 0.02, 0).j(9, -0.6, 0, 0.35).j(12, -0.6, 0, -0.35).j(10, 0.95).j(13, 0.95).j(1, 0.25).j(3, -0.9, 0, 0.9 + b * 0.12).j(6, -0.9, 0, -0.9 - b * 0.12).j(4, -0.5).j(7, -0.5).j(2, -0.25); a.face = V.FACE.focus; }
          let mxx = x; if (live && st.ph === 2 && Math.abs(x - wx) < 3.8 && wx) mxx = wx - Math.sign(wx) * 3.8; /* 跑完：讓開，別擋住贏家 */ a.sx = U.damp(a.sx ?? mxx, mxx, st.ph === 2 ? 14 : 30, dt); a.at(a.sx, y, z, ry); a.apply(dt); });
        const g1 = live && st.gag === 1, g0 = live && st.gag === 0; film.g.visible = tri.visible = g1; if (g1) { const x = st.gs * W * 0.27, z = CAMZ - LEN, u = gagT; film.update(dt); film.g.scale.setScalar(CS); if (u < 0) { film.squat(0.35).j(3, -1.5, 0, 0.1).j(6, -1.5, 0, -0.1).j(2, 0.1); film.face = V.FACE.focus; film.at(x, 0, z + 0.4, Math.PI); tri.position.set(x, 0, z - 0.75); tri.rotation.set(0, 0, 0); } else { const k = Math.min(u, 1.2), y = Math.max(0, 6.5 * k - 5.6 * k * k); film.at(x + st.gs * k * 1.5, Math.max(0, 5 * u - 8 * u * u), z + 0.6 + Math.min(1.2, u * 2.4), Math.PI - u * (u < 0.62 ? 9 : 0) - (u >= 0.62 ? 5.6 : 0)); film.fall(1, -1); if (u > 0.62) film.j(10, 0.6 * Math.sin(clock * 8)).j(13, -0.6 * Math.sin(clock * 8)); film.face = V.FACE.dizzy; tri.position.set(x - st.gs * k * 2.2, y + (u > 1.15 ? 0.3 : 0), z - 0.75 + k * 1.6); tri.rotation.set(-k * 7.8, k * 4, k * 6.6); } film.apply(dt); }
        lady.g.visible = cup.visible = dish.visible = g0; if (g0) { const u = gagT; at(st.gs * (H + 1.9), TEAZ + 0.6); const x = v2.x, y = v2.y, z = v2.z; lady.update(dt); lady.g.scale.setScalar(CS * 1.12); const ry = -st.gs * 0.75; lady.at(x, y + (u >= 0 && u < 0.5 ? Math.sin(u * 6.28) * 0.6 : 0), z, ry); if (u < 0) { lady.idle(0.4).j(3, -1.2).j(6, -1.2).j(4, -0.7).j(7, -0.7); lady.face = V.FACE.happy; } else { lady.shock(); lady.face = V.FACE.shock; } lady.apply(dt); lady.g.updateMatrixWorld(true); const h = lady.g.localToWorld(v.set(0, 0.95, 0.5)); if (u < 0) { cup.position.copy(h); cup.rotation.set(0, ry, 0); dish.position.set(h.x, h.y - 0.02, h.z); dish.rotation.set(0, 0, 0); } else { const k = Math.min(u, 2); cup.position.set(h.x - st.gs * k * 2.4, h.y + 9 * k - 7 * k * k, h.z + k * 1.5); cup.rotation.set(k * 9, 0, k * 11); dish.position.set(h.x + st.gs * k * 1.2, h.y + 6 * k - 7 * k * k, h.z + k * 2); dish.rotation.set(k * 14, 0, k * 5); cup.visible = u < 1.6; dish.visible = u < 1.3; if (fxOn && tick && u < 0.8) V.fx.pop(cup.position.x, cup.position.y, cup.position.z, '#a8652c', 4, { v: 1.6, g: 10, s: 0.12, hdr: 1 }); } cup.scale.setScalar(CS * 1.1); dish.scale.setScalar(CS * 1.1); }

        // ── 選手 ──
        let mz = 0, mn = 0, sx = 0, hn = 0; ps.forEach((p, i) => {
          const a = A[i], m = live ? st.md[i] : RUN, vz = st.vz[i], dirty = st.nr[i] > 0 && !rest; a.update(dt); a.g.visible = true; for (const q of straw[i]) q.visible = dirty; sting[i].visible = st.nn[i] > 0 && !rest;
          if (res) {
            const j = team[p.team].indexOf(p), n = team[p.team].length, s = p.team ? 1 : -1, w = info.win < 0 || info.win === p.team, back = n > 4 && j >= 4, k = back ? j - 4 : j, cn = n > 4 ? (back ? n - 4 : 4) : n, rs = 1.36, x = s * (3.35 - (n < 4 ? (4 - n) * 0.5 : 0) + (k - (cn - 1) / 2) * 1.6), z = back ? 13.3 : 15.3, y = back ? 0.72 : 0, first = w && j === 0;
            if (rings[i]) { rings[i].visible = !back; rings[i].position.set(x, 0.06, z); rings[i].rotation.x = 0; } a.g.scale.setScalar(rs); if (first) { a.idle(0.2).j(3, -2.9, 0, 0.3).j(6, -2.9, 0, -0.3).r(0, Math.abs(Math.sin(a.t * 5)) * 0.1, 0); a.face = V.FACE.happy; } else if (w) { a.cheer(); a.face = V.FACE.happy; } else { a.slump(); a.face = V.FACE.sad; } const turn = !w && st.nn[i] > 0 && j % 2 === 0 ? 2.5 : 0; a.at(x, y, z, turn); a.apply(dt); if (first) hold(a, prize, 1.98, 0.1, 0.72); base[i].y = y + 1.17 * rs + (first ? 1.55 : 0);
            if (!w && i < mini.count) { a.g.updateMatrixWorld(true); a.bones[2].getWorldPosition(v2); const d = a.bones[2].localToWorld(v.set(0, 0.72, 0)); put(mini, i, d.x, d.y, d.z, -HP + 0.35, 0, 0, 1.05); base[i].y += 0.35; } return;
          }
          const pre = !live || st.ph === 0 || st.ph === 3; let y = st.y[i], ry = 0; at(st.x[i], st.z[i], y); const X = v2.x, Y = v2.y, Zz = v2.z, gy = Y - y; let by = gy;
          if (was[i] !== m) { if (was[i] === ROLL) { const f = a.P[48]; a.P[48] = f - Math.round(f / 6.28318) * 6.28318; sp[i] = 0; } if (m === ROLL) sp[i] = 0; was[i] = m; }
          let hugged = false; if (pre) { sp[i] = 0; ph[i] += dt * 6; st.ph === 0 && live ? a.run(ph[i] * 1.6, 0.22, 0.9) : a.idle(); a.face = st.ph === 0 && live ? V.FACE.focus : V.FACE.idle; }
          else if (m === ROLL || (m === DONE && !st.kh[i] && st.fv[i] > 9)) {
            sp[i] += (dt * Math.max(5, vz) * 1.05) / CS; tumble(a, sp[i], i, 1); const hop = Math.abs(Math.sin(sp[i] * 0.5)) * 0.42; y += hop; if (st.up[i] > 0) a.r(0, 0.15, 0); a.face = V.FACE.dizzy; ry = U.clamp(st.vx[i] * 0.09, -0.6, 0.6); by = gy + y * 0.4;
            if (fxOn && tick) { bits(X, gy + 0.25, Zz, N > 8 ? 1 : 2, 2.6); if (Math.random() < 0.5) dust(X, gy + 0.1, Zz - 0.5, 1, { c: '#dfe9bb', s: 0.3, v: 0.9 }); }
          } else if (m === OUCH) { // 抱著屁股原地跳
            const h = Math.abs(Math.sin(st.tm[i] * 13)); y += h * 0.95; ry = 2.05 + Math.sin(st.tm[i] * 9) * 0.5; const s = Math.sin(st.tm[i] * 13); a.z().j(9, -0.9 * Math.max(0, s), 0, 0.25).j(12, -0.9 * Math.max(0, -s), 0, -0.25).j(10, 1.3 * Math.max(0, s)).j(13, 1.3 * Math.max(0, -s)).j(1, -0.25).j(2, -0.45, -0.5); a.kk = 40; a.face = V.FACE.shock; if (fxOn && tick) V.fx.pop(X, gy + 0.9 * CS, Zz, '#ff4a3a', 2, { v: 2.6, s: 0.1 });
          } else if (m === DONE) {
            const k = st.kb[i], t = st.tm[i]; if (!st.kh[i]) { ph[i] += vz * dt * 3; a.run(ph[i], 1, -0.2).j(3, -1.6).j(6, -1.6); a.face = V.FACE.shock; }
            else if (t < 1) { if (st.kh[i] === 2) { lying(a, 0.3); y += 0.5 + Math.max(0, 0.9 * Math.sin(t * 6)) * (t < 0.52 ? 1 : 0); a.face = V.FACE.dizzy; } else { hugged = true; a.shock().j(9, Math.sin(clock * 16) * 0.8).j(12, -Math.sin(clock * 16) * 0.8); y += men[k].big * 1.05 * U.easeOut(U.sat(t / 0.22)) * (t > 0.85 ? (1 - t) / 0.15 : 1); a.face = V.FACE.shock; } by = gy + y; } // 被抱住：整個人被舉起來，腳還在踢
            else { const go = Math.hypot(st.vx[i], st.vz[i]) > 0.2; if (go) { ph[i] += dt * 17; a.run(ph[i], 0.7, 0.2); ry = Math.atan2(st.vx[i], st.vz[i]); a.face = V.FACE.happy; } else if (st.rk[i] === 1) { sit(a); a.face = V.FACE.happy; } else { (i + st.lv) % 3 ? a.idle().j(1, 0.45).j(2, -0.4).j(3, -0.5).j(6, -0.5) : a.cheer(5); a.face = (i + st.lv) % 3 ? V.FACE.dizzy : V.FACE.happy; } }
          } else { // 跑：身體往後仰，越快腳步越碎、手越亂揮
            const o = st.ov[i], b = p.an.b & 2 && vz > 1; ph[i] += dt * (vz * (2.3 / CS) * 1.35 + o * 13 + 1); if (vz < 0.6 && Math.abs(st.vx[i]) < 0.6) a.idle(); else a.run(ph[i], 0.45 + 0.45 * U.sat(vz / 6), -0.35 - 0.3 * o).j(3, o * -1.2 + o * Math.sin(clock * 23) * 0.9, 0, o * 1.4).j(6, o * -1.2 - o * Math.sin(clock * 23) * 0.9, 0, -o * 1.4); if (b) { a.j(1, -0.3).r(0, -0.06, -0.12, -0.32); if (fxOn && tick) { dust(X, gy, Zz + 0.3, 1, { c: '#b98d5c', s: 0.24, v: 1 }); bits(X, gy + 0.1, Zz + 0.3, 1, 2.4); } } a.face = o > 0.55 ? V.FACE.shock : V.FACE.effort; ry = U.clamp(st.vx[i] * 0.16, -0.9, 0.9);
          }
          if (y > 0.9 && m === RUN) a.face = V.FACE.shock; a.g.visible = !(live && st.ph === 2 && wx && st.rk[i] !== 1 && Zz > 4.4 && Math.abs(X - wx) < 4); /* 拍贏家特寫的時候，擋在鏡頭前面的人先不畫 */ a.g.scale.setScalar(CS * (m === OUCH ? 1 + 0.28 * Math.sin(Math.PI * U.sat(st.tm[i])) : 1)); a.at(X, gy + y, Zz, ry); a.apply(dt); base[i].y += ((by + 1.2 * CS) - base[i].y) * (dt > 0 ? 1 - Math.exp(-dt * 16) : 1); if (Math.abs(base[i].y - by - 1.2 * CS) > 3) base[i].y = by + 1.2 * CS;
          if (m === OUCH) { a.g.updateMatrixWorld(true); for (const s of [1, -1]) a.grab(s, a.g.localToWorld(v2.set(s * 0.12, 0.44, -0.2))); }
          if (live && m === DONE && st.rk[i] === 1 && st.kh[i] && st.tm[i] >= 1 && Math.hypot(st.vx[i], st.vz[i]) < 0.2) { hold(a, prize, 1.74, 0.02, 0.78); base[i].y = gy + 2.05 * CS; } if (live && st.rk[i] === 1 && m === DONE) wx = st.tx[i];
          if (rings[i]) { rings[i].visible = !hugged; rings[i].position.set(X, gy + 0.09, Zz); rings[i].rotation.x = st.z[i] < LEN ? ang : 0; }
          if (m < DONE) { mz += st.z[i]; mn++; } if (!p.bot) { sx += st.x[i]; hn++; }
        });
        for (const m of [mound, nettle, mini, halo]) m.instanceMatrix.needsUpdate = true;
        // 鏡頭跟著最前面的人往下移
        let lz = 0; for (let i = 0; i < N; i++) lz = Math.max(lz, Math.min(LEN, st.z[i])); if (!live || st.ph === 3 || st.ph === 0) lz = 0; { let q = LEN; for (let i = 0; i < N; i++) if (st.md[i] < DONE) q = Math.min(q, st.z[i]); lv0 = U.damp(lv0, live && st.ph === 1 && lz < LEN ? 0.2 * Math.max(...st.vz) : 0, 3, dt); lz = Math.min(LEN, lz + lv0); tail = live && st.ph === 1 ? U.damp(tail, q, q < tail ? 12 : 2.5, dt) : st.ph === 2 ? tail : 0; } F = st.ph === 3 || rest || st.ph === 0 && live ? 0 : U.damp(F, lz, 7, dt); cx = U.damp(cx, N <= 4 && hn ? (sx / hn) * 0.25 : 0, 2, dt); tea = U.damp(tea, live && st.gag === 0 && st.ph === 1 && ((st.c.s === 2 || st.c.s === 3) || (st.c.s === 1 && st.c.z > TEAZ - 8)) ? st.gs * 3 : 0, 4, dt);
        const zc = res ? LEN + 14 : Math.min(LEN + 3, F * 0.6 + (mn ? mz / mn : LEN) * 0.4 + 4); at(0, zc); V.stage.shade(v2.x, v2.y, v2.z, res ? 10 : N <= 4 ? 15 : N <= 8 ? 19 : 23);
        if (res && !wasRes) wasRes = true; V.world.excite = rest ? 0.12 : res ? 0.9 : st.ph === 1 ? Math.max(0.45, hype) : st.ph === 2 ? 0.8 : 0.25;
      },
      cam(st, mode) {
        if (mode === 'result') { const m = Math.max(team[0].length, team[1].length), z = [0, 26, 26.2, 26.8][m] ?? 28.2; V.lens(z - 15, 16, 0.15); return V.shot([0, 3.6, z], [0, 1.75, 14.2], 36); }
        const f = 40, tw = Math.tan((f * Math.PI) / 360) * 1.778, d = Math.max(N <= 4 ? 18 : 20, (H + 1.2) / tw + 1.5), AH = N <= 4 ? 10.5 : 12, HF = N <= 4 ? 0.74 : 0.79;
        if (mode === 'title' || mode === 'try') { const e = Math.max(N <= 4 ? 15 : 12, (H + 0.6) / tw); at(0, e - 1, 3.2, v); const p = [0, v.y + 0.6, v.z]; at(0, 0, 1.9, v); V.lens(e, 40, 0.06); return V.shot(p, [0, v.y, v.z], f); }
        if (st.ph === 2 && st.pt > 0.25 && st.rk.some(r => r === 1)) { V.lens(6.5, 9, 0.2); return Object.assign(V.shot([wx * 0.82, 2.6, 10.8], [wx, 2.25, 2.9], 40), { k: 6 }); } // 跑完：靠近看贏家舉起司
        // 坡上：鏡頭在最前面的人的下坡 d 公尺、離坡面 h 公尺，往上坡看；快到山腳時換成站在平地往上看。
        // 上下角度用算的：下緣看得到最前面的人前方 AH 公尺（到山腳就看得到壯漢），上緣看得到最後面那個人的頭，隊伍拉太長就把視角放寬
        const h = 4.4 + d * 0.03, k = U.smooth(LEN - d * 1.35, LEN - 2, F), sn = Math.sin(ang), cs = Math.cos(ang); at(0, Math.min(F + d, LEN), 0, v); const ov = Math.max(0, F + d - LEN), py = U.lerp(v.y + h * cs, 7.4, k), pz = U.lerp(v.z + ov + h * sn, d + 1.5, k), el = (z, y) => { at(0, z, y, v); return Math.atan2(v.y - py, pz - v.z); };
        const lo = el(Math.min(F + AH, LEN + 8.3), 0), hi = Math.max(el(tail, 1.5 * CS + 0.8), el(F, 1.5 * CS)), fv = U.clamp((hi - lo) / HF, 0.66, 0.98), mid = lo - fv * 0.03 + fv / 2 - Math.max(0, fv * HF - (hi - lo)) * 0.5, P = [cx + tea, py, pz], L = [cx + tea, py + 10 * Math.sin(mid), pz - 10 * Math.cos(mid)];
        V.lens(d, 46, 0.06); return Object.assign(V.shot(P, L, (fv * 180) / Math.PI), { k: st.ph === 3 ? 4.5 : st.ph === 0 ? 6 : 9 });
      },
      end() { V.world.g.visible = hidden; for (const m of junk) m.dispose(); },
    };
  },
};
