import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { resolve } from "node:path";

const androidDir = resolve("android");
const appDir = resolve(androidDir, "app");
const javaDir = resolve(appDir, "src/main/java/com/americanhood/game");
const resDir = resolve(appDir, "src/main/res/xml");
await mkdir(javaDir, { recursive: true });
await mkdir(resDir, { recursive: true });
const drawableDir = resolve(appDir, "src/main/res/drawable");
const valuesDir = resolve(appDir, "src/main/res/values");
const mipmapDir = resolve(appDir, "src/main/res/mipmap-anydpi");
const adaptiveDir = resolve(appDir, "src/main/res/mipmap-anydpi-v26");
await Promise.all([drawableDir, valuesDir, mipmapDir, adaptiveDir].map(dir => mkdir(dir, { recursive: true })));

const launcherVector = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp" android:height="108dp" android:viewportWidth="108" android:viewportHeight="108">
    <path android:fillColor="#111820" android:pathData="M0,0h108v108h-108z" />
    <path android:fillColor="#B51F32" android:pathData="M54,9 L91,23 L87,62 Q81,84 54,99 Q27,84 21,62 L17,23 Z" />
    <path android:fillColor="#171D25" android:pathData="M54,17 L83,28 L80,60 Q75,78 54,90 Q33,78 28,60 L25,28 Z" />
    <path android:fillColor="#F4F1E9" android:pathData="M33,70 L46,35 L54,35 L67,70 L58,70 L54,59 L45,59 L41,70 Z M48,51 L52,51 L50,44 Z" />
    <path android:fillColor="#D7DCE2" android:pathData="M66,35h8v13h10v-13h8v35h-8v-14h-10v14h-8z" />
    <path android:fillColor="#B51F32" android:pathData="M15,78h18v5h-18z M75,78h18v5h-18z" />
</vector>`;
const adaptiveIcon = (round = false) => `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ah_launcher_background" />
    <foreground android:drawable="@drawable/ah_launcher_foreground" />
</adaptive-icon>`;
await writeFile(resolve(drawableDir, "ah_launcher_foreground.xml"), launcherVector);
await writeFile(resolve(valuesDir, "ah_launcher_colors.xml"), `<?xml version="1.0" encoding="utf-8"?>
<resources><color name="ah_launcher_background">#111820</color></resources>`);
await writeFile(resolve(mipmapDir, "ic_launcher.xml"), launcherVector);
await writeFile(resolve(mipmapDir, "ic_launcher_round.xml"), launcherVector);
await writeFile(resolve(adaptiveDir, "ic_launcher.xml"), adaptiveIcon());
await writeFile(resolve(adaptiveDir, "ic_launcher_round.xml"), adaptiveIcon(true));

const mainActivity = `package com.americanhood.game;

import android.os.Bundle;
import android.os.Build;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.WebSettings;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        configureGameWebView();
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    private void configureGameWebView() {
        WebView webView = getBridge().getWebView();
        if (webView == null) return;
        WebSettings settings = webView.getSettings();
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(false);
        settings.setLoadWithOverviewMode(false);
        settings.setTextZoom(100);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
    }

    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN |
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN |
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            );
        }
    }
}
`;
await writeFile(resolve(javaDir, "MainActivity.java"), mainActivity);
await copyFile(resolve("native/ApkUpdaterPlugin.java"), resolve(javaDir, "ApkUpdaterPlugin.java"));
await copyFile(resolve("native/file_paths.xml"), resolve(resDir, "ah_file_paths.xml"));

const manifestPath = resolve(appDir, "src/main/AndroidManifest.xml");
let manifest = await readFile(manifestPath, "utf8");
manifest = manifest.replace(/<application\b([^>]*)>/, (match, attrs) => {
    const clean = attrs.replace(/\s+android:icon="[^"]*"/g, "").replace(/\s+android:roundIcon="[^"]*"/g, "");
    return '<application' + clean + ' android:icon="@mipmap/ic_launcher" android:roundIcon="@mipmap/ic_launcher_round">';
});
if (!manifest.includes("android.permission.REQUEST_INSTALL_PACKAGES")) {
    manifest = manifest.replace("<application", '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application');
}
if (!manifest.includes("com.americanhood.game.fileprovider")) {
    manifest = manifest.replace("</application>", `        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/ah_file_paths" />
        </provider>
    </application>`);
}
// Keep the device's natural orientation; the game fills the WebView without desktop-page zoom or scrolling.
await writeFile(manifestPath, manifest);

const gradlePath = resolve(appDir, "build.gradle");
let gradle = await readFile(gradlePath, "utf8");
const versionCode = Number.parseInt(process.env.AH_VERSION_CODE || "1", 10);
const versionName = (process.env.AH_VERSION_NAME || "1.0.0").replace(/[^0-9A-Za-z.+_-]/g, "");
if (/versionCode\s+\d+/.test(gradle)) gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
if (/versionName\s+["'][^"']+["']/.test(gradle)) gradle = gradle.replace(/versionName\s+["'][^"']+["']/, `versionName "${versionName}"`);

if (process.env.AH_KEYSTORE_PATH) {
    if (!gradle.includes("signingConfigs {")) {
        gradle = gradle.replace(/buildTypes\s*\{/, `signingConfigs {
        release {
            storeFile file(System.getenv("AH_KEYSTORE_PATH"))
            storePassword System.getenv("AH_KEYSTORE_PASSWORD")
            keyAlias System.getenv("AH_KEY_ALIAS")
            keyPassword System.getenv("AH_KEY_PASSWORD")
        }
    }

    buildTypes {`);
    }
    const buildTypesIndex = gradle.indexOf("buildTypes {");
    const releaseIndex = buildTypesIndex >= 0 ? gradle.indexOf("release {", buildTypesIndex) : -1;
    if (releaseIndex < 0) throw new Error("Could not locate release build type for signing");
    const insertAt = releaseIndex + "release {".length;
    gradle = gradle.slice(0, insertAt) + "\n            signingConfig signingConfigs.release" + gradle.slice(insertAt);
}
await writeFile(gradlePath, gradle);
console.log("Prepared native updater, secure APK provider and app version " + versionName + " (" + versionCode + ")");
