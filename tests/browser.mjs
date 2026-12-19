import {chromium} from 'playwright';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {server} from '../server.mjs';
import {measureBinding} from './binding.mjs';
import {available,assignSlots} from '../site/slots.js';
import {works,shots,notes,subjects,chapterPath,thumbnail,FIRST_KEY,PANORAMA,FOCUS} from '../site/content.js';
import {open,closed} from '../site/limit.js';

const options={headless:true,args:['--enable-webgl','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']};
const software=process.argv[2]==='software';
if(software)options.args.push('--use-angle=swiftshader');
if(process.env.BROWSER!=='chromium')options.channel=process.env.BROWSER||'chrome';
const browser=await chromium.launch(options);
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base=process.env.SHANHE_PREVIEW||'http://127.0.0.1:'+server.address().port;
const errors=[];
const surfaces=['/art/bounce.webp','/art/bronze.webp','/art/jade.webp'];
const media=/^\/media\/|\/film\.|\/preload\.js|media-manifest|\.(mp4|vtt|webm|mov)(?:$|\?)/i;
const state=p=>p.evaluate(()=>shanhe.state());
const path=p=>new URL(p.url()).pathname;
async function page(width,height,extra={}){
  const p=await browser.newPage({viewport:{width,height},...extra});
  p.setDefaultTimeout(18000);
  p.resources=[];
  p.on('request',r=>{
    const u=new URL(r.url());
    p.resources.push(u.pathname);
    if(media.test(u.pathname)||u.origin!==base)errors.push('unexpected request '+r.url());
  });
  p.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  p.on('pageerror',err=>errors.push(err.message));
  p.on('console',m=>{
    if(m.type()==='error'||/Shader Error|uninitialized variable|feedback loop|GL_INVALID|GL_OUT_OF_MEMORY|framebuffer not complete/i.test(m.text()))errors.push(m.text().slice(0,1024));
  });
  return p;
}
async function noPanels(p){
  const old='.mast nav,#contact,#directory,#menu,#index,#shots,#works,#about,#find,#rest,#ambience,[href^="mailto:"]';
  assert.equal(await p.locator(old).count(),0);
  assert.equal(await p.locator('.mast .mark').isVisible(),true);
  assert.ok(!p.resources.some(url=>/^\/(portfolio|sound|score)\.js$|^\/views\/[^/]+\.webp$/.test(url)));
}
async function enter(p,url='/'){
  await p.goto(base+url+(url.includes('?')?'&':'?')+'inspect');
  await p.waitForFunction(()=>window.shanhe&&document.querySelector('#loading').hidden);
  assert.equal((await state(p)).loading,1);
}
async function settled(p,n,url=chapterPath(n),limit=FOCUS){
  await p.waitForFunction(([n,step])=>{
    const s=shanhe.state();
    return s.page===n&&s.at===step&&!s.moving;
  },[n,Math.min(n,limit)]);
  assert.equal(path(p),url);
  await noPanels(p);
}
async function point(p,id,part=0){
  return p.evaluate(([id,part])=>{
    const {x,y}=shanhe.point(id,part);
    return {hit:shanhe.hit(x,y),x:x*innerWidth,y:y*innerHeight};
  },[id,part]);
}
async function clickAt(p,id){
  const {x,y,hit}=await point(p,id);
  assert.equal(hit,id);
  await p.mouse.click(x,y);
}
async function checkNavigation(){
  const p=await page(1280,720);
  await enter(p);
  assert.equal((await state(p)).mode,'webgl');
  await settled(p,0);
  const bytes=await p.evaluate(()=>[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
    .reduce((sum,e)=>sum+e.encodedBodySize,0));
  console.log('Local initial load (body bytes)',bytes);
  assert.equal(await p.locator('#ticks button').count(),FOCUS);
  assert.equal(await p.locator('#ticks [data-go]').count(),PANORAMA+1);
  for(let i=1;i<=PANORAMA;i++){
    await p.mouse.wheel(0,106);
    if(i===PANORAMA){
      await p.waitForFunction(n=>{const s=shanhe.state();return s.at>n-.69&&s.at<n-.25;},i);
      const passing=await state(p);
      assert.ok(passing.moving);assert.equal(passing.aim,i);
      assert.equal(path(p),chapterPath(i));
    }
    await settled(p,i);
    if(i===2){
      const before=(await state(p)).beams;
      await p.mouse.move(692,345);await p.mouse.down();
      await p.mouse.move(842,348,{steps:9});await p.mouse.up();
      assert.notDeepEqual((await state(p)).beams,before);
      assert.equal((await state(p)).aim,2);
    }
    if(i>=FIRST_KEY&&i<PANORAMA){
      const id=i-FIRST_KEY;
      assert.equal(await p.locator('.verse:not([hidden]) .short-copy h1').textContent(),works[id].name);
      assert.equal(await p.locator('.verse:not([hidden]) .open-project').getAttribute('href'),works[id].path);
    }
  }
  assert.deepEqual(p.resources.filter(f=>f.startsWith('/art/')||f.endsWith('.webp')).sort(),surfaces);
  assert.equal(await p.locator('video,audio').count(),0);
  const home=await state(p);
  assert.equal(home.beams.length,27);
  assert.equal(await p.locator('.mast nav').isVisible(),false);
  assert.equal(await p.locator('.mast .mark').isVisible(),true);
  assert.equal(await p.locator('#choose').isVisible(),true);
  for(let i=0;i<subjects.length;i++)assert.equal((await point(p,i)).hit,i);
  await p.mouse.move(118,420);
  await p.waitForTimeout(685);
  const a=await point(p,1),b=await point(p,20);
  await p.mouse.move(1128,265);
  await p.waitForTimeout(725);
  const c=await point(p,1),d=await point(p,20);
  assert.ok(c.x-a.x>28&&a.y-c.y>5&&c.x-a.x>3*(d.x-b.x)&&d.x>b.x,'physical parallax');
  assert.deepEqual((await state(p)).beams,home.beams);
  for(const id of [...new Set([...notes.map(n=>n.beam),18])]){
    await clickAt(p,id);
    await p.waitForFunction(n=>shanhe.state().at>n+.1&&shanhe.state().at<n+.9,PANORAMA);
    const mid=await state(p);
    assert.notDeepEqual(mid.eye,home.eye);
    assert.deepEqual(mid.beams,home.beams);
    assert.equal(mid.id,id);
    const n=FOCUS+subjects[id];
    await settled(p,n);
    const selected=await state(p);
    assert.deepEqual(selected.beams,home.beams);
    assert.notDeepEqual(selected.direction,mid.direction);
    assert.notDeepEqual(selected.eye,mid.eye);
    if(n===FOCUS+works.length)assert.equal(await p.locator('.note:not([hidden]) a').getAttribute('href'),'/credits.html');
    if(id===shots[0].id){
      await p.click('.verse:not([hidden]) .open-project');await settled(p,n,works[0].path);
      assert.deepEqual((await state(p)).eye,selected.eye);
      await p.keyboard.press('Escape');await settled(p,n);
      await p.keyboard.press('Escape');
    }else if(id===shots[1].id)await p.goBack();
    else if(id===2)await p.mouse.wheel(0,-125);
    else await p.click('#back');
    await settled(p,PANORAMA);
    assert.deepEqual((await state(p)).beams,home.beams);
  }
  await clickAt(p,6);
  await p.waitForFunction(n=>shanhe.state().at>n+.26,PANORAMA);
  await p.keyboard.press('Escape');
  await settled(p,PANORAMA);
  await p.click('#choose');
  assert.equal(await p.locator('#objects .show').count(),notes.length);
  await p.locator('[data-select="'+shots[2].id+'"]').focus();
  await p.keyboard.press('Enter');await settled(p,FOCUS+2);
  await p.keyboard.press('Escape');await settled(p,PANORAMA);
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.select),String(shots[2].id));
  for(const key of ['m','/']){
    await p.keyboard.press(key);
    await settled(p,PANORAMA);
  }
  await p.keyboard.press('Home');await settled(p,0);
  await p.keyboard.press('End');await settled(p,PANORAMA);
  await p.close();
  console.log('OK  single flight, wheel, drag, 27 picks, parallax, dolly, history, keyboard, removed navigation, request audit');
}

async function checkOrbits(){
  const p=await page(1366,768);
  const first=FIRST_KEY,last=PANORAMA-1;
  const tick=n=>p.click('#ticks [data-go="'+n+'"]');
  await enter(p,chapterPath(first));
  async function trace(click,dest,url){
    const source=await state(p);
    await p.evaluate(()=>{
      window.motion=[];
      function record(){
        const {page,at,aim,pulls,direction,moving}=shanhe.state();
        const expanded=document.querySelector('#journey').classList.contains('expanded');
        motion.push({page,at,aim,pulls,direction,moving,expanded});
        window.capture=requestAnimationFrame(record);
      }
      record();
    });
    await click();
    await settled(p,dest,url);
    const frames=await p.evaluate(()=>{
      cancelAnimationFrame(window.capture);
      return motion;
    });
    const end=await state(p);
    assert.ok(frames.some(f=>f.moving&&f.at!==dest));
    assert.notDeepEqual(end.direction,source.direction);
    let departed=false;
    for(const frame of frames){
      if(frame.aim===dest)departed=true;
      if(departed)assert.equal(frame.aim,dest,'Residual input changed the selected stop');
      const viaHall=source.page>=FOCUS&&frame.page===PANORAMA;
      assert.ok(viaHall||frame.page===source.page||frame.page===dest,'Unexpected caption '+frame.page);
      if(frame.page===source.page&&source.work===undefined)assert.equal(frame.expanded,false);
      for(const [i,pull] of frame.pulls.entries()){
        if(i+FIRST_KEY!==dest&&i+FIRST_KEY!==source.page)assert.equal(pull,0,'Skipped key '+i);
      }
    }
    assert.ok(departed);
    if(dest<PANORAMA){
      assert.equal(end.id,shots[dest-FIRST_KEY].id);
      assert.ok(end.pulls[dest-FIRST_KEY]>7);
      assert.equal(await p.locator('#ticks [aria-current]').getAttribute('data-go'),String(dest));
    }
  }
  // A fractional input before the click, then a long, dwindling stream.
  // This used to drift through three more drawers in either direction.
  async function inertialClick(to,sign){
    await p.mouse.wheel(0,17*sign);
    await tick(to);
    assert.equal(await p.locator('#ticks [aria-current]').getAttribute('data-go'),String(to));
    for(let j=0;j<32;j++){
      await p.waitForTimeout(33);
      await p.mouse.wheel(0,sign*(16-j*.35));
    }
  }
  await trace(()=>inertialClick(last,-1),last);
  await trace(()=>inertialClick(first,1),first);
  await trace(()=>tick(last),last);
  await p.click('.verse:not([hidden]) .open-project');
  await settled(p,last,works.at(-1).path);
  await trace(()=>p.click('#next-work'),first,works[0].path);
  await p.click('#close-work');await settled(p,last);
  await trace(()=>tick(first),first);
  await tick(last);
  await p.waitForFunction(n=>shanhe.state().at>n+1,first);
  await tick(first+2);
  await settled(p,first+2);
  assert.equal((await state(p)).pulls.filter(Boolean).length,1);
  await trace(()=>tick(PANORAMA),PANORAMA);
  await clickAt(p,shots[2].id);
  await settled(p,FOCUS+2);
  await trace(()=>tick(first),first);
  await tick(PANORAMA);
  await p.waitForFunction(n=>shanhe.state().at>n+.02&&shanhe.state().at<n+.19,last);
  await trace(()=>tick(first+3),first+3);
  await trace(()=>tick(PANORAMA),PANORAMA);
  await trace(()=>tick(first),first);
  await p.close();
  console.log('OK  direct project moves, residual scroll after a click, wraparound, retargeting and atrium');
}

async function checkWorks(){
  const p=await page(1366,768);
  await enter(p,chapterPath(FIRST_KEY));
  const overview=await state(p);
  await p.click('.verse:not([hidden]) .open-project');
  await p.waitForFunction(()=>shanhe.state().inspect>.1&&shanhe.state().inspect<.9);
  const closer=await state(p);
  assert.notDeepEqual(closer.eye,overview.eye);
  assert.deepEqual(closer.pulls,overview.pulls);
  for(const [i,work] of works.entries()){
    if(i)await p.click('#next-work');
    await settled(p,FIRST_KEY+i,work.path);
    const current=await state(p);
    assert.equal(current.inspect,1);
    assert.deepEqual(current.pulls.flatMap((v,j)=>v?[j]:[]),[i]);
    assert.equal(current.id,shots[i].id);
    const detail=p.locator('.verse:not([hidden]) .work-copy');
    assert.equal(await detail.locator('h1').textContent(),work.name);
    assert.equal(await detail.locator('p').textContent(),work.intro);
    assert.equal(await detail.locator('.repository').getAttribute('href'),work.source);
    assert.equal(await p.locator('video').count(),0);
  }
  await p.click('#close-work');await settled(p,FIRST_KEY);
  await p.click('.verse:not([hidden]) .open-project');await settled(p,FIRST_KEY,works[0].path);
  await p.keyboard.press('Escape');await settled(p,FIRST_KEY);
  await enter(p,works[1].path);
  await p.click('#close-work');await settled(p,FIRST_KEY+1);
  for(const [legacy,frame] of [['/work',FIRST_KEY],['/about',2],['/scene/contact',PANORAMA],['/contact',PANORAMA],['/scene/release',PANORAMA]]){
    await enter(p,legacy);await settled(p,frame);
  }
  await enter(p,'/scene/terraces');await settled(p,PANORAMA);
  await p.close();
  console.log('OK ',works.length,'in-scene detail views, project links, deep links and legacy URLs');
}

async function checkRule(){
  const i=works.findIndex(w=>w.slug==='mcmer');
  if(i<0)return;
  const work=works[i],key=FIRST_KEY+i,beam=shots[i].id;
  const p=await page(1440,820);
  const button='.verse:not([hidden]) .stop-plate';
  const stopAt=(tab,time)=>tab.waitForFunction(t=>shanhe.state().study?.time===t,time);
  await enter(p,chapterPath(key));
  assert.equal((await state(p)).study,null);
  await p.click('.verse:not([hidden]) .open-project');
  await p.waitForFunction(()=>shanhe.state().study?.extend>.12);
  await p.keyboard.press('Escape');
  await settled(p,key);
  assert.equal((await state(p)).study,null);
  await p.click('.verse:not([hidden]) .open-project');
  await settled(p,key,work.path);
  const first=await state(p);
  assert.equal(first.study.beam,beam);
  assert.equal(await p.locator('.verse:not([hidden]) .work-copy p').isVisible(),false);
  await p.waitForFunction(()=>{const a=shanhe.state().study;return a?.index===3&&a.lift===0;});
  await p.waitForFunction(()=>{const a=shanhe.state().study;return a?.lift===1&&a.down===0;});
  await stopAt(p,closed);
  assert.equal((await state(p)).study.mark.value,22);
  assert.deepEqual(first.pulls,(await state(p)).pulls);
  await p.click(button);
  await stopAt(p,open);
  assert.equal((await state(p)).study.mark.value,23);
  assert.equal(await p.locator(button).getAttribute('aria-pressed'),'false');
  await p.locator(button).press('Space');
  await stopAt(p,closed);
  await p.click('#next-work');
  const next=(i+1)%works.length;
  await settled(p,FIRST_KEY+next,works[next].path);
  assert.equal((await state(p)).study,null);
  assert.equal(await p.locator('.stop-plate:visible').count(),0);
  assert.ok(!p.resources.some(f=>f.startsWith('/views/')&&f.endsWith('.webp')));
  await p.close();

  const phone=await page(390,844,{isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await enter(phone,work.path);
  await stopAt(phone,closed);
  await phone.tap(button);
  await stopAt(phone,open);
  await phone.setViewportSize({width:844,height:390});
  await phone.waitForFunction(()=>!shanhe.state().study?.layout.rightEye);
  await stopAt(phone,open);
  await phone.tap('#close-work');await settled(phone,key);
  await phone.tap('.verse:not([hidden]) .open-project');await stopAt(phone,closed);
  assert.equal(await phone.locator(button).getAttribute('aria-pressed'),'true');
  await phone.tap('#close-work');await settled(phone,key);
  await phone.tap('#ticks [data-go="'+PANORAMA+'"]');await settled(phone,PANORAMA);
  await phone.tap('[data-select="'+beam+'"]');await settled(phone,FOCUS+i);
  const closeup=await state(phone);
  await phone.tap('.verse:not([hidden]) .open-project');await stopAt(phone,closed);
  assert.deepEqual((await state(phone)).eye,closeup.eye);
  await phone.tap(button);await stopAt(phone,open);
  await phone.tap('#close-work');await settled(phone,FOCUS+i);
  assert.equal((await state(phone)).study,null);
  await phone.close();
  const still=await page(1280,720);
  await enter(still,work.path+'?simple');
  assert.equal((await state(still)).mode,'print');
  await stopAt(still,closed);
  await still.click(button);await stopAt(still,open);
  assert.equal(still.resources.filter(s=>s==='/views/detail/mcmer.webp').length,1);
  assert.ok(!still.resources.some(s=>s.includes('three.')||s.startsWith('/art/')));
  await still.click('#close-work');await settled(still,key);
  assert.equal(await still.locator('.still-thread').isVisible(),false);
  await still.close();
  console.log('OK  MCMer stop, withdrawal, two entry lenses, keyboard, touch and reduced motion');
}

async function checkResolution(){
  for(const touch of [false,true]){
    const [w,h]=touch?[390,844]:[2260,1319];
    const p=await page(w,h,{hasTouch:touch,isMobile:touch,deviceScaleFactor:touch?3:1,reducedMotion:'reduce'});
    await enter(p,chapterPath(FIRST_KEY+1));
    const probe=()=>p.evaluate(()=>{
      const gl=document.querySelector('#stage').getContext('webgl2');
      const debug=gl.getExtension('WEBGL_debug_renderer_info');
      const cpu=debug&&/swiftshader|llvmpipe|basic render/i.test(gl.getParameter(debug.UNMASKED_RENDERER_WEBGL));
      return {w:gl.drawingBufferWidth,h:gl.drawingBufferHeight,cpu,error:gl.getError()};
    });
    const initial=await probe();
    assert.equal(initial.error,0);
    if(initial.cpu){
      assert.ok(initial.w*initial.h<=435000);
    }else if(touch){
      assert.ok(initial.w>=w*2&&initial.h>=h*2&&initial.w*initial.h<1742000);
    }else{
      assert.deepEqual([initial.w,initial.h],[w,h]);
      for(const [width,height] of [[2560,1440],[3200,1800]]){
        await p.setViewportSize({width,height});
        await p.waitForFunction(prev=>document.querySelector('#stage').width>prev,width===2560?w:2560);
        const frame=await probe();
        assert.equal(frame.error,0);
        if(width===2560)assert.deepEqual([frame.w,frame.h],[width,height]);
        else assert.ok(frame.w>2560&&frame.w*frame.h<=4197000);
      }
    }
    await p.close();
  }
  console.log('OK  desktop pixel grid, large viewport cap and high-density touch budget');
}

async function checkTouch(){
  const p=await page(390,844,{hasTouch:true,isMobile:true,deviceScaleFactor:2});
  await enter(p,chapterPath(PANORAMA-1));
  const session=await p.context().newCDPSession(p);
  const contact=(type,y)=>session.send('Input.dispatchTouchEvent',{type,touchPoints:y?[{x:165,y}]:[]});
  await contact('touchStart',605);
  for(const y of [577,491,396,322,217])await contact('touchMove',y);
  await contact('touchEnd');await settled(p,PANORAMA);
  const site=await state(p);
  assert.equal(site.mode,'webgl');
  assert.equal(await p.locator('.mast nav').isVisible(),false);
  for(let i=0;i<27;i++)assert.equal((await point(p,i)).hit,i);
  for(const [i,{beam:id}] of notes.entries()){
    const {x,y}=await point(p,id);
    await p.touchscreen.tap(x,y);await settled(p,FOCUS+i);
    assert.deepEqual((await state(p)).beams,site.beams);
    await p.tap('#back');await settled(p,PANORAMA);
  }
  await p.setViewportSize({width:844,height:390});
  await p.waitForFunction(()=>innerWidth>innerHeight);
  await p.tap('[data-select="6"]');await settled(p,FOCUS+works.length);
  assert.equal(await p.locator('.note:not([hidden]) a').getAttribute('href'),'/credits.html');
  await p.tap('#back');await settled(p,PANORAMA);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForFunction(()=>shanhe.state().paused);
  await p.tap('#ticks [data-go="2"]');await settled(p,2);
  await p.tap('#ticks [data-go="4"]');
  await settled(p,4);
  await p.tap('.verse:not([hidden]) .open-project');await settled(p,4,works[1].path);
  await p.tap('#close-work');await settled(p,4);
  await p.close();
  console.log('OK  simulated touch, portrait and landscape, all primary picks and reduced motion');
}

async function checkEntry(){
  const p=await page(1080,640);
  // Keep the last rendered frame available between callbacks while an
  // actual room texture is in flight. Production uses the default buffer.
  await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,options){
      return get.call(this,type,type==='webgl2'?{...options,preserveDrawingBuffer:true}:options);
    };
    window.sampleSilk=()=>{
      const canvas=document.querySelector('#stage');
      const gl=canvas.getContext('webgl2'),w=canvas.width,h=canvas.height;
      const pixels=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let left=0,centre=0,right=0;
      for(let i=0;i<pixels.length;i+=4){
        if(pixels[i]<68)continue;
        const x=i/4%w/w;
        if(x<.21)left++;
        if(x>.46&&x<.54)centre++;
        if(x>.79)right++;
      }
      return {left,centre,right};
    };
  });
  let release;
  const wait=new Promise(resolve=>{release=resolve;});
  await p.route('**/art/bounce.webp',async r=>{await wait;await r.continue();});
  const open=enter(p);
  try{
    await p.waitForFunction(()=>document.querySelector('#loading.weaving output')?.textContent==='24%');
    await p.waitForFunction(()=>{
      const {left,right}=sampleSilk();
      return left>800&&right>800;
    });
    const early=await p.evaluate(()=>sampleSilk());
    assert.ok(early.centre<(early.left+early.right)*.06,JSON.stringify(early));
    assert.equal(await p.locator('.mast').isVisible(),false);
    assert.equal(await p.locator('#loading .hairline').isVisible(),false);
  }finally{release();}
  await open;
  assert.ok((await p.evaluate(()=>sampleSilk())).centre>700);
  const change=await p.evaluate(()=>{
    const gl=document.querySelector('#stage').getContext('webgl2');
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    const read=t=>{
      shanhe.freeze(t);
      const a=new Uint8Array(w*h*4);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);
      return a;
    };
    const a=read(.25),b=read(.25001);
    let sum=0;
    for(let i=0;i<a.length;i+=4)sum+=Math.abs(a[i]-b[i]);
    return sum/(w*h);
  });
  assert.ok(change<.6,'The hall layer must not flash over the ink ('+change+')');
  await p.evaluate(()=>shanhe.freeze(1));
  assert.ok((await p.locator('#journey').getAttribute('aria-label')).endsWith('RELIARC'));
  await p.close();
  console.log('OK  delayed texture, two advancing banks of silk, continuous dark ground and engraved name');
}

async function checkSilk(){
  const p=await page(1152,648,{reducedMotion:'reduce'});
  await enter(p);
  const bound=await p.evaluate(measureBinding);
  assert.ok(bound.samples>12000&&bound.tail>500&&bound.slip<.0031,JSON.stringify(bound));
  console.log('OK  silk stays within its own groove as the wire lights up',bound);
  assert.equal(await p.locator('#loading.weaving').count(),0);
  assert.equal((await state(p)).mode,'webgl');
  const samples=await p.evaluate(hall=>{
    const canvas=document.querySelector('#stage');
    const gl=canvas.getContext('webgl2');
    function sample(step,seconds,left,top,w,h){
      shanhe.freeze(step,0,seconds);
      const pixels=new Uint8Array(w*h*4);
      gl.readPixels(left,canvas.height-top-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    }
    // The two braids turn around opposite sides of the plinth.
    // Sample each inside the bend with the camera fixed.
    const regions=[[0,32,253,285,215],[0,825,232,268,202],[hall,357,175,132,123],[hall,654,363,141,129]];
    return regions.map(([step,...region])=>{
      const start=sample(step,1.6,...region),eye=shanhe.state().eye;
      const next=sample(step,3.2,...region),moved=shanhe.state().eye;
      const repeat=sample(step,1.6,...region);
      let changing=0,noise=0;
      for(let i=0;i<start.length;i+=4){
        if(Math.abs(next[i]-start[i])>14)changing++;
        if(Math.abs(repeat[i]-start[i])>2)noise++;
      }
      return {step,eye,moved,change:changing*4/start.length,noise:noise*4/start.length};
    });
  },PANORAMA);
  for(const s of samples){
    assert.deepEqual(s.eye,s.moved);
    assert.ok(s.change>.025&&s.noise<.002,JSON.stringify(s));
  }
  assert.deepEqual(p.resources.filter(f=>f.endsWith('.webp')).sort(),surfaces);
  for(const [width,height] of [[320,568],[390,844],[640,360],[844,390],[1366,768]]){
    await p.setViewportSize({width,height});
    const outside=await p.evaluate(async({focus,ids})=>{
      await new Promise(requestAnimationFrame);
      const errors=[];
      for(let i=2;i<focus+ids.length;i++){
        shanhe.freeze(Math.min(focus,i),ids[i-focus]??0);
        for(const el of document.querySelectorAll('.pin span,.verse:not([hidden]) .short-copy')){
          const r=el.getBoundingClientRect();
          if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)
            errors.push([i,el.textContent,r.left,r.right,r.top,r.bottom]);
        }
      }
      return errors;
    },{focus:FOCUS,ids:notes.map(n=>n.beam)});
    assert.deepEqual(outside,[],width+'x'+height+' '+JSON.stringify(outside));
  }
  await p.close();
  console.log('OK  moving ridges and plinth braids at a fixed camera, repeatable poses, captions and pin labels');
}

async function checkCatalogue(){
  // Intercept just the catalogue in these isolated tabs. Test free and
  // pinned assignments with identical URLs, controls and assets to a visit.
  const free=available.length-works.length;
  if(free<1)return;
  const pinned=assignSlots(works);
  const spare=available.filter(s=>!pinned.includes(s));
  const rows=Array.from({length:free},(_,i)=>({
    name:i===0?'Study & Tools':'Study '+(i+1),repo:'test-'+i,slug:'test-'+i
  }));
  const catalogue=`import {projects as existing,defineProjects} from '/projects.js?source';
    export const projects=defineProjects([...${JSON.stringify(rows)},...existing]);`;
  const count=available.length,hall=FIRST_KEY+count;
  for(const simple of [false,true]){
    const p=await page(390,844,{reducedMotion:'reduce',isMobile:true,hasTouch:true});
    await p.route('**/projects.js',r=>r.fulfill({contentType:'text/javascript',body:catalogue}));
    await enter(p,'/scene/test-0'+(simple?'?simple':''));
    const check=async(n,url)=>{
      await settled(p,n,url,hall+1);
      assert.equal((await state(p)).mode,simple?'print':'webgl');
    };
    await check(FIRST_KEY,'/scene/test-0');
    assert.equal(await p.locator('#ticks button').count(),hall+1);
    const pin=p.locator('#objects .pin');
    assert.equal(await pin.getAttribute('data-beam'),String(spare[0].id));
    await pin.tap();
    await check(FIRST_KEY,'/work/test-0');
    assert.equal(await p.locator('.verse:not([hidden]) .work-copy h1').textContent(),rows[0].name);
    await p.tap('#close-work');await check(FIRST_KEY,'/scene/test-0');
    for(const [width,height] of [[320,568],[844,390],[390,844]]){
      await p.setViewportSize({width,height});
      const ok=await p.evaluate(()=>{
        const box=document.querySelector('#next').getBoundingClientRect();
        return [...document.querySelectorAll('#ticks button')].every(el=>{
          const r=el.getBoundingClientRect();
          return r.left>=0&&r.right<=box.left+.5&&r.bottom<=innerHeight&&r.height>=23;
        })&&box.right<=innerWidth+12;
      });
      assert.ok(ok,'Crowded ticks at '+width+'x'+height);
    }
    for(const i of [...rows.keys(),free,count-1]){
      const at=FIRST_KEY+i,work=i<free?rows[i]:works[i-free];
      await p.tap('#ticks [data-go="'+at+'"]');
      await check(at,'/scene/'+work.slug);
      assert.equal(await p.locator('.verse:not([hidden]) .short-copy h1').textContent(),work.name);
      const id=+(await pin.getAttribute('data-beam'));
      assert.equal(id,(i<free?spare[i]:pinned[i-free]).id);
      if(!simple){
        const s=await state(p);
        assert.deepEqual(s.pulls.flatMap((v,j)=>v?[j]:[]),[i]);
        assert.equal((await point(p,id,1)).hit,id);
      }
    }
    await p.tap('#ticks [data-go="'+hall+'"]');
    await check(hall,'/scene/atrium');
    for(const [width,height] of [[320,568],[844,390],[390,844]]){
      await p.setViewportSize({width,height});
      const blocked=await p.evaluate(async()=>{
        await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
        const errors=[];
        for(let i=0;i<27;i++){
          const {x,y}=shanhe.point(i);
          const el=document.elementFromPoint(x*innerWidth,y*innerHeight);
          const hit=el.closest('.pin')?.dataset.select??
            (['stage','print'].includes(el.id)?shanhe.hit(x,y):-1);
          if(Number(hit)!==i)errors.push([i,hit,el.outerHTML.slice(0,80),x*innerWidth,y*innerHeight]);
        }
        return errors;
      });
      assert.deepEqual(blocked,[],'Obscured tenon '+width+'x'+height+' '+JSON.stringify(blocked));
    }
    await p.focus('[data-select="'+spare[0].id+'"]');await p.keyboard.press('Enter');
    await check(hall+1,'/scene/test-0-note');
    await p.tap('#back');await check(hall,'/scene/atrium');
    await p.focus('[data-select="'+pinned[0].id+'"]');await p.keyboard.press('Enter');
    await check(hall+1+free,'/scene/'+notes[0].slug);
    const files=p.resources.filter(url=>url.startsWith('/views/')&&url.endsWith('.webp'));
    if(simple)assert.ok(files.length>=rows.length);
    else assert.deepEqual(files,[]);
    await p.close();
  }
  console.log('OK  spare slots, stable addresses, real taps, crowded rails and pre-rendered fallback');
}

async function checkFallback(){
  const p=await page(1152,648);
  await p.addInitScript(()=>{
    const get=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...args){
      return type==='webgl2'?null:get.call(this,type,...args);
    };
  });
  await enter(p,chapterPath(PANORAMA));
  assert.equal((await state(p)).mode,'print');
  assert.equal(await p.locator('.mast nav').isVisible(),false);
  assert.ok(!p.resources.some(f=>f.includes('three.')||f.startsWith('/art/')));
  assert.ok(p.resources.includes(thumbnail(PANORAMA,'wide')));
  for(const [i,{beam:id}] of notes.entries()){
    assert.equal((await point(p,id)).hit,id);
    await p.click('[data-select="'+id+'"]');await settled(p,FOCUS+i);
    await p.click('#back');await settled(p,PANORAMA);
  }
  for(const [width,height,format] of [[820,940,'square'],[360,740,'portrait']]){
    await p.setViewportSize({width,height});
    const path=thumbnail(PANORAMA,format);
    await p.waitForFunction(path=>getComputedStyle(document.querySelector('#print'),'::after')
      .backgroundImage.includes(path),path);
    await p.waitForFunction(path=>performance.getEntriesByType('resource').some(r=>r.name.endsWith(path)),path);
    for(let id=0;id<27;id++){
      const {x,y,hit}=await point(p,id);
      assert.ok(x>0&&x<width&&y>0&&y<height);
      assert.equal(hit,id);
    }
    await p.click('[data-select="'+shots[1].id+'"]');await settled(p,FOCUS+1);
    await p.click('#back');await settled(p,PANORAMA);
  }
  await p.click('#ticks [data-go="'+(PANORAMA-1)+'"]');await settled(p,PANORAMA-1);
  await p.click('.verse:not([hidden]) .open-project');await settled(p,PANORAMA-1,works.at(-1).path);
  await p.close();
  const still=await page(1152,648,{reducedMotion:'reduce'});
  const url=thumbnail(2,'wide');
  let release;
  const held=new Promise(resolve=>{release=resolve;});
  await still.route('**'+url,async route=>{
    await held;
    await route.continue();
  });
  const requested=still.waitForRequest(base+url);
  const opening=enter(still,chapterPath(2)+'?simple');
  try{
    await requested;
    const waiting=await still.evaluate(async()=>{
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const el=document.querySelector('#loading');
      return !el.hidden&&!el.classList.contains('done');
    });
    assert.ok(waiting,'The first still must arrive before the seal opens');
  }finally{release();}
  await opening;
  assert.equal(still.resources.filter(u=>u===url).length,1);
  assert.equal((await state(still)).page,2);
  await still.close();
  console.log('OK  unavailable WebGL keeps navigation and content usable');
}

// Exercise the reduced WebGL shaders separately from the stills used when
// WebGL is entirely unavailable. Read back the same frame as the draw.
async function checkSoftware(){
  const p=await page(1152,648,{reducedMotion:'reduce'});
  await enter(p);
  assert.equal((await state(p)).mode,'webgl');
  const samples=await p.evaluate(hall=>{
    const gl=document.querySelector('#stage').getContext('webgl2');
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    const image=new Uint8Array(w*h*4);
    const frames=[0,1,2,4,5,hall-.53,hall,hall+1].map(step=>{
      shanhe.freeze(step,0,1.6);
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,image);
      let min=255,max=0,energy=0;
      for(let i=1;i<image.length;i+=4*31){
        const v=image[i];
        min=Math.min(min,v);max=Math.max(max,v);energy+=v;
      }
      return {range:max-min,energy,error:gl.getError()};
    });
    return {w,h,frames};
  },PANORAMA);
  assert.ok(samples.w*samples.h<=435000,'Expected the software resolution budget');
  for(const frame of samples.frames){
    assert.equal(frame.error,0);
    assert.ok(frame.range>70,'Missing detail in a software frame');
  }
  assert.equal(new Set(samples.frames.map(f=>f.energy)).size,samples.frames.length);
  await p.close();
  console.log('OK  software WebGL renders distinct, non-empty frames from silk to closeup');
}

try{
  const suite=software?{software:checkSoftware}:{entry:checkEntry,resolution:checkResolution,navigation:checkNavigation,orbits:checkOrbits,works:checkWorks,rule:checkRule,touch:checkTouch,silk:checkSilk,fallback:checkFallback,catalogue:checkCatalogue};
  for(const [name,check] of Object.entries(suite)){
    if(process.argv[2]&&name!==process.argv[2])continue;
    await check();
  }
  assert.deepEqual(errors,[]);
} catch(e) {
  for(const ctx of browser.contexts())for(const p of ctx.pages()){
    const s=await state(p).catch(()=>({}));
    console.error({url:p.url(),page:s.page,at:s.at,id:s.id,mode:s.mode,errors});
  }
  throw e;
} finally{
  await browser.close();server.close();
}
