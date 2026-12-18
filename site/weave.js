import * as T from './lib/three.module.min.js';
import {inlay,binding,cutFrom,cutTo} from './metal.js';

// Keep more contour lines on the six ridges than in the four streams
// crossing the valley. The last bank is the single narrow gold thread.
const ridges=[24,20,24,20,17,16,13,12,11,13];
const smallRidges=[17,16,14,14,12,12,10,9,8,10];
export const windRate=.12;

// The opening and the inlay are a single indexed cloth. Two vertices per
// sample form an antialiased ribbon. Its final position is measured in the
// bronze key's coordinates, so it follows the same camera as the sculpture.
const vertexShader=/*glsl*/`
${inlay}
uniform float uTime,uStep,uFocal,uAspect,uMobile,uFill;
uniform vec2 uPixels,uGate;
attribute vec4 fiber,growth;
varying vec2 head;
varying vec4 filament;
varying vec4 pigment;
varying float glint;
const float PI=3.14159265;
// A fan of sloping ridges. The deep folds travel more slowly than the
// surface ripples. The high points recede as they approach the valley.
float peak(float x,float c,float a,float b){
  float u=(x-c)/mix(a,b,smoothstep(c-.015,c+.015,x));
  return 1./(1.+u*u);
}
float ridge(float x,float f,float band,float t){
  float phase=band*2.372+f*.71;
  float breath=.011*sin(t*.53+phase+7.3*x)+.008*cos(x*13.4-t*.36+phase*2.);
  float u=x+.043*sin(phase*.84)+.026*f+breath;
  float throb=sin(u*35.+phase-t*.89);
  u+=.0068*throb+.0032*cos(u*77.+phase*2.-t*1.22);
  float left=.114*peak(u,-.04,.067,.036)+.245*peak(u,.164,.087,.039)
      +.12*peak(u,.237,.024,.043)+.079*peak(u,.334,.036,.058);
  float right=.074*peak(u,.641,.034,.043)+.119*peak(u,.738,.056,.024)
      +.223*peak(u,.856,.044,.091)+.124*peak(u,.991,.025,.056);
  float fine=sin(69.*u+phase-.65*t)+.71*sin(119.*u+.7*phase-1.16*t)
      +.39*cos(186.*u+t*.83+phase)+.19*sin(329.*u-t*.98);
  float r=mix(left,right,smoothstep(.4,.59,x));
  return r*(.86+.124*cos(phase+u*4.+t*.42)+.088*throb+.036*fine);
}
float threadX(float s){
  return mix(1.03,${cutTo},s)-(1.03+${-cutFrom})*pow(max(0.,1.-s),8.);
}
vec3 pointOnThread(float s,out float join){
  float band=fiber.x, f=fiber.y, seed=fiber.z;
  float time=uTime;
  float x=mix(-.145,1.16,s)+.009*sin(8.*s+time*.65+band);
  float y=.646;
  float phase=19.*x+.67*f-.97*time;
  float wind=.014*sin(phase+.83*band)+.007*cos(phase*1.97-.65*band-.72*time)
            +.004*sin(phase*3.1+.82*band+time);
  float flank=smoothstep(.04,.53,abs(x-.482));
  float current=.648+(.041+.014*flank)*sin(x*8.76-.41-time*.43)
      +.031*cos(14.*x-.28+time*.39)+.021*sin(23.*x+time*.42);
  float depth=1.4;
  if(band<6.){
    // Stagger crests, valleys and saddles in depth. Adjacent fibres share
    // the large wind field but not the capillary waves running along it.
    float crease=ridge(x,f,band,time);
    y=.538+band*(.019+.021*flank)+f*(.045+.043*flank);
    y-=crease*(.94-.066*band-.49*f)*smoothstep(.055,.26,abs(x-.505));
    y+=wind*(.49+.48*f)+.019*sin(9.*x+band*2.14+.8*f+time*.5);
    y+=.016*sin(6.*x+band*1.2-f*1.7-time*.7);
    depth=2.24-.194*band+.21*sin(11.*x+band+time*.4)+.31*f;
  }else{
    float z=band-6.;
    float knot=.5+.5*sin(13.*x-.51*time+.89*z);
    float swell=.029+.078*knot+.061*flank;
    float thickness=band>8.5?.17:1.;
    float ripple=.035*sin(13.*x-.45*time+f*2.83+1.93*z);
    y=current+(f*swell+wind+ripple)*thickness+.056*flank-.038*exp(-33.*(x-.28)*(x-.28));
    y+=smoothstep(.58,.91,x)*(.035*sin(8.*x+.71*time+2.2*z)+.019*thickness);
    depth=1.07+.19*cos(x*11.-time*.51)+.118*f;
  }
  y+=.003*sin(seed*31.+x*42.+time*1.27)+.0019*cos(seed*78.+x*89.-time)
    +.001*sin(seed*64.+x*234.-time*2.1);
  y=mix(y,.635+(y-.618)*.72,uMobile);
  // Free ends stream towards the approaching face in successive waves.
  // The leading end is bound first. The binding front then travels upstream.
  // The tangent probe samples just past the last point. GLSL pow has
  // undefined results for negative bases, even with an integer exponent.
  float freeEnd=max(0.,1.-s);
  float localX=threadX(s);
  float lane=mod(position.z,3.)-1.;
  float mark=spacingAt(localX)*lane;
  float settled=contactAt(localX,uStep);
  float pinch=smoothstep(.59-.495*s,1.14-.54*s,uStep+.045*f+.059*sin(band*1.38));
  float guide=.649+.056*cos(9.3*x-time*.61)+.034*sin(17.*x-time*.73)-.14*s*s;
  y=mix(y,guide,pinch*.86);
  // Keep the unbound ends feeding from outside the lens. As the
  // camera arrives at the cut, the endpoints are already on the far side.
  x-=(.29+.051*seed)*smoothstep(.35,.75,uStep)*(1.-s)*(1.-s);
  float glide=smoothstep(.23,.91,uStep)*sin(PI*s);
  y+=.026*glide*(1.-settled);
  depth=mix(depth,1.026+.22*sin(4.*s),pinch);
  // Preserve the peaks in the central gate of an overscanned print.
  // Extend only the loose ends to the outside of the full sensor.
  float span=mix(1./uGate.x,1.,smoothstep(.39,.625,abs(x-.5)));
  vec3 loose=vec3((2.*x-1.)*uAspect*uFocal*span,(1.-2.*y)*uFocal/uGate.y,-1.)*depth;
  float hair=(seed-.5)*.006*(1.-settled);
  // Preserve the highlight until the curved wire has caught the light.
  float sink=mix(.0064,-.002,smoothstep(.38,.96,settled));
  vec3 engraving=vec3(localX,channelAt(localX)+mark+hair,.469+sink);
  vec3 destination=(modelViewMatrix*vec4(engraving,1.)).xyz;
  // Align to the actual point on the cut BEFORE its burnished lip lights
  // up. Never drag the already seated tail sideways in screen space.
  float until=bindTime(localX)-uStep;
  float spread=.012*(.55+f)+.005*(1.+sin(band));
  float gather=1.-smoothstep(${binding.hold}+spread+.047*pow(freeEnd,6.),.384+spread,until);
  join=1.-smoothstep(-${binding.polish},.089,until);
  vec3 p=mix(loose,destination,gather);
  p.z+=.075*sin(PI*gather);
  return p;
}
// Two independent arms share a curve and a permanent seam. Collapse only
// the as-yet ungrown vertices to the moving tip. No triangles cross the gap.
vec2 grow(inout float s){
  if(uFill>=1.)return vec2(1.,0.);
  #ifdef FLECK
  float right=step(growth.z,s);
  #else
  float right=step(1.5,abs(position.y));
  #endif
  float start=mix(growth.x,growth.y,right);
  float u=clamp((uFill-start)/(growth.w-start),0.,1.);
  float drift=mix(u,u*u*(3.-2.*u),.46);
  float reach=mix(mix(.091,.903,right),growth.z,drift);
  float gap=(reach-s)*(1.-2.*right);
  #ifdef FLECK
  return vec2(mix(smoothstep(.0,.018,gap),1.,smoothstep(.93,1.,u)),0.);
  #else
  if(gap<0.)s=reach;
  float tip=(1.-smoothstep(.0,.014,gap))*(1.-smoothstep(.89,1.,u));
  return vec2(1.-.62*tip,tip*(.24+.68*fiber.z));
  #endif
}
void main(){
  #ifdef FLECK
  float seed=fiber.z;
  float s=fract(position.x+uTime*(.029+.037*seed));
  head=grow(s);
  float join;
  vec3 p=pointOnThread(s,join);
  float lift=position.y*pow(.5+.5*sin(12.*s+seed*7.+uTime*.64),2.)*(1.-join);
  p.y+=lift*.113;
  p.x+=lift*.04*sin(s*31.+uTime*.47);
  gl_Position=projectionMatrix*vec4(p,1.);
  gl_PointSize=clamp((3.4+5.*seed)*uPixels.y/1000.,2.8,14.);
  pigment=fiber;
  glint=pow(.5+.5*cos(s*27.-uTime*1.12+seed*61.),3.);
  filament=vec4(s,lift,position.y,join);
  #else
  float s=position.x, side=sign(position.y);
  head=grow(s);
  float join,after;
  vec3 p=pointOnThread(s,join);
  vec3 next=pointOnThread(s+.001,after);
  vec4 centre=projectionMatrix*vec4(p,1.);
  vec4 delta=projectionMatrix*vec4(next-p,0.);
  vec2 along=normalize((delta.xy*centre.w-centre.xy*delta.w)*uPixels+vec2(1.e-9));
  vec2 normal=vec2(-along.y,along.x);
  float seed=fiber.z;
  glint=pow(max(0.,dot(along,vec2(.77,.638))),7.)*(1.-join);
  float width=mix(.19+.277*seed,.1,join)*clamp(uPixels.y/970.,.9,2.);
  float offset=side*(width+.94);
  centre.xy+=normal*offset*2.*centre.w/uPixels;
  filament=vec4(s,offset,width,join);
  pigment=fiber;
  gl_Position=centre;
  #endif
}
`;
const fragmentShader=/*glsl*/`
varying vec4 filament,pigment;
varying float glint;
uniform float uTime;
varying vec2 head;
void main(){
  if(head.x==0.)discard;
  #ifdef FLECK
  vec2 p=(gl_PointCoord-.5)*2.;
  float d=dot(p,p),s=filament.x;
  float a=(.91*exp(-31.*d)+.147*exp(-4.*d))*glint;
  a*=smoothstep(.02,.12,s)*(1.-smoothstep(.87,.985,s))*(1.-filament.w);
  gl_FragColor=vec4(mix(vec3(1.,.69,.305),vec3(1.,.963,.853),pigment.w),a*head.x);
  #else
  float s=filament.x,w=filament.z,d=abs(filament.y),join=filament.w;
  float band=pigment.x,seed=pigment.z, f=pigment.y;
  float light=.5+.5*cos(36.*s-1.38*uTime+band*3.+f*2.7);
  float shift=.5+.5*sin(61.*s-2.03*uTime+1.3*f+seed*2.41);
  float wave=.5+.5*cos(14.*s-uTime*1.4+band*.46+.88*f);
  float sparks=pow(.5+.5*sin(167.*s+seed*762.-uTime*6.1),32.)*pow(light,6.);
  float gleam=.45*pow(shift,5.)+.87*pow(wave,13.)+1.29*sparks;
  float alpha=(1.-smoothstep(max(0.,w-.6),w+.74,d))*min(1.,1.53*w);
  vec3 ag=mix(vec3(.364,.415,.501),vec3(.985,.971,.929),seed*.46+light*.53);
  vec3 au=mix(vec3(.589,.311,.106),vec3(1.,.826,.477),seed*.37+wave*.66);
  vec3 col=mix(ag,au,pigment.w);
  col+=vec3(1.,.829,.527)*gleam*.43;
  col=mix(col,vec3(.849,.644,.326)+vec3(.18,.207,.18)*shift,join);
  float gain=.047+.31*seed+.185*pigment.w;
  if(band<6.){
    float crest=smoothstep(.11,.47,-f);
    float gleamBand=pow(.5+.5*cos(8.17*f+2.19*band+12.2*s-uTime*.64),5.);
    float glisten=glint*(.31+crest*.75+gleamBand*1.57);
    gain*=mix(.89,1.13,smoothstep(0.,2.,band))*(.74+.63*gleamBand+1.15*glisten+.81*crest);
    col+=vec3(.44,.38,.31)*glisten;
  }
  float weave=.36+.58*light+.19*shift+.19*wave+gleam;
  gain*=1.-.74*join;
  col+=head.y*vec3(.65,.49,.25);
  gl_FragColor=vec4(col,clamp(alpha*gain*(weave+head.y*1.38)*head.x,0.,1.));
  #endif
}
`;

// Pack a pair of departure times, the meeting point on the curve and
// the joining time into four normalised bytes. Keep the rhythm repeatable
// across reloads. A few leading strands cross the valley well before the rest.
function threadTiming(id){
  const sample=k=>{
    const n=Math.sin((id+1)*71.917+k*111.73)*45347.221;
    return n-Math.floor(n);
  };
  const meet=.364+.268*sample(2);
  const finish=id%19===0?.228+.27*sample(3):.479+.521*sample(3)**.59;
  const delay=k=>finish*.57*sample(k);
  return [delay(0),delay(1),meet,finish].map(v=>Math.round(255*v));
}

export function makeWeave(shared,macro,compact){
  const uniforms={...shared,uTime:shared.uWind||shared.uTime,uFill:shared.uFill||{value:1}};
  const bands=compact?smallRidges:ridges,divisions=compact?208:320;
  const points=[],fibres=[],timing=[],indices=[],threads=[];
  for(const [band,count] of bands.entries())for(let j=0;j<count;j++){
    const id=threads.length, u=j/(count-1);
    const f=u-.5+.033*Math.sin(u*18+band*.85);
    const seed=(id*.61803398+.31)%1;
    const gilt=+(band===9||band===8&&j%7===0||band===4&&j===9);
    const growth=threadTiming(id),seam=growth[2]/255;
    const cut=Math.round(seam*divisions);
    threads.push({id,growth,fiber:[band,f,seed,gilt]});
    function pair(s,arm,connect){
      const first=points.length/3;
      for(const side of [-arm,arm]){
        points.push(s,side,id);
        fibres.push(band,f,seed,gilt);
        timing.push(...growth);
      }
      if(connect)indices.push(first-2,first-1,first,first,first-1,first+1);
    }
    for(let i=0;i<cut;i++)pair(i/divisions,1,i>0);
    pair(seam,1,true);
    pair(seam,2,false);
    for(let i=cut+1;i<=divisions;i++)pair(i/divisions,2,true);
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('fiber',new T.Float32BufferAttribute(fibres,4));
  geometry.setAttribute('growth',new T.Uint8BufferAttribute(timing,4,true));
  geometry.setIndex(indices);
  const mat=new T.ShaderMaterial({uniforms,vertexShader,fragmentShader,
    // Preserve the silk in the macro focus mask, even in front of a distant beam.
    blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    side:T.DoubleSide,transparent:true,forceSinglePass:true,depthWrite:false});
  const cloth=new T.Mesh(geometry,mat);
  cloth.frustumCulled=false;cloth.renderOrder=5;
  // A few bright points drift with their parent threads and settle with them.
  const dust=new T.BufferGeometry(),motes=[],labels=[],schedules=[];
  for(let k=1;k<=(compact?81:121);k++){
    const seed=k*.754877666%1;
    const thread=threads[k*89%threads.length];
    motes.push(k*.38196601%1,k%4===2?0:seed*seed*(k%3===0?-.48:1),thread.id);
    labels.push(...thread.fiber);
    schedules.push(...thread.growth);
  }
  dust.setAttribute('position',new T.Float32BufferAttribute(motes,3));
  dust.setAttribute('fiber',new T.Float32BufferAttribute(labels,4));
  dust.setAttribute('growth',new T.Uint8BufferAttribute(schedules,4,true));
  const glints=new T.Points(dust,new T.ShaderMaterial({uniforms,
    vertexShader,fragmentShader,defines:{FLECK:1},transparent:true,depthWrite:false,
    blending:T.AdditiveBlending}));
  glints.frustumCulled=false;glints.renderOrder=6;
  cloth.add(glints);
  cloth.layers.enable(2);glints.layers.enable(2);
  cloth.follow=(step,key=macro)=>{
    cloth.visible=step<1.17;
    cloth.position.copy(key.pose.p);cloth.quaternion.copy(key.pose.q);
  };
  return cloth;
}
