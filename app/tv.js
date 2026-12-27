'use strict';
(function () {
  var VERSION = '0.5.0', PORT = 8437;
  var $ = function (id) { return document.getElementById(id); };
  // Installed app: file://. During development the service serves this page itself.
  var base = location.protocol === 'file:' ? 'http://127.0.0.1:' + PORT : '';
  var view = null, source = null, sel = 0, page = '', drawn = {}, lastFx = -1, leftAt = 0, bannerTimer = 0, menu = null, bridge = null, lastSign = 0, warned = false;
  $('credit').textContent = 'Version ' + VERSION + ' · created by page437 with assistance from Claude';

  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function art(parent, a, wide) {
    if (!a) return;
    var d = el('div', 'art' + (wide ? ' wide' : ''));
    if (a.indexOf('<svg') === 0) d.innerHTML = a;
    else { var img = el('img'); img.src = base + '/games/' + view.game.id + '/' + a; d.appendChild(img); }
    parent.appendChild(d);
  }
  function banner(text, bad) {
    $('banner').textContent = text; $('banner').className = bad ? 'bad' : '';
    clearTimeout(bannerTimer); bannerTimer = setTimeout(function () { $('banner').className = 'off'; }, 5000);
  }
  function act(body) {
    body.tv = true;
    fetch(base + '/api', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }).then(function (j) { if (j.error) banner(j.error, true); })
      .catch(function () { banner('Der Spieldienst antwortet nicht.', true); });
  }

  // ---- Service and connection ---------------------------------------------
  // The service lives only as long as this subscription, that is, this app.
  function startService() {
    if (!window.PalmServiceBridge) { connect(); radio(); return; }
    bridge = new window.PalmServiceBridge();
    bridge.onservicecallback = function (text) {
      var r = {}; try { r = JSON.parse(text); } catch (e) { /* handled below */ }
      if (r.port) { PORT = r.port; base = 'http://127.0.0.1:' + PORT; connect(); radio(); }
      else message('Der Spieldienst startet nicht.', r.errorText || text);
    };
    bridge.call('luna://io.github.page437.exitgame.service/start', JSON.stringify({ subscribe: true }));
  }
  function radio() { Radio.start(base, function (text) { if (text) banner(text); if (view) update(); if (menu && !menu.field) drawMenu(); }); }
  function connect() {
    if (source) source.close();
    lastSign = Date.now();
    source = new EventSource(base + '/events');
    source.onmessage = function (e) { lastSign = Date.now(); view = JSON.parse(e.data); update(); };
    source.addEventListener('ping', function () { lastSign = Date.now(); });
  }
  setInterval(function () { if (source && Date.now() - lastSign > 20000) connect(); }, 4000);
  function message(title, text) { $('main').innerHTML = ''; $('main').appendChild(el('h2', '', title)); $('main').appendChild(el('p', 'dim', text)); }

  // ---- Drawing ------------------------------------------------------------
  function part(id, data, draw) {
    var text = JSON.stringify(data), box = $(id);
    if (!box) { box = el('div'); box.id = id; $('main').appendChild(box); drawn[id] = null; }
    if (drawn[id] === text) return;
    drawn[id] = text; box.innerHTML = ''; draw(box);
  }
  var STUCK = 'Hier klemmt etwas. Pause-Taste, dann „Notfall: Rätsel überspringen“.';
  function qrCode() {
    var qr = el('div', 'qr'), code = window.qrcode(0, 'M'); code.addData(view.url); code.make();
    qr.innerHTML = code.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); return qr;
  }
  function people() {
    var p = el('div', 'people');
    view.players.forEach(function (x) { var s = el('span', x.here ? '' : 'away', x.name + (x.here ? '' : ' (Handy weg)')); s.style.background = x.color; p.appendChild(s); });
    if (view.phase === 'play' && view.players.some(function (x) { return !x.here; })) p.appendChild(el('em', 'dim', 'Wieder rein: Pause-Taste oder Rot zeigt den QR-Code'));
    return p;
  }
  function foot(text) { part2('foot', [text, view.phase === 'play' && view.players], function (b) { if (view.phase === 'play' && !text) b.appendChild(people()); else b.appendChild(el('span', 'dim', text)); }); }
  function part2(id, data, draw) { var t = JSON.stringify(data); if (drawn['#' + id] === t) return; drawn['#' + id] = t; $(id).innerHTML = ''; draw($(id)); }

  function update() {
    var theme = (view.game && view.game.theme) || {};
    ['accent', 'bg1', 'bg2'].forEach(function (k) { if (theme[k]) document.documentElement.style.setProperty('--' + k, theme[k]); else document.documentElement.style.removeProperty('--' + k); });
    leftAt = Date.now() + (view.leftMs || 0);
    var step = view.step;
    var now = view.phase + (step ? step.key + '-' + (step.page || 0) + (step.solved ? 'x' : '') + (step.stage || '') : '');
    if (now !== page) {
      page = now; drawn = {}; $('banner').className = 'off'; if (running && running.stop) running.stop(); running = null; panels.forEach(function (x) { if (x.run && x.run.stop) x.run.stop(); }); panels = [];
      var fresh = $('main').cloneNode(false); fresh.className = ''; $('main').parentNode.replaceChild(fresh, $('main'));   // Restarts the fade-in.
    }
    $('head').className = view.phase === 'play' ? '' : 'off';
    if (view.phase === 'play') { $('left').textContent = (step.chapter || view.game.title) + '  ·  ' + view.progress.done + '/' + view.progress.of; $('points').textContent = view.noScore ? '' : view.score + ' Punkte'; }
    Sky.fireworks(view.phase === 'end' && view.end.effect === 'fireworks');
    Radio.quiet(!!(step && step.quiet), view.paused);
    Sound.atmosphere(view.phase === 'menu' || Radio.heard() ? null : theme.music ? base + '/games/' + view.game.id + '/' + theme.music : '');
    effects(); clock();
    screens[view.phase](step);
    if (view.phase === 'menu' && menu && !menu.field) closeMenu();
    if (view.paused && !menu) pauseMenu();
    if (!view.paused && menu && menu.pause) closeMenu();
  }

  function clock() {
    if (!view || view.phase !== 'play') return;
    var ms = view.leftMs === undefined ? view.playedMs + (view.running ? Date.now() - leftAt : 0) : view.running ? leftAt - Date.now() : view.leftMs, s = Math.floor(Math.abs(ms) / 1000);
    $('clock').textContent = (ms < 0 ? '+' : '') + Math.floor(s / 60) + ':' + ('0' + s % 60).slice(-2);
    $('clock').className = ms < 0 ? 'late' : '';
    if (view.running && ms < 0 && !warned) { warned = true; Sound.play('alarm'); banner('Die Zeit ist um! Ihr könnt weiterspielen, nur der Zeitbonus ist weg.'); }
    if (ms > 0) warned = false;
  }
  setInterval(clock, 500);

  function effects() {
    var fresh = view.fx.filter(function (f) { return f.n > lastFx; });
    if (lastFx >= 0) fresh.forEach(function (f) {
      Sound.play(f.type === 'miss' ? 'novote' : f.type);
      if (f.type === 'wrong') { banner(f.text, true); var m = $('main'); m.className = ''; void m.offsetWidth; m.className = 'shake'; }
      else if (f.text && f.type !== 'hint') banner(f.text);
      if (f.type === 'hint') banner('Neuer Tipp!');
    });
    lastFx = view.fxn;
  }

  var screens = {
    menu: function () {
      var items = menuItems();
      sel = Math.min(sel, Math.max(0, items.length - 1));
      part('a', [items, sel], function (b) {
        b.appendChild(el('h1', '', 'Exit-Game'));
        b.appendChild(el('p', 'sub', items.length ? 'Welches Abenteuer soll es sein?' : 'Es ist kein Spiel installiert.'));
        var row = el('div', 'row'); row.style.marginTop = '50px';
        items.forEach(function (g, i) {
          var t = el('div', 'tile' + (i === sel ? ' sel' : '')); t.appendChild(el('h2', '', g.title)); t.appendChild(el('p', '', g.subtitle || ''));
          if (g.minutes) t.appendChild(el('p', 'dim', g.players + ' Personen' + (g.minutes ? ' · ' + g.minutes + ' Minuten' : '')));
          row.appendChild(t);
        });
        b.appendChild(row);
      });
      foot('Pfeiltasten: auswählen   ·   OK: starten   ·   Gelb: Radio einstellen   ·   Zurück: beenden');
    },
    lobby: function () {
      part('a', [view.url, view.players], function (b) {
        b.appendChild(el('h1', '', view.game.title));
        var row = el('div', 'row'); row.appendChild(qrCode());
        var side = el('div'); side.style.width = '860px';
        side.appendChild(el('h2', '', 'Scannt den Code mit euren Handys'));
        side.appendChild(el('p', 'dim', 'Alle Handys müssen im selben WLAN sein wie der Fernseher. Oder im Browser eintippen:'));
        side.appendChild(el('p', '', view.url.replace('http://', '')));
        if (view.players.length) side.appendChild(people());
        row.appendChild(side); b.appendChild(row);
      });
      var here = view.players.filter(function (p) { return p.here; }).length;
      foot(here < view.game.minPlayers ? 'Mindestens ' + view.game.minPlayers + ' Personen, ' + here + ' sind da' : 'OK: Spiel starten   ·   Gelb: Radio einstellen   ·   Zurück: anderes Spiel');
    },
    play: function (step) {
      if (step.type === 'split') { split(step); return; }
      if (step.type !== 'puzzle') {
        part('a', [step.key, step.page], function (b) {
          b.className = 'story row'; b.style.flexDirection = 'column';
          b.appendChild(el(step.page ? 'h2' : 'h1', '', step.title)); art(b, step.art); b.appendChild(el('p', 'text', step.text));
          b.querySelectorAll('.row > *').forEach(function (x) { x.style.marginLeft = 0; });
        });
        foot('OK oder „Weiter“ am Handy');
        return;
      }
      if (step.solved) {
        part('a', step.key, function (b) {
          b.appendChild(el('h1', '', step.resolved ? 'Aufgelöst' : 'Geschafft!'));
          if (!step.resolved && !view.noScore) b.appendChild(el('h2', '', '+' + step.points + ' Punkte'));
          b.appendChild(el('p', 'text', step.resolved ? step.solution : step.success));
          if (step.resolved && step.success) b.appendChild(el('p', 'text dim', step.success));
          if (view.photo && step.photo) photo(b);
          var n = view.notes || []; if (n.length && step.note) { var c = el('div', 'note'); c.innerHTML = step.note; b.appendChild(c); }
        });
        foot('OK oder „Weiter“ am Handy');
        return;
      }
      part('a', [step.key, step.text, step.art], function (b) {
        b.appendChild(el('h2', '', step.title)); art(b, step.art, step.wide); if (step.text) b.appendChild(el('p', '', step.text));
      });
      if (step.lock.type === 'custom') { custom(step); }
      else locks[step.lock.type] && locks[step.lock.type](step);
      part('hints', step.hints, function (b) { b.className = 'hints'; step.hints.forEach(function (h) { b.appendChild(el('div', '', h)); }); });
      foot(step.vote ? 'Abstimmung über einen Tipp: ' + step.vote.yes.length + ' von ' + step.vote.needed + ' Ja-Stimmen' : step.offer ? 'Kommt ihr nicht weiter? Am Handy könnt ihr einen Tipp holen.' : '');
    },
    end: function () {
      part('a', view.end, function (b) {
        var e = view.end;
        b.className = 'end' + (view.photo ? ' pic' : '');
        b.appendChild(el('h1', '', e.title)); b.appendChild(el('p', 'text', e.text));
        var row = el('div', 'row'), side = el('div'), table = el('table');
        if (view.photo) photo(side); if (!view.noScore) { side.appendChild(el('p', 'sub', 'Euer Rang')); side.appendChild(el('h2', '', e.rank)); side.appendChild(el('h1', '', e.total)); side.appendChild(el('p', 'dim', 'Punkte' + (e.bonus ? ', davon ' + e.bonus + ' Zeitbonus' : ''))); } side.appendChild(people());
        table.style.fontSize = (e.results.length > 16 ? 19 : e.results.length > 10 ? 22 : 28) + 'px'; e.results.slice(0, 24).forEach(function (r) { var tr = el('tr'); tr.appendChild(el('td', '', r.title)); tr.appendChild(el('td', 'dim', r.resolved ? 'aufgelöst' : r.hints ? r.hints + (r.hints > 1 ? ' Tipps' : ' Tipp') : 'ohne Tipp')); tr.appendChild(el('td', '', view.noScore ? '' : r.points)); table.appendChild(tr); });
        row.appendChild(side); row.appendChild(table); b.appendChild(row);
      });
      foot('Zurück: zum Menü');
    }
  };

  function photo(b) { var i = el('img', 'photo'); i.src = base + '/photo.jpg?n=' + view.photo; b.appendChild(i); }

  // ---- The team splits up: one panel per group ------------------------------
  var panels = [];
  function names(ids) {
    var p = el('div', 'people');
    view.players.forEach(function (x) { if (ids.indexOf(x.id) < 0) return; var s = el('span', x.here ? '' : 'away', x.name); s.style.background = x.color; p.appendChild(s); });
    return p;
  }
  function split(step) {
    if (step.stage !== 'run') {
      part('a', step, function (b) {
        b.className = 'story'; b.appendChild(el('h1', '', step.title)); b.appendChild(el('p', 'text', step.text));
        if (step.stage === 'brief') { var r = el('div', 'panels'); step.tracks.forEach(function (t) { var d = el('div', 'panel'); d.appendChild(el('h2', '', t.place)); d.appendChild(names(t.members)); r.appendChild(d); }); b.appendChild(r); }
        else if (view.notes.length) { var n = el('div', 'note row'); n.innerHTML = view.notes.slice(-step.tracks.length).join(''); b.appendChild(n); }
      });
      foot('OK oder „Weiter“ am Handy');
      return;
    }
    part('a', step.tracks.length, function (b) { b.className = 'panels run'; panels = step.tracks.map(function () { var d = el('div', 'panel'); b.appendChild(d); return { box: d, drawn: '', run: null }; }); });
    step.tracks.forEach(function (t, i) { panel(panels[i], t); });
    foot('Zwei Aufgaben, ein Team: Redet miteinander!');
  }
  // The ready-made locks inside a panel.
  function lights(b, states) { var d = el('div', 'lights'); states.forEach(function (on) { d.appendChild(el('i', on ? 'on' : '')); }); b.appendChild(d); }
  var small = {
    dials: function (b, s) { var d = el('div', 'dials'); s.lock.dials.forEach(function (x) { var c = el('div'); c.appendChild(el('small', '', x.label)); c.appendChild(el('b', '', x.value)); d.appendChild(c); }); b.appendChild(d); },
    sequence: function (b, s) { var on = []; for (var i = 0; i < s.lock.of; i++) on.push(i < s.lock.done); lights(b, on); },
    hold: function (b, s) { var c = el('div', 'charge'), d = el('div'); c.appendChild(d); b.appendChild(c); if (s.lock.charging) { d.style.transitionDuration = s.lock.ms + 'ms'; void d.offsetWidth; c.className = 'charge go'; } },
    rhythm: function (b, s) { if (s.beat) { var d = el('div', 'beat'); b.appendChild(d); beat(s.beat, d); } lights(b, s.lock.passed.map(function () { return true; })); }
  };
  function panel(x, t) {
    var s = t.step, mod = s && !s.solved && s.lock.type === 'custom' ? module(s.lock.module) : null;
    var now = JSON.stringify([s ? [s.key, s.solved, s.hints, s.vote && [s.vote.yes.length, s.vote.needed], s.offer, s.lock] : 0, t.members, view.players, !!mod]);
    if (now !== x.drawn) {
      x.drawn = now; if (x.run && x.run.stop) x.run.stop(); x.run = null;
      var b = x.box; b.innerHTML = ''; b.className = 'panel' + (t.done ? ' done' : '');
      b.appendChild(el('small', '', t.place + (s ? '  ·  ' + (t.at + 1) + ' von ' + t.of : '')));
      if (!s) { b.appendChild(el('h2', '', 'Geschafft!')); b.appendChild(el('p', '', 'Alle helfen jetzt den anderen.')); return; }
      b.appendChild(el('h2', '', s.title)); b.appendChild(el('p', '', s.solved ? (s.resolved ? s.solution : s.success) : s.text));
      if (s.solved) { if (s.note) { var n = el('div', 'note'); n.innerHTML = s.note; b.appendChild(n); } b.appendChild(el('p', 'dim', 'Weiter am Handy')); }
      else {
        art(b, s.art, true);
        if (mod) { var g = el('div', 'game'); b.appendChild(g); x.run = safely(g, mod, s.m, { el: el, sound: Sound.play, players: function () { return view.players; } }) || null; }
        if (small[s.lock.type]) small[s.lock.type](b, s);
        s.hints.forEach(function (h) { b.appendChild(el('p', 'tip', h)); });
        if (s.vote) b.appendChild(el('p', 'dim', 'Abstimmung über einen Tipp: ' + s.vote.yes.length + ' von ' + s.vote.needed));
        else if (s.offer) b.appendChild(el('p', 'dim', 'Am Handy könnt ihr einen Tipp holen.'));
      }
      b.appendChild(names(t.members));
    }
    if (x.run) refresh(x.run, s.m);
  }

  // ---- Mini games a game brings along (games/<id>/tv.js) -------------------
  var running = null, loaded = {};
  window.TVGame = {};
  // A mistake in a game must not take the rest of the screen with it.
  function safely(box, mod, m, api) {
    try { return mod(box, m, api); } catch (e) { console.error(e); box.innerHTML = ''; box.appendChild(el('p', 'dim', STUCK)); return null; }
  }
  function refresh(run, m) { try { if (run.update) run.update(m); } catch (e) { console.error(e); } }
  function module(name) {
    var id = view.game.id;
    if (!loaded[id]) { loaded[id] = 1; window.TVGame = {}; var s = el('script'); s.src = base + '/games/' + id + '/tv.js'; s.onload = function () { loaded[id] = 2; if (view) update(); }; s.onerror = function () { loaded[id] = 0; }; document.body.appendChild(s); }
    return window.TVGame[name];
  }
  function custom(step) {
    if (step.broken) { part('lock', 'broken', function (b) { b.appendChild(el('p', 'dim', STUCK)); }); return; }
    var mod = module(step.lock.module);
    if (!mod) return;
    part('lock', step.key, function (b) { b.className = 'game'; running = safely(b, mod, step.m, { el: el, sound: Sound.play, players: function () { return view.players; } }) || null; });
    if (running) refresh(running, step.m);
  }

  var locks = {
    dials: function (step) { part('lock', step.lock.dials, function (b) { b.className = 'dials'; step.lock.dials.forEach(function (d) { var x = el('div'); x.appendChild(el('small', '', d.label)); x.appendChild(el('b', '', d.value)); b.appendChild(x); }); }); },
    sequence: function (step) { part('lock', step.lock.done, function (b) { b.className = 'lights'; for (var i = 0; i < step.lock.of; i++) b.appendChild(el('i', i < step.lock.done ? 'on' : '')); }); },
    hold: function (step) {
      part('lock', step.lock.charging, function (b) {
        var c = el('div', 'charge'), d = el('div'); c.appendChild(d); b.appendChild(c);
        if (step.lock.charging) { d.style.transitionDuration = step.lock.ms + 'ms'; void d.offsetWidth; c.className = 'charge go'; }
      });
    },
    rhythm: function (step) {
      part('lock', step.key, function (b) { if (step.beat) { var d = el('div', 'beat'); b.appendChild(d); beat(step.beat, d); } });
      part('passed', step.lock.passed, function (b) { b.className = 'lights'; view.players.forEach(function (p) { b.appendChild(el('i', step.lock.passed.indexOf(p.id) >= 0 ? 'on' : '')); }); });
    }
  };
  function beat(gaps, dot) {
    var i = 0;
    var hit = function () {
      if (!document.body.contains(dot)) return;
      if (!view.paused) { Sound.play('beat'); dot.className = 'beat on'; setTimeout(function () { dot.className = 'beat'; }, 130); }
      setTimeout(hit, i < gaps.length ? gaps[i] * 600 : 2600);
      i = i < gaps.length ? i + 1 : 0;
    };
    setTimeout(hit, 900);
  }

  function menuItems() {
    var list = (view.games || []).slice();
    if (view.canResume) list.unshift({ resume: true, title: 'Weiterspielen', subtitle: 'Das letzte Spiel fortsetzen. Einfach die Seite auf den Handys wieder öffnen.' });
    return list;
  }

  // ---- Pause and quit -----------------------------------------------------
  // Left and right change only the radio, wherever a menu is open.
  function volume() {
    var r = Radio.setting(), box = el('div', 'volume');
    if (!r.known) return box;
    if (!r.on) { box.textContent = 'Radio ist aus  ·  Grün: einschalten'; return box; }
    box.appendChild(el('span', '', '◀  Radio leiser'));
    for (var i = 1; i <= r.steps; i++) box.appendChild(el('i', i <= r.step ? 'on' : ''));
    box.appendChild(el('span', '', 'lauter  ▶'));
    return box;
  }
  function turn(k) { if (Radio.setting().on) Radio.volume(k === 39 ? 1 : -1); }
  function openMenu(title, options, pause) { menu = { title: title, options: options, sel: 0, pause: pause }; drawMenu(); }
  function closeMenu() { menu = null; $('ask').className = 'off'; }
  function drawMenu() {
    var b = $('ask'); b.className = ''; b.innerHTML = ''; b.appendChild(el('h2', '', menu.title));
    if (menu.field) b.appendChild(field());
    menu.options.forEach(function (o, i) { b.appendChild(el('div', 'opt' + (i === menu.sel ? ' sel' : ''), o[0])); });
    b.appendChild(volume());
    if (menu.pause && view.url) { var r = el('div', 'rejoin'); r.appendChild(qrCode()); r.appendChild(el('p', 'dim', 'Handy weg oder leer? Scannen und auf den eigenen Namen tippen. Das geht auch mit einem anderen Handy.')); b.appendChild(r); }
  }
  // ---- Radio settings: one line for the address of a stream -----------------
  function field() {
    var box = el('div', 'field'), input = el('input');
    input.type = 'url'; input.value = menu.value; input.placeholder = 'https://…'; input.spellcheck = false;
    input.oninput = function () { menu.value = input.value; };
    input.onfocus = function () { input.className = 'on'; }; input.onblur = function () { input.className = ''; };
    box.appendChild(input); box.appendChild(el('p', menu.error ? 'bad' : 'dim', menu.error || (Radio.own() ? 'Hier steht euer eigener Sender.' : menu.value ? 'Das ist der Sender aus dem Webradio.' : 'Direkte Adresse eines Radio-Streams eintragen.')));
    return box;
  }
  function radioMenu() {
    var back = function () { if (view.paused) pauseMenu(); else closeMenu(); };
    var save = function (url) {
      fetch(base + '/api', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ tv: true, do: 'radio', url: url }) })
        .then(function (r) { return r.json(); }).then(function (j) {
          if (j.error) { menu.error = j.error; drawMenu(); return; }
          return Radio.reload().then(function () { back(); update(); banner(Radio.address() ? 'Radio gespeichert' : 'Kein Radio mehr eingetragen'); });
        }).catch(function () { menu.error = 'Der Spieldienst antwortet nicht.'; drawMenu(); });
    };
    openMenu('Radio einstellen', [
      ['Adresse ändern', function () { var i = $('ask').querySelector('input'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); }],
      ['Speichern und abspielen', function () { save(menu.value); }]]
      .concat(Radio.own() ? [['Eigenen Sender löschen', function () { save(''); }]] : [], [['Abbrechen', back]]));
    menu.field = true; menu.value = Radio.address(); drawMenu();
  }
  function pauseMenu() {
    openMenu('Pause', [['Weiterspielen', function () { act({ do: 'pause' }); }]].concat(stuck().length ? [['Notfall: Rätsel überspringen', emergency]] : [], [['Radio einstellen', radioMenu], ['Zum Menü (Spiel abbrechen)', reallyStop], ['App beenden (Spielstand bleibt)', quit]]), true);
  }
  // Puzzles that could be skipped now: one, or one per group.
  function stuck() {
    var s = view.step; if (!s) return [];
    if (s.type === 'puzzle') return s.solved ? [] : [{ track: 0, title: s.title }];
    return (s.stage === 'run' ? s.tracks : []).map(function (t, i) { return t.step && !t.step.solved ? { track: i, title: t.place + ': ' + t.step.title } : null; }).filter(Boolean);
  }
  function emergency() {
    var list = stuck();
    openMenu(list.length > 1 ? 'Welches Rätsel überspringen?' : 'Rätsel „' + list[0].title + '“ überspringen?', [['Nein, zurück zur Pause', pauseMenu]].concat(list.map(function (x) {
      return [list.length > 1 ? x.title : 'Ja, Lösung zeigen und weiter' + (view.noScore ? '' : ' (0 Punkte)'), function () { closeMenu(); act({ do: 'skip', track: x.track }); }];
    })));
  }
  function reallyStop() {
    openMenu('Spiel wirklich abbrechen?', [['Nein, zurück zur Pause', pauseMenu], ['Ja, abbrechen', function () { closeMenu(); act({ do: 'menu' }); }]]);
  }
  function quit() { if (window.webOSSystem && window.webOSSystem.close) window.webOSSystem.close(); window.close(); }

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (!view) { if (k === 461) quit(); return; }
    var back = k === 461 || k === 27, ok = k === 13;
    var typing = document.activeElement && document.activeElement.tagName === 'INPUT';
    if (typing) {
      // The TV's keyboard is open: only OK, back and up/down leave the line.
      if (!ok && !back && k !== 38 && k !== 40) return;
      e.preventDefault(); document.activeElement.blur();
      if (menu && (ok || k === 40)) { menu.sel = 1; drawMenu(); }
      return;
    }
    if (k === 405 && (view.phase === 'menu' || view.phase === 'lobby' || view.paused) && !(menu && menu.field)) { e.preventDefault(); radioMenu(); return; }
    // Remote control: pause, play and red. "Back" is too easily hit by accident.
    if (k === 404) { e.preventDefault(); if (!e.repeat) { var said = Radio.toggle(); if (said) banner(said); update(); if (menu) drawMenu(); } return; }
    var pauseKey = k === 19, playKey = k === 415, red = k === 403;
    if (back || ok || pauseKey || playKey || red || (k >= 37 && k <= 40)) e.preventDefault();
    if (view.phase === 'play' && (pauseKey || playKey || red)) {
      if (!e.repeat && (view.paused ? playKey || red : pauseKey || red)) { if (view.paused) closeMenu(); act({ do: 'pause' }); }
      return;
    }
    if (menu) {
      if (k === 38 || k === 40) { menu.sel = (menu.sel + (k === 40 ? 1 : menu.options.length - 1)) % menu.options.length; drawMenu(); }
      else if (k === 37 || k === 39) { turn(k); drawMenu(); }
      else if (ok) menu.options[menu.sel][1]();
      else if (back) menu.options[menu.field ? menu.options.length - 1 : 0][1]();
      return;
    }
    if (view.phase === 'menu') {
      var items = menuItems();
      if (k === 37 || k === 38) sel = Math.max(0, sel - 1);
      if (k === 39 || k === 40) sel = Math.min(items.length - 1, sel + 1);
      if (ok && items[sel]) act(items[sel].resume ? { do: 'resume' } : { do: 'choose', game: items[sel].id });
      else if (back) quit();
      update();
    } else if (view.phase === 'lobby') {
      if (ok) act({ do: 'start' }); else if (back) act({ do: 'menu' });
    } else if (view.phase === 'play') {
      if (ok) act({ do: 'next' }); else if (back) banner('Pause machen: Pause-Taste oder rote Taste');
    } else if (back || ok) act({ do: 'menu' });
  });

  // Leaving for another app stops the clock; the pause menu waits for the return.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && view && view.phase === 'play' && !view.paused) act({ do: 'pause' });
    else if (!document.hidden && source) connect();
  });

  message('Einen Moment …', '');
  startService();
}());
