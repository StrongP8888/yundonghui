// 滾大球：全隊推一顆大球沿著跑道衝，傾斜手機閃三角錐。方向是全隊傾斜量的平均，要喊口令一起轉。
// 兩隊跑同一條賽道（障礙一模一樣），畫面左右分割各看各的。
const LEN = 320, R = 1.02, LIM = 1.42, SLOT = [-1.28, 0, 1.28];
export default {
  id: 'roll', name: '滾大球', tag: '全隊一起轉彎', mode: 'tilt', secs: 46, time: 'noon', at: '11:00', place: { x: 0, z: 0, ry: 0 }, split: true, liftIn: 0.5, laps: LEN / 202.8142,
  how: '握直手機，左右傾斜閃三角錐。方向算全隊平均',
  make(env) {
    const { K, ps, team, rng } = env, obs = [];
    for (let d = 20; d < LEN - 12; d += 9.6 + rng() * 3.6) { const a = Math.floor(rng() * 3); obs.push({ d, x: SLOT[a], up: 0 }); if (d > LEN * 0.4 && rng() < 0.45) obs.push({ d, x: SLOT[(a + 1 + Math.floor(rng() * 2)) % 3], up: 0 }); if (rng() < 0.32) obs.push({ d: d + 5.2, x: SLOT[Math.floor(rng() * 3)], up: 1 }); }
    const st = { t: 0, end: 0, first: -1, d: [0, 0], x: [0, 0], v: [5, 5], steer: [0, 0], boost: [0, 0], hurt: [0, 0], done: [0, 0], hit: [obs.map(() => 0), obs.map(() => 0)], an: ps.map(() => 0), cones: [0, 0] }, bt = ps.map(() => ({ aim: 0, c: rng() * 0.2, row: -1, miss: false }));
    return {
      st, obs, get over() { return st.end > 0 && st.t >= st.end; }, input() {}, analog(p, a) { st.an[p.i] = a.x; }, hud: () => ({ race: [st.d[0] / LEN, st.d[1] / LEN] }), pad: () => ({ mode: 'tilt', big: '轉' }),
      bot(p, dt) { const b = bt[p.i], t = p.team; if ((b.c -= dt) <= 0) { b.c = 0.16 + rng() * 0.08; const ah = obs.filter((o, i) => !st.hit[t][i] && o.d > st.d[t] + 0.3 && o.d < st.d[t] + 14), cs = ah.filter(o => !o.up); if (cs.length) { const row = cs[0].d, bl = cs.filter(o => o.d === row).map(o => o.x); if (b.row !== row) { b.row = row; b.miss = rng() < 0.14; } if (!b.miss) b.aim = SLOT.filter(s => !bl.includes(s)).sort((u, v) => Math.abs(u - st.x[t]) - Math.abs(v - st.x[t]))[0] + K.gauss(rng) * 0.22; } else if (ah.length) b.aim = ah[0].x; } st.an[p.i] = K.clamp((b.aim - st.x[t]) / 0.5, -1, 1); },
      update(dt) {
        st.t += dt;
        for (const t of [0, 1]) {
          let s = 0; for (const p of team[t]) s += st.an[p.i] || 0; s /= Math.max(1, team[t].length); st.steer[t] = K.damp(st.steer[t], st.done[t] ? 0 : s, 12, dt); if (st.done[t]) { st.v[t] = K.damp(st.v[t], 0, 1.5, dt); st.d[t] += st.v[t] * dt; continue; }
          st.x[t] = K.clamp(st.x[t] + s * 4 * dt, -LIM, LIM); st.v[t] += ((st.boost[t] > 0 ? 16 : 10.6) - st.v[t]) * Math.min(1, dt * 1.6); st.boost[t] -= dt; st.hurt[t] -= dt; st.d[t] += st.v[t] * dt;
          for (let i = 0; i < obs.length; i++) { const o = obs[i], dd = o.d - st.d[t]; if (dd > 3) break; if (st.hit[t][i] || Math.abs(dd) > (o.up ? 1.2 : R + 0.22) || Math.abs(o.x - st.x[t]) > (o.up ? 0.82 : 0.94)) continue; st.hit[t][i] = st.t; if (o.up) { st.boost[t] = 0.95; env.sfx('boost'); } else { st.v[t] = 2.7; st.hurt[t] = 0.6; st.cones[t]++; env.sfx('thud'); for (const p of team[t]) { env.fx(p, 'bad', '撞到了！'); env.note(p, 'crash'); } } }
          if (st.d[t] >= LEN) { st.done[t] = st.t - (st.d[t] - LEN) / Math.max(1, st.v[t]); if (!st.end) { st.end = st.t + 1.2; env.sfx('win'); } }
        }
        if (st.done[0] || st.done[1]) st.first = !st.done[1] || (st.done[0] && st.done[0] < st.done[1]) ? 0 : st.done[0] === st.done[1] ? -1 : 1;
      },
      score() { const v = [0, 1].map(t => Math.min(st.d[t], LEN) + (st.done[t] ? (st.first === t ? 10 : st.first < 0 ? 7.5 : 5) : 0)); return { team: v, show: [0, 1].map(t => (st.done[t] ? st.done[t].toFixed(1) + '秒' : Math.floor((st.d[t] / LEN) * 100) + '%')), eps: 0.15 }; },
    };
  },
  view(V, game, env) {
    const { U, T, mx, G } = V, { ps, team } = env, U0 = 2 * V.LAP - LEN, LAT = [-2.1, 2.1], P = (d, x, t, o) => V.track(U0 + d, LAT[t] + x, o), q = {}, v = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), S = new T.Vector3(), AX = new T.Vector3(), E = new T.Euler(); V.world.arch.visible = true;
    const balls = [0, 1].map(t => { const m = V.mesh(new T.SphereGeometry(R, 48, 32), V.toy({ vertexColors: false, roughness: 0.34, key: 'ball' + t, rim: 1.4, vsHead: 'varying vec3 vB;', vs: 'vB = normalize(position);', fsHead: 'varying vec3 vB;', fs: `{ float a = atan(vB.z, vB.x) / 6.2832 * 8.; float s = step(.5, fract(a)); vec3 c = mix(${t ? 'vec3(.96, .93, .86), vec3(.05, .19, .5)' : 'vec3(.78, .05, .03), vec3(1., .93, .84)'}, s); float cap = smoothstep(.90, .905, abs(vB.y)); c = mix(c, vec3(1., .72, .06), cap); float e = min(abs(fract(a) - .5), .5 - abs(fract(a) - .5)); c *= mix(.72, 1., smoothstep(.0, .025, e + cap)); diffuseColor.rgb = c; }` })); m.quaternion.set(0.3, 0.2, 0.1, 0.9).normalize(); return m; });
    const coneG = (() => { const k = new V.Kit(1); k.add('c', G.box(0.62, 0.07, 0.62, 0.03), mx(0, 0.035, 0), '#e8611a'); const L = [[0.23, 0.06], [0.175, 0.3], [0.13, 0.5], [0.09, 0.68], [0.06, 0.8]]; const C = ['#ff7a24', '#ffffff', '#ff7a24', '#ffffff']; for (let i = 0; i < 4; i++) k.add('c', new T.CylinderGeometry(L[i + 1][0], L[i][0], L[i + 1][1] - L[i][1], 22, 1, i < 3), mx(0, (L[i][1] + L[i + 1][1]) / 2, 0), C[i]); return k.build({ c: V.M.gloss }).children[0].geometry; })();
    const cones = game.obs.map((o, i) => ({ ...o, i })).filter(o => !o.up), ups = game.obs.filter(o => o.up), im = new T.InstancedMesh(coneG, V.M.gloss, cones.length * 2); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; V.add(im);
    V.kit(k => { for (const o of ups) for (const t of [0, 1]) { P(o.d, o.x, t, q); k.at(mx(q.x, 0.03, q.z, 0, q.h + Math.PI, 0), z => { z.add('paint', new T.PlaneGeometry(1.35, 2).rotateX(-Math.PI / 2), mx(0, 0, 0), '#0f6fb8'); for (const d of [-0.55, 0, 0.55]) for (const s of [-1, 1]) z.add('glow', new T.PlaneGeometry(0.2, 0.72).rotateX(-Math.PI / 2), mx(s * 0.24, 0.02, d - 0.05, 0, s * 0.85, 0), new T.Color(1.3, 2.3, 3)); }); } }, { cast: false });
    const A = ps.map(p => V.actor(p)), cams = [0, 1].map(() => ({ p: new T.Vector3(), l: new T.Vector3(), f: 54 })), n = team.map(t => t.length || 1), D = [V.dir, V.dir2], pd = [0, 0];
    const lines = [0, 1].map(() => { const g = new T.InstancedMesh(new T.BoxGeometry(0.02, 0.02, 1.7), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false }), 26); g.frustumCulled = false; g.visible = false; V.add(g); return g; });
    return {
      split: true,
      update(st, dt, mode, info = {}) {
        cones.forEach((o, k) => { for (const t of [0, 1]) { P(o.d, o.x, t, q); const h = st.hit[t][o.i]; if (h) { const u = st.t - h, s = o.i % 2 ? 1 : -1; S.setScalar(u > 1.6 ? 0.001 : 1); v.set(q.x + Math.sin(q.h) * u * 9 + Math.cos(q.h) * s * u * 3, Math.max(0.1, u * 6.5 - u * u * 9), q.z + Math.cos(q.h) * u * 9 - Math.sin(q.h) * s * u * 3); Q.setFromEuler(E.set(u * 9, q.h, u * 7 * s)); } else { S.setScalar(1); v.set(q.x, 0.01, q.z); Q.setFromEuler(E.set(0, q.h, 0)); } im.setMatrixAt(k * 2 + t, M.compose(v, Q, S)); } }); im.instanceMatrix.needsUpdate = true;
        for (const t of [0, 1]) {
          P(st.d[t], st.x[t], t, q); const b = balls[t], h = q.h, bump = st.hurt[t] > 0 ? Math.abs(Math.sin(st.t * 22)) * 0.1 * st.hurt[t] : 0, bob = Math.abs(Math.sin(st.d[t] * 0.9)) * 0.03; b.position.set(q.x, R + bump + bob, q.z);
          const mv = mode === 'replay' ? (st.d[t] - (pd[t] ?? st.d[t])) : st.v[t] * dt; pd[t] = st.d[t]; AX.set(Math.cos(h), 0, -Math.sin(h)); b.quaternion.premultiply(Q2.setFromAxisAngle(AX, mv / R)); AX.set(Math.sin(h), 0, Math.cos(h)); b.quaternion.premultiply(Q2.setFromAxisAngle(AX, (st.steer[t] * 3.6 * dt) / R));
          team[t].forEach((p, i) => { const a = A[p.i], row = Math.floor(i / 4), m = Math.min(4, n[t] - row * 4), off = (i % 4) - (m - 1) / 2, bk = R + 0.36 + Math.abs(off) * 0.12 + row * 0.75, sx = off * 0.62 + (row % 2 ? 0.3 : 0); a.update(dt); P(st.d[t] - bk, st.x[t] + sx, t, q); a.at(q.x, 0, q.z, q.h);
            if (mode === 'result') { const w = info.win < 0 || info.win === t; a.g.rotation.y = q.h + Math.PI; w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; } else if (st.done[t]) { a.cheer(); a.face = V.FACE.happy; } else if (mode === 'title' || mode === 'try') { a.push(0, 0.1); a.face = V.FACE.focus; } else { row ? a.run(st.d[t] * 1.35 + i, 1) : a.push(st.d[t] * 1.35 + i * 1.7, 1); a.face = st.hurt[t] > 0 ? V.FACE.dizzy : st.boost[t] > 0 ? V.FACE.happy : V.FACE.effort; a.r(0, 0, 0, 0, 0, -st.steer[t] * 0.16); } a.apply(dt); });
          if (dt && st.v[t] > 6 && env.rng() < 0.3 && mode !== 'result') { P(st.d[t] - 0.5, st.x[t], t, q); V.fx.dust(q.x, 0.03, q.z, 1, { c: '#e9c3ae', s: 0.2 }); } if (st.boost[t] > 0.93 && dt) { P(st.d[t], st.x[t], t, q); V.fx.pop(q.x, 0.4, q.z, '#7fd4ff', 8); }
          const c = cams[t], bs = st.boost[t] > 0 && mode !== 'result' ? 1 : 0; if (mode === 'result') { P(st.d[t] - 6.8, st.x[t] * 0.4 - 0.5, t, q); c.p.set(q.x, 1.7, q.z); P(st.d[t] - 1.2, st.x[t], t, q); c.l.set(q.x, 0.95, q.z); c.f = 44; } else { const far = mode === 'title' || mode === 'try' ? 1 : 0; P(st.d[t] - 6.6 - bs * 0.5 - far * 2.4, st.x[t] * 0.55 + far * (t ? -2.1 : 2.1), t, q); c.p.set(q.x, 3.35 + far * 0.5, q.z); P(st.d[t] + 5, st.x[t] * 0.75 + far * (t ? -2.1 : 2.1), t, q); c.l.set(q.x, 1.15, q.z); c.f = U.damp(c.f, 54 + bs * 12, 5, dt); } if (dt === 0) c.f = 54;
          const g = lines[t]; g.visible = bs > 0; if (bs) { for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 2.1 + (i % 5) * 0.34, z = ((i * 1.7 + st.t * 34) % 14) - 4; P(st.d[t] + 6 - z, Math.cos(a) * r, t, q); M.compose(v.set(q.x, 1.4 + Math.sin(a) * r * 0.75, q.z), Q.setFromEuler(E.set(0, q.h, 0)), S.setScalar(1)); g.setMatrixAt(i, M); } g.instanceMatrix.needsUpdate = true; }
        }
        V.world.excite = mode === 'title' || mode === 'try' ? 0.15 : 0.55; [0, 1].forEach(t => { const w = V.stage.views[t]; if (w) w.before = () => { const b = balls[t].position; V.stage.putSun(v.copy(b), 17); V.world.focus(b.x, b.z); }; }); V.lens(7.4, 30, 0.35);
        for (const t of [0, 1]) if (st.hurt[t] > 0.57 && dt) D[t].shake(0.9);
      },
      cam(st, mode, t = 0) { return { ...cams[t], k: mode === 'replay' ? 30 : 11 }; }, names: false,
    };
  },
};
