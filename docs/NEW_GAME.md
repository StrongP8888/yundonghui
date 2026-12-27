# 加一個新項目

一個項目＝`games/` 裡一個檔＋`games/index.js` 加一行。連線、大廳、節目單、說明頁、試手把、倒數、計分板、重播、結果、頒獎、手機畫面全部共用，不用碰。

**範本：`games/pump.js`（打氣球，最簡單）。** 要比時機的看 `games/homerun.js`，要對節拍的看 `games/dragon.js`，一題一題出的看 `games/simon.js`。

**手機當搖桿的遊戲（競技場）：範本是 `games/_stick.js`，規則看下面「搖桿項目」那一節。**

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
  mode: 'shake',        // 說明頁和試手把用的手勢：shake 搖｜swing 揮｜tilt 左右傾斜｜stick 搖桿（要另外給 btn: ['A 鍵', 'B 鍵']）
  how: '一句說明，拆成兩個短句',
  secs: 42, time: 'noon', at: '13:00',
  place: { x: 5, z: 2, ry: 0 },   // 在操場的位置與方向；鏡頭預設朝 -Z 看（司令台在那邊），ry: Math.PI 看城市，±Math.PI/2 看操場兩頭
  // 選填：split 左右分割畫面｜late 時間到後還在空中的照算｜replay: false 不重播｜lift／liftIn 畫面上下位移｜laps 跑道圈數（小地圖用）｜open: true 收起萬國旗（俯瞰鏡頭用）
  // 選填：awards: [['獎名', 'note 的名字', 至少幾次, n => `獎狀上的理由 ${n}`]]  這個項目專屬的獎

  make(env) { return { st, over, hud(), pad(p), input(p, ev), analog(p, a), bot(p, dt), update(dt), score() }; },
  view(V, game, env) { return { update(st, dt, mode, info), cam(st, mode), names: true, end() }; },
};
```

### `make(env)`：規則，不准碰畫面

- `env.ps` 全部選手，`env.team[0]` 紅、`[1]` 白；`p.i` 是在 `ps` 裡的編號；`env.rng()` 亂數（不要用 Math.random）；`env.K` 是數學小工具（clamp、lerp、gauss…）。
- `st`：畫面需要的所有狀態，**只能是數字、字串、布林、陣列、物件**，重播靠它。
- `input(p, ev)`：`ev.k` 是 `'shake'` 或 `'swing'`，`ev.p` 是力道 0～1。`analog(p, a)`：`a.x` 傾斜 -1～1，`a.n` 晃動 0～1。（搖桿項目不一樣，看「搖桿項目」那一節。）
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

## 搖桿項目（競技場）

把手機橫拿當搖桿：左手拇指推搖桿，右手拇指兩顆鍵（黃色大顆是 A，深藍小顆是 B），眼睛一樣看大螢幕。賽車、球類、闖關這種「自己操控一個角色」的遊戲用這個。範本 `games/_stick.js`（搶星星，不在節目單裡）。

現成的三款可以當參考：`games/kart.js`（賽道表、載具、鏡頭框住所有真人、排行榜）、`games/dodge.js`（拋射物、輔助瞄準、接與擋的時機窗口、手機按鍵隨狀態換字）、`games/gauntlet.js`（分關卡、每關一個機位、跳躍手感、落水重生）。

跟體感項目的差別只有這些：

| 項目 | 寫法 |
|---|---|
| 宣告 | `mode: 'stick'`，`btn: ['衝', '撞']`（A、B 鍵上的字，各一到兩個字）。手機會自動變成橫的；鎖住直向的手機，畫面會自己轉 90 度。 |
| 讀搖桿 | 每一格在 `update()` 裡直接讀 `p.an`：`x` 右正、`y` 上正（-1～1，死區已經去掉），`b` 是「現在按著」的鍵（位元：1＝A、2＝B）。 |
| 按鍵瞬間 | `input(p, { k: 'a' 或 'b', d: 1 按下 / 0 放開 })`。瞬間動作（跳、丟、衝刺）用它；按住型的（煞車、蓄力、甩尾）讀 `p.an.b`。 |
| 方向 | 搖桿是**畫面方向**：往右推＝往畫面右邊，往上推＝往畫面遠處。鏡頭朝 -Z 看時，世界方向就是 `(x, -y)`。所以**鏡頭只能平移和拉遠拉近，不能繞場地轉**。車子也一樣：往哪推就往哪開，不是「左轉右轉」。 |
| 預備 | 預備階段搖桿就留在手機上：玩家可以先推好，槍響那一格 `p.an` 就是他推的方向。不用自己處理。 |
| 電腦選手 | `bot(p, dt)` 把想推的方向寫進自己的 `p.an.x / p.an.y`（要按住就設 `p.an.b`），瞬間按鍵呼叫 `this.input(p, { k: 'a', d: 1 })`。規則只寫一份，真人電腦走同一條路。記得讓它會犯錯。 |
| 手機畫面 | `pad(p)` 回 `{ mode: 'stick', big: '一個字', tone, hint, a: 'A 鍵的字', b: 'B 鍵的字' }`。`a`、`b` 可以隨狀態換（拿到球「丟」、沒球「閃」）；`b: ''` 把 B 鍵藏起來。`big` 適合放名次或狀態（「1」「暈」「衝」）。 |
| 排行榜 | `hud()` 多回一個 `list: [[選手, '右邊小字'], …]`（照名次排好）→ 大螢幕左上角出現排行榜，名次變動會滑動。可以跟 `{a, b, unit}`、`{a, b, say, tone}` 一起用。 |
| 俯瞰鏡頭 | 鏡頭高過 8 公尺會被萬國旗擋住。項目加 `open: true` 就會把旗子收起來。俯瞰整個場地時 `V.lens(鏡頭到主角的距離, 清楚範圍, 0.1 以下)`，不然整片糊掉。 |
| 節目單 | 放在 `games/index.js` 的「競技場」那一場（`extra: true`，不算進「全天比一輪」）。`at` 用 12:00、12:20、12:40（午休加映），`time: 'noon'`。 |
| 頒獎用的計數 | `env.note(p, '名字')` 的名字不要用 shake、throw、hit、jump、first、caught、trip、crash 和其他項目用過的（例如 catch）——那些已經綁了別的獎。加個前綴最保險（`dgHit`、`gtFirst`）。 |

設計時要多想三件事：

1. **所有人在同一個畫面上**，沒有分割畫面。最多 16 個人，角色和車要做得大、顏色要分明（紅隊紅、白隊白底藍邊），頭上的名牌是認人的主要方法。鏡頭把所有真人框進去；人少的時候拉近。
2. **手機上的虛擬搖桿不精準**，而且玩家眼睛在大螢幕上、看不到自己的拇指。不要設計需要精準角度或快速連續切換方向的操作；輔助瞄準、自動轉向補正、寬一點的判定都要給。
3. **不要淘汰制**。被打到、掉下去都是罰幾秒再回來，每個人從頭玩到尾。

多的音效：jump 跳、skid 甩尾、bump 碰撞、rev 引擎加速、lap 過一圈、fall 掉下去、throw 丟、catch 接到、item 撿到道具、horn 喇叭、boing 彈一下。

Three.js 只打包了一部分（`tools/three-kit.entry.js`）：幾何有 Box、Sphere、Cylinder、Capsule、Cone、Plane、Circle、Ring、Torus、Lathe、Tube、Shape、Extrude、Icosahedron、Octahedron、Tetrahedron、Dodecahedron、RoundedBox；曲線有 CatmullRomCurve3、QuadraticBezierCurve3、CubicBezierCurve3、LineCurve3、CurvePath、Shape、Path。沒列到的（例如 Sprite、Raycaster、TextGeometry、各種 Loader、OrbitControls）都沒有，不要用。

拍圖檢查用 `tools/look.mjs`（全部電腦選手自己打）：

```
flock /tmp/ydh-render.lock env NODE_PATH=$(npm root -g) GAME=你的id N=8 AT=3,12,25 TRY=1 RES=1 node tools/ui.mjs tools/look.mjs
python3 tools/sheet.py 合成.jpg 2 900 你的id8-try.jpg 你的id8-p0.jpg 你的id8-p1.jpg 你的id8-res.jpg   # 拼成一張，在 tests/shots/
```

## 拉的項目（彈弓）

手機直拿，手指在螢幕上往後拉、放開就射出去。適合「瞄準＋力道」的遊戲：高爾夫、彈珠、冰壺、把自己射出去。範本 `games/_pull.js`（彈彈珠，不在節目單裡）。

| 項目 | 寫法 |
|---|---|
| 宣告 | `mode: 'pull'` |
| 放開的那一下 | `input(p, { k: 'pull', x, y, p })`：`(x, y)` 是射出去的方向（單位向量，x 右正、y 上正），`p` 是力道 0～1。跟搖桿一樣是畫面方向，鏡頭朝 -Z 看時世界方向是 `(x, -y)`，鏡頭不能轉。 |
| 瞄準線 | 手指還拉著的時候 `p.an.b` 是 1，`(p.an.x, p.an.y)` 是「方向 × 力道」。**畫面一定要拿它畫瞄準線**，玩家眼睛在大螢幕上。 |
| 暫時不能拉 | `pad(p)` 回 `off: true`（球還在滾、還沒輪到）。拉的區域會變暗，拉了也不會送出。 |
| 同時要搖 | `pad(p)` 回 `shake: true`：有體感的手機搖、沒有的用點的，都會進 `input(p, { k: 'shake', p })`。`off: true` 的時候一樣收得到搖。 |
| 電腦選手 | 直接呼叫 `this.input(p, { k: 'pull', x, y, p })`。想讓示範畫面也有瞄準線，先把 `p.an` 設成瞄準中（`b = 1`），過零點幾秒再射。 |

體感項目要「左右傾斜＋揮」兩個一起用（保齡球、打蟑螂）：項目的 `mode` 寫 `'swing'`，比賽中 `pad(p)` 回 `{ mode: 'any', lr: '丟！', … }`。`lr` 是給沒有體感的手機用的：觸控鍵會變成「左／丟！／右」三顆。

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
