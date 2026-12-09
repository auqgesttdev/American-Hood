# American Hood — Android APK

The Android app is a native Capacitor shell around the exact same `americanhood.html` used by the browser version.

## Build flow

1. GitHub Actions copies the current root `americanhood.html` into `android-app/www/index.html`.
2. Capacitor generates the Android project in CI.
3. Gradle builds an installable debug APK.
4. The APK is uploaded as the `american-hood-debug-apk` Actions artifact.

The generated Android project and APK are not committed to Git history. This avoids storing generated binaries and lets every build use the latest source from `main`.

## Important limitations of the first build

- This is an initial debug wrapper, not a release-ready signed APK.
- The game currently loads Socket.IO from a CDN and calls its existing backend. Those network and CORS paths must be verified in the Android WebView.
- Offline account/multiplayer behavior, app icon, splash screen, Back handling, safe areas, lifecycle restoration, and physical-device performance remain validation tasks.
- No keystore or signing secret is required for the debug build. A signed release build will be configured separately after device testing.

## Local build

From this directory:

```sh
npm install
npm run prepare:web
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```
