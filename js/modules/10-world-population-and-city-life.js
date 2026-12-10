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

