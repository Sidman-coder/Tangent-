"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import ActionReceipt from "@/components/ActionReceipt";
import { useAppState, useUserTimezone } from "@/components/AppStateProvider";
import { usePipelineV2 } from "@/components/PipelineFlag";
import Button from "@/components/ui/Button";
import IconButton from "@/components/ui/IconButton";
import Sheet from "@/components/ui/Sheet";
import { OPEN_RECENT_CHANGES_EVENT, changeTime, clearChanges, readClearedChanges, recentUndoable, type UndoRecord } from "@/lib/undo-events";

/**
 * "Recent changes": the student's last 10 changes that can still be undone,
 * newest first, each with Undo (the existing /api/actions route). Opened from
 * the Calendar page and the command palette ("Undo recent change"); mounted
 * once in AppShell. Each one can be cleared, and so can the whole list (beta
 * feedback, Dec 2026: it stayed up and couldn't be deleted).
 */
export default function RecentChanges() {
  const { refresh } = useAppState();
  const tz = useUserTimezone();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<UndoRecord[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cleared, setCleared] = useState<ReadonlySet<string>>(new Set());
  // Pipeline V2: undo entries Tangent AI made get a Details link to Settings › AI Activity.
  const v2 = usePipelineV2();
  const [aiIds, setAiIds] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    setError(null);
    if (v2) {
      void fetch("/api/ai-activity?only=action_ids", { cache: "no-store" })
        .then((r) => (r.ok ? (r.json() as Promise<{ actionIds?: string[] }>) : null))
        .then((d) => setAiIds(new Set(d?.actionIds ?? [])))
        .catch(() => {});
    }
    try {
      const res = await fetch("/api/actions?limit=50", { cache: "no-store" });
      const data = (await res.json()) as { ok?: boolean; actions?: UndoRecord[] };
      if (!res.ok || !data.ok) throw new Error();
      setItems(recentUndoable(data.actions ?? []));
    } catch {
      setItems([]);
      setError("Couldn't load your recent changes.");
    }
  }, [v2]);

  useEffect(() => {
    const onOpen = () => {
      setOpen(true);
      setItems(null);
      setCleared(readClearedChanges());
      void load();
    };
    window.addEventListener(OPEN_RECENT_CHANGES_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_RECENT_CHANGES_EVENT, onOpen);
  }, [load]);

  const close = () => setOpen(false);
  const shown = (items ?? []).filter((r) => !cleared.has(r.id));

  return (
    <Sheet open={open} onClose={close} title="Recent changes" closeLabel="Close recent changes" className="changes-sheet">
      {items === null ? (
        <p className="changes-note">Loading…</p>
      ) : shown.length === 0 ? (
        <p className="changes-note">{error ?? "Nothing to undo. Changes you or Tangent make show up here."}</p>
      ) : (
        <>
          <div className="changes-top">
            <p className="changes-note">Clearing one only takes it off this list.</p>
            <Button variant="ghost" size="sm" onClick={() => setCleared(clearChanges(shown.map((r) => r.id)))}>
              Clear all
            </Button>
          </div>
          <ul className="changes-list">
            {shown.map((r) => (
              <li key={r.id}>
                <ActionReceipt actionId={r.id} label={`${r.summary} · ${changeTime(r.createdAt, new Date(), tz)}`} onUndone={() => void refresh()} />
                {aiIds.has(r.id) && (
                  <Link className="action-receipt-details" href={`/settings/activity?activity=${encodeURIComponent(`action:${r.id}`)}`} onClick={close}>
                    Details
                  </Link>
                )}
                <IconButton label={`Clear: ${r.summary}`} noTooltip icon={<X size={16} strokeWidth={1.75} aria-hidden="true" />} onClick={() => setCleared(clearChanges([r.id]))} />
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
