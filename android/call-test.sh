# Used by .github/workflows/call-test.yml, inside the emulator step.
mkdir -p out; P=io.github.ravigdor1_hue.radiotv; S=site/radio
PART=$1; cp android/t.mp4 $S/t.mp4; [ $PART = away ] && cp android/a.mp4 $S/t.mp4 # real stations have no picture; the phone pauses a hidden page that has one
sed -i 's#<head>#<head><script>try{localStorage.setItem("app.lang","he")}catch(e){}</script>#' $S/tv/index.html $S/index.html $S/movies/index.html
sed -i 's#^  startDefault();#  fetch("/radio/t.mp4").then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(new Blob([b],{type:"video/mp4"}))+"\#.mp4";play({url:u,name:"test",he:"test",logo:"",cats:[],cc:""})});#' $S/tv/index.html
# the phone's own player (app closed) gets a plain address
sed -i 's#one=c=>({url:srcUrl(c),#one=c=>({url:"http://10.0.2.2:8000/radio/t.mp4",#' $S/tv/index.html; grep -c 'one=c=>({url:"http' $S/tv/index.html
sed -i 's#^if(window.appBgIn)appBgIn();#fetch("/radio/t.mp4").then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(new Blob([b],{type:"audio/mp4"}))+"\#.mp4";tune({id:"x",name:"radiotest",urls:[u]})});#' $S/index.html
sed -i 's#^load();#load();setTimeout(()=>{fetch("/radio/t.mp4").then(r=>r.blob()).then(b=>{const u=URL.createObjectURL(new Blob([b],{type:"video/mp4"}))+"\#.mp4";const it=all.find(x=>x.v);it.v=u;open(it)})},4000);#' $S/movies/index.html
# a test is not a user: never reach the live user count or the feedback address
sed -i 's#media-center-alerts.ravigdor1.workers.dev#count.invalid#g' $S/theme.js $S/box/box.js; ! grep -rq "media-center-alerts[.]" $S --include=*.js --include=*.html || { echo 'the live count is still reachable'; exit 1; }
grep -rl 'serviceWorker[.]register(' $S --include=*.js --include=*.html | xargs sed -i 's#navigator[.]serviceWorker[.]register(#(()=>Promise.reject())(#g'; ! grep -rq 'serviceWorker[.]register(' $S --include=*.js --include=*.html || { echo 'the offline worker is still on'; exit 1; }
echo 'setInterval(function(){console.log("PLAYSTATE "+([].some.call(document.querySelectorAll("video,audio"),function(m){return !m.paused&&m.readyState>2&&m.currentTime>0})?1:0))},500);' >> $S/theme.js
nohup python3 -m http.server 8000 -d site >/dev/null 2>&1 </dev/null & SRV=$!
A=$(which adb); adb() { timeout 40 $A "$@"; }
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
U=$(adb shell dumpsys package $P | grep -m1 -oE '(userId|appId)=[0-9]*' | cut -d= -f2)
shot(){ adb exec-out screencap -p > out/$1.png; }
# want: what should be heard. The page says every half second whether something plays; after the app is closed, the phone says it
st(){ adb shell dumpsys audio > /tmp/a; M=$(grep -iE 'mode *[=:] *MODE_|mMode' /tmp/a | head -3 | tr -s ' ' | tr '\n' ';' | cut -c1-120)
 if [ "$3" = phone ]; then N=$(grep "u/pid:$U/" /tmp/a | grep -c 'state:started'); [ $N -gt 0 ] && N=1; else N=$(adb logcat -d | grep -o 'PLAYSTATE [01]' | tail -1 | cut -d' ' -f2); fi
 echo "$1: playing=$N want=$2 $([ "$N" = $2 ] && echo OK || echo WRONG) [$M]"; }
ring(){ adb emu gsm call 5551234 >/dev/null; sleep 5; }
answer(){ adb emu gsm accept 5551234 >/dev/null; sleep 4; }
hang(){ adb emu gsm cancel 5551234 >/dev/null; sleep 6; }
go(){ adb logcat -c; adb shell am force-stop $P; adb shell pm clear $P >/dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell am start -a android.intent.action.VIEW -d https://ravigdor1-hue.github.io/radio/$1 $P >/dev/null; for i in $(seq 40); do sleep 2; adb logcat -d | grep -o 'PLAYSTATE [01]' | tail -1 | grep -q 1 && break; done; sleep 4; }
for i in $(seq 30); do adb shell dumpsys connectivity | grep -q "Active default network: [0-9]" && break; sleep 2; done
adb logcat -c
{
case $PART in
tv|radio|movies) pg=$PART/; [ $PART = radio ] && pg=
  go "$pg" 20; shot 1; st before 1; ring; st ringing 0; shot 2-ring; answer; st talking 0; hang; st after 1; shot 3-after
  ring; st "ringing again" 0; hang; st "not answered" 1
  adb shell am start -a android.intent.action.CALL -d tel:5557777 >/dev/null; sleep 7; st "dialled" 0; adb emu gsm cancel 5557777 >/dev/null; adb shell input keyevent ENDCALL; sleep 9; st "after dialling" 1; shot 4;;
home) go tv/ 20; st before 1; ring; answer; adb shell input keyevent HOME; sleep 5; st "home in the call" 0; sleep 20; st "still in the call" 0; hang; st "after, app in the background" 1; shot 1
  ring; st "ringing, app in the background" 0; answer; st talking 0; hang; st after 1; adb shell am start $P/.MainActivity >/dev/null; sleep 5; st "back in the app" 1; shot 2;;
away) go "" 20; adb shell input keyevent HOME; sleep 25; echo "each half second around HOME:"; adb logcat -d -v time | grep -E "PLAYSTATE|START u0.*HOME" | tail -70 | sed -E "s/^[^ ]+ ([^ ]+) .*(PLAYSTATE [01]|HOME).*/\1 \2/" | tr "\n" ";" ; echo; st "radio in the background" 1; ring; st ringing 0; answer; st talking 0; hang; st after 1
  adb shell cmd media_session dispatch pause; sleep 3; st "paused by the user" 0; ring; st ringing 0; hang; st "stays paused" 0;;
closed) go tv/ 20; adb shell input keyevent HOME; sleep 8; T=$(adb shell am stack list | grep $P | grep -oE 'taskId=[0-9]+' | head -1 | cut -d= -f2); echo "task $T"; adb shell am stack remove $T; sleep 10; st closed 1 phone; grep u/pid:$U/ /tmp/a | cut -c1-250; ring; st ringing 0 phone; answer; st talking 0 phone; hang; st after 1 phone;;
esac
adb shell run-as $P cat shared_prefs/bg.xml | sed 's/&#10;/\n/g'
} 2>&1 | tee out/log.txt
adb logcat -d | grep -v PLAYSTATE | grep -iE "CONSOLE|FATAL|AndroidRuntime.*(Exception|at io)" | grep -v Permissions-Policy | tail -40 >> out/log.txt
kill $SRV; true
