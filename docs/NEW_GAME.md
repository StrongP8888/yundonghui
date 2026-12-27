# 加一個新項目

一個項目＝`games/` 裡一個檔＋`games/index.js` 加一行。連線、大廳、節目單、說明頁、試手把、倒數、計分板、重播、結果、頒獎、手機畫面全部共用，不用碰。

**範本：`games/pump.js`（打氣球，最簡單）。** 要比時機的看 `games/homerun.js`，要對節拍的看 `games/dragon.js`，一題一題出的看 `games/simon.js`。

## 步驟

1. 複製範本成 `games/你的id.js`，改規則 `make()` 和畫面 `view()`。
2. `games/index.js` 加 import，放進 `SESSIONS` 裡某一場的 `games` 陣列。順序就是賽程，`at` 的時間要由早到晚；一場最多 7 項，再多就開新的一場（例如「夜間場」），節目單會自動多一頁。
3. `python3 tools/fonts.py` 補新字（項目名稱會變成開場的立體字）。
4. `node tests/logic.mjs`：五種人數各 150 場，不能當掉，兩隊勝率要接近一半。
5. 拍圖檢查：開場、練習、比賽中、結果，各拍 1 對 1、4 對 4、8 對 8（`tools/ui.mjs`）。

## 先想清楚：街機遊戲的設計清單

十三個項目都照這張清單做。新項目至少要勾到前五條。

| 原則 | 意思 | 例子 |
|---|---|---|
| 一個動作 | 整個項目只用一種手勢，三秒內看懂 | 全壘打只有「揮」 |
| 馬上有回應 | 每一下 0.1 秒內，大螢幕和自己的手機都要有反應 | 槳入水的水花、手機閃「完美」 |
| 判定分級 | 不是只有對錯，要有「完美／不錯／差一點」，越準回報越誇張 | 全壘打、安打、擦棒、揮空 |
| 越來越難 | 同一局裡節奏會加快，或東西變多 | 老師說每題少 0.1 秒；龍舟鼓聲加快 |
| 會騙人 | 讓搶快的人吃虧 | 沒說「老師說」的陷阱題、搶椅子的假停頓、鉛球 |
| 最後翻盤 | 最後一段加倍或大放送，落後的隊還有機會 | 最後一球加倍、金椅子 2 分、水球大放送 |
| 落後有風 | 落後的一方稍微加速，比分不會太早拉開 | 龍舟落後的船順風最多 20% |
| 亂按沒用 | 一直亂搖亂揮一定比認真玩差 | 一球只能揮一次；一拍多划會扣 |
| 人數公平 | 每個人的貢獻除以隊伍人數；有門檻的加成（全隊都…才…）會偏袒人少的隊，改成每人各算再平均 | 龍舟的連段是每人自己的 |
| 沒聲音也能玩 | 重要的訊號一定同時有畫面：顏色、口令板、手機畫面 | 搶椅子音樂停：地板變紅、燈變紅、手機變綠 |

## 檔案格式

```js
export default {
  id: 'pump', name: '打氣球', tag: '搖到氣球爆掉',   // name 2～4 個字，會變成開場立體字；tag 7 個字以內
  mode: 'shake',        // 說明頁和試手把用的手勢：shake 搖｜swing 揮｜tilt 左右傾斜
  how: '一句說明，拆成兩個短句',
  secs: 42, time: 'noon', at: '13:00',
  place: { x: 5, z: 2, ry: 0 },   // 在操場的位置與方向；鏡頭預設朝 -Z 看（司令台在那邊），ry: Math.PI 看城市，±Math.PI/2 看操場兩頭
  // 選填：split 左右分割畫面｜late 時間到後還在空中的照算｜replay: false 不重播｜lift／liftIn 畫面上下位移｜laps 跑道圈數（小地圖用）
  // 選填：awards: [['獎名', 'note 的名字', 至少幾次, n => `獎狀上的理由 ${n}`]]  這個項目專屬的獎

  make(env) { return { st, over, hud(), pad(p), input(p, ev), analog(p, a), bot(p, dt), update(dt), score() }; },
  view(V, game, env) { return { update(st, dt, mode, info), cam(st, mode), names: true, end() }; },
};
```

### `make(env)`：規則，不准碰畫面

- `env.ps` 全部選手，`env.team[0]` 紅、`[1]` 白；`p.i` 是在 `ps` 裡的編號；`env.rng()` 亂數（不要用 Math.random）；`env.K` 是數學小工具（clamp、lerp、gauss…）。
- `st`：畫面需要的所有狀態，**只能是數字、字串、布林、陣列、物件**，重播靠它。
- `input(p, ev)`：`ev.k` 是 `'shake'` 或 `'swing'`，`ev.p` 是力道 0～1。`analog(p, a)`：`a.x` 傾斜 -1～1，`a.n` 晃動 0～1。
- **比時機的項目要扣掉延遲**：`const t = (ev.at ?? st.t) - 0.04 - Math.min(0.2, (p.rtt || 0) / 2000)`。0.04 是手機判斷出「揮了」要的時間，`p.rtt` 是那支手機的來回延遲（毫秒）。電腦選手用 `ev.at` 傳精確時間。
- `bot(p, dt)`：電腦選手怎麼玩。補人、示範、測試都靠它，一定要寫，而且要會犯錯（偶爾太早、漏拍、被騙）。
- `hud()` 決定計分板長相：`{a, b, unit?}` 兩個數字｜`{a, b, say, tag?, tone?}` 數字＋口令板（`tone`：''、white、red、yel、stop、dark）｜`{gauge: -1～1, call, hot}` 拉力尺｜`{race: [0～1, 0～1]}` 跑道小地圖｜`{chant, red, a, b}` 口訣。
- `pad(p)` 決定手機畫面：`{ mode, big: 一個字, tone: ''|'go'|'stop'|'next'|'win', hint }`。狀態變了就呼叫 `env.pads()`。
  - `mode`：shake、swing、tilt、still（不准動）、idle（看就好）、**any**（搖、揮、傾斜全部都收，老師說用的）。
  - `tap: '揮！'`：swing 模式的觸控替代按鈕改成「點一下就出手」（預設是按住蓄力、放開出手，那是給丟沙包用的）。比時機、對節拍的項目都要加。
- 回饋：
  - `env.fx(p, 'good'|'bad'|'go', '兩三個字')` 那支手機閃一下並震動。
  - `env.pop(p, '完美', ''|'good'|'bad'|'big')` 大螢幕上那個人頭頂跳出判定字。一拍一次以內，不要洗版。
  - `env.sfx(名字)` 音效：drum、kill、gun、whistle、thud、pop、soft、boost、tick、beep、ready、red、good、bad、win、flip、crack（打到球）、whoosh（揮空）、splash（水）、ding（加分）。
  - `env.say('老師說，搖一搖')` 大螢幕念出來（瀏覽器沒有中文語音就不出聲，所以畫面上一定要有同樣的字）。
  - `env.music(true)` 音樂停、`env.music(false)` 接著放、`env.music('dip')` 頓一下騙人。
  - `env.note(p, '名字')` 累計次數，頒獎用（配合上面的 `awards`）。
- `score()`：`team` 是比大小用的分數，`show` 是顯示的字，`eps` 是差多少以內算平手，`stat` 是每人成績（選最佳表現）。

### `view(V, game, env)`：畫面，只讀 `st`

- 道具：`V.kit(k => k.add('gloss', V.G.cyl(…), V.mx(x, y, z), '#e2362a'))`，同材質自動合併。會動的用 `V.mesh()`；數量會變的（球、圈）用 `T.InstancedMesh`。繩子用 `new V.Rope()`。
- 選手：`const a = V.actor(p)`，每格 `a.update(dt); a.at(x, y, z, 面向); a.run(…)／squat／jump／pull／push／toss／hold／cheer／slump／fall／shock／freeze／idle; a.face = V.FACE.effort; a.apply(dt);`。沒有現成姿勢就用 `a.z().j(骨頭, x, y, z).r(…)` 自己擺（全壘打的打擊、搶椅子的坐、龍舟的划槳都是這樣）。
- 手上拿東西：道具掛在 `a.g` 底下、用選手自己的座標擺，`a.apply(dt)` 之後 `a.g.updateMatrixWorld(true); a.grab(±1, 道具上的世界座標)` 讓手去握。
- 工作人員：`V.npc(造型編號)`，用法跟選手一樣。
- `mode`：`demo` 節目單示範（收到的是 play）｜`title`、`try` 開場與試手把｜`play`｜`replay`｜`result`（`info.win` 是贏家，-1 平手）。
- 特效只在 `dt` 大於 0 時放；會進重播的東西（碎片、飛行軌跡）要用 `st` 的時間算公式，不要逐格累加。
- 開頭呼叫一次 `V.light(x, z, 半徑)` 設定陰影範圍；`cam()` 裡用 `V.lens(焦距, 範圍, 模糊)`。
- 頭上頂著東西時，回傳的物件設 `nameUp`（公尺）把名牌往上挪。
- 結果畫面：選手要轉過來面對鏡頭、排整齊，1 對 1 和 8 對 8 都不能有人被切掉或被工作人員擋住。

## 叫 AI 大量做

把下面整段貼給統籌的 session（一張工單派出全部工項，不用分次貼）：

```
讀 docs/NEW_GAME.md、docs/DESIGN.md、games/pump.js、games/homerun.js、games/dragon.js。
我要新增這幾個項目：〔項目清單，一行一個：名稱｜手勢｜一句玩法｜放上午場還是下午場〕。

分工：
- 你是統籌，不寫項目。每個項目派一個 worker（用 Sonnet），各自只能新增自己的 games/<id>.js，不准改 core/ 和別的項目；需要 core/ 加功能就回報給你，由你統一加。
- 每個 worker 先照 NEW_GAME.md 的「街機遊戲的設計清單」寫出這個項目勾了哪幾條，再動手。
- 每個 worker 做完自己跑 node tests/logic.mjs，並用 tools/ui.mjs 拍開場、練習、比賽中、結果（1 對 1、4 對 4、8 對 8），自己看圖修到主角清楚、沒有人被切掉、沒有人被擋住。
- 全部做完後，你統一改 games/index.js、跑 python3 tools/fonts.py、跑 node tests/logic.mjs 和三條線路的 tests/e2e.mjs。
- 最後派一個審查（用 Opus）只看截圖和測試結果，對照 DESIGN.md 列出要改的地方，改完再把每個項目的比賽中截圖給我看。
worker 有問題回報給你，不要來問我；全部做完我只看最後成果。
```

還沒做、適合這套手勢的題目：兩人三腳（搖，節奏要一致）、滾輪胎（傾斜）、湯匙運球（傾斜＋不能晃）、搬水桶（傾斜保持水平）、跳高（揮，抓時機）、擲標槍（揮，力道）、障礙賽跑（搖＋揮跳欄）、疊羅漢（不能晃）、套圈圈（揮，力道）、滾鐵環（傾斜）、打地鼠（傾斜選洞＋揮）、躲避球（傾斜閃＋揮丟）、釣水球（不能晃＋揮）、啦啦隊（照口令擺姿勢，any 模式）。
