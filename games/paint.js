// 油漆大戰：推著油漆滾筒滿場跑，走過的地板變成自己隊的顏色，時間到比誰塗得多。
// 街機邏輯：只要一直跑就有貢獻，不用打倒誰；踩到對方的漆會變慢又打滑，踩自己的漆跑得快。黃鍵衝一條粗線，藍鍵轉一圈把旁邊的人噴成你的顏色；
// 落後有人幫：愛生氣的工友伯伯專挑領先那隊的地盤拖掉，最後 15 秒場中央還會掉下一桶金色油漆，撿到就炸一大片。
// 座標：x 往畫面右，z 往鏡頭。地板是一張格子表 st.g（0 沒塗、1 紅、2 白），每格 0.3 公尺；規則每格只改滾筒底下那幾十格，畫面自己比對哪幾格變了。
const SECS = 60, CELL = 0.3, R = 0.5, SPD = 4.8, FAR = 0.95, W0 = 0.55;                      /* 格子大小、人的半徑、跑速、滾筒在人前面多遠、滾筒半寬 */
const OWN = 1.15, FOE = 0.78, GRIP = 13, ICE = 2.8;                                          /* 踩自己的漆、踩對方的漆的速度倍率；平常和打滑時的抓地力（越小越滑） */
const DASH = 0.6, DASHV = 2, DASHW = 1.6, DASHCD = 3, BUMP = 0.7, BUMPV = 7.5;                 /* 衝：秒數、速度、寬度、冷卻；撞倒對手多久、撞開的初速（大約滑 1.5 公尺） */
const SWING = 0.42, SWINGR = 2.2, SWINGCD = 6, SPLAT = 0.8, INV = 1.5, DIRT = 4;             /* 甩：動作秒數、半徑、冷卻；噴倒多久、爬起來後幾秒內不會再倒、身上的漆幾秒褪掉 */
const EVERY = 6, FALL = 1.1, PICK = 1.05, BIG = 5, BIGW = 2.5, BOMB = 3.5;                   /* 油漆桶：幾秒一個、掉多久、撿的距離；大滾筒秒數和寬度倍率；炸彈半徑 */
const JANITOR = 14, MOP = 1, WALK = 5, TRIP = 0.6, FINAL = 15, GFALL = 1.6, GOLDR = 6;       /* 工友：幾秒來一次、拖把半寬、走多久、撞到他倒多久；金桶剩幾秒出現、掉多久、半徑 */

export default {
  id: 'paint', name: '油漆大戰', tag: '把地板塗滿', mode: 'stick', btn: ['衝', '甩'], even: true, secs: SECS, time: 'golden', at: '18:30', place: { x: 0, z: 0.5, ry: 0 }, replay: false, open: true, lift: -0.17,
  how: '推著滾筒跑，把地板塗成自己隊的顏色。踩到對方的漆會滑',
  awards: [['油漆王', 'ptArea', 250, n => `一個人塗了 ${n} ㎡`], ['潑漆手獎', 'ptSplat', 3, n => `把別人噴成自己的顏色 ${n} 次`], ['溜冰選手獎', 'ptSlip', 6, n => `在對方的漆上滑倒 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), Z = (v = 0) => ps.map(() => v), sg = p => (p.team ? 1 : -1), idx = ps.map(p => team[p.team].indexOf(p));
    const [GX, GZ] = N <= 4 ? [54, 30] : N <= 8 ? [68, 38] : [80, 44], HW = (GX * CELL) / 2, HD = (GZ * CELL) / 2, TOTAL = GX * GZ, KS = HW / 12, more = n.map(k => Math.max(n[0], n[1]) / k); // 人少場地就小：16×9、20×11、24×13 公尺。more：人少的那隊每個人滾筒寬一點、跑快一點（正式比賽會補電腦到一樣多，這只是保險）
    const start = p => { const j = idx[p.i], m = Math.min(4, n[p.team]), r = Math.floor(j / 4), k = Math.min(4, n[p.team] - r * 4); return [sg(p) * (HW - 1.6 - (1 - r) * (n[p.team] > 4 ? 3.4 : 1.2)), ((j % 4) - (k - 1) / 2) * ((HD * 2 - 1.6) / Math.max(2, m)) + (r ? 0.5 : 0) + (n[p.team] < 2 ? 1.4 : 0)]; };
    // 選手：on 前面是誰的漆（0 沒塗、1 自己的、2 對方的）、dash 衝刺中、dcd 衝的冷卻、sw 甩的動作、scd 甩的冷卻、down 滑倒剩幾秒、dt 這次一共倒多久、dk 怎麼倒的（1 被撞、2 被噴、3 撞到工友）
    //       dirt 身上的漆還剩幾秒、dc 沾到誰的顏色、mess 被弄髒幾次、big 大滾筒剩幾秒、inv 不會再倒、joy 剛撿到東西
    // jan 工友：s 0 不在、1 在場上；bk 油漆桶 { id, x, z, t 出現多久, gold }；ev 畫面要放特效的事件；cnt 兩隊各塗了幾格
    const st = { t: 0, end: false, GX, GZ, g: new Array(TOTAL).fill(0), cnt: [0, 0], x: ps.map(p => start(p)[0]), z: ps.map(p => start(p)[1]), vx: Z(), vz: Z(), h: ps.map(p => -sg(p) * 1.5708), on: Z(), dash: Z(), dcd: Z(), sw: Z(), scd: ps.map(() => 2 + rng() * 2), down: Z(), dt: Z(1), dk: Z(), dirt: Z(), dc: Z(), mess: Z(), big: Z(), inv: Z(), joy: Z(), jan: { s: 0, x: 0, z: 0, h: 0, d: 0, n: 0, tm: 0, lead: 0 }, bk: [], gold: 0, ev: [] };
    const area = Z(), told = Z(), ont = Z(), onc = Z(), key = Z(''); let eid = 0, bid = 0, nextB = 3.5, nextJ = 11, path = null; // onc 前面的顏色要穩定一下才算數，不然交界的地方會一直跳
    const log = { mop: 0, bump: 0, splat: 0, swing: 0, bucket: 0, trip: 0, gold: -1, lead20: 0, foe: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, z, i = -1, tm = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, z, i, tm, o }); if (st.ev.length > 28) st.ev.shift(); };
    const at = (x, z) => { const a = Math.floor((x + HW) / CELL), b = Math.floor((z + HD) / CELL); return a < 0 || b < 0 || a >= GX || b >= GZ ? -1 : st.g[b * GX + a]; };
    // 塗一個圓：只看圓裡面那幾格。c 是新的顏色（0＝擦掉），回傳改了幾格；i 是誰塗的
    const blot = (x, z, r, c, i = -1) => {
      const a0 = Math.max(0, Math.ceil((x - r + HW) / CELL - 0.5)), a1 = Math.min(GX - 1, Math.floor((x + r + HW) / CELL - 0.5)), b0 = Math.max(0, Math.ceil((z - r + HD) / CELL - 0.5)), b1 = Math.min(GZ - 1, Math.floor((z + r + HD) / CELL - 0.5)), g = st.g, rr = r * r; let k = 0;
      for (let b = b0; b <= b1; b++) { const dz = (b + 0.5) * CELL - HD - z; for (let a = a0; a <= a1; a++) { const dx = (a + 0.5) * CELL - HW - x, j = b * GX + a, o = g[j]; if (o === c || dx * dx + dz * dz > rr) continue; if (o) st.cnt[o - 1]--; if (c) st.cnt[c - 1]++; g[j] = c; k++; } }
      if (i >= 0 && k) { area[i] += k * CELL * CELL; while (told[i] + 1 <= area[i]) { told[i]++; env.note(ps[i], 'ptArea'); } } return k;
    };
    const pct = () => { const [a, b] = st.cnt.map(v => (v / TOTAL) * 100), hi = Math.round(Math.max(a, b)), lo = Math.min(Math.round(Math.min(a, b)), 100 - hi); return (a >= b ? [hi, lo] : [lo, hi]).map(v => Math.min(99, v)); }; // 兩隊加起來不會超過 100
    const wind = t => 1 + K.clamp((st.cnt[1 - t] - st.cnt[t]) / TOTAL, 0, 0.3) * 0.65; // 落後有風：每落後 10 個百分點快 6.5%，最多快將近兩成
    const roller = i => [st.x[i] + Math.sin(st.h[i]) * FAR, st.z[i] + Math.cos(st.h[i]) * FAR], width = i => W0 * more[ps[i].team] ** 1 * Math.max(st.big[i] > 0 ? BIGW : 1, st.dash[i] > 0 ? DASHW : 1), ok = i => st.down[i] <= 0;
    const knock = (q, secs, kind, dx, dz, v) => { const j = q.i, d = Math.hypot(dx, dz) || 1; if (st.on[j] === 2 || at(st.x[j], st.z[j]) === 2 - q.team) { env.note(q, 'ptSlip'); } st.down[j] = st.dt[j] = secs; st.dk[j] = kind; st.inv[j] = secs + INV; st.dash[j] = st.sw[j] = st.joy[j] = 0; st.vx[j] = (dx / d) * v; st.vz[j] = (dz / d) * v; };
    const stain = (q, tm) => { st.dirt[q.i] = DIRT; st.dc[q.i] = tm; st.mess[q.i]++; };
    const boom = (p, x, z, r, k) => { const i = p.i; blot(x, z, r, p.team + 1, i); ev(k, x, z, i, p.team, r); for (const q of team[1 - p.team]) { const dx = st.x[q.i] - x, dz = st.z[q.i] - z; if (ok(q.i) && st.inv[q.i] <= 0 && Math.hypot(dx, dz) < r * 0.8) { knock(q, SPLAT, 2, dx, dz, 6); stain(q, p.team); env.fx(q, 'bad', '被炸到！'); } } };
    const pickup = (p, b) => { // 撿到油漆桶：一半機會大滾筒，一半機會當場炸開；金色的一定炸一大片
      const i = p.i; env.note(p, 'ptBucket'); st.joy[i] = 0.7; log.bucket++; if (b.gold) { log.gold = p.team; st.gold = 3; boom(p, b.x, b.z, GOLDR * KS, 'gold'); env.pop(p, '金色大爆炸！', 'big'); env.fx(p, 'good', '炸一大片！'); for (const s of ['splat', 'crash', 'win']) env.sfx(s); }
      else if (b.kind) { boom(p, b.x, b.z, BOMB * (0.4 + 0.6 * KS), 'bomb'); env.pop(p, '油漆炸彈！', 'big'); env.fx(p, 'good', '油漆炸彈！'); env.sfx('splat'); env.sfx('thud'); } else { st.big[i] = BIG; env.pop(p, '大滾筒！', 'big'); env.fx(p, 'good', '大滾筒！'); env.sfx('boost'); ev('big', b.x, b.z, i, p.team); } env.sfx('item'); env.pads();
    };

    // ── 工友伯伯 ── 從後面那道牆的門走進來，往前拖一條、轉彎、再拖一條回去。走哪一條：挑領先那隊的顏色比對方多最多的
    const send = () => {
      const L = st.cnt[1] > st.cnt[0] ? 2 : 1, len = Math.min(HD * 2 - 1.6, 9), J = st.jan; let best = null, bs = -1e9;
      for (let x = -HW + 1.1; x <= HW - 1.1; x += 0.9) for (const s of [-1, 1]) { const x2 = x + s * 2; if (Math.abs(x2) > HW - 1) continue; let v = rng() * 4; for (let z = -HD + 0.3; z < -HD + len + 1; z += 0.6) for (let q = -0.9; q <= 0.9; q += 0.6) for (const xx of [x, x2]) { const c = at(xx + q, z); v += c === L ? 1 : c > 0 ? -1.3 : 0; } if (v > bs) { bs = v; best = [x, x2, len]; } }
      const z0 = -HD - 1.6, z1 = -HD + len; path = { p: [[best[0], z0], [best[0], z1], [best[1], z1], [best[1], z0]], L: (len + 1.6) * 2 + 2 }; Object.assign(J, { s: 1, x: best[0], z: z0, h: 0, d: 0, n: J.n + 1, tm: L - 1, t: 0 }); env.sfx('horn'); ev('jan', best[0], z0, -1, L - 1);
    };
    const janitor = dt => {
      const J = st.jan; if (!J.s) return; J.t += dt; J.d += (path.L / WALK) * dt; let d = J.d; const P = path.p; let k = 0; for (; k < 3; k++) { const l = Math.hypot(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]); if (d < l) { const u = d / l; J.x = K.lerp(P[k][0], P[k + 1][0], u); J.z = K.lerp(P[k][1], P[k + 1][1], u); J.h = K.angDamp(J.h, Math.atan2(P[k + 1][0] - P[k][0], P[k + 1][1] - P[k][1]), 12, dt); break; } d -= l; }
      if (k > 2) { J.s = 0; return; } log.mop += blot(J.x + Math.sin(J.h) * 0.5, J.z + Math.cos(J.h) * 0.5, MOP, 0);
      for (const p of ps) { const i = p.i, dx = st.x[i] - J.x, dz = st.z[i] - J.z; if (!ok(i) || st.inv[i] > 0 || Math.hypot(dx, dz) > R + 0.6) continue; knock(p, TRIP, 3, dx + (rng() - 0.5), dz, 6); log.trip++; env.pop(p, '哎唷', 'bad'); env.fx(p, 'bad', '撞到工友！'); env.sfx('boing'); ev('trip', st.x[i], st.z[i], i, p.team); env.pads(); }
    };

    // ── 電腦選手 ── sk 是技術值（跟隊伍無關）。每零點幾秒往十二個方向看，哪邊沒塗的、對方的漆比較多就往哪邊推；再加上「自己負責的那一區」，隊友才會散開
    const bt = ps.map(() => ({ sk: 0.1 + rng() * 0.8, c: rng() * 0.3, a: 0, tx: 0, tz: 0, w: 0, k: 0.5 + rng() * 2, bk: -1, go: 0 }));
    const zone = (i, q) => { const m = n[ps[i].team]; let bs = -1; for (let k = 0; k < 5; k++) { const x = (rng() * 2 - 1) * (HW - 1.2), z = (rng() * 2 - 1) * (HD - 1.2); let v = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = at(x + a, z + b); v += c === ps[i].team + 1 || c < 0 ? 0 : c ? 1.2 : 1; } v -= Math.hypot(x - st.x[i], z - st.z[i]) * 0.35; for (const o of team[ps[i].team]) if (o.i !== i && m > 1) v -= Math.max(0, 3.5 - Math.hypot(bt[o.i].tx - x, bt[o.i].tz - z)) * 0.8; if (k === 0 || v > bs) { bs = v; q.tx = x; q.tz = z; } } q.w = 1.6 + rng() * 2; };

    for (const p of ps) { const [x, z] = roller(p.i); blot(x, z, W0, p.team + 1); } // 起點滾筒底下先有一小塊自己的漆
    return {
      st, log, area, HW, HD, CELL, FAR, W0, DASHW, BIGW, SWING, FALL, GFALL, DIRT, KS, get over() { return false; },
      hud() { const [a, b] = pct(), left = SECS - st.t, g = left < FINAL + 0.2 && left > FINAL - 2.6, j = st.jan; return { a, b, unit: '%', say: g ? '金色油漆桶' : nextJ < 1.5 && j.n < 2 ? '工友來拖地' : '', tone: g ? 'yel' : 'dark' }; },
      pad(p) {
        const i = p.i, o = { mode: 'stick', a: '衝', b: '甩', big: '塗', tone: '' }, c = p.team ? '白色' : '紅色'; if (!ok(i)) return { ...o, big: '倒', tone: 'stop', hint: st.dk[i] === 2 ? '被噴得全身是漆，馬上站起來' : st.dk[i] === 3 ? '撞到工友伯伯了，馬上站起來' : '被撞倒了，馬上站起來' };
        if (st.big[i] > 0) return { ...o, big: '大', tone: 'go', hint: '大滾筒！快跑，一次塗一大片' }; if (st.scd[i] <= 0) return { ...o, tone: 'go', hint: '藍鍵甩漆，把旁邊的人噴成你的顏色' };
        return st.on[i] === 2 ? { ...o, big: '滑', tone: 'next', hint: '這是對方的漆，會滑' } : { ...o, hint: `到處跑，把地板塗成${c}` };
      },
      input(p, e) {
        const i = p.i; if (!e.d || !ok(i) || st.end) return;
        if (e.k === 'a' && st.dcd[i] <= 0) { const m = Math.hypot(p.an.x, p.an.y); if (m > 0.3) st.h[i] = Math.atan2(p.an.x, -p.an.y); st.dash[i] = DASH; st.dcd[i] = DASHCD; env.sfx('whoosh'); env.sfx('spray'); env.fx(p, 'good', '衝！'); ev('dash', st.x[i], st.z[i], i, p.team); }
        else if (e.k === 'b' && st.scd[i] <= 0) { // 甩：當場把身邊一圈塗滿，圈裡的對手全身是漆
          st.sw[i] = SWING; st.scd[i] = SWINGCD; log.swing++; blot(st.x[i], st.z[i], SWINGR, p.team + 1, i); ev('swing', st.x[i], st.z[i], i, p.team, SWINGR); env.sfx('spray'); let hit = 0;
          for (const q of team[1 - p.team]) { const j = q.i, dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i]; if (!ok(j) || st.inv[j] > 0 || Math.hypot(dx, dz) > SWINGR + 0.25) continue; hit++; knock(q, SPLAT, 2, dx, dz, 7.5); stain(q, p.team); log.splat++; env.note(p, 'ptSplat'); env.pop(q, '噴！', 'bad'); env.fx(q, 'bad', '被噴了！'); ev('splat', st.x[j], st.z[j], j, p.team); }
          if (hit) env.sfx('splat'); env.fx(p, 'good', hit ? `噴到 ${hit} 個！` : '甩！'); env.pads();
        }
      },
      bot(p, dt) {
        const i = p.i, q = bt[i], c = p.team + 1; q.w -= dt; q.k -= dt; if (!ok(i)) { p.an.x = p.an.y = 0; return; }
        if ((q.c -= dt) <= 0) {
          q.c = 0.16 + rng() * 0.22 + (1 - q.sk) * 0.25; if (q.w <= 0 || Math.hypot(q.tx - st.x[i], q.tz - st.z[i]) < 1.4) zone(i, q);
          q.go = 0; for (const b of st.bk) { const d = Math.hypot(b.x - st.x[i], b.z - st.z[i]), id = b.id * 100 + i; if (d < (b.gold ? 14 : 5.5) && (b.no?.[i] ?? ((b.no ??= {})[i] = rng() < (b.gold ? 0.35 : 0.25) + 0.5 * q.sk ? 1 : 0)) && id) { q.go = 1; q.bx = b.x; q.bz = b.z; } }
          let bs = -1e9, ba = q.a; const off = rng() * 0.52, za = Math.atan2(q.tx - st.x[i], q.tz - st.z[i]);
          for (let k = 0; k < 12; k++) { const a = off + k * 0.5236, sx = Math.sin(a), sz = Math.cos(a); let v = 0; for (let d = 1.3; d <= 4; d += 0.55) for (const s of [-0.35, 0.35]) { const o = at(st.x[i] + sx * d + sz * s, st.z[i] + sz * d - sx * s); v += o < 0 ? -0.55 : o === c ? 0 : o ? 1.05 : 1; } v += Math.cos(a - q.a) * 1.5 + Math.cos(a - za) * 1.7 + K.gauss(rng) * (2.6 * (1.05 - q.sk)); if (v > bs) { bs = v; ba = a; } }
          q.a = q.go ? Math.atan2(q.bx - st.x[i], q.bz - st.z[i]) + K.gauss(rng) * 0.25 * (1.1 - q.sk) : ba;
          if (st.dcd[i] <= 0 && q.k <= 0 && rng() < (q.go ? 0.35 : bs > 9 ? 0.22 : 0.07)) { p.an.x = Math.sin(q.a); p.an.y = -Math.cos(q.a); this.input(p, { k: 'a', d: 1 }); q.k = 0.5 + rng() * 2.5; }
          if (st.scd[i] <= 0) { let near = 0; for (const o of team[1 - p.team]) if (ok(o.i) && st.inv[o.i] <= 0 && Math.hypot(st.x[o.i] - st.x[i], st.z[o.i] - st.z[i]) < SWINGR + (q.sk < 0.4 ? 1.1 : 0)) near++; if (near ? rng() < 0.12 + 0.4 * q.sk : rng() < 0.05 * (1 - q.sk)) this.input(p, { k: 'b', d: 1 }); } // 技術差的常常離太遠就甩
        }
        p.an.x = Math.sin(q.a); p.an.y = -Math.cos(q.a);
      },

      update(dt) {
        st.t += dt; if (st.t >= SECS + 1e-6 && !st.end) { st.end = true; } st.gold = Math.max(0, st.gold - dt); if (st.end) { for (const p of ps) { st.vx[p.i] *= 0.9; st.vz[p.i] *= 0.9; st.down[p.i] = Math.max(0, st.down[p.i] - dt); } return; }
        // 油漆桶：先有落點圈，掉下來才撿得到
        if ((nextB -= dt) <= 0) { nextB = EVERY; if (st.bk.length < 4 && st.t < SECS - 3) { let bx = 0, bz = 0, bd = -1; for (let k = 0; k < 4; k++) { const x = (rng() * 2 - 1) * (HW - 1.5), z = (rng() * 2 - 1) * (HD - 1.3); let d = 9; for (const p of ps) d = Math.min(d, Math.hypot(st.x[p.i] - x, st.z[p.i] - z)); if (d > bd) { bd = d; bx = x; bz = z; } } st.bk.push({ id: ++bid, x: bx, z: bz, t: 0, gold: false, kind: rng() < 0.5 ? 1 : 0 }); env.sfx('soft'); } }
        if (!st.goldOut && st.t >= SECS - FINAL) { st.goldOut = true; st.bk.push({ id: ++bid, x: 0, z: 0, t: 0, gold: true, kind: 1 }); env.sfx('boost'); env.sfx('horn'); env.say('金色油漆桶'); log.lead20 = st.cnt[0] - st.cnt[1]; }
        for (const b of st.bk) { const f = b.gold ? GFALL : FALL, was = b.t; b.t += dt; if (was < f && b.t >= f) { env.sfx('thud'); ev('land', b.x, b.z, -1, -1, b.gold ? 1 : 0); } if (b.t < f) continue; let w = null, wd = PICK + (b.gold ? 0.35 : 0); for (const p of ps) { const d = Math.hypot(st.x[p.i] - b.x, st.z[p.i] - b.z); if (ok(p.i) && d < wd) { wd = d; w = p; } } if (w) { b.got = 1; pickup(w, b); } } if (st.bk.some(b => b.got)) st.bk = st.bk.filter(b => !b.got);
        if ((nextJ -= dt) <= 0) { nextJ = JANITOR; if (st.t < SECS - 4) send(); }

        for (const p of ps) {
          const i = p.i, dn = st.down[i] > 0; for (const k of ['dash', 'dcd', 'sw', 'down', 'dirt', 'big', 'inv', 'joy']) if (st[k][i] > 0) st[k][i] = Math.max(0, st[k][i] - dt); if (st.scd[i] > 0 && (st.scd[i] = Math.max(0, st.scd[i] - dt)) === 0) env.fx(p, 'go', '可以甩了');
          const ice = st.on[i] === 2, m = Math.max(1, Math.hypot(p.an.x, p.an.y)); if (ice) log.foe += dt;
          if (st.down[i] > 0) { const f = Math.exp(-dt * 4.2); st.vx[i] *= f; st.vz[i] *= f; if (st.dk[i] === 2 && Math.hypot(st.vx[i], st.vz[i]) > 1) blot(st.x[i], st.z[i], 0.34, st.dc[i] + 1); } // 滑倒：四腳朝天滑出去；全身是漆的人還會拖出一條對方的顏色
          else if (st.dash[i] > 0) { const mm = Math.hypot(p.an.x, p.an.y); if (mm > 0.3) st.h[i] = K.angDamp(st.h[i], Math.atan2(p.an.x, -p.an.y), 3.2, dt); st.vx[i] = Math.sin(st.h[i]) * SPD * DASHV; st.vz[i] = Math.cos(st.h[i]) * SPD * DASHV; }
          else { const sp = SPD * more[p.team] ** 0.45 * wind(p.team) * (ice ? FOE : st.on[i] === 1 ? OWN : 1) * (st.sw[i] > 0 ? 0.4 : 1), ax = (p.an.x / m) * sp, az = (-p.an.y / m) * sp, e = 1 - Math.exp(-dt * (ice ? ICE : GRIP)); st.vx[i] += (ax - st.vx[i]) * e; st.vz[i] += (az - st.vz[i]) * e; if (Math.hypot(ax, az) > 0.5) st.h[i] = K.angDamp(st.h[i], Math.atan2(ax, az), 11, dt); }
          st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt; if (dn && st.down[i] <= 0) env.pads();
        }
        // 衝刺撞到對手（身體或滾筒碰到都算）
        for (const p of ps) { const i = p.i; if (st.dash[i] <= 0) continue; const [rx, rz] = roller(i); for (const q of team[1 - p.team]) { const j = q.i; if (!ok(j) || st.inv[j] > 0) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i]; if (Math.min(Math.hypot(dx, dz) - 0.35, Math.hypot(st.x[j] - rx, st.z[j] - rz)) > 0.85) continue; knock(q, BUMP, 1, dx + Math.sin(st.h[i]), dz + Math.cos(st.h[i]), BUMPV); log.bump++; env.note(p, 'ptBump'); env.pop(q, '撞飛', 'bad'); env.fx(p, 'good', '撞倒了！'); env.fx(q, 'bad', '被撞倒！'); env.sfx('bump'); ev('bump', st.x[j], st.z[j], j, p.team); env.pads(); } }
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { if (!ok(i) || !ok(j)) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-4) continue; const k = (R * 2 - d) / 2 / d; st.x[i] -= dx * k; st.z[i] -= dz * k; st.x[j] += dx * k; st.z[j] += dz * k; }
        for (const p of ps) { // 留在場內（滾筒也不能穿牆）、塗地板、看前面是誰的漆
          const i = p.i; let rx = 0, rz = 0; if (ok(i)) { [rx, rz] = roller(i); const cx = K.clamp(rx, -HW + 0.3, HW - 0.3), cz = K.clamp(rz, -HD + 0.3, HD - 0.3); st.x[i] += cx - rx; st.z[i] += cz - rz; } st.x[i] = K.clamp(st.x[i], -HW + R, HW - R); st.z[i] = K.clamp(st.z[i], -HD + R, HD - R); if (!ok(i)) continue;
          [rx, rz] = roller(i); const w = width(i), f = w + 0.2, s = at(rx + Math.sin(st.h[i]) * f, rz + Math.cos(st.h[i]) * f), c = s <= 0 ? 0 : s === p.team + 1 ? 1 : 2; if (c !== onc[i]) { onc[i] = c; ont[i] = 0; } else ont[i] += dt; if (st.on[i] !== c && ont[i] > (c === 2 ? 0.05 : 0.14)) st.on[i] = c;
          blot(rx, rz, w, p.team + 1, i); const k = st.big[i] > 0 ? 'b' : st.scd[i] <= 0 ? 's' : st.on[i] === 2 ? 'x' : ''; if (k !== key[i]) { key[i] = k; env.pads(); }
        }
        janitor(dt);
      },
      // 百分比一樣就比實際格數
      score() { const s = pct(), tie = s[0] === s[1] && st.cnt[0] !== st.cnt[1]; return { team: [...st.cnt], show: s.map(String), unit: tie ? '同分，比誰多塗幾格' : '%', eps: 0.5, stat: new Map(ps.map((p, i) => [p, Math.round(area[i])])), statUnit: '㎡', statName: '塗了' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { HW, HD, FAR, W0, SWING, DIRT } = game, { GX, GZ } = game.st, SC = N > 10 ? 1.42 : 1.5, TAU = Math.PI * 2, HP = Math.PI / 2, RED = '#e2362a', BLUE = '#2456a6', WHT = '#fbf8f0', TC = [RED, WHT], INK = ['#e5190f', '#f7f6f2'], FL = 0.14, TILT = 0.84, half = HW * 1.1 + 1.5;
    const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), UP = new T.Vector3(0, 1, 0), D = new T.Vector3(), H = new T.Vector3(), junk = [];
    const flat = g => g.rotateX(-HP), keep = m => (junk.push(m), m), basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, n, cast = false) => { const e = new T.InstancedMesh(g, m, n); e.frustumCulled = false; e.castShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    const canvas = (W, h, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = h; fn(c.getContext('2d')); const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
    const rod = (k, mat, a, b, r, c) => { const p = new T.Vector3(...a), q = new T.Vector3(...b), l = p.distanceTo(q), m = new T.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new T.Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize()), new T.Vector3(1, 1, 1)); k.add(mat, G.cap(r, l, 4, 8), m, c); };
    V.root.position.y = FL; V.root.updateMatrixWorld(true); V.light(0, 0, HW + 4); // 整塊地墊高一點，操場的草才不會穿出來

    // ── 柏油操場：地上本來就有褪色的跳房子和四方格 ──
    const PX = 64, asphalt = canvas(Math.round(HW * 2 * PX), Math.round(HD * 2 * PX), g => {
      const W = HW * 2 * PX, h = HD * 2 * PX, r = U.rng32(12), m = x => x * PX; g.fillStyle = '#3d414b'; g.fillRect(0, 0, W, h); for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.09)'; g.fillRect(r() * W, r() * h, 2 + r() * 3, 2 + r() * 3); }
      for (let i = 0; i < 7; i++) { let x = r() * W, y = r() * h, a = r() * TAU; g.strokeStyle = 'rgba(16,18,24,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { a += (r() - 0.5) * 1.1; x += Math.cos(a) * 26; y += Math.sin(a) * 26; g.lineTo(x, y); } g.stroke(); }
      g.strokeStyle = g.fillStyle = 'rgba(236,232,214,.5)'; g.lineWidth = 6; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 ${m(0.62)}px "YDH Num"`; const b = 0.95, cx = m(HW * 0.5), cy = m(HD);
      [[0, 0], [1, -0.5], [1, 0.5], [2, 0], [3, -0.5], [3, 0.5], [4, 0]].forEach(([a, c], i) => { const x = cx + m((a - 2.5) * b), y = cy + m((c - 0.5) * b); g.strokeRect(x, y, m(b), m(b)); g.fillText(String(i + 1), x + m(b / 2), y + m(b / 2)); });
      const q = m(HD * 0.95), x0 = m(HW * 1.5) - q / 2, y0 = m(HD) - q / 2; g.strokeRect(x0, y0, q, q); g.beginPath(); g.moveTo(x0 + q / 2, y0); g.lineTo(x0 + q / 2, y0 + q); g.moveTo(x0, y0 + q / 2); g.lineTo(x0 + q, y0 + q / 2); g.stroke(); ['A', 'B', 'C', 'D'].forEach((s, i) => g.fillText(s, x0 + q * (0.25 + (i % 2) * 0.5), y0 + q * (0.25 + (i >> 1) * 0.5))); g.lineWidth = 8; g.strokeRect(m(0.35), m(0.35), W - m(0.7), h - m(0.7));
    });
    // ── 油漆層：一格一個點的小貼圖，規則的格子變了才更新；邊緣的圓角、噴點、厚度、濕亮都在著色器裡算，不會看到方格 ──
    const cov = new Float32Array(GX * GZ * 3), pix = new Uint8Array(GX * GZ * 4), last = new Uint8Array(GX * GZ), hot = new Set(), pt = keep(new T.DataTexture(pix, GX, GZ, T.RGBAFormat)); pt.minFilter = pt.magFilter = T.LinearFilter; pt.needsUpdate = true;
    const fm = keep(V.toy({ vertexColors: false, map: asphalt, roughness: 0.9, key: 'ptfloor', rim: 0.15, world: true, u: { uPt: { value: pt }, uG: { value: new T.Vector2(GX, GZ) }, uF: { value: new T.Vector2(HW * 2, HD * 2) }, uRd: { value: new T.Color(INK[0]) }, uWt: { value: new T.Color('#f4f3ee') } }, vsHead: 'varying vec2 vF;', vs: 'vF = position.xz;',
      fsHead: `varying vec2 vF; uniform sampler2D uPt; uniform vec2 uG, uF; uniform vec3 uRd, uWt; float pH, pWet; vec3 pN;
        vec4 pbs(vec2 q){ vec2 u = (q / uF + .5) * uG - .5, i = floor(u), f = fract(u), a = 1. - f; vec2 w0 = a * a * a / 6., w1 = (4. - 6. * f * f + 3. * f * f * f) / 6., w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3, g0 = w0 + w1, g1 = w2 + w3, h0 = (i - .5 + w1 / g0) / uG, h1 = (i + 1.5 + w3 / g1) / uG;
          return g0.y * (g0.x * texture2D(uPt, h0) + g1.x * texture2D(uPt, vec2(h1.x, h0.y))) + g1.y * (g0.x * texture2D(uPt, vec2(h0.x, h1.y)) + g1.x * texture2D(uPt, h1)); }
        float pht(vec4 c, vec2 q){ float s = c.r + c.g; return smoothstep(.4, .58, s + (vn(q * 3.3) - .5) * .3 * step(.01, s) + (vn(q * 10.) - .5) * .16 * step(.01, s) + smoothstep(.76, .84, vn(q * 6.5 + 7.)) * smoothstep(.02, .16, s) * .42); }
        float psd(vec4 c, vec2 q){ return smoothstep(-.05, .05, c.g - c.r + (vn(q * 4.1 + 3.) - .5) * .5 * (1. - abs(c.g - c.r))); }`,
      fs: `{ vec4 c = pbs(vF); vec2 e = vec2(.07, 0.), qx = vF + e.xy, qz = vF + e.yx; vec4 cx = pbs(qx), cz = pbs(qz); pH = pht(c, vF); pWet = c.b * (1. - pH); float s = psd(c, vF), hx = pht(cx, qx), hz = pht(cz, qz);
        float b0 = pH * .045 + vn(vF * 2.2) * .012 * pH; vec2 gr = vec2(hx * .045 + vn(qx * 2.2) * .012 * pH - b0, hz * .045 + vn(qz * 2.2) * .012 * pH - b0) / .07 + vec2(psd(cx, qx) - s, psd(cz, qz) - s) * pH * .35; pN = normalize(vec3(-gr.x, 1., -gr.y));
        vec3 k = mix(uRd, uWt, s) * (.93 + .1 * vn(vF * 1.7)); k *= 1. - .25 * (1. - hx * hz); diffuseColor.rgb = mix(diffuseColor.rgb * mix(1., .55, pWet), k, pH); }`,
      fsN: 'normal = normalize((viewMatrix * vec4(pN, 0.)).xyz); roughnessFactor = mix(mix(.92, .16, pWet), .24, pH); totalEmissiveRadiance += diffuseColor.rgb * pH * mix(.16, .34, smoothstep(.2, .6, diffuseColor.g));' /* 夕陽很低，影子裡的漆自己亮一點，紅的才紅、白的才白 */ }));
    const floor = V.mesh(flat(new T.PlaneGeometry(HW * 2, HD * 2)), fm, { cast: false }); floor.position.y = 0.02;
    const paintFloor = (g, dt) => { // 只處理剛變色的格子和還在淡入的格子
      for (let i = 0; i < g.length; i++) if (g[i] !== last[i]) { if (!g[i]) cov[i * 3 + 2] = 1; last[i] = g[i]; hot.add(i); }
      if (!hot.size) return; const k = dt > 0 ? 1 - Math.exp(-dt * 22) : 1;
      for (const i of hot) {
        const o = last[i], a = i * 3; let d = 0; for (let c = 0; c < 2; c++) { const t = o === c + 1 ? 1 : 0, e = t - cov[a + c]; cov[a + c] = Math.abs(e) < 0.02 ? t : cov[a + c] + e * k; d += Math.abs(e); }
        if (cov[a + 2] > 0) { cov[a + 2] = Math.max(0, cov[a + 2] - dt * 0.4); d += 1; } for (let c = 0; c < 3; c++) pix[i * 4 + c] = cov[a + c] * 255; pix[i * 4 + 3] = 255; if (d < 0.02) hot.delete(i);
      } pt.needsUpdate = true;
    };

    // ── 場邊：矮牆、鐵絲網、校車、油漆桶、梯子、油漆未乾的立牌、蓋著塑膠布的長椅、滴到漆的三角錐 ──
    const cans = [RED, '#f4f3ee', '#2fa8a0', '#ff8a3d', '#5b8fd6', '#7bd16b'];
    const can = (k, x, z, c, s = 1, tip = 0) => k.at(mx(x, tip ? 0.3 * s : 0, z, 0, x * 3, tip ? HP : 0, s), q => { q.add('metal', G.cyl(0.3, 0.3, 0.62, 20), mx(0, 0.31, 0), '#c4cbd2'); q.add('gloss', G.cyl(0.308, 0.308, 0.34, 20), mx(0, 0.3, 0), c); q.add('metal', G.tor(0.3, 0.028, 6, 22), mx(0, 0.62, 0, HP), '#e3e8ec'); q.add('gloss', G.cyl(0.27, 0.27, 0.02, 20), mx(0, 0.615, 0), c); for (let i = 0; i < 4; i++) q.add('gloss', G.cap(0.035, 0.1 + (i % 3) * 0.08, 4, 6), mx(Math.cos(i * 1.4) * 0.3, 0.52 - (i % 3) * 0.04, Math.sin(i * 1.4) * 0.3), c); });
    const signT = canvas(512, 640, g => { const Y = '#ffcf2e', K = '#1d1b22'; g.fillStyle = Y; g.fillRect(0, 0, 512, 640); g.fillStyle = K; g.fillRect(24, 24, 464, 592); g.fillStyle = Y; g.fillRect(40, 40, 432, 560); g.fillStyle = K; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 190px "YDH Num"'; g.fillText('WET', 256, 150, 390); g.fillText('PAINT', 256, 345, 390); g.font = '900 96px "YDH"'; g.fillText('油漆未乾', 256, 520); });
    const BZ = -HD - 0.2, busX = -HW * 0.95, busZ = -HD - 4.8, cz = -HD - 1.25;
    V.kit(k => {
      k.add('matte', G.box(HW * 2 + 6, FL + 0.02, HD * 2 + 1.0, 0.03), mx(0, -FL / 2, 0), '#8f8b84'); k.add('matte', G.box(HW * 2 + 18, FL + 0.02, 7.6, 0.03), mx(0, -FL / 2, -HD - 3.9), '#a19b90');
      const curb = (x, z, len, ry, h) => k.at(mx(x, 0, z, 0, ry), q => { const m = Math.round(len / 1.5), l = len / m; for (let i = 0; i < m; i++) q.add('matte', G.box(l - 0.03, h, 0.3, 0.06), mx(-len / 2 + (i + 0.5) * l, h / 2, 0), i % 2 ? '#f0e4c4' : '#2fa8a0', { ao: 0.15, j: 0.03 }); });
      curb(0, BZ, HW * 2 + 0.8, 0, 0.42); curb(0, HD + 0.2, HW * 2 + 0.8, 0, 0.3); for (const s of [-1, 1]) curb(s * (HW + 0.2), 0, HD * 2, HP, 0.36);
      for (let i = 0; i <= 8; i++) k.add('metal', G.cyl(0.06, 0.06, 2.1, 8), mx(-HW - 2 + (i * (HW * 2 + 4)) / 8, 1.05, -HD - 3.2), '#aeb8c0'); k.add('metal', G.cyl(0.05, 0.05, HW * 2 + 4, 8), mx(0, 2.08, -HD - 3.2, 0, 0, HP), '#aeb8c0');
      for (let i = 0; i < 5; i++) can(k, -HW + 1 + i * 0.72, cz - (i % 2) * 0.22, cans[i % 6]); for (let i = 0; i < 2; i++) k.at(mx(0, 0.64, 0), q => can(q, -HW + 1.4 + i * 1.44, cz - 0.1, cans[(i * 2 + 3) % 6])); for (let i = 0; i < 4; i++) can(k, HW - 1.2 - i * 0.78, cz - (i % 2) * 0.2, cans[(i + 2) % 6]); can(k, HW - 4.6, cz + 0.1, RED, 1, 1);
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
        const x = s * (HW + 1.15), z = -HD + 1.4 + i * (HD * 0.5); if (i % 2) { can(k, x, z, cans[(i + (s > 0 ? 1 : 4)) % 6], 1.1); continue; } const c = s < 0 ? '#5b8fd6' : '#7bd16b';
        k.add('gloss', G.cone(0.34, 0.86, 18), mx(x, 0.48, z), '#ff7a2d'); k.add('gloss', G.cyl(0.2, 0.25, 0.16, 18), mx(x, 0.5, z), '#ffffff'); k.add('gloss', G.box(0.8, 0.08, 0.8, 0.03), mx(x, 0.05, z), '#ff7a2d'); k.add('gloss', G.ball(0.13, 12, 8), mx(x, 0.88, z), c); for (let j = 0; j < 5; j++) k.add('gloss', G.cap(0.04, 0.14 + (j % 3) * 0.12, 4, 6), mx(x + Math.cos(j * 1.26) * 0.13, 0.72 - (j % 3) * 0.06, z + Math.sin(j * 1.26) * 0.13), c); k.add('gloss', G.cyl(0.3, 0.34, 0.02, 16), mx(x + 0.3 * s, 0.02, z + 0.35), c);
      }
      const lx = HW * 0.42; for (const q of [-1, 1]) for (const s of [-1, 1]) rod(k, 'matte', [lx + s * 0.45, 0, cz + q * 0.5], [lx + s * 0.3, 2.3, cz], 0.055, '#e0a552'); for (let i = 1; i < 6; i++) k.add('matte', G.box(0.86 - i * 0.05, 0.07, 0.16, 0.02), mx(lx, i * 0.38, cz + 0.5 * (1 - i * 0.165)), '#efc27a'); k.add('matte', G.box(0.78, 0.09, 0.42, 0.03), mx(lx, 2.33, cz), RED); k.at(mx(0, 2.37, 0), q => can(q, lx, cz, '#5b8fd6', 0.7)); // 梯子，頂上還放著一桶
      const bx = 0.1; k.add('matte', G.box(2.6, 0.12, 0.6, 0.04), mx(bx, 0.55, cz), '#c98f4e'); k.add('matte', G.box(2.6, 0.5, 0.1, 0.04), mx(bx, 1.02, cz - 0.32), '#c98f4e'); for (const s of [-1, 1]) k.add('metal', G.box(0.1, 0.55, 0.5, 0.03), mx(bx + s * 1.05, 0.27, cz), '#5c6671');
      for (const x of [-HW * 0.24, HW * 0.24]) k.at(mx(x, 0, cz + 0.35), q => { q.add('matte', G.box(1.06, 1.36, 0.06, 0.03), mx(0, 0.72, 0, -0.2), '#1d1b22'); q.add('matte', G.box(1.06, 1.36, 0.06, 0.03), mx(0, 0.72, -0.5, 0.2), '#1d1b22'); });
      k.at(mx(busX, 0, busZ), q => { // 停在操場邊的黃色校車
        const Y = '#ffb81f', L = Math.min(9, HW * 0.86), m = Math.floor((L - 0.8) / 0.95); q.add('gloss', G.box(L, 2.1, 2.3, 0.28, 3), mx(0, 1.75, 0), Y); q.add('gloss', G.box(1.7, 1.15, 2.0, 0.24, 3), mx(L / 2 + 0.6, 1.2, 0), Y); for (const y of [1.0, 1.42]) q.add('matte', G.box(L - 0.3, 0.08, 0.05, 0.02), mx(-0.05, y, 1.16), '#23222a'); for (let i = 0; i < m; i++) q.add('gloss', G.box(0.74, 0.62, 0.06, 0.08), mx(-L / 2 + 0.85 + i * 0.95, 2.05, 1.14), '#34506b');
        for (const x of [-L / 2 + 1.5, L / 2 - 0.1]) { q.add('matte', G.cyl(0.52, 0.52, 0.4, 24), mx(x, 0.52, 1.0, HP), '#23222a'); q.add('metal', G.cyl(0.24, 0.24, 0.42, 16), mx(x, 0.52, 1.02, HP), '#d5dbe0'); } q.add('gloss', G.ball(0.13, 12, 8), mx(L / 2 + 1.42, 1.3, 0.72), '#fff6cf'); q.add('gloss', G.ball(0.12, 12, 8), mx(L / 2 - 0.5, 2.9, 0.8), RED);
      });
    });
    const sm = keep(V.toy({ vertexColors: false, map: signT, roughness: 0.6, key: 'ptsign' })); for (const x of [-HW * 0.24, HW * 0.24]) { const m = V.mesh(new T.PlaneGeometry(0.98, 1.26), sm); m.position.set(x, 0.73, cz + 0.39); m.rotation.x = -0.2; }
    const busT = canvas(512, 64, g => { g.fillStyle = '#23222a'; g.font = '400 56px "YDH Num"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('SCHOOL BUS', 256, 34); }), bm = V.mesh(new T.PlaneGeometry(3.2, 0.4), basic({ map: busT }), { cast: false }); bm.position.set(busX, 2.6, busZ + 1.17);
    const netT = canvas(64, 64, g => { g.strokeStyle = '#d5dde2'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 0); g.lineTo(64, 64); g.moveTo(64, 0); g.lineTo(0, 64); g.stroke(); }); netT.wrapS = netT.wrapT = T.RepeatWrapping; netT.repeat.set((HW * 2 + 4) / 0.4, 5); const net = V.mesh(new T.PlaneGeometry(HW * 2 + 4, 2), basic({ map: netT, opacity: 0.55 }), { cast: false }); net.position.set(0, 1.05, -HD - 3.2);
    const wrap = V.mesh(G.box(2.9, 0.95, 0.95, 0.16, 3), keep(V.toy({ vertexColors: false, color: '#e8f4fa', transparent: true, opacity: 0.42, roughness: 0.12, depthWrite: false, key: 'ptwrap', rim: 2 })), { cast: false }); wrap.position.set(0.1, 0.86, cz - 0.13);

    // ── 滾筒：桿子、鐵架、會轉的滾筒（一圈毛有深淺條紋，才看得出在轉） ──
    const mkDrum = t => { const k = new V.Kit(4), c = t ? '#fdfcf8' : '#e8261a', c2 = t ? '#5f8fd8' : '#ffd9c8', e = t ? BLUE : '#fff0e0'; k.add('gloss', G.cyl(0.235, 0.235, W0 * 2, 24), mx(0, 0, 0, 0, 0, HP), c); for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6; k.add('gloss', G.box(W0 * 2 - 0.02, 0.05, 0.09, 0.02), mx(0, Math.cos(a) * 0.225, Math.sin(a) * 0.225, a), c2); } for (const s of [-1, 1]) { k.add('gloss', G.cyl(0.2, 0.2, 0.05, 20), mx(s * W0, 0, 0, 0, 0, HP), e); k.add('gloss', G.box(0.07, 0.3, 0.08, 0.02), mx(s * (W0 + 0.01), 0, 0), c2); } return k.build(V.M); };
    const mkFrame = () => { const k = new V.Kit(4), c = '#d3dbe2', X = W0 + 0.1; rod(k, 'metal', [0, 0.36, -0.3], [X, 0.36, -0.3], 0.035, c); rod(k, 'metal', [X, 0.36, -0.3], [X, 0, 0], 0.035, c); rod(k, 'metal', [X, 0, 0], [X - 0.14, 0, 0], 0.035, c); return k.build(V.M); };
    const poleG = G.cyl(0.05, 0.05, 1, 10), poleM = [RED, BLUE].map(c => keep(V.toy({ vertexColors: false, color: c, roughness: 0.4, key: 'ptpole' })));
    const RG = ps.map(p => { const g = V.add(new T.Group()), d = mkDrum(p.team), f = mkFrame(), o = V.mesh(poleG, poleM[p.team]); g.add(d, f, o); return { g, d, f, o, roll: 0, ws: 1 }; });
    const rig = (r, hx, hy, hz, dx, dy, dz, sx, sr, flip) => { // 手的位置 → 滾筒的位置，中間的桿子自己接起來。flip：舉過頭頂
      const fs = 0.55 + 0.45 * sr, fy = 0.36 * fs * (flip ? -1 : 1), fz = 0.3 * fs * (flip ? 0.2 : 1); r.d.position.set(dx, dy, dz); r.d.scale.set(sx, sr, sr); r.d.rotation.x = r.roll; r.f.position.set(dx, dy, dz); r.f.scale.set(sx, flip ? -fs : fs, flip ? fs * 0.2 : fs); H.set(hx, hy, hz); D.set(dx, dy + fy, dz - fz);
      const l = H.distanceTo(D); r.o.position.copy(H).add(D).multiplyScalar(0.5); r.o.scale.set(1, l, 1); r.o.quaternion.setFromUnitVectors(UP, D.sub(H).normalize());
    };

    // ── 選手、身上的漆 ──
    const A = ps.map(p => V.actor(p)), base = A.map(a => a.pal.map(c => c.clone())), stainC = INK.map(c => new T.Color(c)), blobM = INK.map(c => keep(V.toy({ vertexColors: false, color: c, roughness: 0.22, key: 'ptblob', rim: 1.3 })));
    const mkBlob = L => T.mergeGeometries(L.map(([x, y, z, r, sy = 1, sz = 0.5]) => { const g = G.ball(r, 12, 8); g.scale(1, sy, sz); g.applyMatrix4(mx(0, 0, 0, 0, Math.atan2(x, z), 0)); g.translate(x, y, z); return g; }));
    const headG = mkBlob([[0.07, 0.61, 0.02, 0.15, 0.45, 1], [-0.13, 0.57, 0.08, 0.1, 0.5, 1], [0.17, 0.45, 0.31, 0.085], [0.18, 0.35, 0.315, 0.045, 1.7], [-0.2, 0.2, 0.28, 0.095], [-0.21, 0.1, 0.25, 0.04, 1.8], [0.05, 0.03, 0.3, 0.06], [-0.33, 0.42, 0.06, 0.1], [0.3, 0.2, -0.16, 0.13], [-0.1, 0.35, -0.35, 0.15]]), bodyG = mkBlob([[0.08, 0.13, 0.15, 0.08], [0.085, 0.03, 0.17, 0.035, 2], [-0.1, -0.05, 0.16, 0.07], [0.04, 0.06, -0.17, 0.1]]);
    const blobs = A.map(a => [headG, bodyG].map((g, k) => { const m = new T.Mesh(g, blobM[0]); m.castShadow = true; m.visible = false; a.bones[k ? 1 : 2].add(m); return m; })), SOAK = [0.62, 0.92, 0.85, 0.8, 0.8, 0.75];
    const dye = (i, k, c, bl) => { const L = A[i].pal, B = base[i]; for (let j = 0; j < 6; j++) L[j].copy(B[j]).lerp(stainC[c], SOAK[j] * k); for (const m of blobs[i]) { m.visible = bl > 0.02; m.material = blobM[c]; m.scale.setScalar(Math.max(0.01, bl)); } };
    const footO = inst(flat(new T.RingGeometry(0.6, 0.82, 32)), mark({ opacity: 0.8 }), 16), foot = inst(flat(new T.RingGeometry(0.65, 0.76, 32)), mark({ polygonOffsetFactor: -10 }), 16), rings = inst(flat(new T.RingGeometry(0.86, 1, 40)), mark({ opacity: 0.95, polygonOffsetFactor: -10 }), 12), dot = inst(flat(new T.CircleGeometry(1, 32)), mark({ opacity: 0.35 }), 6);
    const starM = keep(V.toy({ vertexColors: false, color: '#ffd23f', roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.8, key: 'dstar' })), stars = inst(new T.OctahedronGeometry(0.14, 0), starM, 64), drops = inst(G.ball(1, 8, 6), keep(V.toy({ vertexColors: false, roughness: 0.2, key: 'ptdrop', rim: 1.2, fsN: 'totalEmissiveRadiance += diffuseColor.rgb * .28;' })), 420, true), flames = inst(G.cone(0.16, 0.6, 8), keep(new T.MeshBasicMaterial({ toneMapped: false })), 24), ALL = [footO, foot, rings, dot, stars, drops, flames], P = [];
    const burst = (x, y, z, c, n, v0, up, s = 0.12, r0 = 0.2) => { for (let i = 0; i < n; i++) { const a = Math.random() * TAU, q = v0 * (0.45 + Math.random() * 0.75); if (P.length > 400) P.shift(); P.push({ x: x + Math.sin(a) * r0, y, z: z + Math.cos(a) * r0, vx: Math.sin(a) * q, vy: up * (0.5 + Math.random() * 0.8), vz: Math.cos(a) * q, s: s * (0.3 + Math.random() * 0.75), c }); } }; // 飛出去的漆滴，落地就消失

    // ── 油漆桶（一般的藍綠色、最後那桶金色） ──
    const bucket = gold => {
      const k = new V.Kit(4), c = gold ? '#ffc21f' : '#16b3a6', L = [RED, '#fdfcf8', '#ff9a1f']; k.add(gold ? 'metal' : 'gloss', G.lathe([[0.001, 0], [0.4, 0], [0.42, 0.04], [0.52, 0.86], [0.56, 0.9], [0.56, 0.95], [0.5, 0.95]], 28), null, c); k.add('gloss', G.lathe([[0.462, 0.3], [0.472, 0.3], [0.506, 0.62], [0.495, 0.62]], 28), null, '#ffffff'); k.add('metal', G.tor(0.54, 0.03, 6, 24, Math.PI), mx(0, 0.88, 0, -0.5), '#eef2f5'); k.add('gloss', G.cyl(0.5, 0.5, 0.04, 24), mx(0, 0.86, 0), gold ? '#ffe27a' : L[2]);
      L.forEach((q, i) => k.add('gloss', G.ball(0.25, 14, 10), mx(Math.cos(i * 2.1) * 0.22, 0.88, Math.sin(i * 2.1) * 0.22, 0, 0, 0, 1, 0.6, 1), gold ? '#ffe27a' : q)); for (let i = 0; i < 6; i++) k.add('gloss', G.cap(0.05, 0.12 + (i % 3) * 0.12, 4, 6), mx(Math.cos(i * 1.05 + 0.3) * 0.54, 0.78 - (i % 3) * 0.06, Math.sin(i * 1.05 + 0.3) * 0.54), gold ? '#ffe27a' : L[i % 3]); const g = V.add(k.build(V.M)); g.visible = false; return g;
    }, BK = [0, 1, 2, 3, 4].map(() => bucket(false)), GB = bucket(true);

    // ── 工友伯伯：灰色工作服、灰帽子、拖把、水桶，頭上冒火 ──
    const jan = V.npc(6), JS = SC * 1.18, hotC = new T.Color('#ff3b22'), skin = new T.Color('#f0b48c'); ['#f0b48c', '#93a1ae', '#75828e', '#fffdf6', '#2c2a30'].forEach((c, i) => jan.pal[i].set(c)); jan.pal[6].set('#93a1ae'); jan.pal[7].set('#4a545e'); jan.tm.color.set('#59646f'); jan.g.scale.setScalar(JS);
    { const k = new V.Kit(2); k.add('matte', new T.SphereGeometry(0.385, 22, 10, 0, TAU, 0, HP * 0.92), mx(0, 0.37, -0.01, 0, 0, 0, 1, 0.8, 1), '#a9b6c2'); k.add('matte', G.cyl(0.26, 0.26, 0.04, 20), mx(0, 0.42, 0.3, 0.12, 0, 0, 1, 1, 0.8), '#7e8b97'); jan.bones[2].add(k.build(V.M)); }
    const madT = canvas(128, 128, g => { g.font = '900 104px "YDH"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 20; g.strokeStyle = '#ffffff'; g.strokeText('怒', 64, 68); g.fillStyle = '#e2261a'; g.fillText('怒', 64, 68); }), mad = V.mesh(new T.PlaneGeometry(1.35, 1.35), basic({ map: madT, depthTest: false, toneMapped: false }), { cast: false }); mad.receiveShadow = false; mad.rotation.x = -TILT; mad.renderOrder = 5;
    const mop = V.add(new T.Group()); { const k = new V.Kit(3); rod(k, 'matte', [0, 0.16, 0], [0, 2.0, -0.95], 0.05, '#e0a552'); k.add('gloss', G.box(1.5, 0.12, 0.3, 0.05), mx(0, 0.24, 0), '#3d78c9'); for (let i = 0; i < 17; i++) for (const q of [-1, 0, 1]) k.add('matte', G.cap(0.06, 0.3, 4, 6), mx((i - 8) * 0.098, 0.09, q * 0.17, HP - 0.35 * q, (i - 8) * 0.03, 0), (i + q) % 2 ? '#eef0ea' : '#cfd4cc'); k.build(V.M, { parent: mop }); }
    const pail = V.add(new T.Group()); { const k = new V.Kit(3); k.add('gloss', G.lathe([[0.001, 0.1], [0.3, 0.1], [0.42, 0.62], [0.45, 0.66], [0.4, 0.66]], 22), null, '#ff9a1f'); k.add('gloss', G.cyl(0.4, 0.4, 0.03, 20), mx(0, 0.58, 0), '#9fd6ea'); for (const s of [-1, 1]) for (const q of [-1, 1]) k.add('matte', G.ball(0.08, 10, 8), mx(s * 0.22, 0.08, q * 0.22), '#2c2a30'); k.build(V.M, { parent: pail }); }

    const ph = ps.map(() => 0); let seen = -1, clock = 0, cheer = 0, swap = 0, wasRes = false, won = -1;
    const fxs = e => { // 規則那邊發生的事 → 漆滴、光圈、震動
      const q = V.w(e.x, 0.1, e.z, w), c = INK[e.tm];
      if (e.k === 'dash') { burst(e.x, 0.3, e.z, c, 10, 3, 3, 0.1); V.fx.dust(q.x, 0.2, q.z, 5, { v: 2 }); }
      else if (e.k === 'swing') { burst(e.x, 0.9, e.z, c, 64, 5.4, 3.4, 0.15, 0.7); V.fx.ring(q.x, q.z, c, e.o * 1.1, 0.24, 0.4); V.dir.shake(0.1); }
      else if (e.k === 'splat') { burst(e.x, 1.4, e.z, c, 26, 3.2, 4.5, 0.17); V.dir.shake(0.18); }
      else if (e.k === 'bump') { burst(e.x, 0.8, e.z, c, 14, 4, 3.5, 0.11); V.fx.pop(q.x, 1, q.z, '#ffd23f', 12, { v: 4, s: 0.08 }); V.fx.dust(q.x, 0.2, q.z, 8, { v: 2.4 }); V.dir.shake(0.15); }
      else if (e.k === 'trip') { V.fx.pop(q.x, 1, q.z, '#9fd6ea', 14, { v: 4, s: 0.09, hdr: 1 }); V.fx.dust(q.x, 0.2, q.z, 6, { v: 2 }); }
      else if (e.k === 'land') { V.fx.dust(q.x, 0.2, q.z, 14, { v: 3, s: 0.22 }); V.fx.ring(q.x, q.z, e.o ? '#ffc21f' : '#7ff0e4', 2.4, 0.24, 0.5); if (e.o) V.dir.shake(0.4); }
      else if (e.k === 'big') { V.fx.ring(q.x, q.z, '#ffd23f', 2.4, 0.24, 0.5); V.fx.pop(q.x, 1.2, q.z, '#ffd23f', 24, { v: 5, s: 0.09 }); cheer = Math.max(cheer, 0.6); }
      else if (e.k === 'bomb' || e.k === 'gold') { const g = e.k === 'gold'; burst(e.x, 0.6, e.z, c, g ? 200 : 110, e.o * 1.9, g ? 8 : 6, g ? 0.26 : 0.2, 0.4); if (g) burst(e.x, 0.6, e.z, '#ffc21f', 60, e.o * 1.6, 9, 0.2, 0.4); V.fx.ring(q.x, q.z, c, e.o * 1.15, 0.26, 0.6); V.fx.ring(q.x, q.z, g ? '#ffc21f' : '#ffffff', e.o * 0.8, 0.27, 0.5); V.stage.flash(g ? 0.35 : 0.16, g ? [1, 0.88, 0.5] : [1, 1, 1]); V.dir.shake(g ? 0.6 : 0.35); cheer = g ? 2.5 : 1; }
    };
    const spot = p => { const j = team[p.team].indexOf(p), n = team[p.team].length, k = Math.min(4, n), r = Math.floor(j / k), m = Math.min(k, n - r * k), s = (p.team ? 1 : -1) * (swap ? -1 : 1); return [s * (1.5 + (j % k) * 1.6 + (r ? 0.8 : 0) + (m < k ? 0.4 : 0)), HD - 1.3 - r * 1.9]; };

    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res; clock += dt; cheer = Math.max(0, cheer - dt); for (const m of ALL) m.count = 0; Q.identity(); paintFloor(st.g, dt); if (dt && live) for (const e of st.ev) if (e.id > seen) { seen = e.id; fxs(e); }
        if (res && !wasRes) { const s = [0, 0], c = [0, 0]; st.g.forEach((o, i) => { if (o) { s[o - 1] += i % GX; c[o - 1]++; } }); swap = s[0] / Math.max(1, c[0]) > s[1] / Math.max(1, c[1]) ? 1 : 0; } wasRes = res; won = res ? info.win ?? -1 : -1; // 結果：各隊站在自己顏色比較多的那一側
        ps.forEach((p, i) => {
          const a = A[i], r = RG[i], sp = live ? Math.hypot(st.vx[i], st.vz[i]) : 0, h0 = st.h[i]; let x = st.x[i], z = st.z[i], y = 0.03, h = h0; a.update(dt);
          const want = live ? Math.max(st.big[i] > 0 ? 2.5 : 1, st.dash[i] > 0 ? 1.6 : 1) : 1; r.ws += (want - r.ws) * (dt > 0 ? 1 - Math.exp(-dt * 14) : 1); const ws = r.ws, sr = 1 + (ws - 1) * 2.6, rad = 0.235 * sr; r.roll += (sp * dt) / rad; r.g.rotation.set(0, 0, 0); a.g.scale.setScalar(SC);
          const dirt = U.sat((st.dirt[i] / DIRT) * 1.6), c = st.mess[i] ? st.dc[i] : 1 - p.team; dye(i, res ? (st.mess[i] ? 0.3 : 0.08) : dirt, c, res ? 1 : st.mess[i] ? Math.min(1.12, dirt * 1.15) : 0);
          if (res) {
            [x, z] = spot(p); const win = info.win < 0 || info.win === p.team; a.at(x, y, z, 0); r.g.position.set(x, 0, z);
            if (!win) { a.slump().j(1, -0.3).j(2, -0.8); a.face = V.FACE.sad; a.apply(dt); r.g.position.set(x + 0.62, 0, z - 0.1); r.roll = 0; rig(r, 0, 1.75, -0.35, 0, 0.26, 0.2, 0.8, 1, false); return; } // 輸的：滾筒杵在旁邊
            const b = Math.abs(Math.sin(clock * 5 + i)) * 0.3; a.cheer(5); a.face = V.FACE.happy; a.apply(dt); r.roll += dt * 6; rig(r, 0, 2.0 + b, 0.28, 0, 3.15 + b, 0.2, 1, 1.25, true); a.g.updateMatrixWorld(true); for (const s of [1, -1]) a.grab(s, V.w(x + s * 0.06, 2.12 + b + (s > 0 ? 0.22 : 0), z + 0.27, w)); return;
          }
          if (live && st.down[i] > 0) { // 滑倒：四腳朝天、邊滑邊轉，滾筒飛到半空中
            const T0 = st.dt[i], u = T0 - st.down[i], k = st.down[i] < 0.2 ? st.down[i] / 0.2 : U.sat(u / 0.12), f = clock * 26, s = i % 2 ? 1 : -1, q = U.sat(u / (T0 - 0.05)); h = h0 + 7 * (1 - Math.exp(-u * 3)) * s * k; y += Math.sin(U.sat(u / 0.38) * Math.PI) * 1.5 + Math.abs(Math.sin(U.sat((u - 0.38) / 0.22) * Math.PI)) * 0.35; a.g.scale.setScalar(SC * (1 + 0.16 * k));
            a.z().r(0, 0.24 * k, 0.5 * k, -1.5 * k).j(9, (-1.25 + Math.sin(f) * 0.5) * k, 0, 0.35 * k).j(12, (-1.25 - Math.sin(f) * 0.5) * k, 0, -0.35 * k).j(10, 0.5 * k).j(13, 0.5 * k).j(3, -1.5 * k + Math.sin(f + 1) * 0.5, 0, 0.9 * k).j(6, -1.5 * k - Math.sin(f + 1) * 0.5, 0, -0.9 * k).j(2, 0.35 * k); a.kk = 40; a.face = u < 0.25 ? V.FACE.shock : V.FACE.dizzy; a.at(x, y, z, h); a.apply(dt);
            r.g.position.set(x + s * 0.9 * Math.sin(q * Math.PI), Math.sin(q * Math.PI) * 2.6, z); r.g.rotation.set(q * TAU, h0 + (1 - q) * 4, 0); rig(r, 0, 0.5, -0.7, 0, 0.2, 0.35, ws, sr, false); for (let j = 0; j < 3; j++) { const g = clock * 6 + (j / 3) * TAU; put(stars, x + Math.cos(g) * 0.6, 1.5 + Math.sin(g * 2) * 0.06, z + Math.sin(g) * 0.6, 1); }
          } else {
            const ice = live && st.on[i] === 2, dash = live && st.dash[i] > 0, sw = live && st.sw[i] > 0, lag = ice ? U.sat(Math.hypot(Math.sin(h) * 4 - st.vx[i], Math.cos(h) * 4 - st.vz[i]) / 4) : 0; ph[i] += (sp * 2.7 + (ice ? 9 + lag * 14 : 0)) * dt; let lift = 0;
            if (sw) { const u = 1 - st.sw[i] / SWING; h += U.easeOut(u) * TAU * 2; lift = Math.sin(u * Math.PI) * 0.7; a.z().r(0, 0.12 * Math.sin(u * Math.PI), 0, -0.12).j(9, -0.2, 0, 0.35).j(12, 0.15, 0, -0.35).j(10, 0.3).j(13, 0.3).j(1, 0.1).j(2, -0.15); a.kk = 50; a.face = V.FACE.happy; }
            else if (sp > 0.5 || lag > 0.3) { a.run(ph[i], dash ? 1.15 : ice ? 0.75 : U.sat(sp / 4.8) * 0.75 + 0.2, dash ? 0.6 : ice ? -0.1 - lag * 0.3 : 0.3); if (lag > 0.35) { const f = Math.sin(clock * 19 + i); a.r(0, 0.05, 0, 0, 0, Math.sin(clock * 15 + i) * 0.34 * lag); a.Tg[9] = -0.6 * f; a.Tg[18] = 0.6 * f; a.Tg[11] = 1.7 + f * 0.6; a.Tg[20] = -1.7 + f * 0.6; a.Tg[12] = a.Tg[21] = -0.3; } a.face = dash ? V.FACE.effort : lag > 0.45 ? V.FACE.shock : live && st.big[i] > 0 ? V.FACE.happy : V.FACE.focus; } else { a.idle(0.5); a.face = V.FACE.idle; }
            if (live && st.joy[i] > 0) { a.face = V.FACE.happy; y += Math.abs(Math.sin(st.joy[i] * 9)) * 0.35; } a.at(x, y, z, h); a.apply(dt);
            const F = FAR + (rad - 0.235) * 0.95, hy = 1.12 + Math.max(0, ws - 1) * 0.1, fs = 0.55 + 0.45 * sr, dy = rad + 0.02 + lift; r.g.position.set(x, 0, z); r.g.rotation.y = h; rig(r, 0, hy, 0.34, 0, dy, F, ws, sr, false); a.g.updateMatrixWorld(true); r.g.updateMatrixWorld(true);
            for (const s of [1, -1]) { if (lag > 0.35 && s < 0) continue; const k = s > 0 ? 0.3 : 0.06; a.grab(s, r.g.localToWorld(w.set(s * 0.03, U.lerp(hy, dy + 0.36 * fs, k), U.lerp(0.34, F - 0.3 * fs, k)))); } // 兩手握在桿子上；打滑的時候放開一隻手亂揮
            if (dt && live) { const fx = x + Math.sin(h) * F, fz = z + Math.cos(h) * F, ink = INK[p.team]; if (dash || st.big[i] > 0) { if (Math.random() < dt * 50) burst(fx, rad, fz, ink, 2, 2.6, 2.8, dash ? 0.1 : 0.14, 0.7); } else if (sp > 3 && Math.random() < dt * 5) burst(fx, 0.25, fz, ink, 1, 1.6, 1.8, 0.06, 0.4); if (lag > 0.5 && Math.random() < dt * 20) burst(x, 0.1, z, INK[1 - p.team], 2, 2, 2, 0.08); }
          }
          Q.identity(); put(footO, x, 0.045, z, 1, '#17305e'); put(foot, x, 0.05, z, 1, TC[p.team]);
        });

        // ── 油漆桶：從天上掉下來，外圈縮到底就到了 ──
        for (const b of BK) b.visible = false; GB.visible = false; let bi = 0;
        if (live) for (const b of st.bk) {
          const f = b.gold ? game.GFALL : game.FALL, g = b.gold ? GB : BK[bi++ % 5], u = U.sat(b.t / f), s = b.gold ? 1.75 : 1.15, l = Math.max(0, b.t - f), q = l > 0 && l < 0.5 ? 1 - 0.35 * Math.exp(-l * 9) * Math.cos(l * 34) : 1, c = b.gold ? '#ffc21f' : '#7ff0e4'; g.visible = true; g.position.set(b.x, (1 - u * u) * 13 + (l > 0.5 ? Math.abs(Math.sin(l * 4)) * 0.22 : 0), b.z); g.scale.set(s / Math.sqrt(q), s * q, s / Math.sqrt(q)); g.rotation.y = l * 1.6;
          put(dot, b.x, 0.045, b.z, s * (0.4 + 0.5 * u), '#10131c'); if (!l) put(rings, b.x, 0.06, b.z, s + 3 * (1 - u), c); put(rings, b.x, 0.062, b.z, s * (l ? 1.02 + Math.sin(l * 6) * 0.1 : 0.85), c); if (b.gold && dt && Math.random() < dt * 30) { const o = V.w(b.x, 1 + g.position.y, b.z, w); V.fx.pop(o.x, o.y, o.z, '#ffe27a', 2, { v: 2.4, g: 1, s: 0.08 }); }
        }

        // ── 工友伯伯 ──
        const J = st.jan, on = live && J.s === 1; jan.g.visible = mop.visible = pail.visible = mad.visible = on;
        if (on) {
          const f = clock * 13, sn = Math.sin(J.h), cs = Math.cos(J.h), jy = 0.03 + Math.max(0, 1 - Math.abs(J.z + HD + 0.2) / 0.9) * 0.5, sway = Math.sin(clock * 9) * 0.3; jan.update(dt); jan.run(f, 0.85, 0.42).j(2, 0.1, Math.sin(clock * 11) * 0.35); jan.face = V.FACE.effort; jan.pal[0].copy(skin).lerp(hotC, 0.55 + 0.25 * Math.sin(clock * 8)); jan.at(J.x, jy, J.z, J.h); jan.apply(dt);
          mop.position.set(J.x + sn * 1.35 + cs * sway * 0.5, jy, J.z + cs * 1.35 - sn * sway * 0.5); mop.rotation.y = J.h + sway * 0.5; jan.g.updateMatrixWorld(true); mop.updateMatrixWorld(true); for (const s of [1, -1]) { const k = s > 0 ? 0.62 : 0.8; jan.grab(s, mop.localToWorld(w.set(s * 0.04, 0.16 + 1.84 * k, -0.95 * k))); }
          pail.position.set(J.x - sn * 1.25 + Math.sin(clock * 7) * 0.12, jy, J.z - cs * 1.25); pail.rotation.set(Math.sin(f) * 0.1, J.h, Math.cos(f) * 0.1);
          jan.bones[2].getWorldPosition(w); V.root.worldToLocal(w); const hx = w.x, hy = w.y, hz = w.z; for (let k = 0; k < 9; k++) { const a = (k / 9) * TAU, q = 0.75 + 0.45 * Math.sin(clock * 21 + k * 2.3), r0 = k % 3 ? 0.26 : 0.06; Q.setFromEuler(E.set(Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25)); put(flames, hx + Math.cos(a) * r0, hy + 1.02 + 0.32 * q, hz + Math.sin(a) * r0, S.set(1.5, 1.7 * q, 1.5), ['#ffd84a', '#ff6a1a', '#ff3010'][k % 3]); } Q.identity();
          mad.position.set(hx + 1.15, hy + 1.1 + Math.abs(Math.sin(clock * 10)) * 0.15, hz); mad.scale.setScalar(1 + Math.sin(clock * 20) * 0.1); mad.rotation.z = Math.sin(clock * 16) * 0.15;
          if (dt && Math.random() < dt * 14) { const g = V.w(hx, hy + 1.6, hz, w); V.fx.dust(g.x, g.y, g.z, 1, { c: '#ffffff', up: 2.4, v: 1.6, s: 0.22 }); } if (dt && Math.random() < dt * 24) burst(mop.position.x, 0.12, mop.position.z, '#a9dcef', 1, 2.2, 2, 0.08, 0.7);
        }
        for (let k = P.length - 1; k >= 0; k--) { const q = P[k]; q.vy -= 14 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.y < 0.02) { P.splice(k, 1); continue; } put(drops, q.x, q.y, q.z, S.set(q.s, q.s * (1 + Math.min(0.8, Math.abs(q.vy) * 0.09)), q.s), q.c); }
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }
        V.world.excite = rest ? 0.12 : res ? 0.9 : cheer > 0 ? 1 : st.goldOut ? 0.8 : 0.45;
      },
      cam(st, mode) {
        if (mode === 'result') { const m = Math.max(team[0].length, team[1].length), d = m > 4 ? 14.5 : HW + 4.5; V.lens(d, 30, 0.08); return V.shot([0, d * 0.62, HD - 2 + d * 0.86], [0, 1.95, HD - 3.4], 38); }
        const d = half / 0.5436 + 1.4; V.lens(d, 34, 0.04); return { ...V.shot([0, d * Math.sin(TILT), 0.2 + d * Math.cos(TILT)], [0, 0.2, 0.2], 34), k: 6 };
      }, names: true, nameUp: p => (wasRes && (won < 0 || won === p.team) ? 0.9 : 0), end() { for (const j of junk) j.dispose(); },
    };
  },
};
