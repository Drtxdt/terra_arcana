const roles = {
  focus:['核心','今天值得留意的主题'], past:['过去','仍在影响当下的经历'], present:['现在','目前可观察到的状况'],
  future:['可能走向','沿当前方向值得留意的变化'], obstacle:['阻碍','推进过程中遇到的摩擦'], advice:['建议','此刻可以尝试的行动'],
  self:['自己','你在关系中表达的需要'], other:['对方','值得向对方求证的视角'], bond:['关系','双方互动的模式'],
  a:['方案 A','第一种选择需要的条件'], b:['方案 B','第二种选择需要的条件'], cost:['代价','需要承担的取舍'],
  start:['起点','手中已有的条件'], supply:['补给','可以调用的资源'], ally:['同行者','可以寻求的支持'], next:['下一步','近期可执行的一步'], end:['目的地','想要靠近的方向'],
  under:['潜在影响','尚未充分留意的因素'], outside:['外部环境','周围条件与他人的影响'], aim:['目标','你想要实现的目标'],
  stance:['自身立场','你如何回应这件事'], hope:['期待与顾虑','同时存在的愿望与担忧'], outcome:['发展趋势','结合前面九个牌位，观察当前选择可能带来的走向']
};
const line3=[[0,0],[1,0],[2,0]];
function spread(name, ids, points, mobile=points) {
  return {name, positions:ids.split(' ').map((id,i)=>({id,label:roles[id][0],meaning:roles[id][1],point:points[i],mobile:mobile[i]}))};
}
export const spreads={
  one:spread('单张指引','focus',[[0,0]]),
  time:spread('过去 · 现在 · 未来','past present future',line3),
  guidance:spread('现状 · 阻碍 · 建议','present obstacle advice',line3),
  relationship:spread('自己 · 对方 · 关系','self other bond',line3),
  decision:spread('五张决策','present a b cost advice',[[1,0],[0,1],[2,1],[1,1],[1,2]]),
  route:spread('罗德岛航线','start obstacle supply ally next end',[[0,0],[1,.25],[2,0],[2,1.25],[1,1.5],[0,1.25]]),
  horseshoe:spread('七张马蹄铁','past present under obstacle outside advice future',[[0,0],[1,.65],[2,1.15],[3,1.4],[4,1.15],[5,.65],[6,0]],[[0,0],[0,1],[0,2],[1,2.35],[2,2],[2,1],[2,0]]),
  eight:spread('八张牌阵','past present under obstacle outside stance advice future',Array.from({length:8},(_,i)=>[i%4,Math.floor(i/4)])),
  celtic:spread('凯尔特十字','focus obstacle under past aim future stance outside hope outcome',[[1,1],[2,1],[1.5,2.5],[0,1],[1.5,0],[3,1],[4,3],[4,2],[4,1],[4,0]],[[1,1],[1,2],[1,3],[0,1.5],[1,0],[2,1.5],[3,3],[3,2],[3,1],[3,0]])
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
