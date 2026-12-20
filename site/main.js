import {screens,works,links,workAt,chapterPath,frameName,FIRST_KEY,PANORAMA,FOCUS,CONTACT,
  isKey,pageFor,lockPin,shots,projectionAt} from './content.js';
import {Travel,Inspection,parseLocation,gestures} from './navigation.js';
import {makePrint} from './print.js';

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
const edition=[...works.map((w,i)=>w.slug+'@'+shots[i].tag),...links.map(l=>l.slug+'@'+l.beam)].join(',');
const restore=s=>s?.edition===edition&&s.route?s.route:parseLocation(location.pathname);
let route=restore(history.state);
const travel=new Travel(route.step,route.id,route.contact);
const inspection=new Inspection();
const linkBeams=new Set(links.map(link=>link.beam));
let world,ready=false,staticMode=false,paused=reduced.matches,dirty=true;
let frame=-1,clock=0,hover=-1,drag=0,grip=0,dragging=false,cursor=[0,0],parallax=[0,0];
// Join a different part of the current once per visit, never per shot.
let windStart=reduced.matches?0:Math.random()*86400;
let pendingPointer=null,inspectPointer=false;
let showing=0,stageError=null,animation=0,previous=0;
let resetWheel,kinetic=false,lastNotice=-1,exiting=false;
let focusTarget=null;
const markers=$('#objects'),verseLayer=$('#verses'),detail=$('#project-nav');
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
    travel.aim(route.step,route.id,true,route.contact);
    inspection.aim(route.work!==undefined,true);
    parallax=[0,0];drag=0;
  }
  redraw();
}
const routeFrame=r=>pageFor(r.step,r.id,r.contact);
function pathFor(r) {
  if(r.work!==undefined)return works[r.work].path;
  return chapterPath(routeFrame(r));
}
function save(next,replace=false){
  const url=pathFor(next)+location.search;
  history[replace?'replaceState':'pushState']({edition,route:next},'',url);
}
function navigate(extra,replace=false) {
  const next={step:route.step,id:route.id,depth:route.depth||0,...extra};
  if(!replace)next.depth++;
  save(next,replace);
  visit(next);
}
function visit(next){
  const wasDetail=route.work!==undefined;
  focusTarget=next.contact?'.destination:not([hidden]) h1':
    route.contact&&next.step===PANORAMA?'#objects [data-beam="'+route.id+'"]':null;
  if(ready&&(route.contact||next.contact))main.focus({preventScroll:true});
  route=next;exiting=false;
  const page=routeFrame(next);
  resetWheel?.();
  selectTick(next.step);
  if(wasDetail)main.focus({preventScroll:true});
  pendingPointer=null;setHover(-1);
  if(next.step!==2)dragging=false;
  const isDetail=next.work!==undefined;
  // Text can still use the lens timing on a static background. A direct
  // entry or an instant scene change must show the requested copy at once.
  inspection.aim(isDetail,!ready||paused||staticMode&&next.step!==travel.step);
  detail.hidden=!isDetail;
  $('.control').hidden=isDetail;
  const departure=caption(),previousMove=travel.tween;
  departure.reading=lastReading;
  travel.aim(next.step,next.id,paused||staticMode,next.contact);
  if(travel.tween&&travel.tween!==previousMove)travel.tween.departure=departure;
  if(isDetail)$('#close-work').focus({preventScroll:true});
  const title=(isDetail?works[next.work]:workAt(page))?.name||screens[page].title||frameName(page);
  document.title=title===screens[0].title?title:title+' · '+screens[0].title;
  redraw();
}
function exit(){
  if(exiting)return;
  if(route.depth>0){exiting=true;history.back();return;}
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
    if(route.depth&&route.parentPanorama)exit();
    else navigate({step:PANORAMA,id:travel.id,depth:0},true);
  }
}
function step(d){
  if(route.work!==undefined){exit();return;}
  // A long trackpad gesture must finish the return before another tenon
  // can be selected. The wheel handler also consumes the inertia tail.
  if(inspection.value>.04)return;
  if(route.step>PANORAMA){if(d<0||route.contact)back();return;}
  if(travel.step>PANORAMA)return;
  const n=clamp(route.step+d,0,PANORAMA);
  if(n!==route.step)go(n);
}
function openWork(i){
  if(route.work!==undefined||travel.tween||workAt(routeFrame(route))!==works[i])return;
  navigate({work:i});
}
function openContact(id){
  if(frame!==PANORAMA||travel.tween||markers.inert||!linkBeams.has(id))return;
  navigate({step:FOCUS,id,contact:true,parentPanorama:true});
}
function setHover(id){
  if(frame===PANORAMA&&!linkBeams.has(id)||!detail.hidden)id=-1;
  if(hover===id)return;
  hover=id;redraw();
  canvas.style.cursor=id<0?'':frame===2?'grab':'pointer';
  for(const el of markers.children){
    if(el.matches('a'))el.classList.toggle('over',id===Number(el.dataset.beam));
  }
}
function verse(i){
  const s=screens[i],item=workAt(i);
  if(!s.title)return '';
  if(s.contact){
    const mail=s.href.startsWith('mailto:');
    const target=mail?' lang="en"':' target="_blank" rel="noopener noreferrer"';
    return '<section class="verse note destination" data-verse="'+i+'" hidden><div class="short-copy">'+
      '<h1 tabindex="-1"'+(/[a-z]/i.test(s.title)?' lang="en"':'')+'>'+html(s.title)+'</h1>'+
      '<p>'+html(s.copy)+'</p><a class="destination-link"'+target+'>'+html(s.action)+' '+icon('external')+'</a></div></section>';
  }
  const cls=i===0?'opening':i===2?'signature':isKey(i)?'project':'note';
  const language=item||i===0||i===2?' lang="en"':'';
  const number=item?.number||s.kicker;
  const kicker=s.kicker?'<div class="kicker"><b>'+html(number)+'</b><i></i>'+(item?html(s.kicker):'')+'</div>':'';
  const target=item?'data-work="'+(Number(number)-1)+'" href="'+item.path+'"':'';
  const title=item?'<a '+target+'>'+html(s.title)+'</a>':html(s.title);
  const text=s.copy?'<p>'+html(s.copy).replaceAll('\n','<br>')+'</p>':'';
  const link=item?'<a class="open-project" aria-label="查看 '+html(item.name)+' 详情" '+target+'>查看详情 '+icon('arrow')+'</a>':'';
  const credit=s.credit?'<a class="open-project" href="/credits.html" aria-label="素材署名">素材署名 '+icon('arrow')+'</a>':'';
  const more=item?'<div class="work-copy"><div class="kicker"><b>'+number+'</b><i></i>'+html(item.type)+'</div><h1'+language+'>'+html(item.name)+
    '</h1><p>'+html(item.intro)+'</p><a class="repository" aria-label="在 GitHub 查看 '+html(item.name)+'" href="'+item.source+'" target="_blank" rel="noopener">GitHub '+icon('external')+'</a></div>':'';
  return '<section class="verse '+cls+'" data-verse="'+i+'" hidden><div class="short-copy">'+kicker+'<h1'+(i<FOCUS?language:'')+'>'+title+'</h1>'+text+credit+link+'</div>'+more+'</section>';
}
verseLayer.innerHTML=screens.map((_,i)=>verse(i)).join('');
$('#ticks').innerHTML=screens.slice(0,FOCUS).map((_,i)=>
  '<button data-go="'+i+'" data-caption="'+html(frameName(i))+'" aria-label="'+html(frameName(i))+'"></button>').join('');

function pin(id,at,alt,action,caption=alt){
  const link=typeof action==='string';
  const p=document.createElement(link?'a':'button');
  p.className='pin';
  p.dataset.beam=id;p.dataset.at=at;
  p.innerHTML='<i aria-hidden="true"></i><span></span>';
  p.lastChild.textContent=caption;
  p.setAttribute('aria-label',alt);
  if(link){
    p.lang=/[a-z]/i.test(caption)?'en':'zh';
    p.href=action;
    p.setAttribute('aria-description','查看介绍');
    p.lastChild.insertAdjacentHTML('beforeend',icon('arrow'));
  }else p.onclick=action;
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
  if(frame>=CONTACT)verseLayer.querySelector('.destination:not([hidden]) a').removeAttribute('href');
  frame=n;
  main.dataset.page=n;
  main.dataset.layout=isKey(n)?shots[n-FIRST_KEY].layout:'';
  main.dataset.view=n===PANORAMA?'panorama':n>=FOCUS?'focus':isKey(n)?'key':n===2?'lock':'night';
  main.dataset.side=screens[n].side??'';
  main.setAttribute('aria-label',frameName(n));
  $$('.verse').forEach(e=>{e.hidden=+e.dataset.verse!==n;});
  if(!travel.tween)selectTick(n);
  $('#next').hidden=n>=PANORAMA;
  $('#next span').textContent=screens[n].cue||'';
  $('#next').setAttribute('aria-label',n<PANORAMA?'下一幕 · '+frameName(n+1):'下一幕');
  $('#back').hidden=n<FOCUS;
  $('#ticks').hidden=n>=CONTACT;
  $('#credits').hidden=n!==PANORAMA;
  markers.setAttribute('aria-label',n===PANORAMA?'个人链接':'选择榫件');
  markers.replaceChildren();
  if(n===2)pin(...lockPin,'下滑抽榫',()=>go(FIRST_KEY));
  if(isKey(n)){
    const id=n-FIRST_KEY;
    pin(shots[id].id,shots[id].pin,'查看 '+works[id].name,()=>openWork(id),works[id].name);
  }
  if(n===PANORAMA)links.forEach(({beam,label},i)=>pin(beam,0,label,chapterPath(CONTACT+i)));
  sizeMarkers();
}
function sizeMarkers(){
  const layout=main.dataset.layout;
  const diameter=frame===PANORAMA?29:innerHeight*(frame===2?.048:layout==='above'?.067:layout==='side'?.072:.082);
  const size=Math.max(frame===2?22:27,Math.min(diameter,innerWidth*(frame===2?.062:.092),innerWidth/innerHeight<=1.2?52:Infinity));
  markers.style.setProperty('--dia',size+'px');
}
function labelBelow(pt){
  if(frame!==PANORAMA)return pt.y*innerHeight<Math.max(84,.11*innerHeight);
  // Reserve the full mast hit area and stagger the three lower labels in
  // narrow landscape windows. Parallax stays inside each of these bands.
  const wide=innerWidth>1.2*innerHeight;
  const corner=pt.x<.36&&pt.y<.36&&innerHeight<(wide?365:430);
  const middle=wide&&innerWidth<520&&pt.y>.52&&pt.x>.38&&pt.x<.64;
  return corner||middle;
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
  const n=p>PANORAMA+.37?pageFor(FOCUS,travel.id,travel.contact):Math.min(PANORAMA,Math.round(p));
  const d=Math.abs(p-Math.min(FOCUS,n));
  const passing=tw&&Math.round(tw.from)!==Math.min(n,FOCUS)&&travel.dest!==Math.min(n,FOCUS);
  const visibility=passing?0:n>=CONTACT?readable((p-PANORAMA-.37)/.21):readable(1-d*(n>PANORAMA?2.7:2.33));
  return {n,d,passing,visibility};
}
// The lens spring is also the text clock. Both stacks are transparent
// at the hand-off, including if the visitor reverses before settling.
let lastReading=0,readingFrame=-1;
function readProject(n,t){
  if(readingFrame===n&&lastReading===t)return;
  readingFrame=n;lastReading=t;
  const expanded=t>=.34;
  main.classList.toggle('expanded',expanded);
  if(!workAt(n))return;
  const stack=verseLayer.querySelector(expanded?'.verse:not([hidden]) .work-copy':'.verse:not([hidden]) .short-copy');
  for(const [i,part] of Array.from(stack.children).entries()){
    const show=expanded?readable((t-.34-i*.086)/.4):1-readable((t-(3-i)*.03)/.25);
    part.style.setProperty('--reveal',show);
  }
}
// Let the title arrive first, then the introduction and only then the
// action. Reversing the camera unwinds the same sequence without timers.
function readContact(n,blocked){
  const stack=verseLayer.querySelector('.destination:not([hidden]) .short-copy');
  const t=travel.step-PANORAMA;
  stack.children[0].style.setProperty('--reveal',readable((t-.46)/.24));
  stack.children[1].style.setProperty('--reveal',readable((t-.6)/.25));
  stack.children[2].style.setProperty('--reveal',readable((t-.85)/.15));
  const action=stack.lastElementChild;
  if(blocked||t<1)action.removeAttribute('href');
  else action.setAttribute('href',screens[n].href);
}
let lastOpacity=-1,lastMarkerOpacity=-1,lastLegend=null,lastStep=-1;
function updateUI({n,d,passing,visibility},projection,reading){
  const tw=travel.tween;
  const changed=n!==frame;
  if(changed)showFrame(n);
  readProject(n,reading);
  const legend=projection?[screens[n].inscription,screens[n].legend].join('\n'):null;
  if(legend!==lastLegend){
    if(legend)main.setAttribute('aria-description',legend);
    else main.removeAttribute('aria-description');
    lastLegend=legend;
  }
  if(visibility!==lastOpacity)verseLayer.style.opacity=lastOpacity=visibility;

  // Turn the ring away with its jade face when the lock is spun by hand.
  const showMarkers=passing?0:readable(1-reading*3)*readable(1-d*4)*(n===2?readable(1-Math.abs(drag)*2.5):1);
  if(showMarkers!==lastMarkerOpacity)markers.style.opacity=lastMarkerOpacity=showMarkers;
  const blockText=visibility<.83||!!tw||(detail.hidden?reading>.09:reading<.82);
  const blockPins=!!tw||d>.048||!detail.hidden||showMarkers<.5;
  if(n>=CONTACT&&(travel.step!==lastStep||kinetic!==!!tw||changed))readContact(n,blockText);
  lastStep=travel.step;
  if(verseLayer.inert!==blockText)verseLayer.inert=blockText;
  if(markers.inert!==blockPins)markers.inert=blockPins;
  if(detail.hidden&&!passing&&d<.25){
    for(const el of markers.children){
      const pt=world.point(+el.dataset.beam,+el.dataset.at);
      const x=(pt.x-.5)*innerWidth, y=(pt.y-.5)*innerHeight;
      const placement='translate(-50%,-50%) translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,0)';
      if(el.placement!==placement){
        el.style.transform=el.placement=placement;
        el.style.setProperty('--tip-x',(pt.x*innerWidth).toFixed(2)+'px');
        el.classList.toggle('below',labelBelow(pt));
      }
    }
  }
  const busy=!!tw;
  if(busy!==kinetic){
    kinetic=busy;
    main.classList.toggle('moving',busy);
  }
  if(!busy&&focusTarget){
    if(document.activeElement===main||document.activeElement===document.body)
      $(focusTarget)?.focus({preventScroll:true});
    focusTarget=null;
  }
  const notice=frameName(n)+(n>=CONTACT?'，个人介绍。滚动返回全景。':detail.hidden?'':'，项目详情。向下滚动返回简介。');
  if(!busy&&notice!==lastNotice){
    lastNotice=notice;
    $('#guide').textContent=notice;
  }
}
function draw(hoverResponse=1){
  const text=caption();
  const projection=projectionAt(travel.step,text.n,text.passing);
  const tw=travel.tween;
  const reading=tw?.departure?.n===text.n&&tw.phase<.5?tw.departure.reading:
    workAt(text.n)?inspection.value:0;
  world.draw({step:Math.min(PANORAMA,travel.step),focus:Math.max(0,travel.step-PANORAMA),id:travel.id,
    hover:travel.tween?-1:hover,seconds:clock,windTime:clock+windStart,drag,mouseX:parallax[0],mouseY:parallax[1],
    caption:text.visibility,page:text.n,projection,path:travel.orbit,expanded:reading,
    inspect:travel.step>PANORAMA?0:inspection.value,
    hoverResponse,moving:!!tw||dragging||inspection.moving});
  updateUI(text,projection,reading);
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
  travel.tick(dt);
  inspection.tick(dt);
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
  if(!animation&&(inspection.moving||!staticMode&&(!paused||travel.tween||drag)))animation=requestAnimationFrame(tick);
}
function bind(){
  document.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.button!==0)return;
    const a=e.target.closest('[data-go],[data-work],a.pin');
    if(!a)return;
    e.preventDefault();
    if(a.hasAttribute('data-go'))go(Number(a.dataset.go));
    else if(a.matches('a.pin'))openContact(Number(a.dataset.beam));
    else openWork(Number(a.dataset.work));
  });
  $('#close-work').onclick=exit;
  $('#next').onclick=()=>step(1);
  $('#back').onclick=back;
  const available=()=>ready;
  resetWheel=gestures(main,{available,go,step,back,
    jumping:()=>travel.jumping,
    tap:(e,start)=>{
      if(travel.tween)return false;
      const pin=start.closest('.pin');
      if(pin){
        pin.click();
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
    if(travel.tween||!detail.hidden||e.target.closest('.pin'))return;
    const over=e.target===canvas||e.target.id==='print';
    if(over&&(frame===PANORAMA||frame===2||isKey(frame))){
      pendingPointer={x:cursor[0]+.5,y:cursor[1]+.5};
      inspectPointer=true;
      if(paused||staticMode)redraw();
    }else setHover(-1);
  });
  main.addEventListener('pointerleave',()=>{cursor=[0,0];pendingPointer=null;setHover(-1);});
  function activate(e,start){
    if(travel.tween||markers.inert||start!==canvas&&start.id!=='print')return false;
    const id=target(e);
    if(id<0)return false;
    if(frame===PANORAMA){
      if(!linkBeams.has(id))return false;
      openContact(id);
    }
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
  if(route.step===0&&!reduced.matches&&!document.hidden){
    // The title outlasts the navigation. Clear this first-load state on
    // completion or when leaving the opening cancels its animation.
    main.dataset.arriving=loading.classList.contains('weaving')?'weaving':'still';
    const entering=$('.opening').getAnimations().find(a=>a.animationName==='opening-title');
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
        e.preventDefault();toPrint();travel.aim(route.step,route.id,true,route.contact);redraw();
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
  if(params.has('inspect'))window.reliarc={
    state:()=>({page:frame,at:travel.step,aim:travel.dest,id:travel.id,loading:showing/100,
      mode:main.dataset.mode,error:stageError?.message,work:route.work,
      paused,inspect:inspection.value,moving:!!travel.tween||inspection.moving,...world.position?.()}),
    point:(id,part)=>world.point(id,part),hit:(x,y)=>world.hit(x,y),
    freeze:(p,id=0,s=1.6,over=-1,x=0,y=0,study=0,contact=false)=>{
      paused=true;parallax=[x,y];clock=s;windStart=0;travel.aim(p,id,true,contact);setHover(over);
      inspection.aim(study,true);detail.hidden=!study;$('.control').hidden=!!study;draw();
    }
  };
}
function toPrint(){
  staticMode=true;canvas.hidden=true;
  main.dataset.mode='print';
  $('#print').hidden=false;
  world=makePrint($('#print'));
}
initialize();
