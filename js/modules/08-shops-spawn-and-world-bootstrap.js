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

