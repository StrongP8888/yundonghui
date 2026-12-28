// 測試用：塞進模擬手機頁面的假感測器，照手把現在的模式自動搖、揮、傾斜、不動
export function fakeSensors(seed) {
  let t = 0, nx = 0.6, at = -9, P = 700; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296, f = 4 + rnd();
  setInterval(() => {
    t += 1 / 60; const el = document.getElementById('pad'); if (!el || window.__calm) return; const mode = el.dataset.mode; let x = 0, y = 9.81, a = 0;
    if (mode === 'pull') { if (t > nx) { nx = t + 1.3 + rnd() * 0.8; const g = (rnd() - 0.5) * 1.6; window.__pad?.pull(Math.sin(g), Math.cos(g), 0.45 + rnd() * 0.5); } y += 22 * Math.sin(2 * Math.PI * f * t); } /* 拉：隔一陣子往前面隨便拉一下；同時一直搖（冰壺刷地用） */
    else if (mode === 'stick') { const k = Math.floor(t * 1.4 + f), g = 0.7 * t + f; window.__pad?.stick(Math.cos(g) * 0.9, Math.sin(g * 1.3) * 0.9, k % 3 === 0, k % 5 === 0); return; } // 搖桿：繞圈推，隔一陣子按一下 A、B
    if (mode === 'shake' || mode === 'lobby') y += 22 * Math.sin(2 * Math.PI * f * t); else if (mode === 'swing') { if (t > nx) { at = t; nx = t + 0.7 + rnd() * 0.4; P = 420 + rnd() * 500; if (rnd() < 0.35) window.__pad?.key?.(); /* 有那顆螢幕鍵的項目，偶爾按一下 */ } a = P * Math.exp(-(((t - at - 0.1) / 0.06) ** 2)); } else if (mode === 'tilt') { const d = (25 * Math.sin(0.8 * t + f) * Math.PI) / 180; x = -9.81 * Math.sin(d); y = 9.81 * Math.cos(d); } else if (mode === 'still' && seed % 5 === 0 && rnd() < 0.004) y += 9;
    else if (mode === 'any') { const k = Math.floor(t / 2.2) % 4; if (k === 0) y += 22 * Math.sin(2 * Math.PI * f * t); else if (k === 1) { if (t > nx) { at = t; nx = t + 0.9; P = 600; } a = P * Math.exp(-(((t - at - 0.1) / 0.06) ** 2)); } else if (k === 2) { const d = ((30 * Math.sin(1.5 * t + f)) * Math.PI) / 180; x = -9.81 * Math.sin(d); y = 9.81 * Math.cos(d); } } // 老師說：輪流搖、揮、左右倒、不動
    dispatchEvent(new DeviceMotionEvent('devicemotion', { accelerationIncludingGravity: { x, y, z: 0.2 }, acceleration: { x: 0, y: 0, z: 0 }, rotationRate: { alpha: a, beta: 0, gamma: 0 }, interval: 16 }));
  }, 1000 / 60);
}
