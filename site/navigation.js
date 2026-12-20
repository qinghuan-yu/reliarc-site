import {screens,chapterPath,works,shots,FIRST_KEY,PANORAMA,FOCUS,UNLATCHED,isKey} from './content.js';

// The last interval includes extraction, radial flight and settling. There
// is no destination (or deceleration to zero) at the crossing.
export const stepTime=[4080,2480,...shots.map(s=>s.stroke.ms),4100];
const bindingBias=1.24;

export function parseLocation(path) {
  const clean=path.replace(/\/+$/,'')
    .replace(/^\/(work|scene)\/(?:esp32-gif-player|reliarc-site)(-note)?$/,'/$1/reliarc$2');
  const work=works.findIndex(p=>p.path===clean);
  if(work>=0) return {step:FIRST_KEY+work,id:shots[work].id,work};
  if(clean==='/about')return {step:1,id:0};
  if(clean==='/work')return {step:FIRST_KEY,id:shots[0].id};
  if(['/contact','/scene/contact','/scene/release','/scene/terraces'].includes(clean))return {step:PANORAMA,id:0};
  const frame=screens.findIndex((v,i)=>chapterPath(i)===clean);
  if(screens[frame]?.contact)return {step:FOCUS,id:screens[frame].beam,contact:true};
  return {step:Math.min(FOCUS,Math.max(0,frame)),id:isKey(frame)?shots[frame-FIRST_KEY].id:screens[frame]?.beam??0};
}

// Between the hanging lock and the release latch, a long jump is one
// orbit. Keep the entry and release rails at their natural scale, even
// when a single selection spans the entire sequence.
const latchStop=PANORAMA-1;
const clampToLock=x=>Math.max(FIRST_KEY-1,Math.min(latchStop,x));
function shortcut(from,stop,previous,latch){
  const a=clampToLock(from),b=clampToLock(stop);
  const gap=Math.abs(b-a);
  const lead=Math.abs(from-a),tail=Math.abs(stop-b);
  // An adjacent scroll follows the authored rail. When it is only the
  // last part of a longer trip, allow time to turn around the sculpture.
  const adjacent=gap<=1&&!lead&&!tail&&latch===1;
  if(!previous&&(!gap||adjacent))return null;
  // A very early change of mind should unwind only the distance already
  // covered. A redirected or closed starting pose is not a chapter stop.
  const retrace=previous?.from===b&&!previous.previous&&!previous.lead&&!tail&&
    (b!==latchStop||previous.latch===1);
  const length=1.26+.05*Math.min(7,gap);
  return {from:a,to:b,previous,retrace,latch,lead,tail,length,total:lead+length+tail,mix:0};
}

// Time each physical move separately. At the join the eye travels at one
// common, nonzero speed in rail units, even when an orbit skips five keys.
function timing(from,stop,path,initial,latch){
  const parts=[];
  const rail=(a,b)=>{
    while(a!==b){
      const next=a<b?Math.min(b,Math.floor(a)+1):Math.max(b,Math.ceil(a)-1);
      const k=Math.floor(Math.min(a,next));
      const length=Math.abs(next-a);
      const base=k===PANORAMA?(next===FOCUS?1620:1340):stepTime[k];
      // Turning back to the last project can involve a full extraction
      // even if the camera is only a few millimetres past the latch.
      const extract=stop===latchStop&&a>next?(1-latch)*1780:0;
      parts.push({from:a,to:next,length,ms:Math.max(extract,base*length**.72),k});
      a=next;
    }
  };
  if(path){
    rail(from,path.from);
    const span=Math.abs(path.to-path.from);
    const duration=(path.from===2||path.to===2?1940:1740)+Math.min(7,span)*68;
    const ms=path.retrace?duration*path.previous.mix**.46:duration;
    parts.push({from:path.from,to:path.to,length:path.length,ms,orbit:true});
    rail(path.to,stop);
  }else rail(from,stop);
  let ms=0,distance=0;
  for(const part of parts){
    // Through shots spend less time braking at the ends. Keep the entire
    // unlocking interval, including on a direct visit from the opening.
    if(parts.length>1&&part.k!==latchStop)part.ms*=part.orbit ? .96 : .84;
    part.ms=Math.max(150,part.ms);
    part.begin=ms;part.offset=distance;
    part.rate=part.length/part.ms;
    ms+=part.ms;
    distance+=part.length;
  }
  const first=parts[0],span=Math.sign(first.to-first.from)*first.length;
  const stretch=first.k===0&&span>0?1+bindingBias*span**2:1;
  let speed=span?Math.max(0,Math.min(1.35,initial*first.ms/span))/stretch*first.rate:0;
  for(const [i,part] of parts.entries()){
    const next=parts[i+1];
    part.start=speed/part.rate;
    speed=next ? .78*Math.min(part.rate,next.rate) : 0;
    part.end=speed/part.rate;
  }
  return {parts,ms,distance,velocity:first.start*stretch*span/first.ms};
}

// Integrate a smooth speed ramp on either side of a steady glide. Velocity
// and acceleration match on both joins, without stacking two ease curves.
const integral=u=>u*u*u*(1-.5*u);
const ease=u=>u*u*(3-2*u);
function advance(tw){
  const part=tw.parts.find(p=>tw.elapsed<p.begin+p.ms)??tw.parts.at(-1);
  const {start,end,ms,length,from,to}=part;
  const t=Math.min(1,(tw.elapsed-part.begin)/ms);
  const rise=.22,fall=.27;
  const cruise=(1-.5*(rise*start+fall*end))/(1-.5*(rise+fall));
  let progress,rate;
  if(t<rise){
    const u=t/rise;
    progress=t*start+rise*(cruise-start)*integral(u);
    rate=start+(cruise-start)*ease(u);
  }else if(t>1-fall){
    const u=(1-t)/fall;
    progress=1-(1-t)*end-fall*(cruise-end)*integral(u);
    rate=end+(cruise-end)*ease(u);
  }else{
    progress=t*cruise+.5*rise*(start-cruise);
    rate=cruise;
  }
  // At the beginning the silk is still in front of the lens. Use more
  // of the shot for the visible binding onto the copper (step .42–.85).
  // The derivative is one at the cut, in both directions.
  if(part.k===0){
    const x=to>from?progress:1-progress;
    const bias=bindingBias*length*length;
    progress+=Math.sign(to-from)*bias*x*(1-x)**2;
    rate*=1+bias*(1-x)*(1-3*x);
  }
  tw.phase=(part.offset+length*progress)/tw.distance;
  if(tw.path)tw.path.mix=part.orbit?progress:part.offset<tw.path.lead?0:1;
  tw.velocity=Math.sign(to-from)*length*rate/ms;
  // The orbit is measured in physical rail units. A large chapter count
  // must not multiply the speed at the release gate on either side.
  if(part.orbit&&to!==from){
    // Match the real distance derivative at both joins. Bound it for
    // very short retraces so the chapter number is always monotone.
    const blend=1-Math.min(2,length/Math.abs(to-from));
    progress+=blend*(ease(progress)-progress);
  }
  return from+(to-from)*progress;
}

// A branch change retraces the old sightline before choosing a new one.
export class Travel {
  constructor(step=0,id=0,contact=false) {
    this.step=step;
    this.dest=step;
    this.id=id;
    this.requested=id;
    this.contact=this.requestedContact=contact;
    this.tween=null;
  }
  get jumping(){
    const tw=this.tween;
    return !!tw&&(!!tw.path||tw.stop!==this.dest||Math.abs(tw.stop-tw.from)>1);
  }
  get orbit(){
    if(this.step>=latchStop&&this.step<PANORAMA&&this.tween?.latch<1&&
        (this.step>latchStop||!this.tween.path))
      return {release:this.step,latch:this.tween.latch};
    return this.step===clampToLock(this.step)?this.tween?.path:null;
  }
  aim(dest,id=this.id,instant=false,contact=false){
    if(instant){
      this.step=this.dest=dest;
      this.id=this.requested=id;
      this.contact=this.requestedContact=contact;
      this.tween=null;return;
    }
    if(this.dest===dest && (dest!==FOCUS||id===this.requested&&contact===this.requestedContact))return;
    this.dest=dest;this.requested=id;this.requestedContact=contact;
    this.plan();
  }
  plan(){
    const initial=this.tween?.velocity||0;
    let stop=this.dest;
    if(this.step>PANORAMA){
      // Keep the outgoing caption until the eye is back in the hall.
      if(this.dest!==FOCUS||this.id!==this.requested||this.contact!==this.requestedContact) stop=PANORAMA;
    }else{
      this.id=this.requested;
      this.contact=this.requestedContact;
      if(this.step<PANORAMA && this.dest===FOCUS) stop=PANORAMA;
    }
    // A direct visit to the hall releases all pieces together. Keep
    // the last drawer open only when that project was actually selected.
    // Two clicks can precede one paint. An unstarted turn has no pose
    // of its own. Keep the actual pose, even at the exact release join.
    let previous=this.orbit;
    if(previous?.mix===0||previous?.mix===1){
      if(previous.mix===0&&previous.previous)previous=previous.previous;
      else previous=this.step===latchStop&&previous.latch<1?{release:latchStop,latch:previous.latch}:null;
    }
    const atGate=previous?.release===latchStop&&stop!==latchStop;
    const flying=this.step>latchStop&&this.step<PANORAMA;
    const bypass=stop>latchStop&&(this.step<latchStop||this.step===latchStop&&previous)
      ||this.step>latchStop&&stop<latchStop;
    const latch=atGate?previous.latch:flying&&this.step<UNLATCHED?this.tween?.latch??1:+!bypass;
    const path=shortcut(this.step,stop,flying||atGate?null:previous,latch);
    if(this.step===stop&&!path){this.tween=null;return;}
    this.tween={from:this.step,stop,elapsed:0,phase:0,path,latch,initialLatch:latch,
      ...timing(this.step,stop,path,initial,latch)};
  }
  tick(dt) {
    const tw=this.tween;
    if(!tw)return;
    tw.elapsed+=dt;
    this.step=advance(tw);
    if(tw.stop===latchStop)tw.latch=tw.initialLatch+(1-tw.initialLatch)*tw.phase;
    if(tw.elapsed>=tw.ms){
      this.step=tw.stop;
      this.tween=null;
      if(this.step!==this.dest)this.plan();
    }
  }
}

// Exact, critically damped lens drive. Reverse from the current position
// and velocity, including when history is changed in mid-dolly.
export class Inspection {
  constructor(){this.value=0;this.velocity=0;this.target=0;}
  get moving(){return this.value!==this.target||this.velocity!==0;}
  aim(active,instant=false){
    this.target=Number(active);
    if(instant){this.value=this.target;this.velocity=0;}
  }
  tick(ms){
    if(!this.moving)return;
    const rate=this.target?.0072:.0084;
    const delta=this.value-this.target,decay=Math.exp(-rate*ms);
    const drift=this.velocity+rate*delta;
    this.value=this.target+(delta+drift*ms)*decay;
    this.velocity=(this.velocity-rate*drift*ms)*decay;
    if(Math.abs(this.value-this.target)<.0008&&Math.abs(this.velocity)<.00001)
      this.aim(this.target,true);
  }
}

export function gestures(el,{available,step,go,back,jumping,rotate,tap}) {
  let total=0,lastWheel=-1e3,consumed=false,origin=null,swallow=false,selectedAt=-1e3;
  // Inertial wheel streams can outlive an orbit. Consume the entire stream,
  // including partial deltas that preceded a click or a history change.
  function resetWheel(){total=0;consumed=true;selectedAt=performance.now();}
  window.addEventListener('wheel',ev=>{
    if(!available()||ev.ctrlKey||ev.metaKey || Math.abs(ev.deltaX)>Math.abs(ev.deltaY))return;
    ev.preventDefault();
    const now=performance.now(),d=ev.deltaY*(ev.deltaMode===1?24:ev.deltaMode===2?innerHeight:1);
    const rest=now-lastWheel;
    lastWheel=now;
    if(rest>220){total=0;consumed=false;}
    // After a quiet gap, a deliberate new stroke can still redirect a
    // long trip. Keyboard controls can take over at any time.
    if(jumping()&&now-selectedAt<420)consumed=true;
    if(consumed)return;
    if(Math.sign(total)!==Math.sign(d))total=0;
    total+=d;
    if(Math.abs(total)>26){
      const direction=Math.sign(total);
      resetWheel();
      step(direction);
    }
  },{passive:false});
  window.addEventListener('keydown',ev=>{
    if(ev.ctrlKey||ev.metaKey||ev.altKey || !available())return;
    const key=ev.key;
    if(ev.repeat&&['Home','End','ArrowUp','ArrowLeft','ArrowDown','ArrowRight','PageUp','PageDown',' '].includes(key)){
      ev.preventDefault();return;
    }
    if(key==='Escape')back();
    else if(key==='Home')go(0);
    else if(key==='End')go(PANORAMA);
    else if(['ArrowUp','ArrowLeft','PageUp'].includes(key))step(-1);
    else if(['ArrowDown','ArrowRight','PageDown'].includes(key)||key===' '&&!ev.target.closest('button,a'))step(1);
    else return;
    ev.preventDefault();
  });
  el.addEventListener('pointerdown',e=>{
    if(!available() || e.button!==0 || !e.isPrimary){origin=null;return;}
    swallow=false;origin=null;
    const control=e.target.closest('[data-go],[data-work],#next,#back,#close-work');
    if(e.target.closest('.mast,.control,#project-nav,.verse a,.verse button')&&
      (!control||e.pointerType!=='touch'))return;
    origin={x:e.clientX,y:e.clientY,id:e.pointerId,drag:false,target:e.target,
      control,started:e.timeStamp};
  });
  el.addEventListener('pointermove',e=>{
    if(!origin||origin.control||e.pointerId!==origin.id)return;
    const dx=e.clientX-origin.x,dy=e.clientY-origin.y;
    if(!origin.drag && Math.abs(dx)>8 && Math.abs(dx)>Math.abs(dy)*1.3 && rotate(0)) {
      origin.drag=true;el.setPointerCapture(e.pointerId);
    }
    if(origin.drag)rotate(dx/innerWidth*4.15);
  });
  function finish(e,abort=false){
    if(!origin||e.pointerId!==origin.id)return;
    const delta=origin.y-e.clientY;
    const shortTap=!abort&&available()&&e.pointerType==='touch'&&e.timeStamp-origin.started<550&&
      Math.hypot(delta,origin.x-e.clientX)<12;
    // A swipe followed by history.back() can suppress the next click on
    // touch devices. Dispatch internal actions once, on release. External
    // anchors keep the browser's native click and long-press behaviour.
    if(origin.control){
      if(shortTap&&origin.control.isConnected&&!origin.control.closest('[hidden],[inert]')){
        origin.control.click();swallow=true;
      }
    }else if(origin.drag){rotate(null);swallow=true;}
    else if(!abort && Math.abs(delta)>Math.max(29,Math.min(60,innerHeight*.05)) && Math.abs(delta)>Math.abs(origin.x-e.clientX)){
      step(Math.sign(delta));swallow=true;
    }else if(shortTap){
      swallow=tap(e,origin.target);
    }
    origin=null;
  }
  window.addEventListener('pointerup',e=>finish(e));
  window.addEventListener('pointercancel',e=>finish(e,true));
  el.addEventListener('click',e=>{
    if(swallow && e.detail>0){
      e.stopImmediatePropagation();e.preventDefault();swallow=false;
    }
  },true);
  return resetWheel;
}
