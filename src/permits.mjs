import {threadGauntlet, validateSlots, REMOVED} from './gauntlet.mjs';
import {atOutlet} from './work.mjs';
import {BUDGET, OUTLET, START} from './stock.mjs';


export const STATIONS = Object.freeze({
  top: Object.freeze({id: 'top', name: 'Top reforming table', face: 'N'}),
  bottom: Object.freeze({id: 'bottom', name: 'Bottom press', face: 'S'}),
});

export function pieceRoute(piece) {
  const faces = new Set(piece.receipt.workPart.edges.map(edge => edge.face));
  if (faces.has('N') && !faces.has('S')) return 'north';
  if (faces.has('S') && !faces.has('N')) return 'south';
  return null;
}

// Real gauntlet qualification: a recorded full-thread pass at one fixed seat,
// replayed against the exact bench configuration now on duty.
export function gauntletQualification(piece, slots) {
  validateSlots(slots);
  const run = piece.runs.find(candidate =>
    candidate.outcome === 'pass' &&
    candidate.seat !== null &&
    candidate.slots.length === slots.length &&
    candidate.slots.every((slot, index) => slot === slots[index]));
  return run ?? null;
}

function drawQualification(piece) {
  const {steps, anchor} = piece.receipt;
  if (steps.length === 0 || steps.length > BUDGET) return null;
  if (!atOutlet({anchor})) return null;
  return {moves: steps.length, anchor};
}

// Compliance comparison of the actual extraction and the ring qualification.
export function stationEligibility(pieces, slots) {
  const result = {};
  for (const station of Object.values(STATIONS)) {
    const route = station.face === 'N' ? 'north' : 'south';
    let chosen = null;
    const waivers = [];
    for (const piece of pieces) {
      const draw = drawQualification(piece);
      const why = [];
      if (!draw) why.push('no completed draw inside the eleven-move allowance');
      if (pieceRoute(piece) !== route) {
        why.push(`ridges belong to the ${pieceRoute(piece) ?? 'bare'} part, not the ${route} entry`);
      }
      const run = draw && pieceRoute(piece) === route ?
        gauntletQualification(piece, slots) : null;
      if (draw && pieceRoute(piece) === route && !run) {
        const last = piece.runs.at(-1);
        why.push(last?.outcome === 'jam' ?
          `last fixed-seat trial jammed at plate ${last.jam.index + 1} (${last.jam.ring})` :
          'no fixed-seat full-thread pass recorded for this bench');
      }
      if (why.length) waivers.push({receipt: piece.receipt.code, reasons: why});
      else if (!chosen) chosen = {piece, run, draw};
    }
    result[station.id] = {
      station, eligible: Boolean(chosen),
      chosen: chosen ? {
        receipt: chosen.piece.receipt.code,
        serial: chosen.piece.receipt.workPart.serial,
        seat: chosen.run.seat, moves: chosen.draw.moves,
        anchor: chosen.draw.anchor, route,
      } : null,
      waivers,
    };
  }
  return result;
}

// One executable permit: hand one part to the chosen station, and record the
// practical qualification the other station gives up.
export function issuePermit(pieces, slots, stationId) {
  if (!Object.hasOwn(STATIONS, stationId)) throw new Error('Choose the top table or bottom press.');
  const eligibility = stationEligibility(pieces, slots);
  const picked = eligibility[stationId];
  if (!picked.eligible)
    throw new Error(`No part holds a compliant qualification for ${picked.station.name}.`);
  const otherId = stationId === 'top' ? 'bottom' : 'top';
  return {
    code: `permit-${stationId}`,
    station: picked.station,
    handed: picked.chosen,
    bench: structuredClone(slots),
    waived: eligibility[otherId],
    issuedAt: new Date().toISOString(),
  };
}

// Permits stop being executable once the bench, budget or stop position changes.
export function permitStale(permit, pieces, slots) {
  if (!permit || permit.bench.some((slot, index) => slot !== slots[index])) return true;
  const piece = pieces.find(item => item.receipt.code === permit.handed.receipt);
  if (!piece) return true;
  return gauntletQualification(piece, slots) === null || drawQualification(piece) === null;
}

// Handover adjudication. Reject:
//  - two independent per-ring tickets spliced at different seats
//  - a same-outlet south part riding on a north ticket
//  - benches that are still pending or runs that never reached the last plate
export function adjudicateTicket(pieces, slots, claimed) {
  validateSlots(slots);
  if (slots.some(slot => slot === null))
    return {valid: false, reason: 'Pending: not every plate is fitted yet.'};
  const piece = pieces.find(item => item.receipt.code === claimed.receipt);
  if (!piece) return {valid: false, reason: 'Rejected: the signed original part is not in this shift.'};
  const run = piece.runs.find(item => item.runId === claimed.runId);
  if (!run) return {valid: false, reason: 'Rejected: no recorded trial backs this through ticket.'};
  const fixedSeats = new Set(run.plateResults.filter(plate => !plate.removed).map(() => run.seat));
  if (fixedSeats.size > 1 || run.seat === null || run.seat === undefined)
    return {valid: false, reason: 'Rejected: spliced tickets use different keyed seats per plate.'};
  if (run.plateResults.some((plate, index) =>
      !plate.removed && plate.seat !== undefined && plate.seat !== run.seat))
    return {valid: false, reason: 'Rejected: two independent per-ring tickets at seats 0 and 1 cannot be spliced into one pass.'};
  if (run.slots.some((slot, index) => slot !== slots[index]))
    return {valid: false, reason: 'Rejected: the ticket was earned against a different ring bench.'};
  const claimedRoute = claimed.route ?? pieceRoute(piece);
  if (claimedRoute !== pieceRoute(piece))
    return {valid: false, reason: 'Rejected: a same-outlet part from the other route cannot share this ticket.'};
  if (run.outcome !== 'pass' || run.threaded !== slots.filter(slot => slot !== REMOVED).length)
    return {valid: false, reason: 'Pending: the part had not threaded through to the last plate.'};
  return {valid: true, run, route: pieceRoute(piece)};
}

// Self-contained work order: a fresh install can replay every step and every ring.
export function buildWorkOrder(piece, run) {
  const {receipt} = piece;
  return {
    kind: 'mold-draw-work-order',
    version: 1,
    constants: {START, OUTLET, BUDGET, maxSlots: 3},
    receipt: {
      code: receipt.code,
      serial: receipt.workPart.serial,
      edges: structuredClone(receipt.workPart.edges),
      anchor: structuredClone(receipt.anchor),
      profile: structuredClone(receipt.profile),
    },
    draw: receipt.steps.map(step => ({direction: step.direction, anchor: step.anchor,
      traces: structuredClone(step.traces)})),
    gauntlet: {seat: run.seat, slots: structuredClone(run.slots), outcome: run.outcome,
      jam: run.jam ? structuredClone(run.jam) : null},
  };
}

// Independent replay: rebuild the draw from the shared real inlet, then thread
// the recorded bench at the recorded seat without trusting any claimed result.
export function verifyWorkOrder(order, engine) {
  const {fit, push, issue} = engine;
  if (!order || order.kind !== 'mold-draw-work-order' || order.version !== 1)
    throw new Error('Not an original Mold Draw work order.');
  if (JSON.stringify(order.constants.START) !== JSON.stringify(START) ||
      order.constants.BUDGET !== BUDGET)
    throw new Error('The work order was built for a different bed or move allowance.');
  let job = fit(order.receipt.serial);
  for (const step of order.draw) job = push(job, step.direction);
  if (!atOutlet(job)) throw new Error('Replay did not reach the outlet.');
  const receipt = issue(job, order.receipt.code).receipt;
  if (JSON.stringify(receipt.anchor) !== JSON.stringify(order.receipt.anchor))
    throw new Error('Replayed stop position differs from the signed ticket.');
  if (JSON.stringify(receipt.profile.map(String).sort()) !==
      JSON.stringify(order.receipt.profile.map(String).sort()))
    throw new Error('Replayed quarter-cell section differs from the signed ticket.');
  const replay = threadGauntlet(receipt, order.gauntlet.slots, order.gauntlet.seat);
  return {
    drawMoves: job.steps.length,
    route: pieceRoute({receipt}),
    outcome: replay.outcome,
    matches: replay.outcome === order.gauntlet.outcome,
    jam: replay.jam,
  };
}
