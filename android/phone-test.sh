# Used by .github/workflows/phone-test.yml, inside the emulator step. No touch before the turn: that is the case that failed on a real phone.
mkdir -p out; P=io.github.ravigdor1_hue.radiotv; S=site/radio
cp android/t.mp4 $S/t.mp4
sed -i 's#<head>#<head><script>try{localStorage.setItem("app.lang","he")}catch(e){}</script>#' $S/tv/index.html $S/movies/index.html
sed -i 's#^  startDefault();#  fetch("/radio/t.mp4").then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(new Blob([b],{type:"video/mp4"}))+"\#.mp4";play({url:u,name:"test",he:"test",logo:"",cats:[],cc:""})});#' $S/tv/index.html
sed -i 's#^load();#load();setTimeout(()=>{fetch("/radio/t.mp4").then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(new Blob([b],{type:"video/mp4"}))+"\#.mp4";const it=all.find(x=>x.v);it.v=u;open(it)})},4000);#' $S/movies/index.html
# a test is not a user: never reach the live user count or the feedback address
sed -i 's#media-center-alerts.ravigdor1.workers.dev#count.invalid#g' $S/theme.js $S/box/box.js; ! grep -rq "media-center-alerts[.]" $S --include=*.js --include=*.html || { echo 'the live count is still reachable'; exit 1; }
# the offline worker fetches the published site past our local copy, with the real count address: keep it from ever being installed
grep -rl 'serviceWorker[.]register(' $S --include=*.js --include=*.html | xargs sed -i 's#navigator[.]serviceWorker[.]register(#(()=>Promise.reject())(#g'; ! grep -rq 'serviceWorker[.]register(' $S --include=*.js --include=*.html || { echo 'the offline worker is still on'; exit 1; }
nohup python3 -m http.server 8000 -d site >/dev/null 2>&1 </dev/null & SRV=$!
shot(){ adb exec-out screencap -p > out/$1.png; }
turn(){ adb shell cmd window user-rotation lock $1; sleep 4; }
bars(){ echo "$1"; adb shell dumpsys window | grep -E "mDisplayInfo|type=(statusBars|navigationBars).*visible=" | grep -oE "type=(statusBars|navigationBars)[^}]*visible=(true|false)" | sort -u; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb shell pm grant $P android.permission.POST_NOTIFICATIONS
adb shell cmd overlay enable-exclusive --category com.android.internal.systemui.navbar.threebutton
adb shell cmd overlay enable-exclusive --category com.android.internal.display.cutout.emulation.hole
adb shell cmd window user-rotation lock 0
adb logcat -c
go(){ adb shell am force-stop $P; adb shell cmd window user-rotation lock 0; adb shell pm clear $P >/dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell am start -a android.intent.action.VIEW -d https://ravigdor1-hue.github.io/radio/$1/ $P; sleep 20; }
for i in $(seq 30); do adb shell dumpsys connectivity | grep -q "Active default network: [0-9]" && break; sleep 2; done
adb() { timeout 40 $(which -a adb | head -1) "$@"; }
{
go tv; shot 1-tv-upright; turn 1; shot 2-tv-turned; bars "tv turned"
adb shell input tap 1000 450; sleep 1; shot 3-tv-buttons; turn 0; shot 4-tv-back; bars "tv back"
go movies; turn 1; shot 5-film-turned; bars "film turned"; turn 0; shot 6-film-back; bars "film back"
sed -i 's/NAV=false/NAV=true/' $S/theme.js; go tv; turn 1; shot 7-no-buttons; bars "phone buttons hidden too"; turn 0; shot 8-no-buttons-back; bars back
sed -i 's/fullBars/fullBarsX/g' $S/tv/index.html $S/theme.js; go tv; turn 1; shot 9-old-app-turned; bars "app without the bridge"
} 2>&1 | tee out/log.txt
adb logcat -d | grep -iE "CONSOLE|FATAL|AndroidRuntime.*(Exception|at io)" | grep -v Permissions-Policy | tail -50 >> out/log.txt
kill $SRV
