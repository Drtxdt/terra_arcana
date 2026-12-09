// Replay six recorded draws through the same static engine used by the reader.
import {readFileSync, writeFileSync} from 'node:fs';
import {interpret} from '../web/public/sandbox/src/reading.js';
import {spreads} from '../web/public/sandbox/src/spreads.js';
import {copy} from '../web/public/sandbox/data/copy.js';

const data = name => JSON.parse(readFileSync(new URL('../web/public/sandbox/data/' + name + '.json', import.meta.url)));
const deck = data('deck'), book = data('meanings');
const examples = [
  ['学业', '学期快结束了，复习时间该怎样分配？', 'time', '-WA05 -CU10 -SWG'],
  ['职业', '找实习一直没回音，下一周该怎样准备？', 'guidance', '-WA05 -SW07 SW10'],
  ['感情', '我跟朋友最近沟通很少，怎样重新开口？', 'relationship', 'PE08 -CU04 PE09'],
  ['选择', '选留在原地还是搬去新的城市，怎么比较这两个方案？', 'decision', 'WA08 PE03 SW10 SWG SW04'],
  ['无明确主题', '', 'time', '-CU09 PE04 MA14'],
  ['成长与多张逆位', '想养成能坚持的习惯，可以从哪里开始？', 'guidance', 'PEG -WA01 -SWP']
];
const sections = ['# 六局解读校样',
  '以下牌号和朝向来自六次牌桌洗牌的抽取记录。重放同一组牌会得到同一篇解读。正文依照网站的概览与章节顺序排列。'];
for (const [topic, question, id, log] of examples) {
  const spread = spreads[id];
  const cards = log.split(' ').map(key => ({
    ...deck.find(c => c.id === key.replace('-', '')), reversed:key.startsWith('-')
  }));
  const result = interpret(question, cards, spread, book.cards);
  sections.push('## ' + topic + ' · ' + spread.name, question || '本局未填写问题。', '抽牌记录　' + log,
    '### ' + copy.reader.overview, ...result.synthesis.map(b => b.text));
  for (const row of result.rows) {
    sections.push('### ' + row.position.label + ' · ' + row.card.title + ' · ' + row.card.operator + '（' + copy.reader[row.dir] + '）',
      ...row.blocks.map(b => b.text), '传统象征见本牌资料页。[Tarovia 单牌出处](' + row.record.modern.url + ')');
  }
}
const {waite, starTarot, tarovia} = book.sources;
sections.push('## 资料署名', '泰拉构图、牌位解读及问题情境由本作编辑撰写。韦特英文原典和两份公开资料的摘录、映射与许可随牌收录。'
  + ' [' + waite.label + '](' + waite.url + ') · [' + starTarot.label + '](' + starTarot.url + ') · ['
  + tarovia.label + '](' + tarovia.url + ') · [CC BY 4.0](' + tarovia.license + ')');
writeFileSync(new URL('../docs/reading-samples.md', import.meta.url), sections.join('\n\n') + '\n');
