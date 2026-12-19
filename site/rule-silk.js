import {DoubleSide,Mesh,PlaneGeometry,ShaderMaterial,Vector2} from './lib/three.module.min.js';

// One strand between two moving projections. Widen just its halo in the
// film plane so that a subpixel core survives the retreat of the lens.
export function makeLeader({uPixels}){
  const ends={value:Array.from({length:4},()=>new Vector2())};
  const pulse={value:0},weight={value:0};
  const material=new ShaderMaterial({
    uniforms:{uPixels,uEnds:ends,uPulse:pulse,uWeight:weight},
    transparent:true,depthWrite:false,depthTest:false,side:DoubleSide,forceSinglePass:true,
    vertexShader:/*glsl*/`
      uniform vec2 uPixels,uEnds[4];
      varying vec2 silk;
      varying float lengthPx;
      void main(){
        float t=uv.x,f=1.-t;
        vec2 a=uEnds[0],b=uEnds[1],c=uEnds[2],d=uEnds[3];
        vec2 p=f*f*f*a+3.*t*f*f*b+3.*t*t*f*c+t*t*t*d;
        vec2 v=f*f*(b-a)+2.*f*t*(c-b)+t*t*(d-c);
        vec2 dir=normalize(v*uPixels+.00001);
        float scale=clamp(uPixels.y/920.,.83,2.4);
        vec2 swath=vec2((uv.y-.5)*27.,t);
        vec2 at=p+vec2(-dir.y,dir.x)*swath.x*scale/uPixels;
        gl_Position=vec4(at*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
        silk=swath;
        lengthPx=length((d-a)*uPixels)/scale;
      }`,
    fragmentShader:/*glsl*/`
      uniform float uPulse,uWeight;
      varying vec2 silk;
      varying float lengthPx;
      void main(){
        float t=silk.y,x=abs(silk.x);
        float dist=lengthPx*min(t,1.-t);
        float eye=exp(-.015*dist*dist);
        float beam=exp(-pow(abs((t-uPulse)*11.),2.));
        float lamina=.68+.21*cos(13.*t)+.092*sin(87.*t);
        float core=1.-smoothstep(.1,1.05+1.21*eye+.75*beam,x);
        float haze=exp(-x*x*.052)*(.26+.42*beam+.47*eye);
        vec3 c=mix(vec3(.952,.621,.228),vec3(1.,.944,.741),core);
        gl_FragColor=vec4(c,clamp((core*lamina+haze)*uWeight,0.,1.));
      }`
  });
  const wire=new Mesh(new PlaneGeometry(1,1,72,1),material);
  wire.frustumCulled=false;wire.visible=false;
  wire.renderOrder=8;
  wire.tie=(a,b,sign,portrait,{thread,time,impact})=>{
    const [p,q,r,s]=ends.value;
    const distance=Math.hypot(a.x-b.x,a.y-b.y);
    const bow=Math.min(distance*.43,portrait?.102:.073);
    const sag=Math.min(distance*.37,.081);
    const slack=.48+.52*Math.sin(Math.min(1,time/1.83)*Math.PI);
    p.set(a.x,a.y);s.set(b.x,b.y);
    if(portrait){
      q.set(a.x+sign*bow*.85,a.y-sign*sag*slack);
      r.set(b.x+sign*bow*.36,b.y+sign*sag*.86);
    }else{
      q.set(a.x-sign*bow,a.y+sag*slack);
      r.set(b.x+sign*bow,b.y+sag*.16);
    }
    pulse.value=time*.86;
    weight.value=thread*(.94+impact*.06);
    wire.visible=distance>.0001;
  };
  return wire;
}
