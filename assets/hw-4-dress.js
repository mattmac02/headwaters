// ---------- Blender dressing: pines, rocks, bushes, logs, grass ----------
// Every visible asset here is generated in Blender headless
// (assets-src/gen_assets.py) and instanced where repeated.
var dressLoader=new THREE.GLTFLoader();
window.__templates={};
function loadTemplate(name){
  return new Promise(function(resolve,reject){
    dressLoader.load(hwAsset("assets/models/"+name+".glb"),function(g){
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
        sh.vertexShader="uniform float uTime;uniform vec2 uWind;\n"+sh.vertexShader.replace("#include <begin_vertex>",
          "#include <begin_vertex>\n"+
          "#ifdef USE_INSTANCING\n"+
          " vec2 ipos=vec2(instanceMatrix[3][0],instanceMatrix[3][2]);\n"+
          // travelling gust wave along the shared wind direction,
          // plus a small per-plant flutter so it never moves as one
          " float gph=dot(ipos,uWind)*0.32-uTime*2.3;\n"+
          " float gust=(0.55+0.45*sin(gph))*(0.7+0.3*sin(gph*0.37+1.7));\n"+
          " float flutter=sin(uTime*3.1+ipos.x*1.7+ipos.y*2.3)*0.18;\n"+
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
  instancedGLB(root,scatter(LOWPOWER?26:52,13,2.2,3.6,-0.15),{sway:true,swayAmp:0.011});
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
  instancedGLB(root,scatter(LOWPOWER?22:44,10.5,0.5,0.85,-0.08),{sway:true,swayAmp:0.035});
}).catch(function(e){console.warn(e);});
loadTemplate("log").then(function(root){
  instancedGLB(root,scatter(7,11,0.5,0.7,-0.06));
}).catch(function(e){console.warn(e);});
loadTemplate("stump").then(function(root){
  instancedGLB(root,scatter(LOWPOWER?5:9,11,0.8,1.4,-0.04));
}).catch(function(e){console.warn(e);});

// flower tufts in the open valley, clear of patches and the gully
loadTemplate("flower").then(function(root){
  var spots=[],guard=0,count=LOWPOWER?55:110;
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
  instancedGLB(root,spots,{shadow:false,sway:true,swayAmp:0.09});
}).catch(function(e){console.warn(e);});

// reeds where the water is shallow: pond edge, spring pool, stream banks
loadTemplate("reed").then(function(root){
  var spots=[],guard=0,count=LOWPOWER?45:90;
  while(spots.length<count&&guard++<count*80){
    var x=(rnd()*2-1)*26,z=-26+rnd()*54;
    var dep=depthAt(x,z);
    if(dep<0.008||dep>0.16)continue;
    if(window.__patchSpots&&window.__patchSpots.some(function(s){return Math.hypot(x-s[0],z-s[1])<s[2]-0.5;}))continue;
    spots.push([x,terrainAt(x,z)-0.04,z,rnd()*6.28,0.8+rnd()*0.5,0.9+rnd()*0.3]);
  }
  instancedGLB(root,spots,{shadow:false,sway:true,swayAmp:0.1});
}).catch(function(e){console.warn(e);});

// ---------- grass tufts (Blender blades, instanced, wind sway) ----------
var grassUniforms={uTime:{value:0},uWind:{value:new THREE.Vector2(window.__wind.x,window.__wind.z)}};
loadTemplate("grass").then(function(root){
  var coarse=window.matchMedia&&window.matchMedia("(pointer:coarse)").matches;
  var COUNT=LOWPOWER?950:coarse?1500:2600;
  var spots=[],guard=0;
  window.__grassBase=[];
  while(spots.length<COUNT&&guard++<COUNT*30){
    var x=(rnd()*2-1)*29,z=(rnd()*2-1)*29;
    if(rnd()<Math.pow(Math.hypot(x,z)/34,2)*0.6)continue; // denser near the play valley
    var y=terrainAt(x,z);
    if(y>9.5||depthAt(x,z)>0.02)continue;
    if(Math.abs(x-gullyX(z))<1.6&&z<15)continue;
    if(window.__patchSpots&&window.__patchSpots.some(function(s){return Math.hypot(x-s[0],z-s[1])<s[2]-0.6;}))continue;
    var sl=Math.hypot(terrainAt(x+1,z)-y,terrainAt(x,z+1)-y);
    if(sl>0.85)continue;
    var s=1.18+rnd()*0.85;
    spots.push([x,y-0.03,z,rnd()*Math.PI,s,0.85+rnd()*0.5]);
    window.__grassBase.push([x,y,z,s]);
  }
  var meshes=instancedGLB(root,spots,{shadow:false,sway:true,swayAmp:0.1});
  window.__grassMesh=meshes[0];
}).catch(function(e){console.warn(e);});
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
function refreshGrass(){
  var im=window.__grassMesh,base=window.__grassBase;
  if(!im||!base)return;
  var o=new THREE.Object3D();
  for(var k=0;k<base.length;k++){
    var b=base[k],y=terrainAt(b[0],b[2]);
    var alive=Math.abs(y-b[1])<0.4&&depthAt(b[0],b[2])<0.06&&
      !(window.__patchSpots&&window.__patchSpots.some(function(s){return Math.hypot(b[0]-s[0],b[2]-s[1])<s[2]-0.6;}));
    var pd=pathDist(b[0],b[2]);
    var flat=pd<0.85?0.22+pd*0.5:1;      // trodden flat along paths
    o.position.set(b[0],y-0.03,b[2]);o.rotation.set(0,k*1.7,0);
    var s=alive?b[3]:0.0001;
    o.scale.set(s,s*flat,s);o.updateMatrix();
    im.setMatrixAt(k,o.matrix);
    // lusher and greener in moist soil, paler straw where dry
    var moist=wet[idxAt(b[0],b[2])];
    var v=0.82+hash2(k,41)*0.4;
    _grassC.setRGB(
      v*lerp(1.18,0.72,moist),
      v*lerp(1.02,1.18,moist),
      v*lerp(0.62,0.78,moist));
    im.setColorAt(k,_grassC);
  }
  im.instanceMatrix.needsUpdate=true;
  if(im.instanceColor)im.instanceColor.needsUpdate=true;
}
