import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseQuestion,interpret} from '../public/sandbox/src/reading.js';
import {spreads} from '../public/sandbox/src/spreads.js';
import {randomBelow,shuffle} from '../public/sandbox/src/session.js';
function data(name){return JSON.parse(readFileSync(new URL('../public/sandbox/data/'+name+'.json',import.meta.url)));}
const catalog=data('deck'),meanings=data('meanings').cards;
test('recognizes topic, negative states, intent and ambiguous or unknown questions',()=>{
  const ctx=parseQuestion('最近找实习一直不顺利，我应该怎么调整？');
  assert.deepEqual([ctx.domain,ctx.intent,ctx.signal],['career','advice','受阻']);
  assert.equal(parseQuestion('我不想工作').signal,'意愿');
  assert.equal(parseQuestion('我没有工作').signal,'空档');
  assert.equal(parseQuestion('朋友和同事').domain,'general');
  assert.equal(parseQuestion('明天有雨吗').domain,'general');
});
test('all 156 sides carry individual meaning, challenge, advice and searchable evidence',()=>{
  const cores=new Set();
  for(const c of catalog)for(const dir of ['upright','reversed']){
    const record=meanings[c.id],side=record[dir];
    assert.ok(record[dir+'_keywords'].length&&side.themes.length);
    for(const field of ['core','challenge','advice'])assert.ok(side[field]?.length>=6,c.id+' '+field);
    cores.add(side.core);
  }
  assert.equal(cores.size,156);
});
test('a real spread produces reproducible contextual relationships and role-aware advice',()=>{
  const cards=['MA09','WA10','PE08'].map(id=>({...catalog.find(c=>c.id===id),reversed:false}));
  const args=['实习不顺，我应该怎么调整？',cards,spreads.guidance,meanings];
  const result=interpret(...args);
  assert.deepEqual(result,interpret(...args));assert.equal(result.rows[1].text,meanings.WA10.upright.challenge);
  assert.equal(result.rows[2].text,meanings.PE08.upright.advice);
  assert.ok(result.relations.some(s=>s.includes('权杖十')&&s.includes('星币八')));
  args[1]=cards.map(c=>({...c,reversed:true}));
  assert.equal(interpret(...args).rows[0].text,meanings.MA09.reversed.core);
});

test('mixed-topic prompts and seeded draws keep each chapter and its cross-card evidence on topic', () => {
  const prompts = [
    ['期末几门课都要考试，复习时间怎么分配？', 'study', 'revision'],
    ['和朋友一起复习期末考试该安排哪些练习？', 'study', 'revision'],
    ['我想找实习，投递简历没回音。', 'career', 'jobSearch'],
    ['两个岗位，职业方向应该选哪一个？', 'career', 'careerChoice'],
    ['我和伴侣冷战之后想重新开口', 'relationship', 'reconnect'],
    ['两种方案要怎么取舍？', 'choice', 'choice'],
    ['想养成能坚持的习惯', 'growth', 'growth'],
    ['工作和感情', 'general', 'general'], ['', 'general', 'general']
  ];
  let state = 41;
  function word() {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state;
  }
  for (const config of Object.values(spreads)) {
    const draw = shuffle(catalog, true, bound => randomBelow(bound, word)).slice(0,config.positions.length);
    for (const [q,domain,focus] of prompts) {
      const r = interpret(q, draw, config, meanings);
      assert.deepEqual([r.context.domain,r.context.focus], [domain,focus]);
      const narrative = r.synthesis.filter(b => b.type === 'sequence').map(b => b.text).join('');
      for (const row of r.rows) {
        const note = row.side.applications[domain];
        assert.ok(narrative.includes(note?.focus || row.side.hinge));
        const text = (r.context.jobSearch && row.side.jobSearch) || note?.text || row.text;
        assert.ok(row.blocks.at(-1).text.includes(text));
      }
      if (domain === 'study') assert.doesNotMatch(r.relations.join(''), /伴侣|面试|投递|同一段关系/);
      if (domain === 'general') assert.ok(!r.synthesis.some(b => b.type === 'question'));
    }
  }
});
