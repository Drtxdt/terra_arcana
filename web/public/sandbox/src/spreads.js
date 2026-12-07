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
const cardRatio=1984/1152;

export function deckLayout(width,height) {
  // Reserve room for rotated fan edges, the curved baseline and hover lift.
  const lane=Math.min(320,Math.max(138,height*.35));
  const top=height-lane;
  const w=Math.min(width*.25,(lane-42)/2.12,164);
  return {top,w,h:w*cardRatio,y:top+lane*.49,curve:Math.min(17,lane*.05)};
}

export function layoutSlots(config,width,height,finished) {
  const mobile=width<620;
  const coords=config.positions.map(p=>mobile?p.mobile:p.point);
  const cols=1+Math.max(...coords.map(p=>p[0])), rows=1+Math.max(...coords.map(p=>p[1]));
  const inset=mobile?10:20, columnGap=mobile?6:14;
  // Each row owns the card, its caption and the space before the next card.
  const caption=24, rowGap=mobile?8:12;
  const bottom=finished?height-inset:deckLayout(width,height).top-8;
  const available=bottom-inset;
  const cell=(width-2*inset)/cols;
  const w=Math.min(cell-columnGap,((available+rowGap)/rows-caption-rowGap)/cardRatio,finished?255:178);
  const h=w*cardRatio, pitch=h+caption+rowGap;
  const dx=Math.min(cell,Math.max(w+columnGap,mobile?68:88));
  const top=inset+(available-(rows*pitch-rowGap))/2;
  return coords.map(([x,y])=>({x:width/2+(x-(cols-1)/2)*dx,y:top+h/2+y*pitch,w,h,r:0}));
}
