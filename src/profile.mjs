import {LINERS} from './stock.mjs';

export function contact(sweep, workPart) {
  const traces = [];
  if (sweep.before[0].y === sweep.after[0].y) {
    for (const pose of [...sweep.before,...sweep.after]) {
      for (const face of ['N','S']) {
        const liner = LINERS[face];
        const faceY = pose.y + (face==='N' ? -1 : 1);
        if (pose.x===liner.x && faceY===liner.y &&
            !traces.some(row => row.pad===pose.mark && row.face===face)) {
          traces.push({pad:pose.mark,face,liner:liner.name});
        }
      }
    }
  }
  const edges = [...workPart.edges];
  for (const trace of traces) {
    if (!edges.some(old => old.pad===trace.pad && old.face===trace.face)) edges.push(trace);
  }
  return {traces,workPart:{...workPart,edges}};
}

export function section(workPart) {
  const points = workPart.pads.flatMap(pad => Array.from({length:16}, (_,index)=>
    [pad.x*4+index%4,pad.y*4+Math.floor(index/4)]));
  for (const edge of workPart.edges) {
    const {x} = workPart.pads.find(pad => pad.mark===edge.pad);
    const y = edge.face==='N' ? -1 : 8;
    points.push([x*4+1,y],[x*4+2,y]);
  }
  return points;
}
