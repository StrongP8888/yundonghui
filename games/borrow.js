// 借物賽跑：日本運動會的「借り物競走」。手機上出一張題目卡（找：戴草帽的人），跑進場邊的來賓裡把那個人找出來，牽回自己隊的終點。
// 街機邏輯：題目只有自己的手機和頭上的牌子看得到，所以全場的人都在找不一樣的人、互相大喊；來賓有的慢（阿嬤）、有的把你夾在腋下跑（相撲選手）、有的拉著你亂衝（柴犬），
// 校長全場只有一個，兩隊同時要借就會當場搶起來；只推搖桿也會自動牽到對的人；最後 12 秒每送到一個多 1 分，落後的隊還追得回來。
// 座標：x 往畫面右，z 往鏡頭。紅隊的終點是左邊整條線，白隊是右邊整條線。
const SECS = 60, SPD = 5, HOLD = 3.35, R = 0.45, LINE = 1.2, BACK = 6;                       /* 空手跑速、牽著人的跑速（再乘那個人的倍率）、人的半徑、終點線離場邊多遠、來賓跑回座位的速度 */
const REACH = 1.5, AUTO = 1.05, STAY = 0.5, FOLLOW = 0.95, WRONG = 0.7, JOYT = 1;             /* 按黃鍵牽得到多遠、多近會自動牽、要站多久、跟在後面多遠、牽錯愣多久、送到之後歡呼多久才發新題目 */
const TUG = 1, SIT = 1, SAFE = 3, CALL = 1.6, CALLCD = 5, LOST = 3;                          /* 拉扯幾秒、搶輸坐多久、搶完幾秒內不能再搶、來賓舉手跳多久、喊的冷卻、幾秒沒人可借就換題目 */
const EVENTS = [18, 40], FINAL = 12, LOVEP = 0.08, SHOT = 2.5, POSE = 0.35;                   /* 校長事件的時間、最後衝刺、出「喜歡的人」的機率、相機爸爸幾秒拍一次、停多久 */
const HAT = 0, SPEC = 1, BAL = 2, FAN = 3, MASK = 4, CAM = 5, GRAN = 6, SUMO = 7, DOG = 8, BOSS = 9, LOVE = 10;
const KIND = [ // 手機上的大字、題目、牽著走的速度倍率、送到幾分
  ['帽', '找：戴草帽的人', 1, 1], ['鏡', '找：戴眼鏡的人', 1, 1], ['球', '找：拿氣球的小孩', 1.05, 1], ['扇', '找：拿扇子的人', 1, 1], ['面', '找：戴狐狸面具的人', 1, 1], ['相', '找：拿相機的爸爸', 0.9, 1],
  ['嬤', '找：阿嬤', 0.62, 2], ['撲', '找：相撲選手', 1.15, 2], ['犬', '找：柴犬', 1.25, 1], ['校', '找：校長', 0.75, 3], ['愛', '找：你喜歡的人，誰都可以', 1, 1],
];
const FREE = 0, HELD = 1, PULL = 2, HOME = 3, YAY = 4;                                      /* 來賓的狀態：空著、被牽著、被兩邊拉扯、跑回座位、在終點一起歡呼 */

export default {
  id: 'borrow', name: '借物賽跑', tag: '照卡片去借人', mode: 'stick', btn: ['牽', '喊'], even: true, secs: SECS, time: 'golden', at: '19:10', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false, lift: -0.17,
  how: '手機上會出題。找到那個人，牽回自己隊的終點',
  awards: [['借物王', 'brGot', 5, n => `借到 ${n} 個人`], ['搶人獎', 'brSteal', 1, n => `搶贏 ${n} 次`], ['認錯人獎', 'brWrong', 3, n => `認錯 ${n} 次`], ['校長的朋友', 'brBoss', 1, n => `把校長牽回來 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), Z = (v = 0) => ps.map(() => v), idx = ps.map(p => team[p.team].indexOf(p)), side = i => (ps[i].team ? 1 : -1);
    const u = K.clamp((N - 2) / 14, 0, 1), HW = K.lerp(10.5, 16, u), HD = K.lerp(5.2, 7.5, u), GOAL = HW - LINE, pace = HOLD * K.lerp(1, 0.73, u), more = n.map(k => Math.max(n[0], n[1]) / k); // pace：場上人多分數會太高，牽人的速度稍微慢一點；more：人數不同時人少的那隊分數照比例補（正式比賽會補電腦到一樣多）
    const start = i => { const m = n[ps[i].team], two = m > 4 ? 2 : 1, r = idx[i] % two; return [side(i) * (HW - 0.6 - r * 1.5), (idx[i] - (m - 1) / 2) * ((HD * 2 - 1.8) / Math.max(m, 2))]; };

    // ── 來賓 ── 每人一張野餐墊（hx, hz），散在中間；離終點線至少 3.5 公尺、彼此隔 2.2 公尺；校長固定站在後方中間的本部前面，他旁邊多空一點
    const M = K.clamp(8 + Math.round(1.3 * N), 10, 28), list = [BOSS, DOG, SUMO, GRAN]; if (N >= 10) list.push(DOG); if (M >= 18) list.push(SUMO, GRAN);
    for (let k = 0, o = Math.floor(rng() * 6); list.length < M; k++) list.push((k + o) % 6);
    const seat = [[0, -HD + 0.75]], AX = HW - LINE - 3.5, AZ = HD - 0.8; let gap = 3;
    while (seat.length < M) { let best = null, bd = -1; for (let k = 0; k < 24; k++) { const x = (rng() * 2 - 1) * AX, z = (rng() * 2 - 1) * AZ, d = Math.min(...seat.map((s, j) => Math.hypot(s[0] - x, s[1] - z) * (j ? 1 : 0.72))); if (d > gap) { best = [x, z]; break; } if (d > bd) { bd = d; best = [x, z]; } } if (bd < gap) gap = Math.max(2.2, gap - 0.05); seat.push(best); }
    // 選手：q 題目（KIND 的編號，-1 沒有）、qn 第幾張題目、hold 牽著第幾個來賓（-1 沒有）、ht 牽了多久、wr 牽錯愣住、wk 牽錯了誰、dn 坐在地上、joy 在終點歡呼、
    //       tug 在第幾組拉扯裡（-1 沒有）、cd 喊的冷卻、sh 正在喊、st 拍照停住、got 送到幾個人、pt 得幾分
    // g 來賓：k 種類、c 造型編號、s 狀態、by 被誰牽、no 比叉、hi 舉手跳、im 不能搶、w 被牽起來多久（校長的假髮）、love 是用「喜歡的人」牽的
    const st = { t: 0, HW, HD, x: ps.map((p, i) => start(i)[0]), z: ps.map((p, i) => start(i)[1]), vx: Z(), vz: Z(), h: ps.map((p, i) => -side(i) * 1.5708), q: Z(-1), qn: Z(), hold: Z(-1), ht: Z(), wr: Z(), wk: Z(-1), dn: Z(), joy: Z(), tug: Z(-1), cd: Z(), sh: Z(), st: Z(), got: Z(), pt: Z(),
      g: list.map((k, i) => ({ k, c: i, x: seat[i][0], z: seat[i][1], hx: seat[i][0], hz: seat[i][1], h: 0, s: FREE, by: -1, no: 0, hi: 0, im: 0, w: 0, t: rng() * 9, a: rng() * 6.28, love: 0 })), tugs: [], pts: [0, 0], cnt: [0, 0], boss: 0, bt: 0, ev: [] };
    const last = Z(-1), near = Z(), none = Z(), key = Z(''), born = Z(), due = [0, 0]; let eid = 0, evn = 0, tid = 0; // due：這一隊還欠一張校長卡（事件開始時全隊手上都有人）
    const log = { find: [], tug: 0, btug: [0, 0], boss: 0, wrong: 0, auto: 0, call: 0, lost: 0, ev: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, z, i = -1, o = 0) => { st.ev.push({ id: ++eid, k, x, z, i, o }); if (st.ev.length > 28) st.ev.shift(); };
    const G = st.g, dist = (i, o) => Math.hypot(o.x - st.x[i], o.z - st.z[i]), fits = (q, o) => q === LOVE || q === o.k, final = () => st.t >= SECS - FINAL, busy = i => st.wr[i] > 0 || st.dn[i] > 0 || st.joy[i] > 0 || st.tug[i] >= 0;

    // 出題：從「有人空著、而且同時在找的不到 2 個」的種類裡選，不跟上一張一樣
    const ask = (i, q) => { st.q[i] = q; st.qn[i]++; last[i] = q; none[i] = near[i] = 0; born[i] = st.t; if (st.t > 0) { env.fx(ps[i], 'go', q === BOSS ? '去搶校長！' : '新題目！'); env.sfx('flip'); } };
    const deal = i => {
      const t = ps[i].team; if (st.boss && due[t]) { due[t] = 0; return ask(i, BOSS); }
      if (last[i] !== LOVE && rng() < LOVEP && !team[t].some(p => p.i !== i && st.q[p.i] === LOVE)) return ask(i, LOVE);
      const ok = m => [...Array(9).keys()].filter(k => k !== last[i] && G.some(o => o.k === k && o.s === FREE) && ps.filter(p => p.i !== i && st.q[p.i] === k && st.hold[p.i] < 0).length < m), L = ok(2), A = L.length ? L : ok(99); ask(i, A.length ? A[Math.floor(rng() * A.length)] : LOVE);
    };
    const drop = o => { o.s = HOME; o.by = -1; o.love = 0; o.w = 0; };
    const take = (i, o, how) => { // 牽起來
      const p = ps[i]; if (how !== 'win') log.find.push(st.t - born[i]); st.hold[i] = G.indexOf(o); st.ht[i] = st.st[i] = 0; o.s = HELD; o.by = i; o.w = 0; o.hi = o.no = 0; o.love = st.q[i] === LOVE ? 1 : 0; o.t = 0; near[i] = none[i] = 0; ev(o.k === BOSS ? 'boss' : 'take', o.x, o.z, i, o.k);
      env.fx(p, 'good', o.k === SUMO ? '被夾走了！' : '牽到了！'); if (how !== 'win') { env.pop(p, o.love ? '就是你！' : '借到了', 'good'); env.sfx('catch'); } if (o.k === BOSS) env.sfx('boing'); if (o.k === SUMO) env.sfx('thud'); if (how === 'auto') log.auto++;
    };
    const grab = i => { // 黃鍵：找 1.5 公尺內最近的來賓，面前的優先
      const p = ps[i]; let b = null, bd = 9; for (const o of G) { if (o.s === HOME || o.s === YAY || o.s === PULL || (o.s === HELD && (ps[o.by].team === p.team || o.im > 0 || !fits(st.q[i], o)))) continue; const d = dist(i, o); if (d > REACH) continue; const f = ((o.x - st.x[i]) * Math.sin(st.h[i]) + (o.z - st.z[i]) * Math.cos(st.h[i])) / (d || 1), v = d - f * 0.45 - (fits(st.q[i], o) ? 0.2 : 0); if (v < bd) { bd = v; b = o; } }
      if (!b) { env.sfx('whoosh'); env.fx(p, 'bad', '再靠近'); return; }
      if (b.s === HELD) return pull(i, b); if (fits(st.q[i], b)) return take(i, b, 'key');
      st.wr[i] = WRONG; st.wk[i] = G.indexOf(b); b.no = 1.1; st.vx[i] = (st.x[i] >= b.x ? 1 : -1) * 9; st.vz[i] = 0; /* 嚇得往旁邊彈開，才不會擋住比叉的人 */ st.h[i] = Math.atan2(b.x - st.x[i], b.z - st.z[i]); log.wrong++; env.note(p, 'brWrong'); env.pop(p, '不是我', 'bad'); env.fx(p, 'bad', '不是他！'); env.sfx('bad'); ev('wrong', b.x, b.z, i, b.k);
    };
    const pull = (i, o) => { // 搶人：a 是原本牽著的人，b 是來搶的人，一秒內黃鍵按得多的贏
      const a = o.by, T = { id: ++tid, g: G.indexOf(o), a, b: i, t: 0, na: 0, nb: 0, x: o.x, z: o.z, x0: o.x, z0: o.z }; { let bv = 1e9; const cx = (st.x[a] + st.x[i]) / 2, cz = (st.z[a] + st.z[i]) / 2; for (const dx of [0, -0.9, 0.9, -1.8, 1.8, -2.7, 2.7]) for (const dz of [0, 0.8, -0.8, 1.6, -1.6, 2.4]) { const x = K.clamp(cx + dx, -GOAL + 2, GOAL - 2), z = K.clamp(cz + dz, -HD + 2.7, HD - 0.6); let v = Math.abs(dx) + Math.abs(dz); for (const q of G) if (q !== o && q.s === FREE && Math.abs(q.x - x) < 2.1 && q.z > z - 0.9 && q.z < z + 2.4) v += 4; if (v < bv) { bv = v; T.x = x; T.z = z; } } } /* 挪到旁邊沒有人擋住的空地去拉，大螢幕上才看得清楚 */ const s = st.x[i] - st.x[a] || side(a) * -1; T.d = s > 0 ? 1 : -1; /* 來搶的人站哪一邊 */
      st.tugs.push(T); st.tug[a] = st.tug[i] = T.id; st.vx[a] = st.vz[a] = st.vx[i] = st.vz[i] = 0; st.hold[a] = -1; o.s = PULL; o.no = o.hi = 0; log.tug++; if (o.k === BOSS && st.boss) log.btug[evn - 1] = 1; ev('tug', T.x, T.z, i, o.k); env.sfx('bump'); env.sfx('whistle');
      for (const j of [a, i]) { env.fx(ps[j], 'bad', '連按黃鍵！'); env.pop(ps[j], '搶！', 'bad'); }
    };
    const endTug = T => {
      const o = G[T.g], w = T.nb > T.na ? T.b : T.a, l = w === T.a ? T.b : T.a; st.tug[T.a] = st.tug[T.b] = -1; o.im = SAFE; st.dn[l] = SIT; const s = st.x[l] > T.x ? 1 : -1; st.vx[l] = s * 5; st.vz[l] = 0; st.h[l] = -s * 1.5708;
      take(w, o, 'win'); env.note(ps[w], 'brSteal'); env.pop(ps[w], w === T.b ? '搶到了！' : '守住了！', 'big'); env.pop(ps[l], '搶輸了', 'bad'); env.fx(ps[l], 'bad', '搶輸了'); env.sfx('good'); env.sfx('fall'); ev('won', T.x, T.z, w, l);
    };
    const deliver = i => { // 送到終點
      const p = ps[i], o = G[st.hold[i]], ch = o.k === BOSS && (st.boss || !o.love), v = (o.love && !ch ? 1 : KIND[o.k][3]) + (final() ? 1 : 0); st.pts[p.team] += v; st.cnt[p.team]++; st.got[i]++; st.pt[i] += v; st.hold[i] = -1; st.joy[i] = JOYT; st.q[i] = -1; o.s = YAY; o.t = 0; st.vx[i] *= 0.3; st.vz[i] *= 0.3;
      env.note(p, 'brGot'); env.pop(p, `+${v}`, v > 1 ? 'big' : 'good'); env.fx(p, 'good', `送到！+${v}`); env.sfx('ding'); if (v > 2) env.sfx('win'); ev('goal', st.x[i], st.z[i], i, v);
      if (o.k === BOSS) { env.note(p, 'brBoss'); if (st.boss) { log.boss++; st.boss = 0; due[0] = due[1] = 0; for (const q of ps) if (q.i !== i && st.q[q.i] === BOSS) { env.pop(q, '校長走了', 'bad'); deal(q.i); } } }
    };
    const event = () => { // 校長事件：兩隊各一個人的題目換成校長（手上沒人的優先；全隊都牽著人就等下一個空出來的）
      evn++; log.ev++; st.boss = 1; st.bt = 1.5; env.sfx('horn'); env.say('校長只有一個'); ev('event', 0, -HD + 0.75);
      for (const t of [0, 1]) { if (team[t].some(p => st.q[p.i] === BOSS)) continue; const L = team[t].filter(p => st.hold[p.i] < 0 && st.tug[p.i] < 0 && st.joy[p.i] <= 0); if (L.length) ask(L[Math.floor(rng() * L.length)].i, BOSS); else due[t] = team[t].length ? 1 : 0; }
    };
    const shout = i => {
      const p = ps[i], q = st.q[i]; if (st.cd[i] > 0 || q < 0) return; st.cd[i] = CALLCD; st.sh[i] = 0.9; log.call++; env.sfx('horn'); let m = 0; for (const o of G) if (fits(q, o) && (o.s === FREE || (q === BOSS && o.s === HELD))) { o.hi = CALL; m++; }
      ev('call', st.x[i], st.z[i], i, m); if (m) { env.pop(p, '在哪裡！', ''); env.fx(p, 'go', '有人舉手！'); } else if (q !== BOSS) { env.pop(p, '換一張', ''); deal(i); env.fx(p, 'go', '換一張！'); }
    };
    for (const p of ps) deal(p.i);

    // ── 電腦選手 ── sk 技術值（跟隊伍無關）：看題目要多久、走得直不直、會不會認錯人、拉扯時按多快
    const bt = ps.map(() => ({ sk: 0.1 + rng() * 0.8, n: 0, w: 0, g: -1, c: 0, bad: 0, ex: 0, ez: 0, tp: 0, lane: 0, go: 0, press: 0 }));

    return {
      st, log, KIND, HW, HD, GOAL, get over() { return false; }, final,
      hud() { const s = final() && st.t < SECS - FINAL + 2.2, v = st.pts.map((x, t) => Math.min(99, Math.round(x * more[t]))); return { a: v[0], b: v[1], unit: '分', say: st.bt > 0 ? '校長只有一個' : s ? '每個多1分' : '', tag: s && st.bt <= 0 ? '最後衝刺' : '', tone: 'yel' }; },
      pad(p) {
        const i = p.i, o = { mode: 'stick', a: '牽', b: '喊' }, q = st.q[i], h = st.hold[i], L = p.team ? '右邊白隊' : '左邊紅隊';
        if (st.tug[i] >= 0) return { ...o, big: '搶', tone: 'next', hint: '連按黃鍵！把人搶過來' }; if (st.dn[i] > 0) return { ...o, big: '倒', tone: 'stop', hint: q === BOSS ? '被搶走了，追上去搶回來' : '被搶走了，再找一個' }; if (st.joy[i] > 0 || q < 0) return { ...o, big: '到', tone: 'win', hint: '送到了！馬上出下一題' };
        if (st.wr[i] > 0) return { ...o, big: '錯', tone: 'stop', hint: '不是他！' + KIND[q][1] };
        if (h >= 0) { const k = G[h].k; return { ...o, big: '跑', tone: 'go', hint: k === SUMO ? `相撲選手夾著你跑！推搖桿帶路，往${p.team ? '右' : '左'}` : k === DOG ? `柴犬會亂拉！穩住，往${L}的終點` : `牽到了！帶回${L}的終點` }; }
        return { ...o, big: KIND[q][0], tone: q === BOSS ? 'next' : '', hint: q === BOSS ? '找：校長！全場只有一個，用搶的' : KIND[q][1] };
      },
      input(p, e) {
        const i = p.i; if (!e.d) return; if (st.tug[i] >= 0) { if (e.k === 'a') { const T = st.tugs.find(T => T.id === st.tug[i]); if (T) { T.a === i ? T.na++ : T.nb++; env.sfx('soft'); } } return; }
        if (busy(i) || st.hold[i] >= 0 || st.q[i] < 0) return; if (e.k === 'a') grab(i); else shout(i);
      },
      bot(p, dt) {
        const i = p.i, q = bt[i], X = st.x[i], Y = st.z[i], c = st.q[i]; p.an.x = p.an.y = 0;
        const go = (x, z, k = 1) => { const dx = x - X, dz = z - Y, d = Math.hypot(dx, dz) || 1, m = Math.min(1, d * 1.6) * k * (0.86 + 0.14 * q.sk); p.an.x = (dx / d) * m; p.an.y = (-dz / d) * m; };
        if (st.tug[i] >= 0) { if ((q.tp -= dt) <= 0) { q.tp = 1 / K.clamp(4 + 4 * q.sk + K.gauss(rng) * 0.8, 4, 8); this.input(p, { k: 'a', d: 1 }); } return; } q.tp = 0.12 + rng() * 0.1; if (busy(i)) return;
        if ((q.c -= dt) <= 0) { q.c = 0.3 + rng() * 0.3; q.ex = K.gauss(rng) * 0.5 * (1.1 - q.sk); q.ez = K.gauss(rng) * 0.5 * (1.1 - q.sk); q.re = 1; }
        if (st.hold[i] >= 0) { if (st.ht[i] < dt * 2) q.lane = K.clamp(Y + (rng() - 0.5) * 3, -HD + 1, HD - 1); return go(side(i) * (HW + 0.6), q.lane + q.ez * 2); }
        if (q.n !== st.qn[i]) { q.n = st.qn[i]; q.w = 0.45 + (1 - q.sk) * 1.2 + rng() * 0.5; q.g = -1; q.bad = rng() < (1 - q.sk) * 0.24 ? 1 : 0; q.call = rng() < 0.12 ? 1 : 0; q.th = rng() < 0.3 + 0.5 * q.sk; } // 看手機、找人要一點時間
        if ((q.w -= dt) > 0) return go(X * 0.5 + q.ex * 3, Y * 0.7 + q.ez * 3, 0.35); // 一邊看一邊往場中間晃
        if (q.call && st.cd[i] <= 0) { q.call = 0; return this.input(p, { k: 'b', d: 1 }); }
        let o = q.g >= 0 ? G[q.g] : null; const can = o => o.s === FREE || (o.s === HELD && ps[o.by].team !== p.team && (c === BOSS || q.th));
        if (!o || !can(o) || (q.re && q.bad < 1 && !fits(c, o))) { q.g = -1; let bd = 99; for (const o of G) { const d = dist(i, o) + (o.s === HELD ? (c === BOSS ? 0 : 4) : 0) + (c === LOVE ? K.gauss(rng) : 0); if (d < bd && can(o) && (q.bad ? o.k !== c && o.k !== BOSS && c !== LOVE && o.s === FREE : fits(c, o)) && !(c === LOVE && o.k === BOSS)) { bd = d; q.g = G.indexOf(o); } } o = q.g >= 0 ? G[q.g] : null; if (!o && q.bad) q.bad = 0; } q.re = 0;
        if (!o) { if (c !== BOSS && st.cd[i] <= 0 && rng() < dt * 0.8) this.input(p, { k: 'b', d: 1 }); return go(q.ex * 4, q.ez * 4 - 1, 0.5); }
        const d = dist(i, o), lead = o.s === HELD ? 0.35 : 0, vx = o.s === HELD ? st.vx[o.by] : 0, vz = o.s === HELD ? st.vz[o.by] : 0; if (o.s === HELD && o.im > 0.3 && d < 2) return go(o.x, o.z, 0.5); go(o.x + vx * lead + q.ex * 0.4, o.z + vz * lead + q.ez * 0.4);
        if (d < 1.25 && (q.press -= dt) <= 0) { q.press = 0.12 + (1 - q.sk) * 0.35; if (q.bad && d > 1.1) return; if (rng() < 0.75) { const w = st.wr[i]; this.input(p, { k: 'a', d: 1 }); if (st.wr[i] > w) { q.bad = 0; q.g = -1; q.w = 0.15 + rng() * 0.4; } } }
      },

      update(dt) {
        const wasF = final(); st.t += dt; st.bt = Math.max(0, st.bt - dt); if (evn < EVENTS.length && st.t >= EVENTS[evn]) event(); if (!wasF && final()) { env.sfx('boost'); env.sfx('taiko'); env.say('最後衝刺，每個多一分'); ev('final', 0, 0); }
        for (const T of st.tugs) T.t += dt; for (const T of st.tugs) if (T.t >= TUG) endTug(T); if (st.tugs.some(T => T.t >= TUG)) st.tugs = st.tugs.filter(T => T.t < TUG);

        for (const p of ps) {
          const i = p.i, joy = st.joy[i] > 0; for (const k of ['wr', 'dn', 'joy', 'cd', 'sh', 'st']) if (st[k][i] > 0) st[k][i] = Math.max(0, st[k][i] - dt); if (joy && !st.joy[i]) deal(i);
          if (st.tug[i] >= 0) { const T = st.tugs.find(T => T.id === st.tug[i]), s = i === T.b ? T.d : -T.d, w = Math.sin(st.t * 22) * 0.1 + K.clamp((T.nb - T.na) * T.d * 0.09, -0.5, 0.5); st.x[i] = K.damp(st.x[i], T.x + s * 1.75 + w, 16, dt); st.z[i] = K.damp(st.z[i], T.z, 16, dt); st.h[i] = -s * 1.5708; continue; }
          const o = st.hold[i] >= 0 ? G[st.hold[i]] : null, k = o ? o.k : -1, m = Math.max(1, Math.hypot(p.an.x, p.an.y)), ax = p.an.x / m, az = -p.an.y / m, amp = Math.hypot(ax, az), can = !busy(i) && !(st.st[i] > 0); let sp = can ? (o ? pace * KIND[k][2] * Math.min(1, 0.25 + st.ht[i] * 1.6) : SPD * (st.sh[i] > 0 ? 0.6 : 1)) : 0, vx = ax * sp, vz = az * sp, e = 12;
          if (o) {
            st.ht[i] += dt; if (k === CAM && Math.floor(st.ht[i] / SHOT) > Math.floor((st.ht[i] - dt) / SHOT)) { st.st[i] = POSE; env.sfx('clack'); ev('flash', o.x, o.z, i); }
            if (k === SUMO) { if (amp > 0.2) { const a = Math.atan2(ax, az); let d = (a - st.h[i]) % 6.2832; if (d > 3.1416) d -= 6.2832; if (d < -3.1416) d += 6.2832; st.h[i] += K.clamp(d, -2.6 * dt, 2.6 * dt); } vx = Math.sin(st.h[i]) * sp * amp; vz = Math.cos(st.h[i]) * sp * amp; e = 5; } // 相撲選手：快，但轉彎很鈍
            if (k === DOG && can) { const w = Math.sin(st.ht[i] * 5.3 + i) + 0.6 * Math.sin(st.ht[i] * 2.9 + i * 2), f = 2.1 * (0.35 + 0.65 * amp); vx += -az * w * f; vz += (amp > 0.2 ? ax : 1) * w * f; e = 9; } // 柴犬：左右亂拉
          }
          e = 1 - Math.exp(-dt * (st.dn[i] > 0 ? 5 : e)); st.vx[i] += (vx - st.vx[i]) * e; st.vz[i] += (vz - st.vz[i]) * e; if (k !== SUMO && can && Math.hypot(vx, vz) > 0.5) st.h[i] = K.angDamp(st.h[i], Math.atan2(vx, vz), 13, dt); st.x[i] += st.vx[i] * dt; st.z[i] += st.vz[i] * dt;
        }
        for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { if (st.tug[i] >= 0 || st.tug[j] >= 0 || st.dn[i] > 0 || st.dn[j] > 0) continue; const dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= R * 2 || d < 1e-4) continue; const k = (R * 2 - d) / 2 / d; st.x[i] -= dx * k; st.z[i] -= dz * k; st.x[j] += dx * k; st.z[j] += dz * k; } // 人跟人擠開
        for (const T of st.tugs) for (const p of ps) { const i = p.i; if (st.tug[i] >= 0 || st.dn[i] > 0) continue; const dx = st.x[i] - T.x, dz = st.z[i] - T.z - 0.3, d = Math.hypot(dx, dz) || 1; if (d < 2.4) { const k = Math.min(2.4 - d, 7 * dt); st.x[i] += (dx / d) * k; st.z[i] += (dz / d) * k; } } // 有人在搶的時候，路過的人被擠到旁邊，不要擋住
        for (const p of ps) { const i = p.i; if (st.tug[i] >= 0) continue; if (st.hold[i] < 0 && st.joy[i] <= 0) for (const o of G) if (o.s === FREE && o.k !== DOG) { const dx = st.x[i] - o.x, dz = st.z[i] - o.z, d = Math.hypot(dx, dz); if (d < 0.72 && d > 1e-4) { st.x[i] += (dx / d) * (0.72 - d); st.z[i] += (dz / d) * (0.72 - d); } } st.x[i] = K.clamp(st.x[i], -HW + 0.3, HW - 0.3); st.z[i] = K.clamp(st.z[i], -HD + 0.4, HD - 0.4); }

        for (const o of G) { // 來賓：跟著跑、被拉扯、跑回座位；柴犬空著的時候到處亂跑
          for (const k of ['no', 'hi', 'im']) if (o[k] > 0) o[k] = Math.max(0, o[k] - dt); o.t += dt; const i = o.by;
          if (o.s === HELD) {
            o.w += dt; const hx = Math.sin(st.h[i]), hz = Math.cos(st.h[i]); if (o.k === SUMO) { o.x = K.damp(o.x, st.x[i], 18, dt); o.z = K.damp(o.z, st.z[i], 18, dt); o.h = st.h[i]; } else if (o.k === DOG) { o.x = K.damp(o.x, st.x[i] + hx * 1.6, 11, dt); o.z = K.damp(o.z, st.z[i] + hz * 1.6, 11, dt); o.h = K.angDamp(o.h, st.h[i], 12, dt); }
            else { const dx = st.x[i] - o.x, dz = st.z[i] - o.z, d = Math.hypot(dx, dz) || 1; if (d > FOLLOW) { const k = (d - FOLLOW) * (1 - Math.exp(-dt * 14)) / d; o.x += dx * k; o.z += dz * k; } o.h = K.angDamp(o.h, Math.atan2(dx, dz), 12, dt); }
          } else if (o.s === PULL) { const T = st.tugs.find(T => T.g === G.indexOf(o)); if (T) { o.x = K.damp(o.x, T.x + Math.sin(st.t * 22) * 0.1 + K.clamp((T.nb - T.na) * T.d * 0.09, -0.5, 0.5), 16, dt); o.z = K.damp(o.z, T.z, 16, dt); o.h = K.angDamp(o.h, 0, 14, dt); } }
          else if (o.s === YAY) { o.h = K.angDamp(o.h, 0, 10, dt); if (o.t >= JOYT) drop(o); }
          else if (o.s === HOME) { const dx = o.hx - o.x, dz = o.hz - o.z, d = Math.hypot(dx, dz), s = BACK * dt; if (d <= s) { o.x = o.hx; o.z = o.hz; o.s = FREE; o.h = 0; } else { o.x += (dx / d) * s; o.z += (dz / d) * s; o.h = Math.atan2(dx, dz); } }
          else if (o.k === DOG && !(o.hi > 0) && !(o.no > 0)) { if (o.t > 1.1) { o.t = 0; o.a += (rng() - 0.5) * 3.4; } if (Math.abs(o.x) > AX && o.x * Math.sin(o.a) > 0) o.a = -o.a; if (Math.abs(o.z) > AZ && o.z * Math.cos(o.a) > 0) o.a = Math.PI - o.a; o.x += Math.sin(o.a) * 1.5 * dt; o.z += Math.cos(o.a) * 1.5 * dt; o.h = K.angDamp(o.h, o.a, 9, dt); }
        }
        for (const p of ps) { // 跨過終點線、貼著對的人自動牽、太久沒人可借就換題目
          const i = p.i; if (st.hold[i] >= 0) { if (st.x[i] * side(i) > GOAL) deliver(i); } else if (st.q[i] >= 0 && !busy(i)) {
            let b = null, bd = AUTO, any = st.q[i] === BOSS; for (const o of G) if (o.s === FREE && fits(st.q[i], o)) { any = true; const d = dist(i, o); if (d < bd) { bd = d; b = o; } } if (b) { near[i] += dt; if (near[i] >= STAY) take(i, b, 'auto'); } else near[i] = Math.max(0, near[i] - dt * 2);
            if (any) none[i] = 0; else if ((none[i] += dt) >= LOST) { log.lost++; deal(i); env.pop(p, '換一張', ''); }
          }
          const k = st.tug[i] >= 0 ? 't' : st.dn[i] > 0 ? 'd' : st.joy[i] > 0 ? 'j' : st.wr[i] > 0 ? 'w' : st.hold[i] >= 0 ? 'h' + st.hold[i] : 'q' + st.qn[i]; if (k !== key[i]) { key[i] = k; env.pads(); }
        }
      },
      // 分數一樣就比送到幾個人；人數也一樣才是平手（人數換算成小數加在後面，永遠蓋不過 1 分）
      score() { const v = st.pts.map((x, t) => Math.round(x * more[t])), c = st.cnt.map((x, t) => x * more[t]), tie = v[0] === v[1] && v[0] > 0 && Math.abs(c[0] - c[1]) > 0.01; return { team: v.map((x, t) => x + c[t] / 1000), show: v.map(x => String(Math.min(99, x))), unit: tie ? '同分，比誰送得多' : '分', eps: 0.00001, stat: new Map(ps.map((p, i) => [p, st.got[i]])), statUnit: '人', statName: '送到' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, { HW, HD, GOAL } = game, g0 = game.st.g, SC = N > 10 ? 1.46 : 1.5, TAU = Math.PI * 2, HP = Math.PI / 2, RED = '#e2362a', BLUE = '#2456a6', WHT = '#fbf8f0', YEL = '#ffd23f', TC = [RED, WHT], FL = 0.13, TILT = 0.8, SKN = '#ffd2ac', INKC = '#2a1a1c';
    const v = new T.Vector3(), w = new T.Vector3(), a1 = new T.Vector3(), b1 = new T.Vector3(), M = new T.Matrix4(), BM = new T.Matrix4(), TM = new T.Matrix4(), HM = new T.Matrix4(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), Q3 = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(0, 0, 0, 'YXZ'), C = new T.Color(), UP = new T.Vector3(0, 1, 0), junk = [];
    const flat = g => g.rotateX(-HP), keep = m => (junk.push(m), m), basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, ...o })), mark = o => basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o }), ALL = [];
    const inst = (g, m, n, cast = false) => { const e = new T.InstancedMesh(g, m, n); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = cast; e.count = 0; e.setColorAt(0, C.set('#ffffff')); ALL.push(e); return V.add(e); };
    const putM = (m, mat, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, mat); m.setColorAt(m.count, C.set(c || '#ffffff')); m.count++; }, put = (m, x, y, z, s, c) => putM(m, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s), c);
    const canvas = (W, H, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; fn(g, W, H); const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }, JP = px => `900 ${px}px "YDH"`;
    const one = fn => { const k = new V.Kit(4), L = { m: V.M.matte }; fn((geo, m, c, o) => k.add('m', geo, m, c, o)); const r = k.build(L); let g = null; r.traverse(o => { if (o.geometry) g = o.geometry; }); return g; }; /* 一堆零件 → 一個上好色的幾何，給 InstancedMesh 用 */
    V.stage.time('golden', { az: -38, el: 33, sun: '#ffe3c0', si: 3.2, env: 0.75 }); // 夕陽轉到觀眾這一側、抬高一點：臉才不會全黑，影子也不會長到蓋住別人（換下一款時引擎會自己換回去）
    V.root.position.y = FL; V.root.updateMatrixWorld(true); V.light(0, 0, HW + 4);

    // ── 泥土操場：石灰線、紅白兩邊的終點區 ──
    const PX = 56, BW = HW + 2.2, BD = HD + 1.5, dirt = canvas(Math.round(BW * 2 * PX), Math.round(BD * 2 * PX), (g, W, H) => {
      const X = x => (x + BW) * PX, Y = z => (z + BD) * PX, r = U.rng32(9); g.fillStyle = '#e2c597'; g.fillRect(0, 0, W, H); for (let i = 0; i < 90; i++) { const x = r() * W, y = r() * H, q = 60 + r() * 160, e = g.createRadialGradient(x, y, 4, x, y, q); e.addColorStop(0, i % 2 ? 'rgba(244,222,180,.4)' : 'rgba(190,150,100,.24)'); e.addColorStop(1, 'rgba(200,160,100,0)'); g.fillStyle = e; g.fillRect(x - q, y - q, q * 2, q * 2); } for (let i = 0; i < 5200; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,240,205,.3)' : 'rgba(110,74,40,.22)'; g.fillRect(r() * W, r() * H, 2 + r() * 3, 2 + r() * 2); }
      for (const s of [-1, 1]) { const x0 = s < 0 ? X(-HW) : X(GOAL); g.fillStyle = s < 0 ? 'rgba(226,54,42,.62)' : 'rgba(36,86,166,.62)'; g.fillRect(x0, Y(-HD), 1.2 * PX, HD * 2 * PX); for (let i = 0; i < HD * 4; i++) for (const j of [0, 1]) { g.fillStyle = (i + j) % 2 ? '#fffdf6' : '#2a2a30'; g.fillRect(X(s * GOAL) + (j - 1) * 0.22 * PX, Y(-HD + i * 0.5), 0.22 * PX, 0.5 * PX); } }
      const chalk = (fn, k = 0.14) => { g.strokeStyle = 'rgba(255,253,246,.92)'; g.lineWidth = k * PX; g.beginPath(); fn(); g.stroke(); }; chalk(() => g.rect(X(-HW), Y(-HD), HW * 2 * PX, HD * 2 * PX), 0.16); chalk(() => g.ellipse(X(0), Y(0), (HW - 3) * PX, (HD - 1.2) * PX, 0, 0, TAU)); chalk(() => g.ellipse(X(0), Y(0), (HW - 5) * PX, (HD - 2.7) * PX, 0, 0, TAU), 0.1);
    });
    const field = V.mesh(flat(new T.PlaneGeometry(BW * 2, BD * 2)), keep(V.toy({ vertexColors: false, map: dirt, roughness: 0.95, key: 'brdirt', rim: 0.2 })), { cast: false }); field.position.y = 0.02;

    // ── 布景：終點拱門、本部帳篷、入場門、三角旗、野餐墊、運動會的雜物 ──
    const sign = (txt, W, H, bg, fg, edge, px) => keep(V.toy({ vertexColors: false, roughness: 0.75, key: 'brsign', map: canvas(W, H, g => { g.fillStyle = edge; g.fillRect(0, 0, W, H); g.fillStyle = bg; g.fillRect(14, 14, W - 28, H - 28); g.font = JP(px); g.fillStyle = fg; g.fillText(txt, W / 2, H / 2 + 6); }) }));
    const board = (m, wd, h, x, y, z, rx = 0) => { const e = V.mesh(new T.PlaneGeometry(wd, h), m, { cast: false }); e.position.set(x, y, z); e.rotation.x = rx; return e; }, GH = 3.3, AZ = -HD - 0.35, GW = 3.4, gx = s => s * (HW - LINE + GW / 2 - 0.1), TZ = -HD - 2.7, EZ = -HD - 2.3, EX = -(GOAL - 0.1 + 2.7) / 2, EW = Math.min(3.3, (GOAL - 0.1 - 2.7) / 2 - 0.35), EH = 3.45;
    const stripe = (k, x, z, h, r, c, c2) => { const m = Math.round(h / 0.45), l = h / m; for (let i = 0; i < m; i++) k.add('gloss', G.cyl(r, r, l, 14), mx(x, (i + 0.5) * l, z), i % 2 ? c : c2); };
    V.kit(k => {
      k.add('matte', G.box(BW * 2 + 0.3, FL + 0.02, BD * 2 + 0.3, 0.03), mx(0, -FL / 2, 0), '#cfae7c'); k.add('matte', G.box(HW * 1.5, FL + 0.02, 6, 0.03), mx(0, -FL / 2, -HD - 4), '#dcbc8a');
      for (const s of [-1, 1]) {
        const c = s < 0 ? RED : BLUE, X = gx(s); for (const q of [-1, 1]) { stripe(k, X + q * GW / 2, AZ, GH, 0.13, c, WHT); k.add('gloss', G.ball(0.24, 14, 10), mx(X + q * GW / 2, GH + 0.14, AZ), YEL); k.add('matte', G.box(0.7, 0.18, 0.7, 0.05), mx(X + q * GW / 2, 0.09, AZ), '#5b6470'); }
        k.add('matte', G.box(GW + 0.2, 1.24, 0.16, 0.05), mx(X, GH - 0.5, AZ), c); for (let i = 0; i < 9; i++) k.add('matte', G.puff(0.17, 1, 0.25, i), mx(X - GW / 2 + (i * GW) / 8, GH + 0.18, AZ + 0.05), i % 2 ? WHT : s < 0 ? '#ff8ab3' : '#8fc7ff'); /* 拱門上的紙花 */
        stripe(k, s * GOAL, HD + 0.4, 1.35, 0.1, c, WHT); k.add('gloss', G.ball(0.18, 12, 8), mx(s * GOAL, 1.48, HD + 0.4), YEL);
      }
      // 本部帳篷：白色活動帳篷、長桌、大聲公、麥克風、折疊椅
      for (const s of [-1, 1]) for (const q of [-1, 1]) k.add('metal', G.cyl(0.07, 0.07, 2.5, 10), mx(s * 2.3, 1.25, TZ + q * 1.1), '#dfe5ea'); for (const q of [-1, 1]) k.add('matte', G.box(5.1, 0.09, 1.75, 0.03), mx(0, 2.92, TZ + q * 0.74, q * 0.56), WHT, { j: 0.02 }); for (const q of [-1, 1]) for (let i = 0; i < 12; i++) k.add('matte', G.box(0.42, 0.36, 0.06, 0.03), mx(-2.32 + i * 0.422, 2.36, TZ + q * 1.44), i % 2 ? '#4a8ad0' : WHT);
      k.add('matte', G.box(3.4, 0.1, 0.8, 0.03), mx(0, 0.86, TZ + 0.5), '#d9b27c'); for (const x of [-1.5, 1.5]) k.add('metal', G.box(0.08, 0.84, 0.6, 0.02), mx(x, 0.42, TZ + 0.5), '#7c8894'); k.add('matte', G.box(3.3, 0.62, 0.04, 0.02), mx(0, 0.52, TZ + 0.9), '#fff4dc');
      k.at(mx(-0.95, 1.12, TZ + 0.55, 0, 0.35), q => { q.add('gloss', G.cyl(0.32, 0.11, 0.55, 20), mx(0, 0.06, 0.18, HP - 0.2), '#ffffff'); q.add('gloss', G.tor(0.32, 0.035, 8, 22), mx(0, 0.12, 0.45, -0.2), RED); q.add('gloss', G.cyl(0.1, 0.1, 0.2, 14), mx(0, 0, -0.14, HP - 0.2), RED); q.add('matte', G.box(0.07, 0.22, 0.1, 0.02), mx(0, -0.13, 0), '#3b4a5c'); }); for (let i = 0; i < 3; i++) k.add('gloss', G.cyl(0.13, 0.1, 0.3, 12), mx(0.5 + i * 0.4, 1.06, TZ + 0.5), ['#ffc21f', '#d8dde2', '#d48a4a'][i]); /* 獎盃 */
      // 入場門
      for (const s of [-1, 1]) { stripe(k, EX + s * EW, EZ, EH, 0.17, RED, WHT); k.add('gloss', G.ball(0.32, 16, 12), mx(EX + s * EW, EH + 0.2, EZ), YEL); } k.add('matte', G.box(EW * 2, 1.36, 0.2, 0.06), mx(EX, EH - 0.62, EZ), RED); for (let i = 0; i < 15; i++) k.add('matte', G.puff(0.22, 1, 0.25, i), mx(EX - EW + (i * EW) / 7, EH + 0.16, EZ + 0.05), ['#ff8ab3', WHT, '#ffd76a'][i % 3]);
      // 素色三角旗：從入場門拉到兩邊的拱門
      const FC = ['#ff8ab3', '#ffd23f', '#58c4dd', '#7ed07a', '#ff9f43', '#b79bff']; for (const s of [-1, 1]) { const x0 = s < 0 ? EX - EW : 2.3, y0 = s < 0 ? EH : 2.9, z0 = s < 0 ? EZ : TZ, x1 = gx(s) + (s < 0 ? -s : s) * GW / 2 * (s < 0 ? 1 : -1), m = Math.max(6, Math.round(Math.abs(x1 - x0) / 0.75)); for (let i = 0; i < m; i++) { const q = (i + 0.5) / m, y = U.lerp(y0, GH + 0.1, q) - Math.sin(q * Math.PI) * 0.75; k.add('matte', G.cone(0.27, 0.55, 3), mx(U.lerp(x0, x1, q), y - 0.25, U.lerp(z0, AZ, q), Math.PI, 0, 0, 1, 1, 0.12), FC[i % 6]); } }
      // 野餐墊、便當盒、水壺、飯糰
      g0.forEach((o, i) => { if (o.k === DOG || o.k === BOSS) return; const r = Math.sin(i * 7.3) * 0.28; k.at(mx(o.hx, 0.03, o.hz, 0, r), q => { const c = i % 3 ? '#2f86dd' : '#3fa3e8'; q.add('matte', G.box(1.75, 0.035, 1.3, 0.015), mx(0, 0.01, 0), c); for (const s of [-1, 1]) { q.add('matte', G.box(1.75, 0.04, 0.07, 0.015), mx(0, 0.012, s * 0.56), '#e8f4ff'); } const B = i % 2 ? 1 : -1; q.add('gloss', G.box(0.42, 0.13, 0.3, 0.04), mx(B * 0.62, 0.1, 0.38), i % 4 < 2 ? '#c9302a' : '#2b2b33'); q.add('matte', G.box(0.36, 0.06, 0.24, 0.02), mx(B * 0.62, 0.17, 0.38), '#fffdf6'); q.add('gloss', G.ball(0.045, 8, 6), mx(B * 0.62, 0.2, 0.38), '#e0262a'); q.add('gloss', G.cyl(0.085, 0.085, 0.32, 12), mx(-B * 0.68, 0.18, 0.4), ['#7ed07a', '#ff9f43', '#58c4dd'][i % 3]); q.add('gloss', G.cyl(0.06, 0.07, 0.09, 12), mx(-B * 0.68, 0.38, 0.4), WHT); }); });
      k.add('gloss', G.cyl(0.95, 1.05, 0.2, 24), mx(0, 0.1, -HD + 0.75), '#b98452'); k.add('gloss', G.cyl(0.88, 0.95, 0.06, 24), mx(0, 0.22, -HD + 0.75), '#dcae74'); /* 校長站的朝會台 */
      for (const [s, X] of [[-1, (GOAL + 2.7) / 2 - Math.min(2.6, HW * 0.19)], [1, (GOAL + 2.7) / 2 + Math.min(2.6, HW * 0.19)]]) { stripe(k, X, -HD - 2, 3.2, 0.07, s < 0 ? RED : BLUE, WHT); k.add('matte', G.cyl(0.62, 0.44, 0.6, 18, true), mx(X, 3.4, -HD - 2), s < 0 ? '#ff7a6d' : '#6da2e8'); k.add('matte', G.tor(0.62, 0.05, 8, 24), mx(X, 3.7, -HD - 2, HP), WHT); for (let i = 0; i < 6; i++) k.add('matte', G.ball(0.17, 10, 8), mx(X + Math.cos(i * 1.05) * (i ? 0.85 : 0), 0.15, -HD - 1.9 + Math.sin(i * 1.05) * 0.55), s < 0 ? RED : i % 2 ? WHT : '#e8eef6'); k.add('gloss', G.ball(0.85, 24, 18), mx(X - s * Math.min(1.7, HW * 0.125), 0.85, -HD - 2.9), s < 0 ? RED : WHT); } /* 投球籃和滾大球的大球 */
    });
    const GB = [sign('ゴール', 512, 192, RED, '#ffffff', '#fff4e0', 140), sign('ゴール', 512, 192, '#fffdf6', BLUE, BLUE, 140)]; for (const s of [-1, 1]) board(GB[s < 0 ? 0 : 1], GW - 0.1, 1.2, gx(s), GH - 0.5, AZ + 0.1);
    board(sign('借り物競走', 960, 200, '#fffdf6', RED, RED, 166), EW * 2 - 0.3, 1.26, EX, EH - 0.62, EZ + 0.12); board(sign('本部', 320, 128, '#fffdf6', '#1d2a4a', '#1d2a4a', 98), 1.7, 0.68, 0, 2.42, TZ + 1.53);
    const tape = [-1, 1].map(s => { const r = new V.Rope(44, 0.045, s < 0 ? '#ff5a4a' : '#ffffff', s < 0 ? '#ffffff' : '#3f7ad0', 6); V.add(r.mesh); return r; }), tapeY = [0, 1].map(() => new Float32Array(45).fill(1)); // 終點帶：有人衝過去的地方會被壓下去

    // ── 來賓 ── 像木芥子娃娃：身體、頭各一個幾何（同一種共用），手腳是會伸縮的圓棍，全部用 InstancedMesh
    const hair = (A, c, k = 1.1, back = -0.42, sy = 1) => A(new T.SphereGeometry(0.33 * k, 22, 12, 0, TAU, 0, HP * 1.08), mx(0, 0.29, -0.015, back, 0, 0, 1.03, sy, 1), c), blob = (A, x, y, z, r, c, sx = 1, sy = 1, sz = 1) => A(G.ball(r, 12, 9), mx(x, y, z, 0, 0, 0, sx, sy, sz), c);
    const head = (A, o = {}) => { A(G.ball(0.33, 24, 18), mx(0, 0.27, 0, 0, 0, 0, 1.03, 0.95, 0.98), o.skin || SKN); for (const s of [-1, 1]) { blob(A, s * 0.34, 0.25, -0.01, 0.07, o.skin || SKN, 0.6, 1, 0.8); if (!o.shut) blob(A, s * 0.115, 0.27, 0.298, 0.044, INKC, 0.85, 1.35, 0.6); else A(G.tor(0.055, 0.016, 6, 12, Math.PI), mx(s * 0.12, 0.25, 0.315), INKC); blob(A, s * 0.2, 0.17, 0.262, 0.05, '#ff8f7d', 1, 0.7, 0.4); } blob(A, 0, 0.215, 0.325, 0.026, '#f0ae86'); };
    const torso = (A, o = {}) => A(G.lathe([[0.001, 0], [0.2, 0], [o.b || 0.235, 0.04], [0.21, 0.2], [0.175, 0.34], [0.1, 0.45], [0.07, 0.47]], 20), mx(0, 0, 0, 0, 0, 0, 1, 1, 0.86), o.c || '#ffffff', { ao: 0.12 });
    const yukata = A => { torso(A, { c: '#c9ccd8', b: 0.25 }); for (let i = 0; i < 14; i++) { const a = i * 2.4, y = 0.06 + ((i * 0.37) % 1) * 0.3; blob(A, Math.sin(a) * (0.235 - y * 0.18), y, Math.cos(a) * (0.2 - y * 0.15), 0.036, '#ffffff', 1, 1, 0.8); } A(G.cyl(0.222, 0.226, 0.12, 20), mx(0, 0.19, 0, 0, 0, 0, 1, 1, 0.87), '#ffe9a8'); for (const s of [-1, 1]) A(G.box(0.05, 0.26, 0.03, 0.01), mx(s * 0.05, 0.37, 0.13, -0.35, 0, s * 0.42), '#ffffff'); };
    const BODY = [
      A => { torso(A); A(G.box(0.24, 0.24, 0.03, 0.03), mx(0, 0.16, 0.185), '#e8e2d2'); A(G.tor(0.12, 0.05, 8, 18), mx(0, 0.43, 0.01, HP), '#ffffff'); },
      A => { torso(A); for (const s of [-1, 1]) A(G.box(0.11, 0.06, 0.04, 0.01), mx(s * 0.06, 0.42, 0.115, -0.4, 0, s * 0.5), '#ffffff'); for (let i = 0; i < 3; i++) blob(A, 0, 0.1 + i * 0.1, 0.2 - i * 0.012, 0.02, '#ffffff'); },
      A => { torso(A, { b: 0.29 }); A(G.tor(0.12, 0.045, 8, 18), mx(0, 0.42, 0, HP), '#ffffff'); A(G.box(0.12, 0.13, 0.03, 0.02), mx(0.09, 0.28, 0.175, -0.2), '#ffe04a'); blob(A, 0.09, 0.28, 0.195, 0.03, '#ff5a5a'); },
      yukata, yukata,
      A => { torso(A); A(G.tor(0.17, 0.02, 6, 24), mx(0, 0.36, 0.03, HP + 0.6), '#24242a'); A(G.box(0.34, 0.03, 0.3, 0.01), mx(0, 0.02, 0.02), '#7a5a3a'); },
      A => { torso(A, { b: 0.25 }); A(G.box(0.3, 0.34, 0.03, 0.03), mx(0, 0.17, 0.185, -0.08), '#fffdf6'); A(G.box(0.1, 0.1, 0.03, 0.02), mx(0.06, 0.12, 0.21), '#ffb7c8'); A(G.tor(0.13, 0.045, 8, 18), mx(0, 0.41, 0.01, HP), '#fffdf6'); },
      A => { A(G.ball(0.36, 24, 18), mx(0, 0.18, 0.02, 0, 0, 0, 1.08, 0.86, 0.98), SKN); A(G.ball(0.27, 20, 14), mx(0, 0.38, 0, 0, 0, 0, 1.16, 0.7, 0.9), SKN); for (const s of [-1, 1]) { blob(A, s * 0.13, 0.37, 0.215, 0.09, '#ffc79c', 1.2, 0.8, 0.6); } A(G.cyl(0.375, 0.34, 0.17, 24), mx(0, 0.0, 0.01, 0, 0, 0, 1.02, 1, 0.94), '#7b3fc4'); A(G.box(0.24, 0.24, 0.05, 0.03), mx(0, -0.1, 0.345), '#8f55d8'); for (let i = 0; i < 9; i++) A(G.cap(0.013, 0.14, 3, 6), mx((i - 4) * 0.065, -0.13, 0.35 - Math.abs(i - 4) * 0.022, 0.1), '#c79bff'); blob(A, 0, 0.17, 0.375, 0.02, '#d99a70'); },
      A => { const c = '#f08a2e', c2 = '#fff6e6'; A(G.cap(0.2, 0.36, 8, 16), mx(0, 0, -0.02, HP), c); A(G.cap(0.165, 0.34, 8, 14), mx(0, -0.065, 0, HP), c2); A(G.ball(0.19, 16, 12), mx(0, 0.08, 0.24), c2); A(G.tor(0.185, 0.035, 8, 20), mx(0, 0.14, 0.24, HP - 0.5), '#e2362a'); A(G.tor(0.12, 0.068, 10, 18, 4.6), mx(0, 0.25, -0.26, 0, HP, 0.6), c); A(G.ball(0.07, 10, 8), mx(0, 0.29, -0.2), c2); },
      A => { torso(A, { c: '#8d949e' }); A(G.box(0.12, 0.26, 0.03, 0.01), mx(0, 0.31, 0.15, -0.36), '#ffffff'); A(G.box(0.06, 0.26, 0.03, 0.01), mx(0, 0.27, 0.185, -0.22), '#e2262a'); A(G.box(0.09, 0.05, 0.05, 0.015), mx(0, 0.41, 0.125, -0.3), '#e2262a'); for (const s of [-1, 1]) { A(G.box(0.09, 0.26, 0.03, 0.01), mx(s * 0.085, 0.3, 0.155, -0.34, 0, s * 0.25), '#7a828d'); blob(A, s * 0.05, 0.1, 0.2, 0.018, '#ffd76a'); } A(G.puff(0.06, 1, 0.3, 3), mx(0.13, 0.36, 0.14), '#ff5a7a'); },
    ].map(f => one(f));
    const HEAD = [
      A => { head(A); hair(A, '#3a2a24', 1.07); A(G.cyl(0.66, 0.7, 0.045, 32), mx(0, 0.46, 0, -0.06), '#ffc928'); A(G.tor(0.67, 0.03, 6, 34), mx(0, 0.455, 0, HP - 0.06), '#e8a512'); A(G.lathe([[0.37, 0], [0.35, 0.16], [0.26, 0.27], [0.001, 0.3]], 24), mx(0, 0.46, 0, -0.06), '#ffd84a'); A(G.cyl(0.378, 0.382, 0.1, 24), mx(0, 0.53, 0, -0.06), '#e8452f'); },
      A => { head(A); hair(A, '#2b211f', 1.12); for (const s of [-1, 1]) { A(G.cyl(0.17, 0.17, 0.015, 24), mx(s * 0.19, 0.27, 0.375, HP, 0, 0), '#eaf8ff'); A(G.tor(0.18, 0.042, 8, 26), mx(s * 0.19, 0.27, 0.38), '#17171c'); A(G.box(0.03, 0.04, 0.36, 0.01), mx(s * 0.36, 0.29, 0.2), '#17171c'); blob(A, s * 0.17, 0.27, 0.39, 0.05, INKC, 1, 1.3, 0.4); } A(G.box(0.07, 0.045, 0.04, 0.01), mx(0, 0.29, 0.39), '#17171c'); },
      A => { head(A); hair(A, '#5a3b29', 1.1); for (const s of [-1, 1]) { A(G.puff(0.12, 1, 0.1, 2), mx(s * 0.36, 0.42, -0.04), '#5a3b29'); A(G.tor(0.06, 0.025, 6, 12), mx(s * 0.3, 0.38, -0.02, 0, HP), '#ff7fb0'); } },
      A => { head(A); hair(A, '#1c1a1f', 1.1); A(G.tor(0.345, 0.04, 8, 28), mx(0, 0.4, -0.01, HP - 0.2), '#ffffff'); for (const s of [-1, 1]) A(G.cone(0.055, 0.16, 8), mx(s * 0.09, 0.47, 0.35, 0, 0, -s * 0.9), '#ffffff'); },
      A => { head(A); hair(A, '#2a2430', 1.12); A(G.puff(0.15, 1, 0.06, 2), mx(0, 0.62, -0.12), '#2a2430'); const F = mx(0.2, 0.47, 0.2, -0.45, 0.62, -0.42), at = (g, m, c) => A(g, F.clone().multiply(m), c); at(G.ball(0.29, 22, 16), mx(0, 0, 0, 0, 0, 0, 1, 1.02, 0.5), '#fffdf8'); at(G.cone(0.12, 0.24, 14), mx(0, -0.09, 0.19, HP - 0.1), '#fffdf8'); blob(at, 0, -0.07, 0.31, 0.034, INKC); for (const s of [-1, 1]) { at(G.cone(0.115, 0.32, 10), mx(s * 0.18, 0.31, 0, 0, 0, -s * 0.26, 1, 1, 0.55), '#fffdf8'); at(G.cone(0.065, 0.2, 8), mx(s * 0.18, 0.3, 0.05, 0, 0, -s * 0.26, 1, 1, 0.4), '#e2262a'); at(G.cap(0.022, 0.12, 4, 8), mx(s * 0.12, 0.05, 0.15, 0, s * 0.4, HP + s * 0.5), '#e2262a'); at(G.cap(0.014, 0.1, 4, 8), mx(s * 0.12, 0.035, 0.158, 0, s * 0.4, HP + s * 0.5), INKC); at(G.cap(0.018, 0.09, 4, 8), mx(s * 0.19, -0.08, 0.13, 0, s * 0.6, HP - s * 0.3), '#e2262a'); } at(G.cap(0.03, 0.08, 4, 8), mx(0, 0.17, 0.145, -0.3), '#e2262a'); },
      A => { head(A); hair(A, '#24201f', 1.08); A(new T.SphereGeometry(0.375, 22, 10, 0, TAU, 0, HP * 0.8), mx(0, 0.3, -0.02, -0.1), '#3fa66a'); A(G.cyl(0.24, 0.24, 0.035, 20), mx(0, 0.4, 0.3, 0.12), '#2f8a55'); blob(A, 0, 0.08, 0.31, 0.03, '#6b4a3a', 2.4, 0.8, 0.6); },
      A => { head(A, { shut: 1 }); hair(A, '#a35fd6', 1.16, -0.4); A(G.puff(0.24, 2, 0.1, 3), mx(0, 0.68, -0.12), '#b574e4'); for (let i = 0; i < 9; i++) A(G.puff(0.1, 1, 0.12, i), mx(Math.sin(i * 0.52 - 2.1) * 0.35, 0.42 + Math.cos(i * 0.52 - 2.1) * 0.09, Math.cos(i * 0.52 - 2.1) * 0.24 - 0.06), '#a35fd6'); A(G.cap(0.02, 0.34, 4, 8), mx(0.02, 0.72, -0.1, 0, 0, HP + 0.35), '#ffd23f'); for (const s of [-1, 1]) A(G.tor(0.09, 0.013, 6, 18), mx(s * 0.12, 0.25, 0.34), '#d8a53a'); },
      A => { head(A); hair(A, '#17151a', 1.07, -0.5); A(G.cap(0.085, 0.16, 6, 12), mx(0, 0.62, -0.06, HP), '#17151a'); A(G.cyl(0.12, 0.05, 0.1, 14), mx(0, 0.6, 0.08, 1.2), '#17151a'); for (const s of [-1, 1]) A(G.cap(0.024, 0.1, 4, 8), mx(s * 0.12, 0.375, 0.3, 0, 0, HP + s * 0.35), '#17151a'); blob(A, 0, 0.12, 0.2, 0.17, SKN, 1.3, 0.55, 0.7); },
      A => { const c = '#f08a2e', c2 = '#fff6e6'; A(G.ball(0.26, 22, 16), mx(0, 0.1, 0.05, 0, 0, 0, 1.08, 0.96, 0.95), c); A(G.ball(0.15, 16, 12), mx(0, 0.02, 0.25, 0, 0, 0, 1.15, 0.85, 0.95), c2); for (const s of [-1, 1]) { blob(A, s * 0.16, 0.03, 0.17, 0.12, c2); A(G.cone(0.095, 0.2, 4), mx(s * 0.17, 0.36, 0.02, 0, 0.78, -s * 0.18), c); A(G.cone(0.05, 0.12, 4), mx(s * 0.165, 0.34, 0.055, 0, 0.78, -s * 0.18), '#ffd9b8'); blob(A, s * 0.1, 0.13, 0.275, 0.034, INKC, 0.9, 1.2, 0.6); blob(A, s * 0.085, 0.235, 0.255, 0.032, c2, 1.2, 0.8, 0.5); } blob(A, 0, 0.065, 0.39, 0.042, INKC, 1.3, 0.9, 0.8); A(G.box(0.08, 0.02, 0.12, 0.01), mx(0, -0.075, 0.36, 0.5), '#ff7a8a'); },
      A => { head(A); for (const s of [-1, 1]) { A(G.ball(0.12, 12, 9), mx(s * 0.29, 0.29, -0.09, 0, 0, 0, 0.7, 1.1, 1.4), '#4a4038'); A(G.cap(0.042, 0.13, 5, 10), mx(s * 0.085, 0.135, 0.33, 0, s * 0.25, HP - s * 0.42), '#3a302a'); A(G.cap(0.026, 0.09, 4, 8), mx(s * 0.12, 0.385, 0.29, 0, 0, HP - s * 0.2), '#3a302a'); } blob(A, 0.1, 0.55, 0.13, 0.05, '#ffffff', 1.4, 0.5, 1); },
    ].map(f => one(f));
    const GM = keep(V.toy({ roughness: 0.55, key: 'brg', rim: 1.1 })), LM = keep(V.toy({ vertexColors: false, roughness: 0.6, key: 'brl', rim: 1 })), body = BODY.map(g => inst(g, GM, 8, true)), heads = HEAD.map(g => inst(g, GM, 8, true)), rods = inst(G.cyl(1, 1, 1, 8), LM, 260, true), balls = inst(G.ball(1, 12, 9), LM, 320, true), mouth = inst(G.ball(0.1, 12, 9), LM, 32), smile = inst(G.tor(0.075, 0.017, 6, 14, 2.2), LM, 32);
    const camG = inst(one(A => { A(G.box(0.52, 0.34, 0.2, 0.05), mx(), '#1d1d23'); A(G.box(0.2, 0.12, 0.16, 0.03), mx(0, 0.21, 0), '#2b2b33'); A(G.cyl(0.15, 0.17, 0.22, 20), mx(0, -0.01, 0.18, HP), '#2f2f38'); A(G.tor(0.15, 0.025, 6, 20), mx(0, -0.01, 0.29), '#d5dbe0'); A(G.cyl(0.115, 0.115, 0.02, 18), mx(0, -0.01, 0.29, HP), '#6fb7e8'); A(G.box(0.12, 0.08, 0.03, 0.01), mx(0.17, 0.12, 0.1), '#fff6cf'); blobless(A); }), GM, 8, true), wig = inst(one(A => { A(new T.SphereGeometry(0.36, 22, 12, 0, TAU, 0, HP * 0.86), mx(0, 0, 0, -0.22, 0, 0, 1.04, 0.82, 1), '#1b181c'); for (let i = 0; i < 6; i++) A(G.cap(0.05, 0.2, 4, 8), mx(-0.18 + i * 0.075, 0.12, 0.25, HP - 0.4, 0, 0.9), '#2a262c'); }), GM, 2, true), bal = inst(one(A => { A(G.ball(0.46, 24, 18), mx(0, 0, 0, 0, 0, 0, 1, 1.12, 1), '#f2281f'); A(G.cone(0.07, 0.1, 10), mx(0, -0.55, 0), '#c91d15'); blob(A, -0.17, 0.24, 0.32, 0.09, '#ffd9d2', 0.7, 1.2, 0.5); }), keep(V.toy({ roughness: 0.18, key: 'brb', rim: 1.8 })), 8, true);
    function blobless(A) { A(G.cap(0.02, 0.05, 4, 6), mx(-0.18, 0.19, 0, 0, 0, HP), RED); }
    const fanT = canvas(256, 256, g => { g.fillStyle = '#fffdf6'; g.beginPath(); g.arc(128, 128, 126, 0, TAU); g.fill(); g.lineWidth = 16; g.strokeStyle = RED; g.stroke(); g.fillStyle = RED; g.font = JP(168); g.fillText('祭', 128, 136); }), fanM = inst(new T.CircleGeometry(0.44, 32), keep(V.toy({ vertexColors: false, map: fanT, alphaTest: 0.5, side: T.DoubleSide, roughness: 0.7, key: 'brfan' })), 8, true);
    const TINT = [['#6fd0bd', '#8fb4f0', '#c9a3e8', '#9ad67a'], ['#3f7fd0', '#4f9a6a', '#8a62c0', '#d08a3a'], ['#8fd6ff', '#ffc6de', '#c4f09a', '#ffe58a'], ['#2f58b0', '#3a9a98', '#7a50b8', '#2f58b0'], ['#e0609a', '#8a58c8', '#2f86a8', '#e0609a'], ['#f0a040', '#58b0a0', '#7a9ad8', '#f0a040'], ['#b48ae0', '#8aa8e0'], ['#ffffff'], ['#ffffff'], ['#ffffff']], SLV = k => (k === SUMO ? SKN : k === BOSS ? '#8d949e' : null), LEG = ['#4a5a78', '#3b4a5c', '#ffd2ac', '#ffd2ac', '#ffd2ac', '#c8b48a', '#8a7a9a', SKN, '#f08a2e', '#7a828d'], SHOE = ['#3b4a5c', '#2a2a30', '#ffffff', '#8a5a34', '#8a5a34', '#ffffff', '#6a4a7a', SKN, '#fff6e6', '#1d1d23'], SZ = [1.5, 1.5, 1.2, 1.5, 1.42, 1.58, 1.34, 1.82, 1.75, 1.62];

    // ── 題目牌：一張圖集，每個字一個 InstancedMesh ──
    const CH = [...game.KIND.map(k => k[0]), 'ok', '！', 'x', 'heart', 'card', '搶'], atlas = canvas(1280, 1280, g => CH.forEach((c, i) => {
      g.save(); g.translate((i % 5) * 256, Math.floor(i / 5) * 256); const box = (f, e) => { g.fillStyle = e; g.beginPath(); g.roundRect(10, 10, 236, 236, 40); g.fill(); g.fillStyle = f; g.beginPath(); g.roundRect(22, 22, 212, 212, 30); g.fill(); };
      if (i < 11) { box(i === LOVE ? '#ffd9e6' : i === BOSS ? '#ffe27a' : '#fffdf6', '#2a1f22'); g.fillStyle = i === LOVE ? '#e0286a' : '#1d1b22'; g.font = JP(176); g.fillText(c, 128, 138); } else if (c === 'ok') { box('#2fae52', '#0f5a28'); g.strokeStyle = '#ffffff'; g.lineWidth = 34; g.lineCap = 'round'; g.beginPath(); g.moveTo(66, 134); g.lineTo(112, 180); g.lineTo(192, 82); g.stroke(); }
      else if (c === '搶') { g.fillStyle = YEL; g.strokeStyle = '#c4200f'; g.lineWidth = 12; g.beginPath(); for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU, q = k % 2 ? 92 : 120; g.lineTo(128 + Math.cos(a) * q, 128 + Math.sin(a) * q); } g.closePath(); g.fill(); g.stroke(); g.font = JP(128); g.fillStyle = '#c4200f'; g.fillText('搶', 128, 136); }
      else if (c === '！') { g.font = JP(210); g.lineWidth = 40; g.strokeStyle = '#7a2c00'; g.strokeText('！', 128, 132); g.fillStyle = YEL; g.fillText('！', 128, 132); } else if (c === 'x') { g.lineCap = 'round'; for (const [q, col] of [[74, '#ffffff'], [48, '#e2161a']]) { g.strokeStyle = col; g.lineWidth = q; g.beginPath(); g.moveTo(58, 58); g.lineTo(198, 198); g.moveTo(198, 58); g.lineTo(58, 198); g.stroke(); } }
      else if (c === 'heart') { g.fillStyle = '#ff3f7a'; g.strokeStyle = '#ffffff'; g.lineWidth = 18; g.beginPath(); g.moveTo(128, 216); g.bezierCurveTo(-30, 110, 60, 0, 128, 84); g.bezierCurveTo(196, 0, 286, 110, 128, 216); g.fill(); g.stroke(); } else { g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(2, 2, 252, 252, 46); g.fill(); } g.restore();
    })), am = keep(new T.MeshBasicMaterial({ map: atlas, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false }));
    const cards = CH.map((c, i) => { const g = new T.PlaneGeometry(1, 1), q = g.attributes.uv; for (let k = 0; k < 4; k++) q.setXY(k, ((i % 5) + q.getX(k)) / 5, 1 - (Math.floor(i / 5) + 1 - q.getY(k)) / 5); const m = inst(g, am, 40); m.renderOrder = c === 'card' ? 4 : 5; return m; }), OK = 11, BANG = 12, CROSS = 13, HEART = 14, PLATE = 15, FIGHT = 16;
    const glyph = (i, x, y, z, s, rz = 0, c) => { Q3.setFromEuler(E.set(0, 0, rz)); putM(cards[i], M.compose(v.set(x, y, z), Q3.premultiply(Q2), S.setScalar(Math.max(0.001, s))), c); };

    const A = ps.map(p => { const a = V.actor(p); a.g.scale.setScalar(SC); return a; }), footO = inst(flat(new T.RingGeometry(0.58, 0.84, 32)), mark({ opacity: 0.8 }), 16), foot = inst(flat(new T.RingGeometry(0.63, 0.78, 32)), mark({ polygonOffsetFactor: -10 }), 16), glow = inst(flat(new T.RingGeometry(0.8, 1, 36)), mark({ opacity: 0.9, toneMapped: false, polygonOffsetFactor: -10 }), 24), stars = inst(new T.OctahedronGeometry(0.14, 0), keep(V.toy({ vertexColors: false, color: YEL, roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.8, key: 'dstar' })), 48), flash = inst(new T.OctahedronGeometry(1, 0), keep(new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })), 10);
    // 結果畫面的合照台：後排站高一點，才不會被前排擋住
    const deep = Math.max(team[0].length, team[1].length) > 4, STEP = 0.62, stand = V.add(new T.Group()); { const k = new V.Kit(6), n = deep ? 3 : 2; for (let i = 0; i < n; i++) { const z = deep ? [-0.35, -2.9, -4.4][i] : [-2.9, -4.4][i], h = STEP * (i + 1), d = deep && !i ? 1.5 : 1.45; k.add('matte', G.box(16.6, h, d, 0.04), mx(0, h / 2, z), i % 2 ? '#f4ead2' : '#d9b27c'); k.add('matte', G.box(16.6, 0.1, 0.04, 0.01), mx(0, h - 0.08, z + d / 2 + 0.01), i % 2 ? RED : WHT); } k.build(V.M, { parent: stand }); stand.visible = false; }
    const ph = ps.map(() => 0), GS = g0.map((o, i) => ({ bx: o.hx, by: 3, bz: o.hz, ph: i, x: o.hx, z: o.hz, fl: -9, sp: 0 })), side = ps.map(() => 0), up = ps.map(() => 0), kick = ps.map(() => 0); let seen = -1, clock = 0, cheer = 0, lastT = -1, res = false, won = -1;
    const loc = (m, x, y, z, o) => o.set(x, y, z).applyMatrix4(m), rod = (a, b, r, c) => { const l = a.distanceTo(b); if (l < 1e-3) return; w.subVectors(b, a).multiplyScalar(1 / l); Q3.setFromUnitVectors(UP, w); putM(rods, M.compose(v.addVectors(a, b).multiplyScalar(0.5), Q3, S.set(r, l, r)), c); }, ball = (p, r, c) => { Q3.identity(); putM(balls, M.compose(p, Q3, S.setScalar(r)), c); }, m1 = new T.Matrix4(), rot = (m, out, x, y, z, rx, ry, rz) => out.multiplyMatrices(m, m1.compose(v.set(x, y, z), Q3.setFromEuler(E.set(rx, ry, rz)), S.setScalar(1)));

    // 畫一個來賓。P：y 離地、h 面向、lean 前傾、roll 側傾、hy hz hr 頭、L R 兩隻手（自己的座標）、wl wr 兩隻手（場地座標，優先）、leg 步伐相位、la 步幅、open 張嘴、feet 0～1 腳懸空亂踢
    const P = { x: 0, y: 0, z: 0 }, HL = [0, 0, 0], HR = [0, 0, 0], WL = new T.Vector3(), WR = new T.Vector3(), set = (o, x, y, z) => { o[0] = x; o[1] = y; o[2] = z; };
    const guest = (o, gs) => {
      const k = o.k, s = SZ[k] * P.big, big = k === SUMO, tint = TINT[k][o.c % TINT[k].length], sl = SLV(k) || tint, hip = big ? 0.5 : 0.42; BM.compose(v.set(P.x, P.y, P.z), Q3.setFromEuler(E.set(0, P.h, 0)), S.setScalar(s)); rot(BM, TM, 0, hip, 0, P.lean, 0, P.roll); rot(TM, HM, 0, big ? 0.5 : 0.45, big ? 0.03 : 0, P.hx - P.lean * 0.7, P.hy, P.hr); putM(body[k], TM, tint); putM(heads[k], HM);
      if (P.open) putM(mouth, M.multiplyMatrices(HM, m1.compose(v.set(0, 0.1, 0.3), Q3.identity(), S.set(0.85, 1, 0.5))), '#7d1f24'); else if (k !== BOSS && k !== GRAN) putM(smile, M.multiplyMatrices(HM, m1.compose(v.set(0, 0.155, 0.318), Q3.setFromEuler(E.set(-0.2, 0, Math.PI + 0.47)), S.setScalar(1))), INKC);
      const sw = big ? 0.32 : 0.19, sh = big ? 0.4 : 0.35, ar = (big ? 0.12 : 0.062) * s; loc(TM, sw, sh, 0, a1); if (P.wl) b1.copy(WL); else loc(TM, HL[0], HL[1], HL[2], b1); rod(a1, b1, ar, sl); ball(b1, (big ? 0.13 : 0.085) * s, SKN); ball(a1, ar * 1.12, sl); const lx = b1.x, ly = b1.y, lz = b1.z; loc(TM, -sw, sh, 0, a1); if (P.wr) b1.copy(WR); else loc(TM, HR[0], HR[1], HR[2], b1); rod(a1, b1, ar, sl); ball(b1, (big ? 0.13 : 0.085) * s, SKN); ball(a1, ar * 1.12, sl); gs.rx = b1.x; gs.ry = b1.y; gs.rz = b1.z; gs.lx = lx; gs.ly = ly; gs.lz = lz;
      for (const q of [1, -1]) { const f = Math.sin(P.leg + (q > 0 ? 0 : Math.PI)), c = Math.max(0, Math.cos(P.leg + (q > 0 ? 0 : Math.PI))), lw = big ? 0.19 : 0.09; loc(BM, q * lw * 0.9, hip + 0.03, 0, a1); loc(BM, q * lw * (1 + P.feet * 0.7), 0.07 + c * 0.16 * P.la - P.feet * 0.06, f * 0.26 * P.la + (P.feet ? f * 0.2 : 0), b1); rod(a1, b1, (big ? 0.13 : 0.068) * s, LEG[k]); Q3.setFromEuler(E.set(0, P.h, 0)); b1.y -= 0.01; putM(balls, M.compose(b1, Q3, S.set((big ? 0.14 : 0.085) * s, 0.065 * s, (big ? 0.18 : 0.125) * s)), SHOE[k]); }
    };
    const pup = (o, y, run, wag, lx) => { // 柴犬：身體、頭、四條腿
      const s = SZ[DOG]; BM.compose(v.set(P.x, y, P.z), Q3.setFromEuler(E.set(P.lean, P.h, P.roll)), S.setScalar(s)); rot(BM, TM, 0, 0.42, 0, 0, Math.sin(wag) * 0.12, 0); putM(body[DOG], TM); rot(BM, HM, 0, 0.6, 0.3, P.hx, P.hy, P.hr); putM(heads[DOG], HM); for (const q of [1, -1]) for (const f of [1, -1]) { const t = P.leg + (q * f > 0 ? 0 : Math.PI); loc(BM, q * 0.12, 0.36, f * 0.2, a1); loc(BM, q * 0.12, 0.05 + Math.max(0, Math.cos(t)) * 0.14 * run, f * 0.22 + Math.sin(t) * 0.2 * run, b1); rod(a1, b1, 0.062 * s, '#f08a2e'); ball(b1, 0.075 * s, '#fff6e6'); }
      if (lx) { loc(BM, 0, 0.6, 0.12, a1); rod(a1, lx, 0.035, RED); }
    };
    const fxs = e => { // 規則那邊發生的事 → 粒子、震動、閃光
      const q = V.w(e.x, 1, e.z, a1), x = q.x, z = q.z, t = e.i >= 0 ? ps[e.i].team : 0;
      if (e.k === 'take') { V.fx.pop(x, 2, z, YEL, 14, { v: 3.6, s: 0.09 }); V.fx.ring(x, z, YEL, 1.8, 0.2, 0.4); V.fx.dust(x, 0.2, z, 5, { v: 1.6 }); kick[e.i] = 0.25; if (e.o === SUMO) { V.fx.dust(x, 0.2, z, 16, { v: 3, s: 0.26 }); V.dir.shake(0.22); } } else if (e.k === 'boss') { V.fx.pop(x, 3.4, z, '#ffffff', 26, { v: 5, s: 0.11 }); V.fx.ring(x, z, YEL, 3.2, 0.2, 0.6); V.dir.shake(0.3); cheer = 1.4; }
      else if (e.k === 'wrong') { V.fx.pop(x, 2.6, z, '#ff5a4a', 12, { v: 3, s: 0.08 }); } else if (e.k === 'tug') { V.fx.dust(x, 0.2, z, 18, { v: 3.4, s: 0.26 }); V.dir.shake(0.2); cheer = Math.max(cheer, 1.2); } else if (e.k === 'won') { V.fx.pop(x, 1.6, z, YEL, 26, { v: 6, s: 0.11 }); V.fx.dust(x, 0.2, z, 14, { v: 3, s: 0.24 }); V.dir.shake(0.3); }
      else if (e.k === 'goal') { V.fx.ring(x, z, t ? '#8fc1ff' : '#ff8375', 2.6, 0.2, 0.5); V.fx.confetti(x, 2.6, z, e.o > 2 ? 90 : 22, e.o > 2 ? 4 : 1.6, { up: 2.6, c: t ? ['#ffffff', '#5b8fd6', '#cfe3ff', YEL] : ['#e33b2e', '#ff8375', '#ffffff', YEL] }); if (e.o > 2) { V.dir.shake(0.3); cheer = 2; } cheer = Math.max(cheer, 0.4); }
      else if (e.k === 'flash') { const j = st0.g.findIndex(o => o.k === CAM && Math.hypot(o.x - e.x, o.z - e.z) < 0.3); if (j >= 0) GS[j].fl = clock; } else if (e.k === 'event') { V.fx.ring(x, z, YEL, 4, 0.2, 0.8); V.fx.pop(x, 3.4, z, YEL, 30, { v: 6, s: 0.12 }); V.dir.shake(0.25); cheer = 1.6; } else if (e.k === 'final') { V.stage.flash(0.2, [1, 0.9, 0.5]); cheer = 1.6; } else if (e.k === 'call') V.fx.ring(x, z, '#ffffff', 2.4, 0.2, 0.4);
    }; let st0 = game.st;
    const spot = p => { const j = team[p.team].indexOf(p), n = team[p.team].length, k = Math.min(4, n), r = Math.floor(j / k), m = Math.min(k, n - r * k); return [(p.team ? 1 : -1) * (2.1 + (j % k) * 1.55 + (r ? 0.75 : 0) + (m < k ? 0.4 : 0)), 1.5 - r * 1.8]; };
    const banzai = (t, f = 4.2) => U.smooth(0.1, 0.75, 0.5 + 0.5 * Math.sin(t * f)); // 萬歲：放下、一起舉高

    return {
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', live = mode !== 'result' && !rest; res = mode === 'result'; won = res ? info.win ?? -1 : -1; st0 = st; clock += dt; cheer = Math.max(0, cheer - dt); const still = live && dt > 0 && st.t === lastT; if (dt > 0) lastT = st.t; for (const m of ALL) m.count = 0; Q.identity(); Q2.copy(V.root.quaternion).invert().multiply(V.stage.views[0].cam.quaternion); if (dt && live) for (const e of st.ev) if (e.id > seen) { seen = e.id; fxs(e); }
        const bz = banzai(clock); stand.visible = res;
        ps.forEach((p, i) => {
          const a = A[i], sp = live && !still ? Math.hypot(st.vx[i], st.vz[i]) : 0, o = live && st.hold[i] >= 0 ? st.g[st.hold[i]] : null, k = o ? o.k : -1; let x = st.x[i], z = st.z[i], y = 0.03, h = st.h[i], hand = 0, ny = 0; a.update(dt); ph[i] += sp * dt * 2.9; kick[i] = Math.max(0, kick[i] - dt); a.g.scale.setScalar(SC);
          if (res) { const win = won < 0 || won === p.team, [X, ZZ] = spot(p); a.at(X, y + (ZZ < 0 ? STEP : 0), ZZ, 0); if (win) { a.z().r(0, bz * 0.12, 0).j(3, 0, 0, 0.3 + bz * 2.5).j(6, 0, 0, -0.3 - bz * 2.5).j(4, -0.2).j(7, -0.2).j(2, -0.15 * bz).j(1, -0.05); a.kk = 26; a.face = V.FACE.happy; } else { a.slump(); a.Tg[6] = 0.15; a.face = V.FACE.sad; } a.apply(dt); return; }
          if (rest) { a.idle(0.8); a.face = V.FACE.idle; a.at(x, y, z, h * 0.55); a.apply(dt); }
          else if (st.tug[i] >= 0) { a.pull(1.15, clock * 17 + i * 2); a.face = V.FACE.effort; a.at(x, y, z, h); a.apply(dt); hand = 3; if (dt && Math.random() < dt * 14) { const q = V.w(x - Math.sin(h) * 0.4, 0.1, z, w); V.fx.dust(q.x, 0.2, q.z, 1, { v: 1.6, s: 0.2 }); } }
          else if (st.dn[i] > 0) { const u = 1 - st.dn[i], b = Math.abs(Math.sin(U.sat(u / 0.35) * Math.PI)) * 0.5, g = U.sat(st.dn[i] / 0.15); y += b; a.z().r(0, -0.36 * g, 0, -0.28 * g).j(9, -1.45 * g, 0, 0.32).j(12, -1.45 * g, 0, -0.32).j(10, 0.2 + Math.sin(clock * 18) * 0.2).j(13, 0.2 - Math.sin(clock * 18) * 0.2).j(3, 0.8 * g, 0, 0.5).j(6, 0.8 * g, 0, -0.5).j(2, 0.15, Math.sin(clock * 6) * 0.25); a.kk = 40; a.face = u < 0.3 ? V.FACE.shock : V.FACE.dizzy; a.at(x, y, z, h * 0.7); a.apply(dt); for (let q = 0; q < 3; q++) { const f = clock * 6 + (q / 3) * TAU; put(stars, x + Math.cos(f) * 0.6, 2.15 + b, z + Math.sin(f) * 0.6, 1); } }
          else if (st.joy[i] > 0) { a.cheer(9); a.face = V.FACE.happy; a.at(x, y, z, U.angDamp(h, 0, 9, 1 - st.joy[i])); a.apply(dt); }
          else if (st.wr[i] > 0) { a.shock(); a.face = V.FACE.shock; y += Math.sin(U.sat((0.7 - st.wr[i]) / 0.25) * Math.PI) * 0.35; a.at(x, y, z, h * 0.8); a.apply(dt); if ((st.wr[i] * 6) % 2 < 1) glyph(CROSS, x + 0.75, 2.2, z, 0.5, 0.2); }
          else if (k === SUMO) { // 被相撲選手夾在腋下：整個人橫著，手腳亂揮
            const want = Math.sin(h) < 0 ? 1 : -1; side[i] += (want - side[i]) * (1 - Math.exp(-dt * 9)); const u = U.sat(o.w / 0.22), s = side[i] * 1.08, f = clock * 21, X = x + Math.cos(h) * s, Zz = z - Math.sin(h) * s; y += 0.62 * u + Math.abs(Math.sin(ph[i] * 0.8)) * 0.14; a.fall(1, 1).r(0, 0.5, 0, 0.1, side[i] * 0.85, Math.sin(f * 0.5) * 0.12).j(2, -0.25).j(3, 0.7 + Math.sin(f) * 1.0, 0, 0.7).j(6, 0.7 - Math.sin(f) * 1.0, 0, -0.7).j(9, -0.1 + Math.sin(f + 1) * 0.85).j(12, -0.1 - Math.sin(f + 1) * 0.85).j(10, 0.4).j(13, 0.4); a.kk = 60; a.face = V.FACE.shock; a.at(X - Math.sin(h) * 1.05, y, Zz - Math.cos(h) * 1.05, h); a.apply(dt); }
          else if (k === DOG) { // 被柴犬拖著跑：身體往後仰、腳在地上煞車，左搖右晃
            a.run(ph[i] * 1.7, 0.7, -0.35).r(0, 0, 0, -0.32, 0, Math.sin(st.ht[i] * 5.3 + i) * 0.4); a.Tg[9] = a.Tg[18] = -1.35; a.Tg[12] = a.Tg[21] = -0.15; a.kk = 44; a.face = V.FACE.shock; a.at(x, y, z, h); a.apply(dt); hand = 2; if (dt && sp > 1 && Math.random() < dt * 22) { const q = V.w(x, 0.1, z, w); V.fx.dust(q.x, 0.2, q.z, 1, { v: 1.4, s: 0.2 }); } }
          else {
            const call = st.sh[i] > 0; if (sp > 0.5) { const slow = k === GRAN || k === BOSS; if (slow) { y += Math.abs(Math.sin(clock * 9 + i)) * 0.3; a.run(clock * 15 + i, 0.75, k === GRAN ? 0.05 : 0.3); } else { if (o) y += Math.abs(Math.sin(ph[i] * 0.5)) * 0.12; a.run(ph[i], U.sat(sp / 4.8) * 0.75 + 0.22, 0.26); } a.face = o ? (k === GRAN ? V.FACE.effort : V.FACE.happy) : V.FACE.focus; } else { a.idle(1.2); a.face = o ? V.FACE.happy : V.FACE.idle; if (!o && live && !call) a.j(2, 0, Math.sin(clock * 2.6 + i) * 0.7); }
            if (call) { a.Tg[9] = a.Tg[18] = -2.95; a.Tg[11] = 0.12; a.Tg[20] = -0.12; a.Tg[12] = a.Tg[21] = -0.1; a.Tg[6] = -0.3; a.face = V.FACE.happy; y += Math.abs(Math.sin(st.sh[i] * 10)) * 0.25; ny = 1.0; } if (kick[i] > 0) y += Math.sin((kick[i] / 0.25) * Math.PI) * 0.3; a.at(x, y, z, h); a.apply(dt); hand = o ? 1 : 0;
          }
          if (hand) { // 手的位置：牽手、拉繩子、拔河
            a.g.updateMatrixWorld(true); if (hand === 3) { const T0 = st.tugs.find(T => T.id === st.tug[i]); if (T0) { const s = i === T0.b ? T0.d : -T0.d, q = st.g[T0.g]; V.w(q.x + s * 1.12, 1.5, q.z + 0.05, w); a.grab(1, w); a.grab(-1, w); } } else if (hand === 2) { V.w(x + Math.sin(h) * 0.62, 1.0, z + Math.cos(h) * 0.62, w); a.grab(1, w); a.grab(-1, w); }
            else { const q = st.g[st.hold[i]], u = 0.5; V.w(U.lerp(x, q.x, u), 1.02 + y * 0.5, U.lerp(z, q.z, u), w); a.g.worldToLocal(a1.copy(w)); a.grab(a1.x > 0 ? 1 : -1, w); }
          }
          put(footO, st.x[i], 0.045, st.z[i], 1, '#17305e'); put(foot, st.x[i], 0.05, st.z[i], 1, TC[p.team]);
          up[i] += ((st.sh[i] > 0 && live ? 1 : 0) - up[i]) * (1 - Math.exp(-dt * 16)); const q = st.q[i], CZ = 0.98 * (N > 10 ? 1.06 : N > 4 ? 1 : 0.95), by = 3.8 + up[i] * 0.5 + (k === SUMO ? 1.0 : 0), s = CZ * (1 + up[i] * 0.55), rz = Math.sin(clock * 3 + i) * 0.05 + (up[i] > 0.3 ? Math.sin(clock * 22) * 0.14 : 0); // 題目牌：平常在名牌上面，喊的時候舉高變大
          if (live && !still && st.joy[i] <= 0 && q >= 0 || rest) { const c = st.hold[i] >= 0 || (st.tug[i] >= 0 && st.tugs.some(T => T.id === st.tug[i] && T.a === i)) ? OK : q; if (c >= 0) { const ss = c === OK ? s * 0.6 : s, yy = by - (c === OK ? 0.2 : 0); if (!(o && k === BOSS && o.w < 0.95) && !(live && st.wr[i] > 0)) { glyph(PLATE, x, yy, z, ss * 1.17, rz, p.team ? '#2f6fd0' : '#f03a2c'); glyph(c, x, yy, z, ss, rz); } /* 打勾的牌子小一點，不要擋住牽著的人；校長的假髮在飛的時候先收起來 */ if (o?.love) for (const e of [-1, 1]) glyph(HEART, x + e * 0.85, 2.6 + ((clock * 1.4 + e * 0.25 + 1) % 1) * 1.1, z, 0.5, e * 0.25); } }
        });

        // ── 來賓 ──
        let row = 0; const loseX = won < 0 ? 0 : won ? -1 : 1;
        st.g.forEach((o, i) => {
          const gs = GS[i], k = o.k, t = clock + o.c * 1.7, s = SZ[k]; let sp = 0; if (dt > 0) { sp = Math.min(9, Math.hypot(o.x - gs.x, o.z - gs.z) / dt); gs.x = o.x; gs.z = o.z; gs.sp += (sp - gs.sp) * (1 - Math.exp(-dt * 12)); } sp = gs.sp; gs.ph += sp * dt * (k === GRAN ? 6 : 3.4);
          Object.assign(P, { x: o.x, y: 0.05, z: o.z, h: o.h, lean: 0, roll: 0, hx: 0, hy: Math.sin(t * 0.8) * 0.3, hr: 0, wl: false, wr: false, leg: gs.ph, la: 0, open: 0, feet: 0, big: 1 }); set(HL, 0.3, 0.05 + Math.sin(t * 2) * 0.015, 0.08); set(HR, -0.3, 0.05 + Math.sin(t * 2) * 0.015, 0.08); if (k === SUMO) { set(HL, 0.52, 0.02, 0.12); set(HR, -0.52, 0.02, 0.12); } if (k === BOSS && o.s === FREE) P.y = 0.26;
          let hi = o.hi > 0, held = o.s === HELD && live, pull = o.s === PULL && live, wigU = held && k === BOSS ? o.w : -1;
          if (res) { // 結果：校長站中間、柴犬陪輸的那隊，其他人在後面排成兩排看熱鬧
            P.h = 0; if (k === BOSS) { P.x = 0; P.z = 1.5; P.y = 0.05 + bz * 0.12; } else if (k === DOG && row >= 0 && !st.g.slice(0, i).some(q => q.k === DOG)) { P.x = loseX * 1.05; P.z = 2.5; } else { const n = st.g.length - 2, m = Math.ceil(n / 2), r = row < m ? 0 : 1, j = r ? row - m : row; row++; P.x = (j - ((r ? n - m : m) - 1) / 2) * Math.min(1.45, 15 / m) + (r ? 0.35 : 0); P.z = -2.9 - r * 1.5; P.y = 0.05 + STEP * (r + 1 + (deep ? 1 : 0)) + Math.abs(Math.sin(t * 4)) * 0.1; } if (k !== DOG) { { const e = k === SUMO ? 0.72 : 0.44; set(HL, e, 0.05 + bz * 0.9, 0.05); set(HR, -e, 0.05 + bz * 0.9, 0.05); } P.open = bz > 0.5 ? 1 : 0; } hi = held = pull = false;
          }
          if (k === DOG) {
            P.hr = Math.sin(t * 1.3) * 0.12; if (res) { P.hx = 0.25; pup(o, 0.05, 0, clock * 8); return; } const no = o.no > 0; if (no) { P.hy = Math.sin(clock * 24) * 0.6; } else if (hi) P.hx = -0.35; else P.hy *= sp > 0.5 ? 0.3 : 1; if (held) P.hx = Math.sin(clock * 14) * 0.12; let y = 0.05 + (hi ? Math.abs(Math.sin(o.hi * 8)) * 0.75 : held ? Math.abs(Math.sin(gs.ph * 0.7)) * 0.28 : 0); if (pull) { y = 0.75; P.roll = Math.sin(clock * 20) * 0.3; } P.lean = held ? -0.08 : 0;
            if (held) { const j = o.by; WL.set(st.x[j] + Math.sin(st.h[j]) * 0.6, 1.0, st.z[j] + Math.cos(st.h[j]) * 0.6); } pup(o, y, U.sat(sp / 2) * (held ? 1.4 : 1) + (pull ? 1.4 : 0), clock * (hi || held ? 26 : 10), held ? WL : null);
            if (pull) { const T0 = st.tugs.find(T => T.g === i); if (T0) for (const e of [-1, 1]) { a1.set(o.x, 1.7, o.z); b1.set(o.x + e * 1.12, 1.5, o.z + 0.05); rod(a1, b1, 0.05, RED); } } if (no) glyph(CROSS, P.x, 2.7, P.z, 1.15, Math.sin(clock * 20) * 0.1); if (hi) glyph(BANG, P.x, 2.6 + Math.abs(Math.sin(o.hi * 8)) * 0.5, P.z, 1.2); return;
          }
          if (!res) {
            const run = U.sat(sp / 2.2); P.la = run * (k === GRAN ? 0.55 : 1.15); if (sp > 0.4) { P.lean = 0.12 * run; const f = Math.sin(gs.ph) * 0.25 * run; set(HL, 0.3, 0.14, 0.12 - f); set(HR, -0.3, 0.14, 0.12 + f); if (o.s === HOME) { P.lean = 0.25; P.hy = 0; } }
            if (k === FAN && !hi) set(HR, -0.4, 0.5, 0.24); if (k === BAL && !hi) set(HR, -0.3, 0.62, 0.12); if (k === CAM && !hi) { set(HL, 0.2, 0.42, 0.42); set(HR, -0.2, 0.42, 0.42); } if (k === GRAN) { P.lean += 0.42; if (!hi && !held) set(HR, -0.26, 0.16, 0.36); }
            if (k === BOSS && o.s === FREE) { if (st.boss) { const f = Math.sin(clock * 11); set(HL, 0.55 + f * 0.12, 0.85, 0.15); set(HR, -0.55 + f * 0.12, 0.85, 0.15); P.y += Math.abs(f) * 0.14; P.open = 1; } else { set(HL, 0.28, 0.1, 0.12); set(HR, -0.22 + Math.sin(t * 3) * 0.06, 0.36, 0.42); } } // 校長：平常在台上比手畫腳講話，事件來了就揮手
            if (k === SUMO && o.s === FREE && !hi && !(o.no > 0)) { const f = Math.sin(t * 0.9); if (f > 0.4) { P.roll = 0.22; P.leg = 0; set(HL, 0.45, -0.1, 0.25); set(HR, -0.45, -0.1, 0.25); } } /* 四股：偶爾歪一邊抬腳 */
            if (hi) { const f = Math.abs(Math.sin(o.hi * 8)); P.y += f * 0.75; set(HL, 0.4, 0.95, 0.1); set(HR, -0.4, 0.95, 0.1); P.open = 1; P.hy = 0; P.la = 0.5; }
            if (o.s === YAY) { const f = Math.abs(Math.sin(o.t * 9)); P.y += f * 0.35; set(HL, 0.38, 0.9, 0.1); set(HR, -0.38, 0.9, 0.1); P.open = 1; P.hy = 0; P.la = 0; }
            if (held && k === SUMO) { const j = o.by, sd = side[j] > 0 ? 1 : -1; P.y += Math.abs(Math.sin(gs.ph * 0.5)) * 0.14; P.roll = Math.sin(gs.ph * 0.5) * 0.09; P.lean = 0.1; P.hy = 0; set(sd > 0 ? HL : HR, sd * 0.66, -0.06, 0.3); set(sd > 0 ? HR : HL, -sd * 0.56, 0.24, 0.3); }
            else if (held) { // 跟在後面：一隻手被拉得直直的、小跳步
              const j = o.by, y = A[j].g.position.y; P.hy = 0; if (k !== GRAN) P.y += Math.abs(Math.sin(gs.ph * 0.6)) * 0.24; const s0 = k === FAN || k === BAL || k === BOSS || k === CAM ? 1 : -1, W = s0 > 0 ? WL : WR; W.set(U.lerp(st.x[j], o.x, 0.5), 1.02 + y * 0.5, U.lerp(st.z[j], o.z, 0.5)); if (s0 > 0) P.wl = true; else P.wr = true; P.lean += 0.1;
              if (k === BOSS) { P.open = wigU < 0.9 ? 1 : 0; if (wigU < 0.75) set(HR, -0.45, 0.95, 0.1); else set(HR, -0.1, 1.06, 0.06); } if (k === CAM) set(HR, -0.12, 0.42, 0.42);
            }
            if (pull) { P.big = k === SUMO ? 1 : 1.14; P.y += 0.68 + Math.sin(clock * 26) * 0.05; P.roll = Math.sin(clock * 19) * 0.16; P.lean = 0; P.feet = 1; P.leg = clock * 17; P.la = 0.7; P.open = 1; P.hy = Math.sin(clock * 21) * 0.35; WL.set(o.x + 1.12, 1.5, o.z + 0.05); WR.set(o.x - 1.12, 1.5, o.z + 0.05); P.wl = P.wr = true; if (dt && Math.random() < dt * 34) { const a = Math.random() * TAU, q = V.w(o.x + Math.cos(a) * 1.5, 0.1, o.z + Math.sin(a) * 1, w); V.fx.dust(q.x, 0.25, q.z, 1, { v: 1.2, s: 0.26 }); } }
            if (o.no > 0 && !pull && !held) { const u = U.sat((1.1 - o.no) / 0.12) * U.sat(o.no / 0.15); P.hy = Math.sin(clock * 22) * 0.5; set(HL, U.lerp(0.3, -0.34, u), U.lerp(0.1, k === SUMO ? 1.3 : 1.02, u), 0.46); set(HR, U.lerp(-0.3, 0.34, u), U.lerp(0.1, k === SUMO ? 1.3 : 1.02, u), 0.46); P.lean = Math.min(P.lean, 0.1) - 0.08; }
          }
          guest(o, gs);
          // 手上的東西
          const hx = HM.elements[12], hy = HM.elements[13], hz = HM.elements[14];
          if (k === FAN) { const f = res || hi ? 0 : Math.sin(t * 9) * 0.35; a1.set(gs.rx, gs.ry, gs.rz); b1.set(gs.rx + Math.sin(f) * 0.3, gs.ry + 0.55, gs.rz + 0.05); rod(a1, b1, 0.04, '#d9b27c'); Q3.setFromEuler(E.set(-0.35, f * 0.7, -f)); putM(fanM, M.compose(v.set(gs.rx + Math.sin(f) * 0.42, gs.ry + 0.72, gs.rz + 0.08), Q3, S.setScalar(1.3))); }
          else if (k === CAM && !hi && !pull && o.s !== YAY && !res) { rot(TM, M, 0, 0.45, 0.47, 0, 0, 0); m1.copy(M); putM(camG, m1); const fl = clock - gs.fl, idle = o.s === FREE ? (t % 5) / 0.16 : 9; if ((fl >= 0 && fl < 0.2) || idle < 1) { const u = fl < 0.2 && fl >= 0 ? fl / 0.2 : idle, q = loc(TM, 0.17, 0.6, 0.62, a1); Q3.identity(); putM(flash, M.compose(q, Q3, S.setScalar((fl < 0.2 && fl >= 0 ? 1.7 : 0.7) * Math.sin(u * Math.PI)))); } }
          else if (k === BAL) { const d = Math.min(0.05, dt), tx = gs.rx - Math.sin(P.h) * Math.min(1.3, sp * 0.24), tz = gs.rz - Math.cos(P.h) * Math.min(1.3, sp * 0.24), ty = gs.ry + 1.5 - Math.min(0.6, sp * 0.1) + Math.sin(t * 2) * 0.08, e = dt > 0.5 || (res && !gs.res) ? 1 : 1 - Math.exp(-d * 6); gs.res = res; gs.bx += (tx - gs.bx) * e; gs.by += (ty - gs.by) * e; gs.bz += (tz - gs.bz) * e; Q3.setFromEuler(E.set((gs.bz - gs.rz) * 0.4, 0, -(gs.bx - gs.rx) * 0.4)); putM(bal, M.compose(v.set(gs.bx, gs.by, gs.bz), Q3, S.setScalar(1.12))); a1.set(gs.rx, gs.ry, gs.rz); b1.set(gs.bx, gs.by - 0.6, gs.bz); rod(a1, b1, 0.018, '#ffffff'); }
          else if (k === GRAN) { const up0 = hi || pull || o.s === YAY || res; a1.set(gs.rx, gs.ry, gs.rz); if (held) { a1.set(gs.lx, gs.ly, gs.lz); } b1.copy(a1); if (up0) b1.y += 0.75; else { b1.y = 0.06; b1.x += Math.sin(P.h) * 0.12; b1.z += Math.cos(P.h) * 0.12; } rod(a1, b1, 0.045, '#8a5a34'); }
          else if (k === BOSS) { // 假髮：被牽起來的那一刻飛上天，轉兩圈，歪歪地掉回頭上
            const f = wigU >= 0 ? U.sat(wigU / 0.85) : 1, fly = wigU >= 0 && f < 1, tilt = wigU >= 0 || o.s === YAY || o.s === HOME || pull || res ? 0.42 : 0.06; if (fly) { Q3.setFromEuler(E.set(f * TAU, f * 9, f * TAU)); putM(wig, M.compose(v.set(hx + Math.sin(f * Math.PI) * 0.35, hy + 0.55 + Math.sin(f * Math.PI) * 2.1, hz), Q3, S.setScalar(s * 1.05))); } else { rot(HM, M, tilt > 0.1 ? 0.06 : 0, 0.32, -0.01, 0.05, tilt > 0.1 ? 0.7 : 0, -tilt); m1.copy(M); putM(wig, m1); }
            if (live && st.boss) { const y = hy + 1.7 + Math.abs(Math.sin(clock * 6)) * 0.25; if (o.s === FREE) { glyph(PLATE, hx, y, hz, 1.5, 0, YEL); glyph(BOSS, hx, y, hz, 1.28); } Q.identity(); for (let q = 0; q < 2; q++) put(glow, o.x, 0.06, o.z, 1.1 + ((clock * 0.9 + q * 0.5) % 1) * 1.5, YEL); }
          }
          if (o.no > 0 && !res) glyph(CROSS, hx, hy + 1.75, hz, 1.45 * U.back(U.sat((1.1 - o.no) / 0.15)), Math.sin(clock * 20) * 0.1); if (hi) glyph(BANG, hx, hy + 1.6, hz, 1.25); if (o.love && live) glyph(HEART, hx + Math.sin(clock * 5) * 0.2, hy + 1.2 + ((clock * 1.3 + 0.4) % 1) * 0.8, hz, 0.75, Math.sin(clock * 6) * 0.2);
        });
        if (live) for (const T of st.tugs) glyph(FIGHT, T.x, 4.75 + Math.abs(Math.sin(clock * 9)) * 0.25, T.z, 1.9 * U.back(U.sat(T.t / 0.18)), Math.sin(clock * 15) * 0.12); // 搶人的大字
        // 終點帶：有人經過的地方被壓低
        tape.forEach((r, t) => { const Y = tapeY[t], X = (t ? 1 : -1) * GOAL, z0 = AZ, z1 = HD + 0.4; for (let i = 0; i <= 44; i++) { const z = U.lerp(z0, z1, i / 44); let y = 1.12 - Math.sin((i / 44) * Math.PI) * 0.12; if (!res) for (const p of ps) { const dx = st.x[p.i] - X, dz = st.z[p.i] - z; if (Math.abs(dx) < 1.6 && Math.abs(dz) < 2.2) y -= 1.05 * Math.exp(-dx * dx * 1.1 - dz * dz * 0.9); } Y[i] = U.damp(Y[i], Math.max(0.07, y), 14, dt); } r.set((u, o, i) => { const j = Math.round(u * 44); o.set(X, Y[j] + Math.sin(clock * 3 + j * 0.5) * 0.02, U.lerp(z0, z1, u)); }); r.mesh.visible = !res; });
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } V.world.excite = rest ? 0.15 : res ? 0.9 : cheer > 0 ? 1 : game.final() ? 0.85 : 0.45;
      },
      cam(st, mode) {
        if (mode === 'result') { const m = Math.max(team[0].length, team[1].length), d = m > 3 ? 16.5 : 13; V.lens(d, 16, 0.12); return V.shot([0, 5.4, 1.5 + d], [0, m > 3 ? 2.35 : 1.95, 0.2], 38); }
        const half = HW + 0.3 + HD * 0.31, d = half / 0.5436 + 2.2; V.lens(d, 34, 0.04); return { ...V.shot([0, d * Math.sin(TILT), -0.3 + d * Math.cos(TILT)], [0, 0.4, -0.3], 34), k: 6 };
      },
      names: true, nameUp: p => (res ? (won < 0 || won === p.team ? 0.5 : 0) : 0), end() { for (const j of junk) j.dispose(); },
    };
  },
};
