// ---------- Blender dressing: pines, rocks, bushes, logs, grass ----------
// Every visible asset here is generated in Blender headless
// (assets-src/gen_assets.py) and instanced where repeated.
var dressLoader=new THREE.GLTFLoader();
window.__templates={};
function loadTemplate(name){
  return new Promise(function(resolve,reject){
    dressLoader.load(hwAsset("assets/models/"+name+".glb"),function(g){
      fixVertexColors(g.scene);
      window.__templates[name]=g.scene;
      resolve(g.scene);
    },undefined,reject);
  });
}
function instancedGLB(root,transforms,opts){
  opts=opts||{};
  root.updateMatrixWorld(true);
  var meshes=[];
  root.traverse(function(o){
    if(!o.isMesh)return;
    var mat=o.material.clone();
    mat.envMapIntensity=0.16;
    if(opts.grassGlow&&mat.emissive){mat.emissive=new THREE.Color(0x2e521c);mat.emissiveIntensity=0.6;}
    if(opts.sway){
      var amp=(opts.swayAmp||0.1).toFixed(3);
      mat.onBeforeCompile=function(sh){
        sh.uniforms.uTime=grassUniforms.uTime;
        sh.uniforms.uWind=grassUniforms.uWind;
        sh.uniforms.uWindStrength=grassUniforms.uWindStrength;
        sh.vertexShader="uniform float uTime;uniform vec2 uWind;uniform float uWindStrength;\n"+sh.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\n"+
          "#ifdef USE_INSTANCING\n"+
          " vec2 ipos=vec2(instanceMatrix[3][0],instanceMatrix[3][2]);\n"+
          // shared gust field (hw-2 __gust): sharp travelling fronts
          // plus per-plant flutter so it never moves as one sheet
          " float gph=dot(ipos,uWind)*0.32-uTime*2.3;\n"+
          " float gust=(0.16+pow(0.5+0.5*sin(gph),1.7)*1.05)*(0.65+0.35*sin(gph*0.37+1.7))*uWindStrength;\n"+
          " float flutter=sin(uTime*3.1+ipos.x*1.7+ipos.y*2.3)*0.14;\n"+
          " float bend=pow(max(position.y,0.0),1.6)*"+amp+"*(gust+flutter);\n"+
          " transformed.x+=uWind.x*bend;transformed.z+=uWind.y*bend;\n"+
          " transformed.y-=bend*bend*0.35;\n"+
          (opts.fade?
          " float camD=distance(cameraPosition,vec3(instanceMatrix[3][0],instanceMatrix[3][1],instanceMatrix[3][2]));\n"+
          " transformed.y*=clamp(1.7-camD/42.0,0.0,1.0);\n":"")+
          "#endif");
      };
    }
    var im=new THREE.InstancedMesh(o.geometry,mat,transforms.length);
    var obj=new THREE.Object3D(),m=new THREE.Matrix4();
    transforms.forEach(function(tr,i){
      obj.position.set(tr[0],tr[1],tr[2]);
      obj.rotation.set(0,tr[3],0);
      obj.scale.set(tr[4],tr[4]*(tr[5]||1),tr[4]);
      obj.updateMatrix();
      m.multiplyMatrices(obj.matrix,o.matrixWorld);
      im.setMatrixAt(i,m);
      if(opts.tint)im.setColorAt(i,opts.tint(i,tr));
    });
    im.instanceMatrix.needsUpdate=true;
    if(im.instanceColor)im.instanceColor.needsUpdate=true;
    im.castShadow=opts.shadow!==false;
    im.receiveShadow=true;
    scene.add(im);
    meshes.push(im);
  });
  return meshes;
}
function valleySpot(minSide){
  for(var tries=0;tries<60;tries++){
    var x=(rnd()*2-1)*30,z=(rnd()*2-1)*30;
    if(Math.abs(x)<minSide&&z>-26&&z<24)continue;             // keep the play valley open
    if(Math.hypot(x-SPRING.x,z-SPRING.z)<6)continue;
    if(Math.abs(x-gullyX(z))<3&&z<16)continue;
    if(window.__patchSpots&&window.__patchSpots.some(function(s){return Math.hypot(x-s[0],z-s[1])<s[2];}))continue;
    var y=terrainAt(x,z);
    var sl=Math.hypot(terrainAt(x+1,z)-y,terrainAt(x,z+1)-y);
    if(sl>1.5)continue;
    return [x,y,z];
  }
  return null;
}
function scatter(count,minSide,sMin,sMax,yOff){
  var out=[];
  for(var k=0;k<count;k++){
    var s=valleySpot(minSide);if(!s)continue;
    out.push([s[0],s[1]+yOff,s[2],rnd()*Math.PI*2,sMin+rnd()*(sMax-sMin),0.9+rnd()*0.25]);
  }
  return out;
}

loadTemplate("pine").then(function(root){
  instancedGLB(root,scatter(LOWPOWER?26:52,13,2.2,3.6,-0.15),{sway:true,swayAmp:0.02});
}).catch(function(e){console.warn(e);});
loadTemplate("rock").then(function(root){
  var spots=scatter(LOWPOWER?24:46,9,0.7,2.1,-0.18);
  // a ring of boulders cradling the spring
  for(var k=0;k<9;k++){
    var a=k/9*Math.PI*2+0.35;
    if(a>0.6&&a<2.2)continue;                                  // leave the outflow gap
    var x=SPRING.x+Math.cos(a)*4.4,z=SPRING.z+Math.sin(a)*4.4;
    spots.push([x,terrainAt(x,z)-0.22,z,rnd()*6.28,1.1+rnd()*0.9,0.9]);
  }
  instancedGLB(root,spots);
}).catch(function(e){console.warn(e);});
loadTemplate("bush").then(function(root){
  instancedGLB(root,scatter(LOWPOWER?22:44,10.5,0.5,0.85,-0.08),{sway:true,swayAmp:0.05});
}).catch(function(e){console.warn(e);});
loadTemplate("log").then(function(root){
  instancedGLB(root,scatter(7,11,0.5,0.7,-0.06));
}).catch(function(e){console.warn(e);});
loadTemplate("stump").then(function(root){
  instancedGLB(root,scatter(LOWPOWER?5:9,11,0.8,1.4,-0.04));
}).catch(function(e){console.warn(e);});

// flower tufts in the open valley, clear of patches and the gully
loadTemplate("flower").then(function(root){
  var spots=[],guard=0,count=LOWPOWER?60:130;
  while(spots.length<count&&guard++<count*40){
    var x=(rnd()*2-1)*27,z=(rnd()*2-1)*27;
    var y=terrainAt(x,z);
    if(y>9||depthAt(x,z)>0.02)continue;
    if(Math.abs(x-gullyX(z))<1.8&&z<15)continue;
    if(window.__patchSpots&&window.__patchSpots.some(function(s){return Math.hypot(x-s[0],z-s[1])<s[2];}))continue;
    var sl=Math.hypot(terrainAt(x+1,z)-y,terrainAt(x,z+1)-y);
    if(sl>0.8)continue;
    spots.push([x,y-0.02,z,rnd()*6.28,0.85+rnd()*0.55,1]);
  }
  instancedGLB(root,spots,{shadow:false,sway:true,swayAmp:0.13});
}).catch(function(e){console.warn(e);});

// reeds where the water is shallow: pond edge, spring pool, stream banks
loadTemplate("reed").then(function(root){
  var spots=[],guard=0,count=LOWPOWER?60:160;
  while(spots.length<count&&guard++<count*80){
    var x=(rnd()*2-1)*26,z=-26+rnd()*54;
    var dep=depthAt(x,z);
    if(dep<0.008||dep>0.16)continue;
    if(window.__patchSpots&&window.__patchSpots.some(function(s){return Math.hypot(x-s[0],z-s[1])<s[2]-0.5;}))continue;
    spots.push([x,terrainAt(x,z)-0.04,z,rnd()*6.28,0.8+rnd()*0.5,0.9+rnd()*0.3]);
  }
  instancedGLB(root,spots,{shadow:false,sway:true,swayAmp:0.16});
}).catch(function(e){console.warn(e);});

// ---------- grass: dense instanced meadow (R5.1) ----------
// Blender tuft (assets-src/gen_assets.py build_grass): 15 wide
// tapered blades, 60 tris, bright root-to-tip vertex gradient.
// Thousands of instances with a cheap custom shader instead of
// MeshStandardMaterial: gust bend with recovery flutter, backlit
// translucency at golden hour, gust-front silvering, seasonal
// tint, exp2 fog matched to the scene. Placement clumps by noise
// and concentrates in the play valley with distance falloff;
// ground colour sits at blade-root value so gaps read as sward.
var grassUniforms={
  uTime:{value:0},
  uWind:{value:new THREE.Vector2(window.__wind.x,window.__wind.z)},
  uWindStrength:{value:1},
  uSunDir:{value:SUN_DIR},
  uSunTint:{value:new THREE.Color(1,0.92,0.8)},
  uSeasonTint:{value:new THREE.Color(0.98,1.0,0.8)},
  uFogColor:{value:new THREE.Color(0xd9c4a3)},
  uFogDensity:{value:0.0042}
};
window.__setGrassTint=function(t){
  grassUniforms.uSeasonTint.value.setRGB(t[0],t[1],t[2]);
};
window.__syncGrassEnv=function(){
  grassUniforms.uWindStrength.value=window.__wind?window.__wind.strength:1;
  grassUniforms.uFogColor.value.copy(scene.fog.color);
  grassUniforms.uFogDensity.value=scene.fog.density;
  var k=Math.min(sun.intensity/2.5,1.15);
  grassUniforms.uSunTint.value.copy(sun.color).multiplyScalar(k);
};
function makeGrassMaterial(){
  return new THREE.ShaderMaterial({
    uniforms:grassUniforms,
    vertexColors:true,
    side:THREE.DoubleSide,
    vertexShader:[
      "uniform float uTime;uniform vec2 uWind;uniform float uWindStrength;",
      "varying vec3 vCol;varying float vH;varying float vGust;varying vec3 vWp;",
      "void main(){",
      " vCol=color;",
      " #ifdef USE_INSTANCING_COLOR",
      "  vCol*=instanceColor;",
      " #endif",
      " vec3 pos=position;",
      " float hF=clamp(pos.y/0.78,0.0,1.0);",
      " vH=hF;",
      " vec4 iOrigin=instanceMatrix*vec4(0.0,0.0,0.0,1.0);",
      " vec2 ipos=iOrigin.xz;",
      // shared gust field: sharp front, slower swell, recovery behind
      " float gph=dot(ipos,uWind)*0.32-uTime*2.3;",
      " float front=pow(0.5+0.5*sin(gph),1.7);",
      " float gust=(0.16+front*1.05)*(0.65+0.35*sin(gph*0.37+1.7))*uWindStrength;",
      " vGust=front*uWindStrength;",
      " float hash=fract(sin(dot(ipos,vec2(12.9898,78.233)))*43758.5453);",
      " float flutter=sin(uTime*(2.6+hash*1.8)+hash*39.0)*0.10*(0.4+front);",
      " float bendW=hF*hF*(3.0-2.0*hF);",
      " vec2 wdir=normalize(uWind);",
      " vec2 perp=vec2(-wdir.y,wdir.x);",
      // distance falloff: far tufts shrink into the ground texture
      " float camD=distance(cameraPosition,iOrigin.xyz);",
      " float shrink=1.0-smoothstep(70.0,96.0,camD)*0.85;",
      " pos.y*=shrink;",
      " vec4 wp=instanceMatrix*vec4(pos,1.0);",
      " float bend=bendW*(gust*0.30+flutter*0.35)*shrink;",
      " wp.xz+=wdir*bend+perp*(flutter*bendW*0.5);",
      " wp.y-=bend*bend*0.55;",
      " vWp=wp.xyz;",
      " gl_Position=projectionMatrix*viewMatrix*wp;",
      "}"
    ].join("\n"),
    fragmentShader:[
      "uniform vec3 uSunDir;uniform vec3 uSunTint;uniform vec3 uSeasonTint;",
      "uniform vec3 uFogColor;uniform float uFogDensity;",
      "varying vec3 vCol;varying float vH;varying float vGust;varying vec3 vWp;",
      "void main(){",
      " vec3 albedo=vCol*vec3(0.21,0.43,0.17)*uSeasonTint;",
      // hemisphere light: shaded roots, sunlit tips
      " vec3 col=albedo*mix(vec3(0.52,0.58,0.55),vec3(1.06,1.04,0.96)*uSunTint,vH);",
      " col*=0.78+0.22*vH;",
      // gust silvering: the front pales the tips as it crosses,
      // so wind alignment reads even in a still frame
      " col=mix(col,col*vec3(1.34,1.3,0.92)+vec3(0.045,0.04,0.008),vGust*vH*0.55);",
      // backlit translucency looking into the golden-hour sun
      " vec3 viewDir=normalize(cameraPosition-vWp);",
      " float back=pow(max(dot(-viewDir,uSunDir),0.0),4.0);",
      " col+=vec3(1.0,0.6,0.24)*back*(0.1+0.5*vH)*uSunTint;",
      " float fogF=1.0-exp(-uFogDensity*uFogDensity*dot(cameraPosition-vWp,cameraPosition-vWp));",
      " col=mix(col,uFogColor,clamp(fogF,0.0,1.0));",
      " gl_FragColor=vec4(col,1.0);",
      " #include <tonemapping_fragment>",
      " #include <colorspace_fragment>",
      "}"
    ].join("\n")
  });
}
var _grassC=new THREE.Color();
function pathDist(x,z){
  var best=1e9;
  for(var i=0;i<PATH_SEGS.length;i++){
    var s=PATH_SEGS[i],baX=s[2]-s[0],baZ=s[3]-s[1];
    var t=clamp(((x-s[0])*baX+(z-s[1])*baZ)/Math.max(baX*baX+baZ*baZ,0.001),0,1);
    best=Math.min(best,Math.hypot(x-(s[0]+baX*t),z-(s[1]+baZ*t)));
  }
  return best;
}
loadTemplate("grass").then(function(root){
  var coarse=window.matchMedia&&window.matchMedia("(pointer:coarse)").matches;
  var COUNT=LOWPOWER?1700:coarse?4600:8200;
  var override=/[?&]grass=(\d+)/.exec(location.search);
  if(override)COUNT=Math.min(parseInt(override[1],10),16000);
  var base=[],guard=0;
  while(base.length<COUNT&&guard++<COUNT*40){
    var x,z;
    if(rnd()<0.74){
      // play valley: radial falloff keeps density where play happens
      var a=rnd()*Math.PI*2,r=27.5*Math.pow(rnd(),0.58);
      x=Math.cos(a)*r*1.02;z=Math.sin(a)*r*1.08-1;
    }else{
      x=(rnd()*2-1)*29.5;z=(rnd()*2-1)*29.5;
    }
    // organic clumping: meadow grows in drifts, not uniform scatter
    var clump=fbm(x*0.16+9,z*0.16+3);
    if(rnd()>clamp((clump-0.16)*2.0,0.05,1))continue;
    var y=terrainAt(x,z);
    if(y>10.2||depthAt(x,z)>0.03)continue;
    var dg=Math.abs(x-gullyX(z));
    if(dg<1.05&&z<15)continue;                       // keep the channel open
    if(window.__patchSpots&&window.__patchSpots.some(function(s){return Math.hypot(x-s[0],z-s[1])<s[2]-0.45;}))continue;
    var sl=Math.hypot(terrainAt(x+1,z)-y,terrainAt(x,z+1)-y);
    if(sl>0.55&&rnd()<(sl-0.55)*1.4)continue;        // thin out on steep faces
    if(sl>1.25)continue;
    var pd=pathDist(x,z);
    if(pd<0.5&&rnd()<0.88)continue;                  // worn path centre stays bare
    var bank=(dg<2.7&&z<15)?1.22:1;                 // lusher, taller on banks
    var s=(1.0+rnd()*0.55)*bank;
    var hs=(0.72+rnd()*0.38)*bank;
    base.push([x,y,z,s,hs,rnd()*Math.PI*2]);
  }
  window.__grassBase=base;
  var geo=null;
  root.updateMatrixWorld(true);
  root.traverse(function(o){if(o.isMesh&&!geo)geo=o.geometry;});
  var im=new THREE.InstancedMesh(geo,makeGrassMaterial(),base.length);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled=false;
  im.castShadow=false;im.receiveShadow=false;
  scene.add(im);
  window.__grassMesh=im;
  window.__grassStats={count:base.length,trisPerTuft:60,
    tier:LOWPOWER?"low":coarse?"coarse":"desktop"};
  refreshGrass();
  if(window.__syncGrassEnv)window.__syncGrassEnv();
}).catch(function(e){console.warn(e);});
function refreshGrass(){
  var im=window.__grassMesh,base=window.__grassBase;
  if(!im||!base)return;
  var o=new THREE.Object3D();
  for(var k=0;k<base.length;k++){
    var b=base[k],y=terrainAt(b[0],b[2]);
    var alive=Math.abs(y-b[1])<0.4&&depthAt(b[0],b[2])<0.06&&
      !(window.__patchSpots&&window.__patchSpots.some(function(s){return Math.hypot(b[0]-s[0],b[2]-s[1])<s[2]-0.45;}));
    var pd=pathDist(b[0],b[2]);
    var flat=pd<0.95?0.2+pd*0.62:1;      // trodden flat along paths
    o.position.set(b[0],y-0.03,b[2]);o.rotation.set(0,b[5],0);
    var s=alive?b[3]:0.0001;
    o.scale.set(s,s*b[4]*flat,s);o.updateMatrix();
    im.setMatrixAt(k,o.matrix);
    // per-instance hue: lush green in moist soil, pale straw where
    // dry, with hash variation so no two drifts match
    var moist=Math.max(wet[idxAt(b[0],b[2])],fieldAt(NF_MOIST,b[0],b[2])*0.8);
    var v=0.82+hash2(k,41)*0.38;
    _grassC.setRGB(
      v*lerp(1.0,0.7,moist),
      v*lerp(1.0,1.16,moist),
      v*lerp(0.8,0.88,moist));
    im.setColorAt(k,_grassC);
  }
  im.instanceMatrix.needsUpdate=true;
  if(im.instanceColor)im.instanceColor.needsUpdate=true;
}
