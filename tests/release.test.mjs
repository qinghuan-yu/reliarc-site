import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3} from '../site/lib/three.module.min.js';
import {makeLock} from '../site/joinery.js';
import {PANORAMA} from '../site/content.js';
import {V,getFrames,orbitView} from '../site/optics.js';

const basis=[V(1),V(0,1),V(0,0,1)];
const delta=V(),cross=V();
const reach=(b,n)=>b.half.x*Math.abs(b.axes[0].dot(n))
  +b.half.y*Math.abs(b.axes[1].dot(n))+b.half.z*Math.abs(b.axes[2].dot(n));

// Separating-axis test on the full, uncut blanks including their ornaments.
// The nine edge pairs matter when a long piece turns diagonally past a cap.
function separated(a,b){
  delta.subVectors(a.p,b.p);
  if(delta.lengthSq()>(a.radius+b.radius)**2)return true;
  const clear=n=>Math.abs(n.dot(delta))>reach(a,n)+reach(b,n);
  for(const n of a.axes)if(clear(n))return true;
  for(const n of b.axes)if(clear(n))return true;
  for(const x of a.axes)for(const y of b.axes){
    cross.crossVectors(x,y);
    if(cross.lengthSq()>1e-10&&clear(cross))return true;
  }
  return false;
}

test('All 27 pieces clear each other from the first axial slide to the final turn',()=>{
  const lock=makeLock({});
  const boxes=lock.beams.map(b=>{
    const {min,max}=new Box3().setFromObject(b.part,true);
    const half=min.clone().negate().max(max).addScalar(.006);
    return {half,radius:half.length(),p:b.pose.p,q:b.pose.q,axes:basis.map(()=>V())};
  });
  const aspects=[1/3,.39,.462,.58,2/3,.75,.79,.7934,.8,.804,.81,.82,.87,.91,
    1,1.2,1.2001,4/3,1.5,1.6,16/9,1.95,2.18,2.39,32/9];
  for(const aspect of aspects){
    const frames=getFrames(aspect,lock.groove);
    lock.layout(frames);
    // Opening the last project leaves the sixth tenon extended. A jump
    // directly to the hall starts from a closed lock. Once clear of the
    // sockets, both versions of the release share the same trajectory.
    for(const latch of [1,0])for(let i=0;i<=(latch?160:72);i++){
      const t=PANORAMA-1+i/160;
      const orbit=latch?null:orbitView(frames,{release:t,latch});
      lock.pose(t,-1,0,-1,1.6,0,1,orbit);
      for(let j=0;j<boxes.length;j++){
        const box=boxes[j];
        for(let k=0;k<3;k++)box.axes[k].copy(basis[k]).applyQuaternion(box.q);
        for(let k=0;k<j;k++){
          if(!separated(box,boxes[k]))assert.fail('Overlap '+k+' / '+j+' at '+t+' aspect '+aspect+' latch '+latch);
        }
      }
    }
  }
});

test('Release retraces each pose exactly and lands at the projected composition',()=>{
  const lock=makeLock({});
  for(const aspect of [.46,.8,1.2,1.201,16/9,2.18]){
    lock.layout(getFrames(aspect,lock.groove));
    const saved=new Map();
    for(const t of [0,.04,.23,.37,.66,.91,1,.91,.66,.37,.23,.04,0]){
      lock.pose(PANORAMA-1+t,-1,0,-1,0,0);
      const pose=lock.beams.map(b=>b.part.matrixWorld.toArray());
      if(saved.has(t))assert.deepEqual(pose,saved.get(t));
      saved.set(t,pose);
      if(t===1)for(const {pose,floating} of lock.beams){
        assert.ok(pose.p.equals(floating.p)&&pose.q.equals(floating.q));
      }
      if(t===.23)for(const b of lock.beams)assert.ok(b.pose.q.angleTo(b.q)<1e-6);
    }
  }
});
