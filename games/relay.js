// 大隊接力：每隊輪流上場，只有正在跑的那一棒搖手機才算，跑完一棒自動交給下一位。壓軸項目，在傍晚的光線裡跑一整圈操場。
// 棒數取兩隊人數較多的那邊（至少 4 棒），人少的隊就多跑幾趟，所以人數不同也能比。
export default {
  id: 'relay', name: '大隊接力', tag: '輪流衝刺', mode: 'shake', secs: 50, time: 'golden', at: '17:00', place: { x: 0, z: 0, ry: 0 },
  how: '輪到你就用力搖手機衝刺，跑完一棒自動交給下一位',
  make(env) {
    const { K, ps, team, rng } = env, legs = Math.max(4, team[0].length, team[1].length), LEN = Math.max(40, 560 / legs), ALL = legs * LEN, st = { t: 0, end: 0, first: -1, leg: [0, 0], pos: [0, 0], v: [0, 0], done: [0, 0], swap: [9, 9] }, cnt = ps.map(() => 0), bt = ps.map(() => ({ r: 6 + rng() * 2.6, c: rng() }));
    const run = t => team[t][st.leg[t] % team[t].length], tot = t => (st.done[t] ? ALL : st.leg[t] * LEN + st.pos[t]);
    return {
      st, legs, LEN, ALL, get over() { return st.end > 0 && st.t >= st.end; }, hud: () => ({ race: [tot(0) / ALL, tot(1) / ALL], legs, leg: [...st.leg], who: [0, 1].map(t => (st.done[t] ? null : run(t))) }),
      pad(p) { const t = p.team; if (st.done[t]) return { mode: 'idle', big: '到', tone: 'win', hint: '跑完了！' }; if (run(t) === p) return { mode: 'shake', big: '跑', tone: 'go', hint: `第 ${st.leg[t] + 1} 棒就是你！用力搖` }; const nx = team[t][(st.leg[t] + 1) % team[t].length]; return nx === p && st.leg[t] + 1 < legs ? { mode: 'idle', big: '備', tone: 'next', hint: '下一棒是你，準備好！' } : { mode: 'idle', big: '等', hint: '還沒輪到你，幫隊友加油' }; },
      input(p, ev) { const t = p.team; if (ev.k !== 'shake' || st.done[t] || run(t) !== p) return; st.v[t] += 9 * (0.6 + 0.4 * ev.p); cnt[p.i]++; env.note(p, 'shake'); },
      bot(p, dt) { const t = p.team; if (st.done[t] || run(t) !== p) return; const b = bt[p.i]; b.c -= dt * b.r; if (b.c <= 0) { b.c += 1; this.input(p, { k: 'shake', p: 0.4 + rng() * 0.4 }); } },
      update(dt) {
        st.t += dt;
        for (const t of [0, 1]) { st.swap[t] += dt; if (st.done[t]) { st.v[t] *= Math.exp(-dt * 1.4); st.pos[t] += st.v[t] * dt; continue; } st.v[t] *= Math.exp(-dt * 2.2); st.pos[t] += st.v[t] * dt; if (st.pos[t] < LEN) continue; const at = st.t - (st.pos[t] - LEN) / Math.max(1, st.v[t]); st.leg[t]++; if (st.leg[t] >= legs) { st.done[t] = at; st.pos[t] = 0; env.sfx('win'); if (!st.end) st.end = st.t + 1.3; } else { st.pos[t] = 0; st.v[t] *= 0.35; st.swap[t] = 0; env.sfx('good'); env.fx(run(t), 'go', '換你跑！'); } env.pads(); }
        if (st.done[0] || st.done[1]) st.first = !st.done[1] || (st.done[0] && st.done[0] < st.done[1]) ? 0 : st.done[0] === st.done[1] ? -1 : 1;
      },
      score() { const v = [0, 1].map(t => tot(t) + (st.done[t] ? (st.first === t ? 20 : st.first < 0 ? 15 : 10) : 0)); return { team: v, show: [0, 1].map(t => (st.done[t] ? st.done[t].toFixed(1) + '秒' : Math.floor((tot(t) / ALL) * 100) + '%')), eps: 0.5, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '下', statName: '搖了' }; },
    };
  },
  view(V, game, env) {
    const { U, T, mx, G } = V, { ps, team } = env, { legs, LEN, ALL } = game, S = V.LAP / ALL, LAT = [-1.95, -0.65], q = {}, A = ps.map(p => V.actor(p)), v = new T.Vector3(); V.world.arch.visible = true; const bat = [0, 1].map(t => V.mesh(G.cap(0.032, 0.24), V.toy({ vertexColors: false, color: t ? '#ffffff' : '#ff3b2a', roughness: 0.3, emissive: t ? '#224488' : '#551108', emissiveIntensity: 0.3 })));
    V.kit(k => { for (let i = 1; i < legs; i++) for (const t of [0, 1]) { V.track(i * LEN * S, LAT[t], q); k.add('paint', new T.PlaneGeometry(1.24, 0.14).rotateX(-Math.PI / 2), mx(q.x, 0.022, q.z, 0, q.h, 0), '#ffd23f'); V.track(i * LEN * S - 3, LAT[t], q); k.add('paint', new T.PlaneGeometry(1.24, 0.08).rotateX(-Math.PI / 2), mx(q.x, 0.022, q.z, 0, q.h, 0), '#ffd23f'); } });
    const tape = new V.Rope(24, 0.045, '#ffffff', '#ff5a49', 6); V.add(tape.mesh); const tot = (st, t) => (st.done[t] ? ALL + st.pos[t] : st.leg[t] * LEN + st.pos[t]); let mid = 0, gapS = 0, broke = 0;
    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try';
        for (const t of [0, 1]) {
          const T0 = team[t], m = T0.length || 1, L = st.leg[t], d = tot(st, t) * S, cur = st.done[t] ? T0[(legs - 1) % m] : T0[L % m], pv = L > 0 && !st.done[t] ? T0[(L - 1) % m] : null; bat[t].visible = !!cur && mode !== 'result';
          T0.forEach((p, j) => { const a = A[p.i]; a.update(dt);
            if (mode === 'result') { V.track(V.LAP + 3.2 + Math.floor(j / 4) * 1.1, LAT[t] + (t ? 0.95 : -0.5) + (j % 4) * 0.9 * (t ? 1 : -1), q); a.at(q.x, 0, q.z, q.h); const w = info.win < 0 || info.win === t; w ? a.cheer() : a.slump(); a.face = w ? 3 : 5; a.apply(dt); return; }
            if (p === cur) { const fast = U.sat(st.v[t] / 20), hand = st.swap[t]; V.track(d, LAT[t], q); a.at(q.x, 0, q.z, q.h); rest ? a.freeze(4) : a.run(d * 2.35, 0.25 + 0.8 * fast, 0.2 + 0.12 * fast); a.face = st.done[t] ? 3 : rest ? 7 : fast > 0.35 ? 2 : 7; a.apply(dt); a.g.updateMatrixWorld(true); a.hand(-1, v); bat[t].position.copy(v); bat[t].rotation.set(0.9, q.h, 0); if (dt && fast > 0.5 && env.rng() < 0.3) V.fx.dust(q.x, 0.03, q.z, 1, { c: '#efcdb4', s: 0.17 }); if (hand < dt && mode === 'play') V.fx.pop(q.x, 0.9, q.z, '#ffd23f', 12); return; }
            let k = L + 1; while (k < legs && k % m !== j) k++;
            if (st.done[t] || k >= legs || p === pv) { // 跑完的人往外側離場，站在交棒的地方幫忙加油（不擋鏡頭）
              let e = (st.done[t] ? legs : L) - 1; while (e >= 0 && e % m !== j) e--; const u = p === pv ? st.swap[t] : 9, go = U.sat(u / 1.1); V.track((Math.max(e, -0.2) + 1) * LEN * S + go * 2.6, LAT[t] + go * (t ? 2.5 : 3.8), q); a.at(q.x, 0, q.z, q.h + (go < 1 ? 0.6 : -Math.PI / 2)); go < 1 ? a.run(st.t * 11, 0.55, 0.05) : a.cheer(6); a.face = 3; }
            else { const near = U.sat(1 - (k * LEN - tot(st, t)) / (LEN * 0.4)); V.track(k * LEN * S, LAT[t], q); a.at(q.x, 0, q.z, q.h); a.idle(0.4).j(1, 0.25 * near, 0.5 * near).j(6, 0.9 * near, 0, -0.2).j(2, 0, 0.7 * near); a.face = 7; } a.apply(dt); });
        }
        const a = tot(st, 0) * S, b = tot(st, 1) * S; gapS = U.damp(gapS, Math.abs(a - b), 3, dt); mid = Math.max(a, b) - Math.min(gapS, 9) * 0.5; if (st.end && !broke && mode === 'play') { broke = 1; V.fx.confetti(0, 5.6, -17, 130, 7, { up: 1 }); V.stage.flash(0.35); } if (!st.end) broke = 0;
        const bu = st.end ? st.t - (st.end - 1.3) : -1; tape.mesh.visible = !(rest || mode === 'result') && Math.max(a, b) > V.LAP * 0.7; if (tape.mesh.visible) tape.set((u, o) => { const z = -13.2 - u * 5; o.set(bu > 0 ? -Math.sin(Math.PI * u) * Math.min(5, bu * 7) : 0, 1 - (bu > 0 ? Math.min(0.9, bu * 1.1) : 0) + Math.sin(u * 20 + st.t * 9) * 0.03, z); });
        V.track(mid, -0.6, q); const l = Math.max(11, 9 + gapS * 0.6); V.light(q.x, q.z, l); V.world.excite = rest ? 0.2 : st.end ? 1 : 0.6;
      },
      cam(st, mode) {
        if (mode === 'result') { V.lens(8, 16, 0.5); V.track(V.LAP + 11.5, -0.9, q); const p = [q.x, 1.7, q.z]; V.track(V.LAP + 2.6, -0.6, q); return { p: V.w(...p), l: V.w(q.x, 1, q.z), f: 40 }; }
        if (mode === 'replay') { const lead = Math.max(tot(st, 0), tot(st, 1)) * S; V.lens(4.6, 13, 0.55); V.track(lead + 4.7, -0.2, q); const p = V.w(q.x, 0.8, q.z); V.track(lead - 1.2, -1.3, q); return { p, l: V.w(q.x, 1.02, q.z), f: 42, k: 30 }; } const g = Math.min(gapS, 12); V.lens(6.6 + g * 0.5, 26, 0.45); V.track(mid + 2.6 + g * 0.18, -6.2 - g * 0.62, q); const p = [q.x, 1.5 + g * 0.16, q.z]; V.track(mid + 0.5, -1.1, q); return { p: V.w(...p), l: V.w(q.x, 1.3, q.z), f: 42 + g * 0.8, k: 14 };
      }, names: true,
    };
  },
};
