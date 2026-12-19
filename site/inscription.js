import {ShapePath,ExtrudeGeometry,DataTexture,RedFormat,LinearFilter,LinearMipmapLinearFilter,
  ShaderMaterial} from './lib/three.module.min.js';

// Mill marks on the +Z face of x22. The drawing is also the shadow caster.
// Its origin, dimensions and pixel pitch are shared with the bronze shader.
const width=2048,height=512,pitch=1/1600;
const x0=2.858,y0=.301;
export const inscriptionUV=/*glsl*/`
  vec2 dieUV(vec2 p){
    return (p-vec2(${x0},${y0}))/vec2(${width*pitch},-${height*pitch})+.5;
  }
`;

// Trace the half-coverage isoline, rather than extruding pixel cells.
// Clockwise outer contours and counterclockwise counters go to Three as
// separate paths. This also handles replacement text in the local fonts.
const edges=[[],[0,3],[1,0],[1,3],[2,1],[0,3,2,1],[2,0],[2,3],
  [3,2],[0,2],[1,0,3,2],[1,2],[3,1],[0,1],[3,0],[]];
function outlines(mask,w,h){
  const next=new Map(),paths=new ShapePath();
  for(let y=0;y<h-1;y++)for(let i=y*w,end=i+w-1;i<end;i++){
    const code=(mask[i]>>7)|((mask[i+1]>>7)<<1)|((mask[i+w+1]>>7)<<2)|((mask[i+w]>>7)<<3);
    if(!code||code===15)continue;
    const ids=[i*2,i*2+3,(i+w)*2,i*2+1],pair=edges[code];
    for(let j=0;j<pair.length;j+=2)next.set(ids[pair[j]],ids[pair[j+1]]);
  }
  for(const start of next.keys()){
    const line=[];
    let id=start;
    do{
      const j=id>>1,vertical=id&1;
      const f=(127.5-mask[j])/(mask[j+(vertical?w:1)]-mask[j]);
      line.push([j%w+.5+(vertical?0:f),h-.5-Math.floor(j/w)-(vertical?f:0)]);
      const to=next.get(id);
      if(to===undefined)throw new Error('Open inscription outline');
      next.delete(id);id=to;
    }while(id!==start);
    // Retain sub-pixel accuracy on curved serifs without tessellating
    // hundreds of collinear points on the straight stems.
    line.push(line[0]);
    const keep=[];
    function simplify(i,j){
      const [x,y]=line[i],dx=line[j][0]-x,dy=line[j][1]-y;
      let max=.56*.56,split=i;
      for(let k=i+1;k<j;k++){
        const a=line[k][0]-x,b=line[k][1]-y;
        const u=Math.min(1,Math.max(0,(a*dx+b*dy)/(dx*dx+dy*dy||1)));
        const d=(a-dx*u)**2+(b-dy*u)**2;
        if(d>max){max=d;split=k;}
      }
      if(split===i)keep.push(line[i]);
      else{simplify(i,split);simplify(split,j);}
    }
    simplify(0,line.length-1);
    if(keep.length<3)continue;
    paths.moveTo(...keep[0]);
    for(let i=1;i<keep.length;i++)paths.lineTo(...keep[i]);
    paths.currentPath.closePath();
  }
  return paths.toShapes();
}

function line(ctx,text,font,top,cap,span,track){
  ctx.font=font;
  const letters=Array.from(text),metrics=letters.map(c=>ctx.measureText(c));
  const ascent=Math.max(...metrics.map(m=>m.actualBoundingBoxAscent));
  const descent=Math.max(...metrics.map(m=>m.actualBoundingBoxDescent));
  const ink=metrics.reduce((s,m)=>s+m.width,0);
  const size=Math.min(cap/(ascent+descent||1),span/(ink||1));
  const gap=Math.min(track,(span-ink*size)/Math.max(1,letters.length-1));
  const length=size*ink+gap*(letters.length-1);
  ctx.save();
  ctx.translate((width-length)/2,top+(cap+size*(ascent-descent))/2);
  ctx.scale(size,size);
  let x=0;
  for(const [i,ch] of letters.entries()){
    ctx.fillText(ch,x,0);
    x+=metrics[i].width+gap/size;
  }
  ctx.restore();
  return length;
}

export async function makeInscription({inscription,legend=''}){
  const font='700 256px Garamond, Song, serif',small='80px Song, serif';
  await Promise.allSettled([document.fonts.load(font,inscription),document.fonts.load(small,legend)]);
  const tile=document.createElement('canvas');
  tile.width=width;tile.height=height;
  const ctx=tile.getContext('2d',{willReadFrequently:true});
  line(ctx,inscription,font,115,150,1572,120);
  if(legend){
    const span=line(ctx,legend,small,331,64,1280,50);
    // Tapered stops either side of the short second line.
    for(const side of [-1,1]){
      ctx.save();
      ctx.translate(width/2+side*(span/2+57),363);ctx.scale(side,1);
      ctx.beginPath();
      ctx.moveTo(-10,0);ctx.lineTo(0,9);ctx.lineTo(10,0);ctx.lineTo(0,-9);ctx.closePath();
      ctx.moveTo(29,-2);ctx.lineTo(711-span/2,0);ctx.lineTo(29,2);ctx.closePath();
      ctx.fill();ctx.restore();
    }
  }
  const alpha=ctx.getImageData(0,0,width,height).data,mask=new Uint8Array(width*height);
  for(let i=0;i<mask.length;i++)mask[i]=alpha[i*4+3];
  const shadow=new DataTexture(mask,width,height,RedFormat);
  shadow.generateMipmaps=true;
  shadow.minFilter=LinearMipmapLinearFilter;shadow.magFilter=LinearFilter;
  shadow.needsUpdate=true;
  const shapes=outlines(mask,width,height);
  const geometry=new ExtrudeGeometry(shapes,{depth:15,bevelThickness:3.6,bevelSize:1.7,bevelSegments:2});
  geometry.deleteAttribute('uv');
  geometry.clearGroups();
  geometry.translate(-width/2,-height/2,2);
  // A shallower setting keeps the small strokes distinct at a grazing angle.
  const points=geometry.attributes.position;
  for(let i=0;i<points.count;i++)if(points.getY(i)<-40)points.setZ(i,points.getZ(i)*.45);
  geometry.computeVertexNormals();
  geometry.scale(pitch,pitch,pitch);
  geometry.translate(x0,y0,0);
  return {geometry,shadow};
}

// The embossed faces, bevels and bronze sides all write their actual
// depth. The same grazing lamp as on the beam picks up the filed edges.
export function letterFinish(shared,chosen){
  return new ShaderMaterial({uniforms:{...shared,uChosen:chosen},
    vertexShader:/*glsl*/`
      centroid varying vec3 P,N;
      varying vec3 worldRay;
      varying vec3 eye;
      void main(){
        P=position;N=normal;
        vec4 v=modelViewMatrix*vec4(position,1.);
        eye=-v.xyz*mat3(modelViewMatrix);
        worldRay=mat3(modelMatrix)*reflect(-normalize(eye),normal);
        gl_Position=projectionMatrix*v;
      }`,
    fragmentShader:/*glsl*/`
      centroid varying vec3 P,N;
      varying vec3 worldRay;
      varying vec3 eye;
      uniform sampler2D uNoise,uBronze;
      uniform samplerCube uLantern;
      uniform float uTime,uStep,uChosen,uProbeRes;
      uniform vec4 uInk;
      void main(){
        vec3 n=normalize(N),v=normalize(eye);
        vec3 light=normalize(vec3(-.56,1.,.68));
        vec2 uv=P.xy*vec2(.81,3.1);
        vec3 grain=texture2D(uNoise,uv).rgb-.5;
        float tooth=texture2D(uBronze,uv*.56).r-.12;
        float brush=grain.g*.33+tooth*.55+grain.b*.17;
        vec3 hall=textureLod(uLantern,worldRay+vec3(.12,.19,.09)*brush,uProbeRes-3.92).rgb;
        vec3 ray=reflect(-v,n);
        float rim=pow(max(0.,dot(ray,light)),9.);
        float lit=max(0.,dot(n,light));
        float cap=smoothstep(.63,.987,n.z);
        float streak=P.x-.47*P.y-2.713-.152*cos(uTime*.51)+.21*(v.x-.59);
        float beam=exp(-streak*streak*28.);
        float key=step(.27,P.y);
        float base=smoothstep(0.,mix(.005,.012,key),P.z);
        float horizon=(P.y-.365+.043*streak+.092*(v.y+.45)+.029*grain.g)*47.;
        float edge=exp(-horizon*horizon);
        vec3 side=mix(vec3(.057,.023,.011),vec3(.578,.331,.114),.42*base+.56*lit);
        vec3 face=mix(vec3(.574,.342,.128),vec3(.99,.847,.564),.32*beam+.22*base+.26*edge);
        face+=vec3(1.,.91,.67)*(.118*edge+.045*beam+.12*(1.-key));
        vec3 colour=mix(side,face,cap);
        colour+=vec3(1.,.885,.65)*(.72*rim+.38*lit*(1.-cap)+.17*hall);
        colour*=1.+brush*(.72+.35*base);
        colour*=.63+.37*base;
        colour=mix(uInk.rgb,colour,smoothstep(.43-.04*P.x,.94-.04*P.x,uStep));
        gl_FragColor=vec4(colour,smoothstep(1.02,1.51,uStep)*(1.-step(.00001,uChosen)));
      }`
  });
}
