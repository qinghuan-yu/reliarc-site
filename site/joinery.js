import {releaseTrack,release} from './release.js';
import * as T from './lib/three.module.min.js';
import {V,Q,apply,arrange,inPortrait,hallLayout,smooth,fade,keyLengths,keyGaps,mouth,displayTilt,roomScale,extensionAt} from './optics.js';
import {PANORAMA,FIRST_KEY,subjects,framing} from './content.js';
import {createFinish,grooveAt,wireRelief,inlayFinish} from './metal.js';

const half=.469, bevel=.022;
const quarter=Math.PI/2;
const axis = (v,angle) => Q().setFromAxisAngle(v,angle);

// X, Y, Z beams occupy alternating lanes. No two orthogonal shafts share
// the same lane on their common transverse axis.
export function lattice() {
  const rows=[];
  const add=(tag,p,q)=>rows.push({tag,p,q});
  for(let j=0;j<3;j++) for(let k=0;k<3;k++){
    add('x'+j+k,V(0,j*2-2.5,k*2-1.5),Q());
    add('y'+j+k,V(j*2-2.5,0,k*2-2.5),axis(V(0,0,1),quarter));
    add('z'+j+k,V(j*2-1.5,k*2-1.5,0),axis(V(0,1),quarter));
  }
  const keys=['y12','y21','x12','z10','x02','z22','y00','x22'];
  const sorted=[...keys.map(key=>rows.find(row=>row.tag===key)),...rows.filter(r=>!keys.includes(r.tag))];
  sorted[1].q=axis(V(0,0,1),-quarter);
  sorted[4].q=axis(V(0,1),Math.PI);
  return sorted.map((r,i)=>{
    const note=i<keyLengths.length;
    const long=note?keyLengths[i]:r.tag==='x22'?7.95:6.55+1.44*(.5+.5*Math.sin(i*13.44));
    const head=note?4.07:long*.5;
    const socket=note?mouth:0;
    const seat=r.p.clone();
    const q=r.q;
    const p=apply(V(-head+long*.5),r);
    const kind=framing[subjects[i]], jade=[1,6,11,16,24].includes(i);
    return {...r,p,q,seat,head,kind,slot:note,socket,long,id:i,jade};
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
// The twenty-five cells are deep apertures. The floor of each cell is
// the darker backing below the bronze lattice, visible on oblique passes.
function screen(){
  const path=outline(.456,.023);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const x=i*.174,y=j*.174,k=.077;
    path.holes.push(contour([[x+k,y-k],[x+k,y+k],[x-k,y+k],[x-k,y-k]],true,.005));
  }
  return extrude(path,.126,.003,1).rotateY(quarter);
}
export const cutsByStyle=[
    [[-.58,.77,.48],[1.18,.63,.34]],
    [[-.91,.67,.39],[.62,.81,.53],[1.87,.48,.22]],
    [[-.07,.98,.325]],
    [[.20,.95,.402],[1.45,.57,.39]],
    [[-1.89,.78,.45],[-.43,.83,.33]]
];
function plank(length,cuts,bore,front,rear) {
  const e=half-bevel, x=length*.5-bevel;
  const start=-x+(bore?.34:front?.116:0),end=x-(rear?.116:0);
  const path=[[start,-e],[start,e]];
  for(const [at,w,h] of cuts){
    const a=at-w*.5+bevel,b=at+w*.5-bevel;
    path.push([a,e],[a,e-h],[b,e-h],[b,e]);
  }
  path.push([end,e],[end,-e]);
  return extrude(contour(path),half*2);
}

const twists=[2.39,.67,2.47,-1.08,.3,-.57,-.58,2.96,.6,.49,2.88,2.69,.42,2.3,.71,-.5];
export function makeLock(uniforms) {
  const group=new T.Group();
  const common={stud:collar(.164,0,.056,.012), plate:collar(.171,0,.013,.003),
    grille:screen(),backing:collar(.452,0,.014,.003),seal:collar(.451,0,.046,.008),
    rivet:new T.SphereGeometry(.016,10,8), jadeRing:collar(half,.197,.357,.012),
    lip:collar(.214,.168,.039,.006), inset:collar(.18,.165,.299,.004),
    core:collar(.177,0,.024,.004), body:collar(.496,.471,2.44,.005),
    seat:collar(.502,.452,.06,.008), inner:collar(.46,.437,.46,.006),
    base:collar(.455,0,.074,.007),stem:collar(.46,0,4.17,.015)};
  const data=lattice();
  const beams=data.map(b=>{
    const part=new T.Group();group.add(part);
    const cuts=cutsByStyle[b.tag==='x22'?4:b.slot?b.id%4:b.kind];
    const mat=createFinish(uniforms,b,cuts);
    const head=-b.long*.5;
    function add(parent,geo,mat,x=0,y=0,z=0){
      const mesh=new T.Mesh(geo,mat);mesh.position.set(x,y,z);mesh.userData.index=b.id;
      parent.add(mesh);return mesh;
    }
    const bore=b.kind===3 || b.id===3;
    const cap=b.tag[0]==='y'&&b.id!==1;
    const giltHead=b.id===1;
    const front=!bore&&!giltHead&&![0,2,5,7,12,17].includes(b.id);
    const rear=!cap&&b.id!==7&&b.id%4!==1;
    const model=add(part,plank(b.long,cuts,bore,front,rear),mat.shaft);
    const vent=sign=>{
      add(part,common.backing,mat.inside,sign*(-head-.116));
      add(part,common.grille,mat.grille,sign*(-head-.046));
    };
    if(b.tag==='x22')add(part,wireRelief(half),inlayFinish(uniforms,mat.vars.uChosen));
    if(bore) {
      add(part,common.jadeRing,mat.ring,head+.172);
      add(part,common.lip,mat.gold,head-.001);
      add(part,common.inset,mat.ochre,head+.164);
      add(part,common.core,mat.inside,head+.312);
    } else if(front)vent(-1);
    else if(giltHead)add(part,common.seal,mat.seal,head-.018);
    else {
      add(part,common.plate,mat.inside,head-.004);
      add(part,common.stud,mat.gold,head-.028);
      const pin=add(part,common.rivet,mat.gold,head-.057);
      pin.scale.x=.6;
    }
    if(cap)add(part,common.seal,mat.seal,-head+.018);
    else if(rear)vent(1);
    else if(b.id!==7){
      add(part,common.plate,mat.inside,-head+.004);
      add(part,common.stud,mat.gold,-head+.028);
    }
    let hull=null;
    if(b.slot){
      hull=new T.Group();group.add(hull);
      hull.position.copy(b.seat); hull.quaternion.copy(b.q);
      add(hull,common.body,mat.sleeve,b.socket+1.247);
      add(hull,common.seat,mat.gold,b.socket);
      add(hull,common.inner,mat.ochre,b.socket+.216);
      add(hull,common.base,mat.inside,b.socket+.505);
      add(hull,common.stem,b.id===1?mat.bronze:mat.jade,b.socket+4.54);
    }
    return {...b,part,mat,model,hull,pose:{p:part.position,q:part.quaternion},pull:0};
  });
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
  const lift=Q(), swivel=Q(), up=V(0,1);
  function pose(t,selected,focus,hover,seconds,drag,hoverResponse=1,orbit) {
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
      let pull=0;
      if(b.slot){
        const a=orbit?.pulls[id]??extensionAt(t,FIRST_KEY+id);
        pull=a*(b.long-b.head-b.socket+keyGaps[id]);
        // The six guides withdraw axially into the heart of the joint.
        const stow=smooth(0,.258,flight);
        b.hull.visible=stow<1;
        b.hull.quaternion.copy(spin).multiply(b.q);
        b.hull.position.copy(b.seat).applyQuaternion(spin).add(pivot);
        b.hull.scale.x=1-.999*stow;
      }
      b.pull=pull;
      q.copy(spin).multiply(b.q);
      p.copy(b.p).applyQuaternion(spin).add(pivot);
      if(pull)p.add(delta.set(-pull,0,0).applyQuaternion(q));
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
  return {group,beams,layout,pose,groove,macro,pick,swivel};
}
