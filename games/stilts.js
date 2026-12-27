// 踩高蹺：手機左右輪流傾斜，一邊一步往前走。節奏穩就走得快；太急會晃，晃過頭就摔。
// 街機邏輯：左右交替輸入，加上「貪快就摔」的風險報酬。每個人各走各的，隊伍分數＝全隊平均。
const STEP = 1 / 58, TH = 0.3;
export default {
  id: 'stilts', name: '踩高蹺', tag: '左右左右別太急', mode: 'tilt', secs: 45, time: 'noon', at: '10:20', place: { x: 6, z: 0, ry: Math.PI / 2 }, liftIn: 0.0,
  how: '手機左右輪流傾斜，一邊走一步。太急會摔倒',
  awards: [['高蹺達人獎', 'stride', 40, n => `踩高蹺走了 ${n} 步`], ['屁股開花獎', 'tumble', 3, n => `踩高蹺摔了 ${n} 次`]],

  make(env) {
    const { ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), Z = () => ps.map(() => 0);
    const st = { t: 0, end: 0, rank: 0, d: Z(), x: Z(), side: Z(), lt: ps.map(() => 9), wob: Z(), down: Z(), done: Z(), ph: Z() }, bt = ps.map(() => ({ T: 0.33 + rng() * 0.17, c: rng() * 0.5, s: 1, rush: 0 }));
    const val = i => (st.done[i] ? 1 + 0.5 * 0.6 ** (st.done[i] - 1) : st.d[i]), pct = t => Math.min(99, Math.floor((team[t].reduce((s, p) => s + Math.min(1, st.d[p.i]), 0) / n[t]) * 100));
    const step = (p, s) => {
      const i = p.i, gap = st.lt[i]; let k = 1; // 兩步之間隔多久，決定這一步跨多大、會不會晃
      if (gap < 0.17) { k = 0.35; st.wob[i] += 0.5; } else if (gap < 0.24) { k = 0.75; st.wob[i] += 0.24; } else if (gap <= 0.6) st.wob[i] = Math.max(0, st.wob[i] - 0.05); else k = gap <= 1 ? 0.85 : 0.7;
      st.side[i] = s; st.lt[i] = 0; st.ph[i] += Math.PI; st.d[i] += STEP * k; env.note(p, 'stride');
      if (st.wob[i] >= 1) { st.down[i] = 1.6; st.wob[i] = 0.25; st.side[i] = 0; env.sfx('thud'); env.fx(p, 'bad', '摔倒了！'); env.pop(p, '摔！', 'bad'); env.note(p, 'tumble'); env.pads(); }
      else if (st.d[i] >= 1) { st.d[i] = 1; st.done[i] = ++st.rank; env.sfx('good'); env.fx(p, 'good', st.rank === 1 ? '第一個到！' : '到了！'); env.pop(p, `第 ${st.rank} 名`, 'good'); env.pads(); }
    };
    return {
      st, get over() { return st.end > 0 && st.t >= st.end; }, hud: () => ({ a: pct(0), b: pct(1), unit: '%' }),
      pad(p) { const i = p.i; return st.done[i] ? { mode: 'idle', big: '到', tone: 'win', hint: `第 ${st.done[i]} 個到！幫隊友加油` } : st.down[i] > 0 ? { mode: 'idle', big: '摔', tone: 'stop', hint: '摔倒了，正在爬起來' } : st.wob[i] > 0.55 ? { mode: 'tilt', big: '慢', tone: 'stop', hint: '太急了，慢一點！' } : { mode: 'tilt', big: '走', tone: 'go', hint: '左、右、左、右，一邊一步' }; },
      input() {},
      analog(p, a) { const i = p.i; st.x[i] = a.x; if (st.done[i] || st.down[i] > 0) return; if (a.x > TH && st.side[i] !== 1) step(p, 1); else if (a.x < -TH && st.side[i] !== -1) step(p, -1); },
      bot(p, dt) { const i = p.i, b = bt[i]; if (st.done[i] || st.down[i] > 0) return; if ((b.c -= dt) > 0) return; if (b.rush > 0) b.rush--; else if (rng() < 0.035) b.rush = 3; b.c = b.T * (0.8 + rng() * 0.4) * (b.rush ? 0.42 : 1); b.s = -b.s; this.analog(p, { x: 0.62 * b.s, n: 0 }); }, // 偶爾會貪快連踩三步
      update(dt) {
        st.t += dt; let w = false;
        for (let i = 0; i < ps.length; i++) { st.lt[i] += dt; if (st.down[i] > 0) { if ((st.down[i] -= dt) <= 0) w = true; continue; } const hot = st.wob[i] > 0.55; st.wob[i] = Math.max(0, st.wob[i] - dt * 0.3 + (Math.abs(st.x[i]) > 0.9 ? dt * 0.55 : 0)); if (hot !== st.wob[i] > 0.55) w = true; }
        if (w) env.pads(); if (!st.end && st.done.every(Boolean)) st.end = st.t + 1.2;
      },
      score() { const s = [0, 0], stat = new Map(); ps.forEach((p, i) => { stat.set(p, Math.round(val(i) * 100)); s[p.team] += val(i); }); const v = [0, 1].map(t => (s[t] / n[t]) * 100); return { team: v, show: v.map(x => String(Math.round(x))), unit: '分', eps: 0.5, stat, statUnit: '分', statName: '拿下' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, H = 0.55, sp = U.clamp(9.6 / N, 0.8, 1.3), Z0 = -8.6, Z1 = 2.6, edge = Math.max(3.2, (N * sp) / 2), w = Math.max(0, edge - 4.2), order = [...team[0], ...team[1]], X = p => (order.indexOf(p) - (N - 1) / 2) * sp, v = new T.Vector3();
    V.kit(k => { const W = N * sp + 0.8; for (const [z, c, d] of [[Z0, '#ffffff', 0.14], [Z1, '#ffd23f', 0.3]]) k.add('paint', new T.PlaneGeometry(W, d).rotateX(-Math.PI / 2), mx(0, 0.022, z), c); for (let i = 0; i <= N; i++) k.add('paint', new T.PlaneGeometry(0.05, Z1 - Z0).rotateX(-Math.PI / 2), mx((i - N / 2) * sp, 0.02, (Z0 + Z1) / 2), i === team[0].length ? '#ffd23f' : '#ffffff'); for (const s of [-1, 1]) { k.add('gloss', G.cyl(0.05, 0.06, 2.3, 10), mx(s * (W / 2 + 0.3), 1.15, Z1), '#fbf8f0'); k.add('gloss', G.ball(0.1), mx(s * (W / 2 + 0.3), 2.34, Z1), '#e2362a'); } });
    const pg = G.cyl(0.03, 0.034, 1.9, 8).translate(0, 0.95, 0), fg = G.box(0.16, 0.05, 0.13, 0.015).translate(0, H - 0.03, 0.03), pm = V.toy({ vertexColors: false, color: '#b9d06a', roughness: 0.5, key: 'pole' }), fm = V.toy({ vertexColors: false, color: '#d9b27c', roughness: 0.7, key: 'peg' });
    const A = ps.map(p => V.actor(p)), P = A.map(a => [1, -1].map(s => { const g = new T.Group(), m = new T.Mesh(pg, pm), f = new T.Mesh(fg, fm); m.castShadow = f.castShadow = true; g.add(m, f); g.userData.s = s; a.g.add(g); return g; })), vph = ps.map(() => 0), was = ps.map(() => 0); let cz = Z0; V.light(0, -3, Math.max(8, edge + 4));
    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result';
        ps.forEach((p, i) => {
          const a = A[i], x = X(p), dn = st.down[i], off = res || st.done[i] > 0; a.update(dt); vph[i] = U.damp(vph[i], st.ph[i], 16, dt); const ph = vph[i], s = Math.sin(ph);
          for (const g of P[i]) g.visible = !off;
          if (res) { a.at(x, 0, Z1 - 1.4, 0); const wn = info.win < 0 || info.win === p.team; wn ? a.cheer() : a.slump(); a.face = wn ? V.FACE.happy : V.FACE.sad; a.g.rotation.z = 0; a.apply(dt); return; }
          const z = Z0 + (Z1 - Z0) * Math.min(1, st.d[i]); a.at(x, 0, z + (off ? 0.5 : 0), 0);
          if (off) { a.cheer(6); a.face = V.FACE.happy; a.g.rotation.z = U.damp(a.g.rotation.z, 0, 10, dt); a.apply(dt); return; }
          const k = dn > 0 ? U.sat((1.6 - dn) / 0.28) * U.sat(dn / 0.4) : 0, wb = rest ? 0 : st.wob[i], lean = rest ? 0 : -st.x[i] * 0.3 + Math.sin(st.t * 19 + i) * 0.1 * wb; // k：摔下去再爬起來
          if (k > 0) { a.fall(k).r(0, H * (1 - k)); a.face = V.FACE.dizzy; } else { a.run(ph, 0.3, 0.04).r(0, H); a.face = rest ? V.FACE.focus : wb > 0.55 ? V.FACE.shock : V.FACE.effort; }
          a.g.rotation.z = U.damp(a.g.rotation.z, k > 0 ? 0 : lean, 12, dt); a.apply(dt);
          for (const g of P[i]) { const sd = g.userData.s, up = Math.max(0, sd * s) * 0.16 * (1 - k); g.position.set(sd * 0.15, up, 0.12 + sd * Math.cos(ph) * 0.07 * (1 - k)); g.rotation.set(-0.06 + k * 0.5, 0, -sd * (0.03 + k * 1.15)); } // 摔倒時高蹺往兩邊倒
          if (k < 0.5) { a.g.updateMatrixWorld(true); for (const g of P[i]) a.grab(g.userData.s, g.localToWorld(v.set(0, H + 0.6, 0))); }
          if (dt && mode === 'play' && st.ph[i] !== was[i]) { was[i] = st.ph[i]; const q = V.w(x + st.side[i] * 0.15, 0.03, z + 0.15); V.fx.dust(q.x, q.y, q.z, 2, { s: 0.11 }); }
        });
        V.world.excite = rest ? 0.12 : st.end ? 1 : 0.35 + 0.5 * Math.max(...st.d); const dm = st.d.reduce((s, x) => s + Math.min(1, x), 0) / N, lead = Math.min(1, Math.max(...st.d)); cz = U.damp(cz, rest ? Z0 : Z0 + (Z1 - Z0) * Math.max(dm, lead - 0.3), 3, dt); // 鏡頭對準大隊，但不會讓第一名衝出畫面
      },
      cam(st, mode) { V.lens(mode === 'result' ? 7 : 11, 26, 0.35); if (mode === 'try' || mode === 'title') return V.shot([Math.sin(st.t * 0.3) * 0.5, 1.75, Z0 + 7.6 + w * 1.3], [0, 1.5, Z0], 40); if (mode === 'result') return V.shot([0, 1.6, Z1 + 6.4 + w * 1.3], [0, 1.2, Z1 - 1.4], 40); const z = Math.min(Z1 + 6.9 + w * 1.5, cz + 7.4 + w * 1.5); return V.shot([Math.sin(st.t * 0.2) * 0.4, 2.3 + w * 0.25, z], [0, 1.45, z - 9], 42); }, names: true,
      end() { pg.dispose(); fg.dispose(); pm.dispose(); fm.dispose(); },
    };
  },
};
