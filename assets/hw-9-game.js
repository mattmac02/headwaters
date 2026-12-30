"use strict";
/* ================================================================
   HEADWATERS R6-R8: chapters, requests, tools, weather.
   R6: four season chapters, each with one gentle problem, plus a
   queue of neighbour requests pinned as carved notes. Progress
   reads sim state honestly: crop bands, doorsteps, mill speed,
   reservoir fill. Stars reward helping, never punish. Free play
   is always one tap away and chapters never lock the toy.
   R7: sluice gate, sandbag wall and wooden aqueduct, unlocked
   with stars, all Blender assets, all acting on the sim through
   flux barriers and honest water transfer, all removable.
   R8: forecast weather. A signpost and ribbon warn ahead; rain,
   storm, drought, melt pulse, mist and rainbow change water
   decisions without ever destroying progress. Floods mean roof
   picnics, not loss. Cozy rules throughout: no fail screens, no
   punishing timers, golden hour warmth, soft sounds.
   ================================================================ */

// ---------- progress (session; stars, unlocks, chapter record) ----------
var progress={stars:0,chapterStars:{},completed:{},requestsDone:0,
  unlocked:{sand:false,gate:false,aqua:false}};
var UNLOCK_AT={sand:2,gate:5,aqua:9};
var TOOL_NAMES={gate:"sluice gate",sand:"sandbag wall",aqua:"wooden aqueduct"};

function happyCount(){return HOUSEHOLDS.filter(function(H){return H.state==="happy";}).length;}
function dryAll(){return HOUSEHOLDS.every(function(H){return H.doorState!=="flood";});}
function millInBand(){return MILL.omega>=0.45&&MILL.omega<=1.9;}
function reservoirInBand(){
  return RESERVOIR.fill>=RESERVOIR.band[0]&&RESERVOIR.fill<=RESERVOIR.band[1];}

// ---------- chapters ----------
var CHAPTERS=[
  {id:"spring",season:"spring",kicker:"chapter one",title:"Spring Melt",
   sub:"meltwater everywhere, keep the burrows dry",
   objective:"Meltwater is coming down in pulses. Keep every doorstep dry, two crops happy, and the reservoir filling.",
   need:18,weather:"melt",
   ok:function(){return dryAll()&&happyCount()>=2&&RESERVOIR.fill>=0.22;},
   hint:"Dig a relief channel so meltwater has somewhere kind to go."},
  {id:"summer",season:"summer",kicker:"chapter two",title:"Summer Drought",
   sub:"one thin spring, split three ways",
   objective:"The spring runs lean and drought deepens. Split the water three ways, two crops happy and the mill still turning.",
   need:15,weather:"drought",
   ok:function(){return dryAll()&&happyCount()>=2&&millInBand();},
   hint:"Dam a pool high and bleed a trickle to each patch in turn."},
  {id:"autumn",season:"autumn",kicker:"chapter three",title:"Autumn Storm",
   sub:"a storm is forecast, prepare the channels",
   objective:"The signpost says storm. Prepare your channels, then keep doorsteps dry and a crop happy while it passes.",
   need:14,weather:"storm",
   ok:function(){return weather.stormSeen&&dryAll()&&happyCount()>=1;},
   hint:"Widen the stream bed and give floodwater a low place to rest."},
  {id:"winter",season:"winter",kicker:"chapter four",title:"Winter Store",
   sub:"low flow, fill the reservoir before the freeze",
   objective:"The spring slows for winter. Fill the reservoir past half while two crops stay content and doorsteps dry.",
   need:12,weather:"mist",
   ok:function(){return dryAll()&&happyCount()>=2&&RESERVOIR.fill>=0.5;},
   hint:"Route every drop downhill to the basin pond."}
];
var chapter={mode:"chapter",index:0,held:0,done:false,startedAt:0};

// ---------- requests ----------
var REQUESTS=[
  {id:"basket",who:"the rabbits ask",focus:0,
   text:"A full basket by dusk, please. Keep our patch happy.",
   thanks:"The rabbits thump happily. Basket full!",
   start:function(){return {h:HOUSEHOLDS[0].harvests,g:HOUSEHOLDS[0].growth};},
   progress:function(r){
     var H=HOUSEHOLDS[0];
     if(H.harvests>r.s.h)return 1;
     return clamp((H.growth-r.s.g)/Math.max(1-r.s.g,0.05),0,1);}},
  {id:"flour",who:"the beavers ask",focus:"mill",
   text:"A flour order at the mill. Keep the wheel turning steady.",
   thanks:"Flour sacks by the door. The beavers beam.",
   start:function(){return {t:0};},
   progress:function(r,dt){if(millInBand())r.s.t+=dt;return clamp(r.s.t/12,0,1);}},
  {id:"trickle",who:"the mice ask",focus:2,
   text:"Just a trickle up here, please. Barely any, mind.",
   thanks:"The mice wave from the wheat. Perfect trickle.",
   start:function(){return {t:0};},
   progress:function(r,dt){
     if(HOUSEHOLDS[2].state==="happy")r.s.t+=dt;return clamp(r.s.t/12,0,1);}},
  {id:"keeper",who:"the reservoir keeper asks",focus:"reservoir",
   text:"Settle the basin pond in its band, if you would.",
   thanks:"The gauge float bobs contentedly in its band.",
   start:function(){return {t:0};},
   progress:function(r,dt){
     if(reservoirInBand())r.s.t+=dt;return clamp(r.s.t/10,0,1);}},
  {id:"soak",who:"the beavers ask",focus:1,
   text:"Our patch wants a deep soak, then a rest.",
   thanks:"Deep soak delivered. The beavers nap in the sun.",
   start:function(){return {t:0};},
   progress:function(r,dt){
     if(HOUSEHOLDS[1].state==="happy")r.s.t+=dt;return clamp(r.s.t/12,0,1);}},
  {id:"drydoor",who:"the rabbits ask",focus:0,
   text:"Rain is coming. Keep our doorstep dry through it.",
   thanks:"Dry paws all round. The rabbits bring tea.",
   start:function(){return {t:0};},
   progress:function(r,dt){
     if(rainFade>0.25&&HOUSEHOLDS[0].doorState!=="flood")r.s.t+=dt;
     return clamp(r.s.t/10,0,1);}}
];
var activeRequests=[],requestCursor=0;

// ---------- weather ----------
var weather={phase:"calm",type:"calm",next:"calm",t:26,stormSeen:false,
  flowFactor:1,windMult:1,fogAdd:0,sunAdd:0,rainbow:0};
var WEATHER_TEXT={
  calm:{forecast:"forecast: calm over the valley",now:"calm spell, birdsong and warm light"},
  rain:{forecast:"forecast: rain coming, mind the banks",now:"gentle rain on the valley"},
  storm:{forecast:"forecast: storm on the ridge, prepare channels",now:"storm passing, gusts bend the grass"},
  drought:{forecast:"forecast: drought deepening, spring will thin",now:"drought, the spring runs thin"},
  melt:{forecast:"forecast: melt pulse coming down",now:"melt pulse, the spring runs strong"},
  mist:{forecast:"forecast: morning mist rolling in",now:"mist over still pools"},
  rainbow:{forecast:"forecast: clearing skies",now:"a rainbow over the valley"}
};
function scheduleWeather(type,forecastSecs,eventSecs){
  weather.phase="forecast";weather.next=type;
  weather.t=forecastSecs;weather.eventSecs=eventSecs||34;
}
function beginWeather(type,secs){
  weather.phase="event";weather.type=type;weather.t=secs||34;
  if(type==="rain"||type==="storm"){
    rainLeft=Math.max(rainLeft,weather.t);
    document.getElementById("rainBtn").classList.add("on");
    if(type==="storm")weather.stormSeen=true;
  }
  if(type==="rainbow")weather.rainbow=1;
}
function endWeather(){
  var was=weather.type;
  weather.phase="calm";weather.type="calm";
  weather.t=30+Math.random()*26;
  if(was==="rain"||was==="storm")beginWeather("rainbow",15);
}
function pickWeather(){
  var season=SEASONS[seasonIndex].id;
  var table={
    spring:["melt","rain","calm","mist","rain"],
    summer:["drought","calm","drought","rain","calm"],
    autumn:["rain","storm","calm","rain","mist"],
    winter:["mist","calm","rain","mist","calm"]
  }[season]||["calm"];
  return table[Math.floor(Math.random()*table.length)];
}

// ---------- HUD ----------
var objKicker=document.getElementById("objKicker"),
    objTitle=document.getElementById("objTitle"),
    objText=document.getElementById("objText"),
    objFill=document.getElementById("objFill"),
    objStars=document.getElementById("objStars"),
    forecastEl=document.getElementById("forecast"),
    chapterRow=document.getElementById("chapterRow"),
    requestsEl=document.getElementById("requests");
var hintEl=document.getElementById("hint");
var gameHintTimer=null;
function gameHint(html,holdMs){
  hintEl.innerHTML=html;
  hintEl.classList.remove("gone");
  clearTimeout(gameHintTimer);
  gameHintTimer=setTimeout(function(){hintEl.classList.add("gone");},holdMs||5200);
}
var chipEls=[];
CHAPTERS.forEach(function(C,i){
  var b=document.createElement("button");
  b.className="ch-chip";b.type="button";
  b.textContent=C.title.split(" ")[0];
  b.title="Play "+C.title;
  b.addEventListener("click",function(){startChapter(i);});
  chapterRow.appendChild(b);chipEls.push(b);
});
var freeChip=document.createElement("button");
freeChip.className="ch-chip";freeChip.type="button";freeChip.textContent="Free play";
freeChip.title="No objective, just the valley";
freeChip.addEventListener("click",function(){startFreePlay();});
chapterRow.appendChild(freeChip);
var nextChip=document.createElement("button");
nextChip.className="ch-chip";nextChip.type="button";nextChip.textContent="Next chapter →";
nextChip.style.display="none";
nextChip.addEventListener("click",function(){
  startChapter((chapter.index+1)%CHAPTERS.length);});
chapterRow.appendChild(nextChip);

function refreshObjective(){
  objStars.textContent="★ "+progress.stars;
  chipEls.forEach(function(b,i){
    b.classList.toggle("on",chapter.mode==="chapter"&&chapter.index===i);
    b.classList.toggle("done",!!progress.completed[CHAPTERS[i].id]);
    var st=progress.chapterStars[CHAPTERS[i].id]||0;
    b.textContent=CHAPTERS[i].title.split(" ")[0]+(st?" "+"★".repeat(st):"");
  });
  freeChip.classList.toggle("on",chapter.mode==="free");
  if(chapter.mode==="free"){
    objKicker.textContent="free play";
    objTitle.textContent="The Valley, Yours";
    objText.textContent="No objective. Dig, dam, and help whoever asks. Pick a chapter any time.";
    objFill.style.width="100%";
    nextChip.style.display="none";
    return;
  }
  var C=CHAPTERS[chapter.index];
  objKicker.textContent=C.kicker+(chapter.done?" · done, lovely work":"");
  objTitle.textContent=C.title;
  objText.textContent=chapter.done
    ?"Chapter complete. Keep playing, replay it, or turn to the next."
    :C.objective;
  objFill.style.width=Math.round(clamp(chapter.held/C.need,0,1)*100)+"%";
  nextChip.style.display=chapter.done?"":"none";
}
function refreshForecast(){
  var key=weather.phase==="forecast"?weather.next:weather.type;
  var text=weather.phase==="forecast"
    ?WEATHER_TEXT[key].forecast:WEATHER_TEXT[key].now;
  if(weather.phase==="forecast")
    text+=" · in about "+Math.max(1,Math.round(weather.t))+"s";
  if(weather.phase!=="event"&&rainFade>0.4)
    text="rain on the valley, banks holding";
  forecastEl.textContent=text;
}

// ---------- stars and unlocks ----------
function gainStars(n,why){
  if(n<=0)return;
  progress.stars+=n;
  Object.keys(UNLOCK_AT).forEach(function(t){
    if(!progress.unlocked[t]&&progress.stars>=UNLOCK_AT[t]){
      progress.unlocked[t]=true;
      var btn=document.querySelector('[data-tool="'+t+'"]');
      if(btn){btn.classList.remove("locked");btn.classList.add("just-unlocked");
        btn.title=btn.title.replace(/, earn \d+ stars/,"");}
      showChapter("a gift from the neighbours","The "+TOOL_NAMES[t],
        "unlocked · find its carved tag along the bottom",5600);
      if(typeof chime==="function"){chime(659);setTimeout(function(){chime(880);},220);}
      gameHint("New tool: <b>"+TOOL_NAMES[t]+"</b> joins the bottom bar. "+
        (t==="gate"?"Click it again to close, open, half.":
         t==="sand"?"It blocks shallow flow and seeps under pressure.":
         "It carries water along its trough, even a little uphill."),7000);
    }
  });
  refreshObjective();
}
window.__hwToolLocked=function(t){
  return UNLOCK_AT[t]!==undefined&&!progress.unlocked[t];
};
window.__hwLockedHint=function(t){
  gameHint("The <b>"+TOOL_NAMES[t]+"</b> is carved but not yet earned. "+
    "Help the neighbours to <b>"+UNLOCK_AT[t]+"★</b> and it is yours. "+
    "You have "+progress.stars+"★.",5600);
};
window.__hwFreeLookHint=function(){
  gameHint("<b>Free look.</b> Drag to look, WASD to wander, Q and E sink and rise, "+
    "Shift hurries, scroll dollies. F or the Free look tag returns to the valley.",7000);
};

// ---------- chapter flow ----------
function startChapter(i,opts){
  opts=opts||{};
  chapter.mode="chapter";chapter.index=i;chapter.held=0;chapter.done=false;
  chapter.startedAt=performance.now();
  weather.stormSeen=false;
  var C=CHAPTERS[i];
  var si=SEASONS.findIndex(function(s){return s.id===C.season;});
  if(si>=0&&si!==seasonIndex)applySeason(si);
  else if(si>=0&&!opts.quiet)applySeason(si);
  // the chapter weather arrives on forecast, so there is time to prepare
  scheduleWeather(C.weather,C.id==="autumn"?24:14,C.id==="autumn"?40:36);
  if(!opts.quiet){
    showChapter(C.kicker,C.title,C.sub,5600);
    gameHint(C.hint,7000);
  }
  refreshObjective();refreshForecast();
}
function startFreePlay(){
  chapter.mode="free";chapter.done=false;
  showChapter("free play","The Valley, Yours","no objective, just water and neighbours",4600);
  refreshObjective();
}
function completeChapter(){
  var C=CHAPTERS[chapter.index];
  chapter.done=true;
  var stars=1+(happyCount()>=3?1:0)+((millInBand()&&dryAll())||HARMONY.active?1:0);
  stars=clamp(stars,1,3);
  var prev=progress.chapterStars[C.id]||0;
  progress.chapterStars[C.id]=Math.max(prev,stars);
  progress.completed[C.id]=true;
  showChapter(C.kicker+" complete",C.title+" "+"★".repeat(stars),
    "the neighbours are content · next chapter whenever you are ready",6800);
  if(typeof chime==="function"){chime(523);setTimeout(function(){chime(659);},200);
    setTimeout(function(){chime(784);},400);}
  HOUSEHOLDS.forEach(function(H){splash(H.patch.x,H.terrace+1.1,H.patch.z,20);});
  gainStars(Math.max(0,stars-prev),"chapter");
  refreshObjective();
}
// turning the season tag in chapter mode turns the chapter with it
seasonTag.addEventListener("click",function(){
  setTimeout(function(){
    if(chapter.mode!=="chapter")return;
    var id=SEASONS[seasonIndex].id;
    var i=CHAPTERS.findIndex(function(C){return C.season===id;});
    if(i>=0&&i!==chapter.index)startChapter(i,{quiet:true});
  },60);
});

// ---------- request queue ----------
function spawnRequest(){
  for(var tries=0;tries<REQUESTS.length;tries++){
    var def=REQUESTS[requestCursor%REQUESTS.length];requestCursor++;
    if(activeRequests.some(function(r){return r.def.id===def.id;}))continue;
    var r={def:def,s:def.start(),frac:0,el:null,fill:null};
    var b=document.createElement("button");
    b.className="req";b.type="button";
    b.innerHTML='<span class="req-who">'+def.who+'</span>'+
      '<span class="req-text">'+def.text+'</span>'+
      '<span class="req-bar"><span class="req-fill"></span></span>';
    b.title="Visit";
    b.addEventListener("click",function(){
      if(def.focus==="mill")camGoal={tx:MILL.x-1.2,tz:MILL.z,ty:MILL.terrace+1.4,dist:25};
      else if(def.focus==="reservoir")camGoal={tx:RESERVOIR.x,tz:RESERVOIR.z-2,ty:0.8,dist:34};
      else{var H=HOUSEHOLDS[def.focus];
        camGoal={tx:(H.burrow.x+H.patch.x)/2,tz:(H.burrow.z+H.patch.z)/2,
                 ty:H.terrace+0.6,dist:26};}
      if(typeof startAudio==="function")startAudio();
    });
    r.el=b;r.fill=b.querySelector(".req-fill");
    requestsEl.appendChild(b);
    activeRequests.push(r);
    return r;
  }
  return null;
}
function completeRequest(r){
  progress.requestsDone++;
  r.el.classList.add("done");
  r.el.querySelector(".req-text").textContent=r.def.thanks;
  r.fill.style.width="100%";
  if(typeof chime==="function")chime(740);
  var at=r.def.focus==="mill"?[MILL.wheelX,MILL.raceBed+1.4,MILL.wheelZ]:
         r.def.focus==="reservoir"?[RESERVOIR.x,RESERVOIR.level+0.5,RESERVOIR.z]:
         [HOUSEHOLDS[r.def.focus].patch.x,HOUSEHOLDS[r.def.focus].terrace+1,
          HOUSEHOLDS[r.def.focus].patch.z];
  splash(at[0],at[1],at[2],24);
  gainStars(1,"request");
  setTimeout(function(){
    r.el.remove();
    activeRequests=activeRequests.filter(function(x){return x!==r;});
    spawnRequest();
  },4200);
}

// ---------- placed tools (R7) ----------
var toolTemplates={},placedTools=[];
["sluice","sandwall","aqueduct","forecast-sign","rainbow"].forEach(function(name){
  loadGLB(name).then(function(root){prepMeshes(root);toolTemplates[name]=root;
    if(name==="forecast-sign")placeForecastSign();
    if(name==="rainbow")placeRainbow();
  }).catch(function(e){console.warn(name,e);});
});
var forecastSign=null,rainbowMesh=null;
function placeForecastSign(){
  forecastSign=toolTemplates["forecast-sign"].clone(true);
  var x=5.6,z=11.8;
  forecastSign.position.set(x,terrainAt(x,z)-0.05,z);
  forecastSign.rotation.y=0.5;
  scene.add(forecastSign);
}
function placeRainbow(){
  rainbowMesh=toolTemplates["rainbow"].clone(true);
  rainbowMesh.position.set(-4,-3,-46);
  rainbowMesh.traverse(function(o){
    if(o.isMesh){o.material=o.material.clone();o.material.transparent=true;
      o.material.opacity=0;o.castShadow=false;o.receiveShadow=false;}
  });
  rainbowMesh.visible=false;
  scene.add(rainbowMesh);
}
function slopeAngle(x,z){
  var gx=terrainAt(x+1,z)-terrainAt(x-1,z);
  var gz=terrainAt(x,z+1)-terrainAt(x,z-1);
  return {gx:gx,gz:gz,mag:Math.hypot(gx,gz)};
}
function recomputeBarriers(){
  fluxScale.fill(1);
  placedTools.forEach(function(P){
    if(P.type==="aqua")return;
    var len=P.type==="gate"?3.3:3.7;
    var factor;
    if(P.type==="gate")factor=P.opening===0?0.02:P.opening===0.5?0.5:1;
    else{ // sandbags: firm in shallow flow, seeping under pressure
      var depth=0;
      for(var s=-1;s<=1;s+=0.5)
        depth=Math.max(depth,depthAt(P.x+Math.cos(P.angle)*s*len/2,
                                     P.z-Math.sin(P.angle)*s*len/2));
      P.seep=depth;
      factor=depth>0.55?0.3:depth>0.35?0.14:0.08; // seepage grows with pressure
    }
    P.factor=factor;
    if(factor>=1)return;
    for(var t=-len/2;t<=len/2;t+=0.22){
      var cx=P.x+Math.cos(P.angle)*t,cz=P.z-Math.sin(P.angle)*t;
      var ci=Math.round((cx+SIZE/2)/CELL),cj=Math.round((cz+SIZE/2)/CELL);
      for(var j=-1;j<=1;j++)for(var i=-1;i<=1;i++){
        var ii=ci+i,jj=cj+j;
        if(ii<1||ii>=N-1||jj<1||jj>=N-1)continue;
        var idx=jj*N+ii;
        fluxScale[idx]=Math.min(fluxScale[idx],factor);
      }
    }
  });
}
function placeTool(type,x,z){
  if(window.__hwToolLocked(type)){window.__hwLockedHint(type);return null;}
  var near=placedTools.find(function(P){
    return P.type===type&&Math.hypot(P.x-x,P.z-z)<2.4;});
  if(near){
    if(near.type==="gate"){
      near.opening=near.opening===0.5?0:near.opening===0?1:0.5;
      recomputeBarriers();
      gameHint("Sluice gate <b>"+
        (near.opening===0?"closed":near.opening===1?"open":"half open")+
        "</b>. Watch the pool answer.",4200);
      splash(near.x,terrainAt(near.x,near.z)+0.8,near.z,10);
      return near;
    }
    removeTool(near);
    gameHint("Lifted the <b>"+TOOL_NAMES[near.type]+"</b> out. The water reclaims its path.",4200);
    return null;
  }
  if(placedTools.length>=24){
    gameHint("The valley is well furnished. Lift a tool out with X first.",4600);
    return null;
  }
  var tplName=type==="gate"?"sluice":type==="sand"?"sandwall":"aqueduct";
  var tpl=toolTemplates[tplName];
  if(!tpl){gameHint("The beavers are still carving that one, a moment.",3600);return null;}
  var mesh=tpl.clone(true);
  prepMeshes(mesh);
  var sl=slopeAngle(x,z);
  var angle;
  if(type==="aqua"){
    // run downhill, unless a household patch is near: then carry toward it
    var target=null,best=10;
    HOUSEHOLDS.forEach(function(H){
      var dd=Math.hypot(H.patch.x-x,H.patch.z-z);
      if(dd<best){best=dd;target=H.patch;}
    });
    if(target)angle=Math.atan2(-(target.z-z),target.x-x);
    else if(sl.mag>0.05)angle=Math.atan2(sl.gz,-sl.gx);
    else angle=cam.yaw+Math.PI/2;
  }else{
    // across the slope, so it actually dams
    angle=sl.mag>0.05?Math.atan2(sl.gz,sl.gx)+Math.PI/2:cam.yaw;
  }
  var y=terrainAt(x,z);
  if(type==="aqua"){
    var y1=terrainAt(x-Math.cos(angle)*3.2,z+Math.sin(angle)*3.2);
    var y2=terrainAt(x+Math.cos(angle)*3.2,z-Math.sin(angle)*3.2);
    y=Math.min(y1,y2)-0.12;
  }else y-=0.06;
  mesh.position.set(x,y,z);
  mesh.rotation.y=angle;
  scene.add(mesh);
  var P={type:type,x:x,z:z,y:y,angle:angle,mesh:mesh,opening:0.5,flow:0,
         panel:null,beads:[],strip:null,seep:0,factor:1};
  mesh.traverse(function(o){
    if(o.name==="GatePanel"||(o.material&&o.material.name==="GateWood"))P.panel=o;
    if(o.material&&o.material.name==="AqueductWater"){
      o.material=o.material.clone();P.strip=o;}
    if(o.material&&o.material.name.indexOf("AquaBead")===0){
      o.material=o.material.clone();
      var k=parseInt(o.material.name.replace("AquaBead",""),10)||0;
      o.userData.baseX=-2.9+k*1.16;   // geometry is baked at this offset
      P.beads.push(o);
    }
  });
  placedTools.push(P);
  recomputeBarriers();
  splash(x,y+0.7,z,12);
  if(typeof chime==="function")chime(type==="gate"?587:type==="sand"?440:698);
  gameHint(type==="gate"
    ?"Sluice gate set <b>half open</b>. Click it to close, open, half. X lifts it out."
    :type==="sand"
    ?"Sandbag wall stacked. Shallow flow stops, deep water seeps through. Click it to lift it."
    :"Aqueduct raised. It carries water from its high end along the trough. Click it to take it down.",6200);
  return P;
}
function removeTool(P){
  scene.remove(P.mesh);
  placedTools=placedTools.filter(function(x){return x!==P;});
  recomputeBarriers();
}
window.__hwPlaceTool=placeTool;
window.__hwRemoveTool=function(x,z){
  var best=null,bd=4;
  placedTools.forEach(function(P){
    var dd=Math.hypot(P.x-x,P.z-z);
    if(dd<bd){bd=dd;best=P;}
  });
  if(best){removeTool(best);
    gameHint("Lifted the <b>"+TOOL_NAMES[best.type]+"</b> out.",3600);}
};
document.getElementById("resetBtn").addEventListener("click",function(){
  placedTools.slice().forEach(removeTool);
  chapter.held=0;chapter.done=false;
  refreshObjective();
});

// aqueduct water transfer: honest volume from intake cells to outlet
// cells, limited by source depth and a fair uphill height.
function stepAqueducts(dt,time){
  placedTools.forEach(function(P){
    if(P.type!=="aqua")return;
    var dirx=Math.cos(P.angle),dirz=-Math.sin(P.angle);
    var ix=P.x-dirx*3.2,iz=P.z-dirz*3.2;
    var ox=P.x+dirx*3.2,oz=P.z+dirz*3.2;
    var srcDepth=depthAt(ix,iz);
    var srcSurf=terrainAt(ix,iz)+srcDepth;
    var outGround=terrainAt(ox,oz);
    var canFlow=srcDepth>0.035&&outGround<srcSurf+1.15;
    var rate=canFlow?Math.min(0.55,srcDepth*1.1):0;   // m3/s
    P.flow+=(rate-P.flow)*Math.min(1,dt*2.5);
    if(rate>0.001){
      var vol=rate*dt;
      // take from intake neighbourhood, give to outlet neighbourhood
      var cells=[];
      for(var j=-1;j<=1;j++)for(var i=-1;i<=1;i++)
        cells.push([i,j]);
      var take=vol/(AREA*9);
      cells.forEach(function(c){
        var idx=idxAt(ix+c[0]*CELL,iz+c[1]*CELL);
        d[idx]=Math.max(0,d[idx]-take);
        var odx=idxAt(ox+c[0]*CELL,oz+c[1]*CELL);
        d[odx]+=take;
        wet[odx]=Math.min(1,wet[odx]+dt*0.8);
      });
      if(Math.random()<dt*7)
        spawnSpray(ox,outGround+depthAt(ox,oz)+0.25,oz,
          dirx*0.7,0.5,dirz*0.7,0.45);
    }
    // visible flow: beads travel the trough, strip brightens with rate
    P.beads.forEach(function(bead,k){
      bead.visible=P.flow>0.015;
      if(bead.visible){
        var lx=((time*(0.9+P.flow*3.2)+k*1.16)%6.9)-3.45;
        bead.position.x=lx-(bead.userData.baseX||0);
      }
    });
    if(P.strip){
      P.strip.visible=P.flow>0.008;
      if(P.strip.material.emissiveIntensity!==undefined)
        P.strip.material.emissiveIntensity=0.15+P.flow*1.4;
    }
  });
}

// ---------- weather effects on the sim and sky ----------
var windAudio=null;
function stepWeather(dt){
  weather.t-=dt;
  if(weather.phase==="forecast"&&weather.t<=0)
    beginWeather(weather.next,weather.eventSecs);
  else if(weather.phase==="event"&&weather.t<=0)endWeather();
  else if(weather.phase==="calm"&&weather.t<=0)
    scheduleWeather(pickWeather(),22,34);
  // targets ease in and out, cozy never jarring
  var type=weather.phase==="event"?weather.type:"calm";
  var flowT=type==="drought"?0.38:type==="melt"?1.75:1;
  var windT=type==="storm"?2.3:type==="rain"?1.35:type==="mist"?0.6:1;
  var fogT=type==="mist"?0.0075:type==="storm"?0.004:type==="rain"?0.002:0;
  var sunT=type==="storm"?-0.55:type==="rain"?-0.3:type==="mist"?-0.25:
           type==="rainbow"?0.15:0;
  var k=Math.min(1,dt*0.35);
  weather.flowFactor+=(flowT-weather.flowFactor)*k;
  weather.windMult+=(windT-weather.windMult)*k;
  weather.fogAdd+=(fogT-weather.fogAdd)*k;
  weather.sunAdd+=(sunT-weather.sunAdd)*k;
  var S=SEASONS[seasonIndex];
  if(window.__wind)window.__wind.strength=S.wind*weather.windMult;
  window.__fogBase=S.fogBase+weather.fogAdd;
  window.__sunBase=S.sunBase+weather.sunAdd;
  window.__mistBoost=type==="mist"?2.4:0;
  // spring flow follows the slider, scaled by drought or melt
  var baseQ=Math.pow(flowSlider.value/100,1.35)*1.9;
  springQ=baseQ*weather.flowFactor;
  // rainbow fades in after rain, out as the calm settles
  var rbT=type==="rainbow"?1:0;
  weather.rainbow+=(rbT-weather.rainbow)*Math.min(1,dt*0.5);
  if(rainbowMesh){
    rainbowMesh.visible=weather.rainbow>0.02;
    rainbowMesh.traverse(function(o){
      if(o.isMesh)o.material.opacity=0.42*weather.rainbow;});
  }
  // synthesized wind bed under storms, labelled in the credits
  if(typeof audio!=="undefined"&&audio&&soundOn){
    if(!windAudio){
      var ctx=audio.ctx,len=ctx.sampleRate*2;
      var buf=ctx.createBuffer(1,len,ctx.sampleRate);
      var data=buf.getChannelData(0),last=0;
      for(var i=0;i<len;i++){last=last*0.96+(Math.random()*2-1)*0.04;data[i]=last*8;}
      var src=ctx.createBufferSource();src.buffer=buf;src.loop=true;
      var f=ctx.createBiquadFilter();f.type="bandpass";f.frequency.value=480;f.Q.value=0.5;
      var g=ctx.createGain();g.gain.value=0;
      src.connect(f);f.connect(g);g.connect(audio.master);src.start();
      windAudio={gain:g,filter:f};
    }
    var gust=window.__gust?window.__gust(camera.position.x,camera.position.z,
      performance.now()/1000):1;
    windAudio.gain.gain.setTargetAtTime(
      clamp((weather.windMult-1)*0.05,0,0.09)*(0.6+gust*0.5),
      audio.ctx.currentTime,0.4);
    windAudio.filter.frequency.setTargetAtTime(
      380+weather.windMult*220,audio.ctx.currentTime,0.5);
  }
}

// ---------- onboarding: dig, dam, flow, woven into chapter one ----------
var onboard={stage:0};
function stepOnboarding(){
  if(chapter.index!==0||chapter.mode!=="chapter")return;
  if(onboard.stage===0&&tool==="dig"&&sculpting){onboard.stage=1;
    setTimeout(function(){gameHint(
      "Lovely. Now <b>Raise</b> a little earth to dam and guide it. <span class='key'>3</span>",6200);},2600);}
  else if(onboard.stage===1&&tool==="raise"&&sculpting){onboard.stage=2;
    setTimeout(function(){gameHint(
      "The <b>Spring flow</b> slider is your sluice. Gentle wins chapters.",6200);},2600);}
  else if(onboard.stage===2&&Math.abs(flowSlider.value-56)>18){onboard.stage=3;
    setTimeout(function(){gameHint(
      "The neighbours pin requests under the chapter sign. Stars unlock new tools.",6200);},1200);}
}

// ---------- main game loop ----------
var gameClock=performance.now(),gameAcc=0,barrierTimer=0;
function gameLoop(now){
  requestAnimationFrame(gameLoop);
  var dt=Math.max(0,Math.min((now-gameClock)/1000,0.05));gameClock=now;
  var time=now/1000;
  stepWeather(dt);
  stepAqueducts(dt,time);
  // gate panels rise with their opening
  placedTools.forEach(function(P){
    if(P.type==="gate"&&P.panel){
      var targetY=P.opening*0.95;
      P.panel.position.y+=(targetY-P.panel.position.y)*Math.min(1,dt*2.2);
    }
  });
  barrierTimer+=dt;
  if(barrierTimer>0.8){barrierTimer=0;recomputeBarriers();}
  stepOnboarding();
  gameAcc+=dt;
  if(gameAcc>0.3){
    var step=gameAcc;gameAcc=0;
    // chapter progress: held while conditions hold, eases back gently
    if(chapter.mode==="chapter"&&!chapter.done){
      var C=CHAPTERS[chapter.index];
      if(C.ok())chapter.held+=step;
      else chapter.held=Math.max(0,chapter.held-step*0.25);
      if(chapter.held>=C.need)completeChapter();
    }
    activeRequests.slice().forEach(function(r){
      r.frac=r.def.progress(r,step);
      r.fill.style.width=Math.round(clamp(r.frac,0,1)*100)+"%";
      if(r.frac>=1&&!r.el.classList.contains("done"))completeRequest(r);
    });
    refreshObjective();refreshForecast();
  }
}
requestAnimationFrame(gameLoop);

// ---------- opening state: chapter one, spring ----------
spawnRequest();spawnRequest();
startChapter(0,{quiet:true});
showChapter("chapter one","Spring Melt",
  "meltwater everywhere, keep the burrows dry",6200);
gameHint("Drag to <b>dig</b> a channel and watch the meltwater find it. "+
  "Requests from the neighbours earn stars and new tools.",8000);
refreshObjective();refreshForecast();
// after the introduction the chapter card tucks itself small so the
// valley stays clear; hovering or tapping it opens it again
var objTag=document.querySelector(".obj-tag");
setTimeout(function(){objTag.classList.add("compact");},26000);
objTag.addEventListener("mouseenter",function(){objTag.classList.remove("compact");});
objTag.addEventListener("mouseleave",function(){objTag.classList.add("compact");});
objTag.addEventListener("click",function(){objTag.classList.remove("compact");});

document.getElementById("resetBtn").addEventListener("click",function(){
  setTimeout(function(){refreshObjective();refreshForecast();},350);
});

// verification handle
window.__game={
  progress:progress,chapter:chapter,weather:weather,
  placedTools:placedTools,
  state:function(){
    return {build:window.HW_BUILD,mode:chapter.mode,
      chapter:CHAPTERS[chapter.index].id,held:+chapter.held.toFixed(1),
      need:CHAPTERS[chapter.index].need,done:chapter.done,
      stars:progress.stars,completed:progress.completed,
      chapterStars:progress.chapterStars,requestsDone:progress.requestsDone,
      unlocked:progress.unlocked,
      requests:activeRequests.map(function(r){
        return {id:r.def.id,frac:+clamp(r.frac,0,1).toFixed(3)};}),
      weather:{phase:weather.phase,type:weather.type,next:weather.next,
        t:+weather.t.toFixed(1),flowFactor:+weather.flowFactor.toFixed(2),
        windMult:+weather.windMult.toFixed(2),rainbow:+weather.rainbow.toFixed(2),
        stormSeen:weather.stormSeen},
      templates:Object.keys(toolTemplates),
      tools:placedTools.map(function(P){
        return {type:P.type,x:+P.x.toFixed(1),z:+P.z.toFixed(1),
          opening:P.opening,factor:+P.factor.toFixed(2),
          flow:+P.flow.toFixed(3),seep:+P.seep.toFixed(3)};})};
  },
  startChapter:startChapter,startFreePlay:startFreePlay,
  placeTool:placeTool,removeTool:window.__hwRemoveTool,
  scheduleWeather:scheduleWeather,beginWeather:beginWeather,
  grantStars:function(n){gainStars(n,"test");return progress.stars;},
  tick:function(dt){
    // advance game logic deterministically for verification
    stepWeather(dt);stepAqueducts(dt,performance.now()/1000);
    if(chapter.mode==="chapter"&&!chapter.done){
      var C=CHAPTERS[chapter.index];
      if(C.ok())chapter.held+=dt;
      if(chapter.held>=C.need)completeChapter();
    }
    activeRequests.slice().forEach(function(r){
      r.frac=r.def.progress(r,dt);
      if(r.frac>=1&&!r.el.classList.contains("done"))completeRequest(r);
    });
    refreshObjective();refreshForecast();
    return this.state();
  }
};
