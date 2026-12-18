import {projects} from '../site/projects.js';
import {assignSlots,available} from '../site/slots.js';

const used=new Map(assignSlots(projects).map(({tag},i)=>[tag,projects[i].name]));
console.log('可用榫位 '+(available.length-used.size)+' / '+available.length);
console.log('榫位    材质    项目');
for(const {tag,jade} of available){
  console.log(tag+'     '+(jade?'青玉':'深木')+'    '+(used.get(tag)||'空闲'));
}
