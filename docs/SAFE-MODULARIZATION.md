# Safe modularization

## Phase 1 — extracted CSS

The existing inline styles have been moved, without rewriting their rules, into `css/americanhood.css`.

- `americanhood.html` loads the stylesheet from a relative path.
- `android-app/scripts/prepare-web.mjs` copies the `css/` directory into Capacitor's `www/` bundle.
- The Android and Live Tester workflows watch the extracted asset directories.
- The late style element created dynamically by the game remains in place; it is runtime-generated and was deliberately not extracted.

## Phase 2 — extracted game JavaScript

The large inline game script was moved byte-for-byte into `js/americanhood.js`.

- It remains one **classic, parser-blocking script** (no `type="module"`, no `async`, no bundler).
- Its position in the document is unchanged, after the Socket.IO script, so dependency and initialization order remain the same.
- The script body was checked for JavaScript syntax after extraction.
- Android packaging copies both `css/` and `js/` into the WebView bundle.
- The Live Tester container serves both asset directories; browser smoke tests serve the same local files.
- The game logic itself was not rewritten as part of this mechanical move.

## Verification and migration rules

1. Keep `main` untouched until the pull request's checks pass and the packaged APK is smoke-tested.
2. Preserve classic-script compatibility until global dependencies and top-level lexical bindings are mapped.
3. Do not split the large game script into independently loaded files just by cutting at function boundaries: declarations, closures, initialization order, and shared state must be mapped first.
4. Keep each future extraction small, reversible, and covered by browser and Android checks.
5. Do not treat a successful APK build alone as proof that the game works in Android WebView.

## Next phases

1. Add automated source and asset-path checks, plus reliable Android WebView smoke coverage.
2. Map the large script's sections, globals, closures, and initialization dependencies.
3. Extract genuinely independent helpers first, then UI/audio/save/auth, and finally gameplay systems.
4. Only consider ES modules or a bundler after the dependency graph is understood and tested.
