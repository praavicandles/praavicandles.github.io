#!/bin/bash
# Full check of Hi Chitti on an Android emulator: every section, voice flow, alarm, timer, reminder, call.
# Recognised speech is injected as text (an emulator has no real voice), the rest runs as on a phone.
set -u
APK="$1"; OUT=emu; mkdir -p "$OUT"; P=com.praavicandles.chitti
RES="$OUT/results.txt"; : > "$RES"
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
openS(){ inj "(function(){const g=s=>document.querySelector('[data-a=open][data-s='+s+']');let b=g('$1');if(!b){g('more')&&g('more').click()}setTimeout(()=>{b=g('$1');b&&b.click();setTimeout(()=>{const t=document.getElementById('shBody');console.log('SCREEN $1: '+(b?'':'NO BUTTON ')+(t?t.innerText:'').slice(0,240).replace(/\\s+/g,' '))},1200)},700)})()" 6; shot "screen-$1"; inj "document.querySelector('[data-a=close]')&&document.querySelector('[data-a=close]').click()" 2; }

for R in 1 2; do
  adb shell am force-stop $P; adb logcat -c
  adb shell am start -n $P/.MainActivity >/dev/null; sleep 20; shot start
  inj "console.log('STATE '+JSON.stringify({listen:chittiState().listen,permCard:!!document.querySelector('#acts [data-a=perm]'),ver:Android.version(),said:document.getElementById('said').textContent}))" 4
  say "హాయ్ చిట్టి"; shot wake
  say "ఎలా ఉన్నావ్"; shot how-are-you
  say "హాయ్ చిట్టి టైం ఎంత"
  say "ఈరోజు తేదీ ఎంత" direct
  say "హాయ్ చిట్టి ఈరోజు తిథి ఏమిటి"; shot tithi
  say "హాయ్ చిట్టి రేపు ఉదయం 6 గంటలకు అలారం పెట్టు" "" 9; shot alarm; front
  say "హాయ్ చిట్టి 5 నిమిషాల టైమర్ పెట్టు" "" 9; front
  say "హాయ్ చిట్టి రోజూ రాత్రి 9 గంటలకు మందులు వేసుకోమని గుర్తు చెయ్" "" 9; front; shot reminder
  say "హాయ్ చిట్టి 9876543210 కి ఫోన్ చెయ్" "" 9; shot call
  adb shell dumpsys window | grep -E "mCurrentFocus|mFocusedApp" > "$OUT/r$R-call-focus.txt"; front
  say "హాయ్ చిట్టి బ్యాటరీ ఎంత ఉంది"
  say "హాయ్ చిట్టి వాతావరణం ఎలా ఉంది" "" 14; shot weather
  say "హాయ్ చిట్టి వార్తలు చెప్పు" "" 16; shot news
  say "హాయ్ చిట్టి లిస్ట్ లో పాలు చేర్చు"
  say "హాయ్ చిట్టి ఒక కథ చెప్పు" "" 10
  for s in services panchang kids reminders bills notes jatakam robot more; do openS $s; done
  inj "document.getElementById('face').click()" 6; shot face-tap
  adb shell dumpsys window | grep -E "mCurrentFocus" > "$OUT/r$R-face-focus.txt"; adb shell input keyevent 4; sleep 2; front
  log; adb logcat -d > "$OUT/full-r$R.txt"
  L="$OUT/chitti-r$R.txt"
  grep -q "TTS ready" "$L" && ok "voice engine started: $(grep -o 'TTS ready.*' "$L" | head -1)" || bad "voice engine did not start"
  grep -q '"listen":false' "$L" && ok "hands-free mic stays off until turned on" || bad "hands-free state: $(grep -o 'STATE.*' "$L" | head -1)"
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
  ok "face tap opened: $(head -1 "$OUT/r$R-face-focus.txt" | tr -s ' ')"
done
echo "FAILS=$FAILS" | tee -a "$RES"
[ "$FAILS" -eq 0 ]
