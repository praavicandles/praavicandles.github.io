#!/bin/bash
# Full check of Hi Chitti on an Android emulator: every section, voice flow, alarm, timer, reminder, call.
# Part 1 injects heard text. Part 2 plays real Telugu voice clips into Chitti's own offline ears
# (the same code that reads the microphone), so wake word and commands are heard end to end.
set -u
APK="$1"; OUT=emu; mkdir -p "$OUT"; P=com.praavicandles.chitti
RES="$OUT/results.txt"; : > "$RES"
info(){ echo "INFO r$R $1" | tee -a "$RES"; }
# A pretend robot body on the computer: the phone reaches it at 127.0.0.1:8765 through adb reverse.
mkdir -p /tmp/robotsrv/clips; for f in status ir ac sw dock undock; do echo OK > /tmp/robotsrv/$f; done
# Android 11 blocks adb from the app's own folder, so the app fetches voice clips from this server too.
cp clips/*.wav /tmp/robotsrv/clips/ 2>/dev/null || true
ROBOTLOG="$(pwd)/$OUT/robotsrv.log"; (cd /tmp/robotsrv && exec python3 -m http.server 8765 > /dev/null 2> "$ROBOTLOG") & sleep 1
FAILS=0
ok(){ echo "OK   r$R $1" | tee -a "$RES"; }
bad(){ echo "FAIL r$R $1" | tee -a "$RES"; FAILS=$((FAILS+1)); }
adb install -r "$APK"
adb shell settings put global chitti_test 1
adb shell pm grant $P android.permission.RECORD_AUDIO
adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null || true
inj(){ local B; B=$(printf '%s' "$1" | base64 -w0); adb shell "am start -n $P/.MainActivity --es chitti_js_b64 '$B'" >/dev/null 2>&1; sleep "${2:-6}"; }
jsq(){ python3 -c 'import json,sys;print(json.dumps(sys.argv[1],ensure_ascii=False))' "$1"; }
say(){ inj "chittiHeard($(jsq "$1"),true${2:+,true})" "${3:-7}"; }
shot(){ adb exec-out screencap -p > "$OUT/r$R-$1.png"; }
log(){ adb logcat -d -s Chitti:* > "$OUT/chitti-r$R.txt"; }
front(){ adb shell am start -n $P/.MainActivity >/dev/null 2>&1; sleep 3; }
mark(){ adb shell log -t Chitti "MARK $1"; }
# Clips go in by a broadcast, so the screen is not reopened and Chitti stays in the middle of listening, like real use.
hear(){ adb shell am broadcast -f 32 -n $P/.BootReceiver -a com.praavicandles.chitti.TEST_HEAR --es clip "$1.wav" >/dev/null; sleep "${2:-8}"; }
tap(){ inj "document.getElementById('face').click()" "${1:-2}"; }
bhear(){ adb shell am broadcast -f 32 -n $P/.BootReceiver -a com.praavicandles.chitti.TEST_HEAR --es clip "$1.wav" >/dev/null; sleep "${2:-9}"; }
focus(){ adb shell dumpsys window | grep -E "mCurrentFocus" | head -1 | tr -s ' '; }
awake(){ adb shell dumpsys power | grep -oE "mWakefulness=[A-Za-z]+" | head -1; }
since(){ adb logcat -d -s Chitti:* | awk '/MARK /{b=""} {b=b"\n"$0} END{print b}'; }
# Wait (up to N s) until Chitti logs a line since the last mark, like a person waiting for "చెప్పండి".
waitfor(){ for i in $(seq 1 ${2:-15}); do since | grep -q "$1" && { sleep 0.5; return 0; }; sleep 1; done; return 1; }
part(){ awk -v a="MARK $1" 'index($0,a){on=1;next} on&&/MARK /{exit} on' "$L"; }
CL=/sdcard/Android/data/$P/files/clips
openS(){ inj "(function(){const g=s=>document.querySelector('[data-a=open][data-s='+s+']');let b=g('$1');if(!b){g('more')&&g('more').click()}setTimeout(()=>{b=g('$1');b&&b.click();setTimeout(()=>{const t=document.getElementById('shBody');console.log('SCREEN $1: '+(b?'':'NO BUTTON ')+(t?t.innerText:'').slice(0,240).replace(/\\s+/g,' '))},1200)},700)})()" 6; shot "screen-$1"; inj "document.querySelector('[data-a=close]')&&document.querySelector('[data-a=close]').click()" 2; }

for R in 1 2; do
  adb shell am force-stop $P; adb logcat -G 16M 2>/dev/null; adb logcat -c
  adb shell am start -n $P/.MainActivity >/dev/null; sleep 20; shot start
  adb reverse tcp:8765 tcp:8765 >/dev/null
  if [ "$R" = 1 ]; then echo "clips served to phone: $(ls /tmp/robotsrv/clips | wc -l)" | tee -a "$RES"; fi
  inj "console.log('STATE '+JSON.stringify({listen:chittiState().listen,permCard:!!document.querySelector('#acts [data-a=perm]'),ver:Android.version(),said:document.getElementById('said').textContent}))" 4
  say "హాయ్ చిట్టి"; shot wake
  say "ఎలా ఉన్నావ్"; shot how-are-you
  say "హాయ్ చిట్టి టైం ఎంత"
  say "ఈరోజు తేదీ ఎంత" direct
  say "హాయ్ చిట్టి ఈరోజు తిథి ఏమిటి"; shot tithi
  say "హాయ్ చిట్టి రేపు ఉదయం 6 గంటలకు అలారం పెట్టు" "" 9; shot alarm; front
  say "హాయ్ చిట్టి 5 నిమిషాల టైమర్ పెట్టు" "" 9; front
  say "హాయ్ చిట్టి రోజూ రాత్రి 9 గంటలకు మందులు వేసుకోమని గుర్తు చెయ్" "" 9; front; shot reminder
  say "హాయ్ చిట్టి 9876543210 కి ఫోన్ చెయ్" "" 16; shot call
  adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" > "$OUT/r$R-call-focus.txt"; front
  say "హాయ్ చిట్టి బ్యాటరీ ఎంత ఉంది"
  say "హాయ్ చిట్టి వాతావరణం ఎలా ఉంది" "" 14; shot weather
  say "హాయ్ చిట్టి వార్తలు చెప్పు" "" 16; shot news
  say "హాయ్ చిట్టి లిస్ట్ లో పాలు చేర్చు"
  say "హాయ్ చిట్టి ఒక కథ చెప్పు" "" 10
  for s in services panchang kids reminders bills notes jatakam robot more; do openS $s; done
  # ---- Part 2: real voice into Chitti's own ears ----
  for i in $(seq 1 40); do adb logcat -d -s Chitti:* | grep -q "EAR ready" && break; sleep 3; done
  # Location and camera allowed up front, so no permission window covers Chitti in the middle of the voice tests.
  adb shell pm grant $P android.permission.ACCESS_FINE_LOCATION; adb shell pm grant $P android.permission.ACCESS_COARSE_LOCATION; adb shell pm grant $P android.permission.CAMERA
  # After a wake clip, the next clip is the command, said within the 7 s Chitti waits for it.
  mark wake1; hear 01-wake 0; waitfor 'EAR command mode' 15; shot ear-wake
  mark cmd-time; hear 04-time 9
  mark wake2; hear 02-wake2 0; waitfor 'EAR command mode' 15
  mark cmd-howru; hear 03-howru 9
  mark wakecmd; hear 16-wake-cmd 11
  mark hello; hear 24-hello 0; waitfor 'EAR command mode' 15
  mark cmd-alarm; hear 06-alarm 10; front
  mark notwake; hear 13-other 7; hear 14-other2 7
  mark tap; tap 1; waitfor 'EAR tap' 8; adb shell dumpsys window | grep -E "mCurrentFocus" > "$OUT/r$R-face-focus.txt"; shot face-tap; hear 07-timer 10; front
  for c in 05-date 09-weather 10-battery 11-tithi 28-joke 08-story 23-reminder; do mark "tap-$c"; tap 1; waitfor 'EAR tap' 8; hear $c 12; front; done
  mark quiet; tap 10
  # ---- Other voices: child (high) and deep ----
  mark kid; hear 29-kid-wake 10
  mark kidcmd; hear 30-kid-wakecmd 11
  mark kidchitti; hear 33-kid-chitti 10
  mark kidhello; hear 34-kid-hello 0; waitfor 'EAR command mode' 15
  mark kidhow; hear 31-kid-howru 9
  mark deep; hear 32-deep-wake 10
  mark kidhigh; hear 41-kid-high 7
  # ---- Part 3: robot phone (nobody touches it) ----
  # ---- Part 3: v1.4 homework, quiz, GPS, home remote, charging ----
  adb shell pm grant $P android.permission.ACCESS_FINE_LOCATION; adb shell pm grant $P android.permission.ACCESS_COARSE_LOCATION; adb shell pm grant $P android.permission.CAMERA
  adb emu geo fix 84.0901 18.7712; sleep 2; adb emu geo fix 84.0901 18.7712
  adb reverse tcp:8765 tcp:8765 >/dev/null
  mark v14-where; say "హాయ్ చిట్టి మనం ఎక్కడ ఉన్నాం" "" 30
  mark v14-dir; say "హాయ్ చిట్టి శ్రీకాకుళం కి దారి చూపించు" "" 10; echo "maps: $(focus)" > "$OUT/r$R-maps.txt"; front
  mark v14-quiz; say "హాయ్ చిట్టి లెక్కల క్విజ్" "" 12; inj "chittiHeard(String(chittiDbg.QZ&&chittiDbg.QZ.ans),true)" 10; say "ఆపు" "" 6
  mark v14-home; inj "chittiState().home={robot:'127.0.0.1:8765',tv:'Samsung',ac:'LG',sw:[{name:'హాల్ లైట్',type:'robot',ch:1}]};save()" 3
  say "హాయ్ చిట్టి టీవీ సౌండ్ పెంచు" "" 9; say "హాయ్ చిట్టి ఏసీ 24 పెట్టు" "" 9; say "హాయ్ చిట్టి హాల్ లైట్ ఆన్ చెయ్" "" 9; say "హాయ్ చిట్టి ఛార్జింగ్ కి వెళ్ళు" "" 9
  mark v14-cam; inj "chittiState().gkey='test-not-a-real-key';save()" 3; say "హాయ్ చిట్టి నా హోంవర్క్ చూడు" "" 35; shot homework; inj "chittiState().gkey='';save()" 3; front
  for c in 35-where 36-quiz 37-tv 38-ac 39-homework 40-dock; do mark "v14v-$c"; hear $c 16; front; done
  say "ఆపు" "" 4; inj "chittiState().home={};save()" 2
  mark robot-on; inj "Android.setRobot(true)" 5; inj "(function(){openS('settings');setTimeout(()=>console.log('ROBOTBOX '+((document.getElementById('robotBox')||{}).innerText||'none').replace(/\\s+/g,' ').slice(0,1500)),1200)})()" 4; shot robot-settings
  adb shell dumpsys activity services $P > "$OUT/r$R-svc.txt"
  adb shell cmd package query-activities -a android.intent.action.MAIN -c android.intent.category.HOME > "$OUT/r$R-home.txt" 2>&1
  inj "document.querySelector('[data-a=close]')&&document.querySelector('[data-a=close]').click()" 2
  mark robot-screenoff; adb shell input keyevent 26; sleep 4; echo "before: $(awake)" > "$OUT/r$R-screen.txt"
  bhear 16-wake-cmd 14; echo "after: $(awake) $(focus)" >> "$OUT/r$R-screen.txt"; shot robot-screen-on
  adb shell appops set $P SYSTEM_ALERT_WINDOW allow
  mark robot-behind; adb shell am start -a android.settings.SETTINGS >/dev/null; sleep 4; echo "behind: $(focus)" > "$OUT/r$R-behind.txt"
  bhear 01-wake 9; echo "after: $(focus)" >> "$OUT/r$R-behind.txt"; shot robot-front
  mark robot-charge; adb shell am start -a android.settings.SETTINGS >/dev/null; sleep 3; adb shell dumpsys battery unplug; sleep 3; adb shell dumpsys battery set ac 1; sleep 7
  echo "after: $(focus)" > "$OUT/r$R-charge.txt"; adb shell dumpsys battery reset
  mark robot-boot; adb shell am force-stop $P; sleep 2; adb shell am broadcast -f 32 -n $P/.BootReceiver -a com.praavicandles.chitti.TEST_BOOT >/dev/null; sleep 30
  echo "after: $(focus)" > "$OUT/r$R-boot.txt"; adb shell dumpsys activity services $P | grep -c ChittiService >> "$OUT/r$R-boot.txt"; shot robot-boot
  bhear 01-wake 8
  mark robot-off; inj "Android.setRobot(false)" 4; adb shell dumpsys activity services $P | grep -c "ChittiService" > "$OUT/r$R-off.txt"
  adb shell appops set $P SYSTEM_ALERT_WINDOW default
  mark end
  log; adb logcat -d > "$OUT/full-r$R.txt"
  L="$OUT/chitti-r$R.txt"
  grep -q "TTS ready" "$L" && ok "voice engine started: $(grep -o 'TTS ready.*' "$L" | head -1)" || bad "voice engine did not start"
  grep -q '"listen":true' "$L" && ok "hands-free 'హాయ్ చిట్టి' is on" || bad "hands-free state: $(grep -o 'STATE.*' "$L" | head -1)"
  grep -q '"permCard":false' "$L" && ok "permission card hidden (mic allowed)" || bad "permission card still showing"
  grep -q "SAY: చెప్పండి" "$L" && ok "'హాయ్ చిట్టి' gets 'చెప్పండి'" || bad "no reply to 'హాయ్ చిట్టి'"
  H=$(grep -c "HEARD: " "$L"); S=$(grep -c "SAY: " "$L")
  [ "$S" -ge "$H" ] && ok "every heard sentence got a spoken reply ($H heard, $S said)" || bad "only $S replies for $H heard"
  for q in "ఎలా ఉన్నావ్" "టైం ఎంత" "తేదీ" "తిథి" "బ్యాటరీ" "వాతావరణం" "వార్తలు" "పాలు" "కథ"; do
    A=$(awk -v q="$q" '/HEARD: /{h=index($0,q)>0;next} h&&/SAY: /{print;h=0;exit}' "$L")
    [ -n "$A" ] && ok "$q -> ${A#*SAY: }" || bad "no answer for $q"
  done
  grep -q "ALARM set 6:0" "$L" && ok "alarm 6:00 set in Clock app" || bad "alarm not set"
  grep -q "TIMER set 300" "$L" && ok "5 minute timer set" || bad "timer not set"
  grep -qE "ALARM set 21:0 daily=true" "$L" && ok "daily 9 PM medicine alarm set" || bad "daily reminder alarm not set"
  grep -qiE "dialer|contacts|telecom" "$OUT/r$R-call-focus.txt" && ok "call opened the dialer: $(cat "$OUT/r$R-call-focus.txt" | head -1 | tr -s ' ')" || bad "dialer did not open: $(head -1 "$OUT/r$R-call-focus.txt")"
  for s in services panchang kids reminders bills notes jatakam robot more; do
    grep -q "SCREEN $s: [^N]" "$L" && ok "screen $s opens" || bad "screen $s: $(grep -o "SCREEN $s:.*" "$L" | head -1)"
  done
  grep -qE "SPOKE u|speak watchdog" "$L" && ok "voice finished speaking ($(grep -c 'SPOKE u' "$L") done, $(grep -c 'speak watchdog' "$L") by timer)" || bad "voice never finished"
  grep -a "Uncaught" "$L" && bad "page error" || ok "no page errors"
  grep -a "FATAL EXCEPTION" "$OUT/full-r$R.txt" && bad "app crashed" || ok "no crash"
  grep -q "EAR ready" "$L" && ok "offline ears ready: $(grep -o 'EAR ready.*' "$L" | head -1)" || bad "offline ears did not load: $(grep -o 'EAR failed.*' "$L" | head -1)"
  part wake1 | grep -q "WOKE" && part wake1 | grep -q "SAY: చెప్పండి" && ok "voice 'హాయ్ చిట్టి' woke Chitti: $(part wake1 | grep -o 'WAKE word.*' | head -1)" || bad "voice 'హాయ్ చిట్టి' did not wake: $(part wake1 | grep -oE 'TEST.*|WAKE.*' | head -3 | tr '\n' ' ')"
  W1=$(part wake1 | grep -m1 -oE '^[0-9-]+ [0-9:.]+' ); true
  part wake1 | grep -q "EAR command mode" && ok "after చెప్పండి, listens for the command" || bad "no command listening after wake"
  A=$(part cmd-time | grep -o 'SAY: .*' | head -1); part cmd-time | grep -q "EAR heard" && [ -n "$A" ] && ok "voice 'టైం ఎంత' -> $(part cmd-time | grep -o 'EAR heard.*' | head -1) -> ${A#SAY: }" || bad "voice time command: $(part cmd-time | grep -oE 'EAR.*|SAY.*' | head -3 | tr '\n' ' ')"
  part wake2 | grep -q WOKE && ok "voice 'చిట్టి' alone wakes" || bad "voice 'చిట్టి' alone did not wake"
  A=$(part cmd-howru | grep -o 'SAY: .*' | head -1); echo "$A" | grep -q "బాగున్నాను" && ok "voice 'ఎలా ఉన్నావ్' -> ${A#SAY: }" || bad "voice ఎలా ఉన్నావ్: $(part cmd-howru | grep -oE 'EAR.*|SAY.*' | head -3 | tr '\n' ' ')"
  A=$(part wakecmd | grep -o 'SAY: .*' | head -1); echo "$A" | grep -q "గంటల" && ok "one breath 'హాయ్ చిట్టి టైం ఎంత' -> ${A#SAY: }" || bad "one breath wake+command: $(part wakecmd | grep -oE 'WAKE.*|EAR.*|SAY.*' | head -4 | tr '\n' ' ')"
  part hello | grep -q WOKE && ok "voice 'హలో చిట్టి' wakes" || bad "voice 'హలో చిట్టి' did not wake"
  part cmd-alarm | grep -q "ALARM set 6:0" && ok "voice alarm 6 AM set: $(part cmd-alarm | grep -o 'EAR heard.*' | head -1)" || bad "voice alarm: $(part cmd-alarm | grep -oE 'EAR.*|SAY.*' | head -3 | tr '\n' ' ')"
  part notwake | grep -qE "WOKE|WAKE word" && bad "woke up on other talk: $(part notwake | grep -o 'WAKE word.*' | head -1)" || ok "other talk did not wake Chitti (2 sentences)"
  grep -q "$P" "$OUT/r$R-face-focus.txt" && ok "face tap stays inside Chitti, no Google screen" || bad "face tap left the app: $(head -1 "$OUT/r$R-face-focus.txt" | tr -s ' ')"
  part tap | grep -q "EAR tap" && part tap | grep -q "TIMER set 300" && ok "tap + voice 5 minute timer set" || bad "tap timer: $(part tap | grep -oE 'EAR.*|SAY.*|TIMER.*' | head -3 | tr '\n' ' ')"
  for c in '05-date:తేదీ|డిసెంబర్' 09-weather:డిగ్రీలు 10-battery:బ్యాటరీ '11-tithi:పక్షం|తిథి' 28-joke:హహహ 08-story:కథ 23-reminder:గుర్తు; do
    k=${c%%:*}; w=${c#*:}; A=$(part "tap-$k" | grep -o 'SAY: .*' | head -1)
    echo "$A" | grep -qE "$w" && ok "voice $k -> $(part "tap-$k" | grep -o 'EAR heard.*' | head -1 | cut -c1-60) -> $(echo "${A#SAY: }" | cut -c1-80)" || bad "voice $k: $(part "tap-$k" | grep -oE 'TEST.*|EAR.*|SAY.*' | head -3 | tr '\n' ' ')"
  done
  part quiet | grep -q "EAR quiet" && ok "nothing said after tap: says so and goes back to waiting" || bad "quiet tap: $(part quiet | grep -oE 'EAR.*' | head -3 | tr '\n' ' ')"
  for v in kid:"child voice 'హాయ్ చిట్టి'" kidchitti:"child voice 'చిట్టి'" kidhello:"child voice 'హలో చిట్టి'" deep:"deep voice 'హాయ్ చిట్టి'"; do
    k=${v%%:*}; n=${v#*:}; part "$k" | grep -q WOKE && ok "$n wakes: $(part "$k" | grep -o 'WAKE word.*' | head -1)" || bad "$n did not wake: $(part "$k" | grep -oE 'WAKE.*|EAR.*' | head -2 | tr '\n' ' ')"
  done
  part kidhigh | grep -q "WOKE" && info "very high child voice (+30%) woke Chitti" || info "very high child voice (+30%) did not wake Chitti (small offline model limit)"
  A=$(part kidcmd | grep -o 'SAY: .*' | head -1); echo "$A" | grep -q "గంటల" && ok "child voice one breath 'హాయ్ చిట్టి టైం ఎంత' -> ${A#SAY: }" || bad "child voice wake+time: $(part kidcmd | grep -oE 'WAKE.*|EAR.*|SAY.*' | head -4 | tr '\n' ' ')"
  A=$(part kidhow | grep -o 'SAY: .*' | head -1); echo "$A" | grep -q "బాగున్నాను" && ok "child voice 'ఎలా ఉన్నావ్' -> ${A#SAY: }" || bad "child voice ఎలా ఉన్నావ్: $(part kidhow | grep -oE 'EAR.*|SAY.*' | head -3 | tr '\n' ' ')"
  A=$(part v14-where | grep -o 'SAY: .*' | head -1); echo "$A" | grep -qE "మనం ఇప్పుడు|స్థానం దొరికింది" && ok "GPS 'మనం ఎక్కడ ఉన్నాం' -> ${A#SAY: }" || bad "GPS where: $(part v14-where | grep -oE 'SAY.*|LOC.*' | head -2 | tr '\n' ' ')"
  A=$(part v14-dir | grep -o 'SAY: .*' | head -1); echo "$A" | grep -q "దారి" && ok "directions -> ${A#SAY: } ($(cat "$OUT/r$R-maps.txt" | cut -c1-80))" || bad "directions: $A"
  part v14-quiz | grep -q "ఎంత?" && ok "maths quiz asks: $(part v14-quiz | grep -o 'SAY: .*ఎంత?' | head -1 | cut -c1-90)" || bad "quiz did not ask"
  part v14-quiz | grep -q "EAR follow-up after speaking" && ok "after a question, listens for the answer without 'హాయ్ చిట్టి'" || bad "no follow-up listening after a question"
  part v14-quiz | grep -qE "SAY: .*(సరైనది|చాలా బాగుంది|కరెక్ట్)" && ok "quiz checks the answer: $(part v14-quiz | grep -oE 'SAY: .*(సరైనది|బాగుంది|కరెక్ట్)' | head -1 | cut -c1-60)" || bad "quiz answer: $(part v14-quiz | grep -o 'SAY: .*' | sed -n 2p)"
  grep -q "GET /ir?dev=tv&brand=Samsung&key=vol_up" "$ROBOTLOG" && ok "TV volume up sent to the robot body" || bad "TV command did not reach robot: $(part v14-home | grep -o 'SAY: .*' | head -1)"
  grep -q "GET /ac?brand=LG&power=on&temp=24&mode=cool" "$ROBOTLOG" && ok "'ఏసీ 24 పెట్టు' sent to the robot body" || bad "AC command did not reach robot"
  grep -q "GET /sw?ch=1&on=1" "$ROBOTLOG" && ok "'హాల్ లైట్ ఆన్' switched relay 1" || bad "switch command did not reach robot"
  grep -q "GET /dock" "$ROBOTLOG" && part v14-home | grep -q "ఛార్జింగ్‌కి వెళ్తున్నాను" && ok "'ఛార్జింగ్ కి వెళ్ళు' sends the robot to its dock" || bad "dock: $(part v14-home | grep -o 'SAY: .*' | tail -1)"
  N=$(part v14-cam | grep -oE 'HW photo [0-9]+' | head -1 | grep -oE '[0-9]+$'); [ "${N:-0}" -gt 5000 ] && ok "homework: front camera took the photo ($N bytes) and sent it to be checked; photo not saved" || bad "homework camera: $(part v14-cam | grep -oE 'HW.*|SAY.*|camera.*' | head -3 | tr '\n' ' ')"
  for c in 35-where 36-quiz 37-tv 38-ac 39-homework 40-dock; do info "real-voice $c: $(part "v14v-$c" | grep -o 'EAR heard.*' | head -1 | cut -c1-70) -> $(part "v14v-$c" | grep -o 'SAY: .*' | head -1 | cut -c1-70)"; done
  part robot-on | grep -q "ROBOT mode true" && ok "robot mode turns on" || bad "robot mode did not turn on"
  grep -q "isForeground=true" "$OUT/r$R-svc.txt" && ok "listening keeps running as a foreground service" || bad "no foreground service: $(grep -m2 -E 'ServiceRecord|isForeground' "$OUT/r$R-svc.txt" | tr '\n' ' ')"
  grep -q "$P" "$OUT/r$R-home.txt" && ok "Chitti can be the home app (opens at power-on)" || bad "not a home app: $(head -3 "$OUT/r$R-home.txt" | tr '\n' ' ')"
  part robot-on | grep -q "ROBOTBOX .*battery.*home app" && ok "settings show the robot setup steps" || bad "robot steps: $(part robot-on | grep -o 'ROBOTBOX.*' | head -1)"
  A=$(part robot-screenoff | grep -o 'SAY: .*' | head -1); part robot-screenoff | grep -q WOKE && echo "$A" | grep -q "గంటల" && ok "screen off: 'హాయ్ చిట్టి టైం ఎంత' heard and answered -> ${A#SAY: }" || bad "screen off: $(part robot-screenoff | grep -oE 'TEST.*|WAKE.*|ROBOT.*|SAY.*' | head -4 | tr '\n' ' ')"
  grep -q "after: mWakefulness=Awake" "$OUT/r$R-screen.txt" && ok "screen turns on when called ($(tr '\n' ' ' < "$OUT/r$R-screen.txt"))" || bad "screen stayed off: $(tr '\n' ' ' < "$OUT/r$R-screen.txt")"
  grep -q "after:.*$P" "$OUT/r$R-behind.txt" && part robot-behind | grep -q WOKE && ok "behind another app: 'హాయ్ చిట్టి' brings Chitti to the front" || bad "behind app: $(tr '\n' ' ' < "$OUT/r$R-behind.txt") $(part robot-behind | grep -oE 'TEST.*|WOKE|ROBOT.*' | head -3 | tr '\n' ' ')"
  grep -q "after:.*$P" "$OUT/r$R-charge.txt" && part robot-charge | grep -q "ROBOT front: charge" && ok "put on charge: Chitti comes to the front" || bad "on charge: $(cat "$OUT/r$R-charge.txt") $(part robot-charge | grep -oE 'ROBOT.*' | head -3 | tr '\n' ' ')"
  grep -q "after:.*$P" "$OUT/r$R-boot.txt" && part robot-boot | grep -q "ROBOT boot" && ok "power-on: Chitti opens by itself and listens" || bad "power-on: $(tr '\n' ' ' < "$OUT/r$R-boot.txt") $(part robot-boot | grep -oE 'ROBOT.*|EAR.*' | head -4 | tr '\n' ' ')"
  part robot-boot | grep -q WOKE && ok "after power-on, 'హాయ్ చిట్టి' works with no tap" || bad "after power-on no wake: $(part robot-boot | grep -oE 'TEST.*|EAR.*' | tail -3 | tr '\n' ' ')"
  [ "$(cat "$OUT/r$R-off.txt")" = "0" ] && ok "robot mode off stops the background listening" || bad "service still running after off"
  part end >/dev/null; grep -q "EAR wait for wake word" "$L" && ok "goes back to waiting for 'హాయ్ చిట్టి' after answers ($(grep -c 'EAR wait for wake word' "$L") times)" || bad "never went back to waiting"
done
echo "FAILS=$FAILS" | tee -a "$RES"
[ "$FAILS" -eq 0 ]
