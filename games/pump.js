// 打氣球：全隊一起搖手機打氣，先把大氣球打爆的隊贏，停下來會漏氣。
// 這一項規則最單純、寫得最短，做新項目時拿它當範本（步驟看 docs/NEW_GAME.md）。
export default {
  id: 'pump', name: '打氣球', tag: '搖到氣球爆掉', mode: 'shake', secs: 42, time: 'noon', at: '13:00', place: { x: 5, z: 2, ry: 0 },
  how: '用力搖手機打氣，先把氣球打爆就贏。停下來會漏氣',

  // ── 規則：不碰畫面，Node 裡就能測 ──
  make(env) {
    const { ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)); // 打氣量除以人數，1 對 3 也公平
    const st = { t: 0, air: [0, 0], pop: [0, 0], win: -1, e: ps.map(() => 0), ph: ps.map(() => rng() * 6) }; // 畫面要用的東西全放 st，重播會用到
    const cnt = ps.map(() => 0), bt = ps.map(() => ({ r: 5.4 + rng() * 2.6, c: rng() }));
    return {
      st, get over() { return st.win >= 0; },
      hud: () => ({ a: Math.min(99, Math.floor(st.air[0] * 100)), b: Math.min(99, Math.floor(st.air[1] * 100)), unit: '%' }),
      pad: p => (st.air[p.team] > 0.8 ? { mode: 'shake', big: '打', tone: 'go', hint: '快爆了，再用力！' } : { mode: 'shake', big: '打', hint: '用力搖，幫氣球打氣' }),
      input(p, ev) { if (ev.k !== 'shake' || st.win >= 0) return; const hot = st.air[p.team] > 0.8; st.air[p.team] += (0.0152 * (0.6 + 0.4 * ev.p)) / n[p.team]; st.e[p.i] = Math.min(1, st.e[p.i] + 0.34); cnt[p.i]++; env.note(p, 'shake'); if (!hot && st.air[p.team] > 0.8) env.pads(); },
      bot(p, dt) { const b = bt[p.i]; if ((b.c -= dt * b.r * (0.85 + 0.25 * Math.sin(st.t * 0.8 + b.r * 4))) <= 0) { b.c += 1; this.input(p, { k: 'shake', p: 0.4 + rng() * 0.4 }); } },
      update(dt) {
        st.t += dt; for (let i = 0; i < ps.length; i++) { st.e[i] *= Math.exp(-dt * 3); st.ph[i] += dt * (1.2 + st.e[i] * 15); }
        if (st.win >= 0) return; for (const t of [0, 1]) st.air[t] = Math.max(0, st.air[t] - dt * (0.012 + 0.03 * st.air[t]));
        const w = st.air[0] >= st.air[1] ? 0 : 1; if (st.air[w] >= 1) { st.win = w; st.pop[w] = st.t; env.sfx('gun'); env.sfx('boost'); for (const p of team[w]) env.fx(p, 'good', '爆了！'); }
      },
      score: () => ({ team: st.air.map((a, t) => (st.win === t ? 150 : a * 100)), show: st.air.map((a, t) => (st.win === t ? '爆了' : Math.floor(Math.min(0.99, a) * 100) + '%')), eps: 1, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '下', statName: '打氣' }),
    };
  },

  // ── 畫面：擺道具、放選手、每格依 st 更新、設鏡頭 ──
  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, X = [-3.15, 3.15], n = team.map(t => Math.max(1, t.length)), sp = n.map(k => Math.min(1.02, 4.9 / k)), at = p => { const i = team[p.team].indexOf(p) - (n[p.team] - 1) / 2; return [X[p.team] + i * sp[p.team], 1.05 - Math.abs(i) * 0.06]; };
    V.kit(k => { for (const t of [0, 1]) { k.add('gloss', G.cyl(0.62, 0.74, 0.3, 30), mx(X[t], 0.15, -0.9), t ? '#2456a6' : '#a8231a'); k.add('gloss', G.cyl(0.2, 0.3, 0.42, 20), mx(X[t], 0.5, -0.9), '#fbf8f0'); k.add('metal', G.cyl(0.085, 0.085, 0.24, 14), mx(X[t], 0.8, -0.9), '#dfe5e8'); for (const p of team[t]) { const [x, z] = at(p); k.add('gloss', G.box(0.42, 0.05, 0.2, 0.02), mx(x, 0.03, z + 0.42), '#3b4a5c'); k.add('gloss', G.cyl(0.055, 0.062, 0.46, 14), mx(x, 0.27, z + 0.42), t ? '#2f6fc4' : '#e2362a'); k.add('matte', new T.TubeGeometry(new T.CatmullRomCurve3([new T.Vector3(x + 0.06, 0.09, z + 0.4), new T.Vector3(x + 0.3, 0.03, z + 0.1), new T.Vector3(U.lerp(x, X[t], 0.5) + 0.2, 0.03, 0), new T.Vector3(X[t], 0.12, -0.35)]), 18, 0.022, 6), null, '#2a2f38'); } } }); // 底座、打氣筒、管子
    const balloon = t => { const m = V.mesh(G.lathe([[0.001, -1.2], [0.09, -1.19], [0.06, -1.12], [0.16, -1.04], [0.46, -0.84], [0.78, -0.5], [0.96, -0.08], [1.0, 0.24], [0.93, 0.58], [0.72, 0.86], [0.38, 1.04], [0.001, 1.1]], 44), V.toy({ vertexColors: false, color: t ? '#3d86dc' : '#ee3b2c', roughness: 0.16, rim: 2.2, key: 'bal', emissive: t ? '#123f86' : '#7a0f08', emissiveIntensity: 0.55 })); return m; }, B = [balloon(0), balloon(1)];
    const shards = new T.InstancedMesh(new T.SphereGeometry(0.42, 7, 5, 0, 1.3, 0.9, 1.1), V.toy({ vertexColors: false, side: T.DoubleSide, roughness: 0.3, key: 'shard' }), 26); shards.castShadow = true; shards.frustumCulled = false; shards.visible = false; V.add(shards); // 爆開的碎片：位置用公式算，重播也一樣
    const A = ps.map(p => V.actor(p)), rods = ps.map(() => { const g = new T.Group(), m = V.M.gloss, a = new V.Kit(1); a.add('metal', G.cyl(0.018, 0.018, 0.5, 8), mx(0, -0.25, 0), '#dfe5e8'); a.add('gloss', G.cap(0.03, 0.32), mx(0, 0, 0, 0, 0, Math.PI / 2), '#ffd23f'); a.build({ metal: V.M.metal, gloss: m }, { parent: g }); return V.add(g); }), v = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(1, 1, 1), popped = [0, 0]; V.light(0, 0, 9.5);
    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result';
        for (const t of [0, 1]) {
          const a = st.air[t], gone = st.pop[t] > 0 && st.t >= st.pop[t], r = 0.34 + 1.34 * Math.pow(Math.min(1.02, a), 0.62), hot = U.sat((a - 0.75) * 4), wob = Math.sin(st.t * (6 + hot * 26) + t) * (0.012 + hot * 0.022), b = B[t]; b.visible = !gone; b.scale.set(r * (1 + wob), r * (1 - wob), r * (1 + wob)); b.position.set(X[t] + Math.sin(st.t * 1.4 + t) * 0.05 * r, 0.88 + r * 1.17, -0.9); b.rotation.z = Math.sin(st.t * 1.1 + t * 2) * 0.05;
          if (gone && !popped[t] && mode === 'play') { popped[t] = 1; const w = V.w(X[t], 2.9, -0.9); V.fx.confetti(w.x, w.y, w.z, 120, 3, { up: 3 }); V.fx.pop(w.x, w.y, w.z, t ? '#9fd0ff' : '#ffb0a0', 46, { v: 7 }); V.dir.shake(1.3); V.stage.flash(0.55); } if (!gone) popped[t] = 0;
        }
        const w = st.win, u = w >= 0 ? st.t - st.pop[w] : -1; shards.visible = u >= 0 && u < 2.4 && !res; if (shards.visible) { shards.material.color.set(w ? '#3d86dc' : '#ee3b2c'); for (let i = 0; i < 26; i++) { const y = 1 - (2 * (i + 0.5)) / 26, a = i * 2.4, k = Math.sqrt(1 - y * y), d = 1.5 + 5.2 * (1 - Math.exp(-u * 2.4)); v.set(X[w] + Math.cos(a) * k * d, Math.max(0.05, 2.9 + y * d * 0.8 - 4.2 * u * u), -0.9 + Math.sin(a) * k * d); shards.setMatrixAt(i, M.compose(v, Q.setFromEuler(E.set(u * (4 + i % 5), i, u * 5)), S)); } shards.instanceMatrix.needsUpdate = true; }
        ps.forEach((p, i) => { const a = A[i], [x, z] = at(p), t = p.team; a.update(dt); a.at(x, 0, z, 0); const h = rest ? 0.86 : 0.7 + 0.2 * Math.cos(st.ph[i]); rods[i].position.set(x, res ? 0.72 : h, z + 0.42);
          if (res || w >= 0) { const good = res ? info.win < 0 || info.win === t : w === t; good ? a.cheer() : res ? a.slump() : a.shock(); a.face = good ? V.FACE.happy : res ? V.FACE.sad : V.FACE.shock; a.apply(dt); return; }
          a.squat(U.clamp(1.02 - h, 0.05, 0.42) * 1.5).j(1, 0.32); a.face = rest ? V.FACE.focus : st.e[i] > 0.35 ? V.FACE.effort : V.FACE.focus; a.apply(dt); a.g.updateMatrixWorld(true); for (const s of [1, -1]) a.grab(s, V.w(x + s * 0.13, h + 0.01, z + 0.42, v)); if (dt && st.e[i] > 0.6 && env.rng() < 0.05) V.fx.dust(...V.w(x, 0.03, z + 0.45).toArray(), 1); });
        V.world.excite = rest ? 0.12 : w >= 0 ? 1 : 0.3 + 0.5 * Math.max(...st.air);
      },
      cam(st, mode) { const m = Math.max(...n), D = 9.6 + Math.max(0, m - 3) * 0.35, w = Math.max(0, st.win); V.lens(mode === 'replay' ? 6 : D, 14, 0.5); if (mode === 'replay') return V.shot([X[w] * 0.5, 0.95, 7.6], [X[w], 2.15, -0.6], 46); if (mode === 'result') return V.shot([0, 1.5, D * 1.06], [0, 1.75, 0], 40); return V.shot([Math.sin(st.t * 0.24) * 0.7, 1.35, D], [0, 2.0, -0.4], 40); }, names: true,
    };
  },
};
