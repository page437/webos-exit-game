'use strict';
// Plays the sample game in a real Firefox: one TV window and two phones, and
// saves screenshots. Usage: browser-check.js <port of dev.js> <output dir>
const net = require('net'); const fs = require('fs'); const path = require('path');
const [port, out] = process.argv.slice(2);
const base = 'http://127.0.0.1:' + port;
const game = JSON.parse(fs.readFileSync(path.join(__dirname, '../games/probe/game.json')));
let sock, buf = Buffer.alloc(0), id = 0; const waiting = {};
function send(name, params) { return new Promise((res, rej) => { const n = ++id; waiting[n] = [res, rej]; const m = JSON.stringify([0, n, name, params || {}]); sock.write(Buffer.byteLength(m) + ':' + m); }); }
function feed(d) {
  buf = Buffer.concat([buf, d]);
  for (;;) { const c = buf.indexOf(58); if (c < 0) return; const n = +buf.slice(0, c); if (buf.length < c + 1 + n) return;
    const m = JSON.parse(buf.slice(c + 1, c + 1 + n)); buf = buf.slice(c + 1 + n);
    if (Array.isArray(m) && waiting[m[1]]) { const w = waiting[m[1]]; delete waiting[m[1]]; if (m[2]) w[1](new Error(m[2].message)); else w[0](m[3]); } }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  for (let i = 0; ; i++) { try { await new Promise((r, j) => { sock = net.connect(2828, '127.0.0.1', r); sock.on('error', j); }); break; } catch (e) { if (i > 60) throw e; await sleep(250); } }
  sock.on('data', feed);
  await send('WebDriver:NewSession', { capabilities: { alwaysMatch: {} } });
  const js = async (code) => (await send('WebDriver:ExecuteScript', { script: code, args: [] })).value;
  const tv = (await send('WebDriver:GetWindowHandle')).value;
  const size = (w, h) => send('WebDriver:SetWindowRect', { width: w, height: h });
  const go = (h) => send('WebDriver:SwitchToWindow', { handle: h });
  const shot = async (name) => fs.writeFileSync(path.join(out, name + '.png'), Buffer.from((await send('WebDriver:TakeScreenshot', { full: false })).value, 'base64'));
  const key = async (k) => { await go(tv); await js('document.dispatchEvent(new KeyboardEvent("keydown",{keyCode:' + k + '}))'); await sleep(350); };
  const click = async (h, text) => { await go(h); const ok = await js('var b=[].slice.call(document.querySelectorAll("button")).find(function(b){return b.textContent.indexOf(' + JSON.stringify(text) + ')>=0});if(b)b.click();return !!b'); if (!ok) throw new Error('Knopf fehlt: ' + text + ' / ' + await js('return document.body.innerText')); await sleep(250); };
  await size(1920, 1165); await send('WebDriver:Navigate', { url: base + '/tv/index.html' }); await sleep(900);
  console.log('Fenster', await js('return innerWidth+"x"+innerHeight')); await shot('tv1-menu');
  await key(13); const url = await js('return [].slice.call(document.querySelectorAll("p")).map(function(p){return p.textContent}).find(function(t){return /\\?k=/.test(t)})');
  const k = url.split('k=')[1]; const phones = [];
  for (const [n, host] of [['Anna', '127.0.0.1'], ['Ben', 'localhost']]) {
    const h = (await send('WebDriver:NewWindow', { type: 'window' })).handle; await go(h); await size(500, 900);
    await send('WebDriver:Navigate', { url: 'http://' + host + ':' + port + '/?k=' + k }); await sleep(300); if (n === 'Anna') await shot('p1-join');
    await js('document.querySelector("input").value=' + JSON.stringify(n)); await click(h, 'Mitspielen'); await sleep(400); phones.push(h);
  }
  await go(tv); await sleep(300); await shot('tv2-lobby'); await key(13); await shot('tv3-story');
  let n = 0;
  for (const step of game.steps) {
    if (step.type === 'story') { for (const p of step.pages) await click(phones[0], 'Weiter'); continue; }
    if (step.type === 'break') { await click(phones[1], 'Weiter'); continue; }
    n++; await go(tv); await sleep(900); await shot('tv-raetsel' + n); await go(phones[0]); await shot('p-raetsel' + n);
    if (n === 1) { await click(phones[0], 'Tipp 1'); await go(phones[1]); await sleep(300); await shot('p-abstimmung'); await click(phones[1], 'Ja'); await go(tv); await sleep(300); await shot('tv-tipp'); }
    const l = step.lock;
    if (l.type === 'code') { await go(phones[1]); await js('document.querySelector("input").value="753"'); await click(phones[1], 'Ausprobieren'); }
    if (l.type === 'dials') { for (let i = 0; i < 3; i++) { for (const h of phones) for (let r = 0; r < 4; r++) { await go(h); const t = await js('var d=[].slice.call(document.querySelectorAll(".dial")).find(function(d){return d.querySelector("small").textContent===' + JSON.stringify(l.dials[i].label) + '});if(!d)return "";var v=d.querySelector("b").textContent;if(v!==' + JSON.stringify(l.answer[i]) + ')d.querySelectorAll("button")[1].click();return v'); if (!t || t === l.answer[i]) break; await sleep(200); } } await click(phones[0], 'Hebel'); }
    if (l.type === 'sequence') for (const i of l.answer) for (const h of phones) { await go(h); await js('var b=[].slice.call(document.querySelectorAll(".keys button")).find(function(b){return b.textContent===' + JSON.stringify(l.buttons[i].label) + '});if(b)b.click()'); await sleep(200); }
    if (l.type === 'rhythm') for (const h of phones) { await go(h); await js('var p=document.getElementById("pad"),t=0;[0].concat(' + JSON.stringify(l.answer) + ').forEach(function(g){t+=g*400;setTimeout(function(){p.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))},t)})'); await sleep(1900); }
    if (l.type === 'hold') { for (const h of phones) { await go(h); await js('document.querySelector(".pad").dispatchEvent(new PointerEvent("pointerdown",{bubbles:true}))'); } await go(tv); await sleep(1300); await shot('tv-halten'); await sleep(2600); }
    await go(tv); await sleep(400); const text = await js('return document.getElementById("main").innerText'); console.log(n, step.title, /Geschafft/.test(text) ? 'gelöst' : 'NICHT GELÖST: ' + text); if (n === 1) await shot('tv-geloest');
    await click(phones[0], 'Weiter');
  }
  await go(tv); await sleep(2600); await shot('tv9-ende'); await go(phones[0]); await shot('p9-ende');
  await send('Marionette:Quit', {}); process.exit(0);
})().catch((e) => { console.log('FEHLER', e.message); process.exit(1); });
