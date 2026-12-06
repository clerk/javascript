# @clerk/expo

These rules apply to `@clerk/expo` and to the Swift and Kotlin code under `packages/expo-native-components`, `packages/expo-google-signin`, and `packages/expo-biometrics`, in addition to the root `AGENTS.md`.

## Comments

- Keep comments only when they explain a constraint from a platform, library, or spec we cannot change, plus license headers, public API doc comments, and `// MARK:` / `// region` markers. Do not leave commented-out code.

## Verifying changes

- Prove every change to `@clerk/expo` or `@clerk/expo-native-components` on a simulator or emulator (using `.claude/skills/verify-clerk-expo/SKILL.md` or your own app) before calling it done. If you could not run on a device at all, say so in the PR.
- Put before/after screenshots or video in the PR description (never in a PR comment), laid out side by side as `attach` does, covering every touched screen and an unchanged control state.
- When a state cannot be reached under standard instance settings, force it with an uncommitted local patch on both builds and disclose what the patch changed in the PR description.
