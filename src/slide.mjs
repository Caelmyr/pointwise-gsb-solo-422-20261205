import {BLOCK, HEIGHT, materialCells, WIDTH} from './stock.mjs';

const DELTA = Object.freeze({L:[-1,0], R:[1,0], U:[0,-1], D:[0,1]});

export function moveFootprint(anchor, workPart, direction) {
  if (!Object.hasOwn(DELTA,direction)) throw new Error('Choose a unit move on the foundry bed.');
  const [dx,dy] = DELTA[direction];
  const next = [anchor[0]+dx,anchor[1]+dy];
  const before = materialCells(anchor,workPart), after = materialCells(next,workPart);
  const obstruction = [...before,...after].find(({x,y}) => x<0 || x>=WIDTH || y<0 || y>=HEIGHT ||
    BLOCK.some(([a,b]) => a===x && b===y));
  return {next,before,after,obstruction};
}
