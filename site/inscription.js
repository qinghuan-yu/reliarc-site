import * as T from './lib/three.module.min.js';

// Beam-local coordinates. The light sheet stays parallel to x22, including
// during the pullback. The small normal displacement never rotates it.
const width=2048,height=512,pitch=1/1640;
const x0=3.113,y0=.395;
const lightLevel=/*glsl*/`
  float localX(float u){return ${x0}+(u-.5)*${width*pitch};}
  uniform float uProjection;
  float lightAt(float x){
    return smoothstep(0.,1.,uProjection+.86*uProjection*(1.-uProjection)*(x-${x0}));
  }
`;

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
    ctx.fillText(ch,x,0);ctx.lineWidth=1.15;ctx.strokeText(ch,x,0);
    x+=metrics[i].width+gap/size;
  }
  ctx.restore();
  return length;
}

export async function makeInscription({inscription,legend=''}){
  const font='256px Garamond, Song, serif',small='80px Song, serif';
  await Promise.allSettled([document.fonts.load(font,inscription),document.fonts.load(small,legend)]);
  const tile=document.createElement('canvas');
  tile.width=width;tile.height=height;
  const ctx=tile.getContext('2d',{willReadFrequently:true});
  line(ctx,inscription,font,112,152,1518,132);
  if(legend){
    const span=line(ctx,legend,small,332,67,1220,52);
    // Tapered stops either side of the short second line.
    for(const side of [-1,1]){
      ctx.save();
      ctx.translate(width/2+side*(span/2+57),365);ctx.scale(side,1);
      ctx.beginPath();
      ctx.moveTo(-10,0);ctx.lineTo(0,9);ctx.lineTo(10,0);ctx.lineTo(0,-9);ctx.closePath();
      ctx.moveTo(29,-2);ctx.lineTo(684-span/2,0);ctx.lineTo(29,2);ctx.closePath();
      ctx.fill();ctx.restore();
    }
  }
  const alpha=ctx.getImageData(0,0,width,height).data,mask=new Uint8Array(width*height);
  for(let i=0;i<mask.length;i++)mask[i]=alpha[i*4+3];
  const glyphs=new T.DataTexture(mask,width,height,T.RedFormat);
  glyphs.generateMipmaps=true;glyphs.minFilter=T.LinearMipmapLinearFilter;
  glyphs.magFilter=T.LinearFilter;glyphs.anisotropy=4;
  glyphs.needsUpdate=true;
  return glyphs;
}

// The projection emits light without writing a rectangular surface to
// the depth buffer. Only the bright strokes enter the lens focus mask.
const light={
  transparent:true,depthWrite:false,blending:T.CustomBlending,
  blendSrc:T.OneFactor,blendDst:T.OneFactor,
  blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor
};
export function makeProjection(shared,half,wireAt){
  const face=new T.PlaneGeometry(width*pitch,height*pitch);
  const uniforms={uTime:shared.uTime,uProjection:shared.uProjection,uPixels:shared.uPixels,
    uGlyphs:shared.uInscription,uLift:{value:0}};
  const image=new T.Mesh(face,new T.ShaderMaterial({
    ...light,uniforms,
    vertexShader:/*glsl*/`
      varying vec2 mark;
      void main(){
        mark=vec2(uv.x,1.-uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/*glsl*/`
      ${lightLevel}
      uniform sampler2D uGlyphs;
      uniform float uTime;
      varying vec2 mark;
      void main(){
        float type=texture2D(uGlyphs,mark).r;
        float inner=textureLod(uGlyphs,mark,3.47).r;
        float outer=textureLod(uGlyphs,mark,5.32).r;
        float veil=textureLod(uGlyphs,mark,6.65).r;
        float rim=max(0.,type-inner);
        vec2 gate=smoothstep(vec2(0.),vec2(.106,.16),.5-abs(mark-.5));
        float fade=gate.x*gate.y*lightAt(localX(mark.x));
        float beam=mark.x-.16*mark.y-.41-.346*sin(.65*uTime);
        float pulse=exp(-beam*beam*316.);
        float scan=mark.y*61.+.043*sin(uTime*.87);
        float bands=cos(6.283185*scan-1.6*uTime)*(1.-smoothstep(.32,.56,fwidth(scan)));
        vec3 ivory=vec3(1.,.948,.778);
        vec3 gold=vec3(1.,.659,.264);
        vec3 core=mix(ivory,gold,.04+.23*mark.y);
        vec3 body=core*(type*(.81+.16*pulse+.17*bands)+.31*rim);
        vec3 haze=gold*(.21*inner+.42*outer+.27*veil)*(.74+.53*pulse);
        gl_FragColor=vec4((body+haze)*fade,min(1.,type+.52*inner)*fade);
      }`
  }));
  image.position.set(x0,y0,half);
  image.floatAt=seconds=>{
    const depth=.302+.01*Math.sin(.61*seconds)+.005*Math.sin(.31*seconds+1.1);
    image.position.z=half+depth;
    uniforms.uLift.value=depth;
  };
  image.floatAt(0);
  image.frustumCulled=false;
  image.renderOrder=3;
  // Sample real ink pixels once. Each wisp travels from one of the three
  // gold veins to its own stroke, meeting the moving optical plane exactly.
  const mask=uniforms.uGlyphs.value.image.data;
  const target=[],source=[];
  let seed=28;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  for(let i=0;i<64000&&target.length<3*1050;i++){
    const index=Math.floor(random()*mask.length);
    if(mask[index]<128)continue;
    const x=(index%width+.5-width/2)*pitch,y=(height/2-Math.floor(index/width)-.5)*pitch;
    const start=x*.93+(random()-.5)*.016;
    target.push(x,y,random());
    source.push(start,wireAt(x0+start,index%3-1)-y0,random());
  }
  const dust=new T.BufferGeometry();
  dust.setAttribute('position',new T.Float32BufferAttribute(target,3));
  dust.setAttribute('source',new T.Float32BufferAttribute(source,3));
  const motes=new T.Points(dust,new T.ShaderMaterial({
    ...light,uniforms,
    vertexShader:/*glsl*/`
      ${lightLevel}
      attribute vec3 source;
      uniform float uTime,uLift;
      uniform vec2 uPixels;
      varying vec3 spark;
      void main(){
        float seed=position.z;
        float t=fract(seed+uTime*(.084+.139*source.z));
        float flutter=sin(3.141593*t);
        vec3 p=mix(vec3(source.xy,.004-uLift),vec3(position.xy,0.),t);
        p.xy+=flutter*.008*vec2(sin(13.*seed+uTime),cos(41.*seed+.56*uTime));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        float size=uPixels.y*projectionMatrix[1][1]/(-2.*eye.z);
        float rare=step(.964,source.z);
        gl_PointSize=clamp(size*(.004+.006*seed+.01*rare),1.5,24.);
        spark=vec3((.24+.61*rare)*lightAt(${x0}+p.x)*flutter,source.z,t);
      }`,
    fragmentShader:/*glsl*/`
      varying vec3 spark;
      void main(){
        vec2 r=gl_PointCoord-.5;
        float d=dot(r,r);
        float a=spark.x*(exp(-d*104.)+.15*exp(-d*18.));
        gl_FragColor=vec4(mix(vec3(1.,.63,.21),vec3(1.,.974,.839),spark.z)*a,a);
      }`
  }));
  motes.frustumCulled=false;
  motes.renderOrder=2;
  // The fine shafts fan out from the illuminated ridge. Their density
  // comes from the horizontal distribution of ink, not an opaque quad.
  const fan=new T.PlaneGeometry(width*pitch,1,112,1);
  const pos=fan.attributes.position;
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),top=pos.getY(i)>0;
    pos.setXYZ(i,top?x:x*.93,top?.064:wireAt(x0+x*.93,1)-y0,top?0:.004);
  }
  const rays=new T.Mesh(fan,new T.ShaderMaterial({
    ...light,uniforms,side:T.DoubleSide,forceSinglePass:true,
    vertexShader:/*glsl*/`
      uniform float uLift;
      varying vec2 beam;
      void main(){
        vec3 p=position;
        p.z-=uLift*(1.-uv.y);
        beam=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader:/*glsl*/`
      ${lightLevel}
      varying vec2 beam;
      uniform sampler2D uGlyphs;
      uniform float uTime;
      void main(){
        float x=beam.x,t=beam.y;
        float ink=textureLod(uGlyphs,vec2(x,.36),5.83).r;
        float shimmer=.53+.24*cos(73.*x+.61*uTime)+.15*sin(208.*x-.49*uTime);
        float falloff=(1.-smoothstep(.14,1.,t))*(.62+1.36*exp(-t*19.));
        float density=shimmer*ink*falloff*lightAt(localX(x));
        gl_FragColor=vec4(vec3(1.,.69,.32)*density*.67,density);
      }`
  }));
  rays.frustumCulled=false;
  image.add(motes,rays);
  // Only the main eye sees light. The picking and shadow cameras ignore it.
  image.traverse(item=>item.layers.set(3));
  return image;
}
