// Physical addresses survive reordering the catalogue. Their index is also
// the index of the surveyed release track and the hanging hall position.
// The last column is the original secondary subject, used on spare pieces.
const stock=[
  ['y12',0],['y21',1],['x12',2],['z10',3],['x02',4],['z22',5],['y00',6],
  ['x22',0],['x00',3],['z00',2],['x01',4],['y01',2],['z01',0],['y02',1],
  ['z02',5],['x10',4],['y10',1],['x11',2],['y11',4],['z11',5],['z12',2],
  ['x20',3],['y20',0],['z20',4],['x21',3],['z21',6],['y22',6]
];
export const hangers=['y00','y02','y20','y22'];
const jadeStock=new Set(['y21','z10','x02','y00','x00','y01','y02',
  'z02','y10','z11','z12','x21','y22']);
// Length of the contrasting tail, measured from the end to the brass
// joint. Like the main material, this belongs to the blank, not the drawer.
const heels={x02:1.12,x12:1.04};
const fixed=new Set([...hangers,'x22','z21']); // also keep the engraving and signature free
export const mouth=-2.86;
export const signature=stock.findIndex(([tag])=>tag==='y00');

// Each layout pairs the caption with the pool of light cast behind it.
// The second lens moves in camera space relative to the exposed end.
// [yaw, pitch, roll, approach, horizontal shift, vertical shift]
export const compositions={
  below:{light:[.21,.49],lens:[.238,.107,-.216,.252,.17,-.117]},
  above:{light:[.75,.56],lens:[-.182,-.147,.206,.239,-.145,.112]},
  side:{light:[.19,.27],lens:[.198,.16,-.065,.179,.088,.102]},
  west:{light:[.74,.67],lens:[-.207,.083,.15,.272,.095,-.061]},
  east:{light:[.2,.63],lens:[.196,.143,-.172,.264,-.106,-.08]},
  high:{light:[.705,.301],lens:[-.272,.198,.133,.224,-.096,.075]}
};

// A stroke shapes travel along the guide, then turns the freed tenon
// around its long axis. Angles are radians, durations milliseconds.
const strokes={
  lift:{bias:-.18,turn:.245,sweep:.087,inspect:.41,ms:2110},
  rise:{bias:.14,turn:-.297,sweep:-.065,inspect:-.44,ms:2200},
  unfold:{bias:.26,turn:.082,sweep:-.106,inspect:.34,ms:1950},
  unwind:{bias:-.12,turn:-.4,sweep:.111,inspect:.59,ms:1950},
  cant:{bias:.19,turn:.364,sweep:-.107,inspect:-.58,ms:1790},
  arc:{bias:.06,turn:-.199,sweep:-.137,inspect:.47,ms:2060}
};
const calibrated={
  // shaft length, exposed silk, framing, motion, clearance to the next lens
  y12:[6.16,2.36,'below','lift',3.4],
  y21:[6.4,2.47,'above','rise',2.4],
  x12:[5.45,4.19,'side','unfold',1.5],
  z10:[6.26,2.8,'west','unwind',1.8],
  x02:[5.93,3.21,'east','cant',1],
  z22:[6.7,2.59,'high','arc',1.75]
};
export const sockets=stock.map(([tag,subject],id)=>{
  const custom=calibrated[tag];
  const kind=[0,1,2,0,2,1,3][subject];
  // Frame X slides from the front of the lock. Looking back from the
  // opposite gallery would add a half-turn when crossing to a Z slide.
  const layoutForAxis=tag[0]==='x'?'west':['west','east','high'][id%3];
  const [long,gap,layout,style,arc]=custom||[
    tag==='x22'?7.95:6.55+1.44*(.5+.5*Math.sin(id*13.44)),
    2.46+.21*(id%5),layoutForAxis,
    Object.keys(strokes)[(id*5)%6],1.82
  ];
  return {tag,id,kind,subject,long,gap,layout,arc,stroke:strokes[style],jade:jadeStock.has(tag),heel:heels[tag]??0,
    head:custom?4.07:long*.5,custom:!!custom,pin:1,available:!fixed.has(tag)};
});
export const available=sockets.filter(s=>s.available);

export function assignSlots(items){
  const free=new Map(available.map(s=>[s.tag,s]));
  const reserve=tag=>{
    const slot=free.get(tag);
    if(!slot)throw Error(tag?'Unknown, fixed or duplicate socket '+tag:'No free project socket');
    free.delete(tag);
    return slot;
  };
  // Reserve explicit choices first. An appended row only needs a name,
  // slug and repo. Supply a tag to pin it across future reorderings.
  const chosen=items.map(item=>item.slot?reserve(item.slot):null);
  return chosen.map(slot=>slot||reserve(free.keys().next().value));
}
