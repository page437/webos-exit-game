'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var key = (new URLSearchParams(location.search).get('k') || '').toUpperCase();
  var token = read('token'), name = read('name');
  var view = null, source = null, lastSign = 0, lastFx = -1, drawn = {}, leftAt = 0, taps = [], tapTimer = 0;
  var caps = { motion: false, mic: false }, tls = null, running = null, loaded = {}, stream = null, asked = false;

  function read(k) { try { return localStorage.getItem('exit-' + k) || ''; } catch (e) { return ''; } }
  function write(k, v) { try { localStorage.setItem('exit-' + k, v); } catch (e) { /* private mode */ } }

  // Texts always go in as text; only the game's own drawings are markup.
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function button(text, cls, fn) { var b = el('button', cls, text); b.onclick = fn; return b; }
  function art(parent, a) {
    if (!a) return;
    if (a.indexOf('<svg') === 0) { var d = el('div'); d.innerHTML = a; parent.appendChild(d); return; }
    var img = el('img'); img.alt = ''; img.src = '/games/' + view.game.id + '/' + a; parent.appendChild(img);
  }

  var toastTimer;
  function toast(text) {
    $('toast').textContent = text; $('toast').className = '';
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { $('toast').className = 'off'; }, 3500);
  }
  function buzz(p) { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* not allowed yet */ } }

  function post(body) {
    return fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || 'Fehler'); return j; }); });
  }
  function act(body) { body.token = token; post(body).catch(function (e) { toast(e.message === 'Failed to fetch' ? 'Keine Verbindung zum Fernseher' : e.message); }); }

  // ---- Connection ---------------------------------------------------------
  // Short gaps are normal in a busy Wi-Fi: only a gap one would notice gets the red bar.
  var lostTimer = null;
  function lost() { if (!lostTimer) lostTimer = setTimeout(function () { $('lost').className = ''; }, 5000); }
  function found() { clearTimeout(lostTimer); lostTimer = null; lastSign = Date.now(); $('lost').className = 'off'; $('lost').textContent = 'Verbindung wird gesucht …'; }
  function connect() {
    if (source) source.close();
    lastSign = Date.now();
    source = new EventSource('/events?token=' + encodeURIComponent(token));
    source.onmessage = function (e) { found(); view = JSON.parse(e.data); update(); };
    source.addEventListener('ping', function () { found(); post({ do: 'beat', token: token }).catch(function () {}); });
    source.onerror = function () {
      lost();
      // A refused token (new game) closes the stream for good.
      if (source.readyState === 2) check();
    };
  }
  function check() {
    fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ do: 'join', key: key, name: '', token: token }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (r) {
        if (!r) gone();
        else if (r.wait) { $('lost').textContent = 'Das Spiel macht Pause. Am Fernseher auf „Weiterspielen“ drücken.'; $('lost').className = ''; setTimeout(check, 2000); }
        else setTimeout(connect, 500);
      })
      .catch(function () { setTimeout(check, 2000); });
  }
  function gone() { if (source) source.close(); source = null; token = ''; write('token', ''); view = null; found(); joinPage(); }
  // Phones cut the connection silently while asleep.
  setInterval(function () { if (source && Date.now() - lastSign > 13000) { lost(); connect(); } }, 2000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && token) connect(); });

  // ---- Pages --------------------------------------------------------------
  // The TV can only offer the sensors on its https address, which phones warn about once.
  function joinPage() {
    if (location.protocol === 'http:' && tls === null) {
      fetch('/info').then(function (r) { return r.json(); }).then(function (j) { tls = j.tls || 0; joinPage(); }).catch(function () { setTimeout(joinPage, 1500); });
      return;
    }
    if (location.protocol === 'http:' && tls && location.search.indexOf('plain') < 0) { securePage(); return; }
    drawn = {};
    $('head').className = 'off'; $('vote').className = 'off';
    var m = $('main'); m.innerHTML = '';
    m.appendChild(el('h1', '', 'Willkommen!'));
    var back = el('div', 'box off'); m.appendChild(back); comeBack(back);
    m.appendChild(el('p', '', 'Wie heißt du?'));
    var input = el('input'); input.maxLength = 14; input.value = name; input.autocomplete = 'off';
    m.appendChild(input);
    var msg = el('p', 'msg');
    var go = button('Mitspielen', 'main', function () {
      go.disabled = true;
      enter(input.value).catch(function (e) { msg.textContent = e.message; go.disabled = false; });
    });
    input.onkeydown = function (e) { if (e.key === 'Enter') go.click(); };
    m.appendChild(go); m.appendChild(msg);
    m.appendChild(el('p', 'dim center', 'Tipp: Stell die automatische Bildschirmsperre auf ein paar Minuten, dann schläft dein Handy beim Rätseln nicht ein.'));
  }

  function enter(as) {
    return post({ do: 'join', key: key, name: as }).then(function (r) { name = as.trim(); token = r.token; write('token', token); write('name', name); connect(); });
  }
  // Empty battery, other phone, other browser: one tap on the own name is enough.
  function comeBack(box) {
    if (!document.body.contains(box)) return;
    post({ do: 'away', key: key }).then(function (r) {
      var now = JSON.stringify(r.away);
      if (box.was !== now) {
        box.was = now; box.innerHTML = ''; box.className = r.away.length ? 'box' : 'box off';
        box.appendChild(el('b', '', 'Warst du schon dabei? Tipp auf deinen Namen:'));
        r.away.forEach(function (p) {
          var b = button(p.name, '', function () { b.disabled = true; enter(p.name).catch(function (e) { toast(e.message); b.disabled = false; }); });
          b.style.cssText = 'width:100%;margin-top:12px;border-left:12px solid ' + p.color; box.appendChild(b);
        });
      }
    }).catch(function () {}).then(function () { setTimeout(function () { comeBack(box); }, 3000); });
  }

  function securePage() {
    var m = $('main'); m.innerHTML = ''; $('head').className = 'off';
    m.appendChild(el('h1', '', 'Willkommen!'));
    m.appendChild(el('p', '', 'Für dieses Abenteuer darf dein Handy geneigt, geschüttelt und angepustet werden. Dafür brauchen wir die sichere Seite des Fernsehers.'));
    var b = el('div', 'box');
    b.appendChild(el('b', '', 'Gleich kommt einmal eine Warnung. Das ist normal:'));
    b.appendChild(el('p', '', 'Der Fernseher hat seinen Ausweis selbst gemacht. Alles bleibt in eurem WLAN.'));
    b.appendChild(el('p', '', 'Android: „Erweitert“, dann „Weiter zu …“\niPhone: „Details einblenden“, dann „diese Website besuchen“'));
    m.appendChild(b);
    m.appendChild(button('Zur sicheren Seite', 'main', function () { location.href = 'https://' + location.hostname + ':' + tls + '/?k=' + key; }));
    var skip = button('Ohne Sensoren mitspielen', '', function () { location.href = '/?plain=1&k=' + key; }); skip.style.cssText = 'width:100%;margin-top:14px';
    m.appendChild(skip);
  }

  // ---- Sensors ------------------------------------------------------------
  var tilt = { x: 0, y: 0 }, jolt = 0, zero = null;
  function onTilt(e) { if (e.gamma === null || e.beta === null) return; caps.motion = true; if (!zero) zero = Math.max(0, Math.min(60, e.beta)); tilt = { x: Math.max(-1, Math.min(1, e.gamma / 28)), y: Math.max(-1, Math.min(1, (e.beta - zero) / 25)) }; }
  function onMove(e) { var a = e.acceleration, g = e.accelerationIncludingGravity, v = 0; if (a && a.x !== null) v = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z); else if (g && g.x !== null) v = Math.abs(Math.sqrt(g.x * g.x + g.y * g.y + g.z * g.z) - 9.81); jolt = Math.max(jolt * 0.9, v); }
  var meter = null;
  function sensors() {
    asked = true; ear();
    if (navigator.wakeLock) { var awake = function () { navigator.wakeLock.request('screen').catch(function () {}); }; awake(); document.addEventListener('visibilitychange', function () { if (!document.hidden) awake(); }); }
    var ask = function (E) { return E && E.requestPermission ? E.requestPermission().catch(function () { return 'denied'; }) : Promise.resolve('granted'); };
    // iPhones only allow this question directly after a tap.
    var motion = Promise.all([ask(window.DeviceOrientationEvent), ask(window.DeviceMotionEvent)]).then(function () { window.addEventListener('deviceorientation', onTilt); window.addEventListener('devicemotion', onMove); });
    var mic = !navigator.mediaDevices ? Promise.resolve() : navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (s) {
      stream = s; var c = ear(), n = c.createAnalyser(), d; n.fftSize = 512; c.createMediaStreamSource(s).connect(n); d = new Uint8Array(n.fftSize); caps.mic = true;
      meter = function () { n.getByteTimeDomainData(d); var t = 0; for (var i = 0; i < d.length; i++) { var x = (d[i] - 128) / 128; t += x * x; } return Math.sqrt(t / d.length); };
    }).catch(function () {});
    return Promise.all([motion, mic]).then(function () { return new Promise(function (r) { setTimeout(r, 900); }); });
  }

  // ---- Sound on the phone --------------------------------------------------
  var audio = null;
  function ear() { var C = window.AudioContext || window.webkitAudioContext; if (!audio && C) audio = new C(); if (audio && audio.state === 'suspended') audio.resume(); return audio; }
  function tone(freq, at, length, volume, type) { var c = ear(); if (!c) return; var t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type || 'sine'; o.frequency.value = freq; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(volume || 0.4, t + 0.01); g.gain.setValueAtTime(volume || 0.4, t + Math.max(0.011, length - 0.02)); g.gain.exponentialRampToValueAtTime(0.0001, t + length); o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + length + 0.02); }

  // Sound and microphone of a phone need silence: the radio on the TV pauses by itself.
  var earAt = 0;
  function needEar() { if (Date.now() - earAt < 5000) return; earAt = Date.now(); post({ do: 'ear', live: true, token: token }).catch(function () {}); }

  // ---- Mini games a game brings along (games/<id>/phone.js) ----------------
  window.PhoneGame = {};
  function custom(step) {
    var id = view.game.id;
    if (!loaded[id]) { loaded[id] = 1; var s = el('script'); s.src = '/games/' + id + '/phone.js'; s.onload = function () { if (view) update(); }; s.onerror = function () { loaded[id] = 0; }; document.body.appendChild(s); }
    // Keeps the places in order while the game's file is still loading.
    ['lock', 'code'].forEach(function (x) { if (!$(x)) { var h = el('div'); h.id = x; $('main').appendChild(h); drawn[x] = null; } });
    var mod = window.PhoneGame[step.lock.module];
    if (!mod) return;
    part('lock', step.key, function (b) {
      try {
        running = mod(b, step.m, { el: el, button: button, buzz: buzz, tone: function (f, at, l, v, t) { needEar(); tone(f, at, l, v, t); }, caps: caps, token: function () { return token; }, toast: toast,
          act: act, live: function (body) { body.live = true; act(body); }, tilt: function () { return tilt; }, level: function () { return tilt.x; }, center: function () { zero = null; },
          jolt: function () { return jolt; }, loud: function () { needEar(); return meter ? meter() : 0; }, me: view.me }) || null;
      } catch (e) { console.error(e); running = null; b.innerHTML = ''; b.appendChild(el('p', 'dim', 'Hier klemmt etwas. Am Fernseher hilft: Pause-Taste, dann „Notfall: Rätsel überspringen“.')); }
    });
    try { if (running && running.update) running.update(step.m); } catch (e) { console.error(e); }
    if (step.lock.code) { step.lock.type = 'code'; codeInput(step); }
  }

  // Redraws a part only when its content changed, so typing is never interrupted.
  function part(id, data, draw) {
    var text = JSON.stringify(data);
    var box = $(id);
    if (!box) { box = el('div'); box.id = id; $('main').appendChild(box); drawn[id] = null; }
    if (drawn[id] === text) return;
    drawn[id] = text; box.innerHTML = '';
    draw(box);
  }

  function people(box) {
    var p = el('div', 'people');
    view.players.forEach(function (x) { var s = el('span', x.here ? '' : 'away', x.name); s.style.background = x.color; p.appendChild(s); });
    box.appendChild(p);
  }
  function who(id) { var p = view.players.find(function (x) { return x.id === id; }); return p ? p.name : ''; }

  var page = '';
  function update() {
    if (view.phase === 'gone' || view.phase === 'menu') { gone(); return; }
    var t = view.game && view.game.theme;
    if (t) ['accent', 'bg1', 'bg2'].forEach(function (k) { if (t[k]) document.documentElement.style.setProperty('--' + k, t[k]); });
    leftAt = Date.now() + (view.leftMs || 0);
    var step = view.step;
    var now = view.phase + (step ? step.key + step.type + (step.solved ? 'x' : '') + (step.stage || '') : '') + (view.paused ? 'p' : '');
    if (now !== page) { page = now; if (running && running.stop) running.stop(); running = null; $('main').innerHTML = ''; drawn = {}; taps = []; window.scrollTo(0, 0); }
    header(); effects(); vote();
    if (view.paused) part('a', 1, function (b) { b.className = 'center'; b.appendChild(el('h1', '', 'Pause')); b.appendChild(el('p', '', 'Am Fernseher geht es weiter.')); });
    else if (view.phase === 'lobby') lobby();
    else if (view.phase === 'end') end();
    else if (step.type === 'split') groups(step);
    else if (step.type === 'puzzle') (step.solved ? solved : puzzle)(step);
    else part('a', [step.key, step.page], function (b) {
      b.className = 'center';
      b.appendChild(el('h1', '', step.title || view.game.title));
      b.appendChild(el('p', '', step.type === 'break' ? 'Pause! Die Uhr steht.' : 'Schaut zum Fernseher.'));
      b.appendChild(button('Weiter', 'main', function () { act({ do: 'next' }); }));
    });
  }

  function header() {
    var show = view.phase === 'play';
    $('head').className = show ? '' : 'off';
    if (show && !$('clock')) { $('head').innerHTML = '<span id="clock"></span><span id="points"></span>'; }
    if (show) $('points').textContent = view.noScore ? '' : view.score + ' Punkte';
    clock();
  }
  function clock() {
    if (!$('clock') || !view) return;
    var ms = view.leftMs === undefined ? view.playedMs + (view.running ? Date.now() - leftAt : 0) : view.running ? leftAt - Date.now() : view.leftMs;
    var s = Math.floor(Math.abs(ms) / 1000);
    $('clock').textContent = (ms < 0 ? '+' : '') + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2);
    $('clock').style.color = ms < 0 ? '#ff9c8f' : '';
  }
  setInterval(clock, 500);

  function effects() {
    var fresh = view.fx.filter(function (f) { return f.n > lastFx; });
    if (lastFx >= 0) fresh.forEach(function (f) {
      if (f.type === 'wrong') buzz([90, 60, 90]);
      if (f.type === 'solved') buzz([40, 40, 40, 40, 200]);
      if (f.type === 'novote' || f.type === 'join') toast(f.text);
      if (f.type === 'miss' && f.player === view.me) toast('Der Takt passt noch nicht ganz.');
      if (f.type === 'hint') { toast('Neuer Tipp!'); buzz(60); }
    });
    lastFx = view.fxn;
  }

  function vote() {
    var v = view.step && view.step.vote;
    var box = $('vote');
    box.className = v ? '' : 'off';
    if (!v) return;
    var n = view.step.nextHint, voted = v.yes.concat(v.no).indexOf(view.me) >= 0;
    box.innerHTML = '';
    box.appendChild(el('b', '', v.by + (n.resolve ? ' möchte das Rätsel auflösen' + (view.noScore ? '' : ' (keine Punkte)') : ' möchte Tipp ' + n.number + (view.noScore || !n.cost ? '' : ' (−' + n.cost + ' Punkte)'))));
    box.appendChild(el('p', '', v.yes.length + ' von ' + v.needed + ' nötigen Ja-Stimmen'));
    if (voted) return;
    var d = el('div');
    d.appendChild(button('Ja', '', function () { act({ do: 'vote', yes: true }); }));
    d.appendChild(button('Nein', '', function () { act({ do: 'vote', yes: false }); }));
    box.appendChild(d);
  }

  function lobby() {
    part('a', view.players, function (b) {
      b.className = 'center';
      b.appendChild(el('h1', '', view.game.title));
      b.appendChild(el('p', '', 'Du bist dabei, ' + who(view.me) + '!'));
      people(b);
      b.appendChild(el('p', 'dim', 'Wenn alle da sind, startet ihr das Spiel mit der Fernbedienung.'));
      b.appendChild(button('Verlassen', '', function () { act({ do: 'leave' }); }));
    });
    sensorBox();
  }

  function sensorBox() {
    part('sensors', [asked, caps], function (b) {
      b.className = 'box center';
      if (!asked) {
        b.appendChild(el('p', '', 'Schalte jetzt Ton und Sensoren ein. Erlaube bitte Bewegung und Mikrofon. Es wird nichts aufgenommen.'));
        b.appendChild(button('Ton und Sensoren einschalten', 'main', function () { sensors().then(function () { if (view) update(); }); tone(660, 0, 0.15); tone(880, 0.16, 0.25); }));
      } else {
        b.appendChild(el('p', '', 'Dein Handy kann:'));
        [['Bewegung', caps.motion], ['Mikrofon', caps.mic], ['Vibration', !!navigator.vibrate]].forEach(function (x) { b.appendChild(el('p', x[1] ? '' : 'dim', (x[1] ? '✓ ' : '– ') + x[0])); });
        b.appendChild(el('p', 'dim', 'Was fehlt, geht später auch mit dem Finger. Kein Ton gehört? Beim iPhone den Schalter an der Seite prüfen.'));
      }
    });
  }
  function notebook() {
    var n = view.notes || [];
    part('notes', n, function (b) {
      if (!n.length) return;
      var d = el('details', 'box'), s = el('summary', '', 'Notizbuch (' + n.length + ')'), g = el('div', 'notes'); d.appendChild(s);
      n.forEach(function (x) { var i = el('span'); i.innerHTML = x; g.appendChild(i); }); d.appendChild(g); b.appendChild(d);
    });
  }

  // The team splits up, or is back together.
  function groups(step) {
    part('a', [step.stage, view.split], function (b) {
      b.className = 'center'; b.appendChild(el('h1', '', step.title));
      if (step.stage === 'brief') {
        b.appendChild(el('p', '', 'Du gehst hierhin:')); b.appendChild(el('h2', 'place', view.split.place || 'zu einer Gruppe'));
        b.appendChild(el('p', '', view.split.with.length ? 'zusammen mit ' + view.split.with.join(' und ') : 'ganz allein'));
        b.appendChild(el('p', 'dim', 'Setzt euch zusammen. Ihr dürft auch mit den anderen reden!'));
      } else b.appendChild(el('p', '', step.text));
      b.appendChild(button(step.stage === 'brief' ? 'Los geht’s' : 'Weiter', 'main', function () { act({ do: 'next' }); }));
    });
  }
  function groupBox() {
    var g = view.split;
    part('group', g || 0, function (b) {
      if (!g) return;
      b.appendChild(el('p', 'group', g.place + (g.with.length ? ' · mit ' + g.with.join(', ') : '')));
      if (g.walk) b.appendChild(button('Hinübergehen: ' + g.walk, '', function () { act({ do: 'switch' }); }));
      if (g.help) { var h = el('div', 'box hint'); h.appendChild(el('b', '', 'Du kommst als Verstärkung:')); h.appendChild(el('p', '', g.help)); b.appendChild(h); }
      g.cards.forEach(function (c) { var d = el('div', 'card'); d.appendChild(el('b', 't', c.title)); d.appendChild(el('p', '', c.text)); art(d, c.art); b.appendChild(d); });
    });
  }

  function puzzle(step) {
    if (!asked) sensorBox(); else if ($('sensors')) $('sensors').className = 'off';
    part('a', [step.title, step.task], function (b) { b.appendChild(el('h2', '', step.title)); if (step.task) b.appendChild(el('p', '', step.task)); });
    groupBox();
    part('cards', step.cards, function (b) {
      if (step.cards.length) b.appendChild(el('p', 'dim', 'Nur du siehst das:'));
      step.cards.forEach(function (c) {
        var d = el('div', 'card');
        if (c.title) d.appendChild(el('b', 't', c.title));
        if (c.text) d.appendChild(el('p', '', c.text));
        art(d, c.art); b.appendChild(d);
      });
    });
    if (step.lock.type === 'custom') custom(step); else locks[step.lock.type](step);
    part('msg', step.message, function (b) { b.appendChild(el('p', 'msg', step.message)); });
    part('hints', [step.hints, step.nextHint, step.offer, !!step.vote], function (b) {
      step.hints.forEach(function (h, i) { var d = el('div', 'box hint'); d.appendChild(el('b', '', 'Tipp ' + (i + 1))); d.appendChild(el('p', '', h)); b.appendChild(d); });
      if (step.offer) b.appendChild(el('p', 'center', 'Kommt ihr nicht weiter? Dann holt euch ruhig einen Tipp.'));
      var n = step.nextHint;
      var ask = button(n.resolve ? 'Rätsel auflösen' + (view.noScore ? '' : ' (keine Punkte)') : 'Tipp ' + n.number + ' holen' + (view.noScore || !n.cost ? '' : ' (−' + n.cost + ')'), step.offer ? 'offer' : '', function () { act({ do: 'ask' }); });
      ask.style.width = '100%'; ask.disabled = !!step.vote;
      b.appendChild(ask);
    });
    notebook();
  }

  function codeInput(step) {
      part('code', [step.key, step.lock], function (b) {
        if (step.lock.prompt) b.appendChild(el('p', '', step.lock.prompt));
        var input = el('input'); input.autocomplete = 'off'; input.maxLength = step.lock.length || 40;
        input.setAttribute('autocapitalize', 'characters');
        if (step.lock.digits) input.inputMode = 'numeric';
        var send = function () { if (!input.value.trim()) return; act({ do: 'code', text: input.value }); input.value = ''; };
        input.onkeydown = function (e) { if (e.key === 'Enter') { send(); input.blur(); } };
        b.appendChild(input); b.appendChild(button('Ausprobieren', 'main', send));
      });
  }

  var locks = {
    code: codeInput,
    dials: function (step) {
      part('lock', step.lock, function (b) {
        if (step.lock.prompt) b.appendChild(el('p', '', step.lock.prompt));
        step.lock.mine.forEach(function (d) {
          var row = el('div', 'dial'), mid = el('div');
          mid.appendChild(el('small', '', d.label)); mid.appendChild(el('b', '', d.value));
          row.appendChild(button('◀', '', function () { act({ do: 'turn', index: d.index, by: -1 }); }));
          row.appendChild(mid);
          row.appendChild(button('▶', '', function () { act({ do: 'turn', index: d.index, by: 1 }); }));
          b.appendChild(row);
        });
        if (!step.lock.mine.length) b.appendChild(el('p', 'dim', 'Du hast gerade kein Rad. Hilf den anderen!'));
        b.appendChild(button('Hebel ziehen', 'main', function () { act({ do: 'check' }); }));
      });
    },
    sequence: function (step) {
      part('lock', step.lock, function (b) {
        if (step.lock.prompt) b.appendChild(el('p', '', step.lock.prompt));
        b.appendChild(el('p', 'center', step.lock.done + ' von ' + step.lock.of));
        var keys = el('div', 'keys');
        step.lock.mine.forEach(function (x) {
          var k = button('', '', function () { act({ do: 'press', index: x.index }); });
          art(k, x.art); if (x.label) k.appendChild(el('span', '', x.label));
          keys.appendChild(k);
        });
        b.appendChild(keys);
      });
    },
    hold: function (step) {
      part('lock', step.key, function (b) {
        if (step.lock.prompt) b.appendChild(el('p', '', step.lock.prompt));
        var pad = el('button', 'pad', 'Gedrückt halten');
        var set = function (down) { return function (e) { e.preventDefault(); pad.className = 'pad' + (down ? ' on' : ''); act({ do: 'hold', down: down }); }; };
        pad.addEventListener('pointerdown', set(true));
        pad.addEventListener('pointerup', set(false));
        pad.addEventListener('pointercancel', set(false));
        pad.oncontextmenu = function (e) { e.preventDefault(); };
        b.appendChild(pad); var s = el('p', 'center'); s.id = 'held'; b.appendChild(s);
      });
      $('held').textContent = step.lock.holding.length + ' von ' + view.players.filter(function (p) { return p.here; }).length + ' halten';
    },
    rhythm: function (step) {
      part('lock', step.key, function (b) {
        if (step.lock.prompt) b.appendChild(el('p', '', step.lock.prompt));
        var pad = el('button', 'pad', 'Klopfen'); pad.id = 'pad';
        pad.addEventListener('pointerdown', function (e) {
          e.preventDefault(); buzz(20); pad.className = 'pad on'; setTimeout(function () { mark(step); }, 90);
          var t = performance.now(); taps.push(t); clearTimeout(tapTimer);
          if (taps.length >= step.lock.taps) {
            act({ do: 'taps', gaps: taps.slice(1).map(function (x, i) { return x - taps[i]; }) }); taps = [];
          } else tapTimer = setTimeout(function () { taps = []; mark(step); }, 2500);
        });
        pad.oncontextmenu = function (e) { e.preventDefault(); };
        b.appendChild(pad); var s = el('p', 'center'); s.id = 'held'; b.appendChild(s);
      });
      mark(step);
    }
  };
  function mark() {
    var step = view.step;
    if (!$('pad') || !step || !step.lock) return;
    var ok = step.lock.passed.indexOf(view.me) >= 0;
    $('pad').className = 'pad' + (ok ? ' ok' : '');
    $('pad').textContent = ok ? 'Geschafft!' : 'Klopfen';
    $('held').textContent = ok ? 'Jetzt fehlen: ' + (view.players.filter(function (p) { return p.here && step.lock.passed.indexOf(p.id) < 0; }).map(function (p) { return p.name; }).join(', ') || 'niemand')
      : taps.length + ' von ' + step.lock.taps + ' Schlägen';
  }

  function solved(step) {
    part('a', step.key, function (b) {
      b.className = 'center';
      b.appendChild(el('h1', '', step.resolved ? 'Aufgelöst' : 'Geschafft!'));
      b.appendChild(el('p', '', step.resolved ? step.solution : view.noScore ? '' : '+' + step.points + ' Punkte'));
      if (step.success) b.appendChild(el('p', 'dim', step.success));
      b.appendChild(button(view.split && view.split.last ? 'Weiter: den anderen helfen' : 'Weiter', 'main', function () { act({ do: 'next' }); }));
    });
  }

  function end() {
    part('a', view.end, function (b) {
      b.className = 'center';
      b.appendChild(el('h1', '', view.end.rank));
      if (!view.noScore) b.appendChild(el('h2', '', view.end.total + ' Punkte'));
      people(b);
      b.appendChild(el('p', 'dim', 'Danke fürs Mitspielen!'));
      b.appendChild(el('p', 'dim', 'created by page437 with assistance from Claude'));
    });
  }

  if (token) check(); else joinPage();
}());
