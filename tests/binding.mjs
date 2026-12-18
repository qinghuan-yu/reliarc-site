// Run inside the browser. Sample the production vertex function in beam
// coordinates, including the non-linear tail and the rim's lighting time.
export async function measureBinding(){
  const {makeWeave}=await import('/weave.js');
  const {wireAt}=await import('/metal.js');
  const gl=document.createElement('canvas').getContext('webgl2');
  const cloth=makeWeave({},null,true);
  const source=cloth.material.vertexShader.split('void main()')[0];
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
    uniform mat4 modelViewMatrix;
    ${source}
    out vec4 trace;
    void main(){
      float s=float(gl_VertexID)/256.,joined;
      float x=threadX(s);
      vec3 p=pointOnThread(s,joined);
      trace=vec4(p.xy,x,bindTime(x)-uStep);
      gl_Position=vec4(0.,0.,0.,1.);
    }`);
  attach(gl.FRAGMENT_SHADER,'out vec4 c;void main(){c=vec4(1.);}');
  gl.transformFeedbackVaryings(program,['trace'],gl.INTERLEAVED_ATTRIBS);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const u=k=>gl.getUniformLocation(program,k);
  gl.uniform2f(u('uGate'),1,1);
  gl.uniform1f(u('uAspect'),1.77);gl.uniform1f(u('uFocal'),.37);
  gl.uniformMatrix4fv(u('modelViewMatrix'),false,[1,0,0,0,0,1,0,0,0,0,1,0,0,0,-3,1]);
  const target=gl.TRANSFORM_FEEDBACK_BUFFER,buffer=gl.createBuffer();
  const data=new Float32Array(257*4);
  gl.bindBufferBase(target,0,buffer);
  gl.bufferData(target,data.byteLength,gl.STREAM_READ);
  gl.enable(gl.RASTERIZER_DISCARD);
  let samples=0,slip=0,tail=0;
  for(let lane=-1;lane<=1;lane++){
    gl.vertexAttrib3f(gl.getAttribLocation(program,'position'),0,1,lane+1);
    gl.vertexAttrib4f(gl.getAttribLocation(program,'fiber'),lane+2,.42,lane===0?.03:.975,0);
    for(let i=54;i<=100;i++){
      gl.uniform1f(u('uStep'),i/100);
      gl.beginTransformFeedback(gl.POINTS);
      gl.drawArrays(gl.POINTS,0,257);
      gl.endTransformFeedback();
      gl.getBufferSubData(target,0,data);
      for(let j=0;j<data.length;j+=4){
        const x=data[j+2];
        if(data[j+3]>.02)continue;
        samples++;if(x<1.03)tail++;
        slip=Math.max(slip,Math.abs(x-data[j]),Math.abs(wireAt(x,lane)-data[j+1]));
      }
    }
  }
  if(gl.getError())throw Error('Failed to measure binding in WebGL');
  gl.deleteBuffer(buffer);gl.deleteProgram(program);
  cloth.traverse(m=>{m.geometry.dispose();m.material.dispose();});
  return {samples,slip,tail};
}
