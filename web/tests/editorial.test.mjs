import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {interpret} from '../public/sandbox/src/reading.js';
import {spreads} from '../public/sandbox/src/spreads.js';
const read=name=>JSON.parse(readFileSync(new URL('../public/sandbox/data/'+name+'.json',import.meta.url)));
const deck=read('deck'), {cards}=read('meanings');
function reading(question,ids,spread='guidance'){
  return interpret(question,ids.map(key=>({...deck.find(c=>c.id===key.replace('-','')),reversed:key.startsWith('-')})),spreads[spread],cards);
}
test('pilot connects a lamp, rescue beams and workshop feedback in order',()=>{
  const r=reading('实习投递不顺，应该先修改项目吗？',['MA09','WA10','PE08']);
  assert.match(r.rows[0].side.essay,/墨峰/);
  assert.match(r.rows[1].blocks.find(b=>b.type==='orientation').text,/撤离点/);
  assert.match(r.rows[2].blocks.find(b=>b.type==='application').text,/修改前后/);
  assert.deepEqual(r.synthesis[0].cardIds,['MA09','WA10','PE08']);
  assert.match(r.synthesis[0].text,/方向.*负担.*手艺/);
  assert.doesNotMatch(reading('', ['-MA09','WA10','PE08']).synthesis[0].text,/墨峰|交验/);
});
test('study, relationship and choice use different evidence for the same cards',()=>{
  for(const [q,domain,terms] of [['复习进度太慢','study',/学习|练习|笔记|作业/],['怎么和伴侣沟通','relationship',/双方|关系|对方|沟通|对话/],['两个方案选哪个','choice',/条件|期限|选项|方案/]]){
    const r=reading(q,['PE03','PE07','PE08']);
    assert.equal(r.context.domain,domain);
    const examples=r.rows.flatMap(x=>x.blocks.filter(b=>b.type==='scenario'));
    assert.ok(examples.some(b=>terms.test(b.text))||r.synthesis.some(b=>terms.test(b.text)));
    assert.ok(r.synthesis.some(b=>b.type==='family'&&b.evidence.includes('pentacles')));
  }
});
test('a reversal can imply recovery, unknown questions never invent a domain',()=>{
  const r=reading('云的颜色',['-SW03'],'one');
  assert.equal(r.context.domain,'general');assert.equal(r.rows[0].side,cards.SW03.reversed);
  assert.match(r.rows[0].side.essay,/伤口|恢复/);
  assert.ok(!r.rows[0].blocks.some(b=>b.type==='application'||b.type==='scenario'));
});
test('contradictory themes and major arcana have traceable independent evidence',()=>{
  const r=reading('', ['MA15','MA00','MA09']);
  assert.ok(r.synthesis.some(b=>b.type==='contrast'&&b.cardIds.length===2));
  assert.ok(r.synthesis.some(b=>b.type==='family'&&b.cardIds.length===3&&b.evidence.includes('major')));
});
