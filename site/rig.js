import {BoxGeometry,CylinderGeometry,InstancedMesh,Object3D,ShaderMaterial} from './lib/three.module.min.js';
import {V,localPoint,smooth} from './optics.js';
import {PANORAMA} from './content.js';
import {hangers as ends} from './slots.js';
import {grid} from './skylight.js';

// A fixed yoke joins the crib. A second cross turns on the centre bearing
// with the sculpture, so dragging never braids the four suspension lines.
const yAxis=V(0,1,0);
export function makeRig(shared,lock){
  const heads=ends.map(tag=>lock.beams.find(b=>b.tag===tag));
  const sockets=ends.map(tag=>{
    const x=tag[1]==='0'?-grid.pitch:grid.pitch, z=tag[2]==='0'?-grid.pitch:grid.pitch;
    return V(x,35.44,z).applyAxisAngle(yAxis,-grid.yaw);
  });
  const part=new Object3D(),axis=V(),tip=V(),seat=V(),a=V(),b=V();
  const metal=new ShaderMaterial({uniforms:shared,vertexShader:/*glsl*/`
    varying vec3 v,n;
    varying float strand,span;
    centroid varying vec3 profile;
    void main(){
      mat4 m=modelViewMatrix*instanceMatrix;
      v=(m*vec4(position,1.)).xyz;
      n=normalize(mat3(m)*(normal/vec3(dot(m[0].xyz,m[0].xyz),
        dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz))));
      strand=float(gl_InstanceID);
      profile=position;
      span=length(instanceMatrix[1].xyz);
      gl_Position=projectionMatrix*vec4(v,1.);
    }`,fragmentShader:/*glsl*/`
      uniform mat3 uView;
      uniform samplerCube uLantern;
      uniform sampler2D uNoise;
      uniform float uNight,uProbeRes;
      uniform vec4 uInk;
      varying vec3 v,n;
      centroid varying vec3 profile;
      varying float strand,span;
      void main(){
        float id=floor(strand+.5);
        float k=mod(id,6.);
        vec3 normal=normalize(n);
        vec3 r=uView*reflect(normalize(v),normal);
        float brass=step(.5,mod(k,2.));
        vec3 env=textureLod(uLantern,r,max(.1,uProbeRes-3.82)).rgb;
        #ifdef YOKE
        vec2 uv=vec2(profile.x,profile.y+.6*profile.z);
        vec4 timber=texture2D(uNoise,uv*vec2(.21,.32)+.183*id);
        float grain=timber.r+.47*timber.g-.694;
        float shoulder=abs(abs(profile.x)-.424);
        float band=1.-smoothstep(.011,.018+fwidth(uv.x),shoulder);
        vec3 c=vec3(.123,.087,.058)*(.88+grain)+env*.137;
        c+=vec3(.291,.21,.131)*band*(.321+env.g+.394*timber.g);
        #else
        vec3 base=mix(vec3(.054,.047,.042),vec3(.36,.24,.128),brass);
        vec3 c=base+env*env*(.146+.56*brass)+env*.037;
        if(k<.5&&id<24.){
          // Four pitched strands wound around each hanging line. Suppress
          // the twist once the distance between turns shrinks below two pixels.
          float winding=(profile.y+.5)*span*8.3+atan(profile.x,profile.z+.00001)*.63661977;
          float vis=1.-smoothstep(.17,.47,fwidth(winding));
          float twist=cos(6.283185*winding);
          float side=pow(clamp(1.+dot(normalize(v),normal),.0,1.),1.83);
          c*=.93+vis*.27*twist;
          c+=vec3(.173,.146,.116)*(side+.35*vis*max(0.,twist))*(.27+.73*env.g);
        }else{
          vec2 face=profile.xz;
          float radius=length(face);
          float aa=clamp(fwidth(radius),.002,.31);
          vec4 brush=texture2D(uNoise,face*vec2(.122,.246)+.13*id);
          float grain=brush.g-.47+.36*(brush.r-.5);
          float s=abs(profile.y);
          float lip=smoothstep(.36,.48,s)*smoothstep(.86,1.,radius);
          c*=.881+.62*grain+.141*profile.x;
          c+=vec3(.249,.181,.093)*lip*(.44+.67*brass+env.g);
          if(id>26.5){
            // Turned brass cap with a recessed square retaining pin.
            float square=max(abs(face.x),abs(face.y));
            float seat=1.-smoothstep(.329-aa,.329+aa,square);
            float pin=1.-smoothstep(.202-aa,.202+aa,square);
            float ring=1.-smoothstep(.044,.084+aa,abs(radius-.68));
            float shine=exp(-7.*pow(abs(face.y+.47*face.x-.42),2.));
            c*=.79-.75*seat-.64*ring;
            c+=vec3(.46,.357,.207)*(pin+.69*shine*(1.-seat));
            c+=vec3(.171,.129,.082)*smoothstep(.819,.926,radius);
          }
        }
        #endif
        gl_FragColor=vec4(mix(c*(1.-uNight*.77),uInk.rgb,uInk.w),1.);
      }`});
  const rig=new InstancedMesh(new CylinderGeometry(1,1,1,16,1),metal,6*heads.length+4);
  const timber=new ShaderMaterial({defines:{YOKE:1},uniforms:shared,
    vertexShader:metal.vertexShader,fragmentShader:metal.fragmentShader});
  const yoke=new InstancedMesh(new BoxGeometry(1,1,1),timber,4);
  rig.add(yoke);
  rig.frustumCulled=yoke.frustumCulled=false;
  function piece(i,start,end,radius){
    part.position.lerpVectors(start,end,.5);
    axis.copy(end).sub(start);
    part.scale.set(radius,Math.max(.0005,axis.length()),radius);
    part.quaternion.setFromUnitVectors(yAxis,axis.normalize());
    part.updateMatrix();
    rig.setMatrixAt(i,part.matrix);
  }
  function ferrule(i,p,n,at,h,r){
    a.copy(p).addScaledVector(n,at);
    b.copy(p).addScaledVector(n,at+h);
    piece(i,a,b,r);
  }
  const dir=V(),hub=V();
  rig.follow=t=>{
    const wind=smooth(PANORAMA-1,PANORAMA-.754,t);
    const scale=shared.uRoom.value,origin=shared.uOrigin.value;
    hub.set(0,35.63*scale,0).sub(origin);
    ferrule(24,hub,yAxis,-.22*scale,.538*scale,.353*scale);
    ferrule(25,hub,yAxis,.162*scale,.078*scale,.49*scale);
    ferrule(26,hub,yAxis,-.27*scale,.172*scale,.473*scale);
    ferrule(27,hub,yAxis,-.31*scale,.069*scale,.29*scale);
    const cross=Math.hypot(grid.pitch,grid.pitch)*2+.27;
    for(let j=0;j<heads.length;j++){
      const beam=heads[j],i=j*6;
      part.position.copy(hub);part.position.y+=scale*(j<2?.37:-.107);
      part.quaternion.setFromAxisAngle(yAxis,-grid.yaw+Math.PI*.25+(j%2)*Math.PI*.5);
      if(j>=2)part.quaternion.premultiply(lock.swivel);
      part.scale.set(cross*scale,.237*scale,.302*scale);
      part.updateMatrix();yoke.setMatrixAt(j,part.matrix);
      seat.copy(sockets[j]).applyQuaternion(lock.swivel).multiplyScalar(scale).sub(origin);
      tip.copy(localPoint(beam.pose,-beam.long*.5));
      dir.subVectors(seat,tip).normalize();
      tip.lerp(seat,wind).addScaledVector(dir,-wind*.81);
      piece(i,tip,seat,.036);
      ferrule(i+1,tip,dir,-.01,.131,.128);
      ferrule(i+2,tip,dir,.108,.173,.081);
      ferrule(i+3,tip,dir,.262,.04,.084);
      ferrule(i+4,seat,dir,-.235*scale,.31*scale,.131*scale);
      ferrule(i+5,seat,dir,-.293*scale,.091*scale,.092*scale);
    }
    rig.instanceMatrix.needsUpdate=yoke.instanceMatrix.needsUpdate=true;
  };
  return rig;
}
