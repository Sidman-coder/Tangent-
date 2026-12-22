"use client";

// The Tangent tour: a short walk through the loop, spotlighting the real control and saying what it does in a sentence or two. It moves between
// pages itself, waits for each control to appear, and falls back to a centred
// card when a control isn't on screen (a phone, an empty state).
//
// Mounted in app/(app)/layout.tsx, outside AppShell, so it survives full-screen
// pages. Starts on TOUR_EVENT: from Home's welcome card or from Settings.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { useReducedMotion } from "motion/react";
import { claimOverlay, releaseOverlay } from "@/lib/first-run-gates";
import "./feature-tour.css";

export const TOUR_EVENT = "tangent:tour";
export const TOUR_DONE_KEY = "tangent-tour-done";
/** Set for as long as the tour runs, so pages it revisits don't offer it again. */
export const TOUR_ACTIVE_KEY = "tangent-tour-active";

function setActive(on: boolean) {
  try {
    if (on) window.sessionStorage.setItem(TOUR_ACTIVE_KEY, "1");
    else window.sessionStorage.removeItem(TOUR_ACTIVE_KEY);
  } catch {}
}

type Step = {
  route: string;
  /** CSS selectors to spotlight, first visible one wins. None = centred card. */
  target?: string[];
  title: string;
  body: string;
};

// Five stops (Dec 2026, was fourteen): the loop, not every control.
const STEPS: Step[] = [
  {
    route: "/",
    target: [".add-flow.is-hero"],
    title: "Tell it anything",
    body: "Type it, or tap the mic and say it: “chem test Friday”, “robotics Tuesdays 4:30 to 6:30”. Tangent puts it on your calendar, or breaks something big into steps.",
  },
  {
    route: "/",
    target: [".today-part", ".today-nextup", ".today-sections"],
    title: "See what's next",
    body: "Your day, in order. Check things off here. If one is too big or today won't work, Tangent splits it or finds another day.",
  },
  {
    route: "/calendar",
    target: [".cal-bar"],
    title: "Your whole week, in one place",
    body: "School, projects and everything else together. Tap anything to change its day or time.",
  },
  {
    route: "/settings/schedule",
    target: ["#connections"],
    title: "Connect Canvas",
    body: "Due dates come in by themselves, and Tangent plans around them. You can bring in Google, Apple or Outlook calendars too.",
  },
  {
    route: "/",
    title: "When a plan slips, Tangent catches it",
    body: "Missed a step? It gets a new time, not a red mark. Every change has Undo. Tangent works on your phone and your computer.",
  },
];
export const TOUR_LENGTH = STEPS.length;

type Rect = { x: number; y: number; w: number; h: number };
const PAD = 8;

function findTarget(selectors?: string[]): HTMLElement | null {
  for (const sel of selectors ?? []) {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

const sameRoute = (route: string) => route;

/** `toPath` lets the /dev sample pages stand in for the real ones. */
export default function FeatureTour({ toPath = sameRoute }: { toPath?: (route: string) => string }) {
  const router = useRouter();
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const [index, setIndex] = useState<number | null>(null);
  const [rect, setRect] = useState<Rect | null>(null);
  const [ready, setReady] = useState(false);
  const targetRef = useRef<HTMLElement | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const step = index === null ? null : STEPS[index];

  const end = useCallback(() => {
    setIndex(null);
    setRect(null);
    setActive(false);
    try {
      window.localStorage.setItem(TOUR_DONE_KEY, "1");
    } catch {}
  }, []);

  // The tour holds the shared overlay slot while it runs (overnight C01).
  useEffect(() => {
    if (index === null) return;
    claimOverlay("tour");
    return () => releaseOverlay("tour");
  }, [index === null]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const start = () => {
      setActive(true);
      setReady(false);
      setIndex(0);
    };
    window.addEventListener(TOUR_EVENT, start);
    return () => window.removeEventListener(TOUR_EVENT, start);
  }, []);

  // Go to the step's page, then wait for its control to exist.
  useEffect(() => {
    if (!step) return;
    setReady(false);
    targetRef.current = null;
    if (pathname !== toPath(step.route)) {
      router.push(toPath(step.route));
      return;
    }
    let tries = 0;
    let timer = 0;
    const look = () => {
      const el = findTarget(step.target);
      if (el || !step.target || tries++ > 25) {
        targetRef.current = el;
        if (el) el.scrollIntoView({ block: "center", behavior: reduced ? "auto" : "smooth" });
        window.setTimeout(() => setReady(true), el ? 260 : 0);
        return;
      }
      timer = window.setTimeout(look, 120);
    };
    // Give the page a beat to draw (its entrance animation) first.
    timer = window.setTimeout(look, 250);
    return () => window.clearTimeout(timer);
  }, [step, pathname, router, reduced, toPath]);

  // Track the control while it moves (scroll, resize, layout).
  useLayoutEffect(() => {
    if (!ready) return;
    let raf = 0;
    const measure = () => {
      const el = targetRef.current;
      if (el && el.isConnected) {
        const r = el.getBoundingClientRect();
        setRect((prev) =>
          prev && Math.abs(prev.x - r.left) < 0.5 && Math.abs(prev.y - r.top) < 0.5 && Math.abs(prev.w - r.width) < 0.5 && Math.abs(prev.h - r.height) < 0.5
            ? prev
            : { x: r.left, y: r.top, w: r.width, h: r.height }
        );
      } else {
        setRect(null);
      }
      raf = requestAnimationFrame(measure);
    };
    measure();
    return () => cancelAnimationFrame(raf);
  }, [ready, index]);

  const go = useCallback(
    (delta: number) => {
      setIndex((i) => {
        if (i === null) return i;
        const n = i + delta;
        if (n < 0) return 0;
        if (n >= STEPS.length) {
          window.setTimeout(end, 0);
          return i;
        }
        return n;
      });
    },
    [end]
  );

  useEffect(() => {
    if (index === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") end();
      else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, go, end]);

  useEffect(() => {
    if (ready) cardRef.current?.focus();
  }, [ready, index]);

  if (index === null || !step || typeof document === "undefined") return null;

  const spot = ready && rect ? { x: rect.x - PAD, y: rect.y - PAD, w: rect.w + PAD * 2, h: rect.h + PAD * 2 } : null;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(360, vw - 32);
  // Below the spotlight if there's room, else above, else centred.
  // No transforms here: the card's own entrance animation owns transform.
  let cardStyle: React.CSSProperties = { left: (vw - cardW) / 2, top: Math.max(16, vh / 2 - 110), width: cardW };
  if (spot) {
    const left = Math.min(Math.max(16, spot.x + spot.w / 2 - cardW / 2), vw - cardW - 16);
    if (spot.y + spot.h + 230 < vh) cardStyle = { left, top: spot.y + spot.h + 14, width: cardW };
    else if (spot.y > 240) cardStyle = { left, bottom: vh - spot.y + 14, width: cardW };
  }
  const isLast = index === STEPS.length - 1;
  const spring = reduced ? { duration: 0 } : ({ type: "spring", visualDuration: 0.4, bounce: 0 } as const);

  return createPortal(
    <div className="tour-root" aria-live="polite">
      <svg className="tour-scrim" width="100%" height="100%" aria-hidden="true">
        <defs>
          <mask id="tour-hole">
            <rect width="100%" height="100%" fill="white" />
            {spot && (
              <m.rect
                initial={false}
                // attrX/attrY move the rect itself; x/y would be a CSS
                // transform, which an SVG mask ignores.
                animate={{ attrX: spot.x, attrY: spot.y, width: spot.w, height: spot.h }}
                transition={spring}
                rx={14}
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="rgb(0 0 0 / 0.42)" mask="url(#tour-hole)" />
      </svg>
      {spot && (
        <m.div
          className="tour-ring"
          initial={false}
          animate={{ left: spot.x, top: spot.y, width: spot.w, height: spot.h }}
          transition={spring}
          aria-hidden="true"
        />
      )}
      {/* Clicks outside the card are swallowed so the page underneath stays put. */}
      <div className="tour-blocker" onClick={(e) => e.stopPropagation()} />

      <m.div
        key={index}
        ref={cardRef}
        className="tour-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tour-title"
        tabIndex={-1}
        style={cardStyle}
        initial={reduced ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: ready ? 1 : 0, y: 0 }}
        transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
      >
        <p className="tour-count">
          {index + 1} of {STEPS.length}
        </p>
        <h2 id="tour-title">{step.title}</h2>
        <p className="tour-body">{step.body}</p>
        <div className="tour-actions">
          {index === 0 ? (
            <button type="button" className="tour-quiet" onClick={end}>
              Not now
            </button>
          ) : (
            <button type="button" className="tour-quiet" onClick={() => go(-1)}>
              Back
            </button>
          )}
          <span className="tour-spacer" />
          {isLast ? (
            <button type="button" className="tour-primary" onClick={end}>
              Done
            </button>
          ) : (
            <button type="button" className="tour-primary" onClick={() => go(1)}>
              Next
            </button>
          )}
        </div>
      </m.div>
    </div>,
    document.body
  );
}
