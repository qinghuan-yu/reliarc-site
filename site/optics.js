import {FIRST_KEY,PANORAMA,UNLATCHED,shots} from './content.js';
import {mouth,compositions} from './slots.js';
import {Vector3, Quaternion, Euler, Matrix4, MathUtils} from './lib/three.module.min.js';

const {clamp, lerp, degToRad} = MathUtils;
export const V = (x=0,y=0,z=0) => new Vector3(x,y,z);
export const Q = () => new Quaternion();
export const sat = t => clamp(t,0,1);
export const smooth = (a,b,x) => {const t = sat((x-a)/(b-a)); return t*t*(3-2*t);};
export const fade = (a,b,c,d,x) => smooth(a,b,x)*(1-smooth(c,d,x));
export const tangent = fov => Math.tan(degToRad(fov*.5));
export const turn = (yaw,pitch,roll) => Q().setFromEuler(new Euler(-pitch,yaw,roll,'YXZ'));
export const apply = (p,pose) => p.clone().applyQuaternion(pose.q).add(pose.p);
export const ray = (x,y,aspect,fov) => V((2*x-1)*aspect*tangent(fov),(1-2*y)*tangent(fov),-1);
export const worldAt = (frame,x,y,depth) => apply(ray(x,y,frame.aspect,frame.fov).multiplyScalar(depth),frame);
export function cameraAt(point, q, depth, x,y,aspect,fov) {
  const offset = ray(x,y,aspect,fov).multiplyScalar(depth).applyQuaternion(q);
  return {p:point.clone().sub(offset), q, aspect, fov};
}
export function project(frame, point) {
  const v = point.clone().sub(frame.p).applyQuaternion(frame.q.clone().invert());
  const d = -v.z, h = 2 * d * tangent(frame.fov);
  return {x:.5+v.x/(h*frame.aspect),y:.5-v.y/h,d};
}
// Reflect both the eye and its local vertical. This preserves handedness
// and roll. A point on the floor now projects to (x, 1-y) in the mirror.
export function mirrorEye(eye,mirror,floorY){
  mirror.projectionMatrix.copy(eye.projectionMatrix);
  mirror.projectionMatrixInverse.copy(eye.projectionMatrixInverse);
  mirror.position.copy(eye.position);
  mirror.position.y=2*floorY-eye.position.y;
  const {x,y,z,w}=eye.quaternion;
  mirror.quaternion.set(-x,y,-z,w);
  mirror.updateMatrixWorld(true);
}
export const localPoint = (pose,half) => apply(V(-half),pose);
// Match the typography's top/bottom composition at the same breakpoint.
export const inPortrait = aspect => Number(aspect<=1.2);
// Length, extension beyond the front face, and mouth position are shared
// with the mechanical layout so the camera tracks the correct metal face.
export {mouth};
export const keyLengths=shots.map(s=>s.long),keyGaps=shots.map(s=>s.gap);
const lockAngles=[1.042,-.688,-.03];
export const displayTilt=turn(...lockAngles).multiply(turn(1.405,-.504,.257).invert());
// The orbit and insertion paths are measured in lock coordinates. The
// enclosing room stays fixed while the suspended carriage changes height.
export function getFrames(aspect,groove,inspect=false) {
  const m=inPortrait(aspect);
  const square=m*smooth(.49,1.14,aspect);
  const cameras=[];
  function at(anchor,yaw,pitch,roll,depth,x,y,fov) {
    cameras.push(cameraAt(anchor,turn(yaw,pitch,roll),depth,x,y,aspect,fov));
  }
  cameras.push({p:V(3.94,1.16,5.52),q:turn(1.983,-.64,-.035),aspect,fov:42});
  at(groove,.71,-.425,.063-.23*m,1.86*(1+.48*m),.51,.49,38);
  const lockDepth=m?14.32*Math.max(1+.46*square,.963/aspect):14.58*Math.max(1,1.56/aspect);
  at(V(),...lockAngles,lockDepth,m?.5:.696,m?.594+.044*square:.59,57);
  for(const s of shots){
    const frame=projectCamera(s,aspect);
    cameras.push(inspect?inspectionLens(frame,s):frame);
  }
  at(V(),.04,1.294,0,14.6,.5,.5,57);
  cameras.joins=cameras.map((_,i)=>i>0 && i<PANORAMA?railJoin(cameras,i):null);
  cameras.flight=mainCamera(cameras,PANORAMA-.56);
  return cameras;
}

export function socketPose(tag){
  const j=tag[1]*2,k=tag[2]*2,a=tag[0];
  const p=a==='x'?V(0,j-2.5,k-1.5):a==='y'?V(j-2.5,0,k-2.5):V(j-1.5,k-1.5,0);
  const q=a==='y'?Q().setFromAxisAngle(V(0,0,1),tag==='y21'?-Math.PI/2:Math.PI/2):
    Q().setFromAxisAngle(V(0,1),a==='z'?Math.PI/2:tag==='x02'?Math.PI:0);
  return {p,q};
}
export const openTip=s=>localPoint(socketPose(s.tag),s.long+s.gap-mouth);

// Each camera is measured from a physical socket, never a chapter number.
// The first six lenses retain their individually composed gates. Spare
// sockets use an axial three-quarter view aligned to their own slide.
export function projectCamera(s,aspect){
  const m=inPortrait(aspect),zoom=Math.max(1,1.52/aspect);
  const square=m*smooth(.49,1.14,aspect);
  const at=(anchor,yaw,pitch,roll,depth,x,y,fov)=>
    cameraAt(anchor,turn(yaw,pitch,roll),depth,x,y,aspect,fov);
  const tip=mouth-s.long-s.gap;
  switch(s.tag){
    case 'y12':return at(V(-.5,-3.45,1.5),-.39,-.81,.79,Math.max(13.1*zoom*(1-.136*m),m*29.2),.61-.119*m+.045*square,.339+.265*m+.004*square,43);
    case 'y21':return at(V(1.5,3.62,-.5),-.69,.95,.847,Math.max(17.8*zoom*(1-.19*m),m*26),.435+.132*m,.51+.074*m+.052*square,42);
    case 'x12':return at(V(tip,-.5,2.5),-.79,-.027,-.018,m?Math.max(22,21.25/aspect-3.2):Math.max(12.69,26.04/aspect),.081+.044*m+.05*square,.609+.014*m+.039*square,20+14*m);
    case 'z10':return m?at(V(.5,-1.5,-tip),.58,.32,-.21,Math.max(34.7,19.3/aspect),.156+.143*square,.785+.058*square,35)
      :at(V(.5,-1.5,-tip),.71,.4,-.196,11.72*zoom,.121,.732,34);
    case 'x02':return m?at(V(-tip,-2.5,2.5),.92,.26,.16,Math.max(34.85,19.7/aspect),.851-.132*square,.784+.06*square,34)
      :at(V(-tip,-2.5,2.5),.94,.332,.253,12.02*zoom,.87,.742,34);
    case 'z22':return m?at(V(2.5,2.5,-tip),-.72,.11,.125,Math.max(27,24/aspect),.862-.107*square,.67+.05*square,36)
      :at(V(2.5,2.5,-tip),-.65,.106,.105,11.54*zoom,.858,.68,37);
  }
  const axis=s.tag[0],head=openTip(s);
  const mount=turn(axis==='x'?-Math.PI/2:0,axis==='y'?-Math.PI/2:0,0);
  const high=s.layout==='high',side=s.layout==='west'?1:-1;
  const angle=side*(.66+.034*(s.id%4));
  const q=mount.multiply(turn(angle,high?.097:.3,-side*(.132+.027*(s.id%3))));
  const depth=axis==='y'?(m?Math.max(24,16.8/aspect):12.8*zoom):m?Math.max(26,19.1/aspect):12.62*zoom;
  return cameraAt(head,q,depth,.5-side*(m?.339-.113*square:.365),
    (high?.64:.748)+m*(.023+.043*square),aspect,axis==='y'?38:42);
}

// Two rails share the same carriage and the same mechanical poses. Drive
// the detail lens independently of how late the tail clears its sleeve.
export function inspectionLens(base,s){
  const {aspect}=base;
  const m=inPortrait(aspect),phone=m*(1-smooth(.5,1.08,aspect));
  const [yaw,pitch,roll,approach,dx,dy]=compositions[s.layout].lens;
  const tip=openTip(s),p=project(base,tip);
  const q=base.q.clone().multiply(turn(yaw,pitch,roll));
  const gain=({below:.075,above:.15,side:.126,west:.077,east:.077,high:.122})[s.layout];
  return cameraAt(tip,q,p.d*(1-approach-phone*gain),p.x+dx*(m?.59:1),
    p.y+dy*(m?.64:1),aspect,base.fov*.885);
}
export function lensAt(frames,detail,t,path,amount,orbit){
  const start=orbit?.frame??mainCamera(frames,t);
  if(!amount)return start;
  const end=path?orbitView(detail,path).frame:mainCamera(detail,t);
  if(amount===1)return end;
  const q=start.q.clone().slerp(end.q,amount);
  const fov=2*MathUtils.radToDeg(Math.atan(1/lerp(lens(start),lens(end),amount)));
  // Interpolating the two eye positions cuts the corner on the inside
  // of the arc. Keep the end's projected centre on its intended path.
  const pivot=V();
  for(let i=0;i<shots.length;i++){
    const w=orbit?.focus[i]??focusAt(t,FIRST_KEY+i);
    if(w)pivot.addScaledVector(openTip(shots[i]),w);
  }
  const a=project(start,pivot),b=project(end,pivot);
  return cameraAt(pivot,q,lerp(a.d,b.d,amount),lerp(a.x,b.x,amount),lerp(a.y,b.y,amount),start.aspect,fov);
}

// The undecorated end of the rising jade is local +X. Look back up the
// shaft, with local +Z to the reader's right and +Y down the page. Keep the
// point at the root on a continuous sightline, including on the way back.
const underside=Q().setFromAxisAngle(V(1,0,1).normalize(),Math.PI);
export function undersideLens(start,beam,amount,x=0,y=0){
  if(!amount)return start;
  const {pose,long}=beam,{aspect}=start;
  const root=localPoint(pose,-long*.5);
  const a=project(start,root);
  const narrow=1-smooth(.72,1.27,aspect);
  const end=pose.q.clone().multiply(underside).multiply(turn(.435-.123*narrow+x*.055,.264-y*.05,-.109+.039*narrow));
  const q=start.q.clone();
  if(beam.pull)q.slerp(end,amount);
  else {
    // The released keys are viewed almost end-on. Choose the same side
    // of the half-turn even when a small pointer shift takes it past pi.
    const delta=start.q.clone().invert().multiply(end);
    const sign=delta.y>delta.x?1:-1;
    const axis=V(delta.x,delta.y,delta.z).normalize();
    q.multiply(Q().setFromAxisAngle(axis,sign*2*Math.acos(sign*delta.w)*amount));
    // Skirt the two adjacent pieces that hang beside the outer galleries.
    const arc=Math.sin(Math.PI*amount);
    if(beam.tag==='y02'&&!inPortrait(aspect))q.multiply(turn(.45*arc,-.43*arc,0));
    if(beam.tag==='y21'&&inPortrait(aspect)){
      const swing=arc*smooth(.55,.9,aspect);
      q.multiply(turn(.49*swing,-.11*swing,0));
    }
  }
  const depth=1.96,fill=Math.min(.779,.86*aspect);
  const halfField=.469/(depth*fill);
  const fov=2*MathUtils.radToDeg(Math.atan(lerp(tangent(start.fov),halfField,amount)));
  const approach=amount+.81*amount*(1-amount);
  const d=a.d*(depth/a.d)**approach;
  const landing=.5-Math.min(.079,.119/aspect)+.041*narrow;
  return cameraAt(root,q,d,lerp(a.x,landing,amount),lerp(a.y,.535,amount),aspect,fov);
}

const clearances=[0,0,1,...shots.map(s=>s.arc)];
// The upper ledge intrudes into the well. Ease inward during the lift,
// leaving more room on the underside routes that swing up past it.
const last=shots.at(-1);
clearances[PANORAMA-1]=last.tag==='z22'?last.arc:last.tag[0]==='y'?-5.3:-2.85;
// A curved rail stays outside the occupied volume, especially while moving
// from the underside of the first piece to the top of the second.
function rail(frames,t) {
  const i=clamp(Math.floor(t),0,PANORAMA-1), a=frames[i], b=frames[i+1], f=t-i;
  if(f===0)return a;
  if(f===1)return b;
  const {aspect}=a;
  let fov=2*MathUtils.radToDeg(Math.atan(1/lerp(1/tangent(a.fov),1/tangent(b.fov),f)));
  const q=a.q.clone().slerp(b.q,i===0?f*(1.69-.69*f):f);
  if(i===0){
    const p=a.p.clone().lerp(b.p,f*(1.76-.76*f));
    p.z+=.14*Math.sin(f*Math.PI);
    return {p,q,aspect,fov};
  }
  if(i===1){
    const near=ray(.51,.49,aspect,a.fov).multiplyScalar(1.86*(1+.48*inPortrait(aspect)));
    const pivot=apply(near,a);
    const far=V().sub(b.p).applyQuaternion(b.q.clone().invert());
    const pull=smooth(.21,1,f);
    pivot.applyQuaternion(Q().slerp(displayTilt,pull)).multiplyScalar(1-pull);
    const v=near.lerp(far,(Math.pow(5,f)-1)/4);
    return {p:pivot.sub(v.applyQuaternion(q)),q,aspect,fov};
  }
  const localA=a.p.clone().applyQuaternion(a.q.clone().invert());
  const localB=b.p.clone().applyQuaternion(b.q.clone().invert());
  const v=localA.lerp(localB,f);
  v.z+=Math.sin(f*Math.PI)*clearances[i];
  if(i===PANORAMA-1){
    const m=inPortrait(aspect),sweep=smooth(.006,.388,f)*(1-smooth(.446,.972,f));
    const tilt=smooth(.17,.63,f)*(1-smooth(.71,.997,f));
    fov=2*MathUtils.radToDeg(Math.atan(tangent(fov)*(1+(.412-.132*m)*sweep)));
    v.y-=tilt*m*3.4;
    v.x+=sweep*(1.83-.56*m);
    q.multiply(turn(.084*Math.sin(Math.PI*f),.083*Math.sin(Math.PI*f),-.203*Math.sin(Math.PI*f)));
  }
  return {p:v.applyQuaternion(q),q,aspect,fov};
}

// Match the incoming and outgoing tangents without rounding away the shot
// itself. Camera-space translation keeps the same subject in frame during
// an orbit, and inverse field of view interpolates the actual focal length.
const carriage=f=>f.p.clone().applyQuaternion(f.q.clone().invert());
const lens=f=>1/tangent(f.fov);
function railJoin(frames,i){
  const h=.00001;
  return lensJoin(rail(frames,i-h),frames[i],rail(frames,i+h),h);
}
function lensJoin(a,b,c,h){
  const offset=carriage(a).add(carriage(c)).addScaledVector(carriage(b),-2).multiplyScalar(.5/h);
  const delta=f=>{
    const q=b.q.clone().invert().multiply(f.q);
    return V(q.x,q.y,q.z).multiplyScalar(q.w>=0?1:-1);
  };
  const angle=delta(a).add(delta(c)).multiplyScalar(1/h);
  const rate=angle.length();
  const zoom=(lens(a)+lens(c)-2*lens(b))*.5/h;
  return {offset,axis:angle.normalize(),rate,zoom};
}
function bend(frame,joint,weight){
  const local=carriage(frame).addScaledVector(joint.offset,weight);
  const q=frame.q.clone().multiply(Q().setFromAxisAngle(joint.axis,joint.rate*weight));
  const fov=2*MathUtils.radToDeg(Math.atan(1/(lens(frame)+weight*joint.zoom)));
  return {p:local.applyQuaternion(q),q,aspect:frame.aspect,fov};
}
export function mainCamera(frames,t) {
  const frame=rail(frames,t),k=Math.round(t);
  const d=Math.abs(t-k),span=k===1?.106:.224;
  const joint=frames.joins?.[k];
  if(!joint||!d||d>=span)return frame;
  return bend(frame,joint,-d*(1-d/span)**2);
}

// Width and height scale together once at layout, never while travelling.
// The camera on a narrow screen has to pull back to fit the long drawers.
export function roomScale(aspect){
  return inPortrait(aspect)?Math.max(2.048,1.304/aspect):Math.max(1.196,1.91/aspect);
}
const heights=[23.83,23.83,23.83,...shots.map(s=>
  !s.custom&&s.tag[0]==='y'?23.5:({below:21.8,above:13.2,side:16.5,west:13.8,east:13.3,high:12.6})[s.layout]
)];
export function carriageAt(t,aspect){
  const scale=roomScale(aspect),i=clamp(Math.floor(t),0,PANORAMA-1),u=t-i;
  const h=j=>j===PANORAMA?33.5-14.6*Math.sin(1.294)/scale:heights[j];
  const a=h(i),b=h(i+1);
  const start=i>1?.5*(b-h(i-1)):0;
  const end=i>0&&i<PANORAMA-1?.5*(h(i+2)-a):0;
  const y=lerp(a,b,u*u*(3-2*u))+u*(1-u)*((1-u)*start-u*end);
  // On a narrow screen the longer orbit comes close to the third
  // gallery. Lift through the well first, then move out over the parapet.
  const z=(8.25*scale-14.6*Math.cos(1.294))*smooth(PANORAMA-1+.24*inPortrait(aspect),PANORAMA,t);
  return V(0,y*scale,z);
}

// The normal, one-step rail and a jump share the exact same endpoints.
// Use these envelopes to sample a partially open drawer on interruption.
export const extensionAt=(t,k)=>t>=UNLATCHED?0:fade(k-.88,k-.04,k+.022,k+.84,Math.min(t,PANORAMA-1));
export const focusAt=(t,k)=>fade(k-.64,k,k,Math.min(k+.62,UNLATCHED),t);
const bridgeStop=FIRST_KEY+shots.findIndex(s=>s.id===0);
export const bridgeAt=t=>fade(bridgeStop-.24,bridgeStop,bridgeStop+.15,bridgeStop+.57,t);
const keyStops=keyLengths.map((_,i)=>FIRST_KEY+i);
function railSample(frames,t,latch=1){
  let frame=mainCamera(frames,t);
  // A closed latch needs no reading margin. Centre the assembled lock
  // until the release rail takes over and all trajectories coincide.
  if(latch<1&&t>=PANORAMA-1&&t<UNLATCHED){
    const v=carriage(frame),strength=(1-latch)*(1-smooth(PANORAMA-1,UNLATCHED,t));
    v.x*=1-.94*strength;v.y*=1-.74*strength;
    frame={...frame,p:v.applyQuaternion(frame.q)};
  }
  const weight=k=>k===PANORAMA-1&&t>=k?latch:1;
  return {frame,origin:carriageAt(t,frame.aspect),
    pulls:keyStops.map(k=>extensionAt(t,k)*weight(k)),focus:keyStops.map(k=>focusAt(t,k)*weight(k)),
    bridge:bridgeAt(t),tilt:fade(1.21,2,2,3,t),sway:fade(1.35,2,2,2.95,t)};
}

function orbitCamera(a,b,mix){
  const {aspect}=a;
  const q=a.q.clone().slerp(b.q,mix);
  const v=carriage(a).lerp(carriage(b),mix);
  // Give the tips room to pass while keeping the optical axis on the lock.
  const arc=Math.sin(Math.PI*mix);
  v.x*=1-.32*arc;v.y*=1-.25*arc;
  v.z+=1.94*arc*sat((19*roomScale(aspect)-v.z)/3);
  const fov=2*MathUtils.radToDeg(Math.atan(1/lerp(lens(a),lens(b),mix)));
  return {p:v.applyQuaternion(q),q,aspect,fov};
}

// At either through-stop the authored rail must keep its tangent. Put
// the whole correction on the orbit side of the join, in orbit time.
function orbitJoin(frames,path,at,edge,other){
  const h=.00001,sign=at===FIRST_KEY-1?-1:1;
  const outer=railSample(frames,at+sign*path.length*h,path.latch);
  const inner=orbitCamera(edge.frame,other.frame,h);
  const joint=lensJoin(outer.frame,edge.frame,inner,h);
  joint.shift=outer.origin.sub(edge.origin).multiplyScalar(.5/h)
    .addScaledVector(other.origin,.5).addScaledVector(edge.origin,-.5);
  return joint;
}

// A redirected orbit starts at the last pose, including its partial
// extensions. Resolve each endpoint once per aspect so a resize in
// mid-air still uses the right gate. No skipped key participates.
const orbits=new WeakMap();
export function orbitView(frames,path,mix=path.mix){
  const {from,to,previous,latch}=path;
  if(path.retrace)return orbitView(frames,previous,(1-mix)*previous.mix);
  if(path.release)return railSample(frames,path.release,latch);
  if(!orbits.has(frames))orbits.set(frames,new WeakMap());
  const cache=orbits.get(frames);
  let route=cache.get(path);
  if(!route){
    const a=previous?orbitView(frames,previous):railSample(frames,from,latch);
    const end=railSample(frames,to,latch);
    route={a,end,
      entry:path.lead&&orbitJoin(frames,path,from,a,end),
      exit:path.tail&&orbitJoin(frames,path,to,end,a)};
    cache.set(path,route);
  }
  const {a,end}=route;
  if(mix===0)return a;
  if(mix===1)return end;
  let frame=orbitCamera(a.frame,end.frame,mix);
  const origin=a.origin.clone().lerp(end.origin,mix);
  const joint=mix<.5?route.entry:route.exit,d=Math.min(mix,1-mix);
  if(joint&&d<.18){
    const weight=-2*d*(1-d/.18)**2;
    frame=bend(frame,joint,weight);
    origin.addScaledVector(joint.shift,weight);
  }
  const shut=1-smooth(.008,.603,mix),open=smooth(.397,.992,mix);
  const move=(amount,target)=>target?lerp(amount,target,open):amount*shut;
  const tilt=smooth(0,1,mix);
  return {frame,origin,
    pulls:a.pulls.map((v,i)=>move(v,end.pulls[i])),
    focus:a.focus.map((v,i)=>move(v,end.focus[i])),
    bridge:move(a.bridge,end.bridge),tilt:lerp(a.tilt,end.tilt,tilt),sway:lerp(a.sway,end.sway,tilt)};
}

// Unproject two art-direction points onto a rigid bar of known length. The
// second point lies on its own view ray and on a sphere around the first.
function endpoints(coords,depth,length,aspect,fov,cap=.12) {
  const [x,y,u,v] = coords;
  const a = ray(x,y,aspect,fov), b = ray(u,v,aspect,fov);
  const cos = a.dot(b)/b.lengthSq();
  const span = a.clone().addScaledVector(b,-cos).length();
  const cot=a.dot(b)/Math.max(.001,a.clone().cross(b).length());
  const axial=length*(Math.sqrt(1-cap*cap)*cot-cap)/a.length();
  const d = Math.min(depth,.979*length/Math.max(.01,span),Math.max(axial,length*.37));
  const head = a.multiplyScalar(d);
  const tail = b.multiplyScalar(cos*d+Math.sqrt(Math.max(0,length*length-(span*d)**2)/b.lengthSq()));
  return {head,tail};
}
function align(head,tail,twist) {
  const x=tail.clone().sub(head).normalize();
  const z=head.clone().negate().normalize();
  const y=z.clone().cross(x).normalize();
  z.crossVectors(x,y);
  return Q().setFromRotationMatrix(new Matrix4().makeBasis(x,y,z))
    .multiply(Q().setFromAxisAngle(V(1),twist));
}
export function arrange(frame,coords,width,length,twist=0) {
  const depth = 1/(width*frame.aspect*2*tangent(frame.fov));
  const {head,tail}=endpoints(coords,depth,length,frame.aspect,frame.fov);
  return {
    p:apply(head.clone().lerp(tail,.5),frame),
    q:frame.q.clone().multiply(align(head,tail,twist))
  };
}

const closeups = [
  [.161,.329,.571,.682,.132],
  [.178,.69,.548,.214,.144],
  [.835,.338,.4,.658,.126],
  [.806,.7,.48,.192,.145],
];
const mobileCloseups = [
  [.215,.172,.78,.524,.215],
  [.234,.54,.748,.147,.216],
  [.779,.181,.204,.54,.214],
  [.778,.546,.277,.15,.227],
];

// Place the camera, not the subject. The same head coordinate is in world
// space from pointer-down to arrival. The orientation, range and lateral
// position all change. Re-evaluation at any progress retraces the same rail.
export function focusCamera(base,pose,length,index,progress) {
  if(progress<=0) return base;
  const {aspect,fov}=base;
  const head=localPoint(pose,length*.5);
  const projected=project(base,head);
  const widthBlend=inPortrait(aspect);
  const target=closeups[index].map((x,i)=>lerp(x,mobileCloseups[index][i],widthBlend));
  const tablet=widthBlend*smooth(.53,1.16,aspect);
  target[1]+=tablet*(index%2?-.071:.097);
  target[3]+=tablet*(index%2?.088:-.055);
  const lift=widthBlend*smooth(.49,.67,aspect)*(1-smooth(.71,1.16,aspect));
  target[index%2?1:3]-=.027*lift;
  target[4]-=.054*tablet;
  // Keep the gilded ends clear of the masthead and lower caption on a
  // near-square display. The extra space matters for the shorter tenons.
  const inset=widthBlend*smooth(.79,1.2,aspect);
  target[0]=lerp(target[0],.5,.101*inset);
  target[2]=lerp(target[2],.5,.125*inset);
  target[4]-=.009*inset;
  if(aspect>1.79){
    const scale=1.79/aspect;
    const x0=target[0];
    target[0]=lerp(.5,x0,Math.min(1,2.18/aspect));
    target[2]=target[0]+(target[2]-x0)*scale;
    target[4]*=scale;
  }
  const wanted=1/(target[4]*aspect*2*tangent(fov));
  const end=endpoints(target,wanted,length,aspect,fov,lerp([.41,.39,.32,.45][index],.44,widthBlend));
  const axisWorld=V(1).applyQuaternion(pose.q);
  const axisView=axisWorld.clone().applyQuaternion(base.q.clone().invert());
  const az=Q().setFromUnitVectors(end.tail.clone().sub(end.head).normalize(),axisView);
  const rot=base.q.clone().multiply(az);
  const q=base.q.clone().slerp(rot,progress);
  const dist=projected.d*Math.pow(-end.head.z/projected.d,progress);
  const x=lerp(projected.x,target[0],progress);
  const y=lerp(projected.y,target[1],progress)+Math.sin(Math.PI*progress)*.018;
  // Approach on the sightline to the centre, not the tip. Defer the
  // short orbital move until the eye has cleared the foreground pieces.
  const magnification=projected.d/-end.head.z;
  const near=magnification>1.001?(projected.d/dist-1)/(magnification-1):progress;
  const arc=lerp(progress,near*near,smooth(1.25,4.,magnification));
  const from=pose.p.clone().sub(base.p).normalize();
  const to=end.head.clone().add(end.tail).normalize().applyQuaternion(rot);
  const look=from.clone().applyQuaternion(Q().slerp(Q().setFromUnitVectors(from,to),arc));
  const aimed=ray(x,y,aspect,fov).applyQuaternion(q);
  // Intersect the sightline with a sphere around the head. This preserves
  // the exponential change of image scale even when rolling the camera.
  const half=axisWorld.multiplyScalar(length*.5);
  const axial=look.dot(half);
  const radius=axial+Math.sqrt(Math.max(0,aimed.lengthSq()*dist*dist+axial*axial-half.lengthSq()));
  const p=pose.p.clone().addScaledVector(look,-radius);
  q.premultiply(Q().setFromUnitVectors(aimed.normalize(),head.sub(p).normalize()));
  return {p,q,aspect,fov};
}

// Centre of the near face, centre of the far face, projected width. These
// are camera-composition constraints, not hit boxes.
export const hallArrangement = [
  [.104,.218,.285,.354,.051],
  [.109,.802,.316,.638,.085],
  [.9,.315,.706,.448,.068],
  [.32,.436,.391,.533,.037],
  [.638,.217,.517,.321,.034],
  [.445,.774,.571,.658,.044],
  [.876,.801,.71,.641,.061],
  [.069,.434,.127,.487,.019],
  [.226,.145,.286,.236,.017],
  [.349,.125,.382,.19,.011],
  [.36,.262,.417,.32,.018],
  [.749,.222,.699,.302,.014],
  [.63,.389,.574,.454,.015],
  [.302,.853,.353,.764,.013],
  [.615,.785,.665,.856,.018],
  [.718,.167,.795,.177,.016],
  [.376,.661,.41,.719,.009],
  [.568,.854,.51,.923,.009],
  [.366,.86,.416,.919,.007],
  [.523,.097,.574,.134,.006],
  [.457,.136,.488,.203,.006],
  [.07,.525,.129,.589,.018],
  [.48,.425,.417,.386,.006],
  [.666,.105,.716,.128,.0068],
  [.942,.5,.862,.551,.007],
  [.18,.464,.236,.412,.01],
  [.58,.578,.638,.545,.014]
];
const narrowHall=[
  [.106,.185,.39,.318,.083],
  [.128,.817,.384,.692,.126],
  [.891,.358,.61,.47,.107],
  [.128,.448,.364,.543,.068],
  [.753,.166,.53,.257,.074],
  [.431,.638,.62,.549,.065],
  [.868,.83,.647,.698,.114],
  [.082,.56,.212,.62,.033],
  [.315,.132,.42,.168,.034],
  [.45,.37,.358,.418,.026],
  [.507,.468,.407,.509,.031],
  [.929,.18,.845,.225,.025],
  [.561,.308,.64,.351,.023],
  [.501,.727,.563,.668,.021],
  [.76,.613,.85,.567,.031],
  [.44,.211,.328,.231,.016],
  [.444,.108,.493,.069,.018],
  [.576,.102,.542,.154,.017],
  [.215,.369,.309,.364,.016],
  [.683,.869,.58,.883,.013],
  [.823,.234,.743,.269,.011],
  [.33,.862,.406,.811,.012],
  [.546,.841,.463,.887,.013],
  [.349,.602,.241,.656,.017],
  [.898,.465,.828,.523,.022],
  [.089,.306,.131,.348,.017],
  [.918,.704,.83,.659,.026]
];
export function hallLayout(i,m,aspect) {
  const r=hallArrangement[i].map((x,j)=>lerp(x,narrowHall[i][j],m));
  const limit=m?.91:2.18;
  if(aspect>limit){
    const scale=limit/aspect;
    r[0]=.5+(r[0]-.5)*scale;r[2]=.5+(r[2]-.5)*scale;r[4]*=scale;
  }
  return r;
}
