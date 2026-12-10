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
