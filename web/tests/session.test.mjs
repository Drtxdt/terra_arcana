import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBelow,shuffle,takeCard} from '../public/sandbox/src/session.js';
const catalog=JSON.parse(readFileSync(new URL('../public/sandbox/data/deck.json',import.meta.url)));
test('78 real positions, independent flags, input unchanged',()=>{
  for(const bit of [0,1]){
    const bounds=[];
    const deck=shuffle(catalog,true,n=>{bounds.push(n);return bit});
    assert.deepEqual(bounds,[...Array.from({length:77},(_,i)=>78-i),...Array(78).fill(2)]);
    assert.ok(deck.every(c=>c.reversed===Boolean(bit)));
    const ids=new Set();
    while(deck.length){const i=Math.floor(deck.length/2), expected=deck[i];assert.equal(takeCard(deck,i),expected);ids.add(expected.id);}
    assert.equal(ids.size,78);assert.throws(()=>takeCard(deck,0),RangeError);
  }
  assert.equal(catalog.length,78);assert.ok(catalog.every(c=>!('reversed' in c)));
  assert.ok(shuffle(catalog,false).every(c=>!c.reversed));
  assert.throws(()=>shuffle([catalog[0],catalog[0]],true),/Duplicate/);
});
test('rejects out-of-range words before taking remainder',()=>{
  const words=[4294967295,5];assert.equal(randomBelow(3,()=>words.shift()),2);
  for(const n of [0,-1,0.5,2**32+1])assert.throws(()=>randomBelow(n),RangeError);
});
test('100000 independent orientations',()=>{
  let upright=0;
  for(let i=0;i<100000;){for(const c of shuffle(catalog,true)){if(i++===100000)break;if(!c.reversed)upright++;}}
  console.log('Upright in 100000:',upright);
  assert.ok(upright>=49000&&upright<=51000);
});
