"use client";

// The tutorial, offered once on Home to a new student (beta feedback, Dec
// 2026). It never starts by itself, and one tap puts it away for good.

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import { TOUR_ACTIVE_KEY, TOUR_DONE_KEY, TOUR_EVENT, TOUR_LENGTH } from "@/components/FeatureTour";

export function useWelcome(): [boolean, () => void] {
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      // The tour comes back to Home for its last stop, before it counts as done.
      setShow(window.localStorage.getItem(TOUR_DONE_KEY) !== "1" && window.sessionStorage.getItem(TOUR_ACTIVE_KEY) !== "1");
    } catch {}
    const hide = () => setShow(false);
    window.addEventListener(TOUR_EVENT, hide);
    return () => window.removeEventListener(TOUR_EVENT, hide);
  }, []);
  const skip = () => {
    setShow(false);
    try {
      window.localStorage.setItem(TOUR_DONE_KEY, "1");
    } catch {}
  };
  return [show, skip];
}

export default function WelcomeCard({ onSkip }: { onSkip: () => void }) {
  return (
    <section className="home-focus home-welcome" aria-labelledby="welcome-title">
      <div>
        <h2 id="welcome-title">New here? See how Tangent works</h2>
        <p>{TOUR_LENGTH} quick stops, under a minute. You can replay it from Settings.</p>
      </div>
      <div className="home-welcome-actions">
        <Button variant="ghost" size="sm" onClick={onSkip}>
          Skip
        </Button>
        <Button variant="soft" size="sm" onClick={() => window.dispatchEvent(new Event(TOUR_EVENT))}>
          Show me
        </Button>
      </div>
    </section>
  );
}
