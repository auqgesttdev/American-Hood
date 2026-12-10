  // ============ БОСС ============
  function spawnBoss(x, y, fromServer) {
    var bx = Number.isFinite(Number(x)) ? Math.max(100, Math.min(WORLD_W - 100, Number(x))) : NaN;
    var by = Number.isFinite(Number(y)) ? Math.max(100, Math.min(WORLD_H - 100, Number(y))) : NaN;
    if (!Number.isFinite(bx) || !Number.isFinite(by)) {
      var tries = 0;
      do {
        bx = Math.random() * WORLD_W; by = Math.random() * WORLD_H; tries++;
      } while (tries < 50 && (collidesWithBuilding(bx, by, 80) ||
        Math.hypot(bx - player.x, by - player.y) < 1400 || isInSpawnSafeZone(bx, by, 80)));
    }
    if (collidesWithBuilding(bx, by, 80) || Math.hypot(bx-player.x,by-player.y)<1400 || isInSpawnSafeZone(bx, by, 80)) {
      var a = Math.atan2(by - SPAWN_Y, bx - SPAWN_X) || 0;
      bx = SPAWN_X + Math.cos(a) * (SPAWN_SAFE_RADIUS + 180);
      by = SPAWN_Y + Math.sin(a) * (SPAWN_SAFE_RADIUS + 180);
    }
    enemies.push({
      x: bx, y: by, r: 32, speed: 65, hp: 500, maxHp: 500, damage: 25,
      hasWeapon: true, isBoss: true, nickname: '👑 Король разбойников',
      state: 'idle', attackCooldown: 0, lastSeenX: bx, lastSeenY: by,
      respawnAt: 0, bobPhase: 0
    });
    toast('⚠️ Босс появился! Координаты: ' + Math.round(bx) + ', ' + Math.round(by), false);
    return { x: bx, y: by };
  }
  function hasAliveBoss() {
    for (var i = 0; i < enemies.length; i++) if (enemies[i].isBoss && enemies[i].hp > 0) return true;
    return false;
  }
  function removeDeadBoss() {
    for (var i = enemies.length - 1; i >= 0; i--) {
      if (enemies[i].isBoss && enemies[i].hp <= 0) enemies.splice(i, 1);
    }
  }

  var WEAPON_WHEEL_ITEMS=[{icon:'🪓',name:'Бита'},{icon:'🔫',name:'Пистолет'},{icon:'',name:''},{icon:'🚬',name:'Сигарета'},{icon:'📱',name:'Телефон'},{icon:'🧱',name:'Стена'},{icon:'💣',name:'Граната'},{icon:'🔥',name:'Молотов'},{icon:'🎭',name:'Маска'}];
  var weaponWheelOpenedAt=0,campaignMaskOn=false,campaignMaskCrimeActive=false;
  function closeWeaponWheel(){var o=document.getElementById('weaponWheelOverlay');if(o&&o.classList.contains('active')){o.classList.remove('active');if(weaponWheelOpenedAt){var pausedFor=Date.now()-weaponWheelOpenedAt;if(wantedHeat)wantedHeat+=pausedFor;weaponWheelOpenedAt=0;}}}
  function toggleCampaignMask(){
    if(isCoopMode){toast('Маску можно менять только в одиночной игре',true);return;}
    campaignMaskOn=!campaignMaskOn;
    if(campaignMaskOn){toast('🎭 Маска надета');}
    else{
      toast('Маска снята');
      if(campaignMaskCrimeActive&&wantedLevel>0){
        var nearbyPolice=policeUnits.some(function(c){return Math.hypot(c.x-player.x,c.y-player.y)<260;});
        if(!nearbyPolice&&wantedLostSeconds>=12){
          wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;policeUnits.length=0;policeSpawnTimer=0;campaignMaskCrimeActive=false;arrestProgress=0;updateArrestCountdownHud(0);
          toast('🚔 Личность не опознана — розыск снят');
        }else if(!nearbyPolice){
          toast('Маскировка ещё не завершена — продержись вне поля зрения полиции',true);
        }else{campaignMaskCrimeActive=false;toast('Полиция рядом — тебя успели узнать',true);}
      }
    }
    updateWeaponWheelUI();
  }
  function updateWeaponWheelUI(){
    var overlay=document.getElementById('weaponWheelOverlay');if(!overlay)return;
    var items=overlay.querySelectorAll('.weapon-wheel-item');
    for(var i=0;i<items.length;i++){
      var n=Number(items[i].getAttribute('data-wheel-slot')),locked=(n===1&&!inventory.pistol)||(n===2&&(inventory.bike+inventory.car+inventory.bicycle<1))||(n===6&&inventory.grenades<1)||(n===7&&inventory.molotovs<1);
      items[i].disabled=locked||(n===5&&campaignActive());items[i].style.display=(n===5&&campaignActive())?'none':'';items[i].classList.toggle('active',inventory.selected===n);
    }
    var selected=WEAPON_WHEEL_ITEMS[inventory.selected]||{icon:'✋',name:'Пустые руки'};
    var icon=document.getElementById('weaponWheelCurrentIcon'),center=document.getElementById('weaponWheelCenterIcon'),centerName=document.getElementById('weaponWheelCenterName');
    if(campaignMaskOn&&!isCoopMode)selected={icon:'🎭',name:'Маска надета'};
    if(icon)icon.textContent=selected.icon;if(center)center.textContent=selected.icon;if(centerName)centerName.textContent=selected.name;
    var maskItem=overlay.querySelector('[data-wheel-slot="8"]');if(maskItem){maskItem.classList.toggle('active',campaignMaskOn);maskItem.disabled=!!isCoopMode;}
    var label=document.getElementById('weaponWheelHint');if(label)label.textContent=campaignMaskOn&&!isCoopMode?'Маска надета · нажми 🎭, чтобы снять':isCoopMode?'Круговое меню · кооператив':'Выбери оружие или маску';
  }
  function toggleWeaponWheel(){
    if(currentScreen!=='game'||player.hp<=0)return;
    if(isEmoteLocked()){toast('Во время эмоции нельзя менять предметы',true);return;}
    var o=document.getElementById('weaponWheelOverlay');if(!o)return;
    if(o.classList.contains('active')){closeWeaponWheel();return;}
    updateWeaponWheelUI();o.classList.add('active');if(!isCoopMode)weaponWheelOpenedAt=Date.now();
  }
  function refreshInventoryUI(){
    var bar=document.getElementById('inventoryBar');if(!bar)return;var slots=bar.querySelectorAll('.inv-slot');
    for(var i=0;i<slots.length;i++){slots[i].classList.toggle('active',inventory.selected===i);slots[i].disabled=(i===1&&!inventory.pistol)||(i===2&&(inventory.bike+inventory.car+inventory.bicycle<1))||(i===5&&campaignActive())||(i===6&&inventory.grenades<1)||(i===7&&inventory.molotovs<1);if(i===5)slots[i].style.display=campaignActive()?'none':'';}
    var gc=document.getElementById('gameContainer');if(gc)gc.classList.toggle('smoking-selected',inventory.selected===3&&currentScreen==='game');
    var vc=document.getElementById('vehicleCount');if(vc)vc.textContent=inventory.bike+inventory.car+inventory.bicycle;
    var vl=document.getElementById('vehicleLabel');if(vl)vl.textContent=inventory.mounted==='car'?'Машина':inventory.mounted==='bicycle'?'Велосипед':inventory.mounted==='bike'?'Мотоцикл':'Транспорт';
    var ws=document.getElementById('wallSlotLabel');if(ws)ws.textContent='Стена · '+inventory.wood+'🪵';
    var gcnt=document.getElementById('grenadeCount'),mcnt=document.getElementById('molotovCount');if(gcnt)gcnt.textContent=inventory.grenades;if(mcnt)mcnt.textContent=inventory.molotovs;
    var attackButton=document.getElementById('mobileAttack');if(attackButton){var canAttack=[0,1,6,7].indexOf(inventory.selected)>=0&&!inventory.mounted&&currentScreen==='game'&&player.hp>0;attackButton.style.display=canAttack?'flex':'none';attackButton.innerHTML=(inventory.selected===1?'🔫':inventory.selected===0?'⚔':inventory.selected===6?'💣':'🔥')+'<small>'+(inventory.selected===1?'Огонь':inventory.selected===0?'Атака':inventory.selected===6?'Граната':'Молотов')+'</small>';}
    var wallMode=!campaignActive()&&inventory.selected===5&&currentScreen==='game'&&!inventory.mounted&&player.hp>0;
    var wb=document.getElementById('mobileBuild'),wh=document.getElementById('wallHorizontalBtn'),wv=document.getElementById('wallVerticalBtn');
    if(wb)wb.style.display=wallMode?'flex':'none';
    if(wh)wh.style.display=wallMode?'flex':'none';if(wv)wv.style.display=wallMode?'flex':'none';
    if(wh)wh.classList.toggle('active',wallPlacementAngle===0);if(wv)wv.classList.toggle('active',wallPlacementAngle!==0);
    updateWeaponWheelUI();
  }
  function selectInventorySlot(n){
    if(isEmoteLocked()){toast('Во время эмоции нельзя использовать предметы',true);return;}
    // Повторное нажатие на выбранный НЕтранспортный слот убирает предмет из рук.
    if(n!==2&&inventory.selected===n){
      inventory.selected=-1;
      player.hasRifle=false;
      if(n===3)endSmokeHold();
      if(n===4)closePhoneMenu();
      refreshInventoryUI();
      syncWallBuildControls();
      toast('Пустые руки');
      return;
    }
    if(n===5&&campaignActive()){toast('Строительство отсутствует в одиночной кампании',true);return;}
    if(n===3){inventory.selected=3;inventory.mounted=null;player.hasRifle=false;refreshInventoryUI();syncWallBuildControls();toast('🚬 Зажми кнопку затяжки');return;}
    if(n===6&&inventory.grenades<1){toast('Гранаты можно найти в домах',true);return;}
    if(n===7&&inventory.molotovs<1){toast('Коктейли Молотова можно найти в домах',true);return;}
    if(n===1&&!inventory.pistol){toast('Пистолет пока не найден',true);return;}
    if(n===2&&(inventory.bike+inventory.car+inventory.bicycle)<1){toast('Транспорт пока не найден',true);return;}
    if(n===0){inventory.selected=0;inventory.mounted=null;player.hasRifle=false;toast('Выбрана бита');}
    else if(n===1){inventory.selected=1;inventory.mounted=null;player.hasRifle=true;player.ammo=Math.max(player.ammo,1);toast('Выбран пистолет');}
    else if(n===2){inventory.selected=2;player.hasRifle=false;var ownedTypes=[];if(inventory.bike>0)ownedTypes.push('bike');if(inventory.bicycle>0)ownedTypes.push('bicycle');if(inventory.car>0)ownedTypes.push('car');if(inventory.mounted){var ci=ownedTypes.indexOf(inventory.mounted);if(ownedTypes.length>1){inventory.mounted=ownedTypes[(ci+1)%ownedTypes.length];toast('Транспорт: '+(inventory.mounted==='bicycle'?'велосипед':inventory.mounted==='bike'?'мотоцикл':'машина'));}else{inventory.mounted=null;toast('Вы вышли из транспорта');}}else{var type=ownedTypes.indexOf(inventory.lastFoundVehicle)>=0?inventory.lastFoundVehicle:(ownedTypes[0]||null);inventory.mounted=type;if(type)toast('Вы сели: '+(type==='bicycle'?'велосипед':type==='bike'?'мотоцикл':'машина'));}}
    else if(n===4){inventory.selected=4;inventory.mounted=null;player.hasRifle=false;openPhoneMenu();}
    else if(n===5){inventory.selected=5;inventory.mounted=null;player.hasRifle=false;toast('Строительство: нажми кнопку стены или B');}
    else if(n===6||n===7){inventory.selected=n;inventory.mounted=null;player.hasRifle=false;toast(n===6?'Выбрана граната':'Выбран коктейль Молотова');}
    refreshInventoryUI();syncWallBuildControls();
  }
  var smokePressStarted = 0, smokePressTimer = null;
  function useCigarette(heldSeconds){
    if(isEmoteLocked()||!inventory.cigarette||inventory.smokeCooldown>0)return;
    var now=Date.now(); inventory.lastSmokeAt=now; inventory.smokeCooldown=1.15;
    var duration=Math.max(.25,Math.min(8,heldSeconds||.5));
    var strength=Math.min(4.2,.75+duration*.82)*.875;
    var sx=player.x+Math.cos(player.dir)*19+10,sy=player.y+Math.sin(player.dir)*19-7;
    var smokeCloud={x:sx,y:sy,created:now,life:7+duration*1.1,strength:strength};
    smokeClouds.push(smokeCloud);
    sendWorldAction('smokeCloud',{item:smokeCloud});
    addParticles(sx,sy,'#cbd2d0',Math.round(14+duration*10),Math.round(35+duration*48));
    if(Math.random()<0.375){if(!adminState.godMode){lastDamageCause='курения';if(isCoopMode&&socket&&socket.connected){player.hp=Math.max(0,player.hp-10);socket.emit('environmentDamage',{kind:'smoking'});}else applyLocalDamage(10);player.damageFlash=.35;playDamage();}toast(adminState.godMode?'💨 Затяжка · урон отключён':'⚠️ Не повезло: -10 HP от курения',!adminState.godMode);}
    else toast('💨 Затяжка · '+duration.toFixed(1)+' сек.');
  }
  function startSmokeHold(){
    if(isEmoteLocked()||inventory.selected!==3||inventory.smokeCooldown>0)return;
    smokePressStarted=Date.now();smokeHeldVisual=0;var b=document.getElementById('smokeHoldButton');if(b)b.classList.add('holding');
  }
  function endSmokeHold(){
    if(!smokePressStarted)return;if(isEmoteLocked()){smokePressStarted=0;smokeHeldVisual=0;var lockedSmokeButton=document.getElementById('smokeHoldButton');if(lockedSmokeButton)lockedSmokeButton.classList.remove('holding');return;}var elapsed=Math.max(.25,(Date.now()-smokePressStarted)/1000);smokePressStarted=0;smokeHeldVisual=0;smokeFaceLevel=elapsed;smokeFaceTimer=4.5;
    var b=document.getElementById('smokeHoldButton');if(b)b.classList.remove('holding');useCigarette(elapsed);
  }
  function nearestObject(list,maxDist,predicate){
    var best=null,bd=maxDist;
    for(var i=0;i<list.length;i++){var o=list[i];if(predicate&&!predicate(o))continue;var d=Math.hypot(o.x-player.x,o.y-player.y);if(d<bd){bd=d;best=o;}}
    return best;
  }
  function nearestFurnitureSearch(maxDist){
    var best=null,bd=maxDist;
    for(var bi=0;bi<buildings.length;bi++){
      var b=buildings[bi];
      if(!(player.x>b.x+8&&player.x<b.x+b.w-8&&player.y>b.y+8&&player.y<b.y+b.h-8))continue;
      var spots=b.searchSpots||[];
      for(var si=0;si<spots.length;si++){
        var spot=spots[si];if(spot.searched)continue;
        var d=Math.hypot(spot.x-player.x,spot.y-player.y);
        if(d<bd){bd=d;best={building:b,spot:spot};}
      }
    }
    return best;
  }
  function searchFurniture(target){
    if(!target||!target.spot||target.spot.searched)return false;
    target.spot.searched=true;
    var roll=Math.random(),coins=roll<.55?12+Math.floor(Math.random()*39):0;
    var ammo=roll>.45&&roll<.78?6+Math.floor(Math.random()*13):0;
    var heal=roll>.82?10:0;
    if(coins){save.coins+=coins;markDirty();}
    if(ammo)player.ammo+=ammo;
    if(heal&&player.hp>0)player.hp=Math.min(player.maxHp,player.hp+heal);
    if(campaignActive()){
      singleCampaignData=singleCampaignData||{version:1,progress:{}};
      singleCampaignData.searchCount=Number(singleCampaignData.searchCount||0)+1;
      markDirty();
    }
    refreshInventoryUI();
    var found=[];if(coins)found.push('+$'+coins);if(ammo)found.push('+'+ammo+' патронов');if(heal)found.push('+10 HP');
    toast('🔎 Обыск: '+target.spot.kind+' · '+(found.join(', ')||'ничего ценного'));
    addFloatText(target.spot.x,target.spot.y-22,'Обыск завершён','#e5d19b');
    return true;
  }
  function nearestMarketShop(maxDist){var best=null,bd=maxDist||110;for(var si=0;si<shops.length;si++){var sh=shops[si],d=Math.hypot(sh.x-player.x,sh.y-player.y);if(d<bd){bd=d;best=sh;}}return best;}
  function renderFieldShop(){var list=document.getElementById('fieldShopList');if(!list)return;document.getElementById('fieldShopCoins').textContent=formatCash(save.coins);var catalog={gun:[['ammo','🎯','Патроны · 40 шт.','Для пистолета',100],['pistol','🔫','Пистолет','Личное огнестрельное оружие',650],['grenade','💣','Гранаты · 2 шт.','Метательное оружие',180],['molotov','🧪','Коктейли Молотова · 2 шт.','Зажигательное оружие',150]],pharmacy:[['medkit','🩹','Аптечка · +40 HP','Восстанавливает здоровье',100]],supply:[['armor','🛡️','Броня · 100 ед.','Защита от входящего урона',250],['wood','🪵','Дерево · 15 шт.','Материалы для строительства',100]]};if(campaignActive()&&!isCoopMode){catalog.supply=catalog.supply.filter(function(it){return it[0]!=='wood';});catalog.supply.push(['vehicleLockpicks','🗝️','Отмычки','Постоянный инструмент · снижает риск сигнализации при угоне',500],['vehicleElectronics','🧰','Автоэлектроника','Постоянный инструмент · отключает часть электронной защиты',1000]);}var items=(catalog[activeFieldShop&&activeFieldShop.id]||[]).slice();if(campaignActive())items=items.filter(function(it){return it[0]!=='wood';});if(isCoopMode&&activeFieldShop&&activeFieldShop.id==='supply')items.push(['bike','🏍️','Мотоцикл','Навсегда за аккаунтом',2500],['bicycle','🚲','Велосипед','Навсегда за аккаунтом',1000],['car','🚗','Машина','Навсегда за аккаунтом',5000]);list.innerHTML=items.map(function(it){var owned=(it[0]==='bike'||it[0]==='bicycle'||it[0]==='car')&&save.ownedVehicles.indexOf(it[0])>=0;if(it[0]==='vehicleLockpicks')owned=campaignVehicleTools.lockpicks;if(it[0]==='vehicleElectronics')owned=campaignVehicleTools.electronics;return '<div class="field-shop-row"><span class="field-shop-icon" aria-hidden="true">'+it[1]+'</span><div class="desc"><b>'+it[2]+'</b>'+it[3]+'<div class="price">'+formatCash(it[4])+'</div></div><button class="btn btn-buy" data-market-item="'+it[0]+'" '+(owned?'disabled':'')+'>'+(owned?'Куплено':'Купить')+'</button></div>';}).join('');}
  var activeFieldShop=null;function openFieldShop(shop){if(!shop)return;activeFieldShop=shop;var vehicleNote=document.getElementById('fieldShopVehicleNote');if(vehicleNote)vehicleNote.style.display=isCoopMode?'block':'none';document.getElementById('fieldShopTitle').textContent=shop.icon+' '+shop.name;renderFieldShop();if(campaignActive())renderCampaignFood();renderCityVenueActions();document.getElementById('fieldShopOverlay').classList.add('active');}
  function renderCityVenueActions(){var list=document.getElementById('fieldShopList');if(!list||!activeFieldShop||!campaignActive())return;var id=activeFieldShop.id,html='';if(id==='bar')html='<div class="shop-section-header">Бар · услуги</div><div class="field-shop-row"><span class="field-shop-icon">🥤</span><div class="desc"><b>Безалкогольный напиток</b>+10 HP · +12 сытости<div class="price">$6</div></div><button class="btn btn-buy" data-city-service="barDrink">Купить</button></div>';else if(id==='garage')html='<div class="shop-section-header">Автомастерская</div><div class="field-shop-row"><span class="field-shop-icon">🛠️</span><div class="desc"><b>Помощь механика</b>Быстрая помощь и восстановление здоровья<div class="price">$35</div></div><button class="btn btn-buy" data-city-service="repair">Ремонт</button></div>';else if(id==='motel')html='<div class="shop-section-header">Мотель</div><div class="field-shop-row"><span class="field-shop-icon">🛏️</span><div class="desc"><b>Снять номер на ночь</b>Восстановить здоровье и пропустить время<div class="price">$45</div></div><button class="btn btn-buy" data-city-service="motel">Снять</button></div>';else if(id==='pawn')html='<div class="shop-section-header">Ломбард</div><div class="field-shop-row"><span class="field-shop-icon">💰</span><div class="desc"><b>Сдать металлолом</b>Отдать 3 единицы дерева/лома<div class="price">+25 монет</div></div><button class="btn btn-buy" data-city-service="pawn">Сдать</button></div>';if(['gun','pharmacy','supply','diner','garage','clothes','market','bar','motel','pawn'].indexOf(id)>=0)html+='<div class="shop-section-header">Рискованное дело</div><div class="field-shop-row"><span class="field-shop-icon">💰</span><div class="desc"><b>Ограбить заведение</b>Удерживай позицию, пока не заберёшь кассу. Полиция получит сигнал<div class="price">Риск: розыск +2</div></div><button class="btn btn-buy" data-city-service="robbery">Начать</button></div>';if(html)list.insertAdjacentHTML('afterbegin',html);}
  function beginStoreRobbery(){if(!campaignActive()||!activeFieldShop){toast('Ограбление доступно только в одиночной кампании',true);return false;}if(inventory.mounted||player.hp<=0){toast('Нужно выйти из транспорта и быть на ногах',true);return false;}var shop=activeFieldShop,dist=Math.hypot(player.x-shop.x,player.y-shop.y),now=Date.now();if(dist>190){toast('Подойди ближе к кассе',true);return false;}if(campaignRobbery){toast('Ограбление уже идёт',true);return false;}if(campaignCrimeCooldown>0){toast('Слишком опасно возвращаться к преступлению прямо сейчас',true);return false;}if(Number(campaignCriminalProfile.storeCooldowns[shop.id])>now){toast('Это заведение недавно ограбили. Кассир настороже.',true);return false;}campaignRobbery={shopId:shop.id,shopName:shop.name,x:shop.x,y:shop.y,timer:4.5,maxTimer:4.5,loot:Math.round(110+Math.random()*110),startedAt:now};var hud=document.getElementById('campaignRobberyHud');if(!hud){hud=document.createElement('div');hud.id='campaignRobberyHud';hud.style.cssText='position:absolute;left:50%;top:20%;transform:translateX(-50%);z-index:52;min-width:220px;max-width:86vw;padding:10px 14px;border:2px solid #e8b95d;border-radius:12px;background:#17130feF;color:#fff0c8;text-align:center;font:bold 13px Arial;pointer-events:none;box-shadow:0 4px 18px #000b';(gameContainer||document.body).appendChild(hud);}hud.style.display='block';closeFieldShop();toast('💰 Удерживай позицию у кассы · не отходи!');return true;}
  function updateCampaignCrimeSystems(dt){campaignCrimeCooldown=Math.max(0,campaignCrimeCooldown-dt*1000);var hud=document.getElementById('campaignRobberyHud');if(!campaignRobbery){if(hud)hud.style.display='none';return;}var r=campaignRobbery,dist=Math.hypot(player.x-r.x,player.y-r.y);if(!campaignActive()||player.hp<=0||inventory.mounted||dist>230){campaignRobbery=null;if(hud)hud.style.display='none';toast('Ограбление сорвалось · кассир поднял тревогу',true);if(campaignActive()){campaignCrimeCooldown=8000;raiseWanted(1,false);}return;}r.timer=Math.max(0,r.timer-dt);if(hud){hud.style.display='block';hud.textContent='💰 '+r.shopName+' · забираем кассу: '+r.timer.toFixed(1)+' сек.';}if(r.timer>0)return;campaignRobbery=null;if(hud)hud.style.display='none';var now=Date.now();campaignCriminalProfile.robberies++;campaignCriminalProfile.robberyEarnings+=r.loot;campaignCriminalProfile.storeCooldowns[r.shopId]=now+120000;save.coins+=r.loot;campaignCrimeCooldown=26000;raiseWanted(2,false);campaignCriminalProfile.highestWanted=Math.max(campaignCriminalProfile.highestWanted,wantedLevel);for(var wi=0;wi<civilianNPCs.length;wi++){var witness=civilianNPCs[wi];if(!witness.dead&&Math.hypot(witness.x-r.x,witness.y-r.y)<340){witness.panic=Math.max(witness.panic,5);witness.dir=Math.atan2(witness.y-r.y,witness.x-r.x);campaignCriminalProfile.witnesses++;}}markDirty();writeSave();updateMenuInfo();toast('💵 Касса ограблена · +$'+r.loot+' · полиция получила вызов',true);}
  function performCityService(action){if(!campaignActive())return;if(action==='robbery'){beginStoreRobbery();return;}var cost={barDrink:6,repair:35,motel:45,pawn:0}[action];if(save.coins<cost){toast('Не хватает денег',true);return;}if(action==='repair'&&!inventory.mounted){toast('Сначала пригони транспорт к автомастерской',true);return;}if(action==='pawn'&&campaignActive()){toast('Сдача дерева отключена в одиночной кампании',true);return;}if(action==='pawn'){if(inventory.wood<3){toast('Ломбарду нужны 3 единицы дерева/лома',true);return;}inventory.wood-=3;save.coins+=25;toast('💰 Сдал 3 единицы лома · +25 монет');}else{save.coins-=cost;if(action==='barDrink'){player.hp=Math.min(player.maxHp,player.hp+10);campaignHunger=Math.min(100,campaignHunger+12);toast('🥤 Напиток куплен · +10 HP');}else if(action==='repair'){player.hp=Math.min(player.maxHp,player.hp+25);toast('🔧 Механик помог с ремонтом · +25 HP');}else if(action==='motel'){player.hp=player.maxHp;campaignHunger=100;dayPhase=(dayPhase+0.35)%1;toast('🛏️ Ты отдохнул в мотеле');}}markDirty();writeSave();closeFieldShop();}
  function closeFieldShop(){document.getElementById('fieldShopOverlay').classList.remove('active');}
  async function purchaseMarketItem(itemId){if(campaignActive()&&campaignBuyFood(itemId))return;if(campaignActive()&&itemId==='wood'){toast('Дерево и строительство отключены в одиночной кампании',true);return;}if(itemId==='medkit'&&player.hp>=player.maxHp){toast('Здоровье уже полное');return;}if(itemId==='armor'&&player.armor>=100){toast('Броня уже полная');return;}document.querySelectorAll('[data-market-item]').forEach(function(b){b.disabled=true;});try{var result;if(singleCampaignActive&&!isCoopMode){var prices={ammo:100,medkit:100,armor:250,wood:100,pistol:650,grenade:180,molotov:150,vehicleLockpicks:500,vehicleElectronics:1000},price=prices[itemId];if(price==null)throw new Error('Неизвестный товар');if(itemId==='vehicleLockpicks'&&campaignVehicleTools.lockpicks)throw new Error('Отмычки уже куплены навсегда');if(itemId==='vehicleElectronics'&&campaignVehicleTools.electronics)throw new Error('Автоэлектроника уже куплена навсегда');if(save.coins<price)throw new Error('Недостаточно денег');if(['bike','bicycle','car'].indexOf(itemId)>=0)throw new Error('Транспорт нельзя купить — найди его на улице');save.coins-=price;if(itemId==='vehicleLockpicks')campaignVehicleTools.lockpicks=true;if(itemId==='vehicleElectronics')campaignVehicleTools.electronics=true;var localGrant={ammo:itemId==='ammo'?40:0,heal:itemId==='medkit'?40:0,armor:itemId==='armor'?100:0,wood:itemId==='wood'?15:0,pistol:itemId==='pistol',grenades:itemId==='grenade'?2:0,molotovs:itemId==='molotov'?2:0};result={grant:localGrant};markDirty();writeSave();}else{result=await apiRequest('/api/market/purchase','POST',{item:itemId});if(result.profile)applyServerProfile(result.profile);}var g=result.grant||{};if(g.ammo)player.ammo+=Number(g.ammo);if(g.armor){player.armor=Math.min(100,player.armor+Number(g.armor));addFloatText(player.x,player.y-22,'+'+Number(g.armor)+' 🛡️','#7dd3fc');}if(g.heal){player.hp=Math.min(player.maxHp,player.hp+Number(g.heal));addFloatText(player.x,player.y-22,'+'+Number(g.heal)+' HP','#2ecc71');playHeal();}if(g.wood)inventory.wood+=Number(g.wood);if(g.pistol){inventory.pistol=true;player.hasRifle=true;}if(g.grenades)inventory.grenades+=Number(g.grenades);if(g.molotovs)inventory.molotovs+=Number(g.molotovs);writeSave();refreshInventoryUI();updateMenuInfo();renderFieldShop();renderShop();if(result.vehicle&&isCoopMode){if(itemId==='bike'){inventory.bike=1;inventory.lastFoundVehicle='bike';}if(itemId==='bicycle'){inventory.bicycle=1;inventory.lastFoundVehicle='bicycle';}if(itemId==='car'){inventory.car=1;inventory.lastFoundVehicle='car';}if(save.ownedVehicles.indexOf(itemId)<0)save.ownedVehicles.push(itemId);}toast(result.vehicle&&isCoopMode?'Транспорт добавлен в кооперативный аккаунт':g.heal?'🩹 Аптечка использована: +40 HP':'Покупка успешна!');}catch(e){toast(e.message||'Не удалось купить товар',true);}finally{renderFieldShop();renderShop();}}
  document.getElementById('fieldShopClose').addEventListener('click',closeFieldShop);
  document.getElementById('fieldShopOverlay').addEventListener('click',function(e){if(e.target===this)closeFieldShop();var service=e.target.closest('[data-city-service]');if(service){performCityService(service.getAttribute('data-city-service'));return;}var food=e.target.closest('[data-campaign-food]');if(food){campaignBuyFood(food.getAttribute('data-campaign-food'));return;}var b=e.target.closest('[data-market-item]');if(b&&!b.disabled)purchaseMarketItem(b.getAttribute('data-market-item'));});
  document.getElementById('mobileShop').addEventListener('pointerdown',function(e){e.preventDefault();if(nearestVending()&&campaignActive()){buyVending();return;}var sh=nearestMarketShop(125);if(sh)openFieldShop(sh);});

  function interactWorld(autoOnly){
    if(inventory.mounted)return false;
    var vending=nearestVending(),nearShop=nearestMarketShop(125),shopButton=document.getElementById('mobileShop');if(shopButton){shopButton.style.display=(vending||nearShop)?'flex':'none';shopButton.innerHTML=vending?'🥤<small>Автомат · $1</small>':'🛒<small>'+(nearShop?'Взаимодействие':'Магазин')+'</small>';}
    if(vending&&campaignActive()&&!autoOnly)return false;
    if(inventory.interactCooldown>0)return false;
    var tree=campaignActive()?null:nearestObject(trees, player.r+treeDistance(),o=>!o.cut);
    if(tree){var ti=trees.indexOf(tree);if(isCoopMode){requestCoopResource('tree',ti);inventory.interactCooldown=.65;return true;}tree.cut=true;inventory.wood+=3;addFloatText(tree.x,tree.y-25,'+3 🪵','#d8b27a');addParticles(tree.x,tree.y,'#8b5a2b',8,90);toast('🪵 Получено 3 дерева');refreshInventoryUI();inventory.interactCooldown=.65;return true;}
    var furnitureTarget=nearestFurnitureSearch(72);
    if(furnitureTarget){searchFurniture(furnitureTarget);inventory.interactCooldown=.9;return true;}
    if(!autoOnly) toast('Рядом нечего подобрать');
    inventory.interactCooldown=.25;return false;
  }
  function treeDistance(){return 34;}
  function canPlaceWallAt(wx,wy,angle){
    var half=27, ex1=wx-Math.cos(angle)*half,ey1=wy-Math.sin(angle)*half,ex2=wx+Math.cos(angle)*half,ey2=wy+Math.sin(angle)*half;
    if(wx<45||wy<45||wx>WORLD_W-45||wy>WORLD_H-45)return false;
    if(Math.hypot(wx-player.x,wy-player.y)<34)return false;
    if(Math.hypot(wx-SPAWN_X,wy-SPAWN_Y)<SPAWN_SAFE_RADIUS+28)return false;
    if(inAnyBuilding(wx,wy,24)||inAnyBuilding(ex1,ey1,14)||inAnyBuilding(ex2,ey2,14))return false;
    if(collidesWithBuilding(wx,wy,9)||collidesWithBuilding(ex1,ey1,8)||collidesWithBuilding(ex2,ey2,8))return false;
    for(var wi=0;wi<playerWalls.length;wi++)if(Math.hypot(wx-playerWalls[wi].x,wy-playerWalls[wi].y)<48)return false;
    for(var ti=0;ti<trees.length;ti++)if(!trees[ti].cut&&(Math.hypot(wx-trees[ti].x,wy-trees[ti].y)<trees[ti].r+19||Math.hypot(ex1-trees[ti].x,ey1-trees[ti].y)<trees[ti].r+10||Math.hypot(ex2-trees[ti].x,ey2-trees[ti].y)<trees[ti].r+10))return false;
    for(var ri=0;ri<rocks.length;ri++)if(Math.hypot(wx-rocks[ri].x,wy-rocks[ri].y)<rocks[ri].r+14)return false;
    return true;
  }
  function requestWallDamage(index,damage,kind){
    if(isEmoteLocked())return;
    var w=playerWalls[index];if(!w)return;
    if(isCoopMode&&socket&&socket.connected){socket.emit('wallDamageRequest',{index:index,x:w.x,y:w.y,damage:damage,kind:kind||'melee'});return;}w.hp=Math.max(0,(Number(w.hp)||120)-damage);if(w.hp<=0){playerWalls.splice(index,1);toast('🧱 Стена сломана');}else toast('🪓 Стена повреждена · '+w.hp+' HP');
  }
  function damageNearbyWall(damage){
    if(isEmoteLocked())return false;
    var best=-1,bd=player.r+48;for(var i=0;i<playerWalls.length;i++){var w=playerWalls[i],d=Math.hypot(w.x-player.x,w.y-player.y);if(d<bd){var a=Math.atan2(w.y-player.y,w.x-player.x),diff=Math.abs(Math.atan2(Math.sin(a-player.dir),Math.cos(a-player.dir)));if(diff<1.15){bd=d;best=i;}}}if(best>=0){requestWallDamage(best,damage,'melee');return true;}return false;
  }
  var wallPlacementAngle=Math.PI/2;
  function syncWallBuildControls(){
    var game=document.getElementById('gameContainer');
    var wallMode=!campaignActive()&&currentScreen==='game'&&player.hp>0&&!inventory.mounted&&inventory.selected===5;
    if(game)game.classList.toggle('wall-build-mode',wallMode);
    var build=document.getElementById('mobileBuild');if(build)build.style.display=wallMode?'flex':'none';
    var horizontal=document.getElementById('wallHorizontalBtn'),vertical=document.getElementById('wallVerticalBtn');
    if(horizontal)horizontal.classList.toggle('active',wallPlacementAngle===0);
    if(vertical)vertical.classList.toggle('active',wallPlacementAngle!==0);
  }
  function setWallPlacementAngle(angle){
    wallPlacementAngle=angle===0?0:Math.PI/2;
    syncWallBuildControls();
    var horizontal=document.getElementById('wallHorizontalBtn'),vertical=document.getElementById('wallVerticalBtn');
    if(horizontal)horizontal.classList.toggle('active',wallPlacementAngle===0);
    if(vertical)vertical.classList.toggle('active',wallPlacementAngle!==0);
    toast(wallPlacementAngle===0?'🧱 Стена будет горизонтальной':'🧱 Стена будет вертикальной');
  }
  function getWallPlacementPreview(){
    if(campaignActive())return null;
    var base=Number.isFinite(player.dir)?player.dir:player.visualDir,first=null;
    var wallAngle=wallPlacementAngle,offsets=[0,.22,-.22,.45,-.45,.7,-.7,.95,-.95],distances=[54,68,82];
    for(var di=0;di<distances.length;di++)for(var ai=0;ai<offsets.length;ai++){
      var ang=base+offsets[ai],wx=player.x+Math.cos(ang)*distances[di],wy=player.y+Math.sin(ang)*distances[di];
      var candidate={x:wx,y:wy,angle:wallAngle,hp:120,valid:canPlaceWallAt(wx,wy,wallAngle)};
      if(!first)first=candidate;if(candidate.valid)return candidate;
    }
    return first;
  }
  function placeBuildWall(){
    if(campaignActive()){toast('Строительство отключено в одиночной кампании');return;}
    if(inventory.selected!==5){toast('Сначала выбери предмет «Стена»',true);return;}
    if(inventory.mounted||player.hp<=0)return;
    if(inventory.wood<3&&!adminState.freeBuild){toast('Нужно 3 дерева для стены',true);return;}
    var preview=getWallPlacementPreview(),found=preview&&preview.valid?preview:null;
    if(!found){toast('Рядом нет свободного места для стены',true);return;}
    found={x:found.x,y:found.y,angle:found.angle,hp:120};
    if(!adminState.freeBuild)inventory.wood-=3;
    playerWalls.push(found);sendWorldAction('wallPlaced',{item:found});refreshInventoryUI();toast('🧱 Стена поставлена');
  }
  function throwSelectedItem(){
    if(isEmoteLocked())return false;
    var type=inventory.selected===6?'grenade':inventory.selected===7?'molotov':null;if(!type)return false;
    if(type==='grenade'&&inventory.grenades<=0||type==='molotov'&&inventory.molotovs<=0){toast('Боеприпасы закончились',true);return true;}
    if(type==='grenade')inventory.grenades--;else inventory.molotovs--;
    var a=player.dir;var thrown={type:type,x:player.x+Math.cos(a)*20,y:player.y+Math.sin(a)*20,dx:Math.cos(a),dy:Math.sin(a),speed:300,fuse:type==='grenade'?1.0:.55,life:1.4};thrownItems.push(thrown);sendWorldAction('thrownItem',{item:thrown});
    refreshInventoryUI();toast(type==='grenade'?'💣 Граната брошена':'🔥 Коктейль Молотова брошен');return true;
  }
  function beginFishingMinigame(data){
    if(fishingGame)return;data=data||{};var algae=Array.isArray(data.algae)?data.algae.slice(0,5):[{x:.3,y:.32},{x:.7,y:.82}];
    fishingGame={id:String(data.id||('solo-'+Date.now())),startedAt:Date.now(),duration:Math.max(4000,Math.min(9000,Number(data.duration)||6500)),coinX:Math.max(.12,Math.min(.88,Number(data.coinX)||.5)),coinY:Math.max(.5,Math.min(.86,Number(data.coinY)||.68)),algae:algae.map(function(a){return{x:Math.max(.08,Math.min(.92,Number(a.x)||.5)),y:Math.max(.12,Math.min(.92,Number(a.y)||.3))};}),elapsed:0,hookX:.5,hookY:.02,finished:false};
    var coin=document.getElementById('fishingCoin'),layer=document.getElementById('fishingAlgae');coin.style.left=(fishingGame.coinX*100)+'%';coin.style.top=(fishingGame.coinY*100)+'%';layer.innerHTML='';
    fishingGame.algae.forEach(function(a){var el=document.createElement('div');el.className='fishing-algae';el.textContent='🌿';el.style.left=(a.x*100)+'%';el.style.top=(a.y*100)+'%';layer.appendChild(el);});
    document.getElementById('fishingHook').style.left='50%';document.getElementById('fishingHook').style.top='2%';document.getElementById('fishingStatus').textContent='Веди крючок к монете!';document.getElementById('fishingGameOverlay').classList.add('active');
  }
  function finishFishingMinigame(success){
    if(!fishingGame||fishingGame.finished)return;fishingGame.finished=true;var game=fishingGame;document.getElementById('fishingStatus').textContent=success?'🪙 Монета поймана!':'🌿 Водоросли! Улов сорвался';fishingControls.left=false;fishingControls.right=false;
    if(isCoopMode&&socket&&socket.connected)socket.emit('fishGameResult',{sessionId:game.id,success:!!success,hookX:game.hookX,hookY:game.hookY});
    else if(success){var reward=10+Math.floor(Math.random()*21),names=['Карась','Окунь','Щука','Карп','Лещ'],fish=names[Math.floor(Math.random()*names.length)];save.coins+=reward;markDirty();addFloatText(player.x,player.y-28,'+'+reward+' 🪙 · '+fish,'#ffd76b');playCoin();toast('🎣 '+fish+' · +'+reward+' монет');}
    else toast('🌿 Водоросли сорвали улов',true);game.closeAt=Date.now()+1150;
  }
  function updateFishingMinigame(dt){
    if(!fishingGame)return;if(fishingGame.finished){if(Date.now()>fishingGame.closeAt){fishingGame=null;document.getElementById('fishingGameOverlay').classList.remove('active');}return;}
    fishingGame.elapsed+=dt*1000;var steer=(fishingControls.right||keys['d']||keys['arrowright']?1:0)-(fishingControls.left||keys['a']||keys['arrowleft']?1:0);
    fishingGame.hookX=Math.max(.08,Math.min(.92,fishingGame.hookX+steer*dt*.72));fishingGame.hookY=Math.min(1,fishingGame.elapsed/fishingGame.duration);
    var hook={x:fishingGame.hookX,y:fishingGame.hookY};
    for(var ai=0;ai<fishingGame.algae.length;ai++){var a=fishingGame.algae[ai];if(Math.hypot((hook.x-a.x)*1.15,hook.y-a.y)<.075){finishFishingMinigame(false);return;}}
    if(Math.hypot((hook.x-fishingGame.coinX)*1.15,hook.y-fishingGame.coinY)<.065){finishFishingMinigame(true);return;}if(fishingGame.hookY>=.99)finishFishingMinigame(false);
    var el=document.getElementById('fishingHook');el.style.left=(fishingGame.hookX*100)+'%';el.style.top=(fishingGame.hookY*100)+'%';
  }
  function startFishing(){
    if(player.hp<=0||inventory.mounted||fishingGame||Date.now()-lastFishingAt<3500)return;var lake=nearestLakeShore(player.x,player.y);if(!lake){toast('Подойди к берегу озера');return;}lastFishingAt=Date.now();
    var dx=player.x-lake.x,dy=player.y-lake.y,n=Math.sqrt(dx*dx/(lake.rx*lake.rx)+dy*dy/(lake.ry*lake.ry))||1,waterX=lake.x+dx/n*.94,waterY=lake.y+dy/n*.94;
    if(isCoopMode&&socket&&socket.connected)socket.emit('fishRequest',{});
    else{fishBobbers.push({x:player.x,y:player.y,waterX:waterX,waterY:waterY,createdAt:Date.now(),nickname:save.nickname||'Вы'});beginFishingMinigame({coinX:.25+Math.random()*.5,coinY:.59+Math.random()*.17,algae:[{x:.12+Math.random()*.76,y:.25+Math.random()*.22},{x:.12+Math.random()*.76,y:.80+Math.random()*.12}],duration:6500});}
  }
  function updateMobileFishingAction(){var b=document.getElementById('mobileFish');if(!b)return;var visible=player.hp>0&&!inventory.mounted&&!fishingGame&&!!nearestLakeShore(player.x,player.y);b.style.display=visible?'flex':'none';}
  function updateCampaignMobileInteract(){var b=document.getElementById('mobileInteract');if(!b)return;var target=null,label='Действие',i=campaignMissionIndex;if(campaignActive()&&campaignMissionAccepted&&!campaignSceneActive){if(i===6){target=campaignOps.stage===0?{x:7620,y:2580}:{x:5410,y:4820};label=campaignOps.stage===0?'Забрать посылку':'Передать посылку';}else if(i===13){target=campaignOps.stage===0?{x:5410,y:4820}:campaignOps.stage===1?{x:7900,y:2500}:null;label=campaignOps.stage===0?'Забрать пакет':'Передать пакет';}else if(i===24){target=campaignOps.stage===0?{x:7900,y:2500}:null;label='Поговорить';}else if(i===25){target=campaignOps.stage===0?{x:9750,y:9600}:null;label='Войти в штаб';}else if(i===29){target=campaignOps.stage===0?{x:9750,y:9600}:null;label='Поговорить';}}var near=!!target&&Math.hypot(player.x-target.x,player.y-target.y)<155;b.style.display=near?'flex':'none';b.innerHTML='✋<small>'+label+'</small>';}
  function updateNewMechanics(dt){
    updateSingleCampaignCheckpoint();updateHomeSaveUI();updateCampaignMobileInteract();
    if(inventory.interactCooldown>0)inventory.interactCooldown-=dt;
    if(inventory.actionCooldown>0)inventory.actionCooldown-=dt;
    if(inventory.smokeCooldown>0)inventory.smokeCooldown-=dt;
    if(smokePressStarted)smokeHeldVisual=Math.min(8,(Date.now()-smokePressStarted)/1000);
    if(smokeFaceTimer>0){smokeFaceTimer-=dt;if(smokeFaceTimer<=0)smokeFaceLevel=0;}
    for(var si=smokeClouds.length-1;si>=0;si--)if(Date.now()-smokeClouds[si].created>smokeClouds[si].life*1000)smokeClouds.splice(si,1);
    if(inventory.interactCooldown<=0 && player.hp>0) interactWorld(true);
    var danceActionLocked=player.danceUntil>Date.now();
    if(!danceActionLocked&&keys['b']&&inventory.selected===5&&inventory.actionCooldown<=0){placeBuildWall();inventory.actionCooldown=.35;}
    if(!danceActionLocked&&keys['v']&&inventory.actionCooldown<=0){toggleVehicleAction();inventory.actionCooldown=.35;}
    if(inventory.mounted==='bike')player.speed=390;
    else if(inventory.mounted==='bicycle')player.speed=340;
    else if(inventory.mounted==='car')player.speed=460;
    else player.speed=165;
    if(campaignActive()&&inventory.mounted&&singleCampaignData&&Number(singleCampaignData.vehicleServiceUntil||0)>Date.now())player.speed*=1.18;
    updateMobileVehicleAction();updateMobileFishingAction();
    if(!danceActionLocked&&keys['f']&&inventory.actionCooldown<=0){startFishing();inventory.actionCooldown=.6;}
        if(adminState.speedBoost)player.speed*=2;
    for(var wi=playerWalls.length-1;wi>=0;wi--){
      var w=playerWalls[wi];
      if(Math.hypot(w.x-player.x,w.y-player.y)>WORLD_W)playerWalls.splice(wi,1);
    }
  }
  function resetGame() {
    WORLD_W=isCoopMode?10000:14000;WORLD_H=isCoopMode?10000:14000;SPAWN_X=WORLD_W/2;SPAWN_Y=WORLD_H/2;HOSPITAL_POINT={x:2530,y:2430};POLICE_STATION_POINT={x:9130,y:9130};
    TRAFFIC_ROADS=isCoopMode?[1800,3900,6100,8200]:[1400,3600,5800,8000,10200,12400];SPAWN_X=WORLD_W/2;SPAWN_Y=WORLD_H/2;
    campaignWaypoint=null;campaignTaxi=null;campaignCityEvent=null;campaignCityEventTimer=55;hideCampaignTaxiBoard();configureModeShops();
    player.x = (!isCoopMode&&singleCampaignActive)?5270:WORLD_W/2; player.y = (!isCoopMode&&singleCampaignActive)?4978:WORLD_H/2;
    wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;policeUnits=[];policeSpawnTimer=0;arrestCooldown=0;arrestProgress=0;
    player.hp = player.maxHp; player.armor=0;
    player.hasRifle = false; player.ammo = 0;
    inventory.pistol=false; inventory.bike=(!isCoopMode&&singleCampaignActive)?0:(save.ownedVehicles.indexOf('bike')!==-1?1:0); inventory.bicycle=(!isCoopMode&&singleCampaignActive)?0:(save.ownedVehicles.indexOf('bicycle')!==-1?1:0); inventory.car=(!isCoopMode&&singleCampaignActive)?0:(save.ownedVehicles.indexOf('car')!==-1?1:0); inventory.wood=0;inventory.grenades=0;inventory.molotovs=0;thrownItems=[];firePatches=[]; inventory.cigarette=true; inventory.smokeStreak=0; inventory.lastSmokeAt=0; inventory.lastFoundVehicle='car'; inventory.selected=-1; smokeClouds=[]; inventory.mounted=null; campaignDrivenVehicle=null; enemyBullets=[]; refreshInventoryUI();
    player.dir = 0; player.visualDir = 0;
    player.attackCooldown = 0; player.interactCooldown = 0;
    player.meleeAnim = 0; player.muzzleFlash = 0; player.damageFlash = 0;
    player.bobPhase = 0; player.isMoving = false; player.deathTimer = 0;
    bullets = []; groundCoins = []; floatTexts = []; particles = []; bloodPools = [];
    dayPhase = 0.06; currentWeather = 'clear';
    weatherTimer = 0; weatherDuration = 120; lightningFlash = 0;
    lastTimeLabel = getTimeOfDayLabel(); weatherWarningShown = false; timeWarningFor = ''; lastDamageCause = 'бот';
    buildFixedWorld();
    initGangWorld();initCivilianNPCs();trafficCars=[];createVendingMachines();
    removeDeadBoss();
    spawnBoss();
    camera.x = Math.max(0, Math.min(WORLD_W - W, player.x - W/2));
    camera.y = Math.max(0, Math.min(WORLD_H - H, player.y - H/2));
  }
  function projectileHitsBuilding(x1,y1,x2,y2){
    var dx=x2-x1,dy=y2-y1,dist=Math.hypot(dx,dy),steps=Math.max(1,Math.ceil(dist/8));
    for(var si=1;si<=steps;si++){var t=si/steps;if(collidesWithBuilding(x1+dx*t,y1+dy*t,3))return true;}
    for(var wi=0;wi<playerWalls.length;wi++){var wall=playerWalls[wi];if(Math.hypot(x2-wall.x,y2-wall.y)<28)return true;}
    return false;
  }
  function collidesWithBuilding(x, y, radius) {
    var collisionRadius=Math.max(0,Number(radius)||0);
    if(isInLake(x,y,collisionRadius))return true;
    for (var i = 0; i < buildings.length; i++) {
      var b = buildings[i];
      // Broad phase: skip distant buildings before calculating distance to their walls.
      if(x<b.x-collisionRadius||x>b.x+b.w+collisionRadius||y<b.y-collisionRadius||y>b.y+b.h+collisionRadius)continue;
      if(b.isLandmarkCollision){if(x+collisionRadius>b.x&&x-collisionRadius<b.x+b.w&&y+collisionRadius>b.y&&y-collisionRadius<b.y+b.h)return true;continue;}
      // Дом имеет проходимый интерьер и дверной проём по центру нижней стены.
      function nearSegment(ax,ay,bx,by){var vx=bx-ax,vy=by-ay,t=((x-ax)*vx+(y-ay)*vy)/(vx*vx+vy*vy||1);t=Math.max(0,Math.min(1,t));var qx=ax+t*vx,qy=ay+t*vy;return Math.hypot(x-qx,y-qy)<radius;}
      var doorL=b.x+b.w/2-22,doorR=b.x+b.w/2+22,by=b.y+b.h;
      if(nearSegment(b.x,b.y,b.x+b.w,b.y)||nearSegment(b.x,b.y,b.x,by)||nearSegment(b.x+b.w,b.y,b.x+b.w,by)||nearSegment(b.x,by,doorL,by)||nearSegment(doorR,by,b.x+b.w,by))return true;
    }
    for(var shi=0;shi<shops.length;shi++){var sh=shops[shi];function shopSeg(ax,ay,bx,by){var vx=bx-ax,vy=by-ay,t=((x-ax)*vx+(y-ay)*vy)/(vx*vx+vy*vy||1);t=Math.max(0,Math.min(1,t));return Math.hypot(x-(ax+t*vx),y-(ay+t*vy))<radius;}var sl=sh.x-68,sr=sh.x+68,st=sh.y-34,sb=sh.y+48;if(shopSeg(sl,st,sr,st)||shopSeg(sl,st,sl,sb)||shopSeg(sr,st,sr,sb)||shopSeg(sl,sb,sh.x-13,sb)||shopSeg(sh.x+13,sb,sr,sb))return true;}
    // Стена — сплошной ориентированный отрезок с толщиной.
    // Проверяем расстояние от центра игрока до ближайшей точки всего сегмента.
    for(var wi=0;wi<playerWalls.length;wi++){
      var w=playerWalls[wi],wa=Number(w.angle)||0,wh=29;
      var wax=w.x-Math.cos(wa)*wh,way=w.y-Math.sin(wa)*wh;
      var wbx=w.x+Math.cos(wa)*wh,wby=w.y+Math.sin(wa)*wh;
      var wvx=wbx-wax,wvy=wby-way;
      var wt=((x-wax)*wvx+(y-way)*wvy)/(wvx*wvx+wvy*wvy||1);
      wt=Math.max(0,Math.min(1,wt));
      var wqx=wax+wt*wvx,wqy=way+wt*wvy;
      if(Math.hypot(x-wqx,y-wqy)<=Math.max(0,Number(radius)||0)+9)return true;
    }
    if(wantedRoadblockCollides(x,y,radius))return true;
    return false;
  }
  function inView(x, y, margin) {
    return x > camera.x - margin && x < camera.x + W + margin && y > camera.y - margin && y < camera.y + H + margin;
  }
  function isPlayerHidden() {
