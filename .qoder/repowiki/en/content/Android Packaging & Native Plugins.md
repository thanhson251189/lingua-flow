# Android Packaging & Native Plugins

<cite>
**Referenced Files in This Document**
- [capacitor.config.ts](file://capacitor.config.ts)
- [AndroidManifest.xml](file://android/app/src/main/AndroidManifest.xml)
- [app build.gradle](file://android/app/build.gradle)
- [settings.gradle](file://android/settings.gradle)
- [gradle.properties](file://android/gradle.properties)
- [variables.gradle](file://android/variables.gradle)
- [top-level build.gradle](file://android/build.gradle)
- [capacitor.settings.gradle](file://android/capacitor.settings.gradle)
- [capacitor.build.gradle](file://android/app/capacitor.build.gradle)
- [MainActivity.java](file://android/app/src/main/java/com/linguaflow/app/MainActivity.java)
- [ApkUpdaterPlugin.java](file://android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java)
- [SpeechRecognizerPlugin.java](file://android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java)
- [StudyReminderPlugin.java](file://android/app/src/main/java/com/linguaflow/app/StudyReminderPlugin.java)
- [StudyReminderReceiver.java](file://android/app/src/main/java/com/linguaflow/app/StudyReminderReceiver.java)
- [apkUpdater.ts](file://src/lib/apkUpdater.ts)
- [stt.ts](file://src/lib/stt.ts)
- [nativeReminder.ts](file://src/lib/nativeReminder.ts)
- [platform.ts](file://src/lib/platform.ts)
- [storage.ts](file://src/lib/storage.ts)
- [package.json](file://package.json)
</cite>

## Table of Contents

1. [Introduction](#introduction)
2. [Project Structure](#project-structure)
3. [Core Components](#core-components)
4. [Architecture Overview](#architecture-overview)
5. [Detailed Component Analysis](#detailed-component-analysis)
6. [File Export Pipeline](#file-export-pipeline)
7. [Dependency Analysis](#dependency-analysis)
8. [APK Build Workflow and Signing](#apk-build-workflow-and-signing)
9. [Resource Layout and Permissions](#resource-layout-and-permissions)
10. [Performance Considerations](#performance-considerations)
11. [Troubleshooting Guide](#troubleshooting-guide)
12. [Conclusion](#conclusion)

## Introduction

This document explains how LinguaFlow is packaged for Android and how its native plugins extend the Capacitor web application with device-specific behavior. The app uses Capacitor to embed a Vite-built `dist` directory into an Android WebView, then adds three custom Java plugins:

| Platform concept | Location | Responsibility |
|---|---|---|
| Web configuration | `capacitor.config.ts` | App identity, display name, bundled web directory, and WebView security policy |
| Generated assets | `android/app/src/main/assets/capacitor.config.json`, `capacitor.plugins.json` | Runtime Capacitor metadata produced by `capacitor update` or `capacitor sync` |
| Application manifest | `AndroidManifest.xml` | Android permissions, launcher entry point, FileProvider, broadcast receiver, and Speech Recognition intent query |
| Gradle build system | `build.gradle`, `variables.gradle`, `settings.gradle`, `gradle.properties` | SDK levels, dependency resolution, version derivation from `package.json`, release signing guard, and Gradle daemon options |
| Native plugins | `ApkUpdaterPlugin.java`, `SpeechRecognizerPlugin.java`, `StudyReminderPlugin.java`, `StudyReminderReceiver.java` | APK updates, microphone-based speech recognition, and scheduled study reminders |
| TypeScript bridge | `apkUpdater.ts`, `stt.ts`, `nativeReminder.ts`, `fileExport.ts` | Safe wrappers that detect native availability and call only when appropriate |

The goal is to make the Android packaging model understandable even if you have never built an Android app before, while still providing precise file references for developers who need to modify this project.

## Project Structure

The generated Android module lives under `android/app`. It is not created manually; Capacitor scaffolds it from the root configuration and package metadata. The most important pieces are:

| Path | Role |
|---|---|
| `android/app/src/main/AndroidManifest.xml` | Declares the application component, activity, provider, receiver, permissions, and supported system features |
| `android/app/src/main/java/com/linguaflow/app` | App package containing the main activity and plugin classes |
| `android/app/build.gradle` | Module-level Gradle script for SDK, namespace, version derivation, dependencies, and release signing checks |
| `android/app/capacitor.build.gradle` | Generated script enforcing Java 21 compatibility and applying Cordova variables |
| `android/settings.gradle` | Includes `:app` and the Cordova-generated plugins project |
| `android/capacitor.settings.gradle` | Generated file wiring `:capacitor-android`, `:capacitor-community-text-to-speech`, `:capacitor-app`, `:capacitor-browser`, `:capacitor-filesystem`, and `:capacitor-share` modules |
| `android/gradle.properties` | Global JVM and AndroidX settings |
| `android/variables.gradle` | Centralized SDK and library versions |
| `android/build.gradle` | Top-level build script declaring Android Gradle Plugin 8.7.2 and common repositories |

```mermaid
graph TB
    Config["capacitor.config.ts"]
    Package["package.json"]
    Manifest["AndroidManifest.xml"]
    AppGradle["android/app/build.gradle"]
    Settings["android/settings.gradle"]
    Variables["android/variables.gradle"]
    Activity["MainActivity.java"]
    Bridge["src/lib/*.ts bridge layer"]

    Config --> Manifest
    Package --> AppGradle
    AppGradle --> Variables
    Settings --> AppGradle
    Manifest --> Activity
    Bridge --> Activity
    Bridge --> Activity
    Bridge --> Activity
    Bridge --> Activity
```

### Root Capacitor configuration

The root `capacitor.config.ts` defines the canonical app identity and Capacitor behavior for all platforms. For Android packaging specifically:

| Configuration key | Value | Effect on Android packaging |
|---|---|---|
| `appId` | `com.linguaflow.app` | Namespace and application ID used throughout the manifest, build scripts, and generated assets |
| `appName` | `LinguaFlow` | Display name shown on the launcher and inside system UI |
| `webDir` | `dist` | Vite output must be present at `dist` before `capacitor sync`; otherwise the bundle cannot be embedded |
| `android.allowMixedContent` | `false` | Blocks mixed HTTP content unless HTTPS is explicitly allowed by network security configuration |

When the frontend builds, the workflow is typically `npm run build`, followed by `npx cap sync android`. Sync copies `dist` into `android/app/src/main/assets/public` and regenerates Capacitor JSON files.

### Entry point

`MainActivity.java` extends `BridgeActivity`. During creation, it registers three custom plugins before delegating to Capacitor's own initialization:

- `ApkUpdaterPlugin`
- `SpeechRecognizerPlugin`
- `StudyReminderPlugin`

Registration alone does not add capabilities. The manifest must also grant required permissions, and the TypeScript side must verify native availability before calling each plugin.

## Architecture Overview

The Android integration follows a layered pattern. The top layer is a TypeScript wrapper; the middle layer is the Capacitor JavaScript plugin bridge; the bottom layer is the native Java implementation and Android framework services.

```mermaid
graph TB
    subgraph "TypeScript"
        TSUpdater["apkUpdater.ts"]
        TSTTS["stt.ts"]
        TSSchedule["nativeReminder.ts"]
        TSExport["fileExport.ts"]
    end

    subgraph "Capacitor bridge"
        JSPublic["JS public API<br/>registerPlugin"]
        Channel["Native-to-JS channel"]
    end

    subgraph "Android native"
        MainActivity["MainActivity.java"]
        Updater["ApkUpdaterPlugin.java"]
        Speech["SpeechRecognizerPlugin.java"]
        Reminder["StudyReminderPlugin.java"]
        Receiver["StudyReminderReceiver.java"]
        System["Android Framework<br/>PackageManager, AlarmManager,<br/>NotificationManager, Audio, Share API"]
    end

    TSUpdater --> JSPublic
    TSTTS --> JSPublic
    TSSchedule --> JSPublic
    TSExport --> JSPublic
    JSPublic --> Channel
    Channel --> Updater
    Channel --> Speech
    Channel --> Reminder
    Updater --> System
    Reminder --> Receiver
    Receiver --> System
```

Each plugin is registered once but invoked through its own method call surface. The bridge ensures calls reach the correct class without requiring the TypeScript code to know Android implementation details.

## Detailed Component Analysis

### ApkUpdaterPlugin

`ApkUpdaterPlugin` implements in-app update downloads and installation verification. Its responsibilities include:

- Validating downloaded URLs against a trusted GitHub releases path prefix
- Downloading `linguaflow-update.apk` into the app's external downloads directory
- Verifying archive package name
- Rejecting downgrade attempts
- Comparing digital signatures with the currently installed package
- Cleaning stale APKs older than 15 minutes
- Exposing progress, download completion, permission, and install events

```mermaid
sequenceDiagram
    participant TS as "apkUpdater.ts"
    participant JS as "Capacitor plugin bridge"
    participant UP as "ApkUpdaterPlugin"
    participant PM as "Package Manager"
    participant FS as "Filesystem"

    TS->>UP: "download(url, version)"
    UP->>FS: "Create downloads directory"
    UP->>PM: "Verify archive signature and version code"
    PM-->>UP: "Installed package info"
    UP->>UP: "Compare installed and archive signatures"
    UP->>FS: "Save signed APK"
    FS-->>UP: "Download completed"
    UP-->>TS: "progress / downloaded / failed events"
```

Key safety behaviors:

| Behavior | Purpose |
|---|---|
| Trusted host check | Only accepts `https://github.com/.../releases/download/...apk` |
| Signature comparison | Prevents installation of unsigned or differently signed updates |
| Version code comparison | Prevents accidental downgrades |
| Stale file cleanup | Removes APKs older than 15 minutes to avoid leaving orphaned downloads |
| Graceful error handling | Unknown exceptions return false rather than crashing during verification |

The TypeScript wrapper exposes availability detection, `downloadApkInApp`, `installDownloadedApk`, and `listenApkDownload`. Availability returns false outside native Android, so the wrapper can short-circuit safely.

**Section sources**
- [ApkUpdaterPlugin.java:1-200](file://android/app/src/main/java/com/linguaflow/app/ApkUpdaterPlugin.java#L1-L200)
- [apkUpdater.ts:1-67](file://src/lib/apkUpdater.ts#L1-L67)

### SpeechRecognizerPlugin

`SpeechRecognizerPlugin` captures live microphone input using Android's `SpeechRecognizer` service and returns transcript text plus alternative matches. It maps directly to the `STT` flow in TypeScript, where `stt.ts` prefers the native plugin and falls back to Web Speech API when available.

Important characteristics:

| Feature | Detail |
|---|---|
| Permission alias | `microphone` mapped to `android.permission.RECORD_AUDIO` |
| Language parameter | Defaults to `en-US` when empty |
| Partial results | Emitted through `partialResult` listener |
| Final result | Returns one primary transcript string and the `matches` array |
| Lifecycle management | Destroys the recognizer on stop, destroy, or error |
| Error mapping | Converts framework error codes into readable messages |

```mermaid
flowchart TD
    Start["startListening(options)"] --> CheckPerm{"Microphone permission granted?"}
    CheckPerm -->|No| Request["requestPermissionForAlias(\"microphone\")"]
    Request --> Granted{"Permission granted?"}
    Granted -->|No| Reject["reject with micro permission message"]
    Granted -->|Yes| Create["Create SpeechRecognizer and RecognitionListener"]
    CheckPerm -->|Yes| Create
    Create --> Available{"isRecognitionAvailable?"}
    Available -->|No| RejectService["reject device unavailable"]
    Available -->|Yes| StartService["startListening(Intent)"]
    StartService --> Event["RecognitionListener callback"]
    Event --> Final{"onResults or onError?"}
    Final -->|onResults| Resolve["resolve text and matches"]
    Final -->|onPartial| Emit["emit partialResult event"]
    Final -->|onError| MapErr["mapErrorMessage(error)"]
    MapErr --> RejectError["reject mapped error"]
```

The `queries` block in the manifest declares support for `android.speech.RecognitionService`, allowing Android to determine whether the feature is available at runtime.

**Section sources**
- [SpeechRecognizerPlugin.java:1-216](file://android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java#L1-L216)
- [stt.ts:1-200](file://src/lib/stt.ts#L1-L200)

### StudyReminderPlugin

`StudyReminderPlugin` schedules a daily Android notification alarm and does not rely on a server push channel. It is the native half of the reminder system exposed by `nativeReminder.ts`.

Responsibilities:

| Responsibility | Implementation detail |
|---|---|
| Notification permission | Checks `POST_NOTIFICATIONS` on Android 13+ |
| Scheduled time | Defaults to hour 20 and minute 0 |
| Notification text | Accepts title and body from JavaScript and supplies defaults |
| Skip today | Delegates to `StudyReminderReceiver.scheduleNext` with `skipToday` |
| Cancellation | Persists disabled state and cancels the pending alarm |

```mermaid
sequenceDiagram
    participant TS as "nativeReminder.ts"
    participant JS as "Capacitor bridge"
    participant Plugin as "StudyReminderPlugin"
    participant Prefs as "SharedPreferences"
    participant Alarm as "AlarmManager"
    participant Notif as "NotificationManager"

    TS->>JS: "scheduleDaily(hour, minute, title, body, skipToday)"
    JS->>Plugin: "scheduleDaily(PluginCall)"
    Plugin->>Prefs: "Write enabled state and reminder values"
    Plugin->>Notif: "Validate notification permission"
    Plugin->>Alarm: "scheduleNext(...) delegates to receiver"
    Alarm-->>Plugin: "scheduledAt timestamp"
    Plugin-->>TS: "{ scheduledAt }"
```

The `skipToday` flag is intentionally forwarded because the TypeScript wrapper sets it to true when the user has already studied today. This keeps the app respectful about nighttime reminders while preserving the configured time for tomorrow.

**Section sources**
- [StudyReminderPlugin.java:1-89](file://android/app/src/main/java/com/linguaflow/app/StudyReminderPlugin.java#L1-L89)
- [nativeReminder.ts:1-88](file://src/lib/nativeReminder.ts#L1-L88)

### StudyReminderReceiver

`StudyReminderReceiver` is a `BroadcastReceiver` responsible for delivering notifications and rescheduling them. It handles both normal trigger alarms and `BOOT_COMPLETED` events.

Behavior summary:

1. Read enabled state from `linguaflow_reminder` preferences.
2. On boot, reschedule next alarm immediately and return without showing a notification.
3. On a reminder trigger, show a notification and reschedule for the next day.
4. Use `setAndAllowWhileIdle` to avoid strict background execution restrictions.
5. Cancel existing pending alarm before installing a new one.
6. Persist enablement, hour, minute, title, and body across restarts.

```mermaid
flowchart TD
    BootCheck{"Intent action is BOOT_COMPLETED?"}
    Enabled{"enabled == true?"}
    ShowNotif["showNotification"]
    ScheduleNext["scheduleNext(..., skipToday = true)"]
    RescheduleOnly["scheduleNext(..., skipToday = false)"]
    Skip["return without notification"]

    Enabled -->|No| Skip
    Enabled -->|Yes| BootCheck
    BootCheck -->|Yes| RescheduleOnly
    BootCheck -->|No| ShowNotif
    ShowNotif --> ScheduleNext
```

The receiver creates a notification channel named `linguaflow_study_reminder` and requires `POST_NOTIFICATIONS` on Android 13+. Opening the notification launches `MainActivity` using `FLAG_ACTIVITY_NEW_TASK` and `FLAG_ACTIVITY_CLEAR_TOP`.

**Section sources**
- [StudyReminderReceiver.java:1-175](file://android/app/src/main/java/com/linguaflow/app/StudyReminderReceiver.java#L1-L175)

## File Export Pipeline

The export pipeline lets the reader save vocabulary lists, dictation results, or Anki exports out of the app. The TypeScript entry point is `exportTextFile()` in `src/lib/fileExport.ts`, whose result type is `ExportFileResult`: `"downloaded"`, `"shared"`, or `"canceled"`.

### Behavioral contract

| Aspect | Behavior |
|---|---|
| Return value | One of `downloaded`, `shared`, `canceled` |
| Web platform | Creates a `<a download>` anchor in the DOM, triggers click, and revokes the object URL after 1 s |
| Native Android platform | Writes UTF-8 content under `Directory.Cache` at path `exports/<cleaned-filename>` |
| Filename sanitization | Backslashes, colons, asterisks, question marks, quotes, angle brackets, and pipe characters are replaced with underscores; empty cleaned names fall back to `linguaflow-export.txt` |
| Shared result meaning | `"shared"` means the system share sheet opened — it does **not** prove the user saved the file |
| Canceled result meaning | `"canceled"` is returned when the underlying share plugin rejects with a message matching `/cancel/i`; this is treated as normal user cancellation rather than a failure |
| Error propagation | Any non-cancel rejection is re-thrown unchanged |

### Android persistence side effect

Writing to `Directory.Cache` places the file under the app's private cache area, which is scoped to the app process. Sharing that file requires exposing it through a `FileProvider` URI so the receiving app can read it. The `cache-path` rule in `res/xml/file_paths.xml` names the `exports` cache subfolder and restricts access to `path="exports/"`. The corresponding authority in the manifest (`${applicationId}.fileprovider`) is declared non-exported with `grantUriPermissions`, so only the app itself may obtain a `content://` URI for those paths. This is why the same `@capacitor/filesystem` module appears in two roles: write (plugin) and URI exposure (manifest + `file_paths.xml`).

### Native plugin dependency graph

```mermaid
flowchart LR
    TSExport["fileExport.ts"] --> FS["@capacitor/filesystem\nwriteFile + getUri"]
    TSExport --> Share["@capacitor/share\nShare.share"]
    FS --> AppFS["App cache:\nappdata/local/cache/exports/"]
    AppFS --> Provider["FileProvider via\nres/xml/file_paths.xml"]
    Provider --> Receiver["Receiving app receives\ncontent:// URI"]
```

**Diagram sources**
- [fileExport.ts:1-57](file://src/lib/fileExport.ts#L1-L57)
- [file_paths.xml:1-9](file://android/app/src/main/res/xml/file_paths.xml#L1-L9)

**Section sources**
- [fileExport.ts:1-57](file://src/lib/fileExport.ts#L1-L57)
- [file_paths.xml:1-9](file://android/app/src/main/res/xml/file_paths.xml#L1-L9)

## Dependency Analysis

The Android build depends on three layers:

1. **Top-level Android Gradle Plugin**: Defined in `android/build.gradle` as version 8.7.2.
2. **Module variables**: Declared in `android/variables.gradle`, with compile SDK 35, target SDK 35, and minimum SDK 23.
3. **Generated and Capacitor projects**: Included by `settings.gradle` and `capacitor.settings.gradle`.

```mermaid
graph LR
    TopBuild["android/build.gradle"]
    Variables["android/variables.gradle"]
    Settings["android/settings.gradle"]
    AppModule["android/app/build.gradle"]
    CapacitorSettings["android/capacitor.settings.gradle"]
    CapacitorBuild["android/app/capacitor.build.gradle"]

    TopBuild --> Variables
    TopBuild --> Settings
    Settings --> AppModule
    Settings --> CapacitorSettings
    AppModule --> CapacitorBuild
```

### Capacitor plugin dependency list

`capacitor.build.gradle` applies the Cordova variable file and pulls in every runtime dependency as a module reference. The current set includes:

| Dependency | Origin | Used by |
|---|---|---|
| `:capacitor-community-text-to-speech` | Cap community plugin | Text-to-speech playback |
| `:capacitor-app` | Core Capacitor | App lifecycle helpers |
| `:capacitor-browser` | Core Capacitor | External browser opening |
| `:capacitor-filesystem` | Core Capacitor | Cache-file write and URI resolution |
| `:capacitor-share` | Core Capacitor | System share dialog |

Because `:capacitor-filesystem` and `:capacitor-share` are included, `fileExport.ts` can use `Directory.Cache`, `Encoding.UTF8`, `recursive: true`, and `Share.share` at runtime on native platforms. Removing either dependency from this list will break export without producing a clearly related compiler error, since the TypeScript side imports them statically.

Version numbers come primarily from `package.json`. The module-level build script parses `version` and derives both `versionName` and `versionCode`. The formula treats the first component as major, the second as minor, and the third as patch, computing `major × 10000 + minor × 100 + patch`.

Gradle configuration includes:

| Element | Value or behavior |
|---|---|
| Compile SDK | 35 |
| Target SDK | 35 |
| Minimum SDK | 23 |
| Namespace | `com.linguaflow.app` |
| Application ID | `com.linguaflow.app` |
| Android Gradle Plugin | 8.7.2 |
| Java source compatibility | Java 21 |
| Java target compatibility | Java 21 |
| Release minify | Disabled |
| Release signing | Conditional on presence of `keystore.properties` |

A notable protection is the release signing check. It inspects tasks whose names contain `release`, and throws a descriptive failure if `keystore.properties` is missing. Debug builds remain unaffected.

**Section sources**
- [top-level build.gradle:1-28](file://android/build.gradle#L1-L28)
- [variables.gradle:1-16](file://android/variables.gradle#L1-L16)
- [app build.gradle:1-101](file://android/app/build.gradle#L1-L101)
- [capacitor.build.gradle:1-23](file://android/app/capacitor.build.gradle#L1-L23)
- [package.json:1-58](file://package.json#L1-L58)

## APK Build Workflow and Signing

### Typical workflow

1. Update `package.json` version.
2. Build the frontend into `dist`.
3. Run `npm run cap:sync`, which executes `npm run build` and `npx cap sync android`.
4. Build the release artifact:

```text
cd android && ./gradlew assembleRelease
```

Note that the repository includes `gradlew.bat`, indicating Windows usage expectations; Linux users can invoke `./gradlew`.

### Signing requirements

Release signing is driven by `keystore.properties`. If present, the build script reads:

- `storeFile`
- `storePassword`
- `keyAlias`
- `keyPassword`

Without these properties, any task matching `release` fails early instead of silently producing an unsigned APK. This prevents accidentally shipping an unsigned production binary.

Recommended practices:

- Keep `keystore.properties` out of source control.
- Never commit keystore contents.
- Store passwords in environment variables or a CI secret store.
- Verify the resulting APK signature matches previous installations if updates use signature validation.

### JDK dependency

The generated `capacitor.build.gradle` enforces Java 21 source and target compatibility. Android Gradle Plugin 8.7.2 also expects a modern JDK. A mismatch between the active JDK and plugin requirements commonly produces compilation or Gradle daemon errors. Use a JDK whose `java -version` output indicates version 21.

### Common Gradle pitfalls

| Symptom | Likely cause | Recommended fix |
|---|---|---|
| Lint fails with JDK 25 | Toolchain JDK version exceeds what the Android Gradle Plugin expects | Set an explicit Java toolchain pointing to JDK 21 |
| Gradle watcher consumes too much CPU | File watching enabled on large projects | Disable watch mode or limit watched directories |
| Microphone request denied | Missing `RECORD_AUDIO` and related audio capture configuration | Confirm manifest permissions and runtime permission prompts |
| Release builds succeed without signing | Build logic guarded against missing keystore | Verify `keystore.properties` exists for release targets |
| Version parsing error | `package.json.version` is not exactly three numeric components | Fix the version format to `major.minor.patch` |

## Resource Layout and Permissions

### Drawable resources

`res/drawable` contains vector definitions used by the launcher and notification icons:

| File | Purpose |
|---|---|
| `ic_launcher_background.xml` | Launcher icon background vector |
| `ic_launcher_foreground.xml` | Launcher icon foreground vector |
| `ic_launcher_monochrome.xml` | Adaptive monochrome launcher icon |
| `ic_stat_linguaflow.xml` | Small status/notification icon referenced by `StudyReminderReceiver` |

Adaptive launcher icons are also declared under `mipmap-anydpi-v26`. Portrait and landscape density variants exist under `drawable-port-*` and `drawable-land-*`, allowing different screen orientations and densities to use optimized bitmaps instead of scaling vectors.

### Values and XML resources

`res/values` holds strings and styles. `res/xml` contains configuration files such as `config.xml` and `file_paths.xml`. The `file_paths.xml` resource is referenced by the `FileProvider` authority `${applicationId}.fileprovider`.

The current rules expose two distinct areas:

| `name` attribute | `path` attribute | Exposure rationale |
|---|---|---|
| `apk_downloads` | `.` | Covers the app's external downloads directory including the fallback `downloads` folder used by `ApkUpdaterPlugin`; deliberately does not grant access to the shared SD card |
| `exports` | `exports/` | Restricts share targets to only the cache export subfolder written by `exportTextFile()` |

Because `exports/` is scoped tightly, sharing a backup or Anki export leaks nothing beyond the intended directory. Adding a new writable location should follow the same narrow pattern rather than widening `path="."`.

### Required manifest declarations

The manifest contains:

| Declaration | Reason |
|---|---|
| `INTERNET` | Network requests made by WebView or native components |
| `REQUEST_INSTALL_PACKAGES` | System installer launch for in-app APK updates |
| `RECORD_AUDIO` | Microphone access for `SpeechRecognizerPlugin` |
| `MODIFY_AUDIO_SETTINGS` | Required when `getUserMedia` with `AUDIO_CAPTURE` invokes audio hardware changes |
| `POST_NOTIFICATIONS` | Android 13+ notification delivery by `StudyReminderReceiver` |
| `RECEIVE_BOOT_COMPLETED` | Wake-up scheduling of `StudyReminderReceiver` |
| `QUERY_PACKAGES` | Allows reading other installed packages' signatures during APK update verification |
| `android.speech.RecognitionService` in `<queries>` | Allows detecting Speech Recognition capability |

The main activity is marked `android:exported="true"` because it receives the Android launcher intent. The `FileProvider` is marked non-exported with URI permissions granted only for the specified file paths.

**Section sources**
- [AndroidManifest.xml:1-62](file://android/app/src/main/AndroidManifest.xml#L1-L62)
- [file_paths.xml:1-9](file://android/app/src/main/res/xml/file_paths.xml#L1-L9)

## Performance Considerations

The current implementation favors correctness over aggressive optimization, which suits a language-learning app more than a high-frequency game loop. Key considerations include:

| Area | Current behavior | Potential impact |
|---|---|---|
| APK verification | Compares full signature sets and version codes | Adds startup or download-step cost, but avoids malicious or downgrade installs |
| Recognizer lifecycle | Destroys and recreates `SpeechRecognizer` per session | Prevents leaked resources across repeated start/stop cycles |
| Reminder scheduling | Persists state in `SharedPreferences` | Cheap local read/write; negligible battery impact |
| Background execution | Uses `setAndAllowWhileIdle` | Improves delivery likelihood under Android Doze |
| File export | Single synchronous file write into cache before share dialog | Blocking on the main thread if the cache disk is slow; acceptable for occasional export |
| Gradle JVM memory | Default `org.gradle.jvmargs=-Xmx1536m` | May be insufficient on large workstations; increase only if Gradle OOMs |

If future features introduce frequent background work, evaluate WorkManager instead of raw `AlarmManager`, and measure exact alarm wakeups versus approximate scheduling depending on Android version constraints. Export operations should remain infrequent; batching multiple exports into one file avoids repeating filesystem and permission overhead for each item.

## Troubleshooting Guide

### Debugging native issues

Use Android logging to trace the native layer:

| Task | Command |
|---|---|
| View device logs | `adb logcat -v threadtime` |
| Filter plugin logs | Add filter tags from `@CapacitorPlugin(name = "...")` annotations or app tag `linguaflow` |
| Inspect running processes | `adb shell ps | grep linguaflow` |
| Capture app logs over USB | Prefer `logcat` or Android Studio Logcat with filter `Tag com.linguaflow.app` |
| Reinstall debug build | `adb uninstall com.linguaflow.app` then `assembleDebug` and `adb install` |

Common symptoms:

| Symptom | Likely cause | Resolution approach |
|---|---|---|
| Mic recording starts but stops immediately | Missing `RECORD_AUDIO`, microphone busy, or `SpeechRecognizer` unavailable | Verify runtime permission, confirm Android OS supports `SpeechRecognizer.isRecognitionAvailable` |
| Notification never appears | `POST_NOTIFICATIONS` denied, Android 13+ prompt not shown, or enabled preference false | Trigger `checkPermission`/`requestPermission`, inspect notification channel |
| Daily alarm never fires | `RECEIVE_BOOT_COMPLETED` not preserved, AlarmManager cancelled, or schedule already passed | Inspect SharedPreferences and `AlarmManager` pending intents |
| In-app update rejected | Invalid URL host, wrong package name, downgrade attempt, or signature mismatch | Compare installed APK signature with update archive signature |
| Release build fails silently | Missing `keystore.properties` | Add keystore configuration for release targets |
| Share result is `canceled` instead of `shared` | User pressed Back or Cancel in the system share sheet | This is expected; treat `canceled` as a non-error exit path |
| Share target reports unreadable file | `getUri` resolved outside the `exports/` path covered by `file_paths.xml` | Ensure the path begins with `exports/` and `Filesystem.writeFile` wrote there |

### Updating the plugin registry

After adding, removing, or renaming a native plugin:

1. Ensure the TypeScript side uses the same plugin name declared in `@CapacitorPlugin(name = "...")`.
2. Re-run the frontend build.
3. Run `npx cap sync android`.
4. Clean the Android Gradle cache if registration behaves inconsistently.
5. Confirm `capacitor.plugins.json` and generated module entries under `capacitor.settings.gradle` match the expected set.
6. If a new Capacitor package is involved, also confirm its `implementation project(':...')` line exists in `capacitor.build.gradle`, since some core packages are declared there rather than in the auto-registered registry.

### Gradle and JDK troubleshooting

| Problem | Verification step | Fix |
|---|---|---|
| Lint fails under JDK 25 | Check `gradle --version` and `java -version` | Pin Gradle toolchain to JDK 21 |
| Watcher causes high CPU | Determine whether IDE or Gradle watch mode is enabled | Disable file watcher for Gradle in Android Studio |
| `EBUSY` locks on Android tools | Look for lingering `adb`, Android Studio, or Node file watchers | Kill locked process or wait for lock release |
| `permission denied` for microphone | Check runtime prompt and manifest permission | Ensure `REQUEST_INSTALL_PACKAGES`, `RECORD_AUDIO`, and `MODIFY_AUDIO_SETTINGS` are declared, and ask permission before `startListening` |
| Unexpected no-speech errors | Check language model offline packs | Provide `en-US` fallback and handle `ERROR_NETWORK_TIMEOUT` gracefully |

### Persistence tombstones

Two new storage keys were added for Android persistence under `STORAGE_KEYS`:

| Storage key | Constant | Purpose |
|---|---|---|
| `linguaflow.deleted_books.v1` | `deletedBooks` | Tracks book IDs removed from the library so they do not reappear on subsequent scans or sync |
| `linguaflow.pendingChapterSync.v1` | `pendingChapterSync` | Remembers chapter sync entries that could not complete, preventing them from being retried blindly |

Read and write helpers exist as pairs: `loadDeletedBookIds()` and `saveDeletedBookIds()`, plus `loadPendingChapterSyncs()` and `savePendingChapterSyncs()`. Both constants are also included in the backup/export key set, so tombstone records travel with exported profile snapshots and survive manual import.

**Section sources**
- [storage.ts:1-57](file://src/lib/storage.ts#L1-L57)
- [SpeechRecognizerPlugin.java:1-216](file://android/app/src/main/java/com/linguaflow/app/SpeechRecognizerPlugin.java#L1-L216)
- [StudyReminderReceiver.java:1-175](file://android/app/src/main/java/com/linguaflow/app/StudyReminderReceiver.java#L1-L175)
- [AndroidManifest.xml:1-62](file://android/app/src/main/AndroidManifest.xml#L1-L62)
- [app build.gradle:1-101](file://android/app/build.gradle#L1-L101)

## Conclusion

LinguaFlow's Android packaging separates concerns clearly:

- Capacitor coordinates the web asset location and plugin discovery.
- The manifest centralizes permissions and Android component declarations.
- Gradle enforces SDK constraints and protects release builds through signing validation.
- Each native plugin owns one platform responsibility and communicates through a typed Capacitor channel.
- TypeScript wrappers protect web environments by checking native availability before invoking Android-specific APIs.
- The export pipeline writes files into a confined app-scoped cache directory and shares them through a narrowly authorized `FileProvider`, returning an honest result that distinguishes normal cancellation from failure.
- Tombstone storage keys preserve deletion and retry state without leaking arbitrary application data.

The safest ongoing practice is to keep Capacitor configuration and generated files in sync, pin Kotlin-compatible and JDK 21 toolchains, declare every runtime permission used by a plugin, verify that release builds always carry a deterministic, validated signature, and constrain `file_paths.xml` rules to the smallest necessary directory scope. This makes update delivery, voice input, daily reminders, and file exports predictable across device configurations.