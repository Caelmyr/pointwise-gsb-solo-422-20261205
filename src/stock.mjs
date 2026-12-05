export const WIDTH = 9;
export const HEIGHT = 6;
export const START = Object.freeze([0, 2]);
export const OUTLET = Object.freeze([7, 2]);
export const PADS = Object.freeze('ABCD'.split('').map((mark, index) => Object.freeze({mark, x:index%2, y:Math.floor(index/2)})));
export const BLOCK = Object.freeze(Array.from({length:6}, (_, i) => Object.freeze([3 + i%3, 2 + Math.floor(i/3)])));
export const LINERS = Object.freeze({N:Object.freeze({name:'Liner N', x:4, y:-1}), S:Object.freeze({name:'Liner S', x:4, y:6})});
export const BUDGET = 11;

export function part(serial) {
  if (!/^MD-\d{2,4}$/.test(serial)) throw new Error('Use a foundry serial such as MD-01.');
  return {serial, pads:PADS.map(pad => ({...pad})), edges:[]};
}

export function materialCells(anchor, workPart) {
  return workPart.pads.map(({mark,x,y}) => ({mark,x:anchor[0]+x,y:anchor[1]+y}));
}
