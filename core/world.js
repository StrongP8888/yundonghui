// 操場：全部用程式堆出來，沒有任何模型檔。所有項目共用這一座，靠機位和光線變化。
// 座標：X 往右、Z 往觀眾（南）、Y 往上。北邊（-Z）是司令台和校舍。角色身高約 1.5。
import { T, SHARED } from './stage.js';
import { toy, Kit, G, mx, text3d, NOISE } from './geo.js';
import { rng32, lerp, TAU, noise } from './util.js';

export const FIELD = { L: 24, R0: 13, LANE: 1.3, LANES: 6, RR: 17 }; // 直道半長、內緣半徑、道寬、道數、路徑參考半徑
const { L, R0, LANE, LANES, RR } = FIELD, R1 = R0 + LANE * LANES;
export const LAP = 4 * L + TAU * RR;
// 跑道路徑：u 是從終點線起算的距離（逆時針跑），lat 是離參考線多遠（正＝外側）
export function track(u, lat = 0, out = {}) {
  u = ((u % LAP) + LAP) % LAP; const r = RR + lat, C = Math.PI * RR;
  if (u < L) return Object.assign(out, { x: -u, z: -r, h: -Math.PI / 2 }); u -= L;
  if (u < C) { const a = u / RR; return Object.assign(out, { x: -L - r * Math.sin(a), z: -r * Math.cos(a), h: -Math.PI / 2 + a }); } u -= C; // 西彎
  if (u < 2 * L) return Object.assign(out, { x: -L + u, z: r, h: Math.PI / 2 }); u -= 2 * L;
  if (u < C) { const a = u / RR; return Object.assign(out, { x: L + r * Math.sin(a), z: r * Math.cos(a), h: Math.PI / 2 + a }); } u -= C; // 東彎
  return Object.assign(out, { x: L - u, z: -r, h: -Math.PI / 2 });
}
const stadium = (r, l = L, n = 40) => { const s = new T.Shape(); s.moveTo(-l, -r); s.lineTo(l, -r); s.absarc(l, 0, r, -Math.PI / 2, Math.PI / 2, false); s.lineTo(-l, r); s.absarc(-l, 0, r, Math.PI / 2, Math.PI * 1.5, false); return s; };
function band(a, b, y) { // 兩個半徑之間的環狀面（跑道、白線）
  const s = stadium(b); if (a > 0) s.holes.push(stadium(a)); const g = new T.ShapeGeometry(s, 40); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); return g;
}
const C = { cream: '#f4e7cb', cream2: '#e9d6b0', mint: '#9fd4c2', mint2: '#7dbfae', tile: '#cf7a5a', steel: '#c9d3d8', dark: '#3d4a52', glass: '#7fb2c4', wood: '#a9764a', red: '#e33b2e', white: '#f8f5ec', blue: '#2f6fb7', soil: '#d8bf94' };
const POP = ['#ff7a59', '#ffd23f', '#58c4dd', '#8ed081', '#f59ac0', '#a78bfa', '#ffffff', '#ff9f43', '#4aa3df', '#f45b69'];

function canvasTex(w, h, fn, o = {}) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); fn(g, w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; Object.assign(t, o); return t; }
const FONT = '900 {} "YDH","Chiron GoRound TC","PingFang TC","Noto Sans TC","Noto Sans CJK TC",sans-serif';
const font = px => FONT.replace('{}', px + 'px');

export class World {
  constructor(stage, o = {}) {
    this.s = stage; const g = (this.g = new T.Group()); stage.scene.add(g); this.r = rng32(20261227); this.anim = [];
    const M = (this.M = {
      matte: toy({ roughness: 0.82 }), gloss: toy({ roughness: 0.32, key: 'g' }), metal: toy({ roughness: 0.28, metalness: 0.85, key: 'm' }), glass: toy({ roughness: 0.12, metalness: 0.2, key: 'gl', envMapIntensity: 1.6 }),
      leaf: toy({ roughness: 0.8, key: 'leaf', rim: 1.5, side: T.DoubleSide, fsN: 'normal = normalize(vNormal);', vs: 'transformed.xz += vec2(sin(uTime * 1.3 + position.x * .4), cos(uTime * 1.1 + position.z * .5)) * .016 * max(position.y - 2., 0.);' }),
      line: toy({ roughness: 0.7, key: 'line', polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      grass: toy({ roughness: 0.95, key: 'gr', world: true, rim: 0.2, fs: `{ float s = smoothstep(.46, .54, abs(fract(vW.x / 6.) - .5) * 2.); diffuseColor.rgb *= mix(.9, 1.1, s) * (.86 + .28 * vn(vW.xz * .55)) * (.9 + .2 * vn(vW.xz * 9.)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.22, 1.05, .72), smoothstep(.62, .9, vn(vW.xz * .23 + 7.)) * .55); }` }),
      track: toy({ roughness: 0.88, key: 'tr', world: true, rim: 0.25, fs: '{ float n = vn(vW.xz * 34.) * .5 + vn(vW.xz * 70.) * .5; diffuseColor.rgb *= (.84 + .3 * n) * (.93 + .14 * vn(vW.xz * .7)); }' }),
      city: toy({ roughness: 0.7, key: 'city', world: true, rim: 0.4, u: (this.uLamp = { uLamp: { value: 0 } }), fsHead: 'uniform float uLamp;', fs: '{ vec3 nW = normalize(cross(dFdx(vW), dFdy(vW))); float side = 1. - step(.6, abs(nW.y)); vec2 tg = normalize(vec2(-nW.z, nW.x) + 1e-4), c = vec2(dot(vW.xz, tg) / 1.9, vW.y / 2.6), f = fract(c), id = floor(c); float w = side * smoothstep(.16, .2, f.x) * smoothstep(.84, .8, f.x) * smoothstep(.3, .34, f.y) * smoothstep(.8, .76, f.y) * step(1., id.y); float r = h21(id + floor(nW.xz * 9.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.2, .33, .42) * (.8 + .5 * r), w * .8); diffuseColor.rgb += vec3(1.9, 1.15, .45) * w * step(.45, r) * uLamp; }' }),
      soil: toy({ roughness: 0.96, key: 'so', world: true, rim: 0.15, fs: '{ diffuseColor.rgb *= (.88 + .2 * vn(vW.xz * .35)) * (.92 + .14 * vn(vW.xz * 6.)); float d = length(vW.xz * vec2(.62, 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .47, .16) * (.8 + .4 * vn(vW.xz * .8)), smoothstep(46., 60., d + 5. * vn(vW.xz * .12))); }' }),
    });
    for (const k of ['line', 'grass', 'track', 'soil']) M[k].userData.noCast = true;
    this.ground(); this.school(); this.stand(); this.sides(); this.nature(); this.flags(); this.crowd(o.crowd ?? 1); this.turf(o.grass ?? 1);
  }
  ground() {
    const k = new Kit(3); k.add('soil', new T.CircleGeometry(170, 64).rotateX(-Math.PI / 2), mx(0, -0.03, 0), C.soil);
    k.add('grass', band(0, R0, 0), null, '#7fa348'); k.add('track', band(R0, R1, 0.004), null, '#b8492f'); k.add('track', band(R1, R1 + 1.1, 0.002), null, '#3f7f5f');
    for (let i = 0; i <= LANES; i++) k.add('line', band(R0 + i * LANE - 0.035, R0 + i * LANE + 0.035, 0.012), null, '#f6f1e6');
    k.add('line', band(R0 - 0.22, R0 - 0.06, 0.02), null, '#f6f1e6');
    for (let i = 0; i < 7; i++) k.add('line', new T.PlaneGeometry(0.12, LANE * LANES).rotateX(-Math.PI / 2), mx(-24 + i * 8, 0.013, i % 2 ? -(R0 + R1) / 2 : (R0 + R1) / 2), '#f6f1e6');
    for (let a = 0; a < 2; a++) for (let b = 0; b < 26; b++) k.add('line', new T.PlaneGeometry(0.3, 0.3).rotateX(-Math.PI / 2), mx(-0.15 + a * 0.3, 0.015, -R0 - 0.15 - b * 0.3), (a + b) % 2 ? '#1c1c1c' : '#f6f1e6'); // 終點格子線
    k.build(this.M, { cast: false, parent: this.g });
    const t = canvasTex(1024, 128, (c, w, h) => { c.fillStyle = '#f6f1e6'; c.font = '110px "YDH Num",Anton,Impact,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (let i = 0; i < 6; i++) c.fillText(String(i + 1), 85 + i * 170.6, h / 2 + 6); });
    for (let i = 0; i < 6; i++) { const p = new T.PlaneGeometry(1, 0.75), uv = p.attributes.uv; for (let q = 0; q < 4; q++) uv.setX(q, (i + uv.getX(q)) / 6); const m = new T.Mesh(p, new T.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); m.position.set(1.1, 0.02, -(R0 + (i + 0.5) * LANE)); m.receiveShadow = true; this.g.add(m); }
  }
  school() { // 南部學校常見的長條校舍：外走廊、磨石子欄杆、女兒牆大字、不鏽鋼水塔
    const k = new Kit(11), Z = -47, W = 92, F = 3.7, N = 14, B = W / N;
    k.add('matte', G.box(W, F * 3, 6, 0.1, 1), mx(0, F * 1.5, Z - 3.4), '#f1e2c4', { ao: 0.18 });
    for (let f = 0; f < 3; f++) {
      const y = f * F; k.add('matte', G.box(W + 0.6, 0.32, 3.4, 0.08, 1), mx(0, y + F - 0.1, Z + 1), C.cream);
      if (f) { k.add('matte', G.box(W + 0.2, 1.05, 0.22, 0.05, 1), mx(0, y + 0.55, Z + 2.55), C.mint, { ao: 0.12 }); k.add('matte', G.box(W + 0.5, 0.14, 0.42, 0.06, 1), mx(0, y + 1.12, Z + 2.55), C.white); for (let i = 0; i < N * 3; i++) k.add('matte', G.box(0.09, 0.8, 0.06, 0.02, 1), mx(-W / 2 + (i + 0.5) * (B / 3), y + 0.56, Z + 2.68), C.mint2); }
      for (let i = 0; i < N; i++) {
        const x = -W / 2 + (i + 0.5) * B; k.add('matte', G.box(1.25, 2.55, 0.16, 0.04, 1), mx(x - B * 0.3, y + 1.35, Z - 0.42), i % 2 ? '#4f8fa8' : '#c9714f', { j: 0.05 });
        k.add('glass', G.box(B * 0.5, 1.5, 0.12, 0.03, 1), mx(x + B * 0.13, y + 1.85, Z - 0.42), C.glass, { j: 0.08 }); k.add('matte', G.box(B * 0.54, 0.12, 0.2, 0.03, 1), mx(x + B * 0.13, y + 1.04, Z - 0.36), C.white); for (const d of [-0.12, 0.13, 0.38]) k.add('matte', G.box(0.07, 1.5, 0.16, 0.02, 1), mx(x + B * d, y + 1.85, Z - 0.38), C.white);
      }
    }
    for (let i = 0; i <= N; i++) k.add('matte', G.box(0.62, F * 3, 0.62, 0.12, 1), mx(-W / 2 + i * B, F * 1.5, Z + 2.5), C.cream, { ao: 0.2 });
    k.add('matte', G.box(W + 1, 1.5, 0.4, 0.1, 1), mx(0, F * 3 + 0.75, Z + 2.7), C.cream2); k.add('matte', G.box(W + 1.3, 0.2, 0.7, 0.08, 1), mx(0, F * 3 + 1.55, Z + 2.7), C.white); k.add('matte', G.box(W + 1, 0.22, 7, 0.08, 1), mx(0, F * 3 + 0.12, Z - 0.6), '#cfc3a6');
    k.add('matte', G.box(11, F * 3 + 5.4, 7.6, 0.2, 1), mx(0, (F * 3 + 5.4) / 2, Z - 0.4), '#f0dfba', { ao: 0.14 }); // 中央樓梯間＋時鐘
    for (const s of [-1, 1]) k.add('matte', G.box(1.1, F * 3 + 6.2, 8.2, 0.2, 1), mx(s * 5.6, (F * 3 + 6.2) / 2, Z - 0.3), C.tile, { ao: 0.14 });
    for (let f = 0; f < 3; f++) for (let i = -2; i <= 2; i++) k.add('glass', G.box(1.35, 1.9, 0.2, 0.05, 1), mx(i * 1.75, f * F + 2.2, Z + 3.42), '#8fc0cf', { j: 0.1 });
    k.add('matte', G.cyl(1.75, 1.75, 0.35, 40), mx(0, F * 3 + 3.1, Z + 3.5, Math.PI / 2), C.tile); k.add('matte', G.cyl(1.5, 1.5, 0.42, 40), mx(0, F * 3 + 3.1, Z + 3.52, Math.PI / 2), '#fffdf4'); for (let i = 0; i < 12; i++) k.add('matte', G.box(0.1, i % 3 ? 0.2 : 0.36, 0.06, 0.02, 1), mx(Math.sin((i / 12) * TAU) * 1.22, F * 3 + 3.1 + Math.cos((i / 12) * TAU) * 1.22, Z + 3.76, 0, 0, (-i / 12) * TAU), '#2b2b33');
    for (const [x, n] of [[-33, 2], [-14, 1], [19, 2], [37, 1]]) for (let i = 0; i < n; i++) { const X = x + i * 2.6; k.add('metal', G.cyl(1.05, 1.05, 2.1, 24), mx(X, F * 3 + 2.5, Z - 1.4), C.steel); k.add('metal', G.ball(1.05, 24, 10), mx(X, F * 3 + 3.55, Z - 1.4, 0, 0, 0, 1, 0.36, 1), C.steel); for (const b of [-0.6, 0, 0.6]) k.add('metal', G.tor(1.07, 0.04, 6, 24), mx(X, F * 3 + 2.5 + b, Z - 1.4, Math.PI / 2), '#aab6bc'); for (const a of [0, 1, 2, 3]) k.add('metal', G.cyl(0.07, 0.07, 1.3, 6), mx(X + Math.cos(a * 1.57 + 0.78) * 0.8, F * 3 + 0.9, Z - 1.4 + Math.sin(a * 1.57 + 0.78) * 0.8), '#8d989e'); }
    k.build(this.M, { parent: this.g });
    const hands = new T.Group(); for (const [w, l] of [[0.15, 0.78], [0.1, 1.12]]) { const h = new T.Mesh(G.box(w, l, 0.06, 0.03, 1), new T.MeshStandardMaterial({ color: '#23232b', roughness: 0.6 })); h.geometry.translate(0, l / 2 - 0.12, 0); hands.add(h); } hands.position.set(0, F * 3 + 3.1, Z + 3.82); this.g.add(hands); this.hands = hands;
    const sign = text3d('握緊手機', { size: 3, gap: 0, depth: 0.16, bevel: 0.02, face: '#d9382b', side: '#8c1d15', rough: 0.5 }); sign.children.forEach((m, i) => { m.position.set([-34, -20, 20, 34][i], F * 3 + 1.75, Z + 2.7); }); this.g.add(sign);
  }
  stand() { // 司令台：雨遮、紅布條、盆栽、喇叭、旗桿
    const k = new Kit(5), Z = -27.5; k.add('matte', G.box(19, 1.25, 6.4, 0.12), mx(0, 0.62, Z), '#e8d9b8', { ao: 0.22 }); k.add('matte', G.box(19.5, 0.2, 6.8, 0.08), mx(0, 1.3, Z), C.white); for (let i = 0; i < 19; i++) k.add('matte', G.box(0.5, 0.86, 0.1, 0.03), mx(-9 + i, 0.6, Z + 3.22), i % 2 ? C.tile : '#e2997c');
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.add('matte', G.box(2.2, 0.32, 0.5, 0.05), mx(s * 8.1, 0.16 + i * 0.32, Z + 3.4 + (3 - i) * 0.5 + 0.1), '#ddcba4');
    for (const x of [-8.6, -3.2, 3.2, 8.6]) k.add('matte', G.cyl(0.26, 0.3, 5.1, 20), mx(x, 3.9, Z + 2.2), C.white, { ao: 0.15 });
    k.add('matte', G.box(18.6, 4.9, 0.4, 0.08), mx(0, 3.8, Z - 2.9), '#2e7f86'); for (let i = 0; i < 24; i++) k.add('matte', G.cyl(0.39, 0.39, 4.7, 10), mx(-8.95 + i * 0.78, 3.75, Z - 2.62), i % 2 ? '#2f8a90' : '#277278'); // 絨布幕
    k.add('matte', G.box(21.5, 0.5, 8.6, 0.22, 3), mx(0, 6.6, Z + 0.4), C.cream); k.add('matte', G.box(21.9, 0.7, 0.35, 0.12), mx(0, 6.6, Z + 4.75), C.mint); k.add('matte', G.box(20.4, 0.2, 7.6, 0.1), mx(0, 6.94, Z + 0.4), '#d9cba8');
    for (const s of [-1, 1]) { k.add('metal', G.cyl(0.05, 0.05, 1.5, 8), mx(s * 9.4, 7.6, Z + 3.4), '#8b969c'); for (const a of [-0.5, 0.5]) { k.add('gloss', G.lathe([[0.08, 0], [0.12, 0.2], [0.24, 0.5], [0.5, 0.78], [0.53, 0.8], [0.47, 0.79], [0.1, 0.3]], 20), mx(s * 9.4, 8.2, Z + 3.5, Math.PI / 2 + 0.1, 0, a * 1.4), '#dfe4e6'); k.add('gloss', G.cyl(0.13, 0.13, 0.3, 12), mx(s * 9.4, 8.2, Z + 3.4, Math.PI / 2), '#7e8a91'); } }
    for (let i = 0; i < 12; i++) { const x = -5.9 + i * 1.07; k.add('matte', G.lathe([[0.001, 0], [0.2, 0], [0.29, 0.4], [0.33, 0.42], [0.33, 0.48], [0.001, 0.46]], 16), mx(x, 0, Z + 3.8), '#b9603f'); k.add('leaf', G.puff(0.36, 2, 0.2, i), mx(x, 0.72, Z + 3.8), '#4f9440', { top: '#8cc65a' }); for (let q = 0; q < 5; q++) k.add('gloss', G.ball(0.07, 8, 6), mx(x + Math.cos(q * 1.3 + i) * 0.26, 0.86 + (q % 2) * 0.14, Z + 3.8 + Math.sin(q * 1.3 + i) * 0.26), i % 2 ? '#ff5f6d' : '#ffd23f'); }
    k.add('gloss', G.cyl(0.03, 0.03, 1.25, 8), mx(0, 2, Z + 1.9), '#30343a'); k.add('gloss', G.cap(0.07, 0.12), mx(0, 2.7, Z + 1.98, 0.6), '#22252a'); k.add('gloss', G.cyl(0.25, 0.28, 0.05, 20), mx(0, 1.43, Z + 1.9), '#30343a');
    for (const x of [-13, 0, 13]) { k.add('metal', G.cyl(0.07, 0.1, 14, 10), mx(x, 7, Z - 4.4), '#dfe5e8'); k.add('gloss', G.ball(0.17), mx(x, 14.1, Z - 4.4), '#f2b632'); }
    k.build(this.M, { parent: this.g });
    const cloth = canvasTex(2048, 200, (c, w, h) => { c.fillStyle = '#d6281f'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.10)'; for (let i = 0; i < 40; i++) c.fillRect(i * 52 + 8, 0, 14, h); c.fillStyle = '#fffaf0'; c.font = font(128); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('手機運動會　紅白大對抗', w / 2, h / 2 + 4); });
    const bn = new T.Mesh(new T.PlaneGeometry(15.5, 1.5, 40, 3), new T.MeshStandardMaterial({ map: cloth, roughness: 0.75, side: T.DoubleSide })); const p = bn.geometry.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 1.7) * 0.05 + Math.sin(p.getX(i) * 4.1) * 0.02); bn.geometry.computeVertexNormals(); bn.position.set(0, 5.45, Z + 4.86); bn.castShadow = true; this.g.add(bn); this.standZ = Z;
  }
  sides() { // 看台、帳篷、拱門、三角錐、茶桶
    const k = new Kit(9), r = this.r; this.seats = [];
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const z = -24.6 - i * 1.25; k.add('matte', G.box(26, 0.5 + i * 0.5, 1.25, 0.05), mx(s * 25, (0.5 + i * 0.5) / 2, z), i % 2 ? '#d9cdb4' : '#e7dcc4', { ao: 0.15 }); for (let j = 0; j < 27; j++) this.seats.push([s * 25 - 12.6 + j * 0.97 + (r() - 0.5) * 0.16, 0.5 + i * 0.5, z + 0.05, 0, s < 0 ? 0 : 1]); }
    for (let i = 0; i < 3; i++) for (let j = 0; j < 54; j++) this.seats.push([-40 + j * 1.5 + (r() - 0.5) * 0.5, 0, 23.4 + i * 1.35, Math.PI, j < 27 ? 0 : 1]);
    for (let j = 0; j < 22; j++) for (const s of [-1, 1]) for (let i = 0; i < 2; i++) { const a = ((j + 0.5) / 22 - 0.5) * 2.5, R = 23.6 + i * 1.4; this.seats.push([s * (L + Math.cos(a) * R), 0, Math.sin(a) * R, Math.atan2(-s * Math.cos(a), -Math.sin(a)), s < 0 ? 0 : 1]); }
    const tent = (x, z, a, c) => k.at(mx(x, 0, z, 0, a), q => { for (const [u, v] of [[-1.9, -1.5], [1.9, -1.5], [-1.9, 1.5], [1.9, 1.5]]) q.add('metal', G.cyl(0.05, 0.05, 2.5, 8), mx(u, 1.25, v), '#d3dadd'); const roof = new T.ConeGeometry(3.05, 1.25, 4, 1, false, Math.PI / 4); q.add('matte', roof, mx(0, 3.12, 0, 0, 0, 0, 0.92, 1, 0.74), c, { top: '#ffffff' }); for (const v of [-1.58, 1.58]) q.add('matte', G.box(4, 0.36, 0.05, 0.02), mx(0, 2.36, v), c); for (const u of [-1.98, 1.98]) q.add('matte', G.box(0.05, 0.36, 3.2, 0.02), mx(u, 2.36, 0), c); q.add('matte', G.box(2.6, 0.08, 0.9, 0.03), mx(0, 0.95, 0.2), '#efe9dc'); q.add('metal', G.cyl(0.26, 0.26, 0.6, 20), mx(-0.7, 1.29, 0.2), C.steel); q.add('gloss', G.cyl(0.27, 0.27, 0.07, 20), mx(-0.7, 1.62, 0.2), '#e33b2e'); });
    for (let i = 0; i < 5; i++) { tent(-14.5 - i * 5.2, -33.4, 0, i % 2 ? '#f4f1e8' : '#e5483b'); tent(14.5 + i * 5.2, -33.4, 0, i % 2 ? '#4a8fd0' : '#f4f1e8'); }
    k.build(this.M, { parent: this.g });
    // 充氣拱門：架在終點線上，跨過整條跑道（只有跑道項目才打開，不然正面鏡頭會被擋住）
    this.arch = new T.Group(); this.arch.visible = false; this.g.add(this.arch); const zc = -(R0 + R1) / 2, RA = (R1 - R0) / 2 + 0.95; for (let i = 0; i < 14; i++) { const g = new T.TorusGeometry(RA, 0.62, 16, 5, Math.PI / 14); k.add('gloss', g, mx(0, 0.7, zc, 0, Math.PI / 2, 0, 1, 1.08, 1).multiply(mx(0, 0, 0, 0, 0, (i * Math.PI) / 14)), i % 2 ? '#f8f5ec' : '#e33b2e'); } for (const s of [-1, 1]) k.add('gloss', G.cyl(0.62, 0.72, 0.9, 20), mx(0, 0.4, zc + s * RA), s > 0 ? '#e33b2e' : '#f8f5ec');
    k.build(this.M, { parent: this.arch });
  }
  nature() {
    const k = new Kit(21), r = this.r;
    const palm = (x, z, h, a) => k.at(mx(x, 0, z, 0, a, 0), q => { // 大王椰子
      const pts = []; for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push([0.3 - 0.13 * t + 0.07 * Math.sin(t * 3.1) + (i % 2) * 0.012, t * h]); } q.add('matte', G.lathe(pts, 14), null, '#b9b2a2', { top: '#d6d2c4', ao: 0.2 }); q.add('gloss', G.cap(0.2, 1.1, 6, 12), mx(0, h + 0.5, 0), '#7fb35a', { top: '#a5cf6e' });
      for (let f = 0; f < 11; f++) { const A = (f / 11) * TAU + r() * 0.3, el = 0.75 - (f % 3) * 0.42, len = 3.3 + r() * 0.5, v = [], idx = 17; const P = t => { const d = t * len, up = Math.sin(el) * d - 0.21 * d * d * (0.7 + (f % 3) * 0.12); return [Math.cos(el) * d * 0.92, up]; }; for (let i = 0; i < idx; i++) { const t0 = i / idx, t1 = (i + 0.72) / idx, [d0, y0] = P(t0), [d1, y1] = P(t1), w = 0.95 * Math.sin(Math.PI * (0.16 + t0 * 0.8)); for (const s of [-1, 1]) v.push(d0, y0, 0, d1, y1, 0, d1 + 0.34, y1 - w * 0.5, s * w); } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) nn.setXYZ(i, nn.getX(i) * 0.4, 0.8, nn.getZ(i) * 0.4); q.add('leaf', g, mx(0, h + 1.05, 0, 0, A), '#4c9a3f', { top: '#93cc55', j: 0.12 }); }
    });
    for (const [x, z] of [[-41, -39], [-28, -40.5], [-13.5, -41], [13.5, -41], [28, -40.5], [41, -39], [-53, -16], [-54, 2], [-52, 19], [53, -15], [55, 3], [52, 20], [-46, -29], [46, -29]]) palm(x + (r() - 0.5), z, 7.4 + r() * 2.2, r() * 6);
    const tree = (x, z, s) => k.at(mx(x, 0, z, 0, r() * 6, 0, s), q => { q.add('matte', G.lathe([[0.62, 0], [0.42, 0.5], [0.34, 1.6], [0.44, 2.6]], 12), null, '#7a5a40', { ao: 0.3 }); for (let i = 0; i < 7; i++) { const a = i * 1.05, R = i ? 1.45 : 0; q.add('leaf', G.puff(1.5 + r() * 0.45, 2, 0.13, i + x), mx(Math.cos(a) * R, 3.5 + (i ? r() * 0.8 : 1.2), Math.sin(a) * R, r(), r() * 6, 0), '#38762f', { top: '#86bd4c', j: 0.08 }); } });
    for (let i = 0; i < 22; i++) { const x = -62 + i * 5.9 + (r() - 0.5) * 2; tree(x, 38 + r() * 8, 1 + r() * 0.55); } for (let i = 0; i < 9; i++) { tree(-64 - r() * 8, -34 + i * 8.5, 1.1 + r() * 0.5); tree(64 + r() * 8, -34 + i * 8.5, 1.1 + r() * 0.5); }
    for (let i = 0; i < 34; i++) k.add('leaf', G.puff(0.85, 2, 0.12, i), mx(-43 + i * 2.6, 0.55, -43.4, 0, i, 0, 1.25, 0.85, 0.8), '#3f8536', { top: '#7fba4a' });
    k.build(this.M, { parent: this.g });
    const far = new Kit(31); // 遠山、城市、雲：不投影
    for (const [x, z, w, h, c] of [[-120, -130, 90, 30, '#7fae8e'], [-30, -160, 120, 42, '#8bb8a5'], [90, -140, 100, 34, '#83b196'], [170, -60, 80, 30, '#8fbca4'], [-180, -30, 80, 32, '#8ab79f'], [-90, 150, 110, 30, '#7fae8e'], [60, 165, 140, 38, '#8bb8a5'], [180, 90, 90, 32, '#86b49c']]) far.add('matte', G.puff(1, 4, 0.1, x), mx(x, -3, z, 0, x, 0, w * 0.6, h, 34), c, { top: '#a9cfae' });
    for (let i = 0; i < 44; i++) { const a = -0.55 + (i / 44) * 4.2, R = 92 + r() * 26, h = 8 + r() * 22, w = 6 + r() * 7; far.add('city', G.box(w, h, w * 0.8, 0.4, 1), mx(Math.cos(a) * R, h / 2, Math.sin(a) * R, 0, -a), ['#e6e2d6', '#d8dcdf', '#e9d9c8', '#cfd9dc'][i % 4], { j: 0.05, ao: 0.1 }); far.add('matte', G.box(w * 0.4, 1.6, w * 0.34, 0.2, 1), mx(Math.cos(a) * R, h + 0.8, Math.sin(a) * R, 0, -a), '#c9ccc8'); if (i % 3 === 0) far.add('metal', G.cyl(0.9, 0.9, 1.8, 14), mx(Math.cos(a) * R + 1.4, h + 1, Math.sin(a) * R, 0, -a), '#c9d3d8'); }
    far.build(this.M, { cast: false, recv: false, parent: this.g });
    const ck = new Kit(41), cm = (this.cloudM = toy({ roughness: 1, key: 'cloud', rim: 0.6, emissive: '#ffffff', emissiveIntensity: 0.32, fog: false })); this.clouds = [];
    for (let i = 0; i < 15; i++) { const n = 5 + Math.floor(r() * 4), kk = new Kit(50 + i); for (let j = 0; j < n; j++) { const t = (j / (n - 1)) * 2 - 1; kk.add('c', G.puff(1, 3, 0.06, i * 7 + j), mx(t * 9, (1 - t * t) * 2.4 + r() * 1.2, (r() - 0.5) * 4, 0, r() * 6, 0, 4.6 - Math.abs(t) * 2 + r(), 3 - Math.abs(t) * 1.4 + r() * 0.8, 3.6), '#ffffff'); } const c = kk.build({ c: cm }, { cast: false, recv: false }), a = (i / 15) * TAU + r() * 0.3, R = 150 + r() * 60; c.position.set(Math.cos(a) * R, 34 + r() * 46, Math.sin(a) * R); c.lookAt(0, c.position.y, 0); c.scale.setScalar(0.9 + r() * 0.9); this.g.add(c); this.clouds.push(c); }
  }
  flags() { // 萬國旗：一條繩子掛二十幾面，圖案隨機（不用真實國旗）
    const lines = [], P = (x, y, z) => new T.Vector3(x, y, z), top = P(0, 13.6, -31.9), r = this.r, pk = new Kit(61), ends = [[-38, 26], [-22, 28], [-7, 28.5], [8, 28.5], [23, 28], [38, 26]];
    for (const [x, z] of ends) { pk.add('metal', G.cyl(0.07, 0.09, 9.4, 8), mx(x, 4.7, z), '#e6ebee'); lines.push([top, P(x, 9.2, z), 4]); } for (const s of [-1, 1]) { pk.add('metal', G.cyl(0.07, 0.09, 8, 8), mx(s * 49, 4, -12), '#e6ebee'); lines.push([P(s * 13, 13.6, -31.9), P(s * 49, 7.8, -12), 2.6]); lines.push([P(s * 49, 7.8, -12), P(s * 38, 9.2, 26), 2.2]); } pk.build(this.M, { parent: this.g });
    const pts = [], rope = [], q = new T.Vector3(); for (const [a, b, sag] of lines) { const len = a.distanceTo(b), n = Math.floor(len / 1.85); for (let i = 0; i <= 40; i++) { const t = i / 40; q.lerpVectors(a, b, t); q.y -= sag * 4 * t * (1 - t); if (i) rope.push(q.x, q.y, q.z); if (i < 40) rope.push(q.x, q.y, q.z); if (i === 0) rope.splice(rope.length - 3, 0); } for (let i = 1; i < n; i++) { const t = i / n; q.lerpVectors(a, b, t); q.y -= sag * 4 * t * (1 - t); pts.push([q.x, q.y, q.z, Math.atan2(b.x - a.x, b.z - a.z)]); } }
    const g = new T.PlaneGeometry(0.98, 0.68, 6, 2); g.translate(0, -0.36, 0); g.rotateY(-Math.PI / 2); const n = pts.length, a = new Float32Array(n * 3), b = new Float32Array(n * 3), c = new Float32Array(n * 3), s = new Float32Array(n * 2), cc = new T.Color();
    const mat = toy({ vertexColors: false, side: T.DoubleSide, roughness: 0.8, key: 'flag', rim: 0.4, vsHead: 'attribute vec3 iA, iB, iC; attribute vec2 iS; varying vec3 vA, vB, vC; varying vec2 vQ, vS;', vs: 'vA = iA; vB = iB; vC = iC; vS = iS; vQ = uv; { float k = (.36 - position.y + .0) ; float w = sin(uTime * 3.4 + iS.y * 20. + position.z * 4. - k * 3.); transformed.x += w * .16 * k; transformed.z += sin(uTime * 2.1 + iS.y * 9.) * .1 * k; }', fsHead: 'varying vec3 vA, vB, vC; varying vec2 vQ, vS;', fs: '{ float s = vS.x; vec2 q = vQ; vec3 k = vA; if (s < 1.) k = q.x < .34 ? vA : q.x < .67 ? vB : vC; else if (s < 2.) k = q.y < .34 ? vA : q.y < .67 ? vB : vC; else if (s < 3.) k = length((q - .5) * vec2(1.44, 1.)) < .27 ? vB : vA; else if (s < 4.) k = (abs(q.x - .36) < .1 || abs(q.y - .5) < .13) ? vB : vA; else if (s < 5.) k = q.x * 1.1 < .5 - abs(q.y - .5) ? vB : (q.y > .5 ? vA : vC); else k = q.x + q.y > 1. ? vA : vB; diffuseColor.rgb = k; }' });
    const im = new T.InstancedMesh(g, mat, n), m = new T.Matrix4(); pts.forEach((p, i) => { m.makeRotationY(p[3]); m.setPosition(p[0], p[1], p[2]); im.setMatrixAt(i, m); const o = [...POP].sort(() => r() - 0.5); [a, b, c].forEach((arr, j) => { cc.set(o[j]); arr.set([cc.r, cc.g, cc.b], i * 3); }); s[i * 2] = r() * 6; s[i * 2 + 1] = r(); });
    for (const [k, v, z] of [['iA', a, 3], ['iB', b, 3], ['iC', c, 3], ['iS', s, 2]]) g.setAttribute(k, new T.InstancedBufferAttribute(v, z)); im.castShadow = false; im.frustumCulled = false; this.g.add(im); /* 旗子不投影，影子會打在選手臉上 */ this.bunt = [im];
    // 繩子
    const rk = new Kit(71); for (const [A, B, sag] of lines) { const cv = new T.QuadraticBezierCurve3(A, A.clone().lerp(B, 0.5).setY((A.y + B.y) / 2 - sag * 2), B); rk.add('matte', new T.TubeGeometry(cv, 30, 0.022, 4), null, '#f1ead8'); } this.bunt.push(this.g.add(rk.build(this.M, { cast: false })).children.at(-1));
    // 三面大旗（紅、黃、白）
    this.bigs = [['#e33b2e', -13], ['#ffd23f', 0], ['#fbf8f0', 13]].map(([cl, x], i) => { const e = new T.Mesh(new T.PlaneGeometry(3.6, 2.3, 24, 8).translate(1.8, 0, 0), toy({ vertexColors: false, color: cl, side: T.DoubleSide, roughness: 0.72, key: 'big', rim: 0.5, vs: 'transformed.z += sin(position.x * 2.2 - uTime * 4.2) * .16 * position.x; transformed.y -= position.x * position.x * .03;', vsN: 'objectNormal = normalize(vec3(-cos(position.x * 2.2 - uTime * 4.2) * .35 * min(position.x, 1.5), 0., 1.));' })); e.position.set(x, 12.6, this.standZ - 4.4); e.castShadow = true; this.g.add(e); return e; });
  }
  crowd(k) { // 觀眾：一次畫完，跳動和揮手都在顯示卡上算；uCheer 越大越嗨
    const kit = [], add = (g, part, m) => { g = g.index ? g.toNonIndexed() : g; for (const n of Object.keys(g.attributes)) if (!'position normal'.includes(n)) g.deleteAttribute(n); if (m) g.applyMatrix4(m); g.setAttribute('part', new T.BufferAttribute(new Float32Array(g.attributes.position.count).fill(part), 1)); kit.push(g); };
    add(G.lathe([[0.001, 0], [0.24, 0.02], [0.27, 0.2], [0.23, 0.55], [0.12, 0.72], [0.001, 0.74]], 8), 0, mx(0, 0.12, 0)); add(G.ball(0.27, 10, 7), 1, mx(0, 1.06, 0)); const hr = G.ball(0.295, 10, 7), p = hr.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (y < 0.05 - z * -0.35 && z > -0.12) p.setXYZ(i, p.getX(i) * 0.8, y * 0.8, z * 0.8); } hr.computeVertexNormals(); add(hr, 2, mx(0, 1.09, -0.02));
    for (const s of [-1, 1]) { add(G.cap(0.065, 0.3, 2, 6), 2 + s * 0.5 + 1.5, mx(s * 0.25, 0.9, 0.03)); }
    for (const s of [-1, 1]) add(new T.CircleGeometry(0.036, 7).rotateX(-0.06), 6, mx(s * 0.095, 1.045, 0.272, 0, s * 0.3)); add(new T.CircleGeometry(0.055, 9).rotateX(0.12), 7, mx(0, 0.955, 0.262)); // 眼睛、嘴巴
    const g = T.mergeGeometries(kit), S = this.seats.filter(() => this.r() < k), n = S.length, A = new Float32Array(n * 3), B = new Float32Array(n * 3), D = new Float32Array(n * 3), F = new Float32Array(n * 2), c = new T.Color(), r = this.r;
    const RED = ['#e33b2e', '#f0594b', '#c92c22', '#ff8a75', '#e33b2e'], WHT = ['#f8f5ec', '#ffffff', '#dfeaf4', '#8fc0ea', '#f8f5ec'], SK = ['#ffd9b8', '#f2c096', '#e0a878', '#c98a5b', '#ffe3c9'], HR = ['#2a211e', '#3b2a22', '#1d1a1c', '#6b4a34', '#c9c4bd'];
    const mat = toy({ vertexColors: false, key: 'crowd', roughness: 0.78, vsHead: 'attribute float part; attribute vec3 iA, iB, iD; attribute vec2 iF; varying vec3 vP;', vs: `vP = part < .5 ? iA : part < 1.5 ? iB : part < 2.2 ? iD : part < 5. ? iB : part < 6.5 ? vec3(.035, .022, .02) : vec3(.35, .03, .03); { float t = uTime * (4.2 + iF.y * 3.) + iF.x * 6.2832, on = step(iF.y, uCheer * 1.15), e = on * uCheer; if (part > 6.5) transformed.y = .955 + (transformed.y - .955) * mix(.22, 1., e); if (part > 2.2 && part < 5.) { float s = part > 3. ? 1. : -1., up = on * smoothstep(.2, .42, uCheer) * (2.5 + sin(t * 2.) * .35); vec2 o = vec2(s * .25, .74); vec2 d = transformed.xy - o; float a = s * (up + .12 + .1 * sin(uTime * .9 + iF.x * 9.)); transformed.xy = o + mat2(cos(a), sin(a), -sin(a), cos(a)) * vec2(d.x, -abs(d.y)); } transformed.y += abs(sin(t)) * .22 * e + sin(uTime * 1.3 + iF.x * 20.) * .012; transformed.x += sin(uTime * .8 + iF.x * 30.) * .03 * transformed.y; }`, fsHead: 'varying vec3 vP;', fs: 'diffuseColor.rgb = vP;' });
    const im = new T.InstancedMesh(g, mat, n), m = new T.Matrix4(); S.forEach((q, i) => { const sc = 0.86 + r() * 0.3; m.makeRotationY(q[3] + (r() - 0.5) * 0.5); m.scale(TV.set(sc, sc, sc)); m.setPosition(q[0], q[1], q[2]); im.setMatrixAt(i, m); const pick = l => c.set(l[Math.floor(r() * l.length)]); pick(r() < 0.2 ? POP : q[4] ? WHT : RED); A.set([c.r, c.g, c.b], i * 3); pick(SK); B.set([c.r, c.g, c.b], i * 3); pick(HR); D.set([c.r, c.g, c.b], i * 3); F[i * 2] = r(); F[i * 2 + 1] = r(); });
    for (const [a, v, z] of [['iA', A, 3], ['iB', B, 3], ['iD', D, 3], ['iF', F, 2]]) g.setAttribute(a, new T.InstancedBufferAttribute(v, z)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; this.g.add(im); this.crowdM = im; this.crowdN = n; this.cheer = 0; this.excite = 0.12;
  }
  turf(k) { // 草：像模型用的靜電植草。只長在鏡頭附近一塊，跟著焦點移動
    if (this.turfM) { this.g.remove(this.turfM); this.turfM.geometry.dispose(); this.turfM = null; } const n = Math.floor(26000 * k); if (!n) return;
    const v = [], nn = [], h = [], r = rng32(5); for (let b = 0; b < 7; b++) { const a = r() * TAU, d = r() * 0.1, x = Math.cos(a) * d, z = Math.sin(a) * d, w = 0.016 + r() * 0.012, H = 0.07 + r() * 0.075, q = r() * TAU, lx = Math.cos(q) * H * 0.55, lz = Math.sin(q) * H * 0.55, px = -Math.sin(q) * w, pz = Math.cos(q) * w; v.push(x - px, 0, z - pz, x + px, 0, z + pz, x + lx, H, z + lz); nn.push(0, 1, 0, 0, 1, 0, 0, 1, 0); h.push(0, 0, 1); }
    const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nn, 3)); g.setAttribute('hh', new T.Float32BufferAttribute(h, 1)); const S = 27, o = new Float32Array(n * 3); for (let i = 0; i < n; i++) o.set([r() * S, r() * S, r()], i * 3); g.setAttribute('iO', new T.InstancedBufferAttribute(o, 3)); g.instanceCount = n;
    const u = (this.uTurf = { uAt: { value: new T.Vector2(0, 0) } });
    const m = new T.Mesh(g, toy({ vertexColors: false, roughness: 0.9, side: T.DoubleSide, key: 'turf', world: true, fsN: 'normal = normalize(vNormal);', rim: 0.7, u, vsHead: `attribute float hh; attribute vec3 iO; uniform vec2 uAt; varying float vH, vR; `, vs: `{ vec2 p = mod(iO.xy - uAt + 13.5, 27.) - 13.5 + uAt; vec2 q = p - uAt; float e = smoothstep(13.5, 9.5, max(abs(q.x), abs(q.y))); vec2 c = vec2(max(abs(p.x) - 24., 0.), p.y); float in1 = step(length(c), 12.7); float a = iO.z * 6.2832; transformed.xz = mat2(cos(a), sin(a), -sin(a), cos(a)) * transformed.xz; transformed *= e * in1 * (.75 + iO.z * .6); transformed.x += hh * .025 * sin(uTime * 1.9 + p.x * .7 + p.y * .4); transformed.xz += p; transformed.y -= (1. - in1 * step(.01, e)) * 5.; vH = hh; vR = iO.z; }`, fsHead: 'varying float vH, vR;', fs: '{ float s = smoothstep(.46, .54, abs(fract(vW.x / 6.) - .5) * 2.); vec3 b = vec3(.212, .366, .066) * mix(.9, 1.1, s) * (.86 + .28 * vn(vW.xz * .55)); diffuseColor.rgb = mix(b * .82, b * mix(vec3(1.22, 1.2, 1.), vec3(1.55, 1.42, .95), vR), vH); }' })); m.frustumCulled = false; m.receiveShadow = true; m.castShadow = false; this.g.add(m); this.turfM = m;
  }
  focus(x, z) { this.uTurf?.uAt.value.set(x, z); }
  open(v) { for (const o of this.bunt) o.visible = !v; } // 把萬國旗收起來（鏡頭要拉高俯瞰整個場地的項目用，不然旗子會擋在鏡頭前面）
  time(p) { this.uLamp.uLamp.value = this.s.timeName === 'dusk' ? 1 : this.s.timeName === 'golden' ? 0.18 : 0; this.cloudM.emissive.set(p.cloud); this.cloudM.color.set(p.cloud); const h = { morning: [8, 20], noon: [11, 40], afternoon: [14, 5], late: [15, 30], golden: [16, 50], dusk: [18, 10] }[this.s.timeName] || [9, 0]; this.hands.children[0].rotation.z = -((h[0] % 12) + h[1] / 60) / 12 * TAU; this.hands.children[1].rotation.z = (-h[1] / 60) * TAU; }
  update(dt, t) { this.cheer += (this.excite - this.cheer) * (1 - Math.exp(-dt * 3.5)); SHARED.uCheer.value = this.cheer; for (const c of this.clouds) { const a = dt * 0.0016, x = c.position.x, z = c.position.z; c.position.x = x * Math.cos(a) - z * Math.sin(a); c.position.z = x * Math.sin(a) + z * Math.cos(a); } }
}
const TV = new T.Vector3();
export { canvasTex, font };
