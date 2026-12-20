// Run inside Chrome. Read the same vertex functions used for painting,
// before the camera expands each centreline into a pixel-wide ribbon.
export async function measureSilk(){
  const {makeWeave}=await import('/weave.js');
  const {makeSilk}=await import('/filaments.js');
  const {wireAt}=await import('/metal.js');
  const {makeLock}=await import('/joinery.js');
  const {V,roomScale,getFrames,orbitView,carriageAt}=await import('/optics.js');
  const {PANORAMA}=await import('/content.js');
  const gl=document.createElement('canvas').getContext('webgl2');
  function probe(source,count){
    const program=gl.createProgram();
    function attach(type,src){
      const shader=gl.createShader(type);
      gl.shaderSource(shader,'#version 300 es\nprecision highp float;\n'+src);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program,shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`
      #define attribute in
      #define varying out
      in vec3 position;
      out vec4 trace;
      ${source}`);
    attach(gl.FRAGMENT_SHADER,'out vec4 c;void main(){c=vec4(1.);}');
    gl.transformFeedbackVaryings(program,['trace'],gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u=k=>gl.getUniformLocation(program,k);
    const attr=k=>gl.getAttribLocation(program,k);
    const target=gl.TRANSFORM_FEEDBACK_BUFFER,buffer=gl.createBuffer();
    const data=new Float32Array(count*4);
    gl.bindBufferBase(target,0,buffer);
    gl.bufferData(target,data.byteLength,gl.STREAM_READ);
    gl.enable(gl.RASTERIZER_DISCARD);
    const buffers=new Map();
    function strands(geometry){
      for(const [name,{array,itemSize}] of Object.entries(geometry.attributes)){
        const loc=attr(name);
        if(loc<0)continue;
        const input=gl.createBuffer();
        buffers.set(loc,input);
        gl.bindBuffer(gl.ARRAY_BUFFER,input);
        gl.bufferData(gl.ARRAY_BUFFER,array,gl.STATIC_DRAW);
        gl.enableVertexAttribArray(loc);
        // The two sides have the same centre. Read only one of each pair.
        gl.vertexAttribPointer(loc,itemSize,gl.FLOAT,false,itemSize*2*array.BYTES_PER_ELEMENT,0);
      }
    }
    function capture(){
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS,0,count);
      gl.endTransformFeedback();
      gl.getBufferSubData(target,0,data);
      if(gl.getError())throw Error('Could not read silk positions from WebGL');
      return data;
    }
    function dispose(){
      for(const [loc,input] of buffers){
        gl.disableVertexAttribArray(loc);
        gl.deleteBuffer(input);
      }
      gl.deleteBuffer(buffer);gl.deleteProgram(program);
    }
    return {u,attr,strands,capture,dispose};
  }

  function binding(){
    const cloth=makeWeave({},null,true);
    const source=cloth.material.vertexShader.split('void main()')[0];
    const {u,attr,capture,dispose}=probe(`
      uniform mat4 modelViewMatrix;
      ${source}
      void main(){
        float s=float(gl_VertexID)/256.,joined;
        float x=threadX(s);
        vec3 p=pointOnThread(s,joined);
        trace=vec4(p.xy,x,bindTime(x)-uStep);
        gl_Position=vec4(0.,0.,0.,1.);
      }`,257);
    gl.uniform2f(u('uGate'),1,1);
    gl.uniform1f(u('uAspect'),1.77);gl.uniform1f(u('uFocal'),.37);
    gl.uniformMatrix4fv(u('modelViewMatrix'),false,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,-3,1]);
    let samples=0,slip=0,tail=0;
    for(let lane=-1;lane<=1;lane++){
      gl.vertexAttrib3f(attr('position'),0,1,lane+1);
      gl.vertexAttrib4f(attr('fiber'),lane+2,.42,lane===0?.03:.975,0);
      for(let i=54;i<=100;i++){
        gl.uniform1f(u('uStep'),i/100);
        const data=capture();
        for(let j=0;j<data.length;j+=4){
          const x=data[j+2];
          if(data[j+3]>.02)continue;
          samples++;if(x<1.03)tail++;
          slip=Math.max(slip,Math.abs(x-data[j]),Math.abs(wireAt(x,lane)-data[j+1]));
        }
      }
    }
    dispose();
    cloth.traverse(m=>{m.geometry.dispose();m.material.dispose();});
    return {samples,slip,tail};
  }

  function release(aspect,small){
    const shared={uOrigin:{value:V()},uRoom:{value:roomScale(aspect)},uTime:{value:0},
      uThreadStart:{value:V()},uThreadEnd:{value:V()},uThreadPower:{value:0}};
    const lock=makeLock(shared),silk=makeSilk(shared,lock,small);
    const frames=getFrames(aspect,lock.groove);
    lock.layout(frames);silk.layout(frames);
    const {material,geometry}=silk.group.children.find(m=>m.material.uniforms.uGuide);
    const {data,width,height}=material.uniforms.uGuide.value.image;
    const source=material.vertexShader.split('vec4 eye=modelViewMatrix')[0];
    const {u,strands,capture,dispose}=probe(`
      #define STREAM
      ${source}
        trace=vec4(centre,t);
        gl_Position=vec4(centre,1.);
      }`,geometry.attributes.thread.count/2);
    strands(geometry);
    const tex=gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D,tex);
    for(const key of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])
      gl.texParameteri(gl.TEXTURE_2D,key,gl.NEAREST);
    gl.uniform1i(u('uGuide'),0);
    const inv=lock.beams.map(b=>b.pose.q.clone()),p=V(),local=V();
    let checks=0,gap=Infinity,nearest,dragged=false,rest;
    // Replay both ways of arriving at the gate. On a wide screen the
    // outer strands previously entered x00 at 57.5% of the release.
    for(const [flight,latch,wind,drag=0] of [
      [-1,0,1],[-1,0,1,1.28],[.1,1,1],[.1125,.5,2],[.5625,0,0],
      [.575,1,2],[.5875,0,2],[.76,1,3],[1,0,0]
    ]){
      const t=flight<0?2:PANORAMA-1+flight;
      const orbit=flight<0?null:orbitView(frames,{release:t,latch});
      const seconds=(wind?wind*9.531:1.6)+flight*4.1;
      shared.uTime.value=seconds;
      shared.uOrigin.value.copy(orbit?.origin??carriageAt(t,aspect));
      lock.pose(t,0,0,-1,seconds,drag,1,orbit);
      silk.pose(t,0,0,orbit,(wind?wind*553.931:1.6)+flight*4.1);
      gl.uniform1f(u('uTime'),seconds);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,width,height,0,gl.RGBA,gl.FLOAT,data);
      const points=capture();
      if(flight<0){
        if(!drag)rest=points.slice();
        else dragged=points.some((v,i)=>v!==rest[i]);
      }
      for(const b of lock.beams)inv[b.id].copy(b.pose.q).invert();
      for(let j=0;j<points.length;j+=4){
        const s=points[j+3];
        if(s<.015||s>.995)continue;
        p.fromArray(points,j);
        if(!Number.isFinite(p.lengthSq()))throw Error('Invalid GPU silk position');
        checks++;
        for(const b of lock.beams){
          if(p.distanceToSquared(b.pose.p)>(b.long*.5+1)**2)continue;
          local.copy(p).sub(b.pose.p).applyQuaternion(inv[b.id]);
          const d=Math.max(Math.abs(local.x)-b.long*.5,Math.abs(local.y)-.469,Math.abs(local.z)-.469);
          if(d<gap){gap=d;nearest={tag:b.tag,flight,s};}
        }
      }
    }
    gl.deleteTexture(tex);dispose();
    return {aspect,checks,dragged,gap,nearest};
  }
  return {bound:binding(),sweeps:[release(16/9,false),release(.46,true)]};
}
