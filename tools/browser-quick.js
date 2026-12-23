'use strict';
// Runs the quick test in Chromium: the TV and two phones, splitting up included.
// Usage: NODE_PATH=<playwright> CHROME=<binary> node tools/browser-quick.js <output dir>
const path = require('path'), fs = require('fs'), os = require('os'); const { chromium } = require('playwright'); const { start } = require('../service/server');
const root = path.join(__dirname, '..'), out = process.argv[2]; fs.rmSync(path.join(out, 'save.json'), { force: true }); fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const s = await start({ port: 0, gameDirs: [path.join(root, 'games')], tvDir: path.join(root, 'app'), saveFile: path.join(out, 'save.json') }), e = s.engine, errors = [];
  const b = await chromium.launch({ executablePath: process.env.CHROME }); const watch = (p, n) => { p.on('pageerror', (x) => errors.push(n + ': ' + x.message)); return p; };
  const tv = watch(await b.newPage({ viewport: { width: 1920, height: 1080 } }), 'TV'); await tv.goto('http://127.0.0.1:' + s.port + '/tv/index.html'); await tv.waitForSelector('.tile'); await tv.screenshot({ path: out + '/menu.png' }); e.tvAction({ do: 'choose', game: 'schnelltest' });
  const phones = []; for (const n of ['Anna', 'Ben']) { const p = watch(await (await b.newContext({ viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true })).newPage(), n); await p.goto('http://127.0.0.1:' + s.port + '/?k=' + e.s.key); await p.fill('input', n); await p.click('text=Mitspielen'); await p.click('text=Ton und Sensoren einschalten'); await p.waitForSelector('text=Dein Handy kann'); phones.push(p); }
  const shot = async (n) => { await wait(400); await tv.screenshot({ path: out + '/' + n + '-tv.png' }); await Promise.all(phones.map((p, i) => p.screenshot({ path: out + '/' + n + '-h' + i + '.png' }))); };
  const all = (sel) => Promise.all(phones.map((p) => p.click(sel))), next = async () => { await phones[0].click('button:text-is("Weiter")'); await wait(300); };
  const of = (id) => phones[e.s.players.findIndex((p) => p.id === id)];
  e.tvAction({ do: 'start' });
  await shot('1'); await all('text=Ich höre den Ton'); await next();
  // Fake sensor events, the way a phone delivers them.
  const ev = (g, bt) => Promise.all(phones.map((p) => p.evaluate(([g, bt]) => dispatchEvent(new DeviceOrientationEvent('deviceorientation', { alpha: 0, beta: bt, gamma: g })), [g, bt])));
  await ev(0, 20); await wait(200); await ev(28, 20); await wait(300); await shot('2'); await ev(0, 20); await wait(1100); console.log('Neigen gelöst:', e.p.solved); await next();
  for (let i = 0; i < 40 && !e.p.solved; i++) { await Promise.all(phones.map((p) => p.evaluate(() => dispatchEvent(new DeviceMotionEvent('devicemotion', { acceleration: { x: 20, y: 0, z: 0 } }))))); await wait(90); } console.log('Schütteln gelöst:', e.p.solved); await next();
  await shot('4'); await all('text=Geht nicht'); await wait(300); await next();
  await shot('5'); await all('text=Das Bild passt'); await wait(300); await next();
  for (let r = 0; r < 2; r++) { await wait(300); const g = e.p.m.goal, ids = e.p.m.ids; for (const id of ids) { const x = await of(id).locator('.four button').nth(g[id]).boundingBox(); await of(id).mouse.move(x.x + 30, x.y + 30); await of(id).mouse.down(); } if (!r) await shot('6'); await wait(1900); for (const p of phones) await p.mouse.up(); }
  console.log('Punkte gelöst:', e.p.solved); await next(); await shot('7-auf'); await phones[0].click('text=Los geht'); await shot('7-los');
  const A = of(e.members(0)[0].id), B = of(e.members(1)[0].id); await A.fill('input', '7'); await A.click('text=Ausprobieren'); await shot('7-halb'); await A.click('button:has-text("Weiter: den anderen")'); await shot('7-hilfe'); console.log('Beide in einer Gruppe:', e.members(1).length === 2);
  for (let i = 0; i < 15; i++) await (i % 2 ? A : B).click('text=Pumpen'); await wait(200); await B.click('button:text-is("Weiter")'); await shot('7-zurueck'); console.log('Wieder zusammen:', e.s.split.stage === 'joined'); await next();
  await shot('8'); await A.fill('input', '72'); await A.click('text=Ausprobieren'); await wait(300); await next();
  await phones[0].setInputFiles('input[type=file]', { name: 'f.jpg', mimeType: 'image/jpeg', buffer: await tv.screenshot({ type: 'jpeg' }) }); await wait(700); await next(); await shot('9-ende');
  console.log('Phase', e.s.phase, 'Fehler:', errors); await b.close(); s.stop(); setTimeout(() => process.exit(0), 200);
})().catch((x) => { console.log('FEHLER', x.message.slice(0, 500)); process.exit(1); });
