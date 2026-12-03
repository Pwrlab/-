/*
 * 电脑对手：用蒙特卡洛模拟估算胜率，再结合底池赔率决定操作。
 * 只使用自己能看到的信息（自己的底牌 + 双方明牌）。
 */
(function (root) {
  'use strict';

  const isNode = typeof module !== 'undefined' && module.exports;
  const Cards = isNode ? require('./cards.js') : root.Cards;

  function estimateWinRate(game, index, iterations, rng) {
    const random = rng || Math.random;
    const me = game.players[index];
    const opp = game.players[1 - index];
    const known = new Set([me.hole.id, ...me.up.map((c) => c.id), ...opp.up.map((c) => c.id)]);
    const unseen = Cards.createDeck().filter((c) => !known.has(c.id));
    const myMissing = 5 - (1 + me.up.length);
    const oppMissing = 5 - (1 + opp.up.length);
    const n = iterations || 400;
    let wins = 0;

    for (let k = 0; k < n; k++) {
      const pool = Cards.shuffle(unseen, random);
      let cursor = 0;
      const oppHand = [pool[cursor++], ...opp.up];
      for (let j = 0; j < oppMissing; j++) oppHand.push(pool[cursor++]);
      const myHand = [me.hole, ...me.up];
      for (let j = 0; j < myMissing; j++) myHand.push(pool[cursor++]);
      if (Cards.compareHands(myHand, oppHand) > 0) wins++;
    }
    return wins / n;
  }

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function roundTo(v, step) {
    return Math.round(v / step) * step;
  }

  /** 返回 { type, amount?, winRate } */
  function decide(game, index, rng) {
    const random = rng || Math.random;
    const legal = game.legalActions();
    const winRate = estimateWinRate(game, index, 500, random);
    const pot = game.pot;
    const street = game.street;
    const step = game.ante || 10;
    const canRaiseMore = game.raisesThisRound < 2;
    const sizedBet = (range, fraction) =>
      clamp(roundTo(range.min + (pot * fraction), step), range.min, range.max);

    if (legal.toCall === 0) {
      if (legal.showhand && street === 5 && winRate > 0.92) {
        return { type: 'showhand', winRate };
      }
      if (legal.bet && winRate > 0.62) {
        const fraction = winRate > 0.8 ? 0.9 : 0.5;
        return { type: 'bet', amount: sizedBet(legal.bet, fraction), winRate };
      }
      if (legal.bet && random() < 0.12) {
        return { type: 'bet', amount: legal.bet.min, winRate };
      }
      return { type: 'check', winRate };
    }

    const potOdds = legal.toCall / (pot + legal.toCall);
    if (winRate > 0.9 && street >= 4 && legal.showhand > legal.toCall && canRaiseMore) {
      return { type: 'showhand', winRate };
    }
    if (legal.raise && canRaiseMore && winRate > 0.75) {
      return { type: 'raise', amount: sizedBet(legal.raise, 0.7), winRate };
    }
    // 面对梭哈：底池赔率之外再保守一点
    const facingAllIn = legal.toCall === legal.maxPut && legal.toCall >= game.players[index].chips;
    const margin = facingAllIn ? 0.08 : street === 5 ? 0.02 : -0.04;
    if (winRate >= potOdds + margin) {
      return { type: 'call', winRate };
    }
    if (!facingAllIn && legal.toCall <= step * 2 && random() < 0.25) {
      return { type: 'call', winRate };
    }
    return { type: 'fold', winRate };
  }

  const api = { estimateWinRate, decide };
  if (isNode) module.exports = api;
  else root.AI = api;
})(typeof window !== 'undefined' ? window : globalThis);
