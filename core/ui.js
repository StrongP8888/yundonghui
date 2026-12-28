// 大螢幕介面：疊在 3D 畫面上的 DOM。只負責畫，不管規則；host.js 告訴它現在是哪個畫面、數字是多少。
// 四種東西貫穿全部畫面：翻牌（數字、口令）、布條（宣布）、號碼布（人）、紙（說明與節目單）。
import { h, on, Flip, gesture, CHECK } from './parts.js';
import { track, LAP } from './world.js';
import { clamp } from './util.js';

const TN = ['紅隊', '白隊'], TC = ['r', 'w'], two = n => String(Math.max(0, n)).padStart(2, '0');
const cloth = (text, k) => h('div.cloth.' + (k === 1 ? 'w' : k === 0 ? 'r' : 'd'), h('span', text));
const drop = (e, d = 0) => { e.animate([{ transform: 'translateY(-135%) rotate(-2deg)' }, { transform: 'translateY(0) rotate(.7deg)', offset: 0.6 }, { transform: 'rotate(-.35deg)', offset: 0.8 }, { transform: 'none' }], { duration: 900, delay: d, easing: 'cubic-bezier(.3,.9,.4,1)', fill: 'backwards' }); return e; };
const rise = (e, d = 0) => { e.animate([{ transform: 'translateY(130%)' }, { transform: 'none' }], { duration: 480, delay: d, easing: 'cubic-bezier(.2,1.25,.4,1)', fill: 'backwards' }); return e; };

export class UI {
  constructor(root, act) {
    this.root = root; this.act = act; this.names = h('div'); this.names.id = 'names'; this.pops = h('div'); this.pops.id = 'pops'; this.pool = []; this.sec = null;
    this.wipeEl = h('div', h('i'), h('i'), h('i')); this.wipeEl.id = 'wipe';
    const B = (t, f) => on(h('button', t), f); this.bar = h('div', (this.bBot = B('加一個電腦選手', act.bot)), (this.bBack = B('返回', act.back)), (this.bMute = B('關聲音', act.mute)), B('全螢幕', act.full)); this.bar.id = 'bar';
    this.sound = on(h('button', '按一下打開聲音'), () => {}); this.sound.id = 'sound'; root.append(this.names, this.pops, this.sound, this.bar, this.wipeEl);
    let to = 0; addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; this.bar.classList.add('on'); clearTimeout(to); to = setTimeout(() => this.bar.classList.remove('on'), 2600); });
  }
  open(id, ...kids) { this.sec?.remove(); this.sec = h('section', ...kids); this.sec.id = id; this.root.insertBefore(this.sec, this.bar); this.u = null; return this.sec; }

  // ───── 大廳 ─────
  lobby({ code, url, qr, offline }) {
    const img = h('img.qr'); img.src = qr; img.alt = '加入用的 QR Code'; const f = [0, 1].map(() => new Flip('', '0')), pr = h('div.prompt'), warn = h('div.warn'); warn.hidden = true;
    const card = offline ? h('div.card.bib.offline', h('h2', '現在連不上手機'), h('p', offline), h('p', '可以先按 D 加電腦選手，看它們比'), on(h('button.btn', '再連一次'), () => this.act.retry())) : h('div.card.bib', h('h2', '手機掃描加入'), img, h('div.code', h('small', '房號'), new Flip('red', code).el), h('div.url', url.replace(/^https?:\/\//, '').replace(/#.*$/, '')));
    this.open('lobby', card, ...[0, 1].map(t => h('div.tally.' + TC[t], TN[t], f[t].el, h('span', '人'))), pr, warn); let key = '';
    this.u = ({ n, cap, ready, net }) => { n.forEach((v, t) => f[t].set(v)); const k = cap + '|' + ready; if (k !== key) { key = k; pr.textContent = !ready ? (offline ? '按 D 加電腦選手' : '等第一支手機加入') : cap ? `隊長 ${cap} 按手機上的「開始」` : '按 Enter 開始'; pr.classList.toggle('go', !!ready); } warn.hidden = !net; if (net) warn.textContent = net; };
  }
  // ───── 節目單 ─────
  menu({ menu, pages, code, qr, offline }) {
    const img = h('img'); img.src = qr; img.alt = '加入用的 QR Code'; const rows = menu.map(e => h('button.row' + (e.mod ? '' : '.all'), h('time', e.mod ? e.mod.at : ''), h('b', e.mod ? e.mod.name : e.name), h('em', e.mod ? e.mod.tag : e.tag))), lis = rows.map(r => h('li', r)), notes = (this.notes = pages.map(pg => (pg.note ? h('li.note', gesture(pg.mode || 'idle'), h('p', pg.note)) : null))), ol = h('ol', lis, notes), who = h('p');
    rows.forEach((r, i) => { r.type = 'button'; on(r, () => this.act.pick(i)); }); const tabs = pages.map((pg, i) => { const b = on(h('button', pages.length > 5 ? pg.name.replace(/場$/, '') : pg.name), () => this.act.tab(i)); b.type = 'button'; return b; }), how = h('div.how'), CN = n => (n <= 10 ? '零一二三四五六七八九十'[n] : n < 20 ? '十' + '零一二三四五六七八九'[n - 10] : String(n));
    this.open('menu', h('div.sheet', h('header' + (pages.length > 2 ? '.many' : ''), h('span', '節目單'), pages.length > 1 ? h('nav', tabs) : null), ol, h('footer', offline ? null : img, h('div', who, offline ? null : h('span', '晚到的人掃這裡，或輸入房號'), offline ? null : h('b', code)))), how); let s = -1, pg = -1;
    this.u = ({ sel, cap }) => {
      const w = cap ? `隊長 ${cap} 用手機選` : pages.length > 1 ? '↑↓ 選項目　←→ 換場　Enter 開始' : '方向鍵選，Enter 開始'; if (who.textContent !== w) who.textContent = w; if (s === sel) return; s = sel; const e = menu[sel], m = e.mod; rows.forEach((r, i) => r.classList.toggle('on', i === sel));
      if (e.page !== pg) { const d = e.page > pg ? 1 : -1; pg = e.page; lis.forEach((li, i) => { li.hidden = menu[i].page !== pg; }); notes.forEach((li, i) => { if (li) li.hidden = i !== pg; }); tabs.forEach((t, i) => t.classList.toggle('on', i === pg)); ol.animate([{ transform: `translateX(${d * 14}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 240, easing: 'cubic-bezier(.2,.9,.3,1)' }); }
      const b = on(h('button.btn.go', m ? '就比這個' : '開始比賽'), () => this.act.tap('ok')); b.type = 'button'; how.replaceChildren(gesture(m ? m.mode : 'idle'), h('div', h('h2', m ? m.name : e.name), h('p', m ? m.how : e.set.length > 8 ? `從早上比到傍晚，${CN(e.set.length)}項算總冠軍，最後頒獎` : `${e.set.map(g => g.name).join('、')}，比完頒獎`)), b); rise(how);
    };
  }
  // ───── 項目開場：說明＋試手把 ─────
  intro({ mod, no, of, humans, cap }) {
    const chips = new Map(humans.map(p => [p, h('div.chip.' + TC[p.team] + (p.tried ? '.ok' : ''), h('i', String(p.num)), p.name, CHECK())]));
    const strip = h('div.strip', gesture(mod.mode), h('div', of > 1 ? h('div.no', `第 ${no} 項，共 ${of} 項`) : null, h('div.txt', mod.how), mod.key ? h('div.key', '手機螢幕上還有一顆', h('b', mod.key), '鍵') : null), humans.length ? h('div.try', h('h3', '現在就試試看'), h('div.chips', [...chips.values()])) : null);
    this.open('intro', strip); rise(strip, 350); this.u = p => { const c = chips.get(p); if (c && !c.classList.contains('ok')) { c.classList.add('ok'); c.animate([{ scale: 1 }, { scale: 1.18 }, { scale: 1 }], { duration: 260 }); } };
  }
  ready() { const f = new Flip('zh', '　　　'); f.el.classList.add('big'); this.open('ready', f.el); this.u = (w, tone) => { f.tone(tone || ''); f.set(w, 60); if (tone) f.el.animate([{ scale: 1 }, { scale: 1.14 }, { scale: 1 }], { duration: 320 }); }; }

  // ───── 比賽中 ─────
  play({ mod, wins, of, first }) {
    const side = t => { const pips = h('div.pips', Array.from({ length: of > 1 ? of : 0 }, (_, i) => h(i < wins[t] ? 'i.on' : 'i'))), box = h('div'); return { el: h('div.side.' + TC[t], h('div.team', TN[t], of > 1 ? pips : null), box), box }; }, S = [side(0), side(1)], time = new Flip('dark', '00'); time.el.classList.add('time');
    const mid = h('div.mid'), board = h('div.board', S[0].el, mid, S[1].el), extra = []; let fn = () => {};
    if (first.gauge != null) {
      const rib = h('div.rib'); mid.append(time.el, h('div.gauge', h('div.rope'), h('i.ln.r'), h('i.ln.m'), h('i.ln.w'), rib)); const c = new Flip('zh', '　'); extra.push(h('div.call', c.el));
      fn = H => { rib.style.transform = `translateX(${(H.gauge * 12.92).toFixed(2)}rem)`; c.tone(H.hot ? 'yel' : ''); c.set(H.call); };
    } else if (first.race) {
      const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', '-44 -20 88 40'); const P = r => `M-24 ${-r}H24A${r} ${r} 0 0 1 24 ${r}H-24A${r} ${r} 0 0 1-24 ${-r}Z`;
      s.innerHTML = `<path d="${P(16)}" fill="#0d1d3d" stroke="#b8492f" stroke-width="7"/><path d="${P(16)}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width=".5"/><path d="M0-19.500V-12.500" stroke="#fff" stroke-width="1.600"/>` + [0, 1].map(t => `<circle r="3.300" fill="${t ? '#fff' : '#ff5a49'}" stroke="${t ? '#2456a6' : '#fff'}" stroke-width="1.300"/>`).join('');
      const dot = [...s.querySelectorAll('circle')], q = {}, laps = mod.laps || 1; mid.append(h('div.oval', s, time.el)); time.el.style.fontSize = '3rem';
      const lg = first.legs ? [0, 1].map(t => { const e = h('div.leg', '', h('b')); S[t].box.append(e); return e; }) : null, pc = lg ? null : [0, 1].map(t => { const f = new Flip(t ? 'white' : 'red', '00'); f.el.style.fontSize = '4.2rem'; S[t].box.append(h('div', f.el, h('span', ' %'))); return f; }); if (mod.split) extra.push(h('div.split'));
      fn = H => { H.race.forEach((r, t) => { track((r - 1) * laps * LAP, t ? 0.9 : -0.9, q); dot[t].setAttribute('cx', q.x.toFixed(2)); dot[t].setAttribute('cy', (q.z * 0.94).toFixed(2)); if (pc) pc[t].set(two(Math.min(99, Math.floor(r * 100)))); else { const w = H.who[t], a = w ? `第 ${H.leg[t] + 1} 棒` : '全隊', b = w ? w.name : '跑完了'; if (lg[t].firstChild.textContent !== a) lg[t].firstChild.textContent = a; if (lg[t].lastChild.textContent !== b) lg[t].lastChild.textContent = b; } }); };
    } else {
      const f = [0, 1].map(t => { const e = new Flip(t ? 'white' : 'red', two(0)); S[t].box.append(e.el); if (first.unit) S[t].box.append(h('span', first.unit)); return e; });
      if ('red' in first) { const say = new Flip('zh', '　　　　　　'), edge = h('div.edge'); say.el.classList.add('say'); mid.append(time.el, h('div.chant', say.el)); time.el.style.fontSize = '2.6rem'; f.forEach(e => { e.el.style.fontSize = '4rem'; }); extra.push(edge); fn = H => { edge.classList.toggle('on', H.red); say.tone(H.red ? 'stop' : 'white'); say.set(H.red ? '　不准動！　' : H.chant[0].map((c, i) => (i < H.chant[1] ? c : '　')).join(''), 25); f[0].set(two(H.a)); f[1].set(two(H.b)); }; }
      else if ('say' in first) { // 口令板：一行會翻的字，前面可以掛一塊黃牌（例如「老師說」）
        const tag = h('span.tagc'), c = new Flip('zh', '　'); tag.hidden = true; mid.append(time.el); const row = h('div.cmd', tag, c.el); extra.push(row); let was = '';
        fn = H => { f[0].set(two(H.a)); f[1].set(two(H.b)); row.hidden = !H.say; tag.hidden = !H.tag; if (H.tag && tag.textContent !== H.tag) tag.textContent = H.tag; c.tone(H.tone || ''); c.set(H.say || '　', 30); if (H.say !== was) { was = H.say; if (H.tone === 'yel') c.el.animate([{ scale: 1.35 }, { scale: 1 }], { duration: 260, easing: 'cubic-bezier(.3,1.8,.5,1)' }); } };
      } else { mid.append(time.el); fn = H => { f[0].set(two(H.a)); f[1].set(two(H.b)); }; }
    }
    if (first.list) { // 排行榜：H.list = [[選手, '右邊的小字'], …]，已經照名次排好。一人一列，名次變了會滑過去。只列前 8 名，再多會擋到畫面（自己的名次手機上看得到）
      const box = h('ol.rank'), rows = new Map(), f0 = fn; extra.push(box);
      fn = H => { f0(H); const L = H.list || []; L.forEach(([p, txt], i) => { let r = rows.get(p); if (!r) { r = { e: h('li.' + TC[p.team], h('i'), h('b', p.name), h('span')), i: -1, t: null }; rows.set(p, r); box.append(r.e); } if (r.i !== i) { r.i = i; r.e.style.transform = `translateY(${Math.min(i, 8) * 100}%)`; r.e.style.opacity = i < 8 ? 1 : 0; r.e.firstChild.textContent = i + 1; } const t = txt == null ? '' : String(txt); if (r.t !== t) { r.t = t; r.e.lastChild.textContent = t; } }); };
    }
    this.open('play', ...extra, board); drop(board);
    this.u = (H, left) => { fn(H); const s = Math.max(0, Math.ceil(left)); time.set(two(s)); time.tone(s <= 5 ? 'red' : ''); }; this.u(first, 99);
  }
  say(text, k = 2) { this.sec.querySelector('.call, .cmd')?.remove(); const c = drop(cloth(text, k)); c.style.top = '16rem'; this.sec.append(c); return c; } // 比賽中臨時宣布
  // 判定字：從某個人頭頂跳出來（完美、+1、犯規…）。tone：''｜good｜bad｜big
  pop(x, y, text, tone = '') { if (this.pops.childElementCount > 60) return; const e = h('div.jp' + (tone ? '.' + tone : ''), text); e.style.left = x.toFixed(1) + 'px'; e.style.top = y.toFixed(1) + 'px'; this.pops.append(e); e.animate([{ transform: 'translate(-50%,-80%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-190%) scale(1.2)', opacity: 1, offset: 0.2 }, { transform: 'translate(-50%,-215%) scale(1)', opacity: 1, offset: 0.72 }, { transform: 'translate(-50%,-290%) scale(1)', opacity: 0 }], { duration: tone === 'big' ? 1250 : 950, easing: 'ease-out' }).onfinish = () => e.remove(); }
  replay() { this.open('replay', h('div.bar.t'), h('div.bar.b'), h('div.tag', '重播')); }

  // ───── 結果 ─────
  result({ mod, win, show, unit, mvp, best, statUnit, statName, wins, of, last }) {
    const num = show.every(s => /^\d+$/.test(s)), a = [0, 1].map(t => (num ? new Flip(t ? 'white' : 'red', '00') : null)), W = of > 1 ? [0, 1].map(t => new Flip(t ? 'white' : 'red', String(wins[t] - (win === t ? 1 : 0)))) : null;
    const plate = h('div.plate', h('span.n', '紅隊'), num ? a[0].el : h('span.txt', show[0]), h('span.vs', '比'), num ? a[1].el : h('span.txt', show[1]), h('span.n', '白隊'), unit ? h('span.u', `（${unit}）`) : null), im = mvp?.photo ? h('img') : null; if (im) { im.src = mvp.photo; im.alt = ''; }
    const m = mvp ? h('div.mvp.' + TC[mvp.team], im, h('div', h('small', '這一項最佳表現'), h('b', mvp.name), h('span', `${statName || ''} ${best} ${statUnit}`))) : h('div'), tot = W ? h('div.plate.total', h('div', h('small', last ? '全部比完' : '總戰績'), h('div', h('span.n', '紅 '), W[0].el, h('span.n', ' 白 '), W[1].el))) : null;
    this.open('result', drop(cloth(win < 0 ? `${mod.name}　平手` : `${TN[win]}獲勝`, win < 0 ? 2 : win), 150), h('div.foot', rise(m, 900), rise(plate, 500), tot ? rise(tot, 1300) : null));
    setTimeout(() => { if (num) a.forEach((f, t) => f.set(two(+show[t]), 90)); }, 900); setTimeout(() => W?.forEach((f, t) => f.set(wins[t])), 2100);
  }
  // ───── 閉幕 ─────
  final({ win, wins, prizes, cap }) {
    const c = drop(cloth(win < 0 ? '紅白平手，雙冠軍' : `${TN[win]}總冠軍　${Math.max(...wins)} 比 ${Math.min(...wins)}`, win < 0 ? 2 : win), 300);
    const mk = (z, i) => { const im = h('img'); if (z.p.photo) im.src = z.p.photo; im.alt = ''; return rise(h('div.prize.' + TC[z.p.team], im, h('b', z.p.name), h('span', z.t)), i); }, box = h('div.prizes'), N = 7; let pg = 0; const page = first => { box.replaceChildren(...prizes.slice(pg * N, pg * N + N).map((z, i) => mk(z, (first ? 1500 : 0) + i * (first ? 260 : 70)))); pg = (pg + 1) % Math.ceil(prizes.length / N); }; page(true); if (prizes.length > N) { const tm = setInterval(() => { if (!box.isConnected) clearInterval(tm); else page(false); }, 8000); }
    this.open('final', c, h('div.foot', box), cap ? null : on(h('button.btn.cta', '回節目單'), () => this.act.tap('ok')));
  }
  // ───── 選手頭上的名字：太擠就往上疊 ─────
  labels(list, W, H, cap) {
    while (this.pool.length < list.length) { const e = h('div.nm'); this.names.append(e); this.pool.push({ e, k: '', w: 0 }); } const rem = Math.min(W / 100, H / 56.25), done = [];
    list.sort((a, b) => a.x - b.x).forEach((q, i) => { const o = this.pool[i], p = q.p; if (o.hid) { o.e.style.display = ''; o.hid = false; } const k = `${p.name}|${p.team}|${p.bot || p.on}|${p === cap}`; if (o.k !== k) { o.k = k; o.e.textContent = p.name; o.e.className = 'nm' + (p.team ? ' w' : '') + (p.bot ? ' bot' : p.on ? '' : ' off') + (p === cap ? ' cap' : ''); o.w = o.e.offsetWidth; } let y = q.y; for (let n = 0; n < 5; n++) { const hit = done.find(d => Math.abs(d.x - q.x) < (d.w + o.w) / 2 + rem * 0.5 && Math.abs(d.y - y) < rem * 1.7); if (!hit) break; y = hit.y - rem * 1.75; } done.push({ x: q.x, y, w: o.w }); o.e.style.transform = `translate(${(q.x - o.w / 2).toFixed(1)}px, ${(y - rem * 1.6).toFixed(1)}px)`; });
    for (let i = list.length; i < this.pool.length; i++) { const o = this.pool[i]; if (!o.hid) { o.e.style.display = 'none'; o.hid = true; } }
  }
  // 換場：白、紅、藍三面旗掃過去，蓋滿的時候換場景
  async wipe(fn) {
    const w = this.wipeEl, I = [...w.children], go = (a, b, ease, rev) => Promise.all(I.map((e, i) => e.animate([{ transform: `translateX(${a}%) skewX(-14deg)` }, { transform: `translateX(${b}%) skewX(-14deg)` }], { duration: 330, delay: (rev ? 2 - i : i) * 80, easing: ease, fill: 'both' }).finished)); w.style.display = 'block';
    await go(-130, 0, 'cubic-bezier(.6,0,.3,1)', false); try { await fn(); } finally { await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await go(0, 130, 'cubic-bezier(.6,0,.4,1)', true); for (const e of I) for (const a of e.getAnimations()) a.cancel(); w.style.display = 'none'; }
  }
}
export { TN, clamp };
