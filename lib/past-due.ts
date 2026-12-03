// Bug bash K24: students see "Past due", never "Overdue". Model-written text
// (the daily brief, chat replies) can still say "overdue", so it is reworded
// before it is shown. Pure, unit tested in past-due.test.ts.

/** "Overdue" → "Past due", "overdue" → "past due", "OVERDUE" → "PAST DUE". */
export function sayPastDue(text: string): string {
  return text.replace(/\bover-?due\b/gi, (w) => (w === w.toUpperCase() ? "PAST DUE" : w[0] === "O" ? "Past due" : "past due"));
}
