// 獎狀：在手機上用 canvas 畫一張 1080×1440 的圖，長按就能存。
const ZH = "'YDH','Chiron GoRound TC','PingFang TC','Noto Sans TC',sans-serif", RED = '#d2301f', NAVY = '#17305e', GOLD = '#d9a62e';
const D = '〇一二三四五六七八九', cn = n => (n < 10 ? D[n] : n < 20 ? '十' + (n % 10 ? D[n % 10] : '') : D[Math.floor(n / 10)] + '十' + (n % 10 ? D[n % 10] : '')); // 21 → 二十一
export const rocDate = ([y, m, d]) => `中華民國${[...String(y - 1911)].map(c => D[+c]).join('')}年${cn(m)}月${cn(d)}日`;
const load = src => new Promise(r => { if (!src) return r(null); const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = src; });
export async function drawCert(o) { // o：{ name, num, team, photo, title, why, win, wins, d, n }
  try { await Promise.all([document.fonts.load(`900 40px 'YDH'`, '獎狀'), document.fonts.load(`600 40px 'YDH'`, '參加'), document.fonts.load(`900 40px 'Chiron GoRound TC'`, o.name)]); } catch (e) { /* 用系統字也行 */ }
  const W = 1080, H = 1440, c = document.createElement('canvas'), g = c.getContext('2d'), pic = await load(o.photo); c.width = W; c.height = H; g.textBaseline = 'middle'; g.lineJoin = 'round';
  const T = (s, x, y, px, col = NAVY, al = 'center', w = 900, max) => { g.font = `${w} ${px}px ${ZH}`; if (max) { const m = g.measureText(s).width; if (m > max) g.font = `${w} ${Math.floor((px * max) / m)}px ${ZH}`; } g.fillStyle = col; g.textAlign = al; g.fillText(s, x, y); };
  g.fillStyle = '#fffaf0'; g.fillRect(0, 0, W, H); g.save(); g.globalAlpha = 0.05; g.strokeStyle = GOLD; g.lineWidth = 3; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(W / 2, 760, 40 + i * 34, 0, 7); g.stroke(); } g.restore();
  // 花邊：紅框＋金線＋四角雲頭
  g.strokeStyle = RED; g.lineWidth = 22; g.strokeRect(45, 45, W - 90, H - 90); g.strokeStyle = GOLD; g.lineWidth = 5; g.strokeRect(74, 74, W - 148, H - 148);
  for (const [x, y, a] of [[74, 74, 0], [W - 74, 74, 90], [W - 74, H - 74, 180], [74, H - 74, 270]]) { g.save(); g.translate(x, y); g.rotate((a * Math.PI) / 180); g.fillStyle = '#fffaf0'; g.fillRect(-8, -8, 96, 96); g.strokeStyle = RED; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 92); g.lineTo(0, 46); g.arc(46, 46, 46, Math.PI, -Math.PI / 2); g.lineTo(92, 0); g.stroke(); g.fillStyle = GOLD; g.beginPath(); g.arc(46, 46, 17, 0, 7); g.fill(); g.restore(); }
  // 紅白交叉旗
  for (const s of [-1, 1]) { g.save(); g.translate(W / 2, 262); g.scale(s, 1); g.rotate(0.42); g.strokeStyle = GOLD; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 34); g.lineTo(0, -132); g.stroke(); g.beginPath(); g.moveTo(5, -124); g.bezierCurveTo(48, -150, 82, -98, 132, -122); g.lineTo(132, -34); g.bezierCurveTo(82, -10, 48, -62, 5, -36); g.closePath(); g.fillStyle = s < 0 ? RED : '#ffffff'; g.fill(); g.lineWidth = 6; g.strokeStyle = s < 0 ? '#9e2015' : NAVY; g.stroke(); g.restore(); }
  T('獎', W / 2 - 128, 392, 178, RED); T('狀', W / 2 + 128, 392, 178, RED);
  // 照片與姓名
  const px = 172, py = 530; if (pic) { g.save(); g.fillStyle = '#fff'; g.strokeStyle = '#cfc8b6'; g.lineWidth = 3; g.fillRect(px - 14, py - 14, 268, 316); g.strokeRect(px - 14, py - 14, 268, 316); g.drawImage(pic, px, py, 240, 288); g.restore(); }
  const tx = pic ? 486 : 200, tw = W - tx - 150; T(o.name, tx, 600, 112, NAVY, 'left', 900, tw - 110); g.font = `900 112px ${ZH}`; const nw = Math.min(g.measureText(o.name).width, tw - 110); T('同學', tx + nw + 20, 622, 48, NAVY, 'left', 600); T(`${o.team ? '白隊' : '紅隊'}　${o.num} 號選手`, tx, 710, 46, o.team ? '#2456a6' : RED, 'left'); T('參加手機運動會', tx, 786, 46, NAVY, 'left', 600); 
  T(o.why + '，', W / 2, 900, 50, NAVY, 'center', 600, 820); T('榮獲', W / 2, 970, 46, NAVY, 'center', 600);
  g.save(); g.fillStyle = RED; const bw = Math.min(840, [...o.title].length * 122 + 110), y0 = 1012, y1 = 1160; g.beginPath(); g.moveTo(W / 2 - bw / 2, y0); g.quadraticCurveTo(W / 2, y0 + 14, W / 2 + bw / 2, y0); g.lineTo(W / 2 + bw / 2 - 26, (y0 + y1) / 2 + 4); g.lineTo(W / 2 + bw / 2, y1); g.quadraticCurveTo(W / 2, y1 + 14, W / 2 - bw / 2, y1); g.lineTo(W / 2 - bw / 2 + 26, (y0 + y1) / 2 + 4); g.closePath(); g.fill(); g.restore(); T(o.title, W / 2, 1092, 104, '#fff', 'center', 900, bw - 100);
  T('特頒此狀，以資鼓勵', 150, 1228, 44, NAVY, 'left', 600); const A = Math.max(...o.wins), B = Math.min(...o.wins); T(o.win < 0 ? `本屆紅白平手 ${A} 比 ${B}` : `本屆總冠軍 ${o.win ? '白隊' : '紅隊'} ${A} 比 ${B}`, 150, 1280, 34, '#64718b', 'left', 600); T(rocDate(o.d), 150, 1326, 32, NAVY, 'left', 600);
  // 九宮格大印
  g.save(); g.translate(846, 1262); g.rotate(-0.05); g.globalAlpha = 0.92; g.strokeStyle = RED; g.lineWidth = 9; g.strokeRect(-83, -83, 166, 166); g.fillStyle = RED; g.font = `900 46px ${ZH}`; g.textAlign = 'center'; [...'手機運動會大會之印'].forEach((ch, i) => g.fillText(ch, 50 - Math.floor(i / 3) * 50, -50 + (i % 3) * 51)); g.restore();
  g.save(); g.fillStyle = '#fffaf0'; for (let i = 0; i < 150; i++) { const a = Math.sin(i * 91.7) * 0.5 + 0.5, b = Math.sin(i * 47.3 + 1) * 0.5 + 0.5; g.globalAlpha = 0.5; g.beginPath(); g.arc(756 + a * 182, 1172 + b * 182, 0.8 + (i % 4) * 0.7, 0, 7); g.fill(); } g.restore(); // 蓋章的斑駁
  return c.toDataURL('image/jpeg', 0.92);
}
