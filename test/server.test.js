'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { start } = require('../service/server');
const root = path.join(__dirname, '..');

const call = (port, method, url, body) => new Promise((resolve, reject) => {
  const req = http.request({ port, host: '127.0.0.1', method, path: url }, (res) => {
    let text = ''; res.setEncoding('utf8'); res.on('data', (d) => { text += d; }); res.on('end', () => resolve({ code: res.statusCode, text }));
  });
  req.on('error', reject); req.end(body && JSON.stringify(body));
});

test('Server: beitreten, spielen, Lösungen bleiben geheim', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exit-'));
  const s = await start({ port: 0, gameDirs: [path.join(root, 'games')], tvDir: path.join(root, 'app'), saveFile: path.join(dir, 'save.json') });
  try {
    assert.strictEqual((await call(s.port, 'GET', '/')).code, 200);
    assert.strictEqual((await call(s.port, 'GET', '/games/probe/game.json')).code, 404);
    assert.strictEqual((await call(s.port, 'GET', '/..%2fengine.js')).code, 404);
    assert.strictEqual((await call(s.port, 'GET', '/%2e%2e/engine.js')).code, 404);
    await call(s.port, 'POST', '/api', { tv: true, do: 'choose', game: 'probe' });
    const joined = JSON.parse((await call(s.port, 'POST', '/api', { do: 'join', key: s.engine.s.key, name: 'Anna' })).text);
    assert.ok(joined.token);
    const view = await new Promise((resolve) => {
      const req = http.get({ port: s.port, host: '127.0.0.1', path: '/events?token=' + joined.token }, (res) => {
        res.setEncoding('utf8'); let text = '';
        res.on('data', (d) => { text += d; const m = /data: (.*)\n\n/.exec(text); if (m) { req.destroy(); resolve(JSON.parse(m[1])); } });
      });
      req.on('error', () => {});
    });
    assert.strictEqual(view.phase, 'lobby');
    assert.strictEqual((await call(s.port, 'GET', '/events?token=falsch')).code, 403);
    assert.strictEqual((await call(s.port, 'POST', '/api', { tv: true, do: 'start' })).code, 200);
    assert.ok(JSON.parse(fs.readFileSync(path.join(dir, 'save.json'), 'utf8')).s.phase === 'play');
  } finally { await new Promise((r) => { s.stop(r); setTimeout(r, 500); }); fs.rmSync(dir, { recursive: true }); }
});
