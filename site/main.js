import {screens,works,notes,workAt,chapterPath,frameName,FIRST_KEY,PANORAMA,FOCUS,
  isKey,pageFor,lockPin,shots,subjects} from './content.js';
import {Travel,Inspection,Reading,parseLocation,gestures} from './navigation.js';
import {makePrint} from './print.js';
import {draft} from './copy.js';

const $=s=>document.querySelector(s);
const $$=s=>[...document.querySelectorAll(s)];
const main=$('#journey'),canvas=$('#stage'),loading=$('#loading');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const fine=matchMedia('(hover:hover) and (pointer:fine)');
const params=new URLSearchParams(location.search);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const readable=opacity=>{
  const t=clamp(opacity,0,1);
  return t*t*(3-2*t);
};
const icon=name=>'<svg aria-hidden="true"><use href="#'+name+'"/></svg>';
const html=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const edition=works.map((w,i)=>w.slug+'@'+shots[i].tag).join(',');
const restore=s=>s?.edition===edition&&s.shanhe?s.shanhe:parseLocation(location.pathname);
let route=restore(history.state);
const travel=new Travel(route.step,route.id);
const inspection=new Inspection();
const reading=new Reading();
function aimDetail(next,instant){
  const end=works[next.work]?.slug==='mcmer';
  inspection.aim(!end&&next.work!==undefined&&isKey(next.step),instant||!ready);
  reading.aim(end,instant);
}
const entryBeams=new Set(notes.map(note=>note.beam));
let world,ready=false,staticMode=false,paused=reduced.matches,dirty=true;
let frame=-1,clock=0,hover=-1,drag=0,grip=0,dragging=false,cursor=[0,0],parallax=[0,0];
let pendingPointer=null,inspectPointer=false,repository;
let showing=0,stageError=null,animation=0,previous=0;
let resetWheel,cueTimer,kinetic=false,lastNotice=-1,returnFocus=-1;
const markers=$('#objects'),label=$('#distant-label'),verseLayer=$('#verses'),detail=$('#project-nav');
const progress=value=>{
  showing=Math.min(100,value);
  loading.style.setProperty('--read',showing/100);
  $('#loading output').textContent=showing+'%';
};
function redraw(){
  dirty=true;
  if(!animation&&ready&&!document.hidden)animation=requestAnimationFrame(tick);
}
function setMotion(still){
  paused=still;
  document.body.classList.toggle('paused',paused);
  if(!world)return;
  if(paused){
    travel.aim(route.step,route.id,true);
    aimDetail(route,true);
    parallax=[0,0];drag=0;
  }
  redraw();
}
const routeFrame=r=>pageFor(r.step,r.id);
function pathFor(r) {
  if(r.work!==undefined)return works[r.work].path;
  return chapterPath(routeFrame(r));
}
function save(next,replace=false){
  const url=pathFor(next)+location.search;
  history[replace?'replaceState':'pushState']({edition,shanhe:next},'',url);
}
function navigate(extra,replace=false) {
  const next={step:route.step,id:route.id,depth:route.depth||0,...extra};
  if(!replace)next.depth++;
  save(next,replace);
  visit(next);
}
function visit(next){
  const wasDetail=route.work!==undefined;
  route=next;
  const page=routeFrame(next);
  resetWheel?.();
  selectTick(next.step);
  if(wasDetail)main.focus({preventScroll:true});
  pendingPointer=null;setHover(-1);cue(false);
  if(next.step!==2)dragging=false;
  const isDetail=next.work!==undefined;
  aimDetail(next,paused||staticMode);
  detail.hidden=!isDetail;
  $('.control').hidden=isDetail;
  const departure=caption(),previousMove=travel.tween;
  departure.expanded=main.classList.contains('expanded');
  travel.aim(next.step,next.id,paused||staticMode);
  if(travel.tween&&travel.tween!==previousMove)travel.tween.departure=departure;
  if(isDetail)$('#close-work').focus({preventScroll:true});
  const title=(isDetail?works[next.work]:workAt(page))?.name||screens[page].title;
  document.title=title?title+' · RELIARC':'RELIARC';
  redraw();
}
function exit(){
  if(route.depth>0){history.back();return;}
  navigate({},true);
}
function go(i){
  if(!Number.isInteger(i)||i<0||i>PANORAMA)return;
  if(i===PANORAMA&&route.step===FOCUS&&route.work===undefined){back();return;}
  const keep=route.step<FOCUS&&route.work===undefined;
  navigate({step:i,id:isKey(i)?shots[i-FIRST_KEY].id:travel.id},keep);
}
function back(){
  if(route.work!==undefined){exit();return;}
  if(route.step===FOCUS){
    if(route.depth&&route.parentPanorama)history.back();
    else navigate({step:PANORAMA,id:travel.id,depth:0},true);
  }
}
function step(d){
  if(route.work!==undefined){if(d<0)back();else openWork((route.work+1)%works.length);return;}
  if(route.step>PANORAMA){if(d<0)back();return;}
  const n=clamp(route.step+d,0,PANORAMA);
  if(n!==route.step)go(n);
  else if(n===PANORAMA)cue(true);
}
function choose(id){
  if(id<0||id>=subjects.length)return;
  navigate({step:FOCUS,id,parentPanorama:true});
}
function openWork(i){
  const current=workAt(routeFrame(route));
  const same=current===works[i];
  navigate({step:same?route.step:FIRST_KEY+i,id:same?route.id:shots[i].id,work:i},route.work!==undefined);
}
function setHover(id){
  if(hover===id)return;
  hover=id;redraw();
  label.hidden=frame!==PANORAMA||id<0||entryBeams.has(id);
  if(!label.hidden)label.textContent=notes[subjects[id]].label;
  canvas.style.cursor=id<0?'':frame===2?'grab':'pointer';
  for(const el of markers.children){
    if(el.hasAttribute('data-select'))el.classList.toggle('show',id===Number(el.dataset.select));
  }
}
function cue(value){
  clearTimeout(cueTimer);
  const pins=$$('.pin[data-select]');
  for(const pin of pins){
    pin.classList.toggle('show',value);
    pin.classList.remove('compact');
  }
  if(!value)return;
  // Measure once on request, never in the render loop. Leave a small
  // locator when a name would cover the mast, controls or another label.
  const occupied=[$('.mast').getBoundingClientRect(),$('.control').getBoundingClientRect()];
  const overlap=(a,b)=>a.left<b.right+5&&a.right>b.left-5&&a.top<b.bottom+5&&a.bottom>b.top-5;
  const regions=pins.map(pin=>pin.lastChild.getBoundingClientRect());
  const centers=pins.map(pin=>pin.firstChild.getBoundingClientRect());
  const compact=regions.map((r,i)=>{
    if(r.top<6||r.bottom>innerHeight-6||occupied.some(a=>overlap(r,a))||
        centers.some((a,j)=>i!==j&&overlap(a,r)))return true;
    occupied.push(r);return false;
  });
  pins.forEach((pin,i)=>pin.classList.toggle('compact',compact[i]));
  cueTimer=setTimeout(()=>cue(false),3200);
}
function verse(i){
  const s=screens[i],item=workAt(i);
  if(!s.title)return '';
  const cls=i===0?'opening':i===2?'signature':isKey(i)?'project':'note';
  const number=item?.number||s.kicker;
  const kicker=s.kicker?'<div class="kicker"><b>'+html(number)+'</b><i></i>'+(item?html(s.kicker):'')+'</div>':'';
  const target=item?'data-work="'+(Number(number)-1)+'" href="'+item.path+'"':'';
  const title=item?'<a '+target+'>'+html(s.title)+'</a>':html(s.title);
  const text=s.copy?'<p>'+html(s.copy).replaceAll('\n','<br>')+'</p>':'';
  const link=item?'<a class="open-project" aria-label="查看 '+html(item.name)+' 详情" '+target+'>'+draft.details+' '+icon('arrow')+'</a>':'';
  const credit=s.credit?'<a class="open-project" href="/credits.html" aria-label="素材署名">'+draft.credit+' '+icon('arrow')+'</a>':'';
  const example=item?.example;
  const change=example?'<span class="hidden">加入约束 '+html(example.constraint)+' 后，最优值从 '+
    html(example.before)+' 变为 '+html(example.after)+'。</span>':'';
  const more=item?'<div class="work-copy"><div class="kicker"><b>'+number+'</b><i></i>'+html(item.type)+'</div><h1>'+html(item.name)+
    '</h1><p>'+html(item.intro)+'</p>'+change+'<a class="repository" aria-label="在 GitHub 查看 '+html(item.name)+'" href="'+item.source+'" target="_blank" rel="noopener">'+draft.source+' '+icon('external')+'</a></div>':'';
  return '<section class="verse '+cls+'" data-verse="'+i+'" hidden><div class="short-copy">'+kicker+'<h1>'+title+'</h1>'+text+credit+link+'</div>'+more+'</section>';
}
verseLayer.innerHTML=screens.map((_,i)=>verse(i)).join('');
for(const link of $$('.repository')){
  for(const name of ['pointerenter','pointerleave','focus','blur'])link.addEventListener(name,redraw);
}
$('#ticks').innerHTML=screens.slice(0,FOCUS).map((_,i)=>
  '<button data-go="'+i+'" data-caption="'+html(works[i-FIRST_KEY]?.name||screens[i].inscription||draft.hint)+'" aria-label="'+html(frameName(i))+'"></button>').join('');

function pin(id,at,alt,action,caption=alt){
  const p=document.createElement('button');
  p.className='pin';
  if(frame===PANORAMA)p.dataset.select=id;
  p.dataset.beam=id;p.dataset.at=at;
  p.innerHTML='<i></i><span></span>';
  p.lastChild.textContent=caption;
  p.setAttribute('aria-label',alt);
  p.onclick=action;
  p.onfocus=()=>setHover(id);
  p.onblur=()=>setHover(-1);
  p.onpointerenter=()=>setHover(id);
  p.onpointerleave=()=>setHover(-1);
  markers.append(p);
}
function selectTick(n){
  const target=Math.min(PANORAMA,n);
  for(const el of $('#ticks').children){
    if(+el.dataset.go===target)el.setAttribute('aria-current','step');
    else el.removeAttribute('aria-current');
  }
}
function showFrame(n){
  frame=n;
  main.dataset.page=n;
  main.dataset.layout=isKey(n)?shots[n-FIRST_KEY].layout:'';
  main.dataset.view=n===PANORAMA?'panorama':n>=FOCUS?'focus':isKey(n)?'key':n===2?'lock':'night';
  main.dataset.side=screens[n].side??'';
  main.setAttribute('aria-label',frameName(n));
  $$('.verse').forEach(e=>{e.hidden=+e.dataset.verse!==n;});
  repository=$('.verse:not([hidden]) .repository');
  if(!travel.tween)selectTick(n);
  $('#next').hidden=n>=PANORAMA;
  $('#next span').textContent=screens[n].cue||'';
  $('#next').setAttribute('aria-label',n<PANORAMA?'下一幕 · '+frameName(n+1):'下一幕');
  $('#back').hidden=n<FOCUS;
  $('#choose').hidden=n!==PANORAMA;
  label.hidden=true;
  markers.replaceChildren();
  if(n===2)pin(...lockPin,'下滑抽榫',()=>go(FIRST_KEY),draft.hint);
  if(isKey(n)){
    const id=n-FIRST_KEY;
    pin(shots[id].id,shots[id].pin,'查看 '+works[id].name,()=>openWork(id),works[id].name);
  }
  if(n===PANORAMA)notes.forEach(note=>pin(note.beam,0,note.credit?'查看素材署名':note.label,()=>choose(note.beam),note.label));
  sizeMarkers();
}
function sizeMarkers(){
  const layout=main.dataset.layout;
  const diameter=frame===PANORAMA?29:innerHeight*(frame===2?.048:layout==='above'?.067:layout==='side'?.072:.082);
  const size=Math.max(frame===2?22:27,Math.min(diameter,innerWidth*(frame===2?.062:.092),innerWidth/innerHeight<=1.2?52:Infinity));
  markers.style.setProperty('--dia',size+'px');
}
function caption(){
  const p=travel.step, tw=travel.tween;
  if(tw?.path||tw?.stop===PANORAMA-1&&tw.initialLatch<1){
    // Hold only the departure and destination in the DOM. The numerical
    // chapter counter crosses unrelated stops during a single orbit.
    const source=tw.departure??{n:Math.round(tw.from),d:0};
    if(source.n===tw.stop&&!source.passing){
      const d=source.d*(1-tw.phase);
      return {n:source.n,d,passing:false,visibility:readable(1-d*2.33)};
    }
    const leaving=tw.phase<.5;
    const n=leaving?source.n:tw.stop;
    const d=leaving?source.d+tw.phase*(tw.path?.lead?tw.path.total:2.1):
      (1-tw.phase)*(tw.path?.tail?tw.path.total:2.1);
    const passing=leaving?source.passing:tw.stop!==travel.dest;
    return {n,d,passing,visibility:passing?0:readable(1-d*2.33)};
  }
  const n=p>PANORAMA+.37?FOCUS+subjects[travel.id]:Math.min(PANORAMA,Math.round(p));
  const d=Math.abs(p-Math.min(FOCUS,n));
  const passing=tw&&Math.round(tw.from)!==Math.min(n,FOCUS)&&travel.dest!==Math.min(n,FOCUS);
  const visibility=passing?0:readable(1-d*(n>PANORAMA?2.7:2.33));
  return {n,d,passing,visibility};
}
function placeRepository({x,y,w,h}){
  // Keep an ordinary keyboard/touch link over the projected engraving.
  // The minimum tap target is larger than the type on narrow screens.
  const cx=(x+w/2)*innerWidth,cy=(y+h/2)*innerHeight;
  const width=Math.max(82,w*innerWidth),height=Math.max(44,h*innerHeight);
  const style='width:'+width.toFixed(1)+'px;height:'+height.toFixed(1)+'px;transform:translate3d('+
    (cx-width/2).toFixed(1)+'px,'+(cy-height/2).toFixed(1)+'px,0)';
  if(repository.placement!==style)repository.style.cssText=repository.placement=style;
}
let lastOpacity=-1,lastMarkerOpacity=-1;
function updateUI({n,d,passing,visibility}){
  const tw=travel.tween;
  if(n!==frame)showFrame(n);
  if(visibility!==lastOpacity)verseLayer.style.opacity=lastOpacity=visibility;

  // Turn the ring away with its jade face when the lock is spun by hand.
  const showMarkers=passing?0:readable(1-d*4)*(n===2?readable(1-Math.abs(drag)*2.5):1)*readable(1-reading.value*10);
  if(showMarkers!==lastMarkerOpacity)markers.style.opacity=lastMarkerOpacity=showMarkers;
  const blockText=visibility<.83||!!tw||reading.moving,blockPins=blockText||d>.048||!detail.hidden||showMarkers<.5;
  if(verseLayer.inert!==blockText)verseLayer.inert=blockText;
  if(markers.inert!==blockPins)markers.inert=blockPins;
  if(reading.value===1&&repository)placeRepository(world.sourceBounds());
  if(detail.hidden&&!passing&&d<.25){
    for(const el of markers.children){
      const pt=world.point(+el.dataset.beam,+el.dataset.at);
      const x=(pt.x-.5)*innerWidth, y=(pt.y-.5)*innerHeight;
      const placement='translate(-50%,-50%) translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)';
      if(el.placement!==placement){
        el.style.transform=el.placement=placement;
        el.style.setProperty('--tip-x',(pt.x*innerWidth).toFixed(2)+'px');
        el.classList.toggle('below',pt.y*innerHeight<Math.max(84,.11*innerHeight));
      }
    }
  }
  if(!label.hidden){
    const p=world.point(hover);
    const x=clamp(p.x*innerWidth,105,innerWidth-105);
    const y=clamp(p.y*innerHeight-32,58,innerHeight-76);
    label.style.transform='translate(-50%,-100%) translate3d('+x+'px,'+y+'px,0)';
  }
  const busy=!!tw||reading.moving;
  if(busy!==kinetic){
    kinetic=busy;
    main.classList.toggle('moving',busy);
  }
  if(!busy&&n!==lastNotice){
    lastNotice=n;
    $('#guide').textContent=frameName(n)+(n===PANORAMA?'，点选榫件查看作品或署名。':'');
    if(n===PANORAMA&&returnFocus>=0){
      $('[data-select="'+returnFocus+'"]')?.focus({preventScroll:true});
      returnFocus=-1;
    }
  }
}
function draw(hoverResponse=1){
  const text=caption();
  // Selecting a different work must not briefly expand
  // the previous project's description while its title is leaving.
  const tw=travel.tween;
  const read=reading.value;
  let expanded=read>0||(tw?.departure?.n===text.n&&tw.phase<.5?tw.departure.expanded:!detail.hidden);
  const atEnd=expanded&&workAt(text.n)?.slug==='mcmer';
  if(atEnd&&read<.146&&(!tw||tw.departure?.n!==text.n)){
    expanded=false;
    text.visibility*=readable(1-read/.146);
  }
  main.classList.toggle('expanded',expanded);
  main.classList.toggle('reading',atEnd&&expanded);
  if(!atEnd&&repository?.placement){repository.style.cssText=repository.placement='';}
  world.draw({step:Math.min(PANORAMA,travel.step),focus:Math.max(0,travel.step-PANORAMA),id:travel.id,
    hover:tw||read?-1:hover,seconds:clock,drag,mouseX:parallax[0],mouseY:parallax[1],
    caption:text.visibility,page:text.n,path:travel.orbit,expanded,inspect:inspection.value,read,
    source:read===1&&repository?.matches(':hover,:focus-visible'),
    hoverResponse,moving:!!tw||dragging||inspection.moving||reading.moving});
  updateUI(text);
}
function tick(now) {
  animation=0;
  if(document.hidden){previous=0;return;}
  // A missed paint, context warm-up or tab change must not skip the
  // release in one jump. Give slow devices enough samples of the rail.
  const dt=previous?Math.min(world.slow?120:55,Math.max(0,now-previous)):16;
  if(!travel.tween&&!dirty&&!dragging && dt<(world.slow?62:11.5)){
    animation=requestAnimationFrame(tick);return;
  }
  previous=now;
  if(!paused)clock+=dt*.001;
  if(!dragging)drag*=Math.exp(-dt*.0043);
  if(Math.abs(drag)<.0003)drag=0;
  const follow=1-Math.exp(-dt*.0044);
  // Hold the current parallax during a focus move, including a reversal.
  if(!paused&&travel.step<=PANORAMA&&travel.dest<=PANORAMA)
    for(let i=0;i<2;i++)parallax[i]+=(cursor[i]-parallax[i])*follow;
  // The eye has to clear the socket before the lock can turn or retract.
  // Deep links start the arc only once the loading screen has lifted.
  const lensMs=travel.step===FOCUS?dt*.84:dt;
  if(reading.phase>0&&(!reading.target||travel.tween)){
    reading.tick(lensMs,true);
  }else{
    travel.tick(dt);
    inspection.tick(dt);
    if(!travel.tween&&loading.hidden)reading.tick(lensMs);
  }
  if(pendingPointer&&!travel.tween&&ready){
    // Pointer events can arrive much faster than the refresh rate. Re-test
    // against the moving scene until the camera comes to rest.
    if(inspectPointer||frame===PANORAMA&&Math.hypot(cursor[0]-parallax[0],cursor[1]-parallax[1])>.001){
      const e=pendingPointer;
      setHover(world.hit(e.x,e.y,frame===PANORAMA?6:0));
      inspectPointer=false;
    }
  }
  draw(paused?1:1-Math.exp(-dt*.017));dirty=false;
  if(!animation&&!staticMode&&(!paused||travel.tween||drag))animation=requestAnimationFrame(tick);
}
function bind(){
  document.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return;
    const a=e.target.closest('[data-go],[data-work]');
    if(!a)return;
    e.preventDefault();
    if(a.hasAttribute('data-go'))go(Number(a.dataset.go));
    else openWork(Number(a.dataset.work));
  });
  main.addEventListener('click',e=>{
    const p=e.target.closest('[data-select]');
    if(p&&e.detail===0)returnFocus=+p.dataset.select;
  },true);
  $('#close-work').onclick=exit;
  $('#next-work').onclick=()=>openWork((route.work+1)%works.length);
  $('#next').onclick=()=>step(1);
  $('#back').onclick=back;
  $('#choose').onclick=()=>cue(true);
  const available=()=>ready;
  resetWheel=gestures(main,{available,go,step,back,
    jumping:()=>travel.jumping,
    tap:(e,start)=>{
      if(travel.tween)return false;
      const pin=start.closest('.pin');
      if(pin){
        if(frame===PANORAMA)choose(Number(pin.dataset.select));
        else pin.click();
        return true;
      }
      return activate(e,start);
    },
    rotate:d=>{
      if(frame!==2||travel.tween||staticMode)return false;
      if(d===null){dragging=false;canvas.style.cursor='grab';}
      else{
        if(!dragging)grip=drag;
        dragging=true;drag=grip+d;canvas.style.cursor='grabbing';
      }
      redraw();return true;
    }});
  function target(e) {
    const x=e.clientX/innerWidth,y=e.clientY/innerHeight;
    return world.hit(x,y,frame===PANORAMA?(e.pointerType==='touch'?21:6):0);
  }
  main.addEventListener('pointermove',e=>{
    if(!available()||!fine.matches||e.pointerType==='touch'||dragging)return;
    cursor=[e.clientX/innerWidth-.5,e.clientY/innerHeight-.5];
    pendingPointer=null;
    if(travel.tween||reading.phase||e.target.closest('.pin'))return;
    const over=e.target===canvas||e.target.id==='print';
    if(over&&(frame===PANORAMA||frame===2||isKey(frame))){
      pendingPointer={x:cursor[0]+.5,y:cursor[1]+.5};
      inspectPointer=true;
      if(paused||staticMode)redraw();
    }else setHover(-1);
  });
  main.addEventListener('pointerleave',()=>{cursor=[0,0];pendingPointer=null;setHover(-1);});
  function activate(e,start){
    if(travel.tween||reading.phase||start!==canvas&&start.id!=='print')return false;
    const id=target(e);
    if(id<0)return false;
    if(frame===PANORAMA)choose(id);
    else if(frame===2)go(FIRST_KEY);
    else if(isKey(frame)&&detail.hidden)openWork(frame-FIRST_KEY);
    else return false;
    return true;
  }
  main.addEventListener('click',e=>activate(e,e.target));
  window.addEventListener('resize',()=>{world.resize();sizeMarkers();redraw();});
  window.addEventListener('popstate',e=>visit(restore(e.state)));
  document.addEventListener('visibilitychange',()=>{previous=0;redraw();});
  window.addEventListener('pageshow',redraw);
  reduced.addEventListener('change',e=>setMotion(e.matches));
}
// Let the browser present the first full-size draw behind the seal. On a
// cold GPU the first composite can use most of the reveal's duration.
function firstPaint(){
  if(document.hidden||reduced.matches)return;
  return new Promise(resolve=>{
    const done=()=>{
      cancelAnimationFrame(next);
      document.removeEventListener('visibilitychange',done);
      resolve();
    };
    let next=requestAnimationFrame(()=>{next=requestAnimationFrame(done);});
    document.addEventListener('visibilitychange',done);
  });
}
function reveal(){
  loading.inert=true;
  if(loading.classList.contains('weaving')&&!reduced.matches){
    main.dataset.arriving='';
    const entering=$('.mast').getAnimations().find(a=>a.animationName==='enter');
    const end=()=>delete main.dataset.arriving;
    if(entering)entering.finished.then(end,end);
    else end();
  }
  loading.classList.add('done');
  const fade=loading.getAnimations?.().find(a=>a.transitionProperty==='opacity');
  const finish=()=>{
    loading.hidden=true;
    if(world.slow)redraw();
  };
  if(fade&&!document.hidden)fade.finished.then(finish,finish);
  else finish();
}

// The number and the arms follow the same smoothed reading. Neither may
// overtake the textures, geometry, shaders and first offscreen renders.
function weaveIn(){
  let raf=0,previous,fill=0,complete,paint,limit=0;
  function stop(){
    cancelAnimationFrame(raf);
    document.removeEventListener('visibilitychange',stop);
    paint=null;
    complete?.();
  }
  function start(render,slow){
    if(document.hidden||paused)return;
    paint=render;
    // The first silk pass is ready even if all room textures are pending.
    limit=.12;
    function advance(now){
      if(document.hidden||paused){stop();return;}
      const ms=previous===undefined?32:now-previous;
      if(ms>=(slow?83:13)||previous===undefined){
        previous=now;
        const dt=Math.min(slow?.14:.065,ms*.001);
        const delta=limit-fill;
        fill+=Math.min(delta*(1-Math.exp(-dt*7)),dt*.54);
        if(limit-fill<.003)fill=limit;
        const percent=fill===1?100:Math.min(99,Math.round(fill*100));
        if(percent!==showing)progress(percent);
        clock+=dt;
        try{paint(clock,fill);}
        catch(e){stop();throw e;}
        if(fill===1){stop();return;}
      }
      raf=requestAnimationFrame(advance);
    }
    document.addEventListener('visibilitychange',stop);
    advance(performance.now());
    loading.classList.add('opening-load','weaving');
  }
  function finish(){
    limit=1;
    if(paint)return new Promise(resolve=>{complete=resolve;});
  }
  return {start,finish,stop,report:value=>{limit=value/100;}};
}
async function initialize(){
  let gl,loaded=0;
  const entry=route.step===0&&!paused?weaveIn():null;
  const report=entry?.report??progress;
  if(!params.has('simple'))gl=canvas.getContext('webgl2',{alpha:false,powerPreference:'high-performance',antialias:false});
  if(gl){
    try{
      const {makeStage}=await import('./stage.js');
      world=await makeStage(canvas,gl,()=>{report(loaded+=12);},entry?.start);
      canvas.addEventListener('webglcontextlost',e=>{
        e.preventDefault();toPrint();travel.aim(route.step,route.id,true);redraw();
      });
      canvas.addEventListener('webglcontextrestored',()=>location.reload());
    }catch(e){entry?.stop();loading.classList.remove('weaving');stageError=e;console.error(e);toPrint();}
  }else toPrint();
  if(staticMode)progress(86);else report(86);
  if(entry&&!staticMode){
    await document.fonts.ready;
    await entry.finish();
  }
  save(route,true);
  visit(route);
  bind();
  try{draw();}
  catch(e){
    if(staticMode)throw e;
    stageError=e;console.error(e);toPrint();draw();
  }
  // Keep the text and navigation available even if a fallback image fails.
  await Promise.allSettled([document.fonts.ready,world.firstFrame?.()]);
  progress(100);
  await firstPaint();
  main.dataset.mode=staticMode?'print':'webgl';
  main.dataset.ready='true';
  setMotion(paused);
  ready=true;
  // On software WebGL leave the completed frame in place during the
  // reveal. Navigation and resize can still wake it immediately.
  if(!world.slow)redraw();
  reveal();
  if(params.has('inspect'))window.shanhe={
    state:()=>({page:frame,at:travel.step,aim:travel.dest,id:travel.id,loading:showing/100,
      mode:main.dataset.mode,error:stageError?.message,work:route.work,
      paused,inspect:reading.value||inspection.value,read:reading.value,
      moving:!!travel.tween||inspection.moving||reading.moving,...world.position?.()}),
    point:(id,part)=>world.point(id,part),hit:(x,y)=>world.hit(x,y),
    freeze:(p,id=0,s=1.6,over=-1,x=0,y=0,study=0)=>{
      paused=true;parallax=[x,y];clock=s;travel.aim(p,id,true);setHover(over);
      const end=workAt(pageFor(p,id))?.slug==='mcmer';
      reading.aim(end?study:0,true);inspection.aim(end?0:study,true);
      detail.hidden=!study;$('.control').hidden=!!study;draw();
    }
  };
}
function toPrint(){
  staticMode=true;canvas.hidden=true;
  aimDetail(route,true);
  main.dataset.mode='print';
  $('#print').hidden=false;
  world=makePrint($('#print'));
}
initialize();
