import {BufferGeometry,Float32BufferAttribute,Mesh,Group,ShaderMaterial,DoubleSide,
  CustomBlending,SrcAlphaFactor,OneMinusSrcAlphaFactor,ZeroFactor,
  CatmullRomCurve3,MathUtils} from './lib/three.module.min.js';
import {V,apply,worldAt,fade,smooth,inPortrait,localPoint,focusCamera,bridgeAt} from './optics.js';
import {PANORAMA} from './content.js';
import {makeWeave} from './weave.js';
import {makeCourses} from './courses.js';
import {inlay,forkInlay} from './metal.js';

const {lerp}=MathUtils;
const PI=Math.PI,TAU=2*PI;
const bevelLead=.044;
function random(seed) {
  return ()=> { seed=(Math.imul(1664525,seed)+1013904223)>>>0; return seed/4294967296; };
}
// Camera-facing ribbons. Their centre lines live in the world, their edges
// are antialiased in pixel space even across a two-order-of-magnitude dolly.
const vertexShader=/*glsl*/`
attribute vec4 thread;
attribute vec3 tangent3;
attribute float strength;
#ifdef TETHERED
attribute float anchor;
uniform vec3 uPull[27];
#endif
uniform float uTime,uMotion,uWidth;
uniform vec2 uPixels;
varying vec4 wire;
varying float grain;
#ifdef FORK
${inlay}
${forkInlay}
uniform float uLength,uSpan;
vec3 depart(vec3 freePoint,float lane){
  float t=freePoint.x;
  float x=.5*uLength-${bevelLead}+t*uSpan;
  vec2 channels=forkAt(.5+x/uLength);
  float y=(lane<2.5?channels.x:channels.y)+spacingAt(x)*laneAt(lane);
  // Ride the face into the bevel. Let individual fibres depart gradually
  // with the same tangent, whatever the length of the open gap.
  return mix(vec3(t,y,.4693),freePoint,smoothstep(.008,.183,t));
}
#endif
#ifdef STREAM
varying vec3 optics;
uniform float uFocal;
uniform highp sampler2D uGuide;
uniform vec4 uCaption;
uniform vec2 uGate;
uniform float uMobile;
#ifdef SILK_FOCUS
uniform float uPlane;
#endif
#endif
void main(){
  float t=thread.x, kind=thread.z, seed=thread.w;
  vec3 centre=position, along=tangent3;
  #ifdef FORK
  float lane=floor(kind*.5);
  kind=mod(kind,2.);
  if(t<.21){
    centre=depart(position,lane);
    along=depart(position+.5*tangent3,lane)-depart(position-.5*tangent3,lane);
  }
  #endif
  #ifdef STREAM
  // Carry the whole cross-section from the suspended lock to the floor.
  // Position.xy are offsets across the bundle, z is the knot.
  int knotIndex=int(position.z);
  vec4 path=texelFetch(uGuide,ivec2(knotIndex,0),0);
  vec4 guide=texelFetch(uGuide,ivec2(knotIndex,1),0);
  vec4 frame=texelFetch(uGuide,ivec2(knotIndex,2),0);
  vec3 crosswise=frame.xyz;
  vec3 up=cross(crosswise,guide.xyz);
  // Contract through a tight turn instead of flipping a unit normal.
  up*=inversesqrt(.00084+dot(up,up));
  up=mix(vec3(0.,1.,0.),up,frame.w);
  float gust=sin(8.8*t-uTime*(.15+.11*seed)+seed*17.27);
  float phase=31.*t-uTime*1.06+seed*.68+frame.w*1.24*gust;
  float wave=sin(phase)+.39*sin(phase*2.13+seed*3.)+.19*cos(phase*3.29+seed*8.);
  float sweep=sin(20.*t-uTime*.67+seed*5.);
  float free=smoothstep(.01,.14,t)*(1.-smoothstep(.82,.994,t));
  vec2 ripple=free*vec2(.187*wave+.11*sweep,.212*cos(phase*.72+seed*2.)+.096*cos(phase*2.4+seed*3.));
  // Leave the tips free in the air. Only the sill gathers them to a point.
  float spread=mix(smoothstep(0.,.21,t)*(1.-smoothstep(.72,.997,t)),1.,frame.w);
  vec2 off=position.xy*spread+ripple;
  vec2 slope=tangent3.xy;
  if(frame.w>0.){
    // Five wisps overtake and cross one another. They separate on the
    // rising side of a billow and comb back together on its way down.
    float wisp=floor(seed*5.)-2.;
    float eddy=13.8*t-uTime*(.46+.038*wisp)+1.36*wisp;
    float lift=sin(8.2*t+uTime*.239+seed*1.6);
    float curl=sin(eddy+.81*lift);
    float roll=frame.w*(.93*lift+.67*curl);
    float co=cos(roll),si=sin(roll);
    mat2 twist=mat2(co,si,-si,co);
    slope=twist*slope;
    off=twist*off+frame.w*(.97+.54*lift)*vec2(.49*curl+.25*lift,
      .56*cos(.87*eddy-.4*lift)+.19*sin(25.*t+seed*47.-uTime*.61));
    // Only a few fibres peel away at a time. Their swell moves down
    // the length of the strand and the same fibres fold back into it.
    float stray=smoothstep(.72,.98,seed)*smoothstep(-.62,.93,gust);
    off+=stray*frame.w*free*vec2(1.78*lift+.65*curl,1.46*curl-.74*lift);
    // The guide includes the clearance to the moving tenons all the way
    // down. Do not release the outer fibres while a shaft is still turning.
    float r2=dot(off,off)*path.w*path.w/(guide.w*guide.w);
    off*=inversesqrt(sqrt(1.+r2*r2));
  }
  centre=path.xyz+path.w*(crosswise*off.x+up*off.y);
  // Leave the turning lock's outer corners inside a clear sphere.
  float reach=max(.01,length(centre));
  float inward=max(0.,6.36-reach);
  centre*=1.+frame.w*inward*inward/((.31+inward)*reach);
  along=guide.xyz+path.w*spread*(crosswise*slope.x+up*slope.y);
  #endif
  #ifdef TETHERED
  if(anchor>=0.){
    vec3 endShift=uPull[int(anchor)];
    centre+=t*endShift;
    along+=endShift/24.;
  }
  #endif
  vec4 eye=modelViewMatrix*vec4(centre,1.);
  vec4 c=projectionMatrix*eye;
  vec4 delta=projectionMatrix*modelViewMatrix*vec4(along,0.);
  vec2 normal=normalize((delta.xy*c.w-c.xy*delta.w)*uPixels+vec2(1.e-7));
  normal=vec2(-normal.y,normal.x);
  float movement = sin(t*17.+seed*31.+uTime*.8)+.48*sin(t*36.-uTime*1.3+seed*18.);
  float width=uWidth*(.62+.81*seed)*max(.85,uPixels.y/940.);
  #ifdef STREAM
  float satin=step(1.5,kind);
  float density=clamp(uPixels.y/(2.*uFocal*max(1.,-eye.z)),.5,24.);
  float knot=pow(.5+.5*cos(194.*t-6.09*uTime+seed*258.),11.);
  float jet=knot*pow(.5+.5*cos(59.*t-1.92*uTime+seed*51.),4.);
  width*=.54+.49*smoothstep(1.3,7.7,density);
  width+=jet*(.25+.67*seed);
  width=mix(width,clamp(density*(.063+seed*.096),1.,21.),satin);
  if(kind>3.5)width=clamp(density*(.263+seed*.14),3.8,26.);
  optics=vec3(width,jet,frame.w);
  #endif
  float side=thread.y*(width+1.06);
  float offset=movement*uMotion*sin(3.14159*t)*(.35+.92*seed);
  #ifdef FORK
  offset*=smoothstep(.02,.17,t);
  #endif
  c.xy+=normal*(side+offset)*2.*c.w/uPixels;
  wire=vec4(t,side,kind,seed);
  grain=strength;
  #ifdef STREAM
  grain*=mix(1.,.857,frame.w)*smoothstep(.6,3.,-eye.z);
  vec2 uv=.5+.5*vec2(1.,-1.)*c.xy*uGate/max(.2,c.w);
  float shade=1.-smoothstep(.27,.96,length((uv-uCaption.xy)/vec2(.38,.49)));
  shade=mix(shade,1.-smoothstep(.305+.052*uCaption.w,.51,uv.y),uMobile);
  grain*=1.-.72*uCaption.z*shade*frame.w;
  #ifdef SILK_FOCUS
  float coc=abs(1.-uPlane/max(.2,-eye.z));
  grain*=frame.w*(1.-.85*smoothstep(.12,.74,coc))*(1.-.82*uCaption.z*shade);
  #else
  grain*=1.-frame.w*.48;
  #endif
  #endif
  gl_Position=c;
}`;
const fragmentShader=/*glsl*/`
varying vec4 wire;
varying float grain;
uniform float uTime,uOpacity,uWidth;
#ifdef FORK
uniform float uSpan;
#endif
uniform vec2 uPixels;
#ifdef STREAM
varying vec3 optics;
#endif
#ifdef SILK_FOCUS
uniform highp sampler2D uDepth;
#endif
void main(){
  #ifdef SILK_FOCUS
  if(gl_FragCoord.z>texelFetch(uDepth,ivec2(gl_FragCoord.xy),0).x)discard;
  #endif
  float t=wire.x,k=wire.z,seed=wire.w,d=abs(wire.y);
  float a=.5+.5*cos(t*(22.+7.*seed)-uTime*1.65+seed*8.);
  float b=.5+.5*sin(t*51.+uTime*.59+seed*33.);
  float fleck=pow(a,14.)*pow(b,4.);
  float gleam=pow(.5+.5*cos(t*10.-uTime*1.47+seed*1.95),14.);
  float width=uWidth*(.62+.81*seed)*max(.85,uPixels.y/940.);
  #ifdef STREAM
  // Specular points use an exact second sample of a strand, including
  // its wind displacement. The projected derivative keeps the flashes
  // short on a foreshortened turn and long along a grazing reflection.
  if(k>3.5){
    float pitch=2.77+seed*1.95;
    float centre=fract(t*pitch-uTime*(.078+seed*.049)+seed*31.74)-.5;
    float x=centre/clamp(pitch*fwidth(t),.000029,.006);
    float radius=optics.x;
    float beat=.5+.5*cos(51.*t-1.09*uTime+seed*9.);
    float metal=mod(k,2.);
    float core=exp(-x*x/(.75+.88*radius)-d*d*.93);
    float trail=exp(-abs(x)*.94/radius-abs(d)*1.67);
    float glow=exp(-(x*x*.43+d*d)*6.8/(radius*radius));
    float light=(.26+.84*beat*beat)*(.69+.48*metal)*(core+.57*trail+.31*glow);
    light*=1.+optics.z*(.87+1.46*beat);
    light*=smoothstep(.09,.21,t)*(1.-smoothstep(.91,1.,t))*grain;
    vec3 sun=mix(vec3(.98,.987,1.),vec3(1.,.912,.684),metal*(1.-core));
    gl_FragColor=vec4(sun,clamp(light,0.,1.));
    return;
  }
  float satin=step(1.5,k);
  k=mod(k,2.);
  width=optics.x;
  #endif
  float alpha=1.-smoothstep(max(0.,width-.56),width+.77,d);
  alpha*=min(1.,width*1.71);
  vec3 silver=mix(vec3(.474,.517,.556),vec3(1.,.979,.927),.29+.52*a+.31*gleam);
  vec3 gold=mix(vec3(.582,.302,.078),vec3(1.,.824,.503),.33+.48*a+.18*b);
  vec3 rgb=mix(silver,gold,k)+vec3(1.,.87,.53)*(.73*fleck+.52*gleam);
  float tip=smoothstep(0.,.041,t)*(1.-smoothstep(.94,1.,t));
  #ifdef FASTENED
  tip=1.;
  // A small travelling glint, with an aureole just inside each socket.
  float shuttle=pow(.5+.5*cos(15.*t-uTime*3.28+seed*1.3),19.);
  float lit=exp(-17.*min(t,1.-t));
  rgb+=vec3(1.,.759,.38)*(.48*shuttle+.37*lit);
  alpha*=.86+.49*shuttle+.16*lit;
  #ifdef FORK
  float loose=smoothstep(.014,.22,t);
  tip=smoothstep(0.,.021,t*uSpan)*mix(.64,1.,loose);
  rgb=mix(vec3(.791,.578,.31),rgb,loose);
  #endif
  #endif
  #ifdef STREAM
  float current=pow(.5+.5*cos(t*47.-uTime*1.54+seed*1.42),8.);
  float sun=pow(.5+.5*cos(t*776.-uTime*24.46+seed*191.),11.)*optics.y;
  float bead=pow(.5+.5*cos(t*421.-uTime*13.13+seed*143.),9.);
  float shine=(sun*3.4+optics.y*(.51+2.3*bead))*(1.-.55*optics.z);
  rgb+=vec3(1.,.854,.63)*(.14*current+shine);
  rgb=mix(rgb,mix(vec3(.525,.598,.663),vec3(.962,.842,.626),k)
    +vec3(.368,.342,.311)*(.41*a+.61*gleam+.47*current),satin*.7);
  float softness=exp(-3.27*pow(d/width,2.));
  alpha=mix(alpha,softness,satin)*(.61+.84*current+shine+.43*satin);
  float glint=pow(.5+.5*sin(17.*t-.78*uTime+seed*2.1),5.);
  rgb+=optics.z*(.11+.34*glint)*mix(vec3(.82,1.,.927),vec3(1.,.818,.513),k);
  alpha*=1.+optics.z*(.08+.64*glint);
  alpha*=mix(.39+.61*smoothstep(.07,.53,t),1.,optics.z);
  rgb*=mix(vec3(.676,.703,.706),vec3(.99,.963,.899),smoothstep(.18,.81,t));
  float ends=smoothstep(.015+.05*seed,.15+.04*seed,t)*
    (1.-smoothstep(.80+.06*seed,.94+.055*seed,t));
  tip=mix(smoothstep(.017,.19,t),ends,optics.z);
  #ifdef SILK_FOCUS
  alpha*=1.32;
  rgb=mix(rgb,vec3(1.,.906,.721),.28);
  #endif
  #endif
  gl_FragColor=vec4(rgb,clamp(tip*grain*uOpacity*alpha*(.53+.47*a+.29*b+.68*gleam+1.6*fleck),0.,1.));
}`;

function skein(shared,width,motion,seed,offsets=null,stream=false) {
  const p=[], guide=[], attrs=[], idx=[], weight=[],anchors=[];
  const rnd=random(seed);
  function trace(curve,n,gold,opacity,anchor=-1,tone=rnd()) {
    const points=[],base=p.length/3;
    for(let i=0;i<=n;i++) points.push(curve(i/n));
    for(let i=0;i<=n;i++) {
      const a=points[Math.max(i-1,0)], b=points[Math.min(i+1,n)];
      const id=p.length/3;
      for(const side of [-1,1]){
        p.push(points[i].x,points[i].y,points[i].z);
        guide.push(b.x-a.x,b.y-a.y,b.z-a.z);
        attrs.push(i/n,side,gold,tone);weight.push(opacity);
        if(offsets)anchors.push(anchor);
      }
      if(i>0)idx.push(id-2,id-1,id,id,id-1,id+1);
    }
    return {tone,base};
  }
  function finish(sharp=false,fastened=false) {
    const geom=new BufferGeometry();
    geom.setAttribute('position',new Float32BufferAttribute(p,3));
    geom.setAttribute('tangent3',new Float32BufferAttribute(guide,3));
    geom.setAttribute('thread',new Float32BufferAttribute(attrs,4));
    geom.setAttribute('strength',new Float32BufferAttribute(weight,1));geom.setIndex(idx);
    if(offsets)geom.setAttribute('anchor',new Float32BufferAttribute(anchors,1));
    const mat=new ShaderMaterial({defines:offsets?{TETHERED:1}:stream?{STREAM:1}:{},uniforms:{uTime:shared.uTime,uPixels:shared.uPixels,uFocal:shared.uFocal,uPull:{value:offsets},
      uOpacity:{value:1},uWidth:{value:width},uMotion:{value:motion}},
      vertexShader,fragmentShader,transparent:true,depthWrite:false,side:DoubleSide,forceSinglePass:true});
    // The lens mask belongs to the near fibres too. Keep the actual
    // background in the gaps but don't diffuse the silk across the bevel.
    if(fastened)mat.defines.FASTENED=1;
    if(sharp){
      mat.blending=CustomBlending;
      mat.blendSrc=SrcAlphaFactor;mat.blendDst=OneMinusSrcAlphaFactor;
      mat.blendSrcAlpha=ZeroFactor;mat.blendDstAlpha=OneMinusSrcAlphaFactor;
    }
    const mesh=new Mesh(geom,mat);mesh.frustumCulled=false;mesh.renderOrder=4;
    mesh.level=(v)=>{mesh.visible=v>.005;mat.uniforms.uOpacity.value=Math.min(1,v);};
    return mesh;
  }
  return {rnd,trace,finish};
}

function connecting(shared,{id,long,tag}){
  const {trace,rnd,finish}=skein(shared,.456,.87,id+202);
  const fork=tag==='x12';
  for(let i=0;i<64;i++){
    // Pack the five exits in the high bits of the existing material tag.
    const lane=fork?i%5:0,branch=fork?(lane<3?1:-1):0;
    const gold=i%4===0 || i%7===0, y=rnd()-.5,z=rnd()-.5, seed=rnd()*6.28;
    trace(t=>{
      const w=Math.sin(PI*t);
      const h=.112*Math.cos(5.7*t+id)*(1+.66*y);
      const helix=branch*(.258*Math.cos(t*PI)+.045*Math.cos(t*3.9*PI));
      const spread=fork?smooth(0,.47,t):1;
      return V(t,
        h*w+helix+y*((branch<0?.017:.046)+.127*w)+.044*Math.sin(11*t+seed)*w,
        z*(.003+.146*spread)+.072*Math.sin(t*7.5+.46*seed)*w+branch*.079*Math.sin(PI*t)
          +(fork?.469*(1-smooth(0,.82,t)):0));
    },fork?112:67,2*lane+Number(gold),(gold?.42:.147)+rnd()*.37);
  }
  const cord=finish(true,true);
  cord.lead=fork?bevelLead:.133;
  if(fork){
    cord.material.defines.FORK=1;
    cord.material.uniforms.uLength={value:long};
    cord.material.uniforms.uSpan={value:0};
  }
  return cord;
}

// Short unspun strands run between the cut faces on the piano piece. Both
// ends sit just inside the mortise. They ride its transform during release.
function bridge(shared) {
  const {trace,rnd,finish}=skein(shared,.55,.69,807);
  for(const [k,mid,width] of [[0,-.58,.77],[1,1.18,.63]]) {
    for(let i=0;i<(k?14:31);i++){
      const s=rnd()*6.28,depth=rnd()-.5,bias=rnd()-.5;
      trace(t=>{
        const bow=Math.sin(t*PI);
        return V(mid+(t-.5)*(width+.122),
          .323-.061*bow+.092*bias+.032*Math.sin(s+t*8.)*bow,
          .164+depth*.178+.104*bow*Math.sin(s+t*2.38));
      },35,+(i%3!==0),.46+.44*rnd());
    }
  }
  return finish(true,true);
}

function pulse(shared,frame,beams) {
  const offsets=beams.map(()=>V()),ends=[];
  const {trace,rnd,finish}=skein(shared,.47,1.4,183,offsets);
  const o=V();
  for(const b of beams) {
    const dest=localPoint({p:b.release.anchor,q:b.q},-b.long*.49);
    ends.push(dest);
    const axis=dest.clone().sub(o).normalize();
    const ortho=axis.clone().cross(V(.23,.91,.08)).normalize();
    const ortho2=ortho.clone().cross(axis);
    for(let i=0;i<9;i++){
      const phase=rnd()*4,u=rnd()-.5,v=rnd()-.5;
      trace(t=>o.clone().lerp(dest,t)
        .addScaledVector(ortho,Math.sin(t*PI)*(.31*Math.sin(7*t+b.id)+u*.44+.12*Math.cos(12*t+phase)))
        .addScaledVector(ortho2,(v*.23+.088*Math.cos(18*t+phase))*Math.sin(t*PI)),48,i%4?0:1,.2+rnd()*.53,b.id);
    }
  }
  for(let i=0;i<90;i++){
    const y=rnd()-.5;
    const pts=[[-.12,.97],[.14,.812],[.327,.707],[.44,.618],[.497,.516],[.531,.441]];
    const line=new CatmullRomCurve3(pts.map(([x,h],j)=>worldAt(frame,x,h+(5-j)*y*.028,10+j*1.77)));
    trace(t=>line.getPoint(t),87,+!(i%3),rnd()*.61);
  }
  const strands=finish();
  strands.follow=()=>{
    for(const b of beams){
      offsets[b.id].set(.49*b.long,0,0).applyQuaternion(b.pose.q).add(b.pose.p).sub(ends[b.id]);
    }
  };
  return strands;
}

function braids(shared,small,beams) {
  const {trace,rnd,finish}=skein(shared,.39,.63,163,null,true);
  const mirrorIndex=[],fineIndex=[];
  const count=small?65:112,segments=small?144:232;
  const courses=makeCourses(segments,true,beams);
  for(let bank=0;bank<2;bank++){
    const bodies=small?7:12,highlights=[];
    for(let i=-bodies;i<count;i++){
      const thread=(i+bodies)%6, satin=i<0;
      const gold=thread===2||thread===4&&i%3===0;
      const dx=rnd()-.5,h=rnd()-.5,phase=rnd()*TAU;
      // Use a stride independent of the material, focus and mirror samples.
      const guide=bank+((i+bodies)%5===1?2:0);
      const curve=t=>{
        const knot=guide*(segments+1)+Math.round(t*segments);
        const swell=1+.41*Math.sin(17*t+.37*thread)+.18*Math.cos(37*t-.25*thread);
        const wave=.37*Math.sin(14*t+.69*thread)+.16*Math.cos(27*t+thread*1.14);
        const edge=i%17===0&&!gold&&!satin?2.76:1;
        const x=(thread-2.5)*.312*swell+dx*(gold?.29:.91)*edge+wave+.09*Math.sin(31*t+phase);
        return V(x,h*(gold?.27:.64)+.444*Math.sin(13*t+thread*.91)-Number(satin)*.039,knot);
      };
      const strength=satin?.043+rnd()*.051:(gold?.37:.128)+rnd()*.297;
      const {tone,base}=trace(curve,segments,Number(gold)+Number(satin)*2,strength);
      if(!satin&&(i%4===0||i%7===2)){
        for(let j=0;j<segments;j++){
          const k=base+2*j;
          fineIndex.push(k,k+1,k+2,k+2,k+1,k+3);
        }
      }
      // At quarter resolution only the broad strokes and a sample of the
      // filaments survive the stone's roughness. Reuse their exact vertices.
      if(!small&&(satin||i%4===1)){
        for(let j=0;j<segments;j+=3){
          const k=base+2*j,end=base+2*Math.min(j+3,segments);
          mirrorIndex.push(k,k+1,end,end,k+1,end+1);
        }
      }
      if(i>=0&&(i<6||gold&&i%29===11))highlights.push({curve,gold,tone});
    }
    for(const {curve,gold,tone} of highlights)trace(curve,segments,4+Number(gold),1,-1,tone);
  }
  const stream=finish();
  Object.assign(stream.material.uniforms,{
    uGuide:{value:courses.guide},uCaption:shared.uCaption,uGate:shared.uGate,uMobile:shared.uMobile
  });
  stream.renderOrder=2;
  function subset(index,mat){
    const geometry=new BufferGeometry();
    for(const [name,attr] of Object.entries(stream.geometry.attributes))geometry.setAttribute(name,attr);
    geometry.setIndex(index);
    const mesh=new Mesh(geometry,mat);
    mesh.frustumCulled=false;
    return mesh;
  }
  const reflection=small?null:subset(mirrorIndex,stream.material);
  // The resolved depth behind a translucent thread belongs to the wall.
  // Reconstruct the near fibres at their own focus after the lens pass.
  const fine=subset(fineIndex,new ShaderMaterial({
    defines:{STREAM:1,SILK_FOCUS:1},uniforms:{...stream.material.uniforms,
      uDepth:shared.uDepth,uPlane:shared.uPlane},
    vertexShader,fragmentShader,transparent:true,depthTest:false,depthWrite:false,
    side:DoubleSide,forceSinglePass:true
  }));
  return {stream,reflection,courses,fine};
}
function tail(shared,b,base) {
  const {trace,rnd,finish}=skein(shared,.64,1.26,271);
  const h=-b.long*.5;
  const view=focusCamera(base,b.floating,b.long,b.kind,1);
  const m=inPortrait(view.aspect);
  const routes=[[.802,.811,.884,.61],[.74,.841,.944,.713],[.596,.826,.957,.807],[.453,.846,.907,.868],[.291,.923,.709,.895],[.036,1.152,.215,1.043]];
  const inv=b.floating.q.clone().invert();
  for(let i=0;i<45;i++){
    const a=rnd()-.5, phase=rnd()*6.28;
    const pts=[V(h+.22,.088*a,.028*Math.sin(phase)),V(h-.178,.146*a,.025*Math.sin(phase))];
    routes.forEach(([x,y,mx,my],j)=>{
      const u=lerp(x,mx,m)+a*(.018+.009*j);
      const v=lerp(y,my,m)+a*(.032+.01*j)+.008*Math.cos(phase+j);
      pts.push(worldAt(view,u,v,lerp(3.74,10,m)-.09*j)
        .sub(b.floating.p).applyQuaternion(inv));
    });
    const c=new CatmullRomCurve3(pts);
    trace(t=>c.getPoint(t),127,+(i%3!==0),.45+.49*rnd());
  }
  return finish(true);
}

export function makeSilk(shared,lock,small,opening=makeWeave(shared,lock.macro,small)){
  const group=new Group();
  const lifted=bridge(shared),{stream:silk,reflection,courses,fine}=braids(shared,small,lock.beams);
  group.add(opening,lifted,silk);
  const cords=lock.keys.map(b=>{
    const thread=connecting(shared,b);group.add(thread);return thread;
  });
  let tails=[],halo;
  function layout(frames) {
    courses.layout();
    for(const obj of [halo,...tails.map(t=>t.thread)].filter(Boolean)){
      group.remove(obj);obj.geometry.dispose();obj.material.dispose();
    }
    tails=lock.beams.filter(b=>b.kind===3)
      .map(b=>({b,thread:tail(shared,b,frames[PANORAMA])}));
    halo=pulse(shared,frames.flight,lock.beams);
    group.add(halo,...tails.map(t=>t.thread));
  }
  function pose(t,focus,id,orbit,windTime=shared.uTime?.value) {
    const first=lock.beams[0],flight=t-(PANORAMA-1);
    opening.follow(t,lock.macro);
    silk.level((small?.71:.618)*smooth(1.28,1.81,t));
    fine.visible=silk.visible&&flight<1;
    if(silk.visible)courses.pose(flight,shared.uOrigin.value,shared.uRoom.value,windTime);
    lifted.position.copy(first.pose.p);
    lifted.quaternion.copy(first.pose.q);
    lifted.level(Math.max(first.slot?(orbit?.bridge??bridgeAt(t)):0,smooth(.38,.96,flight)));
    halo.level(.184*fade(.162,.35,.434,.8,flight));
    if(halo.visible)halo.follow();
    shared.uThreadPower.value=0;
    for(let i=0;i<cords.length;i++){
      const b=lock.keys[i],c=cords[i];
      const span=b.pull-b.long+b.head+b.socket;
      const fork=c.material.uniforms.uSpan;
      const power=(fork?smooth(.38,.72,span):smooth(-.09,.19,span))*(1-smooth(.024,.153,flight));
      c.level(power);
      if(c.visible){
        c.position.copy(apply(V(b.long*.5-c.lead),b.pose));
        c.quaternion.copy(b.pose.q);
        c.scale.x=span+c.lead+.496;
        if(fork)fork.value=c.scale.x;
        // Share the exposed section of the ribbon with the surface shader.
        const at=(v,x)=>v.set(x,0,0).applyQuaternion(c.quaternion).add(c.position);
        at(shared.uThreadStart.value,c.lead+.047);
        at(shared.uThreadEnd.value,c.lead+span+.107);
        shared.uThreadPower.value=power*.64;
      }
    }
    for(const {b,thread} of tails){
      thread.level((id===b.id?1:0)*smooth(.36,.89,focus));
      thread.position.copy(b.pose.p);
      thread.quaternion.copy(b.pose.q);
    }
  }
  return {group,layout,pose,reflection,fine};
}
