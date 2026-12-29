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

// R3.2: water colour is teal by construction. The base body colour is a
// depth gradient computed without the refraction buffer; refraction only
// blends in a capped amount of tinted detail, and every sample is
// sanitised and clamped so no GPU path can blow the water out to white.
// ?water=fallback forces the no-refraction path for testing.
// No reversed smoothstep anywhere below: GLSL ES leaves edge0>=edge1
// undefined, and iOS WebKit is exactly where that bites.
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
  uRefract:{value:(!WATER_FALLBACK&&!LOWPOWER&&(renderer.extensions.has("EXT_color_buffer_float")||renderer.extensions.has("EXT_color_buffer_half_float")))?1:0}
};
var waterGeo=new THREE.PlaneGeometry(SIZE,SIZE,N-1,N-1);
waterGeo.rotateX(-Math.PI/2);
var waterMat=new THREE.ShaderMaterial({
  transparent:true,depthWrite:false,fog:false,
  defines:LOWPOWER?{HW_LOW:1}:{},
  uniforms:waterUniforms,
  vertexShader:[
    "uniform sampler2D uSim;uniform float uTime;uniform float uRain;",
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
    // gentle Gerstner-style chop on calm pools only; sim height stays authoritative
    " float calm=(1.0-smoothstep(0.12,0.55,length(s.ba)))*smoothstep(0.18,0.5,s.g);",
    " float chopAmp=0.011*(0.55+uRain*1.5)*calm;",
    " y+=sin(dot(p.xz,vec2(1.15,0.62))+uTime*1.7)*chopAmp;",
    " y+=sin(dot(p.xz,vec2(-0.7,1.5))+uTime*2.3)*chopAmp*0.6;",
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
    "uniform vec3 uCamPos;uniform vec2 uRes;uniform float uRain;uniform float uRefract;",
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
    "float fbm(vec2 p){return noise(p)*0.55+noise(p*2.17)*0.28+noise(p*4.9)*0.17;}",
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
    // water silhouette cannot trace square sim cells
    " float depthSoft=simF.g*0.20",
    "  +(simBilinearF(vUv+vec2(0.016,0.0)).g+simBilinearF(vUv-vec2(0.016,0.0)).g",
    "   +simBilinearF(vUv+vec2(0.0,0.016)).g+simBilinearF(vUv-vec2(0.0,0.016)).g)*0.11",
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
    // detail normal: flow-map advection. Detail rides the sim velocity field,
    // so chutes streak and pools barely drift. Shear curls the pattern into eddies.
    " vec2 flow=velF*0.55;",
    " float shearF=vShear*smoothstep(0.04,0.3,depth);",
    " float turb=clamp(shearF*0.55+speed*0.18,0.0,1.0);",
    " vec2 curl=vec2(noise(vWp.xz*0.8+uTime*0.12)-0.5,noise(vWp.xz*0.8+7.3-uTime*0.1)-0.5)*turb*1.6;",
    " vec2 p1=vWp.xz*1.35-vec2(uTime*0.14,uTime*0.09)-flow*uTime*0.35+curl;",
    " vec2 p2=vWp.xz*3.4+vec2(uTime*0.21,-uTime*0.16)-flow*uTime*0.7+curl*1.7;",
    " float e=0.14;",
    // capillary fine layer fades where flow turns turbulent; coarse layer takes over
    " float fineAmp=0.3/(1.0+speed*1.6+turb*1.2);",
    "#ifdef HW_LOW",
    " float hC=noise(p1)*0.7+noise(p2)*fineAmp;",
    " float hX=noise(p1+vec2(e,0.0))*0.7+noise(p2+vec2(e*2.4,0.0))*fineAmp;",
    " float hZ=noise(p1+vec2(0.0,e))*0.7+noise(p2+vec2(0.0,e*2.4))*fineAmp;",
    "#else",
    " float hC=fbm(p1)*0.7+noise(p2)*fineAmp;",
    " float hX=fbm(p1+vec2(e,0.0))*0.7+noise(p2+vec2(e*2.4,0.0))*fineAmp;",
    " float hZ=fbm(p1+vec2(0.0,e))*0.7+noise(p2+vec2(0.0,e*2.4))*fineAmp;",
    "#endif",
    " float rippleAmp=0.16+clamp(speed*0.16,0.0,0.4)+uRain*0.35;",
    " vec3 N=normalize(vNrm+vec3(-(hX-hC)/e,0.0,-(hZ-hC)/e)*rippleAmp*0.42);",
    // rain rings expanding on calm water
    " if(uRain>0.02){",
    "  vec2 rp=vWp.xz*2.1;vec2 id=floor(rp);",
    "  vec2 centre=vec2(hash(id),hash(id+19.7))*0.7+0.15;",
    "  float rr=length(fract(rp)-centre);",
    "  float phase=fract(uTime*0.65+hash(id+4.2));",
    "  float ring=(1.0-smoothstep(0.0,0.055,abs(rr-phase*0.42)))*(1.0-phase);",
    "  float calmF=(1.0-smoothstep(0.15,0.7,speed))*smoothstep(0.03,0.2,depth);",
    "  N=normalize(N+vec3(fract(rp).x-centre.x,0.0,fract(rp).y-centre.y)*ring*uRain*calmF*0.55);",
    " }",
    // Body colour first, teal by construction: a depth gradient that owes
    // nothing to the refraction buffer. Shallow turquoise, mid teal, deep
    // blue-green. Ripple detail modulates it so fallback still lives.
    " float deepF=smoothstep(0.35,1.5,depth);",
    " vec3 base=mix(vec3(0.016,0.34,0.30),vec3(0.004,0.20,0.22),smoothstep(0.03,0.45,depth));",
    // shoreline water is darker teal, so the translucent feather over pale
    // sand never blends up to a white fringe
    " base=mix(vec3(0.002,0.15,0.16),base,smoothstep(0.008,0.13,edgeDepth));",
    " base=mix(base,vec3(0.001,0.075,0.115),deepF);",
    " base*=0.90+0.20*noise(p1*1.7+uTime*0.25);",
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
    // sun glints: broad sheen plus tight sparkle, both capped
    " vec3 H=normalize(V+uSunDir);",
    " float ndh=max(dot(N,H),0.0);",
    " col+=vec3(1.0,0.72,0.42)*pow(ndh,70.0)*0.045;",
    " float sparkle=pow(ndh,340.0)*(0.75+0.9*noise(vWp.xz*14.0+uTime*2.2));",
    " col+=vec3(1.0,0.82,0.55)*min(sparkle,0.5)*0.55;",
    // foam: lacy shore edge plus aerated fast water, advected downstream.
    // Shore foam reads the blurred, noise-broken edge depth, so it feathers
    // across the bank instead of tracing sim cells.
    " vec2 fp=vWp.xz*3.4-velF*uTime*0.85;",
    " float lace=noise(fp+vec2(uTime*0.25,-uTime*0.18))*0.65+noise(fp*2.6-vec2(uTime*0.3))*0.35;",
    " float shoreFoam=(1.0-smoothstep(0.025,0.11,edgeDepth))*smoothstep(-0.01,0.05,edgeDepth)*smoothstep(0.66,0.92,lace+0.12*sin(uTime*1.6+vWp.x*0.8+vWp.z*0.6));",
    " float rapidFoam=smoothstep(2.3,3.8,speed)*smoothstep(0.52,0.84,noise(fp*1.7+3.7)*0.6+noise(fp*4.1)*0.4)*smoothstep(0.05,0.22,depth);",
    " float shearFoam=smoothstep(1.9,3.8,shearF)*smoothstep(0.56,0.88,noise(fp*2.2+9.1));",
    " float foam=clamp(shoreFoam*0.15+rapidFoam*0.75+shearFoam*0.6,0.0,0.78);",
    " col=mix(col,vec3(0.42,0.55,0.52),foam*0.55);",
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
  refract:waterUniforms.uRefract.value,build:window.HW_BUILD};
var water=new THREE.Mesh(waterGeo,waterMat);
water.renderOrder=4;
water.frustumCulled=false;
scene.add(water);

