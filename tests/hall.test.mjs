import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {Box3,Line3,Matrix4} from '../site/lib/three.module.min.js';
import {hallFaces,atlasSize} from '../site/architecture.js';
import {exportHall} from '../tools/export-hall.mjs';
import {makeLock} from '../site/joinery.js';
import {makeRig} from '../site/rig.js';
import {FIRST_KEY,PANORAMA,works,subjects} from '../site/content.js';
import {Travel} from '../site/navigation.js';
import {V,localPoint,mainCamera,focusCamera,getFrames,carriageAt,roomScale,smooth,orbitView,project,undersideLens} from '../site/optics.js';

const mesh=hallFaces();
const lock=makeLock({});
const shared={uRoom:{value:1},uOrigin:{value:V()}};
const rig=makeRig(shared,lock);
const ratios=[.393,.462,.56,.60,.636,.667,.72,.8,.9,1,1.2,1.201,1.28,4/3,1.6,16/9,2.18,2.38,3.55];

test('The light texture belongs to the exact mesh and UV charts used by the browser',async()=>{
  const file=path=>readFile(new URL('../'+path,import.meta.url));
  const hash=data=>createHash('sha256').update(data).digest('hex');
  const record=JSON.parse(await file('tools/light.json'));
  assert.equal(hash(exportHall(mesh)),record.mesh,'Regenerate the hall lighting after editing a solid.');
  assert.equal(hash(await file('site/art/bounce.webp')),record.texture);
  // The four quadrants share light. Independent islands must keep their
  // texel gutters even if the atlas packer chooses a different density.
  const occupied=new Uint8Array(atlasSize*atlasSize);
  for(const f of mesh.faces){
    for(const [u,v] of f.uv)assert.ok(u>0&&v>0&&u<1&&v<1);
    if(f.bay>=2)continue;
    const x=Math.round(f.x-3.5),y=Math.round(f.y-3.5);
    const w=f.across+6,h=f.down+6;
    assert.ok(x>=0&&y>=0&&x+w<=atlasSize&&y+h<=atlasSize);
    for(let i=y;i<y+h;i++){
      const row=occupied.subarray(i*atlasSize+x,i*atlasSize+x+w);
      assert.ok(!row.includes(1),'Shared gutter at face '+f.id);
      row.fill(1);
    }
  }
});

// Keep a spatial hash of the hall's convex hexahedra. Check the actual
// six planes after broad-phase culling, including the diagonal haunches.
function collisionTest(){
  const grid=new Map(),cell=x=>Math.floor(x/4);
  const tile=(x,y,z)=>x+64*y+4096*z;
  for(let i=0;i<mesh.faces.length;i+=6){
    const sides=mesh.faces.slice(i,i+6);
    const {min,max}=new Box3().setFromPoints(sides.flatMap(f=>f.p)).expandByScalar(.22);
    const planes=sides.map(({p,n})=>[n,n.dot(p[0])]);
    for(let x=cell(min.x);x<=cell(max.x);x++)
      for(let y=cell(min.y);y<=cell(max.y);y++)
        for(let z=cell(min.z);z<=cell(max.z);z++){
          const k=tile(x,y,z);
          if(!grid.has(k))grid.set(k,[]);
          grid.get(k).push(planes);
        }
  }
  return p=>grid.get(tile(cell(p.x),cell(p.y),cell(p.z)))?.some(
    planes=>planes.every(([n,d])=>n.dot(p)-d<.22)
  )??false;
}

test('The orbit clears the galleries, rigging and plinth through release and approach',()=>{
  const collides=collisionTest();
  const corners=[[-.5,-.5],[.5,-.5],[0,0],[-.5,.5],[.5,.5]];
  const matrix=new Matrix4(),nearest=V(),line=new Line3(),offset=V(),pos=V();
  for(const a of ratios){
    const frames=getFrames(a,lock.groove),scale=roomScale(a);
    shared.uRoom.value=scale;
    lock.layout(frames);
    for(let i=0;i<=PANORAMA*50;i++){
      const t=i/50,origin=carriageAt(t,a);
      const frame=mainCamera(frames,t);
      const glide=smooth(.12,1,t-PANORAMA+1);
      shared.uOrigin.value.copy(origin);
      lock.pose(t,-1,0,-1,1.6,0);
      rig.follow(t);
      for(const [x,y] of corners){
        offset.set(-x*(.24+Math.min(1.32,.88*a)*glide),y*(.14+.63*glide),0)
          .multiplyScalar(smooth(1.64,2,t)).applyQuaternion(frame.q);
        const camera=pos.copy(frame.p).add(offset).add(origin).divideScalar(scale);
        assert.ok(!collides(camera),'Camera at '+a+'/'+t);
      }
      for(let j=0;j<4;j++){
        rig.getMatrixAt(j*6,matrix);
        line.start.set(0,-.5,0).applyMatrix4(matrix);
        line.end.set(0,.5,0).applyMatrix4(matrix);
        line.closestPointToPoint(frame.p,true,nearest);
        assert.ok(nearest.distanceTo(frame.p)>1);
      }
      if(t<PANORAMA-1)continue;
      for(const b of lock.beams){
        for(const sign of [-1,0,1]){
          const p=localPoint(b.pose,sign*b.long/2).add(origin).divideScalar(scale);
          assert.ok(p.y>.8&&p.y<35.4&&!collides(p),'Timber '+b.id+' at '+a+'/'+t);
        }
        if(t!==PANORAMA)continue;
        for(let j=0;j<=20;j++){
          const view=focusCamera(frame,b.pose,b.long,b.kind,j/20);
          assert.ok(!collides(view.p.clone().add(origin).divideScalar(scale)));
        }
      }
    }
  }
});

test('Both approaches to the inscription clear the hall and rig at the limits of parallax',()=>{
  const collides=collisionTest(),matrix=new Matrix4(),line=new Line3(),nearest=V();
  const index=works.findIndex(w=>w.slug==='mcmer');
  for(const aspect of ratios){
    const frames=getFrames(aspect,lock.groove),scale=roomScale(aspect);
    shared.uRoom.value=scale;
    lock.layout(frames);
    for(const key of [null,...lock.beams.filter(b=>subjects[b.id]===index)]){
      const t=key?PANORAMA:FIRST_KEY+index,b=key??lock.keys[index],origin=carriageAt(t,aspect);
      shared.uOrigin.value.copy(origin);
      lock.pose(t,b.id,+!!key,-1,1.6,0);
      rig.follow(t);
      const base=frames[t];
      for(const x of [-.5,.5])for(const y of [-.5,.5]){
        const shift=V(-x*(.24+(key?Math.min(1.32,.88*aspect):0)),y*(key?.77:.14),0).applyQuaternion(base.q);
        let start={...base,p:base.p.clone().add(shift)};
        if(key)start=focusCamera(start,b.pose,b.long,b.kind,1);
        for(let i=0;i<=50;i++){
          const eye=undersideLens(start,b,i/50,x,y).p;
          const label=[aspect,b.tag,t,x,y,i].join('/');
          assert.ok(!collides(eye.clone().add(origin).divideScalar(scale)),label);
          for(let j=0;j<4;j++){
            rig.getMatrixAt(j*6,matrix);
            line.start.set(0,-.5,0).applyMatrix4(matrix);
            line.end.set(0,.5,0).applyMatrix4(matrix);
            line.closestPointToPoint(eye,true,nearest);
            assert.ok(nearest.distanceTo(eye)>.15,label);
          }
        }
      }
    }
  }
});

test('Direct orbits stay inside the galleries with the lock in frame, including the closed release',()=>{
  const collides=collisionTest(),shift=V(),eye=V();
  for(const aspect of ratios){
    const frames=getFrames(aspect,lock.groove),scale=roomScale(aspect);
    for(let from=FIRST_KEY-1;from<PANORAMA;from++)for(let to=from+2;to<=PANORAMA;to++){
      const route=new Travel(from);
      route.aim(to);
      const dt=route.tween.ms/52;
      for(let j=0;j<52;j++){
        const path=route.orbit;
        if(path){
          const {frame,origin}=orbitView(frames,path);
          const centre=project(frame,V());
          assert.ok(centre.d>0&&centre.x>0&&centre.x<1&&centre.y>0&&centre.y<1);
          const glide=smooth(.12,1,route.step-PANORAMA+1);
          for(const [x,y] of [[-.5,-.5],[.5,-.5],[0,0],[-.5,.5],[.5,.5]]){
            shift.set(-x*(.24+Math.min(1.32,.88*aspect)*glide),y*(.14+.63*glide),0).applyQuaternion(frame.q);
            eye.copy(frame.p).add(shift).add(origin).divideScalar(scale);
            assert.ok(!collides(eye),'Camera at '+aspect+' / '+from+' to '+to+' / '+route.step);
          }
        }
        route.tick(dt);
      }
    }
  }
});

test('The four cables turn with their attached uprights, then retract into the yoke',()=>{
  const frames=getFrames(16/9,lock.groove);
  lock.layout(frames);
  const m=new Matrix4(),top=V(),bottom=V();
  const tags=['y00','y02','y20','y22'];
  const scale=shared.uRoom.value=roomScale(16/9);
  for(const [step,drag] of [[2,0],[2,2.3],[2,-3.5],[4,0],[8,0],[PANORAMA,0]]){
    const origin=carriageAt(step,16/9);
    shared.uOrigin.value.copy(origin);
    lock.pose(step,0,0,-1,1.6,drag);
    rig.follow(step);
    for(const [index,tag] of tags.entries()){
      const b=lock.beams.find(b=>b.tag===tag);
      rig.getMatrixAt(index*6,m);
      top.set(0,.5,0).applyMatrix4(m);
      bottom.set(0,-.5,0).applyMatrix4(m);
      assert.ok(Math.abs((top.y+origin.y)/scale-35.44)<1e-5);
      if(step===PANORAMA)assert.ok(top.distanceTo(bottom)<1);
      else{
        assert.ok(bottom.distanceTo(localPoint(b.pose,-b.long/2))<1e-5);
        assert.ok(top.x*bottom.x+top.z*bottom.z>0);
      }
    }
  }
});
