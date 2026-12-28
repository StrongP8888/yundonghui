// 大跳繩：兩隊各跳各的繩。繩子甩到腳邊的那一刻，全隊每個人都要在空中才算一下。有人絆到就停一下重來，繩子會越甩越快。
export default {
  id: 'rope', name: '大跳繩', tag: '抓節奏一起跳', mode: 'swing', tap: '跳！', secs: 42, time: 'late', at: '15:40', place: { x: 3, z: 0, ry: Math.PI }, lift: -0.22,
  how: '繩子到腳邊時，手機往上甩。一個人絆到就重來',
  make(env) {
    const { K, ps, team, rng } = env, AIR = 0.44, here = p => p.bot || p.on !== false, st = { t: 0, ph: [0.42, 0.42], cnt: [0, 0], combo: [0, 0], best: [0, 0], pause: [0, 0], air: ps.map(() => 0), fail: ps.map(() => 0), hop: [9, 9] }, ok = ps.map(() => 0), bt = ps.map(() => ({ j: false, aim: 0.2 }));
    const up = () => K.clamp(st.t / 36, 0, 1), per = () => K.lerp(1.28, 0.64, up()), aim = () => K.clamp(0.2 + K.gauss(rng) * (0.055 + 0.05 * up()), 0, 0.5); for (const b of bt) b.aim = aim();
    return {
      st, over: false, AIR, per, hud: () => ({ a: st.cnt[0], b: st.cnt[1] }), pad: () => ({ mode: 'swing', big: '跳', tap: '跳！' }),
      input(p, ev) { if ((ev.k !== 'swing' && ev.k !== 'shake') || st.air[p.i] > 0 || st.pause[p.team] > 0) return; st.air[p.i] = AIR; },
      bot(p) { const b = bt[p.i], t = p.team; if (st.pause[t] > 0 || b.j || st.air[p.i] > 0 || (1 - st.ph[t]) * per() > b.aim) return; b.j = true; this.input(p, { k: 'swing', p: 0.5 }); },
      update(dt) {
        st.t += dt; for (let i = 0; i < ps.length; i++) { if (st.air[i] > 0) st.air[i] = Math.max(0, st.air[i] - dt); st.fail[i] -= dt; }
        for (const t of [0, 1]) {
          st.hop[t] += dt; const reset = () => { for (const p of team[t]) { bt[p.i].j = false; bt[p.i].aim = aim(); } }; if (st.pause[t] > 0) { if ((st.pause[t] -= dt) <= 0) { st.ph[t] = 0.42; reset(); } continue; }
          st.ph[t] += dt / per(); if (st.ph[t] < 1) continue; st.ph[t] -= 1; // 繩子剛好掃過腳邊
          const m = team[t].filter(here), miss = m.filter(p => !(st.air[p.i] > 0 && AIR - st.air[p.i] >= 0.03));
          if (m.length && !miss.length) { st.cnt[t]++; st.combo[t]++; st.best[t] = Math.max(st.best[t], st.combo[t]); st.hop[t] = 0; env.sfx('tick'); for (const p of m) { ok[p.i]++; env.note(p, 'jump'); } } else { st.combo[t] = 0; st.pause[t] = 1.15; env.sfx('bad'); for (const p of miss) { st.fail[p.i] = 1.15; env.fx(p, 'bad', '絆到了！'); env.note(p, 'trip'); } } reset();
        }
      },
      score: () => ({ team: [...st.cnt], unit: '下', eps: 0, stat: new Map(ps.map((p, i) => [p, ok[i]])), statUnit: '下', statName: '跳過' }),
    };
  },
  view(V, game, env) {
    const { U, T, mx, G } = V, { ps, team } = env, n = team.map(t => Math.max(1, t.length)), sp = n.map(k => Math.min(0.82, 4.4 / k)), HX = n.map((k, t) => Math.max(1.75, ((k - 1) * sp[t]) / 2 + 1.35)), gap = 0.75, CX = [-(HX[0] + gap), HX[1] + gap], half = HX[0] + HX[1] + gap + 0.8;
    const ropes = [0, 1].map(t => { const r = new V.Rope(64, 0.036, t ? '#ffffff' : '#ff5a49', t ? '#2456a6' : '#fff1dd'); V.add(r.mesh); return r; }), A = ps.map(p => V.actor(p)), TN = [0, 1].map(t => [V.npc(t ? 0 : 3), V.npc(t ? 7 : 4)]), v = new T.Vector3(), v2 = new T.Vector3();
    V.kit(k => { for (const t of [0, 1]) { k.add('paint', G.box(HX[t] * 2 - 1.1, 0.01, 1.5, 0.004, 1), mx(CX[t], 0.012, 0), t ? '#3f7fd0' : '#e2574a'); k.add('paint', G.box(HX[t] * 2 - 1.26, 0.012, 1.34, 0.004, 1), mx(CX[t], 0.013, 0), t ? '#dfe9f6' : '#ffd9cf'); } }); V.light(0, 0, half + 3.5);
    const shape = (t, ph, u, o) => { const w = Math.pow(Math.sin(Math.PI * u), 0.72), a = ph * U.TAU, A1 = 1.08; const y = 0.98 - Math.cos(a) * A1 * w; return o.set(CX[t] + (u * 2 - 1) * HX[t], Math.max(0.045, y), Math.sin(a) * A1 * 0.95 * w); };
    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try';
        for (const t of [0, 1]) {
          const pz = st.pause[t] > 0, res = mode === 'result', ph = rest ? 0.08 * Math.sin(V.stage.t * 1.6) : res ? 0 : pz ? 0.0 : st.ph[t]; ropes[t].set((u, o) => shape(t, ph, u, o)); if (pz || res) ropes[t].mesh.position.z = 0.22; else ropes[t].mesh.position.z = 0;
          TN[t].forEach((a, k) => { const s = k ? 1 : -1; a.update(dt); a.at(CX[t] + s * (HX[t] + 0.32), 0, -0.05, -s * (Math.PI / 2 - 0.5)); res ? a.cheer(4) : a.idle(0.3).j(1, 0.1, 0, 0).r(0, Math.cos(ph * U.TAU) * -0.03, 0); a.face = res || st.combo[t] > 2 ? 3 : pz ? 6 : 0; a.apply(dt); if (res) return; a.g.updateMatrixWorld(true); shape(t, ph, k ? 0.985 : 0.015, v); V.root.localToWorld(v); v.y = 0.98 - Math.cos(ph * U.TAU) * 0.17; a.grab(s > 0 ? -1 : 1, v); });
          team[t].forEach((p, i) => { const a = A[p.i], x = CX[t] + (i - (n[t] - 1) / 2) * sp[t], air = st.air[p.i], u = air > 0 ? (game.AIR - air) / game.AIR : 0, y = air > 0 ? Math.sin(Math.PI * Math.min(1, u * 1.04)) * 0.62 : 0; a.update(dt); a.at(x, y, (i % 2) * 0.12 - 0.06, 0);
            if (res) { const w = info.win < 0 || info.win === t; w ? a.cheer() : a.slump(); a.face = w ? 3 : 5; } else if (st.fail[p.i] > 0) { a.fall(U.sat((1.15 - st.fail[p.i]) * 5) * U.sat(st.fail[p.i] * 3) * 0.9); a.face = 4; } else if (pz) { a.shock(); a.face = 6; } else if (air > 0) { a.jump(Math.sin(Math.PI * u)); a.face = 3; } else { const near = rest ? 0 : U.sat(1 - (1 - st.ph[t]) * game.per() * 2.2); a.squat(0.18 + near * 0.55); a.face = 7; } a.apply(dt); });
          if (st.hop[t] < dt && mode === 'play') { V.fx.dust(...V.w(CX[t], 0.03, 0).toArray(), 7, { v: 2.2, c: '#f3e9cf' }); const q = V.w(CX[t], 0, 0); V.fx.ring(q.x, q.z, t ? '#ffffff' : '#ffb3a6', HX[t] * 0.95); }
        }
        V.world.excite = rest ? 0.12 : U.clamp(0.25 + Math.max(...st.combo) * 0.08, 0, 0.95);
      },
      cam(st, mode) { const D = U.clamp(half / 0.55, 8, 16); V.lens(D, 13, 0.55); if (mode === 'replay') return V.shot([CX[st.cnt[0] >= st.cnt[1] ? 0 : 1] - 1.6, 0.6, 4.4], [CX[st.cnt[0] >= st.cnt[1] ? 0 : 1], 0.95, 0], 46); if (mode === 'result') return V.shot([0, 1.3, D * 0.8], [0, 1.4, 0], 38); return V.shot([Math.sin(st.t * 0.3) * 0.5, 0.95 + D * 0.03, D * 0.95], [0, 1.62, 0], 36); }, names: true,
    };
  },
};
