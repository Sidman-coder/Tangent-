"use client";

import { CloudOff } from "lucide-react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";

/** In place of a page's skeleton when its data couldn't load (B17). The app
 *  state keeps retrying every few seconds, so this clears itself when the
 *  connection is back; "Try again" asks right away. */
export default function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert">
      <EmptyState
        icon={<CloudOff size={20} strokeWidth={1.75} aria-hidden="true" />}
        title="Can't reach Tangent right now."
        action={
          <Button variant="secondary" onClick={onRetry}>
            Try again
          </Button>
        }
      >
        Your things are safe. Tangent keeps trying on its own.
      </EmptyState>
    </div>
  );
}
