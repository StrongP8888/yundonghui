// 拍某個項目的檢查圖（全部電腦選手）。機器只有兩核，一定要用 flock 排隊，一次只跑一個：
//   flock /tmp/ydh-render.lock env NODE_PATH=$(npm root -g) PORT=8211 GAME=kart N=8 AT=3,12,25 TRY=1 RES=1 node tools/ui.mjs tools/look.mjs
// GAME 項目 id｜N 總人數（兩隊各半，預設 8）｜AT 比賽開始後第幾秒各拍一張｜COND='st.t>20;;st.lap[0]>=1' 等條件成立才拍（st 比賽狀態、S 主機狀態）
// TRY=1 也拍練習畫面｜RES=1 也拍結果｜Q=low|mid|high 畫質（預設 low，最後定稿用 high）｜W、H 視窗大小（預設 1280×720）
// 圖在 tests/shots/<GAME><N>-try.jpg、-p0.jpg、-p1.jpg…、-c0.jpg…、-res.jpg；python3 tools/sheet.py 合成一張.jpg 欄數 每張寬度 a.jpg b.jpg … 可以拼成一張一起看
const E = process.env, id = E.GAME, n = +E.N || 8, at = (E.AT || '').split(',').filter(Boolean).map(Number), conds = (E.COND || '').split(';;').filter(Boolean);
export const opts = { q: `demo=${n}&q=${E.Q || 'low'}`, w: +E.W || 1280, h: +E.H || 720 };
export default async ({ run, ok, shot, host, sleep }) => {
  const until = (c, max = 12000) => host(([c, max]) => { for (let k = 0; k < max; k++) { const S = __ydh.S, st = S.game?.st; if (eval(c)) return k; __ydh.tick(); } return -1; }, [c, max]);
  await ok(); await run(0.5); await sleep(300); await until("S.phase==='menu'", 600); await run(0.2); await host(i => __ydh.sel(i), id); await ok(); await run(0.5);
  if (E.TRY) { await until("S.phase!=='intro'||S.t>=3.6"); await run(1 / 60); await shot(`${id}${n}-try`); }
  await until("S.phase==='play'");
  for (const [j, t] of at.entries()) { await until(`S.phase!=='play'||S.t>=${t}`); await run(1 / 60); await shot(`${id}${n}-p${j}`); }
  for (const [j, c] of conds.entries()) { const k = await until(`S.phase!=='play'||(${c})`); await run(1 / 60); await shot(`${id}${n}-c${j}`); if (k < 0 || (await host(() => __ydh.S.phase)) !== 'play') console.log('條件沒成立就結束了：', c); }
  if (E.RES) { await until("S.phase==='result'", 40000); await run(2.6); await shot(`${id}${n}-res`); console.log('結果', JSON.stringify(await host(() => ({ show: __ydh.S.res.show, win: __ydh.S.res.win, t: +__ydh.S.tEnd.toFixed(1) })))); }
};
