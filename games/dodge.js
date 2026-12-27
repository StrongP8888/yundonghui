// 躲避球：紅白各守半場，撿球丟對面，球飛過來的瞬間按接可以接殺。被打到只是倒一下，每個人從頭玩到尾。
// 街機邏輯：球很快、打到很誇張（熱血躲避球那一路）；接殺是高風險高報酬，亂按一定吃虧；第 20、40 秒有金色火球；最後 15 秒得分加倍。
// 搖桿項目：左手推搖桿跑（碰到地上的球自動撿），A 鍵有球丟、沒球翻滾閃開，B 鍵沒球接、有球擋。
const SECS = 60, HW = 10, HD = 5, MID = 0.4, R = 0.42; // 半場長、半場寬、離中線多近會被擋住、人的半徑
const SPD = 4.5, SLOW = 0.6, PICK = 0.7, HIT = 0.5, BR = 0.28; // 跑速、蓄力時的倍率、撿球距離、打中距離、球半徑
const V0 = 13, V1 = 22, CHG = 0.8, TAP = 0.15, FAR = 16, AIM = (20 * Math.PI) / 180; // 球速範圍、蓄滿秒數、輕點秒數、最遠幾公尺、輔助瞄準角度
const CATCH = 0.35, CATCHCD = 0.7, TIRED = [1, 0.5, 0.3], REST = 2, ROLL = 0.36, ROLLD = 2, SAFE = 0.3, ROLLCD = 0.6; // 接球窗口、接完的空檔、連續接空時窗口剩幾成、隔幾秒沒按就恢復、翻滾秒數與距離、翻滾無敵、翻滾冷卻
const DOWN = 1.1, INV = 1.5, STUN = 1, HOLD = 5, FINAL = 15, FIRE = [20, 40], WARN = 1.5; // 倒地、無敵、被接殺的暈、最多拿幾秒、決勝時刻、火球時間、火球預告
const HOARD = 4, DRY = 0.7; // 防呆：球全部在同一半場幾秒、某一隊完全沒球可碰幾秒，就滾一顆過去

export default {
  id: 'dodge', name: '躲避球', tag: '丟球砸對面', mode: 'stick', btn: ['丟', '接'], secs: SECS, time: 'noon', at: '12:20', place: { x: 0, z: 1, ry: 0 }, replay: false, open: true, lift: -0.24,
  how: '跑去撿球，黃鍵丟向對面。球飛來的瞬間按藍鍵接殺',
  awards: [['神射手獎', 'dgHit', 5, n => `丟中對手 ${n} 次`], ['接殺王', 'dgCatch', 2, n => `接殺 ${n} 次`], ['人肉靶獎', 'dgOut', 6, n => `被打中 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), sg = p => (p.team ? 1 : -1), NB = K.clamp(Math.ceil(N / 2) + 1, 3, 7);
    const safe = n.map(k => INV * (KN / k) ** 0.4), HR = K.lerp(HIT, 0.37, K.sat((N - 4) / 12)), LEAD = K.lerp(0.7, 0.45, K.sat((N - 2) / 8)); // 人少的那隊起身後無敵久一點；人越多場上越擠，判定圈就小一點，才有縫可以閃。LEAD 是輔助瞄準的提前量
    // 開場站位：兩隊各退到後半場，一排最多四個
    const row = p => team[p.team].indexOf(p), x0 = p => sg(p) * (6.4 + (row(p) >> 2) * 1.7), z0 = p => { const r = row(p) >> 2, m = Math.min(4, n[p.team] - r * 4); return ((row(p) % 4) - (m - 1) / 2) * 2.1 + (r ? 0.5 : 0); };
    // 選手：hold 拿著第幾顆球（-1 沒有）、hT 拿多久、ch 蓄力幾秒（-1 沒在蓄）、cat 接球窗口、cd 接球冷卻、roll 翻滾、rcd 翻滾冷卻、down 倒地、inv 無敵、stun 暈、thr 丟出後的動作、got 接殺後的歡呼、pick 剛撿起來、miss 連續接空幾次、mT 離上次按接多久
    // 球 b：s 0 在地上、1 被拿著、2 飛行中；by／tm 誰、哪一隊丟的；tid 第幾次丟；fire 火球；to 防呆時要滾去哪一隊（-1 沒有）
    // ev：畫面要放特效的事件 { id, k 種類, x, y, z, i 選手, tm 隊, o 力道, j 另一個選手 }
    const st = {
      t: 0, pts: [0, 0], fin: false, x: ps.map(x0), z: ps.map(z0), vx: Z(), vz: Z(), h: ps.map(p => -sg(p) * 1.57), hold: Z(-1), hT: Z(), ch: Z(-1), pw: Z(), cat: Z(), cd: Z(), roll: Z(), rcd: Z(), rx: Z(), rz: Z(), down: Z(), inv: Z(), stun: Z(), thr: Z(), got: Z(), pick: Z(), miss: Z(), mT: Z(),
      b: Array.from({ length: NB }, (_, i) => ({ id: i, s: 0, x: 0, y: BR, z: (i - (NB - 1) / 2) * Math.min(1.6, 8.4 / NB), vx: 0, vy: 0, vz: 0, g: 9, by: -1, tm: -1, tid: 0, fly: 0, wait: 0, fire: false, to: -1, pend: 0, pi: -1 })), mark: null, ev: [],
    };
    const lane = p => { const r = row(p) >> 2, m = Math.min(4, n[p.team] - r * 4); return ((row(p) % 4) - (m - 1) / 2) * (7.6 / m); }; // 電腦沒球的時候各顧一條，不會全擠在一起
    const cnt = Z(), bt = ps.map(() => ({ sk: rng(), c: rng() * 0.2, tx: 0, tz: 0, dir: rng() < 0.5 ? 1 : -1, w: 0, ball: -1, see: {}, sx: 0, sz: 0, sT: 0, rel: 0, ax: 0, az: 0 })), side = [0, 0], dry = [0, 0]; let tid = 0, eid = 0, fires = 0, asg = 0;
    const log = { thr: 0, hit: 0, cat: 0, blk: 0, tryC: 0, dry: 0, tm: 0, roll: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, y, z, i = -1, tm = -1, o = 0, j = -1) => { st.ev.push({ id: ++eid, k, x, y, z, i, tm, o, j }); if (st.ev.length > 24) st.ev.shift(); };
    const free = i => st.down[i] <= 0 && st.stun[i] <= 0, late = p => Math.min(0.12, (p.rtt || 0) / 2000); // 網路慢的人：打到身上的那一刻先等一下他的按鍵

    const drop = (i, vx, vz) => { const b = st.b[st.hold[i]]; if (!b) return; Object.assign(b, { s: 0, x: st.x[i], y: 0.9, z: st.z[i], vx, vy: 2, vz, g: 9, wait: 0.35, to: -1 }); st.hold[i] = -1; st.ch[i] = -1; };
    const take = (i, b) => { Object.assign(b, { s: 1, vx: 0, vy: 0, vz: 0, to: -1, pend: 0, tm: -1 }); st.hold[i] = b.id; st.hT[i] = 0; st.ch[i] = -1; };
    const loose = (b, k, up) => { b.s = 0; b.vx *= -k; b.vz = b.vz * -k + (rng() - 0.5) * 3; b.vy = up; b.g = 9; b.wait = 0.22; b.pend = 0; b.tm = -1; }; // 飛行中的球碰到東西：彈開，變回地上的球
    const gain = (p, b) => { const v = (b.fire ? 2 : 1) * (st.fin ? 2 : 1); st.pts[p.team] += v; cnt[p.i] += v; b.fire = false; return v; };

    // 往哪丟：搖桿朝對面就照搖桿，左右 20 度內吸向最近的對手；沒推或推錯邊就自動瞄準最近的
    const aim = (p, v) => {
      const i = p.i, f = -sg(p), ax = p.an.x, az = -p.an.y, m = Math.hypot(ax, az), use = m > 0.4 && (ax / m) * f > 0.17, base = Math.atan2(az, ax * f); let best = null, bd = 1e9;
      for (const q of team[1 - p.team]) { const j = q.i, dx = (st.x[j] - st.x[i]) * f, dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz), a = Math.atan2(dz, dx); if (use && Math.abs(a - base) > AIM) continue; const c = d + (st.down[j] > 0 ? 9 : st.inv[j] > 0.2 ? 5 : 0); if (c < bd) { bd = c; best = j; } }
      if (best == null) return [Math.cos(use ? base : 0) * f, Math.sin(use ? base : 0)];
      const t = (Math.hypot(st.x[best] - st.x[i], st.z[best] - st.z[i]) / v) * LEAD, dx = st.x[best] + st.vx[best] * t - st.x[i], dz = K.clamp(st.z[best] + st.vz[best] * t, -HD + R, HD - R) - st.z[i], d = Math.hypot(dx, dz) || 1; return [dx / d, dz / d];
    };
    const shoot = (p, weak) => {
      const i = p.i, b = st.b[st.hold[i]]; if (!b) return; const k = weak ? 0 : K.sat((st.ch[i] - TAP) / (CHG - TAP)), v = weak ? 9 : K.lerp(V0, V1, k), [dx, dz] = aim(p, v), T = (weak ? 9 : FAR) / v;
      Object.assign(b, { s: 2, x: st.x[i] + dx * 0.45, y: 1.12, z: K.clamp(st.z[i] + dz * 0.45, -HD + BR, HD - BR), vx: dx * v, vy: 0, vz: dz * v, g: (2 * (1.12 - BR)) / (T * T), by: i, tm: p.team, tid: ++tid, fly: 0, to: -1, pend: 0 });
      st.hold[i] = -1; st.ch[i] = -1; st.pw[i] = k; st.thr[i] = 0.34; st.h[i] = Math.atan2(dx, dz); env.sfx('throw'); if (k > 0.75) env.sfx('whoosh'); ev('throw', b.x, b.y, b.z, i, p.team, k); if (!weak) log.thr++; env.pads();
    };
    const struck = (b, q) => { // 打到身上：接殺、擋掉、或被打中
      const i = q.i, by = ps[b.by], L = Math.hypot(b.vx, b.vz) || 1, ux = b.vx / L, uz = b.vz / L;
      if (st.cat[i] > 0 && st.hold[i] < 0) {
        const v = gain(q, b), o = by.i; take(i, b); st.cat[i] = 0; st.cd[i] = 0.15; st.miss[i] = 0; st.got[i] = 0.8; st.h[i] = Math.atan2(-ux, -uz); log.cat++; if (st.down[o] <= 0) { st.stun[o] = STUN; st.ch[o] = -1; st.roll[o] = 0; }
        env.note(q, 'dgCatch'); env.pop(q, '接殺！', 'big'); env.fx(q, 'good', `接殺！+${v}`); env.fx(by, 'bad', '被接走了'); env.pop(by, '暈', 'bad'); env.sfx('catch'); env.sfx('good'); ev('catch', st.x[i], 1.3, st.z[i], i, q.team, v); env.pads(); return;
      }
      if (st.cat[i] > 0) { log.blk++; st.miss[i] = 0; loose(b, 0.5, 3); st.cat[i] = Math.min(st.cat[i], 0.12); env.sfx('boing'); env.pop(q, '擋掉', 'good'); env.fx(q, 'good', '擋掉了'); ev('block', b.x, b.y, b.z, i, q.team); return; }
      const v = gain(by, b), hard = K.sat((L - V0) / (V1 - V0)); drop(i, -ux * 2 + (rng() - 0.5) * 2, (rng() - 0.5) * 3); st.down[i] = DOWN; st.cat[i] = 0; st.cd[i] = 0; st.roll[i] = 0; st.stun[i] = 0; st.got[i] = 0; st.vx[i] = ux * (4 + 3 * hard); st.vz[i] = uz * (4 + 3 * hard); st.h[i] = Math.atan2(-ux, -uz); log.hit++;
      ev('hit', b.x, b.y, b.z, i, by.team, hard, by.i); loose(b, 0.32, 3.6); env.note(by, 'dgHit'); env.note(q, 'dgOut'); env.pop(by, '+' + v, 'good'); env.pop(q, hard > 0.8 ? '砰！' : '中！', 'bad'); env.fx(by, 'good', `丟中！+${v}`); env.fx(q, 'bad', '被打中！'); env.sfx('bump'); env.sfx('ding'); env.pads();
    };

    return {
      st, log, HW, HD, BR, CHG, TAP, HOLD, DOWN, ROLL, CATCH, get over() { return false; },
      hud() { const v = [0, 1].map(t => Math.min(99, Math.round(st.pts[t]))), f = FIRE.some(s => st.t > s - WARN && st.t < s + 1); return { a: v[0], b: v[1], unit: '分', say: st.fin ? '決勝時刻' : f ? '火球來了' : '', tone: 'yel', tag: st.fin ? '得分加倍' : '' }; },
      pad(p) {
        const i = p.i, o = { mode: 'stick', a: st.hold[i] >= 0 ? '丟' : '閃', b: st.hold[i] >= 0 ? '擋' : '接' }, t = st.fin ? 'next' : '';
        if (st.down[i] > 0) return { ...o, big: '倒', tone: 'stop', hint: '被打中了，馬上站起來' }; if (st.stun[i] > 0) return { ...o, big: '暈', tone: 'stop', hint: '球被接走了，等一下' };
        return st.hold[i] >= 0 ? { ...o, big: '丟', tone: 'go', hint: '黃鍵丟出去，按住可以蓄力' } : { ...o, big: '撿', tone: t, hint: st.fin ? '得分加倍！撿球，藍鍵接' : '去撿球。球飛來按藍鍵接' };
      },
      input(p, e) {
        const i = p.i; if (e.k === 'a' && !e.d) { if (st.ch[i] >= 0) shoot(p); return; } if (!e.d || !free(i) || st.roll[i] > 0) return;
        if (e.k === 'a' && st.hold[i] >= 0) { if (st.ch[i] < 0) st.ch[i] = 0; }
        else if (e.k === 'a') { // 翻滾：往搖桿方向，沒推就往後
          if (st.rcd[i] > 0 || st.cat[i] > 0) return; let x = p.an.x, z = -p.an.y; const m = Math.hypot(x, z); if (m < 0.3) { x = sg(p); z = 0; } else { x /= m; z /= m; } st.roll[i] = ROLL; st.rcd[i] = ROLL + ROLLCD; st.rx[i] = x; st.rz[i] = z; st.inv[i] = Math.max(st.inv[i], SAFE); st.h[i] = Math.atan2(x, z); log.roll++; env.sfx('whoosh'); ev('roll', st.x[i], 0.1, st.z[i], i, p.team);
        } else if (st.cd[i] <= 0) { if (st.mT[i] > REST) st.miss[i] = 0; const w = CATCH * TIRED[Math.min(2, st.miss[i]++)]; st.mT[i] = 0; st.cat[i] = w; st.cd[i] = w + CATCHCD; /* 亂按的人：連續接空，窗口會越來越短 */ env.sfx('tick'); if (st.hold[i] < 0) log.tryC++; else st.ch[i] = -1; }
      },

      bot(p, dt) {
        const i = p.i, b = bt[i], s = sg(p); p.an.b = st.ch[i] >= 0 ? 1 : 0; if (!free(i)) { b.rel = 0; b.w = 0.2 + rng() * 0.5; return; }
        // 1. 有球飛過來：每一次丟球只判斷一次要接、閃、還是來不及反應（plan），時間到了才動手
        for (const q of st.b) {
          if (q.s !== 2 || q.tm === p.team) continue; const v = Math.hypot(q.vx, q.vz), dx = st.x[i] - q.x, dz = st.z[i] - q.z, al = (dx * q.vx + dz * q.vz) / v, cr = (dx * q.vz - dz * q.vx) / v; if (al < 0 || Math.abs(cr) > 0.85) continue; const t = Math.max(0, al - HIT) / v; if (t > 0.75) continue;
          let e = b.see[q.id]; if (!e || e.tid !== q.tid) {
            e = b.see[q.id] = { tid: q.tid, plan: '', at: 0 }; const react = 0.13 + 0.17 * (1 - b.sk) + rng() * 0.14; // 看到球到手動起來要多久
            if (t > react) { const r = rng(), c = 0.15 + 0.3 * b.sk; e.at = t - react; e.plan = r < c ? 'catch' : st.hold[i] >= 0 ? (r < 0.62 ? 'side' : '') : r < c + 0.1 ? 'early' : r < c + 0.24 ? 'roll' : r < c + 0.42 ? 'side' : ''; if (e.plan === 'catch') e.at = Math.min(e.at, 0.06 + rng() * 0.22); }
          }
          if (!e.plan || t > e.at) continue; const k = cr > 0 ? 1 : -1; let sx = (q.vz / v) * k, sz = (-q.vx / v) * k; if (Math.abs(st.z[i] + sz * 1.2) > HD - R) { sx *= -1; sz *= -1; } // 往球路的旁邊閃，旁邊是擋板就換邊
          if (e.plan === 'catch' || e.plan === 'early') this.input(p, { k: 'b', d: 1 }); else if (e.plan === 'roll' && st.hold[i] < 0) { p.an.x = sx; p.an.y = -sz; this.input(p, { k: 'a', d: 1 }); } else { b.sT = 0.34; b.sx = sx; b.sz = sz; } e.plan = '';
        }
        // 2. 走位
        let x = 0, z = 0, go = 1;
        if (b.sT > 0) { b.sT -= dt; x = b.sx; z = b.sz; }
        else {
          b.w -= dt; if ((b.c -= dt) <= 0) { b.c = 0.45 + rng() * 0.7; b.tx = s * (st.hold[i] >= 0 ? 2.4 + rng() * 2 : 6.2 + rng() * 3); b.dir = Math.abs(st.z[i]) > 2.4 ? -Math.sign(st.z[i]) : rng() < 0.6 ? -b.dir : b.dir; b.tz = K.clamp((n[p.team] > 2 && st.hold[i] < 0 ? lane(p) : st.z[i]) + b.dir * (2 + rng() * 2.2), -HD + 0.8, HD - 0.8); } // 平常就左右跑，不站著當靶
          let tx = b.tx, tz = b.tz; const q = st.hold[i] < 0 && b.ball >= 0 ? st.b[b.ball] : null; if (q && q.s === 0) { tx = q.x + q.vx * 0.25; tz = q.z + q.vz * 0.25; } else go = 0.92;
          const dx = tx - st.x[i], dz = tz - st.z[i], d = Math.hypot(dx, dz) || 1, k = Math.min(1, d * 2.5) * go; x = (dx / d) * k; z = (dz / d) * k;
          // 3. 有球：走到前面，等一下，蓄力，瞄一個人丟（有誤差）
          if (st.hold[i] >= 0) {
            if (st.ch[i] < 0 && b.w <= 0 && (Math.abs(st.x[i]) < 4.8 || st.hT[i] > 2.2) && st.cat[i] <= 0) { this.input(p, { k: 'a', d: 1 }); b.rel = rng() < 0.3 ? 0.08 : 0.2 + rng() * 0.7; }
            else if (st.ch[i] >= b.rel && b.rel) {
              let best = null, bd = 99; for (const o of team[1 - p.team]) { const j = o.i, dd = Math.hypot(st.x[j] - st.x[i], st.z[j] - st.z[i]) + rng() * 4 + (st.down[j] > 0 || st.inv[j] > 0.3 ? 6 : 0); if (dd < bd) { bd = dd; best = j; } }
              const a = Math.atan2(st.z[best] - st.z[i], st.x[best] - st.x[i]) + K.gauss(rng) * (0.24 - 0.14 * b.sk); p.an.x = Math.cos(a); p.an.y = -Math.sin(a); this.input(p, { k: 'a', d: 0 }); p.an.b = 0; b.rel = 0; b.w = 0.3 + rng() * 0.9; b.c = 0; return;
            }
          } else b.w = Math.max(b.w, 0.15 + rng() * 0.4);
        }
        p.an.x = x; p.an.y = -z;
      },

      update(dt) {
        st.t += dt; const B = st.b; if (!st.fin && st.t >= SECS - FINAL) { st.fin = true; env.sfx('boost'); env.sfx('horn'); env.pads(); }
        // 火球：先畫落點，再從天上掉下來
        if (fires < FIRE.length && st.t > FIRE[fires] - WARN && !st.mark) { st.mark = { t0: st.t, z: (rng() - 0.5) * 5 }; env.sfx('ready'); }
        if (st.mark && st.t >= FIRE[fires]) { B.push({ id: B.length, s: 0, x: 0, y: BR, z: st.mark.z, vx: 0, vy: 4.2, vz: 0, g: 9, by: -1, tm: -1, tid: 0, fly: 0, wait: 0.1, fire: true, to: -1, pend: 0, pi: -1 }); ev('fire', 0, 0.2, st.mark.z); env.sfx('drum'); st.mark = null; fires++; }
        // 電腦選手分配地上的球：一顆球一個人，從最近的配對開始
        if ((asg -= dt) <= 0) { asg = 0.12; for (const o of bt) o.ball = -1; for (const tm of [0, 1]) { const s = tm ? 1 : -1, L = []; for (const b of B) { if (b.s !== 0 || (b.to >= 0 && b.to !== tm) || b.x * s < -0.25) continue; for (const p of team[tm]) if (st.hold[p.i] < 0 && free(p.i)) L.push([Math.hypot(b.x - st.x[p.i], b.z - st.z[p.i]), p.i, b.id]); } L.sort((a, b) => a[0] - b[0]); const P = new Set(), Q = new Set(); for (const [, i, k] of L) { if (P.has(i) || Q.has(k)) continue; P.add(i); Q.add(k); bt[i].ball = k; } } }

        for (const p of ps) {
          const i = p.i, s = sg(p), was = free(i); st.mT[i] += dt; for (const k of ['cat', 'cd', 'rcd', 'inv', 'stun', 'thr', 'got', 'pick']) st[k][i] = Math.max(0, st[k][i] - dt);
          if (st.down[i] > 0) { st.down[i] = Math.max(0, st.down[i] - dt); if (st.down[i] <= 0) st.inv[i] = safe[p.team]; } const ok = free(i); if (!was && ok) env.pads();
          if (st.hold[i] >= 0) { st.hT[i] += dt; if (st.ch[i] >= 0) { st.ch[i] = Math.min(CHG, st.ch[i] + dt); } if (st.hT[i] > HOLD && ok) { shoot(p, st.ch[i] < TAP); env.fx(p, 'bad', '拿太久了'); } }
          if (st.roll[i] > 0) { st.roll[i] = Math.max(0, st.roll[i] - dt); st.vx[i] = (st.rx[i] * ROLLD) / ROLL; st.vz[i] = (st.rz[i] * ROLLD) / ROLL; }
          else { const ax = ok ? p.an.x : 0, az = ok ? -p.an.y : 0, sp = SPD * (st.ch[i] >= 0 ? SLOW : 1) * (st.cat[i] > 0 ? 0.45 : 1), e = 1 - Math.exp(-dt * (ok ? 13 : 4.5)); st.vx[i] += (ax * sp - st.vx[i]) * e; st.vz[i] += (az * sp - st.vz[i]) * e; }
          st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt;
          if (ok && st.thr[i] <= 0) { const v = Math.hypot(st.vx[i], st.vz[i]); st.h[i] = st.roll[i] > 0 ? st.h[i] : st.ch[i] >= 0 || st.cat[i] > 0 || v < 0.6 ? K.angDamp(st.h[i], -s * 1.57, 9, dt) : K.angDamp(st.h[i], Math.atan2(st.vx[i], st.vz[i]), 14, dt); } // 蓄力、接球、站著的時候面向對面
        }
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { if (st.down[i] > 0 || st.down[j] > 0) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-4) continue; const k = (R * 2 - d) / 2 / d; st.x[i] -= dx * k; st.z[i] -= dz * k; st.x[j] += dx * k; st.z[j] += dz * k; }
        for (const p of ps) { const i = p.i, s = sg(p); st.x[i] = s * K.clamp(st.x[i] * s, MID, HW - R); st.z[i] = K.clamp(st.z[i], -HD + R, HD - R); }

        for (const b of B) {
          if (b.s === 1) { const i = st.hold.indexOf(b.id); if (i < 0) { b.s = 0; b.y = 0.6; continue; } b.x = st.x[i]; b.z = st.z[i]; b.y = 0.9; continue; }
          b.wait = Math.max(0, b.wait - dt);
          if (b.s === 2) {
            if (b.pend > 0) { const q = ps[b.pi]; b.pend -= dt; if (st.inv[b.pi] > 0) b.pend = 0; else if (st.cat[b.pi] > 0 || b.pend <= 0) struck(b, q); continue; }
            const ox = b.x, oz = b.z; b.x += b.vx * dt; b.z += b.vz * dt; b.vy -= b.g * dt; b.y += b.vy * dt; b.fly += Math.hypot(b.vx, b.vz) * dt;
            let who = null, wd = 9; const lx = b.x - ox, lz = b.z - oz, ll = lx * lx + lz * lz || 1e-9; for (const q of team[1 - b.tm]) { const j = q.i; if (st.down[j] > 0 || st.inv[j] > 0) continue; const u = K.sat(((st.x[j] - ox) * lx + (st.z[j] - oz) * lz) / ll); if (Math.hypot(st.x[j] - ox - lx * u, st.z[j] - oz - lz * u) < HR && u < wd) { wd = u; who = q; } }
            if (who) { b.x = ox + lx * wd; b.z = oz + lz * wd; const l = who.bot || st.cat[who.i] > 0 ? 0 : late(who); if (l > 0) { b.pend = l; b.pi = who.i; } else struck(b, who); continue; }
            const wx = Math.abs(b.x) > HW - BR, wz = Math.abs(b.z) > HD - BR; if (wx || wz) { ev('wall', b.x, b.y, b.z); env.sfx('thud'); const kx = b.vx, kz = b.vz; loose(b, 1, 1.6); b.vx = kx * (wx ? -0.36 : 0.45); b.vz = kz * (wz ? -0.4 : 0.4) + (rng() - 0.5) * 2; } else if (b.y < BR) { b.y = BR; ev('land', b.x, 0.05, b.z); env.sfx('soft'); const kx = b.vx, kz = b.vz; loose(b, 1, 2.2); b.vx = kx * 0.5; b.vz = kz * 0.5; }
          } else {
            if (b.to >= 0) { const s = b.to ? 1 : -1, d = s * 1.6 - b.x; if (d * s <= 0) b.to = -1; else { b.vx = s * 5.5; b.vz *= Math.exp(-dt * 2); } }
            b.vy -= b.g * dt; b.y += b.vy * dt; if (b.y < BR) { b.y = BR; b.vy = b.vy < -1.4 ? -b.vy * 0.52 : 0; } const f = Math.exp(-dt * (b.y > BR + 0.02 ? 0.3 : 0.95)); b.vx *= f; b.vz *= f; b.x += b.vx * dt; b.z += b.vz * dt;
          }
          const X = HW - BR, D = HD - BR; if (Math.abs(b.x) > X) { b.x = Math.sign(b.x) * X; b.vx *= -0.5; } if (Math.abs(b.z) > D) { b.z = Math.sign(b.z) * D; b.vz *= -0.5; }
        }
        for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) { const a = B[i], b = B[j]; if (a.s || b.s) continue; const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); if (d >= BR * 2 || d < 1e-4 || Math.abs(a.y - b.y) > BR) continue; const k = (BR * 2 - d) / 2 / d; a.x -= dx * k; a.z -= dz * k; b.x += dx * k; b.z += dz * k; }
        // 撿球：碰到就撿，兩個人同時碰到算比較近的
        for (const b of B) { if (b.s || b.wait > 0 || b.y > 1.1) continue; let who = -1, wd = PICK; for (const p of ps) { const i = p.i; if (st.hold[i] >= 0 || !free(i) || st.roll[i] > 0 || st.cat[i] > 0 || (b.to >= 0 && b.to !== p.team)) continue; const d = Math.hypot(st.x[i] - b.x, st.z[i] - b.z); if (d < wd) { wd = d; who = i; } } if (who >= 0) { take(who, b); st.pick[who] = 0.22; bt[who].w = 0.25 + rng() * 0.7; bt[who].c = 0; env.sfx('soft'); env.pads(); } }
        // 防呆：球全部擠在同一邊太久，或有一隊完全沒球可碰，就讓一顆地上的球自己滾過去
        for (const tm of [0, 1]) {
          const s = tm ? 1 : -1, mine = B.some(b => b.x * s > -0.3 || b.to === tm); dry[tm] = mine ? 0 : dry[tm] + dt; side[tm] = B.every(b => b.x * s < 0) ? side[tm] + dt : 0; log.tm += dt; if (!mine) log.dry += dt;
          if (dry[tm] > DRY || side[tm] > HOARD) { let g = null, gd = 99; for (const b of B) if (!b.s && b.to < 0 && b.x * s < 0 && Math.abs(b.x) < gd) { gd = Math.abs(b.x); g = b; } if (g) { g.to = tm; dry[tm] = side[tm] = 0; ev('send', g.x, 0.1, g.z, -1, tm); env.sfx('soft'); } }
        }
      },
      // 隊伍分數直接用得分，不乘人數比例：球來回一人一次，兩隊丟的次數本來就差不多，乘了反而讓人少的隊穩贏（實測 3 對 2 是 8 勝 49 敗）
      score() { const v = [0, 1].map(t => st.pts[t]); return { team: v, show: v.map(x => String(Math.min(99, Math.round(x)))), unit: '分', eps: 0.5, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '分', statName: '拿下' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { HW, HD, BR, CHG, HOLD, DOWN, ROLL, CATCH } = game, SC = 1.22, TAU = Math.PI * 2, RED = '#e2362a', BLUE = '#2456a6', TC = [RED, BLUE];
    const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), AX = new T.Vector3(), O = new T.Vector3(), V3Y = new T.Vector3(0, 1, 0), junk = [], FL = 0.13, hx = [], hy = [], hz = [];
    const flat = g => g.rotateX(-Math.PI / 2), basic = o => { const m = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o }); junk.push(m); return m; }, mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const inst = (g, m, n, cast = false) => { const e = new T.InstancedMesh(g, m, n); e.frustumCulled = false; e.castShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };

    V.root.position.y = FL; V.root.updateMatrixWorld(true); // 整個球場墊高一點，草才不會從地墊裡穿出來
    // ── 場地：拼接地墊、白線、擋板、兩頭的擋球網 ──
    V.kit(k => {
      const pl = (x, z, a, b, c, y = 0.03) => k.add('paint', flat(new T.PlaneGeometry(a, b)), mx(x, y, z), c);
      k.add('matte', G.box(HW * 2 + 1.7, FL + 0.02, HD * 2 + 1.7, 0.03), mx(0, -FL / 2, 0), '#3f7a68'); for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) { const r = i < 5, o = (i + j) % 2; pl(-HW + 1 + i * 2, -HD + 1 + j * 2, 2, 2, r ? (o ? '#f0a596' : '#ea9787') : o ? '#a9cdec' : '#9ac1e6', 0.022); }
      for (const s of [-1, 1]) { pl(0, s * (HD - 0.05), HW * 2, 0.1, '#ffffff', 0.036); pl(s * (HW - 0.05), 0, 0.1, HD * 2, '#ffffff', 0.036); pl(s * 5, 0, 0.06, HD * 2, '#ffffff', 0.036); } pl(0, 0, 0.16, HD * 2, '#ffffff', 0.038);
      k.add('paint', flat(new T.RingGeometry(1.32, 1.42, 48)), mx(0, 0.038, 0), '#ffffff');
      const board = (x, z, len, ry, h) => k.at(mx(x, 0, z, 0, ry), q => { const n = Math.round(len / 2.5), L = len / n; for (let i = 0; i < n; i++) { const px = -len / 2 + (i + 0.5) * L, wx = x + Math.cos(ry) * px, c = Math.abs(wx) < 0.1 ? '#ffffff' : wx < 0 ? RED : BLUE; q.add('matte', G.box(L - 0.04, h, 0.12, 0.03), mx(px, h / 2, 0), '#fbf8f0', { ao: 0.12 }); q.add('gloss', G.box(L - 0.04, 0.12, 0.17, 0.04), mx(px, h, 0), c); q.add('matte', G.box(0.1, h * 0.8, 0.34, 0.03), mx(px, h * 0.4, -0.16), '#3b4a5c'); } });
      board(0, -HD - 0.2, HW * 2 + 0.6, 0, 0.5); board(0, HD + 0.2, HW * 2 + 0.6, Math.PI, 0.3); board(-HW - 0.2, 0, HD * 2 + 0.2, Math.PI / 2, 0.5); board(HW + 0.2, 0, HD * 2 + 0.2, -Math.PI / 2, 0.5);
      for (const s of [-1, 1]) { const X = s * (HW + 0.42), c = s < 0 ? RED : BLUE; for (let i = 0; i <= 4; i++) { const z = -HD - 0.1 + (i * (HD * 2 + 0.2)) / 4; k.add('metal', G.cyl(0.045, 0.045, 1.9, 8), mx(X, 0.95, z), '#c9d0d8'); k.add('gloss', G.ball(0.08, 10, 8), mx(X, 1.92, z), c); } k.add('gloss', G.cyl(0.05, 0.05, HD * 2 + 0.2, 8), mx(X, 1.82, 0, Math.PI / 2), c); for (let i = 1; i < 34; i++) k.add('matte', G.cyl(0.009, 0.009, 1.3, 4), mx(X, 1.15, -HD - 0.1 + (i * (HD * 2 + 0.2)) / 34), '#f4f1e6'); for (let i = 0; i < 5; i++) k.add('matte', G.cyl(0.009, 0.009, HD * 2 + 0.2, 4), mx(X, 0.62 + i * 0.27, 0, Math.PI / 2), '#f4f1e6'); }
    });
    V.kit(q0 => q0.at(mx(0, -FL, 0), k => {
      // 裁判高椅
      k.at(mx(0, 0, -6.75), q => { for (const [x, z] of [[-0.42, -0.4], [0.42, -0.4], [-0.42, 0.4], [0.42, 0.4]]) q.add('matte', G.cyl(0.05, 0.06, 1.5, 8), mx(x, 0.74, z, z * 0.12, 0, -x * 0.12), '#d9b27c'); for (let i = 0; i < 4; i++) q.add('matte', G.box(0.86, 0.06, 0.08, 0.02), mx(0, 0.28 + i * 0.34, 0.44 - i * 0.015), '#c79a62'); q.add('matte', G.box(0.95, 0.09, 0.9, 0.03), mx(0, 1.46, 0), '#e8c48e'); q.add('matte', G.box(0.95, 0.75, 0.08, 0.03), mx(0, 1.85, -0.4, -0.12), '#e8c48e'); for (const s of [-1, 1]) q.add('gloss', G.box(0.09, 0.07, 0.75, 0.03), mx(s * 0.47, 1.82, 0), '#3b4a5c'); });
      // 備用球籃
      k.at(mx(-5.6, 0, -6.6), q => { for (let i = 0; i < 14; i++) q.add('metal', G.cyl(0.016, 0.016, 0.8, 5), mx(Math.cos((i / 14) * TAU) * 0.62, 0.52, Math.sin((i / 14) * TAU) * 0.62), '#aab4c0'); for (const y of [0.14, 0.5, 0.92]) q.add('metal', G.tor(0.62, 0.03, 6, 28), mx(0, y, 0, Math.PI / 2), '#aab4c0'); [[-0.24, 0.42, 0.2], [0.28, 0.42, 0.14], [0, 0.42, -0.3], [-0.2, 0.84, -0.12], [0.22, 0.86, -0.06], [0.02, 0.88, 0.28]].forEach(([x, y, z], i) => { q.add('gloss', G.ball(0.28, 18, 12), mx(x, y, z), '#d8382b'); q.add('gloss', G.tor(0.278, 0.022, 6, 24), mx(x, y, z, 1.1 + i, i * 0.7), '#fff6e8'); }); });
      // 記分牌架
      k.at(mx(5.6, 0, -6.7), q => { for (const s of [-1, 1]) { q.add('matte', G.cyl(0.05, 0.05, 1.75, 8), mx(s * 0.98, 0.87, 0), '#d9b27c'); q.add('matte', G.box(0.1, 0.1, 0.9, 0.03), mx(s * 0.98, 0.06, 0), '#c79a62'); } q.add('matte', G.box(2.05, 1.1, 0.1, 0.05), mx(0, 1.25, 0), '#17305e'); });
      // 場邊長凳、水壺、角旗
      for (const s of [-1, 1]) { k.at(mx(s * 8.6, 0, -6.5), q => { q.add('matte', G.box(1.9, 0.09, 0.46, 0.03), mx(0, 0.42, 0), '#e8c48e'); for (const x of [-0.75, 0.75]) q.add('matte', G.box(0.1, 0.4, 0.4, 0.03), mx(x, 0.2, 0), '#3b4a5c'); q.add('matte', G.box(0.5, 0.05, 0.36, 0.02), mx(-0.35, 0.49, 0), s < 0 ? RED : '#ffffff'); for (let i = 0; i < 3; i++) { q.add('gloss', G.cyl(0.075, 0.075, 0.26, 12), mx(0.18 + i * 0.22, 0.6, 0.02), ['#58c4dd', '#ff9f43', '#7ed07a'][i]); q.add('gloss', G.cyl(0.045, 0.06, 0.07, 10), mx(0.18 + i * 0.22, 0.76, 0.02), '#ffffff'); } }); }
    }));
    // 地上的大字和記分牌：自己畫的貼圖
    const canvas = (W, H, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'), tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 4; junk.push(tex); const draw = (...a) => { g.clearRect(0, 0, W, H); fn(g, ...a); tex.needsUpdate = true; }; return [tex, draw]; };
    for (const t of [0, 1]) { const [tex, draw] = canvas(256, 256, g => { g.font = '900 220px "YDH"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText(t ? '白' : '紅', 128, 134); }); draw(); const m = V.mesh(flat(new T.PlaneGeometry(4.4, 4.4)), mark({ map: tex, opacity: 0.42, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }), { cast: false }); m.position.set(t ? 7.4 : -7.4, 0.042, 0); m.receiveShadow = false; }
    const [btex, bdraw] = canvas(512, 256, (g, a, b) => { g.fillStyle = RED; g.fillRect(12, 12, 236, 232); g.fillStyle = '#faf7f0'; g.fillRect(264, 12, 236, 232); g.font = '170px "YDH Num",Anton,Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText(a, 130, 136); g.fillStyle = BLUE; g.fillText(b, 382, 136); }); let shown = ''; const plate = V.mesh(new T.PlaneGeometry(1.9, 0.95), basic({ map: btex, transparent: false, depthWrite: true }), { cast: false }); plate.position.set(5.6, 1.25 - FL, -6.64); plate.receiveShadow = false;

    // ── 會動的東西：全部用 InstancedMesh ──
    const ballG = (() => { const g = new T.SphereGeometry(BR, 28, 20).toNonIndexed(), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i += 3) { const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3 / BR, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3 / BR; C.set(Math.abs(y) < 0.15 || Math.abs(x) < 0.12 ? '#fff6e8' : '#e0301f'); for (let j = 0; j < 3; j++) c.set([C.r, C.g, C.b], (i + j) * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; })();
    const tm1 = V.toy({ roughness: 0.34, key: 'ball', rim: 1.4 }), tm2 = V.toy({ vertexColors: false, color: '#ffc21a', roughness: 0.25, emissive: '#ff8a00', emissiveIntensity: 1.5, key: 'fball' }), tm3 = V.toy({ vertexColors: false, color: '#ffd23f', roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.8, key: 'dstar' }); junk.push(tm1, tm2, tm3);
    const balls = inst(ballG, tm1, 10, true), fires = inst(new T.SphereGeometry(BR * 1.12, 20, 14), tm2, 4, true), halo = inst(new T.SphereGeometry(1, 16, 12), basic({ opacity: 0.32, toneMapped: false }), 12), trail = inst(new T.SphereGeometry(BR, 12, 8), basic({ opacity: 0.46 }), 100), stars = inst(new T.OctahedronGeometry(0.13, 0), tm3, 64);
    const foot = inst(flat(new T.RingGeometry(0.5, 0.57, 32)), mark({ opacity: 0.75 }), 16), arc = inst(flat(new T.RingGeometry(0.62, 0.78, 3, 1, 0, (TAU / 12) * 0.78)), mark({ opacity: 0.95, polygonOffsetFactor: -10 }), 16 * 12), rings = inst(flat(new T.RingGeometry(0.86, 1, 36)), mark({ opacity: 0.9, polygonOffsetFactor: -10 }), 24), palm = inst(new T.TorusGeometry(0.42, 0.035, 8, 30), basic({ opacity: 0.85, toneMapped: false }), 16), ALL = [balls, fires, halo, trail, stars, foot, arc, rings, palm];

    const A = ps.map(p => V.actor(p)), ref = V.npc(1), ph = ps.map(() => 0), joy = ps.map(() => 0), wasR = ps.map(() => false), bq = Array.from({ length: 12 }, () => new T.Quaternion()); for (const a of A) { a.g.scale.setScalar(SC); a.mat.emissive.set('#ffffff'); a.mat.emissiveIntensity = 0; } ref.g.scale.setScalar(1.1);
    let seen = -1, clock = 0, wasFin = false, cx = 0, half = HW, flag = 0, fs = 0; V.light(0, -0.5, HW + 3.5); bdraw('00', '00');
    const spot = p => { const j = team[p.team].indexOf(p), n = team[p.team].length, k = Math.ceil(n / Math.ceil(n / 4)), r = Math.floor(j / k), m = Math.min(k, n - r * k); return [(p.team ? 1 : -1) * (n === 1 ? 1.7 : 1.15 + (j % k) * Math.min(1.45, 4.9 / Math.max(1, m - 1))) + (p.team ? 1 : -1) * r * 0.72, 2.3 - r * 1.7]; }; // 結果畫面站的位置
    const near = { x: 0, y: 0, z: 0 }, loc = (i, st, x, y, z, h) => { const c = Math.cos(h), s = Math.sin(h); near.x = st.x[i] + (x * c + z * s) * SC; near.y = y * SC; near.z = st.z[i] + (-x * s + z * c) * SC; return near; };

    // 白隊用左手丟（左右鏡射）：拿球的手永遠在靠鏡頭這一邊，球才不會被自己的頭擋住
    const flip = a => { const t = a.Tg; for (const [x, y] of [[9, 18], [12, 21], [15, 24], [27, 36], [30, 39], [33, 42]]) for (let k = 0; k < 3; k++) { const c = k ? -1 : 1, q = t[x + k]; t[x + k] = t[y + k] * c; t[y + k] = q * c; } for (const k of [4, 5, 7, 8]) t[k] *= -1; return a; };
    const fxs = (e, st) => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, e.y, e.z, w), c = e.tm < 0 ? '#ffffff' : e.tm ? '#8fc1ff' : '#ff8375';
      if (e.k === 'throw') { V.fx.dust(q.x, 0.2, q.z, 3 + Math.round(e.o * 5)); if (e.o > 0.75) V.fx.ring(q.x, q.z, '#ffd23f', 1.1, 0.19, 0.35); }
      else if (e.k === 'hit') { V.fx.pop(q.x, q.y, q.z, '#ffffff', 10, { v: 4.6, s: 0.075 }); V.fx.pop(q.x, q.y, q.z, e.o > 1 ? '#ffb020' : c, 16, { v: 3.6, s: 0.07 }); V.fx.ring(q.x, q.z, c, 1.7, 0.20, 0.4); V.fx.dust(q.x, 0.22, q.z, 9, { v: 2 }); V.dir.shake(0.16 + 0.12 * e.o); joy[e.j] = 0.7; flag = e.tm ? 1 : -1; fs = 0.9; }
      else if (e.k === 'catch') { for (const [col, n] of [['#ffd23f', 18], ['#ffffff', 12], ['#7bdcff', 12], ['#ff8ab3', 10]]) V.fx.pop(q.x, q.y + 0.4, q.z, col, n, { v: 5.4, up: 2.6, s: 0.085 }); V.fx.confetti(q.x, q.y + 1, q.z, 34, 1.6, { up: 3.2 }); V.fx.ring(q.x, q.z, '#ffd23f', 2.6, 0.20, 0.6); V.fx.ring(q.x, q.z, '#ffffff', 1.7, 0.21, 0.45); V.dir.shake(0.4); V.stage.flash(0.09, [1, 0.96, 0.8]); flag = e.tm ? 1 : -1; fs = 1.4; }
      else if (e.k === 'block') { V.fx.pop(q.x, q.y, q.z, '#bfe9ff', 12, { v: 3.4 }); V.dir.shake(0.1); } else if (e.k === 'roll') V.fx.dust(q.x, 0.2, q.z, 7, { v: 1.8 }); else if (e.k === 'wall') { V.fx.dust(q.x, q.y, q.z, 4, { c: '#ffffff' }); V.dir.shake(0.05); } else if (e.k === 'land') V.fx.dust(q.x, 0.2, q.z, 4);
      else if (e.k === 'fire') { V.fx.pop(q.x, 0.4, q.z, '#ffb020', 26, { v: 4.4, up: 3, s: 0.09 }); V.fx.ring(q.x, q.z, '#ffb020', 2.4, 0.20, 0.6); V.fx.dust(q.x, 0.22, q.z, 12, { v: 2.4 }); V.dir.shake(0.35); V.stage.flash(0.09, [1, 0.85, 0.5]); } else if (e.k === 'send') V.fx.ring(q.x, q.z, c, 0.9, 0.20, 0.4);
    };

    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res; clock += dt; for (const m of ALL) m.count = 0; Q.identity();
        if (dt && live) { for (const e of st.ev) if (e.id > seen) { seen = e.id; fxs(e, st); } if (st.fin && !wasFin) { V.stage.flash(0.4, [1, 0.93, 0.6]); V.dir.shake(0.3); const q = V.w(0, 4.5, -3, w); V.fx.confetti(q.x, q.y, q.z, 130, 18, { up: 1 }); } wasFin = st.fin; }

        let lo = 99, hi = -99, wide = 0;
        ps.forEach((p, i) => {
          const a = A[i], sp = live ? Math.hypot(st.vx[i], st.vz[i]) : 0, own = st.hold[i], has = live && own >= 0, ch = live ? st.ch[i] : -1, down = live && st.down[i] > 0, s = p.team ? 1 : -1; let lie = 0, h = st.h[i], face = V.FACE.idle, hold = 0, y = 0; a.update(dt); ph[i] += sp * dt * 3.3; joy[i] = Math.max(0, joy[i] - dt);
          if (res) { const [x, z] = spot(p), win = info.win < 0 || info.win === p.team; a.at(x, 0.02, z, 0); a.mat.emissiveIntensity = 0; win ? a.cheer() : a.slump(); a.face = win ? V.FACE.happy : V.FACE.sad; a.apply(dt); return; }
          lo = Math.min(lo, st.x[i]); hi = Math.max(hi, st.x[i]);
          const roll = live && st.roll[i] > 0;
          if (down) { // 被打中：往後飛、倒地、最後 0.3 秒爬起來
            const u = DOWN - st.down[i], k = st.down[i] < 0.3 ? st.down[i] / 0.3 : U.sat(u / 0.16); y = u < 0.36 ? Math.sin((u / 0.36) * Math.PI) * 0.55 : 0; a.fall(k, -1).r(0, 0.41 * k, 0, 0.1 * k); a.kk = 34; lie = k; /* 躺平：頭和屁股剛好貼著地 */ face = u < 0.2 ? V.FACE.shock : V.FACE.dizzy;
          } else if (roll) { // 翻滾：縮成一團往前轉一整圈
            a.z().j(9, -1.9, 0, 0.1).j(12, -1.9, 0, -0.1).j(10, 2.1).j(13, 2.1).j(1, 0.55).j(2, 0.45).j(3, -1.2, 0, -0.1).j(6, -1.2, 0, 0.1).j(4, -1.2).j(7, -1.2); a.kk = 60; face = V.FACE.effort;
          } else if (live && st.stun[i] > 0) { a.shock().j(1, 0, 0, Math.sin(clock * 7) * 0.16).j(2, 0, 0, Math.sin(clock * 7 + 1) * 0.2); face = V.FACE.dizzy; }
          else if (live && st.cat[i] > 0) { a.z().r(0, -0.1, 0).j(9, -0.55, 0, 0.18).j(12, -0.55, 0, -0.18).j(10, 0.85).j(13, 0.85).j(11, -0.3).j(14, -0.3).j(1, 0.2).j(2, -0.16).j(3, -1.42, 0, -0.08).j(6, -1.42, 0, 0.08).j(4, -0.2).j(7, -0.2); a.kk = 55; face = V.FACE.focus; hold = has ? 3 : 0; }
          else if (live && st.thr[i] > 0) { a.toss(1 - st.thr[i] / 0.34).j(1, 0.12 + st.pw[i] * 0.3); if (s > 0) flip(a); face = V.FACE.effort; }
          else if (ch >= 0) { const c = U.sat(ch / CHG); (sp > 0.5 ? a.run(ph[i], 0.45, 0) : a.idle(0.2)).j(1, -0.12 - 0.2 * c, -0.35 - 0.35 * c).j(2, 0.05, 0.3 + 0.3 * c).r(c > 0.99 ? Math.sin(clock * 60) * 0.012 : 0, 0, 0, -0.1 * c); a.Tg[9] = -1.35; a.Tg[11] = 0.1; a.kk = 30; if (s > 0) flip(a); face = V.FACE.effort; hold = 2; }
          else if (live && st.got[i] > 0) { a.cheer(9); face = V.FACE.happy; hold = 2; }
          else if (sp > 0.5) { a.run(ph[i], U.sat(sp / 4.5) * 0.75 + 0.2, 0.2); face = joy[i] > 0 ? V.FACE.happy : has ? V.FACE.focus : V.FACE.effort; hold = 1; }
          else if (joy[i] > 0) { a.cheer(8); face = V.FACE.happy; hold = 1; } else { a.idle(live ? 0.4 : 1); if (live) a.r(0, -0.05).j(9, -0.3, 0, 0.1).j(12, -0.3, 0, -0.1).j(10, 0.5).j(13, 0.5).j(11, -0.2).j(14, -0.2); face = live ? V.FACE.focus : V.FACE.idle; hold = 1; }
          if (live && st.pick[i] > 0 && hold === 1) a.j(1, Math.sin((st.pick[i] / 0.22) * Math.PI) * 0.9).r(0, -0.1 * Math.sin((st.pick[i] / 0.22) * Math.PI)); // 彎腰撿球
          a.at(U.clamp(st.x[i] + Math.sin(h) * 0.8 * lie, -HW + 0.9, HW - 0.9), y + 0.02, U.clamp(st.z[i] + Math.cos(h) * 0.8 * lie, -HD + 0.5, HD - 0.5), h); a.face = face; if (wasR[i] && !roll) a.P[48] = 0; a.apply(dt);
          if (roll) { const u = 1 - st.roll[i] / ROLL, r = u * TAU, c = 0.42; a.root.rotation.set(r, 0, 0); a.root.position.set(0, c - c * Math.cos(r) + 0.02, -c * Math.sin(r)); a.P[48] = 0; } wasR[i] = roll;
          a.mat.emissiveIntensity = live && !down && st.inv[i] > 0 && !roll && Math.sin(clock * 30) > 0 ? 0.26 : 0; // 站起來那一下無敵：全身閃白光

          put(foot, st.x[i], 0.05, st.z[i], down ? 0.8 : 1, TC[p.team]);
          if (live && ch >= 0) { const n = Math.ceil(U.sat(ch / CHG) * 12), full = ch >= CHG; for (let k = 0; k < Math.max(1, n); k++) { Q.setFromAxisAngle(V3Y, (k / 12) * TAU + Math.PI / 2); put(arc, st.x[i], 0.06, st.z[i], full ? 1.1 + Math.sin(clock * 24) * 0.06 : 1, full ? '#ffffff' : '#ffd23f'); } Q.identity(); }
          else if (has && st.hT[i] > HOLD - 2.5) { const n = Math.ceil(((HOLD - st.hT[i]) / 2.5) * 12), on = Math.sin(clock * 16) > -0.3; for (let k = 0; k < n; k++) { Q.setFromAxisAngle(V3Y, (k / 12) * TAU + Math.PI / 2); put(arc, st.x[i], 0.06, st.z[i], 1, on ? '#ff3b22' : '#ffd0c4'); } Q.identity(); } // 拿太久：紅圈倒數
          if (live && st.cat[i] > 0) { const k = 1 - st.cat[i] / CATCH; loc(i, st, 0, 0.78, 0.5, h); Q.setFromAxisAngle(V3Y, h); put(palm, near.x, near.y, near.z, 0.7 + 0.45 * U.easeOut(k * 2), has ? '#ffffff' : '#7bdcff'); Q.identity(); }
          if (live && (down || st.stun[i] > 0)) for (let k = 0; k < 3; k++) { const g = clock * 5 + (k / 3) * TAU, back = down ? U.sat((DOWN - st.down[i]) / 0.2) * (st.down[i] < 0.3 ? st.down[i] / 0.3 : 1) : 0; Q.setFromEuler(E.set(0, g * 2, 0)); put(stars, a.g.position.x - Math.sin(h) * 1.4 * back + Math.cos(g) * 0.42, U.lerp(2.05, 1.0, back) + Math.sin(g * 2) * 0.05, a.g.position.z - Math.cos(h) * 1.4 * back + Math.sin(g) * 0.42, 1); Q.identity(); }
          if (has) { // 球握在手上：跑步夾在身側、蓄力往後拉、擋球抱在胸前
            const b = st.b[own], c = U.sat(ch / CHG); if (hold === 3) loc(i, st, 0, 0.74, 0.46, h); else if (hold === 2 && ch >= 0) loc(i, st, s * (0.42 + 0.04 * c), 1.0 + 0.16 * c, 0.06 - 0.38 * c, h); else if (hold === 2) loc(i, st, s * 0.5, 1.22, 0.1, h); else loc(i, st, s * 0.3, 0.6 + Math.abs(Math.cos(ph[i])) * 0.05 * U.sat(sp) - 0.2 * U.sat(st.pick[i] * 6), 0.26, h);
            hx[own] = near.x; hy[own] = near.y; hz[own] = near.z; a.g.updateMatrixWorld(true); const g = V.w(near.x, near.y, near.z, O); a.bones[hold === 3 || s > 0 ? 3 : 6].getWorldPosition(w).sub(g).normalize(); if (hold === 3) { for (const q of [1, -1]) a.grab(q, w.set(g.x + Math.cos(h) * q * BR * 0.9, g.y - 0.02, g.z - Math.sin(h) * q * BR * 0.9)); } else a.grab(s, w.multiplyScalar(BR * 0.9).add(g));
          }
        });

        // ── 球 ──
        if (!res) st.b.forEach((b, i) => {
          let x = b.x, y = b.y, z = b.z; const sp = Math.hypot(b.vx, b.vz), q = bq[i]; if (b.s === 1 && live && hx[i] != null) { x = hx[i]; y = hy[i]; z = hz[i]; } else if (dt && sp > 0.05) { AX.set(b.vz / sp, 0, -b.vx / sp); q.premultiply(Q2.setFromAxisAngle(AX, (b.s === 2 ? 16 : sp / BR) * dt)); }
          Q.copy(q); put(b.fire ? fires : balls, x, y + 0.02, z, 1); Q.identity(); if (y < 0.5) wide = Math.max(wide, Math.abs(x - cx));
          if (b.fire) { put(halo, x, y, z, BR * (1.5 + Math.sin(clock * 17) * 0.12), '#ffb020'); if (dt && live) { const g = V.w(x, y, z, w); V.fx.pop(g.x, g.y, g.z, clock % 0.2 < 0.1 ? '#ffd23f' : '#ff7a1a', 1, { v: 1.2, up: 1.6, g: -1.5, s: 0.07 }); } }
          if (b.s === 2) { const c = b.fire ? '#ffb020' : b.tm ? '#5f9df0' : '#ff5a3d'; for (let k = 1; k <= 9; k++) { const d = k * 0.017; if (d * sp > b.fly) break; put(trail, x - b.vx * d, y - b.vy * d, z - b.vz * d, 1.04 - k * 0.085, c); } }
          else if (live && b.s === 0 && b.to >= 0) put(rings, x, 0.06, z, 0.5 + Math.sin(clock * 12) * 0.07, TC[b.to]); // 自己滾去對面的球：腳下有那一隊顏色的圈
        });
        if (live && st.mark) { const u = U.sat((st.t - st.mark.t0) / 1.5), y = 13 * (1 - u) ** 1.4 + BR, z = st.mark.z; put(rings, 0, 0.06, z, 0.75, '#ffb020'); put(rings, 0, 0.062, z, 0.75 + 2.2 * (1 - u), '#ff7a1a'); put(rings, 0, 0.064, z, 0.3, '#ffffff'); put(fires, 0, y, z, 1.15); put(halo, 0, y, z, BR * 1.8, '#ffb020'); if (dt) { const g = V.w(0, y + 0.3, z, w); V.fx.pop(g.x, g.y, g.z, '#ff9a2e', 2, { v: 0.8, up: 2.4, g: -1, s: 0.09 }); } } // 火球預告：落點圈往內縮，縮到底球就到
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }

        // 裁判坐高椅上看球，得分舉那一隊的手；記分牌架跟著翻
        fs = Math.max(0, fs - dt); let bx = 0; for (const b of st.b) if (b.s === 2) bx = b.x; ref.update(dt); ref.at(0, 1.33 - FL, -6.75, 0); ref.idle(0.2).r(0, -0.16, 0.06).j(9, -1.5, 0, 0.12).j(12, -1.5, 0, -0.12).j(10, 1.5).j(13, 1.5).j(1, 0.1, U.clamp(bx * 0.05, -0.4, 0.4)).j(2, 0.12, U.clamp(bx * 0.09, -0.7, 0.7)); if (fs > 0) { ref.kk = 24; const o = flag > 0 ? 9 : 18; ref.Tg[o] = -0.2; ref.Tg[o + 2] = flag * 2.7; ref.Tg[o + 3] = -0.1; } ref.face = fs > 0 || res ? V.FACE.happy : V.FACE.focus; ref.apply(dt);
        const H = game.hud(), k = [H.a, H.b].map(n => String(n).padStart(2, '0')); if (k.join() !== shown) { shown = k.join(); bdraw(k[0], k[1]); }
        // 鏡頭：人少的時候靠近一點，框住所有人和球；人多就是全場
        if (live) { const X = Math.max(Math.abs(lo), Math.abs(hi), 5.6), t = N > 6 ? HW : U.clamp(Math.max(X + 0.7, wide), 7.4, HW); half = U.damp(half, t, 0.9, dt); } else half = N > 6 ? HW : 8.6; cx = 0;
        V.world.excite = rest ? 0.12 : res ? 0.9 : st.fin ? 0.95 : fs > 0.9 ? 1 : 0.5;
      },
      cam(st, mode) {
        const n = Math.max(team[0].length, team[1].length); if (mode === 'result') { const d = n > 4 ? 13.6 : n > 1 ? 12.4 : 8.6; V.lens(d, 14, 0.2); return V.shot([0, n > 4 ? 5 : 2.6 + d * 0.09, 2 + d], [0, 1.1, 1.4], 40); }
        const d = half / 0.5436 + 4.1, e = mode === 'play' ? 0.74 : 0.6; V.lens(d, 26, 0.06); return V.shot([0, d * Math.sin(e), 0.4 + d * Math.cos(e)], [0, 0.3, 0.2], 34);
      }, names: true, end() { for (const j of junk) j.dispose(); },
    };
  },
};
