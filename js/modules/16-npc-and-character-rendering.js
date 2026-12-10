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
