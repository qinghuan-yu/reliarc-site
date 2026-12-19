import {releaseTrack,release} from './release.js';
import * as T from './lib/three.module.min.js';
import {V,Q,apply,socketPose,arrange,inPortrait,hallLayout,smooth,fade,displayTilt,roomScale,extensionAt} from './optics.js';
import {PANORAMA,FIRST_KEY,shots} from './content.js';
import {sockets,mouth} from './slots.js';
import {createFinish,grooveAt,wireAt,wireRelief,inlayFinish} from './metal.js';
import {makeProjection} from './inscription.js';

const half=.469, bevel=.022;
const quarter=Math.PI/2;

// X, Y, Z beams occupy alternating lanes. No two orthogonal shafts share
// the same lane on their common transverse axis.
export function lattice() {
  return sockets.map(({tag,id,kind,long,head,custom,stroke,gap,jade})=>{
    const {p:seat,q}=socketPose(tag);
    const p=V(-head+long*.5).applyQuaternion(q).add(seat);
    const key=shots.findIndex(s=>s.id===id),slot=key>=0;
    const back=custom?3.765-(long-head):0;
    return {tag,p,q,seat,head,kind,key,slot,custom,socket:mouth,long,back,id,
      jade,stroke,gap};
  });
}

// Round the corners along the outline and bevel both side faces. All cuts
// go through the width of the timber. Each face has actual depth and edges.
function contour(points,hole=false,radius=.022) {
  const path=hole?new T.Path():new T.Shape();
  points.forEach(([x,y],i)=>{
    const [px,py]=points[(i+points.length-1)%points.length];
    const [nx,ny]=points[(i+1)%points.length];
    const x0=x+Math.sign(px-x)*radius, y0=y+Math.sign(py-y)*radius;
    if(!i) path.moveTo(x0,y0); else path.lineTo(x0,y0);
    path.quadraticCurveTo(x,y,x+Math.sign(nx-x)*radius,y+Math.sign(ny-y)*radius);
  });
  path.closePath();
  return path;
}
function extrude(path,thickness,b=bevel,rounds=3) {
  const depth=thickness-2*b;
  const geom=new T.ExtrudeGeometry(path,{
    steps:1,curveSegments:rounds,depth,bevelEnabled:true,
    bevelThickness:b,bevelSize:b,bevelSegments:rounds
  });
  geom.translate(0,0,-depth*.5);
  // Average coincident face normals only across the bevel strip. The wide
  // regions keep flat normals, so reflections don't bulge like inflated bars.
  const positions=geom.attributes.position, normals=geom.attributes.normal;
  const buckets=new Map(),indices=[],points=[],units=[];
  const position=V(),n=V();
  for(let i=0;i<positions.count;i++){
    position.fromBufferAttribute(positions,i);
    n.fromBufferAttribute(normals,i);
    const key=Math.round(position.x*1e5)+','+Math.round(position.y*1e5)+','+Math.round(position.z*1e5);
    let total=buckets.get(key);
    if(!total){
      total={index:buckets.size,sum:V(),flat:null};
      buckets.set(key,total);points.push(position.x,position.y,position.z);
    }
    if(Math.max(Math.abs(n.x),Math.abs(n.y),Math.abs(n.z))>.999999)total.flat=n.clone();
    total.sum.add(n);indices.push(total.index);
  }
  for(const {sum,flat} of buckets.values()){
    const v=flat||sum.normalize();
    units.push(v.x,v.y,v.z);
  }
  // Texture mapping is in solid coordinates. Once the bevel is smoothed
  // its shared vertices can be reused in every depth, mirror and colour pass.
  const model=new T.BufferGeometry();
  model.setAttribute('position',new T.Float32BufferAttribute(points,3));
  model.setAttribute('normal',new T.Float32BufferAttribute(units,3));
  model.setIndex(indices);
  return model;
}
function outline(h,r,reverse=false) {
  const pts=[[-h,-h],[-h,h],[h,h],[h,-h]];
  return contour(reverse?pts.reverse():pts,reverse,r);
}
function collar(outer,inner,depth,b=.009){
  const path=outline(outer-b,.019);
  if(inner) path.holes.push(outline(inner+b,.009,true));
  const g=extrude(path,depth,b);
  return g.rotateY(quarter);
}
export const cutsByStyle=[
    [[-.58,.77,.48],[1.18,.63,.34]],
    [[-.91,.67,.39],[.62,.81,.53],[1.87,.48,.22]],
    [[-.07,.98,.325]],
    [[.20,.95,.402],[1.45,.57,.39]],
    [[-1.89,.78,.45],[-.43,.83,.33]]
];
function plank(length,cuts,bore,jade) {
  // A softened lapidary bevel catches the skylight on the solid jade.
  // Timber keeps the narrower arris of the individual mortises.
  const edge=jade?.043:bevel;
  const e=half-edge, x=length*.5-edge;
  const start=-x+(bore?.34:0),end=x;
  const path=[[start,-e],[start,e]];
  for(const [at,w,h] of cuts){
    const a=at-w*.5+edge,b=at+w*.5-edge;
    path.push([a,e],[a,e-h],[b,e-h],[b,e]);
  }
  path.push([end,e],[end,-e]);
  return extrude(contour(path,false,edge),half*2,edge,jade?4:3);
}

const twists=[2.39,.67,2.47,-1.08,.3,-.57,-.58,2.96,.6,.49,2.88,2.69,.42,2.3,.71,-.5];
export function makeLock(uniforms) {
  const group=new T.Group();
  const common={stud:collar(.15,0,.056,.009), plate:collar(.171,0,.012,.003),
    seal:collar(.451,0,.046,.008),jadeRing:collar(half,.197,.357,.012),
    lip:collar(.214,.168,.039,.006), inset:collar(.18,.165,.299,.004),
    core:collar(.177,0,.024,.004), body:collar(.465,.439,.62,.005),
    seat:collar(.502,.452,.06,.008), recessed:collar(.465,.427,.06,.006),
    inner:collar(.46,.437,.46,.006),
    base:collar(.455,0,.074,.007),rail:collar(.148,0,1,.006)};
  const data=lattice();
  let projection;
  const beams=data.map(b=>{
    const part=new T.Group();group.add(part);
    const cuts=cutsByStyle[b.tag==='x22'?4:b.custom?b.id%4:b.kind];
    const mat=createFinish(uniforms,b,cuts);
    const head=-b.long*.5;
    function add(parent,geo,mat,x=0,y=0,z=0){
      const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.userData.index=b.id;
      parent.add(mesh);return mesh;
    }
    const bore=b.kind===3||b.tag==='z10';
    const model=add(part,plank(b.long,cuts,bore,b.jade),mat.shaft);
    const stud=side=>{
      const face=side*b.long*.5;
      add(part,common.plate,mat.inside,face+side*.003);
      add(part,common.stud,mat.gold,face+side*.009);
    };
    if(b.tag==='x22'){
      add(part,wireRelief(half),inlayFinish(uniforms,mat.vars.uChosen));
      if(uniforms.uInscription){
        projection=makeProjection(uniforms,half,wireAt);
        part.add(projection);
      }
    }
    if(bore) {
      add(part,common.jadeRing,mat.ring,head+.172);
      add(part,common.lip,mat.gold,head-.001);
      add(part,common.inset,mat.ochre,head+.164);
      add(part,common.core,mat.inside,head+.312);
    }else if(b.tag==='y21')add(part,common.seal,mat.seal,head-.018);
    else if(!b.jade)stud(-1);
    if(!b.jade)stud(1);
    let hull=null;
    if(b.slot){
      hull=new T.Group();group.add(hull);
      hull.position.copy(b.seat); hull.quaternion.copy(b.q);
      add(hull,common.body,mat.sleeve,b.socket+.337);
      add(hull,b.custom?common.seat:common.recessed,mat.gold,b.socket);
      add(hull,common.inner,mat.ochre,b.socket+.216);
      add(hull,common.base,mat.inside,b.socket+.505);
      // The rail runs below even the deepest shoulder. In the closed
      // lock the bronze sleeve no longer fills the jade's negative space.
      const tail=b.long-b.head, from=b.socket+.525;
      add(hull,common.rail,mat.bronze,(from+tail)*.5,-.269).scale.x=tail-from;
      const stoneBack=b.tag==='x12'||b.jade&&b.tag!=='x02';
      if(b.back)add(hull,collar(.46,0,b.back,.015),stoneBack?mat.jade:mat.bronze,tail+b.back*.5);
    }
    return {...b,part,mat,model,hull,pose:{p:part.position,q:part.quaternion},pull:0};
  });
  const keys=shots.map(s=>beams[s.id]);
  const macro=beams.find(b=>b.tag==='x22');
  const groove=apply(V(2.91,grooveAt(2.91),half+.004),macro);
  const spin=Q(),pivot=V(),delta=V();
  function layout(frames) {
    const base=frames[PANORAMA], m=inPortrait(base.aspect);
    const scale=roomScale(base.aspect);
    const farLimit=(f,distance)=>1/(f.aspect*2*Math.tan(f.fov*Math.PI/360)*distance);
    for(const b of beams) {
      const r=hallLayout(b.id,m,base.aspect);
      const limit=r[1]<.24?25.8:r[1]>.6?20.8:22.7;
      const maxDepth=scale*Math.min(limit,27.6-8*Math.abs(r[0]-.5)*base.aspect);
      const width=Math.max(r[4],farLimit(base,maxDepth));
      b.floating=arrange(base,r,width,b.long,twists[b.id%16]);
      b.release=releaseTrack(b,m);
    }
  }
  const lift=Q(), swivel=Q(), up=V(0,1), torsion=Q(),shaft=V(1);
  function pose(t,selected,focus,hover,seconds,drag,hoverResponse=1,orbit,inspect=0) {
    projection?.floatAt(seconds);
    const flight=t-(PANORAMA-1);
    const drift=(.054*Math.sin(seconds*.35)+drag)*(orbit?.sway??fade(1.35,2,2,2.95,t));
    swivel.setFromAxisAngle(up,drift);
    lift.identity().slerp(displayTilt,orbit?.tilt??fade(1.21,2,2,3,t));
    spin.copy(swivel).multiply(lift);
    pivot.set(0,.046*Math.sin(seconds*.75)*fade(1.6,2,PANORAMA-1,PANORAMA-.45,t),0);
    for(const b of beams){
      const {id,pose:{p,q}}=b;
      const stagger=b.release.delay;
      const burst=smooth(.035+stagger*.105,.51+stagger*.17,flight);
      let pull=0,roll=0;
      b.inspect=0;
      if(b.slot){
        const a=orbit?.pulls[b.key]??extensionAt(t,FIRST_KEY+b.key);
        const {bias,turn,sweep,inspect:study}=b.stroke;
        const seat=b.long-b.head-b.socket;
        // Linear bearings keep their exact axis until the tail clears
        // the lip. The eased stroke is monotone even on rapid redirects.
        pull=a*(1+bias*(1-a))*(seat+b.gap);
        const free=smooth(.045,b.gap,pull-seat)*(1-smooth(0,.215,flight));
        b.inspect=free*inspect;
        roll=free*(turn+4*sweep*(1-free))+b.inspect*study;
        // Withdraw the guides axially into the heart of the joint.
        const stow=smooth(0,.258,flight);
        b.hull.visible=stow<1&&(b.custom||pull>0);
        b.hull.quaternion.copy(spin).multiply(b.q);
        b.hull.position.copy(b.seat).applyQuaternion(spin).add(pivot);
        b.hull.scale.x=1-.999*stow;
      }
      b.pull=pull;
      q.copy(spin).multiply(b.q);
      p.copy(b.p).applyQuaternion(spin).add(pivot);
      if(pull)p.add(delta.set(-pull,0,0).applyQuaternion(q));
      if(roll)q.multiply(torsion.setFromAxisAngle(shaft,roll));
      if(flight>0)release(b,flight);
      const light=b.mat.vars.uHover;
      light.value+=((hover===id?1:0)-light.value)*hoverResponse;
      b.mat.vars.uChosen.value=id===selected ? focus : 0;
      b.mat.vars.uFlight.value=Math.min(1,burst*1.9+pull*.165);
    }
    group.updateMatrixWorld(true);
  }
  function pick(raycaster) {
    const hits=raycaster.intersectObjects(group.children,true);
    const hit=hits.find(h=>h.object.parent.visible);
    return hit?.object.userData.index??-1;
  }
  return {group,beams,keys,layout,pose,groove,macro,pick,swivel,carrier:{p:pivot,q:spin}};
}
