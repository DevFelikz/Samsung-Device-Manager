# RAM Cleaner (Android)

Tiny Kotlin app that shows live RAM usage on a circular gauge and tries to
free memory by terminating idle background processes for every installed
user app via `ActivityManager.killBackgroundProcesses(pkg)`.

- **minSdk**: 23 (Android 6.0)
- **targetSdk / compileSdk**: 34 (Android 14)
- **Language**: Kotlin
- **UI**: AppCompat + Material Components, custom `CircularGaugeView`

## Install the prebuilt APK

A debug-signed, installable APK is included at the repo root:

```
RamCleaner-1.0.0-debug.apk
```

Install via ADB:

```bash
adb install -r RamCleaner-1.0.0-debug.apk
```

Or sideload it directly on the device (you'll need to allow "Install from
unknown sources" for whichever app is opening the file).

## Build from source

```bash
export ANDROID_HOME=/path/to/android-sdk     # needs platform-34, build-tools 34.0.0
./gradlew assembleDebug
# APK -> app/build/outputs/apk/debug/app-debug.apk
```

## How "cleaning" actually works

On modern Android (8+), the OS aggressively manages memory itself, so most
"RAM booster" apps are placebo. The only legitimate API available to a
non-system app is:

```kotlin
activityManager.killBackgroundProcesses(packageName)
```

That's exactly what this app does — it iterates `getInstalledPackages(0)`,
skips system apps and itself, and asks the framework to terminate any
**cached / background** processes. Foreground apps and sticky services are
not affected, and the system may immediately respawn services it considers
important. Real-world reclaim is usually a few hundred MB at most.

It also requires the (normal) `KILL_BACKGROUND_PROCESSES` permission, plus
`QUERY_ALL_PACKAGES` on Android 11+ so we can see the package list to
iterate.

## Project layout

```
app/
  src/main/
    AndroidManifest.xml
    java/com/cursor/ramcleaner/
      MainActivity.kt           # UI wiring + cleaning coroutine
      CircularGaugeView.kt      # custom gauge view
    res/
      layout/activity_main.xml
      values/{strings,colors,themes,ic_launcher_background}.xml
      drawable/                 # adaptive icon foreground + card bg
      mipmap-*/                 # adaptive launcher + fallbacks
build.gradle.kts
settings.gradle.kts
```
