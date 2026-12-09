import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {interpret} from '../public/sandbox/src/reading.js';
import {spreads} from '../public/sandbox/src/spreads.js';
const read = name => JSON.parse(readFileSync(new URL('../public/sandbox/data/' + name + '.json', import.meta.url)));
const deck = read('deck'), {cards} = read('meanings');
function reading(question, ids, spread='guidance') {
  return interpret(question, ids.map(key => ({...deck.find(c => c.id === key.replace('-','')), reversed:key.startsWith('-')})), spreads[spread], cards);
}

test('the same role-based sequence works across topics, substitutions and reversals', () => {
  const ids = ['MA09','WA10','PE08'];
  const original = reading('找实习投递不顺，怎么调整？', ids);
  const sequence = r => r.synthesis.find(b => b.type === 'sequence');
  assert.deepEqual(sequence(original).cardIds, ids);
  assert.match(original.rows[2].blocks.at(-1).text, /修改前后/);
  for (const replacement of ['-WA10','-CU06','MA14']) {
    const changed = reading('怎么和伴侣沟通？', ['MA09',replacement,'PE08']);
    assert.ok(sequence(changed).text.includes(changed.rows[1].side.applications.relationship.focus));
    assert.ok(!sequence(changed).text.includes(original.rows[1].side.applications.career.focus));
    assert.ok(changed.rows.every(r => r.blocks.at(-1).text.includes(r.side.applications.relationship.text)));
    assert.doesNotMatch(changed.relations.join(''), /简历|面试|投递/);
  }
});

test('the exam-time reading connects conflicting demands, equal shares and inflexible rules', () => {
  const r = reading('学期快结束了，复习时间该怎样分配？', ['-WA05','-CU10','-SWG'], 'time');
  assert.equal(r.context.focus, 'revision');
  assert.match(r.rows[0].blocks.at(-1).text, /几门课/);
  assert.match(r.rows[1].blocks.at(-1).text, /平均切开/);
  assert.match(r.rows[2].blocks.at(-1).text, /重做几道错题/);
  assert.doesNotMatch(r.relations.join(''), /靠近|同一段关系|彼此的立场|伴侣/);
  for (const row of r.rows) assert.ok(r.relations.some(text => text.includes(row.card.title)));
});

test('all 156 orientations have distinct authored applications for each subject', () => {
  const fields = ['study','career','relationship','choice','growth'];
  for (const field of fields) {
    const notes = Object.values(cards).flatMap(c => [c.upright.applications[field].text, c.reversed.applications[field].text]);
    assert.equal(new Set(notes).size, 156);
    assert.ok(notes.every(note => note.trim().length));
  }
  const r = reading('云的颜色', ['-SW03'], 'one');
  assert.equal(r.context.domain, 'general');
  assert.match(r.rows[0].blocks[1].text, /恢复/);
  assert.equal(r.rows[0].blocks.at(-1).evidence.at(-1), 'reversed.core');
});

test('the overview follows every position in each spread and cites independent family evidence', () => {
  for (const spread of Object.values(spreads)) {
    const sample = deck.slice(0,spread.positions.length).map((c,i) => ({...c,reversed:i%2 === 0}));
    const r = interpret('',sample,spread,cards);
    const ids = new Set(r.synthesis.filter(b => b.type === 'sequence').flatMap(b => b.cardIds));
    assert.deepEqual(ids, new Set(sample.map(c => c.id)));
    assert.doesNotMatch(r.relations.join(''), /undefined|\{\w+\}/);
    if (sample.length > 1) assert.ok(r.synthesis.some(b => b.type === 'family' && b.evidence.includes('major')));
  }
});
