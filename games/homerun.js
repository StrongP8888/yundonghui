// 全壘打：發球機同時對每個人投一球，球飛到本壘（地上的黃圈縮到最小）的瞬間揮手機。越準打得越遠，最後一球分數加倍。
// 街機邏輯：只有「揮」一個動作、看準時機、判定分級（全壘打／安打／擦棒／揮空）、球速會變、最後一球加倍讓落後的隊能翻盤。
const PITCH = [['直球', 0.92], ['慢速球', 1.3], ['快速球', 0.64]], NP = 10, ZM = -12, TXT = ['', '揮空', '擦棒', '安打', '全壘打', '沒揮']; // 球種：名字、球飛多久（秒）
export default {
  id: 'homerun', name: '全壘打', tag: '看準再揮', mode: 'swing', tap: '揮！', secs: 54, time: 'afternoon', at: '13:40', place: { x: -8, z: 0, ry: -Math.PI / 2 }, replay: false,
  how: '黃圈縮到本壘的瞬間揮手機。越準打得越遠',
  awards: [['全壘打王', 'hr', 3, n => `轟出 ${n} 支全壘打`], ['電風扇獎', 'whiff', 4, n => `揮棒落空 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = () => ps.map(() => 0);
    // ph：0 發球機準備、1 球在飛、2 看結果。g：每個人這一球的結果（0 還沒、1 揮空、2 擦棒、3 安打、4 全壘打、5 沒揮），ht：結果出來的時間，sw：揮棒動畫走了多久
    const st = { t: 0, k: 0, ph: 2, pt: 9, type: 0, T: 0.92, t0: 0, wu: 2.1, end: 0, pts: [0, 0], g: Z(), ht: Z(), sw: ps.map(() => 9), dx: Z() }, own = Z(), off = Z(), plan = ps.map(() => 99), bt = ps.map(() => ({ s: 0.085 + rng() * 0.1 }));
    const next = () => { st.k++; st.type = st.k <= 2 ? 0 : st.k === NP ? 2 : Math.floor(rng() * 3); Object.assign(st, { ph: 0, pt: 0, T: PITCH[st.type][1], wu: st.k === 1 ? 2.3 : 1.45 + rng() * 0.9 }); for (let i = 0; i < ps.length; i++) st.g[i] = 0; env.sfx('ready'); env.pads(); }; // 前兩球一定是直球，讓大家抓到感覺；最後一球是快速球
    const pitch = () => { st.ph = 1; st.pt = 0; st.t0 = st.t; ps.forEach((p, i) => { const b = bt[i]; plan[i] = rng() < 0.05 ? 99 : st.t + st.T + 0.04 + K.gauss(rng) * b.s + (st.type === 1 ? -1 : st.type === 2 ? 1 : 0) * rng() * 0.11; }); env.sfx('pop'); env.pads(); }; // 電腦遇到慢速球容易太早、快速球容易太晚
    const close = () => { for (const p of ps) if (!st.g[p.i]) { st.g[p.i] = 5; st.ht[p.i] = st.t; env.pop(p, '沒揮', 'bad'); env.fx(p, 'bad', '沒揮棒'); } st.ph = 2; st.pt = 0; env.pads(); };
    const val = t => (st.pts[t] * KN) / n[t];
    return {
      st, get over() { return st.end > 0 && st.t >= st.end; },
      hud: () => ({ a: Math.floor(val(0)), b: Math.floor(val(1)), tag: !st.k ? '' : st.k === NP ? '最後一球 加倍' : `第 ${st.k} 球`, say: st.k ? PITCH[st.type][0] : '', tone: st.k === NP ? 'yel' : st.type === 2 ? 'stop' : st.type === 1 ? 'white' : '' }),
      pad(p) { const g = st.g[p.i], o = { mode: 'swing', tap: '揮！' }; return st.end ? { mode: 'idle', big: '完', tone: 'win', hint: '打完了！' } : st.ph === 0 || !st.k ? { ...o, big: '等', hint: `${PITCH[st.type][0]}要來了，先別揮` } : g === 0 ? { ...o, big: '揮', tone: 'go', hint: '黃圈縮到本壘的瞬間再揮' } : g === 4 ? { ...o, big: '轟', tone: 'win', hint: '全壘打！' } : g === 3 ? { ...o, big: '安', tone: 'go', hint: '安打！' } : g === 2 ? { ...o, big: '擦', tone: 'next', hint: '擦棒，差一點點' } : g === 5 ? { ...o, big: '呆', tone: 'stop', hint: '這球沒揮' } : { ...o, big: '空', tone: 'stop', hint: '揮空了' }; },
      input(p, ev) {
        if (ev.k !== 'swing') return; const i = p.i; st.sw[i] = 0; if (st.ph !== 1 || st.g[i]) return; // 球還沒投出來的時候揮，只是空揮練習
        const raw = (ev.at ?? st.t) - 0.04 - Math.min(0.2, (p.rtt || 0) / 2000) - (st.t0 + st.T), err = raw - off[i], a = Math.abs(err), g = a <= 0.1 ? 4 : a <= 0.2 ? 3 : a <= 0.3 ? 2 : 1, pt = (g === 4 ? 2 : g === 3 ? 1 : 0) * (st.k === NP ? 2 : 1); // 一球只能揮一次：亂揮一通只會揮空
        st.g[i] = g; st.ht[i] = st.t; st.dx[i] = rng() * 2 - 1; st.pts[p.team] += pt; own[i] += pt; if (Math.abs(raw) < 0.32) off[i] = K.clamp(off[i] + (raw - off[i]) * 0.3, -0.1, 0.1); // 自動校正：每支手機、每條網路慢的程度不一樣，照這個人前幾球的習慣慢慢對準
        if (g >= 3) { env.sfx('crack'); env.pop(p, TXT[g], g === 4 ? 'big' : 'good'); env.fx(p, 'good', TXT[g] + '！'); if (g === 4) env.note(p, 'hr'); }
        else if (g === 2) { env.sfx('tick'); env.pop(p, '擦棒', ''); env.fx(p, 'go', err < 0 ? '擦棒，早了一點' : '擦棒，晚了一點'); }
        else { env.sfx('whoosh'); env.pop(p, err < 0 ? '太早' : '太晚', 'bad'); env.fx(p, 'bad', err < 0 ? '太早了' : '太晚了'); env.note(p, 'whiff'); }
        env.pads();
      },
      bot(p) { if (st.ph === 1 && !st.g[p.i] && st.t >= plan[p.i]) this.input(p, { k: 'swing', p: 0.7, at: plan[p.i] }); },
      update(dt) {
        st.t += dt; st.pt += dt; for (let i = 0; i < ps.length; i++) st.sw[i] += dt; if (st.end) return;
        if (st.ph === 0) { if (st.pt >= st.wu) pitch(); }
        else if (st.ph === 1) { if (st.t >= st.t0 + st.T + 0.34) close(); }
        else if (st.pt >= (st.k ? 1.3 : 0.6)) { if (st.k >= NP) { st.end = st.t + 1.2; env.pads(); } else next(); }
      },
      score() { const v = [val(0), val(1)]; return { team: v, show: v.map(x => String(Math.floor(x))), unit: '分', eps: 0.5, stat: new Map(ps.map((p, i) => [p, own[i]])), statUnit: '分', statName: '打下' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, sp = U.clamp(9.4 / N, 0.92, 1.6), both = team[0].length && team[1].length ? 0.5 : 0, order = [...team[0], ...team[1]];
    const X = p => (order.indexOf(p) - (N - 1) / 2) * sp + (p.team ? both : -both), half = ((N - 1) / 2) * sp + both + 1.0, D = U.clamp(half / 0.7, 6.2, 13.5), PX = 0.46, v = new T.Vector3(), v2 = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
    V.kit(k => {
      k.add('paint', new T.PlaneGeometry(half * 2 + 1.2, 2.6).rotateX(-Math.PI / 2), mx(0, 0.012, 0.1), '#cf9a66'); k.add('paint', new T.PlaneGeometry(half * 2 + 1.2, 1.5).rotateX(-Math.PI / 2), mx(0, 0.012, ZM), '#cf9a66');
      for (const p of ps) { const x = X(p), c = p.team ? '#2f6fc4' : '#e2362a';
        k.add('paint', new T.CircleGeometry(0.2, 5).rotateX(-Math.PI / 2), mx(x + PX, 0.03, 0, 0, Math.PI / 5), '#ffffff'); k.add('paint', new T.RingGeometry(0.33, 0.37, 28).rotateX(-Math.PI / 2), mx(x + PX, 0.028, 0), '#ffffff');
        k.add('metal', G.cyl(0.03, 0.03, 0.9, 6), mx(x + PX - 0.2, 0.45, ZM + 0.25, 0.3, 0, 0.2), '#8b93a1'); k.add('metal', G.cyl(0.03, 0.03, 0.9, 6), mx(x + PX + 0.2, 0.45, ZM + 0.25, 0.3, 0, -0.2), '#8b93a1'); k.add('metal', G.cyl(0.03, 0.03, 0.9, 6), mx(x + PX, 0.45, ZM - 0.25, -0.3), '#8b93a1'); // 發球機：三腳架、機身、兩個輪子
        k.add('gloss', G.box(0.5, 0.42, 0.6, 0.08), mx(x + PX, 1.0, ZM), c); k.add('gloss', G.cyl(0.2, 0.2, 0.09, 18), mx(x + PX - 0.3, 1.02, ZM + 0.22, 0, 0, Math.PI / 2), '#2b2f38'); k.add('gloss', G.cyl(0.2, 0.2, 0.09, 18), mx(x + PX + 0.3, 1.02, ZM + 0.22, 0, 0, Math.PI / 2), '#2b2f38'); k.add('gloss', G.cyl(0.07, 0.09, 0.3, 12), mx(x + PX, 1.03, ZM + 0.4, Math.PI / 2), '#fbf8f0'); }
      const R = 25, n = 22; for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n - 0.5) * 1.9, x = Math.sin(a) * R, z = 3 - Math.cos(a) * R; k.add('matte', G.box((R * 1.9) / n + 0.04, 1.25, 0.14, 0.03), mx(x, 0.62, z, 0, -a), ['#2f6fc4', '#ffd23f', '#e2362a', '#fbf8f0'][i % 4], { ao: 0.15 }); } // 全壘打牆
    });
    const batG = G.lathe([[0.001, 0], [0.036, 0.004], [0.036, 0.03], [0.021, 0.05], [0.022, 0.3], [0.05, 0.56], [0.052, 0.74], [0.035, 0.78], [0.001, 0.785]], 12), batM = V.toy({ vertexColors: false, color: '#e8b877', roughness: 0.42, key: 'bat' });
    const A = ps.map(p => V.actor(p)), B = A.map(a => { const m = new T.Mesh(batG, batM); m.castShadow = true; a.g.add(m); return m; }), turn = ps.map(() => 0), seen = new Map();
    const ballG = G.ball(0.115, 12, 8), balls = new T.InstancedMesh(ballG, V.toy({ vertexColors: false, color: '#ffffff', roughness: 0.35, emissive: '#ffffff', emissiveIntensity: 0.25, key: 'ball' }), N); balls.castShadow = true; balls.frustumCulled = false; V.add(balls);
    const ringG = new T.RingGeometry(0.36, 0.43, 28).rotateX(-Math.PI / 2), rings = new T.InstancedMesh(ringG, new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.95, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10 }), N); rings.frustumCulled = false; V.add(rings); V.light(0, -3, half + 7);
    // 球棒在選手自己座標裡的位置：s 0 預備（扛在右肩）→ 0.45 打到球（指向本壘）→ 1 揮完（繞到左肩後面）
    const swing = (m, s) => { const e = U.easeOut(s), f = (-20 + 275 * e) * (Math.PI / 180), el = (s < 0.4 ? U.lerp(72, 2, s / 0.4) : U.lerp(2, 38, (s - 0.4) / 0.6)) * (Math.PI / 180), c = Math.cos(el); v.set(-Math.cos(f) * c, Math.sin(el), Math.sin(f) * c); m.quaternion.setFromUnitVectors(UP, v); s < 0.45 ? m.position.set(U.lerp(-0.15, 0.04, s / 0.45), U.lerp(0.84, 0.72, s / 0.45), U.lerp(0.17, 0.3, s / 0.45)) : m.position.set(U.lerp(0.04, 0.2, (s - 0.45) / 0.55), U.lerp(0.72, 0.9, (s - 0.45) / 0.55), U.lerp(0.3, 0.13, (s - 0.45) / 0.55)); };
    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res; let nb = 0, nr = 0;
        ps.forEach((p, i) => {
          const a = A[i], m = B[i], x = X(p), g = live ? st.g[i] : 0, since = st.t - st.ht[i], sw = live ? st.sw[i] : 9; a.update(dt); m.visible = !res;
          // 揮完之後的反應：全壘打轉過來對鏡頭歡呼，揮空就原地暈
          const react = live && g && since > 0.42 && st.ph !== 0, face = res || rest || (react && (g === 4 || g === 1 || g === 5)) ? 0 : Math.PI / 2; turn[i] = U.angDamp(turn[i], face, 9, dt); a.at(x - 0.1, 0, 0.05, turn[i]);
          if (res) { const w = info.win < 0 || info.win === p.team; w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; a.apply(dt); return; }
          if (rest) { a.idle(0.5).j(9, 0, 0, 0.12).j(12, 0, 0, -0.12); a.face = V.FACE.idle; swing(m, 0); m.position.set(-0.2, 0.62, 0.12); m.rotation.set(-0.5, 0, 0.35); a.apply(dt); a.g.updateMatrixWorld(true); a.grab(-1, m.localToWorld(v.set(0, 0.1, 0))); return; } // 還沒開始：球棒扛在肩上
          if (react && g === 4) { a.cheer(8); a.face = V.FACE.happy; m.position.set(-0.24, 1.0, 0.05); m.rotation.set(0, 0, 0.2); a.apply(dt); a.g.updateMatrixWorld(true); a.grab(-1, m.localToWorld(v.set(0, 0.1, 0))); }
          else if (react && (g === 1 || g === 5)) { g === 1 ? a.shock() : a.slump(); a.face = g === 1 ? V.FACE.dizzy : V.FACE.sad; m.position.set(-0.22, 0.5, 0.12); m.rotation.set(2.4, 0, 0.2); a.apply(dt); a.g.updateMatrixWorld(true); a.grab(-1, m.localToWorld(v.set(0, 0.1, 0))); }
          else {
            const s = U.sat(sw / 0.24), back = sw > 0.75 && !(g && st.ph !== 0) ? U.sat((sw - 0.75) / 0.25) : 0, q = s * (1 - back), e = U.easeOut(q), wind = live && st.ph === 1 && !g ? 0.06 : 0; // 揮完停一下再收棒
            a.z().r(0, -0.07, 0, 0, U.lerp(-0.1, 0.5, e)).j(1, 0.1, U.lerp(-0.4 - wind, 1.0, e)).j(2, -0.05, U.lerp(1.4, 0.35, e)).j(9, -0.3, 0, 0.34).j(12, -0.3 + 0.2 * e, 0.5 * e, -0.34).j(10, 0.55).j(13, 0.55 + 0.3 * e); a.kk = 40; a.face = g >= 3 ? V.FACE.happy : sw < 0.5 ? V.FACE.effort : V.FACE.focus; swing(m, q);
            a.apply(dt); a.g.updateMatrixWorld(true); a.grab(1, m.localToWorld(v.set(0, 0.07, 0))); a.grab(-1, m.localToWorld(v.set(0, 0.19, 0)));
          }
          if (!live || !st.k || st.ph === 0) return;
          // 球：飛過來 → 打出去（照結果飛不同的路線）或是滾到後面
          const bx = x + PX, u = (st.t - st.t0) / st.T, lob = st.type === 1 ? 1.5 : st.type === 2 ? 0.25 : 0.7; let px = bx, py, pz, sc = 1;
          const inc = uu => { if (uu <= 1) { pz = U.lerp(ZM + 0.5, 0, uu); py = U.lerp(1.05, 0.82, uu) + lob * 4 * uu * (1 - uu); } else { const e2 = (uu - 1) * st.T; pz = Math.min(1.9, e2 * 4.2); py = Math.max(0.115, 0.82 - e2 * 1.6); if (e2 > 1.1) sc = 0; } };
          if (g >= 2 && g <= 4) {
            const tc = since, d = st.dx[i]; inc(Math.min(1.12, (st.ht[i] - st.t0) / st.T)); const z0 = pz, y0 = py;
            if (g === 4) { px = bx + d * 7 * tc; pz = z0 - 30 * tc; py = y0 + 17 * tc - 4.2 * tc * tc; sc = 1 + Math.min(1.2, tc * 0.9); if (tc > 3.2) sc = 0; }
            else if (g === 3) { const h = Math.max(0, 5.2 * tc - 4.9 * tc * tc); px = bx + d * 5 * tc; pz = z0 - 17 * Math.min(tc, 1.06) - Math.max(0, tc - 1.06) * 5; py = tc < 1.06 ? y0 * Math.max(0, 1 - tc) + h : 0.115 + Math.abs(Math.sin((tc - 1.06) * 9)) * 0.3 * Math.max(0, 1 - (tc - 1.06) * 1.6); if (tc > 1.9) sc = 0; }
            else { px = bx + d * 2.6 * tc; pz = z0 + 2.2 * tc; py = y0 + 6.5 * tc - 4.9 * tc * tc; if (py < 0.1) sc = 0; }
            if (dt && mode === 'play' && !seen.has(i + st.k * 32)) { seen.set(i + st.k * 32, 1); const w = V.w(bx, y0, z0); V.fx.pop(w.x, w.y, w.z, g === 4 ? '#ffd23f' : '#ffffff', g === 4 ? 22 : g === 3 ? 10 : 4, { v: 2.6, up: 1.5 }); if (g === 4) { V.stage.flash(0.2); const q2 = V.w(bx + d * 9, 0, -36 - Math.abs(d) * 6); V.fx.firework(q2.x, 9 + (i % 3) * 1.6, q2.z, p.team ? '#8fc1ff' : '#ff8a7a', '#ffd23f'); } }
          } else inc(u);
          if (sc && nb < N) { S.setScalar(sc); balls.setMatrixAt(nb++, M.compose(v2.set(px, py, pz), Q.identity(), S)); }
          if (st.ph === 1 && !g && u < 1 && nr < N) { S.setScalar(1 + 2.6 * (1 - u)); rings.setMatrixAt(nr++, M.compose(v2.set(bx, 0.04, 0), Q.identity(), S)); } // 黃圈縮到本壘大小的那一瞬間，就是該揮的時候
        });
        balls.count = nb; balls.instanceMatrix.needsUpdate = true; rings.count = nr; rings.instanceMatrix.needsUpdate = true; if (seen.size > 400) seen.clear(); V.world.excite = rest ? 0.12 : res ? 0.9 : st.k === NP ? 0.9 : 0.4;
      },
      cam(st, mode) { V.lens(D + 3, 40, 0.25); if (mode === 'result') return V.shot([0, 2.0, D * 0.98], [0, 1.15, -1], 44); if (mode === 'title' || mode === 'try') return V.shot([Math.sin(st.t * 0.3) * 0.4, 2.2, D], [0, 1.1, -2.5], 44); return V.shot([Math.sin(st.t * 0.17) * 0.25, 1.6 + D * 0.26, D], [0, 1.0, -5.6], 46); }, names: true, // 鏡頭高度跟著距離走：人少的時候才不會只拍到頭頂
      end() { batG.dispose(); batM.dispose(); ballG.dispose(); ringG.dispose(); },
    };
  },
};
