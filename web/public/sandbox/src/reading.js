import {copy} from '../data/copy.js';

const domains = {
  career: /实习|投递|简历|求职|面试|职场|工作|同事|辞职|转岗/g,
  study: /考试|考研|学业|复习|学习|课程|作业/g,
  relationship: /感情|恋爱|伴侣|分手|恋人|朋友|沟通|复合/g,
  choice: /选择|方案|取舍|选哪|二选一/g,
  growth: /成长|自我|习惯|方向感|目标/g
};
const states = [
  ['unwilling', /不想(?:去)?工作|不想上班/], ['seeking', /没有工作|没工作|失业/],
  ['blocked', /(求职|实习|面试|工作|投递).{0,10}(不顺|受阻|碰壁|没回应|失败)/]
];
export function parseQuestion(question='') {
  const scores = Object.entries(domains).map(([key,pattern])=>[key,[...question.matchAll(pattern)].length])
    .sort((a,b)=>b[1]-a[1]);
  const domain = scores[0][1]>scores[1][1] ? scores[0][0] : 'general';
  const state = states.find(([,pattern])=>pattern.test(question));
  const intent = /怎么|怎样|如何|应该|建议|调整/.test(question)?'advice':
    /哪个|哪种|要不要|是否|二选一|还是/.test(question)?'compare':'reflect';
  const jobSearch=domain==='career'&&/找实习|投递|求职|投简历|找工作/.test(question);
  return {domain,intent,jobSearch,label:copy.domainLabels[domain],signal:state?copy.signalLabels[state[0]]:''};
}
// Only use a contemporary example when its heading actually names the question's domain.
const scenarioTopics={
  study:/学习|学业|课堂|考试|课业|作业/,
  career:/工作|事业|项目|求职|团队|职业|职场/,
  relationship:/关系|家庭|伴侣|感情|友谊|谈话|朋友/,
  choice:/选择|取舍|决定|决策/,growth:/习惯|成长|自我/
};
const angles={obstacle:'challenge',cost:'challenge',hope:'challenge',advice:'advice',next:'advice',supply:'advice',ally:'advice'};
export const format=(template,values)=>template.replace(/\{(\w+)\}/g,(_,key)=>values[key]);
function block(type,text,rows,evidence){
  return {type,text,cardIds:rows.map(r=>r.card.id),evidence};
}
function joinCards(rows,context){
  if(rows.length<2)return [];
  const words=copy.relations, result=[];
  const first=rows.find(r=>r.position.id==='obstacle')||rows[0];
  const last=rows.find(r=>r.position.id==='advice')||rows.at(-1);
  const path=rows.map(r=>[r.card.id,r.dir,r.position.id].join('/')).join(',');
  if(path==='MA09/upright/present,WA10/upright/obstacle,PE08/upright/advice'){
    result.push(block('sequence',words.pilot,rows,['terra','essay']));
    if(context.domain==='career')result.push(block('application',words.careerPilot,rows,['career']));
    return result;
  }
  for(const [pair,body] of Object.entries(words.contrast)){
    const [a,b]=pair.split('/');
    const left=rows.find(r=>r.side.themes.includes(a));
    const right=rows.find(r=>r!==left&&r.side.themes.includes(b));
    if(left&&right){
      result.push(block('contrast',format(words.pair,{first:left.card.title,last:right.card.title,body}),[left,right],[a,b]));
      break;
    }
  }
  for(const [arcana,text] of Object.entries(words.suits)){
    const same=rows.filter(r=>r.arcana===arcana);
    if(same.length>=2&&same.length>=rows.length/2)result.push(block('family',text,same,[arcana]));
  }
  if(!result.length||first.position.id==='obstacle'){
    const template=first.position.id==='obstacle'?words.transition:words.thread;
    result.push(block('sequence',format(template,{first:first.card.title,last:last.card.title,
      firstKey:first.keywords[0],lastKey:last.keywords[0],action:last.side.advice}),[first,last],['keywords','advice']));
  }
  return result;
}
export function interpret(question,cards,spread,meanings){
  const context=parseQuestion(question);
  const rows=cards.map((card,i)=>{
    const position=spread.positions[i],record=meanings[card.id],dir=card.reversed?'reversed':'upright';
    const side=record[dir],angle=angles[position.id]||'core';
    const row={card,position,dir,side,record,arcana:record.arcana,keywords:record[dir+'_keywords'],text:side[angle]};
    row.blocks=[block('terra',record.terra,[row],['terra']),block('orientation',side.essay,[row],[dir+'.essay']),
      block('position',row.text,[row],[position.id,dir+'.'+angle])];
    if(record.imageReading)row.blocks.unshift(block('image',record.imageReading,[row],['tarovia','core']));
    const topic=context.jobSearch&&side.jobSearch?'jobSearch':context.domain;
    if(side[topic])row.blocks.push(block('application',side[topic],[row],[dir+'.'+topic]));
    else {
      const pattern=context.jobSearch?null:scenarioTopics[context.domain];
      const example=record.modern.contexts.find(c=>pattern?.test(c.heading));
      if(example)row.blocks.push(block('scenario',example.text,[row],['tarovia',example.heading]));
    }
    return row;
  });
  const synthesis=joinCards(rows,context);
  const anchor=rows.find(r=>r.position.id==='advice')||rows.at(-1);
  const options=context.jobSearch?copy.jobSearch:copy.applications[context.domain];
  if(anchor&&options&&!rows.some(r=>r.blocks.some(b=>b.type==='application'))){
    const theme=anchor.side.themes.find(t=>options[t])||'default';
    synthesis.push(block('application',options[theme],[anchor],[context.domain,theme]));
  }
  return {context,rows,synthesis,relations:synthesis.map(b=>b.text)};
}
