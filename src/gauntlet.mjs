import {fitRing, keySeats, ringOptions} from './gauge.mjs';

export const MAX_SLOTS = 3;
export const REMOVED = 'removed';
const ringIds = new Map(ringOptions());

// A gauntlet slot is one of:
//   a ring id  -> an actual fitted ring plate
//   REMOVED    -> the plate position physically exists but its ring was withdrawn
//   null       -> nothing fitted yet; the bench is pending (待补)
export function validateSlots(slots) {
  if (!Array.isArray(slots) || slots.length < 1 || slots.length > MAX_SLOTS)
    throw new Error('Fit between one and three ring positions on the tandem bench.');
  for (const slot of slots) {
    if (slot === null || slot === REMOVED) continue;
    if (!ringIds.has(slot)) throw new Error('Fit an original ring plate.');
  }
  return slots.map(slot => (slot === null ? null : slot));
}

export function benchPending(slots) {
  return slots.some(slot => slot === null);
}

// Quarter-cell coordinates of every thin ridge, mapped to the original pad that owns it.
export function ridgeOwners(workPart) {
  const owners = new Map();
  for (const edge of workPart.edges) {
    const pad = workPart.pads.find(item => item.mark === edge.pad);
    const y = edge.face === 'N' ? -1 : 8;
    for (const dx of [1, 2])
      owners.set(`${pad.x * 4 + dx},${y}`, {pad: edge.pad, face: edge.face});
  }
  return owners;
}

// fitRing reports shifted blocked cells; shift the seat back off to name the original ridge.
export function describeBlock(workPart, blocked, seat) {
  const owners = ridgeOwners(workPart);
  return blocked.map(([x, y]) => {
    const owner = owners.get(`${x - seat},${y}`) ?? null;
    return {cell: [x, y], pad: owner?.pad ?? null, face: owner?.face ?? null};
  });
}

// Candidate survey only: which keyed seat clears each plate on its own.
// This never moves the clamped part and is never recorded as a pass.
export function surveyGauntlet(receipt, slots) {
  const perPlate = slots.map((slot, index) => {
    if (slot === null) return {index, ring: null, removed: false, seats: null};
    if (slot === REMOVED) return {index, ring: null, removed: true, seats: {0: true, 1: true}};
    const seats = {};
    for (const seat of keySeats) seats[seat] = fitRing(receipt.profile, slot, seat).through;
    return {index, ring: slot, removed: false, seats};
  });
  const commonSeats = benchPending(slots) ? [] :
    keySeats.filter(seat => perPlate.every(plate => plate.seats[seat]));
  return {perPlate, commonSeats};
}

// The actual trial: clamp once at one seat and thread every plate in order.
// The seat cannot change between plates; the first blocking plate stops the part.
export function threadGauntlet(receipt, slots, seat) {
  if (!keySeats.includes(seat)) throw new Error('Use either keyed seat 0 or 1.');
  validateSlots(slots);
  if (benchPending(slots))
    throw new Error('Fit every plate before threading; the tandem bench is still pending.');
  const plateResults = [];
  let outcome = 'pass';
  let jam = null;
  let threaded = 0;
  for (let index = 0; index < slots.length; index++) {
    const slot = slots[index];
    if (slot === REMOVED) {
      plateResults.push({index, ring: null, removed: true, through: true, blocked: []});
      threaded += 1;
      continue;
    }
    const check = fitRing(receipt.profile, slot, seat);
    const blocked = describeBlock(receipt.workPart, check.blocked, seat);
    plateResults.push({index, ring: slot, removed: false, through: check.through, blocked});
    if (!check.through) {
      outcome = 'jam';
      jam = {index, ring: slot, seat, blocked};
      break;
    }
    threaded += 1;
  }
  return {seat, slots: structuredClone(slots), outcome, threaded, jam, plateResults};
}
