import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
import { resolve } from "node:path";

const androidDir = resolve("android");
const appDir = resolve(androidDir, "app");
const javaDir = resolve(appDir, "src/main/java/com/americanhood/game");
const resDir = resolve(appDir, "src/main/res/xml");
await mkdir(javaDir, { recursive: true });
await mkdir(resDir, { recursive: true });

const mainActivity = `package com.americanhood.game;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(ApkUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`;
await writeFile(resolve(javaDir, "MainActivity.java"), mainActivity);
await copyFile(resolve("native/ApkUpdaterPlugin.java"), resolve(javaDir, "ApkUpdaterPlugin.java"));
await copyFile(resolve("native/file_paths.xml"), resolve(resDir, "ah_file_paths.xml"));

const manifestPath = resolve(appDir, "src/main/AndroidManifest.xml");
let manifest = await readFile(manifestPath, "utf8");
if (!manifest.includes("android.permission.REQUEST_INSTALL_PACKAGES")) {
    manifest = manifest.replace("<application", '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n    <application');
}
if (!manifest.includes("com.americanhood.game.fileprovider")) {
    manifest = manifest.replace("</application>", `        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/ah_file_paths" />
        </provider>
    </application>`);
}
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
