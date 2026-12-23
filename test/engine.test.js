'use strict';
const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { Engine, checkGame, AWAY_MS, OFFER_MS } = require('../service/engine');
const { loadGames } = require('../service/server');
const { solve, leaks } = require('../tools/play');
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
  bad.steps[1].hints.pop();
  assert.match(checkGame(bad).join(), /3 Tipps/);
});
