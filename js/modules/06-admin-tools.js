  // ============ АДМИН-ПАНЕЛЬ ============
  adminQuickBtn.onclick = function() { if (!isOwner()) return; openAdminOverlay(); };
  document.getElementById('adminOverlayClose').onclick = function() {
    adminOverlay.classList.remove('active'); adminOverlayOpen = false;
  };
  adminOverlay.addEventListener('click', function(e) {
    if (e.target === adminOverlay) {
      adminOverlay.classList.remove('active'); adminOverlayOpen = false;
    }
  });
  adminOverlay.addEventListener('click', function(e) {
    var t = e.target;
    if (!t || t.tagName !== 'BUTTON') return;
    if (t.dataset.time) {
      var m = { morning:0.792, day:0.042, evening:0.292, night:0.458 };
      dayPhase = m[t.dataset.time] || 0.042;
      if(isCoopMode&&socket&&socket.connected)socket.emit('adminAction',{action:'time',dayPhase:dayPhase});
      toast('Время: ' + getTimeOfDayLabel()); return;
    }
    if (t.dataset.weather) { setWeather(t.dataset.weather); toast('Погода: ' + t.dataset.weather); return; }
    if (t.dataset.action) { handleAdminAction(t.dataset.action); return; }
    if (t.dataset.playerAction && t.dataset.playerId) {
      handleAdminPlayerAction(t.dataset.playerAction, t.dataset.playerId); return;
    }
  });
  function openAdminOverlay() {
    adminOverlay.style.zIndex='100';
    adminOverlayOpen = true;
    adminOverlay.classList.add('active');
    var coopMode=!!isCoopMode;
    var modeLabel=document.getElementById('adminModeLabel');if(modeLabel){modeLabel.textContent=coopMode?'КООПЕРАТИВ · ONLINE':'ОДИНОЧНАЯ КАМПАНИЯ';modeLabel.classList.toggle('coop',coopMode);}
    var campaignTools=document.getElementById('adminCampaignTools');if(campaignTools)campaignTools.style.display=campaignActive()?'block':'none';var missionSelect=document.getElementById('adminCampaignMissionSelect');if(missionSelect){var selectedMission=missionSelect.value;var missionOptions='<option value="">Выбери миссию…</option>';for(var mi=0;mi<CAMPAIGN_MISSIONS.length;mi++)missionOptions+='<option value="'+mi+'">'+(mi+1)+'. '+escapeHtml(CAMPAIGN_MISSIONS[mi].name)+'</option>';missionOptions+='<option value="yeti">Секретная история: Йети</option>';missionSelect.innerHTML=missionOptions;if(selectedMission&&missionSelect.querySelector('option[value="'+selectedMission+'"]'))missionSelect.value=selectedMission;}var buildActions=document.querySelectorAll('.adminBuildOnly');for(var bai=0;bai<buildActions.length;bai++)buildActions[bai].style.display=coopMode?'':'none';
    var coopOnly=document.querySelectorAll('#adminCoopOnly,#adminCoopEconomy,.adminCoopOnly');for(var ci=0;ci<coopOnly.length;ci++)coopOnly[ci].style.display=coopMode?'':'none';
    var soloActions=document.querySelectorAll('.admin-mode-action');for(var si=0;si<soloActions.length;si++)soloActions[si].style.display=coopMode?'none':'';
    renderAdminPlayers();
  }
  function renderAdminPlayers() {
    var title = document.getElementById('adminPlayersTitle');
    var list = document.getElementById('adminPlayersList');
    if (!isCoopMode || !currentRoomId) { title.style.display = 'none'; list.style.display = 'none'; return; }
    title.style.display = 'block'; list.style.display = 'block';
    var html = '', found = false;
    for (var id in remotePlayers) {
      found = true;
      var rp = remotePlayers[id];
      html += '<div class="admin-player-row">';
      html += '<div class="admin-player-name">👤 ' + escapeHtml(rp.nickname || 'Игрок') + '</div>';
      html += '<div style="display:flex;gap:5px;align-items:center;flex-wrap:wrap;margin:5px 0;">';
      html += '<input id="adminCoins_' + id + '" type="number" min="1" max="100000000" value="100" aria-label="Монеты игроку" style="width:105px;padding:7px;border-radius:7px;border:1px solid #777;background:#202820;color:#fff;">';
      html += '<button class="btn btn-small" data-player-action="giveCoins" data-player-id="' + id + '" style="min-width:auto;margin:0;padding:6px 9px;">$ Деньги</button>';
      html += '<input id="adminExp_' + id + '" type="number" min="1" max="1000000000" value="100" aria-label="EXP игроку" style="width:105px;padding:7px;border-radius:7px;border:1px solid #777;background:#202820;color:#fff;">';
      html += '<button class="btn btn-small" data-player-action="giveExp" data-player-id="' + id + '" style="min-width:auto;margin:0;padding:6px 9px;">⭐ EXP</button>';
      html += '</div><div style="display:flex; gap:4px; flex-wrap:wrap;">';
      html += '<button class="btn btn-small" data-player-action="teleport" data-player-id="' + id + '" style="padding:6px 10px; font-size:12px; min-width:auto; margin:0; background:#2980b9; box-shadow:0 3px 0 #1a5070;">📍 К игроку</button>';
      html += '<button class="btn btn-small" data-player-action="teleportToMe" data-player-id="' + id + '" style="padding:6px 10px; font-size:12px; min-width:auto; margin:0; background:#27ae60; box-shadow:0 3px 0 #1a6a3a;">⬅ К админу</button>';
      html += '<button class="btn btn-small" data-player-action="coins" data-player-id="' + id + '" style="padding:6px 10px; font-size:12px; min-width:auto; margin:0; background:#e67e22; box-shadow:0 3px 0 #a05a10;">$ +100</button>';
      html += '<button class="btn btn-small" data-player-action="kick" data-player-id="' + id + '" style="padding:6px 10px; font-size:12px; min-width:auto; margin:0; background:#f39c12; box-shadow:0 3px 0 #b06f00;">👢 Кик</button>';
      html += '<button class="btn btn-small" data-player-action="ban" data-player-id="' + id + '" style="padding:6px 10px; font-size:12px; min-width:auto; margin:0; background:#c0392b; box-shadow:0 3px 0 #6a1a10;">🚫 Бан</button>';
      html += '</div></div>';
    }
    if (!found) html = '<div style="color:#999; font-size:13px; padding:8px;">Нет других игроков</div>';
    list.innerHTML = html;
  }
  function setWeather(w) {
    currentWeather = w; weatherTimer = 0;
    if (isCoopMode && socket && socket.connected && ['clear','rain','storm','fog','snow','sand'].indexOf(w) !== -1) {
      socket.emit('adminAction', { action: 'weather', weather: w });
    }
  }
  function handleAdminAction(action) {
    if(action==='campaignReset'){resetSingleCampaignProgress();return;}
    if(action==='campaignMissionSelect'){startAdminSelectedCampaignMission();return;}
    if(campaignActive()&&['giveWood','freeBuild','clearBuilds'].indexOf(action)>=0){toast('Рубка дерева и строительство отключены в одиночной кампании',true);return;}
    if (action === 'godMode') {
      adminState.godMode = !adminState.godMode;
      if (adminState.godMode && player.hp > 0) player.hp = player.maxHp;
      toast(adminState.godMode ? 'Бессмертие ВКЛ' : 'Бессмертие ВЫКЛ');
    } else if (action === 'heal') {
      if (player.hp > 0) player.hp = player.maxHp; toast('HP восстановлено');
    } else if (action === 'restoreArmor') {
      if(player.hp<=0){toast('Нельзя восстановить броню после смерти',true);return;}player.armor=100;toast('Броня восстановлена до 100');
    } else if (action === 'clearWanted') {
      wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;policeUnits.length=0;policeSpawnTimer=0;toast('Розыск снят, полиция отозвана');
    } else if (action === 'giveThrowables') { inventory.grenades+=5;inventory.molotovs+=5;refreshInventoryUI();toast('💣 Выдано: 5 гранат и 5 коктейлей Молотова');
    } else if (action === 'givePistol') { inventory.pistol=true; player.hasRifle=true; player.ammo+=50; refreshInventoryUI(); toast('Пистолет выдан');
    } else if (action === 'giveWood') { inventory.wood += 30; refreshInventoryUI(); toast('+30 дерева');
    } else if (action === 'speedBoost') { adminState.speedBoost = !adminState.speedBoost; toast(adminState.speedBoost ? '⚡ Скорость ×2 включена' : 'Обычная скорость');
    } else if (action === 'freeBuild') { adminState.freeBuild=!adminState.freeBuild;toast(adminState.freeBuild?'🧱 Строитель без затрат включён':'🧱 Обычная стоимость строительства');
    } else if (action === 'refillAmmo') { player.ammo=999;toast('🔋 Боезапас пополнен до 999');
    } else if (action === 'clearEnemies') { if(isCoopMode&&!isWorldHost){toast('Очистить NPC может только ведущий мира',true);return;}var removed=0;for(var cei=0;cei<enemies.length;cei++){if(enemies[cei].hp>0){enemies[cei].hp=0;handleEnemyDeath(enemies[cei]);sendEnemyState(enemies[cei]);removed++;}}toast('🧹 Устранено NPC: '+removed);
    } else if (action === 'toggleCat') {
      if (!isCoopMode || !socket || !socket.connected) { toast('Кошку можно добавить только в кооперативе', true); return; }
      socket.emit('adminAction', { action: 'toggleCat' });
    } else if (action === 'clearBuilds') { playerWalls.length = 0; toast('🧹 Ваши стены убраны');
    } else if (action === 'campaignHeal' || action === 'campaignFullKit' || action === 'campaignMissionRestart' || action.indexOf('campaignTeleport')===0) {
      if(!campaignActive()){toast('Доступно только в одиночной кампании',true);return;}
      if(action==='campaignHeal'||action==='campaignFullKit'){if(player.hp<=0){toast('Сначала возродись',true);return;}player.hp=player.maxHp;if(action==='campaignFullKit'){player.armor=100;player.ammo=999;player.hasRifle=true;inventory.pistol=true;inventory.grenades=Math.max(inventory.grenades,5);inventory.molotovs=Math.max(inventory.molotovs,5);campaignHunger=100;campaignHungerClock=0;campaignStarveClock=0;refreshInventoryUI();toast('Полный комплект: здоровье, броня, оружие, патроны и еда');}else toast('Здоровье полностью восстановлено');}
      else if(action==='campaignMissionSkipMany'){if(campaignMissionIndex>=CAMPAIGN_MISSIONS.length){toast('Все доступные миссии уже пройдены',true);return;}var skipInput=document.getElementById('adminCampaignSkipCount'),skipCount=Math.floor(Number(skipInput&&skipInput.value));if(!Number.isSafeInteger(skipCount)||skipCount<1||skipCount>30){toast('Укажи число от 1 до 30',true);return;}var skipStart=campaignMissionIndex,skipEnd=Math.min(CAMPAIGN_MISSIONS.length,skipStart+skipCount);for(var si=skipStart;si<skipEnd;si++){if(campaignMissionDone.indexOf(si)<0)campaignMissionDone.push(si);}campaignMissionIndex=skipEnd;campaignRescueStarted=false;campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};campaignMissionStartKills=save.totalKills;campaignMissionStartLoot=Number(singleCampaignData&&singleCampaignData.searchCount||0);markDirty();writeSave();updateCampaignHintUI();toast('⏭ Пропущено миссий: '+(skipEnd-skipStart)+' · теперь: '+(campaignMissionIndex>=CAMPAIGN_MISSIONS.length?'конец кампании':CAMPAIGN_MISSIONS[campaignMissionIndex].name));}else if(action==='campaignMissionRestart'){if(campaignMissionIndex>=CAMPAIGN_MISSIONS.length){toast('Сюжетная цепочка уже завершена',true);return;}campaignMissionDone=campaignMissionDone.filter(function(i){return i!==campaignMissionIndex;});campaignMissionStartKills=save.totalKills;markDirty();writeSave();updateCampaignHintUI();toast('Прогресс текущей миссии сброшен');}
      else {var target=action==='campaignTeleportHome'?[5270,4890,'Стартовый дом']:action==='campaignTeleportRico'?[5410,4820,'К Рико']:action==='campaignTeleportGang'?[9750,9600,'South Bloods']:[7900,2500,'Восточный магазин'];player.x=target[0];player.y=target[1];player.isMoving=false;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));toast('Телепорт: '+target[2]);}
      return;
    } else if (action === 'grantCampaignCash' || action === 'grantCampaignAuthority' || action === 'fillCampaignHunger') {
      if(!campaignActive()){toast('Доступно только в одиночной кампании',true);return;}
      if(action==='fillCampaignHunger'){campaignHunger=100;campaignHungerClock=0;campaignStarveClock=0;writeSave();markDirty();toast('Сытость восстановлена');return;}
      var campaignInput=document.getElementById(action==='grantCampaignCash'?'adminCampaignCash':'adminCampaignAuthority');
      var campaignAmount=Math.floor(Number(campaignInput&&campaignInput.value));var campaignMax=action==='grantCampaignCash'?100000000:1000000;
      if(!Number.isSafeInteger(campaignAmount)||campaignAmount<1||campaignAmount>campaignMax){toast('Введи число от 1 до '+campaignMax,true);return;}
      if(action==='grantCampaignCash')save.coins=Math.min(100000000,save.coins+campaignAmount);else campaignAuthority=Math.min(1000000000,campaignAuthority+campaignAmount);
      markDirty();writeSave();toast(action==='grantCampaignCash'?'В кампанию добавлено $'+campaignAmount:'Авторитет увеличен на '+campaignAmount);return;
    } else if (action === 'addCoins' || action === 'grantSelfCoins' || action === 'grantSelfExp') {
      var expGrant = action === 'grantSelfExp';
      var amountInput = document.getElementById(expGrant ? 'adminSelfExpAmount' : 'adminSelfCoinsAmount');
      var grantAmount = Math.floor(Number(amountInput && amountInput.value));
      var grantMax = expGrant ? 1000000000 : 100000000;
      if (!Number.isSafeInteger(grantAmount) || grantAmount < 1 || grantAmount > grantMax) { toast('Введи число от 1 до ' + grantMax, true); return; }
      if (isCoopMode && socket && socket.connected) socket.emit('adminAction', { action: expGrant ? 'giveExp' : 'giveCoins', targetId: mySocketId, amount: grantAmount });
      else apiRequest(expGrant ? '/api/admin/grant-self-exp' : '/api/admin/grant-self', 'POST', { amount: grantAmount }).then(function(r){ applyServerProfile(r.profile); updateMenuInfo(); toast('Выдано: ' + grantAmount + (expGrant ? ' EXP' : ' монет')); }).catch(function(e){ toast(e.message, true); });
    } else if (action === 'teleport') {
      player.x = SPAWN_X; player.y = SPAWN_Y;
      camera.x = Math.max(0, Math.min(WORLD_W-W, player.x-W/2)); camera.y = Math.max(0, Math.min(WORLD_H-H, player.y-H/2));
      toast('Телепортирован');
    } else if (action === 'unlockAuras') {
      apiRequest('/api/admin/unlock-auras', 'POST', {}).then(function(r){ applyServerProfile(r.profile); renderShop(); toast('Все ауры разблокированы'); }).catch(function(e){ toast(e.message, true); });
    } else if (action === 'spawnBoss') {
      var bx = player.x + Math.cos(player.dir) * 360;
      var by = player.y + Math.sin(player.dir) * 360;
      spawnBoss(bx, by);
    } else if (action === 'teleportBoss') {
      var boss = null, best = Infinity;
      for (var bi = 0; bi < enemies.length; bi++) if (enemies[bi].isBoss && enemies[bi].hp > 0) {
        var bd = Math.hypot(enemies[bi].x-player.x, enemies[bi].y-player.y);
        if (bd < best) { best = bd; boss = enemies[bi]; }
      }
      if (!boss) toast('Живой босс не найден', true);
      else { player.x = boss.x - Math.cos(boss.dir || 0) * 90; player.y = boss.y - Math.sin(boss.dir || 0) * 90; camera.x = Math.max(0, Math.min(WORLD_W-W, player.x-W/2)); camera.y = Math.max(0, Math.min(WORLD_H-H, player.y-H/2)); toast('Телепорт к боссу'); }
    }
  }
  function handleAdminPlayerAction(action, targetId) {
    if (!isCoopMode || !socket || !socket.connected) { toast('Только в кооперативе', true); return; }
    if (!remotePlayers[targetId]) { toast('Игрок не найден', true); return; }
    if (action === 'teleport') {
      var target = remotePlayers[targetId];
      if (!target || !Number.isFinite(target.x) || !Number.isFinite(target.y)) { toast('Позиция игрока недоступна', true); return; }
      player.x = target.x - 42; player.y = target.y - 42;
      camera.x = Math.max(0, Math.min(WORLD_W-W, player.x-W/2));
      camera.y = Math.max(0, Math.min(WORLD_H-H, player.y-H/2));
      toast('Телепорт к ' + (target.nickname || 'игроку')); return;
    }
    if (action === 'giveCoins' || action === 'giveExp') {
      var field = document.getElementById((action === 'giveExp' ? 'adminExp_' : 'adminCoins_') + targetId);
      var amount = Math.floor(Number(field && field.value));
      var max = action === 'giveExp' ? 1000000000 : 100000000;
      if (!Number.isSafeInteger(amount) || amount < 1 || amount > max) { toast('Введи число от 1 до ' + max, true); return; }
      socket.emit('adminAction', { action: action, targetId: targetId, amount: amount }); return;
    }
    if(action==='givePistol'||action==='giveVehicles'||action==='giveWood'){toast('Это действие пока не поддерживается сервером',true);return;}
    socket.emit('adminAction', { action: action === 'coins' ? 'giveCoins' : action, targetId: targetId, amount: 100 });
  }

  function openSettings(from) {
    settingsReturnScreen = from;
    document.getElementById('toggleObjectShadows').classList.toggle('on', save.settings.objectShadows !== false);
    document.getElementById('toggleBloodEffects').classList.toggle('on', save.settings.bloodEffects !== false);
    document.getElementById('toggleSound').classList.toggle('on', save.settings.sound);
    document.getElementById('toggleMusic').classList.toggle('on', save.settings.music);
    document.getElementById('toggleCoords').classList.toggle('on', save.settings.showCoords);
    document.getElementById('toggleNotifications').classList.toggle('on', save.settings.notifications !== false);
    document.getElementById('toggleHideChat').classList.toggle('on', !!save.settings.hideChat);
    var trafficSelect=document.getElementById('trafficLevelSelect');if(trafficSelect)trafficSelect.value=save.settings.trafficLevel||'medium';
    showScreen('settings');
  }
  function showScreen(name) {
    for (var k in screens) screens[k].classList.remove('active');
    if (name !== 'game') screens[name].classList.add('active');
    currentScreen = name;
    if(gameContainer) gameContainer.classList.toggle('playing', name === 'game');
    var mobileActionsEl=document.getElementById('mobileActions'); if(mobileActionsEl) mobileActionsEl.style.visibility=name==='game'?'visible':'hidden';
    if(name!=='game')document.getElementById('gameContainer').classList.remove('smoking-selected');
    var invBar=document.getElementById('inventoryBar'); if(invBar) invBar.style.display=name==='game'?'flex':'none';
    if(name!=='game')closeWeaponWheel();
    var mapOverlay=document.getElementById('fullMapOverlay');if(mapOverlay&&name!=='game')mapOverlay.classList.remove('active');
    var mapBtn=document.getElementById('miniMapToggle');if(mapBtn)mapBtn.style.display=name==='game'?'block':'none';
    if (name !== 'game') {
      keys = {};
      btnState.attack = false;
      attackTouchId = null;
      joystick.active = false;
      joystick.touchId = null;
      joystick.dx = 0; joystick.dy = 0;
      joystick.baseX = 100; joystick.baseY = H - 150;
      joystick.knobX = joystick.baseX; joystick.knobY = joystick.baseY;
    }
    pauseBtn.classList.toggle('visible', name === 'game');
    var showChat = name === 'game' && isCoopMode && !save.settings.hideChat;
    chatBtn.classList.toggle('visible', showChat);
    applyChatVisibility();
    if (!showChat) {
      chatPanel.classList.remove('active'); chatOpen = false;
      chatFeed.innerHTML = '';
    }
    var showAdminBtn = name === 'game' && isOwner();
    adminQuickBtn.classList.toggle('visible', showAdminBtn);
    syncDiagnosticsButton();
    if (!showAdminBtn) { adminOverlay.classList.remove('active'); adminOverlayOpen = false; }
    if (name === 'menu') { updateMenuInfo(); syncOwnerMonitorButton(); }
    if (name === 'shop') renderShop();
    if (name === 'character') renderCharacterEditor();
  }
  // Keep the mobile canvas at native CSS resolution: the 1.25x supersampling pass
  // was pushing mid-range Android GPUs below the 60 FPS target for little visible gain.
  var adaptiveCanvasDprCap = 1.0;
  var currentCanvasDpr = 0;
  function resize() {
    var rect = canvas.getBoundingClientRect();
    W = rect.width || window.innerWidth || 800;
    H = rect.height || window.innerHeight || 600;
    var coarsePointer = !!(window.matchMedia && window.matchMedia('(pointer:coarse)').matches);
    var dpr = Math.min(window.devicePixelRatio || 1, coarsePointer ? adaptiveCanvasDprCap : 2);
    var pixelWidth = Math.round(W*dpr), pixelHeight = Math.round(H*dpr);
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight || currentCanvasDpr !== dpr) {
      canvas.width = pixelWidth; canvas.height = pixelHeight;
      ctx.setTransform(dpr,0,0,dpr,0,0);
      currentCanvasDpr = dpr;
    }
    if (!joystick.active) {
      joystick.baseX = 100; joystick.baseY = H - 150;
      joystick.knobX = joystick.baseX; joystick.knobY = joystick.baseY;
    }
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function(){ setTimeout(resize, 200); });

  function experienceLevelInfo(totalExp) {
    var remaining = Math.max(0, Math.floor(Number(totalExp) || 0)), level = 0;
    while (level < 100) { var needed = 100 * (level + 1); if (remaining < needed) return { level:level, into:remaining, needed:needed }; remaining -= needed; level++; }
    return { level:100, into:remaining, needed:0 };
  }
  async function refreshLeaderboard() {
    var list = document.getElementById('leaderboardList');
    if (!list) return;
    list.innerHTML = '<div class="leaderboard-empty">Загружаем рейтинг…</div>';
    try {
      var result = await apiRequest('/api/leaderboard', 'GET');
      var players = Array.isArray(result.players) ? result.players : [];
      if (!players.length) { list.innerHTML = '<div class="leaderboard-empty">Пока нет игроков в рейтинге</div>'; return; }
      list.innerHTML = players.map(function(p) {
        var rank = Number(p.rank) || 0, medal = rank===1?'🥇':rank===2?'🥈':rank===3?'🥉':('#'+rank);
        return '<div class="leaderboard-row'+(p.isYou?' you':'')+'"><div class="leaderboard-rank">'+medal+'</div><div><div class="leaderboard-name">'+escapeHtml(p.nickname || 'Игрок')+(p.isYou?' · вы':'')+'</div><div class="leaderboard-meta">Уровень '+Math.max(0,Number(p.level)||0)+' · '+Math.max(0,Number(p.totalExp)||0).toLocaleString('ru-RU')+' EXP</div></div><div class="leaderboard-values">'+formatCash(p.coins)+'</div></div>';
      }).join('');
      var own = players.find(function(p){return p.isYou;});
      document.getElementById('leaderboardSummary').textContent = own ? 'Твой результат: уровень '+own.level+' · '+Number(own.totalExp).toLocaleString('ru-RU')+' EXP' : 'Топ 100 игроков · ты пока вне первой сотни';
    } catch (error) { list.innerHTML = '<div class="leaderboard-empty">Не удалось загрузить рейтинг. Проверь подключение.</div>'; }
  }
  function openLeaderboard() { showScreen('leaderboard'); refreshLeaderboard(); }

  function updateMenuInfo() {
    var el = document.getElementById('menuInfo');
    var nick = save.nickname || 'Player';
    el.innerHTML =
      '<div class="coins-display">' + formatCash(save.coins) + '</div>' +
      '<div class="coins-display" style="color:#fff"><span>👤 ' + escapeHtml(nick) + '</span></div>' +
      '<div class="level-pill">⭐ Ур. ' + (Number(save.level)||0) + ' · ' + (Number(save.totalExp)||0).toLocaleString('ru-RU') + ' EXP</div>' +
      '<button class="btn btn-small btn-back" id="logoutBtn" style="min-width:auto;padding:8px 14px">Выйти</button>';
    document.getElementById('logoutBtn').onclick = function(){ syncAccountProfile().finally(function(){ forceLogout('Вы вышли из аккаунта'); }); };
    var playBtn = document.getElementById('playBtn');
    playBtn.textContent = (gameInProgress && player.hp > 0 && !isCoopMode) ? '▶ Продолжить' : '▶ Играть (одиночно)';
  }
  function openNicknameScreen(purpose) {
    nicknamePurpose = purpose;
    document.getElementById('nicknameInput').value = save.nickname;
    showScreen('nickname');
  }
  function getDeathCauseLabel(){
    var raw=String(lastDamageCause||'неизвестная причина');
    if(raw.indexOf('player|')===0){var parts=raw.split('|');return 'Убит игроком: '+(parts[1]||'неизвестный игрок')+(parts[2]?' · '+parts[2]:'');}
    if(/курен/i.test(raw))return 'Смерть от курения';
    if(/молн/i.test(raw))return 'Погиб от удара молнии';
    if(/босс/i.test(raw))return 'Убит боссом';
    if(/пистолета бота/i.test(raw))return 'Убит ботом из пистолета';
    if(/бот/i.test(raw))return 'Убит ботом'+(raw==='бот'?'':' · '+raw);
    return 'Причина смерти: '+raw;
  }
  function showCoopDeathScreen(){
    var overlay=document.getElementById('coopDeathOverlay'),cause=document.getElementById('coopDeathCause');
    if(cause)cause.textContent=getDeathCauseLabel();
    if(overlay)overlay.classList.add('active');
    keys={};btnState.attack=false;attackTouchId=null;joystick.active=false;joystick.dx=0;joystick.dy=0;
  }
  function hideCoopDeathScreen(){
    var overlay=document.getElementById('coopDeathOverlay');if(overlay)overlay.classList.remove('active');
  }
  function startCoopRespawn(){
    if(!isCoopMode||!socket||!socket.connected){toast('Нет соединения с сервером. Подождите подключения.',true);return;}
    var btn=document.getElementById('coopDeathRespawnBtn');if(btn){btn.disabled=true;btn.textContent='Возрождаемся…';}
    socket.emit('playerRespawn');
  }
  function showGameLoading(duration,onDone,intro){var overlay=document.getElementById('gameLoading'),cv=document.getElementById('loadingScene');if(!overlay||!cv){if(onDone)onDone();return;}overlay.classList.toggle('intro',!!intro);var sub=overlay.querySelector('.ah-loading-sub'),tip=overlay.querySelector('.ah-loading-tip');if(sub)sub.textContent=intro?'WELCOME TO LAS VEGAS · ENTERING THE CITY':'ENTERING THE CITY · PLEASE WAIT';if(tip)tip.textContent=intro?'Город просыпается. Улицы, машины и люди уже ждут тебя…':'Город готовится к твоему появлению…';overlay.classList.add('active');var lc=cv.getContext('2d'),oldCtx=ctx;ctx=lc;lc.clearRect(0,0,cv.width,cv.height);lc.fillStyle='#283237';lc.fillRect(0,280,840,120);for(var bx=0;bx<840;bx+=92){var bh=90+(bx*17%160);lc.fillStyle=bx%2?'#354148':'#465257';lc.fillRect(bx,280-bh,72,bh);lc.fillStyle='#d6b66e';for(var wy=300-bh;wy<270;wy+=22)for(var wx=bx+10;wx<bx+65;wx+=18)lc.fillRect(wx,wy,7,9);}lc.fillStyle='#171d20';lc.fillRect(0,320,840,80);lc.fillStyle='#d8bd7d';for(var mx=15;mx<840;mx+=150)lc.fillRect(mx,356,65,5);lc.fillStyle='#111719';lc.fillRect(500,295,150,42);lc.fillStyle='#d6aa59';lc.fillRect(516,288,92,14);lc.fillStyle='#080b0c';lc.beginPath();lc.arc(526,337,14,0,Math.PI*2);lc.arc(626,337,14,0,Math.PI*2);lc.fill();try{var look=getCharacterLook(save.character);drawHumanSprite(260,324,0,look,2.5,true,null,false,0);drawHumanSprite(330,324,Math.PI,look,2.1,false,null,false,0);drawHumanSprite(395,324,Math.PI/2,look,2.3,true,null,false,0);}catch(e){}ctx=oldCtx;var wait=Math.max(3600,Number(duration)||3600);setTimeout(function(){overlay.classList.remove('active','intro');if(sub)sub.textContent='ENTERING THE CITY · PLEASE WAIT';if(tip)tip.textContent='Город готовится к твоему появлению…';if(onDone)onDone();},wait);}
  function startGame() {
    hideCoopDeathScreen();
    resetGame();
    if(singleCampaignActive&&!isCoopMode){restoreSingleCampaignWorld();initCampaignUI();if(campaignMissionIndex===0&&(!campaignMissionDone||campaignMissionDone.length===0)){inventory.selected=-1;player.hasRifle=false;refreshInventoryUI();}}
    gameInProgress = true;
    showScreen('game');
    ensureAudio();
    showGameLoading();
    toast('E — подобрать транспорт · B — построить бесплатную стену · карта справа сверху');
    if (save.settings.music) startMusic();
  }

