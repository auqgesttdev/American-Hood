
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

