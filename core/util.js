// 純數學小工具。不碰瀏覽器，Node 測試也用得到。
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const sat = v => (v < 0 ? 0 : v > 1 ? 1 : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const easeOut = t => 1 - (1 - sat(t)) ** 3;
export const easeIO = t => { t = sat(t); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const back = t => { t = sat(t); const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; }; // 衝過頭再回來
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)); // 跟幀率無關的跟隨
export const angDamp = (a, b, k, dt) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return a + d * (1 - Math.exp(-k * dt)); };
export function rng32(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const gauss = r => (r() + r() + r() + r() - 2) * 1.7320508; // 近似常態分布，標準差 1
// 平滑的一維雜訊，給鏡頭手持晃動、旗子、待機動作用
const h1 = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const noise = t => { const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f); return lerp(h1(i), h1(i + 1), u) * 2 - 1; };
