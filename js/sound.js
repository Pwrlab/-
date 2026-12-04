/*
 * 音效：全部用 Web Audio API 实时合成，不依赖音频文件。
 * 浏览器要求用户交互后才能出声，所以第一次点击时才创建 AudioContext。
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'showhand-muted';
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let muted = false;
  try {
    muted = localStorage.getItem(STORAGE_KEY) === '1';
  } catch (e) {
    muted = false;
  }

  function ensure() {
    if (!ctx) {
      const AC = root.AudioContext || root.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
      noiseBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function envelope(gain, t, vol, attack, dur) {
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(vol, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  function tone(o) {
    const t = ctx.currentTime + (o.start || 0);
    const dur = o.dur || 0.15;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, t);
    if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(o.freqEnd, t + dur);
    envelope(gain, t, o.vol || 0.2, o.attack || 0.004, dur);
    let node = osc;
    if (o.lowpass) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.lowpass;
      osc.connect(f);
      node = f;
    }
    node.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noise(o) {
    const t = ctx.currentTime + (o.start || 0);
    const dur = o.dur || 0.1;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = o.filter || 'bandpass';
    filter.frequency.setValueAtTime(o.freq || 3000, t);
    if (o.freqEnd) filter.frequency.exponentialRampToValueAtTime(o.freqEnd, t + dur);
    filter.Q.value = o.q || 1;
    const gain = ctx.createGain();
    envelope(gain, t, o.vol || 0.2, o.attack || 0.003, dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.05);
  }

  const effects = {
    // 发牌：纸牌划过台面
    card(start) {
      const s = start || 0;
      noise({ start: s, dur: 0.11, vol: 0.35, filter: 'bandpass', freq: 1800, freqEnd: 5000, q: 0.8, attack: 0.01 });
      tone({ start: s + 0.08, freq: 220, freqEnd: 120, dur: 0.06, vol: 0.12 });
    },
    // 翻牌
    flip(start) {
      const s = start || 0;
      noise({ start: s, dur: 0.07, vol: 0.3, filter: 'highpass', freq: 2500, attack: 0.005 });
      noise({ start: s + 0.06, dur: 0.05, vol: 0.2, filter: 'bandpass', freq: 1200 });
    },
    // 筹码碰撞声
    chips(count, start) {
      const n = Math.max(1, Math.min(count || 1, 7));
      const s = start || 0;
      for (let i = 0; i < n; i++) {
        const t = s + i * 0.055 + Math.random() * 0.02;
        tone({ start: t, freq: 3000 + Math.random() * 900, type: 'triangle', dur: 0.07, vol: 0.14 });
        tone({ start: t, freq: 5400 + Math.random() * 700, dur: 0.045, vol: 0.06 });
        noise({ start: t, dur: 0.035, vol: 0.1, filter: 'highpass', freq: 5000 });
      }
    },
    // 过牌：敲两下桌子
    check() {
      for (const s of [0, 0.14]) {
        tone({ start: s, freq: 150, freqEnd: 70, dur: 0.12, vol: 0.55 });
        noise({ start: s, dur: 0.04, vol: 0.25, filter: 'lowpass', freq: 900 });
      }
    },
    fold() {
      noise({ start: 0, dur: 0.3, vol: 0.25, filter: 'bandpass', freq: 1500, freqEnd: 350, q: 0.7, attack: 0.02 });
      tone({ start: 0.22, freq: 180, freqEnd: 90, dur: 0.1, vol: 0.15 });
    },
    // 梭哈：低音鼓 + 铜管和弦 + 一大把筹码推出去
    showhand() {
      tone({ freq: 80, freqEnd: 40, dur: 0.7, vol: 0.7 });
      noise({ dur: 0.3, vol: 0.25, filter: 'lowpass', freq: 400 });
      for (const f of [110, 164.8, 220, 277.2]) {
        tone({ start: 0.05, freq: f, type: 'sawtooth', dur: 1.1, vol: 0.07, attack: 0.15, lowpass: 1400 });
      }
      effects.chips(7, 0.25);
    },
    win() {
      [523.3, 659.3, 784, 1046.5].forEach((f, i) => {
        tone({ start: i * 0.11, freq: f, type: 'triangle', dur: 0.35, vol: 0.2 });
        tone({ start: i * 0.11, freq: f * 2, dur: 0.2, vol: 0.05 });
      });
      tone({ start: 0.45, freq: 1568, dur: 0.6, vol: 0.08 });
      effects.chips(6, 0.15);
    },
    lose() {
      [392, 329.6, 261.6].forEach((f, i) => {
        tone({ start: i * 0.18, freq: f, type: 'triangle', dur: 0.4, vol: 0.16 });
      });
    },
    // 轮到你
    turn() {
      tone({ freq: 880, dur: 0.35, vol: 0.12 });
      tone({ start: 0.09, freq: 1318.5, dur: 0.45, vol: 0.09 });
    },
    click() {
      tone({ freq: 1800, dur: 0.03, vol: 0.05 });
    },
    victory() {
      const notes = [523.3, 659.3, 784, 1046.5, 784, 1046.5, 1318.5];
      notes.forEach((f, i) => {
        tone({ start: i * 0.13, freq: f, type: 'triangle', dur: 0.4, vol: 0.18 });
        tone({ start: i * 0.13, freq: f / 2, type: 'sine', dur: 0.4, vol: 0.08 });
      });
    },
  };

  function play(name) {
    if (muted || !effects[name]) return;
    if (!ensure()) return;
    const args = Array.prototype.slice.call(arguments, 1);
    try {
      effects[name].apply(null, args);
    } catch (e) {
      // 音频失败不应影响游戏
    }
  }

  function setMuted(value) {
    muted = !!value;
    try {
      localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
    } catch (e) {
      // 忽略隐私模式下的存储错误
    }
  }

  root.Sound = {
    play,
    unlock: ensure,
    isMuted: () => muted,
    setMuted,
  };
})(window);
