    if (player.hp <= 0) return false;
    for (var i = 0; i < bushes.length; i++) {
      var b = bushes[i];
      var dx = player.x - b.x, dy = player.y - b.y;
      if (dx*dx + dy*dy < b.r * b.r * 0.81) return true;
    }
    return false;
  }
  function lerpAngle(a, b, t) {
    var diff = b - a;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
  function addFloatText(x, y, text, color) {
    floatTexts.push({ x:x, y:y, text:text, color:color, life:1.3, maxLife:1.3, vy:-55 });
  }
  function addBloodPool(x,y,isBoss) {
    x=Number(x);y=Number(y);if(!Number.isFinite(x)||!Number.isFinite(y))return;
    bloodPools.push({x:x,y:y,boss:!!isBoss,createdAt:Date.now()});
    if(bloodPools.length>40)bloodPools.shift();
  }
  function addParticles(x, y, color, count, speed) {
    for (var i = 0; i < count; i++) {
      var a = Math.random() * Math.PI * 2;
      var s = speed * (0.5 + Math.random() * 0.5);
      var life = 0.4 + Math.random() * 0.4;
      particles.push({ x:x, y:y, vx:Math.cos(a)*s, vy:Math.sin(a)*s,
        life:life, maxLife:life, color:color, size:2+Math.random()*3 });
    }
    // Ограничиваем число короткоживущих эффектов, чтобы перестрелки не просаживали FPS.
    if (particles.length > 420) particles.splice(0, particles.length - 420);
  }
  function awardEnemyExperience(isBoss) {
    if (isCoopMode) {
      if (socket && socket.connected && isWorldHost) socket.emit('enemyDefeated', { boss: !!isBoss });
      return;
    }
    apiRequest('/api/progress/award', 'POST', { kind: isBoss ? 'boss' : 'bot' }).then(function(result) {
      if (result && result.profile) {
        applyServerProfile(result.profile);
        updateMenuInfo();
        if (result.awardedExp) toast('+' + result.awardedExp + ' EXP · уровень ' + save.level);
      }
    }).catch(function(error) { console.warn('Не удалось сохранить EXP:', error); });
  }
  function handleEnemyDeath(e) {
    if (isCoopMode && !isWorldHost) { e.hp = 0; return; }
    var deathIndex = enemies.indexOf(e);
    var existingDeathLock = deathIndex >= 0 ? Number(enemyDeathLocks[deathIndex]) || 0 : 0;
    if (existingDeathLock > Date.now()) {
      e.hp = 0; e.respawnAt = existingDeathLock; e.state = 'idle';
      return;
    }
    awardEnemyExperience(!!e.isBoss);
    addBloodPool(e.x,e.y,!!e.isBoss);
    if(isCoopMode&&socket&&socket.connected&&isWorldHost)sendWorldAction('enemyBlood',{x:e.x,y:e.y,boss:!!e.isBoss});
    if (isCoopMode && socket && socket.connected) socket.emit('playerKill', { target: e.isBoss ? 'босса' : (e.nickname || 'бота') });
    if (e.isBoss) {
      e.respawnAt = Date.now() + BOSS_RESPAWN_TIME;
      if (deathIndex >= 0) enemyDeathLocks[deathIndex] = e.respawnAt;
      e.state = 'idle';
      save.totalKills++; markDirty();
      addParticles(e.x, e.y, '#c0392b', 30, 280);
      addParticles(e.x, e.y, '#ffd700', 20, 220);
      addParticles(e.x, e.y, '#8b0000', 15, 200);
      for (var k = 0; k < 18; k++) {
        groundCoins.push({
          x: e.x + (Math.random()-0.5)*100,
          y: e.y + (Math.random()-0.5)*100,
          value: 2 + Math.floor(Math.random()*4),
          life: 60
        });
      }
      toast('👑 Босс повержен! Новый через 60 сек.', false);
      return;
    }
    e.respawnAt = Date.now() + RESPAWN_TIME;
    if (deathIndex >= 0) enemyDeathLocks[deathIndex] = e.respawnAt;
    e.state = 'idle';
    save.totalKills++; markDirty();
    addParticles(e.x, e.y, '#c0392b', 12, 180);
    addParticles(e.x, e.y, '#ffd700', 6, 140);
    var numCoins = 1 + Math.floor(Math.random() * 3);
    for (var k = 0; k < numCoins; k++) {
      groundCoins.push({ x: e.x + (Math.random()-0.5)*45, y: e.y + (Math.random()-0.5)*45,
        value: 1 + Math.floor(Math.random()*3), life: 30 });
    }
  }
  function respawnEnemy(e) {
    var respawnIndex = enemies.indexOf(e);
    if (respawnIndex >= 0) delete enemyDeathLocks[respawnIndex];
    if (e.isBoss) {
      e.hp = e.maxHp; e.state = 'idle'; e.attackCooldown = 0; e.respawnAt = 0;
      for (var tries = 0; tries < 50; tries++) {
        var nx = Math.random()*WORLD_W, ny = Math.random()*WORLD_H;
        if (!inAnyBuilding(nx,ny,e.r+70) && !collidesWithBuilding(nx, ny, e.r + 10) && !isInSpawnSafeZone(nx, ny, e.r + 20) && Math.hypot(nx-player.x, ny-player.y) > 600) {
          e.x = nx; e.y = ny; e.lastSeenX = nx; e.lastSeenY = ny; break;
        }
      }
      toast('👑 Босс вернулся!', false);
      return;
    }
    e.hp = e.maxHp; e.state = 'idle'; e.attackCooldown = 0; e.respawnAt = 0;
    for (var tries = 0; tries < 30; tries++) {
      var nx = Math.random()*WORLD_W, ny = Math.random()*WORLD_H;
      if (!inAnyBuilding(nx,ny,e.r+70) && !collidesWithBuilding(nx, ny, e.r + 8) && !isInSpawnSafeZone(nx, ny, e.r + 20) && Math.hypot(nx-player.x, ny-player.y) > 400) {
        e.x = nx; e.y = ny; e.lastSeenX = nx; e.lastSeenY = ny; break;
      }
    }
  }
  function persistChestCosmetic(type,id){if(!authToken)return;apiRequest('/api/profile/unlock-cosmetic','POST',{type:type,id:id}).then(function(r){if(r.profile){applyServerProfile(r.profile);renderShop();}}).catch(function(e){console.warn('Не удалось сохранить награду сундука:',e);toast('Награда получена локально; серверное сохранение не удалось',true);});}
  function openChest(c, confirmed, serverRespawnAt) {
    if(isCoopMode&&!confirmed){requestCoopChest(chests.indexOf(c));return;}
    c.opened = true; c.respawnAt = Number(serverRespawnAt) || (c.rare ? Number.MAX_SAFE_INTEGER : (Date.now() + RESPAWN_TIME));
    if(!isCoopMode)sendWorldAction('chestOpened',{index:chests.indexOf(c),respawnAt:c.respawnAt});
    playChest(); addParticles(c.x, c.y, c.rare ? '#d88cff' : '#ffd700', c.rare ? 26 : 15, c.rare ? 220 : 160);
    var ammo = 6 + Math.floor(Math.random() * 8); player.ammo += ammo;
    var msgs = ['+' + ammo + ' патр.'];
    if (!inventory.pistol && Math.random() < (c.rare ? 0.85 : 0.32)) { inventory.pistol=true; player.hasRifle=true; player.ammo+=18; msgs.push('Пистолет'); }
    if (player.hp < player.maxHp && Math.random() < 0.55) { player.hp = Math.min(player.maxHp, player.hp + (c.rare?55:25)); msgs.push(c.rare?'+55 HP':'+25 HP'); playHeal(); }
    if (Math.random() < (c.rare ? 0.95 : 0.65)) { var cv = c.rare ? 60+Math.floor(Math.random()*91) : 5+Math.floor(Math.random()*11); save.coins += cv; markDirty(); msgs.push('+'+cv+' монет'); playCoin(); }
    if(c.rare){
      var lockedSkins=SKINS.filter(function(it){return it.id!=='default'&&save.unlockedSkins.indexOf(it.id)<0;});
      var lockedAuras=AURAS.filter(function(it){return it.id!=='none'&&save.unlockedAuras.indexOf(it.id)<0;});
      if(lockedSkins.length||lockedAuras.length){
        if(lockedSkins.length&&(lockedAuras.length===0||Math.random()<0.65)){var sk=lockedSkins[Math.floor(Math.random()*lockedSkins.length)];save.unlockedSkins.push(sk.id);msgs.push('🎁 Скин: '+sk.name);persistChestCosmetic('skin',sk.id);}
        else {var au=lockedAuras[Math.floor(Math.random()*lockedAuras.length)];save.unlockedAuras.push(au.id);msgs.push('✨ Аура: '+au.name);persistChestCosmetic('aura',au.id);}
        markDirty();
      } else {save.coins+=200;msgs.push('+200 монет (все скины и ауры открыты)');markDirty();}
    }
    addFloatText(c.x, c.y - 30, msgs.join(', '), c.rare?'#e7a5ff':'#ffd700');
    toast((c.rare?'💜 РЕДКИЙ СУНДУК: ':'📦 Сундук: ')+msgs.join(', '));
  }
  function updateEnvironment(dt) {
    // В коопе только ведущий продвигает часы и таймер погоды.
    // Остальные игроки получают единое состояние из worldState-снимков.
    if (!isCoopMode || isWorldHost) {
      var oldLabel = lastTimeLabel || getTimeOfDayLabel();
      dayPhase = (dayPhase + dt / DAY_CYCLE_DURATION) % 1;
      var newLabel = getTimeOfDayLabel();
      var gameHour = getGameHour(), hoursToChange, nextTimeMark;
      if (gameHour < 5) { hoursToChange = 5 - gameHour; nextTimeMark = 'утро'; }
      else if (gameHour < 11) { hoursToChange = 11 - gameHour; nextTimeMark = 'день'; }
      else if (gameHour < 17) { hoursToChange = 17 - gameHour; nextTimeMark = 'вечер'; }
      else if (gameHour < 22) { hoursToChange = 22 - gameHour; nextTimeMark = 'ночь'; }
      else { hoursToChange = (24 - gameHour) + 5; nextTimeMark = 'утро'; }
      if (hoursToChange <= 0.5 && timeWarningFor !== nextTimeMark) {
        timeWarningFor = nextTimeMark;
        toast('🕒 Скоро наступит: ' + nextTimeMark);
      }
      if (newLabel !== oldLabel) {
        timeWarningFor = '';
        toast('🕒 Наступило время: ' + newLabel.toLowerCase());
        lastTimeLabel = newLabel;
      }
      weatherTimer += dt;
      if (!weatherWarningShown && weatherTimer >= weatherDuration - 5) {
        weatherWarningShown = true;
        toast('🌦 Скоро изменится погода');
      }
      if (weatherTimer >= weatherDuration) {
        weatherTimer = 0;
        weatherDuration = 90 + Math.random() * 60;
        weatherWarningShown = false;
        var oldWeather = currentWeather;
        var arr = ['clear','clear','rain','rain','storm','fog','snow','sand'];
        currentWeather = arr[Math.floor(Math.random() * arr.length)];
        if (currentWeather !== oldWeather) toast('🌤 Погода изменилась: ' + getWeatherName());
      }
    }
    // Вспышки и вероятность попадания считаются отдельно для каждого игрока.
    if (currentWeather === 'storm') {
      if (lightningFlash <= 0 && Math.random() < dt * 0.4) {
        lightningFlash = 1; playThunder();
        if (player.hp > 0 && !adminState.godMode && Math.random() < 0.05) {
          player.hp = Math.max(0, player.hp - 50);
          lastDamageCause = 'молнии';
          player.damageFlash = 0.55;
          addParticles(player.x, player.y, '#fff3a6', 24, 230);
          addParticles(player.x, player.y, '#f5d76e', 14, 150);
          if(isCoopMode&&socket&&socket.connected)socket.emit('environmentDamage',{kind:'lightning'});
          playDamage();
          toast('⚡ В вас ударила молния: -50 HP', true);
        }
      }
    }
    if (lightningFlash > 0) lightningFlash -= dt * 3;
  }
  function getBrightness() { return (Math.cos(dayPhase * Math.PI * 2) + 1) / 2; }
  function getGameHour() { return (dayPhase * 24 + 12) % 24; }
  function formatGameTime() {
    var h = getGameHour(), hh = Math.floor(h), mm = Math.floor((h - hh) * 60);
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  function getTimeOfDayLabel() {
    var h = getGameHour();
    if (h >= 5 && h < 11) return 'Утро';
    if (h >= 11 && h < 17) return 'День';
    if (h >= 17 && h < 22) return 'Вечер';
    return 'Ночь';
  }
  function isNight() { return getBrightness() < 0.35; }

  var HOSPITAL_POINT={x:SPAWN_X-115,y:SPAWN_Y},POLICE_STATION_POINT={x:SPAWN_X+115,y:SPAWN_Y};
  function movePlayerToFacility(point){player.x=point.x;player.y=point.y;player.mounted=null;inventory.mounted=null;player.isMoving=false;player.dir=0;player.visualDir=0;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));}
  function showCampaignDeathScreen(){if(!campaignActive())return;var overlay=document.getElementById('campaignDeathOverlay');if(!overlay){overlay=document.createElement('div');overlay.id='campaignDeathOverlay';overlay.style.cssText='position:absolute;inset:0;z-index:151;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(5,8,10,.82);backdrop-filter:blur(5px);-webkit-backdrop-filter:blur(5px)';overlay.innerHTML='<div style="width:min(360px,92vw);padding:24px 20px;border:1px solid #b94d4d;border-radius:18px;background:linear-gradient(155deg,#292322,#111719);box-shadow:0 16px 48px #000b;text-align:center;color:#fff"><div style="font-size:48px">🚑</div><div style="font-size:27px;font-weight:900;color:#ff7770;margin:8px 0 10px">ТЫ РАНЕН</div><div id="campaignDeathCountdown" style="font-size:13px;color:#e5d6c6;margin-bottom:16px">Бригада доставит тебя в больницу…</div><button id="campaignDeathRespawnBtn" type="button" style="width:100%;min-height:48px;border:0;border-radius:11px;background:linear-gradient(135deg,#83c96d,#367b42);color:#fff;font-size:15px;font-weight:900">Очнуться в больнице</button><div style="font-size:11px;color:#aeb8b5;margin-top:12px">Деньги и сюжетный прогресс сохраняются</div></div>';(gameContainer||document.body).appendChild(overlay);document.getElementById('campaignDeathRespawnBtn').addEventListener('click',function(){respawnCampaignAtHospital();});}overlay.style.display='flex';updateCampaignDeathScreen();}
  function updateCampaignDeathScreen(){var overlay=document.getElementById('campaignDeathOverlay');if(!overlay||overlay.style.display==='none')return;var label=document.getElementById('campaignDeathCountdown'),left=Math.max(0,player.deathTimer-Date.now());if(label)label.textContent='Автоматическое лечение через '+(left/1000).toFixed(1)+' сек.';}
  function hideCampaignDeathScreen(){var overlay=document.getElementById('campaignDeathOverlay');if(overlay)overlay.style.display='none';}
  function respawnCampaignAtHospital(){hideCampaignDeathScreen();arrestProgress=0;updateArrestCountdownHud(0);campaignTaxi=null;campaignTaxiSelecting=false;hideCampaignTaxiBoard();var taxiOverlay=document.getElementById('fullMapOverlay');if(taxiOverlay)taxiOverlay.classList.remove('active');updateTaxiMapPanel();movePlayerToFacility(HOSPITAL_POINT);player.hp=player.maxHp;player.armor=Math.max(0,Math.min(25,player.armor||0));player.deathTimer=0;wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;policeUnits.length=0;policeSpawnTimer=0;arrestCooldown=0;inventory.selected=-1;player.hasRifle=false;refreshInventoryUI();gameInProgress=true;writeSave();toast('🏥 Ты очнулся в больнице безопасного района');}
  function arrestPlayerAtStation(){if(campaignActive()){campaignCriminalProfile.arrests++;markDirty();}arrestProgress=0;updateArrestCountdownHud(0);var fine=Math.min(save.coins,Math.max(50,Math.floor(save.coins*.10)));save.coins-=fine;markDirty();wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;wantedHighPursuit=false;campaignMaskCrimeActive=false;policeUnits.length=0;policeSpawnTimer=0;movePlayerToFacility(POLICE_STATION_POINT);player.hp=player.maxHp;player.armor=0;player.deathTimer=0;inventory.selected=-1;player.hasRifle=false;refreshInventoryUI();writeSave();toast('👮 Арестован. Доставлен в участок · штраф $'+fine,true);}
  function getWantedClothingSignature(){var c=sanitizeCharacter(save.character||CHARACTER_DEFAULTS);return [c.shirt,c.pants,c.hat,c.accessory].join('|');}
  function getWantedVehicleSignature(vehicle){var v=vehicle||(typeof campaignDrivenVehicle!=='undefined'&&campaignDrivenVehicle)||{};var type=inventory.mounted||v.type||'';if(!type)return '';return [type,String(v.modelId==null?inventory.mountedModelId||0:v.modelId),String(v.paint||inventory.carPaint||'')].join('|');}
  function captureWantedEvidence(){wantedEvidence={clothes:(!isCoopMode&&campaignMaskOn)?'':getWantedClothingSignature(),vehicle:getWantedVehicleSignature(),at:Date.now()};}
  function wantedEvidenceMatches(){if(!wantedEvidence)return true;var clothesMatch=!!wantedEvidence.clothes&&wantedEvidence.clothes===getWantedClothingSignature();var currentVehicle=getWantedVehicleSignature();var vehicleMatch=!!wantedEvidence.vehicle&&!!currentVehicle&&wantedEvidence.vehicle===currentVehicle;return clothesMatch||vehicleMatch;}
  function updateWantedEvidenceOnSight(){if(!wantedEvidence)captureWantedEvidence();if(!isCoopMode&&!campaignMaskOn)wantedEvidence.clothes=getWantedClothingSignature();var vehicle=getWantedVehicleSignature();if(vehicle)wantedEvidence.vehicle=vehicle;}
  function raiseWanted(amount,openedFire){var before=wantedLevel;wantedLevel=Math.max(0,Math.min(5,wantedLevel+Math.max(1,Math.floor(amount||1))));wantedHeat=Date.now();wantedCrimeX=player.x;wantedCrimeY=player.y;wantedLastSeenX=player.x;wantedLastSeenY=player.y;wantedLostSeconds=0;if(before===0&&wantedLevel>0){wantedHighPursuit=false;wantedSearchNotified=false;captureWantedEvidence();}else if(wantedEvidence){if(!isCoopMode&&!campaignMaskOn)wantedEvidence.clothes=getWantedClothingSignature();var currentVehicle=getWantedVehicleSignature();if(currentVehicle)wantedEvidence.vehicle=currentVehicle;wantedEvidence.at=Date.now();}if(wantedLevel>=3)wantedHighPursuit=true;if(campaignActive()&&campaignCriminalProfile)campaignCriminalProfile.highestWanted=Math.max(campaignCriminalProfile.highestWanted,wantedLevel);if(!isCoopMode&&campaignMaskOn)campaignMaskCrimeActive=true;if(openedFire){playerOpenedFire=true;wantedViolenceUntil=Date.now()+12000;}if(wantedLevel!==before)toast('🚨 Розыск: '+wantedLevel+' / 5 звёзд',true);}
  function updateArrestCountdownHud(progress){
    var el=document.getElementById('arrestCountdownHud');
    if(!el){
      el=document.createElement('div');el.id='arrestCountdownHud';
      el.style.cssText='display:none;position:absolute;left:50%;top:43%;transform:translate(-50%,-50%);z-index:48;padding:12px 20px;border:3px solid #e83e45;border-radius:12px;background:linear-gradient(90deg,rgba(190,28,42,.94),rgba(25,65,160,.94));color:#fff;font:bold 20px Arial;text-align:center;text-shadow:0 2px 4px #000;box-shadow:0 0 22px #e83e45aa;pointer-events:none;animation:arrestPulse .45s steps(2,end) infinite';
      var style=document.getElementById('arrestCountdownStyle');
      if(!style){style=document.createElement('style');style.id='arrestCountdownStyle';style.textContent='@keyframes arrestPulse{0%,100%{filter:brightness(1)}50%{filter:brightness(1.65);box-shadow:0 0 28px #438bff}}';document.head.appendChild(style);}
      (gameContainer||document.body).appendChild(el);
    }
    el.style.display=progress>0?'block':'none';
    if(progress>0)el.textContent='🚨 АРЕСТ · '+Math.max(0,10-progress).toFixed(1)+' сек.';
  }
  function hasWantedLineOfSight(ax,ay,bx,by){
    function crossesRect(x1,y1,x2,y2,r){
      var dx=x2-x1,dy=y2-y1,t0=0,t1=1;
      var p=[-dx,dx,-dy,dy],q=[x1-r.x,r.x+r.w-x1,y1-r.y,r.y+r.h-y1];
      for(var i=0;i<4;i++){
        if(Math.abs(p[i])<1e-9){if(q[i]<0)return false;}
        else{var t=q[i]/p[i];if(p[i]<0){if(t>t1)return false;if(t>t0)t0=t;}else{if(t<t0)return false;if(t<t1)t1=t;}}
      }
      return t0<=t1;
    }
    var minX=Math.min(ax,bx),maxX=Math.max(ax,bx),minY=Math.min(ay,by),maxY=Math.max(ay,by);
    for(var bi=0;bi<buildings.length;bi++){
      var b=buildings[bi];
      if(maxX<b.x||minX>b.x+b.w||maxY<b.y||minY>b.y+b.h)continue;
      if(crossesRect(ax,ay,bx,by,{x:b.x,y:b.y,w:b.w,h:b.h}))return false;
    }
    for(var si=0;si<shops.length;si++){
      var sh=shops[si],sr={x:sh.x-68,y:sh.y-34,w:136,h:82};
      if(maxX<sr.x||minX>sr.x+sr.w||maxY<sr.y||minY>sr.y+sr.h)continue;
      if(crossesRect(ax,ay,bx,by,sr))return false;
    }
    return true;
  }
  function wantedRoadblockCollides(x,y,radius){
    radius=Math.max(0,Number(radius)||0);
    for(var i=0;i<wantedRoadblocks.length;i++){
      var b=wantedRoadblocks[i],half=b.length/2+radius,thick=b.depth/2+radius;
      if(b.axis==='vertical'){if(Math.abs(x-b.x)<half&&Math.abs(y-b.y)<thick)return true;}
      else if(Math.abs(x-b.x)<thick&&Math.abs(y-b.y)<half)return true;
    }
    return false;
  }
  function damageWantedRoadblockAt(x,y,radius,damage){
    var now=Date.now(),hit=false;
    for(var i=wantedRoadblocks.length-1;i>=0;i--){
      var b=wantedRoadblocks[i],half=b.length/2+(Number(radius)||0),thick=b.depth/2+(Number(radius)||0);
      var overlaps=b.axis==='vertical'?(Math.abs(x-b.x)<half&&Math.abs(y-b.y)<thick):(Math.abs(x-b.x)<thick&&Math.abs(y-b.y)<half);
      if(!overlaps)continue;
      if(now<(b.nextRamAt||0))return true;
      b.hp=Math.max(0,(Number(b.hp)||100)-Math.max(1,Number(damage)||1));
      b.nextRamAt=now+360;b.hitFlash=.22;hit=true;
      if(b.hp<=0){wantedRoadblocks.splice(i,1);toast('🚔 Заграждение полиции пробито!');}
      return hit;
    }
    return false;
  }
  function trafficBlockedByWantedRoadblock(car,moveDir){
    if(!car||!wantedRoadblocks.length)return false;
    var horizontal=car.axis==='h',direction=Number(moveDir)||1;
    for(var i=0;i<wantedRoadblocks.length;i++){
      var b=wantedRoadblocks[i];
      if(horizontal&&b.axis==='horizontal'){
        var ahead=(b.x-car.x)*direction,side=Math.abs(car.y-b.y);
        if(ahead>0&&ahead<145&&side<b.length/2+17)return true;
      }else if(!horizontal&&b.axis==='vertical'){
        var aheadV=(b.y-car.y)*direction,sideV=Math.abs(car.x-b.x);
        if(aheadV>0&&aheadV<145&&sideV<b.length/2+17)return true;
      }
    }
    return false;
  }
  function wantedRoadblockInForest(x,y){return x>8200&&y<2350;}
  function wantedRoadblockRoadClear(x,y,axis,length){
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<80||y<80||x>WORLD_W-80||y>WORLD_H-80||wantedRoadblockInForest(x,y))return false;
    var laneDistance=Infinity;
    for(var ri=0;ri<TRAFFIC_ROADS.length;ri++){
      var d=Math.abs((axis==='vertical'?x:y)-TRAFFIC_ROADS[ri]);
      if(d<laneDistance)laneDistance=d;
    }
    if(laneDistance>12)return false;
    var half=(Number(length)||92)/2,rect=axis==='vertical'?{x:x-half,y:y-8,w:half*2,h:16}:{x:x-8,y:y-half,w:16,h:half*2};
    // Проверяем геометрию самого заграждения, не вызывая коллизию с уже установленным заграждением.
    if(isInLake(x,y,10))return false;
    for(var bi=0;bi<buildings.length;bi++){
      var b=buildings[bi];
      if(rect.x< b.x+b.w&&rect.x+rect.w>b.x&&rect.y<b.y+b.h&&rect.y+rect.h>b.y)return false;
    }
    for(var si=0;si<shops.length;si++){
      var sh=shops[si],sr={x:sh.x-68,y:sh.y-34,w:136,h:82};
      if(rect.x<sr.x+sr.w&&rect.x+rect.w>sr.x&&rect.y<sr.y+sr.h&&rect.y+rect.h>sr.y)return false;
    }
    return true;
  }
  function updateWantedRoadblocks(dt){
    for(var i=wantedRoadblocks.length-1;i>=0;i--){wantedRoadblocks[i].life-=dt;if(wantedRoadblocks[i].life<=0)wantedRoadblocks.splice(i,1);}
    if(wantedLevel<4){wantedRoadblocks.length=0;wantedRoadblockTimer=0;return;}
    wantedRoadblockTimer=Math.max(0,wantedRoadblockTimer-dt);
    var cap=wantedLevel>=5?3:2;
    if(wantedRoadblockTimer>0||wantedRoadblocks.length>=cap)return;
    var angle=Number(player.dir)||0,vertical=Math.abs(Math.sin(angle))>=Math.abs(Math.cos(angle));
    var axis=vertical?'vertical':'horizontal',lane=null,laneDistance=Infinity;
    for(var ri=0;ri<TRAFFIC_ROADS.length;ri++){
      var value=TRAFFIC_ROADS[ri],distance=Math.abs((vertical?player.x:player.y)-value);
      if(distance<laneDistance){laneDistance=distance;lane=value;}
    }
    // Не переносим блокпост на перпендикулярную улицу: он должен стоять на реальном маршруте игрока.
    if(lane==null||laneDistance>115){wantedRoadblockTimer=7;return;}
    var direction=vertical?(Math.sin(angle)>=0?1:-1):(Math.cos(angle)>=0?1:-1);
    var baseOffset=460+Math.min(220,wantedLevel*34),offset=baseOffset+wantedRoadblocks.length*360;
    var placed=false;
    // Ищем свободный отрезок дальше по тому же маршруту, обходя здания и уже поставленные заграждения.
    for(var attempt=0;attempt<10&&!placed;attempt++){
      var candidateOffset=offset+attempt*100;
      var bx=vertical?lane:player.x+direction*candidateOffset;
      var by=vertical?player.y+direction*candidateOffset:lane;
      if(Math.hypot(bx-player.x,by-player.y)<340||Math.hypot(bx-player.x,by-player.y)>1900)continue;
      if(wantedRoadblockInForest(bx,by)||!wantedRoadblockRoadClear(bx,by,axis,92))continue;
      var tooClose=false;
      for(var bi=0;bi<wantedRoadblocks.length;bi++){
        if(Math.hypot(wantedRoadblocks[bi].x-bx,wantedRoadblocks[bi].y-by)<260){tooClose=true;break;}
      }
      if(tooClose)continue;
      wantedRoadblocks.push({x:bx,y:by,axis:axis,length:92,depth:15,life:30,maxLife:30,hp:100});
      placed=true;
    }
    wantedRoadblockTimer=placed?(wantedLevel>=5?13:18):8;
  }
  function drawWantedRoadblocks(){
    for(var i=0;i<wantedRoadblocks.length;i++){
      var b=wantedRoadblocks[i];if(!inView(b.x,b.y,90))continue;
      ctx.save();ctx.translate(b.x,b.y);if(b.axis==='horizontal')ctx.rotate(Math.PI/2);
      ctx.fillStyle='rgba(0,0,0,.4)';ctx.fillRect(-b.length/2-3,-b.depth/2+3,b.length+6,b.depth+4);
      ctx.fillStyle='#252a2d';ctx.fillRect(-b.length/2,-b.depth/2,b.length,b.depth);
      ctx.strokeStyle='#e7d5a0';ctx.lineWidth=2;ctx.strokeRect(-b.length/2,-b.depth/2,b.length,b.depth);
      for(var stripe=-40;stripe<=40;stripe+=20){ctx.fillStyle='#e9bd42';ctx.beginPath();ctx.moveTo(stripe-7,-b.depth/2);ctx.lineTo(stripe+2,-b.depth/2);ctx.lineTo(stripe-6,b.depth/2);ctx.lineTo(stripe-15,b.depth/2);ctx.closePath();ctx.fill();}
      ctx.fillStyle='#d9e7f2';ctx.fillRect(-b.length/2-5,-4,8,8);ctx.fillRect(b.length/2-3,-4,8,8);
      var flash=Math.floor(Date.now()/240)%2===0;ctx.fillStyle=flash?'#e74b50':'#367bd1';ctx.beginPath();ctx.arc(-b.length/2+9,-11,5,0,Math.PI*2);ctx.fill();ctx.fillStyle=flash?'#367bd1':'#e74b50';ctx.beginPath();ctx.arc(b.length/2-9,-11,5,0,Math.PI*2);ctx.fill();
      ctx.fillStyle='#f7e8bf';ctx.font='bold 8px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('POLICE',0,0);
      ctx.restore();
    }
  }
  function updateWantedPolice(dt){
    updateWantedRoadblocks(dt);
    if(wantedLevel<=0||player.hp<=0){arrestProgress=0;updateArrestCountdownHud(0);return;}
    var now=Date.now(),closest=Infinity,policeHasSight=false;wantedPatrolSpawnTimer=Math.max(0,wantedPatrolSpawnTimer-dt);
    var targetCount=Math.min(12,wantedLevel*2+(wantedLevel===5?3:0));
    policeSpawnTimer-=dt;
    if(policeSpawnTimer<=0&&policeUnits.length<targetCount&&Math.hypot(player.x-wantedLastSeenX,player.y-wantedLastSeenY)<720){
      var a=Math.random()*Math.PI*2,dist=320+Math.random()*100;
      policeUnits.push({x:Math.max(30,Math.min(WORLD_W-30,wantedLastSeenX+Math.cos(a)*dist)),y:Math.max(30,Math.min(WORLD_H-30,wantedLastSeenY+Math.sin(a)*dist)),r:12,attack:0,hp:100,maxHp:100});
      policeSpawnTimer=Math.max(1.8,5.2-wantedLevel*.55);
    }
    for(var i=policeUnits.length-1;i>=0;i--){
      var c=policeUnits[i],dx=player.x-c.x,dy=player.y-c.y,d=Math.hypot(dx,dy)||1;
      var identityMatch=wantedEvidenceMatches();
      var recognitionRange=identityMatch?620:245;
      if(!isCoopMode&&campaignMaskOn)recognitionRange=Math.min(recognitionRange,170);
      c.sightCheckTimer=(c.sightCheckTimer||0)-dt;
      if(c.sightCheckTimer<=0){
        c.hasLineOfSight=d<recognitionRange&&hasWantedLineOfSight(c.x,c.y,player.x,player.y);
        c.sightCheckTimer=.22;
      }
      var seesPlayer=!!c.hasLineOfSight&&d<recognitionRange;
      if(seesPlayer){policeHasSight=true;wantedLastSeenX=player.x;wantedLastSeenY=player.y;updateWantedEvidenceOnSight();}
      if(seesPlayer){c.searching=false;wantedSearchNotified=false;}
      var tx=seesPlayer?player.x:wantedLastSeenX,ty=seesPlayer?player.y:wantedLastSeenY;
      if(!seesPlayer){
        var lastSeenDistance=Math.hypot(c.x-wantedLastSeenX,c.y-wantedLastSeenY);
        if(!c.searching&&lastSeenDistance<38&&now-wantedHeat>2500){c.searching=true;c.searchUntil=now+12000;c.searchStep=0;c.searchTimer=0;c.searchCenterX=wantedLastSeenX;c.searchCenterY=wantedLastSeenY;c.searchTargetX=c.searchCenterX;c.searchTargetY=c.searchCenterY;if(!wantedSearchNotified){wantedSearchNotified=true;toast('🚔 Полиция прочёсывает место преступления',true);}}
        if(c.searching){
          if(now>=c.searchUntil){policeUnits.splice(i,1);continue;}
          c.searchTimer=(c.searchTimer||0)-dt;
          if(c.searchTimer<=0||Math.hypot(c.x-(c.searchTargetX||wantedCrimeX),c.y-(c.searchTargetY||wantedCrimeY))<30){
            c.searchStep=(c.searchStep||0)+1;var searchAngle=(c.searchStep*2.399963229728653+i*.71)%(Math.PI*2),searchRadius=90+(c.searchStep%4)*70;
            c.searchTargetX=Math.max(30,Math.min(WORLD_W-30,(c.searchCenterX||wantedLastSeenX)+Math.cos(searchAngle)*searchRadius));c.searchTargetY=Math.max(30,Math.min(WORLD_H-30,(c.searchCenterY||wantedLastSeenY)+Math.sin(searchAngle)*searchRadius));c.searchTimer=2.2+Math.random()*1.5;
          }
          tx=c.searchTargetX;ty=c.searchTargetY;
        }
      }
      var tdx=tx-c.x,tdy=ty-c.y,td=Math.hypot(tdx,tdy)||1;
      var intercepting=seesPlayer&&wantedLevel>=3&&!!inventory.mounted;
      if(intercepting){var lead=Math.min(300,110+wantedLevel*24+(inventory.mounted==='car'?100:inventory.mounted==='bike'?55:25));tx=player.x+Math.cos(player.dir||0)*lead;ty=player.y+Math.sin(player.dir||0)*lead;c.intercepting=true;c.interceptTargetX=tx;c.interceptTargetY=ty;}
      else{c.intercepting=false;c.interceptTargetX=null;c.interceptTargetY=null;}
      tdx=tx-c.x;tdy=ty-c.y;td=Math.hypot(tdx,tdy)||1;
      var speed=(92+wantedLevel*17)*(seesPlayer?1:.72)*(intercepting?1.18:1);
      if(td>23){var nx=c.x+tdx/td*speed*dt,ny=c.y+tdy/td*speed*dt;if(!collidesWithBuilding(nx,c.y,c.r))c.x=nx;if(!collidesWithBuilding(c.x,ny,c.r))c.y=ny;}
      if(seesPlayer&&d<closest)closest=d;
      if(wantedLevel===5&&playerOpenedFire&&seesPlayer&&d<125){c.attack-=dt;if(c.attack<=0){applyLocalDamage(8);player.damageFlash=.18;lastDamageCause='полиция';c.attack=.85;}}
      if(!seesPlayer&&!c.searching&&Math.hypot(c.x-wantedLastSeenX,c.y-wantedLastSeenY)<32&&now-wantedHeat>18000)policeUnits.splice(i,1);
    }
    if(policeHasSight){wantedLostSeconds=0;wantedHeat=now;}else wantedLostSeconds+=dt;if(!isCoopMode&&wantedLevel>=3&&inventory.mounted==='car'&&policeHasSight&&wantedPatrolSpawnTimer<=0){var activeWantedCruisers=trafficPolice.filter(function(p){return p.wantedPursuit;});if(activeWantedCruisers.length<Math.min(2,1+Math.floor(wantedLevel/4))){var patrolAngle=(player.dir||0)+Math.PI,patrolX=player.x+Math.cos(patrolAngle)*360,patrolY=player.y+Math.sin(patrolAngle)*360,patrolOffsets=[0,.65,-.65,1.3,-1.3,Math.PI];for(var poi=0;poi<patrolOffsets.length;poi++){var pa=patrolAngle+patrolOffsets[poi],px=player.x+Math.cos(pa)*360,py=player.y+Math.sin(pa)*360;if(px>30&&py>30&&px<WORLD_W-30&&py<WORLD_H-30&&!collidesWithBuilding(px,py,18)){patrolX=px;patrolY=py;break;}}trafficPolice.push({x:patrolX,y:patrolY,targetPlayer:true,wantedPursuit:true,lastTargetX:player.x,lastTargetY:player.y,dir:Math.atan2(player.y-patrolY,player.x-patrolX),ramCooldown:0});}wantedPatrolSpawnTimer=8+Math.random()*4;}
    if(wantedLostSeconds>22&&policeUnits.length===0&&wantedLevel<=2&&!wantedHighPursuit){wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;arrestProgress=0;updateArrestCountdownHud(0);toast('🚔 Ты скрылся от полиции — розыск снят');return;}
    if(wantedLevel>2&&!policeHasSight&&wantedLostSeconds>35&&Math.hypot(player.x-wantedCrimeX,player.y-wantedCrimeY)>2200){policeUnits.length=0;trafficPolice=trafficPolice.filter(function(p){return !p.wantedPursuit;});wantedRoadblocks.length=0;wantedRoadblockTimer=0;wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedViolenceUntil=0;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;arrestProgress=0;updateArrestCountdownHud(0);toast('🚔 Ты оторвался от полиции — розыск снят');return;}
    if(closest<62){arrestProgress=Math.min(10,arrestProgress+dt);updateArrestCountdownHud(arrestProgress);if(arrestProgress>=10&&arrestCooldown<=0){arrestCooldown=1.5;arrestPlayerAtStation();return;}}
    else{arrestProgress=Math.max(0,arrestProgress-dt*2);updateArrestCountdownHud(arrestProgress);}
    arrestCooldown=Math.max(0,arrestCooldown-dt);
  }

