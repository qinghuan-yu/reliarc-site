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
export const notes=[
  {slug:'piano-room',title:'琴房',copy:'同一段旋律，我会反复弹上几遍。\n只换左手的和弦，听它的语气怎么变。'},
  {slug:'models',title:'建模手记',copy:'在数学建模队里，我负责把想法写成程序。\n换一组数据，原来的结论还成立吗？'},
  {slug:'notes',title:'学习笔记',copy:'我习惯在笔记里留下提问的顺序。\n隔一段时间再看，就知道当初卡在了哪一步。'},
  {slug:'decision-arena-note',title:'决策工具',copy:works[3].intro},
  {slug:'melody-annotator-note',title:'旋律标注',copy:works[4].intro},
  {slug:'esp32-gif-player-note',title:'口袋屏',copy:works[5].intro},
  {slug:'signature',title:'清欢棫',credit:true}
].map((n,i)=>({...n,label:works[i]?.name||'RELIARC LAB',kicker:works[i]?.name||'RELIARC LAB',side:framing[i]}));

export const screens=[
  {slug:'',label:'丝缕成山',title:'山河入榫',cue:'向下滚动'},
  {slug:'veins',label:'丝入金纹',inscription:'RELIARC LAB'},
  {slug:'lock',label:'天井悬锁',title:'清欢棫',copy:'写程序，弹钢琴，偶尔去看山。',cue:'下滑抽榫'},
  ...works.map(({slug,name,label,kicker,copy},i)=>({
    slug,title:name,label,kicker,copy,cue:i===works.length-1?'解开整把锁':'继续下滑'
  })),
  {slug:'atrium',label:'展厅全景'},
  ...notes
];
export const frameName = i => [screens[i].label, isKey(i) || i>=FOCUS ? screens[i].title : screens[i].inscription].join(' ').trim();
export const chapterPath = i => i ? '/scene/' + screens[i].slug : '/';
export const workAt = i => isKey(i) ? works[i-FIRST_KEY] : i>=FOCUS ? works[i-FOCUS] : undefined;
export const pageFor = (step,id) => step===FOCUS?FOCUS+subjects[id]:step;
export const thumbnail = (n,format='') => '/views/'+(format?format+'/':'')+(screens[n].slug||'opening')+'.webp';
