import {DataTexture, RepeatWrapping, LinearMipMapLinearFilter, LinearFilter} from './lib/three.module.min.js';

const {abs,floor}=Math;
const mix=(a,b,t)=>a+(b-a)*t;
function seeded(seed=17){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
const random=seeded();
const hash=Float32Array.from({length:256*256},()=>random());
const ease=t=>t*t*(3-2*t);
function noise(x,z,mask=255){
  const ix=floor(x),iz=floor(z),a=ix&mask,b=(ix+1)&mask,c=(iz&mask)<<8,d=((iz+1)&mask)<<8;
  const u=ease(x-ix), v=ease(z-iz);
  return mix(mix(hash[a+c],hash[b+c],u),mix(hash[a+d],hash[b+d],u),v);
}

// One seamless table, created from a seed, not a picture of the scenery.
// Red and green are stone pores at two scales, blue is grain, alpha is turbulence.
export function makeNoise(){
  const size=512,bytes=new Uint8Array(size*size*4);
  for(let j=0,k=0;j<size;j++)for(let i=0;i<size;i++){
    const x=i/size,z=j/size;
    let f=0,mid=0,turb=0;
    for(let p=4;p<=256;p*=2){
      const v=noise(x*p+12,z*p+43,p-1);
      if(p>=32)mid+=v*16/p;
      f+=v*2/p;turb+=abs(v-.5)*4/p;
    }
    bytes[k++]=255*f;bytes[k++]=255*mid;
    bytes[k++]=hash[(i&255)+((j&255)<<8)]*255;bytes[k++]=255*turb;
  }
  const tex=new DataTexture(bytes,size,size);
  tex.wrapS=tex.wrapT=RepeatWrapping;
  tex.minFilter=LinearMipMapLinearFilter;tex.magFilter=LinearFilter;
  tex.generateMipmaps=true;tex.needsUpdate=true;
  return tex;
}
