import { createHost } from './shell/host.js';
import { createHost as createPlatformHost } from './shell/host-dy.js';
import { start } from './shell/app.js';
import { createBattle } from './core/index.js';
import { SEED } from './contracts/index.js';

const host = typeof dy !== 'undefined' ? createPlatformHost() : createHost();
const app = start(host, createBattle(SEED));
window.addEventListener('pagehide', event => {
  if (!event.persisted) app.dispose();
});
