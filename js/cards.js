/*
 * 牌组与牌型判定（港式梭哈，28 张牌：8 ~ A）
 * 牌型大小：同花顺 > 四条 > 同花 > 葫芦 > 顺子 > 三条 > 两对 > 一对 > 散牌
 * 花色大小：黑桃 > 红桃 > 梅花 > 方块
 */
(function (root) {
  'use strict';

  const SUITS = [
    { key: 's', symbol: '♠', name: '黑桃', value: 4, color: 'black' },
    { key: 'h', symbol: '♥', name: '红桃', value: 3, color: 'red' },
    { key: 'c', symbol: '♣', name: '梅花', value: 2, color: 'black' },
    { key: 'd', symbol: '♦', name: '方块', value: 1, color: 'red' },
  ];

  const RANKS = [8, 9, 10, 11, 12, 13, 14];
  const RANK_LABELS = { 8: '8', 9: '9', 10: '10', 11: 'J', 12: 'Q', 13: 'K', 14: 'A' };

  // 短牌中同花比葫芦更难成，所以同花排在葫芦之上
  const CATEGORY = {
    HIGH_CARD: 0,
    PAIR: 1,
    TWO_PAIR: 2,
    TRIPS: 3,
    STRAIGHT: 4,
    FULL_HOUSE: 5,
    FLUSH: 6,
    FOUR: 7,
    STRAIGHT_FLUSH: 8,
  };

  const CATEGORY_NAMES = ['散牌', '一对', '两对', '三条', '顺子', '葫芦', '同花', '四条', '同花顺'];

  function makeCard(rank, suit) {
    return {
      id: RANK_LABELS[rank] + suit.key,
      rank,
      suit: suit.key,
      suitValue: suit.value,
      symbol: suit.symbol,
      color: suit.color,
      label: RANK_LABELS[rank],
    };
  }

  function createDeck() {
    const deck = [];
    for (const suit of SUITS) {
      for (const rank of RANKS) deck.push(makeCard(rank, suit));
    }
    return deck;
  }

  function shuffle(cards, rng) {
    const random = rng || Math.random;
    const a = cards.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      const t = a[i];
      a[i] = a[j];
      a[j] = t;
    }
    return a;
  }

  function cardName(card) {
    const suit = SUITS.find((s) => s.key === card.suit);
    return suit.name + card.label;
  }

  function parseCard(text) {
    const m = /^(8|9|10|J|Q|K|A)([shcd])$/.exec(text);
    if (!m) throw new Error('无法解析的牌: ' + text);
    const rank = Number(Object.keys(RANK_LABELS).find((k) => RANK_LABELS[k] === m[1]));
    return makeCard(rank, SUITS.find((s) => s.key === m[2]));
  }

  function straightTop(ranks) {
    const sorted = ranks.slice().sort((a, b) => a - b);
    if (new Set(sorted).size !== 5) return 0;
    if (sorted[4] - sorted[0] === 4) return sorted[4];
    // A 8 9 10 J：A 当作最小牌，算最小的顺子
    if (sorted.join(',') === '8,9,10,11,14') return 11;
    return 0;
  }

  /**
   * 评估 1~5 张牌。返回的 key 可按字典序直接比较，
   * 由于每张牌唯一，两手不同的牌永远不会完全相等。
   */
  function evaluate(cards) {
    if (!cards || cards.length === 0) {
      return { category: -1, name: '无', key: [-1] };
    }
    const counts = new Map();
    for (const c of cards) counts.set(c.rank, (counts.get(c.rank) || 0) + 1);
    const groups = Array.from(counts.entries())
      .map(([rank, count]) => ({ rank, count }))
      .sort((a, b) => b.count - a.count || b.rank - a.rank);

    const ranks = cards.map((c) => c.rank);
    const isFive = cards.length === 5;
    const flush = isFive && cards.every((c) => c.suit === cards[0].suit);
    const sTop = isFive ? straightTop(ranks) : 0;

    let category;
    let rankKey;
    let suitRank;

    if (flush && sTop) {
      category = CATEGORY.STRAIGHT_FLUSH;
      rankKey = [sTop];
      suitRank = sTop;
    } else if (groups[0].count === 4) {
      category = CATEGORY.FOUR;
      rankKey = groups.map((g) => g.rank);
      suitRank = groups[0].rank;
    } else if (flush) {
      category = CATEGORY.FLUSH;
      rankKey = ranks.slice().sort((a, b) => b - a);
      suitRank = rankKey[0];
    } else if (groups[0].count === 3 && groups[1] && groups[1].count === 2) {
      category = CATEGORY.FULL_HOUSE;
      rankKey = groups.map((g) => g.rank);
      suitRank = groups[0].rank;
    } else if (sTop) {
      category = CATEGORY.STRAIGHT;
      rankKey = [sTop];
      suitRank = sTop;
    } else if (groups[0].count === 3) {
      category = CATEGORY.TRIPS;
      rankKey = groups.map((g) => g.rank);
      suitRank = groups[0].rank;
    } else if (groups[0].count === 2 && groups[1] && groups[1].count === 2) {
      category = CATEGORY.TWO_PAIR;
      rankKey = groups.map((g) => g.rank);
      suitRank = groups[0].rank;
    } else if (groups[0].count === 2) {
      category = CATEGORY.PAIR;
      rankKey = groups.map((g) => g.rank);
      suitRank = groups[0].rank;
    } else {
      category = CATEGORY.HIGH_CARD;
      rankKey = groups.map((g) => g.rank);
      suitRank = groups[0].rank;
    }

    const suitKey = Math.max(...cards.filter((c) => c.rank === suitRank).map((c) => c.suitValue));

    return {
      category,
      name: CATEGORY_NAMES[category],
      key: [category, ...rankKey, suitKey],
    };
  }

  function compareKeys(a, b) {
    const n = Math.max(a.length, b.length);
    for (let i = 0; i < n; i++) {
      const x = a[i] === undefined ? -1 : a[i];
      const y = b[i] === undefined ? -1 : b[i];
      if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
  }

  function compareHands(cardsA, cardsB) {
    return compareKeys(evaluate(cardsA).key, evaluate(cardsB).key);
  }

  /** 牌型描述，例如「一对 K」「同花 ♠」 */
  function describe(cards) {
    const ev = evaluate(cards);
    if (ev.category < 0) return '无';
    const top = RANK_LABELS[ev.key[1]];
    switch (ev.category) {
      case CATEGORY.HIGH_CARD:
        return top + ' 大';
      case CATEGORY.PAIR:
        return '一对 ' + top;
      case CATEGORY.TWO_PAIR:
        return '两对 ' + top + ' / ' + RANK_LABELS[ev.key[2]];
      case CATEGORY.TRIPS:
        return '三条 ' + top;
      case CATEGORY.STRAIGHT:
        return '顺子（' + top + ' 大）';
      case CATEGORY.FULL_HOUSE:
        return '葫芦 ' + top + ' 带 ' + RANK_LABELS[ev.key[2]];
      case CATEGORY.FLUSH:
        return '同花（' + top + ' 大）';
      case CATEGORY.FOUR:
        return '四条 ' + top;
      case CATEGORY.STRAIGHT_FLUSH:
        return '同花顺（' + top + ' 大）';
      default:
        return ev.name;
    }
  }

  const api = {
    SUITS,
    RANKS,
    RANK_LABELS,
    CATEGORY,
    CATEGORY_NAMES,
    createDeck,
    shuffle,
    cardName,
    parseCard,
    evaluate,
    compareKeys,
    compareHands,
    describe,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Cards = api;
})(typeof window !== 'undefined' ? window : globalThis);
