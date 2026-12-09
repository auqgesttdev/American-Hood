
(function(){
  window.addEventListener('error',function(e){try{var box=document.getElementById('runtimeErrorPanel');if(!box){box=document.createElement('div');box.id='runtimeErrorPanel';box.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#651f1f;color:#fff;padding:12px;border:2px solid #ff8c8c;border-radius:10px;font:12px/1.4 monospace;white-space:pre-wrap;max-height:35vh;overflow:auto';document.body.appendChild(box);}box.textContent='ОШИБКА ИГРЫ: '+(e.message||'неизвестная ошибка')+'\nСтрока: '+(e.lineno||'?');}catch(_){}});
  window.addEventListener('unhandledrejection',function(e){try{var box=document.getElementById('runtimeErrorPanel');if(!box){box=document.createElement('div');box.id='runtimeErrorPanel';box.style.cssText='position:fixed;left:8px;right:8px;bottom:8px;z-index:99999;background:#651f1f;color:#fff;padding:12px;border:2px solid #ff8c8c;border-radius:10px;font:12px/1.4 monospace;white-space:pre-wrap;max-height:35vh;overflow:auto';document.body.appendChild(box);}box.textContent='ОШИБКА ЗАПРОСА: '+String(e.reason||'неизвестная ошибка');}catch(_){}});
  var SERVER_URL = window.__AH_LIVE_TEST_ENABLED__ === true ? window.location.origin : 'https://forest-robbery.onrender.com';
  var authToken = localStorage.getItem('forestRobberToken') || '';
  var authUser = null;
  var authMode = 'login';
  var profileSyncInFlight = false;
  var sessionRestoreInFlight = false;
  var lastKnownServerCoins = 0;
  var singleCampaignActive = false, singleCampaignData = null, coopSaveSnapshot = null;
  var campaignCheckpointAt=0,campaignCloudCheckpointAt=0,campaignCloudSaveInFlight=false;

  async function apiRequest(path, method, body) {
    var headers = { 'Content-Type': 'application/json' };
    if (authToken) headers.Authorization = 'Bearer ' + authToken;
    var response = await fetch(SERVER_URL + path, { method: method || 'GET', headers: headers, body: body ? JSON.stringify(body) : undefined });
    var data = await response.json().catch(function(){ return {}; });
    if (!response.ok) {
      var requestError = new Error(data.error || ('Ошибка сервера: ' + response.status));
      requestError.status = response.status;
      throw requestError;
    }
    return data;
  }
  function applyServerProfile(profile) {
    if (!profile) return;
    authUser = { id: profile.id, nickname: profile.nickname, isAdmin: !!profile.isAdmin };
    save.nickname = profile.nickname;
    syncOwnerMonitorButton();
    syncDiagnosticsButton();
    save.coins = Math.max(0, Number(profile.coins) || 0);
    lastKnownServerCoins = save.coins;
    save.unlockedSkins = Array.isArray(profile.unlockedSkins) ? profile.unlockedSkins : ['default'];
    save.currentSkin = profile.currentSkin || 'default';
    save.character = sanitizeCharacter(profile.settings && profile.settings.character || save.character);
    save.unlockedAuras = Array.isArray(profile.unlockedAuras) ? profile.unlockedAuras : ['none'];
    save.currentAura = profile.currentAura || 'none';
    save.totalKills = Math.max(0, Number(profile.totalKills) || 0);
    save.totalExp = Math.max(0, Number(profile.totalExp) || 0);
    save.level = Math.max(0, Math.min(100, Number(profile.level) || 0));
    save.ownedVehicles = Array.isArray(profile.ownedVehicles) ? profile.ownedVehicles.filter(function(v){return v==='bike'||v==='car'||v==='bicycle';}) : [];
    if (gameInProgress && !singleCampaignActive) { inventory.bike = save.ownedVehicles.indexOf('bike')!==-1?1:0; inventory.car = save.ownedVehicles.indexOf('car')!==-1?1:0; inventory.bicycle = save.ownedVehicles.indexOf('bicycle')!==-1?1:0; }
    // Сохраняем локальные настройки, которых может не быть в серверном профиле.
    save.settings = Object.assign({}, DEFAULT_SAVE.settings, profile.settings || {}, save.settings || {});
    saveDirty = false;
    writeSave();
    if (typeof applyChatVisibility === 'function') applyChatVisibility();
    var hideChatToggle = document.getElementById('toggleHideChat');
    if (hideChatToggle) hideChatToggle.classList.toggle('on', !!save.settings.hideChat);
  }
  async function syncAccountProfile() {
    if (singleCampaignActive || (isCoopMode === false && gameInProgress) || !authToken || !authUser || profileSyncInFlight) return;
    profileSyncInFlight = true;
    try {
      var earnedCoins = Math.max(0, save.coins - lastKnownServerCoins);
      var result = await apiRequest('/api/profile/sync', 'POST', { earnedCoins: earnedCoins, totalKills: save.totalKills, settings: Object.assign({},save.settings,{character:save.character}) });
      if (result.profile) applyServerProfile(result.profile);
    } catch (e) {
      if (/Сессия истекла|Требуется вход/.test(e.message)) forceLogout(e.message);
      else console.warn('Не удалось синхронизировать профиль:', e);
    } finally { profileSyncInFlight = false; }
  }
  function forceLogout(message) {
    authToken = ''; authUser = null;
    syncOwnerMonitorButton();
    syncDiagnosticsButton();
    closeOwnerMonitor();
    try { localStorage.removeItem('forestRobberToken'); } catch (_) {}
    if (socket) { socket.disconnect(); socket = null; }
    if (message) toast(message, true);
    showAuthScreen();
  }
  function showAuthScreen() {
    if(gameContainer) gameContainer.classList.remove('playing');
    var ma=document.getElementById('mobileActions'); if(ma) ma.style.visibility='hidden';
    var mm=document.getElementById('miniMapToggle'); if(mm) mm.style.display='none';
    var invBar = document.getElementById('inventoryBar'); if (invBar) invBar.style.display = 'none';
    for (var k in screens) screens[k].classList.remove('active');
    document.getElementById('authScreen').classList.add('active');
    document.getElementById('menuScreen').classList.remove('active');
    document.getElementById('authMessage').textContent = '';
  }
  function setAuthMode(mode) {
    authMode = mode;
    document.getElementById('authLoginTab').className = mode === 'login' ? 'btn btn-small' : 'btn btn-small btn-back';
    document.getElementById('authRegisterTab').className = mode === 'register' ? 'btn btn-small' : 'btn btn-small btn-back';
    document.getElementById('authSubmit').textContent = mode === 'login' ? 'Войти' : 'Создать аккаунт';
    document.getElementById('authAdminKey').style.display = mode === 'register' ? 'block' : 'none';
    document.getElementById('authPassword').autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    document.getElementById('authMessage').textContent = '';
  }
  async function submitAuth() {
    var nickname = document.getElementById('authNickname').value.trim();
    var password = document.getElementById('authPassword').value;
    var message = document.getElementById('authMessage');
    var button = document.getElementById('authSubmit');
    if (!nickname || !password) { message.textContent = 'Введите никнейм и пароль'; return; }
    button.disabled = true; message.textContent = 'Подключение...';
    try {
      var body = { nickname: nickname, password: password };
      if (authMode === 'register') body.adminSetupKey = document.getElementById('authAdminKey').value;
      var result = await apiRequest(authMode === 'login' ? '/api/login' : '/api/register', 'POST', body);
      authToken = result.token;
      localStorage.setItem('forestRobberToken', authToken);
      applyServerProfile(result.profile);
      document.getElementById('authPassword').value = '';
      document.getElementById('authAdminKey').value = '';
      document.getElementById('authRetrySession').style.display = 'none';
      document.getElementById('authScreen').classList.remove('active');
      showScreen('menu');
      toast(authMode === 'login' ? 'Вы вошли в аккаунт' : 'Аккаунт создан');
    } catch (e) { message.textContent = e.message; }
    finally { button.disabled = false; }
  }
  async function restoreSession() {
    if (!authToken) { showAuthScreen(); return; }
    if (sessionRestoreInFlight) return;
    sessionRestoreInFlight = true;
    var message = document.getElementById('authMessage');
    var retryButton = document.getElementById('authRetrySession');
    if (retryButton) retryButton.style.display = 'none';
    if (message) message.textContent = 'Восстанавливаем вашу сессию…';
    var lastError = null;
    try {
      for (var attempt = 0; attempt < 4; attempt++) {
        try {
          var result = await apiRequest('/api/profile', 'GET');
          applyServerProfile(result.profile);
          document.getElementById('authScreen').classList.remove('active');
          if (retryButton) retryButton.style.display = 'none';
          showScreen('menu');
          return;
        } catch (e) {
          lastError = e;
          if (e && (e.status === 401 || e.status === 403)) {
            forceLogout('Сессия истекла. Войдите в аккаунт');
            return;
          }
          if (attempt < 3) await new Promise(function(resolve){setTimeout(resolve, [900,1800,3500][attempt]);});
        }
      }
      showAuthScreen();
      if (message) message.textContent = 'Не удалось связаться с сервером. Ваш аккаунт сохранён на этом устройстве — пароль вводить не нужно. Нажмите «Повторить подключение».';
      if (retryButton) retryButton.style.display = 'block';
      console.warn('Не удалось восстановить сессию:', lastError);
    } finally {
      sessionRestoreInFlight = false;
    }
  }

  // ============ ЗВУК ============
  var audioCtx = null, musicInterval = null;
  function ensureAudio() {
    if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) { audioCtx = null; } }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }
  function canPlay() { return audioCtx && save.settings.sound; }
  function playShoot() {
    if (!canPlay()) return;
    var now = audioCtx.currentTime, dur = 0.15;
    var buf = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random()*2-1) * Math.pow(1-i/data.length, 2.5);
    var src = audioCtx.createBufferSource(); src.buffer = buf;
    var gain = audioCtx.createGain(); gain.gain.value = 0.55;
    var filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 3500;
    src.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
    src.start(now);
  }
  function playTone(f0, f1, dur, type, vol) {
    if (!canPlay()) return;
    var now = audioCtx.currentTime;
    var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(f0,1), now);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(f1,1), now+dur);
    gain.gain.setValueAtTime(vol || 0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now+dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now+dur+0.02);
  }
  function playMelee() { playTone(900, 250, 0.12, 'triangle', 0.14); }
  function playCoin()  { playTone(1400, 1900, 0.15, 'sine', 0.18); }
  function playDamage(){ playTone(180, 70, 0.18, 'square', 0.18); }
  function playHeal()  { playTone(500, 900, 0.22, 'sine', 0.16); }
  function playChest() {
    if (!canPlay()) return;
    var n = [523, 659, 784, 1047];
    for (var i = 0; i < n.length; i++) {
      (function(f, idx){ setTimeout(function(){ playTone(f, f, 0.15, 'sine', 0.13); }, idx*70); })(n[i], i);
    }
  }
  function playBuy() { playTone(440, 880, 0.25, 'sine', 0.18); }
  function playThunder() {
    if (!canPlay()) return;
    var now = audioCtx.currentTime, dur = 1.2;
    var buf = audioCtx.createBuffer(1, audioCtx.sampleRate*dur, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random()*2-1) * Math.pow(1-i/data.length, 1.5) * 0.6;
    var src = audioCtx.createBufferSource(); src.buffer = buf;
    var gain = audioCtx.createGain(); gain.gain.value = 0.35;
    var filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 800;
    src.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
    src.start(now);
  }
  function startMusic() {
    if (musicInterval || !audioCtx) return;
    musicInterval = setInterval(playMusicNote, 800);
  }
  function stopMusic() {
    if (musicInterval) clearInterval(musicInterval);
    musicInterval = null;
  }
  function playMusicNote() {
    if (!audioCtx || !save.settings.music) return;
    var notes = [261.6, 329.6, 392.0, 329.6, 261.6, 220.0, 196.0, 220.0];
    var idx = Math.floor(Date.now()/800) % notes.length;
    var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = notes[idx];
    gain.gain.setValueAtTime(0.025, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime+0.7);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime+0.8);
  }

  // ============ СКИНЫ И АУРЫ ============
  var SKINS = [
    { id:'default', name:'Горожанин', price:0, body:'#c58b62', outline:'#593c2d', accent:'#34495e' },
    { id:'knight', name:'Выживший', price:50, body:'#a96f4d', outline:'#4a3024', accent:'#34495e' },
    { id:'ranger', name:'Лесной разведчик', price:100, body:'#b77d56', outline:'#503626', accent:'#315b38' },
    { id:'mage', name:'Путник', price:150, body:'#d19a70', outline:'#61412e', accent:'#59436f' },
    { id:'noble', name:'Наёмник', price:300, body:'#9d684e', outline:'#402c24', accent:'#7a2925' },
    { id:'ghost', name:'Зимний выживший', price:500, body:'#d7b99f', outline:'#66584f', accent:'#d9e3e8' }
  ];
  function getSkin(id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
    return SKINS[0];
  }

  var CHARACTER_DEFAULTS={skinColor:'#c58b62',hairStyle:'short',hairColor:'#39271f',eyeColor:'#2b211b',shirt:'#426b45',pants:'#35465b',hat:'none',accessory:'none'};
  var CHARACTER_OPTIONS={
    skinColor:[['Светлый','#f1c9a5'],['Персиковый','#e6b18a'],['Бежевый','#d6a078'],['Загар','#bd8058'],['Оливковый','#a96f4d'],['Карамель','#925b3e'],['Шоколад','#70452f'],['Тёмный','#4b3027'],['Розовый','#e8b3a5'],['Фантазия','#a9c5d8']],
    hairStyle:[['Короткие','short'],['Ёжик','spiky'],['Длинные','long'],['Ирокез','mohawk'],['Кудри','curly'],['Лысина','bald'],['Хвост','ponytail'],['Каре','bob'],['Чёлка','fringe']],
    hairColor:[['Чёрные','#211b1a'],['Тёмные','#39271f'],['Каштановые','#70452f'],['Рыжие','#b85b2a'],['Блондин','#e3c36c'],['Пепельные','#a7a9a8'],['Белые','#e7e5df'],['Красные','#bd3d45'],['Синие','#3977c8'],['Фиолетовые','#8852b8'],['Зелёные','#43834b']],
    eyeColor:[['Карие','#553323'],['Голубые','#55b8e8'],['Зелёные','#54a96a'],['Серые','#aab4bd'],['Янтарные','#d99a36'],['Фиолетовые','#a56bc9'],['Красные','#d34b4b'],['Чёрные','#171717']],
    shirt:[['Лесная','#426b45'],['Оливковая','#65733b'],['Красная','#a43d3d'],['Синяя','#356b9b'],['Чёрная','#292d32'],['Белая','#e5e5dc'],['Жёлтая','#c69b32'],['Фиолетовая','#704b91'],['Бирюзовая','#328d87'],['Оранжевая','#c66b32'],['Розовая','#bd7190'],['Камуфляж','#59644a']],
    pants:[['Джинсы','#35465b'],['Чёрные','#282b30'],['Песочные','#b39a69'],['Зелёные','#43583a'],['Серые','#777d83'],['Коричневые','#67452f'],['Синие','#315b88'],['Белые','#d6d6d0'],['Бордовые','#713b48']],
    hat:[['Без головного убора','none'],['Кепка','cap'],['Шапка','beanie'],['Ковбойская','cowboy'],['Каска','helmet'],['Корона','crown'],['Капюшон','hood'],['Берет','beret'],['Панама','panama']],
    accessory:[['Без аксессуара','none'],['Очки','glasses'],['Тёмные очки','shades'],['Маска','mask'],['Шарф','scarf'],['Бандана','bandana'],['Наушники','headphones'],['Серьга','earring'],['Респиратор','respirator']]
  };
  function sanitizeCharacter(input){var out=Object.assign({},CHARACTER_DEFAULTS),src=input&&typeof input==='object'?input:{};Object.keys(CHARACTER_OPTIONS).forEach(function(k){var a=CHARACTER_OPTIONS[k].map(function(v){return v[1];});if(a.indexOf(src[k])>=0)out[k]=src[k];});return out;}
  function getCharacterLook(input){var c=sanitizeCharacter(input);if(input===save.character&&campaignMaskOn&&!isCoopMode)c.accessory='mask';return {body:c.skinColor,outline:'#49362f',accent:c.shirt,pants:c.pants,hairColor:c.hairColor,hairStyle:c.hairStyle,eyeColor:c.eyeColor,hat:c.hat,accessory:c.accessory};}
  var characterSaveTimer=null,characterSaveBusy=false;
  function drawCharacterPreview(){var cv=document.getElementById('characterPreview');if(!cv)return;var pc=cv.getContext('2d'),old=ctx;pc.clearRect(0,0,cv.width,cv.height);ctx=pc;drawHumanSprite(116,142,0,getCharacterLook(save.character),3.1,false,null,false,0);ctx=old;}
  function renderCharacterEditor(){var root=document.getElementById('characterOptions');if(!root)return;var labels={skinColor:'🎨 Цвет кожи',hairStyle:'💇 Причёска',hairColor:'🌈 Цвет волос',eyeColor:'👀 Цвет глаз',shirt:'👕 Верхняя одежда',pants:'👖 Брюки',hat:'🧢 Головные уборы',accessory:'🕶️ Аксессуары'},html='';
    Object.keys(CHARACTER_OPTIONS).forEach(function(k){html+='<section class="character-group"><h3>'+labels[k]+'</h3><div class="character-options">';CHARACTER_OPTIONS[k].forEach(function(o){var color=/^#[0-9a-f]{6}$/i.test(o[1]),icon=color?'<span class="character-swatch" style="background:'+o[1]+'"></span>':(k==='hairStyle'?'💇':k==='hat'?(o[1]==='none'?'🚫':'🧢'):k==='accessory'?(o[1]==='none'?'🚫':'✨'):k==='eyeColor'?'👁️':k==='shirt'?'👕':k==='pants'?'👖':'');html+='<button type="button" class="character-option '+(save.character[k]===o[1]?'selected':'')+'" data-char-key="'+k+'" data-char-value="'+o[1]+'">'+icon+'<span>'+o[0]+'</span></button>';});html+='</div></section>';});root.innerHTML=html;drawCharacterPreview();}
  async function persistCharacterNow(){if(characterSaveTimer){clearTimeout(characterSaveTimer);characterSaveTimer=null;}writeSave();if(!authToken||!authUser)return;if(characterSaveBusy){characterSaveTimer=setTimeout(persistCharacterNow,500);return;}characterSaveBusy=true;var st=document.getElementById('characterSaveStatus');if(st)st.textContent='Сохраняю в аккаунт…';try{var settings=Object.assign({},save.settings,{character:sanitizeCharacter(save.character)});var r=await apiRequest('/api/profile/sync','POST',{earnedCoins:0,totalKills:save.totalKills,settings:settings});if(r.profile&&r.profile.settings)save.character=sanitizeCharacter(r.profile.settings.character||save.character);writeSave();if(st)st.textContent='✓ Персонаж сохранён в аккаунте';}catch(e){if(st)st.textContent='Не удалось синхронизировать. Локальная копия сохранена.';console.warn('Character save failed',e);}finally{characterSaveBusy=false;}}
  function scheduleCharacterSave(){save.character=sanitizeCharacter(save.character);markDirty();writeSave();renderCharacterEditor();if(characterSaveTimer)clearTimeout(characterSaveTimer);characterSaveTimer=setTimeout(persistCharacterNow,550);var st=document.getElementById('characterSaveStatus');if(st)st.textContent='Изменения сохранены · синхронизация…';}
  function openCharacterEditor(){save.character=sanitizeCharacter(save.character);renderCharacterEditor();showScreen('character');}
  document.getElementById('characterOptions').addEventListener('click',function(e){var b=e.target.closest('[data-char-key]');if(!b)return;var k=b.getAttribute('data-char-key'),v=b.getAttribute('data-char-value');if(!CHARACTER_OPTIONS[k]||!CHARACTER_OPTIONS[k].some(function(o){return o[1]===v;}))return;save.character[k]=v;scheduleCharacterSave();});
  document.getElementById('characterReset').addEventListener('click',function(){save.character=Object.assign({},CHARACTER_DEFAULTS);scheduleCharacterSave();});

  var AURAS = [
    { id:'none',   name:'Без ауры',        price:0,   color:null,      color2:null },
    { id:'fire',   name:'🔥 Огненная',     price:150, color:'#ff6b1f', color2:'#ffcc33' },
    { id:'ice',    name:'❄️ Ледяная',       price:200, color:'#4fc3f7', color2:'#b3e5fc' },
    { id:'nature', name:'🌿 Природная',    price:250, color:'#4caf50', color2:'#a5d6a7' },
    { id:'magic',  name:'✨ Магическая',    price:400, color:'#c56cf0', color2:'#e1bee7' },
    { id:'golden', name:'⚜️ Золотая',       price:600, color:'#ffd700', color2:'#fff59d' }
  ];
  function getAura(id) {
    for (var i = 0; i < AURAS.length; i++) if (AURAS[i].id === id) return AURAS[i];
    return AURAS[0];
  }

  // ============ СОХРАНЕНИЕ ============
  var DEFAULT_SAVE = {
    nickname:'Player', coins:0, ownedVehicles:[],
    unlockedSkins:['default'], currentSkin:'default', character:Object.assign({},CHARACTER_DEFAULTS),
    unlockedAuras:['none'], currentAura:'none',
    totalKills:0, totalExp:0, level:0,
    settings: { sound: true, music: false, showCoords: false, notifications: true, hideChat: false, objectShadows: true, bloodEffects: true, trafficLevel:'medium' }
  };
  var save = JSON.parse(JSON.stringify(DEFAULT_SAVE));
  var campaignVehicleTools={lockpicks:false,electronics:false};
  var saveDirty = false, lastWriteTime = 0;
  function loadSave() {
    try {
      var raw = localStorage.getItem('forestRobberSave');
      if (!raw) return;
      var p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return;

      if (typeof p.nickname === 'string' && p.nickname.trim()) {
        save.nickname = p.nickname.trim().slice(0, 16);
      }
      if (Number.isFinite(Number(p.coins))) {
        save.coins = Math.max(0, Math.floor(Number(p.coins)));
      }
      if (Number.isFinite(Number(p.totalKills))) {
        save.totalKills = Math.max(0, Math.floor(Number(p.totalKills)));
      }
      if (Number.isFinite(Number(p.totalExp))) save.totalExp = Math.max(0, Math.floor(Number(p.totalExp)));
      if (Number.isFinite(Number(p.level))) save.level = Math.max(0, Math.min(100, Math.floor(Number(p.level))));
      save.character=sanitizeCharacter(p.character || (p.settings&&p.settings.character));

      if (Array.isArray(p.unlockedSkins)) {
        save.unlockedSkins = ['default'];
        for (var i = 0; i < p.unlockedSkins.length; i++) {
          if (SKINS.some(function(item) { return item.id === p.unlockedSkins[i]; }) &&
              save.unlockedSkins.indexOf(p.unlockedSkins[i]) < 0) {
            save.unlockedSkins.push(p.unlockedSkins[i]);
          }
        }
      }
      if (Array.isArray(p.unlockedAuras)) {
        save.unlockedAuras = ['none'];
        for (var j = 0; j < p.unlockedAuras.length; j++) {
          if (AURAS.some(function(item) { return item.id === p.unlockedAuras[j]; }) &&
              save.unlockedAuras.indexOf(p.unlockedAuras[j]) < 0) {
            save.unlockedAuras.push(p.unlockedAuras[j]);
          }
        }
      }

      if (save.unlockedSkins.indexOf(p.currentSkin) >= 0) save.currentSkin = p.currentSkin;
      if (save.unlockedAuras.indexOf(p.currentAura) >= 0) save.currentAura = p.currentAura;

      if (p.settings && typeof p.settings === 'object') {
        ['sound', 'music', 'showCoords', 'notifications', 'hideChat', 'bloodEffects'].forEach(function(key) {
          if (typeof p.settings[key] === 'boolean') save.settings[key] = p.settings[key];
        });
        if(['off','low','medium','high'].indexOf(p.settings.trafficLevel)>=0)save.settings.trafficLevel=p.settings.trafficLevel;
      }
    } catch(e) {
      console.warn('Не удалось загрузить сохранение:', e);
    }
    if (!save.nickname || !save.nickname.trim()) save.nickname = 'Player';
    if (!Array.isArray(save.unlockedSkins)) save.unlockedSkins = ['default'];
    save.character=sanitizeCharacter(save.character);
    if (!Array.isArray(save.unlockedAuras)) save.unlockedAuras = ['none'];
    if (!save.currentAura) save.currentAura = 'none';
  }
  function writeSave() {
    try {
      if (singleCampaignActive) {
        if (!singleCampaignData) singleCampaignData={version:1,progress:{},world:null};
        singleCampaignData.progress=Object.assign({},singleCampaignData.progress||{},{
          coins:save.coins,totalKills:save.totalKills,totalExp:save.totalExp,level:save.level,vehicleLockpicksOwned:!!campaignVehicleTools.lockpicks,vehicleElectronicsOwned:!!campaignVehicleTools.electronics,campaignAuthority:campaignAuthority,campaignHunger:campaignHunger,campaignMissionIndex:campaignMissionIndex,campaignMissionAccepted:campaignMissionAccepted,campaignMissionDone:campaignMissionDone,campaignMissionStartKills:campaignMissionStartKills,campaignMissionStartLoot:campaignMissionStartLoot,campaignOps:campaignOps,criminalProfile:campaignCriminalProfile,searchCount:Number(singleCampaignData.searchCount||0),
          unlockedSkins:save.unlockedSkins,currentSkin:save.currentSkin,
          character:save.character,unlockedAuras:save.unlockedAuras,currentAura:save.currentAura,
          yetiStoryStage:save.yetiStoryStage||0,yetiClues:save.yetiClues||[false,false,false]
        });
        singleCampaignData.updatedAt=Date.now();
        localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));
      } else localStorage.setItem('forestRobberSave',JSON.stringify(save));
    } catch(e) {}
  }
  function markDirty() { saveDirty = true; }
  function isOwner() { return !!(authUser && authUser.isAdmin); }

  function campaignProgressDefaults(){return {vehicleLockpicksOwned:false,vehicleElectronicsOwned:false,campaignAuthority:0,campaignHunger:100,campaignMissionIndex:0,campaignMissionAccepted:true,campaignMissionDone:[],campaignMissionStartKills:0,campaignMissionStartLoot:0,campaignOps:{stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false},criminalProfile:{robberies:0,robberyEarnings:0,vehicleThefts:0,arrests:0,witnesses:0,highestWanted:0,storeCooldowns:{}},coins:0,totalKills:0,totalExp:0,level:0,unlockedSkins:['default'],currentSkin:'default',character:Object.assign({},CHARACTER_DEFAULTS),unlockedAuras:['none'],currentAura:'none',yetiStoryStage:0,yetiClues:[false,false,false]};}
  function applyCampaignProgress(p){p=p&&typeof p==='object'?p:campaignProgressDefaults();campaignVehicleTools={lockpicks:p.vehicleLockpicksOwned===true,electronics:p.vehicleElectronicsOwned===true};inventory.vehicleLockpicks=0;inventory.vehicleElectronics=0;campaignAuthority=Math.max(0,Number(p.campaignAuthority)||0);campaignHunger=Math.max(0,Math.min(100,Number(p.campaignHunger==null?100:p.campaignHunger)||0));campaignMissionIndex=Math.max(0,Math.min(CAMPAIGN_MISSIONS.length,Number(p.campaignMissionIndex)||0));campaignMissionAccepted=typeof p.campaignMissionAccepted==='boolean'?p.campaignMissionAccepted:true;campaignMissionDone=Array.isArray(p.campaignMissionDone)?p.campaignMissionDone:[];campaignMissionStartKills=Math.max(0,Number(p.campaignMissionStartKills)||0);campaignMissionStartLoot=Math.max(0,Number(p.campaignMissionStartLoot)||0);campaignOps=p.campaignOps&&typeof p.campaignOps==='object'?Object.assign({stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false},p.campaignOps):{stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};['coins','totalKills','totalExp','level'].forEach(function(k){save[k]=Math.max(0,Number(p[k])||0);});save.level=Math.min(100,save.level);save.unlockedSkins=Array.isArray(p.unlockedSkins)?p.unlockedSkins:['default'];save.currentSkin=save.unlockedSkins.indexOf(p.currentSkin)>=0?p.currentSkin:'default';save.character=sanitizeCharacter(p.character||CHARACTER_DEFAULTS);save.unlockedAuras=Array.isArray(p.unlockedAuras)?p.unlockedAuras:['none'];save.currentAura=save.unlockedAuras.indexOf(p.currentAura)>=0?p.currentAura:'none';save.yetiStoryStage=Math.max(0,Number(p.yetiStoryStage)||0);save.yetiClues=Array.isArray(p.yetiClues)?p.yetiClues.slice(0,3):[false,false,false];var cp=p.criminalProfile&&typeof p.criminalProfile==='object'?p.criminalProfile:{};campaignCriminalProfile={robberies:Math.max(0,Number(cp.robberies)||0),robberyEarnings:Math.max(0,Number(cp.robberyEarnings)||0),vehicleThefts:Math.max(0,Number(cp.vehicleThefts)||0),arrests:Math.max(0,Number(cp.arrests)||0),witnesses:Math.max(0,Number(cp.witnesses)||0),highestWanted:Math.max(0,Math.min(5,Number(cp.highestWanted)||0)),storeCooldowns:cp.storeCooldowns&&typeof cp.storeCooldowns==='object'?cp.storeCooldowns:{}};}
  function startAdminSelectedCampaignMission(){
    if(!campaignActive()){toast('Сначала войди в одиночную кампанию',true);return;}
    var select=document.getElementById('adminCampaignMissionSelect'),value=select&&select.value;if(!value){toast('Сначала выбери миссию из списка',true);return;}
    if(value==='yeti'){yetiStory.stage=2;yetiStory.clues=[false,false,false];yetiStory.dialog=false;yetiStory.trapSceneShown=false;saveYetiStory();player.x=8350;player.y=2180;toast('Запущена секретная история Йети · найди три улики');}
    else{
      var index=Number(value);if(!Number.isInteger(index)||index<0||index>=CAMPAIGN_MISSIONS.length){toast('Выбери миссию из списка',true);return;}
      campaignMissionIndex=index;campaignMissionAccepted=true;campaignMissionDone=campaignMissionDone.filter(function(v){return v!==index;});campaignMissionStartKills=save.totalKills;campaignMissionStartLoot=Number(singleCampaignData&&singleCampaignData.searchCount||0);campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};campaignRescueStarted=false;campaignPistolShopOpened=false;campaignDialogueMissionIndex=-1;campaignSceneActive=false;
      var m=CAMPAIGN_MISSIONS[index],point=getCampaignMissionMapPoint(m)||{x:5170,y:4890},spawn=null;
      for(var radius=260;radius<=620&&!spawn;radius+=80)for(var ai=0;ai<8&&!spawn;ai++){var ang=ai*Math.PI/4,tx=Math.max(80,Math.min(WORLD_W-80,point.x+Math.cos(ang)*radius)),ty=Math.max(80,Math.min(WORLD_H-80,point.y+Math.sin(ang)*radius));if(!collidesWithBuilding(tx,ty,player.r+8)&&!isInLake(tx,ty,player.r+8))spawn={x:tx,y:ty};}
      if(!spawn)spawn={x:5170,y:4890};player.x=spawn.x;player.y=spawn.y;toast('Тест миссии '+(index+1)+': '+m.name);
    }
    player.hp=player.maxHp;playerWalls.length=0;inventory.wood=0;inventory.selected=0;inventory.mounted=null;player.hasRifle=!!inventory.pistol;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));markDirty();writeSave();refreshInventoryUI();updateCampaignHintUI();updateYetiObjective();
  }
  async function resetSingleCampaignProgress(){
    if(!campaignActive()){toast('Сброс доступен только в одиночной кампании',true);return;}
    if(!window.confirm('Полностью сбросить одиночную кампанию? Деньги, уровень, сюжетные миссии и история Йети будут обнулены. Кооператив не затронется.'))return;
    var defaults=campaignProgressDefaults();applyCampaignProgress(defaults);campaignMissionDone=[];campaignMissionIndex=0;campaignMissionStartKills=0;campaignMissionStartLoot=0;campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};campaignAuthority=0;campaignHunger=100;campaignRescueStarted=false;campaignDialogueMissionIndex=-1;campaignPistolShopOpened=false;
    yetiStory.stage=0;yetiStory.clues=[false,false,false];yetiStory.dialog=false;yetiStory.trapSceneShown=false;save.yetiStoryStage=0;save.yetiClues=[false,false,false];player.x=5170;player.y=4890;player.hp=player.maxHp;player.armor=0;player.ammo=0;player.hasRifle=false;inventory.pistol=false;inventory.wood=0;inventory.grenades=0;inventory.molotovs=0;inventory.selected=-1;inventory.mounted=null;inventory.bike=0;inventory.car=0;inventory.bicycle=0;inventory.lastFoundVehicle='car';playerWalls.length=0;trafficCars=[];trafficPolice=[];policeUnits=[];campaignWaypoint=null;campaignTaxi=null;cityFavorJob=null;cityLifeActors=[];wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;campaignSceneActive=false;yetiCreature.mode='hidden';var ybtn=document.getElementById('yetiTalkBtn');if(ybtn)ybtn.style.display='none';var ydlg=document.getElementById('yetiStoryOverlay');if(ydlg)ydlg.style.display='none';
    singleCampaignData={version:1,updatedAt:Date.now(),progress:defaults,world:null,searchCount:0};try{localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));}catch(e){console.warn('Local campaign reset save failed',e);}markDirty();writeSave();camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));refreshInventoryUI();updateCampaignHintUI();updateYetiObjective();updateMenuInfo();try{if(authToken&&authUser)await apiRequest('/api/single-campaign','PUT',{campaign:singleCampaignData});toast('Одиночная кампания полностью сброшена');}catch(e){toast('Локальный сброс выполнен, облачное сохранение не обновилось',true);console.warn('Campaign reset cloud save failed',e);}
  }
  async function enterSingleCampaign(){if(singleCampaignActive)return;coopSaveSnapshot=JSON.parse(JSON.stringify(save));var campaign=null;try{var raw=localStorage.getItem('americanHoodSingleCampaign');if(raw)campaign=JSON.parse(raw);}catch(e){}if(authToken&&authUser){try{var remote=await apiRequest('/api/single-campaign','GET');if(remote&&remote.campaign&&Object.keys(remote.campaign).length&&(!campaign||Number(remote.campaign.updatedAt||0)>=Number(campaign.updatedAt||0)))campaign=remote.campaign;}catch(e){console.warn('Campaign cloud load failed',e);}}singleCampaignData=campaign&&typeof campaign==='object'?campaign:{version:1,progress:campaignProgressDefaults(),world:null,garageVehicles:[]};if(!singleCampaignData.progress)singleCampaignData.progress=campaignProgressDefaults();singleCampaignData.garageVehicles=Array.isArray(singleCampaignData.garageVehicles)?singleCampaignData.garageVehicles:(Array.isArray(singleCampaignData.progress.garageVehicles)?singleCampaignData.progress.garageVehicles:[]);singleCampaignData.progress.garageVehicles=singleCampaignData.garageVehicles.slice();singleCampaignData.searchCount=Number(singleCampaignData.progress.searchCount||singleCampaignData.searchCount||0);singleCampaignActive=true;applyCampaignProgress(singleCampaignData.progress);saveDirty=false;writeSave();yetiStory.stage=Number(save.yetiStoryStage)||0;yetiStory.clues=Array.isArray(save.yetiClues)?save.yetiClues.slice(0,3):[false,false,false];updateYetiObjective();updateMenuInfo();initCampaignUI();}
  function leaveSingleCampaign(){if(!singleCampaignActive)return;captureSingleCampaignWorld(true);writeSave();singleCampaignActive=false;if(coopSaveSnapshot){save=coopSaveSnapshot;coopSaveSnapshot=null;}singleCampaignData=null;saveDirty=false;writeSave();updateMenuInfo();}
  function restoreSingleCampaignWorld(){
    var homeSpawnX=5270,homeSpawnY=4978,oldGarageX=5450,oldGarageY=4960;
    var w=singleCampaignData&&singleCampaignData.world;
    if(!w){player.x=homeSpawnX;player.y=homeSpawnY;inventory.wood=0;inventory.selected=-1;player.hasRifle=false;playerWalls.length=0;refreshInventoryUI();camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));return;}
    var savedX=Number(w.x),savedY=Number(w.y);
    var hasSavedPosition=Number.isFinite(savedX)&&Number.isFinite(savedY);
    var savedAtGarage=hasSavedPosition&&Math.hypot(savedX-oldGarageX,savedY-oldGarageY)<150;
    var savedAtOldHome=hasSavedPosition&&Math.hypot(savedX-5270,savedY-4890)<260;
    if(savedAtGarage||savedAtOldHome){player.x=homeSpawnX;player.y=homeSpawnY;}
    else{if(Number.isFinite(savedX))player.x=savedX;if(Number.isFinite(savedY))player.y=savedY;}
    player.hp=Math.max(1,Math.min(player.maxHp,Number(w.hp)||100));player.armor=Math.max(0,Number(w.armor)||0);player.ammo=Math.max(0,Number(w.ammo)||0);player.hasRifle=!!w.hasRifle;player.dir=Number(w.dir)||0;player.visualDir=Number(w.visualDir)||player.dir;
    if(w.inventory&&typeof w.inventory==='object')Object.keys(w.inventory).forEach(function(k){if(k in inventory)inventory[k]=w.inventory[k];});
    inventory.wood=0;if(inventory.selected===5)inventory.selected=0;playerWalls.length=0;
    if(Number.isFinite(Number(w.dayPhase)))dayPhase=Number(w.dayPhase);if(typeof w.weather==='string')currentWeather=w.weather;
    yetiStory.stage=Math.max(0,Number(w.yetiStoryStage)||0);yetiStory.clues=Array.isArray(w.yetiClues)?w.yetiClues.slice(0,3):[false,false,false];save.yetiStoryStage=yetiStory.stage;save.yetiClues=yetiStory.clues.slice();updateYetiObjective();refreshInventoryUI();
    camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
  }
  async function saveSingleCampaignAtHome(){if(!singleCampaignActive||isCoopMode)return;singleCampaignData=singleCampaignData||{version:1,progress:campaignProgressDefaults()};singleCampaignData.version=1;singleCampaignData.updatedAt=Date.now();singleCampaignData.progress=Object.assign({},singleCampaignData.progress||{}, {coins:save.coins,totalKills:save.totalKills,totalExp:save.totalExp,level:save.level,vehicleLockpicksOwned:!!campaignVehicleTools.lockpicks,vehicleElectronicsOwned:!!campaignVehicleTools.electronics,campaignAuthority:campaignAuthority,campaignHunger:campaignHunger,campaignMissionIndex:campaignMissionIndex,campaignMissionAccepted:campaignMissionAccepted,campaignMissionDone:campaignMissionDone,campaignMissionStartKills:campaignMissionStartKills,campaignMissionStartLoot:campaignMissionStartLoot,campaignOps:campaignOps,searchCount:Number(singleCampaignData.searchCount||0),garageVehicles:singleCampaignData.garageVehicles||[],unlockedSkins:save.unlockedSkins,currentSkin:save.currentSkin,character:save.character,unlockedAuras:save.unlockedAuras,currentAura:save.currentAura,yetiStoryStage:yetiStory.stage,yetiClues:yetiStory.clues.slice()});singleCampaignData.world={x:player.x,y:player.y,hp:player.hp,armor:player.armor,ammo:player.ammo,hasRifle:player.hasRifle,inventory:JSON.parse(JSON.stringify(inventory)),dir:player.dir,visualDir:player.visualDir,dayPhase:dayPhase,weather:currentWeather,yetiStoryStage:yetiStory.stage,yetiClues:yetiStory.clues.slice()};try{localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));if(authToken&&authUser)await apiRequest('/api/single-campaign','PUT',{campaign:singleCampaignData});toast('✓ Сюжет сохранён в доме');}catch(e){toast('Локальная копия сохранена, облачная не обновилась',true);console.warn('Campaign save failed',e);}}
  function captureSingleCampaignWorld(force){
    if(!singleCampaignActive||isCoopMode||(!force&&currentScreen!=='game')||!singleCampaignData)return false;
    var w=singleCampaignData.world||{};
    singleCampaignData.world={x:player.x,y:player.y,hp:player.hp,armor:player.armor,ammo:player.ammo,hasRifle:player.hasRifle,inventory:JSON.parse(JSON.stringify(inventory)),dir:player.dir,visualDir:player.visualDir,dayPhase:dayPhase,weather:currentWeather,yetiStoryStage:yetiStory.stage,yetiClues:yetiStory.clues.slice()};
    singleCampaignData.version=1;singleCampaignData.updatedAt=Date.now();
    try{localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));}catch(e){console.warn('Campaign checkpoint local save failed',e);}
    return true;
  }
  async function syncSingleCampaignCheckpoint(){
    if(!authToken||!authUser||campaignCloudSaveInFlight||!singleCampaignActive||!singleCampaignData)return;
    campaignCloudSaveInFlight=true;campaignCloudCheckpointAt=Date.now();
    try{await apiRequest('/api/single-campaign','PUT',{campaign:singleCampaignData});}
    catch(e){console.warn('Campaign checkpoint cloud save failed',e);}
    finally{campaignCloudSaveInFlight=false;}
  }
  function updateSingleCampaignCheckpoint(){
    if(!singleCampaignActive||isCoopMode||currentScreen!=='game')return;
    var now=Date.now();
    if(now-campaignCheckpointAt>=15000){campaignCheckpointAt=now;if(captureSingleCampaignWorld()&&now-campaignCloudCheckpointAt>=60000)syncSingleCampaignCheckpoint();}
  }
  window.addEventListener('pagehide',function(){captureSingleCampaignWorld(true);});
  function ensureHomeSaveUI(){if(document.getElementById('homeSaveBtn'))return;var st=document.createElement('style');st.textContent='#homeSaveBtn{display:none;position:absolute;left:50%;bottom:calc(95px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:90;border:2px solid #e8c879;border-radius:14px;background:linear-gradient(145deg,#594a28,#211b12);color:#fff3ce;padding:13px 22px;font-weight:900;font-size:15px;box-shadow:0 5px 18px #000b;white-space:nowrap}#homeSaveBtn.visible{display:block}';document.head.appendChild(st);var b=document.createElement('button');b.id='homeSaveBtn';b.textContent='💾 Сохранить игру';b.onclick=saveSingleCampaignAtHome;(gameContainer||document.body).appendChild(b);}
  function updateHomeSaveUI(){var b=document.getElementById('homeSaveBtn');if(!b)return;var near=singleCampaignActive&&!isCoopMode&&currentScreen==='game'&&player.hp>0&&Math.hypot(player.x-5165,player.y-4960)<235;b.classList.toggle('visible',!!near);}


  // ============ КОНСТАНТЫ ============
  var WORLD_W = 14000, WORLD_H = 14000;
  var TRAFFIC_ROADS=[1800,3900,6100,8200], trafficCars=[], trafficPolice=[], trafficQaNextId=1,trafficQaTick=0,trafficQaLastAt=0, gangNPCs=[], gangTerritories=[], civilianNPCs=[],civilianStreamTimer=0;
  var campaignWaypoint=null,campaignTaxi=null,campaignTaxiBoardButton=null,campaignTaxiHudButton=null,campaignTaxiSkipHudButton=null,campaignTaxiFare=35,campaignTaxiSelecting=false,campaignCityEvent=null,campaignCityEventTimer=72,campaignPistolShopOpened=false;
  var GANGS=[{id:'red',name:'South Bloods',short:'BLOODS',color:'#d93636',dark:'#751d25'},{id:'blue',name:'West Kings',short:'KINGS',color:'#3988e8',dark:'#173e78'},{id:'yellow',name:'Golden Crew',short:'GOLDEN',color:'#e6c33b',dark:'#786019'}];
  var SPAWN_X = WORLD_W / 2, SPAWN_Y = WORLD_H / 2, SPAWN_SAFE_RADIUS = 230;
  // The opening home is a protected story area; the generic world-center safe zone does not cover it.
  var CAMPAIGN_HOME_X=5270,CAMPAIGN_HOME_Y=4978,CAMPAIGN_HOME_SAFE_RADIUS=1450;
  var RESPAWN_TIME = 30000, MEDKIT_RESPAWN = 45000;
  var BOSS_RESPAWN_TIME = 60000;
  var MELEE_DURATION = 0.25, MUZZLE_DURATION = 0.1;
  var SYNC_INTERVAL = 100, STALE_TIMEOUT = 8000;
  var DAY_CYCLE_DURATION = 300;
  var ENEMY_NICKS = ['Гриша','Петро','Семён','Иван','Кузьма','Фома','Прохор','Тихон',
    'Ерофей','Захар','Макар','Демьян','Аким','Гордей','Мирон','Устин','Фрол',
    'Гаврила','Игнат','Клим','Архип','Влас','Дорофей','Ефим','Силантий'];

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 800, H = 600;
  var camera = { x: 0, y: 0 };

  var currentScreen = 'menu', gameInProgress = false;
  var gameContainer = document.getElementById('gameContainer');
  var adminState = { godMode: false, speedBoost: false, freeBuild: false };
  var settingsReturnScreen = 'menu', adminOverlayOpen = false;

  var socket = null, mySocketId = null, currentRoomId = null, currentSpaceMode = '', coopAutoStart = false;
  var remotePlayers = {}, isCoopMode = false, lastSyncTime = 0, connecting = false;
  var coopCat = null;
  var isWorldHost = false, lastWorldSnapshotAt = 0, worldRevision = 0;
  var chatOpen = false, chatMessages = [];

  var dayPhase = 0, currentWeather = 'clear';
  var weatherTimer = 0, weatherDuration = 120, lightningFlash = 0;
  var lastTimeLabel = '', weatherWarningShown = false, timeWarningFor = '', lastDamageCause = 'бот';

  var keys = {};
  var joystick = { active:false, touchId:null, baseX:100, baseY:0, knobX:100, knobY:0,
    baseRadius:60, knobRadius:26, dx:0, dy:0 };
  var btnState = { attack:false };
  var attackTouchId = null;

  var player = {
    x: WORLD_W/2, y: WORLD_H/2, r: 15, speed: 165, bicycleStunt:false,
    hp: 100, maxHp: 100, armor:0, dir: 0, visualDir: 0,
    hasRifle:false, ammo:0,
    attackCooldown:0, interactCooldown:0,
    meleeAnim:0, muzzleFlash:0, damageFlash:0,
    bobPhase:0, isMoving:false, deathTimer:0
  };

  var enemies = [], trees = [], bushes = [], chests = [], bullets = [];
  var wantedLevel=0,wantedHeat=0,playerOpenedFire=false,wantedViolenceUntil=0,policeUnits=[],policeSpawnTimer=0,wantedPatrolSpawnTimer=0,arrestCooldown=0,arrestProgress=0,wantedCrimeX=0,wantedCrimeY=0,wantedLastSeenX=0,wantedLastSeenY=0,wantedLostSeconds=0,wantedHighPursuit=false,wantedEvidence=null,wantedSearchNotified=false;var wantedRoadblocks=[],wantedRoadblockTimer=0;
  // Не допускаем повторной выдачи награды за одну и ту же смерть NPC при повторных coop-снимках.
  var enemyDeathLocks = Object.create(null);
  var grasses = [], flowers = [], rocks = [], buildings = [];
  var groundCoins = [], medkits = [], armors = [], floatTexts = [], particles = [], bloodPools = [];
  var vehicles = [], playerWalls = [], enemyBullets = [];
  var lakes = [], fishBobbers = [], lastFishingAt = 0;
  var fishingGame = null, fishingControls = {left:false,right:false};
  var shops = [{id:'gun',name:'Оружейный магазин',icon:'🔫',x:2100,y:2500},{id:'pharmacy',name:'Аптека',icon:'✚',x:7900,y:2500},{id:'supply',name:'Магазин снаряжения',icon:'🧰',x:5000,y:8200}];
  var baseCampaignShops=[{id:'gun',name:'Оружейный магазин',icon:'🔫',x:2100,y:2500},{id:'pharmacy',name:'Аптека',icon:'✚',x:7900,y:2500},{id:'supply',name:'Магазин снаряжения',icon:'🧰',x:5000,y:8200}];
  function configureModeShops(){shops=baseCampaignShops.map(function(v){return Object.assign({},v);});if(!isCoopMode)shops=shops.concat([{id:'diner',name:'24/7 Diner',icon:'🍔',x:3300,y:6500},{id:'garage',name:'Автомастерская',icon:'🔧',x:10500,y:6900},{id:'clothes',name:'Магазин одежды',icon:'👕',x:12100,y:2800},{id:'market',name:'Мини-маркет',icon:'🏬',x:2500,y:10800},{id:'bar',name:'Бар на углу',icon:'🍺',x:11200,y:11200},{id:'motel',name:'Мотель Sunset',icon:'🏨',x:8500,y:11200},{id:'pawn',name:'Ломбард',icon:'💍',x:6200,y:9200}]);}
  var inventory = { pistol:false, bike:0, car:0, bicycle:0, wood:0, grenades:0, molotovs:0, cigarette:true, selected:0, mounted:null, actionCooldown:0, interactCooldown:0, smokeCooldown:0, smokeStreak:0, lastSmokeAt:0, lastFoundVehicle:'car', carPaint:null, vehicleLockpicks:0, vehicleElectronics:0 };
  var thrownItems = [], firePatches = [], smokeHeldVisual = 0, smokeFaceLevel = 0, smokeFaceTimer = 0;
  var smokeClouds = [];

  var screens = {
    menu: document.getElementById('menuScreen'),
    leaderboard: document.getElementById('leaderboardScreen'),
    character: document.getElementById('characterScreen'),
    nickname: document.getElementById('nicknameScreen'),
    coop: document.getElementById('coopScreen'),
    shop: document.getElementById('shopScreen'),
    settings: document.getElementById('settingsScreen'),
    controls: document.getElementById('controlsScreen'),
    creator: document.getElementById('creatorScreen'),
    pause: document.getElementById('pauseScreen')
  };
  var controlsReturnScreen = 'menu';
   var pauseBtn = document.getElementById('pauseBtn');
  var chatBtn = document.getElementById('chatBtn');
  var adminQuickBtn = document.getElementById('adminQuickBtn');
  var adminOverlay = document.getElementById('adminOverlay');
  var chatPanel = document.getElementById('chatPanel');
  var chatInput = document.getElementById('chatInput');
  var chatMessagesEl = document.getElementById('chatMessages');
  var chatFeed = document.getElementById('chatFeed');
  var nicknamePurpose = 'play';

  // ============ УТИЛИТЫ ОТРИСОВКИ ============
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x+r, y); ctx.lineTo(x+w-r, y);
    ctx.quadraticCurveTo(x+w, y, x+w, y+r);
    ctx.lineTo(x+w, y+h-r);
    ctx.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
    ctx.lineTo(x+r, y+h);
    ctx.quadraticCurveTo(x, y+h, x, y+h-r);
    ctx.lineTo(x, y+r);
    ctx.quadraticCurveTo(x, y, x+r, y);
    ctx.closePath();
  }
  function hexToRgba(hex, a) {
    return 'rgba(' + parseInt(hex.slice(1,3),16) + ',' + parseInt(hex.slice(3,5),16) + ',' + parseInt(hex.slice(5,7),16) + ',' + a + ')';
  }
  function drawStar(cx, cy, outer, inner, points) {
    ctx.beginPath();
    for (var i = 0; i < points*2; i++) {
      var r = i%2 === 0 ? outer : inner;
      var a = (i * Math.PI / points) - Math.PI/2;
      var x = cx + Math.cos(a)*r, y = cy + Math.sin(a)*r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  function getWeatherName() {
    if (currentWeather === 'rain') return 'Дождь';
    if (currentWeather === 'storm') return 'Гроза';
    if (currentWeather === 'fog') return 'Туман';
    if (currentWeather === 'snow') return 'Снег';
    if (currentWeather === 'sand') return 'Пыльная буря';
    return 'Ясно';
  }
  function getTimeIcon() {
    var h = getGameHour();
    if (h >= 5 && h < 11) return '🌅';
    if (h >= 11 && h < 17) return '☀️';
    if (h >= 17 && h < 22) return '🌆';
    return '🌙';
  }

  // ============ КНОПКИ ============
  document.getElementById('authLoginTab').onclick = function(){ setAuthMode('login'); };
  document.getElementById('authRegisterTab').onclick = function(){ setAuthMode('register'); };
  document.getElementById('authSubmit').onclick = submitAuth;
  document.getElementById('authRetrySession').onclick = restoreSession;
  document.getElementById('authPassword').addEventListener('keydown', function(e){ if (e.key === 'Enter') submitAuth(); });
  document.getElementById('playBtn').onclick = async function() {
    ensureAudio();
    if (!save.nickname || !save.nickname.trim()) { openNicknameScreen('play'); return; }
    isCoopMode = false; disconnectSocket(); await enterSingleCampaign();
    if (gameInProgress && player.hp > 0 && !isCoopMode) showScreen('game'); else startGame();
  };
  document.getElementById('coopBtn').onclick = function() {
    ensureAudio();
    if (!save.nickname || !save.nickname.trim()) { openNicknameScreen('coop'); return; }
    joinPublicServer();
  };
  document.getElementById('shopBtn').onclick = function() { ensureAudio(); showScreen('shop'); };
  document.getElementById('settingsBtn').onclick = function() { ensureAudio(); openSettings('menu'); };
  document.getElementById('settingsBtnPause').onclick = function() { openSettings('pause'); };
  document.getElementById('creatorBtn').onclick = function() { ensureAudio(); showScreen('creator'); };
  document.getElementById('leaderboardBtn').onclick = function() { ensureAudio(); openLeaderboard(); };
  document.getElementById('leaderboardBack').onclick = function() { showScreen('menu'); };
  document.getElementById('leaderboardRefresh').onclick = refreshLeaderboard;
  document.getElementById('nicknameSave').onclick = function() {
    var v = document.getElementById('nicknameInput').value.trim();
    if (v.length < 1) { toast('Введите никнейм'); return; }
    if (v.length > 16) v = v.slice(0, 16);
    if (authUser) { toast('Никнейм аккаунта нельзя менять здесь', true); return; }
    save.nickname = v; markDirty(); writeSave();
    if (nicknamePurpose === 'play') { isCoopMode = false; enterSingleCampaign().then(startGame); }
    else if (nicknamePurpose === 'coop') { showCoopSection(); showScreen('coop'); }
    else showScreen('menu');
  };
  document.getElementById('nicknameCancel').onclick = function() { showScreen('menu'); };
  document.getElementById('shopBack').onclick = function() { showScreen('menu'); };
  document.getElementById('customizeBtn').onclick = openCharacterEditor;
  document.getElementById('characterBack').onclick = function(){persistCharacterNow();showScreen('menu');};
  document.getElementById('characterDone').onclick = function(){persistCharacterNow();showScreen('menu');};
  document.getElementById('settingsBack').onclick = function() { showScreen(settingsReturnScreen); };
  document.getElementById('creatorBack').onclick = function() { showScreen('menu'); };
  document.getElementById('coopBack').onclick = function() { leaveRoom(); coopAutoStart=false; showScreen('menu'); };
  pauseBtn.onclick = function() { if (currentScreen === 'game') showScreen('pause'); };
  document.getElementById('resumeBtn').onclick = function() { showScreen('game'); };
  document.getElementById('exitMenuBtn').onclick = function() {
    if (isCoopMode) leaveRoom(); else leaveSingleCampaign();
    gameInProgress = false; showScreen('menu');
  };
  document.getElementById('roomsBackBtn').onclick = function() { leaveRoom(); coopAutoStart=false; showScreen('menu'); };
  var leaveRoomBtn=document.getElementById('leaveRoomBtn');if(leaveRoomBtn)leaveRoomBtn.onclick=function(){leaveRoom();showScreen('menu');};
  var startCoopBtn=document.getElementById('startCoopBtn');if(startCoopBtn)startCoopBtn.onclick=function(){};
  document.getElementById('coopDeathRespawnBtn').onclick=startCoopRespawn;
  document.getElementById('coopDeathMenuBtn').onclick=function(){
    hideCoopDeathScreen();player.deathTimer=0;gameInProgress=false;writeSave();
    leaveRoom();leaveSingleCampaign();showScreen('menu');
  };
  document.getElementById('toggleSound').onclick = function() {
    save.settings.sound = !save.settings.sound;
    this.classList.toggle('on', save.settings.sound);
    markDirty(); writeSave();
    if (save.settings.sound) { ensureAudio(); playTone(660, 880, 0.15, 'sine', 0.15); }
  };
  document.getElementById('toggleMusic').onclick = function() {
    save.settings.music = !save.settings.music;
    this.classList.toggle('on', save.settings.music);
    markDirty(); writeSave();
    if (save.settings.music) { ensureAudio(); startMusic(); } else stopMusic();
  };
  document.getElementById('toggleCoords').onclick = function() {
    save.settings.showCoords = !save.settings.showCoords;
    this.classList.toggle('on', save.settings.showCoords);
    markDirty(); writeSave();
  };
  document.getElementById('toggleNotifications').onclick = function(){save.settings.notifications=!save.settings.notifications;this.classList.toggle('on',save.settings.notifications);markDirty();writeSave();};
  function applyChatVisibility(){
    var hidden=!!(save.settings && save.settings.hideChat);
    if(chatBtn) chatBtn.style.display=hidden?'none':'';
    if(chatFeed) chatFeed.style.display=hidden?'none':'';
    if(hidden){
      if(chatPanel) chatPanel.classList.remove('active');
      chatOpen=false;
      if(chatFeed) chatFeed.innerHTML='';
    }
  }
  document.getElementById('toggleObjectShadows').onclick=function(){save.settings.objectShadows=save.settings.objectShadows===false;this.classList.toggle('on',save.settings.objectShadows);markDirty();writeSave();};
  document.getElementById('toggleBloodEffects').onclick=function(){save.settings.bloodEffects=save.settings.bloodEffects===false;this.classList.toggle('on',save.settings.bloodEffects);markDirty();writeSave();};
  document.getElementById('trafficLevelSelect').addEventListener('change',function(){save.settings.trafficLevel=['off','low','medium','high'].indexOf(this.value)>=0?this.value:'medium';markDirty();writeSave();trafficCars=[];toast('Трафик: '+({off:'выключен',low:'маленький',medium:'средний',high:'большой'}[save.settings.trafficLevel]));});
  document.getElementById('toggleHideChat').onclick=function(){
    save.settings.hideChat=!save.settings.hideChat;
    this.classList.toggle('on',save.settings.hideChat);
    applyChatVisibility();
    markDirty();writeSave();
  };
  document.getElementById('controlsBtn').onclick=function(){controlsReturnScreen='menu';showScreen('controls');};
  document.getElementById('controlsBtnPause').onclick=function(){controlsReturnScreen='pause';showScreen('controls');};
  document.getElementById('controlsBack').onclick=function(){showScreen(controlsReturnScreen||'menu');};

  chatBtn.onclick = function() {
    chatOpen = !chatOpen;
    chatPanel.classList.toggle('active', chatOpen);
    if (chatOpen) setTimeout(function(){ chatInput.focus(); }, 100);
  };
  document.getElementById('chatSend').onclick = sendChat;
  chatInput.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') { e.preventDefault(); sendChat(); }
  });
  function sendChat() {
    var text = chatInput.value.trim();
    if (!text) return;
    if (!socket || !socket.connected) { toast('Нет соединения', true); return; }
    socket.emit('chatMessage', { text: text });
    chatInput.value = '';
  }
  function addChatMessage(name, text) {
    chatMessages.push({ name: name, text: text, time: Date.now() });
    if (chatMessages.length > 30) chatMessages.shift();
    renderChatMessages();
  }
  function addSystemChat(text) {
    addChatMessage('СИСТЕМА', text);
    addChatFeed('СИСТЕМА', text);
  }
  function addChatFeed(name, text) {
    if(save.settings.hideChat)return;
    var msg = document.createElement('div');
    msg.className = 'chat-feed-msg';
    msg.innerHTML = '<span class="name">' + escapeHtml(name) + ':</span> ' + escapeHtml(text);
    chatFeed.insertBefore(msg, chatFeed.firstChild);
    setTimeout(function() { if (msg.parentNode) msg.parentNode.removeChild(msg); }, 15000);
    while (chatFeed.children.length > 5) chatFeed.removeChild(chatFeed.lastChild);
  }
  function renderChatMessages() {
    var now = Date.now(), html = '';
    for (var i = 0; i < chatMessages.length; i++) {
      var m = chatMessages[i];
      if (now - m.time > 60000) continue;
      html += '<div class="chat-msg"><span class="chat-msg-name">' + escapeHtml(m.name) + ':</span> ' + escapeHtml(m.text) + '</div>';
    }
    chatMessagesEl.innerHTML = html;
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;
  }
  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function(c) {
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }

  // ============ ПАНЕЛЬ ВЛАДЕЛЬЦА ============
  var ownerMonitorButton = null;
  var ownerMonitorOverlay = null;
  var ownerMonitorOpen = false;
  var ownerMonitorTimer = null;
  var ownerMonitorLastData = null;

  function syncOwnerMonitorButton() {
    var menu = document.getElementById('menuScreen');
    if (!menu) return;
    if (!isOwner()) {
      if (ownerMonitorButton && ownerMonitorButton.parentNode) ownerMonitorButton.parentNode.removeChild(ownerMonitorButton);
      ownerMonitorButton = null;
      closeOwnerMonitor();
      return;
    }
    if (!ownerMonitorButton) {
      ownerMonitorButton = document.createElement('button');
      ownerMonitorButton.type = 'button';
      ownerMonitorButton.className = 'btn';
      ownerMonitorButton.id = 'ownerMonitorButton';
      ownerMonitorButton.textContent = '📊 Панель владельца';
      ownerMonitorButton.style.cssText = 'border:1px solid #e6c65b;background:linear-gradient(135deg,#354a2c,#17291d);color:#ffe28a;';
      ownerMonitorButton.onclick = openOwnerMonitor;
      ownerMonitorButton.className = 'btn ah-btn';
      ownerMonitorButton.style.cssText = 'grid-column:1 / -1;width:100%;min-width:0;margin:0 0 8px;padding:12px 13px;border:1px solid #e6c65b;background:linear-gradient(135deg,#354a2c,#17291d);color:#ffe28a;box-shadow:none;';
      var creator = document.getElementById('creatorBtn');
      var menuGrid = creator && creator.parentNode;
      if (menuGrid && menuGrid.classList.contains('ah-grid')) menuGrid.insertBefore(ownerMonitorButton, creator.nextSibling);
      else { var panel = menu.querySelector('.ah-panel'); (panel || menu).appendChild(ownerMonitorButton); }
    }
  }

  function ensureOwnerMonitorOverlay() {
    if (ownerMonitorOverlay) return;
    var style = document.createElement('style');
    style.id = 'ownerMonitorStyles';
    style.textContent = '#ownerMonitorOverlay{position:absolute;inset:0;z-index:90;display:none;align-items:flex-start;justify-content:center;overflow-y:auto;padding:14px;background:rgba(0,0,0,.88)}#ownerMonitorOverlay.active{display:flex}#ownerMonitorModal{width:100%;max-width:620px;max-height:none;margin:auto;background:linear-gradient(145deg,#17291d,#263d2b);border:1px solid rgba(230,198,91,.65);border-radius:16px;padding:16px;color:#fff;box-shadow:0 12px 40px #000b}#ownerMonitorModal .om-card{background:rgba(0,0,0,.28);border:1px solid #ffffff20;border-radius:11px;padding:10px;margin:7px 0}#ownerMonitorModal .om-muted{color:#b8c9b8;font-size:12px}#ownerMonitorModal .om-title{color:#ffe28a;font-weight:800;margin:12px 0 6px}#ownerMonitorModal .om-player{display:inline-block;background:#ffffff12;border-radius:7px;padding:5px 8px;margin:3px;font-size:12px}#ownerMonitorModal .om-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}#ownerMonitorModal .om-stat{background:#0004;border-radius:10px;padding:10px}#ownerMonitorModal .om-stat b{display:block;font-size:21px;color:#ffe28a}#ownerMonitorModal button{cursor:pointer}@media(max-width:420px){#ownerMonitorModal{padding:12px}#ownerMonitorModal .om-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}';
    document.head.appendChild(style);
    ownerMonitorOverlay = document.createElement('div');
    ownerMonitorOverlay.id = 'ownerMonitorOverlay';
    ownerMonitorOverlay.innerHTML = '<div id="ownerMonitorModal"><div style="display:flex;align-items:center;justify-content:space-between;gap:8px"><div style="font-size:20px;font-weight:800;color:#ffe28a">📊 Панель владельца</div><button type="button" id="ownerMonitorClose" class="btn btn-small" style="min-width:auto;margin:0;padding:7px 12px">✕</button></div><div class="om-muted" id="ownerMonitorUpdated" style="margin-top:5px">Загрузка данных…</div><div id="ownerMonitorContent" style="margin-top:10px"><div class="om-card">Подключаемся к серверу…</div></div><div style="display:flex;gap:8px;margin-top:12px"><button type="button" class="btn btn-small" id="ownerMonitorRefresh" style="flex:1;margin:0">↻ Обновить</button><button type="button" class="btn btn-small btn-back" id="ownerMonitorCloseBottom" style="flex:1;margin:0">Закрыть</button></div></div>';
    document.getElementById('gameContainer').appendChild(ownerMonitorOverlay);
    document.getElementById('ownerMonitorClose').onclick = closeOwnerMonitor;
    document.getElementById('ownerMonitorCloseBottom').onclick = closeOwnerMonitor;
    document.getElementById('ownerMonitorRefresh').onclick = requestOwnerMonitor;
    ownerMonitorOverlay.addEventListener('click', function(e){ if(e.target===ownerMonitorOverlay) closeOwnerMonitor(); });
  }

  function openOwnerMonitor() {
    if (!isOwner()) return;
    ensureOwnerMonitorOverlay();
    ownerMonitorOpen = true;
    ownerMonitorOverlay.classList.add('active');
    requestOwnerMonitor();
    if (ownerMonitorTimer) clearInterval(ownerMonitorTimer);
    ownerMonitorTimer = setInterval(function(){ if(ownerMonitorOpen) requestOwnerMonitor(); }, 3000);
  }

  function closeOwnerMonitor() {
    ownerMonitorOpen = false;
    if (ownerMonitorTimer) { clearInterval(ownerMonitorTimer); ownerMonitorTimer = null; }
    if (ownerMonitorOverlay) ownerMonitorOverlay.classList.remove('active');
  }

  function requestOwnerMonitor() {
    if (!isOwner() || !ownerMonitorOpen) return;
    if (socket && socket.connected) socket.emit('ownerMonitorRequest');
    else connectSocket(function(){ if(socket && socket.connected) socket.emit('ownerMonitorRequest'); });
  }

  function renderOwnerMonitor(data) {
    if (!isOwner() || !ownerMonitorOpen || !data) return;
    ownerMonitorLastData = data;
    var content = document.getElementById('ownerMonitorContent');
    var updated = document.getElementById('ownerMonitorUpdated');
    if (!content || !updated) return;
    var memoryMb = (Number(data.memory)||0)/1048576;
    var uptime = Math.max(0, Number(data.uptimeSeconds)||0);
    var uptimeText = Math.floor(uptime/86400)+' д '+Math.floor((uptime%86400)/3600)+' ч '+Math.floor((uptime%3600)/60)+' мин';
    var html = '<div class="om-grid"><div class="om-stat"><span class="om-muted">Общий онлайн</span><b>'+Number(data.online||0)+' / '+Number(data.maxOnline||10)+'</b></div><div class="om-stat"><span class="om-muted">Активные комнаты</span><b>'+Number(data.roomCount||0)+'</b></div><div class="om-stat"><span class="om-muted">Общий сервер</span><b>'+Number(data.publicServer&&data.publicServer.count||0)+'</b></div><div class="om-stat"><span class="om-muted">Socket-соединения</span><b>'+Number(data.socketConnections||0)+'</b></div></div>';
    html += '<div class="om-title">🌐 Общий сервер — '+Number(data.publicServer&&data.publicServer.count||0)+' игроков</div><div class="om-card">';
    var publicPlayers = data.publicServer&&Array.isArray(data.publicServer.players)?data.publicServer.players:[];
    html += publicPlayers.length ? publicPlayers.map(function(p){return '<span class="om-player">'+escapeHtml(p.nickname)+(p.isHost?' 👑':'')+'</span>';}).join('') : '<span class="om-muted">Сейчас никого нет</span>';
    html += '</div><div class="om-title">🚪 Комнаты ('+(Array.isArray(data.rooms)?data.rooms.length:0)+')</div>';
    var rooms = Array.isArray(data.rooms)?data.rooms:[];
    if (!rooms.length) html += '<div class="om-card om-muted">Активных комнат сейчас нет</div>';
    rooms.forEach(function(room){
      html += '<div class="om-card"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><b>Комната · '+escapeHtml(room.code)+'</b><b style="color:#ffe28a">'+Number(room.count||0)+' / 4</b></div><div class="om-muted" style="margin:5px 0">Ведущий: '+escapeHtml(room.host||'—')+'</div><div>'+((room.players||[]).map(function(p){return '<span class="om-player">'+escapeHtml(p.nickname)+(p.isHost?' 👑':'')+'</span>';}).join(''))+'</div></div>';
    });
    html += '<div class="om-title">🖥 Состояние сервера</div><div class="om-card"><div>Время работы: <b>'+uptimeText+'</b></div><div>Память процесса: <b>'+memoryMb.toFixed(1)+' МБ</b></div><div class="om-muted" style="margin-top:5px">Данные обновляются каждые 3 секунды, пока панель открыта.</div></div>';
    content.innerHTML = html;
    updated.textContent = 'Обновлено: '+new Date(Number(data.generatedAt)||Date.now()).toLocaleTimeString();
  }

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

  // ============ МАГАЗИН ============
  function renderShop() {
    var list = document.getElementById('shopList');
    list.innerHTML = '';
    document.getElementById('shopCoins').textContent = formatCash(save.coins);
    var ah = document.createElement('div'); ah.className = 'shop-section-header'; ah.textContent = '── Ауры ──';
    list.appendChild(ah);
    for (var i = 0; i < AURAS.length; i++) list.appendChild(createShopItem(AURAS[i], 'aura'));
  }
  function createShopItem(item, type) {
    var isAura = type === 'aura';
    var owned = isAura ? save.unlockedAuras.indexOf(item.id) >= 0 : save.unlockedSkins.indexOf(item.id) >= 0;
    var selected = isAura ? save.currentAura === item.id : save.currentSkin === item.id;
    var row = document.createElement('div'); row.className = 'shop-item';
    var prev = document.createElement('div'); prev.className = 'shop-preview';
    if (isAura) {
      if (item.color) {
        prev.style.background = 'radial-gradient(circle, ' + item.color + 'cc 0%, ' + item.color + '33 50%, #1a1a1a 80%)';
        prev.style.boxShadow = 'inset 0 0 20px ' + item.color + '88';
      } else prev.style.background = '#1a1a1a';
    } else prev.style.background = 'radial-gradient(circle at 35% 35%, ' + item.body + ', ' + item.outline + ')';
    var info = document.createElement('div'); info.className = 'shop-info';
    var nm = document.createElement('div'); nm.className = 'shop-name'; nm.textContent = item.name;
    var pr = document.createElement('div'); pr.className = 'shop-price';
    pr.textContent = selected ? '✓ Выбран' : (owned ? 'Куплено' : item.price + ' монет');
    info.appendChild(nm); info.appendChild(pr);
    var action = document.createElement('div'); action.className = 'shop-action';
    var btn = document.createElement('button'); btn.className = 'btn btn-small';
    if (selected) { btn.textContent = 'Выбран'; btn.disabled = true; }
    else if (owned) {
      btn.textContent = 'Выбрать'; btn.className += ' btn-select';
      btn.onclick = (function(id, type){ return function(){ 
        if (type === 'aura') selectAura(id); else selectSkin(id); 
      }; })(item.id, type);
    } else {
      btn.textContent = 'Купить'; btn.className += ' btn-buy';
      if (save.coins < item.price) btn.disabled = true;
      btn.onclick = (function(id, price, type){ return function(){ 
        if (type === 'aura') buyAura(id, price); else buySkin(id, price); 
      }; })(item.id, item.price, type);
    }
    action.appendChild(btn);
    row.appendChild(prev); row.appendChild(info); row.appendChild(action);
    return row;
  }
  async function buySkin(id, price) {
    if (!authUser) return;
    try {
      var result = await apiRequest('/api/shop/purchase', 'POST', { type:'skin', id:id });
      applyServerProfile(result.profile); playBuy(); renderShop(); updateMenuInfo(); toast('Куплено: ' + getSkin(id).name);
    } catch (e) { toast(e.message, true); }
  }
  async function selectSkin(id) {
    if (!authUser) return;
    try {
      var result = await apiRequest('/api/shop/select', 'POST', { type:'skin', id:id });
      applyServerProfile(result.profile); renderShop(); toast('Выбран: ' + getSkin(id).name);
    } catch (e) { toast(e.message, true); }
  }
  async function buyAura(id, price) {
    if (!authUser) return;
    try {
      var result = await apiRequest('/api/shop/purchase', 'POST', { type:'aura', id:id });
      applyServerProfile(result.profile); playBuy(); renderShop(); updateMenuInfo(); toast('Куплено: ' + getAura(id).name);
    } catch (e) { toast(e.message, true); }
  }
  async function selectAura(id) {
    if (!authUser) return;
    try {
      var result = await apiRequest('/api/shop/select', 'POST', { type:'aura', id:id });
      applyServerProfile(result.profile); renderShop(); toast('Выбрано: ' + getAura(id).name);
    } catch (e) { toast(e.message, true); }
  }
  function formatCash(value){var amount=Math.max(0,Math.floor(Number(value)||0));return '$'+amount.toLocaleString('en-US');}
  function toast(text, isError) {
    if (!isError && save && save.settings && save.settings.notifications === false) return;
    // Убираем повторяющиеся и малозначимые подсказки: важные награды,
    // опасности, покупки и все ошибки остаются видимыми.
    if (!isError) {
      var quietMessage = String(text || '');
      if (/^(?:Время:|🕒|🌦 Скоро изменится погода|Погода:|Выбрана(?:я|\s)|Выбран(?:а|о|\s)|Строительство:|🚬 Зажми кнопку затяжки|E — подобрать транспорт|Рядом нечего подобрать|Подойди к берегу озера|Вы вышли из транспорта|🪵 Получено 3 дерева|Пустые руки|Подключаемся к общему серверу|Комната:|Вы в комнате\s|.+ присоединился$|.+ покинул комнату$|Вы стали ведущим мира$)/i.test(quietMessage)) return;
    }
    var t = document.createElement('div'); t.className = 'toast' + (isError ? ' error' : '');
    t.textContent = text;
    document.getElementById('gameContainer').appendChild(t);
    setTimeout(function(){ if (t.parentNode) t.parentNode.removeChild(t); }, 1800);
  }

  // ============ БЕЗОПАСНАЯ ЗОНА СПАВНА ============
  function isInSpawnSafeZone(x, y, extra) {
    if(campaignActive()) return false;
    return Math.hypot(x - SPAWN_X, y - SPAWN_Y) <= SPAWN_SAFE_RADIUS + (extra || 0);
  }
  function moveEnemySafely(e, nx, ny) {
    if(player.hp>0){var pdx=nx-player.x,pdy=ny-player.y,pd=Math.hypot(pdx,pdy),minPlayerGap=player.r+e.r+3;if(pd<minPlayerGap){var pa=pd>.001?Math.atan2(pdy,pdx):(e.dir||0);nx=player.x+Math.cos(pa)*minPlayerGap;ny=player.y+Math.sin(pa)*minPlayerGap;}}
    if (isInCampaignHomeSafeZone(nx,ny,e.r) || collidesWithBuilding(nx, ny, e.r)) return;
    var dx = nx - SPAWN_X, dy = ny - SPAWN_Y;
    var minDist = SPAWN_SAFE_RADIUS + e.r + 4;
    var d = Math.hypot(dx, dy);
    if (d < minDist) {
      if (d < 0.001) { dx = e.x - SPAWN_X; dy = e.y - SPAWN_Y; d = Math.hypot(dx, dy) || 1; }
      nx = SPAWN_X + dx / d * minDist;
      ny = SPAWN_Y + dy / d * minDist;
      if (collidesWithBuilding(nx, ny, e.r)) return;
    }
    e.x = Math.max(e.r, Math.min(WORLD_W - e.r, nx));
    e.y = Math.max(e.r, Math.min(WORLD_H - e.r, ny));
  }

  // ============ МИР ============
  function isInLake(x,y,pad){for(var li=0;li<lakes.length;li++){var l=lakes[li],rx=l.rx+(pad||0),ry=l.ry+(pad||0),dx=(x-l.x)/rx,dy=(y-l.y)/ry;if(dx*dx+dy*dy<1)return true;}return false;}
  function nearestLakeShore(x,y){var best=null,bd=Infinity;for(var li=0;li<lakes.length;li++){var l=lakes[li],dx=x-l.x,dy=y-l.y,n=Math.sqrt((dx*dx)/(l.rx*l.rx)+(dy*dy)/(l.ry*l.ry));if(n<0.72||n>1.42)continue;var d=Math.abs(n-1)*Math.min(l.rx,l.ry);if(d<bd){bd=d;best=l;}}return bd<125?best:null;}
  function inAnyBuilding(x, y, pad) {
    for (var i = 0; i < buildings.length; i++) {
      var b = buildings[i];
      if (x > b.x - pad && x < b.x + b.w + pad && y > b.y - pad && y < b.y + b.h + pad) return true;
    }
    return false;
  }

  // ============ СЕКРЕТНЫЙ СЮЖЕТ: ЙЕТИ ============
  var yetiStory = { stage: Number(save.yetiStoryStage)||0, clues: Array.isArray(save.yetiClues)?save.yetiClues.slice(0,3):[false,false,false], dialog:false, nearby:false };
  var yetiHunter = {x:8340,y:2050};
  var yetiClueSpots = [{x:8720,y:1940,name:'Огромные следы'},{x:11980,y:260,name:'Клочок белой шерсти'},{x:13620,y:1830,name:'Сломанная камера'}];
  var yetiCave = {x:9650,y:650};
  function saveYetiStory(){save.yetiStoryStage=yetiStory.stage;save.yetiClues=yetiStory.clues.slice();markDirty();writeSave();}
  function ensureYetiStoryUI(){
    if(document.getElementById('yetiStoryOverlay'))return;
    var style=document.createElement('style');style.textContent=
      '#yetiStoryOverlay{position:absolute;inset:0;z-index:1200;display:none;align-items:center;justify-content:center;padding:18px;background:rgba(3,8,7,.82);backdrop-filter:blur(5px);color:#f4f0e5;font-family:inherit}'+
      '#yetiStoryCard{width:min(560px,96%);max-height:92%;overflow:auto;background:linear-gradient(145deg,#202a25,#111815);border:1px solid #718477;border-radius:16px;padding:16px;box-shadow:0 18px 70px #000b}'+
      '#yetiSceneArt{display:block;width:100%;height:auto;aspect-ratio:3/1;border:1px solid #647b68;border-radius:10px;margin:10px 0 14px;background:#101b1a;box-shadow:inset 0 0 30px #000;animation:yetiSceneDrift 5s ease-in-out infinite alternate}@keyframes yetiSceneDrift{from{filter:brightness(.88);transform:scale(1)}to{filter:brightness(1.08);transform:scale(1.008)}}'+
      '#yetiStoryKicker{font-size:11px;letter-spacing:2px;color:#b4c6a9;text-transform:uppercase}#yetiStoryTitle{font-size:23px;font-weight:900;margin:9px 0 12px}#yetiStoryText{font-size:15px;line-height:1.55;white-space:pre-line;color:#e3e5dc}'+
      '.yetiStoryBtn{width:100%;border:1px solid #9cac8d;background:#506447;color:white;border-radius:10px;padding:13px 12px;font-size:15px;font-weight:800;margin-top:12px}'+
      '.yetiStoryBtn.alt{background:#493f35;border-color:#9c8068}.yetiStoryObjective{position:absolute;left:50%;top:12%;transform:translateX(-50%);z-index:900;background:rgba(12,20,16,.82);border:1px solid #84947c;border-radius:10px;padding:9px 14px;color:#f4f0e5;font-size:13px;text-align:center;max-width:90%;pointer-events:none;display:none}'+
      '#yetiTalkBtn{position:absolute;left:50%;bottom:18%;transform:translateX(-50%);z-index:950;display:none;border:1px solid #d5c28c;border-radius:999px;background:#423b28;color:#fff4d2;padding:12px 20px;font-weight:900;font-size:14px}';
    document.head.appendChild(style);
    var root=document.createElement('div');root.id='yetiStoryOverlay';root.innerHTML='<div id="yetiStoryCard"><div id="yetiStoryKicker">Секретная история · Старый лес</div><canvas id="yetiSceneArt" width="540" height="180" aria-label="Иллюстрация сцены в Старом лесу"></canvas><div id="yetiStoryTitle"></div><div id="yetiStoryText"></div><div id="yetiStoryChoices"></div></div>';
    var game=document.getElementById('gameContainer')||document.body;game.appendChild(root);
    var objective=document.createElement('div');objective.id='yetiStoryObjective';game.appendChild(objective);
    var talk=document.createElement('button');talk.id='yetiTalkBtn';talk.textContent='Поговорить с охотником';talk.onclick=function(){yetiTalk();};game.appendChild(talk);
  }
  function drawYetiSceneArt(title){var c=document.getElementById('yetiSceneArt');if(!c)return;var g=c.getContext('2d'),w=c.width,h=c.height,trap=/Пойман|ловушк|пещер/i.test(title),ending=/Охота окончена|Лес забирает/i.test(title);g.clearRect(0,0,w,h);var sky=g.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#101d29');sky.addColorStop(.58,'#263b37');sky.addColorStop(1,'#111a17');g.fillStyle=sky;g.fillRect(0,0,w,h);g.fillStyle='#d9e3c2';g.globalAlpha=.72;g.beginPath();g.arc(430,38,19,0,Math.PI*2);g.fill();g.globalAlpha=1;for(var layer=0;layer<3;layer++){g.fillStyle=['#20352f','#172a25','#101c19'][layer];g.beginPath();g.moveTo(0,h);for(var x=0;x<=w;x+=35){var y=65+layer*25+Math.sin(x*.025+layer*2)*15;g.lineTo(x,y);}g.lineTo(w,h);g.closePath();g.fill();}for(var ti=0;ti<18;ti++){var tx=(ti*79+23)%w,th=55+(ti*37)%85;g.fillStyle=ti%2?'#101b17':'#17251e';g.fillRect(tx, h-th, 9, th);g.beginPath();g.moveTo(tx-24,h-th+24);g.lineTo(tx+4,h-th-32);g.lineTo(tx+29,h-th+24);g.fill();g.beginPath();g.moveTo(tx-20,h-th+48);g.lineTo(tx+4,h-th-4);g.lineTo(tx+25,h-th+48);g.fill();}g.fillStyle='#18221b';g.fillRect(0,h-19,w,19);g.strokeStyle='#82917a';g.globalAlpha=.3;for(var fi=0;fi<4;fi++){g.beginPath();g.moveTo(0,h-18-fi*8);g.quadraticCurveTo(w*.5,h-45-fi*6,w,h-17-fi*8);g.stroke();}g.globalAlpha=1;/* охотник */g.fillStyle='#151a18';g.beginPath();g.arc(145,108,10,0,Math.PI*2);g.fill();g.fillRect(137,118,17,34);g.strokeStyle='#111';g.lineWidth=7;g.beginPath();g.moveTo(143,127);g.lineTo(174,118);g.stroke();g.lineWidth=4;g.beginPath();g.moveTo(142,150);g.lineTo(133,171);g.moveTo(149,150);g.lineTo(159,170);g.stroke();/* Йети */g.fillStyle=ending?'#b9c9bd':'#d0d6c9';g.beginPath();g.ellipse(365,116,trap?39:31,trap?47:54,0,0,Math.PI*2);g.fill();g.beginPath();g.arc(365,59,25,0,Math.PI*2);g.fill();g.fillStyle='#26332e';g.beginPath();g.arc(356,56,3,0,Math.PI*2);g.arc(374,56,3,0,Math.PI*2);g.fill();g.strokeStyle='#26332e';g.lineWidth=3;g.beginPath();g.moveTo(357,72);g.lineTo(373,72);g.stroke();g.strokeStyle='#cbd4c8';g.lineWidth=15;g.lineCap='round';g.beginPath();g.moveTo(342,103);g.lineTo(318,140);g.moveTo(388,103);g.lineTo(408,137);g.stroke();if(trap){g.strokeStyle='#a7a58d';g.lineWidth=4;g.strokeRect(300,54,130,111);for(var bx=310;bx<430;bx+=22){g.beginPath();g.moveTo(bx,55);g.lineTo(bx,164);g.stroke();}}g.fillStyle='#d6e5d5';g.font='bold 11px Arial';g.fillText(ending?'ПОСЛЕДСТВИЯ':'СТАРЫЙ ЛЕС',14,19);g.fillStyle='rgba(185,205,190,.12)';for(var fog=0;fog<6;fog++){g.beginPath();g.ellipse((fog*107+35)%w,145+(fog%2)*13,70,8,0,0,Math.PI*2);g.fill();}} 
  function showYetiDialog(title,body,buttons){
    ensureYetiStoryUI();var root=document.getElementById('yetiStoryOverlay');
    document.getElementById('yetiStoryTitle').textContent=title;
    drawYetiSceneArt(title);document.getElementById('yetiStoryText').textContent=body;
    var choices=document.getElementById('yetiStoryChoices');choices.innerHTML='';
    buttons.forEach(function(b){var el=document.createElement('button');el.className='yetiStoryBtn'+(b.alt?' alt':'');el.textContent=b.text;el.onclick=b.action;choices.appendChild(el);});
    root.style.display='flex';yetiStory.dialog=true;
  }
  function closeYetiDialog(){var root=document.getElementById('yetiStoryOverlay');if(root)root.style.display='none';yetiStory.dialog=false;}
  function setYetiStage(n){yetiStory.stage=n;saveYetiStory();updateYetiObjective();}
  function updateYetiObjective(){
    ensureYetiStoryUI();var el=document.getElementById('yetiStoryObjective'),text='';
    if(yetiStory.stage===1)text='ЗАДАНИЕ: Найди охотника у входа в Старый лес';
    if(yetiStory.stage===2)text='ЗАДАНИЕ: Собери улики в лесу · '+yetiStory.clues.filter(Boolean).length+'/3';
    if(yetiStory.stage===3)text='ЗАДАНИЕ: Вернись к охотнику с уликами';
    if(yetiStory.stage===4)text='ЗАДАНИЕ: Иди к пещере в глубине леса';
    if(yetiStory.stage>=5&&yetiStory.stage<8)text='ИСТОРИЯ ЙЕТИ: '+(yetiStory.stage===5?'Последняя ловушка': 'Тайна Старого леса');
    el.textContent=text;el.style.display=text?'block':'none';
  }
  function yetiTalk(){
    if(yetiStory.stage===1){
      showYetiDialog('Марк — охотник за легендой',
        '«Наконец-то кто-то добрался сюда. Меня зовут Марк. Я ищу это существо больше десяти лет. В ту ночь ты видел не медведя — это был он.\n\nЯ изучал следы, записи и старые рассказы. Мне нужен человек, который поможет закончить охоту. Осмотри лес и принеси три улики. Тогда я покажу, где оно скрывается.»',
        [{text:'Я помогу. Начнём поиски',action:function(){closeYetiDialog();setYetiStage(2);toast('Новая цель: найди три улики в лесу');}}]);
    }else if(yetiStory.stage===3){
      showYetiDialog('Марк: мы нашли его логово',
        '«Этого достаточно. Следы ведут к старой пещере. Я подготовил ловушку и приманку. Но слушай внимательно: когда мы поймаем его, не подходи слишком близко. Оно сильнее, чем кажется. И ещё… никому не рассказывай, что мы здесь делаем.»',
        [{text:'Отправиться к пещере',action:function(){closeYetiDialog();setYetiStage(4);toast('Местоположение пещеры отмечено на карте');}}]);
    }
  }
  function finishYetiChoice(choice){
    if(choice==='yeti'){
      save.coins+=25000;markDirty();setYetiStage(7);
      showYetiDialog('Охота окончена',
        'Ты стреляешь в Йети. Существо падает, а Марк медленно опускает оружие.\n\n«Ты сделал правильный выбор. Десять лет поисков — и теперь всё закончено». Он переводит тебе 25 000 монет. Но, глядя на неподвижное тело, ты понимаешь: лес больше никогда не будет прежним.',
        [{text:'Завершить историю',action:function(){closeYetiDialog();toast('Получено 25 000 монет · Секретная история завершена');}}]);
    }else{
      setYetiStage(8);yetiCreature.mode='hidden';yetiCreature.sightingsThisNight=2;yetiCreature.moveTimer=0;
      showYetiDialog('Лес забирает своё',
        'Ты направляешь оружие на Марка и стреляешь. Он падает. Йети вырывается из ловушки, хватает охотника и исчезает между деревьями.\n\nЧерез несколько секунд в лесу снова становится тихо. Денег ты не получил. На земле остался лишь старый блокнот Марка — и следы, уходящие в чащу.',
        [{text:'Оставить блокнот и уйти',action:function(){closeYetiDialog();toast('Йети скрылся · Секретная история завершена');}}]);
    }
  }
  function triggerYetiFirstEncounter(){
    if(yetiStory.stage!==0||isCoopMode)return;
    setYetiStage(1);
    showYetiDialog('Что-то в чаще',
      'Ты впервые заходишь в Старый лес. Между стволами мелькает огромное белое существо. На секунду вы встречаетесь взглядами. Оно издаёт низкий рёв и бросается в твою сторону…\n\nУдар. Темнота.',
      [{text:'Очнуться утром',action:function(){
        closeYetiDialog();player.x=8420;player.y=2100;player.hp=player.maxHp;player.armor=0;yetiCreature.x=8580;yetiCreature.y=1500;yetiCreature.targetX=9000;yetiCreature.targetY=1200;yetiCreature.mode='stalking';
        dayPhase=.29;currentWeather='fog';weatherTimer=0;
        camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
        showYetiDialog('Утро у входа в лес',
          'Ты приходишь в себя на траве у входа в лес. Голова раскалывается, одежда испачкана землёй. Рядом стоит незнакомец с блокнотом и старой винтовкой.\n\n«Не двигайся резко. Я нашёл тебя на рассвете. Скажи… ты тоже видел белого великана?»',
          [{text:'Подняться и поговорить',action:function(){closeYetiDialog();toast('Незнакомец ждёт у входа в лес');updateYetiObjective();}}]);
      }}]);
  }
  var yetiCreature={x:8950,y:1180,dir:Math.PI,mode:'hidden',targetX:8950,targetY:1180,moveTimer:0,anim:0,roarTimer:0,visibleTimer:0,sightingsThisNight:0};
  yetiStory.trapSceneShown=false;
  function showYetiTrapDialog(){yetiStory.trapSceneShown=true;yetiHunter.x=yetiCave.x-128;yetiHunter.y=yetiCave.y+62;showYetiDialog('Пойман!','Вы добираетесь до пещеры. Внутри слышится тяжёлое дыхание. Ловушка срабатывает, металл гремит — Йети пойман. Марк выходит из-за камней с винтовкой.\n\n«Отличная работа. Отойди от клетки. Теперь он мой… А ты слишком много знаешь». Марк поднимает оружие. Вы остались с Йети один на один — и теперь понятно, что охотник собирался предать тебя.',[{text:'Подстрелить Йети',action:function(){finishYetiChoice('yeti');}},{text:'Подстрелить Марка',alt:true,action:function(){finishYetiChoice('hunter');}}]);}
  var yetiHunterLook={body:'#b68b70',outline:'#29231e',accent:'#39483d',pants:'#252b28',hairColor:'#4b4034',hairStyle:'short',eyeColor:'#d8e2d7',hat:'cap',accessory:'scarf'};
  function updateYetiCreature(dt){
    if(isCoopMode||!campaignActive()||yetiStory.stage===0||(yetiStory.stage>=7&&yetiStory.stage!==8)){yetiCreature.mode='hidden';return;}
    if(yetiStory.stage===5){yetiCreature.x=yetiCave.x;yetiCreature.y=yetiCave.y+18;yetiCreature.mode='trapped';return;}
    if(yetiStory.stage===4){
      yetiCreature.mode='baited';yetiCreature.targetX=yetiCave.x;yetiCreature.targetY=yetiCave.y+18;
      var tx=yetiCreature.targetX-yetiCreature.x,ty=yetiCreature.targetY-yetiCreature.y,td=Math.hypot(tx,ty);
      if(td>3){yetiCreature.x+=tx/td*72*dt;yetiCreature.y+=ty/td*72*dt;yetiCreature.dir=Math.atan2(ty,tx);}
      yetiCreature.anim+=dt;return;
    }
    var inDeepForest=player.x>8450&&player.y>90&&player.y<2220;
    var night=dayPhase<.22||dayPhase>.78;
    if(!night){yetiCreature.sightingsThisNight=0;yetiCreature.mode='hidden';return;}
    if(!inDeepForest){yetiCreature.mode='hidden';return;}
    yetiCreature.anim+=dt;
    if(yetiCreature.mode==='hidden'){
      if(yetiCreature.sightingsThisNight>=2)return;
      yetiCreature.moveTimer-=dt;
      if(yetiCreature.moveTimer<=0){
        var a=Math.random()*Math.PI*2,r=205+Math.random()*115;
        yetiCreature.x=Math.max(8500,Math.min(WORLD_W-200,player.x+Math.cos(a)*r));
        yetiCreature.y=Math.max(100,Math.min(2200,player.y+Math.sin(a)*r));
        yetiCreature.targetX=Math.max(8500,Math.min(WORLD_W-200,yetiCreature.x+(yetiCreature.x-player.x)*2.1));
        yetiCreature.targetY=Math.max(100,Math.min(2200,yetiCreature.y+(yetiCreature.y-player.y)*2.1));
        yetiCreature.visibleTimer=2.1+Math.random()*1.1;yetiCreature.mode='glimpse';yetiCreature.sightingsThisNight++;
      }
      return;
    }
    if(yetiCreature.mode==='glimpse'){
      yetiCreature.visibleTimer-=dt;
      if(yetiCreature.visibleTimer<=0){yetiCreature.mode='fleeing';yetiCreature.moveTimer=1.35;}
    }
    if(yetiCreature.mode==='fleeing'){
      var dx=yetiCreature.targetX-yetiCreature.x,dy=yetiCreature.targetY-yetiCreature.y,d=Math.hypot(dx,dy);
      if(d>2){yetiCreature.x+=dx/d*178*dt;yetiCreature.y+=dy/d*178*dt;yetiCreature.dir=Math.atan2(dy,dx);}
      yetiCreature.moveTimer-=dt;
      if(d<34||yetiCreature.moveTimer<=0){yetiCreature.mode='hidden';yetiCreature.moveTimer=16+Math.random()*12;}
    }
  }
  function drawYetiSprite(x,y,dir,scale,anim,caged){
    ctx.save();ctx.translate(x,y);ctx.scale(scale||1,scale||1);var sway=Math.sin(anim*3)*1.5;
    drawObjectShadow(0,5,39,13,.34,x,y);
    ctx.save();ctx.scale(Math.cos(dir)<0?-1:1,1);
    // Массивная фигура, длинные руки и густая бело-серая шерсть.
    ctx.strokeStyle='#aeb9ad';ctx.lineWidth=17;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-20,-20);ctx.lineTo(-34+sway,-1);ctx.lineTo(-39+sway,15);ctx.moveTo(20,-20);ctx.lineTo(34-sway,-1);ctx.lineTo(39-sway,15);ctx.stroke();
    ctx.strokeStyle='#d5ddd1';ctx.lineWidth=12;ctx.beginPath();ctx.moveTo(-17,-18);ctx.lineTo(-29+sway,-3);ctx.moveTo(17,-18);ctx.lineTo(29-sway,-3);ctx.stroke();
    ctx.fillStyle='#c7d0c5';ctx.beginPath();ctx.ellipse(0,-22,27,34,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#e2e7dc';ctx.beginPath();ctx.arc(0,-54,19,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#7d8c83';ctx.beginPath();ctx.arc(-7,-57,2.7,0,Math.PI*2);ctx.arc(7,-57,2.7,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#35423c';ctx.beginPath();ctx.ellipse(0,-48,5,3,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#5e6a62';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-5,-41);ctx.lineTo(5,-41);ctx.stroke();
    ctx.fillStyle='#b5c1b6';ctx.fillRect(-18,-1,13,16);ctx.fillRect(5,-1,13,16);
    ctx.strokeStyle='#e5e9df';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-22,-29);ctx.lineTo(-29,-18);ctx.moveTo(22,-29);ctx.lineTo(29,-18);ctx.stroke();
    ctx.restore();
    if(caged){ctx.strokeStyle='#7d8981';ctx.lineWidth=4;ctx.strokeRect(-52,-79,104,96);for(var bx=-42;bx<=42;bx+=21){ctx.beginPath();ctx.moveTo(bx,-78);ctx.lineTo(bx,17);ctx.stroke();}ctx.strokeStyle='#c5b88e';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-55,18);ctx.lineTo(55,18);ctx.stroke();}
    ctx.restore();
  }
  function drawYetiWorld(){
    if(isCoopMode||!campaignActive())return;
    // Вход в Старый лес и ориентир пещеры.
    if(inView(8300,2200,220)){ctx.save();ctx.fillStyle='#4b3928';ctx.fillRect(8240,2165,120,18);ctx.fillStyle='#e4d7ae';ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.fillText('СТАРЫЙ ЛЕС',8300,2145);ctx.restore();}
    if(yetiStory.stage>=1&&yetiStory.stage<=5&&inView(yetiHunter.x,yetiHunter.y,90)){
      drawHumanSprite(yetiHunter.x,yetiHunter.y,Math.PI/2,yetiHunterLook,1.18,false,null,false,0,false,false);
      ctx.save();ctx.strokeStyle='#4b3b28';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(yetiHunter.x+8,yetiHunter.y-22);ctx.lineTo(yetiHunter.x+34,yetiHunter.y-43);ctx.stroke();ctx.fillStyle='#f0dfae';ctx.font='bold 13px Arial';ctx.textAlign='center';ctx.fillText('МАРК · ОХОТНИК',yetiHunter.x,yetiHunter.y-48);ctx.restore();
    }
    if(yetiStory.stage===2){for(var yi=0;yi<yetiClueSpots.length;yi++){if(yetiStory.clues[yi])continue;var clue=yetiClueSpots[yi];if(!inView(clue.x,clue.y,90))continue;var pulse=1+Math.sin(Date.now()/240+yi)*.12;ctx.save();ctx.translate(clue.x,clue.y);ctx.scale(pulse,pulse);ctx.fillStyle='rgba(224,235,213,.16)';ctx.beginPath();ctx.arc(0,0,25,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e6e5c7';ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.beginPath();ctx.arc(0,0,19,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);ctx.textAlign='center';if(yi===0){ctx.fillStyle='#d9d4c5';for(var fp=0;fp<2;fp++){var fy=fp*13-7;ctx.beginPath();ctx.ellipse(fp?7:-7,fy,5,9,fp?-.2:.2,0,Math.PI*2);ctx.fill();for(var toe=0;toe<3;toe++){ctx.beginPath();ctx.arc((fp?7:-7)+(toe-1)*3,fy-8,2,0,Math.PI*2);ctx.fill();}}}else if(yi===1){ctx.strokeStyle='#edf0e7';ctx.lineWidth=3;ctx.lineCap='round';for(var hair=0;hair<7;hair++){ctx.beginPath();ctx.moveTo(-10+hair*3,8);ctx.quadraticCurveTo(-15+hair*4,-5, -7+hair*3,-12+(hair%3)*3);ctx.stroke();}}else{ctx.fillStyle='#343b39';ctx.fillRect(-10,-8,20,14);ctx.fillStyle='#82958c';ctx.fillRect(-7,-12,14,5);ctx.fillStyle='#101b1a';ctx.beginPath();ctx.arc(1,-1,5,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#5e625a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-5,6);ctx.lineTo(-12,18);ctx.moveTo(5,6);ctx.lineTo(12,18);ctx.moveTo(0,6);ctx.lineTo(0,19);ctx.stroke();}ctx.fillStyle='#f1edcf';ctx.font='bold 9px Arial';ctx.fillText(clue.name,0,34);ctx.restore();}}
    if(yetiStory.stage>=4&&yetiStory.stage<=5&&inView(yetiCave.x,yetiCave.y,220)){
      ctx.save();ctx.fillStyle='#303c35';ctx.beginPath();ctx.moveTo(yetiCave.x-125,yetiCave.y+42);ctx.lineTo(yetiCave.x-96,yetiCave.y-48);ctx.lineTo(yetiCave.x-38,yetiCave.y-92);ctx.lineTo(yetiCave.x+32,yetiCave.y-83);ctx.lineTo(yetiCave.x+105,yetiCave.y-30);ctx.lineTo(yetiCave.x+130,yetiCave.y+44);ctx.closePath();ctx.fill();ctx.fillStyle='#080d0c';ctx.beginPath();ctx.ellipse(yetiCave.x,yetiCave.y+7,53,53,0,Math.PI,Math.PI*2);ctx.fill();ctx.fillStyle='#d5d0b6';ctx.font='bold 13px Arial';ctx.textAlign='center';ctx.fillText('ПЕЩЕРА',yetiCave.x,yetiCave.y-104);ctx.restore();
    }
    if(yetiCreature.mode!=='hidden'&&yetiStory.stage>=1&&(yetiStory.stage<=5||yetiStory.stage===8)&&inView(yetiCreature.x,yetiCreature.y,90))drawYetiSprite(yetiCreature.x,yetiCreature.y,yetiCreature.dir,.76,yetiCreature.anim,yetiCreature.mode==='trapped');
  }
  function updateYetiStory(){
    if(!gameInProgress||!player||player.hp<=0)return;
    if(yetiStory.dialog){player.isMoving=false;return;}
    if(yetiStory.stage===5&&!yetiStory.trapSceneShown){showYetiTrapDialog();return;}
    if(yetiStory.stage===0&&!campaignMissionAccepted&&player.isMoving&&player.x>8700&&player.y<2050&&player.y>80)triggerYetiFirstEncounter();
    if(yetiStory.stage===1){
      var near=Math.hypot(player.x-yetiHunter.x,player.y-yetiHunter.y)<125;
      var btn=document.getElementById('yetiTalkBtn');if(btn)btn.style.display=near?'block':'none';
    }else{var btn2=document.getElementById('yetiTalkBtn');if(btn2)btn2.style.display='none';}
    if(yetiStory.stage===2){
      for(var i=0;i<yetiClueSpots.length;i++)if(!yetiStory.clues[i]&&Math.hypot(player.x-yetiClueSpots[i].x,player.y-yetiClueSpots[i].y)<52){
        yetiStory.clues[i]=true;saveYetiStory();addFloatText(player.x,player.y-35,'Улика найдена','#e6e2c7');toast('Улика: '+yetiClueSpots[i].name);
        if(yetiStory.clues.every(Boolean)){setYetiStage(3);toast('Все улики собраны. Вернись к Марку.');}
      }
    }
    if(yetiStory.stage===3&&Math.hypot(player.x-yetiHunter.x,player.y-yetiHunter.y)<125){var tb=document.getElementById('yetiTalkBtn');if(tb){tb.style.display='block';tb.textContent='Передать улики Марку';}}
    if(yetiStory.stage===4&&Math.hypot(player.x-yetiCave.x,player.y-yetiCave.y)<145){
      setYetiStage(5);showYetiTrapDialog();
    }
  }

  var cityLitter=[],cityStreetProps=[],cityParkedCars=[],cityLandmarks=[],campaignDrivenVehicle=null;

  // Потоковая активация постоянного мира. Исходные массивы остаются неизменными:
  // чанки только индексируют уже существующие объекты, ничего не генерируют.
  var worldStreamState={size:1200,buckets:null,loaded:Object.create(null),needed:[],visible:Object.create(null),signature:''};
  var WORLD_STREAM_TYPES=['lakes','buildings','trees','bushes','grasses','flowers','rocks','cityLitter','cityStreetProps','cityParkedCars','cityLandmarks'];
  function worldStreamBucketKey(x,y,size){return Math.floor(x/size)+':'+Math.floor(y/size);}
  function rebuildWorldStream(){
    var size=worldStreamState.size,buckets=Object.create(null);
    function add(type,list,position){
      for(var i=0;i<list.length;i++){
        var obj=list[i],p=position?position(obj):obj;
        if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))continue;
        var key=worldStreamBucketKey(p.x,p.y,size),bucket=buckets[key];
        if(!bucket){bucket=buckets[key]=Object.create(null);}
        if(!bucket[type])bucket[type]=[];
        bucket[type].push(obj);
      }
    }
    add('lakes',lakes);add('buildings',buildings,function(b){return{x:b.x+b.w/2,y:b.y+b.h/2};});
    add('trees',trees);add('bushes',bushes);add('grasses',grasses);add('flowers',flowers);add('rocks',rocks);
    add('cityLitter',cityLitter);add('cityStreetProps',cityStreetProps);add('cityParkedCars',cityParkedCars);add('cityLandmarks',cityLandmarks);
    worldStreamState.buckets=buckets;worldStreamState.loaded=Object.create(null);
    worldStreamState.needed=[];worldStreamState.visible=Object.create(null);worldStreamState.signature='';
  }
  function worldStreamVisible(type){return worldStreamState.visible[type]||[];}
  function updateWorldStreaming(){
    if(!worldStreamState.buckets)return;
    var size=worldStreamState.size,pad=size*.55;
    var minX=Math.max(0,Math.floor((camera.x-pad)/size)),maxX=Math.min(Math.ceil(WORLD_W/size)-1,Math.floor((camera.x+W+pad)/size));
    var minY=Math.max(0,Math.floor((camera.y-pad)/size)),maxY=Math.min(Math.ceil(WORLD_H/size)-1,Math.floor((camera.y+H+pad)/size));
    var needed=[];
    for(var cy=minY;cy<=maxY;cy++)for(var cx=minX;cx<=maxX;cx++)needed.push({key:cx+':'+cy,d:Math.hypot((cx+.5)*size-(camera.x+W/2),(cy+.5)*size-(camera.y+H/2))});
    needed.sort(function(a,b){return a.d-b.d;});
    var signature=needed.map(function(v){return v.key;}).join('|'),changed=false;
    if(signature!==worldStreamState.signature){
      var keep=Object.create(null);
      for(var ni=0;ni<needed.length;ni++)if(worldStreamState.loaded[needed[ni].key])keep[needed[ni].key]=true;
      worldStreamState.loaded=keep;worldStreamState.needed=needed;worldStreamState.signature=signature;changed=true;
    }
    // Не больше трёх новых чанков за кадр: ближайшие к камере активируются первыми.
    var activated=0;
    for(var qi=0;qi<worldStreamState.needed.length&&activated<3;qi++){
      var item=worldStreamState.needed[qi];
      if(worldStreamState.loaded[item.key])continue;
      worldStreamState.loaded[item.key]=true;activated++;changed=true;
    }
    if(!changed)return;
    var visible=Object.create(null);
    for(var ti=0;ti<WORLD_STREAM_TYPES.length;ti++)visible[WORLD_STREAM_TYPES[ti]]=[];
    for(var key in worldStreamState.loaded){
      var bucket=worldStreamState.buckets[key];if(!bucket)continue;
      for(var tj=0;tj<WORLD_STREAM_TYPES.length;tj++){
        var type=WORLD_STREAM_TYPES[tj],items=bucket[type];
        if(items)Array.prototype.push.apply(visible[type],items);
      }
    }
    worldStreamState.visible=visible;
  }
  function buildFixedWorld() {
    // Планировка мира закреплена: отдельный постоянный seed для одиночной кампании и кооператива.
    var seed = isCoopMode ? 20261203 : 20261202;
    var rand = mulberry32(seed);
    // Свободный коридор County Rd 12: здания не должны перекрывать проезжую часть и обочины.
    function overlapsCountyRoad(x,y,w,h){return !isCoopMode&&((x<13330&&x+w>13070&&y<8450&&y+h>2450)||(x<13270&&x+w>12020&&y<9120&&y+h>8320)||(x<12280&&x+w>11580&&y<9700&&y+h>8950)||(x<12360&&x+w>11900&&y<10330&&y+h>8980)||(x<790&&x+w>490&&y<12900&&y+h>1550)||(x<1510&&x+w>650&&y<6620&&y+h>4850));}
    function nearForestRoad(x,y,pad){if(isCoopMode||x<8050||y>2400)return false;var p=pad||112;for(var ri=0;ri<TRAFFIC_ROADS.length;ri++){var v=TRAFFIC_ROADS[ri];if(Math.abs(x-v)<p||Math.abs(y-v)<p)return true;if(ri<TRAFFIC_ROADS.length-1&&(Math.abs(x-(v+720))<p-22||Math.abs(y-(v+720))<p-22||Math.abs(x-(v+1460))<p-22||Math.abs(y-(v+1460))<p-22))return true;}return false;}
    // Плотность объектов увеличена для карты 10000x10000 без перегруза мобильных устройств.
    lakes=[];var lakeCount=campaignActive()?0:2+Math.floor(rand()*2);for(var lgi=0;lgi<lakeCount;lgi++){var lx,ly,lrx=250+rand()*170,lry=190+rand()*140,ltries=0;do{lx=500+rand()*(WORLD_W-1000);ly=500+rand()*(WORLD_H-1000);ltries++;}while(ltries<100&&(Math.hypot(lx-SPAWN_X,ly-SPAWN_Y)<900||shops.some(function(sh){return Math.hypot(lx-sh.x,ly-sh.y)<650;})||lakes.some(function(old){return Math.hypot(lx-old.x,ly-old.y)<Math.max(lrx,lry)+Math.max(old.rx,old.ry)+450;})));if(ltries<100)lakes.push({x:lx,y:ly,rx:lrx,ry:lry,seed:Math.floor(rand()*10000)});}
    if(!isCoopMode)lakes.push({x:11900,y:12850,rx:2050,ry:1320,seed:9137,coast:true});
    var nBuildings = !isCoopMode?600+Math.floor(rand()*41):178+Math.floor(rand()*19);
    var nTrees = campaignActive()?190+Math.floor(rand()*21):(isCoopMode?175+Math.floor(rand()*19):165+Math.floor(rand()*21));
    var nBushes = campaignActive()?100+Math.floor(rand()*15):(isCoopMode?112+Math.floor(rand()*13):96+Math.floor(rand()*13));
    var nGrasses = isCoopMode?650+Math.floor(rand()*101):0;
    var nFlowers = isCoopMode?150+Math.floor(rand()*31):0;
    var nRocks = campaignActive()?40+Math.floor(rand()*9):(isCoopMode?55+Math.floor(rand()*11):42+Math.floor(rand()*9));
    var nChests = 0; // Старые сундуки отключены до появления новой системы наград.
    var nMedkits = 16 + Math.floor(rand() * 5);
    var nEnemies = !isCoopMode?28+Math.floor(rand()*5):28+Math.floor(rand()*7);

    var nickPool = ENEMY_NICKS.slice();
    for (var i = nickPool.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var tmp = nickPool[i]; nickPool[i] = nickPool[j]; nickPool[j] = tmp;
    }
    buildings = [];
    var tries = 0;
    while (buildings.length < nBuildings && tries < 12000) {
      tries++;
      var bw = 115 + rand() * 175, bh = 105 + rand() * 155;
      var bx = 650 + rand() * (WORLD_W - bw - 1300);
      var by = 650 + rand() * (WORLD_H - bh - 1300);
      var cxCity=bx+bw/2,cyCity=by+bh/2,touchesForest=!isCoopMode&&bx+bw>8200&&by<2350;
      var touchesMajorRoad=TRAFFIC_ROADS.some(function(v){return bx<v+150&&bx+bw>v-150||by<v+150&&by+bh>v-150;});
      var touchesMinorRoad=TRAFFIC_ROADS.some(function(v){return [v+720,v+1460].some(function(r){return bx<r+70&&bx+bw>r-70||by<r+70&&by+bh>r-70;});});
      var touchesCountyRoad=overlapsCountyRoad(bx,by,bw,bh);
      if (touchesForest||touchesMajorRoad||touchesMinorRoad||touchesCountyRoad||Math.hypot(cxCity-5270,cyCity-4870)<390 || Math.hypot(cxCity-2400,cyCity-2260)<330 || Math.hypot(cxCity-9000,cyCity-8960)<360 || (!isCoopMode&&Math.hypot(cxCity-6990,cyCity-2615)<360) || Math.hypot(cxCity-WORLD_W/2,cyCity-WORLD_H/2)<250 || isInLake(cxCity,cyCity,Math.max(bw,bh)*0.75)) continue;
      var nearStore=false;for(var si=0;si<shops.length;si++)if(Math.hypot(bx+bw/2-shops[si].x,by+bh/2-shops[si].y)<310){nearStore=true;break;}if(nearStore)continue;
      var ok = true;
      for (var i = 0; i < buildings.length; i++) {
        var b = buildings[i];
        if (bx < b.x + b.w + 45 && bx + bw + 45 > b.x && by < b.y + b.h + 45 && by + bh + 45 > b.y) { ok = false; break; }
      }
      if (!ok) continue;
      buildings.push({ x:bx, y:by, w:bw, h:bh,
        color: ['#b84a3a','#a87a3a','#77715f','#8c8f76'][Math.floor(rand()*4)],
        roof: ['#7a2a1a','#6a4a1a','#55584b','#4f5d4c'][Math.floor(rand()*4)], searchedUntil:0,
        buildingType:['house','duplex','store','apartment','warehouse','motel','office'][Math.floor(rand()*7)],floorCount:1+Math.floor(rand()*3),interiorStyle:Math.floor(rand()*10),interiorSeed:Math.floor(rand()*9999),searchSpots:[{x:bx+bw*.2,y:by+bh*.24,kind:'шкаф',searched:false},{x:bx+bw*.76,y:by+bh*.68,kind:'тумбочка',searched:false}] });
    }
    // Дополнительная квартальная застройка: здания стоят рядами внутри кварталов.
    if(!isCoopMode){
      var districtWalls=['#b66f55','#8d7864','#9d9b8b','#6f7880','#b18a62','#7d6258'];
      for(var bxRoad=0;bxRoad<TRAFFIC_ROADS.length-1;bxRoad++)for(var byRoad=0;byRoad<TRAFFIC_ROADS.length-1;byRoad++){
        var blockLeft=TRAFFIC_ROADS[bxRoad]+145,blockRight=TRAFFIC_ROADS[bxRoad+1]-145,blockTop=TRAFFIC_ROADS[byRoad]+145,blockBottom=TRAFFIC_ROADS[byRoad+1]-145;
        if(blockRight-blockLeft<450||blockBottom-blockTop<450)continue;
        for(var blockRow=0;blockRow<3;blockRow++)for(var blockCol=0;blockCol<3;blockCol++){
          var cellW=(blockRight-blockLeft)/3,cellH=(blockBottom-blockTop)/3,cellX=blockLeft+blockCol*cellW,cellY=blockTop+blockRow*cellH;
          var bw2=145+rand()*65,bh2=125+rand()*65,bx2=cellX+(cellW-bw2)*(.25+rand()*.5),by2=cellY+(cellH-bh2)*(.25+rand()*.5),cx2=bx2+bw2/2,cy2=by2+bh2/2;
          if(bx2+bw2>8200&&by2<2350)continue;
          var blockTouchesMajor=TRAFFIC_ROADS.some(function(v){return bx2<v+150&&bx2+bw2>v-150||by2<v+150&&by2+bh2>v-150;});
          var blockTouchesMinor=TRAFFIC_ROADS.some(function(v){return [v+720,v+1460].some(function(r){return bx2<r+70&&bx2+bw2>r-70||by2<r+70&&by2+bh2>r-70;});});
          if(blockTouchesMajor||blockTouchesMinor)continue;
          if(Math.hypot(cx2-SPAWN_X,cy2-SPAWN_Y)<420||Math.hypot(cx2-5270,cy2-4870)<390||Math.hypot(cx2-2400,cy2-2260)<330||Math.hypot(cx2-9000,cy2-8960)<360||Math.hypot(cx2-6990,cy2-2615)<360||isInLake(cx2,cy2,Math.max(bw2,bh2)))continue;
          if(shops.some(function(sh){return Math.hypot(cx2-sh.x,cy2-sh.y)<300;}))continue;
          var overlaps=false;for(var oi=0;oi<buildings.length;oi++){var ob=buildings[oi];if(bx2<ob.x+ob.w+38&&bx2+bw2+38>ob.x&&by2<ob.y+ob.h+38&&by2+bh2+38>ob.y){overlaps=true;break;}}
          if(overlaps)continue;
          var bt=blockRow===0?'store':blockRow===2?'house':['duplex','apartment','warehouse'][Math.floor(rand()*3)];
          buildings.push({x:bx2,y:by2,w:bw2,h:bh2,color:districtWalls[Math.floor(rand()*districtWalls.length)],roof:['#514943','#66564a','#42494d','#78614d'][Math.floor(rand()*4)],searchedUntil:0,buildingType:bt,floorCount:bt==='apartment'?2+Math.floor(rand()*3):1+Math.floor(rand()*2),interiorStyle:Math.floor(rand()*10),interiorSeed:Math.floor(rand()*9999),searchSpots:[{x:bx2+bw2*.2,y:by2+bh2*.24,kind:'шкаф',searched:false},{x:bx2+bw2*.76,y:by2+bh2*.68,kind:'тумбочка',searched:false}]});
        }
      }
    }
    if(!isCoopMode)buildings.push({x:6840,y:2500,w:300,h:230,color:'#657278',roof:'#35454c',searchedUntil:0,buildingType:'warehouse',floorCount:1,interiorStyle:4,interiorSeed:7301,isMissionWarehouse:true,searchSpots:[]});
    buildings.push({x:5170,y:4780,w:200,h:180,color:'#b78a55',roof:'#63442f',searchedUntil:0,interiorStyle:2,interiorSeed:417,isPlayerHome:true,searchSpots:[]});
    buildings.push({x:2280,y:2200,w:240,h:190,color:'#e2e5df',roof:'#8ea5a5',searchedUntil:0,interiorStyle:5,interiorSeed:6101,isFacility:'hospital',searchSpots:[]});
    buildings.push({x:8860,y:8860,w:270,h:200,color:'#aeb9c4',roof:'#435a70',searchedUntil:0,interiorStyle:3,interiorSeed:6102,isFacility:'police',searchSpots:[]});
    // Заброшенная улица на дальней окраине — только окружение для будущей побочной миссии.
    // Миссии, NPC и игровые триггеры здесь намеренно не создаются.
    if(!isCoopMode){
      buildings.push({x:13330,y:8880,w:180,h:150,color:'#55594e',roof:'#343a34',searchedUntil:0,buildingType:'house',floorCount:1,interiorStyle:8,interiorSeed:8701,isAbandonedMissionSite:true,searchSpots:[]});
      buildings.push({x:13570,y:8910,w:150,h:125,color:'#4b514d',roof:'#292f30',searchedUntil:0,buildingType:'warehouse',floorCount:1,interiorStyle:4,interiorSeed:8702,isAbandonedMissionSite:true,searchSpots:[]});
      buildings.push({x:13490,y:9100,w:110,h:95,color:'#5a5145',roof:'#39352e',searchedUntil:0,buildingType:'house',floorCount:1,interiorStyle:2,interiorSeed:8703,isAbandonedMissionSite:true,searchSpots:[]});
      buildings.push({x:12840,y:8500,w:150,h:125,color:'#696653',roof:'#403e35',searchedUntil:0,buildingType:'house',floorCount:1,interiorStyle:8,interiorSeed:8704,isAbandonedMissionSite:true,searchSpots:[]});
      buildings.push({x:13520,y:8500,w:160,h:135,color:'#555b55',roof:'#353a37',searchedUntil:0,buildingType:'house',floorCount:1,interiorStyle:2,interiorSeed:8705,isAbandonedMissionSite:true,searchSpots:[]});
      buildings.push({x:13620,y:9120,w:145,h:120,color:'#5e594d',roof:'#3a3731',searchedUntil:0,buildingType:'warehouse',floorCount:1,interiorStyle:4,interiorSeed:8706,isAbandonedMissionSite:true,searchSpots:[]});
    }
    // Финальная проверка всей застройки: защищённые сюжетные здания сохраняются,
    // обычные дома не могут оказаться на дорогах, в лесной зоне или внутри друг друга.
    (function validateGeneratedBuildings(){
      var protectedBuildings=buildings.filter(function(b){return b.isPlayerHome||b.isFacility||b.isMissionWarehouse||b.isAbandonedMissionSite;});
      var regularBuildings=buildings.filter(function(b){return !(b.isPlayerHome||b.isFacility||b.isMissionWarehouse||b.isAbandonedMissionSite);});
      var accepted=protectedBuildings.slice();
      regularBuildings.sort(function(a,b){return (a.y+a.h/2)-(b.y+b.h/2);});
      for(var vi=0;vi<regularBuildings.length;vi++){
        var candidate=regularBuildings[vi],cx=candidate.x+candidate.w/2,cy=candidate.y+candidate.h/2;
        if(!isCoopMode&&candidate.x+candidate.w>8200&&candidate.y<2350)continue;
        var onMajorRoad=TRAFFIC_ROADS.some(function(v){
          return (candidate.x<v+160&&candidate.x+candidate.w>v-160)||
                 (candidate.y<v+160&&candidate.y+candidate.h>v-160);
        });
        var onMinorRoad=TRAFFIC_ROADS.some(function(v){
          return [v+720,v+1460].some(function(r){
            return (candidate.x<r+82&&candidate.x+candidate.w>r-82)||
                   (candidate.y<r+82&&candidate.y+candidate.h>r-82);
          });
        });
        if(onMajorRoad||onMinorRoad||overlapsCountyRoad(candidate.x,candidate.y,candidate.w,candidate.h)||isInLake(cx,cy,Math.max(candidate.w,candidate.h)*0.75))continue;
        var overlaps=false;
        for(var vi2=0;vi2<accepted.length;vi2++){
          var other=accepted[vi2];
          if(candidate.x<other.x+other.w+42&&candidate.x+candidate.w+42>other.x&&
             candidate.y<other.y+other.h+42&&candidate.y+candidate.h+42>other.y){overlaps=true;break;}
        }
        if(!overlaps)accepted.push(candidate);
      }
      buildings=accepted;
      // Небольшое безопасное заполнение пустых кварталов: сохраняем просветы дорог, лес и коллизии.
      if(!isCoopMode&&buildings.length<460){
        var cityFillTries=0;
        while(buildings.length<460&&cityFillTries<12000){
          cityFillTries++;
          var fillW=120+rand()*55,fillH=110+rand()*50;
          var fillX=650+rand()*(WORLD_W-fillW-1300),fillY=650+rand()*(WORLD_H-fillH-1300);
          var fillCX=fillX+fillW/2,fillCY=fillY+fillH/2;
          if(fillX+fillW>8200&&fillY<2350)continue;
          if(overlapsCountyRoad(fillX,fillY,fillW,fillH))continue;
          if(Math.hypot(fillCX-SPAWN_X,fillCY-SPAWN_Y)<420||Math.hypot(fillCX-5270,fillCY-4870)<390||
             Math.hypot(fillCX-2400,fillCY-2260)<330||Math.hypot(fillCX-9000,fillCY-8960)<360||
             Math.hypot(fillCX-6990,fillCY-2615)<360||Math.hypot(fillCX-WORLD_W/2,fillCY-WORLD_H/2)<250||
             isInLake(fillCX,fillCY,Math.max(fillW,fillH)*0.75))continue;
          if(TRAFFIC_ROADS.some(function(v){return fillX<v+160&&fillX+fillW>v-160||fillY<v+160&&fillY+fillH>v-160||
             [v+720,v+1460].some(function(r){return fillX<r+82&&fillX+fillW>r-82||fillY<r+82&&fillY+fillH>r-82;});}))continue;
          if(shops.some(function(sh){return Math.hypot(fillCX-sh.x,fillCY-sh.y)<310;}))continue;
          var fillOverlap=false;
          for(var fi=0;fi<buildings.length;fi++){var fb=buildings[fi];if(fillX<fb.x+fb.w+42&&fillX+fillW+42>fb.x&&fillY<fb.y+fb.h+42&&fillY+fillH+42>fb.y){fillOverlap=true;break;}}
          if(fillOverlap)continue;
          var fillType=['house','duplex','store','apartment','office'][Math.floor(rand()*5)];
          buildings.push({x:fillX,y:fillY,w:fillW,h:fillH,color:'#8c8f76',roof:'#55584b',searchedUntil:0,buildingType:fillType,
            floorCount:fillType==='apartment'?2+Math.floor(rand()*2):1+Math.floor(rand()*2),interiorStyle:Math.floor(rand()*10),
            interiorSeed:Math.floor(rand()*9999),searchSpots:[{x:fillX+fillW*.2,y:fillY+fillH*.24,kind:'шкаф',searched:false},
            {x:fillX+fillW*.76,y:fillY+fillH*.68,kind:'тумбочка',searched:false}]});
        }
      }
    })();
    grasses = [];
    for (var i = 0; i < nGrasses; i++) {
      var gx = rand()*WORLD_W, gy = rand()*WORLD_H;
      if (!inAnyBuilding(gx, gy, 10) && !isInLake(gx,gy,5) && !TRAFFIC_ROADS.some(function(v){return Math.abs(gx-v)<105||Math.abs(gy-v)<105;})) grasses.push({ x:gx, y:gy, s:4+rand()*5 });
    }
    flowers = [];
    var fc = ['#ff6b9d','#ffd93d','#c56cf0','#ff8b3d','#ffffff'];
    for (var i = 0; i < nFlowers; i++) {
      var fx = rand()*WORLD_W, fy = rand()*WORLD_H;
      if (!inAnyBuilding(fx, fy, 10) && !isInLake(fx,fy,5) && !TRAFFIC_ROADS.some(function(v){return Math.abs(fx-v)<105||Math.abs(fy-v)<105;})) flowers.push({ x:fx, y:fy, color:fc[Math.floor(rand()*fc.length)] });
    }
    rocks = [];
    for (var i = 0; i < nRocks; i++) {
      var rx = rand()*WORLD_W, ry = rand()*WORLD_H;
      if (!inAnyBuilding(rx, ry, 25) && !isInLake(rx,ry,18) && Math.hypot(rx-WORLD_W/2, ry-WORLD_H/2) > 100)
        rocks.push({ x:rx, y:ry, r:8+rand()*14 });
    }
    trees = [];
    for (var i = 0; i < nTrees; i++) {
      var tx, ty, tr = 0;
      do {
        if(i<Math.floor(nTrees*.72)){tx=8250+rand()*1550;ty=250+rand()*1700;}
        else {tx=rand()*WORLD_W;ty=rand()*WORLD_H;}
        tr++;
      } while (tr < 35 && (inAnyBuilding(tx, ty, 55) || isInLake(tx,ty,45) || TRAFFIC_ROADS.some(function(v){return Math.abs(tx-v)<125||Math.abs(ty-v)<125;}) || (tx>650&&tx<8350&&ty>650&&ty<9350) || (tx>7950&&tx<14000&&ty<2500&&i>=Math.floor(nTrees*.72))));
      if (!inAnyBuilding(tx, ty, 40)) trees.push({ x:tx, y:ty, r:22+rand()*16 });
    }
    // Отдельный густой массив Старого леса в северо-восточной части одиночной карты.
    if(!isCoopMode){
      // Лес не должен перекрывать существующие главные улицы и квартальные проезды.
      var forestTreeCount=0,forestTreeTries=0;
      while(forestTreeCount<190&&forestTreeTries<190*24){forestTreeTries++;var ftx=8350+rand()*5550,fty=90+rand()*2160;
        if(!inAnyBuilding(ftx,fty,38)&&!isInLake(ftx,fty,35)&&!nearForestRoad(ftx,fty,118)){trees.push({x:ftx,y:fty,r:27+rand()*19,forest:true});forestTreeCount++;}
      }
    }
    // КУСТЫ - КРУПНЕЕ И КУЧНЕЕ
    bushes = [];
    for (var i = 0; i < nBushes; i++) {
      var bx2, by2, br = 0;
      do { bx2 = rand()*WORLD_W; by2 = rand()*WORLD_H; br++; }
      while (br < 25 && (inAnyBuilding(bx2, by2, 60) || isInLake(bx2,by2,55) || Math.hypot(bx2-WORLD_W/2, by2-WORLD_H/2) < 120));
      if (!inAnyBuilding(bx2, by2, 50) && !TRAFFIC_ROADS.some(function(v){return Math.abs(bx2-v)<115||Math.abs(by2-v)<115;})) bushes.push({ x:bx2, y:by2, r:24+rand()*15 });
    }
    if(!isCoopMode){var forestBushCount=0,forestBushTries=0;while(forestBushCount<22&&forestBushTries<22*24){forestBushTries++;var fbx=8350+rand()*5550,fby=90+rand()*2160;if(!inAnyBuilding(fbx,fby,34)&&!isInLake(fbx,fby,30)&&!nearForestRoad(fbx,fby,105)){bushes.push({x:fbx,y:fby,r:22+rand()*24,forest:true});forestBushCount++;}}}
    // КЛАСТЕРЫ КУСТОВ (12 групп по 4-7 кустов)
    for (var c = 0; c < 5; c++) {
      var ccx, ccy, ctr = 0;
      do { ccx = rand()*WORLD_W; ccy = rand()*WORLD_H; ctr++; }
      while (ctr < 30 && (inAnyBuilding(ccx, ccy, 150) || Math.hypot(ccx-WORLD_W/2, ccy-WORLD_H/2) < 200));
      if (inAnyBuilding(ccx, ccy, 100)) continue;
      var clusterN = 4 + Math.floor(rand() * 4);
      for (var k = 0; k < clusterN; k++) {
        var cbx = ccx + (rand()-0.5) * 180;
        var cby = ccy + (rand()-0.5) * 180;
        if (!inAnyBuilding(cbx, cby, 50) && !TRAFFIC_ROADS.some(function(v){return Math.abs(cbx-v)<145||Math.abs(cby-v)<145;})) {
          bushes.push({ x:cbx, y:cby, r:24+rand()*15 });
        }
      }
    }
    for(var sli=0;sli<lakes.length;sli++){var shoreLake=lakes[sli],shoreCount=13+Math.floor(rand()*8);for(var shi=0;shi<shoreCount;shi++){var sa=rand()*Math.PI*2,sf=1.07+rand()*.18;var sbx=shoreLake.x+Math.cos(sa)*shoreLake.rx*sf,sby=shoreLake.y+Math.sin(sa)*shoreLake.ry*sf;if(!inAnyBuilding(sbx,sby,38)&&!isInLake(sbx,sby,8))bushes.push({x:sbx,y:sby,r:25+rand()*16,shore:true});}}
    chests = [];
    for (var i = 0; i < nChests; i++) {
      var cx, cy, cr = 0;
      do { cx = rand()*WORLD_W; cy = rand()*WORLD_H; cr++; }
      while (cr < 30 && (inAnyBuilding(cx, cy, 40) || Math.hypot(cx-WORLD_W/2, cy-WORLD_H/2) < 300));
      if (!inAnyBuilding(cx, cy, 30) && !isInLake(cx,cy,30)) chests.push({ x:cx, y:cy, r:15, opened:false, rare:rand()<0.22, respawnAt:0 });
    }
    enemies = [];
    for (var i = 0; i < nEnemies; i++) {
      var ex, ey, er = 0, enemyZone=Math.floor(rand()*3);
      do { if(enemyZone===0){ex=650+rand()*3300;ey=2700+rand()*3000;}else if(enemyZone===1){ex=4650+rand()*3300;ey=2700+rand()*3300;}else{ex=8750+rand()*3600;ey=2800+rand()*3000;} er++; }
      while (er < 80 && (inAnyBuilding(ex, ey, 75) || (ex>7950&&ey<2350) || isInCampaignHomeSafeZone(ex,ey) || Math.hypot(ex-SPAWN_X, ey-SPAWN_Y) < SPAWN_SAFE_RADIUS + 120 || Math.hypot(ex-player.x,ey-player.y)<1200));
      if (er < 80 && !inAnyBuilding(ex, ey, 75) && !(ex>7950&&ey<2350) && !isInSpawnSafeZone(ex,ey,120) && !isInCampaignHomeSafeZone(ex,ey) && Math.hypot(ex-player.x,ey-player.y)>=1200) {
        var hasWeapon = rand() < 0.28;
        var hasPistol = rand() < 0.22;
        var hp = hasWeapon ? 80 : 55;
        var nick = nickPool.length > 0 ? nickPool.pop() : ('Враг' + (i+1));
        enemies.push({
          x:ex, y:ey, r:15, speed: hasWeapon ? 95 : 75,
          hp: hp, maxHp: hp, damage: hasWeapon ? 14 : 9,
          hasWeapon: hasWeapon, hasPistol: hasPistol, gangId:ex<WORLD_W/3?'red':ex<WORLD_W*2/3?'blue':'yellow', shootCooldown: 0.8 + rand()*1.8, nickname: nick, isBoss: false,
          state:'idle', attackCooldown:0,
          lastSeenX:ex, lastSeenY:ey,
          respawnAt:0, bobPhase: rand()*6
        });
      }
    }
    medkits = []; armors = [];
    for (var i = 0; i < nMedkits; i++) {
      var mx, my, mr = 0;
      do { mx = rand()*WORLD_W; my = rand()*WORLD_H; mr++; }
      while (mr < 30 && (inAnyBuilding(mx, my, 30) || Math.hypot(mx-WORLD_W/2, my-WORLD_H/2) < 250 || Math.hypot(mx-7620,my-2580)<150 || Math.hypot(mx-5410,my-4820)<145));
      if (!inAnyBuilding(mx, my, 22) && !isInLake(mx,my,22)) medkits.push({ x:mx, y:my, active:true, respawnAt:0 });
    }
    var nArmors=18+Math.floor(rand()*9);for(var ai=0;ai<nArmors;ai++){var ax,ay,ar=0;do{ax=rand()*WORLD_W;ay=rand()*WORLD_H;ar++;}while(ar<30&&(inAnyBuilding(ax,ay,28)||Math.hypot(ax-WORLD_W/2,ay-WORLD_H/2)<260));if(!inAnyBuilding(ax,ay,22)&&!isInLake(ax,ay,22))armors.push({x:ax,y:ay,active:true,respawnAt:0});}
    // У каждого сундука гарантированно 1-2 охранника
    for (var ci = 0; ci < chests.length; ci++) {
      var guards = 1 + Math.floor(rand()*2);
      for (var gi = 0; gi < guards; gi++) {
        var ga=0,gd=90,gx=chests[ci].x,gy=chests[ci].y,guardTry=0;
        do{ga=rand()*Math.PI*2;gd=75+rand()*65;gx=chests[ci].x+Math.cos(ga)*gd;gy=chests[ci].y+Math.sin(ga)*gd;guardTry++;}while(guardTry<60&&(inAnyBuilding(gx,gy,75)||isInSpawnSafeZone(gx,gy,120)||isInCampaignHomeSafeZone(gx,gy)||Math.hypot(gx-player.x,gy-player.y)<1200));
        if(guardTry>=60||inAnyBuilding(gx,gy,75)||isInSpawnSafeZone(gx,gy,120)||isInCampaignHomeSafeZone(gx,gy)||(Math.hypot(gx-player.x,gy-player.y)<1200)||(gx>7950&&gy<2350))continue;
        var gn = nickPool.length ? nickPool.pop() : ('Охранник ' + (ci+1) + '-' + (gi+1));
        var gp = rand() < 0.25, gw = rand() < 0.45, ghp = gp ? 90 : 65;
        enemies.push({x:gx,y:gy,r:15,speed:gp?112:88,hp:ghp,maxHp:ghp,damage:gp?12:9,
          hasWeapon:gw,hasPistol:gp,gangId:gx<WORLD_W/3?'red':gx<WORLD_W*2/3?'blue':'yellow',shootCooldown:1+rand()*1.5,nickname:gn,isBoss:false,
          state:'idle',attackCooldown:0,lastSeenX:gx,lastSeenY:gy,respawnAt:0,bobPhase:rand()*6,guardChest:ci});
      }
    }
    // Мелкая городская среда: мусор, коробки, банки и обломки у тротуаров.
    cityLitter=[];
    var litterKinds=['can','paper','bag','box','bottle','debris'];
    var litterTarget=isCoopMode?220:1000;
    for(var cli=0;cli<litterTarget;cli++){
      var lx=0,ly=0,lt=0;
      do{
        lx=rand()*WORLD_W;ly=rand()*WORLD_H;lt++;
        if(!isCoopMode&&lx>8000&&ly<2500)continue;
        var nearRoad=TRAFFIC_ROADS.some(function(v){return Math.abs(lx-v)<145||Math.abs(ly-v)<145;});
        var nearBuilding=buildings.some(function(b){return lx>b.x-65&&lx<b.x+b.w+65&&ly>b.y-65&&ly<b.y+b.h+65;});
        if(nearRoad||nearBuilding)break;
      }while(lt<35);
      if(lt<35&&!inAnyBuilding(lx,ly,8)&&!isInLake(lx,ly,8))cityLitter.push({x:lx,y:ly,type:litterKinds[Math.floor(rand()*litterKinds.length)],rot:rand()*Math.PI*2,scale:1.05+rand()*.85,seed:rand()});
    }
    // Уличная мебель и городские мелочи размещаются вдоль дорог, но вне зданий.
    cityStreetProps=[];var propKinds=isCoopMode?['lamp','bench','bin','hydrant','sign','dumpster','mailbox','phone','vending','busstop','planter','bollard','parking']:['lamp','bench','bin','hydrant','sign','dumpster','mailbox','phone','vending','busstop','planter','bollard','parking','trafficlight','streetSign','newsbox','parkingMeter','atm','barrier'];
    for(var spi=0;spi<(isCoopMode?250:1500);spi++){var horizontalProp=rand()<.5,road=TRAFFIC_ROADS[Math.floor(rand()*TRAFFIC_ROADS.length)],side=rand()<.5?-1:1,px=horizontalProp?rand()*WORLD_W:road+side*(105+rand()*65),py=horizontalProp?road+side*(105+rand()*65):rand()*WORLD_H;if((isCoopMode||px<=8000||py>=2500)&&!inAnyBuilding(px,py,42)&&!isInLake(px,py,35))cityStreetProps.push({x:px,y:py,type:propKinds[Math.floor(rand()*propKinds.length)],rot:horizontalProp?0:Math.PI/2});}
    // Припаркованные автомобили на обочинах — декоративные, не заменяют транспорт игрока.
    cityParkedCars=[];for(var pci=0;pci<(isCoopMode?58:250);pci++){var ph=rand()<.5,pr=TRAFFIC_ROADS[Math.floor(rand()*TRAFFIC_ROADS.length)],ps=rand()<.5?-1:1,pcx=ph?rand()*WORLD_W:pr+ps*(65+rand()*25),pcy=ph?pr+ps*(65+rand()*25):rand()*WORLD_H;if((isCoopMode||pcx<=8000||pcy>=2500)&&!inAnyBuilding(pcx,pcy,52)&&!isInLake(pcx,pcy,40)){var parkedRoll=rand(),parkedType=parkedRoll<.12?'bike':parkedRoll<.25?'bicycle':'car',parkedModel=pickCarModel(rand);cityParkedCars.push({x:pcx,y:pcy,dir:ph?0:Math.PI/2,type:parkedType,modelId:parkedModel,color:CAR_MODELS[parkedModel][3]});}}
    // Прибрежный район, набережная и парк аттракционов — ориентиры одиночного города.
    if(!isCoopMode){
      cityLandmarks=[{x:11650,y:11910,type:'pier',name:'MARINA PIER'},{x:12080,y:12620,type:'boat',name:'HARBOR BOAT'},{x:12280,y:12980,type:'boat',name:'FISHING BOAT'},{x:11920,y:9250,type:'farm',name:'MILLER FARM'}, {x:2850,y:11650,type:'ferris',name:'BOARDWALK'},{x:3500,y:11620,type:'court',name:'STREET COURT'},{x:4700,y:11600,type:'park',name:'RIVERSIDE PARK'},{x:10700,y:10900,type:'gas',name:'GAS STATION'},{x:8500,y:10900,type:'stadium',name:'CITY STADIUM'},{x:12600,y:9800,type:'carwash',name:'AUTO WASH'},{x:6500,y:11000,type:'market',name:'FLEA MARKET'},{x:2350,y:7600,type:'construction',name:'DOWNTOWN CONSTRUCTION'},{x:7450,y:5700,type:'parking',name:'MULTI-STOREY PARKING'},{x:10600,y:4800,type:'estate',name:'HILLSIDE ESTATES'},{x:13500,y:9000,type:'abandoned',name:'ABANDONED STREET'}];
    }else cityLandmarks=[];
    // Дополнительные городские районы — фиксированные ориентиры, не процедурная генерация.
    if(!isCoopMode){
      cityLandmarks=cityLandmarks.concat([
        {x:3230,y:10560,type:'school',name:'SOUTH HIGH SCHOOL'},
        {x:4680,y:3230,type:'cinema',name:'GRAND CINEMA'},
        {x:5430,y:7630,type:'fire',name:'FIRE STATION 4'},
        {x:11300,y:3230,type:'mall',name:'EASTSIDE MALL'},
        {x:10560,y:7630,type:'industrial',name:'INDUSTRIAL YARD'},
        {x:4680,y:10560,type:'terminal',name:'CITY BUS TERMINAL'},
        {x:12030,y:6900,type:'plaza',name:'DOWNTOWN PLAZA'},
        {x:5430,y:13490,type:'airfield',name:'DESERT AIRSTRIP'},
        {x:13490,y:11300,type:'port',name:'EAST HARBOR'},
        {x:10560,y:9090,type:'apartments',name:'RIVERSIDE TOWERS'}
      ]);
      // Резервируем площадки под постоянные объекты и убираем только декор/обычные дома из их footprint.
      cityLandmarks.forEach(function(lm){var radius=lm.type==='port'?320:lm.type==='airfield'?300:lm.type==='mall'||lm.type==='apartments'?260:lm.type==='industrial'?240:lm.type==='terminal'||lm.type==='plaza'?220:lm.type==='school'?190:lm.type==='cinema'||lm.type==='fire'?175:145;
        buildings=buildings.filter(function(b){if(b.isPlayerHome||b.isFacility||b.isMissionWarehouse||b.isAbandonedMissionSite)return true;return Math.hypot(b.x+b.w/2-lm.x,b.y+b.h/2-lm.y)>radius;});
        trees=trees.filter(function(o){return Math.hypot(o.x-lm.x,o.y-lm.y)>radius;});
        bushes=bushes.filter(function(o){return Math.hypot(o.x-lm.x,o.y-lm.y)>radius;});
        rocks=rocks.filter(function(o){return Math.hypot(o.x-lm.x,o.y-lm.y)>radius;});
        cityLitter=cityLitter.filter(function(o){return Math.hypot(o.x-lm.x,o.y-lm.y)>radius;});
        cityStreetProps=cityStreetProps.filter(function(o){return Math.hypot(o.x-lm.x,o.y-lm.y)>radius;});
      });
      var landmarkCollisionSpecs={school:[-142,-92,284,184],cinema:[-132,-78,264,156],fire:[-126,-82,252,164],mall:[-190,-110,380,220],industrial:[-172,-92,344,184],terminal:[-170,-90,340,180],airfield:[-125,-145,250,65],port:[-195,-120,390,216],apartments:[-190,-115,380,230]};
      cityLandmarks.forEach(function(lm){var spec=landmarkCollisionSpecs[lm.type];if(spec)buildings.push({x:lm.x+spec[0],y:lm.y+spec[1],w:spec[2],h:spec[3],isLandmarkCollision:true,name:lm.name,searchSpots:[]});});
      var landmarkBoxes=buildings.filter(function(b){return !!b.isLandmarkCollision;});
      buildings=buildings.filter(function(b){
        if(b.isLandmarkCollision||b.isPlayerHome||b.isFacility||b.isMissionWarehouse||b.isAbandonedMissionSite)return true;
        return !landmarkBoxes.some(function(box){return b.x<box.x+box.w-1&&b.x+b.w>box.x+1&&b.y<box.y+box.h-1&&b.y+b.h>box.y+1;});
      });
    }
    // Освобождаем трассу, сельскую ветку и площадку фермы от случайных объектов.
     if(!isCoopMode){function clearCountyClutter(o){return !((Math.abs(o.x-13200)<105&&o.y>2450&&o.y<8450)||(o.x>12020&&o.x<13270&&o.y>8320&&o.y<9120)||(o.x>11580&&o.x<12280&&o.y>8950&&o.y<9700)||(o.x>11880&&o.x<12360&&o.y>8980&&o.y<10330)||(Math.abs(o.x-640)<165&&o.y>1550&&o.y<12900)||nearForestRoad(o.x,o.y,118));}trees=trees.filter(clearCountyClutter);bushes=bushes.filter(clearCountyClutter);rocks=rocks.filter(clearCountyClutter);cityLitter=cityLitter.filter(clearCountyClutter);}
     // Транспорт не появляется на земле: только покупка в магазинах.
    vehicles = [];
    playerWalls = [];
    rebuildWorldStream();
  }
  function initGangWorld(){
    gangNPCs=[];gangTerritories=[];if(isCoopMode||WORLD_W<3000||WORLD_H<3000)return;
    var defs=[{id:'red',x:6600,y:6500,w:3300,h:3300},{id:'blue',x:3400,y:2500,w:3000,h:1950},{id:'yellow',x:6500,y:2500,w:3300,h:3000}];
    var saved=null;try{saved=JSON.parse(localStorage.getItem('ahSingleGangTerritories')||'null');}catch(e){}
    defs.forEach(function(d,i){var old=Array.isArray(saved)?saved.find(function(v){return v.id===d.id;}):null;gangTerritories.push({id:d.id,x:d.x,y:d.y,w:d.w,h:d.h,ownerId:old&&GANGS.some(function(g){return g.id===old.ownerId;})?old.ownerId:d.id,capturePoints:0});});
    gangTerritories.forEach(function(t){for(var n=0;n<7;n++){var x=0,y=0,tries=0,valid=false;while(tries++<120){x=t.x+150+Math.random()*(t.w-300);y=t.y+150+Math.random()*(t.h-300);if(!collidesWithBuilding(x,y,25)&&!isInLake(x,y,25)&&!(x>8100&&y<2500)&&!isInCampaignHomeSafeZone(x,y,350)&&Math.hypot(x-player.x,y-player.y)>=1650){valid=true;break;}}if(valid)gangNPCs.push({id:t.id+'-'+n,gangId:t.id,territoryId:t.id,x:x,y:y,homeX:x,homeY:y,r:13,hp:45,dir:Math.random()*Math.PI*2,moving:false,moveTimer:Math.random()*3,shootTimer:Date.now()+Math.random()*1500,respawnAt:0,isLeader:n===0,aggro:false});}});
  }
  function saveGangTerritories(){try{localStorage.setItem('ahSingleGangTerritories',JSON.stringify(gangTerritories.map(function(t){return {id:t.id,ownerId:t.ownerId};})));}catch(e){}}
  // Мирные жители Лас-Вегаса: только одиночный режим, без боевой механики.
  function initCivilianNPCs(){
    civilianNPCs=[];if(isCoopMode)return;
    var outfits=[
      {body:'#c58b62',accent:'#477b91',pants:'#303b4b',hairColor:'#30231d',hairStyle:'short',hat:'none',accessory:'none'},
      {body:'#e0b18a',accent:'#d2b58a',pants:'#4b5360',hairColor:'#4b3024',hairStyle:'long',hat:'none',accessory:'none'},
      {body:'#8f5d43',accent:'#5b7655',pants:'#282d32',hairColor:'#171717',hairStyle:'curly',hat:'cap',accessory:'none'},
      {body:'#d3a27c',accent:'#a84d42',pants:'#3d3945',hairColor:'#5a4737',hairStyle:'bald',hat:'none',accessory:'shades'},
      {body:'#b77e5d',accent:'#d1d2cb',pants:'#344d69',hairColor:'#211c1a',hairStyle:'spiky',hat:'none',accessory:'none'},
      {body:'#edc49e',accent:'#765b91',pants:'#353535',hairColor:'#6b4c32',hairStyle:'ponytail',hat:'none',accessory:'none'},
      {body:'#a96f51',accent:'#343b4d',pants:'#171d27',hairColor:'#171717',hairStyle:'mohawk',hat:'none',accessory:'chain'},
      {body:'#d7aa83',accent:'#9a493d',pants:'#55504a',hairColor:'#7a4b2d',hairStyle:'bob',hat:'beanie',accessory:'scarf'},
      {body:'#754b39',accent:'#d0b35d',pants:'#292d35',hairColor:'#211b18',hairStyle:'curly',hat:'cap',accessory:'headphones'},
      {body:'#e5bd9b',accent:'#3c596b',pants:'#303d50',hairColor:'#9b7145',hairStyle:'fringe',hat:'none',accessory:'glasses'},
      {body:'#b9825c',accent:'#777b83',pants:'#24272c',hairColor:'#25201e',hairStyle:'short',hat:'hood',accessory:'respirator'},
      {body:'#c99573',accent:'#59764b',pants:'#3c3b32',hairColor:'#3c2b22',hairStyle:'long',hat:'panama',accessory:'earring'}
    ];
    var attempts=0;
    while(civilianNPCs.length<88&&attempts<4200){
      attempts++;var crowdAngle=Math.random()*Math.PI*2,crowdRadius=320+Math.random()*1050,x=Math.max(250,Math.min(WORLD_W-250,player.x+Math.cos(crowdAngle)*crowdRadius)),y=Math.max(250,Math.min(WORLD_H-250,player.y+Math.sin(crowdAngle)*crowdRadius));
      if((x>8000&&y<2500)||collidesWithBuilding(x,y,34)||isInLake(x,y,34)||Math.hypot(x-SPAWN_X,y-SPAWN_Y)<380)continue;
      var nearRoad=TRAFFIC_ROADS.some(function(v){return Math.abs(x-v)<180||Math.abs(y-v)<180;});
      if(!nearRoad&&Math.random()<.78)continue;
      var look=outfits[Math.floor(Math.random()*outfits.length)];
      var civilianNames=['Джеймс','Маркус','Тайлер','Дезмонд','Антонио','Джей','Кевин','Майкл','Тревор','Джордан','Леон','Рэй','Крис','Донни','Эдди','Ник','Сэм','Рико','Моника','Эшли','Таша','Ким','София','Лана','Нина','Зои','Майя','Джесс'];var civilianRoles=['местный житель','курьер','механик','студент','таксист','продавец','музыкант','рабочий','бармен','безработный'];var civilianMood=['дружелюбный','подозрительный','разговорчивый','нервный','самоуверенный','уставший'];var civilianId=civilianNPCs.length;var civilianName=civilianNames[Math.floor(Math.random()*civilianNames.length)]+' '+['Брукс','Картер','Рид','Джонсон','Миллер','Уокер','Хилл','Кинг','Паркер','Коллинз'][Math.floor(Math.random()*10)];civilianNPCs.push({id:civilianId,name:civilianName,role:civilianRoles[Math.floor(Math.random()*civilianRoles.length)],mood:civilianMood[Math.floor(Math.random()*civilianMood.length)],x:x,y:y,homeX:x,homeY:y,dir:Math.random()*Math.PI*2,look:look,moving:false,moveTimer:1+Math.random()*4,panic:0,reactTimer:0,behavior:0,behaviorTimer:12+Math.random()*28,stepSeed:Math.random()*6,trust:0,talkCount:0,spokenAt:0,personalSpace:Math.random()<.5?48:64,armed:Math.random()<0.003,hp:75,shootCooldown:1+Math.random()*2,dead:false});
    }
  }
  var civilianTalkButton=null;
  function nearestCivilian(maxDistance){var best=null,bd=maxDistance||105;for(var i=0;i<civilianNPCs.length;i++){var c=civilianNPCs[i];if(!c||c.dead)continue;var d=Math.hypot(c.x-player.x,c.y-player.y);if(d<bd){bd=d;best=c;}}return best;}
  function civilianLine(c,kind){var street=['На этой улице лучше не светиться после темноты.','Слышал, в центре опять какие-то разборки.','Говорят, на востоке открылась новая мастерская.','Трафик сегодня совсем с ума сошёл.','Если ищешь работу — поспрашивай у автомастерской.'];var hello={'дружелюбный':'Здорово, '+(save.nickname||'дружище')+'. Как сам?','подозрительный':'Ты чего-то хотел? Я тебя раньше не видел.','разговорчивый':'О, привет! Я как раз собирался с кем-нибудь поболтать.','нервный':'Э-э... привет. Только без проблем, ладно?','самоуверенный':'Йо. Нормальный район, если знать, с кем общаться.','уставший':'Привет... день сегодня длинный.'};if(kind==='hello')return hello[c.mood]||hello['дружелюбный'];if(kind==='area')return street[(c.id*3+c.talkCount)%street.length];var jobs=['Я работаю где придётся. Сейчас в городе непросто.','Подрабатываю курьером. Главное — не попасть в пробку.','Смены длинные, зато хоть на аренду хватает.','Пока ищу нормальную работу. Может, повезёт.'];return jobs[(c.id+c.talkCount)%jobs.length];}
  function talkToCivilian(c){if(!c||streetEventBusy)return;c.moving=false;c.dir=Math.atan2(player.y-c.y,player.x-c.x);c.talkCount=(c.talkCount||0)+1;c.spokenAt=Date.now();c.trust=Math.min(5,(c.trust||0)+1);var greeting=c.talkCount===1?civilianLine(c,'hello'):(c.mood==='подозрительный'?'Мы уже поговорили. Чего ещё?':'Снова ты, '+(save.nickname||'приятель')+'? '+(c.trust>=3?'Уже почти знакомые.':'Что хотел узнать?'));if(player.hasRifle||inventory.selected===0||inventory.selected===1||playerOpenedFire){greeting='Убери оружие, '+(save.nickname||'дружище')+'. Не хочу неприятностей.';c.panic=Math.max(c.panic,2.5);}var desc=greeting+'\n\n'+c.name+' · '+c.role+' · '+c.mood+'.';var choices=[{label:'Спросить о районе',primary:true,action:function(){showStreetEvent('🗺️ '+c.name,civilianLine(c,'area'),[{label:'Спасибо',primary:true,action:function(){}}]);}},{label:'Спросить о делах',action:function(){showStreetEvent('💬 '+c.name,civilianLine(c,'job'),[{label:'Понятно',primary:true,action:function(){}}]);}}];if(!player.hasRifle&&inventory.selected!==0&&inventory.selected!==1&&!playerOpenedFire){choices.push({label:'Попросить подработку',action:function(){startCivilianFavor(c);}});choices.push({label:'Угостить напитком · $3',action:function(){if(save.coins<3){toast('Не хватает 3 долларов',true);return;}save.coins-=3;c.trust=Math.min(5,(c.trust||0)+1);c.mood='дружелюбный';markDirty();writeSave();updateMenuInfo();toast(c.name+' благодарит за напиток. Теперь он тебе доверяет больше.');}});}choices.push({label:'Попрощаться',action:function(){c.dir=Math.atan2(c.y-player.y,c.x-player.x);c.moveTimer=2;c.moving=true;}});showStreetEvent('🗣️ '+c.name,desc,choices);}

  var cityVenueButton=null;
  var CITY_VENUES=[
    {id:'diner',name:'24/7 DINER',x:3300,y:6500,icon:'🍔'},
    {id:'repair',name:'AUTO REPAIR',x:10500,y:6900,icon:'🔧'},
    {id:'clothes',name:'OUTLET CLOTHING',x:12100,y:2800,icon:'👕'},
    {id:'market',name:'CORNER MARKET',x:2500,y:10800,icon:'🛒'},
    {id:'bar',name:'LAST CALL BAR',x:11200,y:11200,icon:'🍹'},
    {id:'motel',name:'MOTEL SUNSET',x:7200,y:7200,icon:'🛏️'},
    {id:'pawn',name:'PAWN & LOAN',x:9000,y:4700,icon:'💰'},
    {id:'paint',name:'PAY ’N’ SPRAY',x:10300,y:5100,icon:'🎨'},
    {id:'gas',name:'SUNSET GAS',x:10700,y:10900,icon:'⛽'},
    {id:'stadium',name:'CITY STADIUM',x:8500,y:10900,icon:'🏟️'}
  ];
  function startCivilianFavor(c){if(cityFavorJob){showStreetEvent('Подработка уже есть','Сначала выполни текущее поручение: '+cityFavorJob.name+'. Метка уже отмечена на GPS.',[{label:'Понятно',primary:true,action:function(){}}]);return;}var options=CITY_VENUES.filter(function(v){return Math.hypot(v.x-player.x,v.y-player.y)>650;});if(!options.length)options=CITY_VENUES.slice();var target=options[Math.floor(Math.random()*options.length)];var favorDistance=Math.hypot(target.x-player.x,target.y-player.y),favorReward=Math.max(45,Math.min(90,Math.round(35+favorDistance/150)));cityFavorJob={x:target.x,y:target.y,name:target.name,reward:favorReward,giver:c?c.name:'Горожанин'};campaignWaypoint={x:target.x,y:target.y};showStreetEvent('Курьерская подработка',(c?c.name:'Горожанин')+' просит доставить сообщение знакомому у точки '+target.name+'. Доберись до места и получи $'+favorReward+'. Чем дальше маршрут, тем выше оплата. GPS отмечен.',[{label:'Принято',primary:true,action:function(){toast('GPS ведёт к месту встречи');}},{label:'Отказаться',action:function(){cityFavorJob=null;campaignWaypoint=null;toast('Поручение отменено');}}]);}
  function nearestCityVenue(maxDistance){
    if(!campaignActive())return null;
    var best=null,bd=maxDistance||145;
    for(var i=0;i<CITY_VENUES.length;i++){var v=CITY_VENUES[i],d=Math.hypot(v.x-player.x,v.y-player.y);if(d<bd){bd=d;best=v;}}
    return best;
  }
  function venueCharge(cost){
    cost=Number(cost)||0;
    if(save.coins<cost){toast('Не хватает денег',true);return false;}
    save.coins-=cost;markDirty();writeSave();updateMenuInfo();return true;
  }

  var cityInteriorRoot=null;
  var CITY_INTERIORS={diner:{c:'#f0c45a',f:['🍳 Кухня','🍔 Стойка','🪑 Кабинки','🧊 Холодильник'],d:'Неоновая закусочная с красными диванами и кухонной стойкой.'},market:{c:'#d5ca79',f:['🥫 Стеллажи','🧾 Касса','🥤 Холодильник','📦 Склад'],d:'Продуктовый магазин с полками, кассой и холодильниками.'},bar:{c:'#c99a59',f:['🍹 Барная стойка','🎱 Бильярд','🎸 Сцена','🛋️ Диваны'],d:'Полутёмный бар с длинной стойкой, бильярдом и маленькой сценой.'},repair:{c:'#e6a94b',f:['🚘 Подъёмник','🔧 Верстак','🛞 Шины','🧰 Инструменты'],d:'Гараж механика с подъёмником и инструментами.'},clothes:{c:'#e7c7a2',f:['👕 Витрины','🧥 Стойки','🪞 Зеркала','🛍️ Касса'],d:'Магазин одежды с примерочными, зеркалами и стойками.'},motel:{c:'#e4c078',f:['🛏️ Кровать','📺 Телевизор','🪟 Окно','🚿 Ванная'],d:'Номер мотеля с кроватью, телевизором и отдельной ванной.'},pawn:{c:'#e0bd69',f:['💍 Витрина','🔒 Сейф','⚖️ Весы','💰 Касса'],d:'Ломбард с витринами, сейфом и стойкой приёма.'},paint:{c:'#65c8a4',f:['🚗 Покрасочный бокс','🎨 Краскопульт','🧰 Инструменты','🚪 Выездной тоннель'],d:'Закрытый покрасочный бокс. Механики меняют цвет машины и сбивают ориентировку полиции.'},gas:{c:'#e6b85d',f:['⛽ Топливные колонки','🛢️ Масла','🥤 Холодильник','🧾 Касса'],d:'Небольшая круглосуточная заправка у прибрежной трассы.'},stadium:{c:'#8bc4a0',f:['🏟️ Трибуны','🥊 Тренировочная зона','🚿 Раздевалка','🥤 Буфет'],d:'Городской стадион с площадкой для тренировок и отдыха.'}};
  function closeCityInterior(){if(cityInteriorRoot){cityInteriorRoot.remove();cityInteriorRoot=null;}streetEventBusy=false;}
  function openCityInterior(v,choices){closeCityInterior();streetEventBusy=true;var s=CITY_INTERIORS[v.id]||CITY_INTERIORS.market;var root=document.createElement('div');cityInteriorRoot=root;root.style.cssText='position:absolute;inset:0;z-index:1500;display:flex;align-items:center;justify-content:center;padding:12px;background:#05090de8;overflow:auto;color:white;font-family:Arial';var card=document.createElement('div');card.style.cssText='width:min(600px,100%);max-height:96%;overflow:auto;border:2px solid '+s.c+';border-radius:16px;background:linear-gradient(145deg,#292e34,#11151a);padding:14px';var title=document.createElement('h2');title.textContent=v.name+' · ИНТЕРЬЕР';title.style.color=s.c;var room=document.createElement('div');room.style.cssText='padding:14px;border:9px solid #55483d;border-radius:10px;background:repeating-linear-gradient(90deg,#9b8064 0 38px,#806b58 39px 40px);box-shadow:inset 0 0 30px #0009';var sign=document.createElement('div');sign.textContent=v.name;sign.style.cssText='margin:10px auto 18px;padding:15px;text-align:center;background:#20252b;color:'+s.c+';border:2px solid '+s.c+';font-size:18px;font-weight:900';var furn=document.createElement('div');furn.style.cssText='display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px';s.f.forEach(function(t){var f=document.createElement('div');f.textContent=t;f.style.cssText='padding:15px 5px;text-align:center;background:#111820e8;border:1px solid #ffffff55;border-radius:8px;font-weight:bold';furn.appendChild(f);});room.append(sign,furn);var desc=document.createElement('p');desc.textContent=s.d;var menu=document.createElement('div');menu.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px';choices.forEach(function(ch){var b=document.createElement('button');b.textContent=ch.label;b.style.cssText='padding:12px;border:1px solid '+s.c+';border-radius:9px;background:#303740;color:white;font-weight:bold';b.onclick=function(){closeCityInterior();try{ch.action();}catch(e){toast('Не удалось выполнить действие',true);}};menu.appendChild(b);});var close=document.createElement('button');close.textContent='Закрыть';close.style.cssText='margin-top:8px;padding:10px;border:0;border-radius:8px;background:#555;color:white';close.onclick=closeCityInterior;card.append(title,room,desc,menu,close);root.appendChild(card);(gameContainer||document.body).appendChild(root);}

  function interactCityVenue(){
    var v=nearestCityVenue(155);if(!v||streetEventBusy)return false;
    var choices=[];
    function add(label,action,primary){choices.push({label:label,action:action,primary:!!primary});}
    if(v.id==='diner'){
      add('Бургер $8',function(){campaignBuyFood('burger');},true);
      add('Хот-дог $5',function(){campaignBuyFood('hotdog');});
      add('Пицца $12',function(){campaignBuyFood('pizza');});
    }else if(v.id==='market'){
      add('Вода $2',function(){campaignBuyFood('water');},true);
      add('Хот-дог $5',function(){campaignBuyFood('hotdog');});
      add('Аптечка $80',function(){if(player.hp<player.maxHp&&venueCharge(80)){player.hp=Math.min(player.maxHp,player.hp+35);playHeal();}});
    }else if(v.id==='bar'){
      add('Лимонад $4',function(){if(venueCharge(4)){campaignHunger=Math.min(100,campaignHunger+12);player.hp=Math.min(player.maxHp,player.hp+3);writeSave();toast('Лимонад: +12 сытости, +3 HP');}},true);
      add('Закуска $12',function(){if(venueCharge(12)){campaignHunger=Math.min(100,campaignHunger+28);player.hp=Math.min(player.maxHp,player.hp+6);writeSave();playHeal();toast('Закуска: +28 сытости, +6 HP');}});
      add('Поговорить с барменом',function(){showStreetEvent('Бармен','На востоке по ночам неспокойно. У автомастерской часто бывают водители.',[{label:'Понятно',primary:true,action:function(){}}]);});
    }else if(v.id==='repair'){
      if(inventory.mounted)add('Настройка двигателя $35',function(){if(venueCharge(35)){singleCampaignData=singleCampaignData||{version:1,progress:{}};singleCampaignData.vehicleServiceUntil=Date.now()+180000;writeSave();toast('Скорость транспорта +18% на 3 минуты');}},true);
      else add('Механик','Подгони транспорт, чтобы обслужить двигатель.');
    }else if(v.id==='clothes'){
      add('Уличный комплект $25',function(){if(venueCharge(25)){save.character=sanitizeCharacter(save.character);save.character.shirt='#292d32';save.character.pants='#282b30';writeSave();toast('Куплен тёмный комплект');}},true);
      add('Спортивный комплект $25',function(){if(venueCharge(25)){save.character=sanitizeCharacter(save.character);save.character.shirt='#356b9b';save.character.pants='#777d83';writeSave();toast('Куплен спортивный комплект');}});
      add('Яркий комплект $25',function(){if(venueCharge(25)){save.character=sanitizeCharacter(save.character);save.character.shirt='#c66b32';save.character.pants='#315b88';writeSave();toast('Куплен яркий комплект');}});
    }else if(v.id==='motel'){
      add('Номер $45',function(){if(venueCharge(45)){player.hp=player.maxHp;campaignHunger=Math.min(100,campaignHunger+35);writeSave();playHeal();toast('Отдых: здоровье восстановлено, +35 сытости');}},true);
    }else if(v.id==='pawn'){
      add('Продать 5 дерева +$20',function(){if(inventory.wood>=5){inventory.wood-=5;save.coins+=20;writeSave();refreshInventoryUI();updateMenuInfo();toast('Продано 5 дерева: +$20');}else toast('Нужно 5 дерева',true);},true);
      add('Аптечка $90',function(){if(player.hp<player.maxHp&&venueCharge(90)){player.hp=Math.min(player.maxHp,player.hp+40);playHeal();writeSave();}});
    }else if(v.id==='paint'){
      if(wantedLevel>0)add('Перекрасить машину · $100',function(){if(inventory.mounted!=='car'){toast('Нужна именно машина — загони её в покрасочный бокс',true);return;}if(policeUnits.some(function(c){return Math.hypot(c.x-player.x,c.y-player.y)<520;})){toast('Полиция рядом! Сначала оторвись от копов',true);return;}if(!venueCharge(100))return;var paintColors=['#b52f35','#245c9a','#e3c44e','#e8e8e3','#24292e','#3d8b63','#a85b32'];inventory.carPaint=paintColors[Math.floor(Math.random()*paintColors.length)];gangNPCs.forEach(function(g){g.aggro=false;g.shootTimer=Date.now()+3500;});campaignSceneSafeUntil=Math.max(campaignSceneSafeUntil,Date.now()+8000);wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;wantedHighPursuit=false;policeUnits.length=0;policeSpawnTimer=0;wantedLostSeconds=0;arrestProgress=0;updateArrestCountdownHud(0);writeSave();toast('🎨 Машина перекрашена в новый цвет · полиция потеряла след');},true);
      else add('Покраска $100',function(){toast('Сейчас у тебя нет розыска — перекрашивать незачем.');});
    }else if(v.id==='gas'){
      if(inventory.mounted)add('Обслужить двигатель $25',function(){if(venueCharge(25)){singleCampaignData=singleCampaignData||{version:1,progress:{}};singleCampaignData.vehicleServiceUntil=Date.now()+240000;writeSave();toast('⛽ Двигатель обслужен: скорость транспорта +18% на 4 минуты');}},true);
      else add('Обслуживание транспорта',function(){toast('Подгони свой транспорт к заправке, чтобы обслужить двигатель.');},true);
      add('Вода $2',function(){campaignBuyFood('water');});
    }else if(v.id==='stadium'){
      add('Тренировка $30',function(){if(venueCharge(30)){player.armor=Math.min(100,(Number(player.armor)||0)+25);player.hp=Math.min(player.maxHp,player.hp+15);playHeal();toast('Тренировка завершена: +25 брони и +15 здоровья');}},true);
      add('Отдохнуть $8',function(){if(venueCharge(8)){campaignHunger=Math.min(100,campaignHunger+15);writeSave();toast('Отдых на стадионе: +15 сытости');}});
    }
    add('Закрыть',function(){});
    openCityInterior(v,choices);return true;
  }
  function updateCityVenueButton(){
    if(isCoopMode||!campaignActive()||currentScreen!=='game'){if(cityVenueButton)cityVenueButton.style.display='none';return;}
    var v=nearestCityVenue(145);
    if(!cityVenueButton){
      cityVenueButton=document.createElement('button');cityVenueButton.type='button';cityVenueButton.id='cityVenueButton';
      cityVenueButton.style.cssText='display:none;position:absolute;right:14px;bottom:270px;z-index:49;padding:12px 15px;border:2px solid #e8d09a;border-radius:13px;background:linear-gradient(145deg,#e8c56d,#a9782e);color:#17130b;font-weight:900;font-size:13px;box-shadow:0 4px 14px #0009;touch-action:manipulation';
      cityVenueButton.addEventListener('pointerdown',function(e){e.preventDefault();interactCityVenue();});
      (gameContainer||document.body).appendChild(cityVenueButton);
    }
    cityVenueButton.style.display=v&&!streetEventBusy?'block':'none';if(v)cityVenueButton.textContent=v.icon+' '+v.name;
  }
  var cityFavorJob=null,cityLifeClock=42,cityLifeActors=[],cityVendors=[{x:2860,y:3820,name:'Хот-доги у Мэри',food:'hotdog'},{x:6280,y:8160,name:'Кофейная тележка',food:'water'},{x:8420,y:2860,name:'Уличная еда',food:'burger'},{x:4260,y:6180,name:'Тако-ван',food:'pizza'},{x:2200,y:6500,name:'TACO TRUCK',food:'pizza'},{x:5200,y:3100,name:'COFFEE STOP',food:'water'},{x:7600,y:8900,name:'HOT DOG CART',food:'hotdog'},{x:9800,y:6200,name:'BURGER VAN',food:'burger'},{x:11400,y:8300,name:'STREET TACOS',food:'pizza'},{x:3200,y:9800,name:'JUICE CART',food:'water'},{x:9200,y:10800,name:'BOARDWALK SNACKS',food:'hotdog'},{x:12700,y:11200,name:'PIER FOOD',food:'burger'}],cityVendorButton=null;
function nearestCityVendor(){var b=null,bd=85;for(var i=0;i<cityVendors.length;i++){var d=Math.hypot(cityVendors[i].x-player.x,cityVendors[i].y-player.y);if(d<bd){bd=d;b=cityVendors[i];}}return b;}
function interactCityVendor(){var v=nearestCityVendor();if(!v||streetEventBusy)return;var cost={water:2,hotdog:5,burger:8,pizza:12}[v.food]||5;showStreetEvent(v.name,'Свежая еда! Что-нибудь возьмёшь?',[{label:'Купить за $'+cost,primary:true,action:function(){campaignBuyFood(v.food);}},{label:'Уйти',action:function(){}}]);}
function updateCityLife(dt){
  if(isCoopMode||!campaignActive())return;updateCampaignCrimeSystems(dt);
  if(cityFavorJob&&Math.hypot(player.x-cityFavorJob.x,player.y-cityFavorJob.y)<115){
    var completed=cityFavorJob;cityFavorJob=null;
    if(campaignWaypoint&&Math.hypot(campaignWaypoint.x-completed.x,campaignWaypoint.y-completed.y)<10)campaignWaypoint=null;
    save.coins+=completed.reward;markDirty();writeSave();updateMenuInfo();
    toast('Поручение выполнено! '+completed.giver+' передаёт тебе '+completed.reward+' долларов');
  }
  if(!cityVendorButton){
    cityVendorButton=document.createElement('button');cityVendorButton.textContent='Уличная еда';
    cityVendorButton.style.cssText='display:none;position:absolute;right:14px;bottom:326px;z-index:47;padding:10px;background:#81562a;color:white;border:2px solid #f1d58a;border-radius:12px';
    cityVendorButton.onclick=interactCityVendor;(gameContainer||document.body).appendChild(cityVendorButton);
  }
  var near=nearestCityVendor();cityVendorButton.style.display=near&&!streetEventBusy?'block':'none';if(near)cityVendorButton.textContent='🌮 '+near.name;
  cityLifeClock-=dt;
  for(var i=cityLifeActors.length-1;i>=0;i--){
    var a=cityLifeActors[i];a.age+=dt;
    if(a.type==='visitor'&&a.age<6){a.x+=(a.tx-a.x)*Math.min(1,dt*.5);a.y+=(a.ty-a.y)*Math.min(1,dt*.5);}
    if(a.type==='taxi'||a.type==='police'){
      var speed=a.type==='taxi'?108:132,remaining=Math.hypot(a.tx-a.x,a.ty-a.y),step=Math.min(remaining,speed*dt);
      if(remaining>1){a.x+=(a.tx-a.x)/remaining*step;a.y+=(a.ty-a.y)/remaining*step;a.dir=Math.atan2(a.ty-a.y,a.tx-a.x);}
      else a.ttl=0;
    }
    if(a.age>a.ttl)cityLifeActors.splice(i,1);
  }
  if(cityLifeClock>0)return;
  cityLifeClock=19+Math.random()*18;
  if(player.x>8000&&player.y<2500){cityLifeActors=[];return;}
  var r=Math.random(),x=Math.max(300,Math.min(WORLD_W-300,player.x+(Math.random()-.5)*850)),y=Math.max(300,Math.min(WORLD_H-300,player.y+(Math.random()-.5)*850)),t='district';
  if(r<.16)t='visitor';else if(r<.31)t='taxi';else if(r<.46)t='police';else if(r<.61)t='argument';else if(r<.76)t='incident';else if(r<.90)t='vendor';
  var a={type:t,x:x,y:y,age:0,ttl:42};
  if(t==='visitor'){var v=CITY_VENUES[Math.floor(Math.random()*CITY_VENUES.length)];a.tx=v.x;a.ty=v.y;a.x=v.x+150;a.y=v.y+100;}
  if(t==='taxi'||t==='police'){
    var vertical=Math.random()<.5,road=nearestRoad(vertical?x:y),lane=Math.random()<.5?-27:27,dir=Math.random()<.5?-1:1;
    a.axis=vertical?'v':'h';a.dir=vertical?(dir>0?Math.PI/2:-Math.PI/2):(dir>0?0:Math.PI);
    if(vertical){a.x=road+lane;a.y=Math.max(180,Math.min(WORLD_H-180,y-dir*390));a.tx=a.x;a.ty=Math.max(180,Math.min(WORLD_H-180,a.y+dir*820));}
    else{a.y=road+lane;a.x=Math.max(180,Math.min(WORLD_W-180,x-dir*390));a.tx=Math.max(180,Math.min(WORLD_W-180,a.x+dir*820));a.ty=a.y;}
    a.modelId=t==='police'?2:pickCarModel();a.ttl=18;
  }
  if(cityLifeActors.length>=7)cityLifeActors.shift();
  cityLifeActors.push(a);
  var m={visitor:'Посетитель направляется в заведение',taxi:'Такси проезжает по району',police:'Полицейский патруль проезжает улицу',argument:'Двое горожан спорят на тротуаре',incident:'Небольшая авария замедлила движение',vendor:'На тротуаре появился уличный торговец',district:'В районе проходит небольшое событие'};
  toast(m[t]);
  if(t==='incident'){
    for(var q=0;q<trafficCars.length;q++){if(Math.hypot(trafficCars[q].x-x,trafficCars[q].y-y)<135){trafficCars[q].crashTimer=5;trafficCars[q].speed=0;}}
  }
  if(t==='police'){
    var g=gangNPCs.find(function(n){return n&&Math.hypot(n.x-a.x,n.y-a.y)<170;});
    if(g){g.panic=5;g.state='flee';}
  }
}
function drawCityLife(){
  if(isCoopMode)return;
  for(var i=0;i<cityVendors.length;i++){
    var v=cityVendors[i];if(!inView(v.x,v.y,40))continue;
    ctx.save();ctx.translate(v.x,v.y);ctx.fillStyle='#563a25';ctx.fillRect(-18,-10,36,22);ctx.fillStyle='#d9a64d';ctx.fillRect(-22,-17,44,8);ctx.fillStyle='white';ctx.font='bold 8px Arial';ctx.textAlign='center';ctx.fillText('FOOD',0,-20);ctx.restore();
  }
  for(var j=0;j<cityLifeActors.length;j++){
    var a=cityLifeActors[j];if(!inView(a.x,a.y,55))continue;
    if(a.type==='taxi'||a.type==='police'){
      drawDirectionalVehicle(a.x,a.y,a.dir||0,'car',a.modelId||2);
      ctx.save();
      if(a.type==='taxi'){
        ctx.fillStyle='#f2d34f';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.strokeStyle='#17120a';ctx.lineWidth=3;ctx.strokeText('TAXI',a.x,a.y-25);ctx.fillText('TAXI',a.x,a.y-25);
      }else{
        ctx.fillStyle=Math.floor(Date.now()/170)%2?'#e83e45':'#3e8be8';ctx.fillRect(a.x-5,a.y-17,10,4);
        ctx.fillStyle='#fff';ctx.font='bold 9px Arial';ctx.textAlign='center';ctx.fillText('POLICE',a.x,a.y-25);
      }
      ctx.restore();continue;
    }
    ctx.save();ctx.font='bold 22px Arial';ctx.textAlign='center';
    var em={visitor:'🚶',argument:'🗯️',incident:'🚧',vendor:'🛒',district:'🎉'};
    ctx.fillText(em[a.type]||'•',a.x,a.y);ctx.restore();
  }
}

function updateCivilianTalkButton(){
    if(isCoopMode||currentScreen!=='game'||player.hp<=0){
      if(civilianTalkButton)civilianTalkButton.style.display='none';
      return;
    }
    var c=nearestCivilian(105);
    if(!civilianTalkButton){
      civilianTalkButton=document.createElement('button');
      civilianTalkButton.type='button';
      civilianTalkButton.id='civilianTalkButton';
      civilianTalkButton.setAttribute('aria-label','Поговорить с прохожим');
      civilianTalkButton.style.cssText='display:none;position:absolute;right:14px;bottom:270px;z-index:49;padding:12px 15px;border:2px solid #d5e8dc;border-radius:13px;background:linear-gradient(145deg,#d9eee1,#729b80);color:#102017;font-weight:900;font-size:13px;box-shadow:0 4px 14px #0009;touch-action:manipulation';
      civilianTalkButton.addEventListener('pointerdown',function(e){
        e.preventDefault();e.stopPropagation();
        var nearby=nearestCivilian(115);
        if(nearby)talkToCivilian(nearby);
      });
      (gameContainer||document.body).appendChild(civilianTalkButton);
    }
    var venueVisible=!!(cityVenueButton&&cityVenueButton.style.display!=='none');
    var vendorVisible=!!(cityVendorButton&&cityVendorButton.style.display!=='none');
    civilianTalkButton.style.bottom=vendorVisible?'386px':(venueVisible?'330px':'270px');
    civilianTalkButton.style.display=c&&!streetEventBusy?'block':'none';
    if(c)civilianTalkButton.textContent='💬 ПОГОВОРИТЬ · '+String(c.name||'Житель').slice(0,16);
  }
  var civilianAiAccumulator=0,civilianStreamCursor=0,civilianWitnessToastAt=0;
  function updateCivilianNPCs(dt){
    if(isCoopMode||!civilianNPCs.length)return;
    if(player.x>8000&&player.y<2500)return;civilianAiAccumulator+=dt;if(civilianAiAccumulator<0.08)return;dt=civilianAiAccumulator;civilianAiAccumulator=0;civilianStreamTimer-=dt;if(civilianStreamTimer<=0){civilianStreamTimer=1.25;for(var streamStep=0;streamStep<Math.min(4,civilianNPCs.length);streamStep++){var streamI=(civilianStreamCursor+streamStep)%civilianNPCs.length;var streamC=civilianNPCs[streamI];if(Math.hypot(streamC.x-player.x,streamC.y-player.y)<2350)continue;var placed=false;for(var streamTry=0;streamTry<36&&!placed;streamTry++){var streamA=Math.random()*Math.PI*2,streamR=520+Math.random()*1450,streamX=Math.max(220,Math.min(WORLD_W-220,player.x+Math.cos(streamA)*streamR)),streamY=Math.max(220,Math.min(WORLD_H-220,player.y+Math.sin(streamA)*streamR));if((streamX>8000&&streamY<2500)||collidesWithBuilding(streamX,streamY,32)||isInLake(streamX,streamY,32))continue;var crowded=false;for(var streamJ=0;streamJ<civilianNPCs.length;streamJ++){var streamOther=civilianNPCs[streamJ];if(streamOther!==streamC&&!streamOther.dead&&Math.hypot(streamOther.x-streamX,streamOther.y-streamY)<58){crowded=true;break;}}if(crowded)continue;streamC.x=streamC.homeX=streamX;streamC.y=streamC.homeY=streamY;streamC.dead=false;streamC.hp=75;streamC.panic=0;streamC.crossing=null;streamC.behavior=0;streamC.moveTimer=1+Math.random()*4;streamC.behaviorTimer=8+Math.random()*20;streamC.moving=false;placed=true;}}civilianStreamCursor=(civilianStreamCursor+Math.min(4,civilianNPCs.length))%civilianNPCs.length;}
    var threat=player.hp>0&&(playerOpenedFire||player.meleeAnim>0);
    for(var i=0;i<civilianNPCs.length;i++){
      var c=civilianNPCs[i];if(c.dead)continue;c.reportCooldown=Math.max(0,(c.reportCooldown||0)-dt);var dx=player.x-c.x,dy=player.y-c.y,d=Math.hypot(dx,dy);
      if(c.armed){var targetX=null,targetY=null,targetDist=Infinity,targetIsPlayer=false;if(player.hp>0&&!inventory.mounted&&!isInSpawnSafeZone(player.x,player.y)&&d<440){targetX=player.x;targetY=player.y;targetDist=d;targetIsPlayer=true;}else{for(var aci=0;aci<civilianNPCs.length;aci++){var otherCivilian=civilianNPCs[aci];if(otherCivilian===c||otherCivilian.dead)continue;var acd=Math.hypot(otherCivilian.x-c.x,otherCivilian.y-c.y);if(acd<360&&acd<targetDist){targetDist=acd;targetX=otherCivilian.x;targetY=otherCivilian.y;targetIsPlayer=false;}}}if(targetX!==null){c.moving=false;c.dir=Math.atan2(targetY-c.y,targetX-c.x);c.shootCooldown-=dt;if(c.shootCooldown<=0){var cang=c.dir;enemyBullets.push({x:c.x,y:c.y,dx:Math.cos(cang),dy:Math.sin(cang),speed:300,life:1.55,r:4,damage:8,civilianHostile:true,sourceCivilianId:c.id});c.shootCooldown=1.65+Math.random()*1.25;}}}
      var nearCrash=false,nearCarX=c.x,nearCarY=c.y;for(var tni=0;tni<trafficCars.length;tni++){var tcar=trafficCars[tni],carDist=Math.hypot(tcar.x-c.x,tcar.y-c.y);if((tcar.crashTimer>0&&carDist<115)||(carDist<48&&tcar.speed>80)){nearCrash=true;nearCarX=tcar.x;nearCarY=tcar.y;break;}}
      if(d<155&&threat){c.panic=Math.max(c.panic,4.5);c.dir=Math.atan2(-dy,-dx);}if(d<270&&((Date.now()<wantedViolenceUntil)||(player.meleeAnim>0&&d<105))&&c.reportCooldown<=0&&hasWantedLineOfSight(c.x,c.y,player.x,player.y)){c.reportCooldown=45;if(campaignActive()&&campaignCriminalProfile)campaignCriminalProfile.witnesses++;if(wantedLevel===0)raiseWanted(1,false);else{wantedHeat=Date.now();wantedLastSeenX=player.x;wantedLastSeenY=player.y;wantedLostSeconds=0;}if(Date.now()>civilianWitnessToastAt){civilianWitnessToastAt=Date.now()+6500;toast('📞 Очевидец сообщил полиции о преступлении',true);}}
      if(nearCrash){c.panic=Math.max(c.panic,2.2);c.dir=Math.atan2(c.y-nearCarY,c.x-nearCarX);}
      if(c.panic>0){
        c.panic=Math.max(0,c.panic-dt);c.moving=true;
        var fleeX=c.x+Math.cos(c.dir)*105*dt,fleeY=c.y+Math.sin(c.dir)*105*dt;
        if(!collidesWithBuilding(fleeX,c.y,10))c.x=fleeX;
        if(!collidesWithBuilding(c.x,fleeY,10))c.y=fleeY;
        if(c.panic<=0){c.moveTimer=1+Math.random()*3;}
        continue;
      }
      if(!c.crossing&&Math.random()<dt*.018){var nearestRoad=TRAFFIC_ROADS.reduce(function(a,v){return Math.abs(v-c.x)<Math.abs(a-c.x)?v:a;},TRAFFIC_ROADS[0]),nearestRoadY=TRAFFIC_ROADS.reduce(function(a,v){return Math.abs(v-c.y)<Math.abs(a-c.y)?v:a;},TRAFFIC_ROADS[0]),dxRoad=Math.abs(nearestRoad-c.x),dyRoad=Math.abs(nearestRoadY-c.y);if(dxRoad<dyRoad&&dxRoad<175&&dyRoad<130){c.crossing={axis:'v',target:nearestRoad+(c.x<nearestRoad?145:-145),roadX:nearestRoad,roadY:nearestRoadY};c.moving=false;}else if(dyRoad<=dxRoad&&dyRoad<175&&dxRoad<130){c.crossing={axis:'h',target:nearestRoadY+(c.y<nearestRoadY?145:-145),roadX:nearestRoad,roadY:nearestRoadY};c.moving=false;}}
      if(c.crossing){var cross=c.crossing,walk=trafficSignalPhase(cross.roadX,cross.roadY)!==(cross.axis==='v'?'vertical':'horizontal');if(walk){var delta=cross.target-(cross.axis==='v'?c.x:c.y),step=Math.sign(delta)*42*dt;if(Math.abs(delta)<=Math.abs(step)){if(cross.axis==='v')c.x=cross.target;else c.y=cross.target;c.crossing=null;c.moveTimer=2;}else if(cross.axis==='v')c.x+=step;else c.y+=step;c.moving=true;c.dir=cross.axis==='v'?(step>0?0:Math.PI):(step>0?Math.PI/2:-Math.PI/2);}else c.moving=false;if(c.crossing)continue;}
      c.behaviorTimer-=dt;
      if(c.behaviorTimer<=0){c.behavior=Math.random()<.10?2:Math.random()<.09?3:Math.random()<.18?1:0;c.behaviorTimer=10+Math.random()*32;if(c.behavior===1)c.dir=Math.random()*Math.PI*2;else if(c.behavior===3)c.dir=Math.atan2(Math.sin(c.stepSeed),Math.cos(c.stepSeed));}
      if(c.behavior===2){c.moving=false;c.reactTimer=Math.max(0,c.reactTimer-dt);continue;}if(c.behavior===4&&Date.now()<(c.greetUntil||0)){c.moving=false;continue;}else if(c.behavior===4)c.behavior=0;
      c.moveTimer-=dt;
      if(c.moveTimer<=0){
        c.moveTimer=2+Math.random()*5;
        if(Math.random()<.35){c.moving=false;continue;}
        c.dir=Math.atan2((Math.random()-.5)*100,(Math.random()-.5)*100);c.moving=true;
      }
      if(c.moving){
        var nx=c.x+Math.cos(c.dir)*19*dt,ny=c.y+Math.sin(c.dir)*19*dt;var roadEdge=TRAFFIC_ROADS.some(function(v){return ((c.x-v)*(nx-v)<0&&Math.abs(c.y-v)<105)||((c.y-v)*(ny-v)<0&&Math.abs(c.x-v)<105);});
        if(Math.hypot(nx-c.homeX,ny-c.homeY)>115||collidesWithBuilding(nx,ny,10)||roadEdge){c.dir+=Math.PI*(.55+Math.random()*.4);c.moving=false;}
        else{c.x=nx;c.y=ny;}
      }
      if(d<230&&c.reactTimer<=0){c.reactTimer=2+Math.random()*3;if(!threat){c.dir=Math.atan2(player.y-c.y,player.x-c.x);if(d<75&&c.mood==='нервный'&&Math.random()<.35){c.panic=1.2;c.dir=Math.atan2(c.y-player.y,c.x-player.x);}else if(d<70&&c.mood==='дружелюбный'&&Math.random()<.3){c.behavior=4;c.greetUntil=Date.now()+1800;}}}
      if(c.behavior===3&&c.panic<=0){for(var cj=i+1;cj<civilianNPCs.length;cj++){var talker=civilianNPCs[cj];if(talker.panic<=0&&Math.hypot(talker.x-c.x,talker.y-c.y)<58){c.moving=false;talker.moving=false;c.dir=Math.atan2(talker.y-c.y,talker.x-c.x);talker.dir=Math.atan2(c.y-talker.y,c.x-talker.x);break;}}}
      c.reactTimer=Math.max(0,c.reactTimer-dt);
    }
  }
  function drawGangInsignia(x,y,gangId){
    var color=gangId==='blue'?'#3988e8':gangId==='yellow'?'#e6c33b':'#d93636';
    ctx.save();ctx.translate(x,y-29);
    ctx.fillStyle=color;ctx.strokeStyle='#171717';ctx.lineWidth=1;
    if(gangId==='red'){ctx.beginPath();ctx.moveTo(-6,-2);ctx.lineTo(6,-2);ctx.lineTo(5,3);ctx.lineTo(0,7);ctx.lineTo(-5,3);ctx.closePath();ctx.fill();ctx.stroke();}
    else if(gangId==='blue'){ctx.fillRect(-6,-4,12,4);ctx.fillRect(-4,-7,8,4);ctx.strokeRect(-6,-4,12,4);}
    else{ctx.fillRect(-6,-3,12,5);ctx.fillStyle='#fff0a5';ctx.fillRect(-3,-2,6,2);ctx.strokeRect(-6,-3,12,5);}
    ctx.restore();
  }

  function getGangTerritoryAt(x,y){for(var i=0;i<gangTerritories.length;i++){var t=gangTerritories[i];if(x>=t.x&&x<=t.x+t.w&&y>=t.y&&y<=t.y+t.h)return t;}return null;}
  var gangAiAccumulator=0;
  function updateGangWar(dt){if(!gangTerritories.length)return;if(campaignSceneActive||Date.now()<campaignSceneSafeUntil){gangAiAccumulator=0;return;}gangAiAccumulator+=dt;if(gangAiAccumulator<0.08)return;dt=gangAiAccumulator;gangAiAccumulator=0;var now=Date.now();if(player.meleeAnim>0&&now-(player.lastGangMeleeAt||0)>300){for(var gm=0;gm<gangNPCs.length;gm++){var hit=gangNPCs[gm];if(hit.hp<=0||Math.hypot(hit.x-player.x,hit.y-player.y)>62)continue;var ha=Math.atan2(hit.y-player.y,hit.x-player.x),hd=Math.abs(ha-player.dir);while(hd>Math.PI)hd=Math.abs(hd-Math.PI*2);if(hd<Math.PI*.65){hit.hp-=30;hit.aggro=true;if(hit.hp<=0)hit.respawnAt=now+18000;addParticles(hit.x,hit.y,'#e74c3c',7,130);player.lastGangMeleeAt=now;break;}}}for(var i=0;i<gangNPCs.length;i++){var a=gangNPCs[i];if(a.hp<=0){if(a.respawnAt&&now>=a.respawnAt){a.x=a.homeX;a.y=a.homeY;a.hp=45;a.aggro=false;a.respawnAt=0;}continue;}var gang=GANGS.find(function(g){return g.id===a.gangId;})||GANGS[0],target=null,best=2200;
      for(var j=0;j<gangNPCs.length;j++){var b=gangNPCs[j];if(b.hp<=0||b.gangId===a.gangId)continue;var d=Math.hypot(b.x-a.x,b.y-a.y);if(d<best){best=d;target=b;}}
      var playerThreat=playerOpenedFire||player.meleeAnim>0,playerDistance=Math.hypot(player.x-a.x,player.y-a.y),attackingPlayer=player.hp>0&&!inventory.mounted&&!isInCampaignHomeSafeZone(player.x,player.y)&&playerDistance<230&&(playerThreat||a.aggro);if(playerDistance<player.r+a.r+5){var sep=player.r+a.r+5-playerDistance,sepDir=playerDistance>.01?Math.atan2(a.y-player.y,a.x-player.x):a.dir,ax=a.x+Math.cos(sepDir)*sep,ay=a.y+Math.sin(sepDir)*sep;if(!collidesWithBuilding(ax,a.y,a.r))a.x=ax;if(!collidesWithBuilding(a.x,ay,a.r))a.y=ay;}
      if(target&&best<2200){a.dir=Math.atan2(target.y-a.y,target.x-a.x);a.moving=best>115;if(best>100){var step=Math.min(best-95,42)*dt;a.x+=Math.cos(a.dir)*step;a.y+=Math.sin(a.dir)*step;}else if(now>=a.shootTimer){target.hp-=11;a.shootTimer=now+1050;if(target.hp<=0){target.respawnAt=now+18000;var turf=getGangTerritoryAt(target.x,target.y);if(turf&&turf.ownerId!==a.gangId){turf.capturePoints++;if(turf.capturePoints>=5){turf.ownerId=a.gangId;turf.capturePoints=0;saveGangTerritories();toast('🏴 '+gang.name+' захватили район '+(turf.id==='red'?'South Side':turf.id==='blue'?'West Block':'Golden Avenue'));}}}}}
      else if(attackingPlayer){a.dir=Math.atan2(player.y-a.y,player.x-a.x);a.moving=false;if(now>=a.shootTimer){applyLocalDamage(6);a.shootTimer=now+1450;}}
      else{a.moveTimer-=dt;if(a.moveTimer<=0){a.dir=Math.random()*Math.PI*2;a.moveTimer=1.5+Math.random()*3;}a.moving=true;var nx=a.x+Math.cos(a.dir)*24*dt,ny=a.y+Math.sin(a.dir)*24*dt;if(nx<a.homeX-300||nx>a.homeX+300||ny<a.homeY-300||ny>a.homeY+300||isInCampaignHomeSafeZone(nx,ny)||collidesWithBuilding(nx,ny,14)){a.dir+=Math.PI;a.moving=false;}else{a.x=nx;a.y=ny;}}
      var ownTerritory=gangTerritories.find(function(t){return t.id===a.territoryId;});
      if(ownTerritory){a.x=Math.max(ownTerritory.x+32,Math.min(ownTerritory.x+ownTerritory.w-32,a.x));a.y=Math.max(ownTerritory.y+32,Math.min(ownTerritory.y+ownTerritory.h-32,a.y));}
    }}
  function trafficSignalPhase(ix,iy){var phase=((Date.now()/1000+ix*.003+iy*.007)%24+24)%24;return phase<10?'horizontal':phase<12?'allred':phase<22?'vertical':'allred';}
  function trafficGreenFor(axis,x,y){var ix=TRAFFIC_ROADS.reduce(function(a,v){return Math.abs(v-x)<Math.abs(a-x)?v:a;},TRAFFIC_ROADS[0]),iy=TRAFFIC_ROADS.reduce(function(a,v){return Math.abs(v-y)<Math.abs(a-y)?v:a;},TRAFFIC_ROADS[0]);return trafficSignalPhase(ix,iy)===axis;}
  var trafficSimulationAccumulator=0;
  function updateTraffic(dt){if(isCoopMode){trafficCars=[];trafficPolice=[];trafficSimulationAccumulator=0;return;}trafficSimulationAccumulator+=dt;if(trafficSimulationAccumulator<0.05)return;dt=trafficSimulationAccumulator;trafficSimulationAccumulator=0;trafficQaTick++;trafficQaLastAt=Date.now();var playerInForest=player.x>8200&&player.y<2350;var levels=campaignActive()?{off:0,low:14,medium:28,high:44}:{off:0,low:7,medium:15,high:27},level=save.settings.trafficLevel||'medium',target=levels[level]||0;if(playerInForest){trafficCars=trafficCars.filter(function(c){return !(c.x>8200&&c.y<2350);});trafficPolice=trafficPolice.filter(function(c){return !(c.x>8200&&c.y<2350);});target=0;}if(!target&&!playerInForest){trafficCars=[];trafficPolice=trafficPolice.filter(function(p){return !!p.wantedPursuit;});if(!trafficPolice.length)return;}
    for(var i=trafficCars.length-1;i>=0;i--){var c=trafficCars[i];if(!Number.isFinite(c.crashTimer))c.crashTimer=0;if(!c._qaId)c._qaId=trafficQaNextId++;var qaPrevX=c.x,qaPrevY=c.y;if(!Number.isFinite(c.cruiseSpeed))c.cruiseSpeed=c.speed||120;c.incidentCooldown=(c.incidentCooldown||25+Math.random()*65)-dt;if(c.stolenTimer>0){c.stolenTimer-=dt;if(c.stolenTimer<=0){trafficCars.splice(i,1);continue;}}if(c.crashTimer>0)c.crashTimer=Math.max(0,c.crashTimer-dt);else if(c.incidentCooldown<=0&&Math.random()<dt*.006){c.crashTimer=7+Math.random()*9;c.incidentCooldown=65+Math.random()*100;c.speed=0;c.crashKind=Math.random()<.5?'breakdown':'minorCrash';}else if(c.speed<=0&&!c.waitingSignal)c.speed=c.cruiseSpeed||105+Math.random()*75;if(c.crashTimer<=0){var trafficMoveDir=Number.isFinite(c.moveDir)?c.moveDir:(c.axis==='h'?(Math.cos(Number(c.dir)||0)>=0?1:-1):(Math.sin(Number(c.dir)||0)>=0?1:-1));var signalRoad=TRAFFIC_ROADS.reduce(function(a,v){return Math.abs(v-(c.axis==='h'?c.y:c.x))<Math.abs(a-(c.axis==='h'?c.y:c.x))?v:a;},TRAFFIC_ROADS[0]);var intersection=TRAFFIC_ROADS.reduce(function(a,v){return Math.abs(v-(c.axis==='h'?c.x:c.y))<Math.abs(a-(c.axis==='h'?c.x:c.y))?v:a;},TRAFFIC_ROADS[0]);var playerAhead=inventory.mounted?Infinity:(c.axis==='h'?(player.x-c.x)*trafficMoveDir:(player.y-c.y)*trafficMoveDir),playerSide=inventory.mounted?Infinity:(c.axis==='h'?Math.abs(player.y-c.y):Math.abs(player.x-c.x)),blockedByPlayer=player.hp>0&&playerAhead>0&&playerAhead<112&&playerSide<43,blockedByRoadblock=trafficBlockedByWantedRoadblock(c,trafficMoveDir);var along=c.axis==='h'?c.x:c.y,distAhead=(intersection-along)*trafficMoveDir,atJunction=Math.abs((c.axis==='h'?c.y:c.x)-signalRoad)<70&&distAhead>0&&distAhead<118,signalGreen=trafficGreenFor(c.axis,c.x,c.y);if(blockedByPlayer||blockedByRoadblock||(atJunction&&!signalGreen&&!c.reckless&&Date.now()>(c.signalIgnoreUntil||0))){if(!c.waitingSignal)c.signalWaitSince=Date.now();c.speed=Math.max(0,c.speed-(blockedByPlayer?420:260)*dt);c.waitingSignal=true;if(!blockedByRoadblock&&Date.now()-(c.signalWaitSince||Date.now())>3200){c.waitingSignal=false;c.signalWaitSince=0;c.signalIgnoreUntil=Date.now()+6500;c.speed=Math.max(c.speed,c.cruiseSpeed*.72);}}else{c.waitingSignal=false;c.signalWaitSince=0;if(signalGreen)c.signalIgnoreUntil=0;if(c.reckless&&atJunction&&!signalGreen&&!c.policeCalled&&Math.random()<dt*.65){c.policeCalled=true;trafficPolice.push({x:c.x-trafficMoveDir*230,y:c.y,target:c,dir:c.dir||0});toast('🚨 Полиция заметила нарушителя ПДД! Началась погоня.');}c.speed=Math.min(c.cruiseSpeed*(c.reckless?1.18:1),c.speed+190*dt);}if(c.reckless){c.overtakeTimer=(c.overtakeTimer||0)-dt;if(c.overtakeTimer<=0){var slower=trafficCars.some(function(o,oi){return oi!==i&&o.axis===c.axis&&o.speed<c.speed-25&&Math.abs((c.axis==='h'?o.y-c.y:o.x-c.x))<24&&((c.axis==='h'?o.x-c.x:o.y-c.y)*trafficMoveDir>12)&&Math.abs((c.axis==='h'?o.x-c.x:o.y-c.y))<100;});if(slower){c.overtakeSide=Math.random()<.5?-1:1;c.overtakeTimer=2.4;}else c.overtakeTimer=.5+Math.random()*1.5;}}var desiredShift=c.reckless&&c.overtakeTimer>0?c.overtakeSide*38:0;c.laneShift=(c.laneShift||0)+(desiredShift-(c.laneShift||0))*Math.min(1,dt*2.8);if(c.axis==='h'){c.x+=trafficMoveDir*c.speed*dt;c.y+=c.laneShift-(c.appliedShift||0);c.appliedShift=c.laneShift;if(c.x>WORLD_W+80)c.x=-80;if(c.x<-80)c.x=WORLD_W+80;}else{c.y+=trafficMoveDir*c.speed*dt;c.x+=c.laneShift-(c.appliedShift||0);c.appliedShift=c.laneShift;if(c.y>WORLD_H+80)c.y=-80;if(c.y<-80)c.y=WORLD_H+80;}}if(c.speed>80&&c.crashTimer<=0){for(var tj=i+1;tj<trafficCars.length;tj++){var otherCar=trafficCars[tj];if(otherCar.speed>80&&otherCar.crashTimer<=0&&Math.hypot(c.x-otherCar.x,c.y-otherCar.y)<34&&Math.random()<dt*.08){c.crashTimer=8+Math.random()*5;otherCar.crashTimer=8+Math.random()*5;c.speed=0;otherCar.speed=0;c.incidentCooldown=otherCar.incidentCooldown=90+Math.random()*80;addParticles((c.x+otherCar.x)/2,(c.y+otherCar.y)/2,'#d7a24a',12,140);break;}}}var playerGap=Math.hypot(c.x-player.x,c.y-player.y);if(playerGap<31&&player.hp>0&&!inventory.mounted&&!(campaignActive()&&campaignTaxi&&campaignTaxi.state==='driving')){c.hitCooldown=(c.hitCooldown||0)-dt;if(c.hitCooldown<=0){c.hitCooldown=.9;var push=playerGap||1,px=(player.x-c.x)/push,py=(player.y-c.y)/push;player.x+=px*30;player.y+=py*30;applyLocalDamage(12);addParticles(player.x,player.y,'#d94b3d',5,90);}}c._qaMoveDelta=Math.round(Math.hypot(c.x-qaPrevX,c.y-qaPrevY)*100)/100;c._qaUpdatedAt=trafficQaLastAt;if(!playerInForest&&playerGap>1850)trafficCars.splice(i,1);}
    for(var tpi=trafficPolice.length-1;tpi>=0;tpi--){var cop=trafficPolice[tpi],targetCar=cop.target;if(cop.wantedPursuit){if(isCoopMode||wantedLevel<3||player.hp<=0||!inventory.mounted){trafficPolice.splice(tpi,1);continue;}var chaseX=wantedLostSeconds<12?player.x:(cop.lastTargetX||wantedLastSeenX),chaseY=wantedLostSeconds<12?player.y:(cop.lastTargetY||wantedLastSeenY);if(wantedLostSeconds<12){cop.lastTargetX=chaseX;cop.lastTargetY=chaseY;}var cdx=chaseX-cop.x,cdy=chaseY-cop.y,cd=Math.hypot(cdx,cdy)||1,cpAngle=Math.atan2(cdy,cdx),cpSpeed=205+wantedLevel*12,cpStep=Math.min(cpSpeed*dt,Math.max(0,cd-26)),cpOldX=cop.x,cpOldY=cop.y,cpOffsets=[0,.48,-.48,.96,-.96,1.48,-1.48,2.18,-2.18,Math.PI],cpBest=Infinity;for(var csi=0;csi<cpOffsets.length;csi++){var ca=cpAngle+cpOffsets[csi],cx=cop.x+Math.cos(ca)*cpStep,cy=cop.y+Math.sin(ca)*cpStep;if(collidesWithBuilding(cx,cy,18))continue;var cs=Math.hypot(chaseX-cx,chaseY-cy)+Math.abs(cpOffsets[csi])*9;if(cs<cpBest){cpBest=cs;cop.nextX=cx;cop.nextY=cy;}}if(cpBest<Infinity){cop.x=cop.nextX;cop.y=cop.nextY;if(Math.hypot(cop.x-cpOldX,cop.y-cpOldY)>.1)cop.dir=Math.atan2(cop.y-cpOldY,cop.x-cpOldX);}if(cd>1800&&wantedLostSeconds>12){trafficPolice.splice(tpi,1);continue;}continue;}if(!targetCar||trafficCars.indexOf(targetCar)<0){trafficPolice.splice(tpi,1);continue;}var pdx=targetCar.x-cop.x,pdy=targetCar.y-cop.y,pd=Math.hypot(pdx,pdy)||1;cop.dir=Math.atan2(pdy,pdx);if(pd<38){targetCar.speed=0;targetCar.crashTimer=3;targetCar.policeStopped=true;targetCar.stolenTimer=0;trafficPolice.splice(tpi,1);toast('🚔 Полиция остановила водителя за нарушение ПДД');}else{var ps=Math.min(190*dt,pd-30),copOldX=cop.x,copOldY=cop.y,baseAngle=Math.atan2(pdy,pdx),steerOffsets=[0,.48,-.48,.96,-.96,1.48,-1.48,2.18,-2.18,Math.PI],bestScore=Infinity,bestX=cop.x,bestY=cop.y;for(var si=0;si<steerOffsets.length;si++){var steerAngle=baseAngle+steerOffsets[si],tryX=cop.x+Math.cos(steerAngle)*ps,tryY=cop.y+Math.sin(steerAngle)*ps;if(collidesWithBuilding(tryX,tryY,18))continue;var remain=Math.hypot(targetCar.x-tryX,targetCar.y-tryY),turnPenalty=Math.abs(steerOffsets[si])*7,score=remain+turnPenalty;if(score<bestScore){bestScore=score;bestX=tryX;bestY=tryY;}}if(bestScore<Infinity){cop.x=bestX;cop.y=bestY;cop.dir=Math.atan2(bestY-copOldY,bestX-copOldX);}cop.prevX=cop.x;cop.prevY=cop.y;}}
    while(trafficCars.length<target){var horizontal=Math.random()<.58,coord=horizontal?player.y:player.x,road=TRAFFIC_ROADS.reduce(function(best,v){return Math.abs(v-coord)<Math.abs(best-coord)?v:best;},TRAFFIC_ROADS[0]),lane=Math.random()<.5?-27:27,dir=Math.random()<.5?1:-1;trafficCars.push({axis:horizontal?'h':'v',x:horizontal?Math.max(80,Math.min(WORLD_W-80,player.x+(Math.random()-.5)*1550)):road+lane,y:horizontal?road+lane:Math.max(80,Math.min(WORLD_H-80,player.y+(Math.random()-.5)*1550)),dir:horizontal?(dir>0?0:Math.PI):(dir>0?Math.PI/2:-Math.PI/2),moveDir:dir,speed:(Math.random()<.12?135+Math.random()*55:Math.random()<.10?48+Math.random()*28:105+Math.random()*75),type:(Math.random()<.12?'bike':Math.random()<.10?'bicycle':'car'),modelId:pickCarModel(),cruiseSpeed:105+Math.random()*75,reckless:Math.random()<.04,roadLane:lane});}
  }
  function hashString(str) {
    var h = 0;
    for (var i = 0; i < str.length; i++) h = ((h << 5) - h + str.charCodeAt(i)) | 0;
    return Math.abs(h) || 1;
  }
  function mulberry32(a) {
    return function() {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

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

  // СЮЖЕТ И НУЖДЫ ОДИНОЧНОЙ КАМПАНИИ — кооператив не затрагивается.
  var campaignAuthority=0,campaignHunger=100,campaignHungerClock=0,campaignStarveClock=0,campaignMissionIndex=0,campaignMissionAccepted=true,campaignMissionStartKills=0,campaignMissionStartLoot=0,campaignMissionDone=[],campaignDialogueMissionIndex=-1,campaignRescueStarted=false,vendingMachines=[],campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};
  var campaignCriminalProfile={robberies:0,robberyEarnings:0,vehicleThefts:0,arrests:0,witnesses:0,highestWanted:0,storeCooldowns:{}},campaignRobbery=null,campaignCrimeCooldown=0;
  var CAMPAIGN_MISSIONS=[
    {name:'Добро пожаловать домой',desc:'Найди Рико у старого дома',intro:'Рико: Думал, ты больше не вернёшься.|Игрок: Я обещал, что вернусь.|Рико: Тогда добро пожаловать домой. Нам предстоит многое исправить.',outro:'Рико: Рад, что ты рядом. Но сначала нам нужны деньги.',x:5410,y:4820,r:115,reward:180,rep:8},
    {name:'Первый заработок',desc:'Обыщи мебель в двух домах',intro:'Рико: Проверь шкафы и тумбочки в соседних домах. Ищи деньги и полезные вещи.|Игрок: Это и будет наш первый заработок?|Рико: Это начало. Дальше будет опаснее.',outro:'Рико: Хорошая работа. Теперь сможем купить оружие.',type:'search',need:2,reward:260,rep:12},
    {name:'Свои правила',desc:'Купи пистолет в оружейном магазине',type:'pistol',intro:'Рико: На улицах нельзя ходить без защиты.|Игрок: Я не собираюсь первым доставать оружие.|Рико: Главное — суметь защитить себя и своих.',outro:'Рико: Теперь ты готов к первой серьёзной стычке.',type:'pistol',x:2100,y:2500,r:180,reward:320,rep:15},
    {name:'Долг улицам',desc:'Победи 6 противников',intro:'Рико: Чужие парни давят наших возле перекрёстка.|Игрок: Сколько их?|Рико: Достаточно, чтобы проверить, на чьей ты стороне.',outro:'Рико: Ты не сбежал. Теперь South Bloods знают твоё имя.',type:'kills',need:6,reward:420,rep:18},
    {name:'Красный район',desc:'Доберись до территории South Bloods',intro:'Рико: Пора показать тебе наш район.|Игрок: Здесь всё держится на страхе?|Рико: Нет. На людях, которые не бросают друг друга.',outro:'Лидер: Рико говорит, ты заслужил место среди нас. Посмотрим, на что ты способен.',x:9750,y:9600,r:220,reward:550,rep:25},
    {name:'Чужой склад',desc:'Победи ещё 12 противников',intro:'Рико: Люди у склада работают на чужую банду.|Игрок: Значит, они не отдадут его просто так.|Рико: Именно. Не дай им окружить себя.',outro:'Рико: Склад наш. Но эта победа кому-то дорого обойдётся.',type:'kills',need:12,reward:650,rep:30},
    {name:'Доставка для своих',desc:'Забери посылку у связного возле восточной аптеки и отвези её Рико',intro:'Рико: У восточной аптеки тебя ждёт связной. Забери у него посылку и привези мне домой.|Игрок: Что в ней?|Рико: Не задавай вопросов на улице. Просто доставь её лично.',outro:'Рико: Отлично. Теперь понятно, почему за этой посылкой следили.',type:'contact',mapX:7620,mapY:2580,x:7620,y:2580,r:115,reward:620,rep:28},
    {name:'Подготовка к войне',desc:'Купи броню и патроны',intro:'Лидер: Напряжение растёт. Купи броню и пополни боезапас.|Игрок: Думаете, они нападут?|Лидер: Я уверен. Вопрос только — когда.',outro:'Рико: Теперь хотя бы есть шанс пережить эту ночь.',type:'gear',reward:700,rep:35},
    {name:'Налёт на район',desc:'Победи 18 противников',intro:'Рико: Они перешли границу и идут к нашим домам.|Игрок: Тогда остановим их здесь.|Рико: Не гонись за каждым. Держи улицу.',outro:'Лидер: Сегодня South Bloods выстояли. Но это только начало войны.',type:'kills',need:18,reward:900,rep:45},
    {name:'Имя на улицах',desc:'Вернись в красный район',intro:'Рико: После сегодняшнего боя все хотят знать, кто ты такой.|Игрок: Мне не нужно признание.|Рико: Тогда докажи, что ты останешься с нами, когда станет хуже.',outro:'Лидер: С этого дня ты один из тех, кому доверяют. Но враги уже собираются.',x:9750,y:9600,r:220,reward:1400,rep:70}
  ];
  CAMPAIGN_MISSIONS.push.apply(CAMPAIGN_MISSIONS,[{"name":"Наличные для своих","chapter":2,"desc":"Обыщи мебель в трёх домах","reward":550,"rep":25,"intro":"Рико: Нам нужны деньги. Проверь мебель в соседних домах, но не привлекай внимания.|Игрок: А если там хозяева?|Рико: Не трогай людей. Забери только то, что спрятано.|Игрок: Понял. Вернусь, когда всё найду.","outro":"Рико: Эти деньги помогут удержать район.","type":"search","need":3,"mapX":3300,"mapY":6500},{"name":"Ограбление склада Blue Crew","chapter":2,"desc":"Доберись до склада Blue Crew, забери документы и уходи через южные ворота","reward":400,"rep":20,"intro":"Рико: На складе товар, который должен был достаться нам.|Игрок: Кто его забрал?|Рико: Пока не знаю. Сначала проверь место.|Рико: И смотри в оба. Там может быть засада.","outro":"Склад пустой не случайно. Кто-то предупредил их.","x":7000,"y":2770,"r":180},{"name":"Передай документы Рико","chapter":2,"desc":"Вернись к Рико у стартового дома и передай документы Blue Crew","reward":700,"rep":35,"intro":"Рико: Отличная работа. Теперь привези документы ко мне домой.","outro":"Рико: Теперь у нас есть доказательства. Пора выяснить, кто нас сдал.","type":"location","need":0,"x":5410,"y":4820,"mapX":5410,"mapY":4820,"r":140},{"name":"Доставка без вопросов","chapter":2,"desc":"Доставь пакет к восточному гаражу","reward":600,"rep":28,"intro":"Рико: Отвези пакет на восток. Не открывай его.|Игрок: Что внутри?|Рико: Чем меньше знаешь, тем дольше живёшь.|Связной: Я ждал. Отдай пакет и уезжай.","outro":"Связной: За тобой уже наблюдают. Уезжай.","x":10640,"y":6900,"r":180},{"name":"Деньги пахнут порохом","chapter":2,"desc":"Обыщи мебель в четырёх домах","reward":750,"rep":35,"intro":"Рико: Сделка сорвалась. Проверь шкафы и комоды в жилых домах.","outro":"Эти деньги спасут нас на пару дней.","type":"search","need":4,"mapX":6500,"mapY":5200},{"name":"Чужая территория","chapter":3,"desc":"Разведай район West Kings","reward":650,"rep":35,"intro":"Лидер: West Kings ходят по нашим улицам. Разведай их район.|Игрок: Просто посмотреть?|Лидер: Запомни входы, выходы и их посты.|Рико: Не начинай войну раньше времени.","outro":"Теперь мы знаем их позиции. Назад дороги нет.","x":6500,"y":1500,"r":180},{"name":"Разговор с королями","chapter":3,"desc":"Победи 15 противников","reward":950,"rep":45,"intro":"Рико: Переговоров не будет. Они выбрали сторону.","outro":"Kings отступили, но Golden Crew уже идут.","type":"kills","need":15,"mapX":6500,"mapY":1500},{"name":"Золотой след","chapter":3,"desc":"Доберись до территории Golden Crew","reward":700,"rep":38,"intro":"Рико: Golden Crew финансируют наших врагов.","outro":"Это больше, чем обычная уличная война.","x":11200,"y":4300,"r":180},{"name":"Подготовка к большой войне","chapter":3,"desc":"Купи броню и патроны","reward":500,"rep":25,"intro":"Лидер: Сегодня ночью район будут штурмовать.","outro":"Проверь снаряжение. Как стемнеет, начнётся.","type":"gear","mapX":5000,"mapY":8200},{"name":"Война районов","chapter":3,"desc":"Победи 21 противника","reward":1600,"rep":80,"intro":"Рико: Держи улицу! Не дай им пройти к дому.|Игрок: Их слишком много!|Рико: Держись за укрытием. Подкрепление уже рядом.|Лидер: South Bloods не отступают!","outro":"Мы удержали улицу. Но связной пропал…","type":"kills","need":21,"mapX":9750,"mapY":9600},{"name":"Последний звонок","chapter":4,"desc":"Вернись к месту встречи с Рико","reward":450,"rep":20,"intro":"Игрок: Рико, ответь. Что происходит?|Лидер: Его телефон нашли у места встречи.|Игрок: Значит, его забрали.|Лидер: Или кто-то хотел, чтобы мы так думали.","outro":"Ты находишь телефон Рико с удалённой перепиской.","x":5410,"y":4820,"r":180},{"name":"Следы предательства","chapter":4,"desc":"Найди три улики в районе старого склада","reward":900,"rep":45,"intro":"Лидер: Кто-то передал врагам наш маршрут. Обыщи мебель в домах рядом с местом встречи и найди документы.","outro":"В списке выплат — человек из нашей банды.","mapX":7000,"mapY":2770},{"name":"Немая улика","chapter":4,"desc":"Доберись до старого склада","reward":500,"rep":25,"intro":"Игрок: Здесь никого. Только следы шин.|Игрок: Этот номер… я видел такую машину у штаба.|Лидер: Не делай выводов, пока не найдёшь доказательства.","outro":"На стене дата и номер машины доверенного человека.","x":7000,"y":2770,"r":180},{"name":"Свидетели молчат","chapter":4,"desc":"Победи 18 противников","reward":1100,"rep":55,"intro":"Рико: Не верь тому, кто отдаёт приказы. Он продал нас.","outro":"Предатель находится внутри South Bloods.","type":"kills","need":18,"mapX":7000,"mapY":2770},{"name":"Цена молчания","chapter":4,"desc":"Найди информатора на востоке","reward":650,"rep":30,"intro":"Информатор: Я не собирался в это лезть.|Игрок: Кто приказал напасть на Рико?|Информатор: Правая рука босса. Он передавал им наши маршруты.|Игрок: Назови имя.|Информатор: Приди в штаб. Там всё станет ясно.","outro":"Информатор: Приказ отдал правая рука босса.","x":8120,"y":2650,"r":180},{"name":"Предатель среди своих","chapter":4,"desc":"Вернись в штаб South Bloods","reward":800,"rep":40,"intro":"Игрок: Вот номер машины и список выплат.|Лидер: Это не может быть правдой…|Предатель: Хватит спектакля. Вы всё равно ничего не докажете.|Лидер: Он сбежал! Найди его!","outro":"Если это правда, он заплатит.","x":9750,"y":9600,"r":180},{"name":"Охота на предателя","chapter":4,"desc":"Победи 12 бойцов предателя","reward":1300,"rep":65,"intro":"Предатель сбежал и оставил охрану.","outro":"По рации: Рико уже у Golden Crew.","type":"kills","need":12,"mapX":9750,"mapY":9600},{"name":"Последний шанс","chapter":5,"desc":"Доберись до территории Golden Crew","reward":900,"rep":45,"intro":"Игрок: Рико! Я пришёл за тобой.|Рико: Это ловушка. Они ждут, пока мы выйдем.|Игрок: Тогда выйдем с боем.|Рико: Сначала убери охрану. Я прикрою отход.","outro":"Рико: Ты всё-таки пришёл. Теперь решай.","x":11200,"y":4300,"r":180},{"name":"Кровавая расплата","chapter":5,"desc":"Победи 29 противников","reward":2200,"rep":110,"intro":"Рико: Если уйдём, город останется им. Я прикрою тебя!|Игрок: На этот раз мы закончим всё вместе.|Лидер: Все отряды, держать позиции!|Рико: За South Bloods!","outro":"Вражеские отряды отступают. На улицах тихо.","type":"kills","need":29,"mapX":11200,"mapY":4300},{"name":"Король улиц","chapter":5,"desc":"Вернись в район South Bloods","reward":3500,"rep":180,"intro":"Лидер: Война закончилась. Город не может жить без правил.|Игрок: Правила не должны строиться на страхе.|Рико: Мы потеряли людей, но не потеряли друг друга.|Лидер: Тогда начнём заново. Сегодня улицы наши.","outro":"История Кровь улиц завершена. Ты изменил город.","x":9750,"y":9600,"r":180}]);
  function drawDetailedBuildingInterior(b,x,y,w,h,style){
    var pad=13,ix=x+pad,iy=y+pad,iw=w-pad*2,ih=h-pad*2,seed=Number(b.interiorSeed||0),variant=Math.floor(seed/7)%4;
    ctx.save();ctx.lineJoin='round';
    function rect(rx,ry,rw,rh,fill,stroke){ctx.fillStyle=fill;ctx.fillRect(rx,ry,rw,rh);if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.strokeRect(rx,ry,rw,rh);}}
    function line(x1,y1,x2,y2,color,width){ctx.strokeStyle=color||'#40352c';ctx.lineWidth=width||3;ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();}
    function rug(rx,ry,rw,rh){rect(rx,ry,rw,rh,['#76534a','#526b6b','#80643d','#654c69'][variant],'rgba(238,211,160,.65)');rect(rx+4,ry+4,rw-8,rh-8,'rgba(20,20,20,.08)','#d1b58a');}
    function bed(rx,ry,rw,rh){rect(rx,ry,rw,rh,'#60483b','#332b27');rect(rx+3,ry+3,rw-6,rh*.26,'#e1d6c3');rect(rx+3,ry+rh*.32,rw-6,rh*.64,['#647d91','#7d665e','#667b63','#776b8b'][variant]);rect(rx+rw*.12,ry+rh*.08,rw*.28,rh*.16,'#f1e8d7');rect(rx+rw*.58,ry+rh*.08,rw*.28,rh*.16,'#f1e8d7');}
    function sofa(rx,ry,rw,rh){rect(rx,ry,rw,rh,'#59483f','#2b2926');rect(rx+4,ry+4,rw-8,rh-8,['#a76d54','#627d7b','#8b704e','#715d7f'][variant]);line(rx+rw*.5,ry+5,rx+rw*.5,ry+rh-5,'#d3b18a',2);}
    function table(rx,ry,rw,rh){rect(rx,ry,rw,rh,'#553b29','#2d251e');rect(rx+4,ry+4,rw-8,rh-8,'#a8794b','#d1a66e');}
    function shelf(rx,ry,rw,rh){rect(rx,ry,rw,rh,'#5b402c','#2d241d');for(var q=1;q<3;q++)line(rx+3,ry+rh*q/3,rx+rw-3,ry+rh*q/3,'#c69b66',2);for(var q2=0;q2<3;q2++)rect(rx+rw*(.12+q2*.27),ry+rh*.12,rw*.16,rh*.18,['#b68a50','#718a84','#9b6c55'][q2]);}
    function plant(rx,ry){ctx.fillStyle='#426b43';ctx.beginPath();ctx.arc(rx,ry,Math.max(4,Math.min(iw,ih)*.045),0,Math.PI*2);ctx.fill();ctx.fillStyle='#73945b';ctx.beginPath();ctx.arc(rx-3,ry-2,3,0,Math.PI*2);ctx.fill();}
    function kitchen(rx,ry,rw,rh){rect(rx,ry,rw,rh,'#58635e','#303a35');rect(rx+4,ry+4,rw-8,rh*.3,'#c2c5b9','#59635d');rect(rx+rw*.08,ry+rh*.42,rw*.3,rh*.42,'#9b9d91','#454b47');rect(rx+rw*.58,ry+rh*.42,rw*.3,rh*.42,'#343c3e','#1c2528');}
    rect(ix,iy,iw,ih,['#b69b79','#8c927d','#b69a70','#82776b','#9b8067','#789099','#b5a58b','#8d806d','#a18c72','#7b8b85'][style%10]);
    for(var fl=1;fl<5;fl++)line(ix+2,iy+ih*fl/5,ix+iw-2,iy+ih*fl/5,'rgba(55,43,32,.20)',1);
    line(ix,iy,ix+iw,iy,'#453a30',5);line(ix,iy,ix,iy+ih,'#453a30',5);line(ix+iw,iy,ix+iw,iy+ih,'#453a30',5);line(ix,iy+ih,ix+iw*.42,iy+ih,'#453a30',5);line(ix+iw*.58,iy+ih,ix+iw,iy+ih,'#453a30',5);
    rect(ix+iw*.12,iy+2,iw*.22,5,'#314b53','#d5d4c7');rect(ix+iw*.14,iy+3,iw*.18,2,'#9cc8ce');rect(ix+iw*.66,iy+2,iw*.22,5,'#314b53','#d5d4c7');rect(ix+iw*.68,iy+3,iw*.18,2,'#9cc8ce');
    if(style===0){rug(ix+iw*.3,iy+ih*.34,iw*.4,ih*.32);sofa(ix+iw*.08,iy+ih*.13,iw*.34,ih*.22);table(ix+iw*.43,iy+ih*.42,iw*.28,ih*.19);rect(ix+iw*.73,iy+ih*.13,iw*.17,ih*.12,'#273b43','#111');rect(ix+iw*.76,iy+ih*.16,iw*.11,ih*.06,'#91bac0');shelf(ix+iw*.1,iy+ih*.68,iw*.2,ih*.18);plant(ix+iw*.86,iy+ih*.82);}
    else if(style===1){bed(ix+iw*.08,iy+ih*.14,iw*.43,ih*.56);rect(ix+iw*.61,iy+ih*.16,iw*.25,ih*.14,'#795a40','#34281f');rect(ix+iw*.63,iy+ih*.19,iw*.21,ih*.08,'#d7c6a9');rect(ix+iw*.62,iy+ih*.55,iw*.24,ih*.17,'#5b5148','#292521');plant(ix+iw*.86,iy+ih*.82);}
    else if(style===2){kitchen(ix+iw*.08,iy+ih*.1,iw*.82,ih*.18);table(ix+iw*.28,iy+ih*.43,iw*.42,ih*.25);for(var ch=0;ch<4;ch++){ctx.fillStyle='#4b4c43';ctx.beginPath();ctx.arc(ix+iw*(.24+(ch%2)*.5),iy+ih*(.42+Math.floor(ch/2)*.34),Math.max(3,iw*.018),0,Math.PI*2);ctx.fill();}rect(ix+iw*.68,iy+ih*.72,iw*.2,ih*.12,'#7d7568','#41372f');}
    else if(style===3){table(ix+iw*.12,iy+ih*.14,iw*.36,ih*.18);table(ix+iw*.56,iy+ih*.14,iw*.3,ih*.18);rect(ix+iw*.18,iy+ih*.19,iw*.22,ih*.07,'#6e9ca4');rect(ix+iw*.63,iy+ih*.19,iw*.16,ih*.07,'#6e9ca4');shelf(ix+iw*.1,iy+ih*.53,iw*.8,ih*.28);}
    else if(style===4){for(var sh=0;sh<3;sh++)shelf(ix+iw*.08,iy+ih*(.1+sh*.25),iw*.84,ih*.15);table(ix+iw*.3,iy+ih*.72,iw*.4,ih*.12);}
    else if(style===5){kitchen(ix+iw*.08,iy+ih*.12,iw*.32,ih*.7);bed(ix+iw*.54,iy+ih*.14,iw*.34,ih*.48);rect(ix+iw*.56,iy+ih*.69,iw*.3,ih*.12,'#d9d8ca','#59645d');}
    else if(style===6){sofa(ix+iw*.08,iy+ih*.12,iw*.38,ih*.2);table(ix+iw*.5,iy+ih*.35,iw*.38,ih*.18);rect(ix+iw*.1,iy+ih*.55,iw*.8,ih*.1,'#6e4a35','#33271e');for(var bt=0;bt<4;bt++)rect(ix+iw*(.15+bt*.18),iy+ih*.58,iw*.08,ih*.05,['#9b6c55','#718a84','#b68a50','#9b6c55'][bt]);plant(ix+iw*.86,iy+ih*.84);}
    else if(style===7){rect(ix+iw*.08,iy+ih*.12,iw*.84,ih*.16,'#59645e','#303a35');for(var wa=0;wa<3;wa++){var wx=ix+iw*(.12+wa*.27);rect(wx,iy+ih*.42,iw*.2,ih*.35,'#b9c3c4','#4d5b5e');ctx.fillStyle='#405a64';ctx.beginPath();ctx.arc(wx+iw*.1,iy+ih*.59,Math.max(4,iw*.07),0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e3e5dc';ctx.stroke();}}
    else if(style===8){bed(ix+iw*.08,iy+ih*.12,iw*.4,ih*.54);sofa(ix+iw*.55,iy+ih*.14,iw*.34,ih*.2);table(ix+iw*.55,iy+ih*.52,iw*.3,ih*.2);rect(ix+iw*.1,iy+ih*.72,iw*.25,ih*.12,'#6c7776','#303c3d');}
    else{for(var of=0;of<3;of++){table(ix+iw*(.1+of*.29),iy+ih*.22,iw*.22,ih*.22);rect(ix+iw*(.15+of*.29),iy+ih*.28,iw*.12,ih*.07,'#3b555f','#a8c1c4');}shelf(ix+iw*.12,iy+ih*.62,iw*.76,ih*.2);}
    ctx.restore();
  }
  function campaignActive(){return singleCampaignActive&&!isCoopMode;}
  function isInCampaignHomeSafeZone(x,y,extra){return !isCoopMode&&Math.hypot(x-CAMPAIGN_HOME_X,y-CAMPAIGN_HOME_Y)<=CAMPAIGN_HOME_SAFE_RADIUS+(Number(extra)||0);}
  function currentCampaignMission(){return campaignMissionIndex>=CAMPAIGN_MISSIONS.length?null:CAMPAIGN_MISSIONS[campaignMissionIndex];}
function getCampaignMissionMapPoint(m){if(!campaignMissionAccepted)return null;if(campaignMissionIndex===6&&campaignOps.stage===1)return {x:5410,y:4820};if(campaignMissionIndex===11&&campaignOps.stage===2)return {x:7000,y:2960};if(m&&Number.isFinite(m.mapX)&&Number.isFinite(m.mapY))return {x:m.mapX,y:m.mapY};if(m&&Number.isFinite(m.x)&&Number.isFinite(m.y))return {x:m.x,y:m.y};var points=[null,{x:5410,y:4820},{x:6500,y:5200},{x:2100,y:2500},{x:2650,y:2650},{x:9750,y:9600},{x:7000,y:2770},{x:7900,y:2500},{x:5000,y:8200},{x:11350,y:2650},{x:2650,y:2650}];return points[campaignMissionIndex]||null;}
    function campaignRequiredKills(m){return Math.max(0,Number(m&&m.need)||0);}
    function campaignHint(){if(!campaignActive())return '';if(campaignMissionIndex>=CAMPAIGN_MISSIONS.length)return 'Ты доказал, что достоин уважения улиц';if(!campaignMissionAccepted)return 'Свободное время · исследуй город или начни следующее задание';var m=currentCampaignMission();if(campaignMissionIndex===6)return campaignOps.stage===0?'Найди связного у восточной аптеки и забери посылку':'Отвези посылку Рико домой';if(campaignMissionIndex===11&&campaignOps.stage===1)return 'Ограбление склада · тревога '+Math.ceil(campaignOps.alarm)+' сек. · устрани охрану';if(campaignMissionIndex===11&&campaignOps.stage===2)return 'Уходи от склада через южные ворота';if(campaignMissionIndex===13&&campaignOps.stage===0)return 'Найди Луиса и забери пакет';if(campaignMissionIndex===13&&campaignOps.stage===1)return 'Доставь пакет в восточный гараж';if(campaignMissionIndex===19&&campaignOps.stage>0)return 'Удержи район · волна '+campaignOps.wave+'/3';if(campaignMissionIndex===21)return 'Собери улики · '+campaignOps.clues.filter(Boolean).length+'/3';if(campaignMissionIndex===25&&campaignOps.stage===1)return 'Устрани Сайласа и его охрану';if(campaignMissionIndex===28&&campaignOps.stage===1)return 'Устрани Данте Вегу и телохранителей';if(campaignMissionIndex===27&&campaignRescueStarted)return 'Освободи Рико: устрани охрану · '+Math.max(0,6-(save.totalKills-campaignMissionStartKills))+' осталось';if(m.type==='kills')return m.desc+' · осталось '+Math.max(0,campaignRequiredKills(m)-(save.totalKills-campaignMissionStartKills));if(m.type==='search')return m.desc+' · '+Math.min(m.need,Math.max(0,Number(singleCampaignData&&singleCampaignData.searchCount||0)-campaignMissionStartLoot))+'/'+m.need;return m.desc;}
  function completeCampaignMission(skipOutro){var m=currentCampaignMission();if(!m||campaignMissionDone.indexOf(campaignMissionIndex)>=0)return;campaignMissionDone.push(campaignMissionIndex);save.coins+=m.reward;campaignAuthority+=m.rep;campaignMissionIndex++;campaignMissionAccepted=false;campaignDialogueMissionIndex=-1;campaignMissionStartKills=save.totalKills;campaignMissionStartLoot=Number(singleCampaignData&&singleCampaignData.searchCount||0);campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};markDirty();writeSave();toast('Миссия выполнена: '+m.name+' · +$'+m.reward+' · авторитет +'+m.rep);if(m.outro&&!skipOutro&&campaignMissionIndex!==28)showCampaignScene(m.outro);}
  function updateCampaignStory(dt){if(!campaignActive()||player.hp<=0||!campaignMissionAccepted)return;var m=currentCampaignMission();if(!m)return;if(m.type!=='pistol')campaignPistolShopOpened=false;else if(!inventory.pistol&&!campaignPistolShopOpened){var weaponShop=shops.find(function(sh){return sh.id==='gun';});if(weaponShop&&Math.hypot(player.x-weaponShop.x,player.y-weaponShop.y)<220){campaignPistolShopOpened=true;openFieldShop(weaponShop);toast('Оружейный магазин открыт · купи пистолет');}}if(m.type==='kills'&&save.totalKills-campaignMissionStartKills>=campaignRequiredKills(m))completeCampaignMission();else if(m.type==='search'&&Number(singleCampaignData&&singleCampaignData.searchCount||0)-campaignMissionStartLoot>=m.need)completeCampaignMission();else if(m.type==='pistol'&&inventory.pistol)completeCampaignMission();else if(m.type==='gear'&&player.armor>=100&&player.ammo>=40)completeCampaignMission();else if(campaignMissionIndex===27){if(!campaignRescueStarted&&m.x&&Math.hypot(player.x-m.x,player.y-m.y)<m.r){campaignRescueStarted=true;campaignMissionStartKills=save.totalKills;markDirty();writeSave();showCampaignScene('Игрок: Рико! Я здесь!|Рико: Не подходи, у них охрана вокруг.|Игрок: Сначала уберу их, потом вытащу тебя.|Рико: Я прикрою тебя, как только освобожусь.');}else if(campaignRescueStarted&&save.totalKills-campaignMissionStartKills>=6){showCampaignScene('Рико: Думал, уже не выберусь отсюда.|Игрок: Мы ещё не закончили. Уходим!|Рико: Тогда возвращаемся домой. Вместе.');completeCampaignMission();}}else if([6,11,13,19,21,24,25,28,29].indexOf(campaignMissionIndex)<0&&m.x&&Math.hypot(player.x-m.x,player.y-m.y)<m.r)completeCampaignMission();updateCampaignSetpieces(dt||.016);}

  // Уникальные постановочные события сюжетной кампании.
  var CAMPAIGN_CAST=[
   {name:'РИКО',role:'South Bloods · правая рука',x:5410,y:4820,color:'#c94b43',look:{body:'#9c694d',outline:'#211a18',accent:'#b83232',pants:'#25252a',hairColor:'#171414',hairStyle:'short',eyeColor:'#fff',hat:'none',accessory:'bandana'}},
   {name:'МАРКУС «ДУК»',role:'Лидер South Bloods',x:9750,y:9600,color:'#d4b35e',look:{body:'#a87959',outline:'#211a18',accent:'#b83232',pants:'#17191d',hairColor:'#151515',hairStyle:'mohawk',eyeColor:'#fff',hat:'cap',accessory:'shades'}},
   {name:'ЛУИС',role:'Связной',x:10640,y:6900,color:'#70b8d8',look:{body:'#b98262',outline:'#211a18',accent:'#477f9c',pants:'#222b31',hairColor:'#211c1a',hairStyle:'short',eyeColor:'#fff',hat:'beanie',accessory:'none'}},
   {name:'ЭЛИ «ШЁПОТ»',role:'Уличный информатор',x:8120,y:2650,color:'#c4c6b7',look:{body:'#99765d',outline:'#211a18',accent:'#7e8b82',pants:'#202326',hairColor:'#24201d',hairStyle:'short',eyeColor:'#fff',hat:'hood',accessory:'scarf'}},
   {name:'САЙЛАС',role:'Правая рука босса · предатель',x:9750,y:9600,color:'#c84a42',look:{body:'#a16d52',outline:'#211a18',accent:'#8b2929',pants:'#171719',hairColor:'#151515',hairStyle:'slick',eyeColor:'#fff',hat:'cap',accessory:'shades'}},
   {name:'ДАНТЕ ВЕГА',role:'Босс Golden Crew',x:11200,y:4300,color:'#d6b84e',look:{body:'#9e7458',outline:'#211a18',accent:'#c9a63d',pants:'#25221b',hairColor:'#191715',hairStyle:'mohawk',eyeColor:'#fff',hat:'none',accessory:'shades'}},
   {name:'ДЖЕЙ',role:'Связной · забери посылку',x:7620,y:2580,color:'#8ec6a1',look:{body:'#a8795c',outline:'#211a18',accent:'#315b49',pants:'#242d2b',hairColor:'#201c19',hairStyle:'short',eyeColor:'#fff',hat:'hood',accessory:'scarf'}}
  ];
  var campaignEvidenceSpots=[{x:6800,y:2600,name:'Гильза с маркировкой'},{x:7240,y:2780,name:'Копия маршрута'},{x:7540,y:2440,name:'Список выплат'}];
  function saveCampaignOps(){if(!campaignActive())return;singleCampaignData=singleCampaignData||{version:1,progress:{}};singleCampaignData.progress=Object.assign({},singleCampaignData.progress||{},{campaignOps:campaignOps});markDirty();writeSave();}
  function spawnCampaignEnemy(id,x,y,name,boss,hp,gang){
   var f={id:id,x:x,y:y,r:boss?18:14,speed:boss?86:96,hp:hp,maxHp:hp,damage:boss?17:11,hasWeapon:true,hasPistol:!!boss,shootCooldown:1.1,nickname:name,isBoss:!!boss,state:'aggro',attackCooldown:0,lastSeenX:x,lastSeenY:y,respawnAt:0,bobPhase:Math.random()*6,gangId:gang||'yellow',campaignSetpieceId:id};
   enemies.push(f);campaignOps.enemyIds.push(id);return f;
  }
  function campaignAliveEnemies(){return campaignOps.enemyIds.filter(function(id){var e=enemies.find(function(v){return v.campaignSetpieceId===id;});return e&&e.hp>0;}).length;}
  function startCampaignWave(n){campaignOps.enemyIds=[];campaignOps.wave=n;for(var i=0;i<4;i++){var a=i*Math.PI/2;spawnCampaignEnemy('hood-war-'+n+'-'+i,9750+Math.cos(a)*125,9600+Math.sin(a)*110,'Боец Golden Crew',false,95,'yellow');}saveCampaignOps();}
  function campaignNamedCast(){
   if(!campaignActive()||!campaignMissionAccepted)return;var idx=campaignMissionIndex,ids=idx<=10?(idx===6?[0,1,6]:[0,1]):idx===11?[0]:idx===12?[0]:idx===13?[2]:idx===24?[3]:idx===25?[1,4]:idx===27?[0]:idx===28?[5]:idx===29?[0,1]:[];
   ids.forEach(function(i){var n=CAMPAIGN_CAST[i];if(idx===6&&i===6)n=Object.assign({},n,{x:7620,y:2580});if(idx===6&&i===0)n=Object.assign({},n,{x:5410,y:4820});if(idx===13&&i===2)n=Object.assign({},n,{x:campaignOps.stage===0?5410:10640,y:campaignOps.stage===0?4820:6900});if(idx===27&&i===0)n=Object.assign({},n,{x:11200,y:4300});if(!inView(n.x,n.y,100))return;drawHumanSprite(n.x,n.y+HUMAN_FOOT_OFFSET,0,n.look,1.08,false,null,false,0);ctx.save();ctx.textAlign='center';ctx.font='bold 11px Arial';ctx.lineWidth=3;ctx.strokeStyle='#090b09';ctx.strokeText(n.name,n.x,n.y-39);ctx.fillStyle=n.color;ctx.fillText(n.name,n.x,n.y-39);ctx.font='9px Arial';ctx.fillStyle='#eee2c3';ctx.fillText(n.role,n.x,n.y-26);ctx.restore();});
  }
  function campaignInteract(){
   if(!campaignActive()||campaignSceneActive||!campaignMissionAccepted)return false;var i=campaignMissionIndex,d=Math.hypot;
   if(i===6&&campaignOps.stage===0&&d(player.x-7620,player.y-2580)<115){campaignOps.stage=1;campaignOps.package=true;saveCampaignOps();showCampaignScene('ДЖЕЙ: Наконец-то. Держи пакет, только не открывай его.|Игрок: За ним кто-то следит?|ДЖЕЙ: Уже минут десять. Уходи через переулок.|РИКО по рации: Вези посылку прямо ко мне. Не сворачивай к аптеке.');return true;}
   if(i===6&&campaignOps.stage===1&&d(player.x-5410,player.y-4820)<135){campaignOps.stage=2;campaignOps.package=false;saveCampaignOps();showCampaignScene('РИКО: Принёс? Отлично. Положи пакет на стол.|Игрок: Связной сказал, что за ним следили.|РИКО: Значит, всё серьёзнее, чем я думал. Хорошая работа.');completeCampaignMission(true);return true;}
   if(i===13&&campaignOps.stage===0&&d(player.x-5410,player.y-4820)<125){campaignOps.package=true;campaignOps.stage=1;saveCampaignOps();showCampaignScene('ЛУИС: Пакет здесь. Не вскрывай его.|Игрок: Почему за ним охотятся?|ЛУИС: Внутри доказательства против Golden Crew.|ЛУИС: Отнеси его к гаражу на востоке. Не дай себя засечь.');return true;}
   if(i===13&&campaignOps.stage===1&&d(player.x-10640,player.y-6900)<145){campaignOps.package=false;campaignOps.stage=2;saveCampaignOps();showCampaignScene('ЛУИС: Ты добрался.|Игрок: Что в пакете?|ЛУИС: То, что разрушит их сделку. Теперь они знают твоё лицо.|РИКО по рации: Уходи оттуда. Сейчас!');completeCampaignMission(true);return true;}
   if(i===24&&campaignOps.stage===0&&d(player.x-8120,player.y-2650)<145){campaignOps.stage=1;saveCampaignOps();showCampaignScene('ЭЛИ «ШЁПОТ»: Я не видел тебя. И ты меня не видел.|Игрок: Кто приказал забрать Рико?|ЭЛИ: Сайлас. Правая рука Дука. Он продавал маршруты Golden Crew.|Игрок: Где он?|ЭЛИ: В штабе. Но он уже знает, что ты идёшь.');completeCampaignMission(true);return true;}
   if(i===25&&campaignOps.stage===0&&d(player.x-9750,player.y-9600)<180){campaignOps.stage=1;campaignOps.enemyIds=[];spawnCampaignEnemy('hood-silas',9825,9600,'Сайлас · предатель',true,280,'red');for(var q=0;q<3;q++)spawnCampaignEnemy('hood-silas-guard-'+q,9750+Math.cos(q*2.1)*105,9600+Math.sin(q*2.1)*105,'Охрана Сайласа',false,105,'red');saveCampaignOps();showCampaignScene('САЙЛАС: Ты опоздал. Дук уже ничего не решает.|Игрок: Ты продал своих ради денег.|САЙЛАС: Я продал слабых. Город принадлежит тем, кто умеет брать своё.|САЙЛАС: Убейте его!');return true;}
   if(i===29&&campaignOps.stage===0&&d(player.x-9750,player.y-9600)<190){campaignOps.stage=1;campaignOps.finale=true;saveCampaignOps();showCampaignScene('МАРКУС «ДУК»: Война закончилась. Но город всё ещё сломан.|РИКО: Мы похоронили друзей ради улиц, которые даже не наши.|Игрок: Тогда вернём их людям. Без поборов и страха.|МАРКУС: South Bloods больше не будут править городом. Сегодня всё меняется.|РИКО: Домой, брат. Мы заслужили тишину.');return true;}
   return false;
  }
  function updateCampaignSetpieces(dt){
   if(!campaignActive()||player.hp<=0||!campaignMissionAccepted)return;var i=campaignMissionIndex,d=Math.hypot;
   if(i===11){
    if(campaignOps.stage===0&&d(player.x-7000,player.y-2770)<190){campaignOps.stage=1;campaignOps.alarm=50;campaignOps.enemyIds=[];var warehouseGuards=[[6770,2540],[6770,2680],[7210,2540],[7210,2680],[6890,2380],[7090,2380],[6870,2760],[7110,2760]];for(var a=0;a<warehouseGuards.length;a++)spawnCampaignEnemy('hood-warehouse-'+a,warehouseGuards[a][0],warehouseGuards[a][1],'Охрана склада',false,110,'blue');saveCampaignOps();showCampaignScene('РИКО по рации: Забирай документы и не шуми.|Игрок: Здесь охрана. Они уже заметили меня!|СИГНАЛИЗАЦИЯ: Внимание! Несанкционированное проникновение.');}
    else if(campaignOps.stage===1){campaignOps.alarm=Math.max(0,campaignOps.alarm-dt);if(campaignAliveEnemies()===0){campaignOps.stage=2;saveCampaignOps();showCampaignScene('Игрок: Склад чист. Забираю документы.|РИКО: Полиция уже едет. Уходи через южные ворота!');}else if(campaignOps.alarm===0){campaignOps.alarm=50;toast('СИГНАЛИЗАЦИЯ: подкрепление уже близко!',true);}}
    else if(campaignOps.stage===2&&player.y>=2960&&d(player.x-7000,player.y-2960)<140){campaignOps.stage=3;saveCampaignOps();completeCampaignMission(true);}
   }else if(i===19){
    if(campaignOps.stage===0&&d(player.x-9750,player.y-9600)<230){campaignOps.stage=1;startCampaignWave(1);showCampaignScene('МАРКУС «ДУК»: Три волны. Не дай им прорваться к дому.|РИКО: Держись за укрытием. Я прикрою левый фланг.');}
    else if(campaignOps.stage>=1&&campaignOps.stage<=3&&campaignAliveEnemies()===0){if(campaignOps.wave<3){startCampaignWave(campaignOps.wave+1);toast('Волна '+campaignOps.wave+' / 3 · держи район');}else{campaignOps.stage=4;saveCampaignOps();showCampaignScene('МАРКУС: Район устоял! Они отступают.|РИКО: Но это была только проверка. Настоящая война впереди.');completeCampaignMission(true);}}
   }else if(i===21){
    campaignEvidenceSpots.forEach(function(p,k){if(!campaignOps.clues[k]&&d(player.x-p.x,player.y-p.y)<58){campaignOps.clues[k]=true;saveCampaignOps();addFloatText(player.x,player.y-35,'УЛИКА','#f4d77d');toast(p.name+' · '+campaignOps.clues.filter(Boolean).length+'/3');}});
    if(campaignOps.clues.every(Boolean)){campaignOps.stage=1;saveCampaignOps();showCampaignScene('Игрок: Маршрут, выплаты и гильза. Всё сходится.|МАРКУС: Сайлас был рядом с каждым нападением.|Игрок: Теперь нам нужно подтверждение.');completeCampaignMission(true);}
   }else if(i===25&&campaignOps.stage===1&&campaignAliveEnemies()===0){campaignOps.stage=2;saveCampaignOps();showCampaignScene('САЙЛАС: Думаешь, победил? Golden Crew уже забрали Рико.|Игрок: Тогда я заберу его обратно.');completeCampaignMission(true);}
   else if(i===28){
    if(campaignOps.stage===0&&d(player.x-11200,player.y-4300)<210){campaignOps.stage=1;campaignOps.enemyIds=[];spawnCampaignEnemy('hood-dante',11280,4300,'ДАНТЕ ВЕГА · БОСС',true,560,'yellow');for(var j=0;j<5;j++)spawnCampaignEnemy('hood-dante-guard-'+j,11200+Math.cos(j*1.25)*155,4300+Math.sin(j*1.25)*125,'Телохранитель Golden Crew',false,125,'yellow');saveCampaignOps();showCampaignScene('ДАНТЕ ВЕГА: Ты прошёл весь город ради одного человека.|Игрок: Я пришёл закончить войну.|ДАНТЕ: Тогда попробуй пережить эту ночь. Огонь!');}
    else if(campaignOps.stage===1&&campaignAliveEnemies()===0){campaignOps.stage=2;saveCampaignOps();showCampaignScene('ДАНТЕ: Это ещё не конец…|Игрок: Для тебя — конец. Рико, уходим.|РИКО: Город услышит об этом.');completeCampaignMission(true);}
   }else if(i===29&&campaignOps.finale&&!campaignSceneActive){if(campaignMissionDone.indexOf(campaignMissionIndex)<0)campaignMissionDone.push(campaignMissionIndex);campaignMissionIndex=CAMPAIGN_MISSIONS.length;campaignMissionAccepted=false;campaignOps.finale=false;saveCampaignOps();markDirty();writeSave();toast('КРОВЬ УЛИЦ ЗАВЕРШЕНА · Ты изменил город');}
  }

  function updateCampaignNeeds(dt){if(!campaignActive())return;campaignHungerClock+=dt;campaignStarveClock+=dt;if(campaignHungerClock>=35){campaignHungerClock=0;campaignHunger=Math.max(0,campaignHunger-1);}if(campaignHunger===0&&campaignStarveClock>=12){campaignStarveClock=0;player.hp=Math.max(1,player.hp-2);if(player.hp<=1)lastDamageCause='голод';}}
  function campaignBuyFood(item){var f={burger:['Бургер',8,35,7],hotdog:['Хот-дог',5,24,4],pizza:['Пицца',12,50,10],water:['Вода',2,8,2]}[item];if(!f)return false;if(save.coins<f[1]){toast('Не хватает денег',true);return true;}save.coins-=f[1];campaignHunger=Math.min(100,campaignHunger+f[2]);player.hp=Math.min(player.maxHp,player.hp+f[3]);markDirty();writeSave();toast('Куплено: '+f[0]);renderFieldShop();return true;}
  var vendingNextFood=false;function buyVending(){if(!campaignActive())return;if(save.coins<1){toast('Нужен $1',true);return;}save.coins--;if(vendingNextFood){campaignHunger=Math.min(100,campaignHunger+14);player.hp=Math.min(player.maxHp,player.hp+4);toast('🍫 Перекус из автомата · $1 · +14 сытости');}else{campaignHunger=Math.min(100,campaignHunger+12);player.hp=Math.min(player.maxHp,player.hp+3);toast('🥤 Газировка из автомата · $1 · +12 сытости');}vendingNextFood=!vendingNextFood;markDirty();writeSave();}
  function nearestVending(){var best=null,bd=58;for(var i=0;i<vendingMachines.length;i++){var d=Math.hypot(vendingMachines[i].x-player.x,vendingMachines[i].y-player.y);if(d<bd){bd=d;best=vendingMachines[i];}}return best;}
  function createVendingMachines(){vendingMachines=[];if(!campaignActive())return;for(var i=0;i<TRAFFIC_ROADS.length;i++)for(var j=0;j<TRAFFIC_ROADS.length;j++){var x=TRAFFIC_ROADS[i]+105,y=TRAFFIC_ROADS[j]+105;if(x<WORLD_W-80&&y<WORLD_H-80&&!(x>8200&&y<2350)&&!inAnyBuilding(x,y,42)&&!isInLake(x,y,25))vendingMachines.push({x:x,y:y});}}
  function drawCampaignVending(){if(!campaignActive())return;for(var i=0;i<vendingMachines.length;i++){var v=vendingMachines[i];if(!inView(v.x,v.y,30))continue;ctx.save();ctx.translate(v.x,v.y);ctx.fillStyle='#182a32';ctx.fillRect(-10,-19,20,38);ctx.fillStyle='#65c9e8';ctx.fillRect(-7,-15,14,18);ctx.fillStyle='#edcf68';ctx.fillRect(-6,7,12,5);ctx.strokeStyle='#d9e8ef';ctx.strokeRect(-10,-19,20,38);ctx.fillStyle='#fff';ctx.font='bold 8px sans-serif';ctx.textAlign='center';ctx.fillText('$1',0,-22);ctx.restore();}}
  function renderCampaignFood(){var list=document.getElementById('fieldShopList');if(!list||!campaignActive())return;var old=list.innerHTML,food=[['burger','🍔','Бургер','+35 сытости · +7 HP',8],['hotdog','🌭','Хот-дог','+24 сытости · +4 HP',5],['pizza','🍕','Пицца','+50 сытости · +10 HP',12],['water','💧','Вода','+8 сытости · +2 HP',2]];list.innerHTML='<div class="shop-section-header">Еда и напитки</div>'+food.map(function(f){return '<div class="field-shop-row"><span class="field-shop-icon">'+f[1]+'</span><div class="desc"><b>'+f[2]+'</b>'+f[3]+'<div class="price">$'+f[4]+'</div></div><button class="btn btn-buy" data-campaign-food="'+f[0]+'">Купить</button></div>';}).join('')+old;}
  var campaignSceneQueue=[],campaignSceneActive=false,campaignSceneSafeUntil=0;
  function ensureCampaignSceneUI(){
    if(document.getElementById('campaignSceneOverlay'))return;
    var el=document.createElement('div');el.id='campaignSceneOverlay';
    el.style.cssText='position:absolute;inset:0;z-index:90;width:100%;height:100%;box-sizing:border-box;padding:10px 0 max(20px,env(safe-area-inset-bottom));border:0;border-radius:0;background:radial-gradient(ellipse at 50% 34%,rgba(53,61,55,.52),rgba(4,7,6,.94) 72%);color:#fff4ce;box-shadow:inset 0 0 100px #000d;display:none;flex-direction:column;justify-content:flex-end;font:14px/1.5 Arial;overflow:hidden';
    el.innerHTML='<div aria-hidden="true" style="position:absolute;left:0;right:0;top:0;height:12%;background:linear-gradient(#000 0%,#000b 72%,transparent);pointer-events:none"></div><div aria-hidden="true" style="position:absolute;left:0;right:0;bottom:0;height:12%;background:linear-gradient(transparent,#000b 28%,#000);pointer-events:none"></div><div id="campaignScenePanel" style="position:relative;margin:auto auto max(12px,env(safe-area-inset-bottom));width:min(88%,650px);max-height:min(46vh,380px);overflow-y:auto;overscroll-behavior:contain;padding:18px 20px 16px;border:1px solid #c7a957;border-left:4px solid #d9b85d;border-radius:10px;background:linear-gradient(135deg,rgba(8,13,11,.97),rgba(20,25,20,.96));box-shadow:0 12px 42px #000d;animation:ahSceneEnter .32s ease-out both"><div id="campaignSceneSpeaker" style="color:#f0d47a;font-weight:900;letter-spacing:1.6px;text-transform:uppercase;margin-bottom:9px;font-size:12px">SOUTH BLOODS</div><div id="campaignSceneText" style="min-height:40px;max-height:24vh;overflow-y:auto;overflow-wrap:anywhere;font-size:16px;line-height:1.55;text-shadow:0 2px 3px #000"></div><button id="campaignSceneNext" class="btn" style="margin-top:14px;width:100%;min-height:44px">Далее</button></div><style>@keyframes ahSceneEnter{from{opacity:0;transform:translateY(18px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}#campaignSceneOverlay{animation:ahSceneFade .22s ease-out}@keyframes ahSceneFade{from{opacity:0}to{opacity:1}}@media(max-width:600px){#campaignScenePanel{width:calc(100% - 28px);padding:14px;margin-bottom:7%}#campaignSceneText{font-size:15px!important}}</style>';
    gameContainer.appendChild(el);
    document.getElementById('campaignSceneNext').addEventListener('click',advanceCampaignScene);
  }
  function showCampaignScene(text){
    if(!campaignActive()||!text)return;
    ensureCampaignSceneUI();
    keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;btnState.attack=false;attackTouchId=null;
    campaignSceneQueue=String(text).split('|').filter(function(line){return line.trim();});
    campaignSceneActive=campaignSceneQueue.length>0;
    renderCampaignScene();
  }
  function renderCampaignScene(){
    var el=document.getElementById('campaignSceneOverlay');if(!el)return;var missionOffer=document.getElementById('campaignMissionOfferBtn');if(missionOffer)missionOffer.style.display='none';
    el.style.display=campaignSceneActive?'flex':'none';
    if(!campaignSceneActive)return;
    var line=campaignSceneQueue[0]||'',cut=line.indexOf(':');
    document.getElementById('campaignSceneSpeaker').textContent=cut>0?line.slice(0,cut):'SOUTH BLOODS';
    document.getElementById('campaignSceneText').textContent=cut>0?line.slice(cut+1).trim():line;
    document.getElementById('campaignSceneNext').textContent=campaignSceneQueue.length>1?'Далее':'Продолжить';
  }
  function advanceCampaignScene(){
    if(!campaignSceneActive)return;
    campaignSceneQueue.shift();campaignSceneActive=campaignSceneQueue.length>0;
    if(!campaignSceneActive)campaignSceneSafeUntil=Date.now()+12000;
    renderCampaignScene();
    if(!campaignSceneActive&&campaignActive()&&campaignMissionIndex===29&&campaignOps.finale){if(campaignMissionDone.indexOf(campaignMissionIndex)<0)campaignMissionDone.push(campaignMissionIndex);campaignMissionIndex=CAMPAIGN_MISSIONS.length;campaignMissionAccepted=false;campaignOps.finale=false;saveCampaignOps();markDirty();writeSave();toast('КРОВЬ УЛИЦ ЗАВЕРШЕНА · Ты изменил город');}if(!campaignSceneActive)updateCampaignHintUI();
  }
  function initCampaignUI(){ensureCampaignSceneUI();ensureCampaignMissionOfferUI();if(!document.getElementById('campaignHintPanel')){var el=document.createElement('div');el.id='campaignHintPanel';el.style.cssText='position:absolute;left:50%;top:12px;transform:translateX(-50%);z-index:16;max-width:86vw;padding:8px 13px;border:1px solid #d6b85d;border-radius:12px;background:#101a14ef;color:#fff4ce;text-align:center;font:bold 12px/1.35 Arial;pointer-events:none;display:none';gameContainer.appendChild(el);}}
  function ensureCampaignMissionOfferUI(){if(document.getElementById('campaignMissionOfferBtn'))return;var b=document.createElement('button');b.id='campaignMissionOfferBtn';b.type='button';b.textContent='▶ Начать следующее задание';b.style.cssText='display:none;position:absolute;left:50%;top:92px;transform:translateX(-50%);z-index:18;pointer-events:auto;touch-action:manipulation;cursor:pointer;border:2px solid #e6ca78;border-radius:12px;background:linear-gradient(145deg,#596b3c,#243322);color:#fff4cf;padding:11px 17px;font:bold 13px Arial;box-shadow:0 4px 14px #0009';b.onclick=acceptNextCampaignMission;gameContainer.appendChild(b);}
  function acceptNextCampaignMission(){if(!campaignActive()||campaignMissionAccepted||campaignSceneActive||!currentCampaignMission())return;campaignMissionAccepted=true;campaignDialogueMissionIndex=-1;campaignMissionStartKills=save.totalKills;campaignMissionStartLoot=Number(singleCampaignData&&singleCampaignData.searchCount||0);campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};markDirty();writeSave();updateCampaignHintUI();toast('Новое задание принято');}
  var campaignHintNextRefreshAt=0;
function updateCampaignHintUI(){var hintNow=performance.now();if(hintNow<campaignHintNextRefreshAt)return;campaignHintNextRefreshAt=hintNow+350;ensureCampaignMissionOfferUI();var el=document.getElementById('campaignHintPanel');if(!el)return;var active=campaignActive()&&currentScreen==='game',m=currentCampaignMission(),offer=document.getElementById('campaignMissionOfferBtn'),display=active?'block':'none',offerDisplay=active&&!campaignMissionAccepted&&!!m&&!campaignSceneActive?'block':'none';if(el.style.display!==display)el.style.display=display;if(offer&&offer.style.display!==offerDisplay)offer.style.display=offerDisplay;if(active){if(m&&campaignMissionAccepted&&campaignDialogueMissionIndex!==campaignMissionIndex){campaignDialogueMissionIndex=campaignMissionIndex;if(m.intro)showCampaignScene(m.intro);}var markup='<span style="color:#e8c96d">SOUTH BLOODS · авторитет '+campaignAuthority+'</span><br><b>'+(m?m.name:'Легенда улиц')+'</b><br>'+campaignHint();if(el.__ahMarkup!==markup){el.innerHTML=markup;el.__ahMarkup=markup;}}}

var streetEventClock=24+Math.random()*24,streetEventOverlay=null,streetEventBusy=false,streetTheftCooldown=0,playerCarTheftCooldown=0;
function closeStreetEvent(){if(streetEventOverlay&&streetEventOverlay.parentNode)streetEventOverlay.parentNode.removeChild(streetEventOverlay);streetEventOverlay=null;streetEventBusy=false;}
function showStreetEvent(title,description,choices){if(streetEventBusy)return;streetEventBusy=true;keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;btnState.attack=false;var el=document.createElement('div');streetEventOverlay=el;el.style.cssText='position:absolute;inset:0;z-index:180;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(0,0,0,.76);';var panel=document.createElement('div');panel.style.cssText='width:min(420px,100%);padding:20px;border:2px solid #c69b50;border-radius:16px;background:linear-gradient(145deg,#202a2d,#101719);color:#fff;box-shadow:0 12px 40px #000b;font-family:Arial,sans-serif;';var head=document.createElement('div');head.textContent=title;head.style.cssText='font-size:21px;font-weight:900;color:#f0c66c;margin-bottom:10px;';var body=document.createElement('div');body.textContent=description;body.style.cssText='font-size:15px;line-height:1.45;margin-bottom:16px;color:#e5e8e4;';panel.appendChild(head);panel.appendChild(body);choices.forEach(function(ch){var b=document.createElement('button');b.type='button';b.textContent=ch.label;b.style.cssText='display:block;width:100%;margin-top:9px;padding:13px;border:0;border-radius:10px;background:'+(ch.primary?'#c99b45':'#39494a')+';color:'+(ch.primary?'#17130b':'#fff')+';font-weight:900;font-size:15px;';b.onclick=function(){closeStreetEvent();ch.action();};panel.appendChild(b);});el.appendChild(panel);(gameContainer||document.body).appendChild(el);}
function spawnStreetMugger(){var a=Math.random()*Math.PI*2,x=player.x+Math.cos(a)*72,y=player.y+Math.sin(a)*72;if(collidesWithBuilding(x,y,24)||isInLake(x,y,24))return false;enemies.push({x:x,y:y,r:15,speed:112,hp:58,maxHp:58,damage:10,hasWeapon:false,hasPistol:false,gangId:'red',shootCooldown:1.5,nickname:'Уличный грабитель',isBoss:false,state:'chase',attackCooldown:0,lastSeenX:player.x,lastSeenY:player.y,respawnAt:0,bobPhase:Math.random()*6,streetMugger:true});toast('⚠️ Грабитель напал на вас! Защититесь!');return true;}
function updateRareStreetEvents(dt){if(isCoopMode||currentScreen!=='game'||player.hp<=0||streetEventBusy)return;streetEventClock-=dt;streetTheftCooldown=Math.max(0,streetTheftCooldown-dt);playerCarTheftCooldown=Math.max(0,playerCarTheftCooldown-dt);if(streetEventClock>0)return;streetEventClock=24+Math.random()*32;if(streetTheftCooldown<=0&&Math.random()<.02){var targetCar=null,bestCar=175;for(var ti=0;ti<trafficCars.length;ti++){var tc=trafficCars[ti],td=Math.hypot(tc.x-player.x,tc.y-player.y);if(td<bestCar&&tc.crashTimer<=0){bestCar=td;targetCar=tc;}}if(targetCar){targetCar.speed=245;targetCar.dir=(targetCar.dir||1)*(Math.random()<.5?1:-1);targetCar.stolenByNPC=true;targetCar.stolenTimer=0;streetTheftCooldown=180;toast('🚗 Прохожий вскочил в машину и пытается скрыться!');return;}}if(Math.random()<.015&&!collidesWithBuilding(player.x+55,player.y,22)&&!isInLake(player.x+55,player.y,22)){showStreetEvent('🧢 Уличный грабитель','Незнакомец преграждает дорогу: «Давай деньги — и разойдёмся».',[{label:'Отдать 50 монет',primary:true,action:function(){if(save.coins>=50){save.coins-=50;markDirty();writeSave();toast('Вы отдали грабителю 50 монет');}else{toast('У вас нет 50 монет. Грабитель разозлился!',true);spawnStreetMugger();}}},{label:'Отказать ему',action:function(){spawnStreetMugger();}}]);return;}if(playerCarTheftCooldown<=0&&inventory.mounted&&Math.random()<.005){var ownedVehicle=inventory.mounted;showStreetEvent('🚘 Угон автомобиля','Незнакомец пытается вытащить вас из машины и угнать её!',[{label:'Отпугнуть его',primary:true,action:function(){if(ownedVehicle){ownedVehicle.speed=0;ownedVehicle.stolenAttempt=false;}toast('Вы прогнали угонщика');}},{label:'Сопротивляться',action:function(){applyLocalDamage(18);if(ownedVehicle){ownedVehicle.stolenAttempt=true;ownedVehicle.speed=0;}player.mounted=null;inventory.mounted=null;refreshInventoryUI();toast('Вас вытолкнули из машины!');}}]);playerCarTheftCooldown=240;return;}}
  function update(dt) {
    // Death handling must run even while a dialogue freezes the simulation.
    if(player.hp<=0&&!player.deathTimer){writeSave();if(isCoopMode){player.deathTimer=Date.now();showCoopDeathScreen();if(socket&&socket.connected)socket.emit('playerDeath',{cause:getDeathCauseLabel()});}else{player.deathTimer=Date.now()+5000;showCampaignDeathScreen();}}
    if(!isCoopMode&&player.deathTimer){updateCampaignDeathScreen();if(Date.now()>=player.deathTimer)respawnCampaignAtHospital();}
    if(phoneOverlay&&phoneOverlay.classList.contains('active')){player.isMoving=false;keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;joystick.knobX=joystick.baseX;joystick.knobY=joystick.baseY;btnState.attack=false;attackTouchId=null;mobileAttackPointerId=null;return;}
    if(campaignSceneActive||streetEventBusy||(yetiStory&&yetiStory.dialog)){player.isMoving=false;keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;joystick.knobX=joystick.baseX;joystick.knobY=joystick.baseY;btnState.attack=false;attackTouchId=null;mobileAttackPointerId=null;return;}
    updateFishingMinigame(dt);
    updateNewMechanics(dt);
    updateCampaignNeeds(dt);
    updateCampaignStory(dt);
    var alive = player.hp > 0, now = Date.now();
    updateEnvironment(dt);
    updateCityLife(dt);
    updateWantedPolice(dt);
    updateTraffic(dt);if(!isCoopMode){updateRareStreetEvents(dt);updateGangWar(dt);updateCivilianNPCs(dt);updateCivilianTalkButton();updateCityVenueButton();updateCampaignTaxi(dt);updateCampaignCityEvents(dt);}
    for(var rbi=remoteBullets.length-1;rbi>=0;rbi--){var rb=remoteBullets[rbi];rb.prevX=rb.x;rb.prevY=rb.y;rb.x+=rb.dx*rb.speed*dt;rb.y+=rb.dy*rb.speed*dt;rb.life-=dt;if(rb.life<=0||rb.x<0||rb.x>WORLD_W||rb.y<0||rb.y>WORLD_H)remoteBullets.splice(rbi,1);}
    for (var sid in remotePlayers) {
      var remote = remotePlayers[sid];
      if (remote.lastSeen && now - remote.lastSeen > STALE_TIMEOUT) { delete remotePlayers[sid]; continue; }
      if (remote.targetX !== undefined) {
        if (remote.x === undefined) remote.x = remote.targetX;
        else remote.x += (remote.targetX - remote.x) * Math.min(1, dt * 9);
      }
      if (remote.targetY !== undefined) {
        if (remote.y === undefined) remote.y = remote.targetY;
        else remote.y += (remote.targetY - remote.y) * Math.min(1, dt * 9);
      }
      if (remote.targetDir !== undefined) remote.dir = lerpAngle(remote.dir || 0, remote.targetDir, Math.min(1, dt * 14));
    }
    if (coopCat && coopCat.active) {
      if (Number.isFinite(coopCat.targetX)) coopCat.x += (coopCat.targetX - coopCat.x) * Math.min(1, dt * 12);
      if (Number.isFinite(coopCat.targetY)) coopCat.y += (coopCat.targetY - coopCat.y) * Math.min(1, dt * 12);
      if (Number.isFinite(coopCat.targetDir)) coopCat.dir = lerpAngle(coopCat.dir || 0, coopCat.targetDir, Math.min(1, dt * 12));
    }
    if (alive && !(campaignActive()&&campaignTaxi&&campaignTaxi.state==='driving')) {
      updateYetiStory();updateYetiCreature(dt);
      var mx = 0, my = 0;
      if (keys['a'] || keys['arrowleft']) mx -= 1;
      if (keys['d'] || keys['arrowright']) mx += 1;
      if (keys['w'] || keys['arrowup']) my -= 1;
      if (keys['s'] || keys['arrowdown']) my += 1;
      mx += joystick.dx; my += joystick.dy;
      var danceLocked=player.danceUntil>Date.now();
      if(danceLocked){
        if(!Number.isFinite(player.danceAnchorX))player.danceAnchorX=player.x;
        if(!Number.isFinite(player.danceAnchorY))player.danceAnchorY=player.y;
        player.x=player.danceAnchorX;player.y=player.danceAnchorY;
        keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;
        btnState.attack=false;attackTouchId=null;
      }
      if(fishingGame||danceLocked||yetiStory.dialog||campaignSceneActive){mx=0;my=0;}
      var mlen = Math.hypot(mx, my);
      if (mlen > 1) { mx /= mlen; my /= mlen; }
      player.isMoving = mlen > 0.1;
      if (player.isMoving) {
        player.dir = Math.atan2(my, mx);
        var nx = player.x + mx * player.speed * dt;
        var ny = player.y + my * player.speed * dt;
        var blockedMoveX=collidesWithBuilding(nx,player.y,player.r);
        if(blockedMoveX&&inventory.mounted)damageWantedRoadblockAt(nx,player.y,player.r,inventory.mounted==='car'?45:inventory.mounted==='bike'?28:14);
        else if(!blockedMoveX)player.x=nx;
        var blockedMoveY=collidesWithBuilding(player.x,ny,player.r);
        if(blockedMoveY&&inventory.mounted)damageWantedRoadblockAt(player.x,ny,player.r,inventory.mounted==='car'?45:inventory.mounted==='bike'?28:14);
        else if(!blockedMoveY)player.y=ny;
        if (player.x < player.r) player.x = player.r;
        if (player.x > WORLD_W - player.r) player.x = WORLD_W - player.r;
        if (player.y < player.r) player.y = player.r;
        if (player.y > WORLD_H - player.r) player.y = WORLD_H - player.r;
        player.bobPhase += dt * 12;
      } else player.bobPhase = 0;
      if(isCoopMode&&alive&&!danceLocked){for(var pcid in remotePlayers){var cp=remotePlayers[pcid];if(cp.hp<=0||!Number.isFinite(Number(cp.x))||!Number.isFinite(Number(cp.y)))continue;var cdx=player.x-cp.x,cdy=player.y-cp.y,cd=Math.hypot(cdx,cdy),minSep=player.r+(cp.mounted==='car'?25:cp.mounted==='bike'?21:cp.mounted==='bicycle'?18:15);if(cd<minSep){var ca=cd>.001?Math.atan2(cdy,cdx):0,overlap=minSep-cd,px=player.x+Math.cos(ca)*overlap,py=player.y+Math.sin(ca)*overlap;if(!collidesWithBuilding(px,player.y,player.r))player.x=px;if(!collidesWithBuilding(player.x,py,player.r))player.y=py;}}}
      player.visualDir = lerpAngle(player.visualDir, player.dir, Math.min(1, dt * 15));
      if (player.meleeAnim > 0) player.meleeAnim -= dt;
      if (player.muzzleFlash > 0) player.muzzleFlash -= dt;
      if (player.damageFlash > 0) player.damageFlash -= dt;
      player.attackCooldown -= dt;
      player.interactCooldown -= dt;

      if (!danceLocked && !campaignSceneActive && (keys[' '] || (btnState.attack && [0,1,6,7].indexOf(inventory.selected)>=0)) && player.attackCooldown <= 0 && !inventory.mounted && !isInSpawnSafeZone(player.x, player.y)) {
        if (inventory.selected===6||inventory.selected===7) { throwSelectedItem(); player.attackCooldown=.55; }
        else if (player.hasRifle && player.ammo > 0) {
          var playerShot={x:player.x+Math.cos(player.dir)*(player.r+12),y:player.y+Math.sin(player.dir)*(player.r+12),dx:Math.cos(player.dir),dy:Math.sin(player.dir),speed:520,r:4,life:1.5};
          bullets.push(playerShot);
          sendWorldAction('playerBullet',{item:playerShot});
          player.ammo--; player.muzzleFlash = MUZZLE_DURATION; player.attackCooldown = 0.22;
          playShoot();
        } else {
          player.meleeAnim = MELEE_DURATION; player.attackCooldown = 0.42; playMelee();
          sendWorldAction('playerMelee',{dir:player.visualDir});
          damageNearbyWall(35);
          for (var i = 0; i < enemies.length; i++) {
            var e = enemies[i];
            if (e.hp <= 0) continue;
            var d = Math.hypot(e.x - player.x, e.y - player.y);
            if (d < player.r + e.r + 40) {
              var ang = Math.atan2(e.y - player.y, e.x - player.x);
              var diff = Math.abs(ang - player.dir);
              while (diff > Math.PI) diff = Math.abs(diff - Math.PI * 2);
              if (diff < Math.PI * 0.65) {
                var wasAlive = e.hp > 0;
                e.hp -= e.isBoss ? 40 : 30;
                e.state = 'aggro';
                e.lastSeenX = player.x; e.lastSeenY = player.y;
                addParticles(e.x, e.y, '#e74c3c', 6, 130);
                if (wasAlive && e.hp <= 0) handleEnemyDeath(e);
                sendEnemyState(e);
                var kx = Math.cos(ang)*24, ky = Math.sin(ang)*24;
                if (!e.isBoss) {
                  if (!collidesWithBuilding(e.x + kx, e.y, e.r)) e.x += kx;
                  if (!collidesWithBuilding(e.x, e.y + ky, e.r)) e.y += ky;
                }
              }
            }
          }
          if(!isCoopMode){for(var cmi=0;cmi<civilianNPCs.length;cmi++){var meleeCivilian=civilianNPCs[cmi];if(meleeCivilian.dead||Math.hypot(meleeCivilian.x-player.x,meleeCivilian.y-player.y)>player.r+13+40)continue;var mcAngle=Math.atan2(meleeCivilian.y-player.y,meleeCivilian.x-player.x),mcDiff=Math.abs(mcAngle-player.dir);while(mcDiff>Math.PI)mcDiff=Math.abs(mcDiff-Math.PI*2);if(mcDiff<Math.PI*.65){var civilianWasAlive=meleeCivilian.hp>0;meleeCivilian.hp=(meleeCivilian.hp||75)-35;meleeCivilian.panic=3;meleeCivilian.dir=mcAngle;addParticles(meleeCivilian.x,meleeCivilian.y,'#b83b35',6,110);if(civilianWasAlive&&meleeCivilian.hp<=0){meleeCivilian.dead=true;raiseWanted(1,true);addFloatText(meleeCivilian.x,meleeCivilian.y-22,'+1 ⭐ РОЗЫСК','#ff5b5b');}break;}}for(var pmi=policeUnits.length-1;pmi>=0;pmi--){var meleeCop=policeUnits[pmi],pcDist=Math.hypot(meleeCop.x-player.x,meleeCop.y-player.y);if(pcDist>player.r+meleeCop.r+40)continue;var pcAngle=Math.atan2(meleeCop.y-player.y,meleeCop.x-player.x),pcDiff=Math.abs(pcAngle-player.dir);while(pcDiff>Math.PI)pcDiff=Math.abs(pcDiff-Math.PI*2);if(pcDiff<Math.PI*.65){meleeCop.hp=(meleeCop.hp||100)-35;addParticles(meleeCop.x,meleeCop.y,'#e74c3c',7,120);if(meleeCop.hp<=0){var deadCop=policeUnits.splice(pmi,1)[0];raiseWanted(1,true);addFloatText(deadCop.x,deadCop.y-22,'+1 ⭐ РОЗЫСК','#ff5b5b');}break;}}}
          if (isCoopMode && socket && socket.connected) {
            for (var rid in remotePlayers) {
              var rpHit = remotePlayers[rid];
              if (rpHit.x === undefined || rpHit.hp <= 0) continue;
              var pd = Math.hypot(rpHit.x-player.x, rpHit.y-player.y);
              if (pd > player.r + 15 + 42) continue;
              var pa = Math.atan2(rpHit.y-player.y, rpHit.x-player.x);
              var pDiff = Math.abs(pa-player.dir); while (pDiff > Math.PI) pDiff = Math.abs(pDiff-Math.PI*2);
              if (pDiff < Math.PI*0.65) socket.emit('playerDamage', { targetId:rid, kind:'melee' });
            }
          }
        }
      }

      // АВТО-ОТКРЫТИЕ СУНДУКОВ
      if (!inventory.mounted && player.interactCooldown <= 0) {
    for (var i = 0; i < chests.length; i++) {
          var c = chests[i];
          if (!c.opened && Math.hypot(c.x - player.x, c.y - player.y) < player.r + c.r + 12) {
            openChest(c);
            player.interactCooldown = 0.3;
            break;
          }
        }
      }
    }

    if (isCoopMode && socket && socket.connected && now - lastSyncTime > SYNC_INTERVAL) {
      socket.emit('playerUpdate', {
        x: player.x, y: player.y, dir: player.visualDir,
        hp: player.hp, armor: player.armor||0, moving: player.isMoving,
        smoking: inventory.selected===3 || !!smokePressStarted,
        smokeFaceLevel: Math.max(smokeHeldVisual,smokeFaceLevel),
        mounted: inventory.mounted || null, selected: inventory.selected,
        dance: player.danceUntil>Date.now()?player.dance||0:0, danceUntil: player.danceUntil||0,
        bikeStunt: false, bicycleStunt: false,
        character: save.character
      });
      lastSyncTime = now;
    }
    if (isCoopMode && socket && socket.connected && isWorldHost && now - lastWorldSnapshotAt >= 1000) {
      socket.emit('worldState', makeWorldSnapshot());
      lastWorldSnapshotAt = now;
    }

    if(campaignActive()&&campaignTaxi&&campaignTaxi.state==='driving'){player.x=campaignTaxi.x;player.y=campaignTaxi.y;}
    var tx = Math.max(0, Math.min(WORLD_W - W, player.x - W/2));
    var ty = Math.max(0, Math.min(WORLD_H - H, player.y - H/2));
    camera.x += (tx - camera.x) * Math.min(1, dt * 8);
    camera.y += (ty - camera.y) * Math.min(1, dt * 8);

    var playerHidden = isPlayerHidden(), nightTime = isNight();

    if (!isCoopMode || isWorldHost) {
      for (var i = 0; i < enemies.length; i++) {
        var e = enemies[i];
        if (e.hp <= 0) { if (e.respawnAt && Date.now() >= e.respawnAt) respawnEnemy(e); continue; }
        e.bobPhase += dt * (e.isBoss ? 3 : 4);
        if(e.__ahQaFixture){e.moving=false;continue;}
        var targetId=null,targetX=player.x,targetY=player.y,targetAlive=alive,targetHidden=playerHidden;
        var dist=targetAlive?Math.hypot(targetX-e.x,targetY-e.y):Infinity;
        if(isCoopMode){for(var rid in remotePlayers){var candidate=remotePlayers[rid];if(candidate.hp<=0||!Number.isFinite(Number(candidate.x))||!Number.isFinite(Number(candidate.y)))continue;var cd=Math.hypot(Number(candidate.x)-e.x,Number(candidate.y)-e.y);if(cd<dist){dist=cd;targetId=rid;targetX=Number(candidate.x);targetY=Number(candidate.y);targetAlive=true;targetHidden=false;}}}
        var aggroRange=e.isBoss?560:(e.hasPistol?620:500),attackRange=320;
        var canSee=targetAlive&&!targetHidden&&!isInSpawnSafeZone(targetX,targetY)&&dist<aggroRange&&(nightTime||dist<260||e.isBoss||!!e.cityEventId);
        if(e.hasPistol&&nightTime&&canSee&&dist<390){e.shootCooldown=(e.shootCooldown||1)-dt;if(e.shootCooldown<=0){var ea=Math.atan2(targetY-e.y,targetX-e.x);enemyBullets.push({x:e.x,y:e.y,dx:Math.cos(ea),dy:Math.sin(ea),speed:260,life:1.8,r:4,damage:9});e.shootCooldown=1.5+Math.random()*1.1;}}
        if(e.state==='idle'&&canSee&&dist<attackRange){e.state='aggro';e.lastSeenX=targetX;e.lastSeenY=targetY;}
        if(e.state==='aggro'){
          if(canSee){e.lastSeenX=targetX;e.lastSeenY=targetY;var ang=Math.atan2(targetY-e.y,targetX-e.x);e.dir=ang;moveEnemySafely(e,e.x+Math.cos(ang)*e.speed*dt,e.y);moveEnemySafely(e,e.x,e.y+Math.sin(ang)*e.speed*dt);e.attackCooldown-=dt;
            var targetMounted=targetId?remotePlayers[targetId].mounted:inventory.mounted;var hitDist=e.isBoss?62:(targetMounted==='car'?92:targetMounted==='bike'?76:42);
            if(dist<hitDist&&e.attackCooldown<=0){var cause=e.isBoss?'босса':('бота '+(e.nickname||'разбойника'));if(targetId&&isCoopMode){socket.emit('npcDamage',{targetId:targetId,damage:e.damage,cause:cause});}else if(!adminState.godMode){applyLocalDamage(e.damage);lastDamageCause=cause;player.damageFlash=e.isBoss?.35:.25;addParticles(player.x,player.y,'#e74c3c',e.isBoss?8:5,e.isBoss?160:120);playDamage();}e.attackCooldown=e.isBoss?1.2:1;}
          }else{var lsd=Math.hypot(e.lastSeenX-e.x,e.lastSeenY-e.y);if(lsd>15){var la=Math.atan2(e.lastSeenY-e.y,e.lastSeenX-e.x);moveEnemySafely(e,e.x+Math.cos(la)*e.speed*.75*dt,e.y);moveEnemySafely(e,e.x,e.y+Math.sin(la)*e.speed*.75*dt);}else e.state='idle';}
        }
        if(targetId===null&&alive&&!isInSpawnSafeZone(player.x,player.y)){var ddx=player.x-e.x,ddy=player.y-e.y,dd=Math.hypot(ddx,ddy),sep=player.r+e.r;if(dd<sep&&dd>.01){var overlap=sep-dd,ux=ddx/dd,uy=ddy/dd,push=e.isBoss?overlap*.82:overlap*.5,eNx=e.x-ux*push,eNy=e.y-uy*push;if(!collidesWithBuilding(eNx,e.y,e.r))e.x=eNx;if(!collidesWithBuilding(e.x,eNy,e.r))e.y=eNy;var pp=e.isBoss?overlap*.18:overlap*.5,pNx=player.x+ux*pp,pNy=player.y+uy*pp;if(!collidesWithBuilding(pNx,player.y,player.r))player.x=pNx;if(!collidesWithBuilding(player.x,pNy,player.r))player.y=pNy;}}
      }
    }

    if (!isCoopMode || isWorldHost) {
      for(var eb=enemyBullets.length-1;eb>=0;eb--){var shot=enemyBullets[eb],prevShotX=shot.x,prevShotY=shot.y;shot.x+=shot.dx*shot.speed*dt;shot.y+=shot.dy*shot.speed*dt;shot.life-=dt;
        if(shot.life<=0||projectileHitsBuilding(prevShotX,prevShotY,shot.x,shot.y)){enemyBullets.splice(eb,1);continue;}
        var hitTarget=false;
        if(shot.civilianHostile){for(var cbi=0;cbi<civilianNPCs.length;cbi++){var victimCivilian=civilianNPCs[cbi];if(!victimCivilian.dead&&victimCivilian.id!==shot.sourceCivilianId&&Math.hypot(shot.x-victimCivilian.x,shot.y-victimCivilian.y)<13){victimCivilian.hp=(victimCivilian.hp||75)-shot.damage;if(victimCivilian.hp<=0){victimCivilian.dead=true;addParticles(victimCivilian.x,victimCivilian.y,'#b83b35',9,120);}else{victimCivilian.panic=Math.max(victimCivilian.panic,4);victimCivilian.dir=Math.atan2(victimCivilian.y-shot.y,victimCivilian.x-shot.x);}hitTarget=true;break;}}}
        if(!hitTarget&&player.hp>0&&Math.hypot(shot.x-player.x,shot.y-player.y)<player.r+shot.r+(inventory.mounted==='car'?22:inventory.mounted==='bike'?10:inventory.mounted==='bicycle'?5:0)&&!isInSpawnSafeZone(player.x,player.y)){
          if(!adminState.godMode){applyLocalDamage(shot.damage);lastDamageCause='пистолета бота';player.damageFlash=.2;playDamage();}
          hitTarget=true;
        } else if(isCoopMode) {
          for(var erid in remotePlayers){var erp=remotePlayers[erid];if(erp.hp>0&&Math.hypot(shot.x-erp.x,shot.y-erp.y)<(erp.mounted==='car'?40:erp.mounted==='bike'?28:erp.mounted==='bicycle'?23:18)&&!isInSpawnSafeZone(erp.x,erp.y)){socket.emit('npcDamage',{targetId:erid,damage:shot.damage,cause:'пистолета бота'});hitTarget=true;break;}}
        }
        if(hitTarget)enemyBullets.splice(eb,1);
      }
      for(var ti=thrownItems.length-1;ti>=0;ti--){var th=thrownItems[ti];th.prevX=th.x;th.prevY=th.y;th.x+=th.dx*th.speed*dt;th.y+=th.dy*th.speed*dt;th.fuse-=dt;th.life-=dt;
        if(th.fuse<=0){var radius=th.type==='grenade'?112:88;for(var te=0;te<enemies.length;te++){var en=enemies[te],dd=Math.hypot(en.x-th.x,en.y-th.y);if(en.hp>0&&dd<radius){var was=en.hp>0;en.hp-=th.type==='grenade'?100:24;en.state='aggro';en.lastSeenX=player.x;en.lastSeenY=player.y;addParticles(en.x,en.y,th.type==='grenade'?'#ff9b35':'#ff5b22',12,180);if(was&&en.hp<=0)handleEnemyDeath(en);sendEnemyState(en);}}if(th.type==='molotov')firePatches.push({x:th.x,y:th.y,life:6});else addParticles(th.x,th.y,'#ff9b35',28,260);thrownItems.splice(ti,1);}}
      for(var fi=firePatches.length-1;fi>=0;fi--){var fp=firePatches[fi];fp.life-=dt;if(fp.life<=0){firePatches.splice(fi,1);continue;}for(var fe=0;fe<enemies.length;fe++){var foe=enemies[fe];if(foe.hp>0&&Math.hypot(foe.x-fp.x,foe.y-fp.y)<65){foe.hp-=dt*12;if(foe.hp<=0)handleEnemyDeath(foe);sendEnemyState(foe);}}}
    }
    function segmentDistanceSquared(px,py,x1,y1,x2,y2){
      var sx=x2-x1,sy=y2-y1,len=sx*sx+sy*sy;
      var t=len>0?Math.max(0,Math.min(1,((px-x1)*sx+(py-y1)*sy)/len)):0;
      var dx=px-(x1+sx*t),dy=py-(y1+sy*t);
      return dx*dx+dy*dy;
    }
    for (var i = bullets.length - 1; i >= 0; i--) {
      var b = bullets[i];
      b.prevX=b.x;b.prevY=b.y;b.x += b.dx * b.speed * dt; b.y += b.dy * b.speed * dt; b.life -= dt;
      var remove = false;
      if (b.life <= 0 || b.x < 0 || b.x > WORLD_W || b.y < 0 || b.y > WORLD_H) remove = true;
      else {
        for(var wbi=0;wbi<playerWalls.length;wbi++){var wb=playerWalls[wbi];if(segmentDistanceSquared(wb.x,wb.y,b.prevX,b.prevY,b.x,b.y)<256){requestWallDamage(wbi,30,'bullet');remove=true;break;}}
        for (var j = 0; !remove && j < enemies.length; j++) {
          var e = enemies[j];
          if (e.hp > 0 && segmentDistanceSquared(e.x,e.y,b.prevX,b.prevY,b.x,b.y) < Math.pow(e.r+b.r+1,2)) {
            var wasAlive = e.hp > 0;
            e.hp -= e.isBoss ? 35 : 45;
            e.state = 'aggro';
            e.lastSeenX = player.x; e.lastSeenY = player.y;
            addParticles(e.x, e.y, '#e74c3c', 8, 150);
            if (wasAlive && e.hp <= 0) handleEnemyDeath(e);
            sendEnemyState(e);
            remove = true; break;
          }
        }
        if(!remove&&!isCoopMode){for(var cgj=0;cgj<civilianNPCs.length;cgj++){var armedCivilian=civilianNPCs[cgj];if(!armedCivilian.dead&&segmentDistanceSquared(armedCivilian.x,armedCivilian.y,b.prevX,b.prevY,b.x,b.y)<Math.pow(13+b.r,2)){var civilianShotWasAlive=armedCivilian.hp>0;armedCivilian.hp=(armedCivilian.hp||75)-45;armedCivilian.panic=3;armedCivilian.dir=Math.atan2(armedCivilian.y-b.y,armedCivilian.x-b.x);if(civilianShotWasAlive&&armedCivilian.hp<=0){armedCivilian.dead=true;raiseWanted(1,true);addFloatText(armedCivilian.x,armedCivilian.y-22,'+1 ⭐ РОЗЫСК','#ff5b5b');addParticles(armedCivilian.x,armedCivilian.y,'#b83b35',9,120);}remove=true;break;}}}
        if(!remove&&!isCoopMode){for(var pbi=policeUnits.length-1;pbi>=0;pbi--){var bulletCop=policeUnits[pbi];if(segmentDistanceSquared(bulletCop.x,bulletCop.y,b.prevX,b.prevY,b.x,b.y)<Math.pow(bulletCop.r+b.r,2)){bulletCop.hp=(bulletCop.hp||100)-45;addParticles(bulletCop.x,bulletCop.y,'#e74c3c',7,130);if(bulletCop.hp<=0){var killedCop=policeUnits.splice(pbi,1)[0];raiseWanted(1,true);addFloatText(killedCop.x,killedCop.y-22,'+1 ⭐ РОЗЫСК','#ff5b5b');}remove=true;break;}}}if(!remove&&!isCoopMode){for(var gj=0;gj<gangNPCs.length;gj++){var ge=gangNPCs[gj];if(ge.hp>0&&segmentDistanceSquared(ge.x,ge.y,b.prevX,b.prevY,b.x,b.y)<Math.pow(ge.r+b.r,2)){ge.hp-=45;ge.aggro=true;if(ge.hp<=0)ge.respawnAt=Date.now()+18000;addParticles(ge.x,ge.y,'#e74c3c',8,150);remove=true;break;}}}
        if (!remove && isCoopMode && socket && socket.connected) {
          for (var rid in remotePlayers) {
            var rpBullet = remotePlayers[rid];
            if (rpBullet.x !== undefined && rpBullet.hp > 0 && segmentDistanceSquared(rpBullet.x,rpBullet.y,b.prevX,b.prevY,b.x,b.y) < 324) {
              socket.emit('playerDamage', { targetId:rid, kind:'bullet', impactX:b.x, impactY:b.y });
              remove = true; break;
            }
          }
        }
        if (!remove && collidesWithBuilding(b.x, b.y, b.r)) remove = true;
      }
      if (remove) bullets.splice(i, 1);
    }

    for (var i = 0; i < chests.length; i++) {
      var c = chests[i];
      if (c.opened && c.respawnAt && Date.now() >= c.respawnAt && !c.rare) { c.opened = false; c.respawnAt = 0; }
    }

    for (var i = groundCoins.length - 1; i >= 0; i--) {
      var c = groundCoins[i]; c.life -= dt;
      if (c.life <= 0) { groundCoins.splice(i, 1); continue; }
      var d = Math.hypot(c.x - player.x, c.y - player.y);
      if (d < 90 && alive && !inventory.mounted) {
        var a = Math.atan2(player.y - c.y, player.x - c.x);
        c.x += Math.cos(a) * 280 * dt; c.y += Math.sin(a) * 280 * dt;
        d = Math.hypot(c.x - player.x, c.y - player.y);
      }
      if (d < player.r + 14 && alive) {
        if (isCoopMode) requestCoopPickup('coin',c.x,c.y);
        else { save.coins += c.value; markDirty(); addFloatText(c.x,c.y-20,'+'+c.value,'#ffd700'); addParticles(c.x,c.y,'#ffd700',4,100); playCoin(); groundCoins.splice(i,1); }
      }
    }

    for (var i = 0; i < medkits.length; i++) {
      var m = medkits[i];
      if (!m.active) {
        if (m.respawnAt && Date.now() >= m.respawnAt) { m.active = true; m.respawnAt = 0; }
        continue;
      }
      if (!alive || inventory.mounted) continue;
      var d = Math.hypot(m.x - player.x, m.y - player.y);
      if (d < player.r + 20 && player.hp < player.maxHp) {
        if (isCoopMode) requestCoopPickup('medkit',m.x,m.y);
        else { var heal=Math.min(40,player.maxHp-player.hp);player.hp+=heal;addFloatText(m.x,m.y-20,'+'+heal+' HP','#2ecc71');addParticles(m.x,m.y,'#2ecc71',8,130);playHeal();m.active=false;m.respawnAt=Date.now()+MEDKIT_RESPAWN; }
      }
    }

    for(var ari=0;ari<armors.length;ari++){var arItem=armors[ari];if(!arItem.active){if(arItem.respawnAt&&Date.now()>=arItem.respawnAt){arItem.active=true;arItem.respawnAt=0;}continue;}if(!alive||inventory.mounted||player.armor>=100)continue;var ard=Math.hypot(arItem.x-player.x,arItem.y-player.y);if(ard<player.r+22){if(isCoopMode)requestCoopPickup('armor',arItem.x,arItem.y);else{player.armor=100;addFloatText(arItem.x,arItem.y-20,'🛡️ +100','#7dd3fc');addParticles(arItem.x,arItem.y,'#7dd3fc',10,130);playHeal();arItem.active=false;arItem.respawnAt=Date.now()+60000;}}}
    for (var i = floatTexts.length - 1; i >= 0; i--) {
      var ft = floatTexts[i]; ft.y += ft.vy * dt; ft.life -= dt;
      if (ft.life <= 0) floatTexts.splice(i, 1);
    }
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i]; p.x += p.vx * dt; p.y += p.vy * dt;
      p.vx *= 0.94; p.vy *= 0.94; p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    if (chatOpen) renderChatMessages();


  }

  // ============ АУРА ============
  function drawAuraGlow() {
    if (!save.currentAura || save.currentAura === 'none' || player.hp <= 0) return;
    var aura = getAura(save.currentAura);
    if (!aura || !aura.color) return;
    var t = Date.now() / 1000;
    var pulse = (Math.sin(t * 2.5) + 1) / 2;
    var gr = player.r + 18 + pulse * 12;
    var grad = ctx.createRadialGradient(player.x, player.y, 0, player.x, player.y, gr);
    grad.addColorStop(0, hexToRgba(aura.color, 0.4));
    grad.addColorStop(0.6, hexToRgba(aura.color, 0.12));
    grad.addColorStop(1, hexToRgba(aura.color, 0));
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(player.x, player.y, gr, 0, Math.PI * 2); ctx.fill();
  }
  function drawAuraParticles() {
    if (!save.currentAura || save.currentAura === 'none' || player.hp <= 0) return;
    var aura = getAura(save.currentAura);
    if (!aura || !aura.color) return;
    var t = Date.now() / 1000;
    if (aura.id === 'fire') {
      for (var i = 0; i < 8; i++) {
        var ph = ((t * 1.5 + i * 0.8) % 1);
        var px = player.x + Math.sin(t * 3 + i * 2) * (player.r * 0.7);
        var py = player.y + player.r - ph * 35;
        ctx.fillStyle = i % 2 === 0 ? aura.color : aura.color2;
        ctx.globalAlpha = (1 - ph) * 0.9;
        ctx.beginPath(); ctx.arc(px, py, 4 - ph * 3, 0, Math.PI * 2); ctx.fill();
      }
    } else if (aura.id === 'ice') {
      for (var i = 0; i < 6; i++) {
        var a = t * 1.5 + i * Math.PI / 3;
        var r = player.r + 18;
        var px = player.x + Math.cos(a) * r, py = player.y + Math.sin(a) * r;
        ctx.fillStyle = aura.color; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.arc(px, py, 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = aura.color2;
        ctx.beginPath(); ctx.arc(px, py, 1.5, 0, Math.PI * 2); ctx.fill();
      }
    } else if (aura.id === 'nature') {
      for (var i = 0; i < 8; i++) {
        var a = t * 1.2 + i * Math.PI / 4;
        var r = player.r + 15 + Math.sin(t * 2 + i) * 4;
        var px = player.x + Math.cos(a) * r, py = player.y + Math.sin(a) * r;
        ctx.fillStyle = i % 2 === 0 ? aura.color : aura.color2;
        ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.ellipse(px, py, 3.5, 2, a + Math.PI/4, 0, Math.PI * 2); ctx.fill();
      }
    } else if (aura.id === 'magic') {
      for (var i = 0; i < 10; i++) {
        var a = t * 2 + i * Math.PI / 5;
        var r = player.r + 20 + Math.sin(t * 3 + i * 1.3) * 8;
        var px = player.x + Math.cos(a) * r, py = player.y + Math.sin(a) * r;
        ctx.fillStyle = i % 2 === 0 ? aura.color : aura.color2;
        ctx.globalAlpha = (Math.sin(t * 5 + i * 1.7) + 1) / 2;
        drawStar(px, py, 4, 2, 4); ctx.fill();
      }
    } else if (aura.id === 'golden') {
      for (var i = 0; i < 12; i++) {
        var a = t * 0.5 + i * Math.PI / 6;
        var ir = player.r + 6, or = player.r + 24 + Math.sin(t * 2 + i) * 5;
        ctx.strokeStyle = aura.color;
        ctx.globalAlpha = 0.5 + Math.sin(t * 3 + i) * 0.25;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(player.x + Math.cos(a) * ir, player.y + Math.sin(a) * ir);
        ctx.lineTo(player.x + Math.cos(a) * or, player.y + Math.sin(a) * or);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  // ============ HUD ПИЛЮЛИ ============
  function drawPill(x, y, w, h, text, color) {
    var accent=color||'#dce7ed',radius=Math.min(9,h/2),grad=ctx.createLinearGradient(x,y,x,y+h);
    grad.addColorStop(0,'rgba(22,29,38,.97)');grad.addColorStop(.55,'rgba(11,16,23,.96)');grad.addColorStop(1,'rgba(5,9,14,.97)');
    ctx.save();ctx.shadowColor='rgba(0,0,0,.34)';ctx.shadowBlur=5;ctx.shadowOffsetY=2;
    ctx.fillStyle=grad;roundRect(x,y,w,h,radius);ctx.fill();ctx.shadowBlur=0;ctx.shadowOffsetY=0;
    ctx.strokeStyle='rgba(220,232,242,.2)';ctx.lineWidth=1;roundRect(x+.5,y+.5,w-1,h-1,radius);ctx.stroke();
    ctx.fillStyle='rgba(255,255,255,.055)';roundRect(x+5,y+2,Math.max(1,w-10),1,1);ctx.fill();
    ctx.fillStyle=accent;roundRect(x+2,y+4,3,h-8,1.5);ctx.fill();
    ctx.fillStyle='#edf2f5';ctx.font=W<380?'bold 9px sans-serif':W<480?'bold 9.5px sans-serif':'bold 10px sans-serif';
    ctx.textAlign='left';ctx.textBaseline='middle';ctx.beginPath();ctx.rect(x+8,y+1,w-12,h-2);ctx.clip();
    ctx.fillText(text,x+9,y+h/2+1,Math.max(10,w-17));ctx.restore();ctx.textBaseline='alphabetic';
  }
  function isCampaignFacilitySafeZone(){if(isCoopMode)return false;var radius=210;return Math.hypot(player.x-HOSPITAL_POINT.x,player.y-HOSPITAL_POINT.y)<radius||Math.hypot(player.x-POLICE_STATION_POINT.x,player.y-POLICE_STATION_POINT.y)<radius;}
  function applyLocalDamage(amount){if(inventory&&inventory.mounted)return 0;if(isCampaignFacilitySafeZone()||isInCampaignHomeSafeZone(player.x,player.y))return 0;var hit=Math.max(0,Number(amount)||0),absorbed=Math.min(player.armor||0,hit);player.armor=Math.max(0,(player.armor||0)-absorbed);var hpDamage=hit-absorbed;if(hpDamage>0)player.hp=Math.max(0,player.hp-hpDamage);if(absorbed>0)addFloatText(player.x,player.y-28,'🛡️ -'+Math.round(absorbed),'#7dd3fc');return hpDamage;}
  function drawHUD() {
    if(campaignActive()){drawPill(10,82,Math.min(150,W-20),21,'🍗 Сытость '+Math.round(campaignHunger)+'%','#e9c879');drawPill(10,106,Math.min(150,W-20),21,'⭐ Авторитет '+campaignAuthority,'#ffb4b4');}
    var compactHud=W<480;
    var pw=W<380?70:(compactHud?78:88), ph=compactHud?20:22, gap=3, x0=compactHud?8:10, y0=compactHud?8:10;
    {var stars='';for(var ws=0;ws<5;ws++)stars+=ws<wantedLevel?'★':'☆';drawPill(x0,campaignActive()?130:(y0+ph*2+gap*2),pw*2+gap,ph,'🚨 РОЗЫСК '+stars,wantedLevel===5?'#ff5555':'#aeb7c2');}
    // 1: HP | Coins
    drawPill(x0, y0, pw, ph, '❤️ ' + Math.floor(player.hp) + '/' + player.maxHp,
      player.hp < 30 ? '#ff6b6b' : '#ffb3b3');
    drawPill(x0 + (pw+gap)*2, y0, pw, ph, '🛡️ ' + Math.floor(player.armor||0) + '/100', (player.armor||0)>0?'#7dd3fc':'#9aa4ad');
    drawPill(x0 + pw + gap, y0, pw, ph, '💵 ' + formatCash(save.coins), '#78df9a');
    // 2: Ammo | Time
    var y2 = y0 + ph + gap;
    var weaponHudText=inventory.selected===-1?'✋ ПУСТО':inventory.selected===1?'🔫 '+player.ammo:inventory.selected===0?'🪓 БИТА':inventory.selected===6?'💣 '+inventory.grenades:inventory.selected===7?'🔥 '+inventory.molotovs:inventory.selected===3?'🚬 СИГАРЕТА':inventory.selected===2?'🚗 ТРАНСПОРТ':'✋ ПУСТО';
    drawPill(x0, y2, pw, ph, weaponHudText, '#b3d9ff');
    var tColor = getBrightness() > 0.4 ? '#ffe066' : '#88aaff';
    drawPill(x0 + pw + gap, y2, pw, ph, getTimeIcon() + ' ' + formatGameTime() + ' ' + getTimeOfDayLabel(), tColor);
    // 3: Weather | (Coords / Room)
    var y3 = y2 + ph + gap;
    var wIcon = currentWeather === 'rain' ? '🌧' : currentWeather === 'storm' ? '⛈' : currentWeather === 'fog' ? '🌫' : '☀';
    drawPill(x0, y3, pw, ph, wIcon + ' ' + getWeatherName(), '#cce0ff');
    var rT = null, rC = null;
    if (save.settings.showCoords) { rT = '📍 ' + Math.round(player.x) + ',' + Math.round(player.y); rC = '#e0e0e0'; }
    else if (isCoopMode && currentRoomId) {
      var cnt = 1; for (var _id in remotePlayers) cnt++;
      rT = '👥 ' + currentRoomId + ' (' + cnt + ')'; rC = '#7dd3fc';
    }
    if (rT) drawPill(x0 + pw + gap, y3, pw, ph, rT, rC);
    // 4: room if both coords and room
    var yEnd = y3 + ph;
    if (isCoopMode && currentRoomId && save.settings.showCoords) {
      var cnt2 = 1; for (var _i in remotePlayers) cnt2++;
      var y4 = y3 + ph + gap;
      drawPill(x0, y4, pw * 2 + gap, ph, '👥 ' + currentRoomId + ' · ' + cnt2 + ' игр.', '#7dd3fc');
      yEnd = y4 + ph;
    }
    if (adminState.godMode) drawPill(x0, yEnd + gap, pw * 2 + gap, ph, '🛡 Бессмертие', '#00ff88');
    if (inventory.mounted) drawPill(x0, yEnd + gap + (adminState.godMode?ph+gap:0), pw*2+gap, ph, inventory.mounted==='bicycle'?'🚲 Велосипед · скорость':inventory.mounted==='bike'?'🏍️ Мотоцикл · скорость':'🚗 Машина · скорость', '#ffe08a');
  }

  function draw() {
    // Восстанавливаем чистое состояние Canvas перед каждым кадром: сторонний эффект не должен оставлять чёрные следы в HUD.
    var frameDpr=currentCanvasDpr||1;ctx.setTransform(frameDpr,0,0,frameDpr,0,0);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;ctx.filter='none';ctx.textBaseline='alphabetic';ctx.textAlign='left';
    updateCampaignHintUI();
    ctx.fillStyle = currentWeather==='snow'?'#71818a':currentWeather==='sand'?'#927b4f':'#777875'; ctx.fillRect(0, 0, W, H);
    // Фактура городского покрытия: повторяемая разметка кварталов без тяжёлых текстурных файлов.
    ctx.save();ctx.globalAlpha=.22;var groundStep=96,gx0=Math.floor(camera.x/groundStep)*groundStep,gy0=Math.floor(camera.y/groundStep)*groundStep;for(var gty=gy0;gty<camera.y+H+groundStep;gty+=groundStep){for(var gtx=gx0;gtx<camera.x+W+groundStep;gtx+=groundStep){var gh=Math.abs(Math.sin(gtx*12.9898+gty*78.233)*43758.5453)%1;ctx.fillStyle=gh>.66?'#a09b8b':gh>.32?'#555b59':'#30383a';ctx.globalAlpha=.055+gh*.055;ctx.fillRect(gtx+5,gty+5,groundStep-10,groundStep-10);ctx.globalAlpha=.13;ctx.fillStyle='#d4cbb5';ctx.fillRect(gtx+12,gty+12,1,1);ctx.fillRect(gtx+groundStep-18,gty+groundStep-24,2,2);}}ctx.restore();
    if(currentWeather==='snow'||currentWeather==='sand'){ctx.save();for(var wxp=0;wxp<Math.min(90,Math.floor(W*H/8500));wxp++){var drift=(Date.now()/(currentWeather==='snow'?35:15)+wxp*73)%(W+40),wy=(wxp*97+Date.now()/(currentWeather==='snow'?55:28))%(H+20);ctx.globalAlpha=currentWeather==='snow'?.65:.28;ctx.fillStyle=currentWeather==='snow'?'#f4fbff':'#e5c58a';ctx.beginPath();ctx.arc(drift-20,wy,currentWeather==='snow'?1.5:2,0,Math.PI*2);ctx.fill();}ctx.restore();}
    ctx.save(); ctx.translate(-camera.x, -camera.y);
    updateWorldStreaming();
    // ГОРОД: асфальтовые магистрали, тротуары и разметка.
    var cityRoads=TRAFFIC_ROADS;
    for(var cri=0;cri<cityRoads.length;cri++){
      var road=cityRoads[cri];
      if(road>camera.x-180&&road<camera.x+W+180){
        ctx.fillStyle='#77756f';ctx.fillRect(road-82,0,164,WORLD_H);ctx.fillStyle='#343638';ctx.fillRect(road-65,0,130,WORLD_H);ctx.fillStyle='rgba(220,210,180,.28)';for(var csy=Math.max(0,Math.floor((camera.y-180)/360)*360+road%360);csy<Math.min(WORLD_H,camera.y+H+180);csy+=360){ctx.fillRect(road-78,csy,10,42);ctx.fillRect(road+68,csy,10,42);}
        ctx.fillStyle='#b9b5a8';ctx.fillRect(road-82,0,8,WORLD_H);ctx.fillRect(road+74,0,8,WORLD_H);
        ctx.fillStyle='rgba(235,220,160,.8)';for(var rmy=Math.max(0,Math.floor((camera.y-180)/92)*92);rmy<Math.min(WORLD_H,camera.y+H+180);rmy+=92)ctx.fillRect(road-2,rmy,4,42);
        ctx.fillStyle='rgba(238,232,210,.62)';for(var rlane=Math.max(0,Math.floor((camera.y-180)/190)*190);rlane<Math.min(WORLD_H,camera.y+H+180);rlane+=190){ctx.fillRect(road-43,rlane,2,68);ctx.fillRect(road+41,rlane,2,68);}
        ctx.fillStyle='rgba(35,38,38,.22)';ctx.fillRect(road-66,0,2,WORLD_H);ctx.fillRect(road+64,0,2,WORLD_H);
        ctx.fillStyle='rgba(250,230,177,.18)';for(var seam=Math.max(0,Math.floor((camera.y-180)/72)*72+road%72);seam<Math.min(WORLD_H,camera.y+H+180);seam+=72){ctx.fillRect(road-81,seam,7,1);ctx.fillRect(road+75,seam,7,1);}
      }
      if(road>camera.y-180&&road<camera.y+H+180){
        ctx.fillStyle='#77756f';ctx.fillRect(0,road-82,WORLD_W,164);ctx.fillStyle='#343638';ctx.fillRect(0,road-65,WORLD_W,130);ctx.fillStyle='rgba(220,210,180,.28)';for(var csx=Math.max(0,Math.floor((camera.x-180)/360)*360+road%360);csx<Math.min(WORLD_W,camera.x+W+180);csx+=360){ctx.fillRect(csx,road-78,42,10);ctx.fillRect(csx,road+68,42,10);}
        ctx.fillStyle='#b9b5a8';ctx.fillRect(0,road-82,WORLD_W,8);ctx.fillRect(0,road+74,WORLD_W,8);
        ctx.fillStyle='rgba(235,220,160,.8)';for(var rmx=Math.max(0,Math.floor((camera.x-180)/92)*92);rmx<Math.min(WORLD_W,camera.x+W+180);rmx+=92)ctx.fillRect(rmx,road-2,42,4);
        ctx.fillStyle='rgba(238,232,210,.62)';for(var rlaneX=Math.max(0,Math.floor((camera.x-180)/190)*190);rlaneX<Math.min(WORLD_W,camera.x+W+180);rlaneX+=190){ctx.fillRect(rlaneX,road-43,68,2);ctx.fillRect(rlaneX,road+41,68,2);}
        ctx.fillStyle='rgba(35,38,38,.22)';ctx.fillRect(0,road-66,WORLD_W,2);ctx.fillRect(0,road+64,WORLD_W,2);
        ctx.fillStyle='rgba(250,230,177,.18)';for(var seamX=Math.max(0,Math.floor((camera.x-180)/72)*72+road%72);seamX<Math.min(WORLD_W,camera.x+W+180);seamX+=72){ctx.fillRect(seamX,road-81,1,7);ctx.fillRect(seamX,road+75,1,7);}
      }
    }
    // Загородная объездная дорога на восточной окраине. Не добавляем её в TRAFFIC_ROADS,
     // чтобы не менять логику городского трафика и светофоров.
     if(!isCoopMode&&camera.x<13300&&camera.x+W>13100&&camera.y<8500&&camera.y+H>2450){
       ctx.fillStyle='#8a8069';ctx.fillRect(13148,2500,104,5900);ctx.fillStyle='#5e625c';ctx.fillRect(13162,2500,76,5900);ctx.fillStyle='#34383a';ctx.fillRect(13170,2500,60,5900);
       ctx.fillStyle='rgba(232,226,205,.82)';ctx.fillRect(13172,2500,3,5900);ctx.fillRect(13225,2500,3,5900);ctx.fillStyle='rgba(239,205,105,.88)';for(var countyDash=2540;countyDash<8390;countyDash+=92)ctx.fillRect(13198,countyDash,4,48);
       ctx.fillStyle='#8a8069';[3900,6100,8200].forEach(function(y){ctx.fillRect(13148,y-54,104,108);});ctx.fillStyle='#34383a';[3900,6100,8200].forEach(function(y){ctx.fillRect(13170,y-38,60,76);});
       if(camera.x<13350&&camera.x+W>13000&&camera.y<3150&&camera.y+H>2700){ctx.fillStyle='#31533f';ctx.fillRect(13060,2780,118,42);ctx.strokeStyle='#d5c79d';ctx.lineWidth=2;ctx.strokeRect(13060,2780,118,42);ctx.fillStyle='#f0e5c4';ctx.font='bold 14px Arial';ctx.textAlign='center';ctx.fillText('COUNTY RD 12',13119,2807);}
     }
       // Новая сельская ветка: от County Rd 12 к небольшой ферме на юго-западе.
       if(!isCoopMode&&camera.x<13350&&camera.x+W>12000&&camera.y<10300&&camera.y+H>8200){
       ctx.save();ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#8a8069';ctx.lineWidth=104;ctx.beginPath();ctx.moveTo(13200,8390);ctx.bezierCurveTo(13120,8600,12890,8780,12630,8870);ctx.bezierCurveTo(12450,8935,12300,8990,12160,9040);ctx.bezierCurveTo(12300,9160,12320,9430,12280,9600);ctx.bezierCurveTo(12240,9840,12140,10050,12000,10200);ctx.stroke();ctx.strokeStyle='#5e625c';ctx.lineWidth=76;ctx.stroke();ctx.strokeStyle='#34383a';ctx.lineWidth=60;ctx.stroke();ctx.strokeStyle='rgba(232,226,205,.72)';ctx.lineWidth=3;ctx.setLineDash([26,30]);ctx.beginPath();ctx.moveTo(13200,8390);ctx.bezierCurveTo(13120,8600,12890,8780,12630,8870);ctx.bezierCurveTo(12450,8935,12300,8990,12160,9040);ctx.bezierCurveTo(12300,9160,12320,9430,12280,9600);ctx.bezierCurveTo(12240,9840,12140,10050,12000,10200);ctx.stroke();ctx.setLineDash([]);ctx.restore();
     }
     // WESTERN FREEWAY: отдельная скоростная дорога с разделёнными проезжими частями и одним городским съездом.
     if(!isCoopMode&&camera.x<1580&&camera.x+W>430&&camera.y<13080&&camera.y+H>1450){
       ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
       // Обочины и бетонное основание двух направлений.
       [560,700].forEach(function(fx){ctx.strokeStyle='#8c8a80';ctx.lineWidth=62;ctx.beginPath();ctx.moveTo(fx,1650);ctx.lineTo(fx,12800);ctx.stroke();ctx.strokeStyle='#34383a';ctx.lineWidth=48;ctx.stroke();ctx.strokeStyle='rgba(232,226,205,.72)';ctx.lineWidth=2;ctx.setLineDash([34,30]);ctx.beginPath();ctx.moveTo(fx,1680);ctx.lineTo(fx,12770);ctx.stroke();ctx.setLineDash([]);});
       // Центральный разделитель и отражающие маркеры.
       ctx.strokeStyle='#b8b2a1';ctx.lineWidth=13;ctx.beginPath();ctx.moveTo(630,1650);ctx.lineTo(630,12800);ctx.stroke();ctx.strokeStyle='#e8dba9';ctx.lineWidth=3;for(var fwY=Math.max(1680,Math.floor((camera.y-180)/150)*150);fwY<Math.min(12800,camera.y+H+180);fwY+=150){ctx.fillRect(625,fwY,3,42);}
       // Длинная развязка соединяет обе стороны скоростной дороги с West Side.
       ctx.strokeStyle='#8c8a80';ctx.lineWidth=58;ctx.beginPath();ctx.moveTo(700,5350);ctx.bezierCurveTo(900,5350,1040,5480,1160,5650);ctx.bezierCurveTo(1240,5770,1320,5800,1400,5800);ctx.stroke();ctx.beginPath();ctx.moveTo(560,6250);ctx.bezierCurveTo(820,6250,1020,6150,1140,5980);ctx.bezierCurveTo(1240,5840,1320,5800,1400,5800);ctx.stroke();
       ctx.strokeStyle='#34383a';ctx.lineWidth=43;ctx.beginPath();ctx.moveTo(700,5350);ctx.bezierCurveTo(900,5350,1040,5480,1160,5650);ctx.bezierCurveTo(1240,5770,1320,5800,1400,5800);ctx.stroke();ctx.beginPath();ctx.moveTo(560,6250);ctx.bezierCurveTo(820,6250,1020,6150,1140,5980);ctx.bezierCurveTo(1240,5840,1320,5800,1400,5800);ctx.stroke();
       ctx.strokeStyle='rgba(239,205,105,.9)';ctx.lineWidth=3;ctx.setLineDash([24,26]);ctx.beginPath();ctx.moveTo(700,5350);ctx.bezierCurveTo(900,5350,1040,5480,1160,5650);ctx.bezierCurveTo(1240,5770,1320,5800,1400,5800);ctx.stroke();ctx.beginPath();ctx.moveTo(560,6250);ctx.bezierCurveTo(820,6250,1020,6150,1140,5980);ctx.bezierCurveTo(1240,5840,1320,5800,1400,5800);ctx.stroke();ctx.setLineDash([]);
       // Надпись направления и километровые столбики.
       if(camera.x<980&&camera.x+W>420&&camera.y<2500&&camera.y+H>1600){ctx.fillStyle='#263f35';ctx.fillRect(760,1780,190,54);ctx.strokeStyle='#d9c99a';ctx.lineWidth=2;ctx.strokeRect(760,1780,190,54);ctx.fillStyle='#f4edcf';ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.fillText('WEST FREEWAY',855,1803);ctx.font='11px Arial';ctx.fillText('EXIT 5  ·  DOWNTOWN',855,1822);}
       ctx.restore();
     }
     // Внутриквартальные проезды, тротуары и короткие переулки.
    if(!isCoopMode){
      for(var ri=0;ri<TRAFFIC_ROADS.length-1;ri++){
        var roadA=TRAFFIC_ROADS[ri]+720,roadB=TRAFFIC_ROADS[ri]+1460;
        [roadA,roadB].forEach(function(rx){if(rx>camera.x-90&&rx<camera.x+W+90){ctx.fillStyle='#77756f';ctx.fillRect(rx-38,0,76,WORLD_H);ctx.fillStyle='#3c3e3d';ctx.fillRect(rx-29,0,58,WORLD_H);ctx.fillStyle='#aaa69a';ctx.fillRect(rx-38,0,5,WORLD_H);ctx.fillRect(rx+33,0,5,WORLD_H);}});
        [roadA,roadB].forEach(function(ry){if(ry>camera.y-90&&ry<camera.y+H+90){ctx.fillStyle='#77756f';ctx.fillRect(0,ry-38,WORLD_W,76);ctx.fillStyle='#3c3e3d';ctx.fillRect(0,ry-29,WORLD_W,58);ctx.fillStyle='#aaa69a';ctx.fillRect(0,ry-38,WORLD_W,5);ctx.fillRect(0,ry+33,WORLD_W,5);}});
      }
    }
    // Пешеходные переходы и светофоры на каждом крупном перекрёстке.
    for(var sx=0;sx<TRAFFIC_ROADS.length;sx++)for(var sy=0;sy<TRAFFIC_ROADS.length;sy++){var ix=TRAFFIC_ROADS[sx],iy=TRAFFIC_ROADS[sy];if(ix<camera.x-180||ix>camera.x+W+180||iy<camera.y-180||iy>camera.y+H+180)continue;ctx.fillStyle='rgba(245,245,230,.78)';for(var stripe=0;stripe<6;stripe++){ctx.fillRect(ix-48+stripe*16,iy-78,8,25);ctx.fillRect(ix-48+stripe*16,iy+53,8,25);ctx.fillRect(ix-78,iy-48+stripe*16,25,8);ctx.fillRect(ix+53,iy-48+stripe*16,25,8);}var phase=trafficSignalPhase(ix,iy),hGreen=phase==='horizontal',vGreen=phase==='vertical';ctx.save();ctx.fillStyle='#24282b';ctx.fillRect(ix-93,iy-96,13,39);ctx.fillRect(ix+80,iy+57,13,39);ctx.fillStyle=hGreen?'#35df72':'#e34a40';ctx.beginPath();ctx.arc(ix-86,iy-83,4,0,Math.PI*2);ctx.fill();ctx.fillStyle=vGreen?'#35df72':'#e34a40';ctx.beginPath();ctx.arc(ix+86,iy+70,4,0,Math.PI*2);ctx.fill();ctx.restore();}
    if(!isCoopMode&&camera.x<14000&&camera.y<2350&&camera.x+W>8200&&camera.y+H>0){
      ctx.fillStyle='#263f2d';ctx.fillRect(8200,0,WORLD_W-8200,2350);
      // Подлесок и неровные пятна земли создают отдельный природный биом.
      for(var fpatch=0;fpatch<95;fpatch++){var fpx=8350+(fpatch*617)%5550,fpy=70+(fpatch*283)%2180;ctx.fillStyle=fpatch%3?'rgba(75,105,58,.22)':'rgba(13,31,24,.25)';ctx.beginPath();ctx.ellipse(fpx,fpy,45+(fpatch%5)*13,24+(fpatch%4)*9,(fpatch%7)*.3,0,Math.PI*2);ctx.fill();}
      // Старая грунтовая дорога петляет между деревьями к пещере.
      ctx.strokeStyle='#806f50';ctx.lineWidth=82;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(8200,2180);ctx.bezierCurveTo(8750,2010,8600,1760,9180,1640);ctx.bezierCurveTo(9900,1500,10020,1180,9650,650);ctx.stroke();
      ctx.strokeStyle='rgba(190,166,120,.22)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(8200,2180);ctx.bezierCurveTo(8750,2010,8600,1760,9180,1640);ctx.bezierCurveTo(9900,1500,10020,1180,9650,650);ctx.stroke();
      // Лесной фон перекрывает базовую сетку: восстанавливаем все активные городские оси и квартальные проезды, включая продолжение пограничной улицы.
      var forestVerticalRoads=[],forestHorizontalRoads=[];
      TRAFFIC_ROADS.forEach(function(v,i){
        forestVerticalRoads.push({x:v,major:true});
        forestHorizontalRoads.push({y:v,major:true});
        if(i<TRAFFIC_ROADS.length-1){
          forestVerticalRoads.push({x:v+720,major:false},{x:v+1460,major:false});
          forestHorizontalRoads.push({y:v+720,major:false},{y:v+1460,major:false});
        }
      });
      forestVerticalRoads=forestVerticalRoads.filter(function(r){return r.x+(r.major?82:38)>8200&&r.x-(r.major?82:38)<WORLD_W;});
      forestHorizontalRoads=forestHorizontalRoads.filter(function(r){return r.y+(r.major?82:38)>0&&r.y-(r.major?82:38)<2350;});
      ctx.save();ctx.beginPath();ctx.rect(8200,0,WORLD_W-8200,2350);ctx.clip();
      forestVerticalRoads.forEach(function(r){
        if(r.x<camera.x-100||r.x>camera.x+W+100)return;
        var outer=r.major?164:76,inner=r.major?130:58,edge=r.major?8:5;
        ctx.fillStyle='#77756f';ctx.fillRect(r.x-outer/2,0,outer,2350);
        ctx.fillStyle=r.major?'#343638':'#3c3e3d';ctx.fillRect(r.x-inner/2,0,inner,2350);
        ctx.fillStyle=r.major?'#b9b5a8':'#aaa69a';ctx.fillRect(r.x-outer/2,0,edge,2350);ctx.fillRect(r.x+outer/2-edge,0,edge,2350);
        if(r.major){ctx.fillStyle='rgba(235,220,160,.8)';for(var fvy=Math.max(0,Math.floor((camera.y-180)/92)*92);fvy<Math.min(2350,camera.y+H+180);fvy+=92)ctx.fillRect(r.x-2,fvy,4,42);}
      });
      forestHorizontalRoads.forEach(function(r){
        if(r.y<camera.y-100||r.y>camera.y+H+100)return;
        var outer=r.major?164:76,inner=r.major?130:58,edge=r.major?8:5;
        ctx.fillStyle='#77756f';ctx.fillRect(8200,r.y-outer/2,WORLD_W-8200,outer);
        ctx.fillStyle=r.major?'#343638':'#3c3e3d';ctx.fillRect(8200,r.y-inner/2,WORLD_W-8200,inner);
        ctx.fillStyle=r.major?'#b9b5a8':'#aaa69a';ctx.fillRect(8200,r.y-outer/2,WORLD_W-8200,edge);ctx.fillRect(8200,r.y+outer/2-edge,WORLD_W-8200,edge);
        if(r.major){ctx.fillStyle='rgba(235,220,160,.8)';for(var fhx=Math.max(8200,Math.floor((camera.x-180)/92)*92);fhx<Math.min(WORLD_W,camera.x+W+180);fhx+=92)ctx.fillRect(fhx,r.y-2,42,4);}
      });
      // Переходы на каждом пересечении восстановленных дорог.
      forestVerticalRoads.forEach(function(vr){forestHorizontalRoads.forEach(function(hr){
        if(vr.x<camera.x-180||vr.x>camera.x+W+180||hr.y<camera.y-180||hr.y>camera.y+H+180)return;
        var vh=vr.major?65:29,hh=hr.major?65:29;
        ctx.fillStyle='rgba(245,245,230,.78)';
        for(var fs=0;fs<5;fs++){
          var crossX=vr.x-vh+8+fs*((vh*2-16)/5),crossY=hr.y-hh+8+fs*((hh*2-16)/5);
          ctx.fillRect(crossX,hr.y-hh-20,7,18);ctx.fillRect(crossX,hr.y+hh+2,7,18);
          ctx.fillRect(vr.x-vh-20,crossY,18,7);ctx.fillRect(vr.x+vh+2,crossY,18,7);
        }
      });});
      ctx.restore();
      window.__AH_FOREST_ROAD_AXES__={vertical:forestVerticalRoads.map(function(r){return r.x;}).sort(function(a,b){return a-b;}),horizontal:forestHorizontalRoads.map(function(r){return r.y;}).sort(function(a,b){return a-b;})};
      window.__AH_FOREST_ROAD_RENDER_VERSION__=3;
    }
    if(WORLD_W>10000&&camera.x<13850&&camera.y<13300&&camera.x+W>9800&&camera.y+H>9200){ctx.fillStyle='rgba(20,35,42,.16)';ctx.fillRect(9800,9300,3900,3600);ctx.fillStyle='#d3d9d2';ctx.font='bold 30px sans-serif';ctx.textAlign='center';ctx.fillText('ПРОМЫШЛЕННЫЙ РАЙОН · ПОРТ',11750,9380);ctx.textAlign='left';}
    // Неоновые ориентиры и вывески города — только оформление карты.
    function vegasSign(x,y,w,label,color){
      if(x<camera.x-180||x>camera.x+W+180||y<camera.y-100||y>camera.y+H+100)return;
      ctx.save();ctx.fillStyle='rgba(8,13,18,.86)';ctx.strokeStyle=color;ctx.lineWidth=3;ctx.shadowColor=color;ctx.shadowBlur=15;ctx.fillRect(x-w/2,y-22,w,44);ctx.strokeRect(x-w/2,y-22,w,44);ctx.shadowBlur=0;ctx.fillStyle=color;ctx.font='bold 19px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,x,y);ctx.restore();
    }
    // Крупные плавающие рекламные таблички удалены; вывески должны быть частью фасадов.\n    if(singleCampaignActive&&!isCoopMode&&inView(5450,4960,130)){ctx.save();ctx.fillStyle='#252b2d';ctx.fillRect(5412,4928,76,58);ctx.fillStyle='#4b5557';ctx.fillRect(5418,4934,64,46);ctx.fillStyle='#b9c7c7';ctx.fillRect(5430,4934,40,4);ctx.fillStyle='#e7d28a';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.fillText('GARAGE',5350,4922);ctx.restore();}
    var streamParkedCars=worldStreamVisible('cityParkedCars');for(var pci=0;pci<streamParkedCars.length;pci++){var pc=streamParkedCars[pci];if(pc.stolen||!inView(pc.x,pc.y,45))continue;drawDirectionalVehicle(pc.x,pc.y,pc.dir,pc.type||'car',pc.modelId);}
    var streamStreetProps=worldStreamVisible('cityStreetProps');for(var spi=0;spi<streamStreetProps.length;spi++){var sp=streamStreetProps[spi];if(!inView(sp.x,sp.y,30))continue;ctx.save();ctx.translate(sp.x,sp.y);ctx.rotate(sp.rot);if(sp.type==='lamp'){ctx.strokeStyle='#4b4d4d';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(0,5);ctx.lineTo(0,-17);ctx.lineTo(8,-20);ctx.stroke();ctx.fillStyle='#f7d98a';ctx.globalAlpha=.72;ctx.beginPath();ctx.arc(8,-19,4,0,Math.PI*2);ctx.fill();}else if(sp.type==='bench'){ctx.fillStyle='#76553b';ctx.fillRect(-10,-3,20,4);ctx.fillRect(-10,-8,20,3);ctx.fillStyle='#424242';ctx.fillRect(-8,1,3,6);ctx.fillRect(6,1,3,6);}else if(sp.type==='bin'){ctx.fillStyle='#456b60';ctx.fillRect(-5,-7,10,14);ctx.fillStyle='#263f38';ctx.fillRect(-6,-9,12,3);}else if(sp.type==='hydrant'){ctx.fillStyle='#b84537';ctx.fillRect(-4,-6,8,12);ctx.fillRect(-6,-3,12,3);ctx.fillRect(-3,-9,6,3);}else if(sp.type==='dumpster'){ctx.fillStyle='#294c43';ctx.fillRect(-11,-8,22,16);ctx.fillStyle='#476b5d';ctx.fillRect(-12,-10,24,4);ctx.fillStyle='#172c28';ctx.fillRect(-8,-5,16,10);}else if(sp.type==='mailbox'){ctx.fillStyle='#315d8a';ctx.fillRect(-6,-7,12,12);ctx.fillStyle='#1f3b59';ctx.fillRect(-7,-9,14,4);ctx.fillStyle='#d9e3df';ctx.fillRect(-3,-4,6,2);ctx.fillRect(-2,5,4,9);}else if(sp.type==='phone'){ctx.fillStyle='#26363a';ctx.fillRect(-9,-12,18,24);ctx.fillStyle='#83b8bc';ctx.fillRect(-6,-9,12,13);ctx.fillStyle='#d8c99e';ctx.fillRect(-3,6,6,3);}else if(sp.type==='vending'){ctx.fillStyle='#1e3c4a';ctx.fillRect(-8,-12,16,24);ctx.fillStyle='#6dc2d4';ctx.fillRect(-5,-9,10,12);ctx.fillStyle='#f0d477';ctx.fillRect(-4,6,8,3);}else if(sp.type==='busstop'){ctx.fillStyle='#424b4c';ctx.fillRect(-2,-14,4,28);ctx.fillStyle='#d5d0bd';ctx.fillRect(-10,-16,20,10);ctx.fillStyle='#3e6b83';ctx.fillRect(-7,-14,14,6);ctx.fillStyle='#76553b';ctx.fillRect(-12,4,24,4);}else if(sp.type==='planter'){ctx.fillStyle='#8c7657';ctx.fillRect(-10,-6,20,12);ctx.fillStyle='#426b43';ctx.beginPath();ctx.arc(0,-7,9,0,Math.PI*2);ctx.fill();ctx.fillStyle='#73945b';ctx.beginPath();ctx.arc(-4,-10,4,0,Math.PI*2);ctx.fill();}else if(sp.type==='bollard'){ctx.fillStyle='#d4c6a2';ctx.fillRect(-3,-7,6,14);ctx.fillStyle='#b74b40';ctx.fillRect(-3,-4,6,3);}else if(sp.type==='parking'){ctx.fillStyle='#505c5e';ctx.fillRect(-2,-11,4,22);ctx.fillStyle='#e6e2d2';ctx.fillRect(-7,-12,14,8);ctx.fillStyle='#3573a5';ctx.font='bold 7px Arial';ctx.textAlign='center';ctx.fillText('P',0,-6);}else if(sp.type==='trafficlight'){ctx.fillStyle='#303638';ctx.fillRect(-3,-17,6,34);ctx.fillStyle='#202527';ctx.fillRect(-7,-18,14,23);ctx.fillStyle=Math.floor(Date.now()/900)%3===0?'#e65345':'#713c37';ctx.beginPath();ctx.arc(0,-12,3,0,Math.PI*2);ctx.fill();ctx.fillStyle=Math.floor(Date.now()/900)%3===1?'#e7c34e':'#75653b';ctx.beginPath();ctx.arc(0,-5,3,0,Math.PI*2);ctx.fill();ctx.fillStyle=Math.floor(Date.now()/900)%3===2?'#66c77a':'#385d43';ctx.beginPath();ctx.arc(0,2,3,0,Math.PI*2);ctx.fill();}else if(sp.type==='streetSign'){ctx.fillStyle='#4b4d4a';ctx.fillRect(-2,-10,4,22);ctx.fillStyle='#285b49';ctx.fillRect(-13,-16,26,10);ctx.strokeStyle='#d9dfc9';ctx.lineWidth=1;ctx.strokeRect(-13,-16,26,10);ctx.fillStyle='#f0edda';ctx.font='bold 6px Arial';ctx.textAlign='center';ctx.fillText('ST',0,-9);}else if(sp.type==='newsbox'){ctx.fillStyle='#9b3d35';ctx.fillRect(-7,-10,14,20);ctx.fillStyle='#e9e2cd';ctx.fillRect(-5,-7,10,8);ctx.fillStyle='#333';ctx.fillRect(-4,3,8,2);ctx.fillStyle='#f5d78c';ctx.font='bold 5px Arial';ctx.textAlign='center';ctx.fillText('NEWS',0,-1);}else if(sp.type==='parkingMeter'){ctx.fillStyle='#4b5553';ctx.fillRect(-2,-4,4,16);ctx.fillStyle='#aeb8a9';ctx.beginPath();ctx.arc(0,-7,5,0,Math.PI*2);ctx.fill();ctx.fillStyle='#263a3a';ctx.fillRect(-3,-9,6,4);ctx.fillStyle='#e7d28a';ctx.fillRect(-1,-5,2,2);}else if(sp.type==='atm'){ctx.fillStyle='#263b48';ctx.fillRect(-9,-12,18,24);ctx.fillStyle='#7fc3c5';ctx.fillRect(-6,-8,12,7);ctx.fillStyle='#18252b';ctx.fillRect(-5,1,10,5);ctx.fillStyle='#d9bd73';ctx.fillRect(-2,8,4,2);}else if(sp.type==='barrier'){ctx.fillStyle='#e4d7b8';ctx.fillRect(-15,-5,30,10);ctx.fillStyle='#c44d3e';for(var br=0;br<4;br++)ctx.fillRect(-12+br*8,-5,4,10);ctx.fillStyle='#42494a';ctx.fillRect(-11,5,3,5);ctx.fillRect(8,5,3,5);}else{ctx.fillStyle='#6b6251';ctx.fillRect(-2,-9,4,18);ctx.fillStyle='#e2d6ae';ctx.fillRect(-9,-12,18,8);ctx.fillStyle='#343a3b';ctx.font='bold 5px Arial';ctx.textAlign='center';ctx.fillText('STOP',0,-6);}ctx.restore();}
    var streamLitter=worldStreamVisible('cityLitter');for(var cli=0;cli<streamLitter.length;cli++){var litter=streamLitter[cli];if(!inView(litter.x,litter.y,18))continue;ctx.save();ctx.translate(litter.x,litter.y);ctx.rotate(litter.rot);ctx.globalAlpha=.72;var ls=litter.scale;if(litter.type==='can'){ctx.fillStyle='#aeb8b5';ctx.fillRect(-3*ls,-2*ls,6*ls,4*ls);ctx.fillStyle='#e7e1c8';ctx.fillRect(-2*ls,-2.5*ls,4*ls,1*ls);}else if(litter.type==='paper'){ctx.fillStyle='#d9d2bd';ctx.fillRect(-5*ls,-3*ls,10*ls,6*ls);ctx.strokeStyle='#8c8a80';ctx.lineWidth=1;ctx.strokeRect(-5*ls,-3*ls,10*ls,6*ls);}else if(litter.type==='bag'){ctx.fillStyle='#5e6b62';ctx.beginPath();ctx.moveTo(-4*ls,-3*ls);ctx.lineTo(4*ls,-3*ls);ctx.lineTo(5*ls,4*ls);ctx.lineTo(-5*ls,4*ls);ctx.closePath();ctx.fill();}else if(litter.type==='box'){ctx.fillStyle='#98734d';ctx.fillRect(-5*ls,-4*ls,10*ls,8*ls);ctx.strokeStyle='#d2b58a';ctx.strokeRect(-5*ls,-4*ls,10*ls,8*ls);}else if(litter.type==='bottle'){ctx.fillStyle='#6b9b88';ctx.fillRect(-2*ls,-5*ls,4*ls,10*ls);ctx.fillRect(-1*ls,-7*ls,2*ls,2*ls);}else{ctx.fillStyle='#4b4c4a';ctx.fillRect(-4*ls,-3*ls,8*ls,6*ls);ctx.fillStyle='#a5a29a';ctx.fillRect(-3*ls,-2*ls,3*ls,2*ls);}ctx.restore();}
    for(var tci=0;tci<trafficCars.length;tci++){var tc=trafficCars[tci];if(!inView(tc.x,tc.y,55))continue;if(tc.crashTimer>0){ctx.save();ctx.globalAlpha=.75+Math.sin(Date.now()/130)*.2;ctx.fillStyle='#f0bd3d';ctx.beginPath();ctx.arc(tc.x+Math.cos(tc.dir+Math.PI/2)*17,tc.y+Math.sin(tc.dir+Math.PI/2)*17,4,0,Math.PI*2);ctx.fill();ctx.restore();if(Math.floor(Date.now()/220)%2===0){ctx.fillStyle='#aaa';ctx.globalAlpha=.28;ctx.beginPath();ctx.arc(tc.x,tc.y-20,8+Math.random()*5,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}}drawDirectionalVehicle(tc.x,tc.y,tc.dir,tc.type||'car',tc.modelId);}
    for(var tpi=0;tpi<trafficPolice.length;tpi++){var tpc=trafficPolice[tpi];if(!inView(tpc.x,tpc.y,60))continue;drawDirectionalVehicle(tpc.x,tpc.y,tpc.dir,'car',2);ctx.save();ctx.fillStyle=Math.floor(Date.now()/180)%2?'#e83e45':'#3e8be8';ctx.fillRect(tpc.x-5,tpc.y-17,10,4);ctx.restore();}
    if(campaignActive()&&campaignTaxi&&inView(campaignTaxi.x,campaignTaxi.y,90)){drawDirectionalVehicle(campaignTaxi.x,campaignTaxi.y,campaignTaxi.dir,'car',campaignTaxi.modelId);ctx.save();ctx.fillStyle='#f2d34f';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('TAXI',campaignTaxi.x,campaignTaxi.y-42);ctx.restore();}
    if(isCoopMode&&camera.x<9950&&camera.y<2200&&camera.x+W>8050&&camera.y+H>180){
      ctx.fillStyle='rgba(13,35,22,.20)';ctx.fillRect(8100,180,1850,1900);
      ctx.fillStyle='#d5dfc2';ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.fillText('ГОРОДСКОЙ ПАРК',9025,245);ctx.textAlign='left';
    }
    if(!isCoopMode){for(var gt=0;gt<gangTerritories.length;gt++){var turf=gangTerritories[gt],owner=GANGS.find(function(g){return g.id===turf.ownerId;})||GANGS[gt];if(turf.x>camera.x+W||turf.x+turf.w<camera.x||turf.y>camera.y+H||turf.y+turf.h<camera.y)continue;var districtName=turf.id==='red'?'SOUTH SIDE':turf.id==='blue'?'WEST BLOCK':'GOLDEN AVENUE';ctx.save();ctx.globalAlpha=.12;ctx.fillStyle=owner.color;ctx.beginPath();ctx.ellipse(turf.x+turf.w/2,turf.y+turf.h/2,turf.w*.46,turf.h*.46,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;ctx.fillStyle='#fff';ctx.strokeStyle='#000';ctx.lineWidth=4;ctx.font='bold 27px sans-serif';ctx.textAlign='center';ctx.strokeText(districtName,turf.x+turf.w/2,turf.y+54);ctx.fillText(districtName,turf.x+turf.w/2,turf.y+54);ctx.restore();}}
    if(campaignActive()){var activeMissionPoint=getCampaignMissionMapPoint(currentCampaignMission());if(activeMissionPoint&&inView(activeMissionPoint.x,activeMissionPoint.y,80)){ctx.save();var mpulse=15+Math.sin(Date.now()/240)*4;ctx.strokeStyle='#ffd34e';ctx.lineWidth=4;ctx.beginPath();ctx.arc(activeMissionPoint.x,activeMissionPoint.y,mpulse,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#ffe18a';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('MISSION',activeMissionPoint.x,activeMissionPoint.y-25);ctx.restore();}}
    if(!isCoopMode&&camera.x<14000&&camera.y<12200&&camera.x+W>9600&&camera.y+H>10800){ctx.save();ctx.fillStyle='#c9ad78';ctx.fillRect(9700,11100,4300,1050);ctx.fillStyle='rgba(255,235,190,.28)';for(var sand=0;sand<18;sand++)ctx.fillRect(9720+sand*235,11130,2,980);ctx.restore();}
    var streamLakes=worldStreamVisible('lakes');for(var ldi=0;ldi<streamLakes.length;ldi++){var lake=streamLakes[ldi];if(!inView(lake.x,lake.y,Math.max(lake.rx,lake.ry)+20))continue;ctx.save();ctx.fillStyle='#267fa8';ctx.strokeStyle='#8bd9e8';ctx.lineWidth=12;ctx.beginPath();ctx.ellipse(lake.x,lake.y,lake.rx+7,lake.ry+7,0,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.fillStyle='#2388b5';ctx.beginPath();ctx.ellipse(lake.x,lake.y,lake.rx,lake.ry,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='rgba(190,240,245,.45)';ctx.lineWidth=3;for(var wr=0;wr<3;wr++){ctx.beginPath();ctx.ellipse(lake.x,lake.y,lake.rx*(.35+wr*.18),lake.ry*(.35+wr*.18),0,0,Math.PI*2);ctx.stroke();}ctx.restore();}
    var streamLandmarks=worldStreamVisible('cityLandmarks');
    for(var lmi=0;lmi<streamLandmarks.length;lmi++){
      var lm=streamLandmarks[lmi],landmarkViewRadius=['estate','mall','industrial','airfield','port','apartments'].indexOf(lm.type)>=0?460:lm.type==='abandoned'?700:240;if(!inView(lm.x,lm.y,landmarkViewRadius))continue;ctx.save();ctx.translate(lm.x,lm.y);
      if(lm.type==='pier'){ctx.fillStyle='#5b4631';ctx.fillRect(-34,-20,420,150);ctx.fillStyle='#96724b';for(var pl=0;pl<20;pl++)ctx.fillRect(-30+pl*21,-16,17,142);ctx.fillStyle='#40352b';for(var po=0;po<9;po++){ctx.fillRect(-28+po*52,-25,9,165);ctx.fillRect(-28+po*52,115,9,45);}ctx.fillStyle='#f2d48a';for(var la=0;la<4;la++){ctx.beginPath();ctx.arc(20+la*112,-2,5,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#f1e3bd';ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.fillText('MARINA PIER',180,-42);}
      else if(lm.type==='boat'){ctx.rotate(lm.x>12100?.28:-.18);ctx.fillStyle='#302d2b';ctx.beginPath();ctx.moveTo(-55,-13);ctx.lineTo(48,-13);ctx.lineTo(66,8);ctx.lineTo(42,25);ctx.lineTo(-42,25);ctx.closePath();ctx.fill();ctx.fillStyle='#e5e1d4';ctx.fillRect(-20,-8,40,22);ctx.fillStyle='#527b91';ctx.fillRect(-13,-5,26,12);ctx.fillStyle='#d3b16b';ctx.fillRect(-5,-28,10,20);}
      else if(lm.type==='ferris'){ctx.fillStyle='#5a5145';ctx.fillRect(-70,62,140,13);ctx.strokeStyle='#d8c49a';ctx.lineWidth=8;ctx.beginPath();ctx.moveTo(-42,62);ctx.lineTo(0,-48);ctx.lineTo(42,62);ctx.stroke();ctx.strokeStyle='#e5d7bd';ctx.lineWidth=5;ctx.beginPath();ctx.arc(0,-48,66,0,Math.PI*2);ctx.stroke();for(var sp=0;sp<12;sp++){var ang=sp*Math.PI/6;ctx.beginPath();ctx.moveTo(0,-48);ctx.lineTo(Math.cos(ang)*66,-48+Math.sin(ang)*66);ctx.stroke();ctx.fillStyle=['#cf5e58','#5e91b6','#e2bd62','#8baf82'][sp%4];ctx.fillRect(Math.cos(ang)*70-6,-48+Math.sin(ang)*70-5,12,10);}ctx.fillStyle='#f2d58a';ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.fillText('BOARDWALK',0,96);}
      else if(lm.type==='court'){ctx.fillStyle='#a94f3e';ctx.fillRect(-90,-62,180,124);ctx.strokeStyle='#eee4c9';ctx.lineWidth=4;ctx.strokeRect(-80,-52,160,104);ctx.beginPath();ctx.moveTo(0,-52);ctx.lineTo(0,52);ctx.arc(0,0,25,-Math.PI/2,Math.PI/2);ctx.stroke();ctx.fillStyle='#e6d9bb';ctx.font='bold 12px Arial';ctx.textAlign='center';ctx.fillText('STREET BALL',0,88);}
      else if(lm.type==='park'){ctx.fillStyle='#455a3d';ctx.fillRect(-105,-80,210,160);ctx.fillStyle='#9a8660';ctx.fillRect(-9,-75,18,150);ctx.fillRect(-100,-8,200,16);for(var tr=0;tr<8;tr++){var tx=-78+(tr%4)*52,ty=-54+Math.floor(tr/4)*108;ctx.fillStyle='#3d6c42';ctx.beginPath();ctx.arc(tx,ty,17,0,Math.PI*2);ctx.fill();ctx.fillStyle='#699052';ctx.beginPath();ctx.arc(tx-5,ty-6,9,0,Math.PI*2);ctx.fill();}}
      else if(lm.type==='gas'){ctx.fillStyle='#3c4243';ctx.fillRect(-90,-55,180,110);ctx.fillStyle='#b44b40';ctx.fillRect(-95,-58,190,20);ctx.fillStyle='#d8c79b';ctx.fillRect(-58,-26,45,62);ctx.fillRect(13,-26,45,62);ctx.fillStyle='#263a42';ctx.fillRect(-52,-20,33,26);ctx.fillRect(19,-20,33,26);ctx.fillStyle='#f2d58a';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('GAS',0,-70);}
      else if(lm.type==='stadium'){ctx.fillStyle='#4b4c48';ctx.beginPath();ctx.ellipse(0,0,145,92,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#54784d';ctx.beginPath();ctx.ellipse(0,0,112,65,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#e5dec7';ctx.lineWidth=4;ctx.beginPath();ctx.ellipse(0,0,112,65,0,0,Math.PI*2);ctx.stroke();ctx.fillRect(-2,-64,4,128);ctx.fillRect(-112,-2,224,4);}
      else if(lm.type==='carwash'){ctx.fillStyle='#384b57';ctx.fillRect(-100,-52,200,104);ctx.fillStyle='#77a5b1';ctx.fillRect(-88,-40,176,15);for(var bay=0;bay<3;bay++){ctx.fillStyle='#29353c';ctx.fillRect(-78+bay*55,-18,42,60);ctx.fillStyle='#a9d2d7';ctx.fillRect(-73+bay*55,-12,32,10);}ctx.fillStyle='#f4d18a';ctx.font='bold 14px Arial';ctx.textAlign='center';ctx.fillText('AUTO WASH',0,-65);}
      else if(lm.type==='market'){ctx.fillStyle='#8c5738';ctx.fillRect(-110,-55,220,110);ctx.fillStyle='#d4a65c';ctx.fillRect(-110,-55,220,20);for(var stall=0;stall<4;stall++){ctx.fillStyle=['#b85c4a','#5d8c78','#d1b15d','#718eae'][stall];ctx.fillRect(-95+stall*52,-22,42,58);ctx.fillStyle='#e9d8b8';ctx.fillRect(-91+stall*52,-18,34,8);}ctx.fillStyle='#fff0c8';ctx.font='bold 13px Arial';ctx.textAlign='center';ctx.fillText('FLEA MARKET',0,-68);}
      else if(lm.type==='construction'){ctx.fillStyle='#55534a';ctx.fillRect(-190,-130,380,260);ctx.strokeStyle='#d6ad56';ctx.lineWidth=7;ctx.setLineDash([18,12]);ctx.strokeRect(-190,-130,380,260);ctx.setLineDash([]);ctx.fillStyle='#8d8a7c';ctx.fillRect(-125,-82,210,165);ctx.fillStyle='#686b65';for(var cx=0;cx<4;cx++)for(var cy=0;cy<3;cy++)ctx.fillRect(-108+cx*54,-65+cy*48,38,31);ctx.fillStyle='#a56f3f';ctx.fillRect(-145,94,105,24);ctx.fillStyle='#d6b15d';ctx.fillRect(84,-112,10,205);ctx.fillRect(-15,-112,205,9);ctx.fillRect(84,-112,9,38);ctx.strokeStyle='#d6b15d';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(88,-105);ctx.lineTo(160,-42);ctx.stroke();ctx.fillStyle='#f0d17a';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('CONSTRUCTION SITE',0,-151);}
      else if(lm.type==='school'){ctx.fillStyle='#777b76';ctx.fillRect(-142,-92,284,184);ctx.fillStyle='#a94d43';ctx.fillRect(-150,-104,300,25);ctx.fillStyle='#d9c8a4';ctx.fillRect(-20,-88,40,78);ctx.fillStyle='#344a55';for(var sc=0;sc<8;sc++)ctx.fillRect(-122+(sc%4)*64,-66+Math.floor(sc/4)*70,35,34);ctx.fillStyle='#e6d5b5';ctx.fillRect(-10,-48,20,38);ctx.fillStyle='#b9c9b9';ctx.fillRect(-42,82,84,7);ctx.fillStyle='#f2d58a';ctx.font='bold 14px Arial';ctx.textAlign='center';ctx.fillText('SOUTH HIGH SCHOOL',0,-119);}
      else if(lm.type==='cinema'){ctx.fillStyle='#30373b';ctx.fillRect(-132,-78,264,156);ctx.fillStyle='#5d4244';ctx.fillRect(-142,-92,284,22);ctx.fillStyle='#d9b66d';ctx.fillRect(-118,-54,236,48);ctx.fillStyle='#7d3439';ctx.fillRect(-104,-43,208,27);ctx.fillStyle='#ffe29a';ctx.font='bold 20px Arial';ctx.textAlign='center';ctx.fillText('GRAND CINEMA',0,-24);for(var ci=0;ci<5;ci++){ctx.fillStyle=['#c95c51','#d6ae5b','#6d91a0'][ci%3];ctx.fillRect(-116+ci*48,24,34,40);}}
      else if(lm.type==='fire'){ctx.fillStyle='#55595a';ctx.fillRect(-126,-82,252,164);ctx.fillStyle='#a33d35';ctx.fillRect(-134,-95,268,22);for(var fg=0;fg<2;fg++){ctx.fillStyle='#26363d';ctx.fillRect(-104+fg*112,-34,86,105);ctx.strokeStyle='#d6d1bf';ctx.lineWidth=4;ctx.strokeRect(-104+fg*112,-34,86,105);ctx.fillStyle='#e4c47d';ctx.fillRect(-94+fg*112,-23,66,8);}ctx.fillStyle='#f4d18a';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('FIRE DEPT 4',0,-112);}
      else if(lm.type==='mall'){ctx.fillStyle='#626a6b';ctx.fillRect(-205,-125,410,250);ctx.fillStyle='#a9b5b2';ctx.fillRect(-190,-110,380,220);ctx.fillStyle='#3d515a';for(var ma=0;ma<7;ma++)ctx.fillRect(-170+ma*52,-70,38,120);ctx.fillStyle='#b44d43';ctx.fillRect(-215,-132,430,28);ctx.fillStyle='#f6d78e';ctx.font='bold 20px Arial';ctx.textAlign='center';ctx.fillText('EASTSIDE MALL',0,-143);ctx.fillStyle='#e1bd73';ctx.fillRect(-70,62,140,12);}
      else if(lm.type==='industrial'){ctx.fillStyle='#42494a';ctx.fillRect(-190,-110,380,220);ctx.fillStyle='#687271';ctx.fillRect(-172,-92,344,184);ctx.fillStyle='#333c3e';ctx.fillRect(-150,-70,125,120);ctx.fillRect(22,-70,125,120);ctx.fillStyle='#b47b42';ctx.fillRect(-175,-106,350,18);for(var idk=0;idk<3;idk++){ctx.fillStyle=['#b35b45','#b9a16c','#607f88'][idk];ctx.fillRect(-150+idk*115,68,100,18);}ctx.fillStyle='#e6d4a9';ctx.font='bold 16px Arial';ctx.textAlign='center';ctx.fillText('INDUSTRIAL YARD',0,-125);}
      else if(lm.type==='terminal'){ctx.fillStyle='#59605e';ctx.fillRect(-170,-90,340,180);ctx.fillStyle='#b4a078';ctx.fillRect(-178,-98,356,18);for(var bt=0;bt<3;bt++){ctx.fillStyle='#28363b';ctx.fillRect(-145+bt*105,-55,78,105);ctx.fillStyle='#a8c6c8';ctx.fillRect(-137+bt*105,-46,62,26);ctx.fillStyle='#d7b86f';ctx.fillRect(-137+bt*105,20,62,7);}ctx.fillStyle='#f2d58a';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('CITY BUS TERMINAL',0,-118);}
      else if(lm.type==='plaza'){ctx.fillStyle='#827b6b';ctx.fillRect(-165,-120,330,240);ctx.fillStyle='#b5a68b';for(var px=-145;px<150;px+=30)for(var py=-100;py<110;py+=30)ctx.strokeRect(px,py,25,25);ctx.fillStyle='#527b83';ctx.beginPath();ctx.arc(0,0,45,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#d7d1bb';ctx.lineWidth=5;ctx.stroke();ctx.fillStyle='#e4d3a9';ctx.font='bold 16px Arial';ctx.textAlign='center';ctx.fillText('DOWNTOWN PLAZA',0,-135);}
      else if(lm.type==='airfield'){ctx.fillStyle='#4b4d4a';ctx.fillRect(-235,-65,470,130);ctx.fillStyle='#d9d4c6';ctx.fillRect(-210,-4,420,8);for(var ar=0;ar<7;ar++)ctx.fillRect(-190+ar*58,-22,28,5);ctx.fillStyle='#686d68';ctx.fillRect(-125,-145,250,65);ctx.fillStyle='#3b4548';ctx.fillRect(-105,-128,210,48);ctx.fillStyle='#e3c17b';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('DESERT AIRSTRIP',0,-160);}
      else if(lm.type==='port'){ctx.fillStyle='#454b4d';ctx.fillRect(-220,-150,440,300);var portColors=['#9c5145','#647d83','#b18a51','#596b56'];for(var pc=0;pc<8;pc++){ctx.fillStyle=portColors[pc%4];ctx.fillRect(-195+(pc%4)*100,-120+Math.floor(pc/4)*115,84,96);ctx.strokeStyle='#252e31';ctx.lineWidth=3;ctx.strokeRect(-195+(pc%4)*100,-120+Math.floor(pc/4)*115,84,96);}ctx.fillStyle='#d7b36d';ctx.fillRect(130,-170,12,270);ctx.fillRect(10,-170,132,10);ctx.strokeStyle='#d7b36d';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(138,-162);ctx.lineTo(205,-92);ctx.stroke();ctx.fillStyle='#f1d58a';ctx.font='bold 16px Arial';ctx.textAlign='center';ctx.fillText('EAST HARBOR',0,174);}
      else if(lm.type==='apartments'){ctx.fillStyle='#41494d';ctx.fillRect(-190,-115,120,230);ctx.fillRect(-55,-155,120,270);ctx.fillRect(80,-95,110,210);ctx.fillStyle='#a9b9b8';for(var tw=0;tw<3;tw++){var tx=-174+tw*135,th=tw===1?270:230;for(var wy=0;wy<5;wy++)for(var wx=0;wx<3;wx++)ctx.fillRect(tx+wx*32,-th/2+18+wy*40,16,20);}ctx.fillStyle='#e6d5b2';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('RIVERSIDE TOWERS',0,-174);}
      else if(lm.type==='abandoned'){
        // Компактная заброшенная улица: проезжая часть, тротуар, обломки и остатки ограждений.
        ctx.fillStyle='#41463d';ctx.fillRect(-600,-500,1200,1000);
        ctx.fillStyle='#55594b';ctx.fillRect(-575,-315,1150,770);
        ctx.fillStyle='#77756e';ctx.fillRect(-600,-470,1200,112);
        ctx.fillStyle='#343638';ctx.fillRect(-600,-458,1200,88);
        ctx.fillStyle='#aaa69a';ctx.fillRect(-600,-470,1200,7);ctx.fillRect(-600,-370,1200,7);
        ctx.fillStyle='rgba(231,211,151,.72)';for(var am=0;am<9;am++)ctx.fillRect(-555+am*138,-416,62,4);
        ctx.strokeStyle='rgba(20,23,22,.55)';ctx.lineWidth=3;
        ctx.beginPath();ctx.moveTo(-410,-449);ctx.lineTo(-365,-431);ctx.lineTo(-390,-402);ctx.moveTo(180,-450);ctx.lineTo(150,-426);ctx.lineTo(195,-395);ctx.moveTo(455,-450);ctx.lineTo(430,-430);ctx.stroke();
        ctx.fillStyle='#30372e';ctx.fillRect(-570,-310,1140,14);ctx.fillRect(-570,430,1140,14);
        ctx.strokeStyle='#7b806e';ctx.lineWidth=3;
        for(var fenceX=-555;fenceX<=555;fenceX+=28){ctx.beginPath();ctx.moveTo(fenceX,-305);ctx.lineTo(fenceX,-260);ctx.moveTo(fenceX,430);ctx.lineTo(fenceX,475);ctx.stroke();}
        ctx.beginPath();ctx.moveTo(-570,-305);ctx.lineTo(570,-305);ctx.moveTo(-570,430);ctx.lineTo(570,430);ctx.stroke();
        // Остатки старых машин у обочины — только декорации, без отдельного транспорта/AI.
        for(var ac=0;ac<2;ac++){var ax=ac?-390:385,ay=-382;ctx.save();ctx.translate(ax,ay);ctx.rotate(ac?-.035:.025);ctx.fillStyle='#202728';ctx.fillRect(-42,-19,84,38);ctx.fillStyle=ac?'#55594d':'#6b5544';ctx.fillRect(-34,-15,68,30);ctx.fillStyle='#202c31';ctx.fillRect(-25,-12,19,10);ctx.fillRect(7,-12,19,10);ctx.fillStyle='#171b1c';ctx.fillRect(-31,-22,17,5);ctx.fillRect(15,-22,17,5);ctx.fillRect(-31,17,17,5);ctx.fillRect(15,17,17,5);ctx.fillStyle='#78694e';ctx.fillRect(-39,-5,5,8);ctx.restore();}
        // Кучи мусора, сорняки и треснувшие участки асфальта.
        ctx.fillStyle='#252a25';for(var debris=0;debris<13;debris++){var dx=-520+(debris*91)%1040,dy=-245+(debris*67)%650;ctx.fillRect(dx,dy,7+(debris%4)*3,5+(debris%3)*2);}
        ctx.fillStyle='#68734d';for(var weed=0;weed<26;weed++){var wx=-545+(weed*83)%1090,wy=-285+(weed*59)%690;ctx.beginPath();ctx.arc(wx,wy,4+(weed%3)*2,0,Math.PI*2);ctx.fill();}
        ctx.fillStyle='#9a8b68';ctx.fillRect(-545,-350,150,28);ctx.fillStyle='#241f19';ctx.font='bold 14px Arial';ctx.textAlign='center';ctx.fillText('NO TRESPASSING',-470,-331);
        // Погасший фонарь и старая табличка улицы.
        ctx.fillStyle='#343a39';ctx.fillRect(520,-345,8,105);ctx.fillRect(508,-348,32,7);ctx.fillStyle='#6b756d';ctx.fillRect(486,-365,78,20);ctx.strokeStyle='#262c2b';ctx.lineWidth=2;ctx.strokeRect(486,-365,78,20);ctx.fillStyle='#c2b99f';ctx.font='bold 8px Arial';ctx.fillText('OLD MILL RD',525,-352);
        ctx.fillStyle='#d2c19b';ctx.font='bold 16px Arial';ctx.fillText('ABANDONED STREET',0,480);
      }
      else if(lm.type==='farm'){
        // Небольшая придорожная ферма: двор, амбар, дом, силос и ограждение.
        ctx.fillStyle='#6b754b';ctx.fillRect(-245,-175,490,350);ctx.strokeStyle='#b9a477';ctx.lineWidth=5;ctx.strokeRect(-245,-175,490,350);
        ctx.fillStyle='#a18a62';ctx.fillRect(-210,-18,420,34);ctx.fillRect(-24,-155,34,270);
        ctx.fillStyle='#78553a';ctx.fillRect(-150,-125,150,112);ctx.fillStyle='#9a3e32';ctx.beginPath();ctx.moveTo(-162,-125);ctx.lineTo(-75,-185);ctx.lineTo(12,-125);ctx.closePath();ctx.fill();ctx.fillStyle='#d5c49a';ctx.fillRect(-130,-95,34,44);ctx.fillRect(-78,-95,34,44);ctx.fillStyle='#4b5148';ctx.fillRect(-18,-92,14,72);
        ctx.fillStyle='#9a6b42';ctx.fillRect(48,-110,148,142);ctx.fillStyle='#70432f';ctx.beginPath();ctx.moveTo(38,-110);ctx.lineTo(122,-174);ctx.lineTo(206,-110);ctx.closePath();ctx.fill();ctx.fillStyle='#d8c49b';ctx.fillRect(68,-80,38,42);ctx.fillRect(132,-80,38,42);ctx.fillStyle='#4a3023';ctx.fillRect(106,-5,34,37);
        ctx.fillStyle='#a7a08a';ctx.fillRect(205,-145,26,70);ctx.fillStyle='#d4c6a2';ctx.fillRect(201,-151,34,10);
        ctx.strokeStyle='#e2d2ae';ctx.lineWidth=4;for(var ff=-220;ff<=220;ff+=28){ctx.beginPath();ctx.moveTo(ff,148);ctx.lineTo(ff,172);ctx.moveTo(-245,ff*.62);ctx.lineTo(-220,ff*.62);ctx.stroke();}
        ctx.fillStyle='#f0d7a0';ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.fillText('MILLER FARM',0,205);
      }
      else if(lm.type==='estate'){ 
        // Декоративный богатый район: один комплекс особняка без интерьера, NPC и отдельной физики.
        ctx.fillStyle='#496447';ctx.fillRect(-285,-220,570,440);
        ctx.fillStyle='#78906a';ctx.fillRect(-270,-205,540,410);
        ctx.fillStyle='#b8aa86';ctx.fillRect(-48,-205,96,410);
        ctx.fillStyle='#d0c19a';ctx.beginPath();ctx.ellipse(0,40,172,105,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#b6c4bd';ctx.beginPath();ctx.ellipse(0,40,118,68,0,0,Math.PI*2);ctx.fill();
        ctx.fillStyle='#4b91a0';ctx.beginPath();ctx.ellipse(0,40,98,51,0,0,Math.PI*2);ctx.fill();
        ctx.strokeStyle='#d9e4d7';ctx.lineWidth=3;ctx.stroke();
        ctx.fillStyle='#d8d0b8';ctx.fillRect(-150,-150,300,150);
        ctx.fillStyle='#b6a58a';ctx.fillRect(-142,-143,284,136);
        ctx.fillStyle='#54483e';ctx.beginPath();ctx.moveTo(-166,-150);ctx.lineTo(0,-242);ctx.lineTo(166,-150);ctx.closePath();ctx.fill();
        ctx.fillStyle='#75604b';ctx.fillRect(-28,-116,56,109);
        ctx.fillStyle='#283c43';ctx.fillRect(-119,-118,44,35);ctx.fillRect(75,-118,44,35);
        ctx.fillStyle='#9fc4c6';ctx.fillRect(-114,-113,34,25);ctx.fillRect(80,-113,34,25);
        ctx.fillStyle='#c9b991';ctx.fillRect(-190,-176,380,18);
        ctx.fillStyle='#3b4e3d';ctx.fillRect(-224,-188,24,220);ctx.fillRect(200,-188,24,220);
        ctx.fillStyle='#d9c9a4';ctx.fillRect(-230,-196,36,24);ctx.fillRect(194,-196,36,24);
        ctx.fillStyle='#4d5a45';for(var eh=0;eh<10;eh++){var ex=-245+(eh%5)*122,ey=eh<5? -184:166;ctx.beginPath();ctx.arc(ex,ey,17,0,Math.PI*2);ctx.fill();}
        ctx.fillStyle='#b7c1b1';ctx.fillRect(170,76,82,62);ctx.fillStyle='#4b91a0';ctx.fillRect(177,83,68,48);
        ctx.fillStyle='#3a423c';ctx.fillRect(-68,158,136,36);ctx.fillStyle='#d5c7a6';ctx.fillRect(-60,164,120,24);
        ctx.fillStyle='#e7d8b5';ctx.font='bold 17px Arial';ctx.textAlign='center';ctx.fillText('HILLSIDE ESTATES',0,-258);
      }
      else if(lm.type==='parking'){ctx.fillStyle='#292f32';ctx.fillRect(-205,-150,410,300);ctx.fillStyle='#626b6d';ctx.fillRect(-190,-135,380,270);for(var level=0;level<3;level++){var ly=-112+level*82;ctx.fillStyle=['#89908d','#747e7d','#596466'][level];ctx.fillRect(-178,ly,356,65);ctx.fillStyle='#30383a';ctx.fillRect(-170,ly+49,340,9);for(var bay=0;bay<6;bay++){ctx.strokeStyle='#d9d4bb';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-162+bay*55,ly+5);ctx.lineTo(-162+bay*55,ly+44);ctx.stroke();}for(var col=0;col<7;col++){ctx.fillStyle='#d3d0c3';ctx.fillRect(-168+col*55,ly+45,9,15);}}ctx.fillStyle='#c8b99a';ctx.beginPath();ctx.moveTo(105,-110);ctx.lineTo(178,-110);ctx.lineTo(178,92);ctx.lineTo(105,92);ctx.closePath();ctx.fill();ctx.strokeStyle='#353b3c';ctx.lineWidth=5;ctx.stroke();ctx.fillStyle='#e7d9b8';ctx.font='bold 15px Arial';ctx.textAlign='center';ctx.fillText('PARKING · LEVELS 1–3',0,-164);}
      ctx.restore();
    }
    for(var bpi=bloodPools.length-1;bpi>=0;bpi--){var bp=bloodPools[bpi],bage=Date.now()-bp.createdAt;if(bage>=5000){bloodPools.splice(bpi,1);continue;}if(save.settings.bloodEffects===false||!inView(bp.x,bp.y,bp.boss?30:22))continue;var bfade=Math.pow(Math.max(0,1-bage/5000),1.25),br=bp.boss?17:11;ctx.save();ctx.globalAlpha=.78*bfade;ctx.fillStyle='#650808';ctx.beginPath();ctx.ellipse(bp.x,bp.y+3,br*1.35,br*.72,-.12,0,Math.PI*2);ctx.fill();ctx.fillStyle='#a30b12';ctx.beginPath();ctx.ellipse(bp.x-2,bp.y,br,br*.58,.18,0,Math.PI*2);ctx.fill();ctx.fillStyle='#c51c25';ctx.beginPath();ctx.ellipse(bp.x+br*.48,bp.y+2,br*.42,br*.3,-.25,0,Math.PI*2);ctx.fill();ctx.restore();}
    for(var fbi=fishBobbers.length-1;fbi>=0;fbi--){var fb=fishBobbers[fbi],fage=Date.now()-fb.createdAt;if(fage>2600){fishBobbers.splice(fbi,1);continue;}ctx.save();ctx.strokeStyle='rgba(245,245,230,.8)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(fb.x,fb.y);ctx.lineTo(fb.waterX,fb.waterY);ctx.stroke();ctx.fillStyle='#ff6257';ctx.beginPath();ctx.arc(fb.waterX,fb.waterY,5+Math.sin(fage/120)*1.5,0,Math.PI*2);ctx.fill();ctx.restore();}
    if(player.hp>0&&!inventory.mounted&&(inventory.selected===6||inventory.selected===7||inventory.selected===1&&inventory.pistol)){var weaponAim=inventory.selected===1,trajectoryLength=weaponAim?760:(inventory.selected===6?300:165);ctx.save();ctx.strokeStyle=weaponAim?'rgba(170,220,255,.82)':inventory.selected===6?'rgba(180,235,170,.8)':'rgba(255,175,105,.85)';ctx.lineWidth=weaponAim?2:3;ctx.setLineDash(weaponAim?[5,9]:[8,7]);ctx.beginPath();ctx.moveTo(player.x+Math.cos(player.dir)*22,player.y+Math.sin(player.dir)*22);ctx.lineTo(player.x+Math.cos(player.dir)*trajectoryLength,player.y+Math.sin(player.dir)*trajectoryLength);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=weaponAim?'#b9e5ff':inventory.selected===6?'#a9d8a1':'#ffb078';ctx.beginPath();ctx.arc(player.x+Math.cos(player.dir)*trajectoryLength,player.y+Math.sin(player.dir)*trajectoryLength,weaponAim?3:5,0,Math.PI*2);ctx.fill();ctx.restore();}

    if (isCoopMode && inView(SPAWN_X, SPAWN_Y, SPAWN_SAFE_RADIUS + 20)) {
      ctx.fillStyle = 'rgba(46, 204, 113, 0.12)';
      ctx.beginPath(); ctx.arc(SPAWN_X, SPAWN_Y, SPAWN_SAFE_RADIUS, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = 'rgba(120,255,170,0.9)'; ctx.lineWidth = 5;
      ctx.setLineDash([14, 9]); ctx.beginPath(); ctx.arc(SPAWN_X, SPAWN_Y, SPAWN_SAFE_RADIUS, 0, Math.PI*2); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#d9ffe5'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3;
      ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center';
      ctx.strokeText('БЕЗОПАСНАЯ ЗОНА', SPAWN_X, SPAWN_Y - SPAWN_SAFE_RADIUS - 16);
      ctx.fillText('БЕЗОПАСНАЯ ЗОНА', SPAWN_X, SPAWN_Y - SPAWN_SAFE_RADIUS - 16);
      ctx.textAlign = 'left';
    }
    ctx.strokeStyle = '#5a9038'; ctx.lineWidth = 2;
    var streamGrasses=worldStreamVisible('grasses');for (var i = 0; i < streamGrasses.length; i++) {
      var g = streamGrasses[i];
      if (!inView(g.x, g.y, 20)) continue;
      ctx.beginPath();
      ctx.moveTo(g.x, g.y); ctx.lineTo(g.x - g.s*0.5, g.y - g.s);
      ctx.moveTo(g.x, g.y); ctx.lineTo(g.x + g.s*0.5, g.y - g.s);
      ctx.stroke();
    }
    var streamFlowers=worldStreamVisible('flowers');for (var i = 0; i < streamFlowers.length; i++) {
      var f = streamFlowers[i];
      if (!inView(f.x, f.y, 15)) continue;
      ctx.fillStyle = f.color; ctx.beginPath(); ctx.arc(f.x, f.y, 2.5, 0, Math.PI*2); ctx.fill();
    }
    var streamRocks=worldStreamVisible('rocks');for (var i = 0; i < streamRocks.length; i++) {
      var r = streamRocks[i];
      if (!inView(r.x, r.y, 20)) continue;
      drawObjectShadow(r.x,r.y+r.r*.45,r.r*.9,r.r*.32,.14);
      ctx.fillStyle = '#7a7a7a'; ctx.beginPath(); ctx.arc(r.x, r.y, r.r, 0, Math.PI*2); ctx.fill();
    }
    // КУСТЫ - КРУПНЕЕ И С ТЕНЬЮ
    var streamBushes=worldStreamVisible('bushes');for (var i = 0; i < streamBushes.length; i++) {
      var b = streamBushes[i];
      if (!inView(b.x, b.y, b.r + 10)) continue;
      drawObjectShadow(b.x,b.y+b.r*.28,b.r*1.05,b.r*.48,.18);
      ctx.fillStyle = b.shore?'#315f35':'#2e5a1e'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI*2); ctx.fill();
      if(b.shore){ctx.strokeStyle='#8caa58';ctx.lineWidth=2;for(var reed=0;reed<3;reed++){ctx.beginPath();ctx.moveTo(b.x-b.r*.45+reed*b.r*.35,b.y+b.r*.25);ctx.lineTo(b.x-b.r*.5+reed*b.r*.35,b.y-b.r*.55);ctx.stroke();}}
      ctx.fillStyle = b.shore?'#56864a':'#3d6e2a';
      ctx.beginPath(); ctx.arc(b.x - b.r*0.3, b.y - b.r*0.3, b.r*0.6, 0, Math.PI*2); ctx.fill();
      ctx.fillStyle = '#4a7e35';
      ctx.beginPath(); ctx.arc(b.x + b.r*0.3, b.y + b.r*0.2, b.r*0.45, 0, Math.PI*2); ctx.fill();
    }
    var streamTrees=worldStreamVisible('trees');for (var i = 0; i < streamTrees.length; i++) {
      var t = streamTrees[i];
      if (!inView(t.x, t.y, t.r + 10)) continue;
      if(t.cut){ctx.fillStyle='#8b5a2b';ctx.fillRect(t.x-7,t.y-7,14,18);ctx.fillStyle='#c89b5b';ctx.beginPath();ctx.ellipse(t.x,t.y-7,7,4,0,0,Math.PI*2);ctx.fill();continue;}
      drawObjectShadow(t.x,t.y+t.r*.62,t.r*.92,t.r*.42,.2);
      if(t.forest||(!isCoopMode&&t.x>8200&&t.y<2350)){
        ctx.fillStyle='#493622';ctx.fillRect(t.x-t.r*.13,t.y-t.r*.05,t.r*.26,t.r*.72);
        ctx.fillStyle='#173b2b';ctx.beginPath();ctx.moveTo(t.x,t.y-t.r*1.35);ctx.lineTo(t.x-t.r*1.05,t.y+t.r*.48);ctx.lineTo(t.x+t.r*1.05,t.y+t.r*.48);ctx.closePath();ctx.fill();
        ctx.fillStyle='#245338';ctx.beginPath();ctx.moveTo(t.x,t.y-t.r*.92);ctx.lineTo(t.x-t.r*.82,t.y+t.r*.10);ctx.lineTo(t.x+t.r*.82,t.y+t.r*.10);ctx.closePath();ctx.fill();
        ctx.fillStyle='#356b43';ctx.beginPath();ctx.moveTo(t.x,t.y-t.r*.52);ctx.lineTo(t.x-t.r*.56,t.y-t.r*.05);ctx.lineTo(t.x+t.r*.56,t.y-t.r*.05);ctx.closePath();ctx.fill();
      }else{
        ctx.fillStyle = '#5a3a1a'; ctx.fillRect(t.x - t.r*0.18, t.y - t.r*0.1, t.r*0.36, t.r*0.5);
        ctx.fillStyle = '#2e6b1e'; ctx.beginPath(); ctx.arc(t.x, t.y, t.r, 0, Math.PI*2); ctx.fill();
        ctx.fillStyle = '#3d8526';ctx.beginPath(); ctx.arc(t.x - t.r*0.3, t.y - t.r*0.3, t.r*0.65, 0, Math.PI*2); ctx.fill();
      }
    }
    drawYetiWorld();
    drawCampaignVending();
    drawCityLife();
    for(var si=0;si<shops.length;si++){var sh=shops[si];if(!inView(sh.x,sh.y,90))continue;ctx.save();ctx.translate(sh.x,sh.y);var shopPal=sh.id==='gun'?['#293744','#5c7180','#d3a85e']:sh.id==='pharmacy'?['#d7e3df','#8daea5','#4b9b87']:sh.id==='supply'?['#65513d','#94734d','#d5a45b']:['#584638','#96704b','#d3ad69'];drawObjectShadow(0,38,78,18,.28,sh.x,sh.y);ctx.fillStyle='#24282b';ctx.fillRect(-68,-34,136,82);ctx.fillStyle=shopPal[0];ctx.fillRect(-64,-30,128,74);ctx.fillStyle=shopPal[1];ctx.fillRect(-68,-39,136,12);ctx.fillStyle='#1b252b';ctx.fillRect(-55,-20,42,29);ctx.fillRect(13,-20,42,29);ctx.fillStyle=sh.id==='pharmacy'?'#b9e2d5':'#9bc7ce';ctx.fillRect(-51,-16,34,21);ctx.fillRect(17,-16,34,21);ctx.strokeStyle='#dce8df';ctx.lineWidth=2;ctx.strokeRect(-55,-20,42,29);ctx.strokeRect(13,-20,42,29);ctx.fillStyle='#c69a62';ctx.fillRect(-10,-8,20,42);ctx.fillStyle='#33271e';ctx.fillRect(-7,-5,14,39);ctx.fillStyle=shopPal[2];ctx.fillRect(-68,-51,136,13);ctx.strokeStyle='#272a2a';ctx.lineWidth=3;ctx.strokeRect(-68,-51,136,13);ctx.fillStyle='#fff4d2';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.fillText(sh.id==='gun'?'AMMU-NATION':sh.id==='pharmacy'?'PHARMACY':sh.id==='supply'?'SUPPLIES':String(sh.name||'STORE').toUpperCase(),0,-41);ctx.fillStyle='#dce9e8';ctx.font='bold 13px sans-serif';ctx.fillText(sh.icon||'🏪',0,-65);ctx.fillStyle='#4b4033';ctx.fillRect(-73,48,146,5);ctx.restore();}
    var streamBuildings=worldStreamVisible('buildings');for (var i = 0; i < streamBuildings.length; i++) {
      var b = streamBuildings[i];
      if(b.isLandmarkCollision)continue;
      if (b.x + b.w < camera.x - 20 || b.x > camera.x + W + 20) continue;
      if (b.y + b.h < camera.y - 20 || b.y > camera.y + H + 20) continue;
      drawObjectShadow(b.x+b.w/2+7,b.y+b.h*.78+8,b.w*.68,Math.max(10,b.h*.24),.32);
      var playerInsideBuilding=player.x>b.x+8&&player.x<b.x+b.w-8&&player.y>b.y+8&&player.y<b.y+b.h-8;
      if(playerInsideBuilding){
      // Интерьер открывается только когда игрок действительно вошёл через дверной проём.
      ctx.fillStyle='rgba(0,0,0,.22)';ctx.fillRect(b.x+5,b.y+7,b.w,b.h);
      ctx.fillStyle=b.color;ctx.fillRect(b.x,b.y,b.w,b.h);
      var ix=b.x,iy=b.y,iw=b.w,ih=b.h,rawStyle=Number(b.interiorStyle)||0,style=rawStyle;
      if(b.buildingType==='house'||b.buildingType==='duplex')style=[0,1,2,3,6,8][rawStyle%6];
      else if(b.buildingType==='store')style=rawStyle%2?9:4;
      else if(b.buildingType==='warehouse')style=4;
      else if(b.buildingType==='motel')style=rawStyle%2?5:1;
      else if(b.buildingType==='office')style=rawStyle%2?7:9;
      var floorColors=['#a88962','#777c68','#b18a59','#746b60','#92765c','#66818a'];
      ctx.fillStyle=floorColors[style%6];ctx.fillRect(ix+5,iy+5,iw-10,ih-10);
      ctx.strokeStyle='rgba(48,34,22,.24)';ctx.lineWidth=1;
      for(var plank=1;plank<4;plank++){var py=iy+5+(ih-10)*plank/4;ctx.beginPath();ctx.moveTo(ix+6,py);ctx.lineTo(ix+iw-6,py);ctx.stroke();}
      drawDetailedBuildingInterior(b,ix,iy,iw,ih,style);
      ctx.fillStyle=b.roof;ctx.fillRect(ix+4,iy+4,iw-8,7);
      ctx.fillStyle='#252a2a';ctx.fillRect(ix+iw/2-13,iy+ih-17,26,17);
      ctx.fillStyle='#d5b17b';ctx.fillRect(ix+iw/2-9,iy+ih-15,18,15);
      ctx.fillStyle='#27343a';ctx.fillRect(ix+12,iy+15,Math.max(14,iw*.18),10);
      ctx.fillStyle='#a8c3c6';ctx.fillRect(ix+14,iy+17,Math.max(10,iw*.18-4),6);
      ctx.fillStyle='#27343a';ctx.fillRect(ix+iw-12-Math.max(14,iw*.18),iy+15,Math.max(14,iw*.18),10);
      ctx.fillStyle='#a8c3c6';ctx.fillRect(ix+iw-10-Math.max(10,iw*.18-4),iy+17,Math.max(10,iw*.18-4),6);
      ctx.strokeStyle='#30251d';ctx.lineWidth=3;ctx.strokeRect(ix,iy,iw,ih);
      // Уникальные детали крыш и фасадов: городские здания больше не выглядят одинаковыми коробками.
      var facadeSeed=Number(b.interiorSeed||0),facadeType=facadeSeed%5;
      if(facadeType===0){
        ctx.fillStyle='#252d30';ctx.fillRect(ix+iw*.18,iy+ih*.34,iw*.64,7);
        ctx.fillStyle='#e7c77b';ctx.font='bold 8px Arial';ctx.textAlign='center';ctx.fillText('OPEN 24H',ix+iw*.5,iy+ih*.34+6);
        ctx.fillStyle='#e9b65c';ctx.fillRect(ix+iw*.12,iy+ih*.52,iw*.76,5);
      }else if(facadeType===1){
        ctx.fillStyle='#343b3c';ctx.fillRect(ix+iw*.16,iy+ih*.32,iw*.68,ih*.22);
        ctx.fillStyle='#9dc4c8';for(var fw=0;fw<3;fw++)ctx.fillRect(ix+iw*(.2+fw*.22),iy+ih*.35,iw*.13,ih*.15);
        ctx.fillStyle='#d2b07b';ctx.fillRect(ix+iw*.12,iy+ih*.59,iw*.76,5);
      }else if(facadeType===2){
        ctx.fillStyle='#34302a';ctx.fillRect(ix+iw*.12,iy+ih*.31,iw*.76,ih*.17);
        ctx.fillStyle='#f0c66c';ctx.font='bold 9px Arial';ctx.textAlign='center';ctx.fillText('MOTEL',ix+iw*.5,iy+ih*.43);
        ctx.fillStyle='#a7c7c9';for(var mw=0;mw<3;mw++)ctx.fillRect(ix+iw*(.18+mw*.25),iy+ih*.57,iw*.15,ih*.13);
      }else if(facadeType===3){
        ctx.fillStyle='#394346';ctx.fillRect(ix+iw*.13,iy+ih*.31,iw*.74,ih*.25);
        ctx.strokeStyle='#b8c5bd';ctx.lineWidth=2;for(var gx=0;gx<4;gx++){ctx.beginPath();ctx.moveTo(ix+iw*(.16+gx*.22),iy+ih*.32);ctx.lineTo(ix+iw*(.16+gx*.22),iy+ih*.55);ctx.stroke();}
        ctx.fillStyle='#d7a65d';ctx.fillRect(ix+iw*.12,iy+ih*.62,iw*.76,4);
      }else{
        ctx.fillStyle='#252b2c';ctx.fillRect(ix+iw*.2,iy+ih*.3,iw*.6,ih*.18);
        ctx.fillStyle='#c9d4c6';ctx.font='bold 8px Arial';ctx.textAlign='center';ctx.fillText('STORE',ix+iw*.5,iy+ih*.43);
        ctx.fillStyle='#8db6bc';ctx.fillRect(ix+iw*.15,iy+ih*.56,iw*.7,ih*.12);
      }
      // Крышное оборудование, люки и вентиляция с постоянной раскладкой.
      ctx.fillStyle='#454849';ctx.fillRect(ix+iw*.12,iy+ih*.13,iw*.18,ih*.12);
      ctx.fillStyle='#85877f';ctx.fillRect(ix+iw*.14,iy+ih*.15,iw*.14,ih*.04);
      if(facadeSeed%3===0){ctx.fillStyle='#6b7470';ctx.fillRect(ix+iw*.68,iy+ih*.12,iw*.16,ih*.13);ctx.fillStyle='#9ca49a';ctx.fillRect(ix+iw*.7,iy+ih*.14,iw*.12,3);}
      if(b.buildingType==='house'||b.buildingType==='duplex'){ctx.fillStyle='#3d3027';ctx.fillRect(ix+iw*.36,iy+ih*.82,iw*.28,ih*.13);ctx.fillStyle='#9a7958';ctx.fillRect(ix+iw*.39,iy+ih*.84,iw*.22,ih*.09);ctx.fillStyle='#5b4534';ctx.fillRect(ix+iw*.08,iy+ih*.08,iw*.16,ih*.11);ctx.fillStyle='#a5a08e';ctx.fillRect(ix+iw*.1,iy+ih*.1,iw*.12,ih*.07);ctx.strokeStyle='rgba(40,31,25,.75)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(ix+iw*.08,iy+ih*.27);ctx.lineTo(ix+iw*.92,iy+ih*.27);ctx.stroke();ctx.fillStyle='#405c3d';ctx.fillRect(ix+iw*.05,iy+ih*.42,iw*.09,ih*.2);ctx.fillRect(ix+iw*.86,iy+ih*.42,iw*.09,ih*.2);ctx.fillStyle='#73915a';for(var hg=0;hg<4;hg++){ctx.beginPath();ctx.arc(ix+iw*(.075+hg*.05),iy+ih*(.45+(hg%2)*.1),3,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(ix+iw*(.87+hg*.025),iy+ih*(.46+(hg%2)*.09),3,0,Math.PI*2);ctx.fill();}ctx.fillStyle='#80664b';ctx.fillRect(ix+iw*.32,iy+ih*.78,iw*.36,ih*.05);ctx.fillStyle='#d4bd91';ctx.fillRect(ix+iw*.35,iy+ih*.79,iw*.3,ih*.025);if(b.buildingType==='duplex'){ctx.strokeStyle='#554b3d';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(ix+iw*.5,iy+ih*.1);ctx.lineTo(ix+iw*.5,iy+ih*.78);ctx.stroke();}}
      if(b.buildingType==='store'){ctx.fillStyle='#d5a45f';ctx.fillRect(ix+iw*.08,iy+ih*.53,iw*.84,ih*.07);for(var aw=0;aw<6;aw++){ctx.fillStyle=aw%2?'#b74e42':'#e5d4ae';ctx.fillRect(ix+iw*(.09+aw*.14),iy+ih*.53,iw*.12,ih*.07);}ctx.fillStyle='#26363b';ctx.fillRect(ix+iw*.13,iy+ih*.35,iw*.74,ih*.12);ctx.fillStyle='#f0d58b';ctx.font='bold 8px Arial';ctx.textAlign='center';ctx.fillText('OPEN 24H',ix+iw*.5,iy+ih*.43);}
      if(b.buildingType==='motel'){ctx.fillStyle='#332c2a';ctx.fillRect(ix+iw*.12,iy+ih*.28,iw*.76,ih*.17);ctx.fillStyle='#f4c66d';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.fillText('MOTEL',ix+iw*.5,iy+ih*.4);ctx.fillStyle='#a7c7c9';for(var motelWin=0;motelWin<3;motelWin++)ctx.fillRect(ix+iw*(.18+motelWin*.25),iy+ih*.57,iw*.15,ih*.13);}
      if(b.buildingType==='apartment'){ctx.fillStyle='#6b7775';for(var balcony=0;balcony<3;balcony++){var balconyY=iy+ih*(.58+balcony*.1);ctx.fillRect(ix+iw*.06,balconyY,iw*.22,3);ctx.fillRect(ix+iw*.72,balconyY,iw*.22,3);ctx.fillStyle='#b8c0b8';ctx.fillRect(ix+iw*.08,balconyY-4,iw*.18,3);ctx.fillRect(ix+iw*.74,balconyY-4,iw*.18,3);ctx.fillStyle='#6b7775';}}
      if(b.buildingType==='warehouse'){ctx.fillStyle='#41484a';ctx.fillRect(ix+iw*.08,iy+ih*.72,iw*.84,ih*.18);ctx.strokeStyle='#9b9c91';ctx.lineWidth=2;for(var rollDoor=0;rollDoor<3;rollDoor++)ctx.strokeRect(ix+iw*(.12+rollDoor*.27),iy+ih*.73,iw*.2,ih*.15);}
      if(b.isMissionWarehouse){ctx.fillStyle='#1b2c37';ctx.fillRect(ix+iw*.18,iy+ih*.19,iw*.64,ih*.19);ctx.strokeStyle='#5e9bb0';ctx.lineWidth=2;ctx.strokeRect(ix+iw*.18,iy+ih*.19,iw*.64,ih*.19);ctx.fillStyle='#8fd0df';ctx.font='bold 11px Arial';ctx.textAlign='center';ctx.fillText('BLUE CREW',ix+iw*.5,iy+ih*.31);ctx.fillStyle='#263a42';ctx.fillRect(ix+iw*.28,iy+ih*.46,iw*.44,ih*.12);ctx.fillStyle='#7d9ca3';ctx.fillRect(ix+iw*.3,iy+ih*.48,iw*.4,ih*.04);ctx.fillStyle='#d3b16b';ctx.fillRect(ix+iw*.47,iy+ih*.83,iw*.06,ih*.06);}
      if(b.isFacility){ctx.save();ctx.fillStyle=b.isFacility==='hospital'?'#f4f6ef':'#253b50';ctx.fillRect(ix+iw*.17,iy+ih*.19,iw*.66,ih*.22);ctx.strokeStyle=b.isFacility==='hospital'?'#4c8f82':'#7fa9d1';ctx.lineWidth=3;ctx.strokeRect(ix+iw*.17,iy+ih*.19,iw*.66,ih*.22);ctx.fillStyle=b.isFacility==='hospital'?'#d94c4c':'#dce8f2';ctx.font='bold '+Math.max(11,Math.min(17,iw*.065))+'px Arial';ctx.textAlign='center';ctx.fillText(b.isFacility==='hospital'?'ГОРОДСКАЯ БОЛЬНИЦА':'ПОЛИЦИЯ',ix+iw*.5,iy+ih*.34);ctx.fillStyle=b.isFacility==='hospital'?'#d94c4c':'#3988d6';if(b.isFacility==='hospital'){ctx.fillRect(ix+iw*.47,iy+ih*.46,iw*.06,ih*.22);ctx.fillRect(ix+iw*.40,iy+ih*.53,iw*.20,ih*.07);}else{ctx.fillRect(ix+iw*.38,iy+ih*.47,iw*.24,ih*.08);ctx.fillStyle='#e7edf3';ctx.fillRect(ix+iw*.46,iy+ih*.47,iw*.08,ih*.08);}ctx.restore();}
      var searchSpots=b.searchSpots||[];
      for(var ssi=0;ssi<searchSpots.length;ssi++){
        var searchSpot=searchSpots[ssi];
        if(!searchSpot.searched&&Math.hypot(searchSpot.x-player.x,searchSpot.y-player.y)<100){
          ctx.save();ctx.fillStyle='rgba(18,18,18,.78)';ctx.fillRect(searchSpot.x-28,searchSpot.y-30,56,20);
          ctx.fillStyle='#f2d89b';ctx.font='bold 10px Arial';ctx.textAlign='center';ctx.fillText('🔎 ОБЫСК',searchSpot.x,searchSpot.y-16);ctx.restore();
        }
      }
      }else{
        // Снаружи здания выглядят как цельные крыши, а не как открытые коробки с мебелью.
        var rx=b.x,ry=b.y,rw=b.w,rh=b.h,roofColor=b.roof||'#555b5a',type=b.buildingType||'house';
        ctx.fillStyle='rgba(0,0,0,.28)';ctx.fillRect(rx+5,ry+8,rw,rh);
        ctx.fillStyle='#292f31';ctx.fillRect(rx-3,ry-3,rw+6,rh+6);
        ctx.fillStyle=roofColor;ctx.fillRect(rx,ry,rw,rh);
        ctx.fillStyle='rgba(255,255,255,.10)';ctx.fillRect(rx+5,ry+5,rw-10,5);
        ctx.strokeStyle='rgba(15,20,20,.72)';ctx.lineWidth=3;ctx.strokeRect(rx+1,ry+1,rw-2,rh-2);
        if(type==='house'||type==='duplex'||type==='motel'){
          ctx.fillStyle='rgba(20,18,17,.18)';for(var tile=1;tile<6;tile++){var ty=ry+rh*tile/6;ctx.fillRect(rx+7,ty,rw-14,2);}
          ctx.fillStyle='rgba(15,18,18,.28)';ctx.fillRect(rx+rw*.48,ry+7,rw*.04,rh-14);
          ctx.fillStyle='#6d6252';ctx.fillRect(rx+rw*.12,ry+rh*.16,rw*.18,rh*.13);ctx.fillRect(rx+rw*.68,ry+rh*.16,rw*.18,rh*.13);
        }else if(type==='apartment'||type==='office'){
          ctx.fillStyle='#3b4548';ctx.fillRect(rx+rw*.14,ry+rh*.16,rw*.72,rh*.68);
          ctx.fillStyle='#697578';for(var hv=0;hv<3;hv++){var hx=rx+rw*(.2+hv*.25);ctx.fillRect(hx,ry+rh*.24,rw*.14,rh*.18);ctx.fillStyle='#a4aeaa';ctx.fillRect(hx+3,ry+rh*.27,rw*.14-6,3);ctx.fillStyle='#697578';}
          ctx.strokeStyle='rgba(220,225,214,.55)';ctx.lineWidth=2;for(var seam=1;seam<4;seam++){ctx.beginPath();ctx.moveTo(rx+rw*.14,ry+rh*(.16+seam*.17));ctx.lineTo(rx+rw*.86,ry+rh*(.16+seam*.17));ctx.stroke();}
        }else if(type==='warehouse'){
          ctx.fillStyle='#454d4e';ctx.fillRect(rx+rw*.08,ry+rh*.12,rw*.84,rh*.72);
          ctx.strokeStyle='rgba(205,210,195,.24)';ctx.lineWidth=2;for(var corr=1;corr<9;corr++){var cx=rx+rw*corr/9;ctx.beginPath();ctx.moveTo(cx,ry+rh*.14);ctx.lineTo(cx,ry+rh*.82);ctx.stroke();}
          ctx.fillStyle='#252c2e';ctx.fillRect(rx+rw*.35,ry+rh*.72,rw*.3,rh*.17);
        }else{
          ctx.fillStyle='#313b3d';ctx.fillRect(rx+rw*.12,ry+rh*.18,rw*.76,rh*.18);
          ctx.fillStyle='#a8c4c4';ctx.fillRect(rx+rw*.16,ry+rh*.21,rw*.68,rh*.1);
          ctx.fillStyle='#454e4e';ctx.fillRect(rx+rw*.18,ry+rh*.56,rw*.64,rh*.24);
        }
        // Вентиляция и небольшие технические блоки на крышах.
        ctx.fillStyle='#343b3c';ctx.fillRect(rx+rw*.08,ry+rh*.08,rw*.18,rh*.16);ctx.fillStyle='#9ca7a1';ctx.fillRect(rx+rw*.1,ry+rh*.1,rw*.14,3);
        ctx.fillStyle='#41494a';ctx.fillRect(rx+rw*.72,ry+rh*.1,rw*.16,rh*.15);ctx.fillStyle='#aab1a9';ctx.fillRect(rx+rw*.74,ry+rh*.12,rw*.12,3);
        ctx.fillStyle='#242c2e';ctx.fillRect(rx+rw*.42,ry+rh-10,rw*.16,9);ctx.fillStyle='#d1b37b';ctx.fillRect(rx+rw*.45,ry+rh-8,rw*.1,7);
        if(b.isFacility||b.isMissionWarehouse){ctx.fillStyle='#172327';ctx.fillRect(rx+rw*.16,ry+rh*.38,rw*.68,rh*.17);ctx.fillStyle='#f0dcae';ctx.font='bold 9px Arial';ctx.textAlign='center';ctx.fillText(b.isMissionWarehouse?'BLUE CREW':b.isFacility==='hospital'?'HOSPITAL':'POLICE',rx+rw*.5,ry+rh*.49);}
      }
        // Архитектурные варианты крыш: разные силуэты кварталов вместо одинаковых плоских прямоугольников.
        var roofVariant=Math.abs(Number(b.interiorSeed)||0)%7;
        var roofInset=Math.max(7,Math.min(15,Math.min(rw,rh)*.07));
        if(type==='apartment'||type==='office'){
          // Многоэтажные здания получают выраженный центральный световой двор и секции крыши.
          ctx.fillStyle='#252e33';ctx.fillRect(rx+rw*.2,ry+rh*.2,rw*.6,rh*.6);
          ctx.fillStyle=roofVariant%2?'#65777b':'#87918d';
          for(var rf=0;rf<3;rf++){var rfx=rx+rw*(.25+rf*.19);ctx.fillRect(rfx,ry+rh*.24,rw*.12,rh*.52);}
          ctx.strokeStyle='rgba(220,230,224,.55)';ctx.lineWidth=2;
          for(var rline=0;rline<4;rline++){var rly=ry+rh*(.28+rline*.14);ctx.beginPath();ctx.moveTo(rx+rw*.22,rly);ctx.lineTo(rx+rw*.78,rly);ctx.stroke();}
          ctx.fillStyle='#313b40';ctx.fillRect(rx+rw*.38,ry+rh*.08,rw*.24,rh*.13);
          ctx.fillStyle='#9ca9a5';ctx.fillRect(rx+rw*.41,ry+rh*.1,rw*.18,rh*.025);
        }else if(type==='warehouse'){
          // Промышленные ангары: длинные световые фонари и крупные вентиляционные секции.
          ctx.fillStyle='#30393b';ctx.fillRect(rx+rw*.12,ry+rh*.12,rw*.76,rh*.76);
          ctx.fillStyle='#75817d';for(var skyl=0;skyl<4;skyl++)ctx.fillRect(rx+rw*(.18+skyl*.17),ry+rh*.18,rw*.09,rh*.58);
          ctx.strokeStyle='rgba(215,224,214,.42)';ctx.lineWidth=2;
          for(var rib=1;rib<8;rib++){var ribx=rx+rw* rib/8;ctx.beginPath();ctx.moveTo(ribx,ry+rh*.14);ctx.lineTo(ribx,ry+rh*.86);ctx.stroke();}
        }else{
          // Жилые и коммерческие крыши получают разные реальные объекты и материалы.
          if(roofVariant===0||roofVariant===4){
            ctx.fillStyle='#30383a';ctx.fillRect(rx+rw*.17,ry+rh*.2,rw*.66,rh*.58);
            ctx.fillStyle='#77847e';ctx.fillRect(rx+rw*.2,ry+rh*.23,rw*.6,rh*.08);
            ctx.fillStyle='#3d4949';ctx.fillRect(rx+rw*.2,ry+rh*.39,rw*.6,rh*.32);
            ctx.strokeStyle='rgba(220,220,200,.38)';ctx.lineWidth=2;ctx.strokeRect(rx+rw*.2,ry+rh*.39,rw*.6,rh*.32);
          }else if(roofVariant===1||roofVariant===5){
            // Солнечные панели.
            for(var solar=0;solar<3;solar++){var sx=rx+rw*(.17+solar*.23);ctx.fillStyle='#172c3c';ctx.fillRect(sx,ry+rh*.22,rw*.17,rh*.42);ctx.strokeStyle='#7898a5';ctx.lineWidth=1.5;ctx.strokeRect(sx,ry+rh*.22,rw*.17,rh*.42);ctx.strokeStyle='rgba(170,210,220,.45)';ctx.beginPath();ctx.moveTo(sx+rw*.085,ry+rh*.22);ctx.lineTo(sx+rw*.085,ry+rh*.64);ctx.moveTo(sx,ry+rh*.43);ctx.lineTo(sx+rw*.17,ry+rh*.43);ctx.stroke();}
          }else if(roofVariant===2){
            // Небольшой внутренний двор с зелёной зоной.
            ctx.fillStyle='#303b35';ctx.fillRect(rx+rw*.15,ry+rh*.17,rw*.7,rh*.66);
            ctx.fillStyle='#54744c';ctx.fillRect(rx+rw*.27,ry+rh*.28,rw*.46,rh*.43);
            for(var plant=0;plant<5;plant++){ctx.fillStyle=plant%2?'#83a46a':'#a0b77a';ctx.beginPath();ctx.arc(rx+rw*(.32+(plant%3)*.17),ry+rh*(.36+Math.floor(plant/3)*.25),Math.max(3,rw*.018),0,Math.PI*2);ctx.fill();}
          }else if(roofVariant===3){
            // Водяной бак и трубы — характерная деталь старых городских крыш.
            ctx.fillStyle='#343d40';ctx.fillRect(rx+rw*.2,ry+rh*.2,rw*.6,rh*.58);
            ctx.fillStyle='#879394';ctx.beginPath();ctx.ellipse(rx+rw*.5,ry+rh*.38,rw*.17,rh*.11,0,0,Math.PI*2);ctx.fill();ctx.fillRect(rx+rw*.33,ry+rh*.38,rw*.34,rh*.25);ctx.beginPath();ctx.ellipse(rx+rw*.5,ry+rh*.63,rw*.17,rh*.11,0,0,Math.PI*2);ctx.fill();
            ctx.strokeStyle='#b1b8ad';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(rx+rw*.2,ry+rh*.7);ctx.lineTo(rx+rw*.2,ry+rh*.83);ctx.lineTo(rx+rw*.78,ry+rh*.83);ctx.stroke();
          }else{
            // Мансардная крыша с коньком и двумя слуховыми окнами.
            ctx.fillStyle='#354044';ctx.fillRect(rx+rw*.12,ry+rh*.18,rw*.76,rh*.64);
            ctx.fillStyle='#59676a';ctx.beginPath();ctx.moveTo(rx+rw*.12,ry+rh*.32);ctx.lineTo(rx+rw*.5,ry+rh*.12);ctx.lineTo(rx+rw*.88,ry+rh*.32);ctx.closePath();ctx.fill();
            ctx.strokeStyle='rgba(225,220,205,.5)';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(rx+rw*.5,ry+rh*.14);ctx.lineTo(rx+rw*.5,ry+rh*.78);ctx.stroke();
            ctx.fillStyle='#9bb5b5';ctx.fillRect(rx+rw*.25,ry+rh*.39,rw*.16,rh*.17);ctx.fillRect(rx+rw*.59,ry+rh*.39,rw*.16,rh*.17);
          }
        }
        // Наружный парапет, лестничные площадки и вентиляционные люки дают крышам объём.
        ctx.strokeStyle='rgba(220,225,215,.52)';ctx.lineWidth=2;ctx.strokeRect(rx+roofInset,ry+roofInset,rw-roofInset*2,rh-roofInset*2);
        ctx.fillStyle='#222b2e';ctx.fillRect(rx+rw*.06,ry+rh*.76,rw*.17,rh*.12);
        ctx.fillStyle='#9aa49c';ctx.fillRect(rx+rw*.08,ry+rh*.78,rw*.13,rh*.025);
        if(roofVariant%3===0){ctx.fillStyle='#4b5553';ctx.fillRect(rx+rw*.73,ry+rh*.08,rw*.13,rh*.18);ctx.fillStyle='#a2aaa0';ctx.fillRect(rx+rw*.75,ry+rh*.1,rw*.09,3);}
        // Фасадные элементы и входы: читаемые архитектурные силуэты при виде сверху.
        var wallTone=b.color||'#77766a',trimTone=roofVariant%2?'#c3b79a':'#a7b3ae';
        ctx.fillStyle='rgba(12,16,18,.48)';ctx.fillRect(rx+2,ry+rh-5,rw-4,7);
        ctx.fillStyle=trimTone;ctx.fillRect(rx+4,ry+4,rw-8,3);
        ctx.fillStyle='rgba(230,235,222,.26)';ctx.fillRect(rx+4,ry+4,3,rh-8);
        ctx.fillStyle='rgba(12,16,18,.5)';
        for(var corner=0;corner<4;corner++){var cpx=corner%2?rx+rw-7:rx+4,cpy=corner>1?ry+rh-7:ry+4;ctx.fillRect(cpx,cpy,3,3);}
        if(type==='house'||type==='duplex'){
          // Частный дом: крыльцо, дорожка, гаражные ворота и окна по периметру.
          ctx.fillStyle='#4b4035';ctx.fillRect(rx+rw*.39,ry+rh*.82,rw*.22,rh*.15);
          ctx.fillStyle='#b8a17b';ctx.fillRect(rx+rw*.42,ry+rh*.84,rw*.16,rh*.11);
          ctx.fillStyle='#6b6253';ctx.fillRect(rx+rw*.43,ry+rh*.94,rw*.14,Math.max(4,rh*.035));
          ctx.fillStyle='#777b76';ctx.fillRect(rx+rw*.08,ry+rh*.84,rw*.22,rh*.1);
          ctx.strokeStyle='#c5c6b8';ctx.lineWidth=2;ctx.strokeRect(rx+rw*.08,ry+rh*.84,rw*.22,rh*.1);
          for(var hw=0;hw<2;hw++){var hwx=rx+rw*(.13+hw*.62);ctx.fillStyle='#263c47';ctx.fillRect(hwx,ry+rh*.08,rw*.15,rh*.1);ctx.fillStyle='#9dc4ca';ctx.fillRect(hwx+2,ry+rh*.09,rw*.15-4,rh*.07);ctx.strokeStyle='#e2d5b8';ctx.lineWidth=1.5;ctx.strokeRect(hwx,ry+rh*.08,rw*.15,rh*.1);}
          if(type==='duplex'){ctx.strokeStyle='rgba(35,29,25,.75)';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(rx+rw*.5,ry+rh*.12);ctx.lineTo(rx+rw*.5,ry+rh*.8);ctx.stroke();}
        }else if(type==='store'){
          // Магазин: длинная витрина, цветной козырёк и широкая двойная дверь.
          ctx.fillStyle='#27363b';ctx.fillRect(rx+rw*.12,ry+rh*.72,rw*.76,rh*.12);
          ctx.fillStyle='#9fc9cc';ctx.fillRect(rx+rw*.15,ry+rh*.74,rw*.7,rh*.08);
          ctx.strokeStyle='#e5d6b7';ctx.lineWidth=2;ctx.strokeRect(rx+rw*.12,ry+rh*.72,rw*.76,rh*.12);
          ctx.fillStyle='#d5a45f';ctx.fillRect(rx+rw*.1,ry+rh*.64,rw*.8,rh*.06);
          for(var awn=0;awn<6;awn++){ctx.fillStyle=awn%2?'#b74e42':'#f0dfbd';ctx.fillRect(rx+rw*(.11+awn*.13),ry+rh*.64,rw*.11,rh*.06);}
          ctx.fillStyle='#382f28';ctx.fillRect(rx+rw*.42,ry+rh*.84,rw*.16,rh*.12);
          ctx.fillStyle='#b6d2d0';ctx.fillRect(rx+rw*.44,ry+rh*.85,rw*.12,rh*.08);
        }else if(type==='motel'){
          // Мотель: отдельные номера, двери и парковочные места вдоль фасада.
          ctx.fillStyle='#35383a';ctx.fillRect(rx+rw*.08,ry+rh*.73,rw*.84,rh*.12);
          for(var room=0;room<3;room++){var roomX=rx+rw*(.14+room*.25);ctx.fillStyle='#273c45';ctx.fillRect(roomX,ry+rh*.76,rw*.16,rh*.07);ctx.fillStyle='#9ec4c6';ctx.fillRect(roomX+2,ry+rh*.77,rw*.16-4,rh*.045);ctx.fillStyle='#6e5945';ctx.fillRect(roomX+rw*.045,ry+rh*.86,rw*.07,rh*.1);}
          ctx.strokeStyle='rgba(230,230,215,.55)';ctx.lineWidth=2;for(var park=0;park<3;park++){var parkX=rx+rw*(.18+park*.25);ctx.beginPath();ctx.moveTo(parkX,ry+rh*.96);ctx.lineTo(parkX+rw*.15,ry+rh*.96);ctx.stroke();}
        }else if(type==='apartment'||type==='office'){
          // Многоэтажка: повторяющиеся окна, балконные выступы и главный подъезд.
          var floors=Math.max(2,Math.min(5,Number(b.floorCount)||3));
          for(var floor=0;floor<floors;floor++){var fy=ry+rh*(.16+floor*.12);ctx.fillStyle=floor%2?'#293940':'#34474d';ctx.fillRect(rx+rw*.08,fy,rw*.12,rh*.075);ctx.fillRect(rx+rw*.8,fy,rw*.12,rh*.075);ctx.fillStyle=floor%2?'#9dbfc0':'#b8c9c4';ctx.fillRect(rx+rw*.095,fy+2,rw*.09,rh*.045);ctx.fillRect(rx+rw*.815,fy+2,rw*.09,rh*.045);}
          ctx.fillStyle='#27343a';ctx.fillRect(rx+rw*.38,ry+rh*.78,rw*.24,rh*.17);
          ctx.fillStyle='#b6c8c3';ctx.fillRect(rx+rw*.41,ry+rh*.8,rw*.18,rh*.1);
          ctx.fillStyle='#7d8580';ctx.fillRect(rx+rw*.3,ry+rh*.94,rw*.4,Math.max(4,rh*.035));
        }else if(type==='warehouse'){
          // Склад: погрузочная рампа и широкие роллетные ворота.
          ctx.fillStyle='#252d30';ctx.fillRect(rx+rw*.12,ry+rh*.76,rw*.76,rh*.17);
          for(var dock=0;dock<3;dock++){var dockX=rx+rw*(.17+dock*.25);ctx.fillStyle='#667477';ctx.fillRect(dockX,ry+rh*.78,rw*.17,rh*.12);ctx.strokeStyle='#b5c0b8';ctx.lineWidth=2;ctx.strokeRect(dockX,ry+rh*.78,rw*.17,rh*.12);ctx.strokeStyle='rgba(20,25,27,.7)';for(var slat=1;slat<4;slat++){var sy=ry+rh*(.78+slat*.027);ctx.beginPath();ctx.moveTo(dockX+2,sy);ctx.lineTo(dockX+rw*.17-2,sy);ctx.stroke();}}
          ctx.fillStyle='#b18b5d';ctx.fillRect(rx+rw*.42,ry+rh*.94,rw*.16,Math.max(4,rh*.035));
        }
    }
    drawWantedRoadblocks();
    // Сюжетные персонажи поверх зданий: цель задания не должна скрываться под крышей.
    campaignNamedCast();
        // Транспорт на карте не спавнится: он доступен только после покупки в магазине.
    for(var pi=0;pi<policeUnits.length;pi++){var cop=policeUnits[pi];if(!inView(cop.x,cop.y,45))continue;ctx.save();ctx.translate(cop.x,cop.y);ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,10,12,5,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#174d91';ctx.beginPath();ctx.arc(0,0,11,0,Math.PI*2);ctx.fill();ctx.fillStyle='#e7c7a2';ctx.beginPath();ctx.arc(0,-8,6,0,Math.PI*2);ctx.fill();ctx.fillStyle='#16345c';ctx.fillRect(-7,-15,14,4);ctx.fillStyle='#fff';ctx.fillRect(-3,-2,6,3);ctx.restore();var chp=Math.max(0,Math.min(1,(cop.hp||100)/(cop.maxHp||100)));ctx.fillStyle='#090d12';ctx.fillRect(cop.x-16,cop.y-31,32,5);ctx.fillStyle=chp>.5?'#5cdb83':chp>.25?'#e6b94e':'#ed5a55';ctx.fillRect(cop.x-15,cop.y-30,30*chp,3);}
    for(var wi=0;wi<playerWalls.length;wi++){var wall=playerWalls[wi];if(!inView(wall.x,wall.y,60))continue;ctx.save();ctx.translate(wall.x,wall.y);ctx.rotate(Number(wall.angle)||0);var wallHp=Math.max(0,Math.min(120,Number(wall.hp)||120));ctx.fillStyle='rgba(0,0,0,.38)';ctx.fillRect(-31,-10,62,20);ctx.fillStyle='#b8793e';ctx.fillRect(-29,-8,58,16);ctx.strokeStyle='#f0c080';ctx.lineWidth=3;ctx.strokeRect(-29,-8,58,16);ctx.strokeStyle='#603819';ctx.lineWidth=2;for(var plank=-18;plank<=18;plank+=12){ctx.beginPath();ctx.moveTo(plank,-7);ctx.lineTo(plank,7);ctx.stroke();}if(wallHp<90){ctx.strokeStyle='#3b2115';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-20,-6);ctx.lineTo(-8,2);ctx.lineTo(2,-5);ctx.lineTo(15,5);ctx.stroke();}if(wallHp<45){ctx.beginPath();ctx.moveTo(8,-6);ctx.lineTo(18,4);ctx.lineTo(26,-5);ctx.stroke();}ctx.fillStyle='#24180f';ctx.fillRect(-30,-15,60,3);ctx.fillStyle=wallHp>75?'#65c96e':wallHp>35?'#e4b64d':'#d95a45';ctx.fillRect(-30,-15,60*(wallHp/120),3);ctx.restore();}
    if(currentScreen==='game'&&player.hp>0&&!inventory.mounted&&inventory.selected===5){
      var wallPreview=getWallPlacementPreview();
      if(wallPreview&&inView(wallPreview.x,wallPreview.y,70)){
        var canBuildPreview=wallPreview.valid&&(inventory.wood>=3||adminState.freeBuild);
        ctx.save();ctx.translate(wallPreview.x,wallPreview.y);ctx.rotate(wallPreview.angle);ctx.globalAlpha=.9;
        ctx.fillStyle='rgba(0,0,0,.72)';ctx.fillRect(-39,-15,78,30);
        ctx.fillStyle=canBuildPreview?'#65ff83':'#ff4f55';ctx.fillRect(-36,-12,72,24);
        ctx.strokeStyle=canBuildPreview?'#eaffed':'#fff0f0';ctx.lineWidth=3;ctx.setLineDash([7,3]);ctx.strokeRect(-36,-12,72,24);ctx.setLineDash([]);
        ctx.globalAlpha=1;ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-44,0);ctx.lineTo(44,0);ctx.moveTo(0,-20);ctx.lineTo(0,20);ctx.stroke();
        ctx.fillStyle='#fff';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.shadowColor='#000';ctx.shadowBlur=5;ctx.fillText(canBuildPreview?'ПРЕДПРОСМОТР СТЕНЫ':'МЕСТО ЗАНЯТО',0,-29);ctx.restore();
      }
    }
    for (var i = 0; i < chests.length; i++) {
      var c = chests[i];
      if (!inView(c.x, c.y, 40)) continue;
      drawObjectShadow(c.x,c.y+c.r*.65,c.r*1.15,c.r*.48,.18);
      ctx.fillStyle = c.opened ? '#75634a' : (c.rare ? '#9b48c7' : '#d4a03a');
      ctx.fillRect(c.x - c.r, c.y - c.r, c.r*2, c.r*2);
      ctx.strokeStyle = c.rare ? '#f0b5ff' : '#5a3a1a'; ctx.lineWidth = c.rare ? 4 : 3; ctx.strokeRect(c.x - c.r, c.y - c.r, c.r*2, c.r*2);
      if (!c.opened) { ctx.fillStyle = c.rare ? '#f3d0ff' : '#ffd700'; ctx.fillRect(c.x - 4, c.y - 4, 8, 8); }
    }
    for(var ai=0;ai<armors.length;ai++){var ar=armors[ai];if(!ar.active||!inView(ar.x,ar.y,32))continue;var ay=ar.y+Math.sin(Date.now()/330+ar.x)*3;drawObjectShadow(ar.x,ay+10,13,6,.16);ctx.save();ctx.fillStyle='rgba(20,80,130,.28)';ctx.beginPath();ctx.arc(ar.x,ay,17,0,Math.PI*2);ctx.fill();ctx.font='25px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🛡️',ar.x,ay);ctx.restore();}
    for (var i = 0; i < medkits.length; i++) {
      var m = medkits[i];
      if (!m.active || !inView(m.x, m.y, 30)) continue;
      var my = m.y + Math.sin(Date.now() / 300 + m.x) * 3;
      drawObjectShadow(m.x,my+9,12,5,.16);
      ctx.fillStyle = '#fff'; ctx.fillRect(m.x - 10, my - 10, 20, 20);
      ctx.strokeStyle = '#333'; ctx.lineWidth = 2; ctx.strokeRect(m.x - 10, my - 10, 20, 20);
      ctx.fillStyle = '#e74c3c'; ctx.fillRect(m.x - 2, my - 7, 4, 14); ctx.fillRect(m.x - 7, my - 2, 14, 4);
    }
    for (var i = 0; i < groundCoins.length; i++) {
      var c = groundCoins[i];
      if (!inView(c.x, c.y, 25)) continue;
      var cy = c.y + Math.sin(Date.now() / 200 + c.x) * 2;
      ctx.fillStyle = '#ffd700'; ctx.beginPath(); ctx.arc(c.x, cy, 7, 0, Math.PI*2); ctx.fill();
      ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 2; ctx.stroke();
    }
    for(var tdi=0;tdi<thrownItems.length;tdi++){var td=thrownItems[tdi];ctx.strokeStyle=td.type==='grenade'?'#a9d8a1':'#ffb078';ctx.lineWidth=2;ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(Number.isFinite(td.prevX)?td.prevX:td.x-td.dx*12,Number.isFinite(td.prevY)?td.prevY:td.y-td.dy*12);ctx.lineTo(td.x+td.dx*12,td.y+td.dy*12);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle=td.type==='grenade'?'#46554a':'#d94b22';ctx.beginPath();ctx.arc(td.x,td.y,td.type==='grenade'?7:6,0,Math.PI*2);ctx.fill();}
    for(var fdi=0;fdi<firePatches.length;fdi++){var fd=firePatches[fdi];ctx.globalAlpha=Math.min(1,fd.life/2);ctx.fillStyle='#ff6b20';ctx.beginPath();ctx.arc(fd.x,fd.y,50+Math.sin(Date.now()/90)*7,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
    // Персонажи и улики секретного сюжета о Йети.
    if(yetiStory.stage>=1&&yetiStory.stage<=4&&inView(yetiHunter.x,yetiHunter.y,70)){
      ctx.save();ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(yetiHunter.x,yetiHunter.y+10,20,8,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#594a36';ctx.beginPath();ctx.arc(yetiHunter.x,yetiHunter.y-5,13,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d5c6a4';ctx.beginPath();ctx.arc(yetiHunter.x,yetiHunter.y-20,8,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f3df9c';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('МАРК',yetiHunter.x,yetiHunter.y-38);ctx.restore();
    }
    if(yetiStory.stage===2){for(var yci=0;yci<yetiClueSpots.length;yci++)if(!yetiStory.clues[yci]&&inView(yetiClueSpots[yci].x,yetiClueSpots[yci].y,30)){var yc=yetiClueSpots[yci];ctx.save();ctx.globalAlpha=.7+Math.sin(Date.now()/240)*.2;ctx.strokeStyle='#e6e2c7';ctx.lineWidth=3;ctx.beginPath();ctx.arc(yc.x,yc.y,13+Math.sin(Date.now()/200)*3,0,Math.PI*2);ctx.stroke();ctx.fillStyle='#fff4c9';ctx.font='bold 18px sans-serif';ctx.textAlign='center';ctx.fillText('!',yc.x,yc.y-20);ctx.restore();}}
    if(yetiStory.stage>=4&&yetiStory.stage<=5&&inView(yetiCave.x,yetiCave.y,220)){ctx.save();ctx.fillStyle='#252a27';ctx.beginPath();ctx.ellipse(yetiCave.x,yetiCave.y,115,75,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#0a0c0b';ctx.beginPath();ctx.ellipse(yetiCave.x,yetiCave.y-4,73,53,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d9dfcf';ctx.font='bold 15px sans-serif';ctx.textAlign='center';ctx.fillText('ПЕЩЕРА',yetiCave.x,yetiCave.y-94);ctx.restore();}
    // ВРАГИ
    for (var i = 0; i < enemies.length; i++) {
      var e = enemies[i];
      if (e.hp <= 0 || !inView(e.x, e.y, 60)) continue;
      var gangId=e.gangId||'red';
      var gangTone=gangId==='blue'?'#397fbd':gangId==='yellow'?'#c3a43b':gangId==='red'?'#9f3030':'#65745c';
      var enemyLook={
        body:e.isBoss?'#9b795f':gangId==='blue'?'#a8785b':gangId==='yellow'?'#bd9069':'#b98262',
        outline:'#211b19',
        accent:e.isBoss?'#b68b43':gangTone,
        pants:e.isBoss?'#17191d':gangId==='blue'?'#172d4b':gangId==='yellow'?'#4b4124':gangId==='red'?'#292a2c':'#303a32',
        hairColor:e.isBoss?'#151515':gangId==='yellow'?'#3a2920':'#211c1a',
        hairStyle:e.isBoss?'mohawk':gangId==='yellow'?'curly':'short',
        eyeColor:'#241b18',
        hat:e.isBoss?'none':gangId==='blue'?'cap':gangId==='yellow'?'beanie':'none',
        accessory:e.isBoss?'shades':e.hasPistol?'shades':gangId==='red'?'bandana':'none'
      };
      if(e.isBoss){
        var bossPulse=(Math.sin(Date.now()/360)+1)/2;
        ctx.save();ctx.strokeStyle='rgba(221,177,76,'+(.28+bossPulse*.28)+')';ctx.lineWidth=3;
        ctx.beginPath();ctx.ellipse(e.x,e.y+5,23,9,0,0,Math.PI*2);ctx.stroke();ctx.restore();
      }
      drawHumanSprite(e.x,e.y+HUMAN_FOOT_OFFSET,e.dir||0,enemyLook,e.isBoss?1.48:1.16,e.state==='aggro',null,false,0);
      if(e.hasWeapon||e.hasPistol){
        var weaponDir=Number(e.dir)||0;
        ctx.save();ctx.translate(e.x+Math.cos(weaponDir)*7,e.y-5+Math.sin(weaponDir)*7);ctx.rotate(weaponDir);
        ctx.fillStyle='#171c20';ctx.strokeStyle='#080b0d';ctx.lineWidth=1;
        roundRect(0,-2.2,15,4.4,1.2);ctx.fill();ctx.stroke();
        ctx.fillStyle='#4b555a';ctx.fillRect(5,-1.7,6,1.2);
        ctx.fillStyle='#292d30';ctx.fillRect(3,1,4,5);
        ctx.restore();
      }
      var hpWidth=e.isBoss?52:30,hpY=e.y-(e.isBoss?43:35);
      ctx.fillStyle='rgba(5,7,8,.88)';ctx.fillRect(e.x-hpWidth/2,hpY,hpWidth,5);
      ctx.fillStyle=e.isBoss?'#d8ae4e':gangTone;ctx.fillRect(e.x-hpWidth/2,hpY,hpWidth*Math.max(0,e.hp/Math.max(1,e.maxHp)),5);
      if(e.isBoss){
        ctx.fillStyle='#ffe18a';ctx.strokeStyle='#17120b';ctx.lineWidth=3;ctx.font='bold 12px Arial';ctx.textAlign='center';
        ctx.strokeText(e.nickname||'ЛИДЕР БАНДЫ',e.x,e.y-51);ctx.fillText(e.nickname||'ЛИДЕР БАНДЫ',e.x,e.y-51);
      }else if(e.nickname){
        ctx.fillStyle='#f3dfb2';ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=2.5;ctx.font='bold 10px Arial';ctx.textAlign='center';
        ctx.strokeText(e.nickname,e.x,e.y-41);ctx.fillText(e.nickname,e.x,e.y-41);
      }
      if(e.state==='aggro'){
        ctx.fillStyle='#fff0c4';ctx.strokeStyle='#23170f';ctx.lineWidth=3;ctx.font='bold 15px Arial';ctx.textAlign='center';
        ctx.strokeText('!',e.x+13,e.y-43);ctx.fillText('!',e.x+13,e.y-43);
      }
    }
    if(!isCoopMode&&gangTerritories.length){ctx.save();for(var gti=0;gti<gangTerritories.length;gti++){var gt=gangTerritories[gti],gcol=(GANGS.find(function(g){return g.id===gt.ownerId;})||GANGS[0]).color;if(!inView(gt.x+gt.w/2,gt.y+gt.h/2,Math.max(gt.w,gt.h)/2))continue;ctx.fillStyle=gcol+'12';ctx.fillRect(gt.x,gt.y,gt.w,gt.h);ctx.strokeStyle=gcol;ctx.lineWidth=7;ctx.setLineDash([26,18]);ctx.strokeRect(gt.x,gt.y,gt.w,gt.h);ctx.setLineDash([]);ctx.fillStyle=gcol;ctx.font='bold 34px sans-serif';ctx.textAlign='center';ctx.globalAlpha=.72;ctx.fillText((GANGS.find(function(g){return g.id===gt.ownerId;})||GANGS[0]).name,gt.x+gt.w/2,gt.y+42);ctx.globalAlpha=1;}ctx.restore();}
    if(!isCoopMode){ctx.save();[{p:HOSPITAL_POINT,e:'✚',t:'БОЛЬНИЦА',c:'#62df9b'},{p:POLICE_STATION_POINT,e:'🚔',t:'ПОЛИЦИЯ',c:'#76baff'}].forEach(function(v){if(!inView(v.p.x,v.p.y,110))return;ctx.fillStyle='#111d';ctx.fillRect(v.p.x-55,v.p.y-25,110,42);ctx.strokeStyle=v.c;ctx.lineWidth=2;ctx.strokeRect(v.p.x-55,v.p.y-25,110,42);ctx.fillStyle=v.c;ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(v.e+' '+v.t,v.p.x,v.p.y+1);});ctx.restore();}
    /* HUD полиции: здоровье и форма */
    for(var pui=0;pui<policeUnits.length;pui++){
      var pu=policeUnits[pui];
      if(!pu||!inView(pu.x,pu.y,55))continue;
      var policeLook={body:'#b98262',outline:'#17202a',accent:'#397fc1',pants:'#182638',hairColor:'#211c1a',hairStyle:'short',eyeColor:'#fff',hat:'cap',accessory:'none'};
      var policeMaxHp=Math.max(1,Number(pu.maxHp)||100);
      var policeHp=Math.max(0,Math.min(1,(Number(pu.hp)||0)/policeMaxHp));
      ctx.fillStyle='#080d13';ctx.fillRect(pu.x-17,pu.y-39,34,5);
      ctx.fillStyle=policeHp>.5?'#5cdb83':policeHp>.25?'#e6b94e':'#ed5a55';
      ctx.fillRect(pu.x-16,pu.y-38,32*policeHp,3);
      ctx.fillStyle='#d9ecff';ctx.strokeStyle='rgba(0,0,0,.9)';ctx.lineWidth=2;
      ctx.font='bold 9px Arial';ctx.textAlign='center';
      ctx.strokeText('ПОЛИЦИЯ',pu.x,pu.y-43);ctx.fillText('ПОЛИЦИЯ',pu.x,pu.y-43);
      ctx.textAlign='left';
    }
    for(var cvi=0;cvi<civilianNPCs.length;cvi++){var cvn=civilianNPCs[cvi];if(!inView(cvn.x,cvn.y,45))continue;if(cvn.dead)continue;drawHumanSprite(cvn.x,cvn.y+HUMAN_FOOT_OFFSET,cvn.dir,cvn.look,1.08,cvn.moving,null,false,0);var cvhp=Math.max(0,Math.min(1,(Number(cvn.hp)||75)/75));ctx.fillStyle='#090d12';ctx.fillRect(cvn.x-13,cvn.y-35,26,4);ctx.fillStyle=cvhp>.5?'#5cdb83':cvhp>.25?'#e6b94e':'#ed5a55';ctx.fillRect(cvn.x-12,cvn.y-34,24*cvhp,2);if(cvn.armed){ctx.font='13px sans-serif';ctx.textAlign='center';ctx.fillText('🔫',cvn.x,cvn.y-31);ctx.textAlign='left';}if(cvn.panic>0&&Math.floor(Date.now()/350)%2===0){ctx.fillStyle='#fff0d0';ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.fillText('!',cvn.x,cvn.y-31);ctx.textAlign='left';}else if(cvn.behavior===2){ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillText('📱',cvn.x,cvn.y-29);ctx.textAlign='left';}else if(cvn.behavior===3&&Math.floor(Date.now()/550)%2===0){ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillText('💬',cvn.x,cvn.y-29);ctx.textAlign='left';}else if(cvn.behavior===4||Math.hypot(cvn.x-player.x,cvn.y-player.y)<80){ctx.font='12px sans-serif';ctx.textAlign='center';ctx.fillText('…',cvn.x,cvn.y-29);ctx.textAlign='left';}}
    for(var gni=0;gni<gangNPCs.length;gni++){var gn=gangNPCs[gni];if(gn.hp<=0||!inView(gn.x,gn.y,60))continue;var gg=GANGS.find(function(g){return g.id===gn.gangId;})||GANGS[0];var gskin={body:'#b9825c',outline:'#33251f',accent:gg.color,pants:'#24282b',hairColor:'#211c1a',hairStyle:'short',eyeColor:'#fff',hat:'none',accessory:'none'};gskin.pants=gn.gangId==='blue'?'#172d4b':gn.gangId==='yellow'?'#4b4124':'#292a2c';gskin.hat=gn.gangId==='blue'?'cap':'none';gskin.accessory=gn.gangId==='red'?'bandana':gn.gangId==='yellow'?'shades':'none';drawHumanSprite(gn.x,gn.y+HUMAN_FOOT_OFFSET,gn.dir,gskin,1.12,gn.moving,null,false,0);drawGangInsignia(gn.x,gn.y,gn.gangId);ctx.fillStyle='#050505';ctx.fillRect(gn.x-14,gn.y-38,28,4);ctx.fillStyle=gg.color;ctx.fillRect(gn.x-14,gn.y-38,28*Math.max(0,gn.hp)/45,4);if(gn.isLeader){ctx.fillStyle='#fff';ctx.strokeStyle='#000';ctx.lineWidth=3;ctx.font='bold 11px sans-serif';ctx.textAlign='center';ctx.strokeText(gg.short+' · БОСС',gn.x,gn.y-47);ctx.fillText(gg.short+' · БОСС',gn.x,gn.y-47);ctx.textAlign='left';}}
    for(var ebi=0;ebi<enemyBullets.length;ebi++){var ebp=enemyBullets[ebi];ctx.fillStyle='#ff5a4f';ctx.beginPath();ctx.arc(ebp.x,ebp.y,ebp.r,0,Math.PI*2);ctx.fill();}
    for (var i = 0; i < bullets.length; i++) {
      var b = bullets[i];
      ctx.strokeStyle='#fff3a0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(Number.isFinite(b.prevX)?b.prevX:b.x-b.dx*12,Number.isFinite(b.prevY)?b.prevY:b.y-b.dy*12);ctx.lineTo(b.x+b.dx*7,b.y+b.dy*7);ctx.stroke();
      ctx.fillStyle = '#ffe933'; ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI*2); ctx.fill();
    }
    for(var rbi=0;rbi<remoteBullets.length;rbi++){var rb=remoteBullets[rbi];if(inView(rb.x,rb.y,20)){ctx.strokeStyle='#8fe7ff';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(Number.isFinite(rb.prevX)?rb.prevX:rb.x-rb.dx*12,Number.isFinite(rb.prevY)?rb.prevY:rb.y-rb.dy*12);ctx.lineTo(rb.x+rb.dx*7,rb.y+rb.dy*7);ctx.stroke();ctx.fillStyle='#8fe7ff';ctx.beginPath();ctx.arc(rb.x,rb.y,rb.r||4,0,Math.PI*2);ctx.fill();}}
    // Координата кошки — центр коллизии; лапы ставим на тот же уровень земли, что и у персонажа.
    if (coopCat && coopCat.active && inView(coopCat.x,coopCat.y,45)) drawCatSprite(coopCat.x,coopCat.y+HUMAN_FOOT_OFFSET,coopCat.dir,coopCat.moving);
    for (var id in remotePlayers) {
      var rp = remotePlayers[id];
      if (rp.x === undefined || !inView(rp.x, rp.y, 60)) continue;
      var rSkin = rp.character ? getCharacterLook(rp.character) : getSkin(rp.skin || 'default');
      var rFaceLevel=Number(rp.smokeFaceLevel)||0;var rFaceTint=rFaceLevel>6?'#754078':rFaceLevel>3.5?'#d85b62':null;
      var rBob = rp.moving ? Math.sin(Date.now()/100)*1.5 : 0;
      if(rp.mounted){drawDirectionalVehicle(rp.x,rp.y,rp.dir,rp.mounted,rp.mountedModelId||0);if(rp.mounted!=='car'){ctx.save();ctx.translate(rp.x,rp.y-2);ctx.rotate(rp.mounted==='bike'&&rp.bikeStunt?0.22:rp.mounted==='bicycle'&&rp.bicycleStunt?0.18:0);drawHumanSprite(0,0,rp.dir||0,rSkin,.82,!!rp.moving,rFaceTint,false,0,false,true);ctx.restore();}}
      else {drawHumanSprite(rp.x,rp.y+HUMAN_FOOT_OFFSET,rp.dir||0,rSkin,1,!!rp.moving,rFaceTint,!!rp.smoking,rp.danceUntil>Date.now()?rp.dance:0);if(rp.selected===1)drawPistolInHand(rp.x,rp.y,rp.dir||0);else if(rp.selected===4)drawPhoneInHand(rp.x,rp.y,rp.dir||0);else if(rp.selected===0)drawBatInHand(rp.x,rp.y,rp.dir||0);if(rp.smoking||rp.selected===3)drawCigaretteInHand(rp.x,rp.y,rp.dir||0);}
      if(rp.meleeAt&&Date.now()-rp.meleeAt<MELEE_DURATION*1000){var ma=rp.meleeDir||rp.dir||0;ctx.strokeStyle='rgba(255,255,200,.75)';ctx.lineWidth=5;ctx.beginPath();ctx.arc(rp.x,rp.y,38,ma-Math.PI*.55,ma+Math.PI*.55);ctx.stroke();}
      ctx.fillStyle = '#000'; ctx.fillRect(rp.x - 15, rp.y + rBob - 44, 30, 4);
      ctx.fillStyle = '#2ecc71';
      ctx.fillRect(rp.x - 15, rp.y + rBob - 44, 30*Math.max(0, rp.hp)/100, 4);
      if((rp.armor||0)>0){ctx.fillStyle='#55bff5';ctx.fillRect(rp.x-15,rp.y+rBob-50,30*Math.max(0,Math.min(100,rp.armor))/100,3);}
      if (rp.nickname) {
        ctx.fillStyle = rp.isAdmin ? '#ff3030' : '#7dd3fc'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3;
        ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
        ctx.strokeText(rp.nickname, rp.x, rp.y + rBob - 68);
        ctx.fillText(rp.nickname, rp.x, rp.y + rBob - 68);
        ctx.textAlign = 'left';
      }
    }
    for(var sci=0;sci<smokeClouds.length;sci++){var sc=smokeClouds[sci],age=(Date.now()-sc.created)/1000,fade=Math.max(0,1-age/sc.life),pow=sc.strength||1;if(!inView(sc.x,sc.y,150))continue;ctx.save();ctx.globalAlpha=.24*fade;ctx.fillStyle='#d5dcda';for(var puff=0;puff<Math.ceil(pow*2);puff++){var drift=age*(9+puff*3),rad=(10+puff*4+age*5)*pow*.72;ctx.beginPath();ctx.arc(sc.x+Math.sin(age*1.7+puff)*12+drift*.25,sc.y-drift-puff*9,rad,0,Math.PI*2);ctx.fill();}ctx.restore();}
    drawAuraGlow();
    if (player.hp > 0) {
      if(inventory.mounted){drawDirectionalVehicle(player.x,player.y,player.visualDir,inventory.mounted,inventory.mountedModelId||0,inventory.mounted==='car'?inventory.carPaint:null);}
      var skin = getCharacterLook(save.character);
      var bob = 0;
      var px = player.x, py = player.y;
      if (player.meleeAnim > 0) {
        var tt = 1 - player.meleeAnim / MELEE_DURATION;
        var sa = player.visualDir - Math.PI * 0.6, ea = player.visualDir + Math.PI * 0.6;
        var ca = sa + (ea - sa) * tt;
        ctx.strokeStyle = 'rgba(255, 255, 200, ' + (0.9*(player.meleeAnim/MELEE_DURATION) + 0.1) + ')';
        ctx.lineWidth = 6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(px, py, player.r + 24, sa, ca); ctx.stroke();
        ctx.lineCap = 'butt';
      }
      var humanSkin=skin;if(player.damageFlash>0)humanSkin=Object.assign({},skin,{body:'#ff6b4a'});
      var faceLevel=Math.max(smokeHeldVisual,smokeFaceLevel);var faceTint=faceLevel>6?'#754078':faceLevel>3.5?'#d85b62':null;
      if(inventory.mounted&&inventory.mounted!=='car'){ctx.save();ctx.translate(px,py-2);ctx.rotate(0);drawHumanSprite(0,0,player.visualDir,humanSkin,.82,!!player.isMoving,faceTint,false,0,false,true);ctx.restore();}
      if(!inventory.mounted) drawHumanSprite(px,py+HUMAN_FOOT_OFFSET,player.visualDir,humanSkin,1,!!player.isMoving,faceTint,inventory.selected===3,player.danceUntil>Date.now()?player.dance:0);
      if(!inventory.mounted){
        if(inventory.selected===1&&inventory.pistol)drawPistolInHand(px,py,player.visualDir);
        else if(inventory.selected===0)drawBatInHand(px,py,player.visualDir);
        if(inventory.selected===3)drawCigaretteInHand(px,py,player.visualDir);if(inventory.selected===4)drawPhoneInHand(px,py,player.visualDir);
      }
      ctx.fillStyle = '#000'; ctx.fillRect(px - player.r, py - player.r - 29, player.r*2, 4);
      ctx.fillStyle = '#2ecc71';
      ctx.fillRect(px - player.r, py - player.r - 29, player.r*2*(player.hp/player.maxHp), 4);
      if((player.armor||0)>0){ctx.fillStyle='#55bff5';ctx.fillRect(px-player.r,py-player.r-35,player.r*2*(player.armor/100),3);}
      if (save.nickname) {
        ctx.fillStyle = isOwner() ? '#ff3030' : '#ffd700'; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3;
        ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center';
        ctx.strokeText(save.nickname, px, py - player.r - 53);
        ctx.fillText(save.nickname, px, py - player.r - 53);
        ctx.textAlign = 'left';
      }
      if (player.muzzleFlash > 0) {
        var fd = player.r + 15;
        var fx = px + Math.cos(player.visualDir) * fd;
        var fy = py + Math.sin(player.visualDir) * fd;
        ctx.fillStyle = 'rgba(255, 220, 50, ' + (player.muzzleFlash/MUZZLE_DURATION) + ')';
        ctx.beginPath(); ctx.arc(fx, fy, 14, 0, Math.PI*2); ctx.fill();
      }
    }
    drawAuraParticles();
    if (isPlayerHidden() && player.hp > 0) {
      ctx.fillStyle = 'rgba(46, 90, 30, 0.65)';
      ctx.beginPath(); ctx.arc(player.x, player.y, player.r*1.5, 0, Math.PI*2); ctx.fill();
    }
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      ctx.globalAlpha = p.life / p.maxLife;
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI*2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (var i = 0; i < floatTexts.length; i++) {
      var ft = floatTexts[i];
      ctx.globalAlpha = Math.min(1, ft.life / ft.maxLife);
      ctx.fillStyle = ft.color; ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 3;
      ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.textAlign = 'left';
    }
    ctx.globalAlpha = 1;
    ctx.restore();

    var darkness = (1 - getBrightness()) * 0.6;
    if (darkness > 0.02) {
      ctx.fillStyle = 'rgba(10, 20, 60, ' + darkness + ')';
      ctx.fillRect(0, 0, W, H);
    }
    if (currentWeather === 'rain' || currentWeather === 'storm') {
      var tt = Date.now() / 1000;
      ctx.strokeStyle = 'rgba(150, 180, 220, 0.45)'; ctx.lineWidth = 1;
      var cnt = currentWeather === 'storm' ? 250 : 150;
      for (var i = 0; i < cnt; i++) {
        var rx = ((i*73 + tt*400) % (W+100)) - 50;
        var ry = ((i*53 + tt*600) % (H+100)) - 50;
        ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 4, ry + 14); ctx.stroke();
      }
    }
    if (currentWeather === 'fog') {
      ctx.fillStyle = 'rgba(200, 200, 210, 0.4)';
      ctx.fillRect(0, 0, W, H);
    }
    if (lightningFlash > 0) {
      ctx.fillStyle = 'rgba(255, 255, 255, ' + Math.min(0.7, lightningFlash) + ')';
      ctx.fillRect(0, 0, W, H);
    }

    drawHUD();
    drawJoystick();
    drawWorldMaps();

    if (player.hp <= 0) {
      ctx.fillStyle = 'rgba(0,0,0,0.75)'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fff'; ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Вы погибли', W/2, H/2 - 20);
      ctx.font = '22px sans-serif'; ctx.fillStyle = '#ffd700';
      ctx.fillText('Деньги: ' + formatCash(save.coins), W/2, H/2 + 25);
      ctx.textAlign = 'left';
    }
  };

  function paintMap(canvasEl, full) {
    if(!canvasEl) return;
    var mctx=canvasEl.getContext('2d'), mw=canvasEl.width, mh=canvasEl.height;
    mctx.clearRect(0,0,mw,mh);mctx.fillStyle=campaignActive()?'#777875':'#29472d';mctx.fillRect(0,0,mw,mh);
    var sx=full?mw/WORLD_W:mw/2400, sy=full?mh/WORLD_H:mh/2400;
    if(!full){mctx.save();mctx.translate(mw/2-player.x*sx,mh/2-player.y*sy);}
    mctx.strokeStyle='rgba(180,220,170,.10)';mctx.lineWidth=1;
    for(var rmi=0;rmi<TRAFFIC_ROADS.length;rmi++){var rr=TRAFFIC_ROADS[rmi];var roadW=full?Math.max(4,11*sx):6;mctx.fillStyle=full?'#b9b4a5':'#aaa58f';mctx.fillRect(rr*sx-roadW/2-1,0,roadW+2,mh);mctx.fillRect(0,rr*sy-roadW/2-1,mw,roadW+2);mctx.fillStyle=full?'#45494a':'#555b59';mctx.fillRect(rr*sx-roadW/2,0,Math.max(2,roadW-2),mh);mctx.fillRect(0,rr*sy-roadW/2,mw,Math.max(2,roadW-2));}
    if(!isCoopMode){
      // Western Freeway and the West Side interchange, shown on both maps.
      mctx.lineCap='round';mctx.strokeStyle='#b7b2a5';mctx.lineWidth=full?62*sx:4;mctx.beginPath();mctx.moveTo(560*sx,1650*sy);mctx.lineTo(560*sx,12800*sy);mctx.moveTo(700*sx,1650*sy);mctx.lineTo(700*sx,12800*sy);mctx.stroke();
      mctx.strokeStyle='#34383a';mctx.lineWidth=full?46*sx:3;mctx.beginPath();mctx.moveTo(560*sx,1650*sy);mctx.lineTo(560*sx,12800*sy);mctx.moveTo(700*sx,1650*sy);mctx.lineTo(700*sx,12800*sy);mctx.stroke();
      mctx.strokeStyle='#e6d39a';mctx.lineWidth=full?2*sx:1;mctx.beginPath();mctx.moveTo(630*sx,1650*sy);mctx.lineTo(630*sx,12800*sy);mctx.stroke();
      mctx.strokeStyle='#555b59';mctx.lineWidth=full?44*sx:3;mctx.beginPath();mctx.moveTo(700*sx,5350*sy);mctx.bezierCurveTo(900*sx,5350*sy,1040*sx,5480*sy,1160*sx,5650*sy);mctx.bezierCurveTo(1240*sx,5770*sy,1320*sx,5800*sy,1400*sx,5800*sy);mctx.moveTo(560*sx,6250*sy);mctx.bezierCurveTo(820*sx,6250*sy,1020*sx,6150*sy,1140*sx,5980*sy);mctx.bezierCurveTo(1240*sx,5840*sy,1320*sx,5800*sy,1400*sx,5800*sy);mctx.stroke();mctx.lineCap='butt';
    }
    if(!isCoopMode){mctx.fillStyle='#77756f';mctx.fillRect(13170*sx,2500*sy,60*sx,5900*sy);mctx.fillStyle='#e6d39a';mctx.fillRect(13198*sx-1,2500*sy,2,5900*sy);mctx.strokeStyle='#77756f';mctx.lineWidth=full?60*sx:4;mctx.lineCap='round';mctx.beginPath();mctx.moveTo(13200*sx,8390*sy);mctx.bezierCurveTo(13120*sx,8600*sy,12890*sx,8780*sy,12630*sx,8870*sy);mctx.bezierCurveTo(12450*sx,8935*sy,12300*sx,8990*sy,12160*sx,9040*sy);mctx.bezierCurveTo(12300*sx,9160*sy,12320*sx,9430*sy,12280*sx,9600*sy);mctx.bezierCurveTo(12240*sx,9840*sy,12140*sx,10050*sy,12000*sx,10200*sy);mctx.stroke();mctx.fillStyle='#b6a071';mctx.fillRect(11920*sx-4,9250*sy-4,8,8);mctx.lineCap='butt';}
     var mapDistricts=[{name:'WEST SIDE',x:0,y:0,w:4600,h:7000,color:'#4b78a8'},{name:'DOWNTOWN',x:4600,y:0,w:4600,h:7000,color:'#bd9952'},{name:'EAST VEGAS',x:9200,y:0,w:4800,h:7000,color:'#a45b59'},{name:'SOUTH SIDE',x:0,y:7000,w:7000,h:7000,color:'#8b5a88'},{name:'SOUTH INDUSTRIAL',x:7000,y:7000,w:7000,h:7000,color:'#668a75'}];
    mctx.save();for(var mdi=0;mdi<mapDistricts.length;mdi++){var md=mapDistricts[mdi],mx0=md.x*sx,my0=md.y*sy,mw0=md.w*sx,mh0=md.h*sy;mctx.fillStyle=md.color+(full?'18':'10');mctx.fillRect(mx0,my0,mw0,mh0);mctx.strokeStyle=md.color+(full?'cc':'88');mctx.lineWidth=full?2:1;mctx.strokeRect(mx0,my0,mw0,mh0);if(full||mw>=45){mctx.fillStyle=full?'#fff':'#e8e4d7';mctx.font=full?'bold 18px Arial':'bold 7px Arial';mctx.textAlign='center';mctx.textBaseline='middle';mctx.shadowColor='#000';mctx.shadowBlur=full?5:2;mctx.fillText(md.name,mx0+mw0/2,my0+mh0/2);}}mctx.restore();
    if(!isCoopMode){var forestX=8300*sx,forestY=0,forestW=(WORLD_W-8300)*sx,forestH=2300*sy;mctx.fillStyle='#557d4b44';mctx.fillRect(forestX,forestY,forestW,forestH);mctx.strokeStyle='#9ac77b';mctx.lineWidth=full?2:1;mctx.strokeRect(forestX,forestY,forestW,forestH);mctx.fillStyle='#e6f0d2';mctx.font=full?'bold 14px Arial':'bold 7px Arial';mctx.textAlign='center';mctx.fillText('OLD FOREST',forestX+forestW/2,forestY+forestH/2);}
    if(!isCoopMode&&yetiStory.stage>=1&&yetiStory.stage<=4){var yPins=[];if(yetiStory.stage===1||yetiStory.stage===3)yPins.push({x:yetiHunter.x,y:yetiHunter.y,label:'M'});else if(yetiStory.stage===2){for(var ypi=0;ypi<yetiClueSpots.length;ypi++)if(!yetiStory.clues[ypi])yPins.push({x:yetiClueSpots[ypi].x,y:yetiClueSpots[ypi].y,label:'!'});}else yPins.push({x:yetiCave.x,y:yetiCave.y,label:'Y'});for(var ypj=0;ypj<yPins.length;ypj++){var ypin=yPins[ypj],ypx=ypin.x*sx,ypy=ypin.y*sy;mctx.fillStyle='#f1e5b7';mctx.strokeStyle='#352b20';mctx.lineWidth=full?3:1.5;mctx.beginPath();mctx.arc(ypx,ypy,full?9:4,0,Math.PI*2);mctx.fill();mctx.stroke();mctx.fillStyle='#302a20';mctx.font=full?'bold 11px Arial':'bold 6px Arial';mctx.textAlign='center';mctx.textBaseline='middle';mctx.fillText(ypin.label,ypx,ypy);}}
    for(var gx=0;gx<=WORLD_W;gx+=500){mctx.beginPath();mctx.moveTo(gx*sx,0);mctx.lineTo(gx*sx,mh);mctx.stroke();}
    for(var gy=0;gy<=WORLD_H;gy+=500){mctx.beginPath();mctx.moveTo(0,gy*sy);mctx.lineTo(mw,gy*sy);mctx.stroke();}
    if(!isCoopMode){for(var gmi=0;gmi<gangTerritories.length;gmi++){var gmt=gangTerritories[gmi],gmo=GANGS.find(function(g){return g.id===gmt.ownerId;})||GANGS[gmi],gmx=(gmt.x+gmt.w/2)*sx,gmy=(gmt.y+gmt.h/2)*sy;mctx.fillStyle=gmo.color+'22';mctx.beginPath();mctx.ellipse(gmx,gmy,gmt.w*sx*.45,gmt.h*sy*.45,0,0,Math.PI*2);mctx.fill();mctx.fillStyle='#fff';mctx.strokeStyle='#111';mctx.lineWidth=full?3:1;mctx.font=full?'bold 14px Arial':'bold 8px Arial';mctx.textAlign='center';mctx.strokeText(gmo.short,gmx,gmy);mctx.fillText(gmo.short,gmx,gmy);}}
    for(var lmi=0;lmi<lakes.length;lmi++){var lm=lakes[lmi];mctx.fillStyle='#2789b7';mctx.strokeStyle='#9de4ef';mctx.lineWidth=full?3:1.2;mctx.beginPath();mctx.ellipse(lm.x*sx,lm.y*sy,lm.rx*sx,lm.ry*sy,0,0,Math.PI*2);mctx.fill();mctx.stroke();}
    for(var bi=0;bi<buildings.length;bi++){var b=buildings[bi];if(full||(b.x+b.w>player.x-1250&&b.x<player.x+1250&&b.y+b.h>player.y-1250&&b.y<player.y+1250)){var bw=Math.max(full?2:1.5,b.w*sx),bh=Math.max(full?2:1.5,b.h*sy);mctx.fillStyle=b.isLandmarkCollision?'#a99a78':'#64745a';mctx.fillRect(b.x*sx,b.y*sy,bw,bh);if(full){mctx.strokeStyle='#aeb8a4';mctx.lineWidth=1;mctx.strokeRect(b.x*sx,b.y*sy,bw,bh);}}}
    if(!isCoopMode&&cityLandmarks.length){for(var cmi=0;cmi<cityLandmarks.length;cmi++){var lm=cityLandmarks[cmi],lx=lm.x*sx,ly=lm.y*sy;mctx.fillStyle=lm.type==='boat'?'#6fd2e5':lm.type==='ferris'?'#e7bd65':'#d9e3ce';mctx.strokeStyle='#182326';mctx.lineWidth=full?2:1;mctx.beginPath();mctx.arc(lx,ly,full?7:3.5,0,Math.PI*2);mctx.fill();mctx.stroke();if(full){mctx.fillStyle='#fff4d4';mctx.font='bold 11px Arial';mctx.textAlign='left';mctx.fillText(lm.name,lx+10,ly-5);}}}
    // Круг безопасной зоны нужен только старому кооперативному режиму.
    if(isCoopMode){mctx.strokeStyle='#63e69b';mctx.lineWidth=full?3:1.5;mctx.beginPath();mctx.arc(SPAWN_X*sx,SPAWN_Y*sy,SPAWN_SAFE_RADIUS*sx,0,Math.PI*2);mctx.stroke();}
    for(var si=0;si<shops.length;si++){var sh=shops[si],mx=sh.x*sx,my=sh.y*sy;mctx.fillStyle='#ff9f35';mctx.strokeStyle='#fff0a0';mctx.lineWidth=full?2:1;mctx.beginPath();mctx.arc(mx,my,full?10:5,0,Math.PI*2);mctx.fill();mctx.stroke();mctx.font=full?'16px sans-serif':'10px sans-serif';mctx.textAlign='center';mctx.textBaseline='middle';mctx.fillText(sh.icon||'🏪',mx,my);if(full){mctx.fillStyle='#fff0a0';mctx.font='bold 13px Arial';mctx.textAlign='left';mctx.fillText(sh.name.toUpperCase(),mx+14,my-7);}}
    for(var ci=0;ci<chests.length;ci++){var c=chests[ci];if(c.opened)continue;mctx.fillStyle=c.rare?'#e58aff':'#ffd34e';mctx.beginPath();mctx.arc(c.x*sx,c.y*sy,full?5:2.5,0,Math.PI*2);mctx.fill();}
    for(var ei=0;ei<enemies.length;ei++){var en=enemies[ei];if(en.hp<=0||(!en.isBoss&&!full))continue;mctx.fillStyle=en.isBoss?'#ff4949':(en.gangId==='blue'?'#3988e8':en.gangId==='yellow'?'#e6c33b':'#d93636');mctx.beginPath();mctx.arc(en.x*sx,en.y*sy,full?(en.isBoss?7:3):3.5,0,Math.PI*2);mctx.fill();if(full&&en.isBoss){mctx.fillStyle='#fff';mctx.font='12px Arial';mctx.fillText('БОСС',en.x*sx+8,en.y*sy-7);}}
    if(isCoopMode){for(var id in remotePlayers){var rp=remotePlayers[id];if(rp.x==null||rp.hp<=0)continue;mctx.fillStyle='#45c7ff';mctx.beginPath();mctx.arc(rp.x*sx,rp.y*sy,full?6:3,0,Math.PI*2);mctx.fill();if(full&&rp.nickname){mctx.fillStyle='#d9f5ff';mctx.font='12px Arial';mctx.fillText(String(rp.nickname).slice(0,16),rp.x*sx+8,rp.y*sy+4);}}}
    if(campaignActive()){var mission=currentCampaignMission(),missionPoint=getCampaignMissionMapPoint(mission);if(missionPoint){var qx=missionPoint.x*sx,qy=missionPoint.y*sy;mctx.fillStyle='#ffd34e';mctx.strokeStyle='#fff4bf';mctx.lineWidth=full?3:1.5;mctx.beginPath();mctx.arc(qx,qy,full?10:5,0,Math.PI*2);mctx.fill();mctx.stroke();mctx.fillStyle='#1b1b1b';mctx.font=full?'bold 13px Arial':'bold 8px Arial';mctx.textAlign='center';mctx.textBaseline='middle';mctx.fillText('!',qx,qy);if(full){mctx.fillStyle='#fff1b4';mctx.font='bold 13px Arial';mctx.fillText('ТЕКУЩАЯ МИССИЯ',qx,qy-18);}}if(campaignCityEvent){mctx.fillStyle='#ff5a45';mctx.strokeStyle='#fff0d4';mctx.lineWidth=full?3:1.5;mctx.beginPath();mctx.arc(campaignCityEvent.x*sx,campaignCityEvent.y*sy,full?11:5.5,0,Math.PI*2);mctx.fill();mctx.stroke();mctx.fillStyle='#fff';mctx.font=full?'bold 13px Arial':'bold 8px Arial';mctx.textAlign='center';mctx.textBaseline='middle';mctx.fillText('!',campaignCityEvent.x*sx,campaignCityEvent.y*sy);}}
    if(campaignWaypoint){var route=buildCampaignRoadRoute({x:player.x,y:player.y},campaignWaypoint);mctx.save();mctx.beginPath();mctx.moveTo(route[0].x*sx,route[0].y*sy);for(var rti=1;rti<route.length;rti++)mctx.lineTo(route[rti].x*sx,route[rti].y*sy);mctx.strokeStyle='#27c9ff';mctx.lineWidth=full?7:4;mctx.lineCap='round';mctx.lineJoin='round';mctx.globalAlpha=.35;mctx.stroke();mctx.globalAlpha=1;mctx.strokeStyle='#b9f4ff';mctx.lineWidth=full?3:1.6;mctx.setLineDash(full?[12,8]:[5,4]);mctx.stroke();mctx.setLineDash([]);mctx.fillStyle='#1bbce8';mctx.strokeStyle='#fff';mctx.lineWidth=full?3:1.5;mctx.beginPath();mctx.arc(campaignWaypoint.x*sx,campaignWaypoint.y*sy,full?11:6,0,Math.PI*2);mctx.fill();mctx.stroke();mctx.fillStyle='#fff';mctx.font=full?'bold 13px Arial':'bold 8px Arial';mctx.textAlign='center';mctx.fillText('GPS',campaignWaypoint.x*sx,campaignWaypoint.y*sy-(full?18:10));mctx.restore();}
    mctx.fillStyle='#64ff91';mctx.strokeStyle='#073b1b';mctx.lineWidth=full?3:1.5;mctx.beginPath();mctx.arc(player.x*sx,player.y*sy,full?8:4,0,Math.PI*2);mctx.fill();mctx.stroke();mctx.strokeStyle='#f4fff5';mctx.lineWidth=full?3:2;mctx.beginPath();mctx.moveTo(player.x*sx,player.y*sy);mctx.lineTo(player.x*sx+Math.cos(player.visualDir)* (full?22:13),player.y*sy+Math.sin(player.visualDir)*(full?22:13));mctx.stroke();
    if(!full)mctx.restore();
    mctx.strokeStyle='#e7ffe9';mctx.lineWidth=full?2:1;mctx.strokeRect(0,0,mw,mh);
  }
  var lastMiniMapPaint=0;function drawWorldMaps(){
    if(currentScreen!=='game')return;
    var now=Date.now();if(now-lastMiniMapPaint>=220){paintMap(document.getElementById('miniMapCanvas'),false);lastMiniMapPaint=now;}
    var overlay=document.getElementById('fullMapOverlay');if(overlay&&overlay.classList.contains('active'))paintMap(document.getElementById('fullMapCanvas'),true);
  }


  function startCampaignCityEvent(){
   if(!campaignActive()||campaignCityEvent)return;
   var x=0,y=0,tries=0;
   do{x=700+Math.random()*(WORLD_W-1400);y=700+Math.random()*(WORLD_H-1400);tries++;}while(tries<120&&(Math.hypot(x-player.x,y-player.y)<900||(!isCoopMode&&x>8000&&y<2500)||inAnyBuilding(x,y,120)||isInLake(x,y,100)));
   campaignCityEvent={x:x,y:y,expiresAt:Date.now()+180000,enemyIds:[]};
   for(var i=0;i<3;i++){var a=i*Math.PI*2/3,ex=x+Math.cos(a)*75,ey=y+Math.sin(a)*75,id='street-event-'+Date.now()+'-'+i;var foe={id:id,x:ex,y:ey,r:15,speed:94,hp:70,maxHp:70,damage:11,hasWeapon:i!==0,hasPistol:i===2,shootCooldown:1.2,nickname:['Грабитель','Налётчик','Вооружённый'][i],isBoss:false,state:'idle',attackCooldown:0,lastSeenX:ex,lastSeenY:ey,respawnAt:0,bobPhase:Math.random()*6,gangId:i===1?'blue':'red',cityEventId:id};enemies.push(foe);campaignCityEvent.enemyIds.push(id);}
   toast('🚨 Событие: ограбление на улице! Найди красную отметку на карте');
  }
  function updateCampaignCityEvents(dt){
   if(!campaignActive())return;
   if(!campaignCityEvent){campaignCityEventTimer-=dt;if(campaignCityEventTimer<=0){startCampaignCityEvent();campaignCityEventTimer=170+Math.random()*90;}return;}
   if(Date.now()>campaignCityEvent.expiresAt){var ids=campaignCityEvent.enemyIds;enemies=enemies.filter(function(e){return ids.indexOf(e.cityEventId)<0;});campaignCityEvent=null;toast('Событие на улице завершилось');return;}
   var allDown=campaignCityEvent.enemyIds.every(function(id){var e=enemies.find(function(v){return v.cityEventId===id;});return !e||e.hp<=0;});
   if(allDown){save.coins+=120;markDirty();writeSave();toast('💵 Ограбление сорвано! Награда 120');campaignCityEvent=null;}
  }
  function hideCampaignTaxiBoard(){if(campaignTaxiBoardButton&&campaignTaxiBoardButton.parentNode)campaignTaxiBoardButton.parentNode.removeChild(campaignTaxiBoardButton);campaignTaxiBoardButton=null;if(campaignTaxiHudButton&&campaignTaxiHudButton.parentNode)campaignTaxiHudButton.parentNode.removeChild(campaignTaxiHudButton);campaignTaxiHudButton=null;if(campaignTaxiSkipHudButton&&campaignTaxiSkipHudButton.parentNode)campaignTaxiSkipHudButton.parentNode.removeChild(campaignTaxiSkipHudButton);campaignTaxiSkipHudButton=null;}
  function showCampaignTaxiBoard(){if(!campaignTaxiBoardButton){campaignTaxiBoardButton=document.createElement('button');campaignTaxiBoardButton.type='button';campaignTaxiBoardButton.textContent='🚕 Сесть в такси';campaignTaxiBoardButton.style.cssText='display:block;width:100%;margin:8px 0;padding:13px;border:0;border-radius:12px;background:#d9ad45;color:#171717;font-weight:900;font-size:15px';campaignTaxiBoardButton.onclick=boardCampaignTaxi;document.getElementById('phoneHome').appendChild(campaignTaxiBoardButton);}if(!campaignTaxiHudButton){campaignTaxiHudButton=document.createElement('button');campaignTaxiHudButton.type='button';campaignTaxiHudButton.textContent='🚕 СЕСТЬ В ТАКСИ';campaignTaxiHudButton.style.cssText='position:absolute;right:14px;bottom:158px;z-index:42;padding:14px 16px;border:2px solid #ffe6a0;border-radius:14px;background:linear-gradient(145deg,#f3c95b,#b77a21);color:#17120a;font-weight:900;font-size:14px;box-shadow:0 5px 18px #000b;touch-action:manipulation';campaignTaxiHudButton.onclick=boardCampaignTaxi;(gameContainer||document.body).appendChild(campaignTaxiHudButton);}}
  function showCampaignTaxiSkipButton(){if(!campaignTaxiSkipHudButton){campaignTaxiSkipHudButton=document.createElement('button');campaignTaxiSkipHudButton.type='button';campaignTaxiSkipHudButton.id='campaignTaxiSkipHudButton';campaignTaxiSkipHudButton.textContent='⚡ ПРОПУСТИТЬ ПОЕЗДКУ · $50';campaignTaxiSkipHudButton.style.cssText='position:absolute;left:50%;transform:translateX(-50%);bottom:92px;z-index:75;padding:12px 16px;border:2px solid #ffe6a0;border-radius:13px;background:linear-gradient(145deg,#347ca8,#19445f);color:#fff;font-weight:900;font-size:13px;box-shadow:0 5px 18px #000b;touch-action:manipulation;white-space:nowrap';campaignTaxiSkipHudButton.onclick=skipCampaignTaxiRide;(gameContainer||document.body).appendChild(campaignTaxiSkipHudButton);}campaignTaxiSkipHudButton.style.display='block';}
  function nearestRoad(v){var best=TRAFFIC_ROADS[0],dist=Infinity;for(var i=0;i<TRAFFIC_ROADS.length;i++){var d=Math.abs(TRAFFIC_ROADS[i]-v);if(d<dist){dist=d;best=TRAFFIC_ROADS[i];}}return best;}
  function showPhoneContacts(){var home=document.getElementById('phoneHome');home.style.display='none';var panel=document.getElementById('phoneContactsPanel');if(!panel){panel=document.createElement('div');panel.id='phoneContactsPanel';panel.style.cssText='display:none;padding:10px;color:#15232a';panel.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:12px"><button type="button" id="phoneContactsBack" style="border:0;border-radius:8px;padding:8px 13px;background:#233b36;color:#fff">‹ Назад</button><b style="font-size:18px">Контакты</b></div><div style="padding:13px;border-radius:12px;background:#ffffffa8;margin-bottom:9px"><b>🚕 Такси · диспетчер</b><div style="font-size:12px;margin:5px 0 10px">Вызов машины к твоему местоположению</div><button type="button" id="phoneCallTaxi" style="width:100%;border:0;border-radius:9px;padding:12px;background:#d6ad46;color:#171717;font-weight:900">📞 Позвонить</button></div>';document.querySelector('#phoneOverlay .phone-shell').appendChild(panel);document.getElementById('phoneContactsBack').onclick=function(){panel.style.display='none';home.style.display='block';};document.getElementById('phoneCallTaxi').onclick=callCampaignTaxi;}panel.style.display='block';}
  function callCampaignTaxi(){if(!campaignActive()){toast('Такси доступно в сюжетном режиме',true);return;}if(campaignTaxi){toast('Такси уже вызвано');return;}var a=player.dir+Math.PI*.65;campaignTaxi={x:Math.max(80,Math.min(WORLD_W-80,player.x+Math.cos(a)*620)),y:Math.max(80,Math.min(WORLD_H-80,player.y+Math.sin(a)*620)),dir:a,state:'pickup',route:[],routeIndex:0};toast('Такси вызвано. Ожидай машину');closePhoneMenu();}
  function buildCampaignRoadRoute(start,end){var sx=nearestRoad(start.x),sy=nearestRoad(start.y),tx=nearestRoad(end.x),ty=nearestRoad(end.y);var a=[{x:start.x,y:start.y},{x:sx,y:start.y},{x:sx,y:sy},{x:tx,y:sy},{x:tx,y:ty},{x:end.x,y:ty},{x:end.x,y:end.y}],b=[{x:start.x,y:start.y},{x:start.x,y:sy},{x:sx,y:sy},{x:sx,y:ty},{x:tx,y:ty},{x:tx,y:end.y},{x:end.x,y:end.y}];function length(p){var d=0;for(var i=1;i<p.length;i++)d+=Math.hypot(p[i].x-p[i-1].x,p[i].y-p[i-1].y);return d;}var src=length(a)<=length(b)?a:b,out=[];for(var j=0;j<src.length;j++)if(!out.length||Math.hypot(src[j].x-out[out.length-1].x,src[j].y-out[out.length-1].y)>3)out.push(src[j]);return out;}
  function updateTaxiMapPanel(){var p=document.getElementById('taxiMapPanel'),go=document.getElementById('taxiMapGo'),skip=document.getElementById('taxiMapSkip'),hint=document.getElementById('taxiMapHint'),overlay=document.getElementById('fullMapOverlay');if(!p)return;p.style.display=campaignTaxiSelecting?'flex':'none';if(overlay)overlay.classList.toggle('taxi-selecting',!!campaignTaxiSelecting);if(hint)hint.textContent=campaignWaypoint?'Пункт назначения выбран · маршрут построен':'Нажми на карту и выбери точку назначения';if(go)go.disabled=!campaignWaypoint;}
  function openTaxiDestinationMap(){campaignTaxiSelecting=true;var overlay=document.getElementById('fullMapOverlay');if(!document.getElementById('taxiMapPanel')){var p=document.createElement('div');p.id='taxiMapPanel';p.style.cssText='display:none;flex-direction:column;gap:7px;width:min(92vw,720px);padding:10px;border:1px solid #d6b45e;border-radius:12px;background:#17231fee;color:#fff;box-sizing:border-box';p.innerHTML='<b>🚕 Куда едем?</b><span id="taxiMapHint" style="font-size:12px;color:#d9e8d8">Нажми на карту и выбери точку назначения</span><div style="display:flex;gap:7px;flex-wrap:wrap"><button id="taxiMapGo" type="button" disabled style="flex:1;min-width:120px;padding:12px;border:0;border-radius:9px;background:#d9ad45;color:#171717;font-weight:900">🚕 Поехать · $35</button><button id="taxiMapSkip" type="button" style="flex:1;min-width:150px;padding:12px;border:0;border-radius:9px;background:#376f9d;color:#fff;font-weight:900">⚡ Пропустить · $50</button></div>';overlay.appendChild(p);document.getElementById('taxiMapGo').onclick=startCampaignTaxiDrive;document.getElementById('taxiMapSkip').onclick=skipCampaignTaxiRide;}overlay.classList.add('active');paintMap(document.getElementById('fullMapCanvas'),true);updateTaxiMapPanel();}
  function startCampaignTaxiDrive(){if(!campaignTaxi||campaignTaxi.state!=='waiting'||!campaignWaypoint)return;if(save.coins<campaignTaxiFare){toast('Недостаточно денег для поездки',true);return;}save.coins-=campaignTaxiFare;markDirty();writeSave();campaignTaxi.route=buildCampaignRoadRoute(campaignTaxi,campaignWaypoint);campaignTaxi.routeIndex=1;campaignTaxi.destination={x:campaignWaypoint.x,y:campaignWaypoint.y};campaignTaxi.state='driving';campaignTaxiSelecting=false;document.getElementById('fullMapOverlay').classList.remove('active');updateTaxiMapPanel();hideCampaignTaxiBoard();showCampaignTaxiSkipButton();toast('Поехали! Водитель везёт тебя по маршруту');}
  function skipCampaignTaxiRide(){if(!campaignTaxi||(campaignTaxi.state!=='waiting'&&campaignTaxi.state!=='driving'))return;var taxiDestination=campaignTaxi.state==='driving'?campaignTaxi.destination:campaignWaypoint;if(!taxiDestination)return;if(save.coins<50){toast('Для пропуска поездки нужно $50',true);return;}save.coins-=50;markDirty();writeSave();campaignTaxiSelecting=false;updateTaxiMapPanel();var fade=document.createElement('div');fade.style.cssText='position:fixed;inset:0;z-index:9999;background:#000;opacity:0;transition:opacity .35s ease';document.body.appendChild(fade);requestAnimationFrame(function(){fade.style.opacity='1';});setTimeout(function(){player.x=taxiDestination.x;player.y=taxiDestination.y;player.isMoving=false;player.mounted=null;inventory.mounted=null;campaignTaxi=null;hideCampaignTaxiBoard();document.getElementById('fullMapOverlay').classList.remove('active');updateTaxiMapPanel();camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));fade.style.opacity='0';setTimeout(function(){if(fade.parentNode)fade.parentNode.removeChild(fade);},380);toast('🚕 Ты прибыл. Списано $50 за быстрый трансфер');},380);}
  function boardCampaignTaxi(){if(!campaignTaxi||campaignTaxi.state!=='waiting')return;openTaxiDestinationMap();}
  function updateCampaignTaxi(dt){if(!campaignTaxi)return;if(!campaignActive()||player.hp<=0){campaignTaxi=null;campaignTaxiSelecting=false;hideCampaignTaxiBoard();var taxiOverlay=document.getElementById('fullMapOverlay');if(taxiOverlay)taxiOverlay.classList.remove('active');updateTaxiMapPanel();return;}var t=campaignTaxi;if(t.state==='pickup'||t.state==='waiting'){var dx=player.x-t.x,dy=player.y-t.y,d=Math.hypot(dx,dy);if(t.state==='pickup'&&d<68){t.state='waiting';showCampaignTaxiBoard();toast('Такси приехало. Открой телефон и нажми Сесть');}else if(t.state==='pickup'&&d>0){t.dir=Math.atan2(dy,dx);var step=Math.min(d-55,190*dt);if(step>0){t.x+=dx/d*step;t.y+=dy/d*step;}}return;}if(t.state==='driving'){var p=t.route[t.routeIndex];if(!p){if(t.destination){player.x=t.destination.x;player.y=t.destination.y;}campaignTaxi=null;hideCampaignTaxiBoard();toast('Ты прибыл в пункт назначения');return;}var dx2=p.x-t.x,dy2=p.y-t.y,d2=Math.hypot(dx2,dy2);if(d2<18){t.routeIndex++;return;}t.dir=Math.atan2(dy2,dx2);var step2=Math.min(d2,235*dt);t.x+=Math.cos(t.dir)*step2;t.y+=Math.sin(t.dir)*step2;player.x=t.x;player.y=t.y;player.dir=t.dir;player.visualDir=t.dir;player.isMoving=true;}}
  function setCampaignWaypointFromCanvas(canvasEl,e){if(!campaignActive()||!canvasEl)return;var rect=canvasEl.getBoundingClientRect(),px=(e.clientX-rect.left)/rect.width*canvasEl.width,py=(e.clientY-rect.top)/rect.height*canvasEl.height;if(campaignWaypoint){var oldX=campaignWaypoint.x/WORLD_W*canvasEl.width,oldY=campaignWaypoint.y/WORLD_H*canvasEl.height;if(Math.hypot(px-oldX,py-oldY)<=Math.max(18,canvasEl.width*.035)){campaignWaypoint=null;toast('GPS-метка удалена');paintMap(canvasEl,canvasEl.id==='fullMapCanvas');if(campaignTaxiSelecting)updateTaxiMapPanel();return;}}campaignWaypoint={x:Math.max(0,Math.min(WORLD_W,px/canvasEl.width*WORLD_W)),y:Math.max(0,Math.min(WORLD_H,py/canvasEl.height*WORLD_H))};toast('GPS-метка установлена');paintMap(canvasEl,canvasEl.id==='fullMapCanvas');if(campaignTaxiSelecting){updateTaxiMapPanel();paintMap(document.getElementById('fullMapCanvas'),true);}}
  function drawCigaretteInHand(x, y, dir) {
    // Сигарета находится у пальцев; при затяжке кисть поднимается к губам.
    var lift=getSmokeDrawPulse(),side=Math.cos(Number(dir)||0)<0?-1:1;
    ctx.save();
    ctx.translate(x + side*(7-3*lift), y - 12 - 5*lift);
    ctx.scale(.78,.78);
    ctx.lineCap='round';
    ctx.strokeStyle='#f2ead8';ctx.lineWidth=2.5;
    // Фильтр ближе ко рту, тлеющий кончик — снаружи, со стороны пальцев.
    ctx.beginPath();ctx.moveTo(-side*7,0);ctx.lineTo(side*2,0);ctx.stroke();
    ctx.strokeStyle='#c58b58';ctx.lineWidth=1.7;
    ctx.beginPath();ctx.moveTo(-side*7,0);ctx.lineTo(-side*4,0);ctx.stroke();
    ctx.fillStyle='#ff6b35';
    ctx.beginPath();ctx.arc(side*2,0,1.7+Math.sin(Date.now()/75)*.35,0,Math.PI*2);ctx.fill();
    ctx.restore();
  }

  function drawPistolInHand(x,y,dir){ctx.save();ctx.translate(x+8,y-4);ctx.rotate(Number(dir)||0);ctx.lineJoin='round';ctx.fillStyle='rgba(0,0,0,.35)';ctx.fillRect(-1,-1,22,9);ctx.fillStyle='#252a2d';ctx.strokeStyle='#090d10';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-2,-4);ctx.lineTo(14,-4);ctx.lineTo(19,-2);ctx.lineTo(19,1);ctx.lineTo(8,1);ctx.lineTo(6,8);ctx.lineTo(1,8);ctx.lineTo(0,1);ctx.lineTo(-2,1);ctx.closePath();ctx.fill();ctx.stroke();ctx.fillStyle='#59636a';ctx.fillRect(1,-3,10,2);ctx.fillStyle='#171b1e';ctx.fillRect(15,-3,6,3);ctx.fillStyle='#8b633d';ctx.fillRect(1,2,4,5);ctx.strokeStyle='#c3cbd0';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(4,-4);ctx.lineTo(4,-6);ctx.lineTo(10,-6);ctx.stroke();ctx.restore();}
  function drawBatInHand(x,y,dir){
    ctx.save();ctx.translate(x+(Math.cos(Number(dir)||0)<0?-12:12),y-2);ctx.scale(.72,.72);ctx.rotate((Number(dir)||0)-.34);ctx.lineCap='round';ctx.lineJoin='round';ctx.shadowColor='rgba(0,0,0,.65)';ctx.shadowBlur=4;
    ctx.strokeStyle='rgba(0,0,0,.65)';ctx.lineWidth=12;ctx.beginPath();ctx.moveTo(-9,2);ctx.lineTo(27,-2);ctx.stroke();
    ctx.strokeStyle='#4b2815';ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(-9,1);ctx.lineTo(27,-2);ctx.stroke();
    ctx.strokeStyle='#a96832';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(-5,0);ctx.lineTo(25,-2);ctx.stroke();
    ctx.strokeStyle='#e1b06b';ctx.lineWidth=1.6;ctx.beginPath();ctx.moveTo(0,-1);ctx.lineTo(21,-2);ctx.moveTo(4,2);ctx.lineTo(16,0);ctx.stroke();
    ctx.strokeStyle='#342016';ctx.lineWidth=7;ctx.beginPath();ctx.moveTo(-9,1);ctx.lineTo(-1,0);ctx.stroke();
    ctx.strokeStyle='#eee0c7';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-7,-3);ctx.lineTo(-6,4);ctx.moveTo(-3,-3);ctx.lineTo(-2,3);ctx.stroke();
    ctx.fillStyle='#e5bb7b';ctx.beginPath();ctx.arc(27,-2,3.7,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#4b2815';ctx.lineWidth=1.3;ctx.stroke();ctx.restore();
  }

  function drawPhoneInHand(x,y,dir){
    // Компактный телефон привязан к правой кисти; при профиле переходит на видимую сторону.
    ctx.save();ctx.translate(x+(Math.cos(Number(dir)||0)<0?-12:12),y-8);ctx.scale(.72,.72);ctx.shadowColor='rgba(0,0,0,.55)';ctx.shadowBlur=3;
    ctx.fillStyle='#111820';ctx.strokeStyle='#87949a';ctx.lineWidth=1.6;roundRect(-5,-13,15,25,3);ctx.fill();ctx.stroke();ctx.shadowBlur=0;
    ctx.fillStyle='#263f48';roundRect(-3,-10,11,18,1.5);ctx.fill();ctx.fillStyle='#75d9df';ctx.fillRect(-1,-8,7,2);ctx.fillStyle='#d5f4e8';ctx.fillRect(-1,-3,7,1.5);
    ctx.fillStyle='#7fa7a4';ctx.beginPath();ctx.arc(2.5,10,1.2,0,Math.PI*2);ctx.fill();ctx.restore();
  }
  var adaptiveShadowRange=(window.matchMedia&&window.matchMedia('(pointer:coarse)').matches)?650:950;
  function shouldDrawEntityShadow(x,y){
    if(!save.settings||save.settings.objectShadows===false)return false;
    var dx=Math.abs(x-player.x),dy=Math.abs(y-player.y);
    return dx<adaptiveShadowRange&&dy<adaptiveShadowRange;
  }
  function drawObjectShadow(x,y,rx,ry,alpha,worldX,worldY){
    if(!shouldDrawEntityShadow(Number.isFinite(worldX)?worldX:x,Number.isFinite(worldY)?worldY:y))return;
    ctx.fillStyle='rgba(0,0,0,'+(alpha==null?0.16:alpha)+')';
    ctx.beginPath();ctx.ellipse(x+3,y+5,Math.max(2,rx),Math.max(1,ry),0,0,Math.PI*2);ctx.fill();
  }

  // 50 отдельных кузовов, классов и расцветок; внутриигровые названия вымышлены.
  var CAR_MODELS=[["Crown Regent","Mercedes S-Class","luxury","#263b50","#c5b27c"],["Apex Sovereign","Mercedes E-Class","sedan","#e7e5df","#8e9ba5"],["Valkyrie S8","Audi A8","luxury","#343b43","#b5c3ce"],["Valkyrie RS","Audi RS7","sport","#53616c","#e4e6e2"],["Monarch Continental","Bentley Continental","luxury","#173c35","#d1b06a"],["Monarch Brook","Bentley Flying Spur","luxury","#242b32","#b7a17b"],["Vortex Raging Bull","Lamborghini Aventador","super","#d6b52d","#202020"],["Vortex Tempesta","Lamborghini Huracan","super","#e15b32","#e6e6e6"],["Mistral 720","McLaren 720S","super","#e66b25","#17191b"],["Mistral Arrow","McLaren Artura","super","#a9c5c6","#272b30"],["Nightblade GT","Dodge Challenger","muscle","#7d2026","#e2d7bf"],["Nightblade Charger","Dodge Charger","muscle","#25272b","#b8b8b8"],["Redline Mustang","Ford Mustang","muscle","#b52d2b","#f1eee4"],["Redline Shelby","Ford Shelby","muscle","#f0f0eb","#232323"],["Ironhorse F-150","Ford F-150","pickup","#526c58","#c1c5c1"],["Ironhorse Raptor","Ford Raptor","pickup","#b9a17c","#30343a"],["Liberty Crown","Chevrolet Corvette","super","#1b5b79","#e9e9e9"],["Liberty Camaro","Chevrolet Camaro","muscle","#e5a72c","#292929"],["Liberty Silverado","Chevrolet Silverado","pickup","#7b858b","#262b2e"],["Liberty Tahoe","Chevrolet Tahoe","suv","#202b35","#9ca8a9"],["Patriot Grand","Jeep Grand Cherokee","suv","#46534a","#b5b09c"],["Patriot Wrangler","Jeep Wrangler","suv","#a6a18b","#252a2a"],["Ranger Bronco","Ford Bronco","suv","#c1a06d","#313331"],["Ranger Explorer","Ford Explorer","suv","#344d63","#d0d0c8"],["Atlas Navigator","Lincoln Navigator","luxury","#30343a","#b4a98d"],["Atlas Escalade","Cadillac Escalade","suv","#252b32","#c0c5c7"],["Metro Impala","Chevrolet Impala","sedan","#496071","#c3c6c2"],["Metro Crown Vic","Ford Crown Victoria","sedan","#dedbd0","#222222"],["Metro Fusion","Ford Fusion","sedan","#8b3c37","#c4c6c3"],["Coastal Malibu","Chevrolet Malibu","sedan","#aeb9bd","#2b3034"],["Pacific Camry","Toyota Camry","sedan","#384d63","#c4c4bf"],["Pacific Supra","Toyota Supra","sport","#d94c37","#f0eee7"],["Pacific Tundra","Toyota Tundra","pickup","#7b887e","#272d30"],["Shogun GTR","Nissan GT-R","sport","#353d4c","#c3c8cc"],["Shogun Z","Nissan Z","sport","#d4a33a","#252525"],["Shogun Armada","Nissan Armada","suv","#555b60","#c3c2b9"],["Kaiser M5","BMW M5","sport","#344f68","#d4d7d4"],["Kaiser 7 Series","BMW 7 Series","luxury","#252a30","#c0b49a"],["Kaiser X7","BMW X7","suv","#626b70","#252525"],["Silverline C-Class","Mercedes C-Class","sedan","#6b7780","#d0d0c8"],["Silverline G-Wagon","Mercedes G-Class","suv","#66735d","#242a29"],["Eurostar Panamera","Porsche Panamera","sport","#6d3434","#d8d1c4"],["Eurostar 911","Porsche 911","sport","#e1d8c6","#22272a"],["Eurostar Cayenne","Porsche Cayenne","suv","#3c4d48","#c5b68f"],["Cobalt Viper","Dodge Viper","super","#b52e31","#f1e9d8"],["Cobalt Charger SRT","Dodge Charger SRT","muscle","#2e3439","#c2a15f"],["Highway Express","Chevrolet Express","van","#dedbd0","#8e3434"],["Highway Transit","Ford Transit","van","#e0e1dc","#2e5265"],["City Hopper","Mini Cooper","hatch","#c5b53c","#26343a"],["City Dart","Honda Civic Type R","sport","#d9d8d2","#b52d2b"]];
  function pickCarModel(randFn){return Math.floor((randFn?randFn():Math.random())*CAR_MODELS.length);}
  function drawDirectionalVehicle(x,y,dir,type,modelId,paintOverride){
    if(type==='bike'||type==='bicycle'){var bicycle=type==='bicycle';ctx.save();ctx.translate(x,y);ctx.rotate((Number(dir)||0)+Math.PI/2);if(shouldDrawEntityShadow(x,y)){ctx.fillStyle='rgba(0,0,0,.3)';ctx.beginPath();ctx.ellipse(0,4,8,18,0,0,Math.PI*2);ctx.fill();}ctx.strokeStyle='#171b1d';ctx.lineWidth=3.5;ctx.beginPath();ctx.arc(0,-13,6,0,Math.PI*2);ctx.arc(0,13,6,0,Math.PI*2);ctx.stroke();ctx.strokeStyle=bicycle?'#b9c3c0':'#aeb7bd';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(0,-13);ctx.lineTo(-5,0);ctx.lineTo(0,13);ctx.lineTo(5,0);ctx.lineTo(0,-13);ctx.stroke();if(!bicycle){ctx.fillStyle='#252b30';ctx.beginPath();ctx.ellipse(0,-1,4,10,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d5d9dc';ctx.fillRect(-3,-8,6,3);}else{ctx.fillStyle='#222';ctx.fillRect(-4,-5,8,2);ctx.fillRect(-4,7,8,2);}ctx.restore();return;}
    if(type==='car'){
      var model=CAR_MODELS[((Number(modelId)||0)%CAR_MODELS.length+CAR_MODELS.length)%CAR_MODELS.length],style=model[2],body=paintOverride||model[3],trim=model[4];
      var wide=style==='pickup'||style==='suv'||style==='van'?14:style==='super'||style==='sport'?11.5:12.5;
      var long=style==='pickup'?27:style==='van'?25:style==='suv'||style==='luxury'?24:style==='super'?23:style==='hatch'?19:style==='muscle'?25:22;
      ctx.save();ctx.translate(x,y);ctx.rotate((Number(dir)||0)+Math.PI/2);
      if(shouldDrawEntityShadow(x,y)){ctx.fillStyle='rgba(0,0,0,.34)';ctx.beginPath();ctx.ellipse(1,4,wide+3,long+5,0,0,Math.PI*2);ctx.fill();}
      ctx.fillStyle='#111416';ctx.fillRect(-wide-2,-long+7,4,9);ctx.fillRect(wide-2,-long+7,4,9);ctx.fillRect(-wide-2,long-16,4,9);ctx.fillRect(wide-2,long-16,4,9);
      ctx.fillStyle='#737b7e';ctx.fillRect(-wide-1,-long+9,2,5);ctx.fillRect(wide-1,-long+9,2,5);ctx.fillRect(-wide-1,long-14,2,5);ctx.fillRect(wide-1,long-14,2,5);
      ctx.fillStyle='#15191c';
      if(style==='pickup'){ctx.beginPath();ctx.moveTo(-wide,-long+5);ctx.lineTo(wide,-long+5);ctx.lineTo(wide,long-3);ctx.lineTo(-wide,long-3);ctx.closePath();ctx.fill();}
      else if(style==='super'){ctx.beginPath();ctx.moveTo(-wide*.72,-long);ctx.lineTo(wide*.72,-long);ctx.lineTo(wide,long-7);ctx.lineTo(wide*.72,long);ctx.lineTo(-wide*.72,long);ctx.lineTo(-wide,long-7);ctx.closePath();ctx.fill();}
      else{roundRect(-wide,-long,wide*2,long*2,style==='suv'||style==='van'?4:style==='muscle'?5:7);ctx.fill();}
      ctx.fillStyle=body;
      if(style==='pickup'){roundRect(-wide,-long+3,wide*2,long*2-6,3);ctx.fill();}
      else if(style==='super'){ctx.beginPath();ctx.moveTo(-wide*.68,-long+1);ctx.lineTo(wide*.68,-long+1);ctx.lineTo(wide,long-7);ctx.lineTo(wide*.7,long-1);ctx.lineTo(-wide*.7,long-1);ctx.lineTo(-wide,long-7);ctx.closePath();ctx.fill();}
      else{roundRect(-wide+1,-long+1,(wide-1)*2,long*2-2,style==='suv'||style==='van'?3:style==='muscle'?4:6);ctx.fill();}
      ctx.fillStyle=style==='van'?'#253943':'#1c303a';
      var roofW=style==='pickup'?wide*.68:style==='super'?wide*.68:wide*.78,roofL=style==='van'?long*.48:style==='suv'?long*.52:long*.43;
      roundRect(-roofW,-roofL,roofW*2,roofL*2,style==='van'?2:4);ctx.fill();
      ctx.fillStyle='#a9c7ce';ctx.globalAlpha=.88;ctx.beginPath();ctx.moveTo(-roofW+2,-roofL+2);ctx.lineTo(roofW-2,-roofL+2);ctx.lineTo(roofW-2,-roofL*.45);ctx.lineTo(-roofW+2,-roofL*.45);ctx.closePath();ctx.fill();
      ctx.globalAlpha=.72;ctx.beginPath();ctx.moveTo(-roofW+2,roofL*.45);ctx.lineTo(roofW-2,roofL*.45);ctx.lineTo(roofW-2,roofL-2);ctx.lineTo(-roofW+2,roofL-2);ctx.closePath();ctx.fill();ctx.globalAlpha=1;
      ctx.fillStyle=trim;ctx.fillRect(-wide*.72,-long+2,wide*1.44,2.2);
      ctx.fillStyle='#f8e7b0';ctx.fillRect(-wide+2,-long+3,wide*.42,2.6);ctx.fillRect(wide*.58,-long+3,wide*.42,2.6);
      ctx.fillStyle='#b8322b';ctx.fillRect(-wide+2,long-5,wide*.42,2.6);ctx.fillRect(wide*.58,long-5,wide*.42,2.6);
      ctx.fillStyle='#15191c';ctx.fillRect(-wide*.55,long-2,wide*1.1,2);
      if(style==='muscle'||style==='sport'||style==='super'){ctx.fillStyle=trim;ctx.fillRect(-2,-long+4,4,long*1.55);if(style==='super'||style==='sport'){ctx.fillStyle='#171b1e';ctx.fillRect(-wide*.9,long-9,wide*1.8,2);}}
      if(style==='pickup'){ctx.strokeStyle=trim;ctx.lineWidth=1.5;ctx.strokeRect(-wide+2,2,wide*2-4,long-5);}
      if(style==='suv'){ctx.fillStyle=trim;ctx.fillRect(-wide+2,-2,2,8);ctx.fillRect(wide-4,-2,2,8);}
      if(style==='van'){ctx.strokeStyle=trim;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(-wide+2,-2);ctx.lineTo(wide-2,-2);ctx.stroke();}
      if(style==='luxury'){ctx.fillStyle=trim;ctx.fillRect(-1,-long+1,2,long*2-2);}
      ctx.restore();return;
    }
    ctx.save();ctx.translate(x,y);ctx.rotate((Number(dir)||0)+Math.PI/2);
    if(shouldDrawEntityShadow(x,y)){ctx.fillStyle='rgba(0,0,0,.32)';ctx.beginPath();ctx.ellipse(0,3,9,23,0,0,Math.PI*2);ctx.fill();}
    var isBike=type==='bike';ctx.strokeStyle='#171b1b';ctx.lineWidth=isBike?5:4;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,-19);ctx.lineTo(0,19);ctx.stroke();ctx.fillStyle='#171b1b';ctx.beginPath();ctx.ellipse(0,-18,isBike?4:3,isBike?7:6,0,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.ellipse(0,19,isBike?4:3,isBike?7:6,0,0,Math.PI*2);ctx.fill();ctx.strokeStyle=isBike?'#d64c32':'#c6c9c4';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-8,-10);ctx.lineTo(8,-10);ctx.stroke();ctx.fillStyle=isBike?'#b8402f':'#e5e8dc';ctx.beginPath();ctx.ellipse(0,0,isBike?7:5,9,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#262c2b';roundRect(-5,-5,10,12,3);ctx.fill();ctx.restore();
  }

  function drawCatSprite(x,y,dir,moving){
    var phase=Date.now()/115,step=moving?Math.sin(phase)*2.2:0,tail=Math.sin(Date.now()/260)*.22;
    // Координата y — точка касания лап с землёй, как у drawHumanSprite.
    // Корпус кошки не вращаем: поворот всего спрайта раньше поднимал лапы
    // при движении в разных направлениях и создавал эффект парения.
    var facing=Math.cos(Number(dir)||0)<0?-1:1;
    ctx.save();ctx.translate(x,y);ctx.scale(facing,1);
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(0,1,13,4.5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#bd7a3d';ctx.beginPath();ctx.ellipse(0,-12,8,12,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#e6a45e';ctx.beginPath();ctx.ellipse(0,-23,8,7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#bd7a3d';ctx.beginPath();ctx.moveTo(-7,-26);ctx.lineTo(-8,-35);ctx.lineTo(-1,-30);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(7,-26);ctx.lineTo(8,-35);ctx.lineTo(1,-30);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f3c7a0';ctx.beginPath();ctx.arc(-3,-23,1.3,0,Math.PI*2);ctx.arc(3,-23,1.3,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#263326';ctx.beginPath();ctx.arc(-3,-24,1,0,Math.PI*2);ctx.arc(3,-24,1,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#bd7a3d';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,-4);ctx.quadraticCurveTo(13,-7+tail*5,10+tail*8,-16);ctx.stroke();
    // Лапы заканчиваются строго на y=0; при ходьбе двигаются только по горизонтали.
    ctx.strokeStyle='#8c542d';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-4,-6);ctx.lineTo(-5+step,-0.5);ctx.moveTo(4,-6);ctx.lineTo(5-step,-0.5);ctx.stroke();
    ctx.restore();
  }

  // Координаты игрока — центр коллизии, а не место касания ног с землёй.
  // Смещение одинаковое для локального и удалённых игроков.
  var HUMAN_FOOT_OFFSET = 8;
  function getSmokeDrawPulse(){var wave=(Math.sin(Date.now()/850)+1)/2;return Math.pow(wave,5);}
  function drawHumanSprite(x,y,dir,skin,scale,moving,faceColor,smoking,danceType,stuntPose,onVehicle){

    scale=scale||1;
    var smokeLift=smoking?getSmokeDrawPulse():0;
    var angle=Number(dir)||0,phase=Date.now()/175,active=danceType>=1&&danceType<=6;
    var stride=moving&&!active?Math.sin(phase*1.7)*2.5:0;
    var wave=Math.sin(phase),armL=5,armR=5,legL=-stride,legR=stride,tilt=0;
    var rearShift=stuntPose?3:0,headY=-13+rearShift,bodyY=stuntPose?2:0;
    if(active){
      if(danceType===1){armL=-13-wave*3;armR=-13+wave*3;legL=wave*5;legR=-wave*5;}
      else if(danceType===2){armL=-15;armR=10+wave*7;legL=-wave*7;legR=wave*7;tilt=wave*.12;}
      else if(danceType===3){armL=-8-wave*9;armR=-8+wave*9;legL=Math.sin(phase*2)*8;legR=-Math.sin(phase*2)*8;}
      else if(danceType===4){armL=12+wave*5;armR=12-wave*5;legL=wave*9;legR=-wave*9;tilt=Math.sin(phase*2)*.18;}
      else if(danceType===5){armL=-16;armR=-16;legL=Math.sin(phase*2)*10;legR=-Math.sin(phase*2+Math.PI)*10;tilt=Math.sin(phase)*.1;}
      else{var sixSevenWave=Math.cos(Date.now()/500);armL=-7+14*sixSevenWave;armR=-7-14*sixSevenWave;legL=0;legR=0;tilt=0;}
    }else if(stuntPose){armL=-2;armR=-13;legL=-1;legR=2;}
    ctx.save();
    // Тень стоит непосредственно под точкой контакта ног с землёй.
    if(!onVehicle&&shouldDrawEntityShadow(x,y)){
      ctx.fillStyle='rgba(0,0,0,.38)';ctx.beginPath();
      ctx.ellipse(x,y+2*scale,10*scale,4.5*scale,0,0,Math.PI*2);ctx.fill();
    }
    // x/y здесь уже являются точкой опоры ног, а не центром коллизии.
    ctx.translate(x,y);ctx.scale(scale,scale);
    // Спрайт всегда стоит вертикально: меняется только ширина силуэта и сторона профиля.
    ctx.translate(0,-15);
    var horizontalFacing=Math.cos(angle),sideAmount=Math.abs(horizontalFacing);
    var profileWidth=1-sideAmount*0.34;
    ctx.scale(horizontalFacing<0?-profileWidth:profileWidth,1);
    ctx.rotate(tilt);
    // Ноги двигаются попеременно, но корпус и точка опоры остаются на месте.
    ctx.strokeStyle='#282421';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();
    ctx.moveTo(-3,7+bodyY);ctx.lineTo(-5+legL,15);ctx.moveTo(4,7+bodyY);ctx.lineTo(6+legR,15);ctx.stroke();
    ctx.fillStyle='#171c20';ctx.fillRect(-8+legL,13,7,4);ctx.fillRect(3+legR,13,7,4);ctx.fillStyle='#788087';ctx.fillRect(-7+legL,13,4,1);ctx.fillRect(4+legR,13,4,1);
    ctx.fillStyle=skin.pants||'#35465b';ctx.fillRect(-7+legL,7+bodyY,5,8);ctx.fillRect(2+legR,7+bodyY,5,8);
    ctx.fillStyle=skin.accent;ctx.strokeStyle=skin.outline;ctx.lineWidth=1.8;
    roundRect(-8,-7+bodyY,16,17,5);ctx.fill();ctx.stroke();
    ctx.save();ctx.fillStyle='rgba(255,255,255,.13)';ctx.fillRect(-6,-5+bodyY,2,11);ctx.fillStyle='rgba(0,0,0,.18)';ctx.fillRect(4,-4+bodyY,2,10);ctx.strokeStyle='rgba(245,235,215,.48)';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(0,-5+bodyY);ctx.lineTo(0,8+bodyY);ctx.stroke();ctx.fillStyle='rgba(12,18,22,.24)';ctx.fillRect(-6,1+bodyY,4,4);ctx.fillRect(2,1+bodyY,4,4);ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(-7,-5+bodyY,3,2);ctx.fillRect(4,-5+bodyY,3,2);ctx.restore();
    // Тканевые детали одежды: центральный шов, карман и манжеты для читаемого силуэта.
    ctx.save();ctx.strokeStyle='rgba(235,240,238,.34)';ctx.lineWidth=.85;ctx.beginPath();ctx.moveTo(0,-5+bodyY);ctx.lineTo(0,8+bodyY);ctx.moveTo(-6,-1+bodyY);ctx.lineTo(-3,-1+bodyY);ctx.moveTo(3,-1+bodyY);ctx.lineTo(6,-1+bodyY);ctx.stroke();ctx.fillStyle='rgba(12,18,22,.20)';ctx.fillRect(-6,1+bodyY,4,4);ctx.fillRect(2,1+bodyY,4,4);ctx.strokeStyle='rgba(255,255,255,.22)';ctx.beginPath();ctx.moveTo(-7,-5+bodyY);ctx.lineTo(-5,-3+bodyY);ctx.moveTo(7,-5+bodyY);ctx.lineTo(5,-3+bodyY);ctx.stroke();ctx.restore();
    ctx.strokeStyle=skin.body;ctx.lineWidth=4;ctx.beginPath();
    ctx.moveTo(-7,-3+bodyY);ctx.lineTo(-12,armL+bodyY);
    if(smoking){var smokeHandX=7-3*smokeLift,smokeHandY=-5-5*smokeLift;ctx.moveTo(7,-3+bodyY);ctx.lineTo(smokeHandX+2,-5+bodyY);ctx.lineTo(smokeHandX,smokeHandY+bodyY);}
    else{ctx.moveTo(7,-3+bodyY);ctx.lineTo(12,armR+bodyY);}
    ctx.stroke();
    ctx.fillStyle=skin.body||'#bd8968';ctx.beginPath();ctx.arc(-12,armL+bodyY,2.1,0,Math.PI*2);ctx.arc(smoking?7:12,smoking?-5-5*smokeLift:armR+bodyY,2.1,0,Math.PI*2);ctx.fill();
    // Голова направлена по ходу движения: вниз — лицо, вверх — затылок,
    // вбок — профиль; на диагоналях переход получается плавным.
    ctx.fillStyle=faceColor||skin.body||'#bd8968';ctx.beginPath();ctx.arc(0,headY,7,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=skin.outline;ctx.lineWidth=1.5;ctx.stroke();
    var hair=skin.hairColor||'#39271f',hs=skin.hairStyle||'short';ctx.fillStyle=hair;
    if(hs==='spiky'){ctx.beginPath();ctx.moveTo(-7,headY-3);ctx.lineTo(-6,headY-10);ctx.lineTo(-2,headY-5);ctx.lineTo(1,headY-12);ctx.lineTo(3,headY-5);ctx.lineTo(7,headY-9);ctx.lineTo(7,headY-1);ctx.closePath();ctx.fill();}
    else if(hs==='mohawk'){ctx.fillRect(-2,headY-12,4,10);ctx.fillRect(-4,headY-4,8,3);}
    else if(hs==='long'||hs==='bob'||hs==='ponytail'||hs==='fringe'){
      ctx.beginPath();ctx.arc(0,headY-3,7,Math.PI,Math.PI*2);ctx.fill();
      if(hs==='long'||hs==='bob'){ctx.fillRect(-7,headY-4,3,hs==='long'?14:10);ctx.fillRect(4,headY-4,3,hs==='long'?14:10);}
      if(hs==='ponytail')ctx.fillRect(5,headY-3,4,12);
      if(hs==='fringe'){ctx.beginPath();ctx.moveTo(-6,headY-4);ctx.lineTo(5,headY-3);ctx.lineTo(2,headY+1);ctx.closePath();ctx.fill();}
    }else if(hs==='curly'){for(var hc=-5;hc<=5;hc+=5){ctx.beginPath();ctx.arc(hc,headY-6,4,0,Math.PI*2);ctx.fill();}}
    else if(hs!=='bald'){ctx.beginPath();ctx.arc(0,headY-3,7,Math.PI,Math.PI*2);ctx.fill();}
    var facingScreen=Math.sin(angle),faceAlpha=Math.max(0,Math.min(1,(facingScreen+0.28)/0.62));
    var sideView=Math.abs(facingScreen)<=.48;
    if(faceAlpha>0.02){
      ctx.save();ctx.globalAlpha=faceAlpha;ctx.fillStyle=skin.eyeColor||'#2b211b';ctx.beginPath();
      if(sideView){ctx.arc(cosProfileEye(angle),headY,1.15,0,Math.PI*2);}
      else{ctx.arc(-3,headY,1,0,Math.PI*2);ctx.arc(3,headY,1,0,Math.PI*2);}
      ctx.fill();
      // Небольшой рот виден на всех открытых лицах; маска закрывает его ниже.
      if(skin.accessory!=='mask'&&skin.accessory!=='respirator'){
        ctx.strokeStyle='#633d35';ctx.lineWidth=1.15;ctx.lineCap='round';ctx.beginPath();
        if(sideView){var mx=cosProfileEye(angle);ctx.moveTo(mx-1,headY+3.2);ctx.quadraticCurveTo(mx,headY+4.1,mx+1,headY+3.2);}
        else{ctx.moveTo(-2,headY+3.1);ctx.quadraticCurveTo(0,headY+4.5,2,headY+3.1);}
        ctx.stroke();
      }
      if(skin.accessory==='glasses'||skin.accessory==='shades'){
        ctx.strokeStyle=skin.accessory==='shades'?'#111820':'#252525';ctx.fillStyle=skin.accessory==='shades'?'#202a33':'rgba(190,225,240,.3)';ctx.lineWidth=1;
        if(sideView){ctx.beginPath();ctx.arc(cosProfileEye(angle),headY,2.4,0,Math.PI*2);ctx.fill();ctx.stroke();}
        else{[-3,3].forEach(function(ex){ctx.beginPath();ctx.arc(ex,headY,2.4,0,Math.PI*2);ctx.fill();ctx.stroke();});ctx.beginPath();ctx.moveTo(-1,headY);ctx.lineTo(1,headY);ctx.stroke();}
      }
      ctx.restore();
    }
    if(skin.accessory==='mask'||skin.accessory==='respirator'){
      ctx.save();ctx.globalAlpha=Math.max(.15,faceAlpha);ctx.fillStyle=skin.accessory==='mask'?'#526b72':'#a7b3b0';roundRect(-5,headY+2,10,5,2);ctx.fill();
      if(skin.accessory==='respirator'){ctx.fillStyle='#303c40';ctx.beginPath();ctx.arc(0,headY+5,2,0,Math.PI*2);ctx.fill();}ctx.restore();
    }
    if(skin.accessory==='bandana'){ctx.fillStyle='#a53b3b';ctx.fillRect(-7,headY-5,14,3);}
    if(skin.accessory==='earring'){ctx.fillStyle='#f2d16b';ctx.beginPath();ctx.arc(7,headY+3,1.5,0,Math.PI*2);ctx.fill();}
    if(skin.accessory==='headphones'){ctx.strokeStyle='#24282b';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,headY-2,9,Math.PI,Math.PI*2);ctx.stroke();ctx.fillStyle='#7d858b';ctx.fillRect(-9,headY-3,3,6);ctx.fillRect(6,headY-3,3,6);}
    if(skin.accessory==='scarf'){ctx.fillStyle='#a73f45';ctx.fillRect(-7,-6+bodyY,14,4);ctx.fillRect(3,-3+bodyY,3,9);}
    if(skin.hat&&skin.hat!=='none'){
      ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
      if(skin.hat==='cap'){
        ctx.fillStyle='#20272d';ctx.strokeStyle=skin.outline;ctx.lineWidth=1.2;
        ctx.beginPath();ctx.moveTo(-7,headY-3);ctx.quadraticCurveTo(-7,headY-12,0,headY-12);ctx.quadraticCurveTo(7,headY-11,7,headY-3);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle=skin.accent;ctx.beginPath();ctx.ellipse(2,headY-3,8,2.2,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.fillStyle='rgba(255,255,255,.2)';ctx.fillRect(-3,headY-10,5,1.2);
      }else if(skin.hat==='beanie'){
        ctx.fillStyle=skin.accent;ctx.strokeStyle=skin.outline;ctx.lineWidth=1.2;
        roundRect(-7,headY-12,14,9,4);ctx.fill();ctx.stroke();ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(-5,headY-6,10,1);
        ctx.strokeStyle='rgba(20,20,20,.35)';ctx.beginPath();ctx.moveTo(-5,headY-4);ctx.lineTo(5,headY-4);ctx.stroke();
      }else if(skin.hat==='cowboy'){
        ctx.fillStyle='#6b4930';ctx.strokeStyle=skin.outline;ctx.lineWidth=1.2;
        ctx.beginPath();ctx.ellipse(0,headY-4,12,3,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(-6,headY-5);ctx.lineTo(-4,headY-12);ctx.quadraticCurveTo(0,headY-15,4,headY-12);ctx.lineTo(6,headY-5);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#d2a34b';ctx.fillRect(-5,headY-8,10,1.5);
      }else if(skin.hat==='helmet'){
        ctx.fillStyle='#596c62';ctx.strokeStyle=skin.outline;ctx.lineWidth=1.2;
        ctx.beginPath();ctx.arc(0,headY-4,8,Math.PI,Math.PI*2);ctx.lineTo(8,headY-3);ctx.lineTo(-8,headY-3);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(-4,headY-11,5,1.5);
      }else if(skin.hat==='crown'){
        ctx.fillStyle='#d6ad45';ctx.strokeStyle='#6e4b18';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(-8,headY-4);ctx.lineTo(-7,headY-12);ctx.lineTo(-2,headY-8);ctx.lineTo(0,headY-14);ctx.lineTo(3,headY-8);ctx.lineTo(8,headY-12);ctx.lineTo(8,headY-4);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#fff0a5';ctx.fillRect(-5,headY-4,10,1);
      }else if(skin.hat==='hood'){
        ctx.strokeStyle=skin.accent;ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,headY-2,9,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
        ctx.strokeStyle=skin.outline;ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,headY-2,9,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
      }else if(skin.hat==='beret'){
        ctx.fillStyle=skin.accent;ctx.strokeStyle=skin.outline;ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(0,headY-8,8,4,-.15,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.arc(1,headY-12,1.2,0,Math.PI*2);ctx.fill();
      }else if(skin.hat==='panama'){
        ctx.fillStyle='#b89a68';ctx.strokeStyle=skin.outline;ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(0,headY-4,10,3,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(-6,headY-5);ctx.quadraticCurveTo(-5,headY-12,0,headY-12);ctx.quadraticCurveTo(5,headY-12,6,headY-5);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#754d32';ctx.fillRect(-6,headY-6,12,1.5);
      }
      ctx.restore();
    }
    // Новый слой детализации модели: объём одежды, воротник, швы, карманы и черты лица.
    // Рисуется поверх базового силуэта и использует выбранные игроком цвета.
    ctx.save();
    var shirtShade=skin.accent||'#46596b',pantsShade=skin.pants||'#35465b';
    // Объём плеч и боковые тени на куртке/футболке.
    ctx.fillStyle='rgba(0,0,0,.19)';
    ctx.beginPath();ctx.moveTo(-7,-6+bodyY);ctx.quadraticCurveTo(-11,-5+bodyY,-10,1+bodyY);ctx.lineTo(-7,5+bodyY);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(7,-6+bodyY);ctx.quadraticCurveTo(11,-5+bodyY,10,1+bodyY);ctx.lineTo(7,5+bodyY);ctx.closePath();ctx.fill();
    // Воротник и внутренняя футболка.
    ctx.fillStyle='rgba(10,15,19,.42)';ctx.beginPath();ctx.moveTo(-5,-7+bodyY);ctx.lineTo(0,-2+bodyY);ctx.lineTo(5,-7+bodyY);ctx.lineTo(3,-9+bodyY);ctx.lineTo(-3,-9+bodyY);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(225,229,222,.58)';ctx.beginPath();ctx.moveTo(-3,-7+bodyY);ctx.lineTo(0,-3+bodyY);ctx.lineTo(3,-7+bodyY);ctx.lineTo(1,-8+bodyY);ctx.lineTo(-1,-8+bodyY);ctx.closePath();ctx.fill();
    // Фактура ткани: плечевые швы, складки и нижняя кромка.
    ctx.strokeStyle='rgba(245,245,235,.25)';ctx.lineWidth=.75;ctx.beginPath();
    ctx.moveTo(-6,-5+bodyY);ctx.lineTo(-3,-2+bodyY);ctx.moveTo(6,-5+bodyY);ctx.lineTo(3,-2+bodyY);
    ctx.moveTo(-6,6+bodyY);ctx.quadraticCurveTo(0,8+bodyY,6,6+bodyY);
    ctx.moveTo(-5,2+bodyY);ctx.lineTo(-3,4+bodyY);ctx.moveTo(5,1+bodyY);ctx.lineTo(3,3+bodyY);ctx.stroke();
    // Карманы с клапанами и маленькими пуговицами.
    ctx.fillStyle='rgba(8,13,17,.22)';ctx.fillRect(-6,-1+bodyY,4,4);ctx.fillRect(2,-1+bodyY,4,4);
    ctx.strokeStyle='rgba(225,232,225,.42)';ctx.lineWidth=.65;ctx.strokeRect(-6,-1+bodyY,4,4);ctx.strokeRect(2,-1+bodyY,4,4);
    ctx.fillStyle='rgba(230,220,190,.65)';ctx.beginPath();ctx.arc(-4,0+bodyY,.55,0,Math.PI*2);ctx.arc(4,0+bodyY,.55,0,Math.PI*2);ctx.fill();
    // Пояс, шлёвки и боковые складки брюк.
    ctx.fillStyle='rgba(12,17,20,.48)';ctx.fillRect(-7,6+bodyY,14,1.5);
    ctx.fillStyle='rgba(205,183,132,.72)';ctx.fillRect(-1,6+bodyY,2,1.5);
    ctx.strokeStyle='rgba(235,240,235,.22)';ctx.lineWidth=.7;ctx.beginPath();
    ctx.moveTo(-5,8);ctx.lineTo(-4+legL,12);ctx.moveTo(5,8);ctx.lineTo(4+legR,12);ctx.stroke();
    // Обувь получает отдельную подошву и блик.
    ctx.fillStyle='#080d11';ctx.beginPath();ctx.ellipse(-5+legL,15.2,4.2,1.8,0,0,Math.PI*2);ctx.ellipse(6+legR,15.2,4.2,1.8,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='rgba(220,225,222,.55)';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(-8+legL,15);ctx.lineTo(-3+legL,15);ctx.moveTo(3+legR,15);ctx.lineTo(8+legR,15);ctx.stroke();
    // Уши, нос и светотень лица — направление взгляда уже учитывается базовым рендером.
    ctx.fillStyle=faceColor||skin.body||'#bd8968';
    ctx.beginPath();ctx.ellipse(-6.5,headY+.3,1.35,2.1,0,0,Math.PI*2);ctx.ellipse(6.5,headY+.3,1.35,2.1,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(45,28,23,.18)';ctx.beginPath();ctx.arc(0,headY+1.5,5.7,.15,Math.PI-.15);ctx.fill();
    if(faceAlpha>.25){ctx.fillStyle='rgba(255,225,200,.42)';ctx.beginPath();ctx.ellipse(sideView?cosProfileEye(angle):0,headY+1.1,sideView?1.1:2.1,1,0,0,Math.PI*2);ctx.fill();}
    // Тонкие пряди добавляют объём причёске, не меняя выбранную форму.
    if(hs!=='bald'&&skin.hat!=='helmet'&&skin.hat!=='cap'){
      ctx.strokeStyle='rgba(255,255,255,.17)';ctx.lineWidth=.7;ctx.beginPath();
      ctx.moveTo(-4,headY-7);ctx.quadraticCurveTo(-1,headY-10,2,headY-7);
      ctx.moveTo(1,headY-5);ctx.quadraticCurveTo(4,headY-8,5,headY-5);ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }
  function cosProfileEye(a){return Math.cos(a)>=0?3:-3;}
  function drawJoystick() {
    var alpha = joystick.active ? 0.85 : 0.3;
    ctx.fillStyle = 'rgba(255,255,255,' + (alpha*0.22) + ')';
    ctx.beginPath(); ctx.arc(joystick.baseX, joystick.baseY, joystick.baseRadius, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,' + (alpha*0.7) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(joystick.baseX, joystick.baseY, joystick.baseRadius, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + alpha + ')';
    ctx.beginPath(); ctx.arc(joystick.knobX, joystick.knobY, joystick.knobRadius, 0, Math.PI*2); ctx.fill();
  }
  function getBtnPositions() {
    return { attack: { x: W - 75, y: H - 75, r: 50 }, interact:{x:W-185,y:H-72,r:34} };
  }
  function drawButton(btn, label, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, btn.x, btn.y);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  function handleTouchStart(e) {
    e.preventDefault(); ensureAudio();
    if (currentScreen !== 'game' || adminOverlayOpen) return;
    var rect = canvas.getBoundingClientRect();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      var x = t.clientX - rect.left, y = t.clientY - rect.top;
      if (x < W * 0.5 && !joystick.active) {
        joystick.active = true; joystick.touchId = t.identifier;
        joystick.baseX = x; joystick.baseY = y; joystick.knobX = x; joystick.knobY = y;
        joystick.dx = 0; joystick.dy = 0;
      }
    }
  }
  function handleTouchMove(e) {
    e.preventDefault();
    if (adminOverlayOpen) return;
    var rect = canvas.getBoundingClientRect();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (joystick.active && t.identifier === joystick.touchId) {
        updateJoystick(t.clientX - rect.left, t.clientY - rect.top);
      }
    }
  }
  function handleTouchEnd(e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (joystick.active && t.identifier === joystick.touchId) {
        joystick.active = false;
        joystick.baseX = 100; joystick.baseY = H - 150;
        joystick.knobX = joystick.baseX; joystick.knobY = joystick.baseY;
        joystick.dx = 0; joystick.dy = 0;
      }
      if (t.identifier === attackTouchId) { btnState.attack = false; attackTouchId = null; }
    }
  }
  function updateJoystick(x, y) {
    var dx = x - joystick.baseX, dy = y - joystick.baseY;
    var dist = Math.hypot(dx, dy), maxDist = joystick.baseRadius;
    if (dist > maxDist) { dx = dx / dist * maxDist; dy = dy / dist * maxDist; dist = maxDist; }
    joystick.knobX = joystick.baseX + dx; joystick.knobY = joystick.baseY + dy;
    if (dist < 8) { joystick.dx = 0; joystick.dy = 0; }
    else { joystick.dx = dx / maxDist; joystick.dy = dy / maxDist; }
  }
  function isEmoteLocked(){return player.danceUntil>Date.now();}
  function startDance(type){if(inventory.mounted){toast('Выйди из транспорта, чтобы танцевать',true);return;}if(inventory.selected===0||inventory.selected===4){toast('Убери биту или телефон, чтобы танцевать',true);return;}if(fishingGame){toast('Сначала закончи рыбалку',true);return;}if(smokePressStarted){smokePressStarted=0;smokeHeldVisual=0;var smokeButton=document.getElementById('smokeHoldButton');if(smokeButton)smokeButton.classList.remove('holding');}player.dance=Math.max(1,Math.min(6,Math.floor(type)||1));player.danceUntil=Date.now()+5000;player.danceAnchorX=player.x;player.danceAnchorY=player.y;player.isMoving=false;keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;joystick.knobX=joystick.baseX;joystick.knobY=joystick.baseY;btnState.attack=false;attackTouchId=null;toast(['','🕺 Танец 1','💃 Танец 2','🪩 Танец 3','🤸 Танец 4','🎉 Танец 5','🙌 Six Seven'][player.dance]);}
  function isNearCampaignGarage(){return campaignActive()&&!isCoopMode&&Math.hypot(player.x-5450,player.y-4960)<190;}
  function getCampaignGarageVehicles(){if(!singleCampaignData)singleCampaignData={version:1,progress:campaignProgressDefaults(),world:null,garageVehicles:[]};if(!Array.isArray(singleCampaignData.garageVehicles))singleCampaignData.garageVehicles=Array.isArray(singleCampaignData.progress&&singleCampaignData.progress.garageVehicles)?singleCampaignData.progress.garageVehicles.slice():[];return singleCampaignData.garageVehicles;}
  function persistCampaignGarage(){var vehicles=getCampaignGarageVehicles();singleCampaignData.progress=Object.assign({},singleCampaignData.progress||{}, {garageVehicles:vehicles.slice()});singleCampaignData.updatedAt=Date.now();try{localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));}catch(e){console.warn('Garage local save failed',e);}if(authToken&&authUser)syncSingleCampaignCheckpoint();}
  function storeCampaignVehicleInGarage(){if(!campaignDrivenVehicle||!inventory.mounted)return false;var vehicle=Object.assign({},campaignDrivenVehicle,{x:5450,y:4960,dir:player.visualDir||campaignDrivenVehicle.dir||0,speed:0,stolen:false,stolenTimer:0,crashTimer:0});getCampaignGarageVehicles().push(vehicle);campaignDrivenVehicle=null;inventory.mounted=null;inventory.mountedModelId=0;persistCampaignGarage();toast('🏠 Транспорт сохранён в гараже');return true;}
  function retrieveCampaignVehicleFromGarage(){var garage=getCampaignGarageVehicles();if(!garage.length)return false;var vehicle=garage.shift();campaignDrivenVehicle=Object.assign({},vehicle);inventory.mounted=vehicle.type||'car';inventory.mountedModelId=vehicle.modelId||0;persistCampaignGarage();toast('🚗 Транспорт забран из гаража');return true;}
  function findStealableVehicle(){var best=null,bd=78;for(var i=0;i<trafficCars.length;i++){var c=trafficCars[i],d=Math.hypot(c.x-player.x,c.y-player.y);if(d<bd){bd=d;best={vehicle:c,list:trafficCars,index:i};}}for(var j=0;j<cityParkedCars.length;j++){var p=cityParkedCars[j];if(p.stolen)continue;var pd=Math.hypot(p.x-player.x,p.y-player.y);if(pd<bd){bd=pd;best={vehicle:p,list:cityParkedCars,index:j};}}return best;}
  function toggleVehicleAction(){if(isCoopMode){if(inventory.mounted){inventory.mounted=null;toast('Вы вышли из транспорта');}else{var coopTypes=[];if(inventory.bike>0)coopTypes.push('bike');if(inventory.bicycle>0)coopTypes.push('bicycle');if(inventory.car>0)coopTypes.push('car');var coopType=coopTypes.indexOf(inventory.lastFoundVehicle)>=0?inventory.lastFoundVehicle:coopTypes[0];if(!coopType){toast('Транспорт пока не куплен',true);return;}inventory.mounted=coopType;toast('Вы сели: '+(coopType==='bicycle'?'велосипед':coopType==='bike'?'мотоцикл':'машина'));}}else if(isNearCampaignGarage()&&inventory.mounted&&campaignDrivenVehicle){storeCampaignVehicleInGarage();}else if(isNearCampaignGarage()&&!inventory.mounted&&getCampaignGarageVehicles().length){retrieveCampaignVehicleFromGarage();}else if(inventory.mounted){if(campaignDrivenVehicle){var parked=Object.assign({},campaignDrivenVehicle,{x:player.x,y:player.y,dir:player.visualDir||0,speed:0,stolen:false,crashTimer:0,stolenTimer:0});cityParkedCars.push(parked);campaignDrivenVehicle=null;rebuildWorldStream();}inventory.mounted=null;inventory.mountedModelId=0;toast('Вы вышли из транспорта');}else{var found=findStealableVehicle();if(!found){toast('Подойди ближе к машине, мотоциклу или велосипеду',true);return;}var v=found.vehicle;campaignDrivenVehicle=Object.assign({},v);if(found.list===cityParkedCars){v.stolen=true;if(!Number.isFinite(v.securityLevel))v.securityLevel=Math.random()<.22?2:Math.random()<.48?1:0;if(!v.alarmTriggered){var carWitness=civilianNPCs.some(function(n){return !n.dead&&Math.hypot(n.x-player.x,n.y-player.y)<230;}),alarmChance=v.securityLevel===2?.72:v.securityLevel===1?.42:.12;if(carWitness)alarmChance=Math.min(.9,alarmChance+.2);if(campaignVehicleTools.lockpicks){alarmChance*=.72;}if(v.securityLevel>=1&&campaignVehicleTools.electronics){alarmChance*=.42;}v.alarmTriggered=true;if(Math.random()<alarmChance){v.alarmUntil=Date.now()+12000;raiseWanted(1,false);toast('🚨 Сработала сигнализация! Полиция получила сигнал об угоне.',true);}}campaignDrivenVehicle=Object.assign({},v);}inventory.mounted=v.type||'car';inventory.mountedModelId=v.modelId||0;found.list.splice(found.index,1);if(campaignActive()){campaignCriminalProfile.vehicleThefts++;markDirty();writeSave();}if(found.list===cityParkedCars)rebuildWorldStream();if(found.list===trafficCars){var trafficWitness=civilianNPCs.some(function(n){return !n.dead&&Math.hypot(n.x-player.x,n.y-player.y)<190;});if(trafficWitness&&Math.random()<.32){raiseWanted(1,false);toast('🚨 Свидетель сообщил полиции об угоне транспорта',true);}}if(!(v.alarmUntil>Date.now()))toast(inventory.mounted==='bike'?'🏍️ Ты угнал мотоцикл':inventory.mounted==='bicycle'?'🚲 Ты забрал велосипед':'🚗 Ты угнал машину');}player.hasRifle=false;refreshInventoryUI();updateMobileVehicleAction();}
  function updateMobileVehicleAction(){var b=document.getElementById('mobileVehicle');if(!b)return;var nearGarage=isNearCampaignGarage(),garageHasVehicles=nearGarage&&getCampaignGarageVehicles().length>0,stealable=!!findStealableVehicle(),coopHas=inventory.bike+inventory.car+inventory.bicycle>0,visible=!!inventory.mounted||stealable||(isCoopMode&&coopHas)||garageHasVehicles;b.style.display=currentScreen==='game'&&visible?'flex':'none';var label=inventory.mounted?(nearGarage&&campaignDrivenVehicle?'Сохранить в гараж':'Выйти'):garageHasVehicles?'Забрать из гаража':isCoopMode?'Сесть':'Угнать';b.innerHTML=(inventory.mounted?(nearGarage&&campaignDrivenVehicle?'🏠':'🚶'):garageHasVehicles?'🚗':'🚘')+'<small>'+label+'</small>';}
  document.getElementById('mobileVehicle').addEventListener('pointerdown',function(e){e.preventDefault();toggleVehicleAction();});
  document.getElementById('mobileInteract').addEventListener('pointerdown',function(e){e.preventDefault();if(campaignInteract())inventory.interactCooldown=.45;});
  document.getElementById('mobileFish').addEventListener('pointerdown',function(e){e.preventDefault();startFishing();});
  [['fishLeft','left'],['fishRight','right']].forEach(function(pair){var btn=document.getElementById(pair[0]),side=pair[1];btn.addEventListener('pointerdown',function(e){e.preventDefault();fishingControls[side]=true;btn.setPointerCapture&&btn.setPointerCapture(e.pointerId);});['pointerup','pointercancel','lostpointercapture','pointerleave'].forEach(function(ev){btn.addEventListener(ev,function(){fishingControls[side]=false;});});});
  var phoneOverlay=document.getElementById('phoneOverlay'),phoneSnakeTimer=null,phoneAimTimer=null,phoneSnake=null,phoneAimRunning=false,phoneAimSeconds=20;
  function stopPhoneGames(){if(phoneSnakeTimer){clearInterval(phoneSnakeTimer);phoneSnakeTimer=null;}if(phoneAimTimer){clearInterval(phoneAimTimer);phoneAimTimer=null;}phoneAimRunning=false;var webFrame=document.getElementById('phoneWebGamesFrame');if(webFrame&&webFrame.getAttribute('src')!=='about:blank')webFrame.src='about:blank';var shell=document.querySelector('#phoneOverlay .phone-shell');if(shell)shell.classList.remove('portal-open');}
  function openPhoneMenu(){if(currentScreen!=='game'||!phoneOverlay)return;var contacts=document.getElementById('phoneContactsPanel');if(contacts)contacts.style.display='none';keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;joystick.knobX=joystick.baseX;joystick.knobY=joystick.baseY;btnState.attack=false;attackTouchId=null;stopPhoneGames();document.getElementById('phoneHome').style.display='block';document.getElementById('phoneGamePanel').style.display='none';phoneOverlay.classList.add('active');}
  function closePhoneMenu(){stopPhoneGames();var contacts=document.getElementById('phoneContactsPanel');if(contacts)contacts.style.display='none';if(phoneOverlay)phoneOverlay.classList.remove('active');}
  function showPhoneHome(){stopPhoneGames();document.getElementById('phoneHome').style.display='block';document.getElementById('phoneGamePanel').style.display='none';var p=document.getElementById('phoneProfileArea');if(p)p.style.display='none';var w=document.getElementById('phoneWebGamesArea');if(w)w.style.display='none';}
  function showPhoneGame(app){document.getElementById('phoneHome').style.display='none';document.getElementById('phoneGamePanel').style.display='block';document.getElementById('phoneSnakeArea').style.display=app==='snake'?'block':'none';document.getElementById('phoneAimArea').style.display=app==='aim'?'block':'none';var webArea=document.getElementById('phoneWebGamesArea');if(webArea)webArea.style.display='none';var profileArea=document.getElementById('phoneProfileArea');if(profileArea)profileArea.style.display='none';document.getElementById('phoneGameTitle').textContent=app==='snake'?'🐍 Змейка':'🎯 Тир';stopPhoneGames();if(app==='snake')drawPhoneSnakeIdle();if(app==='aim'){document.getElementById('phoneAimScore').textContent='Попади по мишеням за 20 секунд!';document.getElementById('phoneAimTarget').style.display='none';}}
  function drawPhoneSnake(){var c=document.getElementById('phoneSnakeCanvas'),g=c.getContext('2d'),cell=15;g.fillStyle='#10251f';g.fillRect(0,0,240,240);g.strokeStyle='rgba(180,220,190,.08)';for(var q=0;q<=16;q++){g.beginPath();g.moveTo(q*cell,0);g.lineTo(q*cell,240);g.moveTo(0,q*cell);g.lineTo(240,q*cell);g.stroke();}if(!phoneSnake)return;g.fillStyle='#f6d75a';g.fillRect(phoneSnake.food.x*cell+2,phoneSnake.food.y*cell+2,cell-4,cell-4);for(var i=0;i<phoneSnake.body.length;i++){g.fillStyle=i===0?'#9cf078':'#43b96b';g.fillRect(phoneSnake.body[i].x*cell+1,phoneSnake.body[i].y*cell+1,cell-2,cell-2);}}
  function drawPhoneSnakeIdle(){phoneSnake={body:[{x:8,y:8},{x:7,y:8},{x:6,y:8}],dir:'right',next:'right',food:{x:12,y:8},score:0,over:true};drawPhoneSnake();document.getElementById('phoneSnakeScore').textContent='Очки: 0 · Нажми «Старт»';}
  function startPhoneSnake(){stopPhoneGames();phoneSnake={body:[{x:8,y:8},{x:7,y:8},{x:6,y:8}],dir:'right',next:'right',food:{x:12,y:8},score:0,over:false};document.getElementById('phoneSnakeScore').textContent='Очки: 0';drawPhoneSnake();phoneSnakeTimer=setInterval(function(){if(!phoneSnake||phoneSnake.over)return;phoneSnake.dir=phoneSnake.next;var head={x:phoneSnake.body[0].x+(phoneSnake.dir==='right'?1:phoneSnake.dir==='left'?-1:0),y:phoneSnake.body[0].y+(phoneSnake.dir==='down'?1:phoneSnake.dir==='up'?-1:0)};if(head.x<0||head.x>=16||head.y<0||head.y>=16||phoneSnake.body.some(function(p,i){return i>0&&p.x===head.x&&p.y===head.y;})){phoneSnake.over=true;clearInterval(phoneSnakeTimer);phoneSnakeTimer=null;document.getElementById('phoneSnakeScore').textContent='Игра окончена · очки: '+phoneSnake.score;return;}phoneSnake.body.unshift(head);if(head.x===phoneSnake.food.x&&head.y===phoneSnake.food.y){phoneSnake.score++;var fx,fy;do{fx=Math.floor(Math.random()*16);fy=Math.floor(Math.random()*16);}while(phoneSnake.body.some(function(p){return p.x===fx&&p.y===fy;}));phoneSnake.food={x:fx,y:fy};}else phoneSnake.body.pop();document.getElementById('phoneSnakeScore').textContent='Очки: '+phoneSnake.score;drawPhoneSnake();},230);}
  function setPhoneSnakeDir(d){if(!phoneSnake||phoneSnake.over)return;var opposite={up:'down',down:'up',left:'right',right:'left'};if(opposite[d]!==phoneSnake.dir)phoneSnake.next=d;}
  function movePhoneAimTarget(){var t=document.getElementById('phoneAimTarget');t.style.left=(12+Math.random()*76)+'%';t.style.top=(14+Math.random()*72)+'%';t.style.display='block';}
  function startPhoneAim(){stopPhoneGames();phoneAimRunning=true;phoneAimSeconds=20;var score=0;document.getElementById('phoneAimScore').textContent='Время: 20 · Попадания: 0';movePhoneAimTarget();phoneAimTimer=setInterval(function(){phoneAimSeconds--;document.getElementById('phoneAimScore').textContent='Время: '+phoneAimSeconds+' · Попадания: '+score;if(phoneAimSeconds<=0){stopPhoneGames();document.getElementById('phoneAimTarget').style.display='none';document.getElementById('phoneAimScore').textContent='Готово! Попаданий: '+score+' за 20 секунд';}},1000);document.getElementById('phoneAimTarget').onclick=function(){if(!phoneAimRunning)return;score++;document.getElementById('phoneAimScore').textContent='Время: '+phoneAimSeconds+' · Попадания: '+score;movePhoneAimTarget();};}
  phoneOverlay.querySelectorAll('[data-phone-app]').forEach(function(btn){btn.addEventListener('click',function(){showPhoneGame(btn.getAttribute('data-phone-app'));});});
  var taxiApp=document.createElement('button');taxiApp.type='button';taxiApp.className='phone-app';taxiApp.innerHTML='<span>📞</span>Контакты';taxiApp.onclick=showPhoneContacts;document.querySelector('#phoneHome .phone-app-grid').appendChild(taxiApp);
  var securityApp=document.createElement('button');securityApp.type='button';securityApp.className='phone-app';securityApp.innerHTML='<span>📡</span>Сканер авто';securityApp.onclick=showVehicleSecurityApp;document.querySelector('#phoneHome .phone-app-grid').appendChild(securityApp);
  var crimeProfileApp=document.createElement('button');crimeProfileApp.type='button';crimeProfileApp.className='phone-app';crimeProfileApp.innerHTML='<span>🕶️</span>Криминал';crimeProfileApp.onclick=showPhoneCriminalProfile;document.querySelector('#phoneHome .phone-app-grid').appendChild(crimeProfileApp);
  function showPhoneGamesPortal(){stopPhoneGames();document.getElementById('phoneHome').style.display='none';document.getElementById('phoneGamePanel').style.display='block';document.getElementById('phoneSnakeArea').style.display='none';document.getElementById('phoneAimArea').style.display='none';var profile=document.getElementById('phoneProfileArea');if(profile)profile.style.display='none';var webArea=document.getElementById('phoneWebGamesArea');var shell=document.querySelector('#phoneOverlay .phone-shell');if(webArea)webArea.style.display='flex';if(shell)shell.classList.add('portal-open');document.getElementById('phoneGameTitle').textContent='🎮 Игровой портал';var frame=document.getElementById('phoneWebGamesFrame');if(frame)frame.src='https://yandex.ru/games';}
  var phoneGamesApp=document.createElement('button');phoneGamesApp.type='button';phoneGamesApp.className='phone-app';phoneGamesApp.innerHTML='<span>🎮</span>Игры';phoneGamesApp.onclick=showPhoneGamesPortal;document.querySelector('#phoneHome .phone-app-grid').appendChild(phoneGamesApp);
  document.getElementById('phoneGamesFallback').addEventListener('click',function(){window.open('https://yandex.ru/games','_blank','noopener');});
  function showPhoneCriminalProfile(){stopPhoneGames();var webArea=document.getElementById('phoneWebGamesArea');if(webArea)webArea.style.display='none';if(!campaignActive()){toast('Криминальный профиль доступен в одиночной кампании',true);return;}var home=document.getElementById('phoneHome'),panel=document.getElementById('phoneProfileArea');home.style.display='none';document.getElementById('phoneGamePanel').style.display='block';document.getElementById('phoneSnakeArea').style.display='none';document.getElementById('phoneAimArea').style.display='none';panel.style.display='block';document.getElementById('phoneGameTitle').textContent='🕶️ Криминальный профиль';var p=campaignCriminalProfile||{},stats=[['Ограбления',p.robberies||0],['Доход от ограблений','$'+(p.robberyEarnings||0)],['Угоны транспорта',p.vehicleThefts||0],['Аресты',p.arrests||0],['Свидетели',p.witnesses||0],['Максимальный розыск',(p.highestWanted||0)+' / 5 ★']];document.getElementById('phoneProfileStats').innerHTML=stats.map(function(v){return '<div style="padding:11px;border-radius:11px;background:#ffffffb8;border:1px solid #49635b33"><small style="display:block;color:#60756d;font-size:10px">'+v[0]+'</small><b style="display:block;margin-top:4px;font-size:17px">'+v[1]+'</b></div>';}).join('');}
   function showVehicleSecurityApp(){stopPhoneGames();var webArea=document.getElementById('phoneWebGamesArea');if(webArea)webArea.style.display='none';var home=document.getElementById('phoneHome');home.style.display='none';var panel=document.getElementById('phoneVehicleSecurityPanel');if(!panel){panel=document.createElement('div');panel.id='phoneVehicleSecurityPanel';panel.style.cssText='display:none;padding:12px;color:#15232a';panel.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:14px"><button type="button" id="phoneVehicleSecurityBack" style="border:0;border-radius:8px;padding:8px 13px;background:#233b36;color:#fff">‹ Назад</button><b style="font-size:18px">📡 Анализ защиты авто</b></div><div id="phoneVehicleSecurityResult" style="padding:16px;border-radius:14px;background:#ffffffb8;min-height:110px;font-size:14px;line-height:1.55">Поиск ближайшего автомобиля…</div><button type="button" id="phoneVehicleSecurityScan" style="width:100%;margin-top:12px;border:0;border-radius:10px;padding:13px;background:#285c54;color:#fff;font-weight:900">🔍 Просканировать ещё раз</button>';document.querySelector('#phoneOverlay .phone-shell').appendChild(panel);document.getElementById('phoneVehicleSecurityBack').onclick=function(){panel.style.display='none';home.style.display='block';};document.getElementById('phoneVehicleSecurityScan').onclick=scanVehicleSecurity;}panel.style.display='block';scanVehicleSecurity();}
   function scanVehicleSecurity(){var out=document.getElementById('phoneVehicleSecurityResult');if(!out)return;var best=null,bd=280;[trafficCars,cityParkedCars].forEach(function(group){for(var i=0;i<group.length;i++){var v=group[i];if(!v||v.stolen)continue;var d=Math.hypot(v.x-player.x,v.y-player.y);if(d<bd){bd=d;best=v;}}});if(!best){out.innerHTML='❌ В радиусе сканирования нет автомобиля.<br>Подойди ближе к машине и повтори анализ.';return;}if(!Number.isFinite(best.securityLevel))best.securityLevel=Math.random()<.22?2:Math.random()<.48?1:0;var level=best.securityLevel,labels=['НИЗКИЙ','СРЕДНИЙ','ВЫСОКИЙ'],details=['Обычный замок · простая защита','Усиленный замок · установлена сигнализация','Электронная защита · чувствительная сигнализация'],colors=['#28734b','#a66a13','#a52e2e'];out.innerHTML='<b>🚘 Обнаружен автомобиль</b><div style="font-size:22px;font-weight:900;color:'+colors[level]+';margin:8px 0">'+labels[level]+' УРОВЕНЬ</div>'+details[level]+'<hr style="border:0;border-top:1px solid #778;margin:10px 0"><b>Инструменты:</b><br>🗝️ Отмычки: '+(campaignVehicleTools.lockpicks?'КУПЛЕНЫ':'НЕТ')+'<br>🧰 Автоэлектроника: '+(campaignVehicleTools.electronics?'КУПЛЕНА':'НЕТ')+'<div style="font-size:11px;opacity:.7;margin-top:8px">Дистанция: '+Math.round(bd)+' м · данные приблизительные</div>';}
var gpsApp=document.createElement('button');gpsApp.type='button';gpsApp.className='phone-app';gpsApp.innerHTML='<span>🗺️</span>GPS / Карта';gpsApp.onclick=function(){closePhoneMenu();document.getElementById('fullMapOverlay').classList.add('active');paintMap(document.getElementById('fullMapCanvas'),true);};document.querySelector('#phoneHome .phone-app-grid').appendChild(gpsApp);
  document.getElementById('fullMapCanvas').addEventListener('click',function(e){setCampaignWaypointFromCanvas(this,e);});
  document.getElementById('phoneClose').addEventListener('click',closePhoneMenu);document.getElementById('phoneBack').addEventListener('click',showPhoneHome);document.getElementById('phoneHomeBtn').addEventListener('click',showPhoneHome);
  document.getElementById('phoneSnakeStart').addEventListener('click',startPhoneSnake);document.getElementById('phoneAimStart').addEventListener('click',startPhoneAim);
  phoneOverlay.querySelectorAll('[data-snake-dir]').forEach(function(btn){btn.addEventListener('click',function(){setPhoneSnakeDir(btn.getAttribute('data-snake-dir'));});});
  phoneOverlay.addEventListener('click',function(e){if(e.target===phoneOverlay)closePhoneMenu();});
  var mobileAttack=document.getElementById('mobileAttack'),mobileAttackPointerId=null;
  mobileAttack.style.touchAction='none';mobileAttack.addEventListener('contextmenu',function(e){e.preventDefault();});mobileAttack.addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();if(currentScreen!=='game'||player.hp<=0||campaignSceneActive||[0,1,6,7].indexOf(inventory.selected)<0||inventory.mounted){btnState.attack=false;attackTouchId=null;return;}mobileAttackPointerId=e.pointerId;try{mobileAttack.setPointerCapture(e.pointerId);}catch(err){}btnState.attack=true;});
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(ev){mobileAttack.addEventListener(ev,function(e){if(mobileAttackPointerId===null||!e||e.pointerId===mobileAttackPointerId){btnState.attack=false;mobileAttackPointerId=null;}});});
  document.getElementById('mobileBuild').addEventListener('pointerdown',function(e){e.preventDefault();placeBuildWall();});
  document.getElementById('wallHorizontalBtn').addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();setWallPlacementAngle(0);});
  document.getElementById('wallVerticalBtn').addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();setWallPlacementAngle(Math.PI/2);});
  var emoteMenu=document.getElementById('emoteMenu');
  document.getElementById('mobileEmotes').addEventListener('pointerdown',function(e){e.preventDefault();emoteMenu.style.display=emoteMenu.style.display==='flex'?'none':'flex';});
  emoteMenu.querySelectorAll('[data-emote]').forEach(function(btn){btn.addEventListener('pointerdown',function(e){e.preventDefault();startDance(Number(btn.getAttribute('data-emote')));emoteMenu.style.display='none';});});
  var mobileVehicleAction=document.getElementById('mobileVehicleAction');
  var smokeBtn=document.getElementById('smokeHoldButton');
  smokeBtn.addEventListener('pointerdown',function(e){e.preventDefault();smokeBtn.setPointerCapture&&smokeBtn.setPointerCapture(e.pointerId);startSmokeHold();});
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(ev){smokeBtn.addEventListener(ev,function(){endSmokeHold();});});
  document.getElementById('weaponWheelToggle').addEventListener('click',toggleWeaponWheel);
  document.getElementById('weaponWheelClose').addEventListener('click',function(e){e.stopPropagation();closeWeaponWheel();});
  document.getElementById('weaponWheelOverlay').addEventListener('click',function(e){if(e.target===this)closeWeaponWheel();});
  document.querySelectorAll('.weapon-wheel-item').forEach(function(btn){btn.addEventListener('click',function(e){e.stopPropagation();var n=Number(btn.getAttribute('data-wheel-slot'));if(btn.disabled)return;if(n===8){toggleCampaignMask();closeWeaponWheel();updateWeaponWheelUI();return;}selectInventorySlot(n);closeWeaponWheel();updateWeaponWheelUI();});});
  document.querySelectorAll('#inventoryBar .inv-slot').forEach(function(btn){btn.addEventListener('click',function(e){e.preventDefault();selectInventorySlot(Number(btn.getAttribute('data-slot')));});});
  document.getElementById('miniMapToggle').addEventListener('click',function(){document.getElementById('fullMapOverlay').classList.add('active');paintMap(document.getElementById('fullMapCanvas'),true);});
  document.getElementById('closeFullMap').addEventListener('click',function(){document.getElementById('fullMapOverlay').classList.remove('active');});
  document.getElementById('fullMapOverlay').addEventListener('click',function(e){if(e.target===this)this.classList.remove('active');});
  canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
  canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
  canvas.addEventListener('touchend', handleTouchEnd, { passive: false });
  canvas.addEventListener('touchcancel', handleTouchEnd, { passive: false });
  canvas.addEventListener('mousedown', ensureAudio);
  window.addEventListener('keydown', function(e) {
    if (document.activeElement === chatInput) return;
    if(phoneOverlay&&phoneOverlay.classList.contains('active')){if(e.key==='Escape'){closePhoneMenu();e.preventDefault();return;}if(document.getElementById('phoneSnakeArea').style.display==='block'){var dirs={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};if(dirs[e.key]){setPhoneSnakeDir(dirs[e.key]);e.preventDefault();}}return;}
    if(/^Digit[1-8]$/.test(e.code)){selectInventorySlot(Number(e.code.slice(5))-1);e.preventDefault();}
    if(e.key.toLowerCase()==='f'&&currentScreen==='game'){startFishing();e.preventDefault();}
    if(e.key.toLowerCase()==='e'&&currentScreen==='game'){if(nearestVending()&&campaignActive()){buyVending();e.preventDefault();return;}if(campaignInteract()){e.preventDefault();return;}if(yetiStory.stage===1||yetiStory.stage===3){if(Math.hypot(player.x-yetiHunter.x,player.y-yetiHunter.y)<125){yetiTalk();e.preventDefault();return;}}if(interactCityVenue()){e.preventDefault();return;}var nearbyCivilian=nearestCivilian(105);if(nearbyCivilian){talkToCivilian(nearbyCivilian);e.preventDefault();return;}var market=nearestMarketShop(125);if(market){openFieldShop(market);e.preventDefault();}}
    if(e.key==='Escape')closeFieldShop();
    ensureAudio(); keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener('keyup', function(e) { keys[e.key.toLowerCase()] = false; });

  loadSave();
  ensureHomeSaveUI();
  initCampaignUI();
  yetiStory.stage=Number(save.yetiStoryStage)||0;yetiStory.clues=Array.isArray(save.yetiClues)?save.yetiClues.slice(0,3):[false,false,false];
  ensureYetiStoryUI();updateYetiObjective();
  syncWallBuildControls();
  applyChatVisibility();
  refreshInventoryUI();
  resize();
  buildFixedWorld();
  updateMenuInfo();
  setAuthMode('login');
  if(authToken){restoreSession();}else{showGameLoading(10000,function(){restoreSession();},true);}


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
