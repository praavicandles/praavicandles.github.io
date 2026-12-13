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
rep("function setHint(){","function setHint(){if(NAT){$('#micHint').textContent=S.listen?'“హాయ్ చిట్టి” అని పిలిచి మాట్లాడండి. మొహం మీద తాకినా వింటాను.':'చిట్టి మొహం మీద నొక్కి మాట్లాడండి. Google మైక్ తెరుచుకుంటుంది.';$('#q').placeholder='Or type here…';return}")
rep("function micClick(){","function micClick(){if(NAT){natMic();return}")
rep("#heard:empty{display:none}","#heard:empty{display:none}\n#micState{margin:6px 0 0;font-size:15px;font-weight:600}#micState.on{color:#1f8a4c}#micState.off{color:#7a7a7a}#micState.err{color:#c0392b;font-weight:500}\n#heard{font-size:17px;color:inherit}")
rep("caps(0);setTimeout(setHint,4000);","if(!NAT){caps(0);setTimeout(setHint,4000)}else setHint();")
rep("async function ask(input,opts){const r=await SAMP(input,","async function ask(input,opts){const r=await (NAT?gemini:SAMP)(input,")
# handle
rep("""async function handle(text,extra){text=String(text||'').trim();if(!text||BUSY)return;$('#heard').textContent='మీరు: '+text;
const lo=extra?null:local(text);if(lo){reply(lo,text);return}
if(!SAMP){""","""async function handle(text,extra){text=String(text||'').trim();if(!text||BUSY)return;$('#heard').textContent='మీరు: '+text;
if(NAT&&!extra){let it=null;try{it=intent(text,{now:new Date(),name:S.name,hasKey:!!S.gkey})}catch(e){console.log('intent',e)}
if(it){if(it.run){BUSY=true;face('think');$('#said').textContent='చూస్తున్నాను…';try{reply(await runTask(it),text)}catch(e){reply({say:'ఇంటర్నెట్ అందలేదు. కొంచెం తర్వాత అడగండి.'},text)}finally{BUSY=false}return}
if(it.pend)PEND=it.pend;if(it.confirm)CONFIRM=it.confirm;reply(it,text);return}}
const lo=extra?null:local(text);if(lo){reply(lo,text);return}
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
box.innerHTML=h;closeSheet();if(r.mood)face(r.mood);speak(say,()=>{if(NAT){if(L.length){L.forEach(f=>{try{f()}catch(e){}})}else if(!r.nofollow&&!/^(సరే\\.?)$/.test(say)){FOLLOW=Date.now()+8000}if(PEND||CONFIRM||CHOICE)FOLLOW=Date.now()+12000;return}if(S.always&&!LIST)toast('Tap the mic once to keep listening')})}""")
rep("function act(a){if(!a||!a.type)return'';const t=a.type;","function act(a){if(!a||!a.type)return'';const t=a.type;if(NAT){const x=natAct(a);if(x!==undefined)return x}")
# reminders: do not double fire in app
rep("r.last=key;ch=true;fire(r)}","r.last=key;ch=true;if(!NAT)fire(r)}")
rep("imgAsk(instr,blobs,said){if(!SAMP){toast('Needs Claude: open this app inside Claude');return}let lim={};try{lim=await SAMP.limits()}",
"imgAsk(instr,blobs,said){const B=NAT?(S.gkey?gemini:null):SAMP;if(!B){if(NAT)speak('ఫోటో చదవాలంటే Settings లో Gemini key పెట్టాలి.');else toast('Needs Claude: open this app inside Claude');return}let lim={};try{lim=await B.limits()}")
rep("copy:b=>{navigator","copy:b=>{if(NAT){Android.copy(b.dataset.t);toast('Copied');return}navigator")
rep("keepOn:async()=>{","keepOn:async()=>{if(NAT){Android.keepOn(true);toast('Screen will stay on while Chitti is open');return}")
rep("robot:()=>{document.body.classList.add('robot');","robot:()=>{document.body.classList.add('robot');if(NAT){Android.fullscreen(true);return}")
rep("robotOff:(b,e)=>{e.stopPropagation();document.body.classList.remove('robot');","robotOff:(b,e)=>{e.stopPropagation();document.body.classList.remove('robot');if(NAT){Android.fullscreen(false);return}")
rep("S.mic=val('sM');S.always=$('#sA').checked;save();","if(NAT){S.gkey=val('sK').trim();S.listen=$('#sL').checked;Android.listenLoop(!!S.listen)}else{S.mic=val('sM');S.always=$('#sA').checked}save();")
# settings screen: native version of mic section
rep("<label>Microphone</label><select class=\"f\" id=\"sM\">","${NAT?natSet():''}<div style=\"display:${NAT?'none':'block'}\"><label>Microphone</label><select class=\"f\" id=\"sM\">")
rep("after one tap on the mic</label>","after one tap on the mic</label></div>")
rep("<p class=\"note\">Telugu voice on this phone: ${teV()","<p class=\"note\" style=\"display:${NAT?'none':'block'}\">Telugu voice on this phone: ${teV()")
rep("<button class=\"btn\" data-a=\"clearAll\">Delete all Chitti data</button></div>`]","<button class=\"btn\" data-a=\"clearAll\">Delete all Chitti data</button></div>${NAT?'<p class=\"note\">Hi Chitti app '+esc(Android.version())+'</p>':''}`]")
rep("if(S.name&&new Date().getHours()<12)$('#said').textContent=`శుభోదయం ${S.name} గారు! మైక్ నొక్కి మాట్లాడండి.`;",
"if(S.name&&new Date().getHours()<12)$('#said').textContent=`శుభోదయం ${S.name} గారు! ${NAT?'“హాయ్ చిట్టి” అని పిలవండి.':'మైక్ నొక్కి మాట్లాడండి.'}`;\nif(NAT){S.rem=S.rem.filter(r=>r.repeat!=='once'||nextAt(r)>new Date(Date.now()-120000));setTimeout(natStart,300)}")
extra="""
function natSet(){return `<label>Gemini key (free, optional): for jatakam, letters and any question</label><input class="f" id="sK" type="password" autocomplete="off" value="${esc(S.gkey)}" placeholder="Paste key here"><p class="note">Get it free at aistudio.google.com › Get API key. Saved only on this phone.</p><label class="sw"><input type="checkbox" id="sL" ${S.listen?'checked':''}> Always listen for “హాయ్ చిట్టి” while the app is open</label><p class="note">Telugu voice: ${TTSST==='ok'?'<span class="stat">ready</span>':TTSST==='missing'?'<span class="bad">not downloaded</span> <button class="btn" data-a="ttsGet">Download</button>':'checking…'} · Mic: ${PERMS.mic?'<span class="stat">allowed</span>':'<span class="bad">not allowed</span> <button class="btn" data-a="perm">Allow</button>'} </p><div class="row"><button class="btn" data-a="appSet">Phone settings for Chitti</button><button class="btn" data-a="alarms">See alarms</button></div>`}
window.chittiState=()=>S;
Object.assign(A,{perm:()=>Android.askPerms(),appSet:()=>Android.appSettings(),ttsGet:()=>Android.installTts(),alarms:()=>Android.showAlarms(),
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
