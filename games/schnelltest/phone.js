'use strict';
(function () {
  var css = document.createElement('style');
  css.textContent = '.st .bar{height:26px;border-radius:14px;background:rgba(255,255,255,.14);overflow:hidden;margin:14px 0}.st .bar i{display:block;height:100%;width:0;background:var(--accent)}.st .field{position:relative;height:210px;border:2px solid var(--accent);border-radius:18px;touch-action:none;margin:14px 0;overflow:hidden}.st .goal,.st .knob{position:absolute;border-radius:50%;pointer-events:none}.st .goal{width:90px;height:90px;margin:-45px;left:50%;top:50%;border:4px dashed #fff}.st .knob{width:44px;height:44px;margin:-22px;background:var(--accent)}.st .four{display:grid;grid-template-columns:1fr 1fr;grid-gap:14px}.st .four button{min-height:104px;font-weight:700;touch-action:none}.st .four .on{background:var(--accent);color:#10131f}.st .big{font-size:22px;font-weight:700;text-align:center}.st button.wide{width:100%;margin-top:14px}.st svg{width:100%;height:300px;display:block}';
  document.head.appendChild(css);
  function clamp(x) { return Math.max(-1, Math.min(1, x)); }
  // Frame of a test: fill() draws it, "geht nicht" skips it.
  function test(fill) {
    return function (box, m, api) {
      box.className = 'st'; var done = false, t = null, body = api.el('div'), end = api.el('p', 'big'), stop;
      var finish = function (word) { if (done) return; done = true; clearInterval(t); body.innerHTML = ''; end.textContent = word === 'ok' ? '✓ Geht! Jetzt das andere Handy.' : 'Übersprungen. Jetzt das andere Handy.'; no.style.display = 'none'; if (word === 'ok') api.buzz(80); api.act({ do: word }); };
      var no = api.button('Geht nicht, überspringen', 'wide', function () { finish('no'); });
      box.appendChild(body); box.appendChild(end); box.appendChild(no);
      stop = fill(body, api, function () { finish('ok'); }, m, function (ms, fn) { t = setInterval(fn, ms); });
      return { stop: function () { clearInterval(t); }, update: stop };
    };
  }
  function bar(b, api) { var o = api.el('div', 'bar'), i = api.el('i'); o.appendChild(i); b.appendChild(o); return function (p) { i.style.width = Math.min(100, p * 100) + '%'; }; }
  function fillUp(text, off, read) {
    return test(function (b, api, ok, m, every) {
      b.appendChild(api.el('p', 'big', text)); if (off(api)) b.appendChild(api.el('p', 'msg', 'Dieser Sensor ist aus. Bitte melde mir das und überspringe.'));
      b.appendChild(api.el('p', 'dim', 'Gerade gemessen:')); var now = bar(b, api); b.appendChild(api.el('p', 'dim', 'Fortschritt:')); var all = bar(b, api), sum = 0, n = 0;
      every(60, function () { var v = read(api); now(v); if (v > 0.35) sum += v / 28; all(sum); if (++n % 4 === 0) api.live({ do: 'value', x: Math.min(1, sum) }); if (sum >= 1) ok(); });
    });
  }
  window.PhoneGame = {
    ton: test(function (b, api, ok) {
      b.appendChild(api.button('Ton und Vibration abspielen', 'main', function () { [523, 659, 784, 1047].forEach(function (f, i) { api.tone(f, i * 0.18, 0.16, 0.5); }); api.buzz([200, 100, 200]); }));
      b.appendChild(api.el('p', 'dim', 'iPhones vibrieren im Browser nicht. Bei Stille den Schalter an der Seite prüfen.')); b.appendChild(api.button('Ich höre den Ton', 'wide', ok));
    }),
    neigen: test(function (b, api, ok, m, every) {
      b.appendChild(api.el('p', 'big', 'Kippe die Kugel erst nach rechts an den Rand, dann zurück in den Kreis'));
      if (!api.caps.motion) b.appendChild(api.el('p', 'msg', 'Der Neigungssensor ist aus.'));
      var f = api.el('div', 'field'), g = api.el('div', 'goal'), k = api.el('div', 'knob'), edge = false, still = 0, n = 0; f.appendChild(g); f.appendChild(k); b.appendChild(f);
      b.appendChild(api.button('So halte ich es gerade', 'wide', function () { api.center(); }));
      every(50, function () {
        var t = api.tilt(), x = clamp(t.x), y = clamp(t.y); k.style.left = 50 + x * 43 + '%'; k.style.top = 50 + y * 40 + '%';
        if (x > 0.8 && !edge) { edge = true; api.buzz(40); g.style.borderColor = '#51cf66'; } still = edge && Math.abs(x) < 0.25 && Math.abs(y) < 0.35 ? still + 1 : 0;
        if (++n % 3 === 0) api.live({ do: 'value', x: x, y: y }); if (still > 14) ok();
      });
    }),
    schuetteln: fillUp('Kräftig schütteln!', function (a) { return !a.caps.motion; }, function (a) { return Math.min(1, a.jolt() / 14); }),
    pusten: fillUp('Ins Mikrofon pusten!', function (a) { return !a.caps.mic; }, function (a) { return Math.min(1, a.loud() * 5); }),
    bild: test(function (b, api, ok, m) {
      var p = api.el('div'), last = ''; b.appendChild(p); b.appendChild(api.button('Das Bild passt zusammen', 'wide', ok));
      return function (m) { var s = m.i + '/' + m.n; if (s === last) return; last = s; p.innerHTML = '<svg viewBox="' + m.i * 1000 / m.n + ' 0 ' + 1000 / m.n + ' 300" preserveAspectRatio="none"><rect width="1000" height="300" fill="#12304f"/><circle cx="500" cy="150" r="120" fill="#ffd166"/><path d="M0 250C250 20 750 290 1000 60" stroke="#5eead4" stroke-width="12" fill="none"/></svg>'; };
    }),
    punkt: function (box, m, api) {
      box.className = 'st'; var nr = '', info;
      return { stop: function () { api.act({ do: 'point', i: -1 }); }, update: function (m) {
        if (m.nr !== nr) {
          nr = m.nr; box.innerHTML = ''; box.appendChild(api.el('p', 'big', (m.tell.me ? 'Du musst drücken: ' : 'Sag ' + m.tell.name + ': ') + m.tell.s)); var g = api.el('div', 'four');
          m.shapes.forEach(function (s, i) {
            var b = api.button(s); b.oncontextmenu = function (e) { e.preventDefault(); };
            b.addEventListener('pointerdown', function (e) { e.preventDefault(); b.className = 'on'; api.buzz(25); api.act({ do: 'point', i: i }); });
            ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (n) { b.addEventListener(n, function () { if (b.className !== 'on') return; b.className = ''; api.act({ do: 'point', i: -1 }); }); }); g.appendChild(b);
          });
          box.appendChild(g); info = api.el('p', 'big'); box.appendChild(info);
        }
        info.textContent = m.since ? 'Festhalten …' : m.down.length + ' drücken gerade';
      } };
    },
    tippen: function (box, m, api) { box.className = 'st'; var b = api.button('', 'main', function () { api.act({ do: 'tap' }); }); b.style.minHeight = '130px'; box.appendChild(b); return { update: function (m) { b.textContent = 'Pumpen! ' + m.n + ' von 15'; } }; },
    photo: function (box, m, api) {
      box.className = 'st'; var i = api.el('input'); i.type = 'file'; i.accept = 'image/*'; i.setAttribute('capture', 'user'); i.style.display = 'none'; box.appendChild(i);
      var go = api.button('Foto machen', 'main', function () { i.click(); }), bad = function () { go.disabled = false; api.toast('Das Foto kam nicht an.'); };
      i.onchange = function () { if (!i.files[0]) return; go.disabled = true; var img = new Image(); img.onerror = bad; img.onload = function () { var k = Math.min(1, 1100 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); c.toBlob(function (b) { fetch('/photo?token=' + encodeURIComponent(api.token()), { method: 'POST', body: b }).then(function (r) { if (!r.ok) throw 0; }).catch(bad); }, 'image/jpeg', 0.82); }; img.src = URL.createObjectURL(i.files[0]); };
      box.appendChild(go); box.appendChild(api.button('Ohne Foto weiter', 'wide', function () { api.act({ do: 'skip' }); }));
    }
  };
}());
