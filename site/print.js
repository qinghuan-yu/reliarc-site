// Non-WebGL fallback. Each marker comes from the same camera that rendered
// the corresponding still. No Three.js dependency in this path.
import {PANORAMA,FOCUS,subjects,thumbnail,screens,printKey} from './content.js';
import {wide,square,portrait} from './views/positions.js';
import {gates} from './views/detail/reading.js';

// Keep the same breakpoint and framing as the live camera. The image
// includes extra scenery on all sides. Marker positions are relative
// to its centre gate and are unaffected by that extra border.
export function stillFrame(ratio,page){
  const lens=ratio>1.2?wide:ratio<.66?portrait:square;
  const fit=ratio*lens.height/lens.width;
  // Leave room for the lowest pin above the tick rail on short screens.
  const crop=page<2?1.28:page===PANORAMA?1.048:page>=FOCUS?1.054:1.103;
  const height=fit>1?Math.min(fit,crop):Math.min(1,fit*crop);
  const width=height/fit;
  return {lens,height,width,imageW:width*lens.fullWidth/lens.width,imageH:height*lens.fullHeight/lens.height};
}

// Fit the square end by its shorter edge. Leave room for the links at
// the foot of a nearly square screen and crop only the surrounding hall.
export function readingFrame(ratio){
  const wide=ratio>=1.03,lens=wide?gates.wide:gates.tall;
  const fit=ratio*lens.height/lens.width;
  const width=wide?Math.min(1,.87*ratio)/fit:Math.min(1,.85/ratio);
  const height=width*fit;
  const s=lens.source;
  return {lens,height,width,imageW:width*lens.fullWidth/lens.width,imageH:height*lens.fullHeight/lens.height,
    source:{x:.5+(s.x-.5)*width,y:.5+(s.y-.5)*height,w:s.w*width,h:s.h*height}};
}

export function makePrint(view) {
  let page=-1,frame,reading=false,src;
  function coords(x,y) {
    return {x:.5+(x-.5)*frame.width,y:.5+(y-.5)*frame.height};
  }
  function resize(){
    if(page<0||!innerHeight||!innerWidth)return;
    const ratio=innerWidth/innerHeight;
    frame=reading?readingFrame(ratio):stillFrame(ratio,page);
    const {imageW,imageH,lens}=frame;
    src=reading?'/views/detail/'+lens.file:thumbnail(page,lens.format);
    view.style.setProperty('--still','url("'+src+'")');
    view.style.setProperty('--image-w',imageW*100+'%');
    view.style.setProperty('--image-h',imageH*100+'%');
    view.dataset.extend=imageW<.999?'x':imageH<.999?'y':'';
    view.style.backgroundColor=screens[page]?.side<2?'#e3e4dc':'#121c19';
  }
  function draw({step,id,focus,read=0}){
    const n=focus?FOCUS+subjects[id]:step;
    if(n!==page||reading!==!!read){page=n;reading=!!read;resize();}
  }
  // CSS backgrounds don't participate in document.fonts.ready. Decode
  // only the active camera's still, using the same URL as the background.
  function firstFrame(){
    if(!frame)return;
    const image=new Image();
    image.src=src;
    return image.decode?.();
  }
  function hit(x,y,px=0){
    if(page!==PANORAMA)return -1;
    let distance=Infinity,best=-1;
    frame.lens.pieces.forEach(([a,b,,,c,d],i)=>{
      const start=coords(a,b),end=coords(c,d);
      const dx=(x-start.x)*innerWidth,dy=(y-start.y)*innerHeight;
      const vx=(end.x-start.x)*innerWidth,vy=(end.y-start.y)*innerHeight;
      const f=Math.min(1,Math.max(0,(dx*vx+dy*vy)/(vx*vx+vy*vy)));
      const gap=Math.hypot(dx-f*vx,dy-f*vy);
      if(gap<distance&&gap<Math.hypot(vx,vy)*.139+px){distance=gap;best=i;}
    });
    return best;
  }
  function point(id,part=0){
    if(page===PANORAMA){
      const xy=frame.lens.pieces[id],i=part>0?0:part<0?4:2;
      return coords(xy[i],xy[i+1]);
    }
    return coords(...(frame.lens.anchors[printKey(page)]||[.5,.5]));
  }
  return {resize,draw,point,hit,firstFrame,sourceBounds:()=>frame.source};
}
