// MCMer's stock example maximises x + 10y for non-negative integers,
// x + 7y <= 17.5 and x <= 3.5. The last four scale marks share y = 2.
export const marks=Array.from({length:4},(_,x)=>({x,y:2,value:x+20}));
export const inscription='x + y ≤ 4';
const last=marks.length-1;
const stop=marks.findLastIndex(({x,y})=>x+y<=4);
export const open=5.54,closed=6.57;
const ramp=(a,b,v)=>{
  const f=Math.max(0,Math.min(1,(v-a)/(b-a)));
  return f*f*(3-2*f);
};

// A single playhead drives the automatic run and both directions of the
// manual stroke. The blade enters a separate groove behind the carriage.
export function reading(time,withdraw=0){
  const fold=ramp(0,1,withdraw);
  const thread=ramp(0,.79,time)*(1-ramp(.41,1,fold));
  const extend=ramp(.45,1.66,time)*(1-ramp(0,.87,fold));
  const lift=ramp(4.02,5.02,time)*(1-ramp(0,.52,fold));
  const down=ramp(open,6.47,time);
  const travel=ramp(1.83,3.17,time);
  const index=last*travel-(last-stop)*ramp(.18,.94,down);
  return {time,thread,extend,lift,down,index,mark:marks[Math.round(index)],
    impact:Math.sin(Math.PI*ramp(6.39,closed,time)),withdraw:fold};
}

// The main scene already pauses its clock for background tabs and caps
// long frames. Do not start while the loading seal is still over the lens.
export class Demonstration {
  constructor(){this.reset();}
  reset(){
    this.time=0;this.withdraw=0;this.limited=true;this.manual=false;
  }
  toggle(){this.limited=!this.limited;this.manual=true;}
  update(dt,active,ready,still){
    if(!active){
      this.withdraw+=dt/.47;
      if(still||!this.time||this.withdraw>=1){this.reset();return null;}
    }else{
      this.withdraw=Math.max(0,this.withdraw-dt/.47);
      const target=this.limited?closed:open;
      if(still)this.time=target;
      else if(ready){
        const speed=this.manual&&this.time>=open?1.26:1;
        this.time+=Math.sign(target-this.time)*Math.min(Math.abs(target-this.time),dt*speed);
      }
    }
    return reading(this.time,this.withdraw);
  }
}

// The usual project lens has the stage on the right. The hall's portrait
// close-up reserves the lower half instead. All sizes are fractions of width.
export function ruleLayout(aspect,closeup=false,side=1){
  const portrait=aspect<=1.2;
  const width=portrait?Math.min(.877,(closeup?.527:.572)/aspect):Math.min(.391,.805/aspect);
  const left=closeup&&side>=2;
  const x=portrait?.5:left?.243:.757;
  const y=portrait?(closeup?.732:.335):closeup?.493:.522;
  return {x,y,width,rightEye:portrait?!closeup:left};
}
