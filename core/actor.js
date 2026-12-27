// 角色：約 2.3 頭身的公仔，一個角色一張蒙皮網格＋臉＋號碼布＋頭帶尾巴。
// 動作全部是程式算的姿勢函式（跑、拉、丟、跳、推、定格、歡呼、跌倒…），新項目直接拿來組合。
import { T } from './stage.js';
import { toy, G, mx } from './geo.js';
import { canvasTex } from './world.js';
import { clamp, lerp, smooth, sat, noise, TAU } from './util.js';

// 骨頭：0 髖 1 胸 2 頭 3 左上臂 4 左前臂 5 左手 6 右上臂 7 右前臂 8 右手 9 左大腿 10 左小腿 11 左腳 12 右大腿 13 右小腿 14 右腳（角色面向 +Z，左手在 +X）
const REST = [[0, 0.5, 0, -1], [0, 0.62, 0, 0], [0, 0.9, 0, 1], [0.2, 0.815, 0, 1], [0.2, 0.635, 0, 3], [0.2, 0.47, 0, 4], [-0.2, 0.815, 0, 1], [-0.2, 0.635, 0, 6], [-0.2, 0.47, 0, 7], [0.095, 0.46, 0, 0], [0.095, 0.27, 0, 9], [0.095, 0.075, 0, 10], [-0.095, 0.46, 0, 0], [-0.095, 0.27, 0, 12], [-0.095, 0.075, 0, 13]];
export const B = { hip: 0, chest: 1, head: 2, aL: 3, fL: 4, hL: 5, aR: 6, fR: 7, hR: 8, lL: 9, sL: 10, tL: 11, lR: 12, sR: 13, tR: 14 };
export const LOOKS = 10;
const SKIN = ['#ffd7b5', '#f6c49a', '#ffe2cc', '#e2a877', '#f9cfa6', '#c98a5c', '#ffdcbf', '#8f5b3c'];
const HAIR = ['#2b211f', '#3a2a24', '#1c1a1f', '#5a3b29', '#24201f', '#d9d4cc', '#f3efe8', '#7a4b2c', '#2a2430', '#46302a'];
const ACC = ['#ffd23f', '#3fb8e6', '#ff8a3d', '#7bd16b', '#ff7fb0', '#9d7bff', '#37d0b5', '#ff5a5a', '#f4a3ff', '#b8e04a', '#5a8cff', '#ffb36b', '#2fd07f', '#ff6fd0', '#8fe0ff', '#ffe98a'];
export const accent = i => ACC[((i % 16) + 16) % 16];
const TEAM = [{ shirt: '#e2362a', shorts: '#fbf8f0', trim: '#fff6e8', band: '#e2362a' }, { shirt: '#fbf8f0', shorts: '#2456a6', trim: '#2456a6', band: '#ffffff' }];
const NPC = { shirt: '#ffd23f', shorts: '#3b4a5c', trim: '#3b4a5c', band: '#ffd23f' }; // 工作人員

const HC = 1.17, HR = 0.335;
// 頭形：下半部比較寬的飯糰臉
function skull(v, k = 1) { const y = v.y / HR, w = 1.03 + 0.07 * smooth(0.5, -0.5, y) - 0.05 * smooth(0.4, 1, y); v.x *= w * k; v.z *= (0.97 + 0.03 * smooth(0.3, -0.6, y)) * k; v.y *= 0.94 * k; return v; }
const warp = (g, fn) => { const p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, i); p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals(); return g; };
// 髮型：比頭大一點的殼，髮際線以下縮進頭裡。line(方位角, 前後) 回傳髮際線高度（-1～1）
function hairCap(k, line, bump) { return warp(G.ball(HR, 34, 24), v => { const n = v.clone().normalize(), a = Math.atan2(n.x, n.z), h = line(a, n.z), t = smooth(h - 0.07, h + 0.05, n.y); skull(v, 1); const s = lerp(0.9, k + (bump ? bump(n, a) : 0), t); v.multiplyScalar(s); }); }
const front = (a, w = 1.05) => smooth(w, w * 0.45, Math.abs(a));
const STYLES = [
  () => [[hairCap(1.1, a => lerp(-0.18, 0.36 + 0.07 * Math.sin(a * 9), front(a)), (n, a) => 0.03 * Math.max(0, n.y) * Math.sin(a * 5))]], // 0 短髮
  () => [[hairCap(1.15, a => lerp(-0.72, 0.3, front(a, 0.95)), n => 0.05 * smooth(0, -0.7, n.y))]], // 1 妹妹頭
  () => [[hairCap(1.09, a => lerp(-0.25, 0.4 - 0.1 * Math.abs(a), front(a)))], ...[1, -1].flatMap(s => [[G.puff(0.15, 2, 0.08, s + 2).scale(0.85, 1.25, 0.85), mx(s * 0.45, 0.02, -0.08, 0, 0, s * 0.5)], [G.tor(0.06, 0.028, 6, 14), mx(s * 0.36, 0.13, -0.06, 0, 1.2, 0), 8]])], // 2 雙馬尾
  () => [[hairCap(1.07, a => lerp(-0.1, 0.42 + 0.05 * Math.sin(a * 11), front(a)))], ...Array.from({ length: 11 }, (_, i) => { const a = i * 2.4, r = 0.05 + i * 0.022; return [G.cone(0.085, 0.24, 7), mx(Math.cos(a) * r, 0.33 - r * 0.34, Math.sin(a) * r - 0.02, Math.sin(a) * r * 2.6 - 0.15, 0, -Math.cos(a) * r * 2.6)]; })], // 3 刺蝟頭
  () => [[hairCap(1.08, a => lerp(-0.3, 0.44, front(a, 1.2)))], [G.puff(0.155, 2, 0.06, 3), mx(0, 0.41, -0.06)], [G.tor(0.09, 0.03, 6, 16), mx(0, 0.3, -0.05, 1.45), 8]], // 4 丸子頭
  () => [[hairCap(1.17, a => lerp(-0.42, 0.34, front(a, 0.95)), (n, a) => 0.055 * Math.sin(n.x * 17 + 1) * Math.sin(n.y * 17) * Math.sin(n.z * 17 + 2))], [G.tor(0.083, 0.012, 6, 20), mx(0.125, -0.02, HR + 0.03, 0, 0.36, 0), 9], [G.tor(0.083, 0.012, 6, 20), mx(-0.125, -0.02, HR + 0.03, 0, -0.36, 0), 9], [G.cap(0.01, 0.05), mx(0, 0, HR + 0.045, 0, 0, Math.PI / 2), 9]], // 5 阿嬤捲捲頭＋眼鏡
  () => [[hairCap(1.07, a => (Math.abs(a) < 1.15 ? 2 : -0.1), n => (n.y > 0.32 ? -0.2 : 0.02))], ...[1, -1].map(s => [G.cap(0.022, 0.085, 4, 8), mx(s * 0.055, -0.105, HR + 0.018, 0, s * 0.25, Math.PI / 2 - s * 0.28)])], // 6 阿公：側邊白髮＋白鬍子
  () => [[hairCap(1.09, a => lerp(-0.22, 0.38 - 0.16 * Math.max(0, Math.sin(a * 1.4 + 0.4)), front(a)))], [G.puff(0.14, 2, 0.08, 5).scale(0.9, 1.9, 0.9), mx(0, -0.02, -0.46, 0.42)], [G.tor(0.06, 0.03, 6, 14), mx(0, 0.2, -0.36, 0.5), 8]], // 7 馬尾
  () => [[hairCap(1.14, () => 0.12, n => 0.03 * smooth(0.5, 0.1, n.y))]], // 8 西瓜皮
  () => [[hairCap(1.24, a => lerp(-0.3, 0.34, front(a, 0.95)), n => 0.04 * Math.sin(n.x * 9) * Math.sin(n.y * 9 + 1) * Math.sin(n.z * 9))]], // 9 爆炸頭
];
const bodies = new Map();
function bodyGeo(style) { // 同一種髮型的角色共用幾何，顏色用 part 編號查調色盤
  if (bodies.has(style)) return bodies.get(style);
  const L = [], add = (g, part, w, m) => { g = g.index ? g : T.mergeVertices(g); for (const k of Object.keys(g.attributes)) if (!'position normal'.includes(k)) g.deleteAttribute(k); if (m) g.applyMatrix4(m); g = g.toNonIndexed(); const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4), pa = new Float32Array(n).fill(part), v = new T.Vector3(); for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i); const [a, b, t] = typeof w === 'number' ? [w, w, 0] : w(v); si.set([a, b, 0, 0], i * 4); sw.set([1 - t, t, 0, 0], i * 4); } g.setAttribute('skinIndex', new T.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.Float32BufferAttribute(sw, 4)); g.setAttribute('part', new T.BufferAttribute(pa, 1)); L.push(g); };
  const torsoW = v => [0, 1, smooth(0.5, 0.68, v.y)];
  add(G.lathe([[0.176, 0.445], [0.192, 0.45], [0.197, 0.5], [0.192, 0.6], [0.18, 0.7], [0.158, 0.79], [0.112, 0.86], [0.075, 0.885], [0.06, 0.88]], 28).scale(1, 1, 0.84), 1, torsoW);
  add(G.lathe([[0.194, 0.447], [0.2, 0.455], [0.2, 0.478], [0.196, 0.484]], 28).scale(1, 1, 0.845), 7, torsoW); add(G.tor(0.078, 0.014, 8, 22), 7, 1, mx(0, 0.876, 0, Math.PI / 2, 0, 0, 1, 0.9, 1));
  add(G.lathe([[0.02, 0.38], [0.1, 0.385], [0.165, 0.42], [0.18, 0.47], [0.17, 0.52]], 24).scale(1, 1, 0.84), 2, 0); add(G.cyl(0.062, 0.066, 0.12, 14), 0, 1, mx(0, 0.9, 0));
  for (const s of [1, -1]) {
    const k = s > 0 ? 0 : 3, x = s * 0.095, X = s * 0.2, leg = v => (v.y > 0.36 ? [0, 9 + k, smooth(0.5, 0.42, v.y)] : [9 + k, 10 + k, smooth(0.315, 0.225, v.y)]), arm = v => [3 + k, 4 + k, smooth(0.68, 0.59, v.y)];
    add(G.lathe([[0.08, 0.475], [0.094, 0.44], [0.1, 0.38], [0.107, 0.305], [0.098, 0.3], [0.07, 0.31]], 16), 2, v => (v.y > 0.34 ? [0, 9 + k, smooth(0.5, 0.42, v.y)] : [9 + k, 10 + k, 0.12]), mx(x, 0, 0));
    add(G.lathe([[0.1075, 0.306], [0.109, 0.312], [0.107, 0.326], [0.103, 0.33]], 16), 7, v => [9 + k, 10 + k, 0.12], mx(x, 0, 0));
    add(G.lathe([[0.062, 0.45], [0.062, 0.33], [0.058, 0.27], [0.056, 0.2], [0.05, 0.1], [0.04, 0.07]], 14), 0, leg, mx(x, 0, 0)); add(G.lathe([[0.05, 0.175], [0.062, 0.172], [0.062, 0.15], [0.056, 0.11], [0.054, 0.07]], 14), 3, 10 + k, mx(x, 0, 0));
    add(warp(G.ball(0.11, 18, 12), v => { v.x *= 0.72; v.z = v.z * 1.12 + 0.035; v.y = Math.max(v.y * (v.z > 0.05 ? 0.62 : 0.8), -0.045); }), 4, 11 + k, mx(x, 0.062, 0)); add(warp(G.cyl(0.11, 0.11, 0.03, 20), v => { v.x *= 0.76; v.z = v.z * 1.18 + 0.036; }), 8, 11 + k, mx(x, 0.017, 0));
    add(G.lathe([[0.02, 0.86], [0.055, 0.85], [0.078, 0.81], [0.083, 0.76], [0.088, 0.7], [0.08, 0.695], [0.05, 0.7]], 16), 1, v => [1, 3 + k, smooth(0.09, 0.19, Math.abs(v.x))], mx(X, 0, 0)); add(G.lathe([[0.0885, 0.698], [0.0905, 0.704], [0.089, 0.722], [0.084, 0.725]], 16), 7, 3 + k, mx(X, 0, 0));
    add(G.lathe([[0.055, 0.8], [0.055, 0.7], [0.052, 0.63], [0.049, 0.55], [0.045, 0.48], [0.034, 0.45]], 14), 0, arm, mx(X, 0, 0)); add(G.tor(0.046, 0.014, 8, 16), 6, 4 + k, mx(X, 0.515, 0, Math.PI / 2)); add(G.ball(0.078, 16, 12), 0, 5 + k, mx(X, 0.428, 0.004, 0, 0, 0, 0.88, 1.04, 0.84)); add(G.cap(0.026, 0.036, 4, 8), 0, 5 + k, mx(X - s * 0.026, 0.442, 0.06, 0.7, 0, 0));
    add(G.ball(0.075, 14, 10), 0, 2, mx(s * 0.345, HC - 0.03, -0.01, 0, 0, 0, 0.5, 1, 0.8));
  }
  add(warp(G.ball(HR, 34, 24), v => skull(v)), 0, 2, mx(0, HC, 0)); add(G.ball(0.026, 10, 8), 0, 2, mx(0, HC - 0.045, HR * 0.985 + 0.004, 0, 0, 0, 1.1, 0.85, 0.9));
  for (const [g, m, part] of STYLES[style % STYLES.length]()) add(g, part ?? 5, 2, mx(0, HC, 0).multiply(m || mx()));
  // 頭帶：貼著頭髮外圍一圈，後面打結
  const hk = [1.12, 1.17, 1.11, 1.1, 1.1, 1.2, 1.09, 1.11, 1.16, 1.26][style % 10]; const bandG = new T.CylinderGeometry(1, 1, 0.075, 44, 1, true), e = warp(bandG, v => { const a = Math.atan2(v.x, v.z), y = v.y, n = new T.Vector3(Math.sin(a), 0.36, Math.cos(a)).normalize().multiplyScalar(HR); skull(n, hk + (Math.abs(y) < 0.03 ? 0.01 : 0.006)); v.set(n.x, n.y + y - Math.cos(a) * -0.012 - 0.01, n.z); }); add(e, 6, 2, mx(0, HC, 0)); add(G.ball(0.045, 10, 8), 6, 2, mx(0, HC + 0.11, -HR * hk * 0.96, 0, 0, 0, 1.3, 0.9, 0.7));
  const g = T.mergeGeometries(L); bodies.set(style, g); g.userData.hk = hk; return g;
}

// 臉：4×2 格的表情圖
export const FACE = { idle: 0, blink: 1, effort: 2, happy: 3, dizzy: 4, sad: 5, shock: 6, focus: 7 };
let faceTex = null;
function faces() {
  return (faceTex ??= canvasTex(1024, 512, g => {
    const ink = '#2a1a1c', E = [[82, 118], [174, 118]]; g.lineCap = g.lineJoin = 'round';
    const line = (pts, w = 9, c = ink) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }, arc = (x, y, r, a, b, w = 9) => { g.strokeStyle = ink; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); }, el = (x, y, a, b, c) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, 0, 0, TAU); g.fill(); };
    const cheeks = (k = 0.5) => { for (const x of [44, 212]) { const q = g.createRadialGradient(x, 160, 2, x, 160, 26); q.addColorStop(0, `rgba(255,108,96,${k})`); q.addColorStop(1, 'rgba(255,108,96,0)'); g.fillStyle = q; g.fillRect(x - 28, 134, 56, 52); } };
    const eyes = (s = 1, dy = 0) => { for (const [x, y] of E) { el(x, y + dy, 14 * s, 21 * s, ink); el(x - 5, y - 8 + dy, 5.5, 6.5, '#fff'); el(x + 5, y + 8 + dy, 3, 3.5, 'rgba(255,255,255,.75)'); } }, brows = (a, y = 76, w = 9) => { line([[66, y - a], [98, y + a]], w); line([[190, y - a], [158, y + a]], w); };
    const cell = (i, fn) => { g.save(); g.translate((i % 4) * 256, Math.floor(i / 4) * 256); fn(); g.restore(); };
    cell(0, () => { cheeks(); eyes(); brows(-2); arc(128, 154, 20, 0.35, Math.PI - 0.35); });
    cell(1, () => { cheeks(); for (const [x, y] of E) arc(x, y - 4, 16, 0.25, Math.PI - 0.25); brows(-2); arc(128, 154, 20, 0.35, Math.PI - 0.35); });
    cell(2, () => { cheeks(0.8); line([[66, 104], [96, 120], [66, 136]], 10); line([[190, 104], [160, 120], [190, 136]], 10); brows(9, 82, 11); g.fillStyle = '#fff'; g.strokeStyle = ink; g.lineWidth = 7; g.beginPath(); g.roundRect(98, 160, 60, 30, 12); g.fill(); g.stroke(); line([[98, 175], [158, 175]], 4); for (const x of [113, 128, 143]) line([[x, 162], [x, 188]], 4); });
    cell(3, () => { cheeks(0.7); for (const [x, y] of E) arc(x, y + 8, 18, Math.PI + 0.3, -0.3, 10); brows(-5, 70); g.fillStyle = '#7d1f24'; g.beginPath(); g.moveTo(92, 156); g.quadraticCurveTo(128, 166, 164, 156); g.quadraticCurveTo(160, 210, 128, 210); g.quadraticCurveTo(96, 210, 92, 156); g.fill(); g.save(); g.clip(); el(128, 208, 24, 16, '#ff7d7a'); g.fillStyle = '#fff'; g.fillRect(96, 152, 64, 14); g.restore(); });
    cell(4, () => { cheeks(0.6); for (const [x, y] of E) { g.strokeStyle = ink; g.lineWidth = 7; g.beginPath(); for (let i = 0; i < 40; i++) { const a = i * 0.36, r = 2 + i * 0.52; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.stroke(); } line([[96, 176], [110, 166], [124, 178], [138, 166], [152, 178], [162, 170]], 8); });
    cell(5, () => { cheeks(0.4); eyes(0.95, 2); brows(-9, 80); arc(128, 190, 18, Math.PI + 0.4, -0.4); g.fillStyle = '#7ccbf5'; for (const [x, y] of [[66, 150], [192, 146]]) { g.beginPath(); g.moveTo(x, y - 12); g.quadraticCurveTo(x + 13, y + 10, x, y + 14); g.quadraticCurveTo(x - 13, y + 10, x, y - 12); g.fill(); } });
    cell(6, () => { for (const [x, y] of E) { el(x, y, 25, 28, ink); el(x, y, 19, 22, '#fff'); el(x, y + 2, 7, 8, ink); } brows(-6, 66); el(128, 184, 17, 22, ink); el(128, 188, 11, 13, '#b8383a'); });
    cell(7, () => { cheeks(0.45); eyes(1, 2); brows(8, 84, 11); line([[112, 172], [146, 170]], 9); });
  }, { generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }));
}
const facePatch = (() => { let g; return () => (g ??= (() => { const a = 0.98, s = new T.SphereGeometry(HR, 24, 18, Math.PI / 2 - a, a * 2, 0.86, 1.36); const m = warp(s, v => { skull(v); v.multiplyScalar(1.006); }); m.translate(0, HC - 0.9, 0); return m; })()); })();
const bibTex = new Map();
function bib(num, team) { const k = num + '|' + team; if (!bibTex.has(k)) bibTex.set(k, canvasTex(256, 208, (g, w, h) => { g.fillStyle = '#fffdf6'; g.fillRect(0, 0, w, h); g.fillStyle = team ? '#2456a6' : '#e2362a'; g.fillRect(0, 0, w, 34); g.fillRect(0, h - 14, w, 14); g.fillStyle = '#1d1b22'; g.font = '150px "YDH Num",Anton,Impact,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(num), w / 2, h / 2 + 18); for (const [x, y] of [[16, 17], [w - 16, 17], [16, h - 26], [w - 16, h - 26]]) { g.fillStyle = '#c9ced2'; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); } })); return bibTex.get(k); }
const bibGeo = (() => { let g; return () => (g ??= (() => { const mk = b => { const c = new T.CylinderGeometry(0.187, 0.2, 0.185, 14, 3, true, -0.66 + (b ? Math.PI : 0), 1.32); c.scale(1, 1, 0.85); c.translate(0, 0.645 - 0.62, b ? -0.006 : 0.006); return c; }; return T.mergeGeometries([mk(0), mk(1)]); })()); })();
const tailGeo = (() => { let g; return () => (g ??= (() => { const mk = (x, r) => { const p = new T.PlaneGeometry(0.062, 0.36, 1, 6); p.translate(0, -0.18, 0); warp(p, v => { v.z -= Math.sin(-v.y * 5) * 0.035; }); p.applyMatrix4(mx(x, 0, 0, 0.35, 0, r)); return p; }; return T.mergeGeometries([mk(0.02, 0.24), mk(-0.02, -0.2)]); })()); })();
const X = v => new T.Color(v), Q1 = new T.Quaternion(), V1 = new T.Vector3(), V2 = new T.Vector3(), V3 = new T.Vector3(), V4 = new T.Vector3(), DOWN = new T.Vector3(0, -1, 0), M1 = new T.Matrix4();

export class Actor {
  constructor(o = {}) {
    this.g = new T.Group(); this.root = new T.Group(); this.g.add(this.root); this.P = new Float32Array(51); this.Tg = new Float32Array(51); this.face = 0; this.seed = o.seed ?? Math.random() * 99; this.t = this.seed; this.blink = 1 + (this.seed % 3); this.kk = 16; this.style = -1;
    this.pal = Array.from({ length: 10 }, () => new T.Color()); this.bones = REST.map(() => new T.Bone()); REST.forEach(([x, y, z, p], i) => { const b = this.bones[i], q = p < 0 ? [0, 0, 0] : REST[p]; b.position.set(x - q[0], y - q[1], z - q[2]); if (p >= 0) this.bones[p].add(b); });
    this.u = { uPal: { value: this.pal } }; this.mat = toy({ vertexColors: false, roughness: 0.56, key: 'act', rim: 1.25, u: this.u, vsHead: 'attribute float part; uniform vec3 uPal[10]; varying vec3 vP;', vs: 'vP = uPal[int(part + .5)];', fsHead: 'varying vec3 vP;', fs: 'diffuseColor.rgb = vP;' });
    this.uc = { uCell: { value: new T.Vector2() }, uFace: { value: faces() } }; const fm = toy({ vertexColors: false, roughness: 0.5, transparent: true, key: 'face', rim: 0.8, u: this.uc, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vsHead: 'varying vec2 vQ;', vs: 'vQ = uv;', fsHead: 'varying vec2 vQ; uniform vec2 uCell; uniform sampler2D uFace;', fs: '{ vec4 f = texture2D(uFace, vec2((vQ.x + uCell.x) / 4., (vQ.y + 1. - uCell.y) / 2.)); if (f.a < .02) discard; diffuseColor = vec4(f.rgb / max(f.a, .001) * f.a + diffuseColor.rgb * 0., f.a); diffuseColor.rgb = f.rgb; }' });
    this.fm = new T.Mesh(facePatch(), fm); this.fm.receiveShadow = true; this.bones[2].add(this.fm);
    this.bib = new T.Mesh(bibGeo(), new T.MeshStandardMaterial({ roughness: 0.85, side: T.FrontSide })); this.bib.receiveShadow = true; this.bones[1].add(this.bib);
    this.tm = toy({ vertexColors: false, roughness: 0.7, side: T.DoubleSide, key: 'tail', rim: 0.6 }); this.tail = new T.Mesh(tailGeo(), this.tm); this.tail.castShadow = true; this.bones[2].add(this.tail); this.tv = 0; this.ta = 0; this.last = new T.Vector3();
    this.set(o);
  }
  set(o) { // team 0|1、npc、look {h 髮型, s 膚色, c 髮色, a 重點色}、num 號碼
    this.o = { ...this.o, ...o }; const q = this.o, k = q.look || {}, h = (k.h ?? 0) % STYLES.length, tm = q.npc ? NPC : TEAM[q.team || 0], P = this.pal, hc = h === 5 ? 5 : h === 6 ? 6 : k.c ?? 0;
    P[0].set(SKIN[(k.s ?? 0) % SKIN.length]); P[1].set(tm.shirt); P[2].set(tm.shorts); P[3].set('#fffdf6'); P[4].set(accent(k.a ?? 0)); P[5].set(HAIR[hc % HAIR.length]); P[6].set(tm.band); P[7].set(tm.trim); P[8].set('#fffaf0'); P[9].set('#2a2528'); this.tm.color.set(tm.band);
    if (h !== this.style) { this.style = h; const g = bodyGeo(h); if (this.mesh) { this.root.remove(this.mesh); this.root.remove(this.bones[0]); } this.root.updateMatrixWorld(true); this.mesh = new T.SkinnedMesh(g, this.mat); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; const keep = this.bones.map(b => b.quaternion.clone()); this.bones.forEach(b => b.quaternion.identity()); this.bones[0].position.set(0, 0.5, 0); this.mesh.add(this.bones[0]); this.root.add(this.mesh); this.root.position.set(0, 0, 0); this.root.rotation.set(0, 0, 0); this.root.scale.setScalar(1); const gp = this.g.position.clone(), gq = this.g.quaternion.clone(), par = this.g.parent; par?.remove(this.g); this.g.position.set(0, 0, 0); this.g.quaternion.identity(); this.g.updateMatrixWorld(true); this.skel ? this.skel.dispose() : 0; this.skel = new T.Skeleton(this.bones); this.mesh.bind(this.skel, new T.Matrix4()); this.mesh.bindMode = 'attached'; this.g.position.copy(gp); this.g.quaternion.copy(gq); par?.add(this.g); this.bones.forEach((b, i) => b.quaternion.copy(keep[i])); this.tail.position.set(0, HC - 0.9 + 0.1, -HR * g.userData.hk - 0.01); }
    this.bib.visible = !q.npc && q.num != null; if (this.bib.visible) { this.bib.material.map = bib(q.num, q.team || 0); this.bib.material.needsUpdate = true; } return this;
  }
  at(x, y, z, ry) { this.g.position.set(x, y, z); if (ry != null) this.g.rotation.y = ry; return this; }
  // ── 姿勢：寫進 Tg，apply() 時平滑追過去 ──
  z() { this.Tg.fill(0); return this; } j(b, x = 0, y = 0, z = 0) { const i = b * 3, t = this.Tg; t[i] += x; t[i + 1] += y; t[i + 2] += z; return this; } r(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) { const t = this.Tg; t[45] += x; t[46] += y; t[47] += z; t[48] += rx; t[49] += ry; t[50] += rz; return this; }
  idle(k = 1) { const t = this.t, s = Math.sin(t * 2.1); this.kk = 10; return this.z().j(1, 0.02 + s * 0.02, Math.sin(t * 0.6) * 0.05).j(2, -0.03 - s * 0.015 + noise(t * 0.4) * 0.07, noise(t * 0.33 + 5) * 0.32 * k, noise(t * 0.5 + 9) * 0.05).j(3, 0.05, 0, 0.16 + s * 0.02).j(6, 0.05, 0, -0.16 - s * 0.02).j(4, -0.25).j(7, -0.25).j(9, 0, 0, 0.05).j(12, 0, 0, -0.05).r(Math.sin(t * 0.9) * 0.012, 0, 0, 0, 0, Math.sin(t * 0.9) * 0.02); }
  run(ph, k = 1, lean = 0.2) { const s = Math.sin(ph), c = Math.cos(ph); this.kk = 38; return this.z().j(9, -s * 1.0 * k - 0.12 * k).j(12, s * 1.0 * k - 0.12 * k).j(10, 0.12 + (0.2 + 1.35 * Math.max(0, c)) * k).j(13, 0.12 + (0.2 + 1.35 * Math.max(0, -c)) * k).j(11, 0.25 * s * k).j(14, -0.25 * s * k).j(3, s * 1.05 * k + 0.1, 0, 0.2).j(6, -s * 1.05 * k + 0.1, 0, -0.2).j(4, -0.3 - 1.3 * k).j(7, -0.3 - 1.3 * k).j(1, lean * k, s * 0.2 * k, 0).j(2, -lean * 0.7 * k, -s * 0.14 * k).r(0, Math.abs(c) * 0.075 * k, 0, lean * 0.35 * k, 0, s * 0.035 * k); }
  pull(e, ph) { const s = Math.sin(ph); this.kk = 20; return this.z().r(0, -0.05 - e * 0.02, 0, -0.34 - 0.2 * e, 0, s * 0.03 * e).j(9, -0.62 - s * 0.24 * e).j(12, -0.2 + s * 0.3 * e).j(10, 0.52 + Math.max(0, s) * 0.5 * e).j(13, 0.8 + Math.max(0, -s) * 0.5 * e).j(11, 0.36).j(14, -0.1).j(1, 0.12 - 0.1 * e, s * 0.07 * e).j(2, 0.18 + e * 0.05 + Math.sin(ph * 2.3) * 0.06 * e, 0, s * 0.08 * e).j(3, -1.25).j(6, -1.25).j(4, -0.4).j(7, -0.4); }
  hold(k = 1) { const s = Math.sin(this.t * 3); return this.idle(0.5).j(6, -2.35 * k, 0, 0.35).j(7, -0.85 * k + s * 0.05).j(1, -0.08, 0.16).j(3, -0.55, 0, 0.12).j(4, -0.5); } // 舉著沙包準備丟
  toss(u) { this.kk = 46; const a = u < 0.3 ? lerp(-3.1, -1.1, u / 0.3) : lerp(-1.1, -0.3, sat((u - 0.3) / 0.7)); return this.z().j(6, a, 0, -0.12).j(7, u < 0.3 ? -0.35 : -0.15).j(3, 0.5, 0, 0.4).j(4, -0.5).j(1, u < 0.4 ? 0.24 : 0.12, -0.2).j(2, -0.36).j(9, -0.35).j(12, 0.35).j(10, 0.25).j(13, 0.15).r(0, u < 0.5 ? 0.05 : 0, 0, 0.1); }
  jump(k) { this.kk = 26; return this.z().j(3, -0.35, 0, 1.0 + k * 1.1).j(6, -0.35, 0, -1.0 - k * 1.1).j(4, -0.5).j(7, -0.5).j(9, -0.75 * k, 0, 0.1).j(12, -0.75 * k, 0, -0.1).j(10, 1.35 * k).j(13, 1.35 * k).j(11, 0.4 * k).j(14, 0.4 * k).j(1, 0.08).j(2, -0.12); }
  squat(k) { this.kk = 24; return this.z().r(0, -0.13 * k, 0).j(9, -0.85 * k, 0, 0.1).j(12, -0.85 * k, 0, -0.1).j(10, 1.35 * k).j(13, 1.35 * k).j(11, -0.5 * k).j(14, -0.5 * k).j(1, 0.26 * k).j(2, -0.2 * k).j(3, 0.6 * k, 0, 0.2).j(6, 0.6 * k, 0, -0.2).j(4, -0.5).j(7, -0.5); }
  cheer(sp = 7) { const t = this.t * sp, h = Math.abs(Math.sin(t)); this.kk = 22; return this.z().j(3, -0.15, 0, 2.55 + Math.sin(t * 2) * 0.22).j(6, -0.15, 0, -2.55 - Math.sin(t * 2 + 1) * 0.22).j(4, -0.3).j(7, -0.3).j(9, -0.4 * h, 0, 0.12).j(12, -0.4 * h, 0, -0.12).j(10, 0.75 * h).j(13, 0.75 * h).j(1, -0.06).j(2, -0.2, Math.sin(t * 0.5) * 0.2).r(0, h * 0.24, 0); }
  slump() { const s = Math.sin(this.t * 1.7); this.kk = 7; return this.z().j(1, 0.42 + s * 0.02).j(2, 0.44, Math.sin(this.t * 0.9) * 0.2).j(3, -0.42, 0, 0.05).j(6, -0.42, 0, -0.05).j(4, -0.1).j(7, -0.1).j(9, -0.12, 0, 0.04).j(12, -0.12, 0, -0.04).j(10, 0.22).j(13, 0.22).r(0, -0.02, 0, 0.05); }
  push(ph, k = 1) { return this.run(ph, k, 0.5).j(3, -1.9 - Math.sin(ph) * 1.05 * k, 0, 0.05).j(6, -1.9 + Math.sin(ph) * 1.05 * k, 0, -0.05).j(4, 1.25 * k).j(7, 1.25 * k); }
  fall(k, dir = 1) { this.kk = 14; return this.z().r(0, -0.36 * k, 0.1 * k * dir, 1.42 * k * dir, 0, 0).j(3, -2.5 * k, 0, 0.4).j(6, -2.5 * k, 0, -0.4).j(9, 0.2 * k, 0, 0.18).j(12, -0.1 * k, 0, -0.18).j(10, 0.7 * k).j(13, 0.3 * k).j(2, -0.75 * k * dir); }
  shock() { this.kk = 30; const s = Math.sin(this.t * 40) * 0.04; return this.z().j(3, -0.5, 0, 1.75 + s).j(6, -0.5, 0, -1.75 - s).j(4, -0.9).j(7, -0.9).j(1, -0.16).j(2, -0.16, s).j(9, -0.2, 0, 0.3).j(12, -0.2, 0, -0.3).j(10, 0.3).j(13, 0.3); }
  freeze(i, wob = 0) { // 木頭人的定格姿勢
    const F = [q => q.j(9, -1.15).j(10, 1.3).j(12, 0.25).j(3, 0.9, 0, 0.2).j(6, -1.0, 0, -0.2).j(4, -1.5).j(7, -1.5).j(1, 0.2), q => q.j(9, -1.5, 0.4, 0.3).j(10, 2.0).j(3, 0, 0, 1.5).j(6, 0, 0, -1.5).j(1, 0, 0, 0.08), q => q.j(3, -2.9, 0, 0.15).j(6, -0.4, 0, -0.9).j(7, -1.7).j(9, -0.1, 0, 0.35).j(12, 0.1, 0, -0.35).j(1, 0, 0.35), q => q.j(3, -1.0, 0, 1.9).j(6, -1.0, 0, -1.9).j(4, -1.7).j(7, -1.7).j(9, -0.6, 0, 0.5).j(10, 1.0).j(12, -0.6, 0, -0.5).j(13, 1.0).r(0, -0.07, 0), q => q.j(12, 1.0).j(3, -1.55, 0, 0.2).j(6, -1.55, 0, -0.2).j(1, 0.55).j(2, -0.6).r(0, 0, 0, 0.35), q => q.j(9, -0.7).j(10, 0.5).j(12, 0.4).j(13, 0.6).j(3, -0.9, 0, 0.3).j(6, -0.9, 0, -0.3).j(4, -1.6).j(7, -1.6).j(1, 0.42).j(2, -0.32)];
    this.kk = 26; F[i % F.length](this.z()); return this.r(0, 0, 0, 0, 0, Math.sin(this.t * 17) * 0.035 * wob); }
  // 手去抓世界座標的某一點（s：1 左手、-1 右手）；要在 apply() 之後呼叫
  grab(s, p, w = 1) {
    const k = s > 0 ? 3 : 6, A = this.bones[k], F = this.bones[k + 1], L1 = 0.18, L2 = 0.2; A.parent.updateWorldMatrix(true, false); V1.copy(p); A.parent.worldToLocal(V1).sub(A.position); const d = clamp(V1.length(), 0.06, L1 + L2 - 0.004), u = V2.copy(V1).normalize(), a = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1)); V3.set(s * 0.6, -1, -0.35).normalize(); const ax = V4.crossVectors(u, V3).normalize(); u.applyAxisAngle(ax, a); Q1.setFromUnitVectors(DOWN, u); w < 1 ? A.quaternion.slerp(Q1, w) : A.quaternion.copy(Q1);
    V3.copy(u).multiplyScalar(-L1).add(V1.setLength(d)).normalize().applyQuaternion(Q1.invert()); Q1.setFromUnitVectors(DOWN, V3); w < 1 ? F.quaternion.slerp(Q1, w) : F.quaternion.copy(Q1); }
  hand(s, out) { return this.bones[s > 0 ? 5 : 8].getWorldPosition(out); }
  update(dt) { this.t += dt; }
  apply(dt, k = this.kk) {
    const P = this.P, t = this.Tg, e = dt > 0.5 ? 1 : 1 - Math.exp(-k * dt); for (let i = 0; i < 51; i++) P[i] += (t[i] - P[i]) * e;
    this.bones.forEach((b, i) => b.rotation.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])); this.root.position.set(P[45], P[46], P[47]); this.root.rotation.set(P[48], P[49], P[50]);
    let f = this.face; if (f === 0 || f === 7) { this.blink -= dt; if (this.blink < 0) { f = 1; if (this.blink < -0.11) this.blink = 1.6 + ((this.t * 7.3) % 2.6); } } this.uc.uCell.value.set(f % 4, Math.floor(f / 4) + 0);
    this.g.getWorldPosition(V1); const v = dt > 0 ? clamp(V1.distanceTo(this.last) / Math.max(dt, 1e-3), 0, 9) : 0; this.last.copy(V1); this.tv = lerp(this.tv, v, sat(dt * 6)); this.ta += (Math.min(1.25, this.tv * 0.2) - this.ta) * sat(dt * 9); const wv = Math.sin(this.t * (5 + this.tv * 2.4)) * (0.06 + this.tv * 0.04);
    // 頭帶尾巴：往下垂、跑起來往後飄，而且不會插進頭裡
    this.g.getWorldQuaternion(Q1); V2.set(wv * 0.6, -1, -0.22 - this.ta * 1.5 - wv).applyQuaternion(Q1); this.bones[2].getWorldQuaternion(Q1); V2.applyQuaternion(Q1.invert()); if (V2.z > -0.24) V2.z = -0.24; this.tail.quaternion.setFromUnitVectors(DOWN, V2.normalize());
  }
  snap() { this.apply(1); return this; }
  dispose() { this.g.parent?.remove(this.g); this.mat.dispose(); this.fm.material.dispose(); this.bib.material.dispose(); this.tm.dispose(); this.skel.dispose(); }
}
// 依加入順序給預設造型（前 10 個髮型都不一樣）
export const defaultLook = i => ({ h: [0, 2, 3, 1, 7, 5, 8, 4, 6, 9][i % 10], s: [0, 2, 1, 4, 3, 6, 0, 5, 1, 2][i % 10], c: [0, 3, 2, 1, 7, 5, 4, 0, 6, 9][i % 10], a: i % 16 });
