// 量某一款的分數分布和人數不同時的勝率：node tools/dist.mjs <id> '<紅人數,白人數;…>' <場數>
// 不給人數就跑 1對1、2對2、4對4、3對2、8對8。看三件事：看板最高分離 99 多遠、人數不同的隊誰比較常贏、頒獎計數每人平均幾次
import { pathToFileURL } from 'node:url';
const root = new URL('../', import.meta.url).pathname;
const K = await import(pathToFileURL(root + 'core/util.js'));
const [id, sz = '1,1;2,2;4,4;3,2;8,8', runs = 200] = process.argv.slice(2);
const mod = (await import(pathToFileURL(root + 'games/' + id + '.js'))).default;
const KK = K;
function play(sizes, seed) {
  const rng = KK.rng32(seed), ps = [];
  sizes.forEach((n, t) => { for (let i = 0; i < n; i++) ps.push({ pid: `b${t}${i}`, name: `電腦${t}${i}`, team: t, bot: true, i: ps.length, an: { x: 0, y: 0, n: 0, b: 0 } }); });
  const notes = {};
  const env = { ps, team: [0, 1].map(t => ps.filter(p => p.team === t)), rng, K: KK, sfx() {}, fx() {}, note(p, k, v = 1) { notes[k] = (notes[k] || 0) + v; }, pads() {}, pop() {}, say() {}, music() {} };
  const g = mod.make(env), dt = 1 / 60; let t = 0, hi = [0, 0];
  while (t < mod.secs && !g.over) { for (const p of ps) g.bot(p, dt); g.update(dt); t += dt; if (Math.round(t * 60) % 30 === 0) { const h = g.hud(); if (Number.isFinite(h?.a)) { hi[0] = Math.max(hi[0], h.a); hi[1] = Math.max(hi[1], h.b); } } }
  for (let i = 0; i < 90; i++) g.update(dt);
  const sc = g.score(); const d = sc.team[0] - sc.team[1];
  return { win: Math.abs(d) <= (sc.eps ?? 1e-9) ? -1 : d > 0 ? 0 : 1, t, team: sc.team, show: sc.show || sc.team.map(v => String(Math.round(v))), hi, stat: sc.stat ? [...sc.stat.values()] : [], notes };
}
for (const s of sz.split(';')) {
  const sizes = s.split(',').map(Number), w = [0, 0, 0], all = [], st = [], shown = []; let secs = 0; const nt = {};
  for (let r = 0; r < +runs; r++) { const o = play(sizes, 9001 + r * 13); w[o.win < 0 ? 2 : o.win]++; all.push(...o.team); st.push(...o.stat); shown.push(...o.show.map(Number)); secs += o.t; for (const k in o.notes) nt[k] = (nt[k] || 0) + o.notes[k]; }
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; }, f = v => Number.isFinite(v) ? (+v).toFixed(1) : String(v);
  console.log(`${id} ${sizes.join('對')}：紅 ${w[0]}／白 ${w[1]}／平 ${w[2]}｜隊伍分數 中位 ${f(q(all, 0.5))}　95% ${f(q(all, 0.95))}　最高 ${f(Math.max(...all))}｜看板最高 ${Math.max(...shown.filter(Number.isFinite))}｜個人 中位 ${f(q(st, 0.5))} 最高 ${f(Math.max(...st))}｜平均 ${(secs / runs).toFixed(0)} 秒｜${Object.entries(nt).map(([k, v]) => k + ' ' + (v / runs / (sizes[0] + sizes[1])).toFixed(2)).join('、')}`);
}
