---
name: verify-mosaic
description: >-
  Verify @clerk/mosaic changes in a real browser via Swingset using the repo-owned
  control-swingset CLI, capturing visual and accessibility evidence for PRs.
---

# verify-mosaic

Always drive Swingset and `agent-browser` through `packages/mosaic/.claude/skills/verify-mosaic/bin/control-swingset` (run it with no args for usage and subcommand details). Never invoke bare `agent-browser`.

## Workflow

`up` → `doctor` → `ab ...` (inspect/capture) → `evidence` → `attach` → `down`.

## Browser-automation gotchas

- Wrap `ab eval` scripts in an IIFE `(() => { ... })()`.
- Wait on a real DOM selector (`wait '<selector>'`), not `wait --url`.
- Set viewport (`set viewport W H`) **before** `open`.
- Match element refs with `e[0-9]\+` in grep.
- If you hit `CDP response channel closed`, reopen the URL in the existing session before retrying.
- Hide the Next.js dev badge (`nextjs-portal{display:none!important}`) before screenshots. If an element screenshot shifts unexpectedly, capture `.not-prose`.
- After editing `*.styles.ts`, bust Swingset's `.next` cache if StyleX CSS doesn't reflect the edit.
- Dark mode persists in `localStorage`; reset it explicitly when comparing light and dark. Sidebar groups start collapsed; horizontal tables scroll via Arrow keys.

## Proof bar

- Drive real user input (clicks, typing, keyboard nav) rather than synthetic DOM state.
- Pair every screenshot with an ARIA snapshot or attribute dump, and inspect screenshots visually with the Read tool before attaching.
- Prove checks can fail (control capture or before/after).
- Check light + dark and LTR + RTL on styled components; check default, error, and Chaos states on features; check keyboard-only + focus return on primitives.
- Report any unreachable entry points honestly (Live Sandbox requires `.env.local`; Playwright integration requires secrets).
