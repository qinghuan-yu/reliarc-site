import * as T from './lib/three.module.min.js';
import {buildHall,floorLevel} from './architecture.js';
import {makeNoise} from './noise.js';
import {sunSlope,probeLevels} from './skylight.js';

const stoneVertex=/*glsl*/`
attribute vec4 panel;
attribute vec2 finish;
varying vec4 board;
varying vec2 materialId,atlas;
varying vec3 W,N;
varying vec4 sunPos;
uniform mat4 uLight;
void main(){
  W=position;
  N=normal;
  board=panel;
  materialId=finish;
  atlas=uv;
  vec4 p=modelMatrix*vec4(position,1.);
  sunPos=uLight*p;
  gl_Position=projectionMatrix*viewMatrix*p;
}`;

const stoneFragment=/*glsl*/`
varying vec4 board;
varying vec2 materialId,atlas;
varying vec3 W,N;
varying vec4 sunPos;
uniform vec3 uEye,uOrigin;
uniform float uNight,uStep,uPenumbra,uMobile;
uniform vec4 uInk;
uniform sampler2D uBounce,uNoise,uShade,uBronze;
uniform sampler2D uFloorImage;
uniform vec2 uPixels;
uniform float uReflection;
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
float hash(vec2 p){
  vec3 t=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  t+=dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float outline(vec2 p,vec2 bounds){
  vec2 d=abs(p)-bounds;
  return max(d.x,d.y);
}
float punch(vec2 p,vec2 size,float aa){
  float d=outline(p,size);
  return 1.-smoothstep(-aa,aa,d);
}
float contact(vec3 sun){
  if(uStep<1.12)return 0.;
  vec2 p=.5+.5*sun.xy;
  float area=1.-smoothstep(.782,.989,max(abs(sun.x),abs(sun.y)));
  if(area==0.)return 0.;
  float core=textureLod(uShade,p,uPenumbra-1.28).a;
  float spill=textureLod(uShade,p,uPenumbra+.52).a;
  float ambient=textureLod(uShade,p,uPenumbra+1.79).a;
  return area*(.31*core+.47*spill+.22*ambient);
}
// Software rasterisers shade the back walls even behind the lock. Read
// the baked irradiance directly and keep the same broad value structure,
// with a single coarse grain sample in place of the layers of plaster.
#ifdef SOFTWARE
void main(){
  float id=floor(materialId.x+.5),seed=materialId.y;
  vec3 light=textureLod(uBounce,atlas,0.).rgb;
  vec3 n=normalize(N),v=normalize(uEye-W);
  float above=smoothstep(7.,38.,W.y),rad=length(W.xz);
  float highlight=smoothstep(.18,.9,reflect(-v,n).y);
  float edge=min(min(board.x,board.y),min(board.z-board.x,board.w-board.y));
  float line=1.-smoothstep(.0,.058,edge);
  vec3 bounce=light*light;
  vec3 lit=sqrt(.93*bounce/max(vec3(.1),1.-bounce)+.009+.089*above*above);
  float grain=texture2D(uNoise,board.xy*.13+seed).g-.47;
  vec3 c;
  if(id==8.||id==9.){
    c=id==8.?vec3(W.y>42.?1.43:.93):vec3(.984,.869,.584);
  }else if(id==10.){
    vec2 q=W.xz+vec2(${sunSlope[0]},${sunSlope[2]})*(42.-W.y);
    float beam=exp(-sq((dot(q,vec2(.838,-.546))+6.74)*.428));
    vec2 seam=abs(fract(W.xz/vec2(1.41,8.46))-.5);
    float joint=smoothstep(.45,.5,max(seam.x,seam.y));
    float border=max(abs(W.x)-5.63,abs(W.z)-6.59);
    c=(vec3(.561,.577,.555)*lit+.108+.16*beam)*(.678-.278*contact(sunPos.xyz/sunPos.w));
    c*=.45+.55*smoothstep(-.34,1.84,border);
    c*=.946+.14*grain-.046*joint;
  }else if(id<2.5){
    float tone=id==1.?.856:id==2.?.537:.743;
    float face=max(0.,dot(n,normalize(vec3(-W.x,48.-W.y,-W.z))));
    c=vec3(1.,1.016,1.)*tone*lit*(.78+.19*above+.17*grain);
    c+=.066*line+.028*highlight+.23*smoothstep(26.,37.,W.y)*face;
    float brace=smoothstep(29.,35.,W.y)*(1.-smoothstep(38.,43.,W.y));
    c+=brace*(1.-smoothstep(14.,20.,rad))*(1.-smoothstep(.0,.334,abs(n.y+.66)))*.55;
    if(id==2.&&n.y<-.98&&board.z>3.5&&board.w>2.1){
      vec2 tile=fract(board.xy*1.15)-.5;
      c*=1.-.61*punch(tile,vec2(.123),.049);
    }
  }else{
    vec3 base=id==3.||id==12.?vec3(.238,.178,.134):vec3(.109,.11,.106);
    if(id==5.||id==6.)base=vec3(.401,.338,.228)*(.81+.31*seed);
    if(id==7.)base=vec3(.712,.53,.312);
    if(id==11.)base=vec3(.247,.25,.23);
    c=base*(.23+lit)*(.933+.38*grain);
    c+=(.098*line+.122*highlight+.014)*(.49+.61*above);
    if(W.y>33.&&rad<8.)c*=.642;
    if(W.y<4.7&&rad<8.9){
      float x=dot(W.xz,vec2(.838,-.546));
      float light=exp(-.153*x*x)*smoothstep(.4,3.8,W.y);
      c*=.407+.21*light;
      if((id==6.||id==7.)&&n.y>.9)c+=vec3(.39,.32,.24)*(.19+light);
      c*=1.-.468*contact(sunPos.xyz/sunPos.w);
    }
  }
  c=mix(c,min(c,vec3(1.))*vec3(.084,.058,.046)+vec3(.024,.017,.013),uNight);
  gl_FragColor=vec4(mix(c,uInk.rgb,uInk.w),.842);
}
#else
// A honed slab breaks the reflected column into a broad, slightly
// elongated return. Blur in angle space so the finish survives resizing.
vec3 reflection(vec3 c,float facing,float roughness,vec2 grain){
  if(uReflection<=0.)return c;
  vec2 uv=gl_FragCoord.xy/uPixels;
  uv.y=1.-uv.y;
  float spread=(.008+.009*(1.-facing))*(.84+.63*roughness);
  vec2 delta=vec2(uPixels.y/uPixels.x,1.)*spread;
  uv+=delta*grain*1.74;
  float level=max(.73,log2(.155*spread*uPixels.y));
  vec3 light=textureLod(uFloorImage,uv,level).rgb*.44;
  vec2 axis=vec2(.29,.74)*delta;
  light+=.28*textureLod(uFloorImage,uv+axis,level+.63).rgb;
  light+=.28*textureLod(uFloorImage,uv-axis,level+.63).rgb;
  float intensity=(.187+.33*pow(sat(1.-facing),2.))*(1.21-.38*roughness);
  return mix(c,light*vec3(.959,.987,.99),uReflection*intensity);
}
vec3 marble(vec3 c,vec2 uv,float px){
  float slab=1.41;
  vec2 t=uv*vec2(1./slab,1./8.46);
  t.y+=step(.5,fract(t.x*.5))*.5;
  vec2 id=floor(t);
  vec2 seam=abs(fract(t)-.5);
  float aa=clamp(px,.002,.25);
  float d=min((.5-seam.x)*slab,(.5-seam.y)*8.46);
  float tone=hash(id)-.5;
  float streak=texture2D(uNoise,uv*vec2(.324,.029)+tone).g;
  c*=.956+.127*streak+.059*tone;
  c*=1.-.28*(1.-smoothstep(.0,.017+aa,d))*min(1.,.023/aa);
  vec2 v=uv/1.41;
  vec2 tile=floor(v+.5);
  vec2 m=abs(fract(v+.5)-.5);
  float pins=step(.63,hash(tile))*step(4.,abs(tile.x))*step(abs(mod(tile.y,10.)-5.),2.2);
  float stud=punch(m,vec2(.089),aa);
  float band=step(abs(mod(tile.y+5.,10.)-5.),.1)*step(5.,abs(tile.x));
  float slot=punch(m-vec2(.0,.04),vec2(.091,.013),aa);
  c=mix(c,vec3(.126,.131,.123)+.31*slot,max(pins,band)*stud*.84);
  // Segmented water-polished brass keyway around the centre table.
  vec2 k=abs(uv);
  float r=max(max(k.x,k.y),(k.x+k.y)*.707107);
  float edge=min(abs(r-10.29),abs(r-10.46));
  float mark=1.-smoothstep(.017,.05+aa,edge);
  c=mix(c,vec3(.34,.29,.21),mark*.63);
  c*=1.-.085*step(10.31,r)*step(r,10.44);
  float gap=outline(k,vec2(5.63,6.59));
  c*=.57+.43*smoothstep(-.2,1.36,gap);
  return c;
}
void main(){
  float id=floor(materialId.x+.5),seed=materialId.y;
  if(uReflection<0.&&(id==10.||W.y<${floorLevel}))discard;
  vec3 v=normalize(uEye-W);
  vec3 n=normalize(N);
  vec3 r=reflect(-v,n);
  float fr=pow(sat(1.-dot(n,v)),3.);
  vec2 uv=board.xy;
  vec2 pixel=fwidth(uv);
  float px=max(.0001,min(.45,max(pixel.x,pixel.y)));
  vec2 edge=min(uv,board.zw-uv);
  float size=min(board.z,board.w);
  float scale=min(.041,.053*size);
  float line=1.-smoothstep(max(0.,scale-.52*px),scale+px*.71,min(edge.x,edge.y));
  line*=min(1.,scale*2.1/px);
  float scuff=hash(floor(uv*71.+seed*321.))-.5;
  float fleck=hash(gl_FragCoord.xy)-.5;
  vec2 wood=board.z>board.w?uv.yx:uv;
  vec4 pours=texture2D(uNoise,uv*.065+.83*seed);
  vec4 dust=texture2D(uNoise,uv*.61+vec2(.67,.47)*seed);
  float radius=length(W.xz);
  vec3 baked=pow(textureLod(uBounce,atlas,0.).rgb,vec3(2.22222));
  vec3 light=1.25*baked/max(vec3(.076),1.-baked);
  float openness=1.-smoothstep(22.,37.,radius);
  float high=smoothstep(7.,38.,W.y);
  float top=sat(n.y*.5+.5);
  float facing=dot(n,normalize(vec3(-W.x,48.-W.y,-W.z)));
  float well=sat(.42+.58*facing)*(.4+.6*openness);
  // Light caught by the deep cantilevers comes back up onto the sloping
  // underside of the limestone braces, below the reach of the direct sun.
  float lintel=smoothstep(29.4,34.2,W.y)*(1.-smoothstep(39.,43.,W.y));
  float elevated=1.-smoothstep(13.8,19.6,radius);
  float receiver=smoothstep(-.91,-.54,n.y)*(1.-smoothstep(-.54,.14,n.y));
  float rake=lintel*elevated*receiver;
  vec3 reflected=vec3(.018,.022,.02)*(.43+.57*well)*(.49+.68*high);
  light=light*vec3(.861,.905,.913)+reflected;
  light*=.56+.44*openness+.28*well;
  light+=.109*high*high*well;
  light*=.71+.29*high;
  vec3 tint=vec3(1.,.953,.876);
  float highlight=smoothstep(.21,.97,r.y)*(.37+.63*high);
  float rim=pow(sat(dot(r,normalize(vec3(-.69,.52,-.63)))),26.);
  vec2 projected=W.xz+(48.-W.y)*r.xz/max(.05,r.y);
  float pane=1.-smoothstep(9.4,24.2,length(projected));
  vec3 c;
  if(id==8.||id==9.){
    c=id==8.?vec3(1.16,1.147,1.124):vec3(.984,.869,.584);
    if(id==8.&&W.y<12.)c*=.763;
  }else if(id==11.){
    c=vec3(.46,.458,.418)*(.17+.43*high+.45*highlight+.24*fr);
    c+=vec3(.18,.183,.177)*light;
    c+=line*.064;
  }else if(id==10.||id<2.5){
    vec4 grit=texture2D(uNoise,uv*.234+vec2(seed,.23));
    float stone=.867+.138*pours.r+.065*pours.g+.113*(dust.b-.5)+.117*(dust.a-.4);
    stone+=.071*(grit.g-.469)+.109*scuff+.091*(grit.b-.5);
    stone-=.127*smoothstep(.693,.893,grit.g);
    // Broad trowel marks survive the lens falloff. Fine pits only
    // contribute at grazing angles and vanish below the pixel footprint.
    vec4 plaster=texture2D(uNoise,(uv+.74*pours.rr)*.046+fract(seed*1.26));
    float pore=smoothstep(.603,.836,grit.g*.76+.31*dust.g);
    float tooth=smoothstep(.24,.77,plaster.a+.196*grit.r);
    float rough=.61*(plaster.g-.49)+.24*(plaster.r-.48)+.39*(tooth-.5);
    float scaleFade=1.-smoothstep(.034,.159,px);
    float trowel=(.049+.141*scaleFade)*rough;
    float scatter=(.022+.019*well)*(.46+top)*trowel;
    stone+=trowel-.148*pore*scaleFade;
    vec3 chalk=mix(vec3(.647,.675,.68),vec3(.861,.853,.805),pours.r)+scatter;
    if(id==1.)chalk+=vec3(.108,.107,.118);
    if(id==2.)chalk*=.744;
    if(id==10.)chalk*=.78;
    c=chalk*sqrt(light+.0032)*stone;
    if(id<2.){
      float bounced=.44+.56*sat(dot(n,normalize(vec3(-W.x,24.-W.y,-W.z))));
      c+=vec3(.572,.576,.566)*rake*stone*bounced;
      // The sloping underside sees a long strip of the opposite gallery.
      // Allow the near corner to cut it off before the low return wall.
      float side=sat(dot(n,normalize(vec3(.42,-.66,.63))));
      float reach=smoothstep(30.8,35.6,W.y)*(1.-smoothstep(38.3,42.7,W.y));
      float west=exp(-sq((W.x+11.8)*.159)-sq((W.z-9.24)*.181));
      float glancing=reach*west*pow(side,8.)*(.12+.88*receiver);
      c+=vec3(.422,.424,.401)*glancing*(stone+.79*trowel-.26*pore);
      vec2 q=W.xz+vec2(${sunSlope[0]},${sunSlope[2]})*(42.-W.y);
      float threshold=max(max(abs(q.x),abs(q.y)),.7071*(abs(q.x)+abs(q.y)));
      float cut=1.-smoothstep(13.9,16.72,threshold);
      float sunlight=cut*smoothstep(26.,34.,W.y)*max(0.,facing);
      c+=tint*sunlight*(.191+.118*stone);
      c+=vec3(.212,.207,.19)*light.g*lintel*facing*rough;
    }
    c+=.023*stone*fr+.035*tint*highlight+.034*tint*pane;
    c+=line*(.052+.079*top)*(.52+high)*(.79+.37*grit.r);
    if(id==10.)c=marble(c,W.xz,px);
    if(id==2.&&n.y<-.98&&board.z>3.5&&board.w>2.1){
      vec2 tile=fract(uv*1.15)-.5;
      float grille=punch(tile,vec2(.123),px);
      c*=1.-grille*.81;
    }
  }else{
    vec2 grainUV=wood*vec2(.48,.043)+seed*.78;
    vec4 woodgrain=texture2D(uNoise,grainUV);
    float streak=woodgrain.g+.24*dust.g+.26*scuff-.71;
    vec3 base=vec3(.213,.161,.129);
    if(id==4.)base=vec3(.122,.121,.114);
    if(id==5.)base=vec3(.399,.354,.248);
    if(id==6.)base=vec3(.385,.289,.195);
    if(id==7.)base=vec3(.653,.493,.267);
    if(id==12.)base=vec3(.356,.292,.202);
    if(id==13.)base=vec3(.077,.069,.061);
    bool metal=id>=4.&&id<=7.;
    float burnish=.85+.164*seed+.111*pours.r+.33*streak;
    if(id>4.&&id<8.){
      float oxide=texture2D(uBronze,wood*vec2(.92,.32)+seed).r;
      float drag=texture2D(uNoise,wood*vec2(1.14,.019)+seed).a;
      burnish+=.44*(drag-.51)+1.48*(oxide-.115);
      burnish*=.835+.225*seed+.16*woodgrain.r;
      base=mix(base,vec3(.189,.202,.163),.46*smoothstep(.61,.79,woodgrain.g));
    }
    c=base*burnish*(.218+.907*sqrt(light));
    float edgeLight=.047+(.148*highlight+.139*rim+.28*pane+.07*fr)*(metal?1.:.51);
    float glint=pow(sat(dot(r,normalize(vec3(-.24,.938,.237)))),16.);
    c+=mix(tint,vec3(.978,.758,.431),.38*float(id>4.&&id<8.))*
      ((edgeLight+.22*glint)*(.57+.48*burnish)+(.162+.102*top)*line)*(.204+.447*sqrt(light.g));
    if(W.y>33.&&radius<8.)c*=.642;
    if(id==13.)c*=.43;
  }
  if(W.y<4.7&&(radius<8.9||id==10.)){
    // The register below the opening catches the same broken light as
    // the lock. Only gilt caps give a bright ribbon back toward the eye.
    vec2 q=W.xz+vec2(${sunSlope[0]},${sunSlope[2]})*(42.-W.y);
    float across=dot(q,vec2(.838,-.546));
    float band=exp(-sq((across+6.74)*.428));
    float sliver=exp(-sq((across+3.05)*.91));
    float beam=(band+.68*sliver)*exp(-sq((q.y+4.1)*.055));
    float shade=contact(sunPos.xyz/sunPos.w);
    float well=exp(-dot(W.xz,W.xz)*.00262);
    if(id==10.){
      c+=vec3(.104,.104,.099)*well+vec3(.242,.232,.216)*beam;
      c*=.721-.288*shade;
      c=reflection(c,sat(dot(v,n)),pours.a,pours.rg-.47);
    }else{
      float height=smoothstep(.67,3.71,W.y);
      float shaft=exp(-sq((across+6.47)*.482)-sq((q.y+7.75)*.22));
      float cut=exp(-sq((across+7.78)*1.41));
      float sun=(.29*beam+.94*shaft+.41*cut)*(.51+.54*height);
      c*=.293+.115*well+.158*height+.137*sun;
      c+=vec3(.18,.164,.133)*sun*(.37+.63*top);
      // The side faces see the room in long narrow strips. Keep enough
      // reflected light at the foot to separate rows at a grazing angle.
      float flank=(1.-abs(n.y))*smoothstep(.67,2.6,W.y);
      float rake=pow(sat(dot(r,normalize(vec3(-.43,.57,.71)))),6.);
      c+=flank*(.7+sun)*(vec3(.061,.058,.051)*line+vec3(.156,.138,.109)*rake);
      if((id==6.||id==7.)&&n.y>.9&&size>.3&&size<.89){
        // A broken window glints in a different row as the eye rises.
        vec2 q=projected;
        float sky=exp(-sq((q.x-.37*q.y-3.7)*.283)-sq((q.y+12.)*.093));
        float streak=exp(-sq((q.x-.37*q.y-5.85)*.983)-sq((q.y+13.)*.047));
        float lit=sat(.31*sun+.66*sky+.48*streak);
        vec2 st=uv/board.zw;
        float edge=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
        float aa=clamp(px/size,.0001,.29);
        vec2 t=abs(fract(st*3.)-.5);
        float line=abs(max(t.x,t.y)-.284)-.059;
        float path=min(abs(edge-.067)-.014,max(line/3.,.107-edge));
        float engraved=(1.-smoothstep(-aa*.52,aa*.52,path))*min(1.,.077/aa);
        float lip=1.-smoothstep(.015,.034+aa,edge);
        float brushed=1.+.37*(dust.g-.44)+.064*scuff;
        vec3 gilt=mix(vec3(.43,.271,.135),vec3(.742,.55,.31),step(6.5,id));
        c=mix(c,gilt*(.266+.613*sun+.49*lit),.74);
        c*=brushed*(.94+.29*seed);
        c+=vec3(1.,.893,.686)*(.51*lit+.19*lip*(.38+lit));
        c*=1.-engraved*(.57-.44*lit);
      }
      c*=(1.-uMobile*.183)*(1.-.468*shade);
    }
  }
  // Shoulder in display space. Preserve colour in bright limestone.
  float m=max(max(c.r,c.g),c.b);
  float over=max(0.,m-.765);
  c*=1.-(over-over/(1.+over*3.73))/max(.01,m);
  if(id==8.&&W.y>42.){
    float inward=1.-smoothstep(8.,19.,radius);
    c=vec3(1.643,1.609,1.524)*(.691+.34*inward);
  }
  c=mix(c,min(c,vec3(1.)) * vec3(.084,.058,.046)+vec3(.024,.017,.013),uNight);
  c+=fleck*(.019-.013*uNight);
  // Reserve a distinct coverage value for the distant stone and metal.
  // The lens can soften them without affecting pieces at the same depth.
  gl_FragColor=vec4(mix(c,uInk.rgb,uInk.w),.842);
}
#endif`;

// Individual particles occupy the interior volume. A point outside the
// skylight's footprint catches only the lighting from the nearby galleries.
function motes(shared,compact) {
  const p=[],dots=[];
  let seed=819;
  const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
  for(let i=0;i<(compact?2380:5600);i++){
    const a=rnd()*6.283185,r=Math.sqrt(rnd())*(i%3?19:28);
    p.push(Math.cos(a)*r,1.32+rnd()*38,Math.sin(a)*r);
    dots.push(rnd(),rnd(),rnd());
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(p,3));
  geo.setAttribute('speck',new T.Float32BufferAttribute(dots,3));
  const mat=new T.ShaderMaterial({
    uniforms:shared,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:/*glsl*/`
      uniform float uTime,uNight,uFocal,uRoom;
      uniform vec4 uInk;
      uniform vec3 uEye;
      uniform vec2 uPixels;
      attribute vec3 speck;
      varying vec2 spark;
      void main(){
        float age=uTime*(.28+speck.y*.48)+speck.z*61.;
        vec3 p=position+vec3(1.03*sin(.514*age),.88*sin(age*.61)+.19*sin(age*1.48),.94*cos(.48*age));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        float d=max(1.,-eye.z/uRoom);
        float diameter=(.021+.046*speck.x*speck.x)*uPixels.y/(2.*uFocal*d);
        gl_PointSize=clamp(diameter*2.41,2.,19.);
        float glint=pow(.5+.5*sin(age*1.88+speck.x),5.);
        float light=1.-smoothstep(5.,21.,length(p.xz+.17*vec2(p.y-28.,0.)));
        float raking=.36*smoothstep(.26,.78,normalize(position-uEye).y);
        spark=vec2((.27+raking+1.56*glint+.382*speck.x)*min(1.,diameter)*(.15+.85*light)
          *smoothstep(.94,6.,d)*(1.-.94*uNight)*(1.-uInk.w),diameter);
        gl_Position=projectionMatrix*eye;
      }`,
    fragmentShader:/*glsl*/`
      varying vec2 spark;
      void main(){
        vec2 p=(gl_PointCoord-.5)*2.;
        float r=dot(p,p);
        float core=exp(-r*mix(4.,20.,smoothstep(1.,3.,spark.y)));
        gl_FragColor=vec4(1.,.923,.752,spark.x*(core+.083*exp(-3.1*r)));
      }`
  });
  const dust=new T.Points(geo,mat);dust.frustumCulled=false;dust.renderOrder=1;
  return dust;
}

export function makeAtrium(shared,compact,software){
  shared.uNoise={value:makeNoise()};
  const group=new T.Group();
  const shell=new T.Mesh(buildHall(),new T.ShaderMaterial({
    uniforms:shared,vertexShader:stoneVertex,fragmentShader:stoneFragment
  }));
  shell.renderOrder=1;
  group.add(shell,motes(shared,compact));
  // Capture the room itself at two heights, once. The timber samples these
  // probes using world-space reflection vectors even as the camera rolls.
  // These are only used by reflective surfaces, never as a background.
  const size=software?64:compact?128:256;
  const probe=()=>new T.WebGLCubeRenderTarget(size,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,depthBuffer:true
  });
  const lower=probe(),upper=probe();
  shared.uGallery={value:lower.texture};
  shared.uLantern={value:upper.texture};
  shared.uProbeRes={value:Math.log2(size)};
  function reflect(renderer){
    const env=new T.Scene().add(new T.Mesh(shell.geometry,shell.material));
    const step=shared.uStep.value,night=shared.uNight.value,scale=shared.uRoom.value;
    shared.uStep.value=0;shared.uNight.value=0;shared.uRoom.value=1;
    for(const [level,target] of [[probeLevels[0],lower],[probeLevels[1],upper]]){
      const camera=new T.CubeCamera(.16,108,target);
      camera.position.set(0,level,0);
      shared.uEye.value.copy(camera.position);
      camera.update(renderer,env);
    }
    shared.uStep.value=step;shared.uNight.value=night;shared.uRoom.value=scale;
  }
  return {group,reflect,shell};
}
