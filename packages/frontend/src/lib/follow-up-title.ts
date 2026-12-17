const FOLLOW_UP_TITLE_CHARS = 80;

/** The comment's first sentence when it fits, else cut at a word: never mid-word ("... Can we"). */
export function followUpTitle(text: string): string {
  const clean = text.trim().replace(/\s+/g, " ");
  const sentence = clean.split(/(?<=[.?!])\s/)[0] ?? clean;
  if (sentence.length <= FOLLOW_UP_TITLE_CHARS) return sentence;
  const cut = clean.slice(0, FOLLOW_UP_TITLE_CHARS);
  const space = cut.lastIndexOf(" ");
  return `${(space > FOLLOW_UP_TITLE_CHARS / 2 ? cut.slice(0, space) : cut).replace(/[\s,;:—-]+$/, "")}…`;
}
