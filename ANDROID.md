# PluckReel for Android

The Android app is the same React UI wrapped with [Capacitor](https://capacitorjs.com/). There is no
server: downloads run **on the phone** with yt-dlp, Python, ffmpeg and QuickJS (YouTube's JavaScript
challenges), bundled by [youtubedl-android](https://github.com/yausername/youtubedl-android).

For private use (personal / team), installed from the APK file. Not for the Play Store.

## How it fits together

| Piece | Where |
| --- | --- |
| UI (shared with the website) | `src/` (`isNative` in `src/native.js` switches from the server to the phone) |
| On-device downloader | `android/app/src/main/java/com/jayboxengine/pluckreel/PluckReelPlugin.kt` |
| Background downloads + notification | `.../DownloadService.kt` |
| "Share to PluckReel", permissions | `android/app/src/main/AndroidManifest.xml` |

- `getInfo` returns the same JSON as the server's `/api/info`; `download` saves to `Download/PluckReel`.
- yt-dlp updates itself from yt-dlp's GitHub releases at most once every ~20 hours (the copy bundled
  in the library is old). Slow or flaky connections are retried.
- Downloads keep going when you leave the app or lock the screen (foreground service + notification).

## Build (Windows)

Needs JDK 21 (`JAVA_HOME`) and the Android SDK (`ANDROID_HOME`, platform 37). No Android Studio needed.

```powershell
npm run build; npx cap copy android      # after any UI change
cd android
.\gradlew.bat assembleRelease            # signed APKs, one per phone type
```

Output (build files are kept outside OneDrive): `%LOCALAPPDATA%\PluckReelBuild\app\outputs\apk\release\`

- `app-arm64-v8a-release.apk`: almost all phones (64-bit). Give this one to people.
- `app-armeabi-v7a-release.apk`: old 32-bit phones only.

`assembleDebug` builds test APKs (debuggable WebView, signed with this PC's debug key; they can't
update a release install, uninstall first).

Install on a USB-connected phone: `adb install -r <apk>`. Bump `versionCode`/`versionName` in
`android/app/build.gradle` for each new release you hand out.

## Signing key (keep it safe)

Release APKs are signed with the key in `%USERPROFILE%\.pluckreel\` (`pluckreel-release.jks` and
`keystore.properties` with its password). It is deliberately outside the repo; never commit it.
**Back the folder up.** Without it, new versions can't install over old ones (everyone would have
to uninstall first). Without the file, release builds come out unsigned.

## Known limits

- Vimeo now demands a login for many videos (same with the server; a yt-dlp/Vimeo limitation).
- Android may limit network access for apps while the phone sleeps; downloads started from the app
  run in the foreground service and are not affected.
