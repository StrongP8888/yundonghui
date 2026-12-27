// 項目的「佈景台」：每個項目用它擺道具、放選手、設鏡頭。項目裡的座標都是自己的小座標（鏡頭預設朝 -Z 看），
// 要放在操場哪裡、朝哪個方向，由項目的 place 決定。換項目時 dispose() 會把東西全部收乾淨。
import { T } from './stage.js';
import { toy, Kit, G, mx, text3d } from './geo.js';
import { Actor, defaultLook, FACE } from './actor.js';
import { Rope } from './fx.js';
import { track, FIELD, LAP } from './world.js';
import * as U from './util.js';

export class SetKit {
  constructor(host, mod) {
    const { stage, world, fx } = host; Object.assign(this, { T, G, mx, toy, Kit, text3d, U, track, LAP, FIELD, FACE, stage, world, fx, Rope, dir: stage.dir, dir2: stage.dir2 });
    this.root = new T.Group(); const p = mod.place || {}; this.root.position.set(p.x || 0, 0, p.z || 0); this.root.rotation.y = p.ry || 0; stage.scene.add(this.root); this.root.updateMatrixWorld(true); this.by = new Map(); this.all = []; this.junk = [];
    this.M = { matte: toy({ roughness: 0.78 }), gloss: toy({ roughness: 0.32, key: 'g' }), metal: toy({ roughness: 0.3, metalness: 0.8, key: 'm' }), paint: toy({ roughness: 0.85, key: 'paint', polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), glow: new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) }; this.M.paint.userData.noCast = true;
  }
  add(o) { this.root.add(o); return o; }
  kit(fn, o) { const k = new Kit(5); fn(k); return this.add(k.build(this.M, o)); }
  mesh(g, m, o = {}) { const e = new T.Mesh(g, m); e.castShadow = o.cast ?? true; e.receiveShadow = true; return this.add(e); }
  actor(p) { const a = new Actor({ team: p.team, look: p.look, num: p.num, seed: (p.num || 1) * 1.37 }); a.p = p; a.hop = 0; this.root.add(a.g); this.by.set(p, a); this.all.push(a); return a; }
  npc(look = 0) { const a = new Actor({ npc: true, look: typeof look === 'object' ? look : defaultLook(look), seed: 50 + this.all.length * 3.7 }); a.hop = 0; this.root.add(a.g); this.all.push(a); return a; }
  poke(p) { const a = this.by.get(p); if (a && a.hop <= 0) a.hop = 1; } // 試手把時的反應：跳一下
  finish(dt) { for (const a of this.all) { if (a.hop > 0) { a.hop = Math.max(0, a.hop - dt * 2.4); a.root.position.y += Math.sin((1 - a.hop) * Math.PI) * 0.34; } } }
  w(x, y, z, out = new T.Vector3()) { return this.root.localToWorld(out.set(x, y, z)); } // 小座標 → 世界座標
  shot(p, l, f) { return { p: this.w(...p), l: this.w(...l), f }; }
  light(x, z, r) { const v = this.w(x, 0, z); this.stage.shade(v.x, 0, v.z, r); this.world.focus(v.x, v.z); }
  lens(focus, range = 14, dof = 0.5) { for (const v of this.stage.views) Object.assign(v, { focus, range, dof }); }
  dispose() { for (const a of this.all) a.dispose(); this.stage.scene.remove(this.root); this.root.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); }); for (const m of Object.values(this.M)) m.dispose(); this.stage.split(false); }
}
