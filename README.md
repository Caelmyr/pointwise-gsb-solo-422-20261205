# Mold Draw

Serve this directory with `python3 -m http.server 8000`. Run `node --test` for the mold, profile, receipt, and ring checks.

Pull the four-pad part around the fixed core with unit moves. When an original edge passes against a liner during a sideways stroke, it takes on a thin ridge. The ridge stays on that material pad as the part moves. The outlet accepts a part at its marked position within the eleven-move allowance.

Sign the part at the outlet and press its profile into a ring at a keyed seat. The profile is represented on the quarter-cell grid. The shift file can reopen a partial draw or an old signed ring check. A signed profile PNG and ledger use the original signed part.

## Tandem ring hand-off bench

A separate bench threads one signed original through an ordered string of ring plates.

- Clamp seats are `0` or `1` only. Once a trial starts the seat is fixed for the whole string; the part cannot be re-seated or rotated between plates.
- Each slot holds an entry/exit ring, a physically withdrawn plate (an open position), or nothing yet. A missing plate leaves the bench **pending (待补)** and it cannot be threaded.
- The per-plate survey only shows which seat each plate would clear on its own. It never moves the clamped part and is never recorded as a pass. A real trial is the clamped `Clamp and thread whole gauntlet` action.
- The first blocking plate stops the part. The jam record names the blocking plate, the fixed seat, and the original thin ridge (pad + face) on each blocked quarter-cell. Failed trials stay on that original part.
- Changing the fitted rings, the move allowance or the stop position re-adjudicates every candidate and voids an issued permit; past slides, contacts, threads and jams remain attached to the original part that made them.

## Shift permits

The top reforming table takes the north-route part (ridges on A/B); the bottom press takes the south-route part (ridges on C/D). A station is eligible only for a part that really completed the eleven-move draw and holds a fixed-seat full-thread pass against the bench now on duty. Issuing a permit hands one part to the chosen station and records the practical qualification the other station gives up.

Handover checks reject a pass ticket spliced from two independent per-ring seats, and reject a same-outlet part from the opposite route riding another part's ticket. Benches with missing plates or trials that never reached the last plate show as pending.

Checkpoints store the job mid-draw, after the first ring, or at a second-ring jam; reopening keeps the original signature, ridges and every recorded trial. The replayable work order JSON rebuilds the draw from the shared real inlet and re-threads every ring independently. Exports per original entry: the actual quarter-cell section PNG, the step-by-step CSV ledger, and the self-contained work order.
