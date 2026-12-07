import {copy} from '../data/copy.js';
const roles=copy.roles;
const line3=[[0,0],[1,0],[2,0]];
function spread(name, ids, points, mobile=points) {
  return {name, positions:ids.split(' ').map((id,i)=>({id,label:roles[id][0],meaning:roles[id][1],point:points[i],mobile:mobile[i]}))};
}
export const spreads={
  one:spread(copy.spreadNames.one,'focus',[[0,0]]),
  time:spread(copy.spreadNames.time,'past present future',line3),
  guidance:spread(copy.spreadNames.guidance,'present obstacle advice',line3),
  relationship:spread(copy.spreadNames.relationship,'self other bond',line3),
  decision:spread(copy.spreadNames.decision,'present a b cost advice',[[1,0],[0,1],[2,1],[1,1],[1,2]]),
  route:spread(copy.spreadNames.route,'start obstacle supply ally next end',[[0,0],[1,.25],[2,0],[2,1.25],[1,1.5],[0,1.25]]),
  horseshoe:spread(copy.spreadNames.horseshoe,'past present under obstacle outside advice future',[[0,0],[1,.65],[2,1.15],[3,1.4],[4,1.15],[5,.65],[6,0]],[[0,0],[0,1],[0,2],[1,2.35],[2,2],[2,1],[2,0]]),
  eight:spread(copy.spreadNames.eight,'past present under obstacle outside stance advice future',Array.from({length:8},(_,i)=>[i%4,Math.floor(i/4)])),
  celtic:spread(copy.spreadNames.celtic,'focus obstacle under past aim future stance outside hope outcome',[[1,1],[2,1],[1.5,2.5],[0,1],[1.5,0],[3,1],[4,3],[4,2],[4,1],[4,0]],[[1,1],[1,2],[1,3],[0,1.5],[1,0],[2,1.5],[3,3],[3,2],[3,1],[3,0]])
};
export function layoutSlots(config,width,height,finished) {
  const mobile=width<620;
  const coords=config.positions.map(p=>mobile?p.mobile:p.point);
  const cols=1+Math.max(...coords.map(p=>p[0])),rows=1+Math.max(...coords.map(p=>p[1]));
  const label=mobile?17:22, gap=mobile?6:15;
  const area=height*(finished?.91:config.positions.length>=5?.55:.45);
  const w=Math.min((width-32-(cols-1)*gap)/cols,(area/rows-label)*1152/1984,finished?255:178);
  const h=w*1984/1152, dx=Math.min((width-26-w)/Math.max(1,cols-1),Math.max(w+gap,mobile?57:78));
  const y0=finished?(height-rows*(h+label))/2:height*.035;
  return coords.map(([x,y])=>({x:width/2+(x-(cols-1)/2)*dx,y:y0+h/2+y*(h+label),w,h,r:0}));
}
