// 拔河：聽口令「一、二、殺！」，喊「殺」的那段時間拉力最大，全隊要一起爆發。
// x：-1＝紅隊拉過線，+1＝白隊拉過線。拉力用全隊平均，1 對 3 也公平。
const CUE = [0.8, 0.8, 1.7], WORD = ['一', '二', '殺！'];
export default {
  id: 'tug', name: '拔河', tag: '喊口令一起搖', mode: 'shake', secs: 42, time: 'morning', at: '08:30', place: { x: 0, z: 2, ry: 0 },
  how: '聽口令「一、二、殺！」，喊到「殺」全隊一起用力搖',
  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length));
    const st = { t: 0, x: 0, v: 0, eff: [0, 0], cue: 0, ct: 0, over: false, win: -1, ot: 0, e: ps.map(() => 0), ph: ps.map(() => rng() * 6) }, pull = [0, 0], cnt = ps.map(() => 0), bt = ps.map(() => ({ r: 5.6 + rng() * 2.4, c: rng() }));
    return {
      st, get over() { return st.over; },
      pad: () => ({ mode: 'shake', big: WORD[st.cue], tone: st.cue === 2 ? 'go' : '', hint: st.cue === 2 ? '現在！全隊用力搖' : '先撐住，等「殺」' }),
      hud: () => ({ gauge: st.x, call: WORD[st.cue], hot: st.cue === 2 }),
      input(p, ev) {
        if (ev.k !== 'shake' || st.over) return; const t = p.team, f = ((0.6 + 0.4 * ev.p) * (st.cue === 2 ? 1.75 : 0.5)) / n[t];
        pull[t] += f; st.eff[t] = Math.min(1.3, st.eff[t] + f * 0.34); st.e[p.i] = Math.min(1, st.e[p.i] + 0.3); cnt[p.i]++; env.note(p, 'shake');
      },
      bot(p, dt) { const b = bt[p.i]; b.c -= dt * b.r * (st.cue === 2 ? 1.25 : 0.6) * (0.85 + 0.3 * Math.sin(st.t * 0.9 + b.r * 3)); if (b.c <= 0) { b.c += 1; this.input(p, { k: 'shake', p: 0.4 + rng() * 0.4 }); } },
      update(dt) {
        st.t += dt; if (st.over) st.ot += dt;
        else { st.ct += dt; if (st.ct > CUE[st.cue]) { st.ct = 0; st.cue = (st.cue + 1) % 3; env.sfx(st.cue === 2 ? 'kill' : 'drum'); env.pads(); } }
        st.v += (pull[1] - pull[0]) * 0.17; pull[0] = pull[1] = 0; st.v *= Math.exp(-dt * 3); st.x += st.v * dt;
        for (const t of [0, 1]) st.eff[t] *= Math.exp(-dt * 2.6); for (let i = 0; i < ps.length; i++) { st.e[i] *= Math.exp(-dt * 3.2); st.ph[i] += dt * (3 + st.e[i] * 13); }
        if (!st.over && Math.abs(st.x) >= 1) { st.x = Math.sign(st.x); st.over = true; st.win = st.x > 0 ? 1 : 0; env.sfx('thud'); }
        st.x = K.clamp(st.x, -1.12, 1.12);
      },
      score: () => ({ team: [50 - st.x * 50, 50 + st.x * 50], show: [Math.round(50 - st.x * 50), Math.round(50 + st.x * 50)].map(v => String(K.clamp(v, 0, 100))), eps: 1.5, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '下', statName: '搖了' }),
    };
  },
  view(V, game, env) {
    const { U, T, mx } = V, { team } = env, WIN = 2.3, n = team.map(t => Math.max(1, t.length)), sp = n.map(k => Math.min(0.92, 5.9 / k)), half = Math.max(...n.map((k, t) => 1.3 + (k - 1) * sp[t] + 0.7)), rope = new V.Rope(72, 0.055); V.add(rope.mesh);
    V.kit(k => { for (let i = 0; i < 6; i++) k.add('paint', new T.PlaneGeometry(0.1, 0.34).rotateX(-Math.PI / 2), mx(0, 0.02, -1.5 + i * 0.62), '#ffffff'); for (const s of [-1, 1]) { k.add('paint', new T.PlaneGeometry(0.17, 3.9).rotateX(-Math.PI / 2), mx(s * WIN, 0.02, 0.1), s < 0 ? '#e33b2e' : '#ffffff'); k.add('gloss', V.G.cyl(0.03, 0.03, 1.5, 8), mx(s * WIN, 0.75, -1.75), '#f4f1e8'); k.add('gloss', V.G.cyl(0.16, 0.2, 0.08, 16), mx(s * WIN, 0.04, -1.75), '#8a8f95'); } });
    const flag = (x, y, z, w, h, c) => { const m = V.mesh(new T.PlaneGeometry(w, h, 10, 4).translate(w / 2, 0, 0), V.toy({ vertexColors: false, color: c, side: T.DoubleSide, key: 'sf', vs: 'transformed.z += sin(position.x * 7. - uTime * 6.) * .06 * position.x / .5;' })); m.position.set(x, y, z); return m; }; flag(-WIN, 1.27, -1.75, 0.62, 0.42, '#e33b2e'); flag(WIN, 1.27, -1.75, 0.62, 0.42, '#ffffff');
    const rib = V.mesh(new V.T.ConeGeometry(0.11, 0.42, 4).rotateX(Math.PI), V.toy({ vertexColors: false, color: '#e2362a', roughness: 0.6 })), knot = V.mesh(V.G.ball(0.085), rib.material), ref = V.npc(1), A = env.ps.map(p => V.actor(p)), v = new T.Vector3(), X = p => (p.team ? 1 : -1) * (1.3 + team[p.team].indexOf(p) * sp[p.team]);
    let tens = 0; const ry = 0.9; V.light(0, 0, half + 5);
    return {
      update(st, dt, mode, info = {}) {
        const cx = st.x * WIN, pull = Math.max(st.eff[0], st.eff[1]), rest = mode === 'title' || mode === 'try'; tens = U.damp(tens, st.over ? 0.1 : 0.35 + pull * 0.6, 8, dt); const loser = st.win < 0 ? -1 : 1 - st.win, k = U.sat(st.ot / 0.5);
        env.ps.forEach((p, i) => {
          const a = A[i], t = p.team, s = t ? 1 : -1, z = team[t].indexOf(p) % 2 ? 0.2 : -0.2, e = st.e[i]; let x = cx + X(p) + s * e * 0.06; a.update(dt);
          if (mode === 'result') { const w = info.win < 0 || info.win === t; a.at(x, 0, z + 0.3, 0); w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; a.apply(dt); return; }
          a.at(x, 0, z, -s * (Math.PI / 2 - 0.42));
          if (t === loser && st.over) { a.g.position.x = x - s * k * 0.7; a.fall(U.easeOut(k)); a.face = V.FACE.dizzy; if (st.ot < 0.45 && dt && env.rng() < 0.4) V.fx.dust(...V.w(x - s * 0.9, 0, z).toArray(), 3); a.apply(dt); return; }
          if (st.over) { a.g.position.x = x + s * k * 0.35; k < 0.9 ? a.pull(1, st.ph[i]) : a.cheer(); a.face = k < 0.9 ? V.FACE.effort : V.FACE.happy; a.apply(dt); if (k >= 0.9) return; }
          else { a.pull(rest ? 0.12 : 0.25 + e * 0.75, rest ? a.t : st.ph[i]); a.face = rest ? V.FACE.focus : e > 0.35 ? V.FACE.effort : V.FACE.focus; a.apply(dt); if (e > 0.5 && dt && env.rng() < 0.14) V.fx.dust(...V.w(x - s * 0.35, 0, z + 0.1).toArray(), 2, { vx: -s * 0.8 }); }
          a.g.updateMatrixWorld(true); const hx = a.g.position.x - s * 0.36; a.grab(s > 0 ? -1 : 1, V.w(hx - s * 0.1, 0.7, 0.03, v)); a.grab(s > 0 ? 1 : -1, V.w(hx + s * 0.1, 0.69, 0.03, v));
        });
        const L = [0, 1].map(t => cx + (t ? 1 : -1) * (1.3 + (n[t] - 1) * sp[t] + 0.75)); rope.set((u, o) => { const x = U.lerp(L[0], L[1], u), m = Math.exp(-((x - cx) ** 2) * 0.5), ed = Math.min(u, 1 - u) * (L[1] - L[0]); let y = 0.7 - (1 - tens) * m * (st.over ? 0.5 : 0.16) + Math.sin(st.t * 46 + x * 5) * 0.012 * pull; if (ed < 0.75) y = U.lerp(0.05, y, U.smooth(0, 0.75, ed)); if (st.over) y *= 1 - 0.75 * k * (mode === 'result' ? 1 : U.smooth(-1.4, 1.4, (loser ? 1 : -1) * (x - cx))); o.set(x, Math.max(0.05, y), 0.03); });
        const mid = rope.c[Math.round(U.clamp((cx - L[0]) / (L[1] - L[0]), 0, 1) * rope.n)]; knot.position.copy(mid); rib.position.set(mid.x, Math.max(0.12, mid.y - 0.22), mid.z + 0.05); rib.rotation.z = Math.sin(st.t * 5) * 0.12 - st.v * 0.3;
        ref.update(dt); ref.at(cx * 0.5, 0, -1.9, 0); st.over || mode === 'result' ? ref.cheer(3) : ref.idle().j(st.x > 0 ? 3 : 6, -0.4, 0, (st.x > 0 ? 1 : -1) * 1.3); ref.face = st.cue === 2 ? 3 : 0; ref.apply(dt); V.world.excite = rest ? 0.12 : st.cue === 2 ? 0.85 : 0.35; if (st.cue === 2 && st.ct < dt * 1.5 && mode === 'play') V.dir.shake(0.5);
      },
      cam(st, mode) { const cx = st.x * WIN, D = U.clamp((half + 1.7) / 0.6, 7.2, 16), hot = st.cue === 2 && !st.over; V.lens(D, 13, 0.55); if (mode === 'replay') return V.shot([cx + 1.5 + st.ot * 1.5, 0.75, 4.6], [cx - (st.win ? 1 : -1) * 0.8, 0.62, 0], 40); if (mode === 'result') return V.shot([cx, 1.3, D * 0.9], [cx, 1.35, 0], 38); return V.shot([cx * 0.5 + Math.sin(st.t * 0.25) * 0.5, 1.0 + D * 0.05, D - (hot ? 0.7 : 0)], [cx * 0.62, 1.0 + D * 0.055, 0], 36); },
      names: true,
    };
  },
};
