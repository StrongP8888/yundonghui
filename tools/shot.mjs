// 用無頭瀏覽器拍 3D 畫面的靜態圖：NODE_PATH=$(npm root -g) node tools/shot.mjs 設定.json 輸出資料夾
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
export const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
export const serve = port => http.createServer((q, r) => { const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html')); if (!f.startsWith(ROOT) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r); }).listen(port);
export const launch = () => chromium.launch({ executablePath: process.env.CHROME || ['/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find(f => fs.existsSync(f)), headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=WebRtcHideLocalIpsWithMdns'] });
if (process.argv[1] === new URL(import.meta.url).pathname) {
  const list = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), out = process.argv[3] || 'tests/shots'; fs.mkdirSync(out, { recursive: true });
  const page = process.argv[4] || 'look', srv = serve(8201), b = await launch(), p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', e => console.log('ERR', e.message)); p.on('console', m => /error|warn/i.test(m.type()) && console.log(m.type(), m.text().slice(0, 700)));
  await p.goto('http://localhost:8201/tools/' + page + '.html'); await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
  for (const s of list) { const i = await p.evaluate(([t, o, v]) => (v ? window.go(o) : window.go(t, o)), [s.time, s, page !== 'look']); fs.writeFileSync(`${out}/${s.name}.jpg`, Buffer.from((await p.evaluate(() => document.getElementById('c').toDataURL('image/jpeg', 0.9))).split(',')[1], 'base64')); console.log(s.name, JSON.stringify(i)); }
  await b.close(); srv.close();
}
