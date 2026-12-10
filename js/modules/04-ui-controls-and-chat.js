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

