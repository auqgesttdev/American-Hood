# Safe modularization

## Phase 1 — extracted CSS

The existing inline styles have been moved, without rewriting their rules, into `css/americanhood.css`.

- `americanhood.html` loads the stylesheet from a relative path.
- `android-app/scripts/prepare-web.mjs` copies the `css/` directory into Capacitor's `www/` bundle.
- The Android APK workflow watches `css/**` so stylesheet changes trigger a rebuild.
- The late style element created by the existing game script remains in place; it is runtime-generated and was deliberately not extracted.
- JavaScript, game state, script execution order, and gameplay logic are unchanged in this phase.

## Rules for later phases

1. Keep the current single-file game as the rollback baseline until each extracted subsystem passes tests.
2. Extract JavaScript only after mapping global dependencies and execution order.
3. Preserve classic-script compatibility initially; do not casually convert the game to ES modules because top-level lexical bindings and load order may change.
4. Keep each migration small and reversible.
5. Build and test the Android APK after every meaningful extraction. Do not merge a phase solely because the browser preview works.

## Planned order

1. CSS extraction (this phase).
2. Automated source checks and Android WebView smoke tests.
3. Identify JavaScript subsystem boundaries and dependencies.
4. Extract low-coupling helpers first, then UI/audio/save/auth, then gameplay systems.
5. Only consider ES modules or a bundler after the dependency graph is understood.
