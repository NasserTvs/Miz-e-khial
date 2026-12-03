#!/usr/bin/env bash
set -euo pipefail
app=io.github.nassertvs.mizekhial
launch() {
  adb shell am start -W -n "$app/.GameActivity"
  for attempt in {1..25}; do
    adb shell uiautomator dump /sdcard/game.xml >/dev/null || true
    adb shell cat /sdcard/game.xml > /tmp/game-screen.xml 2>/dev/null || true
    if grep -q 'بازی حضوری' /tmp/game-screen.xml; then return; fi
    sleep 1
  done
  head -c 10000 /tmp/game-screen.xml
  adb logcat -d -s chromium AndroidRuntime | tail -40
  echo 'Offline home screen did not appear'
  exit 1
}
adb install original/Miz-e-Khial.apk
if adb install -r current/Miz-e-Khial.apk > /tmp/update-status 2>&1; then
  echo 'Unexpected signature match'
  exit 1
fi
grep UPDATE_INCOMPATIBLE /tmp/update-status
adb uninstall "$app"
adb shell svc wifi disable
adb shell svc data disable
adb install current/Miz-e-Khial.apk
launch
adb shell am force-stop "$app"
adb install -r current/Miz-e-Khial.apk
launch
echo 'Released APK launched offline after a fresh install and an in-place reinstall.'
