// 大螢幕主機：開房間、收手機、分紅白隊、跑流程、算分。規則在 games/，畫面在 show.js（3D）和 ui.js（介面）。
// 流程：大廳 lobby → 節目單 menu →〔開場 intro → 預備 ready → 比賽 play → 收尾 outro → 重播 replay → 結果 result〕×N → 閉幕 final
/* global qrcode */
import { HostNet, PROTO, qparam, hasq, joinUrl } from './net.js';
import { GAMES, SESSIONS } from '../games/index.js';
import { Show } from './show.js';
import { UI, TN } from './ui.js';
import { Sfx } from './sfx.js';
import { defaultLook, LOOKS } from './actor.js';
import * as U from './util.js';

export const VERSION = '0.8.0';
const MAXP = 16, HIST = 100, FAST = hasq('fast'), MAN = hasq('manual'); // 測試用。fast：縮短開場、倒數、結果；manual：時鐘停住，由 __ydh.run(秒) 推進
const DUR = FAST ? { min: 0.5, max: 1.2, set: 0.25, go: 0.6, outro: 0.4, result: 1.2, final: 9e9 } : { min: 5.2, max: 16, set: 1.15, go: 2.3, outro: 1.7, result: 10, final: 9e9 };
const BOTS = ['電腦甲', '電腦乙', '電腦丙', '電腦丁', '電腦戊', '電腦己', '電腦庚', '電腦辛'], $ = s => document.querySelector(s);
// 節目單的每一列：一個項目，或「這一場比一輪」。page＝第幾場（大螢幕一場一頁）
const DAY = SESSIONS.filter(s => !s.extra).flatMap(s => s.games), MENU = []; SESSIONS.forEach((s, si) => { s.games.forEach((mod, k) => MENU.push({ mod, page: si, head: k ? '' : s.name })); if (SESSIONS.length > 1 && s.games.length > 1) MENU.push({ set: s.games, name: `${s.name}比一輪`, tag: `${s.games.length} 項選冠軍`, page: si }); if (si === 0) MENU.push({ set: DAY, name: SESSIONS.length > 1 ? '全天比一輪' : '全部比一輪', tag: `${DAY.length} 項總冠軍`, page: si }); }); // extra：加映場（競技場），不算進「全天比一輪」
const AN = () => ({ x: 0, y: 0, n: 0, b: 0 }), STICK = () => S.mod?.mode === 'stick'; // an：手機送來的連續量。x 左右、y 前後（搖桿）、n 晃動、b 按鍵（1＝A 按著，2＝B 按著）
const S = { pos: new Map(), phase: 'load', code: '', ps: [], sel: 0, queue: [], qi: 0, wins: [0, 0], mod: null, game: null, env: null, roster: [], t: 0, clock: 0, last: 0, secs: 30, res: null, played: 0, beep: -1, seed: +(qparam('seed') || Date.now() % 2147483647), auto: new Map(), net: '', busy: false, hist: [], end: 0, qr: '', url: '', demo: null, gun: 0, offline: '' };
const show = new Show($('#cv'), qparam('q')), sfx = new Sfx(), net = new HostNet();
const ui = new UI($('#ui'), { tap: b => capAct(b), pick: i => { if (S.sel === i) capAct('ok'); else select(i); }, tab: pg => select(MENU.findIndex(e => e.page === pg)), bot: () => addDemo(), back: () => abort(), retry: () => retry(), mute: () => mute(), full: () => full() });
const active = () => S.ps.filter(p => p.bot || p.on), humans = () => S.ps.filter(p => !p.bot && p.on), cap = () => humans()[0] || null; // 隊長＝最早加入、還在線上的人
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 8), count = t => S.ps.filter(q => q.team === t).length, lobbyish = () => S.phase === 'lobby' || S.phase === 'menu';
const freeNum = () => { const u = new Set(S.ps.map(p => p.num)); let n = 1; while (u.has(n)) n++; return n; };
const okLook = l => (l && [l.h, l.s, l.c, l.a].every(v => Number.isInteger(v) && v >= 0 && v < 32) ? { h: l.h % LOOKS, s: l.s % 8, c: l.c % 10, a: l.a % 16 } : null);

// ───────── 連線與玩家 ─────────
net.onStatus = s => { S.net = s === 'open' || !S.code ? '' : '配對服務斷線，重連中。已加入的手機不受影響'; };
net.onLink = link => {
  let p = null; link.onMsg = m => { if (!m || typeof m !== 'object') return; if (m.t === 'hello') p = hello(link, m); else if (p && p.link === link) onMsg(p, m); };
  link.onClose = () => { if (p && p.link === link) { p.on = false; p.off = S.clock; Object.assign(p.an, AN()); refreshPads(); } }; // 斷線的人搖桿歸零，角色才不會一直往同一邊衝
};
function hello(link, m) {
  if (m.v !== PROTO) { link.send({ t: 'bye', why: 'ver' }); return null; } const pid = String(m.pid || '').slice(0, 16); let p = S.ps.find(q => !q.bot && q.pid === pid); const back = !!p;
  if (!p) {
    if (S.ps.filter(q => !q.bot).length >= MAXP) { link.send({ t: 'bye', why: 'full' }); return null; }
    p = { pid, name: '', team: count(0) <= count(1) ? 0 : 1, num: freeNum(), stars: 0, notes: {}, bot: false, rtt: null, an: AN(), pad: '' }; p.look = okLook(m.look) || defaultLook(S.ps.length); S.ps.push(p); sfx.play('join');
  } else if (p.link && p.link !== link) { p.link.onClose = null; p.link.close(); }
  Object.assign(p, { link, on: true, touch: !!m.touch, pad: '' }); p.name = cleanName(m.name) || p.name || '選手' + p.num; welcome(p); if (back && p.cert) link.send(p.cert); refreshPads(); return p;
}
function welcome(p) { p.link?.send({ t: 'wel', pid: p.pid, team: p.team, name: p.name, num: p.num, look: p.look }); clearTimeout(p.pt); p.pt = setTimeout(() => sendPhoto(p), 220); }
function sendPhoto(p) { // 大頭照切塊送，三種線路的單則上限不一樣
  if (!p.link?.open) return; p.photo = show.photo(p); if (!p.photo) return; const n = Math.ceil(p.photo.length / (p.link.mtu || 2400)), k = (p.pk = (p.pk || 0) + 1); for (let i = 0; i < n; i++) p.link.send({ t: 'img', k, i, n, d: p.photo.slice(i * p.link.mtu, (i + 1) * p.link.mtu) });
}
function onMsg(p, m) {
  if (m.t === 'pong') { const r = Math.max(0, Math.round(performance.now() - m.ts)); (p.rs ||= []).push(r); if (p.rs.length > 5) p.rs.shift(); p.rtt = [...p.rs].sort((x, y) => x - y)[p.rs.length >> 1]; return; } /* 延遲取最近五次的中位數：單獨一次卡頓不會讓「扣掉延遲」的遊戲（揮的時機、跟拍）判錯 */ if (m.t === 'mark') { p.mark = m.n; return; } /* 測試工具用來確認「前面的訊息都到了」（tools/hand.mjs 的 sync、back） */ const here = S.roster.includes(p);
  if (m.t === 'ev') {
    if (m.k === 'tap') { if (p === cap()) capAct(String(m.b)); return; }
    if (m.k === 'a' || m.k === 'b') { const d = m.d ? 1 : 0, bit = m.k === 'a' ? 1 : 2; p.an.b = d ? p.an.b | bit : p.an.b & ~bit; if (!here || !STICK()) return; if (S.phase === 'play') S.game.input(p, { k: m.k, d }); else if (S.phase === 'intro' && d) { hop(p); tried(p, 0.5); } return; } // 搖桿模式的兩顆鍵：按下 d=1、放開 d=0
    if (m.k === 'pull') { const ev = { k: 'pull', x: U.clamp(+m.x || 0, -1, 1), y: U.clamp(+m.y || 0, -1, 1), p: U.clamp(+m.p || 0, 0, 1) }; if (!here) return; if (S.phase === 'play') S.game.input(p, ev); else if (S.phase === 'intro' && S.mod.mode === 'pull') { hop(p); tried(p, 1); } return; } /* 拉模式放開的那一下：x、y 是方向（右正、上正），p 是力道 */
    if (m.k === 'key') { if (!here) return; if (S.phase === 'play') S.game.input(p, { k: 'key', late: Math.min(0.2, Math.max(0, +m.late || 0) / 1000) }); /* late：有體感的手機為了分辨「揮的時候順便碰到」會晚一點才送，這裡換成秒 */ else if (S.phase === 'intro' && S.mod.key) { hop(p); tried(p, 0.5); } return; } /* 體感項目另外要的那顆螢幕鍵（pad 有 key: '字' 才會出現） */
    if (m.k !== 'shake' && m.k !== 'swing') return; const ev = { k: m.k, p: U.clamp(+m.p || 0, 0, 1) };
    if (S.phase === 'play') { if (here) S.game.input(p, ev); } else if (S.phase === 'intro' && here) { hop(p); if (S.mod.mode !== 'tilt' && S.mod.mode !== 'pull' && !STICK()) tried(p, S.mod.mode === 'swing' ? 1 : 0.34); } else if (S.phase === 'lobby') { if (hop(p)) sfx.play('pop'); }
  } else if (m.t === 'an') {
    if (m.x != null) p.an.x = U.clamp(+m.x || 0, -1, 1); if (m.y != null) p.an.y = U.clamp(+m.y || 0, -1, 1); if (m.n != null) p.an.n = U.clamp(+m.n || 0, 0, 1); if (m.b != null) p.an.b = m.b & 3;
    if (S.phase === 'play' && here) S.game.analog?.(p, p.an); else if (S.phase === 'intro' && here && S.mod.mode === 'tilt') { const s = p.an.x > 0.4 ? 1 : p.an.x < -0.4 ? -1 : 0; if (s && s !== p.ts) { p.ts = s; hop(p); tried(p, 0.5); } }
    else if (S.phase === 'intro' && here && STICK()) { const { x, y } = p.an, s = Math.hypot(x, y) < 0.5 ? 0 : Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 2) : y > 0 ? 3 : 4; if (s && s !== p.ts) { p.ts = s; hop(p); tried(p, 0.5); } } // 試搖桿：推兩個方向，或推一下加按一顆鍵
  } else if (m.t === 'cfg' && lobbyish()) {
    const l = p.look; if (m.k === 'hair') p.look = { ...l, h: (l.h + 1) % LOOKS, c: [0, 1, 2, 3, 4, 7, 8, 9][Math.floor(Math.random() * 8)], a: Math.floor(Math.random() * 16) }; else if (m.k === 'skin') p.look = { ...l, s: (l.s + 1) % 8 }; else if (m.k === 'team') p.team ^= 1; else return; sfx.play('flip'); welcome(p); refreshPads();
  }
}
function hop(p) { if (show.off) return true; const a = show.V?.by.get(p); if (!a || a.hop > 0) return false; if (show.kind === 'lobby') show.view.poke(p); else show.V.poke(p); return true; }
function tried(p, k) { p.try = (p.try || 0) + k; if (p.tried || p.try < 0.99) return; p.tried = true; ui.u?.(p); sfx.play('tick'); p.link?.send({ t: 'fx', k: 'good', text: '收到了！' }); refreshPads(); }
setInterval(() => { for (const p of S.ps) if (!p.bot && p.on) p.link.send({ t: 'ping', ts: performance.now(), rtt: p.rtt }); }, 2000);

const mkBot = (id, i, team, num) => ({ pid: id, name: BOTS[i % 8], team, num, bot: true, stars: 0, notes: {}, look: defaultLook(3 + i * 2 + team), an: AN() });
function fill(team, i) { const id = `bot${team}-${i}`; if (!S.auto.has(id)) S.auto.set(id, mkBot(id, i * 2 + team, team, 90 + i * 2 + team)); return S.auto.get(id); }
function addDemo() { if (!lobbyish()) return; const b = S.ps.filter(p => p.bot).length; if (b >= Math.max(8, +qparam('demo') || 0)) return; S.ps.push(mkBot('demo' + b, b, count(0) <= count(1) ? 0 : 1, freeNum())); sfx.play('join'); } // 按 D：加一個常駐的電腦選手
function prune() { if (lobbyish()) S.ps = S.ps.filter(p => p.bot || p.on || S.clock - p.off < 45); } // 大廳裡斷線超過 45 秒的人移掉

// ───────── 手機畫面 ─────────
function padFor(p) {
  const c = p === cap(), ph = S.phase, B = (id, label) => ({ id, label }), wait = c ? null : cap()?.name || '', K = STICK() ? { land: true, a: S.mod.btn?.[0], b: S.mod.btn?.[1] } : null; // 搖桿項目：整段都橫拿，兩顆鍵的字由項目決定
  if (ph === 'menu') return c ? { mode: 'menu', items: MENU.map(e => (e.mod ? [e.mod.at, e.mod.name, e.mod.tag, e.head] : ['', e.name, e.tag, ''])), sel: S.sel, btns: [B('ok', MENU[S.sel].mod ? '就比這個' : '開始比賽')] } : { mode: 'idle', big: '等', hint: `隊長 ${wait} 正在選項目` };
  if (['intro', 'ready', 'play', 'outro', 'replay'].includes(ph) && !S.roster.includes(p)) return { mode: 'idle', big: '等', hint: '這一項已經開始，下一項換你上場' };
  if (ph === 'intro') return { mode: S.mod.mode, tap: S.mod.tap, key: S.mod.key, title: S.mod.name, hint: S.mod.how, trial: p.tried ? 2 : 1, ...K, btns: c ? [B('ok', '不試了，直接開始')] : null };
  if (ph === 'ready') return { mode: K ? 'stick' : 'idle', title: S.mod.name, big: '備', tone: 'next', hint: K ? '預備，槍響就衝' : '預備，聽到槍聲再動', ...K }; // 搖桿項目預備時搖桿留著：先推好，槍響那一格就會動
  if (ph === 'play') return { title: S.mod.name, mode: S.mod.mode, hint: S.mod.how, ...K, ...(S.game.pad?.(p) || {}) };
  if (ph === 'outro' || ph === 'replay') return { mode: 'idle', title: S.mod.name, big: '停', hint: '看大螢幕', land: !!K };
  if (ph === 'result') { const w = S.res.win, v = S.res.stat?.get(p); return { mode: 'idle', title: S.mod.name, land: !!K, big: w < 0 ? '平' : p.team === w ? '贏' : '輸', tone: w >= 0 && p.team === w ? 'win' : '', hint: v ? `你${S.res.statName} ${Math.round(v)} ${S.res.statUnit}` : '看大螢幕', btns: c ? [B('ok', S.qi + 1 < S.queue.length ? '下一項' : S.queue.length > 1 ? '頒獎' : '回節目單')] : null }; }
  if (ph === 'final') return { mode: 'cert', btns: c ? [B('ok', '回節目單')] : null };
  return { mode: 'lobby', hint: c ? '搖一搖，大螢幕上的你會跳。人到齊再按開始' : '搖一搖，大螢幕上的你會跳', wait, btns: c ? [B('ok', '全員到齊，開始')] : null };
}
function refreshPads() { for (const p of S.ps) { if (p.bot || !p.on) continue; const o = padFor(p), s = JSON.stringify(o); if (s !== p.pad) { p.pad = s; p.link.send({ t: 'pad', ...o }); } } }

// ───────── 流程 ─────────
const enter = ph => { S.phase = ph; S.t = 0; refreshPads(); };
async function change(ph, build) { if (S.busy) return; S.busy = true; sfx.play('boost'); const go = () => { build(); enter(ph); }; try { if (FAST || MAN) go(); else await ui.wipe(go); } finally { S.busy = false; } }
const goLobby = () => change('lobby', () => { show.open('lobby', { ps: S.ps }); ui.lobby(S); sfx.music('lobby'); });
const goMenu = () => change('menu', () => { ui.menu({ menu: MENU, pages: SESSIONS, code: S.code, qr: S.qr, offline: S.offline }); demo(); sfx.music('lobby', 0.2); });
function select(i) { const n = MENU.length; S.sel = (i + n) % n; sfx.play('flip'); refreshPads(); clearTimeout(S.dt); S.dt = setTimeout(() => { if (S.phase === 'menu' && !S.busy) { demo(); show.stage?.flash(0.55); } }, 260); }
function demo() { // 節目單後面：電腦選手示範目前選的項目
  const mod = MENU[S.sel].mod; S.demoSel = S.sel; if (!mod) { S.demo = null; show.open('tour'); return; } const ps = Array.from({ length: 6 }, (_, i) => ({ ...mkBot('d' + i, i, i % 2, i + 1), i })), env = { ps, team: [0, 1].map(t => ps.filter(p => p.team === t)), rng: U.rng32(S.seed + S.clock * 60), K: U, sfx() {}, fx() {}, note() {}, pads() {}, pop() {}, say() {}, music() {} }; S.demo = { mod, env, game: mod.make(env), t: 0 }; show.open('demo', { mod, game: S.demo.game, env });
}
function startRun(list) { S.queue = list; S.qi = 0; S.wins = [0, 0]; for (const p of [...S.ps, ...S.auto.values()]) { p.stars = 0; p.notes = {}; p.cert = null; } startGame(); }
function capAct(b) {
  if (S.busy) return; const ph = S.phase; if (b.startsWith('sel')) { if (ph === 'menu') select(+b.slice(3) || 0); return; } if (ph === 'menu' && (b === 'prev' || b === 'next')) return select(S.sel + (b === 'next' ? 1 : -1)); if (ph === 'menu' && (b === 'pgprev' || b === 'pgnext')) { const P = SESSIONS.length, pg = (MENU[S.sel].page + (b === 'pgnext' ? 1 : P - 1)) % P; return select(MENU.findIndex(e => e.page === pg)); } if (b !== 'ok') return;
  if (ph === 'lobby') { if (active().length) { sfx.play('good'); goMenu(); } } else if (ph === 'menu') { sfx.play('good'); { const e = MENU[S.sel]; startRun(e.mod ? [e.mod] : e.set.slice()); } } else if (ph === 'intro') S.t = Math.max(S.t, DUR.max); else if (ph === 'replay') S.t = 1e9; else if (ph === 'result' && S.t > 1.2) next(); else if (ph === 'final') goMenu();
}
function startGame() {
  const mod = S.queue[S.qi], roster = S.ps.filter(p => p.bot || p.on || S.clock - p.off < 12); for (const t of [0, 1]) if (!roster.some(p => p.team === t)) { const need = Math.max(1, roster.filter(p => p.team !== t).length); for (let i = 0; i < need; i++) roster.push(fill(t, i)); } // 有一隊沒人（例如只有一支手機）就補電腦
  if (mod.even) { const c = [0, 1].map(t => roster.filter(p => p.team === t).length), t = c[0] < c[1] ? 0 : 1; for (let i = 0; c[t] + i < c[1 - t]; i++) roster.push(fill(t, i)); } // 項目標了 even：搶同一顆球、互相碰撞的遊戲，少一個人怎麼調都不公平，人少的那隊補電腦隊友到一樣多
  roster.forEach((p, i) => { p.i = i; p.tried = p.bot; p.try = 0; p.ts = 0; if (p.bot) Object.assign(p.an, AN()); }); const env = { ps: roster, team: [0, 1].map(t => roster.filter(p => p.team === t)), rng: U.rng32(S.seed + S.played * 7919), K: U, sfx: n => sfx.play(n), fx: (p, k, text) => p.link?.send({ t: 'fx', k, text }), note: (p, k) => { p.notes[k] = (p.notes[k] || 0) + 1; }, pads: refreshPads,
    pop: (p, text, tone) => { const q = S.pos.get(p); if (q) ui.pop(q.x, q.y, text, tone); }, say: text => sfx.say(text), music: s => sfx.hold(s) }; // pop：大螢幕上那個人頭頂跳出判定字；say：念出來；music：暫停／接著放／頓一下
  return change('intro', () => { Object.assign(S, { mod, roster, env, game: mod.make(env), secs: +qparam('secs') || mod.secs, res: null, beep: -1, hist: [], ok: 0 }); S.played++; show.open('event', { mod, game: S.game, env }); show.title(mod.name); ui.intro({ mod, no: S.qi + 1, of: S.queue.length, humans: roster.filter(p => !p.bot) }); sfx.music(null); setTimeout(() => sfx.play('drum'), 700); });
}
function ready() { show.titleOut(); ui.ready(); S.beep = 0; S.gun = DUR.go + (FAST ? 0 : Math.random() * 0.6); ui.u('各就位'); sfx.play('ready'); enter('ready'); }
function gun() { ui.u('開始！', 'yel'); const o = ui.sec; ui.sec = null; ui.play({ mod: S.mod, wins: S.wins, of: S.queue.length, first: S.game.hud() }); ui.root.append(o); setTimeout(() => o.remove(), 650); sfx.play('gun'); sfx.music(S.mod.song || 'play', S.mod.song ? 0.3 : 0.24); /* 項目可以用 song: '歌名' 指定自己的音樂（跟拍的項目用） */ show.stage?.flash(0.35); show.stage?.dir.shake(0.5); for (const p of S.roster) p.link?.send({ t: 'fx', k: 'go', text: '開始！' }); S.beep = -1; enter('play'); }
function stop() { S.end = S.hist.length; S.byRule = S.game.over; if (!S.mod.late) judge(); sfx.play('whistle'); sfx.music(null); ui.say(S.byRule ? '比賽結束' : '時間到'); for (const p of S.roster) p.link?.send({ t: 'fx', k: 'go', text: '停！' }); enter('outro'); }
function judge() {
  const sc = S.game.score(), [a, b] = sc.team, win = Math.abs(a - b) <= (sc.eps ?? 1e-9) ? -1 : a > b ? 0 : 1; if (win >= 0) S.wins[win]++; let mvp = null, best = 0; if (sc.stat) for (const p of S.roster) { const v = (sc.stat.get(p) || 0) * (win < 0 || p.team === win ? 1.0001 : 1); if (v > best) { best = v; mvp = p; } }
  if (mvp) { mvp.stars++; mvp.photo ||= show.photo(mvp); } S.res = { win, team: [a, b], show: sc.show || [a, b].map(v => String(Math.round(v))), unit: sc.unit || '', mvp, best: Math.round(best), stat: sc.stat, statUnit: sc.statUnit || '', statName: sc.statName || '' };
}
function result() {
  if (!S.res) judge(); const r = S.res; ui.result({ ...r, mod: S.mod, wins: S.wins, of: S.queue.length, last: S.qi === S.queue.length - 1 }); setTimeout(() => sfx.play(r.win < 0 ? 'good' : 'win'), 250); sfx.play('clap'); show.stage?.flash(0.5);
  for (const p of S.roster) p.link?.send({ t: 'fx', k: r.win < 0 || p.team === r.win ? 'good' : 'bad', text: r.win < 0 ? '平手！' : p.team === r.win ? '贏了！' : '輸了' }); enter('result'); if (!show.off) setTimeout(() => { if (S.phase !== 'result') return; const d = show.stage.dir, v = d.l; show.fx.confetti(v.x, v.y + 3.4, v.z, 170, 8, { up: 1.4, d: 4, c: r.win === 0 ? ['#e33b2e', '#ff8375', '#ffffff', '#ffd23f'] : r.win === 1 ? ['#ffffff', '#dfeaf4', '#5b8fd6', '#ffd23f'] : undefined }); }, 200);
}
function next() { S.qi++; if (S.qi < S.queue.length) startGame(); else if (S.queue.length > 1) finale(); else goMenu(); }
function finale() {
  const [a, b] = S.wins, win = a === b ? -1 : a > b ? 0 : 1, prizes = awards(S.roster), day = new Date(), d = [day.getFullYear(), day.getMonth() + 1, day.getDate()]; for (const z of prizes) z.p.photo ||= show.photo(z.p);
  return change('final', () => { show.open('final', { ps: S.roster, win }); ui.final({ win, wins: S.wins, prizes, cap: cap() }); sfx.music('final'); sfx.play('clap'); for (const z of prizes) if (z.p.link) { z.p.cert = { t: 'cert', title: z.t, why: z.w, win, wins: S.wins, d, n: S.queue.length }; z.p.link.send(z.p.cert); } });
}
// 每個人剛好一個獎：先發有特色的，沒輪到的發精神獎
function awards(ps) {
  const L = [], left = new Set(ps), n = (p, k) => p.notes[k] || 0, top = (t, w, f, min = 1) => { let b = null, m = min - 1e-9; for (const p of left) { const v = f(p); if (v > m) { m = v; b = p; } } if (b) { left.delete(b); L.push({ p: b, t, w: w(b) }); } };
  top('全場最佳選手', p => `拿下 ${p.stars} 項最佳表現`, p => p.stars, 2); top('搖到冒煙獎', p => `全場搖了 ${n(p, 'shake')} 下手機`, p => n(p, 'shake'), 60); top('神準手臂獎', p => `${n(p, 'throw')} 個沙包丟進 ${n(p, 'hit')} 個`, p => (n(p, 'hit') >= 4 && n(p, 'throw') ? n(p, 'hit') / n(p, 'throw') : 0), 0.35); top('彈簧腿獎', p => `大跳繩跳過 ${n(p, 'jump')} 下`, p => n(p, 'jump'), 6);
  top('木頭人本人獎', () => '第一個摸到終點線', p => n(p, 'first')); top('一直被抓獎', p => `木頭人被抓 ${n(p, 'caught')} 次`, p => n(p, 'caught'), 2); top('專門絆倒獎', p => `跳繩絆到 ${n(p, 'trip')} 次`, p => n(p, 'trip'), 3); top('三角錐剋星獎', p => `滾大球撞飛 ${n(p, 'crash')} 個三角錐`, p => n(p, 'crash'), 3);
  for (const m of new Set(S.queue)) for (const [t, k, min, w] of m.awards || []) top(t, p => w(n(p, k)), p => n(p, k), min); // 各項目自己帶的獎
  const R = ['精神總錦標', '氣氛擔當獎', '默默付出獎', '最佳隊友獎', '全勤參賽獎', '從容不迫獎', '加油大聲獎', '重在參與獎']; [...left].forEach((p, i) => L.push({ p, t: R[i % R.length], w: '每一項都有上場' })); return L.sort((x, y) => !!x.p.bot - !!y.p.bot);
}
function abort() { if (S.busy) return; if (S.phase === 'menu') goLobby(); else if (!['load', 'lobby'].includes(S.phase)) { sfx.music(null); goMenu(); } }
const mix = (a, b, k) => (typeof a === 'number' && typeof b === 'number' ? (Math.abs(b - a) < 0.6 ? a + (b - a) * k : a) : Array.isArray(a) && Array.isArray(b) && a.length === b.length ? a.map((v, i) => mix(v, b[i], k)) : a && b && typeof a === 'object' && !Array.isArray(a) ? Object.fromEntries(Object.keys(a).map(q => [q, mix(a[q], b[q], k)])) : a);
const snap = () => { S.hist.push(structuredClone(S.game.st)); if (S.hist.length > HIST + 60) { S.hist.shift(); if (S.phase === 'outro') S.end--; } };

function step(dt) {
  if (S.busy) return; const ph = S.phase;
  if (ph === 'intro') { const H = S.roster.filter(p => !p.bot && p.on), all = H.length > 0 && H.every(p => p.tried); if (all && !S.ok) S.ok = S.t; if (S.t > DUR.max || (!H.length && S.t > DUR.min) || (all && S.t > DUR.min && S.t > S.ok + 0.9)) ready(); }
  else if (ph === 'ready') { if (S.beep === 0 && S.t > DUR.set) { S.beep = 1; ui.u('預備～'); sfx.play('ready'); } if (S.t > S.gun) gun(); }
  else if (ph === 'play') { for (const p of S.roster) if (p.bot) S.game.bot(p, dt); S.game.update(dt); if (!FAST) snap(); const left = S.secs - S.t, k = Math.ceil(left); if (k <= 5 && k > 0 && k !== S.beep) { S.beep = k; sfx.play('tick'); } if (!S.mod.song) sfx.tempo(left < 10 ? 1.16 : 1); /* 自己帶音樂的項目（跟拍用）不加速 */ if (S.game.over || left <= 0) stop(); }
  else if (ph === 'outro') { if (S.byRule || S.mod.late) S.game.update(dt); if (!FAST && S.t < 0.9) snap(); if (S.t > DUR.outro) { if (S.byRule && !FAST && S.mod.replay !== false && S.hist.length > 80) { ui.replay(); show.stage?.flash(0.6); sfx.play('soft'); enter('replay'); } else result(); } }
  else if (ph === 'replay') { if (S.t > 3.7) result(); } else if (ph === 'result' && S.t > DUR.result) next();
  else if (ph === 'menu' && S.demo) { const q = S.demo; for (const p of q.env.ps) q.game.bot(p, dt); q.game.update(dt); q.t += dt; if (q.game.over || q.t > Math.min(q.mod.secs, 26)) { demo(); show.stage?.flash(0.5); } }
  S.pt = (S.pt || 0) + dt; if (S.pt > 0.25) { S.pt = 0; refreshPads(); prune(); }
}
const list = [];
function render(dt) {
  const ph = S.phase; if (ph === 'load') return; let mode = ph, st = S.game?.st, d = dt; if (ph === 'intro') mode = S.t < 2 ? 'title' : 'try'; else if (ph === 'outro') mode = 'play'; else if (ph === 'menu') { mode = 'demo'; st = S.demo?.game.st; }
  else if (ph === 'replay') { const n = S.hist.length, a = Math.max(0, S.end - 78), x = Math.min(n - 1.001, a + (S.t / 3.7) * (Math.min(n, S.end + 44) - a)), i = Math.floor(x); st = mix(S.hist[i], S.hist[Math.min(n - 1, i + 1)], x - i); d = dt * 0.55; }
  if (show.kind === 'lobby') show.view?.sync(S.ps); show.frame(d, mode, { ps: S.ps, win: S.res?.win }, st);
  if (ph === 'lobby') ui.u?.({ n: [count(0), count(1)], cap: cap()?.name, ready: active().length > 0, net: S.net }); else if (ph === 'menu') ui.u?.({ sel: S.sel, cap: cap()?.name }); else if (ph === 'play' || ph === 'outro') ui.u?.(S.game.hud(), ph === 'play' ? S.secs - S.t : S.byRule ? Math.max(0, S.secs - S.tEnd) : 0); if (ph === 'play') S.tEnd = S.t;
  ui.labels(ph === 'menu' ? ((list.length = 0), list) : show.names(list), innerWidth, innerHeight, cap()); S.pos.clear(); for (const q of list) S.pos.set(q.p, q); if (!show.off) sfx.crowd(ph === 'lobby' || ph === 'menu' ? 0.05 : show.world.cheer);
}
const STEP = 1 / 60; let acc = 0;
function tick() { S.clock += STEP; S.t += STEP; step(STEP); show.skip = true; render(STEP); show.skip = false; } // 測試用：只走一格邏輯，不畫
function run(sec) { const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) { S.clock += STEP; S.t += STEP; step(STEP); if (i % 2 === 0 || i === n - 1) { show.skip = i < n - 1; render(STEP * 2); } } show.skip = false; }
function frame(now) { // 邏輯固定每秒 60 格；畫面掉格（最慢到每秒 1 格）時比賽時間照樣走，不會變慢動作
  requestAnimationFrame(frame); const el = Math.min(1, Math.max(0, now - (S.last || now)) / 1000); S.last = now; acc += el; for (let n = 0; acc >= STEP && n < 64; n++, acc -= STEP) { S.clock += STEP; if (!S.busy) S.t += STEP; step(STEP); } if (acc > STEP) acc = 0; if (S.phase === 'play' && S.mod?.song) sfx.sync(S.t); /* 跟拍的項目：音樂跟著比賽時間走（一格畫面對一次，不是每一格邏輯） */ render(Math.min(el, 0.1)); if (!S.busy && el < 0.4 && S.phase !== 'load') show.stage?.meter(el * 1000);
}

// ───────── 啟動與操作 ─────────
function makeQR(url) { const q = qrcode(0, 'M'); q.addData(url); q.make(); const n = q.getModuleCount(), c = document.createElement('canvas'), px = 8, m = 2, x = c.getContext('2d'); c.width = c.height = (n + m * 2) * px; x.fillStyle = '#fffdf8'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#17305e'; for (let r = 0; r < n; r++) for (let k = 0; k < n; k++) if (q.isDark(r, k)) x.fillRect((k + m) * px, (r + m) * px, px, px); return c.toDataURL(); }
const hint = s => { const p = $('#load p'); if (p) p.textContent = s; };
async function openRoom() { let keep = ''; try { keep = sessionStorage.getItem('ydh.code') || ''; } catch (e) { /* 沒差 */ } S.code = await net.open(qparam('code') || keep); try { sessionStorage.setItem('ydh.code', S.code); } catch (e) { /* 沒差 */ } S.url = joinUrl(S.code); S.qr = makeQR(S.url); } // 重新整理後沿用同一個房號，手機會自己連回來
const why = e => ({ 'no-room': '這個頁面拿不到多人房間，請確認已經登入 Claude', network: '連不上配對服務，請檢查網路', 'server-error': '連不上配對服務，請檢查網路', 'browser-incompatible': '這個瀏覽器不支援，請改用 Chrome 或 Edge' })[e?.type] || `開不了房間（${e?.type || e?.message || '不明原因'}）`;
async function tryRoom() { try { await openRoom(); S.offline = ''; } catch (e) { S.offline = why(e); } return !S.offline; } // 連不上也讓大螢幕開得起來，先看電腦選手比
let busyRoom = false; async function retry() { if (busyRoom || !S.offline) return; busyRoom = true; if (await tryRoom()) { sfx.play('good'); if (S.phase === 'lobby') ui.lobby(S); } busyRoom = false; }
setInterval(() => { if (S.phase === 'lobby' || S.phase === 'menu') retry(); }, 15000);
async function boot() {
  hint('整理操場、拉萬國旗');
  const a = show.load().catch(e => { console.error(e); show.off = true; S.net = '這台電腦開不了 3D 畫面，請用新版 Chrome 並開啟硬體加速'; }); await Promise.all([a, tryRoom()]);
  for (let i = 0; i < +(qparam('demo') || 0); i++) { S.phase = 'lobby'; addDemo(); } S.phase = 'load'; show.open('lobby', { ps: S.ps }); ui.lobby(S); enter('lobby'); render(0.016); sfx.music('lobby'); if (!MAN) requestAnimationFrame(frame); setTimeout(() => { const l = $('#load'); l?.classList.add('out'); setTimeout(() => l?.remove(), 700); show.view?.letters?.(); }, 60);
}
const unlock = () => { sfx.unlock(); setTimeout(() => { if (sfx.ac?.state === 'running') ui.sound.remove(); }, 120); };
const mute = () => { ui.bMute.textContent = sfx.toggle() ? '開聲音' : '關聲音'; }, full = () => { if (document.fullscreenElement) document.exitFullscreen?.(); else document.documentElement.requestFullscreen?.().catch(() => {}); };
addEventListener('resize', () => show.size()); addEventListener('pointerdown', unlock); show.onBoom = () => sfx.play('boom');
addEventListener('keydown', e => { unlock(); const k = e.key; if (k === 'Enter' || k === ' ') { if (e.target.closest?.('button')) return; e.preventDefault(); capAct('ok'); } else if (k === 'ArrowUp') capAct('prev'); else if (k === 'ArrowDown') capAct('next'); else if (k === 'ArrowLeft') capAct('pgprev'); else if (k === 'ArrowRight') capAct('pgnext'); else if (k === 'Escape') abort(); else if (/^m$/i.test(k)) mute(); else if (/^d$/i.test(k)) addDemo(); else if (/^p$/i.test(k)) perf(); else if (/^f$/i.test(k)) full(); });
let pf = null; function perf() { // 按 P：看流暢度（每秒幾格、畫質等級、顯示卡）
  if (pf) { clearInterval(pf.t); pf.e.remove(); pf = null; return; } const e = document.createElement('div'), s = show.stage; e.id = 'perf'; ui.root.append(e); let gpu = ''; try { const g = s.r.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); gpu = x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; } catch (x) { /* 看不到就算了 */ } let n = 0, last = performance.now(), worst = 0; const f = t => { if (!pf) return; n++; worst = Math.max(worst, t - (pf.l || t)); pf.l = t; requestAnimationFrame(f); }; pf = { e, t: setInterval(() => { const t = performance.now(), i = s?.r.info.render; e.textContent = `每秒 ${Math.round((n * 1000) / (t - last))} 格，最慢 ${Math.round(worst)} ms｜畫質 ${{ high: '高', mid: '中', low: '低' }[s?.q] || '-'}，解析度 ${s ? s.pipe.w + '×' + s.pipe.h : '-'}｜三角形 ${i ? Math.round(i.triangles / 1000) : '-'}K，${i?.calls} 次繪製｜${gpu}`; n = 0; worst = 0; last = t; }, 1000) }; requestAnimationFrame(f);
}
window.__ydh = { S, GAMES, MENU, tick, sel: id => { S.sel = MENU.findIndex(e => (e.mod ? e.mod.id === id : e.name === id)); }, run, finale, VERSION, capAct, show, ui, sfx, abort, TN }; boot();
