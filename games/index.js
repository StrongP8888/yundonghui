// 節目單。一場（上午場、下午場…）最多放 7 項，順序就是當天的賽程；大螢幕的節目單一場一頁。
// extra: true 的是加映場，不算進「全天比一輪」：競技場（手機橫拿當搖桿）、趣味場（手機直拿，揮或用手指拉）、美式場（美國人從小玩到大的題材，操作不限）、日式場（日本的祭典、運動會、過年和派對遊戲，操作不限）。
// 加新項目：在 games/ 放一個檔，這裡加一行 import、放進某一場的陣列，再跑一次 python3 tools/fonts.py 補字。做法看 docs/NEW_GAME.md
import tug from './tug.js';
import toss from './toss.js';
import roll from './roll.js';
import pump from './pump.js';
import statues from './statues.js';
import rope from './rope.js';
import relay from './relay.js';
import simon from './simon.js';
import stilts from './stilts.js';
import catch_ from './catch.js';
import homerun from './homerun.js';
import chairs from './chairs.js';
import dragon from './dragon.js';
import kart from './kart.js';
import dodge from './dodge.js';
import gauntlet from './gauntlet.js';
import soccer from './soccer.js';
import cavalry from './cavalry.js';
import bowling from './bowling.js';
import roach from './roach.js';
import golf from './golf.js';
import curling from './curling.js';
import football from './football.js';
import trucks from './trucks.js';
import paint from './paint.js';
import hoops from './hoops.js';
import rodeo from './rodeo.js';
import duel from './duel.js';
import borrow from './borrow.js';
import suika from './suika.js';
import janken from './janken.js';
import face from './face.js';
import goldfish from './goldfish.js';
import hanabi from './hanabi.js';
import penalty from './penalty.js';
import kicker from './kicker.js';
import skijump from './skijump.js';
import biathlon from './biathlon.js';
import darts from './darts.js';
import cycling from './cycling.js';
import cheese from './cheese.js';
import pole from './pole.js';
import carry from './carry.js';
import castell from './castell.js';
import conga from './conga.js';
import stage from './stage.js';
import truffle from './truffle.js';
import sheep from './sheep.js';
import waiter from './waiter.js';
import fence from './fence.js';
import siege from './siege.js';
import quiz from './quiz.js';

export const SESSIONS = [
  { name: '上午場', games: [tug, simon, toss, stilts, roll, catch_] },
  { name: '下午場', games: [pump, homerun, statues, chairs, rope, dragon, relay] },
  { name: '競技場', extra: true, mode: 'stick', note: '這一場手機橫著拿。左手搖桿，右手兩顆鍵', games: [kart, dodge, gauntlet, soccer, cavalry] },
  { name: '趣味場', extra: true, mode: 'pull', note: '這一場手機直著拿。有的用揮的，有的用手指拉', games: [bowling, roach, golf, curling] },
  { name: '美式場', extra: true, note: '美國姊妹校帶來的遊戲。每一款拿法不同，照手機上的圖拿', games: [football, trucks, paint, hoops, rodeo, duel] },
  { name: '日式場', extra: true, note: '日本姊妹校帶來的遊戲。每一款拿法不同，照手機上的圖拿', games: [borrow, suika, janken, face, goldfish, hanabi] },
  { name: '歐運場', extra: true, note: '歐洲姊妹校帶來的：電視上看的那些運動。照手機上的圖拿', games: [penalty, kicker, skijump, biathlon, darts, cycling] },
  { name: '慶典場', extra: true, note: '歐洲姊妹校帶來的：各地的怪節日。照手機上的圖拿', games: [cheese, pole, carry, castell, conga, stage] },
  { name: '小鎮場', extra: true, note: '歐洲姊妹校帶來的：小鎮上的一天。照手機上的圖拿', games: [truffle, sheep, waiter, fence, siege, quiz] },
];
export const GAMES = SESSIONS.flatMap(s => s.games);
