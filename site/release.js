import {V,smooth} from './optics.js';

// In lattice order, choose the open end of each pocket first. The two
// tables below contain the early and late 3D offsets (in lock space) for
// the landscape and portrait paths. Both weights and their first
// derivatives vanish at the endpoints. See tests/release.test.mjs.
const forwards=[0,1,2,4,5,6,14,15,17,24], upright=[0,1,2,4,5,6,17,19,24];
const arcs=[
  [
    [-0.04,-0.02,-0.27,-0.23,-0.01,0],
    [-0.04,0.29,0.52,0,0.25,0.44],
    [0.19,-0.02,-0.07,0.49,-0.04,-0.18],
    [-0.07,2,-1.06,0.75,1.54,-0.84],
    [0.17,-0.98,-1.26,0.08,-0.62,-0.73],
    [-0.02,0,0.01,-0.01,0,0],
    [0.15,-0.23,-0.51,-0.18,-0.16,-0.32],
    [0.58,0.14,-0.15,1.57,0.06,-0.48],
    [-0.62,-0.63,-0.51,0.36,-0.42,-0.37],
    [-0.01,0.11,-0.33,0.02,0.12,-0.43],
    [0.73,1.27,-2.36,0.08,-0.74,-4.67],
    [-1.06,-4.63,1.97,-0.79,-2.31,0.59],
    [-0.81,-1.43,-0.69,-0.01,-0.87,-0.89],
    [-0.61,-0.3,0.67,-0.76,-0.4,0.84],
    [0.03,0.31,0.61,0.78,0.8,0.69],
    [0,0,0,0,0,0],
    [-2.99,1.28,-2.59,-0.88,1.57,1.67],
    [-0.41,1.25,1.29,-0.91,-0.01,0.2],
    [0.07,0.1,0.08,0.53,0.3,-0.01],
    [0.3,2.43,1.1,0.14,-0.12,0.67],
    [-1.28,0.55,-0.49,-0.7,0.29,-0.28],
    [-0.59,-0.13,0.16,-1.57,-0.05,0.49],
    [2.07,0.82,-0.09,0.96,0.1,1.03],
    [0,0,0,0,0,0],
    [0,0,0,0,0,0],
    [2.63,0.4,2.28,2.51,2.75,2.86],
    [-0.01,-0.57,-0.31,0,-0.17,-0.09]
  ],
  [
    [1.13,-0.94,-1.02,1.46,-0.29,-0.35],
    [0.9,1.08,-1.09,1.05,2.2,-2.96],
    [0.7,-0.03,0.29,0.29,0.06,0.3],
    [0.8,1.27,0.46,1.12,0.92,-0.33],
    [0.11,0.16,0.37,0.05,-0.06,-0.2],
    [-0.81,-0.01,0.12,-0.71,-0.52,0.46],
    [-2.45,1.28,0.67,-0.8,0.69,2.41],
    [0.12,0.84,-0.15,0.11,0.77,-0.12],
    [-3.17,0.66,-2.48,-1.37,1.97,-2.26],
    [-1.25,-4.15,-2.54,2.18,-2.64,-1.89],
    [-0.86,-0.41,2.26,-3.74,0.91,1.2],
    [2.79,-1.99,1.22,0.1,2.08,-3.4],
    [-0.48,-1.31,0.68,-1.5,0.13,0.89],
    [-0.88,-2.01,-0.6,-0.77,-2.17,-0.97],
    [-4.26,-2.04,1.99,-2.06,2.12,-0.75],
    [-2.86,0.42,1.81,-2.88,0.14,-0.19],
    [0,0,0,0,0,0],
    [-1.2,-3.52,-2.44,-0.36,-1.85,-3.56],
    [1.61,-1.45,2.94,-1.2,-1.01,1.35],
    [-0.07,-0.02,0.01,-0.03,-0.01,0.01],
    [3.82,1.75,0.68,3.74,-0.52,4.99],
    [0.58,0.02,2.04,0.44,0.63,1.36],
    [0.62,0.03,0.22,0.83,-0.72,-0.72],
    [0.97,0.8,-2.64,0.85,1.67,2.14],
    [1.36,-0.24,1.07,0.56,-0.12,0.43],
    [1.57,0.21,-2.18,3.5,1.73,0.29],
    [-0.03,1.11,0.35,1.24,-0.18,-0.04]
  ]
];
// Follow a consistent turn through half a revolution even if the destination
// goes just past 180 degrees as the window is resized.
function halfTurn(b,m){
  const turn=b.floating.q.clone().multiply(b.q.clone().invert());
  const axis=({0:'x',2:'y',9:'y',10:'y',11:'-x',12:'y',20:'-y'})[b.id];
  let sign=turn.w;
  if(axis&&(m?[0,2,9,10,11,20]:[0,11,12]).includes(b.id))
    sign=axis[0]==='-'?-turn[axis[1]]:turn[axis];
  turn.w+=sign<0?-1:1;
  return turn.normalize().multiply(b.q);
}
export function releaseTrack(b,portrait){
  const {id,tag}=b,ax=tag[0];
  const side=(portrait?upright:forwards).includes(id)?1:-1;
  const anchor=b.seat.clone().multiplyScalar(1.94);
  for(const k of ['x','y','z'])if(k!==ax)anchor[k]+=.5;
  // The long outside z22 shaft has extra clearance before it turns.
  anchor[ax]=side*(id===5?9.47:7.69+.6*Math.sin(id*1.27));
  const [x,y,z,v,w,h]=arcs[portrait][id];
  return {ax,anchor,mid:halfTurn(b,portrait),early:V(x,y,z),late:V(v,w,h),
    delay:((id*7)%27)/26,outer:portrait&&id===11};
}

export function release(b,t){
  const {p,q}=b.pose;
  if(t>=1){
    p.copy(b.floating.p);q.copy(b.floating.q);
    return;
  }
  const {ax,anchor,mid,delay,early,late,outer}=b.release;
  const start=p[ax];
  p.lerp(anchor,smooth(.025,.352,t));
  p[ax]=start+(anchor[ax]-start)*smooth(.012+.077*delay,.36+.035*delay,t);
  p.lerp(b.floating.p,smooth(.272+.044*delay,.979+.021*delay,t));
  const u=smooth(.24,.99,t),f=4*u*(1-u);
  p.addScaledVector(early,f*(1-u)).addScaledVector(late,f*u);
  if(outer){
    // Clear the corner of piece 20 as the two small tenons level out.
    const s=smooth(.788,.918,t)*(1-smooth(.918,1,t));
    p.x+=.44*s;p.y+=.28*s;p.z-=.12*s;
  }
  const turn=smooth(.283+.125*delay,.855+.129*delay,t);
  if(turn<.5)q.slerp(mid,turn*2);
  else q.copy(mid).slerp(b.floating.q,turn*2-1);
}
