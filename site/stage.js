import * as T from './lib/three.module.min.js';
import {V,lensAt,mirrorEye,carriageAt,roomScale,getFrames,focusCamera,project,inPortrait,tangent,smooth,fade,localPoint,orbitView,focusAt,undersideLens} from './optics.js';
import {makeLock} from './joinery.js';
import {makeInscription} from './metal.js';
import {makeEndGrain,sourceBox} from './end-grain.js';
import {makeRig} from './rig.js';
import {sunSlope} from './skylight.js';
import {makeSilk} from './filaments.js';
import {makeWeave,windRate} from './weave.js';
import {makeAtrium} from './atrium.js';
import {floorLevel} from './architecture.js';
import {vertexShader,fragmentShader,edgeShader} from './optical-pass.js';
import {PANORAMA,FIRST_KEY,screens,shots,works} from './content.js';
import {compositions} from './slots.js';

const sampler=new T.TextureLoader();
async function load(name,onReady){
  const tex=await sampler.loadAsync('/art/'+name+'.webp');
  if(name==='bronze'||name==='jade'){
    tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping;
  }else if(name==='bounce'){
    // UV charts have independent gutters. The shader reads level zero
    // only. Avoid allocating another 12 MiB for the unused mip chain.
    tex.generateMipmaps=false;
    tex.minFilter=T.LinearFilter;
  }
  onReady?.();
  return tex;
}
const uniform = value=>({value});
const titles=[[.185,.615],...shots.map(s=>compositions[s.layout].light)];
// Allow a loading indicator paint even on browsers without parallel GL
// compilation. A hidden document must not depend on a running rAF clock.
const breathe=()=>new Promise(resolve=>document.hidden?setTimeout(resolve,0):requestAnimationFrame(resolve));

// The frosted reflection is coarser than a socket or a cap. Draw the
// silhouettes of the blanks and their sleeves in one instanced batch.
function reflectionProxy(beams){
  const mat=new T.ShaderMaterial({
    vertexShader:`
      varying vec3 colour;
      void main(){
        float sky=normalize(mat3(instanceMatrix)*normal).y;
        colour=instanceColor*(.89+.48*sky);
        gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 colour;
      void main(){gl_FragColor=vec4(colour,1.);}`
  });
  const sleeves=beams.filter(b=>b.hull);
  const proxy=new T.InstancedMesh(new T.BoxGeometry(),mat,beams.length+sleeves.length);
  const matrix=new T.Matrix4(),size=V();
  const oak=new T.Color(.159,.113,.084),jade=new T.Color(.188,.231,.101);
  for(const b of beams)proxy.setColorAt(b.id,b.jade?jade:oak);
  sleeves.forEach((b,i)=>proxy.setColorAt(beams.length+i,b.jade?jade:oak));
  proxy.place=()=>{
    for(const b of beams){
      matrix.copy(b.part.matrixWorld).scale(size.set(b.long,.938,.938));
      proxy.setMatrixAt(b.id,matrix);
    }
    proxy.count=beams.length;
    for(const b of sleeves)if(b.hull.visible){
      matrix.makeTranslation(b.socket+3.3,0,0).scale(size.set(6.66,.96,.96));
      proxy.setMatrixAt(proxy.count++,matrix.premultiply(b.hull.matrixWorld));
    }
    proxy.instanceMatrix.needsUpdate=true;
  };
  proxy.frustumCulled=false;
  return proxy;
}

export async function makeStage(canvas,gl,onReady,startWeave) {
  const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:false,antialias:false,powerPreference:'high-performance'});
  renderer.setClearColor(0x000000,0);
  renderer.autoClear=true;
  const camera=new T.PerspectiveCamera(38,1,.052,1100);
  const reflectedEye=new T.PerspectiveCamera();
  const world=new T.Scene(),screen=new T.Scene(),fibres=new T.Scene();
  const flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const light=new T.OrthographicCamera(-9,9,9,-9,.1,47);
  const occluders=new T.WebGLRenderTarget(1024,1024,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,
    depthTexture:new T.DepthTexture(1024,1024,T.UnsignedIntType)
  });
  const depthPass=new T.MeshDepthMaterial({side:T.DoubleSide});
  const target=new T.WebGLRenderTarget(1,1,{generateMipmaps:true,samples:4,
    minFilter:T.LinearMipmapLinearFilter,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
  const u={
    uTime:uniform(0),uStep:uniform(0),uNight:uniform(0),uBurst:uniform(0),uFocus:uniform(0),
    uEndGrain:uniform(null),uSource:uniform(0),uRead:uniform(0),
    uWind:uniform(0),uFill:uniform(1),uInk:uniform(new T.Vector4(.048,.034,.029,0)),
    uFlightStart:uniform(PANORAMA-1),uHover:uniform(0),uGlow:uniform(0),uBranch:uniform(0),uMobile:uniform(0),
    uBronze:uniform(null),uJade:uniform(null),uInscription:uniform(null),uShadow:uniform(occluders.depthTexture),
    uShade:uniform(occluders.texture),uPenumbra:uniform(0),uShadowSpan:uniform(new T.Vector2()),
    uBounce:uniform(null),uRoom:uniform(1),uOrigin:uniform(V()),uKeyDir:uniform(V()),
    uThreadStart:uniform(V()),uThreadEnd:uniform(V()),uThreadPower:uniform(0),
    uImage:uniform(target.texture),uDepth:uniform(target.depthTexture),
    uFloorImage:uniform(null),uReflection:uniform(0),
    uPixels:uniform(new T.Vector2()),uGate:uniform(new T.Vector2(1,1)),uSpark:uniform(new T.Vector2(.53,.45)),
    uLight:uniform(new T.Matrix4()),uView:uniform(new T.Matrix3()),uEye:uniform(V()),uCaption:uniform(new T.Vector4()),
    uFocal:uniform(1),uAspect:uniform(1),uPlane:uniform(1),uAperture:uniform(1)
  };
  const glInfo=gl.getExtension('WEBGL_debug_renderer_info');
  const slow=!!glInfo && /swiftshader|llvmpipe|basic render/i.test(gl.getParameter(glInfo.UNMASKED_RENDERER_WEBGL));
  const small=slow||matchMedia('(pointer:coarse)').matches;
  const floorImage=small?null:new T.WebGLRenderTarget(1,1,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter
  });
  if(small)target.samples=slow?0:2;
  // Retain highlight energy through the optics pass. Devices without
  // float multisampling keep their native antialiased 8-bit path.
  if(!small&&gl.getExtension('EXT_color_buffer_float')){
    const samples=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.RGBA16F,gl.SAMPLES);
    if(samples?.includes(4))target.texture.type=T.HalfFloatType;
  }
  if(!small)occluders.setSize(2048,2048);
  if(slow){
    occluders.setSize(512,512);
    renderer.setOpaqueSort((a,b)=>a.groupOrder-b.groupOrder||a.renderOrder-b.renderOrder||a.z-b.z||a.id-b.id);
  }
  const post=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms:u,vertexShader,fragmentShader,depthWrite:false,depthTest:false
  }));
  post.frustumCulled=false;screen.add(post);
  // A bright sky and the near edge of a cable can share a colour sample
  // but have just one resolved depth. Filter after scattering and rolloff.
  const plate=new T.WebGLRenderTarget(1,1,{depthBuffer:false});
  const finish=new T.Scene();
  const edge=new T.Mesh(post.geometry,new T.ShaderMaterial({
    uniforms:{uPlate:uniform(plate.texture),uPixels:u.uPixels},
    vertexShader,fragmentShader:edgeShader,depthWrite:false,depthTest:false
  }));
  edge.frustumCulled=false;finish.add(edge);
  const opening=makeWeave(u,null,small);
  world.add(opening);
  if(slow){
    post.material.defines.SOFTWARE=1;
    opening.traverse(o=>{o.material.defines.SOFTWARE=1;});
  }
  const ink=new T.Color().setRGB(u.uInk.value.x,u.uInk.value.y,u.uInk.value.z);
  const caster=new T.Raycaster();
  let frames,detailFrames,frame,aspect=0,width=0,height=0,shadowStamp='',movingOnCPU=false;
  // Keep the display's pixel grid through QHD without allocating a full
  // 4K multisampled half-float target on every high-density screen.
  const maxEdge=Math.min(renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  let pixelBudget=small?(slow?432000:1740000):4194304;
  function expose(eye,prime=false){
    // The colour buffer is premultiplied. Opaque ink here must match the
    // unlit hall when it first comes into the camera's layer mask.
    if(eye.layers.isEnabled(2))renderer.setClearColor(ink,1);
    else renderer.setClearColor(0,0);
    renderer.setRenderTarget(target);renderer.render(world,eye);
    renderer.setRenderTarget(plate);
    renderer.render(screen,flat);
    if(eye===camera&&silk.fine.visible){
      renderer.autoClear=false;
      renderer.render(fibres,eye);
      renderer.autoClear=true;
    }
    renderer.setRenderTarget(null);
    if(!prime)renderer.render(finish,flat);
  }
  // Draw the actual opening cloth before the room textures and probes are
  // ready. The same vertices, lens, clock and canvas stay alive afterwards.
  const loadingEye=new T.PerspectiveCamera(42,1,.052,1100);
  loadingEye.layers.set(2);
  function wind(seconds,fill=1){
    u.uWind.value=seconds*windRate;
    u.uFill.value=fill;
  }
  function showWeave(seconds,fill){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    sizeTarget(w,h,1);
    loadingEye.aspect=w/h;loadingEye.updateProjectionMatrix();
    u.uFocal.value=tangent(42);u.uAspect.value=w/h;
    u.uGate.value.set(1,1);u.uMobile.value=inPortrait(w/h);
    u.uNight.value=1;u.uStep.value=0;u.uAperture.value=0;
    u.uBurst.value=u.uFocus.value=u.uCaption.value.z=0;
    wind(seconds,fill);
    opening.visible=true;
    expose(loadingEye);
  }
  const surfaces=Promise.all([
    ...['bronze','jade','bounce'].map(name=>load(name,onReady)),
    makeInscription(screens[1].inscription),makeEndGrain(works.find(w=>w.slug==='mcmer'),small)
  ]);
  startWeave?.(showWeave,slow);
  [u.uBronze.value,u.uJade.value,u.uBounce.value,u.uInscription.value,u.uEndGrain.value]=await surfaces;
  const detail=slow?1:Math.min(renderer.capabilities.getMaxAnisotropy()||1,small?4:8);
  u.uBronze.value.anisotropy=u.uJade.value.anisotropy=detail;
  await breathe();
  const hall=makeAtrium(u,small,slow);onReady?.();
  await breathe();
  const lock=makeLock(u),silk=makeSilk(u,lock,small,opening);onReady?.();
  const rig=makeRig(u,lock);
  fibres.add(silk.fine);
  world.add(lock.group,silk.group,rig,hall.group);
  const mirrorLock=floorImage&&reflectionProxy(lock.beams);
  if(mirrorLock){
    reflectedEye.layers.set(1);
    hall.shell.layers.enable(1);
    mirrorLock.layers.set(1);
    silk.reflection.layers.set(1);
    world.add(mirrorLock,silk.reflection);
  }
  if(slow){
    world.traverse(o=>{if(o.material?.isShaderMaterial)o.material.defines.SOFTWARE=1;});
    lock.group.traverse(o=>{if(o.isGroup)o.renderOrder=-1;});
  }else if(small){
    lock.group.traverse(o=>{if(o.material?.isShaderMaterial)o.material.defines.COMPACT=1;});
  }
  function sizeTarget(w,h,scale){
    const dpi=Math.min(devicePixelRatio||1,2.25,Math.sqrt(pixelBudget/(w*h)),
      maxEdge/Math.max(w,h))*scale;
    const rw=Math.max(1,Math.round(w*dpi)),rh=Math.max(1,Math.round(h*dpi));
    if(width!==rw||height!==rh){
      width=rw;height=rh;
      renderer.setSize(rw,rh,false);
      target.setSize(rw,rh);
      plate.setSize(rw,rh);
      floorImage?.setSize(Math.max(1,Math.ceil(rw/4)),Math.max(1,Math.ceil(rh/4)));
      u.uPixels.value.set(rw,rh);
    }
  }
  // Still export can capture more of the same hall outside the display
  // gate. The interactive viewport uses the whole sensor at all times.
  function resize(w=canvas.clientWidth,h=canvas.clientHeight,scale=1,gate={width:w,height:h}) {
    if(!w||!h)return;
    sizeTarget(w,h,scale);
    camera.aspect=w/h;camera.zoom=gate.height/h;
    u.uAspect.value=camera.aspect;
    u.uGate.value.set(w/gate.width,h/gate.height);
    if(aspect!==gate.width/gate.height){
      aspect=gate.width/gate.height;
      frames=getFrames(aspect,lock.groove);
      detailFrames=getFrames(aspect,lock.groove,true);
      lock.layout(frames);silk.layout(frames);
      u.uMobile.value=inPortrait(aspect);
      u.uRoom.value=roomScale(aspect);
      hall.group.scale.setScalar(u.uRoom.value);
    }
  }
  const stableKey=V(...sunSlope).normalize();
  function setEye(eye,origin){
    u.uView.value.setFromMatrix4(eye.matrixWorld);
    u.uEye.value.copy(eye.position).add(origin).divideScalar(u.uRoom.value);
    u.uKeyDir.value.copy(stableKey).transformDirection(eye.matrixWorldInverse);
  }
  // Unbind the floor sampler before drawing into its own render target.
  function reflectFloor(t,focus,origin){
    u.uFloorImage.value=null;
    const amount=smooth(3.17,3.68,t)*(1.-smooth(.13,.95,focus));
    u.uReflection.value=0;
    if(!floorImage||!amount)return;
    mirrorEye(camera,reflectedEye,floorLevel*u.uRoom.value-origin.y);
    setEye(reflectedEye,origin);
    u.uReflection.value=-1;
    mirrorLock.place();
    u.uPixels.value.set(floorImage.width,floorImage.height);
    renderer.setRenderTarget(floorImage);
    renderer.render(world,reflectedEye);
    u.uPixels.value.set(width,height);
    u.uReflection.value=amount;
    u.uFloorImage.value=floorImage.texture;
  }
  const focalSubject=V();
  // Follow the extracted timber in camera space. At the wide stop the
  // focal plane sits just behind the front ranks of the lock.
  function rackFocus(t,focus,orbit){
    focalSubject.set(0,0,0);
    const pullback=smooth(1.15,1.82,t);
    let wide=1;
    for(let i=0;i<PANORAMA-FIRST_KEY;i++){
      const at=i+FIRST_KEY,piece=lock.keys[i];
      const w=orbit?.focus[i]??focusAt(t,at);
      if(!w)continue;
      wide-=w;
      focalSubject.addScaledVector(localPoint(piece.pose,piece.long*(.146+.16*piece.inspect)),w);
    }
    const distance=project(frame,focalSubject).d;
    const opening=1.-smooth(2.,2.81,t);
    const last=smooth(PANORAMA-.94,PANORAMA-.17,t);
    const near=distance-(1.32*wide+.56)*opening;
    u.uPlane.value=Math.max(1,T.MathUtils.lerp(near,9.22*roomScale(aspect),last));
    const aperture=T.MathUtils.lerp(.0059,.00249,opening);
    u.uAperture.value=pullback*T.MathUtils.lerp(aperture,.00123,last)*(1-focus);
  }
  let lettered;
  function draw({step:t,seconds=0,focus=0,id=0,hover=-1,drag=0,mouseX=0,mouseY=0,source=false,
    caption=0,page=Math.round(t),path,expanded=false,inspect=0,read=0,hoverResponse=1,moving=false},prime=false){
    if(!frames)return;
    if(slow&&!prime&&moving!==movingOnCPU){
      movingOnCPU=moving;
      pixelBudget=moving?176000:432000;
      resize();
    }
    const b=lock.beams[id]||lock.beams[0];
    const orbit=path&&orbitView(frames,path);
    wind(seconds);
    camera.layers.set(t<=.25?2:0);
    u.uInk.value.w=1-smooth(.25,.93,t);
    u.uTime.value=seconds;u.uStep.value=t;
    u.uNight.value=1-smooth(1.02,1.87,t);
    u.uFocus.value=focus*(1-smooth(0,.51,read));u.uBranch.value=b.kind;
    const f=t-PANORAMA+1;
    u.uBurst.value=fade(.21,.37,.48,.72,f);
    u.uGlow.value=fade(2.42,2.98,PANORAMA-1,PANORAMA-.68,t);
    const title=titles[page-2];
    if(title)u.uCaption.value.set(title[0],title[1],caption*(1-smooth(0,.146,read)),+expanded);
    else u.uCaption.value.z=0;
    lock.pose(t,id,focus,hover,seconds,drag,hoverResponse,orbit,inspect);
    frame=lensAt(frames,detailFrames,t,path,inspect,orbit);
    // Translate the eye, not the projection or the hit areas. The physical
    // displacement is largest when the individual pieces fill the well.
    if(mouseX||mouseY){
      const a=smooth(1.64,2,t), glide=smooth(.12,1,f);
      const x=-mouseX*a*(.24+Math.min(1.32,.88*aspect)*glide);
      const y=mouseY*a*(.14+.63*glide);
      const shift=V(x,y,0).applyQuaternion(frame.q);
      frame={...frame,p:frame.p.clone().add(shift)};
    }
    if(focus>0)frame=focusCamera(frame,b.pose,b.long,b.kind,focus);
    const subject=focus?b:lock.keys[page-FIRST_KEY];
    if(lettered)lettered.mat.vars.uLettered.value=0;
    lettered=read?subject:null;
    u.uRead.value=read;u.uSource.value=+source;
    if(lettered){
      lettered.mat.vars.uLettered.value=1;
      frame=undersideLens(frame,lettered,read,mouseX,mouseY);
    }
    const origin=orbit?.origin??carriageAt(t,aspect);
    u.uOrigin.value.copy(origin);
    hall.group.position.copy(origin).negate();
    rig.follow(t);
    silk.pose(t,focus,id,orbit,read);
    camera.position.copy(frame.p);camera.quaternion.copy(frame.q);
    camera.fov=frame.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
    u.uFocal.value=tangent(frame.fov)/camera.zoom;
    rackFocus(t,focus,orbit);
    if(read){
      const root=localPoint(subject.pose,-subject.long*.5);
      u.uPlane.value=T.MathUtils.lerp(u.uPlane.value,project(frame,root).d,focus?1:smooth(0,.54,read));
      u.uAperture.value=T.MathUtils.lerp(u.uAperture.value,.018,smooth(0,.92,read));
    }
    if(u.uBurst.value){
      const c=project(frame,V());u.uSpark.value.set(c.x,c.y);
    }
    // The alpha channel records coverage by timber. Its mip chain gives a
    // wide, stable penumbra on the floor below. The full-resolution depth
    // serves the narrow contact shadows and the light shafts above it.
    const stamp=t.toFixed(4)+'/'+aspect+(f>=1?'':'/'+drag.toFixed(3)+'/'+Math.round(seconds*24)+'/'+inspect.toFixed(4));
    if(t>=1.12&&(orbit||shadowStamp!==stamp)){
      shadowStamp=stamp;
      const spread=smooth(.03,.77,f);
      const extent=T.MathUtils.lerp(9,32*u.uRoom.value,spread);
      u.uPenumbra.value=Math.max(1,Math.log2(occluders.width*.49*u.uRoom.value/extent));
      light.left=light.bottom=-extent;light.right=light.top=extent;
      light.far=47+extent*2;
      u.uShadowSpan.value.set(2*extent,light.far-light.near);
      light.updateProjectionMatrix();
      light.position.copy(stableKey).multiplyScalar(23+extent);
      light.lookAt(0,0,0);light.updateMatrixWorld(true);
      u.uLight.value.multiplyMatrices(light.projectionMatrix,light.matrixWorldInverse);
      world.overrideMaterial=depthPass;
      silk.group.visible=false;hall.group.visible=false;
      renderer.setRenderTarget(occluders);renderer.render(world,light);
      world.overrideMaterial=null;
      silk.group.visible=true;hall.group.visible=true;
    }
    reflectFloor(t,Math.max(read,focus),origin);
    setEye(camera,origin);
    expose(camera,prime);
  }
  function hit(x,y,extra=0){
    caster.setFromCamera({x:x*2-1,y:1-y*2},camera);
    const hit=lock.pick(caster);
    if(hit>=0||!extra)return hit;
    let closest=-1,distance=extra;
    const w=canvas.clientWidth,h=canvas.clientHeight;
    for(const b of lock.beams)if(b.part.visible){
      const a=project(frame,localPoint(b.pose,b.long*.5));
      const c=project(frame,localPoint(b.pose,-b.long*.5));
      const vx=(c.x-a.x)*w,vy=(c.y-a.y)*h;
      const m=T.MathUtils.clamp(((x-a.x)*w*vx+(y-a.y)*h*vy)/(vx*vx+vy*vy),0,1);
      const d=Math.hypot((x-a.x)*w-m*vx,(y-a.y)*h-m*vy);
      if(d<distance){closest=b.id;distance=d;}
    }
    return closest;
  }
  function point(id,part=0){
    const b=lock.beams[id];
    return project(frame,localPoint(b.pose,part*b.long*.5));
  }
  function position(){
    return {eye:u.uEye.value.toArray(),direction:frame.q.toArray(),pulls:lock.keys.map(b=>b.pull),
      beams:lock.beams.map(b=>[...b.pose.p.toArray(),...b.pose.q.toArray()])};
  }
  // Warm every material while loading, including the two initially
  // retracted bundles and the suspended rig. Keep the correct GL
  // colour space for each pass, and never display a second camera on load.
  await breathe();
  const tiny=Math.min(1,72/Math.max(canvas.clientHeight,1));
  resize(canvas.clientWidth,canvas.clientHeight,startWeave?1:tiny);
  const shadowScene=new T.Scene().add(new T.Mesh(lock.macro.model.geometry,depthPass));
  renderer.setRenderTarget(target);
  const sceneReady=renderer.compileAsync(world,camera);
  renderer.setRenderTarget(occluders);
  const shadowReady=renderer.compileAsync(shadowScene,light);
  renderer.setRenderTarget(plate);
  const screenReady=renderer.compileAsync(screen,flat);
  const fibresReady=renderer.compileAsync(fibres,camera);
  renderer.setRenderTarget(null);
  await Promise.all([sceneReady,shadowReady,screenReady,fibresReady,renderer.compileAsync(finish,flat)]);
  onReady?.();await breathe();
  hall.reflect(renderer);
  // On some drivers an actual draw is needed to finish the pipeline.
  // Prepare the geometry and depth passes at thumbnail resolution.
  // Prime offscreen only. Changing the visible drawing buffer here would
  // erase the last two banks of silk while the GPU finishes compiling.
  if(startWeave){
    const pw=Math.max(1,Math.round(width*tiny)),ph=Math.max(1,Math.round(height*tiny));
    target.setSize(pw,ph);plate.setSize(pw,ph);u.uPixels.value.set(pw,ph);
  }
  for(const step of (slow?[2]:[0,2,Math.min(5,PANORAMA-1),PANORAMA-.55])){
    draw({step},true);
  }
  if(startWeave){
    target.setSize(width,height);plate.setSize(width,height);u.uPixels.value.set(width,height);
  }
  onReady?.();await breathe();
  resize();
  const sourceBounds=()=>lettered&&sourceBox(frame,lettered);
  return {draw,hit,resize,point,position,slow,sourceBounds,kinds:lock.beams.map(b=>b.kind)};
}
