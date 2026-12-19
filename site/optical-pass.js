import {skylight} from './skylight.js';

// Only the current scene buffer is sampled here. Fog is integrated along
// each eye ray up to its first solid hit; it never composites another view.
export const vertexShader=/*glsl*/`
varying vec2 coord;
void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}
`;

export const fragmentShader=/*glsl*/`
varying vec2 coord;
uniform sampler2D uImage,uDepth,uShadow;
uniform vec3 uOrigin;
uniform mat4 uLight;
uniform float uPlane,uAperture,uFlightStart,uRead;
uniform vec2 uSpark,uGate;
uniform vec2 uPixels;
uniform vec3 uEye;
uniform vec4 uCaption;
uniform mat3 uView;
uniform float uTime,uStep,uNight,uBurst,uFocus,uBranch,uMobile,uFocal,uAspect,uRoom;
${skylight}
float hash(vec2 p){
  vec3 p3=fract(vec3(p.xyx)*.1031);
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float sceneDepth(vec2 p) {
  return .052/(1.-texture2D(uDepth,p).r*(1.-.052/1100.));
}
vec3 eyeAt(vec2 st,float z){
  return vec3((st-.5)*vec2(uAspect,1.)*2.*uFocal,-1.)*z;
}
// Short-range horizon test in camera space. Pairs on opposite sides of the
// pixel suppress self-shadow on tilted flats; depth rejection protects rims.
float ambient(vec3 p,float d,float clear){
  #ifdef SOFTWARE
  return 1.;
  #else
  vec3 n=normalize(cross(dFdx(p),dFdy(p)));
  if(d>306.||uStep<1.05||clear<.02)return 1.;
  float radius=mix(.72,5.5,smoothstep(26.,132.,d));
  float projected=clamp(radius*uPixels.y/(2.*uFocal*d),4.,uPixels.y*.077);
  float angle=hash(floor(gl_FragCoord.xy))*.64;
  vec2 dir=vec2(cos(angle),sin(angle));
  float shade=0.;
  for(int i=0;i<6;i++){
    float len=(float(i)+.59)/6.;
    vec2 offset=dir*(1.+projected*len*len*.82)/uPixels;
    for(int j=0;j<2;j++){
      vec2 q=coord+(j==0?offset:-offset);
      vec3 diff=eyeAt(q,sceneDepth(q))-p;
      float dist=max(.0001,length(diff));
      float contribution=max(0.,dot(n,diff)/dist-.084);
      shade+=contribution*(1.-smoothstep(radius*.26,radius*1.56,dist));
    }
    dir=mat2(.325,.946,-.946,.325)*dir;
  }
  float amount=smoothstep(1.05,1.47,uStep)*(1.-smoothstep(190.,306.,d));
  float high=smoothstep(29.,105.,uEye.y);
  amount*=mix(1.,.21+.46*high,smoothstep(35.,76.,d));
  return 1.-amount*clear*min(.38,shade*.106);
  #endif
}
// Single scattering in the same volume as the sculpture. Integrate up to
// the first solid, including shadows from the moving timber. The aperture
// is octagonal in plan. The light slants from the rear of the lantern.
vec2 air(vec3 ray,float depth){
  if(depth<.21||uNight>.998)return vec2(0.);
  float lengthInHall=min(82.,depth/uRoom);
  float sum=0.,overhead=0.;
  float glitter=hash(gl_FragCoord.xy);
  vec3 dir=normalize(ray);
  float toward=pow(max(0.,dot(dir,normalize(sunSlope))),8.);
  float sky=smoothstep(.03,.94,dir.y);
  #ifdef SOFTWARE
  const int samples=4;
  #else
  const int samples=15;
  vec3 start=(uLight*vec4(uEye*uRoom-uOrigin,1.)).xyz*.5+.5;
  vec3 delta=(uLight*vec4(ray*depth,0.)).xyz*.5;
  #endif
  float stride=lengthInHall/float(samples);
  for(int i=0;i<samples;i++){
    float frac=(float(i)+.016+.968*glitter)/float(samples);
    vec3 p=uEye+ray*lengthInHall*frac;
    float height=smoothstep(4.,44.,p.y);
    vec2 xz=p.xz+sunSlope.xz*(42.-p.y);
    vec2 a=abs(xz);
    float r=max(max(a.x,a.y),.707107*(a.x+a.y));
    float well=1.-smoothstep(8.2,16.6,r);
    float slot=dot(xz,vec2(.832,-.555));
    float bands=smoothstep(.22,.96,sin(2.33*slot)+.39*cos(3.32*xz.y));
    float strip=dot(xz,vec2(.48,.877));
    float blades=1.-smoothstep(.194,1.36,abs(strip+3.26));
    blades+=1.-smoothstep(.042,.61,abs(strip+1.84));
    float blocked=0.;
    #ifndef SOFTWARE
    if(uStep>1.14){
      vec3 s=start+delta*frac;
      float inside=1.-smoothstep(.405,.49,max(abs(s.x-.5),abs(s.y-.5)));
      float caster=textureLod(uShadow,s.xy,0.).x;
      blocked=smoothstep(.0,.06,s.z-caster)*inside*step(caster,.99999);
      blocked*=smoothstep(1.14,1.81,uStep);
    }
    #endif
    float beam=well*(.31+.417*bands+.54*height+1.12*blades)*(1.-.938*blocked);
    #ifndef SOFTWARE
    float gap=transmission(p);
    beam*=.34+.75*gap;
    #endif
    float inside=1.-smoothstep(8.,24.,r);
    // Grazing light above the counting rods. The shaft and the gold
    // reflections underneath it meet at the same sun-space coordinates.
    float rod=dot(xz,vec2(.838,-.546))+6.47;
    float along=(xz.y+7.75)*.212;
    float glimmer=exp(-.218*rod*rod-along*along)*(1.-smoothstep(4.,19.,p.y));
    sum+=.031*glimmer*(1.-.86*blocked);
    sum+=.00087+.0079*beam+.00138*inside*height;
    overhead+=height*inside*(.0041+.007*bands)*sky+(.017*toward+.0042*sky)*beam;
  }
  float a=1.-exp(-stride*(sum+overhead));
  return vec2(a*(1.-uNight)*(.691+.309*smoothstep(-.64,.47,dir.y)),smoothstep(.041,.68,(overhead+.37*sum)*stride));
}
// Hold focus along the projecting tenon without sharpening the far galleries.
// Use the same circle of confusion for the centre and its occluding neighbours.
float blurRadius(float d,float joint){
  float distanceRatio=abs(1.-uPlane/max(.2,d));
  return uAperture*uPixels.y*distanceRatio*mix(1.,smoothstep(.085,.475,distanceRatio),joint);
}
vec3 defocus(float d,vec3 original,float strength){
  float joint=smoothstep(1.24,1.96,uStep)*(1.-smoothstep(uFlightStart,uFlightStart+.67,uStep));
  joint=max(joint,smoothstep(.21,.89,uRead));
  float radius=min(12.+13.*uRead,blurRadius(d,joint))*strength;
  if(radius<.38)return original;
  #ifdef SOFTWARE
  return mix(original,textureLod(uImage,coord,clamp(log2(radius+.42),0.,3.)).rgb,.79);
  #else
  float lod=clamp(log2(radius*.659),0.,3.45+uRead);
  vec3 centre=textureLod(uImage,coord,lod).rgb;
  vec4 sum=vec4(centre,1.)*1.42;
  vec2 v=vec2(.827,.268);
  for(int i=0;i<7;i++){
    vec2 q=coord+radius*v/uPixels;
    float z=sceneDepth(q);
    float cover=smoothstep(.21,.84,blurRadius(z,joint));
    float weight=max(cover,smoothstep(d*.83,d,z));
    sum+=vec4(textureLod(uImage,q,lod).rgb,1.)*weight;
    v=mat2(.62349,.78183,-.78183,.62349)*v;
  }
  return mix(original,sum.rgb/sum.a,smoothstep(.35,1.62,radius));
  #endif
}
vec3 diffuseGlow(float lod){
  vec2 px=vec2(exp2(lod-1.))/uPixels;
  vec3 m=textureLod(uImage,coord+vec2(px.x,.32*px.y),lod).rgb;
  m+=textureLod(uImage,coord-vec2(px.x,.32*px.y),lod).rgb;
  m+=textureLod(uImage,coord+vec2(-.32*px.x,px.y),lod).rgb;
  m+=textureLod(uImage,coord-vec2(-.32*px.x,px.y),lod).rgb;
  return m*.25;
}
void main(){
  vec2 s=.5+(vec2(coord.x,1.-coord.y)-.5)*uGate;
  vec3 ray=uView*vec3((coord-.5)*vec2(uAspect,1.)*2.*uFocal,-1.);
  float depth=sceneDepth(coord);
  vec4 picture=texture2D(uImage,coord);
  vec3 col=picture.rgb;
  float macro=smoothstep(.39,.94,uRead);
  // The dark crib is silhouetted against an open shaft. Separate light
  // travelling through the air from the sky spilling into a lens sample.
  vec3 hit=uEye+ray*(depth/uRoom);
  float suspended=(1.-smoothstep(6.74,9.34,length(hit.xz)))*
    smoothstep(14.,30.,hit.y)*(1.-smoothstep(44.,49.,hit.y));
  float shade=suspended*(1.-smoothstep(.24,.74,picture.g))*(1.-macro);
  float isolate=smoothstep(.04,.53,picture.a);
  // A filament over a distant wall has the wall's depth. Its coverage
  // still belongs to the foreground. Only the chosen solid at the final
  // push-in should continue to follow the lens rather than this mask.
  float approaching=smoothstep(uFlightStart+.18,uFlightStart+.97,uStep);
  float clear=mix(smoothstep(.22,.81,picture.a),1.,(1.-isolate)*approaching);
  float ao=ambient(eyeAt(coord,depth),depth,clear);
  float room=1.-smoothstep(.03,.129,abs(picture.a-.842));
  float table=room*smoothstep(uFlightStart+.45,uFlightStart+.89,uStep)*
    (1.-smoothstep(4.8,9.62,hit.y));
  float upper=room*smoothstep(26.,32.,hit.y)*(1.-smoothstep(39.,42.,hit.y));
  if(uAperture>.0001){
    float softness=(1.-.54*shade)*(1.+table*(.95+1.93*uMobile)-.47*upper);
    col=defocus(depth,col,clear*mix(softness,1.,smoothstep(.41,.96,uRead)));
  }
  col*=mix(ao,1.,.63*smoothstep(1.2,5.,uAperture*uPixels.y*abs(1.-uPlane/max(.2,depth))));
  if(uStep<1.49){
    float coc=smoothstep(.64,1.,picture.a)*(1.-smoothstep(1.06,1.49,uStep));
    vec3 behind=textureLod(uImage,coord,2.65).rgb;
    col=mix(col,behind,.73*coc*smoothstep(.25,.64,uStep));
  }
  float side=step(1.5,uBranch);
  float dir=mix(s.x,1.-s.x,side);
  float mask=mix(smoothstep(.3,.74,dir),smoothstep(.41,.74,s.y),uMobile);
  if(uFocus>.001){
    float coc=smoothstep(.18,1.,uFocus)*isolate;
    if(coc>.001){
      vec2 a=vec2(.931,.365)*uPixels.y*.0054*coc;
      vec2 b=vec2(-a.y,a.x)/uPixels;a/=uPixels;
      float level=clamp(log2(1.+coc*uPixels.y*.011),.1,4.36);
      vec3 behind=(textureLod(uImage,coord+a,level).rgb+textureLod(uImage,coord-a,level).rgb+
        textureLod(uImage,coord+b,level).rgb+textureLod(uImage,coord-b,level).rgb)*.25;
      col=mix(col,behind,coc*(.81+.19*mask));
    }
  }
  // In a close shot integrate the air up to the out-of-focus gallery.
  // A sharp, full-depth second image of each ceiling slat would otherwise
  // be written into the already softened light shafts.
  vec2 vapor=air(ray,mix(depth,min(depth,5.1*uPlane),macro));
  vec3 sky=mix(vec3(.667,.679,.658),vec3(1.,.995,.979),vapor.y);
  float rimLight=1.-smoothstep(-1.26,4.58,hit.x+hit.z*.19);
  col=mix(col,sky,vapor.x*mix(1.,isolate,uFocus)*(1.-(.802-.237*rimLight)*shade));
  vec3 glow=textureLod(uImage,coord,2.22).rgb;
  #ifndef SOFTWARE
  vec3 flare=diffuseGlow(4.26);
  vec3 wrap=diffuseGlow(6.35);
  #else
  vec3 flare=textureLod(uImage,coord,4.26).rgb;
  vec3 wrap=textureLod(uImage,coord,6.35).rgb;
  #endif
  vec3 spill=max(glow-.76,0.)*.109+max(flare-.615,0.)*.164+max(wrap-.513,0.)*.216;
  spill+=vec3(1.,.936,.835)*max(wrap.g-.73,0.)*.103;
  col+=spill*(1.-(.872-.357*rimLight)*shade);
  // Forward scatter at the back lip of the opening. Use a wide exposure
  // sample to let a passing solid shade the lens, as well as the air.
  if(ray.y>.08&&uNight<1.){
    vec3 source=normalize(vec3(-10.,47.,-9.)-uEye);
    float approach=max(0.,dot(normalize(ray),source));
    float veil=pow(approach,38.)+.43*pow(approach,7.);
    float halo=textureLod(uImage,coord,log2(uPixels.y*.164)).g;
    float skylight=smoothstep(.193,.95,halo+.095*wrap.g);
    vec3 diffusion=mix(vec3(.786,.824,.85),vec3(.999,.951,.868),vapor.y);
    float fog=veil*(.108+.181*skylight)*(1.-uNight)*smoothstep(.08,.34,ray.y);
    float scatter=pow(max(0.,dot(normalize(ray),normalize(sunSlope))),28.);
    fog+=scatter*.163*smoothstep(1.35,1.92,uStep)*(1.-smoothstep(2.,3.1,uStep))*(.39+.61*skylight);
    col=mix(col,diffusion,fog);
  }
  col+=uNight*vec3(1.,.82,.61)*(.22*glow+.21*flare);
  if(uBurst>.001){
    vec2 rel=(s-uSpark)*vec2(uAspect,1.);
    float d=length(rel);
    float streak=exp(-abs(rel.y)*184.-abs(rel.x)*5.);
    col+=vec3(1.,.824,.513)*(.00123/(.013+d*d*3.)+.021*streak+.078*exp(-d*18.))*uBurst;
  }
  if(uFocus>0.){
    vec3 veil=mix(vec3(.986,.971,.936),vec3(.028,.062,.055),side);
    float paper=mix(.793,.863,side)+.073*(1.-smoothstep(.16,.43,abs(s.y-.47)));
    col=mix(col,veil,paper*mask*uFocus*isolate);
  }
  // As the lens tilts into the skylight, stop down behind the jade.
  // Retain the transmitted glow through the bevel and the in-focus cut.
  if(uRead>0.){
    float farField=smoothstep(1.09,2.38,depth/uPlane)*clear;
    vec3 exposure=vec3(.637,.605,.59)*macro;
    col*=1.-exposure*farField;
    col*=1.-.15*macro*smoothstep(1.,1.24,depth/uPlane)*(1.-farField)*clear;
  }
  float light=max(col.r,max(col.g,col.b)), over=max(0.,light-.908);
  col*=1.-(over-over/(1.+over*10.7))/max(.01,light);
  float corner=length((s-.5)*vec2(1.08,.88));
  col*=1.-smoothstep(.216,.756,corner)*(.43+.05*uNight);
  col*=1.-smoothstep(.79,1.08,s.y)*.24;
  if(uCaption.z>.001){
    // Let the architecture fall into the shadow of the nearest gallery
    // along the reading edge. Keep the oculus and the key exposed.
    vec2 pos=uCaption.xy;
    vec2 spread=vec2(.40,.56)+uCaption.w*vec2(.051,.081);
    float radius=length((s-pos)/spread);
    float sideDist=pos.x<.5?s.x:1.-s.x;
    float sideLight=1.-smoothstep(.05,.482+.062*uCaption.w,sideDist);
    float taper=1.-smoothstep(.11+.19*uCaption.w,.972,radius);
    float shade=max(taper,sideLight*.71);
    float high=1.-smoothstep(.256+.064*uCaption.w,.478+.05*uCaption.w,s.y);
    float mask=mix(shade,high,uMobile);
    col=mix(col,col*vec3(.316,.324,.303)+vec3(.014,.018,.013),uCaption.z*mask);
  }
  // Silver daylight in the stone, a cooler toe in the shaded galleries.
  // Keep the colour of direct highlights and the night-time silk.
  float density=dot(col,vec3(.253,.657,.09));
  vec3 neutral=mix(col,vec3(density),.086);
  float shadeLevel=(1.-smoothstep(.14,.6,density))*smoothstep(.013,.177,density);
  vec3 split=vec3(-.009,.0017,.006)*shadeLevel;
  float daylight=(1.-uNight)*(1.-uFocus*.63);
  float curve=(density-.41)*density*(1.-density)*.432;
  vec3 paper=vec3(.004,.008,.016)*smoothstep(.22,.927,density);
  col=neutral+daylight*(split+paper+curve);
  col+=(hash(gl_FragCoord.xy)-.5)*(.011+.002*uNight);
  // The etched type has its own filtered coverage. Reserve the full
  // directional edge filter for silhouettes outside this focal plane.
  float cut=smoothstep(.5,.95,uRead)*(1.-smoothstep(.145,.25,abs(depth/uPlane-1.)));
  gl_FragColor=vec4(col,1.-.82*cut);
}`;

// Reconstruct the slope of thin bright and dark edges after the optical
// pass. Avoid blending across parallel filigree or soft areas of stone.
export const edgeShader=/*glsl*/`
varying vec2 coord;
uniform sampler2D uPlate;
uniform vec2 uPixels;
float luma(vec3 c){return dot(c,vec3(.253,.657,.09));}
vec3 sampleAt(vec2 px){return texture2D(uPlate,coord+px/uPixels).rgb;}
void main(){
  vec4 plate=texture2D(uPlate,coord);
  vec3 c=plate.rgb;
  float m=luma(c);
  vec3 l=sampleAt(vec2(-1.,0.)),r=sampleAt(vec2(1.,0.));
  vec3 t=sampleAt(vec2(0.,1.)),b=sampleAt(vec2(0.,-1.));
  float x=luma(l),y=luma(r),z=luma(t),w=luma(b);
  float low=min(m,min(min(x,y),min(z,w)));
  float high=max(m,max(max(x,y),max(z,w)));
  float span=high-low;
  float edge=smoothstep(.029,.115,span-.054*high);
  if(edge<.001){gl_FragColor=vec4(c,1.);return;}
  float lt=luma(sampleAt(vec2(-1.,1.))),rt=luma(sampleAt(vec2(1.,1.)));
  float lb=luma(sampleAt(vec2(-1.,-1.))),rb=luma(sampleAt(vec2(1.,-1.)));
  vec2 slope=vec2(2.*(y-x)+rt+rb-lt-lb,2.*(z-w)+lt+rt-lb-rb);
  float mag=length(slope);
  vec2 along=vec2(-slope.y,slope.x)/max(.0001,mag);
  vec3 tight=.5*(sampleAt(along*.59)+sampleAt(-along*.59));
  vec3 wide=.5*(sampleAt(along*1.37)+sampleAt(-along*1.37));
  float farWeight=.42*(1.-smoothstep(.23,.73,abs(luma(wide)-m)/span));
  vec3 filtered=mix(tight,wide,farWeight);
  float line=smoothstep(.54,2.25,mag/span);
  vec3 average=.25*(l+r+t+b);
  float tip=smoothstep(.083,.54,abs(luma(average)-m)/span);
  // Across a fine ridge both sides are lighter (or both darker). A
  // cross-edge average would erase it. Keep the directional smoothing
  // on silhouettes, and limit the return of local contrast to midtones.
  float ridge=(1.-line)*tip;
  vec3 softened=mix(c,filtered,.78*line);
  softened=mix(softened,average,.122*line*tip);
  float textureWeight=(1.-smoothstep(.13,.39,span))*(.24+.12*ridge);
  softened+=clamp(c-average,-.065,.065)*textureWeight;
  gl_FragColor=vec4(mix(c,softened,edge*plate.a),1.);
}`;
