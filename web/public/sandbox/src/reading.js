const domains=[
  ['career','工作',/实习|投递|简历|求职|面试|职场|工作|同事|辞职|转岗/g,'找一件最近发生的工作或求职小事，看看哪些环节由你决定。'],
  ['study','学习',/考试|考研|学业|复习|学习|课程|作业/g,'选一道题或一次学习经历，把已经掌握的部分和仍需练习的部分写下来。'],
  ['relationship','关系',/感情|恋爱|伴侣|分手|恋人|朋友|沟通|复合/g,'回想一次具体对话，分开记录对方说过的话和你对它的理解。'],
  ['choice','选择',/选择|方案|取舍|选哪|二选一/g,'写下两个选项各自的代价，再标出你最在意的条件。'],
  ['growth','个人成长',/成长|自我|习惯|方向感|目标/g,'回想最近一次做出不同选择的时刻，从那里寻找可以重复的小改变。']
];
const signals=[
  [/不想(?:去)?工作|不想上班/,'意愿','可以先分清，你想避开的是哪项任务或哪种环境。'],
  [/没有工作|没工作|失业/,'空档','给下一步安排一个可承受的时间范围。'],
  [/(求职|实习|面试|工作|投递).{0,10}(不顺|受阻|碰壁|没回应|失败)/,'受阻','从最近一次受阻的经历中，找一个可以获得反馈的环节。']
];
export function parseQuestion(raw=''){
  const q=raw.trim();
  const matches=domains.map(([id,name,pattern,prompt])=>({id,name,prompt,score:[...q.matchAll(pattern)].length})).sort((a,b)=>b.score-a.score);
  const best=matches[0],matched=best.score>0&&best.score>matches[1].score;
  const signal=signals.find(([p])=>p.test(q));
  const intent=/怎么|怎样|如何|应该|建议|调整/.test(q)?'advice':/哪个|哪种|要不要|是否|二选一/.test(q)?'compare':'reflect';
  return {domain:matched?best.id:'general',label:matched?best.name:'通用',intent,
    signal:signal?.[1]??'',prompt:signal?.[2]??(matched?best.prompt:'想一件与你的问题有关的具体经历，用它核对下面的牌义。')};
}
const angles={
  obstacle:'challenge',cost:'challenge',hope:'challenge',advice:'advice',next:'advice',supply:'advice',ally:'advice'
};
const themes={reflection:'反思',action:'行动',constraint:'限制',freedom:'自主',connection:'联结',conflict:'分歧',recovery:'修复',change:'转变',stability:'稳定',craft:'练习'};
const reflections={
  past:'回看一件已经发生的事，哪段经验延续到了现在？',present:'今天有哪些细节能印证这层含义？',future:'如果照现在的做法走下去，哪些信号值得继续观察？',
  self:'你最想让对方了解哪一点？',other:'把这点作为一个可以向对方求证的问题。',bond:'想想这种模式怎样在两次互动之间重复。',
  a:'若走第一条路，哪些条件已经具备？',b:'若走第二条路，你愿意为它留出什么？',cost:'这一取舍需要投入多少时间和精力？',
  stance:'你目前有哪些选择余地？',hope:'你期待的结果和担心的结果，各有什么依据？'
};
const contextBridges={
  career:'放回工作情境，可以在哪一项任务或一次沟通中验证这个线索？',
  study:'下一次学习时，可以通过哪项小练习观察变化？',
  relationship:'下一次交谈时，可以怎样开口，听到对方自己的说法？',
  choice:'用同一个条件重新比较两个选项，哪一处取舍更清楚了？',
  growth:'回到最近的生活记录，哪一个小习惯值得试着改变？'
};
const suitNames={cups:'情感与关系',wands:'意愿与行动',swords:'判断与表达',pentacles:'资源与实践'};
export function interpret(question,cards,config,meanings){
  const context=parseQuestion(question);
  const rows=cards.map((card,i)=>{
    const position=config.positions[i],dir=card.reversed?'reversed':'upright',record=meanings[card.id];
    const side=record[dir],angle=angles[position.id]||'core';
    return {card,position,dir,side,keywords:record[dir+'_keywords'],arcana:record.arcana,text:side[angle],reflection:reflections[position.id]||''};
  });
  const relations=[];
  const findTheme=t=>rows.find(r=>r.side.themes.includes(t));
  for(const [a,b] of [['constraint','freedom'],['action','reflection'],['change','stability'],['connection','conflict']]){
    const x=findTheme(a),y=rows.find(r=>r!==x&&r.side.themes.includes(b));
    if(x&&y){relations.push('「'+x.card.title+'」带出'+themes[a]+'，「'+y.card.title+'」带出'+themes[b]+'。把两张牌放在一起看，你眼下更需要给哪一边留些空间？');break;}
  }
  for(const theme of Object.keys(themes)){
    const same=rows.filter(r=>r.side.themes.includes(theme));
    if(same.length>1){relations.push('从「'+same[0].position.label+'」到「'+same[1].position.label+'」，两处都出现了'+themes[theme]+'的线索。可以回到这两个牌位，看看同一个主题如何影响不同环节。');break;}
  }
  const obstacle=rows.find(r=>r.position.id==='obstacle'),advice=rows.find(r=>r.position.id==='advice'||r.position.id==='next');
  if(obstacle&&advice)relations.push('面对「'+obstacle.card.title+'」提示的'+obstacle.keywords[0]+'，可以试着从「'+advice.card.title+'」的'+advice.keywords[0]+'入手。');
  const groups=Object.keys(suitNames).concat('major').map(id=>[id,rows.filter(r=>r.arcana===id)]).sort((a,b)=>b[1].length-a[1].length);
  const [id,group]=groups[0];
  if(group.length>=2&&group.length>=rows.length/2)relations.push(group.length+' 张'+(id==='major'?'大阿尔卡那将注意力带向较长期的选择。':'同花色牌共同指向'+suitNames[id]+'，这个角度值得单独回顾。'));
  if(rows.length>1&&!relations.length)relations.push('从「'+rows[0].card.title+'」的'+rows[0].keywords[0]+'读到「'+rows.at(-1).card.title+'」的'+rows.at(-1).keywords[0]+'，哪一个更贴近你能观察到的事实？');
  const last=rows.find(r=>r.position.id==='advice')||rows.at(-1);
  const bridge=contextBridges[context.domain];
  if(bridge)relations.push('带着「'+last.card.title+'」的'+last.keywords[0]+'再看你的问题。'+bridge);
  return {context,rows,relations};
}
