"use client";

// Home before anything has been added. Shows what to say, one tap from trying
// it: an example lands in the box for the student to change, and is never sent
// for them.

import { CalendarClock, GraduationCap, Rocket } from "lucide-react";
import { fillHomeComposer } from "@/lib/home-intent";

const STARTERS = [
  { icon: GraduationCap, label: "Something due", say: "Chem test Friday, help me study for it" },
  { icon: CalendarClock, label: "Something every week", say: "Robotics 4:30 to 6:30 every Tuesday" },
  { icon: Rocket, label: "A big goal", say: "I want to start a tutoring club" },
];

export default function StarterCard() {
  return (
    <section className="today-starters" aria-labelledby="starters-title">
      <h2 id="starters-title">Start with one thing on your mind</h2>
      <p>Tangent finds the time for it, and finds a new time if you miss it.</p>
      <ul>
        {STARTERS.map(({ icon: Icon, label, say }) => (
          <li key={label}>
            <button type="button" onClick={() => fillHomeComposer(say)}>
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
              <span>
                <span className="today-starter-label">{label}</span>
                <span className="today-starter-say">“{say}”</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
