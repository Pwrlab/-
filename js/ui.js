(function () {
  'use strict';

  const { ShowHandGame, PHASE } = window.Game;
  const Sound = window.Sound;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  const AI_DELAY = 900;
  const DEAL_STAGGER = 170;
  const FLY_MS = 480;

  let game = null;
  let mode = 'ai';
  let session = 0;
  let renderedCards = new Set();
  let faceUpShown = new Set();
  let peeking = [false, false];
  let aiTimer = null;
  let lastActions = [null, null];
  let queue = [];
  let processing = false;
  let lastView = null;

  // ---------- 筹码 ----------
  const DENOMS = [
    { value: 1000, cls: 'c1000' },
    { value: 500, cls: 'c500' },
    { value: 100, cls: 'c100' },
    { value: 50, cls: 'c50' },
    { value: 10, cls: 'c10' },
    { value: 5, cls: 'c5' },
    { value: 1, cls: 'c1' },
  ];

  function breakdown(amount) {
    const out = [];
    let rest = Math.max(0, Math.floor(amount));
    for (const d of DENOMS) {
      const n = Math.floor(rest / d.value);
      if (n > 0) out.push({ cls: d.cls, count: n });
      rest -= n * d.value;
    }
    return out;
  }

  const BREAK_INTO = { c1000: ['c500', 2], c500: ['c100', 5], c100: ['c50', 2], c50: ['c10', 5] };

  /** 把大面额拆成小面额，直到筹码数量接近 target，让筹码堆看起来更饱满 */
  function richBreakdown(amount, target) {
    const counts = {};
    for (const g of breakdown(amount)) counts[g.cls] = g.count;
    const total = () => Object.values(counts).reduce((a, b) => a + b, 0);
    while (total() < target) {
      const big =
        DENOMS.find((d) => counts[d.cls] > 1 && BREAK_INTO[d.cls]) ||
        DENOMS.find((d) => counts[d.cls] > 0 && BREAK_INTO[d.cls]);
      if (!big) break;
      const [lower, k] = BREAK_INTO[big.cls];
      if (total() - 1 + k > target) break;
      counts[big.cls] -= 1;
      counts[lower] = (counts[lower] || 0) + k;
    }
    return DENOMS.filter((d) => counts[d.cls] > 0).map((d) => ({ cls: d.cls, count: counts[d.cls] }));
  }

  function chipList(amount, limit) {
    const list = [];
    for (const g of breakdown(amount)) {
      for (let i = 0; i < g.count && list.length < limit; i++) list.push(g.cls);
    }
    return list;
  }

  function stacksHTML(amount, opts) {
    const o = opts || {};
    const perStack = o.perStack || 10;
    const maxStacks = o.maxStacks || 6;
    const columns = [];
    for (const g of richBreakdown(amount, o.target || 0)) {
      let n = g.count;
      while (n > 0 && columns.length < maxStacks) {
        const take = Math.min(n, perStack);
        columns.push({ cls: g.cls, count: take });
        n -= take;
      }
    }
    return columns
      .map((col, k) => {
        let chips = '';
        for (let i = 0; i < col.count; i++) {
          chips += '<div class="chip ' + col.cls + '" style="bottom:' + i * 4 + 'px"></div>';
        }
        const lift = o.scatter ? ' style="--sx:' + ((k * 37) % 11 - 5) + 'px;--sy:' + ((k * 53) % 9 - 4) + 'px"' : '';
        return '<div class="chip-stack' + (o.scatter ? ' scatter' : '') + '" data-n="' + col.count + '"' + lift + '>' + chips + '</div>';
      })
      .join('');
  }

  function center(el) {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }

  /** 筹码从一个位置飞到另一个位置 */
  function flyChips(fromEl, toEl, amount) {
    if (!fromEl || !toEl || amount <= 0) return Promise.resolve();
    const a = center(fromEl);
    const b = center(toEl);
    const chips = chipList(amount, 6);
    Sound.play('chips', chips.length, FLY_MS / 1000 - 0.08);
    return Promise.all(
      chips.map((cls, i) => {
        const el = document.createElement('div');
        el.className = 'flying-chip';
        el.innerHTML = '<div class="chip ' + cls + '"></div>';
        document.body.appendChild(el);
        if (!el.animate) {
          el.remove();
          return Promise.resolve();
        }
        const jx = (i % 3 - 1) * 6;
        const x0 = a.x - 17 + jx;
        const y0 = a.y - 17;
        const x1 = b.x - 17 + jx;
        const y1 = b.y - 17 - i * 4;
        const anim = el.animate(
          [
            { transform: 'translate(' + x0 + 'px,' + y0 + 'px) scale(1)', opacity: 0.9 },
            { transform: 'translate(' + (x0 + x1) / 2 + 'px,' + (Math.min(y0, y1) - 50) + 'px) scale(1.25)', opacity: 1, offset: 0.5 },
            { transform: 'translate(' + x1 + 'px,' + y1 + 'px) scale(1)', opacity: 1 },
          ],
          { duration: FLY_MS, delay: i * 45, easing: 'cubic-bezier(.35,.6,.4,1)', fill: 'both' }
        );
        return anim.finished.then(() => el.remove(), () => el.remove());
      })
    );
  }

  // ---------- 开始界面 ----------
  $$('#mode-select button').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      $$('#mode-select button').forEach((b) => b.classList.toggle('active', b === btn));
      $('#name1-label').textContent = mode === 'ai' ? '电脑' : '玩家二';
      Sound.play('click');
    });
  });

  document.addEventListener('pointerdown', () => Sound.unlock(), { once: true });

  function updateSoundButton() {
    $('#sound-btn').textContent = Sound.isMuted() ? '🔇' : '🔊';
  }
  updateSoundButton();
  $('#sound-btn').addEventListener('click', () => {
    Sound.setMuted(!Sound.isMuted());
    updateSoundButton();
    Sound.play('chips', 2);
  });

  $('#start-btn').addEventListener('click', startMatch);
  $('#menu-btn').addEventListener('click', () => {
    if (!confirm('确定退出当前对决吗？')) return;
    stopMatch();
    showScreen('#setup');
  });

  $('#rules-btn').addEventListener('click', () => show('#rules'));
  $('#rules-btn-2').addEventListener('click', () => show('#rules'));
  $('#rules-close').addEventListener('click', () => hide('#rules'));
  $('#log-btn').addEventListener('click', () => $('#log-panel').classList.toggle('open'));
  $('#log-close').addEventListener('click', () => $('#log-panel').classList.remove('open'));

  $('#next-btn').addEventListener('click', () => {
    hide('#result');
    if (game.phase === PHASE.MATCH_OVER) {
      stopMatch();
      showScreen('#setup');
      return;
    }
    resetHandVisuals();
    game.startHand();
  });

  function show(sel) {
    $(sel).classList.add('open');
  }
  function hide(sel) {
    $(sel).classList.remove('open');
  }
  function showScreen(sel) {
    $$('.screen').forEach((s) => s.classList.toggle('active', s.matches(sel)));
  }

  function resetHandVisuals() {
    renderedCards = new Set();
    faceUpShown = new Set();
    lastActions = [null, null];
  }

  function stopMatch() {
    session += 1;
    clearTimeout(aiTimer);
    queue = [];
    processing = false;
    game = null;
    lastView = null;
    hide('#result');
    $$('.flying-chip').forEach((el) => el.remove());
  }

  function startMatch() {
    stopMatch();
    Sound.unlock();
    Sound.play('chips', 4);
    const n0 = $('#name0').value.trim() || '玩家一';
    const n1 = $('#name1').value.trim() || (mode === 'ai' ? '电脑' : '玩家二');
    game = new ShowHandGame({
      names: [n0, n1],
      ai: [false, mode === 'ai'],
      startingChips: Number($('#chips').value),
      ante: Number($('#ante').value),
    });
    game.onChange(onGameEvent);
    resetHandVisuals();
    showScreen('#table');
    lastView = snapshot(game);
    render(lastView);
    setTimeout(() => game && game.startHand(), 400);
  }

  // ---------- 事件队列：按顺序播放动画 ----------
  function snapshot(g) {
    return {
      handNumber: g.handNumber,
      street: g.street,
      pot: g.pot,
      phase: g.phase,
      toAct: g.toAct,
      ante: g.ante,
      result: g.result,
      legal: g.legalActions(),
      log: g.log.slice(),
      players: g.players.map((p) => ({
        name: p.name,
        isAI: p.isAI,
        chips: p.chips,
        bet: p.bet,
        folded: p.folded,
        hole: p.hole,
        up: p.up.slice(),
      })),
    };
  }

  function onGameEvent(event, g) {
    queue.push({ event, view: snapshot(g) });
    if (!processing) processQueue();
  }

  async function processQueue() {
    const my = session;
    processing = true;
    $('#action-bar').classList.add('disabled');
    $$('#action-bar button').forEach((btn) => {
      btn.disabled = true;
    });
    while (queue.length && my === session) {
      const item = queue.shift();
      await playEvent(item.event, item.view, my);
    }
    if (my !== session) return;
    processing = false;
    afterQueue();
  }

  async function playEvent(event, v, my) {
    const prev = lastView;
    lastView = v;
    switch (event.type) {
      case 'ante':
        render(v, { potChips: 0, chipDelta: [event.amount, event.amount] });
        await sleep(200);
        await Promise.all([0, 1].map((i) => flyChips($('#stack-' + i), $('#pot-pile'), event.amount)));
        render(v);
        await sleep(150);
        break;

      case 'deal': {
        const n = render(v);
        await sleep(n * DEAL_STAGGER + 450);
        break;
      }

      case 'action': {
        const i = event.player;
        lastActions[i] = actionText(event);
        if (event.action === 'check') Sound.play('check');
        if (event.action === 'fold') Sound.play('fold');
        if (event.action === 'showhand') Sound.play('showhand');
        if (event.amount) {
          await flyChips($('#stack-' + i), $('#bet-' + i), event.amount);
        }
        render(v);
        await sleep(event.action === 'showhand' ? 650 : 300);
        break;
      }

      case 'collect': {
        const zones = [0, 1].filter((i) => event.amounts[i] > 0);
        zones.forEach((i) => $('#bet-' + i).classList.add('pending'));
        await Promise.all(zones.map((i) => flyChips($('#bet-' + i), $('#pot-pile'), event.amounts[i])));
        zones.forEach((i) => $('#bet-' + i).classList.remove('pending'));
        render(v);
        await sleep(200);
        break;
      }

      case 'round':
        lastActions = [null, null];
        render(v);
        await sleep(250);
        break;

      case 'handOver': {
        const r = event.result;
        const delta = [0, 0];
        delta[r.winner] = -r.pot;
        render(v, { potChips: r.pot, chipDelta: delta });
        if (r.reason === 'showdown') await sleep(1100);
        if (my !== session) return;
        const pile = $('#pot-pile');
        pile.classList.add('pending');
        await flyChips(pile, $('#stack-' + r.winner), r.pot);
        pile.classList.remove('pending');
        render(v);
        playResultSound(v);
        await sleep(900);
        if (my === session) showResult(v);
        break;
      }

      default:
        render(v);
    }
    if (prev && prev.handNumber !== v.handNumber) lastActions = [null, null];
  }

  function afterQueue() {
    if (!game) return;
    lastView = snapshot(game);
    render(lastView);
    if (game.phase !== PHASE.BETTING) return;
    const idx = game.toAct;
    if (game.players[idx].isAI) {
      scheduleAI();
    } else {
      Sound.play('turn');
    }
  }

  function playResultSound(v) {
    const r = v.result;
    if (r.matchWinner !== undefined) {
      const humanLost = mode === 'ai' && v.players[r.matchWinner].isAI;
      Sound.play(humanLost ? 'lose' : 'victory');
      return;
    }
    const humanLost = mode === 'ai' && v.players[r.winner].isAI;
    Sound.play(humanLost ? 'lose' : 'win');
  }

  function actionText(ev) {
    switch (ev.action) {
      case 'fold':
        return '弃牌';
      case 'check':
        return '过牌';
      case 'call':
        return '跟注 ' + ev.amount;
      case 'bet':
        return '下注 ' + ev.amount;
      case 'raise':
        return '加注 ' + ev.amount;
      case 'showhand':
        return '梭哈！';
      default:
        return '';
    }
  }

  function scheduleAI() {
    clearTimeout(aiTimer);
    if (!game || game.phase !== PHASE.BETTING) return;
    const idx = game.toAct;
    if (!game.players[idx].isAI) return;
    const current = game;
    aiTimer = setTimeout(() => {
      if (game !== current || processing || game.phase !== PHASE.BETTING || game.toAct !== idx) return;
      const d = window.AI.decide(game, idx);
      game.act(d.type, d.amount);
    }, AI_DELAY);
  }

  // ---------- 渲染 ----------
  function cardHTML(card, opts) {
    const o = opts || {};
    const cls = ['card'];
    if (card && !renderedCards.has(card.id)) cls.push('deal');
    if (o.hole) cls.push('hole');
    const attrs = card ? ' data-card="' + card.id + '"' : '';
    if (card && o.faceUp && renderedCards.has(card.id) && !faceUpShown.has(card.id)) cls.push('flip');
    if (card) {
      renderedCards.add(card.id);
      if (o.faceUp) faceUpShown.add(card.id);
      else faceUpShown.delete(card.id);
    }
    if (!o.faceUp) {
      return '<div class="' + cls.concat('back').join(' ') + '"' + attrs + '><div class="back-pattern"></div></div>';
    }
    cls.push(card.color);
    return (
      '<div class="' + cls.join(' ') + '"' + attrs + '>' +
      '<div class="corner tl"><span>' + card.label + '</span><span>' + card.symbol + '</span></div>' +
      '<div class="pip">' + card.symbol + '</div>' +
      '<div class="corner br"><span>' + card.label + '</span><span>' + card.symbol + '</span></div>' +
      (o.hole ? '<div class="hole-tag">底牌</div>' : '') +
      '</div>'
    );
  }

  function holeVisible(v, i) {
    const p = v.players[i];
    if (v.result && v.result.reason === 'showdown') return true;
    if (mode === 'ai') return !p.isAI;
    return peeking[i];
  }

  function renderSeat(v, i, chipDelta) {
    const p = v.players[i];
    const chips = p.chips + (chipDelta ? chipDelta[i] : 0);
    const seat = $('#seat-' + i);
    const isTurn = v.phase === PHASE.BETTING && v.toAct === i;
    const isWinner = v.result && v.result.winner === i;
    const showPeek = mode === 'pvp' && !(v.result && v.result.reason === 'showdown');
    const handDesc = holeVisible(v, i) && p.hole
      ? window.Cards.describe([p.hole, ...p.up])
      : '明牌：' + window.Cards.describe(p.up);

    seat.classList.toggle('turn', isTurn);
    seat.classList.toggle('winner', !!isWinner);
    seat.classList.toggle('folded', p.folded);

    let cards = '';
    if (p.hole) cards += cardHTML(p.hole, { faceUp: holeVisible(v, i), hole: true });
    for (const c of p.up) cards += cardHTML(c, { faceUp: true });

    const action = lastActions[i];
    const status = isTurn ? (p.isAI ? '思考中…' : '请操作') : '';
    seat.innerHTML =
      '<div class="plate">' +
        (action ? '<div class="seat-action' + (action === '梭哈！' ? ' hot' : '') + '">' + action + '</div>' : '') +
        '<div class="plate-head">' +
          '<div class="avatar">' + (p.isAI ? '🤖' : escapeHTML(p.name.slice(0, 1))) + '</div>' +
          '<div class="plate-meta">' +
            '<div class="seat-name">' + escapeHTML(p.name) + (status ? ' <em>' + status + '</em>' : '') + '</div>' +
            '<div class="seat-chips"><span class="chip-icon"></span>' + chips + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="chip-tray" id="stack-' + i + '">' + stacksHTML(chips, { perStack: 10, maxStacks: 6, target: 24 }) + '</div>' +
        '<div class="plate-foot">' +
          '<span class="hand-desc">' + handDesc + '</span>' +
          (showPeek && p.hole ? '<button class="btn btn-ghost peek" data-peek="' + i + '">按住看底牌</button>' : '') +
        '</div>' +
      '</div>' +
      '<div class="cards">' + cards + '</div>' +
      '<div class="seat-spacer"></div>';

    const bet = $('#bet-' + i);
    bet.innerHTML = p.bet > 0
      ? '<div class="bet-chips">' + stacksHTML(p.bet, { perStack: 8, maxStacks: 5, target: 8 }) + '</div><div class="bet-amount">' + p.bet + '</div>'
      : '';
  }

  function escapeHTML(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  /** 渲染一帧，返回新发出的牌数 */
  function render(v, opts) {
    if (!v) return 0;
    const o = opts || {};
    $('#hand-no').textContent = v.handNumber
      ? '第 ' + v.handNumber + ' 局 · 第 ' + Math.min(v.street, 5) + ' 张'
      : '准备开局';
    renderSeat(v, 1, o.chipDelta);
    renderSeat(v, 0, o.chipDelta);

    const betsOnTable = v.players[0].bet + v.players[1].bet;
    let potChips = v.result ? 0 : v.pot - betsOnTable;
    if (o.potChips !== undefined) potChips = o.potChips;
    $('#pot-pile').innerHTML = stacksHTML(potChips, { perStack: 8, maxStacks: 8, scatter: true, target: 16 });
    const potEl = $('#pot');
    const potText = String(v.result ? v.result.pot : v.pot);
    if (potEl.textContent !== potText) {
      potEl.textContent = potText;
      potEl.classList.remove('bump');
      void potEl.offsetWidth;
      potEl.classList.add('bump');
    }

    renderMessage(v);
    renderActions(v);
    renderLog(v);
    return animateDealtCards();
  }

  /** 新牌从发牌器飞到座位上，并播放发牌 / 翻牌声 */
  function animateDealtCards() {
    const shoe = $('#shoe');
    const s = center(shoe);
    const dealt = $$('.seat .card.deal').map((el) => {
      const seat = el.closest('.seat').id === 'seat-0' ? 0 : 1;
      const k = Array.from(el.parentNode.children).indexOf(el);
      return { el, seat, k };
    });
    dealt.sort((a, b) => a.k - b.k || a.seat - b.seat);
    dealt.forEach((d, idx) => {
      const c = center(d.el);
      d.el.style.setProperty('--dx', s.x - c.x + 'px');
      d.el.style.setProperty('--dy', s.y - c.y + 'px');
      d.el.style.animationDelay = idx * DEAL_STAGGER + 'ms';
      Sound.play('card', idx * DEAL_STAGGER / 1000);
    });
    const flips = $$('.seat .card.flip');
    flips.forEach((el, idx) => Sound.play('flip', idx * 0.12));
    return dealt.length;
  }

  function renderMessage(v) {
    const msg = $('#message');
    if (v.result) {
      msg.textContent = v.players[v.result.winner].name + ' 赢得 ' + v.result.pot;
      return;
    }
    const last = v.log[v.log.length - 1];
    msg.textContent = last ? last.text : '';
  }

  function renderLog(v) {
    const list = $('#log');
    list.innerHTML = v.log
      .slice(-80)
      .map((l) => '<li class="log-' + l.type + '">' + escapeHTML(l.text) + '</li>')
      .join('');
    list.scrollTop = list.scrollHeight;
  }

  // ---------- 操作栏 ----------
  const range = $('#bet-range');
  const betValue = $('#bet-value');

  function renderActions(v) {
    const bar = $('#action-bar');
    const legal = v.legal;
    const humanTurn = !!legal && !processing && !v.players[v.toAct].isAI;
    bar.classList.toggle('disabled', !humanTurn);

    if (!legal) {
      $('#turn-label').textContent = v.result ? '本局结束' : '';
    } else {
      const p = v.players[v.toAct];
      $('#turn-label').innerHTML = humanTurn
        ? '轮到 <b>' + escapeHTML(p.name) + '</b>' + (legal.toCall ? '，需跟 ' + legal.toCall : '')
        : escapeHTML(p.name) + (p.isAI ? ' 正在思考…' : ' 准备行动…');
    }

    const set = (action, visible, label) => {
      const btn = bar.querySelector('[data-action="' + action + '"]');
      btn.hidden = !visible;
      btn.disabled = !humanTurn;
      if (label) btn.textContent = label;
    };

    const l = legal || {};
    set('fold', !!legal);
    set('check', !!l.check);
    set('call', !!l.call, '跟注 ' + (l.call || ''));
    set('bet', !!l.bet);
    set('raise', !!l.raise);
    set('showhand', !!l.showhand, '梭哈 ' + (l.showhand || ''));

    const sizing = l.bet || l.raise;
    $('#bet-control').hidden = !sizing || !humanTurn;
    if (sizing) {
      range.min = sizing.min;
      range.max = sizing.max;
      range.step = v.ante;
      const key = v.handNumber * 100000 + v.street * 1000 + v.log.length;
      if (Number(range.dataset.forTurn) !== key) {
        range.value = sizing.min;
        range.dataset.forTurn = key;
      }
      clampRange();
    }
  }

  function clampRange() {
    const val = Math.max(Number(range.min), Math.min(Number(range.max), Number(range.value)));
    range.value = val;
    betValue.innerHTML = '<span class="chip-icon"></span>' + val;
  }

  range.addEventListener('input', () => {
    const before = betValue.textContent;
    clampRange();
    if (betValue.textContent !== before) Sound.play('click');
  });

  $$('[data-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const legal = game && !processing && game.legalActions();
      if (!legal) return;
      const sizing = legal.bet || legal.raise;
      if (!sizing) return;
      const pot = game.pot + legal.toCall;
      let val = sizing.min;
      if (btn.dataset.quick === 'half') val = legal.toCall + Math.round(pot / 2 / game.ante) * game.ante;
      if (btn.dataset.quick === 'pot') val = legal.toCall + pot;
      range.value = Math.max(sizing.min, Math.min(sizing.max, val));
      clampRange();
      Sound.play('chips', 1);
    });
  });

  $$('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!game || processing) return;
      const legal = game.legalActions();
      if (!legal || game.players[game.toAct].isAI) return;
      const action = btn.dataset.action;
      if (action === 'showhand' && mode === 'pvp' && !confirm('确定要梭哈吗？')) return;
      try {
        if (action === 'bet' || action === 'raise') game.act(action, Number(range.value));
        else game.act(action);
      } catch (e) {
        alert(e.message);
      }
    });
  });

  // 键盘快捷键：F 弃牌，C 过牌/跟注，B 下注/加注，S 梭哈
  document.addEventListener('keydown', (e) => {
    if (!game || e.target.tagName === 'INPUT' || $('.overlay.open')) return;
    const map = { f: ['fold'], c: ['check', 'call'], b: ['bet', 'raise'], s: ['showhand'] };
    const candidates = map[e.key.toLowerCase()];
    if (!candidates) return;
    for (const a of candidates) {
      const btn = document.querySelector('[data-action="' + a + '"]');
      if (!btn.hidden && !btn.disabled) {
        btn.click();
        break;
      }
    }
  });

  // 同屏双人：按住看底牌
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-peek]');
    if (!btn) return;
    e.preventDefault();
    const i = Number(btn.dataset.peek);
    if (peeking[i]) return;
    peeking[i] = true;
    render(lastView);
  });
  const releasePeek = () => {
    if (peeking[0] || peeking[1]) {
      peeking = [false, false];
      render(lastView);
    }
  };
  document.addEventListener('pointerup', releasePeek);
  document.addEventListener('pointercancel', releasePeek);

  // ---------- 结算 ----------
  function showResult(v) {
    if (!v || !v.result) return;
    const r = v.result;
    const w = v.players[r.winner];
    const matchOver = r.matchWinner !== undefined;
    $('#result-title').textContent = matchOver ? '🏆 ' + w.name + ' 赢下整场对决！' : w.name + ' 赢了这一局';
    $('#result-sub').textContent = (r.reason === 'fold' ? '对手弃牌，' : '亮牌比大小，') + '赢得底池 ' + r.pot;

    const revealAll = r.reason === 'showdown';
    $('#result-hands').innerHTML = [0, 1]
      .map((i) => {
        const p = v.players[i];
        const visible = revealAll || (mode === 'ai' && !p.isAI);
        const cards = r.hands[i].cards
          .map((c, k) => {
            const faceUp = visible || k > 0;
            return (
              '<div class="card ' + (faceUp ? c.color : 'back') + (k === 0 ? ' hole' : '') + '">' +
              (faceUp
                ? '<div class="corner tl"><span>' + c.label + '</span><span>' + c.symbol + '</span></div>' +
                  '<div class="pip">' + c.symbol + '</div>' +
                  '<div class="corner br"><span>' + c.label + '</span><span>' + c.symbol + '</span></div>'
                : '<div class="back-pattern"></div>') +
              '</div>'
            );
          })
          .join('');
        return (
          '<div class="result-hand ' + (i === r.winner ? 'win' : '') + '">' +
            '<div class="rh-name">' + escapeHTML(p.name) + ' <span>' + p.chips + ' 筹码</span></div>' +
            '<div class="cards small">' + cards + '</div>' +
            '<div class="rh-desc">' + (visible ? r.hands[i].description : '底牌未公开') + '</div>' +
          '</div>'
        );
      })
      .join('');

    $('#next-btn').textContent = matchOver ? '返回主菜单' : '下一局';
    show('#result');
  }
})();
