// 十二碼：歐洲人最熟悉的心臟病時刻。兩兩對決，一個踢、一個守，兩個人偷偷在自己的手機上決定方向，哨音一響同時揭曉。
// 街機邏輯：只有「往後拉、放開」一個動作；比的是猜心（撲對邊就擋下、撲錯邊就眼睜睜看球進）和貪心（死角擋不到，可是再多拉一點就踢上看台）；
// 猶豫太久會腳軟踢出地板球、守門的會呆站著被球打臉；中間輕輕一挑是勺子射門，專騙先倒下的守門員；每回合換對手、攻守互換，最後兩球兩分。
// 公平：十回合紅白各踢五次，2 分球一隊一次。人數不同時（只有測試會遇到）多出來的人那一回合對紙板或發球機練習、不算分，所以兩隊算分的球數一樣，不用再補。
// 座標：球門一字排開在 -Z，踢球的人在 +Z 背對鏡頭；手機往左下拉＝球往畫面右邊。左右 sx（-1 左門柱、+1 右門柱）、高度 sy（0 地面、1 橫梁）。
const R = 10, READY = 1, READY1 = 1.8, DECIDE = 2.8, GRACE = 0.2, HOLD = 0.5, RUN = 0.5, SHOW = 1.4;   /* 回合數；就位幾秒、第 1 回合；決定幾秒；時間到之後再等網路多久；全部人都決定後停頓多久；助跑；看結果 */
const DEG = 45, THMAX = 60, PBAR = 0.9, REACH = 0.36, STAND = 0.42, SLOW = 0.45, SLOWR = 0.12;              /* 幾度等於門柱；角度上限；多少力道等於橫梁；撲、站著擋得到的範圍；慢球的力道和多出來的範圍 */
const POSTIN = 0.95, BARIN = 0.98, BAROUT = 1.06, CX = 0.72, CY = 0.78, CHIPP = 0.4, CHIPX = 0.2, FACEX = 0.24; /* 門柱、橫梁的範圍；死角的範圍；勺子的力道和左右；多正才會打在臉上 */
const GOAL = 1, CORNER = 2, CHIP = 3, SAVE = 4, FACE = 5, CATCH = 6, SKY = 7, WIDE = 8, POST = 9, BAR = 10, BACKT = 0.42; /* 一球的結果；打中門框後幾秒彈回來打到自己 */
const isGoal = k => k >= GOAL && k <= CHIP, isMiss = k => k >= SKY;
export default {
  id: 'penalty', name: '十二碼', tag: '射門對撲救', mode: 'pull', even: true, secs: 68, time: 'dusk', at: '20:10', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false, lift: 0,
  how: '往後拉決定方向。踢的想騙過，守的要猜中',
  awards: [['射手王', 'pnGoal', 4, n => `踢進 ${n} 球`], ['門神', 'pnSave', 2, n => `撲出 ${n} 球`], ['看台獎', 'pnSky', 2, n => `${n} 球踢到看台上`], ['勺子獎', 'pnChip', 1, n => `勺子射門騙過守門員 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, L = Math.max(1, team[0].length, team[1].length);
    const side = [0, 1].map(t => team[t].map(p => p.i)); let M = N; for (const s of side) while (s.length < L) s.push(M++); // 人少的那邊用紙板／發球機補滿（編號接在選手後面）
    const A = v => Array.from({ length: M }, () => v), B = v => Array.from({ length: L }, () => v), who = i => (i < N ? ps[i] : null), sideOf = A(0); side.forEach((s, t) => s.forEach(i => { sideOf[i] = t; }));
    // ph：0 就位、1 決定、2 哨音＋助跑、3 踢出去了。每個人：lane 第幾個球門、from 上一回合在哪、dc 決定了沒、th 角度、pw 力道、goals 進幾球
    // 每個球門：ks／gs 誰踢誰守、sx sy p 球、kx 撲哪裡、dv 有沒有撲、lz 腳軟、ch 是不是勺子、fl 飛幾秒、res 結果、dn 判定了沒、pr 這一球只是練習
    const st = { t: 0, r: -1, ph: 3, pt: 0, len: 0.2, L, M, side, sideOf, end: 0, pts: [0, 0], sharp: [0, 0], lane: A(0), from: A(0), dc: A(0), th: A(0), pw: A(0), goals: A(0), ks: B(0), gs: B(0), sx: B(0), sy: B(0), p: B(0), kx: B(0), dv: B(0), lz: B(0), ch: B(0), fl: B(0.5), res: B(0), dn: B(0), pr: B(0), cut: -1, word: 0 };
    side.forEach((s, t) => s.forEach((i, j) => { st.lane[i] = st.from[i] = j; })); for (let l = 0; l < L; l++) { st.ks[l] = side[0][l]; st.gs[l] = side[1][l]; }
    const kt = () => (st.r < 0 ? 0 : st.r % 2), worth = () => (st.r >= R - 2 ? 2 : 1), kicks = i => sideOf[i] === kt(), log = { shot: 0, goal: 0, save: 0, miss: 0, chip: 0, face: 0, frame: 0, by: ps.map(() => [0, 0, 0, 0]) }; // log：量比例用，畫面不讀。by：每個人踢幾球、進幾球、守幾球、撲到幾球
    let land = [], drum = 0; const later = (t, fn) => land.push({ t, fn }), once = {}, snd = n => { if (once[n] === st.r) return; once[n] = st.r; env.sfx(n); }; // snd：同一回合同一個音效只放一次

    // 電腦選手：s 技術；last 這個人上一球踢哪邊（守門的電腦偶爾會記得，所以一直踢同一邊會被猜到）
    const bt = A(0).map(() => ({ s: rng(), at: 9, th: 0, p: 0, go: 1 })), last = A(9), zone = x => (x < -0.33 ? -1 : x > 0.33 ? 1 : 0), pick = c => { const u = rng(); return u < c ? 0 : u < c + (1 - c) / 2 ? -1 : 1; };
    const plan = i => {
      const q = bt[i], e = 1 - q.s; q.at = 0.5 + rng() * 1.8; q.go = 1;
      if (kicks(i)) {
        const chip = rng() < 0.05, z = chip ? 0 : pick(0.24); q.th = (z ? z * (24 + rng() * 11) : 0) + K.gauss(rng) * (chip ? 3 : K.lerp(5, 14, e) * (z ? 1 : 0.6)); q.p = chip ? 0.26 + rng() * 0.12 : (z ? 0.54 + rng() * 0.28 : 0.46 + rng() * 0.24) + K.gauss(rng) * K.lerp(0.05, 0.14, e);
        if (!chip) q.p = Math.max(q.p, 0.15); q.p = K.clamp(q.p, 0.1, 1);
      } else { const foe = st.ks[st.lane[i]], z = rng() < 0.3 && last[foe] < 9 ? zone(last[foe]) : pick(0.24); q.go = z ? 1 : 0; q.th = z * (0.62 + K.gauss(rng) * 0.17) * DEG; q.p = 0.5 + rng() * 0.4; if (!z) { q.go = rng() < 0.12 ? 1 : 0; q.th = K.gauss(rng) * 8; } } // 不動：大多真的沒拉，偶爾拉在中間
    };
    const next = () => {
      st.r++; Object.assign(st, { ph: 0, pt: 0, cut: -1 }); drum = 0; land = []; st.dc.fill(0); st.th.fill(0); st.pw.fill(0); for (const k of ['sx', 'sy', 'p', 'kx', 'dv', 'lz', 'ch', 'res', 'dn', 'pr']) st[k].fill(0); st.word = Math.floor(rng() * 6);
      side.forEach((s, t) => s.forEach((i, j) => { st.from[i] = st.lane[i]; st.lane[i] = t ? (j + st.r) % L : j; (t === kt() ? st.ks : st.gs)[st.lane[i]] = i; })); // 白隊整排往旁邊移一格，換對手
      for (let l = 0; l < L; l++) st.pr[l] = st.ks[l] >= N || st.gs[l] >= N ? 1 : 0; for (let i = 0; i < N; i++) plan(i); if (st.r) env.sfx('whoosh'); env.pads();
    };
    const decide = (i, x, y, p) => { st.dc[i] = 1; st.th[i] = K.clamp((Math.atan2(x, y) * 180) / Math.PI, -THMAX, THMAX); st.pw[i] = K.clamp(p, 0, 1); };
    // 一球的結果：全部只看踢的 (sx, sy, 力道) 和守的 (kx, 有沒有撲)
    const judge = (sx, sy, p, kx, dv, lz) => {
      const a = Math.abs(sx); if (sy > BAROUT) return SKY; if (a > 1) return WIDE; if (a > POSTIN) return POST; if (sy > BARIN) return BAR;
      if (!lz && p < CHIPP && a < CHIPX) return dv ? CHIP : CATCH; const ex = p < SLOW ? SLOWR : 0, hit = dv ? Math.abs(sx - kx) <= REACH + ex : a <= STAND + ex; if (!hit) return GOAL; if (a > CX && sy > CY) return CORNER; return !dv && a <= FACEX && p >= SLOW ? FACE : SAVE;
    };
    const kick = () => { // 踢出去的那一刻：把兩邊的決定攤開
      Object.assign(st, { ph: 3, pt: 0 }); let m = 0;
      for (let l = 0; l < L; l++) {
        const a = st.ks[l], b = st.gs[l]; if (a >= N) { st.dc[a] = 1; st.th[a] = (rng() - 0.5) * 70; st.pw[a] = 0.5 + rng() * 0.3; } // 發球機
        const lz = st.dc[a] ? 0 : 1, p = lz ? 0.3 : st.pw[a], sx = lz ? 0 : st.th[a] / DEG, sy = lz ? 0.05 : (p / PBAR) ** 2, dv = b < N && st.dc[b] ? 1 : 0, kx = dv ? K.clamp(st.th[b] / DEG, -1, 1) : 0, ch = !lz && p < CHIPP && Math.abs(sx) < CHIPX ? 1 : 0;
        st.sx[l] = sx; st.sy[l] = sy; st.p[l] = p; st.kx[l] = kx; st.dv[l] = dv; st.lz[l] = lz; st.ch[l] = ch; st.res[l] = judge(sx, sy, p, kx, dv, lz); st.fl[l] = lz || ch ? 0.9 : 0.55 - 0.25 * p; m = Math.max(m, st.fl[l]); last[a] = sx; // 勺子和腳軟球慢慢飄、慢慢滾，看得到守門員已經倒了
      }
      st.len = m + SHOW; env.sfx('kick'); env.pads();
    };
    const settle = l => { // 球到門口了
      st.dn[l] = 1; const k = st.res[l], a = who(st.ks[l]), b = who(st.gs[l]), pr = st.pr[l], few = L <= 4;
      if (isGoal(k)) snd('cheer'); else if (k === FACE) { snd('splat'); snd('boing'); } else if (k === SAVE) { snd('thud'); snd('clap'); } else if (k === CATCH) snd('catch'); else if (k === POST || k === BAR) snd('clang'); else if (k === SKY) snd('pyu');
      if (a) {
        const t = a.team, T = { [GOAL]: ['進球！', 'good'], [CORNER]: ['死角！', 'big'], [CHIP]: ['勺子！', 'big'], [SKY]: ['踢飛！', 'bad'], [WIDE]: ['踢偏！', 'bad'], [POST]: ['中門柱！', 'bad'], [BAR]: ['中橫梁！', 'bad'] }[k]; if (T) env.pop(a, T[0], T[1]); else if (k === CATCH) env.pop(a, '被看穿', 'bad');
        env.fx(a, isGoal(k) ? 'good' : 'bad', { [GOAL]: '進球！', [CORNER]: '死角！', [CHIP]: '勺子！', [SAVE]: '被撲出去', [FACE]: '打在臉上', [CATCH]: '被接住了', [SKY]: '踢飛了', [WIDE]: '踢偏了', [POST]: '門柱！', [BAR]: '橫梁！' }[k]);
        if (!pr) { log.shot++; log.by[a.i][0]++; if (isGoal(k)) { st.pts[t] += worth(); st.sharp[t] += Math.abs(st.sx[l]); st.goals[a.i]++; log.goal++; log.by[a.i][1]++; env.note(a, 'pnGoal'); if (k === CHIP) { log.chip++; env.note(a, 'pnChip'); } } else if (isMiss(k)) { log.miss++; if (k >= POST) log.frame++; else env.note(a, 'pnSky'); } else { log.save++; if (k === FACE) log.face++; } }
        if (k === POST || k === BAR) later(st.t + BACKT, () => { env.sfx('bump'); env.fx(a, 'bad', '打到自己！'); }); if (k === SKY) later(st.t + 0.62, () => snd('taiko'));
      }
      if (b) { const ok = k >= SAVE && k <= CATCH; if (ok) { env.pop(b, k === FACE ? '用臉擋' : k === CATCH ? '接住！' : '撲到了！', k === FACE ? 'big' : 'good'); if (!pr) env.note(b, 'pnSave'); } else if (few && k === GOAL && st.dv[l]) env.pop(b, '撲錯邊', 'bad'); if (!pr && a) { log.by[b.i][2]++; if (ok) log.by[b.i][3]++; } env.fx(b, ok || isMiss(k) ? 'good' : 'bad', ok ? (k === FACE ? '用臉擋下！' : '撲到了！') : isMiss(k) ? '賺到了！' : k === CORNER ? '死角…' : k === CHIP ? '被騙了！' : st.dv[l] ? '撲錯邊' : '沒撲到'); }
      env.pads();
    };
    return {
      st, log, bt, judge, plan, N, get over() { return st.end > 0 && st.t >= st.end; },
      hud() { const o = { a: st.pts[0], b: st.pts[1], unit: '分', say: '', tone: '' }; if (!st.end && st.ph === 0 && st.r >= 0 && st.pt < (st.r === R - 2 ? 1.2 : 1)) { o.say = st.r === R - 2 ? '最後兩球　2分' : `第${st.r + 1}球　${kt() ? '白' : '紅'}隊踢`; if (st.r >= R - 2) o.tone = 'yel'; } return o; },
      pad(p) {
        const i = p.i, o = { mode: 'pull' }, l = st.lane[i], k = st.res[l], me = kicks(i), pr = st.pr[l], hit = st.ph === 3 && st.dn[l]; if (st.end) return { ...o, big: '完', tone: 'win', hint: '十球踢完了！', off: true };
        if (st.r < 0 || st.ph === 0) return { ...o, big: '等', tone: '', hint: '等哨音', off: true };
        if (hit) {
          if (me) return { ...o, off: true, ...{ [GOAL]: { big: '進', tone: 'win', hint: '進球！' }, [CORNER]: { big: '進', tone: 'win', hint: '進球！踢進死角' }, [CHIP]: { big: '勺', tone: 'win', hint: '勺子射門成功！' }, [SAVE]: { big: '擋', tone: 'stop', hint: '被撲出去了' }, [FACE]: { big: '擋', tone: 'stop', hint: '被守門員用臉擋下來' }, [CATCH]: { big: '擋', tone: 'stop', hint: '守門員沒動，勺子被接住了' }, [SKY]: { big: '飛', tone: 'stop', hint: '拉太滿，踢上看台了' }, [WIDE]: { big: '偏', tone: 'stop', hint: '踢到門外' }, [POST]: { big: '柱', tone: 'stop', hint: '打中門框' }, [BAR]: { big: '柱', tone: 'stop', hint: '打中門框' } }[k] };
          if (k >= SAVE && k <= CATCH) return { ...o, off: true, big: '擋', tone: 'win', hint: k === FACE ? '用臉擋下來了！' : k === CATCH ? '看穿他的勺子了！' : '撲到了！' };
          return { ...o, off: true, ...(k === CORNER ? { big: '慢', tone: 'stop', hint: '方向對了，但那是死角' } : k === CHIP ? { big: '呆', tone: 'stop', hint: '被勺子射門騙了' } : isMiss(k) ? { big: '賺', tone: 'win', hint: k === SKY ? '他自己踢飛了' : k === WIDE ? '他自己踢偏了' : '他打中門框了' } : st.dv[l] ? { big: '錯', tone: 'stop', hint: '撲錯邊' } : { big: '錯', tone: 'stop', hint: '站著沒動，球進了' }) };
        }
        if (st.dc[i]) return { ...o, big: '好', tone: '', hint: '決定了，等哨音', off: true }; if (st.ph === 3 || (st.ph === 2 && st.pt >= GRACE)) return { ...o, big: '呆', tone: '', hint: me ? '太慢了，腳軟' : '沒有拉，站在中間', off: true };
        if (pr) return { ...o, big: '練', tone: '', hint: me ? '這一球對紙板練習，不算分' : '這一球對發球機練習，不算分' };
        return me ? { ...o, big: '踢', tone: 'go', hint: '往後拉：左右決定方向，拉越長踢越高。放開就決定' } : { ...o, big: '守', tone: 'next', hint: '往後拉決定往哪邊撲。不拉就站中間' };
      },
      input(p, ev) { const i = p.i; if (ev.k !== 'pull' || st.end || st.dc[i] || !(st.ph === 1 || (st.ph === 2 && st.pt < GRACE))) return; decide(i, ev.x, ev.y, ev.p); env.sfx('soft'); env.fx(p, 'go', '決定了'); env.pads(); }, // 第一次放開就決定，之後再拉都不算
      bot(p) { const q = bt[p.i]; if (st.ph !== 1 || st.dc[p.i] || !q.go || st.pt < q.at) return; const a = (q.th * Math.PI) / 180; this.input(p, { k: 'pull', x: Math.sin(a), y: Math.cos(a), p: q.p }); },
      update(dt) {
        st.t += dt; st.pt += dt; for (let k = land.length - 1; k >= 0; k--) if (st.t >= land[k].t) { const f = land[k].fn; land.splice(k, 1); f(); } if (st.end) return;
        if (st.ph === 0) { if (st.pt >= (st.r === 0 ? READY1 : st.r === R - 2 ? READY + 0.2 : READY)) { st.ph = 1; st.pt = 0; env.pads(); } }
        else if (st.ph === 1) {
          if (st.cut < 0 && ps.every((p, i) => st.dc[i] || (p.bot && !bt[i].go && st.pt >= bt[i].at))) st.cut = Math.min(DECIDE, st.pt + HOLD); /* 全部的人都決定了：停半秒吊胃口就開始。決定不動的電腦也要「想完」才算 */ if (!drum && (st.cut >= 0 || st.pt >= DECIDE - 0.4)) { drum = 1; env.sfx('drumroll'); }
          if (st.pt >= (st.cut >= 0 ? st.cut : DECIDE)) { st.ph = 2; st.pt = 0; env.sfx('whistle'); env.pads(); }
        } else if (st.ph === 2) {
          if (st.pt >= GRACE && st.pt - dt < GRACE) { for (const p of ps) if (!st.dc[p.i] && !p.bot && p.an && p.an.b & 1) { const m = Math.hypot(p.an.x, p.an.y); if (m > 0.08) decide(p.i, p.an.x / m, p.an.y / m, m); } env.pads(); } // 時間到手指還拉著：就用現在拉的方向
          if (st.pt >= RUN) kick();
        } else { if (st.r >= 0) for (let l = 0; l < L; l++) if (!st.dn[l] && st.pt >= st.fl[l]) settle(l); if (st.pt >= st.len) { if (st.r >= R - 1) { st.end = st.t + 0.4; env.pads(); } else next(); } }
      },
      score() { const [a, b] = st.pts, [c, d] = st.sharp, tb = a === b && a > 0 && Math.abs(c - d) > 1e-6; return { team: [a + (tb ? c * 0.001 : 0), b + (tb ? d * 0.001 : 0)], show: [String(a), String(b)], unit: tb ? '同分，比角度刁鑽' : '分', eps: 1e-10, stat: new Map(ps.map((p, i) => [p, st.goals[i]])), statUnit: '球', statName: '踢進' }; }, // 同分比進的球有多刁：|sx| 加總
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { L, M, side, sideOf } = game.st, FC = V.FACE, PI = Math.PI, HP = PI / 2, junk = [], keep = x => (junk.push(x), x), NUM = '"YDH Num", Anton, Impact, sans-serif', RED = '#e2362a', BLUE = '#2456a6';
    // 站位：四對以內一字排開；五對以上排成前後兩排、左右錯開（一排八個的話，每個人在電視上只剩指甲大）。編號繞一圈排，換對手的人只要往旁邊挪一格
    const two = L > 4, nf = two ? L >> 1 : L, nb = L - nf, per = Math.max(nf, nb), W = [0, 6.3, 5.7, 5.4, 5.1][per], H = W / 3, PX = W + (per > 2 ? 0.85 : 1.1), D = W * (per < 3 ? 0.98 : 1.16), SK = [0, 1.3, 1.2, 1.14, 1.08][per], SF = [0, 1.26, 1.22, 1.22, 1.24][per], BR = 0.17, ND = H * 0.72, NT = H * 0.3; // 球門寬（高是三分之一）、間隔、罰球點多遠、守的人和踢的人多大、球、網子底下和上面多深
    const RD = D + 4.4, Z0 = two ? 1.2 : -3.6, ZB = Z0 - (two ? RD : 0), off = two && nf === nb ? PX / 4 : 0, LX = l => (l < nf ? (l - (nf - 1) / 2) * PX - off : ((nb - 1) / 2 - (l - nf)) * PX + off), LZ = l => (l < nf ? Z0 : ZB), HW = Math.max(nf, nb) * PX * 0.5 + off, ZF = Z0 + D, sz = (z, l) => U.lerp(SK, SF, U.sat((z - LZ(l)) / D));
    const v = new T.Vector3(), w = new T.Vector3(), Q = new T.Quaternion(), QC = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), M4 = new T.Matrix4(), O = { x: 0, y: 0, z: 0 };
    // 夜間比賽，大燈全開：把操場整個收起來，換成球場（end() 會放回去）；主光從觀眾這一側打過去
    const hidden = V.world.g.visible; V.world.g.visible = false; V.stage.time('dusk', { az: 28, el: 52, sun: '#fff6e6', si: 2.9, glow: [-100, 5], env: 0.78, ex: 1.16 });
    const gloss = keep(V.toy({ roughness: 0.34, key: 'g' })), matte = keep(V.toy({ roughness: 0.8 })), basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), one = (fn, m = gloss) => { const k = new V.Kit(3); fn(k); return k.build({ m }).children[0]; };
    const canvas = (a, b, fn) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d'), t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; const draw = (...q) => { g.clearRect(0, 0, a, b); g.textAlign = 'center'; g.textBaseline = 'middle'; fn(g, ...q); t.needsUpdate = true; }; return [t, draw]; };
    const inst = (g, m, n, cast = false) => { const e = new T.InstancedMesh(g, m, n); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M4.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };

    // ── 球場：割成深淺條紋的草皮、白線 ──
    const grass = keep(V.toy({ vertexColors: false, color: '#4fa83e', roughness: 0.95, key: 'pngr', world: true, rim: 0.15, fs: `{ float s = smoothstep(.47, .53, abs(fract(vW.z / 3.6) - .5) * 2.); diffuseColor.rgb *= mix(.78, 1.12, s) * (.9 + .16 * vn(vW.xz * 1.7)) * (.88 + .24 * vn(vW.xz * 13.)); }` })), pitch = V.mesh(new T.PlaneGeometry(220, 160).rotateX(-HP), grass, { cast: false }); pitch.position.set(0, 0, 0);
    const ZW = ZB - 2.7, SX = HW + 12, ROWS = L > 2 ? 12 : 9, RW = 0.92, RH = 0.62, line = (k, a, b, x, z) => k.add('paint', new T.PlaneGeometry(a, b).rotateX(-HP), mx(x, 0.012, z), '#ffffff'); // ZW 廣告看板的位置、SX 看台半寬
    V.kit(k => {
      for (const z of two ? [Z0, ZB] : [Z0]) line(k, z === ZB ? 80 : HW * 2 + 3, 0.1, 0, z);
      for (let l = 0; l < L; l++) { const x = LX(l), z = LZ(l), bw = Math.min(W * 1.3, PX - 0.3), bd = D * 0.5; line(k, bw, 0.08, x, z + bd); for (const s of [-1, 1]) line(k, 0.08, bd, x + (s * bw) / 2, z + bd / 2); k.add('paint', new T.CircleGeometry(0.15, 20).rotateX(-HP), mx(x, 0.014, z + D), '#ffffff'); }
      if (!two) { line(k, 90, 0.1, 0, ZF + 3.4); k.add('paint', new T.RingGeometry(W * 0.95, W * 0.95 + 0.1, 60, 1, PI * 1.22, PI * 0.56).rotateX(-HP), mx(0, 0.012, ZF - 1.2), '#ffffff'); }
      // 看台：一階一階，後面一道牆，兩邊的燈塔
      for (let q = 0; q < ROWS; q++) { const y = 1.15 + q * RH, z = ZW - 1.9 - q * RW; k.add('matte', G.box(SX * 2, y, RW, 0.02, 1), mx(0, y / 2, z), q % 2 ? '#3f5272' : '#495e82'); k.add('matte', G.box(SX * 2, 0.06, 0.12, 0.01, 1), mx(0, y + 0.01, z + RW / 2 - 0.05), '#8fa3c4'); }
      const zb = ZW - 1.9 - ROWS * RW, yb = 1.15 + ROWS * RH; k.add('matte', G.box(SX * 2, yb + 1.2, 0.5, 0.02, 1), mx(0, (yb + 1.2) / 2, zb), '#2c3b58'); k.add('matte', G.box(SX * 2, 0.32, 0.6, 0.02, 1), mx(0, yb + 1.3, zb), '#e8edf5');
      for (const s of [-1, 1]) for (const f of L > 2 ? [1] : [0.62]) { const x = s * HW * f + s * 4.2; k.add('matte', G.cyl(0.16, 0.24, 11, 10), mx(x, 5.5, zb - 0.8), '#6f7f96'); k.at(mx(x, 10.6, zb - 0.6, 0.32, -s * 0.22), e => { e.add('matte', G.box(3.1, 1.9, 0.3, 0.05), mx(), '#3b4a5c'); for (let i = 0; i < 12; i++) e.add('glow', new T.CircleGeometry(0.29, 16), mx(-1.1 + (i % 4) * 0.735, 0.56 - Math.floor(i / 4) * 0.56, 0.17), '#fffbe8'); }); }
    });
    // 場邊的燈箱看板：各國的「進球」輪流跑
    const BH = 0.72, [boardT, boardD] = canvas(2048, 128, g => { const ws = ['GOAL', 'TOR', 'GOL', 'BUT', 'GOAL', 'TOR', 'GOL', 'BUT']; ws.forEach((s, i) => { g.fillStyle = ['#17305e', RED, '#0f6b4a', '#f7f3e8'][i % 4]; g.fillRect(i * 256, 0, 256, 128); g.font = `400 100px ${NUM}`; g.fillStyle = i % 4 === 3 ? '#17305e' : '#ffffff'; g.fillText(s, i * 256 + 128, 70); }); }); boardD(); boardT.wrapS = T.RepeatWrapping; boardT.repeat.x = (SX * 2) / (BH * 16);
    { const m = V.mesh(new T.PlaneGeometry(SX * 2, BH), keep(new T.MeshBasicMaterial({ map: boardT, toneMapped: false, color: '#dfe3ea' })), { cast: false }); m.position.set(0, BH / 2 + 0.06, ZW); m.receiveShadow = false; } V.kit(k => { k.add('matte', G.box(SX * 2, BH + 0.1, 0.14, 0.02, 1), mx(0, BH / 2 + 0.03, ZW - 0.09), '#22304d'); });

    // ── 球門：白門框＋網子（網子每一格都會被球頂出去） ──
    const PR = 0.062, gate = V.kit(k => { for (let l = 0; l < L; l++) k.at(mx(LX(l), 0, LZ(l)), e => { for (const s of [-1, 1]) { const x = s * (W / 2 + PR); e.add('gloss', G.cyl(PR, PR, H + PR, 14), mx(x, (H + PR) / 2, 0), '#ffffff'); const a = Math.atan2(ND - NT, H); e.add('gloss', G.cyl(0.028, 0.028, Math.hypot(H, ND - NT), 8), mx(x, H / 2, -(ND + NT) / 2, a), '#dfe5ee'); e.add('gloss', G.cyl(0.028, 0.028, NT, 8), mx(x, H + PR * 0.5, -NT / 2, HP), '#dfe5ee'); e.add('gloss', G.cyl(0.028, 0.028, ND, 8), mx(x, 0.03, -ND / 2, HP), '#dfe5ee'); } e.add('gloss', G.cyl(PR, PR, W + PR * 4, 14), mx(0, H + PR, 0, 0, 0, HP), '#ffffff'); e.add('gloss', G.cyl(0.028, 0.028, W + 0.1, 8), mx(0, 0.03, -ND, 0, 0, HP), '#dfe5ee'); }); });
    const [netT, netD] = canvas(64, 64, g => { g.strokeStyle = '#ffffff'; g.lineWidth = 9; g.strokeRect(0, 0, 64, 64); }); netD(); netT.wrapS = netT.wrapT = T.RepeatWrapping; const netM = basic({ map: netT, side: T.DoubleSide, opacity: 0.8 }), CELL = 0.19, NX = 20, NY = 12, prof = q => { const a = NT / (NT + H); return q < a ? [H + PR - 0.03 * Math.sin((q / a) * PI), -(q / a) * NT] : [H * (1 - (q - a) / (1 - a)), -U.lerp(NT, ND, ((q - a) / (1 - a)) ** 1.4)]; };
    const nets = Array.from({ length: L }, (_, l) => {
      const p = [], uv = [], ix = [], base = []; for (let j = 0; j <= NY; j++) for (let i = 0; i <= NX; i++) { const [y, z] = prof(j / NY), x = (i / NX - 0.5) * W; p.push(x, y, z); base.push([x, y, z]); uv.push(x / CELL, ((j / NY) * (NT + H)) / CELL); if (i < NX && j < NY) { const q = j * (NX + 1) + i; ix.push(q, q + NX + 1, q + 1, q + 1, q + NX + 1, q + NX + 2); } }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const o = p.length / 3, x = (s * W) / 2, [a, b] = [i / 4, (i + 1) / 4].map(f => [H * f, -U.lerp(ND, NT, f)]); for (const [y, z] of [[a[0], 0], [a[0], a[1]], [b[0], 0], [b[0], b[1]]]) { p.push(x, y, z); uv.push(z / CELL, y / CELL); } ix.push(o, o + 1, o + 2, o + 2, o + 1, o + 3); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(ix); const m = V.mesh(g, netM, { cast: false }); m.receiveShadow = false; m.position.set(LX(l), 0, LZ(l)); m.frustumCulled = false; return { m, g, base, amp: 0 };
    });
    const bulge = (n, amp, hx, hy) => { if (amp < 0.004 && n.amp < 0.004) return; n.amp = amp; const a = n.g.attributes.position, r = W * 0.13; n.base.forEach(([x, y, z], i) => { const d = ((x - hx) ** 2 + (y - hy) ** 2) / (r * r), k = amp * (0.72 * Math.exp(-d) + 0.28 * Math.exp(-d / 6)) * U.sat(-z / NT) * U.sat(y / 0.12); a.setXYZ(i, x, y + k * 0.15, z - k); }); a.needsUpdate = true; };

    // ── 觀眾：借用操場觀眾的小人偶和材質（跳、揮手都在顯示卡上算），加上圍巾、素色旗子、大鼓、攝影師 ──
    const cw = V.world.crowdM, seats = []; { let h = 7; const rn = () => ((h = (h * 16807) % 2147483647) / 2147483647); for (let q = 0; q < ROWS; q++) { const n = Math.floor((SX * 2 - 1) / 0.84); for (let i = 0; i < n; i++) if (rn() > 0.06) seats.push([(i - (n - 1) / 2) * 0.84 + (q % 2) * 0.3 + (rn() - 0.5) * 0.14, 1.15 + q * RH, ZW - 1.85 - q * RW, rn(), rn(), rn(), rn()]); }
      const g = new T.BufferGeometry(); for (const k of ['position', 'normal', 'part']) g.setAttribute(k, cw.geometry.attributes[k].clone()); const n = seats.length, at = { iA: new Float32Array(n * 3), iB: new Float32Array(n * 3), iD: new Float32Array(n * 3), iF: new Float32Array(n * 2) }, im = new T.InstancedMesh(g, cw.material, n), RC = ['#e8402f', '#f0594b', '#d42c22', '#ff7a62'], WC = ['#f8f5ec', '#ffffff', '#3f7fd6', '#dfeaf4'], SKN = ['#ffd9b8', '#f2c096', '#e0a878', '#c98a5b', '#8f5b3c', '#ffe3c9'], HRC = ['#2a211e', '#6b4a34', '#d9a441', '#1d1a1c', '#a34a2a', '#c9c4bd'], pk = (l, u) => C.set(l[Math.floor(u * l.length)]);
      seats.forEach((s, i) => { M4.makeRotationY((s[3] - 0.5) * 0.4); M4.setPosition(s[0], s[1], s[2]); im.setMatrixAt(i, M4); pk(s[0] < 0 ? RC : WC, s[4]).toArray(at.iA, i * 3); pk(SKN, s[5]).toArray(at.iB, i * 3); pk(HRC, s[6]).toArray(at.iD, i * 3); at.iF[i * 2] = s[3]; at.iF[i * 2 + 1] = s[6]; }); for (const [k, z] of [['iA', 3], ['iB', 3], ['iD', 3], ['iF', 2]]) g.setAttribute(k, new T.InstancedBufferAttribute(at[k], z)); im.receiveShadow = true; im.frustumCulled = false; V.add(im); junk.push(im); }
    const SCF = seats.filter((s, i) => i % 7 === 3), FLG = seats.filter((s, i) => i % 41 === 17 && s[1] > 1.5), scarf = inst(one(k => { for (let i = 0; i < 5; i++) k.add('m', G.box(0.2, 0.17, 0.035, 0.01, 1), mx((i - 2) * 0.2, -Math.sin(((i + 0.5) / 5) * PI) * 0.09, 0), i % 2 ? '#ffffff' : '#c9c9c9'); for (const s of [-1, 1]) k.add('m', G.box(0.1, 0.24, 0.03, 0.01, 1), mx(s * 0.5, -0.1, 0), '#ffffff'); }, matte).geometry, matte, SCF.length + 1), flagG = new T.PlaneGeometry(1.5, 1, 10, 4).translate(0.78, 1.15, 0), flag = inst(flagG, keep(V.toy({ vertexColors: false, roughness: 0.75, side: T.DoubleSide, key: 'pnflag', rim: 0.5, fs: 'diffuseColor.rgb *= 1.7;', vs: 'transformed.z += sin(position.x * 3.6 - uTime * 6. + instanceMatrix[3].x) * .16 * position.x;' })), FLG.length + 1), pole = inst(G.cyl(0.025, 0.025, 1.75, 6).translate(0, 0.8, 0), matte, FLG.length + 1);
    const Q1 = (x, y, z) => Q.setFromEuler(E.set(x, y, z));
    const nD = L > 2 ? 2 : 1, nP = L > 2 ? 3 : 2, DY = 1.15 + (two ? 2 : 1) * RH, DZ = ZW - 1.9 - (two ? 2 : 1) * RW, drums = Array.from({ length: nD }, (_, i) => { // 看台上的大鼓和鼓手（穿黃衣的工作人員）
      const x = nD === 1 ? W * 0.32 : (i ? 1 : -1) * HW * 0.42, g = V.add(new T.Group()); g.add(one(k => { k.add('m', G.cyl(0.78, 0.78, 0.62, 30), mx(0, 0, 0, HP), i % 2 ? '#2f6fd6' : RED); for (const s of [-1, 1]) { k.add('m', G.cyl(0.74, 0.74, 0.03, 30), mx(0, 0, s * 0.32, HP), '#fff8e6'); k.add('m', G.tor(0.77, 0.05, 8, 32), mx(0, 0, s * 0.3), '#ffffff'); } for (let a = 0; a < 10; a++) k.add('m', G.cyl(0.02, 0.02, 0.6, 6), mx(Math.cos(a * 0.628) * 0.8, Math.sin(a * 0.628) * 0.8, 0, HP), '#ffffff'); })); g.position.set(x, DY + 1.0, DZ + 0.35); const a = V.npc({ h: [3, 7][i % 2], s: i * 3, c: 7, a: 3 }), st = V.add(one(k => { k.add('m', G.cyl(0.03, 0.03, 0.6, 8), mx(0, 0.3, 0), '#e8c48a'); k.add('m', G.ball(0.11, 12, 8), mx(0, 0.6, 0), '#ffffff'); })); return { k: 0, x, y: DY + 1.0, z: DZ + 0.72, g, a, st, hit: 9 }; });
    const photos = Array.from({ length: nP }, (_, i) => { // 蹲在看板後面的攝影師，帽子很容易被打掉
      const x = nP === 2 ? (i ? 1 : -1) * W * (L === 1 ? 0.4 : 0.52) : (i - 1) * HW * 0.78, a = V.npc({ h: [0, 7, 9][i], s: [2, 5, 0][i], c: i, a: 5 }), hat = V.add(one(k => { k.add('m', new T.SphereGeometry(0.4, 24, 10, 0, PI * 2, 0, HP), mx(0, 0, 0, 0, 0, 0, 1, 0.75, 1), '#ff8a1c'); k.add('m', G.cyl(0.3, 0.3, 0.04, 24), mx(0, 0.02, 0.32, 0.12, 0, 0, 0.9, 1, 1), '#ff8a1c'); k.add('m', G.ball(0.05, 8, 6), mx(0, 0.31, 0), '#ffffff'); })), cam = V.add(one(k => { k.add('m', G.box(0.34, 0.24, 0.2, 0.04), mx(0, 0, 0), '#2a3040'); k.add('m', G.cyl(0.1, 0.13, 0.42, 16), mx(0, 0, 0.28, HP), '#e9edf3'); k.add('m', G.cyl(0.125, 0.125, 0.03, 16), mx(0, 0, 0.5, HP), '#5aa4ff'); }));
      return { k: 1, x, y: 1.62, z: ZW - 0.62, a, hat, cam, hit: 9 }; });
    const TG = [...drums, ...photos], aimAt = l => { const s = [...TG].sort((a, b) => Math.abs(a.x - LX(l)) - Math.abs(b.x - LX(l))); return [s.find(q => !q.k), s.find(q => q.k)]; }, prop = (l, r) => aimAt(l)[(l + r) % 3 === 1 ? 1 : 0]; // 踢飛的球會打到哪裡：大多是大鼓，偶爾是攝影師的帽子

    // ── 人、紙板守門員、發球機、球 ──
    const P = Array.from({ length: M }, (_, i) => {
      const a = i < N ? V.actor(ps[i]) : null; let bd = null, gun = null; if (!a) { bd = V.kit(k => { k.add('matte', G.box(0.62, 0.8, 0.06, 0.1), mx(0, 0.72, 0), '#ffd23f'); k.add('matte', G.cyl(0.36, 0.36, 0.06, 28), mx(0, 1.32, 0, HP), '#ffd7b5'); k.add('matte', G.cyl(0.38, 0.38, 0.05, 28, false), mx(0, 1.42, -0.01, HP), '#5a3b29'); for (const s of [-1, 1]) { k.add('matte', G.box(0.6, 0.2, 0.06, 0.08), mx(s * 0.52, 1.0, 0, 0, 0, s * 0.5), '#ffd23f'); k.add('matte', G.cyl(0.15, 0.15, 0.07, 16), mx(s * 0.82, 1.17, 0, HP), '#ffffff'); k.add('matte', G.cyl(0.05, 0.05, 0.08, 12), mx(s * 0.13, 1.34, 0, HP), '#2a1a1c'); k.add('matte', G.box(0.2, 0.4, 0.06, 0.05), mx(s * 0.17, 0.2, 0), '#3b4a5c'); } k.add('matte', G.box(0.9, 0.06, 0.5, 0.02), mx(0, 0.03, 0), '#c98b4d'); }); gun = V.kit(k => { k.add('gloss', G.box(0.8, 0.5, 0.9, 0.08), mx(0, 0.4, 0.5), '#3b4a5c'); k.add('gloss', G.cyl(0.24, 0.24, 0.8, 20), mx(0, 0.62, 0.1, HP - 0.25), '#ff8a1c'); for (const s of [-1, 1]) k.add('gloss', G.cyl(0.24, 0.24, 0.12, 20), mx(s * 0.44, 0.24, 0.6, 0, 0, HP), '#22252a'); }); }
      return { i, a, bd, gun, t: sideOf[i], x: 0, z: 0, y: 0, ry: 0, fx: 0, fz: 0, ph: i * 1.7, r: -9, fresh: 1, rx: 0, rz: 0, sim: null, was: 0, ax: 0, ay: 0 };
    });
    const ballG = new T.SphereGeometry(BR, 24, 18), balls = inst(ballG, keep(V.toy({ vertexColors: false, roughness: 0.35, rim: 1.3, key: 'pnball', emissive: '#ffffff', emissiveIntensity: 0.12, vsHead: 'varying vec3 vL;', vs: 'vL = position;', fsHead: 'varying vec3 vL;', fs: '{ vec3 n = abs(normalize(vL)); float d = max(max(dot(n, vec3(0., .5257, .8507)), dot(n, vec3(.5257, .8507, 0.))), dot(n, vec3(.8507, 0., .5257))); diffuseColor.rgb = mix(vec3(1.), vec3(.03, .03, .045), smoothstep(.925, .94, d)); }' })), L + 8, true);
    const mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o }), rings = inst(new T.RingGeometry(0.4, 0.53, 36).rotateX(-HP), mark({ opacity: 0.95 }), M + 2), trail = inst(new T.SphereGeometry(1, 10, 8), basic({ opacity: 0.35 }), 220), dots = inst(new T.SphereGeometry(1, 8, 6), basic({ toneMapped: false, opacity: 0.95, depthTest: false }), 200), aimR = inst(new T.RingGeometry(0.24, 0.36, 32), basic({ toneMapped: false, depthTest: false }), 17), aimB = inst(new T.PlaneGeometry(1, 1), basic({ toneMapped: false, depthTest: false, opacity: 0.35, color: '#ffffff' }), 17); dots.renderOrder = aimR.renderOrder = aimB.renderOrder = 6;
    const starG = one(k => { const s = new T.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.055 : 0.125, a = (-i * PI) / 5; i ? s.lineTo(Math.sin(a) * r, Math.cos(a) * r) : s.moveTo(0, r); } s.closePath(); k.add('m', new T.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }), null, '#ffffff'); }).geometry, stars = inst(starG, basic({ toneMapped: false, transparent: false, depthWrite: true }), 90);
    // 頭上的「…」和「✓」：一個泡泡，兩隊同一個樣子，看不出方向
    const bub = (col, fn) => { const [t, d] = canvas(256, 256, g => { g.fillStyle = '#1d2540'; g.beginPath(); g.moveTo(98, 190); g.lineTo(158, 190); g.lineTo(128, 246); g.fill(); g.beginPath(); g.roundRect(18, 20, 220, 182, 70); g.fill(); g.fillStyle = col; g.beginPath(); g.moveTo(110, 184); g.lineTo(146, 184); g.lineTo(128, 226); g.fill(); g.beginPath(); g.roundRect(30, 32, 196, 158, 60); g.fill(); fn(g); }); d(); const m = inst(new T.PlaneGeometry(0.8, 0.8), basic({ map: t, toneMapped: false, depthTest: false }), M); m.renderOrder = 7; return m; };
    const think = bub('#ffffff', g => { g.fillStyle = '#1d2540'; for (const x of [78, 128, 178]) { g.beginPath(); g.arc(x, 112, 17, 0, 7); g.fill(); } }), done = bub('#35c46a', g => { g.strokeStyle = '#ffffff'; g.lineWidth = 30; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(76, 114); g.lineTo(114, 150); g.lineTo(182, 74); g.stroke(); });
    const ALL = [balls, rings, trail, dots, aimR, aimB, stars, think, done];
    // 進球的大字：一回合只彈一次，隨機一種語言
    const WORDS = ['TOR!', 'GOL!', 'BUT!', 'GOAL!', 'MÅL!', 'GÓL!'], [wordT, wordD] = canvas(1024, 420, (g, s, t) => { g.font = `400 270px ${NUM}`; g.lineJoin = 'round'; g.lineWidth = 58; g.strokeStyle = '#17203c'; g.strokeText(s, 512, 252); g.lineWidth = 26; g.strokeStyle = t ? '#2f6fd6' : '#ffffff'; g.strokeText(s, 512, 252); g.fillStyle = t ? '#ffffff' : '#ff3b2c'; g.fillText(s, 512, 252); }), word = V.mesh(new T.PlaneGeometry(1, 0.41), basic({ map: wordT, toneMapped: false, depthTest: false }), { cast: false }); word.renderOrder = 12; word.visible = false; word.receiveShadow = false; let wordR = -1, wordAt = -9;
    // 我們自己的獎盃：一顆金色的球坐在有兩片翅膀的胖杯子上
    const cup = V.kit(k => { k.add('gloss', G.lathe([[0.001, 0], [0.22, 0], [0.22, 0.07], [0.1, 0.12], [0.09, 0.2], [0.26, 0.3], [0.32, 0.46], [0.29, 0.52], [0.001, 0.48]], 28), null, '#ffc42e'); k.add('gloss', G.ball(0.23, 24, 16), mx(0, 0.7, 0), '#ffffff'); for (const [x, y, z] of [[0, 0.4, 0.9], [-0.85, 0.1, 0.5], [0.85, 0.1, 0.5], [0, 1, 0.05], [0, -0.55, 0.82]]) { const n = Math.hypot(x, y, z); k.add('gloss', G.ball(0.075, 10, 8), mx((x / n) * 0.175, 0.7 + (y / n) * 0.175, (z / n) * 0.175), '#17203c'); } for (const s of [-1, 1]) for (let i = 0; i < 3; i++) k.add('gloss', G.cap(0.05, 0.24 - i * 0.05, 5, 10), mx(s * (0.44 + i * 0.03), 0.52 - i * 0.12, 0, 0, 0, -s * (0.75 + i * 0.25)), '#ffd86a'); k.add('gloss', G.box(0.5, 0.12, 0.5, 0.03), mx(0, -0.06, 0), '#17305e'); }); cup.visible = false;

    // ── 球的路線：q 是一球的資料（在哪個球門、方向、力道、結果），s 是踢出去後幾秒 ──
    const fall = (y, vy, g, t) => { for (let i = 0; i < 5; i++) { const T1 = (vy + Math.sqrt(Math.max(0, vy * vy + 2 * g * (y - BR)))) / g; if (t < T1) return y + vy * t - 0.5 * g * t * t; t -= T1; y = BR; vy = (g * T1 - vy) * 0.55; if (vy < 0.5) break; } return BR; };
    const target = (q, o) => { const a = Math.abs(q.sx), sg = Math.sign(q.sx) || 1, k = q.res, gap = two || L > 1 ? (PX - W) * 0.5 - 0.02 : 1.6; o.x = (a > 1 ? sg * (W / 2 + PR * 2 + BR + Math.min((a - 1) * W * 0.5, gap - BR)) : a > POSTIN && k !== SKY ? sg * (W / 2) : q.sx * (W / 2 - BR * 0.6)); o.y = k === SKY ? H + 0.4 + (q.sy - 1) * 3 : k === BAR ? H + PR : BR + q.sy * (H - BR * 1.6); o.z = 0; if (k === FACE) { o.y = 1.13 * SK; o.z = 0.2 + 0.42 * SK; } else if (k === SAVE) { o.z = 0.42; o.y = U.clamp(o.y, q.dv ? 0.24 : 0.45 * SK, H * 0.95); } else if (k === CATCH) { o.y = 1.62 * SK; o.x = 0.32 * SK; o.z = 0.5; } return o; }, TT = { x: 0, y: 0, z: 0 };
    const kPos = (l, o) => { const s = SF; o.x = LX(l) - 0.3 * s; o.z = LZ(l) + D + 0.34 * s; return o; }, KP = { x: 0, z: 0 };
    const ballAt = (q, s, o) => {
      const l = q.l, X = LX(l), Z = LZ(l), tt = target(q, TT), T1 = q.fl, k = q.res; if (s <= 0) { o.x = X; o.y = BR; o.z = Z + D; return o; }
      if (s < T1) { const u = s / T1, arc = q.ch ? H * 0.95 + 0.5 : q.lz ? 0 : 0.12 + 0.25 * (1 - q.p); o.x = X + tt.x * u; o.z = Z + U.lerp(D, tt.z, u); o.y = U.lerp(BR, tt.y, k === SKY ? u * (0.6 + 0.4 * u) : u) + arc * 4 * u * (1 - u) + (q.lz ? Math.abs(Math.sin(u * 16)) * 0.09 * (1 - u) : 0); return o; }
      const t = s - T1, sg = Math.sign(tt.x) || 1;
      if (isGoal(k)) { const d = U.lerp(ND, NT, U.sat(tt.y / H)) - BR * 0.4, sp = q.ch || q.lz ? 2.6 : 11, e = 1 - Math.exp((-t * sp) / 1.2); o.x = X + tt.x * (1 - 0.06 * e); o.y = q.ch ? fall(tt.y, -0.6, 7, t) : fall(tt.y, 0, 9, Math.max(0, t - 0.1)); o.z = Z - d * e * (1.12 - 0.12 * U.sat((t - 0.2) * 3)); return o; }
      if (k === SAVE) { if (!q.dv) { o.x = X + tt.x; o.y = Math.max(tt.y, 0.7 * SK); o.z = Z + 0.55; return o; } const vx = Math.abs(tt.x) > W * 0.3 ? sg * 1.5 : -sg * 0.4; o.x = X + tt.x + vx * t; o.z = Z + tt.z + 4.2 * t; o.y = fall(tt.y, 3, 9, t); return o; }
      if (k === FACE) { o.x = X + tt.x + (tt.x >= 0 ? 1 : -1) * 1.1 * t; o.z = Z + tt.z + 2.7 * t; o.y = fall(tt.y, 5.6, 10, t); return o; } if (k === CATCH) { o.x = X + tt.x; o.y = tt.y; o.z = Z + tt.z; return o; }
      if (k === SKY) { const g = prop(l, q.r), u = t / 0.62, x0 = X + tt.x; if (u < 1) { o.x = U.lerp(x0, g.x, u); o.y = U.lerp(tt.y, g.y, u) + 1.5 * 4 * u * (1 - u) * (g.k ? 1.2 : 0.75); o.z = U.lerp(Z, g.z, u); } else { const h = t - 0.62; o.x = g.x + (l % 2 ? 1 : -1) * 1.3 * h; o.y = Math.max(BR, g.y + 4.2 * h - 5 * h * h); o.z = g.z + 3.4 * h; } return o; }
      if (k === WIDE) { const vz = D / T1, dz = Z === ZB ? ZB - ZW - BR - 0.1 : 2.4, u = t * vz; o.x = X + tt.x + sg * 0.15 * Math.min(1, u / dz); o.y = fall(tt.y, 0, 9, t); o.z = u < dz ? Z - u : Z - dz + (1 - Math.exp(-(u - dz) * 0.35)) * 0.9; return o; }
      kPos(l, KP); const hy = 1.16 * SF, u = t / BACKT; if (u < 1) { o.x = U.lerp(X + tt.x, KP.x, u); o.y = U.lerp(tt.y, hy, u) + 0.35 * 4 * u * (1 - u); o.z = U.lerp(Z, KP.z - 0.35 * SF, u); } else { const h = t - BACKT; o.x = KP.x + 1.6 * h; o.y = fall(hy, 4.6, 10, h); o.z = KP.z - 0.35 * SF - 1.3 * h; } return o; // 門柱、橫梁：彈回來打到踢的人
    };
    // 每個球門這一格的資料：正式比賽從 st 來；練習的時候從那支手機剛拉的那一下來
    const LQ = Array.from({ length: L }, (_, l) => ({ l, sx: 0, sy: 0, p: 0, kx: 0, dv: 0, lz: 0, ch: 0, fl: 0.4, res: 0, r: 0 })), fill = (st, l) => { const q = LQ[l]; for (const k of ['sx', 'sy', 'p', 'kx', 'dv', 'lz', 'ch', 'fl', 'res']) q[k] = st[k][l]; q.r = st.r; return q; };
    const simOf = (d, x, y, p) => { const sx = (U.clamp((Math.atan2(x, y) * 180) / PI, -THMAX, THMAX) / DEG), sy = (p / PBAR) ** 2, ch = p < CHIPP && Math.abs(sx) < CHIPX ? 1 : 0; return { l: 0, s: -RUN, sx, sy, p, kx: U.clamp(sx, -1, 1), dv: 1, lz: 0, ch, fl: ch ? 0.9 : 0.55 - 0.25 * p, res: game.judge(sx, sy, p, sx > 0 ? -1 : 1, 1, 0), r: 0 }; };

    // ── 姿勢 ──
    const long = (a, k) => { a.bones[3].scale.y = a.bones[6].scale.y = k; return a; }, headGrab = a => long(a, 1.45).j(3, -2.5, 0, 0.55).j(4, -2.1).j(6, -2.5, 0, -0.55).j(7, -2.1), kneel = a => a.z().j(9, -0.05, 0, 0.12).j(12, -0.05, 0, -0.12).j(10, 1.5).j(13, 1.5).j(11, 0.7).j(14, 0.7).r(0, -0.2, 0), sit = a => a.z().j(9, -1.45, 0, 0.16).j(12, -1.45, 0, -0.16).j(10, 0.5).j(13, 0.5).r(0, -0.4, 0);
    const kicker = (d, q, s, run, mode, dt, clock) => { // 踢的人。s：踢出去後幾秒（負的是還沒踢）；run：助跑 0～1（-1 還沒開始）
      const a = d.a, l = q.l, X = LX(l), Zs = LZ(l) + D, k = q.res, sc = SF; kPos(l, KP); const x0 = X - 1.05 * sc, z0 = Zs + 1.35 * sc; d.rx = d.rz = d.y = 0;
      if (run < 0) { d.x = x0; d.z = z0; d.tr = PI - 0.42; a.idle(0.25).j(1, 0.1 + 0.03 * Math.sin(clock * 5 + d.i)).j(9, -0.15).j(12, 0.1).r(0, Math.abs(Math.sin(clock * 4.2 + d.i)) * 0.03, 0); a.face = FC.focus; return; }
      if (s < 0) { const u = run; d.x = U.lerp(x0, KP.x, u); d.z = U.lerp(z0, KP.z, u); d.tr = PI - 0.35; d.ph += dt * 24; if (u < 0.74) a.run(d.ph, 1, 0.25); else { a.z().j(12, 1.0, 0, -0.1).j(13, 1.5).j(9, -0.25).j(10, 0.35).j(1, -0.1, -0.35).j(3, -0.6, 0, 1.2).j(6, 0.8, 0, -0.5).j(4, -0.4).j(7, -0.5); a.kk = 45; } a.face = FC.effort; return; } // 最後一步：腳往後拉
      d.x = KP.x; d.z = KP.z; d.tr = PI - 0.1; const e = s - q.fl;
      if (s < 0.3 || e < 0) { const f = U.sat(s / 0.09); a.z().j(12, U.lerp(0.6, q.ch ? -0.75 : -1.65, f), 0, 0.08).j(13, q.ch ? 0.6 : 0.1).j(9, 0.12).j(10, 0.2).j(1, q.ch ? 0.05 : -0.16, 0.35).j(3, 0.7, 0, 0.6).j(6, -0.9, 0, -0.9).j(4, -0.4).j(7, -0.4).r(0, q.ch ? 0 : 0.05, 0); a.kk = 60; a.face = FC.effort; if (s > 0.32) { a.idle(0).j(1, 0.12).j(3, -0.5, 0, 0.25).j(6, -0.5, 0, -0.25).j(4, -0.9).j(7, -0.9); a.kk = 14; a.face = FC.focus; } return; }
      if (k === CHIP) { d.tr = 0; const u = U.sat(e / 1.4); d.z = KP.z + u * 0.9; d.x = KP.x - u * 0.2; d.ph += dt * 6; a.run(d.ph, 0.32, -0.05).j(3, -0.2 - Math.sin(d.ph) * 0.33, 0, 1.35).j(6, -0.2 + Math.sin(d.ph) * 0.33, 0, -1.35).j(4, 0.6).j(7, 0.6).j(2, -0.22, Math.sin(clock * 2) * 0.2); a.kk = 14; a.face = FC.blink; return; } // 張開雙手、閉著眼睛慢慢走開
      if (isGoal(k)) {
        d.tr = 0; const c = (d.i * 2 + q.r) % 3; a.face = FC.happy;
        if (c === 0) { const u = U.easeOut(e / 0.75); d.z = KP.z + u * 1.35; kneel(a).j(1, -0.32).j(2, -0.3).j(3, -0.3, 0, 2.1 + 0.15 * Math.sin(clock * 15)).j(6, -0.3, 0, -2.1 - 0.15 * Math.sin(clock * 15)); a.kk = 24; d.slide = u < 0.95 ? 1 : 0; } // 跪滑
        else if (c === 1) { const u = U.sat(e / 0.62), th = U.smooth(0.05, 1, u) * PI * 2, h = Math.sin(u * PI) * 0.95; if (u < 1) { d.rx = th; const cc = 0.62 * sc; d.y = cc + h - cc * Math.cos(th); d.z = KP.z + u * 0.9 - cc * Math.sin(th); a.squat(0.9 * Math.sin(u * PI)).j(3, -1.2, 0, 0.2).j(6, -1.2, 0, -0.2); a.kk = 40; } else { d.z = KP.z + 0.9; a.cheer(9); } } // 前空翻
        else { a.cheer(10); d.z = KP.z + U.sat(e / 0.4) * 0.35; d.tr = Math.sin(clock * 7) * 0.5; } return;
      }
      if (k === POST || k === BAR) { const h = e - BACKT; if (h < 0) { a.shock(); a.face = FC.shock; return; } const u = U.sat(h / 0.28); d.tr = 0; d.y = Math.sin(u * PI) * 0.5; d.z = KP.z + u * 0.25; sit(a).j(1, -0.1, 0, Math.sin(clock * 6) * 0.14).j(2, 0.05, 0, Math.sin(clock * 6 + 1) * 0.22).j(3, 0.35, 0, 0.5).j(6, 0.35, 0, -0.5); a.kk = 24; a.face = h < 0.12 ? FC.shock : FC.dizzy; d.star = h > 0.1 ? 1 : 0; return; } // 被自己的球打中：轉一圈、一屁股坐下，眼冒金星
      if (k === SKY || k === WIDE) { d.tr = k === SKY ? 0.1 : (q.sx > 0 ? 0.7 : -0.7); if (e < 0.22) { headGrab(a.idle(0)); a.kk = 30; a.face = FC.shock; return; } headGrab(kneel(a)).j(1, -0.05 + 0.03 * Math.sin(clock * 9)).j(2, e < 0.75 ? -0.35 : 0.25, Math.sin(clock * 8) * 0.18); a.kk = 20; a.face = e < 0.75 ? FC.shock : FC.sad; return; } // 雙手抱頭跪下來
      d.tr = 0.12; if (k === CATCH) { a.slump().j(1, -0.3).j(2, -0.5); a.kk = 16; a.face = e < 0.5 ? FC.shock : FC.sad; return; } headGrab(a.squat(0.55 * U.sat(e / 0.25))).j(1, 0.1).j(2, 0.05, Math.sin(clock * 9) * 0.3); a.kk = 22; a.face = e < 0.4 ? FC.shock : FC.sad;
    };
    const RCH = 1.4 * SK, keeper = (d, q, s, mode, dt, clock, only) => { // 守的人。only：練習時自己撲一下看看，沒有球
      const a = d.a, l = q.l, X = LX(l), Z = LZ(l) + 0.2, k = only ? 0 : q.res; d.rx = d.rz = d.y = 0; d.tr = 0; d.x = X; d.z = Z;
      const ready = () => { const b = Math.abs(Math.sin(clock * 5 + d.i * 0.9)); a.squat(0.42 + 0.12 * b).j(3, -0.75, 0, 0.95).j(6, -0.75, 0, -0.95).j(4, 0.1).j(7, 0.1); d.x = X + Math.sin(clock * 2.6 + d.i) * 0.09; a.kk = 18; a.face = FC.focus; };
      if (s < 0) return ready(); const T1 = q.fl, e = s - T1, tt = target(q, TT);
      if (q.dv) {
        const saved = k === SAVE, kx = k === CHIP ? (Math.sign(q.kx) || 1) * Math.max(Math.abs(q.kx), 0.62) : q.kx, sg = Math.sign(saved ? tt.x : kx) || 1, hx = Math.abs(saved ? tt.x : kx * (W / 2) * 0.93), hy = saved ? tt.y : k === CORNER ? tt.y - 0.42 : 0.85, tm = Math.min(1.5, Math.asin(U.clamp(hx / RCH, 0, 1))), TD = Math.min(T1, 0.42), u = U.easeOut(U.sat(s / TD)) ** 0.8, down = U.sat((s - TD) / 0.22), up = saved || only ? U.smooth(0.5, 0.85, s - TD) : 0, tl = tm * u;
        const bx = hx - RCH * Math.sin(tm), by = Math.max(0, hy - RCH * Math.cos(tm)) * u + Math.sin(U.sat(s / TD) * PI) * 0.18, flat = 0.24 * SK * Math.sin(tl); d.rz = -sg * tl * (1 - up); d.x = X + sg * (bx * u + down * 0.25 * Math.sin(tm)) + sg * up * 0.4; d.y = Math.max(flat, U.lerp(by, 0, down * down)) * (1 - up);
        if (up > 0) { if (only) { a.idle(0.4); a.face = FC.happy; return; } const c = Math.abs(Math.sin(clock * 11)); a.squat(0.3).j(3, -2.5 + c * 0.9, 0, 0.35).j(6, -2.5 + c * 0.9, 0, -0.35).j(4, -1.3).j(7, -1.3).j(2, -0.25).r(0, c * 0.14, 0); a.kk = 26; a.face = c > 0.4 ? FC.happy : FC.effort; return; } // 握拳大吼
        if (tm < 0.5 && saved) { a.squat(U.sat((1.35 * SK - hy) / SK) * 1.1).j(3, -1.9, 0, 0.1).j(6, -1.9, 0, -0.1); d.rz *= 0.5; } else a.z().j(3, -2.95, 0, 0.1).j(6, -2.95, 0, -0.1).j(9, -0.35, 0, 0.12).j(12, 0.25, 0, -0.1).j(10, 0.6).j(13, 0.25);
        a.kk = 34; a.face = FC.effort; if (saved && Math.abs(e) < 0.12) d.hold = 1;
        if (!only && !saved && e > 0) { // 趴在地上回頭看球進門，再搥地板
          const z2 = e > 0.75; a.z().j(sg > 0 ? 3 : 6, -2.7, 0, 0).j(sg > 0 ? 6 : 3, isMiss(k) ? -0.6 : z2 ? -1.6 + 0.7 * Math.sin(clock * 16) : -1.2, 0, 0).j(sg > 0 ? 7 : 4, -0.9).j(9, -0.25 + 0.35 * Math.sin(clock * 9), 0, 0.1).j(12, -0.25 - 0.35 * Math.sin(clock * 9), 0, -0.1).j(10, 0.5).j(13, 0.5).j(2, -0.15, z2 ? 0 : (q.sx * W * 0.5 * -1 + kx > 0 ? 1 : -1) * 0.9, -sg * -0.45); a.kk = 18; a.face = isMiss(k) ? FC.happy : z2 ? FC.sad : FC.shock; } return;
      }
      // 沒有撲：站在中間
      if (k === FACE) { const h = e; if (h < 0) { ready(); if (h > -0.12) a.face = FC.shock; return; } const u = Math.exp(-h * 3.2); d.z = Z - 0.22 * U.sat(h / 0.15); a.z().j(1, -0.5 * u, 0, Math.sin(clock * 6) * 0.16).j(2, -0.75 * u, 0, Math.sin(clock * 6 + 1) * 0.26).j(3, -0.3, 0, 0.5 + 1.1 * u).j(6, -0.3, 0, -0.5 - 1.1 * u).j(9, -0.3, 0, 0.25).j(12, -0.1, 0, -0.25).j(10, 0.4).j(13, 0.4).r(Math.sin(clock * 5) * 0.06, -0.03, 0, 0, 0, Math.sin(clock * 5) * 0.12); a.kk = 30; a.face = FC.dizzy; d.star = 1; return; } // 用臉擋
      if (k === CATCH) { if (e < -0.25) return ready(); long(a, 1.45).idle(0.2).j(3, -2.8, 0, 0.3); if (e > 0.12) a.j(6, -1.5, 0, 0.25 + 0.42 * Math.sin(clock * 13)).j(7, -1.15).j(8, 0, 0, 0.4 * Math.sin(clock * 13)); a.kk = 26; a.face = e < 0.12 ? FC.focus : FC.happy; d.one = e >= 0 ? 1 : 0; return; } // 單手接住，搖搖手指
      if (k === SAVE) { d.x = X + tt.x * 0.92 * U.smooth(0, T1, s); if (e < 0) { ready(); d.x = X + tt.x * 0.92 * U.smooth(0, T1, s); return; } a.idle(0.2).j(3, -1.25, 0, -0.32).j(6, -1.25, 0, 0.32).j(4, -0.55).j(7, -0.55).r(0, Math.abs(Math.sin(clock * 8)) * 0.1, 0); a.kk = 30; a.face = FC.happy; d.hold = 1; return; }
      if (e < 0) return ready(); if (isMiss(k)) { if (e < 0.3) { a.idle(0).j(2, k === SKY ? -0.5 : 0, q.sx > 0 ? 0.6 : -0.6); a.face = FC.shock; return; } const c = Math.abs(Math.sin(clock * 10)); a.idle(0).j(1, 0.25 * c - 0.1).j(6, -1.55, 0, 0.1).j(3, -0.6, 0, 0.2).j(4, -1.7).r(0, c * 0.09, 0); a.kk = 24; a.face = FC.happy; return; } // 指著對方笑
      if (e < 0.55) { a.shock().j(2, 0, q.sx > 0 ? 0.7 : -0.7); a.face = FC.shock; } else { a.slump(); a.kk = 14; a.face = FC.sad; }
    };

    V.light(0, (ZF + ZB) / 2 - 0.5, Math.max(6.5, HW + 1.5)); let clock = 0, seenR = -9, kicked = -9, shook = -9, hype = 0, drumT = 0; const popped = Array(L).fill(-9), frameHit = Array(L).fill(-9), skyHit = Array(L).fill(-9);
    // 鏡頭：從踢球那一側的後上方往球門看，不轉。左右剛好框住所有球門
    const FOV = 30, TN = Math.tan((FOV * PI) / 360), EL = two ? 0.5 : [0, 0.23, 0.27, 0.31, 0.33][L], CZ = (ZF + ZB) / 2, ce = Math.cos(EL), se = Math.sin(EL), see = (d, cy, x, y, z) => { const q = d + (y - cy) * -se - (z - CZ) * ce; return [x / (q * TN * 1.7778), ((y - cy) * ce - (z - CZ) * se) / (q * TN)]; }; // see：某個點在畫面上的位置（-1～1）
    const XL = L === 1 ? -2.2 : -((nf - 1) / 2) * PX - off - 1.05 * SF - 0.75, FEET = ZF + 1.35 * SF + 0.45, fit = (lo, hi, c0) => { for (let d = 8; d < 110; d += 0.1) { let cy = c0; while (cy > -30 && see(d, cy, 0, 0, FEET)[1] < lo) cy -= 0.02; if (see(d, cy, 0, H + 0.1, ZB)[1] < hi && see(d, cy, HW + (L === 1 ? 1 : -0.25), 0, ZB)[0] < 0.96 && see(d, cy, XL, 0.8, FEET)[0] > -0.97) return [d, cy]; } return [40, 1]; }, [CD, CY] = fit(-0.9, two ? 0.42 : 0.4, 3), [TD, TY] = fit(-0.7, 0.03, 16); // TD、TY：開賽前的鏡頭。上面有立體的標題字、下面有說明紙條，球門和踢球的人要縮在中間那一段
    const DB = CD + (CZ - DZ) * ce, VX = DB * TN * 1.7778; // VX：看台那個距離畫面有多寬（一半）。大鼓放在計分板旁邊，不要被擋住
    drums.forEach((g, i) => { g.x = (nD === 1 || i ? 1 : -1) * VX * 0.72; g.g.position.x = g.x; });
    const cp = new T.Vector3(0, CY + Math.sin(EL) * CD, CZ + Math.cos(EL) * CD), up = new T.Vector3(0, Math.cos(EL), -Math.sin(EL)), fw = new T.Vector3(0, -Math.sin(EL), -Math.cos(EL)), STARS = (x, y, z, sc) => { for (let j = 0; j < 4; j++) { const an = clock * 5.5 + j * 1.571; Q.copy(QC); put(stars, x + Math.cos(an) * 0.46 * sc, y + 0.05 * Math.sin(an * 2), z + Math.sin(an) * 0.3 * sc, sc * 1.15, '#ffd84a'); } };

    return {
      names: true, nameUp: p => { const st = game.st; return st.ph === 1 && !st.end && st.r >= 0 ? 0.08 : 0; },
      update(st, dt, mode, info = {}) {
        const res = mode === 'result', rest = !res && (mode === 'title' || mode === 'try' || st.r < 0), live = !rest && !res, on = dt > 0 && live, pt = st.pt; clock += dt; hype = Math.max(0, hype - dt); for (const m of ALL) m.count = 0; QC.copy(V.root.quaternion).invert().multiply(V.stage.views[0].cam.quaternion); boardT.offset.x = (clock * 0.035) % 1; cup.visible = false; Q.identity();
        gate.visible = true; if (st.r !== seenR) { seenR = st.r; for (const d of P) { d.fx = d.x; d.fz = d.z; } }
        const s = live && st.ph === 3 ? pt : -1, run = live ? (st.ph === 2 ? U.sat(pt / RUN) : st.ph === 3 ? 1 : -1) : -1, ks = rest ? 0 : Math.max(0, st.r) % 2;
        for (const d of P) {
          const { i, a, t } = d, l = st.lane[i], me = t === ks, p = ps[i]; d.star = d.hold = d.one = d.slide = 0; if (!a) { d.bd.visible = !res && !me; d.gun.visible = !res && me; const o = me ? d.gun : d.bd; o.position.set(LX(l), 0, me ? LZ(l) + D + 0.2 : LZ(l) + 0.2); o.scale.setScalar(me ? SF : SK * 0.95); continue; } a.update(dt); long(a, 1);
          if (res) { // 結果：排好面對鏡頭；贏的第一個人舉獎盃、其他人又跳又叫，輸的坐在草皮上
            const j = team[t].indexOf(p), n = team[t].length, win = info.win < 0 || info.win === t, c = Math.min(4, n), r = j >= 4 ? 1 : 0; d.x = (t ? 1 : -1) * (0.95 + (j % 4) * Math.min(1.4, 5.2 / c) + r * 0.62); d.z = ZF - 0.4 - r * 1.35; a.g.scale.setScalar(1.2); a.g.position.set(d.x, 0, d.z); a.g.rotation.set(0, 0, 0);
            if (!win) { sit(a).j(1, 0.12).j(2, -0.12, Math.sin(clock * 1.2 + i) * 0.25).j(3, -0.75, 0, 0.05).j(6, -0.75, 0, -0.05).j(4, -0.5).j(7, -0.5); a.kk = 14; a.face = FC.sad; a.apply(dt); }
            else if (j === 0 && info.win >= 0) { long(a, 1.5).z().j(3, -2.95, 0, 0.12).j(6, -2.95, 0, -0.12).j(4, 0.1).j(7, 0.1).r(0, Math.abs(Math.sin(clock * 6)) * 0.12, 0); a.kk = 20; a.face = FC.happy; a.apply(dt); a.g.updateMatrixWorld(true); a.hand(1, v); a.hand(-1, w); w.add(v).multiplyScalar(0.5); V.root.worldToLocal(w); cup.visible = true; cup.position.set(w.x, w.y + 0.3, w.z + 0.02); cup.rotation.y = Math.sin(clock * 1.5) * 0.5; cup.scale.setScalar(1.1); }
            else { a.cheer(6 + (i % 3)); a.face = FC.happy; a.apply(dt); } Q.identity(); put(rings, d.x, 0.02, d.z, 1.2, t ? '#3f86ff' : '#ff4a38'); continue;
          }
          let q = LQ[l]; if (live) fill(st, l); else q.l = l;
          // 練習：大螢幕顯示這支手機會踢到哪（正式比賽不顯示），放開就真的踢／撲一下
          if (rest) {
            const an = p.an, m = an && an.b & 1 ? Math.hypot(an.x, an.y) : 0; if (mode === 'try' && m > 0.08) { d.was = m; d.ax = an.x / m; d.ay = an.y / m; const f = simOf(d, d.ax, d.ay, Math.min(1, m)); f.l = l; const o = target(f, TT), X = LX(l), Z = LZ(l), ok = isGoal(f.res); if (me) { Q.identity(); put(aimR, X + o.x, o.y, Z + 0.05, 1.15 + 0.1 * Math.sin(clock * 12), ok ? '#6dff8a' : '#ff5a3c'); for (let j = 1; j < 16; j++) { ballAt(f, (f.fl * j) / 16, O); put(dots, O.x, O.y, O.z, 0.045 + 0.03 * (j / 16), ok ? '#ffffff' : '#ffb09c'); } } else { Q.identity(); put(aimB, X + f.kx * W * 0.5, H / 2, Z + 0.1, S.set(REACH * W, H, 1)); put(aimR, X + f.kx * W * 0.5, H * 0.5, Z + 0.12, 1.3, '#6dff8a'); } }
            else if (d.was) { d.sim = simOf(d, d.ax, d.ay, Math.min(1, d.was)); d.sim.l = l; if (!me) { d.sim.s = 0; d.sim.fl = 0.42; } d.was = 0; }
            if (d.sim) { d.sim.s += dt; if (d.sim.s > d.sim.fl + (me ? 1.5 : 1)) d.sim = null; }
          }
          d.sc = null; const sm = rest ? d.sim : null; if (me) sm ? kicker(d, sm, sm.s, sm.s < 0 ? 1 + sm.s / RUN : 1, mode, dt, clock) : kicker(d, q, s, run, mode, dt, clock); else sm ? keeper(d, sm, sm.s, mode, dt, clock, 1) : keeper(d, q, s, mode, dt, clock);
          if (live && st.ph === 0 && st.r > 0 && pt < 0.9) { const u = U.smooth(0, 0.86, pt), tx = d.x, tz = d.z; d.x = U.lerp(d.fx, tx, u); d.z = U.lerp(d.fz, tz, u); if (u < 0.97) { d.x += Math.sin(u * PI) * (me ? -0.9 : 0.9); d.ph += dt * 21; a.run(d.ph, 1, 0.25); a.face = FC.idle; d.tr = Math.atan2(tx - d.fx, tz - d.fz); } } // 攻守交換：小跑步，兩隊從不同邊繞過去
          if (d.fresh || dt > 0.5) { d.ry = d.tr; d.fresh = 0; } else d.ry = Math.abs(d.rz) + Math.abs(d.rx) > 0.01 ? d.tr : U.angDamp(d.ry, d.tr, 15, dt); const sc = sz(d.z, l); a.g.scale.setScalar(sc); a.g.position.set(d.x, d.y, d.z); a.g.rotation.set(d.rx, d.ry, d.rz); a.apply(dt); d.s = sc;
          if (d.star) { a.bones[2].getWorldPosition(w); V.root.worldToLocal(w); STARS(w.x, w.y + 0.82 * sc, w.z, sc); } if (d.slide && on && Math.random() < 0.4) { V.w(d.x, 0.05, d.z, w); V.fx.dust(w.x, w.y, w.z, 2, { c: '#7cc46a', s: 0.16 }); }
          Q.identity(); if (d.y < 0.4) put(rings, d.x, 0.02, d.z, sc * (p.bot ? 0.95 : 1.15), t ? '#3f86ff' : '#ff4a38');
          if (live && st.ph === 1) { const ok = st.dc[i], b = ok ? 1 : 1 + 0.06 * Math.sin(clock * (pt > DECIDE - 0.9 ? 22 : 6) + i); a.bones[2].getWorldPosition(w); V.root.worldToLocal(w); Q.copy(QC); w.x += 0.8 * sc; put(ok ? done : think, w.x, w.y + 0.42 * sc, w.z, sc * b * (two ? 1.1 : 0.9)); Q.identity(); }
        }
        // ── 球和球網 ──
        if (!res) for (let l = 0; l < L; l++) {
          let q = LQ[l], bs = s; const kd = P[st.ks[l]], gd2 = P[st.gs[l]]; if (rest) { const sm = kd && kd.sim; if (sm) { q = sm; bs = sm.s; } else bs = -1; } ballAt(q, bs, O); const e = bs - q.fl, k = q.res;
          if (live && e >= 0 && gd2.a) { if (gd2.one) { gd2.a.g.updateMatrixWorld(true); gd2.a.hand(1, w); V.root.worldToLocal(w); O.x = w.x; O.y = w.y + BR * 0.9; O.z = w.z + 0.04; } else if (gd2.hold && !q.dv) { gd2.a.g.updateMatrixWorld(true); gd2.a.hand(1, w); gd2.a.hand(-1, v); w.add(v).multiplyScalar(0.5); V.root.worldToLocal(w); O.x = w.x; O.y = w.y; O.z = w.z + 0.1; } }
          const spin = bs > 0 ? bs * (q.ch ? -7 : 16) : 0.4; Q1(-spin, l + spin * 0.3, 0); put(balls, O.x, O.y, O.z, two ? 1.12 : 1); Q.identity(); if (bs > 0 && e < 0.62 && (e < 0 || k === SKY)) for (let j = 1; j < 7; j++) { const b = bs - j * 0.022; if (b < 0) break; ballAt(q, b, TR); put(trail, TR.x, TR.y, TR.z, BR * (0.95 - j * 0.12), '#ffffff'); }
          const gl = isGoal(k) && e > 0, tt = target(q, TT); bulge(nets[l], gl ? (q.ch || q.lz ? 0.28 : 0.62) * (1 - Math.exp(-e * 16)) * Math.exp(-e * 1.7) * (1 + 0.3 * Math.sin(e * 17) * Math.exp(-e * 3)) : 0, tt.x, tt.y);
          const fid = live ? st.r : rest && kd && kd.sim ? 100 + Math.floor(clock * 0.3) : -1; if (dt > 0 && e >= 0 && popped[l] !== fid && (live || k)) { // 球到門口的那一下
            popped[l] = fid; V.w(O.x, O.y, O.z, w); if (gl) { V.fx.pop(w.x, w.y, w.z + 0.2, '#ffffff', 14, { v: 3, s: 0.05 }); hype = 1.5; if (live && wordR !== st.r) { wordR = st.r; wordAt = clock; wordD(WORDS[st.word], ks); V.stage.flash(0.1, [1, 0.97, 0.85]); V.dir.shake(0.16); } if (L <= 2) V.fx.confetti(w.x, w.y + 1, w.z - 1, 26, 3, { up: 3 }); }
            else if (k === SAVE || k === CATCH) { V.fx.pop(w.x, w.y, w.z, '#ffffff', 12, { v: 3.4, s: 0.06 }); hype = 0.8; } else if (k === FACE) { V.fx.pop(w.x, w.y, w.z + 0.2, '#ffd23f', 22, { v: 4.4, s: 0.075 }); V.dir.shake(0.3); hype = 1; } else if (k === POST || k === BAR) { V.fx.pop(w.x, w.y, w.z + 0.1, '#ffffff', 20, { v: 5, s: 0.06, hdr: 2.4 }); V.dir.shake(0.24); hype = 0.7; } }
          if (dt > 0 && (k === POST || k === BAR) && e > BACKT && frameHit[l] !== fid && bs > 0) { frameHit[l] = fid; V.w(O.x, O.y, O.z, w); V.fx.pop(w.x, w.y, w.z, '#ffd23f', 18, { v: 4, s: 0.075 }); V.dir.shake(0.2); }
          if (dt > 0 && k === SKY && e > 0.62 && skyHit[l] !== fid && bs > 0) { skyHit[l] = fid; const g = prop(l, q.r); g.hit = 0; V.w(g.x, g.y, g.z + 0.2, w); V.fx.pop(w.x, w.y, w.z, '#ffd23f', 24, { v: 5, s: 0.09 }); V.dir.shake(0.18); }
        }
        if (on && s >= 0 && kicked !== st.r) { kicked = st.r; for (let l = 0; l < L; l++) { V.w(LX(l), 0.08, LZ(l) + D, w); V.fx.dust(w.x, w.y, w.z, 5, { c: '#8fd07a', s: 0.2, up: 1.2 }); } V.dir.shake(0.1); }
        // ── 進球的大字 ──
        { const u = (clock - wordAt) / 1.15; word.visible = live && u >= 0 && u < 1; if (word.visible) { const dd = CD * 0.62, hh = TN * dd, z = (two ? 0.95 : 1.05) * hh * Math.max(0.01, U.back(U.sat(u / 0.18)) * (u > 0.85 ? (1 - u) / 0.15 : 1)); word.position.copy(cp).addScaledVector(fw, dd).addScaledVector(up, hh * (two ? 0.45 : 0.39)); word.quaternion.copy(QC); word.rotateZ(Math.sin(u * 22) * 0.04); word.scale.set(z, z, 1); } }
        // ── 看台：鼓手、攝影師、圍巾、旗子 ──
        const ex = rest ? 0.2 : res ? 1 : hype > 0 ? 1 : st.ph === 1 || st.ph === 2 ? 0.34 : 0.5; drumT += dt * (hype > 0 || res ? 4 : st.ph === 1 && live ? 7 : 2.2);
        drums.forEach((g, i) => { g.hit += dt; const c = Math.sin(drumT * PI + i), h = g.hit < 1.6, a = g.a; g.g.rotation.set(h ? -0.5 * Math.exp(-g.hit * 3) * Math.cos(g.hit * 14) : 0, i ? -0.1 : 0.1, h ? 0.12 * Math.sin(g.hit * 25) * Math.exp(-g.hit * 3) : 0); g.g.scale.setScalar(1 + (h ? 0.3 * Math.exp(-g.hit * 5) * Math.cos(g.hit * 26) : 0.03 * Math.max(0, -c))); a.update(dt); a.g.scale.setScalar(1.1); a.at(g.x + (i ? 1.1 : -1.1), DY, DZ + 0.12, i ? -0.7 : 0.7); if (h) { a.shock(); a.face = FC.shock; } else { a.idle(0.3).j(i ? 6 : 3, 0, 0, i ? -2.4 : 2.4).j(i ? 3 : 6, -1.5 + 0.55 * c, 0, i ? 0.2 : -0.2); a.kk = 30; a.face = FC.happy; } a.apply(dt); a.g.updateMatrixWorld(true); a.hand(i ? 1 : -1, w); V.root.worldToLocal(w); g.st.position.copy(w); g.st.rotation.set(1.1 + 0.4 * c, 0, i ? 0.9 : -0.9); });
        photos.forEach((g, i) => { g.hit += dt; const a = g.a, h = g.hit; a.update(dt); long(a, 1); a.at(g.x, -0.18, g.z, 0); if (h < 1.9) { headGrab(a.idle(0)).j(2, -0.2, Math.sin(clock * 9) * 0.3); a.kk = 26; a.face = FC.shock; } else { a.idle(0.2).j(3, -1.55, 0, -0.35).j(6, -1.55, 0, 0.35).j(4, -0.9).j(7, -0.9); a.face = FC.focus; } a.apply(dt); a.bones[2].getWorldPosition(w); V.root.worldToLocal(w); const u = Math.min(h, 1.9); if (h < 1.9) { g.hat.position.set(w.x + (i % 2 ? 1 : -1) * u * 0.9, Math.max(0.75 + 0.1, w.y + 0.5 + 4.2 * u - 5 * u * u), w.z + 0.25 * u); g.hat.rotation.set(u * 9, u * 5, 0); } else { g.hat.position.set(w.x, w.y + 0.36, w.z); g.hat.rotation.set(-0.08, 0, 0); } g.cam.position.set(w.x, w.y + (h < 1.9 ? -0.65 : 0.12), w.z + 0.5); g.cam.rotation.x = h < 1.9 ? 0.5 : -0.05; }); // 帽子被打飛，兩秒後又戴回去
        scarf.count = flag.count = pole.count = 0; SCF.forEach((q, i) => { const b = Math.abs(Math.sin(clock * (3.5 + q[3] * 3) + i)) * (0.05 + 0.2 * ex); Q1(0.1, 0, Math.sin(clock * (4 + q[4] * 2) + i) * (0.1 + 0.25 * ex)); put(scarf, q[0], q[1] + 1.52 + b, q[2] + 0.16, 1, q[0] < 0 ? '#ff4a38' : i % 2 ? '#ffffff' : '#3f86ff'); }); FLG.forEach((q, i) => { Q1(0.15, 0, Math.sin(clock * 2.2 + i * 1.7) * (0.25 + 0.3 * ex)); put(flag, q[0], q[1] + 1.25, q[2] + 0.2, 1, q[0] < 0 ? '#ff3b2c' : '#ffffff'); put(pole, q[0], q[1] + 1.25, q[2] + 0.2, 1, '#e8dcc0'); }); Q.identity();
        for (const m of [...ALL, scarf, flag, pole]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } V.world.excite = ex;
      },
      cam(st, mode) {
        if (mode === 'result') { const n = Math.min(4, Math.max(team[0].length, team[1].length)), b = team.some(q => q.length > 4), hw = 0.95 + (n - 1) * Math.min(1.4, 5.2 / n) + (b ? 1.5 : 1.1), d = Math.max(10.2, hw / (TN * 1.7778 * 1.2) + 0.6), ly = n < 3 ? 1.8 : 1.65; V.lens(d, 20, 0.12); return V.shot([0, ly + d * (b ? 0.24 : 0.16), ZF - 0.8 + d], [0, ly, ZF - 0.8], 36); }
        if (mode === 'title' || mode === 'try') { V.lens(TD, 90, 0.05); return V.shot([0, TY + se * TD, CZ + ce * TD], [0, TY, CZ], FOV); } const k = st.ph === 2 ? 0.965 : st.ph === 1 ? 1 - 0.02 * U.sat(st.pt / 2) : 1; V.lens(CD, 60, 0.05); return V.shot([0, CY + se * CD * k, CZ + ce * CD * k], [0, CY, CZ], FOV); // 決定的時候慢慢往前推，哨音響再推一點
      },
      end() { V.world.g.visible = hidden; for (const j of junk) j.dispose(); for (const m of [...ALL, scarf, flag, pole]) m.dispose(); },
    };
  },
};
const TR = { x: 0, y: 0, z: 0 }; // 畫球的尾巴用的暫存座標
