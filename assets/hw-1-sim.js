"use strict";
// fallback if an older cached index.html loads these newer scripts
if(!window.hwAsset){window.HW_BUILD=window.HW_BUILD||"R5.1";window.HW_ASSET_V="r51-20261229";
  window.hwAsset=function(path){if(!path||path.indexOf("data:")===0||path.indexOf("http")===0)return path;
    return path+(path.indexOf("?")>=0?"&":"?")+"v="+window.HW_ASSET_V;};}
window.addEventListener("error",function(e){
  var el=document.getElementById("err");el.style.display="block";
  el.textContent="Something broke: "+(e.message||e.type);
});

/* ================================================================
   HEADWATERS R1 — the water is the game.
   Shallow-water simulation on a 128x128 grid (virtual pipes with
   momentum, pooling, spillover, erosion) rendered as one smooth
   surface with true screen-space refraction, depth absorption,
   shore foam, flow foam, sun glints and fresnel sky reflection.
   ================================================================ */

// ---------- deterministic noise ----------
var HASH_T=new Float32Array(65536);
for(var hi=0;hi<65536;hi++){var hs=Math.sin(hi*127.1)*43758.5453;HASH_T[hi]=hs-Math.floor(hs);}
function hash2(x,y){return HASH_T[((x&255)<<8)|(y&255)];}
function vnoise(x,y){
  var xi=Math.floor(x),yi=Math.floor(y),xf=x-xi,yf=y-yi;
  var u=xf*xf*(3-2*xf),v=yf*yf*(3-2*yf);
  return hash2(xi,yi)*(1-u)*(1-v)+hash2(xi+1,yi)*u*(1-v)+hash2(xi,yi+1)*(1-u)*v+hash2(xi+1,yi+1)*u*v;
}
function fbm(x,y){return vnoise(x,y)*.55+vnoise(x*2.13+7,y*2.13+3)*.28+vnoise(x*4.7+13,y*4.7+9)*.17;}
function clamp(v,a,b){return v<a?a:v>b?b:v;}
function lerp(a,b,t){return a+(b-a)*t;}
function smooth(a,b,v){var t=clamp((v-a)/(b-a),0,1);return t*t*(3-2*t);}
var rngState=1234567;
function rnd(){rngState=(rngState*16807)%2147483647;return (rngState-1)/2147483646;}

// ---------- simulation grid ----------
var N=128, SIZE=64, CELL=SIZE/(N-1), AREA=CELL*CELL;
var h=new Float32Array(N*N);        // terrain height
var h0=new Float32Array(N*N);       // pristine terrain (reset)
var d=new Float32Array(N*N);        // water depth
var fL=new Float32Array(N*N),fR=new Float32Array(N*N),fT=new Float32Array(N*N),fB=new Float32Array(N*N);
var velX=new Float32Array(N*N),velZ=new Float32Array(N*N);
var wet=new Float32Array(N*N);      // soil saturation 0..1
var SPRING={x:-6,z:-23.5};
var springQ=0.34;                   // m3/s, slider driven
var rainLeft=0, rainFade=0;
var flowMetric=0, totalVolume=0;
// R7 placed-tool barriers: per-cell flux multipliers (sluice opening,
// sandbag seepage). Recomputed by hw-9-game.js when tools change.
var fluxScale=new Float32Array(N*N); fluxScale.fill(1);
var terrainDirty=true;

function gullyX(z){return -6+7.5*Math.sin((z+23.5)*0.055)+ (z+23.5)*0.16;}
// coarse noise fields, bilinearly upsampled: fbm per cell is startup waste
function noiseField(scale,ox,oz){
  var F=65,out=new Float32Array(F*F);
  for(var j=0;j<F;j++)for(var i=0;i<F;i++)
    out[j*F+i]=fbm((-SIZE/2+i)*scale+ox,(-SIZE/2+j)*scale+oz);
  return out;
}
function fieldAt(f,x,z){
  var fx=clamp(x+SIZE/2,0,63.999),fz=clamp(z+SIZE/2,0,63.999);
  var i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j,k=j*65+i;
  return f[k]*(1-u)*(1-v)+f[k+1]*u*(1-v)+f[k+65]*(1-u)*v+f[k+66]*u*v;
}
var NF_A=null,NF_B=null,NF_MOIST=null;
function buildTerrain(){
  NF_A=noiseField(0.09,31,7);NF_B=noiseField(0.35,0,0);NF_MOIST=noiseField(0.14,50,21);
  for(var j=0;j<N;j++)for(var i=0;i<N;i++){
    var x=-SIZE/2+i*CELL, z=-SIZE/2+j*CELL;
    var t=(z+SIZE/2)/SIZE;                       // 0 back (spring) .. 1 front (basin)
    var slope=11.5*Math.pow(1-t,1.5);
    var basin=smooth(0.66,0.9,t);
    var y=lerp(slope,0.15,basin);
    var side=Math.pow(Math.abs(x)/32,3.2);
    y+=side*(6.5+5*(1-t));                        // valley walls
    y+=Math.pow(smooth(-18,-32,z),2)*5;           // back rim behind spring
    y+=(fieldAt(NF_A,x,z)-0.5)*1.7*(0.35+0.65*(1-basin))*(0.4+side);
    y+=(fieldAt(NF_B,x,z)-0.5)*0.22;
    // spring terrace: a level shelf so the bowl can actually hold a pool
    var ds=Math.hypot(x-SPRING.x,z-SPRING.z);
    var terr=smooth(10.5,3.5,ds);
    y=lerp(y,8.7-ds*0.05,terr*0.82);
    y-=1.05*Math.exp(-ds*ds/11);                                  // the bowl itself
    var outflow=ds>0.01?Math.max(0,((x-SPRING.x)*0.22+(z-SPRING.z))/ds):0;
    y+=0.62*Math.exp(-Math.pow(ds-4.7,2)/2.6)*(1-0.82*Math.pow(outflow,3)); // lip, low at the outflow notch
    // a shallow natural gully so the first trickle has somewhere to go
    if(z>-25&&z<16){
      var dg=Math.abs(x-gullyX(z));
      var fade=smooth(-25,-20,z)*(1-smooth(9,16,z));
      y-=0.62*Math.exp(-dg*dg/3.4)*fade;
    }
    // basin pond hollow
    var dp=Math.hypot(x-3,z-19);
    y-=1.05*Math.exp(-dp*dp/85)*basin;
    // front lip so the pond mostly stays, with a low spill notch
    y+=smooth(24,32,z)*(1.1-0.85*Math.exp(-Math.pow(x-9,2)/18));
    h[j*N+i]=y;
  }
  h0.set(h);
}
function prefill(){
  d.fill(0);fL.fill(0);fR.fill(0);fT.fill(0);fB.fill(0);wet.fill(0);
  for(var j=0;j<N;j++)for(var i=0;i<N;i++){
    var x=-SIZE/2+i*CELL,z=-SIZE/2+j*CELL,idx=j*N+i;
    var ds=Math.hypot(x-SPRING.x,z-SPRING.z);
    if(ds<4.2)d[idx]=Math.max(d[idx],(h[idx]+0.0<7.6?7.6-h[idx]:0)*0+Math.max(0, (terrainAt(SPRING.x,SPRING.z)+0.55)-h[idx]));
    if(z>-24&&z<15&&Math.abs(x-gullyX(z))<1.7)d[idx]=Math.max(d[idx],0.16);
    var dp=Math.hypot(x-3,z-19);
    if(dp<11)d[idx]=Math.max(d[idx],Math.max(0,0.32-h[idx]));
  }
  // the bed under standing water starts saturated and dark, so shallow
  // edges never show pale dry sand through the feather
  for(var k=0;k<N*N;k++)if(d[k]>0.008)wet[k]=Math.max(wet[k],0.85);
}
function idxAt(x,z){
  var i=clamp(Math.round((x+SIZE/2)/CELL),0,N-1),j=clamp(Math.round((z+SIZE/2)/CELL),0,N-1);
  return j*N+i;
}
function sampleArr(a,x,z){
  var fx=clamp((x+SIZE/2)/CELL,0,N-1.001),fz=clamp((z+SIZE/2)/CELL,0,N-1.001);
  var i=Math.floor(fx),j=Math.floor(fz),u=fx-i,v=fz-j;
  var k=j*N+i;
  return a[k]*(1-u)*(1-v)+a[k+1]*u*(1-v)+a[k+N]*(1-u)*v+a[k+N+1]*u*v;
}
function terrainAt(x,z){return sampleArr(h,x,z);}
function depthAt(x,z){return sampleArr(d,x,z);}

// virtual-pipes shallow water, one substep
function simStep(dt){
  var hh=h,dd=d,fl=fL,fr=fR,ft=fT,fb=fB,vxA=velX,vzA=velZ;
  var g=9.81, K=dt*g*AREA/CELL;
  var i,j,idx;
  // spring source (cells precomputed once below)
  if(springQ>0.001){
    var add=springQ*dt/AREA;
    for(var q=0;q<SPRING_CELLS.length;q++)
      d[SPRING_CELLS[q][0]]+=add*SPRING_CELLS[q][1];
  }
  if(rainFade>0.01){
    var add=0.016*rainFade*dt;
    for(idx=0;idx<N*N;idx++)if(h[idx]<9)d[idx]+=add;
  }
  // flux update
  for(j=1;j<N-1;j++){
    var row=j*N;
    for(i=1;i<N-1;i++){
      idx=row+i;
      var surf=h[idx]+d[idx];
      var damp=1-2.2*dt/(0.25+d[idx]*2.2);      // bed friction, shallows grip more
      if(damp<0.86)damp=0.86;
      // barrier factor scales the driving head, so it reads as a true
      // through-flow fraction: 0.5 passes half, 0.02 barely seeps
      var fs=fluxScale[idx];
      fL[idx]=(fL[idx]+K*(surf-(h[idx-1]+d[idx-1]))*fs)*damp;
      fR[idx]=(fR[idx]+K*(surf-(h[idx+1]+d[idx+1]))*fs)*damp;
      fT[idx]=(fT[idx]+K*(surf-(h[idx-N]+d[idx-N]))*fs)*damp;
      fB[idx]=(fB[idx]+K*(surf-(h[idx+N]+d[idx+N]))*fs)*damp;
      if(fL[idx]<0)fL[idx]=0;if(fR[idx]<0)fR[idx]=0;
      if(fT[idx]<0)fT[idx]=0;if(fB[idx]<0)fB[idx]=0;
      var out=fL[idx]+fR[idx]+fT[idx]+fB[idx];
      var maxOut=d[idx]*AREA/dt;
      if(out>maxOut&&out>0){var s=maxOut/out;fL[idx]*=s;fR[idx]*=s;fT[idx]*=s;fB[idx]*=s;}
    }
  }
  // depth update + velocity + erosion
  var vol=0,ke=0;
  for(j=1;j<N-1;j++){
    var row2=j*N;
    for(i=1;i<N-1;i++){
      idx=row2+i;
      var inflow=fR[idx-1]+fL[idx+1]+fB[idx-N]+fT[idx+N];
      var outflow=fL[idx]+fR[idx]+fT[idx]+fB[idx];
      var nd=d[idx]+dt*(inflow-outflow)/AREA;
      nd-=0.00045*dt*(1+rainFade*-0.5);         // gentle infiltration
      if(nd<0.0004)nd=0;
      d[idx]=nd;
      var denom=Math.max(nd,0.02)*CELL;
      var vx=(fR[idx-1]-fL[idx+1]+fR[idx]-fL[idx])/(4*denom);
      var vz=(fB[idx-N]-fT[idx+N]+fB[idx]-fT[idx])/(4*denom);
      velX[idx]=clamp(vx,-6,6);velZ[idx]=clamp(vz,-6,6);
      var sp=Math.sqrt(vx*vx+vz*vz);
      vol+=nd;ke+=nd*sp;
      // fast water carves: leaks widen into breaches, chutes deepen
      if(sp>1.35&&nd>0.04){
        var er=Math.min(0.012,(sp-1.35)*0.0035)*dt*8;
        h[idx]-=er;terrainDirty=true;
      }else if(sp<0.12&&nd>0.5){
        h[idx]+=0.0006*dt;                       // silt settles in still pools
      }
    }
  }
  // front edge drains away over the lip notch
  for(i=0;i<N;i++){var e=(N-1)*N+i;d[e]*=0.9;var e2=(N-2)*N+i;d[e2]*=0.985;}
  totalVolume=vol*AREA;
  flowMetric=ke/Math.max(vol,1);
}
function updateWet(dt){
  for(var idx=0;idx<N*N;idx++){
    if(d[idx]>0.015)wet[idx]=Math.min(1,wet[idx]+dt*1.4);
    else wet[idx]=Math.max(0,wet[idx]-dt*0.045);
  }
  // saturation wicks sideways into banks
  for(var j=1;j<N-1;j++)for(var i=1;i<N-1;i++){
    var k=j*N+i;
    var m=Math.max(wet[k-1],wet[k+1],wet[k-N],wet[k+N]);
    if(m>wet[k]+0.25)wet[k]+=dt*0.5;
  }
}
var SPRING_CELLS=(function(){
  var r=1.35,ci=Math.round((SPRING.x+SIZE/2)/CELL),cj=Math.round((SPRING.z+SIZE/2)/CELL);
  var cells=Math.ceil(r/CELL),wsum=0,out=[];
  for(var j=-cells;j<=cells;j++)for(var i=-cells;i<=cells;i++){
    var dist=Math.hypot(i*CELL,j*CELL);
    if(dist<r){var w=Math.exp(-dist*dist/0.8);out.push([(cj+j)*N+(ci+i),w]);wsum+=w;}
  }
  out.forEach(function(c){c[1]/=wsum;});
  return out;
})();
buildTerrain();prefill();
for(var warm=0;warm<24;warm++)simStep(1/120);

