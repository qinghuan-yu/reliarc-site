import {profile,contacts} from './copy.js';
import {assignSlots,sockets,signature} from './slots.js';
import {projects} from './projects.js';
import {library} from './views/positions.js';

export const works=projects;
export const FIRST_KEY=3, PANORAMA=FIRST_KEY+works.length, FOCUS=PANORAMA+1;
// All axial slides have reached their release anchors by 40% of the
// flight (release.js). After this point no drawer is coupled to the lock.
export const UNLATCHED=PANORAMA-1+.4;
export const lockPin=[4,1];
export const shots=assignSlots(works);
export const pinAt=shots.map(s=>s.pin);
export const isKey=n=>n>=FIRST_KEY && n<PANORAMA;
export const links=contacts.map(({slot,...link})=>{
  const {id,kind}=sockets.find(s=>s.tag===slot);
  return {...link,beam:id,side:kind,title:link.label,contact:true};
});

// A tenon can have two stories. Keep the old project addresses separate
// from the personal destinations even when they share a camera rail.
const byId=new Map(shots.map(({id},i)=>[id,i]));
export const subjects=sockets.map(({id,subject})=>
  byId.get(id)??(subject===signature?works.length:byId.get(subject)??subject%works.length));
export const notes=[
  ...works.map(({slug,name,noteSlug,kicker,copy},i)=>({
    beam:shots[i].id,slug:noteSlug||slug+'-note',title:kicker,copy,
    label:name,kicker:name,side:shots[i].kind
  })),
  {beam:signature,slug:'signature',title:profile.signature,credit:true,label:'RELIARC',kicker:'RELIARC',side:3}
];

export const CONTACT=FOCUS+notes.length;
const contactPages=new Map(links.map(({beam},i)=>[beam,CONTACT+i]));
export const screens=[
  {slug:'',label:'开篇',title:'reliarc',cue:'向下滚动'},
  {slug:'veins',label:'个人简介',inscription:profile.inscription,legend:profile.legend},
  {slug:'lock',label:'悬锁',title:profile.lab,copy:profile.labSubtitle,cue:'下滑抽榫'},
  ...works.map(({slug,name,kicker,copy},i)=>({
    slug,title:name,label:name,kicker,copy,cue:i===works.length-1?'展开全景':'继续下滑'
  })),
  {slug:'atrium',label:'个人链接'},
  ...notes,...links
];
export const frameName=i=>screens[i].label;

// Reveal only at the engraved close-up. Crossing it on a long jump is
// not a stop, even when the chapter counter passes through exactly 1.
export function projectionAt(step,page,passing=false){
  if(page!==1||passing)return 0;
  return Math.max(0,Math.min(1,(step-.856)/.13,(1.104-step)/.098));
}
export const chapterPath = i => i ? '/scene/' + screens[i].slug : '/';
export const workAt = i => isKey(i) ? works[i-FIRST_KEY] : i>=FOCUS&&i<CONTACT ? works[i-FOCUS] : undefined;
export const pageFor = (step,id,contact=false) => step!==FOCUS?step:contact?contactPages.get(id):FOCUS+subjects[id];
// Stills have no text. Identify the image by its physical socket, even
// after renaming, adding or moving projects without running the exporter.
export const printKey=n=>isKey(n)?shots[n-FIRST_KEY].tag:'lock';
export function thumbnail(n,format=''){
  const {slug,beam}=screens[n];
  const name=isKey(n)?library[printKey(n)][0]:n<FOCUS?slug||'opening':
    beam===signature?'signature':library[sockets[beam].tag][1];
  return '/views/'+(format?format+'/':'')+name+'.webp';
}
