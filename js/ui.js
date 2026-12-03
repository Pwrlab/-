(function () {
  'use strict';

  const { ShowHandGame, PHASE } = window.Game;
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  const AI_DELAY = 900;

  let game = null;
  let mode = 'ai';
  let renderedCards = new Set();
  let peeking = [false, false];
  let aiTimer = null;
  let lastActions = [null, null];

  // ---------- 开始界面 ----------
  $$('#mode-select button').forEach((btn) => {
    btn.addEventListener('click', () => {
      mode = btn.dataset.mode;
      $$('#mode-select button').forEach((b) => b.classList.toggle('active', b === btn));
      $('#name1-label').textContent = mode === 'ai' ? '电脑' : '玩家二';
    });
  });

  $('#start-btn').addEventListener('click', startMatch);
  $('#menu-btn').addEventListener('click', () => {
    if (!confirm('确定退出当前对决吗？')) return;
    clearTimeout(aiTimer);
    game = null;
    hide('#result');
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
      showScreen('#setup');
      return;
    }
    renderedCards = new Set();
    lastActions = [null, null];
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

  function startMatch() {
    const n0 = $('#name0').value.trim() || '玩家一';
    const n1 = $('#name1').value.trim() || (mode === 'ai' ? '电脑' : '玩家二');
    game = new ShowHandGame({
      names: [n0, n1],
      ai: [false, mode === 'ai'],
      startingChips: Number($('#chips').value),
      ante: Number($('#ante').value),
    });
    game.onChange(onGameEvent);
    renderedCards = new Set();
    lastActions = [null, null];
    showScreen('#table');
    game.startHand();
  }

  // ---------- 事件 ----------
  function onGameEvent(event) {
    if (event.type === 'action') {
      lastActions[event.player] = actionText(event);
    }
    if (event.type === 'round') {
      lastActions = [null, null];
    }
    render();
    if (event.type === 'handOver') {
      setTimeout(showResult, 700);
    }
    scheduleAI();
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
      if (game !== current || game.phase !== PHASE.BETTING || game.toAct !== idx) return;
      const d = window.AI.decide(game, idx);
      game.act(d.type, d.amount);
    }, AI_DELAY);
  }

  // ---------- 渲染 ----------
  function cardHTML(card, opts) {
    const o = opts || {};
    const isNew = card && !renderedCards.has(card.id);
    if (card) renderedCards.add(card.id);
    const delay = o.delay ? ' style="animation-delay:' + o.delay + 'ms"' : '';
    const cls = ['card'];
    if (isNew) cls.push('deal');
    if (o.hole) cls.push('hole');
    if (!o.faceUp) {
      return '<div class="' + cls.concat('back').join(' ') + '"' + delay + '><div class="back-pattern"></div></div>';
    }
    cls.push(card.color);
    return (
      '<div class="' + cls.join(' ') + '"' + delay + '>' +
      '<div class="corner tl"><span>' + card.label + '</span><span>' + card.symbol + '</span></div>' +
      '<div class="pip">' + card.symbol + '</div>' +
      '<div class="corner br"><span>' + card.label + '</span><span>' + card.symbol + '</span></div>' +
      (o.hole ? '<div class="hole-tag">底牌</div>' : '') +
      '</div>'
    );
  }

  function holeVisible(i) {
    const p = game.players[i];
    if (game.result && game.result.reason === 'showdown') return true;
    if (mode === 'ai') return !p.isAI;
    return peeking[i];
  }

  function renderSeat(i) {
    const p = game.players[i];
    const seat = $('#seat-' + i);
    const isTurn = game.phase === PHASE.BETTING && game.toAct === i;
    const isWinner = game.result && game.result.winner === i;
    const showPeek = mode === 'pvp' && !(game.result && game.result.reason === 'showdown');
    const fullHandKnown = holeVisible(i);
    const handDesc = fullHandKnown && p.hole
      ? window.Cards.describe([p.hole, ...p.up])
      : '明牌：' + window.Cards.describe(p.up);

    seat.classList.toggle('turn', isTurn);
    seat.classList.toggle('winner', !!isWinner);
    seat.classList.toggle('folded', p.folded);

    let cards = '';
    if (p.hole) cards += cardHTML(p.hole, { faceUp: holeVisible(i), hole: true });
    p.up.forEach((c, k) => {
      cards += cardHTML(c, { faceUp: true, delay: k === p.up.length - 1 ? 120 * (i + 1) : 0 });
    });

    const action = lastActions[i];
    seat.innerHTML =
      '<div class="seat-info">' +
        '<div class="avatar">' + (p.isAI ? '🤖' : p.name.slice(0, 1)) + '</div>' +
        '<div class="seat-meta">' +
          '<div class="seat-name">' + escapeHTML(p.name) + (isTurn ? ' <em>思考中…</em>' : '') + '</div>' +
          '<div class="seat-chips"><span class="chip-icon"></span>' + p.chips + '</div>' +
        '</div>' +
        (p.bet > 0 ? '<div class="seat-bet">本轮 ' + p.bet + '</div>' : '') +
        (action ? '<div class="seat-action ' + (action === '梭哈！' ? 'hot' : '') + '">' + action + '</div>' : '') +
      '</div>' +
      '<div class="cards">' + cards + '</div>' +
      '<div class="seat-foot">' +
        '<span class="hand-desc">' + handDesc + '</span>' +
        (showPeek && p.hole ? '<button class="btn btn-ghost peek" data-peek="' + i + '">按住看底牌</button>' : '') +
      '</div>';

    if (isTurn && !p.isAI) {
      seat.querySelector('.seat-name em').textContent = '请操作';
    }
  }

  function escapeHTML(s) {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function render() {
    if (!game) return;
    $('#hand-no').textContent = '第 ' + game.handNumber + ' 局 · 第 ' + Math.min(game.street, 5) + ' 张';
    renderSeat(1);
    renderSeat(0);
    const potEl = $('#pot');
    const shownPot = game.result ? game.result.pot : game.pot;
    if (potEl.textContent !== String(shownPot)) {
      potEl.textContent = shownPot;
      potEl.classList.remove('bump');
      void potEl.offsetWidth;
      potEl.classList.add('bump');
    }
    renderMessage();
    renderActions();
    renderLog();
  }

  function renderMessage() {
    const msg = $('#message');
    if (game.result) {
      msg.textContent = game.players[game.result.winner].name + ' 赢得 ' + game.result.pot;
      return;
    }
    const last = game.log[game.log.length - 1];
    msg.textContent = last ? last.text : '';
  }

  function renderLog() {
    const list = $('#log');
    list.innerHTML = game.log
      .slice(-80)
      .map((l) => '<li class="log-' + l.type + '">' + escapeHTML(l.text) + '</li>')
      .join('');
    list.scrollTop = list.scrollHeight;
  }

  // ---------- 操作栏 ----------
  const range = $('#bet-range');
  const betValue = $('#bet-value');

  function renderActions() {
    const bar = $('#action-bar');
    const legal = game.legalActions();
    const humanTurn = legal && !game.players[game.toAct].isAI;
    bar.classList.toggle('disabled', !humanTurn);

    if (!legal) {
      $('#turn-label').textContent = game.result ? '本局结束' : '';
    } else {
      const p = game.players[game.toAct];
      $('#turn-label').innerHTML = humanTurn
        ? '轮到 <b>' + escapeHTML(p.name) + '</b>' + (legal.toCall ? '，需跟 ' + legal.toCall : '')
        : escapeHTML(p.name) + ' 正在思考…';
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
      const step = game.ante;
      range.min = sizing.min;
      range.max = sizing.max;
      range.step = step;
      if (Number(range.dataset.forTurn) !== turnKey()) {
        range.value = sizing.min;
        range.dataset.forTurn = turnKey();
      }
      clampRange();
    }
  }

  function turnKey() {
    return game.handNumber * 1000 + game.street * 100 + game.log.length;
  }

  function clampRange() {
    const v = Math.max(Number(range.min), Math.min(Number(range.max), Number(range.value)));
    range.value = v;
    betValue.textContent = v;
  }

  range.addEventListener('input', clampRange);

  $$('[data-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const legal = game && game.legalActions();
      if (!legal) return;
      const sizing = legal.bet || legal.raise;
      const pot = game.pot + legal.toCall;
      let v = sizing.min;
      if (btn.dataset.quick === 'half') v = legal.toCall + Math.round(pot / 2 / game.ante) * game.ante;
      if (btn.dataset.quick === 'pot') v = legal.toCall + pot;
      range.value = Math.max(sizing.min, Math.min(sizing.max, v));
      clampRange();
    });
  });

  $$('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (!game) return;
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
  function setPeek(i, on) {
    if (peeking[i] === on) return;
    peeking[i] = on;
    render();
  }
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('[data-peek]');
    if (btn) {
      e.preventDefault();
      setPeek(Number(btn.dataset.peek), true);
    }
  });
  const releasePeek = () => {
    if (peeking[0] || peeking[1]) {
      peeking = [false, false];
      render();
    }
  };
  document.addEventListener('pointerup', releasePeek);
  document.addEventListener('pointercancel', releasePeek);

  // ---------- 结算 ----------
  function showResult() {
    if (!game || !game.result) return;
    const r = game.result;
    const w = game.players[r.winner];
    const matchOver = game.phase === PHASE.MATCH_OVER;
    $('#result-title').textContent = matchOver ? '🏆 ' + w.name + ' 赢下整场对决！' : w.name + ' 赢了这一局';
    $('#result-sub').textContent =
      (r.reason === 'fold' ? '对手弃牌，' : '亮牌比大小，') + '赢得底池 ' + r.pot;

    const revealAll = r.reason === 'showdown';
    $('#result-hands').innerHTML = [0, 1]
      .map((i) => {
        const p = game.players[i];
        const visible = revealAll || (mode === 'ai' && !p.isAI);
        const cards = r.hands[i].cards
          .map((c, k) => {
            renderedCards.add(c.id);
            return cardHTML(c, { faceUp: visible || k > 0, hole: k === 0 });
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
