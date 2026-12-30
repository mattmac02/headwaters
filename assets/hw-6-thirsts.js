"use strict";
/* ================================================================
   HEADWATERS R3: Three Thirsts.
   Three burrow households at three heights, each with a crop patch
   and an ideal moisture band, one spring serving all three.
   Moisture reads the R1 sim soil saturation and water depth in each
   patch. Crops wilt pale when thirsty, perk up in band, droop
   yellow when waterlogged. Doorstep flood: peek, sandbags, roof
   evacuation with suitcase, recovery when drained. Stars per
   household for time in band plus a dry doorstep. Assets are
   Blender-generated GLBs (see SOURCES.md), instanced crops.
   ================================================================ */

var HOUSEHOLDS=[
  {id:"carrots", crop:"Carrots", who:"the rabbits", animal:"rabbit",
   burrow:{x:-12.4,z:14.8}, patch:{x:-8.4,z:12.4}, terrace:1.12,
   face:{x:0.82,z:0.45}, doorColor:0x1d7a6e, dot:"#e8762c", fillColor:0xe8762c,
   band:[0.26,0.72], soggyDepth:0.13, rows:7, cols:10, cropScale:1.75,
   thirsty:"thirsty, ears up for water", happy:"happy, shallow and often",
   soggy:"waterlogged, too much of a good thing"},
  {id:"pumpkins", crop:"Pumpkins", who:"the beavers", animal:"beaver",
   burrow:{x:15.4,z:-4.8}, patch:{x:11.6,z:-3.0}, terrace:4.5,
   face:{x:-0.85,z:0.4}, doorColor:0xa84e1e, dot:"#d97a26", fillColor:0xd97a26,
   band:[0.42,0.9], soggyDepth:0.2, rows:4, cols:6, cropScale:1.6,
   thirsty:"thirsty, wants a deep soak", happy:"happy, soaked then resting",
   soggy:"drowning, let it drain and dry"},
  {id:"wheat", crop:"Wheat", who:"the mice", animal:"mouse",
   burrow:{x:-15.8,z:-16.0}, patch:{x:-12.0,z:-13.6}, terrace:7.9,
   face:{x:0.8,z:0.5}, doorColor:0x6e4a7a, dot:"#d9b45c", fillColor:0xd9b45c,
   band:[0.14,0.46], soggyDepth:0.08, rows:7, cols:12, cropScale:1.55,
   thirsty:"thirsty, just a trickle will do", happy:"happy on barely a trickle",
   soggy:"sodden, wheat hates wet feet"}
];
var PATCH_RX=3.5, PATCH_RZ=2.6;

// ---------- carve terraces into the pristine terrain ----------
function carveTerraces(){
  HOUSEHOLDS.forEach(function(H){
    var spots=[
      {x:H.patch.x,z:H.patch.z,rx:PATCH_RX+0.7,rz:PATCH_RZ+0.7},
      {x:H.burrow.x,z:H.burrow.z,rx:4.4,rz:4.4,lift:0.18}
    ];
    spots.forEach(function(s){
      var reach=Math.max(s.rx,s.rz)+2.6;
      var ci=Math.round((s.x+SIZE/2)/CELL),cj=Math.round((s.z+SIZE/2)/CELL);
      var cells=Math.ceil(reach/CELL);
      for(var j=-cells;j<=cells;j++)for(var i=-cells;i<=cells;i++){
        var ii=ci+i,jj=cj+j;
        if(ii<1||ii>=N-1||jj<1||jj>=N-1)continue;
        var x=-SIZE/2+ii*CELL,z=-SIZE/2+jj*CELL;
        var e=Math.hypot((x-s.x)/s.rx,(z-s.z)/s.rz);
        var w=smooth(1.55,0.82,e);
        if(w<=0)continue;
        var idx=jj*N+ii;
        var target=H.terrace+(s.lift||0)+0.12*Math.max(0,e-0.8);
        h[idx]=lerp(h[idx],target,w*0.94);
        h0[idx]=h[idx];
      }
    });
  });
  prefill();
  for(var w=0;w<40;w++)simStep(1/120);
  terrainDirty=true;
  refreshTerrainMesh(true);
  if(typeof refreshGrass==="function")refreshGrass();
}
carveTerraces();

// ---------- household state ----------
HOUSEHOLDS.forEach(function(H){
  H.yaw=Math.atan2(H.face.x,H.face.z);
  H.doorX=H.burrow.x+H.face.x*3.1; H.doorZ=H.burrow.z+H.face.z*3.1;
  H.moisture=0; H.avgDepth=0; H.state="thirsty"; H.doorState="dry";
  H.growth=0.48; H.harvests=0; H.inBand=0; H.elapsed=0; H.floods=0; H.stars=0;
  H.sandbagT=0; H.animalT=0; H.group=new THREE.Group(); scene.add(H.group);
  H.crops=[]; H.cropMeshes=[]; H.animalMesh=null; H.ears=[]; H.suitcase=null;
  H.basketFill=null; H.soilMat=null; H.smoke=[]; H.caseParts=[];
  // crop instance layout in patch rows
  for(var r=0;r<H.rows;r++)for(var c=0;c<H.cols;c++){
    var lx=(c/(H.cols-1)-0.5)*2*(PATCH_RX-0.55)+(rnd()-0.5)*0.22;
    var lz=(r/(H.rows-1)-0.5)*2*(PATCH_RZ-0.5)+(rnd()-0.5)*0.2;
    var ca=Math.cos(H.yaw),sa=Math.sin(H.yaw);
    H.crops.push({
      x:H.patch.x+lx*ca+lz*sa, z:H.patch.z-lx*sa+lz*ca,
      yaw:rnd()*Math.PI*2, phase:rnd()*0.35, s:0.85+rnd()*0.35
    });
  }
});

// ---------- soil patch and signpost: Blender GLBs ----------
// Soil furrows are geometry (assets-src/gen_assets.py); the material
// tint still darkens and glosses with moisture. Sign letters are
// Blender 3D text converted to mesh, one GLB per crop.
var soilLoader=new THREE.GLTFLoader();
HOUSEHOLDS.forEach(function(H){
  soilLoader.load(hwAsset("assets/models/soil.glb"),function(g){fixVertexColors(g.scene);
    var root=g.scene;
    root.traverse(function(o){
      if(o.isMesh){
        o.material=o.material.clone();
        o.material.polygonOffset=true;
        o.material.polygonOffsetFactor=-2;
        H.soilMat=o.material;
        o.receiveShadow=true;
      }
    });
    root.scale.set(PATCH_RX+0.35,1,PATCH_RZ+0.35);
    root.position.set(H.patch.x,H.terrace+0.045,H.patch.z);
    root.rotation.y=H.yaw;
    H.group.add(root);
  },undefined,function(e){console.warn("soil",e);});
  soilLoader.load(hwAsset("assets/models/sign-"+H.id+".glb"),function(g){fixVertexColors(g.scene);
    var root=g.scene;
    root.traverse(function(o){
      if(o.isMesh){o.castShadow=true;o.receiveShadow=true;}
    });
    var sx=H.patch.x+Math.sin(H.yaw)*(PATCH_RZ+0.9)-Math.cos(H.yaw)*(PATCH_RX-0.4);
    var sz=H.patch.z+Math.cos(H.yaw)*(PATCH_RZ+0.9)+Math.sin(H.yaw)*(PATCH_RX-0.4);
    root.position.set(sx,terrainAt(sx,sz),sz);
    root.rotation.y=H.yaw;
    H.signMesh=root;
    H.group.add(root);
  },undefined,function(e){console.warn("sign",e);});
});

// ---------- GLB loading ----------
var gltfLoader=new THREE.GLTFLoader();
function loadGLB(name){
  return new Promise(function(resolve,reject){
    gltfLoader.load(hwAsset("assets/models/"+name+".glb"),
      function(g){resolve(fixVertexColors(g.scene));},undefined,reject);
  });
}
function prepMeshes(root,shadow){
  root.traverse(function(o){
    if(o.isMesh){o.castShadow=shadow!==false;o.receiveShadow=true;}
  });
  return root;
}
// instanced crop: one InstancedMesh per GLB submesh, shared matrices
function instancedFrom(root,count,swayAmp){
  var meshes=[];
  root.updateMatrixWorld(true);
  root.traverse(function(o){
    if(!o.isMesh)return;
    var mat=o.material.clone();
    if(swayAmp&&typeof grassUniforms!=="undefined"){
      mat.onBeforeCompile=function(sh){
        sh.uniforms.uTime=grassUniforms.uTime;
        sh.uniforms.uWind=grassUniforms.uWind;
        sh.uniforms.uWindStrength=grassUniforms.uWindStrength;
        sh.vertexShader="uniform float uTime;uniform vec2 uWind;uniform float uWindStrength;\n"+sh.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\n"+
          "#ifdef USE_INSTANCING\n"+
          " vec2 ipos=vec2(instanceMatrix[3][0],instanceMatrix[3][2]);\n"+
          " float gph=dot(ipos,uWind)*0.32-uTime*2.3;\n"+
          " float gust=(0.16+pow(0.5+0.5*sin(gph),1.7)*1.05)*(0.65+0.35*sin(gph*0.37+1.7))*uWindStrength;\n"+
          " float bend=pow(max(position.y,0.0),1.6)*"+swayAmp.toFixed(3)+"*(gust+sin(uTime*2.7+ipos.x*2.1)*0.15);\n"+
          " transformed.x+=uWind.x*bend;transformed.z+=uWind.y*bend;\n"+
          "#endif");
      };
    }
    var im=new THREE.InstancedMesh(o.geometry,mat,count);
    im.castShadow=true;im.receiveShadow=true;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.userData.local=o.matrixWorld.clone();im.userData.keep=true;im.frustumCulled=false;
    meshes.push(im);
  });
  return meshes;
}

HOUSEHOLDS.forEach(function(H){
  loadGLB("burrow").then(function(root){
    prepMeshes(root);
    root.traverse(function(o){
      if(o.isMesh&&o.material&&o.material.name==="Door"){
        o.material=o.material.clone();o.material.color.set(H.doorColor);
      }
      if(o.isMesh&&o.material&&o.material.name==="WindowGlow"){
        o.material=o.material.clone();H.windowMat=o.material;
      }
    });
    root.scale.setScalar(1.18);
    root.position.set(H.burrow.x,H.terrace-0.12,H.burrow.z);
    root.rotation.y=H.yaw;
    H.group.add(root);
    H.burrowMesh=root;
  }).catch(function(e){console.warn("burrow",e);});

  loadGLB(H.animal).then(function(root){
    prepMeshes(root);
    root.traverse(function(o){
      if(o.name.indexOf("Ear")===0)H.ears.push(o);
      if(o.name==="Suitcase"||o.name==="CaseHandle"){o.visible=false;H.caseParts.push(o);}
    });
    root.scale.setScalar(1.05);
    H.animalMesh=root;
    H.group.add(root);
  }).catch(function(e){console.warn(H.animal,e);});

  loadGLB(H.id==="carrots"?"carrot":H.id==="pumpkins"?"pumpkin":"wheat").then(function(root){
    H.cropMeshes=instancedFrom(root,H.crops.length,0.11);
    H.cropMeshes.forEach(function(im){H.group.add(im);});
    updateCropInstances(H,true);
  }).catch(function(e){console.warn(H.id,e);});

  loadGLB("basket").then(function(root){
    prepMeshes(root);
    root.traverse(function(o){
      if(o.name==="Fill"){
        o.material=o.material.clone();o.material.color.set(H.fillColor);
        H.basketFill=o;
      }
    });
    var bx=H.doorX+Math.cos(H.yaw)*1.7, bz=H.doorZ-Math.sin(H.yaw)*1.7;
    root.position.set(bx,terrainAt(bx,bz),bz);
    root.rotation.y=H.yaw+0.5;
    H.group.add(root);
  }).catch(function(e){console.warn("basket",e);});

  loadGLB("sandbag").then(function(root){
    var meshes=instancedFrom(root,14);
    H.sandbagMeshes=meshes;
    meshes.forEach(function(im){H.group.add(im);});
    updateSandbags(H);
  }).catch(function(e){console.warn("sandbag",e);});

  // chimney smoke puffs
  var tex=softDot("rgba(245,240,232,0.5)","rgba(245,240,232,0)");
  for(var k=0;k<6;k++){
    var sp=new THREE.Sprite(new THREE.SpriteMaterial({map:tex,transparent:true,
      opacity:0.16,depthWrite:false}));
    sp.renderOrder=6;
    H.smoke.push({sp:sp,phase:k/6});
    H.group.add(sp);
  }
});

// keep scattered dressing out of the patches and doorsteps
var clearTries=0;
var clearTimer=setInterval(function(){
  clearTries++;
  scene.traverse(function(o){
    if(!o.isInstancedMesh||o===window.__grassMesh||o.userData.keep)return;
    var m=new THREE.Matrix4(),p=new THREE.Vector3(),q=new THREE.Quaternion(),s=new THREE.Vector3();
    var changed=false;
    for(var i=0;i<o.count;i++){
      o.getMatrixAt(i,m);m.decompose(p,q,s);
      if(s.x<0.001)continue;
      for(var k=0;k<HOUSEHOLDS.length;k++){
        var H=HOUSEHOLDS[k];
        if(Math.hypot(p.x-H.patch.x,p.z-H.patch.z)<PATCH_RX+1.2||
           Math.hypot(p.x-H.burrow.x,p.z-H.burrow.z)<4.6){
          s.setScalar(0.0001);m.compose(p,q,s);o.setMatrixAt(i,m);changed=true;break;
        }
      }
    }
    if(changed)o.instanceMatrix.needsUpdate=true;
  });
  if(clearTries>=24)clearInterval(clearTimer);
},900);

// ---------- crop instance posing: growth, wilt, soggy droop ----------
var _m=new THREE.Matrix4(),_p=new THREE.Vector3(),_q=new THREE.Quaternion(),
    _e=new THREE.Euler(),_s=new THREE.Vector3(),_c=new THREE.Color();
function updateCropInstances(H,force){
  if(!H.cropMeshes.length)return;
  var droop=H.state==="thirsty"?0.34:H.state==="soggy"?0.5:0.03;
  if(H.state==="thirsty")_c.setRGB(1.12,1.0,0.62);
  else if(H.state==="soggy")_c.setRGB(0.82,0.88,0.5);
  else _c.setRGB(1.0,1.02,0.96);
  H.crops.forEach(function(crop,i){
    var g=clamp(H.growth*1.3-crop.phase,0.06,1);
    var sc=H.cropScale*crop.s*(0.52+0.62*g);
    _p.set(crop.x,terrainAt(crop.x,crop.z)+0.02,crop.z);
    _e.set(droop*Math.cos(crop.yaw),crop.yaw,droop*Math.sin(crop.yaw));
    _q.setFromEuler(_e);
    _s.set(sc,sc*(H.state==="happy"?1:0.82),sc);
    _m.compose(_p,_q,_s);
    H.cropMeshes.forEach(function(im){
      var local=new THREE.Matrix4().multiplyMatrices(_m,im.userData.local);
      im.setMatrixAt(i,local);
      im.setColorAt(i,_c);
    });
  });
  H.cropMeshes.forEach(function(im){
    im.instanceMatrix.needsUpdate=true;
    if(im.instanceColor)im.instanceColor.needsUpdate=true;
  });
}
function updateSandbags(H){
  if(!H.sandbagMeshes)return;
  var t=H.sandbagT;
  for(var i=0;i<14;i++){
    var row=i<7?0:1, k=i%7;
    var ang=(k/6-0.5)*1.5;
    var lx=Math.sin(ang)*1.55, lz=3.35+Math.cos(ang)*0.35-row*0.42;
    var ca=Math.cos(H.yaw),sa=Math.sin(H.yaw);
    var x=H.burrow.x+lx*ca+lz*sa, z=H.burrow.z-lx*sa+lz*ca;
    var sc=Math.max(0.0001,t*(row?0.92:1));
    _p.set(x,terrainAt(x,z)+0.02+row*0.3*t,z);
    _e.set(0,H.yaw+ang+(k%2?0.14:-0.1),0);_q.setFromEuler(_e);
    _s.set(sc,sc,sc);_m.compose(_p,_q,_s);
    H.sandbagMeshes.forEach(function(im){
      im.setMatrixAt(i,new THREE.Matrix4().multiplyMatrices(_m,im.userData.local));
    });
  }
  H.sandbagMeshes.forEach(function(im){im.instanceMatrix.needsUpdate=true;});
}

// ---------- HUD household tags ----------
var hhWrap=document.getElementById("households");
HOUSEHOLDS.forEach(function(H){
  var b=document.createElement("button");
  b.className="hh wood";b.type="button";
  b.title="Visit "+H.who;
  b.innerHTML=
    '<span class="hh-top"><span class="hh-dot" style="background:'+H.dot+'"></span>'+
    '<span class="hh-name">'+H.crop+'</span><span class="hh-who">'+H.who+'</span>'+
    '<span class="hh-stars">★★★</span></span>'+
    '<span class="hh-state">waking up</span>'+
    '<span class="hh-bar"><span class="hh-band" style="left:'+(H.band[0]*100)+'%;width:'+((H.band[1]-H.band[0])*100)+'%"></span>'+
    '<span class="hh-fill" style="width:0%"></span></span>'+
    '<span class="hh-harvest"></span>';
  b.style.display="block";
  hhWrap.appendChild(b);
  H.el={root:b,state:b.querySelector(".hh-state"),fill:b.querySelector(".hh-fill"),
        stars:b.querySelector(".hh-stars"),harvest:b.querySelector(".hh-harvest"),
        name:b.querySelector(".hh-name"),who:b.querySelector(".hh-who"),
        dot:b.querySelector(".hh-dot"),band:b.querySelector(".hh-band")};
  b.addEventListener("click",function(){
    camGoal={tx:(H.burrow.x+H.patch.x)/2,tz:(H.burrow.z+H.patch.z)/2,
             ty:H.terrace+0.6,dist:26};
    if(typeof startAudio==="function")startAudio();
  });
});
var camGoal=null;
setTimeout(function(){
  var ch=document.getElementById("chapter");
  if(ch)ch.classList.add("settled");
},6500);

// soft harvest chime, only after a user gesture
var chimeCtx=null;
addEventListener("pointerdown",function(){
  if(!chimeCtx){try{chimeCtx=new (window.AudioContext||window.webkitAudioContext)();}catch(e){}}
  if(chimeCtx&&chimeCtx.state==="suspended")chimeCtx.resume();
},{passive:true});
function chime(base){
  if(!chimeCtx||chimeCtx.state!=="running")return;
  [0,4,7].forEach(function(semi,i){
    var o=chimeCtx.createOscillator(),g=chimeCtx.createGain();
    var t=chimeCtx.currentTime+i*0.11;
    o.type="sine";o.frequency.value=base*Math.pow(2,semi/12);
    g.gain.setValueAtTime(0.0008,t);
    g.gain.exponentialRampToValueAtTime(0.05,t+0.02);
    g.gain.exponentialRampToValueAtTime(0.0008,t+0.5);
    o.connect(g);g.connect(chimeCtx.destination);o.start(t);o.stop(t+0.55);
  });
}

// ---------- simulation of households ----------
function samplePatch(H){
  var wetSum=0,depthSum=0,count=0;
  var ci=Math.round((H.patch.x+SIZE/2)/CELL),cj=Math.round((H.patch.z+SIZE/2)/CELL);
  var cells=Math.ceil(PATCH_RX/CELL);
  var ca=Math.cos(H.yaw),sa=Math.sin(H.yaw);
  for(var j=-cells;j<=cells;j++)for(var i=-cells;i<=cells;i++){
    var x=-SIZE/2+(ci+i)*CELL,z=-SIZE/2+(cj+j)*CELL;
    var dx=x-H.patch.x,dz=z-H.patch.z;
    var lx=dx*ca-dz*sa, lz=dx*sa+dz*ca;
    if(Math.hypot(lx/PATCH_RX,lz/PATCH_RZ)>1)continue;
    var idx=(cj+j)*N+(ci+i);
    wetSum+=wet[idx];depthSum+=d[idx];count++;
  }
  H.avgDepth=count?depthSum/count:0;
  var avgWet=count?wetSum/count:0;
  H.moisture=clamp(avgWet*0.95+Math.min(H.avgDepth,0.3)*0.85,0,1);
}
function doorWater(H){
  var worst=0;
  for(var a=-0.7;a<=0.71;a+=0.35){
    var x=H.doorX+Math.sin(H.yaw+a)*0.7, z=H.doorZ+Math.cos(H.yaw+a)*0.7;
    worst=Math.max(worst,depthAt(x,z));
  }
  return Math.max(worst,depthAt(H.doorX,H.doorZ));
}
function starsFor(H){
  var ratio=H.elapsed>20?H.inBand/Math.max(H.elapsed-10,1):0;
  var s=0;
  if(H.inBand>25||H.harvests>=1)s=1;
  if(H.inBand>70&&ratio>0.42)s=2;
  if(H.inBand>140&&ratio>0.62&&H.floods===0)s=3;
  if(H.harvests>=2&&ratio>0.5)s=Math.max(s,2);
  return s;
}
function updateHousehold(H,dt,time){
  samplePatch(H);
  H.elapsed+=dt;
  var inBand=H.moisture>=H.band[0]&&H.moisture<=H.band[1]&&H.avgDepth<H.soggyDepth;
  var newState=H.avgDepth>=H.soggyDepth||H.moisture>H.band[1]+0.12?"soggy":
               inBand?"happy":"thirsty";
  if(newState!==H.state){H.state=newState;updateCropInstances(H);}
  if(inBand){
    H.inBand+=dt;
    H.growth+=dt/150;
    if(H.growth>=1){
      H.growth=0.16;H.harvests++;
      chime(H.id==="carrots"?660:H.id==="pumpkins"?523:784);
      splash(H.patch.x,H.terrace+1,H.patch.z,22);
      updateCropInstances(H);
    }
  }else if(H.state==="soggy"){
    H.growth=Math.max(0.1,H.growth-dt/260);
  }
  // doorstep flood state
  var dw=doorWater(H);
  var near=dw>0.015||depthAt(H.patch.x,H.patch.z)>0.16&&H.id==="carrots";
  var newDoor=dw>0.07?"flood":near?"warn":"dry";
  if(newDoor==="flood"&&H.doorState!=="flood")H.floods++;
  H.doorState=newDoor;
  H.sandbagT=clamp(H.sandbagT+((newDoor==="dry"?-1:1)*dt*1.6),0,1);
  if(H.sandbagMeshes)updateSandbags(H);
  H.stars=starsFor(H);
  // soil darkens and glosses with moisture
  if(H.soilMat){
    var m=H.moisture;
    H.soilMat.color.setRGB(lerp(1.05,0.55,m),lerp(0.92,0.45,m),lerp(0.72,0.34,m));
    H.soilMat.roughness=lerp(0.97,0.45,m);
  }
  if(H.basketFill){
    var f=0.25+0.85*H.growth;
    H.basketFill.scale.set(f,0.4+0.75*H.growth,f);
    H.basketFill.visible=H.growth>0.08;
  }
  if(H.windowMat)H.windowMat.emissiveIntensity=1.9+Math.sin(time*2.3+H.terrace)*0.25;
  // animal posing
  if(H.animalMesh){
    H.animalT+=dt;
    var ca=Math.cos(H.yaw),sa=Math.sin(H.yaw);
    function local(lx,ly,lz){
      return [H.burrow.x+lx*ca+lz*sa, H.terrace+ly, H.burrow.z-lx*sa+lz*ca];
    }
    var target,earDroop=0.05,bob=0;
    if(H.doorState==="flood"){
      target=local(0.4,2.02,0.55);earDroop=1.05;
      bob=Math.sin(time*7)*0.03;
      H.animalMesh.rotation.y=H.yaw+Math.sin(time*1.4)*0.25;
    }else if(H.doorState==="warn"){
      target=local(1.15,0,3.15);earDroop=-0.12;
      bob=Math.abs(Math.sin(time*5.2))*0.07;
      H.animalMesh.rotation.y=H.yaw;
    }else if(H.state==="happy"){
      target=local(2.6,0,4.6);
      bob=Math.abs(Math.sin(time*3.4+H.terrace))*0.09;
      H.animalMesh.rotation.y=H.yaw+Math.sin(time*0.7+H.terrace)*0.7;
    }else{
      target=local(2.15,0,3.5);
      bob=Math.sin(time*2.1+H.terrace)*0.025;
      earDroop=H.state==="thirsty"?0.42:0.1;
      H.animalMesh.rotation.y=H.yaw+0.5+Math.sin(time*0.45+H.terrace)*0.45;
    }
    var p=H.animalMesh.position;
    if(p.lengthSq()===0)p.set(target[0],target[1],target[2]);
    var k=1-Math.exp(-dt*2.6);
    p.x+=(target[0]-p.x)*k;
    p.z+=(target[2]-p.z)*k;
    p.y+=(target[1]+bob-p.y)*(1-Math.exp(-dt*5));
    H.ears.forEach(function(ear){
      ear.rotation.x+=(earDroop-ear.rotation.x)*Math.min(1,dt*6);
    });
    H.caseParts.forEach(function(o){o.visible=H.doorState==="flood";});
  }
  // chimney smoke
  var ca2=Math.cos(H.yaw),sa2=Math.sin(H.yaw);
  var chX=H.burrow.x+1.35*ca2-0.5*sa2, chZ=H.burrow.z-1.35*sa2-0.5*ca2;
  H.smoke.forEach(function(s){
    var t=(time*0.09+s.phase)%1;
    var wind=window.__wind||{x:0.8,z:0.35};
    var gustK=window.__gust?0.75+0.55*window.__gust(chX,chZ,time-t*4):1;
    s.sp.position.set(chX+wind.x*t*3.2*gustK,H.terrace+3.15+t*2.6,chZ+wind.z*t*3.2*gustK);
    var sc=0.55+t*1.7;s.sp.scale.set(sc,sc,1);
    s.sp.material.opacity=0.2*(1-t)*(rainFade>0.5?0.4:1);
  });
}

// ---------- HUD refresh ----------
function refreshHUD(){
  HOUSEHOLDS.forEach(function(H){
    var label,cls="";
    if(H.doorState==="flood"){label="on the roof, suitcase packed";cls="warn";}
    else if(H.doorState==="warn"){label="sandbags out, water at the door";cls="warn";}
    else if(H.state==="happy"){label=H.happy;cls="good";}
    else if(H.state==="soggy"){label=H.soggy;cls="warn";}
    else label=H.thirsty;
    H.el.state.textContent=label;
    H.el.state.className="hh-state "+cls;
    H.el.fill.style.width=Math.round(H.moisture*100)+"%";
    var stars="";
    for(var i=0;i<3;i++)stars+='<span class="'+(i<H.stars?"lit":"")+'">★</span>';
    H.el.stars.innerHTML=stars;
    H.el.harvest.textContent=H.harvests>0
      ?H.harvests+(H.harvests===1?" harvest":" harvests")+" in the basket"
      :"basket by the door, waiting";
  });
}

// ---------- main household loop (own rAF, R1 loop untouched) ----------
var hhClock=performance.now(),hhAcc=0,hhHud=0,hhCrop=0;
function thirstsLoop(now){
  requestAnimationFrame(thirstsLoop);
  var dt=Math.max(0,Math.min((now-hhClock)/1000,0.05));hhClock=now;
  var time=now/1000;
  if(camGoal){
    var k=1-Math.exp(-dt*2.2);
    cam.tx+=(camGoal.tx-cam.tx)*k;cam.tz+=(camGoal.tz-cam.tz)*k;
    cam.ty+=(camGoal.ty-cam.ty)*k;cam.dist+=(camGoal.dist-cam.dist)*k;
    if(Math.abs(cam.dist-camGoal.dist)<0.4)camGoal=null;
  }
  hhAcc+=dt;
  if(hhAcc>0.22){
    HOUSEHOLDS.forEach(function(H){updateHousehold(H,hhAcc,time);});
    hhAcc=0;
  }
  hhCrop+=dt;
  if(hhCrop>1.4){hhCrop=0;HOUSEHOLDS.forEach(function(H){updateCropInstances(H);});}
  hhHud+=dt;
  if(hhHud>0.45){hhHud=0;refreshHUD();}
}
requestAnimationFrame(thirstsLoop);
refreshHUD();

document.getElementById("resetBtn").addEventListener("click",function(){
  HOUSEHOLDS.forEach(function(H){
    H.growth=0.48;H.harvests=0;H.inBand=0;H.elapsed=0;H.floods=0;H.stars=0;
    H.state="thirsty";H.doorState="dry";H.sandbagT=0;
    updateCropInstances(H);updateSandbags(H);
  });
  refreshHUD();
});

// verification handle
window.__thirsts={
  households:HOUSEHOLDS,
  state:function(){
    return HOUSEHOLDS.map(function(H){
      return {id:H.id,moisture:+H.moisture.toFixed(3),avgDepth:+H.avgDepth.toFixed(3),
        state:H.state,door:H.doorState,growth:+H.growth.toFixed(3),
        harvests:H.harvests,stars:H.stars,inBand:Math.round(H.inBand),
        patch:H.patch,burrow:H.burrow,terrace:H.terrace,
        animalLoaded:!!H.animalMesh,burrowLoaded:!!H.burrowMesh,
        cropsLoaded:H.cropMeshes.length>0};
    });
  },
  tick:function(dt){HOUSEHOLDS.forEach(function(H){updateHousehold(H,dt,performance.now()/1000);});refreshHUD();},
  focus:function(i){
    var H=HOUSEHOLDS[i];
    camGoal={tx:(H.burrow.x+H.patch.x)/2,tz:(H.burrow.z+H.patch.z)/2,
             ty:H.terrace+0.6,dist:24};
  }
};
