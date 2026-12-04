# AGENTS.md — `@clerk/expo`

Applies to `packages/expo`, `packages/expo-native-components`, `packages/expo-google-signin`, and `packages/expo-biometrics` (including Swift/Kotlin).

## Rules

- **Device proof bar**: Prove any UI, auth, or native-sync change on an iOS simulator or Android emulator with `.claude/skills/verify-clerk-expo/SKILL.md` (`integration/expo-native/`) before calling it done. Capture before/after evidence for every touched screen and untouched state.
- **Unreachable states**: If a state cannot be reached cleanly on a dev instance, use an uncommitted local patch applied identically to before/after local builds and disclose it explicitly in the PR description.
- **Platform-constraint comments (carve-out from root `AGENTS.md`)**: In Expo/Swift/Kotlin code, brief comments explaining non-obvious platform, OS, or SDK constraints are permitted (alongside license headers, public API JSDoc, and `// MARK:` / `// region`).
