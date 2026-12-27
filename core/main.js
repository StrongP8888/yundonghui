// 入口：同一個網址兩用。網址後面有 #房號（掃 QR 進來的手機）→ 手把；手機直接打開 → 也是手把，自己輸入房號；其他（電視、電腦）→ 大螢幕。
const q = new URLSearchParams(location.search), small = matchMedia('(pointer:coarse)').matches && Math.min(screen.width, screen.height) < 700, pad = !q.has('host') && (/^#[A-Za-z]{4}$/.test(location.hash) || small), app = document.getElementById('app');
const css = f => new Promise(r => { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL(f, import.meta.url).href; l.onload = l.onerror = r; document.head.append(l); }), js = f => new Promise((r, j) => { const s = document.createElement('script'); s.src = new URL(f, import.meta.url).href; s.onload = r; s.onerror = j; document.head.append(s); });
if (pad) { await css('pad.css'); app.textContent = ''; await import('./pad.js'); }
else {
  const { Flip, h } = await import('./parts.js'); await css('ui.css'); const f = new Flip('zh', '　　　　　'); const box = h('div', f.el, h('p', '載入中')); box.id = 'load'; const cv = h('canvas'), ui = h('div'); cv.id = 'cv'; ui.id = 'ui'; app.replaceChildren(cv, ui, box); document.fonts.load('900 40px "YDH"', '手機運動會').finally(() => f.set('手機運動會', 110)); await js('../vendor/qrcode.js'); await import('./host.js');
}
