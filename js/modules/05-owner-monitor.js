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

