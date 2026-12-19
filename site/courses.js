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
// Airborne control volumes in the hall, relative to the centre of the
// well. Each row gives the centre and the freedom to drift in x, y, z.
// Smaller ranges protect the occupied and spare keyways. The open ends
// can wander much further, especially out over the gallery.
const air=[
  [[-10.69,-1.33,9.26, 1.49,2.62,2.44],[-9.24,-1.79,7.34, 1.43,1.98,2.19],
   [-7.81,-2.42,5.78, 2.31,2.02,1.43],[-6.31,-3.56,5.1, 1.63,1.29,1.61],
   [-3.85,-3.98,5.04, 1.48,1.15,1.6],[-.71,-4.28,6.4, 2.1,.98,1.85],
   [3.14,-4.38,7.83, .74,.68,1.69],[6.13,-1.87,6.26, .87,1.27,1.63],
   [6.43,1.28,3.78, 1.63,2.11,1.31],[6.84,2.24,.48, 1.55,2.32,2.12],
   [6.35,3.24,-2.84, 1.86,1.95,1.68],[4.38,2.87,-5.64, 2.07,1.85,1.64],
   [1.12,1.63,-6.82, 2.11,2.29,1.56],[-2.48,.43,-6.87, 1.67,2.19,1.73],
   [-5.84,1.02,-7.26, 2.64,2.61,2.21]],
  [[11.18,2.95,1.3, 2.36,2.95,2.46],[8.92,-.58,-1.86, 2,2.34,2.2],
   [6.73,-2.66,-4.18, 1.96,2.48,2],[3.51,-3.06,-5.55, 2.36,2.55,1.66],
   [.35,-1.93,-6.68, 2.15,2.13,1.51],[-3.18,.61,-6.21, 1.92,2.26,1.65],
   [-5.61,3.41,-4.18, 2.13,1.42,1.16],[-6.83,3.97,-1.13, 2.06,.95,1.62],
   [-6.08,4.41,2.14, 1.88,1.42,1.53],[-3.68,4.85,4.11, 1.9,1.04,1.78],
   [-.45,4.9,4.87, 1.63,.87,1.63],[2.54,5.12,6.95, 1.81,.94,2.26],
   [4.84,5.21,10.22, 2.38,1.62,2.65]]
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
// Two travelling currents shear the volume at different speeds. Only
// the small control set is advected. A second cubic spline through it
// keeps the fibres tangent to the breeze even at their tightest turns.
function current(k,n){
  const controls=air[k].map(()=>V());
  return (seconds,points,freedom)=>{
    for(let i=0;i<controls.length;i++){
      const [x,y,z,dx,dy,dz]=air[k][i];
      const u=.373*i-seconds*(k?.188:.213)+k*761;
      const v=.624*i+seconds*(k?.132:.143)+k*431;
      controls[i].set(
        x+freedom*dx*(.72*wind(u+71)+.28*wind(v+17)),
        y+freedom*dy*(.75*wind(u+143)+.25*wind(v+255)),
        z+freedom*dz*(.69*wind(u+301)+.31*wind(v+98)));
    }
    for(let i=0;i<=n;i++){
      const s=i/n*(controls.length-3),j=Math.min(Math.floor(s),controls.length-4);
      const a=s-j,b=1-a;
      const p=points[i].copy(controls[j]).multiplyScalar(b*b*b/6)
        .addScaledVector(controls[j+1],2/3-a*a*(2-a)/2)
        .addScaledVector(controls[j+2],2/3-b*b*(2-b)/2)
        .addScaledVector(controls[j+3],a*a*a/6);
      const d=p.length();
      p.multiplyScalar(softMax(d,6.46,1.07)/d);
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

// Three RGBA rows per pair of braids: centre and spread, tangent and
// clearance, lateral direction and fraction still airborne.
export function makeCourses(n){
  const land=floor.map(points=>samples(points,n));
  const drift=air.map((_,k)=>current(k,n));
  const count=2*(n+1),data=new Float32Array(4*count*3);
  const guide=new DataTexture(data,count,3,RGBAFormat,FloatType);
  const centre=Array.from({length:count},()=>V());
  const floating=Array.from({length:n+1},()=>V());
  const tangent=V(),lateral=V(),ground=V(),lastOrigin=V();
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
    for(let k=0;k<2;k++){
      const offset=k*(n+1);
      drift[k](seconds,floating,freedom);
      for(let i=0;i<=n;i++){
        const t=i/n,index=offset+i;
        // The high end lifts over the last open drawer before descending.
        const delay=k*.124*smooth(.7,1,t)*(1-smooth(.18,.44,flight));
        const sink=flight<=0?0:smooth(.049+.144*(1-t)+delay,.791+.156*(1-t),flight);
        const spread=.48+.167*wind(5.53*t+.127*seconds+529+431*k)+.094*wind(3.27*t-.192*seconds+236+761*k);
        const p=centre[index].copy(floating[i]);
        if(sink)p.lerp(ground.copy(land[k][i]).multiplyScalar(scale).sub(origin),sink);
        if(swell){
          // Let the separating pieces through, then settle each end into
          // its original floor groove with a small delay along the silk.
          const d=Math.max(.00001,p.length());
          p.multiplyScalar(softMax(radius,d,1.45*swell)/d);
        }
        data[4*index+3]=lerp(lerp(.416,spread,freedom),scale,sink);
        data[4*(index+count)+3]=lerp(clearance(floating[i],tangent),2.17,sink);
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
