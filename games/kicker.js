// 手足球：放大成操場那麼大的手足球台（Kicker／baby-foot／calcio balilla／futbolín），一個人管一根桿子。
// 街機邏輯：搖桿推上推下滑桿子，光是滑過去就擋得到球；黃鍵踢（17 公尺／秒，偏哪邊就往哪邊斜出去），藍鍵整根狂轉（23 公尺／秒，但三成會轉進自己家）。
// 球停在沒人碰得到的地方，球台會被兩隻大手抬起來晃一下；最後 15 秒三顆球一起滾，落後的隊還追得回來。
// 座標：x 是球台長邊（紅隊守左、攻右），z 往鏡頭。桿子只會沿著 z 滑。
const SECS = 60, W = 6, GAP = 2.3, END = 2.75, GW = W * 0.34, BR = 0.45, VMAX = 24;              /* 球台半寬、桿子間隔、最外側桿子離球門多遠、球門半寬、球半徑、球的極速 */
const FW = 0.5, FD = 0.25, SLIDE = 16, BOUNCE = 0.55, HARD = 11, GRZ = 0.97, WALL = 0.85, DRAG = -Math.log(0.88);       /* 人偶半寬、半厚、桿子滑多快、碰到人偶和邊牆保留多少速度、多快算強力球、撞歪人偶後剩多少速度、每秒掉 12% */
const KT = 0.12, KCD = 0.25, KV = 17, KF = 1, KS = 0.7, KSIDE = 9, SOFT = 6, HOLD = 0.3, PUSH = 8, LAZY = 3, LZH = 0.08, LZP = 15; /* 踢：有效秒數、冷卻、球速、腳前多遠、左右多寬、斜出去的倍率；慢球停在腳前多久會自己推、推多快；幾秒沒按鍵就當他只會推搖桿，推得早一點、用力一點 */
const ST = 0.5, SCD = 1, SLOCK = 0.3, SV = 23, SBACK = 0.3, SSIDE = 6, SR = 1;                           /* 轉：秒數、冷卻、轉完多久才能踢、球速、往自己家的機率、橫向亂噴 */
const OUT = 1.2, DEAD = 1.5, IDLE = 3.5, TILT = 1.1, HOPAT = 0.35, HOPT = 0.55, FINAL = 15;       /* 進球後多久發球、死球等多久、沒人理的球等多久、抬球台秒數（第幾秒球跳起來、跳多久）、剩幾秒變三顆球 */
const FLYV = 22, CORNER = 2.2, FLY1 = 0.75, FLY2 = 0.85;                                         /* 飛出球台：球速、離角落多近、飛到觀眾頭上幾秒、彈回來幾秒 */

export default {
  id: 'kicker', name: '手足球', tag: '一人管一根桿', mode: 'stick', btn: ['踢', '轉'], even: true, secs: SECS, time: 'dusk', at: '20:20', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false, lift: -0.155,
  how: '搖桿上下滑桿子。黃鍵踢，藍鍵整根狂轉',
  awards: [['射手王', 'kkGoal', 2, n => `踢進 ${n} 球`], ['烏龍獎', 'kkOwn', 1, n => `幫對手進了 ${n} 球`], ['電風扇獎', 'kkSpin', 8, n => `狂轉 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), R = Math.max(3, n[0], n[1]), HL = ((2 * R - 1) * GAP) / 2 + END, Z = (v = 0) => ps.map(() => v);
    // 桿子：i 從左到右第幾根、j 從自己球門往外第幾根、d 進攻方向（紅 1、白 -1）、f 每個人偶在桿子上的位置、go 行程、p 誰管的
    const rods = Array.from({ length: 2 * R }, (_, i) => {
      const tm = i < 2 ? 0 : i >= 2 * R - 2 ? 1 : i % 2 ? 0 : 1, k = tm ? 2 * R - 1 - i : i, j = k < 2 ? k : (k + 1) / 2, f = j === 0 ? [0] : j === 1 || R >= 6 || (R === 5 && j > 2) ? [-2.2, 2.2] : [-3.6, 0, 3.6];
      return { i, j, tm, d: tm ? -1 : 1, x: (i - (2 * R - 1) / 2) * GAP, f, go: j === 0 ? 3 : W - 0.1 - FW - f[f.length - 1], p: team[tm].length ? team[tm][j % team[tm].length].i : 0 };
    });
    const own = ps.map(p => rods.filter(r => r.p === p.i && r.tm === p.team)), mid = [0, 1].map(t => rods.find(r => r.tm === t && r.j === Math.floor(R / 2)));
    // 球：s 0 在場上、1 進了球門、2 被晃得跳起來、3 飛出球台；by 最後踢到、轉到、推到它的人；hr、hold 慢球停在哪根桿子的腳前多久；sk、sr 剛被哪根桿子打出去（那根桿子暫時不擋它）
    const ball = id => ({ id, s: 1, x: 0, y: 0, z: 0, vx: 0, vz: 0, t: OUT - 0.4, by: -1, hr: -1, hold: 0, dead: 0, idle: 0, sr: -1, sk: 0, to: 0, a: [0, 0], c: [0, 0], n: 0 });
    // kk 踢的有效時間、kc 踢的冷卻、ka 踢的動作；sp 還要轉多久、sc 轉的冷卻；at 站在哪一根桿子前面；mood 剛進球 1／剛失分 -1／自己轉進自己家 -2；ev 畫面要放特效的事件
    const CORE = K.lerp(0.35, 0.05, K.sat((R - 4) / 4)), NB = R >= 6 ? 2 : 1; // 強力球要打在人偶正中間多少公尺內才擋得住（桿子越多放越寬，球才過得了十幾根桿子）；十二人以上一開始就兩顆球，大家才有事做
    const st = { t: 0, pts: [0, 0], press: [0, 0], multi: false, z: rods.map(() => 0), v: rods.map(() => 0), jolt: rods.map(() => 0), kk: Z(), kc: Z(), ka: Z(), sp: Z(), sc: Z(), at: own.map(o => (o[0] ? o[0].i : 0)), mood: Z(), mt: Z(), b: Array.from({ length: NB }, (_, k) => ball(k)), tilt: { t: 0, n: 0, side: 1 }, goal: { t: -9, tm: -1, n: 0 }, og: { t: -9, tm: -1, i: -1, n: 0 }, hit: { t: -9, side: 0 }, ev: [] };
    const lp = Z(-9), goals = Z(); let eid = 0, first = rng() < 0.5 ? 0 : 1; st.b.forEach((b, k) => { b.to = k ? 1 - first : first; b.t -= k * 0.5; });
    const log = { graze: 0, dead: 0, tilt: 0, goal: 0, own: 0, fly: 0, kick: 0, whiff: 0, spin: 0, spinHit: 0, soft: 0, by: { kick: 0, spin: 0, soft: 0 } }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, z, i = -1, tm = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, z, i, tm, o }); if (st.ev.length > 24) st.ev.shift(); };
    const zone = (r, b) => { const u = (b.x - r.x) * r.d; if (u < -0.3 || u > FD + KF) return -1; for (let k = 0; k < r.f.length; k++) if (Math.abs(b.z - st.z[r.i] - r.f[k]) <= KS) return k; return -1; }; // 球在這根桿子哪個人偶的腳前
    const reach = b => rods.some(r => { const u = (b.x - r.x) * r.d; return u >= -0.3 && u <= FD + KF && r.f.some(f => Math.abs(b.z - f) <= r.go + KS); }); // 滑桿子滑得到、踢得到嗎
    const cap = b => { const v = Math.hypot(b.vx, b.vz); if (v > VMAX) { b.vx *= VMAX / v; b.vz *= VMAX / v; } };
    const send = (b, r, vx, vz, how) => { b.vx = vx; b.vz = vz; b.by = r.p; b.how = how; b.sr = r.i; b.sk = 0.16; b.hold = 0; b.n++; cap(b); };
    const serve = b => { // 從遠側邊牆正中間的發球孔滾進來，對準剛失分那隊的中場桿
      const r = mid[b.to], tx = r.x + r.d * 0.9, tz = r.f[Math.floor(rng() * r.f.length)] + (rng() - 0.5) * 2.4, dx = tx, dz = tz + W - BR, d = Math.hypot(dx, dz); Object.assign(b, { s: 0, x: 0, y: 0, z: -W + BR, vx: (dx / d) * 5, vz: (dz / d) * 5, by: -1, how: '', hold: 0, dead: 0, idle: 0, sr: -1, sk: 0 }); env.sfx('pop'); ev('serve', 0, -W);
    };
    const goal = (b, side) => { // side：球進了哪一邊的門（0 左邊紅隊的、1 右邊白隊的）
      const tm = 1 - side, p = b.by >= 0 ? ps[b.by] : null, og = p && p.team === side; st.pts[tm]++; Object.assign(b, { s: 1, t: 0, to: side }); st.goal = { t: st.t, tm, n: st.goal.n + 1 }; log.goal++; if (b.how) log.by[b.how]++;
      for (const q of ps) { st.mood[q.i] = q.team === tm ? 1 : -1; st.mt[q.i] = OUT; }
      if (og) { log.own++; st.og = { t: st.t, tm: side, i: p.i, n: st.og.n + 1 }; st.mood[p.i] = -2; st.mt[p.i] = 1.8; env.note(p, 'kkOwn'); env.pop(p, '烏龍球', 'bad'); env.fx(p, 'bad', '烏龍球！'); } else if (p) { goals[p.i]++; env.note(p, 'kkGoal'); env.pop(p, '進球！', 'big'); env.fx(p, 'good', '進球！'); }
      env.sfx('cheer'); env.sfx('clack'); ev('goal', b.x, b.z, p ? p.i : -1, tm, og ? 1 : 0); env.pads();
    };

    // ── 電腦選手 ── sk 是技術值（跟隊伍無關）。看到的球是 0.1～0.3 秒前的，自己往前猜；技術差的常常踢太早、改用轉的
    const bt = ps.map(() => { const sk = 0.1 + rng() * 0.8; return { sk, lag: Math.round((0.3 - 0.2 * sk) * 60), c: 0, e: 0, y: 0, r: null, b: 0, aim: 0, re: -1, w: 0, gap: 0.4 + rng() }; }), past = [];
    const fold = z => { const L = W - BR; for (let k = 0; k < 4 && Math.abs(z) > L; k++) z = Math.sign(z) * 2 * L - z; return K.clamp(z, -L, L); }; // 碰到邊牆會彈回來

    return {
      st, log, rods, own, R, W, HL, GW, BR, GAP, KT, ST, TILT, HOPAT, HOPT, OUT, FLY1, FLY2, FW, get over() { return false; },
      hud() { const a = st.multi && st.t < SECS - FINAL + 2; return { a: Math.min(99, st.pts[0]), b: Math.min(99, st.pts[1]), unit: '球', say: a ? '三顆球' : '', tone: 'yel' }; },
      pad(p) {
        const i = p.i, o = { mode: 'stick', a: '踢', b: '轉' }, r = own[i]; if (st.mood[i] === 1) return { ...o, big: '進', tone: 'win', hint: '進球！' }; if (st.mood[i] === -2) return { ...o, big: '糗', tone: 'stop', hint: '轉進自己家球門了' }; if (st.mood[i] === -1) return { ...o, big: '唉', tone: 'stop', hint: '被進球了' };
        const c = p.team ? '白色' : '紅色', all = r.length === R; return { ...o, big: r.length > 1 ? '全' : r[0]?.j === 0 ? '門' : r[0]?.j < R / 2 ? '守' : '攻', tone: '', hint: `你管${c}${all ? '全部的' : `第 ${r.map(q => q.j + 1).join('、')} 根`}桿子。上下滑，球到腳邊按黃鍵` };
      },
      input(p, e) {
        const i = p.i; if (!e.d) return; lp[i] = st.t;
        if (e.k === 'a' && st.kc[i] <= 0 && st.sp[i] <= 0) { st.kk[i] = KT + 1e-6; st.kc[i] = KCD; st.ka[i] = 0.3; env.sfx('soft'); log.kick++; }
        else if (e.k === 'b' && st.sc[i] <= 0) { st.sp[i] = ST; st.sc[i] = ST + SCD; st.kc[i] = ST + SLOCK; st.kk[i] = 0; log.spin++; env.note(p, 'kkSpin'); env.sfx('whoosh'); env.fx(p, 'go', '狂轉！'); ev('spin', rods[st.at[i]].x, 0, i, p.team); }
      },
      bot(p, dt) {
        const i = p.i, q = bt[i], P = past[Math.max(0, past.length - 1 - q.lag)]; if (!P) return; q.w -= dt;
        if ((q.c -= dt) <= 0) { // 每零點一秒想一次：顧哪根桿子、哪顆球、滑去哪
          q.c = 0.07 + rng() * 0.08; if ((q.gap -= dt * 8) < 0) { q.gap = 0.5 + rng(); q.e = K.gauss(rng) * (0.62 - 0.45 * q.sk); q.aim = (rng() - 0.5) * 1.1; } let bs = 1e9;
          for (const r of own[i]) for (let k = 0; k < P.length; k++) { const b = P[k]; if (b[4]) continue; const u = (b[0] - r.x) * r.d, v = b[2] * r.d; let c = u > -0.3 && u < 1.4 ? 0 : u > 0 ? (v < -1 ? u / -v : 1 + u * 0.2) : 4 - u * 0.4; if (r.j === 0 && u > 0 && v < -6) c -= 0.15; if (c < bs) { bs = c; q.r = r; q.b = k; } }
          if (bs > 1e8) { q.y *= 0.8; q.r = null; } else {
            const r = q.r, b = P[q.b], lead = (q.lag / 60) * 0.8, bx = b[0] + b[2] * lead, u = (bx - r.x) * r.d, v = b[2] * r.d, tt = v < -1 && u > 0 ? Math.min(0.8, u / -v) : 0; let z = fold(b[1] + b[3] * (lead + tt)) + q.e; if (r.j === 0 && u > 2) z = v < -5 ? K.clamp(z, -GW, GW) : K.clamp(z * 0.4, -GW + 0.4, GW - 0.4); if (u > 0 && u < 1.6 && Math.abs(v) < 4) z -= q.aim * 0.8; // 慢球：故意偏一點，踢出去才會斜
            let best = 0, bd = 1e9; for (const f of r.f) { const t = K.clamp(z - f, -r.go, r.go), d = Math.abs(t - st.z[r.i]) + Math.abs(t + f - z) * 4; if (d < bd) { bd = d; best = t; } } q.y = best / r.go;
          }
        }
        p.an.y = -K.clamp(q.y, -1, 1); p.an.x = 0;
        // 出腳：球到腳前，過一點反應時間才按；技術差的常常太早按、或乾脆用轉的
        let near = false, soon = false; for (const r of own[i]) for (const b of st.b) if (!b.s) { if (zone(r, b) >= 0) near = true; else { const u = (b.x - r.x) * r.d; if (u > 0 && u < 2.6 && b.vx * r.d < -4) soon = true; else if (u > -1.2 && u < 1.2 && q.sk < 0.4) soon = true; } }
        if (near && q.re < 0) q.re = 0.03 + (1 - q.sk) * 0.22 * rng(); if (!near) q.re = -1;
        const early = soon && !near && q.w <= 0 && rng() < dt * (1.5 - 1.3 * q.sk); if (q.w <= 0 && ((near && (q.re -= dt) <= 0) || early)) { const lazy = q.sk < 0.5 ? 0.25 : 0.05; this.input(p, { k: rng() < lazy && st.sc[i] <= 0 ? 'b' : 'a', d: 1 }); q.w = 0.28 + rng() * 0.3; q.re = -1; }
      },

      update(dt) {
        st.t += dt; const B = st.b, T = st.tilt; let pads = false;
        if (!st.multi && st.t >= SECS - FINAL) { st.multi = true; for (let k = NB; k < 3; k++) { const b = ball(k); b.to = k % 2; b.t = OUT - 0.5 * k; B.push(b); } env.sfx('horn'); env.say('三顆球'); ev('multi', 0, -W); }
        for (const p of ps) { const i = p.i; for (const k of ['kk', 'kc', 'ka', 'sp', 'sc']) if (st[k][i] > 0) st[k][i] = Math.max(0, st[k][i] - dt); if (st.mt[i] > 0 && (st.mt[i] = Math.max(0, st.mt[i] - dt)) === 0) { st.mood[i] = 0; pads = true; } }
        for (const r of rods) { st.jolt[r.i] = Math.max(0, st.jolt[r.i] - dt); const p = ps[r.p], y = p ? K.clamp(p.an.y || 0, -1, 1) : 0, to = -y * r.go, d = K.clamp(to - st.z[r.i], -SLIDE * dt, SLIDE * dt); st.z[r.i] += d; st.v[r.i] = d / dt; }
        for (const p of ps) { let bs = 1e9; for (const r of own[p.i]) for (const b of B) { if (b.s === 1 || b.s === 3) continue; const u = (b.x - r.x) * r.d, d = Math.abs(u - 0.5) + (r.i === st.at[p.i] ? -0.5 : 0); if (d < bs) { bs = d; p.nr = r.i; } } if (bs < 1e8) st.at[p.i] = p.nr; }

        if (T.t > 0) { const was = T.t; T.t += dt; if (was < HOPAT && T.t >= HOPAT) { const b = B[T.b]; if (b && !b.s) { // 晃一下：球跳起來，落在最近的人偶腳前
          let r = null, bd = 1e9; for (const q of rods) { const d = Math.abs(b.x - q.x - q.d * 0.8) + rng() * 0.4; if (d < bd) { bd = d; r = q; } } let f = 0, fd = 1e9; for (const g of r.f) { const d = Math.abs(g + st.z[r.i] - b.z); if (d < fd) { fd = d; f = g + st.z[r.i]; } }
          Object.assign(b, { s: 2, t: 0, a: [b.x, b.z], c: [r.x + r.d * 0.95, K.clamp(f + (rng() - 0.5) * 0.8, -W + BR, W - BR)], by: -1, how: '' }); env.sfx('boing'); } } if (T.t > TILT) T.t = 0; }

        for (const b of B) {
          b.sk = Math.max(0, b.sk - dt);
          if (b.s === 1) { b.t += dt; b.vx *= 0.9; b.x += b.vx * dt; if (b.t >= OUT) serve(b); continue; }
          if (b.s === 2) { b.t += dt; const u = Math.min(1, b.t / HOPT); b.x = K.lerp(b.a[0], b.c[0], u); b.z = K.lerp(b.a[1], b.c[1], u); b.y = Math.sin(u * Math.PI) * 2.2; if (u >= 1) Object.assign(b, { s: 0, y: 0, vx: 0, vz: 0, dead: 0, idle: 0 }); continue; }
          if (b.s === 3) { // 飛出球台：打到觀眾的頭，再彈回場中央
            const was = b.t; b.t += dt; if (was < FLY1 && b.t >= FLY1) { st.hit = { t: st.t, side: Math.sign(b.c[0]) }; env.sfx('boing'); ev('bonk', b.c[0], b.c[1]); b.a = b.c; b.c = [(rng() < 0.5 ? -1 : 1) * 0.6, (rng() - 0.5) * 5]; } const two = b.t >= FLY1, u = Math.min(1, two ? (b.t - FLY1) / FLY2 : b.t / FLY1); b.x = K.lerp(b.a[0], b.c[0], u); b.z = K.lerp(b.a[1], b.c[1], u); b.y = two ? 1.9 * (1 - u) + Math.sin(u * Math.PI) * 4.5 : 1.9 * u + Math.sin(u * Math.PI) * 3.4;
            if (two && u >= 1) { Object.assign(b, { s: 0, y: 0, vx: -Math.sign(b.a[0]) * 3, vz: (rng() - 0.5) * 3, by: -1, how: '', dead: 0, idle: 0 }); env.sfx('thud'); ev('land', b.x, b.z); } continue;
          }
          const f = Math.exp(-DRAG * dt); b.vx *= f; b.vz *= f; b.x += b.vx * dt; b.z += b.vz * dt;
          // 邊牆、球門、角落
          const lz = W - BR, s = b.x < 0 ? -1 : 1, v0 = Math.hypot(b.vx, b.vz), corner = Math.abs(b.x) > HL - CORNER && Math.abs(b.z) > W - CORNER, off = q => { if (v0 > FLYV && corner) { Object.assign(b, { s: 3, t: 0, a: [b.x, b.z], c: [s * (HL + 3.1), -2.4], sr: -1 }); log.fly++; env.sfx('whoosh'); ev('fly', b.x, b.z); return true; } if (q > 4) { env.sfx('soft'); ev('wall', b.x, b.z, -1, -1, q); } return false; };
          if (Math.abs(b.z) > lz) { const q = Math.abs(b.vz); b.z = Math.sign(b.z) * lz; if (b.vz * b.z > 0) { b.vz *= -WALL; if (off(q)) continue; } }
          if (Math.abs(b.x) > HL - BR) {
            if (Math.abs(b.z) > GW) { const q = Math.abs(b.vx); b.x = s * (HL - BR); if (b.vx * s > 0) { b.vx *= -WALL; if (off(q)) continue; } }
            else { for (const k of [-1, 1]) { const dx = b.x - s * HL, dz = b.z - k * GW, d = Math.hypot(dx, dz) || 1e-3, o = BR - d; if (o <= 0) continue; b.x += (dx / d) * o; b.z += (dz / d) * o; const vn = (b.vx * dx + b.vz * dz) / d; if (vn < 0) { b.vx -= (1.7 * vn * dx) / d; b.vz -= (1.7 * vn * dz) / d; } } if (Math.abs(b.x) > HL + BR) { goal(b, s > 0 ? 1 : 0); continue; } }
          }
          // 人偶
          let zr = -1;
          for (const r of rods) {
            const u = (b.x - r.x) * r.d; if (Math.abs(u) > 1.5) continue; const i = r.p, oz = st.z[r.i], p = ps[i]; if (!p || (b.sr === r.i && b.sk > 0)) continue;
            if (st.sp[i] > 0) { if (Math.abs(u) <= SR && r.f.some(g => Math.abs(b.z - oz - g) < FW + BR * 0.6)) { const back = rng() < SBACK; send(b, r, r.d * SV * (back ? -1 : 1), (rng() - 0.5) * 2 * SSIDE, 'spin'); log.spinHit++; env.sfx('crack'); ev('smash', b.x, b.z, i, r.tm, back ? 1 : 0); break; } continue; }
            if (st.sp[i] > 0 || st.sc[i] > SCD - SLOCK) continue; // 剛轉完：人偶還橫著，擋不到球
            const k = zone(r, b);
            if (k >= 0) { const dz = b.z - oz - r.f[k];
              if (st.kk[i] > 0) { send(b, r, r.d * KV, dz * KSIDE, 'kick'); env.sfx('kick'); env.fx(p, 'good', '踢！'); ev('kick', b.x, b.z, i, r.tm); break; }
              const lazy = st.t - lp[i] > LAZY; if (Math.hypot(b.vx, b.vz) < SOFT * (lazy ? 1.5 : 1)) { zr = r.i; b.hold = b.hr === r.i ? b.hold + dt : dt; b.hr = r.i; if (b.hold > (lazy ? LZH : HOLD)) { send(b, r, r.d * (lazy ? LZP : PUSH), dz * (lazy ? KSIDE : 4), 'soft'); st.ka[i] = Math.max(st.ka[i], 0.15); log.soft++; env.sfx('soft'); ev('soft', b.x, b.z, i, r.tm); break; } } }
            if (b.vx * r.d > 7 && b.by >= 0 && ps[b.by].team === r.tm) continue; // 隊友往前踢的球：人偶會抬腳讓過去
            for (const g of r.f) { // 長方形擋圓球
              const cx = K.clamp(b.x, r.x - FD, r.x + FD), cz = K.clamp(b.z, oz + g - FW, oz + g + FW); let dx = b.x - cx, dz = b.z - cz, d = Math.hypot(dx, dz); if (d >= BR) continue; if (d < 1e-4) { dx = (b.x - r.x) >= 0 ? 1 : -1; dz = 0; d = 1; b.x = r.x + dx * (FD + BR); } else { b.x = cx + (dx / d) * BR; b.z = cz + (dz / d) * BR; } dx /= d; dz /= d;
              if (Math.abs(b.vx) > HARD && Math.abs(b.z - oz - g) > CORE && Math.abs(dx) > 0.3) { b.sr = r.i; b.sk = 0.14; b.vx *= GRZ; b.vz += (b.z - oz - g) * 3; st.jolt[r.i] = 0.45; env.sfx('bump'); ev('graze', b.x, b.z, i, r.tm); log.graze++; break; } // 強力球打在人偶邊邊：把桿子撞歪，球繼續往前鑽；正面才擋得住
              const vn = b.vx * dx + (b.vz - st.v[r.i] * 0.6) * dz; if (vn < 0) { b.vx -= (1 + BOUNCE) * vn * dx; b.vz -= (1 + BOUNCE) * vn * dz; if (vn < -5) { env.sfx('bump'); ev('block', b.x, b.z, i, r.tm, -vn); } }
              if (Math.abs(b.z) > lz) { b.z = Math.sign(b.z) * lz; const h = b.x >= r.x ? 1 : -1; b.x = r.x + h * (FD + BR); b.vx = h * Math.max(1.5, Math.abs(b.vx)); } cap(b);
            }
          }
          if (zr < 0 && b.sk <= 0) b.hr = -1;
          const v = Math.hypot(b.vx, b.vz), ok = reach(b); b.dead = v < 0.5 && !ok ? b.dead + dt : 0; b.idle = v < 0.5 ? b.idle + dt : 0; if (v < 0.5 && !ok) log.dead += dt;
          if ((b.dead > DEAD || b.idle > IDLE) && !T.t) { T.t = 1e-4; T.n++; T.b = b.id; T.side = b.x > 0 ? 1 : -1; log.tilt++; env.sfx('crumble'); ev('tilt', b.x, b.z); }
          if (b.x) st.press[b.x > 0 ? 0 : 1] += dt;
        }
        for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.s || b.s) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, o = BR * 2 - d; if (o <= 0) continue; const nx = dx / d, nz = dz / d, vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; a.x -= (nx * o) / 2; a.z -= (nz * o) / 2; b.x += (nx * o) / 2; b.z += (nz * o) / 2; if (vn < 0) { a.vx += nx * vn * 0.95; a.vz += nz * vn * 0.95; b.vx -= nx * vn * 0.95; b.vz -= nz * vn * 0.95; if (vn < -4) env.sfx('clack'); } }
        past.push(B.map(b => [b.x, b.z, b.vx, b.vz, b.s])); if (past.length > 24) past.shift(); if (pads) env.pads();
      },
      // 進球數一樣就比「球待在對方半場的秒數」，差不到 1 秒算平手。換算成小數加在後面，永遠不會蓋過一球
      score() { const d = st.press[0] - st.press[1], tie = st.pts[0] === st.pts[1] && st.pts[0] > 0 && Math.abs(d) >= 1; return { team: [0, 1].map(t => st.pts[t] + st.press[t] / 1000), show: st.pts.map(v => String(Math.min(99, v))), unit: tie ? '同分，比誰壓著打' : '球', eps: 0.000999, stat: new Map(ps.map((p, i) => [p, goals[i]])), statName: '踢進', statUnit: '球' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { rods, R, W, HL, GW, BR, TILT } = game, big = R > 5, SC = big ? 2.1 : 1.6, TAU = Math.PI * 2, HP = Math.PI / 2, RED = '#e2362a', BLUE = '#2456a6', WHT = '#fbf8f0', TC = [RED, '#6fa4ee'], WOOD = '#d99a52', WOOD2 = '#b87436';
    const SY = 0.4, RY = big ? 1.48 : 1.32, MS = big ? 1.18 : 1, wide = U.sat((R - 5) / 3), DECK = 1.9, EL = 0.83 + 0.17 * wide, FOV = 22, half = Math.max(HL + 4.4, 16), HZ = W + 1.3, KZ = W + (big ? 2.45 : 2.2); // 檯面高、桿子高、球門後面的木板多寬、鏡頭仰角、握把和人站的位置
    const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), AX = new T.Vector3(), junk = [], tab = V.add(new T.Group());
    const flat = g => g.rotateX(-HP), keep = m => (junk.push(m), m), basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, n, cast = false, par = tab) => { const e = new T.InstancedMesh(g, m, n); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); par.add(e); return e; }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    const canvas = (cw, ch, fn) => { const c = document.createElement('canvas'); c.width = cw; c.height = ch; fn(c.getContext('2d')); const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }, geo = fn => { const k = new V.Kit(3); fn(k); return T.mergeGeometries([...k.b.values()].flat(), false); };
    V.stage.time('dusk', { az: 24, el: 58, sun: '#fff1dc', si: 2.7, glow: [-100, 6], env: 0.58, ex: 1.1, fd: 0.0025 }); V.light(0, 0, HL + 5); // 晚上的球場：主光從觀眾這一側打過去，檯面才亮

    // ── 球台：木框、綠檯面、白線、兩端挖進去的球門、金屬桿子、軸承 ──
    V.kit(k => {
      const L = '#ffffff', ly = SY + 0.012, pl = (x, z, a, b, c, y = SY) => k.add('paint', flat(new T.PlaneGeometry(a, b)), mx(x, y, z), c), X = HL + DECK;
      k.add('matte', G.box(HL * 2, 0.3, W * 2, 0.02), mx(0, SY - 0.16, 0), '#2f8f4a'); const m = R * 2 + 1, l = (HL * 2) / m; for (let i = 0; i < m; i++) pl(-HL + (i + 0.5) * l, 0, l, W * 2, i % 2 ? '#46b85c' : '#3dab53', SY + 0.004);
      pl(0, 0, 0.12, W * 2, L, ly); k.add('paint', flat(new T.RingGeometry(1.85, 1.97, 56)), mx(0, ly, 0), L); k.add('paint', flat(new T.CircleGeometry(0.22, 24)), mx(0, ly, 0), L);
      for (const s of [-1, 1]) { for (const [d, z] of [[3.4, 3.7], [1.5, 2.7]]) { pl(s * (HL - d), 0, 0.1, z * 2, L, ly); for (const q of [-1, 1]) pl(s * (HL - d / 2), q * z, d, 0.1, L, ly); } k.add('paint', flat(new T.RingGeometry(1.1, 1.2, 28, 1, s > 0 ? HP + 0.35 : -HP + 0.35, Math.PI - 0.7)), mx(s * (HL - 3.1), ly, 0), L); }
      for (const s of [-1, 1]) { const h = s < 0 ? 0.62 : 0.34; k.add('gloss', G.box(X * 2, SY + h, 0.55, 0.1), mx(0, (SY + h) / 2, s * (W + 0.275)), WOOD, { ao: 0.25 }); k.add('gloss', G.box(X * 2 - 0.3, 0.05, 0.3, 0.02), mx(0, SY + h + 0.01, s * (W + 0.275)), '#f0c387'); }
      for (const s of [-1, 1]) { // 兩端：木板中間挖一個洞，就是球門
        const c = s < 0 ? RED : BLUE, h = SY + 0.42, zl = W - GW; for (const q of [-1, 1]) { k.add('gloss', G.box(DECK, h, zl, 0.06), mx(s * (HL + DECK / 2), h / 2, q * (GW + zl / 2)), WOOD, { ao: 0.25 }); k.add('gloss', G.cyl(0.13, 0.13, h + 0.14, 16), mx(s * HL, (h + 0.14) / 2, q * GW), '#ffffff'); k.add('gloss', G.box(1.5, 0.07, 0.14, 0.03), mx(s * (HL + 0.75), h + 0.02, q * (GW + 0.07)), c); }
        k.add('gloss', G.box(0.42, h, GW * 2 + 0.1, 0.06), mx(s * (HL + DECK - 0.21), h / 2, 0), WOOD); k.add('gloss', G.box(0.14, 0.07, GW * 2 + 0.28, 0.03), mx(s * (HL + 1.46), h + 0.02, 0), c); k.add('matte', G.box(1.5, 0.1, GW * 2, 0.02), mx(s * (HL + 0.75), 0.03, 0), '#20242e');
      }
      for (const x of [-X + 0.5, -X / 3, X / 3, X - 0.5]) k.add('matte', G.box(0.5, 0.12, W * 2 + 1.3, 0.04), mx(x, 0.05, 0), WOOD2);
      for (const r of rods) { const s = r.tm ? -1 : 1; k.add('gloss', G.cyl(0.1, 0.1, W * 2 + 2.5, 12), mx(r.x, RY, s * 0.25, HP), '#eef3f7'); k.add('gloss', G.ball(0.15, 12, 8), mx(r.x, RY, -s * (W + 1.0)), '#23242b'); for (const q of [-1, 1]) { const h = SY + (q < 0 ? 0.62 : 0.34); k.add('matte', G.box(0.34, RY - h + 0.2, 0.36, 0.08), mx(r.x, (h + RY + 0.2) / 2, q * (W + 0.275)), '#2b2d36'); } }
      k.add('metal', G.tor(0.62, 0.09, 8, 28), mx(0, SY + 0.66, -W - 0.2, HP), '#e8edf2'); k.add('matte', G.cyl(0.56, 0.5, 0.03, 24), mx(0, SY + 0.65, -W - 0.2), '#1b1d25'); // 發球孔
    }, { parent: tab });
    const plate = canvas(512, 640, g => { g.fillStyle = '#17305e'; g.fillRect(0, 0, 512, 640); g.strokeStyle = '#f6e3b4'; g.lineWidth = 12; g.strokeRect(18, 18, 476, 604); g.fillStyle = '#f6e3b4'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['KICKER', 'BABY-FOOT', 'CALCIO BALILLA', 'FUTBOLÍN'].forEach((s, i) => { let q = 128; do g.font = `400 ${(q -= 2)}px "YDH Num"`; while (g.measureText(s).width > 430); g.fillText(s, 256, 102 + i * 146); }); }), plateM = keep(V.toy({ vertexColors: false, map: plate, roughness: 0.4, key: 'kkpl', emissive: '#ffffff', emissiveMap: plate, emissiveIntensity: 0.25 }));
    for (const s of [-1, 1]) { const e = new T.Mesh(flat(new T.PlaneGeometry(1.75, 3.3)), plateM); e.position.set(s * (HL + DECK / 2), SY + 0.435, W - 1.8); e.receiveShadow = true; tab.add(e); }
    const lamp = [-1, 1].map(s => { const e = new T.Mesh(flat(new T.PlaneGeometry(1.36, GW * 2)), basic({ color: '#ffffff', opacity: 0, toneMapped: false })); e.position.set(s * (HL + 0.72), 0.12, 0); tab.add(e); return e; });

    // ── 會動的東西 ── 人偶：一體成形的塑膠足球員，兩腳併攏、底下一塊扁腳板；面向 +X，原點在桿子上
    const man = t => geo(k => { const sh = t ? WHT : RED, sp = t ? BLUE : WHT, tr = t ? BLUE : WHT; k.add('g', G.box(0.56, 0.64, 0.9, 0.2, 3), mx(0, 0.06, 0), sh); k.add('g', G.box(0.57, 0.1, 0.91, 0.04), mx(0, -0.2, 0), tr); for (const q of [-1, 1]) k.add('g', G.cap(0.13, 0.42, 4, 10), mx(0, 0.04, q * 0.45), sh); k.add('g', G.ball(0.35, 18, 14), mx(0.02, 0.66, 0), '#f3bd92'); k.add('g', new T.SphereGeometry(0.375, 18, 10, 0, TAU, 0, HP * 1.05), mx(-0.03, 0.7, 0, 0, 0, 0.35), t ? '#5a3b29' : '#2b211f'); k.add('g', G.cyl(0.13, 0.15, 0.14, 12), mx(0, 0.38, 0), '#f3bd92'); k.add('g', G.box(0.48, 0.3, 0.8, 0.1), mx(0, -0.32, 0), sp); k.add('g', G.box(0.32, 0.36, 0.54, 0.08), mx(0, -0.58, 0), t ? WHT : RED); k.add('g', G.box(0.58, 0.17, 1, 0.06), mx(0.04, -0.8, 0), t ? BLUE : '#a81d15'); });
    const glow = (key, k, o = {}) => keep(V.toy({ roughness: 0.3, key, rim: 1.3, fsN: `totalEmissiveRadiance += diffuseColor.rgb * ${k};`, ...o })), manM = glow('kkman', 'mix(.24, .42, smoothstep(.5, .9, diffuseColor.b))'), nMan = rods.reduce((a, r) => a + r.f.length, 0), men = [0, 1].map(t => inst(man(t), manM, nMan * 3, true));
    const atlas = canvas(1024, 128, g => { g.font = '400 116px "YDH Num"'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 16; i++) { g.fillStyle = i < 8 ? '#ffffff' : BLUE; g.fillText(String((i % 8) + 1), i * 64 + 32, 70, 58); } }), numG = [0, 1].map(() => new T.PlaneGeometry(0.42, 0.5)), nums = [0, 1].map(t => { const g = numG[t]; g.rotateY(-HP); g.translate(-0.29, 0.08, 0); const a = new T.InstancedBufferAttribute(new Float32Array(nMan), 1); g.setAttribute('iN', a); return inst(g, keep(V.toy({ vertexColors: false, roughness: 0.4, key: 'kknum', side: T.DoubleSide, u: { uA: { value: atlas } }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vsHead: 'attribute float iN; varying vec2 vU;', vs: 'vU = vec2((uv.x + iN) / 16., uv.y);', fsHead: 'varying vec2 vU; uniform sampler2D uA;', fs: '{ vec4 k = texture2D(uA, vU); if (k.a < .35) discard; diffuseColor.rgb = k.rgb; }' })), nMan); });
    const gripG = t => geo(k => { k.add('g', G.cyl(0.21, 0.21, 1.15, 8), mx(0, 0, 0, HP), '#26272f'); for (let i = 0; i < 5; i++) k.add('g', G.tor(0.215, 0.025, 6, 16), mx(0, 0, -0.4 + i * 0.2), '#3c3e49'); for (const q of [-1, 1]) k.add('g', G.cyl(0.27, 0.27, 0.13, 16), mx(0, 0, q * 0.6, HP), t ? '#8fbcff' : '#ff4a3a'); k.add('g', G.box(0.1, 0.1, 1.0, 0.03), mx(0, 0.2, 0), t ? '#ffffff' : '#ffb3a6'); }), grips = [0, 1].map(t => inst(gripG(t), glow('kkgrip', '.3'), R + 16, true));
    const stops = inst(geo(k => { k.add('g', G.cyl(0.2, 0.2, 0.2, 14), mx(0, 0, 0, HP), '#23242b'); }), manM, rods.length * 2, true);
    const fanT = canvas(128, 128, g => { g.translate(64, 64); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(0, 0, 60, 0, 7); g.fill(); for (let i = 0; i < 26; i++) { g.strokeStyle = `rgba(255,255,255,${0.25 + (i % 5) * 0.14})`; g.lineWidth = 3 + (i % 3) * 2; const a = i * 2.4; g.beginPath(); g.arc(0, 0, 12 + i * 1.85, a, a + 1.1 + (i % 4) * 0.4); g.stroke(); } }), fans = inst(new T.CircleGeometry(1, 28), basic({ map: fanT, opacity: 0.85, side: T.DoubleSide, toneMapped: false }), nMan * 2 + R * 4);
    const ballG = geo(k => { k.add('g', G.ball(BR, 24, 18), null, '#ffd81f'); new T.IcosahedronGeometry(1, 0).getAttribute('position').array.forEach((_, i, a) => { if (i % 9 || i > 170) return; const n = new T.Vector3(a[i], a[i + 1], a[i + 2]).normalize(); k.add('g', G.ball(0.14, 10, 8), new T.Matrix4().compose(n.clone().multiplyScalar(BR * 0.93), new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), n), new T.Vector3(1, 0.32, 1)), '#d1571a'); }); }), balls = inst(ballG, glow('kkball', '.4'), 24, true), dot = inst(flat(new T.CircleGeometry(1, 24)), mark({ color: '#0c2415', opacity: 0.4 }), 4), tail = inst(G.ball(BR * 0.92, 12, 8), basic({ opacity: 0.2, toneMapped: false }), 48), spinQ = [0, 1, 2].map(() => new T.Quaternion());
    const beads = [0, 1].map(t => inst(geo(k => { k.add('g', G.ball(0.3, 18, 12), mx(0, 0, 0, 0, 0, 0, 1, 1, 0.8), t ? '#f4f7ff' : '#ff3b2b'); k.add('g', G.tor(0.29, 0.05, 6, 20), null, t ? BLUE : '#ffd0c4'); }), manM, 10, true)), BX = HL + 1.0, BY = 2.35; // 算盤珠
    V.kit(k => { for (const s of [-1, 1]) { for (const q of [-1, 1]) { k.add('gloss', G.cyl(0.11, 0.14, BY - 0.6, 12), mx(s * BX, (BY + 0.7) / 2, q * 3.7 - 1.15), WOOD2); k.add('gloss', G.ball(0.17, 14, 10), mx(s * BX, BY + 0.05, q * 3.7 - 1.15), s < 0 ? RED : BLUE); } k.add('metal', G.cyl(0.05, 0.05, 7.4, 10), mx(s * BX, BY, -1.15, HP), '#dfe6ec'); } }, { parent: tab });
    const lane = inst(flat(new T.PlaneGeometry(1.25, W * 2)), mark({ opacity: 0.2, polygonOffsetFactor: -6 }), rods.length), foot = inst(flat(new T.RingGeometry(0.62, 0.74, 32)), mark({ opacity: 0.95 }), nMan), stand = inst(flat(new T.RingGeometry(0.55, 0.7, 32)), mark({ opacity: 0.9 }), 16, false, V.root), stars = inst(new T.OctahedronGeometry(0.17, 0), keep(V.toy({ vertexColors: false, color: '#ffd23f', roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.8, key: 'dstar' })), 24, false, V.root), ALL = [...men, ...nums, ...grips, stops, fans, balls, dot, tail, ...beads, lane, foot, stand, stars];

    // ── 場邊的觀眾：坐在高腳凳上吃椒鹽捲餅 ──
    const pretzelG = geo(k => { const c = new T.CatmullRomCurve3([[-0.12, -0.3], [0.2, -0.02], [0.4, 0.28], [0.2, 0.42], [0, 0.18], [-0.2, 0.42], [-0.4, 0.28], [-0.2, -0.02], [0.12, -0.3]].map(([x, y], i) => new T.Vector3(x, y, i > 0 && i < 4 ? 0.04 : -0.02))); k.add('g', new T.TubeGeometry(c, 60, 0.085, 10), null, '#a8561f'); k.add('g', new T.TubeGeometry(new T.CatmullRomCurve3([[-0.4, 0.2], [-0.3, -0.2], [0, -0.36], [0.3, -0.2], [0.4, 0.2]].map(([x, y]) => new T.Vector3(x, y, 0))), 30, 0.09, 10), null, '#b8622a'); for (let i = 0; i < 16; i++) { const p = c.getPoint((i + 0.5) / 16); k.add('g', G.box(0.05, 0.05, 0.05, 0.01), mx(p.x, p.y, p.z + 0.09, i, i * 2, 0), '#fffdf4'); } });
    const fan = [-1, 1].map((s, i) => { const a = V.npc(i ? 7 : 1), pz = V.mesh(pretzelG, manM); a.g.scale.setScalar(SC); a.pal[1].set(i ? '#ff9f43' : '#58c4dd'); return { a, pz, s, x: s * (HL + 3.1), z: -2.4 }; });
    V.kit(k => { for (const f of fan) { k.add('matte', G.cyl(0.42, 0.42, 0.12, 20), mx(f.x, 0.62, f.z - 0.1), '#e8c48e'); for (let i = 0; i < 3; i++) k.add('matte', G.cyl(0.05, 0.06, 0.62, 8), mx(f.x + Math.cos(i * 2.1) * 0.28, 0.3, f.z - 0.1 + Math.sin(i * 2.1) * 0.28), WOOD2); k.at(mx(f.x + f.s * 0.2, 0, f.z + 2.4), q => { q.add('matte', G.cyl(0.75, 0.75, 0.1, 24), mx(0, 0.9, 0), '#e8c48e'); q.add('matte', G.cyl(0.09, 0.12, 0.9, 10), mx(0, 0.45, 0), WOOD2); q.add('matte', G.cyl(0.45, 0.45, 0.08, 20), mx(0, 0.05, 0), WOOD2); q.add('gloss', G.cyl(0.15, 0.13, 0.42, 14), mx(-0.3, 1.16, 0.1), '#ff9a2e'); q.add('gloss', G.cyl(0.02, 0.02, 0.4, 6), mx(-0.27, 1.42, 0.1, 0, 0, -0.2), '#ffffff'); q.add('gloss', G.cyl(0.3, 0.26, 0.05, 20), mx(0.25, 0.98, 0), '#ffffff'); q.add('gloss', G.tor(0.15, 0.06, 8, 18), mx(0.25, 1.05, 0, HP), '#b8622a'); }); } });

    // ── 抬球台的兩隻大手：白手套、黑白條紋袖子 ──
    const hand = q => { const k = new V.Kit(4), g = '#fffdf6'; k.add('gloss', G.box(0.75, 1.15, 2.0, 0.34, 4), mx(0.55, 0.05, 0), g); for (let i = 0; i < 4; i++) { const z = (i - 1.5) * 0.52; k.add('gloss', G.cap(0.27, 0.95, 6, 14), mx(-0.15, 0.66, z, 0, 0, HP - 0.1), g); k.add('gloss', G.cap(0.25, 0.3, 6, 14), mx(-0.82, 0.55, z, 0, 0, 0.55), g); } k.add('gloss', G.cap(0.29, 0.6, 6, 14), mx(0.2, -0.45, q * 0.8, 0, 0, HP), g); k.add('gloss', G.cyl(0.92, 0.92, 0.5, 24), mx(1.25, 0.1, 0, 0, 0, HP + 0.12), g); for (let i = 0; i < 9; i++) k.add('matte', G.cyl(0.78, 0.78, 0.62, 24), mx(1.75 + i * 0.6, 0.16 + i * 0.075, 0, 0, 0, HP + 0.12), i % 2 ? '#ffffff' : '#22242c'); const o = V.add(k.build(V.M)); o.visible = false; return o; }, hands = [hand(1), hand(-1)];

    // ── 選手 ──
    const A = ps.map(p => V.actor(p)), KX = ps.map((p, i) => rods[game.st.at[i]].x), KH = ps.map(() => 0), ph = ps.map((_, i) => i), ang = rods.map(() => 0), ga = rods.map(() => 0), rz = rods.map(() => 0), bead = [0, 1].map(() => Array(10).fill(0)), human = rods.map(r => ps[r.p] && !ps[r.p].bot), tr = [[], [], []], num = [0, 0].map(() => 1), nn = rods.map(r => r.f.map(() => ((num[r.tm]++ - 1) % 8)));
    let seen = -1, clock = 0, cheer = 0, lift = 0, side = 1, wasRes = false, win = -1; for (const a of A) a.g.scale.setScalar(SC); const pivot = (x, y) => { const X = -side * (HL + DECK), a = lift ? side * lift : 0; return [X + (x - X) * Math.cos(a) - y * Math.sin(a), (x - X) * Math.sin(a) + y * Math.cos(a)]; }; // 球台抬起來的時候，台上某一點跑去哪
    const spot = p => { const j = team[p.team].indexOf(p), n = team[p.team].length, k = Math.min(4, n), r = Math.floor(j / k), m = Math.min(k, n - r * k); return [(p.team ? 1 : -1) * (1.6 + (j % k) * 1.95 + (r ? 0.95 : 0) + (m < k ? 0.4 : 0)), W + 6.4 - r * 1.9, r * 1.05]; }, bench = V.kit(k => { for (const s of [-1, 1]) if (team[s < 0 ? 0 : 1].length > 4) { k.add('matte', G.box(8.6, 0.16, 1.2, 0.05), mx(s * 5.5, 0.97, W + 4.5), '#e8c48e'); for (const x of [-3.8, 0, 3.8]) k.add('matte', G.box(0.2, 0.9, 1, 0.04), mx(s * 5.5 + x, 0.45, W + 4.5), WOOD2); } }); bench.visible = false; // 結果畫面：五個人以上，後排站長凳
    const fxs = e => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, SY + 0.4, e.z, w), c = e.tm ? '#a9ccff' : '#ff7a68';
      if (e.k === 'kick') { V.fx.pop(q.x, q.y, q.z, '#ffffff', 12, { v: 4.5, s: 0.09 }); V.fx.ring(q.x, q.z, '#ffffff', 1.2, SY + 0.05, 0.3); }
      else if (e.k === 'smash') { V.fx.pop(q.x, q.y, q.z, e.o ? '#ffffff' : '#ffd23f', 24, { v: 7, s: 0.12 }); V.fx.ring(q.x, q.z, c, 2.2, SY + 0.05, 0.4); V.dir.shake(0.16); } else if (e.k === 'block') { V.fx.pop(q.x, q.y, q.z, c, 7, { v: 3, s: 0.08 }); } else if (e.k === 'graze') V.fx.pop(q.x, q.y, q.z, '#ffffff', 4, { v: 3, s: 0.06 });
      else if (e.k === 'wall') { V.fx.dust(q.x, q.y, q.z, 3, { c: '#ffffff', s: 0.16 }); } else if (e.k === 'soft') V.fx.dust(q.x, q.y, q.z, 3, { c: '#d8f5d8', s: 0.14 }); else if (e.k === 'serve') { V.fx.ring(q.x, q.z, '#ffd23f', 1.8, SY + 0.7, 0.45); V.fx.dust(q.x, q.y + 0.4, q.z, 6, { c: '#ffffff' }); }
      else if (e.k === 'fly') { V.fx.pop(q.x, q.y, q.z, '#ffd23f', 26, { v: 7, up: 4, s: 0.12 }); V.dir.shake(0.3); cheer = 1.4; } else if (e.k === 'bonk') { V.fx.pop(q.x, 3.1, q.z, '#ffd23f', 30, { v: 6, s: 0.13 }); V.fx.pop(q.x, 2.6, q.z, '#b8622a', 14, { v: 4, s: 0.1, hdr: 1 }); V.dir.shake(0.3); } else if (e.k === 'land') { V.fx.dust(q.x, q.y, q.z, 8, { c: '#ffffff', v: 2 }); V.fx.ring(q.x, q.z, '#ffffff', 1.6, SY + 0.05, 0.4); }
      else if (e.k === 'tilt') { V.dir.shake(0.35); cheer = 1; } else if (e.k === 'multi') { V.stage.flash(0.25, [1, 0.9, 0.5]); cheer = 2; }
      else if (e.k === 'goal') { V.stage.flash(0.2); V.dir.shake(0.45); V.fx.confetti(q.x, 3.2, q.z, 90, 5, { up: 3, c: e.tm ? ['#ffffff', '#5b8fd6', '#cfe3ff', '#ffd23f'] : ['#e33b2e', '#ff8375', '#ffffff', '#ffd23f'] }); for (const s of [-1, 1]) V.fx.pop(q.x, 1.4, s * GW, '#ffd23f', 16, { v: 6, up: 3, s: 0.11 }); cheer = 2; }
    };

    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res; bench.visible = res; clock += dt; cheer = Math.max(0, cheer - dt); wasRes = res; win = res ? info.win ?? -1 : -1; for (const m of ALL) m.count = 0; Q.identity(); if (dt && live) for (const e of st.ev) if (e.id > seen) { seen = e.id; fxs(e); }
        // 抬球台：一端抬高、抖兩下、放下
        const tl = live ? st.tilt.t : 0, tu = tl / TILT, up = tl > 0 ? U.smooth(0.12, 0.35, tu) * (1 - U.smooth(0.72, 0.95, tu)) : 0, hi = 2.7 * up * (1 + 0.14 * Math.sin(tl * 38) * up); side = tl > 0 ? st.tilt.side : side; lift = Math.asin(U.clamp(hi / ((HL + DECK) * 2), 0, 0.3)); tab.rotation.z = side * lift; { const [px, py] = [-side * (HL + DECK), 0]; tab.position.set(px - px * Math.cos(tab.rotation.z), -px * Math.sin(tab.rotation.z) + py, 0); }
        hands.forEach((h, i) => { h.visible = tl > 0; if (!h.visible) return; const q = i ? -1 : 1, inn = U.smooth(0, 0.14, tu) * (1 - U.smooth(0.9, 1, tu)), X = HL + DECK; const [x, y] = pivot(side * X, SY + 0.2); h.position.set(x + side * (1 - inn) * 7, y + (1 - inn) * 1.5, q * 3.6); h.rotation.set(0, side > 0 ? 0 : Math.PI, side * tab.rotation.z); });

        // ── 桿子、人偶、握把 ──
        const ogl = live && st.t - st.og.t < (st.b.length > 1 ? 1 : 1.9) ? /* 場上還有別的球就早一點站起來 */ st.og.tm : -1, gt = live ? st.t - st.goal.t : 9;
        for (const r of rods) {
          const i = r.i, p = ps[r.p]; if (!p) continue; const s = r.tm ? -1 : 1, key = rest ? p.an.b : 0; let z = st.z[i]; if (rest) z = p.bot ? Math.sin(clock * 1.3 + i) * r.go * 0.25 : -U.clamp(p.an.y || 0, -1, 1) * r.go; if (res) z = 0; rz[i] = rest ? U.damp(rz[i], z, 14, dt) : z; z = rz[i];
          const spin = live ? st.sp[r.p] > 0 : !!(key & 2); let to = 0;
          if (spin) { ang[i] += dt * 34; to = null; } else {
            ang[i] = ang[i] % TAU; if (ang[i] > Math.PI) ang[i] -= TAU; const ka = live ? st.ka[r.p] : key & 1 ? 0.2 : 0; if (ka > 0) to = Math.sin(U.sat((0.3 - ka) / 0.3 + 0.3) * Math.PI) * 1.35; else if (live && st.sc[r.p] > 0.7) to = -1.35;
            else if (ogl === r.tm) to = 1.95 + Math.sin(clock * 5 + i) * 0.06; else if (gt < 0.75 && st.goal.tm === r.tm && live) { ang[i] = U.easeIO(gt / 0.75) * TAU; to = null; } else if (live) for (const b of st.b) if (!b.s && b.vx * r.d > 8 && b.by >= 0 && ps[b.by].team === r.tm && (b.x - r.x) * r.d > -2.4 && (b.x - r.x) * r.d < 0.9) to = -1.1; // 隊友的球飛過來：抬腳讓過
            if (live && st.jolt[i] > 0) to = (to || 0) + Math.sin((0.45 - st.jolt[i]) * 22) * 1.3 * (st.jolt[i] / 0.45); }
          if (to !== null) ang[i] = U.damp(ang[i], to, live && st.ka[r.p] > 0 ? 45 : ogl === r.tm ? 9 : 22, dt); ga[i] = ang[i];
          const br = human[i] ? '#ffffff' : '#c4c8d0', m = men[r.tm], nb = nums[r.tm]; if (human[i]) put(lane, r.x, SY + 0.02, 0, 1, TC[r.tm]);
          r.f.forEach((f, k) => {
            const zz = z + f; if (r.d > 0) Q.setFromEuler(E.set(0, 0, ang[i])); else Q.setFromEuler(E.set(0, Math.PI, -ang[i], 'ZYX')); numG[r.tm].attributes.iN.setX(nb.count, nn[i][k] + r.tm * 8); put(m, r.x, RY, zz, MS, br); put(nb, r.x, RY, zz, MS);
            if (spin) { for (const q of [1, 2]) { const g = ang[i] + (q * TAU) / 3; r.d > 0 ? Q.setFromEuler(E.set(0, 0, g)) : Q.setFromEuler(E.set(0, Math.PI, -g, 'ZYX')); put(m, r.x, RY, zz, MS * 0.98, br); } for (const q of [0.55, -0.55]) { Q.setFromEuler(E.set(0, 0, -clock * 21 * r.d + k)); put(fans, r.x, RY, zz + q, 1.3 * MS, r.tm ? '#cfe2ff' : '#ff8d7a'); } } Q.identity(); if (human[i]) put(foot, r.x, SY + 0.03, zz, 1, r.tm ? '#ffffff' : '#ff5a48');
          });
          const off = (z / r.go) * 0.55, hz = s * HZ + off; for (const q of [-1, 1]) put(stops, r.x, RY, z + q * (r.f[r.f.length - 1] + 0.62), 1, '#ffffff');
          if (!res || true) { Q.setFromEuler(E.set(0, 0, ang[i] * r.d)); put(grips[r.tm], r.x, RY, hz, 1, br); Q.identity(); } if (spin) for (let q = 0; q < 2; q++) { Q.setFromEuler(E.set(-0.5 * s, 0, -clock * 24 + q * 2)); put(fans, r.x, RY + 0.12, hz + s * (0.35 + q * 0.2), 1.35 - q * 0.35, q ? '#ffe2c4' : '#ffffff'); Q.identity(); }
        }

        // ── 小朋友：站在自己那根桿子的握把前面，手跟著桿子推拉、轉 ──
        ps.forEach((p, i) => {
          const a = A[i], r = rods[st.at[i]], s = p.team ? -1 : 1, off = (rz[r.i] / r.go) * 0.55; a.update(dt); a.g.rotation.z = 0;
          if (res) {
            const [x, z, y] = spot(p), good = win < 0 || win === p.team; a.g.scale.setScalar(1.6); a.at(x, 0.02 + y, z, 0); if (good) { const b = Math.abs(Math.sin(clock * 4 + i)) * 0.22; a.idle(0.2).j(3, -0.4, 0, 1.5 + Math.sin(clock * 6 + i) * 0.2).j(6, -0.4, 0, -1.5 + Math.sin(clock * 6 + i) * 0.2).r(0, b * 0.4, 0); a.face = V.FACE.happy; a.apply(dt); a.bones[2].getWorldPosition(w); V.root.worldToLocal(w); Q.setFromEuler(E.set(0.3, clock * 9 + i, 0)); put(balls, w.x, w.y + 0.62 * 1.6 + BR * 0.9 + 0.02, w.z, 1); Q.identity(); }
            else { a.slump(); a.face = V.FACE.sad; a.j(6, -0.75, 0, 0.1).j(7, -0.5); a.apply(dt); a.g.updateMatrixWorld(true); a.hand(-1, w); V.root.worldToLocal(w); Q.setFromEuler(E.set(HP - 0.25, 0, 0)); put(grips[p.team], w.x, w.y - 0.1, w.z + 0.1, 0.8); Q.identity(); } return;
          }
          const dx = r.x - KX[i], step = U.clamp(dx, -13 * dt, 13 * dt); KX[i] = !live ? r.x : KX[i] + step; const away = Math.abs(r.x - KX[i]) > 0.7, z = s * KZ + off, face = s > 0 ? Math.PI : 0, vz = live ? st.v[r.i] * 0.55 / r.go : 0; ph[i] += (away ? 15 : Math.abs(vz) * 4) * dt;
          const [, ly] = pivot(KX[i], RY), hang = Math.max(0, ly - RY - 0.15), spin = live ? st.sp[i] > 0 : !!(p.an.b & 2) && rest, kick = live ? st.ka[i] > 0 : !!(p.an.b & 1) && rest, mood = live ? st.mood[i] : 0; let grab = !away; KH[i] = U.angDamp(KH[i], away ? Math.sign(dx) * HP : face, 16, dt);
          if (mood === -2 || (ogl === p.team && mood < 0)) { const me = mood === -2; grab = false; if (me) { const k = Math.sin(clock * 14) * 0.12; a.z().j(1, 0.35).j(2, 0.35 + Math.abs(k), k).j(3, -2.5, 0.5, 0.5).j(6, -2.5, -0.5, -0.5).j(4, -1.7).j(7, -1.7).j(9, -0.5, 0, 0.15).j(12, -0.5, 0, -0.15).j(10, 0.9).j(13, 0.9).r(0, -0.08, 0); a.kk = 24; a.face = V.FACE.dizzy; } else { a.slump(); a.kk = 14; a.face = V.FACE.sad; } } // 烏龍球：抱頭蹲下
          else if (mood === 1) { a.cheer(8); a.face = V.FACE.happy; grab = false; } else if (mood === -1) { a.slump(); a.kk = 14; a.face = V.FACE.sad; }
          else if (hang > 0) { const k = clock * 17; a.z().j(9, Math.sin(k) * 0.8 - 0.3, 0, 0.2).j(12, -Math.sin(k) * 0.8 - 0.3, 0, -0.2).j(10, 0.7).j(13, 0.7).j(2, -0.2); a.kk = 30; a.face = V.FACE.shock; }
          else if (away) { a.run(ph[i], 0.9, 0.3); a.face = V.FACE.effort; } else if (spin) { const k = clock * 42; a.z().r(Math.sin(k) * 0.06, 0.05 + Math.abs(Math.sin(k)) * 0.06, 0, 0.12, Math.sin(k * 0.5) * 0.25, Math.sin(k) * 0.12).j(9, -0.35, 0, 0.3).j(12, 0.3, 0, -0.3).j(10, 0.4).j(13, 0.3).j(2, 0, Math.sin(k) * 0.3); a.kk = 50; a.face = V.FACE.effort; }
          else if (kick) { a.z().r(0, 0.02, 0.08, 0.26, 0, 0).j(9, -0.5, 0, 0.1).j(12, 0.5, 0, -0.1).j(10, 0.3).j(13, 0.2).j(2, -0.15); a.kk = 50; a.face = V.FACE.effort; } else { if (Math.abs(vz) > 0.4) a.run(ph[i], 0.45, 0.1); else a.idle(0.25).j(9, -0.12, 0, 0.12).j(12, 0.12, 0, -0.12); a.r(0, 0, 0, 0.1); a.face = live ? V.FACE.focus : V.FACE.idle; }
          a.at(KX[i], hang > 0 ? hang : 0.02, z, KH[i]); a.apply(dt);
          if (grab && r) { a.g.updateMatrixWorld(true); tab.updateMatrixWorld(true); const g = spin ? clock * 40 : ang[r.i] * 0.6; for (const q of [1, -1]) { const t = g + (q > 0 ? 0 : Math.PI), rr = spin ? 0.34 : 0.17; a.grab(q, tab.localToWorld(w.set(r.x + Math.cos(t) * rr * (s > 0 ? -1 : 1), RY + Math.sin(t) * rr, s * (HZ + 0.32 - (q > 0 ? 0.24 : 0)) + off))); } }
          if (mood === -2) for (let q = 0; q < 4; q++) { const g = clock * 6 + (q / 4) * TAU; Q.setFromEuler(E.set(0, g * 2, 0)); put(stars, KX[i] + Math.cos(g) * 0.75, 1.45 * SC + Math.sin(g * 2) * 0.08, z + Math.sin(g) * 0.75, 1.2); Q.identity(); }
          if (!p.bot) put(stand, KX[i], 0.13, z, SC * 0.62, TC[p.team]);
        });

        // ── 球 ──
        if (!res) st.b.forEach((b, k) => {
          let { x, y, z } = b; const sp = Math.hypot(b.vx, b.vz), T0 = tr[k]; if (rest) { if (k) return; x = 0; z = 0; y = Math.abs(Math.sin(clock * 3)) * 0.5; } else if (b.s === 1) { if (b.t > 0.45 || st.goal.n === 0) { T0.length = 0; return; } x = Math.sign(b.x) * Math.min(Math.abs(b.x), HL + 1.0); y = -1.6 * b.t; }
          if (dt && sp > 0.1 && !rest) { AX.set(b.vz / sp, 0, -b.vx / sp); spinQ[k].premultiply(Q2.setFromAxisAngle(AX, (sp / BR) * dt * 0.6)); } Q.copy(spinQ[k]); put(balls, x, SY + BR + y, z, b.s === 3 ? 1.25 : 1); Q.identity(); if (b.s !== 1 && Math.abs(x) < HL) put(dot, x, SY + 0.025, z, BR * (1 - Math.min(0.5, y * 0.12)));
          if (dt && live) { T0.unshift([x, y, z, sp]); if (T0.length > 11) T0.pop(); } for (let j = 1; j < T0.length; j++) { const q = T0[j]; if (q[3] < 11 && b.s !== 3) continue; put(tail, q[0], SY + BR + q[1], q[2], 1 - j / 12, q[3] > 20 ? '#ff8a1f' : '#fff0a0'); }
        });
        // 算盤珠：得一分就「喀」地滑一顆到靠近觀眾這一邊
        for (const t of [0, 1]) for (let k = 0; k < 10; k++) { const n = Math.min(10, st.pts[t]), on = k < n, to = on ? 3.3 - k * 0.5 : -3.3 + (9 - k) * 0.5; bead[t][k] = dt > 0 ? U.damp(bead[t][k], to, 11, dt) : to; if (rest) bead[t][k] = to; put(beads[t], (t ? 1 : -1) * BX, BY, bead[t][k] - 1.15, 1); }
        lamp.forEach((m, i) => { const u = live && st.goal.tm === 1 - i ? U.sat(1 - gt / 1.1) : 0; m.material.opacity = u * (0.65 + 0.35 * Math.sin(clock * 30)); m.material.color.set(i ? '#ff6a4a' : '#bcd8ff'); });

        // ── 吃捲餅的觀眾：球飛過來打到頭，捲餅飛上天 ──
        for (const f of fan) {
          const u = live && st.hit.side === f.s ? st.t - st.hit.t : 9, { a, pz } = f, hit = u < 1.7, look = f.s > 0 ? -0.75 : 0.75; a.update(dt); a.at(f.x, 0.05, f.z, look); const munch = Math.max(0, Math.sin(clock * 1.6 + f.s)) ** 2;
          if (hit) { const k = U.sat(u / 0.1) * U.sat((1.7 - u) * 4); a.z().r(0, 0.28 - 0.1 * k, -0.35 * k, -0.75 * k, 0, Math.sin(clock * 9) * 0.1 * k).j(9, -1.5, 0, 0.3).j(12, -1.5, 0, -0.3).j(10, 0.6 + 0.4 * Math.sin(clock * 20)).j(13, 0.6 - 0.4 * Math.sin(clock * 20)).j(2, -0.45 * k, Math.sin(clock * 12) * 0.3).j(3, -0.8, 0, 1.6).j(6, -0.8, 0, -1.6); a.kk = 45; a.face = u < 0.2 ? V.FACE.shock : V.FACE.dizzy; }
          else { a.z().r(0, 0.02, 0).j(9, -1.45, 0, 0.14).j(12, -1.45, 0, -0.14).j(10, 1.35).j(13, 1.35).j(1, 0.08).j(2, 0.05 + 0.1 * munch, noiseLook(st, f, live)).j(3, -1.0 - 0.25 * munch, 0, -0.1).j(6, -1.0 - 0.25 * munch, 0, 0.1).j(4, -1.35).j(7, -1.35); a.kk = 12; a.face = munch > 0.5 ? V.FACE.happy : V.FACE.idle; } a.apply(dt); a.g.updateMatrixWorld(true);
          if (hit) { const q = U.sat(u / 1.3); pz.position.set(f.x + Math.sin(q * 5) * 0.5 - f.s * 0.6, 2.1 + Math.sin(q * Math.PI) * 3.6, f.z + 0.7); pz.rotation.set(q * 14, q * 9, 0); pz.scale.setScalar(1.5); for (let k = 0; k < 5; k++) { const g = clock * 6 + (k / 5) * TAU; Q.setFromEuler(E.set(0, g * 2, 0)); put(stars, f.x + Math.cos(g) * 0.9, 2.75 + Math.sin(g * 2) * 0.1, f.z - 0.3 + Math.sin(g) * 0.7, 1.25); Q.identity(); } }
          else { pz.position.set(f.x + Math.sin(look) * 0.75, 1.42 + munch * 0.12, f.z + Math.cos(look) * 0.75); pz.rotation.set(-0.35, look, 0); pz.scale.setScalar(1.15); a.grab(1, V.w(pz.position.x + 0.22, pz.position.y - 0.05, pz.position.z, w)); a.grab(-1, V.w(pz.position.x - 0.22, pz.position.y - 0.05, pz.position.z, w)); }
          a.g.visible = pz.visible = !res;
        }
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } for (const g of numG) g.attributes.iN.needsUpdate = true;
        V.world.excite = rest ? 0.12 : res ? 0.9 : cheer > 0 ? 1 : st.multi ? 0.85 : 0.5;
      },
      cam(st, mode) {
        if (mode === 'result') { const m = Math.max(team[0].length, team[1].length), d = m > 4 ? 19 : m > 2 ? 17.5 : 13; V.lens(d, 16, 0.15); return V.shot([0, m > 2 ? 6.2 : 4.6, W + 5.6 + d], [0, m > 4 ? 2.3 : m > 2 ? 1.9 : 2.25, W + 5], 36); }
        const d = (half * (mode === 'title' || mode === 'try' ? 1.2 : 1)) / (Math.tan((FOV * Math.PI) / 360) * 1.7778) + 2.5; /* 練習時下面有說明，拉遠一點才看得到近側的人 */ V.lens(d, 40, 0.03); return { ...V.shot([0, d * Math.sin(EL), 0.3 - wide + d * Math.cos(EL)], [0, 0.6, 0.3 - wide], FOV), k: 6 };
      }, names: true, nameUp: p => (wasRes && (win < 0 || win === p.team) ? 0.6 : 0), end() { for (const j of junk) j.dispose(); },
    };
    function noiseLook(st, f, live) { const b = live && st.b[0]; return b ? U.clamp(Math.atan2(b.x - f.x, b.z - f.z) - (f.s > 0 ? -0.75 : 0.75), -0.7, 0.7) : 0; } // 觀眾的頭跟著球轉
  },
};
