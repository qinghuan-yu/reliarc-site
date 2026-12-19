import test from 'node:test';
import assert from 'node:assert/strict';
import {wireRelief,wireAt,grooveAt} from '../site/metal.js';
import {makeWeave,windRate} from '../site/weave.js';
import {V,Q,getFrames,localPoint,roomScale,keyGaps} from '../site/optics.js';
import {makeLock} from '../site/joinery.js';
import {makeSilk} from '../site/filaments.js';
import {FIRST_KEY,PANORAMA} from '../site/content.js';

test('The three raised wires follow the cut without intersecting at tight turns',()=>{
  const face=.469;
  const g=wireRelief(face);
  const {position,normal,band}=g.attributes;
  const sections=new Map();
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
    const lane=band.getX(i),side=band.getY(i);
    if(!sections.has(x))sections.set(x,[[],[],[]]);
    sections.get(x)[lane+1].push(y);
    assert.ok(z>face-.001&&z<face+.006);
    if(side===0){
      assert.ok(Math.abs(y-wireAt(x,lane))<1e-6);
      assert.ok(normal.getZ(i)>.8);
    }
  }
  assert.ok(sections.size>300);
  for(const [x,[a,b,c]] of sections){
    assert.ok(Math.max(...a)<Math.min(...b)&&Math.max(...b)<Math.min(...c));
    assert.equal(wireAt(x,0),grooveAt(x));
  }
  g.dispose();
});

test('The reflected stream reuses the moving ribbons and never joins neighbouring fibres',()=>{
  const lock=makeLock({});
  const {group,reflection,fine}=makeSilk({},lock,false);
  assert.ok(!makeSilk({},lock,true).reflection);
  const stream=group.children.find(mesh=>mesh.material===reflection.material);
  const {attributes,index}=reflection.geometry;
  for(const key of Object.keys(attributes)){
    assert.equal(attributes[key],stream.geometry.attributes[key]);
    assert.equal(fine.geometry.attributes[key],attributes[key]);
  }
  assert.equal(fine.material.uniforms.uGuide.value,stream.material.uniforms.uGuide.value);
  assert.ok(fine.geometry.index.count>0&&fine.geometry.index.count<stream.geometry.index.count);
  assert.ok(index.count>0&&index.count<stream.geometry.index.count*.2);
  const a=attributes.thread;
  for(let i=0;i<index.count;i+=6){
    const [l,r,k,j,q,b]=index.array.subarray(i,i+6);
    assert.ok(l>=0&&b<a.count&&r===l+1&&j===k&&q===r&&b===k+1);
    assert.ok(a.getY(l)===-1&&a.getY(b)===1&&a.getX(l)<a.getX(k));
    assert.ok(a.getW(l)===a.getW(b)&&a.getZ(l)===a.getZ(b)&&a.getZ(b)<4);
  }
});

test('A drag moves the timber but only wind reshapes the live ribbons and their reflection',()=>{
  const shared={uTime:{value:1.6},uOrigin:{value:V()},uRoom:{value:roomScale(16/9)},uThreadPower:{value:0}};
  const lock=makeLock(shared),silk=makeSilk(shared,lock,false);
  const frames=getFrames(16/9,lock.groove);
  lock.layout(frames);silk.layout(frames);
  const stream=silk.group.children.find(mesh=>mesh.material===silk.reflection.material);
  const {data}=stream.material.uniforms.uGuide.value.image;
  function pose(angle,seconds){
    lock.pose(2,-1,0,-1,shared.uTime.value,angle);
    silk.pose(2,0,-1,null,seconds);
    silk.group.updateMatrixWorld(true);
    return [stream,silk.fine,silk.reflection].map(mesh=>mesh.matrixWorld.toArray());
  }
  const matrices=pose(0,35),timber=lock.macro.pose.q.clone(),still=data.slice();
  assert.deepEqual(pose(1.42,35),matrices);
  assert.ok(timber.angleTo(lock.macro.pose.q)>1);
  assert.deepEqual(data,still);
  pose(1.42,41);
  assert.notDeepEqual(data,still);
  pose(-.96,35);
  assert.deepEqual(data,still);
});

test('Both arms grow independently to the same seam, with no triangles bridging their loose ends',()=>{
  for(const small of [false,true]){
    const cloth=makeWeave({},null,small);
    const {position,growth}=cloth.geometry.attributes;
    const arms=new Map(),cuts=new Set();
    for(let i=0;i<position.count;i+=2){
      const id=position.getZ(i);
      if(position.getX(i)===0){
        const a=growth.getX(i),b=growth.getY(i),meet=growth.getZ(i),end=growth.getW(i);
        assert.ok(a<end&&b<end&&meet>.35&&meet<.65);
        arms.set(id,{a,b,meet,end});
      }
      if(i&&Math.abs(position.getY(i))===2&&Math.abs(position.getY(i-2))===1){
        assert.equal(position.getX(i),position.getX(i-2));
        assert.ok(Math.abs(position.getX(i)-arms.get(id).meet)<1e-6);
        cuts.add(i);
      }
    }
    assert.equal(cuts.size,arms.size);
    const indices=cloth.geometry.index.array;
    for(let i=0;i<indices.length;i+=6)assert.ok(!cuts.has(indices[i+2]));
    const timings=[...arms.values()];
    // Timing is byte-packed. Even the smaller banks must reach the seam
    // on many different frames rather than unveiling as one curtain.
    assert.ok(new Set(timings.map(k=>k.end)).size>timings.length*.55);
    assert.ok(timings.filter(k=>Math.abs(k.a-k.b)>.1).length>timings.length*.45);
    const joined=at=>timings.filter(k=>k.end<=at).length/timings.length;
    assert.ok(joined(.38)>0&&joined(.6)>.08&&joined(.6)<.3);
    assert.ok(joined(.88)>.55&&joined(.99)<1&&joined(1)===1);
    const dust=cloth.children[0].geometry.attributes;
    for(let i=0;i<dust.position.count;i++){
      const parent=arms.get(dust.position.getZ(i));
      assert.equal(parent.meet,dust.growth.getZ(i));
      assert.equal(parent.end,dust.growth.getW(i));
    }
    cloth.traverse(m=>{m.geometry.dispose();m.material.dispose();});
  }
});

test('The warm light follows the exposed gap and leaves no glow after the silk retracts',()=>{
  const start=V(),end=V(),power={value:0};
  const shared={uThreadPower:power,uThreadStart:{value:start},uThreadEnd:{value:end},
    uRoom:{value:roomScale(16/9)},uOrigin:{value:V()}};
  const lock=makeLock(shared),silk=makeSilk(shared,lock,false);
  const frames=getFrames(16/9,lock.groove);
  lock.layout(frames);silk.layout(frames);
  const set=t=>{
    lock.pose(t,0,0,-1,1.2,0);
    silk.pose(t,0,0);
  };
  for(const id of keyGaps.keys()){
    const t=FIRST_KEY+id;
    set(t-.5);assert.equal(power.value,0);
    set(t);
    const b=lock.keys[id],tail=localPoint(b.pose,-.5*b.long);
    assert.ok(silk.fine.visible);
    assert.ok(power.value>0&&power.value<=1);
    assert.ok(start.distanceTo(tail)<.05);
    assert.ok(Math.abs(start.distanceTo(end)-keyGaps[id])<.07);
    assert.ok(end.distanceTo(localPoint(b.pose,-.5*b.long-keyGaps[id]))<.11);
  }
  for(const t of [PANORAMA-.63,PANORAMA,2,1,0]){
    set(t);assert.equal(power.value,0);
    if(t===PANORAMA||t<=1)assert.equal(silk.fine.visible,false);
  }
});

test('Every opening strand retains its parent and lane up to the engraved face',()=>{
  const pose={p:V(0,1.5,2.5),q:Q()};
  assert.ok(windRate>0&&windRate<.17);
  for(const [compact,count,lights] of [[false,170,121],[true,122,81]]){
    const cloth=makeWeave({}, {pose},compact);
    const {position}=cloth.geometry.attributes;
    const lanes=[0,0,0],bands=Array(10).fill(0);
    let last=-1;
    for(let i=0;i<position.count;i+=2){
      assert.equal(position.getX(i),position.getX(i+1));
      assert.equal(position.getZ(i),position.getZ(i+1));
      const id=position.getZ(i);
      if(id!==last){
        assert.equal(position.getX(i),0);
        if(i)assert.equal(position.getX(i-1),1);
        lanes[id%3]++;last=id;
        bands[cloth.geometry.attributes.fiber.getX(i)]++;
      }
    }
    assert.equal(position.getX(position.count-1),1);
    assert.equal(lanes.reduce((s,n)=>s+n),count);
    assert.ok(bands.every(b=>b>=8));
    assert.ok(bands.slice(0,6).reduce((a,b)=>a+b)>count*.68);
    assert.ok(Math.min(...lanes)>.29*count);
    assert.equal(cloth.children[0].geometry.attributes.position.count,lights);
    for(const t of [0,.47,.7,.94,1,1.12]){
      cloth.follow(t);
      assert.ok(cloth.visible);
      assert.deepEqual(cloth.position,pose.p);
      assert.ok(cloth.quaternion.equals(pose.q));
    }
    cloth.follow(2);
    assert.equal(cloth.visible,false);
    cloth.traverse(m=>{m.geometry.dispose();m.material.dispose();});
  }
});
