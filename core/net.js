// 連線層：大螢幕（主機）跟手機（手把）之間互傳 JSON。三種線路，其他檔案不用管是哪一種：
//   peer  = PeerJS（WebRTC，瀏覽器對瀏覽器，正式用，不需要自己的伺服器）
//   room  = Claude 作品頁內建的多人房間（作品頁裡擋 WebRTC，所以走這條；開在 claude.ai 時自動選用）
//   local = BroadcastChannel（同一個瀏覽器的不同分頁，網址加 ?net=local，測試用）
/* global Peer */
export const PROTO = 2;
const PREFIX = 'ydh2-', LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // 拿掉 I、O，免得跟 1、0 搞混
const Q = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
export const qparam = k => Q.get(k);
export const hasq = k => Q.has(k);
export function makeCode(r = Math.random) { let s = ''; for (let i = 0; i < 4; i++) s += LETTERS[Math.floor(r() * LETTERS.length)]; return s; }
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
export const netMode = () => (qparam('net') === 'local' ? 'local' : globalThis.claude?.use ? 'room' : 'peer');
export function joinUrl(code) { // 手機要開的網址：同一頁＋#房號，並帶著跟主機一樣的線路參數。作品頁裡看不到自己的公開網址，要寫在 <html data-url>
  const q = new URLSearchParams(); for (const k of ['net', 'peer']) if (Q.has(k)) q.set(k, Q.get(k)); const s = q.toString(), base = document.documentElement.dataset.url || location.href.replace(/[?#].*$/, '').replace(/index\.html$/, '');
  return base + (s ? '?' + s : '') + '#' + code;
}
const err = (type, msg) => Object.assign(new Error(msg || type), { type });
function mkLink(send, close, mtu) {
  return { open: true, onMsg: null, onClose: null, mtu, send(o) { if (this.open) { try { send(o); } catch (e) { /* 線斷了就算了，等重連 */ } } }, close() { this.open = false; try { close(); } catch (e) { /* 已經關了 */ } } };
}

// ───── local 和 room 都是「大家在同一個頻道講話」，用同一套握手：syn → ack → dat … fin ─────
function localBus(code) { const ch = new BroadcastChannel(PREFIX + code), b = { mtu: 1e6, on: null, post: m => ch.postMessage(m), close: () => ch.close() }; ch.onmessage = e => b.on?.(e.data); return b; }
async function roomBus(code, host) {
  const api = await Promise.race([globalThis.claude.use('room'), new Promise(r => setTimeout(r, 15000))]); if (!api) throw err('no-room'); let r = api; try { r = await api.join(PREFIX + code.toLowerCase()); } catch (e) { /* 有些檢視環境不給開小房間，就用整頁共用的大房間，靠房號過濾 */ } const out = host ? 'h' : 'p', enc = new TextEncoder(), size = o => enc.encode(JSON.stringify(o)).length; let q = [], from = new Map();
  const b = { mtu: 2400, on: null, gone: null, post(m) { const n = size(m); if (m.b?.t === 'an') q = q.filter(x => x.m.b?.t !== 'an' || x.m.from !== m.from); q.push({ m, n }); }, close() { clearInterval(tm); flush(); setTimeout(() => { off?.(); r.leave?.(); }, 200); } };
  const flush = () => { let n = 12; const m = []; while (q.length && (m.length === 0 || n + q[0].n + 1 < 3900)) { const x = q.shift(); n += x.n + 1; m.push(x.m); } if (m.length) Promise.resolve(r.emit(out, { c: code, m })).catch(e => { if (/not_/.test(e?.code || '')) b.dead?.(e); }); };
  const tm = setInterval(flush, host ? 50 : 60); // 每人每秒約 40 封的上限，所以併成一封送
  const off = r.on(host ? 'p' : 'h', msg => { if (msg.data?.c !== code) return; for (const m of msg.data.m || []) { if (host && m.from) from.set(m.from, msg.peer); b.on?.(m); } }); r.onPeers?.(e => { for (const p of e.left) { for (const [k, v] of from) if (v === p.peer) { from.delete(k); b.gone?.(k); } } }); return b;
}
function busHost(bus, onLink) {
  const links = new Map(), drop = id => { const l = links.get(id); links.delete(id); if (l?.open) { l.open = false; l.onClose?.(); } }; bus.gone = drop;
  bus.on = m => {
    if (!m || m.to !== 'host') return;
    if (m.k === 'syn') { drop(m.from); const link = mkLink(o => bus.post({ to: m.from, k: 'dat', b: o }), () => { bus.post({ to: m.from, k: 'fin' }); links.delete(m.from); }, bus.mtu); links.set(m.from, link); bus.post({ to: m.from, k: 'ack' }); onLink(link); }
    else if (m.k === 'dat') links.get(m.from)?.onMsg?.(m.b); else if (m.k === 'fin') drop(m.from);
  };
}
function busPad(bus, wait) {
  return new Promise((res, rej) => {
    const id = 'p' + Math.random().toString(36).slice(2, 10); let link = null; const syn = () => bus.post({ to: 'host', from: id, k: 'syn' }), again = setInterval(() => { if (!link) syn(); }, 1500), to = setTimeout(() => { clearInterval(again); if (!link) { bus.close(); rej(err('peer-unavailable')); } }, wait);
    bus.on = m => {
      if (!m || m.to !== id) return;
      if (m.k === 'ack' && !link) { clearTimeout(to); clearInterval(again); link = mkLink(o => bus.post({ to: 'host', from: id, k: 'dat', b: o }), () => { bus.post({ to: 'host', from: id, k: 'fin' }); bus.close(); }, bus.mtu); res(link); }
      else if (m.k === 'dat') link?.onMsg?.(m.b); else if (m.k === 'fin' && link?.open) { link.open = false; bus.close(); link.onClose?.(); }
    };
    addEventListener('pagehide', () => { if (link?.open) bus.post({ to: 'host', from: id, k: 'fin' }); }); syn();
  });
}

// ───── PeerJS ─────
let lib = null; // 只有走這條線才下載函式庫
const loadPeer = () => (globalThis.Peer ? Promise.resolve() : (lib ??= new Promise((res, rej) => { const s = document.createElement('script'); s.src = new URL('../vendor/peerjs.min.js', import.meta.url).href; s.onload = res; s.onerror = () => { lib = null; rej(err('network')); }; document.head.append(s); })));
function peerOpts() { const p = qparam('peer'); if (!p) return { debug: 1 }; const [host, port] = p.split(':'); return { host, port: +port || 9000, path: '/', secure: false, debug: 1 }; } // ?peer=127.0.0.1:9000 → 改連自架的 PeerServer（測試用）

export class HostNet {
  constructor() { this.onLink = null; this.onStatus = null; this.code = ''; }
  async open(want) {
    const mode = netMode(), link = l => this.onLink?.(l); if (mode === 'peer') { await loadPeer(); return this._peer(want); }
    this.code = cleanCode(want) || makeCode(); busHost(mode === 'local' ? localBus(this.code) : await roomBus(this.code, true), link); this.onStatus?.('open'); return this.code;
  }
  _peer(want) {
    return new Promise((res, rej) => {
      let done = false;
      const attempt = (code, n) => {
        const peer = new Peer(PREFIX + code, peerOpts());
        peer.on('open', () => { done = true; this.peer = peer; this.code = code; this.onStatus?.('open'); res(code); });
        peer.on('connection', dc => { let link = null; const gone = () => { if (link?.open) { link.open = false; link.onClose?.(); } }; dc.on('open', () => { link = mkLink(o => dc.send(o), () => dc.close(), 12000); this.onLink?.(link); }); dc.on('data', d => link?.onMsg?.(d)); dc.on('close', gone); dc.on('error', gone); });
        // 配對服務斷線不影響已經連上的手機，但新的手機會進不來，所以要自動接回去
        peer.on('disconnected', () => { this.onStatus?.('lost'); setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500); });
        peer.on('error', e => { if (!done && e.type === 'unavailable-id' && n < 6) { peer.destroy(); const same = want && n < 3; setTimeout(() => attempt(same ? code : makeCode(), n + 1), same ? 900 : 0); } /* 剛重新整理時舊的還沒登出，先等一下用同一個房號 */ else if (!done) { done = true; peer.destroy(); rej(e); } else this.onStatus?.('error:' + e.type); });
      };
      attempt(cleanCode(want) || makeCode(), 0);
    });
  }
}
export class PadNet {
  async connect(code) { const mode = netMode(); if (mode === 'local') return busPad(localBus(code), 1500); if (mode === 'room') return busPad(await roomBus(code, false), 9000); await loadPeer(); return this._peer(code); }
  _peer(code) {
    return new Promise((res, rej) => {
      let done = false; const peer = new Peer(peerOpts()), fail = e => { if (done) return; done = true; clearTimeout(to); try { peer.destroy(); } catch (x) { /* 已經關了 */ } rej(e); }, to = setTimeout(() => fail(err('timeout')), 15000);
      peer.on('open', () => {
        const dc = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' }); let link = null; const gone = () => { if (link?.open) { link.open = false; try { peer.destroy(); } catch (x) { /* 已經關了 */ } link.onClose?.(); } };
        dc.on('open', () => { if (done) return; done = true; clearTimeout(to); link = mkLink(o => dc.send(o), () => { dc.close(); peer.destroy(); }, 12000); res(link); }); dc.on('data', d => link?.onMsg?.(d)); dc.on('close', gone); dc.on('error', gone);
      });
      peer.on('error', fail);
    });
  }
}
