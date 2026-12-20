import {CatmullRomCurve3,DataTexture,FloatType,RGBAFormat,MathUtils} from './lib/three.module.min.js';
import {V,smooth,socketPose} from './optics.js';
import {available} from './slots.js';

const {lerp}=MathUtils;
// In the final overhead view the silk enters the narrow grooves between
// the brass rails. These points are in hall metres, independent of the lock.
const floor=[
  [[-16,-.2,22],[-14,1.03,17],[-7,2.8,12.3],[-1,2.44,9.6],
    [5.4,3.1,8.06],[8.5,4.03,3.37],[7.11,2.54,-1.65],[5.39,.71,-4.25],[5.36,-.04,-4.96]],
  [[12,-.2,-25],[12,1,-21],[7,2.22,-16.5],[-1.94,3.26,-12.43],
    [-8.07,3.1,-8.73],[-9.16,3.9,-3.51],[-7.25,2.18,.14],[-5.39,.6,3.11],[-5.36,-.04,3.94]]
];
// Only the short passage through the opening lock needs a surveyed
// route. While the sculpture is suspended the two currents are free.
const release=[
  [[-10.69,-1.33,9.26],[-9.24,-1.79,7.34],[-7.81,-2.42,5.78],
    [-6.31,-3.56,5.1],[-3.85,-3.98,5.04],[-0.71,-4.28,6.4],
    [3.14,-4.38,7.83],[6.13,-1.87,6.26],[6.43,1.28,3.78],
    [6.84,2.24,0.48],[6.35,3.24,-2.84],[4.38,2.87,-5.64],
    [1.12,1.63,-6.82],[-2.48,0.43,-6.87],[-5.84,1.02,-7.26]],
  [[11.18,2.95,1.3],[8.92,-0.58,-1.86],[6.73,-2.66,-4.18],
    [3.51,-3.06,-5.55],[0.35,-1.93,-6.68],[-3.18,0.61,-6.21],
    [-5.61,3.41,-4.18],[-6.83,3.97,-1.13],[-6.08,4.41,2.14],
    [-3.68,4.85,4.11],[-0.45,4.9,4.87],[2.54,5.12,6.95],
    [4.84,5.21,10.22]]
];
function samples(points,n){
  const path=new CatmullRomCurve3(points.map(a=>V(...a)));
  return path.getSpacedPoints(n);
}

// A continuous cubic B-spline through an open-ended sequence of gusts.
// Time is absolute so replaying a frame or reversing a move needs no
// particle history and the field never restarts on a project change.
function value(i){
  let x=Math.imul(i^(i>>>16),0x21f0aaad);
  x=Math.imul(x^(x>>>15),0x735a2d97);
  return (x^(x>>>15))/2147483648;
}
function wind(x){
  const i=Math.floor(x),a=x-i,b=1-a;
  return (value(i-1)*b*b*b+value(i)*(4+3*a*a*(a-2))+
    value(i+1)*(4+3*b*b*(b-2))+value(i+2)*a*a*a)/6;
}
function softMax(a,b,r){
  const d=Math.max(0,r-Math.abs(a-b));
  return Math.max(a,b)+d*d/(4*r);
}
// The azimuth, span, height and radius of each open ribbon drift on
// different time scales. Long swells carry shorter ones in both directions.
// No knot is pinned to a place in the hall or to the moving sculpture.
function current(k,n){
  const path=release[k].map(a=>V(...a));
  const gate=Array.from({length:n+1},(_,i)=>{
    const s=i/n*(path.length-3),j=Math.min(Math.floor(s),path.length-4);
    const a=s-j,b=1-a;
    const p=path[j].clone().multiplyScalar(b*b*b/6)
      .addScaledVector(path[j+1],2/3-a*a*(2-a)/2)
      .addScaledVector(path[j+2],2/3-b*b*(2-b)/2)
      .addScaledVector(path[j+3],a*a*a/6);
    const d=p.length();
    return p.multiplyScalar(softMax(d,6.46,1.07)/d);
  });
  return (seconds,points,freedom,split)=>{
    const clock=seconds*(k?.115:.127)+k*941;
    const start=(k?.08:2.64)+(k?.63:.51)*wind(.65*clock+61);
    const end=(k?-5.19:-2.09)+(k?.67:.41)*wind(.71*clock+117);
    const tilt=1.43*wind(clock*.72+508);
    const bow=1.6*wind(clock*.73+172);
    const splitStrength=split?1.04+.71*wind(clock*.94+584):0;
    const extension=3.38+2.14*wind(clock+215);
    for(let i=0;i<=n;i++){
      const p=points[i],t=i/n;
      if(!freedom){p.copy(gate[i]);continue;}
      // A smaller veil samples a different part of each passing gust.
      // When the shear crosses zero the two braids meet, then trade sides.
      const shear=splitStrength&&splitStrength*wind(3.26*t+.86*clock+7);
      const u=t*4.18-clock+shear,v=t*7.64+clock*.86-.74*shear;
      const a=lerp(start,end,t)+.154*wind(u+81)+.078*wind(v+322);
      const air=2.91*wind(u+186)+2.04*wind(v+52)+.81*shear;
      const reach=(k?t:1-t)**5;
      const r=7.06+air+1.34*Math.cos(2.28*a+bow)+reach*extension;
      const rise=(k?3.86:-3.55)*Math.sin(a+(k?-.94:-.43)+tilt*.42);
      const wave=wind(1.16*u+121);
      let y=rise+4.82*wave+2.31*wind(v+76)+tilt-.85*shear;
      // Pass under the front row, then over the right-hand slide. The
      // other bank rides over the left row. The back of the well is open.
      const front=k?0:smooth(.15,.61,a)*(1-smooth(1.02,1.58,a));
      const radius=softMax(5.34+1.6*front,r,1.64);
      const x=radius*Math.cos(a),z=radius*Math.sin(a);
      const right=softMax(y,-.91,2.1);
      if(k){
        y=lerp(y,right,smooth(-.61,.052,a));
        const crest=3.44+.69*wave+smooth(-5.45,-2.97,x);
        y=lerp(y,softMax(y,crest,2.21),1-smooth(-2.58,-1.62,a));
      }else{
        y=lerp(y,right,smooth(-.49,.046,a));
        const trough=3.44-.61*wave+1.03*(1-smooth(3.69,6.4,z));
        y=lerp(y,-softMax(-y,trough,2.09),smooth(.58,1.01,a));
      }
      y=softMax(-5.96,-softMax(-5.96,-y,1.58),1.58);
      p.set(x,y,z);
      const d=p.length();
      p.multiplyScalar(softMax(d,6.46,1.38)/d);
      if(freedom<1)p.lerp(gate[i],1-freedom);
    }
  };
}

// Set the maximum spread from the swept axes of all usable sockets,
// including unassigned ones. The selected drawer cannot drag the silk.
const slides=available.map(({tag})=>{
  const {p,q}=socketPose(tag);
  return {p,axis:V(-1).applyQuaternion(q)};
});
function clearance(point,delta){
  let nearest=9;
  for(const slide of slides){
    delta.subVectors(point,slide.p);
    const along=delta.dot(slide.axis);
    if(along>0)nearest=Math.min(nearest,delta.lengthSq()-along*along);
  }
  // Half the diagonal of a .938 square shaft, plus the turn of the lip.
  return Math.max(.12,Math.sqrt(Math.max(0,nearest))-.83);
}

// Three RGBA rows for every guide. Columns hold the two main courses,
// followed by the two thinner veils when requested.
export function makeCourses(n,split=false,beams=[]){
  const land=floor.map(points=>samples(points,n));
  const drift=release.map((_,k)=>current(k,n));
  const banks=split?4:2;
  const count=banks*(n+1),data=new Float32Array(4*count*3);
  const guide=new DataTexture(data,count,3,RGBAFormat,FloatType);
  const centre=Array.from({length:count},()=>V());
  const floating=Array.from({length:n+1},()=>V());
  const tangent=V(),lateral=V(),ground=V(),lastOrigin=V();
  // During the release the occupied volume of each turning shaft fits
  // inside a capsule. Measure its clearance once per guide knot, not
  // once per strand. Outside the flight only the fixed slide axes matter.
  const shafts=beams.map(b=>({pose:b.pose,axis:V(),half:b.long*.5}));
  const delta=V();
  function roomForSilk(point,limit){
    // Circumscribed radius of a .938 square, with room for the bronze
    // ends, the ribbon width and the chord between neighbouring knots.
    const margin=.84;
    const radius=limit+margin;
    let nearest=radius*radius;
    for(const {pose,axis,half} of shafts){
      delta.subVectors(point,pose.p);
      const d2=delta.lengthSq();
      if(d2>(half+radius)**2)continue;
      const axial=Math.abs(delta.dot(axis)),end=Math.max(0,axial-half);
      nearest=Math.min(nearest,d2-axial*axial+end*end);
    }
    return Math.max(.06,Math.sqrt(Math.max(0,nearest))-margin);
  }
  let landedScale=0;
  function across(points,i,out){
    const f=points[Math.min(i+1,n)],b=points[Math.max(i-1,0)];
    return out.set(b.z-f.z,0,f.x-b.x).normalize();
  }
  const floorWidth=land.map(points=>points.map((_,i)=>across(points,i,V())));
  function layout(){landedScale=0;}
  function pose(flight,origin,scale,seconds=0){
    // Once both ends have landed only the fine fibres move on the GPU.
    if(flight>=1&&landedScale===scale&&lastOrigin.equals(origin))return;
    landedScale=flight>=1?scale:0;
    if(landedScale)lastOrigin.copy(origin);
    const swell=smooth(0,.238,flight)*(1-smooth(.52,.89,flight));
    const radius=5.55+11.42*swell;
    const freedom=1-smooth(0,.246,flight);
    const clearing=smooth(0,.065,flight)*(1-smooth(.78,.95,flight));
    if(clearing)for(const shaft of shafts)shaft.axis.set(1,0,0).applyQuaternion(shaft.pose.q);
    for(let bank=0;bank<banks;bank++){
      const offset=bank*(n+1),k=bank%2;
      // Once gathered, both sets of strands share identical geometry.
      if(bank>=2&&!freedom){
        for(let row=0;row<3;row++){
          const source=4*(row*count+k*(n+1));
          data.copyWithin(4*(row*count+offset),source,source+4*(n+1));
        }
        continue;
      }
      drift[k](seconds,floating,freedom,bank>=2);
      for(let i=0;i<=n;i++){
        const t=i/n,index=offset+i;
        // The high end lifts over the last open drawer before descending.
        const delay=k*.124*smooth(.7,1,t)*(1-smooth(.18,.44,flight));
        const sink=flight<=0?0:smooth(.049+.144*(1-t)+delay,.791+.156*(1-t),flight);
        const spread=freedom?softMax(.16,.55+.395*wind(5.53*t+.127*seconds+529+431*bank)+
          .21*wind(3.27*t-.192*seconds+236+761*bank),.19):.416;
        const p=centre[index].copy(floating[i]);
        if(sink)p.lerp(ground.copy(land[k][i]).multiplyScalar(scale).sub(origin),sink);
        if(swell){
          // Let the separating pieces through, then settle each end into
          // its original floor groove with a small delay along the silk.
          const d=Math.max(.00001,p.length());
          p.multiplyScalar(softMax(radius,d,1.45*swell)/d);
        }
        data[4*index+3]=lerp(lerp(.416,spread,freedom),scale,sink);
        // A loose end can widen gradually as it approaches the floor.
        // When frame.w reaches zero the shader no longer needs a limit.
        let space=2.17;
        if(sink<1){
          space=lerp(clearance(floating[i],tangent),space,sink)/Math.max(.05,1-sink);
          if(clearing)space=lerp(space,roomForSilk(p,space),clearing);
        }
        data[4*(index+count)+3]=space;
        data[4*(index+2*count)+3]=1-sink;
      }
      for(let i=0;i<=n;i++){
        const j=offset+i;
        centre[j].toArray(data,4*j);
        tangent.subVectors(centre[i<n?j+1:j],centre[i?j-1:j]);
        tangent.toArray(data,4*(j+count));
        across(floating,i,lateral).lerp(floorWidth[k][i],1-data[4*(j+2*count)+3]);
        lateral.toArray(data,4*(j+2*count));
      }
    }
    guide.needsUpdate=true;
  }
  return {guide,layout,pose};
}
