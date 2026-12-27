// 介面零件：大螢幕和手機共用。翻牌、動作圖示、建立元素的小工具。
export const h = (sel, ...kids) => { const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' '); for (const k of kids.flat()) if (k != null && k !== false) e.append(k); return e; };
export const on = (e, fn) => { e.addEventListener('click', fn); return e; };
const calm = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

// 翻牌：set('12') 會只翻有變的那幾張
export class Flip {
  constructor(cls = '', text = '') { this.el = h('span.flip' + cls.split(' ').filter(Boolean).map(c => '.' + c).join('')); this.c = []; this.onflip = null; if (text !== '') this.set(text, 0, true); }
  set(str, stagger = 45, quiet = false) {
    const a = [...String(str)]; while (this.c.length > a.length) this.c.pop().el.remove();
    while (this.c.length < a.length) { const mk = k => { const b = h('b'); const i = h('i.' + k, b); return { i, b }; }, c = { v: ' ', t: mk('t'), d: mk('d'), an: null }; c.el = h('span.c', c.t.i, c.d.i); this.el.append(c.el); this.c.push(c); }
    let n = 0; a.forEach((ch, i) => { if (this.c[i].v !== ch) this.turn(this.c[i], ch, quiet || calm ? -1 : n++ * stagger); }); this.el.setAttribute('aria-label', str);
  }
  turn(c, ch, delay) {
    const old = c.v; c.v = ch; if (c.an) { c.an(); c.an = null; } c.t.b.textContent = ch;
    if (delay < 0) { c.d.b.textContent = ch; return; } c.t.b.textContent = old; c.d.b.textContent = old;
    const ft = h('i.t.ft', h('b', old)), fd = h('i.d.fd', h('b', ch)); c.el.append(ft, fd);
    const A = ft.animate([{ transform: 'rotateX(0deg)' }, { transform: 'rotateX(-90deg)' }], { duration: 130, delay, easing: 'ease-in', fill: 'both' }), B = fd.animate([{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0deg)' }], { duration: 210, delay: delay + 130, easing: 'cubic-bezier(.3,1.7,.5,1)', fill: 'both' });
    const end = () => { A.cancel(); B.cancel(); ft.remove(); fd.remove(); c.t.b.textContent = c.d.b.textContent = c.v; c.an = null; }; c.an = end; B.onfinish = end;
    const tm = setTimeout(() => { if (c.an === end) c.t.b.textContent = ch; }, delay); A.oncancel = () => clearTimeout(tm); this.onflip?.();
  }
  tone(k) { if (this.k === k) return; if (this.k) this.el.classList.remove(this.k); this.k = k; if (k) this.el.classList.add(k); }
}

// 動作圖示：右手握著手機
const SKIN = '#ffd3ae', SK2 = '#eeb48a';
const HAND = `<g class="ph"><path d="M42 104 41 80Q33 72 33 58h34v20q-1 6-3 9l2 17z" fill="${SK2}"/><rect x="35" y="15" width="31" height="61" rx="6" fill="#0d1d3d"/><rect x="38" y="20" width="25" height="49" rx="2" fill="#fffdf8"/><path d="M44 41h13M44 48h13" stroke="#e33b2e" stroke-width="3.4" stroke-linecap="round"/>${[36, 46, 56, 66].map((y, i) => `<rect x="${57 + (i === 3 ? 1.5 : i === 0 ? 1 : 0)}" y="${y}" width="16" height="9.4" rx="4.7" fill="${SKIN}" stroke="${SK2}" stroke-width="1"/>`).join('')}<path d="M38 82Q27 69 31 55q1.6-6 6.4-5.2 4 1 3.4 6.4-.6 6 3 11.800Q42 76 42 84z" fill="${SKIN}" stroke="${SK2}" stroke-width="1"/></g>`;
const L = d => `<path d="${d}" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
const MOVE = { shake: L('M20 30v-9M14 38V24M80 30v-9M86 38V24M20 72v9M14 64v14M82 74v9M88 66v14'), swing: L('M84 20Q50-2 20 22') + L('M31 24 19 23l1-12'), tilt: L('M15 38q3-15 14-22') + L('M19 17l11-2-1 11') + L('M85 38Q82 23 71 16') + L('M81 17 70 15l1 11'), pull: L('M50 13V1') + L('M43 8l7-7 7 7') + L('M86 30v20') + L('M80 44l6 7 6-7'), still: '', idle: '' };
// 搖桿模式的圖示：手機橫拿，左手拇指推搖桿、右手拇指按鍵
const STICK = `<rect x="14" y="30" width="72" height="40" rx="7" fill="#0d1d3d"/><rect x="19" y="34" width="62" height="32" rx="3" fill="#fffdf8"/><circle cx="35" cy="50" r="9.5" fill="none" stroke="#c9c2b2" stroke-width="2.4"/><g class="mo"><circle cx="35" cy="50" r="5.6" fill="#e33b2e"/></g><circle cx="72" cy="54" r="5.4" fill="#ffd23f"/><circle cx="62" cy="44" r="4.2" fill="#2456a6"/><path d="M4 92Q10 66 30 58q6-2 8 2 1 5-5 8-9 5-11 24z" fill="${SKIN}" stroke="${SK2}" stroke-width="1"/><path d="M96 92Q90 68 76 61q-6-2-8 2-1 5 5 8 7 4 9 21z" fill="${SKIN}" stroke="${SK2}" stroke-width="1"/>`;
export function gesture(mode) { const e = h('div.gest.g-' + (mode === 'stick' ? 'stick' : MOVE[mode] == null ? 'idle' : mode)); e.innerHTML = mode === 'stick' ? `<svg viewBox="0 0 100 100" aria-hidden="true">${STICK}</svg>` : `<svg viewBox="0 0 100 100" aria-hidden="true">${HAND}<g class="mo">${MOVE[mode] || ''}</g></svg>`; return e; }
export const CHECK = () => { const s = h('span'); s.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.500 10.500l4.500 4.500 8.500-10" fill="none" stroke="currentColor" stroke-width="3.600" stroke-linecap="round" stroke-linejoin="round"/></svg>'; return s.firstChild; };
export const VERB = { shake: '搖', swing: '揮', tilt: '轉', still: '定', any: '？', stick: '動', pull: '拉' };
