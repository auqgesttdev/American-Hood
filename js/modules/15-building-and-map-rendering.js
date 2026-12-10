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
