/** How many lines a month cell has room for: its tasks plus "+N more".
 *
 *  The sizes match `app/(app)/calendar/calendar.css` (search "month-fit"):
 *  the cell's padding (8px top, 10px bottom), the 26px day number, the 6px gap
 *  under it, and one-line 20px chips 2px apart. Measured from the grid's real
 *  row height, so 5-week and 6-week months and short windows both fit, and the
 *  cells never grow into the next week. */
export const MONTH_CELL_CHROME = 8 + 26 + 6 + 10;
export const MONTH_CHIP_HEIGHT = 20;
export const MONTH_CHIP_GAP = 2;

export function monthLinesThatFit(rowHeight: number): number {
  if (!Number.isFinite(rowHeight) || rowHeight <= 0) return 3;
  const room = rowHeight - MONTH_CELL_CHROME + MONTH_CHIP_GAP;
  const lines = Math.floor(room / (MONTH_CHIP_HEIGHT + MONTH_CHIP_GAP));
  return Math.min(8, Math.max(1, lines));
}

/** The tasks a cell shows and how many go under "+N more". With more tasks
 *  than lines, the last line is "+N more", so it never says "+1 more" when
 *  that one task would have fitted in its place. */
export function splitForCell<T>(ordered: readonly T[], lines: number): { shown: T[]; more: number } {
  const fits = Math.max(1, lines);
  const shown = ordered.length > fits ? ordered.slice(0, fits - 1) : ordered.slice();
  return { shown, more: ordered.length - shown.length };
}
