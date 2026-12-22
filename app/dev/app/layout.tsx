"use client";

import FeatureTour from "@/components/FeatureTour";
import MotionProvider from "@/components/MotionProvider";

// The tour outlives page changes, so like the real app it is mounted above them.
const SAMPLE: Record<string, string> = { "/": "/dev/app/today", "/calendar": "/dev/app/calendar", "/settings/schedule": "/dev/app/settings-schedule" };
const toSample = (route: string) => SAMPLE[route] ?? route;

export default function SampleLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV !== "development") return children;
  return (
    <MotionProvider>
      {children}
      <FeatureTour toPath={toSample} />
    </MotionProvider>
  );
}
