import test from 'node:test';
import assert from 'node:assert/strict';
import {Travel,parseLocation,stepTime} from '../site/navigation.js';
import {screens,chapterPath,works,FOCUS,CONTACT,PANORAMA,FIRST_KEY,subjects,pageFor,workAt,shots,notes,links} from '../site/content.js';

function finish(t){
  for(let i=0;t.tween&&i<1000;i++)t.tick(16.67);
  assert.equal(t.tween,null);
  assert.equal(t.step,t.dest);
}

test('Every deep link resolves to its scene, project or branch',()=>{
  assert.equal(screens.length,CONTACT+links.length);
  assert.equal(CONTACT,FOCUS+works.length+1);
  assert.equal(new Set(screens.map(x=>x.slug)).size,screens.length);
  assert.equal(shots.length,works.length);
  for(let n=0;n<screens.length;n++){
    const r=parseLocation(chapterPath(n)+'/');
    assert.equal(r.step,Math.min(n,FOCUS));
    assert.equal(r.id,shots[n-FIRST_KEY]?.id??screens[n].beam??0);
    assert.equal(pageFor(r.step,r.id,r.contact),n);
  }
  for(const [i,p] of works.entries()){
    assert.deepEqual(parseLocation(p.path),{step:FIRST_KEY+i,id:shots[i].id,work:i});
    assert.equal(workAt(FIRST_KEY+i),p);
    assert.equal(workAt(FOCUS+i),p);
  }
  assert.equal(subjects.length,27);
  for(const [i,note] of notes.entries())assert.equal(subjects[note.beam],i);
  for(let i=0;i<subjects.length;i++){
    const n=pageFor(FOCUS,i);
    assert.ok(n>=FOCUS&&n<screens.length);
    assert.equal(workAt(n),works[subjects[i]]);
  }
  for(const url of ['/contact','/scene/contact'])assert.deepEqual(parseLocation(url),{step:PANORAMA,id:0});
  assert.deepEqual(parseLocation('/about'),{step:1,id:0});
  assert.deepEqual(parseLocation('/work'),{step:FIRST_KEY,id:shots[0].id});
  assert.equal(parseLocation('/missing').step,0);
});

test('Each personal introduction has its own address and keeps its lens on a reversal',()=>{
  assert.equal(new Set(links.map(l=>l.beam)).size,links.length);
  assert.equal(new Set(links.map(l=>l.href)).size,links.length);
  assert.equal(links.find(l=>l.label==='Hugging Face').href,'https://huggingface.co/Qing-UU');
  for(const [i,{beam,slug,copy,action,href}] of links.entries()){
    assert.ok(copy&&action&&/^(https:\/\/|mailto:)/.test(href));
    const n=CONTACT+i;
    assert.equal(chapterPath(n),'/scene/'+slug);
    assert.deepEqual(parseLocation(chapterPath(n)),{step:FOCUS,id:beam,contact:true});
    assert.equal(workAt(n),undefined);
    assert.notEqual(pageFor(FOCUS,beam),n);
    const t=new Travel(PANORAMA);
    t.aim(FOCUS,beam,false,true);t.tick(920);
    const at=t.step;
    assert.ok(at>PANORAMA&&at<FOCUS);
    t.aim(PANORAMA,0);t.tick(100);
    assert.ok(t.contact&&t.step<at&&t.id===beam);
    t.aim(FOCUS,beam,false,true);finish(t);
    assert.equal(pageFor(t.step,t.id,t.contact),n);
    // Even the same physical piece must return to the hall when switching
    // from a personal introduction to a saved project close-up.
    t.aim(FOCUS,beam);
    assert.equal(t.tween.stop,PANORAMA);
    assert.ok(t.contact);
    t.tick(t.tween.ms);
    assert.equal(t.step,PANORAMA);
    assert.ok(!t.contact);
    finish(t);
    assert.equal(pageFor(t.step,t.id,t.contact),FOCUS+subjects[beam]);
  }
});

test('The site entry keeps its former socket and accepts saved URLs',()=>{
  const i=works.findIndex(item=>item.slug==='reliarc');
  assert.ok(i>=0);
  assert.equal(works[i].name,'reliarc');
  assert.equal(works[i].source,'https://github.com/qinghuan-yu/reliarc-site');
  assert.equal(shots[i].tag,'z22');
  for(const old of ['esp32-gif-player','reliarc-site']){
    for(const path of ['/scene/reliarc','/work/reliarc','/scene/reliarc-note']){
      assert.deepEqual(parseLocation(path.replace('reliarc',old)+'/'),parseLocation(path));
    }
  }
});

test('One continuous last scroll from the final key to the atrium, also in reverse',()=>{
  assert.deepEqual(parseLocation('/scene/release'),{step:PANORAMA,id:0});
  assert.deepEqual(parseLocation('/scene/terraces'),{step:PANORAMA,id:0});
  assert.equal(chapterPath(PANORAMA),'/scene/atrium');
  assert.equal(PANORAMA,FIRST_KEY+works.length);
  assert.ok(!screens.some(s=>s.slug==='release'));
  assert.equal(stepTime.length,PANORAMA);
  for(const dir of [1,-1]){
    const t=new Travel(dir===1?PANORAMA-1:PANORAMA);
    t.aim(t.step+dir);
    const route=t.tween;
    assert.equal(route.stop,t.dest);
    for(let n=0;n<100;n++){
      const previous=t.step;
      t.tick(route.ms/100);
      assert.ok(dir*(t.step-previous)>0);
      if(n<99)assert.equal(t.tween,route);
    }
    finish(t);
  }
});

test('Opening and flight retain their reading time on direct trips and on the return',()=>{
  const pairs=[[0,1],[1,0]];
  for(let n=0;n<PANORAMA;n++)pairs.push([n,PANORAMA],[PANORAMA,n]);
  for(const [from,to] of pairs){
    const r=new Travel(from);
    r.aim(to);
    let flight=0,release=0,contact=0,peak=0;
    while(r.tween){
      r.tick(4);
      if(r.step>.42&&r.step<.85)contact+=4;
      if(r.step>PANORAMA-1&&r.step<PANORAMA){
        flight+=4;
        peak=Math.max(peak,Math.abs(r.tween.velocity)*1000);
        if(r.step>PANORAMA-.88&&r.step<PANORAMA-.32)release+=4;
      }
    }
    if(!from||!to)assert.ok(contact>=1500,'Silk crossed the visible grooves in '+contact+' ms');
    if(Math.max(from,to)===PANORAMA){
      assert.ok(Math.abs(flight-stepTime[PANORAMA-1])<=4);
      assert.ok(flight>=3800&&release>=1650&&peak<.34,'Flight too fast from '+from+' to '+to);
    }else assert.ok(contact>1650&&stepTime[0]>=3800);
  }
});

test('Each through-stop preserves nonzero physical speed in both directions',()=>{
  for(const [from,to] of [[0,PANORAMA],[PANORAMA,0],[1,8],[5,0],[3,PANORAMA],[PANORAMA,4]]){
    const t=new Travel(from);
    t.aim(to);
    const {parts}=t.tween;
    for(const [i,part] of parts.entries()){
      if(!i)continue;
      const speed=ms=>{
        const route=new Travel(from);
        route.aim(to);route.tick(ms);
        const v=Math.abs(route.tween.velocity);
        const position=route.tween.phase*route.tween.distance;
        route.tick(.001);
        const measured=(route.tween.phase*route.tween.distance-position)/.001;
        assert.ok(Math.abs(v-measured)<1e-8);
        return v;
      };
      const left=speed(part.begin-.01),right=speed(part.begin+.01);
      assert.ok(left>0&&right>0);
      assert.ok(Math.abs(left-right)<1e-8,from+' to '+to+' at '+part.from);
    }
  }
});

test('Reverse on the current sightline, return to the panorama before changing branches',()=>{
  const t=new Travel(PANORAMA);
  t.aim(FOCUS,1);t.tick(470);
  const at=t.step;
  assert.ok(at>PANORAMA&&at<FOCUS);
  t.aim(PANORAMA);
  assert.equal(t.step,at);
  t.tick(200);
  assert.ok(t.step<at&&t.step>PANORAMA);
  t.aim(FOCUS,3);
  assert.equal(t.id,1);
  assert.equal(t.tween.stop,PANORAMA);
  t.tick(2000);
  assert.equal(t.step,PANORAMA);
  assert.equal(t.id,3);
  finish(t);
  t.aim(FOCUS,26);
  assert.equal(t.tween.stop,PANORAMA);
  finish(t);
  assert.equal(t.id,26);
  t.aim(0);
  assert.equal(t.tween.stop,PANORAMA);
  finish(t);
  t.aim(FOCUS,0);
  assert.equal(t.tween.stop,PANORAMA);
  finish(t);
  assert.equal(t.id,0);
});

test('Instant navigation and rapid reversals leave no stale animation behind',()=>{
  const stay=new Travel(FIRST_KEY);
  stay.aim(PANORAMA-1);
  stay.aim(FIRST_KEY);
  assert.equal(stay.tween,null);
  const t=new Travel();
  for(const current of [2,6,3,7,8,9,10,5,4,0,10]){
    const before=t.step;
    t.aim(current,3);
    assert.equal(t.step,before);
    t.tick(180);
  }
  t.aim(FOCUS,1,true);
  assert.equal(t.id,1);
  assert.equal(t.step,FOCUS);
  assert.equal(t.tween,null);
});

test('A second scroll carries velocity through the first stop and never overshoots',()=>{
  for(const dir of [-1,1]){
    const t=new Travel(4);
    t.aim(4+dir);
    t.tick(600);
    const velocity=t.tween.velocity,from=t.step;
    assert.ok(velocity*dir>0);
    t.aim(4+2*dir);
    assert.ok(Math.abs(t.tween.velocity-velocity)<1e-10);
    t.tick(.01);
    assert.ok(Math.abs((t.step-from)/.01-velocity)<1e-6);
    while(t.tween){
      const prev=t.step;
      t.tick(16);
      assert.ok((t.step-prev)*dir>0);
      assert.ok((t.dest-t.step)*dir>=0);
    }
  }
});
