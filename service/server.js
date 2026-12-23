'use strict';
// Serves the phone page, takes actions as POST /api and pushes the state as
// server-sent events. Plain Node, no packages. The TV app talks to it through
// localhost, the phones through the home network.
const fs = require('fs');
const http = require('http');
const https = require('https');
const os = require('os');
const path = require('path');
const { Engine, checkGame } = require('./engine');

const SILENT_MS = 16000;       // No answer from a phone for this long: it is gone.
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.webp': 'image/webp' };

function loadGames(dirs, log) {
  const games = {};
  dirs.forEach((dir) => {
    let names = [];
    try { names = fs.readdirSync(dir); } catch (e) { return; }
    names.sort().forEach((name) => {
      const file = path.join(dir, name, 'game.json');
      if (!fs.existsSync(file)) return;
      try {
        const game = JSON.parse(fs.readFileSync(file, 'utf8'));
        // A game's own mini games. Runs in the service, so only install games you trust.
        const logic = path.join(dir, name, 'logic.js');
        if (fs.existsSync(logic)) Object.defineProperty(game, 'logic', { value: require(logic) });
        const errors = checkGame(game);
        if (errors.length) throw new Error(errors.join('; '));
        Object.defineProperty(game, 'dir', { value: path.join(dir, name) });   // Not enumerable: never sent out.
        games[game.id] = game;
      } catch (e) { log('Spiel ' + name + ' übersprungen: ' + e.message); }
    });
  });
  return games;
}

function localAddress() {
  const all = os.networkInterfaces();
  const found = [];
  Object.keys(all).forEach((name) => all[name].forEach((a) => {
    if (a.family === 'IPv4' && !a.internal) found.push({ name, address: a.address });
  }));
  const home = found.filter((a) => /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(a.address));
  const wired = home.find((a) => /^(eth|en|wl)/.test(a.name));
  return (wired || home[0] || found[0] || { address: '127.0.0.1' }).address;
}

// Entered on the TV. Empty, or the same as in the web radio app: follow that app again.
function setStation(files, text) {
  let url = String(text || '').trim();
  if (!files.streamFile) throw new Error('Hier lässt sich kein Sender speichern.');
  if (url && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = 'http://' + url;
  if (url && !/^https?:\/\/[^\s\/]+\S*$/i.test(url)) throw new Error('Das ist keine Internetadresse. Sie beginnt mit http:// oder https://');
  if (/\.(m3u|pls|xspf)([?#]|$)/i.test(url)) throw new Error('Das ist nur eine Senderliste. Bitte die direkte Adresse des Streams eintragen.');
  const radio = station(null, files.radioFile);
  try {
    if (!url || (radio && radio.url === url)) { if (fs.existsSync(files.streamFile)) fs.unlinkSync(files.streamFile); return; }
    const name = url.replace(/^https?:\/\/(www\.)?/i, '').split(/[\/:?#]/)[0];
    fs.writeFileSync(files.streamFile + '.part', name + '\n' + url + '\n');
    fs.renameSync(files.streamFile + '.part', files.streamFile);
  } catch (e) { throw new Error('Der Sender ließ sich nicht speichern.'); }
}

// Which station to play: one written down by hand (a text file with the address and,
// if wanted, a name on another line) or else the last one of the web radio app.
function station(streamFile, radioFile) {
  const web = (u) => typeof u === 'string' && /^https?:\/\/[^\s]+$/i.test(u) ? u : '';
  const read = (f) => { try { return f ? { text: fs.readFileSync(f, 'utf8').replace(/^\ufeff/, ''), time: Math.round(fs.statSync(f).mtimeMs) } : null; } catch (e) { return null; } };
  const own = read(streamFile);
  if (own) {
    const lines = own.text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && l[0] !== '#');
    const url = lines.find(web);
    if (url) return { name: (lines.find((l) => !web(l)) || 'Radio').slice(0, 60), url, fallbackUrl: '', playing: true, savedAt: own.time, own: true };
  }
  const last = read(radioFile);
  let r = null; try { r = last && JSON.parse(last.text); } catch (e) { /* damaged: no radio */ }
  if (!r || !web(r.url)) return null;
  return { name: String(r.name || 'Radio').slice(0, 60), url: web(r.url), fallbackUrl: web(r.fallbackUrl), playing: r.playing === true, savedAt: Number(r.savedAt) || 0 };
}

function start(options) {
  const log = options.log || (() => {});
  const games = loadGames(options.gameDirs, log);
  const clients = new Set();
  let queued = false;
  let photo = null;              // The team's picture: only in memory, gone with the game.
  let tls = null;
  let savedText = '';
  let port = options.port;

  const send = (client) => {
    let view;
    try { view = client.token ? engine.phoneView(client.token) : Object.assign(engine.tvView(), {
      url: 'http://' + localAddress() + ':' + port + '/?k=' + engine.s.key, canResume: !!resumable }); } catch (e) { log('Ansicht: ' + e.stack); return; }
    client.res.write('data: ' + JSON.stringify(view) + '\n\n');
  };
  const broadcast = () => {
    if (queued) return;
    queued = true;
    setTimeout(() => { queued = false; if (!engine.s.photo) photo = null; clients.forEach(send); }, engine.fast ? 70 : 5);
  };
  const engine = new Engine({ games, onChange: broadcast, tolerant: true, onBroken: (title, e) => log('Rätsel „' + title + '“ hat einen Fehler: ' + e.stack) });

  const readSave = () => { try { return JSON.parse(fs.readFileSync(options.saveFile, 'utf8')); } catch (e) { return null; } };
  let resumable = readSave();
  if (resumable && (!resumable.s || resumable.s.phase !== 'play' || !games[resumable.s.gameId])) resumable = null;

  const store = () => {
    const state = engine.save();
    if (!state) return;
    const text = JSON.stringify(state);
    if (text === savedText) return;
    savedText = text;
    try {
      fs.writeFileSync(options.saveFile + '.part', text);
      fs.renameSync(options.saveFile + '.part', options.saveFile);
    } catch (e) { log('Spielstand nicht gespeichert: ' + e.message); }
  };

  const isLocal = (req) => /^(::1|(::ffff:)?127\.0\.0\.1)$/.test(req.socket.remoteAddress || '');
  const json = (res, code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
  };

  const file = (res, root, name) => {
    const full = path.normalize(path.join(root, name));
    const type = TYPES[path.extname(full).toLowerCase()];
    // No .json: that is where the solutions are.
    if (full.indexOf(path.normalize(root + path.sep)) !== 0 || !type) { json(res, 404, { error: 'nicht gefunden' }); return; }
    fs.readFile(full, (error, data) => {
      if (error) { json(res, 404, { error: 'nicht gefunden' }); return; }
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' });
      res.end(data);
    });
  };

  const events = (req, res, token) => {
    if (token ? !engine.player(token) : !isLocal(req)) { json(res, 403, { error: 'Bitte neu beitreten.' }); return; }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', Connection: 'keep-alive' });
    req.socket.setNoDelay(true);
    res.write('retry: 800\n\n');   // Try again quickly after a gap.
    const client = { res, token, socket: req.socket, beat: 0 };
    clients.add(client);
    if (token) engine.connect(token);
    send(client);
    let open = true;
    const close = () => {
      if (!open) return;
      open = false;
      clients.delete(client);
      if (token) engine.disconnect(token);
    };
    req.on('close', close);
    res.on('error', close);
  };

  const act = (req, body) => {
    if (body.do === 'away') return { away: engine.awaySeats(body.key) };
    if (body.do === 'beat') { clients.forEach((c) => { if (c.token && c.token === body.token) c.beat = Date.now(); }); return { ok: true }; }
    // The TV closes the app when another one opens. Until the saved game goes on, its
    // phones should wait instead of asking for a name again.
    if (body.do === 'join' && body.token && engine.s.phase === 'menu' && resumable && resumable.s.players.some((p) => p.token === body.token)) return { wait: true };
    if (body.do === 'join') return { token: engine.join(body.key, body.name, body.token).token };
    if (body.tv) {
      if (!isLocal(req)) throw new Error('Das geht nur am Fernseher.');
      if (body.do === 'resume') {
        if (!engine.restore(resumable)) throw new Error('Der Spielstand passt nicht mehr.');
        resumable = null;
      } else if (body.do === 'radio') { setStation(options, body.url); return { ok: true }; } else engine.tvAction(body);
    } else engine.phoneAction(body.token, body);
    if (!body.live) store();
    return { ok: true };
  };

  const handler = (req, res) => {
    const url = new (require('url').URL)(req.url, 'http://tv');
    let name;
    try { name = decodeURIComponent(url.pathname); } catch (e) { json(res, 400, { error: 'ungültig' }); return; }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' });
      res.end();
    } else if (req.method === 'POST' && name === '/photo') {
      const parts = []; let size = 0;
      req.on('data', (d) => { size += d.length; if (size > 1500000) req.destroy(); else parts.push(d); });
      req.on('end', () => {
        const data = Buffer.concat(parts);
        try {
          if (data[0] !== 0xff || data[1] !== 0xd8) throw new Error('Das ist kein Foto.');
          engine.photoTaken(url.searchParams.get('token') || ''); photo = data; store(); json(res, 200, { ok: true });
        } catch (e) { json(res, 400, { error: e.message }); }
      });
    } else if (req.method === 'POST' && name === '/api') {
      let text = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => { text += chunk; if (text.length > 10000) req.destroy(); });
      req.on('end', () => {
        try { json(res, 200, act(req, JSON.parse(text) || {})); } catch (e) { json(res, 400, { error: e.message }); }
      });
    } else if (req.method !== 'GET') json(res, 405, { error: 'ungültig' });
    else if (name === '/radio') {
      // Only for the TV itself. No station is fine: the game just has no radio.
      const r = isLocal(req) ? station(options.streamFile, options.radioFile) : null;
      if (r) json(res, 200, r); else json(res, 404, { error: 'Kein Sender gespeichert.' });
    } else if (name === '/info') json(res, 200, { tls });
    else if (name === '/photo.jpg') {
      if (!photo || !(isLocal(req) || engine.player(url.searchParams.get('token') || ''))) { json(res, 404, { error: 'nicht gefunden' }); return; }
      res.writeHead(200, { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' }); res.end(photo);
    } else if (name === '/events') events(req, res, url.searchParams.get('token') || '');
    else if (name === '/') file(res, path.join(__dirname, 'phone'), 'index.html');
    else if (/^\/games\/[a-z0-9-]+\/./.test(name)) {
      const parts = name.split('/');
      const game = games[parts[2]];
      if (game && !/logic\.js/i.test(name)) file(res, game.dir, parts.slice(3).join('/'));
      else json(res, 404, { error: 'nicht gefunden' });
    } else if (options.tvDir && name.indexOf('/tv/') === 0) file(res, options.tvDir, name.slice(4) || 'index.html');
    else file(res, path.join(__dirname, 'phone'), name.slice(1));
  };
  const server = http.createServer(handler);
  // Phones keep their line for the next press; a new encrypted one is slow in weak Wi-Fi.
  server.keepAliveTimeout = 60000;
  // The sensors of phones only work on encrypted pages. The certificate is made by
  // tools/build.sh, so phones show a warning once.
  let secure = null;
  if (options.tls) {
    secure = https.createServer(options.tls, handler);
    secure.keepAliveTimeout = 60000;
    secure.on('error', (e) => { log('https geht nicht: ' + e.message); tls = null; });
    secure.listen(options.tlsPort || 0, () => { tls = secure.address().port; });
  }

  const sockets = new Set();
  const remember = (socket) => { sockets.add(socket); socket.on('close', () => sockets.delete(socket)); };
  server.on('connection', remember);
  if (secure) secure.on('connection', remember);

  let slow = 0;
  const clock = setInterval(() => { try { if (engine.fast || ++slow % 5 === 0) engine.tick(); } catch (e) { log('Uhr: ' + e.stack); } }, 50);
  const saver = setInterval(store, 5000);
  // Phones answer each ping. One with an empty battery never says goodbye, its line
  // would look open for many minutes and the others would wait for it.
  const ping = setInterval(() => clients.forEach((c) => {
    if (c.beat && Date.now() - c.beat > SILENT_MS) c.socket.destroy();
    else c.res.write('event: ping\ndata: 1\n\n');
  }), options.pingMs || 4000);
  const stop = (done) => {
    [clock, saver, ping].forEach(clearInterval);
    store();
    clients.forEach((c) => c.res.end());
    if (secure) secure.close();
    server.close(done);
    // Idle lines would keep the service alive; the pause lets the last answers out.
    setTimeout(() => sockets.forEach((x) => x.destroy()), 300);
  };
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(options.port, () => { port = server.address().port; resolve({ port, engine, stop }); });
  });
}

module.exports = { start, loadGames };
