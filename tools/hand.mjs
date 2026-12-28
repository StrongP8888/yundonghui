// 一支模擬手機當「真人」，照 DO 寫的步驟實際操作某一款，看規則有沒有照你想的反應。
// 為什麼需要：電腦選手不經過真人的輸入路徑——手指的方向怎麼轉成場上的方向、要搖幾下才算、按鍵有沒有接上、手機上的提示對不對——這些只有這樣才測得到。
// 用法（跟拍圖一樣要排隊）：
//   flock /tmp/ydh-render.lock env NODE_PATH=$(npm root -g) PORT=8203 GAME=hoops DO='await pull(0, 66); await run(1.6); log(await st("[st.sc[me], st.md[me]]"))' node tools/ui.mjs tools/hand.mjs
// 環境變數：GAME 項目 id；N 另外加幾個電腦選手（預設 3）；MOTION=1 用有體感的假手機（預設是沒有體感、只有觸控鍵的手機，動作由你下指令）；
//           AT=try 停在賽前練習（預設自動進到比賽開始）；Q=high 大螢幕用高畫質（預設 low）
// DO 是一段程式（可以很多行），裡面可以用的東西，全部都要 await：
//   run(秒)                    主機的時鐘往前走
//   until('條件', 最多幾格)     一格一格走到條件成立，回傳走了幾格（-1 是沒等到）。條件裡可以用 S（主機狀態）、st（比賽狀態）、game（規則物件）、me（真人的編號）
//   st('運算式')                在主機上算一個值回來，同樣可以用 S、st、game、me，例如 st('[st.x[me], st.z[me]]')
//   stick(x, y, a, b)          搖桿：x 右正、y 上正（-1～1）；a、b 是黃鍵、藍鍵有沒有按著（0／1）。會一直保持到下一次 stick()
//   pull(dx, dy)               真的用滑鼠在拉區按住、拖 (dx, dy) 像素再放開（dy 正的是往下拉）；drag(dx, dy) 只拖不放（看瞄準線），之後 release()
//   tap(i) / hold(i) / up(i)   點一下／按住／放開第 i 顆觸控鍵（0 起算，例如「左／打！／右」；沒有體感的手機才有）
//   key()                      點項目另外要的那顆螢幕鍵（pad 有 key 的項目，有沒有體感都有）
//   swing() / shake(n)         直接送「揮一下」／「搖 n 下」（等於有體感的手機做了那個動作）
//   tilt(x)                    手機歪到 x（-1～1，會一直保持；有體感、沒體感的手機都可以用）
//   pad()                      手機現在收到的指示（mode、big、hint、tone…）；text() 是手機畫面上看得到的字
//   onPhone('運算式')           在手機那一頁算一個值（__pad.S 手把狀態、__pad.M 感測器），例如把感測器擺成「正在揮」：onPhone('(__pad.M.wState = 1, __pad.M.wPeak = 2)')
//   shot('名字') / pshot('名字')  拍大螢幕／拍手機（存到 tests/shots/）
//   log(...)                   印出來；sleep(毫秒) 等真實時間（上面的動作都會等到主機真的收到才回來，pad()、text()、pshot() 會等手機收到主機最新的畫面，機器再忙也一樣）
//   sync() / back()            自己用 onPhone() 讓手機送了東西之後，等主機收到／主機改了狀態之後，等手機收到（通常不用自己叫）
const E = process.env, id = E.GAME, N = E.N ?? 3;
export const opts = { q: `demo=${N}&q=${E.Q || 'low'}`, w: 1280, h: 720 };
export default async ({ run, ok, shot, pshot, host, phone, sleep }) => {
  if (!id || !E.DO) { console.log('要給 GAME 和 DO，用法看 tools/hand.mjs 最上面'); return; }
  const a = await phone('p1', { motion: !!E.MOTION, w: 390, h: 664 }); await a.fill('#name', '真人'); await a.click('.big'); await a.waitForFunction(() => __pad.S.me); if (E.MOTION) await a.evaluate(() => { window.__calm = true; }); /* 假感測器不要自己亂搖亂揮，動作全部由 DO 下指令 */ await sleep(600); await run(0.5);
  await a.click('#foot .big'); await run(0.5); await sleep(500); await run(1.0);
  const ev = (fn, arg) => host(([src, arg]) => { const S = __ydh.S, game = S.game, st = game?.st, me = S.roster.find(p => !p.bot)?.i ?? -1; return new Function('S', 'st', 'game', 'me', 'arg', src)(S, st, game, me, arg); }, [fn, arg]);
  const until = (cond, max = 20000) => host(([cond, max]) => { const f = new Function('S', 'st', 'game', 'me', `return (${cond});`); for (let k = 0; k < max; k++) { const S = __ydh.S, game = S.game, st = game?.st, me = S.roster.find(p => !p.bot)?.i ?? -1; try { if (f(S, st, game, me)) return k; } catch (e) { /* 比賽還沒開始時 st 是空的 */ } __ydh.tick(); } return -1; }, [cond, max]);
  const st = expr => ev(`return (${expr});`), log = (...x) => console.log(...x.map(v => (typeof v === 'string' ? v : JSON.stringify(v))));
  await until("S.phase==='menu'", 900); await run(0.3); await host(i => __ydh.sel(i), id); await run(0.5); await ok(); await run(0.5);
  if (E.AT === 'try') { await until("S.phase==='intro'&&S.t>2.6"); await run(0.1); } else { await until("S.phase==='play'"); await run(0.05); } await sleep(350);
  const send = o => a.evaluate(o => __pad.S.link?.send(o), o), btns = () => a.$$('.touch button'), pd = async (b, t) => b?.dispatchEvent(t, { bubbles: true, pointerId: 1, pointerType: 'touch', isPrimary: true });
  // 機器很忙的時候，訊息可能比固定的等待晚到。兩個方向各做一道閘門：sync() 等主機收到手機剛剛送的所有訊息；back() 等手機收到主機剛剛送的所有訊息（訊息照順序到，所以收到記號就代表前面的都到了）
  let mk = 0; const real = "__ydh.S.ps.find(p => !p.bot)";
  const sync = async () => { const n = ++mk; await send({ t: 'mark', n }); for (let k = 0; k < 240; k++) { if (await host(new Function('n', `return ${real}?.mark === n;`), n)) return; await sleep(25); } console.log('（等了 6 秒，主機還沒收到手機的訊息）'); };
  const back = async () => { const n = ++mk; await host(new Function('n', `${real}?.link?.send({ t: 'echo', n });`), n); for (let k = 0; k < 240; k++) { if (await host(new Function('n', `return ${real}?.mark === n;`), n)) return; await sleep(25); } console.log('（等了 6 秒，手機還沒回應主機的訊息）'); };
  const H = {
    run, until, st, log, sleep, me: await st('me'), shot, pshot: async n => { await back(); return pshot(a, n); }, sync, back,
    stick: async (x, y, A = 0, B = 0) => { await a.evaluate(([x, y, A, B]) => __pad.stick(x, y, A, B), [x, y, A, B]); await sleep(180); await sync(); },
    drag: async (dx, dy) => { const z = await a.locator('.pz').boundingBox(), cx = z.x + z.width / 2, cy = z.y + z.height * 0.25; await a.mouse.move(cx, cy); await a.mouse.down(); await a.mouse.move(cx + dx, cy + dy, { steps: 6 }); await sleep(220); await sync(); },
    release: async () => { await a.mouse.up(); await sleep(220); await sync(); },
    pull: async (dx, dy) => { await H.drag(dx, dy); await H.release(); },
    hold: async i => { await pd((await btns())[i], 'pointerdown'); await sleep(150); await sync(); }, up: async i => { await pd((await btns())[i], 'pointerup'); await sleep(150); await sync(); },
    tap: async i => { const b = (await btns())[i]; if (!b) return log('沒有第', i, '顆觸控鍵，現在有：', await Promise.all((await btns()).map(x => x.textContent()))); await pd(b, 'pointerdown'); await sleep(40); await pd(b, 'pointerup'); await sleep(130); await sync(); },
    key: async () => { const b = await a.$('.touch button.key'); if (!b) return log('手機上沒有那顆螢幕鍵（pad 沒給 key）'); await pd(b, 'pointerdown'); await sleep(40); await pd(b, 'pointerup'); await sleep(130); await sync(); },
    swing: async () => { await send({ t: 'ev', k: 'swing', p: 0.7 }); await sleep(60); await sync(); }, shake: async (n = 1) => { for (let k = 0; k < n; k++) { await send({ t: 'ev', k: 'shake', p: 0.6 }); await sleep(30); } await sync(); },
    tilt: async x => { await a.evaluate(x => { __pad.S.tx = x; window.__calm = true; __pad.M.tiltDeg = x ? Math.sign(x) * (3 + 35 * Math.abs(x)) : 0; }, x); await sleep(200); await sync(); }, /* 沒體感的手機是按住左右鍵的值；有體感的直接把「歪幾度」擺成那個值（3 度以內不算、38 度到底） */
    pad: async () => { await back(); return a.evaluate(() => __pad.S.pad); }, text: async () => { await back(); return a.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').trim()); }, onPhone: expr => a.evaluate(src => new Function('return (' + src + ');')(), expr),
  };
  const AF = Object.getPrototypeOf(async function () {}).constructor;
  try { await new AF(...Object.keys(H), E.DO)(...Object.values(H)); } catch (e) { console.log('DO 出錯：', e.stack?.slice(0, 600) || e); }
};
