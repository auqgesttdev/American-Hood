const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const htmlPath = path.join(process.cwd(), 'americanhood.html');
const artifactsDir = path.join(process.cwd(), 'test-results');

(async () => {
  fs.mkdirSync(artifactsDir, { recursive: true });
  const html = fs.readFileSync(htmlPath, 'utf8');
  if (!html.includes('aria-label="Продолжить диалог"') || !html.includes('min-height:52px') || !html.includes('touch-action:manipulation')) {
    throw new Error('Campaign dialogue next button is missing its mobile tap-target/accessibility safeguards.');
  }
  const ruralWorldPath = "ctx.moveTo(13200,8390);ctx.bezierCurveTo(13120,8600,12890,8780,12630,8870);ctx.bezierCurveTo(12450,8935,12300,8990,12160,9040);ctx.bezierCurveTo(12300,9160,12320,9430,12280,9600);ctx.bezierCurveTo(12240,9840,12140,10050,12000,10200);";
  const ruralMapPath = "mctx.moveTo(13200*sx,8390*sy);mctx.bezierCurveTo(13120*sx,8600*sy,12890*sx,8780*sy,12630*sx,8870*sy);mctx.bezierCurveTo(12450*sx,8935*sy,12300*sx,8990*sy,12160*sx,9040*sy);mctx.bezierCurveTo(12300*sx,9160*sy,12320*sx,9430*sy,12280*sx,9600*sy);mctx.bezierCurveTo(12240*sx,9840*sy,12140*sx,10050*sy,12000*sx,10200*sy);";
  if (!html.includes(ruralWorldPath)) throw new Error('Rural connector is missing from world rendering.');
  if (!html.includes(ruralMapPath)) throw new Error('Rural connector is missing from map rendering.');
  if (!html.includes('camera.y<10300&&camera.y+H>8200')) throw new Error('Rural connector camera-culling range does not cover the southern endpoint.');
  if (!html.includes('x<12360&&x+w>11900&&y<10330&&y+h>8980')) throw new Error('Rural connector building-clearance corridor is missing.');
  if (!html.includes('o.x>11880&&o.x<12360&&o.y>8980&&o.y<10330')) throw new Error('Rural connector nature-clearance corridor is missing.');
  if (!html.includes("x:11920,y:9250,type:'farm',name:'MILLER FARM'")) throw new Error('Miller Farm landmark is missing.');
  if (!html.includes("x:12800,y:6200,type:'hamlet',name:'CEDAR FLATS'")) throw new Error('Cedar Flats rural hamlet is missing.');
  if (!html.includes('ctx.moveTo(12770,6500);ctx.bezierCurveTo(12920,6500,13040,6800,13200,7600)')) throw new Error('Cedar Flats county access road is missing.');
  if (!html.includes('mctx.moveTo(12770*sx,6500*sy);mctx.bezierCurveTo(12920*sx,6500*sy,13040*sx,6800*sy,13200*sx,7600*sy)')) throw new Error('Cedar Flats access road is missing from the map.');
  if (!html.includes('function cedarAccessRoadNearPoint(px,py,pad)') ||
      !html.includes('function cedarAccessRoadOverlapsRect(x,y,w,h,pad)') ||
      !html.includes('cedarAccessRoadOverlapsRect(x,y,w,h,92)') ||
      !html.includes('cedarAccessRoadNearPoint(o.x,o.y,82)')) {
    throw new Error('Cedar Flats full-curve building / object clearance is missing.');
  }
  if (!html.includes("action === 'cedar-access-road'") ||
      !html.includes('window.__AH_LAST_CEDAR_ACCESS_QA__')) {
    throw new Error('Cedar Flats access-road QA action is missing.');
  }
  const freewayRamps = [
    '[[700,3200],[900,3200,1040,3330,1160,3500],[1240,3620,1320,3600,1400,3600]]',
    '[[560,4000],[820,4000,1020,3900,1140,3720],[1240,3580,1320,3600,1400,3600]]',
    '[[700,9600],[900,9600,1040,9730,1160,9900],[1240,10020,1320,10200,1400,10200]]',
    '[[560,10800],[820,10800,1020,10700,1140,10520],[1240,10380,1320,10200,1400,10200]]'
  ];
  for (const ramp of freewayRamps) {
    if (!html.includes(ramp)) throw new Error('Western Freeway interchange ramp is missing from world/map geometry: ' + ramp);
  }
  if (!html.includes('x<1510&&x+w>650&&y<4140&&y+h>3060') ||
      !html.includes('x<1510&&x+w>650&&y<10940&&y+h>9460')) {
    throw new Error('Western Freeway north/south interchange clearance corridors are missing.');
  }
  if (!html.includes("drawFreewayRampSet('#8c8a80',58,false)") ||
      !html.includes("drawFreewayRampSet('#34383a',43,false)") ||
      !html.includes("drawFreewayRampSet('rgba(239,205,105,.9)',3,true)")) {
    throw new Error('Western Freeway ramp shoulders, asphalt or lane markings are missing.');
  }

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

    const cityMap = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('city-map', {});
      return window.__AH_LAST_CITY_MAP_QA__ || null;
    });
    if (!cityMap || cityMap.count < 26 || cityMap.fixedCount !== 11 || !cityMap.unique ||
        !cityMap.inBounds || !cityMap.buildingClearance || !cityMap.roadClearance || cityMap.collisionCount < 9 || !cityMap.collisionBlocked || !cityMap.legacySurvivalDisabled) {
      throw new Error('Fixed city landmark / map coverage regression: ' + JSON.stringify(cityMap));
    }

    const cityGeometry = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('audit-city-geometry', {});
      return window.__AH_LAST_CITY_GEOMETRY_QA__ || null;
    });
    if (!cityGeometry || cityGeometry.overlaps !== 0 || cityGeometry.roadIntersections !== 0 ||
        cityGeometry.forestIntersections !== 0) {
      throw new Error('Fixed city building / road geometry regression: ' + JSON.stringify(cityGeometry));
    }

    const forestRoads = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('forest-roads', {});
      return window.__AH_LAST_FOREST_ROADS_QA__ || null;
    });
    if (!forestRoads || !forestRoads.checked || forestRoads.blockerCount !== 0 ||
        forestRoads.forestTreeCount < 100 || forestRoads.forestBushCount < 5 || !forestRoads.renderedOverForest ||
        forestRoads.roadRenderVersion !== 3 || !forestRoads.roadContinuity ||
        !forestRoads.restoredMajorVertical.includes(10200) || !forestRoads.restoredMajorVertical.includes(12400) || !forestRoads.restoredMajorHorizontal.includes(1400) ||
        !forestRoads.restoredMajorHorizontal.includes(2120)) {
      throw new Error('Old Forest road continuity / vegetation clearance regression: ' + JSON.stringify(forestRoads));
    }

    const cedarAccess = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('cedar-access-road', {});
      return window.__AH_LAST_CEDAR_ACCESS_QA__ || null;
    });
    if (!cedarAccess || !cedarAccess.checked || !cedarAccess.clear ||
        cedarAccess.buildingBlockers !== 0 || cedarAccess.objectBlockers !== 0) {
      throw new Error('Cedar Flats access-road clearance regression: ' + JSON.stringify(cedarAccess));
    }

    const trafficSignals = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('traffic-signal-phases', {});
      return window.__AH_LAST_TRAFFIC_SIGNAL_QA__ || null;
    });
    if (!trafficSignals || !trafficSignals.phasesValid || !trafficSignals.noConflictingGreen ||
        !trafficSignals.redWait || !trafficSignals.greenRelease) {
      throw new Error('Traffic signal phase / vehicle stop-and-go regression: ' + JSON.stringify(trafficSignals));
    }

    const freewayTraffic = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('freeway-traffic', {});
      return window.__AH_LAST_FREEWAY_TRAFFIC_QA__ || null;
    });
    if (!freewayTraffic || !freewayTraffic.spawnValid || freewayTraffic.spawned < 1 ||
        !freewayTraffic.southboundWrap || !freewayTraffic.northboundWrap) {
      throw new Error('Western Freeway traffic spawn / endpoint wrap regression: ' + JSON.stringify(freewayTraffic));
    }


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
        !wantedEvidence.clothesRestoredMatch || !wantedEvidence.vehicleInitiallyMatch || !wantedEvidence.changedVehicleDetected || !wantedEvidence.maskedIdentityUnknown) {
      throw new Error('Wanted identity memory regression: ' + JSON.stringify(wantedEvidence));
    }
    const crimeSceneSearch = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-search', {});
      return window.__AH_LAST_WANTED_SEARCH_QA__ || null;
    });
    if (!crimeSceneSearch || !crimeSceneSearch.searching || crimeSceneSearch.searchingUnits < 1) {
      throw new Error('Police crime-scene search regression: ' + JSON.stringify(crimeSceneSearch));
    }

    const wantedSight = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-line-of-sight', {});
      return window.__AH_LAST_WANTED_SIGHT_QA__ || null;
    });
    if (!wantedSight || !wantedSight.blocked) {
      throw new Error('Wanted line-of-sight obstruction regression: ' + JSON.stringify(wantedSight));
    }

    const maskEvasion = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-mask-evasion', {});
      return window.__AH_LAST_WANTED_MASK_QA__ || null;
    });
    if (!maskEvasion || !maskEvasion.earlyMaskPreserved || !maskEvasion.delayedMaskClear) {
      throw new Error('Wanted mask-evasion timing regression: ' + JSON.stringify(maskEvasion));
    }

    const wantedScaling = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-level-scaling', {});
      return window.__AH_LAST_WANTED_SCALING_QA__ || null;
    });
    if (!wantedScaling || wantedScaling.level !== 5 || !wantedScaling.highPursuit ||
        wantedScaling.units < wantedScaling.targetCount || wantedScaling.targetCount !== 12) {
      throw new Error('Wanted escalation / dispatch scaling regression: ' + JSON.stringify(wantedScaling));
    }

    const roadblocks = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-roadblocks', {});
      return window.__AH_LAST_WANTED_ROADBLOCK_QA__ || null;
    });
    if (!roadblocks || !roadblocks.spawned || roadblocks.count !== 1 || roadblocks.axis !== 'vertical' ||
        !roadblocks.ahead || !roadblocks.collision || !roadblocks.sideGap || !roadblocks.trafficStops ||
        !roadblocks.trafficOffLanePasses || !roadblocks.clearedOnWantedEnd || !roadblocks.roadClear ||
        !roadblocks.cooldownRespected || roadblocks.fiveStarCount !== 3 || !roadblocks.fiveStarSpaced ||
        !roadblocks.forestRejected || !roadblocks.ramBreaksThrough || roadblocks.ramHits !== 3 ||
        !Array.isArray(roadblocks.directions) ||
        roadblocks.directions.length !== 4 || roadblocks.directions.some(d => !d.spawned || !d.ahead || !d.roadClear || d.forest)) {
      throw new Error('Police roadblock route / placement / escalation regression: ' + JSON.stringify(roadblocks));
    }

    const storeRobbery = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('store-robbery', {});
      return window.__AH_LAST_STORE_ROBBERY_QA__ || null;
    });
    if (!storeRobbery || !storeRobbery.started || !storeRobbery.completed || storeRobbery.robberies !== 1 ||
        storeRobbery.earnings <= 0 || !storeRobbery.wantedRaised || !storeRobbery.storeCooldown || !storeRobbery.witnessPanicked || !storeRobbery.persistedProfile || !storeRobbery.abort || !storeRobbery.abort.started || !storeRobbery.abort.cancelled || !storeRobbery.abort.noReward || !storeRobbery.abort.wantedRaised) {
      throw new Error('Store robbery / criminal profile regression: ' + JSON.stringify(storeRobbery));
    }

    await page.keyboard.press('5');
    await page.locator('#phoneHome .phone-app').filter({ hasText: 'Криминал' }).click();
    const criminalProfileVisible = await page.locator('#phoneProfileArea').isVisible();
    const criminalProfileText = await page.locator('#phoneProfileStats').innerText();
    await page.locator('#phoneClose').click();
    if (!criminalProfileVisible || !criminalProfileText.includes('Ограбления') ||
        !criminalProfileText.includes('Угоны транспорта') || !criminalProfileText.includes('Аресты')) {
      throw new Error('Criminal profile phone app regression: ' + JSON.stringify({criminalProfileVisible,criminalProfileText}));
    }

    const vehicleIntercept = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-vehicle-intercept', {});
      return window.__AH_LAST_WANTED_VEHICLE_INTERCEPT_QA__ || null;
    });
    if (!vehicleIntercept || !vehicleIntercept.active || !vehicleIntercept.targetAhead || !vehicleIntercept.accelerated) {
      throw new Error('Police high-wanted vehicle interception regression: ' + JSON.stringify(vehicleIntercept));
    }

    const civilianWitness = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('civilian-witness-report', {});
      return window.__AH_LAST_CIVILIAN_WITNESS_QA__ || null;
    });
    if (!civilianWitness || !civilianWitness.reported || !civilianWitness.panic || civilianWitness.wanted !== 1) {
      throw new Error('Civilian witness reporting regression: ' + JSON.stringify(civilianWitness));
    }

    const cruiserPursuit = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-cruiser-pursuit', {});
      return window.__AH_LAST_WANTED_CRUISER_QA__ || null;
    });
    if (!cruiserPursuit || !cruiserPursuit.spawned || !cruiserPursuit.moved || !cruiserPursuit.retainedWhenTrafficEmpty) {
      throw new Error('Wanted police cruiser pursuit regression: ' + JSON.stringify(cruiserPursuit));
    }

    const arrestLos = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('wanted-arrest-los', {});
      return window.__AH_LAST_WANTED_ARREST_LOS_QA__ || null;
    });
    if (!arrestLos || !arrestLos.blocked || arrestLos.wanted !== 1 || arrestLos.progress >= 10) {
      throw new Error('Police arrest through building regression: ' + JSON.stringify(arrestLos));
    }

    const facilities = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('facility-safe-zone', {});
      return window.__AH_LAST_FACILITY_SAFE_ZONE_QA__ || null;
    });
    if (!facilities || !facilities.hospitalProtected || !facilities.stationProtected) {
      throw new Error('Hospital / police station safe-zone regression: ' + JSON.stringify(facilities));
    }

    const arrest = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('force-arrest', {});
      return window.__AH_LAST_ARREST_QA__ || null;
    });
    if (!arrest || arrest.wanted !== 0 || arrest.progress !== 0 ||
        !arrest.station || Math.abs(arrest.x - arrest.station.x) > 1 || Math.abs(arrest.y - arrest.station.y) > 1) {
      throw new Error('Wanted arrest / police-station transfer regression: ' + JSON.stringify(arrest));
    }

    await page.evaluate(() => { window.__AH_TEST_ACTION__('teleport', { x: 7400, y: 7400 }); window.__AH_TEST_ACTION__('grant', { hp: 100, armor: 0 }); window.__AH_TEST_ACTION__('damage', { amount: 500 }); });
    await page.waitForTimeout(320);
    const deathUi = await page.evaluate(() => ({
      hp: window.__AH_TEST_BRIDGE__().player.hp,
      visible: !!document.getElementById('campaignDeathOverlay') &&
        getComputedStyle(document.getElementById('campaignDeathOverlay')).display !== 'none',
      button: !!document.getElementById('campaignDeathRespawnBtn') &&
        getComputedStyle(document.getElementById('campaignDeathRespawnBtn')).display !== 'none'
    }));
    if (deathUi.hp !== 0 || !deathUi.visible || !deathUi.button) {
      throw new Error('Single-player death screen regression: ' + JSON.stringify(deathUi));
    }
    await page.locator('#campaignDeathRespawnBtn').click();
    await page.waitForTimeout(220);
    const respawnState = await page.evaluate(() => ({
      hp: window.__AH_TEST_BRIDGE__().player.hp,
      visible: !!document.getElementById('campaignDeathOverlay') &&
        getComputedStyle(document.getElementById('campaignDeathOverlay')).display !== 'none'
    }));
    if (!(respawnState.hp > 0) || respawnState.visible) {
      throw new Error('Single-player hospital respawn regression: ' + JSON.stringify(respawnState));
    }

    const campaignEnding = await page.evaluate(() => {
      window.__AH_TEST_ACTION__('campaign-ending', {});
      return window.__AH_LAST_CAMPAIGN_ENDING_QA__ || null;
    });
    if (!campaignEnding || !campaignEnding.started || campaignEnding.lines < 4 || !campaignEnding.completed ||
        !campaignEnding.finalMissionRecorded || !campaignEnding.finaleCleared || campaignEnding.missionAccepted ||
        campaignEnding.missionIndex !== campaignEnding.missionCount) {
      throw new Error('Single-player final story ending regression: ' + JSON.stringify(campaignEnding));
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
