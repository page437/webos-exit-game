'use strict';
// Quick function test: every phone reports a value (shown on the TV) and then ok or no.
const SHAPES = ['Kreis', 'Quadrat', 'Dreieck', 'Kreuz'];
const check = {
  init(c) { c.m.v = {}; c.m.ok = {}; },
  action(c, p, a) {
    if (a.do === 'value') { c.m.v[p.id] = [Number(a.x) || 0, Number(a.y) || 0]; c.changed(); }
    if (a.do === 'ok' || a.do === 'no') { c.m.ok[p.id] = a.do; c.effect(a.do === 'ok' ? 'press' : 'novote', p.name + (a.do === 'ok' ? ': geht' : ': geht nicht')); }
    if (c.here().every((x) => c.m.ok[x.id])) c.solve(null);
  },
  tick(c) { if (c.here().every((x) => c.m.ok[x.id])) c.solve(null); },
  view(c, p) { const ids = c.here().map((x) => x.id); return p ? { ok: c.m.ok[p.id] || '', i: ids.indexOf(p.id), n: ids.length } : { v: c.m.v, ok: c.m.ok }; },
  demo(e) { e.here().forEach((p) => { e.phoneAction(p.token, { do: 'value', x: 0.5, y: 0 }); e.phoneAction(p.token, { do: 'ok' }); }); },
};
const deal = (c) => { const m = c.m; m.goal = {}; m.down = {}; m.since = 0; m.ids = c.here().map((p) => p.id); m.ids.forEach((id) => { m.goal[id] = Math.floor(c.random() * 4); }); };
module.exports = {
  ton: check, neigen: check, schuetteln: check, pusten: check, bild: check,
  punkt: {
    init(c) { c.m.round = 0; deal(c); },
    action(c, p, a) { if (c.locked()) return; if (a.do === 'point' && a.i >= 0) c.m.down[p.id] = a.i | 0; else delete c.m.down[p.id]; c.changed(); },
    tick(c) {
      const m = c.m, h = c.here();
      if (h.map((p) => p.id).join() !== m.ids.join()) { deal(c); c.changed(); return; }
      if (!h.length || !h.every((p) => p.id in m.down)) { m.since = 0; return; }
      if (!m.since) { m.since = c.now(); c.effect('press'); c.changed(); }
      if (c.now() - m.since < 1500) return;
      if (h.every((p) => m.down[p.id] === m.goal[p.id])) { if (++m.round >= 2) { c.solve(null); return; } c.effect('solved', 'Schloss 1 ist offen!'); } else c.wrong('Mindestens ein Punkt war falsch.');
      deal(c); c.changed();
    },
    view(c, p) {
      const h = c.here(), m = c.m, v = { round: m.round, down: Object.keys(m.down), since: !!m.since };
      if (p) { const o = h[(h.findIndex((x) => x.id === p.id) + 1) % h.length]; v.nr = m.round + ':' + m.ids.join(); v.shapes = SHAPES; v.tell = { me: o.id === p.id, name: o.name, s: SHAPES[m.goal[o.id]] }; }
      return v;
    },
    demo(e) { for (let r = 0; r < 2; r++) { e.wait(100); const g = e.p.m.goal; e.here().forEach((p) => e.phoneAction(p.token, { do: 'point', i: g[p.id] })); e.wait(2200); } },
  },
  tippen: {
    init(c) { c.m.n = 0; },
    action(c, p, a) { if (a.do !== 'tap') return; c.m.n++; c.changed(); if (c.m.n >= 15) c.solve(p); },
    view(c) { return { n: c.m.n }; },
    demo(e) { for (let i = 0; i < 15; i++) e.phoneAction(e.here()[0].token, { do: 'tap' }); },
  },
  photo: { init() {}, action(c, p, a) { if (a.do === 'skip') c.solve(p); }, view() { return {}; }, demo(e) { e.phoneAction(e.here()[0].token, { do: 'skip' }); } },
};
