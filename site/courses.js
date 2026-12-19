import {CatmullRomCurve3,DataTexture,FloatType,RGBAFormat,MathUtils} from './lib/three.module.min.js';
import {V,smooth} from './optics.js';

const {lerp}=MathUtils;
// In the final overhead view the silk enters the narrow grooves between
// the brass rails. These points are in hall metres, independent of the lock.
const floor=[
  [[-16,-.2,22],[-14,1.03,17],[-7,2.8,12.3],[-1,2.44,9.6],
    [5.4,3.1,8.06],[8.5,4.03,3.37],[7.11,2.54,-1.65],[5.39,.71,-4.25],[5.36,-.04,-4.96]],
  [[12,-.2,-25],[12,1,-21],[7,2.22,-16.5],[-1.94,3.26,-12.43],
    [-8.07,3.1,-8.73],[-9.16,3.9,-3.51],[-7.25,2.18,.14],[-5.39,.6,3.11],[-5.36,-.04,3.94]]
];
// Two staggered arcs surround the full lock in carriage coordinates.
// They cross the long sides at different heights, clear of the keyways.
const cradles=[
  [[-9,-3.43,-1.91],[-5.92,-4.04,1.72],[-3.66,-4.69,3.32],[0.02,-4.49,4.35],
    [3.4,-2.99,4.82],[5.86,0.49,3.71],[6.16,2.77,-0.16],[4.6,2.87,-3.76],
    [1.61,1.31,-5.86],[-3.32,0.76,-7.06]],
  [[9.21,0.46,-3.19],[5.6,-1.56,-4.47],[1.28,-1.91,-5.82],[-3.61,0.69,-5.54],
    [-5.89,3.39,-2.25],[-5.17,4.07,1.36],[-3.1,4.63,3.54],[-0.12,5.02,4.1],
    [1.99,5.44,5.99]]
];
function samples(points,n){
  const path=new CatmullRomCurve3(points.map(a=>V(...a)));
  return path.getSpacedPoints(n);
}

// Only the carriage moves the arcs. Both eyes use one moving frame per
// knot, independent of the camera, selection and number of filaments.
export function makeCourses({carrier},n){
  const land=floor.map(points=>samples(points,n));
  const rest=cradles.map(points=>samples(points,n));
  // Three rows of RGBA knots: centre and spread, tangent and brightness,
  // lateral direction and fraction still airborne.
  const count=2*(n+1),data=new Float32Array(4*count*3);
  const guide=new DataTexture(data,count,3,RGBAFormat,FloatType);
  const centre=Array.from({length:count},()=>V());
  const tangent=V(),lateral=V(),ground=V(),lastOrigin=V();
  let landedScale=0;
  const normals=points=>points.map((p,i)=>{
    const f=points[Math.min(i+1,n)],b=points[Math.max(i-1,0)];
    return V(b.z-f.z,0,f.x-b.x).normalize();
  });
  const floorWidth=land.map(normals),bodyWidth=rest.map(normals);
  function layout(){landedScale=0;}
  function pose(flight,origin,scale){
    // The final view has a fixed path. The current still flows on the GPU.
    if(flight>=1&&landedScale===scale&&lastOrigin.equals(origin))return;
    landedScale=flight>=1?scale:0;
    if(landedScale)lastOrigin.copy(origin);
    const swell=smooth(0,.238,flight)*(1-smooth(.52,.89,flight));
    const radius=5.55+10.1*swell;
    for(let k=0;k<2;k++){
      const offset=k*(n+1);
      for(let i=0;i<=n;i++){
        const t=i/n,index=offset+i;
        const sink=flight<=0?0:smooth(.049+.144*(1-t),.791+.156*(1-t),flight);
        const p=centre[index].copy(rest[k][i]).applyQuaternion(carrier.q).add(carrier.p);
        if(sink)p.lerp(ground.copy(land[k][i]).multiplyScalar(scale).sub(origin),sink);
        if(swell){
          // Let the separating pieces through, then settle each end into
          // its original floor groove with a small delay along the silk.
          const d=Math.max(.00001,p.length());
          const rounded=Math.max(0,1.45*swell-Math.abs(radius-d));
          p.multiplyScalar((Math.max(radius,d)+rounded*rounded/5.8)/d);
        }
        lateral.copy(bodyWidth[k][i]).applyQuaternion(carrier.q).lerp(floorWidth[k][i],sink);
        lateral.toArray(data,4*(index+2*count));
        data[4*index+3]=lerp(.416,scale,sink);
        data[4*(index+count)+3]=lerp(.857,1,sink);
        data[4*(index+2*count)+3]=1-sink;
      }
      for(let i=0;i<=n;i++){
        const j=offset+i;
        centre[j].toArray(data,4*j);
        tangent.subVectors(centre[i<n?j+1:j],centre[i?j-1:j]);
        tangent.toArray(data,4*(j+count));
      }
    }
    guide.needsUpdate=true;
  }
  return {guide,layout,pose};
}
