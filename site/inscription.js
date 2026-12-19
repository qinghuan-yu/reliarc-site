import * as T from './lib/three.module.min.js';

// The inscription has a real offset from the copper. Its local axes stay
// parallel to the beam so the changing eye supplies all the perspective.
const width=2048,height=512,pitch=1/1680;

export async function makeInscription({inscription,legend}){
  const title='700 111px Garamond, serif',body='600 93px Garamond, serif';
  await Promise.allSettled([document.fonts.load(title,inscription),document.fonts.load(body,legend)]);
  const tile=document.createElement('canvas');
  tile.width=width;tile.height=height;
  const ctx=tile.getContext('2d');
  ctx.textAlign='center';
  function line(text,font,baseline,spacing){
    ctx.font=font;
    ctx.letterSpacing=spacing+'px';
    ctx.fillText(text,(width+spacing)/2,baseline,width-186);
  }
  line(inscription,title,196,9);
  legend.split('\n').forEach((text,i)=>line(text,body,308+i*99,6));
  const alpha=ctx.getImageData(0,0,width,height).data,mask=new Uint8Array(width*height);
  for(let i=0;i<mask.length;i++)mask[i]=alpha[i*4+3];
  const glyphs=new T.DataTexture(mask,width,height,T.RedFormat);
  glyphs.generateMipmaps=true;glyphs.minFilter=T.LinearMipmapLinearFilter;
  glyphs.magFilter=T.LinearFilter;glyphs.anisotropy=4;
  glyphs.needsUpdate=true;
  return glyphs;
}

export function makeProjection(shared,half){
  const image=new T.Mesh(new T.PlaneGeometry(width*pitch,height*pitch),new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.CustomBlending,
    // Ordinary coverage on RGB. Preserve the sharp ink in the lens mask.
    blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,
    blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneMinusSrcAlphaFactor,
    uniforms:{uProjection:shared.uProjection,uGlyphs:shared.uInscription},
    vertexShader:/*glsl*/`
      varying vec2 mark;
      void main(){
        mark=vec2(uv.x,1.-uv.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:/*glsl*/`
      varying vec2 mark;
      uniform float uProjection;
      uniform sampler2D uGlyphs;
      void main(){
        float ink=texture2D(uGlyphs,mark).r;
        gl_FragColor=vec4(.997,.998,.993,ink*uProjection);
      }`
  }));
  image.position.set(2.95,.259,half+.087);
  image.layers.set(3);
  image.renderOrder=3;
  return image;
}
