# Used by .github/workflows/tv-test.yml, inside the emulator step
mkdir -p out; P=io.github.ravigdor1_hue.radiotv
nohup python3 -m http.server 8000 -d site >/dev/null 2>&1 </dev/null & SRV=$!
shot(){ adb exec-out screencap -p > out/$1.png; }
key(){ for k in "$@"; do adb shell input keyevent $k; sleep 0.5; done; }
players(){ U=$(adb shell dumpsys package $P | grep -m1 -o 'userId=[0-9]*' | cut -d= -f2); echo "$1"; adb shell dumpsys audio | grep "u/pid:$U" ; }
adb shell cmd connectivity airplane-mode enable; sleep 3
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
O="-a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER -n $P/.MainActivity"
adb logcat -c
key HOME; sleep 2
adb shell am start -W $O; sleep 5; shot 00-start
adb shell cmd connectivity airplane-mode disable; sleep 22; shot 01-first
key DPAD_CENTER; sleep 1; key DPAD_UP; sleep 1; shot 02-loading; sleep 4
key BACK; sleep 1; key BACK; sleep 1; key DPAD_DOWN; sleep 2; key DPAD_LEFT DPAD_CENTER; sleep 7; shot 03-radio; players radio > out/players.txt
key BACK; sleep 1; key BACK DPAD_DOWN; sleep 4; shot 04-films; key DPAD_LEFT DPAD_CENTER; sleep 2; shot 05-film
key DPAD_CENTER; sleep 14; shot 06-watch; key DPAD_CENTER; sleep 1; shot 07-pause; key DPAD_CENTER
key BACK; sleep 1; key BACK; sleep 1; key BACK; sleep 1; key DPAD_DOWN; sleep 4; key DPAD_LEFT DPAD_CENTER; sleep 14; shot 08-song
key 1 1; sleep 8; shot 09-number; players tv >> out/players.txt
key HOME; sleep 3; players "after home" >> out/players.txt
adb shell am start -W $O; sleep 8; shot 10-return
key MENU; sleep 1; shot 11-menu
adb logcat -d | grep -iE "CONSOLE|FATAL|AndroidRuntime.*(Exception|at io)" | tail -60 > out/log.txt
kill $SRV
