'use strict';
(function () {
  // One line per phone: name, measured value, result.
  function lines(ball) {
    return function (box, m, api) {
      return { update: function (m) {
        box.innerHTML = '';
        api.players().forEach(function (p) {
          var r = api.el('div', 'row'), n = api.el('b', '', p.name), t = api.el('div', 'charge'), i = api.el('div'), v = m.v[p.id] || [0, 0], ok = m.ok[p.id];
          r.style.marginTop = '18px'; n.style.cssText = 'width:260px;text-align:right;color:' + p.color; t.style.cssText = 'width:620px;margin:0 0 0 30px;position:relative';
          i.style.cssText = ball ? 'position:absolute;width:34px;background:' + p.color + ';border-radius:17px;left:' + (293 + v[0] * 290) + 'px' : 'width:' + Math.min(100, v[0] * 100) + '%;background:' + p.color;
          t.appendChild(i); r.appendChild(n); r.appendChild(t); var e = api.el('b', '', ok === 'ok' ? '✓ geht' : ok ? '✗ geht nicht' : '…'); e.style.cssText = 'width:300px;text-align:left;margin-left:30px'; r.appendChild(e); box.appendChild(r);
        });
      } };
    };
  }
  window.TVGame = {
    ton: lines(), neigen: lines(true), schuetteln: lines(), pusten: lines(), bild: lines(),
    punkt: function (box, m, api) { var l = api.el('div', 'lights'), p = api.el('p', 'sub'), i; for (i = 0; i < 2; i++) l.appendChild(api.el('i')); box.appendChild(l); box.appendChild(p); return { update: function (m) { for (var i = 0; i < 2; i++) l.children[i].className = i < m.round ? 'on' : ''; p.textContent = m.since ? 'Festhalten …' : m.down.length + ' von ' + api.players().length + ' drücken'; } }; },
    tippen: function (box, m, api) { var h = api.el('h1'); box.appendChild(h); return { update: function (m) { h.textContent = m.n + ' / 15'; } }; },
    photo: function () {}
  };
}());
