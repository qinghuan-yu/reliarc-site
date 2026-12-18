import {draft} from './copy.js';

export const projects = [
  {name:'Pianalysis', slug:'pianalysis', repo:'Pianalysis'},
  {name:'MCMer', slug:'mcmer', repo:'MCMer'},
  {name:'Dialograph', slug:'dialograph', repo:'Dialograph'},
  {name:'Decision Arena', slug:'decision-arena', repo:'deconstruct'},
  {name:'Melody Annotator', slug:'melody-annotator', repo:'vue-piano'},
  {name:'ESP32 GIF Player', slug:'esp32-gif-player', repo:'gif-player'}
].map((p,i) => ({
  ...draft.project,...p,number:String(i+1).padStart(2,'0'),path:'/work/'+p.slug,
  source:'https://github.com/qinghuan-yu/'+p.repo
}));
