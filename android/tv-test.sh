# Used by .github/workflows/tv-test.yml, inside the emulator step
mkdir -p out; P=io.github.ravigdor1_hue.radiotv
nohup python3 -m http.server 8000 -d site >/dev/null 2>&1 </dev/null & SRV=$!
shot(){ adb exec-out screencap -p > out/$1.png; }
key(){ for k in "$@"; do adb shell input keyevent $k; sleep 0.5; done; }
players(){ U=$(adb shell dumpsys package $P | grep -m1 -o 'userId=[0-9]*' | cut -d= -f2); echo "$1"; adb shell dumpsys audio | grep "u/pid:$U" ; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
O="-a android.intent.action.MAIN -c android.intent.category.LEANBACK_LAUNCHER -n $P/.MainActivity"
adb logcat -c
adb shell am start -W $O; sleep 35; shot 00-before-key
key DPAD_CENTER; sleep 2; shot 01-ok1; key DPAD_CENTER; sleep 2; shot 02-ok2
adb logcat -d -v time | grep -iE "chromium|radiotv|input" | tail -60 > out/log-start.txt
adb shell am force-stop $P; sleep 2; adb shell am start -W $O; sleep 25; shot 03-second
# MENU from the picture opens the menu, on the section that was open last; MENU again returns to the picture
D=6
ks(){ adb shell input keyevent "$@"; sleep 2; }
info(){ ks KEYCODE_MENU; [ $D = 6 ] && ks DPAD_DOWN DPAD_DOWN DPAD_DOWN DPAD_DOWN DPAD_DOWN DPAD_DOWN; D=0; sleep 2; ks DPAD_LEFT; ks DPAD_UP DPAD_UP DPAD_UP DPAD_UP DPAD_UP DPAD_UP DPAD_UP DPAD_UP; shot $1-top; ks DPAD_DOWN DPAD_DOWN DPAD_DOWN DPAD_DOWN DPAD_DOWN DPAD_DOWN DPAD_DOWN; shot $1-row; ks DPAD_CENTER; shot $1; ks BACK; ks KEYCODE_MENU; }
n=0
for ch in 11 12 13 15; do adb shell input keyevent $(echo $ch | sed 's/./KEYCODE_& /g'); sleep 35; shot 1$n-ch$ch; info 1$n-info; n=$((n+1)); done
key DPAD_CENTER; sleep 3; shot 20-list; key DPAD_DOWN DPAD_DOWN DPAD_DOWN; sleep 2; shot 21-list; key BACK; sleep 1
key MENU; sleep 1; key DPAD_UP DPAD_UP DPAD_UP DPAD_UP; sleep 4; key DPAD_LEFT; key DPAD_DOWN DPAD_DOWN DPAD_LEFT DPAD_LEFT; sleep 4; shot 24-films; adb shell dumpsys meminfo $P | grep -E "TOTAL|Graphics" > out/mem.txt
adb logcat -d | grep -iE "CONSOLE|FATAL|AndroidRuntime.*(Exception|at io)" | grep -v Permissions-Policy | tail -60 > out/log.txt
kill $SRV
