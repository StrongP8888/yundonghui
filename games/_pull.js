// 「拉」項目的範本（不在節目單裡，給做新遊戲的人抄）：彈彈珠。手指在手機上往後拉、放開，彈珠就往反方向射出去，停在靶心圈裡得分。
// 拉項目跟別的項目只差這幾件事：
//   1. mode: 'pull'。手機直拿，整個畫面下半部都可以拉；沒有體感的手機一樣能玩（本來就是觸控）。
//   2. 放開的那一下會進 input(p, { k: 'pull', x, y, p })：(x, y) 是射出去的方向（單位向量，x 右正、y 上正），p 是力道 0～1。
//      跟搖桿一樣是「畫面方向」：往下拉＝往畫面遠處射。鏡頭朝 -Z 看的時候，世界方向就是 (x, -y)。鏡頭不能轉。
//   3. 手指還拉著的時候，p.an 會一直更新：p.an.b 是 1，(p.an.x, p.an.y) 是「方向 × 力道」。畫面拿它畫瞄準線——玩家眼睛在大螢幕上，沒有瞄準線等於亂射。
//   4. 手機畫面：pad(p) 回 { mode: 'pull', big, tone, hint }。暫時不能拉（球還在滾、還沒輪到）就加 off: true，拉的區域會變暗、拉了也不會送出。
//      要同時收「搖」（例如滑行時搖手機刷地）就加 shake: true：有體感的手機用搖的，沒有的用點的，兩種都會進 input(p, { k: 'shake', p })。
//   5. 電腦選手：bot() 裡直接呼叫 this.input(p, { k: 'pull', x, y, p })；想讓示範畫面也有瞄準線，就先把 p.an 設成瞄準中、過零點幾秒再射。
const SECS = 30, TX = 0, TZ = -6, R = 0.3;
export default {
  id: '_pull', name: '彈彈珠', tag: '拉的範本', mode: 'pull', secs: SECS, time: 'late', at: '18:00', place: { x: 0, z: 3, ry: 0 }, replay: false,
  how: '手指往後拉再放開，把彈珠射進圈圈裡',

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = () => ps.map(() => 0), home = ps.map(p => [(p.team ? 1 : -1) * (1 + team[p.team].indexOf(p) * 1.1), 3]), bt = ps.map(() => ({ c: 0.5 + rng(), aim: 0, ax: 0, ay: 0, ap: 0 }));
    const st = { t: 0, pts: [0, 0], x: home.map(h => h[0]), z: home.map(h => h[1]), vx: Z(), vz: Z(), go: Z(), got: Z() }, cnt = Z(); // go：1 彈珠在滾
    return {
      st, home, get over() { return false; },
      hud: () => ({ a: Math.round((st.pts[0] * KN) / n[0]), b: Math.round((st.pts[1] * KN) / n[1]), unit: '顆' }),
      pad: p => (st.go[p.i] ? { mode: 'pull', big: '等', hint: '彈珠停了才能再射', off: true } : { mode: 'pull', big: '拉', tone: 'go', hint: '往後拉，放開就射出去' }),
      input(p, ev) { const i = p.i; if (ev.k !== 'pull' || st.go[i]) return; const v = 3 + 11 * ev.p; st.vx[i] = ev.x * v; st.vz[i] = -ev.y * v; st.go[i] = 1; env.sfx('throw'); env.pads(); }, /* 畫面往上＝世界 -Z */
      bot(p, dt) { // 電腦：先瞄 0.5 秒（畫面上看得到瞄準線）再射，方向和力道都有誤差
        const i = p.i, b = bt[i]; if (st.go[i]) return; if (b.aim > 0) { b.aim -= dt; p.an.x = b.ax * b.ap; p.an.y = b.ay * b.ap; p.an.b = 1; if (b.aim <= 0) { p.an.b = 0; this.input(p, { k: 'pull', x: b.ax, y: b.ay, p: b.ap }); b.c = 0.4 + rng() * 0.8; } return; }
        if ((b.c -= dt) > 0) return; const dx = TX - st.x[i] + K.gauss(rng) * 0.9, dz = TZ - st.z[i] + K.gauss(rng) * 0.9, d = Math.hypot(dx, dz) || 1; b.ax = dx / d; b.ay = -dz / d; b.ap = K.clamp((Math.sqrt(2 * 4.2 * d) - 3) / 11 + K.gauss(rng) * 0.06, 0.1, 1); b.aim = 0.5;
      },
      update(dt) {
        st.t += dt;
        ps.forEach((p, i) => {
          st.got[i] = Math.max(0, st.got[i] - dt); if (!st.go[i]) return; const v = Math.hypot(st.vx[i], st.vz[i]), nv = Math.max(0, v - 4.2 * dt); st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt; if (v > 0) { st.vx[i] *= nv / v; st.vz[i] *= nv / v; }
          if (Math.abs(st.x[i]) > 9 || st.z[i] < -11 || st.z[i] > 5 || nv <= 0.05) { if (nv <= 0.05 && Math.hypot(st.x[i] - TX, st.z[i] - TZ) < 1.6) { st.pts[p.team]++; cnt[i]++; st.got[i] = 0.5; env.sfx('ding'); env.pop(p, '+1', 'good'); env.fx(p, 'good', '進了！'); } st.x[i] = home[i][0]; st.z[i] = home[i][1]; st.vx[i] = st.vz[i] = 0; st.go[i] = 0; env.pads(); }
        });
      },
      score() { const v = [0, 1].map(t => (st.pts[t] * KN) / n[t]); return { team: v, show: v.map(x => String(Math.round(x))), unit: '顆', eps: 0.5, stat: new Map(ps.map((p, i) => [p, cnt[i]])), statUnit: '顆', statName: '射進' }; },
    };
  },

  view(V, game, env) {
    const { T, G, mx } = V, { ps } = env, { home } = game, A = ps.map(p => V.actor(p)), bm = [0, 1].map(t => V.toy({ vertexColors: false, color: t ? '#2f6fc4' : '#e2362a', roughness: 0.25, key: 'mb' })), B = ps.map(p => V.mesh(G.ball(R, 16, 12), bm[p.team])), lm = new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.85, depthWrite: false }), L = ps.map(() => { const m = new T.Mesh(new T.PlaneGeometry(0.16, 1).translate(0, 0.5, 0).rotateX(-Math.PI / 2), lm); m.visible = false; return V.add(m); });
    V.kit(k => { for (const [r, c] of [[1.6, '#ffffff'], [1.0, '#ffd0c8'], [0.45, '#e2362a']]) k.add('paint', new T.CircleGeometry(r, 40).rotateX(-Math.PI / 2), mx(TX, 0.02 + (1.6 - r) * 0.004, TZ), c); }); V.light(0, -2, 12);
    return {
      update(st, dt, mode, info = {}) {
        const res = mode === 'result', live = mode === 'play';
        ps.forEach((p, i) => {
          const a = A[i]; a.update(dt); a.at(home[i][0], 0, home[i][1] + 0.9, Math.PI); if (res) { const w = info.win < 0 || info.win === p.team; a.at(home[i][0], 0, home[i][1] + 0.9, 0); w ? a.cheer() : a.slump(); a.face = w ? V.FACE.happy : V.FACE.sad; } else if (live && st.got[i] > 0) { a.cheer(); a.face = V.FACE.happy; } else { a.idle(); a.face = V.FACE.focus; } a.apply(dt);
          B[i].position.set(st.x[i], R, st.z[i]); B[i].visible = !res; const an = p.an, on = live && !st.go[i] && an && an.b & 1, l = on ? Math.hypot(an.x, an.y) : 0; L[i].visible = l > 0.05; if (l > 0.05) { L[i].position.set(st.x[i], 0.04, st.z[i]); L[i].rotation.y = Math.atan2(-an.x, an.y); L[i].scale.set(1, 1, 1 + l * 5); } /* 瞄準線：從彈珠往射出去的方向，越用力越長 */
        });
        V.world.excite = res ? 0.9 : 0.35;
      },
      cam(st, mode) { V.lens(13, 18, 0.2); if (mode === 'result') return V.shot([0, 2, 9.5], [0, 1.1, 3.6], 40); return V.shot([0, 7.5, 10.5], [0, 0, -2], 42); }, names: true, end() { lm.dispose(); },
    };
  },
};
