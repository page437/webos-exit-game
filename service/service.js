'use strict';
// webOS wrapper: runs the game server while the TV app is open, no longer.
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const Service = require('webos-service');
const { start } = require('./server');

const PORT = 8437;
const service = new Service('io.github.page437.exitgame.service');
let running = null;
let users = 0;
let quitTimer = null;

function writable(dirs) {
  return dirs.find((dir) => {
    try { fs.writeFileSync(path.join(dir, '.probe'), ''); fs.unlinkSync(path.join(dir, '.probe')); return true; } catch (e) { return false; }
  }) || '/tmp';
}

// The secure page needs a certificate. A package made on one's own computer may bring
// one along; otherwise every TV makes its own and keeps it, so nobody shares a key.
function certificate() {
  const load = (dir) => { try { return { key: fs.readFileSync(path.join(dir, 'key.pem')), cert: fs.readFileSync(path.join(dir, 'cert.pem')) }; } catch (e) { return null; } };
  const own = load(path.join(__dirname, 'tls'));
  if (own) return own;
  const dir = path.join(writable(['/media/internal', __dirname]), '.exitgame-tls');
  const kept = load(dir);
  if (kept) return kept;
  try {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, 0o700);
    const conf = path.join(dir, 'openssl.cnf');
    fs.writeFileSync(conf, '[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=Exit-Game\n[ext]\nsubjectAltName=DNS:exit-game.local\n');
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-sha256', '-days', '3650', '-config', conf,
      '-keyout', path.join(dir, 'key.pem'), '-out', path.join(dir, 'cert.pem')], { stdio: 'ignore', timeout: 30000 });
    fs.chmodSync(path.join(dir, 'key.pem'), 0o600);
  } catch (e) { console.log('Kein Zertifikat, also ohne Sensoren: ' + e.message); }
  return load(dir);
}

function run() {
  if (!running) {
    running = start({
      port: PORT, tls: certificate(), tlsPort: PORT + 1,
      gameDirs: [path.join(__dirname, 'games'), '/media/internal/exitgames'],
      saveFile: path.join(writable(['/media/internal', __dirname]), 'exitgame-save.json'),
      streamFile: '/media/internal/exitgame-radio.txt',
      radioFile: '/media/internal/webradio-sender.json',
      log: (text) => console.log(text),
    });
    running.catch(() => { running = null; });
  }
  return running;
}

const method = service.register('start');
method.on('request', (message) => {
  clearTimeout(quitTimer);
  users++;
  service.activityManager.create('exitgame', () => {});
  run().then((server) => message.respond({ returnValue: true, subscribed: true, port: server.port }))
    .catch((e) => message.respond({ returnValue: false, errorText: e.message }));
});
method.on('cancel', () => {
  users = Math.max(0, users - 1);
  if (users) return;
  // A moment's grace, in case the app is only restarting.
  quitTimer = setTimeout(() => {
    if (!running) process.exit(0);
    running.then((server) => { server.stop(); setTimeout(() => process.exit(0), 300); }, () => process.exit(0));
  }, 4000);
});
