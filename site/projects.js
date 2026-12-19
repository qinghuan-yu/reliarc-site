import {draft} from './copy.js';

// Add one row here. A free slot is assigned automatically when omitted.
// Explicit addresses keep the same piece across insertions and reorders.
export const projects = defineProjects([
  {name:'Pianalysis', slug:'pianalysis', repo:'Pianalysis', slot:'y12', noteSlug:'piano-room'},
  {name:'MCMer', slug:'mcmer', repo:'MCMer', slot:'y21', noteSlug:'models',
    example:{constraint:'x + y ≤ 4',before:'23',after:'22'}},
  {name:'Dialograph', slug:'dialograph', repo:'Dialograph', slot:'x12', noteSlug:'notes'},
  {name:'Decision Arena', slug:'decision-arena', repo:'deconstruct', slot:'z10'},
  {name:'Melody Annotator', slug:'melody-annotator', repo:'vue-piano', slot:'x02'},
  {name:'ESP32 GIF Player', slug:'esp32-gif-player', repo:'gif-player', slot:'z22'}
]);

export function defineProjects(rows){
  const paths=new Set(['opening','veins','lock','atrium','signature','release','contact','terraces']);
  if(!rows.length)throw Error('At least one project is required');
  return rows.map((p,i)=>{
    const noteSlug=p.noteSlug||p.slug+'-note';
    for(const slug of [p.slug,noteSlug]){
      if(!slug||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)||paths.has(slug))
        throw Error('Invalid, duplicate or reserved scene slug: '+slug);
      paths.add(slug);
    }
    if(!p.name?.trim()||!p.repo?.trim())throw Error('Missing project name or repo: '+p.slug);
    return {...draft.project,...p,noteSlug,number:String(i+1).padStart(2,'0'),
      path:'/work/'+p.slug,source:'https://github.com/qinghuan-yu/'+encodeURIComponent(p.repo)};
  });
}
