// ---------- water surface ----------
var simData=new Float32Array(N*N*4);
var simTex=new THREE.DataTexture(simData,N,N,THREE.RGBAFormat,THREE.FloatType);
simTex.magFilter=THREE.LinearFilter;simTex.minFilter=THREE.LinearFilter;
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

var rtScale=LOWPOWER?0.35:0.5;
var sceneRT=new THREE.WebGLRenderTarget(2,2,{type:THREE.HalfFloatType});
sceneRT.texture.colorSpace=THREE.SRGBColorSpace;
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
  uRefract:{value:LOWPOWER?0:1}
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
    "float surfY(vec2 uv){vec4 s=texture2D(uSim,uv);return s.r+s.g;}",
    "void main(){",
    " vec2 uv2=vec2(uv.x,1.0-uv.y);",   // plane UV v runs opposite the sim rows
    " vUv=uv2;",
    " vec4 s=texture2D(uSim,uv2);",
    " vDepth=s.g;vVel=s.ba;",
    " vec3 p=position;",
    " float y=s.r+s.g;",
    " y-= (1.0-smoothstep(0.0,0.045,s.g))*0.09;",          // tuck the feather edge under the shore
    // gentle Gerstner-style chop on calm pools only; sim height stays authoritative
    " float calm=smoothstep(0.55,0.12,length(s.ba))*smoothstep(0.18,0.5,s.g);",
    " float chopAmp=0.011*(0.55+uRain*1.5)*calm;",
    " y+=sin(dot(p.xz,vec2(1.15,0.62))+uTime*1.7)*chopAmp;",
    " y+=sin(dot(p.xz,vec2(-0.7,1.5))+uTime*2.3)*chopAmp*0.6;",
    " p.y=y;",
    " float e=1.0/128.0;",
    " float hx=surfY(uv2+vec2(e,0.0))-surfY(uv2-vec2(e,0.0));",
    " float hz=surfY(uv2+vec2(0.0,e))-surfY(uv2-vec2(0.0,e));",
    " vNrm=normalize(vec3(-hx/(2.0*0.5),1.0,-hz/(2.0*0.5)));",
    // velocity shear across neighbours: eddies behind rocks and dam edges foam here
    " vec2 vx1=texture2D(uSim,uv2+vec2(e,0.0)).ba, vx0=texture2D(uSim,uv2-vec2(e,0.0)).ba;",
    " vec2 vz1=texture2D(uSim,uv2+vec2(0.0,e)).ba, vz0=texture2D(uSim,uv2-vec2(0.0,e)).ba;",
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
    "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}",
    "float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.0-2.0*f);",
    " return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y);}",
    "float fbm(vec2 p){return noise(p)*0.55+noise(p*2.17)*0.28+noise(p*4.9)*0.17;}",
    "vec3 skyColor(vec3 dir){",
    " float y=clamp(dir.y,0.0,1.0);",
    " vec3 col=mix(vec3(0.99,0.76,0.52),vec3(0.62,0.74,0.82),smoothstep(0.0,0.28,y));",
    " col=mix(col,vec3(0.28,0.46,0.66),smoothstep(0.25,0.8,y));",
    " float s=max(dot(dir,uSunDir),0.0);",
    " col+=vec3(1.0,0.6,0.3)*pow(s,10.0)*0.5;",
    " return col;}",
    "void main(){",
    " float depth=vDepth;",
    " if(depth<0.004)discard;",
    " float speed=length(vVel);",
    " vec3 V=normalize(uCamPos-vWp);",
    // detail normal: flow-map advection. Detail rides the sim velocity field,
    // so chutes streak and pools barely drift. Shear curls the pattern into eddies.
    " vec2 flow=vVel*0.55;",
    " float turb=clamp(vShear*1.4+speed*0.22,0.0,1.0);",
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
    " vec3 N=normalize(vNrm+vec3(-(hX-hC)/e,0.0,-(hZ-hC)/e)*rippleAmp*0.24);",
    // rain rings expanding on calm water
    " if(uRain>0.02){",
    "  vec2 rp=vWp.xz*2.1;vec2 id=floor(rp);",
    "  vec2 centre=vec2(hash(id),hash(id+19.7))*0.7+0.15;",
    "  float rr=length(fract(rp)-centre);",
    "  float phase=fract(uTime*0.65+hash(id+4.2));",
    "  float ring=smoothstep(0.055,0.0,abs(rr-phase*0.42))*(1.0-phase);",
    "  float calmF=smoothstep(0.7,0.15,speed)*smoothstep(0.03,0.2,depth);",
    "  N=normalize(N+vec3(fract(rp).x-centre.x,0.0,fract(rp).y-centre.y)*ring*uRain*calmF*0.55);",
    " }",
    // refraction: the real scene behind, bent by the surface normal.
    // Offset strength from water IOR 1.33: bend factor (1 - 1/1.33) = 0.248.
    " vec2 suv=gl_FragCoord.xy/uRes;",
    " vec2 refrOff=N.xz*clamp(depth*0.55,0.0,0.5)*0.22*0.248;",
    " vec3 behind=uRefract>0.5?texture2D(uScene,clamp(suv+refrOff,0.001,0.999)).rgb:vec3(0.14,0.19,0.13);",
    // depth absorption: clear shallows to deep teal
    " vec3 absorb=exp(-depth*vec3(1.55,0.72,0.46));",
    " vec3 scatter=mix(vec3(0.045,0.30,0.29),vec3(0.006,0.10,0.15),clamp(depth*0.55,0.0,1.0));",
    " vec3 body=behind*absorb+scatter*(1.0-absorb)*1.15;",
    // fresnel sky reflection, F0 from IOR 1.33: ((1.33-1)/(1.33+1))^2 = 0.0204
    " vec3 R=reflect(-V,N);R.y=abs(R.y);",
    " float fres=0.0204+0.9796*pow(1.0-max(dot(V,N),0.0),5.0);",
    " vec3 col=mix(body,skyColor(R),clamp(fres*1.15,0.0,0.82));",
    // subsurface wrap: backlit crests and thin fast sheets glow teal-green
    " float backlit=pow(clamp(dot(V,-uSunDir)*0.5+0.5,0.0,1.0),3.0);",
    " float thinSheet=smoothstep(0.85,0.12,depth)*clamp(0.35+speed*0.45,0.0,1.0);",
    " col+=vec3(0.05,0.42,0.36)*backlit*thinSheet*0.34;",
    // sun glints: broad sheen + tight sparkle
    " vec3 H=normalize(V+uSunDir);",
    " float ndh=max(dot(N,H),0.0);",
    " col+=vec3(1.0,0.72,0.42)*pow(ndh,70.0)*0.11;",
    " float sparkle=pow(ndh,340.0)*(0.75+0.9*noise(vWp.xz*14.0+uTime*2.2));",
    " col+=vec3(1.0,0.82,0.55)*sparkle*1.7;",
    // foam: lacy shore edge + aerated fast water, advected downstream
    " vec2 fp=vWp.xz*2.3-vVel*uTime*0.85;",
    " float lace=noise(fp+vec2(uTime*0.25,-uTime*0.18))*0.65+noise(fp*2.6-vec2(uTime*0.3))*0.35;",
    " float shoreFoam=smoothstep(0.075,0.012,depth)*smoothstep(0.55,0.82,lace+0.18*sin(uTime*1.6+vWp.x*0.8+vWp.z*0.6));",
    " float rapidFoam=smoothstep(1.35,2.7,speed)*smoothstep(0.38,0.75,noise(fp*1.7+3.7)*0.6+noise(fp*4.1)*0.4);",
    // shear foam: whitewater where the current tears past rocks, dams and bends
    " float shearFoam=smoothstep(0.55,1.5,vShear)*smoothstep(0.4,0.78,noise(fp*2.2+9.1));",
    " float foam=clamp(shoreFoam*0.22+rapidFoam+shearFoam*0.8,0.0,1.0);",
    " col=mix(col,vec3(0.82,0.86,0.82),foam*0.85);",
    // meniscus rim: a bright tension line where water meets shore and stone
    " float rim=smoothstep(0.075,0.025,depth)*smoothstep(0.004,0.02,depth);",
    " col+=vec3(1.0,0.88,0.66)*rim*(0.012+0.10*pow(ndh,18.0));",
    " float alpha=smoothstep(0.008,0.06,depth);",
    " alpha=max(alpha,foam);",
    " gl_FragColor=vec4(col,alpha*0.985);",
    " #include <tonemapping_fragment>",
    " #include <colorspace_fragment>",
    "}"
  ].join("\n")
});
var water=new THREE.Mesh(waterGeo,waterMat);
water.renderOrder=4;
water.frustumCulled=false;
scene.add(water);

