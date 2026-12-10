  // ============ КОНСТАНТЫ ============
  var WORLD_W = 14000, WORLD_H = 14000;
  var TRAFFIC_ROADS=[1800,3900,6100,8200], trafficCars=[], trafficPolice=[], trafficQaNextId=1,trafficQaTick=0,trafficQaLastAt=0, gangNPCs=[], gangTerritories=[], civilianNPCs=[],civilianStreamTimer=0;
  var campaignWaypoint=null,campaignTaxi=null,campaignTaxiBoardButton=null,campaignTaxiHudButton=null,campaignTaxiSkipHudButton=null,campaignTaxiFare=35,campaignTaxiSelecting=false,campaignCityEvent=null,campaignCityEventTimer=72,campaignPistolShopOpened=false;
  var GANGS=[{id:'red',name:'South Bloods',short:'BLOODS',color:'#d93636',dark:'#751d25'},{id:'blue',name:'West Kings',short:'KINGS',color:'#3988e8',dark:'#173e78'},{id:'yellow',name:'Golden Crew',short:'GOLDEN',color:'#e6c33b',dark:'#786019'}];
  var SPAWN_X = WORLD_W / 2, SPAWN_Y = WORLD_H / 2, SPAWN_SAFE_RADIUS = 230;
  // The opening home is a protected story area; the generic world-center safe zone does not cover it.
  var CAMPAIGN_HOME_X=5270,CAMPAIGN_HOME_Y=4978,CAMPAIGN_HOME_SAFE_RADIUS=1450;
  var RESPAWN_TIME = 30000, MEDKIT_RESPAWN = 45000;
  var BOSS_RESPAWN_TIME = 60000;
  var MELEE_DURATION = 0.25, MUZZLE_DURATION = 0.1;
  var SYNC_INTERVAL = 100, STALE_TIMEOUT = 8000;
  var DAY_CYCLE_DURATION = 300;
  var ENEMY_NICKS = ['Гриша','Петро','Семён','Иван','Кузьма','Фома','Прохор','Тихон',
    'Ерофей','Захар','Макар','Демьян','Аким','Гордей','Мирон','Устин','Фрол',
    'Гаврила','Игнат','Клим','Архип','Влас','Дорофей','Ефим','Силантий'];

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');
  var W = 800, H = 600;
  var camera = { x: 0, y: 0 };

  var currentScreen = 'menu', gameInProgress = false;
  var gameContainer = document.getElementById('gameContainer');
  var adminState = { godMode: false, speedBoost: false, freeBuild: false };
  var settingsReturnScreen = 'menu', adminOverlayOpen = false;

  var socket = null, mySocketId = null, currentRoomId = null, currentSpaceMode = '', coopAutoStart = false;
  var remotePlayers = {}, isCoopMode = false, lastSyncTime = 0, connecting = false;
  var coopCat = null;
  var isWorldHost = false, lastWorldSnapshotAt = 0, worldRevision = 0;
  var chatOpen = false, chatMessages = [];

  var dayPhase = 0, currentWeather = 'clear';
  var weatherTimer = 0, weatherDuration = 120, lightningFlash = 0;
  var lastTimeLabel = '', weatherWarningShown = false, timeWarningFor = '', lastDamageCause = 'бот';

  var keys = {};
  var joystick = { active:false, touchId:null, baseX:100, baseY:0, knobX:100, knobY:0,
    baseRadius:60, knobRadius:26, dx:0, dy:0 };
  var btnState = { attack:false };
  var attackTouchId = null;

  var player = {
    x: WORLD_W/2, y: WORLD_H/2, r: 15, speed: 165, bicycleStunt:false,
    hp: 100, maxHp: 100, armor:0, dir: 0, visualDir: 0,
    hasRifle:false, ammo:0,
    attackCooldown:0, interactCooldown:0,
    meleeAnim:0, muzzleFlash:0, damageFlash:0,
    bobPhase:0, isMoving:false, deathTimer:0
  };

  var enemies = [], trees = [], bushes = [], chests = [], bullets = [];
  var wantedLevel=0,wantedHeat=0,playerOpenedFire=false,wantedViolenceUntil=0,policeUnits=[],policeSpawnTimer=0,wantedPatrolSpawnTimer=0,arrestCooldown=0,arrestProgress=0,wantedCrimeX=0,wantedCrimeY=0,wantedLastSeenX=0,wantedLastSeenY=0,wantedLostSeconds=0,wantedHighPursuit=false,wantedEvidence=null,wantedSearchNotified=false;var wantedRoadblocks=[],wantedRoadblockTimer=0;
  // Не допускаем повторной выдачи награды за одну и ту же смерть NPC при повторных coop-снимках.
  var enemyDeathLocks = Object.create(null);
  var grasses = [], flowers = [], rocks = [], buildings = [];
  var groundCoins = [], medkits = [], armors = [], floatTexts = [], particles = [], bloodPools = [];
  var vehicles = [], playerWalls = [], enemyBullets = [];
  var lakes = [], fishBobbers = [], lastFishingAt = 0;
  var fishingGame = null, fishingControls = {left:false,right:false};
  var shops = [{id:'gun',name:'Оружейный магазин',icon:'🔫',x:2100,y:2500},{id:'pharmacy',name:'Аптека',icon:'✚',x:7900,y:2500},{id:'supply',name:'Магазин снаряжения',icon:'🧰',x:5000,y:8200}];
  var baseCampaignShops=[{id:'gun',name:'Оружейный магазин',icon:'🔫',x:2100,y:2500},{id:'pharmacy',name:'Аптека',icon:'✚',x:7900,y:2500},{id:'supply',name:'Магазин снаряжения',icon:'🧰',x:5000,y:8200}];
  function configureModeShops(){shops=baseCampaignShops.map(function(v){return Object.assign({},v);});if(!isCoopMode)shops=shops.concat([{id:'diner',name:'24/7 Diner',icon:'🍔',x:3300,y:6500},{id:'garage',name:'Автомастерская',icon:'🔧',x:10500,y:6900},{id:'clothes',name:'Магазин одежды',icon:'👕',x:12100,y:2800},{id:'market',name:'Мини-маркет',icon:'🏬',x:2500,y:10800},{id:'bar',name:'Бар на углу',icon:'🍺',x:11200,y:11200},{id:'motel',name:'Мотель Sunset',icon:'🏨',x:8500,y:11200},{id:'pawn',name:'Ломбард',icon:'💍',x:6200,y:9200}]);}
  var inventory = { pistol:false, bike:0, car:0, bicycle:0, wood:0, grenades:0, molotovs:0, cigarette:true, selected:0, mounted:null, actionCooldown:0, interactCooldown:0, smokeCooldown:0, smokeStreak:0, lastSmokeAt:0, lastFoundVehicle:'car', carPaint:null, vehicleLockpicks:0, vehicleElectronics:0 };
  var thrownItems = [], firePatches = [], smokeHeldVisual = 0, smokeFaceLevel = 0, smokeFaceTimer = 0;
  var smokeClouds = [];

  var screens = {
    menu: document.getElementById('menuScreen'),
    leaderboard: document.getElementById('leaderboardScreen'),
    character: document.getElementById('characterScreen'),
    nickname: document.getElementById('nicknameScreen'),
    coop: document.getElementById('coopScreen'),
    shop: document.getElementById('shopScreen'),
    settings: document.getElementById('settingsScreen'),
    controls: document.getElementById('controlsScreen'),
    creator: document.getElementById('creatorScreen'),
    pause: document.getElementById('pauseScreen')
  };
  var controlsReturnScreen = 'menu';
   var pauseBtn = document.getElementById('pauseBtn');
  var chatBtn = document.getElementById('chatBtn');
  var adminQuickBtn = document.getElementById('adminQuickBtn');
  var adminOverlay = document.getElementById('adminOverlay');
  var chatPanel = document.getElementById('chatPanel');
  var chatInput = document.getElementById('chatInput');
  var chatMessagesEl = document.getElementById('chatMessages');
  var chatFeed = document.getElementById('chatFeed');
  var nicknamePurpose = 'play';

  // ============ УТИЛИТЫ ОТРИСОВКИ ============
  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x+r, y); ctx.lineTo(x+w-r, y);
    ctx.quadraticCurveTo(x+w, y, x+w, y+r);
    ctx.lineTo(x+w, y+h-r);
    ctx.quadraticCurveTo(x+w, y+h, x+w-r, y+h);
    ctx.lineTo(x+r, y+h);
    ctx.quadraticCurveTo(x, y+h, x, y+h-r);
    ctx.lineTo(x, y+r);
    ctx.quadraticCurveTo(x, y, x+r, y);
    ctx.closePath();
  }
  function hexToRgba(hex, a) {
    return 'rgba(' + parseInt(hex.slice(1,3),16) + ',' + parseInt(hex.slice(3,5),16) + ',' + parseInt(hex.slice(5,7),16) + ',' + a + ')';
  }
  function drawStar(cx, cy, outer, inner, points) {
    ctx.beginPath();
    for (var i = 0; i < points*2; i++) {
      var r = i%2 === 0 ? outer : inner;
      var a = (i * Math.PI / points) - Math.PI/2;
      var x = cx + Math.cos(a)*r, y = cy + Math.sin(a)*r;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  function getWeatherName() {
    if (currentWeather === 'rain') return 'Дождь';
    if (currentWeather === 'storm') return 'Гроза';
    if (currentWeather === 'fog') return 'Туман';
    if (currentWeather === 'snow') return 'Снег';
    if (currentWeather === 'sand') return 'Пыльная буря';
    return 'Ясно';
  }
  function getTimeIcon() {
    var h = getGameHour();
    if (h >= 5 && h < 11) return '🌅';
    if (h >= 11 && h < 17) return '☀️';
    if (h >= 17 && h < 22) return '🌆';
    return '🌙';
  }

