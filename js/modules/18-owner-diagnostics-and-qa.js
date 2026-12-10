  // ============ ЛОКАЛЬНАЯ ДИАГНОСТИКА ВЛАДЕЛЬЦА ============
  // Панель доступна только подтверждённому админ-аккаунту с ником @auqgestt.
  var diagnosticsButton=null, diagnosticsPanel=null, diagnosticsOpen=false;
  var diagnosticsFrames=0, diagnosticsLastSample=0, diagnosticsFps=0, diagnosticsFrameMs=0, diagnosticsFrameMsSum=0, diagnosticsAvgFrameMs=0, diagnosticsUpdateMs=0, diagnosticsDrawMs=0, diagnosticsUpdateSum=0, diagnosticsDrawSum=0, diagnosticsPerfSamples=0;
  var diagnosticsErrors=[];
  function isDiagnosticsOwner(){
    var nick=authUser&&String(authUser.nickname||'').trim().replace(/^@/,'').toLowerCase();
    return !!(authUser&&authUser.isAdmin&&nick==='auqgestt');
  }
  function syncDiagnosticsButton(){
    if(!isDiagnosticsOwner()){
      if(diagnosticsButton&&diagnosticsButton.parentNode)diagnosticsButton.parentNode.removeChild(diagnosticsButton);
      diagnosticsButton=null;closeDiagnosticsPanel();return;
    }
    if(!diagnosticsButton){
      diagnosticsButton=document.createElement('button');diagnosticsButton.type='button';
      diagnosticsButton.id='ahDiagnosticsButton';diagnosticsButton.textContent='🧪';
      diagnosticsButton.title='Диагностика American Hood';
      diagnosticsButton.style.cssText='position:absolute;left:12px;top:12px;z-index:95;width:43px;height:43px;border-radius:12px;border:1px solid #9de7ff;background:#102b38eF;color:#d9f7ff;font-size:21px;box-shadow:0 3px 12px #0009;display:none;touch-action:manipulation';
      diagnosticsButton.addEventListener('click',function(){if(!isDiagnosticsOwner())return;toggleDiagnosticsPanel();});
      gameContainer.appendChild(diagnosticsButton);
    }
    diagnosticsButton.style.display=currentScreen==='game'?'flex':'none';
  }
  function ensureDiagnosticsPanel(){
    if(diagnosticsPanel)return;
    var style=document.createElement('style');style.id='ahDiagnosticsStyles';
    style.textContent='#ahDiagnosticsPanel{position:absolute;left:8px;top:62px;z-index:96;width:min(390px,calc(100vw - 16px));max-height:calc(100dvh - 78px);overflow:auto;display:none;padding:12px;border:1px solid #78cde8;border-radius:13px;background:rgba(5,17,24,.96);color:#e8f7ff;font:12px/1.45 ui-monospace,monospace;box-shadow:0 8px 28px #000c;overscroll-behavior:contain}#ahDiagnosticsPanel.active{display:block}#ahDiagnosticsPanel .diag-head{display:flex;align-items:center;justify-content:space-between;gap:8px;font:bold 14px Arial;color:#9ce8ff;margin-bottom:8px}#ahDiagnosticsPanel button{border:1px solid #5b9eb5;background:#173747;color:#fff;border-radius:7px;padding:6px 9px;font-weight:bold}#ahDiagnosticsPanel .diag-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px}#ahDiagnosticsPanel .diag-cell{background:#ffffff0d;border:1px solid #ffffff18;border-radius:7px;padding:6px;min-width:0;overflow-wrap:anywhere}#ahDiagnosticsPanel .diag-cell b{display:block;color:#a8e8ff;font-size:11px}#ahDiagnosticsPanel .diag-warn{color:#ffb4a8}#ahDiagnosticsPanel .diag-ok{color:#a7f3b0}#ahDiagnosticsPanel .diag-errors{white-space:pre-wrap;overflow-wrap:anywhere;color:#ffb4a8;max-height:90px;overflow:auto}';
    document.head.appendChild(style);
    diagnosticsPanel=document.createElement('section');diagnosticsPanel.id='ahDiagnosticsPanel';
    diagnosticsPanel.innerHTML='<div class="diag-head"><span>🧪 AMERICAN HOOD · DEBUG</span><button type="button" id="ahDiagClose">Закрыть</button></div><div id="ahDiagContent"></div>';
    gameContainer.appendChild(diagnosticsPanel);
    diagnosticsPanel.querySelector('#ahDiagClose').addEventListener('click',closeDiagnosticsPanel);
  }
  function toggleDiagnosticsPanel(){if(!isDiagnosticsOwner())return;ensureDiagnosticsPanel();diagnosticsOpen=!diagnosticsOpen;diagnosticsPanel.classList.toggle('active',diagnosticsOpen);if(diagnosticsOpen)renderDiagnostics();}
  function closeDiagnosticsPanel(){diagnosticsOpen=false;if(diagnosticsPanel)diagnosticsPanel.classList.remove('active');}
  function diagCount(a){return Array.isArray(a)?a.length:0;}
  function renderDiagnostics(){
    if(!isDiagnosticsOwner()||!diagnosticsOpen)return;
    ensureDiagnosticsPanel();
    var mem='н/д';try{if(performance&&performance.memory)mem=(performance.memory.usedJSHeapSize/1048576).toFixed(1)+' МБ';}catch(e){}
    var err=diagnosticsErrors.length?diagnosticsErrors.slice(-5).join('\n'):'Ошибок JS не зафиксировано';
    var rows=[
      ['FPS',diagnosticsFps+' FPS · '+diagnosticsFrameMs.toFixed(1)+' мс'],
      ['Нагрузка','Update '+diagnosticsUpdateMs.toFixed(1)+' мс · Draw '+diagnosticsDrawMs.toFixed(1)+' мс'],
      ['Режим',singleCampaignActive?'Сюжет / одиночный':(isCoopMode?'Кооп':'Меню / другое')],
      ['Игрок','X '+Math.round(player.x)+' · Y '+Math.round(player.y)],
      ['Здоровье',Math.round(player.hp)+' / '+Math.round(player.maxHp)+' · броня '+Math.round(player.armor)],
      ['Мир',WORLD_W+' × '+WORLD_H+' · камера '+Math.round(camera.x)+', '+Math.round(camera.y)],
      ['NPC','Жители '+diagCount(civilianNPCs)+' · банды '+diagCount(gangNPCs)],
      ['Транспорт','Движение '+diagCount(trafficCars)+' · полиция '+diagCount(trafficPolice)+' · парковка '+diagCount(cityParkedCars)],
      ['Объекты','Здания '+diagCount(buildings)+' · деревья '+diagCount(trees)+' · кусты '+diagCount(bushes)],
      ['Бой','Враги '+diagCount(enemies)+' · пули '+(diagCount(bullets)+diagCount(enemyBullets))+' · частицы '+diagCount(particles)],
      ['Розыск',wantedLevel+' / 5 · блокпосты '+wantedRoadblocks.length],
      ['Мир','Погода '+currentWeather+' · время '+(dayPhase*24).toFixed(1)+' ч'],
      ['Экран',Math.round(W)+' × '+Math.round(H)+' · DPR '+(window.devicePixelRatio||1)],
      ['Память JS',mem],
      ['Сохранение','dirty '+(saveDirty?'да':'нет')+' · этап Йети '+(yetiStory?yetiStory.stage:'н/д')],
      ['Ошибки JS',diagnosticsErrors.length]
    ];
    var html='<div class="diag-grid">'+rows.map(function(r){return '<div class="diag-cell"><b>'+r[0]+'</b>'+String(r[1])+'</div>';}).join('')+'</div>';
    html+='<div class="diag-cell" style="margin-top:6px"><b>Последние ошибки</b><div class="diag-errors">'+escapeHtml(err)+'</div></div>';
    html+='<div style="display:flex;gap:6px;margin-top:8px"><button type="button" id="ahDiagRefresh">Обновить</button><button type="button" id="ahDiagClear">Очистить ошибки</button></div>';
    var content=diagnosticsPanel.querySelector('#ahDiagContent');content.innerHTML=html;
    content.querySelector('#ahDiagRefresh').addEventListener('click',renderDiagnostics);
    content.querySelector('#ahDiagClear').addEventListener('click',function(){diagnosticsErrors=[];renderDiagnostics();});
  }
  window.addEventListener('error',function(e){diagnosticsErrors.push(String(e.message||'JavaScript error')+' · '+String(e.filename||'').split('/').pop()+':'+(e.lineno||0));if(diagnosticsErrors.length>30)diagnosticsErrors.shift();});
  window.addEventListener('unhandledrejection',function(e){diagnosticsErrors.push('Promise: '+String(e.reason&&e.reason.message||e.reason||'unknown'));if(diagnosticsErrors.length>30)diagnosticsErrors.shift();});
  // ==========================================================

  var lastTime = Date.now();
  function gameLoop() {
    var now = Date.now();
    var rawFrameMs=now-lastTime;diagnosticsFrameMs=rawFrameMs;diagnosticsFrameMsSum+=rawFrameMs;diagnosticsFrames++;
    if(now-diagnosticsLastSample>=1000){diagnosticsFps=Math.round(diagnosticsFrames*1000/(now-diagnosticsLastSample||1000));var coarsePerf=!!(window.matchMedia&&window.matchMedia('(pointer:coarse)').matches);if(coarsePerf){adaptiveShadowRange=diagnosticsFps<48?460:650;var nextDprCap=1.0;if(nextDprCap!==adaptiveCanvasDprCap){adaptiveCanvasDprCap=nextDprCap;resize();}}else{if(diagnosticsFps<24)adaptiveShadowRange=460;else if(diagnosticsFps<30)adaptiveShadowRange=650;else if(diagnosticsFps>36)adaptiveShadowRange=950;}diagnosticsAvgFrameMs=diagnosticsFrames?diagnosticsFrameMsSum/diagnosticsFrames:0;diagnosticsUpdateMs=diagnosticsPerfSamples?diagnosticsUpdateSum/diagnosticsPerfSamples:0;diagnosticsDrawMs=diagnosticsPerfSamples?diagnosticsDrawSum/diagnosticsPerfSamples:0;diagnosticsFrameMsSum=0;diagnosticsUpdateSum=0;diagnosticsDrawSum=0;diagnosticsPerfSamples=0;diagnosticsFrames=0;diagnosticsLastSample=now;if(diagnosticsOpen)renderDiagnostics();}
    var dt = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    if (currentScreen === 'game') { var wheelOpen=!!(document.getElementById('weaponWheelOverlay')&&document.getElementById('weaponWheelOverlay').classList.contains('active'));var perfStart=performance.now();if(!(wheelOpen&&!isCoopMode))update(dt);var drawStart=performance.now();diagnosticsUpdateSum+=drawStart-perfStart;draw();diagnosticsDrawSum+=performance.now()-drawStart;diagnosticsPerfSamples++; }
    if (saveDirty && now - lastWriteTime > 2000) {
      writeSave(); saveDirty = false; lastWriteTime = now;
      if (authUser && !singleCampaignActive) syncAccountProfile();
    }
    requestAnimationFrame(gameLoop);
  }
  requestAnimationFrame(gameLoop);

  // Read-only diagnostics bridge: enabled only by the isolated live-test browser.
  if (window.__AH_LIVE_TEST_ENABLED__ === true) {
    window.__AH_TEST_BRIDGE__ = function () {
      function count(v) { return Array.isArray(v) ? v.length : 0; }
      function sample(list, limit) {
        return (Array.isArray(list) ? list : []).slice(0, limit || 18).map(function (v) {
          return {id:Number.isFinite(v._qaId)?v._qaId:(v.id==null?null:String(v.id)),
            name:String(v.nickname||v.name||v.label||'').slice(0,60),type:v.type||v.kind||null,
            state:v.state||v.mode||null,moveDelta:Number.isFinite(v._qaMoveDelta)?v._qaMoveDelta:null,
            updatedAt:Number.isFinite(v._qaUpdatedAt)?v._qaUpdatedAt:null,
            x:Number.isFinite(v.x)?Math.round(v.x):null,y:Number.isFinite(v.y)?Math.round(v.y):null,
            speed:Number.isFinite(v.speed)?Math.round(v.speed*10)/10:null,axis:v.axis||null,
            hp:Number.isFinite(v.hp)?Math.round(v.hp):null,boss:!!v.isBoss};
        });
      }
      function nearby(list,limit){
        return (Array.isArray(list)?list:[]).filter(function(v){return Number.isFinite(v.x)&&Number.isFinite(v.y)&&Math.hypot(v.x-player.x,v.y-player.y)<850;})
          .slice(0,limit||10).map(function(v){return{name:String(v.nickname||v.name||v.label||v.type||'Объект').slice(0,60),
            x:Math.round(v.x),y:Math.round(v.y),hp:Number.isFinite(v.hp)?Math.round(v.hp):null,state:v.state||v.mode||null,aggro:!!v.aggro,boss:!!v.isBoss};});
      }
      return {
        screen: currentScreen,
        phoneOpen: !!(phoneOverlay && phoneOverlay.classList.contains('active')),
        mapOpen: !!(document.getElementById('fullMapOverlay') && document.getElementById('fullMapOverlay').classList.contains('active')),
        gameInProgress: !!gameInProgress,
        campaignSceneActive: !!campaignSceneActive,
        missionOfferVisible:(function(){var b=document.getElementById('campaignMissionOfferBtn');return !!b&&getComputedStyle(b).display!=='none'&&b.getBoundingClientRect().width>0;})(),
        campaignSceneLinesRemaining: Array.isArray(campaignSceneQueue) ? campaignSceneQueue.length : 0,
        movementBlockReason: fishingGame ? 'fishing' : player.danceUntil > Date.now() ? 'dance' : (yetiStory && yetiStory.dialog) ? 'yeti-dialogue' : campaignSceneActive ? 'campaign-dialogue' : (campaignTaxi && campaignTaxi.state === 'driving') ? 'taxi-ride' : '',
        campaignActive: !!singleCampaignActive,
        garageDiagnostic: { active:!!singleCampaignActive, coop:!!isCoopMode, near:isNearCampaignGarage(), mounted:inventory.mounted||null, driven:campaignDrivenVehicle?{type:campaignDrivenVehicle.type||null,x:Number.isFinite(campaignDrivenVehicle.x)?Math.round(campaignDrivenVehicle.x):null,y:Number.isFinite(campaignDrivenVehicle.y)?Math.round(campaignDrivenVehicle.y):null}:null, count:singleCampaignData&&Array.isArray(singleCampaignData.garageVehicles)?singleCampaignData.garageVehicles.length:0 },
        campaign: { missionIndex: campaignMissionIndex, missionCount: CAMPAIGN_MISSIONS.length, missionAccepted:!!campaignMissionAccepted, missionName: currentCampaignMission() ? currentCampaignMission().name : 'Завершена' },
        missionCatalog: CAMPAIGN_MISSIONS.map(function(m,i){return{index:i+1,name:String(m.name||''),description:String(m.desc||''),type:m.type||'location',declaredType:m.type||null,need:Number(m.need)||0,reward:Number(m.reward)||0,x:Number.isFinite(m.x)?Math.round(m.x):null,y:Number.isFinite(m.y)?Math.round(m.y):null};}),
        mission: (function(){var m=currentCampaignMission(),p=m?getCampaignMissionMapPoint(m):null;return m?{name:m.name||'',type:m.type||'',description:m.desc||'',objective:campaignHint(),target:p?{x:Math.round(p.x),y:Math.round(p.y),radius:campaignMissionIndex===11&&campaignOps.stage===2?140:Number(m.r)||180}:null,need:Number(m.need)||0,reward:Number(m.reward)||0,stage:campaignOps&&campaignOps.stage||0,wave:campaignOps&&campaignOps.wave||0,clues:campaignOps&&campaignOps.clues?campaignOps.clues.filter(Boolean).length:0}:null;})(),
        shops: (Array.isArray(shops)?shops:[]).map(function(s){return{id:s.id||'',name:s.name||'',x:Math.round(s.x),y:Math.round(s.y)};}),
        nearby: {civilians:nearby(civilianNPCs,8),gangs:nearby(gangNPCs,6),enemies:nearby(enemies,8),traffic:nearby(trafficCars,8)},
        visibleUi: Array.from(document.querySelectorAll('button')).filter(function(b){var r=b.getBoundingClientRect(),s=getComputedStyle(b);return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden';}).slice(0,24).map(function(b){return String(b.innerText||b.getAttribute('aria-label')||'').trim().replace(/\s+/g,' ').slice(0,70);}).filter(Boolean),
        city: { buildings:count(buildings),streetProps: count(cityStreetProps), litter: count(cityLitter), parkedCars: count(cityParkedCars),vendingMachines:count(vendingMachines),forestVendingMachines:vendingMachines.filter(function(v){return v.x>8200&&v.y<2350;}).length },
        wanted: { level: wantedLevel, arrestProgress: Math.round(arrestProgress * 10) / 10, highPursuit:!!wantedHighPursuit, dispatchTargetCount:Math.min(12,wantedLevel*2+(wantedLevel===5?3:0)), roadblocks:wantedRoadblocks.length, evidence: wantedEvidence?{clothesKnown:!!wantedEvidence.clothes,vehicleKnown:!!wantedEvidence.vehicle,identityMatches:wantedEvidenceMatches()}:null,searchingUnits:policeUnits.filter(function(c){return !!c.searching;}).length },
        coop: !!isCoopMode,
        player: {
          x: Math.round(player.x), y: Math.round(player.y),
          hp: Math.round(player.hp), maxHp: Math.round(player.maxHp),
          armor: Math.round(player.armor), mounted: !!inventory.mounted,
          moving: !!player.isMoving
        },
        inventory: { pistol:!!inventory.pistol, bike:Number(inventory.bike)||0, car:Number(inventory.car)||0, bicycle:Number(inventory.bicycle)||0, wood:Number(inventory.wood)||0, grenades:Number(inventory.grenades)||0, molotovs:Number(inventory.molotovs)||0, cigarette:!!inventory.cigarette, selected:Number(inventory.selected)||0, mounted:inventory.mounted||null, ammo:Number(player.ammo)||0, hasRifle:!!player.hasRifle },
        save: { nickname:String(save.nickname||''), coins:Number(save.coins)||0, level:Number(save.level)||0, totalExp:Number(save.totalExp)||0, totalKills:Number(save.totalKills)||0 },
        vehicleObjects: sample(vehicles,12),
        parkedVehicles: sample(cityParkedCars,12),
        police: sample(policeUnits,12),
        world: { width: WORLD_W, height: WORLD_H, cameraX: Math.round(camera.x), cameraY: Math.round(camera.y) },
        fishingActive: !!fishingGame,
        dancing: !!(player.danceUntil && player.danceUntil > Date.now()),
        throwableCount: Array.isArray(thrownItems) ? thrownItems.length : 0,
        wallCount: Array.isArray(playerWalls) ? playerWalls.length : 0,
        counts: {
          traffic: count(trafficCars), movingTraffic: trafficCars.filter(function(c){return Number(c.speed)>3 && !(c.crashTimer>0);}).length,
          trafficPolice: count(trafficPolice), policeUnits: count(policeUnits), civilians: count(civilianNPCs),
          gangs: count(gangNPCs), enemies: count(enemies), buildings: count(buildings),
          trees: count(trees), bushes: count(bushes), particles: count(particles),
          bullets: count(bullets) + count(enemyBullets)
        },
        traffic: sample(trafficCars, 24),
        trafficDiagnostics: { tick: trafficQaTick, lastUpdateAt: trafficQaLastAt, totalCars: trafficCars.length },
        weather: currentWeather,
        dayHour: Math.round(dayPhase * 240) / 10,
        yeti: { stage: yetiStory ? yetiStory.stage : null, mode: yetiCreature ? yetiCreature.mode : null, x:yetiCreature?Math.round(yetiCreature.x):null, y:yetiCreature?Math.round(yetiCreature.y):null, clues: yetiStory && Array.isArray(yetiStory.clues) ? yetiStory.clues.slice(0,3) : [] },
        saveDirty: !!saveDirty,
        input: { w: !!keys.w, a: !!keys.a, s: !!keys.s, d: !!keys.d, chatFocused: document.activeElement === chatInput, weaponWheelOpen: !!(document.getElementById('weaponWheelOverlay') && document.getElementById('weaponWheelOverlay').classList.contains('active')) },
        fps: diagnosticsFps || 0,
        frameMs: Math.round((diagnosticsAvgFrameMs || diagnosticsFrameMs || 0) * 10) / 10,
        updateMs:Math.round(diagnosticsUpdateMs*10)/10,drawMs:Math.round(diagnosticsDrawMs*10)/10,
        lastFrameMs: Math.round((diagnosticsFrameMs || 0) * 10) / 10,
        timestamp: Date.now()
      };
    };
    // Mutating QA controls exist only in the isolated Playwright test browser.
    // They prepare deterministic fixtures; the assertions still use real game controls and logic.
    window.__AH_TEST_ACTION__ = function (action, data) {
      if (window.__AH_LIVE_TEST_ENABLED__ !== true) throw new Error('QA actions are disabled');
      data = data || {};
      if (action === 'teleport') {
        player.x = Math.max(40, Math.min(WORLD_W - 40, Number(data.x) || player.x));
        player.y = Math.max(40, Math.min(WORLD_H - 40, Number(data.y) || player.y));
        if (Number.isFinite(data.dir)) player.dir = data.dir;
        player.visualDir = player.dir;
        camera.x = Math.max(0, Math.min(WORLD_W - W, player.x - W / 2));
        camera.y = Math.max(0, Math.min(WORLD_H - H, player.y - H / 2));
      } else if (action === 'grant') {
        if (Number.isFinite(data.coins)) save.coins = Math.max(0, data.coins);
        if (data.pistol) { inventory.pistol = true; player.hasRifle = true; }
        if (Number.isFinite(data.ammo)) player.ammo = Math.max(0, data.ammo);
        if (Number.isFinite(data.armor)) player.armor = Math.max(0, Math.min(100, data.armor));
        if (Number.isFinite(data.hp)) player.hp = Math.max(1, Math.min(player.maxHp, data.hp));
        if (Number.isFinite(data.grenades)) inventory.grenades = Math.max(0, data.grenades);
        if (Number.isFinite(data.molotovs)) inventory.molotovs = Math.max(0, data.molotovs);
        refreshInventoryUI(); markDirty(); writeSave();
      } else if (action === 'spawn-enemy') {
        var qaEnemy = { id:'qa-enemy-' + Date.now(), __ahQaFixture:true, x:Number(data.x)||player.x+90,
          y:Number(data.y)||player.y, r:14, speed:0, hp:Number(data.hp)||100, maxHp:Number(data.hp)||100,
          damage:0, hasWeapon:false, hasPistol:false, shootCooldown:999, nickname:'QA Dummy',
          isBoss:false, state:'idle', moving:false, attackCooldown:999, lastSeenX:0,lastSeenY:0,
          respawnAt:0,bobPhase:0,gangId:'qa' };
        enemies.push(qaEnemy);
      } else if (action === 'spawn-parked-vehicle') {
        var qaVehicle = { x:Number(data.x)||player.x+30, y:Number(data.y)||player.y,
          dir:0, type:['car','bike','bicycle'].indexOf(data.type)>=0?data.type:'car',
          modelId:0, color:'#777777', __ahQaFixture:true };
        updateWorldStreaming(); cityParkedCars.push(qaVehicle); updateMobileVehicleAction(); window.__AH_LAST_VEHICLE_QA__={screen:currentScreen,nearby:!!findStealableVehicle(),parkedCount:cityParkedCars.length,button:document.getElementById('mobileVehicle')&&document.getElementById('mobileVehicle').style.display};
      } else if (action === 'open-shop') {
        var qaShop = shops.find(function (shop) { return shop.id === data.id; });
        if (!qaShop) throw new Error('QA shop not found: ' + data.id);
        openFieldShop(qaShop);
      } else if (action === 'set-wanted') {
        policeUnits.length=0;policeSpawnTimer=0;arrestProgress=0;
        raiseWanted(Math.max(1, Math.min(5, Number(data.level)||1)), true);
      } else if (action === 'damage') {
        applyLocalDamage(Math.max(0, Number(data.amount)||0));
      } else if (action === 'set-weather') {
        var allowedWeather = ['clear','rain','storm','snow','fog'];
        if (allowedWeather.indexOf(data.weather) < 0) throw new Error('Unsupported QA weather');
        currentWeather = data.weather; weatherTimer = 0; weatherDuration = 120;
      } else if (action === 'campaign-objective') {
        var qaIndex = Math.floor(Number(data.index));
        if (!singleCampaignActive || qaIndex < 0 || qaIndex >= CAMPAIGN_MISSIONS.length) throw new Error('Invalid campaign objective fixture');
        campaignMissionIndex = qaIndex; campaignMissionAccepted = true; campaignMissionDone = [];
        campaignMissionStartKills = save.totalKills; campaignMissionStartLoot = Number(singleCampaignData && singleCampaignData.searchCount || 0);
        campaignOps = { stage:0, wave:0, clues:[false,false,false], enemyIds:[], alarm:0, package:false, finale:false };
        campaignRescueStarted = false; campaignSceneActive = false; campaignSceneQueue = [];
        var qaMission = currentCampaignMission(), qaType = qaMission && qaMission.type || 'location', qaContactTarget=null, qaContactTargetClear=null;
        if ([11,13,19,21,24,25,27,28,29].indexOf(qaIndex) >= 0) {
          window.__AH_LAST_CAMPAIGN_QA__ = { index:qaIndex, name:qaMission.name, type:qaType,
            completed:false, resultingIndex:campaignMissionIndex, specialSetpiece:true,
            reason:'Требуется отдельный постановочный сценарий с несколькими этапами/волнами' };
          return window.__AH_TEST_BRIDGE__();
        }
        enemies = enemies.filter(function (enemy) { return !enemy.campaignSetpieceId; });

        if (qaType === 'location') {
          if (!Number.isFinite(qaMission.x) || !Number.isFinite(qaMission.y)) throw new Error('Location objective has no target');
          player.x = qaMission.x; player.y = qaMission.y;
        } else if (qaType === 'kills') save.totalKills = campaignMissionStartKills + (typeof campaignRequiredKills==='function'?campaignRequiredKills(qaMission):Math.max(1,Number(qaMission.need)||1));
        else if(qaType==='contact'&&qaIndex===6){var qaContactPoint=getCampaignMissionMapPoint(qaMission);qaContactTarget=qaContactPoint?{x:qaContactPoint.x,y:qaContactPoint.y}:null;player.x=qaContactPoint.x;player.y=qaContactPoint.y;qaContactTargetClear=!collidesWithBuilding(player.x,player.y,player.r)&&Math.hypot(player.x-7900,player.y-2500)>220;campaignInteract();campaignSceneActive=false;campaignSceneQueue=[];player.x=5410;player.y=4820;campaignInteract();campaignSceneActive=false;campaignSceneQueue=[];}
        else if (qaType === 'search') { singleCampaignData = singleCampaignData || {version:1,progress:{}}; singleCampaignData.searchCount = campaignMissionStartLoot + Math.max(1, Number(qaMission.need)||1); }
        else if (qaType === 'pistol') { inventory.pistol = true; player.hasRifle = true; }
        else if (qaType === 'gear') { player.armor = 100; player.ammo = 40; }
        updateCampaignStory(0.016);
        window.__AH_LAST_CAMPAIGN_QA__ = { index:qaIndex, name:qaMission.name, type:qaType,
          completed:campaignMissionIndex === qaIndex + 1, resultingIndex:campaignMissionIndex,
          contactTarget:qaContactTarget, contactTargetClear:qaContactTargetClear,
          specialSetpiece:[11,13,19,21,24,25,27,28,29].indexOf(qaIndex)>=0 };
        markDirty(); writeSave(); refreshInventoryUI(); updateCampaignHintUI();
      } else if (action === 'campaign-setpiece') {
        var setpieceIndex = Math.floor(Number(data.index));
        if (!singleCampaignActive || [11,13,19,21,24,25,27,28,29].indexOf(setpieceIndex) < 0) throw new Error('Unsupported campaign setpiece');
        campaignMissionIndex = setpieceIndex; campaignMissionAccepted = true; campaignMissionDone = [];
        campaignMissionStartKills = save.totalKills; campaignMissionStartLoot = Number(singleCampaignData && singleCampaignData.searchCount || 0);
        campaignOps = { stage:0, wave:0, clues:[false,false,false], enemyIds:[], alarm:0, package:false, finale:false };
        campaignRescueStarted = false; campaignSceneActive = false; campaignSceneQueue = [];
        enemies = enemies.filter(function (enemy) { return !enemy.campaignSetpieceId; });
        function qaPosition(x,y){player.x=x;player.y=y;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));}
        var qaExtractionTarget=null,qaExitBlockedAtWarehouse=null,qaDeliveryTargetClear=null,qaInformantTargetClear=null,qaDeliveryTarget=null,qaInformantTarget=null;
        function qaClearCampaignEnemies(){enemies.forEach(function(enemy){if(enemy.campaignSetpieceId)enemy.hp=0;});}
        if (setpieceIndex === 11) {
          qaPosition(7000,2770); updateCampaignSetpieces(0.016); qaClearCampaignEnemies(); updateCampaignSetpieces(0.016);
          var qaPoint=getCampaignMissionMapPoint(currentCampaignMission());qaExtractionTarget=qaPoint?{x:qaPoint.x,y:qaPoint.y,radius:140}:null;
          qaPosition(7000,2770); updateCampaignSetpieces(0.016);qaExitBlockedAtWarehouse=campaignMissionIndex===11&&campaignOps.stage===2;
          qaPosition(7000,2960); updateCampaignSetpieces(0.016);
        } else if (setpieceIndex === 13) {
          qaPosition(5410,4820); campaignInteract(); campaignSceneActive=false; campaignSceneQueue=[];
          qaPosition(10640,6900);qaDeliveryTarget=getCampaignMissionMapPoint(currentCampaignMission());qaDeliveryTargetClear=!collidesWithBuilding(player.x,player.y,player.r);campaignInteract();
        } else if (setpieceIndex === 19) {
          qaPosition(9750,9600); updateCampaignSetpieces(0.016);
          for(var waveTest=0;waveTest<3&&campaignMissionIndex===19;waveTest++){qaClearCampaignEnemies();campaignSceneActive=false;campaignSceneQueue=[];updateCampaignSetpieces(0.016);}
        } else if (setpieceIndex === 21) {
          var qaClues=[{x:6800,y:2600},{x:7240,y:2780},{x:7540,y:2440}];
          qaClues.forEach(function(point){qaPosition(point.x,point.y);updateCampaignSetpieces(0.016);});
        } else if (setpieceIndex === 24) {
          qaPosition(8120,2650);qaInformantTarget=getCampaignMissionMapPoint(currentCampaignMission());qaInformantTargetClear=!collidesWithBuilding(player.x,player.y,player.r);campaignInteract();
        } else if (setpieceIndex === 25) {
          qaPosition(9750,9600); campaignInteract(); campaignSceneActive=false; campaignSceneQueue=[];
          qaClearCampaignEnemies(); updateCampaignSetpieces(0.016);
        } else if (setpieceIndex === 27) {
          var rescueMission=currentCampaignMission();qaPosition(rescueMission.x,rescueMission.y);updateCampaignStory(0.016);
          campaignSceneActive=false;campaignSceneQueue=[];save.totalKills=campaignMissionStartKills+6;updateCampaignStory(0.016);
        } else if (setpieceIndex === 28) {
          qaPosition(11200,4300);updateCampaignSetpieces(0.016);qaClearCampaignEnemies();campaignSceneActive=false;campaignSceneQueue=[];updateCampaignSetpieces(0.016);
        } else if (setpieceIndex === 29) {
          qaPosition(9750,9600);campaignInteract();campaignSceneActive=false;campaignSceneQueue=[];updateCampaignSetpieces(0.016);
        }
        campaignSceneActive=false;campaignSceneQueue=[];updateCampaignHintUI();
        window.__AH_LAST_CAMPAIGN_QA__ = { index:setpieceIndex, name:CAMPAIGN_MISSIONS[setpieceIndex]&&CAMPAIGN_MISSIONS[setpieceIndex].name,
          completed:campaignMissionIndex===setpieceIndex+1 || (setpieceIndex===29&&campaignMissionIndex===CAMPAIGN_MISSIONS.length), extractionTarget:qaExtractionTarget, exitBlockedAtWarehouse:qaExitBlockedAtWarehouse, deliveryTarget:qaDeliveryTarget, deliveryTargetClear:qaDeliveryTargetClear, informantTarget:qaInformantTarget, informantTargetClear:qaInformantTargetClear,
          resultingIndex:campaignMissionIndex, stage:campaignOps.stage, wave:campaignOps.wave,
          clues:campaignOps.clues, enemyCount:enemies.filter(function(enemy){return !!enemy.campaignSetpieceId;}).length,
          finale:!!campaignOps.finale, rescueStarted:!!campaignRescueStarted };
        markDirty();writeSave();refreshInventoryUI();updateCampaignHintUI();
      } else if (action === 'furniture-search') {
        var qaFurniture=null;
        for(var qbi=0;qbi<buildings.length&&!qaFurniture;qbi++){
          var qaSpots=buildings[qbi].searchSpots||[];
          if(qaSpots.length)qaFurniture={building:buildings[qbi],spot:qaSpots.find(function(x){return !x.searched;})};
        }
        if(!qaFurniture||!qaFurniture.spot)throw new Error('No searchable furniture found');
        player.x=qaFurniture.spot.x;player.y=qaFurniture.spot.y;
        searchFurniture(qaFurniture);
        window.__AH_LAST_FURNITURE_SEARCH_QA__={kind:qaFurniture.spot.kind,searched:!!qaFurniture.spot.searched,searchCount:Number(singleCampaignData&&singleCampaignData.searchCount||0)};
        markDirty();writeSave();refreshInventoryUI();
      } else if (action === 'start-fishing') {
        if(!lakes.length){var qaLakeFixture={x:Math.min(WORLD_W-800,Math.max(800,player.x+315)),y:Math.min(WORLD_H-800,Math.max(800,player.y)),rx:300,ry:250,seed:771,__ahQaFixture:true};lakes.push(qaLakeFixture);}
        var qaLake=lakes[0];player.x=qaLake.x+qaLake.rx*1.05;player.y=qaLake.y;
        camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
        startFishing();
        window.__AH_LAST_FISHING_QA__={active:!!fishingGame,shore:!!nearestLakeShore(player.x,player.y),overlay:!!document.getElementById('fishingGameOverlay').classList.contains('active')};
      } else if (action === 'finish-fishing') {
        if(!fishingGame)throw new Error('Fishing minigame is not active');
        fishingGame.hookX=fishingGame.coinX;fishingGame.hookY=fishingGame.coinY;
        finishFishingMinigame(true);
        fishingGame.closeAt=Date.now()-1;updateFishingMinigame(0.016);
        lakes=lakes.filter(function(lake){return !lake.__ahQaFixture;});
        window.__AH_LAST_FISHING_QA__={active:!!fishingGame,overlay:!!document.getElementById('fishingGameOverlay').classList.contains('active')};
      } else if (action === 'build-wall') {
        var oldCampaignMode=singleCampaignActive,oldCoopMode=isCoopMode,oldSelected=inventory.selected,oldWood=inventory.wood;
        var oldPlayerX=player.x,oldPlayerY=player.y,oldDir=player.dir,oldWallCount=playerWalls.length,qaPlaced=[];
        singleCampaignActive=false;isCoopMode=false;inventory.selected=5;inventory.wood=6;player.hp=Math.max(1,player.hp);
        function qaPlaceWallAtAngle(angle){
          for(var qx=900;qx<WORLD_W-900;qx+=500)for(var qy=900;qy<WORLD_H-900;qy+=500){
            player.x=angle===0?qx-54:qx;player.y=angle===0?qy:qy-54;player.dir=angle;player.visualDir=angle;
            if(canPlaceWallAt(qx,qy,angle)){
              setWallPlacementAngle(angle);placeBuildWall();
              if(playerWalls.length>oldWallCount+qaPlaced.length){qaPlaced.push(playerWalls[playerWalls.length-1]);return true;}
            }
          }
          return false;
        }
        var horizontalOk=qaPlaceWallAtAngle(0),horizontalWall=qaPlaced[0]||null;
        var verticalOk=qaPlaceWallAtAngle(Math.PI/2),verticalWall=qaPlaced[1]||null;
        var damageOk=false;
        if(horizontalWall){player.x=horizontalWall.x-54;player.y=horizontalWall.y;player.dir=0;damageNearbyWall(35);damageOk=horizontalWall.hp===85;}
        window.__AH_LAST_WALL_QA__={horizontal:horizontalOk,vertical:verticalOk,damage:damageOk,placed:qaPlaced.length,
          angles:qaPlaced.map(function(w){return w.angle;}),hp:horizontalWall&&horizontalWall.hp};
        playerWalls=playerWalls.filter(function(w){return qaPlaced.indexOf(w)<0;});
        singleCampaignActive=oldCampaignMode;isCoopMode=oldCoopMode;inventory.selected=oldSelected;inventory.wood=oldWood;
        player.x=oldPlayerX;player.y=oldPlayerY;player.dir=oldDir;player.visualDir=oldDir;
        camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
        refreshInventoryUI();syncWallBuildControls();
      } else if (action === 'prepare-civilian') {
        var qaCivilian=civilianNPCs.filter(function(c){return !c.dead&&Number(c.hp||75)>0&&Math.hypot(c.x-SPAWN_X,c.y-SPAWN_Y)>SPAWN_SAFE_RADIUS+350;}).sort(function(a,b){return Math.hypot(a.x-SPAWN_X,a.y-SPAWN_Y)-Math.hypot(b.x-SPAWN_X,b.y-SPAWN_Y);})[0];
        if(!qaCivilian)throw new Error('No civilian outside the spawn safe zone');
        qaCivilian.hp=75;qaCivilian.dead=false;qaCivilian.panic=0;qaCivilian.speed=0;qaCivilian.moving=false;inventory.mounted=null;inventory.mountedModelId=0;inventory.selected=0;player.hasRifle=false;refreshInventoryUI();
        player.x=qaCivilian.x-30;player.y=qaCivilian.y;player.dir=0;player.visualDir=0;
        camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
        window.__AH_QA_CIVILIAN_TARGET__=qaCivilian;window.__AH_LAST_CIVILIAN_QA__={name:String(qaCivilian.nickname||qaCivilian.name||'Гражданский'),hpBefore:qaCivilian.hp,x:qaCivilian.x,y:qaCivilian.y};
      } else if (action === 'prepare-gang') {
        var qaGang=gangNPCs.filter(function(g){return Number(g.hp||100)>0&&Math.hypot(g.x-SPAWN_X,g.y-SPAWN_Y)>SPAWN_SAFE_RADIUS+350;})[0];
        if(!qaGang)throw new Error('No gang NPC outside the spawn safe zone');
        qaGang.hp=100;qaGang.aggro=false;qaGang.respawnAt=0;inventory.mounted=null;inventory.mountedModelId=0;inventory.selected=0;player.hasRifle=false;refreshInventoryUI();
        player.x=qaGang.x-32;player.y=qaGang.y;player.dir=0;player.visualDir=0;
        camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
        window.__AH_QA_GANG_TARGET__=qaGang;window.__AH_LAST_GANG_QA__={name:String(qaGang.nickname||qaGang.name||'Боец банды'),hpBefore:qaGang.hp,x:qaGang.x,y:qaGang.y};
      } else if (action === 'wanted-identity') {
        var qaOldCharacter=save.character,qaOldMounted=inventory.mounted,qaOldModel=inventory.mountedModelId,qaOldPaint=inventory.carPaint,qaOldEvidence=wantedEvidence,qaOldMask=campaignMaskOn;
        campaignMaskOn=false;inventory.mounted=null;inventory.mountedModelId=0;inventory.carPaint=null;save.character=Object.assign({},CHARACTER_DEFAULTS,{shirt:'#a43d3d',pants:'#35465b'});captureWantedEvidence();var clothesInitiallyMatch=wantedEvidenceMatches();save.character=Object.assign({},save.character,{shirt:'#245c9a'});var changedClothesDetected=!wantedEvidenceMatches();save.character=Object.assign({},save.character,{shirt:'#a43d3d'});var clothesRestoredMatch=wantedEvidenceMatches();inventory.mounted='car';inventory.mountedModelId=7;inventory.carPaint='#24292e';wantedEvidence.vehicle=getWantedVehicleSignature();var vehicleInitiallyMatch=wantedEvidenceMatches();inventory.mountedModelId=8;save.character=Object.assign({},save.character,{shirt:'#245c9a'});var changedVehicleDetected=!wantedEvidenceMatches();inventory.mounted=null;inventory.mountedModelId=0;campaignMaskOn=true;captureWantedEvidence();var maskedIdentityUnknown=!wantedEvidenceMatches();
        save.character=qaOldCharacter;inventory.mounted=qaOldMounted;inventory.mountedModelId=qaOldModel;inventory.carPaint=qaOldPaint;wantedEvidence=qaOldEvidence;campaignMaskOn=qaOldMask;
        window.__AH_LAST_WANTED_IDENTITY_QA__={clothesInitiallyMatch:clothesInitiallyMatch,changedClothesDetected:changedClothesDetected,clothesRestoredMatch:clothesRestoredMatch,vehicleInitiallyMatch:vehicleInitiallyMatch,changedVehicleDetected:changedVehicleDetected,maskedIdentityUnknown:maskedIdentityUnknown};
      } else if (action === 'wanted-level-scaling') {
        var qaOldScale={level:wantedLevel,heat:wantedHeat,crimeX:wantedCrimeX,crimeY:wantedCrimeY,lastX:wantedLastSeenX,lastY:wantedLastSeenY,lost:wantedLostSeconds,evidence:wantedEvidence,notified:wantedSearchNotified,high:wantedHighPursuit,police:policeUnits,spawn:policeSpawnTimer,progress:arrestProgress,cooldown:arrestCooldown,opened:playerOpenedFire,hp:player.hp,maskCrime:campaignMaskCrimeActive};
        wantedLevel=0;wantedEvidence=null;wantedSearchNotified=false;wantedHighPursuit=false;policeUnits=[];policeSpawnTimer=0;arrestProgress=0;arrestCooldown=0;player.hp=Math.max(100,player.hp);raiseWanted(5,true);
        for(var qsi=0;qsi<12;qsi++){policeSpawnTimer=0;updateWantedPolice(0.01);}
        window.__AH_LAST_WANTED_SCALING_QA__={level:wantedLevel,highPursuit:wantedHighPursuit,units:policeUnits.length,targetCount:Math.min(12,wantedLevel*2+(wantedLevel===5?3:0))};
        wantedLevel=qaOldScale.level;wantedHeat=qaOldScale.heat;wantedCrimeX=qaOldScale.crimeX;wantedCrimeY=qaOldScale.crimeY;wantedLastSeenX=qaOldScale.lastX;wantedLastSeenY=qaOldScale.lastY;wantedLostSeconds=qaOldScale.lost;wantedEvidence=qaOldScale.evidence;wantedSearchNotified=qaOldScale.notified;wantedHighPursuit=qaOldScale.high;policeUnits=qaOldScale.police;policeSpawnTimer=qaOldScale.spawn;arrestProgress=qaOldScale.progress;arrestCooldown=qaOldScale.cooldown;playerOpenedFire=qaOldScale.opened;player.hp=qaOldScale.hp;campaignMaskCrimeActive=qaOldScale.maskCrime;updateArrestCountdownHud(arrestProgress);
      } else if (action === 'campaign-ending') {
        var qaEndingOld={single:singleCampaignActive,coop:isCoopMode,campaignData:singleCampaignData?JSON.parse(JSON.stringify(singleCampaignData)):null,hp:player.hp,deathTimer:player.deathTimer,index:campaignMissionIndex,accepted:campaignMissionAccepted,done:campaignMissionDone.slice(),startKills:campaignMissionStartKills,startLoot:campaignMissionStartLoot,ops:JSON.parse(JSON.stringify(campaignOps)),sceneActive:campaignSceneActive,sceneQueue:campaignSceneQueue.slice(),dialogue:campaignDialogueMissionIndex,rescue:campaignRescueStarted,x:player.x,y:player.y,cameraX:camera.x,cameraY:camera.y};
        singleCampaignActive=true;isCoopMode=false;if(!singleCampaignData)singleCampaignData={version:1,progress:campaignProgressDefaults(),world:null,garageVehicles:[]};if(!singleCampaignData.progress)singleCampaignData.progress=campaignProgressDefaults();player.hp=player.maxHp;player.deathTimer=0;campaignMissionIndex=29;campaignMissionAccepted=true;campaignMissionDone=[];campaignMissionStartKills=save.totalKills;campaignMissionStartLoot=Number(singleCampaignData&&singleCampaignData.searchCount||0);campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};campaignSceneActive=false;campaignSceneQueue=[];campaignDialogueMissionIndex=-1;campaignRescueStarted=false;player.x=9750;player.y=9600;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
        campaignInteract();var qaFinaleStarted=!!campaignOps.finale&&campaignSceneActive,qaFinaleLines=campaignSceneQueue.length;
        for(var qaf=0;qaf<12&&campaignSceneActive;qaf++)advanceCampaignScene();
        var qaEndingCompleted=campaignMissionIndex===CAMPAIGN_MISSIONS.length&&!campaignOps.finale&&!campaignMissionAccepted,qaFinalMissionRecorded=campaignMissionDone.indexOf(29)>=0;
        window.__AH_LAST_CAMPAIGN_ENDING_QA__={started:qaFinaleStarted,lines:qaFinaleLines,completed:qaEndingCompleted,finalMissionRecorded:qaFinalMissionRecorded,missionIndex:campaignMissionIndex,missionCount:CAMPAIGN_MISSIONS.length,finaleCleared:!campaignOps.finale,missionAccepted:campaignMissionAccepted};
        campaignMissionIndex=qaEndingOld.index;campaignMissionAccepted=qaEndingOld.accepted;campaignMissionDone=qaEndingOld.done;campaignMissionStartKills=qaEndingOld.startKills;campaignMissionStartLoot=qaEndingOld.startLoot;campaignOps=qaEndingOld.ops;campaignSceneActive=qaEndingOld.sceneActive;campaignSceneQueue=qaEndingOld.sceneQueue;campaignDialogueMissionIndex=qaEndingOld.dialogue;campaignRescueStarted=qaEndingOld.rescue;player.x=qaEndingOld.x;player.y=qaEndingOld.y;player.hp=qaEndingOld.hp;player.deathTimer=qaEndingOld.deathTimer;camera.x=qaEndingOld.cameraX;camera.y=qaEndingOld.cameraY;singleCampaignData=qaEndingOld.campaignData;singleCampaignActive=qaEndingOld.single;isCoopMode=qaEndingOld.coop;if(singleCampaignActive)writeSave();if(campaignSceneActive)renderCampaignScene();else updateCampaignHintUI();
      } else if (action === 'city-map') {
        var fixedLandmarkNames=['SOUTH HIGH SCHOOL','GRAND CINEMA','FIRE STATION 4','EASTSIDE MALL','INDUSTRIAL YARD','CITY BUS TERMINAL','DOWNTOWN PLAZA','DESERT AIRSTRIP','EAST HARBOR','RIVERSIDE TOWERS'];
        var fixedLandmarks=cityLandmarks.filter(function(lm){return fixedLandmarkNames.indexOf(lm.name)>=0;});
        var uniqueNames=Object.create(null);cityLandmarks.forEach(function(lm){uniqueNames[lm.name]=true;});
        var landmarkBounds=cityLandmarks.every(function(lm){return lm.x>=0&&lm.y>=0&&lm.x<=WORLD_W&&lm.y<=WORLD_H;});
        var landmarkClearance=fixedLandmarks.every(function(lm){return buildings.every(function(b){return b.isLandmarkCollision||Math.hypot(b.x+b.w/2-lm.x,b.y+b.h/2-lm.y)>130;});});var landmarkCollisionCount=fixedLandmarks.filter(function(lm){return buildings.some(function(b){return b.isLandmarkCollision&&b.name===lm.name;});}).length;var landmarkCollisionBlocked=fixedLandmarks.filter(function(lm){return lm.type!=='plaza';}).every(function(lm){var box=buildings.find(function(b){return b.isLandmarkCollision&&b.name===lm.name;});return !!box&&collidesWithBuilding(box.x+box.w/2,box.y+box.h/2,8);});
        var landmarkRoads=fixedLandmarks.every(function(lm){return TRAFFIC_ROADS.every(function(v){return Math.abs(lm.x-v)>125&&Math.abs(lm.y-v)>125&&[v+720,v+1460].every(function(r){return Math.abs(lm.x-r)>125&&Math.abs(lm.y-r)>125;});});});
        window.__AH_LAST_CITY_MAP_QA__={count:cityLandmarks.length,fixedCount:fixedLandmarks.length,unique:Object.keys(uniqueNames).length===cityLandmarks.length,inBounds:landmarkBounds,buildingClearance:landmarkClearance,roadClearance:landmarkRoads,collisionCount:landmarkCollisionCount,collisionBlocked:landmarkCollisionBlocked,legacySurvivalDisabled:chests.length===0&&playerWalls.length===0&&inventory.wood===0};
      } else if (action === 'forest-roads') {
        var forestRoadAxes=[];TRAFFIC_ROADS.forEach(function(v,i){forestRoadAxes.push({axis:'major',x:v,y:v,pad:118});if(i<TRAFFIC_ROADS.length-1){forestRoadAxes.push({axis:'minor',x:v+720,y:v+720,pad:96});forestRoadAxes.push({axis:'minor',x:v+1460,y:v+1460,pad:96});}});
        var qaForestCamera={x:camera.x,y:camera.y};camera.x=9800;camera.y=700;draw();var qaForestRoadRendered=window.__AH_FOREST_ROAD_RENDER_VERSION__===3;camera.x=qaForestCamera.x;camera.y=qaForestCamera.y;draw();
        var forestRoadBlockers=[];[trees,bushes,rocks,cityLitter].forEach(function(list){list.forEach(function(o){if(o.x<8050||o.y>2400)return;for(var fri=0;fri<forestRoadAxes.length;fri++){var ax=forestRoadAxes[fri];if(Math.abs(o.x-ax.x)<ax.pad||Math.abs(o.y-ax.y)<ax.pad){forestRoadBlockers.push({x:Math.round(o.x),y:Math.round(o.y),type:o.forest?'forest-object':'street-object',road:ax.axis});break;}}});});
        var renderedForestAxes=window.__AH_FOREST_ROAD_AXES__||{vertical:[],horizontal:[],boundaryConnectorX:null},expectedForestVertical=[],expectedForestHorizontal=[];TRAFFIC_ROADS.forEach(function(v,i){if(v+82>8200&&v-82<WORLD_W)expectedForestVertical.push(v);if(v+82>0&&v-82<2350)expectedForestHorizontal.push(v);if(i<TRAFFIC_ROADS.length-1){[v+720,v+1460].forEach(function(r){if(r+38>8200&&r-38<WORLD_W)expectedForestVertical.push(r);if(r+38>0&&r-38<2350)expectedForestHorizontal.push(r);});}});expectedForestVertical.sort(function(a,b){return a-b;});expectedForestHorizontal.sort(function(a,b){return a-b;});var forestAxesContinuous=expectedForestVertical.length===renderedForestAxes.vertical.length&&expectedForestHorizontal.length===renderedForestAxes.horizontal.length&&expectedForestVertical.every(function(v,i){return v===renderedForestAxes.vertical[i];})&&expectedForestHorizontal.every(function(v,i){return v===renderedForestAxes.horizontal[i];});window.__AH_LAST_FOREST_ROADS_QA__={checked:true,blockerCount:forestRoadBlockers.length,blockers:forestRoadBlockers.slice(0,12),forestTreeCount:trees.filter(function(o){return o.forest;}).length,forestBushCount:bushes.filter(function(o){return o.forest;}).length,renderedOverForest:qaForestRoadRendered,roadContinuity:forestAxesContinuous,restoredMajorVertical:renderedForestAxes.vertical,restoredMajorHorizontal:renderedForestAxes.horizontal,roadRenderVersion:window.__AH_FOREST_ROAD_RENDER_VERSION__||0};
      } else if (action === 'store-robbery') {
        var qaCrimeOld={x:player.x,y:player.y,coins:save.coins,wanted:wantedLevel,heat:wantedHeat,crimeX:wantedCrimeX,crimeY:wantedCrimeY,lastX:wantedLastSeenX,lastY:wantedLastSeenY,lost:wantedLostSeconds,evidence:wantedEvidence,notified:wantedSearchNotified,high:wantedHighPursuit,police:policeUnits,spawn:policeSpawnTimer,opened:playerOpenedFire,profile:JSON.parse(JSON.stringify(campaignCriminalProfile)),robbery:campaignRobbery,cooldown:campaignCrimeCooldown,activeShop:activeFieldShop,civilians:civilianNPCs};
        var qaShop=shops.find(function(v){return v.id==='market';});if(!qaShop)throw new Error('No campaign shop for robbery QA');
        player.x=qaShop.x;player.y=qaShop.y;save.coins=100;activeFieldShop=qaShop;campaignRobbery=null;campaignCrimeCooldown=0;campaignCriminalProfile.storeCooldowns.market=0;var qaWitness={id:'qa-store-witness',x:qaShop.x+45,y:qaShop.y+35,dead:false,panic:0,dir:0};civilianNPCs=civilianNPCs.concat([qaWitness]);
        var qaStarted=beginStoreRobbery();updateCampaignCrimeSystems(5);var qaAfterSuccess=JSON.parse(JSON.stringify(campaignCriminalProfile)),qaCoinsAfterSuccess=save.coins,qaWantedAfterSuccess=wantedLevel,qaSavedCampaign=null;try{qaSavedCampaign=JSON.parse(localStorage.getItem('americanHoodSingleCampaign')||'{}');}catch(qae){}var qaSavedProfile=qaSavedCampaign&&qaSavedCampaign.progress&&qaSavedCampaign.progress.criminalProfile;
        campaignCriminalProfile.storeCooldowns.market=0;campaignCrimeCooldown=0;player.x=qaShop.x;player.y=qaShop.y;activeFieldShop=qaShop;var qaAbortStarted=beginStoreRobbery();player.x=qaShop.x+420;updateCampaignCrimeSystems(.1);var qaAbort={started:qaAbortStarted,cancelled:!campaignRobbery,noReward:campaignCriminalProfile.robberies===qaAfterSuccess.robberies&&save.coins===qaCoinsAfterSuccess,wantedRaised:wantedLevel>=qaWantedAfterSuccess+1};
        window.__AH_LAST_STORE_ROBBERY_QA__={started:qaStarted,completed:!campaignRobbery&&campaignCriminalProfile.robberies===qaAfterSuccess.robberies,robberies:qaAfterSuccess.robberies-qaCrimeOld.profile.robberies,earnings:qaAfterSuccess.robberyEarnings-qaCrimeOld.profile.robberyEarnings,wantedRaised:qaWantedAfterSuccess>=qaCrimeOld.wanted+2,storeCooldown:Number(qaAfterSuccess.storeCooldowns.market)>Date.now(),witnesses:qaAfterSuccess.witnesses>qaCrimeOld.profile.witnesses,witnessPanicked:qaWitness.panic>=5,persistedProfile:!!qaSavedProfile&&Number(qaSavedProfile.robberies)===qaAfterSuccess.robberies&&Number(qaSavedProfile.robberyEarnings)===qaAfterSuccess.robberyEarnings,abort:qaAbort};
        player.x=qaCrimeOld.x;player.y=qaCrimeOld.y;save.coins=qaCrimeOld.coins;wantedLevel=qaCrimeOld.wanted;wantedHeat=qaCrimeOld.heat;wantedCrimeX=qaCrimeOld.crimeX;wantedCrimeY=qaCrimeOld.crimeY;wantedLastSeenX=qaCrimeOld.lastX;wantedLastSeenY=qaCrimeOld.lastY;wantedLostSeconds=qaCrimeOld.lost;wantedEvidence=qaCrimeOld.evidence;wantedSearchNotified=qaCrimeOld.notified;wantedHighPursuit=qaCrimeOld.high;policeUnits=qaCrimeOld.police;policeSpawnTimer=qaCrimeOld.spawn;playerOpenedFire=qaCrimeOld.opened;campaignCriminalProfile=qaCrimeOld.profile;civilianNPCs=qaCrimeOld.civilians;campaignRobbery=qaCrimeOld.robbery;campaignCrimeCooldown=qaCrimeOld.cooldown;activeFieldShop=qaCrimeOld.activeShop;var qaRobberyHud=document.getElementById('campaignRobberyHud');if(qaRobberyHud)qaRobberyHud.style.display='none';writeSave();
      } else if (action === 'wanted-roadblocks') {
        var qaOldBlocks={x:player.x,y:player.y,dir:player.dir,level:wantedLevel,blocks:wantedRoadblocks,timer:wantedRoadblockTimer,mounted:inventory.mounted};
        function qaRoadblockDirection(dir,expectedAxis){
          var found=null,roads=TRAFFIC_ROADS;
          for(var ri=0;ri<roads.length&&!found;ri++){
            for(var along=2500;along<11200&&!found;along+=250){
              player.x=expectedAxis==='vertical'?roads[ri]:along;
              player.y=expectedAxis==='vertical'?along:roads[ri];
              player.dir=dir;wantedLevel=4;wantedRoadblocks=[];wantedRoadblockTimer=0;
              updateWantedRoadblocks(.016);
              var b=wantedRoadblocks[0]||null;
              var forward=b?(expectedAxis==='vertical'?(b.y-player.y)*(Math.sin(dir)>=0?1:-1):(b.x-player.x)*(Math.cos(dir)>=0?1:-1)):0;
              if(b&&b.axis===expectedAxis&&forward>340&&wantedRoadblockRoadClear(b.x,b.y,b.axis,b.length)&&!wantedRoadblockInForest(b.x,b.y))found={spawned:true,axis:b.axis,ahead:true,roadClear:true,forest:false,x:player.x,y:player.y,dir:dir};
            }
          }
          return found||{spawned:false,axis:null,ahead:false,roadClear:false,forest:false};
        }
        var qaDirections=[
          qaRoadblockDirection(Math.PI/2,'vertical'),
          qaRoadblockDirection(-Math.PI/2,'vertical'),
          qaRoadblockDirection(0,'horizontal'),
          qaRoadblockDirection(Math.PI,'horizontal')
        ];
        var qaPrimaryRoute=qaDirections[0];if(!qaPrimaryRoute||!qaPrimaryRoute.spawned)throw new Error('No safe southbound route found for roadblock QA');player.x=qaPrimaryRoute.x;player.y=qaPrimaryRoute.y;player.dir=qaPrimaryRoute.dir;wantedLevel=4;wantedRoadblocks=[];wantedRoadblockTimer=0;
        updateWantedRoadblocks(.016);
        var qaBlock=wantedRoadblocks[0]||null,qaBlockCount=wantedRoadblocks.length;
        var qaCenterBlocked=!!qaBlock&&wantedRoadblockCollides(qaBlock.x,qaBlock.y,player.r);
        var qaSideOpen=!!qaBlock&&!wantedRoadblockCollides(qaBlock.x+(qaBlock.axis==='vertical'?70:0),qaBlock.y+(qaBlock.axis==='horizontal'?70:0),player.r);
        var qaTrafficStops=!!qaBlock&&trafficBlockedByWantedRoadblock({axis:'v',x:qaBlock.x+27,y:qaBlock.y-100},1);
        var qaTrafficOffLane=!!qaBlock&&!trafficBlockedByWantedRoadblock({axis:'v',x:qaBlock.x+80,y:qaBlock.y-100},1);
        updateWantedRoadblocks(.016);
        var qaCooldownRespected=wantedRoadblocks.length===qaBlockCount;
        wantedRoadblocks=[];wantedRoadblockTimer=0;
        for(var q5=0;q5<4;q5++){wantedLevel=5;updateWantedRoadblocks(.016);wantedRoadblockTimer=0;}
        var qaFiveStarCount=wantedRoadblocks.length,qaFiveStarSpaced=wantedRoadblocks.length===3&&Math.hypot(wantedRoadblocks[0].x-wantedRoadblocks[1].x,wantedRoadblocks[0].y-wantedRoadblocks[1].y)>=260&&Math.hypot(wantedRoadblocks[1].x-wantedRoadblocks[2].x,wantedRoadblocks[1].y-wantedRoadblocks[2].y)>=260;
        wantedRoadblocks=[];wantedRoadblockTimer=0;player.x=9000;player.y=1500;player.dir=Math.PI/2;wantedLevel=5;updateWantedRoadblocks(.016);
        var qaForestRejected=wantedRoadblocks.length===0;
        wantedRoadblocks=[{x:5000,y:5000,axis:'vertical',length:92,depth:15,life:30,maxLife:30,hp:100}];var qaRamBlock=wantedRoadblocks[0];inventory.mounted='car';var qaRamHits=0;for(var qrh=0;qrh<3;qrh++){qaRamBlock.nextRamAt=0;if(damageWantedRoadblockAt(qaRamBlock.x,qaRamBlock.y,player.r,45))qaRamHits++;}var qaRamBreaks=qaRamHits===3&&wantedRoadblocks.length===0;inventory.mounted=qaOldBlocks.mounted;wantedRoadblocks=[];
        wantedLevel=0;updateWantedRoadblocks(.016);
        window.__AH_LAST_WANTED_ROADBLOCK_QA__={spawned:!!qaBlock,count:qaBlockCount,axis:qaBlock?qaBlock.axis:null,ahead:!!qaBlock&&(qaBlock.y-player.y)*(Math.sin(player.dir)>=0?1:-1)>340,collision:qaCenterBlocked,sideGap:qaSideOpen,trafficStops:qaTrafficStops,trafficOffLanePasses:qaTrafficOffLane,clearedOnWantedEnd:wantedRoadblocks.length===0,life:qaBlock?qaBlock.life:0,roadClear:!!qaBlock&&wantedRoadblockRoadClear(qaBlock.x,qaBlock.y,qaBlock.axis,qaBlock.length),directions:qaDirections,cooldownRespected:qaCooldownRespected,fiveStarCount:qaFiveStarCount,fiveStarSpaced:qaFiveStarSpaced,forestRejected:qaForestRejected,ramHits:qaRamHits,ramBreaksThrough:qaRamBreaks};
        wantedRoadblocks=qaOldBlocks.blocks;wantedRoadblockTimer=qaOldBlocks.timer;player.x=qaOldBlocks.x;player.y=qaOldBlocks.y;player.dir=qaOldBlocks.dir;wantedLevel=qaOldBlocks.level;inventory.mounted=qaOldBlocks.mounted;
      } else if (action === 'wanted-vehicle-intercept') {
        var qaOldIntercept={x:player.x,y:player.y,dir:player.dir,speed:player.speed,mounted:inventory.mounted,model:inventory.mountedModelId,level:wantedLevel,heat:wantedHeat,crimeX:wantedCrimeX,crimeY:wantedCrimeY,lastX:wantedLastSeenX,lastY:wantedLastSeenY,lost:wantedLostSeconds,evidence:wantedEvidence,notified:wantedSearchNotified,high:wantedHighPursuit,police:policeUnits,spawn:policeSpawnTimer,progress:arrestProgress,cooldown:arrestCooldown,opened:playerOpenedFire,mask:campaignMaskOn};
        var qaInterceptPos=null;
        for(var qix=1200;qix<WORLD_W-1200&&!qaInterceptPos;qix+=240)for(var qiy=1200;qiy<WORLD_H-1200&&!qaInterceptPos;qiy+=240){
          if(!collidesWithBuilding(qix,qiy,22)&&!collidesWithBuilding(qix-220,qiy,16)&&hasWantedLineOfSight(qix-220,qiy,qix,qiy))qaInterceptPos={x:qix,y:qiy};
        }
        if(!qaInterceptPos)throw new Error('No clear road segment for police vehicle-intercept QA');
        player.x=qaInterceptPos.x;player.y=qaInterceptPos.y;player.dir=0;inventory.mounted='car';inventory.mountedModelId=1;campaignMaskOn=false;
        wantedLevel=4;wantedHeat=Date.now();wantedCrimeX=player.x;wantedCrimeY=player.y;wantedLastSeenX=player.x;wantedLastSeenY=player.y;wantedLostSeconds=0;wantedEvidence={clothes:getWantedClothingSignature(),vehicle:'car|1|'};wantedSearchNotified=false;wantedHighPursuit=true;playerOpenedFire=false;policeUnits=[{x:player.x-220,y:player.y,r:12,attack:0,hp:100,maxHp:100,sightCheckTimer:0}];policeSpawnTimer=20;arrestProgress=0;arrestCooldown=0;
        var qaInterceptCop=policeUnits[0],qaInterceptStartX=qaInterceptCop.x;updateWantedPolice(.1);
        window.__AH_LAST_WANTED_VEHICLE_INTERCEPT_QA__={active:!!qaInterceptCop.intercepting,targetAhead:qaInterceptCop.interceptTargetX>player.x+80,accelerated:qaInterceptCop.x>qaInterceptStartX,lead:Math.round((qaInterceptCop.interceptTargetX||player.x)-player.x),speed:Math.round((92+wantedLevel*17)*1.18)};
        player.x=qaOldIntercept.x;player.y=qaOldIntercept.y;player.dir=qaOldIntercept.dir;player.speed=qaOldIntercept.speed;inventory.mounted=qaOldIntercept.mounted;inventory.mountedModelId=qaOldIntercept.model;wantedLevel=qaOldIntercept.level;wantedHeat=qaOldIntercept.heat;wantedCrimeX=qaOldIntercept.crimeX;wantedCrimeY=qaOldIntercept.crimeY;wantedLastSeenX=qaOldIntercept.lastX;wantedLastSeenY=qaOldIntercept.lastY;wantedLostSeconds=qaOldIntercept.lost;wantedEvidence=qaOldIntercept.evidence;wantedSearchNotified=qaOldIntercept.notified;wantedHighPursuit=qaOldIntercept.high;policeUnits=qaOldIntercept.police;policeSpawnTimer=qaOldIntercept.spawn;arrestProgress=qaOldIntercept.progress;arrestCooldown=qaOldIntercept.cooldown;playerOpenedFire=qaOldIntercept.opened;campaignMaskOn=qaOldIntercept.mask;updateArrestCountdownHud(arrestProgress);
      } else if (action === 'civilian-witness-report') {
        var qaWitnessOld={x:player.x,y:player.y,level:wantedLevel,heat:wantedHeat,crimeX:wantedCrimeX,crimeY:wantedCrimeY,lastX:wantedLastSeenX,lastY:wantedLastSeenY,lost:wantedLostSeconds,evidence:wantedEvidence,high:wantedHighPursuit,opened:playerOpenedFire,civilians:civilianNPCs,ai:civilianAiAccumulator,stream:civilianStreamTimer,toastAt:civilianWitnessToastAt,profileWitnesses:campaignCriminalProfile?campaignCriminalProfile.witnesses:0,profileHighest:campaignCriminalProfile?campaignCriminalProfile.highestWanted:0,mask:campaignMaskOn,maskCrime:campaignMaskCrimeActive};
        var qaWitnessPos=null;for(var qwi=900;qwi<WORLD_W-900&&!qaWitnessPos;qwi+=180)for(var qwj=900;qwj<WORLD_H-900&&!qaWitnessPos;qwj+=180){if(!collidesWithBuilding(qwi,qwj,20)&&!collidesWithBuilding(qwi+80,qwj,12)&&hasWantedLineOfSight(qwi+80,qwj,qwi,qwj))qaWitnessPos={x:qwi,y:qwj};}
        if(!qaWitnessPos)throw new Error('No clear location for civilian witness QA');
        player.x=qaWitnessPos.x;player.y=qaWitnessPos.y;wantedLevel=0;wantedHeat=0;wantedEvidence=null;wantedHighPursuit=false;wantedLostSeconds=0;playerOpenedFire=true;wantedViolenceUntil=Date.now()+12000;civilianNPCs=[{id:990001,x:player.x+80,y:player.y,dead:false,panic:0,dir:Math.PI,reportCooldown:0,armed:false,crossing:null,behavior:0,behaviorTimer:20,moveTimer:5,moving:false,reactTimer:0,homeX:player.x+80,homeY:player.y}];civilianAiAccumulator=0;civilianStreamTimer=10;civilianWitnessToastAt=0;updateCivilianNPCs(.1);
        window.__AH_LAST_CIVILIAN_WITNESS_QA__={reported:wantedLevel===1&&civilianNPCs[0].reportCooldown>0,panic:civilianNPCs[0].panic>0,wanted:wantedLevel,reportCooldown:civilianNPCs[0].reportCooldown};
        player.x=qaWitnessOld.x;player.y=qaWitnessOld.y;wantedLevel=qaWitnessOld.level;wantedHeat=qaWitnessOld.heat;wantedCrimeX=qaWitnessOld.crimeX;wantedCrimeY=qaWitnessOld.crimeY;wantedLastSeenX=qaWitnessOld.lastX;wantedLastSeenY=qaWitnessOld.lastY;wantedLostSeconds=qaWitnessOld.lost;wantedEvidence=qaWitnessOld.evidence;wantedHighPursuit=qaWitnessOld.high;playerOpenedFire=qaWitnessOld.opened;civilianNPCs=qaWitnessOld.civilians;civilianAiAccumulator=qaWitnessOld.ai;civilianStreamTimer=qaWitnessOld.stream;civilianWitnessToastAt=qaWitnessOld.toastAt;campaignMaskOn=qaWitnessOld.mask;campaignMaskCrimeActive=qaWitnessOld.maskCrime;if(campaignCriminalProfile){campaignCriminalProfile.witnesses=qaWitnessOld.profileWitnesses;campaignCriminalProfile.highestWanted=qaWitnessOld.profileHighest;}
      } else if (action === 'wanted-cruiser-pursuit') {
        var qaCruiserOld={x:player.x,y:player.y,dir:player.dir,mounted:inventory.mounted,model:inventory.mountedModelId,level:wantedLevel,heat:wantedHeat,crimeX:wantedCrimeX,crimeY:wantedCrimeY,lastX:wantedLastSeenX,lastY:wantedLastSeenY,lost:wantedLostSeconds,evidence:wantedEvidence,notified:wantedSearchNotified,high:wantedHighPursuit,police:policeUnits,spawn:policeSpawnTimer,patrolSpawn:wantedPatrolSpawnTimer,trafficPolice:trafficPolice,trafficCars:trafficCars,trafficAccumulator:trafficSimulationAccumulator,trafficLevel:save.settings.trafficLevel,progress:arrestProgress,cooldown:arrestCooldown,opened:playerOpenedFire,mask:campaignMaskOn};
        var qaCruiserPos=null;
        for(var qcix=900;qcix<WORLD_W-900&&!qaCruiserPos;qcix+=180)for(var qciy=900;qciy<WORLD_H-900&&!qaCruiserPos;qciy+=180){if(!collidesWithBuilding(qcix,qciy,22)&&!collidesWithBuilding(qcix-360,qciy,18)&&!collidesWithBuilding(qcix-220,qciy,16)&&hasWantedLineOfSight(qcix-220,qciy,qcix,qciy))qaCruiserPos={x:qcix,y:qciy};}
        if(!qaCruiserPos)throw new Error('No clear location for wanted cruiser pursuit QA');
        player.x=qaCruiserPos.x;player.y=qaCruiserPos.y;player.dir=0;inventory.mounted='car';inventory.mountedModelId=1;campaignMaskOn=false;
        wantedLevel=4;wantedHeat=Date.now();wantedCrimeX=player.x;wantedCrimeY=player.y;wantedLastSeenX=player.x;wantedLastSeenY=player.y;wantedLostSeconds=0;wantedEvidence=null;wantedSearchNotified=false;wantedHighPursuit=true;playerOpenedFire=false;policeUnits=[{x:player.x-220,y:player.y,r:12,attack:0,hp:100,maxHp:100,sightCheckTimer:0}];policeSpawnTimer=20;wantedPatrolSpawnTimer=0;arrestProgress=0;arrestCooldown=0;save.settings.trafficLevel='off';trafficPolice=[];trafficCars=[];trafficSimulationAccumulator=0;
        updateWantedPolice(.1);var qaCruisersSpawned=trafficPolice.filter(function(p){return !!p.wantedPursuit;}).length,qaCruiserStart=qaCruisersSpawned?{x:trafficPolice.filter(function(p){return p.wantedPursuit;})[0].x,y:trafficPolice.filter(function(p){return p.wantedPursuit;})[0].y}:null;updateTraffic(.1);var qaCruiserAfter=trafficPolice.filter(function(p){return p.wantedPursuit;})[0]||null;
        window.__AH_LAST_WANTED_CRUISER_QA__={spawned:qaCruisersSpawned>0,moved:!!qaCruiserAfter&&!!qaCruiserStart&&Math.hypot(qaCruiserAfter.x-qaCruiserStart.x,qaCruiserAfter.y-qaCruiserStart.y)>.1,retainedWhenTrafficEmpty:!!qaCruiserAfter,position:qaCruiserAfter?{x:Math.round(qaCruiserAfter.x),y:Math.round(qaCruiserAfter.y)}:null};
        player.x=qaCruiserOld.x;player.y=qaCruiserOld.y;player.dir=qaCruiserOld.dir;inventory.mounted=qaCruiserOld.mounted;inventory.mountedModelId=qaCruiserOld.model;wantedLevel=qaCruiserOld.level;wantedHeat=qaCruiserOld.heat;wantedCrimeX=qaCruiserOld.crimeX;wantedCrimeY=qaCruiserOld.crimeY;wantedLastSeenX=qaCruiserOld.lastX;wantedLastSeenY=qaCruiserOld.lastY;wantedLostSeconds=qaCruiserOld.lost;wantedEvidence=qaCruiserOld.evidence;wantedSearchNotified=qaCruiserOld.notified;wantedHighPursuit=qaCruiserOld.high;policeUnits=qaCruiserOld.police;policeSpawnTimer=qaCruiserOld.spawn;wantedPatrolSpawnTimer=qaCruiserOld.patrolSpawn;trafficPolice=qaCruiserOld.trafficPolice;trafficCars=qaCruiserOld.trafficCars;trafficSimulationAccumulator=qaCruiserOld.trafficAccumulator;save.settings.trafficLevel=qaCruiserOld.trafficLevel;arrestProgress=qaCruiserOld.progress;arrestCooldown=qaCruiserOld.cooldown;playerOpenedFire=qaCruiserOld.opened;campaignMaskOn=qaCruiserOld.mask;updateArrestCountdownHud(arrestProgress);
      } else if (action === 'wanted-line-of-sight') {
        var qaSightBuilding=buildings.filter(function(b){return b&&Number(b.w)>60&&Number(b.h)>60&&b.x>300&&b.x+b.w<WORLD_W-300;}).sort(function(a,b){return (b.w*b.h)-(a.w*a.h);})[0];
        if(!qaSightBuilding)throw new Error('No suitable building for wanted line-of-sight QA');
        var qaSightY=qaSightBuilding.y+qaSightBuilding.h/2,qaSightBlocked=!hasWantedLineOfSight(qaSightBuilding.x-250,qaSightY,qaSightBuilding.x+qaSightBuilding.w+250,qaSightY);
        window.__AH_LAST_WANTED_SIGHT_QA__={blocked:qaSightBlocked,building:{x:Math.round(qaSightBuilding.x),y:Math.round(qaSightBuilding.y),w:Math.round(qaSightBuilding.w),h:Math.round(qaSightBuilding.h)}};
      } else if (action === 'wanted-mask-evasion') {
        var qaOldMaskState={level:wantedLevel,heat:wantedHeat,lost:wantedLostSeconds,evidence:wantedEvidence,notified:wantedSearchNotified,high:wantedHighPursuit,police:policeUnits,spawn:policeSpawnTimer,progress:arrestProgress,opened:playerOpenedFire,mask:campaignMaskOn,maskCrime:campaignMaskCrimeActive};
        wantedLevel=1;wantedHeat=Date.now()-15000;wantedLostSeconds=5;wantedEvidence=null;wantedSearchNotified=false;wantedHighPursuit=false;policeUnits=[];policeSpawnTimer=20;arrestProgress=0;playerOpenedFire=false;campaignMaskOn=false;campaignMaskCrimeActive=true;
        toggleCampaignMask();toggleCampaignMask();var earlyMaskPreserved=wantedLevel===1&&!campaignMaskOn&&campaignMaskCrimeActive;
        campaignMaskOn=true;wantedLostSeconds=12;toggleCampaignMask();var delayedMaskClear=wantedLevel===0&&!campaignMaskOn&&!campaignMaskCrimeActive;
        wantedLevel=qaOldMaskState.level;wantedHeat=qaOldMaskState.heat;wantedLostSeconds=qaOldMaskState.lost;wantedEvidence=qaOldMaskState.evidence;wantedSearchNotified=qaOldMaskState.notified;wantedHighPursuit=qaOldMaskState.high;policeUnits=qaOldMaskState.police;policeSpawnTimer=qaOldMaskState.spawn;arrestProgress=qaOldMaskState.progress;playerOpenedFire=qaOldMaskState.opened;campaignMaskOn=qaOldMaskState.mask;campaignMaskCrimeActive=qaOldMaskState.maskCrime;updateArrestCountdownHud(arrestProgress);updateWeaponWheelUI();
        window.__AH_LAST_WANTED_MASK_QA__={earlyMaskPreserved:earlyMaskPreserved,delayedMaskClear:delayedMaskClear};
      } else if (action === 'wanted-search') {
        var qaOldWanted={level:wantedLevel,heat:wantedHeat,crimeX:wantedCrimeX,crimeY:wantedCrimeY,lastX:wantedLastSeenX,lastY:wantedLastSeenY,lost:wantedLostSeconds,evidence:wantedEvidence,notified:wantedSearchNotified,police:policeUnits,spawn:policeSpawnTimer,progress:arrestProgress,opened:playerOpenedFire};
        wantedLevel=1;wantedHeat=Date.now()-4000;wantedCrimeX=player.x-1200;wantedCrimeY=player.y-1200;wantedLastSeenX=player.x-850;wantedLastSeenY=player.y-850;wantedLostSeconds=4;wantedEvidence=null;wantedSearchNotified=false;policeUnits=[{x:wantedLastSeenX,y:wantedLastSeenY,r:12,attack:0,hp:100,maxHp:100}];policeSpawnTimer=20;arrestProgress=0;playerOpenedFire=false;updateWantedPolice(0.016);
        window.__AH_LAST_WANTED_SEARCH_QA__={searching:policeUnits.some(function(c){return !!c.searching;}),searchingUnits:policeUnits.filter(function(c){return !!c.searching;}).length,crimeScene:{x:wantedCrimeX,y:wantedCrimeY}};
        wantedLevel=qaOldWanted.level;wantedHeat=qaOldWanted.heat;wantedCrimeX=qaOldWanted.crimeX;wantedCrimeY=qaOldWanted.crimeY;wantedLastSeenX=qaOldWanted.lastX;wantedLastSeenY=qaOldWanted.lastY;wantedLostSeconds=qaOldWanted.lost;wantedEvidence=qaOldWanted.evidence;wantedSearchNotified=qaOldWanted.notified;policeUnits=qaOldWanted.police;policeSpawnTimer=qaOldWanted.spawn;arrestProgress=qaOldWanted.progress;playerOpenedFire=qaOldWanted.opened;updateArrestCountdownHud(arrestProgress);
      } else if (action === 'wanted-arrest-los') {
        var qaOldArrestLos={x:player.x,y:player.y,level:wantedLevel,heat:wantedHeat,crimeX:wantedCrimeX,crimeY:wantedCrimeY,lastX:wantedLastSeenX,lastY:wantedLastSeenY,lost:wantedLostSeconds,evidence:wantedEvidence,notified:wantedSearchNotified,high:wantedHighPursuit,police:policeUnits,spawn:policeSpawnTimer,progress:arrestProgress,cooldown:arrestCooldown,opened:playerOpenedFire,hp:player.hp};
        var qaArrestBuilding=buildings.filter(function(b){return b&&Number(b.w)>60&&Number(b.h)>60&&b.x>300&&b.x+b.w<WORLD_W-300;}).sort(function(a,b){return (b.w*b.h)-(a.w*a.h);})[0];
        if(!qaArrestBuilding)throw new Error('No suitable building for wanted arrest visibility QA');
        var qaArrestY=qaArrestBuilding.y+qaArrestBuilding.h/2,qaArrestPlayerX=qaArrestBuilding.x+qaArrestBuilding.w+55,qaArrestCopX=qaArrestBuilding.x-55;
        player.x=qaArrestPlayerX;player.y=qaArrestY;wantedLevel=1;wantedHeat=Date.now()-4000;wantedCrimeX=player.x;wantedCrimeY=player.y;wantedLastSeenX=player.x;wantedLastSeenY=player.y;wantedLostSeconds=0;wantedEvidence=null;wantedSearchNotified=false;wantedHighPursuit=false;playerOpenedFire=false;policeUnits=[{x:qaArrestCopX,y:qaArrestY,r:12,attack:0,hp:100,maxHp:100,sightCheckTimer:0}];policeSpawnTimer=20;arrestProgress=9.9;arrestCooldown=0;
        var qaArrestLosBlocked=!hasWantedLineOfSight(qaArrestCopX,qaArrestY,player.x,player.y);updateWantedPolice(0.1);
        window.__AH_LAST_WANTED_ARREST_LOS_QA__={blocked:qaArrestLosBlocked,wanted:wantedLevel,progress:arrestProgress,playerX:player.x,playerY:player.y,building:{x:qaArrestBuilding.x,y:qaArrestBuilding.y,w:qaArrestBuilding.w,h:qaArrestBuilding.h}};
        player.x=qaOldArrestLos.x;player.y=qaOldArrestLos.y;wantedLevel=qaOldArrestLos.level;wantedHeat=qaOldArrestLos.heat;wantedCrimeX=qaOldArrestLos.crimeX;wantedCrimeY=qaOldArrestLos.crimeY;wantedLastSeenX=qaOldArrestLos.lastX;wantedLastSeenY=qaOldArrestLos.lastY;wantedLostSeconds=qaOldArrestLos.lost;wantedEvidence=qaOldArrestLos.evidence;wantedSearchNotified=qaOldArrestLos.notified;wantedHighPursuit=qaOldArrestLos.high;policeUnits=qaOldArrestLos.police;policeSpawnTimer=qaOldArrestLos.spawn;arrestProgress=qaOldArrestLos.progress;arrestCooldown=qaOldArrestLos.cooldown;playerOpenedFire=qaOldArrestLos.opened;player.hp=qaOldArrestLos.hp;updateArrestCountdownHud(arrestProgress);
      } else if (action === 'facility-safe-zone') {
        var qaFacilityOld={x:player.x,y:player.y,hp:player.hp,armor:player.armor};
        player.armor=0;player.hp=80;movePlayerToFacility(HOSPITAL_POINT);applyLocalDamage(12);var hospitalProtected=player.hp===80;
        player.hp=80;movePlayerToFacility(POLICE_STATION_POINT);applyLocalDamage(12);var stationProtected=player.hp===80;
        window.__AH_LAST_FACILITY_SAFE_ZONE_QA__={hospitalProtected:hospitalProtected,stationProtected:stationProtected,hospitalRadius:Math.hypot(player.x-HOSPITAL_POINT.x,player.y-HOSPITAL_POINT.y)};
        player.x=qaFacilityOld.x;player.y=qaFacilityOld.y;player.hp=qaFacilityOld.hp;player.armor=qaFacilityOld.armor;updateArrestCountdownHud(arrestProgress);
      } else if (action === 'force-arrest') {
        wantedLevel=1;wantedHeat=Date.now();playerOpenedFire=true;policeUnits.length=0;
        policeUnits.push({x:player.x+8,y:player.y+8,r:12,attack:0});arrestProgress=9.9;arrestCooldown=0;
        var qaCoinsBefore=save.coins;updateWantedPolice(0.2);
        window.__AH_LAST_ARREST_QA__={wanted:wantedLevel,coinsBefore:qaCoinsBefore,coinsAfter:save.coins,x:player.x,y:player.y,station:{x:POLICE_STATION_POINT.x,y:POLICE_STATION_POINT.y},hp:player.hp,progress:arrestProgress};
      } else if (action === 'yeti-trigger-gating') {
        var gateOldAccepted=campaignMissionAccepted,gateOldX=player.x,gateOldY=player.y,gateOldMoving=player.isMoving;
        yetiStory.stage=0;yetiStory.clues=[false,false,false];yetiStory.dialog=false;yetiStory.trapSceneShown=false;closeYetiDialog();setYetiStage(0);
        campaignMissionAccepted=true;player.x=8800;player.y=1900;player.isMoving=true;updateYetiStory();var blockedByActiveMission=yetiStory.stage===0;
        campaignMissionAccepted=false;player.x=8400;player.y=1900;updateYetiStory();var blockedAtEntrance=yetiStory.stage===0;
        player.x=8800;player.y=1900;updateYetiStory();var triggeredDeeper=yetiStory.stage===1;
        closeYetiDialog();yetiStory.stage=0;yetiStory.dialog=false;yetiStory.clues=[false,false,false];yetiStory.trapSceneShown=false;setYetiStage(0);updateYetiObjective();
        campaignMissionAccepted=gateOldAccepted;player.x=gateOldX;player.y=gateOldY;player.isMoving=gateOldMoving;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
        window.__AH_LAST_YETI_GATE_QA__={blockedByActiveMission:blockedByActiveMission,blockedAtEntrance:blockedAtEntrance,triggeredDeeper:triggeredDeeper};
      } else if (action === 'yeti-reset') {
        yetiStory.stage=0;yetiStory.clues=[false,false,false];yetiStory.dialog=false;yetiStory.trapSceneShown=false;
        closeYetiDialog();setYetiStage(0);updateYetiObjective();
      } else if (action === 'yeti-trigger') {
        campaignMissionAccepted=false;player.x=8800;player.y=1900;player.isMoving=true;updateYetiStory();player.isMoving=false;
      } else if (action === 'yeti-talk') {
        player.x=yetiHunter.x;player.y=yetiHunter.y;updateYetiStory();yetiTalk();
      } else if (action === 'yeti-clues') {
        for(var yi=0;yi<yetiClueSpots.length;yi++){player.x=yetiClueSpots[yi].x;player.y=yetiClueSpots[yi].y;updateYetiStory();}
      } else if (action === 'yeti-cave') {
        player.x=yetiCave.x;player.y=yetiCave.y;updateYetiStory();
      } else if (action === 'yeti-alternate-ending') {
        yetiStory.stage=5;yetiStory.dialog=false;yetiStory.trapSceneShown=true;finishYetiChoice('hunter');player.x=9000;player.y=1500;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));updateYetiCreature(0.25);
      } else if (action === 'audit-city-geometry') {
        var qaOverlapCount=0,qaRoadCount=0,qaForestCount=0,qaRoadBuildings=[],qaOverlapPairs=[];
        for(var qbi=0;qbi<buildings.length;qbi++){
          var qb=buildings[qbi];
          if(!isCoopMode&&qb.x+qb.w>8200&&qb.y<2350)qaForestCount++;
          var qMajor=TRAFFIC_ROADS.some(function(v){return qb.x<v+150&&qb.x+qb.w>v-150||qb.y<v+150&&qb.y+qb.h>v-150;});
          var qMinor=TRAFFIC_ROADS.some(function(v){return [v+720,v+1460].some(function(r){return qb.x<r+70&&qb.x+qb.w>r-70||qb.y<r+70&&qb.y+qb.h>r-70;});});
          if(qMajor||qMinor){qaRoadCount++;qaRoadBuildings.push({x:qb.x,y:qb.y,w:qb.w,h:qb.h,type:qb.buildingType||'special',playerHome:!!qb.isPlayerHome,facility:qb.isFacility||null,missionWarehouse:!!qb.isMissionWarehouse,abandoned:!!qb.isAbandonedMissionSite,major:!!qMajor,minor:!!qMinor});}
          for(var qbj=qbi+1;qbj<buildings.length;qbj++){var qo=buildings[qbj];if(qb.x<qo.x+qo.w-1&&qb.x+qb.w>qo.x+1&&qb.y<qo.y+qo.h-1&&qb.y+qb.h>qo.y+1){qaOverlapCount++;if(qaOverlapPairs.length<12)qaOverlapPairs.push({a:{x:Math.round(qb.x),y:Math.round(qb.y),w:Math.round(qb.w),h:Math.round(qb.h),type:qb.buildingType||'special'},b:{x:Math.round(qo.x),y:Math.round(qo.y),w:Math.round(qo.w),h:Math.round(qo.h),type:qo.buildingType||'special'}});}}
        }
        window.__AH_LAST_CITY_GEOMETRY_QA__={buildings:buildings.length,overlaps:qaOverlapCount,overlapPairs:qaOverlapPairs,roadIntersections:qaRoadCount,roadBuildings:qaRoadBuildings,forestIntersections:qaForestCount,world:{width:WORLD_W,height:WORLD_H}};
      } else if (action === 'parked-car-theft') {
        var qaOldX=player.x,qaOldY=player.y,qaOldMounted=inventory.mounted,qaOldModel=inventory.mountedModelId;
        var qaFixtureCar={x:Math.min(WORLD_W-500,Math.max(5600,player.x+380)),y:Math.min(WORLD_H-500,Math.max(5200,player.y+380)),dir:0,type:'car',modelId:0,stolen:false,__ahQaFixture:true};
        cityParkedCars.push(qaFixtureCar);rebuildWorldStream();player.x=qaFixtureCar.x;player.y=qaFixtureCar.y;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));updateWorldStreaming();inventory.mounted=null;inventory.mountedModelId=0;toggleVehicleAction();
        var qaVisibleParked=worldStreamVisible('cityParkedCars');window.__AH_LAST_PARKED_THEFT_QA__={removed:cityParkedCars.indexOf(qaFixtureCar)<0,markedStolen:!!qaFixtureCar.stolen,mounted:inventory.mounted,staleVisible:qaVisibleParked.some(function(v){return v===qaFixtureCar&&!v.stolen;})};
        cityParkedCars=cityParkedCars.filter(function(v){return v!==qaFixtureCar;});inventory.mounted=qaOldMounted;inventory.mountedModelId=qaOldModel;player.x=qaOldX;player.y=qaOldY;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));rebuildWorldStream();updateWorldStreaming();refreshInventoryUI();
      } else if (action === 'forest-traffic-retention') {
        var qaOldPlayerX=player.x,qaOldPlayerY=player.y,qaOldTraffic=trafficCars,qaOldPolice=trafficPolice;
        trafficCars=[{x:5000,y:3600,axis:'h',dir:0,moveDir:1,speed:120,cruiseSpeed:120,crashTimer:0,incidentCooldown:999}];trafficPolice=[];player.x=9000;player.y=1500;updateTraffic(0.05);
        window.__AH_LAST_FOREST_TRAFFIC_QA__={retained:trafficCars.length===1&&trafficCars[0].x>5000,remaining:trafficCars.length};
        trafficCars=qaOldTraffic;trafficPolice=qaOldPolice;player.x=qaOldPlayerX;player.y=qaOldPlayerY;
      } else if (action === 'clear-fixtures') {
        enemies = enemies.filter(function (enemy) { return !enemy.__ahQaFixture; });
        cityParkedCars = cityParkedCars.filter(function (vehicle) { return !vehicle.__ahQaFixture; });
        wantedLevel = 0; wantedHeat = 0; playerOpenedFire = false; wantedHighPursuit=false; wantedEvidence=null; wantedSearchNotified=false; wantedLostSeconds=0; policeUnits.length = 0;
        arrestProgress = 0; updateArrestCountdownHud(0); updateWorldStreaming();
      } else {
        throw new Error('Unknown QA action: ' + action);
      }
      return window.__AH_TEST_BRIDGE__();
    };
  }
})();


// QA regression suite sync: city geometry, mission flow, vehicle theft and forest systems.
// Final QA sync: Yeti gating, mission pause, extraction marker, city geometry and loot.
