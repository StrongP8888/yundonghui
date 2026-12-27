// 手機手把：加入房間、讀感測器、照主機指定的模式送出動作。畫面只有一個原則：不用低頭細看，餘光看顏色就知道要幹嘛。
// 主機用 {t:'pad', mode, title, big, hint, tone, btns…} 告訴手把現在要做什麼：
//   lobby 大廳｜menu 選項目｜shake 搖｜swing 揮｜tilt 傾斜｜still 不能動｜idle 等待｜cert 獎狀
import { PadNet, PROTO, cleanCode, qparam, netMode } from './net.js';
import { Motion, SENS, isIOS, askMotion, primeMotion } from './motion.js';
import { h, on, Flip, gesture, VERB } from './parts.js';
import { drawCert } from './cert.js';

const NICK = '珍奶 雞排 滷肉飯 蚵仔煎 臭豆腐 芒果冰 刈包 鹽酥雞 肉圓 豆花 潤餅 黑輪 米血糕 仙草 愛玉 車輪餅 地瓜球 蔥抓餅 牛肉麵 小籠包 鳳梨酥 太陽餅 麻糬 杏仁茶 冬瓜茶 木瓜牛奶 關東煮 碗粿 筒仔米糕 肉燥飯'.split(' ');
const store = { get(k, d = '') { try { return localStorage.getItem('ydh.' + k) ?? d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('ydh.' + k, v); } catch (e) { /* 無痕模式存不了也沒關係 */ } } };
const S = { view: 'join', pid: qparam('pid') || store.get('pid') || Math.random().toString(36).slice(2, 10), name: store.get('name') || NICK[Math.floor(Math.random() * NICK.length)], code: cleanCode(location.hash), link: null, me: null, team: -1, pad: { mode: 'join' }, key: '', armed: false, perm: '?', touch: false, force: store.get('touch') === '1', rtt: null, tries: 0, last: 0, left: false, tx: 0, tap: 0, en: 0, charge: 0, wake: null, photo: '', im: null, cert: null, back: 'join' }; // ?pid= 給同一台裝置開多個分頁測試用
if (!qparam('pid')) store.set('pid', S.pid); let look = null; try { look = JSON.parse(store.get('look', 'null')); } catch (e) { /* 壞掉就用預設造型 */ }
const M = new Motion({ ios: isIOS(), flip: store.get('flip') === '1', sens: SENS[store.get('sens', 'mid')] || 1 });
const sess = (k, v) => { try { if (v == null) return sessionStorage.getItem('ydh.' + k); sessionStorage.setItem('ydh.' + k, v); } catch (e) { /* 沒差 */ } return ''; };
const app = document.getElementById('app'), fill = h('div.fill'), who = h('div.me'), netEl = h('span.net'), gear = h('button', '設定'), main = h('div'), foot = h('div'), flash = h('div'), P = h('div', fill, h('div.top', who, netEl, gear), main, foot, flash); P.id = 'pad'; main.id = 'main'; foot.id = 'foot'; flash.id = 'flash'; app.append(P);
const send = o => S.link?.send(o), r2 = v => Math.round(v * 100) / 100, tri = u => { const f = u % 2; return f <= 1 ? f : 2 - f; }, buzz = p => { try { navigator.vibrate?.(p); } catch (e) { /* iPhone 不支援震動 */ } }, B = (cls, t, f) => { const b = on(h('button' + cls, t), f); b.type = 'button'; return b; };
let ac = null; const blip = (...fs) => { try { if (!ac || ac.state !== 'running') return; fs.forEach((f, i) => { const t = ac.currentTime + i * 0.1, o = ac.createOscillator(), g = ac.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.16); }); } catch (e) { /* 沒聲音也能玩 */ } }; // iPhone 不能震動，用短音提醒
function pop(k, text) { flash.className = k; flash.textContent = text || ''; flash.getAnimations().forEach(a => a.cancel()); flash.animate([{ opacity: 0.96 }, { opacity: 0.9, offset: k === 'note' ? 0.9 : 0.45 }, { opacity: 0 }], { duration: k === 'note' ? 4200 : k === 'bad' ? 900 : 620, easing: 'ease-out' }); buzz(k === 'bad' ? [70, 50, 70] : k === 'go' ? 110 : 35); if (k === 'go') blip(880, 1320); else if (k === 'bad') blip(300, 220); }

// ───────── 體感 → 送給主機 ─────────
const WANT = { shake: 1, lobby: 1, still: 1, any: 1 }; // any：搖、揮、傾斜、晃動全部送（老師說那種什麼動作都可能考的項目）
M.on.shake = p => { S.en = Math.min(1, S.en + 0.16 + p * 0.1); if (S.view === 'play' && !S.touch && WANT[S.pad.mode]) { send({ t: 'ev', k: 'shake', p: r2(p) }); hop(); } };
M.on.swing = p => { if (S.pad.mode === 'swing' || S.view === 'test') S.en = Math.max(S.en, 0.25 + p * 0.75); if (S.view === 'play' && !S.touch && (S.pad.mode === 'swing' || S.pad.mode === 'any')) { send({ t: 'ev', k: 'swing', p: r2(p) }); buzz(20); } };
setInterval(() => { if (S.view !== 'play' || !S.link) return; const m = S.pad.mode; if (m === 'tilt') send({ t: 'an', x: r2(S.touch ? S.tx : M.tilt) }); else if (m === 'still') send({ t: 'an', n: S.touch ? (Date.now() - S.tap < 250 ? 1 : 0) : r2(M.takeNoise()) }); else if (m === 'any') send({ t: 'an', x: r2(S.touch ? S.tx : M.tilt), n: S.touch ? (Date.now() - S.tap < 250 ? 1 : 0) : r2(M.takeNoise()) }); }, 66); // 連續量一秒送 15 次
let hopT = 0; function hop() { const c = main.querySelector('.card'); if (!c || Date.now() - hopT < 340) return; hopT = Date.now(); c.classList.remove('hop'); void c.offsetWidth; c.classList.add('hop'); }
async function awake() { try { if (navigator.wakeLock && !S.wake) { S.wake = await navigator.wakeLock.request('screen'); S.wake.addEventListener('release', () => { S.wake = null; }); } } catch (e) { /* 拿不到就算了，頂多螢幕會自己暗 */ } }
async function arm() { // 一定要在點擊事件裡呼叫，iPhone 才會跳出「動作與方向」的授權視窗
  try { ac ??= new (globalThis.AudioContext || globalThis.webkitAudioContext)(); ac.resume?.(); } catch (e) { /* 沒聲音也能玩 */ } if (!S.armed) { S.perm = await askMotion(); if (S.perm === 'ok') { M.start(); await new Promise(r => setTimeout(r, 700)); if (!M.samples) S.perm = 'silent'; } S.armed = true; } S.touch = S.force || S.perm !== 'ok'; awake();
}

// ───────── 畫面 ─────────
const bunting = () => { const e = h('div.flags'), C = ['#e33b2e', '#fffdf8', '#ffd23f', '#2456a6', '#ff8a3d', '#fffdf8', '#37b679']; let s = ''; for (let i = 0; i < 9; i++) { const t = (i + 0.5) / 9, x = t * 400, y = 24 + 150 * t * (1 - t) * 1.1; s += `<path d="M${x - 17} ${y}h34v25h-34z" fill="${C[i % 7]}" transform="rotate(${(0.5 - t) * 24} ${x} ${y})"/>`; } e.innerHTML = `<svg viewBox="0 0 400 100" preserveAspectRatio="none" aria-hidden="true"><path d="M-6 20Q200 106 406 20" fill="none" stroke="#fffdf8" stroke-width="3"/>${s}</svg>`; return e; };
function setTone(t) { P.dataset.tone = t || ''; const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = getComputedStyle(P).backgroundColor; }
function view(v) { S.view = v; P.dataset.view = v; S.key = ''; for (const e of P.querySelectorAll('.flags')) e.remove(); netEl.textContent = v === 'play' ? netEl.textContent : ''; who.hidden = v !== 'play'; if (v !== 'play') { setTone(''); delete P.dataset.mode; } }
const tip = s => { const t = main.querySelector('.tip'); if (t) t.textContent = s || ''; };
function join(msg = '') {
  view('join'); delete P.dataset.team; P.insertBefore(bunting(), P.firstChild); let code = S.code; const box = h('div.code'), nm = h('input'); nm.id = 'name'; nm.maxLength = 8; nm.value = S.name; nm.autocomplete = 'off'; nm.enterKeyHint = 'done'; nm.setAttribute('aria-label', '名字');
  const type = () => { const i = h('input'); i.id = 'code'; i.maxLength = 4; i.placeholder = 'ABCD'; i.autocapitalize = 'characters'; i.autocomplete = 'off'; i.value = code.length === 4 ? '' : code; i.setAttribute('aria-label', '房號'); i.addEventListener('input', () => { code = i.value = cleanCode(i.value); if (code.length === 4) i.blur(); }); box.replaceChildren(i); return i; };
  if (code.length === 4) box.append(new Flip('red', code).el, B('', '改房號', () => type().focus())); else type();
  const go = B('.big', '加入', async () => { if (go.disabled) return; if (code.length !== 4) return tip('請輸入大螢幕上的 4 個英文字'); go.disabled = true; S.code = code; S.name = nm.value.trim().slice(0, 8) || S.name; store.set('name', S.name); tip('準備手把中'); if (netMode() === 'room') sess('again', '1'); await arm(); sess('again', ''); document.activeElement?.blur?.(); S.left = false; S.tries = 0; await connect(true); go.disabled = false; });
  const ask = isIOS() || netMode() === 'room' ? '加入時會問能不能用「動作與方向」，請按允許' : '加入後握緊手機，揮的時候注意旁邊的人';
  main.replaceChildren(h('div.logo', '手機運動會'), h('div.form.bib', h('label', '房號', box), h('label', '名字', h('div.name', nm, B('', '換一個', () => { nm.value = NICK[Math.floor(Math.random() * NICK.length)]; })))), h('div.tip', msg)); foot.replaceChildren(go, h('div.sub', ask)); foot.style.justifyItems = 'center'; foot.style.textAlign = 'center';
}
function buttons(list) { foot.replaceChildren(...(list || []).map(x => { const b = B('.big', x.label, () => { send({ t: 'ev', k: 'tap', b: x.id }); buzz(15); }); b.dataset.id = x.id; return b; })); }
function touchPad(m, tap) { // 沒有體感（或使用者選觸控）時的替代按鈕。tap：比時機的項目用「點一下就出手」，不用按住蓄力
  const box = h('div.touch'), mk = (t, down, up) => { const b = h('button', t); b.type = 'button'; b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('on'); down?.(); }); const end = () => { if (!b.classList.contains('on')) return; b.classList.remove('on'); up?.(); }; for (const n of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(n, end); box.append(b); };
  if (m === 'shake' || m === 'still' || m === 'lobby') mk(m === 'still' ? '不要碰' : '一直點', () => { S.tap = Date.now(); S.en = Math.min(1, S.en + 0.2); send({ t: 'ev', k: 'shake', p: 0.55 }); buzz(8); hop(); });
  else if (m === 'swing' && tap) mk(tap, () => { S.en = 0.8; send({ t: 'ev', k: 'swing', p: 0.7 }); buzz(12); });
  else if (m === 'swing') mk('按住', () => { S.charge = performance.now(); }, () => { const d = (performance.now() - S.charge) / 1000, p = d < 0.12 ? 0.35 : Math.max(0.05, tri(d / 0.9)); S.charge = 0; S.en = p; send({ t: 'ev', k: 'swing', p: r2(p) }); });
  else if (m === 'tilt') { mk('左', () => { S.tx = -1; }, () => { if (S.tx < 0) S.tx = 0; }); mk('右', () => { S.tx = 1; }, () => { if (S.tx > 0) S.tx = 0; }); }
  else if (m === 'any') { box.classList.add('four'); const sh = () => send({ t: 'ev', k: 'shake', p: 0.55 }); mk('左', () => { S.tx = -1; }, () => { if (S.tx < 0) S.tx = 0; }); mk('搖', () => { S.tap = Date.now(); sh(); setTimeout(sh, 110); setTimeout(sh, 220); }); mk('揮', () => { S.tap = Date.now(); send({ t: 'ev', k: 'swing', p: 0.6 }); }); mk('右', () => { S.tx = 1; }, () => { if (S.tx > 0) S.tx = 0; }); } return box;
}
let cmd = null, lvl = null;
function draw() { // 依主機的指示重畫；結構沒變就只換字
  const m = S.pad, k = [m.mode, S.touch, m.trial, S.photo.length, S.me?.num, S.me?.name, S.team, m.sel, JSON.stringify(m.btns || 0), !!m.items, m.tap || ''].join('|'), tone = m.tone || (m.mode === 'still' ? 'stop' : ''); P.dataset.mode = m.mode; if (P.dataset.tone !== tone) { setTone(tone); if (tone === 'go') { blip(880, 1175); buzz(90); } else if (tone === 'stop') { blip(220); buzz([60, 40, 60]); } else if (tone === 'next') blip(660); }
  const big = m.big || VERB[m.mode] || '等', hint = (S.touch && !m.tone && { shake: '用力連點下面的按鈕', swing: m.tap ? '' : '按住蓄力，放開出手', tilt: '按住左、右來轉彎', lobby: '點一點，大螢幕上的你會跳' }[m.mode]) || m.hint || '';
  const size = () => { cmd?.el.classList.toggle('two', [...big].length > 1 && !S.touch); }; if (k === S.key) { cmd?.set(big); size(); const e = main.querySelector('.hint'); if (e && e.textContent !== hint) e.textContent = hint; return; } S.key = k; lvl = null; const old = cmd; cmd = null; const H = h('div.hint', hint);
  if (m.mode === 'lobby') { const im = S.photo ? h('img') : h('div.ph0'); if (S.photo) { im.src = S.photo; im.alt = '你的角色'; } main.replaceChildren(h('div.card.bib', h('div.no', String(S.me?.num ?? '')), im, h('div.nm2', S.me?.name || '')), h('div.tools', ...[['hair', '換髮型'], ['skin', '換膚色'], ['team', S.team ? '換到紅隊' : '換到白隊']].map(([c, t]) => B('', t, () => { send({ t: 'cfg', k: c }); buzz(12); }))), H, ...[m.wait && h('div.sub', `隊長 ${m.wait} 按開始就出發`), S.touch && touchPad('lobby')].filter(Boolean)); if (S.touch) main.lastChild.firstChild.style.minHeight = '5rem'; }
  else if (m.mode === 'menu') { const top = main.querySelector('.list')?.scrollTop || 0, ul = h('ul.list', m.items.map(([a, n, t, hd], i) => { const b = B(i === m.sel ? '.on' : '', '', () => { send({ t: 'ev', k: 'tap', b: 'sel' + i }); buzz(12); }); b.append(h('time', a), h('b', n), h('em', t)); return [hd ? h('li.hd', hd) : null, h('li', b)]; }).flat().filter(Boolean)); main.replaceChildren(ul); ul.scrollTop = top; ul.querySelector('.on')?.scrollIntoView({ block: 'nearest' }); }
  else if (m.mode === 'cert') { if (S.cert?.url) { const im = h('img.cert'); im.src = S.cert.url; im.alt = `獎狀：${S.cert.title}`; main.replaceChildren(h('div.certbox', im), h('div.sub', '長按圖片就能存到相簿')); } else main.replaceChildren(H, h('div.sub', S.cert ? '正在寫獎狀' : '看大螢幕，準備頒獎')); }
  else { cmd = new Flip('zh dark cmd', old ? old.c[0]?.v || '' : ''); cmd.set(big); size(); if (S.touch && m.mode !== 'idle') cmd.el.classList.add('sm'); const g = m.trial || ['tilt', 'swing'].includes(m.mode) ? gesture(m.mode) : null; if (m.mode === 'tilt') lvl = h('i'); main.replaceChildren(...[g && m.trial ? g : null, m.trial ? null : cmd.el, m.trial === 2 ? h('div.hint', '收到了！等其他人試完') : H, lvl && !S.touch ? h('div.lvl', lvl) : null, S.touch && VERB[m.mode] ? touchPad(m.mode, m.tap) : null].filter(Boolean)); }
  buttons(m.btns);
}
function loop() { requestAnimationFrame(loop); if (document.hidden) return; S.en *= 0.955; let v = S.en; if (S.charge) v = tri((performance.now() - S.charge) / 900); if (S.pad.mode === 'idle' && S.view === 'play') v = 0; if (Math.abs(v - (S.fv ?? -1)) > 0.004) { S.fv = v; fill.style.transform = `scaleY(${v.toFixed(3)})`; } if (lvl) lvl.style.transform = `translateX(${((S.touch ? S.tx : M.tilt) * 8).toFixed(2)}rem)`; if (S.view === 'test') meters(); }

// ───────── 測試頁與設定 ─────────
const PERM = { ok: '可以用', denied: netMode() === 'room' ? '被拒絕了，請到這個頁面的權限選單改成允許' : '被拒絕了，請關掉這個分頁重開，再按允許', silent: '沒有收到感測資料，改用觸控按鈕', none: '這個瀏覽器不支援，改用觸控按鈕', error: '出錯，改用觸控按鈕', app: 'Claude App 裡不能用體感，請改用 Safari 或 Chrome 開這個網址', '?': '還沒問' }; let mt = [];
function test() { S.back = S.view === 'test' ? S.back : S.view; view('test'); mt = ['搖到', '揮了', '最近一次揮的力道', '左右傾斜'].map(t => { const b = h('b', '0'); return [h('div', t, b), b]; }); main.replaceChildren(h('div.hint', '搖一搖、揮一揮、左右傾斜'), h('div.meter', mt.map(x => x[0])), h('div.sub', '體感狀態：' + (PERM[S.perm] || S.perm))); foot.replaceChildren(B('.big', '回去', () => { if (S.back === 'join' || !S.link) join(); else { view('play'); draw(); } })); }
function meters() { const V = [M.shakes + ' 下', M.swings + ' 下', Math.round(M.lastSwing * 100) + '%', (M.tilt > 0 ? '右 ' : M.tilt < 0 ? '左 ' : '') + Math.abs(Math.round(M.tilt * 100)) + '%']; mt.forEach((x, i) => { if (x[1].textContent !== V[i]) x[1].textContent = V[i]; }); }
function settings() {
  const seg = (title, opts, cur, fn) => { const s = h('div.seg'), bs = opts.map(([v, t]) => B(v === cur ? '.on' : '', t, () => { bs.forEach(b => b.classList.remove('on')); bs[opts.findIndex(o => o[0] === v)].classList.add('on'); fn(v); })); s.append(...bs); return h('div.row', title, s); }, close = () => sh.remove();
  const sh = h('div.sheet', h('div', h('h2', '手把設定'), seg('靈敏度', [['low', '低'], ['mid', '中'], ['high', '高']], store.get('sens', 'mid'), v => { store.set('sens', v); M.sens = SENS[v]; }), seg('操作方式', [['0', '體感'], ['1', '觸控按鈕']], S.touch ? '1' : '0', async v => { S.force = v === '1'; store.set('touch', v); await arm(); S.key = ''; if (S.view === 'play') draw(); }), seg('左右方向', [['0', '正常'], ['1', '反過來']], M.flip ? '1' : '0', v => { M.flip = v === '1'; store.set('flip', v); }), S.armed && S.perm !== 'ok' ? h('p', '體感狀態：' + PERM[S.perm]) : null, h('div.two', B('', '測試手機', async () => { close(); await arm(); test(); }), S.link ? B('', '離開房間', () => { close(); leave(''); }) : null), B('.big', '好了', close)));
  sh.addEventListener('click', e => { if (e.target === sh) close(); }); P.append(sh);
}
on(gear, settings);

// ───────── 連線 ─────────
const why = e => { const t = e?.type || ''; if (t === 'peer-unavailable') return '找不到這個房號，看一下大螢幕再輸入'; if (t === 'no-room') return '這個頁面連不上多人房間，請確認已登入 Claude'; if (t === 'browser-incompatible') return '這個瀏覽器不支援，請改用 Safari 或 Chrome'; if (['timeout', 'network', 'server-error', 'socket-error', 'socket-closed', 'disconnected'].includes(t)) return '連不上配對服務，檢查網路後再按一次'; return `連線失敗（${t || e?.message || '不明原因'}）`; };
async function connect(first) {
  netEl.textContent = '連線中'; if (first) tip('連線中');
  try {
    const link = await new PadNet().connect(S.code); if (S.left) return link.close(); S.link = link; S.tries = 0; S.last = Date.now(); link.onMsg = onMsg; link.onClose = lost; link.send({ t: 'hello', v: PROTO, pid: S.pid, name: S.name, touch: S.touch, look }); netEl.textContent = '已連線';
    if (first) { S.pad = { mode: 'idle', big: '等', hint: '連上了，請看大螢幕' }; view('play'); draw(); try { history.replaceState(null, '', location.pathname + location.search + '#' + S.code); } catch (e) { /* 不重要 */ } if (S.perm !== 'ok' && !S.force) pop('note', S.perm === 'app' ? PERM.app : S.perm === 'denied' ? '先用觸控按鈕玩。動作權限' + PERM.denied : '這台裝置沒有體感，改用觸控按鈕'); }
  } catch (e) { if (first) { netEl.textContent = ''; tip(why(e)); } else retry(); }
}
function lost() { S.link = null; if (S.left) return; netEl.textContent = '斷線，重連中'; retry(); }
function retry() { if (S.left) return; if (++S.tries > 40) { S.left = true; return join('連不回房間，請重新加入'); } setTimeout(() => connect(false), 1500); }
function leave(msg) { S.left = true; const l = S.link; S.link = null; if (l) { l.onClose = null; l.close(); } join(msg); }
function onMsg(m) {
  if (!m) return; S.last = Date.now();
  if (m.t === 'ping') { send({ t: 'pong', ts: m.ts }); if (m.rtt != null) { S.rtt = m.rtt; netEl.textContent = m.rtt < 90 ? '連線順' : m.rtt < 220 ? '連線普通' : '連線慢'; } }
  else if (m.t === 'wel') { S.me = m; S.team = m.team; S.name = m.name; P.dataset.team = m.team; look = m.look; store.set('look', JSON.stringify(look)); who.replaceChildren(h('i', String(m.num)), m.name); if (S.view === 'play') draw(); setTone(P.dataset.tone); }
  else if (m.t === 'img') { if (S.im?.k !== m.k) S.im = { k: m.k, a: [] }; S.im.a[m.i] = m.d; if (S.im.a.filter(x => x != null).length === m.n) { S.photo = S.im.a.join(''); if (S.view === 'play') { S.key = ''; draw(); } } }
  else if (m.t === 'pad') { const was = S.pad.mode; S.pad = m; if (m.mode !== was) { M.noisePk = 0; S.tx = 0; S.charge = 0; } if (S.view === 'play') draw(); }
  else if (m.t === 'fx') pop(m.k, m.text);
  else if (m.t === 'cert') { S.cert = m; drawCert({ ...m, name: S.me.name, num: S.me.num, team: S.team, photo: S.photo }).then(u => { m.url = u; if (S.view === 'play' && S.pad.mode === 'cert') { S.key = ''; draw(); blip(784, 988, 1175); } }); }
  else if (m.t === 'bye') leave(m.why === 'full' ? '房間滿了' : m.why === 'ver' ? '版本不同，請大螢幕和手機都重新整理' : '已離開房間');
}
setInterval(() => { if (S.link && Date.now() - S.last > 8000) { const l = S.link; l.onClose = null; l.close(); lost(); } }, 2000); // 主機太久沒消息就當作斷線，自己重連
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') awake(); }); addEventListener('hashchange', () => { const c = cleanCode(location.hash); if (c.length === 4 && c !== S.code) { S.code = c; leave(''); } });
window.__pad = { S, M, pop }; primeMotion(); join(sess('again') ? '動作權限好了，再按一次加入' : ''); requestAnimationFrame(loop);
