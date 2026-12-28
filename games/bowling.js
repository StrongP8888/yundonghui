// 保齡球：揮手機把球滾出去；球在滾的時候歪手機，球真的會跟著彎，人也會跟著歪到快跌倒。
// 街機邏輯：操作只有「歪」和「揮」、球一出手就有事做（全場一起歪）、最後一支瓶搖半天才倒、連三次全倒有火雞、最後 10 秒大球瓶讓落後的隊翻盤。
// 體感項目：手機直拿。球在手上時左右傾斜＝選位置；揮＝出手；球在滾的時候傾斜＝讓球轉彎。
const SECS = 50, LEN = 13, FIN = 10, GUT = 0.42, MIDW = 0.5; // 總秒數、犯規線到第一支瓶幾公尺、最後幾秒出大球瓶、球溝寬、兩條球道中間的檯子多寬
const BR = 0.24, PR = 0.15, PH = 0.95, SX = 0.24, SZ = 0.42, PITCH = 1.4; // 球半徑、瓶半徑、瓶高、同一排左右差半格、前後排距離、一組瓶佔多寬
const DECK = -LEN - SZ * 2 - 0.42, PIT = DECK - 1.15; // 球瓶區後緣、最後面的布幕（z 往畫面深處是負的）
const V0 = 7, V1 = 12, CURVE = 0.135, WALK = 4.6; // 球速範圍、傾斜到底時球往旁邊跑的斜率（整條球道大約偏 1.5 公尺）、選位置的走速
const RERACK = 1.2, STALE = 6, SWEEP = 0.5, DROP = 0.42; // 打光後幾秒補新的、殘瓶幾秒後重擺、掃瓶桿掃多久、新瓶放下來多久
const BIGHP = [5, 9, 13, 18, 20, 24, 26, 28]; // 大球瓶要砸幾下，照該隊人數查。量過電腦選手最後 10 秒砸得到幾下，取大約三場有兩場砸得倒的數字，人數不同的兩隊機會才一樣
const HALF = 0.5, BIGPT = 5; // 看板分數＝平均每人得分的一半（一對一打得好會超過 100 分，看板只有兩位數）；砸倒大球瓶全隊直接加幾分
const FAIR = [1.046, 1.04, 0.971, 1.001, 1.015, 0.977, 0.987, 0.941]; // 人數不同時的校正：同樣的實力，人多的隊每人平均會多倒幾瓶（旁邊的人會幫忙清殘瓶、彈出去的瓶會掃到隔壁那組）。量過 1 到 8 人各幾百場，除回去，五個人對四個人才公平
const TRI = [[0, 0], [-SX, -SZ], [SX, -SZ], [-SX * 2, -SZ * 2], [0, -SZ * 2], [SX * 2, -SZ * 2]]; // 六支瓶的位置：1、2、3 排

export default {
  id: 'bowling', name: '保齡球', tag: '歪手機球會彎', mode: 'swing', secs: SECS, time: 'late', at: '17:20', place: { x: 0, z: 2, ry: 0 }, replay: false, late: true, open: true, lift: 0,
  how: '揮手機把球滾出去。球在滾的時候歪手機，球會轉彎',
  awards: [['全倒王', 'bwStrike', 3, n => `打出 ${n} 次全倒`], ['洗溝大師獎', 'bwGutter', 4, n => `洗溝 ${n} 次`], ['火雞獎', 'bwTurkey', 1, n => `連三次全倒 ${n} 回`]],

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), Z = (v = 0) => ps.map(() => v), idx = p => team[p.team].indexOf(p);
    const W = n.map(k => (k === 1 ? 3.4 : k * PITCH + 0.3)), CX = [-(MIDW / 2 + GUT + W[0] / 2), MIDW / 2 + GUT + W[1] / 2], slot = (tm, k) => CX[tm] + (k - (n[tm] - 1) / 2) * PITCH; // 每隊一條球道，人越多越寬，球瓶也越多組
    // 選手：px 站的位置、v 走速、tx 手機傾斜、ln 身體歪多少（平滑過的）、sw 出手後幾秒、joy 全倒慶祝、sad 洗溝抱頭、wb 自己打的最後一支瓶還在搖幾秒、run 目前連續幾次全倒
    // 球（一人一顆）：bs 0 在手上、1 在滾、2 掉進溝裡、3 打到大球瓶彈回來、4 等下一顆；bx/by/bz 位置，bv 前進速度，bw 橫向速度，bd 這顆球天生偏多少，bt 滾了幾秒
    // 球瓶組 g：s 0 可以打、1 掃瓶、2 放新瓶、3 收起來（大球瓶佔了位置）；t 這個階段過了幾秒、h 第一次被打到後過了幾秒（-1 還沒）、k 打倒的是哪一球（-1 還沒、-2 不只一球）、d 打光後幾秒、p 六支瓶
    // 瓶：s 0 站著、1 搖晃中、2 倒了、3 不見了、4 正在放下來；th 倒下的角度、a 往哪個方向倒、t 搖晃剩幾秒、tt 一共要搖幾秒、f 搖完會不會倒、au 金瓶、k 被哪一球碰的
    // big：大球瓶 { x, z, R 半徑, H 高, hp, max, t 升起後幾秒, hit 上次被打後幾秒, down 倒下後幾秒（-1 還站著） }；tk：火雞開始跑的時間；pk 火雞探頭；ev：給畫面放特效用的事件
    const st = {
      t: 0, fin: false, pts: [0, 0], bon: [0, 0], str: [0, 0], tk: [-99, -99], pk: [0, 0], fell: [-99, -99], px: ps.map(p => slot(p.team, idx(p))), v: Z(), tx: Z(), ln: Z(), sw: Z(9), pw: Z(), joy: Z(), sad: Z(), wb: Z(), run: Z(), wait: Z(),
      bs: Z(), bx: Z(), by: Z(BR), bz: Z(), bv: Z(), bw: Z(), bd: Z(), bt: Z(), g: [], big: [null, null], ev: [],
    };
    const own = Z(), rec = new Map(), hist = ps.map(() => []), tidOf = Z(-1); let tid = 0, eid = 0;
    const log = { thr: 0, pins: 0, strike: 0, gut: 0, miss: 0, turkey: 0, wob: 0, wobFall: 0, bigDown: 0, bigHit: 0, dev: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, y, z, i = -1, tm = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, y, z, i, tm, o }); if (st.ev.length > 30) st.ev.shift(); };
    const rack = g => { g.x = slot(g.tm, g.c) + (rng() * 2 - 1) * (n[g.tm] === 1 ? 1.0 : 0.08); g.h = -1; g.k = -1; g.d = -1; const au = rng() < 0.25 ? Math.floor(rng() * 6) : -1; g.p = TRI.map(([x, z], j) => ({ x: g.x + x, y: 0, z: -LEN + z, vx: 0, vy: 0, vz: 0, s: 4, th: 0, a: 0, w: 0, t: 0, tt: 0, f: 0, au: j === au ? 1 : 0, k: -1, by: -1 })); }; // 只有一組瓶的時候，每次擺的位置差比較多，才有東西可以瞄
    for (const tm of [0, 1]) for (let c = 0; c < team[tm].length; c++) { const g = { tm, c, s: 0, t: 0, x: 0, h: -1, k: -1, d: -1, hide: 0, p: [] }; rack(g); for (const q of g.p) q.s = 0; st.g.push(g); }

    const up = q => q.s === 0 || q.s === 1, left = g => g.p.reduce((s, q) => s + (up(q) ? 1 : 0), 0);
    const give = (i, v) => { st.pts[ps[i].team] += v; own[i] += v; };
    const strike = (g, r) => {
      const i = r.i, p = ps[i]; r.st = true; r.pop = true; give(i, 3); st.str[p.team]++; st.joy[i] = 1.15; log.strike++; env.note(p, 'bwStrike'); env.pop(p, '全倒！', 'big'); env.fx(p, 'good', '全倒！'); env.sfx('good'); env.sfx('ding'); ev('strike', g.x, 0.6, -LEN - SZ, i, p.team);
      const h = hist[i], m = r.no; h[m] = 1; let a = m, b = m; while (h[a - 1] === 1) a--; while (h[b + 1] === 1) b++; const len = b - a + 1; st.run[i] = b === h.length - 1 || b >= h.length - 2 ? len : 0;
      if (len >= 3) { for (let q = a; q <= b; q++) h[q] = 2; st.run[i] = 0; give(i, 5); st.tk[p.team] = st.t; log.turkey++; env.note(p, 'bwTurkey'); env.pop(p, '火雞！', 'big'); env.fx(p, 'good', '火雞！+5'); env.sfx('horn'); env.sfx('boost'); ev('turkey', g.x, 1, PIT + 0.5, i, p.team); } // 連三次全倒叫「火雞」，是保齡球真的術語
    };
    const knock = (g, q, vx, vz, k) => { // 一支瓶被打倒
      const sp = Math.hypot(vx, vz); Object.assign(q, { s: 2, vx, vz, vy: 0.9 + Math.min(2.6, sp * 0.3) + rng() * 0.5, a: Math.atan2(vx, vz), w: 5 + sp * 0.8, k }); const r = rec.get(k); g.k = g.k === -1 || g.k === k ? k : -2; if (g.h < 0) g.h = 0;
      if (r) { const v = q.au ? 3 : 1; r.n++; r.p += v; give(r.i, v); log.pins++; if (q.au) { env.sfx('ding'); env.fx(ps[r.i], 'good', '金瓶！+3'); ev('gold', q.x, 0.6, q.z, r.i, g.tm); } } if (g.d < 0 && left(g) === 0) { g.d = 0; if (r && g.k === k) strike(g, r); }
    };
    const wobble = (g, q, k, long) => { q.s = 1; q.k = k; q.by = rec.get(k)?.i ?? -1; q.a = rng() * 6.283; q.tt = q.t = long ? 0.8 + rng() * 0.7 : 0.45 + rng() * 0.35; q.f = rng() < 0.55 ? 1 : 0; if (g.h < 0) g.h = 0; if (long) { log.wob++; if (q.by >= 0) st.wb[q.by] = q.t; ev('wob', q.x, 0.5, q.z, rec.get(k)?.i ?? -1, g.tm); env.sfx('tick'); } }; // 要倒不倒：搖完才知道
    const done = i => { // 一顆球結束：跳出這一球的成績
      const r = rec.get(tidOf[i]), p = ps[i]; if (!r) return; r.end = st.t;
      for (const g of st.g) if (g.tm === p.team && g.s === 0 && g.p.some(q => q.k === r.id)) { const L = g.p.filter(up); if (L.length === 1 && L[0].s === 0 && L[0].k !== r.id && rng() < 0.6) wobble(g, L[0], r.id, true); } // 只剩最後一支：多半還會搖一下吊人胃口
    };
    const back = (i, w) => { st.bs[i] = 4; st.wait[i] = w; env.pads(); };
    const bigHit = (i, B) => {
      const p = ps[i], tm = p.team; B.hp--; B.hit = 0; give(i, 1); log.bigHit++; const r = rec.get(tidOf[i]); if (r) { r.n++; r.pop = true; } env.pop(p, '+1', 'good'); env.fx(p, 'good', B.hp > 0 ? `還差 ${B.hp} 下` : '砸倒了！'); env.sfx('bump'); env.sfx('boing'); ev('big', st.bx[i], 0.5, st.bz[i], i, tm);
      st.bs[i] = 3; st.wait[i] = 0.28; st.bv[i] = -5; st.bw[i] = (rng() - 0.5) * 4;
      if (B.hp <= 0) { B.down = 0; st.fell[tm] = st.t; st.bon[tm] += BIGPT; log.bigDown++; for (const q of team[tm]) { st.joy[q.i] = 1.6; env.fx(q, 'good', `大球瓶倒了！+${BIGPT}`); } env.pop(p, '砸倒了！', 'big'); env.sfx('kill'); env.sfx('win'); ev('fell', B.x, 1, B.z, i, tm); env.pads(); }
    };

    const bt = ps.map(() => ({ sk: rng(), w: rng() * 0.9, g: -1, c: 0, ox: 0, e: 0, pw: 0.5, max: 0, bad: 0, u: 0 })), nut = { steer: true };
    const avg = t => (st.pts[t] / n[t]) * HALF * (FAIR[n[t] - 1] ?? 0.94) + st.bon[t];
    return {
      st, W, CX, log, bt, nut, get over() { return false; },
      // 隊伍分數＝平均每個人打倒幾分的一半（人數不同也公平，一對一也不會超過兩位數），大球瓶的 5 分是全隊直接加
      hud() { const f = tm => st.t - st.fell[tm] > 0.9 && st.t - st.fell[tm] < 2.4, tk = [0, 1].find(t => st.t - st.tk[t] < 1.6), a = Math.min(99, Math.floor(avg(0))), b = Math.min(99, Math.floor(avg(1))), o = { a, b, unit: '分' }; return tk != null ? { ...o, say: '火雞！', tone: 'yel' } : f(0) ? { ...o, say: `紅隊 +${BIGPT}`, tone: 'red' } : f(1) ? { ...o, say: `白隊 +${BIGPT}`, tone: 'white' } : st.t > SECS - FIN - 2 && st.t < SECS - FIN + 0.2 ? { ...o, say: '大球瓶', tone: 'yel' } : { ...o, say: '', tone: '' }; },
      pad(p) {
        const i = p.i, s = st.bs[i], o = { mode: 'any', lr: '丟！' }, B = st.big[p.team], big = B && B.down < 0;
        return s === 1 ? { ...o, big: '歪', tone: 'go', hint: '歪手機，球會轉彎' } : s === 2 ? { ...o, big: '溝', tone: 'stop', hint: '洗溝了，零分' } : st.run[i] === 2 ? { ...o, big: '丟', tone: 'next', hint: '再一次全倒就是火雞' } : { ...o, big: s ? '等' : '丟', tone: big ? 'next' : '', hint: big ? `砸大球瓶！還差 ${B.hp} 下` : '左右歪選位置，揮出去' };
      },
      input(p, e) {
        const i = p.i; if (e.k !== 'swing' || st.bs[i] !== 0) return; const k = K.clamp(e.p, 0, 1), v = K.lerp(V0, V1, k) * (st.fin ? 1.4 : 1);
        tidOf[i] = ++tid; const no = hist[i].length; hist[i].push(0); rec.set(tid, { id: tid, i, no, n: 0, p: 0, st: false, pop: false, end: -1 }); if (rec.size > 80) rec.delete(rec.keys().next().value);
        st.bs[i] = 1; st.bx[i] = st.px[i]; st.bz[i] = 0; st.by[i] = BR; st.bv[i] = v; st.bw[i] = 0; st.bt[i] = 0; st.bd[i] = K.gauss(rng) * (0.36 + 0.5 * k * k) / LEN; /* 揮越大力越快，但也越容易飄 */ st.sw[i] = 0; st.pw[i] = k; st.joy[i] = 0; st.v[i] = 0; log.thr++;
        env.sfx('throw'); env.sfx('soft'); ev('throw', st.px[i], 0.1, 0, i, p.team, k); env.pads();
      },
      analog(p, a) { st.tx[p.i] = a.x || 0; },

      bot(p, dt) {
        const i = p.i, b = bt[i], tm = p.team, B = st.big[tm], big = B && B.down < 0 && B.t > 0.2; let x = 0;
        if (st.bs[i] === 0) { // 挑瓶最多、又不太遠的那一組，走到大概對準的地方就揮
          b.w -= dt; b.max += dt; if ((b.c -= dt) <= 0) {
            b.c = 0.45; let best = null, bs = -99; for (let k = 0; k < st.g.length; k++) { const g = st.g[k]; if (g.tm !== tm || g.s === 3 || g.hide) continue; const c = g.s ? 5 : left(g); if (!c) continue; const s = c - Math.abs(g.x - st.px[i]) * 1.6 - team[tm].reduce((q, o) => q + (o === p ? 0 : (bt[o.i].g === k ? 1.6 : 0) + (st.bs[o.i] === 1 && Math.abs(st.px[o.i] - g.x) < 0.8 ? 1.2 : 0)), 0) + (b.g === k ? 1.2 : 0) + rng() * 0.8; if (s > bs) { bs = s; best = k; } }
            if (big && Math.abs(B.x - st.px[i]) < B.R + 3.2) best = -2; if (best !== b.g) { b.g = best ?? -1; b.ox = K.gauss(rng) * (0.5 - 0.2 * b.sk); }
          }
          const g = st.g[b.g], aim = b.g === -2 ? B.x : g ? (left(g) && left(g) < 5 ? g.p.filter(up).reduce((s, q) => s + q.x, 0) / left(g) : g.x) : st.px[i], d = (b.g === -2 ? K.clamp(aim - st.px[i], -0.6, 0.6) * (Math.abs(aim - st.px[i]) > B.R + 2.5 ? 1 : 0) : aim + b.ox - st.px[i]); x = K.clamp(d * 2.6, -1, 1); if (Math.abs(d) < 0.08) x = 0; if (st.wb[i] > 0) { x = 0; b.w = Math.max(b.w, 0.1); b.max = 0; } // 最後一支還在搖：站著看
          if (b.w <= 0 && (Math.abs(d) < 0.16 || b.max > 1.9) && (b.g !== -1 || b.max > 2.4)) { b.tx = aim; b.e = K.gauss(rng) * (0.34 - 0.18 * b.sk); b.bad = rng() < 0.2 - 0.12 * b.sk ? (rng() < 0.5 ? -1 : 1) : 0; b.u = 0; this.input(p, { k: 'swing', p: K.clamp(0.45 + K.gauss(rng) * 0.22, 0.05, 1) }); b.w = (0.5 + rng() * 1.1) * (st.fin ? 0.35 : 1); b.max = 0; b.g = -1; b.c = 0; b.x = 0; }
        } else if (st.bs[i] === 1 && nut.steer) { // 球在滾：修方向，但看得不準、反應慢半拍；技術差的偶爾會整個歪過頭
          if ((b.u -= dt) <= 0) { b.u = 0.12 + rng() * 0.12; const rest = Math.max(1.5, LEN + st.bz[i]), miss = b.tx + b.e - (st.bx[i] + (st.bw[i] / st.bv[i]) * rest * 0.5); b.x = b.bad ? b.bad : K.clamp((miss / rest / CURVE) * (1.5 + rng() * 0.8), -1, 1); if (st.bz[i] < -LEN + 1) b.x *= 0.6; } x = b.x || 0;
        } if (st.bs[i] >= 2) b.w = Math.max(b.w, 0.12); this.analog(p, { x, n: 0 });
      },

      update(dt) {
        st.t += dt; if (!st.fin && st.t >= SECS - FIN) { // 最後 10 秒：中間的球瓶收掉，升起大球瓶
          st.fin = true; env.sfx('boost'); env.sfx('horn'); for (const tm of [0, 1]) { if (!team[tm].length) continue; const k = n[tm], R = 0.52 + 0.06 * k, hp = BIGHP[Math.min(8, k) - 1]; st.big[tm] = { x: CX[tm], z: -LEN - 0.35, R, H: 2 + 0.13 * k, hp, max: hp, t: -0.55, hit: 9, down: -1 }; for (const g of st.g) if (g.tm === tm && Math.abs(slot(tm, g.c) - CX[tm]) < R + 0.66) { g.hide = 1; if (g.s === 0) { g.s = 1; g.t = 0; } } } env.pads();
        }
        for (const tm of [0, 1]) { const B = st.big[tm]; if (B) { const a = B.t; B.t += dt; B.hit += dt; if (a < 0 && B.t >= 0) { env.sfx('thud'); ev('rise', B.x, 0.2, B.z, -1, tm); } if (B.down >= 0) { B.down += dt; if (B.down > 1.5) for (const g of st.g) if (g.tm === tm && g.hide) { g.hide = 0; rack(g); g.s = 2; g.t = 0; } } } st.pk[tm] = team[tm].some(p => st.run[p.i] === 2) ? 1 : 0; }

        for (const p of ps) {
          const i = p.i, tm = p.team, s = st.bs[i], hw = W[tm] / 2; st.sw[i] += dt; st.joy[i] = Math.max(0, st.joy[i] - dt); st.sad[i] = Math.max(0, st.sad[i] - dt); st.wb[i] = Math.max(0, st.wb[i] - dt);
          const roll = s === 1, t = roll && st.bt[i] < 0.12 ? 0 : st.tx[i]; st.ln[i] += ((roll ? t : 0) - st.ln[i]) * (1 - Math.exp(-dt * 8)); // 剛揮完那一瞬間手機角度很亂，先不算
          st.v[i] += ((s === 0 || s === 4 ? st.tx[i] * WALK : 0) - st.v[i]) * (1 - Math.exp(-dt * 13)); st.px[i] = K.clamp(st.px[i] + st.v[i] * dt, CX[tm] - hw + 0.28, CX[tm] + hw - 0.28);
          if (s === 4) { st.wait[i] -= dt; if (st.wait[i] <= 0 && st.sad[i] <= 0) { st.bs[i] = 0; env.pads(); } continue; }
          if (s === 3) { st.wait[i] -= dt; st.bx[i] += st.bw[i] * dt; st.bz[i] -= st.bv[i] * dt; st.by[i] += (st.wait[i] - 0.1) * 14 * dt; if (st.wait[i] <= 0) { done(i); back(i, 0.05); } continue; }
          if (!roll && s !== 2) continue; st.bt[i] += dt;
          if (roll) {
            const v = st.bv[i], want = (st.ln[i] * CURVE * (st.fin ? 2.1 : 1) + st.bd[i]) * v; st.bw[i] += (want - st.bw[i]) * (1 - Math.exp(-dt * 6)); st.bx[i] += st.bw[i] * dt; st.bz[i] -= v * dt;
            const x = st.bx[i], z = st.bz[i], off = x - CX[tm];
            if (Math.abs(off) > hw + 0.04 && z > DECK) { st.bs[i] = 2; st.bw[i] = 0; st.bv[i] = v * 1.05; st.sad[i] = 0.95; st.run[i] = 0; log.gut++; const r = rec.get(tidOf[i]); if (r) r.pop = true; env.note(p, 'bwGutter'); env.pop(p, '洗溝', 'bad'); env.fx(p, 'bad', '洗溝！零分'); env.sfx('bad'); env.sfx('fall'); ev('gut', x, 0, z, i, tm); env.pads(); continue; }
            const B = st.big[tm]; if (B && B.t > 0.15 && B.down < 0 && Math.hypot(x - B.x, z - B.z) < B.R * 0.8 + BR) { bigHit(i, B); continue; }
            if (z < -LEN + 0.6) for (const g of st.g) { if (g.tm !== tm || g.s !== 0 || Math.abs(g.x - x) > 1.1) continue; for (const q of g.p) { if (!up(q)) continue; const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz); if (d > BR + PR || d < 1e-4) continue; const nx = dx / d, nz = dz / d, vn = st.bw[i] * nx - v * nz; if (vn <= 0) continue;
              if (!rec.get(tidOf[i])?.n) { env.sfx('crack'); env.sfx('bump'); ev('hit', x, 0.35, z, i, tm, v); }
              if (vn < v * 0.3 && q.k !== tidOf[i]) { if (q.s === 0) wobble(g, q, tidOf[i], left(g) === 1); continue; } if (q.s === 1 && vn < v * 0.3) continue;
              const j = (rng() - 0.5) * 1.35, c = Math.cos(j), s2 = Math.sin(j), f = vn * (0.58 + rng() * 0.2); st.bw[i] -= nx * vn * 0.05; knock(g, q, (nx * c - nz * s2) * f, (nz * c + nx * s2) * f, tidOf[i]); } }
          } else { st.by[i] = Math.max(BR - 0.12, st.by[i] - dt * 2.2); const side = Math.sign(st.bx[i] - CX[tm]); st.bx[i] = K.damp(st.bx[i], CX[tm] + side * (hw + GUT / 2), 14, dt); st.bz[i] -= st.bv[i] * dt; }
          if (st.bz[i] < PIT + 0.35) { const r = rec.get(tidOf[i]); if (roll) { done(i); env.sfx('thud'); if (r && !r.n) { log.miss++; st.run[i] = 0; } } back(i, st.fin ? 0.1 : 0.6); }
        }
        for (const p of ps) for (const o of team[p.team]) { const i = p.i, j = o.i; if (j <= i) continue; const d = st.px[j] - st.px[i];
          if (st.bs[i] === 1 && st.bs[j] === 1) { const x = st.bx[j] - st.bx[i], z = st.bz[j] - st.bz[i], q = Math.hypot(x, z); if (q < BR * 2 && q > 1e-3) { const k = ((BR * 2 - q) / 2) * (x < 0 ? -1 : 1); st.bx[i] -= k; st.bx[j] += k; } } // 兩顆球碰在一起就互相擠開
          const a = st.bs[i] === 1 ? 0 : 1, b = st.bs[j] === 1 ? 0 : 1; if (a + b && Math.abs(d) < 0.95) { const k = (0.95 - Math.abs(d)) * dt * 4 * (d < 0 ? -1 : 1), h0 = W[p.team] / 2 - 0.28; st.px[i] = K.clamp(st.px[i] - k * a, CX[p.team] - h0, CX[p.team] + h0); st.px[j] = K.clamp(st.px[j] + k * b, CX[p.team] - h0, CX[p.team] + h0); } } // 選位置的人太近會輕輕推開，名牌才不會疊在一起

        // 成績字：球過了之後等瓶子倒得差不多再跳，全倒的時候只跳「全倒」
        for (const r of rec.values()) { if (r.pop || r.end < 0 || st.t < r.end + 0.12) continue; r.pop = true; const p = ps[r.i]; if (r.no === hist[r.i].length - 1 || !r.n) st.run[r.i] = 0; if (r.n) { env.pop(p, '+' + r.p, r.p >= 5 ? 'good' : ''); env.fx(p, 'go', `倒 ${r.n} 瓶`); } else { env.pop(p, '沒中', 'bad'); env.fx(p, 'bad', '沒中'); } }

        for (const g of st.g) {
          const hw = W[g.tm] / 2; let shaky = false; if (g.h >= 0) g.h += dt; if (g.d >= 0) g.d += dt;
          for (const q of g.p) {
            if (q.s === 1) { q.t -= dt; shaky = true; if (q.t <= 0) { if (q.f) { if (q.tt >= 0.8) log.wobFall++; env.sfx('soft'); knock(g, q, Math.sin(q.a) * 0.7, Math.cos(q.a) * 0.7, q.k); const r = rec.get(q.k); if (r && r.pop && !r.st) env.pop(ps[r.i], '倒了！', 'good'); } else { q.s = 0; const r = rec.get(q.k); if (r && q.tt >= 0.8) env.pop(ps[r.i], '不倒…', 'bad'); } } continue; }
            if (q.s !== 2) continue; const sp = Math.hypot(q.vx, q.vz); q.th = Math.min(1.5708, q.th + q.w * dt);
            if (q.y > 0 || q.vy > 0) { q.vy -= 11 * dt; q.y = Math.max(q.z < DECK ? -0.12 : 0, q.y + q.vy * dt); if (q.y <= 0 && q.z >= DECK && q.vy < 0) q.vy = q.vy < -1.6 ? -q.vy * 0.35 : 0; } else if (q.z < DECK) q.y = Math.max(-0.12, q.y - dt * 3);
            if (sp > 0.02) { const f = Math.max(0, sp - (q.y > 0.02 ? 0.6 : 4.6) * dt) / sp; q.vx *= f; q.vz *= f; q.x += q.vx * dt; q.z += q.vz * dt; if (Math.abs(q.x - CX[g.tm]) > hw + 0.2) { q.x = CX[g.tm] + Math.sign(q.x - CX[g.tm]) * (hw + 0.2); q.vx *= -0.4; } if (q.z < PIT + 0.25) { q.z = PIT + 0.25; q.vz *= -0.15; } }
            if (sp > 0.7 && q.y < 0.75) for (const o of st.g) { if (o.tm !== g.tm || o.s !== 0 || Math.abs(o.x - q.x) > 1.2) continue; for (const e of o.p) { if (!up(e) || e === q) continue; const dx = e.x - q.x, dz = e.z - q.z, d = Math.hypot(dx, dz), R = PR * 2 - 0.03; if (d > R || d < 1e-4) continue; const nx = dx / d, nz = dz / d, vn = q.vx * nx + q.vz * nz; if (vn <= 0.25) continue; if (vn < 1.7) { if (e.s === 0 && e.k !== q.k) wobble(o, e, q.k, left(o) === 1); continue; } q.vx -= nx * vn * 0.6; q.vz -= nz * vn * 0.6; knock(o, e, nx * vn * 0.8, nz * vn * 0.8, q.k); } } // 倒的瓶撞到旁邊的瓶
          }
          if (g.s === 0) { const busy = ps.some(p => p.team === g.tm && st.bs[p.i] === 1 && st.bz[p.i] < -5 && Math.abs(st.bx[p.i] - g.x) < 1.4); if (!shaky && ((g.d >= 0 && g.d > RERACK - SWEEP - DROP) || (g.h > STALE && !busy))) { g.s = 1; g.t = 0; env.sfx('whoosh'); } } // 有球正要滾到，就先不掃
          else if (g.s === 1) { g.t += dt; const bz = K.lerp(-LEN + 0.42, PIT + 0.3, K.sat(g.t / SWEEP)); for (const q of g.p) { if (q.s === 3) continue; if (q.z > bz - 0.1) { if (up(q)) { q.s = 2; q.k = -1; q.a = Math.PI + (rng() - 0.5); q.w = 5; } q.z = bz - 0.1; q.vz = 0; } if (g.t >= SWEEP) q.s = 3; } if (g.t >= SWEEP) { g.t = 0; if (g.hide) g.s = 3; else { rack(g); g.s = 2; } } }
          else if (g.s === 2) { g.t += dt; if (g.t >= DROP) { g.s = g.hide ? 1 : 0; g.t = 0; for (const q of g.p) q.s = 0; env.sfx('soft'); } }
        }
      },
      score() { const v = [0, 1].map(t => Math.floor(avg(t)) + Math.min(0.9, (st.str[t] / n[t]) * 0.01) + (avg(t) % 1) * 1e-4); return { team: v, show: [0, 1].map(t => String(Math.min(99, Math.floor(avg(t))))), unit: Math.floor(avg(0)) === Math.floor(avg(1)) && Math.abs(v[0] - v[1]) > 1e-7 ? (st.str[0] / n[0] !== st.str[1] / n[1] ? '同分，比全倒次數' : '同分，比小數') : '分', eps: 1e-7, stat: new Map(ps.map((p, i) => [p, own[i]])), statUnit: '分', statName: '打倒' }; }, // 分數一樣就比平均每人全倒次數，再一樣就比小數點後面
    };
  },
  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { W, CX } = game, FL = 0.28, TAU = Math.PI * 2, HP = Math.PI / 2, RED = '#e2362a', BLUE = '#2456a6', TC = [RED, BLUE], CS = N <= 4 ? 1.4 : N <= 8 ? 1.3 : 1.22, AZ = 1.15, RZ = 0.3; // CS 角色放大幾倍；AZ 選位置時站的 z、RZ 出手後滑到的 z
    const v = new T.Vector3(), w = new T.Vector3(), v2 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), AX = new T.Vector3(), junk = [], keep = m => (junk.push(m), m), flat = g => g.rotateX(-HP);
    const basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, k, cast = false) => { const e = new T.InstancedMesh(g, m, k); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    V.root.position.y = FL; V.root.updateMatrixWorld(true); // y = 0 是球道表面，比草地高一階
    const X0 = CX[0] - W[0] / 2 - GUT - 0.3, X1 = CX[1] + W[1] / 2 + GUT + 0.3, XM = (X0 + X1) / 2, HW = (X1 - X0) / 2, BACK = 3.1;

    V.M.wood = V.toy({ roughness: 0.84, key: 'bwood', rim: 0.35 }); // 木板：不要太亮，不然傍晚的太陽會反光成一整片白

    // ── 不會動的：木板球道、溝、助走區、球瓶區後面的布幕和看板架 ──
    const WOOD = ['#e8bf83', '#f0cd97', '#deb072', '#ecc68c', '#e3b67a'], DARK = ['#bd8048', '#c98c54', '#b57840', '#c48750'];
    V.kit(k => {
      const pl = (x, z, a, b, c, y = 0.004, mat = 'wood') => k.add(mat, flat(new T.PlaneGeometry(a, b)), mx(x, y, z), c); let r = 7; const rn = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      k.add('matte', G.box(X1 - X0, FL, BACK, 0.04), mx(XM, -FL / 2 - 0.002, BACK / 2), '#a56a38'); { const m = Math.round((X1 - X0 - 0.1) / 0.36), a = (X1 - X0 - 0.1) / m; for (let i = 0; i < m; i++) { const z = 0.6 + rn() * 1.6; pl(X0 + 0.05 + (i + 0.5) * a, z / 2 + 0.05, a - 0.016, z - 0.02, DARK[Math.floor(rn() * 4)]); pl(X0 + 0.05 + (i + 0.5) * a, (z + BACK) / 2 + 0.03, a - 0.016, BACK - z - 0.06, DARK[Math.floor(rn() * 4)]); } }
      k.add('matte', G.box(X1 - X0, 0.04, -PIT + 0.1, 0.01), mx(XM, -0.15, PIT / 2), '#3a4452'); // 溝底和坑底
      for (const t of [0, 1]) {
        const c = TC[t], x0 = CX[t] - W[t] / 2; k.add('matte', G.box(W[t], FL, -DECK, 0.02), mx(CX[t], -FL / 2 - 0.002, DECK / 2), '#b98648'); const m = Math.max(6, Math.round(W[t] / 0.3)), a = W[t] / m; for (let i = 0; i < m; i++) { let z = 0; while (z > DECK + 0.01) { const l = Math.min(z - DECK, 2.6 + rn() * 3.4), e = z - DECK - l < 1 ? z - DECK : l; pl(x0 + (i + 0.5) * a, z - e / 2, a - 0.012, e - 0.012, WOOD[Math.floor(rn() * 5)]); z -= e; } }
        pl(CX[t], -0.05, W[t], 0.12, c, 0.012, 'paint'); pl(CX[t], DECK / 2 - LEN / 2 + 0.2, W[t], -DECK - LEN + 1.1, t ? '#cfe0f5' : '#ffd9cf', 0.01, 'paint'); // 犯規線、球瓶區的底色
        for (let i = 0; i < team[t].length; i++) { const x = CX[t] + (i - (W[t] - 0.3) / PITCH / 2 + 0.5) * (team[t].length === 1 ? 0 : PITCH); for (const [dx, dz] of [[0, 0], [-0.3, 0.5], [0.3, 0.5]]) k.add('paint', flat(new T.CircleGeometry(0.17, 3, HP)), mx(x + dx, 0.012, -4.2 + dz, 0, 0, 0, 0.62, 1, 1.5), c); } // 球道上的箭頭
        for (const s of [-1, 1]) { const x = CX[t] + s * (W[t] / 2 + GUT / 2); k.add('gloss', new T.CylinderGeometry(GUT / 2 + 0.02, GUT / 2 + 0.02, -DECK, 14, 1, true, HP, Math.PI).rotateX(HP), mx(x, 0.015, DECK / 2, 0, 0, 0, 1, 0.6, 1), '#7d8a9b'); }
      }
      // 中間的檯子和左右外框
      for (const [x, a] of [[(CX[0] + W[0] / 2 + CX[1] - W[1] / 2) / 2, MIDW], [X0 + 0.15, 0.3], [X1 - 0.15, 0.3]]) { k.add('gloss', G.box(a, FL + 0.1, -PIT, 0.05), mx(x, -FL / 2 + 0.05, PIT / 2), '#23324f'); k.add('gloss', G.box(a * 0.4, 0.03, -PIT - 0.4, 0.01), mx(x, 0.105, PIT / 2), '#f4f1e6'); }
      // 回球機：放在兩條球道中間的助走區
      k.at(mx((CX[0] + W[0] / 2 + CX[1] - W[1] / 2) / 2, 0, 1.75), q => { q.add('gloss', G.box(0.62, 0.42, 1.7, 0.12), mx(0, 0.21, 0), '#33415c'); q.add('gloss', G.box(0.7, 0.08, 1.8, 0.04), mx(0, 0.44, 0), '#f4f1e6'); q.add('gloss', G.box(0.5, 0.3, 0.42, 0.12), mx(0, 0.6, -0.72), '#ffd23f'); });
      // 布幕、看板架
      for (const t of [0, 1]) { const a = W[t] + GUT * 2, m = Math.round(a / 0.42); for (let i = 0; i < m; i++) k.add('matte', G.cyl(a / m / 1.75, a / m / 1.75, 1.6, 10), mx(CX[t] - a / 2 + ((i + 0.5) * a) / m, 0.6, PIT - 0.02), i % 2 ? '#26304a' : '#1d263d'); k.add('gloss', G.box(a + 0.1, 0.86, 0.26, 0.08), mx(CX[t], 1.82, PIT + 0.02), TC[t]); k.add('gloss', G.box(a + 0.2, 0.12, 0.34, 0.05), mx(CX[t], 2.28, PIT + 0.02), '#ffffff'); k.add('gloss', G.box(a + 0.2, 0.12, 0.34, 0.05), mx(CX[t], 1.36, PIT + 0.02), '#ffffff'); }
      for (const x of [(CX[0] + W[0] / 2 + CX[1] - W[1] / 2) / 2, X0 + 0.12, X1 - 0.12]) { k.add('gloss', G.box(0.34, 2.6, 0.5, 0.08), mx(x, 1.1, PIT + 0.02), '#f4f1e6'); k.add('gloss', G.ball(0.23, 16, 12), mx(x, 2.52, PIT + 0.02), '#ffd23f'); }
      for (const s of [-1, 1]) k.at(mx(XM + s * (HW + 1.5), -FL, -1.2, 0, -s * 0.35), q => { q.add('matte', G.box(1.7, 0.09, 0.5, 0.03), mx(0, 0.44, 0), '#e8c48e'); for (const x of [-0.65, 0.65]) q.add('matte', G.box(0.1, 0.42, 0.42, 0.03), mx(x, 0.21, 0), '#3b4a5c'); [0, 1, 2].forEach(i => q.add('gloss', G.ball(0.2, 18, 14), mx(-0.5 + i * 0.5, 0.68, 0), ['#7ed07a', '#ff9f43', '#9d7bff'][i])); }); // 場邊長凳上的備用球
    });

    // 看板：隊名＋全倒次數
    const canvas = (a, b, fn) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d'), tex = keep(new T.CanvasTexture(c)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; return [tex, (...q) => { g.clearRect(0, 0, a, b); fn(g, ...q); tex.needsUpdate = true; }]; };
    const signs = [0, 1].map(t => { const a = Math.min(W[t] + GUT * 2 - 0.1, 4.7), px = Math.round((a / 0.8) * 160), [tex, draw] = canvas(px, 160, (g, s) => { g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = '900 116px "YDH"'; g.fillText(`${t ? '白隊' : '紅隊'}　全倒 ${s}`, px / 2, 86, px - 30); }); const m = V.mesh(new T.PlaneGeometry(a, 0.8), basic({ map: tex }), { cast: false }); m.position.set(CX[t], 1.82, PIT + 0.17); m.receiveShadow = false; draw(0); return { draw, s: 0 }; });

    // ── 球瓶：用同一個外形切成幾段上色（白身、兩圈紅線） ──
    const PROF = [[0.001, 0], [0.078, 0], [0.09, 0.03], [0.128, 0.18], [0.15, 0.33], [0.14, 0.45], [0.102, 0.57], [0.068, 0.67], [0.058, 0.72], [0.062, 0.78], [0.082, 0.855], [0.076, 0.91], [0.045, 0.943], [0.001, 0.95]], radius = y => { for (let i = 1; i < PROF.length; i++) if (y <= PROF[i][1]) { const [a, b] = PROF[i - 1], [c, d] = PROF[i]; return U.lerp(a, c, (y - b) / Math.max(1e-6, d - b)); } return 0.001; };
    const pinGeo = (seg, cw, cr) => { const k = new V.Kit(3), cut = (a, b, c) => k.add('a', G.lathe([[radius(a), a], ...PROF.filter(p => p[1] > a + 1e-4 && p[1] < b - 1e-4), [radius(b), b]], seg), null, c); if (true) { k.add('a', G.lathe(PROF.filter(p => p[1] <= 0.57).concat([[radius(0.61), 0.61]]), seg), null, cw); } cut(0.61, 0.66, cr); cut(0.66, 0.7, cw); cut(0.7, 0.75, cr); k.add('a', G.lathe([[radius(0.75), 0.75]].concat(PROF.filter(p => p[1] > 0.75)), seg), null, cw); return k.build({ a: pinM }).children[0].geometry; };
    const pinM = keep(V.toy({ roughness: 0.26, key: 'bpin', rim: 1.4, emissive: '#ffffff', emissiveIntensity: 0.13 })), goldM = keep(V.toy({ roughness: 0.22, key: 'bgold', emissive: '#c07a00', emissiveIntensity: 0.75, rim: 1.6 })), g1 = pinGeo(16, '#fffdf6', '#e2362a'), pins = inst(g1, pinM, 100, true), golds = inst(pinGeo(16, '#ffcf33', '#ff8a1f'), goldM, 20, true), halo = inst(new T.SphereGeometry(1, 16, 12), basic({ opacity: 0.16, toneMapped: false, blending: 2 }), 24);

    // ── 球：大理石紋（著色器算的），三個指孔 ──
    const marble = (a, b, c) => keep(V.toy({ vertexColors: false, roughness: 0.14, rim: 1.7, world: true, key: 'bball' + a, vsHead: 'varying vec3 vL;', vs: 'vL = position;', fsHead: 'varying vec3 vL;', fs: `{ vec3 q = vL * ${(1 / BR).toFixed(3)}; float s = vn(q.xy * 2.3 + q.z * 1.7) + .5 * vn(q.yz * 5.1 + q.x * 3.); float m = abs(fract(s * 1.5 + q.y * .6) - .5) * 2.; vec3 c = mix(vec3(${a}), vec3(${b}), smoothstep(.35, .8, m)); c = mix(c, vec3(${c}), smoothstep(.86, .97, m)); float h = min(min(distance(q, vec3(.17, .97, .12)), distance(q, vec3(-.17, .97, .12))), distance(q, vec3(0., .96, -.27))); diffuseColor.rgb = mix(vec3(.02), c, smoothstep(.1, .13, h)); }` }));
    const ballG = new T.SphereGeometry(BR, 28, 20), balls = [inst(ballG, marble('.72,.03,.02', '1.,.16,.07', '1.,.75,.6'), 20, true), inst(ballG, marble('.02,.1,.4', '.12,.36,.85', '.85,.95,1.'), 20, true)];
    const trail = inst(flat(new T.CircleGeometry(0.16, 14)), mark({ opacity: 0.5 }), 330), arrow = inst(flat(new T.CircleGeometry(0.17, 3, HP)), mark({ opacity: 0.62 }), 90), foot = inst(flat(new T.RingGeometry(0.5, 0.58, 32)), mark({ opacity: 0.8 }), 16), ring = inst(flat(new T.RingGeometry(0.24, 0.32, 28)), mark({ opacity: 0.95, toneMapped: false, polygonOffsetFactor: -12 }), 24), star = inst(new T.OctahedronGeometry(0.12, 0), keep(V.toy({ vertexColors: false, color: '#7ccbf5', roughness: 0.3, emissive: '#2a6fa8', emissiveIntensity: 0.6, key: 'bdrop' })), 60);
    const barG = (() => { const k = new V.Kit(3); k.add('a', G.box(PITCH - 0.05, 0.34, 0.1, 0.04), mx(0, 0.2, 0), '#ffd23f'); k.add('a', G.box(PITCH - 0.05, 0.09, 0.12, 0.03), mx(0, 0.2, 0), '#2b2f38'); for (const s of [-1, 1]) k.add('a', G.box(0.07, 1.5, 0.07, 0.02), mx(s * 0.5, 1.05, -0.02), '#c9d0d8'); return k.build({ a: pinM }).children[0].geometry; })(), bars = inst(barG, pinM, 18, true), ALL = [pins, golds, halo, ...balls, trail, arrow, foot, ring, star, bars];

    // ── 大球瓶：有臉，被砸會翻白眼；肚子上的號碼布寫還差幾下 ──
    const bigs = [0, 1].map(t => {
      const g = V.add(new T.Group()), body = new T.Mesh(pinGeo(30, '#fffdf6', TC[t]), pinM), k = 1 / 0.95, R = 0.15; body.castShadow = body.receiveShadow = true; g.add(body); const face = new T.Group(); g.add(face); const kit = new V.Kit(3); for (const s of [-1, 1]) { kit.add('gloss', G.ball(0.026, 14, 10), mx(s * 0.03, 0.862, 0.066, 0, 0, 0, 1, 1.25, 0.7), '#ffffff'); kit.add('gloss', G.ball(0.0125, 10, 8), mx(s * 0.026, 0.858, 0.083, 0, 0, 0, 1, 1.25, 0.7), '#1b1b22'); } face.add(kit.build(V.M));
      const kb = new V.Kit(3); for (const s of [-1, 1]) kb.add('gloss', G.box(0.045, 0.011, 0.014, 0.004), mx(s * 0.031, 0.902, 0.071, 0, 0, s * 0.42), '#1b1b22'); const brow = kb.build(V.M); g.add(brow); const km = new V.Kit(3); km.add('gloss', G.ball(0.017, 12, 8), mx(0, 0, 0, 0, 0, 0, 1.3, 0.55, 0.5), '#7d1f24'); const mouth = km.build(V.M); mouth.position.set(0, 0.815, 0.071); g.add(mouth);
      const [tex, draw] = canvas(256, 200, (c, s) => { c.fillStyle = '#fffdf6'; c.beginPath(); c.roundRect(4, 4, 248, 192, 18); c.fill(); c.fillStyle = TC[t]; c.fillRect(4, 14, 248, 40); c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 34px "YDH"'; c.fillText('還差', 128, 35); c.fillStyle = '#1d1b22'; c.font = '136px "YDH Num",Anton,Impact,sans-serif'; c.fillText(String(s), 128, 130); }), bib = new T.Mesh(new T.CylinderGeometry(R + 0.004, R + 0.004, 0.19, 18, 1, true, -0.78, 1.56), keep(new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.7 }))); bib.position.y = 0.33; g.add(bib); g.visible = false; g.userData = { k, R }; return { g, face, brow, mouth, draw, hp: -1, was: -1 };
    });

    // ── 火雞 ──
    const mkTurkey = () => {
      const g = V.add(new T.Group()), wing = [], leg = [], part = fn => { const k = new V.Kit(3); fn(k); return k.build(V.M); };
      g.add(part(k => { k.add('matte', G.puff(0.42, 2, 0.05, 3), mx(0, 0.72, 0, 0, 0, 0, 1, 0.95, 1.12), '#b06a35'); k.add('matte', G.ball(0.3, 16, 12), mx(0, 0.68, 0.25), '#cf8c4e'); const F = ['#c8402c', '#ff9a2e', '#ffd23f', '#e2572f', '#7ed07a']; for (let i = 0; i < 11; i++) { const a = (i / 10 - 0.5) * 2.7; k.add('matte', G.ball(0.16, 12, 8), mx(Math.sin(a) * 0.62, 0.86 + Math.cos(a) * 0.62, -0.34, 0, 0, -a, 0.85, 2.3, 0.28), F[i % 5]); k.add('matte', G.ball(0.1, 10, 8), mx(Math.sin(a) * 0.86, 0.86 + Math.cos(a) * 0.86, -0.31, 0, 0, -a, 0.9, 1.2, 0.3), '#fff1c9'); } }));
      const head = part(k => { k.add('gloss', G.cap(0.1, 0.34, 6, 12), mx(0, 0.16, 0.02, 0.12), '#d9604c'); k.add('gloss', G.ball(0.17, 16, 12), mx(0, 0.45, 0.06), '#e2705a'); k.add('gloss', G.cone(0.075, 0.22, 10), mx(0, 0.43, 0.29, HP), '#ffc51f'); k.add('gloss', G.ball(0.06, 10, 8), mx(0.03, 0.31, 0.24, 0, 0, 0, 0.8, 2, 0.8), '#c81e1e'); for (const s of [-1, 1]) { k.add('gloss', G.ball(0.06, 12, 8), mx(s * 0.09, 0.51, 0.17), '#ffffff'); k.add('gloss', G.ball(0.03, 8, 6), mx(s * 0.1, 0.51, 0.22), '#1b1b22'); } }); head.position.set(0, 0.95, 0.36); g.add(head);
      for (const s of [-1, 1]) { const q = part(k => k.add('matte', G.ball(0.26, 14, 10), mx(s * 0.06, -0.16, 0, 0, 0, 0, 0.35, 1, 1.05), '#8a4c22')); q.position.set(s * 0.4, 0.86, 0); g.add(q); wing.push(q); const l = part(k => { k.add('gloss', G.cyl(0.04, 0.04, 0.36, 8), mx(0, -0.18, 0), '#ff9a2e'); for (const d of [-0.5, 0, 0.5]) k.add('gloss', G.cap(0.028, 0.13, 4, 8), mx(Math.sin(d) * 0.09, -0.35, 0.03 + Math.cos(d) * 0.09, HP, 0, -d), '#ff9a2e'); }); l.position.set(s * 0.15, 0.38, 0); g.add(l); leg.push(l); } g.visible = false; return { g, head, wing, leg };
    }, tks = [mkTurkey(), mkTurkey()];

    // ── 人 ──
    const A = ps.map(p => V.actor(p)), fans = [V.npc(2), V.npc(6)], ph = ps.map(() => 0), ry = ps.map(() => 0), pz = ps.map(() => AZ), fl = [0, 0], bq = ps.map(() => new T.Quaternion()), hist = ps.map(() => []), wob = ps.map(() => 0), near = { x: 0, y: 0, z: 0 }, peek = [0, 0]; for (const a of A) a.g.scale.setScalar(CS); for (const a of fans) a.g.scale.setScalar(1.25); let seen = -1, clock = 0, wasFin = false, hype = 0, wasRes = false; V.light(XM, -5.5, Math.max(HW + 2, 11));
    const loc = (x, y, z, px, pz2, h) => { const c = Math.cos(h), s = Math.sin(h); near.x = px + (x * c + z * s) * CS; near.y = y * CS; near.z = pz2 + (-x * s + z * c) * CS; return near; };
    const spot = p => { const j = team[p.team].indexOf(p), n = team[p.team].length, k = Math.ceil(n / Math.ceil(n / 4)), r = Math.floor(j / k), m = Math.min(k, n - r * k); return [XM + (p.team ? 1 : -1) * (n === 1 ? 1.3 : 0.95 + (j % k) * Math.min(1.35, 4.3 / Math.max(1, m - 1)) + r * 0.68), 2.4 - r * 1.6]; }; // 結果畫面站的位置
    // 歪身體：L 往畫面右邊是正的。單腳站、另一隻腳甩出去、兩手張開，歪越多越誇張（人是背對鏡頭的）
    const leanPose = (a, L, k) => { const m = Math.abs(L), s = L > 0 ? 1 : -1, b = Math.sin(clock * 13 + k) * 0.06 * m; a.z().r(0, -0.05 + 0.07 * m, 0, 0.12 * (1 - m), 0, L * 0.92 + b).j(1, 0.3 * (1 - m), 0, L * 0.34).j(2, -0.12, 0, L * 0.3 + b).j(3, -0.5 * (1 - m), 0, 0.5 + 1.15 * m + (s < 0 ? 0.35 * m : 0.5 * m)).j(6, -0.5 * (1 - m), 0, -0.5 - 1.15 * m - (s > 0 ? 0.35 * m : 0.5 * m)).j(4, -0.6 * (1 - m)).j(7, -0.6 * (1 - m)); const out = 1.25 * m, F = s > 0 ? 9 : 12, G2 = s > 0 ? 12 : 9; a.j(F, -0.45 * (1 - m), 0, (s > 0 ? 1 : -1) * (0.12 + out)).j(F + 1, 0.7 * (1 - m) + 0.5 * m).j(G2, -0.45 * (1 - m) - 0.18 * m, 0, (s > 0 ? -1 : 1) * 0.12 * (1 - m)).j(G2 + 1, 0.7 * (1 - m) + 0.34 * m); a.kk = 17; return a; };
    const bowl = (a, u) => { const e = U.easeOut(u); a.z().r(0, -0.14, 0, 0.1).j(1, 0.55 - 0.15 * e, 0.25 - 0.5 * e).j(2, -0.5).j(9, -1.15).j(10, 1.15).j(11, -0.1).j(12, 0.85, 0, 0.25).j(13, 0.35).j(14, 0.4).j(6, U.lerp(0.9, -2.7, e), 0, -0.12).j(7, -0.15).j(3, 0.5, 0, 1.1).j(4, -0.3); a.kk = 42; return a; }; // 出手：左腳在前、右手由後往前甩

    const fxs = (e, st) => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, e.y, e.z, w), c = e.tm ? '#8fc1ff' : '#ff8375';
      if (e.k === 'throw') { V.fx.dust(q.x, q.y, q.z, 3 + Math.round(e.o * 5), { c: '#f3dfbd' }); if (e.o > 0.7) V.fx.ring(q.x, q.z, '#ffd23f', 1, FL + 0.03, 0.35); }
      else if (e.k === 'hit') { V.fx.pop(q.x, q.y, q.z, '#ffffff', 12, { v: 3.6, s: 0.08 }); V.fx.pop(q.x, q.y, q.z, c, 6, { v: 3, s: 0.07 }); V.fx.dust(q.x, q.y, q.z, 5, { c: '#ffffff' }); if (N <= 4) V.dir.shake(0.1); }
      else if (e.k === 'strike') { V.fx.pop(q.x, q.y + 0.4, q.z, '#ffd23f', 24, { v: 5, up: 2.6, s: 0.1 }); V.fx.pop(q.x, q.y + 0.4, q.z, c, 14, { v: 4, up: 3, s: 0.09 }); V.fx.ring(q.x, q.z, '#ffd23f', 2, FL + 0.04, 0.6); V.dir.shake(N <= 4 ? 0.3 : 0.16); V.fx.confetti(q.x, q.y + 1.2, q.z, 22, 1.4, { up: 3 }); hype = Math.max(hype, 1.2); }
      else if (e.k === 'gut') V.fx.dust(q.x, q.y + 0.05, q.z, 8, { c: '#cfd8e3', v: 1.8 });
      else if (e.k === 'gold') V.fx.pop(q.x, q.y, q.z, '#ffd23f', 18, { v: 3.6, up: 3, s: 0.08 });
      else if (e.k === 'turkey') { V.stage.flash(0.2, [1, 0.93, 0.7]); V.dir.shake(0.3); hype = 3; }
      else if (e.k === 'rise') { V.fx.dust(q.x, q.y, q.z, 22, { v: 3, s: 0.32 }); V.fx.ring(q.x, q.z, '#ffd23f', 2.6, FL + 0.04, 0.7); V.dir.shake(0.4); }
      else if (e.k === 'big') { V.fx.pop(q.x, q.y + 0.2, q.z, '#ffffff', 12, { v: 4, s: 0.09 }); V.fx.pop(q.x, q.y + 0.2, q.z, '#ffd23f', 8, { v: 3.4, s: 0.08 }); V.dir.shake(0.08); }
      else if (e.k === 'fell') { V.stage.flash(0.25, [1, 0.95, 0.75]); hype = 3; }
    };

    // 鏡頭：算出一個「選手在下面、看板在上面」剛好框住的位置。人越多退越遠
    const solve = (hw, fov, feet, top) => { const tn = Math.tan((fov * Math.PI) / 360), D = hw / (tn * 1.7778 * 0.95), fit = e => { const y = D * Math.sin(e), z = AZ + D * Math.cos(e), a = Math.atan2(y, z - 1.75) - Math.atan(tn * -feet), b = Math.atan2(y - 3.3, z - PIT); return { y, z, a, n: Math.tan(a - b) / tn }; }; let lo = 0.1, hi = 1.1; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; fit(m).n > top ? (hi = m) : (lo = m); } const r = fit(lo); return { p: [XM, r.y, r.z], l: [XM, r.y - Math.sin(r.a) * D, r.z - Math.cos(r.a) * D], D }; }, half = Math.max(HW + 0.25, 4.7), FOV = 24, play = solve(half, FOV, -0.86, 0.63), pre = solve(half * 0.96, FOV, -0.8, 0.5);

    return {
      nameUp: 0.05,
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res; clock += dt; hype = Math.max(0, hype - dt); for (const m of ALL) m.count = 0; Q.identity(); if (res && !wasRes) { wasRes = true; V.light(XM, 0, 9); }
        if (dt && live) { for (const e of st.ev) if (e.id > seen) { seen = e.id; fxs(e, st); } if (st.fin && !wasFin) { V.stage.flash(0.35, [1, 0.93, 0.6]); V.dir.shake(0.3); } wasFin = st.fin; }
        for (let i = 0; i < N; i++) wob[i] = live && st.wb[i] > 0 ? Math.sin(clock * 15) : 0;

        ps.forEach((p, i) => {
          const a = A[i], tm = p.team, s = live ? st.bs[i] : 0, sp = live ? st.v[i] : 0, sw = live ? st.sw[i] : 9, L = live ? st.ln[i] : 0; let x = st.px[i], z = AZ, h = Math.PI, face = V.FACE.focus, hold = false; a.update(dt); ph[i] += Math.abs(sp) * dt * (3.6 / CS);
          if (res) { const [rx, rz] = spot(p), win = info.win < 0 || info.win === tm; a.at(rx, 0, rz, 0); win ? a.cheer() : a.slump(); a.face = win ? V.FACE.happy : V.FACE.sad; a.apply(dt); return; }
          if (rest) { h = 0; hold = true; a.idle(0.6).j(6, -0.5, 0, -0.1).j(7, -0.9); face = V.FACE.idle; } // 還沒開始：抱著球面對觀眾
          else if (st.sad[i] > 0) { const c = Math.sin(clock * 9 + i); h = 0; z = 1.8; a.squat(1.15).j(1, 0.2, 0, c * 0.05).j(2, 0.25, c * 0.22); a.Tg[9] = -2.5; a.Tg[11] = 0.55; a.Tg[12] = -2.1; a.Tg[18] = -2.5; a.Tg[20] = -0.55; a.Tg[21] = -2.1; face = V.FACE.sad; } // 洗溝：抱頭蹲下
          else if (s === 1 && sw < 0.36) { z = RZ; bowl(a, U.sat(sw / 0.24)); face = V.FACE.effort; }
          else if (s === 1) { z = RZ; leanPose(a, U.clamp(L, -1, 1), i); face = Math.abs(L) > 0.45 ? V.FACE.shock : V.FACE.effort; }
          else if (st.joy[i] > 0) { h = 0; z = 0.7; a.cheer(8).r(0, Math.abs(Math.sin(a.t * 8)) * 0.3); face = V.FACE.happy; }
          else if (wob[i] && Math.abs(sp) < 1.2) { a.shock().r(0, 0, 0, 0, 0, wob[i] * 0.4).j(1, 0, 0, wob[i] * 0.2); face = V.FACE.shock; } // 最後一支在搖：人跟著一起搖
          else { hold = s === 0; if (Math.abs(sp) > 0.5) { a.run(ph[i], U.sat(Math.abs(sp) / 4) * 0.6 + 0.15, 0.05); h = Math.atan2(sp * 0.32, -1); } else a.idle(0.3).j(1, 0.16).j(9, -0.2).j(12, -0.2).j(10, 0.35).j(13, 0.35).r(0, -0.03); }
          pz[i] = U.damp(pz[i], z, 11, dt); ry[i] = rest && !dt ? h : U.angDamp(ry[i], h, 13, dt); if (rest) { pz[i] = AZ; ry[i] = 0; } a.at(x, 0, pz[i], ry[i]); a.face = face; a.apply(dt); put(foot, x, 0.014, pz[i], CS * 0.8, TC[tm]);
          if (hold) { const o = loc(-0.33, 0.66 + Math.abs(Math.cos(ph[i])) * 0.05 * U.sat(Math.abs(sp)), 0.2, x, pz[i], ry[i]), bx = o.x, by = o.y, bz = o.z; Q.copy(bq[i]); put(balls[tm], bx, by, bz, 1.05); Q.identity(); a.g.updateMatrixWorld(true); for (const q of [1, -1]) { loc(-0.33 + q * 0.13, 0.6, q > 0 ? 0.36 : 0.2, x, pz[i], ry[i]); a.grab(q, V.w(near.x, by - 0.05, near.z, w)); }
            if (live) for (let k = 0; k < 4; k++) { S.set(0.8, 1, 1.25); const u = (clock * 1.6 + k / 4) % 1; S.multiplyScalar(0.5 + 0.7 * Math.sin(u * Math.PI)); put(arrow, x, 0.016, -0.45 - u * 3, S, TC[tm]); } } // 腳前面的小箭頭：球會從這裡直直出去
          else if (st.sad[i] > 0 && live) { a.g.updateMatrixWorld(true); for (const q of [1, -1]) { a.bones[2].getWorldPosition(w); w.x += Math.cos(ry[i]) * q * 0.33 * CS; w.y += 0.5 * CS; w.z += 0.1; a.grab(q, w); } for (let k = 0; k < 3; k++) { const u = (clock * 1.3 + k / 3) % 1; Q.identity(); S.set(0.7, 1.3, 0.7).multiplyScalar(1 - u * 0.5); put(star, x + (k - 1) * 0.42 * CS, (1.75 + 0.35 * Math.sin(u * Math.PI)) * CS - u * 0.3, pz[i] + 0.1, S); } }
          // 滾出去的球
          const H = hist[i]; if (live && (s === 1 || s === 2 || s === 3)) {
            const vx = s === 3 ? 0 : st.bw[i], vz = s === 3 ? 6 : -st.bv[i], l = Math.hypot(vx, vz) || 1; if (dt) { AX.set(vz / l, 0, -vx / l); bq[i].premultiply(Q2.setFromAxisAngle(AX, (l / BR) * dt * 0.8)); } if (s === 1 && st.bt[i] < 0.04) H.length = 0; if (s === 1 && dt && (!H.length || H[0][1] - st.bz[i] > 0.42)) { H.unshift([st.bx[i], st.bz[i]]); if (H.length > 18) H.pop(); }
            Q.copy(bq[i]); put(balls[tm], st.bx[i], st.by[i], st.bz[i], s === 3 ? U.sat(st.wait[i] / 0.12) : 1.05); Q.identity();
          } else if (H.length && dt) H.pop(); H.forEach(([hx, hz], k) => { if (hz < DECK) return; put(trail, hx, 0.02, hz, Math.max(0.1, 1.1 - k * 0.055), tm ? '#4f8fe8' : '#ff6a55'); });
        });

        // ── 球瓶 ──
        if (rest || live || res) for (const g of st.g) {
          if (g.s === 1) { const u = U.sat(g.t / SWEEP), z = U.lerp(-LEN + 0.42, PIT + 0.3, u); put(bars, g.x, 1.1 * Math.max(0, 1 - g.t / 0.08), z, 1); }
          for (const q of g.p) {
            if (q.s === 3 || (g.s === 3)) continue; let y = q.y, th = q.th, x = q.x, z = q.z, az = q.a, k = 1;
            if (q.s === 4) { const u = U.sat(g.t / DROP); y = 1.7 * (1 - u) * (1 - u) + (u > 0.75 ? Math.sin(((u - 0.75) / 0.25) * Math.PI) * 0.1 : 0); }
            else if (q.s === 1) { const u = q.t / q.tt, long = q.tt >= 0.8; az = q.a + clock * 2.4; th = Math.sin((q.tt - q.t) * 17) * (long ? 0.34 : 0.22) * (q.f ? 0.75 + 0.35 * (1 - u) : 0.25 + 0.75 * u); if (long) { k = 1.5; put(ring, x, 0.018, z, 1.5 + 0.3 * Math.sin(clock * 18), '#ffd23f'); for (let j = 0; j < 3; j++) { const e = (clock * 2.2 + j / 3) % 1, d = j - 1; Q.identity(); S.set(0.8, 1.4, 0.8).multiplyScalar(1 - e * 0.6); put(star, x + d * (0.25 + e * 0.35), 1.45 + 0.5 * Math.sin(e * 2.6), z + 0.1, S); } } } // 最後一支：搖很久，地上有黃圈
            Q2.setFromAxisAngle(AX.set(Math.cos(az), 0, -Math.sin(az)), th); Q.copy(Q2); const sn = Math.sin(th), lie = q.s === 2 ? sn : 0; x -= Math.sin(az) * lie * 0.38; z -= Math.cos(az) * lie * 0.38; y += (q.s === 2 ? 0.13 * sn : Math.abs(sn) * 0.07); put(q.au ? golds : pins, x, y, z, k); Q.identity();
            if (q.au && q.s !== 2) put(halo, x, y + 0.45, z, 0.5 + 0.05 * Math.sin(clock * 6), '#ffd23f');
          }
        }

        // ── 大球瓶 ──
        bigs.forEach((b, t) => {
          const B = res ? null : st.big[t], on = !!B && B.t > -0.02 && (B.down < 0 || B.down < 1.9); b.g.visible = on; if (!on) return; const kx = B.R / 0.15, ky = B.H / 0.95, up = U.back(U.sat(B.t / 0.5)), hit = Math.max(0, 1 - B.hit / 0.5), tired = 1 - B.hp / B.max, sh = Math.sin(B.hit * 26) * hit * 0.13, d = B.down;
          if (b.hp !== B.hp) { b.hp = B.hp; b.draw(Math.max(0, B.hp)); } const f = d >= 0 ? HP * Math.min(1, (d / 0.62) ** 2.2) * (d > 0.62 && d < 0.8 ? 1 - 0.07 * Math.sin(((d - 0.62) / 0.18) * Math.PI) : 1) : 0, sink = d > 1.3 ? (d - 1.3) * 2.6 : 0;
          b.g.position.set(B.x, -B.H * 1.05 * (1 - up) - sink + (d >= 0 ? Math.sin(f) * B.R * 0.4 : 0), B.z); b.g.rotation.set(f - hit * 0.12, 0, sh + Math.sin(clock * 3.2) * (0.02 + tired * 0.07)); b.g.scale.set(kx * (1 + hit * 0.06), ky * (1 - hit * 0.05), kx * (1 + hit * 0.06)); b.face.scale.setScalar(1); b.brow.position.y = hit > 0.2 || d >= 0 ? 0.018 : 0; b.mouth.scale.set(1 + hit * 0.4, d >= 0 || hit > 0.2 ? 2.6 : 1, 1);
          if (dt && d >= 0.62 && b.was < 0.62) { for (let i = 0; i < 4; i++) { const q = V.w(B.x, 0.1, B.z + B.H * (0.3 + i * 0.22), w); V.fx.dust(q.x, q.y, q.z, 10, { v: 3.4, s: 0.34, c: '#f3e6cc' }); } const q = V.w(B.x, 3, B.z + 2, w); V.fx.confetti(q.x, q.y, q.z, 130, W[t], { up: 2.4, c: t ? ['#ffffff', '#5b8fd6', '#8fc1ff', '#ffd23f'] : ['#e33b2e', '#ff8375', '#ffffff', '#ffd23f'] }); V.dir.shake(0.7); } b.was = d;
        });

        // ── 火雞：連兩次全倒先從看板後面探頭，連三次就跑出來 ──
        tks.forEach((k, t) => {
          const u = live ? (st.t - st.tk[t] - 1.1) / 2.4 : 9, run = u >= 0 && u < 1; peek[t] = U.damp(peek[t], live && st.pk[t] && !run ? 1 : 0, 7, dt); k.g.visible = run || peek[t] > 0.02; if (!k.g.visible) return; const f = clock * 17;
          if (run) { const a = W[t] / 2 + 0.2, x = CX[t] + U.lerp(-a, a, u) * (t ? -1 : 1), dir = t ? -1 : 1; k.g.position.set(x, 0.2 + Math.abs(Math.sin(f * 0.5)) * 0.24, PIT + 0.62); k.g.rotation.set(0, dir * 1.0, Math.sin(f * 0.5) * 0.2); k.g.scale.setScalar(1.6); k.leg.forEach((l, i) => { l.rotation.x = Math.sin(f + i * Math.PI) * 0.9; }); k.wing.forEach((q, i) => { q.rotation.z = (i ? 1 : -1) * (0.5 + 0.7 * Math.abs(Math.sin(f * 0.9))); }); k.head.rotation.x = Math.sin(f) * 0.22; if (dt && Math.sin(f) > 0.6) { const q = V.w(x - dir * 0.5, 1.2, PIT + 0.7, w); V.fx.confetti(q.x, q.y, q.z, 2, 0.5, { up: 1.6, d: 0.3, c: ['#c8402c', '#ff9a2e', '#ffd23f', '#7a4526'] }); } }
          else { k.g.position.set(CX[t] + (t ? 1 : -1) * W[t] * 0.4, 0.55 + peek[t] * 0.85, PIT - 0.4); k.g.rotation.set(0, Math.sin(clock * 2.4) * 0.5, Math.sin(clock * 3.1) * 0.08); k.g.scale.setScalar(1.4); k.head.rotation.x = Math.sin(clock * 6) * 0.12; k.wing.forEach((q, i) => { q.rotation.z = (i ? 1 : -1) * 0.2; }); }
        });
        signs.forEach((q, t) => { if (q.s !== st.str[t]) { q.s = st.str[t]; q.draw(q.s); } });

        // 場邊兩位老師：看著球，跟著自己那一隊一起歪
        fans.forEach((a, t) => { a.g.visible = !res; let s = 0, k = 0; for (const p of team[t]) if (st.bs[p.i] === 1) { s += st.ln[p.i]; k++; } fl[t] = U.damp(fl[t], live && k ? U.clamp((s / k) * 1.5, -1, 1) : 0, 7, dt); const L = fl[t]; a.update(dt); a.at(XM + (t ? 1 : -1) * (HW + 0.95), -FL, -3.6, (t ? -1 : 1) * 0.5); if (res || st.t - st.fell[t] < 2 || (st.t - st.tk[t] < 2 && live)) a.cheer(6); else a.idle(0.4).r(0, 0, 0, 0, 0, -L * 0.55).j(1, 0, 0, -L * 0.3).j(3, 0, 0, Math.abs(L) * 1.3).j(6, 0, 0, -Math.abs(L) * 1.3); a.face = res ? V.FACE.happy : Math.abs(L) > 0.4 ? V.FACE.shock : V.FACE.idle; a.apply(dt); });
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } V.world.excite = rest ? 0.12 : res ? 0.9 : hype > 0 ? 1 : st.fin ? 0.85 : 0.4;
      },
      cam(st, mode) {
        if (mode === 'result') { const n = Math.max(team[0].length, team[1].length), d = n > 4 ? 12.6 : n > 2 ? 11.4 : n > 1 ? 9.6 : 8.2; V.lens(d, 16, 0.18); return V.shot([XM, n > 4 ? 5.4 : 2.2 + d * 0.1, 1.8 + d], [XM, 1.2, 1.2], 40); }
        const s = mode === 'title' || mode === 'try' ? pre : play; V.lens(s.D + 3, 60, 0.04); return V.shot(s.p, s.l, FOV);
      }, names: true, end() { for (const j of junk) j.dispose(); },
    };
  },
};
