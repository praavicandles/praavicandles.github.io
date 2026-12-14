import re,sys
src=open('/home/user/chitti/index.html').read()
nat=open('/home/user/chitti/native.js').read()
nat=nat.replace("if(t==='news'){REPLYRUN='news';return''}\n",'')
def rep(old,new,count=1):
    global src
    if src.count(old)<1: sys.exit('MISSING: '+old[:80])
    src=src.replace(old,new,count)
rep("const KEY='chitti.v1';","const KEY='chitti.v1';\nconst NAT=!!window.Android;")
rep("birth:{name:'',date:'',time:'',place:'vij'}};","birth:{name:'',date:'',time:'',place:'vij'},gkey:'',listen:true,first:true};")
rep("function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){toast('Could not save on this phone')}}",
"function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){toast('Could not save on this phone')}if(NAT)try{Android.syncRem(JSON.stringify(S.rem.filter(r=>!r.clock).map(r=>Object.assign({},r,{msg:remMsg(r)}))))}catch(e){}}")
rep("function speak(t,after){t=String(t||'').slice(0,1800);if(!t){after&&after();return}",
"function speak(t,after){t=String(t||'').slice(0,1800);if(!t){after&&after();return}\nif(NAT){natSpeak(t,after);return}")
rep("function stopTalk(){","function stopTalk(){if(NAT){NSPK=null;try{Android.stopSpeak()}catch(e){}}")
rep("const wake=/(హాయ్\\s*|హై\\s*|hi\\s*|hey\\s*)?(చిట్టి|చిట్టీ|చిట్టి\\b|chitti)/i;",
"const wake=/(హాయ్\\s*|హై\\s*|హేయ్\\s*|హే\\s*|hi\\s*|hey\\s*|hai\\s*)?(చిట్టి|చిట్టీ|చిట్టి|సిట్టి|చిట్టి|chitti|chitty|chiti|city)/i;")
rep("function onFinal(text){text=String(text||'').trim();if(!text||SPEAK)return;",
"function onFinal(text){text=String(text||'').trim();if(NAT){if(!text)return;if(SPEAK)stopTalk();natHeard(text);return}\nif(!text||SPEAK)return;")
rep("function setHint(){","function setHint(){if(NAT){$('#micHint').textContent=S.listen?'“హాయ్ చిట్టి” అని పిలవండి. మొహం మీద నొక్కినా వింటాను.':'చిట్టి మొహం మీద నొక్కి మాట్లాడండి.';$('#q').placeholder='Or type here…';return}")
rep("function micClick(){","function micClick(){if(NAT){natMic();return}")
rep("#heard:empty{display:none}","#heard:empty{display:none}\n#micState{margin:6px 0 0;font-size:15px;font-weight:600}#micState.on{color:#1f8a4c}#micState.off{color:#7a7a7a}#micState.err{color:#c0392b;font-weight:500}\n#heard{font-size:17px;color:inherit}")
rep("caps(0);setTimeout(setHint,4000);","if(!NAT){caps(0);setTimeout(setHint,4000)}else setHint();")
rep("async function ask(input,opts){const r=await SAMP(input,","async function ask(input,opts){const r=await (NAT?gemini:SAMP)(input,")
# handle
rep("""async function handle(text,extra){text=String(text||'').trim();if(!text||BUSY)return;$('#heard').textContent='మీరు: '+text;
const lo=extra?null:local(text);if(lo){reply(lo,text);return}
if(!SAMP){""","""async function handle(text,extra){text=String(text||'').trim();if(!text||BUSY)return;$('#heard').textContent='మీరు: '+text;
if(NAT&&!extra){let it=null;try{it=intent(text,{now:new Date(),name:S.name,hasKey:!!S.gkey,sw:((S.home||{}).sw||[]).map(x=>x.name),lesson:!!(LESSON&&Date.now()-LESSON.t<300000)})}catch(e){console.log('intent',e)}
if(it){if(it.run){BUSY=true;face('think');$('#said').textContent='చూస్తున్నాను…';try{reply(await runTask(it),text)}catch(e){reply({say:'ఇంటర్నెట్ అందలేదు. కొంచెం తర్వాత అడగండి.'},text)}finally{BUSY=false}return}
if(it.pend)PEND=it.pend;if(it.confirm)CONFIRM=it.confirm;reply(it,text);return}}
const lo=extra?null:local(text);if(lo){reply(lo,text);return}
if(NAT&&!S.gkey&&Date.now()-LASTV<4000&&text.trim().split(/\s+/).length<=2){reply({say:'సరిగ్గా వినపడలేదు. మళ్ళీ చెప్పండి.',follow:true},text);return}
if(NAT&&!S.gkey){const first=!KEYTOLD;KEYTOLD=true;reply({say:(first?'ఈ ప్రశ్నకి నాకు ఇంటర్నెట్ మెదడు కావాలి. Settings లో Gemini key ఒక్కసారి పెడితే జాతకం, ఉత్తరాలు, ఏ ప్రశ్నకైనా జవాబు చెబుతాను. ':'')+'ఇప్పటికి Google లో చూపిస్తున్నాను.',actions:[{type:'search',q:text}],nofollow:true},text);return}
if(!SAMP&&!NAT){""")
rep("catch(e){reply({say:e&&e.code==='rate_limited'?",
"catch(e){if(NAT){const c=e&&e.code;reply({say:c==='bad_key'?'Settings లో పెట్టిన Gemini key పనిచేయడం లేదు. కొత్త key పెట్టండి.':c==='quota'?'ఈరోజు ఉచిత ప్రశ్నలు అయిపోయాయి. కొంచెం తర్వాత అడగండి.':c==='net'?'ఇంటర్నెట్ లేదు. నెట్ ఆన్ చేసి మళ్ళీ అడగండి.':c==='region'?'ఈ key ఇక్కడ పనిచేయడం లేదు.':'క్షమించండి, ఇప్పుడు జవాబు రాలేదు. మళ్ళీ అడగండి.',actions:c==='net'?[]:[{type:'search',q:text}],nofollow:true},text);return}reply({say:e&&e.code==='rate_limited'?")
# reply
rep("""function reply(r,asked){r=r||{};const say=String(r.say||'').trim()||'సరే.';chat.push""",
"""function reply(r,asked){r=r||{};INREPLY=true;LAUNCH=[];RSAY=null;let say=String(r.say||'').trim();chat.push""")
rep("""for(const a of (Array.isArray(r.actions)?r.actions:[]).slice(0,4))h+=act(a)||'';
box.innerHTML=h;closeSheet();if(r.mood)face(r.mood);speak(say,()=>{if(S.always&&!LIST)toast('Tap the mic once to keep listening')})}""",
"""for(const a of (Array.isArray(r.actions)?r.actions:[]).slice(0,4)){try{h+=act(a)||''}catch(e){console.log('act',e)}}
INREPLY=false;const L=LAUNCH;LAUNCH=[];say=RSAY||say||'సరే.';RSAY=null;$('#said').textContent=say;if(chat.length)chat[chat.length-1][1]=say;
box.innerHTML=h;closeSheet();if(r.mood)face(r.mood);speak(say,()=>{if(NAT){if(L.length){L.forEach(f=>{try{f()}catch(e){}})}else if(!r.nofollow&&!/^(సరే\\.?)$/.test(say)){FOLLOW=Date.now()+8000}if(PEND||CONFIRM||CHOICE||r.follow||/[?？]\s*$/.test(say)){FOLLOW=Date.now()+12000;try{Android.earFollow&&Android.earFollow()}catch(e){}}return}if(S.always&&!LIST)toast('Tap the mic once to keep listening')})}""")
rep("function act(a){if(!a||!a.type)return'';const t=a.type;","function act(a){if(!a||!a.type)return'';const t=a.type;if(NAT){const x=natAct(a);if(x!==undefined)return x}")
# reminders: do not double fire in app
rep("r.last=key;ch=true;fire(r)}","r.last=key;ch=true;if(!NAT)fire(r)}")
rep("imgAsk(instr,blobs,said){if(!SAMP){toast('Needs Claude: open this app inside Claude');return}let lim={};try{lim=await SAMP.limits()}",
"imgAsk(instr,blobs,said){const B=NAT?(S.gkey?gemini:null):SAMP;if(!B){if(NAT)speak('ఫోటో చదవాలంటే Settings లో Gemini key పెట్టాలి.');else toast('Needs Claude: open this app inside Claude');return}let lim={};try{lim=await B.limits()}")
rep("copy:b=>{navigator","copy:b=>{if(NAT){Android.copy(b.dataset.t);toast('Copied');return}navigator")
rep("keepOn:async()=>{","keepOn:async()=>{if(NAT){Android.keepOn(true);toast('Screen will stay on while Chitti is open');return}")
rep("robot:()=>{document.body.classList.add('robot');","robot:()=>{document.body.classList.add('robot');if(NAT){Android.fullscreen(true);return}")
rep("robotOff:(b,e)=>{e.stopPropagation();document.body.classList.remove('robot');","robotOff:(b,e)=>{e.stopPropagation();document.body.classList.remove('robot');if(NAT){Android.fullscreen(false);return}")
rep("S.mic=val('sM');S.always=$('#sA').checked;save();","if(NAT){homeSave();S.gkey=val('sK').trim();S.listen=$('#sL').checked;Android.listenLoop(!!S.listen)}else{S.mic=val('sM');S.always=$('#sA').checked}save();")
# settings screen: native version of mic section
rep("<label>Microphone</label><select class=\"f\" id=\"sM\">","${NAT?natSet():''}<div style=\"display:${NAT?'none':'block'}\"><label>Microphone</label><select class=\"f\" id=\"sM\">")
rep("after one tap on the mic</label>","after one tap on the mic</label></div>")
rep("<p class=\"note\">Telugu voice on this phone: ${teV()","<p class=\"note\" style=\"display:${NAT?'none':'block'}\">Telugu voice on this phone: ${teV()")
rep("<button class=\"btn\" data-a=\"clearAll\">Delete all Chitti data</button></div>`]","<button class=\"btn\" data-a=\"clearAll\">Delete all Chitti data</button></div>${NAT?'<p class=\"note\">Hi Chitti app '+esc(Android.version())+'</p>':''}`]")
rep("if(S.name&&new Date().getHours()<12)$('#said').textContent=`శుభోదయం ${S.name} గారు! మైక్ నొక్కి మాట్లాడండి.`;",
"if(S.name&&new Date().getHours()<12)$('#said').textContent=`శుభోదయం ${S.name} గారు! ${NAT?'“హాయ్ చిట్టి” అని పిలవండి.':'మైక్ నొక్కి మాట్లాడండి.'}`;\nif(NAT){S.rem=S.rem.filter(r=>r.repeat!=='once'||nextAt(r)>new Date(Date.now()-120000));setTimeout(natStart,300)}")
extra="""
function natSet(){return `<label>Gemini key (free, optional): for jatakam, letters and any question</label><input class="f" id="sK" type="password" autocomplete="off" value="${esc(S.gkey)}" placeholder="Paste key here"><p class="note">Get it free at aistudio.google.com › Get API key. Saved only on this phone.</p><label class="sw"><input type="checkbox" id="sL" ${S.listen?'checked':''}> Always listen for “హాయ్ చిట్టి” while the app is open</label><p class="note">Telugu voice: ${TTSST==='ok'?'<span class="stat">ready</span>':TTSST==='missing'?'<span class="bad">not downloaded</span> <button class="btn" data-a="ttsGet">Download</button>':'checking…'} · Mic: ${PERMS.mic?'<span class="stat">allowed</span>':'<span class="bad">not allowed</span> <button class="btn" data-a="perm">Allow</button>'} </p><div class="row"><button class="btn" data-a="appSet">Phone settings for Chitti</button><button class="btn" data-a="alarms">See alarms</button></div><div id="robotBox">${robotSet()}</div><div id="homeBox">${homeSet()}</div>`}
function robotInfo(){try{return JSON.parse(Android.robotInfo())}catch(e){return{}}}
function robotSet(){const r=robotInfo();const ok=(b,t,a,y)=>`<div class="li"><div>${b?'✅':'⬜'} ${t}</div>${b?`<small class="stat">${y||'done'}</small>`:`<button class="btn" data-a="rStep" data-s="${a}">Open</button>`}</div>`;
return `<h4>Robot phone</h4><label class="sw"><input type="checkbox" id="sRobot" ${r.robot?'checked':''}> This phone is the robot's face</label><p class="note">Chitti opens by itself when the phone turns on or goes on charge, stays on the screen, and keeps listening for “హాయ్ చిట్టి” even with the screen off. Use this only on the phone inside the robot.</p>${r.robot?`<p class="note">One-time setup on ${esc(r.phone||'this phone')}:</p>${ok(PERMS.mic,'Allow the microphone','mic')}${ok(r.battery,'No battery limits for Chitti','battery')}${ok(r.overlay,'Allow Chitti to come to the front ('+(r.xiaomi?'“Display pop-up windows while running in the background”':'“Display over other apps”')+')','overlay','allowed')}${ok(r.home,'Make Chitti the home app (opens at power-on)','home')}${r.xiaomi?ok(false,'Turn on Autostart for Chitti (Redmi)','autostart'):''}${ok(!r.lock,'Remove the screen lock (so Chitti can show)','lock','no lock')}`:''}`}
window.chittiState=()=>S;
document.addEventListener('change',e=>{if(e.target.id!=='sRobot')return;const on=e.target.checked;Android.setRobot(on);if(on){S.listen=true;save()}toast(on?'Robot mode on':'Robot mode off');setTimeout(robotRefresh,400)});
function homeSet(){const H=S.home||{};const sw=H.sw||[];const L=(k,t)=>`<button class="btn" data-a="hLearn" data-k="${k}">${t}</button>`;
return `<h4>Home remote: TV, AC, lights, fan</h4><p class="note">Works with the robot body (ESP32 with IR light) and Wi-Fi switches, on the same Wi-Fi as this phone. Say “టీవీ ఆన్”, “ఏసీ 24 పెట్టు”, “హాల్ లైట్ ఆఫ్”.</p><label>Robot address on Wi-Fi</label><input class="f" id="hRobot" value="${esc(H.robot||'')}" placeholder="192.168.1.50" inputmode="url"><div class="row"><div style="flex:1"><label>TV brand</label><input class="f" id="hTv" value="${esc(H.tv||'')}" placeholder="Samsung"></div><div style="flex:1"><label>AC brand</label><input class="f" id="hAc" value="${esc(H.ac||'')}" placeholder="LG"></div></div><div class="row"><button class="btn" data-a="hTest">Test robot</button></div><p class="note">If the TV brand code does not work, teach the robot your remote: tap a button below, then point the TV remote at the robot and press the same button.</p><div class="row">${L('power','TV power')}${L('vol_up','Vol +')}${L('vol_down','Vol −')}${L('ch_up','Ch +')}${L('ch_down','Ch −')}${L('mute','Mute')}</div><label>Switches</label>${sw.map((x,i)=>`<div class="li"><div>${esc(x.name)} <small>${esc(x.type==='robot'?'robot relay '+x.ch:x.ip+(x.ch?' #'+x.ch:''))}</small></div><div><button class="btn" data-a="hSwTest" data-i="${i}">Test</button> <button class="btn" data-a="hSwDel" data-i="${i}">×</button></div></div>`).join('')||'<p class="note">No switches yet.</p>'}<div class="row"><input class="f" id="hSwName" placeholder="Name, e.g. హాల్ లైట్" style="flex:2"><input class="f" id="hSwIp" placeholder="Switch IP, or robot relay no." style="flex:2"><button class="btn" data-a="hSwAdd">Add</button></div><p class="note">Wi-Fi switch with Tasmota: type its IP (e.g. 192.168.1.60). A relay on the robot: type its number (1 to 8).</p>`}
function homeSave(){const g=id=>{const e=document.getElementById(id);return e?e.value.trim():null};const H=S.home||{};const r=g('hRobot');if(r===null)return;H.robot=r;H.tv=g('hTv')||'';H.ac=g('hAc')||'';H.sw=H.sw||[];S.home=H;save()}
function homeRefresh(){const b=$('#homeBox');if(b)b.innerHTML=homeSet()}
Object.assign(A,{hTest:async()=>{homeSave();const ip=homeIp();if(!ip){toast('Type the robot address first');return}toast('Checking…');const x=await lan(`http://${ip}/status`);toast(x.ok?'Robot found ✓':x.err==='notlocal'?'That is not a home Wi-Fi address':'Robot not reachable on this Wi-Fi')},
hLearn:async b=>{homeSave();const ip=homeIp();if(!ip){toast('Type the robot address first');return}speak('ఇప్పుడు టీవీ రిమోట్ రోబో వైపు చూపించి అదే బటన్ నొక్కండి.');const x=await lan(`http://${ip}/ir/learn?dev=tv&key=${b.dataset.k}`,20000);toast(x.ok?'Learned ✓':'Robot did not get it')},
hSwAdd:()=>{homeSave();const nm=val('hSwName').trim(),ip=val('hSwIp').trim().replace(/^https?:\/\//i,'').replace(/\/+$/,'');if(!nm||!ip){toast('Type a name and an address');return}const H=S.home;H.sw=H.sw||[];H.sw.push(/^\d{1,2}$/.test(ip)?{name:nm,type:'robot',ch:+ip}:{name:nm,type:'tasmota',ip});save();homeRefresh();toast('Added '+nm)},
hSwDel:b=>{const H=S.home||{};(H.sw||[]).splice(+b.dataset.i,1);S.home=H;save();homeRefresh()},
hSwTest:async b=>{homeSave();const s=((S.home||{}).sw||[])[+b.dataset.i];if(!s)return;toast('Switching on…');const r=await homeRun({dev:'sw',name:s.name,on:true});toast(r.say)}});
function robotRefresh(){const b=$('#robotBox');if(b)b.innerHTML=robotSet()}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)setTimeout(robotRefresh,500)});
Object.assign(A,{rStep:b=>{const w=b.dataset.s;if(w==='mic')Android.askPerms();else Android.robotStep(w)},perm:()=>Android.askPerms(),appSet:()=>Android.appSettings(),ttsGet:()=>Android.installTts(),alarms:()=>Android.showAlarms(),
choose:b=>{const c=CHOICE;CHOICE=null;if(!c)return;const x=c.list[+b.dataset.i];INREPLY=true;LAUNCH=[];RSAY=null;c.go(x);INREPLY=false;const L=LAUNCH;LAUNCH=[];speak(RSAY||'సరే.',()=>L.forEach(f=>f()))}});
"""
# Older Android WebViews (before Chrome 123) do not understand light-dark() or inset: write them out plainly.
def _compat(src):
    src=src.replace("background:light-dark(#f6efe6,#18130f)","background:var(--pre)")
    root=re.search(r":root\{color-scheme:light dark;([^}]*)\}",src)
    light=[];dark=[]
    for name,val in re.findall(r"(--[\w-]+):([^;]+)",root.group(1)):
        m=re.match(r"light-dark\(([^,]+),([^)]+)\)",val)
        if m: light.append(f"{name}:{m.group(1)}");dark.append(f"{name}:{m.group(2)}")
        else: light.append(f"{name}:{val}")
    light.append("--pre:#f6efe6");dark.append("--pre:#18130f")
    D=";".join(dark)
    new=(":root{color-scheme:light dark;"+";".join(light)+"}"
         "@media (prefers-color-scheme:dark){:root:not([data-theme=light]){"+D+"}}"
         ":root[data-theme=dark]{"+D+"}")
    src=src[:root.start()]+new+src[root.end():]
    src=src.replace("inset:0","top:0;right:0;bottom:0;left:0").replace("inset:10px","top:10px;right:10px;bottom:10px;left:10px")
    assert "light-dark(" not in src and "inset:" not in src
    return src
src=_compat(src)
# insert native layer right before the closing brace of the script block
idx=src.rfind('}\n</script>')
if idx<0: sys.exit('no script end')
src=src[:idx]+nat.replace('//#PURE-START','').replace('//#PURE-END','')+extra+src[idx:]
open(sys.argv[1],'w').write(src)
print('ok',len(src))
