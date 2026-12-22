"use client";

// "Your week": how much got done, and what slipped but wasn't dropped.

import { openRecentChanges } from "@/lib/undo-events";
import { recapLine, type WeekRecap } from "@/lib/week-recap";

export default function WeekCard({ recap }: { recap: WeekRecap }) {
  const { done, total, percent } = recap;
  return (
    <section className="home-week" aria-labelledby="home-week-title">
      <div className="home-week-head">
        <h2 id="home-week-title">Your week</h2>
        {total > 0 && (
          <p>
            <strong>{done}</strong> of {total} done
          </p>
        )}
      </div>
      {total > 0 && (
        <div className="home-week-bar" role="progressbar" aria-label="Done this week" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span style={{ width: `${percent}%` }} />
        </div>
      )}
      <div className="home-week-foot">
        <p>{recapLine(recap)}</p>
        <button type="button" onClick={openRecentChanges}>
          Recent changes
        </button>
      </div>
    </section>
  );
}
