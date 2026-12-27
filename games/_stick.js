// 搖桿項目的範本（不在節目單裡，給做新遊戲的人抄）：搶星星。左手推搖桿跑去撿星星，A 衝刺，B 把旁邊的人撞開。
// 搖桿項目跟體感項目只差四件事：
//   1. mode: 'stick'，btn: ['A 鍵的字', 'B 鍵的字']（各一到兩個字）。手機會自動變成橫拿：左邊搖桿、右邊兩顆鍵（黃色大顆是 A，深藍小顆是 B）。
//   2. 每一格在 update() 裡直接讀 p.an：x 右正、y 上正（-1～1，死區已經去掉），b 是「現在按著」的鍵（1＝A、2＝B，可以同時）。
//      按下的那一瞬間另外會進 input(p, { k: 'a'|'b', d: 1 })，放開是 d: 0。瞬間動作（跳、丟、衝刺）用 input，按住的動作（煞車、蓄力）讀 p.an.b。
//   3. 搖桿是「畫面方向」：往右推＝往畫面右邊走，往上推＝往畫面遠處走。鏡頭朝 -Z 看的時候，世界方向就是 (x, -y)。
//      所以鏡頭只能平移、拉遠拉近，不能繞著場地轉，不然方向會亂掉。
//   4. 電腦選手：bot() 裡把想推的方向寫進自己的 p.an，要按鍵就呼叫 this.input(p, { k: 'a', d: 1 })。跟真人走同一條路，規則只寫一份。
const SECS = 30, HW = 8, HD = 4.6, SPD = 4.4, R = 0.42;
export default {
  id: '_stick', name: '搶星星', tag: '搖桿範本', mode: 'stick', btn: ['衝', '撞'], secs: SECS, time: 'afternoon', at: '18:00', place: { x: 0, z: 1, ry: 0 }, replay: false, lift: -0.06,
  how: '左手推搖桿跑去撿星星。黃鍵衝刺，藍鍵把旁邊的人撞開',

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = () => ps.map(() => 0), bt = ps.map(() => ({ c: rng() * 0.3, tx: 0, tz: 0 })); let id = 0, acc = 2;
    const st = { t: 0, pts: [0, 0], x: ps.map(p => (p.team ? 1 : -1) * (2.2 + (team[p.team].indexOf(p) % 4) * 1.35)), z: ps.map(p => ((team[p.team].indexOf(p) >> 2) - 0.5) * 2 + ((team[p.team].indexOf(p) % 2) - 0.5) * 1.2), vx: Z(), vz: Z(), h: ps.map(p => (p.team ? -1 : 1) * 1.57), dash: Z(), cd: Z(), hit: Z(), stun: Z(), got: Z(), stars: [] }, cnt = Z();
    return {
      st, get over() { return false; },
      hud: () => ({ a: Math.round((st.pts[0] * KN) / n[0]), b: Math.round((st.pts[1] * KN) / n[1]), unit: '顆' }),
      pad: p => (st.stun[p.i] > 0 ? { mode: 'stick', big: '暈', tone: 'stop', hint: '被撞到了，等一下' } : { mode: 'stick', big: '搶', tone: 'go', hint: '推搖桿去撿星星' }),
      input(p, ev) { // 按下的那一瞬間
        const i = p.i; if (!ev.d || st.stun[i] > 0) return;
        if (ev.k === 'a' && st.cd[i] <= 0) { st.dash[i] = 0.22; st.cd[i] = 1.1; env.sfx('whoosh'); }
        if (ev.k === 'b' && st.hit[i] <= 0) { st.hit[i] = 0.9; let any = false; for (const q of ps) { if (q.team === p.team || st.stun[q.i] > 0) continue; const dx = st.x[q.i] - st.x[i], dz = st.z[q.i] - st.z[i], d = Math.hypot(dx, dz); if (d > 1.15) continue; any = true; st.stun[q.i] = 0.9; st.vx[q.i] = (dx / (d || 1)) * 7; st.vz[q.i] = (dz / (d || 1)) * 7; env.fx(q, 'bad', '被撞！'); env.pop(q, '暈', 'bad'); } env.sfx(any ? 'thud' : 'soft'); if (any) env.pads(); }
      },
      bot(p, dt) { // 電腦：找最近的星星跑過去，偶爾衝刺，敵人靠太近就撞
        const i = p.i, b = bt[i]; if ((b.c -= dt) <= 0) { b.c = 0.18 + rng() * 0.2; let best = 9e9; b.tx = (rng() - 0.5) * HW; b.tz = (rng() - 0.5) * HD; for (const s of st.stars) { if (s.by >= 0) continue; const d = Math.hypot(s.x - st.x[i], s.z - st.z[i]) + rng() * 1.5; if (d < best) { best = d; b.tx = s.x; b.tz = s.z; } } if (best > 3 && best < 9 && rng() < 0.25) this.input(p, { k: 'a', d: 1 }); for (const q of ps) if (q.team !== p.team && Math.hypot(st.x[q.i] - st.x[i], st.z[q.i] - st.z[i]) < 1 && rng() < 0.3) this.input(p, { k: 'b', d: 1 }); }
        const dx = b.tx - st.x[i], dz = b.tz - st.z[i], d = Math.hypot(dx, dz) || 1, k = Math.min(1, d * 2); p.an.x = (dx / d) * k; p.an.y = (-dz / d) * k; // 畫面往上＝世界 -Z
      },
      update(dt) {
        st.t += dt; acc += dt * (0.5 + ps.length * 0.22); while (acc >= 1 && st.stars.filter(s => s.by < 0).length < 4 + ps.length) { acc--; st.stars.push({ id: ++id, x: (rng() - 0.5) * 2 * (HW - 0.7), z: (rng() - 0.5) * 2 * (HD - 0.6), t0: st.t, by: -1, t1: 0 }); }
        for (const p of ps) {
          const i = p.i, was = st.stun[i] > 0; for (const k of ['dash', 'cd', 'hit', 'stun', 'got']) st[k][i] = Math.max(0, st[k][i] - dt); if (was && st.stun[i] <= 0) env.pads();
          const ok = st.stun[i] <= 0, ax = ok ? p.an.x : 0, az = ok ? -p.an.y : 0, sp = SPD * (st.dash[i] > 0 ? 2.3 : 1), e = 1 - Math.exp(-dt * (ok ? 12 : 3)); st.vx[i] += (ax * sp - st.vx[i]) * e; st.vz[i] += (az * sp - st.vz[i]) * e;
          st.x[i] = K.clamp(st.x[i] + st.vx[i] * dt, -HW + R, HW - R); st.z[i] = K.clamp(st.z[i] + st.vz[i] * dt, -HD + R, HD - R); if (Math.hypot(st.vx[i], st.vz[i]) > 0.6) st.h[i] = K.angDamp(st.h[i], Math.atan2(st.vx[i], st.vz[i]), 14, dt);
        }
        for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) { const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-4) continue; const k = (R * 2 - d) / 2 / d; st.x[i] -= dx * k; st.z[i] -= dz * k; st.x[j] += dx * k; st.z[j] += dz * k; } // 人跟人不會重疊
        for (const s of st.stars) { if (s.by >= 0) continue; for (const p of ps) { const i = p.i; if (st.stun[i] > 0 || Math.hypot(st.x[i] - s.x, st.z[i] - s.z) > 0.75) continue; s.by = i; s.t1 = st.t; st.pts[p.team]++; cnt[i]++; st.got[i] = 0.3; env.sfx('ding'); env.pop(p, '+1', 'good'); env.note(p, 'star'); break; } }
        if (st.stars.length > 60) st.stars = st.stars.filter(s => s.by < 0 || st.t - s.t1 < 1);
      },
      score() { const v = [0, 1].map(t => (st.pts[t] * KN) / n[t]); return { team: v, show: v.map(x => String(Math.round(x))), unit: '顆', eps: 0.5, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '顆', statName: '撿到' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps } = env, v = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), A = ps.map(p => V.actor(p)), ph = ps.map(() => 0), seen = new Set();
    V.kit(k => { const ln = (w, d, x, z) => k.add('paint', new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mx(x, 0.02, z), '#ffffff'); ln(HW * 2, 0.09, 0, -HD); ln(HW * 2, 0.09, 0, HD); ln(0.09, HD * 2, -HW, 0); ln(0.09, HD * 2, HW, 0); ln(0.09, HD * 2, 0, 0); for (const [x, z] of [[-HW, -HD], [HW, -HD], [-HW, HD], [HW, HD]]) k.add('gloss', G.cone(0.2, 0.5, 14), mx(x, 0.25, z), '#ff8a3d'); });
    const sg = new T.OctahedronGeometry(0.26, 0), stars = new T.InstancedMesh(sg, V.toy({ vertexColors: false, color: '#ffd23f', roughness: 0.25, emissive: '#b07a00', emissiveIntensity: 0.7, flatShading: true, key: 'star' }), 64); stars.castShadow = true; stars.frustumCulled = false; stars.count = 0; V.add(stars); V.light(0, 0, HW + 3);
    return {
      update(st, dt, mode, info = {}) {
        const res = mode === 'result', live = mode === 'play' || mode === 'replay';
        ps.forEach((p, i) => {
          const a = A[i], sp = live ? Math.hypot(st.vx[i], st.vz[i]) : 0; a.update(dt); ph[i] += sp * dt * 3.6; a.at(st.x[i], 0, st.z[i], res ? 0 : st.h[i]);
          if (res) { const w = info.win < 0 || info.win === p.team; w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; }
          else if (live && st.stun[i] > 0) { a.shock(); a.face = V.FACE.dizzy; } else if (sp > 0.5) { a.run(ph[i], U.sat(sp / SPD) * 0.8 + 0.15, st.dash[i] > 0 ? 0.5 : 0.2); a.face = V.FACE.effort; } else { a.idle(); a.face = V.FACE.idle; }
          a.apply(dt); if (dt && live && st.dash[i] > 0.15) { const q = V.w(st.x[i], 0.1, st.z[i]); V.fx.dust(q.x, q.y, q.z, 2); }
        });
        let n = 0; if (!res) for (const s of st.stars) { const u = s.by >= 0 ? (st.t - s.t1) / 0.25 : 0; if (u >= 1 || n >= 64) continue; const k = U.back(U.sat((st.t - s.t0) / 0.3)) * (1 - u); S.setScalar(k); Q.setFromEuler(E.set(0, st.t * 3 + s.id, 0)); stars.setMatrixAt(n++, M.compose(v.set(s.x, 0.55 + Math.sin(st.t * 4 + s.id) * 0.08 + u * 1.2, s.z), Q, S)); if (dt && live && s.by >= 0 && !seen.has(s.id)) { seen.add(s.id); const q = V.w(s.x, 0.7, s.z); V.fx.pop(q.x, q.y, q.z, '#ffd23f', 10); } }
        stars.count = n; stars.instanceMatrix.needsUpdate = true; V.world.excite = res ? 0.9 : live ? 0.45 : 0.15;
      },
      cam(st, mode) { V.lens(15, 16, 0.25); if (mode === 'title' || mode === 'try') return V.shot([0, 5.5, 13.5], [0, 0.6, 0], 40); if (mode === 'result') return V.shot([0, 3.2, 12], [0, 1, 0], 40); return V.shot([0, 10.5, 11.5], [0, 0, 0.6], 40); }, names: true, // 鏡頭固定朝 -Z：搖桿往上推＝往遠處（-Z）跑
    };
  },
};
