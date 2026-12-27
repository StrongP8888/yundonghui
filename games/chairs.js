// 搶椅子：音樂響的時候大家繞著椅子走，音樂一停就搖手機搶。音樂還沒停就搖算偷跑，那一回合不能搶。
// 街機邏輯：等訊號比反應、會騙人的假停頓、椅子一回合比一回合少、最後一張金椅子算兩分（落後也能翻盤）。
const R = 6, TAU = Math.PI * 2;
export default {
  id: 'chairs', name: '搶椅子', tag: '音樂停了才能搶', mode: 'shake', secs: 62, time: 'late', at: '15:00', place: { x: 5, z: 1, ry: Math.PI }, replay: false, lift: -0.1,
  how: '音樂一停就搖手機搶椅子。音樂還在就搖，算偷跑',
  awards: [['搶椅王', 'seat', 4, n => `搶到 ${n} 張椅子`], ['偷跑慣犯獎', 'early', 2, n => `音樂沒停就偷跑 ${n} 次`]],

  make(env) {
    const { ps, team, rng } = env, N = ps.length, n0 = team[0].length, n1 = team[1].length, n = [Math.max(1, n0), Math.max(1, n1)], Z = () => ps.map(() => 0);
    // 每回合放幾張椅子：從「比人數少一張」開始越放越少，最後只剩一張金椅子。
    // 人數不一樣時，用「搶到的比例」比輸贏，並且挑能讓兩隊機會最接近一半一半的張數。
    const comb = (a, b) => { let r = 1; for (let i = 1; i <= b; i++) r = (r * (a - b + i)) / i; return r; };
    const odds = c => { let p = 0, tie = 0; for (let k = Math.max(0, c - n1); k <= Math.min(c, n0); k++) { const w = (comb(n0, k) * comb(n1, c - k)) / comb(N, c), d = k / n[0] - (c - k) / n[1]; if (Math.abs(d) < 1e-9) tie += w; else if (d > 0) p += w; } return [p + tie / 2, tie]; };
    const top = Math.max(1, N - 1), plan = [1]; let acc = 2 * odds(1)[0], ws = 2;
    for (let r = R - 2; r >= 0; r--) { const want = Math.max(Math.min(2, top), Math.round(top * [1, 0.8, 0.6, 0.45, 0.3][r])); let best = want, bc = 9; for (const c of [want, want - 1, want + 1, want - 2, want + 2]) { if (c < Math.min(2, top) || c > top) continue; const [p, tie] = odds(c), cost = Math.abs((acc + p) / (ws + 1) - 0.5) + tie * 0.3 + Math.abs(c - want) * 0.012; if (cost < bc - 1e-9) { bc = cost; best = c; } } plan.unshift(best); acc += odds(best)[0]; ws++; }
    // ph：0 音樂中、1 音樂停了大家在搶、2 公布。cl：音樂停後第幾秒搖的（-1 還沒搖），seat：坐到第幾張（-1 沒坐到），wa：大家繞到第幾度了
    const st = { t: 0, r: -1, ph: 2, pt: 9, C: plan[0], D: 4, wa: 0, dip: 0, lock: 0, won: -2, end: 0, pts: [0, 0], cl: ps.map(() => -1), seat: ps.map(() => -1), foul: Z() };
    const rt = Z(), last = ps.map(() => -9), got = Z(), cap = [0, 0], bt = ps.map(() => ({ s: rng() * 0.16, r: 9, f: 9 })); let dips = [], seq = 0;
    const base = p => { const j = team[p.team].indexOf(p); return ((j * 2 + p.team) / Math.max(2, 2 * Math.max(n0, n1))) * TAU; }, ang = c => ((c + 0.5) / st.C) * TAU + st.r * 0.7; // 紅白交錯站；每回合椅子換個角度擺
    const next = () => {
      st.r++; Object.assign(st, { ph: 0, pt: 0, C: plan[st.r], D: Math.max(2.4, Math.min((st.r ? 3 : 4.2) + rng() * 3.6, 58 - st.t - (R - st.r) * 3.4 - (R - 1 - st.r) * 3)), lock: 0, won: -2 }); /* 音樂放多久：隨機，但要留時間給後面幾回合，免得最後的金椅子來不及比 */ dips = []; const k = rng() < 0.35 ? 0 : rng() < 0.75 ? 1 : 2; for (let i = 0; i < k; i++) { const t = 1.3 + rng() * (st.D - 2.3); if (t < st.D - 0.9 && dips.every(d => Math.abs(d - t) > 0.9)) dips.push(t); }
      ps.forEach((p, i) => { st.cl[i] = -1; st.seat[i] = -1; st.foul[i] = 0; last[i] = -9; bt[i].r = 0.3 + bt[i].s + rng() * 0.42; bt[i].f = 9; }); env.music(false); env.sfx('flip'); env.pads();
    };
    const halt = () => { st.ph = 1; st.pt = 0; env.music(true); env.sfx('whistle'); env.pads(); };
    const settle = () => {
      const q = ps.filter(p => st.cl[p.i] >= 0).sort((a, b) => rt[a.i] - rt[b.i]), free = Array.from({ length: st.C }, (_, c) => c), s = [0, 0]; let first = -1;
      for (const p of q) { if (!free.length) break; const a = base(p) + st.wa; let bi = 0, bd = 9; free.forEach((c, j) => { const d = Math.abs(Math.atan2(Math.sin(ang(c) - a), Math.cos(ang(c) - a))); if (d < bd) { bd = d; bi = j; } }); st.seat[p.i] = free.splice(bi, 1)[0]; s[p.team]++; if (first < 0) first = p.team; got[p.i]++; env.note(p, 'seat'); } // 照反應快慢，一個一個挑離自己最近的空椅子
      const d = s[0] / n[0] - s[1] / n[1]; st.won = s[0] + s[1] === 0 ? -1 : Math.abs(d) > 1e-9 ? (d > 0 ? 0 : 1) : first; if (st.won >= 0) st.pts[st.won] += st.r === R - 1 ? 2 : 1; cap[0] += s[0] / n[0]; cap[1] += s[1] / n[1];
      for (const p of ps) { const i = p.i; if (st.seat[i] >= 0) { env.pop(p, '坐到了', 'good'); env.fx(p, 'good', '搶到了！'); } else if (st.cl[i] >= 0) { env.pop(p, '慢了', 'bad'); env.fx(p, 'bad', '慢了一步'); } else if (!st.foul[i]) env.fx(p, 'bad', '沒有搶'); }
      st.ph = 2; st.pt = 0; env.sfx(st.won < 0 ? 'bad' : 'good'); env.sfx('thud'); env.pads();
    };
    return {
      st, plan, get over() { return st.end > 0 && st.t >= st.end; },
      hud: () => ({ a: st.pts[0], b: st.pts[1], unit: '分', tag: st.r < 0 ? '' : st.r === R - 1 ? '最後一回 2 分' : `第 ${st.r + 1} 回`, say: st.r < 0 ? '' : st.ph === 0 ? (st.r === R - 1 ? '金椅子' : `${st.C}張椅子`) : st.ph === 1 ? '搶！' : st.won < 0 ? '沒人坐到' : st.won ? '白隊得分' : '紅隊得分', tone: st.ph === 0 ? (st.r === R - 1 ? 'yel' : '') : st.ph === 1 ? 'stop' : st.won < 0 ? 'dark' : st.won ? 'white' : 'red' }),
      pad(p) { const i = p.i, o = { mode: 'shake' }; return st.end ? { mode: 'idle', big: '完', tone: 'win', hint: '比完了！' } : st.r < 0 ? { ...o, big: '等', tone: 'stop', hint: '音樂停了才能搖' } : st.foul[i] ? { ...o, big: '犯', tone: 'stop', hint: '偷跑了，這一回合不能搶' } : st.ph === 0 ? { ...o, big: '等', tone: 'stop', hint: '音樂還在，先不要搖！' } : st.ph === 1 ? (st.cl[i] >= 0 ? { ...o, big: '衝', tone: 'next', hint: '衝向椅子…' } : { ...o, big: '搶', tone: 'go', hint: '音樂停了！快搖' }) : st.seat[i] >= 0 ? { ...o, big: '坐', tone: 'win', hint: '搶到椅子了！' } : { ...o, big: '空', tone: 'stop', hint: st.cl[i] >= 0 ? '慢了一步，沒搶到' : '這一回合沒有搶' }; },
      input(p, ev) {
        if (ev.k !== 'shake' || st.r < 0) return; const i = p.i;
        if (st.ph === 0) { if (st.pt > 1 && !st.foul[i] && st.t - last[i] < 0.7) { st.foul[i] = 1; env.sfx('bad'); env.pop(p, '偷跑', 'bad'); env.fx(p, 'bad', '偷跑！這一回合不能搶'); env.note(p, 'early'); env.pads(); } last[i] = st.t; } // 連搖兩下才算偷跑，手抖一下不算
        else if (st.ph === 1 && !st.foul[i] && st.cl[i] < 0) { st.cl[i] = st.pt; rt[i] = Math.max(0.03, (ev.at ?? st.pt) - Math.min(0.2, (p.rtt || 0) / 2000)) + seq++ * 1e-6; env.pads(); if (!st.lock && st.cl.filter(x => x >= 0).length >= st.C) st.lock = st.pt + 0.3; } // 椅子被搶完後再等一下下：網路慢的人其實比較早搖，要算他先
      },
      bot(p) { const i = p.i, b = bt[i]; if (st.ph === 1) { if (st.cl[i] < 0 && st.pt >= b.r) this.input(p, { k: 'shake', p: 0.7, at: b.r }); } else if (st.ph === 0 && !st.foul[i] && st.pt >= b.f) { b.f = b.f < 8.5 && st.t - last[i] > 0.5 ? b.f + 0.25 : 9; this.input(p, { k: 'shake', p: 0.6 }); } }, // 假停頓時，電腦偶爾會被騙到
      update(dt) {
        st.t += dt; st.pt += dt; st.dip = Math.max(0, st.dip - dt); if (st.end) return;
        if (st.ph === 0) { st.wa += dt * 0.95; for (let j = dips.length - 1; j >= 0; j--) if (st.pt >= dips[j]) { dips.splice(j, 1); st.dip = 0.42; env.music('dip'); for (const b of bt) if (rng() < 0.07) b.f = st.pt + 0.1 + rng() * 0.2; } if (st.pt >= st.D) halt(); }
        else if (st.ph === 1) { if ((st.lock && st.pt >= st.lock) || st.pt >= 2.6) settle(); }
        else if (st.pt >= (st.r < 0 ? 0.7 : 2.3)) { if (st.r >= R - 1) { st.end = st.t + 0.8; env.music(false); env.pads(); } else next(); }
      },
      score() { const v = [0, 1].map(t => st.pts[t] + cap[t] * 0.01); return { team: v, show: st.pts.map(String), unit: '分', eps: 0.0005, stat: new Map(ps.map((p, i) => [p, got[i]])), statUnit: '張', statName: '搶到' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, CM = Math.max(...game.plan), rc = c => (c <= 1 ? 0 : Math.max(0.55, (c * 0.86) / TAU)), Rw = Math.max(1.6, (N * 0.85) / TAU, rc(CM) + 1.15), d = 5.6 + Rw * 3.0, v = new T.Vector3();
    const n2 = Math.max(2, 2 * Math.max(team[0].length, team[1].length)), base = p => ((team[p.team].indexOf(p) * 2 + p.team) / n2) * TAU, ang = (st, c) => ((c + 0.5) / st.C) * TAU + st.r * 0.7;
    const floor = V.kit(k => { const n = 16; for (let i = 0; i < n; i++) k.add('paint', new T.RingGeometry(0.2, Rw + 0.85, 5, 1, (i / n) * TAU, TAU / n).rotateX(-Math.PI / 2), null, ['#ffd3de', '#fff1bd', '#cfeaff', '#dcf5c6'][i % 4]); }); floor.position.y = 0.012;
    const halt = V.mesh(new T.CircleGeometry(Rw + 0.85, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ff2a1a', transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), { cast: false }); halt.position.y = 0.02; halt.receiveShadow = false;
    const mkChair = gold => { const k = new V.Kit(3), c = gold ? '#ffd23f' : '#e8b877', c2 = gold ? '#ffe98a' : '#f4d7a6'; k.add(gold ? 'gloss' : 'matte', G.box(0.42, 0.05, 0.42, 0.02), mx(0, 0.245, 0), c2); k.add(gold ? 'gloss' : 'matte', G.box(0.42, 0.36, 0.05, 0.02), mx(0, 0.56, -0.2, -0.1), c2); for (const [x, z] of [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]]) k.add('metal', G.cyl(0.02, 0.02, z < 0 ? 0.74 : 0.24, 6), mx(x, z < 0 ? 0.37 : 0.12, z, z < 0 ? -0.1 : 0), gold ? '#d9a514' : '#8b93a1'); const g = k.build(V.M); g.scale.setScalar(0.001); return V.add(g); };
    const chairs = Array.from({ length: CM }, () => mkChair(false)), gold = mkChair(true);
    // 放音樂的老師和音響：音響上的燈，音樂中是綠的、停了變紅的
    const DX = -(Rw + 1.9), DZ = -Rw * 0.55; V.kit(k => { k.add('matte', G.box(1.9, 0.2, 1.3, 0.04), mx(DX, 0.1, DZ), '#d9b27c'); k.add('gloss', G.box(0.78, 1.15, 0.6, 0.07), mx(DX + 0.5, 0.78, DZ - 0.1), '#2b2f38'); k.add('gloss', G.cyl(0.26, 0.26, 0.05, 20), mx(DX + 0.5, 0.6, DZ + 0.2, Math.PI / 2), '#4b5262'); k.add('gloss', G.cyl(0.15, 0.15, 0.05, 16), mx(DX + 0.5, 1.07, DZ + 0.2, Math.PI / 2), '#4b5262'); });
    const cone = V.mesh(G.cyl(0.17, 0.2, 0.06, 18).rotateX(Math.PI / 2), V.toy({ vertexColors: false, color: '#fbf8f0', roughness: 0.5, key: 'cone' })); cone.position.set(DX + 0.5, 0.6, DZ + 0.24); const lamp = V.mesh(G.ball(0.13, 12, 8), new T.MeshBasicMaterial({ color: '#3fe06a', toneMapped: false }), { cast: false }); lamp.position.set(DX + 0.5, 1.5, DZ - 0.1);
    const dj = V.npc(1), A = ps.map(p => V.actor(p)), P = ps.map(p => new T.Vector3(Math.cos(base(p)) * Rw, 0, Math.sin(base(p)) * Rw)), ry = ps.map(() => 0), cs = chairs.map(() => 0); let gs = 0, red = 0, beat = 0, wasPh = -1; V.light(0, 0, Rw + 3.5);
    const sit = a => a.z().r(0, -0.19, 0.02).j(9, -1.5, 0, 0.1).j(12, -1.5, 0, -0.1).j(10, 1.5).j(13, 1.5).j(3, -0.15, 0, 2.5 + Math.sin(a.t * 9) * 0.2).j(6, -0.15, 0, -2.5 - Math.sin(a.t * 9 + 1) * 0.2).j(4, -0.3).j(7, -0.3).j(2, -0.15);
    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res && st.r >= 0, on = live && st.ph === 0, last = st.r === R - 1, r1 = rc(st.C);
        chairs.forEach((g, c) => { const show = live && !last && c < st.C ? 1 : 0; cs[c] = U.damp(cs[c], show, 9, dt); const a = ang(st, c); g.visible = cs[c] > 0.02; g.scale.setScalar(Math.max(0.001, U.back(cs[c]))); g.position.set(Math.cos(a) * r1, 0, Math.sin(a) * r1); g.rotation.y = Math.PI / 2 - a; });
        gs = U.damp(gs, live && last ? 1 : 0, 9, dt); gold.visible = gs > 0.02; gold.scale.setScalar(Math.max(0.001, U.back(gs) * 1.25)); gold.rotation.y = 0;
        if (on) floor.rotation.y += dt * 0.5; red = U.damp(red, live && st.ph === 1 ? 0.55 : live && st.ph === 2 ? 0.16 : 0, 14, dt); halt.material.opacity = red; lamp.material.color.set(on || !live ? '#3fe06a' : '#ff2a1a'); beat += dt * (on && st.dip <= 0 ? 7.2 : 0); cone.scale.setScalar(1 + (on && st.dip <= 0 ? Math.max(0, Math.sin(beat)) * 0.22 : 0));
        if (dt && mode === 'play' && live && st.ph !== wasPh) { if (st.ph === 1) V.stage.flash(0.35, [1, 0.5, 0.45]); wasPh = st.ph; }
        ps.forEach((p, i) => {
          const a = A[i], th = base(p) + (live ? st.wa : 0), cl = live ? st.cl[i] : -1, seat = live ? st.seat[i] : -1; let x = Math.cos(th) * Rw, z = Math.sin(th) * Rw, face = -th, k = 10; a.update(dt);
          if (res) { const j = team[p.team].indexOf(p), s = p.team ? 1 : -1, w = info.win < 0 || info.win === p.team; x = s * (0.7 + (j % 4) * Math.min(1.05, (Rw + 1.4) / 4)); z = 1.2 - Math.floor(j / 4) * 1.2; face = 0; w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; }
          else if (rest) { face = Math.PI / 2 - th; a.idle(0.6); a.face = V.FACE.idle; } // 還沒開始：面向外站一圈
          else if (st.foul[i]) { x *= 1 + 0.55 / Rw; z *= 1 + 0.55 / Rw; face = Math.PI / 2 - th; a.slump(); a.face = V.FACE.sad; }
          else if (st.ph === 0 || st.r < 0) { if (st.dip > 0.1) { a.shock(); a.face = V.FACE.shock; } else { a.run(st.wa * Rw * 3.3 + i * 2.1, 0.4, 0.03).r(0, Math.abs(Math.sin(beat * 0.5 + i)) * 0.05); a.face = V.FACE.happy; } }
          else if (seat >= 0) { const c = ang(st, seat), rr = last ? 0 : r1; x = Math.cos(c) * rr + (last ? 0 : Math.cos(c) * 0.04); z = Math.sin(c) * rr + (last ? 0.06 : Math.sin(c) * 0.04); face = last ? 0 : Math.PI / 2 - c; sit(a).r(0, last ? 0.07 : 0); a.face = V.FACE.happy; k = 16; }
          else if (cl >= 0) { // 搖了：往圈內衝。公布後沒坐到的，一屁股坐在地上
            const rr = Math.max((last ? 0 : r1) + (st.ph === 2 ? 0.82 : 0.55), (N * 0.5) / TAU); x = Math.cos(th) * rr; z = Math.sin(th) * rr; /* 各自從自己的方向衝進去，沒坐到的人才不會疊成一堆 */ face = Math.atan2(-x, -z) + (st.ph === 2 ? Math.PI : 0); k = 13;
            if (st.ph === 2) { a.fall(U.sat(st.pt / 0.25), -1); a.face = V.FACE.dizzy; } else { a.run(st.t * 17 + i, 0.95, 0.3); a.face = V.FACE.effort; }
          } else { face = Math.atan2(-x, -z); st.ph === 2 ? a.slump() : a.idle(1.6); a.face = st.ph === 2 ? V.FACE.sad : V.FACE.shock; } // 還沒反應過來
          const q = P[i]; q.x = U.damp(q.x, x, k, dt); q.z = U.damp(q.z, z, k, dt); ry[i] = U.angDamp(ry[i], face, 12, dt); a.at(q.x, 0, q.z, ry[i]); a.apply(dt);
        });
        dj.update(dt); dj.at(DX - 0.45, 0.2, DZ + 0.1, 0.5); if (res) dj.cheer(5); else if (on) dj.idle(1).j(6, -2.6 + Math.sin(beat) * 0.3, 0, -0.5).j(7, -0.4).r(0, Math.abs(Math.sin(beat * 0.5)) * 0.06); else dj.idle(0.3).j(3, -1.5, 0, 0.3).j(6, -1.5, 0, -0.3).j(4, -0.2).j(7, -0.2); dj.face = on ? V.FACE.happy : V.FACE.focus; dj.apply(dt);
        if (dt && on && st.dip <= 0 && Math.sin(beat) > 0.96 && env.rng() < 0.5) { const w = V.w(DX + 0.5, 1.5, DZ + 0.3); V.fx.pop(w.x, w.y, w.z, ['#ff5fa2', '#ffd23f', '#58c4ff'][Math.floor(env.rng() * 3)], 2, { v: 1.1, up: 2.2, g: 1.5 }); }
        V.world.excite = rest ? 0.12 : res ? 0.9 : st.ph === 1 ? 1 : last ? 0.8 : 0.4;
      },
      cam(st, mode) { V.lens(d, 16, 0.3); if (mode === 'result') return V.shot([0, 1.8, 6.2 + Rw], [0, 1.15, 0.6], 42); if (mode === 'title' || mode === 'try') return V.shot([Math.sin(st.t * 0.3) * 0.5 - 0.7, 0.45 + d * 0.5, -0.5 + d * 0.866], [-0.7, 0.45, -0.5], 30); const e = Math.min(0.63, 7.4 / d); return V.shot([Math.sin(st.t * 0.16) * 0.3 - 0.7, 0.45 + d * e, -0.55 + d * Math.sqrt(1 - e * e)], [-0.7, 0.45, -0.55], 30); }, /* 人多的時候鏡頭放低一點，才不會鑽進操場上空的萬國旗 */ names: true, // 長鏡頭從斜上方看：前排的人才不會擋住整個畫面
    };
  },
};
