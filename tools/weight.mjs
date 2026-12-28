// 量某幾款比賽中的畫面有多重：一格要畫幾次（draw call）、幾千個三角形、場景裡幾個看得見的物件。拿來跟舊的幾款比，看新的有沒有特別重。
// 用法（要排隊）：flock /tmp/ydh-render.lock env NODE_PATH=$(npm root -g) PORT=8203 IDS=trucks,cavalry N=16 node tools/ui.mjs tools/weight.mjs
// 參考值（16 人、高畫質、含陰影那一趟）：騎馬打仗約 280 次／180 萬個三角形；卡丁車約 345 次；怪獸卡車約 450～550 次（目前最重）。新的項目盡量不要超過 450 次。
const E = process.env, ids = (E.IDS || E.GAME || '').split(',').filter(Boolean);
export const opts = { q: `demo=${E.N || 16}&q=${E.Q || 'high'}`, w: 1280, h: 720 };
export default async ({ run, ok, host, sleep }) => {
  const until = (c, max = 40000) => host(([c, max]) => { for (let k = 0; k < max; k++) { const S = __ydh.S, st = S.game?.st; if (eval(c)) return k; __ydh.tick(); } return -1; }, [c, max]);
  await ok(); await run(0.5); await sleep(300);
  for (const id of ids) {
    await until("S.phase==='menu'", 600); await run(0.2); await host(i => __ydh.sel(i), id); await ok(); await run(0.5); await until("S.phase==='play'", 3000); const out = []; /* 先等說明和練習走完，進到比賽才量 */
    for (const t of (E.AT || '8,25,45').split(',')) { if ((await until(`S.phase!=='play'||S.t>=${+t}`)) < 0 || (await host(() => __ydh.S.phase)) !== 'play') break; await run(0.05); await sleep(250); out.push(await host(() => { const s = __ydh.show.stage, i = s.r.info; s.draw(); let n = 0; s.scene.traverse(o => { if (o.isMesh && o.visible) n++; }); return [i.render.calls, Math.round(i.render.triangles / 1000), n, i.memory.geometries, i.memory.textures]; })); }
    console.log(`${id}（${E.N || 16} 人）：` + out.map(([c, tr, n]) => `畫 ${c} 次／${tr} 千個三角形／${n} 個物件`).join('　') + (out.length ? `　幾何 ${out.at(-1)[3]}、貼圖 ${out.at(-1)[4]}` : '沒有進到比賽'));
    await host(() => __ydh.abort()); await run(0.6); await sleep(200);
  }
};
