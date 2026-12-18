import {BufferGeometry, Float32BufferAttribute, Vector3} from './lib/three.module.min.js';
import {pedestal} from './pedestal.js';
import {grid} from './skylight.js';

// One right-handed building coordinate system, in metres. Each bay is drawn
// as seen from the centre. Its r axis points out into the surrounding wall.
const {PI,sin,cos,tan,abs,max,ceil}=Math;
const step=PI/4, slope=tan(step/2);
const limestone=0, alabaster=1, slate=2, walnut=3, iron=4, brass=5, bronze=6,
  gilded=7, light=8, cove=9, pavement=10, glass=11, oak=12, shadow=13;
const V=(x,y,z)=>new Vector3(x,y,z);
export const atlasSize=3072;
const slab={y:-.382,height:.68};
export const floorLevel=slab.y+slab.height/2;

function writer(faces,bay,angle){
  const c=cos(angle),s=sin(angle);
  const at=(x,y,r)=>V(c*x+s*r,y,s*x-c*r);
  function block(v,skin,scale=1){
    const seed=faces.length*.754877666%1;
    for(const indices of [[0,1,2,3],[5,4,7,6],[1,5,6,2],[4,0,3,7],[3,2,6,7],[4,5,1,0]]){
      const p=indices.map(i=>v[i]);
      const w=(p[0].distanceTo(p[1])+p[2].distanceTo(p[3]))*.5;
      const h=(p[1].distanceTo(p[2])+p[3].distanceTo(p[0]))*.5;
      const n=V().subVectors(p[1],p[0]).cross(V().subVectors(p[3],p[0])).normalize();
      faces.push({p,n,w,h,bay,skin,seed,scale});
    }
  }
  // Chords have mitred ends so the eight parts meet, even on deep soffits.
  function box(x,y,r,w,h,d,skin,scale=1,mitre=false,rise=0){
    const v=[];
    for(const back of [-1,1]){
      const z=r+back*d*.5;
      for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
        v.push(at(x+i*(w*.5+(mitre?back*d*slope*.5:0)),y+j*h*.5+back*rise*.5,z));
      }
    }
    block(v,skin,scale);
  }
  const band=(r,y,d,h,skin,scale=1)=>box(0,y,r,2*r*slope,h,d,skin,scale,true);
  function strut(a,b,w,h,skin,scale=1){
    const start=at(...a),end=at(...b);
    const axis=start.clone().sub(end).normalize();
    const x=V().crossVectors(abs(axis.y)>.98?V(0,0,1):V(0,1,0),axis).normalize().multiplyScalar(w*.5);
    const y=V().crossVectors(axis,x).normalize().multiplyScalar(h*.5);
    const v=[];
    for(const o of [start,end])for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      v.push(o.clone().addScaledVector(x,i).addScaledVector(y,j));
    }
    block(v,skin,scale);
  }
  return {box,band,strut};
}

function gallery({box,band,strut},odd){
  // Thick limestone shell, dark expansion joints and an uninterrupted
  // service passage between the back wall and the fronts of the balconies.
  band(40.1,21.8,1.2,44.4,slate,.58);
  band(37.2,.43,4.8,.88,iron,.38);
  band(35.8,.99,5.1,.25,limestone);
  band(37.8,4.65,1.4,7.2,shadow,.4);
  for(const side of [-1,1]){
    box(side*10.5,19,34,3.45,38,6.3,limestone,.86);
    box(side*10.5,2.3,30.38,3.95,4.62,1.29,slate);
    box(side*10.5,4.67,30.36,4.05,.14,1.6,iron,.47);
    box(side*10.5,5.25,30.36,2.16,.85,1.4,brass,.64);
    // Recessed inner portals. Narrow luminous returns outline a second depth.
    box(side*6.63,4.38,35.85,.39,8.24,1.02,iron);
    box(side*6.34,4.7,36.16,.106,6.8,.1,cove,.25);
    for(let j=0;j<7;j++){
      const x=side*(1.75+j*.65);
      box(x,4.49,36.32,.561,7.72,.44,j%3===0?bronze:walnut,.66);
      box(x,1.89,35.94,.57,.77,.65,iron,.55);
    }
    box(side*1.06,4.65,36.79,.12,7.16,.48,brass,.45);
  }
  box(0,4.8,36.99,1.96,7.98,.082,light,.22);
  box(0,4.8,36.82,.19,7.99,.11,iron,.45);
  for(let i=0;i<4;i++){
    const half=8.9-i*.38;
    box(0,.14+i*.29,30.06+i*1.33,2*half,.28,1.32,limestone,.84);
  }
  for(const [j,y] of [9.1,20.35,31.77].entries()){
    const out=(odd!==!!(j%2));
    const near=(out?24.8:27.25)+(j===2?-1.55:0);
    const thick=j===1?2.48:1.76;
    const edge=y+thick*.5;
    // Suspended stair-step section with a deep coffer and a folded white fascia.
    band(34.4,y+.1,10.8,thick-.49,slate,.68);
    band(30.65,y-.52,3.4,thick,iron,.6);
    band(27.77,y,2*(30.6-27.77),thick,limestone,.96);
    const deep=30.5-near;
    band(near+.5*deep,y+.16,deep,thick-.26,alabaster,1.05);
    band(near+.16,edge+.362,.48,.24,iron,.7);
    band(near+.57,edge+.186,.52,.103,brass,.55);
    band(near+.12,edge+1.04,.094,1.12,glass,.44);
    band(near+.088,edge+1.64,.17,.13,iron,.53);
    band(near+.04,edge+1.709,.081,.032,gilded,.34);
    band(near+.96,y-thick*.5+.017,1.38,.17,slate,.79);
    band(near+1.58,y-thick*.5-.081,.116,.076,brass,.46);
    // A line of bronze-edged slots, interrupted rather than evenly lit.
    band(33.16,edge+7.49,2.34,.54,iron,.64);
    band(32.09,edge+7.129,.153,.175,cove,.32);
    band(33.7,edge+7.88,3.58,.19,bronze,.46);
    band(34.68,edge+7.19,1.27,1.23,walnut,.65);
    band(37.48,edge+3.87,.75,7.73,slate,.67);
    // Organ-like blades of aged brass stand proud of a much darker wall.
    // They drop past one another, with cut ends visible from below.
    const count=out?12:9;
    const dx=out?.852:.918;
    const layer=out?31.7:33.48;
    for(let i=-count;i<=count;i++){
      const r=(Math.imul(i+39,73)+j*143+(odd?14:0))%17;
      const h=(out?5.07:4.28)+.48*cos(i*.91+j)+.059*r+.37*(i%3===0);
      const z=layer+.114*(r%4)+.84*(abs(i)>8);
      const top=edge+7.09;
      const kind=i%8===0?oak:(r%5===0?bronze:brass);
      box(i*dx,top-h*.5,z,dx-.049,h,.85,kind,.84);
      box(i*dx,top-h-.31,z+.054,dx-.086,.57,.675,i%4===0?walnut:kind,.55);
      if(i%3===1||i%4===0)box(i*dx,top-h-.43,z-.289,.207,.115,.026,iron,.31);
    }
    for(const side of [-1,1]){
      const x=side*(near*slope-1.32);
      box(x,edge+.86,near+.06,.122,1.53,.22,iron,.42);
      for(let i=0;i<3;i++){
        const z=near-.023;
        box(x-side*(i*.43),edge-.336,z,.185,.196,.073,iron,.36);
        if(i===0)box(x,edge-.729,z,.185,.196,.073,iron,.36);
      }
      // Cut stone consoles, metal seats and a long diagonal haunch.
      const x2=side*(odd?7.62:6.38);
      const start=near-(out?2.77:1.04);
      const length=33.6-start;
      box(x2,y-.63,start+length*.5,2.47,2.75,length,limestone,.91,false,1.08);
      box(x2,y+.89,start+length*.5,2.03,.248,length-.08,alabaster,.7,false,1.08);
      box(x2,y-.85,start-.034,2.12,1.37,.109,slate,.82);
      box(x2,y-.97,start-.117,1.53,.86,.095,bronze,.74);
      box(x2,y-1.79,start+1.61,1.38,1.034,3.03,slate,.68);
      strut([x2,y-1.52,start+1.96],[x2,y-5.82,30.23],1.97,1.26,alabaster,.86);
      box(x2,y-5.37,30.18,2.57,6.71,2.75,limestone,.9);
      box(x2,y-5.42,28.778,1.492,5.93,.185,slate,.78);
      box(x2,y-4.97,28.65,.267,4.85,.12,iron,.54);
      if(out){
        box(x2,y-6.27,28.55,.116,2.11,.14,cove,.26);
        for(let i=0;i<4;i++){
          const x3=x2-side*(1.334+.473*i);
          box(x3,y-1.14,near+1.945,.292,1.12,3.69,bronze,.68);
        }
      }
    }
    if(!out){
      box(0,y-.37,near-.63,8.82,2.82,4.86,alabaster,1.12);
      box(0,edge+.82,near-1.84,8.75,.68,2.31,limestone,.78);
      box(0,edge+1.18,near-2.88,8.99,.112,.32,iron,.46);
      box(0,y-.21,near-3.069,7.44,1.57,.064,limestone,.83);
      for(const side of [-1,1])box(side*3.1,y-.41,near-3.13,.195,.196,.08,iron,.4);
      box(0,y-1.805,near-.69,7.68,.12,3.97,slate,.91);
    }
  }

  // This ledge is much closer than the outer wall. Between the two
  // structures the light rakes across a suspended bronze register.
  band(34.31,42.56,12.6,4.24,limestone,.69);
  band(26.94,42.27,7.05,2.36,alabaster,.99);
  band(24.76,41.032,3.51,.142,iron,.58);
  band(24.79,40.947,2.94,.062,brass,.56);
  band(22.71,42.41,2.13,1.64,alabaster,.91);
  band(20.38,44.13,4.43,1.81,limestone,.93);
  band(18.23,45.28,.59,4.09,alabaster,.89);
  band(17.26,47.15,2.36,.79,alabaster,.64);
  band(16.244,48.77,.36,2.56,light,.26);
  const lip=odd?17.3:15.72;
  const high=odd?31.82:31.1;
  band(lip+.74,high,1.48,1.12,alabaster,1.21);
  band(lip+3.82,high-.23,4.68,1.58,limestone,.96);
  band(lip+2.38,high+.53,2.19,.07,iron,.64);
  band(lip+.25,high+1,.125,.93,glass,.66);
  band(lip+.25,high+1.49,.203,.089,iron,.54);
  band(lip+.28,high+1.54,.113,.047,brass,.51);
  band(19.83,40.29,1.19,.69,iron,.69);
  band(19.31,39.94,.125,.117,brass,.53);
  band(19.48,39.568,.42,.179,iron,.5);
  band(22.83,36.24,.76,8.941,shadow,.63);
  band(20.37,39.77,.264,.092,cove,.28);
  // The bottom of each lamella is assembled from three pieces. The small
  // gaps let narrow blades of light enter the otherwise shaded passage.
  const xSpacing=.706;
  for(let i=-10;i<=10;i++){
    const n=(i+10+(odd?2:0))%7;
    const h=3.12+.164*((i*5+70)%6)+.409*(n===2||n===4)+.37*sin(i*.58);
    const r=20.3+.152*(n%3)+.36*(abs(i)>7),x=i*xSpacing;
    const shade=n===3?bronze:n===6?oak:brass;
    box(x,39.68-h*.5,r,xSpacing-.028,h,.837,shade,1.17);
    box(x,39.218-h,r+.014,xSpacing-.064,.804,.77,shade,.94);
    box(x,38.89-h,r-.352,xSpacing-.064,.084,.154,bronze,.55);
    if(n%2===0)box(x,38.768-h,r+.046,.394,.169,.509,iron,.53);
    if(n===3||n===5)box(x-.113,39.514-h,r-.381,.141,.078,.067,iron,.64);
  }
  for(const side of [-1,1]){
    const x=side*6.91;
    box(x,38.39,20.72,2.21,7.18,5.33,limestone,.8);
    box(x,40.85,17.274,2.88,3.55,2.962,alabaster,1.01);
    box(x,40.64,15.755,2.38,2.74,.189,brass,.89);
    box(x,43.62,17.49,2.37,1.98,4.48,alabaster,.79);
    box(x,45.07,16.73,1.858,1.09,2.21,alabaster,.67);
    box(x*.84,30.383,21.54,2.32,1.932,11.97,alabaster,1.12,false,-1.05);
    box(x*.84,29.18,21.54,1.74,.657,10.73,limestone,.94,false,-.96);
    box(x*.9,28.923,25.48,3.202,3.664,3.348,slate,.88);
    box(x*.9,28.884,23.765,2.702,2.982,.21,limestone,.87);
    for(let j=0;j<2;j++){
      box(x*.862,high+.093-j*.386,lip-.068,.181,.186,.125,iron,.49);
    }
  }
  if(odd){
    // Cross-bracing sweeps in above the visitor and ties the projecting
    // gallery to the corner of the light well.
    strut([-5.67,42.18,16.49],[3.94,31.13,16.49],4.78,3.277,limestone,1.37);
    strut([-5.72,42.19,13.95],[3.924,31.165,13.95],.46,2.616,alabaster,1.41);
    strut([-5.74,42.31,13.687],[3.895,31.328,13.687],.109,2.024,limestone,1.13);
    box(4.272,30.904,16.51,4.16,2.635,6.36,alabaster,1.24);
    box(4.272,29.84,19.39,3.07,2.87,8.29,limestone,.99);
    box(4.283,28.465,19.457,2.523,.221,7.34,slate,1.05);
    box(4.272,30.25,13.246,3.66,.172,.205,limestone,.69);
    for(const x of [2.68,5.77])for(let i=0;i<2;i++){
      box(x,31.465-i*.409,13.309,.174,.199,.1,iron,.54);
    }
    box(-5.71,41.29,16.71,3.59,2.4,4.997,alabaster,1.03);
  }else{
    box(-1.89,30.079,17.34,5.24,1.73,5.312,alabaster,1.24);
    box(-1.77,29.126,17.144,4.638,.175,4.134,slate,.97);
    box(-1.89,30.66,14.617,5.4,.191,.283,alabaster,.92);
    box(-1.901,31.156,15.073,5.312,.81,.621,limestone,.96);
    box(-1.755,31.75,14.971,5.47,.498,.254,glass,.7);
    box(-1.755,32.075,14.971,5.47,.127,.254,iron,.61);
    strut([3.84,39.51,20.64],[5.528,31.23,18.6],2.319,2.88,limestone,1.06);
  }
}

function foundation({box,band}){
  // The original 275 B05 solids are lowered into a shallow, flush well.
  // The floor has an uninterrupted plane for shadows and small metal insets.
  box(0,slab.y,0,82,slab.height,82,pavement,.71);
  box(0,.023,0,11.34,.125,13.24,iron,.82);
  box(0,.154,0,10.37,.23,12.5,slate,.92);
  box(0,.31,0,9.98,.084,12.21,bronze,.74);
  box(0,.41,0,9.82,.14,12.06,iron,.89);
  for(const [skin,x,y,z,w,h,d] of pedestal){
    box(x*.001105,.66+y*.000604,(-z-3900)*.001105,w*.001105,h*.000604,d*.001105,skin,.88);
  }
  box(0,.519,-5.24,.152,.109,1.54,cove,.35);
  for(const side of [-1,1]){
    box(side*5.508,.112,0,.064,.097,12.87,brass,.44);
    box(0,.112,side*6.436,11.07,.097,.064,brass,.44);
  }
  box(0,50.27,0,48,.42,48,light,.16);
}

function lantern({box,strut}){
  // A suspended, open crib of crossed timber, hung from the eight sockets.
  const {level:height,pitch,width,rows,span,trim,drop}=grid;
  for(let i=-rows;i<=rows;i++){
    const k=abs(i);
    const length=span-max(0,k-1)*trim;
    box(0,height,i*pitch,length,grid.height,width,walnut,.88);
    box(i*pitch,height-drop,0,width,grid.height,length,walnut,.88);
    if(k===1||k===3){
      for(const side of [-1,1]){
        box(i*pitch,height-.345,side*(length*.5-.14),.38,.363,.093,brass,.48);
        box(side*(length*.5-.14),height,i*pitch,.093,.363,.38,brass,.48);
      }
    }
  }
  for(const side of [-1,1]){
    for(const hand of [-1,1]){
      strut([side*4.41,41.98,hand*4.41],[side*7.79,50.28,hand*7.79],.078,.078,iron,.41);
      box(side*1.47,39.24,hand*1.47,.48,6.16,.48,walnut,1.);
      box(side*1.47,36.659,hand*1.47,.54,.203,.54,brass,.59);
      box(side*1.47,36.226,hand*1.47,.59,.246,.59,iron,.63);
      box(side*1.47,36.134,hand*1.47,.45,.17,.45,brass,.59);
      box(side*2.94,40.707,hand*2.94,.3,3.14,.3,walnut,.78);
      box(side*2.94,39.144,hand*2.94,.34,.153,.34,iron,.69);
      box(side*4.41,41.986,hand*4.41,.466,.368,.466,iron,.64);
    }
    for(let j=0;j<3;j++){
      const width=4.33+1.7*j,y=36.76+1.28*j;
      const pos=side*(j===2?2.94:1.47);
      box(0,y,pos,width,.44,.43,j===1?iron:walnut,.95);
      box(pos,y+.46,0,.43,.44,width,j===1?iron:walnut,.95);
      for(const cap of [-1,1]){
        box(cap*(width*.5-.38),y,pos,.086,.468,.455,bronze,.64);
        box(pos,y+.46,cap*(width*.5-.38),.455,.468,.086,bronze,.64);
      }
    }
  }
}

// Only diffuse irradiance goes into the atlas. Repeating bays share the
// same allocation. Geometry, daylight, grain, highlights and shadows remain
// separate from this UV set. No camera transform enters the packing.
function unwrap(faces){
  const tiles=faces.filter(f=>f.bay<2);
  const margin=3;
  for(let density=14;density>=4;density-=.25){
    for(const t of tiles){
      const w=max(2,ceil(t.w*density*t.scale)),h=max(2,ceil(t.h*density*t.scale));
      t.flip=w<h;t.across=max(w,h);t.down=Math.min(w,h);
    }
    tiles.sort((a,b)=>b.down-a.down||b.across-a.across||a.id-b.id);
    let x=0,y=0,h=0;
    for(const tile of tiles){
      const w=tile.across+2*margin;
      if(x+w>atlasSize){x=0;y+=h;h=0;}
      tile.x=x+margin+.5;tile.y=y+margin+.5;
      x+=w;h=max(h,tile.down+2*margin);
    }
    if(y+h<=atlasSize)return density;
  }
  throw Error('Light atlas exhausted');
}
export function hallFaces(){
  const faces=[];
  const bays=[];
  for(let i=0;i<8;i++){
    bays.push(faces.length);
    gallery(writer(faces,i,step*(i+.245)),i%2===1);
  }
  foundation(writer(faces,-1,0));
  lantern(writer(faces,-1,grid.yaw));
  faces.forEach((f,i)=>f.id=i);
  const density=unwrap(faces);
  for(const f of faces){
    const t=f.bay<2?f:faces[bays[f.bay%2]+f.id-bays[f.bay]];
    f.uv=[[0,0],[1,0],[1,1],[0,1]].map(([i,j])=>[
      (t.x+(t.flip?j:i)*(t.across-1))/atlasSize,
      (t.y+(t.flip?i:j)*(t.down-1))/atlasSize
    ]);
  }
  return {faces,density};
}

export function buildHall(){
  const {faces}=hallFaces();
  const positions=[],normals=[],panels=[],finish=[],uv=[],idx=[];
  for(const {p,n,skin,seed,w,h,uv:tile} of faces){
    const base=positions.length/3;
    for(let i=0;i<4;i++){
      positions.push(...p[i].toArray());normals.push(...n.toArray());
      panels.push(i===1||i===2?w:0,i>1?h:0,w,h);
      finish.push(skin,seed);uv.push(...tile[i]);
    }
    idx.push(base,base+1,base+2,base,base+2,base+3);
  }
  const geo=new BufferGeometry();
  for(const [key,arr,size] of [['position',positions,3],['normal',normals,3],['panel',panels,4],['finish',finish,2],['uv',uv,2]]){
    geo.setAttribute(key,new Float32BufferAttribute(arr,size));
  }
  geo.setIndex(idx);
  return geo;
}
