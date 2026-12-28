// 騎馬打仗：運動會的經典。騎在同學肩膀上，搶對手頭上的紅白帽，帶回自己的基地才算分。
// 街機邏輯：貪心有風險——帽子疊越高越值錢，也越慢、越容易被搶，疊到四頂以上被搶會整疊噴光；最後 15 秒天上掉下校長的金帽子，落後的隊還能翻盤。
// 搖桿項目：左手推搖桿跑，A 鍵搶（兩公尺內自動轉向最近的對手），B 鍵低頭閃（閃對時機，對方會撲空踉蹌）。
const SECS = 60, SPD = 4.8, HEAVY = 0.06, SLOWEST = 0.55, GOLDK = 0.75, R = 0.62;           // 秒數、跑速、每多一頂慢多少、最慢剩幾成、戴金帽子再剩幾成、一組人馬的半徑
const REACH = 1.5, AIM = 2, GRAB = 0.22, GRABCD = 0.8, MISSCD = 1.2, FAN = 1.15;                            // 搶：伸手距離、自動轉向距離、有效秒數、冷卻、搶空的冷卻（還會慢半拍，亂按就吃虧）、左右各幾弧度內搶得到
const DUCK = 0.4, DUCKCD = 1.1, TRIP = 0.7, INV = 1.2, SPRAY = 4;                             // 閃：低頭秒數、冷卻；撲空踉蹌幾秒；被搶後幾秒內不會再被搶；疊到幾頂被搶會噴帽
const NEWHAT = 2.5, TOSS = 0.7, STAY = 3.5, FINAL = 15, FALL = 1.7, GOLDPT = 5, PICK = 0.85;  // 沒帽子幾秒後補一頂、老師丟帽子飛多久、在基地賴著幾秒會被趕、金帽子剩幾秒時落地、掉多久、值幾分、撿帽子距離
const RUN = 1.5, RUNK = 1.28, STUNG = 1.4, HUG = 0.5;                                                      // 搶到之後：幾秒內搶不回來、同時跑多快；被搶的人幾秒後才能再伸手；貼著對手幾秒會自動伸手
const WIND = 0.09, WINDMAX = 0.2;                                                             // 落後有風：每人平均落後一頂快多少、最多快多少

export default {
  id: 'cavalry', name: '騎馬打仗', tag: '搶帽子存回家', mode: 'stick', btn: ['搶', '閃'], even: true, secs: SECS, time: 'noon', at: '12:40', place: { x: 0, z: 0.5, ry: 0 }, replay: false, open: true, lift: -0.2, liftIn: -0.3,
  how: '搶對手頭上的帽子，帶回基地才算分。藍鍵低頭閃',
  awards: [['搶帽大王', 'cvGrab', 6, n => `搶帽子成功 ${n} 次`], ['金庫管理員獎', 'cvBank', 8, n => `存了 ${n} 頂帽子回基地`], ['光頭獎', 'cvLost', 6, n => `帽子被搶走 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), sg = p => (p.team ? 1 : -1);
    const HW = N <= 4 ? 8 : N <= 6 ? 9.5 : 11, HD = N <= 4 ? 4.6 : N <= 6 ? 5.3 : 6, BASE = N <= 4 ? 2.3 : 2.7; // 人少的時候場地縮小，才追得到人、畫面也不會空
    const row = p => team[p.team].indexOf(p), col = p => row(p) >> 2, inRow = p => Math.min(4, n[p.team] - col(p) * 4);
    const x0 = p => sg(p) * (HW - BASE - 1.1 - (KN > 4 ? (1 - col(p)) * 2.3 : 0)), z0 = p => ((row(p) % 4) - (inRow(p) - 1) / 2) * (HD * 2 - 2) / 4 + (col(p) ? 0.7 : 0);
    // 選手：own 自己那一頂還在不在、hs 搶來的帽子（由下往上，0 紅 1 白）、gr 伸手中、gcd 搶的冷卻、slow 搶空後慢半拍、duck 低頭中、dcd 閃的冷卻、trip 踉蹌、inv 不會再被搶、ouch 剛被搶（摸頭）、
    //       dump 正在倒帽子、joy 剛搶到、nh 幾秒後拿到新帽子（-1 不用）、stay 在基地裡待了幾秒、kick 被老師推出去
    // g 地上的帽子；gold 校長的帽子：s 0 還沒、1 掉下來中、2 在地上、3 有人戴、4 存掉了；box 兩隊箱子裡的帽子；ev 畫面要放特效的事件
    const st = {
      t: 0, end: false, pts: [0, 0], box: [[], []], x: ps.map(x0), z: ps.map(z0), vx: Z(), vz: Z(), h: ps.map(p => -sg(p) * 1.57), own: Z(1), hs: ps.map(() => []),
      slow: Z(), gr: Z(), gcd: Z(), duck: Z(), dcd: Z(), trip: Z(), inv: Z(), ouch: Z(), dump: Z(), joy: Z(), nh: Z(-1), stay: Z(), kick: Z(), g: [], gold: { s: 0, t: 0, x: 0, z: 0, by: -1 }, ev: [],
    };
    const cnt = Z(), hug = Z(), wins = [0, 0], pend = []; const run = N <= 2 ? 1.2 : RUN, EVERY = N <= 2 ? 2.9 : N <= 4 ? 3 : 2.6; let nextY = 1.5, eid = 0, gid = 0, head = null, lead = -1;
    const log = { stolen: 0, bank: 0, all: 0, late: 0, flips: 0, top: 0, grab: 0, miss: 0, whiff: 0, spray: 0, gold: 0, kick: 0, pick: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, i, j = -1, m = 0, c = []) => { st.ev.push({ id: ++eid, k, i, j, m, c }); if (st.ev.length > 40) st.ev.shift(); };
    const num = i => st.own[i] + st.hs[i].length, hasGold = i => st.gold.s === 3 && st.gold.by === i, load = i => st.hs[i].length + (hasGold(i) ? GOLDPT : 0);
    const far = (t, x, z) => Math.hypot(x - (t ? HW : -HW), z), home = i => far(ps[i].team, st.x[i], st.z[i]) < BASE, val = t => (st.pts[t] * KN) / n[1 - t];
    const speed = i => { const t = ps[i].team, d = val(1 - t) - val(t); return SPD * Math.max(SLOWEST, 1 - HEAVY * Math.max(0, num(i) - 1)) * (hasGold(i) ? GOLDK : 1) * (st.joy[i] > 0 ? RUNK : 1) * (1 + K.clamp((d / KN) * WIND, 0, N <= 2 ? 0.4 : WINDMAX)); };
    const can = (i, j) => ps[i].team !== ps[j].team && st.inv[j] <= 0 && !home(j) && (num(j) > 0 || hasGold(j)); // 搶不搶得到：自己的基地裡是安全的
    const near = (i, r, fan) => { let best = -1, bd = r; for (const q of team[1 - ps[i].team]) { const j = q.i; if (!can(i, j)) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d < bd && (!fan || d < 0.7 || Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - st.h[i]), Math.cos(Math.atan2(dx, dz) - st.h[i]))) < fan)) { bd = d; best = j; } } return best; };

    const whiff = (i, j) => { // 對方剛好低頭：撲空，踉蹌
      const p = ps[i], q = ps[j]; st.gr[i] = 0; st.trip[i] = TRIP; st.vx[i] = Math.sin(st.h[i]) * 5; st.vz[i] = Math.cos(st.h[i]) * 5; st.gcd[j] = 0; log.whiff++; ev('whiff', i, j);
      env.pop(p, '撲空', 'bad'); env.fx(p, 'bad', '撲空了！'); env.fx(q, 'good', '閃過！換你搶'); env.sfx('boing'); env.pads();
    };
    const steal = (i, j) => { // i 搶走 j 頭上的帽子
      const p = ps[i], q = ps[j], m = num(j), all = [...(st.own[j] ? [q.team] : []), ...st.hs[j]], big = m >= SPRAY, take = big ? 2 : Math.ceil(m / 2), mine = all.splice(all.length - take, take), dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz) || 1;
      if (big) { all.forEach((c, k) => { const a = (k / all.length) * 6.283 + rng() * 0.9, v = 2.4 + rng() * 3.4; st.g.push({ id: ++gid, c, x: st.x[j], y: 2.2 + k * 0.18, z: st.z[j], vx: Math.cos(a) * v, vy: 7 + rng() * 3.5, vz: Math.sin(a) * v, w: 0.75, a: rng() * 6.283 }); }); st.own[j] = 0; st.hs[j] = []; log.spray++; log.stolen += all.filter(c => c < 2).length; }
      else { st.own[j] = all.length ? st.own[j] : 0; st.hs[j] = all.slice(st.own[j]); }
      st.hs[i].push(...mine); const au = hasGold(j); if (au) { st.gold.by = i; }
      st.gr[i] = 0; st.gr[j] = 0; st.joy[i] = run; st.inv[i] = Math.max(st.inv[i], run); st.inv[j] = INV; st.gcd[j] = STUNG; st.ouch[j] = 0.8; st.vx[j] = (dx / d) * 5; st.vz[j] = (dz / d) * 5; if (num(j) === 0 && st.nh[j] < 0) st.nh[j] = NEWHAT;
      wins[p.team]++; log.grab++; log.stolen += mine.filter(c => c < 2).length; log.top = Math.max(log.top, num(i)); ev(big ? 'spray' : 'steal', i, j, take, mine); env.note(p, 'cvGrab'); env.note(q, 'cvLost');
      if (au || big || take > 1 || N <= 8) env.pop(p, au ? '金帽子！' : `搶到 ${take} 頂`, au ? 'big' : 'good'); if (big) env.pop(q, '噴光了', 'bad'); /* 人多的時候少跳一點字，被搶的人看動作就懂 */ env.fx(p, 'good', au ? '搶到金帽子！' : `搶到 ${take} 頂！`); env.fx(q, 'bad', big ? '帽子全噴光了！' : '帽子被搶了！'); env.sfx(big ? 'crack' : 'item'); if (big) env.sfx('boing'); env.pads();
    };
    const bank = i => { // 回到自己的基地：搶來的全部存進箱子
      const p = ps[i], t = p.team, c = st.hs[i], au = hasGold(i), v = c.length + (au ? GOLDPT : 0); if (!v) return; st.pts[t] += v; cnt[i] += v; for (let k = 0; k < v; k++) env.note(p, 'cvBank'); st.box[t].push(...c); st.hs[i] = []; st.dump[i] = 0.55; if (au) { st.gold.s = 4; log.gold++; }
      log.bank += c.filter(k => k < 2).length; log.all += c.length; if (SECS - st.t <= 10) log.late += c.length; const l = Math.sign(val(0) - val(1)); if (l) { const w = l > 0 ? 0 : 1; if (lead >= 0 && w !== lead) log.flips++; lead = w; }
      ev(au ? 'goldin' : 'bank', i, -1, v, c); env.pop(p, `+${v}`, v >= 4 ? 'big' : 'good'); env.fx(p, 'good', `存了 ${v} 頂！`); env.sfx('ding'); if (v >= 4) env.sfx('win'); if (num(i) === 0) st.nh[i] = NEWHAT; env.pads();
    };

    // ── 電腦選手 ── sk 技術、greed 頭上搶來幾頂才想回家（每次存完重抽，有人很貪心）、pick 多愛撿地上的帽子、m 最後提早幾秒衝回家（太小就來不及）
    const roll = () => { const r = rng(); return r < 0.3 ? 1 : r < 0.56 ? 2 : r < 0.74 ? 3 : r < 0.87 ? 4 : 5 + Math.floor(rng() * 4); };
    const bt = ps.map(() => ({ sk: rng(), c: rng() * 0.3, greed: roll(), m: 0.2 + rng() * 2.6, go: 0, k: -1, tx: 0, tz: 0, gt: -1, dt: -1, look: 0, pick: rng() * 4 }));

    return {
      st, log, HW, HD, BASE, GRAB, DUCK, TRIP, FALL, TOSS, num, hasGold, get over() { return false; },
      hud() {
        const v = [0, 1].map(t => Math.min(99, Math.round(val(t)))), left = SECS - st.t, o = { a: v[0], b: v[1], unit: '頂', say: '', tone: '' };
        if (left <= 10 && left > 6.5) return { ...o, say: '快存帽子', tone: 'stop' }; if (left <= FINAL + FALL && left > 14.3) return { ...o, say: '校長的帽子', tone: 'yel' }; return o;
      },
      pad(p) {
        const i = p.i, m = num(i), o = { mode: 'stick', a: '搶', b: '閃', big: String(m), tone: '' }; if (st.trip[i] > 0) return { ...o, big: '倒', tone: 'stop', hint: '撲空了，站穩再搶' };
        if (hasGold(i)) return { ...o, big: '金', tone: 'go', hint: `校長的帽子！帶回去 ${GOLDPT} 分` }; if (m === 0) return { ...o, hint: '老師馬上丟新帽子給你' };
        if (st.hs[i].length && SECS - st.t < 10) return { ...o, tone: 'go', hint: '時間快到了，快存！' }; return m >= 3 ? { ...o, tone: 'go', hint: '快帶回基地！' } : { ...o, hint: '搶到的帽子帶回基地才算分' };
      },
      input(p, e) {
        const i = p.i; if (!e.d || st.end || st.trip[i] > 0) return;
        if (e.k === 'a' && st.gcd[i] <= 0 && st.duck[i] <= 0) { // 搶：先轉向最近的對手，順勢往前撲一點
          const j = near(i, AIM, 0), a = p.an; if (j >= 0) st.h[i] = Math.atan2(st.x[j] - st.x[i], st.z[j] - st.z[i]); else if (Math.hypot(a.x, a.y) > 0.3) st.h[i] = Math.atan2(a.x, -a.y);
          st.gr[i] = GRAB; st.gcd[i] = GRABCD; ev('reach', i); env.sfx('whoosh');
        } else if (e.k === 'b' && st.dcd[i] <= 0) { st.duck[i] = DUCK; st.dcd[i] = DUCKCD; st.gr[i] = 0; ev('duck', i); env.sfx('soft'); }
      },

      bot(p, dt) {
        const i = p.i, b = bt[i], t = p.team, s = sg(p); p.an.x = p.an.y = 0; if (st.trip[i] > 0 || st.end) { b.gt = b.dt = -1; return; }
        const left = SECS - st.t, v = speed(i), l = load(i), dh = far(t, st.x[i], st.z[i]) - BASE;
        if (!l) { if (b.go) b.greed = roll(); b.go = 0; } else if (l >= b.greed || hasGold(i) || left < dh / v + b.m || (dh < 2 && rng() < dt * 2)) b.go = 1;
        // 1. 決定去哪：回家、撿地上的、搶金帽子、追人（頭上帽子多的優先，但太多隊友在追的就換一個）
        if ((b.c -= dt) <= 0) {
          b.c = 0.3 + rng() * 0.45; b.k = -1; let best = 99; const see = (d, x, z, k) => { d += rng() * 2.2; if (d < best) { best = d; b.k = k; b.tx = x; b.tz = z; } };
          for (const q of team[1 - t]) { const j = q.i; if (home(j) || (!num(j) && !hasGold(j))) continue; let mob = 0; for (const o of team[t]) if (o.i !== i && bt[o.i].k === j) mob++; see(Math.hypot(st.x[j] - st.x[i], st.z[j] - st.z[i]) - Math.min(6, load(j) * 1.1) + mob * (load(j) > 3 ? 1.6 : 4) + (st.inv[j] > 0.6 ? 2.5 : 0), st.x[j], st.z[j], j); }
          for (const g of st.g) see(Math.hypot(g.x - st.x[i], g.z - st.z[i]) - b.pick, g.x, g.z, -2); if (st.gold.s === 1 || st.gold.s === 2) see(Math.hypot(st.gold.x - st.x[i], st.gold.z - st.z[i]) - 3.5, st.gold.x, st.gold.z, -2);
          if (b.k === -1) { b.tx = -s * rng() * HW * 0.5; b.tz = (rng() - 0.5) * HD * 1.4; }
        }
        let tx = b.tx, tz = b.tz; if (b.go) { tx = s * (HW - 1); tz = K.clamp(st.z[i] * 0.4, -1.2, 1.2); } else if (b.k >= 0) { const j = b.k, u = 0.25 * b.sk; tx = st.x[j] + st.vx[j] * u; tz = st.z[j] + st.vz[j] * u; }
        let dx = tx - st.x[i], dz = tz - st.z[i], d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
        if (!b.go && b.k >= 0 && st.gcd[i] > 0.25 && d < 2.8) { const k = d < 2.2 ? -0.8 : 0.1, w = i % 2 ? 1 : -1; [dx, dz] = [dx * k + dz * w, dz * k - dx * w]; } // 手還在冷卻：先退開繞一下，不要黏在人家身上
        if (b.go) for (const q of team[1 - t]) { const j = q.i, ex = st.x[j] - st.x[i], ez = st.z[j] - st.z[i], e = Math.hypot(ex, ez); if (e > 3.2 || e < 0.01 || (ex * dx + ez * dz) / e < 0.1) continue; const k = (1 - e / 3.2) * (0.3 + 1.1 * b.sk), w = dx * ez - dz * ex > 0 ? 1 : -1; dx += dz * w * k; dz += -dx * w * k; } // 回家路上有人擋：繞一下（技術差的會直直撞上去）
        for (const q of team[t]) { const ex = st.x[i] - st.x[q.i], ez = st.z[i] - st.z[q.i], e = Math.hypot(ex, ez); if (e > 0.01 && e < 3) { const k = (1 - e / 3) * 1.1; dx += (ex / e) * k; dz += (ez / e) * k; } } // 隊友之間留一點距離，畫面才不會糊成一團
        const m = Math.hypot(dx, dz) || 1, go = Math.min(1, d * 2) * (0.86 + 0.14 * b.sk); p.an.x = (dx / m) * go; p.an.y = (-dz / m) * go;
        // 2. 伸手：對手進到範圍，等一下反應時間才按；按下去的時候人可能已經跑掉了
        if (b.gt >= 0) { b.gt -= dt; if (b.gt < 0) this.input(p, { k: 'a', d: 1 }); } else if (st.gcd[i] <= 0 && near(i, 1.75, 0) >= 0) b.gt = 0.12 + rng() * (0.85 - 0.4 * b.sk);
        // 3. 低頭閃：有人靠近而且面向自己，偶爾閃一下，時間點用猜的
        if (b.dt >= 0) { b.dt -= dt; if (b.dt < 0) this.input(p, { k: 'b', d: 1 }); }
        else if ((b.look -= dt) <= 0) { b.look = 0.25; if (st.dcd[i] <= 0 && st.inv[i] <= 0) for (const q of team[1 - t]) { const j = q.i, ex = st.x[i] - st.x[j], ez = st.z[i] - st.z[j], e = Math.hypot(ex, ez); if (e > 2 || st.gcd[j] > 0.3 || (Math.sin(st.h[j]) * ex + Math.cos(st.h[j]) * ez) / (e || 1) < 0.6) continue; if (rng() < 0.1 + 0.16 * b.sk + 0.04 * Math.min(3, l)) { b.dt = rng() * 0.3; b.gt = -1; } else b.look = 0.55; break; } }
      },

      update(dt) {
        st.t += dt; if (st.end) return; const left = SECS - st.t;
        if (left <= 1e-6) { st.end = true; head = [0, 1].map(t => team[t].reduce((s, p) => s + num(p.i), 0)); for (const p of ps) st.gr[p.i] = st.duck[p.i] = st.vx[p.i] = st.vz[p.i] = 0; env.pads(); return; }
        if (left <= 5 && Math.ceil(left) !== Math.ceil(left + dt)) env.sfx('tick');
        if (st.t > nextY && left > 4) { nextY = st.t + EVERY * (0.7 + rng() * 0.6); if (st.g.length < 6) st.g.push({ id: ++gid, c: 2, x: (rng() - 0.5) * HW * 1.1, y: 9, z: (rng() - 0.5) * (HD * 2 - 2), vx: 0, vy: 0, vz: 0, w: 0.3, a: rng() * 6.283 }); } // 小黃帽：不敢搶人的玩家也有得撿
        const G = st.gold; if (G.s === 0 && left <= FINAL + FALL) { Object.assign(G, { s: 1, t: 0, x: 0, z: 1.2 + rng() * 1.2 }); env.sfx('ready'); env.sfx('horn'); env.say('校長的帽子掉下來了'); }
        if (G.s === 1 && (G.t += dt) >= FALL) { G.s = 2; ev('land', -1); env.sfx('thud'); env.sfx('win'); }

        for (const p of ps) {
          const i = p.i, was = st.trip[i] > 0; if (st.gr[i] > 0 && (st.gr[i] -= dt) <= 0) { st.gr[i] = 0; st.gcd[i] = MISSCD; st.slow[i] = 0.55; log.miss++; } for (const k of ['slow', 'gcd', 'duck', 'dcd', 'trip', 'inv', 'ouch', 'dump', 'joy', 'kick']) st[k][i] = Math.max(0, st[k][i] - dt); if (was && st.trip[i] <= 0) env.pads();
          if (st.nh[i] >= 0) { const a = st.nh[i]; if (num(i) > 0) st.nh[i] = -1; else { st.nh[i] -= dt; if (a > TOSS && st.nh[i] <= TOSS) { ev('toss', i); env.sfx('throw'); } if (st.nh[i] < 0) { st.own[i] = 1; st.nh[i] = -1; ev('new', i); env.sfx('pop'); env.fx(p, 'go', '新帽子！'); env.pads(); } } } // 老師丟新帽子
          const free = st.trip[i] <= 0 && st.kick[i] <= 0, v = speed(i) * (st.duck[i] > 0 ? 0.4 : st.slow[i] > 0 ? 0.6 : 1), a = p.an, mg = Math.max(1, Math.hypot(a.x, a.y));
          if (st.kick[i] > 0) { st.vx[i] = -sg(p) * 8; st.vz[i] *= 0.9; }
          else { let wx = free ? (a.x / mg) * v : 0, wz = free ? (-a.y / mg) * v : 0; if (st.gr[i] > 0) { wx = Math.sin(st.h[i]) * v * 1.25; wz = Math.cos(st.h[i]) * v * 1.25; } const e = 1 - Math.exp(-dt * (st.trip[i] > 0 ? 4 : st.ouch[i] > 0.55 ? 5 : 11)); st.vx[i] += (wx - st.vx[i]) * e; st.vz[i] += (wz - st.vz[i]) * e; if (free && st.gr[i] <= 0 && Math.hypot(wx, wz) > 0.5) st.h[i] = K.angDamp(st.h[i], Math.atan2(wx, wz), 12, dt); }
          st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt;
        }
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-4) continue; const k = ((R * 2 - d) / 2 / d) * 0.6; st.x[i] -= dx * k; st.z[i] -= dz * k; st.x[j] += dx * k; st.z[j] += dz * k; }
        for (const p of ps) { // 場邊、對手的基地進不去
          const i = p.i; st.x[i] = K.clamp(st.x[i], -HW + R, HW - R); st.z[i] = K.clamp(st.z[i], -HD + R, HD - R); const e = p.team ? -HW : HW, dx = st.x[i] - e, d = Math.hypot(dx, st.z[i]), m = BASE + R * 0.8; if (d < m) { const k = m / (d || 1); st.x[i] = e + dx * k; st.z[i] *= k; }
          if (home(i)) { bank(i); if ((st.stay[i] += dt) > STAY && num(i) > 0) { st.stay[i] = 0; st.kick[i] = 0.34; st.vz[i] = 0; st.h[i] = -sg(p) * 1.57; log.kick++; ev('kick', i); env.pop(p, '快出去玩', 'bad'); env.fx(p, 'bad', '不要賴在基地'); env.sfx('whistle'); } } else st.stay[i] = 0; // 賴在基地太久，老師把你推出去
        }
        for (const p of ps) { const i = p.i; if (st.gcd[i] <= 0 && st.trip[i] <= 0 && st.duck[i] <= 0 && near(i, 1.4, 0.9) >= 0) { if ((hug[i] += dt) > HUG) { hug[i] = 0; this.input(p, { k: 'a', d: 1 }); } } else hug[i] = 0; } // 只推搖桿的人：貼著對手一下子，會自己伸手（自己按比較快）
        // 搶：同一格有好幾個人伸手，順序隨機，才不會永遠是編號小的先
        const s0 = Math.floor(rng() * N); for (let k = 0; k < N; k++) {
          const i = (s0 + k) % N; if (st.gr[i] <= 0) continue; const j = near(i, REACH, FAN); if (j < 0) continue; const q = ps[j], wait = q.bot || st.duck[j] > 0 ? 0 : Math.min(0.12, (q.rtt || 0) / 2000);
          if (wait > 0) { if (!pend.some(o => o.i === i)) pend.push({ i, j, t: wait }); st.gr[i] = 0; } else if (st.duck[j] > 0) whiff(i, j); else steal(i, j); // 網路慢的人：先等一下他的「閃」有沒有送到
        }
        for (let k = pend.length - 1; k >= 0; k--) { const o = pend[k]; o.t -= dt; if (st.duck[o.j] > 0) { pend.splice(k, 1); whiff(o.i, o.j); } else if (o.t <= 0) { pend.splice(k, 1); if (can(o.i, o.j)) steal(o.i, o.j); } }
        // 地上的帽子：彈、滾、停，碰到就撿
        for (const g of st.g) {
          g.w = Math.max(0, g.w - dt); if (g.y > 0 || g.vy > 0) { g.vy -= 15 * dt; g.y += g.vy * dt; if (g.y <= 0) { g.y = 0; g.vy = g.vy < -2 ? -g.vy * 0.42 : 0; } } const f = Math.exp(-dt * (g.y > 0.02 ? 0.4 : 1.7)); g.vx *= f; g.vz *= f; g.x += g.vx * dt; g.z += g.vz * dt;
          if (Math.abs(g.x) > HW - 0.4) { g.x = Math.sign(g.x) * (HW - 0.4); g.vx *= -0.6; } if (Math.abs(g.z) > HD - 0.4) { g.z = Math.sign(g.z) * (HD - 0.4); g.vz *= -0.6; } for (const e of [-HW, HW]) { const dx = g.x - e, d = Math.hypot(dx, g.z), m = BASE + 0.6; if (d < m) { g.x = e + (dx / (d || 1)) * m; g.z = (g.z / (d || 1)) * m; } }
        }
        const pickup = (x, z) => { let w = -1, bd = PICK; for (const p of ps) { const i = p.i; if (st.trip[i] > 0 || st.ouch[i] > 0.3) continue; const d = Math.hypot(st.x[i] - x, st.z[i] - z); if (d < bd) { bd = d; w = i; } } return w; };
        for (let k = st.g.length - 1; k >= 0; k--) { const g = st.g[k]; if (g.w > 0 || g.y > 0.9) continue; const i = pickup(g.x, g.z); if (i < 0) continue; st.g.splice(k, 1); st.hs[i].push(g.c); log.pick++; log.top = Math.max(log.top, num(i)); ev('pick', i, -1, 1, [g.c]); env.sfx('item'); env.fx(ps[i], 'good', '撿到帽子'); env.pads(); }
        if (G.s === 2) { const i = pickup(G.x, G.z); if (i >= 0) { G.s = 3; G.by = i; ev('gold', i); env.pop(ps[i], '金帽子！', 'big'); env.fx(ps[i], 'good', `金帽子！存回去 ${GOLDPT} 分`); env.sfx('boost'); env.pads(); } }
      },
      // 同分比時間到那一刻頭上的帽子，再同分比搶成功的次數（都除以人數才公平）
      score() { const h = head || [0, 1].map(t => team[t].reduce((s, p) => s + num(p.i), 0)), v = [0, 1].map(t => val(t) + (h[t] / n[t]) * 0.002 + (wins[t] / n[t]) * 0.00002); return { team: v, show: [0, 1].map(t => String(Math.min(99, Math.round(val(t))))), unit: Math.round(val(0)) === Math.round(val(1)) && Math.abs(v[0] - v[1]) > 1e-6 ? (h[0] / n[0] !== h[1] / n[1] ? '同分，比頭上的帽子' : '同分，比誰搶得多') : '頂', eps: 1e-6, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '頂', statName: '存了' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { HW, HD, BASE, GRAB, DUCK, TRIP, FALL, TOSS } = game, HP = Math.PI / 2, TAU = Math.PI * 2, SC = N <= 2 ? 1.55 : N <= 6 ? 1.5 : N <= 8 ? 1.46 : 1.3, big = Math.max(team[0].length, team[1].length);
    const RED = '#e2362a', WHT = '#fbf8f0', BLUE = '#2456a6', TC = [RED, BLUE], HC = [RED, '#fffdf6', '#ffd01f'], HT = ['#fff6e8', BLUE, '#ef7a1a'], SEAT = 0.63, BACK = -0.2, LIFT = 0.2, FL = 0.11; // 帽子的顏色和帽緣：紅、白、小黃帽。SEAT、BACK：騎的人坐在底下同學背上的高度和前後；LIFT：帽子一頂疊多高；FL：場地墊高多少，草才不會穿出來
    const v = new T.Vector3(), w = new T.Vector3(), O = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(1, 1, 1), E = new T.Euler(), C = new T.Color(), AX = new T.Vector3(), UP = new T.Vector3(0, 1, 0), junk = [];
    const flat = g => g.rotateX(-HP), basic = o => { const m = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o }); junk.push(m); return m; }, mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, k, cast = false) => { const e = new T.InstancedMesh(g, m, k); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); };
    const put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    const words = (str, W, H, px, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); fn?.(g); g.font = `900 ${px}px "YDH"`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText(str, W / 2, H / 2 + px * 0.04); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; junk.push(t); return t; };

    // ── 場地：白粉線、兩邊的半圓基地、繩欄、角旗 ──
    const tapeZ = HD + 0.35, bx = HW - 0.62, by = 0.86; // 箱子放在基地最裡面
    V.root.position.y = FL; V.root.updateMatrixWorld(true);
    V.kit(k => {
      k.add('matte', G.box(HW * 2 + 1.1, FL + 0.02, HD * 2 + 1.1, 0.05), mx(0, -FL / 2, 0), '#c99a5f');
      const pl = (x, z, a, b, c, y = 0.02) => k.add('paint', flat(new T.PlaneGeometry(a, b)), mx(x, y, z), c);
      const n = Math.round(HW * 2 / 2); for (let i = 0; i < n; i++) pl(-HW + (i + 0.5) * (HW * 2 / n), 0, HW * 2 / n, HD * 2, i % 2 ? '#e9c48f' : '#e3bb84', 0.012);
      for (const s of [-1, 1]) { pl(0, s * HD, HW * 2 + 0.12, 0.12, '#ffffff'); pl(s * HW, 0, 0.12, HD * 2, '#ffffff'); }
      pl(0, 0, 0.1, HD * 2, '#ffffff'); k.add('paint', flat(new T.RingGeometry(1.25, 1.36, 48)), mx(0, 0.02, 0), '#ffffff');
      for (const s of [-1, 1]) {
        const a0 = s < 0 ? -HP : HP, c = s < 0 ? RED : BLUE, arc = (r0, r1, y, col, q = 40) => k.add('paint', new T.RingGeometry(r0, r1, q, 1, a0, Math.PI).rotateX(-HP), mx(s * HW, y, 0), col);
        arc(0.01, BASE, 0.024, s < 0 ? '#ef6a5c' : '#5f93dc'); arc(BASE * 0.62, BASE * 0.68, 0.028, s < 0 ? '#f59a8f' : '#8fb5ea'); arc(BASE - 0.02, BASE + 0.14, 0.03, '#ffffff');
        // 基地邊緣一圈小石灰袋和三角錐，看得出「對手進不來」
        for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI - HP, x = s * (HW - Math.cos(a) * (BASE + 0.07)), z = Math.sin(a) * (BASE + 0.07); if (i % 4 === 0) { k.add('gloss', G.cone(0.17, 0.48, 14), mx(x, 0.27, z), c); k.add('gloss', G.cyl(0.115, 0.14, 0.1, 14), mx(x, 0.27, z), WHT); k.add('gloss', G.box(0.4, 0.05, 0.4, 0.02), mx(x, 0.03, z), c); } }
        // 背後的大旗
        for (const z of [-HD * 0.78]) { const X = s * (HW + 0.95); k.add('gloss', G.cyl(0.05, 0.06, 3.1, 10), mx(X, 1.45, z), WHT); k.add('gloss', G.ball(0.1), mx(X, 3.05, z), '#ffd23f'); k.add('gloss', G.cyl(0.24, 0.28, 0.2, 16), mx(X, 0, z), '#3b4a5c'); }
        // 補給：裝新帽子的藍色塑膠籃，擺在老師腳邊
        k.at(mx(s * (HW + 1.25), -FL, 1.75), q => { q.add('matte', G.box(0.8, 0.4, 0.55, 0.06), mx(0, 0.2, 0), s < 0 ? '#ff9a4d' : '#49b7c9', { ao: 0.3 }); for (let i = 0; i < 5; i++) q.add('matte', new T.SphereGeometry(0.17, 14, 8, 0, TAU, 0, HP), mx(-0.24 + (i % 3) * 0.24, 0.38 + (i > 2 ? 0.1 : 0), i > 2 ? -0.08 : 0.08, 0.2, i, 0.2), s < 0 ? RED : WHT); });
      }
      // 場邊的繩欄：矮木樁＋紅白相間的繩（前面做矮一點，才不會擋到人）
      for (const s of [-1, 1]) { const h = s < 0 ? 0.62 : 0.3, m = Math.round(HW / 1.15), g = (HW * 2 + 0.5) / m; for (let i = 0; i <= m; i++) { const x = -HW - 0.25 + i * g; k.add('matte', G.cyl(0.07, 0.08, h + 0.08, 10), mx(x, h / 2, s * tapeZ), '#d9b27c'); k.add('gloss', G.ball(0.085, 10, 8), mx(x, h + 0.05, s * tapeZ), i % 2 ? RED : WHT); if (i < m) for (let q = 0; q < 4; q++) k.add('matte', G.cyl(0.028, 0.028, g / 4 + 0.01, 6), mx(x + ((q + 0.5) * g) / 4, h - 0.05 - Math.sin(((q + 0.5) / 4) * Math.PI) * 0.08, s * tapeZ, 0, 0, HP - Math.cos(((q + 0.5) / 4) * Math.PI) * 0.1), q % 2 ? WHT : RED); } }
      // 後面：跳箱、體操墊、水桶、加油看板的架子
      const zb = -HD - 1.5; for (const [x, a] of [[-HW * 0.76, 0.2], [HW * 0.76, -0.2]]) k.at(mx(x, -FL, zb, 0, a), q => { for (let i = 0; i < 4; i++) q.add('matte', G.box(1.5 - i * 0.1, 0.2, 0.78 - i * 0.07, 0.03), mx(0, 0.1 + i * 0.21, 0), i % 2 ? '#e8c48e' : '#d9b27c'); q.add('matte', G.box(1.2, 0.16, 0.56, 0.07), mx(0, 0.94, 0), '#fbf8f0'); });
      for (const x of [-HW * 0.1, HW * 0.1]) k.at(mx(x, -FL, zb), q => { for (let i = 0; i < 3; i++) q.add('matte', G.box(1.7, 0.15, 0.95, 0.05), mx(i * 0.05, 0.08 + i * 0.155, 0, 0, i * 0.05), ['#2f78d6', '#38b48a', '#2f78d6'][i]); });
for (const s of [-1, 1]) { k.add('matte', G.box(3, 0.94, 0.1, 0.05), mx(s * HW * 0.42, 0.86, zb - 0.62), s < 0 ? RED : BLUE); for (const q of [-1, 1]) k.add('matte', G.box(0.1, 1.4, 0.12, 0.03), mx(s * HW * 0.42 + q * 1.3, 0.62, zb - 0.7), '#d9b27c'); } // 兩隊的加油看板
    });
    for (const t of [0, 1]) { const m = V.mesh(new T.PlaneGeometry(2.8, 0.76), basic({ map: words(t ? '白隊加油' : '紅隊加油', 1024, 278, 220) }), { cast: false }); m.position.set((t ? 1 : -1) * HW * 0.42, 0.86, -HD - 2.06); m.receiveShadow = false; }
    for (const t of [0, 1]) { const m = V.mesh(flat(new T.PlaneGeometry(1.7, 1.7)), mark({ map: words(t ? '白' : '紅', 256, 256, 210), opacity: 0.85, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), { cast: false }); m.position.set((t ? 1 : -1) * (HW - BASE * 0.62), 0.036, BASE * 0.42); m.receiveShadow = false; }
    const flags = [0, 1].flatMap(t => [-1].map(s => { const g = new T.PlaneGeometry(1.25, 0.8, 8, 1); g.translate(0.64, 0, 0); const m = V.mesh(g, V.toy({ vertexColors: false, color: t ? '#ffffff' : RED, roughness: 0.7, side: T.DoubleSide, key: 'cvflag', vs: 'transformed.z += sin(position.x * 4.5 - uTime * 5.) * .11 * position.x; transformed.y += sin(position.x * 3. - uTime * 4.) * .04 * position.x;' })); m.position.set((t ? 1 : -1) * (HW + 0.95), 2.55, s * HD * 0.78); if (t === 0) m.scale.x = -1; return m; }));

    // ── 裝帽子的大紙箱：四片蓋子打開，外面貼隊伍色膠帶 ──
    const boxes = [0, 1].map(t => { const g = new V.Kit(5), c = TC[t], W = 1.02, D = 1.5, H = by, e = 0.06; for (const s of [-1, 1]) { g.add('matte', G.box(e, H, D, 0.02), mx(s * W / 2, H / 2, 0), '#d2a368', { ao: 0.25 }); g.add('matte', G.box(W, H, e, 0.02), mx(0, H / 2, s * D / 2), '#dcae72', { ao: 0.25 }); g.add('matte', G.box(0.42, 0.035, D - 0.04, 0.015), mx(s * (W / 2 + 0.17), H - 0.1, 0, 0, 0, -s * 0.62), '#e7bd84'); g.add('matte', G.box(W - 0.04, 0.035, 0.42, 0.015), mx(0, H - 0.1, s * (D / 2 + 0.17), s * 0.62), '#e7bd84'); g.add('gloss', G.box(W + 0.01, 0.16, 0.02, 0.005), mx(0, H * 0.42, s * (D / 2 + 0.031)), c); g.add('gloss', G.box(0.02, 0.16, D + 0.01, 0.005), mx(s * (W / 2 + 0.031), H * 0.42, 0), c); } g.add('matte', G.box(W, 0.05, D, 0.02), mx(0, 0.03, 0), '#b98a52'); const o = V.add(g.build(V.M)); o.position.set((t ? 1 : -1) * bx, 0, -0.15); return o; }), pop = [0, 0];

    // ── 帽子：半球＋帽簷＋鈕扣，全部同一個 InstancedMesh；帽緣滾邊另一個 ──
    const hatG = (() => { const L = []; const add = (g, m) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.applyMatrix4(m); L.push(g); }; add(new T.SphereGeometry(0.425, 26, 9, 0, TAU, 0, HP), mx(0, 0, 0, 0, 0, 0, 1, 0.74, 1.02)); add(new T.CylinderGeometry(0.41, 0.425, 0.05, 26, 1, true), mx(0, -0.02, 0, 0, 0, 0, 1, 1, 1.02)); const br = new T.CylinderGeometry(0.4, 0.42, 0.035, 26, 1), p = br.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), f = Math.max(0, z / 0.4); p.setZ(i, z + f * 0.25); p.setY(i, p.getY(i) - f * f * 0.05 - x * x * 0.16 * f); } br.computeVertexNormals(); add(br, mx(0, -0.03, 0)); return T.mergeGeometries(L); })();
    const trimG = (() => { const a = new T.TorusGeometry(0.43, 0.02, 6, 30).rotateX(HP).toNonIndexed(), b = new T.SphereGeometry(0.055, 10, 6).toNonIndexed().translate(0, 0.325, 0), p = a.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - 0.005); return T.mergeGeometries([a, b]); })();
    const HMAX = 420, hats = inst(hatG, V.toy({ vertexColors: false, roughness: 0.62, side: T.DoubleSide, key: 'cvhat', rim: 1.2 }), HMAX, true), trims = inst(trimG, V.toy({ vertexColors: false, roughness: 0.6, key: 'cvtrim' }), HMAX);
    const hat = (x, y, z, c, s = SC) => { if (hats.count >= HMAX) return; put(hats, x, y, z, s, HC[c]); trims.setMatrixAt(trims.count, M); trims.setColorAt(trims.count++, C.set(HT[c])); };
    // 校長的帽子：金色大禮帽
    const goldM = V.toy({ roughness: 0.22, metalness: 0.35, key: 'cvgold', rim: 1.8, emissive: '#ff9d00', emissiveIntensity: 0.2 }); junk.push(goldM); const top = (() => { const k = new V.Kit(5), m = { gold: goldM }; k.add('gold', G.lathe([[0.02, 0.86], [0.44, 0.86], [0.47, 0.82], [0.42, 0.42], [0.41, 0.1], [0.43, 0.05], [0.7, 0.07], [0.76, 0.13], [0.77, 0.1], [0.7, 0.0], [0.36, -0.02]], 40), mx(), '#ffcf2e'); k.add('gold', G.cyl(0.425, 0.42, 0.17, 40, true), mx(0, 0.18, 0), '#c02418'); k.add('gold', new T.OctahedronGeometry(0.12, 0), mx(0, 0.2, 0.43, 0, 0, 0, 1, 1.2, 0.5), '#fff3c0'); return V.add(k.build(m)); })(); top.visible = false; const chute = (() => { const k = new V.Kit(5); for (let i = 0; i < 10; i++) k.add('matte', new T.SphereGeometry(1.15, 3, 8, (i / 10) * TAU, TAU / 10, 0, 1.25), mx(0, 0, 0, 0, 0, 0, 1, 0.8, 1), i % 2 ? '#ffffff' : RED); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU, x = Math.cos(a) * 1.05, z = Math.sin(a) * 1.05; k.add('matte', G.cyl(0.012, 0.012, 1.55, 4), mx(x * 0.62, -0.42, z * 0.62, z * 0.52, 0, -x * 0.52), '#ffffff'); } return V.add(k.build({ matte: (() => { const m = V.toy({ roughness: 0.7, side: T.DoubleSide, key: 'cvchute' }); junk.push(m); return m; })() })); })(); chute.visible = false;

    // ── 地上的標記和小特效 ──
    const foot = inst(flat(new T.RingGeometry(0.42, 0.56, 36)), mark({ opacity: 0.85 }), 16), rings = inst(flat(new T.RingGeometry(0.86, 1, 48)), mark({ opacity: 0.9 }), 40), halo = inst(flat(new T.CircleGeometry(1, 36)), mark({ opacity: 0.38, blending: T.AdditiveBlending }), 4), swipe = inst(new T.RingGeometry(0.72, 1, 20, 1, HP - 0.95, 1.9).rotateX(HP), basic({ opacity: 0.8, side: T.DoubleSide }), 16), stars = inst(new T.OctahedronGeometry(0.11, 0), V.toy({ vertexColors: false, color: '#ffd23f', roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.9, flatShading: true, key: 'cvstar' }), 60), sweat = inst(G.ball(0.055, 8, 6), V.toy({ vertexColors: false, color: '#7ccbf5', roughness: 0.2, key: 'cvsweat' }), 48), ALL = [hats, trims, foot, rings, halo, swipe, stars, sweat];

    // ── 人馬：A 騎在上面的選手，B 底下當馬的同學（同隊衣服、沒有號碼布），T2 兩隊發帽子的老師 ──
    const A = ps.map(p => V.actor(p)), H = ps.map((p, i) => { const a = V.npc({ h: [0, 8, 3, 0, 1, 8, 3, 7][(i * 3 + 1) % 8], s: (i * 5 + 2) % 7, c: (i * 2 + 1) % 5, a: (i + 7) % 16 }); a.set({ npc: false, team: p.team, num: null }); return a; }), T2 = [V.npc(5), V.npc(6)]; for (const a of [...A, ...H]) a.g.scale.setScalar(SC); T2.forEach(a => a.g.scale.setScalar(1.16));
    const Z = (x = 0) => ps.map(() => x), ph = ps.map((p, i) => i * 1.7), lx = Z(), lz = Z(), sx = Z(), sz = Z(), pvx = Z(), pvz = Z(), wait = Z(), up = Z(), hy = Z(), tossT = [0, 0], tops = ps.map(() => new T.Vector3()), HOLE = [0.02, 0.05, 0.02, 0.07, 0.12, 0.04, 0, 0.02, 0.02, 0.1], fly = [], rot = new Map(); let seen = 0, clock = 0, half = HW + 1.5, nameI = 0, cheer = 0, first = true;
    V.light(0, 0, HW + 2.5);
    const send = (c, x, y, z, i, t, d, arc, o) => { if (i >= 0) wait[i]++; fly.push({ c, x, y, z, i, t, d, T: 0, arc, tx: 0, ty: 0, tz: 0, sp: 4 + env.rng() * 7, ...o }); }; // 飛行中的帽子：i 飛到誰頭上（-1 飛進箱子）
    const pile = [0, 1].map(() => Array.from({ length: 64 }, (_, k) => { const l = Math.floor(k / 8), a = env.rng() * TAU; return { x: ((k % 4) - 1.5) * 0.24 * Math.max(0.4, 1 - l * 0.07) + (env.rng() - 0.5) * 0.1, z: (Math.floor((k % 8) / 4) - 0.5) * 0.66 * Math.max(0.35, 1 - l * 0.09) + (env.rng() - 0.5) * 0.24, y: 0.12 + l * 0.17 + env.rng() * 0.06, a, b: (env.rng() - 0.5) * 1.1, c: (env.rng() - 0.5) * 1.1 }; })), heap = Array.from({ length: 64 }, (_, k) => { const r = Math.sqrt(k + 0.4) * 0.235, a = k * 2.39996; return { r, a, y: 0 }; }); heap.forEach((h, k) => (h.y = Math.max(0, 0.62 - h.r * 0.42) * (k % 2 ? 1 : 0.35)));

    return {
      nameUp: p => up[p.i] || 0, // 帽子疊多高，名牌就往上多少
      update(st, dt, mode, info = {}) {
        const res = mode === 'result', live = mode === 'play', rest = !res && !live; clock += dt; nameI = 0; for (const m of ALL) m.count = 0; Q.identity(); const F = V.FACE;
        // 事件 → 特效
        if (live) for (const e of st.ev) {
          if (e.id <= seen) continue; seen = e.id; if (first || !dt) continue; const i = e.i, a = i >= 0 ? tops[i] : null, fx = (x, y, z) => V.w(x, y, z, w);
          if (e.k === 'steal' || e.k === 'spray') { const b = tops[e.j]; e.c.forEach((c, k) => send(c, b.x, b.y - k * 0.12, b.z, i, -k * 0.05, 0.26, 0.7)); let g = fx(b.x, b.y, b.z); V.fx.pop(g.x, g.y, g.z, '#ffffff', e.k === 'spray' ? 30 : 10, { v: e.k === 'spray' ? 6 : 3 }); g = fx(st.x[e.j], 0.1, st.z[e.j]); V.fx.dust(g.x, g.y, g.z, 7, { v: 2 }); if (e.k === 'spray') { V.dir.shake(0.32); V.stage.flash(0.06); cheer = 1.6; V.fx.ring(g.x, g.z, '#ffffff', 3.2); } }
          else if (e.k === 'bank' || e.k === 'goldin') { const t = ps[i].team, X = (t ? 1 : -1) * bx; [...e.c].reverse().forEach((c, k) => send(c, a.x, a.y - k * LIFT * SC, a.z, -1, -k * 0.055, 0.42, 1.1, { tx: X + (env.rng() - 0.5) * 0.5, ty: by * 0.8, tz: -0.15 + (env.rng() - 0.5) * 0.8, t })); const g = fx(X, 1.1, -0.15); if (e.k === 'goldin') { V.fx.confetti(g.x, g.y + 1, g.z, 90, 3); V.stage.flash(0.2); V.dir.shake(0.25); cheer = 2; } else if (e.m >= 4) { V.fx.confetti(g.x, g.y + 0.6, g.z, 36, 2, { c: [HC[1 - t], '#ffffff', '#ffd23f'] }); cheer = 1.2; } V.fx.ring(fx(st.x[i], 0, st.z[i]).x, w.z, '#ffd23f', 1.5); }
          else if (e.k === 'toss') { const t = ps[i].team, s = t ? 1 : -1; tossT[t] = 0.5; send(t, s * (HW + 1), 1.7, 0.95, i, 0, TOSS, 2.1); wait[i]--; fly[fly.length - 1].pre = true; }
          else if (e.k === 'new' || e.k === 'pick') { const g = fx(a.x, a.y, a.z); V.fx.pop(g.x, g.y, g.z, '#ffd23f', 7, { v: 2 }); }
          else if (e.k === 'whiff') { const g = fx(st.x[i], 0.1, st.z[i]); V.fx.dust(g.x, g.y, g.z, 12, { v: 2.4 }); }
          else if (e.k === 'gold') { const g = fx(a.x, a.y, a.z); V.fx.pop(g.x, g.y, g.z, '#ffd23f', 36, { v: 5 }); V.fx.ring(g.x, g.z, '#ffd23f', 2.6); cheer = 1.6; }
          else if (e.k === 'land') { const g = fx(st.gold.x, 0.1, st.gold.z); V.fx.dust(g.x, g.y, g.z, 18, { v: 3 }); V.fx.ring(g.x, g.z, '#ffd23f', 3); V.dir.shake(0.25); }
          else if (e.k === 'kick') { const g = fx(st.x[i], 0.1, st.z[i]); V.fx.dust(g.x, g.y, g.z, 10, { v: 2.4 }); tossT[ps[i].team] = 0.5; }
        } else if (rest) seen = 0;
        first = false; cheer = Math.max(0, cheer - dt); let lo = 99, hi = -99, wide = 0, lead = 0; for (let i = 0; i < N; i++) if (live) lead = Math.max(lead, st.hs[i].length);

        ps.forEach((p, i) => {
          const a = A[i], b = H[i], s = p.team ? 1 : -1, j = team[p.team].indexOf(p), win = info.win < 0 || info.win === p.team; let x = st.x[i], z = st.z[i], h = st.h[i]; a.update(dt); b.update(dt);
          if (res) { const c = j % 4, r = j >> 2; x = s * (1.05 + c * 1.6 + (r ? 0.8 : 0)); z = 0.6 - r * 2.1; h = -s * 0.12; } else if (rest) h = -s * 0.75;
          if (live) { lo = Math.min(lo, x); hi = Math.max(hi, x); wide = Math.max(wide, Math.abs(x)); }
          const vx = live ? st.vx[i] : 0, vz = live ? st.vz[i] : 0, sp = Math.hypot(vx, vz), trip = live && st.trip[i] > 0, duck = live && st.duck[i] > 0, reach = live && st.gr[i] > 0, ouch = live && st.ouch[i] > 0, dump = live && st.dump[i] > 0, gold = live && game.hasGold(i), own = res ? 1 : st.own[i], list = res ? null : st.hs[i], m = own + (list ? list.length : 0), k = U.sat(sp / 4.8); ph[i] += sp * dt * 3.1; let rf = F.idle, hf = F.idle;

          // 底下當馬的同學：身體往前彎，兩手抓住上面那個人的腳；疊得越高腿越抖
          const load = U.sat((m - 2) / 5), shake = load * Math.sin(clock * 34 + i) * 0.05;
          if (res && win) { b.squat(0.35 + 0.35 * Math.sin(b.t * 7 + i)); hf = F.happy; } else if (res) { b.squat(0.45); hf = F.sad; }
          else if (trip) { const u = 1 - st.trip[i] / TRIP; b.run(clock * 26, 0.7, 0.5).r(0, -0.04, 0, 0.32 * Math.sin(u * Math.PI), 0, Math.sin(u * 13) * 0.3); hf = F.dizzy; }
          else if (duck) { b.squat(1.5); b.kk = 40; hf = F.effort; }
          else if (sp > 0.4) { b.run(ph[i], 0.35 + 0.6 * k, 0.1).r(0, -0.03 * load, 0, 0, 0, shake); hf = m >= 5 ? F.dizzy : ouch ? F.shock : F.effort; } else { b.idle(0.5).j(9, -0.16, 0, 0.06).j(12, -0.16, 0, -0.06).j(10, 0.3).j(13, 0.3).r(0, -0.02, 0, 0, 0, shake); hf = m >= 5 ? F.effort : live ? F.focus : F.idle; }
          b.Tg[3] = 0.52 + (reach ? 0.12 : 0) + (duck ? 0.2 : 0); b.Tg[4] *= 0.4; b.Tg[6] = -0.6; b.Tg[7] = 0;
          b.face = hf; b.at(x, 0, z, h); b.apply(dt);

          // 上面的選手：坐在背上，兩腿往前跨，位置跟著底下那個人的身體走
          a.z(); a.kk = 24; a.j(9, -1.25, 0, 0.62).j(12, -1.25, 0, -0.62).j(10, 0.85).j(13, 0.85).j(11, 0.35).j(14, 0.35).j(1, 0.1 - 0.1 * k).j(2, -0.04).r(0, Math.abs(Math.cos(ph[i])) * 0.03 * k, 0); const t = a.t, arms = (x1, z1, e1) => a.j(3, x1, 0, z1).j(6, x1, 0, -z1).j(4, e1).j(7, e1);
          if (res && win) { arms(-0.15, 2.5 + Math.sin(t * 14 + i) * 0.25, -0.3); a.j(2, -0.12); rf = F.happy; } else if (res) { a.j(1, 0.3, Math.sin(t * 1.3 + i) * 0.1).j(2, -0.4, Math.sin(t * 1.3 + i) * 0.25); arms(-0.4, 0.06, -0.2); rf = F.sad; }
          else if (rest) { a.j(2, 0, Math.sin(t * 0.7 + i) * 0.2); arms(-0.85, 0.12, -0.7); }
          else if (trip) { const q = clock * 15; a.j(1, 0.35, 0, Math.sin(q * 0.6) * 0.3).j(3, Math.sin(q) * 1.4 - 1.2, 0, 1.2).j(6, -Math.sin(q) * 1.4 - 1.2, 0, -1.2).j(4, -0.3).j(7, -0.3); a.kk = 40; rf = F.shock; }
          else if (duck) { a.j(1, 0.75).j(2, 0.42).r(0, -0.02, 0.06, 0.12); arms(-2.35, -0.22, -1.5); a.kk = 45; rf = F.effort; }
          else if (reach || (st.gcd[i] > 0.45 && st.joy[i] <= 0 && !ouch && !dump)) { const u = reach ? 1 : 0.6; a.j(1, 0.62 * u, 0.3 * u).j(2, -0.45 * u).r(0, 0.03, 0.12 * u, 0.16 * u); a.j(6, -1.75, 0, 0.12).j(7, -0.05).j(3, -1.35, 0, 0.05).j(4, -0.2); a.kk = 60; rf = F.effort; }
          else if (dump) { const u = 1 - st.dump[i] / 0.55; a.j(1, 0.75 * Math.sin(u * Math.PI)).j(2, 0.5 * Math.sin(u * Math.PI)); arms(-2.7, 0.1, -0.5); a.kk = 40; rf = F.happy; }
          else if (ouch) { a.j(1, -0.12, Math.sin(clock * 16) * 0.22).j(2, -0.1, Math.sin(clock * 16) * 0.3); arms(-2.75, -0.05, -1.15); a.kk = 40; rf = F.shock; }
          else if (m === 0) { if (st.nh[i] < 1) { a.j(1, -0.12).j(2, -0.3); arms(-2.7, 0.35, -0.2); rf = F.happy; } else { a.j(1, 0.2, Math.sin(t * 6) * 0.15).j(2, 0.1); arms(-2.75, -0.05, -1.15); rf = F.sad; } } // 光頭：摸頭；新帽子飛過來的時候伸手接
          else if (st.joy[i] > 0) { a.j(1, -0.05).j(3, -0.9, 0, 0.2).j(4, -0.6).j(6, -0.1, 0, -2.6 - Math.sin(clock * 20) * 0.25).j(7, -0.2); rf = F.happy; }
          else if (m >= 4) { arms(-2.65 + Math.sin(ph[i]) * 0.12, 0.28, -0.35); a.j(2, -0.08); rf = m >= 6 ? F.shock : F.effort; } // 帽子塔：兩手扶著
          else { arms(-1.0 + Math.sin(ph[i]) * 0.25 * k, 0.12, -0.75); rf = m >= 2 ? F.happy : sp > 0.5 ? F.effort : F.focus; }
          O.set(0, SEAT + (res ? 0.14 : 0), BACK).applyEuler(E.set(b.P[48], b.P[49], b.P[50])); O.y += b.P[46] + (b.P[3] - 0.52) * -0.2; O.applyAxisAngle(UP, h).multiplyScalar(SC); a.j(0, b.P[48] * 0.6, 0, b.P[50] * 0.8);
          a.face = rf; a.at(x + O.x, O.y, z + O.z, h); a.apply(dt); b.g.updateMatrixWorld(true); a.g.updateMatrixWorld(true); for (const q of [1, -1]) { a.bones[q > 0 ? 10 : 13].getWorldPosition(w); a.bones[q > 0 ? 11 : 14].getWorldPosition(v); b.grab(q, w.lerp(v, 0.55)); }
          for (const q of [a, b]) { q.mat.emissive.set(gold ? '#ffae00' : '#ffffff'); q.mat.emissiveIntensity = gold ? 0.2 + Math.sin(clock * 9) * 0.08 : live && st.inv[i] > 0.05 && st.joy[i] <= 0 && Math.sin(clock * 30) > 0 ? 0.04 : 0; }

          // 頭上的帽子塔：用彈簧算重心，跑起來往後甩、轉彎往外歪，越上面歪得越多
          if (dt) { const ax = U.clamp((vx - pvx[i]) / dt, -40, 40), az = U.clamp((vz - pvz[i]) / dt, -40, 40), e = Math.min(dt, 1 / 30); pvx[i] = vx; pvz[i] = vz; const kk = 70 - 34 * load, d = 6 - 2.6 * load; sx[i] += ((-ax * 0.9 - vx * 1.5) - lx[i] * kk - sx[i] * d) * e; sz[i] += ((-az * 0.9 - vz * 1.5) - lz[i] * kk - sz[i] * d) * e; lx[i] = U.clamp(lx[i] + sx[i] * e, -0.5, 0.5); lz[i] = U.clamp(lz[i] + sz[i] * e, -0.5, 0.5); }
          const hb = a.bones[2]; hb.getWorldPosition(w); V.root.worldToLocal(w); hb.getWorldQuaternion(Q2); const rise = 0.27 + 0.145 + HOLE[a.style], gr = Math.min(0.32, 0.05 + 0.05 * m); let yy = 0; O.set(0, 1, 0).applyQuaternion(Q2); let X = w.x + O.x * rise * SC, Y = w.y + O.y * rise * SC, Zz = w.z + O.z * rise * SC; const shown = Math.max(0, m - wait[i]), wob = live ? Math.sin(clock * 7 + i) * 0.012 * load : 0;
          for (let q = 0; q < shown; q++) { const c = q < own ? p.team : list[q - own], g = q * gr; AX.set(O.x + (lx[i] + wob) * g * 1.0, O.y, O.z + lz[i] * g * 1.0).normalize(); Q.setFromUnitVectors(UP, AX); E.set(0, h + Math.sin(q * 2.3 + i) * 0.22 * (q ? 1 : 0), 0); if (!q) Q.copy(Q2); else Q.multiply(Q2.setFromEuler(E)); hat(X, Y, Zz, c); if (!q) hb.getWorldQuaternion(Q2); const l = LIFT * SC; X += AX.x * l; Y += AX.y * l; Zz += AX.z * l; yy += AX.y * l; O.lerp(UP, 0.4); } Q.identity();
          if (gold) { top.position.set(X, Y - 0.08, Zz); top.scale.setScalar(SC * 1.05); top.rotation.set(lz[i] * 0.4, clock * 0.8, -lx[i] * 0.4); yy += 1; }
          tops[i].set(X, Y, Zz); up[i] = U.damp(up[i], -0.08 + yy / SC, 10, dt || 1);
          put(foot, x, 0.045, z, SC * (gold ? 1.25 : 1), gold ? '#ffd23f' : TC[p.team]);
          if (reach) { const u = 1 - st.gr[i] / GRAB; Q.setFromAxisAngle(UP, h); put(swipe, x, 1.25, z, 0.9 + 0.75 * U.easeOut(u), p.team ? '#cfe2ff' : '#ffd9d2'); Q.identity(); }
          if (trip) for (let q = 0; q < 4; q++) { const g = clock * 6 + (q / 4) * TAU; Q.setFromEuler(E.set(0, g * 2, 0)); put(stars, X + Math.cos(g) * 0.55, Y + 0.12 + Math.sin(g * 2) * 0.05, Zz + Math.sin(g) * 0.55, SC); Q.identity(); }
          if (live && m >= 5) for (let q = 0; q < 3; q++) { const u = (clock * 1.7 + q / 3 + i * 0.3) % 1, d = q % 2 ? 1 : -1; put(sweat, x + Math.cos(h) * d * (0.4 + u * 0.4) * SC, (1.35 + u * 0.35 - u * u * 0.9) * SC, z - Math.sin(h) * d * (0.4 + u * 0.4) * SC, SC * (1 - u * 0.5)); }
          if (live && m >= 5 && m === lead + own) put(rings, x, 0.05, z, SC * (0.8 + Math.sin(clock * 9) * 0.06), '#ffd23f'); // 全場帽子最多的人：腳下多一圈
          if (dt && live && sp > 3 && Math.floor(ph[i] / Math.PI) !== hy[i]) { hy[i] = Math.floor(ph[i] / Math.PI); const g = V.w(x, 0.06, z, w); V.fx.dust(g.x, g.y, g.z, 1, { s: 0.1, v: 0.6 }); }
        });

        // 飛行中的帽子
        for (let k = fly.length - 1; k >= 0; k--) {
          const f = fly[k]; f.t += dt; if (f.t < 0) { hat(f.x, f.y, f.z, f.c); continue; } const u = f.t / f.d; if (u >= 1 || !live) { if (f.i >= 0 && !f.pre) wait[f.i]--; else if (f.i < 0) pop[f.tm ?? (f.tx > 0 ? 1 : 0)] = 1; fly.splice(k, 1); continue; }
          const a = f.i >= 0 ? tops[f.i] : null, X = a ? a.x : f.tx, Y = a ? a.y : f.ty, z = a ? a.z : f.tz; Q.setFromEuler(E.set(f.t * f.sp * (1 - u), f.t * 9, 0)); hat(U.lerp(f.x, X, u), U.lerp(f.y, Y, u) + Math.sin(u * Math.PI) * f.arc, U.lerp(f.z, z, u), f.c); Q.identity();
        }
        // 地上的帽子：滾的時候翻，停下來就擺正
        if (live) for (const g of st.g) {
          let q = rot.get(g.id); if (!q) rot.set(g.id, (q = new T.Quaternion().setFromAxisAngle(UP, g.a))); const sp = Math.hypot(g.vx, g.vz); if (dt && (sp > 0.7 || g.y > 0.3) && g.c < 2) { AX.set(g.vz, 0.4, -g.vx).normalize(); q.premultiply(Q2.setFromAxisAngle(AX, Math.max(3, sp * 2.6) * dt)); } else if (dt) q.slerp(Q2.setFromAxisAngle(UP, g.a + (g.c === 2 ? clock * 1.5 : 0)), U.sat(dt * 9));
          Q.copy(q); const tilt = 1 - Math.abs(AX.set(0, 1, 0).applyQuaternion(q).y); hat(g.x, g.y + 0.1 + tilt * 0.35, g.z, g.c, SC * 1.05); Q.identity(); put(rings, g.x, 0.04, g.z, 0.62 + (g.y > 1 ? g.y * 0.08 : Math.sin(clock * 6 + g.id) * 0.04), g.c === 2 ? '#ffe27a' : '#ffffff');
        }
        // 箱子裡的帽子：越存越滿，滿出來變一座小山；結果畫面整箱倒在地上
        for (const t of [0, 1]) {
          const o = boxes[t], s = t ? 1 : -1, n = Math.min(64, st.box[t].length); pop[t] = Math.max(0, pop[t] - dt * 4); const k = Math.sin(pop[t] * Math.PI) * 0.12; o.scale.set(1 + k, 1 - k, 1 + k);
          if (res) { const X = s * (big > 4 ? 8.6 : 1.05 + big * 1.6 + 0.75), z0 = big > 4 ? 0.5 : 0.4; o.position.set(X + s * 0.75, 0.5, z0 - 0.35); o.rotation.set(0, 0, s * 1.45); for (let q = 0; q < n; q++) { const e = heap[q]; Q.setFromEuler(E.set(Math.sin(q * 3.1) * 0.35, q * 1.9, Math.cos(q * 2.3) * 0.35)); hat(X - s * 0.35 + Math.cos(e.a) * e.r, 0.08 + e.y, z0 + 0.35 + Math.sin(e.a) * e.r * 0.8, st.box[t][q], 1.05); Q.identity(); } }
          else { o.position.set(s * bx, 0, -0.15); o.rotation.set(0, 0, 0); for (let q = 0; q < n; q++) { const e = pile[t][q]; Q.setFromEuler(E.set(e.b, e.a, e.c)); hat(s * bx + e.x, e.y, -0.15 + e.z, st.box[t][q], 0.92); Q.identity(); } }
        }
        // 校長的帽子
        const Gd = st.gold, fall = live && Gd.s === 1; top.visible = live && Gd.s >= 1 && Gd.s <= 3; chute.visible = fall; goldM.emissiveIntensity = 0.2 + Math.sin(clock * 8) * 0.1;
        if (fall) { const u = Gd.t / FALL, y = 7.5 * (1 - u) ** 1.3; top.position.set(Gd.x, y + 0.05, Gd.z); top.scale.setScalar(1.5); top.rotation.set(0, clock * 2, Math.sin(clock * 5) * 0.18 * (1 - u)); chute.position.set(Gd.x, y + 2.9, Gd.z); chute.rotation.set(0, 0, Math.sin(clock * 5) * 0.12); put(rings, Gd.x, 0.05, Gd.z, 1, '#ffb020'); put(rings, Gd.x, 0.052, Gd.z, 1 + 3 * (1 - u), '#ffd23f'); put(halo, Gd.x, 0.044, Gd.z, 1.1 + u * 0.4, '#ffc21a'); }
        else if (live && Gd.s === 2) { top.position.set(Gd.x, 0.25 + Math.sin(clock * 4) * 0.12, Gd.z); top.scale.setScalar(1.5); top.rotation.set(0, clock * 1.6, 0.12); put(rings, Gd.x, 0.05, Gd.z, 1.1 + Math.sin(clock * 7) * 0.1, '#ffd23f'); put(halo, Gd.x, 0.044, Gd.z, 1.5, '#ffc21a'); }
        if (top.visible) { if (Gd.s === 3) put(halo, st.x[Gd.by], 0.044, st.z[Gd.by], 1.5 + Math.sin(clock * 7) * 0.12, '#ffc21a'); if (dt) { const g = V.w(top.position.x, top.position.y + 0.4, top.position.z, w); V.fx.pop(g.x + (env.rng() - 0.5) * 0.9, g.y, g.z, '#ffe27a', 1, { v: 0.8, up: 1.2, g: 0.5, s: 0.05 }); } }
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }

        // 兩邊發帽子的老師
        T2.forEach((a, t) => { const s = t ? 1 : -1; tossT[t] = Math.max(0, tossT[t] - dt); a.update(dt); a.at(res ? s * (big > 4 ? 6.2 : 2.6 + big) : s * (HW + 1.2), -FL, res ? -3.2 : 0.75, res ? 0 : -s * 1.2); if (res) a.cheer(5); else if (tossT[t] > 0) a.toss(1 - tossT[t] / 0.5); else if (cheer > 0) a.cheer(8); else a.idle(1).j(6, -0.9, 0, -0.2).j(7, -1.2); a.face = res || cheer > 0 || tossT[t] > 0 ? F.happy : F.focus; a.apply(dt); a.g.visible = !res || big <= 4; });
        if (live) { const t = N > 6 ? HW + 1.5 : U.clamp(wide + 2.4, HW + 0.5, HW + 1.5); half = U.damp(half, t, 1.6, dt); } else half = HW + 1.5;
        V.world.excite = rest ? 0.15 : res ? 0.9 : cheer > 0 || st.t > 50 ? 1 : 0.5;
      },
      cam(st, mode) {
        if (mode === 'result') { const d = big > 4 ? 17.5 : big > 2 ? 16 : big > 1 ? 11.5 : 10; V.lens(d, 16, 0.12); return V.shot([0, big > 4 ? 6.6 : 2.2 + d * 0.1, 0.5 + d], [0, big > 4 ? 2 : 2.05, 0.2], 40); }
        const d = half / 0.5436 + HD * 0.52, e = mode === 'play' ? 0.7 : 0.4; V.lens(d, 28, 0.05); const y = mode === 'play' ? 0.9 : 0.6, z = mode === 'play' ? (N <= 6 ? -1.5 : -0.6) : N > 8 ? 1.1 : 0.2; return V.shot([0, y + d * Math.sin(e), z + d * Math.cos(e)], [0, y, z], 34);
      },
      names: true, end() { for (const j of junk) j.dispose(); },
    };
  },
};
