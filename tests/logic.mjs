// 不開瀏覽器的測試：node tests/logic.mjs
// 1) 手勢偵測：餵假的感測器波形，看「搖／揮／傾斜／靜止」判得對不對
// 2) 每個項目：全部換成電腦隊員對打幾百場，看會不會當掉、卡住、一面倒（畫面用 tools/ui.mjs 拍圖檢查）
import { Motion } from '../core/motion.js';
import * as K from '../core/util.js';
import { GAMES } from '../games/index.js';

let fails = 0;
const ok = (cond, msg) => { if (!cond) { fails++; console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };

// ───────── 手勢 ─────────
function run(m, secs, hz, fn) { for (let i = 0; i < secs * hz; i++) { const t = i / hz, s = fn(t); m.feed(s.ag, s.rot, 1000 + t * 1000); } }
const G = 9.81, still = { alpha: 0, beta: 0, gamma: 0 };
const shakeSig = (A, f, sign = 1) => t => ({ ag: { x: 0.2 * sign, y: (G + A * Math.sin(2 * Math.PI * f * t)) * sign, z: 0.3 * sign }, rot: still });
console.log('手勢偵測');
{
  let n = 0; const m = new Motion(); m.on.shake = () => n++; run(m, 5, 60, shakeSig(22, 4.5));
  ok(n >= 36 && n <= 54, `用力搖 5 秒（每秒 4.5 個來回）→ ${n} 下，預期約 45`);
  n = 0; const m2 = new Motion(); m2.on.shake = () => n++; run(m2, 5, 60, shakeSig(3, 1.8));
  ok(n === 0, `拿著走路的輕微晃動 → ${n} 下，預期 0`);
  n = 0; const m3 = new Motion({ ios: true }); m3.on.shake = () => n++; run(m3, 5, 60, shakeSig(22, 4.5, -1));
  ok(n >= 36 && n <= 54, `iPhone（正負號相反）用力搖 → ${n} 下`);
  n = 0; const m4 = new Motion(); m4.on.shake = () => n++; run(m4, 5, 30, shakeSig(22, 4.5));
  ok(n >= 27, `取樣只有每秒 30 次的手機 → ${n} 下（至少 27）`);
  n = 0; const m5 = new Motion({ sens: 0.72 }); m5.on.shake = () => n++; run(m5, 5, 60, shakeSig(9, 3));
  ok(n >= 20, `靈敏度調高、輕輕搖 → ${n} 下（至少 20）`);
}
{
  const burst = P => t => { let a = 0; for (const t0 of [1, 2, 3]) a += P * Math.exp(-(((t - t0) / 0.06) ** 2)); return { ag: { x: 0, y: G, z: 0 }, rot: { alpha: a, beta: 0, gamma: 0 } }; };
  const ps = []; const m = new Motion(); m.on.swing = p => ps.push(p); run(m, 4, 60, burst(700));
  ok(ps.length === 3 && ps.every(p => p > 0.35 && p < 0.75), `揮三下（中等力道）→ ${ps.length} 次，力道 ${ps.map(p => p.toFixed(2)).join('、')}`);
  const pw = []; const mw = new Motion(); mw.on.swing = p => pw.push(p); run(mw, 4, 60, burst(200));
  ok(pw.length === 0, `很輕的轉動 → ${pw.length} 次，預期 0`);
  const pb = []; const mb = new Motion(); mb.on.swing = p => pb.push(p); run(mb, 4, 60, burst(1100));
  ok(pb.length === 3 && pb.every(p => p > ps[0]), `用力揮 → 力道 ${pb.map(p => p.toFixed(2)).join('、')}，比中等力道大`);
}
{
  const at = (deg, sign = 1) => () => ({ ag: { x: -G * Math.sin((deg * Math.PI) / 180) * sign, y: G * Math.cos((deg * Math.PI) / 180) * sign, z: 0 }, rot: still });
  const m = new Motion(); run(m, 1.5, 60, at(30));
  ok(Math.abs(m.tiltDeg - 30) < 1 && Math.abs(m.tilt - 0.77) < 0.03, `直立握、右傾 30° → ${m.tiltDeg.toFixed(1)}°，輸出 ${m.tilt.toFixed(2)}`);
  const ml = new Motion(); run(ml, 1.5, 60, at(-20));
  ok(Math.abs(ml.tiltDeg + 20) < 1 && ml.tilt < -0.4, `左傾 20° → ${ml.tiltDeg.toFixed(1)}°，輸出 ${ml.tilt.toFixed(2)}`);
  const mi = new Motion({ ios: true }); run(mi, 1.5, 60, at(30, -1));
  ok(Math.abs(mi.tiltDeg - 30) < 1, `iPhone 右傾 30° → ${mi.tiltDeg.toFixed(1)}°`);
  const mz = new Motion(); run(mz, 1.5, 60, at(2));
  ok(mz.tilt === 0, `幾乎沒傾斜（2°）→ 輸出 ${mz.tilt}`);
}
{
  const m = new Motion(); run(m, 1, 60, t => ({ ag: { x: 0.15 * Math.sin(t * 9), y: G + 0.2 * Math.sin(t * 7), z: 0.1 }, rot: { alpha: 6 * Math.sin(t * 5), beta: 4, gamma: 0 } }));
  m.takeNoise(); run(m, 0.5, 60, t => ({ ag: { x: 0.15 * Math.sin(t * 9), y: G + 0.2 * Math.sin(t * 7), z: 0.1 }, rot: { alpha: 6 * Math.sin(t * 5), beta: 4, gamma: 0 } }));
  const quiet = m.takeNoise(); run(m, 0.5, 60, shakeSig(8, 3)); const loud = m.takeNoise();
  ok(quiet < 0.3 && loud >= 0.9, `木頭人：手拿著不動 ${quiet.toFixed(2)}（要小於 0.7 才不會被抓）、動了 ${loud.toFixed(2)}`);
}

// ───────── 項目對局 ─────────
function play(mod, sizes, seed) {
  const rng = K.rng32(seed), ps = []; let pads = 0;
  sizes.forEach((n, t) => { for (let i = 0; i < n; i++) ps.push({ pid: `b${t}${i}`, name: `電腦${t}${i}`, team: t, bot: true, i: ps.length, an: { x: 0, y: 0, n: 0, b: 0 } }); });
  const env = { ps, team: [0, 1].map(t => ps.filter(p => p.team === t)), rng, K, sfx() {}, fx() {}, note() {}, pads() { pads++; }, pop() {}, say() {}, music() {} };
  const g = mod.make(env), dt = 1 / 60; let t = 0;
  while (t < mod.secs && !g.over) { for (const p of ps) g.bot(p, dt); g.update(dt); t += dt; if (Math.round(t * 60) % 240 === 0) { for (const p of ps) if (!g.pad(p)?.mode) throw new Error('手把沒有模式'); g.hud(); } }
  if (Math.round(seed) % 7 === 0) structuredClone(g.st); // 重播要靠它，狀態必須是純資料
  for (let i = 0; i < 90; i++) g.update(dt); // 結束後的餘韻也不能出錯
  const sc = g.score(); if (!sc.team.every(Number.isFinite)) throw new Error('分數不是數字');
  const d = sc.team[0] - sc.team[1]; return { win: Math.abs(d) <= (sc.eps ?? 1e-9) ? -1 : d > 0 ? 0 : 1, t, early: !!g.over, show: sc.show || sc.team.map(v => String(Math.round(v))) };
}
const RUNS = +process.env.RUNS || 150, ONLY = (process.env.ONLY || '').split(',').filter(Boolean); // ONLY=kart,dodge 只測這幾項
console.log(`\n項目對局（電腦對電腦，每種人數 ${RUNS} 場）`);
for (const mod of GAMES) {
  if (ONLY.length && !ONLY.includes(mod.id)) continue;
  for (const sizes of [[1, 1], [2, 2], [4, 4], [3, 2], [8, 8]]) {
    const w = [0, 0, 0]; let tt = 0, early = 0, err = null, sample = '';
    try { for (let s = 1; s <= RUNS; s++) { const r = play(mod, sizes, s * 977 + mod.id.length); w[r.win + 1]++; tt += r.t; early += r.early; if (s === 1) sample = r.show.join(' : '); } } catch (e) { err = e; }
    const dec = w[1] + w[2], share = dec ? w[1] / dec : 0.5, fair = sizes[0] === sizes[1] ? share > 0.3 && share < 0.7 : share > 0.15 && share < 0.85;
    ok(!err && fair && w[0] < RUNS / 2, `${mod.name} ${sizes.join('對')}：紅 ${w[1]}／白 ${w[2]}／平 ${w[0]}，平均 ${(tt / RUNS).toFixed(0)} 秒，提早分出勝負 ${early} 場，例 ${sample}${err ? '　錯誤：' + err.message : ''}`);
  }
}
console.log(fails ? `\n有 ${fails} 項沒過` : '\n全部通過');
process.exit(fails ? 1 : 0);
