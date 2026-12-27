# 手機運動會

大螢幕開房間，每個人拿自己的手機掃 QR Code 加入，手機就是手把：運動會項目用體感（搖、揮、傾斜），競技場的遊戲把手機橫拿當搖桿。紅白兩隊對抗，最後頒獎，每支手機會收到一張獎狀。

**線上版：<https://strongp8888.github.io/yundonghui/>** 電腦或電視開這個網址當大螢幕，手機掃畫面上的 QR Code 加入。

現在有 13 個體感項目，加上 3 款搖桿遊戲，節目單分三頁：

| 場次 | 項目（手勢） |
|---|---|
| 上午場 | 拔河（搖）、老師說（搖＋揮＋傾斜）、丟沙包（揮）、踩高蹺（傾斜）、滾大球（傾斜）、接水球（傾斜） |
| 下午場 | 打氣球（搖）、全壘打（揮）、木頭人（搖＋不動）、搶椅子（搖）、大跳繩（揮）、旱地龍舟（揮）、大隊接力（搖） |
| 競技場 | 卡丁車、躲避球、大闖關（手機橫拿：左手搖桿，右手兩顆鍵） |

可以單比一項、比一整場，或「全天比一輪」13 個體感項目算總冠軍。競技場三款另外算，可以「競技場比一輪」。

### 競技場怎麼玩

| 遊戲 | 搖桿 | 黃鍵 | 藍鍵 | 怎麼贏 |
|---|---|---|---|---|
| 卡丁車 | 往哪推，車就往哪開 | 噴氮氣 | 按住甩尾，放開噴射 | 三圈，照名次給分 |
| 躲避球 | 跑、撿球 | 丟（按住蓄力）；沒球時翻滾閃 | 接殺；拿球時擋 | 丟中或接殺得分，最後 15 秒加倍 |
| 大闖關 | 跑 | 跳 | 往前撲，把對手撞下去 | 三關照過關順序給分，最後一關加倍 |

手機有鎖住直向也沒關係，畫面會自己轉 90 度，把手機頂端朝左橫拿就對了。電腦也可以當手把：WASD 或方向鍵移動，J／空白鍵是黃鍵，K／Shift 是藍鍵。

- 1 到 16 人，不用裝 App，晚到、斷線都能接回來。人不夠會自動補電腦選手。
- 大螢幕是全 3D 畫面，沒有任何模型檔、貼圖檔、音檔：場景、角色、動作、音效、音樂都是程式即時算的，整包約 1.5 MB。
- 一個項目就是 `games/` 裡的一個檔，方便大量製作。

## 怎麼跑

| 用途 | 做法 |
|---|---|
| 本機試玩 | 在這個資料夾跑 `python3 -m http.server 8000`，電腦開 `http://localhost:8000/?net=local`，同一個瀏覽器再開一個分頁 `http://localhost:8000/?net=local#房號` 當手機 |
| 正式用手機玩 | 整包放到任何有 https 的靜態空間（GitHub Pages、Vercel…），電視或電腦開首頁，手機掃 QR。手機的體感一定要 https 才有 |
| 開在 Claude 作品頁 | 自動改走作品頁內建的多人房間。`index.html` 的 `data-url` 要填作品頁網址，QR 才會對。手機要用 Safari 或 Chrome 開，Claude App 裡拿不到體感 |

同一個網址兩用：後面有 `#房號` 或用手機開就是手把，其他就是大螢幕。

## 大螢幕按鍵

`Enter` 開始／下一步，上下鍵選項目，左右鍵換場（上午場／下午場／競技場），`Esc` 返回，`D` 加一個電腦選手，`F` 全螢幕，`M` 靜音，`P` 看每秒幾格。滑鼠動一下也會出現工具列。隊長（名字前有星星）可以全程用手機操作。

## 檔案地圖

```
index.html            入口，依網址決定當大螢幕還是手把
core/host.js          大螢幕流程：大廳→節目單→開場→預備→比賽→重播→結果→閉幕；計分、發獎
core/show.js          3D 演出：換場景、鏡頭、開場立體字、重播、大頭照
core/ui.js  ui.css    大螢幕介面：翻牌、布條、號碼布、節目單
core/pad.js pad.css   手機手把（體感＋橫拿的搖桿模式）；cert.js 畫獎狀；motion.js 判斷搖、揮、傾斜、靜止
core/net.js           連線：PeerJS／Claude 房間／同瀏覽器分頁，三種線路同一套介面
core/stage.js         渲染：HDR、陰影、環境遮蔽、光暈、景深、調色；六種時間的光線；自動降畫質
core/world.js         操場；actor.js 角色與動作；fx.js 特效與繩子；geo.js 幾何工具；set.js 項目用的佈景台；scenes.js 大廳與閉幕
core/sfx.js           音效與音樂（康康舞是公有領域，其他原創）
games/*.js            十三個體感項目＋三款搖桿遊戲，一款一檔；games/index.js 是節目單（哪一場比哪幾項）；_stick.js 是搖桿遊戲的範本
tools/look.mjs        拍某一款的檢查圖（全部電腦選手）
docs/NEW_GAME.md      怎麼加新項目、街機遊戲的設計清單、怎麼叫 AI 大量做
docs/DESIGN.md        美術與介面規範，新項目要照這份才會是同一款遊戲
```

## 測試

```
node tests/logic.mjs                                   手勢判定、十六款 × 五種人數 × 150 場電腦對打（ONLY=kart,dodge 只測某幾款）
NODE_PATH=$(npm root -g) node tests/e2e.mjs local 4    無頭瀏覽器跑完整賽程（預設下午場 7 項），含斷線重連、獎狀
SET='上午場比一輪' N=6 NODE_PATH=$(npm root -g) node tests/e2e.mjs local 4     換成上午場；全天是 SET='全天比一輪' N=13
NODE_PATH=$(npm root -g) node tests/e2e.mjs peer 3     真的 WebRTC，連本機的 PeerServer
NODE_PATH=$(npm root -g) node tests/e2e.mjs room 8     模擬 Claude 作品頁的房間（4 KB、每秒 40 封上限）
SET='競技場比一輪' N=3 NODE_PATH=$(npm root -g) node tests/e2e.mjs local 4     搖桿遊戲三款
NODE_PATH=$(npm root -g) node tools/ui.mjs 步驟.mjs     拍大螢幕和手機畫面
GAME=kart N=8 AT=3,12,25 TRY=1 RES=1 NODE_PATH=$(npm root -g) node tools/ui.mjs tools/look.mjs   拍某一款的檢查圖
```

後四個要先裝 `npm i -g playwright`，並且電腦裡有 Google Chrome（路徑不同就設環境變數 `CHROME`）。

改了介面文字或加了項目，要重跑 `npm install`（第一次）和 `python3 tools/fonts.py` 補字型。

## 授權

Three.js、PeerJS、qrcode-generator 是 MIT；字型昭源環方、Anton 是 SIL OFL 1.1。
