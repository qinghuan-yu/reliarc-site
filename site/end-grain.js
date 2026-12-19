import {CanvasTexture,RedFormat} from './lib/three.module.min.js';
import {draft} from './copy.js';
import {apply,project,V} from './optics.js';

// Positions on the square end, measured from the top left. The source
// inscription and the native link use the very same piece of the stone.
const source={x:500,y:814,width:304,height:88};
export function sourceBox(frame,beam){
  const {x,y,width,height}=source;
  const at=(u,v)=>project(frame,apply(V(beam.long*.5,(v-500)*.000938,(u-500)*.000938),beam.pose));
  const corners=[at(x-width/2,y-height/2),at(x+width/2,y-height/2),
    at(x+width/2,y+height/2),at(x-width/2,y+height/2)];
  const xs=corners.map(c=>c.x),ys=corners.map(c=>c.y);
  return {x:Math.min(...xs),y:Math.min(...ys),w:Math.max(...xs)-Math.min(...xs),h:Math.max(...ys)-Math.min(...ys)};
}

// One cut-depth channel. Colour, reflections and both sides of each cut
// come from the material, so they change with the direction of the lens.
export async function makeEndGrain(item,small){
  if(!item)return null;
  const song="Song, 'Songti SC', SimSun, serif",roman='Garamond, Georgia, serif';
  await Promise.allSettled([document.fonts.load('46px '+song,item.intro),
    document.fonts.load('182px '+roman,item.name)]);
  const plate=document.createElement('canvas');
  plate.width=plate.height=small?1280:2048;
  const c=plate.getContext('2d',{alpha:false});
  c.scale(plate.width/1000,plate.height/1000);
  c.fillStyle=c.strokeStyle='#fff';
  c.textAlign='center';
  function stroke(weight,...points){
    c.lineWidth=weight;
    c.beginPath();
    for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1]);
    c.stroke();
  }
  function legend(text,x,y,font,space=0,maxWidth=720){
    c.letterSpacing=space+'px';
    c.font=font;
    const box=c.measureText(text);
    c.fillText(text,x+space/2,y+(box.actualBoundingBoxAscent-box.actualBoundingBoxDescent)/2,maxWidth);
  }
  // Four returns, cut with the same square chisel as the bronze seal.
  // The short silk is threaded through the lower left eye.
  c.save();
  c.translate(500,500);c.scale(.955,.914);c.translate(-500,-500);
  for(let i=0;i<4;i++){
    c.save();
    c.translate(500,500);c.rotate(i*Math.PI/2);c.translate(-500,-500);
    stroke(3.8,500,80,107,80,80,107,80,500);
    stroke(2.1,260,64,111,64,64,111,64,260);
    stroke(2.4,500,97,149,97,149,149,97,149,97,500);
    stroke(5,80,199,117,199,117,170,97,170,97,183);
    stroke(5,199,80,199,117,170,117,170,97,183,97);
    stroke(5,108,122,122,108,136,122,122,136,108,122);
    c.fillRect(118,118,9,9);
    c.restore();
  }
  c.restore();
  legend(item.number,354,200,'700 53px '+roman,2);
  stroke(2.1,412,200,478,200);
  c.fillRect(474,195,10,10);
  legend(item.type,593,200,'36px '+song,6);
  legend(item.name,500,335,'178px '+roman,-4);
  stroke(2,244,438,467,438);
  stroke(2,533,438,756,438);
  stroke(3,488,438,500,426,512,438,500,450,488,438);
  const lines=item.intro.match(/[^。\n]+。?/gu)||[];
  lines.forEach((line,i)=>legend(line,509,548+(i-(lines.length-1)/2)*75,'47px '+song,1.8));
  const math='57px "Times New Roman", serif';
  const {constraint,before,after}=item.example;
  legend(constraint,332,689,'italic '+math,2);
  stroke(2,491,663,491,715);
  legend(before,577,689,math);
  stroke(3,632,689,689,689,673,676);
  stroke(3,689,689,673,702);
  legend(after,744,689,math);
  legend(draft.source,source.x-29,source.y,'43px '+song,5);
  stroke(3.9,587,830,617,800,596,800);
  stroke(3.9,617,800,617,821);
  const map=new CanvasTexture(plate);
  map.format=RedFormat;
  map.anisotropy=small?2:8;
  return map;
}

export const endGrain=/*glsl*/`
uniform sampler2D uEndGrain;
uniform float uLettered,uSource;
vec3 letterCut(vec3 c){
  if(uLettered<.5||uKey!=1.||uStyle<0.)return c;
  vec2 st=vec2(P.z,-P.y)/.938+.5;
  vec2 dx=dFdx(st),dy=dFdy(st);
  if(P.x<uHalf-.04||localN.x<.67)return c;
  float margin=min(min(st.x,1.-st.x),min(st.y,1.-st.y));
  float body=smoothstep(.003,.161,margin)*smoothstep(.67,.975,localN.x);
  vec3 eye=normalize(localEye);
  float rake=st.x-.41*st.y+.272*eye.y+.493*eye.z;
  float glint=exp(-sq(6.2*(rake-.67)))+.59*exp(-sq(12.*(rake-.22)));
  float soft=exp(-sq((rake+.059)*6.8));
  float contact=exp(-13.*length(st-vec2(.139,.154)))*uThreadPower;
  // Darker polished matrix. Keep the same veins under the engraving and
  // carry light from the cable into the uncut arris at the perimeter.
  vec3 stone=c*vec3(.489,.589,.55)+vec3(.001,.019,.022);
  #ifdef SOFTWARE
  // The one-probe path otherwise doubles the warm light at a thin end.
  stone=stone*vec3(.555,.688,.936)+vec3(0.,.006,.024);
  #endif
  stone+=vec3(.055,.048,.028)*soft+vec3(.33,.19,.084)*contact;
  c=mix(c,stone,body);
  // Preserve fine Song strokes on a small physical pixel grid. Compensate
  // for the engraving filter only at the last two levels of reduction.
  float small=smoothstep(.0011,.0033,max(length(dx),length(dy)));
  vec2 gx=dx*.89,gy=dy*.89;
  float face=textureGrad(uEndGrain,st,gx,gy).r;
  face=sat(face*(1.06+.42*small));
  vec2 edge=vec2(.00129,-.00227);
  float top=textureGrad(uEndGrain,st+edge,gx,gy).r;
  float base=textureGrad(uEndGrain,st-edge,gx,gy).r;
  vec3 noise=textureGrad(uBronze,st*vec2(.25,1.3),dx*vec2(.25,1.3),dy*vec2(.25,1.3)).rgb;
  float wear=noise.g-.26;
  float centre=smoothstep(.144,.166,margin);
  float copy=step(.365,st.y)*step(st.y,.535)*centre;
  float link=step(st.y,.235)*centre;
  float field=.94+.164*soft+.182*glint+.076*st.y+.19*wear;
  vec3 gold=mix(vec3(.971,.774,.454),vec3(1.,.914,.688),centre*step(.531,st.y));
  gold=mix(gold,vec3(.989,.967,.841),copy);
  gold=mix(gold,vec3(1.,.99,.92),link*(.18+.82*uSource));
  gold*=1.+.08*link+.078*small*centre;
  gold*=field*mix(.744+.23*glint+.17*wear,1.,centre);
  float edgeLight=max(base-top,0.);
  c*=1.-.81*max(top,base);
  c=mix(c,gold,face);
  c+=vec3(.626,.421,.185)*edgeLight*(.31+.57*glint);
  c+=vec3(.231,.208,.152)*max(face-base,0.)*glint;
  return c;
}`;
