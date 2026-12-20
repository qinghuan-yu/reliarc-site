import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Box3,PerspectiveCamera} from '../site/lib/three.module.min.js';
import {V,apply,mainCamera,getFrames,focusCamera,floatingLens,project,localPoint,hallArrangement,keyGaps,mouth,mirrorEye,carriageAt,roomScale,orbitView} from '../site/optics.js';
import {floorLevel} from '../site/architecture.js';
import {Travel} from '../site/navigation.js';
import {FIRST_KEY,PANORAMA,links,lockPin,pinAt} from '../site/content.js';
import {makeLock} from '../site/joinery.js';

const lock=makeLock({});
const cameraPath=aspect=>{
  const frames=getFrames(aspect,lock.groove);
  lock.layout(frames);
  return frames;
};
const ratios=[.393,.428,.462,.52,.56,.6,.667,.72,.75,.8,.85,.9,1,1.09,1.2,1.215,1.28,1.33,1.5,1.6,16/9,2,2.15,2.38,2.6,3.55];

test('The suspended lock presents an unobstructed full-jade face throughout its sway',()=>{
  const [id,part]=lockPin,beam=lock.beams[id];
  assert.equal(beam.jade,true);
  assert.equal(lock.beams.filter(b=>b.jade).length,13);
  for(const aspect of ratios){
    const frame=cameraPath(aspect)[2];
    for(const seconds of [0,1.6,4.49,9,13.46]){
      lock.pose(2,-1,0,-1,seconds,0);
      const face=localPoint(beam.pose,part*beam.long/2);
      const {x,y}=project(frame,face);
      assert.ok(x>.15&&x<.89&&y>.32&&y<.81);
      const ray=new Raycaster(frame.p,face.clone().sub(frame.p).normalize());
      assert.equal(lock.pick(ray),id);
      assert.ok(ray.intersectObject(beam.model)[0].point.distanceTo(face)<.001);
    }
  }
});

test('All stops belong to one continuous perspective camera path',()=>{
  for(const aspect of ratios){
    const frames=cameraPath(aspect);
    for(let i=0;i<=PANORAMA;i++){
      const f=mainCamera(frames,i);
      assert.deepEqual(f,frames[i]);
      for(const t of [i-1e-6,i+1e-6].filter(t=>t>=0&&t<=PANORAMA)){
        const neighbour=mainCamera(frames,t);
        assert.ok(f.p.distanceTo(neighbour.p)<.001);
        assert.ok(f.q.angleTo(neighbour.q)<.001);
      }
    }
    for(const id of keyGaps.keys()){
      const scene=FIRST_KEY+id;
      lock.pose(scene,-1,0,-1,0,0);
      const beam=lock.keys[id];
      const end=localPoint(beam.pose,-beam.long/2);
      const seat=apply(V(mouth),{p:beam.seat,q:beam.q});
      assert.ok(Math.abs(end.distanceTo(seat)-keyGaps[id])<1e-5);
      const pin=project(frames[scene],localPoint(beam.pose,pinAt[id]*beam.long/2));
      assert.ok(pin.x>.03 && pin.x<.97 && pin.y>.06 && pin.y<.94,JSON.stringify({aspect,scene,pin}));
    }
  }
});

test('An early return only unwinds the partial orbit, without an extra camera arc',()=>{
  for(const ratio of [.462,16/9]){
    const frames=cameraPath(ratio);
    for(const [from,to] of [[3,8],[8,3],[6,2],[2,7]]){
      for(const ms of [17,110,380,780]){
        const r=new Travel(from);
        const home=snapshot(frames,r);
        r.aim(to);
        r.tick(ms);
        const turn=snapshot(frames,r);
        const excursion=turn.frame.p.distanceTo(home.frame.p);
        r.aim(from);
        assert.ok(r.tween.ms<ms*1.75+160);
        assert.deepEqual(snapshot(frames,r),turn);
        while(r.tween){
          r.tick(12);
          const shot=snapshot(frames,r);
          assert.ok(shot.frame.p.distanceTo(home.frame.p)<=excursion+1e-5);
          for(const [id,pull] of shot.pulls.entries()){
            if(id+FIRST_KEY!==from)assert.ok(pull<=turn.pulls[id]+1e-8);
          }
        }
        assert.deepEqual(snapshot(frames,r),home);
      }
    }
  }
});

test('An exact crossing is not an instruction to open the last drawer',()=>{
  const frames=cameraPath(16/9);
  for(const from of [0,2,3,7,PANORAMA]){
    for(const to of [0,3,6,PANORAMA]){
      for(const delta of [-.01,0,.01]){
        const r=new Travel(from);
        r.aim(from===PANORAMA?3:PANORAMA);
        const flight=r.tween.parts.find(part=>part.k===PANORAMA-1);
        r.tick(flight.begin+(from===PANORAMA?flight.ms:0)+delta);
        assert.ok(Math.abs(r.step-(PANORAMA-1))<.00001);
        const before=snapshot(frames,r);
        assert.equal(before.pulls.at(-1),0);
        r.aim(4);
        r.aim(to);
        const after=snapshot(frames,r);
        assert.ok(after.frame.p.distanceTo(before.frame.p)<1e-6);
        assert.ok(after.origin.distanceTo(before.origin)<1e-6);
        assert.deepEqual(after.pulls,before.pulls);
        while(r.tween){
          r.tick(35);
          const {pulls}=snapshot(frames,r);
          for(const [id,amount] of pulls.entries()){
            if(id+FIRST_KEY!==to)assert.ok(amount<=before.pulls[id]+1e-8);
          }
        }
      }
    }
  }
});

test('A rapid series of redirects never increases an unselected pull',()=>{
  const frames=cameraPath(.462);
  const r=new Travel(3);
  let seed=20261218;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let n=0;n<400;n++){
    const before=snapshot(frames,r);
    const to=Math.floor(rand()*(PANORAMA+1));
    r.aim(to);
    let last=snapshot(frames,r);
    assert.ok(last.frame.p.distanceTo(before.frame.p)<1e-6);
    assert.ok(last.origin.distanceTo(before.origin)<1e-6);
    const dt=(r.tween?.ms??0)*rand()*.137;
    for(let i=0;i<8&&r.tween;i++){
      r.tick(dt);
      const next=snapshot(frames,r);
      for(const [id,amount] of next.pulls.entries()){
        if(id+FIRST_KEY!==to)assert.ok(amount<=last.pulls[id]+1e-8);
      }
      last=next;
    }
  }
});

function snapshot(frames,route){
  const {step,orbit}=route;
  const view=orbit&&orbitView(frames,orbit);
  const frame=view?.frame??mainCamera(frames,step);
  const origin=view?.origin??carriageAt(step,frame.aspect);
  lock.pose(step,-1,0,-1,1.6,0,1,view);
  return {frame,origin,pulls:lock.keys.map(b=>b.pull)};
}

test('Every pair of stops moves only the original and requested keys, in both directions',()=>{
  for(const aspect of [.462,1.2,1.201,16/9,2.38]){
    const frames=cameraPath(aspect);
    for(let from=0;from<=PANORAMA;from++)for(let to=0;to<=PANORAMA;to++){
      if(from===to)continue;
      const route=new Travel(from);
      const start=snapshot(frames,route);
      route.aim(to);
      assert.deepEqual(snapshot(frames,route),start);
      const dt=route.tween.ms/40;
      let previous=start;
      for(let i=0;i<=40;i++){
        route.tick(dt);
        const shot=snapshot(frames,route);
        for(const [id,pull] of shot.pulls.entries()){
          const k=id+FIRST_KEY;
          if(k===from)assert.ok(pull<=previous.pulls[id]+1e-8);
          else if(k===to)assert.ok(pull>=previous.pulls[id]-1e-8);
          else assert.equal(pull,0,'Unrelated drawer '+id+' on '+from+' to '+to);
        }
        if(from>=FIRST_KEY&&to>=FIRST_KEY&&from<PANORAMA&&to<PANORAMA){
          assert.ok(shot.frame.q.angleTo(previous.frame.q)<.13);
          assert.ok(shot.frame.p.distanceTo(previous.frame.p)/roomScale(aspect)<2.3);
        }
        previous=shot;
      }
      assert.equal(route.tween,null);
      assert.deepEqual(previous,snapshot(frames,new Travel(to)));
    }
  }
});

test('Redirects start at the current eye, carriage and extensions, even on a skipped chapter number',()=>{
  for(const aspect of [.462,1.2,16/9]){
    const frames=cameraPath(aspect);
    for(const [start,first,at,dest] of [[3,8,.29,5],[4,6,.5,5],[7,3,.41,7],[4,5,.46,8],
      [3,8,.35,9],[2,8,.58,2],[5,9,.69,3],[9,4,.32,8],[9,3,.47,5],[5,0,.32,6]]){
      const route=new Travel(start);
      route.aim(first);route.tick(route.tween.ms*at);
      const now=snapshot(frames,route);
      route.aim(dest);
      assert.deepEqual(snapshot(frames,route),now);
      route.tick(.001);
      const after=snapshot(frames,route);
      assert.ok(after.frame.p.distanceTo(now.frame.p)<.001);
      assert.ok(after.origin.distanceTo(now.origin)<.001);
      // Redirection may include the full release. Finish the actual
      // remaining rail even when its total length exceeds six seconds.
      route.tick(route.tween.ms);
      assert.equal(route.tween,null);
      assert.deepEqual(snapshot(frames,route),snapshot(frames,new Travel(dest)));
    }
  }
});

test('Redirecting a dispersed release never reopens the skipped final drawer',()=>{
  const frames=cameraPath(16/9);
  for(const [a,b] of [[PANORAMA-1,PANORAMA],[PANORAMA,PANORAMA-1]]){
    const route=new Travel(a);
    route.aim(b);route.tick(route.tween.ms*.5);
    const now=snapshot(frames,route);
    route.aim(FIRST_KEY);
    assert.deepEqual(snapshot(frames,route),now);
    while(route.tween){
      route.tick(16);
      assert.equal(snapshot(frames,route).pulls.at(-1),0);
    }
  }
});

test('The floor reflection meets the moving gallery at the same pixels during camera roll and overscan',()=>{
  const mirror=new PerspectiveCamera();
  for(const aspect of [.462,1.2,1.31,16/9,2.38]){
    const frames=cameraPath(aspect);
    for(const t of [3.62,4,4.28,5.91,7.3,8.47,9]){
      const frame=mainCamera(frames,t);
      const floor=floorLevel*roomScale(aspect)-carriageAt(t,aspect).y;
      const eye=new PerspectiveCamera(frame.fov,aspect,.052,1100);
      eye.position.copy(frame.p);
      eye.quaternion.copy(frame.q);
      eye.updateMatrixWorld(true);
      for(const zoom of [1,.78]){
        eye.zoom=zoom;eye.updateProjectionMatrix();
        mirrorEye(eye,mirror,floor);
        assert.ok(mirror.position.y<floor);
        for(const point of [V(0,floor,-4),V(-9,floor,1),V(7,floor,8),V(.53,-1.28,4)]){
          const p=point.clone().project(eye);
          const reflected=V(point.x,2*floor-point.y,point.z).project(mirror);
          assert.ok(p.distanceTo(V(reflected.x,-reflected.y,reflected.z))<1e-7);
        }
      }
    }
  }
});

test('All 27 suspended pieces can be tracked at 51 positions across 26 aspect ratios',()=>{
  const ray=new Raycaster();
  assert.equal(hallArrangement.length,27);
  for(const aspect of ratios){
    const base=cameraPath(aspect)[PANORAMA];
    lock.pose(PANORAMA,-1,0,-1,0,0);
    const boxes=lock.beams.map(b=>({
      q:b.pose.q.clone().invert(),p:b.pose.p,
      box:new Box3(V(-b.long/2-.06,-.469,-.469),V(b.long/2+.06,.469,.469))
    }));
    for(const beam of lock.beams){
      const {kind,long,id,pose}=beam;
      const head=localPoint(pose,long/2);
      let depth=Infinity;
      for(let n=0;n<=50;n++){
        const view=focusCamera(base,pose,long,kind,n/50);
        const projected=project(view,pose.p);
        const d=project(view,head).d;
        const at=aspect+' / '+id+' / '+n;
        assert.ok(d>0 && d<depth && d<1090,at+' approach');
        assert.equal(view.fov,base.fov);
        assert.ok(projected.x>0 && projected.x<1 && projected.y>0 && projected.y<1,at+' on screen');
        ray.set(view.p,pose.p.clone().sub(view.p).normalize());
        assert.equal(lock.pick(ray),id,at+' line of sight');
        for(const {q,p,box} of boxes){
          assert.ok(box.distanceToPoint(view.p.clone().sub(p).applyQuaternion(q))>.18,at+' clearance');
        }
        depth=d;
      }
    }
  }
});

test('Closeups keep the complete rim of every tenon in frame and clear of the portrait copy',()=>{
  const delta=V();
  for(const aspect of [.348,...ratios,1.201,1.79,2.18]){
    const base=cameraPath(aspect)[PANORAMA];
    lock.pose(PANORAMA,-1,0,-1,0,0);
    for(const mx of [-.5,0,.5])for(const my of [-.5,0,.5]){
      delta.set(-mx*(.24+Math.min(1.32,.88*aspect)),my*.77,0).applyQuaternion(base.q);
      const start={...base,p:base.p.clone().add(delta)};
      for(const {pose,long,kind,id} of lock.beams){
        const f=focusCamera(start,pose,long,kind,1);
        for(const sign of [-1,1])for(const y of [-.469,.469])for(const z of [-.469,.469]){
          const p=project(f,apply(V(sign*(long*.5+.041),y,z),pose));
          const where=aspect+' / '+id+' / '+mx+','+my;
          assert.ok(p.x>.03&&p.x<.97&&p.y>.089&&p.y<.91,where+' rim outside');
          if(aspect<=1.2)assert.ok(p.y<.596,where+' caption obscured');
        }
      }
    }
  }
});

test('Personal views have real parallax and idle motion without crossing the copy',()=>{
  for(const aspect of [1/3,...ratios,1.201,1.79,2.18]){
    const base=cameraPath(aspect)[PANORAMA];
    lock.pose(PANORAMA,-1,0,-1,0,0);
    for(const {beam,slug} of links){
      const {pose,long,kind}=lock.beams[beam];
      const corners=[];
      for(const sign of [-1,1])for(const y of [-.469,.469])for(const z of [-.469,.469])
        corners.push(apply(V(sign*(long*.5+.041),y,z),pose));
      const f=focusCamera(base,pose,long,kind,1);
      const first=floatingLens(f,pose,long,1,0);
      const next=floatingLens(f,pose,long,1,3);
      assert.ok(first.p.distanceTo(next.p)>.01&&first.q.angleTo(next.q)>.005);
      assert.equal(floatingLens(f,pose,long,.54,7,.5,-.5),f);
      assert.ok(floatingLens(f,pose,long,.54001,7,.5,-.5).p.distanceTo(f.p)<1e-7);
      for(const x of [-.5,.5])for(const y of [-.5,.5]){
        for(let t=0;t<100;t+=2.5){
          const view=floatingLens(f,pose,long,1,t,x,y);
          const caption=aspect<=1.2?p=>p.y<.596:
            kind<2?p=>p.x<(kind===0?.643:.615):p=>p.x>(kind===2?.369:.374);
          for(const point of corners){
            const p=project(view,point);
            assert.ok(p.x>.03&&p.x<.97&&p.y>.089&&p.y<.91&&caption(p),slug+' at '+aspect+' / '+t);
          }
        }
      }
    }
  }
});

test('Continuous scrolling carries position, focal length and orientation smoothly through each stop',()=>{
  const h=.00001;
  for(const aspect of [.462,.80,1.19,1.28,16/9,2.38,3.55]){
    const frames=cameraPath(aspect);
    for(let k=1;k<PANORAMA;k++){
      const a=mainCamera(frames,k-h),b=frames[k],c=mainCamera(frames,k+h);
      const bend=(v,w,x)=>v.add(x).addScaledVector(w,-2).length()/h;
      const face=f=>V(0,0,-1).applyQuaternion(f.q);
      const up=f=>V(0,1,0).applyQuaternion(f.q);
      assert.ok(bend(a.p,b.p,c.p)<.045,aspect+' position at '+k);
      assert.ok(bend(face(a),face(b),face(c))<.002,aspect+' angle at '+k);
      assert.ok(bend(up(a),up(b),up(c))<.002,aspect+' roll at '+k);
      assert.ok(Math.abs(a.fov+c.fov-2*b.fov)/h<.035,aspect+' lens at '+k);
    }
  }
});

test('Orbit joins match the incoming rail at the hanging lock and the release latch',()=>{
  const h=.00001;
  const bend=(a,b,c)=>a.clone().add(c).addScaledVector(b,-2).length()/h;
  const at=f=>V(0,0,-1).applyQuaternion(f.q);
  for(const aspect of [.462,1.2,1.21,16/9,2.38]){
    const frames=cameraPath(aspect);
    for(const [start,dest] of [[0,3],[0,PANORAMA-1],[0,PANORAMA],[PANORAMA,0],[PANORAMA,5],[4,PANORAMA],[PANORAMA-1,0]]){
      const r=new Travel(start);
      r.aim(dest);
      const path=r.tween.path;
      for(const edge of [0,1]){
        if(!(edge?path.tail:path.lead))continue;
        const k=edge?path.to:path.from;
        const side=k===FIRST_KEY-1?-1:1;
        const t=k+side*h*path.length;
        const outer=side<0?{frame:mainCamera(frames,t),origin:carriageAt(t,aspect)}:
          orbitView(frames,{release:t,latch:path.latch});
        const middle=orbitView(frames,{...path,mix:edge});
        const inner=orbitView(frames,{...path,mix:edge?1-h:h});
        assert.ok(bend(outer.frame.p,middle.frame.p,inner.frame.p)<.085);
        assert.ok(bend(outer.origin,middle.origin,inner.origin)<.018);
        assert.ok(bend(at(outer.frame),at(middle.frame),at(inner.frame))<.004);
        assert.ok(Math.abs(outer.frame.fov+inner.frame.fov-2*middle.frame.fov)/h<.048);
      }
    }
  }
});

test('The camera moves while all 27 rigid transforms stay fixed throughout focus and return',()=>{
  const f=cameraPath(16/9)[PANORAMA];
  const matrix=()=>lock.beams.map(b=>b.part.matrixWorld.toArray());
  lock.pose(PANORAMA,0,0,-1,0,0);
  const original=matrix();
  assert.equal(original.length,27);
  for(const b of lock.beams.slice(0,hallArrangement.length)){
    const track=new Map();
    for(const t of [0,.17,.5,.78,1,.78,.5,.17,0]){
      lock.pose(PANORAMA,b.id,t,-1,2.48,0);
      const view=focusCamera(f,b.pose,b.long,b.kind,t);
      assert.deepEqual(matrix(),original);
      if(track.has(t))assert.deepEqual(view,track.get(t));
      if(t===1){
        assert.ok(view.p.distanceTo(f.p)>1);
        assert.ok(view.q.angleTo(f.q)>.001);
      }
      track.set(t,view);
    }
  }
});
