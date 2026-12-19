import test from 'node:test';
import assert from 'node:assert/strict';
import {V,getFrames,roomScale,carriageAt,orbitView} from '../site/optics.js';
import {makeLock} from '../site/joinery.js';
import {makeCourses} from '../site/courses.js';
import {Travel} from '../site/navigation.js';
import {FIRST_KEY,PANORAMA,UNLATCHED} from '../site/content.js';

const lock=makeLock({}),last=PANORAMA-1;
function setup(aspect,n){
  const frames=getFrames(aspect,lock.groove),scale=roomScale(aspect);
  const courses=makeCourses(lock,n);
  lock.layout(frames);courses.layout(frames);
  const {data,width}=courses.guide.image;
  const point=(i,out=V())=>out.fromArray(data,4*i);
  function sample(t,path,drag=0){
    const orbit=path&&orbitView(frames,path);
    lock.pose(t,0,0,-1,1.6,drag,1,orbit);
    courses.pose(t-last,orbit?.origin??carriageAt(t,aspect),scale);
  }
  return {courses,sample,point,data,width};
}

test('Both suspended loops turn with the lock, even before any project is selected',()=>{
  const {sample,point,width}=setup(16/9,232);
  const local=()=>{
    const {p,q}=lock.macro.pose,inverse=q.clone().invert();
    return Array.from({length:width},(_,j)=>point(j).sub(p).applyQuaternion(inverse));
  };
  sample(2);
  const before=local(),start=point(80);
  sample(2,null,.93);
  assert.ok(point(80).distanceTo(start)>2);
  local().forEach((v,i)=>assert.ok(v.distanceTo(before[i])<2e-6));
});

test('Redirecting a long jump preserves the exact moving loops, independent of chapter number',()=>{
  const {sample,data}=setup(16/9,232);
  const route=new Travel(FIRST_KEY);
  const read=()=>{sample(route.step,route.orbit);return data.slice();};
  for(const [to,dt] of [[last,640],[FIRST_KEY+1,455],[last,1312],[PANORAMA,895],[FIRST_KEY,311]]){
    const before=read();
    route.aim(to);
    assert.deepEqual(read(),before);
    route.tick(dt);
    assert.notDeepEqual(read(),before);
  }
  route.tick(12000);
  const end=read();
  sample(FIRST_KEY);
  assert.deepEqual(data,end);
});

test('The release clears solid timber, runs in reverse and lands in the two floor grooves',()=>{
  const p=V(),v=V();
  for(const [aspect,n] of [[16/9,232],[.46,144]]){
    const {courses,sample,point,data,width}=setup(aspect,n);
    const origin=carriageAt(PANORAMA,aspect),scale=roomScale(aspect);
    for(const latch of [0,.5,1]){
      const release=t=>sample(t,{release:t,latch});
      const rewind=new Map();
      for(let i=0;i<=80;i++){
        const t=last+i/80;
        release(t);
        if(i%10===0)rewind.set(t,data.slice());
        assert.ok(data.every(Number.isFinite));
        const inverse=lock.beams.map(b=>b.pose.q.clone().invert());
        for(let j=0;j<width;j++){
          point(j,p);
          for(const b of lock.beams){
            if(p.distanceToSquared(b.pose.p)>(b.long*.5+.25)**2)continue;
            v.copy(p).sub(b.pose.p).applyQuaternion(inverse[b.id]);
            const clearance=Math.max(Math.abs(v.x)-b.long*.5,Math.abs(v.y)-.469,Math.abs(v.z)-.469);
            assert.ok(clearance>0,'Silk inside '+b.tag+' at '+t+' / '+latch+' / '+aspect);
          }
        }
      }
      const revision=courses.guide.version;
      release(PANORAMA);
      assert.equal(courses.guide.version,revision);
      for(const [j,x,z] of [[n,5.36,-4.96],[width-1,-5.36,3.94]]){
        const sill=point(j).add(origin).divideScalar(scale);
        assert.ok(sill.distanceTo(V(x,-.04,z))<3e-6);
      }
      for(const [t,expected] of Array.from(rewind).reverse()){
        release(t);
        assert.deepEqual(data,expected);
      }
    }
    sample(UNLATCHED,{release:UNLATCHED,latch:0});
    const closed=data.slice();
    sample(UNLATCHED,{release:UNLATCHED,latch:1});
    assert.deepEqual(data,closed);
  }
});
