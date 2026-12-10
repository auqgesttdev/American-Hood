  // ============ КООПЕРАТИВ ============
  function showCoopSection() {
    document.getElementById('coopModeSection').style.display = 'none';
    document.getElementById('coopConnectSection').style.display = 'flex';
    document.getElementById('coopLobbySection').style.display = 'none';
  }
  function showCoopLobby() {
    document.getElementById('coopConnectSection').style.display = 'none';
    var lobby=document.getElementById('coopLobbySection');lobby.style.display='block';
    if(!document.getElementById('roomCodeDisplay'))lobby.innerHTML='<div style="font-size:13px;color:#b9c9b8">Вы подключены к серверу</div><div class="room-code-display" id="roomCodeDisplay"></div><div class="players-list" id="playersList"></div><button class="btn btn-small btn-back" id="leaveRoomBtn">Выйти</button>';
    document.getElementById('roomCodeDisplay').textContent = currentSpaceMode === 'server' ? 'ОБЩИЙ СЕРВЕР' : (currentRoomId || '----');
    var leave=document.getElementById('leaveRoomBtn');if(leave)leave.onclick=function(){leaveRoom();showScreen('menu');};
    updatePlayersList();
  }
  function updatePlayersList() {
    var list = document.getElementById('playersList');
    if(!list)return;
    var html = '<div><b>Игроки:</b></div>';
    html += '<div>👤 ' + escapeHtml(save.nickname || 'Вы') + ' (вы)</div>';
    for (var id in remotePlayers) {
      html += '<div>👤 ' + escapeHtml(remotePlayers[id].nickname || 'Игрок') + '</div>';
    }
    list.innerHTML = html;
    if (adminOverlayOpen) renderAdminPlayers();
  }
  function connectSocket(callback) {
    if (typeof io === 'undefined') { toast('Socket.IO не загружен', true); return; }
    if (socket && socket.connected) { callback(); return; }
    if (connecting) return;
    connecting = true;
    try {
      socket = io(SERVER_URL || undefined, {
        auth: { token: authToken },
        transports: ['websocket', 'polling'],
        timeout: 10000, reconnection: true, reconnectionAttempts: Infinity,
        reconnectionDelay: 1000, reconnectionDelayMax: 5000
      });
    } catch(e) { toast('Не удалось подключиться', true); connecting = false; return; }
    var called = false;
    socket.on('connect', function() {
      mySocketId = socket.id; connecting = false;
      if (!called) { called = true; callback(); }
      else if (currentSpaceMode === 'server') socket.emit('joinServer');
      else if (currentSpaceMode === 'room' && currentRoomId) socket.emit('joinRoom', { roomId: currentRoomId, nickname: save.nickname, skin: save.currentSkin });
    });
    socket.on('connect_error', function(err) { connecting = false; if (err && err.message === 'AUTH_REQUIRED') forceLogout('Сессия истекла. Войдите снова.'); else toast('Сервер недоступен, повтор...', true); });
    socket.on('roomError', function(data){ currentRoomId = null; currentSpaceMode = ''; remotePlayers = {}; coopAutoStart=false; isCoopMode=false; showScreen('menu'); toast(data.message || 'Ошибка подключения', true); });
    socket.on('adminError', function(data){ toast(data.message || 'Нет прав администратора', true); });
    socket.on('ownerMonitorData', function(data){ if (isOwner() && ownerMonitorOpen) renderOwnerMonitor(data); });
    socket.on('petHeal', function(data){
      if (!data || !isCoopMode || !coopCat || coopCat.ownerId !== mySocketId) return;
      var healedHp = Number(data.hp);
      if (!Number.isFinite(healedHp)) return;
      player.hp = Math.max(0, Math.min(player.maxHp, healedHp));
      if (Number(data.amount) > 0) addFloatText(player.x, player.y - 28, '+' + Number(data.amount) + ' HP', '#7dff9b');
    });
    socket.on('petState', function(data){
      if (!data || data.type !== 'cat') return;
      if (data.active) {
        coopCat = { active:true, ownerId:data.ownerId, x:Number(data.x)||0, y:Number(data.y)||0, dir:Number(data.dir)||0, moving:false, targetX:Number(data.x)||0, targetY:Number(data.y)||0, targetDir:Number(data.dir)||0 };
        toast('🐈 Кошка теперь бегает рядом!');
      } else {
        coopCat = null;
        toast('🐾 Кошка ушла');
      }
    });
    socket.on('petUpdate', function(data){
      if (!data || data.type !== 'cat' || !coopCat || data.ownerId !== coopCat.ownerId) return;
      coopCat.targetX = Number(data.x)||0; coopCat.targetY = Number(data.y)||0; coopCat.targetDir = Number(data.dir)||0; coopCat.moving = !!data.moving;
    });
    socket.on('adminTeleport',function(data){if(data&&Number.isFinite(data.x)&&Number.isFinite(data.y)){player.x=data.x;player.y=data.y;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));toast('Администратор переместил вас к себе');}});
    socket.on('adminGift',function(data){if(!data)return;if(data.item==='givePistol'){inventory.pistol=true;player.hasRifle=true;player.ammo+=50;}else if(data.item==='giveVehicles'){inventory.bike++;inventory.car++;}else if(data.item==='giveWood'){inventory.wood+=30;}refreshInventoryUI();toast('Владелец выдал предмет');});
    socket.on('profileUpdated', function(data){ if (data.profile) { applyServerProfile(data.profile); updateMenuInfo(); renderShop(); } toast(data.message || 'Профиль обновлён'); });
    socket.on('progressUpdated', function(data){ if(data && data.profile){applyServerProfile(data.profile);updateMenuInfo();if(data.awardedExp)toast('+'+data.awardedExp+' EXP · уровень '+save.level);}});
    socket.on('roomState', function(state) {
      if (!state || state.spaceType !== 'server') return;
      currentSpaceMode = 'server';
      isWorldHost = !!(state.hostId === mySocketId);
      worldRevision = Number(state.worldRevision) || 0;
      if (coopAutoStart) {
        coopAutoStart = false;
        leaveSingleCampaign();
        isCoopMode = true;
        startGame();
      }
      if (state.worldState) applyWorldSnapshot(state.worldState);
      remotePlayers = {};
      for (var id in (state.players || {})) if (id !== mySocketId) { remotePlayers[id] = state.players[id]; remotePlayers[id].targetX = remotePlayers[id].x; remotePlayers[id].targetY = remotePlayers[id].y; remotePlayers[id].targetDir = remotePlayers[id].dir; remotePlayers[id].lastSeen = Date.now(); }
      coopCat = state.pet && state.pet.type === 'cat' ? { active:true, ownerId:state.pet.ownerId, x:Number(state.pet.x)||0, y:Number(state.pet.y)||0, dir:Number(state.pet.dir)||0, moving:!!state.pet.moving, targetX:Number(state.pet.x)||0, targetY:Number(state.pet.y)||0, targetDir:Number(state.pet.dir)||0 } : null;
    });
    socket.on('roomHostChanged', function(data) {
      isWorldHost = !!(data && data.hostId === mySocketId);
      if (isWorldHost) { lastWorldSnapshotAt = 0; toast('Вы стали ведущим мира'); }
    });
    socket.on('worldState', function(data) {
      if (!data || Number(data.revision) <= worldRevision) return;
      applyWorldSnapshot(data);
    });
    socket.on('worldAction', function(data) { applyWorldAction(data); });
    socket.on('fishCast',function(data){if(!data)return;fishBobbers.push({x:Number(data.x),y:Number(data.y),waterX:Number(data.waterX),waterY:Number(data.waterY),createdAt:Date.now(),nickname:String(data.nickname||'Игрок')});});
    socket.on('fishGameStart',function(data){if(data)beginFishingMinigame(data);});
    socket.on('fishGameResolved',function(data){if(!data)return;if(fishingGame){fishingGame.finished=true;fishingGame.closeAt=Date.now()+1150;document.getElementById('fishingStatus').textContent=data.success?'🪙 Монета поймана!':'🌿 Водоросли! Улов сорвался';}
      if(data.success){var reward=Math.max(0,Number(data.value)||0);save.coins+=reward;markDirty();addFloatText(player.x,player.y-28,'+'+reward+' 🪙 · '+String(data.fish||'Рыба'),'#ffd76b');playCoin();toast('🎣 '+String(data.fish||'Рыба')+' · +'+reward+' монет');}else toast('🌿 Улов сорвался',true);});
    socket.on('pickupDenied', function(data) { /* cooldown key remains briefly to prevent request spam */ });
    socket.on('resourceDenied', function(data) { /* cooldown prevents rapid retries */ });
    socket.on('chestDenied', function(data) { /* cooldown prevents rapid retries */ });
    socket.on('houseDenied', function(data) { /* cooldown prevents rapid retries */ });
    socket.on('resourceGranted', function(data) {
      if(!data)return;delete pendingCoopObjects[data.kind+':'+data.index];
      if(data.kind==='tree'){inventory.wood+=Number(data.wood)||3;addFloatText(player.x,player.y-24,'+3 🪵','#d8b27a');toast('🪵 Получено 3 дерева');}
      refreshInventoryUI();
    });
    socket.on('chestGranted', function(data) {if(!data)return;delete pendingCoopObjects['chest:'+data.index];var chest=chests[Number(data.index)];if(chest)openChest(chest,true,data.respawnAt);});
    socket.on('pickupGranted', function(data) {
      if(data&&data.key)delete pendingCoopPickups[data.key];
      if(!data)return;
      if(data.type==='coin'){save.coins+=Math.max(0,Number(data.value)||0);markDirty();addFloatText(player.x,player.y-22,'+'+data.value,'#ffd700');playCoin();}
      else if(data.type==='medkit'){player.hp=Math.max(0,Math.min(player.maxHp,Number(data.hp)||0));addFloatText(player.x,player.y-22,'+'+(Number(data.heal)||0)+' HP','#2ecc71');playHeal();}else if(data.type==='armor'){player.armor=Math.max(0,Math.min(100,Number(data.armor)||0));addFloatText(player.x,player.y-22,'🛡️ +'+(Number(data.amount)||100),'#7dd3fc');}
    });
    socket.on('playerJoined', function(p) {
      p.lastSeen = Date.now(); p.targetX = p.x; p.targetY = p.y; p.targetDir = p.dir; remotePlayers[p.id] = p;
      toast(p.nickname + ' присоединился'); addSystemChat('👋 ' + (p.nickname || 'Игрок') + ' зашёл в комнату'); updatePlayersList();
    });
    socket.on('playerLeft', function(id) {
      var n = remotePlayers[id] ? remotePlayers[id].nickname : 'Игрок';
      delete remotePlayers[id];
      toast(n + ' покинул комнату'); addSystemChat('🚪 ' + n + ' вышел из комнаты'); updatePlayersList();
    });
    socket.on('playerMoved', function(data) {
      if (data.id === mySocketId) return;
      if (!remotePlayers[data.id]) remotePlayers[data.id] = { id: data.id };
      var rp = remotePlayers[data.id];
      if (rp.x === undefined) { rp.x = data.x; rp.y = data.y; rp.dir = data.dir; }
      rp.targetX = data.x; rp.targetY = data.y; rp.targetDir = data.dir;
      rp.hp = data.hp; rp.armor=Math.max(0,Math.min(100,Number(data.armor)||0)); rp.nickname = data.nickname;
      rp.skin = data.skin; rp.character=sanitizeCharacter(data.character||rp.character); rp.moving = data.moving; rp.smoking=!!data.smoking; rp.smokeFaceLevel=Math.max(0,Math.min(8,Number(data.smokeFaceLevel)||0));
      rp.mounted = data.mounted === 'bike' || data.mounted === 'bicycle' || data.mounted === 'car' ? data.mounted : null;
      rp.selected = Number(data.selected) || 0;
      rp.dance = Number(data.dance)||0; rp.danceUntil=Number(data.danceUntil)||0;
      rp.bikeStunt=false; rp.bicycleStunt=false;
      rp.lastSeen = Date.now();
    });
    socket.on('chatMessage', function(msg) {
      addChatMessage(msg.nickname, msg.text);
      addChatFeed(msg.nickname, msg.text);
    });
    socket.on('environmentEffect', function(data) {
      if(!data||data.type!=='lightning'||data.targetId===mySocketId)return;
      var ex=Number(data.x),ey=Number(data.y);
      if(Number.isFinite(ex)&&Number.isFinite(ey)){addParticles(ex,ey,'#fff3a6',24,230);addParticles(ex,ey,'#f5d76e',14,150);}
    });
    socket.on('playerDamaged', function(data) {
      if (data.targetId === mySocketId) {
        player.hp = Math.max(0, Number(data.hp) || 0); player.armor=Math.max(0,Math.min(100,Number(data.armor)||0));
        if(data.knockback&&Number.isFinite(Number(data.knockback.x))&&Number.isFinite(Number(data.knockback.y))){player.x=Number(data.knockback.x);player.y=Number(data.knockback.y);}
        var damageCause=String(data.cause||'');
        lastDamageCause=/игрока/i.test(damageCause)?'player|'+String(data.killerNickname||'другой игрок')+'|'+damageCause:(damageCause||data.killerNickname||'другой игрок');
        player.damageFlash = 0.3; playDamage();
        addParticles(player.x, player.y, '#e74c3c', 7, 140);
      }
    });
    socket.on('playerRespawnError', function(data) {
      var respawnBtn=document.getElementById('coopDeathRespawnBtn');if(respawnBtn){respawnBtn.disabled=false;respawnBtn.textContent='↻ Возродиться';}
      toast(data&&data.message?data.message:'Не удалось возродиться. Попробуйте ещё раз.',true);
    });
    socket.on('playerRespawned', function(data) {
      if(!isCoopMode||!data)return;
      player.x=Number(data.x)||5000;player.y=Number(data.y)||5000;
      player.hp=Math.max(1,Math.min(player.maxHp,Number(data.hp)||100));
      player.armor=Math.max(0,Math.min(100,Number(data.armor)||0));
      player.deathTimer=0;player.mounted=null;inventory.mounted=null;inventory.selected=0;refreshInventoryUI();player.isMoving=false;player.damageFlash=0;
      player.dir=0;player.visualDir=0;lastDamageCause='бот';lastSyncTime=0;
      var respawnBtn=document.getElementById('coopDeathRespawnBtn');if(respawnBtn){respawnBtn.disabled=false;respawnBtn.textContent='↻ Возродиться';}
      gameInProgress=true;
      var deathOverlay=document.getElementById('coopDeathOverlay');if(deathOverlay)deathOverlay.classList.remove('active');
      showScreen('game');
      camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));
      camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
      toast('Вы возродились на спавне');
    });
    socket.on('killFeed', function(data) { if (data && data.message) addSystemChat(data.message); });
    socket.on('bossSpawn', function(data) {
      if (data && Number.isFinite(Number(data.x)) && Number.isFinite(Number(data.y))) spawnBoss(data.x, data.y, true);
    });
    socket.on('adminGiveCoins', function(data) {
      save.coins += (data.amount || 100); markDirty(); writeSave();
      toast('Владелец выдал вам ' + (data.amount || 100) + ' монет');
    });
    socket.on('adminKicked', function(data) {
      toast(data.reason || 'Вас выгнал владелец', true);
      leaveRoom(); gameInProgress = false; showScreen('menu');
    });
    socket.on('adminBanned', function(data) {
      toast(data.reason || 'Вы забанены', true);
      leaveRoom(); gameInProgress = false; showScreen('menu');
    });
    socket.on('banned', function(data) {
      toast(data.reason || 'Забанен', true);
      if (socket) { socket.disconnect(); socket = null; }
      gameInProgress = false; showScreen('menu');
    });
    socket.on('adminWeather', function(data) {
      if (data.weather) { currentWeather = data.weather; weatherTimer = 0; toast('Погода: ' + data.weather); }
      if (Number.isFinite(Number(data.dayPhase))) { dayPhase=Math.max(0,Math.min(1,Number(data.dayPhase))); lastTimeLabel=getTimeOfDayLabel(); toast('Время: '+getTimeOfDayLabel()); }
    });
    socket.on('disconnect', function() { mySocketId = null; coopCat = null; toast('Отключено, переподключение...', true); });
  }
  function joinPublicServer() {
    if (connecting || currentSpaceMode === 'server' && socket && socket.connected) return;
    coopAutoStart = true;
    currentSpaceMode = 'server';
    currentRoomId = 'СЕРВЕР';
    showScreen('coop');
    connectSocket(function() {
      socket.emit('joinServer');
    });
  }
  function sendEnemyState(enemy) {
    if (!enemy) return;
    sendWorldAction('enemyState',{index:enemies.indexOf(enemy),enemy:{hp:enemy.hp,x:enemy.x,y:enemy.y,state:enemy.state,lastSeenX:enemy.lastSeenX,lastSeenY:enemy.lastSeenY,respawnAt:enemy.respawnAt||0}});
  }
  function sendWorldAction(type, details) {
    if (isCoopMode && socket && socket.connected) socket.emit('worldAction', Object.assign({ type:type }, details || {}));
  }
  function applyWorldAction(data) {
    if (!data || data.actorId === mySocketId) return;
    var i = Number(data.index);
    if (data.type === 'treeCut' && Number.isInteger(i) && trees[i]) trees[i].cut = true;
    else if (data.type === 'enemyBlood' && Number.isFinite(Number(data.x)) && Number.isFinite(Number(data.y))) addBloodPool(Number(data.x),Number(data.y),data.boss===true);
    else if (data.type === 'vehicleFound' && Number.isInteger(i) && vehicles[i]) vehicles[i].found = true;
    else if (data.type === 'chestOpened' && Number.isInteger(i) && chests[i]) { chests[i].opened = true; chests[i].respawnAt = Number(data.respawnAt) || Date.now()+RESPAWN_TIME; }
    else if (data.type === 'houseSearched' && Number.isInteger(i) && buildings[i]) buildings[i].searchedUntil = Number(data.searchedUntil) || Date.now()+DAY_CYCLE_DURATION*1000;
    else if (data.type === 'wallPlaced' && data.item && Number.isFinite(Number(data.item.x)) && Number.isFinite(Number(data.item.y))) playerWalls.push(data.item);
    else if (data.type === 'wallDamaged') { var wallIndex=-1;if(Number.isFinite(Number(data.x))&&Number.isFinite(Number(data.y))){var nearestWallDistance=30;for(var wallFind=0;wallFind<playerWalls.length;wallFind++){var wallCandidate=playerWalls[wallFind],wallDistance=Math.hypot(wallCandidate.x-Number(data.x),wallCandidate.y-Number(data.y));if(wallDistance<nearestWallDistance){nearestWallDistance=wallDistance;wallIndex=wallFind;}}}if(wallIndex<0&&Number.isInteger(i)&&playerWalls[i])wallIndex=i;if(wallIndex>=0){if(data.destroyed||Number(data.hp)<=0){playerWalls.splice(wallIndex,1);toast('🧱 Стена разрушена');}else{playerWalls[wallIndex].hp=Math.max(0,Number(data.hp)||0);addParticles(playerWalls[wallIndex].x,playerWalls[wallIndex].y,'#c58a58',5,55);}} }
    else if (data.type === 'fishingCast' && Number.isFinite(Number(data.x)) && Number.isFinite(Number(data.y))) fishBobbers.push({x:Number(data.x),y:Number(data.y),waterX:Number(data.waterX),waterY:Number(data.waterY),createdAt:Date.now(),nickname:String(data.nickname||'Игрок')});
    else if (data.type === 'thrownItem' && data.item && Number.isFinite(Number(data.item.x)) && Number.isFinite(Number(data.item.y))) thrownItems.push(data.item);
    else if (data.type === 'smokeCloud' && data.item && Number.isFinite(Number(data.item.x)) && Number.isFinite(Number(data.item.y))) smokeClouds.push(data.item);
    else if (data.type === 'playerBullet' && data.item && Number.isFinite(Number(data.item.x)) && Number.isFinite(Number(data.item.y))) remoteBullets.push(Object.assign({},data.item,{life:Number(data.item.life)||1.5}));
    else if (data.type === 'playerMelee' && remotePlayers[data.actorId]) { remotePlayers[data.actorId].meleeAt=Date.now(); remotePlayers[data.actorId].meleeDir=Number(data.dir)||0; }
    else if (data.type === 'coinCollected') {
      for (var ci=groundCoins.length-1;ci>=0;ci--) if (Math.hypot(groundCoins[ci].x-Number(data.x),groundCoins[ci].y-Number(data.y))<28) { groundCoins.splice(ci,1); break; }
    } else if (data.type === 'medkitCollected') {
      var best=-1,dist=45;for(var mi=0;mi<medkits.length;mi++){var md=Math.hypot(medkits[mi].x-Number(data.x),medkits[mi].y-Number(data.y));if(md<dist){dist=md;best=mi;}}
      if(best>=0){medkits[best].active=false;medkits[best].respawnAt=Number(data.respawnAt)||Date.now()+MEDKIT_RESPAWN;}
    } else if(data.type==='armorCollected'){var abi=-1,abd=48;for(var abi2=0;abi2<armors.length;abi2++){var ad=Math.hypot(armors[abi2].x-Number(data.x),armors[abi2].y-Number(data.y));if(ad<abd){abd=ad;abi=abi2;}}if(abi>=0){armors[abi].active=false;armors[abi].respawnAt=Number(data.respawnAt)||Date.now()+60000;}}
    else if (data.type === 'enemyState' && Number.isInteger(i) && enemies[i] && data.enemy) {
      var en=enemies[i], st=data.enemy, previousHp=Number(en.hp)||0;
      if(Number.isFinite(Number(st.hp))) en.hp=Math.max(0,Math.min(en.maxHp||500,Number(st.hp)));
      if(Number.isFinite(Number(st.x))) en.x=Number(st.x);
      if(Number.isFinite(Number(st.y))) en.y=Number(st.y);
      if(typeof st.state==='string') en.state=st.state;
      if(Number.isFinite(Number(st.lastSeenX))) en.lastSeenX=Number(st.lastSeenX);
      if(Number.isFinite(Number(st.lastSeenY))) en.lastSeenY=Number(st.lastSeenY);
      en.respawnAt=Number(st.respawnAt)||0;
      if(previousHp>0&&en.hp<=0&&(!isCoopMode||isWorldHost)) handleEnemyDeath(en);
    }
  }

  var remoteBullets = [];
  var pendingCoopPickups = Object.create(null), pendingCoopObjects = Object.create(null);
  function requestCoopObject(eventName,key,payload){if(!isCoopMode||!socket||!socket.connected)return false;var now=Date.now();if(pendingCoopObjects[key]&&now-pendingCoopObjects[key]<700)return true;pendingCoopObjects[key]=now;socket.emit(eventName,payload);return true;}
  function requestCoopResource(kind,index){return requestCoopObject('resourceRequest',kind+':'+index,{kind:kind,index:index});}
  function requestCoopChest(index){return requestCoopObject('chestRequest','chest:'+index,{index:index});}
  function requestCoopHouse(index){return requestCoopObject('houseRequest','house:'+index,{index:index});}
  function requestCoopPickup(type,x,y) {
    if (!isCoopMode || !socket || !socket.connected) return false;
    var key=type+':'+Math.round(x)+':'+Math.round(y), now=Date.now();
    if(pendingCoopPickups[key] && now-pendingCoopPickups[key]<600)return true;
    pendingCoopPickups[key]=now;
    socket.emit('pickupRequest',{type:type,x:x,y:y,key:key});
    return true;
  }
  function makeWorldSnapshot() {
    return {
      lakes: lakes, enemies: enemies, trees: trees, bushes: bushes, chests: chests, fishBobbers: fishBobbers,
      groundCoins: groundCoins, medkits: medkits, armors: armors, vehicles: vehicles,
      playerWalls: playerWalls, thrownItems: thrownItems,
      firePatches: firePatches, smokeClouds: smokeClouds, bloodPools: bloodPools,
      buildings: buildings, enemyBullets: enemyBullets,
      dayPhase: dayPhase, currentWeather: currentWeather,
      weatherTimer: weatherTimer, weatherDuration: weatherDuration
    };
  }
  function applyWorldSnapshot(data) {
    if (!data || typeof data !== 'object') return;
    if (Array.isArray(data.lakes)) lakes = data.lakes;
    if (Array.isArray(data.enemies)) {
      var snapshotNow = Date.now();
      enemies = data.enemies.map(function(incoming, index) {
        var lockedUntil = Number(enemyDeathLocks[index]) || 0;
        if (lockedUntil > snapshotNow) {
          return Object.assign({}, incoming, { hp:0, respawnAt:lockedUntil, state:'idle' });
        }
        if (lockedUntil && snapshotNow >= lockedUntil && Number(incoming && incoming.hp) > 0) delete enemyDeathLocks[index];
        return incoming;
      });
    }
    if (Array.isArray(data.trees)) trees = data.trees;
    if (Array.isArray(data.bushes)) bushes = data.bushes;
    chests = [];
    if (Array.isArray(data.fishBobbers)) fishBobbers = data.fishBobbers.filter(function(b){return b&&Number.isFinite(Number(b.x))&&Number.isFinite(Number(b.y))&&Date.now()-Number(b.createdAt||0)<20000;});
    if (Array.isArray(data.bloodPools)) bloodPools = data.bloodPools.filter(function(b){return b&&Number.isFinite(Number(b.x))&&Number.isFinite(Number(b.y))&&Date.now()-Number(b.createdAt||0)<5000;}).slice(-40);
    if (Array.isArray(data.groundCoins)) groundCoins = data.groundCoins;
    if (Array.isArray(data.medkits)) medkits = data.medkits;
    if (Array.isArray(data.armors)) armors = data.armors;
    if (Array.isArray(data.vehicles)) vehicles = data.vehicles;
    if (Array.isArray(data.playerWalls)) playerWalls = data.playerWalls;

    if (Array.isArray(data.thrownItems)) thrownItems = data.thrownItems;
    if (Array.isArray(data.firePatches)) firePatches = data.firePatches;
    if (Array.isArray(data.smokeClouds)) smokeClouds = data.smokeClouds;
    if (Array.isArray(data.buildings)) buildings = data.buildings;
    if (Array.isArray(data.enemyBullets)) enemyBullets = data.enemyBullets;
    if (Number.isFinite(Number(data.dayPhase))) dayPhase = Number(data.dayPhase);
    if (['clear','rain','storm','fog','snow','sand'].indexOf(data.currentWeather) !== -1) currentWeather = data.currentWeather;
    if (Number.isFinite(Number(data.weatherTimer))) weatherTimer = Number(data.weatherTimer);
    if (Number.isFinite(Number(data.weatherDuration))) weatherDuration = Number(data.weatherDuration);
    if (Number.isFinite(Number(data.revision))) worldRevision = Math.max(worldRevision, Number(data.revision));
  }

  function createRoom() {
    currentSpaceMode = 'room';
    connectSocket(function() {
      var code = generateRoomCode();
      socket.emit('joinRoom', { roomId: code, nickname: save.nickname, skin: save.currentSkin });
      currentRoomId = code; showCoopLobby(); toast('Комната: ' + code);
    });
  }
  function joinRoom(code) {
    currentSpaceMode = 'room';
    connectSocket(function() {
      socket.emit('joinRoom', { roomId: code, nickname: save.nickname, skin: save.currentSkin });
      currentRoomId = code; showCoopLobby(); toast('Вы в комнате ' + code);
    });
  }
  function leaveRoom() {
    if (socket && currentRoomId) socket.emit('leaveRoom');
    if (socket) { socket.disconnect(); socket = null; }
    remotePlayers = {}; currentRoomId = null; mySocketId = null; isCoopMode = false; currentSpaceMode = ''; isWorldHost = false; worldRevision = 0;
    chatMessages = []; chatPanel.classList.remove('active'); chatOpen = false;
    chatFeed.innerHTML = '';
    adminOverlay.classList.remove('active'); adminOverlayOpen = false;
  }
  function disconnectSocket() {
    if (socket) { socket.disconnect(); socket = null; }
    remotePlayers = {}; currentRoomId = null; mySocketId = null; currentSpaceMode = ''; isWorldHost = false; worldRevision = 0;
  }
  function generateRoomCode() {
    var chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', code = '';
    for (var i = 0; i < 4; i++) code += chars[Math.floor(Math.random()*chars.length)];
    return code;
  }

