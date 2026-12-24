'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { Engine, checkGame, AWAY_MS, OFFER_MS, allPuzzles } = require('../service/engine');
const { loadGames } = require('../service/server');
const { solve, leaks, playSplit } = require('../tools/play');
const games = loadGames([path.join(__dirname, '..', 'games')], (t) => { throw new Error(t); });

function setUp(id, count) {
  const clock = { t: 1e6 };
  const e = new Engine({ games, now: () => clock.t });
  e.wait = (ms) => { for (let left = ms; left > 0; left -= 250) { clock.t += Math.min(250, left); e.tick(); } };
  e.tvAction({ do: 'choose', game: id });
  const team = [];
  for (let i = 0; i < count; i++) { const p = e.join(e.s.key, 'P' + i); e.connect(p.token); team.push(p); }
  e.tvAction({ do: 'start' });
  return { e, team };
}
Object.keys(games).forEach((id) => {
  for (let count = games[id].minPlayers || 1; count <= 8; count++) {
    test(id + ' ist mit ' + count + ' Personen lösbar', () => {
      const { e, team } = setUp(id, count);
      let puzzles = 0;
      for (let guard = 0; e.s.phase === 'play' && guard < 300; guard++) {
        const step = e.step;
        if (step.type === 'split') { puzzles += allPuzzles({ steps: [step] }).length; playSplit(e); }
        if (step.type === 'puzzle') {
          puzzles++;
          const views = team.map((p) => e.phoneView(p.token));
          const seen = [].concat.apply([], views.map((v) => v.step.cards.map((c) => c.index))).sort((a, b) => a - b);
          assert.deepStrictEqual(seen, (step.cards || []).map((c, i) => i), 'jede Karte genau einmal');
          assert.deepStrictEqual(leaks(step, views.concat(e.tvView())), [], step.title + ' verrät nichts');
          solve(e);
        }
        e.phoneAction(team[0].token, { do: 'next' });
      }
      assert.strictEqual(e.s.phase, 'end');
      assert.strictEqual(e.score(), puzzles * 500);
      assert.strictEqual(e.summary().rank, (games[id].ranks || [])[3] || 'Legendär!');
    });
  }
  test(id + ' geht auch nur mit Tipps und Auflösen zu Ende', () => {
    const { e, team } = setUp(id, 1);
    for (let guard = 0; e.s.phase === 'play' && guard < 300; guard++) {
      if (e.step.type === 'split') {
        e.tvAction({ do: 'next' });
        for (let n = 0; e.s.split.stage === 'run' && n < 60; n++) {
          e.active().forEach((i) => e.within(i, () => { for (let k = 0; e.here().length && !e.p.solved && k < 9; k++) e.here().forEach((p) => e.phoneAction(p.token, { do: 'ask' })); }));
          e.tvAction({ do: 'next' });
        }
      }
      if (e.step.type === 'puzzle') while (!e.p.solved) e.phoneAction(team[0].token, { do: 'ask' });
      e.tvAction({ do: 'next' });
    }
    assert.strictEqual(e.s.phase, 'end');
    assert.strictEqual(e.score(), 0);
  });
});

function firstPuzzle(count) {
  const s = setUp('probe', count);
  while (s.e.step.type !== 'puzzle') s.e.tvAction({ do: 'next' });
  return s;
}

test('Tipps brauchen eine Mehrheit und kosten Punkte', () => {
  const { e, team } = firstPuzzle(5);
  e.phoneAction(team[0].token, { do: 'ask' });
  e.phoneAction(team[0].token, { do: 'vote', yes: true });
  e.phoneAction(team[1].token, { do: 'vote', yes: true });
  assert.strictEqual(e.p.hints, 0);
  e.phoneAction(team[2].token, { do: 'vote', yes: true });
  assert.strictEqual(e.p.hints, 1);
  e.phoneAction(team[0].token, { do: 'ask' });
  [1, 2, 3].forEach((i) => e.phoneAction(team[i].token, { do: 'vote', yes: false }));
  assert.strictEqual(e.vote, null);
  assert.strictEqual(e.p.hints, 1);
  solve(e);
  assert.strictEqual(e.score(), 450);
});

test('Eine Abstimmung verfällt nach 30 Sekunden', () => {
  const { e, team } = firstPuzzle(4);
  e.phoneAction(team[0].token, { do: 'ask' });
  e.wait(31000);
  assert.strictEqual(e.vote, null);
});

test('Tipps werden angeboten, aber nie von selbst abgezogen', () => {
  const { e } = firstPuzzle(3);
  e.wait(OFFER_MS - 1000); assert.strictEqual(e.offer(), false);
  e.wait(2000); assert.strictEqual(e.offer(), true);
  assert.strictEqual(e.p.hints, 0);
});

test('Falsche Antwort sperrt kurz und wird nicht gewertet', () => {
  const { e, team } = firstPuzzle(2);
  e.phoneAction(team[0].token, { do: 'code', text: '735' });
  assert.match(e.p.message, /Fast/);
  e.phoneAction(team[1].token, { do: 'code', text: '753' });
  assert.strictEqual(e.p.solved, false);
  e.wait(4100);
  e.phoneAction(team[1].token, { do: 'code', text: '753' });
  assert.strictEqual(e.p.solved, true);
});

test('Fällt ein Handy aus, bekommen die anderen seine Teile und es kann zurück', () => {
  const { e, team } = firstPuzzle(3);
  e.disconnect(team[2].token);
  e.wait(AWAY_MS - 2000);
  assert.ok(Object.values(e.p.owner).includes(team[2].id), 'kurzer Schlaf ändert nichts');
  e.wait(4000);
  assert.ok(!Object.values(e.p.owner).includes(team[2].id));
  assert.strictEqual(e.needed(), 2);
  e.connect(team[2].token);
  assert.strictEqual(e.phoneView(team[2].token).step.cards.length, 1);
});

test('Spielstand lässt sich speichern und fortsetzen', () => {
  const { e, team } = firstPuzzle(3);
  e.wait(5000); solve(e); e.tvAction({ do: 'next' });
  const saved = JSON.parse(JSON.stringify(e.save()));
  const f = new Engine({ games });
  assert.ok(f.restore(saved));
  assert.strictEqual(f.score(), 500);
  assert.ok(f.connect(team[1].token));
  solve(f);
  assert.strictEqual(f.restore({ version: 1, s: { gameId: 'weg' } }), false);
});

test('Die Uhr steht in Pausen und bei Geschichten', () => {
  const { e } = setUp('probe', 2);
  e.wait(5000); assert.strictEqual(e.s.playedMs, 0);
  e.tvAction({ do: 'next' }); e.tvAction({ do: 'next' });
  e.wait(5000); assert.strictEqual(e.s.playedMs, 5000);
  e.tvAction({ do: 'pause' }); e.wait(5000); assert.strictEqual(e.s.playedMs, 5000);
});

test('Beitreten: falscher Code, doppelter und wiederkehrender Name', () => {
  const { e, team } = firstPuzzle(2);
  assert.throws(() => e.join('XXXX', 'Neu'), /Code/);
  assert.throws(() => e.join(e.s.key, 'p0'), /gibt es schon/);
  e.disconnect(team[0].token);
  assert.strictEqual(e.join(e.s.key, 'P0').id, team[0].id);
});

test('Zurückkommen: nur freie Plätze, nur mit dem richtigen Code, gleicher Platz', () => {
  const { e, team } = firstPuzzle(2);
  assert.deepStrictEqual(e.awaySeats(e.s.key), []);
  e.disconnect(team[1].token);
  const id = team[1].id, old = team[1].token;
  assert.deepStrictEqual(e.awaySeats(e.s.key).map((x) => x.name), [team[1].name]);
  assert.deepStrictEqual(e.awaySeats('XXXX'), []);
  const again = e.join(e.s.key, team[1].name);
  assert.strictEqual(again.id, id);
  assert.notStrictEqual(again.token, old);
  assert.strictEqual(e.s.players.length, 2);
});

test('Falscher Takt und fremde Räder zählen nicht', () => {
  const { e, team } = firstPuzzle(3);
  const lock = { answer: [1, 1, 0.5, 0.5] };
  assert.ok(e.matchesRhythm(lock, [600, 590, 310, 290]));
  assert.ok(!e.matchesRhythm(lock, [300, 300, 300, 900]));
  assert.ok(!e.matchesRhythm(lock, [600, 600]));
  solve(e); e.tvAction({ do: 'next' });
  const stranger = team.find((p) => p.id !== e.p.owner.dial0);
  e.phoneAction(stranger.token, { do: 'turn', index: 0, by: 1 });
  assert.strictEqual(e.p.dials[0], 0);
});

test('Fehlerhafte Spiele werden erkannt', () => {
  const bad = JSON.parse(JSON.stringify(games.probe));
  bad.steps[1].hints[2] = '';
  assert.match(checkGame(bad).join(), /leere Tipps/);
});

function splitUp(count) {
  const { e, team } = setUp('schnelltest', count);
  for (let guard = 0; e.step.type !== 'split' && guard < 99; guard++) { if (e.step.type === 'puzzle') solve(e); e.tvAction({ do: 'next' }); }
  return { e, team };
}

test('Aufteilen: gleich große Gruppen, eigene Rätsel, dann Verstärkung', () => {
  const { e, team } = splitUp(5);
  assert.strictEqual(e.phoneView(team[0].token).split.with.length >= 1, true);
  e.tvAction({ do: 'next' });
  assert.deepStrictEqual([e.members(0).length, e.members(1).length].sort(), [2, 3]);
  const a = e.members(0)[0], b = e.members(1)[0];
  assert.notStrictEqual(e.phoneView(a.token).step.title, e.phoneView(b.token).step.title);
  e.phoneAction(b.token, { do: 'code', text: '7' });          // The other group's answer does not count here.
  assert.strictEqual(e.score() % 500, 0); assert.strictEqual(e.within(0, () => e.p.solved), false);
  e.phoneAction(a.token, { do: 'code', text: '7' });
  assert.strictEqual(e.within(0, () => e.p.solved), true); assert.strictEqual(e.within(1, () => e.p.solved), false);
  e.phoneAction(a.token, { do: 'next' });
  assert.strictEqual(e.members(1).length, 5); assert.ok(e.phoneView(a.token).split.help);
  e.within(1, () => solve(e)); e.phoneAction(b.token, { do: 'next' });
  assert.strictEqual(e.s.split.stage, 'joined'); assert.strictEqual(e.phoneView(a.token).notes.length, 2);
});

test('Aufteilen: Uhr läuft einfach, Tipps zählen je Gruppe, Spielstand hält', () => {
  const { e, team } = splitUp(4); e.tvAction({ do: 'next' });
  const t = e.s.playedMs; e.wait(4000); assert.strictEqual(e.s.playedMs, t + 4000);
  e.members(0).forEach((p) => e.phoneAction(p.token, { do: 'ask' }));
  assert.strictEqual(e.within(0, () => e.p.hints), 1); assert.strictEqual(e.within(1, () => e.p.hints), 0);
  const f = new Engine({ games }); assert.ok(f.restore(JSON.parse(JSON.stringify(e.save()))));
  assert.strictEqual(f.phoneView(team[0].token).step.title, e.phoneView(team[0].token).step.title);
  assert.strictEqual(f.within(0, () => f.p.hints), 1);
});

test('Aufteilen: allein kann man hinübergehen, verlassene Gruppen bekommen jemanden', () => {
  const one = splitUp(1); one.e.tvAction({ do: 'next' });
  const token = one.team[0].token, before = one.e.phoneView(token).step.title;
  assert.ok(one.e.phoneView(token).split.walk); one.e.phoneAction(token, { do: 'switch' });
  assert.notStrictEqual(one.e.phoneView(token).step.title, before);
  const { e } = splitUp(3); e.tvAction({ do: 'next' });
  const small = e.members(0).length === 1 ? 0 : 1; e.phoneAction(e.members(small)[0].token, { do: 'leave' });
  e.wait(500); assert.strictEqual(e.members(0).length, 1); assert.strictEqual(e.members(1).length, 1);
});

// Presses only the emergency button and "next", never solves anything.
function skipThrough(e) {
  for (let i = 0; i < 300 && e.s.phase === 'play'; i++) {
    const step = e.tvView().step;
    if (step.type === 'split' && step.stage === 'run') step.tracks.forEach((t, track) => { if (t.step && !t.step.solved) e.tvAction({ do: 'skip', track }); });
    else if (step.type === 'puzzle' && !step.solved) { e.tvAction({ do: 'pause' }); e.tvAction({ do: 'skip' }); }
    e.s.players.forEach((p) => e.phoneView(p.token));
    e.tvAction({ do: 'next' });
  }
}
test('Notfall: jedes Spiel lässt sich bis zum Ende überspringen', () => {
  Object.keys(games).forEach((id) => [1, 2, 5].forEach((n) => {
    if (n < (games[id].minPlayers || 1)) return;
    const e = new Engine({ games });
    e.tvAction({ do: 'choose', game: id });
    for (let i = 0; i < n; i++) e.connect(e.join(e.s.key, 'p' + i).token);
    e.tvAction({ do: 'start' });
    skipThrough(e);
    assert.strictEqual(e.s.phase, 'end', id + ' mit ' + n);
    assert.strictEqual(e.score(), 0);
    assert.strictEqual(Object.keys(e.s.results).length, allPuzzles(games[id]).length);
  }));
});

test('Notfall: ein Rätsel mit Programmfehlern hält das Spiel nicht auf', () => {
  const boom = () => { throw new Error('kaputt'); };
  Object.keys(games).filter((id) => games[id].logic).forEach((id) => ['init', 'view', 'tick', 'action'].forEach((name) => {
    const logic = {}; Object.keys(games[id].logic).forEach((k) => { logic[k] = Object.assign({}, games[id].logic[k], { [name]: boom }); });
    const broken = { [id]: Object.assign({}, games[id], { logic }) };
    let told = 0, now = 1000;
    const e = new Engine({ games: broken, tolerant: true, onBroken: () => { told++; }, now: () => now });
    e.tvAction({ do: 'choose', game: id });
    const team = [0, 1].map((i) => { const p = e.join(e.s.key, 'p' + i); e.connect(p.token); return p; });
    e.tvAction({ do: 'start' });
    for (let i = 0; i < 5; i++) { now += 250; e.tick(); e.tvView(); team.forEach((p) => { e.phoneView(p.token); e.phoneAction(p.token, { do: 'x' }); }); e.tvAction({ do: 'next' }); }
    assert.ok(told > 0, id + ' ' + name);
    skipThrough(e);
    assert.strictEqual(e.s.phase, 'end', id + ' ' + name);
  }));
});

test('Offener Rahmen: eigene Regeln, keine Tipps, kein Zeitlimit, viele Leute, eigene Wege', () => {
  const pz = (id, extra) => Object.assign({ type: 'puzzle', id, title: id, tv: { text: 'x' }, solution: 's', lock: { type: 'custom', module: 'm' } }, extra);
  const logic = { m: { view: (ctx) => ({ n: ctx.shared.n || 0 }), action: (ctx, player, a) => { ctx.shared.n = (ctx.shared.n || 0) + 1; if (a.to) ctx.go(a.to); ctx.solve(player); } } };
  const game = { id: 'offen', title: 'Offen', rules: { points: 100, hintCost: [10], maxPlayers: 20, score: false }, finale: { title: 'f', text: 'f' }, logic,
    steps: [pz('a'), pz('links', { points: 300, next: 'schluss' }), pz('rechts', { hints: ['1', '2', '3', '4', '5'] }), pz('schluss')] };
  assert.deepStrictEqual(checkGame(game), []);
  assert.match(checkGame(Object.assign({}, game, { steps: [pz('a', { next: 'nirgends' })] })).join(), /unbekannte id/);
  const play = (to) => {
    const e = new Engine({ games: { offen: game } }), seen = [];
    e.tvAction({ do: 'choose', game: 'offen' });
    const team = Array.from({ length: 20 }, (x, i) => { const p = e.join(e.s.key, 'p' + i); e.connect(p.token); return p; });
    assert.strictEqual(new Set(team.map((p) => p.color)).size, 20);
    assert.throws(() => e.join(e.s.key, 'zuviel'), /voll/);
    e.tvAction({ do: 'start' });
    for (let i = 0; i < 9 && e.s.phase === 'play'; i++) {
      seen.push(e.step.id);
      if (e.step.id === 'rechts') for (let k = 0; k < 5; k++) e.takeHint();
      e.phoneAction(team[0].token, { do: 'x', to: e.step.id === 'a' ? to : '' });
      e.tvAction({ do: 'next' });
    }
    assert.strictEqual(e.s.phase, 'end');
    const v = e.tvView();
    assert.strictEqual(v.leftMs, undefined); assert.strictEqual(v.noScore, true); assert.strictEqual(v.end.bonus, 0);
    return [seen.join(), e.score(), e.s.shared.n];
  };
  assert.deepStrictEqual(play('links'), ['a,links,schluss', 500, 3]);
  assert.deepStrictEqual(play('rechts'), ['a,rechts,schluss', 250, 3]);
  assert.deepStrictEqual(play('end'), ['a', 100, 1]);
});

test('Radio wird still, sobald ein Handy Ton oder Mikrofon braucht', () => {
  let now = 1000; const e = new Engine({ games, now: () => now });
  e.tvAction({ do: 'choose', game: 'schnelltest' });
  const t = e.join(e.s.key, 'A').token; e.connect(t); e.tvAction({ do: 'start' }); e.tvAction({ do: 'skip' }); e.tvAction({ do: 'next' });
  assert.ok(!e.tvView().step.quiet);
  e.phoneAction(t, { do: 'ear' });
  assert.ok(e.tvView().step.quiet);
  for (let i = 0; i < 60; i++) { now += 250; e.tick(); }
  assert.ok(!e.tvView().step.quiet);
});

test('Aufteilen: jedes fertige Schloss geht auch in einer Gruppe', () => {
  const pz = (title, lock) => ({ type: 'puzzle', title, tv: { text: 'x' }, solution: 'Lösung ' + title, lock });
  const locks = [pz('Wort', { type: 'code', answer: 'HAUS' }), pz('Räder', { type: 'dials', answer: ['B', 'A'], dials: [{ label: '1', values: ['A', 'B'] }, { label: '2', values: ['B', 'A'] }] }),
    pz('Folge', { type: 'sequence', answer: [1, 0], buttons: [{ label: 'a' }, { label: 'b' }] }), pz('Takt', { type: 'rhythm', answer: [1, 0.5] }), pz('Halten', { type: 'hold', ms: 1000 })];
  const game = { id: 'gruppen', title: 'g', finale: { title: 'f', text: 'f' }, steps: [{ type: 'split', title: 's', text: 't', joined: 'j', branches: ['A', 'B', 'C', 'D'].map((place) => ({ place, steps: locks })) }] };
  assert.deepStrictEqual(checkGame(game), []);
  [1, 3, 4, 9].forEach((count) => {
    let now = 1e6; const e = new Engine({ games: { gruppen: Object.assign({ rules: { maxPlayers: 12 } }, game) }, now: () => now });
    e.wait = (ms) => { for (let left = ms; left > 0; left -= 250) { now += 250; e.tick(); } };
    e.tvAction({ do: 'choose', game: 'gruppen' });
    for (let i = 0; i < count; i++) e.connect(e.join(e.s.key, 'p' + i).token);
    e.tvAction({ do: 'start' });
    e.tvAction({ do: 'next' });
    for (let guard = 0; e.s.split.stage === 'run' && guard < 400; guard++) {
      e.active().forEach((i) => e.within(i, () => { if (e.here().length && !e.p.solved) solve(e); }));
      e.tvView(); e.s.players.forEach((p) => e.phoneView(p.token));
      e.tvAction({ do: 'next' }); e.wait(500);
      if (count === 1 && e.active().length) e.phoneAction(e.s.players[0].token, { do: 'switch' });
    }
    assert.strictEqual(e.s.split.stage, 'joined', count + ' Personen');
    assert.strictEqual(Object.keys(e.s.results).length, 20);
  });
});
