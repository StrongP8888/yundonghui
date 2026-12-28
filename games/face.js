// 蒙眼貼臉：日本過年玩的「福笑い」放大成全隊一起玩。先看一張大臉三秒，蓋上包袱巾，每個人頂著一片五官，憑記憶走到位置上放下；掀開來看兩隊拼的臉誰比較像。
// 街機邏輯：只有「走過去、按貼」，不按時間到也會自動放下；放下的角度一定會歪，所以怎麼貼都好笑；三張臉一張比一張難記（正的、歪一邊、橫躺），最後一張分數最多，落後還追得回來。
// 公平：每張臉的分數＝滿分 × 全隊得分 ÷ (3 × 片數)，跟隊上幾個人無關；三張臉最多 20＋20＋35＝75 分。
// 座標：x 往畫面右、z 往鏡頭。兩張 8×8 的墊子並排，中心在 x＝±CX。臉上的位置用 (u 右, v 下) 公尺，再照這一回合的角度和偏移轉到墊子上。
const CX = 4.9, HALF = 4, SPD = 4, GRIP = 12, BUMP = 0.7, STAG = 0.35, PUSH = 0.5;             /* 墊子中心、墊子半寬、走路速度、起步煞車的快慢、多近算撞到、踉蹌幾秒、彈開幾公尺 */
const LOOK0 = 4, LOOK = 3.2, COVER = 0.8, WAVE = 6, GAP = 0.9, OPEN = 1.05, HOLD = 1.6;        /* 第一回合看幾秒、之後看幾秒、蓋布、一波、換人、掀布、兩張臉算完後停多久 */
const ACE = 0.45, NEAR = 0.9, OFF = 1.6, TWIST = 35 * Math.PI / 180, FULL = [20, 20, 35];      /* 準、近、偏的距離；放下時最多歪幾度；三張臉的滿分 */
const SWAPR = 0.75;                                                                             /* 離別片的正確位置多近才算「貼錯位置」 */
const Z0 = 4.75, Z1 = 5.95, XB = 5.0, ZT = 4.65, ZB = 5.6, ZS = 5.1;                                       /* 出發線、場邊等待線；頂著五官的人最遠能走到離墊子中心多遠（可以走出墊子一點點）；掀布時大家圍到墊子邊看 */
const PH = { LOOK: 0, COVER: 1, W1: 2, GAP: 3, W2: 4, SHOW: 5 };
const SIGN = ['おかめ', 'ひょっとこ', '校長'], TITLE = '福笑い';
// 三張臉：八片的正確位置 [u, v]，順序是 左眼、嘴、右眼、鼻、左眉、右眉、特徵一、特徵二；ex 是特徵 [手機上的大字, 名稱, 有沒有分左右]
const FACES = [
  { at: [[-1.25, -0.55], [0, 1.85], [1.25, -0.55], [0, 0.5], [-1.05, -1.95], [1.05, -1.95], [-2, 0.95], [2, 0.95]], ex: [['腮', '腮紅', 1], ['腮', '腮紅', 1]] },
  { at: [[-1.2, -0.55], [0.95, 1.7], [1.25, -0.45], [0, 0.45], [-1.25, -1.95], [1.3, -1.7], [-2.2, 1.95], [-0.35, 2.75]], ex: [['結', '頭巾的結', 0], ['鬍', '山羊鬍', 0]] },
  { at: [[-1.2, -0.6], [0, 2.25], [1.2, -0.6], [0, 0.2], [-1.25, -1.85], [1.25, -1.85], [0, 1.25], [0, 3.35]], ex: [['鬍', '八字鬍', 0], ['領', '領帶', 0]] },
];
const BASE = [['眼', '眼睛', 1], ['嘴', '嘴巴', 0], ['眼', '眼睛', 1], ['鼻', '鼻子', 0], ['眉', '眉毛', 1], ['眉', '眉毛', 1]], PAIR = [2, -1, 0, -1, 5, 4, 7, 6]; // PAIR：左右成對的另一片
const VERDICT = ['歪', '偏', '近', '準', '貼錯位置', '貼到外面了'];

export default {
  id: 'face', name: '蒙眼貼臉', tag: '憑記憶貼五官', mode: 'stick', btn: ['貼', ''], secs: 74, time: 'dusk', at: '19:40', place: { x: 0, z: 0, ry: 0 }, open: true, replay: false,
  how: '先記住臉。蓋上布以後，憑記憶把五官放回去',
  awards: [['神之手', 'fwAce', 3, n => `${n} 片貼得很準`], ['歪臉獎', 'fwOff', 2, n => `${n} 片歪到天邊`], ['貼錯位置獎', 'fwSwap', 1, n => `把五官貼到別人的位置 ${n} 次`], ['擋路獎', 'fwBump', 3, n => `蓋著布撞到人 ${n} 次`]],

  make(env) {
    const { K, ps, team, rng } = env, N = ps.length, n = team.map(t => Math.max(1, t.length)), P = n.map(k => Math.min(2 * k, 8)), KM = Math.max(...P), Z = v => ps.map(() => v), idx = ps.map(p => team[p.team].indexOf(p)), cx = t => (t ? CX : -CX);
    const home = p => { const m = n[p.team], j = idx[p.i], h = Math.ceil(m / 2), k = m > 4 ? (j < h ? j * 2 : (j - h) * 2 + 1) : j; return [cx(p.team) + (k - (m - 1) / 2) * Math.min(2, 7.2 / m), Z1]; }; // 場邊等待的位子：前半和後半的隊友錯開站，等的人才不會擠在同一頭
    // ph：0 看、1 蓋布、2 第一波、3 換人、4 第二波、5 掀布。th／ox／oz 這張臉轉幾度、偏多少。pc[隊][片] 每一片：i 誰的、w 哪一波、tx/tz 正確位置、x/z 放在哪、rot 角度、s 0 還沒出場／1 頂在頭上／2 放好了、at 放下的時間、lit 亮起來的時間、v 幾分、g 判定字（VERDICT 的編號）
    // 選手：on 頭上頂著第幾片（-1 沒有）、go 自動走去場邊或出發線、stag 踉蹌剩幾秒
    const st = { t: 0, r: 0, ph: 0, pt: 0, len: LOOK0, end: 0, n: [...n], P: [...P], th: 0, ox: 0, oz: 0, pc: [[], []], lit: 0, step: 0, pts: [0, 0], got: [-1, -1], tot: 0, hist: [], x: ps.map(p => home(p)[0]), z: Z(Z1), h: Z(0), vx: Z(0), vz: Z(0), on: Z(-1), go: Z(1), gx: Z(0), gz: Z(0), wait: Z(0), stag: Z(0), bumps: Z(0), last: Z(-1), ev: [] };
    const sum = Z(0), err = [0, 0], cnt = [0, 0], cool = Z(0), bt = ps.map(() => ({ s: rng(), x: 0, z: 0, at: 9, k: -1, w: 0 })), S2 = rng() < 0.5 ? 1 : -1, S3 = rng() < 0.5 ? 1 : -1; let eid = 0;
    const log = { v: [0, 0, 0, 0], faces: [], out: 0, swap: 0 }; // 平衡測試用的統計，畫面不讀
    const ev = (k, x, z, i = -1) => { st.ev.push({ id: ++eid, k, x, z, i }); if (st.ev.length > 16) st.ev.shift(); };
    const mine = (i, w) => st.pc[ps[i].team].findIndex(q => q.i === i && q.w === w), word = k => (k < 6 ? BASE[k] : FACES[st.r].ex[k - 6]);
    const label = k => { const w = word(k); if (!w[2]) return w[1]; const [ax, az] = spot(k), [bx, bz] = spot(PAIR[k]), side = Math.abs(ax - bx) > Math.abs(az - bz) ? (ax < bx ? '左邊' : '右邊') : az < bz ? '上面' : '下面'; return `${side}的${w[1]}`; }; // 臉橫躺的時候兩隻眼睛是一上一下，照畫面上看到的講
    const spot = k => { const [u, v] = FACES[st.r].at[k], c = Math.cos(st.th), s = Math.sin(st.th); return [st.ox + u * c - v * s, st.oz + u * s + v * c]; }; // 這一片在墊子上的正確位置（離墊子中心）
    const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const line = w => { for (const p of ps) { const i = p.i; st.go[i] = 1; st.wait[i] = 0; [st.gx[i], st.gz[i]] = home(p); } for (const t of [0, 1]) { const L = shuffle(st.pc[t].filter(q => q.w === w)); L.forEach((q, j) => { st.gx[q.i] = cx(t) + (j - (L.length - 1) / 2) * 2.05; st.gz[q.i] = Z0; }); } }; // 這一波的人站到出發線，左右順序打亂
    const deal = () => { // 發這一回合的五官：第一波前一半、第二波後一半；五到八人的隊，每回合輪流換誰多貼一片
      st.th = st.r === 1 ? (S2 * Math.PI) / 9 : st.r === 2 ? (S3 * Math.PI) / 2 : 0; st.ox = st.r === 1 ? S2 * 0.6 : 0; st.oz = st.r === 1 ? -0.25 : 0; st.lit = 0; st.got = [-1, -1]; st.tot = 0; st.last.fill(-1);
      for (const t of [0, 1]) { const k0 = n[t] > 4 ? st.r * (8 - n[t] || 3) : st.r; st.pc[t] = Array.from({ length: P[t] }, (_, k) => { const [x, z] = spot(k), m = team[t]; return { k, i: m.length ? m[(k + k0) % m.length].i : 0, w: k < P[t] / 2 ? 1 : 2, tx: x, tz: z, x, z, rot: st.th, s: 0, at: -1, lit: -1, v: 0, d: 0, g: 0 }; }); }
      line(1);
    };
    const phase = (ph, len) => { st.ph = ph; st.pt = 0; st.len = len; env.pads(); };
    const wave = w => { // 一波開始：五官到頭上，電腦選手想一下「我記得在哪裡」
      for (const t of [0, 1]) for (const q of st.pc[t]) if (q.w === w) {
        q.s = 1; st.on[q.i] = q.k; st.go[q.i] = 0; st.x[q.i] = st.gx[q.i]; st.z[q.i] = st.gz[q.i]; st.vx[q.i] = st.vz[q.i] = 0; const p = ps[q.i], b = bt[q.i]; env.fx(p, 'go', '換你！'); if (!p.bot) continue;
        let k = q.k; if (b.s < 0.5 && rng() < 0.06) k = PAIR[k] >= 0 && PAIR[k] < P[t] ? PAIR[k] : (k + 1 + Math.floor(rng() * (P[t] - 1))) % P[t]; const [gx, gz] = spot(k), e = K.lerp(0.86, 0.3, b.s) * [1, 1.2, 1.35][st.r]; b.x = cx(t) + K.clamp(gx + K.gauss(rng) * e, -XB, XB); b.z = K.clamp(gz + K.gauss(rng) * e, -ZT, ZB - 0.4); b.at = WAVE * (0.45 + rng() * 0.45); b.w = rng() * 6; b.sp = 0.7 + rng() * 0.3;
      }
    };
    const place = (p, auto) => { // 放下：位置就是腳下，角度隨機歪一點
      const i = p.i, t = p.team, q = st.pc[t][st.on[i]]; if (!q) return; q.s = 2; q.x = st.x[i] - cx(t); q.z = st.z[i]; q.at = st.t; q.rot = st.th + (rng() * 2 - 1) * TWIST; q.d = Math.hypot(q.x - q.tx, q.z - q.tz); q.v = q.d <= ACE ? 3 : q.d <= NEAR ? 2 : q.d <= OFF ? 1 : 0; q.g = q.v;
      let o = 9; for (let k = 0; k < 8; k++) if (k !== q.k) { const [a, b] = spot(k); o = Math.min(o, Math.hypot(q.x - a, q.z - b)); } q.sw = q.d > NEAR && o < q.d && o <= SWAPR; if (q.sw) q.g = 4; else if (Math.abs(q.x) > HALF + 0.1 || Math.abs(q.z) > HALF + 0.1) q.g = 5;
      st.on[i] = -1; st.last[i] = q.k; st.go[i] = 1; st.wait[i] = 0.4; [st.gx[i], st.gz[i]] = home(p); st.vx[i] = st.vz[i] = 0; ev('put', st.x[i], st.z[i], i); env.sfx('soft'); env.sfx('pop'); env.pop(p, auto ? '時間到' : '貼！', ''); env.fx(p, auto ? 'go' : 'good', auto ? '自動貼上' : '貼上了！'); env.pads();
    };
    const light = k => { // 掀布以後一片一片亮
      for (const t of [0, 1]) { const q = st.pc[t][k]; if (!q) continue; q.lit = st.t; const p = ps[q.i]; sum[q.i] += q.v; err[t] += q.d; cnt[t]++; log.v[q.v]++; if (q.sw) log.swap++; if (q.g === 5) log.out++; if (q.v === 3) env.note(p, 'fwAce'); if (!q.v) env.note(p, 'fwOff'); if (q.sw) env.note(p, 'fwSwap'); env.fx(p, q.v >= 2 ? 'good' : 'bad', VERDICT[q.g]); if (q.v === 3) env.sfx('ding'); else if (!q.v || q.sw) env.sfx('boing'); }
      env.sfx('clack'); env.pads();
    };
    const total = () => { const g = [0, 1].map(t => Math.round((FULL[st.r] * st.pc[t].reduce((s, q) => s + q.v, 0)) / (3 * P[t]))); st.got = g; st.pts[0] += g[0]; st.pts[1] += g[1]; st.tot = st.t; log.faces.push(...g.map(v => v / FULL[st.r])); env.sfx(g[0] === g[1] ? 'ding' : 'good'); if (g[0] !== g[1]) for (const p of team[g[0] > g[1] ? 0 : 1]) env.fx(p, 'good', '這張贏了！'); st.hist.push({ th: st.th, ox: st.ox, oz: st.oz, got: [...g], pc: st.pc.map(a => a.map(q => ({ k: q.k, x: q.x, z: q.z, rot: q.rot, v: q.v }))) }); };
    deal(); for (const p of ps) { st.x[p.i] = st.gx[p.i]; st.z[p.i] = st.gz[p.i]; }
    return {
      st, log, get over() { return st.end > 0 && st.t >= st.end; },
      hud() { const o = { a: st.pts[0], b: st.pts[1], unit: '分', say: '', tone: '' }; if (st.end) return o; if (st.ph === PH.LOOK) { o.say = st.pt > 2.6 ? '' : st.pt < 1.1 ? (st.r === 2 ? '最後一張　35分' : `第${'一二三'[st.r]}張臉`) : '記住位置'; o.tone = 'yel'; } else if (st.ph === PH.W1 && st.pt < 1) o.say = '第一波'; else if (st.ph === PH.W2 && st.pt < 1) o.say = '第二波'; return o; },
      pad(p) {
        const i = p.i, t = p.team, o = { mode: 'stick', a: '貼', b: '' }, a = mine(i, 1), b = mine(i, 2), L = label, q = st.pc[t];
        if (st.end) return { ...o, big: '完', tone: 'win', hint: '三張臉都貼完了' };
        if (st.ph === PH.SHOW) { let w = null; for (const k of [a, b]) if (k >= 0) { if (q[k].lit < 0) { w = null; break; } if (!w || q[k].v < w.v) w = q[k]; } if (!w) return { ...o, big: '看', tone: '', hint: '掀開了，看大螢幕' }; const s = L(w.k); return w.v === 3 ? { ...o, big: '準', tone: 'win', hint: `${s}：很準！` } : w.v === 2 ? { ...o, big: '近', tone: 'next', hint: `${s}：差一點點` } : w.sw ? { ...o, big: w.v ? '偏' : '歪', tone: w.v ? '' : 'stop', hint: `${s}：貼到別人的位置了` } : w.v ? { ...o, big: '偏', tone: '', hint: `${s}：有點偏` } : { ...o, big: '歪', tone: 'stop', hint: `${s}：歪到別的地方去了` }; }
        if (st.on[i] >= 0) return { ...o, big: word(st.on[i])[0], tone: 'go', hint: `把${L(st.on[i])}頂到位置上，按黃鍵貼` };
        if (st.ph <= PH.COVER) { const k = a >= 0 ? a : b, w2 = a >= 0 && b >= 0 ? `，下一波換${L(b)}` : a < 0 ? '，你是第二波' : ''; return k < 0 ? { ...o, big: '看', tone: '', hint: '記住這張臉' } : { ...o, big: word(k)[0], tone: 'next', hint: `你負責${word(k)[2] ? '畫面' : ''}${L(k)}。記住它在哪裡${w2}` }; }
        if (b >= 0 && q[b].s === 0) return a >= 0 ? { ...o, big: '好', tone: '', hint: `貼好了。下一波換${L(b)}` } : { ...o, big: '等', tone: '', hint: `下一波換你貼${L(b)}，先記好位置` };
        return { ...o, big: '好', tone: '', hint: '貼好了' };
      },
      input(p, e) { if (e.k === 'a' && e.d && !st.end && (st.ph === PH.W1 || st.ph === PH.W2) && st.on[p.i] >= 0 && st.stag[p.i] <= 0) place(p); },
      bot(p, dt) {
        const i = p.i, b = bt[i]; p.an.x = p.an.y = 0; if (st.on[i] < 0 || (st.ph !== PH.W1 && st.ph !== PH.W2)) return; b.w += dt;
        const dx = b.x - st.x[i], dz = b.z - st.z[i], d = Math.hypot(dx, dz); if (d > 0.12) { const a = Math.atan2(dx, dz) + Math.sin(b.w * 2.3) * 0.35 * Math.min(1, d), m = Math.min(1, d * 1.6 + 0.15) * b.sp; p.an.x = Math.sin(a) * m; p.an.y = -Math.cos(a) * m; } // 看不到路，走得歪歪扭扭
        if (st.pt >= b.at && d < 0.3) this.input(p, { k: 'a', d: 1 });
      },
      update(dt) {
        st.t += dt; if (st.end) return; st.pt += dt; const free = st.ph === PH.W1 || st.ph === PH.W2;
        for (const p of ps) {
          const i = p.i, c = cx(p.team); cool[i] = Math.max(0, cool[i] - dt); if (st.stag[i] > 0) st.stag[i] = Math.max(0, st.stag[i] - dt);
          if (st.go[i]) { if (st.wait[i] > 0) { st.wait[i] -= dt; st.vx[i] = st.vz[i] = 0; continue; } const dx = st.gx[i] - st.x[i], dz = st.gz[i] - st.z[i], d = Math.hypot(dx, dz), left = st.ph === PH.GAP ? st.len - st.pt - 0.12 : 9, sp = Math.max(6, d / Math.max(0.05, left)), m = Math.min(d, sp * dt); if (d > 1e-3) { st.x[i] += (dx / d) * m; st.z[i] += (dz / d) * m; } st.vx[i] = d > 0.02 ? (dx / d) * sp : 0; st.vz[i] = d > 0.02 ? (dz / d) * sp : 0; st.h[i] = K.angDamp(st.h[i], d > 0.05 ? Math.atan2(dx, dz) : Math.PI, 14, dt); continue; } // 自動走回場邊／出發線
          if (!free) continue;
          if (st.stag[i] > 0) { const f = Math.exp(-dt * 5); st.vx[i] *= f; st.vz[i] *= f; } else { const m = Math.max(1, Math.hypot(p.an.x, p.an.y)), ax = (p.an.x / m) * SPD, az = (-p.an.y / m) * SPD, e = 1 - Math.exp(-dt * GRIP); st.vx[i] += (ax - st.vx[i]) * e; st.vz[i] += (az - st.vz[i]) * e; if (Math.hypot(ax, az) > 0.4) st.h[i] = K.angDamp(st.h[i], Math.atan2(ax, az), 10, dt); }
          st.x[i] = K.clamp(st.x[i] + st.vx[i] * dt, c - XB, c + XB); st.z[i] = K.clamp(st.z[i] + st.vz[i] * dt, -ZT, ZB);
        }
        if (free) for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { // 兩個看不見的人撞在一起
          if (st.on[i] < 0 || st.on[j] < 0 || cool[i] > 0 || cool[j] > 0) continue; let dx = st.x[j] - st.x[i], dz = st.z[j] - st.z[i], d = Math.hypot(dx, dz); if (d >= BUMP) continue; if (d < 1e-3) { dx = 1; dz = 0; d = 1; } const v = (PUSH * 5) / (1 - Math.exp(-5 * STAG)) / 2 * 1.2;
          for (const [a, s] of [[i, -1], [j, 1]]) { st.vx[a] = (dx / d) * v * s; st.vz[a] = (dz / d) * v * s; st.stag[a] = STAG; cool[a] = STAG + 1.1; st.bumps[a]++; env.note(ps[a], 'fwBump'); env.pop(ps[a], '好痛！', 'bad'); env.fx(ps[a], 'bad', '撞到人！'); } env.sfx('bump'); env.sfx('boing'); ev('bump', (st.x[i] + st.x[j]) / 2, (st.z[i] + st.z[j]) / 2, i);
        }
        if (free) { if (st.pt >= WAVE) for (const p of ps) if (st.on[p.i] >= 0) place(p, 1); if (st.on.every(k => k < 0) && st.pt < WAVE - 0.7) st.pt = WAVE - 0.7; } // 全部放好了就不用乾等
        if (st.ph === PH.SHOW) { while (st.lit < KM && st.pt >= OPEN + st.lit * st.step) { light(st.lit); st.lit++; } if (!st.tot && st.pt >= OPEN + KM * st.step + 0.35) total(); }
        if (st.pt < st.len) return;
        if (st.ph === PH.LOOK) { phase(PH.COVER, COVER); env.sfx('whoosh'); env.sfx('flip'); }
        else if (st.ph === PH.COVER) { wave(1); phase(PH.W1, WAVE); env.sfx('whistle'); }
        else if (st.ph === PH.W1) { line(2); phase(PH.GAP, GAP); }
        else if (st.ph === PH.GAP) { wave(2); phase(PH.W2, WAVE); env.sfx('whistle'); }
        else if (st.ph === PH.W2) { st.step = K.clamp(2.8 / KM, 0.35, 0.65); for (const p of ps) { st.gz[p.i] = ZS; } phase(PH.SHOW, OPEN + KM * st.step + 0.35 + HOLD); env.sfx('taiko'); env.sfx('whoosh'); }
        else if (st.r >= 2) { st.end = st.t + 0.3; env.pads(); } else { st.r++; deal(); phase(PH.LOOK, LOOK); env.sfx('flip'); }
      },
      // 同分比平均每一片差幾公尺（兩隊人數不同時片數也不同，所以用平均不用總和）
      score() { const e = t => (cnt[t] ? err[t] / cnt[t] : 9), [a, b] = st.pts, tie = a === b && a > 0 && Math.abs(e(0) - e(1)) > 1e-6; return { team: st.pts.map((v, t) => v - (a === b && a > 0 ? e(t) * 0.01 : 0)), show: st.pts.map(String), unit: tie ? '同分，比誰貼得準' : '分', eps: 1e-8, stat: new Map(ps.map((p, i) => [p, sum[i]])), statUnit: '分', statName: '貼了' }; },
    };
  },

  view(V, game, env) {
    const { U, T, G, mx } = V, { ps, team } = env, N = ps.length, st0 = game.st, PI = Math.PI, HP = PI / 2, TAU = PI * 2, FC = V.FACE, SC = 1.22, FL = 0.16, RED = '#e2362a', BLUE = '#2456a6', GOLD = '#ffd23f', INK = '#231a1c', TC = [RED, '#fbf8f0'], ELEV = 1.03, MAXN = Math.max(team[0].length, team[1].length);
    const v = new T.Vector3(), w = new T.Vector3(), M = new T.Matrix4(), Q = new T.Quaternion(), S = new T.Vector3(), C = new T.Color(), FQ = new T.Quaternion(), junk = [], keep = m => (junk.push(m), m), sg = t => (t ? 1 : -1), cx = t => sg(t) * CX;
    const flat = g => g.rotateX(-HP), basic = o => keep(new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false, ...o })), mark = o => basic({ toneMapped: true, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, ...o });
    const canvas = (W, h, fn) => { const c = document.createElement('canvas'); c.width = W; c.height = h; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round'; fn(g, W, h); const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
    const lit = (map, key, o = {}) => keep(V.toy({ vertexColors: false, map, roughness: 0.9, rim: 0.1, key: 'fw' + key, fsN: 'totalEmissiveRadiance += diffuseColor.rgb * .26;', ...o })); // 天黑了，紙和布自己亮一點
    const inst = (g, m, n, cast = false) => { const e = new T.InstancedMesh(g, m, n); e.frustumCulled = false; e.castShadow = cast; e.receiveShadow = false; e.count = 0; e.setColorAt(0, C.set('#ffffff')); return V.add(e); }, put = (m, x, y, z, s, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(v.set(x, y, z), Q, typeof s === 'number' ? S.setScalar(s) : s)); if (c) m.setColorAt(m.count, C.set(c)); m.count++; };
    V.stage.time('dusk', { az: 22, el: 56, sun: '#fff0dc', si: 2.5, glow: [-100, 6], env: 0.55, ex: 1.1 }); V.root.position.y = FL; V.root.updateMatrixWorld(true); V.light(0, 0, 13); // 球場大燈從觀眾這邊打過去；整塊紅毛毯墊高，草才不會穿出來

    // ───── 五官：全部以「公尺」為單位畫，中心在 (0, 0)，大小不超過一個圓盤（半徑 0.65） ─────
    const el = (g, x, y, a, b, c, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.fill(); }, oval = (g, x, y, a, b, lw, c = INK, r = 0) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.ellipse(x, y, a, b, r, 0, TAU); g.stroke(); };
    const pen = (g, lw, c, fn, fill) => { g.beginPath(); fn(g); if (fill) { g.fillStyle = fill; g.fill(); } if (lw) { g.strokeStyle = c; g.lineWidth = lw; g.stroke(); } };
    const flip = (g, s, fn) => { g.save(); g.scale(s, 1); fn(); g.restore(); };
    const dots = (g, clip, r = 0.13, gap = 0.44) => { g.save(); g.beginPath(); clip(g); g.fillStyle = '#ffffff'; g.fill(); g.clip(); for (let a = -12; a < 13; a++) for (let b = -12; b < 13; b++) el(g, (a + (b & 1) / 2) * gap, b * gap * 0.8, r, r, '#2f6fd6'); g.restore(); pen(g, 0.07, INK, clip); }; // 豆絞り：白底藍點的手拭巾
    const ART = [
      (g, k) => { // おかめ
        const s = k === 0 || k === 4 || k === 6 ? -1 : 1;
        if (k === 0 || k === 2) flip(g, s, () => { pen(g, 0.05, INK, q => { q.moveTo(-0.52, 0.08); q.quadraticCurveTo(-0.05, -0.46, 0.56, 0.2); q.quadraticCurveTo(0, -0.12, -0.52, 0.08); }, INK); pen(g, 0.05, INK, q => { q.moveTo(0.46, 0.06); q.lineTo(0.62, 0.02); }); });
        else if (k === 1) { pen(g, 0.05, '#a3101c', q => { q.moveTo(-0.42, -0.02); q.quadraticCurveTo(-0.2, -0.3, 0, -0.15); q.quadraticCurveTo(0.2, -0.3, 0.42, -0.02); q.quadraticCurveTo(0, 0.48, -0.42, -0.02); }, '#e5202e'); pen(g, 0.06, '#a3101c', q => { q.moveTo(-0.42, -0.02); q.quadraticCurveTo(0, 0.12, 0.42, -0.02); }); el(g, -0.12, 0.16, 0.09, 0.045, 'rgba(255,255,255,.7)', -0.2); }
        else if (k === 3) { for (const s2 of [-1, 1]) { el(g, s2 * 0.13, 0.12, 0.075, 0.05, INK); pen(g, 0.06, '#c98a86', q => { q.moveTo(s2 * 0.3, -0.04); q.quadraticCurveTo(s2 * 0.42, 0.14, s2 * 0.24, 0.2); }); } pen(g, 0.06, '#c98a86', q => { q.moveTo(-0.12, 0.26); q.quadraticCurveTo(0, 0.33, 0.12, 0.26); }); }
        else if (k < 6) { el(g, 0, 0, 0.42, 0.24, 'rgba(45,34,46,.35)', s * 0.16); el(g, 0, 0, 0.35, 0.18, '#2d222e', s * 0.16); }
        else { el(g, 0, 0, 0.58, 0.54, 'rgba(255,120,150,.45)'); el(g, 0, 0, 0.45, 0.42, '#ff7d9b'); }
      },
      (g, k) => { // ひょっとこ：一大一小的凸眼、一高一低的粗眉、嘟到一邊的嘴
        if (k === 0) { el(g, 0, 0, 0.56, 0.56, '#ffffff'); oval(g, 0, 0, 0.56, 0.56, 0.09); oval(g, 0, 0, 0.4, 0.4, 0.03, 'rgba(35,26,28,.25)'); el(g, 0.14, 0.1, 0.2, 0.22, INK); el(g, 0.07, 0.02, 0.06, 0.06, '#ffffff'); }
        else if (k === 2) { el(g, 0, 0, 0.36, 0.33, '#ffffff'); oval(g, 0, 0, 0.36, 0.33, 0.09); el(g, 0.05, 0.07, 0.12, 0.13, INK); el(g, 0.01, 0.02, 0.04, 0.04, '#ffffff'); for (const y of [0.45, 0.55]) pen(g, 0.045, '#b5703c', q => { q.moveTo(-0.24, y - 0.02); q.quadraticCurveTo(0, y + 0.08, 0.24, y - 0.02); }); }
        else if (k === 1) { pen(g, 0.07, INK, q => { q.moveTo(-0.52, -0.3); q.quadraticCurveTo(-0.05, -0.16, 0.24, -0.27); q.lineTo(0.3, 0.27); q.quadraticCurveTo(-0.05, 0.14, -0.5, 0.36); q.closePath(); }, '#e8916a'); for (const x of [-0.3, -0.08, 0.12]) pen(g, 0.04, 'rgba(120,40,30,.55)', q => { q.moveTo(x, -0.18); q.quadraticCurveTo(x + 0.08, 0.02, x, 0.2); }); el(g, 0.3, 0, 0.21, 0.31, '#e0402e'); oval(g, 0.3, 0, 0.21, 0.31, 0.07); el(g, 0.33, 0, 0.09, 0.16, '#4a1216'); }
        else if (k === 3) { el(g, 0, 0, 0.44, 0.36, '#ee9f74'); pen(g, 0.08, INK, q => { q.moveTo(-0.4, -0.12); q.quadraticCurveTo(-0.52, 0.34, -0.12, 0.3); q.quadraticCurveTo(0, 0.38, 0.12, 0.3); q.quadraticCurveTo(0.52, 0.34, 0.4, -0.12); }); for (const s of [-1, 1]) el(g, s * 0.17, 0.16, 0.08, 0.06, INK); el(g, -0.1, -0.14, 0.13, 0.08, 'rgba(255,255,255,.6)', -0.4); }
        else if (k === 4) pen(g, 0.04, INK, q => { q.moveTo(-0.6, 0.24); q.quadraticCurveTo(-0.28, -0.46, 0.5, -0.12); q.quadraticCurveTo(0.62, 0.02, 0.5, 0.12); q.quadraticCurveTo(-0.12, -0.08, -0.36, 0.34); q.closePath(); }, INK);
        else if (k === 5) pen(g, 0.04, INK, q => { q.moveTo(-0.52, 0.2); q.quadraticCurveTo(-0.6, 0.02, -0.46, -0.04); q.lineTo(0.42, -0.26); q.quadraticCurveTo(0.6, -0.2, 0.52, -0.02); q.closePath(); }, INK);
        else if (k === 6) { for (const [x, y, r] of [[-0.3, -0.18, -0.7], [-0.16, 0.3, 0.9], [0.3, 0.2, 0.2]]) { g.save(); g.translate(x, y); g.rotate(r); dots(g, q => q.ellipse(0, 0, 0.32, 0.17, 0, 0, TAU), 0.06, 0.2); g.restore(); } dots(g, q => q.ellipse(0, 0.02, 0.19, 0.17, 0, 0, TAU), 0.055, 0.18); }
        else { pen(g, 0.03, INK, q => { q.moveTo(-0.3, -0.36); q.quadraticCurveTo(0, -0.22, 0.3, -0.36); q.quadraticCurveTo(0.26, 0.14, 0.06, 0.5); q.lineTo(0, 0.3); q.lineTo(-0.1, 0.48); q.quadraticCurveTo(-0.28, 0.1, -0.3, -0.36); }, INK); for (const x of [-0.12, 0.04]) pen(g, 0.035, '#6b5a5c', q => { q.moveTo(x, -0.2); q.lineTo(x * 0.8, 0.16); }); }
      },
      (g, k) => { // 校長：圓眼鏡、灰粗眉、八字鬍、紅領帶
        const s = k === 0 || k === 4 ? -1 : 1, GR = '#8b8f9a';
        if (k === 0 || k === 2) { el(g, 0, 0, 0.54, 0.54, '#e9f6ff'); pen(g, 0, '', q => { q.moveTo(-0.42, 0.02); q.lineTo(-0.02, -0.44); q.lineTo(0.16, -0.42); q.lineTo(-0.38, 0.2); }, 'rgba(255,255,255,.95)'); oval(g, 0, 0, 0.54, 0.54, 0.12, '#3a2a1c'); el(g, 0, 0.06, 0.13, 0.16, INK); el(g, -0.04, 0, 0.045, 0.05, '#ffffff'); flip(g, s, () => pen(g, 0.08, INK, q => { q.moveTo(-0.24, -0.16); q.quadraticCurveTo(0.02, -0.24, 0.28, -0.06); })); }
        else if (k === 1) { pen(g, 0.1, '#a8483c', q => { q.moveTo(-0.44, 0.12); q.quadraticCurveTo(0, -0.18, 0.44, 0.12); }); pen(g, 0.06, '#d08a70', q => { q.moveTo(-0.2, 0.3); q.quadraticCurveTo(0, 0.36, 0.2, 0.3); }); }
        else if (k === 3) { pen(g, 0.09, '#b8743f', q => { q.moveTo(-0.06, -0.42); q.quadraticCurveTo(-0.42, 0.22, -0.26, 0.3); q.quadraticCurveTo(0, 0.44, 0.26, 0.3); q.quadraticCurveTo(0.42, 0.22, 0.16, -0.05); }, '#f7b98a'); for (const s2 of [-1, 1]) el(g, s2 * 0.12, 0.26, 0.06, 0.04, '#8a4a2a'); }
        else if (k === 4 || k === 5) flip(g, s, () => { pen(g, 0.05, '#5b5f6b', q => { q.moveTo(-0.56, 0.12); for (const [x, y] of [[-0.46, -0.16], [-0.26, -0.1], [-0.18, -0.28], [0.02, -0.16], [0.14, -0.3], [0.28, -0.1], [0.5, -0.16], [0.58, 0.14]]) q.lineTo(x, y); q.quadraticCurveTo(0, 0.02, -0.56, 0.12); }, GR); });
        else if (k === 6) { for (const s2 of [-1, 1]) flip(g, s2, () => { pen(g, 0.05, '#5b5f6b', q => { q.moveTo(0, -0.16); q.quadraticCurveTo(0.34, -0.26, 0.46, 0.08); q.quadraticCurveTo(0.52, 0.2, 0.63, 0.06); q.quadraticCurveTo(0.6, 0.4, 0.34, 0.3); q.quadraticCurveTo(0.1, 0.22, 0, 0.06); q.closePath(); }, GR); pen(g, 0.03, '#d5d8e0', q => { q.moveTo(0.1, -0.06); q.quadraticCurveTo(0.32, -0.04, 0.4, 0.18); }); }); }
        else { pen(g, 0.06, '#8f1a14', q => { q.moveTo(-0.17, -0.22); q.lineTo(0.17, -0.22); q.lineTo(0.27, 0.36); q.lineTo(0, 0.6); q.lineTo(-0.27, 0.36); q.closePath(); }, '#e2362a'); pen(g, 0.06, '#8f1a14', q => { q.moveTo(-0.22, -0.56); q.lineTo(0.22, -0.56); q.lineTo(0.15, -0.24); q.lineTo(-0.15, -0.24); q.closePath(); }, '#e2362a'); pen(g, 0.07, GOLD, q => { q.moveTo(-0.2, 0.08); q.lineTo(0.2, -0.06); q.moveTo(-0.24, 0.32); q.lineTo(0.25, 0.14); }); }
      },
    ];
    // 臉的底：輪廓、頭髮、耳朵，跟誰都沒關係的部分
    const SKIN = ['#fffaf4', '#f6b98a', '#ffd3ab'], BG = [['#7fd0c4', '#6bbfb3'], ['#ffc94d', '#f8b52f'], ['#8fb8ee', '#7aa6e2']];
    const HEAD = [
      g => { // 下膨れ：越下面越胖的白臉，中分的黑髮
        pen(g, 0.09, '#120e14', q => { q.moveTo(-2.35, 1.7); q.bezierCurveTo(-3.35, -0.6, -2.9, -3.55, 0, -3.6); q.bezierCurveTo(2.9, -3.55, 3.35, -0.6, 2.35, 1.7); q.closePath(); }, '#241d2a');
        pen(g, 0.09, INK, q => { q.moveTo(0, -3.0); q.bezierCurveTo(-1.5, -2.75, -2.15, -1.7, -2.3, -0.5); q.bezierCurveTo(-3.15, 0.5, -3.1, 3.4, 0, 3.45); q.bezierCurveTo(3.1, 3.4, 3.15, 0.5, 2.3, -0.5); q.bezierCurveTo(2.15, -1.7, 1.5, -2.75, 0, -3.0); }, SKIN[0]);
        for (const s of [-1, 1]) flip(g, s, () => { for (const k of [0, 0.32, 0.64]) pen(g, 0.045, 'rgba(255,255,255,.22)', q => { q.moveTo(0.25 + k * 0.4, -3.3 + k * 0.1); q.bezierCurveTo(1.6 + k, -3.1 + k * 0.3, 2.35 + k * 0.4, -1.9, 2.5 + k * 0.45, -0.3); }); });
        pen(g, 0.05, 'rgba(210,150,150,.5)', q => { q.moveTo(-0.5, 2.85); q.quadraticCurveTo(0, 3.05, 0.5, 2.85); });
      },
      g => { // 尖下巴、包著豆絞り手拭巾
        pen(g, 0.09, INK, q => { q.moveTo(-2.45, -0.9); q.bezierCurveTo(-2.75, 1.4, -1.7, 3.5, -0.2, 3.55); q.bezierCurveTo(1.5, 3.5, 2.8, 1.5, 2.45, -0.9); q.bezierCurveTo(1.6, -3.2, -1.6, -3.2, -2.45, -0.9); }, SKIN[1]);
        el(g, -1.75, 0.75, 0.55, 0.4, 'rgba(226,80,60,.28)'); el(g, 1.75, 0.6, 0.55, 0.4, 'rgba(226,80,60,.28)');
        dots(g, q => { q.moveTo(-2.35, 1.95); q.bezierCurveTo(-3.6, -0.4, -3.1, -3.75, 0, -3.75); q.bezierCurveTo(3.1, -3.75, 3.6, -0.4, 2.35, 1.95); q.bezierCurveTo(2.5, 0.6, 2.4, -0.4, 2.15, -1.25); q.bezierCurveTo(1.4, -2.95, -1.4, -2.95, -2.15, -1.25); q.bezierCurveTo(-2.4, -0.4, -2.5, 0.6, -2.35, 1.95); });
        for (const s of [-1, 1]) pen(g, 0.05, 'rgba(60,80,130,.4)', q => { q.moveTo(s * 0.5, -3.55); q.quadraticCurveTo(s * 0.3, -3.1, s * 0.55, -2.7); });
      },
      g => { // 光頭發亮、兩側灰髮、西裝領口
        pen(g, 0.09, INK, q => { q.moveTo(-3.6, 3.95); q.quadraticCurveTo(-3.3, 2.95, -1.3, 2.6); q.lineTo(1.3, 2.6); q.quadraticCurveTo(3.3, 2.95, 3.6, 3.95); q.closePath(); }, '#31456e'); pen(g, 0.07, INK, q => { q.moveTo(-1.1, 2.55); q.lineTo(0, 3.95); q.lineTo(1.1, 2.55); q.closePath(); }, '#ffffff');
        for (const s of [-1, 1]) { el(g, s * 2.62, -0.2, 0.42, 0.62, SKIN[2]); oval(g, s * 2.62, -0.2, 0.42, 0.62, 0.09); pen(g, 0.06, '#d08a60', q => { q.moveTo(s * 2.62, -0.5); q.quadraticCurveTo(s * 2.85, -0.2, s * 2.6, 0.08); }); }
        pen(g, 0.09, INK, q => { q.moveTo(-2.45, -1.0); q.bezierCurveTo(-2.5, -4.6, 2.5, -4.6, 2.45, -1.0); q.bezierCurveTo(2.6, 1.6, 1.7, 3.05, 0, 3.05); q.bezierCurveTo(-1.7, 3.05, -2.6, 1.6, -2.45, -1.0); }, SKIN[2]);
        for (const s of [-1, 1]) flip(g, s, () => pen(g, 0.07, '#5b5f6b', q => { q.moveTo(2.12, 0.2); q.quadraticCurveTo(2.05, -0.9, 1.9, -1.5); q.quadraticCurveTo(2.5, -1.9, 2.75, -1.3); q.quadraticCurveTo(3.15, -1.2, 2.95, -0.8); q.quadraticCurveTo(2.75, -0.75, 2.5, -0.75); q.closePath(); }, '#a9adb8')); el(g, -0.95, -2.75, 0.62, 0.24, 'rgba(255,255,255,.85)', -0.42); el(g, -0.15, -3.15, 0.14, 0.09, 'rgba(255,255,255,.85)');
        for (const y of [-2.55]) pen(g, 0.045, 'rgba(190,120,80,.6)', q => { q.moveTo(-0.1, y + 0.15); q.quadraticCurveTo(0.6, y - 0.02, 1.2, y + 0.18); });
      },
    ];
    const ground = (g, r) => { // 墊子的底紋：青海波、市松、麻葉，都是日本布的老花樣
      g.fillStyle = BG[r][0]; g.fillRect(-4, -4, 8, 8); g.strokeStyle = g.fillStyle = BG[r][1]; g.lineWidth = 0.05;
      if (r === 0) for (let b = -9; b < 11; b++) for (let a = -7; a < 8; a++) { const x = (a + (b & 1) / 2) * 1.0, y = b * 0.5; g.fillStyle = BG[r][0]; g.beginPath(); g.arc(x, y, 0.5, 0, TAU); g.fill(); for (const q of [0.47, 0.32, 0.17]) { g.beginPath(); g.arc(x, y, q, 0, TAU); g.stroke(); } }
      else if (r === 1) { for (let a = -5; a < 5; a++) for (let b = -5; b < 5; b++) if ((a + b) & 1) g.fillRect(a * 0.8, b * 0.8, 0.8, 0.8); }
      else for (let b = -6; b < 7; b++) for (let a = -5; a < 6; a++) { const x = (a + (b & 1) / 2) * 1.2, y = b * 1.04; for (let k = 0; k < 6; k++) { const q = (k * PI) / 3 + PI / 6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(q) * 0.69, y + Math.sin(q) * 0.69); g.moveTo(x, y); g.lineTo(x + Math.cos(q + PI / 6) * 0.4, y + Math.sin(q + PI / 6) * 0.4); g.lineTo(x + Math.cos(q) * 0.69, y + Math.sin(q) * 0.69); g.stroke(); } }
      g.lineWidth = 0.22; g.strokeStyle = '#fff8e6'; g.strokeRect(-3.89, -3.89, 7.78, 7.78); g.lineWidth = 0.05; g.strokeStyle = '#c33a2c'; g.strokeRect(-3.72, -3.72, 7.44, 7.44);
    };
    const faceOn = (g, r, P) => { HEAD[r](g); for (let k = P; k < 8; k++) { g.save(); g.translate(...FACES[r].at[k]); ART[r](g, k); g.restore(); } }; // 前 P 片給玩家貼，其他的本來就印在臉上
    const paper = (g, r, k) => { el(g, 0, 0, 0.66, 0.66, SKIN[r]); oval(g, 0, 0, 0.64, 0.64, 0.035, 'rgba(60,30,30,.28)'); ART[r](g, k); };
    const baseC = new Map(), base = (r, t) => { const P = st0.P[t], s = game.st, key = `${r}|${P}|${s.th}`; if (!baseC.has(key)) baseC.set(key, lit(canvas(1024, 1024, g => { g.scale(128, 128); g.translate(4, 4); ground(g, r); g.translate(s.ox, s.oz); g.rotate(s.th); faceOn(g, r, P); }), 'base')); return baseC.get(key); };
    const floors = [0, 1].map(t => { const m = V.mesh(flat(new T.PlaneGeometry(8, 8)), base(0, t), { cast: false }); m.position.set(cx(t), 0.045, 0); return m; });
    const CELL = 1.5, atlas = (r, disc) => canvas(1024, 512, g => { for (let k = 0; k < 8; k++) { g.save(); g.translate(128 + (k % 4) * 256, 128 + (k >> 2) * 256); g.scale(256 / CELL, 256 / CELL); disc ? paper(g, r, k) : ART[r](g, k); g.restore(); } }), AT = [0, 1, 2].map(r => [0, 1].map(d => lit(atlas(r, d), 'art', { transparent: true, alphaTest: 0.02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
    const cellG = Array.from({ length: 8 }, (_, k) => { const g = flat(new T.PlaneGeometry(CELL, CELL)), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, (u.getX(i) + (k % 4)) / 4, (u.getY(i) + 1 - (k >> 2)) / 2); return g; });

    // ───── 場地：紅毛毯、金屏風、門松、鏡餅、達摩、風箏 ─────
    const daruma = (k, x, z, s, ry = 0) => k.at(mx(x, 0, z, 0, ry, 0, s), q => { q.add('gloss', G.puff(0.5, 3, 0.02, 1), mx(0, 0.47, 0, 0, 0, 0, 1, 0.98, 0.95), '#e0281c', { ao: 0.25 }); q.add('matte', G.ball(0.37, 20, 14), mx(0, 0.56, 0.17, 0, 0, 0, 1, 0.82, 0.86), '#ffe9cf'); for (const e of [-1, 1]) { q.add('gloss', G.ball(0.12, 14, 10), mx(e * 0.155, 0.6, 0.43, 0, e * 0.3, 0, 1, 1.05, 0.5), '#ffffff'); q.add('gloss', G.ball(0.055, 10, 8), mx(e * 0.15, 0.6, 0.495, 0, 0, 0, 1, 1.1, 0.5), INK); q.add('matte', G.cap(0.045, 0.2, 4, 8), mx(e * 0.17, 0.79, 0.4, 0, 0, HP + e * 0.35), INK); q.add('matte', G.cap(0.035, 0.12, 4, 8), mx(e * 0.2, 0.42, 0.43, 0, 0, HP - e * 0.7), INK); } q.add('gloss', G.cap(0.03, 0.1, 4, 8), mx(0, 0.39, 0.47, 0, 0, HP), '#c3281e'); for (const e of [-1, 1]) q.add('gloss', G.tor(0.13, 0.025, 6, 18), mx(e * 0.24, 0.17, 0.37, 0.5, e * 0.5), GOLD); });
    const kado = (k, x, z, s = 1) => k.at(mx(x, 0, z, 0, 0, 0, s), q => { q.add('matte', G.cyl(0.42, 0.4, 0.62, 24), mx(0, 0.31, 0), '#d8b067', { ao: 0.2 }); for (const y of [0.16, 0.42]) q.add('matte', G.tor(0.425, 0.035, 8, 26), mx(0, y, 0, HP), '#9a7434'); // 門松：三根斜切的竹子、松枝、紅白的梅
      [[0, 1.75, -0.05], [-0.2, 1.4, 0.1], [0.2, 1.15, 0.12]].forEach(([a, h, b]) => { q.add('gloss', G.cyl(0.125, 0.125, h, 16), mx(a, 0.5 + h / 2, b), '#3fa65a', { top: '#6cc672' }); for (const y of [0.45, 0.8]) q.add('gloss', G.tor(0.127, 0.014, 6, 18), mx(a, 0.5 + h * y, b, HP), '#2d8145'); q.add('matte', G.cyl(0.115, 0.115, 0.02, 18), mx(a, 0.5 + h + 0.035, b + 0.02, 0.72, 0, 0, 1, 1, 1.35), '#f5efc4'); });
      for (let i = 0; i < 14; i++) q.add('matte', G.cone(0.09, 0.5, 6), mx(Math.cos(i * 0.45) * 0.33, 0.78 + (i % 3) * 0.07, Math.sin(i * 0.45) * 0.33, Math.sin(i * 0.45) * 0.8, 0, -Math.cos(i * 0.45) * 0.8), i % 2 ? '#1f7a46' : '#2f9a56'); for (let i = 0; i < 5; i++) q.add('gloss', G.ball(0.075, 10, 8), mx(-0.28 + i * 0.14, 0.72 + (i % 2) * 0.12, 0.4), i % 2 ? '#ffffff' : '#ef3b52'); });
    const BZ = -7.0, NP = 6, PW = 1.3;
    V.kit(k => {
      k.add('matte', G.box(26, FL + 0.04, 18, 0.04), mx(0, -FL / 2 - 0.02, -0.4), '#c43028'); for (const s of [-1, 1]) { k.add('matte', G.box(26, 0.05, 0.3, 0.02), mx(0, 0.0, -0.4 + s * 8.8), '#ffd98a'); k.add('matte', G.box(8.3, 0.1, 8.3, 0.05), mx(s * CX, -0.02, 0), '#8a4a26'); }
      for (let i = 0; i < NP; i++) k.at(mx((i - (NP - 1) / 2) * PW * 0.97, 0, BZ, 0, i % 2 ? 0.24 : -0.24), q => { q.add('gloss', G.box(PW, 2.5, 0.08, 0.02), mx(0, 1.27, 0), '#f3b82c', { top: '#ffe08a' }); for (const e of [-1, 1]) q.add('gloss', G.box(0.07, 2.56, 0.12, 0.02), mx((e * PW) / 2, 1.28, 0), '#2a1a16'); for (const y of [0.04, 2.52]) q.add('gloss', G.box(PW, 0.08, 0.12, 0.02), mx(0, y, 0), '#2a1a16'); for (let j = 0; j < 3; j++) q.add('matte', G.puff(0.2 + j * 0.05, 1, 0.1, i + j), mx(-0.3 + j * 0.28, 0.32 + (j % 2) * 0.14, 0.05, 0, 0, 0, 1, 0.8, 0.12), j % 2 ? '#2f8a4e' : '#1f6f42'); });
      for (const s of [-1, 1]) { kado(k, s * 5.4, BZ + 0.2, 1.15); kado(k, s * 10.6, BZ + 0.6, 1); daruma(k, s * 7.1, BZ + 0.3, 1.25, -s * 0.12); daruma(k, s * 8.35, BZ + 0.5, 0.95, -s * 0.2); daruma(k, s * 9.35, BZ + 0.6, 0.7, -s * 0.2); daruma(k, s * 10.9, 3.4, 0.9, -s * 0.5); }
      k.at(mx(0, 0, BZ + 1.25, 0, 0, 0, 1.1), q => { q.add('matte', G.box(1.3, 0.12, 1.0, 0.03), mx(0, 0.5, 0), '#e6c088'); q.add('matte', G.box(0.95, 0.46, 0.75, 0.03), mx(0, 0.23, 0), '#d9ab6c'); q.add('matte', G.cyl(0.13, 0.13, 0.02, 20), mx(0, 0.25, 0.385, HP), '#7a4d26'); q.add('matte', G.box(1.05, 0.02, 0.9, 0.01), mx(0, 0.575, 0, 0, PI / 4, 0, 0.8), '#ffffff'); // 鏡餅：三方上面兩層麻糬、一顆橘子、紙垂
        q.add('gloss', G.puff(0.46, 3, 0.01, 1), mx(0, 0.77, 0, 0, 0, 0, 1, 0.5, 1), '#fffdf8', { ao: 0.12 }); q.add('gloss', G.puff(0.34, 3, 0.01, 2), mx(0, 1.05, 0, 0, 0, 0, 1, 0.5, 1), '#fffdf8', { ao: 0.12 }); q.add('gloss', G.ball(0.16, 16, 12), mx(0, 1.33, 0, 0, 0, 0, 1.05, 0.9, 1.05), '#ff8d1f'); q.add('matte', G.cone(0.1, 0.1, 6), mx(0.05, 1.49, 0, 0, 0, -0.6), '#2f8a4e'); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) q.add('matte', G.box(0.13, 0.14, 0.02, 0.005, 1), mx(s * (0.44 + (i % 2) * 0.07), 0.5 - i * 0.13, 0.52), '#ffffff'); });
    });
    const sign = (m, x, y, z, W, h, rx = 0) => { const e = V.mesh(new T.PlaneGeometry(W, h), m, { cast: false }); e.position.set(x, y, z); e.rotation.x = rx; return e; };
    const board = (txt, W, h, bg, fg, px = 0.66) => canvas(W, h, g => { g.fillStyle = bg; g.fillRect(0, 0, W, h); g.lineWidth = h * 0.06; g.strokeStyle = fg; g.strokeRect(h * 0.08, h * 0.08, W - h * 0.16, h - h * 0.16); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 ${Math.round(h * px)}px "YDH"`; g.fillText(txt, W / 2, h * 0.53, W - h * 0.4); });
    sign(lit(board(TITLE, 1024, 300, '#fff8e8', '#c3281e', 0.74), 'sign'), 0, 2.05, BZ + 0.36, 4.3, 1.26, -0.35);
    const plateM = SIGN.map(s => lit(board(s, 640, 176, '#fff3d6', '#2a1a16'), 'sign')), plates = [0, 1].map(t => { V.kit(k => { k.add('matte', G.box(2.5, 0.78, 0.09, 0.03), mx(cx(t), 0.62, -4.96, -0.5), '#8a4a26'); for (const e of [-1, 1]) k.add('matte', G.box(0.1, 0.5, 0.1, 0.02), mx(cx(t) + e * 0.9, 0.2, -5.0), '#6b3a1e'); }); return sign(plateM[0], cx(t), 0.66, -4.9, 2.36, 0.66, -0.5); });
    // 風箏：長方形的和風箏，有兩條長尾巴
    const kiteT = [['福', '#fff8e8', '#d42a22'], ['', '#2f6fd6', '#ffffff'], ['', '#e2362a', '#ffd23f']].map(([s, bg, fg], i) => lit(canvas(256, 340, g => { g.fillStyle = bg; g.fillRect(0, 0, 256, 340); g.strokeStyle = INK; g.lineWidth = 12; g.strokeRect(6, 6, 244, 328); g.fillStyle = fg; if (s) { g.font = '900 210px "YDH"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 128, 178); } else if (i === 1) { for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) { g.beginPath(); g.arc(64 + x * 64 + (y & 1) * 32 - 16, 60 + y * 56, 26, PI, 0); g.lineWidth = 9; g.strokeStyle = fg; g.stroke(); } } else { g.beginPath(); g.arc(128, 170, 78, 0, TAU); g.fill(); } }), 'kite', { side: T.DoubleSide }));
    const kites = kiteT.map((m, i) => { const g = V.add(new T.Group()), a = new T.Mesh(new T.PlaneGeometry(2.4, 3.2), m); g.add(a); const tm = keep(new T.MeshStandardMaterial({ color: '#fff8e8', side: T.DoubleSide, emissive: '#fff8e8', emissiveIntensity: 0.2 })); for (const s of [-1, 1]) { const b = new T.Mesh(new T.PlaneGeometry(0.18, 3), tm); b.position.set(s * 0.8, -3, 0); b.rotation.z = s * 0.12; g.add(b); } g.position.set([-9.5, 9.5, 14][i], [8.4, 9.4, 11.5][i], [-15, -16, -20][i]); return g; });

    // ───── 包袱巾：綠底白色唐草 ─────
    const karakusa = canvas(1024, 1024, g => {
      g.fillStyle = '#188a4a'; g.fillRect(0, 0, 1024, 1024); g.strokeStyle = '#fffdf4'; g.lineCap = 'round';
      const curl = (x, y, a, s, d) => { g.save(); g.translate(x, y); g.rotate(a); g.scale(s, s * d); g.lineWidth = 15; g.beginPath(); for (let i = 0; i <= 44; i++) { const q = i / 44, r = 66 * (1 - q) ** 0.8 + 5, b = q * TAU * 1.55 + PI; const px = 66 + Math.cos(b) * r, py = Math.sin(b) * r; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); g.fillStyle = '#fffdf4'; g.beginPath(); g.arc(66, 0, 11, 0, TAU); g.fill(); g.restore(); }; // 一個捲捲的藤蔓
      const tile = (ox, oy) => { for (const [x, y, a, m] of [[128, 128, 0.3, 1], [384, 128, 2.0, -1], [128, 384, 3.6, -1], [384, 384, 5.2, 1]]) { g.save(); g.translate(ox + x, oy + y); g.rotate(a); g.scale(1, m); g.lineWidth = 14; g.beginPath(); g.moveTo(-118, 50); g.bezierCurveTo(-60, -60, 40, 70, 118, -40); g.stroke(); curl(-40, 4, -1.9, 0.92, 1); curl(18, 10, 1.1, 0.95, -1); curl(70, 6, -0.9, 0.6, 1); curl(-92, 18, 2.2, 0.55, -1); g.restore(); } };
      for (let a = -1; a < 3; a++) for (let b = -1; b < 3; b++) tile(a * 512, b * 512);
    }); karakusa.wrapS = karakusa.wrapT = T.RepeatWrapping; karakusa.repeat.set(1.5, 1.5);
    const CG = 26, CW = 8.7, clothM = lit(karakusa, 'cloth', { side: T.DoubleSide, roughness: 0.75 }), cloths = [0, 1].map(t => { const m = V.mesh(flat(new T.PlaneGeometry(CW, CW, CG, CG)), clothM); m.position.set(cx(t), 0, 0); m.frustumCulled = false; m.userData.b = m.geometry.attributes.position.array.slice(); m.userData.s = ''; return m; });
    const drape = (m, open, u) => { // u 0～1：蓋上（open 0）從後面一路鋪過來；掀開（open 1）前緣先飛起來、整塊往後抽走
      const key = open + '|' + u.toFixed(3); if (m.userData.s === key) return; m.userData.s = key; const p = m.geometry.attributes.position, b = m.userData.b, a = p.array;
      for (let i = 0; i < b.length; i += 3) { const x = b[i], z = b[i + 2], f = (z + CW / 2) / CW, r = Math.sin(x * 1.9 + z * 0.7), q = open ? 1 - U.easeIO(U.sat(u * 1.5 - (1 - f) * 0.5)) : U.easeOut(U.sat(u * 1.45 - f * 0.45)), o = 1 - q; a[i] = x * (1 - o * 0.28) + Math.sin(z * 2 + u * 9) * 0.16 * o; a[i + 1] = 0.09 + (open ? Math.sin(o * PI) * 2.6 + o * 1.4 : o * o * 3.6 + Math.sin(o * PI) * 0.7) + (r * 0.32 + Math.sin(x * 3.1 - u * 14) * 0.18) * Math.min(1, o * 3) * (0.35 + 0.65 * Math.abs(Math.sin(u * PI))) + 0.012 * r * q; a[i + 2] = U.lerp(-CW / 2 - 1.3 + f * 0.8, z, q); }
      p.needsUpdate = true; m.geometry.computeVertexNormals();
    };

    // ───── 五官圓盤、判定字、名條、分數 ─────
    const discs = inst(G.cyl(0.7, 0.7, 0.05, 36), keep(V.toy({ vertexColors: false, roughness: 0.6, key: 'fwdisc', fsN: 'totalEmissiveRadiance += diffuseColor.rgb * .16;' })), 16, true), PM = [0, 1].map(t => Array.from({ length: st0.P[t] }, (_, k) => { const m = V.mesh(cellG[k], AT[0][1], { cast: false }); m.receiveShadow = false; return m; }));
    const WORDS = VERDICT.map((s, i) => { const c = ['#ff5a4a', '#ffffff', '#ffe27a', GOLD, '#ff8ad0', '#7fd8ff'][i], L = [...s].length, W = L * 190 + 60; return { m: basic({ depthTest: false, map: canvas(W, 250, g => { g.font = '900 180px "YDH"'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 42; g.strokeStyle = i === 3 ? '#a3101c' : '#2b1a12'; g.strokeText(s, W / 2, 132); g.fillStyle = c; g.fillText(s, W / 2, 132); }) }), a: W / 250, h: L > 1 ? 0.62 : 0.98 }; });
    const tagM = ps.map(p => basic({ depthTest: false, map: canvas(320, 72, g => { g.fillStyle = p.team ? '#ffffff' : RED; g.strokeStyle = p.team ? BLUE : '#ffffff'; g.lineWidth = 6; g.beginPath(); g.roundRect(4, 4, 312, 64, 30); g.fill(); g.stroke(); g.fillStyle = p.team ? BLUE : '#ffffff'; g.font = '900 42px "YDH","Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(p.name, 160, 38, 280); }) }));
    const upG = new T.PlaneGeometry(1, 1), up = (m, o) => { const e = V.mesh(upG, m, { cast: false }); e.receiveShadow = false; e.renderOrder = o; e.visible = false; return e; }, WM = PM.map(a => a.map(() => up(WORDS[0].m, 12))), TM = PM.map(a => a.map((_, k) => up(tagM[0], 11)));
    const numC = [0, 1].map(() => { const c = document.createElement('canvas'); c.width = 512; c.height = 280; const t = keep(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; return { c, t, m: up(basic({ map: t, depthTest: false }), 14), s: '' }; }), number = (q, t, s, win) => { const key = s + '|' + win; if (q.s === key) return; q.s = key; const g = q.c.getContext('2d'); g.clearRect(0, 0, 512, 280); g.lineJoin = 'round'; g.beginPath(); g.roundRect(16, 16, 480, 248, 60); g.fillStyle = t ? '#ffffff' : RED; g.fill(); g.lineWidth = 16; g.strokeStyle = win ? GOLD : t ? BLUE : '#ffffff'; g.stroke(); g.fillStyle = t ? BLUE : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 190px "YDH Num"'; g.fillText('+' + s, 205, 150, 270); g.font = '900 110px "YDH"'; g.fillText('分', 410, 166); q.t.needsUpdate = true; };

    // ───── 選手：蒙眼布、腳下的圈、星星；兩個黑衣人（黑子）負責蓋布和掀布 ─────
    const ringF = inst(flat(new T.CircleGeometry(0.72, 36)), mark({ opacity: 0.32, polygonOffsetFactor: -9 }), 16), ringO = inst(flat(new T.RingGeometry(0.7, 0.9, 40)), mark({ opacity: 0.9, polygonOffsetFactor: -10 }), 16), ringI = inst(flat(new T.RingGeometry(0.74, 0.86, 40)), mark({ opacity: 1, polygonOffsetFactor: -12 }), 16), glow = inst(flat(new T.RingGeometry(0.76, 0.86, 40)), mark({ opacity: 0.95, polygonOffsetFactor: -14 }), 20), stars = inst(new T.OctahedronGeometry(0.15, 0), keep(V.toy({ vertexColors: false, color: GOLD, roughness: 0.3, emissive: '#b07a00', emissiveIntensity: 0.9, key: 'fwstar' })), 48), ALL = [discs, ringF, ringO, ringI, glow, stars];
    const HK = [1.12, 1.17, 1.11, 1.1, 1.1, 1.2, 1.09, 1.11, 1.16, 1.26], bandG = new Map(), band = s => { if (bandG.has(s)) return bandG.get(s); const g = new T.CylinderGeometry(1, 1, 0.17, 40, 1, true), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getX(i), p.getZ(i)), r = 0.335 * U.lerp(1.07, HK[s] + 0.05, U.smooth(0.5, 1.1, Math.abs(a))); p.setX(i, Math.sin(a) * r * 1.07); p.setZ(i, Math.cos(a) * r); } g.computeVertexNormals(); const k = keep(T.mergeGeometries([g.toNonIndexed(), ...[-1, 1].map(e => { const b = new T.BoxGeometry(0.1, 0.34, 0.02).toNonIndexed(); b.applyMatrix4(mx(e * 0.07, -0.16, -0.335 * (HK[s] + 0.09), 0.3, 0, e * 0.35)); return b; })].map(q => { for (const n of Object.keys(q.attributes)) if (n !== 'position' && n !== 'normal') q.deleteAttribute(n); return q; }))); bandG.set(s, k); return k; };
    const bandM = ['#d6241a', '#ffffff'].map((c, t) => keep(V.toy({ vertexColors: false, color: c, roughness: 0.8, side: T.DoubleSide, key: 'fwband' })));
    const A = ps.map((p, i) => { const a = V.actor(p), b = new T.Mesh(band(a.style), bandM[p.team]); b.position.y = 0.285; b.castShadow = true; b.visible = false; a.bones[2].add(b); const s = new T.Mesh(cellG[0], AT[0][1]); s.visible = false; s.rotation.set(HP, 0, 0); a.bones[2].add(s); return { a, b, s, ph: i * 1.7, bump: 0, bt: 9 }; });
    const KU = [0, 1].map(t => { const a = V.npc(8); for (let i = 0; i < 10; i++) a.pal[i].set(i === 3 || i === 8 ? '#4a4760' : '#35324a'); a.pal[0].set('#2c2a36'); a.tm.color.set('#22202b'); a.fm.visible = false; const k = new V.Kit(3); k.add('matte', new T.SphereGeometry(0.42, 22, 14), mx(0, 0.31, -0.02, 0, 0, 0, 1.02, 1, 1), '#35324a'); k.add('matte', G.box(0.5, 0.42, 0.03, 0.012), mx(0, 0.2, 0.41, -0.06), '#4d4a66'); a.bones[2].add(k.build(V.M)); a.g.scale.setScalar(SC); return a; });
    const bundle = [0, 1].map(t => { const g = V.add(new T.Group()), a = new T.Mesh(G.ball(0.46, 20, 14), clothM); a.scale.set(1, 0.8, 1); a.position.y = 0.36; a.castShadow = true; g.add(a); for (const s of [-1, 1]) { const e = new T.Mesh(G.cone(0.13, 0.5, 10), clothM); e.position.set(s * 0.22, 0.78, 0); e.rotation.z = -s * 1.0; g.add(e); } g.position.set(cx(t) + sg(t) * 2.95, 0, -5.2); return g; });
    let panels = null; const mkPanels = st => { // 結果畫面：三張成品轉正，像得獎作品一樣排在後面
      panels = [0, 1].flatMap(t => st.hist.map((h, r) => { const c = Math.cos(h.th), s = Math.sin(h.th), m = keep(new T.MeshStandardMaterial({ roughness: 0.9, map: canvas(512, 600, g => { g.fillStyle = t ? '#ffffff' : RED; g.fillRect(0, 0, 512, 600); g.save(); g.beginPath(); g.rect(14, 14, 484, 484); g.clip(); g.translate(256, 256); g.scale(60.5, 60.5); ground(g, r); faceOn(g, r, st.P[t]); for (const q of h.pc[t]) { const x = q.x - h.ox, z = q.z - h.oz; g.save(); g.translate(x * c + z * s, -x * s + z * c); g.rotate(q.rot - h.th); paper(g, r, q.k); g.restore(); } g.restore(); g.fillStyle = t ? BLUE : '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '400 84px "YDH Num"'; g.fillText(String(h.got[t]), 235, 552); g.font = '900 50px "YDH"'; g.fillText('分', 310, 556); }) })); m.emissive.set('#ffffff'); m.emissiveMap = m.map; m.emissiveIntensity = 0.28; const e = V.mesh(new T.PlaneGeometry(1.95, 2.285), m); e.userData = { t, r }; return e; }));
    };

    let clock = 0, seen = -1, wasRes = false, tot = 0, litN = 0, ky = 0; const RX = [[-0.9, 0.6], [0.5, -1.5], [0.7, 1.2], [-1.4, -1.2], [1.6, 1.6], [-0.3, 2.4], [1.9, -0.6], [-1.9, 1.9]];
    return {
      update(st, dt, mode, info = {}) {
        const res = mode === 'result', rest = mode === 'title' || mode === 'try', live = !res && !rest, ph = st.ph, play = dt > 0 && live; clock += dt; for (const m of ALL) m.count = 0; Q.identity(); FQ.copy(V.root.quaternion).invert().multiply(V.stage.views[0].cam.quaternion);
        if (res && !panels && st.hist.length) mkPanels(st); if (res !== wasRes) { wasRes = res; litN = 0; }
        for (const e of st.ev) if (e.id > seen) { seen = e.id; if (!play) continue; const q = V.w(e.x, 0.15, e.z, w), pp = ps[e.i]; if (e.k === 'put') { V.fx.dust(q.x, q.y, q.z, 8, { v: 1.8, s: 0.16 }); V.fx.ring(q.x, q.z, pp.team ? '#ffffff' : '#ff8a7a', 1.3, FL + 0.16, 0.4); } else { V.fx.pop(q.x, q.y + 1.9, q.z, GOLD, 18, { v: 4, s: 0.09 }); V.fx.dust(q.x, q.y, q.z, 8, { v: 2.2 }); V.dir.shake(0.16); } }
        const look = live && ph === PH.LOOK, cover = live && ph >= PH.COVER && ph <= PH.W2, show = live && ph === PH.SHOW, su = show ? st.pt / 0.85 : 0;
        // 墊子上的臉、布
        for (const t of [0, 1]) { plates[t].material = plateM[st.r]; const F = floors[t]; F.visible = !res; F.material = base(st.r, t); const c = cloths[t]; c.visible = res || cover || (show && su < 1); if (c.visible) drape(c, show ? 1 : 0, show ? U.sat(su) : ph === PH.COVER ? U.sat(st.pt / COVER) : 1); }
        // 每一片五官
        for (const t of [0, 1]) for (const q of st.pc[t]) {
          const m = PM[t][q.k], wm = WM[t][q.k], tm = TM[t][q.k], k = q.k, p = ps[q.i]; wm.visible = tm.visible = false; m.visible = !res; if (res) continue; let x = cx(t) + q.x, z = q.z, y = 0.05 + k * 0.005, s = 1, rot = q.rot, disc = 1, tag = 0;
          if (rest) { const [a, b] = RX[(k + t * 3) % 8], u = clock * 0.9 + k * 1.3 + t * 2, j = Math.max(0, Math.sin(u)); x = cx(t) + q.tx * 0.35 + a + Math.sin(u * 0.5) * 0.35; z = q.tz * 0.35 + b + Math.cos(u * 0.43) * 0.3; y += j * 0.35; rot = Math.sin(u * 0.7 + k) * 0.8; }
          else if (look || ph === PH.COVER) { disc = 0; x = cx(t) + q.tx; z = q.tz; rot = st.th; const f = Math.sin(st.pt * 7.5) * 0.5 + 0.5; if (look) { s = (0.98 + 0.2 * f) * U.back(U.sat(st.pt / 0.3 - k * 0.12)); y = 0.06; put(glow, x, 0.07, z, 0.95 + 0.12 * f, f > 0.4 ? '#ffffff' : GOLD); tag = p.bot ? 0 : 1; } else m.visible = st.pt < 0.3; }
          else if (q.s === 0) m.visible = false; else if (q.s === 1) { const d = A[q.i]; x = d.px ?? st.x[q.i]; z = d.pz ?? st.z[q.i]; y = d.dy ?? 2; rot = st.th + (d.tw || 0); s = 1.06; }
          else { const u = U.sat((st.t - q.at) / 0.22); if (!show) { y = U.lerp(2, 0.15, u * u); s = 1 + 0.25 * Math.sin(U.sat((st.t - q.at - 0.2) / 0.2) * PI); } else { const h = U.sat(st.pt / 0.75); y += 0.1 * (1 - h) + Math.sin(h * PI) * (0.9 + (k % 3) * 0.25); rot += Math.sin(h * PI) * 0.5 * (k % 2 ? 1 : -1); // 布被抽走，五官在原地彈一下、掉回臉上
              const l = q.lit < 0 ? -1 : st.t - q.lit; if (l >= 0) { const b = U.sat(l / 0.3); s = 1 + 0.45 * Math.sin(b * PI); y += 0.4 * Math.sin(b * PI); if (q.v === 0 || q.sw) rot += Math.sin(l * 34) * 0.35 * Math.max(0, 1 - l / 0.7); if (q.v === 3 && l < 1.6) put(glow, x, y + 0.04, z, 1 + 0.1 * Math.sin(l * 18), GOLD);
                const wu = l / 1.35; if (wu < 1) { const W = WORDS[q.g], e = U.back(U.sat(wu / 0.14)) * (wu > 0.85 ? (1 - wu) / 0.15 : 1); wm.visible = true; wm.material = W.m; wm.scale.set(W.a * W.h * e, W.h * e, 1); wm.position.set(x, 1.1, Math.max(z - 0.62, -3.35)); wm.quaternion.copy(FQ); tag = 1; } } } }
          m.material = AT[st.r][disc]; m.position.set(x, y + (disc ? 0.03 : 0), z); m.rotation.y = -rot; m.scale.setScalar(Math.max(0.01, s)); if (disc && m.visible) put(discs, x, y, z, s, t ? '#5b8fe0' : '#ff4a38');
          if (tag) { tm.visible = true; tm.material = tagM[q.i]; tm.scale.set(look ? 1.25 : 1.5, look ? 0.29 : 0.34, 1); tm.position.set(x, look ? 0.12 : 1.0, z + (look ? 0.72 : 0.78)); tm.quaternion.copy(FQ); }
        }
        if (play && show && st.lit !== litN) { litN = st.lit; for (const t of [0, 1]) { const q = st.pc[t][st.lit - 1]; if (!q) continue; V.w(cx(t) + q.x, 0.4, q.z, w); if (q.v === 3) V.fx.pop(w.x, w.y, w.z, '#ffe27a', 26, { v: 4.2, s: 0.09, up: 2 }); else if (!q.v) { V.fx.dust(w.x, w.y, w.z, 9, { v: 2 }); V.dir.shake(0.12); } } } if (!show) litN = 0;
        // 這張臉幾分
        for (const t of [0, 1]) { const q = numC[t], u = show && st.tot ? st.t - st.tot : -1; q.m.visible = u >= 0; if (u < 0) continue; const win = st.got[t] > st.got[1 - t]; number(q, t, st.got[t], win); const e = U.back(U.sat(u / 0.25)) * (win ? 1.12 + 0.05 * Math.sin(u * 12) : 0.9); q.m.scale.set(2.5 * e, 1.37 * e, 1); q.m.position.set(cx(t) + sg(t) * 2.75, 1.2, 3.35); q.m.quaternion.copy(FQ); }
        if (play && st.tot && st.tot !== tot) { tot = st.tot; const wn = st.got[0] === st.got[1] ? -1 : st.got[0] > st.got[1] ? 0 : 1; V.stage.flash(0.2); V.dir.shake(0.25); if (wn >= 0) { V.w(cx(wn), 2.5, 0, w); V.fx.confetti(w.x, w.y, w.z, 60, 7, { d: 7, up: 1.5 }); } }
        // 選手
        ps.forEach((p, i) => {
          const d = A[i], { a, b, s } = d, t = p.team, seed = i * 2.13, on = live && st.on[i] >= 0, act = live && (ph === PH.W1 || ph === PH.W2) && on; a.update(dt); a.g.scale.setScalar(SC); b.visible = s.visible = false; if (st.bumps[i] !== d.bump) { d.bump = st.bumps[i]; d.bt = 0; } d.bt += dt;
          if (res) {
            const own = team[t], j = own.indexOf(p), n = own.length, c = Math.min(4, n), r = Math.floor(j / 4), m = Math.min(4, n - r * 4), win = info.win < 0 || info.win === t, x = sg(t) * (3.3 + ((j % 4) - (m - 1) / 2) * (c > 3 ? 1.36 : 1.6)), z = 5.9 - r * 1.35; a.at(x, 0.02, z, 0);
            if (win) { a.cheer(5.5); a.face = FC.happy; } else { a.slump().j(1, -0.32).j(2, -0.5); a.face = FC.sad; s.visible = true; const h = st.hist[(i + 1) % Math.max(1, st.hist.length)] , r2 = h ? (i + 1) % st.hist.length : 0, k = [1, 0, 3, 2, 6][i % 5]; s.geometry = cellG[k]; s.material = AT[r2][1]; s.position.set(0.03 * Math.sin(seed), 0.27, 0.42); s.scale.setScalar(0.44); s.rotation.set(HP, (((i * 37) % 9) / 9 - 0.5) * 1.5, 0); } // 輸的：臉上被貼了一片歪掉的五官
            a.apply(dt); return;
          }
          let x = st.x[i], z = st.z[i], h = st.h[i], y = 0.03; const sp = live ? Math.hypot(st.vx[i], st.vz[i]) : 0; if (Math.abs(x - cx(t)) < HALF && z < HALF) y = 0.12; if (rest) h = 0; d.ph += sp * dt * (act ? 2.6 : 2.4);
          const tilt = look && st.r === 2 ? U.sat(st.pt / 0.5) * Math.sign(st.th) : look && st.r === 1 ? 0.3 * Math.sign(st.th) : 0;
          if (act) { // 蒙著眼睛，頂著五官，兩手往前摸
            b.visible = true; const st1 = st.stag[i] > 0, g = clock * 5 + seed, q = d.ph; if (st1) { a.shock(); a.r(0, 0, -0.12, -0.25, 0, Math.sin(clock * 30) * 0.2); a.kk = 40; a.face = FC.shock; }
            else { const m = U.sat(sp / 3); a.z().j(9, -Math.max(0, Math.sin(q)) * 0.95 * m, 0, 0.06).j(10, Math.max(0, Math.sin(q)) * 1.0 * m + 0.1).j(12, -Math.max(0, -Math.sin(q)) * 0.95 * m, 0, -0.06).j(13, Math.max(0, -Math.sin(q)) * 1.0 * m + 0.1).j(3, -1.45 + Math.sin(g) * 0.3, 0, 0.25 + Math.sin(g * 0.7) * 0.3).j(6, -1.45 - Math.sin(g) * 0.3, 0, -0.25 + Math.sin(g * 0.8 + 1) * 0.3).j(4, -0.15).j(7, -0.15).j(1, 0.16 * m, Math.sin(g * 0.5) * 0.12).j(2, -0.12, Math.sin(g * 0.45) * 0.12).r(0, -0.03 + Math.abs(Math.sin(q)) * 0.04 * m, 0, 0, 0, Math.sin(q) * 0.06 * m); a.kk = 22; a.face = FC.focus; }
          } else if (live && st.go[i] && st.wait[i] > 0) { a.squat(1).j(3, -0.6).j(6, -0.6); a.kk = 30; b.visible = true; a.face = FC.effort; } // 蹲下去貼好
          else if (sp > 1) { a.run(d.ph, U.sat(sp / 7) * 0.7 + 0.35, 0.25); a.face = FC.happy; if (sp > 9) y += Math.abs(Math.sin(d.ph)) * 0.15; }
          else if (show && st.tot) { const wn = st.got[t] >= st.got[1 - t]; if (wn) { a.cheer(7); a.face = FC.happy; } else { a.slump(); a.face = FC.dizzy; } } else if (show && st.pt > 0.5) { const l = Math.sin(clock * 9 + seed); a.idle(0.4).j(1, 0.25 + l * 0.08).j(2, -0.2, 0, l * 0.1).j(3, -0.9, 0, -0.35).j(6, -0.9, 0, 0.35).j(4, -1.2).j(7, -1.2); y += Math.max(0, l) * 0.06; a.kk = 18; a.face = FC.happy; } // 抱著肚子笑
          else if (tilt) { a.idle(0.3).j(1, 0, 0, tilt * 0.45).j(2, 0, 0, tilt * 0.8).r(0, 0, 0, 0, 0, tilt * 0.22).j(3, -0.2, 0, 0.5).j(6, -0.2, 0, -0.5); a.face = FC.focus; } // 臉橫躺，大家也跟著歪頭看
          else { a.idle(0.7); a.face = look ? FC.focus : FC.idle; if (cover && Math.sin(clock * 3 + seed) > 0.3) { y += Math.abs(Math.sin(clock * 7 + seed)) * 0.12; a.j(3, -0.3, 0, 1.6).j(6, -0.3, 0, -1.6); a.face = FC.happy; } }
          a.at(x, y, z, h); a.apply(dt); if (on) { const wob = Math.sin(clock * 6 + seed) * 0.05 * U.sat(sp / 2); d.px = x + Math.sin(d.ph) * 0.05; d.pz = z; d.tw = wob + (st.stag[i] > 0 ? Math.sin(clock * 34) * 0.4 : 0); d.dy = y + 1.93 + (a.style === 4 ? 0.24 : a.style === 3 ? 0.1 : a.style === 9 ? 0.06 : 0) + (st.stag[i] > 0 ? Math.sin((st.stag[i] / STAG) * PI) * 0.7 : Math.abs(Math.sin(d.ph)) * 0.04); }
          if (d.bt < 1.1 && live) for (let j = 0; j < 3; j++) { const g = clock * 7 + (j / 3) * TAU; put(stars, x + Math.cos(g) * 0.85, y + 2.15 + Math.sin(g * 2) * 0.08, z + Math.sin(g) * 0.85, 1.15); }
          const big = act ? 1 : 0.72; if (act || !p.bot) { put(ringO, x, (y > 0.1 ? 0.12 : 0.03) + 0.005, z, big, '#17305e'); put(ringI, x, (y > 0.1 ? 0.12 : 0.03) + 0.01, z, big, p.bot ? TC[t] : t ? '#ffffff' : '#ff3020'); if (act && !p.bot) put(ringF, x, 0.13, z, big, t ? '#ffffff' : '#ff5a48'); }
        });
        // 黑子：蓋布時往前撒、掀布時往後拉
        const pull = show ? U.sat(st.pt / 0.5) * (1 - U.sat((st.pt - 1.4) / 0.4)) : 0, thr = live && ph === PH.COVER ? Math.sin(U.sat(st.pt / COVER) * PI) : 0; KU.forEach((a, t) => { a.update(dt); a.g.visible = bundle[t].visible = true; const x = res ? sg(t) * 8.4 : cx(t) + sg(t) * 3.9; if (pull > 0.02) { a.pull(1, clock * 16); a.kk = 30; } else if (thr) { a.z().j(3, -2.6 * thr, 0, 0.3).j(6, -2.6 * thr, 0, -0.3).j(1, 0.3 * thr); a.kk = 30; } else if (show && st.tot) { a.idle(0.3).j(3, -1.3, 0, -0.5 - 0.3 * Math.sin(clock * 16)).j(6, -1.3, 0, 0.5 + 0.3 * Math.sin(clock * 16)); } else a.idle(0.4).j(1, 0.1); a.at(x, 0.02, res ? 4.4 : -5.25 - pull * 0.6, 0); a.apply(dt); bundle[t].visible = !cover && !res && !(show && st.pt < 0.8); });
        kites.forEach((g, i) => { g.rotation.set(0.1, Math.sin(clock * 0.5 + i) * 0.2, Math.sin(clock * 0.9 + i * 2) * 0.13); g.position.y = [8.4, 9.4, 11.5][i] + Math.sin(clock * 0.7 + i * 1.4) * 0.5; });
        if (panels) for (const m of panels) { m.visible = res; const { t, r } = m.userData; m.position.set(sg(t) * (1.2 + (t ? r : 2 - r) * 2.1), 3.15 + Math.sin(clock * 2 + r + t) * 0.03, 3.4); m.rotation.set(-0.06, 0, Math.sin(clock * 1.4 + r * 2 + t) * 0.025); }
        for (const m of ALL) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }
        V.world.excite = rest ? 0.12 : res ? 0.9 : show ? 1 : look ? 0.2 : 0.4;
      },
      cam(st, mode) {
        if (mode === 'result') { V.lens(12, 16, 0.1); return V.shot([0, 3.9, 19.6], [0, 2.55, 4.6], 34); }
        if (mode === 'title' || mode === 'try') { V.lens(17.5, 34, 0.05); const b = MAXN > 4 ? 1.14 : 1; return V.shot([0, 0.4 + 10 * b, 0.2 + 17 * b], [0, 0.4, 0.2], 36); }
        const top = st.ph === PH.SHOW, e = top ? 1.44 : ELEV, d = top ? 20.2 : 21.3, z = top ? 0.8 : 0.75; V.lens(d, 40, 0.02); return { ...V.shot([0, d * Math.sin(e), z + d * Math.cos(e)], [0, 0, z], 34), k: top ? 2.6 : 3.4 };
      },
      names: true, nameUp: p => (wasRes ? 0.02 : game.st.on[p.i] >= 0 ? 0.95 : 0.05), end() { for (const j of junk) j.dispose(); },
    };
  },
};
