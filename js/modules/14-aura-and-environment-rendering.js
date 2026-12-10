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
