'use strict';
// Game state and rules. Knows nothing about HTTP or the TV; server.js feeds it
// actions and sends out what tvView() and phoneView() return. Solutions never
// leave this file. Runs on the TV's Node 8.

const COLORS = ['#ff6b6b', '#4dabf7', '#51cf66', '#fcc419', '#cc5de8', '#ff922b', '#20c997', '#f783ac'];
const MAX_PLAYERS = 8;
const POINTS = 500;
const HINT_COST = [50, 100, 200];
const TIME_BONUS = 1000;
const AWAY_MS = 45000;         // A phone may sleep this long before others get its parts.
const LOCKOUT_MS = 4000;       // Pause after a wrong answer, against guessing.
const OFFER_MS = 4 * 60000;    // Offer a hint after this long without one.
const VOTE_MS = 30000;
const HOLD_MS = 3000;

function normalize(text) {
  return String(text == null ? '' : text).toUpperCase()
    .replace(/Ä/g, 'AE').replace(/Ö/g, 'OE').replace(/Ü/g, 'UE').replace(/ß|ẞ/g, 'SS')
    .replace(/[^A-Z0-9]/g, '');
}

class Engine {
  constructor(options) {
    this.games = options.games;                 // id -> definition
    this.now = options.now || Date.now;
    this.random = options.random || Math.random;
    this.onChange = options.onChange || (() => {});
    this.online = {};                           // player id -> number of open connections
    this.fxCount = 0;
    this.fx = [];
    this.reset();
  }

  reset() {
    this.s = { phase: 'menu', key: this.word(4), players: [], gameId: null, step: 0, page: 0, playedMs: 0, results: {} };
    this.p = null;       // state of the current puzzle
    this.vote = null;
    this.lastTick = this.now();
  }

  word(length) {
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    while (out.length < length) out += letters[Math.floor(this.random() * letters.length)];
    return out;
  }

  get game() { return this.games[this.s.gameId] || null; }
  get step() { return this.game && this.s.phase === 'play' ? this.game.steps[this.s.step] : null; }

  effect(type, text, data) {
    this.fx.push(Object.assign({ n: ++this.fxCount, type, text: text || '' }, data));
    if (this.fx.length > 12) this.fx.shift();
  }

  // ---- Players -----------------------------------------------------------

  player(token) { return this.s.players.find((p) => p.token === token); }
  isHere(p) { return !!this.online[p.id] || this.now() - (p.seen || 0) < AWAY_MS; }
  here() { return this.s.players.filter((p) => this.isHere(p)); }

  join(key, name, token) {
    const known = this.player(token);
    if (known) return known;
    if (this.s.phase === 'menu') throw new Error('Am Fernseher ist noch kein Spiel ausgewählt.');
    if (String(key || '').toUpperCase() !== this.s.key) throw new Error('Dieser Code gilt nicht mehr. Bitte den QR-Code am Fernseher neu scannen.');
    name = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
    if (!name) throw new Error('Bitte einen Namen eingeben.');
    if (this.s.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      // Same name again: the person lost their session (new browser, cleared data).
      const old = this.s.players.find((p) => p.name.toLowerCase() === name.toLowerCase());
      if (this.online[old.id]) throw new Error('Diesen Namen gibt es schon.');
      old.token = this.word(20);
      old.seen = this.now();
      this.changed();
      return old;
    }
    if (this.s.players.length >= MAX_PLAYERS) throw new Error('Das Team ist schon voll.');
    const used = this.s.players.map((p) => p.color);
    const player = {
      id: this.word(6), token: this.word(20), name, seen: this.now(),
      color: COLORS.find((c) => used.indexOf(c) < 0) || COLORS[0],
    };
    this.s.players.push(player);
    this.effect('join', name + ' ist dabei');
    this.deal();
    this.changed();
    return player;
  }

  connect(token) {
    const p = this.player(token);
    if (!p) return null;
    this.online[p.id] = (this.online[p.id] || 0) + 1;
    p.seen = this.now();
    this.deal();
    this.changed();
    return p;
  }

  disconnect(token) {
    const p = this.player(token);
    if (!p) return;
    this.online[p.id] = Math.max(0, (this.online[p.id] || 0) - 1);
    p.seen = this.now();
    if (this.p && !this.online[p.id]) delete this.p.holding[p.id];
    this.changed();
  }

  // ---- Flow --------------------------------------------------------------

  tvAction(action) {
    const s = this.s;
    switch (action.do) {
      case 'choose':
        if (!this.games[action.game]) throw new Error('Spiel nicht gefunden');
        this.reset();
        this.s.gameId = action.game;
        this.s.phase = 'lobby';
        break;
      case 'menu': this.reset(); break;
      case 'start':
        if (s.phase !== 'lobby') return;
        if (this.here().length < (this.game.minPlayers || 1)) throw new Error('Es fehlen noch Mitspieler.');
        s.phase = 'play';
        this.enter(0);
        break;
      case 'next': this.next(); break;
      case 'pause': if (s.phase === 'play') { s.paused = !s.paused; } break;
      case 'kick': s.players = s.players.filter((p) => p.id !== action.id); this.deal(); break;
      default: throw new Error('Unbekannte Aktion');
    }
    this.changed();
  }

  enter(index) {
    this.s.step = index;
    this.s.page = 0;
    this.p = null;
    this.vote = null;
    if (index >= this.game.steps.length) {
      this.s.phase = 'end';
      this.effect('finale');
      return;
    }
    const step = this.game.steps[index];
    if (step.type === 'puzzle') this.setUp(step);
    this.effect(step.type);
  }

  next() {
    const step = this.step;
    if (!step || this.s.paused) return;
    if (step.type === 'puzzle') {
      if (this.p.solved) this.enter(this.s.step + 1);
    } else if (step.type === 'story' && this.s.page + 1 < step.pages.length) {
      this.s.page++;
      this.effect('page');
    } else {
      this.enter(this.s.step + 1);
    }
  }

  setUp(step) {
    const lock = step.lock;
    this.p = {
      solved: false, resolved: false, hints: 0, ms: 0, offerAt: OFFER_MS, wrong: 0, lockedUntil: 0,
      owner: {}, holding: {}, holdSince: 0, passed: {}, done: [], message: '',
      dials: lock.type === 'dials' ? lock.dials.map((d) => d.start || 0) : null,
    };
    this.deal();
  }

  // Everything that is handed out: cards, dials and sequence buttons.
  parts(step) {
    const ids = (step.cards || []).map((c, i) => 'card' + i);
    if (step.lock.type === 'dials') step.lock.dials.forEach((d, i) => ids.push('dial' + i));
    if (step.lock.type === 'sequence') step.lock.buttons.forEach((b, i) => ids.push('button' + i));
    return ids;
  }

  // Gives parts without an owner to whoever has fewest of that kind, and evens
  // out only as far as needed, so that nobody's parts wander off mid-puzzle.
  deal() {
    const step = this.step;
    if (!step || step.type !== 'puzzle' || !this.p || this.p.solved) return;
    const here = this.here();
    if (!here.length) return;
    const owner = this.p.owner;
    const kinds = {};
    this.parts(step).forEach((id) => { const k = id.replace(/\d+$/, ''); (kinds[k] = kinds[k] || []).push(id); });
    const total = (p) => Object.keys(owner).filter((id) => owner[id] === p.id).length;
    Object.keys(kinds).forEach((kind) => {
      const ids = kinds[kind];
      const count = (p) => ids.filter((id) => owner[id] === p.id).length;
      const least = () => here.slice().sort((a, b) => count(a) - count(b) || total(a) - total(b) || here.indexOf(a) - here.indexOf(b))[0];
      ids.forEach((id) => { if (!here.some((p) => p.id === owner[id])) owner[id] = least().id; });
      for (;;) {
        const low = least();
        const high = here.slice().sort((a, b) => count(b) - count(a))[0];
        if (count(high) - count(low) < 2) break;
        const move = ids.filter((id) => owner[id] === high.id).pop();
        owner[move] = low.id;
      }
    });
  }

  // ---- Solving -----------------------------------------------------------

  phoneAction(token, action) {
    const player = this.player(token);
    if (!player) throw new Error('Bitte neu beitreten.');
    player.seen = this.now();
    if (action.do === 'next') { this.next(); this.changed(); return; }
    if (action.do === 'leave') {
      this.s.players = this.s.players.filter((p) => p !== player);
      delete this.online[player.id];
      this.deal(); this.changed(); return;
    }
    const step = this.step;
    if (!step || step.type !== 'puzzle' || this.p.solved || this.s.paused) return;
    if (action.do === 'ask') this.ask(player);
    else if (action.do === 'vote') this.cast(player, !!action.yes);
    else this.play(step, player, action);
    this.changed();
  }

  play(step, player, action) {
    const lock = step.lock;
    const p = this.p;
    const locked = this.now() < p.lockedUntil;
    const owns = (id) => p.owner[id] === player.id;
    if (action.do === 'code' && lock.type === 'code') {
      if (locked) return;
      const text = normalize(action.text);
      if (!text) return;
      if ([].concat(lock.answer).some((a) => normalize(a) === text)) this.solve(step, player);
      else {
        const near = Object.keys(lock.replies || {}).find((k) => normalize(k) === text);
        this.wrong(near ? lock.replies[near] : player.name + ' hat „' + String(action.text).slice(0, 20) + '“ probiert. Leider falsch.');
      }
    } else if (action.do === 'turn' && lock.type === 'dials') {
      const i = action.index | 0;
      if (!lock.dials[i] || !owns('dial' + i)) return;
      const by = action.by < 0 ? -1 : 1;
      this.turn(lock, i, by);
      (lock.dials[i].links || []).forEach((link) => this.turn(lock, link.dial, by * link.by));
      this.effect('turn');
    } else if (action.do === 'check' && lock.type === 'dials') {
      if (locked) return;
      if (lock.dials.every((d, i) => d.values[p.dials[i]] === lock.answer[i])) this.solve(step, player);
      else this.wrong('Es klemmt noch. Die Stellung stimmt nicht.');
    } else if (action.do === 'press' && lock.type === 'sequence') {
      const i = action.index | 0;
      if (locked || !lock.buttons[i] || !owns('button' + i)) return;
      if (lock.answer[p.done.length] === i) {
        p.done.push(i);
        this.effect('press');
        if (p.done.length === lock.answer.length) this.solve(step, player);
      } else {
        p.done = [];
        this.wrong('Falsche Reihenfolge. Es geht wieder von vorne los.');
      }
    } else if (action.do === 'hold' && lock.type === 'hold') {
      if (action.down) p.holding[player.id] = true;
      else delete p.holding[player.id];
      this.checkHold(step);
    } else if (action.do === 'taps' && lock.type === 'rhythm') {
      if (this.matchesRhythm(lock, action.gaps)) {
        p.passed[player.id] = true;
        this.effect('press', player.name + ' hat den Takt!');
        this.checkRhythm(step, player);
      } else this.effect('miss', '', { player: player.id });
    }
  }

  turn(lock, i, by) {
    const n = lock.dials[i].values.length;
    this.p.dials[i] = ((this.p.dials[i] + by) % n + n) % n;
  }

  checkHold(step) {
    const p = this.p;
    const here = this.here();
    const all = here.length > 0 && here.every((x) => p.holding[x.id]);
    if (!all) p.holdSince = 0;
    else if (!p.holdSince) { p.holdSince = this.now(); this.effect('charge'); }
    else if (this.now() - p.holdSince >= (step.lock.ms || HOLD_MS)) this.solve(step, null);
  }

  checkRhythm(step, player) {
    if (this.here().every((x) => this.p.passed[x.id])) this.solve(step, player);
  }

  // Compares relative lengths, so any tempo is fine.
  matchesRhythm(lock, gaps) {
    if (!Array.isArray(gaps) || gaps.length !== lock.answer.length) return false;
    const sum = (list) => list.reduce((a, b) => a + b, 0);
    const mine = sum(gaps), goal = sum(lock.answer);
    if (!(mine > 0)) return false;
    return gaps.every((g, i) => Math.abs(g / mine - lock.answer[i] / goal) * goal <= (lock.tolerance || 0.45));
  }

  wrong(text) {
    this.p.wrong++;
    this.p.lockedUntil = this.now() + LOCKOUT_MS;
    this.p.message = text;
    this.effect('wrong', text);
  }

  solve(step, player) {
    const p = this.p;
    if (p.solved) return;
    p.solved = true;
    p.message = '';
    this.vote = null;
    const cost = HINT_COST.slice(0, p.hints).reduce((a, b) => a + b, 0);
    this.s.results[this.s.step] = {
      title: step.title, hints: p.hints, resolved: p.resolved, wrong: p.wrong, ms: p.ms,
      points: p.resolved ? 0 : POINTS - cost, by: player ? player.name : '',
    };
    this.effect('solved');
  }

  // ---- Hints -------------------------------------------------------------

  needed() { return Math.floor(this.here().length / 2) + 1; }

  ask(player) {
    if (this.vote) { this.cast(player, true); return; }
    this.vote = { yes: { [player.id]: true }, no: {}, by: player.name, until: this.now() + VOTE_MS };
    this.effect('vote', player.name + ' möchte einen Tipp');
    this.countVotes();
  }

  cast(player, yes) {
    if (!this.vote) return;
    delete this.vote.yes[player.id];
    delete this.vote.no[player.id];
    this.vote[yes ? 'yes' : 'no'][player.id] = true;
    this.countVotes();
  }

  countVotes() {
    const here = this.here();
    const count = (side) => here.filter((p) => this.vote[side][p.id]).length;
    if (count('yes') >= this.needed()) {
      this.vote = null;
      this.takeHint();
    } else if (count('no') > here.length - this.needed()) {
      this.vote = null;
      this.effect('novote', 'Kein Tipp. Ihr schafft das!');
    }
  }

  takeHint() {
    const step = this.step;
    const p = this.p;
    if (p.hints < step.hints.length) {
      p.hints++;
      p.offerAt = p.ms + OFFER_MS;
      this.effect('hint', step.hints[p.hints - 1]);
    } else {
      p.resolved = true;
      this.solve(step, null);
    }
  }

  // ---- Clock -------------------------------------------------------------

  // Called about four times a second.
  tick() {
    const now = this.now();
    const passed = Math.min(2000, Math.max(0, now - this.lastTick));   // Standby is not play time.
    this.lastTick = now;
    const step = this.step;
    const before = JSON.stringify([this.here().length, this.vote && 1, this.fxCount, this.offer()]);
    if (step && step.type === 'puzzle' && !this.p.solved && !this.s.paused && this.here().length) {
      this.s.playedMs += passed;
      this.p.ms += passed;
      this.deal();
      if (this.vote) { if (now > this.vote.until) this.vote = null; else this.countVotes(); }
      if (step.lock.type === 'hold' && !this.p.solved) this.checkHold(step);
      if (step.lock.type === 'rhythm' && !this.p.solved && Object.keys(this.p.passed).length) this.checkRhythm(step, null);
    }
    if (before !== JSON.stringify([this.here().length, this.vote && 1, this.fxCount, this.offer()])) this.changed();
  }

  offer() { return !!(this.p && !this.p.solved && !this.vote && this.p.ms >= this.p.offerAt); }
  changed() { this.onChange(); }

  // ---- Views -------------------------------------------------------------

  score() {
    const results = Object.keys(this.s.results).map((k) => this.s.results[k]);
    return results.reduce((sum, r) => sum + r.points, 0);
  }

  summary() {
    const game = this.game;
    const limit = game.minutes * 60000;
    const puzzles = game.steps.filter((x) => x.type === 'puzzle').length;
    const bonus = Math.round(TIME_BONUS * Math.max(0, limit - this.s.playedMs) / limit / 10) * 10;
    const share = (this.score() + bonus) / (puzzles * POINTS + TIME_BONUS);
    const ranks = game.ranks || ['Tapfer durchgehalten', 'Solide Spürnasen', 'Meisterhafte Rätsellöser', 'Legendär!'];
    return {
      results: Object.keys(this.s.results).map((k) => this.s.results[k]),
      points: this.score(), bonus, total: this.score() + bonus, playedMs: this.s.playedMs,
      rank: ranks[Math.min(ranks.length - 1, share >= 0.85 ? 3 : share >= 0.6 ? 2 : share >= 0.35 ? 1 : 0)],
      title: game.finale.title, text: game.finale.text, art: game.finale.art, effect: game.finale.effect || '',
    };
  }

  common() {
    const s = this.s;
    const game = this.game;
    const view = {
      phase: s.phase, paused: !!s.paused, fx: this.fx,
      players: s.players.map((p) => ({ id: p.id, name: p.name, color: p.color, here: !!this.online[p.id] })),
    };
    if (game) {
      view.game = { id: game.id, title: game.title, subtitle: game.subtitle, theme: game.theme || {}, minPlayers: game.minPlayers || 1, minutes: game.minutes };
      view.leftMs = game.minutes * 60000 - s.playedMs;
      view.running = !!(this.step && this.step.type === 'puzzle' && !this.p.solved && !s.paused);
      view.score = this.score();
      view.progress = { done: Object.keys(s.results).length, of: game.steps.filter((x) => x.type === 'puzzle').length };
    }
    const step = this.step;
    if (step) {
      view.step = { type: step.type, title: step.title || '', chapter: step.chapter || '', key: s.step };
      if (step.type === 'story') Object.assign(view.step, { text: step.pages[s.page], page: s.page, pages: step.pages.length, art: step.art });
      if (step.type === 'break') Object.assign(view.step, { text: step.text, art: step.art });
      if (step.type === 'puzzle') Object.assign(view.step, this.puzzleView(step));
    }
    if (s.phase === 'end') view.end = this.summary();
    return view;
  }

  puzzleView(step) {
    const p = this.p;
    const lock = step.lock;
    const next = p.hints < step.hints.length ? HINT_COST[p.hints] : 0;
    const view = {
      solved: p.solved, resolved: p.resolved, message: p.message, lockedMs: Math.max(0, p.lockedUntil - this.now()),
      hints: step.hints.slice(0, p.hints), nextHint: { number: p.hints + 1, cost: next, resolve: p.hints >= step.hints.length },
      offer: this.offer(), lock: { type: lock.type, prompt: lock.prompt || '' },
    };
    if (this.vote) {
      view.vote = { by: this.vote.by, needed: this.needed(), yes: Object.keys(this.vote.yes), no: Object.keys(this.vote.no) };
    }
    if (p.solved) {
      view.success = step.success || '';
      view.points = this.s.results[this.s.step].points;
      if (p.resolved) view.solution = step.solution;
    }
    if (lock.type === 'code') Object.assign(view.lock, { digits: !!lock.digits, length: lock.length || 0 });
    if (lock.type === 'dials') view.lock.dials = lock.dials.map((d, i) => ({ label: d.label, value: d.values[p.dials[i]], owner: p.owner['dial' + i] }));
    if (lock.type === 'sequence') Object.assign(view.lock, { done: p.done.length, of: lock.answer.length });
    if (lock.type === 'hold') Object.assign(view.lock, { holding: Object.keys(p.holding), charging: !!p.holdSince, ms: lock.ms || HOLD_MS });
    if (lock.type === 'rhythm') Object.assign(view.lock, { passed: Object.keys(p.passed), taps: lock.answer.length + 1 });
    return view;
  }

  tvView() {
    const view = this.common();
    view.key = this.s.key;
    if (this.s.phase === 'menu') {
      view.games = Object.keys(this.games).map((id) => {
        const g = this.games[id];
        return { id, title: g.title, subtitle: g.subtitle, minutes: g.minutes, players: (g.minPlayers || 1) + ' bis ' + (g.maxPlayers || MAX_PLAYERS), theme: g.theme || {} };
      });
    }
    const step = this.step;
    if (step && step.type === 'puzzle') Object.assign(view.step, { text: step.tv.text || '', art: step.tv.art || '', wide: !!step.tv.wide, beat: step.tv.beat });
    return view;
  }

  phoneView(token) {
    const player = this.player(token);
    if (!player) return { phase: 'gone' };
    const view = this.common();
    view.me = player.id;
    const step = this.step;
    if (step && step.type === 'puzzle') {
      const mine = (kind, list) => list.map((x, i) => Object.assign({ index: i }, x)).filter((x) => this.p.owner[kind + x.index] === player.id);
      view.step.task = step.task || '';
      view.step.cards = mine('card', step.cards || []);
      if (step.lock.type === 'dials') view.step.lock.mine = mine('dial', step.lock.dials).map((d) => ({ index: d.index, label: d.label, value: d.values[this.p.dials[d.index]] }));
      if (step.lock.type === 'sequence') view.step.lock.mine = mine('button', step.lock.buttons).map((b) => ({ index: b.index, label: b.label, art: b.art }));
    }
    return view;
  }

  // ---- Saving ------------------------------------------------------------

  save() {
    if (this.s.phase !== 'play' && this.s.phase !== 'end') return null;
    return { version: 1, s: this.s, p: this.p };
  }

  // Continues a saved game; false if it does not fit the installed games.
  restore(saved) {
    if (!saved || saved.version !== 1 || !saved.s || !this.games[saved.s.gameId]) return false;
    const steps = this.games[saved.s.gameId].steps;
    const step = steps[saved.s.step];
    if (saved.s.phase === 'play' && (!step || (step.type === 'puzzle') !== !!saved.p)) return false;
    this.s = saved.s;
    this.p = saved.p;
    this.vote = null;
    if (this.p) { this.p.holding = {}; this.p.holdSince = 0; this.p.lockedUntil = 0; }
    this.s.players.forEach((p) => { p.seen = this.now(); });
    this.s.paused = false;
    this.lastTick = this.now();
    this.deal();
    this.changed();
    return true;
  }
}

// Lists what is wrong with a game definition; empty if it can be played.
function checkGame(game) {
  const errors = [];
  const need = (ok, text) => { if (!ok) errors.push(text); };
  need(game && typeof game === 'object', 'keine Spieldatei');
  if (errors.length) return errors;
  need(/^[a-z0-9-]+$/.test(game.id || ''), 'id fehlt oder ungültig');
  need(game.title, 'title fehlt');
  need(game.minutes > 0, 'minutes fehlt');
  need(game.finale && game.finale.title && game.finale.text, 'finale fehlt');
  need(Array.isArray(game.steps) && game.steps.length, 'steps fehlt');
  (game.steps || []).forEach((step, n) => {
    const at = 'Schritt ' + (n + 1) + ': ';
    if (step.type === 'story') need(Array.isArray(step.pages) && step.pages.length, at + 'pages fehlt');
    else if (step.type === 'break') need(step.text, at + 'text fehlt');
    else if (step.type === 'puzzle') {
      const lock = step.lock || {};
      const answer = lock.answer;
      need(step.title && step.tv, at + 'title oder tv fehlt');
      need(Array.isArray(step.hints) && step.hints.length === 3 && step.hints.every(Boolean), at + 'braucht genau 3 Tipps');
      need(step.solution, at + 'solution (Auflösung) fehlt');
      if (lock.type === 'code') need([].concat(answer).every((a) => normalize(a)), at + 'answer fehlt');
      else if (lock.type === 'dials') {
        need(Array.isArray(lock.dials) && Array.isArray(answer) && answer.length === lock.dials.length &&
          lock.dials.every((d, i) => d.values.indexOf(answer[i]) >= 0 && (d.links || []).every((l) => lock.dials[l.dial])), at + 'dials und answer passen nicht zusammen');
      } else if (lock.type === 'sequence') need(Array.isArray(answer) && answer.length && answer.every((i) => (lock.buttons || [])[i]), at + 'answer nennt unbekannte Knöpfe');
      else if (lock.type === 'rhythm') need(Array.isArray(answer) && answer.length > 1 && answer.every((x) => x > 0), at + 'answer fehlt');
      else need(lock.type === 'hold', at + 'unbekanntes Schloss');
    } else errors.push(at + 'unbekannter Typ');
  });
  return errors;
}

module.exports = { Engine, checkGame, normalize, AWAY_MS, OFFER_MS, HINT_COST, POINTS };
