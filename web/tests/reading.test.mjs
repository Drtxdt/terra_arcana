import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseQuestion,interpret} from '../public/sandbox/src/reading.js';
import {spreads} from '../public/sandbox/src/spreads.js';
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
