// 接水球：老師從後面丟水球，左右傾斜手機移動，用臉盆接。金球算三分，鉛球接到會暈。最後九秒水球大放送。
// 街機邏輯：只有「左右移動」一個操作、東西一直掉、越掉越快、有不能接的、最後大放送（Game & Watch 那一路）。
const SECS = 44, REACH = 0.62;
export default {
  id: 'catch', name: '接水球', tag: '左右移動接水球', mode: 'tilt', secs: SECS, time: 'noon', at: '11:30', place: { x: -2, z: 3, ry: 0 }, replay: false, lift: -0.1,
  how: '左右傾斜手機移動，用臉盆接水球。別接到鉛球',
  awards: [['接球高手獎', 'catch', 12, n => `接到 ${n} 顆水球`], ['鉛球磁鐵獎', 'bonk', 2, n => `被鉛球砸暈 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = () => ps.map(() => 0);
    const GAP = 0.5, W = n.map(k => K.clamp(1.7 + 0.7 * k, 2.8, 6.4)), CX = [-(GAP + W[0] / 2), GAP + W[1] / 2]; // 每隊一塊場地，人越多越寬；球數也照人數給，所以人數不同也公平
    // b：空中的球 { id, t0 丟出時間, T 飛多久, x 落點, k 0 水球 1 金球 2 鉛球, tm 哪一隊的, hit -1 還在飛 0 落地 1 被接到, by 誰接的 }
    const st = { t: 0, fever: false, pts: [0, 0], px: ps.map(p => CX[p.team] + ((team[p.team].indexOf(p) + 0.5) / n[p.team] - 0.5) * (W[p.team] - 1)), v: Z(), tx: Z(), stun: Z(), got: Z(), b: [] };
    const cnt = Z(), acc = [0.6, 0.6], lane = [0, 0], shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }, order = n.map(k => shuffle(Array.from({ length: k }, (_, i) => i))), bt = ps.map(() => ({ c: rng() * 0.2, err: 0, sk: 0.5 + rng() * 0.7 })); let id = 0;
    const spawn = tm => {
      if (!team[tm].length) return; const r = rng(), k = lane[tm]++ % n[tm], x = CX[tm] - W[tm] / 2 + 0.35 + ((order[tm][k] + rng()) / n[tm]) * (W[tm] - 0.7); if (k === n[tm] - 1) shuffle(order[tm]); // 場地切成跟人數一樣多格，每格輪流掉：人數多球就多，而且不會全擠在同一邊
      st.b.push({ id: ++id, t0: st.t, T: 1.65 - 0.35 * (st.t / SECS), x, k: st.t > 5 && r < 0.11 ? 2 : r < (st.fever ? 0.32 : 0.2) ? 1 : 0, tm, hit: -1, by: -1 });
    };
    return {
      st, W, CX, GAP, get over() { return false; },
      hud: () => ({ a: Math.floor((st.pts[0] * KN) / n[0]), b: Math.floor((st.pts[1] * KN) / n[1]), say: st.fever ? '大放送' : '', tone: 'yel' }),
      pad: p => (st.stun[p.i] > 0 ? { mode: 'tilt', big: '暈', tone: 'stop', hint: '被鉛球砸到，等一下' } : { mode: 'tilt', big: '接', tone: st.fever ? 'next' : 'go', hint: st.fever ? '大放送！金球變多了' : '左右傾斜移動，別接黑色的鉛球' }),
      input() {}, analog(p, a) { st.tx[p.i] = a.x; },
      bot(p, dt) {
        const i = p.i, b = bt[i]; if ((b.c -= dt) > 0) return; b.c = 0.1 + rng() * 0.08; let tgt = null, tt = 9, danger = null; const tm = p.team, lane = W[tm] / n[tm], home = CX[tm] - W[tm] / 2 + (team[tm].indexOf(p) + 0.5) * lane; // 電腦各守一格，不會全擠去追同一顆
        for (const q of st.b) {
          if (q.tm !== p.team || q.hit >= 0) continue; const left = q.t0 + q.T - st.t, d = q.x - st.px[i]; if (q.k === 2) { if (left < 0.6 && Math.abs(d) < 0.8) danger = q; continue; }
          if (left >= tt || Math.abs(d) > 5.4 * left * 0.75 + 0.5 || Math.abs(q.x - home) > lane * 0.62 + 0.25) continue; tt = left; tgt = q;
        }
        if (rng() < 0.1) b.err = (rng() - 0.5) * b.sk; this.analog(p, { x: danger ? (st.px[i] > danger.x ? 1 : -1) : K.clamp(((tgt ? tgt.x + b.err : home) - st.px[i]) * 2.4, -1, 1), n: 0 });
      },
      update(dt) {
        st.t += dt; if (st.t > SECS - 9 && !st.fever) { st.fever = true; env.sfx('boost'); env.pads(); }
        for (const p of ps) { const i = p.i, tm = p.team, was = st.stun[i] > 0; st.stun[i] = Math.max(0, st.stun[i] - dt); st.got[i] = Math.max(0, st.got[i] - dt); if (was && st.stun[i] <= 0) env.pads(); st.v[i] += ((st.stun[i] > 0 ? 0 : st.tx[i] * 5.4) - st.v[i]) * (1 - Math.exp(-dt * 14)); st.px[i] = K.clamp(st.px[i] + st.v[i] * dt, CX[tm] - W[tm] / 2 + 0.3, CX[tm] + W[tm] / 2 - 0.3); }
        const rate = (0.4 + 0.32 * (st.t / SECS)) * (st.fever ? 1.7 : 1); for (const tm of [0, 1]) { acc[tm] += rate * n[tm] * dt; while (acc[tm] >= 1) { acc[tm]--; spawn(tm); } }
        for (const b of st.b) {
          if (b.hit >= 0 || st.t < b.t0 + b.T) continue; let best = null, bd = REACH; for (const p of team[b.tm]) { const d = Math.abs(st.px[p.i] - b.x); if (d < bd && st.stun[p.i] <= 0) { bd = d; best = p; } }
          if (!best) { b.hit = 0; env.sfx('splash'); continue; } const i = best.i; b.hit = 1; b.by = i;
          if (b.k === 2) { st.stun[i] = 1.3; env.sfx('thud'); env.fx(best, 'bad', '暈了！'); env.pop(best, '暈', 'bad'); env.note(best, 'bonk'); env.pads(); }
          else { const g = b.k ? 3 : 1; st.pts[b.tm] += g; cnt[i] += g; st.got[i] = 0.3; env.sfx(b.k ? 'ding' : 'pop'); env.pop(best, '+' + g, b.k ? 'big' : 'good'); if (b.k) env.fx(best, 'good', '金球！'); env.note(best, 'catch'); }
        }
        if (st.b.length && st.t > st.b[0].t0 + st.b[0].T + 0.8) st.b = st.b.filter(b => st.t < b.t0 + b.T + 0.8);
      },
      score() { const v = [0, 1].map(t => (st.pts[t] * KN) / n[t]); return { team: v, show: v.map(x => String(Math.floor(x))), unit: '分', eps: 0.5, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '分', statName: '接到' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, { W, CX, GAP } = game, HW = GAP + Math.max(W[0], W[1]) + 0.3, D = HW / 0.74 + 1.3, BY = 1.6, BZ = -6.4, SY = 2.6, v = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3();
    V.kit(k => { for (const t of [0, 1]) { const c = t ? '#ffffff' : '#ffd0c8', x0 = CX[t] - W[t] / 2, pl = (w, d, x, z) => k.add('paint', new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2), mx(x, 0.02, z), c); pl(W[t], 0.07, CX[t], 0.75); pl(W[t], 0.07, CX[t], -0.75); pl(0.07, 1.5, x0, 0); pl(0.07, 1.5, x0 + W[t], 0);
      k.add('matte', G.box(2.2, 0.5, 1.2, 0.05), mx(CX[t], 0.25, BZ), '#d9b27c'); k.add('matte', G.box(2.2, 0.25, 0.4, 0.04), mx(CX[t], 0.125, BZ + 0.8), '#c79a62'); k.add('gloss', G.cyl(0.42, 0.34, 0.4, 18), mx(CX[t] + 0.72, 0.7, BZ + 0.1), t ? '#2f6fc4' : '#e2362a'); ['#ff5fa2', '#ff9a2e', '#9be04a', '#ffd23f'].forEach((c2, j) => k.add('gloss', G.ball(0.15), mx(CX[t] + 0.6 + (j % 2) * 0.24, 0.95, BZ + (j > 1 ? 0.22 : 0)), c2)); } });
    const bowl = G.lathe([[0.001, 0.03], [0.19, 0.03], [0.34, 0.11], [0.4, 0.2], [0.425, 0.2], [0.365, 0.105], [0.2, 0], [0.001, 0]], 22), bm = [0, 1].map(t => V.toy({ vertexColors: false, color: t ? '#2f6fc4' : '#e2362a', roughness: 0.3, side: T.DoubleSide, key: 'bowl' }));
    const A = ps.map(p => V.actor(p)), B = ps.map(p => V.mesh(bowl, bm[p.team])), tch = [0, 1].map(t => V.npc(2 + t * 3)), ph = ps.map(() => 0), seen = new Map(), rx = ps.map(() => null), line = p => (p.team ? 1 : -1) * (0.9 + team[p.team].indexOf(p) * Math.min(1.15, (HW - 1.4) / Math.max(1, team[p.team].length - 1))); let fev = false;
    // 球：五種各一組，照種類和編號分顏色（粉、橘、綠＝水球，金球，鉛球）
    const bg = G.ball(0.17, 14, 10), mk = (c, o = {}) => { const m = new T.InstancedMesh(bg, V.toy({ vertexColors: false, color: c, roughness: 0.2, rim: 1.6, key: 'wb', ...o }), 40); m.castShadow = true; m.frustumCulled = false; m.count = 0; return V.add(m); };
    const balls = [mk('#ff5fa2'), mk('#ff9a2e'), mk('#9be04a'), mk('#ffd23f', { emissive: '#a06a00', emissiveIntensity: 0.6 }), mk('#2b2f38', { roughness: 0.45, metalness: 0.6, key: 'wbm' })];
    const rg = new T.RingGeometry(0.42, 0.5, 28).rotateX(-Math.PI / 2), rings = new T.InstancedMesh(rg, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }), 64); rings.frustumCulled = false; rings.count = 0; V.add(rings); V.light(0, -2, HW + 3.5);
    const view = {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res;
        ps.forEach((p, i) => {
          const a = A[i], x = (rx[i] = res ? U.damp(rx[i] ?? st.px[i], line(p), 5, dt) : st.px[i]), sp = live ? st.v[i] : 0; a.update(dt); ph[i] += Math.abs(sp) * dt * 4.2; a.at(x, 0, 0, U.clamp(sp * 0.1, -0.5, 0.5)); B[i].visible = !res; // 結果時大家排成一排
          if (res) { const w = info.win < 0 || info.win === p.team; w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; a.apply(dt); return; }
          const stun = live && st.stun[i] > 0, by = BY + (live && st.got[i] > 0 ? -0.09 * Math.sin((st.got[i] / 0.3) * Math.PI) : 0);
          if (stun) { a.shock(); a.face = V.FACE.dizzy; } else if (Math.abs(sp) > 0.4) { a.run(ph[i], U.sat(Math.abs(sp) / 4.5) * 0.75 + 0.15, 0.02); a.face = V.FACE.effort; } else { a.idle(0.3); a.face = live ? V.FACE.focus : V.FACE.idle; }
          a.apply(dt); B[i].position.set(x, by + (stun ? -0.25 : 0), 0.04); B[i].rotation.set(stun ? 0.5 : 0, 0, stun ? Math.sin(st.t * 9) * 0.25 : U.clamp(-sp * 0.03, -0.2, 0.2));
          if (!stun) { a.g.updateMatrixWorld(true); for (const s of [1, -1]) a.grab(s, V.w(x + s * 0.34, by + 0.14, 0.06, v)); } // 兩隻手舉著臉盆
        });
        const n = [0, 0, 0, 0, 0]; let rn = 0;
        if (live) for (const b of st.b) {
          const u = (st.t - b.t0) / b.T, sx = CX[b.tm] + ((b.id % 3) - 1) * 0.35; let x, y, z, s = b.k === 1 ? 1.22 : b.k === 2 ? 1.12 : 1;
          if (u <= 1) { x = U.lerp(sx, b.x, u); z = U.lerp(BZ + 0.3, 0.04, u); y = U.lerp(SY, BY + 0.2, u) + 12.4 * u * (1 - u); if (rn < 64) { S.setScalar(1.05 - 0.6 * u); rings.setMatrixAt(rn++, M.compose(v.set(b.x, 0.03, 0.04), Q.identity(), S)); } }
          else if (b.hit === 0 && u < 1 + 0.12 / b.T) { x = b.x; z = 0.04; y = (BY + 0.2) * (1 - (u - 1) / (0.12 / b.T)); } else s = 0;
          if (s) { const g = b.k === 1 ? 3 : b.k === 2 ? 4 : b.id % 3, m = balls[g]; if (n[g] < 40) { S.set(s, s * (1 + 0.09 * Math.sin(st.t * 21 + b.id)), s); m.setMatrixAt(n[g]++, M.compose(v.set(x, y, z), Q.identity(), S)); } }
          if (dt && mode === 'play' && b.hit >= 0 && !seen.has(b.id)) { seen.set(b.id, 1); const q = V.w(b.x, b.hit ? BY + 0.2 : 0.08, 0.04); if (b.hit === 0) { V.fx.pop(q.x, q.y, q.z, '#8fd6ff', 12, { v: 2.6, up: 2.4 }); V.fx.ring(q.x, q.z, '#cfeeff', 0.9); } else V.fx.pop(q.x, q.y, q.z, b.k === 1 ? '#ffd23f' : b.k === 2 ? '#6b7280' : '#bfe9ff', b.k === 1 ? 18 : 7, { v: 2, up: 2.6 }); }
        }
        balls.forEach((m, g) => { m.count = n[g]; m.instanceMatrix.needsUpdate = true; }); rings.count = rn; rings.instanceMatrix.needsUpdate = true; if (seen.size > 300) seen.clear();
        tch.forEach((a, t) => { a.update(dt); a.at(CX[t] - 0.2, 0.5, BZ, 0); res ? a.cheer(5) : live ? a.toss((st.t * 1.6 + t * 0.5) % 1) : a.hold(); a.face = V.FACE.happy; a.apply(dt); });
        if (live && st.fever && !fev && dt) { V.stage.flash(0.45); const q = V.w(0, 5, -1); V.fx.confetti(q.x, q.y, q.z, 140, HW * 1.6, { up: 1 }); } fev = live && st.fever; V.world.excite = rest ? 0.12 : res ? 0.9 : st.fever ? 0.85 : 0.35;
      },
      cam(st, mode) { V.lens(D, 22, 0.3); view.nameUp = mode === 'result' ? 0 : 0.42; if (mode === 'title' || mode === 'try') return V.shot([Math.sin(st.t * 0.3) * 0.4, 1.7, D * 0.96], [0, 1.5, 0], 42); if (mode === 'result') return V.shot([0, 1.6, D * 0.9], [0, 1.25, 0], 42); return V.shot([Math.sin(st.t * 0.2) * 0.3, 2.1, D], [0, 2.0, -1.6], 44); }, names: true,
    }; return view;
  },
};
