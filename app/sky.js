'use strict';
// Background: slowly drifting stars, and fireworks for the finale.
var Sky = (function () {
  var c = document.getElementById('sky'), g = c.getContext('2d'), stars = [], sparks = [], rockets = [], party = false, last = 0;
  for (var i = 0; i < 90; i++) stars.push({ x: Math.random() * 1920, y: Math.random() * 1080, r: Math.random() * 2 + 0.6, p: Math.random() * 6 });
  function launch() { rockets.push({ x: 250 + Math.random() * 1420, y: 1080, vy: -(13 + Math.random() * 5), hue: Math.random() * 360, end: 160 + Math.random() * 330 }); }
  function burst(r) {
    Sound.play('boom');
    for (var i = 0; i < 70; i++) { var a = Math.random() * 6.283, v = Math.random() * 8 + 2; sparks.push({ x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, hue: r.hue + Math.random() * 40 }); }
  }
  function frame(t) {
    requestAnimationFrame(frame);
    if (t - last < (party ? 30 : 90)) return;   // Easy on the TV's processor.
    last = t;
    g.clearRect(0, 0, 1920, 1080);
    stars.forEach(function (s) { s.x -= 0.12 * s.r; if (s.x < 0) s.x = 1920; g.globalAlpha = 0.35 + 0.35 * Math.sin(t / 900 + s.p); g.fillStyle = '#fff'; g.fillRect(s.x, s.y, s.r, s.r); });
    if (party && rockets.length < 4 && Math.random() < 0.05) launch();
    rockets = rockets.filter(function (r) { r.y += r.vy; g.globalAlpha = 1; g.fillStyle = 'hsl(' + r.hue + ',100%,80%)'; g.fillRect(r.x, r.y, 5, 16); if (r.y < r.end) { burst(r); return false; } return true; });
    sparks = sparks.filter(function (s) { s.x += s.vx; s.y += s.vy; s.vy += 0.11; s.vx *= 0.98; s.life -= 0.017; if (s.life <= 0) return false; g.globalAlpha = s.life; g.fillStyle = 'hsl(' + s.hue + ',100%,65%)'; g.fillRect(s.x, s.y, 5, 5); return true; });
    g.globalAlpha = 1;
  }
  requestAnimationFrame(frame);
  return { fireworks: function (on) { party = on; } };
}());
