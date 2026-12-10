  // ============ СОХРАНЕНИЕ ============
  var DEFAULT_SAVE = {
    nickname:'Player', coins:0, ownedVehicles:[],
    unlockedSkins:['default'], currentSkin:'default', character:Object.assign({},CHARACTER_DEFAULTS),
    unlockedAuras:['none'], currentAura:'none',
    totalKills:0, totalExp:0, level:0,
    settings: { sound: true, music: false, showCoords: false, notifications: true, hideChat: false, objectShadows: true, bloodEffects: true, trafficLevel:'medium' }
  };
  var save = JSON.parse(JSON.stringify(DEFAULT_SAVE));
  var campaignVehicleTools={lockpicks:false,electronics:false};
  var saveDirty = false, lastWriteTime = 0;
  function loadSave() {
    try {
      var raw = localStorage.getItem('forestRobberSave');
      if (!raw) return;
      var p = JSON.parse(raw);
      if (!p || typeof p !== 'object') return;

      if (typeof p.nickname === 'string' && p.nickname.trim()) {
        save.nickname = p.nickname.trim().slice(0, 16);
      }
      if (Number.isFinite(Number(p.coins))) {
        save.coins = Math.max(0, Math.floor(Number(p.coins)));
      }
      if (Number.isFinite(Number(p.totalKills))) {
        save.totalKills = Math.max(0, Math.floor(Number(p.totalKills)));
      }
      if (Number.isFinite(Number(p.totalExp))) save.totalExp = Math.max(0, Math.floor(Number(p.totalExp)));
      if (Number.isFinite(Number(p.level))) save.level = Math.max(0, Math.min(100, Math.floor(Number(p.level))));
      save.character=sanitizeCharacter(p.character || (p.settings&&p.settings.character));

      if (Array.isArray(p.unlockedSkins)) {
        save.unlockedSkins = ['default'];
        for (var i = 0; i < p.unlockedSkins.length; i++) {
          if (SKINS.some(function(item) { return item.id === p.unlockedSkins[i]; }) &&
              save.unlockedSkins.indexOf(p.unlockedSkins[i]) < 0) {
            save.unlockedSkins.push(p.unlockedSkins[i]);
          }
        }
      }
      if (Array.isArray(p.unlockedAuras)) {
        save.unlockedAuras = ['none'];
        for (var j = 0; j < p.unlockedAuras.length; j++) {
          if (AURAS.some(function(item) { return item.id === p.unlockedAuras[j]; }) &&
              save.unlockedAuras.indexOf(p.unlockedAuras[j]) < 0) {
            save.unlockedAuras.push(p.unlockedAuras[j]);
          }
        }
      }

      if (save.unlockedSkins.indexOf(p.currentSkin) >= 0) save.currentSkin = p.currentSkin;
      if (save.unlockedAuras.indexOf(p.currentAura) >= 0) save.currentAura = p.currentAura;

      if (p.settings && typeof p.settings === 'object') {
        ['sound', 'music', 'showCoords', 'notifications', 'hideChat', 'bloodEffects'].forEach(function(key) {
          if (typeof p.settings[key] === 'boolean') save.settings[key] = p.settings[key];
        });
        if(['off','low','medium','high'].indexOf(p.settings.trafficLevel)>=0)save.settings.trafficLevel=p.settings.trafficLevel;
      }
    } catch(e) {
      console.warn('Не удалось загрузить сохранение:', e);
    }
    if (!save.nickname || !save.nickname.trim()) save.nickname = 'Player';
    if (!Array.isArray(save.unlockedSkins)) save.unlockedSkins = ['default'];
    save.character=sanitizeCharacter(save.character);
    if (!Array.isArray(save.unlockedAuras)) save.unlockedAuras = ['none'];
    if (!save.currentAura) save.currentAura = 'none';
  }
  function writeSave() {
    try {
      if (singleCampaignActive) {
        if (!singleCampaignData) singleCampaignData={version:1,progress:{},world:null};
        singleCampaignData.progress=Object.assign({},singleCampaignData.progress||{},{
          coins:save.coins,totalKills:save.totalKills,totalExp:save.totalExp,level:save.level,vehicleLockpicksOwned:!!campaignVehicleTools.lockpicks,vehicleElectronicsOwned:!!campaignVehicleTools.electronics,campaignAuthority:campaignAuthority,campaignHunger:campaignHunger,campaignMissionIndex:campaignMissionIndex,campaignMissionAccepted:campaignMissionAccepted,campaignMissionDone:campaignMissionDone,campaignMissionStartKills:campaignMissionStartKills,campaignMissionStartLoot:campaignMissionStartLoot,campaignOps:campaignOps,criminalProfile:campaignCriminalProfile,searchCount:Number(singleCampaignData.searchCount||0),
          unlockedSkins:save.unlockedSkins,currentSkin:save.currentSkin,
          character:save.character,unlockedAuras:save.unlockedAuras,currentAura:save.currentAura,
          yetiStoryStage:save.yetiStoryStage||0,yetiClues:save.yetiClues||[false,false,false]
        });
        singleCampaignData.updatedAt=Date.now();
        localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));
      } else localStorage.setItem('forestRobberSave',JSON.stringify(save));
    } catch(e) {}
  }
  function markDirty() { saveDirty = true; }
  function isOwner() { return !!(authUser && authUser.isAdmin); }

  function campaignProgressDefaults(){return {vehicleLockpicksOwned:false,vehicleElectronicsOwned:false,campaignAuthority:0,campaignHunger:100,campaignMissionIndex:0,campaignMissionAccepted:true,campaignMissionDone:[],campaignMissionStartKills:0,campaignMissionStartLoot:0,campaignOps:{stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false},criminalProfile:{robberies:0,robberyEarnings:0,vehicleThefts:0,arrests:0,witnesses:0,highestWanted:0,storeCooldowns:{}},coins:0,totalKills:0,totalExp:0,level:0,unlockedSkins:['default'],currentSkin:'default',character:Object.assign({},CHARACTER_DEFAULTS),unlockedAuras:['none'],currentAura:'none',yetiStoryStage:0,yetiClues:[false,false,false]};}
  function applyCampaignProgress(p){p=p&&typeof p==='object'?p:campaignProgressDefaults();campaignVehicleTools={lockpicks:p.vehicleLockpicksOwned===true,electronics:p.vehicleElectronicsOwned===true};inventory.vehicleLockpicks=0;inventory.vehicleElectronics=0;campaignAuthority=Math.max(0,Number(p.campaignAuthority)||0);campaignHunger=Math.max(0,Math.min(100,Number(p.campaignHunger==null?100:p.campaignHunger)||0));campaignMissionIndex=Math.max(0,Math.min(CAMPAIGN_MISSIONS.length,Number(p.campaignMissionIndex)||0));campaignMissionAccepted=typeof p.campaignMissionAccepted==='boolean'?p.campaignMissionAccepted:true;campaignMissionDone=Array.isArray(p.campaignMissionDone)?p.campaignMissionDone:[];campaignMissionStartKills=Math.max(0,Number(p.campaignMissionStartKills)||0);campaignMissionStartLoot=Math.max(0,Number(p.campaignMissionStartLoot)||0);campaignOps=p.campaignOps&&typeof p.campaignOps==='object'?Object.assign({stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false},p.campaignOps):{stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};['coins','totalKills','totalExp','level'].forEach(function(k){save[k]=Math.max(0,Number(p[k])||0);});save.level=Math.min(100,save.level);save.unlockedSkins=Array.isArray(p.unlockedSkins)?p.unlockedSkins:['default'];save.currentSkin=save.unlockedSkins.indexOf(p.currentSkin)>=0?p.currentSkin:'default';save.character=sanitizeCharacter(p.character||CHARACTER_DEFAULTS);save.unlockedAuras=Array.isArray(p.unlockedAuras)?p.unlockedAuras:['none'];save.currentAura=save.unlockedAuras.indexOf(p.currentAura)>=0?p.currentAura:'none';save.yetiStoryStage=Math.max(0,Number(p.yetiStoryStage)||0);save.yetiClues=Array.isArray(p.yetiClues)?p.yetiClues.slice(0,3):[false,false,false];var cp=p.criminalProfile&&typeof p.criminalProfile==='object'?p.criminalProfile:{};campaignCriminalProfile={robberies:Math.max(0,Number(cp.robberies)||0),robberyEarnings:Math.max(0,Number(cp.robberyEarnings)||0),vehicleThefts:Math.max(0,Number(cp.vehicleThefts)||0),arrests:Math.max(0,Number(cp.arrests)||0),witnesses:Math.max(0,Number(cp.witnesses)||0),highestWanted:Math.max(0,Math.min(5,Number(cp.highestWanted)||0)),storeCooldowns:cp.storeCooldowns&&typeof cp.storeCooldowns==='object'?cp.storeCooldowns:{}};}
  function startAdminSelectedCampaignMission(){
    if(!campaignActive()){toast('Сначала войди в одиночную кампанию',true);return;}
    var select=document.getElementById('adminCampaignMissionSelect'),value=select&&select.value;if(!value){toast('Сначала выбери миссию из списка',true);return;}
    if(value==='yeti'){yetiStory.stage=2;yetiStory.clues=[false,false,false];yetiStory.dialog=false;yetiStory.trapSceneShown=false;saveYetiStory();player.x=8350;player.y=2180;toast('Запущена секретная история Йети · найди три улики');}
    else{
      var index=Number(value);if(!Number.isInteger(index)||index<0||index>=CAMPAIGN_MISSIONS.length){toast('Выбери миссию из списка',true);return;}
      campaignMissionIndex=index;campaignMissionAccepted=true;campaignMissionDone=campaignMissionDone.filter(function(v){return v!==index;});campaignMissionStartKills=save.totalKills;campaignMissionStartLoot=Number(singleCampaignData&&singleCampaignData.searchCount||0);campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};campaignRescueStarted=false;campaignPistolShopOpened=false;campaignDialogueMissionIndex=-1;campaignSceneActive=false;
      var m=CAMPAIGN_MISSIONS[index],point=getCampaignMissionMapPoint(m)||{x:5170,y:4890},spawn=null;
      for(var radius=260;radius<=620&&!spawn;radius+=80)for(var ai=0;ai<8&&!spawn;ai++){var ang=ai*Math.PI/4,tx=Math.max(80,Math.min(WORLD_W-80,point.x+Math.cos(ang)*radius)),ty=Math.max(80,Math.min(WORLD_H-80,point.y+Math.sin(ang)*radius));if(!collidesWithBuilding(tx,ty,player.r+8)&&!isInLake(tx,ty,player.r+8))spawn={x:tx,y:ty};}
      if(!spawn)spawn={x:5170,y:4890};player.x=spawn.x;player.y=spawn.y;toast('Тест миссии '+(index+1)+': '+m.name);
    }
    player.hp=player.maxHp;playerWalls.length=0;inventory.wood=0;inventory.selected=0;inventory.mounted=null;player.hasRifle=!!inventory.pistol;camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));markDirty();writeSave();refreshInventoryUI();updateCampaignHintUI();updateYetiObjective();
  }
  async function resetSingleCampaignProgress(){
    if(!campaignActive()){toast('Сброс доступен только в одиночной кампании',true);return;}
    if(!window.confirm('Полностью сбросить одиночную кампанию? Деньги, уровень, сюжетные миссии и история Йети будут обнулены. Кооператив не затронется.'))return;
    var defaults=campaignProgressDefaults();applyCampaignProgress(defaults);campaignMissionDone=[];campaignMissionIndex=0;campaignMissionStartKills=0;campaignMissionStartLoot=0;campaignOps={stage:0,wave:0,clues:[false,false,false],enemyIds:[],alarm:0,package:false,finale:false};campaignAuthority=0;campaignHunger=100;campaignRescueStarted=false;campaignDialogueMissionIndex=-1;campaignPistolShopOpened=false;
    yetiStory.stage=0;yetiStory.clues=[false,false,false];yetiStory.dialog=false;yetiStory.trapSceneShown=false;save.yetiStoryStage=0;save.yetiClues=[false,false,false];player.x=5170;player.y=4890;player.hp=player.maxHp;player.armor=0;player.ammo=0;player.hasRifle=false;inventory.pistol=false;inventory.wood=0;inventory.grenades=0;inventory.molotovs=0;inventory.selected=-1;inventory.mounted=null;inventory.bike=0;inventory.car=0;inventory.bicycle=0;inventory.lastFoundVehicle='car';playerWalls.length=0;trafficCars=[];trafficPolice=[];policeUnits=[];campaignWaypoint=null;campaignTaxi=null;cityFavorJob=null;cityLifeActors=[];wantedLevel=0;wantedHeat=0;playerOpenedFire=false;wantedHighPursuit=false;wantedEvidence=null;wantedSearchNotified=false;wantedLostSeconds=0;campaignSceneActive=false;yetiCreature.mode='hidden';var ybtn=document.getElementById('yetiTalkBtn');if(ybtn)ybtn.style.display='none';var ydlg=document.getElementById('yetiStoryOverlay');if(ydlg)ydlg.style.display='none';
    singleCampaignData={version:1,updatedAt:Date.now(),progress:defaults,world:null,searchCount:0};try{localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));}catch(e){console.warn('Local campaign reset save failed',e);}markDirty();writeSave();camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));refreshInventoryUI();updateCampaignHintUI();updateYetiObjective();updateMenuInfo();try{if(authToken&&authUser)await apiRequest('/api/single-campaign','PUT',{campaign:singleCampaignData});toast('Одиночная кампания полностью сброшена');}catch(e){toast('Локальный сброс выполнен, облачное сохранение не обновилось',true);console.warn('Campaign reset cloud save failed',e);}
  }
  async function enterSingleCampaign(){if(singleCampaignActive)return;coopSaveSnapshot=JSON.parse(JSON.stringify(save));var campaign=null;try{var raw=localStorage.getItem('americanHoodSingleCampaign');if(raw)campaign=JSON.parse(raw);}catch(e){}if(authToken&&authUser){try{var remote=await apiRequest('/api/single-campaign','GET');if(remote&&remote.campaign&&Object.keys(remote.campaign).length&&(!campaign||Number(remote.campaign.updatedAt||0)>=Number(campaign.updatedAt||0)))campaign=remote.campaign;}catch(e){console.warn('Campaign cloud load failed',e);}}singleCampaignData=campaign&&typeof campaign==='object'?campaign:{version:1,progress:campaignProgressDefaults(),world:null,garageVehicles:[]};if(!singleCampaignData.progress)singleCampaignData.progress=campaignProgressDefaults();singleCampaignData.garageVehicles=Array.isArray(singleCampaignData.garageVehicles)?singleCampaignData.garageVehicles:(Array.isArray(singleCampaignData.progress.garageVehicles)?singleCampaignData.progress.garageVehicles:[]);singleCampaignData.progress.garageVehicles=singleCampaignData.garageVehicles.slice();singleCampaignData.searchCount=Number(singleCampaignData.progress.searchCount||singleCampaignData.searchCount||0);singleCampaignActive=true;applyCampaignProgress(singleCampaignData.progress);saveDirty=false;writeSave();yetiStory.stage=Number(save.yetiStoryStage)||0;yetiStory.clues=Array.isArray(save.yetiClues)?save.yetiClues.slice(0,3):[false,false,false];updateYetiObjective();updateMenuInfo();initCampaignUI();}
  function leaveSingleCampaign(){if(!singleCampaignActive)return;captureSingleCampaignWorld(true);writeSave();singleCampaignActive=false;if(coopSaveSnapshot){save=coopSaveSnapshot;coopSaveSnapshot=null;}singleCampaignData=null;saveDirty=false;writeSave();updateMenuInfo();}
  function restoreSingleCampaignWorld(){
    var homeSpawnX=5270,homeSpawnY=4978,oldGarageX=5450,oldGarageY=4960;
    var w=singleCampaignData&&singleCampaignData.world;
    if(!w){player.x=homeSpawnX;player.y=homeSpawnY;inventory.wood=0;inventory.selected=-1;player.hasRifle=false;playerWalls.length=0;refreshInventoryUI();camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));return;}
    var savedX=Number(w.x),savedY=Number(w.y);
    var hasSavedPosition=Number.isFinite(savedX)&&Number.isFinite(savedY);
    var savedAtGarage=hasSavedPosition&&Math.hypot(savedX-oldGarageX,savedY-oldGarageY)<150;
    var savedAtOldHome=hasSavedPosition&&Math.hypot(savedX-5270,savedY-4890)<260;
    if(savedAtGarage||savedAtOldHome){player.x=homeSpawnX;player.y=homeSpawnY;}
    else{if(Number.isFinite(savedX))player.x=savedX;if(Number.isFinite(savedY))player.y=savedY;}
    player.hp=Math.max(1,Math.min(player.maxHp,Number(w.hp)||100));player.armor=Math.max(0,Number(w.armor)||0);player.ammo=Math.max(0,Number(w.ammo)||0);player.hasRifle=!!w.hasRifle;player.dir=Number(w.dir)||0;player.visualDir=Number(w.visualDir)||player.dir;
    if(w.inventory&&typeof w.inventory==='object')Object.keys(w.inventory).forEach(function(k){if(k in inventory)inventory[k]=w.inventory[k];});
    inventory.wood=0;if(inventory.selected===5)inventory.selected=0;playerWalls.length=0;
    if(Number.isFinite(Number(w.dayPhase)))dayPhase=Number(w.dayPhase);if(typeof w.weather==='string')currentWeather=w.weather;
    yetiStory.stage=Math.max(0,Number(w.yetiStoryStage)||0);yetiStory.clues=Array.isArray(w.yetiClues)?w.yetiClues.slice(0,3):[false,false,false];save.yetiStoryStage=yetiStory.stage;save.yetiClues=yetiStory.clues.slice();updateYetiObjective();refreshInventoryUI();
    camera.x=Math.max(0,Math.min(WORLD_W-W,player.x-W/2));camera.y=Math.max(0,Math.min(WORLD_H-H,player.y-H/2));
  }
  async function saveSingleCampaignAtHome(){if(!singleCampaignActive||isCoopMode)return;singleCampaignData=singleCampaignData||{version:1,progress:campaignProgressDefaults()};singleCampaignData.version=1;singleCampaignData.updatedAt=Date.now();singleCampaignData.progress=Object.assign({},singleCampaignData.progress||{}, {coins:save.coins,totalKills:save.totalKills,totalExp:save.totalExp,level:save.level,vehicleLockpicksOwned:!!campaignVehicleTools.lockpicks,vehicleElectronicsOwned:!!campaignVehicleTools.electronics,campaignAuthority:campaignAuthority,campaignHunger:campaignHunger,campaignMissionIndex:campaignMissionIndex,campaignMissionAccepted:campaignMissionAccepted,campaignMissionDone:campaignMissionDone,campaignMissionStartKills:campaignMissionStartKills,campaignMissionStartLoot:campaignMissionStartLoot,campaignOps:campaignOps,searchCount:Number(singleCampaignData.searchCount||0),garageVehicles:singleCampaignData.garageVehicles||[],unlockedSkins:save.unlockedSkins,currentSkin:save.currentSkin,character:save.character,unlockedAuras:save.unlockedAuras,currentAura:save.currentAura,yetiStoryStage:yetiStory.stage,yetiClues:yetiStory.clues.slice()});singleCampaignData.world={x:player.x,y:player.y,hp:player.hp,armor:player.armor,ammo:player.ammo,hasRifle:player.hasRifle,inventory:JSON.parse(JSON.stringify(inventory)),dir:player.dir,visualDir:player.visualDir,dayPhase:dayPhase,weather:currentWeather,yetiStoryStage:yetiStory.stage,yetiClues:yetiStory.clues.slice()};try{localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));if(authToken&&authUser)await apiRequest('/api/single-campaign','PUT',{campaign:singleCampaignData});toast('✓ Сюжет сохранён в доме');}catch(e){toast('Локальная копия сохранена, облачная не обновилась',true);console.warn('Campaign save failed',e);}}
  function captureSingleCampaignWorld(force){
    if(!singleCampaignActive||isCoopMode||(!force&&currentScreen!=='game')||!singleCampaignData)return false;
    var w=singleCampaignData.world||{};
    singleCampaignData.world={x:player.x,y:player.y,hp:player.hp,armor:player.armor,ammo:player.ammo,hasRifle:player.hasRifle,inventory:JSON.parse(JSON.stringify(inventory)),dir:player.dir,visualDir:player.visualDir,dayPhase:dayPhase,weather:currentWeather,yetiStoryStage:yetiStory.stage,yetiClues:yetiStory.clues.slice()};
    singleCampaignData.version=1;singleCampaignData.updatedAt=Date.now();
    try{localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));}catch(e){console.warn('Campaign checkpoint local save failed',e);}
    return true;
  }
  async function syncSingleCampaignCheckpoint(){
    if(!authToken||!authUser||campaignCloudSaveInFlight||!singleCampaignActive||!singleCampaignData)return;
    campaignCloudSaveInFlight=true;campaignCloudCheckpointAt=Date.now();
    try{await apiRequest('/api/single-campaign','PUT',{campaign:singleCampaignData});}
    catch(e){console.warn('Campaign checkpoint cloud save failed',e);}
    finally{campaignCloudSaveInFlight=false;}
  }
  function updateSingleCampaignCheckpoint(){
    if(!singleCampaignActive||isCoopMode||currentScreen!=='game')return;
    var now=Date.now();
    if(now-campaignCheckpointAt>=15000){campaignCheckpointAt=now;if(captureSingleCampaignWorld()&&now-campaignCloudCheckpointAt>=60000)syncSingleCampaignCheckpoint();}
  }
  window.addEventListener('pagehide',function(){captureSingleCampaignWorld(true);});
  function ensureHomeSaveUI(){if(document.getElementById('homeSaveBtn'))return;var st=document.createElement('style');st.textContent='#homeSaveBtn{display:none;position:absolute;left:50%;bottom:calc(95px + env(safe-area-inset-bottom));transform:translateX(-50%);z-index:90;border:2px solid #e8c879;border-radius:14px;background:linear-gradient(145deg,#594a28,#211b12);color:#fff3ce;padding:13px 22px;font-weight:900;font-size:15px;box-shadow:0 5px 18px #000b;white-space:nowrap}#homeSaveBtn.visible{display:block}';document.head.appendChild(st);var b=document.createElement('button');b.id='homeSaveBtn';b.textContent='💾 Сохранить игру';b.onclick=saveSingleCampaignAtHome;(gameContainer||document.body).appendChild(b);}
  function updateHomeSaveUI(){var b=document.getElementById('homeSaveBtn');if(!b)return;var near=singleCampaignActive&&!isCoopMode&&currentScreen==='game'&&player.hp>0&&Math.hypot(player.x-5165,player.y-4960)<235;b.classList.toggle('visible',!!near);}


