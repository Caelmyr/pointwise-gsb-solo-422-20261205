const RINGS = Object.freeze({
  upper:Object.freeze({name:'Upper entry',height:-1,relief:[1,2]}),
  lower:Object.freeze({name:'Lower entry',height:8,relief:[2,3]}),
  'split-exit':Object.freeze({name:'Shifted upper exit',height:-1,relief:[2,3]}),
  'wide-upper':Object.freeze({name:'Wide upper exit',height:-1,relief:[1,2,3]}),
  'wide-lower':Object.freeze({name:'Wide lower exit',height:8,relief:[1,2,3]}),
  plain:Object.freeze({name:'Plain ring',height:null,relief:[]}),
});
export const ringOptions = () => Object.entries(RINGS).map(([id,ring]) => [id,ring.name]);
export const keySeats = Object.freeze([0,1]);

export function ringShape(id) {
  if (!Object.hasOwn(RINGS,id)) throw new Error('Fit an original ring.');
  const {height,relief} = RINGS[id];
  return [...Array.from({length:80}, (_, index)=>[index%10,Math.floor(index/10)]),
    ...relief.flatMap(x=>[[x,height],[4+x,height]])];
}

export function fitRing(profile,id,seat) {
  if (!keySeats.includes(seat)) throw new Error('Use either keyed seat 0 or 1.');
  const open = new Set(ringShape(id).map(point=>point.join(',')));
  const blocked = profile.map(([x,y])=>[x+seat,y]).filter(point=>!open.has(point.join(',')));
  return {id,seat,through:blocked.length===0,blocked};
}
