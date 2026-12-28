// 3D 演出：管舞台、換場景、鏡頭、開場立體字、名字的位置、重播、大頭照。
// host.js 只要說「現在演什麼、資料是什麼」，不用碰 Three.js。q='off' 時整個不畫（自動測試用）。
import { Stage, Pipe, T, QUALITY } from './stage.js';
import { World } from './world.js';
import { Fx } from './fx.js';
import { SetKit } from './set.js';
import { loadGlyphs, text3d, hasGlyph, toy } from './geo.js';
import { Actor, FACE } from './actor.js';
import { lobbyView, finalView, tourView } from './scenes.js';
import * as U from './util.js';

const PLACE = { lobby: { place: { x: 0, z: 1.5, ry: 0 } }, final: { place: { x: 0, z: 1, ry: Math.PI } }, tour: { place: { x: 0, z: 0, ry: 0 } } }, FREE = { lobby: 1, final: 1, tour: 1 };
export class Show {
  constructor(canvas, q) { this.cv = canvas; this.off = q === 'off'; this.q = this.off ? null : q; this.V = this.view = this.tt = null; this.kind = ''; this.mode = ''; this.v = new T.Vector3(); this.pics = new Map(); this.mt = 0; }
  async load() {
    await Promise.all([document.fonts.load('900 40px "YDH"', '手機'), document.fonts.load('40px "YDH Num"', '1'), loadGlyphs()]); if (this.off) return;
    const s = (this.stage = new Stage(this.cv, { q: this.q })); this.size(); this.world = new World(s, { grass: QUALITY[s.q].grass }); this.fx = new Fx(s); s.onTime = p => this.world.time(p); s.onQuality = q => { this.world.turf(q.grass); this.world.crowdM.castShadow = q.shadow > 2048; }; this.fx.onBoom = () => this.onBoom?.();
  }
  size() { this.stage?.fit(innerWidth, innerHeight); }
  close() { if (!this.V) return; this.view?.end?.(); this.V.dispose(); this.fx.clear(); this.world.arch.visible = false; this.stage.tint(0); for (const v of this.stage.views) v.before = null; this.title(null); this.V = this.view = null; }
  // kind：lobby 大廳｜demo 節目單後面的示範｜event 正式比賽｜final 閉幕
  open(kind, o = {}) {
    if (this.off) return; this.close(); const { mod, game, env, ps, win } = o, s = this.stage; this.kind = kind; this.mode = ''; this.mod = mod || null; this.game = game; s.time(kind === 'lobby' ? 'morning' : kind === 'final' ? 'dusk' : kind === 'tour' ? 'late' : mod.time, kind === 'final' ? { az: 158, el: 44, sun: '#fff0d6', si: 2.5, glow: [14, 5], ex: 1.12 } : {}); // 閉幕：天黑了，操場大燈從鏡頭這邊打過去
    this.world.open(!!mod?.open); const V = (this.V = new SetKit({ stage: s, world: this.world, fx: this.fx }, mod || PLACE[kind])); V.light(0, 0, 16); /* 陰影範圍和植草先回到這個場景的中心：大廳、閉幕自己不會設，不然會沿用上一個項目的（闖關的頒獎台在三十公尺外） */ this.view = kind === 'lobby' ? lobbyView(V) : kind === 'final' ? finalView(V, ps, win) : kind === 'tour' ? tourView(V) : mod.view(V, game, env); s.dir.pan = kind === 'lobby' ? 0.27 : kind === 'demo' || kind === 'tour' ? 0.37 : 0; s.dir.lift = kind === 'demo' ? 0.12 : kind === 'final' ? 0.3 : 0; s.dir.hand = 0.35; if (kind === 'lobby') this.view.sync(ps, true);
  }
  title(str) { // 開場立體字：掛在鏡頭前面，一個一個掉下來
    if (this.off) return; if (this.tt) { this.stage.scene.remove(this.tt.g); for (const m of [this.tt.g.userData.mf, this.tt.g.userData.ms, ...this.tt.mats]) m.dispose(); this.tt = null; } if (!str || !hasGlyph(str)) return;
    const g = text3d(str, { size: 1, gap: 0.05, depth: 0.26, bevel: 0.045 }), mk = (c, r, e) => toy({ vertexColors: false, color: c, roughness: r, rim: 1.2, key: 'txt', emissive: c, emissiveIntensity: e }), w = [mk('#fffaf0', 0.34, 0.34), mk('#c3281e', 0.5, 0.16)], rd = [mk('#e5372b', 0.34, 0.3), mk('#8f1a14', 0.5, 0.16)]; g.children.forEach((m, i) => { m.castShadow = false; m.material = i % 2 ? w : rd; m.userData.x = m.position.x; }); this.tt = { g, t: 0, out: -1, n: g.children.length, mats: [...w, ...rd] }; this.stage.scene.add(g);
  }
  titleOut() { if (this.tt && this.tt.out < 0) this.tt.out = 0; }
  stepTitle(dt) {
    const q = this.tt; if (!q) return; q.t += dt; if (q.out >= 0) q.out += dt; const v = this.stage.views[0], c = v.cam, d = Math.max(3, v.focus * 0.8), H = 2 * d * Math.tan((c.fov * Math.PI) / 360), W = H * c.aspect, k = Math.min((W * 0.66) / (q.n * 1.05), H * 0.31);
    c.updateMatrixWorld(); q.g.position.set(0, H * (0.115 - this.stage.dir.lift / 2), -d).applyMatrix4(c.matrixWorld); q.g.quaternion.copy(c.quaternion); q.g.scale.setScalar(k); let live = false;
    q.g.children.forEach((m, i) => { const u = (q.t - 0.25 - i * 0.12) / 0.62, x = q.out >= 0 ? (q.out - i * 0.05) / 0.4 : -1; let y = 0, r = -(i - (q.n - 1) / 2) * 0.1, s = 1; if (u < 0) y = 3; else if (u < 1) { const b = u < 0.5 ? 1 - (u / 0.5) ** 2 : 0.16 * Math.sin(((u - 0.5) / 0.5) * Math.PI) * (1 - (u - 0.5)); y = b * (u < 0.5 ? 3 : 1); s = u > 0.46 && u < 0.62 ? 1 - 0.14 * Math.sin(((u - 0.46) / 0.16) * Math.PI) : 1; } r += Math.sin(q.t * 1.6 + i * 0.7) * 0.07; if (x > 0) y += x * x * 3.4; if (x < 1.3) live = true; m.position.set(m.userData.x, y, 0); m.rotation.y = r; m.scale.set(2 - s, s, 1); }); if (q.out >= 0 && !live) this.title(null);
  }
  // 每格呼叫。mode：demo title try play replay result；st 可以換成重播的舊狀態
  frame(dt, mode, info = {}, st = this.game?.st) {
    if (this.off || !this.V) return; const s = this.stage, V = this.V, w = this.view, ev = this.kind === 'event', demo = this.kind === 'demo', m = demo ? 'play' : mode; this.mt = mode === this.mode ? this.mt + dt : 0;
    if (ev) { const sp = !!this.mod.split && (m === 'play' || m === 'result' || m === 'replay' || m === 'ready'); s.split(sp); } if (this.kind === 'lobby') w.update(dt, info.ps); else if (FREE[this.kind]) w.update(dt); else w.update(st, dt, m === 'ready' ? 'title' : m, info); V.finish(dt); this.fx.update(dt); this.world.update(dt); s.step(dt);
    const shot = t => { const c = FREE[this.kind] ? w.cam() : w.cam(st, m === 'ready' ? 'play' : m, t); if (demo) { c.p.sub(c.l).multiplyScalar(1.3).add(c.l); c.p.y = Math.max(c.p.y, 1); for (const v of s.views) v.focus *= 1.3; } if (mode === 'result' && !this.mod?.split) { const k = 0.07 * U.easeOut(this.mt / 5); c.p.lerp(c.l, k); } return c; };
    const LT = FREE[this.kind] || this.kind === 'demo' ? s.dir.lift : s.views.length > 1 ? 0 : mode === 'title' || mode === 'try' ? this.mod.liftIn ?? 0.17 : mode === 'result' ? 0.12 : mode === 'replay' ? 0 : this.mod.lift ?? -0.14; s.dir.lift = this.mode ? U.damp(s.dir.lift, LT, 3, dt) : LT; if (mode !== this.mode && (mode === 'replay' || mode === 'result')) s.dir.lift = LT; s.dir2.lift = 0;
    s.views.forEach((v, t) => { const d = t ? s.dir2 : s.dir, c = shot(t), cut = mode !== this.mode && (!this.mode || mode === 'replay' || mode === 'result' || (mode === 'ready' && this.mod?.split)); if (!this.mode && mode === 'title') { const b = c.p.clone().sub(c.l); d.cut({ p: c.p.clone().addScaledVector(b, 0.55).add(new T.Vector3(0, 2.6, 0)), l: c.l.clone().add(new T.Vector3(0, 1.4, 0)), f: c.f }); } else if (cut) d.cut(c); const k = mode === 'title' || mode === 'try' ? 1.5 : c.k ?? 3; d.follow(() => c, k); d.update(dt); });
    this.mode = mode; this.stepTitle(dt); if (!this.skip) s.draw();
  }
  names(out = []) { // 每個選手頭頂在畫面上的位置（px）
    out.length = 0; if (this.off || !this.V || !this.view.names || this.mode === 'title' || this.mode === 'replay' || this.stage.views.length > 1) return out; const v = this.v, c = this.stage.views[0].cam, W = innerWidth, H = innerHeight;
    for (const [p, a] of this.V.by) { a.bones[2].getWorldPosition(v); const nu = this.view.nameUp; v.y += (0.66 + (typeof nu === 'function' ? nu(p) : nu || 0)) * a.g.scale.y; /* nameUp：名牌再往上幾公尺；給函式就是每個人不一樣（頭上疊帽子的遊戲） */ const z = v.clone().sub(c.position).dot(c.getWorldDirection(new T.Vector3())); if (z < 0.5) continue; v.project(c); if (Math.abs(v.x) > 1.04 || Math.abs(v.y) > 1.04) continue; out.push({ p, x: (v.x * 0.5 + 0.5) * W, y: (0.5 - v.y * 0.5) * H }); } return out;
  }
  // 學生證大頭照：回傳 JPEG dataURL
  photo(p, mood = 'happy', w = 240, h = 288) {
    if (this.off) return ''; const key = JSON.stringify([p.team, p.look, p.num, mood]); if (this.pics.has(key)) return this.pics.get(key); const r = this.stage.r;
    if (!this.st) { const sc = new T.Scene(), sun = new T.DirectionalLight('#fff3df', 3.1), hemi = new T.HemisphereLight('#ffffff', '#c9b79a', 1.1); sun.position.set(2.2, 3.2, 4); sc.add(sun, hemi); const bg = new T.Mesh(new T.PlaneGeometry(6, 6), new T.MeshBasicMaterial({ color: '#8fc9ea' })); bg.position.z = -1.6; sc.add(bg); const cam = new T.PerspectiveCamera(16.5, w / h, 0.1, 20); cam.position.set(0, 1.2, 4.1); cam.lookAt(0, 1.1, 0); this.st = { sc, cam, pipe: new Pipe(r, { msaa: 4, ao: false, dof: false, bloom: false }), rt: new T.WebGLRenderTarget(w, h, { depthBuffer: false }), cv: Object.assign(document.createElement('canvas'), { width: w, height: h }) }; }
    const { sc, cam, pipe, rt, cv } = this.st, a = new Actor({ team: p.team, look: p.look, num: p.num, seed: 3 }); a.idle(); a.j(2, 0.06, 0, 0.05); a.face = mood === 'happy' ? FACE.happy : FACE.idle; a.blink = 9; a.snap(); sc.add(a.g); sc.environment = this.stage.scene.environment; sc.environmentIntensity = 0.55; pipe.size(w, h); pipe.render(sc, [{ cam, reg: [0, 0, 1, 1] }], rt); const px = new Uint8Array(w * h * 4); r.readRenderTargetPixels(rt, 0, 0, w, h, px); r.setRenderTarget(null); a.dispose();
    const g = cv.getContext('2d'), im = g.createImageData(w, h); for (let y = 0; y < h; y++) im.data.set(px.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4); g.putImageData(im, 0, 0); const url = cv.toDataURL('image/jpeg', 0.86); this.pics.set(key, url); return url;
  }
}
