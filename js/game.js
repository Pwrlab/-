/*
 * 梭哈对局状态机（两人）
 * 每局：下底注 → 发 1 张底牌 + 1 张明牌 → 下注 → 第三张 → 下注 → 第四张 → 下注 → 第五张 → 下注 → 比牌
 * 每轮由明牌较大的一方先说话。所有下注都以双方中较少的筹码为上限，因此不会产生边池。
 */
(function (root) {
  'use strict';

  const Cards = typeof module !== 'undefined' && module.exports ? require('./cards.js') : root.Cards;

  const PHASE = {
    BETTING: 'betting',
    HAND_OVER: 'handOver',
    MATCH_OVER: 'matchOver',
  };

  class ShowHandGame {
    constructor(options) {
      const opts = options || {};
      this.ante = opts.ante || 10;
      this.minBet = opts.minBet || this.ante * 2;
      this.rng = opts.rng || Math.random;
      const chips = opts.startingChips || 1000;
      const names = opts.names || ['玩家一', '玩家二'];
      const ai = opts.ai || [false, false];
      this.players = [0, 1].map((i) => ({
        index: i,
        name: names[i],
        isAI: !!ai[i],
        chips,
        hole: null,
        up: [],
        bet: 0,
        totalBet: 0,
        folded: false,
      }));
      this.handNumber = 0;
      this.pot = 0;
      this.deck = [];
      this.phase = PHASE.HAND_OVER;
      this.toAct = 0;
      this.acted = [false, false];
      this.raisesThisRound = 0;
      this.result = null;
      this.log = [];
      this.listeners = [];
    }

    onChange(fn) {
      this.listeners.push(fn);
    }

    emit(event) {
      for (const fn of this.listeners) fn(event, this);
    }

    addLog(text, type) {
      this.log.push({ text, type: type || 'info', hand: this.handNumber });
      if (this.log.length > 200) this.log.shift();
    }

    other(i) {
      return 1 - i;
    }

    cardsOf(i) {
      const p = this.players[i];
      return p.hole ? [p.hole, ...p.up] : p.up.slice();
    }

    get street() {
      return this.players[0].up.length + 1;
    }

    isAllIn() {
      return this.players.some((p) => p.chips === 0);
    }

    startHand() {
      if (this.phase === PHASE.MATCH_OVER) return;
      this.handNumber += 1;
      this.deck = Cards.shuffle(Cards.createDeck(), this.rng);
      this.pot = 0;
      this.result = null;
      for (const p of this.players) {
        p.hole = null;
        p.up = [];
        p.bet = 0;
        p.totalBet = 0;
        p.folded = false;
      }
      this.addLog('—— 第 ' + this.handNumber + ' 局 ——', 'hand');

      const ante = Math.min(this.ante, this.players[0].chips, this.players[1].chips);
      for (const p of this.players) {
        p.chips -= ante;
        p.totalBet += ante;
        this.pot += ante;
      }
      this.addLog('双方各下底注 ' + ante);
      this.emit({ type: 'ante', amount: ante });

      for (const p of this.players) p.hole = this.deck.pop();
      for (const p of this.players) p.up.push(this.deck.pop());
      this.emit({ type: 'deal' });
      this.startBettingRound();
    }

    leaderByUpCards() {
      return Cards.compareHands(this.players[0].up, this.players[1].up) >= 0 ? 0 : 1;
    }

    startBettingRound() {
      for (const p of this.players) p.bet = 0;
      this.acted = [false, false];
      this.raisesThisRound = 0;
      if (this.isAllIn()) {
        this.runOut();
        return;
      }
      this.phase = PHASE.BETTING;
      this.toAct = this.leaderByUpCards();
      const leader = this.players[this.toAct];
      this.addLog(leader.name + ' 明牌「' + Cards.describe(leader.up) + '」较大，先说话');
      this.emit({ type: 'round' });
    }

    /** 当前行动玩家的可选操作 */
    legalActions() {
      if (this.phase !== PHASE.BETTING) return null;
      const i = this.toAct;
      const p = this.players[i];
      const o = this.players[this.other(i)];
      const toCall = o.bet - p.bet;
      const maxPut = Math.min(p.chips, toCall + o.chips);
      const actions = { toCall, maxPut, fold: true };

      if (toCall === 0) {
        actions.check = true;
        if (maxPut > 0) {
          actions.bet = { min: Math.min(this.minBet, maxPut), max: maxPut };
          actions.showhand = maxPut;
        }
      } else {
        actions.call = toCall;
        const minRaiseTotal = toCall + Math.max(this.minBet, toCall);
        if (maxPut > toCall) {
          actions.raise = { min: Math.min(minRaiseTotal, maxPut), max: maxPut };
        }
        actions.showhand = maxPut;
      }
      return actions;
    }

    put(i, amount) {
      const p = this.players[i];
      p.chips -= amount;
      p.bet += amount;
      p.totalBet += amount;
      this.pot += amount;
    }

    /**
     * 执行操作。type: fold | check | call | bet | raise | showhand
     * bet / raise 的 amount 为本次投入的筹码总数（含跟注部分）。
     */
    act(type, amount) {
      const legal = this.legalActions();
      if (!legal) throw new Error('当前不能操作');
      const i = this.toAct;
      const o = this.other(i);
      const p = this.players[i];

      switch (type) {
        case 'fold':
          p.folded = true;
          this.addLog(p.name + ' 弃牌', 'fold');
          this.emit({ type: 'action', player: i, action: 'fold' });
          this.finishHand(o, 'fold');
          return;

        case 'check':
          if (!legal.check) throw new Error('现在不能过牌');
          this.acted[i] = true;
          this.addLog(p.name + ' 过牌');
          this.emit({ type: 'action', player: i, action: 'check' });
          break;

        case 'call':
          if (!legal.call) throw new Error('现在不能跟注');
          this.put(i, legal.call);
          this.acted[i] = true;
          this.addLog(p.name + ' 跟注 ' + legal.call + (p.chips === 0 ? '（全下）' : ''));
          this.emit({ type: 'action', player: i, action: 'call', amount: legal.call });
          break;

        case 'bet':
        case 'raise': {
          const range = legal[type];
          if (!range) throw new Error('现在不能' + (type === 'bet' ? '下注' : '加注'));
          const amt = Math.round(Number(amount));
          if (!(amt >= range.min && amt <= range.max)) {
            throw new Error('金额需在 ' + range.min + ' ~ ' + range.max + ' 之间');
          }
          this.put(i, amt);
          this.acted[i] = true;
          this.acted[o] = false;
          this.raisesThisRound += 1;
          const label = type === 'bet' ? '下注 ' + amt : '加注到 ' + p.bet;
          this.addLog(p.name + ' ' + label + (p.chips === 0 ? '（全下）' : ''), 'bet');
          this.emit({ type: 'action', player: i, action: type, amount: amt });
          break;
        }

        case 'showhand': {
          if (!legal.showhand) throw new Error('现在不能梭哈');
          const amt = legal.showhand;
          const isJustCall = amt === legal.toCall;
          this.put(i, amt);
          this.acted[i] = true;
          if (!isJustCall) {
            this.acted[o] = false;
            this.raisesThisRound += 1;
          }
          this.addLog(p.name + ' 梭哈！押上 ' + amt, 'showhand');
          this.emit({ type: 'action', player: i, action: 'showhand', amount: amt });
          break;
        }

        default:
          throw new Error('未知操作: ' + type);
      }

      const [a, b] = this.players;
      if (this.acted[0] && this.acted[1] && a.bet === b.bet) {
        this.endBettingRound();
      } else {
        this.toAct = o;
        this.emit({ type: 'turn' });
      }
    }

    endBettingRound() {
      const collected = this.players.map((p) => p.bet);
      for (const p of this.players) p.bet = 0;
      this.emit({ type: 'collect', amounts: collected });
      if (this.street >= 5) {
        this.showdown();
        return;
      }
      if (this.isAllIn()) {
        this.runOut();
        return;
      }
      this.dealUpCard();
      this.startBettingRound();
    }

    dealUpCard() {
      for (const p of this.players) p.up.push(this.deck.pop());
      this.addLog('发第 ' + this.street + ' 张牌');
      this.emit({ type: 'deal' });
    }

    runOut() {
      if (this.street < 5) this.addLog('有人全下，直接发完剩余的牌');
      while (this.street < 5) this.dealUpCard();
      this.showdown();
    }

    showdown() {
      const hands = [0, 1].map((i) => this.cardsOf(i));
      const cmp = Cards.compareHands(hands[0], hands[1]);
      const winner = cmp > 0 ? 0 : 1;
      for (const i of [0, 1]) {
        this.addLog(this.players[i].name + ' 亮牌：' + Cards.describe(hands[i]));
      }
      this.finishHand(winner, 'showdown');
    }

    finishHand(winner, reason) {
      const w = this.players[winner];
      const won = this.pot;
      w.chips += won;
      this.result = {
        winner,
        reason,
        pot: won,
        hands: [0, 1].map((i) => ({
          cards: this.cardsOf(i),
          description: Cards.describe(this.cardsOf(i)),
        })),
      };
      this.pot = 0;
      for (const p of this.players) p.bet = 0;
      this.addLog(w.name + ' 赢得底池 ' + won + (reason === 'fold' ? '（对手弃牌）' : ''), 'win');

      const loser = this.players[this.other(winner)];
      if (loser.chips <= 0) {
        this.phase = PHASE.MATCH_OVER;
        this.result.matchWinner = winner;
        this.addLog(w.name + ' 赢下了整场对决！', 'win');
      } else {
        this.phase = PHASE.HAND_OVER;
      }
      this.emit({ type: 'handOver', result: this.result });
    }
  }

  const api = { ShowHandGame, PHASE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Game = api;
})(typeof window !== 'undefined' ? window : globalThis);
