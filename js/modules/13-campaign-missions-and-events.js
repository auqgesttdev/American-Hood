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

