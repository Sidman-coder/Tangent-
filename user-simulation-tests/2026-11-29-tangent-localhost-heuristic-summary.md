# 🧪 tangent-localhost — Site

> 2026-11-29 · Heuristic review · 🌐 local Playwright, iPhone 13 390x844, signed in (test account B) · 8-page cap hit

**In one line:** 18 findings and none blocking. The biggest risk is the icon-only project delete beside Plan/Map, which has no undo.

## 🎯 What to do
| # | Action | Fixes | Seen by | Criticality |
|---|--------|-------|---------|-------------|
| 1 | Move "Delete this Tangent" into an overflow menu; add undo toast | F11 | Power Avg Low-lit | 🔴 High |
| 2 | Point the header logo to Home instead of the To do page | F07 | Power Avg | 🟠 Medium |
| 3 | Rename "Go to it" to "Pick a time" on project steps | F17 | Power Avg | 🟠 Medium |
| 4 | Show 2–3 "Coming up" items on Home; list projects first on Projects | F13 F16 | Power Avg | 🟠 Medium |

## 🔎 What we found
| ID | What happens | Where | Seen by | Criticality |
|----|--------------|-------|---------|-------------|
| F11 | Unlabeled trash sits beside Plan/Map toggle, no undo | Project page | Power Avg Low-lit | 🔴 High |
| F07 | Logo opens a second "home" with no main nav | Header → To do page | Power Avg | 🟠 Medium |
| F17 | Three scheduling buttons per step; unclear which adds to calendar | Project page | Power Avg | 🟠 Medium |
| F13 F16 | Existing work hidden: bare "Coming up" count, composer above projects | Home, Projects | Power Avg | 🟠 Medium |

Fixed or resolved since the review: F05 (B30), F04's contradicting note (B31) and F01 (B32). Delete (F11) and "Forget everything" (F12) already ask for confirmation, but F11's placement and missing undo are still open.

## 💭 How they felt
| User | Result | Start → end | Turning point | In their words |
|------|--------|-------------|---------------|----------------|
| Power · power student | 5 of 18 marked important | — | F11 · Project page | "One slip like that and I'd stop trusting the app" |
| Avg · average student | 5 of 18 marked important | — | F11 · Project page | "I'd stop trusting the app with my real deadlines." |
| Low-lit · low-literacy parent | 5 of 18 marked important | — | F11 · Project page | "leaves me scared to touch anything" |

## 🧭 Where it breaks most
| Heuristic | Findings | Worst case |
|-----------|----------|------------|
| Match with the real world | 4 | Unstarted step filed under "What you already do" (F04) |
| Consistency and standards | 4 | Logo leads to a second home (F07) |
| Aesthetic and minimalist design | 4 | Three competing scheduling buttons per step (F17) |

## ✅ What works (don't touch)
| What | Seen by |
|------|---------|
| Clear back links and a visible "All" default on every screen | 🔍 |
| Example chips, category filters and calendar view tabs speed things up | 🔍 |
| Delete and "Forget everything" both ask before acting | 🔍 (code check) |

Not evaluated: 7 Settings subpages, including the help content at /settings/privacy, and no error states.

---
**📄 Reports:** [Heuristic](heuristic/results/2026-11-29-heuristic-tangent-localhost-site-bugbash.md)
