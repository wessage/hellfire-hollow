# Hellfire Hollow for Android

This project wraps the Hellfire Hollow game (one HTML file, art included) in a small Android app. The game is bundled inside the app, so it plays with no internet.

What the app does: full screen, locked to landscape, screen stays awake, touch controls appear when you touch the screen, PlayStation/Xbox controllers work. The Back button or swipe pauses the game while you play and only leaves from the title screen, so an edge swipe next to the on-screen stick will not close it.

## Build the APK (free, no Android Studio)

GitHub builds it for you in the cloud:

1. Make a free account at github.com and create a new repository (any name, public or private).
2. Upload this folder's contents to the repository's `main` branch. The folders `app` and `.github` (note the dot) must go up with everything inside them. On a computer you can drag the whole folder onto the "Upload files" page. A phone or tablet browser usually cannot upload folders, so use a computer for this step if you can.
3. Open the repository's **Actions** tab, choose **Build Hellfire Hollow APK**, then **Run workflow**. It takes about 5 to 10 minutes.
4. Open the finished run, scroll to **Artifacts**, download `Hellfire-Hollow-Android-APK`, unzip it and open `app-debug.apk` on your tablet. Android will ask you to allow installs from that app (your browser or file manager).

This is a debug build for your own use, not a Play Store release.

## Updating the game later

Replace `app/src/main/assets/index.html` with the new game file, keep the extra layout lines at the end of its first `<style>` block (the ones starting with `html,body{margin:0;height:100%`), and run the workflow again.
