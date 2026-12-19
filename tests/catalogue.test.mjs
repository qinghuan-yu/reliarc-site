import test from 'node:test';
import assert from 'node:assert/strict';
import {stat} from 'node:fs/promises';
import {projects,defineProjects} from '../site/projects.js';
import {hangers,available,assignSlots} from '../site/slots.js';
import {wide,portrait,square} from '../site/views/positions.js';

// Node isolates each test file. Supply the full collection before loading
// the scene modules, including an insertion before the first authored work.
const assigned=assignSlots(projects);
const extra=available.filter(s=>!assigned.includes(s));
const samples=extra.map((s,i)=>({slug:'test-'+i,name:'Example '+i,repo:'test-'+i}));
const combined=defineProjects([...samples,...projects.map((p,i)=>({...p,slot:assigned[i].tag}))]);
projects.splice(0,projects.length,...combined);
const {shots,notes,subjects,FOCUS,PANORAMA,FIRST_KEY,chapterPath,workAt,pageFor,thumbnail}=await import('../site/content.js');
const {Travel,stepTime,parseLocation,Inspection}=await import('../site/navigation.js');
const {makeLock}=await import('../site/joinery.js');
const {makeCourses}=await import('../site/courses.js');
const {V,project,orbitView,openTip,localPoint,getFrames,lensAt,carriageAt,roomScale}=await import('../site/optics.js');
const {Raycaster}=await import('../site/lib/three.module.min.js');
const lock=makeLock({});
const aspects=[1/3,.39,.46,.54,.61,.67,.81,.93,1,1.2,1.201,4/3,1.6,16/9,2.15,2.39,3.55];

test('All spare sockets can be allocated before the pinned works without changing any address',()=>{
  assert.deepEqual(shots,[...extra,...assigned]);
  assert.equal(stepTime.length,PANORAMA);
  assert.ok(stepTime.every(Number.isFinite));
  assert.equal(new Set(lock.keys).size,available.length);
  assert.throws(()=>assignSlots([...projects,{}]),/free/);
  for(const slot of [...hangers,'x22','z21','missing'])assert.throws(()=>assignSlots([{slot}]),/socket/);
  assert.throws(()=>assignSlots([{slot:'y12'},{slot:'y12'}]),/duplicate/);
  assert.throws(()=>defineProjects([...projects,projects[0]]),/duplicate/);
  assert.throws(()=>defineProjects([{...projects[0],slug:'atrium'}]),/reserved/);
  for(const [i,s] of shots.entries()){
    const item=projects[i];
    assert.equal(lock.keys[i].tag,s.tag);
    assert.equal(subjects[s.id],i);
    assert.equal(notes[i].beam,s.id);
    assert.equal(pageFor(FOCUS,s.id),FOCUS+i);
    assert.equal(workAt(FOCUS+i),item);
    assert.deepEqual(parseLocation(chapterPath(FOCUS+i)),{step:FOCUS,id:s.id});
    assert.deepEqual(parseLocation(item.path),{step:FIRST_KEY+i,id:s.id,work:i});
  }
});

test('Every physical socket has reusable WebP views and a matching anchor, including unassigned ones',async()=>{
  for(const [i,s] of shots.entries()){
    for(const format of ['','portrait','square','wide']){
      for(const page of [FIRST_KEY+i,FOCUS+i]){
        const file=new URL('../site'+thumbnail(page,format),import.meta.url);
        assert.ok((await stat(file)).size>600,file.href);
      }
    }
  }
  for(const lens of [wide,portrait,square]){
    const frames=getFrames(lens.width/lens.height,lock.groove);
    lock.layout(frames);
    for(const [i,s] of shots.entries()){
      const at=FIRST_KEY+i,b=lock.keys[i];
      lock.pose(at,-1,0,-1,1.6,0);
      const {x,y}=project(frames[at],localPoint(b.pose,s.pin*b.long/2));
      const [u,v]=lens.anchors[s.tag];
      assert.ok(Math.hypot(x-u,y-v)<.00002,s.tag+' / '+lens.format);
    }
  }
});

test('All overview and detail lenses see the correct tip, including while moving in and out',()=>{
  for(const aspect of aspects){
    const frames=getFrames(aspect,lock.groove),detail=getFrames(aspect,lock.groove,true);
    lock.layout(frames);
    for(const [i,s] of shots.entries()){
      const at=i+FIRST_KEY,b=lock.keys[i],tip=openTip(s);
      const key=s.tag+' at '+aspect;
      assert.ok(frames[at].p.distanceTo(detail[at].p)>1,key);
      assert.ok(frames[at].q.angleTo(detail[at].q)>.1,key);
      for(const study of [0,.25,.5,.75,1]){
        const f=lensAt(frames,detail,at,null,study);
        lock.pose(at,-1,0,-1,0,0,1,null,study);
        assert.ok(tip.distanceTo(localPoint(b.pose,b.long*.5))<1e-5,key);
        assert.equal(lock.pick(new Raycaster(f.p,tip.clone().sub(f.p).normalize())),s.id,key);
        for(const y of [-.469,.469])for(const z of [-.469,.469]){
          const p=project(f,V(-b.long/2,y,z).applyQuaternion(b.pose.q).add(b.pose.p));
          assert.ok(p.d>1&&p.x>0&&p.y>0&&p.x<1&&p.y<1,key+' '+study+' '+JSON.stringify(p));
        }
      }
    }
  }
});

test('Every project has a full turn of silk around the exposed timber in both lenses',()=>{
  const p=V();
  for(const [aspect,n] of [[16/9,232],[.46,144]]){
    const courses=makeCourses(lock,n),frames=getFrames(aspect,lock.groove);
    const {data}=courses.guide.image;
    lock.layout(frames);courses.layout(frames);
    for(const b of lock.keys)for(const inspect of [0,.5,1]){
      const t=FIRST_KEY+b.key;
      lock.pose(t,b.id,0,-1,1.6,0,1,null,inspect);
      courses.pose(t-PANORAMA+1,carriageAt(t,aspect),roomScale(aspect));
      const inverse=b.pose.q.clone().invert();
      // Read the same path the vertex shader sees, in shaft coordinates.
      // Do not count a distant loop that merely crosses it in projection.
      const wraps=[0,n+1].some(start=>{
        let previous,turn=0,min=1,max=-1;
        for(let j=start;j<=start+n;j++){
          p.fromArray(data,4*j).sub(b.pose.p).applyQuaternion(inverse);
          const x=p.x/b.long,r=Math.hypot(p.y,p.z);
          if(Math.abs(x)>.47||r>2.27)continue;
          assert.ok(r>.82,b.tag);
          min=Math.min(min,x);max=Math.max(max,x);
          const angle=Math.atan2(p.z,p.y);
          if(previous!==undefined){
            const delta=angle-previous;
            turn+=Math.atan2(Math.sin(delta),Math.cos(delta));
          }
          previous=angle;
        }
        return max-min>.77&&Math.abs(turn)>2*Math.PI;
      });
      assert.ok(wraps,b.tag+' / '+aspect+' / '+inspect);
    }
    courses.guide.dispose();
  }
});

test('No rotation inside the mouth and no extra extraction on a jump through the full collection',()=>{
  const frames=getFrames(1.78,lock.groove);
  lock.layout(frames);
  for(const [i,s] of shots.entries()){
    const b=lock.keys[i];
    for(let j=0;j<=50;j++){
      const at=FIRST_KEY+i-1+j/50;
      lock.pose(at,-1,0,-1,0,0,1,null,1);
      if(at>=FIRST_KEY&&b.pull<=b.long-b.head-b.socket)assert.ok(b.pose.q.angleTo(b.q)<1e-6,s.tag);
    }
    const from=FIRST_KEY+i,to=FIRST_KEY+(i+11)%shots.length;
    const route=new Travel(from);
    route.aim(to);
    const dt=route.tween.ms/90;
    assert.ok(route.tween.ms<2500);
    for(let j=0;j<=90;j++){
      const path=route.orbit,orbit=path&&orbitView(frames,path);
      lock.pose(route.step,-1,0,-1,0,0,1,orbit);
      for(const beam of lock.keys)if(beam.pull)
        assert.ok([from,to].includes(beam.key+FIRST_KEY),s.tag+' / '+beam.tag);
      route.tick(dt);
    }
    assert.equal(route.step,to);
  }
});

test('The detail drive can reverse at any point and respects reduced motion',()=>{
  for(const delay of [1,73,184,480,900]){
    const d=new Inspection();
    d.aim(true);d.tick(delay);
    const {value,velocity}=d;
    d.aim(false);
    assert.equal(d.value,value);assert.equal(d.velocity,velocity);
    for(let i=0;i<150;i++){
      d.tick(16);
      assert.ok(d.value>=0&&d.value<=1);
    }
    assert.equal(d.value,0);assert.equal(d.moving,false);
    d.aim(true,true);assert.equal(d.value,1);assert.equal(d.moving,false);
  }
});
