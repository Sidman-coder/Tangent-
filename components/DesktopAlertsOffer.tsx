"use client";

// The offer to turn on desktop alerts, inside the notifications panel where
// it's relevant. It used to be a popup over every page (Dec 2026 declutter).
// Asked once: any answer, here or in the browser, hides it for good. Settings ›
// Notifications can always change it.

import { useEffect, useState } from "react";
import Button from "@/components/ui/Button";
import {
  getDesktopNotifPermission,
  hasPromptedForDesktopNotifs,
  isDesktopNotifSupported,
  markPromptedForDesktopNotifs,
  requestDesktopNotifPermission,
} from "@/lib/desktop-notifications";

export default function DesktopAlertsOffer() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    // A phone browser can't show these, so there's nothing to offer.
    const computer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    setShow(computer && isDesktopNotifSupported() && getDesktopNotifPermission() === "default" && !hasPromptedForDesktopNotifs());
  }, []);
  if (!show) return null;

  return (
    <div className="notif-offer">
      <p>Get an alert on this computer when something&apos;s due. It works while Tangent is open in a tab.</p>
      <div>
        <Button size="sm" variant="soft" onClick={() => void requestDesktopNotifPermission().finally(() => setShow(false))}>
          Turn on
        </Button>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => {
            markPromptedForDesktopNotifs();
            setShow(false);
          }}
        >
          No thanks
        </Button>
      </div>
    </div>
  );
}
