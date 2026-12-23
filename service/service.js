'use strict';
// webOS wrapper: runs the game server while the TV app is open, no longer.
const fs = require('fs');
const path = require('path');
const Service = require('webos-service');
const { start } = require('./server');

const PORT = 8437;
const service = new Service('de.drs.exitgame.service');
let running = null;
let users = 0;
let quitTimer = null;

function writable(dirs) {
  return dirs.find((dir) => {
    try { fs.writeFileSync(path.join(dir, '.probe'), ''); fs.unlinkSync(path.join(dir, '.probe')); return true; } catch (e) { return false; }
  }) || '/tmp';
}

function run() {
  if (!running) {
    running = start({
      port: PORT,
      gameDirs: [path.join(__dirname, 'games'), '/media/internal/exitgames'],
      saveFile: path.join(writable(['/media/internal', __dirname]), 'exitgame-save.json'),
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
