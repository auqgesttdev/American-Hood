const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const htmlPath = path.join(process.cwd(), 'americanhood.html');
const artifactsDir = path.join(process.cwd(), 'test-results');

(async () => {
  fs.mkdirSync(artifactsDir, { recursive: true });
  const html = fs.readFileSync(htmlPath, 'utf8');
  const server = http.createServer((req, res) => {
    if (req.url === '/' || req.url === '/americanhood.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(html);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
  const runtimeErrors = [];
  const failedRequests = [];

  page.on('pageerror', error => runtimeErrors.push(error.stack || error.message));
  page.on('requestfailed', request => {
    const url = request.url();
    if (url.startsWith('http://127.0.0.1:' + address.port + '/')) {
      failedRequests.push(request.method() + ' ' + url + ': ' + (request.failure()?.errorText || 'failed'));
    }
  });

  await page.addInitScript(() => {
    window.__AH_LIVE_TEST_ENABLED__ = true;
    localStorage.setItem('forestRobberToken', 'american-hood-playwright-test-token');
  });

  await page.route('**/api/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    let payload = {};
    if (url.pathname.endsWith('/api/profile') && request.method() === 'GET') {
      payload = {
        profile: {
          id: 'playwright-local-test',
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
        }
      };
    } else if (url.pathname.endsWith('/api/single-campaign') && request.method() === 'GET') {
      payload = { campaign: null };
    } else if (url.pathname.endsWith('/api/single-campaign') && request.method() === 'PUT') {
      payload = { ok: true };
    }
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS'
    };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: corsHeaders,
      contentType: 'application/json',
      body: JSON.stringify(payload)
    });
  });

  try {
    await page.goto('http://127.0.0.1:' + address.port + '/americanhood.html', { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#menuScreen.active', { timeout: 15000 });
    await page.locator('#playBtn').click();
    await page.waitForFunction(() => document.getElementById('gameContainer')?.classList.contains('playing'), null, { timeout: 20000 });
    await page.waitForTimeout(6000);

    const canvasState = await page.locator('#game').evaluate(canvas => {
      const ctx = canvas.getContext('2d');
      if (!ctx || !canvas.width || !canvas.height) return { width: canvas.width, height: canvas.height, painted: false, colors: 0 };
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const seen = new Set();
      const step = Math.max(4, Math.floor((canvas.width * canvas.height) / 3000)) * 4;
      for (let i = 0; i < data.length; i += step) {
        seen.add(data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
        if (seen.size > 20) break;
      }
      return { width: canvas.width, height: canvas.height, painted: seen.size > 3, colors: seen.size };
    });

    await page.screenshot({ path: path.join(artifactsDir, 'american-hood-game.png'), fullPage: false });
    if (!canvasState.painted) throw new Error('Game canvas looks blank: ' + JSON.stringify(canvasState));

    const diagnosticsButton = page.locator('#ahDiagnosticsButton');
    await diagnosticsButton.waitFor({ state: 'visible', timeout: 10000 });
    await diagnosticsButton.click();
    await page.locator('#ahDiagnosticsPanel.active').waitFor({ state: 'visible', timeout: 5000 });
    const diagnosticsText = await page.locator('#ahDiagnosticsPanel').innerText();
    if (!diagnosticsText.includes('FPS')) throw new Error('Diagnostics panel did not show FPS.');
    if (!diagnosticsText.includes('Транспорт')) throw new Error('Diagnostics panel did not show traffic counters.');

    const wantedEvidence = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-identity', {});
      return window.__AH_LAST_WANTED_IDENTITY_QA__ || null;
    });
    if (!wantedEvidence || !wantedEvidence.clothesInitiallyMatch || !wantedEvidence.changedClothesDetected ||
        !wantedEvidence.clothesRestoredMatch || !wantedEvidence.vehicleInitiallyMatch || !wantedEvidence.changedVehicleDetected) {
      throw new Error('Wanted identity memory regression: ' + JSON.stringify(wantedEvidence));
    }
    const crimeSceneSearch = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-search', {});
      return window.__AH_LAST_WANTED_SEARCH_QA__ || null;
    });
    if (!crimeSceneSearch || !crimeSceneSearch.searching || crimeSceneSearch.searchingUnits < 1) {
      throw new Error('Police crime-scene search regression: ' + JSON.stringify(crimeSceneSearch));
    }

    if (runtimeErrors.length) throw new Error('Uncaught browser errors:\n' + runtimeErrors.join('\n\n'));
    if (failedRequests.length) throw new Error('Failed local requests:\n' + failedRequests.join('\n'));

    fs.writeFileSync(path.join(artifactsDir, 'result.json'), JSON.stringify({
      status: 'passed',
      canvasState,
      diagnosticsText,
      runtimeErrors,
      failedRequests
    }, null, 2));
    console.log('PASS: game opened, rendered a non-blank frame, diagnostics panel and traffic counters appeared.');
  } catch (error) {
    await page.screenshot({ path: path.join(artifactsDir, 'failure.png'), fullPage: false }).catch(() => {});
    fs.writeFileSync(path.join(artifactsDir, 'failure.txt'), String(error.stack || error) + '\n\nRuntime errors:\n' + runtimeErrors.join('\n') + '\n\nFailed requests:\n' + failedRequests.join('\n'));
    throw error;
  } finally {
    await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
