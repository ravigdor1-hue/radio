# Used by .github/workflows/call-test.yml, inside the emulator step.
mkdir -p out; P=io.github.ravigdor1_hue.radiotv; S=site/radio
cp android/t.mp4 $S/t.mp4
sed -i 's#<head>#<head><script>try{localStorage.setItem("app.lang","he")}catch(e){}</script>#' $S/tv/index.html $S/index.html $S/movies/index.html
sed -i 's#^  startDefault();#  fetch("/radio/t.mp4").then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(new Blob([b],{type:"video/mp4"}))+"\#.mp4";play({url:u,name:"test",he:"test",logo:"",cats:[],cc:""})});#' $S/tv/index.html
# the phone's own player (app closed) gets a plain address
sed -i 's#one=c=>({url:srcUrl(c),#one=c=>({url:"http://10.0.2.2:8000/radio/t.mp4",#' $S/tv/index.html; grep -c 'one=c=>({url:"http' $S/tv/index.html
sed -i 's#^if(window.appBgIn)appBgIn();#fetch("/radio/t.mp4").then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(new Blob([b],{type:"video/mp4"}))+"\#.mp4";tune({id:"x",name:"radiotest",urls:[u]})});#' $S/index.html
sed -i 's#^load();#load();setTimeout(()=>{fetch("/radio/t.mp4").then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(new Blob([b],{type:"video/mp4"}))+"\#.mp4";const it=all.find(x=>x.v);it.v=u;open(it)})},4000);#' $S/movies/index.html
# a test is not a user: never reach the live user count or the feedback address
sed -i 's#media-center-alerts.ravigdor1.workers.dev#count.invalid#g' $S/theme.js $S/box/box.js; ! grep -rq "media-center-alerts[.]" $S --include=*.js --include=*.html || { echo 'the live count is still reachable'; exit 1; }
grep -rl 'serviceWorker[.]register(' $S --include=*.js --include=*.html | xargs sed -i 's#navigator[.]serviceWorker[.]register(#(()=>Promise.reject())(#g'; ! grep -rq 'serviceWorker[.]register(' $S --include=*.js --include=*.html || { echo 'the offline worker is still on'; exit 1; }
nohup python3 -m http.server 8000 -d site >/dev/null 2>&1 </dev/null & SRV=$!
A=$(which adb); adb() { timeout 40 $A "$@"; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
U=$(adb shell dumpsys package $P | grep -m1 -oE '(userId|appId)=[0-9]*' | cut -d= -f2)
shot(){ adb exec-out screencap -p > out/$1.png; }
# what the phone says: the app's sound players that run now, and the phone's sound mode
st(){ adb shell dumpsys audio > /tmp/a; N=$(grep "u/pid:$U/" /tmp/a | grep -c 'state:started'); M=$(grep -oE 'mode \((requested|actual|internal)[^)]*\) *= *[A-Z_a-z0-9]+' /tmp/a | sort -u | tr '\n' ' '); echo "$1: playing=$N want=$2 $([ $([ $N -gt 0 ] && echo 1 || echo 0) = $2 ] && echo OK || echo WRONG) [$M]"; }
ring(){ adb emu gsm call 5551234 >/dev/null; sleep 5; }
answer(){ adb emu gsm accept 5551234 >/dev/null; sleep 4; }
hang(){ adb emu gsm cancel 5551234 >/dev/null; sleep 6; }
go(){ adb shell am force-stop $P; adb shell pm clear $P >/dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell am start -a android.intent.action.VIEW -d https://ravigdor1-hue.github.io/radio/$1 $P >/dev/null; sleep ${2:-16}; }
for i in $(seq 30); do adb shell dumpsys connectivity | grep -q "Active default network: [0-9]" && break; sleep 2; done
adb logcat -c
{
for pg in tv/ "" movies/; do
  echo "== page /$pg"; go "$pg" 20; shot "1-${pg%/}"; st before 1
  ring; st ringing 0; shot "2-ring-${pg%/}"; answer; st talking 0; hang; st after 1; shot "3-after-${pg%/}"
  ring; st "ringing again" 0; hang; st "not answered" 1
done
echo "== tv, home button during the call"; go tv/; ring; answer; adb shell input keyevent HOME; sleep 5; st "home in the call" 0; hang; st "after, app in the background" 1
echo "== then a call while in the background"; ring; st ringing 0; answer; st talking 0; hang; st after 1
echo "== outgoing"; adb shell am start -a android.intent.action.CALL -d tel:5557777 >/dev/null; sleep 7; st dialled 0; shot 4-outgoing; adb emu gsm cancel 5557777 >/dev/null; adb shell input keyevent ENDCALL; sleep 7; st after 1
echo "== app closed, the phone's own player"; adb shell input keyevent WAKEUP; adb shell input keyevent HOME; T=$(adb shell dumpsys activity recents | grep -m1 -oE "Task\{[^}]*$P[^}]*" | grep -oE '#[0-9]+' | tr -d '#'); adb shell am stack remove $T || adb shell am task remove $T; sleep 9; st "closed" 1; ring; st ringing 0; answer; st talking 0; hang; st after 1
echo "== paused by the user before the call"; go tv/; adb shell input keyevent HOME; sleep 3; adb shell cmd media_session dispatch pause; sleep 3; st paused 0; ring; hang; st "after the call" 0
adb shell run-as $P cat shared_prefs/bg.xml
} 2>&1 | tee out/log.txt
adb logcat -d | grep -iE "CONSOLE|FATAL|AndroidRuntime.*(Exception|at io)" | grep -v Permissions-Policy | tail -40 >> out/log.txt
kill $SRV; true
