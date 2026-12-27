// 老師說：老師喊口令，有「老師說」才照做；沒說就做，算被騙。口令一題比一題快。
// 街機邏輯：一題只考一個動作、兩秒內分對錯、夾陷阱題、節奏越來越快。
const ACT = { shake: '搖一搖', swing: '揮一下', left: '往左倒', right: '往右倒', still: '不要動' }, KEYS = Object.keys(ACT);
export default {
  id: 'simon', name: '老師說', tag: '沒說的不能做', mode: 'shake', secs: 48, time: 'morning', at: '09:00', place: { x: 0, z: -3, ry: Math.PI }, replay: false,
  how: '有「老師說」才照做。沒說就做，算被騙',
  awards: [['最聽話獎', 'obey', 8, n => `老師說答對 ${n} 題`], ['最好騙獎', 'fooled', 2, n => `被老師騙了 ${n} 次`]],

  make(env) {
    const { ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), Z = () => ps.map(() => 0);
    // ph：0 等下一題、1 作答中、2 公布。r：每個人這一題的結果（0 還沒、1 對、2 錯），rt：結果出來多久了
    const st = { t: 0, ph: 0, pt: 0, k: 0, act: 'shake', real: true, W: 2.6, r: Z(), rt: Z(), e: Z(), sw: Z(), x: Z() };
    const ok = Z(), sh = Z(), x0 = Z(), good = [0, 0], plan = ps.map(() => ({ t: 9, n: 0, bad: false })), bt = ps.map(() => ({ d: 0.45 + rng() * 0.55, g: 0.1 + rng() * 0.26 })); let judged = 0, last = '', fakes = 0, any = false;
    const grace = p => 0.3 + Math.min(0.3, (p.rtt || 0) / 1000); // 題目剛出來的緩衝：上一題的動作還沒收完不算
    const pass = p => { const i = p.i; if (st.r[i]) return; st.r[i] = 1; st.rt[i] = 0; ok[i]++; env.pop(p, st.real ? '答對' : '沒上當', 'good'); env.fx(p, 'good', st.real ? '答對！' : '沒上當！'); if (st.real) env.note(p, 'obey'); env.pads(); };
    const fail = (p, why) => { const i = p.i; if (st.r[i]) return; st.r[i] = 2; st.rt[i] = 0; any = true; env.pop(p, why, 'bad'); env.fx(p, 'bad', why); if (why === '被騙了') env.note(p, 'fooled'); env.pads(); };
    const moved = p => { if (st.ph !== 1 || st.r[p.i] || st.pt < grace(p)) return; if (!st.real) fail(p, '被騙了'); else if (st.act === 'still') fail(p, '動了'); };
    const next = () => {
      let a; do { a = KEYS[Math.floor(rng() * KEYS.length)]; } while (a === last || (a === 'still' && st.k < 2)); last = a; st.k++;
      let real = st.k <= 2 || a === 'still' || rng() < 0.62; if (!real && fakes >= 2) real = true; fakes = real ? 0 : fakes + 1; any = false; // 前兩題一定是真的；「不要動」只出真的；陷阱不連出三題
      Object.assign(st, { ph: 1, pt: 0, act: a, real, W: Math.max(1.5, 2.7 - 0.1 * st.k) });
      ps.forEach((p, i) => { st.r[i] = 0; sh[i] = 0; x0[i] = st.x[i]; const b = bt[i], q = plan[i]; q.n = 0; q.bad = real && (a === 'left' || a === 'right') && rng() < 0.05; q.t = real ? (a !== 'still' && rng() < 0.92 ? b.d * (0.7 + rng() * 0.6) : 9) : rng() < b.g ? b.d * (0.6 + rng() * 0.5) : 9; });
      env.sfx('beep'); env.say(real ? `老師說，${ACT[a]}` : `${ACT[a]}！`); env.pads();
    };
    const close = () => { for (const p of ps) { if (!st.r[p.i]) { if (!st.real || st.act === 'still') pass(p); else fail(p, '太慢'); } if (st.r[p.i] === 1) good[p.team]++; } judged++; st.ph = 2; st.pt = 0; env.sfx(any ? (st.real ? 'bad' : 'red') : 'good'); env.pads(); };
    const pct = t => (judged ? (good[t] / (n[t] * judged)) * 100 : 0);
    return {
      st, get over() { return false; },
      hud: () => ({ a: Math.min(99, Math.round(pct(0))), b: Math.min(99, Math.round(pct(1))), unit: '%', tag: st.ph && st.real ? '老師說' : '', say: st.ph === 0 ? '預備' : st.ph === 2 && !st.real ? '沒說喔' : ACT[st.act], tone: st.ph === 0 ? 'dark' : st.ph === 2 ? (st.real ? 'white' : 'stop') : '' }),
      pad(p) { const r = st.r[p.i]; return st.ph === 0 ? { mode: 'any', big: '聽', hint: '有「老師說」才照做' } : r === 1 ? { mode: 'any', big: '對', tone: 'win', hint: '這題過關' } : r === 2 ? { mode: 'any', big: '錯', tone: 'stop', hint: st.real ? '這題沒過' : '沒有「老師說」就不能做' } : { mode: 'any', big: '？', tone: 'next', hint: '看大螢幕，快決定' }; },
      input(p, ev) {
        const i = p.i; if (ev.k === 'shake') st.e[i] = Math.min(1, st.e[i] + 0.4); else if (ev.k === 'swing') st.sw[i] = 0.45; if (st.ph !== 1 || st.r[i]) return;
        if (ev.k === 'shake') { if (++sh[i] < 2) return; if (st.real && st.act === 'shake') pass(p); else moved(p); } // 至少兩下才算搖，免得手抖一下就中
        else if (ev.k === 'swing') { if (st.real && st.act === 'swing') pass(p); else if (!(st.real && st.act === 'shake')) moved(p); }
      },
      analog(p, a) {
        const i = p.i; st.x[i] = a.x; if (st.ph !== 1 || st.r[i]) return;
        if (st.real && (st.act === 'left' || st.act === 'right')) { const want = st.act === 'left' ? -1 : 1; if (a.x * want > 0.45) pass(p); else if (a.x * want < -0.6 && st.pt > grace(p)) fail(p, '反了'); }
        else if ((Math.abs(a.x) > 0.5 && Math.abs(a.x - x0[i]) > 0.4) || (st.real && st.act === 'still' && a.n > 0.85)) moved(p); // 回正不算動，往外倒才算
      },
      bot(p) {
        const i = p.i, q = plan[i], a = st.act; if (st.ph !== 1 || st.r[i] || st.pt < q.t) return;
        if (a === 'shake') { if (st.pt > q.t + q.n * 0.12) { q.n++; this.input(p, { k: 'shake', p: 0.6 }); } } else if (a === 'swing') { q.t = 9; this.input(p, { k: 'swing', p: 0.6 }); } else if (a !== 'still') { q.t = 9; this.analog(p, { x: (a === 'left' ? -1 : 1) * (q.bad ? -0.85 : 0.85), n: 0.3 }); }
      },
      update(dt) {
        st.t += dt; st.pt += dt; for (let i = 0; i < ps.length; i++) { st.e[i] *= Math.exp(-dt * 4); st.sw[i] = Math.max(0, st.sw[i] - dt); st.rt[i] += dt; }
        if (st.ph === 0) { if (st.pt > (st.k ? 0.8 : 1.3)) next(); }
        else if (st.ph === 1) { if (st.pt > st.W || (st.real && st.act !== 'still' && st.pt > 0.8 && st.r.every(Boolean))) close(); } // 大家都答完就提早公布，節奏才快
        else if (st.pt > 1.05) { st.ph = 0; st.pt = 0; for (const p of ps) if (p.bot) st.x[p.i] = 0; env.pads(); }
      },
      score() { const v = [pct(0), pct(1)]; return { team: v, show: v.map(x => Math.round(x) + '%'), eps: 0.5, stat: new Map(ps.map((p, i) => [p, ok[i]])), statUnit: '題', statName: '答對' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, big = Math.max(team[0].length, team[1].length, 1), cols = Math.min(4, big), AIS = 0.95 + 0.45 * U.sat((5 - big) / 4), half = AIS + (cols - 1) * 0.98 + (big > 4 ? 0.49 : 0) + 0.7, D = U.clamp(half / 0.66 + 2.3, 7, 11), v = new T.Vector3();
    const slot = p => { const j = team[p.team].indexOf(p), s = p.team ? 1 : -1, row = Math.floor(j / 4); return [s * (AIS + (j % 4) * 0.98 + (row % 2) * 0.49), -row * 1.4]; }; // 紅隊站左邊、白隊站右邊，中間留走道給老師
    V.kit(k => { k.add('matte', G.box(1.15, 0.22, 1.0, 0.04), mx(0, 0.11, 2.3), '#d9b27c'); k.add('matte', G.box(0.9, 0.11, 0.34, 0.03), mx(0, 0.055, 2.98), '#c79a62'); for (const p of ps) { const [x, z] = slot(p); k.add('paint', new T.RingGeometry(0.3, 0.37, 24).rotateX(-Math.PI / 2), mx(x, 0.02, z), p.team ? '#ffffff' : '#ffd0c8'); } });
    const A = ps.map(p => V.actor(p)), tch = V.npc(4), horn = new T.Mesh(G.lathe([[0.028, 0], [0.04, 0.1], [0.15, 0.36], [0.165, 0.38]], 18), V.toy({ vertexColors: false, color: '#e2362a', roughness: 0.35, side: T.DoubleSide, key: 'horn' })); horn.castShadow = true; horn.rotation.x = Math.PI / 2; horn.position.set(0, 0.19, 0.31); tch.bones[2].add(horn); V.light(0, 0.6, Math.max(7, half + 2.5));
    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', act = st.ph > 0 && !rest && !res ? st.act : '';
        ps.forEach((p, i) => {
          const a = A[i], [x, z] = slot(p); a.update(dt); a.at(x, 0, z, 0); let lean = 0;
          if (res) { const w = info.win < 0 || info.win === p.team; w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; }
          else if (rest) { a.idle(); a.face = V.FACE.idle; }
          else {
            const r = st.r[i], e = st.e[i]; lean = -st.x[i] * 0.46; // 手機往哪邊倒，畫面上的人就往哪邊倒
            if (r === 2 && st.rt[i] < 0.7) { a.shock(); a.face = V.FACE.shock; } else if (r === 2) { a.slump(); a.face = V.FACE.dizzy; lean *= 0.3; }
            else if (st.sw[i] > 0) { a.toss(1 - st.sw[i] / 0.45); a.face = V.FACE.effort; }
            else if (e > 0.12) { a.jump(0.25 + 0.6 * e).r(0, Math.abs(Math.sin(st.t * 13 + i)) * 0.22 * e); a.face = V.FACE.effort; }
            else { a.idle(0.4); a.face = r === 1 ? V.FACE.happy : V.FACE.focus; }
          }
          a.g.rotation.z = U.damp(a.g.rotation.z, lean, 12, dt); a.apply(dt);
        });
        // 老師每一題都會自己做一次（陷阱題也做，就是要騙你）
        tch.update(dt); res ? tch.at(0, 0, -1.5, 0) : tch.at(0, 0.22, 2.3, Math.PI - 0.55); let tl = 0; // 比完了：老師走到學生後面一起歡呼，不擋鏡頭
        if (res) tch.cheer(5); else if (act === 'shake') tch.jump(0.6).r(0, Math.abs(Math.sin(st.t * 12)) * 0.2); else if (act === 'swing') tch.toss((st.pt * 1.5) % 1); else if (act === 'left' || act === 'right') { tch.idle(0.3); tl = act === 'left' ? -0.42 : 0.42; } else if (act === 'still') tch.idle(0).j(6, -1.5, 0, -0.2).j(7, -0.15); else tch.idle(0.6);
        tch.g.rotation.z = U.damp(tch.g.rotation.z, tl, 10, dt); tch.face = V.FACE.happy; tch.apply(dt); if (!res) { tch.g.updateMatrixWorld(true); tch.grab(1, horn.localToWorld(v.set(0, 0.1, 0))); } horn.visible = !res;
        V.world.excite = rest ? 0.12 : res ? 0.9 : 0.3;
      },
      cam(st, mode) { V.lens(mode === 'result' ? D * 0.86 : D, 18, 0.35); if (mode === 'result') return V.shot([0, 1.8, D * 0.86], [0, 1.2, -0.5], 40); if (mode === 'title' || mode === 'try') return V.shot([Math.sin(st.t * 0.3) * 0.6, 1.7, D * 0.9], [0, 1.2, -0.4], 40); return V.shot([Math.sin(st.t * 0.21) * 0.3, 2.2 + (D - 7) * 0.12, D], [0, 1.0, -0.6], 40); }, names: true,
      end() { horn.geometry.dispose(); horn.material.dispose(); },
    };
  },
};
