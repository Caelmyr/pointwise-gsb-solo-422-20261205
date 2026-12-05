import assert from 'node:assert/strict';
import {test} from 'node:test';
import {BLOCK, LINERS, materialCells, OUTLET, part, START} from '../src/stock.mjs';
import {moveFootprint} from '../src/slide.mjs';
import {contact, section} from '../src/profile.mjs';
import {atOutlet, fit, issue, push} from '../src/work.mjs';
import {fitRing, ringOptions, ringShape} from '../src/gauge.mjs';
import {apply, createShift, ledger, reopen, save} from '../src/session.mjs';

const north='UURRRRRRRDD', south='DDRRRRRRRUU';
const draw = (steps,job=fit('MD-01')) => [...steps].reduce(push,job);
const signed = (steps=north) => issue(draw(steps),'proof');
const pair = (id,profile) => [0,1].map(seat=>fitRing(profile,id,seat).through);
const load = () => apply(createShift('test-shift'),{kind:'load',serial:'MD-01'});
const sessionDraw = (moves,shift=load()) => [...moves].reduce((state,direction)=>apply(state,{kind:'push',direction}),shift);

test('stock | four original marks translate rigidly from the true inlet',()=>{
  assert.deepEqual(materialCells(START,part('MD-01')).map(({mark,x,y})=>[mark,x,y]),[['A',0,2],['B',1,2],['C',0,3],['D',1,3]]);
});
test('stock | stock and shape identities remain independent',()=>{
  const original=part('MD-01');original.pads[0].x=9;
  assert.equal(part('MD-02').pads[0].x,0);assert.equal(part('MD-02').serial,'MD-02');
});
test('stock | the core and the exterior liners have exact original coordinates',()=>{
  assert.deepEqual(BLOCK,[[3,2],[4,2],[5,2],[3,3],[4,3],[5,3]]);
  assert.deepEqual(Object.values(LINERS).map(({x,y})=>[x,y]),[[4,-1],[4,6]]);
});
test('stock | outlet is the complete pad footprint in the far column',()=>{
  assert.deepEqual(materialCells(OUTLET,part('MD-01')).map(({x,y})=>[x,y]),[[7,2],[8,2],[7,3],[8,3]]);
});
test('stock | invalid serials cannot replace cast identity',()=>{
  assert.throws(()=>part('MD'),/serial/);assert.throws(()=>part('MD-0x'),/serial/);
});

test('slide | an empty anchor can still drag its right half into the central core',()=>{
  const sweep=moveFootprint([1,2],part('MD-01'),'R');
  assert.deepEqual(sweep.next,[2,2]);assert.deepEqual(sweep.obstruction,{mark:'B',x:3,y:2});
});
test('slide | border prevents the entire cast leaving the bed',()=>{
  assert.equal(moveFootprint([0,0],part('MD-01'),'U').obstruction.y,-1);
  assert.equal(moveFootprint([7,4],part('MD-01'),'R').obstruction.x,9);
});
test('slide | old and new footprints are explicit during a horizontal rub',()=>{
  const sweep=moveFootprint([3,0],part('MD-01'),'R');
  assert.equal(sweep.before[1].x,4);assert.equal(sweep.after[0].x,4);assert.equal(sweep.obstruction,undefined);
});
test('slide | neither a diagonal nor an unrecognized label is a move',()=>{
  assert.throws(()=>moveFootprint(START,part('MD-01'),'UR'));
});
test('slide | top and bottom aisles each fit both rows',()=>{
  const piece=part('MD-01'); assert.equal(moveFootprint([2,0],piece,'R').obstruction,undefined);
  assert.equal(moveFootprint([2,4],piece,'R').obstruction,undefined);
});

test('profile | upper rub adds real quarter cells only on top original pads',()=>{
  const job=draw(north);
  assert.deepEqual(job.workPart.edges.map(({pad,face})=>pad+face).sort(),['AN','BN']);
  assert.deepEqual(section(job.workPart).filter(([,y])=>y===-1),[[5,-1],[6,-1],[1,-1],[2,-1]]);
});
test('profile | south rub remains attached to C and D at the exit',()=>{
  const job=draw(south);assert.deepEqual(job.anchor,OUTLET);
  assert.deepEqual(job.workPart.edges.map(({pad,face})=>pad+face).sort(),['CS','DS']);
  assert.equal(section(job.workPart).filter(([,y])=>y===8).length,4);
});
test('profile | a vertical stroke at the liner produces no sideways rub',()=>{
  const piece=part('MD-01'); const sweep=moveFootprint([3,1],piece,'U');
  assert.deepEqual(contact(sweep,piece).traces,[]);
});
test('profile | model emits contacts repeatedly but the physical ridge is single layer',()=>{
  const job=draw('UURRRR'); const again=push(job,'L');
  assert.equal(again.steps.at(-1).traces.length,2);
  assert.equal(again.workPart.edges.length,2);assert.equal(section(again.workPart).length,68);
});
test('profile | the unordered face history never creates two copies of a quarter cell',()=>{
  const dots=section(draw(north).workPart); assert.equal(new Set(dots.map(cell=>cell.join(','))).size,68);
});

test('work | reaching the outlet column at the wrong height cannot sign',()=>{
  const job=draw(north.slice(0,-2));assert.deepEqual(job.anchor,[7,0]);assert.equal(atOutlet(job),false);
  assert.throws(()=>issue(job,'proof'),/whole part/);
});
test('work | a blocked move is atomic and does not use the allowance',()=>{
  const job=draw('R'); assert.throws(()=>push(job,'R'),/B is blocked at \(3, 2\)/);
  assert.equal(job.steps.length,1); assert.equal(job.workPart.edges.length,0);
});
test('work | both real eleven-step draws can sign at the exact outlet',()=>{
  assert.equal(signed().receipt.steps.length,11);assert.deepEqual(signed(south).receipt.anchor,OUTLET);
});
test('work | the cap prevents a twelve-step rescue from the upper path',()=>{
  const job=draw('UURRRRLRRRR');assert.equal(job.steps.length,11);
  assert.throws(()=>push(job,'D'),/allowance/);
});
test('work | a signed snapshot owns its own material and trace arrays',()=>{
  const job=signed();assert.notEqual(job.receipt.workPart,job.workPart);assert.notEqual(job.receipt.steps,job.steps);
  assert.throws(()=>push(job,'L'),/outlet/);assert.throws(()=>issue(job,'twice'),/already/);
});

test('gauge | opposite original ridge profiles fit different original entries',()=>{
  assert.deepEqual(pair('upper',signed().receipt.profile),[true,false]);
  assert.deepEqual(pair('lower',signed(south).receipt.profile),[false,true]);
  assert.deepEqual(pair('upper',signed(south).receipt.profile),[false,false]);
});
test('gauge | split upper rings each fit the north cast at incompatible seats',()=>{
  const profile=signed().receipt.profile;
  assert.deepEqual(pair('upper',profile),[true,false]);
  assert.deepEqual(pair('split-exit',profile),[false,true]);
});
test('gauge | a plain ring cannot clear either ridge but clears a bare profile',()=>{
  assert.deepEqual(pair('plain',signed().receipt.profile),[false,false]);
  assert.deepEqual(pair('plain',section(part('MD-01'))),[true,true]);
});
test('gauge | a wide original ring holds a fixed matched entrance seat',()=>{
  const profile=signed(south).receipt.profile; assert.deepEqual(pair('wide-lower',profile),[true,true]);
  assert.equal(fitRing(profile,'lower',1).through,true);
});
test('gauge | explicit original points identify the blocked ridge and invalid keys',()=>{
  const blocked=fitRing(signed().receipt.profile,'plain',0).blocked.sort((a,b)=>a[0]-b[0]);
  assert.deepEqual(blocked,[[1,-1],[2,-1],[5,-1],[6,-1]]);
  assert.equal(ringShape('plain').length,80);assert.equal(ringOptions().length,6);
  assert.throws(()=>fitRing([], 'plain', 2));assert.throws(()=>ringShape('mock'));
});

test('session | partial job reopens with actual original ridge and next motion',()=>{
  const partial=sessionDraw('UURRRR');const opened=reopen(save(partial));assert.deepEqual(opened,partial);
  assert.equal(opened.job.workPart.edges.length,2);assert.equal(sessionDraw(north.slice(6),opened).job.steps.length,11);
});
test('session | original valid and failed ring tests survive replacement stock',()=>{
  const drawn=apply(sessionDraw(north),{kind:'sign'});
  const one=apply(drawn,{kind:'ring',ring:'upper',seat:0});
  const two=apply(one,{kind:'ring',ring:'split-exit',seat:0});
  const replacement=reopen(save(apply(two,{kind:'load',serial:'MD-02'})));
  assert.equal(replacement.job.workPart.serial,'MD-02');assert.deepEqual(replacement.pieces,two.pieces);
});
test('session | ring checks will never adopt a preview-only job',()=>{
  assert.throws(()=>apply(sessionDraw(north),{kind:'ring',ring:'upper',seat:0}),/Sign/);
});
test('session | ledger prints real liner contacts and precise keyed seats',()=>{
  const shift=apply(apply(sessionDraw(north),{kind:'sign'}),{kind:'ring',ring:'upper',seat:0});
  const log=ledger(shift.pieces[0]);assert.match(log,/B\/N/);assert.match(log,/ring,1,,,,,upper,0,true/);
});
test('session | damaged files and invented signed movement fail through actual replay',()=>{
  const encoded=JSON.parse(save(load()));encoded.events.push({kind:'push',direction:'L'});
  assert.throws(()=>reopen(JSON.stringify(encoded)),/blocked/);assert.throws(()=>reopen('{}'),/original/);
});
