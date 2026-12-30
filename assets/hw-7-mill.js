"use strict";
/* ================================================================
   HEADWATERS R4: mill, reservoir, goals.
   A watermill on the east bank below the beavers. The wheel reads
   real sim velocity and depth in its race: starved stream creaks,
   good flow turns steady, flood spins fast with spray. The basin
   pond is the reservoir, gauged by real sim volume in the basin
   and a carved staff gauge at its edge. Valley harmony is the
   gentle win: crops in band, mill turning happy, reservoir
   settled, doorsteps dry, held together for a few seconds.
   No fail state; keep playing after. Assets Blender-generated.
   ================================================================ */

var MILL={x:10.6,z:5.0,wheelX:7.7,wheelZ:5.0,terrace:0,raceBed:0,
  omega:0,angle:0,speed:0,depth:0,flux:0,state:"still",loaded:false};
var RESERVOIR={x:3,z:19,rx:13,rz:9.5,vol:0,capacity:1,fill:0,level:0,
  band:[0.32,0.72],state:"settling"};
var HARMONY={crops:false,mill:false,reservoir:false,dry:false,
  held:0,active:false,count:0,need:6};

// ---------- carve mill terrace and race into pristine terrain ----------
(function carveMill(){
  MILL.terrace=Math.round(terrainAt(MILL.x,MILL.z)*4)/4;
  MILL.raceBed=MILL.terrace-1.18;
  var spots=[{x:MILL.x,z:MILL.z,rx:4.7,rz:4.3,target:MILL.terrace}];
  spots.forEach(function(s){
    var reach=Math.max(s.rx,s.rz)+2.6;
    var ci=Math.round((s.x+SIZE/2)/CELL),cj=Math.round((s.z+SIZE/2)/CELL);
    var cells=Math.ceil(reach/CELL);
    for(var j=-cells;j<=cells;j++)for(var i=-cells;i<=cells;i++){
      var ii=ci+i,jj=cj+j;
      if(ii<1||ii>=N-1||jj<1||jj>=N-1)continue;
      var x=-SIZE/2+ii*CELL,z=-SIZE/2+jj*CELL;
      var e=Math.hypot((x-s.x)/s.rx,(z-s.z)/s.rz);
      var w=smooth(1.5,0.8,e);
      if(w<=0)continue;
      var idx=jj*N+ii;
      h[idx]=lerp(h[idx],s.target+0.1*Math.max(0,e-0.8),w*0.94);
      h0[idx]=h[idx];
    }
  });
  // the race: a defined channel past the wheel, merging with the
  // gully upstream and downstream so the stream finds the paddles
  for(var j=1;j<N-1;j++)for(var i=1;i<N-1;i++){
    var x=-SIZE/2+i*CELL,z=-SIZE/2+j*CELL;
    if(z<-3||z>13)continue;
    var raceX=lerp(gullyX(z),MILL.wheelX,smooth(-3,1.5,z)*(1-smooth(9,13,z)));
    var dx=Math.abs(x-raceX);
    var w=smooth(2.3,0.9,dx)*smooth(-3.5,-1,z)*(1-smooth(11,13.5,z));
    if(w<=0)continue;
    var idx=j*N+i;
    var bed=lerp(terrainAt(x,z),MILL.raceBed+0.16*Math.abs(x-raceX),w*0.9);
    if(bed<h[idx]){h[idx]=bed;h0[idx]=bed;}
  }
  prefill();
  for(var s2=0;s2<50;s2++)simStep(1/120);
  terrainDirty=true;
  refreshTerrainMesh(true);
  if(typeof refreshGrass==="function")refreshGrass();
  // reservoir capacity: volume if the basin filled to level 1.0
  var cap=0;
  for(var j2=0;j2<N;j2++)for(var i2=0;i2<N;i2++){
    var x2=-SIZE/2+i2*CELL,z2=-SIZE/2+j2*CELL;
    if(Math.hypot((x2-RESERVOIR.x)/RESERVOIR.rx,(z2-RESERVOIR.z)/RESERVOIR.rz)>1)continue;
    cap+=Math.max(0,1.0-h0[j2*N+i2])*AREA;
  }
  RESERVOIR.capacity=Math.max(cap,1);
})();

// ---------- mill buildings: Blender GLBs ----------
var millGroup=new THREE.Group();scene.add(millGroup);
var wheelMesh=null,floatMesh=null,millWindowMat=null,millSmoke=[];
var millLoader=new THREE.GLTFLoader();
function loadMillGLB(name,fn){
  millLoader.load(hwAsset("assets/models/"+name+".glb"),
    function(g){fixVertexColors(g.scene);prepMeshes(g.scene);fn(g.scene);},
    undefined,function(e){console.warn(name,e);});
}
loadMillGLB("mill",function(root){
  root.traverse(function(o){
    if(o.isMesh&&o.material&&o.material.name==="WindowGlow"){
      o.material=o.material.clone();millWindowMat=o.material;
    }
  });
  root.position.set(MILL.x,MILL.terrace-0.06,MILL.z);
  root.rotation.y=-0.06;
  millGroup.add(root);
  MILL.loaded=true;
});
loadMillGLB("wheel",function(root){
  wheelMesh=root;
  root.position.set(MILL.wheelX,MILL.raceBed+1.78,MILL.wheelZ);
  millGroup.add(root);
});
loadMillGLB("flume",function(root){
  root.position.set(MILL.wheelX-1.05,MILL.raceBed+0.32,MILL.wheelZ-0.4);
  root.rotation.y=0.03;
  millGroup.add(root);
});
loadMillGLB("sack",function(root){
  var spots=[[8.55,8.15,0.4,1.05],[9.25,8.45,1.2,0.92],[8.8,7.55,2.1,0.8]];
  spots.forEach(function(s,i){
    var m=i===0?root:root.clone(true);
    m.position.set(s[0],MILL.terrace-0.02,s[1]);
    m.rotation.y=s[2];m.scale.setScalar(s[3]);
    millGroup.add(m);
  });
});
loadMillGLB("barrel",function(root){
  var spots=[[12.95,7.9,0.3],[13.7,7.35,1.1],[13.35,8.6,2.0]];
  spots.forEach(function(s,i){
    var m=i===0?root:root.clone(true);
    m.position.set(s[0],MILL.terrace-0.02,s[1]);
    m.rotation.y=s[2];
    millGroup.add(m);
  });
});
loadMillGLB("gauge",function(root){
  root.position.set(4.2,-0.72,14.6);
  root.rotation.y=0.32;
  millGroup.add(root);
});
loadMillGLB("gauge-float",function(root){
  floatMesh=root;
  root.position.set(5.1,0.45,15.4);
  millGroup.add(root);
});
// mill chimney smoke, drifting with the shared wind
(function(){
  var tex=softDot("rgba(245,240,232,0.5)","rgba(245,240,232,0)");
  for(var k=0;k<6;k++){
    var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,
      opacity:0.15,depthWrite:false}));
    sp.renderOrder=6;
    millSmoke.push({sp:sp,phase:k/6});
    millGroup.add(sp);
  }
})();

// ---------- carved HUD tags ----------
var vtWrap=document.getElementById("valleyTags");
function makeTag(name,who,dot,title){
  var b=document.createElement("button");
  b.className="vt wood";b.type="button";b.title=title;
  b.innerHTML='<span class="vt-top"><span class="vt-dot" style="background:'+dot+'"></span>'+
    '<span class="vt-name">'+name+'</span><span class="vt-who">'+who+'</span></span>'+
    '<span class="vt-state">waking up</span>';
  vtWrap.appendChild(b);
  return b;
}
function addBar(tag,band){
  var bar=document.createElement("span");bar.className="vt-bar";
  bar.innerHTML='<span class="vt-band" style="left:'+(band[0]*100)+'%;width:'+((band[1]-band[0])*100)+'%"></span>'+
    '<span class="vt-fill" style="width:0%"></span>';
  tag.appendChild(bar);
  return bar.querySelector(".vt-fill");
}
var millTag=makeTag("The Mill","the beavers built it","#b07a3f","Visit the mill");
var millFill=addBar(millTag,[0.45/2.6,1.9/2.6]);
var resTag=makeTag("Reservoir","the basin pond","#2e8f83","Visit the reservoir");
var resFill=addBar(resTag,RESERVOIR.band);
var harmonyTag=makeTag("Harmony","the valley goal","#e8a33d","See the whole valley");
var goalEls={};
[["crops","crops fed"],["mill","mill steady"],
 ["reservoir","reservoir calm"],["dry","doorsteps dry"]].forEach(function(g){
  var row=document.createElement("span");row.className="goal";
  row.innerHTML="<i></i>"+g[1];
  harmonyTag.appendChild(row);
  goalEls[g[0]]=row;
});
millTag.addEventListener("click",function(){
  camGoal={tx:MILL.x-1.2,tz:MILL.z,ty:MILL.terrace+1.4,dist:25};
  if(typeof startAudio==="function")startAudio();
});
resTag.addEventListener("click",function(){
  camGoal={tx:RESERVOIR.x,tz:RESERVOIR.z-2,ty:0.8,dist:34};
  if(typeof startAudio==="function")startAudio();
});
harmonyTag.addEventListener("click",function(){
  camGoal={tx:0,tz:1,ty:2.2,dist:66};
  if(typeof startAudio==="function")startAudio();
});

// chapter sign reuse for celebrations and seasons
var chapterTimer=null;
function showChapter(kicker,title,sub,holdMs){
  var ch=document.getElementById("chapter");
  if(!ch)return;
  ch.querySelector(".ch-kicker").textContent=kicker;
  ch.querySelector("h2").textContent=title;
  ch.querySelector(".ch-sub").textContent=sub;
  ch.classList.remove("settled");
  clearTimeout(chapterTimer);
  chapterTimer=setTimeout(function(){ch.classList.add("settled");},holdMs||5200);
}

// ---------- sampling the sim ----------
function sampleWheel(){
  var spSum=0,depSum=0,wSum=0;
  for(var z=MILL.wheelZ-2.6;z<=MILL.wheelZ+2.6;z+=0.5){
    for(var x=MILL.wheelX-0.9;x<=MILL.wheelX+0.9;x+=0.45){
      var idx=idxAt(x,z),dep=d[idx];
      if(dep<0.015)continue;
      var w=dep;
      spSum+=(velZ[idx]+Math.abs(velX[idx])*0.3)*w;
      depSum+=dep*w;wSum+=w;
    }
  }
  MILL.speed=wSum>0?spSum/wSum:0;
  MILL.depth=Math.min(wSum>0?depSum/wSum:0,0.9);
  // discharge through the race cross-section at the paddles: the
  // torque an undershot wheel actually feels, velocity times depth
  var flux=0,rows=0;
  for(var z2=MILL.wheelZ-1.8;z2<=MILL.wheelZ+1.8;z2+=0.6){
    var rowFlux=0;
    for(var x2=MILL.wheelX-1.3;x2<=MILL.wheelX+1.3;x2+=CELL){
      var idx2=idxAt(x2,z2);
      rowFlux+=Math.max(velZ[idx2],0)*d[idx2]*CELL;
    }
    flux+=rowFlux;rows++;
  }
  MILL.flux=rows?flux/rows:0;
}
function sampleReservoir(){
  var vol=0,surfSum=0,wetCells=0;
  var ci=Math.round((RESERVOIR.x+SIZE/2)/CELL),cj=Math.round((RESERVOIR.z+SIZE/2)/CELL);
  var cells=Math.ceil(RESERVOIR.rx/CELL);
  for(var j=-cells;j<=cells;j++)for(var i=-cells;i<=cells;i++){
    var ii=ci+i,jj=cj+j;
    if(ii<0||ii>=N||jj<0||jj>=N)continue;
    var x=-SIZE/2+ii*CELL,z=-SIZE/2+jj*CELL;
    if(Math.hypot((x-RESERVOIR.x)/RESERVOIR.rx,(z-RESERVOIR.z)/RESERVOIR.rz)>1)continue;
    var idx=jj*N+ii;
    vol+=d[idx]*AREA;
    if(d[idx]>0.03){wetCells++;surfSum+=h[idx]+d[idx];}
  }
  RESERVOIR.vol=vol;
  RESERVOIR.fill=clamp(vol/RESERVOIR.capacity,0,1.15);
  RESERVOIR.level=wetCells?surfSum/wetCells:0;
  RESERVOIR.state=RESERVOIR.fill>0.85?"brimming, mind the banks":
    RESERVOIR.fill>=RESERVOIR.band[0]&&RESERVOIR.fill<=RESERVOIR.band[1]?"settled in its band":
    RESERVOIR.fill<RESERVOIR.band[0]?"thirsty, send it more":"full and restless";
}

// ---------- mill sound: locked to the wheel, spatialised ----------
// Paddle splashes fire on actual paddle passes (12 paddles, phase from
// MILL.angle), so rhythm can never drift from the visible wheel.
// Splash volume and brightness follow sim discharge and race depth;
// creak pitch and rate follow angular velocity and load; a starved
// wheel drips and trickles; a racing wheel churns and hisses; a
// stopped wheel is silent. The whole chain sits behind a gain and
// stereo panner driven by camera distance and bearing to the mill.
// All wheel sound is synthesis, labelled as such in the credits;
// stream, rain and birds are the CC0 recordings.
var PADDLES=12;
var wheelAudio=null;
var wheelEvents={splash:0,creak:0,drip:0,times:[],splashHz:0};
function ensureWheelAudio(){
  if(wheelAudio||typeof audio==="undefined"||!audio)return wheelAudio;
  var ctx=audio.ctx;
  var gain=ctx.createGain();gain.gain.value=0;
  var pan=ctx.createStereoPanner?ctx.createStereoPanner():null;
  if(pan){gain.connect(pan);pan.connect(audio.master);}
  else gain.connect(audio.master);
  // shared noise buffer for splashes, churn and hiss
  var len=ctx.sampleRate*1.5,buf=ctx.createBuffer(1,len,ctx.sampleRate);
  var data=buf.getChannelData(0);
  for(var i=0;i<len;i++)data[i]=Math.random()*2-1;
  function noiseLoop(type,freq,q){
    var src=ctx.createBufferSource();src.buffer=buf;src.loop=true;
    var f=ctx.createBiquadFilter();f.type=type;f.frequency.value=freq;f.Q.value=q;
    var g=ctx.createGain();g.gain.value=0;
    src.connect(f);f.connect(g);g.connect(gain);src.start();
    return {src:src,filter:f,gain:g};
  }
  wheelAudio={gain:gain,pan:pan,noise:buf,
    churn:noiseLoop("lowpass",420,0.6),      // fuller churn at rush
    hiss:noiseLoop("highpass",3200,0.7),     // spray hiss
    trickle:noiseLoop("bandpass",1900,2.2)}; // starved dripping bed
  return wheelAudio;
}
function wheelSpatial(){
  // distance attenuation and stereo bearing from the live camera
  var dx=MILL.wheelX-camera.position.x,dz=MILL.wheelZ-camera.position.z;
  var dist=Math.hypot(dx,dz);
  var att=clamp(9/(9+dist),0.06,1);
  // camera right vector from its matrix
  var right=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
  var toMill=new THREE.Vector3(dx,0,dz).normalize();
  var pan=clamp(right.dot(toMill),-1,1)*clamp(1-dist/70,0.25,1);
  return {dist:dist,att:att,pan:pan};
}
function paddleSplash(strength,brightness){
  var wa=ensureWheelAudio();if(!wa||!soundOn)return;
  var ctx=audio.ctx,t=ctx.currentTime;
  var src=ctx.createBufferSource();src.buffer=wa.noise;
  src.playbackRate.value=0.85+Math.random()*0.3;
  var f=ctx.createBiquadFilter();f.type="bandpass";
  f.frequency.value=650+brightness*1500+Math.random()*220;f.Q.value=0.9;
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0008,t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.001,0.20*strength),t+0.018);
  g.gain.exponentialRampToValueAtTime(0.0008,t+0.16+strength*0.12);
  src.connect(f);f.connect(g);g.connect(wa.gain);
  src.start(t,Math.random()*1.1);src.stop(t+0.32);
  wheelEvents.splash++;
  var now=performance.now();
  wheelEvents.times.push(now);
  if(wheelEvents.times.length>8)wheelEvents.times.shift();
  var n=wheelEvents.times.length;
  if(n>1)wheelEvents.splashHz=(n-1)*1000/
    Math.max(wheelEvents.times[n-1]-wheelEvents.times[0],1);
}
function wheelCreak(load,omega){
  var wa=ensureWheelAudio();if(!wa||!soundOn)return;
  var ctx=audio.ctx,t=ctx.currentTime;
  var o=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();
  o.type="sawtooth";
  // groan pitch rises with load and speed, falls as the paddle unloads
  var base=64+load*70+omega*16+Math.random()*10;
  o.frequency.setValueAtTime(base,t);
  o.frequency.exponentialRampToValueAtTime(Math.max(42,base*0.62),t+0.18);
  f.type="lowpass";f.frequency.value=340+load*420;f.Q.value=7;
  g.gain.setValueAtTime(0.0008,t);
  g.gain.exponentialRampToValueAtTime(0.012+0.03*load,t+0.035);
  g.gain.exponentialRampToValueAtTime(0.0008,t+0.22);
  o.connect(f);f.connect(g);g.connect(wa.gain);
  o.start(t);o.stop(t+0.24);
  wheelEvents.creak++;
}
function wheelDrip(){
  var wa=ensureWheelAudio();if(!wa||!soundOn)return;
  var ctx=audio.ctx,t=ctx.currentTime;
  var o=ctx.createOscillator(),g=ctx.createGain();
  o.type="sine";
  o.frequency.setValueAtTime(1150+Math.random()*500,t);
  o.frequency.exponentialRampToValueAtTime(520,t+0.09);
  g.gain.setValueAtTime(0.0008,t);
  g.gain.exponentialRampToValueAtTime(0.028,t+0.012);
  g.gain.exponentialRampToValueAtTime(0.0008,t+0.13);
  o.connect(g);g.connect(wa.gain);
  o.start(t);o.stop(t+0.15);
  wheelEvents.drip++;
}
var creakPhase=0,dripTimer=0;
function updateWheelAudio(dt){
  var wa=ensureWheelAudio();if(!wa)return;
  var ctx=audio.ctx,t=ctx.currentTime;
  var sp=wheelSpatial();
  var load=clamp(MILL.flux*2.4,0,1);              // discharge load
  var depthK=clamp(MILL.depth/0.35,0,1);
  var moving=clamp(MILL.omega/0.5,0,1);
  wa.gain.gain.setTargetAtTime(soundOn?sp.att:0,t,0.12);
  if(wa.pan)wa.pan.pan.setTargetAtTime(sp.pan,t,0.12);
  // continuous beds follow discharge, depth and speed, never a fixed loop
  wa.churn.gain.gain.setTargetAtTime(0.16*load*depthK*moving,t,0.25);
  wa.churn.filter.frequency.setTargetAtTime(300+load*700,t,0.3);
  wa.hiss.gain.gain.setTargetAtTime(
    0.09*clamp((MILL.omega-1.15)/1.6,0,1)*depthK,t,0.2);
  var starved=MILL.omega<0.45&&MILL.depth>0.015;
  wa.trickle.gain.gain.setTargetAtTime(starved?0.035*depthK:0,t,0.4);
  // drips off the paddles while starved, rate tied to slow rotation
  if(starved&&soundOn){
    dripTimer-=dt*(0.6+MILL.omega*3);
    if(dripTimer<=0){dripTimer=0.7+Math.random()*0.9;wheelDrip();}
  }
  wheelAudio._state={dist:+sp.dist.toFixed(1),att:+sp.att.toFixed(3),
    pan:+sp.pan.toFixed(3),load:+load.toFixed(3),
    paddleHz:+(MILL.omega/(Math.PI*2)*PADDLES).toFixed(2),
    splashHz:+wheelEvents.splashHz.toFixed(2),
    churn:+(0.16*load*depthK*moving).toFixed(3),
    hiss:+(0.09*clamp((MILL.omega-1.15)/1.6,0,1)*depthK).toFixed(3),
    events:{splash:wheelEvents.splash,creak:wheelEvents.creak,drip:wheelEvents.drip}};
}

// ---------- harmony ----------
function celebrate(){
  HARMONY.active=true;HARMONY.count++;
  showChapter("the valley, in balance","Valley Harmony",
    "crops fed, mill turning, reservoir settled, doorsteps dry",6000);
  if(typeof chime==="function"){chime(523);setTimeout(function(){chime(659);},240);
    setTimeout(function(){chime(784);},480);}
  HOUSEHOLDS.forEach(function(H){splash(H.patch.x,H.terrace+1.1,H.patch.z,26);});
  splash(MILL.wheelX,MILL.raceBed+1.2,MILL.wheelZ,30);
  splash(RESERVOIR.x,RESERVOIR.level+0.4,RESERVOIR.z,30);
  harmonyTag.classList.add("glow");
  if(window.__onHarmony)window.__onHarmony();
}
function updateHarmony(dt){
  HARMONY.crops=HOUSEHOLDS.every(function(H){return H.state==="happy";});
  HARMONY.mill=MILL.omega>=0.45&&MILL.omega<=1.9;
  HARMONY.reservoir=RESERVOIR.fill>=RESERVOIR.band[0]&&RESERVOIR.fill<=RESERVOIR.band[1];
  HARMONY.dry=HOUSEHOLDS.every(function(H){return H.doorState!=="flood";});
  var all=HARMONY.crops&&HARMONY.mill&&HARMONY.reservoir&&HARMONY.dry;
  if(all){
    HARMONY.held+=dt;
    if(HARMONY.held>=HARMONY.need&&!HARMONY.active)celebrate();
  }else{
    HARMONY.held=Math.max(0,HARMONY.held-dt*2);
    if(HARMONY.held===0&&HARMONY.active){
      HARMONY.active=false;
      harmonyTag.classList.remove("glow");
    }
  }
}

// ---------- HUD refresh ----------
function refreshValleyHUD(){
  var mState,mCls="";
  if(MILL.omega<0.12){mState="barely creaking, send it water";}
  else if(MILL.omega<0.45){mState="turning slow and hopeful";}
  else if(MILL.omega<=1.9){mState="turning steady, flour by dusk";mCls="good";}
  else{mState="racing, the paddles slap spray";mCls="warn";}
  MILL.state=mState;
  millTag.querySelector(".vt-state").textContent=mState;
  millTag.querySelector(".vt-state").className="vt-state "+mCls;
  millFill.style.width=Math.round(clamp(MILL.omega/2.6,0,1)*100)+"%";
  var rCls=RESERVOIR.state.indexOf("settled")===0?"good":
           RESERVOIR.fill>0.85?"warn":"";
  resTag.querySelector(".vt-state").textContent=
    RESERVOIR.state+" · "+Math.round(RESERVOIR.vol)+" m³";
  resTag.querySelector(".vt-state").className="vt-state "+rCls;
  resFill.style.width=Math.round(clamp(RESERVOIR.fill,0,1)*100)+"%";
  ["crops","mill","reservoir","dry"].forEach(function(k){
    goalEls[k].classList.toggle("lit",!!HARMONY[k]);
  });
  var hState,hCls="";
  if(HARMONY.active){hState="held in balance, keep playing";hCls="good";}
  else if(HARMONY.held>0.2){hState="nearly there, hold it together";}
  else hState="light all four, hold a moment";
  harmonyTag.querySelector(".vt-state").textContent=hState;
  harmonyTag.querySelector(".vt-state").className="vt-state "+hCls;
}

function stepWheel(dt){
  // wheel physics: flow drives, inertia smooths, flood races
  var bite=clamp(MILL.depth/0.2,0,1);
  var target=clamp(MILL.flux*7.0,0,3.4)*bite;
  if(MILL.depth>0.03&&target<0.1)target=0.1; // a wet wheel always creeps
  MILL.omega+=(target-MILL.omega)*(1-Math.exp(-dt*0.9));
  MILL.angle+=MILL.omega*dt;
  if(wheelMesh)wheelMesh.rotation.x=MILL.angle;
}

// ---------- main mill loop (own rAF, like households) ----------
var millClock=performance.now(),millAcc=0,millHud=0;
function millLoop(now){
  requestAnimationFrame(millLoop);
  var dt=Math.max(0,Math.min((now-millClock)/1000,0.05));millClock=now;
  var time=now/1000;
  millAcc+=dt;
  if(millAcc>0.22){
    sampleWheel();sampleReservoir();
    updateHarmony(millAcc);
    millAcc=0;
  }
  stepWheel(dt);
  // one splash and groan per actual paddle pass: phase comes from
  // MILL.angle itself, so sound and visible wheel cannot drift apart
  var phase=Math.floor(MILL.angle/(Math.PI*2/PADDLES));
  if(phase!==creakPhase){
    creakPhase=phase;
    if(MILL.omega>0.03&&MILL.depth>0.012){
      var load=clamp(MILL.flux*2.4,0,1);
      paddleSplash(clamp(0.25+load*0.9,0,1.15)*clamp(MILL.depth/0.3,0.15,1),
                   clamp(MILL.flux*2.2+MILL.omega*0.18,0,1));
      wheelCreak(load,MILL.omega);
    }
    if(MILL.omega>1.25)
      splash(MILL.wheelX,MILL.raceBed+0.55,MILL.wheelZ+1.5,4);
  }
  updateWheelAudio(dt);
  if(millWindowMat)millWindowMat.emissiveIntensity=1.9+Math.sin(time*2.1)*0.25;
  var wind=window.__wind||{x:0.8,z:0.35};
  millSmoke.forEach(function(s){
    var t=(time*0.085+s.phase)%1;
    var gustK=window.__gust?0.75+0.55*window.__gust(MILL.x,MILL.z,time-t*4):1;
    s.sp.position.set(MILL.x+1.55+wind.x*t*3.4*gustK,MILL.terrace+5.7+t*2.8,
      MILL.z-0.55+wind.z*t*3.4*gustK);
    var sc=0.6+t*1.9;s.sp.scale.set(sc,sc,1);
    s.sp.material.opacity=0.18*(1-t)*(rainFade>0.5?0.4:1);
  });
  if(floatMesh){
    var fx=floatMesh.position.x,fz=floatMesh.position.z;
    var surf=terrainAt(fx,fz)+depthAt(fx,fz);
    floatMesh.position.y+=(Math.max(surf,terrainAt(fx,fz)+0.12)+0.05-floatMesh.position.y)*Math.min(1,dt*3);
    floatMesh.rotation.z=Math.sin(time*1.7)*0.08;
    floatMesh.rotation.x=Math.cos(time*1.3)*0.06;
  }
  millHud+=dt;
  if(millHud>0.45){millHud=0;refreshValleyHUD();}
}
requestAnimationFrame(millLoop);
sampleWheel();sampleReservoir();updateHarmony(0);refreshValleyHUD();

document.getElementById("resetBtn").addEventListener("click",function(){
  MILL.omega=0;MILL.angle=0;
  HARMONY.held=0;HARMONY.active=false;
  harmonyTag.classList.remove("glow");
  setTimeout(function(){sampleWheel();sampleReservoir();updateHarmony(0);refreshValleyHUD();},350);
});

// verification handle
window.__mill={
  mill:MILL,reservoir:RESERVOIR,harmony:HARMONY,
  state:function(){
    return {omega:+MILL.omega.toFixed(3),speed:+MILL.speed.toFixed(3),
      depth:+MILL.depth.toFixed(3),flux:+MILL.flux.toFixed(3),millState:MILL.state,loaded:MILL.loaded,
      terrace:MILL.terrace,raceBed:MILL.raceBed,
      reservoirVol:Math.round(RESERVOIR.vol),capacity:Math.round(RESERVOIR.capacity),
      fill:+RESERVOIR.fill.toFixed(3),level:+RESERVOIR.level.toFixed(3),
      reservoirState:RESERVOIR.state,
      harmony:{crops:HARMONY.crops,mill:HARMONY.mill,reservoir:HARMONY.reservoir,
        dry:HARMONY.dry,held:+HARMONY.held.toFixed(1),active:HARMONY.active,
        count:HARMONY.count}};
  },
  focus:function(){camGoal={tx:MILL.x-1.2,tz:MILL.z,ty:MILL.terrace+1.4,dist:25};},
  focusReservoir:function(){camGoal={tx:RESERVOIR.x,tz:RESERVOIR.z-2,ty:0.8,dist:34};},
  sample:function(){sampleWheel();sampleReservoir();updateHarmony(0.25);refreshValleyHUD();return this.state();},
  stepWheel:function(dt){stepWheel(dt);return MILL.omega;},
  audioState:function(){
    var rms=null;
    if(typeof audio!=="undefined"&&audio&&audio.analyser){
      var buf=new Float32Array(audio.analyser.fftSize);
      audio.analyser.getFloatTimeDomainData(buf);
      var sum=0;for(var i=0;i<buf.length;i++)sum+=buf[i]*buf[i];
      rms=+Math.sqrt(sum/buf.length).toFixed(4);
    }
    return {soundOn:(typeof soundOn!=="undefined"?soundOn:false),
      ctxState:(typeof audio!=="undefined"&&audio)?audio.ctx.state:"none",
      omega:+MILL.omega.toFixed(3),flux:+MILL.flux.toFixed(3),
      depth:+MILL.depth.toFixed(3),rms:rms,
      wheel:wheelAudio?wheelAudio._state:null};
  }
};
