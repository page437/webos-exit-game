'use strict';
// Runs the game on this computer: TV at /tv/index.html, phones at the address shown.
const path = require('path');
const os = require('os');
const fs = require('fs');
const { start } = require('../service/server');
const root = path.join(__dirname, '..');
const pem = (n) => fs.readFileSync(path.join(root, 'service/tls', n + '.pem'));
let tls = null; try { tls = { key: pem('key'), cert: pem('cert') }; } catch (e) { /* build.sh makes it */ }
start({ tls, tlsPort: process.env.PORT ? +process.env.PORT + 1 : 8438, port: +process.env.PORT || 8437, gameDirs: [path.join(root, 'games')], tvDir: path.join(root, 'app'),
  saveFile: process.env.SAVE || path.join(os.tmpdir(), 'exitgame-dev-save.json'), log: console.log })
  .then((s) => console.log('http://127.0.0.1:' + s.port + '/tv/index.html'));
