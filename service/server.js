'use strict';
// Serves the phone page, takes actions as POST /api and pushes the state as
// server-sent events. Plain Node, no packages. The TV app talks to it through
// localhost, the phones through the home network.
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const { Engine, checkGame } = require('./engine');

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

function start(options) {
  const log = options.log || (() => {});
  const games = loadGames(options.gameDirs, log);
  const clients = new Set();
  let queued = false;
  let savedText = '';
  let port = options.port;

  const send = (client) => {
    const view = client.token ? engine.phoneView(client.token) : Object.assign(engine.tvView(), {
      url: 'http://' + localAddress() + ':' + port + '/?k=' + engine.s.key, canResume: !!resumable });
    client.res.write('data: ' + JSON.stringify(view) + '\n\n');
  };
  const broadcast = () => {
    if (queued) return;
    queued = true;
    setImmediate(() => { queued = false; clients.forEach(send); });
  };
  const engine = new Engine({ games, onChange: broadcast });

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
    const client = { res, token };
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
    if (body.do === 'join') return { token: engine.join(body.key, body.name, body.token).token };
    if (body.tv) {
      if (!isLocal(req)) throw new Error('Das geht nur am Fernseher.');
      if (body.do === 'resume') {
        if (!engine.restore(resumable)) throw new Error('Der Spielstand passt nicht mehr.');
        resumable = null;
      } else engine.tvAction(body);
    } else engine.phoneAction(body.token, body);
    store();
    return { ok: true };
  };

  const server = http.createServer((req, res) => {
    const url = new (require('url').URL)(req.url, 'http://tv');
    let name;
    try { name = decodeURIComponent(url.pathname); } catch (e) { json(res, 400, { error: 'ungültig' }); return; }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Content-Type' });
      res.end();
    } else if (req.method === 'POST' && name === '/api') {
      let text = '';
      req.setEncoding('utf8');
      req.on('data', (chunk) => { text += chunk; if (text.length > 10000) req.destroy(); });
      req.on('end', () => {
        try { json(res, 200, act(req, JSON.parse(text) || {})); } catch (e) { json(res, 400, { error: e.message }); }
      });
    } else if (req.method !== 'GET') json(res, 405, { error: 'ungültig' });
    else if (name === '/events') events(req, res, url.searchParams.get('token') || '');
    else if (name === '/') file(res, path.join(__dirname, 'phone'), 'index.html');
    else if (/^\/games\/[a-z0-9-]+\/./.test(name)) {
      const parts = name.split('/');
      const game = games[parts[2]];
      if (game) file(res, game.dir, parts.slice(3).join('/'));
      else json(res, 404, { error: 'nicht gefunden' });
    } else if (options.tvDir && name.indexOf('/tv/') === 0) file(res, options.tvDir, name.slice(4) || 'index.html');
    else file(res, path.join(__dirname, 'phone'), name.slice(1));
  });

  const clock = setInterval(() => engine.tick(), 250);
  const saver = setInterval(store, 5000);
  const ping = setInterval(() => clients.forEach((c) => c.res.write('event: ping\ndata: 1\n\n')), 8000);
  const stop = (done) => {
    [clock, saver, ping].forEach(clearInterval);
    store();
    clients.forEach((c) => c.res.end());
    server.close(done);
  };
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(options.port, () => { port = server.address().port; resolve({ port, engine, stop }); });
  });
}

module.exports = { start, loadGames };
