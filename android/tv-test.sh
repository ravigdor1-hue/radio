# Used by .github/workflows/tv-test.yml, inside the emulator step
mkdir -p out; P=io.github.ravigdor1_hue.radiotv
(cd site && python3 -m http.server 8000 >/dev/null 2>&1 &)
shot(){ adb exec-out screencap -p > out/$1.png; }
key(){ for k in "$@"; do adb shell input keyevent $k; sleep 0.4; done; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER > out/launcher.txt
adb shell dumpsys package com.google.android.webview | grep versionName > out/webview.txt; adb shell dumpsys package com.android.webview | grep versionName >> out/webview.txt
adb logcat -c
key KEYCODE_HOME; sleep 4; shot 00-home
adb shell am start -W -a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER -n $P/.MainActivity
sleep 14; shot 01-first
key DPAD_CENTER; sleep 6; shot 02-play
key DPAD_UP; sleep 6; shot 03-up
key DPAD_CENTER; sleep 2; shot 04-list
key DPAD_DOWN DPAD_DOWN; adb shell input keyevent --longpress DPAD_CENTER; sleep 1; shot 05-long
key BACK BACK; sleep 2; shot 06-menu
key BACK; key DPAD_DOWN; sleep 2; key DPAD_LEFT DPAD_CENTER; sleep 8; shot 07-radio
key BACK BACK; key DPAD_DOWN; sleep 3; key DPAD_LEFT DPAD_CENTER; sleep 2; shot 08-film
key DPAD_CENTER; sleep 12; shot 09-watch
key 1 5; sleep 10; shot 10-number
adb shell dumpsys media.audio_flinger | grep -c "yes" > out/audio.txt || true
key HOME; sleep 4; shot 11-left
adb shell dumpsys audio | grep -i "$P\|state:started" | tail -5 > out/audio-after-home.txt || true
adb shell am start -W -n $P/.MainActivity; sleep 8; shot 12-return
key BACK BACK BACK; sleep 2; shot 13-exit
key DPAD_LEFT DPAD_CENTER; sleep 2; shot 14-out
adb shell pidof $P > out/pid-after-exit.txt || true
adb logcat -d | grep -iE "chromium|AndroidRuntime|$P" | tail -150 > out/log.txt
true
