'use strict';
// Checks a game folder and plays it through with every team size.
// Usage: node tools/check-game.js games/<id>
const fs = require('fs');
const path = require('path');
const { Engine, checkGame, allPuzzles } = require('../service/engine');
const { solve, leaks, playSplit } = require('./play');
const dir = path.resolve(process.argv[2] || '');
const fail = (list) => { list.forEach((t) => console.log('FEHLER  ' + t)); process.exit(1); };
let game;
try { game = JSON.parse(fs.readFileSync(path.join(dir, 'game.json'), 'utf8')); } catch (e) { fail(['game.json: ' + e.message]); }
if (game && fs.existsSync(path.join(dir, 'logic.js'))) Object.defineProperty(game, 'logic', { value: require(path.join(dir, 'logic.js')) });
const errors = checkGame(game);
if (game && game.id !== path.basename(dir)) errors.push('Der Ordner muss genauso heißen wie die id: ' + game.id);
if (errors.length) fail(errors);

const warnings = [];
const steps = game.steps;
const art = (a, at) => {
  if (!a || a.indexOf('<svg') === 0) { if (a && /<script|\son\w+\s*=|https?:\/\/(?!www\.w3\.org)/i.test(a)) errors.push(at + 'Zeichnung enthält Skripte oder Internet-Adressen'); return; }
  if (!fs.existsSync(path.join(dir, a))) errors.push(at + 'Datei fehlt: ' + a);
};
if (game.theme && game.theme.music) art(game.theme.music, 'Musik: ');
art(game.finale.art, 'Finale: ');
steps.concat([].concat.apply([], steps.filter((x) => x.type === 'split').map((x) => allPuzzles({ steps: [x] })))).forEach((step, n) => {
  const at = 'Schritt ' + (n + 1) + (step.title ? ' (' + step.title + ')' : '') + ': ';
  art(step.art, at); if (step.tv) art(step.tv.art, at);
  (step.cards || []).forEach((c) => { art(c.art, at); if (!c.text && !c.art) errors.push(at + 'leere Karte'); });
  if (step.type !== 'puzzle') return;
  if (step.lock.type === 'code' && step.lock.length && [].concat(step.lock.answer).some((a) => String(a).length > step.lock.length)) errors.push(at + 'Lösung ist länger als das Eingabefeld (length)');
  if (step.lock.type === 'code' && step.lock.digits && [].concat(step.lock.answer).some((a) => /\D/.test(a))) errors.push(at + 'digits ist gesetzt, die Lösung hat aber Buchstaben');
  if (step.lock.type === 'dials' && step.lock.dials.every((d, i) => d.values[d.start || 0] === step.lock.answer[i])) errors.push(at + 'Die Räder stehen schon richtig');
  const parts = (step.cards || []).length + (step.lock.dials || step.lock.buttons || []).length;
  if (parts < (game.maxPlayers || 8) && ['hold', 'rhythm', 'custom'].indexOf(step.lock.type) < 0) warnings.push(at + 'nur ' + parts + ' Teile für bis zu ' + (game.maxPlayers || 8) + ' Personen, manche Handys bleiben leer');
  if (step.tv.text && step.tv.text.length > 260) warnings.push(at + 'langer Text am Fernseher (' + step.tv.text.length + ' Zeichen)');
});
if (!errors.length) for (let count = game.minPlayers || 1; count <= (game.maxPlayers || 8); count++) {
  const clock = { t: 1e6 };
  const e = new Engine({ games: { [game.id]: game }, now: () => clock.t });
  e.wait = (ms) => { for (let left = ms; left > 0; left -= 250) { clock.t += 250; e.tick(); } };
  try {
    e.tvAction({ do: 'choose', game: game.id });
    const team = []; for (let i = 0; i < count; i++) { const p = e.join(e.s.key, 'P' + i); e.connect(p.token); team.push(p); }
    e.tvAction({ do: 'start' });
    for (let guard = 0; e.s.phase === 'play' && guard < 2000; guard++) {
      const look = (step) => {
        const found = leaks(step, team.map((p) => e.phoneView(p.token)).concat(e.within(null, () => e.tvView())));
        if (found.length) errors.push(step.title + ': Lösung oder Tipp steht schon offen da: ' + found[0]);
      };
      if (e.step.type === 'split') playSplit(e, look);
      if (e.step.type === 'puzzle') { look(e.step); solve(e); }
      e.tvAction({ do: 'next' });
    }
    if (e.s.phase !== 'end') errors.push('Das Spiel kommt nicht bis zum Ende');
  } catch (x) { errors.push('mit ' + count + ' Personen: ' + x.message); }
  if (errors.length) break;
}
warnings.forEach((t) => console.log('Hinweis ' + t));
if (errors.length) fail(errors);
console.log('OK  „' + game.title + '“: ' + allPuzzles(game).length + ' Rätsel, mit ' + (game.minPlayers || 1) + ' bis ' + (game.maxPlayers || 8) + ' Personen durchgespielt');
