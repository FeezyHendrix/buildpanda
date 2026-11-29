---
version: 1
slug: "src-pages-measure"
primary_target: "src/pages/measure"
related_targets: []
---

# Measure

Scope: the Measure area at `/measure`: the take-off list, one take-off's job folder, and the drawing workspace. Visitor mode: Operate.

Audience and job: quantity surveyors, small builders and trades, and interior designers, equally. They upload a drawing, measure, and leave with a result. No proposal or lead is required. Desk first, tablet sometimes.

Constraints: BuildPanda's existing look and atoms. The sheet viewer and its tools stay. `takeoffs` permissions govern every view and action. Estimate, Pack and Safety stay on the proposal.

## Direction contract

THESIS: You measure on the drawing and ask for the result in your own words. Refuses the category default, where a person fills a bill of quantities and the drawing is an attachment.

OWN-WORLD: White work surface, `surface-alt` side panels, ink-dark app rail, brand blue `#004DE7` for actions and measured shapes, Panda violet `#5A3DD0` only where Panda acts. Plus Jakarta Sans. List rows, pill chips, 10px controls, 14px panels.

STORY: The person sees their drawing first, understands that every result comes from what they drew, and trusts a result because it says when it is out of date.

FIRST VIEWPORT: Job folder at `/measure/:id`: a Drawings list and a Documents list, primary action Measure top right. Drawing workspace at `/measure/:id/sheet/:sheetId`: drawings rail left, sheet centre with tool palette, Panda request bar docked under the sheet, Results shelf right. Review mode swaps the shelf for the live schedule table beside the sheet.

FORM: Ask Panda for the workspace (position 3 of 7), Job folder for the take-off home (position 6), Live schedule for review with other people (position 4). seed:ca2435b091e108a5

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

Signature interaction: selecting a result or a schedule row lights the shape that produced it, and a changed shape marks every document made from it as out of date.

## Unresolved

- What "collaborating" means for the live schedule: a review mode any person can switch to, or a view that appears when a second person joins.
- Millimetre display for interior work.
- Feature flag or on for every organization.
- Where take-off drawing revisions are stored against existing proposal drawings.
