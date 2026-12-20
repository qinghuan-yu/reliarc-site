import {chromium} from 'playwright';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {server} from '../server.mjs';
import {measureSilk} from './binding.mjs';
import {available,assignSlots} from '../site/slots.js';
import {works,links,shots,notes,chapterPath,thumbnail,FIRST_KEY,PANORAMA,FOCUS,CONTACT} from '../site/content.js';
import {profile} from '../site/copy.js';

const options={headless:true,args:['--enable-webgl','--disable-background-timer-throttling','--disable-backgrounding-occluded-windows']};
const software=process.argv[2]==='software';
if(software)options.args.push('--use-angle=swiftshader');
if(process.env.BROWSER!=='chromium')options.channel=process.env.BROWSER||'chrome';
const browser=await chromium.launch(options);
server.listen(0,'127.0.0.1');
await once(server,'listening');
const base=process.env.RELIARC_PREVIEW||'http://127.0.0.1:'+server.address().port;
const siteTitle='reliarc//personal-node';
const errors=[];
const surfaces=['/art/bounce.webp','/art/bronze.webp','/art/jade.webp'];
const media=/^\/media\/|\/film\.|\/preload\.js|media-manifest|\.(mp4|vtt|webm|mov)(?:$|\?)/i;
const state=p=>p.evaluate(()=>reliarc.state());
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
  const old='.mast nav,#ticks,#contact,#directory,#menu,#index,#shots,#works,#about,#find,#rest,#ambience,#choose,#next-work';
  assert.equal(await p.locator(old).count(),0);
  assert.equal(await p.title(),siteTitle);
  assert.equal(await p.locator('a[href^="mailto:"]').count(),Number(path(p)==='/scene/email'));
  assert.equal(await p.locator('#objects a[target],#objects a[href^="http"],#objects a[href^="mailto:"]').count(),0);
  assert.equal(await p.locator('.mast .mark').isVisible(),true);
  assert.ok(!p.resources.some(url=>/^\/(portfolio|sound|score)\.js$|^\/views\/[^/]+\.webp$/.test(url)));
}
async function enter(p,url='/'){
  await p.goto(base+url+(url.includes('?')?'&':'?')+'inspect');
  await p.waitForFunction(()=>window.reliarc&&document.querySelector('#loading').hidden);
  assert.equal((await state(p)).loading,1);
}
async function settled(p,n,url=chapterPath(n),limit=FOCUS){
  await p.waitForFunction(([n,step])=>{
    const s=reliarc.state();
    return s.page===n&&s.at===step&&!s.moving;
  },[n,Math.min(n,limit)]);
  assert.equal(path(p),url);
  await noPanels(p);
}
async function point(p,id,part=0){
  return p.evaluate(([id,part])=>{
    const {x,y}=reliarc.point(id,part);
    return {hit:reliarc.hit(x,y),x:x*innerWidth,y:y*innerHeight};
  },[id,part]);
}
async function clickAt(p,id){
  const {x,y,hit}=await point(p,id);
  assert.equal(hit,id);
  await p.mouse.click(x,y);
}

// Exercise the real controls and cancel just the external default action.
// A test run must never send mail or open someone else's site.
async function checkLinks(p,{touch=false,activate=false,hall=PANORAMA}={}){
  assert.equal(await p.locator('#objects').getAttribute('aria-label'),'个人链接');
  assert.equal(await p.locator('#objects button').count(),0);
  assert.equal(await p.locator('#credits, a[href="/credits.html"]').count(),0);
  assert.equal(await p.locator('.control :is(a,button):visible').count(),0);
  assert.equal(await p.locator('#objects a').count(),links.length);
  assert.equal(await p.locator('.destination-link[href]').count(),0);
  const targets=await p.locator('#objects a').evaluateAll(async els=>{
    await document.fonts.ready;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const mast=document.querySelector('.mast a').getBoundingClientRect();
    return els.map(a=>{
      const span=a.querySelector('span');
      const {left,right,top,bottom}=span.getBoundingClientRect();
      const style=getComputedStyle(span);
      const x=(left+right)/2,y=(top+bottom)/2;
      const visible=Number(style.opacity)===1&&Number(getComputedStyle(a.parentNode).opacity)===1&&
        left>=0&&right<=innerWidth&&top>=0&&bottom<=innerHeight&&
        (left>=mast.right||right<=mast.left||top>=mast.bottom||bottom<=mast.top);
      return {label:span.textContent,href:a.getAttribute('href'),id:+a.dataset.beam,
        visible,hit:document.elementFromPoint(x,y)?.closest('a')===a,target:a.target,
        x,y,left,top,right,bottom};
    });
  });
  for(const [i,t] of targets.entries()){
    const {label,slug,beam}=links[i];
    assert.ok(t.visible&&t.hit,JSON.stringify({t,size:p.viewportSize()}));
    assert.deepEqual([t.label,t.href,t.id,t.target],[label,'/scene/'+slug,beam,'']);
    for(const other of targets.slice(i+1))
      assert.ok(t.right<=other.left||other.right<=t.left||t.bottom<=other.top||other.bottom<=t.top,
        JSON.stringify([t,other,p.viewportSize()]));
  }
  if(!activate)return;
  await p.evaluate(()=>{
    if(!window.openedLinks)document.addEventListener('click',e=>{
      const a=e.target.closest('.destination-link[href]');
      if(a){e.preventDefault();window.openedLinks.push(a.getAttribute('href'));}
    },true);
    window.openedLinks=[];
  });
  const firstContact=CONTACT+2*(hall-PANORAMA);
  for(const [i,{id,href}] of targets.entries()){
    const pin=p.locator('#objects a[data-beam="'+id+'"]');
    const link=links[i],n=firstContact+i;
    if(touch)await pin.locator('span').tap();
    else if(i%2)await pin.press('Enter');
    else await pin.locator('span').click();
    await settled(p,n,href,hall+1);
    assert.equal((await state(p)).id,id);
    assert.deepEqual(await p.evaluate(()=>openedLinks),[]);
    assert.equal(await p.locator('#objects .pin').count(),0);
    const intro=p.locator('.destination:not([hidden])');
    assert.equal(await intro.locator('h1').textContent(),link.label);
    assert.equal(await intro.locator('p').textContent(),link.copy);
    const action=intro.locator('a');
    assert.equal(await action.getAttribute('href'),link.href);
    assert.equal((await action.textContent()).trim(),link.action);
    assert.equal(await action.getAttribute('target'),link.href.startsWith('mailto:')?null:'_blank');
    if(touch)await action.tap();
    else if(i%2){
      await p.keyboard.press('Tab');
      assert.ok(await action.evaluate(a=>document.activeElement===a));
      await p.keyboard.press('Enter');
    }else await action.click();
    assert.deepEqual(await p.evaluate(()=>openedLinks.splice(0)),[link.href]);
    if(touch)await p.tap('#back');
    else if(i%2)await p.keyboard.press('Escape');
    else await p.click('#back');
    await settled(p,hall,'/scene/atrium',hall+1);
    assert.equal(await p.locator('.destination-link[href]').count(),0);
    assert.equal(await p.locator('#objects a').count(),links.length);
  }
  assert.equal(path(p),chapterPath(PANORAMA));
}

async function checkNavigation(){
  const p=await page(1280,720);
  await enter(p);
  assert.equal((await state(p)).mode,'webgl');
  await settled(p,0);
  const bytes=await p.evaluate(()=>[...performance.getEntriesByType('navigation'),...performance.getEntriesByType('resource')]
    .reduce((sum,e)=>sum+e.encodedBodySize,0));
  console.log('Local initial load (body bytes)',bytes);
  assert.equal(await p.locator('.opening h1').textContent(),'reliarc');
  assert.ok((await p.locator('#next').boundingBox()).x>p.viewportSize().width/2);
  for(let i=1;i<=PANORAMA;i++){
    await p.mouse.wheel(0,106);
    if(i===PANORAMA){
      await p.waitForFunction(n=>{const s=reliarc.state();return s.at>n-.69&&s.at<n-.25;},i);
      const passing=await state(p);
      assert.ok(passing.moving);assert.equal(passing.aim,i);
      assert.equal(path(p),chapterPath(i));
    }
    await settled(p,i);
    if(i===2){
      assert.equal(await p.locator('.signature h1').textContent(),profile.lab);
      assert.equal(await p.locator('.signature p').textContent(),'我的项目库');
      assert.ok(await p.locator('.signature p').isVisible());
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
  assert.ok(!p.resources.includes('/plain.css'));
  assert.equal(await p.locator('video,audio').count(),0);
  const home=await state(p);
  assert.equal(home.beams.length,27);
  assert.equal(await p.locator('.mast nav').isVisible(),false);
  assert.equal(await p.locator('.mast .mark').isVisible(),true);
  await checkLinks(p,{activate:true});
  for(let i=0;i<home.beams.length;i++)assert.equal((await point(p,i)).hit,i);
  await p.mouse.move(118,420);
  await p.waitForTimeout(685);
  const a=await point(p,1),b=await point(p,20);
  await p.mouse.move(1128,265);
  await p.waitForTimeout(725);
  const c=await point(p,1),d=await point(p,20);
  assert.ok(c.x-a.x>28&&a.y-c.y>5&&c.x-a.x>3*(d.x-b.x)&&d.x>b.x,'physical parallax');
  assert.deepEqual((await state(p)).beams,home.beams);
  // Unlabelled pieces remain scenery. Pointer parallax must not create
  // a hidden project hotspot in the contact view.
  await clickAt(p,18);
  await settled(p,PANORAMA);
  assert.deepEqual(await p.evaluate(()=>openedLinks),[]);
  await checkLinks(p);
  for(const key of ['m','/']){
    await p.keyboard.press(key);
    await settled(p,PANORAMA);
  }
  await p.keyboard.press('Home');await settled(p,0);
  await p.keyboard.press('End');await settled(p,PANORAMA);
  await p.close();
  console.log('OK  single flight, wheel, drag, parallax, contact labels, keyboard and requests');
}

async function checkIntroductions(){
  const p=await page(1366,768);
  await enter(p,chapterPath(PANORAMA));
  const hall=await state(p);
  for(const [i,entry] of links.entries()){
    const dest=CONTACT+i;
    const pos=await p.evaluate(id=>{
      // Click exposed geometry, avoiding both marker and text.
      for(const part of [.72,-.7,.4,-.43,.85,-.82]){
        const {x,y}=reliarc.point(id,part);
        if(reliarc.hit(x,y)===id&&document.elementFromPoint(x*innerWidth,y*innerHeight)?.id==='stage')
          return [x*innerWidth,y*innerHeight];
      }
    },entry.beam);
    assert.ok(pos,entry.label+' needs an exposed hit area');
    await p.evaluate(()=>{
      window.pathFrames=[];
      const record=()=>{
        const {page,at,moving}=reliarc.state();
        const stack=document.querySelector('.destination:not([hidden]) .short-copy');
        const levels=stack?Array.from(stack.children,el=>+getComputedStyle(el).opacity):[];
        const armed=!!document.querySelector('.destination-link[href]');
        pathFrames.push({page,at,moving,levels,armed});
        window.nextFrame=requestAnimationFrame(record);
      };
      record();
    });
    await p.mouse.click(...pos);
    await p.waitForFunction(n=>{const t=reliarc.state().at-n;return t>.27&&t<.72;},PANORAMA);
    const mid=await state(p);
    assert.notDeepEqual(mid.eye,hall.eye);
    assert.deepEqual(mid.beams,hall.beams);
    assert.equal(mid.id,entry.beam);
    await settled(p,dest);
    const closeup=await state(p);
    assert.deepEqual(closeup.beams,hall.beams);
    assert.notDeepEqual(closeup.eye,mid.eye);
    assert.notDeepEqual(closeup.direction,mid.direction);
    assert.equal(await p.locator('.destination-link[href]').getAttribute('href'),entry.href);
    // Once navigation is over the camera is still alive. The link and
    // title must stay at the same coordinates while the view changes.
    const intro=p.locator('.destination:not([hidden])');
    const action=intro.locator('a');
    const textRect=await intro.boundingBox(),hitRect=await action.boundingBox();
    await p.waitForFunction(eye=>reliarc.state().eye.some((v,j)=>Math.abs(v-eye[j])>.002),closeup.eye);
    const later=await state(p);
    assert.notDeepEqual(later.direction,closeup.direction);
    assert.deepEqual(later.beams,hall.beams);
    if(!i){
      await p.mouse.move(55,360);await p.waitForTimeout(680);
      const left=await point(p,entry.beam,1);
      await p.mouse.move(1300,360);await p.waitForTimeout(680);
      const right=await point(p,entry.beam,1);
      assert.ok(right.x-left.x>20,'Near face follows the pointer');
    }
    assert.deepEqual(await intro.boundingBox(),textRect);
    assert.deepEqual(await action.boundingBox(),hitRect);
    await p.mouse.wheel(0,i%2?-120:120);
    await settled(p,PANORAMA);
    const frames=await p.evaluate(()=>{cancelAnimationFrame(nextFrame);return pathFrames;});
    assert.ok(frames.some(f=>f.levels[0]>.6&&f.levels[1]<.4));
    assert.ok(frames.some(f=>f.levels[1]>.7&&f.levels[2]===0));
    assert.ok(frames.every(f=>[PANORAMA,dest].includes(f.page)),entry.label+' flashed a project');
    assert.ok(frames.every(f=>!f.armed||!f.moving&&f.at===FOCUS&&f.levels[2]===1));
  }
  const hf=CONTACT+links.findIndex(l=>l.slug==='hugging-face');
  const selector='#objects [href="'+chapterPath(hf)+'"]';
  await p.click(selector);
  await p.waitForFunction(n=>reliarc.state().at>n+.62,PANORAMA);
  await p.goBack();await settled(p,PANORAMA);
  await p.goForward();await settled(p,hf);
  await p.reload();
  await p.waitForFunction(()=>window.reliarc&&document.querySelector('#loading').hidden);
  await settled(p,hf);
  await p.keyboard.press('Escape');await settled(p,PANORAMA);
  await enter(p,chapterPath(hf));
  await settled(p,hf);
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForFunction(()=>reliarc.state().paused);
  await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const resting=await state(p);
  await p.mouse.move(35,40);await p.waitForTimeout(305);
  assert.deepEqual((await state(p)).eye,resting.eye);
  await p.emulateMedia({reducedMotion:'no-preference'});
  await p.waitForFunction(eye=>reliarc.state().eye.some((v,j)=>Math.abs(v-eye[j])>.002),resting.eye);
  await p.click('#back');await settled(p,PANORAMA);
  assert.deepEqual(p.resources.filter(url=>url.endsWith('.webp')&&!surfaces.includes(url)),[]);
  await p.close();
  console.log('OK  physical tenon picks, camera motion, staged introductions, turnarounds, history and reload');
}

async function checkOrbits(){
  const p=await page(1366,768);
  const first=FIRST_KEY,last=PANORAMA-1;
  // Simulate a browser traversal across bookmarked chapters. No hidden
  // jump controls or test hooks are needed on the site.
  const jump=n=>p.evaluate(path=>{
    history.pushState(null,'',path+location.search);
    window.dispatchEvent(new PopStateEvent('popstate',{state:null}));
  },chapterPath(n));
  await enter(p,chapterPath(first));
  async function trace(click,dest,url){
    const source=await state(p);
    await p.evaluate(()=>{
      window.motion=[];
      function record(){
        const {page,at,aim,pulls,direction,moving}=reliarc.state();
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
      assert.equal(await p.locator('#journey').getAttribute('aria-label'),works[dest-FIRST_KEY].name);
    }
  }
  // A fractional input before a jump, then a long, dwindling stream.
  // This used to drift through three more drawers in either direction.
  async function inertialJump(to,sign){
    await p.mouse.wheel(0,17*sign);
    await jump(to);
    assert.equal((await state(p)).aim,to);
    for(let j=0;j<32;j++){
      await p.waitForTimeout(33);
      await p.mouse.wheel(0,sign*(16-j*.35));
    }
  }
  await trace(()=>inertialJump(last,-1),last);
  await trace(()=>inertialJump(first,1),first);
  await trace(()=>jump(last),last);
  await p.click('.verse:not([hidden]) .open-project');
  await settled(p,last,works.at(-1).path);
  await p.mouse.wheel(0,124);await settled(p,last);
  await trace(()=>jump(first),first);
  await jump(last);
  await p.waitForFunction(n=>reliarc.state().at>n+1,first);
  await jump(first+2);
  await settled(p,first+2);
  assert.equal((await state(p)).pulls.filter(Boolean).length,1);
  await trace(()=>p.keyboard.press('End'),PANORAMA);
  await checkLinks(p);
  await trace(()=>jump(first),first);
  await p.keyboard.press('End');
  await p.waitForFunction(n=>reliarc.state().at>n+.02&&reliarc.state().at<n+.19,last);
  await trace(()=>jump(first+3),first+3);
  await trace(()=>jump(PANORAMA),PANORAMA);
  await trace(()=>jump(first),first);
  await p.close();
  console.log('OK  direct project moves, residual scroll, inspection return, retargeting and atrium');
}

async function checkWorks(){
  const p=await page(1366,768);
  await enter(p,chapterPath(FIRST_KEY));
  const overview=await state(p);
  await p.evaluate(()=>{
    window.lines=[];
    function sample(){
      const stack=document.querySelector('.verse:not([hidden]) .work-copy');
      if(stack&&stack.getClientRects().length)
        lines.push(Array.from(stack.children,el=>+getComputedStyle(el).opacity));
      window.reading=requestAnimationFrame(sample);
    }
    sample();
  });
  for(const [i,work] of works.entries()){
    const frame=FIRST_KEY+i;
    if(i){
      await p.mouse.wheel(0,121);
      await settled(p,frame);
    }
    assert.equal(await p.locator('.verse:not([hidden]) .short-copy p').textContent(),work.copy);
    await p.click('.verse:not([hidden]) .open-project');
    if(i===0){
      await p.waitForFunction(()=>reliarc.state().inspect>.1&&reliarc.state().inspect<.9);
      const closer=await state(p);
      assert.notDeepEqual(closer.eye,overview.eye);
      assert.deepEqual(closer.pulls,overview.pulls);
    }
    await settled(p,frame,work.path);
    if(i===0){
      const fade=await p.evaluate(()=>{cancelAnimationFrame(reading);return lines;});
      assert.ok(fade.some(row=>row[0]>.5&&row[3]<.4),'Details appear in reading order');
      assert.deepEqual(fade.at(-1),[1,1,1,1]);
    }
    const current=await state(p);
    assert.equal(current.inspect,1);
    assert.deepEqual(current.pulls.flatMap((v,j)=>v?[j]:[]),[i]);
    assert.equal(current.id,shots[i].id);
    const detail=p.locator('.verse:not([hidden]) .work-copy');
    assert.equal(await detail.locator('h1').textContent(),work.name);
    assert.equal(await detail.locator('p').textContent(),work.intro);
    assert.equal(await detail.locator('.repository').getAttribute('href'),work.source);
    assert.equal(await p.locator('video').count(),0);
    assert.equal(await p.locator('.control').isVisible(),false);
    assert.ok((await p.locator('#close-work').boundingBox()).x>p.viewportSize().width/2);
    await p.mouse.wheel(0,125);
    // The inertial tail lasts longer than the lens return.
    if(!i)for(let j=0;j<26;j++){
      await p.waitForTimeout(39);await p.mouse.wheel(0,40-j);
    }
    await settled(p,frame);
    assert.equal((await state(p)).inspect,0);
    assert.equal(await p.locator('.verse:not([hidden]) .short-copy h1').textContent(),work.name);
    assert.deepEqual((await state(p)).pulls,current.pulls);
    if(!i)await p.waitForTimeout(260);
  }
  await p.click('.verse:not([hidden]) .open-project');
  await p.waitForFunction(()=>reliarc.state().inspect>.28&&reliarc.state().inspect<.96);
  await p.mouse.wheel(0,108);
  await settled(p,PANORAMA-1);
  await p.click('.verse:not([hidden]) .short-copy h1 a');await settled(p,PANORAMA-1,works.at(-1).path);
  await p.keyboard.press('Escape');await settled(p,PANORAMA-1);
  await enter(p,works[1].path);
  await p.mouse.wheel(0,119);await settled(p,FIRST_KEY+1);
  await p.click('.verse:not([hidden]) .open-project');await settled(p,FIRST_KEY+1,works[1].path);
  await p.goBack();await settled(p,FIRST_KEY+1);
  await p.goForward();await settled(p,FIRST_KEY+1,works[1].path);
  await p.click('#close-work');await settled(p,FIRST_KEY+1);
  // A bookmark may already point at a close-up. Reuse the current
  // composition, still animate the copy, and return to the same URL.
  await enter(p,chapterPath(FOCUS));
  const bookmark=await state(p);
  await p.click('.verse:not([hidden]) .open-project');
  await p.waitForFunction(()=>reliarc.state().inspect>.1&&reliarc.state().inspect<.9);
  await settled(p,FOCUS,works[0].path);
  assert.deepEqual((await state(p)).eye,bookmark.eye);
  assert.equal(await p.locator('.verse:not([hidden]) .work-copy p').textContent(),works[0].intro);
  await p.mouse.wheel(0,105);await settled(p,FOCUS);
  assert.deepEqual((await state(p)).eye,bookmark.eye);
  await enter(p,'/work/esp32-gif-player');await settled(p,PANORAMA-1,works.at(-1).path);
  await p.keyboard.press('PageDown');await settled(p,PANORAMA-1);
  for(const [legacy,frame] of [['/work',FIRST_KEY],['/about',1],['/scene/contact',PANORAMA],['/contact',PANORAMA],['/scene/release',PANORAMA],['/scene/terraces',PANORAMA]]){
    await enter(p,legacy);await settled(p,frame);
  }
  await p.close();
  console.log('OK ',works.length,'in-scene detail views, stagger, wheel return, reversal and deep links');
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
  await checkLinks(p,{touch:true,activate:true});
  await contact('touchStart',251);
  for(const y of [314,376,540,581])await contact('touchMove',y);
  await contact('touchEnd');await settled(p,PANORAMA-1);
  await p.tap('.verse:not([hidden]) .open-project');await settled(p,PANORAMA-1,works.at(-1).path);
  await contact('touchStart',578);
  for(const y of [550,442,307,201])await contact('touchMove',y);
  await contact('touchEnd');await settled(p,PANORAMA-1);
  await p.tap('#next');await settled(p,PANORAMA);
  await p.setViewportSize({width:844,height:390});
  await p.waitForFunction(()=>innerWidth>innerHeight);
  await checkLinks(p,{touch:true,activate:true});
  await p.emulateMedia({reducedMotion:'reduce'});
  await p.waitForFunction(()=>reliarc.state().paused);
  await p.tap('.mast .mark');await settled(p,0);
  for(let i=1;i<=4;i++){
    await p.tap('#next');await settled(p,i);
  }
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
  // The seal fades out before the title enters. Finishing the much
  // shorter navigation animation must not truncate the title.
  const arrival=await p.evaluate(async()=>{
    const title=document.querySelector('.opening');
    const animation=title.getAnimations().find(a=>a.animationName==='opening-title');
    if(!animation)return null;
    const {duration,delay}=animation.effect.getTiming();
    const samples=[];
    while(animation.playState==='running'){
      samples.push({opacity:+getComputedStyle(title).opacity,nav:+getComputedStyle(document.querySelector('.mast')).opacity});
      await new Promise(requestAnimationFrame);
    }
    return {duration,delay,samples,end:+getComputedStyle(title).opacity,
      cleaned:!document.querySelector('#journey').hasAttribute('data-arriving')};
  });
  assert.ok(arrival&&arrival.duration>=1500&&arrival.delay>=400);
  assert.ok(arrival.samples.some(s=>s.nav===1&&s.opacity<.4),'Title follows the navigation');
  assert.ok(arrival.samples.some(s=>s.opacity>.4&&s.opacity<.85),'Title fades gradually');
  assert.ok(arrival.cleaned&&arrival.end===1);
  // A direct jump goes past the copper without projecting a stray title.
  await p.keyboard.press('ArrowDown');
  await p.keyboard.press('ArrowDown');
  await p.waitForFunction(()=>reliarc.state().at>.9);
  const passing=await state(p);
  assert.ok(passing.at<1.1&&passing.moving);
  assert.equal(passing.projection,0);
  assert.equal(await p.locator('#journey').getAttribute('aria-description'),null);
  await settled(p,2);
  const change=await p.evaluate(()=>{
    const gl=document.querySelector('#stage').getContext('webgl2');
    const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
    const read=t=>{
      reliarc.freeze(t);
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
  await p.evaluate(()=>reliarc.freeze(1));
  assert.equal(await p.locator('#journey').getAttribute('aria-label'),'个人简介');
  assert.equal(await p.locator('#journey').getAttribute('aria-description'),[profile.inscription,profile.legend].join('\n'));
  const projection=await p.evaluate(async()=>{
    const {makeInscription}=await import('/inscription.js');
    const {screens}=await import('/content.js');
    const {makeLock}=await import('/joinery.js');
    const {project,getFrames,apply,V}=await import('/optics.js');
    const {stillFrame}=await import('/print.js');
    const glyphs=await makeInscription(screens[1]);
    const {macro,groove}=makeLock({uInscription:{value:glyphs}});
    const planes=macro.part.children.filter(m=>m.layers.isEnabled(3));
    const image=planes[0];
    const {transparent,depthTest,depthWrite}=image.material;
    const isolated=planes.length===1&&image.isMesh&&image.children.length===0&&
      transparent&&depthTest&&!depthWrite&&!image.layers.isEnabled(0);
    const views=[1/3,.392,.462,.659,.66,1,1.2,1.201,16/9,32/9].flatMap(a=>{
      const {lens,width,height}=stillFrame(a,1);
      return [[getFrames(a,groove)[1],1,1],[getFrames(lens.width/lens.height,groove)[1],width,height]];
    });
    // Project the actual edges of the three lines, ignoring transparent padding.
    const {width:w,height:h,data}=glyphs.image;
    const {width,height}=image.geometry.parameters;
    let margin=1,lines=0,ink=false;
    for(let row=0;row<h;row++){
      const slice=data.subarray(row*w,(row+1)*w);
      const start=slice.findIndex(v=>v>128);
      if(start<0){ink=false;continue;}
      if(!ink)lines++;
      ink=true;
      for(const col of [start,slice.findLastIndex(v=>v>128)]){
        const pt=apply(V((col/w-.5)*width,(.5-row/h)*height,0).add(image.position),macro);
        for(const [f,ax,ay] of views){
          const {x,y}=project(f,pt);
          margin=Math.min(margin,.5-Math.abs(x-.5)*ax,.5-Math.abs(y-.5)*ay);
        }
      }
    }
    glyphs.dispose();
    return {isolated,margin,lines,z:image.position.z,parallel:image.quaternion.w===1};
  });
  const {isolated,margin,lines,z,parallel}=projection;
  assert.ok(isolated&&parallel&&lines===3,JSON.stringify(projection));
  assert.ok(margin>.035&&z>.469&&z<.6,JSON.stringify(projection));
  const stops=await p.evaluate(hall=>[0,.85,1,1.11,2,3,hall,hall+1,1.11,1,.85].map(step=>{
    reliarc.freeze(step);
    return [reliarc.state().projection,document.querySelector('#journey').hasAttribute('aria-description')];
  }),PANORAMA);
  assert.deepEqual(stops,stops.map((_,i)=>i===2||i===9?[1,true]:[0,false]));
  assert.ok(await p.evaluate(()=>{
    reliarc.freeze(0);
    const opening=document.querySelector('.opening');
    return +getComputedStyle(opening).opacity===1&&opening.getAnimations().length===0;
  }),'Return trips do not replay the first-load title');
  await p.close();
  console.log('OK  opening silk, continuous dark ground, three lines floating parallel to the beam');
}


async function checkSilk(){
  const p=await page(1152,648,{reducedMotion:'reduce'});
  await enter(p);
  const {bound,sweeps}=await p.evaluate(measureSilk);
  assert.ok(bound.samples>12000&&bound.tail>500&&bound.slip<.0031,JSON.stringify(bound));
  console.log('OK  silk stays within its own groove as the wire lights up',bound);
  for(const r of sweeps)assert.ok(!r.dragged&&r.checks>150000&&r.gap>.1,JSON.stringify(r));
  console.log('OK  long silk stays independent of drag and clears the rotating shafts',sweeps);
  assert.equal(await p.locator('#loading.weaving').count(),0);
  assert.equal(await p.locator('#journey[data-arriving]').count(),0);
  assert.equal((await state(p)).mode,'webgl');
  const samples=await p.evaluate(hall=>{
    const canvas=document.querySelector('#stage');
    const gl=canvas.getContext('webgl2');
    function sample(step,seconds,left,top,w,h){
      reliarc.freeze(step,0,seconds);
      const pixels=new Uint8Array(w*h*4);
      gl.readPixels(left,canvas.height-top-h,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      return pixels;
    }
    // The two braids turn around opposite sides of the plinth.
    // Sample each inside the bend with the camera fixed.
    const regions=[[0,32,253,285,215],[0,825,232,268,202],[hall,357,175,132,123],[hall,654,363,141,129]];
    return regions.map(([step,...region])=>{
      const start=sample(step,1.6,...region),eye=reliarc.state().eye;
      const next=sample(step,3.2,...region),moved=reliarc.state().eye;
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
  for(const [width,height] of [[320,568],[390,844],[400,320],[568,320],[640,360],[844,390],[1366,768]]){
    await p.setViewportSize({width,height});
    const outside=await p.evaluate(async({focus,ids})=>{
      await new Promise(requestAnimationFrame);
      const errors=[];
      for(let i=2;i<focus+ids.length;i++){
        reliarc.freeze(Math.min(focus,i),ids[i-focus]??0);
        for(const el of document.querySelectorAll('.pin span,.verse:not([hidden]) .short-copy')){
          const r=el.getBoundingClientRect();
          if(r.left<-.5||r.right>innerWidth+.5||r.top<-.5||r.bottom>innerHeight+.5)
            errors.push([i,el.textContent,r.left,r.right,r.top,r.bottom]);
        }
      }
      return errors;
    },{focus:FOCUS,ids:notes.map(n=>n.beam)});
    assert.deepEqual(outside,[],width+'x'+height+' '+JSON.stringify(outside));
    for(const x of [-.5,.5]){
      await p.evaluate(([hall,x])=>reliarc.freeze(hall,0,1.6,-1,x,-.5),[PANORAMA,x]);
      await checkLinks(p);
    }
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
    assert.equal(await p.locator('#verses .verse.project').count(),count);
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
        return box.left>innerWidth/2&&box.right<=innerWidth+12&&box.bottom<=innerHeight&&box.height>=40;
      });
      assert.ok(ok,'Unreachable next control at '+width+'x'+height);
    }
    for(let i=0;i<count;i++){
      const at=FIRST_KEY+i,work=i<free?rows[i]:works[i-free];
      if(i)await p.tap('#next');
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
    await p.tap('#next');
    await check(hall,'/scene/atrium');
    for(const [width,height] of [[320,568],[844,390],[390,844]]){
      await p.setViewportSize({width,height});
      await checkLinks(p,{touch:true,activate:true,hall});
      for(let i=0;i<27;i++)assert.equal((await point(p,i)).hit,i);
    }
    // Older closeups still accept bookmarks, but are not links in the hall.
    await enter(p,'/scene/test-0-note'+(simple?'?simple':''));
    await check(hall+1,'/scene/test-0-note');
    await p.tap('#back');await check(hall,'/scene/atrium');
    await checkLinks(p);
    await enter(p,'/scene/'+notes[0].slug+(simple?'?simple':''));
    await check(hall+1+free,'/scene/'+notes[0].slug);
    const files=p.resources.filter(url=>url.startsWith('/views/')&&url.endsWith('.webp'));
    if(simple)assert.ok(files.length>=rows.length);
    else assert.deepEqual(files,[]);
    await p.close();
  }
  console.log('OK  spare slots, stable addresses, real taps and pre-rendered fallback');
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
  await checkLinks(p,{activate:true});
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
    await checkLinks(p,{activate:true});
  }
  await p.keyboard.press('ArrowUp');await settled(p,PANORAMA-1);
  await p.click('.verse:not([hidden]) .open-project');
  await p.waitForFunction(()=>reliarc.state().inspect>.41&&reliarc.state().inspect<.94);
  await settled(p,PANORAMA-1,works.at(-1).path);
  const stills=p.resources.filter(url=>url.endsWith('.webp'));
  await p.mouse.wheel(0,134);await settled(p,PANORAMA-1);
  assert.deepEqual(p.resources.filter(url=>url.endsWith('.webp')),stills);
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
  const plain=await page(320,568,{javaScriptEnabled:false});
  await plain.goto(base+'/');
  const contacts=await plain.locator('noscript nav a').evaluateAll(els=>
    els.map(a=>[a.textContent,a.getAttribute('href')]));
  assert.deepEqual(contacts,links.map(({label,slug})=>[label,'#read-'+slug]));
  assert.equal(await plain.locator('noscript h1').textContent(),'reliarc');
  assert.equal(await plain.title(),siteTitle);
  assert.deepEqual(plain.resources.filter(url=>url.endsWith('.webp')),[thumbnail(2,'portrait')]);
  for(const [width,height] of [[320,568],[568,320],[768,940],[1366,768]]){
    await plain.setViewportSize({width,height});
    const usable=await plain.locator('noscript nav a').evaluateAll(els=>els.every(el=>{
      const {left,top,right,bottom,height}=el.getBoundingClientRect();
      return height>=44&&left>=0&&right<=innerWidth&&top>=0&&bottom<=innerHeight;
    }));
    assert.ok(usable,'Accessible contact list at '+width+'x'+height);
    for(const {slug,label,href,copy,action} of links){
      await plain.click('noscript nav a[href="#read-'+slug+'"]');
      const intro=plain.locator('noscript section:target');
      assert.equal(await intro.locator('h2').textContent(),label);
      assert.equal(await intro.locator('p').textContent(),copy);
      assert.equal(await intro.locator('a').first().getAttribute('href'),href);
      assert.equal(await intro.locator('a').first().textContent(),action+' ↗');
      assert.ok(await intro.locator('a').first().isVisible());
      await intro.locator('a').last().click();
    }
  }
  assert.equal((await plain.request.get(base+'/credits.html')).status(),404);
  await plain.close();
  console.log('OK  unavailable WebGL keeps navigation and text motion, no-script introductions match the hall');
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
      reliarc.freeze(step,0,1.6);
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
  const suite=software?{software:checkSoftware}:{entry:checkEntry,resolution:checkResolution,navigation:checkNavigation,introductions:checkIntroductions,orbits:checkOrbits,works:checkWorks,touch:checkTouch,silk:checkSilk,fallback:checkFallback,catalogue:checkCatalogue};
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
