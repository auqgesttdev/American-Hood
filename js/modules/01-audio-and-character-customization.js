  // ============ ЗВУК ============
  var audioCtx = null, musicInterval = null;
  function ensureAudio() {
    if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch(e) { audioCtx = null; } }
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
  }
  function canPlay() { return audioCtx && save.settings.sound; }
  function playShoot() {
    if (!canPlay()) return;
    var now = audioCtx.currentTime, dur = 0.15;
    var buf = audioCtx.createBuffer(1, audioCtx.sampleRate * dur, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random()*2-1) * Math.pow(1-i/data.length, 2.5);
    var src = audioCtx.createBufferSource(); src.buffer = buf;
    var gain = audioCtx.createGain(); gain.gain.value = 0.55;
    var filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 3500;
    src.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
    src.start(now);
  }
  function playTone(f0, f1, dur, type, vol) {
    if (!canPlay()) return;
    var now = audioCtx.currentTime;
    var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(Math.max(f0,1), now);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(f1,1), now+dur);
    gain.gain.setValueAtTime(vol || 0.15, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now+dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(now); osc.stop(now+dur+0.02);
  }
  function playMelee() { playTone(900, 250, 0.12, 'triangle', 0.14); }
  function playCoin()  { playTone(1400, 1900, 0.15, 'sine', 0.18); }
  function playDamage(){ playTone(180, 70, 0.18, 'square', 0.18); }
  function playHeal()  { playTone(500, 900, 0.22, 'sine', 0.16); }
  function playChest() {
    if (!canPlay()) return;
    var n = [523, 659, 784, 1047];
    for (var i = 0; i < n.length; i++) {
      (function(f, idx){ setTimeout(function(){ playTone(f, f, 0.15, 'sine', 0.13); }, idx*70); })(n[i], i);
    }
  }
  function playBuy() { playTone(440, 880, 0.25, 'sine', 0.18); }
  function playThunder() {
    if (!canPlay()) return;
    var now = audioCtx.currentTime, dur = 1.2;
    var buf = audioCtx.createBuffer(1, audioCtx.sampleRate*dur, audioCtx.sampleRate);
    var data = buf.getChannelData(0);
    for (var i = 0; i < data.length; i++) data[i] = (Math.random()*2-1) * Math.pow(1-i/data.length, 1.5) * 0.6;
    var src = audioCtx.createBufferSource(); src.buffer = buf;
    var gain = audioCtx.createGain(); gain.gain.value = 0.35;
    var filter = audioCtx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 800;
    src.connect(filter); filter.connect(gain); gain.connect(audioCtx.destination);
    src.start(now);
  }
  function startMusic() {
    if (musicInterval || !audioCtx) return;
    musicInterval = setInterval(playMusicNote, 800);
  }
  function stopMusic() {
    if (musicInterval) clearInterval(musicInterval);
    musicInterval = null;
  }
  function playMusicNote() {
    if (!audioCtx || !save.settings.music) return;
    var notes = [261.6, 329.6, 392.0, 329.6, 261.6, 220.0, 196.0, 220.0];
    var idx = Math.floor(Date.now()/800) % notes.length;
    var osc = audioCtx.createOscillator(), gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = notes[idx];
    gain.gain.setValueAtTime(0.025, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime+0.7);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(); osc.stop(audioCtx.currentTime+0.8);
  }

  // ============ СКИНЫ И АУРЫ ============
  var SKINS = [
    { id:'default', name:'Горожанин', price:0, body:'#c58b62', outline:'#593c2d', accent:'#34495e' },
    { id:'knight', name:'Выживший', price:50, body:'#a96f4d', outline:'#4a3024', accent:'#34495e' },
    { id:'ranger', name:'Лесной разведчик', price:100, body:'#b77d56', outline:'#503626', accent:'#315b38' },
    { id:'mage', name:'Путник', price:150, body:'#d19a70', outline:'#61412e', accent:'#59436f' },
    { id:'noble', name:'Наёмник', price:300, body:'#9d684e', outline:'#402c24', accent:'#7a2925' },
    { id:'ghost', name:'Зимний выживший', price:500, body:'#d7b99f', outline:'#66584f', accent:'#d9e3e8' }
  ];
  function getSkin(id) {
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return SKINS[i];
    return SKINS[0];
  }

  var CHARACTER_DEFAULTS={skinColor:'#c58b62',hairStyle:'short',hairColor:'#39271f',eyeColor:'#2b211b',shirt:'#426b45',pants:'#35465b',hat:'none',accessory:'none'};
  var CHARACTER_OPTIONS={
    skinColor:[['Светлый','#f1c9a5'],['Персиковый','#e6b18a'],['Бежевый','#d6a078'],['Загар','#bd8058'],['Оливковый','#a96f4d'],['Карамель','#925b3e'],['Шоколад','#70452f'],['Тёмный','#4b3027'],['Розовый','#e8b3a5'],['Фантазия','#a9c5d8']],
    hairStyle:[['Короткие','short'],['Ёжик','spiky'],['Длинные','long'],['Ирокез','mohawk'],['Кудри','curly'],['Лысина','bald'],['Хвост','ponytail'],['Каре','bob'],['Чёлка','fringe']],
    hairColor:[['Чёрные','#211b1a'],['Тёмные','#39271f'],['Каштановые','#70452f'],['Рыжие','#b85b2a'],['Блондин','#e3c36c'],['Пепельные','#a7a9a8'],['Белые','#e7e5df'],['Красные','#bd3d45'],['Синие','#3977c8'],['Фиолетовые','#8852b8'],['Зелёные','#43834b']],
    eyeColor:[['Карие','#553323'],['Голубые','#55b8e8'],['Зелёные','#54a96a'],['Серые','#aab4bd'],['Янтарные','#d99a36'],['Фиолетовые','#a56bc9'],['Красные','#d34b4b'],['Чёрные','#171717']],
    shirt:[['Лесная','#426b45'],['Оливковая','#65733b'],['Красная','#a43d3d'],['Синяя','#356b9b'],['Чёрная','#292d32'],['Белая','#e5e5dc'],['Жёлтая','#c69b32'],['Фиолетовая','#704b91'],['Бирюзовая','#328d87'],['Оранжевая','#c66b32'],['Розовая','#bd7190'],['Камуфляж','#59644a']],
    pants:[['Джинсы','#35465b'],['Чёрные','#282b30'],['Песочные','#b39a69'],['Зелёные','#43583a'],['Серые','#777d83'],['Коричневые','#67452f'],['Синие','#315b88'],['Белые','#d6d6d0'],['Бордовые','#713b48']],
    hat:[['Без головного убора','none'],['Кепка','cap'],['Шапка','beanie'],['Ковбойская','cowboy'],['Каска','helmet'],['Корона','crown'],['Капюшон','hood'],['Берет','beret'],['Панама','panama']],
    accessory:[['Без аксессуара','none'],['Очки','glasses'],['Тёмные очки','shades'],['Маска','mask'],['Шарф','scarf'],['Бандана','bandana'],['Наушники','headphones'],['Серьга','earring'],['Респиратор','respirator']]
  };
  function sanitizeCharacter(input){var out=Object.assign({},CHARACTER_DEFAULTS),src=input&&typeof input==='object'?input:{};Object.keys(CHARACTER_OPTIONS).forEach(function(k){var a=CHARACTER_OPTIONS[k].map(function(v){return v[1];});if(a.indexOf(src[k])>=0)out[k]=src[k];});return out;}
  function getCharacterLook(input){var c=sanitizeCharacter(input);if(input===save.character&&campaignMaskOn&&!isCoopMode)c.accessory='mask';return {body:c.skinColor,outline:'#49362f',accent:c.shirt,pants:c.pants,hairColor:c.hairColor,hairStyle:c.hairStyle,eyeColor:c.eyeColor,hat:c.hat,accessory:c.accessory};}
  var characterSaveTimer=null,characterSaveBusy=false;
  function drawCharacterPreview(){var cv=document.getElementById('characterPreview');if(!cv)return;var pc=cv.getContext('2d'),old=ctx;pc.clearRect(0,0,cv.width,cv.height);ctx=pc;drawHumanSprite(116,142,0,getCharacterLook(save.character),3.1,false,null,false,0);ctx=old;}
  function renderCharacterEditor(){var root=document.getElementById('characterOptions');if(!root)return;var labels={skinColor:'🎨 Цвет кожи',hairStyle:'💇 Причёска',hairColor:'🌈 Цвет волос',eyeColor:'👀 Цвет глаз',shirt:'👕 Верхняя одежда',pants:'👖 Брюки',hat:'🧢 Головные уборы',accessory:'🕶️ Аксессуары'},html='';
    Object.keys(CHARACTER_OPTIONS).forEach(function(k){html+='<section class="character-group"><h3>'+labels[k]+'</h3><div class="character-options">';CHARACTER_OPTIONS[k].forEach(function(o){var color=/^#[0-9a-f]{6}$/i.test(o[1]),icon=color?'<span class="character-swatch" style="background:'+o[1]+'"></span>':(k==='hairStyle'?'💇':k==='hat'?(o[1]==='none'?'🚫':'🧢'):k==='accessory'?(o[1]==='none'?'🚫':'✨'):k==='eyeColor'?'👁️':k==='shirt'?'👕':k==='pants'?'👖':'');html+='<button type="button" class="character-option '+(save.character[k]===o[1]?'selected':'')+'" data-char-key="'+k+'" data-char-value="'+o[1]+'">'+icon+'<span>'+o[0]+'</span></button>';});html+='</div></section>';});root.innerHTML=html;drawCharacterPreview();}
  async function persistCharacterNow(){if(characterSaveTimer){clearTimeout(characterSaveTimer);characterSaveTimer=null;}writeSave();if(!authToken||!authUser)return;if(characterSaveBusy){characterSaveTimer=setTimeout(persistCharacterNow,500);return;}characterSaveBusy=true;var st=document.getElementById('characterSaveStatus');if(st)st.textContent='Сохраняю в аккаунт…';try{var settings=Object.assign({},save.settings,{character:sanitizeCharacter(save.character)});var r=await apiRequest('/api/profile/sync','POST',{earnedCoins:0,totalKills:save.totalKills,settings:settings});if(r.profile&&r.profile.settings)save.character=sanitizeCharacter(r.profile.settings.character||save.character);writeSave();if(st)st.textContent='✓ Персонаж сохранён в аккаунте';}catch(e){if(st)st.textContent='Не удалось синхронизировать. Локальная копия сохранена.';console.warn('Character save failed',e);}finally{characterSaveBusy=false;}}
  function scheduleCharacterSave(){save.character=sanitizeCharacter(save.character);markDirty();writeSave();renderCharacterEditor();if(characterSaveTimer)clearTimeout(characterSaveTimer);characterSaveTimer=setTimeout(persistCharacterNow,550);var st=document.getElementById('characterSaveStatus');if(st)st.textContent='Изменения сохранены · синхронизация…';}
  function openCharacterEditor(){save.character=sanitizeCharacter(save.character);renderCharacterEditor();showScreen('character');}
  document.getElementById('characterOptions').addEventListener('click',function(e){var b=e.target.closest('[data-char-key]');if(!b)return;var k=b.getAttribute('data-char-key'),v=b.getAttribute('data-char-value');if(!CHARACTER_OPTIONS[k]||!CHARACTER_OPTIONS[k].some(function(o){return o[1]===v;}))return;save.character[k]=v;scheduleCharacterSave();});
  document.getElementById('characterReset').addEventListener('click',function(){save.character=Object.assign({},CHARACTER_DEFAULTS);scheduleCharacterSave();});

  var AURAS = [
    { id:'none',   name:'Без ауры',        price:0,   color:null,      color2:null },
    { id:'fire',   name:'🔥 Огненная',     price:150, color:'#ff6b1f', color2:'#ffcc33' },
    { id:'ice',    name:'❄️ Ледяная',       price:200, color:'#4fc3f7', color2:'#b3e5fc' },
    { id:'nature', name:'🌿 Природная',    price:250, color:'#4caf50', color2:'#a5d6a7' },
    { id:'magic',  name:'✨ Магическая',    price:400, color:'#c56cf0', color2:'#e1bee7' },
    { id:'golden', name:'⚜️ Золотая',       price:600, color:'#ffd700', color2:'#fff59d' }
  ];
  function getAura(id) {
    for (var i = 0; i < AURAS.length; i++) if (AURAS[i].id === id) return AURAS[i];
    return AURAS[0];
  }

