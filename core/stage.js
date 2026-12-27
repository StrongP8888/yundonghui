// 渲染核心：把場景畫成「陽光下的樹脂模型」。
// 流程：場景（MSAA、HDR）→ 環境遮蔽 → 光暈 → 景深 → 調色 → 螢幕。支援分割畫面（views 裡放兩台攝影機）。
import * as T from '../vendor/three-kit.js';
import { clamp, lerp, damp, noise, easeIO, sat } from './util.js';

// ───────── 一天的時間：同一座操場，靠光線換氣氛 ─────────
// az/el 太陽方位與高度（度）、sun 陽光色與強度、top/mid/hor 天空、gnd 地面反光、fog 遠景霧、rim 輪廓光、lo/hi 暗部與亮部調色
export const TIMES = {
  morning: { az: 58, el: 33, sun: '#ffe2b0', si: 3.5, top: '#3f9bdc', mid: '#8fcdf0', hor: '#fff0d2', gnd: '#b9a37a', env: 0.62, fog: '#dcebf0', fd: 0.0042, rim: '#ffe9c4', ri: 0.42, ex: 1.0, lo: [0.985, 1.0, 1.045], hi: [1.035, 1.0, 0.955], cloud: '#fffaf0' },
  noon: { az: 35, el: 58, sun: '#fff4dc', si: 3.7, top: '#1f86d8', mid: '#63bcf2', hor: '#d6f1fb', gnd: '#b7ac84', env: 0.66, fog: '#cfe9f5', fd: 0.0034, rim: '#ffffff', ri: 0.34, ex: 0.98, lo: [0.98, 1.0, 1.05], hi: [1.02, 1.0, 0.975], cloud: '#ffffff' },
  afternoon: { az: -48, el: 40, sun: '#ffedc6', si: 3.7, top: '#2f8fd6', mid: '#86caee', hor: '#fdf1d6', gnd: '#bda679', env: 0.62, fog: '#e4ecea', fd: 0.0038, rim: '#fff0cf', ri: 0.4, ex: 1.0, lo: [0.98, 0.995, 1.05], hi: [1.035, 1.0, 0.955], cloud: '#fffdf6' },
  late: { az: 152, el: 27, sun: '#ffd08a', si: 3.7, top: '#4a93cc', mid: '#a7cfe0', hor: '#ffe3b0', gnd: '#c09a63', env: 0.56, fog: '#f1e2c6', fd: 0.0046, rim: '#ffdca0', ri: 0.5, ex: 1.02, lo: [0.98, 0.985, 1.05], hi: [1.05, 1.0, 0.93], cloud: '#fff1da' },
  golden: { az: -118, el: 15, sun: '#ffb066', si: 3.75, top: '#4f7fb8', mid: '#e6b58c', hor: '#ffc26e', gnd: '#b98a5a', env: 0.62, fog: '#f2c08a', fd: 0.0058, rim: '#ffc27a', ri: 0.6, ex: 1.06, lo: [0.96, 0.965, 1.08], hi: [1.07, 1.0, 0.9], cloud: '#ffd9b0' },
  dusk: { az: -100, el: 9, sun: '#ff9a78', si: 1.25, top: '#1d2b63', mid: '#5a5a9c', hor: '#f29a86', gnd: '#5a4a62', env: 0.62, fog: '#7a6a9a', fd: 0.006, rim: '#c9a6ff', ri: 0.5, ex: 1.16, lo: [0.95, 0.96, 1.1], hi: [1.05, 0.985, 0.95], cloud: '#c79ac0' },
};
export const QUALITY = {
  high: { dpr: 2, msaa: 4, ao: true, dof: true, shadow: 4096, grass: 1 },
  mid: { dpr: 1.25, msaa: 4, ao: true, dof: true, shadow: 2048, grass: 0.55 },
  low: { dpr: 1, msaa: 2, ao: false, dof: false, shadow: 2048, grass: 0.2 },
};
const ORDER = ['high', 'mid', 'low'];

// 所有材質共用的 uniform：輪廓光、時間
export const SHARED = { uRim: { value: new T.Color('#ffffff') }, uTime: { value: 0 }, uCheer: { value: 0 } };

const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const fsq = (fs, u, o = {}) => new T.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const DEPTH = `
uniform sampler2D tDepth; uniform mat4 uInv; uniform vec4 uReg; // uReg：這台攝影機在畫面上的範圍（x, y, 寬, 高）
vec3 vpos(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 v = uInv * vec4((uv - uReg.xy) / uReg.zw * 2. - 1., d * 2. - 1., 1.); return v.xyz / v.w; }`;

export class Pipe {
  constructor(renderer, o = {}) {
    this.r = renderer; this.o = { msaa: 4, ao: true, dof: true, bloom: true, ...o };
    this.quad = new T.FullScreenQuad();
    this.m = {
      ao: fsq(`varying vec2 vUv; uniform float uRad, uScale, uInt; uniform vec2 uPx; ${DEPTH}
        float ih(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
        void main(){
          vec3 c = vpos(vUv); if (c.z < -140.) { gl_FragColor = vec4(1.); return; }
          vec3 l = vpos(vUv - vec2(uPx.x, 0.)), r = vpos(vUv + vec2(uPx.x, 0.)), b = vpos(vUv - vec2(0., uPx.y)), t = vpos(vUv + vec2(0., uPx.y));
          vec3 dx = abs(l.z - c.z) < abs(r.z - c.z) ? c - l : r - c, dy = abs(b.z - c.z) < abs(t.z - c.z) ? c - b : t - c;
          vec3 n = normalize(cross(dx, dy));
          float ph = ih(gl_FragCoord.xy) * 6.2832, s = 0., R2 = uRad * uRad, sr = clamp(uRad * uScale / -c.z, .003, .16);
          for (int i = 0; i < 11; i++) {
            float a = (float(i) + .5) / 11., an = ph + a * 6.2832 * 3.; vec2 uv = vUv + vec2(cos(an), sin(an)) * a * sr * vec2(uReg.w / uReg.z * uPx.x / uPx.y, 1.) * uReg.zw.yy;
            if (uv.x < uReg.x || uv.x > uReg.x + uReg.z) continue;
            vec3 v = vpos(uv) - c; float vv = dot(v, v), vn = dot(v, n) - .012 * -c.z * .12; float f = max(R2 - vv, 0.) / R2; s += f * f * max(vn / (sqrt(vv) + .02), 0.);
          }
          gl_FragColor = vec4(clamp(1. - s / 11. * uInt, 0., 1.), 0., 0., 1.);
        }`, { tDepth: { value: null }, uInv: { value: new T.Matrix4() }, uReg: { value: new T.Vector4(0, 0, 1, 1) }, uRad: { value: 0.75 }, uScale: { value: 1 }, uInt: { value: 2.6 }, uPx: { value: new T.Vector2() } }),
      blur: fsq(`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uDir; ${DEPTH}
        void main(){ float zc = vpos(vUv).z, s = 0., w = 0.; for (int i = -3; i <= 3; i++) { vec2 uv = vUv + uDir * float(i); float k = exp(-float(i * i) * .16) * exp(-abs(vpos(uv).z - zc) * 5.); s += texture2D(tMap, uv).x * k; w += k; } gl_FragColor = vec4(s / w, 0., 0., 1.); }`,
        { tMap: { value: null }, uDir: { value: new T.Vector2() }, tDepth: { value: null }, uInv: { value: new T.Matrix4() }, uReg: { value: new T.Vector4(0, 0, 1, 1) } }),
      down: fsq(`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uFirst;
        vec3 S(float x, float y){ vec3 c = texture2D(tMap, vUv + uPx * vec2(x, y)).rgb; return uFirst > .5 ? min(c, vec3(12.)) : c; }
        void main(){ vec3 a = S(-1., -1.) + S(1., -1.) + S(-1., 1.) + S(1., 1.); vec3 b = S(-2., 0.) + S(2., 0.) + S(0., -2.) + S(0., 2.), d = S(-2., -2.) + S(2., -2.) + S(-2., 2.) + S(2., 2.); gl_FragColor = vec4(a * .125 + b * .0625 + d * .03125 + S(0., 0.) * .125, 1.); }`,
        { tMap: { value: null }, uPx: { value: new T.Vector2() }, uFirst: { value: 0 } }),
      up: fsq(`varying vec2 vUv; uniform sampler2D tMap; uniform vec2 uPx; uniform float uK;
        vec3 S(float x, float y){ return texture2D(tMap, vUv + uPx * vec2(x, y)).rgb; }
        void main(){ gl_FragColor = vec4((S(0., 0.) * 4. + (S(-1., 0.) + S(1., 0.) + S(0., -1.) + S(0., 1.)) * 2. + S(-1., -1.) + S(1., -1.) + S(-1., 1.) + S(1., 1.)) / 16. * uK, 1.); }`,
        { tMap: { value: null }, uPx: { value: new T.Vector2() }, uK: { value: 1 } }, { blending: T.AdditiveBlending, transparent: true }),
      thr: fsq(`varying vec2 vUv; uniform sampler2D tMap; void main(){ vec3 c = texture2D(tMap, vUv).rgb; float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(.85, 2.2, l), 1.); }`, { tMap: { value: null } }),
      out: fsq(`varying vec2 vUv; uniform sampler2D tMap, tAO, tBloom, tHalf; uniform vec3 uLo, uHi, uFlash; uniform float uEx, uBloom, uAO, uDof, uFocus, uRange, uAspect, uVig, uSat, uFlashA, uTintA, uSeed, uAlpha; uniform vec3 uTint; ${DEPTH}
        float coc(vec2 uv){ float z = -vpos(uv).z; float d = z - uFocus; return clamp((d > 0. ? d * .8 : -d * 1.5) / uRange - .22, 0., 1.); }
        vec3 neutral(vec3 c){ float s = .8 - .04, x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < s) return c; float d = 1. - s, np = 1. - d * d / (p + d - s); c *= np / p; float g = 1. - 1. / (.15 * (p - np) + 1.); return mix(c, vec3(np), g); }
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233)) + uSeed) * 43758.5453); }
        void main(){
          vec4 src = texture2D(tMap, vUv); vec3 c = src.rgb;
          if (uAO > .5) { float a = texture2D(tAO, vUv).x; c *= mix(vec3(.30, .26, .36), vec3(1.), a); }
          if (uDof > .001) { float k = coc(vUv); if (k > .01) { vec3 s = vec3(0.); float w = 0., R = k * uDof * .011; for (int i = 0; i < 14; i++) { float a = (float(i) + .5) / 14., t = float(i) * 2.39996; vec2 uv = vUv + vec2(cos(t) / uAspect, sin(t)) * sqrt(a) * R; if (uv.x < uReg.x || uv.x > uReg.x + uReg.z) continue; float q = clamp(coc(uv) * 6., .04, 1.); s += texture2D(tHalf, uv).rgb * q; w += q; } c = mix(c, s / max(w, .001), smoothstep(.0, .16, k)); } }
          c += texture2D(tBloom, vUv).rgb * uBloom; c *= uEx; c = neutral(c);
          float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, uSat); c *= mix(uLo, uHi, smoothstep(.05, .85, l)); c = mix(c, c * c * (3. - 2. * c), .3);
          vec2 q = (vUv - uReg.xy) / uReg.zw - .5; c *= 1. - uVig * smoothstep(.32, .95, length(q * vec2(1.12, 1.)));
          c = mix(c, c * uTint * 1.25, uTintA); c = mix(c, uFlash, uFlashA);
          c = pow(max(c, 0.), vec3(1. / 2.2)); c += (h(gl_FragCoord.xy) - .5) / 255. * 2.;
          gl_FragColor = vec4(c, mix(1., src.a, uAlpha));
        }`, {
        tMap: { value: null }, tAO: { value: null }, tBloom: { value: null }, tHalf: { value: null }, tDepth: { value: null }, uInv: { value: new T.Matrix4() }, uReg: { value: new T.Vector4(0, 0, 1, 1) },
        uLo: { value: new T.Vector3(1, 1, 1) }, uHi: { value: new T.Vector3(1, 1, 1) }, uFlash: { value: new T.Vector3(1, 1, 1) }, uTint: { value: new T.Vector3(1, 1, 1) }, uEx: { value: 1 }, uBloom: { value: 0.55 }, uAO: { value: 1 }, uDof: { value: 0 }, uFocus: { value: 10 }, uRange: { value: 10 }, uAspect: { value: 1.78 }, uVig: { value: 0.2 }, uSat: { value: 1.1 }, uFlashA: { value: 0 }, uTintA: { value: 0 }, uSeed: { value: 0 }, uAlpha: { value: 0 },
      }),
    };
  }
  size(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (w === this.w && h === this.h && this.msaa === this.o.msaa) return;
    this.free(); this.w = w; this.h = h; this.msaa = this.o.msaa;
    const rt = (a, b, o = {}) => new T.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: T.HalfFloatType, depthBuffer: false, minFilter: T.LinearFilter, magFilter: T.LinearFilter, ...o });
    this.main = rt(w, h, { depthBuffer: true, samples: this.o.msaa }); this.main.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
    this.ao = [0, 1].map(() => rt(w / 2, h / 2, { type: T.UnsignedByteType }));
    this.half = rt(w / 2, h / 2); this.mips = [0, 1, 2, 3, 4].map(i => rt(w / 2 ** (i + 1), h / 2 ** (i + 1)));
  }
  free() { for (const t of [this.main, this.half, ...(this.ao || []), ...(this.mips || [])]) t?.dispose(); this.main?.depthTexture?.dispose(); }
  pass(m, t, clear) { this.quad.material = m; this.r.setRenderTarget(t); if (clear) this.r.clear(true, false, false); this.quad.render(this.r); }
  // views: [{ cam, reg:[x,y,w,h], focus, range, dof, before() }]；reg 是 0～1 的畫面比例，y 從下往上
  render(scene, views, target = null) {
    const { r, m, o, w, h } = this, D = this.main.depthTexture, inv = v => v.cam.projectionMatrixInverse;
    r.autoClear = false; this.main.scissorTest = true;
    this.main.viewport.set(0, 0, w, h); this.main.scissor.set(0, 0, w, h); r.setRenderTarget(this.main); r.clear();
    for (const v of views) {
      const [x, y, a, b] = v.reg, px = [Math.round(x * w), Math.round(y * h), Math.round(a * w), Math.round(b * h)];
      this.main.viewport.set(...px); this.main.scissor.set(...px); v.before?.(); r.setRenderTarget(this.main); r.render(scene, v.cam);
    }
    this.main.viewport.set(0, 0, w, h); this.main.scissor.set(0, 0, w, h);
    const part = (t, mat, v) => { mat.uniforms.uInv.value.copy(inv(v)); mat.uniforms.uReg.value.set(...v.reg); const [x, y, a, b] = v.reg; t.scissorTest = true; t.scissor.set(Math.round(x * t.width), Math.round(y * t.height), Math.round(a * t.width), Math.round(b * t.height)); this.pass(mat, t); t.scissorTest = false; t.scissor.set(0, 0, t.width, t.height); };
    if (o.ao) {
      m.ao.uniforms.tDepth.value = m.blur.uniforms.tDepth.value = D; m.ao.uniforms.uPx.value.set(1 / w, 1 / h);
      for (const v of views) { m.ao.uniforms.uScale.value = v.cam.projectionMatrix.elements[5] * 0.5; part(this.ao[0], m.ao, v); }
      for (const [a, b, d] of [[0, 1, [2 / w, 0]], [1, 0, [0, 2 / h]]]) { m.blur.uniforms.tMap.value = this.ao[a].texture; m.blur.uniforms.uDir.value.set(...d); for (const v of views) part(this.ao[b], m.blur, v); }
    }
    m.down.uniforms.tMap.value = this.main.texture; m.down.uniforms.uPx.value.set(1 / w, 1 / h); m.down.uniforms.uFirst.value = 1; this.pass(m.down, this.half); m.down.uniforms.uFirst.value = 0;
    if (o.bloom) {
      m.thr.uniforms.tMap.value = this.half.texture; this.pass(m.thr, this.mips[0]);
      for (let i = 1; i < 5; i++) { const s = this.mips[i - 1]; m.down.uniforms.tMap.value = s.texture; m.down.uniforms.uPx.value.set(1 / s.width, 1 / s.height); this.pass(m.down, this.mips[i]); }
      for (let i = 4; i > 0; i--) { const s = this.mips[i]; m.up.uniforms.tMap.value = s.texture; m.up.uniforms.uPx.value.set(1 / s.width, 1 / s.height); this.pass(m.up, this.mips[i - 1]); }
    }
    const u = m.out.uniforms; u.tMap.value = this.main.texture; u.tAO.value = this.ao[0].texture; u.tBloom.value = this.mips[0].texture; u.tHalf.value = this.half.texture; u.tDepth.value = D; u.uAO.value = o.ao ? 1 : 0; u.uAspect.value = w / h; u.uSeed.value = (u.uSeed.value + 1.7) % 97; if (!o.bloom) u.uBloom.value = 0;
    r.setRenderTarget(target); this.quad.material = m.out;
    for (const v of views) {
      const [x, y, a, b] = v.reg; u.uInv.value.copy(inv(v)); u.uReg.value.set(x, y, a, b); u.uDof.value = o.dof ? v.dof ?? 0 : 0; u.uFocus.value = v.focus ?? 10; u.uRange.value = v.range ?? 14;
      const W = target ? target.width : w, H = target ? target.height : h;
      if (target) { target.scissorTest = true; target.scissor.set(x * W, y * H, a * W, b * H); r.setRenderTarget(target); } else { r.setScissorTest(true); r.setScissor(...[x * W, y * H, a * W, b * H].map(k => k / r.getPixelRatio())); }
      this.quad.render(r);
    }
    if (target) { target.scissorTest = false; } else r.setScissorTest(false);
  }
}

// ───────── 鏡頭：每個鏡頭是 { p:位置, l:看哪裡, f:視角 }，可切、可推、可跟 ─────────
const V = (a, b) => (Array.isArray(b) ? a.set(b[0], b[1], b[2]) : a.copy(b));
export class Director {
  constructor() { this.cam = new T.PerspectiveCamera(35, 16 / 9, 0.1, 400); this.p = new T.Vector3(0, 6, 20); this.l = new T.Vector3(); this.f = 35; this.a = null; this.fn = null; this.k = 3; this.sh = 0; this.t = 0; this.hand = 0.35; this.roll = 0; this.pan = 0; this.lift = 0; }
  cut(s) { this.a = null; this.fn = null; V(this.p, s.p); V(this.l, s.l); this.f = s.f ?? this.f; return this; }
  to(s, dur = 1.6, ease = easeIO) { this.fn = null; this.a = { p0: this.p.clone(), l0: this.l.clone(), f0: this.f, p1: V(new T.Vector3(), s.p), l1: V(new T.Vector3(), s.l), f1: s.f ?? this.f, t: 0, dur, ease }; return this; }
  follow(fn, k = 3) { this.a = null; this.fn = fn; this.k = k; return this; }
  shake(v) { this.sh = Math.max(this.sh, v); }
  update(dt) {
    this.t += dt; const a = this.a;
    if (a) { a.t += dt; const k = a.ease(sat(a.t / a.dur)); this.p.lerpVectors(a.p0, a.p1, k); this.l.lerpVectors(a.l0, a.l1, k); this.f = lerp(a.f0, a.f1, k); if (a.t >= a.dur) this.a = null; }
    else if (this.fn) { const s = this.fn(dt); if (s) { const k = 1 - Math.exp(-(s.k ?? this.k) * dt); V(TMP, s.p); this.p.lerp(TMP, k); V(TMP, s.l); this.l.lerp(TMP, k); this.f = lerp(this.f, s.f ?? this.f, k); } }
    this.sh = damp(this.sh, 0, 5, dt); this.apply();
  }
  apply() {
    const c = this.cam, t = this.t, n = this.hand * 0.02, s = this.sh * 0.35;
    c.position.set(this.p.x + noise(t * 0.5) * n * 3 + noise(t * 24) * s, this.p.y + noise(t * 0.43 + 9) * n * 2 + noise(t * 27 + 5) * s, this.p.z + noise(t * 0.37 + 21) * n * 2);
    c.up.set(Math.sin(this.roll), Math.cos(this.roll), 0); c.lookAt(this.l.x + noise(t * 0.61 + 3) * n, this.l.y + noise(t * 0.53 + 7) * n, this.l.z);
    const ref = c.userData.ref || 16 / 9; c.fov = c.aspect < ref - 0.01 ? (Math.atan((Math.tan((this.f * Math.PI) / 360) * ref) / c.aspect) * 360) / Math.PI : this.f; c.updateProjectionMatrix(); if (this.pan || this.lift) { /* 鏡頭都是照 16:9 設計的：視窗比較窄（16:10 筆電、作品頁旁邊的面板）就把視角加大，左右兩邊的人才不會被切掉 */ const e = c.projectionMatrix.elements; e[8] -= this.pan; e[9] -= this.lift; c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); } // pan／lift：畫面平移（1＝半個螢幕），主體挪開讓介面有位置
  }
}
const TMP = new T.Vector3();

// ───────── 舞台：渲染器＋場景＋光線＋自動降畫質 ─────────
export class Stage {
  constructor(canvas, o = {}) {
    const r = (this.r = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: !!o.keep }));
    r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.NoToneMapping; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; r.info.autoReset = false;
    this.q = ORDER.includes(o.q) ? o.q : 'high'; this.lock = !!o.q; this.scale = 1;
    this.scene = new T.Scene(); this.scene.fog = new T.FogExp2('#ffffff', 0.004); this.pipe = new Pipe(r, QUALITY[this.q]);
    this.dir = new Director(); this.dir2 = new Director(); this.views = [{ cam: this.dir.cam, reg: [0, 0, 1, 1], focus: 10, range: 16, dof: 0 }];
    const s = (this.sun = new T.DirectionalLight('#fff', 3)); s.castShadow = true; s.shadow.mapSize.setScalar(QUALITY[this.q].shadow); s.shadow.bias = -0.0005; s.shadow.normalBias = 0.025; s.shadow.radius = 2.4; s.shadow.camera.near = 1; s.shadow.camera.far = 160;
    this.sunAt = new T.Vector3(); this.sunR = 16; this.scene.add(s, s.target); this.hemi = new T.HemisphereLight('#fff', '#888', 0.35); this.scene.add(this.hemi);
    this.sky = new T.Mesh(new T.SphereGeometry(300, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, toneMapped: false,
      uniforms: { a: { value: new T.Color() }, b: { value: new T.Color() }, c: { value: new T.Color() }, g: { value: new T.Color() }, s: { value: new T.Color() }, d: { value: new T.Vector3(0, 1, 0) }, uStar: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.); gl_Position = p.xyww; }',
      fragmentShader: `varying vec3 vD; uniform vec3 a, b, c, g, s, d; uniform float uStar; float h(vec3 p){ return fract(sin(dot(p, vec3(12.98, 78.23, 37.7))) * 43758.5); }
        void main(){ vec3 n = normalize(vD); float y = n.y; vec3 k = mix(c, b, smoothstep(0., .22, y)); k = mix(k, a, smoothstep(.14, .8, y)); k = mix(k, g, smoothstep(.0, -.08, y)); float q = max(dot(n, d), 0.); k += s * (pow(q, 6.) * .10 + pow(q, 40.) * .22 + smoothstep(.9988, .9994, q) * 6.);
          vec3 f = floor(n * 90.); float st = step(.9965, h(f)) * smoothstep(.12, .5, y); k += st * uStar * (.5 + .5 * h(f + 3.)); gl_FragColor = vec4(k, 1.); }` }));
    this.sky.frustumCulled = false; this.sky.renderOrder = -10; this.scene.add(this.sky);
    this.pm = new T.PMREMGenerator(r); this.skyScene = new T.Scene(); this.fxT = { flash: 0, tint: 0 }; this.ft = []; this.time('morning'); this.t = 0;
  }
  time(name, over = {}) { // 換時間：太陽、天空、霧、環境光、調色一起換
    const p = { ...TIMES[name], ...over }, u = this.sky.material.uniforms, az = (p.az * Math.PI) / 180, el = (p.el * Math.PI) / 180; this.now = p; this.timeName = name;
    this.sunDir = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    this.sun.color.set(p.sun); this.sun.intensity = p.si; this.hemi.color.set(p.mid); this.hemi.groundColor.set(p.gnd); this.hemi.intensity = 0.4 * p.env;
    u.a.value.set(p.top); u.b.value.set(p.mid); u.c.value.set(p.hor); u.g.value.set(p.gnd); u.s.value.set(p.sun); if (p.glow) { const [a, e] = p.glow.map(v => (v * Math.PI) / 180); u.d.value.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)); } else u.d.value.copy(this.sunDir); u.uStar.value = name === 'dusk' ? 1.4 : 0;
    this.scene.fog.color.set(p.fog); this.scene.fog.density = p.fd; SHARED.uRim.value.set(p.rim).multiplyScalar(p.ri);
    const sky = this.sky.clone(); this.skyScene.clear(); this.skyScene.add(sky); this.envRT?.dispose(); this.envRT = this.pm.fromScene(this.skyScene, 0.03, 1, 600); this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = p.env;
    const o = this.pipe.m.out.uniforms; o.uLo.value.set(...p.lo); o.uHi.value.set(...p.hi); o.uEx.value = p.ex; this.onTime?.(p, name);
  }
  shade(x, y, z, r) { this.sunAt.set(x, y, z); this.sunR = r; } // 陰影要照顧的範圍
  putSun(at = this.sunAt, R = this.sunR) {
    const c = this.sun.shadow.camera, tx = (R * 2) / this.sun.shadow.mapSize.x, s = this.sun;
    // 對齊到陰影貼圖的格子，鏡頭移動時陰影邊緣才不會閃
    const f = TMP.copy(this.sunDir), rx = new T.Vector3(0, 1, 0).cross(f).normalize(), up = new T.Vector3().crossVectors(f, rx), a = Math.round(at.dot(rx) / tx) * tx, b = Math.round(at.dot(up) / tx) * tx, d = at.dot(f);
    s.target.position.copy(rx).multiplyScalar(a).addScaledVector(up, b).addScaledVector(f, d); s.position.copy(s.target.position).addScaledVector(f, 70); s.target.updateMatrixWorld(); s.updateMatrixWorld();
    if (c.right !== R) { c.left = c.bottom = -R; c.right = c.top = R; c.updateProjectionMatrix(); }
  }
  setQ(q) { this.q = q; Object.assign(this.pipe.o, QUALITY[q]); this.sun.shadow.mapSize.setScalar(QUALITY[q].shadow); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.onQuality?.(QUALITY[q]); this.fit(this.cssW, this.cssH); }
  fit(w, h) {
    this.cssW = w; this.cssH = h; const d = Math.min(globalThis.devicePixelRatio || 1, QUALITY[this.q].dpr) * this.scale, px = w * h * d * d, cap = 3.7e6, k = px > cap ? Math.sqrt(cap / px) : 1; // 4K 電視也不要真的畫到 4K
    this.r.setPixelRatio(d * k); this.r.setSize(w, h, false); this.pipe.size(w * d * k, h * d * k); this.aspect();
  }
  aspect() { for (const v of this.views) { const a = (this.cssW * v.reg[2]) / (this.cssH * v.reg[3]); v.cam.userData.ref = ((16 / 9) * v.reg[2]) / v.reg[3]; if (Math.abs(v.cam.aspect - a) > 1e-4) { v.cam.aspect = a; v.cam.updateProjectionMatrix(); } } }
  split(on) { const [a] = this.views; if (on === (this.views.length > 1)) return; this.views = on ? [{ ...a, reg: [0, 0, 0.5, 1] }, { ...a, cam: this.dir2.cam, reg: [0.5, 0, 0.5, 1] }] : [{ ...a, reg: [0, 0, 1, 1], before: null }]; this.aspect(); }
  flash(v = 0.8, c = [1, 1, 1]) { this.fxT.flash = v; this.pipe.m.out.uniforms.uFlash.value.set(...c); }
  tint(v, c = [1, 0.45, 0.42]) { this.fxT.tint = v; this.pipe.m.out.uniforms.uTint.value.set(...c); }
  step(dt) { this.t += dt; SHARED.uTime.value = this.t; const u = this.pipe.m.out.uniforms, f = this.fxT; f.flash = damp(f.flash, 0, 6, dt); u.uFlashA.value = f.flash; u.uTintA.value = damp(u.uTintA.value, f.tint, 9, dt); }
  draw() { this.r.info.reset(); if (this.views.length === 1 && !this.views[0].before) this.putSun(); this.pipe.render(this.scene, this.views); }
  // 量最近的畫面時間，太慢就自動降（先降解析度，再關特效）
  meter(ms) {
    if (this.lock) return; const a = this.ft; a.push(ms); if (a.length < 90) return; const s = [...a].sort((x, y) => x - y), md = s[45]; a.length = 0;
    if (md > 21) { if (this.scale > 0.72) this.scale *= 0.86; else { const i = ORDER.indexOf(this.q); if (i < 2) { this.scale = 1; return this.setQ(ORDER[i + 1]); } else if (this.scale > 0.5) this.scale *= 0.86; else return; } this.fit(this.cssW, this.cssH); }
  }
}
export { T };
