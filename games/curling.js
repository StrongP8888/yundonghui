// 臉盆冰壺：坐在臉盆上，從灑了肥皂水的帆布滑向靶心。兩隊輪流整隊一起出發，停在圈裡得分，滑過頭就掉進水池。
// 街機邏輯：先射短一點、再狂搖手機刷地補到剛好，是最準的打法；後出發的隊可以把先到的人撞出去，所以落後的隊排後面出發；最後一局分數加倍。
// 拉項目：往後拉放開＝把自己射出去，滑行中搖手機＝刷地板，摩擦力減半。電腦選手給的是大螢幕方向（世界 (x, -y)）；真人的拉會先轉 90 度（看 fwd）。
const SECS = 86, ROUNDS = 3, X0 = -11, X1 = 11, HZ = 4; // 局數、帆布左右兩端、半寬
const TX = 6.4, RING = [0.8, 1.8, 2.8], SX = -9.6; // 靶心位置、三圈半徑（3／2／1 分）、出發線
const V0 = 4, V1 = 9, FR = 3.2, FRS = 1.6, REST = 0.85, WALL = 0.7, HEAVY = 0.4, CURL = 0.5, UNEVEN = 1.3; // 出發速度＝V0＋V1×力道；沒刷／有刷的減速；互撞、撞護欄的恢復係數；正在刷地的人撞起來比較重（最多加幾成）；刷地時每秒最多往靶心偏幾弧度；人數不同時的補正次方（人少的隊除了少丟幾次，還比較容易被清場，只乘人數比不夠）
const AIMT = 6, SLIDET = 6, TALLY = 3, AUTO = 0.1; // 可以拉幾秒、最多滑幾秒、算分幾秒、逾時自動出發的力道
const PX = 14.4, WAIT = 0, AIM = 1, SLIDE = 2, STOP = 3, POOL = 4; // 水池右緣；選手狀態：場邊等、準備拉、滑行中、停下來了、掉進水池
const ringAt = (x, z) => { const d = Math.hypot(x - TX, z); return d < RING[0] ? 3 : d < RING[1] ? 2 : d < RING[2] ? 1 : 0; };
// 拉的方向 → 真正射出去的方向：最多偏上下 34 度（拉歪的人也不會一頭撞上護欄）；離靶心 18 度以內會稍微吸過去（瞄準線畫的是吸過之後的方向，看到哪就射到哪）
const fwd = (p, x, y) => (p.bot ? [x, y] : [y, -x]); // 真人的手機是直拿的：手指「往後拉」（往自己這邊）＝往前滑出去，也就是大螢幕的右邊；拉偏左，就往自己的右手邊偏。電腦選手直接給大螢幕的方向，不用轉
const aimAng = (x, z, dx, dz) => { let a = Math.atan2(dz, dx); a = Math.max(-0.6, Math.min(0.6, a)); const b = Math.atan2(-z, TX - x), d = a - b; return b + d * (0.55 + 0.45 * Math.min(1, Math.abs(d) / 0.314)); };

export default {
  id: 'curling', name: '臉盆冰壺', tag: '滑向靶心', mode: 'pull', secs: SECS, time: 'late', at: '17:50', place: { x: 0, z: 0.5, ry: 0 }, open: true, replay: false,
  how: '往後拉把自己射出去。滑的時候搖手機刷地，會滑更遠',
  awards: [['靶心王', 'clBull', 2, n => `停在靶心 ${n} 次`], ['泳池常客獎', 'clSplash', 2, n => `滑過頭掉進水池 ${n} 次`], ['清道夫獎', 'clKnock', 3, n => `把對手撞出圈外 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), idx = p => team[p.team].indexOf(p), R = K.lerp(0.72, 0.55, K.sat((KN - 1) / 7)), fair = n.map(k => (KN / k) ** UNEVEN);
    // R 臉盆半徑：8 對 8 是 0.55，人少的時候做大一點，畫面才看得清楚
    // 出發位置：一排排開，7 人以上前後交錯；場邊等的人站在後面護欄外
    const homes = ps.map(p => { const j = idx(p), m = n[p.team], g = m > 1 ? Math.min(1.5, 6.6 / (m - 1)) : 0; return [SX - (m > 6 && j % 2 ? 0.6 : 0), (j - (m - 1) / 2) * g]; });
    const sides = ps.map(p => { const j = idx(p); return [-10.2 + j * 1.06, -5.55]; });
    // 選手：m 狀態、h 面向、av 自轉速度、sw 刷地強度 0～1、hit 剛被撞（倒數）、mt 進入這個狀態多久、got 這一局拿幾分
    // ev：畫面要放特效的事件 { id, k 種類, x, z, i 選手, j 另一個選手, o 力道 }
    const st = { t: 0, rd: 0, turn: 0, tm: rng() < 0.5 ? 0 : 1, ph: 'aim', T: 0, pts: [0, 0], done: false, tb: -1, x: sides.map(s => s[0]), z: sides.map(s => s[1]), vx: Z(), vz: Z(), m: Z(), h: Z(), av: Z(), sw: Z(), hit: Z(), mt: Z(), got: Z(), ev: [] };
    const cnt = Z(), bull = [0, 0], near = [0, 0], kb = Z(-1), quiet = [0]; let eid = 0, q = [], qT = 0, lastTick = 0, rdPts = [0, 0], swS = 0;
    const bt = ps.map(() => ({ sk: rng(), w: 0, aim: 0, len: 1, a: 0, p: 0, gx: 0, gz: 0, c: 0, iv: 0.15, mute: false, hit: false }));
    const log = { trip: 0, pool: 0, in: 0, fin: 0, knock: 0, late: 0, dec: 0, rounds: [], end: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, z, i = -1, j = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, z, i, j, o }); if (st.ev.length > 24) st.ev.shift(); };
    const set = (i, m) => { st.m[i] = m; st.mt[i] = 0; }, show = t => Math.min(99, Math.round(st.pts[t] * fair[t]) + (st.tb === t ? 1 : 0)), total = t => (st.pts[t] + bull[t] * 0.02 + near[t] * 0.0005) * fair[t];

    const beginTurn = () => { // 換一隊上場；一局的第一隊上場時，所有人先回到起點
      if (!st.turn) for (const p of ps) { const i = p.i; set(i, WAIT); [st.x[i], st.z[i]] = sides[i]; st.vx[i] = st.vz[i] = st.av[i] = st.sw[i] = st.h[i] = st.got[i] = 0; kb[i] = -1; }
      for (const p of team[st.tm]) { const i = p.i, b = bt[i]; set(i, AIM); [st.x[i], st.z[i]] = homes[i]; st.h[i] = Math.PI / 2; st.vx[i] = st.vz[i] = st.av[i] = 0; p.an.b = p.bot ? 0 : p.an.b; b.w = 0.7 + rng() * 1.5; b.aim = 0; }
      for (const p of team[1 - st.tm]) if (st.m[p.i] === STOP && st.x[p.i] < -7.6) st.x[p.i] = -7.5; // 彈回起點附近的人往前挪，不要擋在出發線上
      st.ph = 'aim'; st.T = 0; lastTick = 0; env.sfx(st.rd === ROUNDS - 1 && !st.turn ? 'horn' : 'whistle'); env.pads();
    };
    const launch = (p, a, pw) => { const i = p.i, v = V0 + V1 * pw; st.vx[i] = Math.cos(a) * v; st.vz[i] = Math.sin(a) * v; st.h[i] = Math.atan2(st.vx[i], st.vz[i]); st.av[i] = 0; st.sw[i] = 0; set(i, SLIDE); log.trip++; env.sfx('throw'); if (pw > 0.5) env.sfx('whoosh'); ev('go', st.x[i], st.z[i], i, -1, pw); env.pads(); };
    const halt = i => { const p = ps[i], r = ringAt(st.x[i], st.z[i]); set(i, STOP); st.sw[i] = 0; if (r) { log.in++; env.fx(p, 'good', r === 3 ? '正中靶心！' : `停在 ${r} 分圈`); if (r === 3) { env.pop(p, '靶心！', 'good'); env.sfx('good'); ev('bull', st.x[i], st.z[i], i); } } else env.fx(p, 'bad', st.x[i] < TX ? '太短了' : '差一點'); env.pads(); };
    const splash = i => { const p = ps[i]; set(i, POOL); st.sw[i] = 0; log.pool++; env.note(p, 'clSplash'); env.pop(p, '撲通！', 'bad'); env.fx(p, 'bad', '滑過頭了！'); env.sfx('splash'); env.pads(); };
    const knocked = i => { const by = kb[i]; kb[i] = -1; if (by < 0) return; log.knock++; env.note(ps[by], 'clKnock'); env.pop(ps[by], '撞飛！', 'big'); env.fx(ps[by], 'good', '撞飛對手！'); env.fx(ps[i], 'bad', '被撞出去了'); env.sfx('ding'); ev('knock', st.x[i], st.z[i], i, by); };
    const endRound = () => { // 進入算分：由外圈到內圈一個一個加
      st.ph = 'tally'; st.T = 0; q = ps.map(p => [p, st.m[p.i] === STOP ? ringAt(st.x[p.i], st.z[p.i]) : 0]).filter(e => e[1]).sort((a, b) => a[1] - b[1]); qT = q.length ? Math.min(0.3, 1.8 / q.length) : 0; rdPts = [0, 0]; log.fin += q.length; env.sfx('ready'); env.pads();
    };
    const LIGHT = K.lerp(0.7, 0.83, K.sat((KN - 1) / 3)); // 停著的臉盆比較輕，後來的人才撞得動；人越多撞得越兇，輕的幅度就小一點，後攻才不會必勝
    const mass = i => (st.m[i] === STOP ? LIGHT : 1 + HEAVY * st.sw[i]);
    beginTurn();

    const G = {
      st, log, bt, homes, aimAng, fwd, R, reach: p => (V0 + V1 * p) ** 2 / (2 * FR), get over() { return st.done; },
      hud() {
        const o = { a: show(0), b: show(1), unit: '分', say: '', tone: st.tm ? 'white' : 'red' }, last = st.rd === ROUNDS - 1; if (st.done) { if (st.tb >= 0) { o.say = '靶心決勝'; o.tag = '平手加 1 分'; } return o; }
        if (st.ph === 'aim') { if (last && !st.turn && st.T < 2.2) { o.say = '最後一局'; o.tag = '分數加倍'; o.tone = 'yel'; } else if (st.T < (last && !st.turn ? 4.2 : 2.2)) o.say = st.tm ? '白隊出發' : '紅隊出發'; } return o;
      },
      pad(p) {
        const i = p.i, o = { mode: 'pull', shake: true, off: true }, r = ringAt(st.x[i], st.z[i]), left = Math.ceil(AIMT - st.T);
        if (st.m[i] === AIM) return { ...o, off: false, big: '拉', tone: 'go', hint: left <= 3 ? `快拉！剩 ${left} 秒` : '手指往後拉，放開就滑出去' }; if (st.m[i] === SLIDE) return { ...o, big: '刷', tone: 'go', hint: '搖手機刷地板，滑更遠' };
        if (st.m[i] === POOL) return { ...o, big: '濕', tone: 'stop', hint: '滑過頭，掉進水池了' }; if (st.m[i] === STOP && r) return { ...o, big: String(r), tone: 'win', hint: st.turn || st.tm !== p.team ? '別被撞出去' : '停得漂亮' };
        return { ...o, big: '等', hint: st.ph === 'tally' ? '算分中' : st.tm === p.team ? '等隊友停下來' : '換對面出發' };
      },
      input(p, e) {
        const i = p.i; if (e.k === 'pull') { if (st.m[i] !== AIM || st.ph !== 'aim') return; const l = Math.hypot(e.x, e.y); if (l < 0.01) return; p.an.b = 0; const [ex, ey] = fwd(p, e.x, e.y); launch(p, aimAng(st.x[i], st.z[i], ex, -ey), K.sat(e.p)); return; } /* 畫面往上＝世界 -Z */
        if (e.k === 'shake' && st.m[i] === SLIDE) { st.sw[i] = Math.min(1, st.sw[i] + 0.3 * (0.5 + (e.p || 0))); if (st.t - swS > 0.16) { swS = st.t; env.sfx('soft'); } }
      },

      bot(p, dt) { // 電腦：先瞄、故意射短一點，再用搖的補；對手佔著靶心就大力去撞。會太興奮刷過頭，也會忘記刷
        const i = p.i, b = bt[i];
        if (st.m[i] === SLIDE) {
          if (b.mute || b.hit) return; const v = Math.hypot(st.vx[i], st.vz[i]); if (v < 0.05 || (b.c -= dt) > 0) return; const rem = ((b.gx - st.x[i]) * st.vx[i] + (b.gz - st.z[i]) * st.vz[i]) / v; if ((v * v) / (2 * FR) < rem) { b.c = b.iv; this.input(p, { k: 'shake', p: 0.6 }); } return;
        }
        if (st.m[i] !== AIM) return; if (b.aim > 0) { b.aim -= dt; const u = K.easeOut(1 - b.aim / b.len), a = b.a + (1 - u) * 0.3 * (i % 2 ? 1 : -1); p.an.x = Math.cos(a) * b.p * u; p.an.y = -Math.sin(a) * b.p * u; p.an.b = 1; if (b.aim <= 0) { p.an.b = 0; this.input(p, { k: 'pull', x: Math.cos(b.a), y: -Math.sin(b.a), p: b.p }); } return; }
        if ((b.w -= dt) > 0) return; const s = b.sk, x = st.x[i], z = st.z[i]; let foe = -1, fd = 1.5; for (const o of team[1 - p.team]) { const j = o.i, d = Math.hypot(st.x[j] - TX, st.z[j]); if (st.m[j] === STOP && d < fd) { fd = d; foe = j; } }
        // wild：太興奮，刷過頭；mute：忘記刷。射的時候離靶心還遠，誤差大（eL）；滑到一半看得清楚，用刷的補就準多了（eS）
        b.hit = foe >= 0 && rng() < 0.4 + 0.3 * s; const tx = b.hit ? st.x[foe] : TX, tz = b.hit ? st.z[foe] : 0, D = Math.hypot(tx - x, tz - z), r = rng(), wild = !b.hit && r < 0.31 - 0.12 * s, eL = K.gauss(rng) * (3.4 - 1.2 * s), eS = K.gauss(rng) * (1.2 - 0.7 * s) + (wild ? 3.5 + rng() * 6 : 0);
        const a = Math.atan2(tz - z, tx - x) + K.gauss(rng) * (0.13 - 0.06 * s), go = b.hit ? D + 2 + rng() * 3 + eL * 0.5 : b.full ? D + eL + (wild ? 4 : 0) : D * (0.66 + rng() * 0.16) + eL + (wild ? 3 : 0); b.a = a; b.gx = x + Math.cos(a) * (D + eS); b.gz = z + Math.sin(a) * (D + eS); b.mute = !!b.noShake || r > 0.95; b.iv = 0.13 + rng() * 0.07; b.c = 0.25 + rng() * 0.3;
        b.p = K.clamp((Math.sqrt(2 * FR * Math.max(2, go)) - V0) / V1, 0.06, 1); b.len = b.aim = 0.5 + rng() * 0.6;
      },

      update(dt) {
        st.t += dt; st.T += dt; if (st.done) return; let moving = false; const A = team[st.tm];
        for (let i = 0; i < N; i++) {
          st.mt[i] += dt; st.hit[i] = Math.max(0, st.hit[i] - dt); const m = st.m[i]; if (m === WAIT || m === AIM) continue; let v = Math.hypot(st.vx[i], st.vz[i]);
          if (m === POOL) { const f = Math.exp(-dt * 2.6); st.vx[i] *= f; st.vz[i] *= f; st.x[i] = K.clamp(st.x[i] + st.vx[i] * dt, X1 - 0.3 + Math.min(1, st.mt[i] * 3), PX - 0.75); st.z[i] = K.clamp(st.z[i] + st.vz[i] * dt, -HZ + 0.7, HZ - 1.7); continue; }
          st.sw[i] *= Math.exp(-dt * 2.5); const k = m === SLIDE ? K.sat(st.sw[i] * 1.3) : 0, fr = K.lerp(FR, FRS, k) * (st.ph === 'slide' && st.T > 4.5 ? 1 + (st.T - 4.5) * 3 : 1), nv = Math.max(0, v - fr * dt);
          if (k > 0.05 && v > 0.5 && st.x[i] < TX - 0.5) { const a = Math.atan2(st.vz[i], st.vx[i]), b = Math.atan2(-st.z[i], TX - st.x[i]), w = a + K.clamp(b - a, -CURL * k * dt, CURL * k * dt); if (Math.abs(b - a) < 0.6) { st.vx[i] = Math.cos(w) * v; st.vz[i] = Math.sin(w) * v; } } // 刷地會讓臉盆慢慢彎向靶心
          if (v > 0) { st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt; st.vx[i] *= nv / v; st.vz[i] *= nv / v; }
          if (st.x[i] > X1 + 0.1) { st.av[i] = 0; if (kb[i] >= 0) knocked(i); splash(i); ev('splash', st.x[i], st.z[i], i, -1, nv); moving = true; continue; }
          if (Math.abs(st.z[i]) > HZ - R) { st.z[i] = Math.sign(st.z[i]) * (HZ - R); if (Math.abs(st.vz[i]) > 1) { env.sfx('boing'); ev('wall', st.x[i], st.z[i], i); st.av[i] += st.vz[i] * 0.5; } st.vz[i] *= -WALL; } if (st.x[i] < X0 + R) { st.x[i] = X0 + R; st.vx[i] = Math.abs(st.vx[i]) * WALL; }
          // 臉盆自轉：刷地的時候會轉正面向前方，沒刷就慢慢轉，被撞到就狂轉
          st.av[i] *= Math.exp(-dt * 1.1); if (m === SLIDE && st.hit[i] <= 0 && k > 0.12) { st.h[i] = K.angDamp(st.h[i], Math.atan2(st.vx[i], st.vz[i]), 10, dt); st.av[i] *= 0.9; } else st.h[i] += (st.av[i] + (m === SLIDE ? (i % 2 ? 0.9 : -0.9) : 0)) * dt * Math.min(1, 0.12 + nv);
          if (m === STOP && nv < 0.3 && st.hit[i] <= 0) st.h[i] = K.angDamp(st.h[i], 0, 2.5, dt); // 停下來就慢慢轉過來面向觀眾
          if (nv > 0.02) moving = true; else { st.vx[i] = st.vz[i] = 0; if (m === SLIDE) halt(i); if (kb[i] >= 0) { if (!ringAt(st.x[i], st.z[i])) knocked(i); kb[i] = -1; } }
          if (kb[i] >= 0 && !ringAt(st.x[i], st.z[i])) knocked(i);
        }
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { // 臉盆互撞；還在瞄的人不擋路
          const a = st.m[i], b = st.m[j]; if (a < SLIDE || b < SLIDE || (a === POOL) !== (b === POOL)) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-4) continue; const ux = dx / d, uz = dz / d, s = (R * 2 - d) / 2; st.x[i] -= ux * s; st.z[i] -= uz * s; st.x[j] += ux * s; st.z[j] += uz * s; if (a === POOL) continue;
          const vn = (st.vx[i] - st.vx[j]) * ux + (st.vz[i] - st.vz[j]) * uz; if (vn <= 0) continue; const vt = (st.vx[i] - st.vx[j]) * -uz + (st.vz[i] - st.vz[j]) * ux, wi = 1 / mass(i), wj = 1 / mass(j), J = (vn * (1 + REST)) / (wi + wj), si = Math.hypot(st.vx[i], st.vz[i]), sj = Math.hypot(st.vx[j], st.vz[j]); st.vx[i] -= ux * J * wi; st.vz[i] -= uz * J * wi; st.vx[j] += ux * J * wj; st.vz[j] += uz * J * wj;
          for (const [o, w] of [[i, j], [j, i]]) if (st.m[o] === STOP && ringAt(st.x[o], st.z[o])) { const by = ps[o].team !== ps[w].team ? w : kb[w]; if (by >= 0 && ps[by].team !== ps[o].team) kb[o] = by; } // 記住是誰撞的，連環撞也算
          if (vn > 0.8) { const w = Math.min(9, vn * 1.5); st.av[i] += (vt >= 0 ? 1 : -1) * w * (0.6 + 0.4 * rng()); st.av[j] += (vt >= 0 ? 1 : -1) * w * (0.6 + 0.4 * rng()); const o = K.sat(vn / 7); if (vn > 1.6) { st.hit[i] = Math.max(st.hit[i], 0.4 + o * 0.5); st.hit[j] = Math.max(st.hit[j], 0.6 + o * 0.9); } env.sfx(vn > 2 ? 'bump' : 'soft'); ev('hit', (st.x[i] + st.x[j]) / 2, (st.z[i] + st.z[j]) / 2, si > sj ? i : j, si > sj ? j : i, o); if (vn > 3) for (const w of [i, j]) env.fx(ps[w], 'go', '碰！'); }
        }

        if (st.ph === 'aim') {
          const left = AIMT - st.T, k = Math.ceil(left); if (k <= 3 && k > 0 && k !== lastTick) { lastTick = k; env.sfx('tick'); }
          if (left <= 0) for (const p of A) if (st.m[p.i] === AIM) { const i = p.i; p.an.b = 0; launch(p, Math.atan2(-st.z[i], TX - st.x[i]), AUTO); env.fx(p, 'bad', '太慢了，直接出發'); }
          if (!A.some(p => st.m[p.i] === AIM)) { st.ph = 'slide'; st.T = 0; quiet[0] = 0; }
        } else if (st.ph === 'slide') {
          quiet[0] = moving ? 0 : quiet[0] + dt; if (quiet[0] > 0.4 || st.T >= SLIDET) { for (let i = 0; i < N; i++) if (st.m[i] === SLIDE) { st.vx[i] = st.vz[i] = 0; halt(i); } if (!st.turn) { st.turn = 1; st.tm = 1 - st.tm; beginTurn(); } else endRound(); }
        } else {
          while (q.length && st.T > 0.35 + qT * (rdPts.k || 0)) { const [p, r] = q.shift(), v = r * (st.rd === ROUNDS - 1 ? 2 : 1); rdPts.k = (rdPts.k || 0) + 1; st.got[p.i] = v; rdPts[p.team] += v; st.pts[p.team] += v; cnt[p.i] += v; if (r === 3) { bull[p.team]++; env.note(p, 'clBull'); } near[p.team] += 1 - Math.hypot(st.x[p.i] - TX, st.z[p.i]) / RING[2]; env.pop(p, '+' + v, r === 3 ? 'big' : 'good'); env.sfx('ding'); ev('score', st.x[p.i], st.z[p.i], p.i, -1, r); }
          if (st.T >= TALLY) {
            const v = [0, 1].map(t => rdPts[t] / n[t]); log.rounds.push([st.tm, v[0] > v[1] ? 0 : v[1] > v[0] ? 1 : -1]); st.rd++;
            if (st.rd >= ROUNDS) { st.rd = ROUNDS - 1; st.done = true; log.end = st.t; if (show(0) === show(1) && total(0) !== total(1)) { st.tb = total(0) > total(1) ? 0 : 1; env.sfx('ding'); } } else { const second = Math.abs(v[0] - v[1]) < 1e-9 ? 1 - st.tm : v[0] < v[1] ? 0 : 1; st.turn = 0; st.tm = 1 - second; beginTurn(); } // 這一局分數低的隊，下一局後出發
          }
        }
      },
      // 平手的時候：先比停在靶心的次數，再比誰停得離靶心近，贏的那隊加 1 分（st.tb），結果才不會寫著同分卻有人贏
      score() { const v = [0, 1].map(t => total(t) + (st.tb === t ? 1 : 0)); return { team: v, show: [0, 1].map(t => String(show(t))), unit: st.tb >= 0 ? '同分，靠靶心決勝加 1 分' : '分', eps: 1e-7, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '分', statName: '拿下' }; },
    };
    return G;
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { homes, aimAng, fwd, R } = game, SC = R * 1.95, BS = R * 1.1, FL = 0.36, WY = -0.16, HP = Math.PI / 2, TAU = Math.PI * 2, RED = '#e2362a', BLUE = '#2456a6', WHT = '#fbf8f0', YEL = '#ffd23f', TC = [RED, '#2f6fd0'];
    const v = new T.Vector3(), w = new T.Vector3(), g3 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), UP = new T.Vector3(0, 1, 0), D3 = new T.Vector3(), junk = [], keep = m => (junk.push(m), m), flat = g => g.rotateX(-HP);
    const basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10, ...o });
    const inst = (g, m, n, cast = false) => { const e = new T.InstancedMesh(g, m, n); e.frustumCulled = false; e.castShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, sx, sy, sz, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, S.set(sx, sy, sz))); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    V.root.position.y = FL; V.root.updateMatrixWorld(true); // 帆布墊高一點，草才不會穿上來；水池的水面比帆布低，滑過頭會真的掉下去

    // ── 場地：帆布、充氣護欄、水池 ──
    const tube = (k, x0, x1, y, z, r, cs, l0, alongZ) => { const m = Math.max(1, Math.round((x1 - x0) / l0)), l = (x1 - x0) / m; for (let i = 0; i < m; i++) { const c = x0 + (i + 0.5) * l; k.add('gloss', G.cap(r, Math.max(0.02, l - r * 1.35), 6, 14), alongZ ? mx(z, y, c, HP) : mx(c, y, z, 0, 0, HP), cs[i % cs.length]); } };
    V.kit(k => {
      k.add('matte', G.box(X1 - X0 + 0.5, FL, HZ * 2 + 0.5, 0.08), mx(-0.25, -FL / 2 - 0.01, 0), '#4a90c8', { ao: 0.3 });
      for (let i = 0; i < 22; i++) k.add('matte', flat(new T.PlaneGeometry(1, HZ * 2)), mx(X0 + 0.5 + i, 0.006, 0), i % 2 ? '#9ad3f3' : '#f2fafd'); // 藍白條紋
      for (const [x, a] of [[-7.9, 0.14], [X1 - 0.1, 0.2]]) k.add('paint', flat(new T.PlaneGeometry(a, HZ * 2)), mx(x, 0.014, 0), x < 0 ? '#ffffff' : RED);
      for (const s of [-1, 1]) tube(k, X0, X1 + 0.1, 0.16, s * (HZ + 0.26), 0.27, ['#ff7a4d', WHT], 1.45); tube(k, -HZ - 0.2, HZ + 0.2, 0.16, X0 - 0.3, 0.27, [WHT, '#ff7a4d'], 1.4, true);
      // 水池：三面兩層充氣圈，靠帆布這一面是開的
      const cs = ['#ffb03a', WHT, '#35c3c9', WHT]; for (const [y, r] of [[-0.14, 0.3], [0.24, 0.25]]) { for (const s of [-1, 1]) tube(k, X1 + 0.1, PX + 0.2, y, s * (HZ + 0.3), r, cs, 1.15); tube(k, -HZ - 0.3, HZ + 0.3, y, PX + 0.35, r, cs, 1.25, true); }
    });
    const wm = keep(V.toy({ vertexColors: false, color: '#2fa9e6', roughness: 0.62, world: true, key: 'clwater', rim: 0.7,
      fs: '{ vec2 q = vW.xz; vec2 d = vec2(vn(q * .9 + uTime * .5), vn(q * .9 - uTime * .4 + 7.)) - .5; float c = abs(vn(q * 1.9 + d * 2. + uTime * .4) - .5) + abs(vn(q * 2.1 - d * 2. - uTime * .3 + 3.) - .5); diffuseColor.rgb += vec3(.5, .62, .6) * smoothstep(.2, .02, c) * .28; diffuseColor.rgb *= .9 + .2 * vn(q * .5 + uTime * .1); }',
      fsN: '{ vec2 q = vW.xz * 1.8; float e = .12, t = uTime * .9; float a = vn(q + t), b = vn(q + vec2(e, 0.) + t), c = vn(q + vec2(0., e) + t); vec3 nw = normalize(vec3((a - b) * 1.3, 1., (a - c) * 1.3)); normal = normalize((viewMatrix * vec4(nw, 0.)).xyz); }' }));
    const water = V.mesh(flat(new T.PlaneGeometry(PX - X1 + 0.5, HZ * 2 + 0.5)), wm, { cast: false }); water.position.set((PX + X1) / 2 + 0.2, WY, 0);
    // 貼圖：靶心、招牌
    const canvas = (W, H, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; fn(c.getContext('2d')); const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
    const tgt = canvas(1024, 1024, g => { const s = 512 / RING[2], cir = (r, c) => { g.fillStyle = c; g.beginPath(); g.arc(512, 512, r * s, 0, TAU); g.fill(); }; cir(RING[2], '#3f93e6'); cir(RING[1] + 0.05, '#ffffff'); cir(RING[1], '#ffffff'); cir(RING[0] + 0.02, '#e2362a'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '120px "YDH Num",Anton,Impact,sans-serif'; for (const [r, t, c] of [[0.43, '3', '#ffffff'], [1.3, '2', '#17305e'], [2.3, '1', '#ffffff']]) { g.fillStyle = c; for (const a of r < 0.5 ? [HP] : [HP, -HP, 0, Math.PI]) g.fillText(t, 512 + Math.cos(a) * r * s, 512 + Math.sin(a) * r * s + 6); } });
    const tm = V.mesh(flat(new T.PlaneGeometry(RING[2] * 2, RING[2] * 2)), keep(V.toy({ vertexColors: false, map: tgt, roughness: 0.72, key: 'cltgt', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 })), { cast: false }); tm.position.set(TX, 0.016, 0); tm.renderOrder = 1;

    // ── 場邊：裁判台、肥皂箱、水桶、告示牌、水管 ──
    V.kit(q0 => q0.at(mx(0, -FL, 0), k => {
      k.add('matte', G.box(1.5, 0.5, 1, 0.05), mx(9.9, 0.25, -5.75), '#d9b27c', { ao: 0.2 }); k.add('matte', G.box(1.6, 0.08, 1.1, 0.03), mx(9.9, 0.52, -5.75), '#e8c48e');
      k.at(mx(3.1, 0, -5.9, 0, 0.12), q => { for (const [x, y, c] of [[-0.42, 0.24, '#7ed07a'], [0.42, 0.24, '#ff9fc0'], [0, 0.72, '#ffe27a']]) { q.add('gloss', G.box(0.78, 0.44, 0.56, 0.14), mx(x, y, 0), c); q.add('gloss', G.box(0.5, 0.2, 0.05, 0.02), mx(x, y, 0.28), '#ffffff'); } }); // 大肥皂
      for (const [x, z, c] of [[1.75, -5.6, RED], [5.9, -5.7, '#2f6fd0'], [6.8, -5.5, '#35c3c9']]) { k.add('gloss', G.cyl(0.36, 0.27, 0.56, 20), mx(x, 0.29, z), c); k.add('gloss', G.tor(0.36, 0.035, 8, 24), mx(x, 0.57, z, HP), WHT); for (let i = 0; i < 6; i++) k.add('gloss', G.ball(0.13 + (i % 3) * 0.03, 10, 8), mx(x + Math.cos(i * 1.05) * 0.2, 0.6 + (i % 2) * 0.07, z + Math.sin(i * 1.05) * 0.2), '#ffffff'); k.add('metal', G.tor(0.36, 0.018, 6, 20, Math.PI), mx(x, 0.56, z, -0.5), '#c9d0d8'); }
      for (const s of [-0.95, 0.95]) k.add('matte', G.cyl(0.06, 0.06, 1.9, 8), mx(12.9 + s, 0.95, -5.1), '#d9b27c'); k.add('matte', G.box(2.3, 0.95, 0.1, 0.06), mx(12.9, 1.55, -5.1), WHT);
      k.add('gloss', G.tor(0.36, 0.055, 8, 26), mx(0.75, 0.07, -6.1, HP), '#3fae5a'); k.add('gloss', G.tor(0.36, 0.055, 8, 26), mx(0.77, 0.17, -6.08, HP), '#3fae5a');
      // 出發區的橡皮筋柱子
      for (const s of [-1, 1]) { k.add('gloss', G.cyl(0.13, 0.16, 1.35, 12), mx(-10.75, 0.66, s * (HZ - 0.12)), '#3b4a5c'); k.add('gloss', G.ball(0.19, 14, 10), mx(-10.75, 1.4, s * (HZ - 0.12)), YEL); }
    }));
    const sign = canvas(512, 212, g => { g.fillStyle = '#2f6fd0'; g.beginPath(); g.roundRect(8, 8, 496, 196, 26); g.fill(); g.font = '900 118px "YDH"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('小心水池', 256, 112); }), sp = V.mesh(new T.PlaneGeometry(2.15, 0.85), basic({ map: sign, depthWrite: true }), { cast: false }); sp.position.set(12.9, 1.55 - FL, -5.04); sp.receiveShadow = false;
    const duck = V.kit(k => { k.add('gloss', G.ball(0.3, 18, 14), mx(0, 0.1, 0, 0, 0, 0, 1.2, 0.8, 1), '#ffd23f'); k.add('gloss', G.ball(0.2, 16, 12), mx(0.2, 0.42, 0), '#ffd23f'); k.add('gloss', G.cone(0.08, 0.2, 10), mx(0.43, 0.4, 0, 0, 0, -HP), '#ff8a3d'); for (const s of [-1, 1]) k.add('gloss', G.ball(0.035, 8, 6), mx(0.35, 0.48, s * 0.1), '#1b1b22'); k.add('gloss', G.cone(0.12, 0.25, 10), mx(-0.36, 0.22, 0, 0, 0, 0.9), '#ffd23f'); });

    // ── 臉盆、刷子：每隊做一份，其他人共用 ──
    const tub = [0, 1].map(t => V.kit(k => { const c = t ? '#2f6fd0' : RED; k.add('gloss', G.lathe([[0.01, 0], [0.72, 0.005], [0.78, 0.04], [0.98, 0.5], [1.05, 0.52], [1.06, 0.57], [0.97, 0.58], [0.9, 0.52], [0.72, 0.09], [0.01, 0.08]], 36), mx(), c); k.add('gloss', G.tor(1.01, 0.045, 8, 36), mx(0, 0.57, 0, HP), WHT); k.add('gloss', G.tor(0.885, 0.028, 6, 36), mx(0, 0.27, 0, HP), WHT); for (const s of [-1, 1]) { k.add('gloss', G.tor(0.17, 0.055, 8, 14, Math.PI), mx(s * 1.02, 0.5, 0, HP, 0, -s * HP), WHT); } k.add('gloss', G.ball(0.09, 12, 8), mx(0, 0.36, 0.93), YEL); }));
    const brushP = V.kit(k => { k.add('gloss', G.cyl(0.026, 0.026, 1.12, 8), mx(0, 0.62, 0), '#f0c987'); k.add('gloss', G.ball(0.04, 8, 6), mx(0, 1.18, 0), RED); k.add('gloss', G.box(0.46, 0.09, 0.15, 0.03), mx(0, 0.1, 0), '#35c3c9'); k.add('matte', G.box(0.43, 0.1, 0.13, 0.02), mx(0, 0.02, 0), WHT); });
    const A = ps.map(p => V.actor(p)), TB = ps.map(p => V.add(tub[p.team].clone())), BR = A.map(a => { const b = brushP.clone(); a.g.add(b); return b; }); for (const t of [...tub, brushP]) t.visible = false; for (const a of A) a.g.scale.setScalar(SC); for (const b of TB) b.visible = true; for (const b of BR) b.visible = true;
    const ref = V.npc(1), hose = V.npc(6); ref.g.scale.setScalar(1.15); hose.g.scale.setScalar(1.15); const nozzle = V.kit(k => { k.add('gloss', G.cyl(0.05, 0.06, 0.4, 10), mx(0, 0, 0.1, HP), '#3fae5a'); k.add('gloss', G.cyl(0.075, 0.05, 0.16, 10), mx(0, 0, 0.36, HP), YEL); });
    const band = new V.Rope(72, 0.075, '#ff5a3d', '#ffb03a', 8); V.add(band.mesh);
    const pipe = new V.Rope(24, 0.05, '#3fae5a', '#58c274', 6); V.add(pipe.mesh);

    // ── 會動的小東西 ──
    const dash = inst(flat(new T.PlaneGeometry(1, 1)), mark({ opacity: 0.95 }), 16 * 46), tip = inst(flat(new T.RingGeometry(0.72, 1, 36)), mark({ opacity: 0.95 }), 32), spot = inst(flat(new T.RingGeometry(0.86, 1, 40)), mark({ opacity: 0.9 }), 16), timer = inst(flat(new T.PlaneGeometry(1, 1)), mark({ opacity: 1 }), 1);
    const foam = inst(new T.SphereGeometry(1, 10, 7), keep(V.toy({ vertexColors: false, color: '#ffffff', roughness: 0.35, key: 'clsud' })), 420), bub = inst(new T.SphereGeometry(1, 14, 10), keep(V.toy({ vertexColors: false, color: '#ffffff', roughness: 0.08, transparent: true, opacity: 0.42, depthWrite: false, key: 'clbub', rim: 2.4 })), 150), suds = inst(new T.SphereGeometry(1, 10, 8), keep(V.toy({ vertexColors: false, color: '#ffffff', roughness: 0.3, key: 'clsud' })), 260), stars = inst(new T.OctahedronGeometry(0.15, 0), keep(V.toy({ vertexColors: false, color: YEL, roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.8, key: 'clstar' })), 72), drops = inst(new T.SphereGeometry(1, 8, 6), keep(V.toy({ vertexColors: false, color: '#8fdcff', roughness: 0.1, key: 'cldrop', rim: 1.6 })), 40);
    const ALL = [dash, tip, spot, timer, foam, bub, suds, stars, drops], F = Array.from({ length: 420 }, () => ({ x: 0, z: 0, s: 0, t: 9 })), B = Array.from({ length: 110 }, () => ({ x: 0, y: 0, z: 0, vx: 0, vz: 0, s: 0, t: 9, l: 1 })); [timer, spot, dash, tip].forEach((m, i) => { m.renderOrder = 2 + i; }); /* 記號一定畫在靶心上面 */ let fi = 0, bi = 0;
    const foamAt = (x, z, s) => { const f = F[(fi = (fi + 1) % F.length)]; f.x = x; f.z = z; f.s = s; f.t = 0; }, bubble = (x, y, z, s) => { const b = B[(bi = (bi + 1) % B.length)]; b.x = x; b.y = y; b.z = z; b.vx = (rnd() - 0.5) * 2.4; b.vz = (rnd() - 0.5) * 2.4; b.s = s; b.t = 0; b.l = 0.8 + rnd() * 1.3; }; let rs = 7; const rnd = () => { rs = (rs * 16807) % 2147483647; return rs / 2147483647; };
    // 畫面用的位置：換隊、換局時用跳的跳過去，不會瞬間移動
    const px = Z0(), pz = Z0(), lx = Z0(), lz = Z0(), fx = Z0(), fz = Z0(), fy = Z0(), jt = Z0(), ph = Z0(), pull = Z0(), fa = Z0(), wob = Z0(); function Z0() { return ps.map(() => 0); }
    let seen = -1, clock = 0, first = true, lo = -11.8, hi = 9.4, cz = 0, flag = 0, fs = 0, bw = 0;
    V.light(-1, 0, 13);
    const place = p => { const j = team[p.team].indexOf(p), n = team[p.team].length, k = Math.ceil(n / Math.ceil(n / 4)), r = Math.floor(j / k), m = Math.min(k, n - r * k), s = p.team ? 1 : -1, g = n > 2 ? 1.28 : 1.6; return [4 + s * (n === 1 ? 1.4 : 1.05 + (j % k) * Math.min(g, 4.5 / Math.max(1, m - 1)) + r * 0.6), 2.3 - r * 2.2]; }; // 結果畫面站的位置
    const sit = a => { a.Tg.fill(0, 27, 45); return a.j(9, -1.42, 0, 0.62).j(12, -1.42, 0, -0.62).j(10, 1.85, 0, -0.5).j(13, 1.85, 0, 0.5).r(0, -0.27, -0.06); }; // 盤腿坐在臉盆裡

    const fxs = (e, st) => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, 0.3, e.z, w), t = e.i >= 0 ? ps[e.i].team : 0;
      if (e.k === 'go') { bw = 1; V.fx.dust(q.x, FL + 0.1, q.z, 6 + Math.round(e.o * 8), { c: '#ffffff', v: 1.8 }); V.fx.ring(q.x, q.z, '#ffffff', 1.5, FL + 0.05, 0.4); if (e.o > 0.6) V.dir.shake(0.08); }
      else if (e.k === 'hit') { V.fx.pop(q.x, q.y + 0.3, q.z, '#ffd23f', 8 + Math.round(e.o * 16), { v: 3 + 3 * e.o, up: 2, s: 0.09 }); V.fx.pop(q.x, q.y + 0.2, q.z, '#ffffff', 6 + Math.round(e.o * 12), { v: 3.6, s: 0.08 }); if (e.o > 0.25) { V.fx.ring(q.x, q.z, '#ffffff', 1.2 + e.o * 1.6, FL + 0.06, 0.4); V.dir.shake(0.1 + 0.3 * e.o); } for (let i = 0; i < 6; i++) bubble(e.x, 0.4, e.z, 0.08 + rnd() * 0.12); }
      else if (e.k === 'knock') { V.dir.shake(0.3); V.fx.confetti(q.x, q.y + 1, q.z, 20, 1.6, { up: 3 }); }
      else if (e.k === 'splash') { const x = q.x + 0.9; V.fx.pop(x, FL, q.z, '#ffffff', 34, { v: 5, up: 5.2, g: 11, s: 0.13 }); V.fx.pop(x, FL, q.z, '#7bd4ff', 40, { v: 4.2, up: 6.4, g: 11, s: 0.15 }); V.fx.ring(x, q.z, '#ffffff', 2.4, FL + WY + 0.04, 0.7); V.fx.ring(x, q.z, '#bfeaff', 1.5, FL + WY + 0.05, 0.5); V.dir.shake(0.3); }
      else if (e.k === 'bull') { V.fx.ring(q.x, q.z, YEL, 2, FL + 0.06, 0.6); V.fx.pop(q.x, q.y + 0.8, q.z, YEL, 18, { v: 3.6, up: 2.4 }); }
      else if (e.k === 'score') { V.fx.ring(q.x, q.z, t ? '#8fc1ff' : '#ff8375', 1.3 + e.o * 0.3, FL + 0.06, 0.55); V.fx.pop(q.x, q.y + 1, q.z, t ? '#8fc1ff' : '#ff8375', 6 + e.o * 5, { v: 3, up: 2.6 }); if (e.o === 3) { V.fx.confetti(q.x, q.y + 1.2, q.z, 36, 1.6, { up: 3.2 }); } flag = t ? -1 : 1; fs = 0.8; }
      else if (e.k === 'wall') { V.fx.dust(q.x, q.y, q.z, 5, { c: '#ffffff' }); V.dir.shake(0.05); }
    };

    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res; clock += dt; for (const m of ALL) m.count = 0; Q.identity();
        if (dt && live) for (const e of st.ev) if (e.id > seen) { seen = e.id; fxs(e, st); }
        bw = Math.max(0, bw - dt * 1.6); let mlo = 99, mhi = -99, wet = false;

        ps.forEach((p, i) => {
          const a = A[i], tb = TB[i], br = BR[i], m = st.m[i], X = st.x[i], z = st.z[i]; a.update(dt); fa[i] = Math.max(0, fa[i] - dt);
          if (res) { const [rx, rz] = place(p), win = info.win < 0 || info.win === p.team; tb.visible = true; tb.position.set(rx, 0.02, rz); tb.rotation.set(0, 0, 0); tb.scale.setScalar(BS); a.at(rx, 0.06, rz, 0); win ? a.cheer() : a.slump().j(1, -0.2).j(2, -0.5); a.face = win ? V.FACE.happy : V.FACE.sad; br.visible = false; a.apply(dt); return; }
          if (first) { px[i] = lx[i] = X; pz[i] = lz[i] = z; } const base = m === WAIT ? -FL : 0;
          if (dt && Math.hypot(X - lx[i], z - lz[i]) > 1.2) { jt[i] = 0.5; fx[i] = px[i]; fz[i] = pz[i]; fy[i] = tb.position.y; } lx[i] = X; lz[i] = z;
          let y = base, tilt = 0, h = st.h[i]; if (jt[i] > 0) { jt[i] = Math.max(0, jt[i] - dt); const u = 1 - jt[i] / 0.5, e = U.easeIO(u); px[i] = U.lerp(fx[i], X, e); pz[i] = U.lerp(fz[i], z, e); y = U.lerp(fy[i], base, u) + Math.sin(u * Math.PI) * 1.3; tilt = Math.sin(u * TAU) * 0.25; } else { px[i] = X; pz[i] = z; }
          const an = p.an, tgtPull = m === AIM && live && an && an.b & 1 ? Math.min(1, Math.hypot(an.x, an.y)) : 0; pull[i] = U.damp(pull[i], tgtPull, m === AIM ? 14 : 40, dt); let bx = px[i], bz = pz[i], ang = 0;
          if (m === AIM && pull[i] > 0.03) { const [ax, ay] = tgtPull ? fwd(p, an.x, an.y) : [1, 0]; ang = tgtPull ? aimAng(X, z, ax, -ay) : 0; bx -= Math.cos(ang) * pull[i] * 0.55; bz -= Math.sin(ang) * pull[i] * 0.35; if (tgtPull) h = Math.PI / 2 - ang; bx += pull[i] > 0.7 ? Math.sin(clock * 55) * 0.02 : 0; }
          const sp = Math.hypot(st.vx[i], st.vz[i]), sw = m === SLIDE ? st.sw[i] : 0, hit = st.hit[i] > 0 && m !== POOL; ph[i] += dt * (9 + 22 * sw); let bm = 0; /* 刷子：0 舉在身邊、1 往前刷 */
          a.g.rotation.order = 'YXZ'; a.g.rotation.x = a.g.rotation.z = 0;

          if (m === POOL) { // 掉水池：先飛出去、沉一下，再浮上來只露出頭
            const u = st.mt[i], fly = U.sat(u / 0.3), bob = Math.sin(clock * 2.6 + i) * 0.05, dip = u < 0.3 ? 0 : -0.55 * Math.exp(-(u - 0.3) * 4) * Math.cos((u - 0.3) * 7), yy = u < 0.3 ? U.lerp(0, WY - 0.8 * SC, fly * fly) + Math.sin(fly * Math.PI) * 0.6 : WY - 0.8 * SC + bob + dip; wet ||= u < 1.6 || st.ph === 'tally';
            a.at(bx, yy, bz, U.angDamp(a.g.rotation.y, 0.15, 5, dt)); a.z().j(3, -0.3, 0, 2.5 + Math.sin(clock * 9 + i) * 0.35).j(6, -0.3, 0, -2.5 - Math.sin(clock * 9 + i + 1) * 0.35).j(4, -0.4).j(7, -0.4).j(2, -0.28, Math.sin(clock * 1.7 + i) * 0.3); a.kk = 20; a.face = u < 1.4 ? V.FACE.shock : V.FACE.sad; a.apply(dt); br.visible = false;
            const o = i % 2 ? 1 : -1; tb.position.set(bx - 0.25 + U.sat(u) * 0.1, u < 0.3 ? U.lerp(0, WY, fly) + 0.3 * Math.sin(fly * Math.PI) : WY + 0.08 + Math.sin(clock * 2.1 + i) * 0.04, bz + o * U.sat(u / 0.6) * (0.55 + R)); tb.rotation.set(U.sat(u / 0.5) * 2.75 * o, i, 0.12 * Math.sin(clock * 1.7 + i)); if (u > 0.3) tb.position.y += 0.3 * BS; tb.scale.setScalar(BS);
            if (dt && live && u > 0.4 && Math.floor(clock * 5 + i) !== Math.floor((clock - dt) * 5 + i)) { const q = V.w(bx, WY + 0.1, bz, w); V.fx.pop(q.x + (i % 2 ? 0.5 : -0.5), q.y, q.z, '#dff5ff', 4, { v: 1.4, up: 2.2, g: 8, s: 0.07 }); } return;
          }
          if (m === WAIT) { // 場邊等：站在臉盆裡幫忙加油
            const go = live && ((clock * 0.35 + i * 0.37) % 1) < 0.45; go ? a.cheer(8) : a.idle(0.6); a.face = go ? V.FACE.happy : V.FACE.idle; a.j(2, 0, live ? 0.35 : 0); br.visible = false; a.at(bx, y + 0.05, bz, 0); a.apply(dt); tb.position.set(bx, y, bz); tb.rotation.set(tilt, 0, 0); tb.scale.setScalar(BS); return;
          }
          br.visible = true; let face = V.FACE.focus;
          if (hit) { const k = Math.sin(clock * 24 + i) * 0.3; a.shock().j(3, 0, 0, 0.5 + k).j(6, 0, 0, -0.5 + k).j(1, Math.sin(clock * 15) * 0.18, 0, Math.sin(clock * 13) * 0.3).j(2, 0, 0, Math.sin(clock * 11) * 0.3); sit(a); a.kk = 34; face = V.FACE.dizzy; tilt += Math.sin(clock * 22) * 0.14 * st.hit[i]; fa[i] = 0.7; }
          else if (m === SLIDE && sw > 0.12) { const s = Math.sin(ph[i]), k = U.sat(sw * 1.6); bm = 1; h -= Math.sin(h) * 0.55 * k; /* 身體稍微轉向觀眾，才看得到咬牙的表情 */ a.z().j(1, 1.05 * k + 0.1, s * 0.5, -s * 0.22).j(2, -1.4 * k, -s * 0.3, s * 0.25); sit(a).r(s * 0.06, 0.14, 0.24 * k, 0.2 * k, 0, 0); a.kk = 40; face = V.FACE.effort; }
          else if (m === SLIDE) { a.z().j(1, -0.18, 0, Math.sin(clock * 5 + i) * 0.08).j(2, 0.05).j(3, -0.5, 0, 1.5 + Math.sin(clock * 9 + i) * 0.3).j(4, -0.5).j(6, -1.0, 0, -0.4).j(7, -1.0); sit(a); a.kk = 18; face = sp > 6 ? V.FACE.shock : V.FACE.focus; }
          else if (m === AIM) { const k = pull[i]; a.z().j(1, 0.06 - 0.35 * k, 0, 0).j(2, 0.02 + 0.2 * k, k ? 0 : Math.sin(clock * 1.3 + i) * 0.2).j(3, -0.6 - 0.5 * k, 0, 0.5).j(4, -0.8).j(6, -1.0, 0, -0.4).j(7, -1.0); sit(a); a.kk = 22; face = k > 0.1 ? V.FACE.effort : V.FACE.focus; }
          else { // 停下來了：在圈裡就得意，圈外就垂頭
            const r = ringAt(X, z); if (st.ph === 'tally' && st.got[i] > 0) { a.cheer(9); face = V.FACE.happy; } else if (r) { a.idle(0.5).j(3, -0.3, 0, 1.2 + Math.sin(clock * 5 + i) * 0.2).j(4, -1.2); face = V.FACE.happy; } else { a.slump().j(1, -0.25).j(2, -0.62); face = fa[i] > 0 ? V.FACE.dizzy : V.FACE.sad; } if (sp > 0.6) face = V.FACE.shock; sit(a);
          }
          const roll = m >= SLIDE ? U.clamp(sp * 0.012, 0, 0.12) : 0; tb.position.set(bx, y + 0.012, bz); tb.rotation.set(tilt, h, tilt * 0.6, 'YXZ'); tb.scale.setScalar(BS);
          a.at(bx, y + 0.05, bz, h); a.g.rotation.x = tilt + roll; a.g.rotation.z = tilt * 0.6; a.face = face; a.apply(dt);
          // 刷子：刷地時刷頭在臉盆前面左右狂掃，兩手握柄；平常舉在右手邊
          if (bm) { const s = Math.sin(ph[i]), zz = BS / SC + 0.5 - Math.abs(s) * 0.12; br.position.set(s * 0.68, 0.02 + 0.07 * Math.abs(Math.cos(ph[i])), zz); D3.set(-s * 0.5, 0.74, -zz + 0.42).normalize(); br.quaternion.setFromUnitVectors(UP, D3); } else { br.position.set(-0.8, 1.4, 0.12); D3.set(0.34, -1, 0.1).normalize(); br.quaternion.setFromUnitVectors(UP, D3); }
          a.g.updateMatrixWorld(true); a.grab(-1, br.localToWorld(g3.set(0, bm ? 0.78 : 0.74, 0))); if (bm) a.grab(1, br.localToWorld(g3.set(0, 1.04, 0)));

          if (live && m === SLIDE) { mlo = Math.min(mlo, X); mhi = Math.max(mhi, X + Math.max(0, st.vx[i]) * 0.4); }
          if (dt && live && m === SLIDE && sp > 0.4) { // 泡沫尾巴：刷得越快噴越多
            wob[i] += sp * dt; if (wob[i] > 0.34) { wob[i] = 0; const q = R * 0.8; foamAt(X - (st.vx[i] / sp) * q + (rnd() - 0.5) * 0.7, z - (st.vz[i] / sp) * q + (rnd() - 0.5) * 0.7, 0.1 + rnd() * 0.14 + sw * 0.1); }
            if (bm && rnd() < dt * 30 * (0.4 + sw)) { br.localToWorld(g3.set(0, 0, 0)); V.root.worldToLocal(w.copy(g3)); foamAt(w.x + (rnd() - 0.5) * 0.4, w.z + (rnd() - 0.5) * 0.4, 0.1 + rnd() * 0.17); bubble(w.x, 0.15, w.z, 0.07 + rnd() * 0.15); if (rnd() < 0.5) V.fx.pop(g3.x, g3.y + 0.08, g3.z, '#ffffff', 3, { v: 2.4, up: 2, g: 6, s: 0.075 }); }
          }
          if (live && (hit || fa[i] > 0.05)) for (let k = 0; k < 4; k++) { const g = clock * 6 + (k / 4) * TAU; Q.setFromEuler(E.set(0, g * 2, 0)); put(stars, bx + Math.cos(g) * 0.62 * SC, 1.32 * SC + Math.sin(g * 2) * 0.06, bz + Math.sin(g) * 0.62 * SC, 1, 1, 1); } Q.identity();
          if (live && m === AIM) put(spot, X, 0.02, z, R * (1.32 + Math.sin(clock * 6) * 0.05), 1, R * (1.32 + Math.sin(clock * 6) * 0.05), YEL);
          else if (live && m === STOP) { const r = ringAt(X, z); if (r) put(spot, X, 0.022, z, R * 1.28, 1, R * 1.28, p.team ? '#17305e' : RED); }
          // 瞄準線：虛線一路畫到「不刷地會停在哪裡」，那裡有一個圈。射短一點、再用刷的補
          if (live && tgtPull > 0.06) {
            const L = Math.min(game.reach(tgtPull), 40), ca = Math.cos(ang), sa = Math.sin(ang), col = TC[p.team]; Q.setFromAxisAngle(UP, -ang); for (let d = R + 0.35 + ((clock * 2.2) % 0.62); d < L - R; d += 0.62) { const x = X + ca * d, q = z + sa * d; if (x > X1 - 0.2 || Math.abs(q) > HZ - 0.1) break; put(dash, x, 0.024, q, 0.44, 1, 0.24, '#ffffff'); put(dash, x, 0.026, q, 0.36, 1, 0.15, col); } Q.identity();
            const x = X + ca * L, q = z + sa * L; if (Math.abs(q) < HZ) { if (x < X1) { put(tip, x, 0.028, q, R * 1.12, 1, R * 1.12, '#ffffff'); put(tip, x, 0.03, q, R * 0.98, 1, R * 0.98, col); } else { put(tip, X1 + 1.2, WY + 0.03, U.clamp(z + sa * ((X1 + 1.2 - X) / ca), -3.2, 3.2), R, 1, R, col); } }
          }
        });
        first = false;

        // 剩下幾秒可以拉：出發線上的黃條越縮越短
        if (live && st.ph === 'aim') { const k = U.sat(1 - st.T / AIMT); put(timer, -7.9, 0.02, 0, 0.2, 1, HZ * 2 * k, k < 0.5 && Math.sin(clock * 16) > 0 ? '#ff5a3d' : YEL); }
        // 橡皮筋：被拉到的地方往後凸，放開會抖
        band.set((u, o) => { const z = U.lerp(-HZ + 0.12, HZ - 0.12, u); let x = -10.75 + Math.sin(u * Math.PI * 5 + clock * 50) * 0.09 * bw * Math.sin(u * Math.PI), y = 0.62; if (!res) ps.forEach((p, i) => { if (st.m[i] !== AIM || pull[i] < 0.03 || jt[i] > 0) return; const e = Math.exp(-(((z - pz[i]) / (R * 0.85)) ** 2)), r = px[i] - R - 0.12 - pull[i] * 0.55; x = U.lerp(x, Math.min(-10.75, r), e); y = U.lerp(y, 0.34, e); }); o.set(x, y, z); });

        // 泡泡、泡沫
        for (const f of F) { f.t += dt; if (f.t < 2.1) { const k = f.s * (0.5 + 0.6 * U.easeOut(f.t * 4)) * (1 - U.smooth(1.1, 2.1, f.t)); put(foam, f.x, 0.02, f.z, k, k * 0.55, k); } }
        for (const b of B) { b.t += dt; if (b.t >= b.l) continue; const k = Math.exp(-dt * 1.6); b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.z += b.vz * dt; b.y += dt * 1.1; const s = b.s * U.sat(b.t * 8) * (1 - U.smooth(b.l - 0.12, b.l, b.t)); put(bub, b.x + Math.sin(clock * 3 + b.s * 90) * 0.05, b.y, b.z, s, s, s); }
        for (let i = 0; i < 36; i++) { const u = (clock * (0.05 + (i % 5) * 0.012) + i * 0.377) % 1, s = (0.07 + (i % 4) * 0.035) * U.sat(u * 6) * U.sat((1 - u) * 12); put(bub, X0 + 0.6 + ((i * 7.31) % 21) + Math.sin(clock * 0.7 + i) * 0.4, 0.15 + u * 3.2, -3.8 + ((i * 3.77) % 7.6) + Math.cos(clock * 0.5 + i) * 0.3, s, s, s); }
        for (let i = 0; i < 90; i++) { const e = i % 2 ? 1 : -1, x = X0 + 0.3 + ((i * 5.237) % 21.4), s = 0.07 + ((i * 13) % 7) * 0.018; put(suds, x, 0.03, e * (HZ - 0.1 - ((i * 0.618) % 1) * 0.22), s * 1.2, s * 0.8, s); } // 護欄邊堆著的肥皂泡

        // 工作人員：裁判舉得分那一隊的手；另一個拿水管一直沖帆布
        fs = Math.max(0, fs - dt); ref.update(dt); ref.at(9.9, 0.56 - FL, -5.75, 0); if (fs > 0) { ref.z().j(3, -0.1, 0, flag > 0 ? 0.3 : 2.7).j(6, -0.1, 0, flag > 0 ? -2.7 : -0.3).j(2, -0.1); ref.kk = 22; } else ref.idle(0.6); ref.face = fs > 0 || res ? V.FACE.happy : V.FACE.focus; ref.apply(dt);
        const sway = Math.sin(clock * 0.8) * 0.5, hx = 0.3, hz = -5.65; hose.update(dt); hose.at(hx, -FL, hz, sway); hose.idle(0.2).j(1, 0.12).j(9, -0.2, 0, 0.12).j(12, 0.15, 0, -0.12); hose.face = V.FACE.happy; hose.apply(dt); const nx = hx + Math.sin(sway) * 0.55, nz = hz + Math.cos(sway) * 0.55, ny = 0.82 - FL; nozzle.position.set(nx, ny, nz); nozzle.rotation.set(-0.35, sway, 0, 'YXZ'); nozzle.updateMatrixWorld(true); hose.g.updateMatrixWorld(true); hose.grab(1, V.w(nx + 0.03, ny, nz, g3)); hose.grab(-1, V.w(nx - Math.sin(sway) * 0.14, ny - 0.03, nz - Math.cos(sway) * 0.14, g3));
        pipe.set((u, o) => { const e = u * u * (3 - 2 * u); o.set(U.lerp(nx - Math.sin(sway) * 0.1, 0.75, e) + Math.sin(u * Math.PI) * 0.45, U.lerp(ny - 0.02, 0.08 - FL, Math.min(1, u * 1.7) ** 1.5), U.lerp(nz - Math.cos(sway) * 0.1, -5.75, e) - Math.sin(u * Math.PI) * 0.1); });
        for (let i = 0; i < 34; i++) { const u = (clock * 1.5 + i / 34) % 1, t = u * 0.72, d = 0.42 + t * 4.2, s = 0.035 + 0.03 * u + (i % 3) * 0.008; put(drops, nx + Math.sin(sway) * d + Math.sin(i * 9) * 0.3 * u, Math.max(0.03, ny + 0.16 + t * 1.9 - 4.2 * t * t), nz + Math.cos(sway) * d + Math.cos(i * 7) * 0.3 * u, s, s, s); }
        duck.position.set(13.4 + Math.sin(clock * 0.4) * 0.5, WY + 0.05 + Math.sin(clock * 2) * 0.04, 2.9 + Math.cos(clock * 0.31) * 0.5); duck.rotation.set(0, clock * 0.3, Math.sin(clock * 1.6) * 0.08);
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }

        // 鏡頭：瞄準時看整條帆布，滑行時跟著人往靶心推近，算分時停在靶心和水池
        const L0 = Math.max(team[0].length, team[1].length) > 6 ? -12.9 : -11.9; let a = L0, b = 9.6; if (rest) b = 9.4; else if (live && st.ph === 'slide') { a = mlo < 90 ? U.clamp(mlo - 2.6, L0, 0.2) : 0.2; b = Math.max(wet ? 15 : N <= 4 ? 10.2 : 11.4, Math.min(15, mhi + 2.6)); } else if (live && st.ph === 'tally') { a = N > 8 ? -2.2 : N > 4 ? -0.6 : 1; b = N > 4 ? 14.4 : wet ? 15 : 11.6; }
        const kk = st.ph === 'aim' || wet ? 4 : 2; lo = U.damp(lo, a, kk, dt); hi = U.damp(hi, b, kk, dt); V.light((lo + hi) / 2, 0, (hi - lo) / 2 + 2.5); V.world.excite = rest ? 0.12 : res ? 0.9 : fs > 0 ? 1 : st.ph === 'slide' ? 0.75 : 0.45;
      },
      cam(st, mode) {
        const n = Math.max(team[0].length, team[1].length); if (mode === 'result') { const d = n > 4 ? 14.4 : n > 1 ? 12.6 : 8.6; V.lens(d, 16, 0.12); return V.shot([4, n > 4 ? 7 : 2.6 + d * 0.09, 2 + d], [4, 1.1, 1.3], 40); }
        const W = (hi - lo) / 2, d = W / 0.476 + 1.5, c = (lo + hi) / 2, e = 0.68, z = U.lerp(-1.3, -0.6, U.sat((W - 5) / 5)); V.lens(d, 34, 0.05); return Object.assign(V.shot([c, d * Math.sin(e), z + d * Math.cos(e)], [c, 0.2, z], 30), { k: 5 });
      }, names: true, end() { for (const j of junk) j.dispose(); band.mesh.material.dispose(); pipe.mesh.material.dispose(); },
    };
  },
};
