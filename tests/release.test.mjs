import test from 'node:test';
import assert from 'node:assert/strict';
import {Box3} from '../site/lib/three.module.min.js';
import {makeLock} from '../site/joinery.js';
import {FIRST_KEY,PANORAMA} from '../site/content.js';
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

function clearanceCheck(lock){
  const leafBox=new Box3();
  const boxes=lock.beams.map(b=>{
    const {min,max}=new Box3().setFromObject(b.part,true);
    const half=min.clone().negate().max(max).addScalar(.006);
    return {b,name:b.tag,half,radius:half.length(),p:b.pose.p,q:b.pose.q,axes:basis.map(()=>V())};
  });
  // The sleeves are separate moving objects and can travel beyond the
  // end of a key. A box around just the stock cannot detect these hits.
  for(const b of lock.keys){
    const shell=new Box3();
    for(const mesh of b.hull.children){
      mesh.geometry.computeBoundingBox();
      if(!b.leaves.includes(mesh))shell.union(mesh.geometry.boundingBox.clone().translate(mesh.position));
    }
    const half=shell.getSize(V()).multiplyScalar(.5).addScalar(.003);
    boxes.push({b,name:b.tag+' sleeve',centre:shell.getCenter(V()),half,radius:half.length(),p:V(),q:b.hull.quaternion,
      sleeve:true,axes:basis.map(()=>V())});
  }
  return label=>{
    for(let j=0;j<boxes.length;j++){
      const box=boxes[j];
      if(box.sleeve){
        const {span,pose,hull,leaves}=box.b;
        box.p.copy(box.centre).applyQuaternion(box.q).add(hull.position);
        // Check the actual leading edges of both shutters, not just
        // their pivots. A flush pivot can still clip the moving timber.
        if(span<.04){
          assert.ok(pose.q.angleTo(box.q)<1e-6,label+' twisted inside '+box.name);
          for(const leaf of leaves){
            leafBox.copy(leaf.geometry.boundingBox).applyMatrix4(leaf.matrix);
            assert.ok(leafBox.min.y>.469||leafBox.max.y<-.469,label+' shutter not folded '+box.name);
          }
        }
      }
      for(let k=0;k<3;k++)box.axes[k].copy(basis[k]).applyQuaternion(box.q);
      for(let k=0;k<j;k++){
        if(box.b!==boxes[k].b&&!separated(box,boxes[k]))
          assert.fail('Overlap '+boxes[k].name+' / '+box.name+' at '+label);
      }
    }
  };
}

test('Sleeves clear their neighbours and the shoulders throughout every extraction',()=>{
  const lock=makeLock({}),check=clearanceCheck(lock);
  lock.layout(getFrames(16/9,lock.groove));
  for(let i=0;i<=(PANORAMA-FIRST_KEY)*80;i++){
    const t=FIRST_KEY-1+i/80;
    for(const inspect of [0,1]){
      lock.pose(t,-1,0,-1,1.6,0,1,null,inspect);
      check('step '+t+' detail '+inspect);
    }
  }
});

test('Walnut and jade meet at the same metal joint through extraction, release and return',()=>{
  const lock=makeLock({});
  lock.layout(getFrames(16/9,lock.groove));
  for(const tag of ['x02','x12']){
    const b=lock.keys.find(b=>b.tag===tag),seam=b.long/2-b.heel;
    const tail=b.part.children.find(m=>m.material===b.mat.heel);
    const band=b.part.children.find(m=>m.material===b.mat.gold&&m.position.x===seam);
    assert.ok(tail&&band);
    const materials=[b.model,tail,band].map(m=>m.material.uniforms.uKey.value);
    assert.deepEqual(materials,tag==='x02'?[1,0,2]:[0,1,2]);
    const bounds=mesh=>{
      mesh.geometry.computeBoundingBox();
      return mesh.geometry.boundingBox.clone().translate(mesh.position);
    };
    const [shaftEnd,cap,join]=[b.model,tail,band].map(bounds);
    assert.ok(shaftEnd.max.x>=join.min.x&&join.max.x>=cap.min.x&&cap.min.x>shaftEnd.max.x);
    assert.ok(Math.abs(cap.max.x-b.long/2)<1e-5);
    const attachment=tail.position.clone(),joint=band.position.clone();
    const expected=mesh=>mesh.position.clone().applyQuaternion(b.pose.q).add(b.pose.p);
    for(const step of [2,FIRST_KEY+b.key,PANORAMA-1,PANORAMA-.83,PANORAMA-.55,PANORAMA,PANORAMA-.8,2]){
      lock.pose(step,b.id,Number(step===PANORAMA),-1,2,0);
      assert.ok(attachment.equals(tail.position)&&joint.equals(band.position));
      for(const m of [tail,band]){
        assert.ok(m.visible&&m.parent===b.part);
        assert.ok(m.getWorldPosition(V()).distanceTo(expected(m))<1e-6);
      }
      assert.deepEqual(b.hull.scale.toArray(),[1,1,1]);
      assert.ok(b.hull.visible);
    }
  }
});

test('All 27 pieces and their sleeves clear each other from slide to final turn',()=>{
  const lock=makeLock({}),check=clearanceCheck(lock);
  const aspects=[1/3,.39,.462,.58,2/3,.75,.79,.7934,.8,.804,.81,.82,.87,.91,
    1,1.2,1.2001,4/3,1.5,1.6,16/9,1.95,2.18,2.39,32/9];
  for(const aspect of aspects){
    const frames=getFrames(aspect,lock.groove);
    lock.layout(frames);
    // Opening the last project leaves its tenon extended. A jump
    // directly to the hall starts from a closed lock. Once clear of the
    // sockets, both versions of the release share the same trajectory.
    for(const latch of [1,.82,.61,0])for(let i=0;i<=(latch===1?160:72);i++){
      const t=PANORAMA-1+i/160;
      const orbit=latch===1?null:orbitView(frames,{release:t,latch});
      lock.pose(t,-1,0,-1,1.6,0,1,orbit);
      check(t+' aspect '+aspect+' latch '+latch);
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
      const pose=lock.beams.flatMap(b=>[b.part,b.hull,...(b.leaves||[])].filter(Boolean).map(m=>m.matrixWorld.toArray()));
      if(saved.has(t))assert.deepEqual(pose,saved.get(t));
      saved.set(t,pose);
      if(t===1)for(const {pose,floating} of lock.beams){
        assert.ok(pose.p.equals(floating.p)&&pose.q.equals(floating.q));
      }
      if(t===.23)for(const b of lock.beams)assert.ok(b.pose.q.angleTo(b.q)<1e-6);
    }
  }
});
