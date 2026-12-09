# American Hood — Android APK

The Android app is a Capacitor shell around the same root `americanhood.html` used by the browser version. The native-only updater is injected into the Android web bundle; the browser game does not receive the updater overlay.

## Debug builds

The `American Hood Android APK` workflow builds an unsigned-by-release-key debug APK from the current `main` source and uploads it as the `american-hood-debug-apk` Actions artifact. Debug builds are for testing and are not the update channel for installed release builds.

## In-game update flow

1. A release workflow builds a signed APK and attaches it to a GitHub Release as `american-hood.apk`.
2. The Android-only updater checks the latest published GitHub Release at startup (at most once every six hours).
3. If its version is newer, the game displays an update notice.
4. Android DownloadManager downloads the APK from the GitHub Release.
5. The app opens the Android package installer. The user must approve installation.
6. The same application ID and persistent signing key allow Android to update the existing app while retaining app-private saves.

The updater accepts only HTTPS GitHub Release asset URLs. It does not silently install APKs and does not download arbitrary URLs.

## One-time release signing setup

Before the first public release, create a private Android release keystore and configure these GitHub repository Actions secrets:

- `AH_ANDROID_KEYSTORE_BASE64`: base64-encoded keystore file.
- `AH_ANDROID_KEYSTORE_PASSWORD`: keystore password.
- `AH_ANDROID_KEY_ALIAS`: key alias.
- `AH_ANDROID_KEY_PASSWORD`: key password.

Never commit the keystore or send its passwords in chat. Keep a secure backup: losing the signing key prevents Android from accepting future in-place updates under the same app identity.

After secrets are configured, push a version tag such as `v1.0.1`. The `American Hood Android Release` workflow builds and publishes the signed APK. The version tag must increase for each release.

## Current limitations / validation

- The first signed release is not published yet; debug APKs cannot serve as safe in-place updates because debug signing keys may differ between builds.
- The user must grant Android permission to install unknown apps for American Hood once, then approve each update in the system installer.
- The app must be installed from the first signed release to receive later in-place updates. Existing debug installs may need to be uninstalled before the signed release is installed; uninstalling can delete local app data.
- The initial Android WebView still needs real-device validation for Socket.IO CDN, backend API/CORS, login, saves, Back handling, safe areas, lifecycle and touch controls.
- APK files and generated Android projects are not committed into Git history; releases and Actions artifacts host the binaries.

## Build flow

```sh
cd android-app
npm install
npm run prepare:web
npx cap add android
node scripts/prepare-native.mjs
npx cap sync android
cd android
./gradlew assembleDebug
```

## Persistent signing key — safe setup

Create the keystore on a trusted computer with a current JDK (the `keytool` utility):

```sh
keytool -genkeypair -v -keystore american-hood-release.jks -alias americanhood -keyalg RSA -keysize 4096 -validity 10000
```

Choose strong unique passwords. They are entered locally into `keytool`; do not paste them into chat, commit them, or place them in workflow files. Keep at least one encrypted offline backup of `american-hood-release.jks`. Losing this file means Android cannot accept future in-place updates signed with the same app identity.

Convert the file to one-line Base64 locally:

- Windows PowerShell: `[Convert]::ToBase64String([IO.File]::ReadAllBytes("american-hood-release.jks")) | Set-Clipboard`
- Linux: `base64 -w 0 american-hood-release.jks`
- macOS: `base64 < american-hood-release.jks | tr -d '\n'`

In GitHub → repository **Settings → Secrets and variables → Actions**, create these repository secrets:

1. `AH_ANDROID_KEYSTORE_BASE64` — the Base64 output.
2. `AH_ANDROID_KEYSTORE_PASSWORD` — keystore password.
3. `AH_ANDROID_KEY_ALIAS` — `americanhood` (or the exact alias you chose).
4. `AH_ANDROID_KEY_PASSWORD` — key password.

Never upload the keystore to the repository or paste any of these values into chat. After all four secrets are saved, the first signed release can be created with a version tag such as `v1.0.0`. The release workflow validates the keystore and publishes `american-hood.apk`.

## Launcher icon

The Android build script creates the AH vector launcher icon and adaptive icon resources during every build. The browser build remains unchanged.
