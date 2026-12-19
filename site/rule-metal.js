import {CanvasTexture,ShaderMaterial} from './lib/three.module.min.js';
import {marks,inscription} from './limit.js';

// The face, the removable head and four apertures on the counter drum
// share a single cut mask. Glyphs move with their metal, including when
// the stop turns edge-on. No canvas work is needed during playback.
function engravings(){
  const tile=document.createElement('canvas');
  tile.width=2048;tile.height=1024;
  const pen=tile.getContext('2d');
  pen.scale(2,2);
  pen.fillStyle='#000';pen.fillRect(0,0,1024,512);
  pen.strokeStyle=pen.fillStyle='#fff';
  pen.textAlign='center';
  function letters(text,x,y,font){
    pen.font=font;
    const m=pen.measureText(text);
    pen.fillText(text,x,y+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2);
  }
  function line(x,y,w,h){pen.fillRect(x-w/2,y,w,h);}
  function frame(x,y,w,h,d){
    pen.lineWidth=d;
    pen.beginPath();
    pen.moveTo(x+8,y);pen.lineTo(x+w-8,y);pen.lineTo(x+w,y+8);
    pen.lineTo(x+w,y+h-8);pen.lineTo(x+w-8,y+h);pen.lineTo(x+8,y+h);
    pen.lineTo(x,y+h-8);pen.lineTo(x,y+8);pen.closePath();pen.stroke();
  }
  for(let i=-19;i<=19;i++){
    const major=i%10===5||i%10===-5;
    line(512+i*20,11,major?4.5:2.2,major?27:i%5===0?19:12);
    line(512+i*20,139,major?4:1.7,major?9:4);
  }
  for(const [i,{value,x,y}] of marks.entries()){
    letters(String(value),212+200*i,87,'bold 81px "Times New Roman", serif');
    const v=326+i*52;
    letters('x = '+x,425,v,'italic bold 48px "Times New Roman", serif');
    letters('y = '+y,599,v,'italic bold 48px "Times New Roman", serif');
    line(512,v-10,2,20);
    for(const sign of [-1,1]){
      const end=512+sign*169;
      line(512+sign*270,v-1,183,1.9);
      pen.save();pen.translate(end,v);pen.rotate(Math.PI/4);
      pen.fillRect(-4,-4,8,8);pen.restore();
    }
  }
  frame(343,180,338,96,2);frame(348,185,328,86,1.15);
  letters(inscription,512,227,'italic 68px "Times New Roman", serif');
  // Short key fret at each end, cut in the same direction as the seal.
  pen.lineWidth=3.2;
  for(let i=-1;i<=1;i++){
    const y=228+i*40;
    pen.beginPath();
    pen.moveTo(60,y-20);pen.lineTo(60,y-13);pen.lineTo(42,y-13);
    pen.lineTo(42,y+5);pen.lineTo(52,y+5);pen.lineTo(52,y-5);
    pen.moveTo(40,y+20);pen.lineTo(40,y+13);pen.lineTo(58,y+13);
    pen.lineTo(58,y-5);pen.stroke();
  }
  const mask=new CanvasTexture(tile);mask.anisotropy=4;
  return mask;
}

const vertexShader=/*glsl*/`
attribute vec2 stock;
varying vec3 P,N,E;
varying vec2 stamp;
void main(){
  P=position;
  N=normalMatrix*normal;
  vec4 eye=modelViewMatrix*vec4(position,1.);
  E=-eye.xyz;stamp=stock;
  gl_Position=projectionMatrix*eye;
}`;
const fragmentShader=/*glsl*/`
uniform sampler2D uBronze,uJade,uCut,uNoise;
uniform samplerCube uLantern;
uniform float uProbeRes;
uniform mat3 uView;
uniform float uCursor,uIndex,uBlade,uSleeve,uCatch,uOver;
varying vec3 P,N,E;
varying vec2 stamp;
float sq(float x){return x*x;}
float incision(vec2 at){return texture2D(uCut,vec2(at.x,512.-at.y)/vec2(1024.,512.)).r;}
vec3 engrave(vec3 col,vec2 at,bool light){
  float groove=incision(at);
  float edge=incision(at+vec2(.34,-1.09));
  vec3 ink=light?vec3(.985,.842,.57):vec3(.121,.072,.043);
  col+=max(0.,edge-groove)*vec3(.39,.296,.188);
  return mix(col,ink,groove*.98);
}
void main(){
  // The rod passes through a fixed sleeve as it is withdrawn. None of
  // the graduations are stretched or dissolved during that movement.
  if(stamp.y>.5&&P.x+step(1.5,stamp.y)*uCursor<uSleeve)discard;
  vec3 n=normalize(N),v=normalize(E);
  float facing=max(0.,dot(n,v)),rim=1.-facing;
  float sky=clamp(.55+.55*n.y-.23*n.x,0.,1.);
  vec2 uv=(P.xy+vec2(.46,-.81)*P.z)*vec2(.00089,.00131);
  vec3 oxide=texture2D(uBronze,uv).rgb;
  vec4 brush=texture2D(uNoise,uv*vec2(.36,4.76));
  float grain=texture2D(uNoise,uv*vec2(1.09,.91)).r;
  float tooth=(brush.g-.476)*.29+(oxide.r-.14)*.95+.117*(grain-.48);
  float tarnish=smoothstep(.121,.232,oxide.r+.048*(brush.g-.45));
  vec3 r=reflect(-v,normalize(n+vec3(.027*(grain-.5),.046*(brush.g-.46),0.)));
  vec3 gallery=textureLod(uLantern,uView*r,max(.48,uProbeRes-4.18)).rgb;
  float window=exp(-sq((r.x-.33*r.y+.097)*8.3));
  float streak=exp(-sq((r.x-.33*r.y+.07)*34.));
  float high=exp(-sq((r.y-.72)*6.1));
  float low=exp(-sq((r.y+.57)*10.));
  float edge=high+.51*low+.53*rim*rim;
  float light=.342+.52*sky+.135*window+.21*high;
  vec3 gilt=vec3(1.,.846,.603),brass=vec3(.754,.539,.286);
  vec3 c=brass;float polish=.84;
  int material=int(stamp.x+.5);
  if(material==0){c=vec3(.24,.159,.103);polish=.44;}
  if(material==1)c=vec3(.905,.77,.564);
  if(material==2||material==15)c=vec3(.858,.668,.395);
  if(material==3||material==10)c=vec3(.565,.387,.209);
  if(material==5||material==9){c=vec3(.091,.105,.086);polish=.16;}
  if(material==6){c=vec3(.706,.127,.063);polish=.43;}
  if(material==7)c=vec3(.648,.36,.172);
  if(material==8)c=vec3(.935,.638,.354);
  if(material==14)c=vec3(.287,.227,.144);
  c=c*light*(1.-.32*tarnish)+tooth*gilt*polish;
  c+=vec3(1.,.914,.775)*(.107*window+.085*streak+.63*edge)*polish;
  c+=vec3(.072,.128,.084)*tarnish*(.36+.63*rim);
  c+=gallery*(.095+.39*gallery+.44*rim)*polish;
  if(material==4||material==12){
    vec3 jade=texture2D(uJade,uv*1.421).rgb;
    float w=clamp(.55+2.5*(jade.g-.62),0.,1.);
    vec3 stone=mix(vec3(.084,.166,.127),vec3(.454,.578,.332),w);
    c=stone*(.6+.7*sky)+(.53*edge+.088*window)*vec3(.77,.873,.689);
    c+=vec3(.59,.675,.298)*(.17+.36*sky)*smoothstep(.25,.46,jade.b);
    if(material==12)c+=vec3(.077,.111,.062)*(.67+.47*window);
  }
  if(material==1||material==9){
    // Occlusion of the dial by the two lips, the carriage, and the
    // separate shutter. The shadow precedes the blade by a few units.
    float x=abs(P.x-uCursor-6.);
    float shade=exp(-sq((x-68.)*.043))+.4*exp(-sq((P.y-55.)*.047))*(1.-smoothstep(60.,92.,x));
    float shut=(1.-smoothstep(64.,102.,abs(P.x-305.)))*smoothstep(uBlade-37.,uBlade+17.,P.y);
    float selected=1.-smoothstep(46.,88.,abs(P.x-uCursor));
    float side=smoothstep(350.,401.,abs(P.x));
    if(material==1){
      c=engrave(c,vec2(512.+P.x,80.-P.y),false);
      c*=.966+.15*selected-.44*shade-.22*side;
      c*=1.-.25*smoothstep(54.,74.,abs(P.y-3.));
      c+=vec3(.108,.077,.031)*selected;
      c*=1.-.41*shut;
    }else{
      vec3 stone=texture2D(uJade,uv*1.24).rgb;
      c+=vec3(.04,.099,.082)*stone*(.56+.48*window);
      c*=1.-.43*smoothstep(14.,30.,abs(P.y+104.));
      c=engrave(c,vec2(512.+P.x,326.+52.*uIndex-clamp(P.y+104.,-23.,23.)),true);
      c*=1.-.33*side;
    }
  }
  if(material==8){
    c+=vec3(.108,.105,.091)*exp(-sq((P.x+.21*P.y+91.)*.014));
    c*=1.-.27*smoothstep(37.,55.,abs(P.y))-.15*smoothstep(162.,176.,abs(P.x));
    c=engrave(c,vec2(512.+P.x,228.-P.y),false);
    c+=gilt*(.073*uCatch+.086*uOver);
  }
  if(material==10&&P.z>51.&&abs(P.y)<65.){
    c=engrave(c,vec2(50.+abs(P.x)-440.,228.-P.y),false);
  }
  if(material==7){
    c*=.846-.35*exp(-sq((P.y+70.)*.061));
    c+=gilt*(.09+.09*uOver)*exp(-sq((P.x-.57*P.y-116.)*.03));
  }
  if(material==15)c+=gilt*(.105+.36*uCatch);
  // Zero alpha is the lens's in-focus tag, shared with the selected tenon.
  gl_FragColor=vec4(max(c,vec3(.007)),0.);
  #ifdef STILL
  gl_FragColor.a=1.;
  #endif
}`;

export function ruleMetal({uJade,uBronze,uNoise,uLantern,uView,uProbeRes}){
  return new ShaderMaterial({vertexShader,fragmentShader,uniforms:{
    uJade,uBronze,uNoise,uLantern,uView,uProbeRes,uCut:{value:engravings()},uCursor:{value:0},uIndex:{value:0},
    uBlade:{value:0},uSleeve:{value:-500},uCatch:{value:0},uOver:{value:0}
  }});
}
