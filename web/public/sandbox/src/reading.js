import {copy} from '../data/copy.js';

const subjectWords = {
  career: /实习|求职|投递|简历|面试|应聘|工作|上班|岗位|职业|事业|辞职|转岗|跳槽|同事|升职|项目交付/g,
  study: /考试|考研|备考|学业|复习|学习|学期|课程|作业|期末|错题|选课|读研|高考|论文/g,
  relationship: /感情|恋爱|伴侣|分手|恋人|朋友|友情|沟通|复合|相处|对象|婚姻|约会|表白|冷战/g,
  growth: /成长|自我|习惯|方向感|自律|拖延|目标|坚持|作息/g
};
const states = [
  ['unwilling', /不想(?:去)?工作|不想上班/], ['seeking', /没有工作|没工作|失业/],
  ['blocked', /(求职|实习|面试|工作|投递).{0,12}(不顺|受阻|碰壁|没回|失败)/]
];
export function parseQuestion(question = '') {
  const ranked = Object.entries(subjectWords)
    .map(([key, pattern]) => [key, [...question.matchAll(pattern)].length])
    .sort((a,b) => b[1] - a[1]);
  const compare = /选哪|哪个|哪种|要不要|是否|二选一|还是|取舍|选择|比较|方案/.test(question);
  let domain = ranked[0][1] > ranked[1][1] ? ranked[0][0] : 'general';
  if (!ranked[0][1] && compare) domain = 'choice';
  const intent = compare ? 'compare' : /怎么|怎样|如何|应该|建议|调整|分配/.test(question) ? 'advice' : 'reflect';
  const jobSearch = domain === 'career' && /找实习|投递|求职|找工作|面试|实习.{0,8}不顺/.test(question);
  const state = states.find(([, pattern]) => pattern.test(question))?.[0];
  let focus = domain;
  if (domain === 'study' && /复习|备考|期末/.test(question) && /时间|分配|安排|来不及|计划/.test(question)) focus = 'revision';
  else if (domain === 'relationship' && /重新|和好|复合|少联系|沟通很少/.test(question)) focus = 'reconnect';
  else if (intent === 'compare' && ['career','study'].includes(domain)) focus = domain + 'Choice';
  else if (jobSearch) focus = 'jobSearch';
  else if (domain === 'career' && state) focus = state;
  return {domain, intent, focus, jobSearch, label:copy.domainLabels[domain], signal:state ? copy.signalLabels[state] : ''};
}

const angles = {obstacle:'challenge',cost:'challenge',hope:'challenge',advice:'advice',next:'advice',supply:'advice',ally:'advice'};
export const format = (template, values) => template.replace(/\{(\w+)\}/g, (_,key) => values[key]);
function block(type, text, rows, evidence) {
  return {type, text, cardIds:rows.map(r => r.card.id), evidence};
}

function chapter(card, position, record, context) {
  const dir = card.reversed ? 'reversed' : 'upright';
  const side = record[dir], angle = angles[position.id] || 'core';
  const row = {card, position, record, side, dir, arcana:record.arcana, keywords:record[dir + '_keywords'], text:side[angle]};
  const tailored = context.jobSearch && side.jobSearch;
  const application = tailored || side.applications[context.domain]?.text;
  row.blocks = [
    block('terra', record.terra, [row], ['terra']),
    block('orientation', side.essay + side.limit, [row], [dir + '.essay', dir + '.limit']),
    block('position', copy.roleNotes[position.id] + (application || side[angle]), [row],
      [position.id, dir + '.' + (tailored ? 'jobSearch' : application ? 'applications.' + context.domain : angle)])
  ];
  return row;
}

function joinCards(rows, spread, context) {
  if (!rows.length) return [];
  const words = copy.relations;
  const result = [];
  const lead = words.leads[context.focus];
  if (lead) result.push(block('question', lead, [], [context.focus]));
  const byRole = new Map(rows.map(row => [row.position.id, row]));
  for (const [roles, template] of words.paths[spread.id] || []) {
    const sequence = roles.map(id => byRole.get(id));
    if (sequence.some(row => !row)) continue;
    const values = {};
    for (const row of sequence) {
      values[row.position.id] = row.card.title;
      values[row.position.id + 'Hinge'] = row.side.applications[context.domain]?.focus || row.side.hinge;
    }
    result.push(block('sequence', format(template, values), sequence, sequence.map(row =>
      context.domain === 'general' ? row.dir + '.hinge' : row.dir + '.applications.' + context.domain + '.focus')));
  }
  for (const [pair, topics] of Object.entries(words.pairs)) {
    const body = topics[context.domain];
    if (!body) continue;
    const [a,b] = pair.split('/');
    const left = rows.find(row => row.side.themes.includes(a) && rows.some(other => other !== row && other.side.themes.includes(b)));
    const right = rows.find(row => row !== left && row.side.themes.includes(b));
    if (left && right) {
      result.push(block('contrast', format(words.pairLead, {first:left.card.title, last:right.card.title}) + body,
        [left, right], [a, b, context.domain]));
      break;
    }
  }
  for (const [family, text] of Object.entries(words.suite)) {
    const related = rows.filter(row => row.arcana === family);
    if (related.length >= 2 && related.length > rows.length / 2) result.push(block('family', text, related, [family]));
  }
  return result;
}

export function interpret(question, cards, spread, meanings) {
  const context = parseQuestion(question);
  const rows = cards.map((card,i) => chapter(card, spread.positions[i], meanings[card.id], context));
  const synthesis = joinCards(rows, spread, context);
  return {context, rows, synthesis, relations:synthesis.map(b => b.text)};
}
