'use strict';
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var key = (new URLSearchParams(location.search).get('k') || '').toUpperCase();
  var token = read('token'), name = read('name');
  var view = null, source = null, lastSign = 0, lastFx = -1, drawn = {}, leftAt = 0, taps = [], tapTimer = 0;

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
  function connect() {
    if (source) source.close();
    lastSign = Date.now();
    source = new EventSource('/events?token=' + encodeURIComponent(token));
    source.onmessage = function (e) { lastSign = Date.now(); $('lost').className = 'off'; view = JSON.parse(e.data); update(); };
    source.addEventListener('ping', function () { lastSign = Date.now(); $('lost').className = 'off'; });
    source.onerror = function () {
      $('lost').className = '';
      // A refused token (new game) closes the stream for good.
      if (source.readyState === 2) check();
    };
  }
  function check() {
    fetch('/api', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ do: 'join', key: key, name: '', token: token }) })
      .then(function (r) { if (r.ok) setTimeout(connect, 500); else gone(); })
      .catch(function () { setTimeout(check, 2000); });
  }
  function gone() { if (source) source.close(); source = null; token = ''; write('token', ''); view = null; $('lost').className = 'off'; joinPage(); }
  // Phones cut the connection silently while asleep.
  setInterval(function () { if (source && Date.now() - lastSign > 20000) { $('lost').className = ''; connect(); } }, 3000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden && token) connect(); });

  // ---- Pages --------------------------------------------------------------
  function joinPage() {
    drawn = {};
    $('head').className = 'off'; $('vote').className = 'off';
    var m = $('main'); m.innerHTML = '';
    m.appendChild(el('h1', '', 'Willkommen!'));
    m.appendChild(el('p', '', 'Wie heißt du?'));
    var input = el('input'); input.maxLength = 14; input.value = name; input.autocomplete = 'off';
    m.appendChild(input);
    var msg = el('p', 'msg');
    var go = button('Mitspielen', 'main', function () {
      go.disabled = true;
      post({ do: 'join', key: key, name: input.value }).then(function (r) {
        name = input.value.trim(); token = r.token; write('token', token); write('name', name); connect();
      }).catch(function (e) { msg.textContent = e.message; go.disabled = false; });
    });
    input.onkeydown = function (e) { if (e.key === 'Enter') go.click(); };
    m.appendChild(go); m.appendChild(msg);
    m.appendChild(el('p', 'dim center', 'Tipp: Stell die automatische Bildschirmsperre auf ein paar Minuten, dann schläft dein Handy beim Rätseln nicht ein.'));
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
    var now = view.phase + (step ? step.key + step.type + (step.solved ? 'x' : '') : '') + (view.paused ? 'p' : '');
    if (now !== page) { page = now; $('main').innerHTML = ''; drawn = {}; taps = []; window.scrollTo(0, 0); }
    header(); effects(); vote();
    if (view.paused) part('a', 1, function (b) { b.className = 'center'; b.appendChild(el('h1', '', 'Pause')); b.appendChild(el('p', '', 'Am Fernseher geht es weiter.')); });
    else if (view.phase === 'lobby') lobby();
    else if (view.phase === 'end') end();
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
    if (show) $('points').textContent = view.score + ' Punkte';
    clock();
  }
  function clock() {
    if (!$('clock') || !view) return;
    var ms = view.running ? leftAt - Date.now() : view.leftMs;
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
    lastFx = view.fx.length ? view.fx[view.fx.length - 1].n : 0;
  }

  function vote() {
    var v = view.step && view.step.vote;
    var box = $('vote');
    box.className = v ? '' : 'off';
    if (!v) return;
    var n = view.step.nextHint, voted = v.yes.concat(v.no).indexOf(view.me) >= 0;
    box.innerHTML = '';
    box.appendChild(el('b', '', v.by + (n.resolve ? ' möchte das Rätsel auflösen (keine Punkte)' : ' möchte Tipp ' + n.number + ' (−' + n.cost + ' Punkte)')));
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
  }

  function puzzle(step) {
    part('a', [step.title, step.task], function (b) { b.appendChild(el('h2', '', step.title)); if (step.task) b.appendChild(el('p', '', step.task)); });
    part('cards', step.cards, function (b) {
      if (step.cards.length) b.appendChild(el('p', 'dim', 'Nur du siehst das:'));
      step.cards.forEach(function (c) {
        var d = el('div', 'card');
        if (c.title) d.appendChild(el('b', 't', c.title));
        if (c.text) d.appendChild(el('p', '', c.text));
        art(d, c.art); b.appendChild(d);
      });
    });
    locks[step.lock.type](step);
    part('msg', step.message, function (b) { b.appendChild(el('p', 'msg', step.message)); });
    part('hints', [step.hints, step.nextHint, step.offer, !!step.vote], function (b) {
      step.hints.forEach(function (h, i) { var d = el('div', 'box hint'); d.appendChild(el('b', '', 'Tipp ' + (i + 1))); d.appendChild(el('p', '', h)); b.appendChild(d); });
      if (step.offer) b.appendChild(el('p', 'center', 'Kommt ihr nicht weiter? Dann holt euch ruhig einen Tipp.'));
      var n = step.nextHint;
      var ask = button(n.resolve ? 'Rätsel auflösen (keine Punkte)' : 'Tipp ' + n.number + ' holen (−' + n.cost + ')', step.offer ? 'offer' : '', function () { act({ do: 'ask' }); });
      ask.style.width = '100%'; ask.disabled = !!step.vote;
      b.appendChild(ask);
    });
  }

  var locks = {
    code: function (step) {
      part('lock', [step.key, step.lock], function (b) {
        if (step.lock.prompt) b.appendChild(el('p', '', step.lock.prompt));
        var input = el('input'); input.autocomplete = 'off'; input.maxLength = step.lock.length || 40;
        input.setAttribute('autocapitalize', 'characters');
        if (step.lock.digits) input.inputMode = 'numeric';
        var send = function () { if (!input.value.trim()) return; act({ do: 'code', text: input.value }); input.value = ''; };
        input.onkeydown = function (e) { if (e.key === 'Enter') { send(); input.blur(); } };
        b.appendChild(input); b.appendChild(button('Ausprobieren', 'main', send));
      });
    },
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
      b.appendChild(el('p', '', step.resolved ? step.solution : '+' + step.points + ' Punkte'));
      if (step.success) b.appendChild(el('p', 'dim', step.success));
      b.appendChild(button('Weiter', 'main', function () { act({ do: 'next' }); }));
    });
  }

  function end() {
    part('a', view.end, function (b) {
      b.className = 'center';
      b.appendChild(el('h1', '', view.end.rank));
      b.appendChild(el('h2', '', view.end.total + ' Punkte'));
      people(b);
      b.appendChild(el('p', 'dim', 'Danke fürs Mitspielen!'));
      b.appendChild(el('p', 'dim', 'created with claude.ai by page437'));
    });
  }

  if (token) check(); else joinPage();
}());
