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
const cardRatio = 1984 / 1152;
const bound = (n, min, max) => Math.max(min, Math.min(n, max));

// During selection only recent backs and the next destination occupy the upper shelf.
export function selectionLayout(count, drawn, width, availableHeight) {
  const compact = width < 640;
  const w = compact ? bound(width * .34, 112, 138) : bound(width * .17, 152, 176);
  const h = w * cardRatio;
  const shelfWidth = compact ? 76 : 94;
  const shelfHeight = shelfWidth * cardRatio;
  const pitch = shelfWidth + (compact ? 18 : 28);
  const visible = Math.min(count, drawn + 1, Math.max(1, Math.floor((width - 12) / pitch)));
  const stop = Math.min(count, drawn + 1);
  const first = stop - visible;
  const minHeight = Math.ceil(20 + shelfHeight + 28 + 34 + h + 58);
  const height = Math.max(availableHeight, minHeight);
  const slack = height - minHeight;
  const anchors = Array.from({length: count}, (_, i) => ({
    x: width / 2 + (i - first - (visible - 1) / 2) * pitch,
    y: 20 + shelfHeight / 2 + slack * .25,
    w: shelfWidth, h: shelfHeight, visible: i >= first && i < stop
  }));
  return {width, height, minHeight, anchors, deck: {w, h, y: height - 52 - h / 2 - slack * .24, curve: 16}};
}

// Size the canvas from the cards. The viewport can pan in both axes.
export function exhibitionLayout(config, width, height) {
  const compact = width < 640;
  const count = config.positions.length;
  const coords = config.positions.map(p => compact ? p.mobile : p.point);
  const columns = Math.max(...coords.map(([x]) => x));
  const rows = Math.max(...coords.map(([, y]) => y));
  const w = count === 1 ? bound(width * .61, 168, 258)
    : count === 3 ? (compact ? 162 : bound((width - 90) / 3, 184, 224))
    : compact ? 142 : bound(width * .15, 156, 178);
  const h = w * cardRatio;
  const dx = w + (compact ? 18 : 28), dy = h + 48;
  const padding = compact ? 18 : 28;
  const canvasWidth = Math.max(width, columns * dx + w + padding * 2);
  const canvasHeight = Math.max(height, rows * dy + h + 28 + padding * 2);
  const anchors = coords.map(([x,y]) => ({
    x: (canvasWidth - columns * dx) / 2 + x * dx,
    y: (canvasHeight - rows * dy - 28) / 2 + y * dy,
    w, h, visible: true
  }));
  return {width: canvasWidth, height: canvasHeight, anchors, coords, columns, rows};
}
