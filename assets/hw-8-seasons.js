"use strict";
/* ================================================================
   HEADWATERS R5: seasons.
   Four seasons turn the valley: crops and water change together.
   Autumn opens as R3 left it (carrots, pumpkins, wheat) with rain
   risk. Winter is the quiet rest: low spring, low wide thirst
   bands, snowdrifts, the stream still running teal in its channel
   (no ice sheet, so it never reads as frozen). Spring brings
   meltwater abundance and peas. Summer is drought: tomatoes
   thirsty, spring low. Each season reassigns every household its
   crop, thirst band, signpost and basket colour; light, fog, sky,
   ground tint and dressing shift with it. Harmony in a season
   suggests turning to the next; the season tag always can.
   ================================================================ */

var CROPS={
  carrots:{name:"Carrots",model:"carrot",dot:"#e8762c",fill:0xe8762c,
    thirsty:"thirsty, ears up for water",happy:"happy, shallow and often",
    soggy:"waterlogged, too much of a good thing"},
  pumpkins:{name:"Pumpkins",model:"pumpkin",dot:"#d97a26",fill:0xd97a26,
    thirsty:"thirsty, wants a deep soak",happy:"happy, soaked then resting",
    soggy:"drowning, let it drain and dry"},
  wheat:{name:"Wheat",model:"wheat",dot:"#d9b45c",fill:0xd9b45c,
    thirsty:"thirsty, just a trickle will do",happy:"happy on barely a trickle",
    soggy:"sodden, wheat hates wet feet"},
  peas:{name:"Peas",model:"pea",dot:"#5da34a",fill:0x5da34a,
    thirsty:"thirsty, meltwater please",happy:"happy, climbing the sticks",
    soggy:"soggy roots, peas sulk"},
  tomatoes:{name:"Tomatoes",model:"tomato",dot:"#d93a26",fill:0xd93a26,
    thirsty:"thirsty, summer is thirsty work",happy:"happy, red and swelling",
    soggy:"split skins, too much at once"},
  cabbage:{name:"Cabbage",model:"cabbage",dot:"#7fae5c",fill:0x7fae5c,
    thirsty:"thirsty, steady and cool",happy:"happy, hearts tightening",
    soggy:"rotting hearts, drain it off"}
};
// per household [rabbits low, beavers mid, mice high]
var SEASONS=[
  {id:"autumn",name:"Autumn",kicker:"the year turns",sub:"harvest light, rain on the ridge",
   state:"harvest light, rain risk",flow:34,rain:true,birds:0.07,wind:1.2,
   sun:0xffd9a8,sunBase:2.5,fog:0xd9c4a3,fogBase:0.0042,
   sky:{zen:[0.30,0.48,0.66],mid:[0.72,0.78,0.82],hor:[0.99,0.78,0.55]},
   terrain:[1,1,1],grass:[0.98,1.0,0.8],bush:[1.55,0.78,0.42],pine:[1,1,1],
   crops:[
     {crop:"carrots",band:[0.26,0.72],soggy:0.13,scale:1.75,rows:7,cols:10},
     {crop:"pumpkins",band:[0.42,0.9],soggy:0.2,scale:1.6,rows:4,cols:6},
     {crop:"wheat",band:[0.14,0.46],soggy:0.08,scale:1.55,rows:7,cols:12}]},
  {id:"winter",name:"Winter",kicker:"the year turns",sub:"quiet water, resting fields",
   state:"quiet rest, low spring",flow:15,rain:false,birds:0.02,wind:0.7,
   sun:0xdfe8f5,sunBase:1.95,fog:0xcfd8e2,fogBase:0.006,
   sky:{zen:[0.36,0.5,0.68],mid:[0.78,0.84,0.9],hor:[0.92,0.88,0.82]},
   terrain:[1.12,1.16,1.24],grass:[0.78,0.84,0.9],bush:[0.8,0.85,0.9],pine:[0.85,0.95,1.08],
   crops:[
     {crop:"cabbage",band:[0.18,0.55],soggy:0.1,scale:1.5,rows:5,cols:7},
     {crop:"wheat",band:[0.1,0.4],soggy:0.07,scale:1.4,rows:6,cols:10},
     {crop:"carrots",band:[0.12,0.42],soggy:0.09,scale:1.4,rows:6,cols:9}]},
  {id:"spring",name:"Spring",kicker:"the year turns",sub:"meltwater, everything waking",
   state:"meltwater abundance",flow:56,rain:false,birds:0.14,wind:1.15,
   sun:0xfff0d0,sunBase:2.6,fog:0xd8e4c8,fogBase:0.0038,
   sky:{zen:[0.28,0.52,0.72],mid:[0.7,0.82,0.86],hor:[0.98,0.85,0.62]},
   terrain:[0.95,1.08,0.92],grass:[0.92,1.12,0.9],bush:[0.9,1.15,0.85],pine:[0.95,1.08,0.95],
   crops:[
     {crop:"peas",band:[0.3,0.75],soggy:0.12,scale:1.5,rows:5,cols:8},
     {crop:"cabbage",band:[0.35,0.8],soggy:0.16,scale:1.6,rows:4,cols:7},
     {crop:"wheat",band:[0.16,0.5],soggy:0.08,scale:1.55,rows:7,cols:12}]},
  {id:"summer",name:"Summer",kicker:"the year turns",sub:"long light, a lean spring",
   state:"drought, mind every drop",flow:20,rain:false,birds:0.12,wind:0.85,
   sun:0xffe3b0,sunBase:2.85,fog:0xe4d3ac,fogBase:0.0034,
   sky:{zen:[0.24,0.5,0.74],mid:[0.68,0.8,0.86],hor:[1.0,0.8,0.52]},
   terrain:[1.08,1.02,0.85],grass:[1.04,1.0,0.78],bush:[1.05,1.05,0.8],pine:[1,1.02,0.95],
   crops:[
     {crop:"tomatoes",band:[0.38,0.85],soggy:0.14,scale:1.45,rows:5,cols:7},
     {crop:"carrots",band:[0.3,0.7],soggy:0.12,scale:1.6,rows:6,cols:9},
     {crop:"wheat",band:[0.1,0.38],soggy:0.07,scale:1.5,rows:7,cols:12}]}
];
var seasonIndex=0;
var cropRoots={},signRoots={};
Object.keys(CROPS).forEach(function(id){
  loadGLB(CROPS[id].model).then(function(root){cropRoots[id]=root;})
    .catch(function(e){console.warn(id,e);});
  loadGLB("sign-"+id).then(function(root){prepMeshes(root);signRoots[id]=root;})
    .catch(function(e){console.warn("sign-"+id,e);});
});

// seasonal dressing: snowdrifts and leaf piles, Blender instanced
var snowMeshes=[],leafMeshes=[];
loadTemplate("snowdrift").then(function(root){
  snowMeshes=instancedGLB(root,scatter(LOWPOWER?18:46,9,1.1,2.1,-0.06));
  snowMeshes.forEach(function(m){m.visible=false;});
}).catch(function(e){console.warn(e);});
loadTemplate("leafpile").then(function(root){
  leafMeshes=instancedGLB(root,scatter(LOWPOWER?16:40,9,0.9,1.6,-0.04));
}).catch(function(e){console.warn(e);});

// material tints by Blender material name, originals remembered
function tintMaterials(map){
  scene.traverse(function(o){
    if(!o.isMesh||!o.material||!o.material.color)return;
    var tint=map[o.material.name];
    if(!tint)return;
    if(!o.material.userData.origColor)
      o.material.userData.origColor=o.material.color.clone();
    var oc=o.material.userData.origColor;
    o.material.color.setRGB(oc.r*tint[0],oc.g*tint[1],oc.b*tint[2]);
  });
}

// palette crossfade over a few seconds
var paletteAnim=null;
function animatePalette(S){
  var from={
    sun:sun.color.clone(),fog:scene.fog.color.clone(),
    zen:skyUniforms.uZen.value.clone(),mid:skyUniforms.uMid.value.clone(),
    hor:skyUniforms.uHor.value.clone(),
    terrain:terrainMat.color.clone(),
    sunBase:window.__sunBase||2.5,fogBase:window.__fogBase||0.0042
  };
  var to={
    sun:new THREE.Color(S.sun),fog:new THREE.Color(S.fog),
    zen:new THREE.Color(S.sky.zen[0],S.sky.zen[1],S.sky.zen[2]),
    mid:new THREE.Color(S.sky.mid[0],S.sky.mid[1],S.sky.mid[2]),
    hor:new THREE.Color(S.sky.hor[0],S.sky.hor[1],S.sky.hor[2]),
    terrain:new THREE.Color(S.terrain[0],S.terrain[1],S.terrain[2]),
    sunBase:S.sunBase,fogBase:S.fogBase
  };
  paletteAnim={from:from,to:to,t:0};
}
function stepPalette(dt){
  if(!paletteAnim)return;
  paletteAnim.t+=dt/3.2;
  var t=Math.min(paletteAnim.t,1),e=t*t*(3-2*t);
  var f=paletteAnim.from,to=paletteAnim.to;
  sun.color.copy(f.sun).lerp(to.sun,e);
  scene.fog.color.copy(f.fog).lerp(to.fog,e);
  skyUniforms.uZen.value.copy(f.zen).lerp(to.zen,e);
  skyUniforms.uMid.value.copy(f.mid).lerp(to.mid,e);
  skyUniforms.uHor.value.copy(f.hor).lerp(to.hor,e);
  terrainMat.color.copy(f.terrain).lerp(to.terrain,e);
  window.__sunBase=lerp(f.sunBase,to.sunBase,e);
  window.__fogBase=lerp(f.fogBase,to.fogBase,e);
  if(t>=1)paletteAnim=null;
}

function relayoutCrops(H,spec){
  H.crops=[];
  for(var r=0;r<spec.rows;r++)for(var c=0;c<spec.cols;c++){
    var lx=(c/(spec.cols-1)-0.5)*2*(PATCH_RX-0.55)+(rnd()-0.5)*0.22;
    var lz=(r/(spec.rows-1)-0.5)*2*(PATCH_RZ-0.5)+(rnd()-0.5)*0.2;
    var ca=Math.cos(H.yaw),sa=Math.sin(H.yaw);
    H.crops.push({x:H.patch.x+lx*ca+lz*sa,z:H.patch.z-lx*sa+lz*ca,
      yaw:rnd()*Math.PI*2,phase:rnd()*0.35,s:0.85+rnd()*0.35});
  }
}
function applyCrop(H,spec){
  var meta=CROPS[spec.crop];
  H.cropId=spec.crop;H.crop=meta.name;H.band=spec.band;
  H.soggyDepth=spec.soggy;H.cropScale=spec.scale;
  H.thirsty=meta.thirsty;H.happy=meta.happy;H.soggy=meta.soggy;
  H.dot=meta.dot;H.fillColor=meta.fill;
  if(H.el){
    H.el.name.textContent=meta.name;
    H.el.dot.style.background=meta.dot;
    H.el.band.style.left=(spec.band[0]*100)+"%";
    H.el.band.style.width=((spec.band[1]-spec.band[0])*100)+"%";
    H.el.root.title="Visit "+H.who;
  }
  if(H.basketFill)H.basketFill.material.color.set(meta.fill);
  relayoutCrops(H,spec);
  H.cropMeshes.forEach(function(im){H.group.remove(im);});
  H.cropMeshes=[];
  var root=cropRoots[spec.crop];
  if(root){
    H.cropMeshes=instancedFrom(root,H.crops.length,0.11);
    H.cropMeshes.forEach(function(im){H.group.add(im);});
    updateCropInstances(H,true);
  }else{
    // root still loading: retry until it lands
    var tries=0;
    var iv=setInterval(function(){
      tries++;
      if(cropRoots[spec.crop]&&H.cropId===spec.crop){
        clearInterval(iv);
        H.cropMeshes.forEach(function(im){H.group.remove(im);});
        H.cropMeshes=instancedFrom(cropRoots[spec.crop],H.crops.length,0.11);
        H.cropMeshes.forEach(function(im){H.group.add(im);});
        updateCropInstances(H,true);
      }else if(tries>40)clearInterval(iv);
    },700);
  }
  // signpost swap
  if(H.signMesh){H.group.remove(H.signMesh);H.signMesh=null;}
  var placeSign=function(){
    if(!signRoots[spec.crop]||H.cropId!==spec.crop)return false;
    var root2=signRoots[spec.crop].clone(true);
    prepMeshes(root2);
    var sx=H.patch.x+Math.sin(H.yaw)*(PATCH_RZ+0.9)-Math.cos(H.yaw)*(PATCH_RX-0.4);
    var sz=H.patch.z+Math.cos(H.yaw)*(PATCH_RZ+0.9)+Math.sin(H.yaw)*(PATCH_RX-0.4);
    root2.position.set(sx,terrainAt(sx,sz),sz);
    root2.rotation.y=H.yaw;
    H.signMesh=root2;H.group.add(root2);
    return true;
  };
  if(!placeSign()){
    var tries2=0;
    var iv2=setInterval(function(){
      if(placeSign()||++tries2>40)clearInterval(iv2);
    },700);
  }
}

// season tag in the carved right column
var seasonTag=makeTag("Autumn","turn the season","#c96a2c","Turn the season");
seasonTag.querySelector(".vt-state").textContent=SEASONS[0].state;
seasonTag.addEventListener("click",function(){
  advanceSeason();
  if(typeof startAudio==="function")startAudio();
});
window.__onHarmony=function(){
  seasonTag.classList.add("glow");
  seasonTag.querySelector(".vt-state").textContent="harmony held, turn when ready";
};

function applySeason(i,opts){
  opts=opts||{};
  seasonIndex=((i%SEASONS.length)+SEASONS.length)%SEASONS.length;
  var S=SEASONS[seasonIndex];
  HOUSEHOLDS.forEach(function(H,k){
    if(!opts.quiet)applyCrop(H,S.crops[k]);
    else{H.cropId=S.crops[k].crop;}
    H.growth=opts.quiet?H.growth:0.3;
    H.state="thirsty";
  });
  if(typeof HARMONY!=="undefined"){HARMONY.held=0;HARMONY.active=false;}
  if(typeof harmonyTag!=="undefined")harmonyTag.classList.remove("glow");
  seasonTag.classList.remove("glow");
  seasonTag.querySelector(".vt-name").textContent=S.name;
  seasonTag.querySelector(".vt-state").textContent=S.state;
  seasonTag.querySelector(".vt-dot").style.background=
    S.id==="winter"?"#bcd2e8":S.id==="spring"?"#5da34a":S.id==="summer"?"#e8a33d":"#c96a2c";
  // water side: spring flow default for the season, autumn rain risk
  flowSlider.value=S.flow;
  flowSlider.dispatchEvent(new Event("input"));
  if(S.rain&&!opts.quiet&&rainLeft<=0)toggleRain();
  window.__birdBase=S.birds;
  if(window.__wind)window.__wind.strength=S.wind;
  snowMeshes.forEach(function(m){m.visible=S.id==="winter";});
  leafMeshes.forEach(function(m){m.visible=S.id==="autumn";});
  tintMaterials({GrassBlade:S.grass,LeafGreen:S.bush,PineGreen:S.pine});
  if(window.__setGrassTint)window.__setGrassTint(S.grass);
  if(opts.quiet){
    sun.color.set(S.sun);scene.fog.color.set(S.fog);
    skyUniforms.uZen.value.setRGB(S.sky.zen[0],S.sky.zen[1],S.sky.zen[2]);
    skyUniforms.uMid.value.setRGB(S.sky.mid[0],S.sky.mid[1],S.sky.mid[2]);
    skyUniforms.uHor.value.setRGB(S.sky.hor[0],S.sky.hor[1],S.sky.hor[2]);
    terrainMat.color.setRGB(S.terrain[0],S.terrain[1],S.terrain[2]);
    window.__sunBase=S.sunBase;window.__fogBase=S.fogBase;
  }else{
    animatePalette(S);
    showChapter(S.kicker,S.name,S.sub,5600);
    if(typeof chime==="function")chime(S.id==="winter"?392:S.id==="spring"?659:523);
  }
  if(typeof refreshHUD==="function")refreshHUD();
}
function advanceSeason(){applySeason(seasonIndex+1);}

var seasonClock=performance.now();
function seasonLoop(now){
  requestAnimationFrame(seasonLoop);
  var dt=Math.max(0,Math.min((now-seasonClock)/1000,0.05));seasonClock=now;
  stepPalette(dt);
}
requestAnimationFrame(seasonLoop);
applySeason(0,{quiet:true});

document.getElementById("resetBtn").addEventListener("click",function(){
  // reset keeps the season; crops regrow from the reset state
  setTimeout(function(){if(typeof refreshHUD==="function")refreshHUD();},350);
});

window.__seasons={
  list:SEASONS.map(function(s){return s.id;}),
  state:function(){
    var S=SEASONS[seasonIndex];
    return {season:S.id,flow:+flowSlider.value,springQ:+springQ.toFixed(3),
      crops:HOUSEHOLDS.map(function(H){
        return {who:H.who,crop:H.crop,band:H.band,state:H.state,
          moisture:+H.moisture.toFixed(3),loaded:H.cropMeshes.length>0};
      })};
  },
  advance:advanceSeason,
  set:function(id){
    var i=SEASONS.findIndex(function(s){return s.id===id;});
    if(i>=0)applySeason(i);
  }
};
