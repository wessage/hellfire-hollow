# Hellfire Hollow for Android

This project wraps the Hellfire Hollow game (one HTML file, art included) in a small Android app. The game is bundled inside the app, so it plays with no internet.

What the app does: full screen, locked to landscape, screen stays awake, touch controls appear when you touch the screen, PlayStation/Xbox controllers work. The Back button or swipe pauses the game while you play and only leaves from the title screen, so an edge swipe next to the on-screen stick will not close it.

## Install and update

Every push to `main` builds a new APK automatically (about 2 minutes). When it finishes:

1. Open the repository's **Releases** page and tap **Hellfire Hollow (latest build)**.
2. Tap `Hellfire-Hollow.apk` to download it, then tap the download to install. Android treats it as an update of the app you already have, and your settings stay.

The same file is also on the run's page under **Artifacts** as a zip.

All builds are signed with the key stored in `app/hellfire.keystore`, which is what lets Android accept them as updates. Keep that file. This is a personal-use build, not a Play Store release.

## Updating the game later

Replace `app/src/main/assets/index.html` with the new game file, keep the extra layout lines at the end of its first `<style>` block (the ones starting with `html,body{margin:0;height:100%`), and run the workflow again.
