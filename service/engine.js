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

// All puzzles of a game, those inside a split included.
const inside = (step) => step.type === 'split' ? [].concat.apply([], step.branches.map((b) => b.steps)) : step.type === 'puzzle' ? [step] : [];
const allPuzzles = (game) => [].concat.apply([], game.steps.map(inside));

// Defaults only: a game may change each of them with "rules" in its game.json.
const RULES = { points: POINTS, hintCost: HINT_COST, timeBonus: TIME_BONUS, maxPlayers: MAX_PLAYERS, awayMs: AWAY_MS, lockoutMs: LOCKOUT_MS, offerMs: OFFER_MS, voteMs: VOTE_MS, score: true };

class Engine {
  constructor(options) {
    this.games = options.games;                 // id -> definition
    this.now = options.now || Date.now;
    this.random = options.random || Math.random;
    this.onChange = options.onChange || (() => {});
    this.tolerant = !!options.tolerant;
    this.onBroken = options.onBroken || (() => {});
    this.online = {};                           // player id -> number of open connections
    this.fxCount = 0;
    this.fx = [];
    this.reset();
  }

  // ---- Splitting up ------------------------------------------------------
  // In a split the team works on several tracks at once. Inside within(track)
  // step, p, vote and here() mean that track and its group; the rules for
  // puzzles, hints and votes therefore need not know about splits.

  within(track, fn) {
    const before = this.scope;
    this.scope = track;
    try { return fn(); } finally { this.scope = before; }
  }
  get track() { return this.scope === null ? null : this.s.split.tracks[this.scope]; }
  get p() { return this.track ? this.track.p : this.mainP; }
  set p(value) { if (this.track) this.track.p = value; else this.mainP = value; }
  get vote() { return this.votes[this.scope === null ? 'all' : this.scope] || null; }
  set vote(value) { this.votes[this.scope === null ? 'all' : this.scope] = value; }

  splitStep() { const step = this.game && this.s.phase === 'play' ? this.game.steps[this.s.step] : null; return step && step.type === 'split' ? step : null; }
  splitRuns() { return !!(this.splitStep() && this.s.split && this.s.split.stage === 'run'); }
  tracks() { return this.splitRuns() ? this.s.split.tracks.map((t, i) => i) : []; }
  active() { return this.tracks().filter((i) => !this.s.split.tracks[i].done); }
  scopeOf(player) { return this.splitRuns() && this.s.split.group[player.id] !== undefined ? this.s.split.group[player.id] : null; }
  members(i) { return this.everyone().filter((p) => this.s.split.group[p.id] === i); }
  // Runs fn once for the whole team, or once for every track that still has work.
  eachScope(fn) { if (this.splitRuns()) this.active().forEach((i) => this.within(i, fn)); else this.within(null, fn); }

  startSplit(step) {
    const s = this.s, count = step.branches.length, met = s.met = s.met || {}, pair = (a, b) => [a, b].sort().join('|');
    // Of many random groupings take the one with the fewest familiar pairs.
    let best = null, least = Infinity;
    for (let n = 0; n < 60; n++) {
      const order = s.players.filter((p) => this.isHere(p)).map((p) => p.id);
      for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); const x = order[i]; order[i] = order[j]; order[j] = x; }
      let known = 0;
      order.forEach((a, i) => order.forEach((b, j) => { if (i < j && i % count === j % count) known += met[pair(a, b)] || 0; }));
      if (known < least) { least = known; best = order; }
    }
    s.split = { stage: 'brief', group: {}, seen: {}, helps: {}, tracks: step.branches.map(() => ({ at: 0, done: false, p: null })) };
    best.forEach((id, i) => { this.assign(id, i % count); });
    best.forEach((a, i) => best.forEach((b, j) => { if (i < j && i % count === j % count) met[pair(a, b)] = (met[pair(a, b)] || 0) + 1; }));
  }

  assign(id, i) {
    const x = this.s.split;
    x.group[id] = i;
    const seen = x.seen[id] = x.seen[id] || [];
    if (seen.indexOf(i) < 0) seen.push(i);
  }

  // Everybody belongs to a track that still has work, and no track stays
  // deserted while another has two people to spare.
  place() {
    const active = this.active(), x = this.s.split;
    if (!active.length) return;
    const smallest = () => active.slice().sort((a, b) => this.members(a).length - this.members(b).length)[0];
    this.s.players.forEach((p) => { if (active.indexOf(x.group[p.id]) < 0) { if (x.group[p.id] !== undefined) x.helps[p.id] = true; this.assign(p.id, smallest()); } });
    const empty = active.filter((i) => !this.members(i).length)[0];
    const rich = active.slice().sort((a, b) => this.members(b).length - this.members(a).length)[0];
    if (empty !== undefined && this.members(rich).length > 1) this.assign(this.members(rich).pop().id, empty);
  }

  // A lone player may walk over to a track nobody is on.
  otherSide(player) { return this.active().filter((i) => i !== this.s.split.group[player.id] && !this.members(i).length)[0]; }

  dealAll() { if (this.splitRuns()) this.place(); this.eachScope(() => this.deal()); }

  // Results in playing order. Keys: "4" or, inside a split, "4/track/number".
  resultKeys() {
    const order = (k) => String(k).split('/').map(Number);
    return Object.keys(this.s.results).sort((a, b) => { const x = order(a), y = order(b); return x[0] - y[0] || (x[1] || 0) - (y[1] || 0) || (x[2] || 0) - (y[2] || 0); });
  }
  stepAt(key) { const k = String(key).split('/'); const step = this.game.steps[k[0]]; return k.length > 1 ? step.branches[k[1]].steps[k[2]] : step; }
  get key() { return this.track ? this.s.step + '/' + this.scope + '/' + this.track.at : this.s.step; }

  reset() {
    this.scope = null;
    this.votes = {};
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
  get step() {
    if (!this.game || this.s.phase !== 'play') return null;
    const step = this.game.steps[this.s.step];
    return this.track ? step.branches[this.scope].steps[this.track.at] || null : step;
  }

  effect(type, text, data) {
    this.fx.push(Object.assign({ n: ++this.fxCount, type, text: text || '' }, this.scope === null ? null : { track: this.scope }, data));
    if (this.fx.length > 20) this.fx.shift();
  }

  // ---- Players -----------------------------------------------------------

  get rules() { return Object.assign({}, RULES, this.game && this.game.rules); }
  // What the n-th hint costs; the last price goes for all further ones.
  cost(n) { const list = [].concat(this.rules.hintCost); return list.length ? list[Math.min(n, list.length - 1)] : 0; }
  color(used) {
    // Beyond the hand-picked colours: evenly spread hues.
    return COLORS.find((c) => used.indexOf(c) < 0) || 'hsl(' + Math.round(used.length * 137.5 % 360) + ', 75%, 65%)';
  }

  player(token) { return this.s.players.find((p) => p.token === token); }
  isHere(p) { return !!this.online[p.id] || this.now() - (p.seen || 0) < this.rules.awayMs; }
  everyone() { return this.s.players.filter((p) => this.isHere(p)); }
  here() { return this.scope === null ? this.everyone() : this.members(this.scope); }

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
    if (this.s.players.length >= this.rules.maxPlayers) throw new Error('Das Team ist schon voll.');
    const used = this.s.players.map((p) => p.color);
    const player = {
      id: this.word(6), token: this.word(20), name, seen: this.now(),
      color: this.color(used),
    };
    this.s.players.push(player);
    this.effect('join', name + ' ist dabei');
    this.dealAll();
    this.changed();
    return player;
  }

  // Seats whose phone is gone, for someone coming back with another phone or browser.
  awaySeats(key) {
    if (this.s.phase === 'menu' || String(key || '').toUpperCase() !== this.s.key) return [];
    return this.s.players.filter((p) => !this.online[p.id]).map((p) => ({ name: p.name, color: p.color }));
  }

  connect(token) {
    const p = this.player(token);
    if (!p) return null;
    this.online[p.id] = (this.online[p.id] || 0) + 1;
    p.seen = this.now();
    this.dealAll();
    this.changed();
    return p;
  }

  disconnect(token) {
    const p = this.player(token);
    if (!p) return;
    this.online[p.id] = Math.max(0, (this.online[p.id] || 0) - 1);
    p.seen = this.now();
    this.within(this.scopeOf(p), () => { if (this.p && !this.online[p.id]) delete this.p.holding[p.id]; });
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
      case 'next': if (this.splitRuns()) this.active().forEach((i) => this.within(i, () => this.next())); else this.next(); break;
      case 'pause': if (s.phase === 'play') { s.paused = !s.paused; } break;
      // Emergency exit for a puzzle that is broken or cannot be solved. In a split it is
      // meant for one group. The solution and its note still appear: later steps need them.
      case 'skip':
        this.within(this.splitRuns() ? action.track | 0 : null, () => {
          const step = this.step;
          if (!step || step.type !== 'puzzle' || !this.p || this.p.solved) return;
          this.p.resolved = true;
          this.solve(step, null);
        });
        s.paused = false;
        break;
      case 'kick': s.players = s.players.filter((p) => p.id !== action.id); this.dealAll(); break;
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
    if (step.type === 'split') this.startSplit(step);
    this.effect(step.type === 'split' ? 'story' : step.type);
  }

  // Normally the next step. "next" in a step or go() in logic.js lead elsewhere (by id).
  onward() {
    const steps = this.game.steps, target = this.s.go || steps[this.s.step].next;
    this.s.go = null;
    const i = target === 'end' ? steps.length : target ? steps.findIndex((x) => x.id === target) : -1;
    this.enter(i >= 0 ? i : this.s.step + 1);
  }

  next() {
    const step = this.step;
    if (!step || this.s.paused) return;
    if (this.track) { if (this.p.solved) this.nextInTrack(); return; }
    if (step.type === 'split') {
      const x = this.s.split;
      if (x.stage === 'joined') { this.onward(); return; }
      if (x.stage !== 'brief') return;
      x.stage = 'run';
      this.place();
      this.tracks().forEach((i) => this.within(i, () => this.setUp(this.step)));
      this.effect('puzzle');
    } else if (step.type === 'puzzle') {
      if (this.p.solved) this.onward();
    } else if (step.type === 'story' && this.s.page + 1 < step.pages.length) {
      this.s.page++;
      this.effect('page');
    } else {
      this.onward();
    }
  }

  nextInTrack() {
    const track = this.track;
    this.vote = null;
    track.at++;
    if (this.step) { this.setUp(this.step); this.effect('puzzle'); return; }
    track.done = true;
    track.p = null;
    this.within(null, () => {
      if (this.active().length) { this.dealAll(); this.effect('press', 'Verstärkung kommt!'); } else { this.s.split.stage = 'joined'; this.effect('charge'); }
    });
  }

  setUp(step) {
    const lock = step.lock;
    this.p = {
      solved: false, resolved: false, hints: 0, ms: 0, offerAt: this.rules.offerMs, wrong: 0, lockedUntil: 0,
      owner: {}, holding: {}, holdSince: 0, passed: {}, done: [], message: '',
      dials: lock.type === 'dials' ? lock.dials.map((d) => d.start || 0) : null,
    };
    if (lock.type === 'custom') { this.p.m = {}; this.run(step, 'init', this.context(step)); }
    this.deal();
  }

  // ---- A game's own mini games (logic.js) ----------------------------------
  // A module may have init, action, tick and view; its state is ctx.m (JSON only).

  module(step) { return this.game.logic[step.lock.module]; }
  // On the TV a mistake in a game must not end the evening: the puzzle is marked as
  // broken and can be skipped. Tests and check-game.js still see the error.
  run(step, name, ...args) {
    try {
      const mod = this.module(step);
      return mod[name] ? mod[name](...args) : undefined;
    } catch (e) {
      if (!this.tolerant) throw e;
      if (!this.p.broken) { this.p.broken = true; this.onBroken(step.title, e); }
      return undefined;
    }
  }
  context(step) {
    const p = this.p;
    return {
      m: p.m, step, owner: p.owner, now: () => this.now(), random: () => this.random(),
      here: () => this.here(), locked: () => this.now() < p.lockedUntil, changed: () => { this.dirty = true; },
      solve: (player) => this.solve(step, player || null), wrong: (text) => this.wrong(text),
      effect: (type, text, data) => this.effect(type, text, data),
      // Kept for the whole game, so that later puzzles can build on earlier ones (JSON only).
      shared: this.s.shared = this.s.shared || {},
      go: (id) => { this.s.go = id; },
    };
  }

  photoTaken(token) {
    const player = this.player(token);
    this.within(player ? this.scopeOf(player) : null, () => this.takePhoto(player));
    this.changed();
  }
  takePhoto(player) {
    const step = this.step;
    if (!player || !step || step.type !== 'puzzle' || step.lock.module !== 'photo' || this.p.solved || this.s.paused) throw new Error('Gerade wird kein Foto gebraucht.');
    this.s.photo = this.now();
    this.solve(step, player);
  }

  // Everything that is handed out: cards, dials and sequence buttons.
  parts(step) {
    const ids = (step.cards || []).map((c, i) => 'card' + i);
    if (step.lock.type === 'dials') step.lock.dials.forEach((d, i) => ids.push('dial' + i));
    if (step.lock.type === 'sequence') step.lock.buttons.forEach((b, i) => ids.push('button' + i));
    for (let i = 0; i < (step.lock.parts || 0); i++) ids.push('part' + i);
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
    this.within(this.scopeOf(player), () => this.phoneDoes(player, action));
  }

  phoneDoes(player, action) {
    if (action.do === 'next') { this.next(); this.changed(); return; }
    if (action.do === 'switch') {
      const side = this.splitRuns() && !this.s.paused ? this.otherSide(player) : undefined;
      if (side !== undefined) { this.assign(player.id, side); this.within(null, () => this.dealAll()); this.changed(); }
      return;
    }
    if (action.do === 'leave') {
      this.s.players = this.s.players.filter((p) => p !== player);
      delete this.online[player.id];
      this.within(null, () => this.dealAll()); this.changed(); return;
    }
    const step = this.step;
    if (!step || step.type !== 'puzzle' || this.p.solved || this.s.paused) return;
    // A phone plays a sound or uses its microphone: no radio for a while.
    if (action.do === 'ear') { this.p.earMs = this.p.ms + 12000; this.changed(); return; }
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
    if (action.do === 'code' && lock.answer && (lock.type === 'code' || lock.type === 'custom')) {
      if (locked) return;
      const text = normalize(action.text);
      if (!text) return;
      if ([].concat(lock.answer).some((a) => normalize(a) === text)) this.solve(step, player);
      else {
        const near = Object.keys(lock.replies || {}).find((k) => normalize(k) === text);
        this.wrong(near ? lock.replies[near] : player.name + ' hat „' + String(action.text).slice(0, 20) + '“ probiert. Leider falsch.');
      }
    } else if (lock.type === 'custom') {
      this.run(step, 'action', this.context(step), player, action);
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
    this.p.lockedUntil = this.now() + this.rules.lockoutMs;
    this.p.message = text;
    this.effect('wrong', text);
  }

  solve(step, player) {
    const p = this.p;
    if (p.solved) return;
    p.solved = true;
    p.message = '';
    this.vote = null;
    const cost = Array.from({ length: p.hints }, (x, i) => this.cost(i)).reduce((a, b) => a + b, 0);
    this.s.results[this.key] = {
      title: step.title, hints: p.hints, resolved: p.resolved, wrong: p.wrong, ms: p.ms,
      points: p.resolved ? 0 : Math.max(0, (step.points === undefined ? this.rules.points : step.points) - cost), by: player ? player.name : '',
    };
    this.effect('solved');
  }

  // ---- Hints -------------------------------------------------------------

  needed() { return Math.floor(this.here().length / 2) + 1; }

  ask(player) {
    if (this.vote) { this.cast(player, true); return; }
    this.vote = { yes: { [player.id]: true }, no: {}, by: player.name, until: this.now() + this.rules.voteMs };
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
    if (p.hints < (step.hints || []).length) {
      p.hints++;
      p.offerAt = p.ms + this.rules.offerMs;
      this.effect('hint', step.hints[p.hints - 1]);
    } else {
      p.resolved = true;
      this.solve(step, null);
    }
  }

  // ---- Clock -------------------------------------------------------------

  // Called about four times a second.
  tick() { this.within(null, () => this.tickAll()); }

  // What has to be sent out when it changes by itself.
  signs() { const list = [this.everyone().length, this.fxCount, !!(this.game && this.step && this.quiet(this.step))]; this.eachScope(() => list.push([this.scope, this.here().length, !!this.vote, this.offer()])); return JSON.stringify(list); }

  tickAll() {
    const now = this.now();
    const passed = Math.min(2000, Math.max(0, now - this.lastTick));   // Standby is not play time.
    this.lastTick = now;
    const before = this.signs();
    if (this.working()) {
      this.s.playedMs += passed;
      if (this.splitRuns()) this.place();
      this.eachScope(() => { if (this.open()) this.tickPuzzle(this.step, passed, now); });
    }
    if (this.dirty || before !== this.signs()) { this.dirty = false; this.changed(); }
  }

  tickPuzzle(step, passed, now) {
    this.p.ms += passed;
    this.deal();
    if (this.vote) { if (now > this.vote.until) this.vote = null; else this.countVotes(); }
    if (step.lock.type === 'custom' && !this.p.solved) this.run(step, 'tick', this.context(step), passed);
    if (step.lock.type === 'hold' && !this.p.solved) this.checkHold(step);
    if (step.lock.type === 'rhythm' && !this.p.solved && Object.keys(this.p.passed).length) this.checkRhythm(step, null);
  }

  // Is there a puzzle in this scope that people are working on?
  open() { const step = this.step; return !!(step && step.type === 'puzzle' && this.p && !this.p.solved && this.here().length); }
  working() { let any = false; if (!this.s.paused) this.eachScope(() => { any = any || this.open(); }); return any; }

  get fast() { let any = false; if (!this.s.paused) this.eachScope(() => { any = any || (this.open() && !!this.step.lock.fast); }); return any; }

  offer() { return !!(this.p && !this.p.solved && !this.vote && this.p.ms >= this.p.offerAt); }
  changed() { this.onChange(); }

  // ---- Views -------------------------------------------------------------

  taken() {
    const list = [];
    this.game.steps.forEach((step, i) => {
      if (step.type === 'split') step.branches.forEach((b, t) => b.steps.forEach((x, k) => { if (this.s.results[i + '/' + t + '/' + k]) list.push(x); }));
      else if (this.s.results[i]) list.push(step);
    });
    return list;
  }

  score() {
    const results = Object.keys(this.s.results).map((k) => this.s.results[k]);
    return results.reduce((sum, r) => sum + r.points, 0);
  }

  summary() {
    const game = this.game;
    const limit = (game.minutes || 0) * 60000, rules = this.rules;
    // Puzzles on a path the team did not take do not count against it.
    const bonus = limit ? Math.round(rules.timeBonus * Math.max(0, limit - this.s.playedMs) / limit / 10) * 10 : 0;
    const most = this.taken().reduce((sum, x) => sum + (x.points === undefined ? rules.points : x.points), 0) + (limit ? rules.timeBonus : 0);
    const share = most ? (this.score() + bonus) / most : 1;
    const ranks = game.ranks || ['Tapfer durchgehalten', 'Solide Spürnasen', 'Meisterhafte Rätsellöser', 'Legendär!'];
    return {
      results: this.resultKeys().map((k) => this.s.results[k]),
      points: this.score(), bonus, total: this.score() + bonus, playedMs: this.s.playedMs,
      rank: ranks[Math.min(ranks.length - 1, share >= 0.85 ? 3 : share >= 0.6 ? 2 : share >= 0.35 ? 1 : 0)],
      title: game.finale.title, text: game.finale.text, art: game.finale.art, effect: game.finale.effect || '',
    };
  }

  common() {
    const s = this.s;
    const game = this.game;
    const view = {
      phase: s.phase, paused: !!s.paused, fx: this.fx, fxn: this.fxCount,
      players: s.players.map((p) => ({ id: p.id, name: p.name, color: p.color, here: !!this.online[p.id] })),
    };
    if (game) {
      view.game = { id: game.id, title: game.title, subtitle: game.subtitle, theme: game.theme || {}, minPlayers: game.minPlayers || 1, minutes: game.minutes };
      if (game.minutes) view.leftMs = game.minutes * 60000 - s.playedMs; else view.playedMs = s.playedMs;
      if (!this.rules.score) view.noScore = true;
      view.running = this.within(null, () => this.working());
      view.score = this.score();
      view.progress = { done: Object.keys(s.results).length, of: allPuzzles(game).length };
    }
    // Clues collected so far, for the last puzzle and the notebook on the phones.
    // noteSteps: a note only needed for the next steps disappears afterwards.
    if (game) view.notes = this.resultKeys().filter((k) => { const n = this.stepAt(k).noteSteps; return !n || s.step <= parseInt(k, 10) + n; }).map((k) => this.stepAt(k).note).filter(Boolean);
    if (s.photo) view.photo = s.photo;
    const step = this.step;
    if (step) {
      view.step = { type: step.type, title: step.title || '', chapter: step.chapter || (this.track ? this.splitStep().chapter : '') || '', key: this.key };
      if (this.quiet(step)) view.step.quiet = true;
      if (step.type === 'story') Object.assign(view.step, { text: step.pages[s.page], page: s.page, pages: step.pages.length, art: step.art });
      if (step.type === 'break') Object.assign(view.step, { text: step.text, art: step.art });
      if (step.type === 'puzzle') Object.assign(view.step, this.puzzleView(step));
    }
    if (s.phase === 'end') view.end = this.summary();
    return view;
  }

  // Steps where one has to listen or blow: the radio on the TV goes silent.
  quiet(step) {
    if (step.type === 'split') return step.radio === false || (this.s.split.stage === 'run' && this.s.split.tracks.some((t, i) => !t.done && this.within(i, () => this.quiet(this.step))));
    if (this.p && this.p.solved) return false;
    if (step.radio !== undefined) return !step.radio;
    return !!(this.p && this.p.earMs > this.p.ms) || (step.type === 'puzzle' && step.lock.type === 'rhythm');
  }

  puzzleView(step) {
    const p = this.p;
    const lock = step.lock;
    const hints = step.hints || [];
    const next = p.hints < hints.length ? this.cost(p.hints) : 0;
    const view = {
      solved: p.solved, resolved: p.resolved, message: p.message, lockedMs: Math.max(0, p.lockedUntil - this.now()),
      hints: hints.slice(0, p.hints), nextHint: { number: p.hints + 1, cost: next, resolve: p.hints >= hints.length },
      offer: this.offer(), broken: !!p.broken, lock: { type: lock.type, prompt: lock.prompt || '' },
    };
    if (this.vote) {
      view.vote = { by: this.vote.by, needed: this.needed(), yes: Object.keys(this.vote.yes), no: Object.keys(this.vote.no) };
    }
    if (p.solved) {
      view.success = step.success || '';
      view.points = this.s.results[this.key].points;
      if (p.resolved) view.solution = step.solution;
      if (step.note) view.note = step.note;
      if (lock.module === 'photo') view.photo = true;
    }
    if (lock.type === 'custom') Object.assign(view.lock, { module: lock.module, code: !!lock.answer });
    if (lock.type === 'code' || (lock.type === 'custom' && lock.answer)) Object.assign(view.lock, { digits: !!lock.digits, length: lock.length || 0 });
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
        return { id, title: g.title, subtitle: g.subtitle, minutes: g.minutes, players: (g.minPlayers || 1) + ' bis ' + (g.maxPlayers || (g.rules || {}).maxPlayers || MAX_PLAYERS), theme: g.theme || {} };
      });
    }
    const step = this.step;
    if (step && step.type === 'split') Object.assign(view.step, this.splitView(step));
    if (step && step.type === 'puzzle') this.tvPuzzle(step, view.step);
    return view;
  }

  tvPuzzle(step, view) {
    if (step.lock.type === 'custom' && !this.p.solved) view.m = this.run(step, 'view', this.context(step), null) || {};
    return Object.assign(view, { text: step.tv.text || '', art: step.tv.art || '', wide: !!step.tv.wide, beat: step.tv.beat });
  }

  splitView(step) {
    const x = this.s.split;
    return {
      stage: x.stage, text: x.stage === 'joined' ? step.joined : step.text,
      tracks: step.branches.map((b, i) => {
        const track = x.tracks[i], view = { place: b.place, done: track.done, at: track.at, of: b.steps.length, members: this.s.players.filter((p) => x.group[p.id] === i && !track.done).map((p) => p.id) };
        if (x.stage === 'run' && !track.done) view.step = this.within(i, () => this.tvPuzzle(this.step, Object.assign({ title: this.step.title, key: this.key }, this.puzzleView(this.step))));
        return view;
      }),
    };
  }

  phoneView(token) {
    const player = this.player(token);
    if (!player) return { phase: 'gone' };
    return this.within(this.scopeOf(player), () => this.phoneSees(player));
  }

  phoneSees(player) {
    const view = this.common();
    view.me = player.id;
    view.fx = this.fx.filter((f) => f.track === undefined || f.track === this.scope);
    const split = this.splitStep(), x = this.s.split;
    if (split) {
      const mine = x.group[player.id];
      if (x.stage !== 'run') Object.assign(view.step, this.splitView(split));
      view.split = {
        stage: x.stage, place: mine === undefined ? '' : split.branches[mine].place,
        with: this.s.players.filter((p) => p !== player && x.group[p.id] === mine).map((p) => p.name),
        cards: x.stage === 'run' ? (x.seen[player.id] || []).map((i) => split.branches[i].card).filter(Boolean) : [],
        help: x.stage === 'run' && x.helps[player.id] && this.step ? this.step.help || '' : '',
        last: x.stage === 'run' && !!this.track && this.track.at + 1 >= split.branches[mine].steps.length && this.active().length > 1,
        walk: this.splitRuns() && this.otherSide(player) !== undefined ? split.branches[this.otherSide(player)].place : '',
      };
    }
    const step = this.step;
    if (step && step.type === 'puzzle') {
      const mine = (kind, list) => list.map((x, i) => Object.assign({ index: i }, x)).filter((x) => this.p.owner[kind + x.index] === player.id);
      view.step.task = step.task || '';
      if (step.lock.type === 'custom' && !this.p.solved) view.step.m = this.run(step, 'view', this.context(step), player) || {};
      view.step.cards = mine('card', step.cards || []);
      if (step.lock.type === 'dials') view.step.lock.mine = mine('dial', step.lock.dials).map((d) => ({ index: d.index, label: d.label, value: d.values[this.p.dials[d.index]] }));
      if (step.lock.type === 'sequence') view.step.lock.mine = mine('button', step.lock.buttons).map((b) => ({ index: b.index, label: b.label, art: b.art }));
    }
    return view;
  }

  // ---- Saving ------------------------------------------------------------

  save() {
    if (this.s.phase !== 'play' && this.s.phase !== 'end') return null;
    return { version: 1, s: this.s, p: this.mainP };
  }

  // Continues a saved game; false if it does not fit the installed games.
  restore(saved) {
    if (!saved || saved.version !== 1 || !saved.s || !this.games[saved.s.gameId]) return false;
    const steps = this.games[saved.s.gameId].steps;
    const step = steps[saved.s.step];
    if (saved.s.phase === 'play' && (!step || (step.type === 'puzzle') !== !!saved.p)) return false;
    if (saved.s.phase === 'play' && step.type === 'split' && (!saved.s.split || saved.s.split.tracks.length !== step.branches.length)) return false;
    this.scope = null;
    this.s = saved.s;
    this.p = saved.p;
    this.votes = {};
    this.eachScope(() => { if (this.p) { this.p.holding = {}; this.p.holdSince = 0; this.p.lockedUntil = 0; } });
    this.s.players.forEach((p) => { p.seen = this.now(); });
    this.s.paused = false;
    this.lastTick = this.now();
    this.dealAll();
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
  need(game.minutes === undefined || game.minutes > 0, 'minutes ungültig (weglassen heißt: kein Zeitlimit)');
  need(game.finale && game.finale.title && game.finale.text, 'finale fehlt');
  need(Array.isArray(game.steps) && game.steps.length, 'steps fehlt');
  const check = (step, at, split) => {
    if (split) need(step.type === 'puzzle' && ['code', 'custom'].indexOf((step.lock || {}).type) >= 0, at + 'in einer Aufteilung gehen nur Rätsel mit code oder custom');
    if (step.type === 'split') {
      need(step.text && step.joined, at + 'text oder joined fehlt');
      need(Array.isArray(step.branches) && step.branches.length > 1, at + 'braucht mindestens 2 branches');
      (step.branches || []).forEach((b, i) => {
        need(b.place && Array.isArray(b.steps) && b.steps.length, at + 'Gruppe ' + (i + 1) + ' braucht place und steps');
        (b.steps || []).forEach((x, k) => check(x, at + 'Gruppe ' + (i + 1) + ', Rätsel ' + (k + 1) + ': ', true));
      });
    } else if (step.type === 'story') need(Array.isArray(step.pages) && step.pages.length, at + 'pages fehlt');
    else if (step.type === 'break') need(step.text, at + 'text fehlt');
    else if (step.type === 'puzzle') {
      const lock = step.lock || {};
      const answer = lock.answer;
      need(step.title && step.tv, at + 'title oder tv fehlt');
      need(step.hints === undefined || (Array.isArray(step.hints) && step.hints.every(Boolean)), at + 'hat leere Tipps');
      need(step.solution, at + 'solution (Auflösung) fehlt');
      if (lock.type === 'code') need([].concat(answer).every((a) => normalize(a)), at + 'answer fehlt');
      else if (lock.type === 'dials') {
        need(Array.isArray(lock.dials) && Array.isArray(answer) && answer.length === lock.dials.length &&
          lock.dials.every((d, i) => d.values.indexOf(answer[i]) >= 0 && (d.links || []).every((l) => lock.dials[l.dial])), at + 'dials und answer passen nicht zusammen');
      } else if (lock.type === 'sequence') need(Array.isArray(answer) && answer.length && answer.every((i) => (lock.buttons || [])[i]), at + 'answer nennt unbekannte Knöpfe');
      else if (lock.type === 'rhythm') need(Array.isArray(answer) && answer.length > 1 && answer.every((x) => x > 0), at + 'answer fehlt');
      else if (lock.type === 'custom') need(game.logic && game.logic[lock.module] && game.logic[lock.module].view, at + 'logic.js kennt „' + lock.module + '“ nicht');
      else need(lock.type === 'hold', at + 'unbekanntes Schloss');
    } else errors.push(at + 'unbekannter Typ');
  };
  const ids = (game.steps || []).map((x) => x.id).filter(Boolean);
  need(new Set(ids).size === ids.length, 'eine Schritt-id gibt es doppelt');
  (game.steps || []).forEach((step, n) => need(!step.next || step.next === 'end' || ids.indexOf(step.next) >= 0, 'Schritt ' + (n + 1) + ': next nennt unbekannte id'));
  (game.steps || []).forEach((step, n) => check(step, 'Schritt ' + (n + 1) + ': ', false));
  return errors;
}

module.exports = { Engine, checkGame, allPuzzles, normalize, AWAY_MS, OFFER_MS, HINT_COST, POINTS };
