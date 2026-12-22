"use client";

import Link from "next/link";
import SettingsPageHeader from "@/components/settings/SettingsPageHeader";
import SettingRow from "@/components/ui/SettingRow";
import SettingsSection from "@/components/ui/SettingsSection";

// Where a paid plan would live (beta feedback, Dec 2026: "you have to make
// space for it"). Nothing is sold here: no price, no checkout and no card until
// the founders decide pricing (docs/tangent/PROJECT.md, "planned, not built").

const FREE = [
  { label: "Adding things", help: "Type it or say it, on your phone or your computer." },
  { label: "Your calendar", help: "School, projects and everything else in one week." },
  { label: "Canvas", help: "Your due dates, kept up to date." },
  { label: "New times when you miss a step", help: "Moved to days with room, with Undo." },
];

const MORE = [
  { label: "Plans for as many big goals as you want", help: "Broken into small steps, resized by how the last ones went." },
  { label: "Big weeks", help: "What's due and how soon, and one tap to move what can wait." },
];

export default function PlanSettingsPage() {
  return (
    <>
      <SettingsPageHeader page="plan" />
      <SettingsSection title="Free pilot">
        <SettingRow label="You have everything" help="Tangent is free while we're testing it. There's no card on file and nothing to cancel." />
      </SettingsSection>
      <SettingsSection title="Staying free" description="Our plan is to keep these free after the pilot.">
        {FREE.map((r) => (
          <SettingRow key={r.label} label={r.label} help={r.help} />
        ))}
      </SettingsSection>
      <SettingsSection
        title="What a paid plan could add"
        description="All of this is included for you now. Nothing is decided yet."
        footer={
          <p className="settings-group-note">
            You&apos;d hear from us first, and you&apos;d never be charged without choosing it. Would you pay for this? <Link href="/settings/privacy">Tell us</Link>.
          </p>
        }
      >
        {MORE.map((r) => (
          <SettingRow key={r.label} label={r.label} help={r.help} />
        ))}
      </SettingsSection>
    </>
  );
}
