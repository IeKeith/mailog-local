/*
 * View-only mode without the desktop shell: `npm run serve`, then open the printed
 * address in any browser. Syncing needs the desktop app (`npm start`).
 */
'use strict';
const path = require('path');
const os = require('os');
const { createApp } = require('./server');

const mock = process.argv.includes('--mock');
const base = process.env.MAILOG_HOME || path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'MaiLog Local');

createApp({ dataDir: path.join(base, mock ? 'data-demo' : 'data'), cacheDir: path.join(base, 'cache'), mock,
  port: Number(process.env.PORT) || (mock ? 38574 : 38573) })
  .then((app) => console.log('MaiLog Local is running at ' + app.url + (mock ? '  (demo data)' : '')))
  .catch((err) => { console.error(err.message); process.exit(1); });
