// 項目以外的 3D 場景：大廳（立體字＋兩隊列隊）與閉幕典禮（頒獎台＋煙火）。
const SZ = 2.15, STEP = [0.6, 1.22, 1.86]; // 大廳立體字的大小、木階梯每一階的高度
export function lobbyView(V) {
  const { T, U } = V, text = V.text3d('手機運動會', { size: SZ, gap: 0.02, depth: 0.26, bevel: 0.04 }), L = text.children, hop = L.map(() => 0); text.position.set(0, STEP[2], -3.1); V.add(text);
  V.kit(k => { const W = 11.9; [[-0.42, 1.0], [-1.42, 1.0], [-2.42, 1.7]].forEach(([z, d], i) => { const y = STEP[i], w = W - i * 0.18; k.add('matte', V.G.box(w, 0.13, d + 0.05, 0.035), V.mx(0, y - 0.065, z - d / 2), '#e2bd86', { j: 0.03 }); for (let q = 0; q < 9; q++) k.add('matte', V.G.box(w / 9 - 0.03, y - (i ? STEP[i - 1] : 0) - 0.12, 0.06, 0.015, 1), V.mx((q - 4) * (w / 9), (y - 0.13 + (i ? STEP[i - 1] : 0)) / 2, z - 0.05), i % 2 ? '#c99f66' : '#d3aa70', { j: 0.05 }); }); for (const s of [-1, 1]) k.add('matte', V.G.box(0.12, STEP[2] - 0.13, 3.2, 0.03), V.mx(s * (W / 2 - 0.24), (STEP[2] - 0.13) / 2, -2.4), '#b98d55'); }); // 拍團體照的木階梯，立體字站在最上層
  L.forEach((m, i) => { const k = i - 2; m.position.z = Math.abs(k) * Math.abs(k) * 0.12; m.rotation.y = -k * 0.09; m.material = i % 2 ? [V.toy({ vertexColors: false, color: '#fdfaf2', roughness: 0.34, rim: 1.2, key: 'txt' }), V.toy({ vertexColors: false, color: '#c3281e', roughness: 0.5, key: 'txt' })] : m.material; }); V.light(0, 0, 10.5);
  const A = new Map(); let clock = 0;
  const slot = (t, i, n) => { const s = t ? 1 : -1, row = Math.floor(i / 4), c = i % 4; return [s * (0.82 + c * 0.94 + (row ? 0.16 : 0)), row ? -0.95 : 0.85 + (c % 2) * 0.2, row ? STEP[0] : 0]; };
  return {
    A, poke(p) { const q = A.get(p); if (q && q.a.hop <= 0) { q.a.hop = 1; hop[(p.i ?? p.num) % 5] = 1; } },
    sync(ps, first) { for (const [p, q] of A) if (!ps.includes(p)) { q.a.dispose(); V.all.splice(V.all.indexOf(q.a), 1); V.by.delete(p); A.delete(p); } for (const p of ps) { let q = A.get(p); if (!q) { const a = V.actor(p); q = { a, y: first ? 0 : 9, v: 0, land: first ? 9 : -1, key: '' }; A.set(p, q); } const key = JSON.stringify([p.team, p.look, p.num]); if (key !== q.key) { if (q.key) { q.spin = 1; } q.key = key; q.a.set({ team: p.team, look: p.look, num: p.num }); } } },
    update(dt, ps) {
      clock += dt; const c = [0, 0]; hop.forEach((h, i) => { hop[i] = Math.max(0, h - dt * 1.9); const m = L[i], u = 1 - hop[i], j = hop[i] > 0 ? Math.sin(u * Math.PI) : 0; m.position.y = j * 0.7; const q = 1 + (hop[i] > 0 && u > 0.8 ? -(1 - Math.abs(u - 0.9) * 10) * 0.12 : 0); m.scale.set(SZ * (2 - q), SZ * q, SZ); });
      for (const p of ps) { const q = A.get(p); if (!q) continue; const a = q.a, [x, z, y0] = slot(p.team, c[p.team]++), on = p.bot || p.on; a.update(dt);
        if (q.land < 0) { q.v += 22 * dt; q.y -= q.v * dt; if (q.y <= 0) { q.y = 0; q.land = 0; const w = V.w(x, 0, z); V.fx.dust(w.x, y0 + 0.03, w.z, 14, { v: 2.4 }); V.fx.ring(w.x, w.z, p.team ? '#ffffff' : '#ff8a7a', 1.3); V.fx.pop(w.x, 0.5, w.z, '#ffd23f', 10); hop[Math.min(4, Math.max(0, Math.round(2 + x / 2.4)))] = 1; } a.jump(0.7); a.face = V.FACE.shock; } else { q.land += dt; if (q.land < 0.3) { a.squat(1 - q.land / 0.3); a.face = V.FACE.effort; } else if (a.hop > 0) { a.jump(0.8); a.face = V.FACE.happy; } else if (q.land < 1.7) { a.cheer(); a.face = V.FACE.happy; } else { a.idle(); a.face = on ? 0 : V.FACE.sad; } }
        if (q.spin > 0) q.spin = Math.max(0, q.spin - dt * 1.7); a.at(x, y0 + q.y, z, (q.spin ? U.easeIO(1 - q.spin) * U.TAU : 0)); a.apply(dt); }
      V.world.excite = 0.2;
    },
    letters(i = -1) { if (i < 0) hop.forEach((_, k) => setTimeout(() => { hop[k] = 1; }, k * 90)); else hop[i] = 1; },
    cam: () => { V.lens(12.4, 17, 0.55); const s = Math.sin(clock * 0.16) * 0.7; return V.shot([s, 1.75, 12.6], [s * 0.2, 1.72, -0.4], 34); }, names: true,
  };
}
export function tourView(V) { // 空拍整座操場
  const { U } = V; let t = 0; return { update(dt) { t += dt; V.world.excite = 0.45; V.light(0, -6, 42); }, cam: () => { V.lens(38, 60, 0.12); const a = 0.62 + Math.sin(t * 0.09) * 0.42; return V.shot([Math.sin(a) * 41, 13.5 + Math.sin(t * 0.13) * 1.5, Math.cos(a) * 39], [0, 2.2, -9], 38); }, names: false, U };
}
export function finalView(V, ps, win) {
  const { T, U, mx, G } = V, A = ps.map(p => V.actor(p)), W = win < 0 ? ps : ps.filter(p => p.team === win), R = win < 0 ? [] : ps.filter(p => p.team !== win), w = Math.max(3.4, Math.min(8, W.length) * 0.92 + 0.6); let t = 0, next = 0.4;
  V.kit(k => { const c = win === 1 ? ['#2456a6', '#fdfaf2'] : ['#e2362a', '#fdfaf2']; k.add('gloss', G.box(w + 1.5, 0.34, 2.6, 0.1, 3), mx(0, 0.17, -0.2), c[0]); k.add('gloss', G.box(w + 0.5, 0.34, 1.9, 0.1, 3), mx(0, 0.51, -0.35), c[1]); for (let i = 0; i < 9; i++) k.add('gloss', G.cyl(0.07, 0.07, 0.03, 16), mx((i - 4) * ((w + 0.9) / 9), 0.17, 1.11, Math.PI / 2), '#ffd23f'); }); V.light(0, 0, 11);
  const cup = new T.Group(); { const k = new V.Kit(2); k.add('metal', G.lathe([[0.001, 0], [0.2, 0], [0.2, 0.05], [0.06, 0.12], [0.05, 0.24], [0.12, 0.3], [0.25, 0.42], [0.3, 0.62], [0.31, 0.72], [0.28, 0.72], [0.22, 0.45], [0.001, 0.36]], 32), null, '#ffce3a'); for (const s of [-1, 1]) k.add('metal', G.tor(0.12, 0.025, 8, 20), mx(s * 0.33, 0.55, 0), '#ffce3a'); k.add('gloss', G.box(0.46, 0.14, 0.46, 0.03), mx(0, -0.07, 0), '#5a2f1c'); k.build(V.M, { parent: cup }); } V.add(cup); const v = new T.Vector3(), FW = ['#ff5a4a', '#ffd23f', '#7fd4ff', '#ff9ad0', '#9dff9a', '#ffffff'];
  return {
    update(dt) {
      t += dt; W.forEach((p, i) => { const a = A[ps.indexOf(p)], row = Math.floor(i / 8), n = Math.min(8, W.length - row * 8), x = ((i % 8) - (n - 1) / 2) * 0.92; a.update(dt); a.at(x, row ? 0.34 : 0.68, row ? 0.75 : -0.35, 0); a.cheer(6); a.face = 3; a.apply(dt); }); R.forEach((p, i) => { const a = A[ps.indexOf(p)], s = i % 2 ? 1 : -1, x = s * (w / 2 + 1.6 + Math.floor(i / 2) * 0.95); a.update(dt); a.at(x, 0, 0.7 + (Math.floor(i / 2) % 2) * 0.3, -s * 0.5); const c = Math.sin(a.t * 13) * 0.16; a.idle(0.4).j(3, -1.15, -0.45 - c, 0).j(6, -1.15, 0.45 + c, 0).j(4, -0.6).j(7, -0.6); a.kk = 30; a.face = i % 3 ? 0 : 3; a.apply(dt); });
      cup.position.set(0, 2.62 + Math.sin(t * 2) * 0.09, -0.35); cup.rotation.y = t * 1.2; cup.scale.setScalar(1.15 * U.back(U.sat((t - 0.4) / 0.7)) + 0.001);
      if ((next -= dt) < 0) { next = 0.55 + Math.random() * 0.75; const c = FW[Math.floor(Math.random() * 6)]; const f = V.w((Math.random() - 0.5) * 46, 0, -46 - Math.random() * 16); V.fx.firework(f.x, 15 + Math.random() * 11, f.z, c, FW[Math.floor(Math.random() * 6)]); } V.world.excite = 1;
    },
    cam: () => { V.lens(10.5, 22, 0.3); return V.shot([Math.sin(t * 0.18) * 1.6, 1.25, 9.6 + Math.max(0, w - 4) * 0.8], [0, 2.75, -0.4], 42); }, names: true,
  };
}
