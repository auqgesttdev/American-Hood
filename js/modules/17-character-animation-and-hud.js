    var facing=Math.cos(Number(dir)||0)<0?-1:1;
    ctx.save();ctx.translate(x,y);ctx.scale(facing,1);
    ctx.fillStyle='rgba(0,0,0,.28)';ctx.beginPath();ctx.ellipse(0,1,13,4.5,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#bd7a3d';ctx.beginPath();ctx.ellipse(0,-12,8,12,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#e6a45e';ctx.beginPath();ctx.ellipse(0,-23,8,7,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#bd7a3d';ctx.beginPath();ctx.moveTo(-7,-26);ctx.lineTo(-8,-35);ctx.lineTo(-1,-30);ctx.closePath();ctx.fill();ctx.beginPath();ctx.moveTo(7,-26);ctx.lineTo(8,-35);ctx.lineTo(1,-30);ctx.closePath();ctx.fill();
    ctx.fillStyle='#f3c7a0';ctx.beginPath();ctx.arc(-3,-23,1.3,0,Math.PI*2);ctx.arc(3,-23,1.3,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#263326';ctx.beginPath();ctx.arc(-3,-24,1,0,Math.PI*2);ctx.arc(3,-24,1,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='#bd7a3d';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(0,-4);ctx.quadraticCurveTo(13,-7+tail*5,10+tail*8,-16);ctx.stroke();
    // Лапы заканчиваются строго на y=0; при ходьбе двигаются только по горизонтали.
    ctx.strokeStyle='#8c542d';ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(-4,-6);ctx.lineTo(-5+step,-0.5);ctx.moveTo(4,-6);ctx.lineTo(5-step,-0.5);ctx.stroke();
    ctx.restore();
  }

  // Координаты игрока — центр коллизии, а не место касания ног с землёй.
  // Смещение одинаковое для локального и удалённых игроков.
  var HUMAN_FOOT_OFFSET = 8;
  function getSmokeDrawPulse(){var wave=(Math.sin(Date.now()/850)+1)/2;return Math.pow(wave,5);}
  function drawHumanSprite(x,y,dir,skin,scale,moving,faceColor,smoking,danceType,stuntPose,onVehicle){

    scale=scale||1;
    var smokeLift=smoking?getSmokeDrawPulse():0;
    var angle=Number(dir)||0,phase=Date.now()/175,active=danceType>=1&&danceType<=6;
    var stride=moving&&!active?Math.sin(phase*1.7)*2.5:0;
    var wave=Math.sin(phase),armL=5,armR=5,legL=-stride,legR=stride,tilt=0;
    var rearShift=stuntPose?3:0,headY=-13+rearShift,bodyY=stuntPose?2:0;
    if(active){
      if(danceType===1){armL=-13-wave*3;armR=-13+wave*3;legL=wave*5;legR=-wave*5;}
      else if(danceType===2){armL=-15;armR=10+wave*7;legL=-wave*7;legR=wave*7;tilt=wave*.12;}
      else if(danceType===3){armL=-8-wave*9;armR=-8+wave*9;legL=Math.sin(phase*2)*8;legR=-Math.sin(phase*2)*8;}
      else if(danceType===4){armL=12+wave*5;armR=12-wave*5;legL=wave*9;legR=-wave*9;tilt=Math.sin(phase*2)*.18;}
      else if(danceType===5){armL=-16;armR=-16;legL=Math.sin(phase*2)*10;legR=-Math.sin(phase*2+Math.PI)*10;tilt=Math.sin(phase)*.1;}
      else{var sixSevenWave=Math.cos(Date.now()/500);armL=-7+14*sixSevenWave;armR=-7-14*sixSevenWave;legL=0;legR=0;tilt=0;}
    }else if(stuntPose){armL=-2;armR=-13;legL=-1;legR=2;}
    ctx.save();
    // Тень стоит непосредственно под точкой контакта ног с землёй.
    if(!onVehicle&&shouldDrawEntityShadow(x,y)){
      ctx.fillStyle='rgba(0,0,0,.38)';ctx.beginPath();
      ctx.ellipse(x,y+2*scale,10*scale,4.5*scale,0,0,Math.PI*2);ctx.fill();
    }
    // x/y здесь уже являются точкой опоры ног, а не центром коллизии.
    ctx.translate(x,y);ctx.scale(scale,scale);
    // Спрайт всегда стоит вертикально: меняется только ширина силуэта и сторона профиля.
    ctx.translate(0,-15);
    var horizontalFacing=Math.cos(angle),sideAmount=Math.abs(horizontalFacing);
    var profileWidth=1-sideAmount*0.34;
    ctx.scale(horizontalFacing<0?-profileWidth:profileWidth,1);
    ctx.rotate(tilt);
    // Ноги двигаются попеременно, но корпус и точка опоры остаются на месте.
    ctx.strokeStyle='#282421';ctx.lineWidth=5;ctx.lineCap='round';ctx.beginPath();
    ctx.moveTo(-3,7+bodyY);ctx.lineTo(-5+legL,15);ctx.moveTo(4,7+bodyY);ctx.lineTo(6+legR,15);ctx.stroke();
    ctx.fillStyle='#171c20';ctx.fillRect(-8+legL,13,7,4);ctx.fillRect(3+legR,13,7,4);ctx.fillStyle='#788087';ctx.fillRect(-7+legL,13,4,1);ctx.fillRect(4+legR,13,4,1);
    ctx.fillStyle=skin.pants||'#35465b';ctx.fillRect(-7+legL,7+bodyY,5,8);ctx.fillRect(2+legR,7+bodyY,5,8);
    ctx.fillStyle=skin.accent;ctx.strokeStyle=skin.outline;ctx.lineWidth=1.8;
    roundRect(-8,-7+bodyY,16,17,5);ctx.fill();ctx.stroke();
    ctx.save();ctx.fillStyle='rgba(255,255,255,.13)';ctx.fillRect(-6,-5+bodyY,2,11);ctx.fillStyle='rgba(0,0,0,.18)';ctx.fillRect(4,-4+bodyY,2,10);ctx.strokeStyle='rgba(245,235,215,.48)';ctx.lineWidth=.8;ctx.beginPath();ctx.moveTo(0,-5+bodyY);ctx.lineTo(0,8+bodyY);ctx.stroke();ctx.fillStyle='rgba(12,18,22,.24)';ctx.fillRect(-6,1+bodyY,4,4);ctx.fillRect(2,1+bodyY,4,4);ctx.fillStyle='rgba(255,255,255,.18)';ctx.fillRect(-7,-5+bodyY,3,2);ctx.fillRect(4,-5+bodyY,3,2);ctx.restore();
    // Тканевые детали одежды: центральный шов, карман и манжеты для читаемого силуэта.
    ctx.save();ctx.strokeStyle='rgba(235,240,238,.34)';ctx.lineWidth=.85;ctx.beginPath();ctx.moveTo(0,-5+bodyY);ctx.lineTo(0,8+bodyY);ctx.moveTo(-6,-1+bodyY);ctx.lineTo(-3,-1+bodyY);ctx.moveTo(3,-1+bodyY);ctx.lineTo(6,-1+bodyY);ctx.stroke();ctx.fillStyle='rgba(12,18,22,.20)';ctx.fillRect(-6,1+bodyY,4,4);ctx.fillRect(2,1+bodyY,4,4);ctx.strokeStyle='rgba(255,255,255,.22)';ctx.beginPath();ctx.moveTo(-7,-5+bodyY);ctx.lineTo(-5,-3+bodyY);ctx.moveTo(7,-5+bodyY);ctx.lineTo(5,-3+bodyY);ctx.stroke();ctx.restore();
    ctx.strokeStyle=skin.body;ctx.lineWidth=4;ctx.beginPath();
    ctx.moveTo(-7,-3+bodyY);ctx.lineTo(-12,armL+bodyY);
    if(smoking){var smokeHandX=7-3*smokeLift,smokeHandY=-5-5*smokeLift;ctx.moveTo(7,-3+bodyY);ctx.lineTo(smokeHandX+2,-5+bodyY);ctx.lineTo(smokeHandX,smokeHandY+bodyY);}
    else{ctx.moveTo(7,-3+bodyY);ctx.lineTo(12,armR+bodyY);}
    ctx.stroke();
    ctx.fillStyle=skin.body||'#bd8968';ctx.beginPath();ctx.arc(-12,armL+bodyY,2.1,0,Math.PI*2);ctx.arc(smoking?7:12,smoking?-5-5*smokeLift:armR+bodyY,2.1,0,Math.PI*2);ctx.fill();
    // Голова направлена по ходу движения: вниз — лицо, вверх — затылок,
    // вбок — профиль; на диагоналях переход получается плавным.
    ctx.fillStyle=faceColor||skin.body||'#bd8968';ctx.beginPath();ctx.arc(0,headY,7,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=skin.outline;ctx.lineWidth=1.5;ctx.stroke();
    var hair=skin.hairColor||'#39271f',hs=skin.hairStyle||'short';ctx.fillStyle=hair;
    if(hs==='spiky'){ctx.beginPath();ctx.moveTo(-7,headY-3);ctx.lineTo(-6,headY-10);ctx.lineTo(-2,headY-5);ctx.lineTo(1,headY-12);ctx.lineTo(3,headY-5);ctx.lineTo(7,headY-9);ctx.lineTo(7,headY-1);ctx.closePath();ctx.fill();}
    else if(hs==='mohawk'){ctx.fillRect(-2,headY-12,4,10);ctx.fillRect(-4,headY-4,8,3);}
    else if(hs==='long'||hs==='bob'||hs==='ponytail'||hs==='fringe'){
      ctx.beginPath();ctx.arc(0,headY-3,7,Math.PI,Math.PI*2);ctx.fill();
      if(hs==='long'||hs==='bob'){ctx.fillRect(-7,headY-4,3,hs==='long'?14:10);ctx.fillRect(4,headY-4,3,hs==='long'?14:10);}
      if(hs==='ponytail')ctx.fillRect(5,headY-3,4,12);
      if(hs==='fringe'){ctx.beginPath();ctx.moveTo(-6,headY-4);ctx.lineTo(5,headY-3);ctx.lineTo(2,headY+1);ctx.closePath();ctx.fill();}
    }else if(hs==='curly'){for(var hc=-5;hc<=5;hc+=5){ctx.beginPath();ctx.arc(hc,headY-6,4,0,Math.PI*2);ctx.fill();}}
    else if(hs!=='bald'){ctx.beginPath();ctx.arc(0,headY-3,7,Math.PI,Math.PI*2);ctx.fill();}
    var facingScreen=Math.sin(angle),faceAlpha=Math.max(0,Math.min(1,(facingScreen+0.28)/0.62));
    var sideView=Math.abs(facingScreen)<=.48;
    if(faceAlpha>0.02){
      ctx.save();ctx.globalAlpha=faceAlpha;ctx.fillStyle=skin.eyeColor||'#2b211b';ctx.beginPath();
      if(sideView){ctx.arc(cosProfileEye(angle),headY,1.15,0,Math.PI*2);}
      else{ctx.arc(-3,headY,1,0,Math.PI*2);ctx.arc(3,headY,1,0,Math.PI*2);}
      ctx.fill();
      // Небольшой рот виден на всех открытых лицах; маска закрывает его ниже.
      if(skin.accessory!=='mask'&&skin.accessory!=='respirator'){
        ctx.strokeStyle='#633d35';ctx.lineWidth=1.15;ctx.lineCap='round';ctx.beginPath();
        if(sideView){var mx=cosProfileEye(angle);ctx.moveTo(mx-1,headY+3.2);ctx.quadraticCurveTo(mx,headY+4.1,mx+1,headY+3.2);}
        else{ctx.moveTo(-2,headY+3.1);ctx.quadraticCurveTo(0,headY+4.5,2,headY+3.1);}
        ctx.stroke();
      }
      if(skin.accessory==='glasses'||skin.accessory==='shades'){
        ctx.strokeStyle=skin.accessory==='shades'?'#111820':'#252525';ctx.fillStyle=skin.accessory==='shades'?'#202a33':'rgba(190,225,240,.3)';ctx.lineWidth=1;
        if(sideView){ctx.beginPath();ctx.arc(cosProfileEye(angle),headY,2.4,0,Math.PI*2);ctx.fill();ctx.stroke();}
        else{[-3,3].forEach(function(ex){ctx.beginPath();ctx.arc(ex,headY,2.4,0,Math.PI*2);ctx.fill();ctx.stroke();});ctx.beginPath();ctx.moveTo(-1,headY);ctx.lineTo(1,headY);ctx.stroke();}
      }
      ctx.restore();
    }
    if(skin.accessory==='mask'||skin.accessory==='respirator'){
      ctx.save();ctx.globalAlpha=Math.max(.15,faceAlpha);ctx.fillStyle=skin.accessory==='mask'?'#526b72':'#a7b3b0';roundRect(-5,headY+2,10,5,2);ctx.fill();
      if(skin.accessory==='respirator'){ctx.fillStyle='#303c40';ctx.beginPath();ctx.arc(0,headY+5,2,0,Math.PI*2);ctx.fill();}ctx.restore();
    }
    if(skin.accessory==='bandana'){ctx.fillStyle='#a53b3b';ctx.fillRect(-7,headY-5,14,3);}
    if(skin.accessory==='earring'){ctx.fillStyle='#f2d16b';ctx.beginPath();ctx.arc(7,headY+3,1.5,0,Math.PI*2);ctx.fill();}
    if(skin.accessory==='headphones'){ctx.strokeStyle='#24282b';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,headY-2,9,Math.PI,Math.PI*2);ctx.stroke();ctx.fillStyle='#7d858b';ctx.fillRect(-9,headY-3,3,6);ctx.fillRect(6,headY-3,3,6);}
    if(skin.accessory==='scarf'){ctx.fillStyle='#a73f45';ctx.fillRect(-7,-6+bodyY,14,4);ctx.fillRect(3,-3+bodyY,3,9);}
    if(skin.hat&&skin.hat!=='none'){
      ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
      if(skin.hat==='cap'){
        ctx.fillStyle='#20272d';ctx.strokeStyle=skin.outline;ctx.lineWidth=1.2;
        ctx.beginPath();ctx.moveTo(-7,headY-3);ctx.quadraticCurveTo(-7,headY-12,0,headY-12);ctx.quadraticCurveTo(7,headY-11,7,headY-3);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle=skin.accent;ctx.beginPath();ctx.ellipse(2,headY-3,8,2.2,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.fillStyle='rgba(255,255,255,.2)';ctx.fillRect(-3,headY-10,5,1.2);
      }else if(skin.hat==='beanie'){
        ctx.fillStyle=skin.accent;ctx.strokeStyle=skin.outline;ctx.lineWidth=1.2;
        roundRect(-7,headY-12,14,9,4);ctx.fill();ctx.stroke();ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(-5,headY-6,10,1);
        ctx.strokeStyle='rgba(20,20,20,.35)';ctx.beginPath();ctx.moveTo(-5,headY-4);ctx.lineTo(5,headY-4);ctx.stroke();
      }else if(skin.hat==='cowboy'){
        ctx.fillStyle='#6b4930';ctx.strokeStyle=skin.outline;ctx.lineWidth=1.2;
        ctx.beginPath();ctx.ellipse(0,headY-4,12,3,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(-6,headY-5);ctx.lineTo(-4,headY-12);ctx.quadraticCurveTo(0,headY-15,4,headY-12);ctx.lineTo(6,headY-5);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#d2a34b';ctx.fillRect(-5,headY-8,10,1.5);
      }else if(skin.hat==='helmet'){
        ctx.fillStyle='#596c62';ctx.strokeStyle=skin.outline;ctx.lineWidth=1.2;
        ctx.beginPath();ctx.arc(0,headY-4,8,Math.PI,Math.PI*2);ctx.lineTo(8,headY-3);ctx.lineTo(-8,headY-3);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='rgba(255,255,255,.22)';ctx.fillRect(-4,headY-11,5,1.5);
      }else if(skin.hat==='crown'){
        ctx.fillStyle='#d6ad45';ctx.strokeStyle='#6e4b18';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(-8,headY-4);ctx.lineTo(-7,headY-12);ctx.lineTo(-2,headY-8);ctx.lineTo(0,headY-14);ctx.lineTo(3,headY-8);ctx.lineTo(8,headY-12);ctx.lineTo(8,headY-4);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#fff0a5';ctx.fillRect(-5,headY-4,10,1);
      }else if(skin.hat==='hood'){
        ctx.strokeStyle=skin.accent;ctx.lineWidth=4;ctx.beginPath();ctx.arc(0,headY-2,9,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
        ctx.strokeStyle=skin.outline;ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,headY-2,9,Math.PI*1.08,Math.PI*1.92);ctx.stroke();
      }else if(skin.hat==='beret'){
        ctx.fillStyle=skin.accent;ctx.strokeStyle=skin.outline;ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(0,headY-8,8,4,-.15,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.arc(1,headY-12,1.2,0,Math.PI*2);ctx.fill();
      }else if(skin.hat==='panama'){
        ctx.fillStyle='#b89a68';ctx.strokeStyle=skin.outline;ctx.lineWidth=1;
        ctx.beginPath();ctx.ellipse(0,headY-4,10,3,0,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.beginPath();ctx.moveTo(-6,headY-5);ctx.quadraticCurveTo(-5,headY-12,0,headY-12);ctx.quadraticCurveTo(5,headY-12,6,headY-5);ctx.closePath();ctx.fill();ctx.stroke();
        ctx.fillStyle='#754d32';ctx.fillRect(-6,headY-6,12,1.5);
      }
      ctx.restore();
    }
    // Новый слой детализации модели: объём одежды, воротник, швы, карманы и черты лица.
    // Рисуется поверх базового силуэта и использует выбранные игроком цвета.
    ctx.save();
    var shirtShade=skin.accent||'#46596b',pantsShade=skin.pants||'#35465b';
    // Объём плеч и боковые тени на куртке/футболке.
    ctx.fillStyle='rgba(0,0,0,.19)';
    ctx.beginPath();ctx.moveTo(-7,-6+bodyY);ctx.quadraticCurveTo(-11,-5+bodyY,-10,1+bodyY);ctx.lineTo(-7,5+bodyY);ctx.closePath();ctx.fill();
    ctx.beginPath();ctx.moveTo(7,-6+bodyY);ctx.quadraticCurveTo(11,-5+bodyY,10,1+bodyY);ctx.lineTo(7,5+bodyY);ctx.closePath();ctx.fill();
    // Воротник и внутренняя футболка.
    ctx.fillStyle='rgba(10,15,19,.42)';ctx.beginPath();ctx.moveTo(-5,-7+bodyY);ctx.lineTo(0,-2+bodyY);ctx.lineTo(5,-7+bodyY);ctx.lineTo(3,-9+bodyY);ctx.lineTo(-3,-9+bodyY);ctx.closePath();ctx.fill();
    ctx.fillStyle='rgba(225,229,222,.58)';ctx.beginPath();ctx.moveTo(-3,-7+bodyY);ctx.lineTo(0,-3+bodyY);ctx.lineTo(3,-7+bodyY);ctx.lineTo(1,-8+bodyY);ctx.lineTo(-1,-8+bodyY);ctx.closePath();ctx.fill();
    // Фактура ткани: плечевые швы, складки и нижняя кромка.
    ctx.strokeStyle='rgba(245,245,235,.25)';ctx.lineWidth=.75;ctx.beginPath();
    ctx.moveTo(-6,-5+bodyY);ctx.lineTo(-3,-2+bodyY);ctx.moveTo(6,-5+bodyY);ctx.lineTo(3,-2+bodyY);
    ctx.moveTo(-6,6+bodyY);ctx.quadraticCurveTo(0,8+bodyY,6,6+bodyY);
    ctx.moveTo(-5,2+bodyY);ctx.lineTo(-3,4+bodyY);ctx.moveTo(5,1+bodyY);ctx.lineTo(3,3+bodyY);ctx.stroke();
    // Карманы с клапанами и маленькими пуговицами.
    ctx.fillStyle='rgba(8,13,17,.22)';ctx.fillRect(-6,-1+bodyY,4,4);ctx.fillRect(2,-1+bodyY,4,4);
    ctx.strokeStyle='rgba(225,232,225,.42)';ctx.lineWidth=.65;ctx.strokeRect(-6,-1+bodyY,4,4);ctx.strokeRect(2,-1+bodyY,4,4);
    ctx.fillStyle='rgba(230,220,190,.65)';ctx.beginPath();ctx.arc(-4,0+bodyY,.55,0,Math.PI*2);ctx.arc(4,0+bodyY,.55,0,Math.PI*2);ctx.fill();
    // Пояс, шлёвки и боковые складки брюк.
    ctx.fillStyle='rgba(12,17,20,.48)';ctx.fillRect(-7,6+bodyY,14,1.5);
    ctx.fillStyle='rgba(205,183,132,.72)';ctx.fillRect(-1,6+bodyY,2,1.5);
    ctx.strokeStyle='rgba(235,240,235,.22)';ctx.lineWidth=.7;ctx.beginPath();
    ctx.moveTo(-5,8);ctx.lineTo(-4+legL,12);ctx.moveTo(5,8);ctx.lineTo(4+legR,12);ctx.stroke();
    // Обувь получает отдельную подошву и блик.
    ctx.fillStyle='#080d11';ctx.beginPath();ctx.ellipse(-5+legL,15.2,4.2,1.8,0,0,Math.PI*2);ctx.ellipse(6+legR,15.2,4.2,1.8,0,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle='rgba(220,225,222,.55)';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(-8+legL,15);ctx.lineTo(-3+legL,15);ctx.moveTo(3+legR,15);ctx.lineTo(8+legR,15);ctx.stroke();
    // Уши, нос и светотень лица — направление взгляда уже учитывается базовым рендером.
    ctx.fillStyle=faceColor||skin.body||'#bd8968';
    ctx.beginPath();ctx.ellipse(-6.5,headY+.3,1.35,2.1,0,0,Math.PI*2);ctx.ellipse(6.5,headY+.3,1.35,2.1,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='rgba(45,28,23,.18)';ctx.beginPath();ctx.arc(0,headY+1.5,5.7,.15,Math.PI-.15);ctx.fill();
    if(faceAlpha>.25){ctx.fillStyle='rgba(255,225,200,.42)';ctx.beginPath();ctx.ellipse(sideView?cosProfileEye(angle):0,headY+1.1,sideView?1.1:2.1,1,0,0,Math.PI*2);ctx.fill();}
    // Тонкие пряди добавляют объём причёске, не меняя выбранную форму.
    if(hs!=='bald'&&skin.hat!=='helmet'&&skin.hat!=='cap'){
      ctx.strokeStyle='rgba(255,255,255,.17)';ctx.lineWidth=.7;ctx.beginPath();
      ctx.moveTo(-4,headY-7);ctx.quadraticCurveTo(-1,headY-10,2,headY-7);
      ctx.moveTo(1,headY-5);ctx.quadraticCurveTo(4,headY-8,5,headY-5);ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
  }
  function cosProfileEye(a){return Math.cos(a)>=0?3:-3;}
  function drawJoystick() {
    var alpha = joystick.active ? 0.85 : 0.3;
    ctx.fillStyle = 'rgba(255,255,255,' + (alpha*0.22) + ')';
    ctx.beginPath(); ctx.arc(joystick.baseX, joystick.baseY, joystick.baseRadius, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,' + (alpha*0.7) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(joystick.baseX, joystick.baseY, joystick.baseRadius, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,' + alpha + ')';
    ctx.beginPath(); ctx.arc(joystick.knobX, joystick.knobY, joystick.knobRadius, 0, Math.PI*2); ctx.fill();
  }
  function getBtnPositions() {
    return { attack: { x: W - 75, y: H - 75, r: 50 }, interact:{x:W-185,y:H-72,r:34} };
  }
  function drawButton(btn, label, color) {
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI*2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI*2); ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, btn.x, btn.y);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  }
  function handleTouchStart(e) {
    e.preventDefault(); ensureAudio();
    if (currentScreen !== 'game' || adminOverlayOpen) return;
    var rect = canvas.getBoundingClientRect();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      var x = t.clientX - rect.left, y = t.clientY - rect.top;
      if (x < W * 0.5 && !joystick.active) {
        joystick.active = true; joystick.touchId = t.identifier;
        joystick.baseX = x; joystick.baseY = y; joystick.knobX = x; joystick.knobY = y;
        joystick.dx = 0; joystick.dy = 0;
      }
    }
  }
  function handleTouchMove(e) {
    e.preventDefault();
    if (adminOverlayOpen) return;
    var rect = canvas.getBoundingClientRect();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (joystick.active && t.identifier === joystick.touchId) {
        updateJoystick(t.clientX - rect.left, t.clientY - rect.top);
      }
    }
  }
  function handleTouchEnd(e) {
    e.preventDefault();
    for (var i = 0; i < e.changedTouches.length; i++) {
      var t = e.changedTouches[i];
      if (joystick.active && t.identifier === joystick.touchId) {
        joystick.active = false;
        joystick.baseX = 100; joystick.baseY = H - 150;
        joystick.knobX = joystick.baseX; joystick.knobY = joystick.baseY;
        joystick.dx = 0; joystick.dy = 0;
      }
      if (t.identifier === attackTouchId) { btnState.attack = false; attackTouchId = null; }
    }
  }
  function updateJoystick(x, y) {
    var dx = x - joystick.baseX, dy = y - joystick.baseY;
    var dist = Math.hypot(dx, dy), maxDist = joystick.baseRadius;
    if (dist > maxDist) { dx = dx / dist * maxDist; dy = dy / dist * maxDist; dist = maxDist; }
    joystick.knobX = joystick.baseX + dx; joystick.knobY = joystick.baseY + dy;
    if (dist < 8) { joystick.dx = 0; joystick.dy = 0; }
    else { joystick.dx = dx / maxDist; joystick.dy = dy / maxDist; }
  }
  function isEmoteLocked(){return player.danceUntil>Date.now();}
  function startDance(type){if(inventory.mounted){toast('Выйди из транспорта, чтобы танцевать',true);return;}if(inventory.selected===0||inventory.selected===4){toast('Убери биту или телефон, чтобы танцевать',true);return;}if(fishingGame){toast('Сначала закончи рыбалку',true);return;}if(smokePressStarted){smokePressStarted=0;smokeHeldVisual=0;var smokeButton=document.getElementById('smokeHoldButton');if(smokeButton)smokeButton.classList.remove('holding');}player.dance=Math.max(1,Math.min(6,Math.floor(type)||1));player.danceUntil=Date.now()+5000;player.danceAnchorX=player.x;player.danceAnchorY=player.y;player.isMoving=false;keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;joystick.knobX=joystick.baseX;joystick.knobY=joystick.baseY;btnState.attack=false;attackTouchId=null;toast(['','🕺 Танец 1','💃 Танец 2','🪩 Танец 3','🤸 Танец 4','🎉 Танец 5','🙌 Six Seven'][player.dance]);}
  function isNearCampaignGarage(){return campaignActive()&&!isCoopMode&&Math.hypot(player.x-5450,player.y-4960)<190;}
  function getCampaignGarageVehicles(){if(!singleCampaignData)singleCampaignData={version:1,progress:campaignProgressDefaults(),world:null,garageVehicles:[]};if(!Array.isArray(singleCampaignData.garageVehicles))singleCampaignData.garageVehicles=Array.isArray(singleCampaignData.progress&&singleCampaignData.progress.garageVehicles)?singleCampaignData.progress.garageVehicles.slice():[];return singleCampaignData.garageVehicles;}
  function persistCampaignGarage(){var vehicles=getCampaignGarageVehicles();singleCampaignData.progress=Object.assign({},singleCampaignData.progress||{}, {garageVehicles:vehicles.slice()});singleCampaignData.updatedAt=Date.now();try{localStorage.setItem('americanHoodSingleCampaign',JSON.stringify(singleCampaignData));}catch(e){console.warn('Garage local save failed',e);}if(authToken&&authUser)syncSingleCampaignCheckpoint();}
  function storeCampaignVehicleInGarage(){if(!campaignDrivenVehicle||!inventory.mounted)return false;var vehicle=Object.assign({},campaignDrivenVehicle,{x:5450,y:4960,dir:player.visualDir||campaignDrivenVehicle.dir||0,speed:0,stolen:false,stolenTimer:0,crashTimer:0});getCampaignGarageVehicles().push(vehicle);campaignDrivenVehicle=null;inventory.mounted=null;inventory.mountedModelId=0;persistCampaignGarage();toast('🏠 Транспорт сохранён в гараже');return true;}
  function retrieveCampaignVehicleFromGarage(){var garage=getCampaignGarageVehicles();if(!garage.length)return false;var vehicle=garage.shift();campaignDrivenVehicle=Object.assign({},vehicle);inventory.mounted=vehicle.type||'car';inventory.mountedModelId=vehicle.modelId||0;persistCampaignGarage();toast('🚗 Транспорт забран из гаража');return true;}
  function findStealableVehicle(){var best=null,bd=78;for(var i=0;i<trafficCars.length;i++){var c=trafficCars[i],d=Math.hypot(c.x-player.x,c.y-player.y);if(d<bd){bd=d;best={vehicle:c,list:trafficCars,index:i};}}for(var j=0;j<cityParkedCars.length;j++){var p=cityParkedCars[j];if(p.stolen)continue;var pd=Math.hypot(p.x-player.x,p.y-player.y);if(pd<bd){bd=pd;best={vehicle:p,list:cityParkedCars,index:j};}}return best;}
  function toggleVehicleAction(){if(isCoopMode){if(inventory.mounted){inventory.mounted=null;toast('Вы вышли из транспорта');}else{var coopTypes=[];if(inventory.bike>0)coopTypes.push('bike');if(inventory.bicycle>0)coopTypes.push('bicycle');if(inventory.car>0)coopTypes.push('car');var coopType=coopTypes.indexOf(inventory.lastFoundVehicle)>=0?inventory.lastFoundVehicle:coopTypes[0];if(!coopType){toast('Транспорт пока не куплен',true);return;}inventory.mounted=coopType;toast('Вы сели: '+(coopType==='bicycle'?'велосипед':coopType==='bike'?'мотоцикл':'машина'));}}else if(isNearCampaignGarage()&&inventory.mounted&&campaignDrivenVehicle){storeCampaignVehicleInGarage();}else if(isNearCampaignGarage()&&!inventory.mounted&&getCampaignGarageVehicles().length){retrieveCampaignVehicleFromGarage();}else if(inventory.mounted){if(campaignDrivenVehicle){var parked=Object.assign({},campaignDrivenVehicle,{x:player.x,y:player.y,dir:player.visualDir||0,speed:0,stolen:false,crashTimer:0,stolenTimer:0});cityParkedCars.push(parked);campaignDrivenVehicle=null;rebuildWorldStream();}inventory.mounted=null;inventory.mountedModelId=0;toast('Вы вышли из транспорта');}else{var found=findStealableVehicle();if(!found){toast('Подойди ближе к машине, мотоциклу или велосипеду',true);return;}var v=found.vehicle;campaignDrivenVehicle=Object.assign({},v);if(found.list===cityParkedCars){v.stolen=true;if(!Number.isFinite(v.securityLevel))v.securityLevel=Math.random()<.22?2:Math.random()<.48?1:0;if(!v.alarmTriggered){var carWitness=civilianNPCs.some(function(n){return !n.dead&&Math.hypot(n.x-player.x,n.y-player.y)<230;}),alarmChance=v.securityLevel===2?.72:v.securityLevel===1?.42:.12;if(carWitness)alarmChance=Math.min(.9,alarmChance+.2);if(campaignVehicleTools.lockpicks){alarmChance*=.72;}if(v.securityLevel>=1&&campaignVehicleTools.electronics){alarmChance*=.42;}v.alarmTriggered=true;if(Math.random()<alarmChance){v.alarmUntil=Date.now()+12000;raiseWanted(1,false);toast('🚨 Сработала сигнализация! Полиция получила сигнал об угоне.',true);}}campaignDrivenVehicle=Object.assign({},v);}inventory.mounted=v.type||'car';inventory.mountedModelId=v.modelId||0;found.list.splice(found.index,1);if(campaignActive()){campaignCriminalProfile.vehicleThefts++;markDirty();writeSave();}if(found.list===cityParkedCars)rebuildWorldStream();if(found.list===trafficCars){var trafficWitness=civilianNPCs.some(function(n){return !n.dead&&Math.hypot(n.x-player.x,n.y-player.y)<190;});if(trafficWitness&&Math.random()<.32){raiseWanted(1,false);toast('🚨 Свидетель сообщил полиции об угоне транспорта',true);}}if(!(v.alarmUntil>Date.now()))toast(inventory.mounted==='bike'?'🏍️ Ты угнал мотоцикл':inventory.mounted==='bicycle'?'🚲 Ты забрал велосипед':'🚗 Ты угнал машину');}player.hasRifle=false;refreshInventoryUI();updateMobileVehicleAction();}
  function updateMobileVehicleAction(){var b=document.getElementById('mobileVehicle');if(!b)return;var nearGarage=isNearCampaignGarage(),garageHasVehicles=nearGarage&&getCampaignGarageVehicles().length>0,stealable=!!findStealableVehicle(),coopHas=inventory.bike+inventory.car+inventory.bicycle>0,visible=!!inventory.mounted||stealable||(isCoopMode&&coopHas)||garageHasVehicles;b.style.display=currentScreen==='game'&&visible?'flex':'none';var label=inventory.mounted?(nearGarage&&campaignDrivenVehicle?'Сохранить в гараж':'Выйти'):garageHasVehicles?'Забрать из гаража':isCoopMode?'Сесть':'Угнать';b.innerHTML=(inventory.mounted?(nearGarage&&campaignDrivenVehicle?'🏠':'🚶'):garageHasVehicles?'🚗':'🚘')+'<small>'+label+'</small>';}
  document.getElementById('mobileVehicle').addEventListener('pointerdown',function(e){e.preventDefault();toggleVehicleAction();});
  document.getElementById('mobileInteract').addEventListener('pointerdown',function(e){e.preventDefault();if(campaignInteract())inventory.interactCooldown=.45;});
  document.getElementById('mobileFish').addEventListener('pointerdown',function(e){e.preventDefault();startFishing();});
  [['fishLeft','left'],['fishRight','right']].forEach(function(pair){var btn=document.getElementById(pair[0]),side=pair[1];btn.addEventListener('pointerdown',function(e){e.preventDefault();fishingControls[side]=true;btn.setPointerCapture&&btn.setPointerCapture(e.pointerId);});['pointerup','pointercancel','lostpointercapture','pointerleave'].forEach(function(ev){btn.addEventListener(ev,function(){fishingControls[side]=false;});});});
  var phoneOverlay=document.getElementById('phoneOverlay'),phoneSnakeTimer=null,phoneAimTimer=null,phoneSnake=null,phoneAimRunning=false,phoneAimSeconds=20;
  function stopPhoneGames(){if(phoneSnakeTimer){clearInterval(phoneSnakeTimer);phoneSnakeTimer=null;}if(phoneAimTimer){clearInterval(phoneAimTimer);phoneAimTimer=null;}phoneAimRunning=false;var webFrame=document.getElementById('phoneWebGamesFrame');if(webFrame&&webFrame.getAttribute('src')!=='about:blank')webFrame.src='about:blank';var shell=document.querySelector('#phoneOverlay .phone-shell');if(shell)shell.classList.remove('portal-open');}
  function openPhoneMenu(){if(currentScreen!=='game'||!phoneOverlay)return;var contacts=document.getElementById('phoneContactsPanel');if(contacts)contacts.style.display='none';keys={};joystick.active=false;joystick.touchId=null;joystick.dx=0;joystick.dy=0;joystick.knobX=joystick.baseX;joystick.knobY=joystick.baseY;btnState.attack=false;attackTouchId=null;stopPhoneGames();document.getElementById('phoneHome').style.display='block';document.getElementById('phoneGamePanel').style.display='none';phoneOverlay.classList.add('active');}
  function closePhoneMenu(){stopPhoneGames();var contacts=document.getElementById('phoneContactsPanel');if(contacts)contacts.style.display='none';if(phoneOverlay)phoneOverlay.classList.remove('active');}
  function showPhoneHome(){stopPhoneGames();document.getElementById('phoneHome').style.display='block';document.getElementById('phoneGamePanel').style.display='none';var p=document.getElementById('phoneProfileArea');if(p)p.style.display='none';var w=document.getElementById('phoneWebGamesArea');if(w)w.style.display='none';}
  function showPhoneGame(app){document.getElementById('phoneHome').style.display='none';document.getElementById('phoneGamePanel').style.display='block';document.getElementById('phoneSnakeArea').style.display=app==='snake'?'block':'none';document.getElementById('phoneAimArea').style.display=app==='aim'?'block':'none';var webArea=document.getElementById('phoneWebGamesArea');if(webArea)webArea.style.display='none';var profileArea=document.getElementById('phoneProfileArea');if(profileArea)profileArea.style.display='none';document.getElementById('phoneGameTitle').textContent=app==='snake'?'🐍 Змейка':'🎯 Тир';stopPhoneGames();if(app==='snake')drawPhoneSnakeIdle();if(app==='aim'){document.getElementById('phoneAimScore').textContent='Попади по мишеням за 20 секунд!';document.getElementById('phoneAimTarget').style.display='none';}}
  function drawPhoneSnake(){var c=document.getElementById('phoneSnakeCanvas'),g=c.getContext('2d'),cell=15;g.fillStyle='#10251f';g.fillRect(0,0,240,240);g.strokeStyle='rgba(180,220,190,.08)';for(var q=0;q<=16;q++){g.beginPath();g.moveTo(q*cell,0);g.lineTo(q*cell,240);g.moveTo(0,q*cell);g.lineTo(240,q*cell);g.stroke();}if(!phoneSnake)return;g.fillStyle='#f6d75a';g.fillRect(phoneSnake.food.x*cell+2,phoneSnake.food.y*cell+2,cell-4,cell-4);for(var i=0;i<phoneSnake.body.length;i++){g.fillStyle=i===0?'#9cf078':'#43b96b';g.fillRect(phoneSnake.body[i].x*cell+1,phoneSnake.body[i].y*cell+1,cell-2,cell-2);}}
  function drawPhoneSnakeIdle(){phoneSnake={body:[{x:8,y:8},{x:7,y:8},{x:6,y:8}],dir:'right',next:'right',food:{x:12,y:8},score:0,over:true};drawPhoneSnake();document.getElementById('phoneSnakeScore').textContent='Очки: 0 · Нажми «Старт»';}
  function startPhoneSnake(){stopPhoneGames();phoneSnake={body:[{x:8,y:8},{x:7,y:8},{x:6,y:8}],dir:'right',next:'right',food:{x:12,y:8},score:0,over:false};document.getElementById('phoneSnakeScore').textContent='Очки: 0';drawPhoneSnake();phoneSnakeTimer=setInterval(function(){if(!phoneSnake||phoneSnake.over)return;phoneSnake.dir=phoneSnake.next;var head={x:phoneSnake.body[0].x+(phoneSnake.dir==='right'?1:phoneSnake.dir==='left'?-1:0),y:phoneSnake.body[0].y+(phoneSnake.dir==='down'?1:phoneSnake.dir==='up'?-1:0)};if(head.x<0||head.x>=16||head.y<0||head.y>=16||phoneSnake.body.some(function(p,i){return i>0&&p.x===head.x&&p.y===head.y;})){phoneSnake.over=true;clearInterval(phoneSnakeTimer);phoneSnakeTimer=null;document.getElementById('phoneSnakeScore').textContent='Игра окончена · очки: '+phoneSnake.score;return;}phoneSnake.body.unshift(head);if(head.x===phoneSnake.food.x&&head.y===phoneSnake.food.y){phoneSnake.score++;var fx,fy;do{fx=Math.floor(Math.random()*16);fy=Math.floor(Math.random()*16);}while(phoneSnake.body.some(function(p){return p.x===fx&&p.y===fy;}));phoneSnake.food={x:fx,y:fy};}else phoneSnake.body.pop();document.getElementById('phoneSnakeScore').textContent='Очки: '+phoneSnake.score;drawPhoneSnake();},230);}
  function setPhoneSnakeDir(d){if(!phoneSnake||phoneSnake.over)return;var opposite={up:'down',down:'up',left:'right',right:'left'};if(opposite[d]!==phoneSnake.dir)phoneSnake.next=d;}
  function movePhoneAimTarget(){var t=document.getElementById('phoneAimTarget');t.style.left=(12+Math.random()*76)+'%';t.style.top=(14+Math.random()*72)+'%';t.style.display='block';}
  function startPhoneAim(){stopPhoneGames();phoneAimRunning=true;phoneAimSeconds=20;var score=0;document.getElementById('phoneAimScore').textContent='Время: 20 · Попадания: 0';movePhoneAimTarget();phoneAimTimer=setInterval(function(){phoneAimSeconds--;document.getElementById('phoneAimScore').textContent='Время: '+phoneAimSeconds+' · Попадания: '+score;if(phoneAimSeconds<=0){stopPhoneGames();document.getElementById('phoneAimTarget').style.display='none';document.getElementById('phoneAimScore').textContent='Готово! Попаданий: '+score+' за 20 секунд';}},1000);document.getElementById('phoneAimTarget').onclick=function(){if(!phoneAimRunning)return;score++;document.getElementById('phoneAimScore').textContent='Время: '+phoneAimSeconds+' · Попадания: '+score;movePhoneAimTarget();};}
  phoneOverlay.querySelectorAll('[data-phone-app]').forEach(function(btn){btn.addEventListener('click',function(){showPhoneGame(btn.getAttribute('data-phone-app'));});});
  var taxiApp=document.createElement('button');taxiApp.type='button';taxiApp.className='phone-app';taxiApp.innerHTML='<span>📞</span>Контакты';taxiApp.onclick=showPhoneContacts;document.querySelector('#phoneHome .phone-app-grid').appendChild(taxiApp);
  var securityApp=document.createElement('button');securityApp.type='button';securityApp.className='phone-app';securityApp.innerHTML='<span>📡</span>Сканер авто';securityApp.onclick=showVehicleSecurityApp;document.querySelector('#phoneHome .phone-app-grid').appendChild(securityApp);
  var crimeProfileApp=document.createElement('button');crimeProfileApp.type='button';crimeProfileApp.className='phone-app';crimeProfileApp.innerHTML='<span>🕶️</span>Криминал';crimeProfileApp.onclick=showPhoneCriminalProfile;document.querySelector('#phoneHome .phone-app-grid').appendChild(crimeProfileApp);
  function showPhoneGamesPortal(){stopPhoneGames();document.getElementById('phoneHome').style.display='none';document.getElementById('phoneGamePanel').style.display='block';document.getElementById('phoneSnakeArea').style.display='none';document.getElementById('phoneAimArea').style.display='none';var profile=document.getElementById('phoneProfileArea');if(profile)profile.style.display='none';var webArea=document.getElementById('phoneWebGamesArea');var shell=document.querySelector('#phoneOverlay .phone-shell');if(webArea)webArea.style.display='flex';if(shell)shell.classList.add('portal-open');document.getElementById('phoneGameTitle').textContent='🎮 Игровой портал';var frame=document.getElementById('phoneWebGamesFrame');if(frame)frame.src='https://yandex.ru/games';}
  var phoneGamesApp=document.createElement('button');phoneGamesApp.type='button';phoneGamesApp.className='phone-app';phoneGamesApp.innerHTML='<span>🎮</span>Игры';phoneGamesApp.onclick=showPhoneGamesPortal;document.querySelector('#phoneHome .phone-app-grid').appendChild(phoneGamesApp);
  document.getElementById('phoneGamesFallback').addEventListener('click',function(){window.open('https://yandex.ru/games','_blank','noopener');});
  function showPhoneCriminalProfile(){stopPhoneGames();var webArea=document.getElementById('phoneWebGamesArea');if(webArea)webArea.style.display='none';if(!campaignActive()){toast('Криминальный профиль доступен в одиночной кампании',true);return;}var home=document.getElementById('phoneHome'),panel=document.getElementById('phoneProfileArea');home.style.display='none';document.getElementById('phoneGamePanel').style.display='block';document.getElementById('phoneSnakeArea').style.display='none';document.getElementById('phoneAimArea').style.display='none';panel.style.display='block';document.getElementById('phoneGameTitle').textContent='🕶️ Криминальный профиль';var p=campaignCriminalProfile||{},stats=[['Ограбления',p.robberies||0],['Доход от ограблений','$'+(p.robberyEarnings||0)],['Угоны транспорта',p.vehicleThefts||0],['Аресты',p.arrests||0],['Свидетели',p.witnesses||0],['Максимальный розыск',(p.highestWanted||0)+' / 5 ★']];document.getElementById('phoneProfileStats').innerHTML=stats.map(function(v){return '<div style="padding:11px;border-radius:11px;background:#ffffffb8;border:1px solid #49635b33"><small style="display:block;color:#60756d;font-size:10px">'+v[0]+'</small><b style="display:block;margin-top:4px;font-size:17px">'+v[1]+'</b></div>';}).join('');}
   function showVehicleSecurityApp(){stopPhoneGames();var webArea=document.getElementById('phoneWebGamesArea');if(webArea)webArea.style.display='none';var home=document.getElementById('phoneHome');home.style.display='none';var panel=document.getElementById('phoneVehicleSecurityPanel');if(!panel){panel=document.createElement('div');panel.id='phoneVehicleSecurityPanel';panel.style.cssText='display:none;padding:12px;color:#15232a';panel.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:14px"><button type="button" id="phoneVehicleSecurityBack" style="border:0;border-radius:8px;padding:8px 13px;background:#233b36;color:#fff">‹ Назад</button><b style="font-size:18px">📡 Анализ защиты авто</b></div><div id="phoneVehicleSecurityResult" style="padding:16px;border-radius:14px;background:#ffffffb8;min-height:110px;font-size:14px;line-height:1.55">Поиск ближайшего автомобиля…</div><button type="button" id="phoneVehicleSecurityScan" style="width:100%;margin-top:12px;border:0;border-radius:10px;padding:13px;background:#285c54;color:#fff;font-weight:900">🔍 Просканировать ещё раз</button>';document.querySelector('#phoneOverlay .phone-shell').appendChild(panel);document.getElementById('phoneVehicleSecurityBack').onclick=function(){panel.style.display='none';home.style.display='block';};document.getElementById('phoneVehicleSecurityScan').onclick=scanVehicleSecurity;}panel.style.display='block';scanVehicleSecurity();}
   function scanVehicleSecurity(){var out=document.getElementById('phoneVehicleSecurityResult');if(!out)return;var best=null,bd=280;[trafficCars,cityParkedCars].forEach(function(group){for(var i=0;i<group.length;i++){var v=group[i];if(!v||v.stolen)continue;var d=Math.hypot(v.x-player.x,v.y-player.y);if(d<bd){bd=d;best=v;}}});if(!best){out.innerHTML='❌ В радиусе сканирования нет автомобиля.<br>Подойди ближе к машине и повтори анализ.';return;}if(!Number.isFinite(best.securityLevel))best.securityLevel=Math.random()<.22?2:Math.random()<.48?1:0;var level=best.securityLevel,labels=['НИЗКИЙ','СРЕДНИЙ','ВЫСОКИЙ'],details=['Обычный замок · простая защита','Усиленный замок · установлена сигнализация','Электронная защита · чувствительная сигнализация'],colors=['#28734b','#a66a13','#a52e2e'];out.innerHTML='<b>🚘 Обнаружен автомобиль</b><div style="font-size:22px;font-weight:900;color:'+colors[level]+';margin:8px 0">'+labels[level]+' УРОВЕНЬ</div>'+details[level]+'<hr style="border:0;border-top:1px solid #778;margin:10px 0"><b>Инструменты:</b><br>🗝️ Отмычки: '+(campaignVehicleTools.lockpicks?'КУПЛЕНЫ':'НЕТ')+'<br>🧰 Автоэлектроника: '+(campaignVehicleTools.electronics?'КУПЛЕНА':'НЕТ')+'<div style="font-size:11px;opacity:.7;margin-top:8px">Дистанция: '+Math.round(bd)+' м · данные приблизительные</div>';}
var gpsApp=document.createElement('button');gpsApp.type='button';gpsApp.className='phone-app';gpsApp.innerHTML='<span>🗺️</span>GPS / Карта';gpsApp.onclick=function(){closePhoneMenu();document.getElementById('fullMapOverlay').classList.add('active');paintMap(document.getElementById('fullMapCanvas'),true);};document.querySelector('#phoneHome .phone-app-grid').appendChild(gpsApp);
  document.getElementById('fullMapCanvas').addEventListener('click',function(e){setCampaignWaypointFromCanvas(this,e);});
  document.getElementById('phoneClose').addEventListener('click',closePhoneMenu);document.getElementById('phoneBack').addEventListener('click',showPhoneHome);document.getElementById('phoneHomeBtn').addEventListener('click',showPhoneHome);
  document.getElementById('phoneSnakeStart').addEventListener('click',startPhoneSnake);document.getElementById('phoneAimStart').addEventListener('click',startPhoneAim);
  phoneOverlay.querySelectorAll('[data-snake-dir]').forEach(function(btn){btn.addEventListener('click',function(){setPhoneSnakeDir(btn.getAttribute('data-snake-dir'));});});
  phoneOverlay.addEventListener('click',function(e){if(e.target===phoneOverlay)closePhoneMenu();});
  var mobileAttack=document.getElementById('mobileAttack'),mobileAttackPointerId=null;
  mobileAttack.style.touchAction='none';mobileAttack.addEventListener('contextmenu',function(e){e.preventDefault();});mobileAttack.addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();if(currentScreen!=='game'||player.hp<=0||campaignSceneActive||[0,1,6,7].indexOf(inventory.selected)<0||inventory.mounted){btnState.attack=false;attackTouchId=null;return;}mobileAttackPointerId=e.pointerId;try{mobileAttack.setPointerCapture(e.pointerId);}catch(err){}btnState.attack=true;});
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(ev){mobileAttack.addEventListener(ev,function(e){if(mobileAttackPointerId===null||!e||e.pointerId===mobileAttackPointerId){btnState.attack=false;mobileAttackPointerId=null;}});});
  document.getElementById('mobileBuild').addEventListener('pointerdown',function(e){e.preventDefault();placeBuildWall();});
  document.getElementById('wallHorizontalBtn').addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();setWallPlacementAngle(0);});
  document.getElementById('wallVerticalBtn').addEventListener('pointerdown',function(e){e.preventDefault();e.stopPropagation();setWallPlacementAngle(Math.PI/2);});
  var emoteMenu=document.getElementById('emoteMenu');
  document.getElementById('mobileEmotes').addEventListener('pointerdown',function(e){e.preventDefault();emoteMenu.style.display=emoteMenu.style.display==='flex'?'none':'flex';});
  emoteMenu.querySelectorAll('[data-emote]').forEach(function(btn){btn.addEventListener('pointerdown',function(e){e.preventDefault();startDance(Number(btn.getAttribute('data-emote')));emoteMenu.style.display='none';});});
  var mobileVehicleAction=document.getElementById('mobileVehicleAction');
  var smokeBtn=document.getElementById('smokeHoldButton');
  smokeBtn.addEventListener('pointerdown',function(e){e.preventDefault();smokeBtn.setPointerCapture&&smokeBtn.setPointerCapture(e.pointerId);startSmokeHold();});
  ['pointerup','pointercancel','lostpointercapture'].forEach(function(ev){smokeBtn.addEventListener(ev,function(){endSmokeHold();});});
  document.getElementById('weaponWheelToggle').addEventListener('click',toggleWeaponWheel);
  document.getElementById('weaponWheelClose').addEventListener('click',function(e){e.stopPropagation();closeWeaponWheel();});
  document.getElementById('weaponWheelOverlay').addEventListener('click',function(e){if(e.target===this)closeWeaponWheel();});
  document.querySelectorAll('.weapon-wheel-item').forEach(function(btn){btn.addEventListener('click',function(e){e.stopPropagation();var n=Number(btn.getAttribute('data-wheel-slot'));if(btn.disabled)return;if(n===8){toggleCampaignMask();closeWeaponWheel();updateWeaponWheelUI();return;}selectInventorySlot(n);closeWeaponWheel();updateWeaponWheelUI();});});
  document.querySelectorAll('#inventoryBar .inv-slot').forEach(function(btn){btn.addEventListener('click',function(e){e.preventDefault();selectInventorySlot(Number(btn.getAttribute('data-slot')));});});
  document.getElementById('miniMapToggle').addEventListener('click',function(){document.getElementById('fullMapOverlay').classList.add('active');paintMap(document.getElementById('fullMapCanvas'),true);});
  document.getElementById('closeFullMap').addEventListener('click',function(){document.getElementById('fullMapOverlay').classList.remove('active');});
  document.getElementById('fullMapOverlay').addEventListener('click',function(e){if(e.target===this)this.classList.remove('active');});
  canvas.addEventListener('touchstart', handleTouchStart, { passive: false });
  canvas.addEventListener('touchmove', handleTouchMove, { passive: false });
  canvas.addEventListener('touchend', handleTouchEnd, { passive: false });
  canvas.addEventListener('touchcancel', handleTouchEnd, { passive: false });
  canvas.addEventListener('mousedown', ensureAudio);
  window.addEventListener('keydown', function(e) {
    if (document.activeElement === chatInput) return;
    if(phoneOverlay&&phoneOverlay.classList.contains('active')){if(e.key==='Escape'){closePhoneMenu();e.preventDefault();return;}if(document.getElementById('phoneSnakeArea').style.display==='block'){var dirs={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};if(dirs[e.key]){setPhoneSnakeDir(dirs[e.key]);e.preventDefault();}}return;}
    if(/^Digit[1-8]$/.test(e.code)){selectInventorySlot(Number(e.code.slice(5))-1);e.preventDefault();}
    if(e.key.toLowerCase()==='f'&&currentScreen==='game'){startFishing();e.preventDefault();}
    if(e.key.toLowerCase()==='e'&&currentScreen==='game'){if(nearestVending()&&campaignActive()){buyVending();e.preventDefault();return;}if(campaignInteract()){e.preventDefault();return;}if(yetiStory.stage===1||yetiStory.stage===3){if(Math.hypot(player.x-yetiHunter.x,player.y-yetiHunter.y)<125){yetiTalk();e.preventDefault();return;}}if(interactCityVenue()){e.preventDefault();return;}var nearbyCivilian=nearestCivilian(105);if(nearbyCivilian){talkToCivilian(nearbyCivilian);e.preventDefault();return;}var market=nearestMarketShop(125);if(market){openFieldShop(market);e.preventDefault();}}
    if(e.key==='Escape')closeFieldShop();
    ensureAudio(); keys[e.key.toLowerCase()] = true;
  });
  window.addEventListener('keyup', function(e) { keys[e.key.toLowerCase()] = false; });

  loadSave();
  ensureHomeSaveUI();
  initCampaignUI();
  yetiStory.stage=Number(save.yetiStoryStage)||0;yetiStory.clues=Array.isArray(save.yetiClues)?save.yetiClues.slice(0,3):[false,false,false];
  ensureYetiStoryUI();updateYetiObjective();
  syncWallBuildControls();
  applyChatVisibility();
  refreshInventoryUI();
  resize();
  buildFixedWorld();
  updateMenuInfo();
  setAuthMode('login');
  if(authToken){restoreSession();}else{showGameLoading(10000,function(){restoreSession();},true);}


