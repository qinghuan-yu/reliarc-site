import test from 'node:test';
import assert from 'node:assert/strict';
import {Raycaster,Box3} from '../site/lib/three.module.min.js';
import {makeLock} from '../site/joinery.js';
import {Reading} from '../site/navigation.js';
import {FIRST_KEY,PANORAMA,works,subjects} from '../site/content.js';
import {V,apply,project,localPoint,getFrames,focusCamera,undersideLens} from '../site/optics.js';
import {sourceBox} from '../site/end-grain.js';
import {readingFrame} from '../site/print.js';

const lock=makeLock({}),index=works.findIndex(w=>w.slug==='mcmer');
const entrances=subjects.flatMap((i,id)=>i===index?[lock.beams[id]]:[]);
const aspects=[1/3,.39,.462,.56,.667,.75,.8,.86,.92,1,1.2,1.201,1.33,1.5,1.64,16/9,2.15,2.45,32/9];

test('Reading can reverse without resetting or crossing the travel stops',()=>{
  for(const dt of [8,16,33,55,120]){
    const lens=new Reading();
    lens.aim(true);
    for(let i=0;i<1150/dt;i++)lens.tick(dt);
    const turn=lens.value;
    assert.ok(turn>.21&&turn<.47);
    lens.aim(false);
    assert.equal(lens.value,turn);
    for(let i=0;i<650/dt;i++)lens.tick(dt);
    assert.ok(lens.value>0&&lens.value<turn);
    lens.aim(true);
    for(let i=0;i<3000/dt;i++)lens.tick(dt);
    assert.equal(lens.value,1);assert.equal(lens.moving,false);
    // A fresh request can coexist with a pending change of physical beam.
    for(let i=0;i<2400/dt;i++)lens.tick(dt,true);
    assert.equal(lens.value,0);assert.equal(lens.target,1);
    lens.aim(true,true);
    assert.equal(lens.value,1);assert.equal(lens.moving,false);
    lens.aim(false,true);
    assert.equal(lens.value,0);assert.equal(lens.moving,false);
  }
});

test('The camera approaches the same cut face at every entrance and clears its neighbours',()=>{
  assert.ok(index>=0&&entrances.length>0);
  const ray=new Raycaster(),eyeBox=new Box3();
  for(const aspect of aspects){
    const frames=getFrames(aspect,lock.groove);
    lock.layout(frames);
    for(const key of [null,...entrances]){
      const beam=key??lock.keys[index],t=key?PANORAMA:FIRST_KEY+index;
      lock.pose(t,beam.id,+!!key,-1,1.6,0);
      const start=key?focusCamera(frames[t],beam.pose,beam.long,beam.kind,1):frames[t];
      const end=localPoint(beam.pose,-beam.long*.5);
      const solids=lock.beams.map(b=>({inv:b.part.matrixWorld.clone().invert(),
        half:V(b.long*.5,.469,.469)}));
      let last=start;
      assert.equal(undersideLens(start,beam,0),start);
      for(let i=1;i<=80;i++){
        const frame=undersideLens(start,beam,i/80);
        const loc=project(frame,end);
        const label=[aspect,beam.tag,t,i].join('/');
        assert.ok(loc.x>.03&&loc.x<.97&&loc.y>.03&&loc.y<.97&&loc.d>0,label);
        assert.ok(frame.q.angleTo(last.q)<.05,label);
        for(const {inv,half} of solids){
          eyeBox.max.copy(half);eyeBox.min.copy(half).negate();
          assert.ok(eyeBox.distanceToPoint(frame.p.clone().applyMatrix4(inv))>.065,label);
        }
        if(i%4===0){
          ray.set(frame.p,end.clone().sub(frame.p).normalize());
          assert.equal(lock.pick(ray),beam.id,label);
        }
        last=frame;
      }
      for(const x of [-.5,.5])for(const y of [-.5,.5]){
        const frame=undersideLens(start,beam,1,x,y);
        const at=(u,v)=>apply(V(beam.long*.5,v,u),beam.pose);
        const origin=project(frame,end);
        for(const u of [-.396,.396])for(const v of [-.378,.378]){
          const corner=at(u,v),point=project(frame,corner);
          assert.ok(point.x>.03&&point.x<.97&&point.y>.035&&point.y<.965);
          assert.equal(Math.sign(point.x-origin.x),Math.sign(u));
          assert.equal(Math.sign(point.y-origin.y),Math.sign(v));
          ray.set(frame.p,corner.clone().sub(frame.p).normalize());
          assert.ok(ray.intersectObject(beam.model)[0].point.distanceTo(corner)<.001);
          assert.equal(lock.pick(ray),beam.id);
        }
        const box=sourceBox(frame,beam),link=project(frame,at(0,.295));
        assert.ok(box.x<link.x&&link.x<box.x+box.w&&box.y<link.y&&link.y<box.y+box.h);
        assert.ok(box.y+box.h<.88&&box.x>.1&&box.x+box.w<.9);
      }
    }
  }
});

test('The static crop covers the screen and keeps the source on its inscription',()=>{
  for(const ratio of [...aspects,1.0299,1.03]){
    const {source,imageW,imageH,lens}=readingFrame(ratio);
    assert.ok(imageW>=.999&&imageH>=.999);
    assert.ok(source.x>.1&&source.x+source.w<.9&&source.y>.5&&source.y+source.h<.88);
    const frames=getFrames(lens.width/lens.height,lock.groove);
    lock.layout(frames);
    const beam=lock.keys[index],step=FIRST_KEY+index;
    lock.pose(step,beam.id,0,-1,1.6,0);
    const actual=sourceBox(undersideLens(frames[step],beam,1),beam);
    for(const k in actual)assert.ok(Math.abs(actual[k]-lens.source[k])<.000002,'Run npm run views -- --reading');
  }
});
