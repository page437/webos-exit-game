'use strict';
(function () {
  var VERSION = '0.1.0', PORT = 8437;
  var $ = function (id) { return document.getElementById(id); };
  // Installed app: file://. During development the service serves this page itself.
  var base = location.protocol === 'file:' ? 'http://127.0.0.1:' + PORT : '';
  var view = null, source = null, sel = 0, page = '', drawn = {}, lastFx = -1, leftAt = 0, beatTimer = 0, bannerTimer = 0, menu = null, bridge = null, lastSign = 0, warned = false;
  $('credit').textContent = 'Version ' + VERSION + ' · created with claude.ai by page437';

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
    if (!window.PalmServiceBridge) { connect(); return; }
    bridge = new window.PalmServiceBridge();
    bridge.onservicecallback = function (text) {
      var r = {}; try { r = JSON.parse(text); } catch (e) { /* handled below */ }
      if (r.port) { PORT = r.port; base = 'http://127.0.0.1:' + PORT; connect(); }
      else message('Der Spieldienst startet nicht.', r.errorText || text);
    };
    bridge.call('luna://de.drs.exitgame.service/start', JSON.stringify({ subscribe: true }));
  }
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
  function people() {
    var p = el('div', 'people');
    view.players.forEach(function (x) { var s = el('span', x.here ? '' : 'away', x.name + (x.here ? '' : ' (Handy schläft)')); s.style.background = x.color; p.appendChild(s); });
    return p;
  }
  function foot(text) { part2('foot', [text, view.phase === 'play' && view.players], function (b) { if (view.phase === 'play' && !text) b.appendChild(people()); else b.appendChild(el('span', 'dim', text)); }); }
  function part2(id, data, draw) { var t = JSON.stringify(data); if (drawn['#' + id] === t) return; drawn['#' + id] = t; $(id).innerHTML = ''; draw($(id)); }

  function update() {
    var theme = (view.game && view.game.theme) || {};
    ['accent', 'bg1', 'bg2'].forEach(function (k) { if (theme[k]) document.documentElement.style.setProperty('--' + k, theme[k]); else document.documentElement.style.removeProperty('--' + k); });
    leftAt = Date.now() + (view.leftMs || 0);
    var step = view.step;
    var now = view.phase + (step ? step.key + '-' + (step.page || 0) + (step.solved ? 'x' : '') : '');
    if (now !== page) {
      page = now; drawn = {}; clearTimeout(beatTimer);
      var fresh = $('main').cloneNode(false); fresh.className = ''; $('main').parentNode.replaceChild(fresh, $('main'));   // Restarts the fade-in.
    }
    $('head').className = view.phase === 'play' ? '' : 'off';
    if (view.phase === 'play') { $('left').textContent = (step.chapter || view.game.title) + '  ·  ' + view.progress.done + '/' + view.progress.of; $('points').textContent = view.score + ' Punkte'; }
    Sky.fireworks(view.phase === 'end' && view.end.effect === 'fireworks');
    Sound.atmosphere(view.phase === 'menu' ? null : theme.music ? base + '/games/' + view.game.id + '/' + theme.music : '');
    effects(); clock();
    screens[view.phase](step);
    if (view.phase !== 'play') { menu = view.phase === 'menu' ? null : menu; }
    if (view.paused && !menu) pauseMenu();
    if (!view.paused && menu && menu.pause) closeMenu();
  }

  function clock() {
    if (!view || view.phase !== 'play') return;
    var ms = view.running ? leftAt - Date.now() : view.leftMs, s = Math.floor(Math.abs(ms) / 1000);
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
    lastFx = view.fx.length ? view.fx[view.fx.length - 1].n : Math.max(0, lastFx);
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
          if (g.minutes) t.appendChild(el('p', 'dim', g.players + ' Personen · ' + g.minutes + ' Minuten'));
          row.appendChild(t);
        });
        b.appendChild(row);
      });
      foot('Pfeiltasten: auswählen   ·   OK: starten   ·   Zurück: beenden');
    },
    lobby: function () {
      part('a', [view.url, view.players], function (b) {
        b.appendChild(el('h1', '', view.game.title));
        var row = el('div', 'row'), qr = el('div'); qr.id = 'qr';
        var code = window.qrcode(0, 'M'); code.addData(view.url); code.make(); qr.innerHTML = code.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
        row.appendChild(qr);
        var side = el('div'); side.style.width = '860px';
        side.appendChild(el('h2', '', 'Scannt den Code mit euren Handys'));
        side.appendChild(el('p', 'dim', 'Alle Handys müssen im selben WLAN sein wie der Fernseher. Oder im Browser eintippen:'));
        side.appendChild(el('p', '', view.url.replace('http://', '')));
        if (view.players.length) side.appendChild(people());
        row.appendChild(side); b.appendChild(row);
      });
      var here = view.players.filter(function (p) { return p.here; }).length;
      foot(here < view.game.minPlayers ? 'Mindestens ' + view.game.minPlayers + ' Personen, ' + here + ' sind da' : 'OK: Spiel starten   ·   Zurück: anderes Spiel');
    },
    play: function (step) {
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
          if (!step.resolved) b.appendChild(el('h2', '', '+' + step.points + ' Punkte'));
          b.appendChild(el('p', 'text', step.resolved ? step.solution : step.success));
          if (step.resolved && step.success) b.appendChild(el('p', 'text dim', step.success));
        });
        foot('OK oder „Weiter“ am Handy');
        return;
      }
      part('a', [step.key, step.text, step.art], function (b) {
        b.appendChild(el('h2', '', step.title)); art(b, step.art, step.wide); if (step.text) b.appendChild(el('p', '', step.text));
      });
      locks[step.lock.type] && locks[step.lock.type](step);
      part('hints', step.hints, function (b) { b.className = 'hints'; step.hints.forEach(function (h) { b.appendChild(el('div', '', h)); }); });
      foot(step.vote ? 'Abstimmung über einen Tipp: ' + step.vote.yes.length + ' von ' + step.vote.needed + ' Ja-Stimmen' : step.offer ? 'Kommt ihr nicht weiter? Am Handy könnt ihr einen Tipp holen.' : '');
    },
    end: function () {
      part('a', view.end, function (b) {
        var e = view.end;
        b.appendChild(el('h1', '', e.title)); b.appendChild(el('p', 'text', e.text));
        var row = el('div', 'row'), side = el('div'), table = el('table');
        side.appendChild(el('p', 'sub', 'Euer Rang')); side.appendChild(el('h2', '', e.rank)); side.appendChild(el('h1', '', e.total)); side.appendChild(el('p', 'dim', 'Punkte, davon ' + e.bonus + ' Zeitbonus')); side.appendChild(people());
        e.results.slice(0, 14).forEach(function (r) { var tr = el('tr'); tr.appendChild(el('td', '', r.title)); tr.appendChild(el('td', 'dim', r.resolved ? 'aufgelöst' : r.hints ? r.hints + (r.hints > 1 ? ' Tipps' : ' Tipp') : 'ohne Tipp')); tr.appendChild(el('td', '', r.points)); table.appendChild(tr); });
        row.appendChild(side); row.appendChild(table); b.appendChild(row);
      });
      foot('Zurück: zum Menü');
    }
  };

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
      if (!view.paused) { Sound.play('beat'); dot.className = 'beat on'; setTimeout(function () { dot.className = 'beat'; }, 130); }
      beatTimer = setTimeout(hit, i < gaps.length ? gaps[i] * 600 : 2600);
      i = i < gaps.length ? i + 1 : 0;
    };
    clearTimeout(beatTimer); beatTimer = setTimeout(hit, 900);
  }

  function menuItems() {
    var list = (view.games || []).slice();
    if (view.canResume) list.unshift({ resume: true, title: 'Weiterspielen', subtitle: 'Das letzte Spiel fortsetzen. Einfach die Seite auf den Handys wieder öffnen.' });
    return list;
  }

  // ---- Pause and quit -----------------------------------------------------
  function openMenu(title, options, pause) { menu = { title: title, options: options, sel: 0, pause: pause }; drawMenu(); }
  function closeMenu() { menu = null; $('ask').className = 'off'; }
  function drawMenu() {
    var b = $('ask'); b.className = ''; b.innerHTML = ''; b.appendChild(el('h2', '', menu.title));
    menu.options.forEach(function (o, i) { b.appendChild(el('div', 'opt' + (i === menu.sel ? ' sel' : ''), o[0])); });
  }
  function pauseMenu() {
    openMenu('Pause', [['Weiterspielen', function () { act({ do: 'pause' }); }], ['Zum Menü (Spiel abbrechen)', function () { closeMenu(); act({ do: 'menu' }); }], ['App beenden (Spielstand bleibt)', quit]], true);
  }
  function quit() { if (window.webOSSystem && window.webOSSystem.close) window.webOSSystem.close(); window.close(); }

  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (!view) { if (k === 461) quit(); return; }
    var back = k === 461 || k === 27, ok = k === 13;
    if (back || ok || (k >= 37 && k <= 40)) e.preventDefault();
    if (menu) {
      if (k === 38 || k === 40) { menu.sel = (menu.sel + (k === 40 ? 1 : menu.options.length - 1)) % menu.options.length; drawMenu(); }
      else if (ok) menu.options[menu.sel][1]();
      else if (back) menu.options[0][1]();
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
      if (ok) act({ do: 'next' }); else if (back) act({ do: 'pause' });
    } else if (back || ok) act({ do: 'menu' });
  });

  message('Einen Moment …', '');
  startService();
}());
