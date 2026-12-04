'use strict';

const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { chromium } = require('playwright');
const { uploadQaReport } = require('./github-reports');
const { GameAdapter, CONTRACT_ID, PROTOCOL_VERSION } = require('./game-adapter');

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
const GAME_SHA256 = crypto.createHash('sha256').update(fs.readFileSync(GAME_PATH)).digest('hex');
const GAME_BYTES = fs.statSync(GAME_PATH).size;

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
let gameAdapter = null;
let browserRecoveryPromise = null;
let shuttingDown = false;
let bootError = null;
let bootedAt = null;
const runtimeErrors = [];
let runtimeErrorCount = 0;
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
  lastScreenshot: null,
  lastReport: null,
  modelCalls: 0,
  reportDelivery: null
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
  const initialErrors = runtimeErrorCount;
  agentState.errorBaseline = initialErrors;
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
    const newErrors = Math.max(0, runtimeErrorCount - initialErrors);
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


async function readGameSnapshot() {
  if (!page || page.isClosed()) throw new Error('Browser not ready');
  if (gameAdapter) return gameAdapter.readSnapshot();
  return page.evaluate(() => typeof window.__AH_TEST_BRIDGE__ === 'function' ? window.__AH_TEST_BRIDGE__() : null);
}

function distance2D(a, b) {
  if (!a || !b || !Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) return 0;
  return Math.hypot(a.x - b.x, a.y - b.y);
}



function expectedCampaignObjectiveType(mission) {
  const description = String(mission?.description || '').toLowerCase();
  if (/(купи|приобрети).*(пистолет)|пистолет.*(купи|приобрети)/.test(description)) return 'pistol';
  if (/(купи|пополни).*(брон|патрон)|(брон|патрон).*(купи|пополни)/.test(description)) return 'gear';
  if (/обыщи мебель|обыскать мебель|обыск мебели/.test(description)) return 'search';
  if (/тайник|тайника|тайников/.test(description)) return 'loot';
  if (/победи|устрани|уничтожи/.test(description)) return 'kills';
  if (mission?.declaredType) return String(mission.declaredType);
  return 'location';
}

async function runCampaignObjectiveTests(add, agentState) {
  const original = await page.evaluate(() => localStorage.getItem('americanHoodSingleCampaign'));
  const catalog = await readGameSnapshot();
  const missions = Array.isArray(catalog?.missionCatalog) ? catalog.missionCatalog : [];
  const special = new Set([11,13,19,21,24,25,27,28,29]);
  try {
    for (let index = 0; index < missions.length; index++) {
      if (agentState) { agentState.stepIndex = 21 + index; agentState.currentStep = 'Сюжетная миссия ' + (index + 1) + ' / ' + missions.length; }
      const mission = missions[index];
      if (special.has(index)) {
        try {
          await page.evaluate(i => window.__AH_TEST_ACTION__('campaign-setpiece', { index: i }), index);
          const result = await page.evaluate(() => window.__AH_LAST_CAMPAIGN_QA__ || null);
          const afterMission = await readGameSnapshot();
          const extractionValid = index !== 11 || (result?.extractionTarget?.x === 7000 && result?.extractionTarget?.y === 2960 && result?.extractionTarget?.radius >= 260);
          const pauseValid = index === 29 || (afterMission.campaign?.missionAccepted === false && afterMission.missionOfferVisible === true);
          const ok = !!result && result.completed === true && extractionValid && pauseValid;
          add('campaign-mission-' + (index + 1), 'Сюжетная миссия ' + (index + 1) + ': ' + mission.name,
            ok ? 'pass' : 'fail',
            ok ? 'Проверены постановочные этапы, выходная точка склада, пауза между миссиями и завершение через штатные обработчики.' :
              'Постановочная миссия, выходная точка или пауза между заданиями не прошла проверку.',
            { mission, result, execution: 'fixture-assisted-setpiece-handler' });
        } catch (error) {
          add('campaign-mission-' + (index + 1), 'Сюжетная миссия ' + (index + 1) + ': ' + mission.name,
            'fail', error.message, { mission, error: error.stack || error.message });
        }
        continue;
      }
      try {
        await page.evaluate(i => window.__AH_TEST_ACTION__('campaign-objective', { index: i }), index);
        const result = await page.evaluate(() => window.__AH_LAST_CAMPAIGN_QA__ || null);
        const ok = !!result && result.completed === true;
        add('campaign-mission-' + (index + 1), 'Сюжетная миссия ' + (index + 1) + ': ' + mission.name,
          ok ? 'pass' : 'fail',
          ok ? 'Проверено условие цели типа ' + mission.type + ', вызвана штатная логика завершения и переход к следующей миссии.' :
            'Цель миссии не завершилась через штатный обработчик. Тип: ' + mission.type,
          { mission, result, execution: 'fixture-assisted-objective-handler' });
      } catch (error) {
        add('campaign-mission-' + (index + 1), 'Сюжетная миссия ' + (index + 1) + ': ' + mission.name,
          'fail', error.message, { mission, error: error.stack || error.message });
      }
    }
  } finally {
    await page.evaluate(value => {
      if (value === null) localStorage.removeItem('americanHoodSingleCampaign');
      else localStorage.setItem('americanHoodSingleCampaign', value);
    }, original);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#menuScreen.active', { timeout: 30000 });
    await page.locator('#playBtn').click();
    await page.waitForTimeout(1400);
    for (let sceneStep = 0; sceneStep < 60; sceneStep++) {
      const scene = page.locator('#campaignSceneOverlay');
      const visible = await scene.count() && await scene.evaluate(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0).catch(() => false);
      if (!visible) break;
      await page.locator('#campaignSceneNext').click({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(90);
    }
    for (let i = 0; i < 30; i++) {
      const state = await readGameSnapshot().catch(() => null);
      if (state?.screen === 'game' && state.gameInProgress) break;
      await page.waitForTimeout(150);
    }
  }
}


async function runYetiStoryScenario(add, agentState) {
  const original = await page.evaluate(() => localStorage.getItem('americanHoodSingleCampaign'));
  try {
    const act = name => page.evaluate(action => window.__AH_TEST_ACTION__(action, {}), name);
    const clickChoice = async () => {
      await page.locator('#yetiStoryOverlay .yetiStoryBtn').first().click({ timeout:5000 });
      await page.waitForTimeout(120);
    };
    await act('yeti-reset');
    await act('yeti-trigger-gating');
    const gating = await page.evaluate(() => window.__AH_LAST_YETI_GATE_QA__ || null);
    const gatingOk = !!gating && gating.blockedByActiveMission && gating.blockedAtEntrance && gating.triggeredDeeper;
    add('yeti-trigger-gating','Йети запускается только в свободное время и в глубине леса',gatingOk?'pass':'fail',
      'Активная миссия блокирует запуск: '+!!gating?.blockedByActiveMission+'; у входа не запускается: '+!!gating?.blockedAtEntrance+'; в глубине леса запускается: '+!!gating?.triggeredDeeper,gating);
    await act('yeti-reset');
    await act('yeti-trigger');
    await clickChoice();
    await clickChoice();
    await act('yeti-talk');
    await clickChoice();
    await act('yeti-clues');
    const cluesSnapshot = await readGameSnapshot();
    const clues = { stage:cluesSnapshot.yeti.stage, clues:cluesSnapshot.yeti.clues || [] };
    await act('yeti-talk');
    await clickChoice();
    await act('yeti-cave');
    await clickChoice();
    const firstSnapshot = await readGameSnapshot();
    const firstEnding = { stage:firstSnapshot.yeti.stage, coins:firstSnapshot.save.coins };
    await clickChoice();
    await act('yeti-alternate-ending');
    const secondSnapshot = await readGameSnapshot();
    const secondEnding = { stage:secondSnapshot.yeti.stage, coins:secondSnapshot.save.coins, mode:secondSnapshot.yeti.mode, x:secondSnapshot.yeti.x, y:secondSnapshot.yeti.y };
    await clickChoice();
    const ok = clues.stage === 3 && clues.clues.every(Boolean) &&
      firstEnding.stage === 7 && secondEnding.stage === 8 &&
      secondEnding.coins === firstEnding.coins && secondEnding.mode === 'hidden' && secondEnding.x > 8200 && secondEnding.x < 14000 && secondEnding.y > 0 && secondEnding.y < 2350;
    add('yeti-side-story', 'Секретная история Йети: улики и две концовки', ok ? 'pass' : 'fail',
      'Улики: ' + clues.clues.filter(Boolean).length + '/3; первая концовка: ' + firstEnding.stage +
      '; альтернативная концовка: ' + secondEnding.stage + '; Йети после убийства Марка: ' + secondEnding.mode + ' ('+secondEnding.x+','+secondEnding.y+'); награда первой ветки сохранена: ' +
      (secondEnding.coins === firstEnding.coins),
      { clues, firstEnding, secondEnding, execution:'fixture-assisted-story-flow-with-real-dialog-buttons' });
  } catch (error) {
    add('yeti-side-story', 'Секретная история Йети: улики и две концовки', 'fail', error.message,
      { error:error.stack || error.message });
  } finally {
    await page.evaluate(value => {
      if(value===null)localStorage.removeItem('americanHoodSingleCampaign');
      else localStorage.setItem('americanHoodSingleCampaign',value);
    }, original);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector('#menuScreen.active',{timeout:30000});
    await page.locator('#playBtn').click();
    await page.waitForTimeout(1200);
    for(let gameWait=0;gameWait<60;gameWait++){
      const state=await readGameSnapshot().catch(()=>null);
      if(state?.screen==='game'&&state.gameInProgress)break;
      await page.waitForTimeout(100);
    }
    for(let i=0;i<60;i++){
      const visible=await page.locator('#campaignSceneOverlay').evaluate(el=>getComputedStyle(el).display!=='none'&&el.getBoundingClientRect().width>0).catch(()=>false);
      if(!visible)break;
      await page.locator('#campaignSceneNext').click({timeout:1500}).catch(()=>{});
      await page.waitForTimeout(90);
    }
  }
}

async function runGameplayScenarioTests(add, agentState) {
  const act = (name, data) => page.evaluate(([action, payload]) => window.__AH_TEST_ACTION__(action, payload), [name, data || {}]);
  const snap = () => readGameSnapshot();
  let scenarioStep = 0;
  const result = async (id, title, fn) => {
    if (agentState) { agentState.stepIndex = 52 + scenarioStep++; agentState.currentStep = title; }
    try {
      const evidence = await fn();
      add(id, title, evidence && evidence.ok === false ? 'fail' : 'pass',
        evidence && evidence.detail ? evidence.detail : 'Сценарий выполнен', evidence || null);
    } catch (error) {
      add(id, title, 'fail', error.message, { error: error.stack || error.message });
    }
  };
  await result('shop-purchases', 'Покупки в магазинах и списание денег', async () => {
    await act('grant', { coins: 3000, hp: 55 });
    const before = await snap();
    await act('open-shop', { id: 'pharmacy' });
    await page.locator('[data-market-item="medkit"]').click({ timeout: 5000 });
    await page.waitForTimeout(180);
    const afterMedkit = await snap();
    await act('open-shop', { id: 'gun' });
    await page.locator('[data-market-item="pistol"]').click({ timeout: 5000 });
    await page.waitForTimeout(180);
    await page.locator('[data-market-item="ammo"]').click({ timeout: 5000 });
    await page.waitForTimeout(180);
    const after = await snap();
    const ok = afterMedkit.player.hp > before.player.hp && after.inventory.pistol &&
      after.inventory.ammo >= 40 && after.save.coins < before.save.coins;
    return { ok, detail: 'Аптечка восстановила HP: ' + before.player.hp + ' → ' + afterMedkit.player.hp +
      '; пистолет: ' + after.inventory.pistol + '; патроны: ' + after.inventory.ammo +
      '; баланс: ' + before.save.coins + ' → ' + after.save.coins,
      before: before.save, afterMedkit: afterMedkit.player, after: after };
  });
  await result('armor-purchase', 'Покупка и применение брони', async () => {
    await act('open-shop', { id: 'supply' });
    await page.locator('[data-market-item="armor"]').click({ timeout: 5000 });
    await page.waitForTimeout(180);
    const state = await snap();
    return { ok: state.player.armor >= 100, detail: 'Броня после покупки: ' + state.player.armor, player: state.player, save: state.save };
  });
  await result('combat-fire-damage', 'Стрельба и нанесение урона противнику', async () => {
    await act('clear-fixtures', {});
    await act('teleport', { x: 7000, y: 7000, dir: 0 });
    await act('grant', { pistol: true, ammo: 50, hp: 100, armor: 0 });
    await act('spawn-enemy', { x: 7075, y: 7000, hp: 120 });
    await page.keyboard.press('2');
    await page.keyboard.down('Space'); await page.waitForTimeout(180); await page.keyboard.up('Space');
    await page.waitForTimeout(500);
    const state = await snap();
    const dummy = (state.nearby?.enemies || []).find(enemy => enemy.name === 'QA Dummy');
    return { ok: !!dummy && dummy.hp < 120 && state.inventory.ammo < 50,
      detail: 'HP тестового противника: ' + (dummy?.hp ?? 'не найден') + '; патроны: ' + state.inventory.ammo,
      enemy: dummy || null, inventory: state.inventory };
  });
  await result('combat-melee', 'Удар ближнего боя', async () => {
    await act('clear-fixtures', {});
    await act('teleport', { x: 7300, y: 7300, dir: 0 });
    await act('spawn-enemy', { x: 7338, y: 7300, hp: 100 });
    await page.keyboard.press('1');
    await page.keyboard.down('Space'); await page.waitForTimeout(180); await page.keyboard.up('Space');
    await page.waitForTimeout(220);
    const state = await snap();
    const dummy = (state.nearby?.enemies || []).find(enemy => enemy.name === 'QA Dummy');
    return { ok: !!dummy && dummy.hp < 100,
      detail: 'HP после удара: ' + (dummy?.hp ?? 'противник не найден'), enemy: dummy || null };
  });
  await result('vehicle-theft-driving-garage', 'Угон, управление и гараж', async () => {
    await act('clear-fixtures', {});
    await act('grant', { hp: 100, armor: 0 });
    await act('teleport', { x: 7400, y: 7400 });
    await act('spawn-parked-vehicle', { x: 7420, y: 7400, type: 'car' });
    const theftCountBefore = await page.evaluate(() => Number(JSON.parse(localStorage.getItem('americanHoodSingleCampaign') || '{}').progress?.criminalProfile?.vehicleThefts || 0));
    const vehicleButton = page.locator('#mobileVehicle');
    await page.waitForFunction(() => window.__AH_TEST_BRIDGE__ && window.__AH_TEST_BRIDGE__().screen === 'game' && window.__AH_TEST_BRIDGE__().gameInProgress && getComputedStyle(document.getElementById('mobileVehicle')).display !== 'none', { timeout: 10000 }).catch(async () => { throw new Error('Vehicle button hidden: ' + JSON.stringify(await page.evaluate(() => window.__AH_LAST_VEHICLE_QA__ || null))); });
    const tapVehicle = () => vehicleButton.dispatchEvent('pointerdown', { pointerType:'touch', pointerId:91, button:0, bubbles:true, cancelable:true });
    await tapVehicle();
    const mounted = await snap();
    const theftCountAfter = await page.evaluate(() => Number(JSON.parse(localStorage.getItem('americanHoodSingleCampaign') || '{}').progress?.criminalProfile?.vehicleThefts || 0));
    const theftProfileDelta = theftCountAfter - theftCountBefore;
    await page.keyboard.down('w'); await agentWait(650); await page.keyboard.up('w');
    const moving = await snap();
    await act('teleport', { x: 5450, y: 4960 });
    const beforeStore = await page.evaluate(() => window.__AH_TEST_BRIDGE__().garageDiagnostic);
    await tapVehicle();
    const afterStore = await page.evaluate(() => window.__AH_TEST_BRIDGE__().garageDiagnostic);
    const stored = await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem('americanHoodSingleCampaign') || '{}');
      return (data.garageVehicles || []).length;
    });
    await tapVehicle();
    const retrieved = await snap();
    await tapVehicle();
    const carDistance = Math.hypot(moving.player.x-mounted.player.x,moving.player.y-mounted.player.y);
    const otherTypes = [];
    for (const [type,x] of [['bike',7600],['bicycle',7900]]) {
      await act('teleport', { x, y: 7400 });
      await act('spawn-parked-vehicle', { x:x+20, y:7400, type });
      await page.waitForFunction(() => getComputedStyle(document.getElementById('mobileVehicle')).display !== 'none', { timeout:5000 });
      await tapVehicle();
      const mountedType = await snap();
      await page.keyboard.down('w'); await agentWait(350); await page.keyboard.up('w');
      const movingType = await snap();
      const distance = Math.hypot(movingType.player.x-mountedType.player.x,movingType.player.y-mountedType.player.y);
      await tapVehicle();
      otherTypes.push({ type, mounted:mountedType.inventory.mounted, distance });
    }
    const allTypesOk = otherTypes.length===2 && otherTypes.every(v=>v.mounted===v.type&&v.distance>1);
    return { ok: mounted.inventory.mounted === 'car' && stored > 0 && retrieved.inventory.mounted === 'car' &&
        carDistance>1 && allTypesOk && theftProfileDelta===1,
      detail: 'Угоны в профиле: +' + theftProfileDelta + '; автомобиль: движение ' + Math.round(carDistance) + '; гараж: ' + stored +
        '; до нажатия: ' + JSON.stringify(beforeStore) + '; после: ' + JSON.stringify(afterStore) +
        '; мотоцикл: ' + otherTypes[0]?.mounted + ' (' + Math.round(otherTypes[0]?.distance||0) + ') ; велосипед: ' +
        otherTypes[1]?.mounted + ' (' + Math.round(otherTypes[1]?.distance||0) + ')',
      mounted: mounted.inventory, moving: moving.player, garageCount: stored, garageBefore:beforeStore, garageAfter:afterStore, retrieved: retrieved.inventory, otherTypes, theftProfileDelta, theftCountBefore, theftCountAfter };
  });
  await result('civilian-assault-response', 'Реакция гражданского на нападение и розыск', async () => {
    await act('clear-fixtures', {});
    await act('prepare-civilian', {});
    const prepared = await page.evaluate(() => window.__AH_LAST_CIVILIAN_QA__ || null);
    let hitsAttempted = 0;
    let civilian = null;
    for (let hit = 0; hit < 8; hit++) {
      // Keep the fixture in melee range and restore the player between strikes:
      // nearby hostile NPCs can otherwise kill the test player before the civilian is defeated.
      await act('grant', { hp: 100, armor: 0 });
      const targetReady = await page.evaluate((position) => {
        const c = window.__AH_QA_CIVILIAN_TARGET__;
        if (!c || c.dead || Number(c.hp) <= 0) return false;
        c.x = position.x; c.y = position.y;
        c.speed = 0; c.moving = false; c.panic = 0;
        return true;
      }, { x: prepared.x, y: prepared.y });
      if (!targetReady) break;
      await page.keyboard.down('Space'); await page.waitForTimeout(180); await page.keyboard.up('Space');
      await page.waitForTimeout(420);
      hitsAttempted++;
      civilian = await page.evaluate(() => { const c=window.__AH_QA_CIVILIAN_TARGET__; return c?{hp:c.hp,panic:c.panic,dead:c.dead}:null; });
      if (civilian && (civilian.dead === true || Number(civilian.hp) <= 0)) break;
    }
    await page.waitForTimeout(180);
    const state = await snap();
    civilian = await page.evaluate(() => { const c=window.__AH_QA_CIVILIAN_TARGET__; return c?{hp:c.hp,panic:c.panic,dead:c.dead}:null; });
    const civilianKilled = !!civilian && (civilian.dead === true || Number(civilian.hp) <= 0);
    return { ok: state.wanted.level >= 1 && civilianKilled,
      detail: 'Гражданский убит: ' + civilianKilled + '; попыток удара: ' + hitsAttempted + '; розыск за убийство: ' + state.wanted.level + '; HP: ' + (civilian?.hp ?? 'не найден'),
      prepared, civilian, wanted: state.wanted };
  });
  await result('gang-aggro', 'Агрессия банды после нападения', async () => {
    await act('clear-fixtures', {});
    await act('prepare-gang', {});
    const prepared = await page.evaluate(() => window.__AH_LAST_GANG_QA__ || null);
    await page.keyboard.down('Space'); await page.waitForTimeout(180); await page.keyboard.up('Space');
    await page.waitForTimeout(220);
    const state = await snap();
    const gang = await page.evaluate(() => { const g=window.__AH_QA_GANG_TARGET__; return g?{hp:g.hp,aggro:g.aggro,respawnAt:g.respawnAt}:null; });
    return { ok: !!gang && gang.aggro === true && gang.hp < 100,
      detail: 'Боец банды: агрессия ' + !!gang?.aggro + '; HP: ' + (gang?.hp ?? 'н/д'),
      prepared, gang };
  });
  await result('police-pursuit', 'Розыск и преследование полицией', async () => {
    await act('clear-fixtures', {});
    await act('teleport', { x: 7600, y: 7600 });
    await act('set-wanted', { level: 1 });
    await page.waitForTimeout(300);
    const first = await snap();
    await page.waitForTimeout(900);
    const second = await snap();
    const p1 = first.police?.[0], p2 = second.police?.[0];
    const d1 = p1 ? Math.hypot(p1.x-first.player.x,p1.y-first.player.y) : Infinity;
    const d2 = p2 ? Math.hypot(p2.x-second.player.x,p2.y-second.player.y) : Infinity;
    return { ok: first.wanted.level === 1 && Number(first.counts?.policeUnits) > 0 && d2 < d1,
      detail: 'Розыск: ' + second.wanted.level + '; полиция: ' + (second.counts?.policeUnits ?? 'н/д') +
        '; расстояние до игрока: ' + Math.round(d1) + ' → ' + Math.round(d2),
      firstDistance:d1,secondDistance:d2,first:first.police,second:second.police };
  });
  await result('police-evidence-and-crime-scene-search', 'Память полиции об одежде, машине и поиск на месте преступления', async () => {
    await act('wanted-identity', {});
    const identity = await page.evaluate(() => window.__AH_LAST_WANTED_IDENTITY_QA__ || null);
    await act('wanted-search', {});
    const search = await page.evaluate(() => window.__AH_LAST_WANTED_SEARCH_QA__ || null);
    const identityOk = !!identity && identity.clothesInitiallyMatch && identity.changedClothesDetected &&
      identity.clothesRestoredMatch && identity.vehicleInitiallyMatch && identity.changedVehicleDetected;
    const searchOk = !!search && search.searching && Number(search.searchingUnits) > 0;
    return { ok: identityOk && searchOk,
      detail: 'Одежда запоминается и распознаётся после смены: ' + identityOk +
        '; полиция начинает прочёсывать место преступления: ' + searchOk,
      identity, search };
  });
  await result('police-five-star-escalation', 'Эскалация полиции до пяти звёзд', async () => {
    await act('wanted-level-scaling', {});
    const scaling = await page.evaluate(() => window.__AH_LAST_WANTED_SCALING_QA__ || null);
    const ok = !!scaling && scaling.level === 5 && scaling.highPursuit === true &&
      scaling.targetCount === 12 && scaling.units === scaling.targetCount;
    return { ok, detail: 'Уровень: ' + (scaling?.level ?? 'н/д') +
      '; режим усиленного преследования: ' + !!scaling?.highPursuit +
      '; патрули: ' + (scaling?.units ?? 'н/д') + '/' + (scaling?.targetCount ?? 'н/д'), scaling };
  });
  await result('police-roadblocks', 'Блокпосты полиции на дорогах при четырёх и пяти звёздах', async () => {
    await act('wanted-roadblocks', {});
    const blocks = await page.evaluate(() => window.__AH_LAST_WANTED_ROADBLOCK_QA__ || null);
    return { ok: !!blocks && blocks.spawned && blocks.count >= 1 && blocks.ahead && blocks.collision &&
        blocks.sideGap && blocks.trafficStops && blocks.trafficOffLanePasses && blocks.clearedOnWantedEnd,
      detail: 'Появился: ' + !!blocks?.spawned + '; впереди: ' + !!blocks?.ahead +
        '; центр перекрыт: ' + !!blocks?.collision + '; объезд открыт: ' + !!blocks?.sideGap +
        '; трафик остановлен: ' + !!blocks?.trafficStops + '; удаление после розыска: ' + !!blocks?.clearedOnWantedEnd,
      blocks };
  });
  await result('police-vehicle-intercept', 'Перехват движущегося автомобиля полицией', async () => {
    await act('wanted-vehicle-intercept', {});
    const intercept = await page.evaluate(() => window.__AH_LAST_WANTED_VEHICLE_INTERCEPT_QA__ || null);
    return { ok: !!intercept && intercept.active && intercept.targetAhead && intercept.accelerated,
      detail: 'Перехват активен: ' + !!intercept?.active + '; цель впереди: ' + !!intercept?.targetAhead +
        '; ускорение патруля: ' + !!intercept?.accelerated,
      intercept };
  });
  await result('police-line-of-sight', 'Полиция теряет визуальный контакт за зданиями', async () => {
    await act('wanted-line-of-sight', {});
    const sight = await page.evaluate(() => window.__AH_LAST_WANTED_SIGHT_QA__ || null);
    return { ok:!!sight && sight.blocked === true,
      detail:'Преграда перекрывает прямую видимость полиции: '+!!sight?.blocked, sight };
  });
  await result('police-mask-evasion', 'Маскировка требует времени вне поля зрения полиции', async () => {
    await act('wanted-mask-evasion', {});
    const mask = await page.evaluate(() => window.__AH_LAST_WANTED_MASK_QA__ || null);
    return { ok:!!mask && mask.earlyMaskPreserved === true && mask.delayedMaskClear === true,
      detail:'Раннее снятие маски не сбрасывает розыск: '+!!mask?.earlyMaskPreserved+
        '; после 12 секунд вне поля зрения розыск снимается: '+!!mask?.delayedMaskClear, mask };
  });
  await result('police-arrest', 'Задержание и штраф в полицейском участке', async () => {
    await act('grant', { coins:500, hp:100, armor:0 });
    await act('force-arrest', {});
    const arrest = await page.evaluate(() => window.__AH_LAST_ARREST_QA__ || null);
    const state = await snap();
    return { ok: !!arrest && arrest.wanted === 0 && arrest.coinsAfter < arrest.coinsBefore && state.player.hp === state.player.maxHp,
      detail: 'Розыск после задержания: ' + arrest?.wanted + '; штраф: ' +
        ((arrest?.coinsBefore||0)-(arrest?.coinsAfter||0)) + '; HP: ' + state.player.hp,
      arrest, player:state.player, save:state.save };
  });
  await result('weather-switch', 'Переключение погодных состояний', async () => {
    await act('set-weather', { weather: 'rain' });
    const rain = await snap();
    await act('set-weather', { weather: 'storm' });
    const storm = await snap();
    return { ok: rain.weather === 'rain' && storm.weather === 'storm',
      detail: 'Дождь: ' + rain.weather + '; гроза: ' + storm.weather, rain: rain.weather, storm: storm.weather };
  });


  await result('house-furniture-search', 'Обыск мебели в доме без выпадения древесины', async () => {
    const before = await snap();
    await act('furniture-search', {});
    const result = await page.evaluate(() => window.__AH_LAST_FURNITURE_SEARCH_QA__ || null);
    const after = await snap();
    const woodDelta = Number(after.inventory?.wood||0) - Number(before.inventory?.wood||0);
    return { ok: !!result && result.searched === true && woodDelta === 0,
      detail: 'Мебель обыскана: ' + !!result?.searched + '; древесина: ' + woodDelta + '; тип мебели: ' + (result?.kind||'н/д'),
      search: result, woodDelta, inventoryBefore: before.inventory, inventoryAfter: after.inventory };
  });
  await result('fishing-minigame', 'Рыбалка: запуск, мини-игра и завершение улова', async () => {
    await act('start-fishing', {});
    const started = await page.evaluate(() => window.__AH_LAST_FISHING_QA__ || null);
    const visible = await page.locator('#fishingGameOverlay').evaluate(el => el.classList.contains('active'));
    await act('finish-fishing', {});
    await page.waitForTimeout(1250);
    const finished = await page.evaluate(() => window.__AH_LAST_FISHING_QA__ || null);
    return { ok: !!started?.active && visible && !finished?.active && !finished?.overlay,
      detail: 'Запуск: ' + !!started?.active + '; экран мини-игры: ' + visible +
        '; завершение: ' + (!finished?.active && !finished?.overlay),
      started, finished };
  });
  await result('wall-construction', 'Строительство стен, ориентация и прочность', async () => {
    await act('build-wall', {});
    const result = await page.evaluate(() => window.__AH_LAST_WALL_QA__ || null);
    return { ok: !!result && result.horizontal && result.vertical && result.damage,
      detail: 'Горизонтальная: ' + !!result?.horizontal + '; вертикальная: ' + !!result?.vertical +
        '; урон по стене: ' + !!result?.damage + '; установлено: ' + (result?.placed || 0),
      wall: result };
  });
  await result('throwable-weapons', 'Гранаты и коктейли Молотова', async () => {
    await act('teleport', { x: 8100, y: 8100, dir: 0 });
    await act('grant', { grenades: 1, molotovs: 1, hp: 100, armor: 0 });
    await page.keyboard.press('7'); await page.keyboard.down('Space'); await page.waitForTimeout(140); await page.keyboard.up('Space');
    await page.waitForTimeout(180);
    const firstThrow = await snap();
    await page.waitForTimeout(470);
    await page.keyboard.press('8'); await page.keyboard.down('Space'); await page.waitForTimeout(140); await page.keyboard.up('Space');
    await page.waitForTimeout(180);
    const state = await snap();
    return { ok: state.inventory.grenades === 0 && state.inventory.molotovs === 0 && firstThrow.throwableCount >= 1 && state.throwableCount >= 1,
      detail: 'Гранаты осталось: ' + state.inventory.grenades + '; Молотовы: ' +
        state.inventory.molotovs + '; снарядов после гранаты: ' + firstThrow.throwableCount + '; после Молотова: ' + state.throwableCount,
      inventory: state.inventory, firstThrowCount:firstThrow.throwableCount, throwableCount: state.throwableCount };
  });
  await result('phone-apps', 'Телефон: змейка и тир', async () => {
    await page.keyboard.press('5');
    await page.locator('[data-phone-app="snake"]').click();
    await page.locator('#phoneSnakeStart').click();
    await page.waitForTimeout(260);
    const snake = await page.locator('#phoneSnakeCanvas').evaluate(canvas => {
      const data=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
      let painted=0;for(let i=3;i<data.length;i+=4)if(data[i]>0)painted++;
      return {visible:canvas.getBoundingClientRect().width>0,painted};
    });
    await page.locator('#phoneBack').click();
    await page.locator('[data-phone-app="aim"]').click();
    await page.locator('#phoneAimStart').click();
    await page.locator('#phoneAimTarget').click();
    const aimText = await page.locator('#phoneAimScore').innerText();
    await page.locator('#phoneClose').click();
    return { ok: snake.visible && snake.painted>100 && aimText.includes('Попадания: 1'),
      detail: 'Змейка отрисовала ' + snake.painted + ' пикселей; результат тира: ' + aimText,
      snake, aimText };
  });
  await result('city-map-landmarks', 'Карта города: фиксированные районы и ориентиры', async () => {
    await act('city-map', {});
    const map = await page.evaluate(() => window.__AH_LAST_CITY_MAP_QA__ || null);
    return { ok: !!map && map.count >= 25 && map.fixedCount === 10 && map.unique && map.inBounds && map.buildingClearance && map.roadClearance && map.collisionCount >= 9 && map.collisionBlocked && map.legacySurvivalDisabled,
      detail: 'Ориентиров: ' + (map?.count || 0) + '; новых фиксированных объектов: ' + (map?.fixedCount || 0) +
        '; границы: ' + !!map?.inBounds + '; свободные площадки: ' + !!map?.buildingClearance + '; дороги: ' + !!map?.roadClearance,
      map };
  });
  await result('store-robbery-criminal-profile', 'Ограбление магазина и криминальный профиль', async () => {
    await act('store-robbery', {});
    const robbery = await page.evaluate(() => window.__AH_LAST_STORE_ROBBERY_QA__ || null);
    return { ok: !!robbery && robbery.started && robbery.completed && robbery.robberies === 1 &&
        robbery.earnings > 0 && robbery.wantedRaised && robbery.storeCooldown && robbery.witnessPanicked && robbery.persistedProfile && robbery.abort?.started && robbery.abort?.cancelled && robbery.abort?.noReward && robbery.abort?.wantedRaised,
      detail: 'Начато: ' + !!robbery?.started + '; завершено: ' + !!robbery?.completed +
        '; записано ограблений: ' + (robbery?.robberies || 0) + '; доход: 
    await page.keyboard.press('4');
    await page.locator('#mobileEmotes').dispatchEvent('pointerdown');
    await page.locator('[data-emote="1"]').dispatchEvent('pointerdown');
    await page.waitForTimeout(120);
    const state = await snap();
    await page.keyboard.down('w'); await page.waitForTimeout(300); await page.keyboard.up('w');
    const blocked = await snap();
    await page.waitForTimeout(5000);
    const ended = await snap();
    const movedDuringDance = Math.hypot(blocked.player.x-state.player.x,blocked.player.y-state.player.y);
    return { ok: state.dancing === true && movedDuringDance < 2 && ended.dancing === false,
      detail: 'Эмоция активна: ' + state.dancing + '; смещение при попытке движения: ' + Math.round(movedDuringDance) + '; завершилась по таймеру: ' + !ended.dancing,
      during: state.dancing, movedDuringDance, after: ended.dancing };
  });

  await result('save-reload-persistence', 'Сохранение и восстановление прогресса после перезагрузки', async () => {
    await act('grant', { coins: 4321, hp: 100, armor: 0 });
    const before = await snap();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#menuScreen.active', { timeout: 30000 });
    await page.locator('#playBtn').click();
    await page.waitForTimeout(1300);
    for (let gameWait=0; gameWait<60; gameWait++) {
      const state = await readGameSnapshot().catch(() => null);
      if (state?.screen === 'game' && state.gameInProgress) break;
      await page.waitForTimeout(100);
    }
    for (let sceneStep = 0; sceneStep < 60; sceneStep++) {
      const scene = page.locator('#campaignSceneOverlay');
      const visible = await scene.count() && await scene.evaluate(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0).catch(() => false);
      if (!visible) break;
      await page.locator('#campaignSceneNext').click({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(90);
    }
    const after = await snap();
    return { ok: after.save.coins === before.save.coins && after.campaignActive,
      detail: 'Баланс до перезапуска: ' + before.save.coins + '; после: ' + after.save.coins +
        '; кампания восстановлена: ' + after.campaignActive,
      before: before.save, after: after.save, campaignActive: after.campaignActive };
  });
  await result('mobile-touch-input', 'Мобильное управление: касание кнопки атаки', async () => {
    await act('teleport', { x: 7800, y: 7800, dir: 0 });
    await act('grant', { pistol: true, ammo: 20, hp: 100, armor: 0 });
    await act('spawn-enemy', { x: 7875, y: 7800, hp: 100 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press('2');
    const attack = page.locator('#mobileAttack');
    await attack.waitFor({ state: 'visible', timeout: 5000 });
    await attack.evaluate(el => {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles:true, pointerId:71, pointerType:'touch', isPrimary:true }));
    });
    await page.waitForTimeout(320);
    await attack.evaluate(el => {
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles:true, pointerId:71, pointerType:'touch', isPrimary:true }));
    });
    const state = await snap();
    await page.setViewportSize({ width: 1280, height: 800 });
    return { ok: state.inventory.ammo < 20,
      detail: 'Патроны после имитации касания: ' + state.inventory.ammo +
        '; ширина мобильного экрана: 390px. Событие pointerType=touch сгенерировано браузерным тестом.',
      inventory: state.inventory, viewport: { width:390, height:844 } };
  });
  await result('long-session-soak', 'Длительная стабильность браузерной сессии', async () => {
    const initialErrors = runtimeErrorCount;
    const samples = [];
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(2000);
      samples.push(await page.evaluate(() => ({
        fps: window.__AH_TEST_BRIDGE__ ? window.__AH_TEST_BRIDGE__().fps : 0,
        heap: performance.memory ? performance.memory.usedJSHeapSize : null
      })));
      if (page.isClosed()) throw new Error('Браузерная страница закрылась во время soak-теста');
    }
    const freshErrors = runtimeErrorCount - initialErrors;
    const heaps = samples.map(x=>x.heap).filter(Number.isFinite);
    const heapGrowth = heaps.length > 1 ? heaps[heaps.length-1]-heaps[0] : null;
    return { ok: freshErrors === 0,
      detail: 'Длительность: 24 сек.; ошибок: ' + freshErrors + '; FPS min/avg: ' +
        Math.min(...samples.map(x=>x.fps||0)) + '/' +
        Math.round(samples.reduce((sum,x)=>sum+(x.fps||0),0)/samples.length) +
        '; изменение heap: ' + (heapGrowth==null?'н/д':Math.round(heapGrowth/1024/1024*10)/10+' МБ'),
      durationMs:24000, samples, freshErrors, heapGrowthBytes:heapGrowth };
  });

  await result('player-damage', 'Получение урона и изменение здоровья', async () => {
    const before = await snap();
    await act('damage', { amount: 20 });
    const after = await snap();
    return { ok: after.player.hp === Math.max(0, before.player.hp - 20),
      detail: 'Здоровье: ' + before.player.hp + ' → ' + after.player.hp, before: before.player, after: after.player };
  });
  await result('death-state', 'Смерть и возрождение в больнице', async () => {
    await act('teleport', { x: 7400, y: 7400 });
    await act('grant', { hp: 100, armor: 0 });
    await act('damage', { amount: 500 });
    await page.waitForTimeout(350);
    const state = await snap();
    const overlayVisible = await page.locator('#campaignDeathOverlay').evaluate(el => !!el && getComputedStyle(el).display !== 'none').catch(() => false);
    const respawnVisible = await page.locator('#campaignDeathRespawnBtn').isVisible().catch(() => false);
    if (respawnVisible) await page.locator('#campaignDeathRespawnBtn').click();
    await page.waitForTimeout(180);
    const revived = await snap();
    const overlayAfter = await page.locator('#campaignDeathOverlay').evaluate(el => !!el && getComputedStyle(el).display !== 'none').catch(() => false);
    return { ok: state.player.hp === 0 && overlayVisible && respawnVisible && revived.player.hp > 0 && !overlayAfter,
      detail: 'HP 0: ' + (state.player.hp === 0) + '; экран смерти: ' + overlayVisible +
        '; кнопка больницы: ' + respawnVisible + '; HP после возрождения: ' + revived.player.hp,
      before: state.player, revived: revived.player, overlayAfter };
  });
  await act('clear-fixtures', {}).catch(() => {});
}

async function runStructuredQa() {
  if (agentState.running) return;
  agentState.running = true;
  agentState.stopRequested = false;
  agentState.mode = 'structured-qa';
  agentState.startedAt = new Date().toISOString();
  agentState.finishedAt = null;
  agentState.scenario = 'Проверка состояния игры: запуск, движение, трафик, FPS и ошибки';
  agentState.currentStep = 'Подготовка';
  agentState.stepIndex = 0;
  agentState.totalSteps = 80;
  agentState.results = [];
  agentState.error = null;
  agentState.lastReport = null;
  agentState.lastScreenshot = null;
  agentState.reportDelivery = null;
  agentState.errorBaseline = runtimeErrorCount;
  const checks = [];
  const add = (id, title, status, detail, evidence) => {
    checks.push({ id, title, status, detail, evidence: evidence || null, time: new Date().toISOString() });
  };
  try {
    let snap = await readGameSnapshot();
    if (!snap) throw new Error('Игровая диагностика не подключена: bridge отсутствует');
    const adapterInspection = gameAdapter ? await gameAdapter.inspect() : null;
    if (adapterInspection) {
      add('adapter-compatibility', 'Совместимость универсального адаптера', adapterInspection.compatible ? 'pass' : 'fail',
        'Режим: ' + adapterInspection.compatibility + '; протокол: ' + adapterInspection.protocol.id + ' v' + adapterInspection.protocol.supportedVersion +
        '; контракт игры: ' + (adapterInspection.gameContract?.id || 'legacy bridge'), adapterInspection);
      add('adapter-capability-discovery', 'Автоматическое обнаружение возможностей игры', adapterInspection.capabilities.length > 0 ? 'pass' : 'warning',
        'Обнаружено возможностей: ' + adapterInspection.capabilities.length + '; видимых элементов управления: ' + adapterInspection.controls.length +
        '; canvas: ' + adapterInspection.canvases.length + '; зарегистрированных тестов: ' + adapterInspection.declaredTests, {
          capabilities: adapterInspection.capabilities, controls: adapterInspection.controls, canvases: adapterInspection.canvases,
          invalidTests: adapterInspection.invalidTests
        });
    }
    if (!snap.gameInProgress || snap.screen !== 'game') {
      agentState.currentStep = 'Запуск одиночной игры';
      await page.locator('#playBtn').click();
      await page.waitForTimeout(1800);
      snap = await readGameSnapshot();
    }
    agentState.stepIndex = 1;
    add('game-start', 'Запуск игры', snap && snap.screen === 'game' && snap.gameInProgress ? 'pass' : 'fail',
      'Экран: ' + (snap?.screen || 'неизвестен') + '; игра активна: ' + !!snap?.gameInProgress, snap);
    agentState.stepIndex = 2;
    agentState.currentStep = 'Визуальная проверка игрового экрана';
    const visualAudit = await page.locator('#game').evaluate(canvas => {
      const rect = canvas.getBoundingClientRect();
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx || !canvas.width || !canvas.height) return { width: canvas.width, height: canvas.height, visible: rect.width > 0 && rect.height > 0, painted: false, uniqueColors: 0 };
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const colors = new Set(); let nonTransparent = 0;
      const pixels = canvas.width * canvas.height, stride = Math.max(1, Math.floor(pixels / 3500));
      for (let p = 0; p < pixels; p += stride) {
        const i = p * 4; if (data[i + 3] > 8) nonTransparent++;
        if (colors.size < 80) colors.add(data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
      }
      return { width: canvas.width, height: canvas.height, visible: rect.width > 0 && rect.height > 0,
        painted: nonTransparent > 20 && colors.size > 3, uniqueColors: colors.size,
        sampledPixels: Math.ceil(pixels / stride), nonTransparentSamples: nonTransparent };
    }).catch(error => ({ painted: false, error: error.message }));
    add('visual-canvas', 'Отрисовка игрового мира', visualAudit.painted ? 'pass' : 'fail',
      'Canvas: ' + visualAudit.width + '×' + visualAudit.height + '; видим: ' + !!visualAudit.visible +
      '; разнообразие цветов: ' + (visualAudit.uniqueColors || 0) + '; пиксели отрисованы: ' + !!visualAudit.painted, visualAudit);
    const layoutAudit = await page.evaluate(() => ({
      viewport: { width: innerWidth, height: innerHeight },
      document: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight },
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 3,
      canvasCount: document.querySelectorAll('canvas').length,
      gameVisible: !!document.querySelector('#game') && document.querySelector('#game').getBoundingClientRect().width > 0 &&
        document.querySelector('#game').getBoundingClientRect().height > 0
    }));
    add('visual-layout', 'Границы интерфейса и игрового экрана',
      !layoutAudit.horizontalOverflow && layoutAudit.gameVisible ? 'pass' : 'warning',
      'Горизонтальное переполнение: ' + !!layoutAudit.horizontalOverflow +
      '; canvas на странице: ' + layoutAudit.canvasCount + '; игровой экран видим: ' + !!layoutAudit.gameVisible, layoutAudit);
    agentState.stepIndex = 3;
    const missionCatalog = Array.isArray(snap.missionCatalog) ? snap.missionCatalog : [];
    const missionNames = missionCatalog.map(m => m.name).filter(Boolean);
    const invalidMissions = missionCatalog.filter(m => !m.name || !m.description);
    const duplicateMissionNames = missionNames.filter((name, index) => missionNames.indexOf(name) !== index);
    const invalidObjectiveTypes = missionCatalog.filter(m => { const expected = expectedCampaignObjectiveType(m); return m.type !== expected || (expected !== 'location' && m.declaredType !== expected); });
    const missionCatalogOk = missionCatalog.length > 0 && invalidMissions.length === 0 && duplicateMissionNames.length === 0 && invalidObjectiveTypes.length === 0;
    add('mission-catalog', 'Каталог сюжетных миссий', missionCatalogOk ? 'pass' : 'fail',
      'Обнаружено миссий: ' + missionCatalog.length + '; без названия/описания: ' + invalidMissions.length +
      '; повторов названий: ' + duplicateMissionNames.length + '; неверных типов целей: ' + invalidObjectiveTypes.length + '. Проверены метаданные и соответствие типа цели тексту каждой миссии.',
      { total: missionCatalog.length, missions: missionCatalog, invalid: invalidMissions, duplicates: duplicateMissionNames, invalidObjectiveTypes });

    agentState.stepIndex = 4;
    const shopCatalog = Array.isArray(snap.shops) ? snap.shops : [];
    const inventoryAudit = snap.inventory || {};
    const saveAudit = snap.save || {};
    const validShops = shopCatalog.filter(shop => shop.id && shop.name && Number.isFinite(shop.x) && Number.isFinite(shop.y));
    const economyOk = shopCatalog.length > 0 && validShops.length === shopCatalog.length &&
      Number.isFinite(saveAudit.coins) && Number.isFinite(saveAudit.level) &&
      typeof inventoryAudit.pistol === 'boolean' && Number.isFinite(inventoryAudit.ammo);
    add('shops-inventory-save-snapshot', 'Магазины, инвентарь и сохранение', economyOk ? 'info' : 'warning',
      'Магазинов в текущем режиме: ' + shopCatalog.length + '; корректных координат: ' + validShops.length +
      '; баланс: ' + (Number.isFinite(saveAudit.coins) ? saveAudit.coins : 'н/д') +
      '; уровень: ' + (Number.isFinite(saveAudit.level) ? saveAudit.level : 'н/д') +
      '. Проверен снимок состояния, но покупка и перезагрузка сохранения не выполнялись.',
      { shops: shopCatalog, inventory: inventoryAudit, save: saveAudit, vehiclesNearby: snap.vehicleObjects || [] });

    agentState.stepIndex = 5;
    agentState.stepIndex = 6;
    const population = snap.counts || {};
    const npcAudit = { civilians:Number(population.civilians)||0, gangs:Number(population.gangs)||0, enemies:Number(population.enemies)||0, trafficPolice:Number(population.trafficPolice)||0, nearby:snap.nearby||{} };
    const npcDataValid = ['civilians','gangs','enemies','trafficPolice'].every(k => Number.isFinite(population[k]));
    add('npc-population','Население города и NPC',npcDataValid?'info':'warning','Горожане: '+npcAudit.civilians+'; банды: '+npcAudit.gangs+'; противники: '+npcAudit.enemies+'; полиция: '+npcAudit.trafficPolice+'. Поведение NPC требует отдельных сценариев.',npcAudit);
    agentState.stepIndex = 7;
    const cityAudit = { buildings:Number(population.buildings)||0, trees:Number(population.trees)||0, bushes:Number(population.bushes)||0, streetProps:Number(snap.city?.streetProps)||0, litter:Number(snap.city?.litter)||0, parkedCars:Number(snap.city?.parkedCars)||0, vendingMachines:Number(snap.city?.vendingMachines)||0, forestVendingMachines:Number(snap.city?.forestVendingMachines)||0, world:snap.world||null };
    const cityValid = Number.isFinite(population.buildings) && cityAudit.buildings>=450 && Number.isFinite(cityAudit.world?.width) && Number.isFinite(cityAudit.world?.height);
    add('city-content','Наполнение и границы города',cityValid?'pass':'fail','Здания: '+cityAudit.buildings+'; деревья: '+cityAudit.trees+'; кусты: '+cityAudit.bushes+'; уличные объекты: '+cityAudit.streetProps+'; мусор: '+cityAudit.litter+'; припаркованные машины: '+cityAudit.parkedCars,cityAudit);
    add('forest-vending-placement','Автоматы не размещаются в лесу',cityAudit.vendingMachines>0&&cityAudit.forestVendingMachines===0?'pass':'fail','Всего автоматов: '+cityAudit.vendingMachines+'; в лесу: '+cityAudit.forestVendingMachines,cityAudit);
    await page.evaluate(() => window.__AH_TEST_ACTION__('audit-city-geometry', {}));
    const geometryAudit = await page.evaluate(() => window.__AH_LAST_CITY_GEOMETRY_QA__ || null);
    const geometryValid = !!geometryAudit && geometryAudit.overlaps===0 && geometryAudit.roadIntersections===0 && geometryAudit.forestIntersections===0;
    add('city-geometry','Здания не перекрывают друг друга, дороги и лес',geometryValid?'pass':'fail',
      'Пересечения зданий: '+(geometryAudit?.overlaps??'н/д')+'; на дорогах: '+(geometryAudit?.roadIntersections??'н/д')+'; в лесу: '+(geometryAudit?.forestIntersections??'н/д')+'; координаты: '+(geometryAudit?.roadBuildings||[]).map(b=>Math.round(b.x)+','+Math.round(b.y)+' '+Math.round(b.w)+'x'+Math.round(b.h)+' '+b.type).join(' | '),geometryAudit);
    await page.evaluate(() => window.__AH_TEST_ACTION__('parked-car-theft', {}));
    const theftAudit = await page.evaluate(() => window.__AH_LAST_PARKED_THEFT_QA__ || null);
    const theftValid = !!theftAudit && theftAudit.removed && theftAudit.markedStolen && theftAudit.mounted==='car' && !theftAudit.staleVisible;
    add('parked-car-theft','Угон припаркованной машины убирает её с улицы',theftValid?'pass':'fail',
      'Удалена из списка: '+!!theftAudit?.removed+'; отмечена угнанной: '+!!theftAudit?.markedStolen+'; осталась видимой в старом чанке: '+!!theftAudit?.staleVisible,theftAudit);
    await page.evaluate(() => window.__AH_TEST_ACTION__('forest-traffic-retention', {}));
    const forestTrafficAudit = await page.evaluate(() => window.__AH_LAST_FOREST_TRAFFIC_QA__ || null);
    add('forest-traffic-retention','Трафик города не исчезает при посещении леса',forestTrafficAudit?.retained?'pass':'fail',
      'Машина из города сохранилась при переходе в лес: '+!!forestTrafficAudit?.retained,forestTrafficAudit);
    agentState.stepIndex = 8;
    const combatAudit = { pistol:!!snap.inventory?.pistol, rifle:!!snap.inventory?.hasRifle, ammo:Number(snap.inventory?.ammo)||0, grenades:Number(snap.inventory?.grenades)||0, molotovs:Number(snap.inventory?.molotovs)||0, bulletsInWorld:Number(population.bullets)||0, nearbyEnemies:npcAudit.nearby.enemies||[], nearbyGangs:npcAudit.nearby.gangs||[] };
    const combatDataValid = typeof snap.inventory?.pistol === 'boolean' && typeof snap.inventory?.hasRifle === 'boolean' && Number.isFinite(snap.inventory?.ammo) && Number.isFinite(snap.inventory?.grenades) && Number.isFinite(snap.inventory?.molotovs);
    add('combat-readiness','Оружие, боеприпасы и боевые объекты',combatDataValid?'info':'warning','Пистолет: '+combatAudit.pistol+'; винтовка: '+combatAudit.rifle+'; патроны: '+combatAudit.ammo+'; гранаты: '+combatAudit.grenades+'; Молотовы: '+combatAudit.molotovs+'. Проверен снимок; нанесение урона не запускалось.',combatAudit);
    agentState.stepIndex = 9;
    const vehicleAudit = { mounted:snap.player?.mounted||null, inventory:{bike:snap.inventory?.bike||0,car:snap.inventory?.car||0,bicycle:snap.inventory?.bicycle||0}, nearbyVehicles:snap.vehicleObjects||[], traffic:Number(population.traffic)||0, movingTraffic:Number(population.movingTraffic)||0 };
    add('vehicle-readiness','Транспорт и дорожный трафик',Array.isArray(snap.vehicleObjects)&&Number.isFinite(population.traffic)?'info':'warning','Транспорт рядом: '+vehicleAudit.nearbyVehicles.length+'; машин на дороге: '+vehicleAudit.traffic+'; движутся: '+vehicleAudit.movingTraffic+'; игрок в транспорте: '+!!vehicleAudit.mounted+'. Угон и гараж требуют отдельного маршрута.',vehicleAudit);
    agentState.stepIndex = 10;
    const wantedAudit = snap.wanted || {};
    const wantedValid = Number.isFinite(wantedAudit.level) && Number.isFinite(wantedAudit.arrestProgress);
    add('wanted-system','Розыск и задержание',wantedValid?'info':'warning','Уровень розыска: '+(wantedAudit.level??'н/д')+'; прогресс задержания: '+(wantedAudit.arrestProgress??'н/д')+'. Проверены значения состояния, не полное задержание.',wantedAudit);
    agentState.stepIndex = 11;
    const campaignAudit = { active:!!snap.campaignActive, current:snap.mission||null, index:snap.campaign?.missionIndex, total:snap.campaign?.missionCount, sceneActive:!!snap.campaignSceneActive, dialogueLinesRemaining:snap.campaignSceneLinesRemaining||0 };
    add('campaign-runtime','Текущее состояние сюжетной кампании',snap.campaign&&Number.isFinite(snap.campaign.missionCount)?'info':'warning','Кампания активна: '+campaignAudit.active+'; миссия: '+(campaignAudit.current?.name||'не начата')+'; индекс: '+campaignAudit.index+'/'+campaignAudit.total+'; сюжетная сцена: '+campaignAudit.sceneActive+'. Проверено текущее состояние, не полное прохождение.',campaignAudit);
    agentState.stepIndex = 12;
    const mobileAudit = await page.evaluate(() => { const selectors=['#mobileActions','#mobileAttack','#mobileVehicle','#weaponWheelToggle','#miniMapToggle','#pauseBtn']; const found=selectors.map(selector=>({selector,exists:!!document.querySelector(selector)})); return {found,present:found.filter(x=>x.exists).length,total:selectors.length,touchViewport:matchMedia('(pointer:coarse)').matches||innerWidth<=800}; });
    add('mobile-controls','Наличие мобильных элементов управления',mobileAudit.present>=4?'pass':'warning','Найдено элементов: '+mobileAudit.present+'/'+mobileAudit.total+'; мобильный viewport: '+mobileAudit.touchViewport+'. Реальные касания проверяются на телефоне.',mobileAudit);
    agentState.stepIndex = 13;
    const shopUiAudit = await page.evaluate(() => ({shopScreen:!!document.querySelector('#shopScreen'),shopList:!!document.querySelector('#shopList'),fieldShop:!!document.querySelector('#fieldShopOverlay'),fieldShopList:!!document.querySelector('#fieldShopList'),closeButton:!!document.querySelector('#fieldShopClose')}));
    add('shop-ui','Интерфейс магазинов',Object.values(shopUiAudit).filter(Boolean).length>=3?'pass':'warning','Найдено элементов магазина: '+Object.values(shopUiAudit).filter(Boolean).length+'/5. Покупки не выполнялись, чтобы не менять тестовое сохранение.',shopUiAudit);

    agentState.stepIndex = 14;
    const worldAudit = {
      weather: snap.weather || null, dayHour: snap.dayHour,
      nearby: snap.nearby || null, counts: snap.counts || null,
      world: snap.world || null, visibleUi: snap.visibleUi || []
    };
    const worldOk = !!worldAudit.weather && Number.isFinite(worldAudit.dayHour) &&
      worldAudit.dayHour >= 0 && worldAudit.dayHour <= 24 &&
      Number.isFinite(worldAudit.world?.width) && worldAudit.world.width > 0 &&
      Array.isArray(worldAudit.visibleUi);
    add('world-and-ui-snapshot', 'Мир, погода, NPC и элементы интерфейса', worldOk ? 'info' : 'warning',
      'Погода: ' + (worldAudit.weather || 'н/д') + '; время суток: ' + (Number.isFinite(worldAudit.dayHour) ? worldAudit.dayHour : 'н/д') +
      '; видимых кнопок: ' + worldAudit.visibleUi.length + '. Это снимок состояния, не полная проверка поведения NPC/погоды/UI.',
      worldAudit);
    agentState.stepIndex = 15;
    agentState.currentStep = 'Проверка слотов инвентаря, телефона, карты и паузы';
    const hudControls = { slots: [], phoneOpened: false, phoneClosed: false, mapOpened: false, mapClosed: false, pauseOpened: false, resumed: false, error: null };
    try {
      for (const slot of [{key:'4',expected:3},{key:'1',expected:0},{key:'5',expected:4}]) {
        await page.keyboard.press(slot.key);
        await agentWait(100);
        const state = await readGameSnapshot();
        hudControls.slots.push({ key: slot.key, expected: slot.expected, actual: state?.inventory?.selected, ok: state?.inventory?.selected === slot.expected });
      }
      hudControls.phoneOpened = !!(await readGameSnapshot())?.phoneOpen;
      await page.keyboard.press('Escape');
      await agentWait(100);
      hudControls.phoneClosed = !(await readGameSnapshot())?.phoneOpen;
      await page.locator('#miniMapToggle').evaluate(el => el.click());
      await agentWait(120);
      hudControls.mapOpened = !!(await readGameSnapshot())?.mapOpen;
      await page.locator('#closeFullMap').evaluate(el => el.click());
      await agentWait(100);
      hudControls.mapClosed = !(await readGameSnapshot())?.mapOpen;
      await page.locator('#pauseBtn').evaluate(el => el.click());
      await agentWait(100);
      hudControls.pauseOpened = (await readGameSnapshot())?.screen === 'pause';
      await page.locator('#resumeBtn').evaluate(el => el.click());
      await agentWait(120);
      hudControls.resumed = (await readGameSnapshot())?.screen === 'game';
      await page.keyboard.press('1');
    } catch (controlError) {
      hudControls.error = controlError.message;
    }
    const hudControlsOk = hudControls.slots.length === 3 && hudControls.slots.every(x => x.ok) &&
      hudControls.phoneOpened && hudControls.phoneClosed && hudControls.mapOpened && hudControls.mapClosed &&
      hudControls.pauseOpened && hudControls.resumed && !hudControls.error;
    add('hud-controls', 'Управление HUD и основными окнами', hudControlsOk ? 'pass' : 'fail',
      'Слоты: ' + hudControls.slots.filter(x => x.ok).length + '/3; телефон открыть/закрыть: ' +
      hudControls.phoneOpened + '/' + hudControls.phoneClosed + '; карта открыть/закрыть: ' +
      hudControls.mapOpened + '/' + hudControls.mapClosed + '; пауза/возврат: ' +
      hudControls.pauseOpened + '/' + hudControls.resumed + (hudControls.error ? '; ошибка: ' + hudControls.error : ''),
      hudControls);

    if (!snap || snap.screen !== 'game') throw new Error('Не удалось перейти в игровой экран');
    agentState.currentStep = 'Проверка координат игрока';
    agentState.stepIndex = 16;
    const validCoords = Number.isFinite(snap.player?.x) && Number.isFinite(snap.player?.y) &&
      snap.player.x >= 0 && snap.player.y >= 0 && snap.player.x <= snap.world.width && snap.player.y <= snap.world.height;
    add('player-coordinates', 'Координаты игрока', validCoords ? 'pass' : 'fail',
      'Игрок: ' + snap.player?.x + ', ' + snap.player?.y + '; мир: ' + snap.world?.width + '×' + snap.world?.height, snap.player);
    agentState.currentStep = 'Закрытие вступительного диалога';
    // Campaign scenes intentionally lock movement. Advance visible dialogue before judging controls.
    for (let sceneStep = 0; sceneStep < 60; sceneStep++) {
      const sceneVisible = await page.locator('#campaignSceneOverlay').evaluate(el => {
        if (!el) return false;
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
      }).catch(() => false);
      if (!sceneVisible) break;
      const next = page.locator('#campaignSceneNext');
      if (!(await next.count())) break;
      await next.click({ timeout: 1500 }).catch(() => {});
      await agentWait(140);
    }
    snap = await readGameSnapshot();
    agentState.currentStep = 'Проверка движения персонажа';
    agentState.stepIndex = 17;
    const beforeMove = snap.player;
    let inputDuringMove = await readGameSnapshot();
    let afterMove = inputDuringMove;
    if (!inputDuringMove?.movementBlockReason) {
      await page.evaluate(() => { if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur(); });
      await page.keyboard.down('w');
      pressedKeys.add('w');
      await agentWait(120);
      inputDuringMove = await readGameSnapshot();
      await agentWait(900);
      await page.keyboard.up('w').catch(() => {});
      pressedKeys.delete('w');
      await agentWait(350);
      afterMove = await readGameSnapshot();
    }
    const moved = distance2D(beforeMove, afterMove?.player);
    add('player-movement', 'Движение персонажа', moved > 8 ? 'pass' : 'warning',
      (inputDuringMove?.movementBlockReason ? 'Движение временно заблокировано: ' + inputDuringMove.movementBlockReason : 'Смещение после W за 0,9 с: ' + moved.toFixed(1) + ' игровых единиц; клавиша принята: ' + !!inputDuringMove?.input?.w + '; фокус чата: ' + !!inputDuringMove?.input?.chatFocused + '; колесо оружия: ' + !!inputDuringMove?.input?.weaponWheelOpen),
      { before: beforeMove, after: afterMove?.player, distance: moved, inputDuringMove: inputDuringMove?.input || null, focusBeforeInput: snap.input || null });
    agentState.currentStep = 'Проверка движения трафика';
    agentState.stepIndex = 18;
    const trafficBefore = afterMove?.traffic || [];
    await agentWait(2600);
    const afterTraffic = await readGameSnapshot();
    const trafficAfter = afterTraffic?.traffic || [];
    let movedCars = 0, maxTrafficDelta = 0, comparedCars = 0;
    const afterById = new Map(trafficAfter.filter(c => Number.isFinite(c.id)).map(c => [c.id, c]));
    for (const car of trafficBefore) {
      const candidate = Number.isFinite(car.id) ? afterById.get(car.id) : null;
      if (!candidate) continue;
      comparedCars++;
      const d = distance2D(car, candidate);
      if (d > 3) { movedCars++; maxTrafficDelta = Math.max(maxTrafficDelta, d); }
    }
    const trafficStatus = trafficBefore.length === 0 ? 'warning' : movedCars > 0 ? 'pass' : 'warning';
    add('traffic-motion', 'Движение трафика', trafficStatus,
      trafficBefore.length === 0 ? 'До проверки рядом не было машин; проверка движения отложена' :
      movedCars + ' машин изменили позицию; максимальное смещение: ' + maxTrafficDelta.toFixed(1),
      { beforeCount: trafficBefore.length, afterCount: trafficAfter.length, comparedCars, movedCars, beforeTick: afterMove?.trafficDiagnostics || null, afterTick: afterTraffic?.trafficDiagnostics || null, before: trafficBefore.slice(0, 8), after: trafficAfter.slice(0, 8) });
    agentState.currentStep = 'Проверка производительности';
    agentState.stepIndex = 19;
    const fps = Number(afterTraffic?.fps || 0);
    const avgFrameMs = Number(afterTraffic?.frameMs || 0);
    add('frame-rate', 'Производительность', fps >= 30 && avgFrameMs <= 33.3 ? 'pass' : 'warning',
      'FPS: ' + (fps || 'н/д') + '; средний кадр за интервал: ' + (avgFrameMs || 'н/д') + ' мс; последний кадр: ' + (afterTraffic?.lastFrameMs || 'н/д') + ' мс',
      { fps, avgFrameMs, lastFrameMs: afterTraffic?.lastFrameMs || 0 });
    agentState.currentStep = 'Проверка целей всех сюжетных миссий';
    agentState.stepIndex = 21;
    await runCampaignObjectiveTests(add, agentState);
    agentState.currentStep = 'Секретная история Йети и обе концовки';
    agentState.stepIndex = 51;
    await runYetiStoryScenario(add, agentState);
    agentState.currentStep = 'Полноценные игровые сценарии: магазины, бой, транспорт, полиция, погода, сохранения и мобильное управление';
    agentState.stepIndex = 22;
    await runGameplayScenarioTests(add, agentState);
    agentState.currentStep = 'Автоматические тесты, объявленные игровыми механиками';
    const declaredTestRun = gameAdapter ? await gameAdapter.runDeclaredTests() : { compatibility: 'unavailable', declared: 0, results: [] };
    for (const testResult of declaredTestRun.results) {
      add('contract-test-' + testResult.id, testResult.title, testResult.status,
        testResult.detail, { feature: testResult.feature, assertions: testResult.assertions || [] });
    }
    agentState.currentStep = 'Проверка ошибок браузера';
    agentState.stepIndex = 80 + declaredTestRun.declared;
    const freshErrorCount = Math.max(0, runtimeErrorCount - agentState.errorBaseline);
    const freshErrors = runtimeErrors.slice(0, Math.min(runtimeErrors.length, freshErrorCount));
    add('runtime-errors', 'Ошибки браузера', freshErrors.length === 0 ? 'pass' : 'fail',
      'Новых ошибок браузера за тест: ' + freshErrors.length,
      freshErrors.slice(0, 8));
    agentState.lastScreenshot = await page.screenshot({ type: 'jpeg', quality: 68 });
    const failures = checks.filter(c => c.status === 'fail').length;
    const warnings = checks.filter(c => c.status === 'warning').length;
    const report = {
      schemaVersion: 3,
      adapter: {
        protocol: CONTRACT_ID, protocolVersion: PROTOCOL_VERSION,
        compatibility: adapterInspection?.compatibility || 'unavailable',
        compatible: !!adapterInspection?.compatible,
        gameContract: adapterInspection?.gameContract || null,
        capabilities: adapterInspection?.capabilities || [],
        declaredTests: declaredTestRun.declared,
        executedTests: declaredTestRun.results.length,
        dynamicTestResults: declaredTestRun.results
      },
      project: 'American Hood',
      generatedAt: new Date().toISOString(),
      scenario: agentState.scenario,
      summary: { total: checks.length, passed: checks.filter(c => c.status === 'pass').length, failed: failures, warnings, snapshotOnly: 0, informational: checks.filter(c => c.status === 'info').length, manualRequired: checks.filter(c => c.status === 'manual-required').length },
      verdict: failures ? 'issues-found' : (warnings || checks.some(c => c.status === 'manual-required')) ? 'partial-coverage' : 'passed',
      checks,
      coverage: {
        campaign: { discovered: missionCatalog.length, metadataValidated: missionCatalogOk ? missionCatalog.length : missionCatalog.length - invalidMissions.length, executed: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'pass').length, fixtureAssisted: true, manualRequired: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'manual-required').map(c => c.title), objectiveTypes: Array.from(new Set(missionCatalog.map(m => m.type || 'location'))) },
        systems: [
          { id: 'advanced-wanted-system', status: 'automated-scenario', reason: 'Пять уровней розыска, идентификация, маска, поиск места преступления, блокпосты, перехват и арест' },
          { id: 'single-player-campaign-ending', status: 'automated-scenario', reason: 'Финальная сцена, завершение 30-й миссии, фиксация прохождения и переход в свободный режим' },
          { id: 'smart-vehicle-theft', status: 'automated-scenario', reason: 'Угон, тревога, свидетели, транспортные типы, движение и сохранение в гараже' },
          { id: 'living-npc-reactions', status: 'automated-scenario', reason: 'Реакция гражданских на нападение и ограбление, паника, банды и городские события' },
          { id: 'useful-smartphone', status: 'automated-scenario', reason: 'GPS, контакты, сканер защиты транспорта, мини-игры и криминальный профиль' },
          { id: 'movement', status: 'automated-smoke-test' },
          { id: 'traffic-motion', status: 'automated-smoke-test' },
          { id: 'canvas-rendering', status: 'automated-check' },
          { id: 'interface-layout', status: 'automated-check' },
          { id: 'hud-controls', status: 'automated-check' },
          { id: 'shops-interface', status: 'automated-check' },
          { id: 'shops-purchases', status: 'automated-scenario', reason: 'Покупки аптечки, пистолета, патронов и брони выполняются в изолированном тестовом сохранении' },
          { id: 'combat-inventory', status: 'automated-scenario', reason: 'Пистолет, патроны, ближний бой, гранаты и Молотов проверяются действиями в браузере' },
          { id: 'combat-damage-and-death', status: 'automated-scenario', reason: 'Проверяются получение урона, экран смерти и возрождение в больнице' },
          { id: 'npc-population', status: 'automated-scenario', reason: 'Проверяются реакция гражданских на удар и агрессия бойца банды' },
          { id: 'police-pursuit-and-arrest', status: 'automated-scenario', reason: 'Проверяются преследование, сближение полиции, задержание, штраф и доставка в участок' },
          { id: 'vehicle-availability', status: 'automated-scenario', reason: 'Создаётся тестовая припаркованная машина, затем выполняются угон, движение и гараж' },
          { id: 'vehicle-theft-driving-garage', status: 'automated-scenario' },
          { id: 'save-state-integrity', status: 'automated-scenario', reason: 'Проверяется реальная перезагрузка страницы и восстановление баланса из сохранения' },
          { id: 'save-reload-persistence', status: 'automated-scenario' },
          { id: 'weather-events', status: 'automated-scenario-partial', reason: 'Проверяется переключение погодных состояний; естественные случайные события требуют длительного прогона' },
          { id: 'mobile-controls-presence', status: 'automated-check' },
          { id: 'mobile-touch-behavior', status: 'automated-simulated-touch', reason: 'Проверяется обработчик pointerType=touch в мобильном viewport; физический Android экран остаётся отдельной ручной проверкой' },
          { id: 'campaign-objective-conditions', status: 'fixture-assisted', missionCount: missionCatalog.length, tested: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'pass').length, manualRequired: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'manual-required').length },
          { id: 'all-campaign-missions-objective-and-setpiece-logic', status: 'fixture-assisted', missionCount: missionCatalog.length, completed: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'pass').length, note: 'Все штатные objective/setpiece обработчики проверяются с изолированными тестовыми данными; это не заменяет ручную оценку сюжетного темпа и художественной подачи.' },
          { id: 'long-session-memory', status: 'automated-soak-24s', reason: '24-секундная браузерная сессия; heap измеряется, если Chromium предоставляет performance.memory' },
          { id: 'furniture-search', status: 'automated-scenario' },
          { id: 'fishing-minigame', status: 'automated-scenario' },
          { id: 'wall-construction', status: 'automated-scenario' },
          { id: 'throwable-weapons', status: 'automated-scenario' },
          { id: 'phone-apps', status: 'automated-scenario' },
          { id: 'phone-criminal-profile', status: 'automated-scenario' },
          { id: 'criminal-profile-and-store-robbery', status: 'automated-scenario' },
          { id: 'fixed-city-landmarks', status: 'automated-check' },
          { id: 'emote-system', status: 'automated-scenario' },
          { id: 'yeti-side-story', status: 'fixture-assisted-both-endings' },
          { id: 'death-state', status: 'automated-scenario', reason: 'Проверяются HP=0, экран смерти, кнопка и фактическое возрождение в больнице' }
        ]
      },
      visualAudit: { canvas: visualAudit, layout: layoutAudit },
      screenshots: agentState.lastScreenshot ? [{ type: 'final-state', url: '/api/agent/screenshot.jpg' }] : [],
      screenshotUrl: '/api/agent/screenshot.jpg',
      gameBuild: GAME_SHA256.slice(0, 12),
      browserErrors: freshErrors.slice(0, 12),
      finalSnapshot: await readGameSnapshot().catch(() => afterTraffic || snap),
      note: 'Бесплатный Playwright QA без внешнего ИИ API. pass означает, что сценарий действительно выполнен; info означает дополнительный снимок состояния и не засчитывается как отдельный пройденный сценарий. Fixture-assisted сценарии используют отдельный тестовый профиль и подготовленные тестовые объекты. Визуальная проверка canvas не оценивает художественное качество сцены. FPS — диагностический показатель и зависит от оборудования.'
    };
    agentState.lastReport = report;
    agentState.results = checks.map(c => ({ time: c.time, step: c.title, ok: c.status === 'pass', detail: c.detail, status: c.status }));
    agentState.currentStep = 'Проверка завершена: ' + report.verdict;
  } catch (error) {
    agentState.error = error.message;
    agentState.currentStep = 'Ошибка структурного теста';
    agentState.lastReport = { schemaVersion: 1, project: 'American Hood', generatedAt: new Date().toISOString(), verdict: 'test-error', error: error.message, checks };
    agentState.results.unshift({ time: new Date().toISOString(), step: 'Сбой теста', ok: false, detail: error.message, status: 'fail' });
  } finally {
    for (const pressed of pressedKeys) await page.keyboard.up(pressed).catch(() => {});
    pressedKeys.clear();
    agentState.finishedAt = new Date().toISOString();
    if (agentState.lastReport) {
      try {
        agentState.reportDelivery = await uploadQaReport({
          report: agentState.lastReport,
          screenshot: agentState.lastScreenshot
        });
      } catch (deliveryError) {
        agentState.reportDelivery = { configured: true, uploaded: false, message: deliveryError.message };
      }
    }
    agentState.running = false;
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
  browser.on('disconnected', () => {
    if (!shuttingDown && !browserRecoveryPromise) void recoverBrowser('Chromium disconnected');
  });
  context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    httpCredentials: { username: USER, password: PASSWORD }
  });
  page = await context.newPage();
  gameAdapter = new GameAdapter(page);
  page.on('crash', () => { if (!shuttingDown && !browserRecoveryPromise) void recoverBrowser('Game page crashed'); });
  page.on('close', () => { if (!shuttingDown && !browserRecoveryPromise) void recoverBrowser('Game page closed unexpectedly'); });
  page.on('pageerror', error => {
    runtimeErrorCount++;
    runtimeErrors.unshift({ time: new Date().toISOString(), message: error.stack || error.message });
    if (runtimeErrors.length > 30) runtimeErrors.length = 30;
  });
  page.on('console', message => {
    if (message.type() === 'error') {
      runtimeErrorCount++;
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
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS'
    };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify(payload) });
  });

  await page.addInitScript(() => {
    window.__AH_LIVE_TEST_ENABLED__ = true;
    localStorage.setItem('forestRobberToken', 'american-hood-isolated-live-test-token');
  });
  await page.goto('http://127.0.0.1:' + PORT + '/game', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#menuScreen.active', { timeout: 30000 });
  bootedAt = new Date().toISOString();
  await gameAdapter.inspect().catch(error => { bootError = 'Adapter inspection: ' + error.message; });
  bootError = null;
  logAction('Browser launched', true, 'American Hood menu loaded');
}

async function recoverBrowser(reason) {
  if (shuttingDown) return false;
  if (browserRecoveryPromise) return browserRecoveryPromise;
  browserRecoveryPromise = (async () => {
    bootError = 'Browser recovery: ' + reason;
    for (const pressed of pressedKeys) { try { if (page && !page.isClosed()) await page.keyboard.up(pressed); } catch {} }
    pressedKeys.clear();
    try { if (browser) await browser.close(); } catch {}
    browser = null; context = null; page = null; gameAdapter = null;
    try {
      await startBrowser();
      bootError = null;
      logAction('Browser recovery', true, reason);
      return true;
    } catch (error) {
      bootError = 'Browser recovery failed: ' + (error.stack || error.message);
      logAction('Browser recovery', false, error.message);
      return false;
    }
  })();
  try { return await browserRecoveryPromise; }
  finally { browserRecoveryPromise = null; }
}

app.get('/healthz', (req, res) => res.json({ ok: true, service: 'american-hood-live-test', qaMode: 'free-playwright', qaSchemaVersion: 3, adapterProtocol: CONTRACT_ID, adapterProtocolVersion: PROTOCOL_VERSION, adapterCompatible: !!gameAdapter?.lastInspection?.compatible, gameBuild: GAME_SHA256.slice(0, 12), gameBytes: GAME_BYTES, reportUploadConfigured: !!process.env.GITHUB_REPORT_TOKEN, viewerAuthConfigured: !!(USER && PASSWORD), recovering: !!browserRecoveryPromise }));

app.post('/api/browser/restart', async (req, res) => {
  if (agentState.running) return res.status(409).json({ ok: false, error: 'Stop the active QA run before restarting the browser' });
  const recovered = await recoverBrowser('Manual restart requested');
  res.status(recovered ? 200 : 503).json({ ok: recovered, ready: !!page && !page.isClosed(), bootError });
});

app.get('/api/adapter', async (req, res) => {
  if (!gameAdapter || !page || page.isClosed()) return res.status(503).json({ ok: false, error: 'Game adapter is not ready' });
  try { res.set('Cache-Control', 'no-store'); res.json({ ok: true, ...(await gameAdapter.inspect()) }); }
  catch (error) { res.status(500).json({ ok: false, error: error.message }); }
});

app.get('/', (req, res) => res.sendFile(VIEWER_PATH));
app.get('/game', (req, res) => res.sendFile(GAME_PATH));


app.get('/api/agent/vision/status', (req, res) => {
  res.json({ configured: false, freeMode: true, message: 'Используется бесплатный Playwright QA без внешнего ИИ API.' });
});
app.post('/api/agent/vision/run', (req, res) => {
  res.status(410).json({ ok: false, freeMode: true, error: 'Платный визуальный API отключён. Используй бесплатную полную проверку QA.' });
});

app.post('/api/agent/qa/run', (req, res) => {
  if (!page || page.isClosed()) return res.status(503).json({ ok: false, error: 'Browser not ready' });
  if (agentState.running) return res.status(409).json({ ok: false, error: 'Agent is already running' });
  runStructuredQa();
  res.json({ ok: true, message: 'Structured QA started' });
});

app.get('/api/agent/report.json', (req, res) => {
  if (!agentState.lastReport) return res.status(404).json({ ok: false, error: 'No QA report yet' });
  res.set('Cache-Control', 'no-store');
  res.json(agentState.lastReport);
});

app.get('/api/agent/status', (req, res) => {
  const { lastScreenshot, controller, ...publicState } = agentState;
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
  if (agentState.controller) agentState.controller.abort();
  for (const pressed of pressedKeys) await page.keyboard.up(pressed).catch(() => {});
  pressedKeys.clear();
  res.json({ ok: true, message: 'Stop requested' });
});

app.get('/api/status', async (req, res) => {
  res.json({
    ready: !!page && !page.isClosed(),
    recovering: !!browserRecoveryPromise,
    bootError,
    bootedAt,
    url: page && !page.isClosed() ? page.url() : null,
    gameActive: page && !page.isClosed() ? await page.locator('#gameContainer').evaluate(el => el.classList.contains('playing')).catch(() => false) : false,
    runtimeErrors: runtimeErrors.slice(0, 12),
    gameBuild: GAME_SHA256.slice(0, 12),
    gameBytes: GAME_BYTES,
    adapter: gameAdapter?.lastInspection ? { compatibility: gameAdapter.lastInspection.compatibility, compatible: gameAdapter.lastInspection.compatible, capabilities: gameAdapter.lastInspection.capabilities.length, declaredTests: gameAdapter.lastInspection.declaredTests } : null,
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
      const frame = await page.screenshot({ type: 'jpeg', quality: 42, scale: 'css' });
      res.write('--ahframe\r\nContent-Type: image/jpeg\r\nContent-Length: ' + frame.length + '\r\n\r\n');
      res.write(frame);
      res.write('\r\n');
    } catch (error) {
      if (!stopped) logAction('Screenshot stream', false, error.message);
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 380));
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
    else if (type === 'nextDialogue') {
      const next = page.locator('#campaignSceneNext');
      if (await next.count() && await next.isVisible()) await next.click();
      else return res.status(409).json({ ok: false, error: 'Сейчас нет открытого сюжетного диалога' });
    }
    else if (type === 'clickDialogue') {
      const selectors = ['#campaignSceneNext', '#streetEventOverlay button', '#campaignSceneOverlay button'];
      let clicked = false;
      for (const selector of selectors) {
        const target = page.locator(selector).filter({ visible: true }).last();
        if (await target.count()) { await target.click(); clicked = true; break; }
      }
      if (!clicked) return res.status(409).json({ ok: false, error: 'Не найдено доступное действие диалога или события' });
    }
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
  shuttingDown = true;
  try { if (browser) await browser.close(); } catch {}
  process.exit(0);
});
 + (robbery?.earnings || 0) +
        '; розыск: ' + !!robbery?.wantedRaised + '; блокировка точки: ' + !!robbery?.storeCooldown,
      robbery };
  });
  await result('phone-criminal-profile', 'Телефон: приложение криминального профиля', async () => {
    await page.keyboard.press('5');
    await page.locator('#phoneHome .phone-app').filter({ hasText: 'Криминал' }).click({ timeout: 5000 });
    const panel = await page.locator('#phoneProfileArea').evaluate(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0);
    const text = await page.locator('#phoneProfileStats').innerText();
    await page.locator('#phoneClose').click();
    return { ok: panel && text.includes('Ограбления') && text.includes('Угоны транспорта') && text.includes('Аресты'),
      detail: 'Панель профиля открыта: ' + panel + '; поля статистики: ' + text.replace(/\\n/g, ' · '),
      panel, stats: text };
  });
  await result('campaign-ending-sequence', 'Финал сюжетной кампании и завершение 30-й миссии', async () => {
    await act('campaign-ending', {});
    const ending = await page.evaluate(() => window.__AH_LAST_CAMPAIGN_ENDING_QA__ || null);
    return { ok: !!ending && ending.started && ending.lines >= 4 && ending.completed &&
        ending.finalMissionRecorded && ending.finaleCleared && !ending.missionAccepted &&
        ending.missionIndex === ending.missionCount,
      detail: 'Финальная сцена: ' + !!ending?.started + '; реплик: ' + (ending?.lines || 0) +
        '; кампания завершена: ' + !!ending?.completed + '; миссия записана: ' + !!ending?.finalMissionRecorded,
      ending };
  });
  await result('emote-system', 'Эмоции и блокировка движения во время анимации', async () => {
    await page.keyboard.press('4');
    await page.locator('#mobileEmotes').dispatchEvent('pointerdown');
    await page.locator('[data-emote="1"]').dispatchEvent('pointerdown');
    await page.waitForTimeout(120);
    const state = await snap();
    await page.keyboard.down('w'); await page.waitForTimeout(300); await page.keyboard.up('w');
    const blocked = await snap();
    await page.waitForTimeout(5000);
    const ended = await snap();
    const movedDuringDance = Math.hypot(blocked.player.x-state.player.x,blocked.player.y-state.player.y);
    return { ok: state.dancing === true && movedDuringDance < 2 && ended.dancing === false,
      detail: 'Эмоция активна: ' + state.dancing + '; смещение при попытке движения: ' + Math.round(movedDuringDance) + '; завершилась по таймеру: ' + !ended.dancing,
      during: state.dancing, movedDuringDance, after: ended.dancing };
  });

  await result('save-reload-persistence', 'Сохранение и восстановление прогресса после перезагрузки', async () => {
    await act('grant', { coins: 4321, hp: 100, armor: 0 });
    const before = await snap();
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#menuScreen.active', { timeout: 30000 });
    await page.locator('#playBtn').click();
    await page.waitForTimeout(1300);
    for (let gameWait=0; gameWait<60; gameWait++) {
      const state = await readGameSnapshot().catch(() => null);
      if (state?.screen === 'game' && state.gameInProgress) break;
      await page.waitForTimeout(100);
    }
    for (let sceneStep = 0; sceneStep < 60; sceneStep++) {
      const scene = page.locator('#campaignSceneOverlay');
      const visible = await scene.count() && await scene.evaluate(el => getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().width > 0).catch(() => false);
      if (!visible) break;
      await page.locator('#campaignSceneNext').click({ timeout: 1500 }).catch(() => {});
      await page.waitForTimeout(90);
    }
    const after = await snap();
    return { ok: after.save.coins === before.save.coins && after.campaignActive,
      detail: 'Баланс до перезапуска: ' + before.save.coins + '; после: ' + after.save.coins +
        '; кампания восстановлена: ' + after.campaignActive,
      before: before.save, after: after.save, campaignActive: after.campaignActive };
  });
  await result('mobile-touch-input', 'Мобильное управление: касание кнопки атаки', async () => {
    await act('teleport', { x: 7800, y: 7800, dir: 0 });
    await act('grant', { pistol: true, ammo: 20, hp: 100, armor: 0 });
    await act('spawn-enemy', { x: 7875, y: 7800, hp: 100 });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.keyboard.press('2');
    const attack = page.locator('#mobileAttack');
    await attack.waitFor({ state: 'visible', timeout: 5000 });
    await attack.evaluate(el => {
      el.dispatchEvent(new PointerEvent('pointerdown', { bubbles:true, pointerId:71, pointerType:'touch', isPrimary:true }));
    });
    await page.waitForTimeout(320);
    await attack.evaluate(el => {
      el.dispatchEvent(new PointerEvent('pointerup', { bubbles:true, pointerId:71, pointerType:'touch', isPrimary:true }));
    });
    const state = await snap();
    await page.setViewportSize({ width: 1280, height: 800 });
    return { ok: state.inventory.ammo < 20,
      detail: 'Патроны после имитации касания: ' + state.inventory.ammo +
        '; ширина мобильного экрана: 390px. Событие pointerType=touch сгенерировано браузерным тестом.',
      inventory: state.inventory, viewport: { width:390, height:844 } };
  });
  await result('long-session-soak', 'Длительная стабильность браузерной сессии', async () => {
    const initialErrors = runtimeErrorCount;
    const samples = [];
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(2000);
      samples.push(await page.evaluate(() => ({
        fps: window.__AH_TEST_BRIDGE__ ? window.__AH_TEST_BRIDGE__().fps : 0,
        heap: performance.memory ? performance.memory.usedJSHeapSize : null
      })));
      if (page.isClosed()) throw new Error('Браузерная страница закрылась во время soak-теста');
    }
    const freshErrors = runtimeErrorCount - initialErrors;
    const heaps = samples.map(x=>x.heap).filter(Number.isFinite);
    const heapGrowth = heaps.length > 1 ? heaps[heaps.length-1]-heaps[0] : null;
    return { ok: freshErrors === 0,
      detail: 'Длительность: 24 сек.; ошибок: ' + freshErrors + '; FPS min/avg: ' +
        Math.min(...samples.map(x=>x.fps||0)) + '/' +
        Math.round(samples.reduce((sum,x)=>sum+(x.fps||0),0)/samples.length) +
        '; изменение heap: ' + (heapGrowth==null?'н/д':Math.round(heapGrowth/1024/1024*10)/10+' МБ'),
      durationMs:24000, samples, freshErrors, heapGrowthBytes:heapGrowth };
  });

  await result('player-damage', 'Получение урона и изменение здоровья', async () => {
    const before = await snap();
    await act('damage', { amount: 20 });
    const after = await snap();
    return { ok: after.player.hp === Math.max(0, before.player.hp - 20),
      detail: 'Здоровье: ' + before.player.hp + ' → ' + after.player.hp, before: before.player, after: after.player };
  });
  await result('death-state', 'Состояние смерти персонажа', async () => {
    await act('damage', { amount: 500 });
    await page.waitForTimeout(350);
    const state = await snap();
    return { ok: state.player.hp === 0,
      detail: 'HP после смертельного урона: ' + state.player.hp + '. Проверено состояние смерти; сценарий возрождения отдельно.',
      player: state.player, screen: state.screen };
  });
  await act('clear-fixtures', {}).catch(() => {});
}

async function runStructuredQa() {
  if (agentState.running) return;
  agentState.running = true;
  agentState.stopRequested = false;
  agentState.mode = 'structured-qa';
  agentState.startedAt = new Date().toISOString();
  agentState.finishedAt = null;
  agentState.scenario = 'Проверка состояния игры: запуск, движение, трафик, FPS и ошибки';
  agentState.currentStep = 'Подготовка';
  agentState.stepIndex = 0;
  agentState.totalSteps = 80;
  agentState.results = [];
  agentState.error = null;
  agentState.lastReport = null;
  agentState.lastScreenshot = null;
  agentState.reportDelivery = null;
  agentState.errorBaseline = runtimeErrorCount;
  const checks = [];
  const add = (id, title, status, detail, evidence) => {
    checks.push({ id, title, status, detail, evidence: evidence || null, time: new Date().toISOString() });
  };
  try {
    let snap = await readGameSnapshot();
    if (!snap) throw new Error('Игровая диагностика не подключена: bridge отсутствует');
    const adapterInspection = gameAdapter ? await gameAdapter.inspect() : null;
    if (adapterInspection) {
      add('adapter-compatibility', 'Совместимость универсального адаптера', adapterInspection.compatible ? 'pass' : 'fail',
        'Режим: ' + adapterInspection.compatibility + '; протокол: ' + adapterInspection.protocol.id + ' v' + adapterInspection.protocol.supportedVersion +
        '; контракт игры: ' + (adapterInspection.gameContract?.id || 'legacy bridge'), adapterInspection);
      add('adapter-capability-discovery', 'Автоматическое обнаружение возможностей игры', adapterInspection.capabilities.length > 0 ? 'pass' : 'warning',
        'Обнаружено возможностей: ' + adapterInspection.capabilities.length + '; видимых элементов управления: ' + adapterInspection.controls.length +
        '; canvas: ' + adapterInspection.canvases.length + '; зарегистрированных тестов: ' + adapterInspection.declaredTests, {
          capabilities: adapterInspection.capabilities, controls: adapterInspection.controls, canvases: adapterInspection.canvases,
          invalidTests: adapterInspection.invalidTests
        });
    }
    if (!snap.gameInProgress || snap.screen !== 'game') {
      agentState.currentStep = 'Запуск одиночной игры';
      await page.locator('#playBtn').click();
      await page.waitForTimeout(1800);
      snap = await readGameSnapshot();
    }
    agentState.stepIndex = 1;
    add('game-start', 'Запуск игры', snap && snap.screen === 'game' && snap.gameInProgress ? 'pass' : 'fail',
      'Экран: ' + (snap?.screen || 'неизвестен') + '; игра активна: ' + !!snap?.gameInProgress, snap);
    agentState.stepIndex = 2;
    agentState.currentStep = 'Визуальная проверка игрового экрана';
    const visualAudit = await page.locator('#game').evaluate(canvas => {
      const rect = canvas.getBoundingClientRect();
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx || !canvas.width || !canvas.height) return { width: canvas.width, height: canvas.height, visible: rect.width > 0 && rect.height > 0, painted: false, uniqueColors: 0 };
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const colors = new Set(); let nonTransparent = 0;
      const pixels = canvas.width * canvas.height, stride = Math.max(1, Math.floor(pixels / 3500));
      for (let p = 0; p < pixels; p += stride) {
        const i = p * 4; if (data[i + 3] > 8) nonTransparent++;
        if (colors.size < 80) colors.add(data[i] + ',' + data[i + 1] + ',' + data[i + 2]);
      }
      return { width: canvas.width, height: canvas.height, visible: rect.width > 0 && rect.height > 0,
        painted: nonTransparent > 20 && colors.size > 3, uniqueColors: colors.size,
        sampledPixels: Math.ceil(pixels / stride), nonTransparentSamples: nonTransparent };
    }).catch(error => ({ painted: false, error: error.message }));
    add('visual-canvas', 'Отрисовка игрового мира', visualAudit.painted ? 'pass' : 'fail',
      'Canvas: ' + visualAudit.width + '×' + visualAudit.height + '; видим: ' + !!visualAudit.visible +
      '; разнообразие цветов: ' + (visualAudit.uniqueColors || 0) + '; пиксели отрисованы: ' + !!visualAudit.painted, visualAudit);
    const layoutAudit = await page.evaluate(() => ({
      viewport: { width: innerWidth, height: innerHeight },
      document: { width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight },
      horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 3,
      canvasCount: document.querySelectorAll('canvas').length,
      gameVisible: !!document.querySelector('#game') && document.querySelector('#game').getBoundingClientRect().width > 0 &&
        document.querySelector('#game').getBoundingClientRect().height > 0
    }));
    add('visual-layout', 'Границы интерфейса и игрового экрана',
      !layoutAudit.horizontalOverflow && layoutAudit.gameVisible ? 'pass' : 'warning',
      'Горизонтальное переполнение: ' + !!layoutAudit.horizontalOverflow +
      '; canvas на странице: ' + layoutAudit.canvasCount + '; игровой экран видим: ' + !!layoutAudit.gameVisible, layoutAudit);
    agentState.stepIndex = 3;
    const missionCatalog = Array.isArray(snap.missionCatalog) ? snap.missionCatalog : [];
    const missionNames = missionCatalog.map(m => m.name).filter(Boolean);
    const invalidMissions = missionCatalog.filter(m => !m.name || !m.description);
    const duplicateMissionNames = missionNames.filter((name, index) => missionNames.indexOf(name) !== index);
    const invalidObjectiveTypes = missionCatalog.filter(m => { const expected = expectedCampaignObjectiveType(m); return m.type !== expected || (expected !== 'location' && m.declaredType !== expected); });
    const missionCatalogOk = missionCatalog.length > 0 && invalidMissions.length === 0 && duplicateMissionNames.length === 0 && invalidObjectiveTypes.length === 0;
    add('mission-catalog', 'Каталог сюжетных миссий', missionCatalogOk ? 'pass' : 'fail',
      'Обнаружено миссий: ' + missionCatalog.length + '; без названия/описания: ' + invalidMissions.length +
      '; повторов названий: ' + duplicateMissionNames.length + '; неверных типов целей: ' + invalidObjectiveTypes.length + '. Проверены метаданные и соответствие типа цели тексту каждой миссии.',
      { total: missionCatalog.length, missions: missionCatalog, invalid: invalidMissions, duplicates: duplicateMissionNames, invalidObjectiveTypes });

    agentState.stepIndex = 4;
    const shopCatalog = Array.isArray(snap.shops) ? snap.shops : [];
    const inventoryAudit = snap.inventory || {};
    const saveAudit = snap.save || {};
    const validShops = shopCatalog.filter(shop => shop.id && shop.name && Number.isFinite(shop.x) && Number.isFinite(shop.y));
    const economyOk = shopCatalog.length > 0 && validShops.length === shopCatalog.length &&
      Number.isFinite(saveAudit.coins) && Number.isFinite(saveAudit.level) &&
      typeof inventoryAudit.pistol === 'boolean' && Number.isFinite(inventoryAudit.ammo);
    add('shops-inventory-save-snapshot', 'Магазины, инвентарь и сохранение', economyOk ? 'info' : 'warning',
      'Магазинов в текущем режиме: ' + shopCatalog.length + '; корректных координат: ' + validShops.length +
      '; баланс: ' + (Number.isFinite(saveAudit.coins) ? saveAudit.coins : 'н/д') +
      '; уровень: ' + (Number.isFinite(saveAudit.level) ? saveAudit.level : 'н/д') +
      '. Проверен снимок состояния, но покупка и перезагрузка сохранения не выполнялись.',
      { shops: shopCatalog, inventory: inventoryAudit, save: saveAudit, vehiclesNearby: snap.vehicleObjects || [] });

    agentState.stepIndex = 5;
    agentState.stepIndex = 6;
    const population = snap.counts || {};
    const npcAudit = { civilians:Number(population.civilians)||0, gangs:Number(population.gangs)||0, enemies:Number(population.enemies)||0, trafficPolice:Number(population.trafficPolice)||0, nearby:snap.nearby||{} };
    const npcDataValid = ['civilians','gangs','enemies','trafficPolice'].every(k => Number.isFinite(population[k]));
    add('npc-population','Население города и NPC',npcDataValid?'info':'warning','Горожане: '+npcAudit.civilians+'; банды: '+npcAudit.gangs+'; противники: '+npcAudit.enemies+'; полиция: '+npcAudit.trafficPolice+'. Поведение NPC требует отдельных сценариев.',npcAudit);
    agentState.stepIndex = 7;
    const cityAudit = { buildings:Number(population.buildings)||0, trees:Number(population.trees)||0, bushes:Number(population.bushes)||0, streetProps:Number(snap.city?.streetProps)||0, litter:Number(snap.city?.litter)||0, parkedCars:Number(snap.city?.parkedCars)||0, vendingMachines:Number(snap.city?.vendingMachines)||0, forestVendingMachines:Number(snap.city?.forestVendingMachines)||0, world:snap.world||null };
    const cityValid = Number.isFinite(population.buildings) && cityAudit.buildings>=450 && Number.isFinite(cityAudit.world?.width) && Number.isFinite(cityAudit.world?.height);
    add('city-content','Наполнение и границы города',cityValid?'pass':'fail','Здания: '+cityAudit.buildings+'; деревья: '+cityAudit.trees+'; кусты: '+cityAudit.bushes+'; уличные объекты: '+cityAudit.streetProps+'; мусор: '+cityAudit.litter+'; припаркованные машины: '+cityAudit.parkedCars,cityAudit);
    add('forest-vending-placement','Автоматы не размещаются в лесу',cityAudit.vendingMachines>0&&cityAudit.forestVendingMachines===0?'pass':'fail','Всего автоматов: '+cityAudit.vendingMachines+'; в лесу: '+cityAudit.forestVendingMachines,cityAudit);
    await page.evaluate(() => window.__AH_TEST_ACTION__('audit-city-geometry', {}));
    const geometryAudit = await page.evaluate(() => window.__AH_LAST_CITY_GEOMETRY_QA__ || null);
    const geometryValid = !!geometryAudit && geometryAudit.overlaps===0 && geometryAudit.roadIntersections===0 && geometryAudit.forestIntersections===0;
    add('city-geometry','Здания не перекрывают друг друга, дороги и лес',geometryValid?'pass':'fail',
      'Пересечения зданий: '+(geometryAudit?.overlaps??'н/д')+'; на дорогах: '+(geometryAudit?.roadIntersections??'н/д')+'; в лесу: '+(geometryAudit?.forestIntersections??'н/д')+'; координаты: '+(geometryAudit?.roadBuildings||[]).map(b=>Math.round(b.x)+','+Math.round(b.y)+' '+Math.round(b.w)+'x'+Math.round(b.h)+' '+b.type).join(' | '),geometryAudit);
    await page.evaluate(() => window.__AH_TEST_ACTION__('parked-car-theft', {}));
    const theftAudit = await page.evaluate(() => window.__AH_LAST_PARKED_THEFT_QA__ || null);
    const theftValid = !!theftAudit && theftAudit.removed && theftAudit.markedStolen && theftAudit.mounted==='car' && !theftAudit.staleVisible;
    add('parked-car-theft','Угон припаркованной машины убирает её с улицы',theftValid?'pass':'fail',
      'Удалена из списка: '+!!theftAudit?.removed+'; отмечена угнанной: '+!!theftAudit?.markedStolen+'; осталась видимой в старом чанке: '+!!theftAudit?.staleVisible,theftAudit);
    await page.evaluate(() => window.__AH_TEST_ACTION__('forest-traffic-retention', {}));
    const forestTrafficAudit = await page.evaluate(() => window.__AH_LAST_FOREST_TRAFFIC_QA__ || null);
    add('forest-traffic-retention','Трафик города не исчезает при посещении леса',forestTrafficAudit?.retained?'pass':'fail',
      'Машина из города сохранилась при переходе в лес: '+!!forestTrafficAudit?.retained,forestTrafficAudit);
    agentState.stepIndex = 8;
    const combatAudit = { pistol:!!snap.inventory?.pistol, rifle:!!snap.inventory?.hasRifle, ammo:Number(snap.inventory?.ammo)||0, grenades:Number(snap.inventory?.grenades)||0, molotovs:Number(snap.inventory?.molotovs)||0, bulletsInWorld:Number(population.bullets)||0, nearbyEnemies:npcAudit.nearby.enemies||[], nearbyGangs:npcAudit.nearby.gangs||[] };
    const combatDataValid = typeof snap.inventory?.pistol === 'boolean' && typeof snap.inventory?.hasRifle === 'boolean' && Number.isFinite(snap.inventory?.ammo) && Number.isFinite(snap.inventory?.grenades) && Number.isFinite(snap.inventory?.molotovs);
    add('combat-readiness','Оружие, боеприпасы и боевые объекты',combatDataValid?'info':'warning','Пистолет: '+combatAudit.pistol+'; винтовка: '+combatAudit.rifle+'; патроны: '+combatAudit.ammo+'; гранаты: '+combatAudit.grenades+'; Молотовы: '+combatAudit.molotovs+'. Проверен снимок; нанесение урона не запускалось.',combatAudit);
    agentState.stepIndex = 9;
    const vehicleAudit = { mounted:snap.player?.mounted||null, inventory:{bike:snap.inventory?.bike||0,car:snap.inventory?.car||0,bicycle:snap.inventory?.bicycle||0}, nearbyVehicles:snap.vehicleObjects||[], traffic:Number(population.traffic)||0, movingTraffic:Number(population.movingTraffic)||0 };
    add('vehicle-readiness','Транспорт и дорожный трафик',Array.isArray(snap.vehicleObjects)&&Number.isFinite(population.traffic)?'info':'warning','Транспорт рядом: '+vehicleAudit.nearbyVehicles.length+'; машин на дороге: '+vehicleAudit.traffic+'; движутся: '+vehicleAudit.movingTraffic+'; игрок в транспорте: '+!!vehicleAudit.mounted+'. Угон и гараж требуют отдельного маршрута.',vehicleAudit);
    agentState.stepIndex = 10;
    const wantedAudit = snap.wanted || {};
    const wantedValid = Number.isFinite(wantedAudit.level) && Number.isFinite(wantedAudit.arrestProgress);
    add('wanted-system','Розыск и задержание',wantedValid?'info':'warning','Уровень розыска: '+(wantedAudit.level??'н/д')+'; прогресс задержания: '+(wantedAudit.arrestProgress??'н/д')+'. Проверены значения состояния, не полное задержание.',wantedAudit);
    agentState.stepIndex = 11;
    const campaignAudit = { active:!!snap.campaignActive, current:snap.mission||null, index:snap.campaign?.missionIndex, total:snap.campaign?.missionCount, sceneActive:!!snap.campaignSceneActive, dialogueLinesRemaining:snap.campaignSceneLinesRemaining||0 };
    add('campaign-runtime','Текущее состояние сюжетной кампании',snap.campaign&&Number.isFinite(snap.campaign.missionCount)?'info':'warning','Кампания активна: '+campaignAudit.active+'; миссия: '+(campaignAudit.current?.name||'не начата')+'; индекс: '+campaignAudit.index+'/'+campaignAudit.total+'; сюжетная сцена: '+campaignAudit.sceneActive+'. Проверено текущее состояние, не полное прохождение.',campaignAudit);
    agentState.stepIndex = 12;
    const mobileAudit = await page.evaluate(() => { const selectors=['#mobileActions','#mobileAttack','#mobileVehicle','#weaponWheelToggle','#miniMapToggle','#pauseBtn']; const found=selectors.map(selector=>({selector,exists:!!document.querySelector(selector)})); return {found,present:found.filter(x=>x.exists).length,total:selectors.length,touchViewport:matchMedia('(pointer:coarse)').matches||innerWidth<=800}; });
    add('mobile-controls','Наличие мобильных элементов управления',mobileAudit.present>=4?'pass':'warning','Найдено элементов: '+mobileAudit.present+'/'+mobileAudit.total+'; мобильный viewport: '+mobileAudit.touchViewport+'. Реальные касания проверяются на телефоне.',mobileAudit);
    agentState.stepIndex = 13;
    const shopUiAudit = await page.evaluate(() => ({shopScreen:!!document.querySelector('#shopScreen'),shopList:!!document.querySelector('#shopList'),fieldShop:!!document.querySelector('#fieldShopOverlay'),fieldShopList:!!document.querySelector('#fieldShopList'),closeButton:!!document.querySelector('#fieldShopClose')}));
    add('shop-ui','Интерфейс магазинов',Object.values(shopUiAudit).filter(Boolean).length>=3?'pass':'warning','Найдено элементов магазина: '+Object.values(shopUiAudit).filter(Boolean).length+'/5. Покупки не выполнялись, чтобы не менять тестовое сохранение.',shopUiAudit);

    agentState.stepIndex = 14;
    const worldAudit = {
      weather: snap.weather || null, dayHour: snap.dayHour,
      nearby: snap.nearby || null, counts: snap.counts || null,
      world: snap.world || null, visibleUi: snap.visibleUi || []
    };
    const worldOk = !!worldAudit.weather && Number.isFinite(worldAudit.dayHour) &&
      worldAudit.dayHour >= 0 && worldAudit.dayHour <= 24 &&
      Number.isFinite(worldAudit.world?.width) && worldAudit.world.width > 0 &&
      Array.isArray(worldAudit.visibleUi);
    add('world-and-ui-snapshot', 'Мир, погода, NPC и элементы интерфейса', worldOk ? 'info' : 'warning',
      'Погода: ' + (worldAudit.weather || 'н/д') + '; время суток: ' + (Number.isFinite(worldAudit.dayHour) ? worldAudit.dayHour : 'н/д') +
      '; видимых кнопок: ' + worldAudit.visibleUi.length + '. Это снимок состояния, не полная проверка поведения NPC/погоды/UI.',
      worldAudit);
    agentState.stepIndex = 15;
    agentState.currentStep = 'Проверка слотов инвентаря, телефона, карты и паузы';
    const hudControls = { slots: [], phoneOpened: false, phoneClosed: false, mapOpened: false, mapClosed: false, pauseOpened: false, resumed: false, error: null };
    try {
      for (const slot of [{key:'4',expected:3},{key:'1',expected:0},{key:'5',expected:4}]) {
        await page.keyboard.press(slot.key);
        await agentWait(100);
        const state = await readGameSnapshot();
        hudControls.slots.push({ key: slot.key, expected: slot.expected, actual: state?.inventory?.selected, ok: state?.inventory?.selected === slot.expected });
      }
      hudControls.phoneOpened = !!(await readGameSnapshot())?.phoneOpen;
      await page.keyboard.press('Escape');
      await agentWait(100);
      hudControls.phoneClosed = !(await readGameSnapshot())?.phoneOpen;
      await page.locator('#miniMapToggle').evaluate(el => el.click());
      await agentWait(120);
      hudControls.mapOpened = !!(await readGameSnapshot())?.mapOpen;
      await page.locator('#closeFullMap').evaluate(el => el.click());
      await agentWait(100);
      hudControls.mapClosed = !(await readGameSnapshot())?.mapOpen;
      await page.locator('#pauseBtn').evaluate(el => el.click());
      await agentWait(100);
      hudControls.pauseOpened = (await readGameSnapshot())?.screen === 'pause';
      await page.locator('#resumeBtn').evaluate(el => el.click());
      await agentWait(120);
      hudControls.resumed = (await readGameSnapshot())?.screen === 'game';
      await page.keyboard.press('1');
    } catch (controlError) {
      hudControls.error = controlError.message;
    }
    const hudControlsOk = hudControls.slots.length === 3 && hudControls.slots.every(x => x.ok) &&
      hudControls.phoneOpened && hudControls.phoneClosed && hudControls.mapOpened && hudControls.mapClosed &&
      hudControls.pauseOpened && hudControls.resumed && !hudControls.error;
    add('hud-controls', 'Управление HUD и основными окнами', hudControlsOk ? 'pass' : 'fail',
      'Слоты: ' + hudControls.slots.filter(x => x.ok).length + '/3; телефон открыть/закрыть: ' +
      hudControls.phoneOpened + '/' + hudControls.phoneClosed + '; карта открыть/закрыть: ' +
      hudControls.mapOpened + '/' + hudControls.mapClosed + '; пауза/возврат: ' +
      hudControls.pauseOpened + '/' + hudControls.resumed + (hudControls.error ? '; ошибка: ' + hudControls.error : ''),
      hudControls);

    if (!snap || snap.screen !== 'game') throw new Error('Не удалось перейти в игровой экран');
    agentState.currentStep = 'Проверка координат игрока';
    agentState.stepIndex = 16;
    const validCoords = Number.isFinite(snap.player?.x) && Number.isFinite(snap.player?.y) &&
      snap.player.x >= 0 && snap.player.y >= 0 && snap.player.x <= snap.world.width && snap.player.y <= snap.world.height;
    add('player-coordinates', 'Координаты игрока', validCoords ? 'pass' : 'fail',
      'Игрок: ' + snap.player?.x + ', ' + snap.player?.y + '; мир: ' + snap.world?.width + '×' + snap.world?.height, snap.player);
    agentState.currentStep = 'Закрытие вступительного диалога';
    // Campaign scenes intentionally lock movement. Advance visible dialogue before judging controls.
    for (let sceneStep = 0; sceneStep < 60; sceneStep++) {
      const sceneVisible = await page.locator('#campaignSceneOverlay').evaluate(el => {
        if (!el) return false;
        const style = getComputedStyle(el);
        return style.display !== 'none' && style.visibility !== 'hidden' && el.getBoundingClientRect().width > 0;
      }).catch(() => false);
      if (!sceneVisible) break;
      const next = page.locator('#campaignSceneNext');
      if (!(await next.count())) break;
      await next.click({ timeout: 1500 }).catch(() => {});
      await agentWait(140);
    }
    snap = await readGameSnapshot();
    agentState.currentStep = 'Проверка движения персонажа';
    agentState.stepIndex = 17;
    const beforeMove = snap.player;
    let inputDuringMove = await readGameSnapshot();
    let afterMove = inputDuringMove;
    if (!inputDuringMove?.movementBlockReason) {
      await page.evaluate(() => { if (document.activeElement && typeof document.activeElement.blur === 'function') document.activeElement.blur(); });
      await page.keyboard.down('w');
      pressedKeys.add('w');
      await agentWait(120);
      inputDuringMove = await readGameSnapshot();
      await agentWait(900);
      await page.keyboard.up('w').catch(() => {});
      pressedKeys.delete('w');
      await agentWait(350);
      afterMove = await readGameSnapshot();
    }
    const moved = distance2D(beforeMove, afterMove?.player);
    add('player-movement', 'Движение персонажа', moved > 8 ? 'pass' : 'warning',
      (inputDuringMove?.movementBlockReason ? 'Движение временно заблокировано: ' + inputDuringMove.movementBlockReason : 'Смещение после W за 0,9 с: ' + moved.toFixed(1) + ' игровых единиц; клавиша принята: ' + !!inputDuringMove?.input?.w + '; фокус чата: ' + !!inputDuringMove?.input?.chatFocused + '; колесо оружия: ' + !!inputDuringMove?.input?.weaponWheelOpen),
      { before: beforeMove, after: afterMove?.player, distance: moved, inputDuringMove: inputDuringMove?.input || null, focusBeforeInput: snap.input || null });
    agentState.currentStep = 'Проверка движения трафика';
    agentState.stepIndex = 18;
    const trafficBefore = afterMove?.traffic || [];
    await agentWait(2600);
    const afterTraffic = await readGameSnapshot();
    const trafficAfter = afterTraffic?.traffic || [];
    let movedCars = 0, maxTrafficDelta = 0, comparedCars = 0;
    const afterById = new Map(trafficAfter.filter(c => Number.isFinite(c.id)).map(c => [c.id, c]));
    for (const car of trafficBefore) {
      const candidate = Number.isFinite(car.id) ? afterById.get(car.id) : null;
      if (!candidate) continue;
      comparedCars++;
      const d = distance2D(car, candidate);
      if (d > 3) { movedCars++; maxTrafficDelta = Math.max(maxTrafficDelta, d); }
    }
    const trafficStatus = trafficBefore.length === 0 ? 'warning' : movedCars > 0 ? 'pass' : 'warning';
    add('traffic-motion', 'Движение трафика', trafficStatus,
      trafficBefore.length === 0 ? 'До проверки рядом не было машин; проверка движения отложена' :
      movedCars + ' машин изменили позицию; максимальное смещение: ' + maxTrafficDelta.toFixed(1),
      { beforeCount: trafficBefore.length, afterCount: trafficAfter.length, comparedCars, movedCars, beforeTick: afterMove?.trafficDiagnostics || null, afterTick: afterTraffic?.trafficDiagnostics || null, before: trafficBefore.slice(0, 8), after: trafficAfter.slice(0, 8) });
    agentState.currentStep = 'Проверка производительности';
    agentState.stepIndex = 19;
    const fps = Number(afterTraffic?.fps || 0);
    const avgFrameMs = Number(afterTraffic?.frameMs || 0);
    add('frame-rate', 'Производительность', fps >= 30 && avgFrameMs <= 33.3 ? 'pass' : 'warning',
      'FPS: ' + (fps || 'н/д') + '; средний кадр за интервал: ' + (avgFrameMs || 'н/д') + ' мс; последний кадр: ' + (afterTraffic?.lastFrameMs || 'н/д') + ' мс',
      { fps, avgFrameMs, lastFrameMs: afterTraffic?.lastFrameMs || 0 });
    agentState.currentStep = 'Проверка целей всех сюжетных миссий';
    agentState.stepIndex = 21;
    await runCampaignObjectiveTests(add, agentState);
    agentState.currentStep = 'Секретная история Йети и обе концовки';
    agentState.stepIndex = 51;
    await runYetiStoryScenario(add, agentState);
    agentState.currentStep = 'Полноценные игровые сценарии: магазины, бой, транспорт, полиция, погода, сохранения и мобильное управление';
    agentState.stepIndex = 22;
    await runGameplayScenarioTests(add, agentState);
    agentState.currentStep = 'Автоматические тесты, объявленные игровыми механиками';
    const declaredTestRun = gameAdapter ? await gameAdapter.runDeclaredTests() : { compatibility: 'unavailable', declared: 0, results: [] };
    for (const testResult of declaredTestRun.results) {
      add('contract-test-' + testResult.id, testResult.title, testResult.status,
        testResult.detail, { feature: testResult.feature, assertions: testResult.assertions || [] });
    }
    agentState.currentStep = 'Проверка ошибок браузера';
    agentState.stepIndex = 80 + declaredTestRun.declared;
    const freshErrorCount = Math.max(0, runtimeErrorCount - agentState.errorBaseline);
    const freshErrors = runtimeErrors.slice(0, Math.min(runtimeErrors.length, freshErrorCount));
    add('runtime-errors', 'Ошибки браузера', freshErrors.length === 0 ? 'pass' : 'fail',
      'Новых ошибок браузера за тест: ' + freshErrors.length,
      freshErrors.slice(0, 8));
    agentState.lastScreenshot = await page.screenshot({ type: 'jpeg', quality: 68 });
    const failures = checks.filter(c => c.status === 'fail').length;
    const warnings = checks.filter(c => c.status === 'warning').length;
    const report = {
      schemaVersion: 3,
      adapter: {
        protocol: CONTRACT_ID, protocolVersion: PROTOCOL_VERSION,
        compatibility: adapterInspection?.compatibility || 'unavailable',
        compatible: !!adapterInspection?.compatible,
        gameContract: adapterInspection?.gameContract || null,
        capabilities: adapterInspection?.capabilities || [],
        declaredTests: declaredTestRun.declared,
        executedTests: declaredTestRun.results.length,
        dynamicTestResults: declaredTestRun.results
      },
      project: 'American Hood',
      generatedAt: new Date().toISOString(),
      scenario: agentState.scenario,
      summary: { total: checks.length, passed: checks.filter(c => c.status === 'pass').length, failed: failures, warnings, snapshotOnly: 0, informational: checks.filter(c => c.status === 'info').length, manualRequired: checks.filter(c => c.status === 'manual-required').length },
      verdict: failures ? 'issues-found' : (warnings || checks.some(c => c.status === 'manual-required')) ? 'partial-coverage' : 'passed',
      checks,
      coverage: {
        campaign: { discovered: missionCatalog.length, metadataValidated: missionCatalogOk ? missionCatalog.length : missionCatalog.length - invalidMissions.length, executed: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'pass').length, fixtureAssisted: true, manualRequired: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'manual-required').map(c => c.title), objectiveTypes: Array.from(new Set(missionCatalog.map(m => m.type || 'location'))) },
        systems: [
          { id: 'advanced-wanted-system', status: 'automated-scenario', reason: 'Пять уровней розыска, идентификация, маска, поиск места преступления, блокпосты, перехват и арест' },
          { id: 'single-player-campaign-ending', status: 'automated-scenario', reason: 'Финальная сцена, завершение 30-й миссии, фиксация прохождения и переход в свободный режим' },
          { id: 'smart-vehicle-theft', status: 'automated-scenario', reason: 'Угон, тревога, свидетели, транспортные типы, движение и сохранение в гараже' },
          { id: 'living-npc-reactions', status: 'automated-scenario', reason: 'Реакция гражданских на нападение и ограбление, паника, банды и городские события' },
          { id: 'useful-smartphone', status: 'automated-scenario', reason: 'GPS, контакты, сканер защиты транспорта, мини-игры и криминальный профиль' },
          { id: 'movement', status: 'automated-smoke-test' },
          { id: 'traffic-motion', status: 'automated-smoke-test' },
          { id: 'canvas-rendering', status: 'automated-check' },
          { id: 'interface-layout', status: 'automated-check' },
          { id: 'hud-controls', status: 'automated-check' },
          { id: 'shops-interface', status: 'automated-check' },
          { id: 'shops-purchases', status: 'automated-scenario', reason: 'Покупки аптечки, пистолета, патронов и брони выполняются в изолированном тестовом сохранении' },
          { id: 'combat-inventory', status: 'automated-scenario', reason: 'Пистолет, патроны, ближний бой, гранаты и Молотов проверяются действиями в браузере' },
          { id: 'combat-damage-and-death', status: 'automated-scenario', reason: 'Проверяются получение урона, экран смерти и возрождение в больнице' },
          { id: 'npc-population', status: 'automated-scenario', reason: 'Проверяются реакция гражданских на удар и агрессия бойца банды' },
          { id: 'police-pursuit-and-arrest', status: 'automated-scenario', reason: 'Проверяются преследование, сближение полиции, задержание, штраф и доставка в участок' },
          { id: 'vehicle-availability', status: 'automated-scenario', reason: 'Создаётся тестовая припаркованная машина, затем выполняются угон, движение и гараж' },
          { id: 'vehicle-theft-driving-garage', status: 'automated-scenario' },
          { id: 'save-state-integrity', status: 'automated-scenario', reason: 'Проверяется реальная перезагрузка страницы и восстановление баланса из сохранения' },
          { id: 'save-reload-persistence', status: 'automated-scenario' },
          { id: 'weather-events', status: 'automated-scenario-partial', reason: 'Проверяется переключение погодных состояний; естественные случайные события требуют длительного прогона' },
          { id: 'mobile-controls-presence', status: 'automated-check' },
          { id: 'mobile-touch-behavior', status: 'automated-simulated-touch', reason: 'Проверяется обработчик pointerType=touch в мобильном viewport; физический Android экран остаётся отдельной ручной проверкой' },
          { id: 'campaign-objective-conditions', status: 'fixture-assisted', missionCount: missionCatalog.length, tested: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'pass').length, manualRequired: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'manual-required').length },
          { id: 'all-campaign-missions-objective-and-setpiece-logic', status: 'fixture-assisted', missionCount: missionCatalog.length, completed: checks.filter(c => /^campaign-mission-/.test(c.id) && c.status === 'pass').length, note: 'Все штатные objective/setpiece обработчики проверяются с изолированными тестовыми данными; это не заменяет ручную оценку сюжетного темпа и художественной подачи.' },
          { id: 'long-session-memory', status: 'automated-soak-24s', reason: '24-секундная браузерная сессия; heap измеряется, если Chromium предоставляет performance.memory' },
          { id: 'furniture-search', status: 'automated-scenario' },
          { id: 'fishing-minigame', status: 'automated-scenario' },
          { id: 'wall-construction', status: 'automated-scenario' },
          { id: 'throwable-weapons', status: 'automated-scenario' },
          { id: 'phone-apps', status: 'automated-scenario' },
          { id: 'phone-criminal-profile', status: 'automated-scenario' },
          { id: 'criminal-profile-and-store-robbery', status: 'automated-scenario' },
          { id: 'fixed-city-landmarks', status: 'automated-check' },
          { id: 'emote-system', status: 'automated-scenario' },
          { id: 'yeti-side-story', status: 'fixture-assisted-both-endings' },
          { id: 'death-state', status: 'automated-scenario', reason: 'Проверяются HP=0, экран смерти, кнопка и фактическое возрождение в больнице' }
        ]
      },
      visualAudit: { canvas: visualAudit, layout: layoutAudit },
      screenshots: agentState.lastScreenshot ? [{ type: 'final-state', url: '/api/agent/screenshot.jpg' }] : [],
      screenshotUrl: '/api/agent/screenshot.jpg',
      gameBuild: GAME_SHA256.slice(0, 12),
      browserErrors: freshErrors.slice(0, 12),
      finalSnapshot: await readGameSnapshot().catch(() => afterTraffic || snap),
      note: 'Бесплатный Playwright QA без внешнего ИИ API. pass означает, что сценарий действительно выполнен; info означает дополнительный снимок состояния и не засчитывается как отдельный пройденный сценарий. Fixture-assisted сценарии используют отдельный тестовый профиль и подготовленные тестовые объекты. Визуальная проверка canvas не оценивает художественное качество сцены. FPS — диагностический показатель и зависит от оборудования.'
    };
    agentState.lastReport = report;
    agentState.results = checks.map(c => ({ time: c.time, step: c.title, ok: c.status === 'pass', detail: c.detail, status: c.status }));
    agentState.currentStep = 'Проверка завершена: ' + report.verdict;
  } catch (error) {
    agentState.error = error.message;
    agentState.currentStep = 'Ошибка структурного теста';
    agentState.lastReport = { schemaVersion: 1, project: 'American Hood', generatedAt: new Date().toISOString(), verdict: 'test-error', error: error.message, checks };
    agentState.results.unshift({ time: new Date().toISOString(), step: 'Сбой теста', ok: false, detail: error.message, status: 'fail' });
  } finally {
    for (const pressed of pressedKeys) await page.keyboard.up(pressed).catch(() => {});
    pressedKeys.clear();
    agentState.finishedAt = new Date().toISOString();
    if (agentState.lastReport) {
      try {
        agentState.reportDelivery = await uploadQaReport({
          report: agentState.lastReport,
          screenshot: agentState.lastScreenshot
        });
      } catch (deliveryError) {
        agentState.reportDelivery = { configured: true, uploaded: false, message: deliveryError.message };
      }
    }
    agentState.running = false;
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
  browser.on('disconnected', () => {
    if (!shuttingDown && !browserRecoveryPromise) void recoverBrowser('Chromium disconnected');
  });
  context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: 1,
    httpCredentials: { username: USER, password: PASSWORD }
  });
  page = await context.newPage();
  gameAdapter = new GameAdapter(page);
  page.on('crash', () => { if (!shuttingDown && !browserRecoveryPromise) void recoverBrowser('Game page crashed'); });
  page.on('close', () => { if (!shuttingDown && !browserRecoveryPromise) void recoverBrowser('Game page closed unexpectedly'); });
  page.on('pageerror', error => {
    runtimeErrorCount++;
    runtimeErrors.unshift({ time: new Date().toISOString(), message: error.stack || error.message });
    if (runtimeErrors.length > 30) runtimeErrors.length = 30;
  });
  page.on('console', message => {
    if (message.type() === 'error') {
      runtimeErrorCount++;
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
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS'
    };
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({ status: 200, headers: corsHeaders, contentType: 'application/json', body: JSON.stringify(payload) });
  });

  await page.addInitScript(() => {
    window.__AH_LIVE_TEST_ENABLED__ = true;
    localStorage.setItem('forestRobberToken', 'american-hood-isolated-live-test-token');
  });
  await page.goto('http://127.0.0.1:' + PORT + '/game', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#menuScreen.active', { timeout: 30000 });
  bootedAt = new Date().toISOString();
  await gameAdapter.inspect().catch(error => { bootError = 'Adapter inspection: ' + error.message; });
  bootError = null;
  logAction('Browser launched', true, 'American Hood menu loaded');
}

async function recoverBrowser(reason) {
  if (shuttingDown) return false;
  if (browserRecoveryPromise) return browserRecoveryPromise;
  browserRecoveryPromise = (async () => {
    bootError = 'Browser recovery: ' + reason;
    for (const pressed of pressedKeys) { try { if (page && !page.isClosed()) await page.keyboard.up(pressed); } catch {} }
    pressedKeys.clear();
    try { if (browser) await browser.close(); } catch {}
    browser = null; context = null; page = null; gameAdapter = null;
    try {
      await startBrowser();
      bootError = null;
      logAction('Browser recovery', true, reason);
      return true;
    } catch (error) {
      bootError = 'Browser recovery failed: ' + (error.stack || error.message);
      logAction('Browser recovery', false, error.message);
      return false;
    }
  })();
  try { return await browserRecoveryPromise; }
  finally { browserRecoveryPromise = null; }
}

app.get('/healthz', (req, res) => res.json({ ok: true, service: 'american-hood-live-test', qaMode: 'free-playwright', qaSchemaVersion: 3, adapterProtocol: CONTRACT_ID, adapterProtocolVersion: PROTOCOL_VERSION, adapterCompatible: !!gameAdapter?.lastInspection?.compatible, gameBuild: GAME_SHA256.slice(0, 12), gameBytes: GAME_BYTES, reportUploadConfigured: !!process.env.GITHUB_REPORT_TOKEN, viewerAuthConfigured: !!(USER && PASSWORD), recovering: !!browserRecoveryPromise }));

app.post('/api/browser/restart', async (req, res) => {
  if (agentState.running) return res.status(409).json({ ok: false, error: 'Stop the active QA run before restarting the browser' });
  const recovered = await recoverBrowser('Manual restart requested');
  res.status(recovered ? 200 : 503).json({ ok: recovered, ready: !!page && !page.isClosed(), bootError });
});

app.get('/api/adapter', async (req, res) => {
  if (!gameAdapter || !page || page.isClosed()) return res.status(503).json({ ok: false, error: 'Game adapter is not ready' });
  try { res.set('Cache-Control', 'no-store'); res.json({ ok: true, ...(await gameAdapter.inspect()) }); }
  catch (error) { res.status(500).json({ ok: false, error: error.message }); }
});

app.get('/', (req, res) => res.sendFile(VIEWER_PATH));
app.get('/game', (req, res) => res.sendFile(GAME_PATH));


app.get('/api/agent/vision/status', (req, res) => {
  res.json({ configured: false, freeMode: true, message: 'Используется бесплатный Playwright QA без внешнего ИИ API.' });
});
app.post('/api/agent/vision/run', (req, res) => {
  res.status(410).json({ ok: false, freeMode: true, error: 'Платный визуальный API отключён. Используй бесплатную полную проверку QA.' });
});

app.post('/api/agent/qa/run', (req, res) => {
  if (!page || page.isClosed()) return res.status(503).json({ ok: false, error: 'Browser not ready' });
  if (agentState.running) return res.status(409).json({ ok: false, error: 'Agent is already running' });
  runStructuredQa();
  res.json({ ok: true, message: 'Structured QA started' });
});

app.get('/api/agent/report.json', (req, res) => {
  if (!agentState.lastReport) return res.status(404).json({ ok: false, error: 'No QA report yet' });
  res.set('Cache-Control', 'no-store');
  res.json(agentState.lastReport);
});

app.get('/api/agent/status', (req, res) => {
  const { lastScreenshot, controller, ...publicState } = agentState;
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
  if (agentState.controller) agentState.controller.abort();
  for (const pressed of pressedKeys) await page.keyboard.up(pressed).catch(() => {});
  pressedKeys.clear();
  res.json({ ok: true, message: 'Stop requested' });
});

app.get('/api/status', async (req, res) => {
  res.json({
    ready: !!page && !page.isClosed(),
    recovering: !!browserRecoveryPromise,
    bootError,
    bootedAt,
    url: page && !page.isClosed() ? page.url() : null,
    gameActive: page && !page.isClosed() ? await page.locator('#gameContainer').evaluate(el => el.classList.contains('playing')).catch(() => false) : false,
    runtimeErrors: runtimeErrors.slice(0, 12),
    gameBuild: GAME_SHA256.slice(0, 12),
    gameBytes: GAME_BYTES,
    adapter: gameAdapter?.lastInspection ? { compatibility: gameAdapter.lastInspection.compatibility, compatible: gameAdapter.lastInspection.compatible, capabilities: gameAdapter.lastInspection.capabilities.length, declaredTests: gameAdapter.lastInspection.declaredTests } : null,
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
      const frame = await page.screenshot({ type: 'jpeg', quality: 42, scale: 'css' });
      res.write('--ahframe\r\nContent-Type: image/jpeg\r\nContent-Length: ' + frame.length + '\r\n\r\n');
      res.write(frame);
      res.write('\r\n');
    } catch (error) {
      if (!stopped) logAction('Screenshot stream', false, error.message);
      break;
    }
    await new Promise(resolve => setTimeout(resolve, 380));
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
    else if (type === 'nextDialogue') {
      const next = page.locator('#campaignSceneNext');
      if (await next.count() && await next.isVisible()) await next.click();
      else return res.status(409).json({ ok: false, error: 'Сейчас нет открытого сюжетного диалога' });
    }
    else if (type === 'clickDialogue') {
      const selectors = ['#campaignSceneNext', '#streetEventOverlay button', '#campaignSceneOverlay button'];
      let clicked = false;
      for (const selector of selectors) {
        const target = page.locator(selector).filter({ visible: true }).last();
        if (await target.count()) { await target.click(); clicked = true; break; }
      }
      if (!clicked) return res.status(409).json({ ok: false, error: 'Не найдено доступное действие диалога или события' });
    }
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
  shuttingDown = true;
  try { if (browser) await browser.close(); } catch {}
  process.exit(0);
});
