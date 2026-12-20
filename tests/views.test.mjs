import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {wide,portrait,square,library} from '../site/views/positions.js';
import {stillFrame} from '../site/print.js';
import {FIRST_KEY,PANORAMA,CONTACT,links,lockPin,shots,screens,subjects,thumbnail,printKey} from '../site/content.js';
import {available,sockets,signature} from '../site/slots.js';
import {getFrames,localPoint,project} from '../site/optics.js';
import {makeLock} from '../site/joinery.js';

const lock=makeLock({});
async function checkImages(format,w,h){
  const paths=screens.map((_,i)=>thumbnail(i,format));
  assert.equal(new Set(paths.slice(0,CONTACT)).size,CONTACT);
  for(const [i,{beam,side}] of links.entries()){
    const {tag,kind}=sockets[beam];
    assert.equal(side,kind);
    const name=beam===signature?'signature':library[tag][1];
    assert.ok(paths[CONTACT+i].endsWith('/'+name+'.webp'));
  }
  for(const path of new Set(paths)){
    const data=await readFile(new URL('../site'+path,import.meta.url));
    assert.equal(data.toString('ascii',8,12),'WEBP',path);
    assert.equal(data.readUInt32LE(4)+8,data.length,path);
    // Chrome can emit either a colour-managed container or a plain VP8 frame.
    const extended=data.toString('ascii',12,16)==='VP8X';
    const size=extended?[data.readUIntLE(24,3)+1,data.readUIntLE(27,3)+1]:
      [data.readUInt16LE(26)&16383,data.readUInt16LE(28)&16383];
    assert.deepEqual(size,[w,h],path);
  }
}
test('Small rendering previews exist for each camera',()=>checkImages('',640,360));
for(const {anchors,pieces,width,height,format,fullWidth,fullHeight} of [wide,portrait,square]){
  test(format+' stills are available for every stop',()=>checkImages(format,fullWidth,fullHeight));

  test(format+' hit areas match the rendered views',()=>{
    const frames=getFrames(width/height,lock.groove);
    lock.layout(frames);
    const verify=(i,b,part,[x,y])=>{
      const p=project(frames[i],localPoint(b.pose,part*b.long*.5));
      assert.ok(Math.hypot(x-p.x,y-p.y)<.00002,'Projection changed. Run npm run views.');
    };
    assert.equal(Object.keys(anchors).length,available.length+1);
    for(let i=2;i<PANORAMA;i++){
      lock.pose(i,-1,0,-1,1.6,0);
      const s=shots[i-FIRST_KEY];
      verify(i,lock.beams[i===2?lockPin[0]:s.id],i===2?lockPin[1]:s.pin,anchors[printKey(i)]);
    }
    lock.pose(PANORAMA,-1,0,-1,1.6,0);
    assert.equal(pieces.length,subjects.length);
    for(const [id,line] of pieces.entries()){
      for(const [j,part] of [1,0,-1].entries())verify(PANORAMA,lock.beams[id],part,line.slice(j*2));
    }
  });
}
test('Adaptive static views keep the 27 hits within the viewport on both sides of each breakpoint',()=>{
  for(const ratio of [.36,.393,.462,.52,.64,.659,.66,.8,1,1.2,1.201,1.5,16/9,2,2.18,3.55]){
    const {width,height,lens}=stillFrame(ratio,PANORAMA);
    assert.ok(Math.abs(width*ratio/height-lens.width/lens.height)<1e-6);
    for(const [,,x,y] of lens.pieces){
      assert.ok(Math.abs(x-.5)*width<.484&&Math.abs(y-.5)*height<.484);
    }
  }
});
test('Extra scenery covers the entire window without scaling or mirroring at the edges',()=>{
  for(const ratio of [1/3,.35,.462,.6599,.66,.9,1.2,1.2001,1.6,16/9,2.37,32/9]){
    for(const i of screens.keys()){
      const {imageW,imageH,width,height,lens}=stillFrame(ratio,i);
      assert.ok(imageW>=1-1e-8&&imageH>=1-1e-8,'Coverage at '+ratio+' / '+i);
      assert.ok(Math.abs(imageW*ratio/imageH-lens.fullWidth/lens.fullHeight)<1e-6);
      assert.ok(Math.abs(width-imageW*lens.width/lens.fullWidth)<1e-6);
      assert.ok(Math.abs(height-imageH*lens.height/lens.fullHeight)<1e-6);
    }
  }
});
