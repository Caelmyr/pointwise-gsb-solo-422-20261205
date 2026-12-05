import {BLOCK, BUDGET, HEIGHT, LINERS, materialCells, OUTLET, WIDTH} from './stock.mjs';
import {section} from './profile.mjs';
import {ringOptions} from './gauge.mjs';
import {apply, createShift, ledger, reopen, save} from './session.mjs';
import {atOutlet} from './work.mjs';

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
