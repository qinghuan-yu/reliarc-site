import { ShaderMaterial,BufferGeometry,Float32BufferAttribute,MathUtils,Vector3,CanvasTexture } from './lib/three.module.min.js';
import {skylight,probeLevels} from './skylight.js';

// Cut the maker's name once, using the same type as the masthead. The
// three channels store the gold face, the dark shoulder and the lower lip.
// They filter together so the lettering recedes with the grain of the key.
export async function makeInscription(name){
  const font='700 114px Garamond, serif';
  try{await document.fonts.load(font,name);}catch{/* Use the local serif if the font is offline. */}
  const tile=document.createElement('canvas');
  tile.width=1024;tile.height=128;
  const ctx=tile.getContext('2d');
  ctx.fillRect(0,0,tile.width,tile.height);
  ctx.font=font;
  const letters=Array.from(name);
  const widths=letters.map(ch=>ctx.measureText(ch).width);
  const space=(tile.width-48-widths.reduce((sum,w)=>sum+w,0))/(letters.length-1);
  const y=(tile.height+ctx.measureText('L').actualBoundingBoxAscent)*.5;
  ctx.globalCompositeOperation='lighter';
  ctx.lineJoin='round';
  for(const [channel,dx,dy,edge] of [['#f00',0,0,0],['#0f0',-.8,-1.4,4],['#00f',1.4,2.6,3.2]]){
    ctx.fillStyle=ctx.strokeStyle=channel;
    let x=24+dx;
    for(const [i,ch] of letters.entries()){
      ctx.fillText(ch,x,y+dy);
      if(edge){ctx.lineWidth=edge;ctx.strokeText(ch,x,y+dy);}
      x+=widths[i]+space;
    }
  }
  const plate=new CanvasTexture(tile);
  plate.anisotropy=4;
  return plate;
}

// Keep the input spline on the surface of the first carved channel.
export const grooveAt = x=>MathUtils.lerp(
  .111*Math.sin(x*1.24-.6)+.048*Math.sin(x*2.77),
  .138*Math.sin(4.76*x+.46)+.044*Math.sin(9.1*x-1.3),
  MathUtils.smoothstep(x,1.1,2.36));
export function wireAt(x,lane){
  const d=.008+.010*Math.cos(x*1.67)+.009*Math.sin(x*3.31);
  return grooveAt(x)+lane*(.018+.5*(d+Math.sqrt(d*d+.000022)));
}

// The wave runs along the beam from right to left. Both endpoints of the
// cut are real geometry. The tail extends past the camera's left gate.
export const cutFrom=-.94,cutTo=3.938;
export const binding={head:.554,bend:.875,tail:.953,hold:.037,polish:.044};

// A raised, burnished lip at the mouth of each cut. Built once in local
// coordinates so depth tests, shadow casters and hit tests see the same wire.
export function wireRelief(half) {
  const p=[],coords=[],idx=[];
  const sections=324,facets=8;
  for(let lane=-1;lane<=1;lane++){
    for(let i=0;i<=sections;i++){
      const x=MathUtils.lerp(cutFrom,cutTo,i/sections);
      const radius=.007+.002*Math.cos(1.4*x);
      const y=wireAt(x,lane);
      const edge=MathUtils.smoothstep(Math.min(i,sections-i),0,4);
      for(let j=0;j<=facets;j++){
        const a=Math.PI*(j/facets-.5);
        const k=p.length/3;
        p.push(x,y+radius*Math.sin(a),half+.0052*Math.cos(a)*edge-.00054);
        coords.push(lane,Math.sin(a));
        if(i&&j)idx.push(k-facets-2,k-1,k,k-facets-2,k,k-facets-1);
      }
    }
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(p,3));
  g.setAttribute('band',new Float32BufferAttribute(coords,2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// The material and the fibres evaluate the very same three incisions.
export const inlay=/*glsl*/`
float channelAt(float x){
  float s=.138*sin(4.76*x+.46)+.044*sin(9.1*x-1.3);
  return mix(.111*sin(x*1.24-.6)+.048*sin(x*2.77),s,smoothstep(1.1,2.36,x));
}
float spacingAt(float x){
  float d=.008+.010*cos(x*1.67)+.009*sin(x*3.31);
  return .018+.5*(d+sqrt(d*d+.000022));
}
float bindTime(float x){
  return x<=1.03?mix(${binding.tail},${binding.bend},(x+${-cutFrom})/(1.03+${-cutFrom})):
    mix(${binding.bend},${binding.head},(x-1.03)/(${cutTo}-1.03));
}
float contactAt(float x,float stepNo){
  float t=bindTime(x);
  return smoothstep(t,t+${binding.polish},stepNo);
}
`;

export function inlayFinish(shared,chosen){
  return new ShaderMaterial({uniforms:{...shared,uChosen:chosen},
    vertexShader:/*glsl*/`
      varying vec3 N,V;
      centroid varying vec2 strip;
      varying float x;
      attribute vec2 band;
      void main(){
        x=position.x;
        strip=band;
        N=normalMatrix*normal;
        V=(modelViewMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*vec4(V,1.);
      }`,
    fragmentShader:/*glsl*/`
      ${inlay}
      varying vec3 N,V;
      centroid varying vec2 strip;
      varying float x;
      uniform float uTime,uStep,uChosen;
      uniform vec4 uInk;
      uniform sampler2D uBronze,uNoise;
      uniform samplerCube uLantern;
      uniform mat3 uView;
      uniform float uProbeRes;
      #ifdef SOFTWARE
      uniform vec2 uPixels;
      uniform float uFocal;
      #endif
      float lobe(vec3 r,vec3 axis,float gloss){return pow(max(dot(r,normalize(axis)),0.),gloss);}
      void main(){
        float seated=contactAt(x,uStep);
        float crest=4.*seated*(1.-seated);
        // A curved, burnished wire picks up the ceiling, then the darker
        // galleries below. Fine file marks travel with the metal.
        vec2 uv=vec2(x*.53+strip.x*.83,.061*strip.y+.375*strip.x);
        vec4 brush=texture2D(uNoise,uv);
        vec4 burrs=texture2D(uNoise,uv*vec2(3.6,.51));
        float oxide=texture2D(uBronze,uv*vec2(.731,1.7)).r;
        float scratch=(brush.g-.48)+.61*(burrs.b-.5)+.74*(burrs.g-.48);
        float s=clamp(strip.y,-1.,1.);
        vec3 eye=normalize(V);
        vec3 n=normalize(N+vec3(.046,.13,.079)*scratch);
        vec3 ray=reflect(eye,n);
        vec3 env=textureLod(uLantern,uView*ray,max(1.,uProbeRes-4.17+scratch)).rgb;
        float window=lobe(ray,vec3(-.55,.8,.2),16.)+.65*lobe(ray,vec3(.64,-.26,.41),31.);
        float glint=lobe(ray,vec3(.03,.82,.3),73.);
        float eddy=s+.032*scratch-.23-.046*cos(x*12.+strip.x*.2);
        float lip=exp(-eddy*eddy*36.);
        float travel=pow(.5+.5*cos(x*5.71-uTime*2.23+strip.x*.56),16.);
        float turn=.57+.43*max(-1.,ray.y);
        float cool=dot(env,vec3(.26,.55,.19));
        float worn=1.-.71*smoothstep(.14,.39,oxide+.11*scratch);
        float seam=1.-smoothstep(.64,1.07,abs(s));
        float occlusion=(.43+.57*seam)*(.683+.317*worn);
        vec3 metal=mix(vec3(.158,.092,.042),vec3(.711,.493,.233),turn);
        metal*=.653+.18*brush.a+.31*brush.r+.298*scratch;
        vec3 bounce=vec3(1.,.873,.619)*(.73*window+.185*lip+.47*glint);
        bounce+=env*vec3(.815,.678,.418)*(.31+.52*cool);
        bounce+=vec3(1.,.91,.716)*travel*(.099+.322*lip+.23*cool);
        vec3 base=(metal+bounce*(.819+.23*brush.r+.151*scratch))*occlusion;
        base+=vec3(.17,.131,.071)*exp(-59.*(s+.62)*(s+.62))*(.39+cool);
        base=mix(vec3(.087,.041,.018),base,seated);
        base+=vec3(.9,.58,.22)*crest;
        #ifdef SOFTWARE
        float coverage=.014*uPixels.y/(2.*uFocal*max(.1,-V.z));
        base*=mix(.43,1.,smoothstep(.14,1.43,coverage));
        #endif
        base=mix(uInk.rgb,base,smoothstep(.43-.04*x,.94-.04*x,uStep));
        gl_FragColor=vec4(clamp(base,0.,2.5),smoothstep(1.02,1.51,uStep)*(1.-step(.00001,uChosen)));
      }`
  });
}
const vertexShader = /*glsl*/`
centroid varying vec3 P,N,localN;
varying vec3 W,V;
varying vec3 toLight,localEye;
varying vec4 L;
uniform mat4 uLight;
uniform vec3 uKeyDir;
void main(){
  P=position;
  localN=normal;
  W=(modelMatrix*vec4(position,1.)).xyz;
  N=normalMatrix*normal;
  V=(modelViewMatrix*vec4(position,1.)).xyz;
  toLight=normalize(uKeyDir*mat3(modelViewMatrix));
  localEye=-V*mat3(modelViewMatrix);
  L=uLight*vec4(W,1.);
  gl_Position=projectionMatrix*vec4(V,1.);
}`;

const fragmentShader = /*glsl*/`
centroid varying vec3 P,N,localN;
varying vec3 W,V;
varying vec3 toLight,localEye;
uniform vec3 uCuts[3];
varying vec4 L;
uniform sampler2D uBronze,uJade,uShadow,uNoise,uInscription;
uniform samplerCube uLantern,uGallery;
uniform float uRoom,uProbeRes;
uniform mat3 uView;
uniform vec3 uOrigin,uKeyDir;
uniform vec3 uThreadStart,uThreadEnd;
uniform float uThreadPower;
uniform vec4 uLoop[5];
uniform float uLoopPower;
uniform mat4 uLight;
uniform vec2 uShadowSpan;
uniform float uFlightStart,uAspect,uFocal;
${inlay}
${skylight}
uniform float uNight,uTime,uStep,uFocus,uHover,uSeed,uFlight,uChosen,uKey,uGlow,uStyle,uHalf;
uniform vec4 uInk;
uniform vec2 uPixels;

float sq(float v){return v*v;}
float sat(float v){return clamp(v,0.,1.);}
vec3 inscription(vec3 c,float shine){
  if(uStyle<3.5)return c;
  vec2 uv=(P.xy-vec2(2.82,.307))/vec2(.96,.12)+.5;
  vec2 dx=dFdx(uv),dy=dFdy(uv);
  if(localN.z<.99||any(greaterThan(abs(uv-.5),vec2(.5))))return c;
  vec3 die=textureGrad(uInscription,uv,dx,dy).rgb;
  float shoulder=max(0.,die.g-die.r),lip=max(0.,die.b-die.g);
  // A narrow return from the upper window crosses the polished lettering.
  float gleam=exp(-sq((P.x+.41*P.y+.154*normalize(localEye).x-2.97)*9.));
  vec3 gold=vec3(.91,.702,.398)*(.54+.23*shine+.67*c.r+.082*uv.y);
  gold+=vec3(.154,.149,.105)*gleam;
  c*=1.-.83*shoulder;
  c+=vec3(.523,.396,.236)*lip;
  return mix(c,gold,die.r);
}
float hash(vec2 p){
  vec3 t=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  t+=dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float shadow(vec3 n){
  if(uStep>uFlightStart+.48||uStep<1.12)return 1.;
  vec3 uv=L.xyz/L.w*.5+.5;
  if(max(abs(uv.x-.5),abs(uv.y-.5))>.494)return 1.;
  float facing=abs(dot(n,uKeyDir));
  float pitch=1./float(textureSize(uShadow,0).x);
  float scale=uShadowSpan.x/uShadowSpan.y;
  float bias=pitch*scale*(.41+.8/max(.084,facing));
  #ifdef SOFTWARE
  float s=smoothstep(-.002,.0011,textureLod(uShadow,uv.xy,0.).x-uv.z+bias*1.56);
  #else
  // Estimate blocker depth in light space. A distant cable casts a broad,
  // faint penumbra; two neighbouring timbers keep a tight contact line.
  // Account for the receiver plane when looking across a slanted face.
  vec3 normal=mat3(uLight)*(uView*n);
  vec2 plane=-normal.xy*sq(scale)*sign(normal.z)/max(.0009,abs(normal.z));
  #ifdef COMPACT
  const int probes=5,taps=8;
  #else
  const int probes=7,taps=14;
  #endif
  float delta=0.,hits=0.;
  vec2 probe=vec2(.647,.387);
  for(int i=0;i<probes;i++){
    vec2 offset=probe*(pitch+float(i)*(7.32/1024.)/float(probes-1));
    float d=uv.z+dot(offset,plane)-textureLod(uShadow,uv.xy+offset,0.).r;
    float hit=smoothstep(bias,2.*bias,d);
    delta+=d*hit;
    hits+=hit;
    probe=mat2(-.73737,.67549,-.67549,-.73737)*probe;
  }
  float penumbra=clamp(delta*.057/(scale*max(hits,1.)),pitch*1.49,10.5/1024.);
  float angle=.9*hash(floor(gl_FragCoord.xy));
  vec2 dir=vec2(cos(angle),sin(angle));
  float s=0.;
  for(int i=0;i<taps;i++){
    vec2 offset=dir*sqrt((float(i)+.47)/float(taps))*penumbra;
    float d=textureLod(uShadow,uv.xy+offset,0.).r-uv.z-dot(offset,plane)+bias;
    s+=smoothstep(-pitch*scale,pitch*scale,d);
    dir=mat2(-.73737,.67549,-.67549,-.73737)*dir;
  }
  s/=float(taps);
  #endif
  return mix(1.,s,smoothstep(1.12,1.9,uStep)*(1.-smoothstep(uFlightStart+.13,uFlightStart+.48,uStep)));
}

// A dark cut on either side of each gold wire, with the shallow step and
// bevel lit separately. The derivative is the footprint in screen pixels.
vec3 chasing(vec3 c,float shine,float ao){
  float x=P.x, y=mix(P.y,P.z,step(abs(localN.z),abs(localN.y)));
  float u=sat((x+uHalf)/max(.01,2.*uHalf));
  float gro=.138*sin(4.76*x+.46)+.044*sin(9.1*x-1.3);
  float fork=smoothstep(.36,.94,u);
  float calm=.111*sin(x*1.24-.6)+.048*sin(x*2.77);
  if(uStyle<.5){
    float turn=smoothstep(.13,1.35,x);
    float curl=.165*sin(4.5*x+.3)+.052*sin(x*8.72+2.);
    calm=mix(calm,curl,turn);
  }
  if(uStyle>3.5) gro=channelAt(x);
  else gro=calm;
  float first=mix(-.199+.067*sin(u*11.9-.38),.271+.032*sin(u*14.),fork);
  if(uStyle>1.5 && uStyle<2.5) gro=first;
  float sd=y-gro, mark=spacingAt(x);
  float d=min(abs(sd),min(abs(sd-mark),abs(sd+mark)));
  if(uStyle>1.5 && uStyle<2.5){
    float d2=y-mix(first,-.264+.099*sin(u*14.-1.69),smoothstep(.33,.95,u));
    d=min(d,min(abs(d2-mark*.33),abs(d2+mark*.65)));
  } else if(uStyle<.5){
    d=min(d,abs(sd+.076+.048*cos(x*1.8+.6))+.002);
  }
  float aa=clamp(fwidth(sd)*.66,.00064,.128);
  float w=.007+.002*cos(x*1.4);
  // The fraction of one pixel covered by the rounded wire. Keep the full
  // footprint at grazing angles instead of switching a subpixel line on/off.
  float gold=sat((w+aa-d)/(2.*aa))*min(1.,(w+aa)/max(.001,aa));
  gold=min(gold,w/aa);
  float envelope=sat((mark+w+aa-abs(sd))/(2.*aa));
  float distant=smoothstep(.68*mark,1.7*mark,aa);
  float bundle=envelope*min(1.,3.*w/max(mark+w,aa));
  gold=mix(gold,max(gold,bundle),distant);
  float border=(1.-smoothstep(w*1.28-aa,w*1.9+aa,d))*min(1.,w*2./aa);
  float ridge=1.-smoothstep(.0005,.005+aa,abs(d-.004));
  float runner=pow(.5+.5*cos(x*1.7-uTime*1.72+uSeed),14.);
  // Resolve the lacquer edge and half-round wire separately. The sloping
  // side faces the galleries at a different angle from the crown. Once a
  // wire is smaller than a pixel, integrate it into a quieter satin band.
  float narrow=1.-smoothstep(.37*w,1.83*w,aa);
  float slope=sd-mark*clamp(floor(sd/mark+.5),-1.,1.);
  float away=clamp(slope/max(.001,w),-1.,1.);
  vec3 face=normalize(localN);
  vec3 crosswise=abs(face.z)>.71?vec3(0.,1.,0.):vec3(0.,0.,1.);
  vec3 facet=normalize(face+.87*away*crosswise);
  vec3 mirror=reflect(-normalize(localEye),facet);
  float gleam=pow(sat(dot(mirror,toLight)),11.);
  float ridgeLight=sat(dot(facet,toLight)*.64+.439);
  float channel=(.44+.35*shine+.45*ridgeLight)*(.93+.082*runner);
  vec3 goldTint=mix(vec3(.432,.276,.103),vec3(.936,.731,.414),sat(channel));
  float mid=1.-smoothstep(.47,1.13,abs(away));
  goldTint*=.42+.42*ridgeLight+.324*mid;
  goldTint+=vec3(.548,.465,.318)*(gleam+.39*ridge+.23*runner);
  vec3 hue=mix(vec3(.46,.268,.091),vec3(.951,.814,.53),.15+.595*shine+runner*.477);
  hue=mix(hue,goldTint,narrow);
  float edge=1.-smoothstep(.04,.08,abs(localN.x));
  float bandMask=edge*(.91+.09*uGlow);
  if(uStyle<.5)bandMask*=mix(.9,.49,smoothstep(.6,1.,-localN.y));
  float split=.012+.056*smoothstep(.21,.66,u)*(.68+.43*sin(x*2.1));
  float fine=min(abs(sd+mark+split),abs(sd-mark-.54*split));
  float hair=(1.-smoothstep(.002-aa,.0028+aa,fine))*min(1.,.003/aa);
  // A second pair of thin cuts parts from the principal vein and closes
  // around a tiny eye. Each beam has a different pitch and turning point.
  if(uStyle<3.5){
    float seed=sin(9.13*uSeed+uStyle);
    float phase=7.85*u+uStyle*.76+.49*seed;
    float knot=sin(3.141593*smoothstep(.06+.052*seed,.727-.107*seed,u));
    float drift=knot*knot*(.133+.061*sin(phase*2.16)+.039*sin(phase*5.14));
    float turn=uStyle>1.5 && uStyle<2.5?1.:sign(.155-uStyle);
    float path=turn*sd-mark-drift;
    float ink=min(abs(path),abs(path-.038*knot*(1.24+.64*cos(4.34*phase))));
    float amount=.0036+.0019*cos(phase*2.65);
    float aa2=clamp(fwidth(path)*.69,.00065,.16);
    float cut=sat((amount+aa2-ink)/(2.*aa2))*min(1.,amount/aa2+.26);
    float gleam=pow(.5+.5*cos(3.3*x-uTime*1.4-uSeed),16.);
    float tip=(1.-smoothstep(.013,.017+aa2,abs(path)+abs(x+uHalf*(.38-.104*seed))));
    c*=1.-.48*bandMask*knot*(1.-smoothstep(.004,.009+aa2,ink))*min(1.,.007/aa2);
    c+=vec3(1.,.735,.362)*bandMask*knot*(cut*(.72+.53*gleam)+.58*tip)*(.57+.43*ao);
    hue+=vec3(.32,.241,.128)*gleam;
  }
  if(uStyle>3.5){
    float seal=contactAt(x,uStep);
    hue*=.089+.911*seal;
    hue+=vec3(.64,.43,.21)*4.*seal*(1.-seal);
  }
  c+=vec3(.693,.454,.171)*hair*.64*bandMask*(1.-uNight);
  c=mix(c,vec3(.054,.028,.004),border*.73*bandMask);
  return mix(c,hue*(.57+.54*ao+runner*.27+uHover*.2),sat(gold*bandMask));
}

// The same cuts drive both the extruded profile and its local shading.
// A shelf shields its inside corner, and leaves a thinner slab below it.
float mortise(){
  float openness=1.;
  if(uStyle<0.)return openness;
  for(int i=0;i<3;i++){
    vec3 cut=uCuts[i];
    if(cut.y<=0.)break;
    float left=abs(P.x-cut.x)-cut.y*.5;
    float above=P.y-.469+cut.z;
    float wall=smoothstep(.46,.97,abs(localN.x));
    float shelf=smoothstep(.55,.98,localN.y);
    float inside=(1.-smoothstep(.01,.1,left))*smoothstep(-.05,.016,above);
    float shade=wall*exp(-max(0.,above)*5.4)+shelf*exp(-max(0.,-left)*7.);
    openness*=1.-inside*min(.56,.47*shade);
  }
  return openness;
}
float thickness(vec3 ray){
  // Exit distance through the rectangular blank or into an open mortise.
  // The cuts span its full width, so only the x/y slab needs testing.
  vec3 d=(vec3(uHalf,.469,.469)-P*sign(ray))/max(abs(ray),vec3(.0001));
  float exitAt=min(min(d.x,d.y),d.z);
  if(uStyle>=0.){
    vec2 inv=mix(vec2(-1.),vec2(1.),step(vec2(0.),ray.xy))/max(abs(ray.xy),vec2(.0001));
    for(int i=0;i<3;i++){
      vec3 cut=uCuts[i];
      if(cut.y<=0.)break;
      vec2 a=(vec2(cut.x-.5*cut.y,.469-cut.z)-P.xy)*inv;
      vec2 b=(vec2(cut.x+.5*cut.y,.469)-P.xy)*inv;
      vec2 start=min(a,b),end=max(a,b);
      float entry=max(start.x,start.y);
      if(min(end.x,end.y)>.0001&&entry<min(end.x,end.y))
        exitAt=min(exitAt,max(.0,entry));
    }
  }
  return max(0.,exitAt);
}

vec3 fileMarks(vec3 p,vec3 face){
  vec2 field=face.x>.8?p.yz:vec2(p.x,face.y>face.z?p.z:p.y);
  vec4 a=texture2D(uNoise,field*vec2(.071,.825)+uSeed);
  vec4 b=texture2D(uNoise,field*vec2(.227,1.873)+.31*uSeed);
  float file=(a.g-.46875)+.71*(b.g-.46875);
  return vec3(.83*(a.r-.5)+.49*file,file,.445+.48*file);
}
// The shaft is sawn from a solid block. Its growth rings therefore keep
// their phase around corners and appear as curved cuts on the end grain.
vec3 timber(vec3 p,vec3 face){
  // Measure radius in the tree, with a slow drift and a little curl
  // where the grain turns. Split growth into earlywood, dark latewood
  // and tangential vessels. Filter the fine layers as the beam recedes.
  float seed=uSeed*13.7;
  vec2 heart=vec2(.67*sin(19.*uSeed),.73+.45*cos(3.*uSeed));
  heart+=vec2(.096*sin(.87*p.x+4.3*uSeed),.084*cos(.76*p.x+6.71*uSeed));
  // Fibres bend around an off-axis branch. Work in the log before
  // slicing the mortises so side grain returns as arcs on the end face.
  vec2 centre=.51*vec2(sin(seed),cos(seed*.61));
  vec2 yz=p.yz-centre;
  float rise=(p.x-1.83*cos(seed)+.29*yz.y)*.33;
  float knot=exp(-8.6*(dot(yz,yz)+rise*rise));
  float twist=.069*sin(.924*p.x+seed)+.016*cos(2.54*p.x+seed*.37);
  vec2 plane=p.yz-.92*knot*yz+twist*vec2(-p.z,p.y);
  plane+=vec2(.021*sin(1.73*p.x+seed+1.83*p.z),.033*cos(1.31*p.x+seed+2.61*p.y));
  vec2 ring=plane+heart;
  vec2 cut=vec2(p.x,face.y>face.z?plane.y:plane.x);
  vec4 a=texture2D(uNoise,vec2(p.x*.102,length(ring)*.572)+uSeed);
  vec4 curl=texture2D(uNoise,vec2(p.x*.043,dot(plane,vec2(.185,-.13)))+uSeed*.36);
  float r=length(ring)+.067*curl.r+.026*a.r+.007*a.g;
  // Each season grows at a different rate. The slow variation depends
  // only on distance from the heart, even across a newly sawn face.
  vec4 season=texture2D(uNoise,vec2(r*.366,seed*.481));
  float stepGrowth=15.8*r+1.56*season.r+.234*season.g+.73*sin(7.8*r+uSeed)+.29*curl.a;
  float phase=6.283185*stepGrowth;
  float aa=1.-smoothstep(.71,3.1,fwidth(phase));
  float latewood=pow(sat(.5+.5*cos(phase+.29)),7.);
  float band=(sin(phase+.24*sin(2.*phase))*.069-.204*latewood)*aa*(.53+season.r);
  float flow=cut.y+.034*a.r+.018*curl.g+.016*sin(p.x*2.+uSeed*16.);
  vec2 fibres=vec2(cut.x*.052,flow*1.58);
  if(face.x>.8)fibres=plane*1.042;
  vec4 b=texture2D(uNoise,fibres+uSeed*.336);
  vec4 c=texture2D(uNoise,fibres*vec2(1.89,2.46)+.27*r);
  vec4 d=texture2D(uNoise,fibres*vec2(.62,.39)+.43);
  float hair=(b.g-.469)*.92+(c.g-.469)*1.18+(d.g-.469)*.47;
  float vessels=smoothstep(.561,.774,c.g+.19*(b.a-.45))*(.47+.53*b.r);
  float line=hair-.77*vessels;
  // Open vessels read as pores on the end and short streaks parallel
  // to the fibres on a longitudinal cut. Filter with the same mip chain.
  vec2 dots=face.x>.8?plane*.71:vec2(cut.x*.043,flow*.74);
  vec4 pores=texture2D(uNoise,dots+.37*seed);
  float pits=smoothstep(.691,.916,pores.b+.053*line)*(.43+.63*latewood);
  float figure=.44*(season.a-.44)+.37*(season.r-.48)+.53*(d.r-.49);
  float value=.58*(curl.r-.48)+.28*(b.r-.5)+band+.44*line-.14*vessels-.32*knot;
  value+=.44*figure-.43*pits-.26*knot*knot;
  return vec3(value,line,.47+.32*line+.43*band-.21*vessels-.42*pits+.27*figure);
}
// Project a reflected ray onto the eight sides, floor and roof. Sample
// each probe toward the hit from its capture height. A travelling tenon
// should pass the reflection of a pier even while its angle stays fixed.
vec3 room(vec3 r,float roughness,vec3 site){
  float lod=clamp(uProbeRes+log2(.014+.96*roughness*roughness),0.,uProbeRes-1.);
  #ifdef SOFTWARE
  return textureLod(uGallery,r,lod).rgb;
  #else
  const mat2 diagonal=mat2(.707107,.707107,-.707107,.707107);
  vec4 p=vec4(site.xz,diagonal*site.xz);
  vec4 d=vec4(r.xz,diagonal*r.xz);
  float radius=mix(26.3,17.2,smoothstep(17.,31.,site.y+7.*r.y));
  vec4 distances=(radius-sign(d)*p)/max(vec4(.0001),abs(d));
  vec2 sides=min(distances.xy,distances.zw);
  float end=(r.y>0.?47.6-site.y:site.y)/max(.0001,abs(r.y));
  float reach=min(end,min(sides.x,sides.y));
  vec3 hit=site+max(0.,reach)*r;
  float valid=smoothstep(1.,6.,reach);
  vec3 a=mix(r,normalize(hit-vec3(0.,${probeLevels[0]},0.)),valid);
  vec3 b=mix(r,normalize(hit-vec3(0.,${probeLevels[1]},0.)),valid);
  vec3 lower=textureLod(uGallery,a,lod).rgb;
  vec3 upper=textureLod(uLantern,b,lod).rgb;
  return mix(lower,upper,smoothstep(12.,24.,site.y));
  #endif
}
// The small punch and the large seal use the same cutter. Resolve the
// opposing walls independently and integrate the lip below pixel scale.
vec3 incise(vec3 c,float d,float px,float shine){
  float aa=.53*px;
  float cut=(1.-smoothstep(-aa,aa,d))*min(1.,.038/px);
  float side=clamp((dFdy(d)-.68*dFdx(d))/px,-1.,1.);
  float ridge=1.-smoothstep(0.,.005+aa,abs(d-.004));
  float inside=1.-smoothstep(0.,.005+aa,abs(d+.004));
  float fine=1.-smoothstep(.007,.031,px);
  vec3 face=c*(1.-.69*cut);
  face*=1.-.44*ridge*fine*max(-side,0.);
  vec3 glint=vec3(.678,.568,.369)*(.47+.86*shine);
  face+=glint*(ridge*(.28+.72*side)+inside*max(.0,-side)*.4)*fine;
  return face;
}
// The broken frame and square nail echo the site's mark.
float maker(vec2 st){
  vec2 a=abs(st);
  float frame=abs(max(a.x,a.y)-.115)-.0057;
  float gap=min(.016-abs(st.x-.023*sign(st.y)),a.y-.092);
  float split=min(.014-abs(st.y-.019*sign(st.x)),a.x-.092);
  float centre=abs(max(a.x,a.y)-.064)-.006;
  return min(max(frame,max(gap,split)),centre);
}
// Hand-cut square scrolls, split into nine chambers.
vec3 engraving(vec3 c,float shine){
  vec2 st=P.zy;
  float px=clamp(max(fwidth(st.x),fwidth(st.y)),.0001,.18);
  vec2 p=abs(st);
  float edge=max(p.x,p.y);
  float frame=min(abs(edge-.413)-.006,abs(edge-.37)-.004);
  vec2 cell=floor((st+.36)/.24);
  vec2 t=fract((st+.36)/.24)-.5;
  if(mod(cell.x+cell.y+floor(17.*uSeed),2.)>0.)t=vec2(-t.y,t.x);
  float outer=max(abs(max(abs(t.x),abs(t.y))-.418)-.043,-t.y+.18-abs(t.x+.41)*1.47);
  float inner=max(abs(max(abs(t.x),abs(t.y))-.217)-.041,t.y+.05-abs(t.x-.218)*1.48);
  float arm=max(abs(t.x+.217)-.041,abs(t.y+.333)-.103);
  float notch=max(abs(t.x-.419)-.041,abs(t.y-.183)-.256);
  float d=min(min(inner,outer),min(arm,notch))*.24;
  d=min(d,max(abs(t.x)-.115,abs(t.y)-.042)*.24);
  d=min(max(d,edge-.36),frame);
  return incise(c,d,px,shine);
}
// A pair of shouldered cuts and square flush pins secure each bronze
// sleeve. Resolve the thin, worn edge independently from the recessed cut.
vec3 sleeve(vec3 c, float light, float wear){
  float lateral=abs(localN.y)>abs(localN.z)?P.z:P.y;
  vec2 p=abs(vec2(P.x,lateral));
  float aa=clamp(.56*max(fwidth(lateral),fwidth(P.x)),.0005,.087);
  float margin=min(uHalf-p.x,.465-p.y);
  float s=min(abs(margin-.061),abs(margin-.082));
  float relief=(1.-smoothstep(.001-aa,.006+aa,s))*min(1.,.007/aa);
  float bevel=(1.-smoothstep(.0,.004+aa,abs(s-.008)))*min(1.,.008/aa);
  vec2 pin=abs(p-vec2(.149,.255));
  float square=max(pin.x,pin.y);
  float rim=1.-smoothstep(.047-aa,.047+aa,square);
  float core=1.-smoothstep(.029-aa,.029+aa,square);
  float shadow=smoothstep(.003,.043,margin);
  vec3 rubbed=vec3(.577,.431,.249)*(.38+.62*light)*(.76+.39*wear);
  c*=.81+.19*shadow;
  c*=1.-.59*relief-.74*rim;
  c+=rubbed*(core+.35*bevel+relief*.11);
  c+=vec3(.196,.16,.12)*core*(1.-smoothstep(.001,.021+aa,abs(pin.y-.019)));
  return c;
}
// Software devices keep the cut geometry, actual occlusion, inlaid wires
// and stamp. Read a single reflection and only the layers that can be
// resolved at this resolution. The dark timber behind the macro face
// is silhouetted while the strands settle.
#ifdef SOFTWARE
void main(){
  vec3 v=normalize(-V),n=normalize(N),dom=abs(normalize(localN));
  float rim=smoothstep(.001,.068,1.-max(dom.x,max(dom.y,dom.z)));
  float pixels=.022*uPixels.y/(2.*uFocal*max(.1,-V.z));
  rim*=.24+.76*smoothstep(.42,1.84,pixels);
  if(uStep<=1.02&&uStyle<3.5){
    gl_FragColor=vec4(mix(vec3(.029,.019,.014)+vec3(.041,.027,.015)*rim,uInk.rgb,uInk.w),1.);
    return;
  }
  vec3 r=reflect(-v,n),rw=uView*r,Nw=uView*n;
  vec3 env=textureLod(uGallery,rw,2.84).rgb;
  vec2 field=dom.x>.71?P.zy:dom.y>dom.z?P.xz:P.xy;
  vec2 uv=field*vec2(.444,.422)+vec2(.832,.577)*uSeed;
  vec3 bronze=texture2D(uBronze,uv).rgb;
  float sparkle=sat((bronze.r-.109)*5.5);
  float upward=.5+.5*Nw.y;
  float lit=shadow(n);
  float sun=lit*(.088+.912*sat(dot(n,uKeyDir)));
  float shade=mix(.36,1.,smoothstep(1.36,4.82,length(W)));
  float ao=mix(shade,1.,uFlight)*mortise();
  float facing=sat(dot(n,v));
  float gloss=sat(.47*env.g+.71*rw.y+.27*sun);
  float level=.298+.568*upward+.74*sun;
  vec3 colour=vec3(1.,.938,.823);
  vec3 edge=colour*rim*(.101+.224*gloss+.143*sparkle);
  vec3 reflection=env*(.118+.292*gloss+.27*sq(1.-facing));
  vec3 c;
  if(uKey<.5){
    if(uStyle>=0.&&uStyle<3.5){
      // A single radial sample and an axial sample retain the direction
      // of the end grain and the long grain on small screens.
      vec2 heart=vec2(.67*sin(19.*uSeed),.73+.45*cos(3.*uSeed));
      float radius=length(P.yz+heart+.081*sin(.87*P.x+4.3*uSeed));
      vec2 grainUV=dom.x>.8?P.yz*.97:vec2(field.x*.067,radius*1.33);
      vec4 grain=texture2D(uNoise,grainUV+uSeed);
      float fibre=.89*grain.r+.66*grain.g-.738+.083*sin(radius*91.+grain.a);
      if(uChosen>.0)fibre=mix(fibre,timber(P,dom).x,uChosen);
      c=mix(vec3(.154,.106,.082),vec3(.258,.168,.107),.5+.425*sin(27.*uSeed));
      c*=.973+.94*fibre;
      c+=vec3(.087,.058,.035)*dom.x*(1.+.93*fibre);
    }else{
      c=bronze*vec3(1.25,1.27,1.33)+vec3(.032,.026,.018);
      c+=vec3(.36,.184,.072)*sparkle;
    }
    c=c*level+reflection+edge;
    c+=vec3(.08,.052,.031)*max(0.,-Nw.y);
    c*=ao;
    if(uStyle>=0.&&dom.x>.77&&abs(P.x)<uHalf-.16)c*=.45+.52*smoothstep(-.14,.44,P.y);
    if(uStyle< -1.5&&dom.x<.3)c=sleeve(c,(.39+sun+.46*gloss)*ao,sparkle);
    if(uStyle>3.5&&uNight>.001){
      float rake=exp(-sq((P.x-.47*P.y-3.11-.1*cos(uTime*.51))*4.83));
      c+=vec3(1.,.783,.44)*(.052+.125*sparkle)*rake*uNight;
    }
    if(uStyle>=0.)c=chasing(c,gloss,ao);
  }else if(uKey<1.5){
    vec2 st=vec2(P.x*.241+.174*P.z,P.y*.272-.19*P.z)+uSeed;
    vec3 jade=texture2D(uJade,st,.73).rgb;
    float vein=sat(.43+(jade.g-.617)*2.97);
    float thin=smoothstep(uHalf-.7,uHalf,abs(P.x));
    c=mix(vec3(.062,.101,.041),vec3(.325,.403,.199),vein)*(.57+.79*level);
    c+=vec3(.342,.329,.099)*thin*(.29+.64*vein)+vec3(.099,.11,.089)*smoothstep(.201,.51,jade.b);
    c+=.57*reflection+.84*edge;
    c*=ao;
  }else if(uKey<2.5){
    c=(vec3(.581,.401,.19)*(.31+.62*level)+.67*reflection+edge+bronze*.34)*ao;
    float px=max(.0001,max(fwidth(P.y),fwidth(P.z)));
    c=mix(c,incise(c,maker(P.zy),px,gloss),dom.x*step(abs(abs(P.x)-.028),.003));
  }else if(uKey<3.5){
    c=vec3(1.,.627,.244)*(.31+.4*gloss+.116*uGlow)*(1.-smoothstep(-.14,.33,P.x));
  }else if(uKey<4.5){
    c=vec3(.019,.014,.009)+vec3(.194,.093,.012)*exp(-dot(P.yz,P.yz)*32.)*uGlow;
  }else{
    c=vec3(.644,.452,.251)*(.412+.44*sun+.14*upward)+.43*reflection+edge;
    c=mix(c,engraving(c,gloss),smoothstep(.67,.97,dom.x))*ao;
  }
  vec3 line=uThreadEnd-uThreadStart;
  float along=sat(dot(line,W-uThreadStart)/max(.001,dot(line,line)));
  vec3 beam=uThreadStart+along*line-W;
  c+=vec3(1.,.636,.265)*uThreadPower*(.56/(1.+6.4*dot(beam,beam))+.12*uFlight*dom.x);
  c+=vec3(.136,.086,.041)*uHover;
  c*=1.-.33*uNight;
  float close=1.-smoothstep(1.02,1.51,uStep);
  float sharp=step(3.5,uStyle)*close;
  c=mix(c,vec3(.029,.019,.014)+vec3(.041,.027,.015)*rim,close-sharp);
  c=inscription(c,gloss);
  c=mix(c,uInk.rgb,sharp>.5?1.-smoothstep(.43-.04*P.x,.94-.04*P.x,uStep):uInk.w);
  gl_FragColor=vec4(c,1.-step(.00001,uChosen)-sharp);
}
#else
void main() {
  vec3 v=normalize(-V), n=normalize(N);
  vec3 dom=abs(normalize(localN));
  float roundness=1.-max(dom.x,max(dom.y,dom.z));
  float rim=smoothstep(.001,.064,roundness);
  // Texture coordinates in each piece's material space; camera movement
  // cannot move the veins or the flecks across a polished face.
  vec2 uv=dom.x>.64?P.zy:(dom.y>dom.z?P.xz:P.xy);
  uv=uv*vec2(.444,.422)+vec2(uSeed*.832,uSeed*.577);
  vec3 bronze=texture2D(uBronze,uv).rgb;
  float grain=hash(floor(uv*2120.))-.5;
  float noise=hash(gl_FragCoord.xy)-.5;
  float glint=sat((bronze.r-.105)*5.7);
  float chip=smoothstep(.06,.42,glint+grain*.15);
  bool walnut=uKey<.5&&uStyle>=0.&&uStyle<3.5;
  vec3 wood=walnut?timber(P,dom):fileMarks(P,dom);
  float timberBody=1.-step(.5,uKey);
  bool stone=uKey>.5&&uKey<1.5;
  float h=walnut?.196*wood.z+.004*grain:bronze.r+.102*wood.z*timberBody+.008*grain;
  if(stone)h=.023*wood.y+.0015*grain;
  vec3 dx=dFdx(V), dy=dFdy(V);
  vec3 a=cross(dy,n), b=cross(n,dx);
  float det=dot(dx,a);
  vec3 slope=sign(det)*(dFdx(h)*a+dFdy(h)*b)/max(1e-9,abs(det));
  slope=clamp(slope,vec3(-45.),vec3(45.));
  vec3 nn=normalize(n-(.00228+.0021*timberBody)*slope);
  vec3 key=normalize(uKeyDir);
  float visibility=shadow(n);
  vec3 Nw=uView*n;
  vec3 site=(W+uOrigin)/uRoom;
  float shade=transmission(site);
  visibility*=.22+.78*shade;
  float diffuse=max(0.,dot(n,key));
  float upward=sat(.5+.50*Nw.y);
  float front=sat(dot(n,v));
  float fresnel=pow(1.-front,4.2);
  vec3 r=reflect(-v,nn);
  vec3 rw=uView*r;
  vec3 clearRay=uView*reflect(-v,n);
  float rough=clamp(.345+.084*wood.y-.112*glint-.108*rim,.146,.47);
  if(uKey>.5)rough=clamp(.284-.077*rim+.062*wood.y+.057*chip,.15,.45);
  vec3 gallery=room(rw,rough,site);
  float bright=dot(gallery,vec3(.294,.586,.12));
  vec3 toward=normalize(vec3(-site.x,47.2-site.y,-site.z));
  float direct=pow(sat(dot(rw,toward)),12.);
  float topLight=smoothstep(.18,.95,rw.y);
  float strip=pow(sat(bright*1.11),3.);
  float sparkle=pow(sat(dot(r,key)),26.);
  float hot=pow(sat(dot(rw,normalize(vec3(-.58,.65,.44)))),53.);
  float edgeLight=pow(sat(dot(clearRay,normalize(vec3(.29,.76,-.66)))),18.);
  float broad=sat(.48*topLight+.39*strip+.59*direct+.54*sparkle+.41*bright);
  vec3 specColor=mix(vec3(1.,.957,.881),vec3(1.,.791,.485),uNight*.78);
  vec3 polished=gallery*gallery*(.67+.74*direct)+.58*specColor*direct;
  polished+=specColor*(.38*hot+.19*sparkle+.44*edgeLight*rim);
  float radius=length(W*.96);
  float distanceAO=mix(.36,1.,smoothstep(1.36,4.82,radius));
  float ao=mix(distanceAO,1.,uFlight)*mortise();
  float exposed=mix(.38+.62*visibility,1.,uFlight);
  ao*=.76+.24*exposed;
  float sun=visibility*(.086+.914*diffuse);
  float end=smoothstep(uHalf-.41,uHalf,abs(P.x));
  // A splayed reflection from the upper white gallery runs over the
  // end grain and turns the corner where a shoulder breaks the light.
  vec3 door=normalize(vec3(-13.84,31.7,8.17)-site);
  float grazing=pow(sat(dot(rw,door)),7.);
  float pale=pow(sat(dot(Nw,door)),2.);
  float rayWidth=dot(site.xz+sunSlope.xz*(42.-site.y),vec2(.861,-.509));
  float window=exp(-sq((rayWidth+1.07)*.447))+.41*exp(-sq((rayWidth-2.8)*1.36));
  // Two limestone returns at different heights cast a long and a short
  // reflection. Intersect the actual reflected ray with the return planes
  // so the bands of light move across, rather than along with, the shaft.
  vec3 south=site+rw*((16.4-site.z)/max(.14,rw.z));
  vec3 north=site+rw*((24.+site.z)/max(.14,-rw.z));
  float high=exp(-sq((south.y-31.44)*.333)-sq((south.x+9.46)*.142))*smoothstep(.05,.46,rw.z);
  float low=exp(-sq((north.y-20.44)*.278)-sq((north.x+13.)*.119))*smoothstep(.08,.67,-rw.z);
  float turn=pow(sat(dot(rw,normalize(vec3(-.269,.67,-.731)))),54.);
  float returnLight=.308*high+.358*low+.239*turn;
  float slip=.55+.45*visibility;
  vec3 softbox=vec3(1.,.918,.795)*returnLight*(.79+.4*wood.z+.064*grain)*slip;
  // The near probe cannot reproduce the parallax of the white floor
  // from a floating tenon. Trace the reflection to the band of daylight
  // between the plinth and the first level of the gallery.
  vec2 paving=site.xz+site.y*rw.xz/max(.1,-rw.y);
  float radiusOnFloor=length(paving);
  float floorBeam=exp(-sq((radiusOnFloor-15.7)*.209))*smoothstep(.12,.51,-rw.y);
  float pavingLight=floorBeam*(.51+.49*smoothstep(-2.,16.,-paving.y));
  float lit=.332+.552*upward+.766*sun;
  float face=dom.x*smoothstep(uHalf-.08,uHalf-.025,abs(P.x));
  float vertical=smoothstep(.45,1.,Nw.y);
  float under=smoothstep(-.84,.04,Nw.y);
  vec3 c;
  if(uKey<.5){
    // Smoked walnut with oxidised bronze on sleeves and the leading key.
    float bark=.5+.425*sin(27.*uSeed);
    vec3 dark=mix(vec3(.154,.106,.082),vec3(.258,.168,.107),bark);
    vec3 base=dark*(.939+.49*wood.x)+vec3(.086,.042,.025)*wood.x;
    base+=vec3(.064,.054,.043)*(wood.y*.293+wood.z*.378+grain*.156);
    if(uStyle<0.||uStyle>3.5){
      base=bronze*vec3(1.24,1.28,1.36)+vec3(.033,.026,.019);
      base+=vec3(.36,.184,.072)*glint*chip;
      base+=.053*wood.x;
    }
    c=base*lit;
    c+=polished*(.104+.414*fresnel+.143*chip+.045*grain)*slip;
    // Broad side light grazes only the projecting edges and the polished
    // end grain. Floor bounce separates downward faces from the mortises.
    vec3 soft=normalize(vec3(-.626,.69,.42));
    float boxLight=pow(sat(dot(rw,soft)),8.);
    float diffuseLight=pow(sat(dot(Nw,soft)),2.);
    float underside=smoothstep(.13,.94,-Nw.y);
    float cool=pow(sat(dot(rw,normalize(vec3(.59,.56,.62)))),8.);
    c+=vec3(.204,.193,.177)*(boxLight+.36*diffuseLight)*(.623+.41*wood.z);
    c+=vec3(.136,.127,.117)*cool*(.317+.75*visibility);
    c+=vec3(.099,.066,.048)*underside*(.38+.92*wood.z);
    float softEdge=smoothstep(.356,.479,max(abs(P.y),abs(P.z)));
    float polish=.76+.63*wood.z;
    vec3 linen=vec3(.219,.203,.184)*(.53+.84*softEdge)*polish;
    c+=linen*(.21*pale+.41*grazing+.35*window*(.26+.74*sun))*slip;
    c+=vec3(.187,.152,.129)*pow(sat(dot(rw,normalize(vec3(.21,-.89,-.36)))),9.)
      *(.31+.72*wood.z)*(.64+.36*window)*underside;
    c+=vec3(.132,.106,.084)*face*(.12+window+.43*rim)*(.46+.54*visibility);
    c+=softbox*(.806+.284*glint+.36*rim);
    // A second return from the pale gallery behind the lock catches
    // the lower faces. Worn areas break the long specular highlight.
    float balcony=pow(sat(dot(rw,normalize(vec3(-.428,-.171,-.893)))),19.);
    c+=vec3(.236,.153,.11)*balcony*underside*(.7+.54*wood.z+.38*glint+.127*grain);
    c+=gallery*(.031+.117*front+.145*fresnel)*(.51+.53*under);
    c+=specColor*vec3(.174,.109,.049)*glint*chip*(.33+.75*sun);
    c+=rim*(.076*specColor+.281*gallery+.28*polished)*(.59+.46*chip)*slip;
    c*=ao*mix(.721,1.,smoothstep(2.47,5.17,radius));
    c*=.966+.119*uFlight;
    c+=vec3(.56,.45,.312)*rim*(.082+.21*chip+.236*window+.147*pale)*ao*slip;
    if(walnut){
      // A broad reflection along the fibres of the oil finish. The glow
      // narrows at exposed end grain and breaks up in the open vessels.
      vec3 eye=normalize(localEye);
      vec3 halfway=normalize(eye+toLight);
      float bend=.072*sin(P.x*1.19+uSeed*7.3)+.094*wood.x;
      float axial=halfway.x+bend*(halfway.y-.51*halfway.z);
      float grazing=exp(-sq(axial*4.7))*smoothstep(-.22,.31,dot(n,key));
      float lustre=sat(.86+wood.z*.436+.29*wood.y);
      float crosscut=smoothstep(.73,.997,dom.x);
      float honey=1.-smoothstep(.026,.213,abs(P.x+uHalf));
      float figure=clamp(.978+.133*wood.x+.079*wood.y,.72,1.23);
      c*=mix(figure,.927+.16*wood.x,rim);
      c+=vec3(.211,.133,.067)*grazing*(.47+.53*window)*slip*ao*lustre*(1.-crosscut);
      c+=vec3(.122,.082,.045)*crosscut*(.22+window*.46+.24*honey)*lustre*ao;
      c+=vec3(.111,.103,.091)*pavingLight*lustre*(.23+.77*upward)*ao;
      c*=1.-.16*rim*(.81-.48*wood.y);
    }
    if(uStyle< -1.5&&dom.x<.3)c=sleeve(c,(.39+sun+.46*broad)*ao,glint+.63*wood.z);
    if(uStyle>=0.&&dom.x>.77&&face<.2)c*=.48+.49*smoothstep(-.14,.436,P.y);
    if(uStyle>3.5&&uNight>.001){
      float rake=exp(-sq((P.x-.47*P.y-3.11-.1*cos(uTime*.51))*4.83));
      float scrape=sat(1.87*glint+grain*.17);
      c*=1.-uNight*(.27+.16*upward-.31*scrape);
      c+=specColor*uNight*(.105+.22*scrape)*rake*(.38+upward);
    }
    if(uStyle>=0.)c=mix(c,chasing(c,broad,ao),uStyle>3.5?1.:.84+.13*uFlight);
  }else if(uKey<1.5){
    // Oblique mineral layers run through the whole piece. Trace a short
    // refracted segment into the stone, stopping before the opposite cut.
    vec3 dir=refract(-normalize(localEye),normalize(localN),.618);
    float depth=thickness(dir);
    vec3 centre=P+dir*min(.27,.54*depth);
    vec3 vein=P+dir*min(.046,.22*depth);
    vec2 coreUV=vec2(centre.x*.186+.22*centre.z,centre.y*.217-.151*centre.z)+uSeed;
    vec2 outerUV=vec2(vein.x*.314-.227*vein.z,vein.y*.381+.296*vein.z)+uSeed*.677;
    vec3 inner=texture2D(uJade,coreUV,2.36).rgb;
    vec3 jade=texture2D(uJade,outerUV).rgb;
    float cloud=sat(.52+(inner.g-.615)*2.39+(jade.g-.619)*1.09);
    float silk=smoothstep(.218,.491,jade.b);
    float through=exp(-thickness(toLight)*(2.78-1.26*cloud));
    float trans=through*(1.-smoothstep(-.22,.42,dot(n,key)));
    float sideD=dom.y>dom.z?abs(P.z):abs(P.y);
    float thin=max(.71*end,smoothstep(.298,.488,sideD));
    float edgeGlow=exp(-6.8*depth)*(.22+.78*upward);
    float hue=.5+.5*sin(13.64*uSeed);
    vec3 dense=mix(vec3(.051,.087,.049),vec3(.257,.334,.212),cloud);
    dense*=mix(vec3(.86,.968,1.12),vec3(1.12,1.02,.847),hue);
    c=dense*(.674+.457*upward+.454*sun);
    // The translucent end grain receives broad light from the atrium,
    // including the unlit side of a thin shoulder.
    vec3 transmitted=mix(vec3(.26,.287,.107),vec3(.70,.662,.285),cloud);
    float halo=smoothstep(2.46,4.83,radius)*(.76+.24*upward)*(1.-uFlight*.77);
    c+=transmitted*(.35+.50*cloud)*((.292+.297*end)*halo+(.72*trans+.37*thin+.49*edgeGlow)*(.61+.39*slip));
    c+=vec3(.147,.159,.127)*silk*(.36+.26*upward+.26*trans);
    c+=vec3(.173,.186,.161)*pavingLight*(.46+.71*cloud)*slip;
    c+=gallery*(.049+.282*fresnel);
    c+=vec3(.174,.182,.17)*(.47*pale+.66*grazing+.24*window)*slip;
    c+=polished*(.161+.192*strip+.15*fresnel)*slip+softbox*.727;
    c+=vec3(.69,.777,.67)*rim*(.041+.148*sun+.168*broad+.086*cloud);
    c*=ao;
  } else if(uKey<2.5){
    c=vec3(.539,.344,.126)*(.31+.57*lit)+polished*vec3(.51,.467,.34)*slip+
      specColor*(.038*upward+.104*broad+rim*.23);
    vec3 marks=texture2D(uBronze,uv*.55).rgb;
    float rub=.029*sin(87.*uv.x+7.*uv.y)+.026*cos(126.*uv.y-16.*uv.x);
    c+=vec3(.046,.037,.025)*grain+marks.g*.79-.19*chip+rub;
    c+=vec3(.187,.153,.093)*(window+.36+.44*pale);
    // Rolled square studs. Keep the high edge a thin sharp return,
    // with traces of brushed metal around the inset punch.
    vec2 field=P.zy+vec2(.93*uSeed,.67*uSeed);
    vec4 brushed=texture2D(uNoise,field*vec2(.47,2.8));
    float file=brushed.g-.493+.51*(brushed.r-.5)+.15*grain;
    float ox=smoothstep(.113,.26,marks.r+.08*file);
    float margin=max(abs(P.z),abs(P.y));
    float border=1.-smoothstep(.144,.166,margin);
    float shade=exp(-sq((P.y+.339*P.z+.049)*9.3));
    float strike=exp(-sq((P.y+.339*P.z-.072)*22.2));
    float faceLight=dom.x*(1.-smoothstep(.172,.19,margin));
    c*=1.+(.413*file-.29*ox-.08*border-.221*shade)*faceLight;
    c+=vec3(.276,.212,.15)*faceLight*(strike+.31*(1.-border))*(.58+.82*broad);
    c+=vec3(.358,.304,.219)*rim*(.276+.734*broad+.62*bright);
    c*=ao*(.683+.317*visibility);
    float px=max(.0001,max(fwidth(P.y),fwidth(P.z)));
    vec3 mark=incise(c,maker(P.zy),px,broad);
    float stamp=(1.-smoothstep(.018,.041,px))*dom.x*step(abs(abs(P.x)-.028),.003);
    c=mix(c,mark,stamp);
  } else if(uKey<3.5){
    float mouth=1.-smoothstep(-.227,.21,P.x);
    float gold=.071+.49*broad+.18*rim+uGlow*.21;
    c=(bronze*.54+vec3(.17,.092,.031)*lit+vec3(1.,.601,.189)*gold)*(.082+.968*mouth);
    c+=vec3(1.,.61,.216)*(.19+.17*uGlow)*mouth*mouth*sat(n.y+.2);
  } else if(uKey>4.5){
    // A high ribbon window reflected across the chased gold. The streak
    // crosses individual seals at different positions as the lens swings.
    vec2 opening=site.xz+(44.-site.y)*rw.xz/max(.083,rw.y);
    float across=dot(opening,vec2(.97,-.24));
    float beam=exp(-sq((across-8.27)*.34)-sq((opening.y+12.4)*.057));
    float second=exp(-sq((across+12.1)*.42)-sq((opening.y+4.2)*.083));
    vec2 brushUV=P.zy*vec2(.17,1.78)+uSeed;
    vec4 abrasion=texture2D(uNoise,brushUV);
    float stroke=.21*(abrasion.g-.46)+.037*grain+.18*wood.y;
    float corrosion=.47*glint*chip+.088*wood.x;
    vec3 bullion=mix(vec3(.488,.302,.136),vec3(.681,.523,.309),(.48+.48*cos(42.*uSeed)));
    c=(bullion+stroke+bronze*.286-corrosion)*(.38+.337*lit);
    c+=vec3(.131,.105,.054)*(broad+rim+.36*vertical);
    c*=.681+.199*stroke+.201*window;
    c+=vec3(.256,.212,.148)*window*slip;
    c+=polished*vec3(.197,.164,.131)*slip;
    c*=ao*(.55+.45*visibility)*(.75+.25*vertical);
    c+=vec3(1.,.833,.527)*(.517*beam+.16*second)*(.86+.286*abrasion.g)*slip;
    float band=exp(-sq((south.y+.33*south.x-25.37)*.609))*
      smoothstep(.21,.67,rw.z)*(1.-smoothstep(14.,25.,abs(south.x)));
    float aged=smoothstep(.119,.253,bronze.r+.066*stroke);
    c*=.951-.31*aged+.19*stroke;
    c+=vec3(.361,.291,.192)*(.87*band+.61*high+.21*rim)*(.73+.43*abrasion.r);
    c=mix(c,engraving(c,broad+.45*band+.34*high),smoothstep(.68,.97,dom.x));
    c+=vec3(1.,.926,.735)*.301*pow(beam,4.)*slip;
  } else {
    float centre=exp(-dot(P.yz,P.yz)*32.);
    c=bronze*.11+vec3(.023,.015,.011)*lit+vec3(.249,.106,.013)*centre*max(uGlow,.7*uChosen);
  }
  // The silk in the open joint is a short line source. Illuminate both
  // the lip and nearby faces; an occluding face shades its own far side.
  if(uThreadPower>.001){
    vec3 line=uThreadEnd-uThreadStart;
    float along=sat(dot(line,W-uThreadStart)/max(.001,dot(line,line)));
    vec3 light=uThreadStart+along*line-W;
    float d2=dot(light,light);
    vec3 dir=light*inversesqrt(.001+d2);
    float soft=sat(.23+.77*dot(Nw,dir));
    float streak=pow(sat(dot(rw,dir)),8.);
    float halo=(.91+.09*cos(6.*along-1.48*uTime))/(1.+6.4*d2);
    float strength=.58*soft+.33*streak+.14*rim+.17;
    c+=vec3(1.,.636,.265)*uThreadPower*strength*halo*(.74+.49*wood.z);
    // As the tenon leaves the housing, the front cap sees the lit floor.
    // Leave the sockets dark; a rolled edge catches a much narrower lobe.
    float keyFace=smoothstep(.62,.97,-localN.x);
    float capLight=keyFace*uFlight*uThreadPower*ao;
    if(uKey>1.5&&uKey<2.5){
      float reflection=exp(-sq((P.y-.45*P.z+.015)*11.));
      c+=vec3(.432,.324,.196)*capLight*(.22+.26*rim+.39*reflection+.37*wood.z);
    }else if(walnut){
      c+=vec3(.112,.081,.059)*capLight*face*(.54+.83*wood.z);
    }
  }
  // A soft, moving return from the silk on the nearest part of the shaft.
  // Each interval shares the thread's position and travelling highlight.
  if(uLoopPower>.001&&uStyle>=0.){
    float warm=0.;
    for(int i=0;i<4;i++){
      vec3 segment=uLoop[i+1].xyz-uLoop[i].xyz;
      float t=sat(dot(W-uLoop[i].xyz,segment)/max(.001,dot(segment,segment)));
      vec4 source=mix(uLoop[i],uLoop[i+1],t);
      vec3 delta=source.xyz-W;
      float d2=dot(delta,delta);
      vec3 dir=delta*inversesqrt(.0001+d2);
      float diffuse=sat(.12+.88*dot(Nw,dir));
      float shine=pow(sat(dot(rw,dir)),16.);
      float light=.83+.17*cos(47.*source.w-1.54*uTime+.71);
      warm=max(warm,light*diffuse*(.31+.55*shine+.14*rim)/(1.+3.84*d2));
    }
    c+=vec3(1.,.708,.311)*warm*uLoopPower*ao*(.69+.41*wood.z);
  }
  // Pale, raking light on the exposed shoulders. The lower tiers see
  // mostly the dark gallery as the carriage rises through the shaft.
  float shaftLight=smoothstep(15.,24.7,site.y)*(1.-uNight);
  // The ledge and the opening between the brass leaves are visible at
  // different reflection angles. Lay a warm, broken return on the lips,
  // a much dimmer one on unpolished grain and none inside the bore.
  float upperSlit=exp(-sq((south.y+.31*south.x-33.68)*.65)-sq((south.x+5.31)*.176));
  float ledge=exp(-sq((south.y-.19*south.x-28.63)*.62)-sq((south.x+3.31)*.179));
  float warm=(.621*upperSlit+.437*ledge)*smoothstep(.25,.79,rw.z)*shaftLight;
  float finish=walnut?.54:stone?.94:uKey>3.5&&uKey<4.5?0.:1.;
  c+=vec3(1.,.907,.753)*warm*finish*ao*(.57+.61*rim+.29*wood.z+.31*glint);
  // Diffuse return from the western limestone brace. It reaches the
  // exposed ends, while the rest of the roof light falls behind the lock.
  vec3 revealDir=normalize(vec3(-8.35,34.6,14.7)-site);
  float facingWindow=pow(sat(dot(Nw,revealDir)),1.58);
  float exposedEnd=smoothstep(1.42,3.19,site.z-.21*site.x);
  float bounce=shaftLight*exposedEnd*ao*(.21+.79*smoothstep(19.,26.,site.y));
  float reflected=pow(sat(dot(rw,revealDir)),38.);
  vec3 bounceTint=mix(vec3(.916,.872,.772),vec3(.887,.961,.906),float(stone));
  c+=bounceTint*bounce*finish*(.072*facingWindow+.198*reflected+.164*rim)*
     (.57+.67*wood.z+glint*.35);
  vec3 light=normalize(sunSlope);
  float rimRay=pow(sat(dot(normalize(uView*-v),light)),5.);
  float reveal=shaftLight*(.24+.76*visibility)*smoothstep(-.17,.7,dot(Nw,light));
  c+=vec3(1.,.926,.791)*(.097+.149*rimRay)*reveal*(.46+.42*chip+.77*rim);
  c*=1.-.113*shaftLight*(1.-upward)*(1.-visibility);
  // Preserve colour as a broad highlight moves onto the cut face.
  float white=max(c.r,max(c.g,c.b));
  float roll=max(0.,white-.765);
  c*=1.-(roll-roll/(1.+roll*3.3))/max(.001,white);
  c+=vec3(1.,.76,.39)*(.10+.32*rim+.12*fresnel)*uHover;
  // The ceiling and the floor share one volume, integrated by the lens.
  c+=noise*.013;
  c*=1.-.33*uNight;
  c+=specColor*uNight*(.076*pow(max(0.,dot(r,vec3(-.50,.806,-.315))),12.)+.013*topLight);
  // The narrow raking light falls on the engraved face. The back of the
  // sculpture receives only the bounce from its edges until the pullback.
  float close=1.-smoothstep(1.02,1.51,uStep);
  float inFocus=step(3.5,uStyle)*close;
  if(close>0.){
    float rimLight=rim*(.088+.28*hot+.19*sun);
    vec3 indirect=vec3(.012,.008,.005)+c*vec3(.137,.112,.091)+specColor*rimLight;
    c=mix(c,indirect,close-inFocus);
  }
  // Alpha tags the sharp object for the optical pass. All solids write depth.
  c=inscription(c,broad);
  c=mix(c,uInk.rgb,inFocus>.5?1.-smoothstep(.43-.04*P.x,.94-.04*P.x,uStep):uInk.w);
  gl_FragColor=vec4(max(c,vec3(.001)),1.-step(.00001,uChosen)-inFocus);
}
#endif`;

export function createFinish(shared,b,cuts) {
  const vars={
    uCuts:{value:Array.from({length:3},(_,i)=>new Vector3(...(cuts[i]||[0,0,0])))},
    uFlight:{value:0},uHover:{value:0},uChosen:{value:0},
    uLoop:{value:new Float32Array(20)},uLoopPower:{value:0},
    uSeed:{value:(b.id+1)*.391}
  };
  const finish=(key,style=-1,length=b.long)=>new ShaderMaterial({
    uniforms:{...shared,...vars,uKey:{value:key},uStyle:{value:style},uHalf:{value:.5*length}},
    vertexShader,fragmentShader
  });
  return {vars,shaft:finish(b.jade?1:0,b.tag==='x22'?4:b.kind),
    sleeve:finish(0,-2,.62),bronze:finish(0),jade:finish(1,-1,b.back),ring:finish(1,-1,.357),
    gold:finish(2),ochre:finish(3),inside:finish(4),seal:finish(5)};
}
