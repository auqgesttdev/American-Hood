# Safe modularization

## Phase 1 — extracted CSS

The existing inline styles were moved, without rewriting their rules, into `css/americanhood.css`.

- `americanhood.html` loads the stylesheet from a relative path.
- `android-app/scripts/prepare-web.mjs` copies the `css/` directory into Capacitor's `www/` bundle.
- The Android and Live Tester workflows watch the extracted asset directories.
- The late style element created dynamically by the game remains in place; it is runtime-generated and was deliberately not extracted.

## Phase 2 — extracted game JavaScript

The large inline game script was moved byte-for-byte into `js/americanhood.js`.

- It remains one **classic, parser-blocking script** (no `type="module"`, no `async`, no runtime loader).
- Its position in the document is unchanged, after the Socket.IO script, so dependency and initialization order remain the same.
- Android packaging copies both `css/` and `js/` into the WebView bundle.
- The Live Tester container serves both asset directories; browser smoke tests serve the same local files.

## Phase 3 — split the 5,656-line game source into maintainable files

The 637 KB game script is now maintained as **19 ordered source files** under `js/modules/`. The largest source part is 556 lines; most are between 120 and 455 lines. The generated `js/americanhood.js` remains the exact concatenation of those parts.

- `scripts/build-game.mjs` is the single source-order manifest and deterministic build step.
- Run `node scripts/build-game.mjs` after editing source parts to rebuild the browser bundle.
- Run `node scripts/build-game.mjs --check` to verify that the committed bundle exactly matches all 19 source parts.
- The split preserves every original byte and the original outer IIFE closure. It does **not** change game logic, global scope, declaration order, or initialization timing.
- The browser, Android APK, and Live Tester workflows verify the bundle before running their tests/builds.
- Android packaging and the Live Tester continue to consume the generated `js/americanhood.js`, not the source fragments.

### Source map

| File | Responsibility |
|---|---|
| `00-auth-and-runtime.js` | Runtime error reporting, API, authentication |
| `01-audio-and-character-customization.js` | Sound, skins, character appearance |
| `02-save-and-single-campaign.js` | Save data and single-player campaign persistence |
| `03-world-state-and-core-constants.js` | Shared state, world constants, core objects |
| `04-ui-controls-and-chat.js` | Controls, screens, chat |
| `05-owner-monitor.js` | Owner monitoring panel |
| `06-admin-tools.js` | Owner/admin actions |
| `07-cooperative-mode.js` | Rooms, Socket.IO, world/player synchronization |
| `08-shops-spawn-and-world-bootstrap.js` | Shops and world startup |
| `09-world-layout-and-streaming.js` | Fixed world layout and streaming |
| `10-world-population-and-city-life.js` | City population, NPC life and vendors |
| `11-gameplay-input-collision-and-combat.js` | Player input, collision and combat |
| `12-gameplay-world-systems-and-effects.js` | Weather, effects and world systems |
| `13-campaign-missions-and-events.js` | Campaign missions, events and Yeti story |
| `14-aura-and-environment-rendering.js` | Auras and environment drawing |
| `15-building-and-map-rendering.js` | Buildings, roads and map rendering |
| `16-npc-and-character-rendering.js` | NPC and character drawing |
| `17-character-animation-and-hud.js` | Character animation and HUD |
| `18-owner-diagnostics-and-qa.js` | Owner diagnostics and isolated QA bridge |

## Verification and migration rules

1. Keep `main` untouched until the pull request's checks pass and the packaged APK is smoke-tested.
2. Keep the 19 source parts in the exact order declared in `scripts/build-game.mjs`; the generated bundle must pass `--check`.
3. Do not load source parts as independent browser scripts. They are intentionally concatenated into one classic script so their shared closure and initialization order are preserved.
4. Future work can now target a small, named source file instead of editing a 5,656-line monolith.
5. Extract genuine runtime modules only as a separate later phase, after mapping shared globals and dependencies and adding regression coverage.
6. Do not treat a successful APK build alone as proof that the game works in Android WebView.

## Next phases

1. Complete the source split and keep the generated bundle reproducible.
2. Use the smaller files for targeted bug fixes instead of broad edits to the full bundle.
3. Map shared state and dependencies gradually before introducing independently loaded ES modules.
4. Add reliable Android WebView smoke coverage and verify on a real device before merging to `main`.
