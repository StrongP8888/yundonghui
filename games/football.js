// 美式足球：全場只有一顆橄欖球，抱著它衝進對面的達陣區。美國小孩在後院玩的那種亂鬥。
// 街機邏輯：規則只有「達陣」一件事，好玩在球兩頭尖會亂彈、一擒抱就疊成一堆、達陣要跳舞。抱球的人跑得比較慢，所以一定有人追得到；
// 只推搖桿也能撿球、達陣、貼著人自動擒抱，黃鍵（衝／撲）和藍鍵（傳／跳）是加分；最後 12 秒達陣算 10 分，落後的隊還追得回來。
// 座標：x 是球場長邊（紅隊守左、往右攻），z 往鏡頭。
const SECS = 60, HW = 13, HD = 6.5, GL = 10, R = 0.48, SPD = 4.8, GRAV = 15;                 /* 半場長（含達陣區）、半場寬、達陣線、人的半徑、跑速、重力 */
const CARRY = 0.9, SAFE = 0.5, CROWD = 0.018;                                               /* 抱球的人跑速剩幾成、剛拿到球幾秒內撲不倒（不然一撿起來就掉）、人多時場上太擠，每多一個人抱球的人快多少（四人以上才算） */
const DV = 0.3, DVD = 2.4, REACH = 1.05, MISS = 0.8, HITP = 0.45, TCD = 1.2, RCD = 2.2;     /* 撲和衝的秒數、距離、碰得到多遠、撲空趴多久、撞到人或衝完趴多久、撲的冷卻、衝的冷卻 */
const DOWN = 0.9, KNOCK = 0.7, PILE = 0.7, PILER = 1.6, HUG = 0.5;                          /* 被擒抱倒多久、沒抱球被撞倒多久、人堆多久、多近會被捲進去、貼著持球者幾秒自動擒抱 */
const JP = 0.5, PICK = 1.0, WAIT = 0.25, CATCH = 1.3, STEAL = 1.1, HIGH = 1.9;              /* 跳多久、撿球距離、落地幾秒後才能撿、隊友接球距離、對手抄截距離、跳起來的接球距離 */
const JOY = 2.2, BACK = 1.3, FALL = 1.5, STUCK = 4, FINAL = 12;                             /* 慶祝秒數、跑回開球位置幾秒、開球的球掉多久、球幾秒沒人碰就重開、最後幾秒達陣 10 分 */
const LOOSE = 0, HELD = 1, PASS = 2, DROP = 3, DEAD = 4;                                    /* 球：在地上亂彈、有人抱著、傳球飛行中、從天上掉下來、達陣後（不能碰） */

export default {
  id: 'football', name: '美式足球', tag: '抱球衝進達陣區', mode: 'stick', btn: ['撲', '傳'], even: true, secs: SECS, time: 'dusk', at: '18:10', place: { x: 0, z: 0.5, ry: 0 }, replay: false, open: true, lift: -0.17,
  how: '抱著球衝進對面達陣區。黃鍵撲倒對手，藍鍵傳球',
  awards: [['達陣王', 'fbTD', 1, n => `達陣 ${n} 次`], ['推土機獎', 'fbTackle', 4, n => `擒抱 ${n} 次`], ['神偷獎', 'fbPick', 2, n => `抄截 ${n} 次`], ['掉球大王', 'fbFumble', 3, n => `掉球 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), idx = ps.map(p => team[p.team].indexOf(p));
    const carry = CARRY + Math.max(0, KN - 3) * CROWD, safe = SAFE + Math.max(0, KN - 3) * 0.07, tcd = TCD + Math.max(0, KN - 4) * 0.2; // 人多：抱球的人快一點、安全久一點，撲的冷卻長一點
    const at = t => (t ? -1 : 1), fwd = i => at(ps[i].team), fast = n.map(k => SPD * (KN / k) ** 0.3); // at：這一隊往哪邊攻（紅往右 1、白往左 -1）。人數不同時（正式比賽會補滿，不會發生）人少的跑快一點
    const spot = i => { const j = idx[i], t = ps[i].team, r = j >> 2, m = Math.min(4, n[t] - r * 4); return [-at(t) * (4.4 + r * 2.6), ((j % 4) - (m - 1) / 2) * 2.9 + (r ? 0.7 : -0.2)]; }; // 開球站位：各在自己半場，一排最多四個
    // 選手：dv 撲或衝的剩餘秒數、dk 1 撲 2 衝、sx sz 方向、pr 趴著、cd 冷卻、down 倒地、pile 在人堆裡、jp 跳起來、inv 撲不倒、hug 貼著持球者多久、dn 慶祝跳哪一支舞
    // b 球：s 狀態、by 誰抱著、fr 誰丟的、tx tz 落點、t 這個狀態過了幾秒、T 要飛幾秒、w 還要幾秒才能撿、idle 幾秒沒人碰
    // cel 達陣慶祝 { t 還剩幾秒, i 誰, tm 哪隊, x, z }；ret 跑回開球位置還剩幾秒；piles 人堆 { x, z, t, m: [由下往上是誰] }；ev 畫面要放特效的事件
    const st = { t: 0, pts: [0, 0], td: [0, 0], yd: [0, 0], x: ps.map((p, i) => spot(i)[0]), z: ps.map((p, i) => spot(i)[1]), vx: Z(), vz: Z(), h: ps.map((p, i) => fwd(i) * 1.571), dv: Z(), dk: Z(), sx: Z(), sz: Z(), pr: Z(), cd: Z(), down: Z(), pile: Z(), jp: Z(), inv: Z(), hug: Z(), dn: Z(),
      b: { s: DROP, by: -1, fr: -1, x: 0, y: 12, z: 0, vx: 0, vy: 0, vz: 0, x0: 0, z0: 0, tx: 0, tz: 0, t: 0, T: FALL, w: 0, idle: 0, n: 0 }, cel: null, ret: 0, piles: [], ev: [] };
    const b = st.b, hit = Z(), pim = Z(), cut = Z(), code = Z(-1), pers = { td: Z(), tk: Z(), pk: Z() }; let eid = 0, held = 0;
    const log = { fumble: 0, pick: 0, pass: 0, got: 0, tackle: 0, auto: 0, dive: 0, td: 0, hold: 0, long: 0, runs: 0, rush: 0, stuck: 0, pile: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, y, z, i = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, y, z, i, o }); if (st.ev.length > 24) st.ev.shift(); };
    const flat = i => st.down[i] > 0 || st.pile[i] > 0, ok = i => !flat(i) && st.pr[i] <= 0 && st.dv[i] <= 0, has = i => b.s === HELD && b.by === i, dist = (i, x, z) => Math.hypot(st.x[i] - x, st.z[i] - z);
    const dirOf = p => { const x = p.an.x, z = -p.an.y, m = Math.hypot(x, z); return m < 0.3 ? [Math.sin(st.h[p.i]), Math.cos(st.h[p.i])] : [x / m, z / m]; };
    const final = () => st.t >= SECS - FINAL;

    const loose = (vx, vy, vz, w = 9) => { b.s = LOOSE; b.by = -1; b.vx = vx; b.vy = vy; b.vz = vz; b.w = w; b.t = b.idle = 0; b.n++; }; // w 設很大＝還沒落地；第一次落地才開始倒數
    const drop = (x, z, T = FALL) => { Object.assign(b, { s: DROP, by: -1, fr: -1, x, z, y: 12, tx: x, tz: z, vx: 0, vy: 0, vz: 0, t: 0, T, w: 9, idle: 0 }); };
    const take = (i, how) => { // 拿到球
      const p = ps[i]; b.s = HELD; b.by = i; b.t = 0; st.inv[i] = Math.max(st.inv[i], safe); st.jp[i] = 0; st.cd[i] = Math.min(st.cd[i], 0.2); cut[i] = 0; held = 0; log.runs++; for (const q of ps) st.hug[q.i] = 0;
      ev(how, st.x[i], 1, st.z[i], i); env.sfx(how === 'grab' ? 'item' : 'catch'); env.fx(p, 'go', how === 'pick' ? '抄截！快跑' : '拿到球！快跑');
      if (how === 'pick') { pers.pk[i]++; log.pick++; env.note(p, 'fbPick'); env.pop(p, '抄截！', 'big'); env.sfx('good'); } else if (how === 'got') { log.got++; env.pop(p, '接到！', 'good'); }
    };
    const tackle = (i, auto) => { // i 把持球者撲倒：球噴出來，旁邊的人全部捲進人堆
      const j = b.by, p = ps[i], q = ps[j], x = st.x[j], z = st.z[j]; st.down[j] = DOWN; st.inv[j] = DOWN + 0.5; st.dv[j] = st.pr[j] = st.jp[j] = 0; pers.tk[i]++; log.tackle++; log.fumble++; if (auto) log.auto++;
      env.note(p, 'fbTackle'); env.note(q, 'fbFumble'); env.pop(p, '擒抱！', 'good'); env.pop(q, '掉球', 'bad'); env.fx(p, 'good', '擒抱成功！'); env.fx(q, 'bad', '球掉了！'); env.sfx('crash'); env.sfx('thud');
      const m = [j, i]; for (const o of ps) { const k = o.i; if (k === j || k === i || flat(k) || pim[k] > 0 || dist(k, x, z) > PILER) continue; m.push(k); } for (const k of m) { st.pile[k] = PILE; pim[k] = PILE + 1.3; st.vx[k] = st.vz[k] = 0; st.dv[k] = st.pr[k] = st.jp[k] = st.hug[k] = 0; }
      st.piles.push({ x, z, t: 0, m }); log.pile = Math.max(log.pile, m.length); const a = rng() * 6.2832, d = 3 + rng() * 2; loose((Math.cos(a) * d) / 0.85, 6.3, (Math.sin(a) * d) / 0.85); b.x = x; b.z = z; b.y = 0.6; ev('tack', x, 0.6, z, i, m.length);
    };
    const knock = (i, j) => { const p = ps[i], q = ps[j]; st.down[j] = KNOCK; st.inv[j] = KNOCK + 0.8; st.dv[j] = st.pr[j] = st.jp[j] = 0; st.vx[j] = st.sx[i] * 4.5; st.vz[j] = st.sz[i] * 4.5; st.h[j] = Math.atan2(-st.sx[i], -st.sz[i]); if (!p.bot || N <= 4) env.pop(p, '撞開！', 'good'); /* 人多的時候電腦選手不跳這個字，不然滿畫面都是 */ env.fx(p, 'good', '撞開了！'); env.fx(q, 'bad', '被撞倒！'); env.sfx('bump'); ev('knock', st.x[j], 0.5, st.z[j], j); };
    const pass = p => { // 傳球：搖桿方向 ±50 度內最前面的隊友；沒有人就往那邊丟 7 公尺
      const i = p.i, [dx, dz] = dirOf(p), f = fwd(i); let to = -1, bv = -99; for (const q of team[p.team]) { const j = q.i; if (j === i || flat(j)) continue; const ex = st.x[j] - st.x[i], ez = st.z[j] - st.z[i], d = Math.hypot(ex, ez); if (d < 1.5 || d > 13 || (ex * dx + ez * dz) / d < 0.643) continue; const v = st.x[j] * f - d * 0.05; if (v > bv) { bv = v; to = j; } }
      let tx = st.x[i] + dx * 7, tz = st.z[i] + dz * 7, d = 7; if (to >= 0) d = dist(to, st.x[i], st.z[i]); const T = K.clamp(0.62 + d * 0.035, 0.7, 1); if (to >= 0) { tx = st.x[to] + st.vx[to] * T * 0.75; tz = st.z[to] + st.vz[to] * T * 0.75; }
      Object.assign(b, { s: PASS, by: -1, fr: i, x0: st.x[i], z0: st.z[i], tx: K.clamp(tx, -HW + 0.6, HW - 0.6), tz: K.clamp(tz, -HD + 0.6, HD - 0.6), t: 0, T, y: 1.3 }); st.h[i] = Math.atan2(b.tx - st.x[i], b.tz - st.z[i]); st.cd[i] = 0.5; log.pass++; ev('pass', st.x[i], 1.3, st.z[i], i); env.sfx('throw'); env.fx(p, 'go', '傳出去了'); if (to >= 0) env.fx(ps[to], 'go', '球來了！');
    };
    const touchdown = i => {
      const p = ps[i], v = final() ? 10 : 7, t = p.team; st.pts[t] += v; st.td[t]++; pers.td[i]++; log.td++; env.note(p, 'fbTD'); env.pop(p, '達陣！', 'big'); env.sfx('buzzer'); env.sfx('win'); env.sfx('horn');
      for (const q of ps) { const j = q.i; for (const k of ['dv', 'pr', 'down', 'pile', 'jp', 'cd', 'hug', 'inv']) st[k][j] = 0; pim[j] = 0; st.dn[j] = Math.floor(rng() * 4); env.fx(q, q.team === t ? 'good' : 'bad', q.team === t ? `達陣！+${v}` : '被達陣了'); }
      st.piles.length = 0; st.cel = { t: JOY, i, tm: t, x: K.clamp(st.x[i], -HW + 1.4, HW - 1.4), z: K.clamp(st.z[i], -HD + 2.2, HD - 1.8) }; Object.assign(b, { s: DEAD, by: i, t: 0 }); ev('td', st.x[i], 1, st.z[i], i, v);
    };

    // ── 電腦選手 ── sk 技術值（跟隊伍無關）；每零點幾秒想一次；c 想的計時、e 這次歪多少、w 想撲的計時、lane 喜歡跑哪一條線
    const bt = ps.map(() => ({ sk: 0.1 + rng() * 0.8, c: rng() * 0.3, e: 0, wx: 0, wz: 0, w: 0.3, r: 0, lane: (rng() - 0.5) * 8, j: -1, jn: -1 }));

    return {
      st, log, HW, HD, GL, DV, DOWN, KNOCK, PILE, JP, JOY, BACK, has, final, get over() { return false; },
      hud() { const v = st.pts.map(x => Math.min(99, x)), s = final() && st.t < SECS - FINAL + 3; return { a: v[0], b: v[1], unit: '分', say: s ? '達陣10分' : '', tag: s ? '最後一波' : '', tone: 'yel' }; },
      pad(p) {
        const i = p.i, o = { mode: 'stick', a: '撲', b: '跳' };
        if (st.cel) return p.team === st.cel.tm ? { ...o, a: '換舞', big: '舞', tone: 'win', hint: '達陣！按黃鍵換一支舞' } : { ...o, big: '氣', tone: 'stop', hint: '被達陣了，下一球輪你們先搶' };
        if (st.ret > 0) return { ...o, big: '回', tone: 'next', hint: '跑回自己半場，準備搶下一球' }; if (flat(i)) return { ...o, big: '倒', tone: 'stop', hint: '被壓在下面，馬上站起來' }; if (b.s === HELD && b.by === i) return { ...o, a: '衝', b: '傳', big: '衝', tone: 'go', hint: `往${p.team ? '左' : '右'}衝！衝進對面達陣區` };
        if (b.s === HELD) return ps[b.by].team === p.team ? { ...o, big: '護', hint: '撞開追他的人，或跑到前面等傳球' } : { ...o, big: '撲', hint: '撲倒抱球的人' }; return { ...o, big: '搶', tone: 'next', hint: b.s === PASS ? '球在空中！到落點跳起來接' : b.s === DROP ? '球從天上掉下來，快去等' : '快去撿球' };
      },
      input(p, e) {
        const i = p.i; if (!e.d) return; if (st.cel) { if (e.k === 'a' && p.team === st.cel.tm) { st.dn[i] = (st.dn[i] + 1) % 4; env.sfx('soft'); } return; } if (st.ret > 0 || !ok(i) || st.jp[i] > 0) return; const mine = has(i);
        if (e.k === 'a') { if (st.cd[i] > 0) return; const [x, z] = dirOf(p); st.dv[i] = DV; st.dk[i] = mine ? 2 : 1; st.cd[i] = (mine ? RCD : tcd) + DV; st.sx[i] = x; st.sz[i] = z; st.h[i] = Math.atan2(x, z); hit[i] = 0; if (mine) st.inv[i] = DV + 0.15; /* 衝有撞開人才會一路安全到站起來；衝空了，趴在地上那一下會被撲（亂按會吃虧） */ mine ? log.rush++ : log.dive++; env.sfx(mine ? 'boost' : 'whoosh'); ev(mine ? 'rush' : 'dive', st.x[i], 0.3, st.z[i], i); }
        else if (mine) pass(p); else { st.jp[i] = JP; env.sfx('jump'); }
      },

      bot(p, dt) {
        const i = p.i, q = bt[i], t = p.team, f = at(t); p.an.x = p.an.y = 0; q.w -= dt; q.r -= dt; if (st.cel || st.ret > 0 || !ok(i)) return; const X = st.x[i], ZZ = st.z[i];
        const go = (tx, tz, k = 1) => { let dx = tx - X, dz = tz - ZZ; const d = Math.hypot(dx, dz) || 1, m = Math.min(1, d * 2) * k * (0.88 + 0.12 * q.sk); dx /= d; dz /= d; for (const o of team[t]) { const ex = X - st.x[o.i], ez = ZZ - st.z[o.i], g = Math.hypot(ex, ez); if (g > 0.01 && g < 1.7) { const w = (1 - g / 1.7) * 0.8; dx += (ex / g) * w; dz += (ez / g) * w; } } const l = Math.max(1, Math.hypot(dx, dz)); p.an.x = (dx / l) * m; p.an.y = (-dz / l) * m; }; // 走過去，隊友之間留一點距離
        if ((q.c -= dt) <= 0) { q.c = 0.25 + rng() * 0.35; q.e = K.gauss(rng); q.wx = (rng() - 0.5) * 3; q.wz = (rng() - 0.5) * 3; if (rng() < 0.12) q.lane = (rng() - 0.5) * 9; }
        const aim = (dx, dz, e) => { const a = Math.atan2(dz, dx) + K.gauss(rng) * e; p.an.x = Math.cos(a); p.an.y = -Math.sin(a); };

        if (has(i)) { // 抱著球：往達陣區跑，技術好的會繞開前面的人，快被撲到就衝或傳
          let dx = f, dz = K.clamp((q.lane * 0.6 - ZZ) * 0.12, -0.4, 0.4), risk = 9; for (const o of team[1 - t]) { const j = o.i; if (flat(j)) continue; const ex = st.x[j] - X, ez = st.z[j] - ZZ, d = Math.hypot(ex, ez) || 1; risk = Math.min(risk, d - (ex * f > 0 ? 0.5 : 0)); if (d < 4.5 && (ex * f) / d > -0.2) { const k = (1 - d / 4.5) * (0.35 + 1.9 * q.sk), side = Math.abs(ez) > 0.25 ? -Math.sign(ez) : q.lane > 0 ? 1 : -1; dz += side * k; } }
          if (Math.abs(ZZ) > HD - 1 && dz * ZZ > 0) dz *= 0.1; const m = Math.hypot(dx, dz); p.an.x = dx / m; p.an.y = -dz / m; const left = GL - X * f;
          if (q.r <= 0) { q.r = 0.16 + rng() * 0.22;
            if (left < DVD - 0.1 && st.cd[i] <= 0 && rng() < 0.6) { p.an.x = f; p.an.y = 0; return this.input(p, { k: 'a', d: 1 }); } // 離達陣線一個飛撲的距離：飛進去
            if (risk < 2.5 && rng() < 0.12 + 0.55 * q.sk) { let to = -1, bv = 0.5; for (const o of team[t]) { const j = o.i; if (j === i || flat(j)) continue; const ex = (st.x[j] - X) * f, d = dist(j, X, ZZ); if (d < 2.5 || d > 12 || ex < -1.5) continue; let open = 9; for (const e of team[1 - t]) open = Math.min(open, dist(e.i, st.x[j], st.z[j])); const v = ex * 0.4 + Math.min(4, open) - 2.4; if (v > bv) { bv = v; to = j; } }
              if (to >= 0 && rng() < 0.7) { aim(st.x[to] - X, st.z[to] - ZZ, 0.35 * (1 - q.sk)); return this.input(p, { k: 'b', d: 1 }); } if (st.cd[i] <= 0 && risk < 1.9) { p.an.x = f; p.an.y = -K.clamp(dz, -0.5, 0.5); return this.input(p, { k: 'a', d: 1 }); } } }
          return;
        }
        if (b.s !== HELD) { // 球沒人抱：近的幾個去搶，其他人在旁邊等它亂彈過來
          const bx = b.s === PASS || b.s === DROP ? b.tx : K.clamp(b.x + b.vx * 0.25, -HW + 0.5, HW - 0.5), bz = b.s === PASS || b.s === DROP ? b.tz : K.clamp(b.z + b.vz * 0.25, -HD + 0.5, HD - 0.5), d = dist(i, bx, bz); let rank = 0; for (const o of team[t]) if (o.i !== i && !flat(o.i) && dist(o.i, bx, bz) < d) rank++;
          if (b.s === PASS && d < 2.6 && b.T - b.t < 0.42 && q.jn !== b.n + b.t * 0 && st.jp[i] <= 0) { q.jn = b.n; if (rng() < 0.2 + 0.6 * q.sk) return this.input(p, { k: 'b', d: 1 }); } // 傳球快到了：跳起來接，有時候忘了跳
          if (b.s === DROP && b.T - b.t > 0.5) { const a = i * 2.4; return go(bx + Math.cos(a) * 1.5, bz + Math.sin(a) * 1.5, 0.9); }
          if (rank < Math.max(1, Math.ceil(n[t] * 0.45))) return go(bx + q.e * 0.25 * (1 - q.sk), bz, 1); const a = idx[i] * 2.1 + 1; return go(bx - f * 1.5 + Math.cos(a) * 3.4, K.clamp(bz + Math.sin(a) * 3.2, -HD + 0.8, HD - 0.8), 0.85);
        }
        const c = b.by, cx = st.x[c], cz = st.z[c];
        if (ps[c].team === t) { // 隊友抱著球：一個跑到前面空檔等傳球，其他人擋在他前面撞人
          let front = 0; for (const o of team[t]) if (o.i !== c && o.i !== i && (idx[o.i] + (st.td[0] + st.td[1])) % n[t] < (idx[i] + (st.td[0] + st.td[1])) % n[t]) front++;
          if (front === 0 || (front === 1 && n[t] > 5)) return go(f * Math.min(GL + 1.4, Math.max(cx * f + 5.5, 2)) + q.wx * 0.4, K.clamp(-Math.sign(cz || 1) * (2.6 + front) * (front ? -1 : 1) + q.wz * 0.5, -HD + 1, HD - 1));
          let e = -1, bd = 5; for (const o of team[1 - t]) { const j = o.i; if (flat(j)) continue; const d = dist(j, cx, cz) + dist(j, X, ZZ) * 0.6; if (d < bd) { bd = d; e = j; } }
          if (e >= 0) { const d = dist(e, X, ZZ); if (d < 2.3 && q.w <= 0 && st.cd[i] <= 0) { q.w = 0.4 + rng() * 0.8; if (rng() < 0.12 + 0.25 * q.sk) { aim(st.x[e] - X, st.z[e] - ZZ, 0.5 * (1.1 - q.sk)); return this.input(p, { k: 'a', d: 1 }); } } return go(st.x[e] * 0.7 + cx * 0.3, st.z[e] * 0.7 + cz * 0.3); }
          const s = idx[i] % 2 ? 1 : -1; return go(cx + f * (1.8 + (idx[i] % 3) * 0.7), cz + s * (1 + (idx[i] % 3) * 0.5));
        }
        // 對手抱著球：抄近路追上去撲，常常撲空；人多的隊留一個在後面守
        const d = dist(i, cx, cz), u = K.clamp(d / 6, 0, 0.9) * (0.3 + 0.7 * q.sk), deep = n[t] > 2 && idx[i] === (st.td[0] + st.td[1] + 1) % n[t] && cx * -f < GL - 5 && d > 3; if (deep) return go(-f * Math.min(GL - 0.5, cx * -f + 5), cz * 0.6 + q.wz * 0.3);
        let tx = cx + st.vx[c] * u - f * 0.3, tz = cz + st.vz[c] * u; if (d > 3 && n[t] > 2) { tz += q.wz * 0.6; } go(tx, tz);
        if (q.w <= 0 && st.cd[i] <= 0 && d < 2.1) { q.w = 0.18 + rng() * 0.35; if (rng() < 0.3 + 0.3 * q.sk && !(st.inv[c] > 0.2 && rng() < 0.35 + 0.6 * q.sk)) { const l = 0.3 * q.sk; aim(cx + st.vx[c] * l - X, cz + st.vz[c] * l - ZZ, 0.12 + 0.5 * (1 - q.sk)); this.input(p, { k: 'a', d: 1 }); } }
      },

      update(dt) {
        const wasF = final(); st.t += dt; b.t += dt; if (!wasF && final()) { env.sfx('boost'); env.sfx('horn'); env.say('最後一波，達陣十分'); ev('final', 0, 1, 0); }
        for (const o of st.piles) o.t += dt; while (st.piles.length && st.piles[0].t > PILE) st.piles.shift();
        // 達陣慶祝 → 跑回開球位置 → 球從天上掉在剛被得分那一隊的半場
        if (st.cel) { const c = st.cel; c.t -= dt; if (c.t <= 0) { const x = -at(1 - c.tm) * 4; st.cel = null; st.ret = BACK; drop(x, (rng() - 0.5) * 3, BACK + 0.45); env.sfx('whistle'); ev('kick', x, 0, b.tz); } }
        else if (st.ret > 0) { st.ret = Math.max(0, st.ret - dt); if (!st.ret) for (const p of ps) st.h[p.i] = fwd(p.i) * 1.571; }

        for (const p of ps) {
          const i = p.i; for (const k of ['cd', 'inv', 'down', 'pr', 'pile', 'jp']) if (st[k][i] > 0) st[k][i] = Math.max(0, st[k][i] - dt); pim[i] = Math.max(0, pim[i] - dt);
          if (st.cel || st.ret > 0) { // 自動走位：慶祝時隊友圍到達陣的人旁邊，對手垂頭走開；之後全部跑回自己半場
            let tx = st.x[i], tz = st.z[i], v = 6.5; const c = st.cel; if (!c) { [tx, tz] = spot(i); v = Math.max(5, Math.hypot(tx - st.x[i], tz - st.z[i]) / Math.max(0.05, st.ret)); } else if (i === c.i) { tx = c.x; tz = c.z; } else if (p.team === c.tm) { let k = 0; for (const o of team[c.tm]) { if (o.i === i) break; if (o.i !== c.i) k++; } tx = c.x - at(c.tm) * (k % 4 === 0 ? 0 : k % 4 === 1 ? 1.9 : k % 4 === 2 ? 2.3 : 3.9) - at(c.tm) * (k > 3 ? 1.2 : 0); tz = K.clamp(c.z + (k % 4 === 0 ? -1.9 : k % 4 === 1 ? 0.7 : k % 4 === 2 ? -1.3 : -0.4) - (k > 3 ? 1.9 : 0), -HD + 0.7, HD - 0.7); }
            else if (dist(i, c.x - at(c.tm), c.z) < 5.2 || st.vx[i] || st.vz[i]) { const k = idx[i]; tx = c.x - at(c.tm) * (5.7 + (k % 4) * 1.7 + (k >> 2) * 0.8); tz = K.clamp(c.z - 1.6 + (k >> 2) * 1.9, -HD + 0.7, HD - 0.7); v = 4.2; }
            const dx = tx - st.x[i], dz = tz - st.z[i], d = Math.hypot(dx, dz); if (d > 0.08) { const s = Math.min(d / dt, v); st.vx[i] = (dx / d) * s; st.vz[i] = (dz / d) * s; st.h[i] = K.angDamp(st.h[i], Math.atan2(dx, dz), 14, dt); } else { st.vx[i] = st.vz[i] = 0; if (c) st.h[i] = K.angDamp(st.h[i], 0, 8, dt); } st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt; continue;
          }
          if (st.dv[i] > 0) { st.dv[i] = Math.max(0, st.dv[i] - dt); st.vx[i] = (st.sx[i] * DVD) / DV; st.vz[i] = (st.sz[i] * DVD) / DV; if (!st.dv[i]) { const m = st.dk[i] === 1 && !hit[i]; st.pr[i] = m ? MISS : HITP; st.vx[i] *= 0.3; st.vz[i] *= 0.3; if (m) { env.sfx('soft'); ev('miss', st.x[i], 0.1, st.z[i], i); if (b.s === HELD && dist(b.by, st.x[i], st.z[i]) < 2.4) env.pop(p, '撲空', 'bad'); } } }
          else { const o = ok(i), m = Math.max(1, Math.hypot(p.an.x, p.an.y)), sp = fast[p.team] * (has(i) ? carry : 1) * (st.jp[i] > 0 ? 0.75 : 1), ax = o ? (p.an.x / m) * sp : 0, az = o ? (-p.an.y / m) * sp : 0, e = 1 - Math.exp(-dt * (o ? 12 : st.pile[i] > 0 ? 30 : 5)); st.vx[i] += (ax - st.vx[i]) * e; st.vz[i] += (az - st.vz[i]) * e; if (o && Math.hypot(ax, az) > 0.5) st.h[i] = K.angDamp(st.h[i], Math.atan2(ax, az), 13, dt); }
          st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt;
        }
        if (!st.cel && st.ret <= 0) {
          // 撲：碰到持球者就擒抱，碰到別的對手就撞倒。持球者的「衝」也會把擋路的人撞倒。順序隨機，才不會永遠是編號小的先
          const s0 = Math.floor(rng() * N); for (let k = 0; k < N; k++) { const i = (s0 + k) % N; if (st.dv[i] <= 0) continue; for (const q of team[1 - ps[i].team]) { const j = q.i; if (flat(j) || dist(j, st.x[i], st.z[i]) > REACH) continue; if (has(j)) { if (st.inv[j] > 0 || (st.dv[j] > 0 && st.dk[j] === 2)) { hit[i] = 1; continue; } /* 撲到了但對方剛拿到球或正在衝：彈開，不算撲空 */ hit[i] = 1; tackle(i, false); break; } if (st.inv[j] > 0) continue; hit[i] = 1; knock(i, j); if (st.dk[i] === 2) st.inv[i] = Math.max(st.inv[i], st.dv[i] + HITP + 0.25); } }
          // 只推搖桿的人：貼著持球者半秒，自動擒抱
          if (b.s === HELD) { const j = b.by; for (const q of team[1 - ps[j].team]) { const i = q.i; if (b.s !== HELD) break; if (ok(i) && dist(i, st.x[j], st.z[j]) < R * 2 + 0.35 && st.inv[j] <= 0) { st.hug[i] += dt; if (st.hug[i] >= HUG) tackle(i, true); } else st.hug[i] = Math.max(0, st.hug[i] - dt * 0.7); } }
          for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { if (flat(i) || flat(j)) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-4) continue; const k = (R * 2 - d) / 2 / d; st.x[i] -= dx * k; st.z[i] -= dz * k; st.x[j] += dx * k; st.z[j] += dz * k; } // 人跟人互相擠開；躺著的不擋路
        }
        for (const p of ps) { const i = p.i; st.x[i] = K.clamp(st.x[i], -HW + R, HW - R); st.z[i] = K.clamp(st.z[i], -HD + R, HD - R); }

        // ── 球 ──
        if (b.s === HELD) {
          const i = b.by, x = st.x[i], f = fwd(i), t = ps[i].team, d = (x - b.x) * f; b.x = x; b.z = st.z[i]; b.y = 0.9; if (b.t > dt * 1.5) st.yd[t] = Math.max(0, st.yd[t] + Math.max(0, d)); held += dt; log.hold = Math.max(log.hold, held); if (held > 6 && held - dt <= 6) log.long++; if (x * f > GL) touchdown(i);
        } else if (b.s === DEAD) { const i = b.by; if (b.t < 0.4) { b.x = st.x[i]; b.z = st.z[i] + 0.55; b.y = 1.9; b.vy = -14; b.vx = at(ps[i].team) * 3; b.vz = -2; } else phys(dt); }
        else if (b.s === PASS || b.s === DROP) {
          const u = Math.min(1, b.t / b.T); if (b.s === PASS) { b.x = K.lerp(b.x0, b.tx, u); b.z = K.lerp(b.z0, b.tz, u); b.y = 1.3 + (u - u * u) * 4 * (2 + b.T) * 0.9 - 0.3 * u; } else b.y = 12 * (1 - u * u) + 0.25;
          if (u >= 1) { let w = -1, bd = 9; if (b.s === PASS) { const mt = ps[b.fr].team; for (const p of ps) { const i = p.i; if (!ok(i)) continue; const d = dist(i, b.x, b.z); if (d < (st.jp[i] > 0 ? HIGH : p.team === mt ? CATCH : STEAL) && d < bd) { bd = d; w = i; } } if (w >= 0) take(w, ps[w].team === mt ? 'got' : 'pick'); } if (w < 0) { const hard = b.s === DROP; b.y = 0.2; loose(0, -6, 0); bounce(hard ? 1.25 : 1); if (hard) { env.sfx('drum'); ev('land', b.x, 0.1, b.z); } } }
        } else {
          phys(dt); if (b.w < 9) b.w = Math.max(0, b.w - dt); b.idle += dt;
          if (b.w <= 0) { let w = -1, bd = 9; for (const p of ps) { const i = p.i; if (!ok(i)) continue; const j = st.jp[i] > 0, d = dist(i, b.x, b.z); if (d < (j ? HIGH : PICK) && (j ? b.y > 0.7 && b.y < 3 : b.y < 1.5) && d < bd) /* 跳起來只接得到彈在空中的球，貼地的要用跑的去撿 */ { bd = d; w = i; } } if (w >= 0) take(w, 'grab'); }
          if (b.s === LOOSE && b.idle > STUCK) { log.stuck++; env.sfx('whistle'); ev('whistle', b.x, 0.5, b.z); drop(0, (rng() - 0.5) * 4, 1.2); }
        }
        for (const p of ps) { const i = p.i, c = st.cel ? 1 : st.ret > 0 ? 2 : flat(i) ? 3 : has(i) ? 4 : b.s === HELD ? 5 + ps[b.by].team : 7 + b.s; if (c !== code[i]) { code[i] = c; env.pads(); } }
      },
      // 分數一樣就比「推進碼數」（抱著球往前跑的總距離），差不到 3 公尺才算平手。換算成小數加在後面，永遠不會蓋過一次達陣
      score() { const tie = st.pts[0] === st.pts[1] && Math.abs(st.yd[0] - st.yd[1]) >= 3; return { team: [0, 1].map(t => st.pts[t] + st.yd[t] / 1000), show: st.pts.map(x => String(Math.min(99, x))), unit: tie ? '同分，比推進碼數' : '分', eps: 0.003, stat: new Map(ps.map((p, i) => [p, pers.td[i] * 7 + pers.tk[i] * 2 + pers.pk[i] * 3])), statUnit: '分', statName: '表現' }; },
    };

    function bounce(k = 1) { // 橄欖球兩頭尖：每次落地往哪彈、彈多高都不一定，越彈越小
      const a = rng() * 6.2832, e = Math.max(0.25, 1 - b.t * 0.28) * k, v = (0.8 + rng() * 3.2) * e; b.vx = b.vx * 0.35 + Math.cos(a) * v; b.vz = b.vz * 0.35 + Math.sin(a) * v; b.vy = (1.6 + rng() ** 1.5 * 5.6) * e; b.n++; if (b.w === 9) b.w = WAIT; ev('bounce', b.x, 0.1, b.z, -1, b.vy); if (b.vy > 2.4) env.sfx(b.vy > 5 ? 'boing' : 'bump');
    }
    function phys(dt) {
      b.vy -= GRAV * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (b.y < 0.2) { b.y = 0.2; if (b.s === DEAD) { b.vy = b.t < 0.7 ? 9.5 : Math.abs(b.vy) * 0.5; b.vx *= 0.7; if (b.vy < 1) b.vy = 0; } else bounce(); }
      for (const [k, v, m] of [['x', 'vx', HW - 0.4], ['z', 'vz', HD - 0.4]]) if (Math.abs(b[k]) > m) { b[k] = Math.sign(b[k]) * m; b[v] *= -0.7; }
    }
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { HW, HD, GL, DOWN, KNOCK, PILE, JP, JOY, has } = game, SC = N > 10 ? 1.42 : 1.5, TAU = Math.PI * 2, HP = Math.PI / 2, RED = '#e2362a', BLUE = '#2456a6', WHT = '#fbf8f0', YEL = '#ffd21f', TC = [RED, BLUE], FL = 0.13, FAR = 0.8, LOW = 0.5;
    const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), AX = new T.Vector3(), UP = new T.Vector3(0, 1, 0), junk = [];
    const flat = g => g.rotateX(-HP), keep = m => (junk.push(m), m), basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, k, cast = false) => { const e = new T.InstancedMesh(g, m, k); e.frustumCulled = false; e.castShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    const canvas = (W, H, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; fn(g); const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.userData.g = g; return t; }, NUM = px => `400 ${px}px "YDH Num", Impact, sans-serif`;
    V.stage.time('dusk', { az: 24, el: 50, sun: '#fff1dc', si: 2.5, glow: [-100, 6], env: 0.5, ex: 1.1 }); // 天黑了，球場大燈從觀眾這邊打過去，人和草皮才夠亮（換下一款時引擎會自己換回去）
    V.root.position.y = FL; V.root.updateMatrixWorld(true); // 整個球場墊高一點，操場的草才不會穿出來

    // ── 球場：草皮、碼線、數字、達陣區的大字，全部畫在一張貼圖上 ──
    const PX = 80, BW = HW + 0.7, BD = HD + 0.7, turf = canvas(BW * 2 * PX, BD * 2 * PX, g => {
      const X = x => (x + BW) * PX, Y = z => (z + BD) * PX, box = (x, z, a, b, c) => { g.fillStyle = c; g.fillRect(X(x - a / 2), Y(z - b / 2), a * PX, b * PX); };
      box(0, 0, BW * 2, BD * 2, '#ffffff'); for (let i = 0; i < 10; i++) box(-9 + i * 2, 0, 2, HD * 2, i % 2 ? '#2f9145' : '#28803b');
      for (const s of [-1, 1]) {
        const c = s < 0 ? ['#d3301f', '#e2493a'] : ['#1f4f9f', '#2f66bd']; box(s * 11.5, 0, 3, HD * 2, c[0]); g.save(); g.beginPath(); g.rect(X(s * 11.5 - 1.5), Y(-HD), 3 * PX, HD * 2 * PX); g.clip(); g.strokeStyle = c[1]; g.lineWidth = 0.45 * PX; for (let k = -12; k < 14; k++) { g.beginPath(); g.moveTo(X(s * 11.5 - 2), Y(k * 1.3)); g.lineTo(X(s * 11.5 + 2), Y(k * 1.3 + 4)); g.stroke(); } g.restore();
        g.save(); g.translate(X(s * 11.5), Y(0)); g.rotate(s * HP); const L = [...(s < 0 ? 'HOME' : 'GUEST')], step = ((HD * 2 - 1.6) / L.length) * PX; g.font = NUM(2.6 * PX); g.lineJoin = 'round'; g.lineWidth = 0.28 * PX; g.strokeStyle = s < 0 ? '#7d150d' : '#0f2a5c'; g.fillStyle = '#ffffff'; L.forEach((ch, k) => { const x = (k - (L.length - 1) / 2) * step; g.save(); g.translate(x, 6); g.scale(1.35, 1); g.strokeText(ch, 0, 0); g.fillText(ch, 0, 0); g.restore(); }); g.restore();
      }
      for (let i = 0; i <= 10; i++) box(-10 + i * 2, 0, i % 10 ? 0.09 : 0.2, HD * 2, '#ffffff'); for (let x = -9.6; x < 9.9; x += 0.4) for (const z of [-HD + 0.25, HD - 0.25, -1.5, 1.5]) box(x, z, 0.06, 0.32, 'rgba(255,255,255,.85)');
      g.fillStyle = '#ffffff'; g.font = NUM(1.35 * PX); [10, 20, 30, 40, 50, 40, 30, 20, 10].forEach((k, i) => { for (const z of [-4.5, 4.5]) { const s = String(k), x = X(-8 + i * 2); g.fillText(s[0], x - 0.42 * PX, Y(z)); g.fillText(s[1], x + 0.42 * PX, Y(z)); if (k < 50) { const d = i < 4 ? -1 : 1; g.beginPath(); g.moveTo(x + d * 0.94 * PX, Y(z)); g.lineTo(x + d * 0.76 * PX, Y(z - 0.16)); g.lineTo(x + d * 0.76 * PX, Y(z + 0.16)); g.fill(); } } });
    });
    const fieldM = V.mesh(flat(new T.PlaneGeometry(BW * 2, BD * 2)), keep(V.toy({ vertexColors: false, map: turf, emissiveMap: turf, emissive: '#ffffff', emissiveIntensity: 0.16, roughness: 0.9, key: 'fbturf', rim: 0.3 })), { cast: false }); fieldM.position.y = 0.025;

    // 夜間球賽：球場外面暗下來，看起來就像大燈只照著場內
    const nightT = canvas(512, 320, g => { g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 320); g.filter = 'blur(20px)'; g.fillStyle = '#000000'; g.beginPath(); g.roundRect(256 - 120, 160 - 72, 240, 144, 30); g.fill(); }), night = V.mesh(flat(new T.PlaneGeometry(72, 45)), mark({ color: '#080c26', alphaMap: nightT, opacity: 0.66 }), { cast: false }); night.position.y = 0.07 - FL; night.receiveShadow = false;
    V.kit(k => {
      k.add('matte', G.box(BW * 2 + 0.3, FL + 0.02, BD * 2 + 0.3, 0.03), mx(0, -FL / 2, 0), '#e9ece6');
      for (const s of [-1, 1]) { // 黃色 Y 字球門柱：底座包著隊色護墊，鵝頸彎上去接橫桿，兩根直桿頂端綁小布條
        const X = s * (HW + 0.35), B = X + s * 1.05, H = 2.5, W = 1.75; k.add('gloss', G.cyl(0.13, 0.13, 1.6, 14), mx(B, 0.8, 0), YEL); k.add('matte', G.cyl(0.3, 0.3, 1.35, 18), mx(B, 0.66, 0), s < 0 ? RED : BLUE); k.add('matte', G.cyl(0.31, 0.31, 0.12, 18), mx(B, 0.9, 0), WHT);
        for (let i = 0; i < 7; i++) { const a = ((i + 0.5) / 7) * HP, r = 0.95; k.add('gloss', G.cyl(0.125, 0.125, (r * HP) / 7 + 0.05, 12), mx(B - s * (r - Math.cos(a) * r), 1.55 + Math.sin(a) * r, 0, 0, 0, s * a), YEL); } k.add('gloss', G.cap(0.12, W * 2, 6, 12), mx(X, H, 0, HP), YEL);
        for (const q of [-1, 1]) { k.add('gloss', G.cap(0.1, 3, 6, 12), mx(X, H + 1.5, q * W), YEL); k.add('matte', G.box(0.42, 0.12, 0.03, 0.01), mx(X + s * 0.22, H + 3, q * W, 0, 0, -s * 0.3), '#ff7a1a'); }
        for (const x of [s * GL, s * HW]) for (const z of [-HD - 0.35, HD + 0.35]) k.add('gloss', G.box(0.2, 0.62, 0.2, 0.05), mx(x, 0.3, z), '#ff7a1a'); /* 達陣區四角的橘色標 */
      }
    });
    V.kit(q0 => q0.at(mx(0, -FL, -HD - 2), k => { // 場邊：板凳（上面放頭盔）、橘色大水桶、紙杯
      for (const s of [-1, 1]) k.at(mx(s * 4.7, 0, 0), q => { const c = s < 0 ? RED : BLUE; q.add('metal', G.box(4.2, 0.1, 0.55, 0.03), mx(0, 0.5, 0), '#d5dae2'); q.add('metal', G.box(4.2, 0.34, 0.07, 0.03), mx(0, 0.98, -0.3), '#d5dae2'); for (const x of [-1.7, 0, 1.7]) { q.add('matte', G.box(0.1, 0.48, 0.5, 0.03), mx(x, 0.24, 0), '#3b4a5c'); q.add('matte', G.box(0.08, 0.6, 0.08, 0.02), mx(x, 0.75, -0.32), '#3b4a5c'); } for (const x of [-1.5, 0.3, 1.2]) { q.add('gloss', new T.SphereGeometry(0.3, 18, 12, 0, TAU, 0, 1.9), mx(x, 0.72, 0, 0.2), s < 0 ? RED : WHT); q.add('gloss', G.tor(0.25, 0.028, 6, 14, 2.2), mx(x, 0.66, 0.06, HP, 0, 0.5), s < 0 ? WHT : BLUE); q.add('gloss', G.box(0.07, 0.03, 0.5, 0.01), mx(x, 1.02, 0), s < 0 ? WHT : BLUE); } q.add('matte', G.box(0.6, 0.06, 0.45, 0.02), mx(-0.6, 0.58, 0), c); });
      for (const s of [-1, 1]) k.at(mx(s * 1.7, 0, 0.1), q => { q.add('matte', G.box(1, 0.5, 0.7, 0.04), mx(0, 0.25, 0), '#f3f5f7'); q.add('gloss', G.cyl(0.36, 0.33, 0.75, 20), mx(0, 0.9, 0), '#ff7a1a'); q.add('gloss', G.cyl(0.38, 0.38, 0.14, 20), mx(0, 1.32, 0), '#ffffff'); q.add('gloss', G.box(0.1, 0.1, 0.12, 0.02), mx(0, 0.68, 0.37), '#ffffff'); for (let i = 0; i < 3; i++) q.add('matte', G.cyl(0.075, 0.055, 0.17, 10), mx(-0.36 + i * 0.36, 0.59, 0.3 - (i % 2) * 0.02), WHT); });
    }));
    // 記分牌：後面左右各一座，分數跟著變
    const drawBoard = (g, a, c) => { g.fillStyle = '#10204a'; g.fillRect(0, 0, 512, 224); g.font = NUM(56); g.fillStyle = '#ff8d7c'; g.fillText('HOME', 128, 40); g.fillStyle = '#a9cbff'; g.fillText('GUEST', 384, 40); g.fillStyle = '#05080f'; g.fillRect(38, 74, 180, 132); g.fillRect(294, 74, 180, 132); g.font = NUM(124); g.fillStyle = '#ffc62b'; g.fillText(String(a).padStart(2, '0'), 128, 146); g.fillText(String(c).padStart(2, '0'), 384, 146); g.fillRect(246, 112, 20, 20); g.fillRect(246, 152, 20, 20); };
    const boardT = canvas(512, 224, g => drawBoard(g, 0, 0)), boardAt = s => mx(s * 10.5, -FL, -HD - 2.7, -0.12, -s * 0.12); let shown = '0,0';
    V.kit(k => { for (const s of [-1, 1]) k.at(boardAt(s), q => { q.add('matte', G.box(4, 1.95, 0.24, 0.08), mx(0, 1.75, 0), '#0b1736'); for (const x of [-1.4, 1.4]) q.add('metal', G.cyl(0.08, 0.08, 1, 10), mx(x, 0.45, 0), '#c9d0d8'); for (let i = 0; i < 9; i++) q.add('glow', G.ball(0.075, 8, 6), mx(-1.8 + i * 0.45, 2.78, 0.02), i % 2 ? '#ffffff' : '#ffd23f'); }); });
    const boardM = keep(new T.MeshBasicMaterial({ map: boardT, toneMapped: false })); for (const s of [-1, 1]) { const m = V.mesh(new T.PlaneGeometry(3.7, 1.62), boardM, { cast: false }); m.applyMatrix4(boardAt(s).multiply(mx(0, 1.75, 0.13))); m.receiveShadow = false; }

    // ── 球：兩頭尖的橄欖球，白色縫線 ──
    const bk = new V.Kit(3), pr = []; for (let i = 0; i <= 18; i++) { const u = (i / 18) * 2 - 1; pr.push([Math.max(0.001, 0.29 * (1 - Math.abs(u) ** 1.9) ** 0.8), u * 0.5]); }
    bk.add('gloss', G.lathe(pr, 28), mx(), '#9a4a1f'); for (const s of [-1, 1]) bk.add('matte', G.tor(0.222, 0.02, 8, 28), mx(0, s * 0.265, 0, HP, 0, 0, 1, 1, 2.2), '#ffffff'); bk.add('matte', G.box(0.035, 0.34, 0.04, 0.012), mx(0, 0, 0.292), '#ffffff'); for (let i = 0; i < 5; i++) bk.add('matte', G.box(0.17, 0.028, 0.04, 0.01), mx(0, -0.13 + i * 0.065, 0.292), '#ffffff');
    const ball = V.add(bk.build(V.M));

    // ── 裝備：頭盔（臉露出來，前面兩根護欄）和墊肩。同髮型同隊共用幾何 ──
    const HR = 0.335, hk = [1.12, 1.17, 1.11, 1.1, 1.1, 1.2, 1.09, 1.11, 1.16, 1.26], gear = new Map();
    const helmet = (k, t) => {
      const q = new V.Kit(2), g = G.ball(HR, 60, 42), p = g.attributes.position, c = t ? WHT : RED, c2 = t ? BLUE : WHT, m = t ? BLUE : '#e9edf2';
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = w.copy(v).normalize(), a = Math.atan2(n.x, n.z), h = U.lerp(-0.66, 0.42, U.smooth(1.3, 0.78, Math.abs(a))), s = U.lerp(0.88, k, U.smooth(h - 0.05, h + 0.05, n.y)); p.setXYZ(i, v.x * 1.05 * s, v.y * 0.96 * s, v.z * 0.99 * s); } g.computeVertexNormals();
      q.at(mx(0, 0.27, 0), e => {
        e.add('gloss', g, mx(), c); e.add('gloss', G.tor(HR * k, 0.02, 6, 30, 2.25).rotateZ(0.52).rotateY(-HP), mx(0, 0, 0, 0, 0, 0, 3, 0.965, 0.995), c2); /* 中間那條線 */
        for (const [y, r] of [[-0.17, 1.22], [-0.255, 1.13]]) e.add('gloss', G.tor(HR * r, 0.019, 6, 22, 2.3).rotateZ(HP - 1.15).rotateX(HP), mx(0, y, 0.02), m);
        for (const s of [-1, 1]) { e.add('gloss', G.cap(0.015, 0.09, 4, 8), mx(s * 0.1, -0.212, HR * 1.17 + 0.015, 0.3), m); e.add('gloss', G.cyl(0.05, 0.05, 0.03, 14), mx(s * HR * k * 1.04, -0.05, 0.02, 0, 0, HP), c2); }
      }); return q.build(V.M);
    };
    const pads = t => { const q = new V.Kit(2), c = t ? WHT : RED, c2 = t ? BLUE : WHT; for (const s of [-1, 1]) { q.add('gloss', G.ball(0.15, 18, 12), mx(s * 0.215, 0.2, 0, 0, 0, -s * 0.35, 1.12, 0.72, 1.08), c); q.add('gloss', G.tor(0.142, 0.016, 6, 22), mx(s * 0.228, 0.168, 0, HP, -s * 0.35, 0, 1.13, 1.08, 1), c2); } return q.build(V.M); };
    const wear = (a, h, t) => { const key = h + '|' + t; if (!gear.has(key)) gear.set(key, [helmet(Math.max(1.2, hk[h] + 0.06), t), pads(t)]); const [x, y] = gear.get(key); a.bones[2].add(x.clone()); a.bones[1].add(y.clone()); };
    const A = ps.map(p => V.actor(p)); A.forEach((a, i) => { a.g.scale.setScalar(SC); wear(a, (ps[i].look?.h ?? 0) % 10, ps[i].team); });

    // ── 工作人員：黑白條紋的裁判、拿標竿的老師、兩個拿彩球的啦啦隊 ──
    const strT = canvas(256, 32, g => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#15161a' : '#ffffff'; g.fillRect(i * 16, 0, 16, 32); } }), strM = keep(V.toy({ vertexColors: false, map: strT, roughness: 0.8, key: 'fbref' })), refs = [V.npc(4), V.npc(6)];
    for (const a of refs) { const m = new T.Mesh(G.lathe([[0.205, -0.15], [0.2, -0.02], [0.188, 0.08], [0.168, 0.17], [0.12, 0.245], [0.08, 0.268]], 30).scale(1, 1, 0.86), strM); m.castShadow = m.receiveShadow = true; a.bones[1].add(m); const k = new V.Kit(2); k.add('matte', new T.SphereGeometry(0.4, 24, 12, 0, TAU, 0, 1.35), mx(0, 0.3, -0.01, -0.08), '#17181d'); k.add('matte', G.cyl(0.27, 0.27, 0.03, 20), mx(0, 0.37, 0.27, 0.2, 0, 0, 1, 1, 0.9), '#17181d'); k.add('matte', G.ball(0.04), mx(0, 0.7, -0.01), '#ffffff'); a.bones[2].add(k.build(V.M)); a.g.scale.setScalar(SC); }
    const pk = new V.Kit(2); pk.add('gloss', G.cyl(0.045, 0.045, 2.7, 10), mx(0, 1.35, 0), '#ff7a1a'); pk.add('gloss', G.box(0.7, 0.7, 0.1, 0.05), mx(0, 2.75, 0), '#ff7a1a'); pk.add('matte', G.box(0.13, 0.46, 0.04, 0.01), mx(0.02, 2.75, 0.06), '#17181d'); pk.add('matte', G.box(0.18, 0.1, 0.04, 0.01), mx(-0.05, 2.9, 0.06, 0, 0, 0.6), '#17181d'); const pole = V.add(pk.build(V.M));
    const girls = [V.npc(2), V.npc(7)]; girls.forEach((a, i) => { a.g.scale.setScalar(SC); const k = new V.Kit(4 + i), c = i ? ['#2f66bd', '#ffffff'] : [RED, '#ffffff']; k.add('matte', G.puff(0.2, 2, 0.3, 3), mx(), c[0]); for (let j = 0; j < 26; j++) { const y = 1 - (2 * (j + 0.5)) / 26, g = j * 2.4, r = Math.sqrt(1 - y * y); Q.setFromUnitVectors(UP, v.set(Math.cos(g) * r, y, Math.sin(g) * r)); k.add('matte', G.cone(0.045, 0.24, 5), new T.Matrix4().compose(w.copy(v).multiplyScalar(0.23), Q, S.setScalar(1)), c[j % 2]); } const m = k.build(V.M), m2 = m.clone(); a.bones[5].add(m); a.bones[8].add(m2); });

    // ── 記號和特效用的小東西 ──
    const starM = keep(V.toy({ vertexColors: false, color: '#ffd23f', roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.9, key: 'dstar' })), stars = inst(new T.OctahedronGeometry(0.15, 0), starM, 64), foot = inst(flat(new T.RingGeometry(0.5, 0.62, 32)), mark({ opacity: 0.9 }), 16), arc = inst(flat(new T.RingGeometry(0.76, 0.98, 6, 1, 0, TAU / 9)), mark({ opacity: 1, toneMapped: false, polygonOffsetFactor: -10 }), 8), rings = inst(flat(new T.RingGeometry(0.86, 1, 40)), mark({ opacity: 0.95, toneMapped: false, polygonOffsetFactor: -10 }), 8), dot = inst(flat(new T.CircleGeometry(1, 32)), mark({ opacity: 0.35 }), 4), ALL = [stars, foot, arc, rings, dot];
    const arrow = V.mesh(new T.ConeGeometry(0.38, 0.62, 4).rotateX(Math.PI), keep(new T.MeshBasicMaterial({ color: '#ffd21f', toneMapped: false })), { cast: false }), arrow2 = V.mesh(new T.ConeGeometry(0.5, 0.8, 4).rotateX(Math.PI), keep(new T.MeshBasicMaterial({ color: '#7a2c00', side: T.BackSide })), { cast: false }), pool = V.mesh(flat(new T.CircleGeometry(1.35, 36)), mark({ color: '#ffe27a', opacity: 0.3, toneMapped: false, polygonOffsetFactor: -6 }), { cast: false }); for (const m of [arrow, arrow2, pool]) m.receiveShadow = false;

    // ── 姿勢 ──（Tg 的編號：骨頭編號 × 3 ＋ 0、1、2）
    const stance = a => { a.squat(0.85); a.Tg[3] += 0.3; a.Tg[6] -= 0.35; a.Tg[18] = -0.75; a.Tg[20] = 0; a.Tg[21] = -0.1; a.Tg[9] = -0.2; a.Tg[12] = -1.2; a.face = V.FACE.effort; }; // 三點式：蹲低、一手撐地
    const lie = (a, k = 1) => { a.fall(k, 1).r(0, 0.5 * k, 0, 0.08 * k); a.kk = 40; };
    const DANCE = [ // 達陣舞：甩手扭屁股、機器人、後空翻失敗（頭插在地上踢腿）、雞舞
      (a, t) => { const s = Math.sin(t * 13), c = Math.cos(t * 13); a.z().r(s * 0.12, -0.05 + Math.abs(c) * 0.06, 0, 0, 0, -s * 0.2).j(1, 0.05, 0, s * 0.3).j(2, 0, 0, -s * 0.12).j(3, -0.35 * c, 0, 0.35 + s * 1.05).j(6, 0.35 * c, 0, -0.35 + s * 1.05).j(9, -0.35, 0, 0.12 + s * 0.12).j(12, -0.35, 0, -0.12 + s * 0.12).j(10, 0.6).j(13, 0.6); a.kk = 45; a.face = V.FACE.happy; },
      (a, t) => { const k = Math.floor(t * 4) % 4, s = k % 2 ? 1 : -1; a.z().r(0, k % 2 ? -0.06 : 0, 0, 0, s * 0.45, 0).j(3, k < 2 ? -1.57 : 0, 0, k < 2 ? 0.1 : 1.45).j(4, k < 2 ? 0 : -1.57).j(6, k < 2 ? 0 : -1.57, 0, k < 2 ? -1.45 : -0.1).j(7, k < 2 ? -1.57 : 0).j(2, 0, -s * 0.7, 0).j(1, 0.1 * s).j(9, k === 1 ? -0.7 : 0).j(10, k === 1 ? 1 : 0).j(12, k === 3 ? -0.7 : 0).j(13, k === 3 ? 1 : 0); a.kk = 70; a.face = V.FACE.focus; },
      (a, t) => { const u = t % 2.3; if (u < 0.25) { a.squat(1); a.kk = 40; a.face = V.FACE.effort; return; } const f = U.sat((u - 0.25) / 0.32), top = u > 1.75 ? U.sat((u - 1.75) / 0.25) : 0, r = -Math.PI * f - top * 1.5, hop = Math.sin(f * Math.PI) * 0.7, c = U.lerp(0.62, 0.75, f), kick = f >= 1 ? Math.sin(t * 24) : 0; a.z().r(0, c - c * Math.cos(r) + hop - 0.12 * f - top * 0.55, -c * Math.sin(r) + top * 0.2, r).j(3, -0.3, 0, 1.5).j(6, -0.3, 0, -1.5).j(9, -0.35 + kick * 0.75).j(12, -0.35 - kick * 0.75).j(10, 0.7 - kick * 0.5).j(13, 0.7 + kick * 0.5); a.kk = 60; a.face = f < 1 ? V.FACE.shock : V.FACE.dizzy; },
      (a, t) => { const s = Math.sin(t * 16), b = Math.abs(Math.sin(t * 8)); a.z().r(0, -0.12 * b, 0, 0.12, Math.sin(t * 4) * 0.5).j(3, 0.25, 0, 0.75 + s * 0.45).j(6, 0.25, 0, -0.75 - s * 0.45).j(4, -2.3).j(7, -2.3).j(1, 0.3).j(2, -0.35 + s * 0.3).j(9, -0.8 * b, 0, 0.3).j(12, -0.8 * b, 0, -0.3).j(10, 1.3 * b).j(13, 1.3 * b); a.kk = 45; a.face = V.FACE.happy; },
    ];
    // 人堆：一層一層疊，頭都朝外，最上面那個手腳亂揮
    const LAY = m => (m <= 3 ? [1, 1, 1] : m === 4 ? [2, 1, 1] : m === 5 ? [2, 2, 1] : m === 6 ? [3, 2, 1] : m === 7 ? [3, 2, 1, 1] : m === 8 ? [3, 3, 1, 1] : [m - 6, 3, 2, 1]), slots = new Map();
    const stack = (m, k) => { const key = m * 20 + k; if (!slots.has(key)) { let L = 0, j = k; const l = LAY(m); while (j >= l[L]) j -= l[L++]; slots.set(key, { y: L * 0.72, a: (L % 2 ? -1 : 1) * (HP + 0.25) + L * 0.12 + (j / l[L]) * TAU + (j % 2) * 0.3, r: l[L] > 1 ? -0.22 : -0.62, top: k === m - 1 }); } return slots.get(key); };

    const ph = ps.map(() => 0), vv = ps.map(() => ({ x: 0, z: 0, m: 0, k: 0, t: 0, on: false })); let seen = -1, clock = 0, cx = 0, half = 14.7, cz = 0, tilt = FAR, cheer = 0, rx = 0, siren = 0, boom = 0, who = -1; V.light(0, 0, HW + 3);
    const lift = ps.map(p => { const t = team[p.team]; return t.length >= 3 ? t.indexOf(p) : 9; }), spot = (p, win) => { const j = team[p.team].indexOf(p), n = team[p.team].length, s = p.team ? 1 : -1; if (!win) return n < 5 ? [s * (1.5 + j * 1.5), 2] : [s * (1.7 + (j % 4) * 1.55 + (j > 3 ? 0.75 : 0)), 2.1 - (j >> 2) * 1.9]; if (n < 3) return [s * (1.8 + j * 1.9), 2]; if (j < 3) return [s * (3.1 + [0, -0.72, 0.72][j]), 2]; return n <= 4 ? [s * 5.6, 1.9] : [s * (1.7 + (j - 3) * 1.5), -0.1]; };
    const fxs = e => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, e.y, e.z, w), t = e.i >= 0 ? ps[e.i].team : -1, c = t < 0 ? '#ffffff' : t ? '#8fc1ff' : '#ff8375', x = q.x, y = q.y, z = q.z;
      if (e.k === 'tack') { V.fx.pop(x, y + 0.6, z, '#ffd23f', 26, { v: 6, s: 0.12, up: 2 }); V.fx.pop(x, y, z, '#ffffff', 14, { v: 4.5, s: 0.09 }); V.fx.dust(x, 0.2, z, 16, { v: 3.4, s: 0.28, c: '#d9ead2' }); V.fx.ring(x, z, '#ffffff', 3, 0.2, 0.45); V.dir.shake(0.18 + Math.min(8, e.o) * 0.035); cheer = Math.max(cheer, 0.8); }
      else if (e.k === 'knock') { V.fx.pop(x, y, z, c, 12, { v: 4, s: 0.08 }); V.fx.dust(x, 0.2, z, 8, { v: 2 }); V.dir.shake(0.1); } else if (e.k === 'dive' || e.k === 'miss') V.fx.dust(x, 0.2, z, 6, { v: 1.8, c: '#bfe3b4' }); else if (e.k === 'rush') { V.fx.dust(x, 0.2, z, 10, { v: 2.4 }); V.fx.ring(x, z, '#ffd23f', 1.7, 0.2, 0.35); }
      else if (e.k === 'bounce') { if (e.o > 2) V.fx.dust(x, 0.2, z, 5, { v: 1.4, s: 0.16, c: '#d9ead2' }); } else if (e.k === 'pass') V.fx.pop(x, y + 0.6, z, '#ffffff', 8, { v: 2.5 }); else if (e.k === 'got' || e.k === 'grab') { V.fx.pop(x, y + 0.4, z, c, 12, { v: 3.4 }); V.fx.ring(x, z, '#ffd23f', 1.6, 0.2, 0.35); }
      else if (e.k === 'pick') { V.fx.pop(x, y + 0.8, z, '#ffd23f', 26, { v: 5, s: 0.1 }); V.fx.ring(x, z, '#ffd23f', 2.8, 0.2, 0.5); V.dir.shake(0.25); cheer = 1.2; } else if (e.k === 'land') { V.fx.dust(x, 0.2, z, 14, { v: 3, s: 0.24 }); V.fx.ring(x, z, '#ffffff', 2.4, 0.2, 0.5); V.dir.shake(0.25); }
      else if (e.k === 'td') { V.stage.flash(0.3, t ? [0.85, 0.93, 1] : [1, 0.9, 0.8]); V.dir.shake(0.55); V.fx.confetti(x, 4.2, z, 130, 7, { up: 3, c: t ? ['#ffffff', '#5b8fd6', '#cfe3ff', '#ffd23f'] : ['#e33b2e', '#ff8375', '#ffffff', '#ffd23f'] }); for (const s of [-1, 1]) V.fx.pop(x, 2, z + s * 2, '#ffd23f', 26, { v: 7, up: 4, s: 0.12 }); cheer = siren = JOY; boom = 0; }
      else if (e.k === 'final') { V.stage.flash(0.2, [1, 0.9, 0.5]); cheer = 1.5; } else if (e.k === 'kick') V.fx.ring(x, z, '#ffffff', 2, 0.2, 0.5);
    };
    const toRoot = p => V.root.worldToLocal(p); // 世界座標 → 球場座標

    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, b = st.b, cel = live ? st.cel : null, tc = cel ? JOY - cel.t : 0; clock += dt; cheer = Math.max(0, cheer - dt); siren = Math.max(0, siren - dt); for (const m of ALL) m.count = 0; Q.identity(); if (dt && live) for (const e of st.ev) if (e.id > seen) { seen = e.id; fxs(e); }
        if (cel && dt && (boom -= dt) <= 0) { boom = 0.45; const s = cel.tm ? -1 : 1, q = V.w(cel.x - s * (1 + Math.random() * 5), 0, -HD - 3.5 - Math.random() * 3, w); V.fx.firework(q.x, 6 + Math.random() * 3, q.z, cel.tm ? '#6fa8ff' : '#ff5a45', '#ffd23f'); }
        const key = st.pts.map(x => Math.min(99, x)).join(); if (key !== shown) { shown = key; drawBoard(boardT.userData.g, ...key.split(',')); boardT.needsUpdate = true; }
        let carrier = -1; const won = res && info.win === 1 ? 1 : 0;

        for (const o of vv) o.on = false; if (live) for (const o of st.piles) o.m.forEach((i, k) => { const q = vv[i]; q.on = true; q.x = o.x; q.z = o.z; q.m = o.m.length; q.k = k; q.t = o.t; });
        ps.forEach((p, i) => {
          const a = A[i], sp = live ? Math.hypot(st.vx[i], st.vz[i]) : 0, mine = live && has(i), pl = vv[i]; let y = 0.03, h = st.h[i], x = st.x[i], z = st.z[i]; a.update(dt); ph[i] += sp * dt * 3; a.g.scale.setScalar(SC);
          if (res) {
            const win = info.win < 0 || info.win === p.team, [X, Zz] = spot(p, win); a.at(X, 0.03, Zz, 0); if (!win) { a.slump(); a.Tg[6] = 0.08; a.Tg[3] = 0.25; a.face = V.FACE.sad; /* 頭不要垂太低，不然頭盔會把哭臉蓋住 */ }
            else if (lift[i] === 0) { a.at(X, 0.03 + 0.47 * SC + Math.abs(Math.sin(clock * 7)) * 0.12, Zz - 0.1, 0); a.cheer(7).j(9, -1.2, 0, 0.1).j(12, -1.2, 0, -0.1).j(10, 1.1).j(13, 1.1); a.face = V.FACE.happy; } // 贏的隊把一個人抬到肩膀上
            else if (lift[i] < 3) { const s = (lift[i] === 1 ? 1 : -1) * (p.team ? 1 : -1), g = 0.9 + Math.sin(clock * 14) * 0.2; a.z().r(0, -0.03 + Math.abs(Math.sin(clock * 7)) * 0.05, 0).j(1, 0.05).j(3, -0.2, 0, s > 0 ? 2.5 : g).j(6, -0.2, 0, s > 0 ? -g : -2.5).j(9, -0.25, 0, 0.12).j(12, -0.25, 0, -0.12).j(10, 0.5).j(13, 0.5); a.kk = 24; a.face = V.FACE.happy; }
            else { DANCE[[0, 3, 1][i % 3]](a, clock + i * 0.4); a.face = V.FACE.happy; } a.apply(dt); return;
          }
          if (rest) { a.at(x, 0.03, z, h * 0.62); stance(a); a.apply(dt); put(foot, x, 0.05, z, 1.1, TC[p.team]); return; }
          if (cel) { // 慶祝：達陣的人先砸球再跳舞，隊友跑過來一起跳，對手垂頭
            if (p.team !== cel.tm) { if (sp > 0.8) a.run(ph[i], 0.45, 0.3); else { a.slump(); a.Tg[6] = 0.08; a.Tg[3] = 0.25; } a.face = V.FACE.sad; /* 頭不要垂太低，不然頭盔會把哭臉蓋住 */ }
            else if (i === cel.i && tc < 0.55) { const u = tc < 0.36 ? 0 : 1; a.z().r(0, u ? -0.12 : 0.12 + Math.sin(U.sat(tc / 0.36) * Math.PI) * 0.35, 0, u ? 0.35 : -0.15).j(3, u ? -0.7 : -2.9, 0, 0.12).j(6, u ? -0.7 : -2.9, 0, -0.12).j(9, u ? -0.6 : -0.2).j(12, u ? -0.6 : 0.2).j(10, u ? 0.9 : 0.4).j(13, u ? 0.9 : 0.4).j(1, u ? 0.35 : -0.15); a.kk = 55; a.face = V.FACE.effort; h = U.angDamp(h, 0, 14, tc); }
            else if (sp > 0.8) { a.run(ph[i], 0.9, 0.05); a.Tg[9] = -0.2; a.Tg[11] = 2.7; a.Tg[18] = -0.2; a.Tg[20] = -2.7; a.face = V.FACE.happy; } else { DANCE[st.dn[i]](a, i === cel.i ? tc - 0.55 : tc + i * 0.13); if (i === cel.i) h = 0; }
          } else if (pl.on) { // 人堆：飛撲上去疊成一堆
            const s = stack(pl.m, pl.k), u = U.sat((pl.t - pl.k * 0.035) / 0.16), o = U.sat((PILE - pl.t) / 0.14), k = u * (pl.k ? o : 1), f = clock * (s.top ? 26 : 17) + pl.k * 1.7, g = s.top ? 1 : 0.35; x = U.lerp(x, U.clamp(pl.x, -HW + 1.6, HW - 1.6) + Math.sin(s.a) * s.r * SC, k); z = U.lerp(z, U.clamp(pl.z, -HD + 1.4, HD - 1.4) + Math.cos(s.a) * s.r * SC, k); y += s.y * k + (u < 1 ? Math.sin(u * Math.PI) * 0.9 : 0) + Math.sin(clock * 30 + pl.k * 2) * 0.02; h = U.angDamp(h, s.a, 20, pl.t); lie(a);
            a.j(3, Math.sin(f) * 0.9 * g, 0, 0.5 * g).j(6, -Math.sin(f) * 0.9 * g, 0, -0.5 * g).j(9, Math.sin(f) * 0.8 * g).j(12, -Math.sin(f) * 0.8 * g).j(10, 0.6 * g + Math.cos(f) * 0.6 * g).j(13, 0.6 * g - Math.cos(f) * 0.6 * g); a.face = pl.k === 0 ? V.FACE.dizzy : s.top ? V.FACE.happy : pl.k % 2 ? V.FACE.shock : V.FACE.effort;
          } else if (st.down[i] > 0) { // 被撞倒：彈起來、仰天躺著；被擒抱的人堆散掉之後還在地上趴一下
            const D = pl.m && pl.k === 0 && DOWN - st.down[i] > PILE - 0.05 && st.down[i] < 0.25 && st.inv[i] - st.down[i] < 0.7 ? 1 : 0; if (D) { const s = stack(pl.m, 0), k = U.sat(st.down[i] / 0.16); x = U.lerp(x, U.clamp(pl.x, -HW + 1.6, HW - 1.6) + Math.sin(s.a) * s.r * SC, k); z = U.lerp(z, U.clamp(pl.z, -HD + 1.4, HD - 1.4) + Math.cos(s.a) * s.r * SC, k); h = s.a; lie(a, k); a.face = V.FACE.dizzy; }
            else { const u = KNOCK - st.down[i], k = st.down[i] < 0.22 ? st.down[i] / 0.22 : U.sat(u / 0.14); if (u < 0.34) y += Math.sin((u / 0.34) * Math.PI) * 0.9; a.fall(k, -1).r(0, 0.41 * k, 0, 0.1 * k); a.kk = 36; x += Math.sin(h) * k; z += Math.cos(h) * k; a.face = u < 0.25 ? V.FACE.shock : V.FACE.dizzy; }
          } else if (st.dv[i] > 0 || st.pr[i] > 0) { // 撲、衝：整個人水平飛出去，落地趴著
            const s = st.dv[i] > 0, u = s ? 1 - st.dv[i] / game.DV : 1, k = s ? 1 : U.sat(st.pr[i] / 0.2), rush = st.dk[i] === 2; if (s) y += 0.45 + Math.sin(u * Math.PI) * 0.35; lie(a, k); if (s) { a.Tg[6] = -1.05; a.Tg[30] = a.Tg[39] = 0.1; } else if (!rush) a.j(9, Math.sin(clock * 20) * 0.15); a.kk = 50; x -= Math.sin(h) * 0.6 * k; z -= Math.cos(h) * 0.6 * k; a.face = s ? V.FACE.effort : rush ? V.FACE.happy : V.FACE.dizzy;
            if (dt && s) { const g = V.w(x, 0.4, z, w); V.fx.pop(g.x, g.y, g.z, rush ? '#ffd23f' : '#ffffff', rush ? 3 : 1, { v: 1.6, g: 1, s: 0.09 }); }
          } else if (st.jp[i] > 0) { const u = 1 - st.jp[i] / JP; y += Math.sin(u * Math.PI) * 1.05; a.jump(0.9); a.Tg[9] = a.Tg[18] = -2.9; a.Tg[11] = 0.15; a.Tg[20] = -0.15; a.Tg[12] = a.Tg[21] = -0.15; a.Tg[6] = -0.45; a.face = V.FACE.effort; }
          else if (sp > 0.5) { // 跑。抱著球：一手往前伸，推開擋路的人；快追到了：兩手往前抓
            a.run(ph[i], U.sat(sp / 4.8) * 0.8 + 0.2, st.ret > 0 ? 0.1 : 0.26); if (mine) { a.Tg[9] = -1.55 + Math.sin(ph[i]) * 0.12; a.Tg[11] = 0.12; a.Tg[12] = -0.08; } else if (b.s === 1 && ps[b.by].team !== p.team && Math.hypot(b.x - x, b.z - z) < 3.5) { a.Tg[9] = a.Tg[18] = -1.7; a.Tg[12] = a.Tg[21] = -0.3; } a.face = mine ? V.FACE.focus : V.FACE.effort;
          } else { a.idle(0.4); a.face = V.FACE.focus; if (mine) { a.Tg[9] = -1.4; a.Tg[12] = -0.1; } }
          a.at(U.clamp(x, -HW + 0.3, HW - 0.3), y, U.clamp(z, -HD + 0.3, HD - 0.3), h); a.apply(dt); put(foot, st.x[i], 0.05, st.z[i], 1.1, TC[p.team]);
          if (mine) { carrier = i; a.g.updateMatrixWorld(true); const lay = st.dv[i] > 0 || st.pr[i] > 0; w.set(lay ? 0 : -0.25, lay ? 0.42 : 0.02, 0.12); a.bones[1].localToWorld(w); a.grab(-1, w); a.bones[1].getWorldQuaternion(Q2); ball.quaternion.copy(Q2).multiply(Q.setFromEuler(E.set(lay ? 0 : 1.15, 0, 0))); Q.identity(); ball.position.copy(toRoot(w)); ball.scale.setScalar(0.88); }
          if (st.down[i] > 0) { a.bones[2].getWorldPosition(w); toRoot(w); for (let k = 0; k < 3; k++) { const g = clock * 6 + (k / 3) * TAU; Q.setFromEuler(E.set(0, g * 2, 0)); put(stars, w.x + Math.cos(g) * 0.6, w.y + 0.75 + Math.sin(g * 2) * 0.05, w.z + Math.sin(g) * 0.6, 1); Q.identity(); } }
        });

        // ── 球 ──
        if (rest) { ball.scale.setScalar(1.5); ball.position.set(0, 0.78, 0); ball.rotation.set(0, 0.5, 0.12); }
        else if (res) { const c = team[won][0]; A[c.i].bones[2].getWorldPosition(w); toRoot(w); ball.scale.setScalar(1); if (lift[c.i] === 0) { ball.position.set(w.x, w.y + 1.4, w.z + 0.05); ball.rotation.set(0, clock * 2, HP); } else { ball.position.set(0, 0.3, 2.6); ball.rotation.set(0.3, 0.4, HP); } }
        else if (carrier < 0) {
          ball.scale.setScalar(1.12); ball.position.set(b.x, b.y + 0.08, b.z); const s = Math.hypot(b.vx, b.vy, b.vz);
          if (b.s === 4 && b.t < 0.4) { A[b.by].bones[2].getWorldPosition(w); toRoot(w); ball.position.set(w.x, w.y + 0.95, w.z + 0.1); ball.rotation.set(0, 0, HP); }
          else if (b.s === 2) { const u = U.sat(b.t / b.T); AX.set((b.tx - b.x0) / b.T, ((1 - 2 * u) * 3.6 * (2 + b.T)) / b.T, (b.tz - b.z0) / b.T).normalize(); ball.quaternion.setFromUnitVectors(UP, AX).multiply(Q.setFromAxisAngle(UP, clock * 26)); Q.identity(); } // 傳球：螺旋轉
          else if (dt) { const k = b.s === 3 ? 7 : b.y > 0.24 ? 9 + s * 0.8 : s * 1.5; AX.set(Math.sin(b.n * 2.4), 0.25, Math.cos(b.n * 2.4)).normalize(); ball.quaternion.premultiply(Q2.setFromAxisAngle(AX, k * dt)); } // 亂彈：每彈一次換一個方向亂翻
          if (b.s === 2 || b.s === 3) { const u = U.sat(b.t / b.T), c = b.s === 3 ? '#ffffff' : ps[b.fr].team ? '#a9cbff' : '#ff8375', r = b.s === 3 ? 0.9 : 1.3; put(dot, b.tx, 0.05, b.tz, r * (0.4 + 0.6 * u), '#0c2414'); put(rings, b.tx, 0.06, b.tz, r, c); put(rings, b.tx, 0.062, b.tz, r + 2.4 * (1 - u), '#ffd23f'); } // 落點預告：外圈縮到底，球就到
          else if (b.s === 0) { for (let k = 0; k < 6; k++) { Q.setFromAxisAngle(UP, clock * 2.5 + (k / 6) * TAU); put(arc, b.x, 0.06, b.z, 0.8, '#ffffff'); } Q.identity(); }
          if (dt && (b.s === 2 || b.s === 3 || (b.s === 0 && b.t < 1.1))) { const g = V.w(ball.position.x, ball.position.y, ball.position.z, w); V.fx.pop(g.x, g.y, g.z, b.s === 0 ? '#ffd23f' : '#ffffff', b.s === 0 ? 3 : 1, { v: 0.7, up: 0.2, g: 0.5, s: 0.1 }); }
        }
        // 抱球的人：頭上大箭頭、腳下一圈光
        who = carrier < 0 && cel ? cel.i : carrier; const on = who >= 0; /* 慶祝的時候箭頭留在達陣的人頭上 */ arrow.visible = arrow2.visible = pool.visible = on; if (on) { A[who].bones[2].getWorldPosition(w); toRoot(w); arrow.position.set(w.x, w.y + 1.32 + Math.abs(Math.sin(clock * 6)) * 0.22, w.z); arrow2.position.copy(arrow.position); arrow.rotation.y = arrow2.rotation.y = clock * 3; pool.position.set(st.x[who], 0.05, st.z[who]); for (let k = 0; k < 6; k++) { Q.setFromAxisAngle(UP, -clock * 3 + (k / 6) * TAU); put(arc, st.x[who], 0.06, st.z[who], 1.18, '#ffd21f'); } Q.identity(); }

        // ── 工作人員 ── 裁判跟著球走，達陣就舉起雙手
        const up = live && siren > 0, gap = live ? U.clamp(b.x, -HW + 2, HW - 2) - rx : 0; rx = live ? U.damp(rx, rx + gap, 1.6, dt) : 0;
        { const a = refs[0], run = !up && Math.abs(gap) > 0.6; a.update(dt); a.at(rx, 0.03, -HD - 0.55, run ? Math.sign(gap) * 1.1 : 0); if (up) { a.z().j(3, -3.0, 0, 0.06).j(6, -3.0, 0, -0.06).j(2, -0.1).r(0, Math.abs(Math.sin(clock * 9)) * 0.06, 0); a.kk = 34; a.face = V.FACE.happy; } else if (run) { a.run(clock * 9, 0.6, 0.1); a.face = V.FACE.focus; } else { a.idle(); a.face = V.FACE.focus; } a.apply(dt); }
        { const a = refs[1]; a.update(dt); a.at(-13.4, 0.02 - FL, -HD - 1.6, 0.3); a.idle(0.6); a.face = up ? V.FACE.happy : V.FACE.idle; a.apply(dt); a.g.updateMatrixWorld(true); pole.position.set(-13.8, -FL, -HD - 1.15); a.grab(-1, V.w(-13.8, 1.1, -HD - 1.15, w)); }
        girls.forEach((a, i) => { a.update(dt); a.at(i ? 7.5 : -7.5, 0.02 - FL, -HD - 1.2, 0); if (cheer > 0 || res) a.cheer(9); else { const s = Math.sin(clock * 6 + i * 2); a.idle(0.3).j(3, -1.2 - s * 0.6, 0, 0.4).j(6, -1.2 + s * 0.6, 0, -0.4).j(4, -0.6).j(7, -0.6).r(0, Math.abs(s) * 0.05, 0); } a.face = V.FACE.happy; a.apply(dt); });
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }

        // ── 鏡頭 ── 平常框住所有人和球；達陣慶祝時壓低、往達陣區推近，但真人一定留在畫面裡
        if (live) {
          let lo = 99, hi = -99, zf = -9, zb = 9; const see = (x, z, m) => { const q = cx + (x - cx) / (1 - 0.028 * U.clamp(z, -7, 7)); lo = Math.min(lo, q - m); hi = Math.max(hi, q + m); zf = Math.max(zf, z); zb = Math.min(zb, z); }; /* 靠近觀眾那一側畫面比較窄，要多算一點 */
          if (cel) ps.forEach((p, i) => { if (i === cel.i) see(cel.x, cel.z, 3.4); else if (!p.bot) see(st.x[i], st.z[i], 1); }); else { ps.forEach((p, i) => see(st.x[i], st.z[i] + 0.6, 0.4)); if (b.s === 2 || b.s === 3) see(b.tx, b.tz, 1); else see(b.x, b.z, 0.6); }
          const mn = cel ? 6.8 : Math.max(N <= 2 ? 7.8 : N <= 4 ? 8.8 : 9.8, (zf - zb + 3.4) / 1.2), /* 前後散得越開就拉得越遠；全部擠在遠端就把畫面往上帶，頭上的名字才不會躲到計分板後面 */ h = U.clamp((hi - lo) / 2 + (cel ? 1.6 : 2.4), mn, 15), c = U.clamp((lo + hi) / 2, -(16 - h), 16 - h);
          half = U.damp(half, h, cel ? 3 : h > half ? 2.8 : 0.9, dt); cx = U.damp(cx, U.clamp(c, -(16.2 - half), 16.2 - half), cel ? 3.4 : 2.4, dt); cz = U.damp(cz, cel ? U.clamp(zf - 1.6, -3, 3) : U.clamp((zf + zb) / 2 - 0.4, -(15 - half) * 0.55, (15 - half) * 0.55), 2.6, dt); tilt = U.damp(tilt, cel ? LOW : FAR, 3, dt);
        } else { half = N <= 4 ? 8.6 : 10.6; cx = 0; cz = rest && N <= 4 ? -2.4 : 0; tilt = rest ? 0.58 : FAR; }
        V.world.excite = rest ? 0.15 : res ? 0.9 : cheer > 0 ? 1 : game.final() ? 0.85 : 0.5;
      },
      cam(st, mode) {
        if (mode === 'result') { const m = Math.max(team[0].length, team[1].length), d = m > 4 ? 16 : m > 2 ? 14.6 : 10; V.lens(d, 14, 0.15); return V.shot([0, m > 4 ? 5.2 : 4, 1.8 + d], [0, m > 2 ? 2.1 : 1.6, 1.2], 38); }
        const d = half / 0.5436 + 2.6; V.lens(d, 30, 0.05); return { ...V.shot([cx, d * Math.sin(tilt), 0.2 + cz + d * Math.cos(tilt)], [cx, 0.3 + (FAR - tilt) * 2.4, 0.2 + cz], 34), k: 6 };
      },
      names: true, nameUp: p => (p.i === who && arrow.visible ? 0.72 : 0.08), end() { for (const j of junk) j.dispose(); },
    };
  },
};
