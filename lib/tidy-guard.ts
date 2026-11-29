// Guards on what the background tidy (lib/ai/refine.ts, run after a quick
// capture) may change. The model is asked to behave; these make sure it does.
// Pure, so it can be tested.

const DUE_LINE = /^DUE:.*$/m;

/** Bug bash K1: a capture saved with "DUE: Friday 2026-12-04" keeps exactly
 *  that line as the last line of its notes, whatever the tidy wrote. */
export function keepDueLine(before: string | undefined | null, tidied: string): string {
  const due = (before ?? "").match(DUE_LINE)?.[0]?.trim();
  if (!due) return tidied;
  const rest = tidied
    .split("\n")
    .filter((line) => !/^DUE:/.test(line.trim()))
    .join("\n")
    .trim();
  return rest ? `${rest}\n${due}` : due;
}
