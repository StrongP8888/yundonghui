// 手機端：把感測器讀數變成「搖一下／揮一下／傾斜多少／有沒有在動」。
// 全部在手機上算好，只把結果送給主機，所以網路慢一點也不會影響判定。
// feed() 不碰瀏覽器，Node 裡可以直接餵假資料測。
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const SENS = { low: 1.35, mid: 1, high: 0.72 }; // 門檻倍率：數字越小越靈敏

export function isIOS() {
  const n = globalThis.navigator;
  return !!n && (/iPad|iPhone|iPod/.test(n.userAgent) || (n.platform === 'MacIntel' && n.maxTouchPoints > 1));
}
// 開在 Claude 作品頁時多一道頁面自己的權限：載入時先把狀態問好，點「加入」時才不會因為等待而失去「使用者點擊」的資格
let page = null;
export function primeMotion() {
  if (!globalThis.claude?.use || page) return; page = { api: null, state: '', ready: null };
  page.ready = (async () => { const api = await globalThis.claude.use('permissions'); page.api = api; page.state = (await api?.state?.('motion')) || ''; })().catch(() => {});
}
// iOS 要在「使用者點擊」裡呼叫才會跳出授權視窗；Android 不用問。回傳 ok｜denied｜none｜error｜app（Claude App 裡拿不到體感）
export async function askMotion() {
  try {
    const D = globalThis.DeviceMotionEvent; if (!D) return 'none';
    if (page && !page.api) await Promise.race([page.ready, new Promise(r => setTimeout(r, 4000))]);
    if (page?.state === 'unavailable') return 'app';
    if (page?.api && page.state !== 'granted') { try { await page.api.request(['motion']); page.state = (await page.api.state?.('motion')) || ''; } catch (e) { return 'denied'; } } // 按允許之後頁面會重新載入一次，再按一次加入就好
    if (typeof D.requestPermission === 'function') return (await D.requestPermission()) === 'granted' ? 'ok' : 'denied';
    return 'ok';
  } catch (e) { return 'error'; }
}

export class Motion {
  constructor(o = {}) {
    this.ios = !!o.ios;   // iOS 的加速度正負號跟規格相反
    this.flip = !!o.flip; // 使用者手動把左右反過來
    this.sens = o.sens || 1;
    this.on = { shake: null, swing: null };
    this.g = null; this.t = 0; this.hz = 0; this.samples = 0; this.raw = [0, 0, 0];
    this.lin = 0; this.rot = 0; this.hasGyro = false;
    this.sLast = -9; this.sPk = 0; this.sMin = 0; this.sPrev = 0; this.sPrev2 = 0; this.sPrevT = 0; this.shakes = 0;
    this.wState = 0; this.wLast = -9; this.wPeak = 0; this.wT0 = 0; this.swings = 0; this.lastSwing = 0;
    this.noisePk = 0; this.tiltDeg = 0;
  }
  start() {
    if (this._h) return;
    this._h = e => { const ag = e.accelerationIncludingGravity; if (!ag || ag.x == null) return; this.feed(ag, e.rotationRate, performance.now()); };
    addEventListener('devicemotion', this._h);
  }
  // ag：含重力的加速度 {x,y,z}（m/s²）；rot：角速度 {alpha,beta,gamma}（度/秒，可能沒有）；tms：毫秒
  feed(ag, rot, tms) {
    this.samples++;
    const t = tms / 1000;
    let dt = this.t ? t - this.t : 1 / 60;
    this.t = t;
    if (dt <= 0 || dt > 0.25) dt = 1 / 60;
    this.hz = this.hz ? this.hz * 0.95 + (1 / dt) * 0.05 : 1 / dt;
    const s = this.ios ? -1 : 1, x = (ag.x || 0) * s, y = (ag.y || 0) * s, z = (ag.z || 0) * s;
    this.raw = [x, y, z];
    if (!this.g) this.g = [x, y, z];
    const g = this.g, k = 1 - Math.exp(-dt / 0.22); // 低通濾出重力方向
    g[0] += (x - g[0]) * k; g[1] += (y - g[1]) * k; g[2] += (z - g[2]) * k;
    const lin = Math.hypot(x - g[0], y - g[1], z - g[2]); // 扣掉重力後，手真正在甩的力道
    let rm = 0;
    if (rot && rot.alpha != null) { rm = Math.hypot(rot.alpha || 0, rot.beta || 0, rot.gamma || 0); this.hasGyro = true; }
    this.lin = lin; this.rot = rm;

    // 搖：每一次來回算兩下。找力道的「高點」（比前後都大、超過門檻）才送出，才抓得到力道大小；
    // 兩個高點之間力道要先掉下來過，才不會把同一下的抖動算成好幾下。取樣慢的手機（每秒 30 次）也適用。
    const thr = 8.5 * this.sens, p1 = this.sPrev, pt = this.sPrevT;
    if (lin < this.sMin) this.sMin = lin;
    if (p1 > thr && p1 >= this.sPrev2 && p1 > lin && pt - this.sLast > 0.075 && (this.sMin < this.sPk * 0.75 || pt - this.sLast > 0.25)) {
      this.sLast = pt; this.sPk = p1; this.sMin = lin; this.shakes++;
      this.on.shake?.(clamp((p1 - thr) / (thr * 1.8), 0, 1));
    }
    this.sPrev2 = p1; this.sPrev = lin; this.sPrevT = t;

    // 揮：一次明顯的甩動（丟、跳、打）。力道看角速度或加速度哪個大。
    const u = Math.max(rm / (300 * this.sens), lin / (16 * this.sens));
    if (this.wState === 0) { if (u > 1 && t - this.wLast > 0.3) { this.wState = 1; this.wPeak = u; this.wT0 = t; } }
    else if (this.wState === 1) {
      if (u > this.wPeak) this.wPeak = u;
      if (u < this.wPeak * 0.8 || t - this.wT0 > 0.22) {
        this.wState = 2; this.wLast = t; this.swings++;
        this.lastSwing = clamp((this.wPeak - 1) / 2.4, 0.05, 1);
        this.on.swing?.(this.lastSwing);
      }
    } else if (u < 0.6) this.wState = 0;

    // 傾斜：手機右邊往下沉為正。直立握或平放握都適用。
    const gm = Math.hypot(g[0], g[1], g[2]) || 1;
    this.tiltDeg = Math.asin(clamp(-g[0] / gm, -1, 1)) * 57.2958 * (this.flip ? -1 : 1);
    // 有沒有在動（木頭人用）：記住這段時間內最大的晃動
    const nz = Math.max(lin / 2.6, rm / 55);
    if (nz > this.noisePk) this.noisePk = nz;
  }
  // 傾斜量 -1（左）～ 1（右），中間留 3 度不反應，38 度打到底
  get tilt() { const d = this.tiltDeg, a = Math.abs(d); return a < 3 ? 0 : clamp(((a - 3) / 35) * Math.sign(d), -1, 1); }
  // 取出並歸零「這段時間最大的晃動」0～1
  takeNoise() { const n = clamp(this.noisePk, 0, 1); this.noisePk = 0; return n; }
}
