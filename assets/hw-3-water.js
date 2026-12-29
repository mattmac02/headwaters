// ---------- water surface ----------
var simData=new Float32Array(N*N*4);
var simTex=new THREE.DataTexture(simData,N,N,THREE.RGBAFormat,THREE.FloatType);
simTex.magFilter=THREE.NearestFilter;simTex.minFilter=THREE.NearestFilter; // manual bilinear in shader: FloatType linear filtering is unsupported on many GPUs and three silently falls back to nearest, which showed as square cells
simTex.wrapS=simTex.wrapT=THREE.ClampToEdgeWrapping;
simTex.needsUpdate=true;
function pushSimTexture(){
  for(var k=0;k<N*N;k++){
    simData[k*4]=h[k];simData[k*4+1]=d[k];
    simData[k*4+2]=velX[k];simData[k*4+3]=velZ[k];
  }
  simTex.needsUpdate=true;
}
pushSimTexture();
if(typeof terrainUniforms!=="undefined"&&terrainUniforms.uSimT)terrainUniforms.uSimT.value=simTex;

// R3.2: water colour is teal by construction. The base body colour is a
// depth gradient computed without the refraction buffer; refraction only
// blends in a capped amount of tinted detail, and every sample is
// sanitised and clamped so no GPU path can blow the water out to white.
// ?water=fallback forces the no-refraction path for testing.
// No reversed smoothstep anywhere below: GLSL ES leaves edge0>=edge1
// undefined, and iOS WebKit is exactly where that bites.
//
// R3.3: the water actually moves. R3.2 advected detail at roughly a
// tenth of sim velocity, sim velocity in the gentle stream is only a
// few cm/s, and the contrast caps flattened what little motion there
// was, so the surface read frozen. Now detail, streaks and foam ride
// a dual-phase flow map along the sim velocity plus the downhill
// surface gradient (so a dug channel runs the way it slopes), at a
// display speed mapped for readability from lazy creek to rush.
// Colour caps from R3.2 all stay; motion comes from pattern travel,
// normal strength and streak contrast inside the teal budget.
var WATER_FALLBACK=location.search.indexOf("water=fallback")>=0;
var rtScale=LOWPOWER?0.35:0.5;
var sceneRT=new THREE.WebGLRenderTarget(2,2,{type:THREE.HalfFloatType});
sceneRT.texture.colorSpace=THREE.NoColorSpace; // linear HDR buffer, no gamma round trip
sceneRT.texture.minFilter=THREE.LinearFilter;
sceneRT.texture.magFilter=THREE.LinearFilter;
sceneRT.texture.generateMipmaps=false;
function sizeRT(){
  sceneRT.setSize(Math.max(2,Math.floor(innerWidth*PR*rtScale)),
                  Math.max(2,Math.floor(innerHeight*PR*rtScale)));
}
sizeRT();

var waterUniforms={
  uSim:{value:simTex},
  uScene:{value:sceneRT.texture},
  uTime:{value:0},
  uSunDir:{value:SUN_DIR},
  uCamPos:{value:camera.position},
  uRes:{value:new THREE.Vector2(innerWidth*PR,innerHeight*PR)},
  uRain:{value:0},
  uSpringQ:{value:0.44},
  uDebug:{value:location.search.indexOf("water=debug")>=0?1:0},
  uRefract:{value:(!WATER_FALLBACK&&!LOWPOWER&&(renderer.extensions.has("EXT_color_buffer_float")||renderer.extensions.has("EXT_color_buffer_half_float")))?1:0}
};
var waterGeo=new THREE.PlaneGeometry(SIZE,SIZE,N-1,N-1);
waterGeo.rotateX(-Math.PI/2);
var waterMat=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,fog:false,
  defines:LOWPOWER?{HW_LOW:1}:{},
  uniforms:waterUniforms,
  vertexShader:[
    "uniform sampler2D uSim;uniform float uTime;uniform float uRain;uniform float uSpringQ;",
    "varying vec3 vWp;varying float vDepth;varying vec2 vVel;varying vec3 vNrm;varying vec2 vUv;varying float vShear;",
    "vec4 simBilinear(vec2 uv){",
 " vec2 g=uv*128.0-0.5;vec2 i=floor(g);vec2 f=g-i;",
 " vec2 t00=(i+0.5)/128.0;",
 " vec4 a=texture2D(uSim,t00);vec4 b=texture2D(uSim,t00+vec2(1.0/128.0,0.0));",
 " vec4 c=texture2D(uSim,t00+vec2(0.0,1.0/128.0));vec4 d4=texture2D(uSim,t00+vec2(1.0/128.0,1.0/128.0));",
 " return mix(mix(a,b,f.x),mix(c,d4,f.x),f.y);}",
 "float surfY(vec2 uv){vec4 s=simBilinear(uv);return s.r+s.g;}",
    "void main(){",
    " vec2 uv2=vec2(uv.x,1.0-uv.y);",   // plane UV v runs opposite the sim rows
    " vUv=uv2;",
    " vec4 s=simBilinear(uv2);",
    " vDepth=s.g;vVel=s.ba;",
    " vec3 p=position;",
    " float y=s.r+s.g;",
    " y-= (1.0-smoothstep(0.0,0.2,s.g))*0.035;",            // tuck the feather edge under the shore, wide and gentle
    " float spd=length(s.ba);",
    // gentle chop on calm pools; sim height stays authoritative
    " float calm=(1.0-smoothstep(0.12,0.55,spd))*smoothstep(0.18,0.5,s.g);",
    " float chopAmp=0.016*(0.55+uRain*1.5)*calm;",
    " y+=sin(dot(p.xz,vec2(1.15,0.62))+uTime*1.9)*chopAmp;",
    " y+=sin(dot(p.xz,vec2(-0.7,1.5))+uTime*2.6)*chopAmp*0.65;",
    " y+=sin(dot(p.xz,vec2(2.3,-1.1))-uTime*3.4)*chopAmp*0.4;",
    // wavelets travelling downstream on moving water, faster as it hurries
    " vec2 fdir=s.ba/max(spd,0.001);",
    " float runAmp=0.014*smoothstep(0.06,0.6,spd)*smoothstep(0.05,0.3,s.g);",
    " y+=sin(dot(p.xz,fdir)*2.6-uTime*(2.2+spd*3.2))*runAmp;",
    " y+=sin(dot(p.xz,fdir)*5.1-uTime*(3.4+spd*4.5)+1.7)*runAmp*0.55;",
    // the spring breathes: rings roll out of the source pool
    " float sd=length(p.xz-vec2(-6.0,-23.5));",
    " y+=sin(sd*5.5-uTime*5.2)*0.02*exp(-sd*0.42)*clamp(uSpringQ*2.2,0.0,1.0)*smoothstep(0.05,0.3,s.g);",
    " p.y=y;",
    " float e=1.0/128.0;",
    " float hx=surfY(uv2+vec2(e,0.0))-surfY(uv2-vec2(e,0.0));",
    " float hz=surfY(uv2+vec2(0.0,e))-surfY(uv2-vec2(0.0,e));",
    " vNrm=normalize(vec3(-hx/(2.0*0.5),1.0,-hz/(2.0*0.5)));",
    // velocity shear across neighbours: eddies behind rocks and dam edges foam here
    " vec2 vx1=simBilinear(uv2+vec2(e,0.0)).ba, vx0=simBilinear(uv2-vec2(e,0.0)).ba;",
    " vec2 vz1=simBilinear(uv2+vec2(0.0,e)).ba, vz0=simBilinear(uv2-vec2(0.0,e)).ba;",
    " vShear=length(vx1-vx0)+length(vz1-vz0);",
    " vec4 wp=modelMatrix*vec4(p,1.0);",
    " vWp=wp.xyz;",
    " gl_Position=projectionMatrix*viewMatrix*wp;",
    "}"
  ].join("\n"),
  fragmentShader:[
    "precision highp float;",
    "uniform sampler2D uScene;uniform float uTime;uniform vec3 uSunDir;",
    "uniform vec3 uCamPos;uniform vec2 uRes;uniform float uRain;uniform float uRefract;uniform float uSpringQ;uniform float uDebug;",
    "varying vec3 vWp;varying float vDepth;varying vec2 vVel;varying vec3 vNrm;varying vec2 vUv;varying float vShear;",
    "uniform sampler2D uSim;",
    "vec4 simBilinearF(vec2 uv){",
    " vec2 g=uv*128.0-0.5;vec2 i=floor(g);vec2 f=g-i;",
    " vec2 t00=(i+0.5)/128.0;",
    " vec4 a=texture2D(uSim,t00);vec4 b=texture2D(uSim,t00+vec2(1.0/128.0,0.0));",
    " vec4 c=texture2D(uSim,t00+vec2(0.0,1.0/128.0));vec4 d4=texture2D(uSim,t00+vec2(1.0/128.0,1.0/128.0));",
    " return mix(mix(a,b,f.x),mix(c,d4,f.x),f.y);}",
    "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}",
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.0-2.0*f);",
    " return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}",
    // advected detail heightfield: coarse body plus a finer octave
    "float detailH(vec2 q){return noise(q*1.5)*0.62+noise(q*3.9+17.3)*0.38;}",
    // streaks stretched along the flow: long ribbons, narrow across
    "float streakP(vec2 q,vec2 dir,vec2 perp){",
    " return noise(vec2(dot(q,dir)*0.55,dot(q,perp)*2.6))*0.68",
    "       +noise(vec2(dot(q,dir)*1.35+7.0,dot(q,perp)*5.4))*0.32;}",
    "vec3 skyColor(vec3 dir){",
    " float y=clamp(dir.y,0.0,1.0);",
    " vec3 col=mix(vec3(0.42,0.44,0.36),vec3(0.30,0.46,0.52),smoothstep(0.0,0.28,y));",
    " col=mix(col,vec3(0.10,0.26,0.44),smoothstep(0.25,0.8,y));",
    " float s=max(dot(dir,uSunDir),0.0);",
    " col+=vec3(0.55,0.34,0.16)*pow(s,10.0)*0.22;",
    " return col;}",
    "void main(){",
    " vec4 simF=simBilinearF(vUv);",
    // wide gaussian-ish blur of depth (about two sim cells): the shoreline
    // mask, foam and alpha all read this, never the raw cell depth, so the
    // water silhouette cannot trace square sim cells. Axial taps are kept
    // whole so the surface gradient can steer the flow map downhill.
    " vec4 sx1=simBilinearF(vUv+vec2(0.016,0.0)),sx0=simBilinearF(vUv-vec2(0.016,0.0));",
    " vec4 sz1=simBilinearF(vUv+vec2(0.0,0.016)),sz0=simBilinearF(vUv-vec2(0.0,0.016));",
    " float depthSoft=simF.g*0.20+(sx1.g+sx0.g+sz1.g+sz0.g)*0.11",
    "  +(simBilinearF(vUv+vec2(0.016,0.016)).g+simBilinearF(vUv-vec2(0.016,0.016)).g",
    "   +simBilinearF(vUv+vec2(0.016,-0.016)).g+simBilinearF(vUv-vec2(0.016,-0.016)).g)*0.09;",
    " if(!(depthSoft>=0.0)||depthSoft>20.0)depthSoft=0.0;",
    " float depth=simF.g;",
    " if(!(depth>=0.0)||depth>20.0)depth=0.0;",
    // world-space noise breaks the edge line so it never steps cell to cell
    " float edgeDepth=depthSoft+(noise(vWp.xz*2.7)-0.5)*0.032+(noise(vWp.xz*7.3+4.1)-0.5)*0.013;",
    " if(edgeDepth<-0.012&&depth<0.004)discard;",
    " vec2 velF=simF.ba;",
    " float speed=min(length(velF),4.0);",
    " vec3 V=normalize(uCamPos-vWp);",
    // ---- flow direction and readable display speed ----
    // Sim velocity alone is a few cm/s in the gentle stream, far too
    // slow to read. Direction comes from velocity plus the downhill
    // surface gradient, so water runs the way its channel slopes and
    // follows a freshly dug cut; a flat pool behind a dam stays still.
    // Display speed is mapped up for legibility, lazy to rush.
    " vec2 surfGrad=vec2((sx1.r+sx1.g)-(sx0.r+sx0.g),(sz1.r+sz1.g)-(sz0.r+sz0.g))/2.048;",
    " float slopeMag=length(surfGrad);",
    " vec2 flowVec=velF-surfGrad*0.55;",
    " float flowMag=length(flowVec);",
    " vec2 dir=mix(vec2(0.0,1.0),flowVec/max(flowMag,0.0015),step(0.0015,flowMag));",
    " vec2 perp=vec2(-dir.y,dir.x);",
    " float gate=smoothstep(0.008,0.07,flowMag)*smoothstep(0.02,0.10,depth);",
    " float dispSpeed=min(gate*(0.55+speed*1.9+slopeMag*1.2),3.4);",
    " float shearF=vShear*smoothstep(0.04,0.3,depth);",
    " float turb=clamp(shearF*0.9+speed*0.3,0.0,1.0);",
    // eddies: a slowly evolving curl bends the advection behind rocks,
    // logs and dam edges where the shear is high
    " vec2 eddy=vec2(noise(vWp.xz*0.55+vec2(uTime*0.22,-uTime*0.17))-0.5,",
    "                noise(vWp.xz*0.55+7.3+vec2(-uTime*0.19,uTime*0.24))-0.5)*turb*1.15;",
    " vec2 advVel=dir*dispSpeed+eddy*(0.3+0.7*gate)+vec2(0.06,0.035)*(1.0-gate);",
    // ---- dual-phase flow map ----
    // Two copies of the pattern advect downstream half a cycle apart
    // and cross-fade, so features travel at advVel forever with no
    // stretching, no unbounded phase and no visible reset. A spatial
    // jitter keeps the whole valley from pulsing in sync.
    " float cyc=1.15;",
    " float jitter=noise(vWp.xz*0.35)*0.35;",
    " float ph=fract(uTime/cyc+jitter);",
    " float ph2=fract(ph+0.5);",
    " vec2 q0=vWp.xz-advVel*(ph*cyc);",
    " vec2 q1=vWp.xz-advVel*(ph2*cyc);",
    // sharpened weights: one layer clearly leads, so features travel
    // downstream instead of morphing in place between the two copies
    " float w0=pow(sin(3.14159*ph),1.5),w1=pow(sin(3.14159*ph2),1.5);",
    " float wsum=max(w0+w1,0.0001);w0/=wsum;w1/=wsum;",
    " float e=0.16;",
    " float h0=detailH(q0),h1=detailH(q1);",
    " float hMix=h0*w0+h1*w1;",
    " vec2 grad=vec2((detailH(q0+vec2(e,0.0))-h0)*w0+(detailH(q1+vec2(e,0.0))-h1)*w1,",
    "                (detailH(q0+vec2(0.0,e))-h0)*w0+(detailH(q1+vec2(0.0,e))-h1)*w1)/e;",
    " float streak=streakP(q0,dir,perp)*w0+streakP(q1,dir,perp)*w1;",
    " float streakF=smoothstep(0.52,0.86,streak)*gate;",
    " float trough=(1.0-smoothstep(0.16,0.46,streak))*gate;",
    // capillary ripples on calm water: fine wind-scrolled detail so a
    // still pool shimmers instead of sitting like glass
    " vec2 capP=vWp.xz*7.5+vec2(uTime*0.95,uTime*0.58);",
    " float capH=noise(capP);",
    " vec2 capGrad=vec2(noise(capP+vec2(0.55,0.0))-capH,noise(capP+vec2(0.0,0.55))-capH);",
    " float capAmp=mix(0.85,0.30,gate)*(0.75+uRain*0.9);",
    " float detailAmp=0.34+gate*0.28+turb*0.22+uRain*0.18;",
    " vec3 N=normalize(vNrm+vec3(-grad.x,0.0,-grad.y)*detailAmp",
    "                        +vec3(-capGrad.x,0.0,-capGrad.y)*capAmp*0.35);",
    // spring source: rings roll outward and bubbles boil at the vent
    " vec2 springRel=vWp.xz-vec2(-6.0,-23.5);",
    " float springDist=length(springRel);",
    " float springGate=clamp(uSpringQ*1.9,0.0,1.0)*smoothstep(0.03,0.16,depth);",
    " float ring=sin(springDist*7.0-uTime*5.5)*exp(-springDist*0.5)*springGate;",
    " N=normalize(N+vec3(springRel.x,0.0,springRel.y)/max(springDist,0.05)*ring*0.20);",
    " float bub=smoothstep(0.70,0.95,noise(vWp.xz*9.0+vec2(uTime*1.4,-uTime*1.1)))",
    "          *exp(-springDist*0.65)*springGate;",
    // rain rings expanding on calm water
    " if(uRain>0.02){",
    "  vec2 rp=vWp.xz*2.1;vec2 id=floor(rp);",
    "  vec2 centre=vec2(hash(id),hash(id+19.7))*0.7+0.15;",
    "  float rr=length(fract(rp)-centre);",
    "  float phase=fract(uTime*0.65+hash(id+4.2));",
    "  float ringR=(1.0-smoothstep(0.0,0.055,abs(rr-phase*0.42)))*(1.0-phase);",
    "  float calmF=(1.0-smoothstep(0.15,0.7,speed))*smoothstep(0.03,0.2,depth);",
    "  N=normalize(N+vec3(fract(rp).x-centre.x,0.0,fract(rp).y-centre.y)*ringR*uRain*calmF*0.55);",
    " }",
    " if(uDebug>0.5){gl_FragColor=vec4(gate,dispSpeed/3.4,streak,1.0);",
    "  #include <tonemapping_fragment>",
    "  #include <colorspace_fragment>",
    "  return;}",
    // Body colour first, teal by construction: a depth gradient that owes
    // nothing to the refraction buffer. Shallow turquoise, mid teal, deep
    // blue-green. The advected detail and travelling streaks modulate it
    // strongly enough to read as motion from spawn distance, inside the
    // same caps, so fallback mode moves exactly like refraction mode.
    " float deepF=smoothstep(0.35,1.5,depth);",
    " vec3 base=mix(vec3(0.016,0.34,0.30),vec3(0.004,0.20,0.22),smoothstep(0.03,0.45,depth));",
    // shoreline water is darker teal, so the translucent feather over pale
    // sand never blends up to a white fringe
    " base=mix(vec3(0.002,0.15,0.16),base,smoothstep(0.008,0.13,edgeDepth));",
    " base=mix(base,vec3(0.001,0.075,0.115),deepF);",
    " base*=0.80+0.40*hMix;",
    " base=mix(base,vec3(0.05,0.46,0.42),streakF*0.46);",
    " base*=1.0-trough*0.20;",
    " base+=vec3(0.01,0.10,0.09)*max(ring,0.0);",
    " base=min(base,vec3(0.30,0.62,0.58));",
    // Refraction only adds capped, tinted detail on top of the teal base.
    // Offset from water IOR 1.33: bend factor (1 - 1/1.33) = 0.248.
    " vec2 suv=gl_FragCoord.xy/uRes;",
    " vec2 refrOff=N.xz*clamp(depth*0.55,0.0,0.35)*0.2*0.248;",
    " vec3 behind=texture2D(uScene,clamp(suv+refrOff,0.001,0.999)).rgb;",
    // sanitise: NaN, infinity or a blown-out buffer all degrade to no detail
    " if(!(behind.r>=0.0&&behind.r<10.0))behind=vec3(0.0);",
    " if(!(behind.g>=0.0&&behind.g<10.0))behind=vec3(0.0);",
    " if(!(behind.b>=0.0&&behind.b<10.0))behind=vec3(0.0);",
    " behind=clamp(behind,vec3(0.0),vec3(1.1));",
    " vec3 absorb=exp(-depth*vec3(2.3,1.0,0.62));",
    " vec3 behindTint=behind*absorb*vec3(0.30,0.66,0.68);",
    // a white, desaturated sample is a blown buffer, not detail: fade it out
    " float bLuma=dot(behind,vec3(0.333));",
    " float bSat=max(behind.r,max(behind.g,behind.b))-min(behind.r,min(behind.g,behind.b));",
    " float blown=smoothstep(0.72,1.02,bLuma)*(1.0-smoothstep(0.04,0.20,bSat));",
    " float refractW=uRefract*mix(0.30,0.10,deepF)*(1.0-blown);",
    " vec3 body=mix(base,behindTint,refractW);",
    " body=min(body,vec3(0.42,0.72,0.68));",
    // fresnel sky reflection, capped hard: grazing angles tint teal-blue,
    // they never mirror a white sky. F0 from IOR 1.33 is 0.0204.
    " vec3 R=reflect(-V,N);R.y=abs(R.y);",
    " float fres=0.0204+0.9796*pow(1.0-max(dot(V,N),0.0),5.0);",
    " vec3 col=mix(body,skyColor(R),clamp(fres*0.5,0.0,0.17));",
    // subsurface wrap: backlit crests glow teal-green, small and capped
    " float backlit=pow(clamp(dot(V,-uSunDir)*0.5+0.5,0.0,1.0),3.0);",
    " float thinSheet=(1.0-smoothstep(0.12,0.85,depth))*clamp(0.35+speed*0.45,0.0,1.0);",
    " col+=vec3(0.03,0.30,0.26)*backlit*thinSheet*0.30;",
    " col=min(col,vec3(0.48,0.78,0.74)); // hard ceiling outside foam and glints",
    // sun glints ride the animated normal: broad sheen plus tight
    // sparkle, both capped, both visibly travelling with the detail
    " vec3 H=normalize(V+uSunDir);",
    " float ndh=max(dot(N,H),0.0);",
    " col+=vec3(1.0,0.72,0.42)*pow(ndh,46.0)*0.075;",
    " float sparkle=pow(ndh,260.0)*(0.55+0.95*noise(vWp.xz*16.0+vec2(uTime*2.6,-uTime*1.9)));",
    " col+=vec3(1.0,0.82,0.55)*min(sparkle,0.55)*0.6;",
    // foam travels: the lace pattern rides the same flow map, so foam
    // born in a chute or behind a rock streaks downstream and fades
    // where the water slows. Thresholds sit inside the sim's real
    // speed range; the old ones needed a flood to show at all.
    " float lace=(noise(q0*2.6)*0.65+noise(q0*7.0+3.1)*0.35)*w0",
    "           +(noise(q1*2.6)*0.65+noise(q1*7.0+3.1)*0.35)*w1;",
    " float foamPat=max(lace,streak*0.92);",
    " float shoreFoam=(1.0-smoothstep(0.025,0.11,edgeDepth))*smoothstep(-0.01,0.05,edgeDepth)*smoothstep(0.62,0.90,foamPat+0.12*sin(uTime*1.9+vWp.x*0.8+vWp.z*0.6));",
    " float rapidFoam=smoothstep(0.5,1.5,speed+dispSpeed*0.35)*smoothstep(0.5,0.82,foamPat)*smoothstep(0.04,0.18,depth);",
    " float shearFoam=smoothstep(0.3,1.0,shearF)*smoothstep(0.52,0.85,foamPat);",
    // spill sheets: where the surface steepens and hurries, whitewater
    // streaks race downhill over the drop
    " float sheet=smoothstep(0.10,0.32,1.0-vNrm.y)*smoothstep(0.35,1.1,speed+dispSpeed*0.4);",
    " float downStreak=noise(vec2(dot(vWp.xz,perp)*3.4,vWp.y*1.6-uTime*2.6))*0.6",
    "                 +noise(vec2(dot(vWp.xz,perp)*7.0,vWp.y*3.2-uTime*4.2))*0.4;",
    " float sheetFoam=sheet*smoothstep(0.42,0.8,downStreak);",
    " float foam=clamp(shoreFoam*0.22+rapidFoam*0.8+shearFoam*0.65+sheetFoam*0.85+bub*0.5,0.0,0.82);",
    " col=mix(col,vec3(0.46,0.60,0.56),foam*0.6);",
    // meniscus rim: a faint tension line where water meets shore and stone
    " float rim=(1.0-smoothstep(0.04,0.12,edgeDepth))*smoothstep(-0.008,0.045,edgeDepth);",
    " col+=vec3(0.8,0.72,0.52)*rim*(0.001+0.018*pow(ndh,18.0));",
    // alpha feathers over a wide edge-depth range and reaches near-opaque
    // quickly, so shallow water reads teal instead of showing pale bed
    " float alpha=0.36*smoothstep(-0.012,0.022,edgeDepth)+0.61*smoothstep(0.006,0.075,edgeDepth);",
    " alpha=max(alpha,foam*0.85);",
    " alpha=min(alpha,0.97);",
    " if(alpha<0.008)discard;",
    " gl_FragColor=vec4(col,alpha*0.985);",
    " #include <tonemapping_fragment>",
    " #include <colorspace_fragment>",
    "}"
  ].join("\n")
});
window.__hwWater={mode:WATER_FALLBACK?"fallback":(waterUniforms.uRefract.value>0.5?"refraction":"fallback-auto"),
  refract:waterUniforms.uRefract.value,build:window.HW_BUILD,motion:"flowmap-r33"};
var water=new THREE.Mesh(waterGeo,waterMat);
water.renderOrder=4;
water.frustumCulled=false;
scene.add(water);
