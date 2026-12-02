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
const agentState = {
  running: false,
  stopRequested: false,
  startedAt: null,
  finishedAt: null,
  scenario: null,
  currentStep: '',
  stepIndex: 0,
  totalSteps: 0,
  results: [],
  error: null,
  lastScreenshot: null
};

const agentWait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function runAutonomousSmokePatrol() {
  if (agentState.running) return;
  agentState.running = true;
  agentState.stopRequested = false;
  agentState.startedAt = new Date().toISOString();
  agentState.finishedAt = null;
  agentState.scenario = 'Городской патруль: движение и базовые клавиши';
  agentState.currentStep = 'Подготовка браузера';
  agentState.stepIndex = 0;
  agentState.results = [];
  agentState.error = null;
  const steps = [
    { label: 'Запуск одиночной тестовой игры', start: true },
    { label: 'Движение вверх (W)', key: 'w', duration: 1200 },
    { label: 'Поворот влево (A)', key: 'a', duration: 850 },
    { label: 'Движение вниз (S)', key: 's', duration: 900 },
    { label: 'Поворот вправо (D)', key: 'd', duration: 850 },
    { label: 'Взаимодействие (E)', key: 'e', press: true },
    { label: 'Дополнительное действие (F)', key: 'f', press: true },
    { label: 'Прыжок / действие (Пробел)', key: ' ', press: true }
  ];
  agentState.totalSteps = steps.length;
  const initialErrors = runtimeErrors.length;
  try {
    for (let i = 0; i < steps.length; i++) {
      if (agentState.stopRequested) break;
      const step = steps[i];
      agentState.stepIndex = i + 1;
      agentState.currentStep = step.label;
      if (step.start) {
        const active = await page.locator('#gameContainer').evaluate(el => el.classList.contains('playing')).catch(() => false);
        if (!active) await page.locator('#playBtn').click();
        await page.waitForTimeout(1800);
      } else if (step.press) {
        await page.keyboard.press(step.key);
        await agentWait(500);
      } else {
        await page.keyboard.down(step.key);
        pressedKeys.add(step.key);
        await agentWait(step.duration);
        await page.keyboard.up(step.key).catch(() => {});
        pressedKeys.delete(step.key);
        await agentWait(250);
      }
      agentState.results.unshift({ time: new Date().toISOString(), step: step.label, ok: true });
      logAction('Автотест: ' + step.label, true);
    }
    for (const pressed of pressedKeys) await page.keyboard.up(pressed).catch(() => {});
    pressedKeys.clear();
    agentState.currentStep = 'Снимок экрана и проверка ошибок';
    if (page && !page.isClosed()) agentState.lastScreenshot = await page.screenshot({ type: 'jpeg', quality: 65 });
    const newErrors = Math.max(0, runtimeErrors.length - initialErrors);
    const gameActive = page && !page.isClosed()
      ? await page.locator('#gameContainer').evaluate(el => el.classList.contains('playing')).catch(() => false)
      : false;
    agentState.results.unshift({
      time: new Date().toISOString(),
      step: 'Итоговая проверка',
      ok: !agentState.stopRequested && gameActive && newErrors === 0,
      detail: 'Игра активна: ' + gameActive + '; новых ошибок браузера: ' + newErrors
    });
    if (agentState.stopRequested) agentState.currentStep = 'Остановлено пользователем';
    else agentState.currentStep = gameActive && newErrors === 0 ? 'Сценарий завершён без новых ошибок браузера' : 'Завершено с замечаниями';
  } catch (error) {
    agentState.error = error.stack || error.message;
    agentState.currentStep = 'Ошибка автотестировщика';
    agentState.results.unshift({ time: new Date().toISOString(), step: 'Сбой автотеста', ok: false, detail: error.message });
    logAction('Автотест', false, error.message);
  } finally {
    for (const pressed of pressedKeys) await page.keyboard.up(pressed).catch(() => {});
    pressedKeys.clear();
    agentState.running = false;
    agentState.finishedAt = new Date().toISOString();
  }
}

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


app.get('/api/agent/vision/status', (req, res) => {
  res.json({ configured: !!process.env.OPENAI_API_KEY, model: process.env.OPENAI_MODEL || 'gpt-6.2-astra' });
});

app.post('/api/agent/vision/run', async (req, res) => {
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ ok: false, error: 'OPENAI_API_KEY is not configured in Render.' });
  if (!page || page.isClosed()) return res.status(503).json({ ok: false, error: 'Browser not ready' });
  if (agentState.running) return res.status(409).json({ ok: false, error: 'Agent is already running' });
  agentState.running = true;
  agentState.mode = 'vision';
  agentState.currentStep = 'Capturing screenshot';
  try {
    const shot = await page.screenshot({ type: 'jpeg', quality: 55 });
    const response = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + process.env.OPENAI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || 'gpt-6.2-astra',
        store: false,
        input: [{
          role: 'user',
          content: [
            { type: 'input_text', text: 'Analyze this American Hood game screenshot. Return only JSON: {"observation":"...","possible_bugs":["..."],"action":"press|hold|wait|stop","key":"w|a|s|d|e|f|space","duration_ms":500}. Choose one safe next action. Use only w,a,s,d,e,f,space. If a menu is visible, choose the action that starts the single-player game. Do not invent bugs.' },
            { type: 'input_image', image_url: 'data:image/jpeg;base64,' + shot.toString('base64'), detail: 'low' }
          ]
        }]
      })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error?.message || 'Vision API request failed: ' + response.status);
    const output = (data.output || []).flatMap(x => x.content || []).filter(x => x.type === 'output_text').map(x => x.text).join('\n');
    agentState.lastDecision = { observation: output.slice(0, 1200) };
    res.json({ ok: true, model: process.env.OPENAI_MODEL || 'gpt-6.2-astra', decision: output });
  } catch (error) {
    res.status(502).json({ ok: false, error: error.message });
  } finally {
    agentState.running = false;
  }
});

app.get('/api/agent/status', (req, res) => {
  const { lastScreenshot, ...publicState } = agentState;
  res.json(publicState);
});

app.get('/api/agent/screenshot.jpg', (req, res) => {
  if (!agentState.lastScreenshot) return res.status(404).end('No agent screenshot yet');
  res.set('Content-Type', 'image/jpeg');
  res.set('Cache-Control', 'no-store');
  res.send(agentState.lastScreenshot);
});

app.post('/api/agent/run', (req, res) => {
  if (!page || page.isClosed()) return res.status(503).json({ ok: false, error: 'Browser not ready' });
  if (agentState.running) return res.status(409).json({ ok: false, error: 'Agent is already running' });
  runAutonomousSmokePatrol();
  res.json({ ok: true, message: 'Autonomous smoke patrol started' });
});

app.post('/api/agent/stop', async (req, res) => {
  agentState.stopRequested = true;
  for (const pressed of pressedKeys) await page.keyboard.up(pressed).catch(() => {});
  pressedKeys.clear();
  res.json({ ok: true, message: 'Stop requested' });
});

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
