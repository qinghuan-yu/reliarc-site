// The two static readings share one transparent WebP. Render the same
// fittings and dial as the live exhibit, without a second copy of the room.
import {chromium} from 'playwright';
import {once} from 'node:events';
import {writeFile,mkdir} from 'node:fs/promises';
import {server} from '../server.mjs';

const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-webgl']});
server.listen(0,'127.0.0.1');await once(server,'listening');
try{
  const page=await browser.newPage();
  const problems=[];
  page.on('pageerror',e=>problems.push(e.message));
  page.on('console',m=>{if(m.type()==='error')problems.push(m.text());});
  await page.route('**/instrument.html',r=>r.fulfill({contentType:'text/html',body:'<canvas></canvas>'}));
  await page.goto('http://127.0.0.1:'+server.address().port+'/instrument.html');
  const data=await page.evaluate(async()=>{
    const T=await import('/lib/three.module.min.js');
    const {makeNoise}=await import('/noise.js');
    const {makeRule}=await import('/rule.js');
    const {open,closed,reading,ruleLayout}=await import('/limit.js');
    const canvas=document.querySelector('canvas');
    const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,preserveDrawingBuffer:true});
    renderer.setSize(2160,1400);
    const sheet=document.createElement('canvas');
    sheet.width=1080;sheet.height=1400;
    const ctx=sheet.getContext('2d');
    ctx.imageSmoothingQuality='high';
    const texture=async name=>{
      const value=await new T.TextureLoader().loadAsync('/art/'+name+'.webp');
      value.wrapT=value.wrapS=T.MirroredRepeatWrapping;
      return {value};
    };
    const actor=makeRule({uBronze:await texture('bronze'),uJade:await texture('jade'),
      uNoise:{value:makeNoise()},uLantern:{value:null},uProbeRes:{value:8},uView:{value:new T.Matrix3()}});
    const camera=new T.OrthographicCamera(-540,540,500,-200,1,4000);
    camera.position.z=1800;
    const scene=new T.Scene().add(actor.group);
    actor.group.traverse(node=>{if(node.material)node.material.defines.STILL=1;});
    const frame={p:new T.Vector3(0,0,8),q:new T.Quaternion(),aspect:1.7,fov:37};
    const key={pose:{p:new T.Vector3(),q:frame.q},long:6.4};
    for(const [i,t] of [closed,open].entries()){
      actor.pose(frame,key,{...reading(t),layout:ruleLayout(frame.aspect),over:0},0,0);
      actor.group.scale.setScalar(1);
      actor.group.position.set(0,0,0);
      actor.group.rotation.set(.14,-.05,.042);
      renderer.render(scene,camera);
      ctx.drawImage(canvas,0,i*700,1080,700);
    }
    return sheet.toDataURL('image/webp',.86);
  });
  if(problems.length||!data.startsWith('data:image/webp;base64,'))throw Error(problems.join(', ')||'Missing WebP encoder');
  const bytes=Buffer.from(data.split(',')[1],'base64');
  if(bytes.length<4096)throw Error('Empty dial');
  const folder=new URL('../site/views/detail/',import.meta.url);
  await mkdir(folder,{recursive:true});
  await writeFile(new URL('mcmer.webp',folder),bytes);
  console.log('MCMer stills',bytes.length,'bytes');
}finally{await browser.close();server.close();}
