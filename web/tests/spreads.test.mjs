import test from 'node:test';
import assert from 'node:assert/strict';
import {spreads,layoutSlots} from '../public/sandbox/src/spreads.js';
test('every spread has unique semantic positions fitting the table',()=>{
 for(const config of Object.values(spreads)){
   assert.equal(new Set(config.positions.map(p=>p.id)).size,config.positions.length);
   for(const width of [296,366,1100])for(const full of [true,false]){
     for(const p of layoutSlots(config,width,408,full)){
       assert.ok(p.w>0&&p.x-p.w/2>=0&&p.x+p.w/2<=width&&p.y-p.h/2>=0&&p.y+p.h/2<=408);
     }
   }
 }
});
