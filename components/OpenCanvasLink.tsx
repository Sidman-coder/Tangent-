import { ExternalLink } from "lucide-react";

/** Opens the student's own Canvas, or one assignment in it, in a new tab
 *  (beta feedback, Dec 2026). */
export default function OpenCanvasLink({ href, label = "Open Canvas", variant = "secondary" }: { href: string; label?: string; variant?: "secondary" | "soft" }) {
  return (
    <a className={`ui-button ui-button--${variant} ui-button--sm`} href={href} target="_blank" rel="noreferrer">
      <ExternalLink size={14} strokeWidth={1.75} aria-hidden="true" />
      <span>{label}</span>
      <span className="ui-visually-hidden"> (new tab)</span>
    </a>
  );
}
