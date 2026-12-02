'use strict';

const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const app = express();
const PORT = Number(process.env.PORT || 10000);
const USER = process.env.VIEWER_USER || '';
const PASSWORD = process.env.VIEWER_PASSWORD || '';
const GAME_PATH = path.join(__dirname, 'americanhood.html');
const VIEWER_PATH = path.join(__dirname, 'viewer.html');

if (!USER || !PASSWORD || PASSWORD.length < 20) {
  console.error('Set VIEWER_USER and a VIEWER_PASSWORD of at least 20 characters.');
  process.exit(1);
}
if (!fs.existsSync(GAME_PATH)) {
  console.error('americanhood.html was not copied into the live-test image.');
  process.exit(1);
}

app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

app.use((req, res, next) => {
  if (req.path === '/healthz') return next();
  const header = req.headers.authorization || '';
  const [scheme, encoded] = header.split(' ');
  if (scheme !== 'Basic' || !encoded) {
    res.set('WWW-Authenticate', 'Basic realm="American Hood Live Test"');
    return res.status(401).send('Authentication required');
  }
  let decoded = '';
  try { decoded = Buffer.from(encoded, 'base64').toString('utf8'); } catch {}
  const separator = decoded.indexOf(':');
  const user = separator >= 0 ? decoded.slice(0, separator) : '';
  const pass = separator >= 0 ? decoded.slice(separator + 1) : '';
  if (user !== USER || pass !== PASSWORD) {
    res.set('WWW-Authenticate', 'Basic realm="American Hood Live Test"');
    return res.status(401).send('Invalid credentials');
  }
  next();
});

let browser;
let context;
let page;
let bootError = null;
let bootedAt = null;
const runtimeErrors = [];
const actionLog = [];
const pressedKeys = new Set();

function logAction(action, ok, detail = '') {
  actionLog.unshift({ time: new Date().toISOString(), action, ok, detail });
  if (actionLog.length > 40) actionLog.length = 40;
}

async function startBrowser() {
  browser = await chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows'
    ]
  });
  context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    httpCredentials: { username: USER, password: PASSWORD }
  });
  page = await context.newPage();
  page.on('pageerror', error => {
    runtimeErrors.unshift({ time: new Date().toISOString(), message: error.stack || error.message });
    if (runtimeErrors.length > 30) runtimeErrors.length = 30;
  });
  page.on('console', message => {
    if (message.type() === 'error') {
      runtimeErrors.unshift({ time: new Date().toISOString(), message: 'console: ' + message.text() });
      if (runtimeErrors.length > 30) runtimeErrors.length = 30;
    }
  });

  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    let payload = {};
    if (url.pathname.endsWith('/api/profile') && request.method() === 'GET') {
      payload = { profile: {
        id: 'american-hood-live-test',
        nickname: 'auqgestt',
        isAdmin: true,
        coins: 500,
        totalKills: 0,
        totalExp: 0,
        level: 1,
        unlockedSkins: ['default'],
        currentSkin: 'default',
        unlockedAuras: ['none'],
        currentAura: 'none',
        ownedVehicles: [],
        settings: {}
      }};
    } else if (url.pathname.endsWith('/api/single-campaign') && request.method() === 'GET') {
      payload = { campaign: null };
    } else if (url.pathname.endsWith('/api/single-campaign') && request.method() === 'PUT') {
      payload = { ok: true };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
  });

  await page.addInitScript(() => {
    localStorage.setItem('forestRobberToken', 'american-hood-isolated-live-test-token');
  });
  await page.goto('http://127.0.0.1:' + PORT + '/game', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#menuScreen.active', { timeout: 30000 });
  bootedAt = new Date().toISOString();
  logAction('Browser launched', true, 'American Hood menu loaded');
}

app.get('/healthz', (req, res) => res.json({ ok: true, service: 'american-hood-live-test' }));

app.get('/', (req, res) => res.sendFile(VIEWER_PATH));
app.get('/game', (req, res) => res.sendFile(GAME_PATH));

app.get('/api/status', async (req, res) => {
  res.json({
    ready: !!page && !page.isClosed(),
    bootError,
    bootedAt,
    url: page && !page.isClosed() ? page.url() : null,
    gameActive: page && !page.isClosed() ? await page.locator('#gameContainer').evaluate(el => el.classList.contains('playing')).catch(() => false) : false,
    runtimeErrors: runtimeErrors.slice(0, 12),
    recentActions: actionLog.slice(0, 12)
  });
});

app.get('/stream.mjpg', async (req, res) => {
  if (!page || page.isClosed()) return res.status(503).end('Browser not ready');
  res.writeHead(200, {
    'Cache-Control': 'no-store, no-cache, must-revalidate, private',
    'Pragma': 'no-cache',
    'Connection': 'keep-alive',
    'Content-Type': 'multipart/x-mixed-replace; boundary=ahframe'
  });
  let stopped = false;
  req.on('close', () => { stopped = true; });
  while (!stopped && page && !page.isClosed()) {
    try {
      const frame = await page.screenshot({ type: 'jpeg', quality: 58, scale: 'css' });
      res.write('--ahframe\r\nContent-Type: image/jpeg\r\nContent-Length: ' + frame.length + '\r\n\r\n');
      res.write(frame);
      res.write('\r\n');
    } catch (error) {
      if (!stopped) logAction('Screenshot stream', false, error.message);
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 180));
  }
  if (!res.writableEnded) res.end();
});

app.post('/api/action', async (req, res) => {
  if (!page || page.isClosed()) return res.status(503).json({ ok: false, error: 'Browser not ready' });
  const { type, key, x, y, button, text } = req.body || {};
  try {
    if (type === 'keyDown' && typeof key === 'string' && key.length <= 20) { await page.keyboard.down(key); pressedKeys.add(key); }
    else if (type === 'keyUp' && typeof key === 'string' && key.length <= 20) { await page.keyboard.up(key); pressedKeys.delete(key); }
    else if (type === 'press' && typeof key === 'string' && key.length <= 20) await page.keyboard.press(key);
    else if (type === 'click' && Number.isFinite(x) && Number.isFinite(y)) await page.mouse.click(x, y, { button: button === 'right' ? 'right' : 'left' });
    else if (type === 'move' && Number.isFinite(x) && Number.isFinite(y)) await page.mouse.move(x, y);
    else if (type === 'text' && typeof text === 'string' && text.length <= 100) await page.keyboard.type(text);
    else if (type === 'startGame') await page.locator('#playBtn').click();
    else if (type === 'releaseAll') { for (const pressed of pressedKeys) await page.keyboard.up(pressed).catch(() => {}); pressedKeys.clear(); }
    else return res.status(400).json({ ok: false, error: 'Unsupported or invalid action' });
    logAction(type, true, key || '');
    res.json({ ok: true });
  } catch (error) {
    logAction(type || 'unknown', false, error.message);
    res.status(500).json({ ok: false, error: error.message });
  }
});

app.listen(PORT, '0.0.0.0', async () => {
  console.log('American Hood live test service listening on ' + PORT);
  try {
    await startBrowser();
    console.log('American Hood test browser ready');
  } catch (error) {
    bootError = error.stack || error.message;
    console.error('Browser startup failed:', bootError);
  }
});

process.on('SIGTERM', async () => {
  try { if (browser) await browser.close(); } catch {}
  process.exit(0);
});
