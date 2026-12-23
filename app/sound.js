'use strict';
// All sounds are synthesised, so the app needs no audio files. A game may
// bring its own music (theme.music), which replaces the ambient sound.
var Sound = (function () {
  var ctx = null, out = null, ambient = null, music = null, wanted = null;
  function on() {
    if (!ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return false;
      ctx = new C(); out = ctx.createGain(); out.gain.value = 0.5; out.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  function tone(freq, at, length, type, volume, slide) {
    var t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + length);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(volume || 0.25, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g); g.connect(out); o.start(t); o.stop(t + length + 0.05);
  }
  function noise(at, length, freq, volume) {
    var t = ctx.currentTime + at, n = Math.floor(ctx.sampleRate * length), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = b; f.type = 'lowpass'; f.frequency.value = freq; g.gain.value = volume;
    s.connect(f); f.connect(g); g.connect(out); s.start(t);
  }
  var play = {
    join: function () { tone(523, 0, 0.18); tone(784, 0.12, 0.3); },
    page: function () { noise(0, 0.12, 2500, 0.2); },
    story: function () { tone(196, 0, 1.6, 'triangle', 0.25); tone(294, 0.15, 1.6, 'triangle', 0.18); },
    puzzle: function () { tone(220, 0, 0.5, 'triangle'); tone(277, 0.16, 0.5, 'triangle'); tone(330, 0.32, 0.9, 'triangle'); },
    turn: function () { noise(0, 0.05, 1800, 0.5); tone(140, 0, 0.06, 'square', 0.08); },
    press: function () { tone(660, 0, 0.16, 'triangle', 0.3); },
    wrong: function () { tone(150, 0, 0.35, 'sawtooth', 0.22, 90); tone(158, 0.02, 0.4, 'sawtooth', 0.18, 85); },
    solved: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.11, 0.6, 'triangle', 0.28); }); noise(0.42, 0.5, 6000, 0.12); },
    hint: function () { tone(880, 0, 0.4); tone(1109, 0.14, 0.6); },
    vote: function () { tone(600, 0, 0.14); tone(600, 0.2, 0.14); },
    novote: function () { tone(400, 0, 0.2); },
    charge: function () { tone(110, 0, 3, 'sawtooth', 0.1, 700); },
    beat: function () { tone(160, 0, 0.2, 'sine', 0.7, 60); noise(0, 0.06, 1200, 0.4); },
    boom: function () { noise(0, 1.1, 700, 0.5); tone(90, 0, 0.5, 'sine', 0.4, 35); },
    finale: function () { [392, 523, 659, 784, 1047, 1319].forEach(function (f, i) { tone(f, i * 0.16, 1.4, 'triangle', 0.24); }); },
    alarm: function () { tone(740, 0, 0.2, 'square', 0.1); tone(740, 0.3, 0.2, 'square', 0.1); }
  };
  function stopAmbient() { if (ambient) { ambient.forEach(function (n) { try { n.stop(); } catch (e) { /* already stopped */ } }); ambient = null; } }
  function atmosphere(file) {
    if (wanted === file) return;
    wanted = file; stopAmbient();
    if (music) { music.pause(); music = null; }
    if (file === null || !on()) return;
    if (file) { music = new Audio(file); music.loop = true; music.volume = 0.35; music.play().catch(function () {}); return; }
    ambient = [];
    [55, 82.4, 110.3].forEach(function (f, i) {
      var o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createOscillator(), lg = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f; g.gain.value = 0.045; l.frequency.value = 0.05 + i * 0.03; lg.gain.value = 0.03;
      l.connect(lg); lg.connect(g.gain); o.connect(g); g.connect(out); o.start(); l.start(); ambient.push(o, l);
    });
  }
  return { play: function (n) { if (play[n] && on()) { Radio.duck(); play[n](); } }, atmosphere: atmosphere };
}());
