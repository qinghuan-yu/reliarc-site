import {CatmullRomCurve3,DataTexture,FloatType,RGBAFormat,MathUtils} from './lib/three.module.min.js';
import {V,Q,smooth} from './optics.js';
import {FIRST_KEY} from './content.js';

const {lerp}=MathUtils;
const pullWeight=v=>v*smooth(.074,.374,v);
// In the final overhead view the silk enters the narrow grooves between
// the brass rails. These points are in hall metres, independent of the lock.
const floor=[
  [[-16,-.2,22],[-14,1.03,17],[-7,2.8,12.3],[-1,2.44,9.6],
    [5.4,3.1,8.06],[8.5,4.03,3.37],[7.11,2.54,-1.65],[5.39,.71,-4.25],[5.36,-.04,-4.96]],
  [[12,-.2,-25],[12,1,-21],[7,2.22,-16.5],[-1.94,3.26,-12.43],
    [-8.07,3.1,-8.73],[-9.16,3.9,-3.51],[-7.25,2.18,.14],[-5.39,.6,3.11],[-5.36,-.04,3.94]]
];
// Two offset sweeps around the closed lock, in carriage coordinates.
const cradles=[
  [[-9,-3.25,-.7],[-6.6,-4.16,2.1],[-3.3,-3.91,4.97],[1.7,-3.32,5.58],
    [5.38,-.4,3.1],[5.97,1.35,-1.6],[3.78,2.87,-4.7],[-.61,3.48,-6.27]],
  [[8.6,1.4,-2.6],[5.56,-.73,-4.97],[.44,.92,-5.86],[-4.74,2.94,-4.17],
    [-6.07,3.52,-1.15],[-5.42,3.39,2.6],[-3,4.22,4.8],[1,4.89,5.1]]
];
function samples(points,n){
  const path=new CatmullRomCurve3(points.map(a=>V(...a)));
  return path.getSpacedPoints(n);
}

// Face the open side of a loop toward the project's primary lens. Keep that
// orientation in the timber, even when the eye moves in for inspection.
function winding(beam,frame,rest,n){
  const axis=V(-1).applyQuaternion(beam.q);
  const facing=frame.p.clone().sub(beam.seat);
  facing.addScaledVector(axis,-facing.dot(axis)).normalize();
  const side=V().crossVectors(facing,axis);
  const reach=beam.gap-beam.socket,travel=reach+beam.long-beam.head;
  const at=(x,y,z,seat=0)=>axis.clone().multiplyScalar(x).addScaledVector(side,y)
    .addScaledVector(facing,z).addScaledVector(beam.seat,seat);
  // Enter from the far shoulder in a wide bow, tighten along the shaft,
  // then pass behind the tenon before the seal, leaving its face uncovered.
  const sweep=[at(-5.5,.3,-5.3),at(-4.1,4.7,-3.8),at(.2,6.35,-2.28),
    at(3.64,5.46,-1.78,.27),at(reach-.35,3.15,-2.13,.73)];
  const loopStart=sweep.length;
  for(let i=0;i<=16;i++){
    const u=i/16,angle=-1.29+6.22*Math.pow(u,1.18);
    const radius=1.13+1.12*(1-smooth(-.14,.34,u))+.125*smooth(.72,1,u)+.073*Math.sin(8*u);
    sweep.push(at(reach+beam.long*(.035+.87*u),
      radius*Math.cos(angle),radius*Math.sin(angle),1));
  }
  sweep.push(at(reach+beam.long*.948,2.63,-.59,1));
  const curve=new CatmullRomCurve3(sweep),substeps=10;
  curve.arcLengthDivisions=(sweep.length-1)*substeps;
  const path=curve.getSpacedPoints(n);
  // Choose the nearer end of the two sweeps. Store the shortest turn
  // about the centre as an axis times an angle, so a redirected motion
  // can mix turns without sending silk through the centre of the lock.
  let best=Infinity,bank,reverse;
  for(const [k,points] of rest.entries())for(const back of [false,true]){
    let cost=0;
    for(let i=0;i<=n;i+=3){
      const u=points[i],v=path[back?n-i:i];
      cost+=1/(1.025+u.dot(v)/(u.length()*v.length()));
    }
    if(cost<best){best=cost;bank=k;reverse=back;}
  }
  if(reverse)path.reverse();
  // Pick the nearest samples on the bright inner turn, in winding order.
  const lengths=curve.getLengths();
  const lights=[5,7,9,11,13].map(step=>{
    const i=Math.round(n*lengths[(loopStart+step)*substeps]/lengths.at(-1));
    return bank*(n+1)+(reverse?n-i:i);
  });
  const knots=path.map((p,i)=>{
    const base=rest[bank][i];
    const turn=V().crossVectors(base,p);
    const angle=Math.atan2(turn.length(),base.dot(p));
    return {turn:turn.setLength(angle),r:p.length(),near:smooth(3.1,5.7,p.dot(axis))};
  });
  return {beam,axis,travel,bank,knots,amount:0,shift:V(),lights};
}

// The two eyes (direct and reflected) sample the very same 3D curves.
// Recompute one moving frame per knot, never a CPU buffer per filament.
export function makeCourses(lock,n){
  const land=floor.map(points=>samples(points,n));
  const rest=cradles.map(points=>samples(points,n));
  // Three rows of RGBA knots: centre and spread, tangent and brightness,
  // lateral direction and fraction still airborne.
  const count=2*(n+1),data=new Float32Array(4*count*3);
  const guide=new DataTexture(data,count,3,RGBAFormat,FloatType);
  guide.needsUpdate=true;
  const centre=Array.from({length:count},()=>V());
  const p=V(),v=V(),delta=V(),tangent=V(),lateral=V(),ground=V();
  const inverse=Q(),lastOrigin=V();
  let landedScale=0;
  const routes=[],active=[];
  const normals=points=>points.map((p,i)=>{
    const f=points[Math.min(i+1,n)],b=points[Math.max(i-1,0)];
    return V(b.z-f.z,0,f.x-b.x).normalize();
  });
  const floorWidth=land.map(normals),bodyWidth=rest.map(normals);
  function layout(frames){
    landedScale=0;
    routes.length=0;
    for(const b of lock.keys)routes.push(winding(b,frames[FIRST_KEY+b.key],rest,n));
  }
  function pose(flight,origin,scale){
    // The last scene still has a flowing current in the shader, but its
    // course no longer changes when the visitor moves the camera.
    if(flight>=1&&landedScale===scale&&lastOrigin.equals(origin))return;
    landedScale=flight>=1?scale:0;
    if(landedScale)lastOrigin.copy(origin);
    const release=1-smooth(.125,.396,flight);
    const peel=smooth(0,.153,flight)*(1-smooth(.169,.34,flight));
    const swell=smooth(0,.238,flight)*(1-smooth(.48,.89,flight));
    const arch=smooth(.095,.265,flight);
    active.length=0;
    inverse.copy(lock.carrier.q).invert();
    let sum=0;
    for(const route of routes){
      const {beam,shift,axis}=route;
      route.amount=release?beam.pull/route.travel:0;
      if(!route.amount)continue;
      // Follow the actual displacement of the free shaft. Keep it in
      // carriage space so the lock's bob is applied only once.
      if(flight>0)shift.copy(beam.pose.p).sub(lock.carrier.p).applyQuaternion(inverse)
        .sub(beam.p).addScaledVector(axis,-beam.pull);
      else shift.set(0,0,0);
      // Some shafts leave through the opposite side of the lock. The
      // silk slips off their ends instead of being pulled back inside.
      const inward=Math.max(0,-shift.dot(axis));
      shift.addScaledVector(axis,inward*inward/(1.2+inward));
      route.cap=beam.head+beam.pull+shift.dot(axis);
      active.push(route);sum+=route.amount;
    }
    // Use the live pull weights, including partially retracted tenons
    // on an interrupted jump. A skipped project never catches a loop.
    let weight=pullWeight(Math.max(0,1-sum));
    for(const route of active){
      route.share=pullWeight(route.amount);
      weight+=route.share;
    }
    for(const route of active)route.share*=release/Math.max(.25,weight);
    for(let k=0;k<2;k++){
      const offset=k*(n+1);
      for(let i=0;i<=n;i++){
        const t=i/n,index=offset+i;
        let lift=0,overhead=0;
        const base=rest[k][i],r=base.length();
        let len=r;
        p.copy(base);
        lateral.copy(bodyWidth[k][i]);
        delta.set(0,0,0);
        for(const route of active){
          if(route.bank!==k)continue;
          const {axis,knots}=route;
          const {turn,r:reach,near}=knots[i];
          const w=route.share;
          delta.addScaledVector(turn,w);
          len+=(reach-r)*w;
          lift+=near*w;
          overhead+=near*w*Math.max(0,axis.y);
          lateral.lerp(axis,near*w);
        }
        const angle=delta.length();
        if(angle)p.applyAxisAngle(delta.multiplyScalar(1/angle),angle);
        p.multiplyScalar(len/r);
        for(const {beam,axis,amount,share,bank,knots,shift,cap} of active){
          if(beam.inspect&&bank===k){
            const roll=-beam.inspect*beam.stroke.inspect*knots[i].near*share;
            p.sub(beam.seat).applyAxisAngle(axis,roll).add(beam.seat);
          }
          if(flight>0&&bank===k)p.addScaledVector(shift,knots[i].near*share);
          // A loop has to clear the end of a tenon before changing axes.
          const axial=p.dot(axis);
          if(axial<=0)continue;
          v.copy(p).sub(beam.seat).sub(shift);
          const gap=v.addScaledVector(axis,-v.dot(axis)).length();
          const near=smooth(0,3.2,axial)*(1-smooth(1.22,5.92,gap));
          const h=smooth(0,.19,amount)*lerp(release,peel,smooth(.72,1,amount))*near;
          const dx=cap+1.12+.48*peel-axial;
          p.addScaledVector(axis,h*(Math.max(0,dx)+Math.max(0,1-Math.abs(dx))**2*.25));
        }
        p.applyQuaternion(lock.carrier.q).add(lock.carrier.p);
        ground.copy(land[k][i]).multiplyScalar(scale).sub(origin);
        // The tight part of a loop leaves the timber last. Clear an
        // upward-facing shaft sideways before drawing the silk down.
        const sink=smooth(.049+.144*(1-t),.791+.156*(1-t),flight)*(1-.34*lift-.66*overhead);
        p.lerp(ground,sink);
        if(swell){
          // Let the separating pieces through, then settle each end into
          // its original floor groove with a small delay along the silk.
          p.x+=arch*overhead*land[k][n].x*1.42;
          const radius=5.55+9.75*swell,d=Math.max(.00001,p.length());
          const rounded=Math.max(0,1.45*swell-Math.abs(radius-d));
          p.multiplyScalar((Math.max(radius,d)+rounded*rounded/5.8)/d);
        }
        centre[index].copy(p);
        lateral.applyQuaternion(lock.carrier.q).lerp(floorWidth[k][i],sink);
        lateral.toArray(data,4*(index+2*count));
        const spread=lerp(.421,.255,lift);
        data[4*index+3]=lerp(spread,scale,sink);
        data[4*(index+count)+3]=lerp(.59+.18*lift,1,sink);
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
  // The shaft samples the silk by arc length, including its direction of
  // travel, even when the other end of a sweep was closer to the socket.
  function illuminate(key,buffer){
    const {lights}=routes[key];
    for(let i=0;i<lights.length;i++){
      const j=lights[i];
      centre[j].toArray(buffer,4*i);
      buffer[4*i+3]=(j%(n+1))/n;
    }
  }
  return {guide,layout,pose,illuminate};
}
