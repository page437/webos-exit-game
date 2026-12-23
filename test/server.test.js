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

test('Radio: Sender nur für den Fernseher, nur echte Adressen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exit-')), radioFile = path.join(dir, 'sender.json');
  const s = await start({ port: 0, gameDirs: [path.join(root, 'games')], saveFile: path.join(dir, 'save.json'), radioFile });
  try {
    assert.strictEqual((await call(s.port, 'GET', '/radio')).code, 404);
    fs.writeFileSync(radioFile, JSON.stringify({ name: 'Test', url: 'http://sender.example/a', fallbackUrl: 'file:///etc/passwd', playing: true }));
    assert.deepStrictEqual(JSON.parse((await call(s.port, 'GET', '/radio')).text), { name: 'Test', url: 'http://sender.example/a', fallbackUrl: '', playing: true, savedAt: 0 });
    fs.writeFileSync(radioFile, JSON.stringify({ url: 'javascript:alert(1)' }));
    assert.strictEqual((await call(s.port, 'GET', '/radio')).code, 404);
  } finally { await new Promise((r) => s.stop(r)); }
});

test('Radio: ohne oder mit kaputter Datei einfach kein Sender, eigener Stream geht vor', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exit-')), radioFile = path.join(dir, 'sender.json'), streamFile = path.join(dir, 'radio.txt');
  const s = await start({ port: 0, gameDirs: [path.join(root, 'games')], saveFile: path.join(dir, 'save.json'), radioFile, streamFile });
  const ask = async () => { const r = await call(s.port, 'GET', '/radio'); return r.code === 200 ? JSON.parse(r.text) : r.code; };
  try {
    assert.strictEqual(await ask(), 404);
    for (const bad of ['', '{', 'null', '[]', '"x"', '{"url":5}']) { fs.writeFileSync(radioFile, bad); assert.strictEqual(await ask(), 404, bad); }
    for (const bad of ['', '# nur ein Kommentar', 'kein Link', 'file:///etc/passwd']) { fs.writeFileSync(streamFile, bad); assert.strictEqual(await ask(), 404, bad); }
    fs.writeFileSync(radioFile, JSON.stringify({ name: 'Webradio', url: 'http://a.example/1', playing: true }));
    assert.strictEqual((await ask()).name, 'Webradio');
    fs.writeFileSync(streamFile, '\ufeff# Mein Sender\r\nPartyradio\r\nhttps://b.example/live.mp3\r\n');
    const own = await ask();
    assert.deepStrictEqual([own.name, own.url, own.playing], ['Partyradio', 'https://b.example/live.mp3', true]);
    fs.writeFileSync(streamFile, 'https://b.example/live.mp3');
    assert.strictEqual((await ask()).name, 'Radio');
    fs.unlinkSync(streamFile); fs.mkdirSync(streamFile);
    assert.strictEqual((await ask()).name, 'Webradio');
    await call(s.port, 'POST', '/api', { tv: true, do: 'choose', game: 'probe' });
    assert.strictEqual(s.engine.s.phase, 'lobby');
  } finally { await new Promise((r) => s.stop(r)); }
});

test('Radio: Adresse am Fernseher eintragen, ändern und löschen', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'exit-')), radioFile = path.join(dir, 'sender.json'), streamFile = path.join(dir, 'radio.txt');
  const s = await start({ port: 0, gameDirs: [path.join(root, 'games')], saveFile: path.join(dir, 'save.json'), radioFile, streamFile });
  const set = async (url) => JSON.parse((await call(s.port, 'POST', '/api', { tv: true, do: 'radio', url })).text);
  const ask = async () => { const r = await call(s.port, 'GET', '/radio'); return r.code === 200 ? JSON.parse(r.text) : null; };
  try {
    for (const bad of ['file:///etc/passwd', 'javascript:alert(1)', 'http://', 'http://a b', 'http://a.example/x.m3u']) assert.ok((await set(bad)).error, bad);
    assert.strictEqual(await ask(), null);
    assert.ok((await set(' b.example/live.mp3 ')).ok);
    assert.deepStrictEqual([(await ask()).name, (await ask()).url, (await ask()).own], ['b.example', 'http://b.example/live.mp3', true]);
    fs.writeFileSync(radioFile, JSON.stringify({ name: 'Webradio', url: 'http://a.example/1', playing: true }));
    assert.strictEqual((await ask()).own, true);
    // The web radio's own address, just confirmed: keep following that app.
    await set('http://a.example/1');
    assert.strictEqual((await ask()).name, 'Webradio'); assert.ok(!fs.existsSync(streamFile));
    await set('http://b.example/2'); await set('');
    assert.strictEqual((await ask()).name, 'Webradio');
    await set('');
  } finally { await new Promise((r) => s.stop(r)); }
});
