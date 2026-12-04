'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Cards = require('../js/cards.js');
const { ShowHandGame, PHASE } = require('../js/game.js');
const AI = require('../js/ai.js');

const hand = (s) => s.split(' ').map(Cards.parseCard);
const cmp = (a, b) => Cards.compareHands(hand(a), hand(b));

function seededRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

test('牌组为 28 张且不重复', () => {
  const deck = Cards.createDeck();
  assert.equal(deck.length, 28);
  assert.equal(new Set(deck.map((c) => c.id)).size, 28);
});

test('牌型识别', () => {
  const cases = {
    'Ks Qs Js 10s 9s': '同花顺',
    'As Ah Ac Ad 8s': '四条',
    'As Js 9s 8s Ks': '同花',
    'Ks Kh Kc 9d 9s': '葫芦',
    'As Kh Qc Jd 10s': '顺子',
    'Ah 8s 9c 10d Js': '顺子',
    'Qs Qh Qc 9d 8s': '三条',
    'Qs Qh 9c 9d 8s': '两对',
    'Qs Qh 10c 9d 8s': '一对',
    'As Qh 10c 9d 8s': '散牌',
  };
  for (const [cards, name] of Object.entries(cases)) {
    assert.equal(Cards.evaluate(hand(cards)).name, name, cards);
  }
});

test('牌型大小顺序：同花大于葫芦', () => {
  assert.equal(cmp('As Js 9s 8s Ks', 'Ks Kh Kc 9d 9s'), 1);
  assert.equal(cmp('Ks Kh Kc 9d 9s', 'As Kh Qc Jd 10s'), 1);
  assert.equal(cmp('8s 8h 8c 8d 9s', 'Ah Kh Qh Jh 9h'), 1);
  assert.equal(cmp('Kd Qd Jd 10d 9d', 'As Ah Ac Ad 8s'), 1);
});

test('A-8-9-10-J 是最小的顺子', () => {
  assert.equal(cmp('9s 10h Jc Qd Kd', 'Ah 8s 9c 10d Js'), 1);
  assert.equal(cmp('8h 9h 10c Jd Qs', 'Ah 8s 9c 10d Jh'), 1);
});

test('点数相同时比花色：黑桃 > 红桃 > 梅花 > 方块', () => {
  assert.equal(cmp('As Kh Qc 9d 8s', 'Ah Ks Qd 9c 8h'), 1);
  assert.equal(cmp('Kh Kd 9s 8c 10c', 'Kc Ks 9h 8d 10d'), -1);
  assert.equal(cmp('Kc Qh', 'Kd Qs'), 1);
});

test('同牌型比较点数与踢脚', () => {
  assert.equal(cmp('Qs Qh 10c 9d 8s', 'Js Jh Ac Kd 8h'), 1);
  assert.equal(cmp('Qs Qh As 9d 8s', 'Qc Qd Kh 9h 8h'), 1);
  assert.equal(cmp('Ks Kh 8c 8d 9s', 'Qs Qh Jc Jd As'), 1);
});

test('不完整的明牌也能比较大小', () => {
  assert.equal(cmp('8s 8h', 'As Kh'), 1);
  assert.equal(cmp('Ah Kh', 'As 9h'), 1);
  assert.equal(cmp('As 9h', 'Ah 9c'), 1);
  assert.equal(cmp('9s 9h 10c', '8s 8h Ac'), 1);
});

test('完整一局：过牌到比牌，筹码守恒', () => {
  const game = new ShowHandGame({ startingChips: 500, rng: seededRng(1) });
  game.startHand();
  assert.equal(game.pot, 20);
  assert.equal(game.players[0].up.length, 1);
  while (game.phase === PHASE.BETTING) game.act('check');
  assert.equal(game.phase, PHASE.HAND_OVER);
  assert.equal(game.result.reason, 'showdown');
  assert.equal(game.players[0].up.length, 4);
  assert.equal(game.players[0].chips + game.players[1].chips, 1000);
  assert.equal(game.players[game.result.winner].chips, 510);
});

test('事件顺序：底注 → 发牌 → 下注 → 收筹码 → 发牌', () => {
  const game = new ShowHandGame({ rng: seededRng(13) });
  const events = [];
  game.onChange((e) => events.push(e.type));
  game.startHand();
  game.act('bet', 20);
  game.act('call');
  assert.deepEqual(events, ['ante', 'deal', 'round', 'action', 'turn', 'action', 'collect', 'deal', 'round']);
});

test('明牌大的一方先说话', () => {
  for (let seed = 1; seed < 30; seed++) {
    const game = new ShowHandGame({ rng: seededRng(seed) });
    game.startHand();
    const expected = Cards.compareHands(game.players[0].up, game.players[1].up) > 0 ? 0 : 1;
    assert.equal(game.toAct, expected);
  }
});

test('下注、加注、跟注后进入下一轮', () => {
  const game = new ShowHandGame({ startingChips: 1000, rng: seededRng(7) });
  game.startHand();
  const first = game.toAct;
  game.act('bet', 50);
  assert.equal(game.toAct, 1 - first);
  const legal = game.legalActions();
  assert.equal(legal.toCall, 50);
  game.act('raise', 150);
  assert.equal(game.toAct, first);
  assert.equal(game.legalActions().toCall, 100);
  game.act('call');
  assert.equal(game.pot, 20 + 150 + 150);
  assert.equal(game.street, 3);
  assert.equal(game.players[0].bet, 0);
});

test('弃牌时对手赢得底池', () => {
  const game = new ShowHandGame({ startingChips: 300, rng: seededRng(3) });
  game.startHand();
  const first = game.toAct;
  game.act('bet', 40);
  game.act('fold');
  assert.equal(game.result.winner, first);
  assert.equal(game.result.reason, 'fold');
  assert.equal(game.players[first].chips, 300 + 10 + 0);
  assert.equal(game.players[1 - first].chips, 290);
});

test('梭哈被跟后自动发完并比牌；梭哈额以较少的筹码为上限', () => {
  const game = new ShowHandGame({ startingChips: 1000, rng: seededRng(11) });
  game.players[1].chips = 300;
  game.startHand();
  const legal = game.legalActions();
  assert.equal(legal.showhand, 290);
  game.act('showhand');
  game.act('call');
  assert.ok(game.phase === PHASE.HAND_OVER || game.phase === PHASE.MATCH_OVER);
  assert.equal(game.players[0].up.length, 4);
  assert.equal(game.players[0].chips + game.players[1].chips, 1300);
});

test('一方输光筹码时整场结束', () => {
  const game = new ShowHandGame({ startingChips: 200, rng: seededRng(5) });
  game.startHand();
  game.act('showhand');
  game.act('showhand');
  assert.equal(game.phase, PHASE.MATCH_OVER);
  assert.equal(game.players[game.result.matchWinner].chips, 400);
});

test('非法操作会报错', () => {
  const game = new ShowHandGame({ rng: seededRng(9) });
  game.startHand();
  assert.throws(() => game.act('call'));
  assert.throws(() => game.act('bet', 5));
  game.act('bet', 20);
  assert.throws(() => game.act('check'));
});

test('胜率估算：明显的大牌胜率高', () => {
  const game = new ShowHandGame({ rng: seededRng(2) });
  game.startHand();
  game.players[0].hole = Cards.parseCard('As');
  game.players[0].up = hand('Ah Ac Ad');
  game.players[1].hole = Cards.parseCard('8s');
  game.players[1].up = hand('9h 10c Jd');
  const rate = AI.estimateWinRate(game, 0, 300, seededRng(4));
  assert.ok(rate > 0.95, 'rate=' + rate);
});

test('电脑对电脑打很多局，规则不出错且筹码守恒', () => {
  const rng = seededRng(42);
  for (let m = 0; m < 20; m++) {
    const game = new ShowHandGame({ startingChips: 300, rng, ai: [true, true] });
    let hands = 0;
    while (game.phase !== PHASE.MATCH_OVER && hands < 300) {
      game.startHand();
      hands++;
      let guard = 0;
      while (game.phase === PHASE.BETTING) {
        const d = AI.decide(game, game.toAct, rng);
        game.act(d.type, d.amount);
        assert.ok(++guard < 50, '下注轮没有结束');
      }
      assert.equal(game.players[0].chips + game.players[1].chips, 600);
      assert.ok(game.players.every((p) => p.chips >= 0));
    }
  }
});
