'use strict';
// Plays puzzles the way people would; used by the tests and check-game.js.
const assert = require('assert');

const ownerToken = (e, id) => e.s.players.find((p) => p.id === e.p.owner[id]).token;

// Solves the current puzzle the way people do: only with parts a phone holds.
function solve(e) {
  const step = e.step, lock = step.lock, any = e.here()[0].token;
  if (lock.type === 'code') e.phoneAction(any, { do: 'code', text: ' ' + [].concat(lock.answer)[0].toLowerCase() });
  if (lock.type === 'dials') {
    for (let round = 0; round < 60 && !lock.dials.every((d, i) => d.values[e.p.dials[i]] === lock.answer[i]); round++) {
      lock.dials.forEach((d, i) => { for (let n = 0; n < d.values.length && d.values[e.p.dials[i]] !== lock.answer[i]; n++) e.phoneAction(ownerToken(e, 'dial' + i), { do: 'turn', index: i, by: 1 }); });
    }
    e.phoneAction(any, { do: 'check' });
  }
  if (lock.type === 'sequence') lock.answer.forEach((i) => e.phoneAction(ownerToken(e, 'button' + i), { do: 'press', index: i }));
  if (lock.type === 'rhythm') e.here().forEach((p) => e.phoneAction(p.token, { do: 'taps', gaps: lock.answer.map((g, i) => g * 430 + (i % 2 ? 25 : -20)) }));
  if (lock.type === 'hold') { e.here().forEach((p) => e.phoneAction(p.token, { do: 'hold', down: true })); e.wait((lock.ms || 3000) + 500); }
  assert.ok(e.p.solved, step.title + ' lässt sich lösen');
}
const leaks = (step, view) => {
  const text = JSON.stringify(view);
  return [step.solution].concat(step.hints).concat(step.lock.type === 'code' ? [].concat(step.lock.answer).map((a) => '"' + a + '"') : []).filter((s) => text.includes(JSON.stringify(s).slice(1, -1)));
};

module.exports = { solve, leaks };
