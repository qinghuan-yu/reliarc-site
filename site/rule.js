import * as T from './lib/three.module.min.js';
import {contour,extrude} from './joinery.js';
import {V,worldAt,project,localPoint,smooth,tangent} from './optics.js';
import {ruleMetal} from './rule-metal.js';
import {makeLeader} from './rule-silk.js';

// Dimensions below are thousandths of a ruler. Batch each rigid assembly
// once. The plane at the sleeve mouth only clips the rod and its carriage.
function casting(material,part=0){
  const xyz=[],normals=[],stock=[],indices=[];
  function add(geo,metal,x=0,y=0,z=0){
    const {position,normal}=geo.attributes;
    const start=xyz.length/3;
    for(let i=0;i<position.count;i++){
      xyz.push(position.getX(i)+x,position.getY(i)+y,position.getZ(i)+z);
      normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
      stock.push(metal,part);
    }
    for(const i of geo.index.array)indices.push(start+i);
  }
  function rectangle(w,h,b,hole=false){
    const x=w/2-b,y=h/2-b;
    const p=[[-x,-y],[-x,y],[x,y],[x,-y]];
    return contour(hole?p.reverse():p,hole,Math.min(b*1.3,x*.34,y*.34));
  }
  function block(metal,x,y,z,w,h,d,b=2){
    add(extrude(rectangle(w,h,b),d,b,2),metal,x,y,z);
  }
  function pin(x,y,z,r){
    add(new T.CylinderGeometry(r*1.27,r*1.31,3,20).rotateX(Math.PI/2),0,x,y,z);
    add(new T.SphereGeometry(r,20,8).scale(1,1,.47),2,x,y,z+1.5);
  }
  function finish(){
    const g=new T.BufferGeometry();
    g.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
    g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
    g.setAttribute('stock',new T.Float32BufferAttribute(stock,2));
    g.setIndex(indices);
    return new T.Mesh(g,material);
  }
  return {add,block,rectangle,pin,finish};
}

function sleeve(material,sign){
  const {add,block,pin,finish}=casting(material);
  block(10,sign*440,-20,0,75,247,116,7);
  for(const [x,w,m] of [[406,9,2],[418,4,0],[462,4,0],[474,9,2]])
    block(m,sign*x,-20,0,w,251,120,1.5);
  for(const y of [77,-111])pin(sign*440,y,58,10);
  block(3,sign*479,0,0,20,50,55,4);
  add(new T.TorusGeometry(22,6.7,10,36),2,sign*501,0,0);
  return finish();
}

function shaft(material){
  const {block,finish}=casting(material,1);
  block(0,0,-20,-5,838,230,94,8);
  block(1,0,2,43,824,153,12,3);
  block(9,0,-104,45,824,65,13,2);
  for(const [y,h,z,d,m] of [[89,17,4,99,3],[96,5,8,98,2],[77,6,49,9,2],
      [-70,5,48,11,2],[-137,9,2,105,3],[-135,4,51,8,2]]){
    block(m,0,y,z,826,h,d,Math.min(2.8,h*.3));
  }
  // Recessed mortise along the back, where the constraint is stowed.
  block(5,0,96,-13,817,7,41,2.4);
  block(3,0,96,-29,820,8,6,1.7);
  return finish();
}

function carriage(material){
  const {add,block,pin,finish}=casting(material,2);
  for(const sign of [-1,1]){
    block(14,sign*70,3,88,20,156,20,4);
    block(12,sign*69,4,100,14,116,10,3);
    block(2,sign*60,5,100,4,130,6,1.6);
    block(2,sign*80,5,100,4,130,6,1.6);
  }
  block(14,0,105,-2,163,21,97,5);
  for(let i=-4;i<=4;i++)block(3,15*i,116,-2,7,6,66,2);
  block(2,0,87,97,169,43,27,4);
  block(12,0,92,112,148,39,14,5);
  block(2,0,-62,89,168,11,19,3);
  for(const sign of [-1,1]){
    pin(sign*64,89,118,6.2);
    pin(sign*70,-62,101,5.5);
  }
  // The pointed shoe and the coloured insert follow the same major tick.
  add(extrude(contour([[-28,76],[0,44],[28,76],[28,93],[-28,93]],false,2),13,2.5),15,0,0,115);
  add(extrude(contour([[-12,79],[0,58],[12,79],[0,91]],false,1.2),5,1.4),6,0,0,122);
  return finish();
}

function stop(material){
  const {add,block,rectangle,pin,finish}=casting(material);
  // An actual pierced tongue. The number behind the crossbar remains
  // legible in shadow after the plate occupies the last graduation.
  const tongue=contour([[-76,-46],[-76,-238],[-55,-264],[55,-264],[76,-238],[76,-46]],false,6);
  tongue.holes.push(contour([[-55,-244],[55,-244],[55,-135],[-55,-135]],true,5));
  add(extrude(tongue,15,3.5),7);
  add(extrude(rectangle(152,19,3),13,3).rotateZ(.604),7,0,-191,7);
  for(const sign of [-1,1]){
    block(2,sign*66,-148,8,4,167,5,1.4);
    pin(sign*49,-100,9,6);
  }
  block(3,0,0,-6,366,122,27,7);
  block(8,0,0,10,352,108,16,4);
  block(2,0,60,-3,319,5,23,1.7);
  block(7,0,-63,0,206,13,22,3.6);
  return finish();
}

export function makeRule(shared){
  const metal=ruleMetal(shared),u=metal.uniforms;
  const group=new T.Group(),slide=new T.Group();
  const carriageMesh=carriage(metal),gate=stop(metal);
  slide.add(shaft(metal),sleeve(metal,1),carriageMesh,gate);
  group.add(sleeve(metal,-1),slide);
  group.visible=false;
  const silk=makeLeader(shared);
  const eyelet=V(),pivot=V(),axis=V(),tilt=new T.Euler();
  const lerp=T.MathUtils.lerp;
  function pose(frame,beam,study,mouseX,mouseY){
    group.visible=silk.visible=false;
    if(!study?.thread)return;
    const {layout,extend,thread,index,lift,down,impact,time,over}=study;
    const {x,y,width,rightEye}=layout;
    const tip=project(frame,localPoint(beam.pose,beam.long/2+.042));
    const direction=rightEye?1:-1;
    const depth=tip.d*.31;
    const span=2*tangent(frame.fov),gateX=span*frame.aspect;
    const enter=smooth(.04,.96,time)*(1-study.withdraw);
    const reach=smooth(.04,1,thread);
    const bob=.016*Math.sin(Math.PI*enter);
    const endX=x+width*.501*direction;
    const point=worldAt(frame,lerp(tip.x,endX,reach),lerp(tip.y,y-.021*width*frame.aspect*direction,reach)-bob,
      lerp(tip.d-.01,depth,reach));
    const slip=-808*(1-extend);
    slide.position.x=slip;
    u.uSleeve.value=-403-slip;
    u.uCursor.value=carriageMesh.position.x=(-300+index*200)*(1-.045*gateX*width);
    u.uIndex.value=Math.round(index);
    u.uCatch.value=impact;
    u.uOver.value=over;
    gate.visible=lift>0;
    gate.rotation.x=1.51*(1-smooth(.02,.78,lift));
    gate.position.set(300,-25+425*lift-(202*down+1.4*impact)*lift,
      -126+189*smooth(.83,.995,lift));
    u.uBlade.value=lift>.7?gate.position.y-267:500;

    // The eyelet is the pivot, not the centre of the dial. As the bar
    // telescopes out of its sleeve, the silk stays tied to the same eye.
    const mobile=frame.aspect<=1.2;
    const seated=smooth(.53,1.8,time)*(1-study.withdraw);
    const yaw=Math.atan((.5-x)*gateX)+.052+mouseX*.072;
    tilt.set(.137+Math.atan((.5-y)*span)+mouseY*.076-.44*(1-seated),
      yaw+.41*direction*(1-seated),.042+.009*mouseY-.163*(1-seated)*direction,'YXZ');
    group.quaternion.setFromEuler(tilt);
    axis.set(1,0,0).applyQuaternion(group.quaternion);
    const far=(x-.501*width*direction-.5)*gateX;
    const scale=depth*gateX*width*.001/Math.max(.78,axis.x+far*axis.z);
    group.quaternion.premultiply(frame.q);
    group.scale.setScalar(scale*enter);
    eyelet.set(direction*501+(rightEye?slip:0),0,0);
    pivot.copy(eyelet).multiplyScalar(group.scale.x).applyQuaternion(group.quaternion);
    group.position.copy(point).sub(pivot);
    group.visible=enter>.002;
    // Tie to the near edge of the ring, not its empty centre.
    pivot.set(direction*(mobile?11:22),mobile?-direction*19:0,4)
      .applyQuaternion(group.quaternion).multiplyScalar(group.scale.x);
    silk.tie(tip,project(frame,point.add(pivot)),direction,mobile,study);
  }
  return {group,silk,pose};
}
