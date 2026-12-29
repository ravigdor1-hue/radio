# Used by .github/workflows/tv-test.yml, inside the emulator step
mkdir -p out; P=io.github.ravigdor1_hue.radiotv
nohup python3 -m http.server 8000 -d site >/dev/null 2>&1 </dev/null & SRV=$!
shot(){ adb exec-out screencap -p > out/$1.png; }
key(){ for k in "$@"; do adb shell input keyevent $k; sleep 0.5; done; }
players(){ U=$(adb shell dumpsys package $P | grep -m1 -o 'userId=[0-9]*' | cut -d= -f2); echo "$1"; adb shell dumpsys audio | grep "u/pid:$U" ; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
O="-a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER -n $P/.MainActivity"
adb logcat -c
adb shell am start -W $O; sleep 14
key DPAD_CENTER; sleep 1; key BACK; sleep 1; key BACK; sleep 1; key DPAD_DOWN DPAD_DOWN; sleep 4; key DPAD_LEFT DPAD_CENTER; sleep 2; shot 05-film
key DPAD_CENTER; sleep 16; shot 06-watch; key DPAD_CENTER; sleep 1; shot 07-pause; key DPAD_CENTER; sleep 1
key BACK; sleep 1; key BACK; sleep 1; key BACK; sleep 1; key DPAD_DOWN; sleep 4; key DPAD_LEFT DPAD_CENTER; sleep 16; shot 08-song
key KEYCODE_1 KEYCODE_1; sleep 9; shot 09-number; players tv > out/players.txt
key HOME; sleep 3; players "after home" >> out/players.txt
adb shell am start -W $O; sleep 8; shot 10-return
# the phone's own films page, to compare
adb shell am start -W -a android.intent.action.VIEW -d https://ravigdor1-hue.github.io/radio/movies/ $P; sleep 8; shot 11-phone-films
adb logcat -d | grep -iE "CONSOLE|FATAL|AndroidRuntime.*(Exception|at io)" | grep -v Permissions-Policy | tail -60 > out/log.txt
kill $SRV
