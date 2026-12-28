// 飛鏢：歐洲酒吧的國民運動，搬到塞滿奇裝異服觀眾的大舞台。全隊對著同一塊鏢盤丟，把隊伍的分數從 301 往下扣，要「剛好」扣到 0 才贏這一局。
// 街機邏輯：只有「拉」一個動作，準星畫在哪就射在哪；前面人多好辦事，剩個位數的時候大家同時出手就會一直爆（扣超過不算、本人罰站 2.5 秒）；
// 會騙人的是自己：上一秒還差 8 分，你放手的那一刻隊友先丟中 5，你這一鏢就爆了。拉太滿會打到數字圈的鐵絲彈出去，釘在唱分員的帽子上。
// 座標：鏢盤是直立的平面，(u, v) 是「離盤心多遠」，單位是計分區半徑，u 往右、v 往上。規則、準星、鏢、貼圖都用這一套。
const SECS = 62, PMIN = 0.15, SPAN = 2.2, WOB = 0.05, WT = 1.1, ERR = 0.02;                 /* 總秒數；力道太小不算；力道 0～1 對應準星走多遠；手抖的半徑、週期；出手誤差 */
const FLY = 0.35, RELOAD = 1.6, BUSTT = 2.5, WINT = 1.8, LOW = 60, KEEP = 12;                /* 鏢飛多久；出手間隔；爆掉罰站；贏一局慶祝多久；剩幾分算快結束；盤上最多留幾支鏢 */
const START = [101, 101, 201, 301, 301, 501, 501, 701, 701];                                /* 每隊幾個人，從幾分開始扣 */
const NUMS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];         /* 從正上方開始順時針 */
const RB = 0.037, RO = 0.094, RT0 = 0.582, RT1 = 0.629, RD0 = 0.953, RN = 1.33;              /* 紅心、外牛眼、三倍環內外緣、雙倍環內緣（外緣＝1）、數字圈外緣 */
const RAD = Math.PI / 180, TAU = Math.PI * 2;
// 算分：落點 (u, v) → { v 分數, n 哪一格, m 幾倍（0 沒分）, k 第幾格（從正上方順時針；牛眼是 -1）, s 判定字 }
export const hit = (u, v) => {
  const r = Math.hypot(u, v), a = ((Math.atan2(u, v) / RAD) + 369) % 360, k = Math.floor(a / 18) % 20, n = NUMS[k];
  if (r <= RB) return { v: 50, n: 25, m: 2, k: -1, s: '50' }; if (r <= RO) return { v: 25, n: 25, m: 1, k: -1, s: '25' }; if (r > 1) return { v: 0, n: 0, m: 0, k, s: '' };
  const m = r >= RT0 && r <= RT1 ? 3 : r >= RD0 ? 2 : 1; return { v: n * m, n, m, k, s: (m === 3 ? 'T' : m === 2 ? 'D' : '') + n };
};
export const outs = rem => ({ s: rem >= 1 && rem <= 20 ? NUMS.indexOf(rem) : -1, d: rem % 2 === 0 && rem >= 2 && rem <= 40 ? NUMS.indexOf(rem / 2) : -1, t: rem % 3 === 0 && rem >= 3 && rem <= 60 ? NUMS.indexOf(rem / 3) : -1, b: rem === 50 ? 2 : rem === 25 ? 1 : 0 }); // 一鏢就能結束的格子（第幾格，-1 沒有）
const canOut = o => o.s >= 0 || o.d >= 0 || o.t >= 0 || o.b > 0;
export default {
  id: 'darts', name: '飛鏢', tag: '剛好歸零才贏', mode: 'pull', even: true, late: true, secs: SECS, time: 'dusk', at: '20:50', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false,
  how: '往後拉瞄準、放開射出。分數要剛好扣到零',
  awards: [['結鏢王', 'dtOut', 1, n => `打出 ${n} 次剛好歸零`], ['爆破王', 'dtBust', 3, n => `爆掉 ${n} 次`], ['三倍獎', 'dtTri', 3, n => `射中三倍環 ${n} 次`], ['紅心獎', 'dtBull', 1, n => `射中紅心 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, n = team.map(t => Math.max(1, t.length)), KN = Math.max(n[0], n[1]), Z = (v = 0) => ps.map(() => v), S0 = n.map(k => Math.round((START[Math.min(8, KN)] * k) / KN)); // 人數不同（正常不會，even 會補滿）：人少的那隊照比例從比較少的分數開始
    // 選手：cd 還要幾秒才能再射、bu 爆掉還要罰站幾秒、sw 出手後幾秒、q 先記下來的那一發 [x, y]、ph 手抖的相位、on 正在瞄、ax/ay 準星在哪、sc 扣掉幾分、k 射了幾鏢、md 上一鏢的結果（1 得分 2 漂亮 3 爆 4 脫靶 5 歸零）、mt 那是幾秒前
    // 隊伍：legs 贏幾局、rem 還剩幾分、low 剩不到 60、run 連續幾支三倍 20、gi/gt 最近是誰爆的、幾秒前、fp 唱分員還要扶額幾秒；won 這一局誰贏了（-1 還在打）、wi 誰打的、wt 贏了幾秒；d 兩塊盤上的鏢；f 飛在空中的鏢；ev 給畫面放特效的事件
    const st = { t: 0, end: 0, no: 1, legs: [0, 0], s0: S0, rem: [...S0], low: [0, 0], run: [0, 0], gi: [-1, -1], gt: [99, 99], fp: [0, 0], won: -1, wi: -1, wt: 0, cd: Z(0.3), bu: Z(), sw: Z(9), q: ps.map(() => null), ph: ps.map(() => rng() * TAU), on: Z(), ax: Z(), ay: Z(), sc: Z(), k: Z(), md: Z(), mt: Z(9), d: [[], []], f: [], ev: [] };
    const log = { legs: [], bust: 0, b0: 0, t0: 0, miss: 0, m180: 0, shot: 0 }; let fid = 0, eid = 0, sThud = 0, sBad = -9; // log：平衡測試用，畫面不讀
    const ev = (k, t, i = -1, u = 0, v = 0, o = 0) => { st.ev.push({ id: ++eid, k, t, i, u, v, o }); if (st.ev.length > 50) st.ev.shift(); };

    // 瞄準：(x, y) 是「方向 × 力道」。沿著拉的那條線，力道 0.5 在盤心，再長往前、短了在這一邊。準星、真人、電腦都走這一支
    const aim = (x, y) => { const p = Math.hypot(x, y) || 1e-6, r = SPAN * p - SPAN / 2; return [(x / p) * r, (y / p) * r]; };
    const wob = i => { const a = st.ph[i] + (st.t / WT) * TAU; return [Math.cos(a) * WOB, Math.sin(a) * WOB]; };
    const cross = (i, x, y) => { const [u, v] = aim(x, y), w = wob(i); return [u + w[0], v + w[1]]; };
    const shoot = (i, x, y) => { const [u, v] = cross(i, x, y), a = rng() * TAU, r = ERR * Math.sqrt(rng()); st.f.push({ id: ++fid, i, t: 0, u: u + Math.cos(a) * r, v: v + Math.sin(a) * r }); st.cd[i] = RELOAD; st.sw[i] = 0; st.q[i] = null; st.k[i]++; log.shot++; env.sfx('throw'); };
    const stick = (t, f) => { st.d[t].push({ id: f.id, i: f.i, u: f.u, v: f.v }); if (st.d[t].length > KEEP) st.d[t].shift(); };
    const land = f => {
      const i = f.i, p = ps[i], t = p.team; if (st.t - sThud > 0.07) { sThud = st.t; env.sfx('thud'); }
      if (st.won >= 0) { stick(t, f); return; } // 這一局已經分出勝負：鏢留在盤上，不算分
      const h = hit(f.u, f.v); st.mt[i] = 0; st.run[t] = h.n === 20 && h.m === 3 ? st.run[t] + 1 : 0;
      if (!h.m) { const r = rng(), o = r < 0.45 ? 1 : r < 0.8 ? 2 : 0; st.md[i] = 4; log.miss++; if (!o) stick(t, f); else env.sfx('ting'); ev('miss', t, i, f.u, f.v, o); env.pop(p, '脫靶', 'bad'); env.fx(p, 'bad', '脫靶'); return; } // 打到數字圈：1 彈去唱分員的帽子、2 彈去射破氣球、0 釘在數字圈上
      if (h.v > st.rem[t]) { // 爆了：這一鏢不算
        st.md[i] = 3; st.bu[i] = BUSTT; st.cd[i] = BUSTT; st.q[i] = null; log.bust++; if (st.gt[t] < 3.5) st.fp[t] = 2; st.gi[t] = i; st.gt[t] = 0; st.run[t] = 0; if (st.t - sBad > 0.15) { sBad = st.t; env.sfx('bad'); } env.note(p, 'dtBust'); env.pop(p, '爆！', 'big'); env.fx(p, 'bad', '爆！'); ev('bust', t, i, f.u, f.v, h.v); env.pads(); return;
      }
      stick(t, f); st.rem[t] -= h.v; st.sc[i] += h.v; const nice = h.m === 3 || h.n === 25; st.md[i] = nice ? 2 : 1; if (h.m === 3) env.note(p, 'dtTri'); if (h.v === 50) env.note(p, 'dtBull');
      ev('hit', t, i, f.u, f.v, h.v); if (st.run[t] >= 3) { st.run[t] = 0; log.m180++; env.note(p, 'dt180'); env.sfx('cheer'); env.sfx('fanfare'); env.pop(p, '180！', 'big'); ev('180', t, i); }
      if (st.rem[t] === 0) { // 剛好歸零
        st.legs[t]++; st.won = t; st.wi = i; st.wt = 0; st.md[i] = 5; st.q.fill(null); log.legs.push({ len: st.t - log.t0, bust: log.bust - log.b0, t }); env.note(p, 'dtOut'); env.sfx('cheer'); env.sfx('win'); env.pop(p, '歸零！', 'big'); env.fx(p, 'good', '歸零！'); ev('win', t, i, f.u, f.v); env.pads(); return;
      }
      if (nice) env.sfx('ding'); env.pop(p, h.s, nice ? 'good' : ''); env.fx(p, 'good', h.s); if (!st.low[t] && st.rem[t] <= LOW) { st.low[t] = 1; env.pads(); }
    };
    const fresh = () => { st.no++; st.won = -1; st.wt = 0; st.rem = [...S0]; st.low = [0, 0]; st.run = [0, 0]; st.fp = [0, 0]; st.gt = [99, 99]; st.d = [[], []]; st.cd.fill(0.3); st.bu.fill(0); log.t0 = st.t; log.b0 = log.bust; env.sfx('bell'); ev('new', 0); env.pads(); };

    // 電腦選手：s 技術值；e 落點誤差；w 快歸零時「先不丟」的機率（隊上沒有別人就幾乎不等）
    const bt = ps.map(p => { const s = rng(); return { s, e: K.lerp(0.155, 0.05, s), w: n[p.team] === 1 ? 0.1 : K.lerp(0.4, 0.75, rng()), c: 0.2 + rng() * 1.1, a: 0, a0: 1, x: 0, y: 1, v: 0, g: 0 }; });
    const cell = (num, r) => { const a = NUMS.indexOf(num) * 18 * RAD; return [Math.sin(a) * r, Math.cos(a) * r, num]; }, any = (...l) => l[Math.floor(rng() * l.length)];
    const pick = (rem, s) => {
      if (rem > LOW) return rng() < 0.05 ? [0, 0, 50] : s > 0.4 ? cell(20, 0.605) : cell(any(20, 19), any(0.42, 0.79));
      if (rem === 50 && rng() < 0.5 * s) return [0, 0, 50]; if (rem > 40) return rem % 3 === 0 && rng() < 0.4 * s ? [...cell(rem / 3, 0.605).slice(0, 2), rem] : cell(any(20, 19, 18), 0.79);
      if (rem > 20) return rem % 2 === 0 && rng() < 0.25 + 0.4 * s ? [...cell(rem / 2, 0.976).slice(0, 2), rem] : cell(any(20, 20, 19, 18), 0.79); return cell(rem, rng() < 0.75 ? 0.79 : 0.42);
    };
    return {
      st, log, bt, n, aim, cross, hit, outs, get over() { return false; },
      hud() { const o = { a: Math.min(99, st.legs[0]), b: Math.min(99, st.legs[1]), unit: '局', say: '', tone: '' }; return st.won >= 0 ? { ...o, say: st.won ? '白隊歸零' : '紅隊歸零', tone: st.won ? 'white' : 'red' } : o; },
      pad(p) {
        const o = { mode: 'pull', big: '瞄', tone: 'go' }, i = p.i, t = p.team; if (st.won >= 0) return st.won === t ? { ...o, big: '贏', tone: 'win', hint: '這一局拿下！', off: true } : { ...o, big: '等', tone: '', hint: '對面先歸零了，下一局馬上開始', off: true };
        if (st.end) return { ...o, big: '停', tone: '', hint: '時間到，看最後幾鏢', off: true }; if (st.bu[i] > 0) return { ...o, big: '爆', tone: 'stop', hint: '打超過了，這一鏢不算', off: true };
        return st.low[t] ? { ...o, big: '零', tone: 'next', hint: '快歸零了！看黑板剩幾分，要剛好打到。打超過會爆' } : { ...o, hint: '往後拉，大螢幕上的準星會跟著動。放開就射' };
      },
      input(p, e) {
        const i = p.i, an = p.an; if (e.k !== 'pull' || st.end || st.won >= 0 || st.bu[i] > 0) return; let x = e.x * e.p, y = e.y * e.p;
        if (!p.bot && an.b && Math.hypot(an.x - x, an.y - y) < 0.04) { x = an.x; y = an.y; } // 放開那一下和準星四捨五入的方式不同，以畫面上那個準星為準
        if (Math.hypot(x, y) < PMIN - 1e-6) return; if (st.cd[i] > 0) { st.q[i] = [x, y]; return; } shoot(i, x, y); // 還不能射：先記著，時間到自動射出去
      },
      bot(p, dt) {
        const i = p.i, t = p.team, b = bt[i], an = p.an, off = () => { an.b = an.x = an.y = 0; b.a = 0; }; if (st.end || st.won >= 0 || st.bu[i] > 0) { off(); b.c = 0.1 + rng() * 0.7; return; }
        if (b.a <= 0) {
          an.b = 0; if ((b.c -= dt) > 0 || st.cd[i] > 0.4) return; const rem = st.rem[t]; if (rem <= 40 && rng() < b.w) { b.c = 1; return; } // 快歸零：先不丟，看隊友的
          const lazy = rem <= LOW && rng() < (n[t] === 1 ? 0.26 : 0.04), [u, v, val] = lazy ? cell(20, 0.605) : pick(rem, b.s), e = b.e * (st.run[t] && !lazy ? 0.6 : 1); /* lazy：沒看黑板，還在瞄三倍 20；前一支射中三倍 20 的話會特別專心，看能不能湊 180 */ let du = u + K.gauss(rng) * e, dv = v + K.gauss(rng) * e; const r = Math.hypot(du, dv) || 1e-6; b.x = du / r; b.y = dv / r; b.p = K.clamp((r + SPAN / 2) / SPAN, 0.2, 1); if (rng() < 0.04) b.p = 1; /* 偶爾太興奮，拉到底 */ b.v = val; b.g = rng() * 6; b.a = b.a0 = 0.7 + rng() * 1;
        }
        b.a -= dt; const k = Math.max(0, b.a / b.a0), g = Math.atan2(b.x, b.y) + 0.5 * k * Math.sin(b.g + k * 5), pw = b.p * (1 - 0.55 * k * k); an.b = 1; an.x = Math.sin(g) * pw; an.y = Math.cos(g) * pw; if (b.a > 0) return;
        off(); b.c = 0.2 + rng() * 0.7; if (b.v > st.rem[t] && rng() < 0.5) return; // 瞄到一半分數變了：一半的人來得及收手，另一半就爆給大家看
        this.input(p, { k: 'pull', x: b.x, y: b.y, p: b.p });
      },
      update(dt) {
        st.t += dt; if (!st.end && st.t >= SECS - 1e-6) { st.end = 1; st.q.fill(null); env.pads(); }
        for (const t of [0, 1]) { st.gt[t] += dt; st.fp[t] = Math.max(0, st.fp[t] - dt); }
        for (const p of ps) {
          const i = p.i, an = p.an; st.sw[i] += dt; st.mt[i] += dt; st.cd[i] = Math.max(0, st.cd[i] - dt); if (st.bu[i] > 0) { st.bu[i] = Math.max(0, st.bu[i] - dt); if (st.bu[i] <= 0) env.pads(); }
          const free = !st.end && st.won < 0 && st.bu[i] <= 0, q = st.q[i]; if (q && free && st.cd[i] <= 0) shoot(i, q[0], q[1]);
          const live = an.b & 1 && Math.hypot(an.x, an.y) >= PMIN - 0.005, s = live ? an : st.q[i] ? { x: st.q[i][0], y: st.q[i][1] } : null; st.on[i] = free && s ? (live ? 1 : 2) : 0; if (st.on[i]) [st.ax[i], st.ay[i]] = cross(i, s.x, s.y); // on：1 正在瞄、2 已經放手等裝填
        }
        const L = []; for (const f of st.f) { f.t += dt; if (f.t >= FLY) L.push(f); } if (L.length) { st.f = st.f.filter(f => f.t < FLY); for (let k = L.length - 1; k > 0; k--) { const j = Math.floor(rng() * (k + 1)); [L[k], L[j]] = [L[j], L[k]]; } L.forEach(land); } // 同一格到的：抽籤決定先後
        if (st.won >= 0) { st.wt += dt; if (st.wt >= WINT && !st.end) fresh(); }
      },
      // 分數＝贏的局數。局數一樣就比這一局還剩幾分，少的贏（0 比 0 也比，不然打得慢的兩隊永遠平手）；剩的也一樣才是平手
      score() { const l = st.legs, r = st.rem.map((v, t) => v / S0[t]), tb = l[0] === l[1] && Math.abs(r[0] - r[1]) > 1e-9; return { team: l.map((v, t) => v - r[t] * 0.01), show: l.map(v => String(Math.min(99, v))), unit: tb ? '同局數，比誰剩得少' : '局', eps: tb || l[0] !== l[1] ? 1e-9 : 1e-6, stat: new Map(ps.map((p, i) => [p, st.sc[i]])), statUnit: '分', statName: '打下' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, { aim } = game, N = ps.length, KN = Math.max(team[0].length, team[1].length, 1), HP = Math.PI / 2, junk = [], keep = m => (junk.push(m), m), F = V.FACE;
    const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), FWD = new T.Vector3(0, 0, 1);
    const RED = '#e2362a', BLUE = '#2456a6', TC = ['#ff3b2a', '#f4f8ff'], TB = [RED, '#2f6fd8'], GOLD = '#ffd23f', NUM = '"YDH Num", Anton, Impact, sans-serif';
    const R = 2.12, ZB = -4, D = 28, YC = 3.4, HALF = 5.55, FOV = (Math.atan(HALF / D) * 360) / Math.PI, BX = [-3.34, 3.34], BY = YC + 1.22, CX = [-7.98, 7.98], CS = KN <= 1 ? 1.32 : KN <= 4 ? 1.2 : 1.08; // R 計分區半徑；ZB 鏢盤的平面；D 鏡頭多遠；YC 鏡頭高度；BX、BY 盤心；CX 黑板和唱分員的 x；CS 人放大幾倍
    V.stage.time('dusk', { az: 9, el: 29, sun: '#fff1dc', si: 3.3, top: '#0a0d18', mid: '#10131f', hor: '#1a1d2b', gnd: '#15131a', env: 1.05, fog: '#12141f', fd: 0.001, rim: '#cfe0ff', ri: 0.8, ex: 1.1, glow: [180, -40], cloud: '#10131f' }); // 室內大舞台：燈從觀眾這邊打過去
    const hidden = V.world.g.visible; V.world.g.visible = false; // 這一款在室內：把學校收起來（end() 會放回去）
    const basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, ...o })), toy = o => keep(V.toy({ vertexColors: false, ...o })), ALL = [];
    const inst = (g, m, k, cast = false, ro = 0) => { const e = new T.InstancedMesh(g, m, k); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = false; e.count = 0; e.renderOrder = ro; e.setColorAt(0, C.set('#ffffff')); V.add(e); ALL.push(e); return e; };
    const put = (m, x, y, z, s, c, k = 1) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c).multiplyScalar(k)); m.count++; };
    const canvas = (a, b, fn) => { const c = document.createElement('canvas'); c.width = a; c.height = b; const g = c.getContext('2d'), tex = keep(new T.CanvasTexture(c)); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 8; const draw = (...q) => { g.clearRect(0, 0, a, b); g.textAlign = 'center'; g.textBaseline = 'middle'; fn(g, ...q); tex.needsUpdate = true; }; return [tex, draw]; }, still = (a, b, fn) => { const [t, d] = canvas(a, b, fn); d(); return t; };
    const plate = (a, b, tex, o = {}, ro = 0) => { const m = V.mesh(new T.PlaneGeometry(a, b), basic({ map: tex, ...o }), { cast: false }); m.receiveShadow = false; m.renderOrder = ro; return m; };
    const merged = (fn, mat = V.M.matte) => { const k = new V.Kit(3); fn(k); return k.build({ t: mat }).children[0].geometry; };

    // ── 鏢盤：照真的畫。20 在正上方、順時針；黑格配紅環、米白格配綠環 ──
    const PX = 1536, PK = PX / 2 / RN, boardT = still(PX, PX, g => {
      const c = PX / 2, BLK = '#1b191d', CRM = '#f2dfb4', RD = '#e02a1f', GR = '#12934a'; g.fillStyle = '#0d0c0f'; g.beginPath(); g.arc(c, c, c, 0, TAU); g.fill();
      for (let i = 0; i < 20; i++) { const a = (i * 18 - 99) * RAD, b = a + 18 * RAD, z = (r0, r1, f) => { g.fillStyle = f; g.beginPath(); g.arc(c, c, r1 * PK, a, b); g.arc(c, c, r0 * PK, b, a, true); g.fill(); }, k = i % 2 === 0; z(RO, 1, k ? BLK : CRM); z(RT0, RT1, k ? RD : GR); z(RD0, 1, k ? RD : GR); }
      g.fillStyle = GR; g.beginPath(); g.arc(c, c, RO * PK, 0, TAU); g.fill(); g.fillStyle = RD; g.beginPath(); g.arc(c, c, RB * PK, 0, TAU); g.fill();
      g.strokeStyle = '#d9dde0'; g.lineWidth = 4.5; for (const r of [RB, RO, RT0, RT1, RD0, 1]) { g.beginPath(); g.arc(c, c, r * PK, 0, TAU); g.stroke(); } for (let i = 0; i < 20; i++) { const a = (i * 18 - 99) * RAD; g.beginPath(); g.moveTo(c + Math.cos(a) * RO * PK, c + Math.sin(a) * RO * PK); g.lineTo(c + Math.cos(a) * 1.02 * PK, c + Math.sin(a) * 1.02 * PK); g.stroke(); }
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.font = `400 118px ${NUM}`; NUMS.forEach((n, i) => { const a = i * 18 * RAD; g.fillText(String(n), c + Math.sin(a) * 1.168 * PK, c - Math.cos(a) * 1.168 * PK + 6); });
    });
    const HL = [0, 1].map(() => ({ uP: { value: 0 }, uO: { value: new T.Vector4(-1, -1, -1, 0) }, uH: { value: new T.Vector3(-1, 0, 0) } })), HLF = `varying vec2 q; uniform float uP; uniform vec4 uO; uniform vec3 uH;
      void main(){ float r = length(q); if (r > 1.) discard; float a = mod(degrees(atan(q.x, q.y)) + 369., 360.) / 18., k = floor(a), e = min(fract(a), 1. - fract(a)) * .314 * r;
        float ring = r <= ${RB} ? 5. : r <= ${RO} ? 4. : r >= ${RT0} && r <= ${RT1} ? 3. : r >= ${RD0} ? 2. : 1.; float on = 0.;
        if (ring == 1. && abs(k - uO.x) < .5) on = 1.; if (ring == 2. && abs(k - uO.y) < .5) on = 1.; if (ring == 3. && abs(k - uO.z) < .5) on = 1.; if (uO.w > 1.5 && ring == 5.) on = 1.; if (uO.w > .5 && uO.w < 1.5 && ring == 4.) on = 1.;
        float edge = ring < 4. ? smoothstep(.022, .008, e) : 0.; vec4 c = vec4(1., .8, .12, on * (.42 + .4 * uP + .5 * edge)); float h = uH.z * (ring == uH.y && (ring > 3.5 || abs(k - uH.x) < .5) ? 1. : 0.); c = mix(c, vec4(1., 1., .92, .9), h * .85); gl_FragColor = vec4(c.rgb * 1.15, clamp(c.a, 0., .92)); }`;
    const ledM = [0, 1].map(() => basic({ transparent: false, depthWrite: true, toneMapped: false, color: '#ffffff' })), boardM = toy({ map: boardT, roughness: 0.82, key: 'dtboard', rim: 0.15 }), discG = new T.CircleGeometry(RN * R, 96), boards = [0, 1].map(t => {
      const g = new T.Group(); g.position.set(BX[t], BY, ZB); V.add(g); const b = new T.Mesh(discG, boardM); b.receiveShadow = true; g.add(b); const o = new T.Mesh(new T.CircleGeometry(R, 72), keep(new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, toneMapped: false, uniforms: HL[t], vertexShader: `varying vec2 q; void main(){ q = position.xy / ${R.toFixed(3)}; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`, fragmentShader: HLF }))); o.position.z = 0.012; o.renderOrder = 1; g.add(o);
      const led = new T.Mesh(new T.TorusGeometry(1.485 * R, 0.055, 10, 80), ledM[t]); led.position.z = 0.16; g.add(led); return g;
    });
    // ── 不會動的：背板、舞台、護牆圈、桁架、觀眾席的桌子 ──
    const LIP = ZB + 6.2, FL = -1.72;
    V.kit(k => {
      k.add('matte', G.box(70, 40, 0.5, 0.05, 1), mx(0, 8, ZB - 1.4), '#171a28'); for (let i = -9; i <= 9; i++) { k.add('gloss', G.box(1.86, 11.6, 0.2, 0.05, 1), mx(i * 1.94, 5.6, ZB - 1.1), i % 2 ? '#1d2133' : '#232840'); }
      for (const t of [0, 1]) { const c = t ? '#2f6fd8' : RED; k.add('gloss', G.lathe([[RN * R, 0.02], [RN * R + 0.01, 0.17], [RN * R + 0.05, 0.2], [1.45 * R, 0.2], [1.5 * R, 0.14], [1.5 * R, -0.3]], 80).rotateX(HP), mx(BX[t], BY, ZB), c); k.add('matte', G.cyl(1.49 * R, 1.49 * R, 0.6, 64).rotateX(HP), mx(BX[t], BY, ZB - 0.36), '#0e0f16'); }
      k.add('matte', G.box(70, 0.4, LIP - ZB + 1.6, 0.06, 1), mx(0, -0.2, (LIP + ZB - 1.6) / 2), '#3a4160'); k.add('gloss', G.box(70, 0.1, 0.16, 0.03, 1), mx(0, -0.02, LIP), '#c9d2ea'); k.add('matte', G.box(70, 2.4, 0.2, 0.04, 1), mx(0, FL + 0.9, LIP - 0.12), '#171a28');
      for (const t of [0, 1]) { k.add('paint', new T.PlaneGeometry(5.7, 0.13).rotateX(-HP), mx(BX[t], 0.02, ZB + 2.45), '#ffffff'); k.add('paint', new T.PlaneGeometry(5.7, 3.3).rotateX(-HP), mx(BX[t], 0.012, ZB + 4.2), t ? '#2f63b8' : '#c23027'); } // 投擲線和兩隊的地毯
      for (const s of [-1, 1]) for (let i = 0; i < 12; i++) k.add('glow', G.ball(0.075, 8, 6), mx(s * 9.72, 0.6 + i * 0.82, ZB - 0.85), '#ffe2a8'); // 兩側的燈泡條
      for (const x of [-6.62, 6.62]) k.add('glow', G.box(0.09, 11, 0.06, 0.02, 1), mx(x, 5.6, ZB - 0.95), '#8fc4ff');
      k.add('matte', G.box(70, 0.3, 14, 0.05, 1), mx(0, FL - 0.15, LIP + 6.8), '#20222e');
    });
    const beamT = still(64, 256, g => { const q = g.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, 'rgba(255,255,255,.85)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.filter = 'blur(5px)'; g.beginPath(); g.moveTo(29, 0); g.lineTo(35, 0); g.lineTo(52, 256); g.lineTo(12, 256); g.fill(); g.filter = 'none'; }), beams = [-9.3, -6.6, 6.6, 9.3].map((x, i) => { const m = plate(3.4, 12, beamT, { blending: T.AdditiveBlending, opacity: 0.2, color: i % 3 ? '#ffd9a0' : '#7fb4ff' }, -1); m.geometry.translate(0, -6, 0); m.position.set(x, 10.4, ZB - 0.8); return m; }); // 舞台燈的光束
    const stand = (k, x) => { k.add('gloss', G.box(1.35, 1.1, 0.7, 0.1), mx(x, 0.55, ZB + 2.25), '#2b3352'); k.add('gloss', G.box(1.55, 0.12, 0.85, 0.05), mx(x, 1.14, ZB + 2.25), '#d9b27c'); k.add('gloss', G.box(0.95, 0.16, 0.06, 0.03), mx(x, 0.55, ZB + 2.62), GOLD); }, podium = V.kit(k => { stand(k, CX[0]); stand(k, CX[1]); }); // 唱分員的小講台

    // ── 黑板 ──
    const CW = 2.42, CHH = 2.86, CY = BY + 1.62, chalk = [0, 1].map(t => canvas(484, 572, (g, rem, old, sub, bust, won) => {
      g.fillStyle = '#1d5040'; g.fillRect(0, 0, 484, 572); g.globalAlpha = 0.07; g.strokeStyle = '#ffffff'; g.lineWidth = 26; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-20, 90 + i * 110); g.quadraticCurveTo(240, 30 + i * 118, 520, 110 + i * 104); g.stroke(); } g.globalAlpha = 1; g.fillStyle = '#f6f7ee'; g.strokeStyle = '#f6f7ee';
      if (won) { g.font = `400 176px ${NUM}`; g.fillStyle = '#ffe17a'; g.fillText('GAME', 242, 190); g.fillText('SHOT!', 242, 384); return; }
      g.font = `400 66px ${NUM}`; g.globalAlpha = 0.72; g.lineWidth = 7; old.forEach((o, i) => { const x = 242 + (i - (old.length - 1) / 2) * 138; g.fillText(String(o), x, 66); g.beginPath(); g.moveTo(x - 56, 82); g.lineTo(x + 56, 46); g.stroke(); }); g.globalAlpha = 1; // 前面的分數劃掉，跟真的黑板一樣
      g.fillStyle = bust ? '#ff8f7d' : sub ? '#ffe17a' : '#f6f7ee'; g.font = `400 292px ${NUM}`; g.fillText(String(rem), 242, 292, 440); if (sub) { g.font = `400 84px ${NUM}`; g.fillText('CHECKOUT', 242, 502, 440); } else { g.lineWidth = 6; g.globalAlpha = 0.6; g.beginPath(); g.moveTo(70, 486); g.lineTo(414, 480); g.stroke(); g.globalAlpha = 1; }
    })), cg = [0, 1].map(t => { const g = V.kit(k => { for (const s of [-1, 1]) { k.add('gloss', G.box(CW + 0.34, 0.17, 0.2, 0.06), mx(0, s * (CHH / 2 + 0.06), 0), '#c98f52'); k.add('gloss', G.box(0.17, CHH + 0.3, 0.2, 0.06), mx(s * (CW / 2 + 0.06), 0, 0), '#c98f52'); } k.add('gloss', G.box(CW * 0.7, 0.07, 0.24, 0.03), mx(0, -CHH / 2 - 0.12, 0.14), '#e0ab6c'); k.add('gloss', G.cyl(0.035, 0.035, 0.3, 8), mx(-0.3, -CHH / 2 - 0.05, 0.18, 0, 0, HP), '#ffffff'); k.add('matte', G.box(0.34, 0.12, 0.14, 0.03), mx(0.35, -CHH / 2 - 0.02, 0.18), t ? '#2f6fd8' : RED); }); const p = plate(CW, CHH, chalk[t][0], { transparent: false, depthWrite: true, toneMapped: false }); p.position.z = 0.04; g.add(p); g.position.set(CX[t], CY, ZB); return g; }), key = ['', ''], old = [[], []], last = [0, 0];
    const easel = V.kit(k => { for (const s of [-1, 1]) k.add('gloss', G.cap(0.06, 3.2, 4, 8), mx(s * 0.85, 1.4, -0.12, 0, 0, s * -0.12), '#c98f52'); }); easel.visible = false;

    // ── 大字：180!、BUST!、GAME SHOT!、判定字 ──
    const burst = (g, a, b, n, c, e) => { const p = r => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const h = (i / n) * Math.PI, q = i % 2 ? r * 0.8 : r; g.lineTo(a / 2 + Math.cos(h) * q * a / 2, b / 2 + Math.sin(h) * q * b / 2); } g.closePath(); g.fill(); }; g.fillStyle = e; p(1); g.fillStyle = c; p(0.93); }, word = (g, s, x, y, px, f, e, k = 0.12) => { g.font = `400 ${px}px ${NUM}`; g.lineJoin = 'round'; g.lineWidth = px * k * 2; g.strokeStyle = e; g.strokeText(s, x, y); g.fillStyle = f; g.fillText(s, x, y); };
    const big = plate(11.4, 5.7, still(1024, 512, g => { burst(g, 1024, 512, 22, '#e2261a', '#ffffff'); word(g, '180!', 512, 268, 350, '#ffe14a', '#5a0d08', 0.05); }), { depthTest: false, toneMapped: false }, 30), shotP = plate(6.6, 1.65, still(1024, 256, g => word(g, 'GAME SHOT!', 512, 134, 196, '#ffe14a', '#7a1009')), { depthTest: false, toneMapped: false }, 29), bustT = still(512, 300, g => { burst(g, 512, 300, 16, '#ffd23f', '#1b191d'); word(g, 'BUST!', 256, 160, 150, '#e2261a', '#ffffff', 0.05); }), bustP = [0, 1].map(() => plate(3.2, 1.9, bustT, { depthTest: false, toneMapped: false }, 28)); big.visible = shotP.visible = false; let bigT = 9, shotT = 9, shotX = 0; const bustA = [9, 9];
    const TAGS = Array.from({ length: 8 }, () => { const [tex, draw] = canvas(192, 96, (g, s, t) => word(g, s, 96, 50, 76, t ? '#ffffff' : '#ff5140', t ? '#1d4fae' : '#ffffff', 0.09)), m = plate(1.3, 0.65, tex, { depthTest: false, toneMapped: false }, 21); m.visible = false; return { m, draw, t: 9, x: 0, y: 0 }; }); let ti = 0;
    const tagAt = (s, t, x, y) => { for (const o of TAGS) if (o.t < 0.6 && Math.abs(o.x - x) < 0.95 && Math.abs(o.y - y) < 0.5) y += 0.46; const q = TAGS[ti = (ti + 1) % TAGS.length]; q.draw(s, t); q.t = 0; q.x = x; q.y = y; }; // 射中的地方跳出「T20」「D16」

    // ── 鏢、準星 ──
    const barrel = merged(k => { k.add('t', G.cone(0.02, 0.24, 8).rotateX(-HP), mx(0, 0, 0.1), '#e8ecf0'); k.add('t', G.cyl(0.055, 0.045, 0.36, 12).rotateX(HP), mx(0, 0, 0.38), '#c8a24a'); for (const z of [0.28, 0.36, 0.44]) k.add('t', G.cyl(0.062, 0.062, 0.03, 12).rotateX(HP), mx(0, 0, z), '#7d5f22'); k.add('t', G.cyl(0.026, 0.03, 0.3, 8).rotateX(HP), mx(0, 0, 0.7), '#2a2d38'); }), wing = merged(k => { for (const r of [0, HP]) { const s = new T.Shape(); s.moveTo(0, 0); s.lineTo(0.21, 0.13); s.lineTo(0.21, 0.36); s.lineTo(0.13, 0.42); s.lineTo(-0.13, 0.42); s.lineTo(-0.21, 0.36); s.lineTo(-0.21, 0.13); s.closePath(); k.add('t', new T.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false }), mx(0, 0, 0, 0, 0, r + 0.78).multiply(mx(0, 0, 0.68, HP, 0, 0)), '#ffffff'); } });
    const dB = inst(barrel, toy({ vertexColors: true, roughness: 0.3, metalness: 0.35, key: 'dtbar' }), 80), dW = inst(wing, toy({ roughness: 0.4, side: T.DoubleSide, key: 'dtwing', rim: 1.4 }), 80), shade = inst(new T.CircleGeometry(0.11, 14), basic({ color: '#000000', opacity: 0.45 }), 40, false, 2);
    const dart = (x, y, z, dx, dy, dz, s, t) => { Q.setFromUnitVectors(FWD, w.set(dx, dy, dz).normalize()); put(dB, x, y, z, s); put(dW, x, y, z, s, t ? '#4a90ff' : '#ff3a28'); Q.identity(); }; // (dx, dy, dz)：鏢尾朝哪
    const xhG = (() => { const l = [new T.RingGeometry(0.76, 1, 40)]; for (let i = 0; i < 4; i++) l.push(new T.PlaneGeometry(0.2, 0.72).translate(0, 1.02, 0).rotateZ(i * HP)); return T.mergeGeometries(l); })(), xhB = (() => { const l = [new T.RingGeometry(0.62, 1.14, 40)]; for (let i = 0; i < 4; i++) l.push(new T.PlaneGeometry(0.42, 0.9).translate(0, 1.02, 0).rotateZ(i * HP)); return T.mergeGeometries(l); })(), xO = inst(xhB, basic({ depthTest: false, toneMapped: false }), 20, false, 12), xI = inst(xhG, basic({ depthTest: false, toneMapped: false }), 20, false, 13), xD = inst(new T.CircleGeometry(1, 14), basic({ depthTest: false, toneMapped: false }), 20, false, 14);
    const tag = ps.map(p => { const me = !p.bot, s = me ? p.name || String(p.num) : String(p.num ?? p.i + 1), m = plate(me ? 1.62 : 0.5, me ? 0.5 : 0.36, still(me ? 356 : 128, me ? 110 : 92, g => { const a = me ? 356 : 128, b = me ? 110 : 92; g.fillStyle = TB[p.team]; g.beginPath(); g.roundRect(5, 5, a - 10, b - 10, 30); g.fill(); g.strokeStyle = '#ffffff'; g.lineWidth = me ? 9 : 7; g.stroke(); g.fillStyle = '#ffffff'; g.font = me ? '900 62px "YDH","PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif' : `400 62px ${NUM}`; g.fillText(s, a / 2, b / 2 + 3, a - 40); }), { depthTest: false, toneMapped: false }, 15); m.visible = false; return m; });

    // ── 觀眾：奇裝異服，多半背對鏡頭看台上，有幾個轉過來自拍 ──
    const face = (k, y, z, s = 1) => { for (const e of [-1, 1]) k.add('t', G.ball(0.045 * s, 8, 6), mx(e * 0.12 * s, y, z), '#2a1a1c'); k.add('t', G.tor(0.07 * s, 0.018 * s, 6, 10, Math.PI), mx(0, y - 0.09 * s, z + 0.005, 0, 0, Math.PI), '#2a1a1c'); }, SK = '#ffd2aa', body = (k, c, o) => k.add('t', G.cap(0.33, 0.6, 5, 14), mx(0, 0.6, 0), c, o), head = (k, c = SK) => k.add('t', G.ball(0.33, 16, 12), mx(0, 1.36, 0), c);
    const COS = [
      k => { const pts = Array.from({ length: 9 }, (_, i) => new T.Vector3(0, i * 0.27, -0.42 * Math.sin((i / 8) * 2.4) + 0.28)); pts.forEach((p, i) => { const r = [0.24, 0.35, 0.41, 0.43, 0.43, 0.41, 0.35, 0.24, 0.12][i]; k.add('t', G.ball(r, 12, 9), mx(p.x, p.y + 0.1, p.z, 0, 0, 0, 1, 1.15, 1), i === 8 ? '#6b4a1c' : i > 7 ? '#c9a21c' : '#ffd91f'); }); k.add('t', G.ball(0.27, 14, 10), mx(0, 1.42, 0.17, 0, 0, 0, 1, 1.1, 0.8), SK); face(k, 1.45, 0.4, 0.9); }, // 香蕉
      k => { body(k, '#ff7a1a'); head(k); face(k, 1.38, 0.32); k.add('t', G.box(0.98, 0.1, 0.98, 0.04), mx(0, 1.6, 0), '#ff6a10'); for (const [y, r0, r1, c] of [[1.8, 0.37, 0.29, '#ff6a10'], [2.03, 0.29, 0.21, '#ffffff'], [2.27, 0.21, 0.13, '#ff6a10'], [2.48, 0.13, 0.07, '#ffffff']]) k.add('t', G.cyl(r1, r0, 0.24, 18), mx(0, y, 0), c); }, // 交通錐
      k => { k.add('t', G.cone(0.62, 1.3, 18), mx(0, 0.6, 0), '#8e2be0'); k.add('t', G.tor(0.3, 0.13, 8, 18), mx(0, 1.06, 0, HP), '#ffffff'); head(k); face(k, 1.4, 0.32); k.add('t', G.puff(0.2, 1, 0.1), mx(0, 1.18, 0.25), '#f3efe8'); k.add('t', G.cyl(0.34, 0.3, 0.2, 18), mx(0, 1.68, 0), GOLD); for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.add('t', G.cone(0.09, 0.26, 6), mx(Math.sin(a) * 0.29, 1.88, Math.cos(a) * 0.29), GOLD); k.add('t', G.ball(0.05, 6, 5), mx(Math.sin(a) * 0.3, 2.03, Math.cos(a) * 0.3), '#ff4a6a'); } }, // 國王
      k => { const g = '#3fc04a'; body(k, g); k.add('t', G.ball(0.4, 16, 12), mx(0, 1.42, 0), g); k.add('t', G.ball(0.3, 14, 10), mx(0, 1.62, 0.32, 0, 0, 0, 0.95, 0.62, 1.1), g); for (const e of [-1, 1]) { k.add('t', G.ball(0.12, 10, 8), mx(e * 0.2, 1.86, 0.14), '#ffffff'); k.add('t', G.ball(0.06, 8, 6), mx(e * 0.2, 1.88, 0.24), '#1b191d'); } k.add('t', G.ball(0.25, 12, 9), mx(0, 1.32, 0.23), SK); face(k, 1.33, 0.46, 0.8); for (let i = 0; i < 6; i++) k.add('t', G.cone(0.15, 0.32, 5), mx(0, 0.5 + i * 0.27, -0.36 - Math.sin(i * 0.6) * 0.06 + (i > 4 ? 0.22 : 0), -1.2 + i * 0.16), '#ffb02a'); }, // 恐龍
      k => { for (let i = 0; i < 6; i++) k.add('t', G.cyl(0.36, 0.36, 0.17, 16), mx(0, 0.2 + i * 0.165, 0), i % 2 ? '#ffffff' : '#12a08c'); head(k); face(k, 1.36, 0.32); for (let i = 0; i < 3; i++) k.add('t', G.cyl(0.355 - i * i * 0.028, 0.365 - i * 0.03, 0.1, 16), mx(0, 1.56 + i * 0.1, 0), i % 2 ? '#ffffff' : '#12a08c'); k.add('t', G.ball(0.13, 10, 8), mx(0, 1.9, 0), '#ffffff'); }, // 整排條紋衣
    ].map(fn => inst(merged(fn), toy({ vertexColors: true, roughness: 0.6, key: 'dtfan', rim: 1.3 }), 26)), ARMC = ['#ffd91f', '#ff7a1a', '#8e2be0', '#3fc04a', '#12a08c'], fArm = inst(G.cap(0.1, 0.55, 4, 8).translate(0, 0.32, 0), toy({ roughness: 0.6, key: 'dtarm' }), 110);
    const SIGN = [['180', '#ffffff', '#e2261a'], ['BULLSEYE', '#ffe14a', '#1b191d'], ['GAME ON!', '#ffffff', '#2456a6'], ['BUST!', '#ffffff', '#1b191d']].map(([s, a, b]) => inst(new T.PlaneGeometry(1.9, 0.95), basic({ map: still(384, 192, g => { g.fillStyle = a; g.fillRect(0, 0, 384, 192); g.strokeStyle = b; g.lineWidth = 12; g.strokeRect(9, 9, 366, 174); g.fillStyle = b; g.font = `400 ${s.length > 6 ? 98 : 136}px ${NUM}`; g.fillText(s, 192, 102, 350); }), transparent: false, depthWrite: true, side: T.DoubleSide }), 14)), pole = inst(G.cyl(0.035, 0.035, 0.7, 6), toy({ color: '#d9b27c', key: 'dtpole' }), 40);
    let sd = 5; const rn = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), FANS = []; let sgn = 0; for (let q = 0; q < 2; q++) for (let i = 0; i < 17 - q; i++) { const x = (i - (16 - q) / 2) * (1.17 - q * 0.11) + (rn() - 0.5) * 0.25, k = q === 0 && i > 4 && i < 9 ? 4 : [0, 1, 2, 3, 1, 0, 3][(i * 3 + q * 5) % 7]; FANS.push({ x, z: LIP + 1.15 + q * 2.35, k, r: rn(), back: rn() < (q ? 0.8 : 0.62), s: q ? 0.95 : 1, sign: (i + q * 2) % 3 === 1 ? sgn++ % 4 : -1, q }); }
    V.kit(k => { // 長桌：汽水、椒鹽捲餅
      const z = LIP + 2.3, y = FL + 1.36; k.add('gloss', G.box(26, 0.12, 0.8, 0.04, 1), mx(0, y, z), '#e2b070'); for (let i = 0; i < 27; i++) { const x = -12 + i * 0.92 + rn() * 0.2, c = ['#ff5a3c', '#3fb8e6', '#ffb52e', '#7bd16b'][i % 4]; if (i % 3 === 2) { k.add('matte', G.tor(0.13, 0.04, 8, 14), mx(x - 0.1, y + 0.2, z, 0, 0, 0.3), '#b86a28'); k.add('matte', G.tor(0.13, 0.04, 8, 14), mx(x + 0.1, y + 0.2, z, 0, 0, -0.3), '#b86a28'); k.add('matte', G.tor(0.17, 0.04, 8, 16), mx(x, y + 0.3, z - 0.02), '#a85c20'); } else { k.add('gloss', G.cyl(0.13, 0.1, 0.36, 14), mx(x, y + 0.24, z), c); k.add('gloss', G.cyl(0.135, 0.135, 0.05, 14), mx(x, y + 0.44, z), '#ffffff'); k.add('gloss', G.cyl(0.022, 0.022, 0.34, 6), mx(x + 0.03, y + 0.6, z, 0, 0, -0.25), '#ff4a6a'); } }
    });
    const balG = merged(k => { k.add('t', G.ball(0.42, 18, 14).scale(1, 1.14, 1), null, '#ffffff'); k.add('t', G.cone(0.08, 0.12, 8), mx(0, -0.5, 0), '#ffffff'); }), bal = inst(balG, toy({ vertexColors: true, roughness: 0.2, key: 'dtbal', rim: 1.6 }), 6), strG = inst(G.cyl(0.013, 0.013, 1, 4), toy({ color: '#ffffff', key: 'dtstr' }), 6), BAL = [0, 1].flatMap(t => [0, 1].map(j => ({ t, x: (t ? 1 : -1) * (j ? 7.95 : 6.5), y: j ? 0.72 : 0.95, z: ZB + 5.4 + j * 0.2, c: ['#ffb52e', '#58d08a', '#ff7fb0', '#35c3d6'][t * 2 + j], off: 0 })));

    // ── 人 ──
    const A = ps.map(p => V.actor(p)), seat = p => { const L = team[p.team], j = L.indexOf(p), m = L.length, two = m > 4, back = two && j >= Math.ceil(m / 2), c = two ? (back ? Math.floor(m / 2) : Math.ceil(m / 2)) : m, k = back ? j - Math.ceil(m / 2) : j; return [BX[p.team] + (k - (c - 1) / 2 + (two && m % 2 === 0 ? (back ? 0.25 : -0.25) : 0)) * Math.min(1.75, 5.6 / Math.max(1, c)), ZB + (two ? (back ? 3 : 4.75) : 3.75)]; };
    const O = ps.map(p => { const [x, z] = seat(p); return { x, z, hx: x, hz: z, ry: Math.PI, u: 0, v: 0, on: 0, ax: 0, ay: 0, dim: 0, sw: 9 }; }), foot = inst(new T.RingGeometry(0.4, 0.56, 34).rotateX(-HP), basic({ polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), 34, false, 1), best = team.map(l => l.reduce((a, b) => (game.st.sc[b.i] > (game.st.sc[a?.i] ?? -1) ? b : a), l[0]));
    const mc = [0, 1].map(t => { const a = V.npc({ h: t ? 6 : 5, s: t ? 1 : 0, c: 6, a: 3 }); a.g.scale.setScalar(1.25); return a; }), hatM = toy({ vertexColors: true, roughness: 0.35, key: 'dthat', rim: 1.6 }), hats = mc.map((a, t) => { const m = new T.Mesh(merged(k => { k.add('t', G.cyl(0.5, 0.5, 0.05, 26), mx(0, 0, 0), '#4a3f8a'); k.add('t', G.cyl(0.36, 0.32, 0.6, 24), mx(0, 0.3, 0), '#4a3f8a', { top: '#6a5cc0' }); k.add('t', G.cyl(0.332, 0.328, 0.14, 24), mx(0, 0.1, 0), t ? '#ffffff' : '#ff3b2a'); }), hatM); m.position.set(0, 0.54, -0.02); m.rotation.x = -0.1; a.bones[2].add(m); return m; }), hatD = [[], []], hatT = [9, 9], palms = mc.map(a => { const A0 = new T.Vector3(-0.36, -0.14, 0.2), B0 = new T.Vector3(-0.1, 0.24, 0.44), d = B0.clone().sub(A0), q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()), m = new T.Mesh(merged(k => { k.add('t', G.cap(0.055, d.length(), 5, 10), new T.Matrix4().compose(A0.clone().add(B0).multiplyScalar(0.5), q, new T.Vector3(1, 1, 1)), '#ffffff'); k.add('t', G.ball(0.13, 14, 10), mx(-0.05, 0.29, 0.43, 0, 0, 0, 1.15, 1, 0.45), '#ffffff'); for (let i = 0; i < 4; i++) k.add('t', G.cap(0.036, 0.13, 4, 8), mx(-0.14 + i * 0.075, 0.42 + (i === 1 || i === 2 ? 0.02 : 0), 0.41, -0.25, 0, 0.12 - i * 0.1), '#ffffff'); k.add('t', G.cap(0.036, 0.09, 4, 8), mx(0.1, 0.29, 0.43, 0, 0, -1), '#ffffff'); }), toy({ vertexColors: true, color: '#ffd7b5', roughness: 0.56, key: 'dtpalm', rim: 1.25 })); m.material.color.copy(a.pal[0]); m.visible = false; a.bones[2].add(m); return m; }); /* 扶額的手：公仔手短，搆不到額頭，另外做一隻貼在臉上 */
    const loose = [], shells = [], prac = [[], []], LED = [new T.Color(), new T.Color()]; let clock = 0, seen = 0, hype = 0, h180 = 0, sm = 0, cf = 0, cur = null, resT = 0; V.light(0, ZB + 2.6, 11.5);
    const at = (t, u, q) => [BX[t] + u * R, BY + q * R], out0 = new T.Vector4(-1, -1, -1, 0), hitF = [9, 9];
    const flash = (t, u, q) => { const h = hit(u, q); HL[t].uH.value.set(h.k, h.k < 0 ? (h.v === 50 ? 5 : 4) : h.m, 1); hitF[t] = 0; };
    const fxs = e => {
      const t = e.t, [x, y] = at(t, e.u, e.v), p = ps[e.i], o = O[e.i];
      if (e.k === 'hit') { const h = hit(e.u, e.v), nice = h.m === 3 || h.k < 0; flash(t, e.u, e.v); tagAt(h.s, t, x, y); V.fx.pop(x, y, ZB + 0.3, nice ? GOLD : '#ffffff', nice ? 16 : 5, { v: nice ? 3.4 : 1.8, s: nice ? 0.07 : 0.045 }); hype = Math.max(hype, nice ? 0.9 : 0.2); }
      else if (e.k === 'bust') { bustA[t] = 0; loose.push({ k: 0, t, x, y, z: ZB + 0.3, vx: (Math.random() - 0.5) * 3, vy: 3.2, vz: 3.4, a: 0, s: 0 }); V.fx.pop(x, y, ZB + 0.3, '#ff6a4a', 12, { v: 3.2, s: 0.07 }); V.fx.dust(CX[t], CY - 0.2, ZB + 0.5, 22, { c: '#f4f6ee', s: 0.3, v: 2.2, up: 0.6 }); V.dir.shake(0.14); hype = Math.max(hype, 0.5); }
      else if (e.k === 'miss') { V.fx.pop(x, y, ZB + 0.3, '#fff3c0', 10, { v: 3.4, s: 0.055 }); if (!e.o) return; let b = e.o === 2 ? BAL.find(q => q.t === t && !q.off && !q.aim) : null; if (b) b.aim = 1; loose.push({ k: b ? 2 : 1, t, x0: x, y0: y, b, s: 0, T: 0.5, tm: ps[e.i].team }); }
      else if (e.k === '180') { bigT = 0; h180 = 3; hype = 3; V.dir.shake(0.6); V.stage.flash(0.18, [1, 0.92, 0.7]); V.fx.confetti(0, 8.6, ZB + 3, 90, 14); }
      else if (e.k === 'win') { shotT = 0; shotX = BX[t]; hype = 3; V.dir.shake(0.4); V.stage.flash(0.14, [1, 0.95, 0.8]); flash(t, e.u, e.v); V.fx.confetti(BX[t], 8.4, ZB + 2.6, 80, 6, { c: t ? ['#ffffff', '#4a90ff', '#bcd6ff', GOLD] : ['#ff3b2a', '#ffffff', '#ff8a70', GOLD] }); }
      else if (e.k === 'new') { hitF[0] = hitF[1] = 9; old[0].length = old[1].length = 0; }
    };
    const write = (t, st, res) => { // 黑板：內容有變才重畫
      const rem = st.rem[t], won = st.won === t && !res ? 1 : 0, sub = !won && st.won < 0 && rem <= LOW && canOut(outs(rem)) ? 1 : 0, bust = bustA[t] < 1 ? 1 : 0; if (last[t] && rem < last[t]) { old[t].push(last[t]); if (old[t].length > 3) old[t].shift(); } last[t] = rem; const k = [rem, won, sub, bust, old[t].join()].join('|'); if (k !== key[t]) { key[t] = k; chalk[t][1](rem, old[t], sub, bust, won); }
    };

    return {
      names: true, nameUp: 0.02,
      update(st, dt, mode, info = {}) {
        const rest = mode === 'title' || mode === 'try', res = mode === 'result', live = !rest && !res, on = dt > 0 && live; clock += dt; for (const m of ALL) m.count = 0; Q.identity(); hype = Math.max(0, hype - dt); h180 = Math.max(0, h180 - dt); bigT += dt; shotT += dt; let tick = false; if (dt > 0 && (sm -= dt) <= 0) { sm = 0.1; tick = true; }
        for (const e of st.ev) if (e.id > seen) { seen = e.id; if (on || (dt > 0 && res)) fxs(e); }
        if (res) resT += dt;
        // ── 盤：燈環、亮起來的格子、黑板 ──
        for (const t of [0, 1]) {
          bustA[t] += dt; hitF[t] += dt; hatT[t] += dt; write(t, st, res); const o = live && st.won < 0 && st.rem[t] <= LOW ? outs(st.rem[t]) : null; HL[t].uP.value = 0.5 + 0.5 * Math.sin(clock * 7); if (o) HL[t].uO.value.set(o.s, o.d, o.t, o.b); else HL[t].uO.value.copy(out0); HL[t].uH.value.z = Math.max(0, 1 - hitF[t] / 0.55);
          const win = live && st.won === t, b = bustA[t] < 0.7; LED[t].set(win ? (Math.floor(clock * 14) % 2 ? GOLD : '#ffffff') : b ? (Math.floor(clock * 16) % 2 ? '#ff2a1a' : '#5a1410') : live && st.won >= 0 ? '#59607a' : '#ffffff'); ledM[t].color.copy(LED[t]).multiplyScalar(win ? 1.7 : 1.25);
          if (!res) { const k = bustA[t] < 0.55 ? (1 - bustA[t] / 0.55) : 0; cg[t].position.set(CX[t] + Math.sin(clock * 70) * 0.13 * k, CY + Math.cos(clock * 83) * 0.09 * k, ZB); cg[t].rotation.set(0, 0, Math.sin(clock * 60) * 0.07 * k); cg[t].scale.setScalar(win ? 1 + 0.05 * Math.abs(Math.sin(clock * 9)) : 1); }
          const bp = bustP[t], bu = bustA[t]; bp.visible = live && st.won !== t && bu < 0.95; if (bp.visible) { bp.position.set(CX[t] - (t ? 0.85 : -0.85), CY - 2.1, ZB + 2.9); bp.scale.setScalar(Math.max(0.01, U.back(bu / 0.16)) * (bu > 0.8 ? 1 - (bu - 0.8) / 0.16 : 1)); bp.rotation.z = (t ? -0.1 : 0.1) + Math.sin(clock * 40) * 0.05 * (1 - U.sat(bu / 0.4)); }
        }
        big.visible = live && bigT < 1.7; if (big.visible) { const u = bigT; big.position.set(0, BY - 0.2, ZB + 6); big.scale.setScalar(Math.max(0.01, (u < 0.16 ? U.lerp(3.2, 0.92, u / 0.16) : 0.92 + 0.08 * U.back((u - 0.16) / 0.2)) * (u > 1.5 ? 1 - (u - 1.5) / 0.2 : 1))); big.rotation.z = -0.07 + Math.sin(clock * 30) * 0.02; }
        shotP.visible = live && shotT < 1.6; if (shotP.visible) { shotP.position.set(shotX, BY - 0.75, ZB + 1.6); shotP.scale.setScalar(Math.max(0.01, U.back(shotT / 0.22) * (shotT > 1.4 ? 1 - (shotT - 1.4) / 0.2 : 1))); shotP.rotation.z = 0.06 * Math.sin(clock * 8); }
        for (const q of TAGS) { q.t += dt; q.m.visible = !res && q.t < 0.9; if (q.m.visible) { q.m.position.set(q.x, q.y + 0.42 + U.easeOut(q.t / 0.9) * 0.45, ZB + 1.2); q.m.scale.setScalar(Math.max(0.01, U.back(q.t / 0.14) * (q.t > 0.7 ? 1 - (q.t - 0.7) / 0.2 : 1))); } }

        // ── 練習：放開手也射一支給他看（規則還沒在跑，這裡自己演） ──
        if (rest) { ps.forEach((p, i) => { const o = O[i], an = p.an; if (an.b & 1 && Math.hypot(an.x, an.y) >= PMIN) { o.on = 1; const a = clock * TAU / WT + st.ph[i], [u, q] = aim(an.x, an.y); o.ax = u + Math.cos(a) * WOB; o.ay = q + Math.sin(a) * WOB; } else if (o.on) { o.on = 0; o.sw = 0; shells.push({ i, t: 0, u: o.ax, v: o.ay }); } }); for (let j = shells.length - 1; j >= 0; j--) { const b = shells[j]; b.t += dt; if (b.t >= FLY) { shells.splice(j, 1); const t = ps[b.i].team, h = hit(b.u, b.v), [x, y] = at(t, b.u, b.v); prac[t].push({ id: clock, i: b.i, u: b.u, v: b.v, at: clock }); if (prac[t].length > 6) prac[t].shift(); if (h.m) { flash(t, b.u, b.v); tagAt(h.s, t, x, y); } V.fx.pop(x, y, ZB + 0.3, h.m ? '#ffffff' : '#ffb0a0', 8, { v: 2.4, s: 0.05 }); } } }

        // ── 鏢 ──
        for (const t of [0, 1]) for (const d of rest ? prac[t] : st.d[t]) { const [x, y] = at(t, d.u, d.v), h = d.id * 7.13, tl = Math.sin(h) * 0.22, up = 0.42 + 0.12 * Math.sin(h * 1.7); put(shade, x + 0.06, y - 0.08, ZB + 0.02, 0.8); dart(x, y, ZB, tl, up, 1, 0.74, t); }
        for (const f of rest ? shells : st.f) { const o = O[f.i], t = ps[f.i].team, u = Math.min(1, f.t / FLY), [x1, y1] = at(t, f.u, f.v), x0 = o.x + 0.25 * CS, y0 = 1.35 * CS, z0 = o.z - 0.4; const x = U.lerp(x0, x1, u), y = U.lerp(y0, y1, u) + 1.6 * u * (1 - u), z = U.lerp(z0, ZB, u), vy = y1 - y0 + 1.6 * (1 - 2 * u); dart(x, y, z, x0 - x1, -vy, z0 - ZB, 1.05, t); }
        for (let j = loose.length - 1; j >= 0; j--) { // 沒算的鏢：爆掉的掉下來、打到鐵絲的彈走
          const l = loose[j]; l.s += dt; if (l.k === 0) { l.vy -= 13 * dt; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; if (l.y < 0.1) { l.y = 0.1; l.vy = Math.abs(l.vy) * 0.3; l.vx *= 0.6; l.vz *= 0.5; } if (l.s > 1.5) { loose.splice(j, 1); continue; } dart(l.x, l.y, l.z, Math.sin(l.s * 14), Math.cos(l.s * 14), 0.5, 1, l.t); continue; }
          const u = Math.min(1, l.s / l.T); if (l.k === 2) w.set(l.b.x, l.b.y, l.b.z); else { hats[l.t].getWorldPosition(w); V.root.worldToLocal(w); w.y += 0.36; w.x += l.t ? -0.3 : 0.3; w.z += 0.25; } const tx = w.x, ty = w.y, tz = w.z, x = U.lerp(l.x0, tx, u), y = U.lerp(l.y0, ty, u) + 3.4 * u * (1 - u), z = U.lerp(ZB + 0.2, tz, u);
          if (u >= 1) { loose.splice(j, 1); if (l.k === 2) { l.b.off = 5; l.b.aim = 0; V.fx.pop(tx, ty, tz, l.b.c, 26, { v: 5, s: 0.1 }); if (on) env.sfx('pop'); hype = Math.max(hype, 0.9); } else { hatD[l.t].push([Math.random() * 0.4 - 0.2, 0.12 + Math.random() * 0.36, Math.random()]); if (hatD[l.t].length > 4) hatD[l.t].shift(); hatT[l.t] = 0; V.fx.pop(tx, ty, tz, '#ffffff', 10, { v: 2.6, s: 0.06 }); if (on) env.sfx('boing'); hype = Math.max(hype, 0.9); } continue; }
          const sp = l.s * 26; dart(x, y, z, Math.sin(sp), Math.cos(sp), 0.6, 1.1, l.t);
        }

        // ── 選手 ──
        ps.forEach((p, i) => {
          const a = A[i], o = O[i], t = p.team, an = p.an, me = !p.bot, bu = live ? st.bu[i] : 0, sw = live ? st.sw[i] : (o.sw += dt), mt = live ? st.mt[i] : 9, md = live ? st.md[i] : 0, won = live ? st.won : -1; a.update(dt);
          if (res) { // 結果：贏的把打下最多分的人抬起來，輸的盯著黑板上剩下的數字
            const L = team[t], m = L.length, tie = info.win < 0, win = tie || info.win === t, sd2 = t ? 1 : -1; a.g.scale.setScalar(1.25); let x, z = ZB + 5, y = 0;
            if (win && !tie && m > 1) { const q = L.reduce((b, c) => (st.sc[c.i] > st.sc[b.i] ? c : b), L[0]), rest2 = L.filter(c => c !== q), j = rest2.indexOf(p), X0 = sd2 * 3.1, bob = Math.abs(Math.sin(clock * 5)) * 0.14; if (p === q) { x = X0; y = (m === 2 ? 0.98 : 1.58) + bob; z += 0.1; if (m === 2) { a.z().j(3, -0.2, 0, 2.4 + Math.sin(clock * 9) * 0.2).j(6, -0.2, 0, -2.4 - Math.sin(clock * 9) * 0.2).j(9, -1.35, 0, 0.3).j(12, -1.35, 0, -0.3).j(10, 1.2).j(13, 1.2); a.at(x, y, z - 0.12, 0); } else { a.z().j(3, 0, 0, 2.3 + Math.sin(clock * 9) * 0.3).j(6, 0, 0, -2.3 - Math.sin(clock * 9) * 0.3).j(9, -1.5, 0, 0.25).j(12, -1.5, 0, -0.25).j(10, 1.1 + Math.sin(clock * 11) * 0.4).j(13, 1.1 - Math.sin(clock * 11) * 0.4); a.at(x, y - 0.1, z, 0); } a.kk = 20; a.face = F.happy; a.apply(dt); return; }
              if (m === 2) { x = X0; a.z().j(3, -1.9, 0, 0.5).j(6, -1.9, 0, -0.5).j(4, -0.9).j(7, -0.9).r(0, bob * 0.4, 0); } else { const sp = [-0.52, 0.52, -1.6, 1.6, -0.52, 0.52, 0][j] ?? 0, bk = j > 3 ? 1 : 0; x = X0 + (bk ? sp * 2.05 : sp); z -= bk ? 1.05 : 0; if (j < 2) a.z().j(3, -0.1, 0, 2.85).j(6, -0.1, 0, -2.85).j(2, -0.25).r(0, bob, 0); else a.cheer(7); }
              a.kk = 20; a.face = F.happy; a.at(x, 0, z, 0); a.apply(dt); return; }
            const j = L.indexOf(p), two = m > 4, c = two ? 4 : m, r = j >= 4 ? 1 : 0, k = r ? j - 4 : j, cc = r ? m - 4 : Math.min(c, m); x = sd2 * (win ? 3.1 : 2.55) + (k - (cc - 1) / 2) * 1.08 + r * 0.3; z -= r * 1.1; if (win) { a.cheer(7); a.face = F.happy; a.at(x, 0, z, 0); } else { a.slump().j(2, -0.8, sd2 * 0.3, 0).j(1, -0.12, sd2 * 0.08); a.face = (clock * 0.6 + i * 0.3) % 1 < 0.3 ? F.shock : F.sad; a.at(x, r ? 0.28 : 0, z, sd2 * 0.12); } a.apply(dt); return;
          }
          // 準星的位置：規則算好的，畫面只做一點點平滑
          const aimOn = rest ? o.on : st.on[i], cu = rest ? o.ax : st.ax[i], cv = rest ? o.ay : st.ay[i]; if (aimOn) { if (!o.vis) { o.u = cu; o.v = cv; } else { o.u = U.damp(o.u, cu, 45, dt); o.v = U.damp(o.v, cv, 45, dt); } } o.vis = aimOn; const lab = tag[i]; lab.visible = false;
          if (aimOn) { const [x, y] = at(t, o.u, o.v), wait = live && st.cd[i] > 0, s = me ? 0.27 : 0.165, z = ZB + 0.5 + i * 0.002; Q.setFromAxisAngle(FWD, wait ? clock * 5 : 0); put(xO, x, y, z, s * 1.02, t ? '#1b4fb8' : '#ffffff', me ? 1 : 0.92); put(xI, x, y, z + 0.001, s, wait ? '#a9adba' : t ? '#ffffff' : '#ff2213'); Q.identity(); put(xD, x, y, z + 0.002, me ? 0.045 : 0.03, t ? '#1b4fb8' : '#ffffff'); lab.visible = true; const dn = y > BY + R * 0.95; lab.position.set(x + (me ? 0 : s + 0.36), me ? y + (dn ? -0.66 : 0.68) : y + 0.12, ZB + 0.6 + i * 0.002); }

          let x = o.hx, z = o.hz, y = 0, ry = Math.PI, sp = 7; const gl = live && won < 0 && st.gt[t] < 1.35 && st.gi[t] >= 0 && st.gi[t] !== i ? O[st.gi[t]] : null; a.g.scale.setScalar(CS);
          if (won === t) { const h = O[st.wi], cx = U.lerp(h.hx, BX[t], 0.4), cz = team[t].length > 4 ? ZB + 4 : h.hz; sp = 9; if (st.wi === i || team[t].length === 1) { x = cx; z = cz; ry = 0; a.cheer(9); y = Math.abs(Math.sin(clock * 8)) * 0.16 + (team[t].length > 1 ? 0.42 * U.sat(st.wt / 0.4) : 0); } else { const L = team[t].filter(q => q.i !== st.wi), j = L.indexOf(p), g = ((j + 0.5) / L.length) * TAU + 0.9, r = L.length > 5 ? 1.02 : L.length > 2 ? 0.82 : 0.68; x = cx + Math.sin(g) * r * CS; z = cz + Math.cos(g) * r * CS * 0.85; ry = Math.atan2(cx - x, cz - z); a.z().j(3, -1.75, 0, 0.35).j(6, -1.75, 0, -0.35).j(4, -0.3).j(7, -0.3).j(1, 0.2).j(9, -0.2).j(12, 0.2).r(0, Math.abs(Math.sin(clock * 8 + j)) * 0.13, 0); a.kk = 20; } a.face = F.happy; } // 抱成一團
          else if (won >= 0) { a.slump(); a.face = F.sad; ry = Math.PI + 0.5 * Math.sin(i * 3); }
          else if (bu > 0) { ry = 0; const s = BUSTT - bu; if (s < 0.35) { a.shock(); a.face = F.shock; y = Math.sin((s / 0.35) * Math.PI) * 0.22; } else { a.z().j(6, -2.75, 0, 0.42).j(7, -1.3, 0, 0.5 + Math.sin(clock * 16) * 0.12).j(3, 0.1, 0, 0.45).j(4, -1.1).j(2, 0.22, 0, 0.16).j(1, 0.08, 0, Math.sin(clock * 3) * 0.05); a.kk = 18; a.face = s < 1.5 ? F.sad : F.dizzy; } if (s < 0.7) { x += Math.sin(s * 30) * 0.04; } } // 轉過來抓頭
          else if (sw < 0.45) { a.z().j(6, sw < 0.07 ? -2 : -1.72, 0, -0.05).j(7, sw < 0.07 ? -1.4 : -0.08).j(3, 0.45, 0, 0.35).j(4, -0.4).j(1, 0.2, 0.25).j(9, -0.35).j(12, 0.4).j(13, 0.35).j(2, -0.3).r(0, 0, 0, 0.08); a.kk = 48; a.face = F.effort; z -= 0.42; ry = Math.PI - 0.2; sp = 16; } // 踏一步、手一甩
          else if (aimOn && !(gl && !me && st.gt[t] < 1)) { const l = Math.sin(clock * 6 + i) * 0.05; a.z().j(6, -1.62, 0, -0.12).j(7, -1.75 + l, 0, 0).j(3, 0.12, 0, 0.3).j(4, -0.5).j(1, 0.12, 0.35).j(2, -0.28, -0.3).j(9, 0.12).j(12, -0.2); a.kk = 20; a.face = F.focus; ry = Math.PI - 0.38; }
          else if (gl) { ry = Math.atan2(gl.x - o.x, gl.z - o.z + 0.35); const s = Math.sin(clock * 12) * 0.05; a.z().j(3, 0.25, 0, 0.85).j(4, -1.7, 0, -0.5).j(6, 0.25, 0, -0.85).j(7, -1.7, 0, 0.5).j(1, 0.22).j(2, 0.02, 0, s).r(0, 0, 0.06); a.kk = 22; a.face = F.effort; } // 一起轉頭瞪他
          else if (md === 2 && mt < 0.8) { a.cheer(9); a.face = F.happy; y = Math.abs(Math.sin(mt * 8)) * 0.16; ry = Math.PI + Math.sin(mt * 7) * 0.5; }
          else if (md === 4 && mt < 1) { a.shock(); a.face = F.shock; ry = Math.PI + (t ? -0.9 : 0.9); }
          else if (rest) { a.idle(0.8); a.face = F.happy; ry = 0.1; } else { a.idle(0.7).j(2, -0.3).j(1, -0.05); a.face = F.idle; ry = Math.PI + Math.sin(i * 2.7) * 0.18; }
          o.x = U.damp(o.x, x, sp, dt); o.z = U.damp(o.z, z, sp, dt); o.ry = U.angDamp(o.ry, ry, 15, dt); a.at(o.x, y, o.z, o.ry); a.apply(dt);
          if (aimOn && !(won >= 0)) { a.g.updateMatrixWorld(true); a.hand(-1, w); V.root.worldToLocal(w); const hx = w.x, hy = w.y, hz = w.z; dart(hx, hy + 0.06, hz - 0.38 * CS, 0, -0.18, 1, 0.8 * CS, t); } // 手上的鏢
          put(foot, o.x, 0.03, o.z, CS * (me ? 1.2 : 0.95), t ? '#ffffff' : '#ff4a36'); if (t) put(foot, o.x, 0.034, o.z, CS * (me ? 1.02 : 0.8), '#3f86ff');
        });

        // ── 唱分員：連環爆扶額、被射中帽子嚇一跳、歸零的時候大喊 ──
        mc.forEach((a, t) => {
          a.update(dt); const s = t ? 1 : -1; let palm = 0; a.at(CX[t], 0.62, ZB + 1.35, -s * 0.3); if (hatT[t] < 1.2) { a.shock(); a.face = F.shock; a.r(0, Math.sin(U.sat(hatT[t] / 0.3) * Math.PI) * 0.25, 0); } else if (live && st.won >= 0) { if (st.won === t) { a.cheer(8); a.face = F.happy; } else { a.idle(); a.face = F.shock; } } else if (live && st.fp[t] > 0) { palm = 1; a.z().j(1, 0.06).j(2, 0.02, Math.sin(clock * 5) * 0.26, 0.1).j(3, 0.1, 0, 0.5).j(4, -1.2); a.kk = 16; a.face = F.effort; } else if (h180 > 0) { a.cheer(8); a.face = F.happy; } else if (live && bustA[t] < 1) { a.shock(); a.face = F.shock; } else { a.idle(0.8); a.face = F.idle; }
          a.apply(dt); a.g.updateMatrixWorld(true); palms[t].visible = !!palm; if (palm) { a.bones[2].localToWorld(w.set(-0.36, -0.14, 0.2)); a.grab(-1, w); } const h = hats[t]; h.rotation.z = hatT[t] < 0.6 ? Math.sin(hatT[t] * 28) * 0.28 * (1 - hatT[t] / 0.6) : 0; h.updateMatrixWorld(true);
          if (!res) for (const [dx, dy, r] of hatD[t]) { h.localToWorld(w.set(dx, dy, 0.3)); V.root.worldToLocal(w); const x = w.x, y = w.y, z = w.z; dart(x, y, z, dx * 2.2 - s * 0.2, 0.5 + r * 0.4, 1, 0.9, t); }
        });

        // ── 觀眾 ──
        const wild = h180 > 0 || (live && st.won >= 0) || res ? 1 : hype > 0.4 ? 0.5 : 0, bad = live && (bustA[0] < 1.2 || bustA[1] < 1.2) ? 1 : 0; cur = cur === null ? wild : U.damp(cur, wild, 9, dt);
        if (!res) for (const f of FANS) { const j = Math.abs(Math.sin(clock * (6 + f.r * 3) + f.r * 20)) * 0.3 * cur + Math.sin(clock * 1.8 + f.r * 30) * 0.02, y = FL + 0.06 + j, ry = (f.back ? Math.PI : 0) + Math.sin(clock * 0.7 + f.r * 40) * 0.25, c = Math.cos(ry), s = Math.sin(ry); Q.setFromEuler(E.set(0, ry, Math.sin(clock * 5 + f.r * 9) * 0.07 * cur)); put(COS[f.k], f.x, y, f.z, f.s);
          const sg = f.sign < 0 ? -1 : f.sign, want = h180 > 0 && f.r < 0.75 ? 0 : sg, side = Math.abs(f.x) > 6.4 || Math.abs(f.x) < 0.7, up = want < 0 ? 0 : h180 > 0 ? 1 : want === 3 && bad ? (side ? 0.8 : 0.4) : side ? 0.55 : live && st.won >= 0 ? 0.42 : 0.06; /* 平常把大字報放低，不擋選手；180 全部舉起來 */ for (const e of [-1, 1]) { const r = up > 0 || cur > 0.3 ? 0.28 + Math.sin(clock * 8 + f.r * 9 + e) * 0.12 : 2.5; Q.setFromEuler(E.set(0, ry, -e * r)); put(fArm, f.x + e * c * 0.34, y + 0.95, f.z - e * s * 0.34, f.s, ARMC[f.k]); }
          if (up > 0) { const hy = y + 1.5 + 1.25 * up + (f.k === 1 ? 0.25 : 0); Q.setFromAxisAngle(FWD, Math.sin(clock * 3 + f.r * 12) * 0.12); put(SIGN[want], f.x, hy, f.z + 0.2, 0.8); put(pole, f.x, hy - 0.6, f.z + 0.16, 1); } } Q.identity();
        for (const b of BAL) { if (b.off > 0) { b.off = Math.max(0, b.off - dt); continue; } if (res) continue; const s = Math.sin(clock * 1.4 + b.x * 3) * 0.08; Q.setFromAxisAngle(FWD, -s); put(bal, b.x + s, b.y, b.z, 1, b.c); put(strG, b.x + s * 0.5, b.y - 1.4, b.z, S.set(1, 1.8, 1)); Q.identity(); }
        // ── 結果：輸的那隊的黑板搬到他們旁邊 ──
        if (res) { podium.visible = false; const l = info.win < 0 ? -1 : 1 - info.win; easel.visible = l >= 0; for (const t of [0, 1]) { mc[t].g.visible = false; cg[t].visible = t === l; if (t === l) { const s = t ? 1 : -1; cg[t].position.set(s * 6.05, 1.95, ZB + 4.2); cg[t].rotation.set(-0.06, -s * 0.38, 0); cg[t].scale.setScalar(0.72); easel.position.set(s * 6.05, 0, ZB + 4.05); easel.rotation.set(-0.06, -s * 0.38, 0); } } if (dt > 0 && (cf -= dt) <= 0) { cf = 0.8; const t = info.win; V.fx.confetti(t < 0 ? 0 : (t ? 1 : -1) * 3.2, 6.2, ZB + 4.6, 26, 6); } }
        beams.forEach((m, i) => { m.rotation.z = Math.sin(clock * 0.6 + i * 1.7) * (0.16 + 0.12 * wild); m.material.opacity = 0.18 + 0.2 * wild; });
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } V.world.excite = rest ? 0.2 : res ? 0.95 : wild > 0.9 ? 1 : wild ? 0.75 : st.low[0] || st.low[1] ? 0.5 : 0.35;
      },
      cam(st, mode) { // 固定機位，正對兩塊鏢盤
        if (mode === 'result') { V.lens(12.5, 30, 0.1); return V.shot([0, 2.9, ZB + 17.6], [0, 2.35, ZB + 5], 38); }
        V.lens(D, 60, 0.03); return V.shot([0, YC, ZB + D], [0, YC, ZB], FOV);
      },
      end() { V.world.g.visible = hidden; for (const j of junk) j.dispose(); },
    };
  },
};
