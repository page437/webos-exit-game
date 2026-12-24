'use strict';
// Plays on with the station the web radio app played last. The TV stops the sound of
// an app as soon as another one opens, so this app has to play the stream itself.
var Radio = (function () {
  // Volume of the radio alone, 0 to 10, remembered on the TV. Sounds of the game keep theirs.
  var STEPS = 10, step = 6;
  try { var kept = parseInt(localStorage.getItem('radio-volume'), 10); if (kept >= 0 && kept <= STEPS) step = kept; } catch (e) { /* not remembered */ }
  function loud() { return step * step / (STEPS * STEPS); }
  var audio = null, station = null, on = false, silent = false, level = 0, duckUntil = 0, probeUntil = 0, tries = 0, retry = 0, from = null, told = function () {};

  function label() {
    var box = document.getElementById('radio');
    box.className = station ? '' : 'off';
    box.textContent = station ? (on ? '\u266a ' + station.name + '  \u00b7  Gr\u00fcn: Radio aus' : 'Gr\u00fcn: Radio an') : '';
  }
  function tune(url) {
    if (!audio) {
      audio = new Audio();
      audio.addEventListener('playing', function () { tries = 0; });
      audio.addEventListener('error', failed);
      audio.addEventListener('ended', failed);
    }
    audio.volume = level = 0;
    audio.src = url;
    var p = audio.play(); if (p) p.catch(function () { /* reported by 'error' */ });
  }
  function failed() {
    if (!on || !audio.getAttribute('src')) return;
    clearTimeout(retry);
    if (++tries > 4) { off(); told('Das Radio ist gerade nicht erreichbar.'); return; }
    retry = setTimeout(function () { if (on) tune(tries % 2 && station.fallbackUrl ? station.fallbackUrl : station.url); }, tries * 1500);
  }
  function off() {
    on = false; hush();
    label();
  }
  function begin() { on = true; tries = 0; tune(station.url); label(); }

  // One place decides how loud it is; the steps make it fade.
  setInterval(function () {
    if (!on || !audio) return;
    var goal = silent && Date.now() > probeUntil ? 0 : Date.now() < duckUntil ? loud() * 0.3 : loud();
    if (level === goal) return;
    level = goal < level ? Math.max(goal, level - 0.06) : Math.min(goal, level + 0.02);
    audio.volume = level;
  }, 60);
  function hush() { clearTimeout(retry); if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load(); } }
  function ask() { return fetch(from + '/radio').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  // Back from another app: whatever was changed in the radio app since then counts here too.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hush(); return; }
    if (from === null) return;
    ask().then(function (s) {
      if (document.hidden) return;
      var changed = s && (!station || s.savedAt !== station.savedAt);
      if (changed) { station = s; on = s.playing; label(); }
      if (on) setTimeout(function () { if (on && !document.hidden) begin(); }, 1500);
      told();
    });
  });

  return {
    start: function (base, tell) {
      told = tell;
      if (station) return;
      from = base;
      ask().then(function (s) {
        if (!s) return;
        station = s; label();
        // The radio app needs a moment to let go of the loudspeaker.
        if (s.playing) setTimeout(function () { if (!on) { begin(); told(); } }, 1500);
      });
    },
    toggle: function () {
      if (!station) return 'Kein Sender gespeichert. Das Spiel geht auch ohne Radio. Eintragen: gelbe Taste im Menü oder in der Pause.';
      if (on) off(); else begin();
      return on ? '\u266a ' + station.name : 'Radio aus';
    },
    // After a change in the settings: play the new station at once, or none.
    reload: function () {
      off();
      return ask().then(function (s) { station = s; if (s) begin(); label(); });
    },
    address: function () { return station ? station.url : ''; },
    own: function () { return !!(station && station.own); },
    // One step louder or softer. In a pause it can be heard for a moment even where the puzzle needs silence.
    volume: function (by) {
      step = Math.max(0, Math.min(STEPS, step + by));
      try { localStorage.setItem('radio-volume', step); } catch (e) { /* not remembered */ }
      probeUntil = Date.now() + 3000; duckUntil = 0;
      if (on && audio) audio.volume = level = loud();
    },
    setting: function () { return { known: !!station, on: on, step: step, steps: STEPS }; },
    quiet: function (yes, paused) { silent = yes; if (!paused) probeUntil = 0; },
    duck: function () { duckUntil = Date.now() + 1500; },
    // Whether the radio replaces the game's own atmosphere right now.
    heard: function () { return on && !silent; },
    state: function () { return { on: on, silent: silent, level: level, time: audio ? audio.currentTime : 0, ready: audio ? audio.readyState : 0, error: audio && audio.error ? audio.error.code : 0 }; }
  };
}());
