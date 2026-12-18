import {draft} from './copy.js';
import {projects} from './projects.js';

export const works=projects;
export const FIRST_KEY=3, PANORAMA=FIRST_KEY+works.length, FOCUS=PANORAMA+1;
// All axial slides have reached their release anchors by 40% of the
// flight (release.js). After this point no drawer is coupled to the lock.
export const UNLATCHED=PANORAMA-1+.4;
export const lockPin=[4,1];
export const pinAt=[1,1,1,1,1,1];
export const isKey=n=>n>=FIRST_KEY && n<PANORAMA;

// Each beam retains its identity. The smaller pieces over the plinth
// revisit the same subjects from other angles.
export const subjects=[0,1,2,3,4,5,6, 0,3,2,4,2,0,1,5,4,1,2,4,5,2,3,0,4,3,6,6];
export const framing=[0,1,2,0,2,1,3]; // left / right composition per subject
const noteSlugs=['piano-room','models','notes'];
export const notes=[
  ...works.map(({slug,name},i)=>({
    slug:noteSlugs[i]||slug+'-note',title:draft.noteTitle,copy:draft.note,
    label:name,kicker:name,side:framing[i]
  })),
  {slug:'signature',title:draft.signature,credit:true,label:'RELIARC',kicker:'RELIARC',side:3}
];

export const screens=[
  {slug:'',label:'开篇',title:draft.title,cue:draft.hint},
  {slug:'veins',label:'刻字',inscription:'RELIARC'},
  {slug:'lock',label:'悬锁',title:draft.signature,copy:draft.profile,cue:draft.hint},
  ...works.map(({slug,name,label,kicker,copy})=>({
    slug,title:name,label,kicker,copy,cue:draft.hint
  })),
  {slug:'atrium',label:'全景'},
  ...notes
];
export const frameName = i => [screens[i].label, isKey(i) || i>=FOCUS ? screens[i].title : screens[i].inscription].join(' ').trim();
export const chapterPath = i => i ? '/scene/' + screens[i].slug : '/';
export const workAt = i => isKey(i) ? works[i-FIRST_KEY] : i>=FOCUS ? works[i-FOCUS] : undefined;
export const pageFor = (step,id) => step===FOCUS?FOCUS+subjects[id]:step;
export const thumbnail = (n,format='') => '/views/'+(format?format+'/':'')+(screens[n].slug||'opening')+'.webp';
