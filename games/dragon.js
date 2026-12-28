// 旱地龍舟：全隊坐上紙箱龍舟，聽鼓聲，一拍划一下。全隊划得越齊船越快，亂划會互相打槳、船變慢。
// 街機邏輯：節奏對拍、連續完美有加成（每個人自己的連段，全隊平均）、落後的船順風追得上、最後衝刺鼓聲加快。
const LEN = 40, GAIN = 0.94, SEAT = 0.82, HEAD = 1.75;
export default {
  id: 'dragon', name: '旱地龍舟', tag: '跟著鼓聲一起划', mode: 'swing', tap: '划！', secs: 48, time: 'golden', at: '16:20', place: { x: 0, z: 1, ry: 0 }, replay: false,
  how: '聽鼓聲，一拍揮一下手機。全隊划得越齊，船越快',
  awards: [['神槳手獎', 'onbeat', 22, n => `龍舟踩準 ${n} 拍`], ['各划各的獎', 'offbeat', 9, n => `龍舟划錯拍 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), Z = () => ps.map(() => 0);
    // lb／nb：上一拍、下一拍的時間；bi：第幾拍。船的位置＝from＋gain×（這一拍走到哪了）。sw：每個人上一槳到現在多久，ql：那一槳的評價（1 完美、0.6 不錯、負的是亂拍）
    const st = { t: 0, lb: -9, nb: 1.5, bi: 0, iv: 0.86, sprint: false, end: 0, first: -1, from: [0, 0], gain: [0, 0], te: [0, 0], combo: [0, 0], done: [0, 0], sw: ps.map(() => 9), ql: Z() };
    let qa = Z(), qb = Z(), na = Z(), nbn = Z(), judged = true; const cnt = Z(), streak = Z(), off = Z(), plan = ps.map(() => 99), bt = ps.map(() => ({ s: 0.045 + rng() * 0.085 }));
    const pos = t => (st.done[t] ? LEN : Math.min(LEN, st.from[t] + st.gain[t] * K.easeOut((st.t - st.te[t]) / Math.max(0.3, st.iv))));
    const sched = () => { ps.forEach((p, i) => { plan[i] = rng() < 0.04 ? 99 : st.nb + 0.04 + K.gauss(rng) * bt[i].s; }); }; // 電腦：每一拍前後差個幾十毫秒，偶爾漏一拍
    const judge = () => { // 一拍結束：算全隊這一拍划得多齊，決定船往前衝多少
      judged = true; const d = [pos(0), pos(1)];
      for (const t of [0, 1]) { if (st.done[t]) continue; let P = 0, hot = 0; for (const p of team[t]) { if (!na[p.i]) streak[p.i] = 0; P += qa[p.i] / n[t]; hot += Math.min(6, streak[p.i]) / n[t]; } st.combo[t] = P >= 0.78 ? st.combo[t] + 1 : 0; const c = st.combo[t], wind = 1 + K.clamp((d[1 - t] - d[t]) / 20, 0, 0.2); // 加成看每個人自己連續完美幾拍，再全隊平均：人多人少都一樣公平
        st.from[t] = d[t]; st.te[t] = st.t; st.gain[t] = GAIN * (0.2 + 0.8 * Math.max(0, P)) * (1 + hot * 0.04) * wind; if (c >= 2 && team[t][0]) { env.pop(team[t][0], `齊！×${c}`, c >= 4 ? 'big' : 'good'); env.sfx('ding'); } }
      sched();
    };
    sched();
    return {
      st, get over() { return st.end > 0 && st.t >= st.end; }, pos,
      hud: () => ({ a: Math.floor(pos(0)), b: Math.floor(pos(1)), unit: '公尺', tag: st.sprint ? '最後衝刺' : '', say: st.bi ? (st.bi % 2 ? '嘿' : '咻') : '預備', tone: st.bi ? (st.bi % 2 ? '' : 'white') : 'dark' }),
      pad(p) { return st.done[p.team] ? { mode: 'idle', big: '到', tone: 'win', hint: st.first === p.team ? '第一個衝過終點！' : '划到終點了！' } : { mode: 'swing', tap: '划！', big: '划', tone: st.sprint ? 'next' : 'go', hint: st.sprint ? '最後衝刺！鼓聲變快了' : '聽鼓聲，一拍揮一下' }; },
      input(p, ev) {
        if (ev.k !== 'swing' || st.done[p.team]) return; const i = p.i, te = (ev.at ?? st.t) - 0.04 - Math.min(0.2, (p.rtt || 0) / 2000), ea = te - st.lb, eb = te - st.nb, late = Math.abs(ea) <= Math.abs(eb), raw = late ? ea : eb, err = raw - off[i], a = Math.abs(err); st.sw[i] = 0; if (Math.abs(raw) < 0.25) off[i] = K.clamp(off[i] + (raw - off[i]) * 0.2, -0.1, 0.1); // 自動校正每支手機固定慢多少
        const q = a <= 0.09 ? 1 : a <= 0.2 ? 0.6 : -0.3, arr = late && !judged ? qa : qb, num = late && !judged ? na : nbn; // 太晚才到的算在下一拍頭上（而且一定是亂拍）
        if (num[i]++) { arr[i] = Math.max(-0.5, arr[i] - 0.25); st.ql[i] = -0.3; streak[i] = 0; env.fx(p, 'bad', '一拍划一下就好'); env.note(p, 'offbeat'); return; } // 一拍只算一下，亂揮會扣
        arr[i] = late && judged ? -0.3 : q; st.ql[i] = arr[i]; if (arr[i] > 0) { cnt[i]++; if (q === 1) streak[i]++; env.note(p, 'onbeat'); env.fx(p, 'good', q === 1 ? (streak[i] >= 3 ? `完美 ×${streak[i]}` : '完美！') : '不錯'); } else { streak[i] = 0; env.note(p, 'offbeat'); env.fx(p, 'bad', err < 0 ? '太早了' : '太晚了'); }
      },
      bot(p) { if (st.t >= plan[p.i]) { const at = plan[p.i]; plan[p.i] = 99; this.input(p, { k: 'swing', p: 0.7, at }); } },
      update(dt) {
        st.t += dt; for (let i = 0; i < ps.length; i++) st.sw[i] += dt; const live = !(st.end && st.t > st.end - 0.2);
        if (live && !judged && st.t >= (st.lb + st.nb) / 2) judge();
        if (live && st.t >= st.nb) { // 鼓聲：咚
          st.lb = st.nb; st.bi++; const lead = Math.max(pos(0), pos(1)); if (!st.sprint && lead >= LEN * 0.7) { st.sprint = true; env.sfx('boost'); env.pads(); } st.iv = K.lerp(0.86, 0.62, K.sat(st.t / 26)) * (st.sprint ? 0.84 : 1); st.nb = st.lb + st.iv; qa = qb; na = nbn; qb = Z(); nbn = Z(); judged = false; env.sfx('drum');
        }
        for (const t of [0, 1]) if (!st.done[t] && st.from[t] + st.gain[t] * K.easeOut((st.t - st.te[t]) / Math.max(0.3, st.iv)) >= LEN) { st.done[t] = st.t; if (st.first < 0) { st.first = t; st.end = st.t + 1.7; env.sfx('win'); } else env.sfx('good'); env.pads(); }
      },
      score() { const v = [0, 1].map(t => (st.done[t] ? LEN + (st.first === t ? 6 : 2) : pos(t))); const dp = st.done[0] && st.done[1] && st.done[0].toFixed(1) === st.done[1].toFixed(1) ? 2 : 1; return { team: v, show: [0, 1].map(t => (st.done[t] ? st.done[t].toFixed(dp) + '秒' : Math.floor(pos(t)) + '公尺')), eps: 0.05, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '拍', statName: '踩準' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, LZ = [-1.75, 1.75], X0 = -LEN / 2, len = t => HEAD + SEAT * Math.max(1, team[t].length) + 0.75, big = Math.max(len(0), len(1)), v = new T.Vector3(), v2 = new T.Vector3(), DN = new T.Vector3(0, -1, 0);
    V.kit(k => { // 畫在草地上的「河道」、起點終點線、終點門
      k.add('paint', new T.PlaneGeometry(LEN + big + 8, 6.6).rotateX(-Math.PI / 2), mx(X0 + (LEN - big + 2) / 2, 0.012, 0), '#63bdf2'); for (const z of LZ) for (let i = 0; i < 26; i++) k.add('paint', new T.PlaneGeometry(0.7, 0.07).rotateX(-Math.PI / 2), mx(X0 - big + 1 + i * 2.2 + (z > 0 ? 0.9 : 0), 0.02, z + (i % 3 - 1) * 0.8), '#d8f1ff'); for (let i = 0; i < 30; i++) k.add('paint', new T.PlaneGeometry(0.9, 0.09).rotateX(-Math.PI / 2), mx(X0 - big + i * 1.9, 0.021, 0), '#ffffff');
      for (const [x, c] of [[X0, '#ffffff'], [X0 + LEN, '#ffd23f']]) k.add('paint', new T.PlaneGeometry(0.22, 6.6).rotateX(-Math.PI / 2), mx(x, 0.024, 0), c);
      for (const z of [-3.9, 3.9]) { k.add('gloss', G.cyl(0.07, 0.09, 3.9, 10), mx(X0 + LEN, 1.95, z), '#fbf8f0'); k.add('gloss', G.ball(0.15), mx(X0 + LEN, 3.98, z), '#ffd23f'); } for (let i = 0; i < 16; i++) k.add('matte', G.box(0.09, 0.5, 7.8 / 16, 0), mx(X0 + LEN, 3.5, -3.9 + (i + 0.5) * (7.8 / 16)), i % 2 ? '#2b2f38' : '#fbf8f0');
    });
    // 龍舟：龍頭、鼓、一人一格的船身、尾巴。船頭在自己座標的 x=0，往 +X 開
    const boats = [0, 1].map(t => { const m = Math.max(1, team[t].length), L = len(t), c = t ? '#fbf8f0' : '#e2362a', c2 = t ? '#2f6fc4' : '#ffd23f', c3 = t ? '#8fc1ff' : '#ff8a4a';
      const g = V.kit(k => {
        k.add('matte', G.box(L - 0.5, 0.42, 0.66, 0.06), mx(0.55 - L / 2, 0.37, 0), c, { ao: 0.2 }); k.add('matte', G.box(L - 0.4, 0.06, 0.72, 0.02), mx(0.55 - L / 2, 0.6, 0), c2);
        for (let x = 0.2; x > 0.8 - L; x -= 0.34) for (const s of [-1, 1]) k.add('matte', G.cyl(0.13, 0.13, 0.03, 10), mx(x, 0.36 + (Math.round(x / 0.34) % 2 ? 0.05 : -0.05), s * 0.335, Math.PI / 2), Math.round(x / 0.34) % 2 ? c2 : c3); // 鱗片
        for (let x = 0; x > 1 - L; x -= SEAT) for (const s of [-1, 1]) k.add('gloss', G.cyl(0.14, 0.14, 0.07, 12), mx(x - 0.3, 0.14, s * 0.3, Math.PI / 2), '#2b2f38'); // 輪子：這是旱地龍舟
        k.add('matte', G.box(0.34, 0.75, 0.4, 0.08), mx(0.55, 0.8, 0, 0, 0, -0.5), c, { ao: 0.1 }); k.add('matte', G.box(0.66, 0.5, 0.56, 0.1), mx(0.98, 1.2, 0), c); k.add('matte', G.box(0.46, 0.26, 0.46, 0.07), mx(1.42, 1.1, 0), c); k.add('matte', G.box(0.4, 0.09, 0.4, 0.03), mx(1.4, 0.9, 0, 0, 0, -0.22), c2); // 龍頭、嘴
        for (const s of [-1, 1]) { k.add('gloss', G.ball(0.1), mx(1.08, 1.4, s * 0.25), '#ffffff'); k.add('gloss', G.ball(0.05), mx(1.14, 1.41, s * 0.3), '#1b1b22'); k.add('gloss', G.cone(0.06, 0.34, 7), mx(0.8, 1.6, s * 0.17, 0, 0, 0.5), c2); k.add('gloss', G.ball(0.04), mx(1.62, 1.16, s * 0.12), '#1b1b22'); k.add('gloss', G.cyl(0.012, 0.012, 0.5, 5), mx(1.6, 1.0, s * 0.3, s * 0.9, 0, 0.9), c2); }
        for (let i = 0; i < 4; i++) k.add('gloss', G.cone(0.1, 0.24, 6), mx(0.92 - i * 0.2, 1.52 - i * 0.02, 0, 0, 0, 0.35), c3); // 背鰭
        k.add('gloss', G.cyl(0.29, 0.25, 0.36, 18), mx(-0.86, 0.82, 0), '#b3261c'); k.add('matte', G.cyl(0.3, 0.3, 0.03, 18), mx(-0.86, 1.01, 0), '#fff4d6'); // 鼓
        const tx = 0.55 - L + 0.3; k.add('matte', G.box(0.5, 0.2, 0.3, 0.06), mx(tx - 0.1, 0.72, 0, 0, 0, -0.75), c); k.add('matte', G.box(0.42, 0.16, 0.24, 0.05), mx(tx - 0.34, 1.02, 0, 0, 0, -1.15), c); k.add('gloss', G.cone(0.14, 0.4, 7), mx(tx - 0.42, 1.36, 0, 0, 0, 0.25), c2); // 尾巴
      }); return g; });
    const flat = g => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k); return q; }, padG = T.mergeGeometries([G.cyl(0.018, 0.018, 0.78, 6).translate(0, -0.39, 0), G.box(0.15, 0.3, 0.025, 0.01).translate(0, -0.9, 0), G.cyl(0.02, 0.02, 0.13, 6).rotateX(Math.PI / 2)].map(flat)), padM = [0, 1].map(t => V.toy({ vertexColors: false, color: t ? '#2f6fc4' : '#ffd23f', roughness: 0.45, key: 'pad' }));
    const A = ps.map(p => V.actor(p)), PD = ps.map((p, i) => { const m = new T.Mesh(padG, padM[p.team]); m.castShadow = true; A[i].g.add(m); return m; }), dr = [0, 1].map(t => V.npc(t ? 3 : 0)), stickG = G.cyl(0.014, 0.02, 0.3, 6).translate(0, -0.2, 0.03), stickM = V.toy({ vertexColors: false, color: '#f4d7a6', roughness: 0.5, key: 'stk' });
    for (const a of dr) for (const b of [5, 8]) { const m = new T.Mesh(stickG, stickM); m.castShadow = true; a.bones[b].add(m); }
    const was = ps.map(() => 9), bx = [X0, X0], side = p => (team[p.team].indexOf(p) % 2 ? 1 : -1); let cx = X0, gap = 0, wasBi = 0, fin = 0, wasC = [0, 0];
    // 槳在選手自己座標裡的位置：握把在胸前，槳葉從前面入水、往後划、抬起來回到前面
    const stroke = (m, s, u) => { const o = U.lerp(0.5, 0.42, U.sat(u * 6) * (1 - U.sat((u - 0.6) * 4))); let y, z; if (u < 0.6) { const e = u / 0.6; z = U.lerp(0.52, -0.34, U.easeIO(e)); y = 0.2 + 0.05 * Math.abs(e - 0.5); } else { const e = U.sat((u - 0.6) / 0.4); z = U.lerp(-0.34, 0.3, U.easeIO(e)); y = 0.2 + 0.4 * Math.sin(e * Math.PI * 0.75); } m.position.set(s * 0.07, 0.9, 0.2); v.set(s * o, y, z).sub(m.position).normalize(); m.quaternion.setFromUnitVectors(DN, v); };
    V.light(X0, 0, 12);
    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, ph = st.bi ? U.sat((st.t - st.lb) / Math.max(0.3, st.nb - st.lb)) : 1;
        for (const t of [0, 1]) {
          const x = (bx[t] = X0 + (rest ? 0 : game.pos(t))), z = LZ[t], bob = live ? Math.sin(st.t * 5 + t * 2) * 0.012 + (st.t - st.te[t] < 0.25 ? Math.sin(((st.t - st.te[t]) / 0.25) * Math.PI) * 0.03 : 0) : 0; boats[t].position.set(x, bob, z); boats[t].rotation.z = live && st.t - st.te[t] < 0.3 ? Math.sin(((st.t - st.te[t]) / 0.3) * Math.PI) * 0.012 : 0;
          const d = dr[t]; d.update(dt); d.at(x - 0.3, 0.32 + bob, z, -Math.PI / 2); // 鼓手：下一拍快到的時候把鼓棒舉高，剛好在拍子上敲下去
          if (res) { const w = info.win < 0 || info.win === t; w ? d.cheer() : d.slump(); d.face = w ? V.FACE.happy : V.FACE.sad; }
          else { const up = rest || st.done[t] ? 0.3 : ph < 0.12 ? ph / 0.12 : ph < 0.62 ? 1 : 1 - ((ph - 0.62) / 0.38) ** 2; d.z().j(3, -1.05 - up * 1.25, 0, 0.12).j(6, -1.05 - up * 1.25, 0, -0.12).j(4, -0.5 + up * 0.2).j(7, -0.5 + up * 0.2).j(1, 0.22 - up * 0.2).j(2, -0.1).j(9, -0.3).j(12, -0.3).j(10, 0.5).j(13, 0.5); d.kk = 34; d.face = st.combo[t] >= 2 ? V.FACE.happy : V.FACE.effort; }
          d.apply(dt);
          team[t].forEach((p, j) => {
            const i = p.i, a = A[i], m = PD[i], s = side(p), sw = live ? st.sw[i] : 9, u = U.sat(sw / 0.46), q = live ? st.ql[i] : 0; a.update(dt); a.at(x - HEAD - SEAT * j, 0.15 + bob, z, Math.PI / 2); m.visible = !res;
            if (res) { const w = info.win < 0 || info.win === t; w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; a.apply(dt); return; }
            const lean = u < 0.6 ? U.lerp(0.42, -0.06, u / 0.6) : U.lerp(-0.06, 0.12, (u - 0.6) / 0.4); a.z().j(1, lean, -s * 0.22 * (1 - u)).j(2, -lean * 0.6).j(9, -1.2, 0, 0.1).j(12, -1.2, 0, -0.1).j(10, 1.3).j(13, 1.3); a.kk = 30; a.face = st.done[t] ? V.FACE.happy : sw < 0.6 ? (q < 0 ? V.FACE.dizzy : V.FACE.effort) : V.FACE.focus; stroke(m, s, u < 1 ? u : 1);
            a.apply(dt); a.g.updateMatrixWorld(true); a.grab(-s, m.localToWorld(v.set(0, 0, 0))); a.grab(s, m.localToWorld(v.set(0, -0.36, 0)));
            if (dt && mode === 'play' && sw < was[i]) { m.localToWorld(v2.set(0, -0.95, 0)); V.fx.pop(v2.x, 0.12, v2.z, q > 0 ? '#bfe9ff' : '#ffffff', q === 1 ? 9 : q > 0 ? 5 : 2, { v: 1.5, up: 2.2, g: 7 }); } was[i] = sw; // 槳入水的水花：划得越準越大
          });
          if (dt && mode === 'play' && st.combo[t] > wasC[t] && st.combo[t] >= 2) { const w = V.w(x - 0.86, 0, z); V.fx.ring(w.x, w.z, t ? '#8fc1ff' : '#ffd23f', 2.4, 0.06, 0.5); } wasC[t] = st.combo[t];
        }
        if (dt && mode === 'play' && st.bi !== wasBi) { wasBi = st.bi; for (const t of [0, 1]) if (!st.done[t]) { const w = V.w(bx[t] - 0.86, 1.06, LZ[t]); V.fx.pop(w.x, w.y, w.z, '#fff4d6', 4, { v: 1.1, up: 1.4 }); } }
        if (dt && mode === 'play' && st.first >= 0 && !fin) { fin = 1; const w = V.w(X0 + LEN, 3.4, 0); V.fx.confetti(w.x, w.y, w.z, 150, 8, { up: 1 }); V.stage.flash(0.35); } if (st.first < 0) fin = 0;
        const hi = Math.max(bx[0], bx[1]), lo = Math.min(bx[0], bx[1]); gap = U.damp(gap, Math.min(9, hi - lo), 3, dt); cx = hi - (big + gap) / 2 + 0.85; /* 畫面中心：從落後那條船的尾巴到領先那條船的龍頭，取中間 */ V.light(cx, 0, big / 2 + 6); V.world.excite = rest ? 0.12 : res ? 0.9 : st.sprint ? 1 : 0.45;
      },
      cam(st, mode) { const W = (big + gap + 1.7) / 2 + 0.7, D = Math.max(9.5, W / 0.43), hi = Math.max(bx[0], bx[1]); V.lens(D, 18, 0.25); if (mode === 'result') return V.shot([hi + 6.4, 2.5, 0.5], [hi - 3, 1.15, 0], 44); if (mode === 'title' || mode === 'try') return V.shot([cx + 1.6 + Math.sin(st.t * 0.3) * 0.5, 0.9 + D * 0.3, D * 0.9], [cx, 0.1, 0.9], 30); return V.shot([cx + 1.6, 0.9 + D * 0.38, D * 0.92], [cx - 0.1, 0.5, 0.35], 30); }, names: true, // 長鏡頭從側前方看：兩條船大小才不會差太多。結果畫面從終點門外往回看
      end() { padG.dispose(); padM.forEach(m => m.dispose()); stickG.dispose(); stickM.dispose(); },
    };
  },
};
