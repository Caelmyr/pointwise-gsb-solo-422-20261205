import {fitRing} from './gauge.mjs';
import {fit, issue, push} from './work.mjs';

export function createShift(id) {
  if (typeof id!=='string' || !/^[\w-]{3,80}$/.test(id)) throw new Error('Invalid shift identity.');
  return {id,job:null,events:[],pieces:[]};
}

export function apply(shift,event) {
  let {job,pieces} = shift;
  if (event?.kind==='load') job = fit(event.serial);
  else {
    if (!job) throw new Error('Load an original part first.');
    if (event?.kind==='push') job = push(job,event.direction);
    else if (event?.kind==='sign') {
      job = issue(job,`${shift.id}-${shift.events.length+1}`);
      pieces=[...pieces,{receipt:job.receipt,checks:[]}];
    } else if (event?.kind==='ring') {
      if (!job.receipt) throw new Error('Sign the drawn part first.');
      const check = fitRing(job.receipt.profile,event.ring,event.seat);
      pieces=pieces.map(piece => piece.receipt.code===job.receipt.code ?
        {...piece,checks:[...piece.checks,check]} : piece);
    } else throw new Error('Unknown mold action.');
  }
  return {...shift,job,pieces,events:[...shift.events,{...event}]};
}

export function save(shift) { return JSON.stringify({version:1,id:shift.id,events:shift.events},null,2); }

export function reopen(text) {
  const data = JSON.parse(text);
  if (!data || data.version!==1 || !Array.isArray(data.events) || data.events.length>1000) throw new Error('Load an original Mold Draw shift.');
  return data.events.reduce(apply,createShift(data.id));
}

export function ledger(piece) {
  const {workPart,code,steps} = piece.receipt;
  return [
    'serial,receipt,stage,step,move,x,y,pad_face,ring,seat,through',
    ...steps.map(({direction,anchor,traces},index)=>[workPart.serial,code,'draw',index+1,direction,...anchor,
      traces.map(row=>row.pad+'/'+row.face).join(' '),'','',''].join(',')),
    ...piece.checks.map(({id,seat,through},index)=>[workPart.serial,code,'ring',index+1,'','','','',id,seat,through].join(',')),
  ].join('\n')+'\n';
}
