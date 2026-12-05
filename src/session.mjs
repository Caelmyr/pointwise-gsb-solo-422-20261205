import {fitRing} from './gauge.mjs';
import {fit, issue, push} from './work.mjs';
import {REMOVED, threadGauntlet, validateSlots} from './gauntlet.mjs';
import {issuePermit, permitStale} from './permits.mjs';

export function createShift(id) {
  if (typeof id!=='string' || !/^[\w-]{3,80}$/.test(id)) throw new Error('Invalid shift identity.');
  return {id,job:null,events:[],pieces:[],gauntlet:null,permit:null,checkpoints:[]};
}

export function apply(shift,event) {
  let {job,pieces,gauntlet,permit,checkpoints} = shift;
  if (event?.kind==='load') job = fit(event.serial);
  else {
    if (!job) throw new Error('Load an original part first.');
    if (event?.kind==='push') job = push(job,event.direction);
    else if (event?.kind==='sign') {
      job = issue(job,`${shift.id}-${shift.events.length+1}`);
      pieces=[...pieces,{receipt:job.receipt,checks:[],runs:[]}];
    } else if (event?.kind==='ring') {
      if (!job.receipt) throw new Error('Sign the drawn part first.');
      const check = fitRing(job.receipt.profile,event.ring,event.seat);
      pieces=pieces.map(piece => piece.receipt.code===job.receipt.code ?
        {...piece,checks:[...piece.checks,check]} : piece);
    } else if (event?.kind==='gauntlet-assemble') {
      const slots = validateSlots(structuredClone(event.slots));
      gauntlet = {slots, version: (gauntlet?.version ?? 0)+1};
      if (permit && permitStale(permit, pieces, slots)) permit = null;
    } else if (event?.kind==='gauntlet-run') {
      if (!job.receipt) throw new Error('Sign the drawn part first.');
      if (!gauntlet) throw new Error('Assemble the tandem bench before threading.');
      const runId = `${shift.id}-run-${shift.events.length+1}`;
      const result = threadGauntlet(job.receipt, gauntlet.slots, event.seat);
      const run = {runId, ...result};
      pieces = pieces.map(piece => piece.receipt.code===job.receipt.code ?
        {...piece,runs:[...piece.runs,run]} : piece);
      if (permit && permitStale(permit, pieces, gauntlet.slots)) permit = null;
    } else if (event?.kind==='permit') {
      if (!gauntlet) throw new Error('Assemble the tandem bench before issuing a permit.');
      permit = issuePermit(pieces, gauntlet.slots, event.station);
    } else if (event?.kind==='checkpoint') {
      const label = typeof event.label==='string' && event.label.trim() ?
        event.label.trim().slice(0,80) : `checkpoint-${checkpoints.length+1}`;
      checkpoints = [...checkpoints, {
        label,
        at: new Date().toISOString(),
        anchor: structuredClone(job.anchor),
        steps: job.steps.length,
        receiptCode: job.receipt?.code ?? null,
        edges: structuredClone(job.workPart.edges),
        gauntletVersion: gauntlet?.version ?? null,
      }];
    } else throw new Error('Unknown mold action.');
  }
  return {...shift,job,pieces,gauntlet,permit,checkpoints,events:[...shift.events,{...event}]};
}

export function save(shift) { return JSON.stringify({version:1,id:shift.id,events:shift.events},null,2); }

export function reopen(text) {
  const data = JSON.parse(text);
  if (!data || data.version!==1 || !Array.isArray(data.events) || data.events.length>1000) throw new Error('Load an original Mold Draw shift.');
  return data.events.reduce(apply,createShift(data.id));
}

export function ledger(piece) {
  const {workPart,code,steps} = piece.receipt;
  const rows = [
    'serial,receipt,stage,step,move,x,y,pad_face,ring,seat,through',
    ...steps.map(({direction,anchor,traces},index)=>[workPart.serial,code,'draw',index+1,direction,...anchor,
      traces.map(row=>row.pad+'/'+row.face).join(' '),'','',''].join(',')),
    ...piece.checks.map(({id,seat,through},index)=>[workPart.serial,code,'ring',index+1,'','','','',id,seat,through].join(',')),
  ];
  for (const run of piece.runs ?? []) {
    for (const plate of run.plateResults) {
      if (plate.removed) continue;
      rows.push([workPart.serial,code,'gauntlet',plate.index+1,'','','','',
        plate.ring,run.seat,plate.through].join(','));
    }
    if (run.jam) for (const hit of run.jam.blocked)
      rows.push([workPart.serial,code,'jam',run.jam.index+1,'','','',
        `${hit.pad ?? '?'}/${hit.face ?? '?'}`,run.jam.ring,run.seat,false].join(','));
  }
  return rows.join('\n')+'\n';
}

export {REMOVED};
