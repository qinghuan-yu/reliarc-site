import test from 'node:test';
import assert from 'node:assert/strict';
import {V,getFrames,roomScale,carriageAt,orbitView} from '../site/optics.js';
import {makeLock} from '../site/joinery.js';
import {makeCourses} from '../site/courses.js';
import {Travel} from '../site/navigation.js';
import {FIRST_KEY,PANORAMA,UNLATCHED} from '../site/content.js';

const lock=makeLock({}),last=PANORAMA-1;
function setup(aspect,n,split=false){
  const frames=getFrames(aspect,lock.groove),scale=roomScale(aspect);
  const courses=makeCourses(n,split,lock.beams);
  lock.layout(frames);courses.layout();
  const {data,width}=courses.guide.image;
  const point=(i,out=V())=>out.fromArray(data,4*i);
  function sample(t,path,drag=0,seconds=1.6){
    const orbit=path&&orbitView(frames,path);
    lock.pose(t,0,0,-1,seconds,drag,1,orbit);
    courses.pose(t-last,orbit?.origin??carriageAt(t,aspect),scale,seconds);
  }
  return {courses,sample,point,data,width};
}

test('Dragging or tilting the lock leaves the suspended current in the hall',()=>{
  const {sample,data}=setup(16/9,232,true);
  sample(2);
  const start=lock.macro.pose.q.clone(),before=data.slice();
  for(const angle of [-1.73,.93,Math.PI]){
    sample(2,null,angle);
    assert.ok(start.angleTo(lock.macro.pose.q)>.8);
    assert.deepEqual(data,before);
  }
  sample(FIRST_KEY);
  assert.ok(start.angleTo(lock.macro.pose.q)>.1);
  assert.deepEqual(data,before);
});

test('Gusts change the shape and spread of both arcs continuously without a short loop',()=>{
  const n=144,{sample,point,data,width}=setup(.46,n);
  const at=seconds=>sample(2,null,0,seconds);
  at(0);
  const start=data.slice(),p=V(),v=V(),prev=V();
  const span=j=>point(j,p).distanceTo(point(j+39,v));
  const spans=[span(34),span(n+35)],bend=[0,0],spread=[0,0];
  for(let second=1;second<=120;second++){
    at(second);
    const before=data.slice();
    for(const k of [0,1]){
      const j=k*(n+1)+34;
      bend[k]=Math.max(bend[k],Math.abs(span(j)-spans[k]));
      spread[k]=Math.max(spread[k],Math.abs(data[4*j+3]-start[4*j+3]));
      let movement=0;
      for(let i=k*(n+1);i<(k+1)*(n+1);i++){
        movement+=point(i,p).distanceTo(v.fromArray(start,4*i));
        if(i%(n+1)){
          point(2*width+i,p);point(2*width+i-1,prev);
          assert.ok(p.dot(prev)>.96,'Fibre frame turned sharply');
        }
      }
      assert.ok(movement/(n+1)>.06);
    }
    at(second+1/60);
    for(let i=0;i<width;i++){
      assert.ok(point(i,p).distanceTo(v.fromArray(before,4*i))<.025);
    }
  }
  assert.ok(bend.every(v=>v>.4)&&spread.every(v=>v>.06));
  at(0);
  assert.deepEqual(data,start);
});

test('The thinner veils cross the currents, reunite before release and separate again in reverse',()=>{
  for(const [aspect,n] of [[16/9,232],[.46,144]]){
    const {sample,point,data,width}=setup(aspect,n,true);
    const stride=n+1;
    assert.equal(width,4*stride);
    const a=V(),b=V();
    const range=[0,1].map(()=>({min:Infinity,max:0}));
    for(let s=0;s<=90;s++){
      sample(2,null,0,s);
      for(const [k,r] of range.entries()){
        const j=k*stride+Math.round(n*.55);
        const gap=point(j,a).distanceTo(point(j+2*stride,b));
        r.max=Math.max(r.max,gap);r.min=Math.min(r.min,gap);
      }
    }
    for(const r of range)assert.ok(r.max>1&&r.min<.2,JSON.stringify(r));
    const start=data.slice();
    for(const f of [.25,.575,1,.4]){
      const t=last+f;
      sample(t,{release:t,latch:1});
      for(let row=0;row<3;row++){
        const i=row*width*4;
        assert.deepEqual(data.subarray(i,i+width*2),data.subarray(i+width*2,i+width*4));
      }
    }
    sample(2,null,0,90);
    assert.deepEqual(data,start);
  }
});

test('The two long arcs surround the lock on every side, above the plinth',()=>{
  const n=232,{sample,point}=setup(16/9,n);
  sample(FIRST_KEY);
  const bearings=new Set(),sectors=36;
  for(const start of [0,n+1]){
    const arc=new Set();
    for(let j=0;j<=n;j++){
      const {x,y,z}=point(start+j);
      // The upper sweep can pass over the top corner in plan view.
      // Check three-dimensional clearance as well as horizontal coverage.
      assert.ok(Math.hypot(x,y,z)>5.55&&Math.abs(y)<6);
      if(j<n*.08||j>n*.92)continue;
      const sector=Math.floor((Math.atan2(z,x)+Math.PI)*sectors/(2*Math.PI))%sectors;
      arc.add(sector);bearings.add(sector);
    }
    assert.ok(arc.size>sectors/2);
  }
  assert.equal(bearings.size,sectors);
});

test('Retargeting during a long orbit keeps the silk on the lock',()=>{
  const {sample,data}=setup(16/9,232);
  const route=new Travel(FIRST_KEY);
  sample(FIRST_KEY);
  const before=data.slice();
  for(const [to,dt] of [[last,640],[FIRST_KEY+1,455],[last,1312],[FIRST_KEY,311],[last,9000]]){
    route.aim(to);
    route.tick(dt);
    sample(route.step,route.orbit);
    assert.deepEqual(data,before);
  }
  route.aim(PANORAMA);
  route.tick(1300);
  sample(route.step,route.orbit);
  assert.notDeepEqual(data,before);
  route.aim(last);
  route.tick(9000);
  sample(route.step,route.orbit);
  assert.deepEqual(data,before);
});

test('The release clears solid timber, runs in reverse and lands in the two floor grooves',()=>{
  const p=V(),v=V();
  for(const [aspect,n] of [[16/9,232],[1.201,232],[.8,144],[.46,144],[1/3,144]]){
    const {courses,sample,point,data,width}=setup(aspect,n);
    const origin=carriageAt(PANORAMA,aspect),scale=roomScale(aspect);
    for(const latch of [0,.5,1]){
      const release=t=>sample(t,{release:t,latch},0,1.6+latch*72+(t-last)*4.1);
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
            assert.ok(clearance>.12,'Silk too near '+b.tag+' at '+t+' / '+latch+' / '+aspect);
          }
        }
      }
      const revision=courses.guide.version;
      sample(PANORAMA,{release:PANORAMA,latch},0,77.5);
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
