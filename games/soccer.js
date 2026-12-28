// 大球足球：一顆比人還高的充氣大球，兩隊全部擠上去踢，弄進對面球門就得分。
// 街機邏輯：規則一句話講完，好玩在一群人推一顆大球的物理。球滾快了會把人壓成紙片（自己人也會）；兩邊球門各坐一個打瞌睡的老師；
// 只推搖桿就能用身體頂球，黃鍵射門、藍鍵滑鏟是加分；最後 15 秒多掉一顆黃金球，進了算 2 分，落後的隊還追得回來。
// 座標：x 是球場長邊（紅隊守左、攻右），z 往鏡頭。
const SECS = 60, HW = 13, HD = 6.5, GW = 2.6, GD = 2.2, GTOP = 3.1;                       /* 半場長、半場寬、球門半寬、球門深、球門高 */
const BR = 1.25, GR = 0.9, R = 0.48, SPD = 4.8, VMAX = 14, GRAV = 15;                    /* 大球半徑、黃金球半徑、人的半徑、跑速、球的極速、重力 */
const CHG = 0.7, K0 = 7, K1 = 13, KREACH = 1.05, KBUF = 0.2, AIM = (35 * Math.PI) / 180;  /* 蓄滿秒數、射門球速範圍、球面離身體多近踢得到、提早放開的寬限、輔助瞄準角度 */
const SL = 0.3, SLD = 2.6, PRONE = 0.5, MISS = 0.85, SLCD = 1.2, DOWN = 0.9, FLAT = 1.1, FLATV = 5;    /* 滑鏟秒數與距離、鏟完趴多久、鏟空趴多久、冷卻、被鏟倒多久、壓扁多久、球多快會壓扁人 */
const WAKE = 0.35, KV = 6, SEE = 7, FINAL = 15, STUCK = 3;                                /* 老師驚醒要多久、撲的速度、球多近會醒、黃金球在剩幾秒出現、球卡住幾秒會自己彈開 */
const NAP = 0, HUH = 1, DIVE = 2, FLOP = 3, BACK = 4, SQ = 5;                             /* 老師狀態：打瞌睡、驚醒、撲、趴在地上、走回椅子、被壓扁 */

export default {
  id: 'soccer', name: '大球足球', tag: '擠上去踢大球', mode: 'stick', btn: ['射門', '滑鏟'], even: true, secs: SECS, time: 'noon', at: '12:30', place: { x: 0, z: 0.5, ry: 0 }, replay: false, open: true, lift: -0.17,
  how: '搖桿跑去踢大球。黃鍵射門，藍鍵滑鏟把對手鏟倒',
  awards: [['進球王', 'scGoal', 2, n => `踢進 ${n} 球`], ['紙片人獎', 'scFlat', 4, n => `被大球壓扁 ${n} 次`], ['鏟球機獎', 'scTackle', 5, n => `鏟倒對手 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), sg = p => (p.team ? 1 : -1), idx = ps.map(p => team[p.team].indexOf(p));
    const push = n.map(k => 11.5 * (KN / k) ** 1.2), fast = n.map(k => SPD * (KN / k) ** 0.22); // 每個人推球的力氣。人少的那隊每個人比較有力、也跑得快一點，才公平
    const spot = p => { const j = idx[p.i], r = j >> 2, m = Math.min(4, n[p.team] - r * 4); return [sg(p) * (4.6 + r * 3.4), ((j % 4) - (m - 1) / 2) * 2.7 + (r ? 0.6 : 0)]; }; // 開場站位：各退到自己半場，一排最多四個
    const ball = (id, gold) => ({ id, gold, r: gold ? GR : BR, s: 0, x: 0, y: gold ? GR : BR, z: 0, vx: 0, vy: 0, vz: 0, by: -1, lt: [-1, -1], la: [-9, -9], kt: -9, tt: 0, stk: 0, sq: 0, n: 0 }); // s：0 在場上、1 在網子裡、2 從天上掉下來；by 最後碰到的人（lt、la 是兩隊各自最後碰到的人和時間）、kt 他什麼時候踢的、n 第幾次踢
    // 選手：ch 蓄力幾秒（-1 沒在蓄）、kb 提早放開的寬限、kk 踢的動作、kp 踢多大力、sl 滑鏟中、pr 趴著、cd 滑鏟冷卻、down 被鏟倒、flat 壓扁、inv 無敵、joy 歡呼
    // kp：老師 { s 狀態, t 這個狀態過了幾秒, x, z, tz 撲去哪, nap 還要多久才會再被吵醒, ch 椅子翻倒了沒 }；ev：畫面要放特效的事件
    const st = { t: 0, pts: [0, 0], goals: [0, 0], half: [0, 0], gold: false, x: ps.map(p => spot(p)[0]), z: ps.map(p => spot(p)[1]), vx: Z(), vz: Z(), h: ps.map(p => -sg(p) * 1.57), ch: Z(-1), kb: Z(), kk: Z(), kp: Z(), sl: Z(), sx: Z(), sz: Z(), pr: Z(), cd: Z(), down: Z(), flat: Z(), inv: Z(), joy: Z(), near: Z(), b: [ball(0, false)], g: [-1, 1].map(s => ({ s: NAP, t: 0, x: s * (HW + 0.5), z: 0, tz: 0, nap: 1, dir: 1 })), net: [{ t: -9, z: 0, p: 0 }, { t: -9, z: 0, p: 0 }], ev: [] };
    const touch = (b, i) => { const t = ps[i].team; b.by = i; b.lt[t] = i; b.la[t] = st.t; };
    const goals = Z(), tack = Z(), hit = ps.map(() => 0); let eid = 0;
    const log = { flat: Z(), slow: 0, live: 0, wake: 0, save: 0, bowl: 0, goal: 0, own: 0, far: 0, farSave: 0, kick: 0, whiff: 0, slide: 0, tack: 0, sky: 0, unstuck: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, y, z, i = -1, tm = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, y, z, i, tm, o }); if (st.ev.length > 24) st.ev.shift(); };
    const ok = i => st.flat[i] <= 0 && st.down[i] <= 0 && st.sl[i] <= 0 && st.pr[i] <= 0, lying = i => st.flat[i] > 0 || st.down[i] > 0;
    const close = i => { let best = null, bd = R + KREACH; for (const b of st.b) { if (b.s || b.y - b.r > 1.3) continue; const dx = b.x - st.x[i], dz = b.z - st.z[i], d = Math.hypot(dx, dz) || 1, f = (dx * Math.sin(st.h[i]) + dz * Math.cos(st.h[i])) / d; if (d - b.r < bd && f > -0.35) { bd = d - b.r; best = b; } } return best; }; // 腳邊踢得到的球

    const kick = (p, b) => { // 射門：方向大致照臉的方向，朝對方球門就往門中間帶三成
      const i = p.i, k = K.sat((st.ch[i] - 0.1) / (CHG - 0.1)), v = (K0 + (K1 - K0) * k) * (b.gold ? 1.12 : 1), dx = b.x - st.x[i], dz = b.z - st.z[i], d = Math.hypot(dx, dz) || 1; let ax = p.an.x, az = -p.an.y; const m = Math.hypot(ax, az); if (m < 0.3) { ax = Math.sin(st.h[i]); az = Math.cos(st.h[i]); } else { ax /= m; az /= m; }
      let a = Math.atan2(az * 0.62 + (dz / d) * 0.38, ax * 0.62 + (dx / d) * 0.38); const g = Math.atan2(-b.z, -sg(p) * (HW + 0.5) - b.x); let q = g - a; while (q > Math.PI) q -= 6.2832; while (q < -Math.PI) q += 6.2832; if (Math.abs(q) < AIM) a += q * 0.3;
      b.vx = Math.cos(a) * v; b.vz = Math.sin(a) * v; b.vy = 1.2 + 2.6 * k; touch(b, i); b.kt = st.t; b.n++; b.far = b.x * -sg(p) < HW - SEE; st.kk[i] = 0.32; st.kp[i] = k; st.ch[i] = -1; st.kb[i] = 0; st.h[i] = Math.atan2(Math.cos(a), Math.sin(a)); log.kick++;
      ev('kick', b.x - (dx / d) * b.r, 0.7, b.z - (dz / d) * b.r, i, p.team, k); env.sfx(k > 0.6 ? 'crack' : 'bump'); if (k > 0.85) { env.sfx('whoosh'); env.pop(p, '重砲！', 'good'); } env.fx(p, 'good', k > 0.85 ? '重砲！' : '踢！'); env.pads();
    };
    const flatten = (p, b, sky) => { const i = p.i; st.flat[i] = FLAT; st.down[i] = st.sl[i] = st.pr[i] = st.joy[i] = st.kk[i] = st.kb[i] = 0; st.ch[i] = -1; st.vx[i] = st.vz[i] = 0; st.inv[i] = FLAT + 1; b.vx *= 0.94; b.vz *= 0.94; log.flat[i]++; if (sky) log.sky++; env.note(p, 'scFlat'); env.pop(p, '扁', 'bad'); env.fx(p, 'bad', '被壓扁了！'); env.sfx('thud'); env.sfx('splash'); ev('flat', st.x[i], 0.1, st.z[i], i, p.team); env.pads(); };
    const goal = (b, side) => { // side：球進了哪一邊的門（0 左、1 右），得分的是另一隊
      const tm = 1 - side, v = b.gold ? 2 : 1, p = ps[st.t - b.la[tm] < 2 || b.by < 0 ? b.lt[tm] : b.by]; /* 進攻方兩秒內碰過就算他踢進的，不然才是烏龍球 */ st.pts[tm] += v; st.goals[tm]++; b.s = 1; b.tt = 0; log.goal++; Object.assign(st.net[side], { t: st.t, z: b.z, p: Math.min(1, Math.abs(b.vx) / 9) });
      for (const q of team[tm]) if (!lying(q.i)) st.joy[q.i] = 1.3; env.sfx('win'); env.sfx('horn'); ev('goal', b.x, b.y, b.z, p ? p.i : -1, tm, v);
      if (p && p.team === tm) { goals[p.i] += v; env.note(p, 'scGoal'); env.pop(p, v > 1 ? '黃金球！+2' : '進球！', 'big'); env.fx(p, 'good', `進球！+${v}`); } else if (p) { log.own++; env.pop(p, '烏龍球', 'bad'); env.fx(p, 'bad', '踢進自己家了'); } env.pads();
    };
    const drop = (b, x, z) => Object.assign(b, { s: 2, tt: 0, x, z, y: 13, vx: 0, vz: 0, vy: 0, by: -1, lt: [-1, -1], stk: 0, far: false });

    // ── 電腦選手 ── sk 是技術值（跟隊伍無關）。每隊留人顧家、留人在前面等，其他全部去擠球
    const bt = ps.map(() => ({ sk: 0.1 + rng() * 0.75, c: rng() * 0.3, w: 0.4 + rng(), rel: 0, e: 0, role: 0, b: 0, see: -1, dT: 0, dx: 0, dz: 0, side: rng() < 0.5 ? 1 : -1, tk: 0, wx: 0, wz: 0 }));
    for (const t of [0, 1]) { const L = team[t].filter(p => p.bot), d = n[t] >= 6 ? 2 : n[t] >= 2 ? 1 : 0, f = n[t] >= 7 ? 2 : n[t] >= 4 ? 1 : 0; L.forEach((p, k) => { bt[p.i].role = k < d ? 1 : k < d + f ? 2 : 0; }); }

    const teacher = (g, side, dt) => { // 打瞌睡的守門老師：球滾過來才驚醒，朝猜的位置撲一次，撲完趴著，再走回去睡
      const s = side ? 1 : -1, was = g.s, line = s * (HW - 0.35); g.t += dt; g.nap = Math.max(0, g.nap - dt); const go = q => { g.s = q; g.t = 0; };
      if (g.s === NAP) { if (g.nap <= 0) for (const b of st.b) { const left = s * (HW - b.x * s) * s; if (b.s || left > SEE || left < 0.6 || b.vx * s < 1.6) continue; const zz = b.z + (b.vz / Math.abs(b.vx)) * left; if (Math.abs(zz) > GW + 1.6) continue; g.ball = b.id; g.far = !!b.far; log.wake++; go(HUH); env.sfx('beep'); ev('huh', g.x, 1.8, g.z, side); break; } }
      else if (g.s === HUH) { if (g.t >= WAKE) { const b = st.b[g.ball], left = Math.max(0, HW - b.x * s), u = left / Math.max(1.5, b.vx * s), zz = b.z + b.vz * u; g.tz = K.clamp((rng() < 0.16 ? -Math.sign(zz || 1) * 1.6 : zz) + K.gauss(rng) * 0.45, -GW + 0.7, GW - 0.7); g.dir = g.tz >= g.z ? 1 : -1; g.far = !!b.far && b.vx * s > 4; if (g.far) log.far++; go(DIVE); env.sfx('jump'); } }
      else if (g.s === DIVE) { g.x += (line - g.x) * (1 - Math.exp(-dt * 16)); const d = g.tz - g.z; g.z += K.clamp(d, -KV * dt, KV * dt); if (g.t > 0.7) go(FLOP); }
      else if (g.s === FLOP || g.s === SQ) { if (g.t > (g.s === SQ ? 1.3 : 1.1)) go(BACK); }
      else { const dx = s * (HW + 0.5) - g.x, d = Math.hypot(dx, g.z); if (d < 0.08) { g.x = s * (HW + 0.5); g.z = 0; g.nap = 0.9; go(NAP); } else { const v = Math.min(d, 2.6 * dt) / d; g.x += dx * v; g.z -= g.z * v; } }
      for (const b of st.b) { // 球碰到老師
        if (b.s === 2 || g.s === SQ || b.y - b.r > 1.5 || (g.s === FLOP && g.t < 0.25 && g.saved)) continue; const dx = b.x - g.x, dz = b.z - g.z; if (Math.abs(dx) > b.r + 0.1 || Math.abs(dz) > b.r + (g.s === DIVE ? 0.15 : -0.35)) continue; const v = b.vx * s;
        if (g.s === DIVE && b.s === 0 && v > 0) { const p = K.lerp(0.95, 0.7, K.sat((v - 6) / 7)); if (rng() < p) { log.save++; if (g.far) log.farSave++; b.vx = -s * (5.5 + v * 0.35); b.vz = (g.z > 0 ? 1 : -1) * (1.5 + rng() * 3.5); b.vy = 4.2; b.x = line - s * (b.r + 0.12); b.by = -1; g.saved = 1; go(FLOP); env.sfx('boing'); env.sfx('good'); ev('save', g.x, 1.2, g.z, side, side, v); continue; } }
        if (Math.hypot(b.vx, b.vz) > 1.2 && (g.s !== NAP || Math.abs(dx) < b.r * 0.8)) { log.bowl++; go(SQ); env.sfx('thud'); env.sfx('boing'); ev('bowl', g.x, 0.6, g.z, side, side); }
      }
      if (g.s === DIVE && was !== DIVE) g.saved = 0;
    };

    return {
      st, log, HW, HD, GW, GD, GTOP, BR, GR, CHG, SL, PRONE, DOWN, FLAT, get over() { return false; },
      hud() { const v = st.pts.map(x => Math.min(99, x)), g = st.gold && st.t < SECS - FINAL + 3.5; return { a: v[0], b: v[1], unit: '球', say: g ? '黃金球2分' : '', tone: 'yel' }; },
      pad(p) {
        const i = p.i, o = { mode: 'stick', a: '射門', b: '滑鏟' }; if (st.flat[i] > 0) return { ...o, big: '扁', tone: 'stop', hint: '被大球壓扁了，馬上彈回來' }; if (st.down[i] > 0) return { ...o, big: '倒', tone: 'stop', hint: '被鏟倒了，馬上站起來' };
        return st.near[i] ? { ...o, big: '踢', tone: 'go', hint: '黃鍵射門，按住踢更大力' } : { ...o, big: '踢', tone: st.gold ? 'next' : '', hint: st.gold ? '金色那顆進了算 2 分' : p.team ? '把球踢進左邊的球門' : '把球踢進右邊的球門' };
      },
      input(p, e) {
        const i = p.i; if (e.k === 'a' && !e.d) { if (st.ch[i] < 0) return; const b = ok(i) && close(i); if (b) kick(p, b); else st.kb[i] = KBUF; return; } if (!e.d || !ok(i)) return;
        if (e.k === 'a') { if (st.kk[i] <= 0.1) { st.ch[i] = 0; st.kb[i] = 0; } }
        else if (st.cd[i] <= 0) { let x = p.an.x, z = -p.an.y; const m = Math.hypot(x, z); if (m < 0.3) { x = Math.sin(st.h[i]); z = Math.cos(st.h[i]); } else { x /= m; z /= m; } st.sl[i] = SL; st.cd[i] = SLCD + SL; st.sx[i] = x; st.sz[i] = z; st.h[i] = Math.atan2(x, z); st.ch[i] = -1; st.kb[i] = 0; hit[i] = 0; log.slide++; env.sfx('skid'); ev('slide', st.x[i], 0.1, st.z[i], i, p.team); }
      },

      bot(p, dt) {
        const i = p.i, q = bt[i], s = -sg(p); p.an.x = p.an.y = 0; q.w -= dt; q.tk -= dt; if (!ok(i)) { if (st.ch[i] < 0) p.an.b = 0; return; }
        const go = (tx, tz, k = 1) => { const dx = tx - st.x[i], dz = tz - st.z[i], d = Math.hypot(dx, dz) || 1, m = Math.min(1, d * 2.2) * k; p.an.x = (dx / d) * m; p.an.y = (-dz / d) * m; };
        if ((q.c -= dt) <= 0) { // 每零點幾秒想一次：盯哪顆球、這次歪多少
          q.c = 0.25 + rng() * 0.35; q.e = K.gauss(rng) * 0.5 * (1.1 - q.sk); q.wx = (rng() - 0.5) * 3; q.wz = (rng() - 0.5) * 3; let bd = 1e9; for (const b of st.b) { const d = Math.hypot(b.x - st.x[i], b.z - st.z[i]) * (b.gold ? 0.6 : 1) + (b.s === 1 ? 20 : 0) + (b.id !== q.b ? 1.5 : 0) + ((idx[i] + b.id) % 2) * 2; if (d < bd) { bd = d; q.b = b.id; } }
        }
        const b = st.b[q.b] || st.b[0], bx = b.x + b.vx * 0.15, bz = b.z + b.vz * 0.15, dx = b.x - st.x[i], dz = b.z - st.z[i], d = Math.hypot(dx, dz) || 1, v = Math.hypot(b.vx, b.vz);
        if (st.ch[i] >= 0 && !st.kb[i] && (b.s || d > b.r + 2.4)) { this.input(p, { k: 'a', d: 0 }); p.an.b = 0; q.w = 0.6 + rng(); } // 球跑掉了：照踢，踢空
        // 快球滾過來：技術好的會閃，其他人只會看著它壓過來
        for (const o of st.b) { const vv = Math.hypot(o.vx, o.vz); if (o.s || vv < FLATV || o.by === i) continue; const ox = st.x[i] - o.x, oz = st.z[i] - o.z, al = (ox * o.vx + oz * o.vz) / vv, cr = (ox * o.vz - oz * o.vx) / vv; if (al < 0 || al > vv * 0.7 || Math.abs(cr) > o.r) continue; const id = o.id * 1e4 + o.n; if (q.see !== id) { q.see = id; if (rng() < 0.2 + 0.5 * q.sk) { q.dT = 0.35; const k = cr > 0 ? 1 : -1; q.dx = (o.vz / vv) * k; q.dz = (-o.vx / vv) * k; } } }
        if (q.dT > 0) { q.dT -= dt; p.an.x = q.dx; p.an.y = -q.dz; return; }
        if (b.s) { // 球還沒回來：進球的那隊先高興一下，然後跑去中圈等（太靠近會被掉下來的球壓到）
          if (st.joy[i] > 0.4) return; const a = i * 2.4 + 0.5, rr = q.sk < 0.35 ? 1.2 : 2.9; if (b.s === 1) return go(s * -1.5 + q.wx, Math.sin(a) * 3.4, 0.7); return go(b.x + Math.cos(a) * rr - s, b.z + Math.sin(a) * rr, 0.8);
        }
        if (q.role === 1 && b.x * s > (n[p.team] > 3 ? -2.5 : 3)) return go(K.clamp((b.x - s * HW) * 0.5 - s * 0.5, -HW + 1.8, HW - 1.8), K.clamp(b.z * 0.5 + q.wz * 0.4, -3, 3), 0.85); // 顧家：站在球和自己球門中間
        if (q.role === 2 && b.x * s < 1.5 && d > 4) return go(s * 4.5 + q.wx, q.side * 2.6 + q.wz * 0.6, 0.8); // 在前面等
        const gx = s * (HW + 0.6) - bx, gz = q.side * 0.7 - bz, gd = Math.hypot(gx, gz), ang = Math.atan2(gz, gx) + q.e * 0.5, ux = Math.cos(ang), uz = Math.sin(ang), al = -(dx * ux + dz * uz) / d; // al：我在球的哪一邊，-1 正後方（可以推）、1 正前方（擋路）
        if (al > -0.25) { const k = dx * uz - dz * ux > 0 ? -1 : 1, w = b.r + 0.9; go(bx - ux * 1.4 + uz * k * -w, bz - uz * 1.4 - ux * k * -w); } // 繞到球後面
        else { const lane = (((idx[i] * 7) % 5) - 2) * 0.28; if (d > b.r + 1.6) go(bx - ux * (b.r + 0.3) - uz * lane, bz - uz * (b.r + 0.3) + ux * lane); else { const k = 0.55; p.an.x = (dx / d) * k + ux * (1 - k); p.an.y = -((dz / d) * k + uz * (1 - k)); } }
        // 射門：蓄一下再放，方向有誤差
        if (st.ch[i] < 0 && q.w <= 0 && d < b.r + 1.6 && al < -0.45) { this.input(p, { k: 'a', d: 1 }); p.an.b = 1; q.rel = rng() < 0.35 ? 0.06 : 0.15 + rng() * 0.6; }
        else if (st.ch[i] >= 0 && st.kb[i] <= 0 && st.ch[i] >= q.rel) { const a = Math.atan2(gz, gx) + K.gauss(rng) * (0.42 - 0.3 * q.sk); p.an.x = Math.cos(a); p.an.y = -Math.sin(a); this.input(p, { k: 'a', d: 0 }); p.an.b = 0; q.w = 0.7 + rng() * 1.8 * (1.3 - q.sk); q.side = rng() < 0.5 ? 1 : -1; }
        // 滑鏟：對手在球旁邊就鏟，常常鏟空
        if (q.tk <= 0 && st.cd[i] <= 0 && st.ch[i] < 0) { q.tk = 0.25 + rng() * 0.3; for (const o of team[1 - p.team]) { const j = o.i, ox = st.x[j] - st.x[i], oz = st.z[j] - st.z[i], od = Math.hypot(ox, oz); if (od > 2.5 || od < 0.5 || lying(j) || st.inv[j] > 0 || rng() > 0.22 / Math.max(4, N)) continue; const a = Math.atan2(oz, ox) + K.gauss(rng) * (0.5 - 0.35 * q.sk); p.an.x = Math.cos(a); p.an.y = -Math.sin(a); this.input(p, { k: 'b', d: 1 }); break; } }
      },

      update(dt) {
        st.t += dt; const B = st.b;
        if (!st.gold && st.t >= SECS - FINAL) { st.gold = true; const b = ball(1, true); B.push(b); drop(b, 0, 3); env.sfx('boost'); env.sfx('horn'); env.say('黃金球，進了算兩分'); ev('gold', 0, 1, b.z); env.pads(); }

        for (const p of ps) {
          const i = p.i, was = lying(i); for (const k of ['kk', 'cd', 'inv', 'joy', 'down', 'pr']) st[k][i] = Math.max(0, st[k][i] - dt); if (st.flat[i] > 0) { st.flat[i] = Math.max(0, st.flat[i] - dt); if (!st.flat[i]) { env.sfx('pop'); ev('unflat', st.x[i], 0.3, st.z[i], i, p.team); } } if (was && !lying(i)) env.pads();
          if (st.sl[i] > 0) { st.sl[i] = Math.max(0, st.sl[i] - dt); st.vx[i] = (st.sx[i] * SLD) / SL; st.vz[i] = (st.sz[i] * SLD) / SL; if (!st.sl[i]) st.pr[i] = hit[i] ? PRONE : MISS; }
          else { const o = ok(i), m = Math.max(1, Math.hypot(p.an.x, p.an.y)), sp = fast[p.team] * (st.ch[i] >= 0 ? 0.8 : 1), ax = o ? (p.an.x / m) * sp : 0, az = o ? (-p.an.y / m) * sp : 0, e = 1 - Math.exp(-dt * (o ? 12 : st.flat[i] > 0 ? 30 : 5)); st.vx[i] += (ax - st.vx[i]) * e; st.vz[i] += (az - st.vz[i]) * e; if (o && Math.hypot(ax, az) > 0.5) st.h[i] = K.angDamp(st.h[i], Math.atan2(ax, az), 13, dt); }
          if (ok(i)) { if (st.ch[i] >= 0) { if (st.kb[i] <= 0) st.ch[i] = Math.min(CHG, st.ch[i] + dt); else { st.kb[i] -= dt; const b = close(i); if (b) kick(p, b); else if (st.kb[i] <= 0) { st.kk[i] = 0.32; st.kp[i] = 0; st.ch[i] = -1; log.whiff++; env.sfx('whoosh'); } } } } else st.ch[i] = -1;
          st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt;
        }
        // 滑鏟碰到對手：鏟倒；碰到球：球往滑的方向彈出去
        for (const p of ps) { const i = p.i; if (st.sl[i] <= 0) continue; for (const q of team[1 - p.team]) { const j = q.i; if (lying(j) || st.inv[j] > 0 || Math.hypot(st.x[j] - st.x[i], st.z[j] - st.z[i]) > 0.98) continue; st.down[j] = DOWN; st.inv[j] = DOWN + 1.6; st.sl[j] = st.pr[j] = st.joy[j] = 0; st.ch[j] = -1; st.vx[j] = st.sx[i] * 4.5; st.vz[j] = st.sz[i] * 4.5; if (!hit[i]) hit[i] = -1; st.h[j] = Math.atan2(-st.sx[i], -st.sz[i]); tack[i]++; log.tack++; env.note(p, 'scTackle'); env.pop(p, '鏟！', 'good'); env.pop(q, '倒', 'bad'); env.fx(p, 'good', '鏟倒了！'); env.fx(q, 'bad', '被鏟倒！'); env.sfx('bump'); ev('tack', st.x[j], 0.5, st.z[j], j, p.team); env.pads(); } }
        // 人跟人互相擠開；躺著的人不擋路
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { if (lying(i) || lying(j)) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-4) continue; const k = (R * 2 - d) / 2 / d; st.x[i] -= dx * k; st.z[i] -= dz * k; st.x[j] += dx * k; st.z[j] += dz * k; }

        for (const b of B) {
          b.tt += dt; if (b.s === 1) { const s = Math.sign(b.x), lim = HW + GD - b.r + 0.25; b.vy -= GRAV * dt; b.y = Math.max(b.r, b.y + b.vy * dt); b.vx *= Math.exp(-dt * 2.2); b.vz *= Math.exp(-dt * 3); b.x += b.vx * dt; if (b.x * s > lim) { b.x = s * lim; b.vx *= -0.35; } if (b.x * s < HW + 0.75) b.x = s * (HW + 0.75); b.z = K.clamp(b.z + b.vz * dt, -GW + b.r, GW - b.r); if (b.tt > 1) drop(b, 0, b.gold ? 3 : 0); continue; }
          b.vy -= GRAV * dt; b.y += b.vy * dt; if (b.y < b.r) { b.y = b.r; if (b.vy < -2) { if (b.s === 2) { ev('land', b.x, 0.1, b.z, -1, -1, b.gold ? 1 : 0); env.sfx('drum'); env.sfx('boing'); } b.vy *= -0.44; } else b.vy = 0; if (b.s === 2) { b.s = 0; b.vx = (rng() - 0.5) * 3; b.vz = (rng() - 0.5) * 3; } }
          if (b.s === 2) { if (b.y - b.r < 1.5) for (const p of ps) if (st.inv[p.i] <= 0 && Math.hypot(st.x[p.i] - b.x, st.z[p.i] - b.z) < b.r * 0.85) flatten(p, b, true); continue; }
          let v = Math.hypot(b.vx, b.vz); if (b.y < b.r + 0.02) { const f = Math.max(0, v - 0.2 * dt) * Math.exp(-dt * 0.45); if (v > 1e-4) { b.vx *= f / v; b.vz *= f / v; } }
          // 人推球：碰到就把球往外頂，人越多頂得越快；快球滾過來就壓過去
          let fx = 0, fz = 0, sum = 0; v = Math.hypot(b.vx, b.vz);
          if (b.y - b.r < 1.3) for (const p of ps) {
            const i = p.i; if (lying(i)) continue; const dx = b.x - st.x[i], dz = b.z - st.z[i], d = Math.hypot(dx, dz) || 1e-3, nx = dx / d, nz = dz / d; if (d > b.r + R) continue;
            if (st.sl[i] > 0 && hit[i] !== b.n + 1) { hit[i] = b.n + 1; b.vx = st.sx[i] * 8 + b.vx * 0.2; b.vz = st.sz[i] * 8 + b.vz * 0.2; b.vy = 1.5; touch(b, i); b.kt = st.t; b.n++; hit[i] = b.n + 1; b.far = b.x * -sg(p) < HW - SEE; env.sfx('bump'); ev('kick', st.x[i] + nx * R, 0.5, st.z[i] + nz * R, i, p.team, 0.3); v = 8; continue; }
            const toward = -(b.vx * nx + b.vz * nz), off = v > 0.1 ? Math.abs(dx * b.vz - dz * b.vx) / v : 9;
            if (v > FLATV && toward > 0 && off < b.r * 0.75 && st.inv[i] <= 0 && !(b.by === i && st.t - b.kt < 0.3)) { if (d < b.r * 0.75) flatten(p, b, false); continue; } // 正面迎上快球：不會被推開，直接壓過去
            const rel = (st.vx[i] - b.vx) * nx + (st.vz[i] - b.vz) * nz, k = push[p.team] * (st.kk[i] > 0 ? 0 : 1); if (rel > 0 && k) { const f = (k * Math.min(1, rel / 2.2) * (b.gold ? 1.5 : 1)); fx += nx * f; fz += nz * f; sum += f; if (st.t - b.kt > 0.35) touch(b, i); }
            const o = b.r + R - d; if (st.inv[i] > 0 && v > FLATV) continue; st.x[i] -= nx * o; st.z[i] -= nz * o; const pv = st.vx[i] * nx + st.vz[i] * nz, bv = b.vx * nx + b.vz * nz; if (pv > bv && st.sl[i] <= 0) { st.vx[i] -= nx * (pv - bv) * 0.5; st.vz[i] -= nz * (pv - bv) * 0.5; }
          }
          const jam = sum - Math.hypot(fx, fz); if (jam > 4) { if (!b.sq) b.sq = rng() * 6.2832; b.sq += dt * 1.3; const f = Math.min(9, jam * 0.6); fx += Math.cos(b.sq) * f; fz += Math.sin(b.sq) * f; } else b.sq = 0; // 兩邊互頂：球會從旁邊滑出去，不會僵在那裡
          b.vx += fx * dt; b.vz += fz * dt; v = Math.hypot(b.vx, b.vz); if (v > VMAX) { b.vx *= VMAX / v; b.vz *= VMAX / v; } b.x += b.vx * dt; b.z += b.vz * dt;
          // 擋板（有彈性，會把貼著的球往裡推）、球門柱、進球
          const s = b.x < 0 ? -1 : 1, X = HW - b.r, D = HD - b.r; if (Math.abs(b.z) > D - 0.3) b.vz -= Math.sign(b.z) * 4 * dt; if (b.x * s > X - 0.3 && Math.abs(b.z) > GW - 0.4) b.vx -= s * 4 * dt; const bump = q => { if (q > 2.5) { env.sfx('soft'); ev('wall', b.x, b.y, b.z, -1, -1, q); } }; if (Math.abs(b.z) > D) { bump(Math.abs(b.vz)); b.z = Math.sign(b.z) * D; b.vz = -Math.sign(b.z) * Math.max(0.5, Math.abs(b.vz) * 0.72); }
          if (b.x * s > X) { if (Math.abs(b.z) >= GW || b.y > GTOP - b.r + 0.5) { bump(Math.abs(b.vx)); b.x = s * X; b.vx = -s * Math.max(0.5, Math.abs(b.vx) * 0.72); } else { for (const q of [-1, 1]) { const dx = b.x - s * HW, dz = b.z - q * GW, d = Math.hypot(dx, dz) || 1e-3, o = b.r + 0.1 - d; if (o <= 0) continue; b.x += (dx / d) * o; b.z += (dz / d) * o; const vn = (b.vx * dx + b.vz * dz) / d; if (vn < 0) { bump(-vn); b.vx -= (1.6 * vn * dx) / d; b.vz -= (1.6 * vn * dz) / d; } } if (b.x * s > HW + 0.4) goal(b, s > 0 ? 1 : 0); } }
          if (b.s) continue; v = Math.hypot(b.vx, b.vz); log.live += dt; if (v < 0.3) log.slow += dt;
          if (b.gold && (b.idle = v < 1.2 ? (b.idle || 0) + dt : 0) > 0.7) { const a = rng() * 6.2832; b.vx = Math.cos(a) * 3; b.vz = Math.sin(a) * 3; b.vy = 4.5; b.idle = 0; env.sfx('jump'); } // 黃金球很不安分：沒人理它就自己跳走
          const edge = Math.abs(b.x) > X - 0.3 || Math.abs(b.z) > D - 0.3; b.stk = v < 0.6 && edge ? b.stk + dt : Math.max(0, b.stk - dt * 2); if (b.stk > STUCK) { const d = Math.hypot(b.x, b.z) || 1; b.vx = (-b.x / d) * 5.5; b.vz = (-b.z / d) * 5.5 + (rng() - 0.5) * 2; b.vy = 6; b.stk = 0; b.by = -1; b.n++; log.unstuck++; env.sfx('boing'); ev('wall', b.x, 0.5, b.z, -1, -1, 6); } // 貼著擋板太久：自己彈回場中央
          if (!b.gold) st.half[b.x > 0 ? 0 : 1] += dt;
        }
        if (B.length > 1 && !B[0].s && !B[1].s) { const [a, b] = B, dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3, o = a.r + b.r - d; if (o > 0 && Math.abs(a.y - b.y) < 1.5) { const nx = dx / d, nz = dz / d, vn = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz; a.x -= nx * o * 0.35; a.z -= nz * o * 0.35; b.x += nx * o * 0.65; b.z += nz * o * 0.65; if (vn < 0) { a.vx += nx * vn * 0.6; a.vz += nz * vn * 0.6; b.vx -= nx * vn * 1.2; b.vz -= nz * vn * 1.2; if (vn < -3) env.sfx('soft'); } } }
        for (const p of ps) { const i = p.i; st.x[i] = K.clamp(st.x[i], -HW + R, HW - R); st.z[i] = K.clamp(st.z[i], -HD + R, HD - R); const q = ok(i) && close(i) ? 1 : 0; if (q !== st.near[i]) { st.near[i] = q; env.pads(); } }
        st.g.forEach((g, k) => teacher(g, k, dt));
      },
      // 進球數一樣就比「球待在對方半場的秒數」，差不到 2 秒才算平手。換算成小數加在後面，永遠不會蓋過一球
      score() { const d = st.half[0] - st.half[1], tie = st.pts[0] === st.pts[1] && Math.abs(d) >= 2; return { team: [st.pts[0] + st.half[0] / 100, st.pts[1] + st.half[1] / 100], show: st.pts.map(x => String(Math.min(99, x))), unit: tie ? '同分，比誰壓著對方打' : '球', eps: 0.02, stat: new Map(ps.map((p, i) => [p, goals[i] * 3 + tack[i]])), statUnit: '分', statName: '表現' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { HW, HD, GW, GD, GTOP, BR, GR, CHG, DOWN, FLAT, SL } = game, SC = N > 10 ? 1.42 : 1.5, TAU = Math.PI * 2, HP = Math.PI / 2, RED = '#e2362a', BLUE = '#2456a6', WHT = '#fbf8f0', TC = [RED, BLUE], FL = 0.13, TILT = 0.8, few = N <= 4;
    const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), AX = new T.Vector3(), UP = new T.Vector3(0, 1, 0), junk = [];
    const flat = g => g.rotateX(-HP), keep = m => (junk.push(m), m), basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, n, cast = false) => { const e = new T.InstancedMesh(g, m, n); e.frustumCulled = false; e.castShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    const canvas = (W, H, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; fn(c.getContext('2d')); const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };

    V.root.position.y = FL; V.root.updateMatrixWorld(true); // 整個球場墊高一點，操場的草才不會穿出來
    // ── 場地：割成一條一條的草皮、白線、擋板、球門 ──
    V.kit(k => {
      const pl = (x, z, a, b, c, y = 0.03) => k.add('paint', flat(new T.PlaneGeometry(a, b)), mx(x, y, z), c), L = '#ffffff', ly = 0.036;
      k.add('matte', G.box(HW * 2 + GD * 2 + 0.7, FL + 0.02, HD * 2 + 1.1, 0.03), mx(0, -FL / 2, 0), '#4a8f3c'); for (let i = 0; i < 13; i++) pl(-HW + 1 + i * 2, 0, 2, HD * 2, i % 2 ? '#74c053' : '#62b046', 0.022); for (const s of [-1, 1]) pl(s * (HW + GD / 2), 0, GD, GW * 2, s < 0 ? '#e79a8d' : '#9dbde6', 0.022);
      for (const s of [-1, 1]) { pl(0, s * (HD - 0.06), HW * 2, 0.12, L, ly); pl(s * (HW - 0.06), 0, 0.12, HD * 2, L, ly); pl(s * (HW - 3), 0, 0.1, 7.6, L, ly); for (const q of [-1, 1]) pl(s * (HW - 1.5), q * 3.75, 3, 0.1, L, ly); } pl(0, 0, 0.12, HD * 2, L, ly);
      k.add('paint', flat(new T.RingGeometry(2.3, 2.42, 56)), mx(0, ly, 0), L); k.add('paint', flat(new T.CircleGeometry(0.2, 24)), mx(0, ly, 0), L);
      const board = (x, z, len, ry, h, leg = true) => k.at(mx(x, 0, z, 0, ry), q => { const m = Math.max(1, Math.round(len / 2.2)), l = len / m; for (let i = 0; i < m; i++) { const px = -len / 2 + (i + 0.5) * l, wx = x + Math.cos(ry) * px, c = Math.abs(wx) < 0.1 ? L : wx < 0 ? RED : BLUE; q.add('matte', G.box(l - 0.04, h, 0.14, 0.04), mx(px, h / 2, 0), WHT, { ao: 0.12 }); q.add('gloss', G.cap(0.09, l - 0.2, 4, 10), mx(px, h, 0, 0, 0, HP), c); if (leg) q.add('matte', G.box(0.1, h * 0.8, 0.34, 0.03), mx(px, h * 0.4, -0.17), '#3b4a5c'); } });
      board(0, -HD - 0.2, HW * 2 + 0.6, 0, 0.75); board(0, HD + 0.2, HW * 2 + 0.6, Math.PI, 0.3, false); for (const s of [-1, 1]) for (const q of [-1, 1]) board(s * (HW + 0.2), q * (GW + 0.2 + (HD - GW) / 2), HD - GW, -s * HP, 0.5);
      for (const s of [-1, 1]) { // 球門：前框粗、後框細，一節一節的隊伍色
        const c = s < 0 ? RED : BLUE, X = s * HW, B = s * (HW + GD); for (const q of [-1, 1]) { for (let i = 0; i < 5; i++) k.add('gloss', G.cyl(0.14, 0.14, GTOP / 5 + 0.01, 14), mx(X, ((i + 0.5) * GTOP) / 5, q * GW), i % 2 ? c : WHT); k.add('gloss', G.ball(0.2, 14, 10), mx(X, GTOP, q * GW), c); k.add('metal', G.cyl(0.06, 0.06, GTOP * 0.72, 8), mx(B, GTOP * 0.36, q * GW), '#c9d0d8'); const l = Math.hypot(GD, GTOP * 0.28); k.add('metal', G.cyl(0.05, 0.05, l, 8), mx((X + B) / 2, GTOP * 0.86, q * GW, 0, 0, s * (HP - Math.atan2(GTOP * 0.28, GD))), '#c9d0d8'); k.add('metal', G.cyl(0.05, 0.05, GD, 8), mx((X + B) / 2, 0.06, q * GW, 0, 0, HP), '#c9d0d8'); }
        for (let i = 0; i < 6; i++) k.add('gloss', G.cyl(0.14, 0.14, (GW * 2) / 6 + 0.01, 14), mx(X, GTOP, -GW + ((i + 0.5) * GW * 2) / 6, HP), i % 2 ? c : WHT); for (const y of [0.06, GTOP * 0.72]) k.add('metal', G.cyl(0.05, 0.05, GW * 2, 8), mx(B, y, 0, HP), '#c9d0d8');
      }
    });
    V.kit(q0 => q0.at(mx(0, -FL, 0), k => { // 場邊：長凳、水壺、三角錐、打氣筒
      for (const s of [-1, 1]) k.at(mx(s * 6.6, 0, -HD - 1.5), q => { q.add('matte', G.box(2.6, 0.1, 0.5, 0.03), mx(0, 0.46, 0), '#e8c48e'); for (const x of [-1, 1]) q.add('matte', G.box(0.1, 0.44, 0.42, 0.03), mx(x, 0.22, 0), '#3b4a5c'); q.add('matte', G.box(0.6, 0.06, 0.4, 0.02), mx(-0.6, 0.54, 0), s < 0 ? RED : '#ffffff'); for (let i = 0; i < 4; i++) { q.add('gloss', G.cyl(0.09, 0.09, 0.32, 12), mx(0.1 + i * 0.27, 0.67, 0), ['#58c4dd', '#ff9f43', '#7ed07a', '#ff8ab3'][i]); q.add('gloss', G.cyl(0.05, 0.07, 0.08, 10), mx(0.1 + i * 0.27, 0.86, 0), '#ffffff'); } });
      k.at(mx(1.9, 0, -HD - 1.5), q => { q.add('gloss', G.cyl(0.16, 0.16, 0.8, 14), mx(0, 0.5, 0), '#ff8a3d'); q.add('matte', G.box(0.6, 0.08, 0.3, 0.03), mx(0, 0.06, 0), '#3b4a5c'); q.add('metal', G.cyl(0.03, 0.03, 0.5, 8), mx(0, 1.1, 0), '#c9d0d8'); q.add('gloss', G.cap(0.05, 0.5), mx(0, 1.36, 0, 0, 0, HP), '#3b4a5c'); });
      for (const [x, z] of [[-11, -HD - 1.4], [11, -HD - 1.4]]) { k.add('gloss', G.cone(0.26, 0.7, 14), mx(x, 0.4, z), '#ff8a3d'); k.add('gloss', G.box(0.6, 0.07, 0.6, 0.02), mx(x, 0.05, z), '#ff8a3d'); }
    }));
    const adT = canvas(2048, 48, g => { g.font = '900 38px "YDH"'; g.textAlign = 'center'; g.textBaseline = 'middle'; ['加油加油', '小心大球', '不要睡著', '大球足球', '老師醒醒', '小心大球', '用力踢'].forEach((s, i) => { g.fillStyle = i % 2 ? BLUE : RED; g.fillText(s, (i + 0.5) * (2048 / 7), 25); }); }), ad = V.mesh(new T.PlaneGeometry(HW * 2, 0.61), basic({ map: adT }), { cast: false }); ad.position.set(0, 0.37, -HD - 0.12); ad.receiveShadow = false;
    // 網子：一張格子貼圖，球進門的時候後面會被頂出去
    const netT = canvas(128, 128, g => { g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.strokeRect(0, 0, 128, 128); }); netT.wrapS = netT.wrapT = T.RepeatWrapping; netT.generateMipmaps = true; const nm = basic({ map: netT, side: T.DoubleSide, opacity: 0.85 }), nets = [];
    const sheet = (w0, h0, a, b) => { const g = new T.PlaneGeometry(w0, h0, a, b), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (u.getX(i) * w0) / 0.42, (u.getY(i) * h0) / 0.42); return g; };
    for (const s of [-1, 1]) { const add = (g, m) => { g.applyMatrix4(m); const e = V.mesh(g, nm, { cast: false }); e.receiveShadow = false; return e; }, X = s * (HW + GD / 2), hb = GTOP * 0.72, top = Math.hypot(GD, GTOP - hb), back = add(sheet(GW * 2, hb, 14, 8), mx(s * (HW + GD), hb / 2, 0, 0, HP)); nets.push({ s, back, p0: back.geometry.attributes.position.array.slice() }); const a = Math.atan2(GTOP - hb, GD); add(sheet(top, GW * 2, 1, 1), mx(X, (GTOP + hb) / 2, 0, 0, 0, -s * a).multiply(mx(0, 0, 0, HP))); for (const q of [-1, 1]) { const g = sheet(GD, GTOP, 1, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0 && p.getX(i) * s > 0) p.setY(i, hb - GTOP / 2); add(g, mx(X, GTOP / 2, q * GW)); } }

    // ── 大球：沙灘球的分瓣，滾起來看得出在轉 ──
    const beach = (r, cols, cap) => { const g = new T.SphereGeometry(r, 48, 28).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 3) { let x = 0, y = 0, z = 0; for (let j = 0; j < 3; j++) { x += p.getX(i + j); y += p.getY(i + j); z += p.getZ(i + j); } const a = Math.atan2(z, x) / TAU + 0.5; C.set(Math.abs(y) / 3 > r * 0.972 ? cap : cols[Math.floor(a * cols.length * 0.9999) % cols.length]); for (let j = 0; j < 3; j++) c.set([C.r, C.g, C.b], (i + j) * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
    const mats = [keep(V.toy({ roughness: 0.3, key: 'scb', rim: 1.4 })), keep(V.toy({ roughness: 0.22, emissive: '#ff9a00', emissiveIntensity: 0.55, key: 'scg', rim: 1.6 }))], balls = [0, 1].map(i => { const g = V.add(new T.Group()), m = new T.Mesh(i ? beach(GR, ['#ffb700', '#fff0a0', '#ffb700', '#fff0a0', '#ffb700', '#fff0a0'], '#ffffff') : beach(BR, [RED, WHT, '#ffc928', RED, WHT, '#ffc928'], '#ffffff'), mats[i]); m.castShadow = true; m.receiveShadow = true; m.rotation.z = 1.2; m.rotation.y = 0.4; g.add(m); g.visible = false; return { g, m, sq: 0, sv: 0 }; });
    const halo = V.mesh(new T.SphereGeometry(GR, 20, 14), basic({ color: '#ffc21a', opacity: 0.25, toneMapped: false }), { cast: false }); halo.receiveShadow = false; halo.visible = false;
    const starM = keep(V.toy({ vertexColors: false, color: '#ffd23f', roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.8, key: 'dstar' })), stars = inst(new T.OctahedronGeometry(0.14, 0), starM, 64), foot = inst(flat(new T.RingGeometry(0.52, 0.6, 32)), mark({ opacity: 0.8 }), 16), arc = inst(flat(new T.RingGeometry(0.66, 0.84, 3, 1, 0, (TAU / 12) * 0.78)), mark({ opacity: 0.95, polygonOffsetFactor: -10 }), 16 * 12), rings = inst(flat(new T.RingGeometry(0.88, 1, 40)), mark({ opacity: 0.9, polygonOffsetFactor: -10 }), 12), dot = inst(flat(new T.CircleGeometry(1, 32)), mark({ opacity: 0.3 }), 4), ALL = [stars, foot, arc, rings, dot];

    // ── 打瞌睡的守門老師 ──
    const glyph = (s, c, sz) => { const t = canvas(128, 128, g => { g.font = '900 112px "YDH"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 18; g.strokeStyle = '#17305e'; g.strokeText(s, 64, 68); g.fillStyle = c; g.fillText(s, 64, 68); }), m = V.mesh(new T.PlaneGeometry(sz, sz), basic({ map: t, depthTest: false, toneMapped: false }), { cast: false }); m.receiveShadow = false; m.rotation.x = -TILT; m.renderOrder = 5; m.visible = false; return m; };
    const mkChair = () => { const k = new V.Kit(3), c = '#d9a05c', c2 = '#efc488'; k.add('matte', G.box(0.72, 0.08, 0.7, 0.03), mx(0, 0.5, 0), c2); k.add('matte', G.box(0.72, 0.5, 0.07, 0.03), mx(0, 1.0, -0.33, -0.1), c2); for (const [x, z] of [[-0.3, -0.3], [0.3, -0.3], [-0.3, 0.3], [0.3, 0.3]]) k.add('matte', G.cyl(0.035, 0.035, z < 0 ? 1.15 : 0.48, 8), mx(x, z < 0 ? 0.57 : 0.24, z, z < 0 ? -0.06 : 0), c); return V.add(k.build(V.M)); };
    const KP = [0, 1].map(i => ({ a: V.npc(i ? 6 : 4), chair: mkChair(), bang: glyph('!', '#ffd23f', 1.7), z: [0, 1, 2].map(() => glyph('Z', '#ffffff', 0.8)), fly: 0, was: 0 })); for (const k of KP) k.a.g.scale.setScalar(SC);

    const A = ps.map(p => V.actor(p)), ph = ps.map(() => 0), pop = ps.map(() => 9), wasF = ps.map(() => false), ry = ps.map(() => 0); let seen = -1, clock = 0, cx = 0, half = few ? 9 : 14.7, cz = 0, cheer = 0; for (const a of A) a.g.scale.setScalar(SC); V.light(0, 0, HW + 3);
    const spot = p => { const j = team[p.team].indexOf(p), n = team[p.team].length, s = p.team ? 1 : -1, k = Math.min(4, n), r = Math.floor(j / k), m = Math.min(k, n - r * k); return [s * (2.1 + (j % k) * 1.5 + (r ? 1.05 : 0) + (m < k ? 0.4 : 0)), 2.2 - r * 1.8]; };
    const paper = (a, k, wob) => { a.z().r(0, 0.3, 0.72, -HP).j(3, 0, 0, 1.75).j(6, 0, 0, -1.75).j(9, 0, 0, 0.5).j(12, 0, 0, -0.5).j(2, 0.1); a.face = V.FACE.dizzy; a.g.scale.set(SC * 1.3 * k, SC * 0.08, SC * 1.22 * k); a.g.rotation.z = wob; a.apply(1); }; // 壓扁：先攤平躺好，再把厚度壓到剩一張紙
    const fxs = e => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, e.y, e.z, w), c = e.tm < 0 ? '#ffffff' : e.tm ? '#8fc1ff' : '#ff8375';
      if (e.k === 'kick') { V.fx.pop(q.x, q.y, q.z, '#ffffff', 8 + Math.round(e.o * 12), { v: 3.6 + e.o * 2, s: 0.08 }); V.fx.dust(q.x, 0.2, q.z, 4 + Math.round(e.o * 6), { v: 1.8, s: 0.2 }); if (e.o > 0.6) { V.fx.ring(q.x, q.z, '#ffd23f', 2, 0.2, 0.4); V.dir.shake(0.18); } balls[0].sv += 3 + e.o * 4; }
      else if (e.k === 'flat') { V.fx.dust(q.x, 0.2, q.z, 14, { v: 3, s: 0.24 }); V.fx.ring(q.x, q.z, c, 2.2, 0.2, 0.45); V.dir.shake(0.2); balls[0].sv += 4; }
      else if (e.k === 'unflat') { pop[e.i] = 0; V.fx.pop(q.x, 0.6, q.z, '#ffffff', 10, { v: 3, s: 0.07 }); V.fx.ring(q.x, q.z, '#ffffff', 1.3, 0.2, 0.35); }
      else if (e.k === 'slide') { V.fx.dust(q.x, 0.2, q.z, 6, { c: '#8fcf6a', v: 1.8 }); } else if (e.k === 'tack') { V.fx.pop(q.x, q.y, q.z, c, 14, { v: 4, s: 0.08 }); V.fx.dust(q.x, 0.2, q.z, 8, { v: 2 }); V.dir.shake(0.12); }
      else if (e.k === 'wall') { V.fx.dust(q.x, q.y, q.z, 5, { c: '#ffffff' }); balls[0].sv += Math.min(5, e.o * 0.5); } else if (e.k === 'land') { V.fx.dust(q.x, 0.2, q.z, 18, { v: 3.4, s: 0.26 }); V.fx.ring(q.x, q.z, e.o ? '#ffb020' : '#ffffff', 3, 0.2, 0.55); V.dir.shake(0.4); balls[e.o ? 1 : 0].sv += 9; }
      else if (e.k === 'huh') { V.fx.pop(q.x, q.y + 0.6, q.z, '#ffd23f', 8, { v: 2.4 }); } else if (e.k === 'save') { V.fx.pop(q.x, q.y, q.z, '#ffd23f', 22, { v: 5, s: 0.09 }); V.fx.ring(q.x, q.z, '#ffd23f', 2.6, 0.2, 0.5); V.dir.shake(0.3); balls[0].sv += 7; cheer = 1; } else if (e.k === 'bowl') { V.fx.dust(q.x, 0.3, q.z, 12, { v: 2.6, s: 0.24 }); V.dir.shake(0.25); }
      else if (e.k === 'goal') { V.stage.flash(0.22, e.o > 1 ? [1, 0.9, 0.55] : [1, 1, 1]); V.dir.shake(0.5); V.fx.confetti(q.x, 3.4, q.z, 110, 5, { up: 3, c: e.tm ? ['#ffffff', '#5b8fd6', '#cfe3ff', '#ffd23f'] : ['#e33b2e', '#ff8375', '#ffffff', '#ffd23f'] }); for (const s of [-1, 1]) V.fx.pop(q.x, 1.5, s * GW, '#ffd23f', 20, { v: 6, up: 3, s: 0.1 }); cheer = 2; }
      else if (e.k === 'gold') { V.stage.flash(0.3, [1, 0.9, 0.5]); V.dir.shake(0.2); cheer = 1.5; }
    };

    const view = {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res; clock += dt; cheer = Math.max(0, cheer - dt); for (const m of ALL) m.count = 0; Q.identity(); if (dt && live) for (const e of st.ev) if (e.id > seen) { seen = e.id; fxs(e); }
        ps.forEach((p, i) => {
          const a = A[i], sp = live ? Math.hypot(st.vx[i], st.vz[i]) : 0, ch = live ? st.ch[i] : -1, joy = live && st.joy[i] > 0; let y = 0.03, h = st.h[i], ox = 0, oz = 0; a.update(dt); ph[i] += sp * dt * 3; pop[i] += dt; a.g.rotation.z = 0; a.g.scale.setScalar(SC);
          if (res) { const [x, z] = spot(p), win = info.win < 0 || info.win === p.team; a.at(x, 0.03, z, 0); win ? a.cheer() : a.slump(); a.face = win ? V.FACE.happy : V.FACE.sad; a.apply(dt); return; }
          if (live && st.flat[i] > 0) { const u = FLAT - st.flat[i], k = 1 + 0.25 * Math.exp(-u * 9) * Math.cos(u * 40), near = st.b.some(b => Math.hypot(b.x - st.x[i], b.z - st.z[i]) < b.r * 0.9); a.at(U.clamp(st.x[i], -HW + 1, HW - 1), 0.07, U.clamp(st.z[i] + 0.3, -HD + 1.4, HD - 1), Math.sin(i * 2.7) * 0.35); paper(a, k, near ? 0 : Math.sin(clock * 22) * 0.05 * U.sat((0.5 - st.flat[i]) * 3 + 0.3)); wasF[i] = true; return; }
          if (wasF[i]) { wasF[i] = false; a.P.fill(0); }
          if (live && st.down[i] > 0) { const u = DOWN - st.down[i], k = st.down[i] < 0.25 ? st.down[i] / 0.25 : U.sat(u / 0.14); y += u < 0.34 ? Math.sin((u / 0.34) * Math.PI) * 0.8 : 0; a.fall(k, -1).r(0, 0.41 * k, 0, 0.1 * k); a.kk = 36; ox = Math.sin(h) * k; oz = Math.cos(h) * k; a.face = u < 0.25 ? V.FACE.shock : V.FACE.dizzy; }
          else if (live && (st.sl[i] > 0 || st.pr[i] > 0)) { const s = st.sl[i] > 0, k = s ? 1 : U.sat(st.pr[i] / 0.2); a.z().r(0, 0.1 * k, 0.1 * k, (s ? -1.02 : -1.3) * k).j(12, -0.42 * k, 0, -0.05).j(13, 0.05).j(9, -0.9 * k, 0, 0.25).j(10, 1.5 * k).j(1, 0.3 * k).j(2, 0.55 * k).j(3, 0.9 * k, 0, 0.7 * k).j(6, 0.6 * k, 0, -1.1 * k).j(4, -0.4).j(7, -0.3); a.kk = 45; a.face = s ? V.FACE.effort : V.FACE.idle; ox = Math.sin(h) * 0.5 * k; oz = Math.cos(h) * 0.5 * k; if (dt && s) { const g = V.w(st.x[i] + ox, 0.1, st.z[i] + oz, w); V.fx.dust(g.x, g.y, g.z, 1, { c: '#8fcf6a', s: 0.2, v: 1 }); V.fx.pop(g.x, g.y, g.z, '#5fae3f', 2, { v: 2.4, up: 1.6, hdr: 1, s: 0.07 }); } }
          else if (live && st.kk[i] > 0) { const u = 1 - st.kk[i] / 0.32, k = 0.7 + 0.5 * st.kp[i], g = u < 0.35 ? u / 0.35 : 1 - U.sat((u - 0.6) / 0.4); a.z().r(0, 0.05 * g, 0, -0.32 * k * g).j(12, -1.65 * k * g).j(13, 0.1).j(9, 0.25 * g).j(10, 0.25 * g).j(1, 0.25 * g, 0.35 * g).j(3, -0.9 * g, 0, 0.9 * g).j(6, 0.8 * g, 0, -0.9 * g).j(4, -0.4).j(7, -0.4); a.kk = 60; a.face = V.FACE.effort; }
          else if (ch >= 0) { const c = U.sat(ch / CHG), hop = Math.abs(Math.sin(ph[i])) * 0.12 * U.sat(sp / 2); a.z().r(c > 0.99 ? Math.sin(clock * 60) * 0.015 : 0, hop, 0, 0.12 + 0.12 * c).j(12, 0.7 + 0.75 * c).j(13, 0.9 + 0.8 * c).j(9, -0.25 - hop * 2).j(10, 0.35 + hop * 3).j(1, 0.12, -0.3 * c).j(2, -0.3).j(3, -1.1 * c - 0.3, 0, 0.7).j(6, 0.6 * c, 0, -0.8).j(4, -0.6).j(7, -0.6); a.kk = 30; a.face = V.FACE.effort; } // 蓄力：單腳跳，另一隻腳往後抬
          else if (joy) { (sp > 0.8 ? a.run(ph[i], 0.7, 0.05) : a.cheer(9)); if (sp > 0.8) { const g = Math.sin(clock * 14) * 0.25; a.Tg[9] = -0.2; a.Tg[11] = 2.6 + g; a.Tg[12] = -0.3; a.Tg[18] = -0.2; a.Tg[20] = -2.6 + g; a.Tg[21] = -0.3; } a.face = V.FACE.happy; }
          else if (sp > 0.5) { st.near[i] ? a.push(ph[i], U.sat(sp / 4) * 0.7 + 0.25) : a.run(ph[i], U.sat(sp / 4.8) * 0.8 + 0.2, 0.22); a.face = V.FACE.effort; } else { a.idle(live ? 0.4 : 1); a.face = live ? V.FACE.focus : V.FACE.idle; }
          if (pop[i] < 0.4) { const u = pop[i] / 0.4, k = 1 + 0.5 * Math.exp(-u * 4) * Math.cos(u * 13); a.g.scale.set(SC / Math.sqrt(k), SC * k * U.sat(u * 9 + 0.1), SC / Math.sqrt(k)); y += Math.sin(u * Math.PI) * 0.7; a.face = V.FACE.dizzy; } // 啵一聲彈回原形
          a.at(U.clamp(st.x[i] + ox, -HW + 0.5, HW - 0.5), y, U.clamp(st.z[i] + oz, -HD + 0.4, HD - 0.4), h); a.apply(dt);
          put(foot, st.x[i], 0.05, st.z[i], 1.1, TC[p.team]);
          if (ch >= 0) { const m = Math.max(1, Math.ceil(U.sat(ch / CHG) * 12)), full = ch >= CHG; for (let k = 0; k < m; k++) { Q.setFromAxisAngle(UP, (k / 12) * TAU + HP); put(arc, st.x[i], 0.06, st.z[i], full ? 1.12 + Math.sin(clock * 24) * 0.06 : 1.05, full ? '#ffffff' : '#ffd23f'); } Q.identity(); }
          if (live && st.down[i] > 0) for (let k = 0; k < 3; k++) { const g = clock * 5 + (k / 3) * TAU; Q.setFromEuler(E.set(0, g * 2, 0)); put(stars, st.x[i] + ox - Math.sin(h) * 1.7 + Math.cos(g) * 0.5, 1.25 + Math.sin(g * 2) * 0.05, st.z[i] + oz - Math.cos(h) * 1.7 + Math.sin(g) * 0.5, 1); Q.identity(); }
        });

        // ── 球：照速度滾，落地和被踢會先扁一下再彈回來 ──
        balls.forEach((o, i) => {
          const b = st.b[i]; o.g.visible = !!b && (!i || !res); if (!b) return; let { x, y, z } = b; if (res) { x = 0; y = BR; z = -0.9; } const sp = Math.hypot(b.vx, b.vz); if (dt && live && sp > 0.03 && b.s !== 2) { AX.set(b.vz / sp, 0, -b.vx / sp); o.m.quaternion.premultiply(Q2.setFromAxisAngle(AX, (sp / b.r) * dt)); } if (dt && b.s === 2) o.m.rotateX(dt * 4);
          o.sv += (-o.sq * 520 - o.sv * 11) * Math.min(dt, 0.03); o.sq = U.clamp(o.sq + o.sv * Math.min(dt, 0.03), -0.22, 0.3); const k = 1 - o.sq; o.g.scale.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)); o.g.position.set(x, y - b.r * (1 - k) + 0.03, z);
          if (live && b.s === 2) { const u = U.sat(1 - (b.y - b.r) / 12), c = i ? '#ffb020' : '#ffffff'; put(dot, x, 0.05, z, b.r * (0.35 + 0.65 * u), '#1c2b18'); put(rings, x, 0.06, z, b.r * 1.05, c); put(rings, x, 0.062, z, b.r + 2.6 * (1 - u), i ? '#ff7a1a' : '#ffd23f'); } // 落點預告：外圈縮到底，球就到
          if (dt && live && b.s === 0 && sp > 5.5) { const g = V.w(x - (b.vx / sp) * b.r * 0.6, 0.15, z - (b.vz / sp) * b.r * 0.6, w); V.fx.dust(g.x, g.y, g.z, 1, { s: 0.26, v: 0.8 }); }
          if (i && dt && live) { const g = V.w(x, y, z, w); V.fx.pop(g.x, g.y + 0.3, g.z, clock % 0.2 < 0.1 ? '#ffe27a' : '#ffb020', 1, { v: 2.2, up: 1.2, g: 0, s: 0.08 }); }
        }); const gb = st.b[1]; halo.visible = !!gb && !res; if (gb) { halo.position.set(gb.x, gb.y, gb.z); halo.scale.setScalar(1.22 + Math.sin(clock * 9) * 0.06); }

        // ── 老師和椅子 ──
        KP.forEach((k, i) => {
          const g = st.g[i], s = i ? 1 : -1, { a, chair } = k, F = s < 0 ? HP : -HP, home = s * (HW + 0.5), stage = res && i === 0, nap = res || rest || g.s === 0; a.update(dt); a.g.rotation.z = 0; a.g.scale.setScalar(SC); let zx = home, zz = 0, ho = 1.62;
          if (nap) { const px = stage ? 0 : home, pz = stage ? 1.5 : 0, f = stage ? 0 : F, d = Math.max(0, Math.sin(clock * 1.7 + i * 2)) ** 3, jerk = Math.sin(clock * 1.7 + i * 2) > 0.985 ? 0.2 : 0; zx = px; zz = pz; a.at(px + (stage ? 0 : -s * 0.05), 0.2, pz, f); a.z().r(0, -0.06, 0, 0, 0, Math.sin(clock * 0.85 + i) * 0.1).j(9, -1.45, 0, 0.12).j(12, -1.45, 0, -0.12).j(10, 1.4).j(13, 1.4).j(1, 0.12 + 0.22 * d).j(2, 0.12 + 0.5 * d - jerk, 0, 0.12).j(3, -0.35, 0, 0.1).j(6, -0.35, 0, -0.1).j(4, -0.7).j(7, -0.7); a.kk = 14; a.face = V.FACE.blink; }
          else if (g.s === 1) { a.at(g.x, 0.15 + Math.sin(U.sat(g.t / 0.3) * Math.PI) * 0.7, g.z, F); a.shock(); a.face = V.FACE.shock; }
          else if (g.s === 2 || g.s === 3) { const u = g.s === 2 ? g.t : 9, y = g.s === 2 ? 0.35 + Math.sin(U.sat(u / 0.6) * Math.PI) * 0.75 : 0; a.fall(1, 1).r(0, 0.55, 0, 0.08); a.Tg[6] = -1.0; a.kk = 40; a.at(g.x, y, g.z - g.dir * 0.95, g.dir > 0 ? 0 : Math.PI); a.face = g.s === 2 ? V.FACE.effort : g.saved ? V.FACE.happy : V.FACE.dizzy; if (g.s === 3 && g.saved) a.r(0, 0, 0, 0, 0, Math.sin(clock * 18) * 0.12); } // 撲：整個人水平飛出去；撲空就臉朝下趴著
          else if (g.s === 5) { a.at(g.x, 0.07, g.z + 0.3, 0.2 * s); paper(a, 1 + 0.25 * Math.exp(-g.t * 9) * Math.cos(g.t * 40), 0); k.sq = true; }
          else { if (k.sq) { k.sq = false; a.P.fill(0); } a.at(g.x, 0.03, g.z, Math.atan2(home - g.x, -g.z)); a.run(clock * 9, 0.3, 0.25).j(2, 0.4); a.face = V.FACE.sad; }
          if (g.s !== 5 || nap) a.apply(dt); if (nap) k.sq = false;
          // 椅子：老師嚇醒就往後翻，球滾進來會被撞飛，老師走回來才扶正
          const hit = live && st.t - st.net[i].t < 1.2 && st.net[i].t > 0; if (hit && !k.was) k.fly = 0.001; k.was = hit; if (k.fly > 0) k.fly += dt; if (nap || g.s === 4 && g.t > 0.9) k.fly = 0; const u = U.sat(g.t / 0.3), tip = nap ? 0 : g.s === 1 ? u : 1, f = k.fly > 0 ? U.sat(k.fly / 0.9) : 0; chair.position.set((stage ? 0 : home) + s * (tip * 0.5 + f * 0.35), 0.03 + Math.sin(f * Math.PI) * 2.3 + (tip && !nap ? 0.08 : 0), stage ? 1.5 : f * 1.5); chair.rotation.set(0, stage ? 0 : F, 0); chair.rotateX(-tip * 1.5 - f * TAU); chair.visible = true;
          k.bang.visible = live && (g.s === 1 || (g.s === 2 && g.t < 0.25)); if (k.bang.visible) { const q = U.back(U.sat((g.s === 1 ? g.t : 1) / 0.16)); k.bang.scale.setScalar(Math.max(0.01, q)); k.bang.position.set(g.x - s * 0.2, 3.5 + Math.sin(clock * 40) * 0.05, g.z); }
          k.z.forEach((m, j) => { const u2 = (clock * 0.45 + j / 3) % 1; m.visible = nap && (!res || stage); m.position.set(zx + 0.35 + u2 * 0.7 + Math.sin(u2 * 7 + j) * 0.12, ho + 0.55 + u2 * (stage ? 0.7 : 1.5), zz); m.scale.setScalar(Math.sin(u2 * Math.PI) * (0.5 + u2 * 0.7) + 0.01); m.rotation.x = stage ? -0.2 : -TILT; m.rotation.z = Math.sin(u2 * 6 + j) * 0.25; });
        });
        // 網子被球頂出去，晃幾下
        nets.forEach((o, i) => { const e = st.net[i], u = st.t - e.t; if (!live || u > 2 || u < 0) { if (o.on) { o.on = false; o.back.geometry.attributes.position.array.set(o.p0); o.back.geometry.attributes.position.needsUpdate = true; } return; } o.on = true; const b = st.b.find(q => q.s === 1 && q.x * o.s > 0), amp = (0.35 + 0.5 * e.p) * Math.exp(-u * 1.6) * Math.cos(u * 13), push = b ? Math.max(0, Math.abs(b.x) + b.r - HW - GD) : 0, p = o.back.geometry.attributes.position, zc = b ? b.z : e.z; for (let j = 0; j < p.count; j++) { const y = o.p0[j * 3 + 1], z = o.p0[j * 3 + 2], g = Math.exp(-((z - zc) ** 2 + (y - 1.15) ** 2) / 1.4) * Math.min(1, (GW - Math.abs(z)) * 3); p.array[j * 3] = o.p0[j * 3] + o.s * g * Math.max(push, push + amp); } p.needsUpdate = true; });
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }

        // 鏡頭：四人以下慢慢拉近、跟著球平移；人多就是全場
        if (live && few) { let lo = 99, hi = -99, zz = -9, z0 = 9; const wide = (x, z) => cx + (x - cx) / (1 - 0.028 * U.clamp(z, -7, 7)); /* 鏡頭是斜著往下看的：靠近觀眾那一側，畫面左右看得到的範圍比較窄（少兩成），角落的人要多算一點才不會被切掉 */ for (const p of ps) { zz = Math.max(zz, st.z[p.i]); z0 = Math.min(z0, st.z[p.i]); const q = wide(st.x[p.i], st.z[p.i] + 0.6); lo = Math.min(lo, q); hi = Math.max(hi, q); } for (const b of st.b) if (b.s !== 1) { zz = Math.max(zz, b.z); z0 = Math.min(z0, b.z); lo = Math.min(lo, wide(b.x - 0.6, b.z)); hi = Math.max(hi, wide(b.x + 0.6, b.z)); } const want = U.clamp(zz - 2.4, 0, 3), can = U.clamp(z0 + 5, 0, 3), h = U.clamp(Math.max((hi - lo) / 2 + 2.6, 10 + 1.57 * Math.max(0, want - can)), 10, 14.7), c = U.clamp((lo + hi) / 2, -(15.2 - h), 15.2 - h); half = U.damp(half, h, h > half ? 2.6 : 0.8, dt); cx = U.damp(cx, U.clamp(c, -(15.4 - half), 15.4 - half), 2.4, dt); cz = U.damp(cz, (Math.min(want, can) * (14.7 - half)) / 4.7, 2.4, dt); /* 有人跑到最靠近觀眾的那一側，就往下移一點，才不會切到腳；另一邊也有人就改成拉遠，才不會躲到計分板後面 */ } else if (!live) { half = few ? 10.5 : 14.7; cx = cz = 0; }
        V.world.excite = rest ? 0.12 : res ? 0.9 : cheer > 0 ? 1 : st.gold ? 0.85 : 0.5;
      },
      cam(st, mode) {
        if (mode === 'result') { const m = Math.max(team[0].length, team[1].length), d = m > 4 ? 14.6 : m > 2 ? 13.4 : 10.4; V.lens(d, 14, 0.2); return V.shot([0, m > 4 ? 5.6 : 3.4, 1.6 + d], [0, 1.25, 1], 40); }
        const e = TILT, d = half / 0.5436 + 2.6; V.lens(d, 30, 0.05); return { ...V.shot([cx, d * Math.sin(e), 0.2 + cz + d * Math.cos(e)], [cx, 0.3, 0.2 + cz], 34), k: 6 };
      }, names: true, end() { for (const j of junk) j.dispose(); },
    };
    return view;
  },
};
