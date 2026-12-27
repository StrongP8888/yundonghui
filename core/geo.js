// 幾何工具：樹脂質感材質、把一堆零件合併成一個網格、立體字。
import { T, SHARED } from './stage.js';
import { rng32, lerp, smooth } from './util.js';

export const NOISE = `
float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1., 0.)), f.x), mix(h21(i + vec2(0., 1.)), h21(i + vec2(1., 1.)), f.x), f.y); }`;

// 樹脂模型材質：標準 PBR ＋ 往上的面會吃到天空色的輪廓光
// vs/fs 可以插自己的 GLSL；vW 是世界座標；u 是額外 uniform
export function toy(o = {}) {
  const { rim = 1, key = '', vsHead = '', vs = '', vsN = '', fsHead = '', fs = '', fsN = '', world = false, u = {}, ...rest } = o;
  const m = new T.MeshStandardMaterial({ roughness: 0.7, metalness: 0, vertexColors: true, ...rest });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, SHARED, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime, uCheer;\n${world ? 'varying vec3 vW;' : ''}\n${vsHead}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${vsN}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${vs}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n${world ? 'vec4 wp0 = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nwp0 = instanceMatrix * wp0;\n#endif\nvW = (modelMatrix * wp0).xyz;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uRim; uniform float uTime;\n${world ? 'varying vec3 vW;\n' + NOISE : ''}\n${fsHead}`).replace('#include <color_fragment>', `#include <color_fragment>\n${fs}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${fsN}`)
      .replace('#include <opaque_fragment>', `{ vec3 rv = normalize(vViewPosition); float rf = pow(1. - saturate(dot(normal, rv)), 3.); float ru = saturate(inverseTransformDirection(normal, viewMatrix).y * .5 + .62); outgoingLight += uRim * rf * ru * ${rim.toFixed(2)} * (.3 + diffuseColor.rgb * .7); }\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toy' + key + rim + world;
  return m;
}

const col = new T.Color(), col2 = new T.Color();
export const mx = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));
export const G = {
  box: (w, h, d, r = 0.06, s = 2) => new T.RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2.01, h / 2.01, d / 2.01)),
  cyl: (a, b, h, s = 16, open = false) => new T.CylinderGeometry(a, b, h, s, 1, open),
  ball: (r, a = 16, b = 12) => new T.SphereGeometry(r, a, b),
  cap: (r, l, a = 6, b = 12) => new T.CapsuleGeometry(r, l, a, b),
  cone: (r, h, s = 16) => new T.ConeGeometry(r, h, s),
  tor: (R, r, a = 10, b = 28, arc = Math.PI * 2) => new T.TorusGeometry(R, r, a, b, arc),
  lathe: (pts, s = 20) => new T.LatheGeometry((pts[0][1] > pts[pts.length - 1][1] ? [...pts].reverse() : pts).map(p => new T.Vector2(p[0], p[1])), s),
  puff: (r, d = 2, amp = 0.16, seed = 1) => { const g = new T.IcosahedronGeometry(r, d), p = g.attributes.position, v = new T.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = v.clone().normalize(), k = 1 + amp * (Math.sin(n.x * 5 + seed) * Math.sin(n.y * 6 + seed * 2.1) + 0.6 * Math.sin(n.z * 9 + seed * 1.7)); v.multiplyScalar(k); p.setXYZ(i, v.x, v.y, v.z); } const m = T.mergeVertices(strip(g), 1e-3); m.computeVertexNormals(); return m; },
};
function strip(g) { for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); return g; }

// 零件合併器：add 進去的零件上色後，同材質的併成一個網格（省繪製次數）
export class Kit {
  constructor(seed = 7) { this.b = new Map(); this.r = rng32(seed); this.m0 = new T.Matrix4(); }
  // c：顏色；o.top：往上漸層到這個色；o.ao：底部壓暗多少；o.j：隨機明暗
  add(mat, geo, m, c, o = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.computeBoundingBox(); const y0 = g.boundingBox.min.y, h = g.boundingBox.max.y - y0 || 1, p = g.attributes.position, n = p.count, a = new Float32Array(n * 3), j = 1 + (o.j ? (this.r() - 0.5) * 2 * o.j : 0);
    col.set(c); if (o.top) col2.set(o.top);
    for (let i = 0; i < n; i++) { const t = (p.getY(i) - y0) / h, k = j * (o.ao ? lerp(1 - o.ao, 1, smooth(0, 0.55, t)) : 1); for (let q = 0; q < 3; q++) { const e = 'rgb'[q]; a[i * 3 + q] = (o.top ? lerp(col[e], col2[e], t) : col[e]) * k; } }
    g.setAttribute('color', new T.BufferAttribute(a, 3)); if (m) g.applyMatrix4(m); if (this.m0 !== ID) g.applyMatrix4(this.m0);
    if (!this.b.has(mat)) this.b.set(mat, []); this.b.get(mat).push(g); return this;
  }
  at(m, fn) { const k = this.m0; this.m0 = k.clone().multiply(m); fn(this); this.m0 = k; return this; } // 整組零件一起擺放
  build(mats, { cast = true, recv = true, parent = new T.Group() } = {}) {
    for (const [k, l] of this.b) { const e = new T.Mesh(T.mergeGeometries(l, false), mats[k]); e.castShadow = cast && !mats[k].userData.noCast; e.receiveShadow = recv; e.name = k; parent.add(e); } this.b.clear(); return parent;
  }
}
const ID = new T.Matrix4();

// ───────── 立體字 ─────────
let GL = null;
export async function loadGlyphs() { if (!GL) GL = await (await fetch(new URL('../assets/glyphs.json', import.meta.url))).json(); return GL; }
export const hasGlyph = s => !!GL && [...s].every(c => GL.g[c]);
function shapesOf(ch) { // 外框順時針、內孔逆時針（TrueType 慣例），用面積正負分開
  const subs = []; let P = null;
  for (const [op, ...a] of GL.g[ch].d) { if (op === 'M') { P = new T.Path(); P.moveTo(a[0], a[1]); subs.push(P); } else if (op === 'L') P.lineTo(a[0], a[1]); else if (op === 'Q') P.quadraticCurveTo(...a); else if (op === 'C') P.bezierCurveTo(...a); }
  const info = subs.map(p => { const pts = p.getPoints(5); let A = 0; for (let i = 0, n = pts.length; i < n; i++) { const q = pts[(i + 1) % n]; A += pts[i].x * q.y - q.x * pts[i].y; } return { p, pts, A: A / 2 }; }).filter(i => Math.abs(i.A) > 50);
  const big = info.reduce((a, b) => (Math.abs(b.A) > Math.abs(a.A) ? b : a)), sg = Math.sign(big.A), out = [];
  const inside = (pt, poly) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c; } return c; };
  for (const i of info) if (Math.sign(i.A) === sg) { const s = new T.Shape(); s.curves = i.p.curves; s.currentPoint = i.p.currentPoint; out.push({ s, i }); }
  for (const i of info) if (Math.sign(i.A) !== sg) { const host = out.filter(o => inside(i.pts[0], o.i.pts)).sort((a, b) => Math.abs(a.i.A) - Math.abs(b.i.A))[0]; host?.s.holes.push(i.p); }
  return out.map(o => o.s);
}
const cache = new Map();
export function glyphGeo(ch, depth = 0.22, bevel = 0.035, seg = 3) { // 1 單位＝一個字高，原點在字的正下方中央
  const k = ch + depth + bevel; if (cache.has(k)) return cache.get(k);
  const e = GL.em, g = new T.ExtrudeGeometry(shapesOf(ch), { depth: depth * e, bevelEnabled: bevel > 0, bevelThickness: bevel * e, bevelSize: bevel * e * 0.6, bevelOffset: -bevel * e * 0.25, bevelSegments: seg, curveSegments: 5, steps: 1 });
  g.scale(1 / e, 1 / e, 1 / e); g.computeBoundingBox(); const b = g.boundingBox; g.translate(-GL.g[ch].w / e / 2, -b.min.y, -(depth) / 2); cache.set(k, g); return g;
}
// 一排立體字：回傳 Group，每個字是一個子物件（可以各自彈跳）
export function text3d(str, o = {}) {
  const { size = 1, gap = 0.04, depth = 0.24, bevel = 0.035, face = '#e5372b', side = '#8f1a14', rough = 0.34 } = o, g = new T.Group(), cs = [...str], w = size * (1 + gap);
  const mf = toy({ vertexColors: false, color: face, roughness: rough, rim: 1.3, key: 'txt' }), ms = toy({ vertexColors: false, color: side, roughness: 0.5, rim: 1, key: 'txt' });
  cs.forEach((c, i) => { if (!GL?.g[c]) return; const m = new T.Mesh(glyphGeo(c, depth, bevel), [mf, ms]); m.scale.setScalar(size); m.position.x = (i - (cs.length - 1) / 2) * w; m.castShadow = m.receiveShadow = true; g.add(m); });
  g.userData = { mf, ms, w: cs.length * w }; return g;
}
