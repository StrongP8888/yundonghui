// 特效與動態道具：灰塵、彩帶、煙火、地面光圈、會甩動的繩子。
import { T } from './stage.js';
import { toy, G } from './geo.js';
import { rng32, TAU, sat, lerp } from './util.js';
const M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color(), HID = new T.Matrix4().makeScale(0, 0, 0);
const WHITE = new T.Color(1, 1, 1);
const PAPER = ['#e33b2e', '#ffffff', '#ffd23f', '#58c4dd', '#ff8ab3', '#7ed07a', '#ff9f43'];

class Pool { // 一種粒子一個 InstancedMesh
  constructor(scene, geo, mat, n, step) { this.m = new T.InstancedMesh(geo, mat, n); this.m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); this.m.frustumCulled = false; this.m.instanceMatrix.setUsage(T.DynamicDrawUsage); this.n = n; this.i = 0; this.a = []; this.step = step; for (let i = 0; i < n; i++) this.m.setMatrixAt(i, HID); scene.add(this.m); this.m.visible = false; }
  add(o, c) { const i = this.i; this.i = (i + 1) % this.n; const k = this.a.findIndex(p => p.i === i); if (k >= 0) this.a.splice(k, 1); this.a.push({ i, t: 0, ...o }); this.m.setColorAt(i, C.set(c)); if (o.hdr) { this.m.instanceColor.setXYZ(i, C.r * o.hdr, C.g * o.hdr, C.b * o.hdr); } this.m.instanceColor.needsUpdate = true; this.m.visible = true; }
  update(dt) { if (!this.a.length) { if (this.m.visible) this.m.visible = false; return; } for (let k = this.a.length - 1; k >= 0; k--) { const p = this.a[k]; p.t += dt; if (p.t >= p.life) { this.m.setMatrixAt(p.i, HID); this.a.splice(k, 1); continue; } this.step(p, dt); M.compose(P.set(p.x, p.y, p.z), Q, S); this.m.setMatrixAt(p.i, M); } this.m.instanceMatrix.needsUpdate = true; }
  clear() { for (const p of this.a) this.m.setMatrixAt(p.i, HID); this.a.length = 0; this.m.instanceMatrix.needsUpdate = true; this.m.visible = false; }
}
export class Fx {
  constructor(stage) {
    this.s = stage; const sc = stage.scene, r = (this.r = rng32(77)), mv = (p, dt, g, d) => { p.vy -= g * dt; const k = Math.exp(-d * dt); p.vx *= k; p.vy *= k; p.vz *= k; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; };
    const inst = o => toy({ vertexColors: false, ...o });
    const pg = new T.PlaneGeometry(2, 2), al = (this.al = new T.InstancedBufferAttribute(new Float32Array(260 * 2), 2)); pg.setAttribute('iA', al);
    const pm = new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: { uL: { value: new T.Color(1, 1, 1) } }, vertexShader: `attribute vec2 iA; varying vec2 q; varying vec3 c; varying vec2 a; void main(){ q = position.xy; a = iA; c = instanceColor; vec4 p = modelViewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float s = length(instanceMatrix[0].xyz), n = iA.y; p.xy += mat2(cos(n), sin(n), -sin(n), cos(n)) * position.xy * s; p.z += s * .6; gl_Position = projectionMatrix * p; }`,
      fragmentShader: `varying vec2 q; varying vec3 c; varying vec2 a; uniform vec3 uL; void main(){ float r = length(q), t = atan(q.y, q.x), e = .88 + .06 * sin(t * 3. + a.y * 7.) + .05 * sin(t * 5. - a.y * 5.); float k = smoothstep(e, e - .8, r); vec2 u = mat2(cos(a.y), -sin(a.y), sin(a.y), cos(a.y)) * q; gl_FragColor = vec4(c * uL * (.86 + .22 * smoothstep(-.6, .7, u.y)), k * a.x); }` });
    this.pm = pm; this.puff = new Pool(sc, pg, pm, 260, (p, dt) => { mv(p, dt, p.g ?? -0.3, 3.4); if (p.y < 0.05) p.y = 0.05; const u = p.t / p.life; S.setScalar(p.s * (0.5 + 1.3 * (1 - (1 - u) ** 2))); Q.identity(); al.setXY(p.i, 0.7 * (1 - u) ** 1.4 * sat(u * 12), p.p); al.needsUpdate = true; });
    this.paper = new Pool(sc, new T.BoxGeometry(0.13, 0.008, 0.08), inst({ roughness: 0.6, key: 'pp', side: T.DoubleSide }), 520, (p, dt) => { mv(p, dt, 3.4, 1.5); p.x += Math.sin(p.t * 3 + p.p) * dt * 0.7; p.z += Math.cos(p.t * 2.6 + p.p) * dt * 0.7; if (p.y < 0.03) { p.y = 0.03; p.vx = p.vz = 0; Q.setFromEuler(E.set(0, p.p, 0)); } else Q.setFromEuler(E.set(p.p + p.t * p.w, p.p * 2, p.t * p.w * 0.7)); S.setScalar(p.s * sat((p.life - p.t) * 2)); });
    this.spark = new Pool(sc, new T.IcosahedronGeometry(1, 0), new T.MeshBasicMaterial({ color: '#ffffff', fog: false }), 900, (p, dt) => { mv(p, dt, p.g ?? 2.2, p.d ?? 1.4); const u = p.t / p.life; S.setScalar(p.s * (1 - u * u) * (p.tw ? 0.65 + 0.35 * Math.sin(p.t * 40 + p.p) : 1)); Q.identity(); });
    this.rings = []; this.ringG = new T.RingGeometry(0.84, 1, 48).rotateX(-Math.PI / 2); this.shells = [];
  }
  dust(x, y, z, n = 6, o = {}) { const r = this.r; for (let i = 0; i < n; i++) { const a = r() * TAU, v = (o.v ?? 1.3) * (0.4 + r()); this.puff.add({ x: x + (r() - 0.5) * 0.2, y: y + r() * 0.08, z: z + (r() - 0.5) * 0.2, vx: Math.cos(a) * v + (o.vx || 0), vy: 0.3 + r() * (o.up ?? 0.9), vz: Math.sin(a) * v + (o.vz || 0), s: (o.s ?? 0.15) * (0.7 + r() * 0.9), life: 0.45 + r() * 0.5, p: r() * TAU }, o.c || '#e9dcc0'); } }
  confetti(x, y, z, n = 80, w = 4, o = {}) { const r = this.r; for (let i = 0; i < n; i++) this.paper.add({ x: x + (r() - 0.5) * w, y: y + r() * 1.2, z: z + (r() - 0.5) * (o.d ?? w * 0.5), vx: (r() - 0.5) * 3, vy: (o.up ?? 2) * (0.5 + r()), vz: (r() - 0.5) * 3, p: r() * TAU, w: 3 + r() * 6, s: 0.8 + r() * 0.7, life: 3.6 + r() * 2.6 }, (o.c || PAPER)[Math.floor(r() * (o.c || PAPER).length)]); }
  pop(x, y, z, c = '#ffd23f', n = 14, o = {}) { const r = this.r; for (let i = 0; i < n; i++) { const a = r() * TAU, b = r() * 2 - 1, q = Math.sqrt(1 - b * b), v = (o.v ?? 3.4) * (0.5 + r() * 0.6); this.spark.add({ x, y, z, vx: Math.cos(a) * q * v, vy: b * v + (o.up ?? 1.2), vz: Math.sin(a) * q * v, g: o.g ?? 6, d: 1.8, s: (o.s ?? 0.055) * (0.6 + r() * 0.8), life: 0.35 + r() * 0.4, hdr: o.hdr ?? 1.6, p: r() * 9 }, c); } }
  firework(x, y, z, c, c2) { const r = this.r; this.shells.push({ x, y0: 0, y, z, t: 0, d: 0.9 + r() * 0.3, c, c2: c2 || c }); }
  ring(x, z, c = '#ffffff', R = 1.4, y = 0.05, life = 0.55) { const m = new T.Mesh(this.ringG, new T.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false })); m.position.set(x, y, z); this.s.scene.add(m); this.rings.push({ m, t: 0, R, life }); }
  update(dt) {
    this.pm.uniforms.uL.value.copy(this.s.sun.color).lerp(WHITE, 0.55).multiplyScalar(0.3 + this.s.now.si * 0.16); this.puff.update(dt); this.paper.update(dt); this.spark.update(dt);
    for (let i = this.rings.length - 1; i >= 0; i--) { const q = this.rings[i]; q.t += dt; const u = q.t / q.life; if (u >= 1) { q.m.parent?.remove(q.m); q.m.material.dispose(); this.rings.splice(i, 1); continue; } q.m.scale.setScalar(q.R * (0.25 + 0.75 * (1 - (1 - u) ** 3))); q.m.material.opacity = (1 - u) * 0.9; }
    for (let i = this.shells.length - 1; i >= 0; i--) { const q = this.shells[i], r = this.r; q.t += dt; const u = q.t / q.d; if (u < 1) { this.spark.add({ x: q.x + (r() - 0.5) * 0.1, y: lerp(q.y0, q.y, 1 - (1 - u) ** 2), z: q.z, vx: 0, vy: -1, vz: 0, g: 0.5, d: 1, s: 0.12, life: 0.4, hdr: 4 }, '#ffd9a0'); continue; } const n = 92, R = 9 + r() * 4; for (let k = 0; k < n; k++) { const b = 1 - (2 * (k + 0.5)) / n, a = k * 2.39996, s = Math.sqrt(1 - b * b); this.spark.add({ x: q.x, y: q.y, z: q.z, vx: Math.cos(a) * s * R, vy: b * R, vz: Math.sin(a) * s * R, g: 2.4, d: 1.25, s: 0.17, life: 1.5 + r() * 0.7, hdr: 5, tw: 1, p: r() * 9 }, k % 3 ? q.c : q.c2); } this.onBoom?.(); this.shells.splice(i, 1); }
  }
  clear() { this.puff.clear(); this.paper.clear(); this.spark.clear(); for (const q of this.rings) { q.m.parent?.remove(q.m); q.m.material.dispose(); } this.rings.length = 0; this.shells.length = 0; }
}

// 會動的繩子：每格重算位置，不重建幾何。set(fn)：fn(0～1, 輸出點)
export class Rope {
  constructor(n = 60, r = 0.045, c1 = '#d9b77c', c2 = '#b98f4f', seg = 8) {
    this.n = n; this.r = r; this.k = seg; const vn = (n + 1) * (seg + 1), g = new T.BufferGeometry(), col = new Float32Array(vn * 3), idx = [], a = new T.Color(c1), b = new T.Color(c2);
    this.p = new Float32Array(vn * 3); this.nn = new Float32Array(vn * 3); for (let i = 0; i <= n; i++) for (let j = 0; j <= seg; j++) { const q = (i * 2 + j) % 4 < 2 ? a : b, v = i * (seg + 1) + j; col.set([q.r, q.g, q.b], v * 3); if (i < n && j < seg) { const w = v + seg + 1; idx.push(v, v + 1, w, v + 1, w + 1, w); } }
    g.setAttribute('position', new T.BufferAttribute(this.p, 3)); g.setAttribute('normal', new T.BufferAttribute(this.nn, 3)); g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setIndex(idx); this.g = g; this.c = Array.from({ length: n + 1 }, () => new T.Vector3());
    this.mesh = new T.Mesh(g, toy({ roughness: 0.8, key: 'rope', rim: 0.6 })); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false;
  }
  set(fn) {
    const { n, k, r, c, p, nn } = this; for (let i = 0; i <= n; i++) fn(i / n, c[i], i); const d = P, u = S, w = new T.Vector3(), up = new T.Vector3(0.13, 1, 0.21).normalize();
    for (let i = 0; i <= n; i++) { d.subVectors(c[Math.min(n, i + 1)], c[Math.max(0, i - 1)]).normalize(); u.crossVectors(d, up).normalize(); w.crossVectors(u, d); for (let j = 0; j <= k; j++) { const a = (j / k) * TAU, x = Math.cos(a), y = Math.sin(a), v = (i * (k + 1) + j) * 3; nn[v] = u.x * x + w.x * y; nn[v + 1] = u.y * x + w.y * y; nn[v + 2] = u.z * x + w.z * y; p[v] = c[i].x + nn[v] * r; p[v + 1] = c[i].y + nn[v + 1] * r; p[v + 2] = c[i].z + nn[v + 2] * r; } }
    this.g.attributes.position.needsUpdate = this.g.attributes.normal.needsUpdate = true;
  }
}
