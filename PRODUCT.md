# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

BuildPanda serves people who run construction work: contractors, project managers, quantity surveyors and estimators, and their clients.

The Measure experience (take-off from drawings) serves three groups equally. Confirmed by the owner on 2026-11-28:

- Quantity surveyors and estimators. They want a full bill, standard codes, rate cards and an audit trail.
- Small builders and trades. They measure one plan to price one job: areas, lengths, counts, then a price.
- Interior and fit-out designers. They measure cabinets, joinery and finishes. They think in rooms, items and millimetres. They do not know what a bill of quantities is.

They work at a desk on a laptop first. They sometimes open the same work on a tablet, with a client or on site, to review or add a few measurements.

## Product Purpose

BuildPanda is a system of record for a construction project: drawings, quantities, programme, finances, site records and approvals.

Measure turns a drawing into numbers a person can trust. A person uploads a PDF or DWG, measures by hand or lets Panda AI measure, and leaves with whatever the job needs. Success: a person with no proposal, no lead and no construction vocabulary gets a correct, shareable result from one drawing.

## Positioning

The measurement is the record. Every quantity keeps the shape that produced it, the drawing revision it was made on, who made it and when. Outputs are produced from that record, not typed separately.

Panda AI produces the output the person asks for from the measurements: a quantities list, a priced quote, a marked-up drawing, a programme, or another document. The owner's direction: "an agent smart enough to produce anything they need".

## Operating Context

- Drawings arrive as PDF or DWG, often with revisions (Rev A superseded by Rev B).
- A take-off can exist with no proposal and no lead. A proposal is an optional link added later.
- Results leave the product as files and documents sent to suppliers, workshops and clients.

## Capabilities and Constraints

- Money is logged, never transacted. Prices are recorded figures from the person's own rates.
- Role-based access governs every view and action, on client and server. The `takeoffs` permissions (view, measure, apply) govern Measure.
- AI generates, a human edits: every Panda AI output has an editable form.
- A measurement is tied to one drawing revision. When a new revision supersedes it, the measurement stays on the old revision and is flagged.
- Measurements are stored in metres, square metres, cubic metres and counts. A take-off has a display unit, metres or millimetres. Interior work starts in millimetres.
- Measure appears for every organization. It has no flag of its own. Decided by the owner on 2026-11-29.
- Working together is live: people on the same drawing see each other's pointer, name and the shape each is part-way through. Decided by the owner on 2026-11-29.
- Pack and Safety are out of focus (hidden from the proposal page on 2026-09-27).

## Brand Commitments

- Keep BuildPanda's existing look. A restyle after another product was tried and reverted at the owner's request.
- One accent colour. List rows, not tiles. No em dashes in copy. The shared create button everywhere.

## Evidence on Hand

- The take-off sheet viewer and its tools exist and work (`packages/frontend/src/components/molecules/precon-sheet-viewer/`).
- No user research with interior designers or trades exists. Do not invent quotes, customer names or usage figures.

## Product Principles

1. Ask what the person is measuring, then speak their language. The same record serves a surveyor, a builder and a designer.
2. The drawing is the workspace. Lists, prices and documents are views of what was drawn.
3. Never require a sales record before useful work.
4. Any output, on request, from the same measurements.
5. Every number can be traced to a shape, a revision, a person and a time.
