import {BUDGET, OUTLET, part, START} from './stock.mjs';
import {moveFootprint} from './slide.mjs';
import {contact, section} from './profile.mjs';

export function fit(serial) {
  return {workPart:part(serial),anchor:[...START],steps:[],receipt:null};
}

export function atOutlet(job) {
  return job.anchor.every((value,index) => OUTLET[index]===value);
}

export function push(job,direction) {
  if (job.receipt || atOutlet(job)) throw new Error('The part has reached the outlet.');
  if (job.steps.length===BUDGET) throw new Error('The eleven-step draw allowance is used.');
  const sweep = moveFootprint(job.anchor,job.workPart,direction);
  if (sweep.obstruction) {
    const {mark,x,y} = sweep.obstruction;
    throw new Error(`Original pad ${mark} is blocked at (${x}, ${y}).`);
  }
  const {traces,workPart} = contact(sweep,job.workPart);
  return {...job,anchor:sweep.next,workPart,steps:[...job.steps,{direction,anchor:sweep.next,traces}]};
}

export function issue(job,code) {
  if (!atOutlet(job)) throw new Error('Draw the whole part to the outlet before signing.');
  if (job.receipt) throw new Error('The part is already signed.');
  return {...job,receipt:{code,anchor:[...job.anchor],workPart:structuredClone(job.workPart),
    profile:section(job.workPart),steps:structuredClone(job.steps)}};
}
