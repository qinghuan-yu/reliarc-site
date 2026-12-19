// Non-WebGL fallback. Each marker comes from the same camera that rendered
// the corresponding still. No Three.js dependency in this path.
import {PANORAMA,FOCUS,subjects,thumbnail,screens,printKey} from './content.js';
import {wide,square,portrait} from './views/positions.js';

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

const stillRule='/views/detail/mcmer.webp';
// The hall camera looks back at the other end of the composition. These
// three positions are the projected centres of the close-up's copper face.
const closeupTip={wide:[.171,.699],square:[.233,.482],portrait:[.229,.544]};
export function makePrint(view,overlay) {
  let page=-1,frame,thread;
  function coords(x,y) {
    return {x:.5+(x-.5)*frame.width,y:.5+(y-.5)*frame.height};
  }
  function resize(){
    if(page<0||!innerHeight||!innerWidth)return;
    frame=stillFrame(innerWidth/innerHeight,page);
    const {imageW,imageH,lens}=frame;
    view.style.setProperty('--still','url("'+thumbnail(page,lens.format)+'")');
    view.style.setProperty('--image-w',imageW*100+'%');
    view.style.setProperty('--image-h',imageH*100+'%');
    view.dataset.extend=imageW<.999?'x':imageH<.999?'y':'';
    view.style.backgroundColor=screens[page]?.side<2?'#e3e4dc':'#121c19';
  }
  function tie(study){
    if(!thread){
      thread=document.createElementNS('http://www.w3.org/2000/svg','svg');
      thread.setAttribute('aria-hidden','true');
      thread.classList.add('still-thread');
      thread.append(document.createElementNS(thread.namespaceURI,'path'));
      overlay.prepend(thread);
      overlay.style.setProperty('--still-rule','url("'+stillRule+'")');
    }
    const {x,y,width,rightEye}=study.layout;
    const a=page>=FOCUS?coords(...closeupTip[frame.lens.format]):point(study.beam,1);
    const sign=rightEye?1:-1,w=width*innerWidth;
    const x0=a.x*innerWidth,y0=a.y*innerHeight,x1=x*innerWidth+.52*w*sign,y1=y*innerHeight-.021*w*sign;
    const offset=innerWidth/innerHeight<=1.2?.056:-.106;
    thread.firstChild.setAttribute('d','M'+x0+' '+y0+' C'+(x0+sign*w*offset)+' '+(y0+w*.07)+
      ' '+(x1+sign*w*.057)+' '+y1+' '+x1+' '+y1);
  }
  function draw({step,id,focus,study}){
    const n=focus?FOCUS+subjects[id]:step;
    if(n!==page){page=n;resize();}
    if(study)tie(study);
  }
  // CSS backgrounds don't participate in document.fonts.ready. Decode
  // only the active camera's still, using the same URL as the background.
  function firstFrame(){
    if(!frame)return;
    const urls=[thumbnail(page,frame.lens.format)];
    if(thread)urls.push(stillRule);
    return Promise.allSettled(urls.map(src=>{
      const image=new Image();image.src=src;
      return image.decode?.();
    }));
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
  return {resize,draw,point,hit,firstFrame};
}
