import test from 'node:test';
import assert from 'node:assert/strict';
import {open,closed,reading,Demonstration,ruleLayout} from '../site/limit.js';

test('The two stops are the optima of the MCMer stock example',()=>{
  const feasible=[];
  for(let x=0;x<=3.5;x++){
    for(let y=0;x+7*y<=17.5;y++)feasible.push({x,y,value:x+10*y});
  }
  feasible.sort((a,b)=>b.value-a.value);
  const after=feasible.filter(({x,y})=>x+y<=4);
  assert.equal(feasible.length,12);
  assert.equal(after.length,11);
  assert.deepEqual(reading(open).mark,feasible[0]);
  assert.deepEqual(reading(closed).mark,after[0]);
});

test('The dial is extended before reading, and 23 holds until the blade engages',()=>{
  let previous=reading(0),hold=0;
  for(let i=1;i<=750;i++){
    const p=reading(i*.01);
    if(p.extend>0)assert.ok(p.thread>0);
    if(p.index>0)assert.equal(p.extend,1);
    if(p.lift>0)assert.ok(p.index>=2);
    if(p.down>0)assert.equal(p.lift,1);
    if(p.index===3&&!p.lift)hold++;
    if(p.index<previous.index)assert.ok(p.down>0);
    assert.ok(p.down>=previous.down);
    assert.ok(Math.abs(p.index-previous.index)<.06);
    previous=p;
  }
  assert.ok(hold>=72);
  assert.equal(previous.index,2);
  assert.equal(previous.down,1);
});

test('The automatic run waits for the lens, plays once and is reversible by hand',()=>{
  const d=new Demonstration();
  const advance=dt=>d.update(dt,true,true,false);
  assert.equal(d.update(1,true,false,false).time,0);
  const rest=advance(12);
  assert.equal(rest.time,closed);
  assert.deepEqual(advance(900),rest);
  d.toggle();
  const halfway=advance(.43);
  assert.ok(halfway.index>2&&halfway.index<3);
  d.toggle();
  assert.deepEqual(advance(0),halfway);
  assert.deepEqual(advance(1),rest);
  d.toggle();
  assert.equal(advance(1).time,open);
  assert.equal(advance(100).mark.value,23);
  assert.equal(d.update(.5,false,true,false),null);
  assert.equal(advance(0).time,0);
  assert.equal(d.limited,true);
});

test('Interruption retracts from the live pose and reduced motion keeps both outcomes',()=>{
  for(const t of [.13,.64,1.4,2.87,3.32,4.74,5.87,6.18,closed]){
    const d=new Demonstration();
    const p=d.update(t,true,true,false);
    assert.deepEqual(d.update(0,false,true,false),p);
    const q=d.update(.19,false,true,false);
    assert.ok(q.extend<=p.extend&&q.withdraw>0);
    assert.deepEqual(d.update(0,true,true,false),q);
    assert.equal(d.update(.55,false,true,false),null);
    assert.equal(d.update(0,true,false,true).mark.value,22);
    d.toggle();
    assert.equal(d.update(0,true,false,true).mark.value,23);
    assert.equal(d.update(0,false,true,true),null);
  }
});

test('The raised plate and lower rail fit the near and far lenses in both orientations',()=>{
  for(const aspect of [1/3,.45,.6,.77,.88,1,1.2,1.201,4/3,16/9,2.19,32/9]){
    for(const focus of [false,true]){
      const {x,y,width:w}=ruleLayout(aspect,focus);
      assert.ok(x-.54*w>0&&x+.54*w<1);
      assert.ok(y-.536*w*aspect>.02);
      assert.ok(y+.17*w*aspect<.84);
    }
  }
});
