// 聲音：音效、觀眾聲、音樂全部即時合成，沒有任何音檔。
// 音樂：大廳是直笛＋撥弦的原創小調；比賽是奧芬巴哈《天國與地獄》康康舞（1858，公有領域）；閉幕是原創進行曲。
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = s => { const m = /^([A-G])(#|b)?(\d)$/.exec(s); return 440 * 2 ** ((N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + (m[3] - 4) * 12 - 9) / 12); };
const seq = s => s.trim().split(/\s+/).filter(x => x !== '|').map(x => { const [n, d] = x.split(':'); return [n === '-' ? null : n, +(d || 1)]; });
const CH = { C: ['C3', 'E4', 'G4'], G: ['G2', 'D4', 'F4'], F: ['F2', 'C4', 'A4'], Am: ['A2', 'C4', 'E4'], Dm: ['D3', 'F4', 'A4'], Em: ['E3', 'G4', 'B4'] };
const SONG = {
  lobby: { bpm: 112, lead: 'recorder', drum: 'soft', chords: 'C Am F G C Am G C'.split(' '), per: 8, mel: seq('E5:2 G5:2 A5 G5 E5:2 | A4:2 C5 D5 E5:4 | F5:2 A5:2 G5 F5 E5 D5 | D5:3 E5 D5:4 | E5:2 G5:2 A5 G5 E5:2 | C6:2 A5 G5 E5:4 | F5 E5 D5 F5 B4:2 D5:2 | C5:6 -:2') },
  play: { bpm: 148, lead: 'brass', drum: 'march', chords: 'C G C C G G C G C G C C G G C C F C G C F C G C'.split(' '), per: 4, mel: seq('C5:4 | D5 F5 E5 D5 | G5:2 G5:2 | G5 A5 E5 F5 | D5:2 D5:2 | D5 F5 E5 D5 | C5 C6 B5 A5 | G5 F5 E5 D5 | C5:4 | D5 F5 E5 D5 | G5:2 G5:2 | G5 A5 E5 F5 | D5:2 D5:2 | D5 F5 E5 D5 | C5 G5 D5 E5 | C5:2 C5:2 | A5 A5 C6 A5 | G5:2 E5:2 | F5 E5 D5 F5 | E5:2 C5:2 | A5 A5 C6 A5 | G5 E5 G5 C6 | B5 A5 G5 F5 | E5:2 G5:2') },
  // 原創的歐式迪斯可（歌唱大賽用）：每分鐘 120 拍，一拍 0.5 秒，方便遊戲對拍。十六小節一輪，第二輪起整首升一個全音（lift）——歌唱比賽最後一段一定要升 key
  disco: { bpm: 120, lead: 'brass', drum: 'disco', lift: 2, chords: 'Am F C G Am F C G C G Am F C G Am F'.split(' '), per: 8, mel: seq('A4:2 C5:2 E5:2 C5:2 | A4:2 C5:2 F5:3 E5 | E5:2 G5:2 E5:2 C5:2 | D5:3 B4 D5:2 -:2 | A4:2 C5:2 E5:2 A5:2 | A5:3 G5 F5:2 A5:2 | G5:2 E5:2 C5:2 E5:2 | D5:4 G5:2 -:2 | C6:3 G5 E5:2 G5:2 | B5:3 G5 D5:2 G5:2 | A5:3 E5 C5:2 E5:2 | F5:2 A5:2 C6:2 A5:2 | C6:3 G5 E5:2 G5:2 | D6:3 B5 G5:2 B5:2 | C6:2 B5:2 A5:2 E5:2 | F5:2 G5:2 A5:2 B5:2') },
  final: { bpm: 124, lead: 'brass', drum: 'march', chords: 'C F C G C F G C'.split(' '), per: 8, mel: seq('G4 C5 E5 G5:3 E5 G5 | A5:3 F5 A5 C6:3 | G5:3 E5 C5 E5 G5:2 | D5:3 E5 D5:2 G4:2 | G4 C5 E5 G5:3 E5 G5 | A5:3 B5 C6:2 A5:2 | B5 A5 G5 F5 D5:2 B4:2 | C5:3 G4 C5:4') },
};
const VOL = 2.1; // 總音量，後面有限幅器擋著不會破
export class Sfx {
  constructor() { this.ac = null; this.mute = false; this.song = null; this.want = null; this.heat = 0; }
  unlock() {
    try {
      if (!this.ac) { const C = globalThis.AudioContext || globalThis.webkitAudioContext; if (!C) return; const ac = (this.ac = new C()), cp = ac.createDynamicsCompressor(); cp.threshold.value = -9; cp.ratio.value = 12; cp.attack.value = 0.002; cp.release.value = 0.12; cp.connect(ac.destination); this.out = ac.createGain(); this.out.gain.value = VOL; this.out.connect(cp); this.mus = ac.createGain(); this.mus.gain.value = 0.3; this.mus.connect(this.out); const n = ac.sampleRate * 2, b = (this.nb = ac.createBuffer(1, n, ac.sampleRate)), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
        const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = (this.cg = ac.createGain()); s.buffer = b; s.loop = true; f.type = 'bandpass'; f.frequency.value = 900; f.Q.value = 0.5; g.gain.value = 0; s.connect(f).connect(g).connect(this.out); s.start(); this.cf = f; setInterval(() => this.tick(), 60); if (this.want) this.music(this.want); }
      if (this.ac.state !== 'running') this.ac.resume?.(); globalThis.speechSynthesis?.getVoices();
    } catch (e) { /* 沒聲音也能玩 */ }
  }
  toggle() { this.mute = !this.mute; if (this.out) this.out.gain.setTargetAtTime(this.mute ? 0 : VOL, this.ac.currentTime, 0.05); return this.mute; }
  crowd(v) { if (this.cg) { const t = this.ac.currentTime; this.cg.gain.setTargetAtTime(0.012 + v * v * 0.1, t, 0.25); this.cf.frequency.setTargetAtTime(650 + v * 900, t, 0.3); } }
  tone(f, d, o = {}) { const ac = this.ac; if (!ac || this.mute) return; const t = o.when ?? ac.currentTime + (o.at || 0), s = ac.createOscillator(), g = ac.createGain(); s.type = o.type || 'triangle'; s.frequency.setValueAtTime(f, t); if (o.to) s.frequency.exponentialRampToValueAtTime(o.to, t + d); if (o.det) s.detune.value = o.det; const v = o.v ?? 0.14, a = o.a ?? 0.008; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); if (o.sus) g.gain.setValueAtTime(v * o.sus, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d); let n = s; if (o.lp) { const f2 = ac.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.setValueAtTime(o.lp, t); if (o.lp2) f2.frequency.exponentialRampToValueAtTime(o.lp2, t + d); n.connect(f2); n = f2; } n.connect(g).connect(o.bus || this.out); s.start(t); s.stop(t + d + 0.03); }
  noise(d, o = {}) { const ac = this.ac; if (!ac || this.mute) return; const t = o.when ?? ac.currentTime + (o.at || 0), s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.nb; f.type = o.ft || 'bandpass'; f.frequency.setValueAtTime(o.f || 1200, t); if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + d); f.Q.value = o.q || 0.8; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v ?? 0.2, t + (o.a ?? 0.006)); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(o.bus || this.out); s.start(t, Math.random() * 1.2, d + 0.05); }
  whistle(d = 0.5, at = 0) { for (const f of [2280, 2410]) this.tone(f, d, { type: 'sine', v: 0.1, at, sus: 1 }); for (let i = 0; i < d * 22; i++) this.noise(0.035, { f: 2500, q: 6, v: 0.13, at: at + i / 22 }); }
  play(n) {
    const T = (...a) => this.tone(...a), Z = (...a) => this.noise(...a);
    switch (n) {
      case 'flip': Z(0.05, { f: 2600, q: 0.7, v: 0.384 }); Z(0.04, { f: 900, v: 0.384, at: 0.045 }); break;
      case 'drum': T(150, 0.24, { type: 'sine', to: 70, v: 0.63 }); Z(0.05, { f: 700, v: 0.15 }); break;
      case 'kill': T(120, 0.5, { type: 'sine', to: 46, v: 0.6 }); Z(0.12, { f: 420, v: 0.3 }); Z(0.55, { f: 750, to: 1300, q: 0.9, v: 0.26, a: 0.05 }); T(196, 0.34, { type: 'sawtooth', to: 165, v: 0.07, lp: 1100 }); break;
      case 'gun': Z(0.5, { f: 1500, to: 220, q: 0.4, v: 0.91 }); T(110, 0.2, { type: 'square', to: 40, v: 0.39 }); break;
      case 'whistle': this.whistle(0.6); break; case 'red': this.whistle(0.28); this.whistle(0.4, 0.34); break;
      case 'beep': T(880, 0.12, { v: 0.12 }); T(1175, 0.16, { v: 0.12, at: 0.09 }); break;
      case 'ready': T(440, 0.3, { type: 'square', v: 0.154, lp: 2000 }); T(440, 0.3, { v: 0.308 }); break;
      case 'pop': T(520, 0.1, { to: 960, v: 0.44 }); Z(0.04, { f: 3000, v: 0.132 }); break; case 'soft': Z(0.09, { f: 320, v: 0.48 }); break; case 'tick': T(1320, 0.05, { v: 0.312 }); Z(0.03, { f: 4200, v: 0.182 }); break; case 'move': T(700, 0.05, { v: 0.216 }); break;
      case 'thud': T(130, 0.28, { type: 'sine', to: 48, v: 0.75 }); Z(0.18, { f: 260, v: 0.45 }); break; case 'boost': Z(0.5, { f: 500, to: 3600, q: 1.2, v: 0.48, a: 0.1 }); T(330, 0.35, { to: 990, v: 0.288 }); break;
      case 'good': T(784, 0.1); T(1175, 0.2, { at: 0.08 }); break; case 'bad': T(300, 0.2, { type: 'sawtooth', to: 140, v: 0.338, lp: 1400 }); break; case 'join': T(523, 0.1); T(784, 0.12, { at: 0.08 }); T(1047, 0.2, { at: 0.16 }); break;
      case 'boom': Z(0.9, { f: 240, to: 70, q: 0.4, v: 0.88 }); Z(1.1, { f: 5200, q: 0.5, v: 0.11, at: 0.12, a: 0.2 }); break;
      case 'win': [[523, 0], [523, 0.13], [523, 0.26], [659, 0.39], [784, 0.62], [659, 0.78], [784, 0.94]].forEach(([f, at], i) => { for (const k of [1, 1.26]) T(f * k, i === 6 ? 0.7 : 0.16, { type: 'sawtooth', v: 0.07, at, lp: 2600, sus: 0.8 }); }); Z(1.6, { f: 1500, q: 0.5, v: 0.16, at: 0.15, a: 0.3 }); break;
      case 'crack': Z(0.07, { f: 2600, q: 0.9, v: 0.75 }); T(620, 0.12, { type: 'square', to: 190, v: 0.3, lp: 2400 }); break; // 球棒打到球
      case 'whoosh': Z(0.2, { f: 700, to: 2600, q: 1.4, v: 0.22, a: 0.05 }); break;
      case 'splash': Z(0.34, { f: 3400, to: 600, q: 0.6, v: 0.5 }); Z(0.2, { f: 900, q: 1.5, v: 0.2, at: 0.05 }); break;
      case 'ding': T(1568, 0.3, { type: 'sine', v: 0.3 }); T(2093, 0.4, { type: 'sine', v: 0.26, at: 0.07 }); break;
      // 競技場（搖桿遊戲）用的：跳、甩尾、碰撞、引擎加速、過一圈、掉下去、丟、接、撿到道具、喇叭、彈一下
      case 'jump': T(360, 0.16, { to: 780, v: 0.3 }); break; case 'skid': Z(0.3, { f: 2300, to: 1500, q: 6, v: 0.2, a: 0.03 }); break; case 'bump': T(190, 0.1, { type: 'sine', to: 90, v: 0.55 }); Z(0.05, { f: 900, v: 0.26 }); break;
      case 'rev': T(105, 0.5, { type: 'sawtooth', to: 340, v: 0.2, lp: 1500, a: 0.04 }); Z(0.4, { f: 400, to: 1800, q: 1.2, v: 0.14, a: 0.08 }); break; case 'lap': T(1047, 0.12, { v: 0.2 }); T(1319, 0.12, { v: 0.2, at: 0.1 }); T(1568, 0.32, { v: 0.22, at: 0.2 }); break;
      case 'fall': T(880, 0.42, { type: 'sine', to: 170, v: 0.3 }); break; case 'throw': Z(0.16, { f: 520, to: 2500, q: 1.6, v: 0.3, a: 0.03 }); break; case 'catch': Z(0.06, { f: 1400, q: 1.2, v: 0.5 }); T(300, 0.08, { type: 'sine', to: 200, v: 0.3 }); break;
      case 'item': T(660, 0.08, { type: 'square', v: 0.13, lp: 3000 }); T(990, 0.08, { type: 'square', v: 0.13, lp: 3000, at: 0.07 }); T(1320, 0.16, { type: 'square', v: 0.13, lp: 3000, at: 0.14 }); break;
      case 'horn': for (const f of [392, 494]) T(f, 0.5, { type: 'sawtooth', v: 0.13, lp: 1900, sus: 0.9, a: 0.02 }); break; case 'boing': T(240, 0.22, { type: 'sine', to: 520, v: 0.34 }); T(480, 0.2, { type: 'sine', to: 1040, v: 0.1 }); break;
      // 美式場用的：牛叫、蜂鳴器（時間到）、空心入網、鐘、奶油派砸臉、車撞車、噴漆
      case 'moo': T(150, 0.75, { type: 'sawtooth', to: 104, v: 0.3, lp: 620, a: 0.08, sus: 0.85 }); T(226, 0.6, { type: 'sawtooth', to: 158, v: 0.12, lp: 900, a: 0.1, at: 0.04 }); break;
      case 'buzzer': for (const f of [233, 247, 466]) T(f, 0.8, { type: 'square', v: 0.11, lp: 2400, sus: 0.95, a: 0.01 }); break;
      case 'swish': Z(0.22, { f: 5200, to: 1700, q: 1.1, v: 0.34, a: 0.01 }); Z(0.1, { f: 2400, q: 2, v: 0.16, at: 0.1 }); break;
      case 'bell': for (const [f, v] of [[523, 0.3], [1046, 0.16], [1571, 0.1], [2090, 0.05]]) T(f, 1.6, { type: 'sine', v }); Z(0.03, { f: 2200, v: 0.2 }); break;
      case 'splat': Z(0.16, { f: 700, to: 240, q: 0.7, v: 0.7 }); T(210, 0.12, { type: 'sine', to: 90, v: 0.4 }); Z(0.1, { f: 2600, q: 1, v: 0.16, at: 0.03 }); break;
      case 'crash': Z(0.28, { f: 1900, to: 500, q: 0.6, v: 0.6 }); T(95, 0.3, { type: 'sine', to: 45, v: 0.6 }); Z(0.12, { f: 4200, q: 2.5, v: 0.2, at: 0.05 }); break;
      case 'spray': Z(0.3, { f: 4800, to: 3400, q: 0.8, v: 0.18, a: 0.04 }); break;
      case 'pico': T(1250, 0.07, { type: 'square', to: 2300, v: 0.2, lp: 5200, a: 0.004 }); T(2100, 0.11, { type: 'sine', to: 980, v: 0.3, at: 0.055 }); Z(0.03, { f: 3400, q: 2, v: 0.12 }); break; /* 玩具槌子「嗶啾」 */
      case 'clang': for (const [f, v] of [[790, 0.32], [1187, 0.2], [1846, 0.15], [2731, 0.09], [3640, 0.05]]) T(f, 0.55, { type: 'sine', v }); Z(0.025, { f: 3000, q: 1.5, v: 0.34 }); break; /* 敲在頭盔、臉盆上「鏘」 */
      case 'taiko': T(128, 0.42, { type: 'sine', to: 58, v: 0.9, a: 0.004 }); T(250, 0.09, { type: 'triangle', to: 120, v: 0.3 }); Z(0.07, { f: 420, q: 0.8, v: 0.4 }); break; /* 大太鼓「咚」 */
      case 'clack': Z(0.045, { f: 2500, q: 1.4, v: 1.0, a: 0.002 }); T(1680, 0.08, { type: 'triangle', v: 0.55, a: 0.002 }); T(840, 0.07, { type: 'sine', v: 0.4, a: 0.002 }); break; /* 拍子木、鼓邊「喀」 */
      case 'pyu': T(620, 0.85, { type: 'sine', to: 2500, v: 0.11, a: 0.06, sus: 0.9 }); Z(0.85, { f: 2600, to: 5200, q: 2.2, v: 0.05, a: 0.05 }); break; /* 煙火升空「咻——」 */
      case 'hanabi': T(86, 0.55, { type: 'sine', to: 38, v: 0.75, a: 0.004 }); Z(0.5, { f: 950, to: 210, q: 0.5, v: 0.5 }); for (let i = 0; i < 16; i++) Z(0.028, { f: 2800 + Math.random() * 3600, q: 2.4, v: 0.09 + Math.random() * 0.07, at: 0.14 + Math.random() * 0.75 }); break; /* 煙火炸開「碰」再劈哩啪啦 */
      case 'rip': for (let i = 0; i < 7; i++) Z(0.034, { f: 2100 + i * 330, q: 1.6, v: 0.3, at: i * 0.024 }); Z(0.2, { f: 3000, to: 1300, q: 0.7, v: 0.2, a: 0.004 }); break; /* 紙破掉「嘶啦」 */
      case 'chime': T(2093, 1.3, { type: 'sine', v: 0.13, a: 0.003 }); T(2794, 1.0, { type: 'sine', v: 0.07, at: 0.02, a: 0.003 }); T(3520, 0.7, { type: 'sine', v: 0.04, at: 0.05, a: 0.003 }); break; /* 風鈴「叮鈴」 */
      case 'kick': T(150, 0.14, { type: 'sine', to: 55, v: 0.8, a: 0.003 }); Z(0.03, { f: 1800, q: 0.8, v: 0.3 }); break; /* 踢球「砰」 */
      case 'cowbell': for (const f of [540, 806]) T(f, 0.32, { type: 'square', v: 0.16, lp: 2600, a: 0.002 }); Z(0.02, { f: 2400, q: 2, v: 0.12 }); break; /* 牛鈴「叩」（滑雪場邊觀眾搖的那種） */
      case 'baa': [0, 0.11, 0.22, 0.33].forEach((at, i) => T(500 - i * 14, 0.1, { type: 'sawtooth', v: 0.2, lp: 1500, a: 0.012, at })); break; /* 羊叫「咩～」 */
      case 'bark': for (const at of [0, 0.17]) { T(310, 0.09, { type: 'square', to: 170, v: 0.22, lp: 1400, a: 0.004, at }); Z(0.06, { f: 900, q: 0.7, v: 0.22, at }); } break; /* 狗叫「汪汪」 */
      case 'oink': for (const at of [0, 0.16]) { T(180, 0.12, { type: 'sawtooth', to: 260, v: 0.3, lp: 700, a: 0.01, at }); Z(0.1, { f: 500, q: 2.2, v: 0.3, at }); } break; /* 豬叫「齁齁」 */
      case 'fanfare': [[392, 0, 0.11], [523, 0.12, 0.11], [659, 0.24, 0.11], [784, 0.36, 0.5]].forEach(([f, at, d]) => { for (const x of [-6, 6]) T(f, d, { type: 'sawtooth', v: 0.13, lp: 3000, det: x, a: 0.012, sus: 0.8, at }); }); break; /* 號角「答答答答～」 */
      case 'ting': T(2637, 0.4, { type: 'sine', v: 0.22, a: 0.002 }); T(3951, 0.25, { type: 'sine', v: 0.1, a: 0.002 }); Z(0.012, { f: 5200, q: 2, v: 0.2 }); break; /* 劍尖相碰「叮」 */
      case 'laser': T(1900, 0.16, { type: 'square', to: 420, v: 0.16, lp: 4200, a: 0.003 }); T(950, 0.16, { type: 'sine', to: 210, v: 0.18 }); break; /* 雷射槍「咻」 */
      case 'crumble': Z(0.7, { f: 300, to: 110, q: 0.5, v: 0.75, a: 0.02 }); T(70, 0.5, { type: 'sine', to: 38, v: 0.5 }); [0.1, 0.22, 0.37, 0.5].forEach(at => Z(0.06, { f: 800 + at * 900, q: 1.2, v: 0.25, at })); break; /* 石牆垮下來 */
      case 'twang': T(190, 0.5, { type: 'triangle', to: 150, v: 0.4, a: 0.003 }); T(380, 0.35, { type: 'sine', to: 300, v: 0.15, a: 0.003 }); T(96, 0.3, { type: 'sine', v: 0.25 }); break; /* 竿子、投石機彈出去「登～」 */
      case 'drumroll': for (let i = 0; i < 16; i++) Z(0.035, { f: 1700, q: 0.7, v: 0.05 + i * 0.006, at: i * 0.05 }); Z(0.12, { f: 1900, q: 0.6, v: 0.17, at: 0.82 }); T(160, 0.2, { type: 'sine', to: 60, v: 0.22, at: 0.82 }); break; /* 小鼓滾奏，最後一下（約 0.9 秒） */
      case 'accord': for (const f of [262, 330, 392, 523]) for (const x of [-9, 9]) T(f, 0.45, { type: 'sawtooth', v: 0.05, lp: 2400, det: x, a: 0.05, sus: 0.9 }); break; /* 手風琴一個和弦 */
      case 'snow': Z(0.16, { f: 2600, to: 1200, q: 0.6, v: 0.3, a: 0.02 }); Z(0.08, { f: 700, q: 0.8, v: 0.15, at: 0.03 }); break; /* 雪「沙」 */
      case 'cheer': Z(0.5, { f: 1100, to: 1700, q: 0.5, v: 0.4, a: 0.06 }); for (const f of [330, 415, 494]) T(f, 0.4, { type: 'sawtooth', v: 0.04, lp: 1800, a: 0.06, sus: 0.8 }); break; /* 一大群人「喔～」 */
      case 'clap': for (let i = 0; i < 26; i++) Z(0.03, { f: 1400 + Math.random() * 1600, q: 1.2, v: 0.1 + Math.random() * 0.06, at: Math.random() * 1.5 }); break;
    }
  }
  // 搶椅子用：true 暫停音樂、false 接著放、'dip' 假裝要停（頓一下）
  hold(s) { const ac = this.ac; if (!ac) return; const t = ac.currentTime, g = this.mus.gain, v = this.mv ?? 0.24; g.cancelScheduledValues(t); if (s === 'dip') { if (this.hd == null) { g.setTargetAtTime(v * 0.1, t, 0.03); g.setTargetAtTime(v, t + 0.32, 0.05); } return; } if (s && this.hd == null) { this.hd = t; g.setTargetAtTime(0.0001, t, 0.02); } else if (!s && this.hd != null) { if (this.song) this.song.t0 += t - this.hd; this.hd = null; g.setTargetAtTime(v, t, 0.03); } }
  // 用瀏覽器內建的語音念出來（有中文語音才念；沒有就算了，畫面上本來就有字）
  say(text) { try { const S = globalThis.speechSynthesis; if (!S || this.mute || !globalThis.SpeechSynthesisUtterance) return; const vs = S.getVoices(), v = vs.find(x => /zh[-_]TW/i.test(x.lang)) || vs.find(x => /^zh/i.test(x.lang)); if (!v) return; const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 1.25; u.pitch = 1.15; S.cancel(); S.speak(u); } catch (e) { /* 沒有語音也能玩 */ } }
  music(name, vol = 0.3) { this.want = name; this.mv = vol; this.hd = null; if (!this.ac) return; if (name === this.song?.name) { this.mus.gain.setTargetAtTime(vol, this.ac.currentTime, 0.2); return; } if (!name) { this.song = null; this.mus.gain.setTargetAtTime(0.0001, this.ac.currentTime, 0.15); return; } const s = SONG[name], len = s.mel.reduce((a, m) => a + m[1], 0); let p = 0; const ev = []; for (const [n, d] of s.mel) { if (n) ev.push([p, 'L', n, d]); p += d; } s.chords.forEach((c, i) => { const [b, x, y] = CH[c]; if (s.drum === 'disco') { for (let k = 0; k < s.per; k++) { const at = i * s.per + k; ev.push([at, k % 2 ? 'b' : 'B', b]); if (k % 2 === 0) ev.push([at, 'D']); else ev.push([at, 'H'], [at, 'K', x, y]); if (k % 4 === 2) ev.push([at, 'S']); } return; } for (let k = 0; k < s.per; k += 2) { const at = i * s.per + k; if (k % 4 === 0) ev.push([at, 'B', b]); else ev.push([at, 'K', x, y]); if (s.drum === 'march') { ev.push([at, k % 4 ? 'S' : 'D']); ev.push([at + 1, 'H']); if (i % 4 === 3 && k === s.per - 2) ev.push([at + 0.5, 'S'], [at + 1.5, 'S']); } else { if (k % 4 === 0) ev.push([at, 'd']); ev.push([at + 1, 'H']); } } }); ev.sort((a, b) => a[0] - b[0]); this.song = { name, s, len, ev, i: 0, loop: 0, t0: this.ac.currentTime + 0.12, sp: 1 }; this.mus.gain.setTargetAtTime(vol, this.ac.currentTime, 0.12); }
  tempo(k) { const q = this.song; if (!q || !this.ac || q.sp === k) return; const e = 30 / q.s.bpm, now = this.ac.currentTime, pos = (now - q.t0) / (e / q.sp); q.sp = k; q.t0 = now - pos * (e / k); }
  tick() {
    const q = this.song, ac = this.ac; if (!q || this.mute || this.hd != null || ac.state !== 'running') return; const e = 30 / q.s.bpm / q.sp; let guard = 0; if (!q.sync && ac.currentTime - (q.t0 + (q.loop * q.len + (q.ev[q.i]?.[0] || 0)) * e) > 1) { q.t0 = ac.currentTime + 0.1; q.i = 0; q.loop = 0; } // 分頁切走再回來，從頭接
    while (guard++ < 60) { const v = q.ev[q.i], when = q.t0 + (q.loop * q.len + v[0]) * e; if (when > ac.currentTime + 0.22) break; this.note(v, when, e, q.s.lead, q.loop && q.s.lift ? 2 ** (q.s.lift / 12) : 1); if (++q.i >= q.ev.length) { q.i = 0; q.loop++; } }
  }
  // 讓音樂跟著比賽的時間走（跟拍的項目用）：t 是比賽開始後幾秒。差太多（掉格、分頁切走）就直接跳到對的位置
  sync(t) {
    const q = this.song, ac = this.ac; if (!q || !ac || this.hd != null) return; const e = 30 / q.s.bpm / q.sp, t0 = ac.currentTime - (t - 0.12); if (!q.sync || Math.abs(t0 - q.t0) >= 0.07) q.t0 = t0; q.sync = true; // 第一次直接對齊，之後差超過 0.07 秒才動（不然會一直抖）
    const pos = (ac.currentTime - 0.03 - q.t0) / e, cur = q.loop * q.len + (q.ev[q.i]?.[0] ?? 0); if (cur >= pos && cur - pos < 0.6 / e) return; // 下一個要放的音還沒過、也沒有跑太前面，就不用動
    q.loop = Math.max(0, Math.floor(pos / q.len)); const r = pos - q.loop * q.len; q.i = q.ev.findIndex(v => v[0] >= r); if (q.i < 0) { q.i = 0; q.loop++; } // 掉格或對過時間之後：跳到現在該放的那個音，過去的不補放
  }
  note(v, w, e, lead, up = 1) { this.note2(v, w, e, lead, up === 1 ? hz : s => hz(s) * up); } // up：整首升幾倍頻率（升 key 用）
  note2([, k, a, b], w, e, lead, hz) {
    const o = { when: w, bus: this.mus }; if (k === 'L') { const f = hz(a), d = Math.max(0.09, b * e * 0.92); if (lead === 'recorder') { this.tone(f, d, { ...o, type: 'sine', v: 0.22, a: 0.03, sus: 0.85, det: Math.sin(w * 3) * 9 }); this.tone(f * 2, d, { ...o, type: 'sine', v: 0.06, a: 0.03 }); this.noise(d * 0.6, { ...o, f: f * 2, q: 3, v: 0.03, a: 0.02 }); } else { for (const x of [-7, 6]) this.tone(f, d, { ...o, type: 'sawtooth', v: 0.15, a: 0.012, lp: 3200, lp2: 1100, det: x, sus: 0.7 }); this.tone(f / 2, d, { ...o, type: 'square', v: 0.045, lp: 1400 }); } }
    else if (k === 'B') this.tone(hz(a), e * 1.5, { ...o, type: 'triangle', v: 0.42 }); else if (k === 'b') this.tone(hz(a) * 2, e * 0.8, { ...o, type: 'triangle', v: 0.3 }); else if (k === 'K') for (const n of [a, b]) this.tone(hz(n), e * 0.8, { ...o, type: lead === 'recorder' ? 'triangle' : 'square', v: lead === 'recorder' ? 0.16 : 0.055, lp: 2200 });
    else if (k === 'D' || k === 'd') this.tone(120, 0.14, { ...o, type: 'sine', to: 48, v: k === 'D' ? 0.5 : 0.28 }); else if (k === 'S') this.noise(0.11, { ...o, f: 1900, q: 0.6, v: 0.24 }); else this.noise(0.035, { ...o, f: 7600, q: 1, v: 0.06 });
  }
}
