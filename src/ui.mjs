import {BLOCK, BUDGET, HEIGHT, LINERS, materialCells, OUTLET, WIDTH} from './stock.mjs';
import {section} from './profile.mjs';
import {ringOptions} from './gauge.mjs';
import {apply, createShift, ledger, reopen, save, REMOVED} from './session.mjs';
import {atOutlet} from './work.mjs';
import {benchPending, surveyGauntlet} from './gauntlet.mjs';
import {adjudicateTicket, buildWorkOrder, permitStale, pieceRoute, stationEligibility, verifyWorkOrder, STATIONS} from './permits.mjs';
import * as engine from './work.mjs';

const el = id => document.getElementById(id);
const buttons = Array.from(document.querySelectorAll('[data-direction]'));
let shift = apply(createShift(crypto.randomUUID()),{kind:'load',serial:'MD-01'});
let chosen;

function node(tag,text,className) {
  const value = document.createElement(tag);
  if (text!==undefined) value.textContent=text;
  if (className) value.className=className;
  return value;
}
function notice(text,error=false) {
  el('notice').textContent=text;
  el('notice').toggleAttribute('data-error',error);
}
function dispatch(action,text) {
  try {
    shift=apply(shift,action);
    if (action.kind==='sign') chosen=shift.job.receipt.code;
    notice(text);
    render();
  } catch (error) { notice(error.message,true); }
}
function sameSpot(x,y,[a,b]) { return x===a && y===b; }
function drawBed(job) {
  const cast=materialCells(job.anchor,job.workPart);
  el('bed').replaceChildren(...Array.from({length:WIDTH*HEIGHT},(_,index)=>{
    const x=index%WIDTH, y=Math.floor(index/WIDTH);
    const pad=cast.find(item=>item.x===x && item.y===y);
    const tile=node('span',pad?.mark,'tile');
    if (pad) tile.classList.add('cast');
    if (BLOCK.some(point=>sameSpot(x,y,point))) tile.classList.add('core');
    if (x>=OUTLET[0] && y>=OUTLET[1] && y<OUTLET[1]+2) tile.classList.add('outlet');
    if (x===LINERS.N.x && y===0) tile.dataset.liner='N';
    if (x===LINERS.S.x && y===HEIGHT-1) tile.dataset.liner='S';
    return tile;
  }));
}
function drawProfile(job) {
  const points=section(job.workPart);
  el('profile').replaceChildren(...Array.from({length:80},(_,index)=>{
    const x=index%8, y=Math.floor(index/8)-1;
    const pixel=node('span',undefined,'pixel');
    if (points.some(point=>sameSpot(x,y,point))) pixel.classList.add(y<0||y>7?'edge':'body');
    return pixel;
  }));
  el('edge-text').textContent=job.workPart.edges.length ? job.workPart.edges.map(({pad,face})=>`${pad} ${face}`).join(' · ') : 'No ridges on the original edges.';
}
function archivePiece() { return shift.pieces.find(({receipt})=>receipt.code===chosen); }
const slotSelect = index => {
  const select = node('select');
  select.dataset.slot = index;
  select.append(node('option','— not fitted (pending)'));
  select.firstChild.value='';
  for (const [id,label] of ringOptions()) {
    const option=node('option',label); option.value=id; select.append(option);
  }
  const removed=node('option','(plate withdrawn)'); removed.value=REMOVED; select.append(removed);
  return select;
};
function drawSlots() {
  const host=el('slots');
  if (!host.children.length) {
    for (let index=0;index<3;index++) {
      const wrap=node('label',`Plate ${index+1}`);
      const select=slotSelect(index);
      select.value = shift.gauntlet?.slots[index] ?? (index===0?'upper':index===1?'split-exit':'');
      wrap.append(select); host.append(wrap);
    }
  }
  Array.from(host.querySelectorAll('select')).forEach((select,index)=>{
    const current=shift.gauntlet?.slots[index];
    select.value = current===undefined ? (index===0?'upper':index===1?'split-exit':'') : (current??'');
  });
}
function readSlots() {
  const values=Array.from(el('slots').querySelectorAll('select')).map(select=>select.value||null);
  while (values.length && values.at(-1)===null) values.pop();
  return values;
}
function drawBench() {
  drawSlots();
  const slots=shift.gauntlet?.slots;
  el('bench-state').textContent = !slots ? 'No bench assembled.' :
    benchPending(slots) ? 'Pending: fit every plate before threading.' :
    `Bench v${shift.gauntlet.version} on duty · ${slots.map(s=>s===REMOVED?'withdrawn':s).join(' → ')}`;
  drawSurvey(slots);
  drawRuns();
  drawEligibility();
  drawPermit();
  drawCheckpoints();
}
function drawSurvey(slots) {
  const piece=archivePiece();
  if (!piece || !slots) { el('survey').replaceChildren(); el('common-seats').textContent=''; return; }
  const survey=surveyGauntlet(piece.receipt, slots);
  el('survey').replaceChildren(...survey.perPlate.map(plate=>{
    const row=node('div');
    row.className='plate-row';
    if (plate.ring===null && !plate.removed) row.append(node('span',`Plate ${plate.index+1}: pending`));
    else if (plate.removed) row.append(node('span',`Plate ${plate.index+1}: withdrawn (open)`));
    else row.append(node('span',`Plate ${plate.index+1} · ${plate.ring}: `),
      node('b',`seat 0 ${plate.seats[0]?'fits':'blocks'} · seat 1 ${plate.seats[1]?'fits':'blocks'}`));
    return row;
  }));
  if (benchPending(slots)) el('common-seats').textContent='No fixed-seat verdict while a plate is missing.';
  else el('common-seats').textContent = survey.commonSeats.length ?
    `Fixed keyed seats that clear the whole string: ${survey.commonSeats.join(', ')} (survey only; an actual clamped trial still has to be run).` :
    'No single fixed keyed seat clears the whole string — the part must jam.';
}
function drawRuns() {
  const piece=archivePiece();
  el('run-ledger').replaceChildren(...(piece?.runs ?? []).map(run=>{
    const row=node('tr');
    const jam = run.jam ?
      `${run.jam.blocked.map(h=>`${h.pad ?? '?'}${h.face ?? ''}`).join(' ')} @ ${run.jam.ring} seat ${run.jam.seat}` : '—';
    row.append(...[run.runId.slice(-10),run.seat,run.outcome,`${run.threaded}/${run.slots.length}`,jam]
      .map(value=>node('td',String(value))));
    return row;
  }));
  const last=piece?.runs.at(-1);
  el('gauntlet-result').textContent = !last ? '' : last.outcome==='pass' ?
    `Passed: the same signed part threaded every plate at fixed seat ${last.seat}.` :
    `Jammed at plate ${last.jam.index+1} (${last.jam.ring}) on fixed seat ${last.jam.seat}; ridge ${last.jam.blocked.map(h=>`${h.pad} ${h.face}`).join(', ')} blocked it. The failed trial is kept on this original part.`;
}
function drawEligibility() {
  const slots=shift.gauntlet?.slots;
  const host=el('eligibility');
  if (!slots || benchPending(slots)) { host.textContent='Assemble a complete bench to compare station qualifications.'; return; }
  const report=stationEligibility(shift.pieces, slots);
  host.replaceChildren(...Object.values(report).map(entry=>{
    const box=node('div'); box.className='station'+(entry.eligible?' ok':' no');
    box.append(node('h3',entry.station.name));
    box.append(node('p', entry.eligible ?
      `Executable: ${entry.chosen.serial} · ${entry.chosen.receipt} · ${entry.chosen.moves} moves · fixed seat ${entry.chosen.seat} (${entry.chosen.route} route).` :
      'No compliant part qualifies.'));
    for (const waiver of entry.waivers)
      box.append(node('p',`Waived ${waiver.receipt}: ${waiver.reasons.join('; ')}.`,'waiver'));
    return box;
  }));
}
function drawPermit() {
  const permit=shift.permit;
  if (!permit) { el('permit-text').textContent=''; return; }
  const stale=permitStale(permit, shift.pieces, shift.gauntlet.slots);
  const w=permit.waived;
  el('permit-text').textContent =
    `${stale?'[VOID — bench changed, re-adjudicate] ':'PERMIT: '}hand ${permit.handed.serial} (${permit.handed.receipt}) to the ${permit.station.name}; the ${w.station.name} gives up: ${w.eligible?'its later claim':w.waivers.map(x=>x.reasons.join('; ')).join('; ')}.`;
}
function drawCheckpoints() {
  el('checkpoints').replaceChildren(...shift.checkpoints.map(cp=>{
    const row=node('div'); row.className='checkpoint';
    row.append(node('span',`${cp.label} · anchor ${cp.anchor.join(',')} · step ${cp.steps} · ${cp.receiptCode ?? 'unsigned'} · bench v${cp.gauntletVersion ?? 0}`));
    return row;
  }));
}
function drawArchive() {
  if (!archivePiece()) chosen=shift.pieces.at(-1)?.receipt.code;
  el('archive').replaceChildren(...shift.pieces.map(({receipt})=>{
    const option=node('option',`${receipt.workPart.serial} · ${receipt.code.slice(-8)}`);
    option.value=receipt.code;
    return option;
  }));
  if (chosen) el('archive').value=chosen;
  for (const id of ['archive','png','csv','receipt']) el(id).disabled=!archivePiece();
}
function render() {
  const {job}=shift;
  drawBed(job);
  drawProfile(job);
  drawArchive();
  drawBench();
  el('moves').textContent=`${job.workPart.serial} · ${job.steps.length}/${BUDGET} moves`;
  el('ledger').replaceChildren(...job.steps.map(({direction,anchor,traces},index)=>{
    const row=node('tr');
    row.append(...[index+1,direction,anchor.join(', '),traces.map(({pad,face})=>pad+'/'+face).join(' ')||'—']
      .map(value=>node('td',value)));
    return row;
  }));
  buttons.forEach(button=>{button.disabled=atOutlet(job)||job.steps.length>=BUDGET;});
  el('sign').disabled=!atOutlet(job)||Boolean(job.receipt);
  el('check').disabled=!job.receipt;
  const check=shift.pieces.find(piece=>piece.receipt.code===job.receipt?.code)?.checks.at(-1);
  el('result').textContent=check ? check.through ? `Passed at seat ${check.seat}.` :
    `Blocked at seat ${check.seat} by ${check.blocked.length} quarter-cells.` : '';
  const benchReady=Boolean(shift.gauntlet) && !benchPending(shift.gauntlet.slots);
  el('thread').disabled=!job.receipt || !benchReady;
  el('workorder').disabled=!archivePiece() || !(archivePiece().runs?.length);
  for (const id of ['permit-top','permit-bottom'])
    el(id).disabled=!benchReady || !shift.pieces.some(piece=>piece.runs.some(run=>run.outcome==='pass'));
}
function exportFile(data,name,type) {
  const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
  const link=node('a');
  Object.assign(link,{href:url,download:name});
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
for (const [id,label] of ringOptions()) {
  const option=node('option',label);
  option.value=id;
  el('ring').append(option);
}
buttons.forEach(button=>{button.onclick=()=>dispatch({kind:'push',direction:button.dataset.direction},'Moved the original cast.');});
el('load').onclick=()=>dispatch({kind:'load',serial:el('serial').value},'Cast fitted to the bed.');
el('sign').onclick=()=>dispatch({kind:'sign'},'Signed the original profile.');
el('check').onclick=()=>dispatch({kind:'ring',ring:el('ring').value,seat:Number(el('seat').value)},'Tested the actual profile at the keyed seat.');
el('archive').onchange=()=>{chosen=el('archive').value;};
el('save').onclick=()=>exportFile(save(shift),'mold-draw-shift.json','application/json');
el('open').onchange=async event=>{
  const input=event.currentTarget;
  if (!input.files.length) return;
  try {
    const candidate=reopen(await input.files[0].text());
    if (!candidate.job) throw new Error('The shift has no cast.');
    shift=candidate;
    el('serial').value=shift.job.workPart.serial;
    notice('Reopened the original shift.');
    render();
  } catch (error) { notice(error.message,true); }
  finally { input.value=''; }
};
el('csv').onclick=()=>{const piece=archivePiece();exportFile(ledger(piece),`${piece.receipt.code}.csv`,'text/csv');};
el('receipt').onclick=()=>{const piece=archivePiece();exportFile(JSON.stringify(piece,null,2),`${piece.receipt.code}.json`,'application/json');};
el('assemble').onclick=()=>dispatch({kind:'gauntlet-assemble',slots:readSlots()},'Tandem bench assembled; earlier candidates and permits are re-adjudicated.');
el('thread').onclick=()=>dispatch({kind:'gauntlet-run',seat:Number(el('clamp-seat').value)},'Clamped the original part and threaded the actual gauntlet.');
el('permit-top').onclick=()=>dispatch({kind:'permit',station:STATIONS.top.id},'Top-table permit issued from actual qualifications.');
el('permit-bottom').onclick=()=>dispatch({kind:'permit',station:STATIONS.bottom.id},'Bottom-press permit issued from actual qualifications.');
el('checkpoint').onclick=()=>dispatch({kind:'checkpoint',label:el('checkpoint-label').value},'Stored an open checkpoint of the actual part position.');
el('workorder').onclick=()=>{
  const piece=archivePiece();
  const run=piece.runs.at(-1);
  if (!run) return notice('Run an actual gauntlet trial before writing a work order.',true);
  const order=buildWorkOrder(piece,run);
  const verdict=verifyWorkOrder(order,engine);
  if (!verdict.matches) return notice('Work order replay disagreed with the recorded trial.',true);
  exportFile(JSON.stringify({order,independentReplay:verdict},null,2),`${piece.receipt.code}-workorder.json`,'application/json');
};
el('png').onclick=()=>{
  const {receipt}=archivePiece();
  const canvas=node('canvas');
  canvas.width=8;
  canvas.height=10;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#f8efda';
  ctx.fillRect(0,0,8,10);
  for (const [x,y] of receipt.profile) {
    ctx.fillStyle=y<0||y>7?'#613f2d':'#ad6846';
    ctx.fillRect(x,y+1,1,1);
  }
  canvas.toBlob(blob=>exportFile(blob,`${receipt.code}.png`,'image/png'));
};
render();
