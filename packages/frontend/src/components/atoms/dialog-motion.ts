// One open and close motion for every centred dialog. It enters fast and
// settles (strong ease-out), leaves a little quicker than it came, and scales
// from its centre because a modal has no trigger to grow from.
export const DIALOG_BACKDROP_MOTION =
  "transition-opacity duration-200 ease-out data-[starting-style]:opacity-0 data-[ending-style]:opacity-0 data-[ending-style]:duration-150 motion-reduce:transition-none";

export const DIALOG_POPUP_MOTION =
  "origin-center transition-[opacity,scale] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] data-[starting-style]:scale-[0.96] data-[starting-style]:opacity-0 data-[ending-style]:scale-[0.98] data-[ending-style]:opacity-0 data-[ending-style]:duration-150 motion-reduce:transition-none";

/** The title of a dialog or drawer: one size everywhere. */
export const DIALOG_TITLE = "text-body-m font-semibold text-ink text-balance";

/** The dim behind any dialog or drawer. */
export const DIALOG_BACKDROP = `fixed inset-0 bg-black/40 ${DIALOG_BACKDROP_MOTION}`;

// A side drawer slides in from the right on the drawer curve and leaves faster.
export const DRAWER_POPUP_MOTION =
  "transition-transform duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] data-[starting-style]:translate-x-full data-[ending-style]:translate-x-full data-[ending-style]:duration-200 motion-reduce:transition-none";
