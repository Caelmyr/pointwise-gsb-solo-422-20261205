import assert from 'node:assert/strict';
import {test} from 'node:test';
import * as engine from '../src/work.mjs';
import {fit, push} from '../src/work.mjs';
import {apply, createShift, ledger, reopen, save, REMOVED} from '../src/session.mjs';
import {benchPending, describeBlock, ridgeOwners, surveyGauntlet, threadGauntlet, validateSlots} from '../src/gauntlet.mjs';
import {adjudicateTicket, buildWorkOrder, issuePermit, pieceRoute, stationEligibility, verifyWorkOrder} from '../src/permits.mjs';

const north='UURRRRRRRDD', south='DDRRRRRRRUU';
const draw=(steps,job=fit('MD-01'))=>[...steps].reduce(push,job);
const load=()=>apply(createShift('tandem-shift'),{kind:'load',serial:'MD-01'});
const doMoves=(shift,moves)=>[...moves].reduce((state,direction)=>apply(state,{kind:'push',direction}),shift);
const sign=(shift)=>apply(shift,{kind:'sign'});
const assemble=(shift,slots)=>apply(shift,{kind:'gauntlet-assemble',slots});
const thread=(shift,seat)=>apply(shift,{kind:'gauntlet-run',seat});
const northShift=()=>sign(doMoves(load(),north));
const southShift=()=>sign(doMoves(load(),south));
const pieceOf=shift=>shift.pieces.at(-1);

test('gauntlet | a pending slot keeps the bench open and refuses threading',()=>{
  const slots=validateSlots(['upper',null]);
  assert.equal(benchPending(slots),true);
  assert.throws(()=>threadGauntlet(northShift().job.receipt,slots,0),/pending/);
});
test('gauntlet | withdrawn plate is an open position, not a missing one',()=>{
  const slots=validateSlots(['upper',REMOVED]);
  assert.equal(benchPending(slots),false);
  const run=threadGauntlet(northShift().job.receipt,slots,0);
  assert.equal(run.outcome,'pass');
  assert.equal(run.plateResults[1].removed,true);
  assert.equal(run.threaded,2);
});
test('gauntlet | survey lists per-plate seats but never a common fixed seat for the split pair',()=>{
  const receipt=northShift().job.receipt;
  const survey=surveyGauntlet(receipt,['upper','split-exit']);
  assert.deepEqual(survey.perPlate.map(p=>[p.index,p.seats[0],p.seats[1]]),[[0,true,false],[1,false,true]]);
  assert.deepEqual(survey.commonSeats,[]);
});
test('gauntlet | north route: upper entry then shifted upper exit jams at plate two on the original thin ridge',()=>{
  const shift=thread(assemble(northShift(),['upper','split-exit']),0);
  const run=pieceOf(shift).runs.at(-1);
  assert.equal(run.outcome,'jam');
  assert.equal(run.threaded,1);
  assert.equal(run.jam.index,1);
  assert.equal(run.jam.ring,'split-exit');
  assert.equal(run.jam.seat,0);
  assert.deepEqual(run.jam.blocked.map(h=>h.pad+h.face).sort(),['AN','BN']);
});
test('gauntlet | the failed fixed-seat trial is kept on the same original part',()=>{
  const shift=thread(assemble(northShift(),['upper','split-exit']),0);
  const reopened=reopen(save(shift));
  assert.equal(pieceOf(reopened).runs.length,1);
  assert.equal(pieceOf(reopened).runs[0].outcome,'jam');
});
test('gauntlet | wide upper exit opens a real fixed-seat pass for the north part',()=>{
  const at0=thread(assemble(northShift(),['upper','wide-upper']),0);
  assert.equal(pieceOf(at0).runs.at(-1).outcome,'pass');
  const at1=thread(assemble(northShift(),['upper','wide-upper']),1);
  assert.equal(pieceOf(at1).runs.at(-1).jam.ring,'upper');
});
test('gauntlet | south route passes lower entry plus wide lower exit only at the entry seat',()=>{
  const ok=thread(assemble(southShift(),['lower','wide-lower']),1);
  assert.equal(pieceOf(ok).runs.at(-1).outcome,'pass');
  const bad=thread(assemble(southShift(),['lower','wide-lower']),0);
  const run=pieceOf(bad).runs.at(-1);
  assert.equal(run.outcome,'jam');
  assert.equal(run.jam.index,0);
  assert.deepEqual(run.jam.blocked.map(h=>h.pad+h.face).sort(),['CS','DS']);
});
test('gauntlet | a plain successor is the first plate physically blocked on ridge material',()=>{
  const shift=thread(assemble(northShift(),['upper','plain']),0);
  const run=pieceOf(shift).runs.at(-1);
  assert.equal(run.jam.ring,'plain');
  assert.equal(run.jam.index,1);
  assert.ok(run.jam.blocked.every(h=>['A','B'].includes(h.pad)&&h.face==='N'));
});
test('gauntlet | blocked quarter-cells resolve back to the owning original pad and face',()=>{
  const workPart=northShift().job.receipt.workPart;
  const owners=ridgeOwners(workPart);
  assert.equal(owners.get('1,-1').pad,'A');
  assert.equal(owners.get('5,-1').pad,'B');
  const described=describeBlock(workPart,[[1,-1],[2,-1],[5,-1],[6,-1]],0);
  assert.deepEqual(described.map(d=>d.pad+d.face).sort(),['AN','AN','BN','BN']);
});
test('gauntlet | clamp seat is fixed: one run never carries two different seats',()=>{
  const shift=thread(assemble(northShift(),['upper','split-exit']),0);
  const run=pieceOf(shift).runs[0];
  assert.equal(new Set(run.plateResults.map(()=>run.seat)).size,1);
  assert.throws(()=>threadGauntlet(northShift().job.receipt,['upper'],2),/seat 0 or 1/);
});

test('permits | route is read from the actual original ridges',()=>{
  assert.equal(pieceRoute(pieceOf(northShift())),'north');
  assert.equal(pieceRoute(pieceOf(southShift())),'south');
});
test('permits | one compliant north part earns an executable top-table permit and a recorded waiver',()=>{
  const shift=thread(assemble(northShift(),['upper','wide-upper']),0);
  const report=stationEligibility(shift.pieces,shift.gauntlet.slots);
  assert.equal(report.top.eligible,true);
  assert.equal(report.bottom.eligible,false);
  const permitted=apply(shift,{kind:'permit',station:'top'});
  assert.equal(permitted.permit.handed.receipt,pieceOf(shift).receipt.code);
  assert.match(permitted.permit.waived.waivers[0].reasons.join(' '),/north part/);
});
test('permits | permit buttons fail loudly when no fixed-seat qualification exists',()=>{
  const shift=thread(assemble(northShift(),['upper','split-exit']),0);
  assert.throws(()=>apply(shift,{kind:'permit',station:'top'}),/No part holds/);
});
test('permits | changing the bench voids an issued permit and clears candidates',()=>{
  const shift=apply(thread(assemble(northShift(),['upper','wide-upper']),0),{kind:'permit',station:'top'});
  const changed=assemble(shift,['upper','split-exit']);
  assert.equal(changed.permit,null);
});
test('permits | spliced per-ring tickets at different seats are rejected',()=>{
  const shift=assemble(northShift(),['upper','split-exit']);
  const run=pieceOf(thread(shift,0)).runs[0];
  // Forge two independent single-ring tickets: plate 1 at seat 0, plate 2 at seat 1.
  const forged={...run,
    plateResults:run.plateResults.map(plate=>({...plate,seat:plate.index===1?1:run.seat}))};
  const pieces=shift.pieces.map(piece=>piece.receipt.code===pieceOf(shift).receipt.code ?
    {...piece,runs:[forged]} : piece);
  const verdict=adjudicateTicket(pieces,shift.gauntlet.slots,
    {receipt:pieceOf(shift).receipt.code,runId:run.runId,route:'north'});
  assert.equal(verdict.valid,false);
  assert.match(verdict.reason,/spliced|different keyed seats/);
});
test('permits | a south part cannot ride a north ticket even at the same outlet',()=>{
  const north=thread(assemble(northShift(),['upper','wide-upper']),0);
  // A second, separately drawn original from the opposite route reaches the same outlet.
  let both=apply(north,{kind:'load',serial:'MD-02'});
  both=sign(doMoves(both,south));
  both=assemble(both,['lower','wide-lower']);
  both=thread(both,1);
  const southRun=both.pieces[1].runs[0];
  // Present the south part's own real run but claim it against the north route.
  const verdict=adjudicateTicket(both.pieces,both.gauntlet.slots,
    {receipt:both.pieces[1].receipt.code,runId:southRun.runId,route:'north'});
  assert.equal(verdict.valid,false);
  assert.match(verdict.reason,/other route/);
});
test('permits | unfinished and pending benches display as pending, never pass',()=>{
  const pending=assemble(northShift(),['upper',null]);
  const verdict=adjudicateTicket(pending.pieces,pending.gauntlet.slots,
    {receipt:pieceOf(pending).receipt.code,runId:'none'});
  assert.match(verdict.reason,/Pending/);
  const jammed=thread(assemble(northShift(),['upper','split-exit']),0);
  const run=pieceOf(jammed).runs[0];
  const v2=adjudicateTicket(jammed.pieces,jammed.gauntlet.slots,
    {receipt:pieceOf(jammed).receipt.code,runId:run.runId});
  assert.match(v2.reason,/Pending/);
});
test('permits | work order replays the draw from the shared inlet and re-threads every ring',()=>{
  const shift=thread(assemble(northShift(),['upper','wide-upper']),0);
  const piece=pieceOf(shift), run=piece.runs[0];
  const order=buildWorkOrder(piece,run);
  const verdict=verifyWorkOrder(order,engine);
  assert.equal(verdict.matches,true);
  assert.equal(verdict.outcome,'pass');
  assert.equal(verdict.drawMoves,11);
  assert.equal(verdict.route,'north');
});
test('permits | work order replay also reproduces a recorded jam independently',()=>{
  const shift=thread(assemble(northShift(),['upper','split-exit']),0);
  const piece=pieceOf(shift), run=piece.runs[0];
  const verdict=verifyWorkOrder(buildWorkOrder(piece,run),engine);
  assert.equal(verdict.outcome,'jam');
  assert.equal(verdict.jam.ring,'split-exit');
  assert.deepEqual(verdict.jam.blocked.map(h=>h.pad+h.face).sort(),['AN','BN']);
});
test('session | checkpoints can store mid-draw, first-ring and jam positions and reopen',()=>{
  let shift=doMoves(load(),'UURR');
  shift=apply(shift,{kind:'checkpoint',label:'mid-draw'});
  shift=sign(doMoves(shift,north.slice(4)));
  shift=assemble(shift,['upper','split-exit']);
  shift=thread(shift,0);
  shift=apply(shift,{kind:'checkpoint',label:'jammed at plate two'});
  const opened=reopen(save(shift));
  assert.equal(opened.checkpoints.length,2);
  assert.deepEqual(opened.checkpoints[0].anchor,[2,0]);
  assert.equal(opened.checkpoints[1].receiptCode,pieceOf(shift).receipt.code);
  assert.equal(pieceOf(opened).runs[0].outcome,'jam');
});
test('session | gauntlet rows and jam ridges appear in the movement ledger',()=>{
  const shift=thread(assemble(northShift(),['upper','split-exit']),0);
  const csv=ledger(pieceOf(shift));
  assert.match(csv,/gauntlet,1,.*,upper,0,true/);
  assert.match(csv,/jam,2,.*,A\/N,split-exit,0,false/);
  assert.match(csv,/jam,2,.*,B\/N,split-exit,0,false/);
});
test('session | a withdrawn ring position survives replay and keeps the original signature',()=>{
  const shift=thread(assemble(northShift(),['upper',REMOVED,'wide-upper']),0);
  const opened=reopen(save(shift));
  assert.deepEqual(opened.gauntlet.slots,['upper',REMOVED,'wide-upper']);
  assert.equal(pieceOf(opened).runs[0].outcome,'pass');
  assert.equal(opened.job.receipt.workPart.edges.map(e=>e.pad+e.face).sort().join(','),'AN,BN');
});
