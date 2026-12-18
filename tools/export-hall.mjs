// The baking mesh and the scene share the same construction and atlas.
// Convert Y-up coordinates to Blender Z-up, including the repeated occluders.
import {hallFaces,atlasSize} from '../site/architecture.js';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

export function exportHall({faces,density}=hallFaces()){
  const data=faces.map(({p,skin,uv,bay})=>[
    bay<2,skin,p.flatMap(v=>[v.x,-v.z,v.y]),uv.flat()
  ]);
  // Discard platform-level trig roundoff. Keep sub-texel precision in UV.
  const round=(_,x)=>typeof x==='number'?Math.round(x*1e9)/1e9:x;
  return JSON.stringify({atlasSize,density,data},round);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const mesh=hallFaces();
  const dir=new URL('../.scratch/',import.meta.url);
  await mkdir(dir,{recursive:true});
  await writeFile(new URL('hall.json',dir),exportHall(mesh));
  console.log(mesh.faces.length+' quads, '+atlasSize+'², '+mesh.density+' texels/metre.');
}
