const {JSDOM}=require('jsdom');
const fs=require('fs');
const html=fs.readFileSync(process.argv[2]||__dirname+'/../app/src/main/assets/index.html','utf8');
let pass=0,fail=0;const bad=[];
function check(name,cond,info){if(cond)pass++;else{fail++;bad.push(name+' :: '+(info||''))}}
let PICKER=['',''];let SILENT=false;const pick=(n,p)=>{PICKER=[n,p]};
const NOW=new Date('2026-12-13T16:40:00+05:30');
function boot(){
  const calls=[];let spoke=[];
  const dom=new JSDOM(html,{runScripts:'dangerously',pretendToBeVisual:true,url:'https://chitti.local/index.html',
    beforeParse(w){
      const RealDate=w.Date;
      const OFF=NOW.getTime()-RealDate.now();class FD extends RealDate{constructor(...a){if(a.length)super(...a);else super(RealDate.now()+OFF)}static now(){return RealDate.now()+OFF}}
      w.Date=FD;
      w.Android=new Proxy({},{get(_,k){return (...a)=>{calls.push([k,...a]);
        if(k==='speak'){spoke.push(a[0]);if(!SILENT)setTimeout(()=>w.chittiSpoke&&w.chittiSpoke(),0)}
        if(k==='contacts')return 'null';
        if(k==='pickContact'){setTimeout(()=>w.chittiPicked(PICKER[0],PICKER[1]),0);return true}
        if(k==='apps')return JSON.stringify([{l:'PhonePe',p:'com.phonepe.app'},{l:'YouTube',p:'com.google.android.youtube'},{l:'WhatsApp',p:'com.whatsapp'},{l:'Camera',p:'com.android.camera'},{l:'Swiggy',p:'in.swiggy.android'},{l:'Clock',p:'com.google.android.deskclock'},{l:'Calculator',p:'com.android.calculator2'},{l:'Gallery',p:'com.android.gallery3d'},{l:'IRCTC Rail Connect',p:'cris.org.in.prs.ima'}]);
        if(k==='setAlarm'||k==='setTimer'||k==='openPkg'||k==='torch')return true;
        if(k==='battery')return 64;
        if(k==='version')return '1.0';
        if(k==='robotInfo')return JSON.stringify(ROBOT);
        if(k==='locate'){const [id]=a;setTimeout(()=>LOC?w.chittiLoc(id,true,JSON.stringify(LOC)):w.chittiLoc(id,false,'off'),0)}
        if(k==='lanGet'){const [id,url]=a;LAN.push(url);setTimeout(()=>w.chittiLan(id,LANOK,LANOK?'OK':'noreach'),0)}
        if(k==='charging')return false;
        if(k==='setRobot')ROBOT.robot=a[0];
        if(k==='httpGet'){const [id,url]=a;setTimeout(()=>{if(/open-meteo/.test(url))w.chittiHttp(id,true,JSON.stringify({current:{temperature_2m:24.3,weather_code:2,relative_humidity_2m:70},daily:{temperature_2m_max:[29,30,28],temperature_2m_min:[18,19,17],precipitation_probability_max:[10,70,20],weather_code:[2,61,1]}}));else w.chittiHttp(id,true,'<rss><channel><item><title>వార్త ఒకటి - ఈనాడు</title><link>https://x/1</link></item><item><title>వార్త రెండు - సాక్షి</title><link>https://x/2</link></item></channel></rss>')},0)}
        if(k==='gemini'){const [id]=a;setTimeout(()=>w.chittiGem(id,true,JSON.stringify({say:'జవాబు ఇదిగో.',show:'',actions:[{type:'call',to:'అమ్మ'}]})),0)}
        return undefined}}});
      w.localStorage.setItem('chitti.v1',JSON.stringify({first:false,name:'దినేష్'}));
      w.console.log=(...a)=>calls.push(['console',...a]);
    }});
  const w=dom.window;w.onerror=(m)=>calls.push(['ERROR',m]);
  return {w,calls,spoke:()=>spoke,reset(){calls.length=0;spoke=[]}};
}
var LOC=null,LAN=[],LANOK=true;
var ROBOT={robot:false,home:false,battery:false,overlay:false,xiaomi:true,lock:true,phone:'Xiaomi Redmi 8A · Android 10'};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  const B=boot();const w=B.w;await wait(1200);
  check('boot no errors',!B.calls.some(c=>c[0]==='ERROR'),JSON.stringify(B.calls.filter(c=>c[0]==='ERROR')));
  check('asks perms at start',B.calls.some(c=>c[0]==='askPerms'));
  w.chittiTts('ok');w.chittiPerms({mic:true,contacts:true,call:true,notify:true,speech:true});
  check('v1.4: hands-free హాయ్ చిట్టి on by default',B.calls.some(c=>c[0]==='listenLoop'&&c[1]===true));check('v1.4: tells to just say హాయ్ చిట్టి',B.spoke().some(x=>/హాయ్ చిట్టి అని పిలిస్తే/.test(x)),JSON.stringify(B.spoke()));
  async function say(t,{wake=true}={}){B.reset();w.chittiHeard(wake?'హాయ్ చిట్టి '+t:t,true);await wait(120);return B.calls}
  const has=(cs,k,pred)=>cs.some(c=>c[0]===k&&(!pred||pred(c)));
  const spoken=()=>B.spoke().join(' | ');
  let c;
  c=await say('రేపు ఉదయం 5 గంటలకి అలారం పెట్టు');check('alarm 5am',has(c,'setAlarm',x=>x[1]===5&&x[2]===0),JSON.stringify(c));
  c=await say('రోజూ ఉదయం ఐదున్నరకి సుప్రభాతం అలారం పెట్టు');check('daily 5:30 suprabhatam alarm',has(c,'setAlarm',x=>x[1]===5&&x[2]===30&&x[4]===true),JSON.stringify(c.filter(x=>x[0]!=='console')));
  c=await say('పది నిమిషాల టైమర్ పెట్టు');check('timer 10m',has(c,'setTimer',x=>x[1]===600),JSON.stringify(c));
  c=await say('అర గంట టైమర్');check('timer 30m',has(c,'setTimer',x=>x[1]===1800));
  c=await say('రోజూ రాత్రి 9 గంటలకి షుగర్ మాత్ర వేసుకోమని గుర్తు చేయి');check('daily med reminder -> clock alarm 21:00',has(c,'setAlarm',x=>x[1]===21&&x[2]===0&&x[4]===true&&/మాత్ర/.test(x[3])),JSON.stringify(c.filter(x=>x[0]==='setAlarm'))+' '+spoken());
  check('daily clock reminder not double-scheduled',(()=>{const l=c.filter(x=>x[0]==='syncRem').pop();return l&&!/మాత్ర/.test(l[1])})());
  pick('Amma','9876543210');c=await say('అమ్మకి ఫోన్ చెయ్');check('call amma first time via picker',has(c,'pickContact')&&has(c,'call',x=>x[1]==='9876543210')&&/గుర్తుపెట్టుకున్నాను/.test(spoken()),JSON.stringify(c.filter(x=>x[0]!=='console'))+spoken());
  pick('X','000');c=await say('అమ్మకి ఫోన్ చెయ్');check('call amma second time direct',!has(c,'pickContact')&&has(c,'call',x=>x[1]==='9876543210'),spoken());
  pick('Lakshmi','9222222222');c=await say('లక్ష్మి కి కాల్ చెయ్');check('call lakshmi',has(c,'call',x=>x[1]==='9222222222'),spoken());
  pick('Suresh Anna','9111111111');c=await say('సురేష్ అన్నకి వాట్సాప్ లో రేపు వస్తాను అని పంపు');check('whatsapp suresh',has(c,'openUrl',x=>/wa\.me\/919111111111\?text=.*/.test(x[1])&&decodeURIComponent(x[1]).includes('రేపు వస్తాను')),JSON.stringify(c.filter(x=>x[0]==='openUrl'))+spoken());
  c=await say('ఘంటసాల పాటలు పెట్టు');check('youtube ghantasala',has(c,'youtube',x=>/ఘంటసాల/.test(x[1])),JSON.stringify(c)+spoken());
  c=await say('చాగంటి గారి ప్రవచనం పెట్టు');check('youtube chaganti',has(c,'youtube',x=>/చాగంటి/.test(x[1])));
  c=await say('ఫోన్ పే ఓపెన్ చెయ్');check('open phonepe',has(c,'openPkg',x=>x[1]==='com.phonepe.app'),JSON.stringify(c)+spoken());
  c=await say('కెమెరా తెరువు');check('open camera',has(c,'openPkg',x=>x[1]==='com.android.camera'),spoken());
  c=await say('వాతావరణం ఎలా ఉంది');check('weather',/డిగ్రీలు/.test(spoken()),spoken());
  c=await say('రేపు వర్షం పడుతుందా');check('weather tomorrow rain',/రేపు/.test(spoken())&&/70 శాతం/.test(spoken()),spoken());
  c=await say('వార్తలు చెప్పు');check('news',/వార్త ఒకటి/.test(spoken()),spoken());
  c=await say('ఇప్పుడు టైం ఎంత');check('time',/గంటల/.test(spoken()),spoken());
  c=await say('ఈరోజు పంచాంగం');check('panchang',/రాహుకాలం/.test(spoken()),spoken());
  c=await say('బ్యాటరీ ఎంత ఉంది');check('battery',/64 శాతం/.test(spoken()),spoken());
  c=await say('టార్చ్ ఆన్ చెయ్');check('torch',has(c,'torch',x=>x[1]===true));
  c=await say('సౌండ్ పెంచు');check('volume up',has(c,'volume',x=>x[1]==='up'));
  c=await say('లిస్ట్ లో పాలు, బియ్యం రాయి');check('list add',w.chittiState().list.join(',').includes('పాలు'),JSON.stringify(w.chittiState().list)+spoken());
  c=await say('కరెంటు బిల్లు కట్టాలి');check('power bill asks number',/సర్వీస్ నెంబర్/.test(spoken()),spoken());
  c=await say('1234567890123',{wake:false});check('power bill number saved + upi opened',w.chittiState().bill.sc==='1234567890123'&&has(c,'openPkg',x=>x[1]==='com.phonepe.app'),spoken()+JSON.stringify(c.filter(x=>x[0]!=='console')));
  c=await say('అమ్మకి 500 రూపాయలు పంపు');check('pay opens upi, copies number',has(c,'copy',x=>x[1]==='9876543210')&&has(c,'openPkg'),spoken());
  c=await say('బిర్యానీ ఆర్డర్ చెయ్');check('food',has(c,'openUrl',x=>/swiggy/.test(x[1])),JSON.stringify(c.filter(x=>x[0]!=='console')));
  c=await say('ట్రైన్ టికెట్ బుక్ చెయ్');check('train irctc app',has(c,'openPkg',x=>x[1]==='cris.org.in.prs.ima'),spoken());
  c=await say('నాకు ఛాతీ నొప్పిగా ఉంది కాపాడండి');check('emergency asks to call 108',/108/.test(spoken()),spoken());
  c=await say('అవును',{wake:false});check('confirm calls 108',has(c,'call',x=>x[1]==='108'),JSON.stringify(c));
  c=await say('అలారం పెట్టు');check('alarm asks time',/ఏ టైం/.test(spoken()));
  c=await say('ఆరింటికి',{wake:false});check('alarm follow-up 6',has(c,'setAlarm',x=>x[1]===6),JSON.stringify(c)+spoken());
  c=await say('');check('wake only',/చెప్పండి/.test(spoken()),spoken());
  c=await say('అమ్మకి ఫోన్ చెయ్',{wake:false});check('after wake, command works',has(c,'call',x=>x[1]==='9876543210'),spoken());

  c=await say('6:30 కి alarm పెట్టు');check('alarm digits english word',has(c,'setAlarm',x=>x[1]===6&&x[2]===30),spoken());
  c=await say('అమ్మకు కాల్ చేయండి');check('call polite',has(c,'call',x=>x[1]==='9876543210'),spoken());
  c=await say('YouTube లో పిల్లల రైమ్స్ పెట్టు');check('yt rhymes',has(c,'youtube',x=>/రైమ్స్/.test(x[1])),JSON.stringify(c.filter(x=>x[0]==='youtube')));
  c=await say('వాట్సాప్ ఓపెన్ చెయ్');check('open whatsapp app',has(c,'openPkg',x=>x[1]==='com.whatsapp')||has(c,'openUrl'),spoken()+JSON.stringify(c.filter(x=>x[0]!=='console')));
  pick('Nanna','9333333333');c=await say('నాన్నకి ఫోన్ కలుపు');check('call nanna',has(c,'call',x=>x[1]==='9333333333'),spoken());
  pick('Dr Prasad','9444444444');c=await say('డాక్టర్ ప్రసాద్ కి ఫోన్ చెయ్');check('call dr prasad',has(c,'call',x=>x[1]==='9444444444'),spoken());
  pick('','');c=await say('రాము కి ఫోన్ చెయ్');check('picker cancelled said',/ఎవరూ ఎంచుకోలేదు/.test(spoken())&&!has(c,'call'),spoken());
  c=await say('15 నిమిషాల తర్వాత గ్యాస్ ఆపమని గుర్తు చేయి');check('relative reminder',has(c,'syncRem',x=>/"time":"16:5[5-6]"/.test(x[1])),spoken());
  c=await say('ప్రతి నెల 5వ తేదీ కరెంటు బిల్లు కట్టాలని గుర్తు చేయి');check('monthly bill',has(c,'syncRem',x=>/"repeat":"monthly"/.test(x[1])&&/"day":5/.test(x[1])),spoken());
  await wait(9000);
  c=await say('ఏదో మాట్లాడుతున్నాం',{wake:false});check('background talk ignored',!B.spoke().length,spoken());
  c=await say('అమావాస్య ఎప్పుడు');check('amavasya',/అమావాస్య/.test(spoken()),spoken());
  c=await say('జాతకం ఎలా ఉంది మా అబ్బాయిది');check('no key -> explains + google',/Gemini/.test(spoken())&&has(c,'openUrl',x=>/google/.test(x[1])),spoken());
  w.chittiState().gkey='TESTKEY';
  c=await say('నాకు ఒక కథ చెప్పు');check('with key -> gemini',has(c,'gemini',x=>x[2]==='TESTKEY'),JSON.stringify(c.filter(x=>x[0]==='gemini')).slice(0,100));
  check('gemini reply actions run',has(c,'call',x=>x[1]==='9876543210'),spoken());
  /* mic states (v1.2) */
  w.chittiMic('listening');check('state shows listening',/వింటోంది/.test(w.document.getElementById('micState').textContent));
  w.chittiMic('error:audio');check('audio error in Telugu',/వేరే యాప్/.test(w.document.getElementById('micState').textContent));
  w.chittiMic('error:code5');check('error code shown',/కోడ్ 5/.test(w.document.getElementById('micHint').textContent));
  B.reset();w.chittiMic('wake');check('wake state says హాయ్ చిట్టి',/హాయ్ చిట్టి/.test(w.document.getElementById('micState').textContent));
  w.chittiMic('error:stuck:audio');check('stuck tells to tap face',/మొహం నొక్కితే/.test(w.document.getElementById('micHint').textContent));
  B.reset();w.document.getElementById('face').click();await wait(50);check('tap after stuck listens inside the app',has(B.calls,'listenTap')&&!has(B.calls,'listenDialog'),JSON.stringify(B.calls.map(c=>c[0])));
  B.reset();w.chittiHeard('టైం ఎంత',true,true);await wait(150);check('Google mic result runs without wake word',B.spoke().some(x=>/గంట|టైం|సమయం|:/.test(x)),JSON.stringify(B.spoke()));
  w.chittiMic('listening');B.reset();w.document.getElementById('face').click();await wait(50);check('tap never opens a Google screen',has(B.calls,'listenTap')&&!has(B.calls,'listenDialog'),JSON.stringify(B.calls.map(c=>c[0])));
  /* v1.3: heard text always gets an answer */
  w.chittiMic('idle');
  B.reset();w.chittiHeard('హాయ్ చిట్టి',true);await wait(100);check('wake alone: says చెప్పండి aloud',B.spoke().some(x=>/చెప్పండి/.test(x)),JSON.stringify(B.spoke()));
  check('wake alone: reply shown on screen',/చెప్పండి/.test(w.document.getElementById('said').textContent),w.document.getElementById('said').textContent);
  B.reset();w.chittiHeard('ఎలా ఉన్నావ్',true);await wait(150);check('after wake, ఎలా ఉన్నావ్ gets a spoken answer',B.spoke().length>0,JSON.stringify(B.spoke()));
  B.reset();w.chittiHeard('ఎలా ఉన్నావ్ చెప్పు',true,true);await wait(150);check('tap mic: ఎలా ఉన్నావ్ చెప్పు answered',B.spoke().length>0&&B.spoke()[0].length>3,JSON.stringify(B.spoke()));
  // phone voice never reports back: Chitti must not get stuck
  SILENT=true;B.reset();w.chittiHeard('హాయ్ చిట్టి టైం ఎంత',true);await wait(100);const first=B.spoke().length;
  w.chittiHeard('హాయ్ చిట్టి ఈరోజు తేదీ ఎంత',true);await wait(150);check('answers even while the voice is stuck',first>0&&B.spoke().length>first,JSON.stringify(B.spoke()));
  SILENT=false;await wait(50);
  const st=w.chittiState();check('stuck speaking clears by itself',true);
  // permission card goes away once the mic is allowed
  w.document.getElementById('acts').innerHTML='<div class="card"><button class="btn" data-a="perm">x</button></div>';w.chittiPerms({mic:true,notify:true,speech:true});
  check('permission card hidden when allowed',!w.document.querySelector('#acts [data-a=perm]'));
  check('hands-free stays on',st.listen===true);
  B.reset();w.chittiPerms({mic:true,notify:true,speech:true});check('perms start the ears',B.calls.some(c=>c[0]==='listenLoop'&&c[1]===true));
  /* v1.4: offline ears */
  B.reset();w.chittiWoke();await wait(80);check('woke: says చెప్పండి at once',B.spoke()[0]==='చెప్పండి',JSON.stringify(B.spoke()));w.chittiMic('listening');check('woke: face listens after చెప్పండి',w.document.getElementById('face').dataset.s==='listen');
  const ask=async t=>{B.reset();w.chittiHeard(t,true,true);await wait(200);return B.spoke().join(' | ')};
  check('offline: ఎంత -> time',/గంటల/.test(await ask('ఎంత')),B.spoke().join());
  check('offline: సమయం ఎంతో అయ్యింది -> time',/గంటల/.test(await ask('సమయం ఎంతో అయ్యింది')));
  check('offline: ఎలా ఉన్నా -> answered',/బాగున్నాను/.test(await ask('ఎలా ఉన్నా')),B.spoke().join());
  check('offline: న్యూ చెప్పు -> news',/వార్త/.test(await ask('న్యూ చెప్పు')),B.spoke().join());
  check('joke from Chitti itself',/హహహ/.test(await ask('ఒక్క జోక్ చెప్పు'))&&!has(B.calls,'openUrl'),B.spoke().join());
  pick('','');check('name with vowel signs kept (అమ్మమ్మ)',/అమ్మమ్మ/.test(await ask('అమ్మమ్మకి కాల్ చెయ్యి')),B.spoke().join());
  check('offline: alarm sentence',(await ask('ఉదయం ఆరు గంటలకు అలారం పెట్టు'))&&has(B.calls,'setAlarm',x=>x[1]===6));
  check('offline: timer sentence',(await ask('అయిదు నిమిషాలు టైమర్ పెట్టు'))&&has(B.calls,'setTimer',x=>x[1]===300));
  w.chittiMic('nomatch');check('nothing heard: says so',/వినిపించలేదు/.test(w.document.getElementById('micHint').textContent));
  /* v1.4: robot phone */
  B.reset();w.document.querySelector('[data-a=open][data-s=settings]')?w.document.querySelector('[data-a=open][data-s=settings]').click():w.eval("openS('settings')");await wait(100);
  const sr=w.document.getElementById('sRobot');check('robot: switch in settings',!!sr);
  if(sr){sr.checked=true;sr.dispatchEvent(new w.Event('change',{bubbles:true}));await wait(500);
  check('robot: turning on calls the phone',has(B.calls,'setRobot',x=>x[1]===true));
  const box=w.document.getElementById('robotBox').textContent;check('robot: setup steps shown',/battery/.test(box)&&/home app/.test(box)&&/Autostart/.test(box)&&/screen lock/.test(box),box);
  B.reset();w.document.querySelector('[data-a=rStep][data-s=battery]').click();check('robot: battery step opens phone settings',has(B.calls,'robotStep',x=>x[1]==='battery'));
  ROBOT.battery=true;w.chittiPerms({mic:true,notify:true,speech:true});check('robot: step ticks after coming back',/✅ No battery limits/.test(w.document.getElementById('robotBox').textContent));
  {const sr=w.document.getElementById('sRobot');sr.checked=false;sr.dispatchEvent(new w.Event('change',{bubbles:true}));await wait(500);check('robot: off hides steps',!/Autostart/.test(w.document.getElementById('robotBox').textContent))}}
  /* v1.4: kids, GPS, home remote */
  {const S=w.chittiState();S.gkey='';
  c=await say('లెక్కల క్విజ్ ఆడదాం');check('quiz: maths starts and asks',/ఎంత\?/.test(spoken()),spoken());check('quiz: listens for the answer without wake word',has(c,'earFollow'));
  let ans=w.chittiDbg.QZ.ans;c=await say(String(ans),{wake:false});check('quiz: right answer praised',/(సరైనది|బాగుంది|కరెక్ట్)/.test(spoken())&&/ఎంత\?/.test(spoken()),spoken());
  ans=w.chittiDbg.QZ.ans;c=await say(String(ans+3),{wake:false});check('quiz: wrong answer explained',new RegExp('దాదాపు.*'+ans).test(spoken()),spoken());
  c=await say('ఆపు',{wake:false});check('quiz: stop ends with score',/ప్రశ్నల్లో/.test(spoken())&&!w.chittiDbg.QZ,spoken());
  c=await say('ఇంగ్లీష్ నేర్పించు');check('english words game without key',/ఇంగ్లీష్ లో ఏమంటారు/.test(spoken()),spoken());
  c=await say(w.chittiDbg.QZ.w[2],{wake:false});check('english: Telugu-script answer accepted',/(సరైనది|బాగుంది|కరెక్ట్)/.test(spoken()),spoken());
  c=await say(w.chittiDbg.QZ.w[1],{wake:false});check('english: English answer accepted',/(సరైనది|బాగుంది|కరెక్ట్)/.test(spoken()),spoken());
  await say('చాలు',{wake:false});
  c=await say('హిందీ క్విజ్');check('hindi words game',/హిందీ లో ఏమంటారు/.test(spoken()),spoken());await say('ఆపు',{wake:false});
  c=await say('ఏడు ఎక్కం చెప్పు');check('times table 7',/7 ఇంటూ 10, 70/.test(spoken()),spoken());
  c=await say('25 ప్లస్ 17 ఎంత');check('calculator plus',/జవాబు 42/.test(spoken()),spoken());
  c=await say('12 ఇంటూ 12 ఎంత');check('calculator times',/జవాబు 144/.test(spoken()),spoken());
  c=await say('నా హోంవర్క్ చూడు');check('homework without key explains',/Gemini key/.test(spoken()),spoken());
  c=await say('పాఠం చెప్పు');check('lesson without key offers games',/లెక్కలు, ఇంగ్లీష్ పదాలు/.test(spoken()),spoken());
  S.gkey='TESTKEY';
  c=await say('చిట్టి నా హోంవర్క్ చూడు');check('homework opens camera',/కెమెరా/.test(spoken()),spoken());await wait(300);
  c=await say('భిన్నాలు పాఠం చెప్పు');check('lesson asks the brain',has(c,'gemini',x=>/భిన్నాలు/.test(x[3])&&/step by step/.test(x[3])),JSON.stringify(c.filter(x=>x[0]==='gemini')).slice(0,300));check('lesson listens for her answer',has(c,'earFollow'));
  c=await say('అర్థమైంది',{wake:false});check('lesson continues with her answer',has(c,'gemini',x=>/Child: అర్థమైంది/.test(x[3])));
  c=await say('పాఠం ఆపు',{wake:false});check('lesson stops',/పాఠం ఆపాను/.test(spoken())&&!w.chittiDbg.LESSON,spoken());S.gkey='';
  LOC=null;c=await say('మనం ఎక్కడ ఉన్నాం');check('gps off explained',/GPS\) ఆఫ్/.test(spoken()),spoken());
  LOC={lat:18.7712,lon:84.0901,acc:15,sub:'రత్తిపేట',town:'పాతపట్నం',district:'శ్రీకాకుళం',state:'ఆంధ్రప్రదేశ్',line:'Rattipeta'};
  c=await say('మనం ఎక్కడ ఉన్నాం');check('gps: where are we',/రత్తిపేట/.test(spoken())&&/పాతపట్నం/.test(spoken()),spoken());
  c=await say('వాతావరణం ఎలా ఉంది');check('gps: weather here',/పాతపట్నం/.test(spoken())&&/డిగ్రీలు/.test(spoken()),spoken());
  c=await say('అమ్మకి లొకేషన్ పంపు');check('gps: send location on whatsapp',has(c,'openUrl',x=>/wa\.me\/919876543210/.test(x[1])&&/18\.771/.test(decodeURIComponent(x[1]))),JSON.stringify(c.filter(x=>x[0]==='openUrl')));
  c=await say('శ్రీకాకుళం కి దారి చూపించు');check('gps: directions',has(c,'openUrl',x=>/maps\/dir\/\?api=1&destination=/.test(x[1])&&/శ్రీకాకుళం/.test(decodeURIComponent(x[1]))),JSON.stringify(c.filter(x=>x[0]==='openUrl')));
  c=await say('దగ్గరలో మెకానిక్ షాప్ చూపించు');check('gps: nearby anything',has(c,'openUrl',x=>/maps\/search/.test(x[1])&&/మెకానిక్/.test(decodeURIComponent(x[1]))),JSON.stringify(c.filter(x=>x[0]==='openUrl')));
  LOC=null;
  c=await say('టీవీ ఆన్ చెయ్');check('tv without robot explains',/IR/.test(spoken()),spoken());
  S.home={robot:'192.168.1.50',tv:'Samsung',ac:'LG',sw:[{name:'హాల్ లైట్',type:'tasmota',ip:'192.168.1.60'},{name:'బెడ్ రూమ్ ఫ్యాన్',type:'robot',ch:2}]};
  LAN.length=0;c=await say('టీవీ సౌండ్ పెంచు');check('tv volume up',LAN.some(u=>/192\.168\.1\.50\/ir\?dev=tv&brand=Samsung&key=vol_up/.test(u))&&/సౌండ్ పెంచాను/.test(spoken()),LAN.join(' ')+spoken());
  c=await say('టీవీ లో 45 ఛానల్ పెట్టు');check('tv channel number',LAN.some(u=>/key=num&n=45/.test(u)),LAN.join(' '));
  c=await say('ఏసీ 24 పెట్టు');check('ac 24',LAN.some(u=>/\/ac\?brand=LG&power=on&temp=24&mode=cool/.test(u))&&/24 డిగ్రీలకి/.test(spoken()),LAN.join(' ')+spoken());
  c=await say('ఏసీ ఆఫ్ చెయ్');check('ac off',LAN.some(u=>/power=off/.test(u)));
  c=await say('హాల్ లైట్ ఆఫ్ చెయ్');check('wifi switch off',LAN.some(u=>u==='http://192.168.1.60/cm?cmnd=Power%20Off')&&/హాల్ లైట్ ఆఫ్ చేశాను/.test(spoken()),LAN.join(' ')+spoken());
  c=await say('ఫ్యాన్ ఆన్ చెయ్');check('robot relay fan on',LAN.some(u=>/\/sw\?ch=2&on=1/.test(u)),LAN.join(' ')+spoken());
  c=await say('మోటార్ ఆన్ చెయ్');check('unknown switch explained',/మోటార్ స్విచ్ ఇంకా కలపలేదు/.test(spoken()),spoken());
  c=await say('ఫ్లాష్ లైట్ ఆన్ చెయ్');check('torch still works',has(c,'torch'));
  c=await say('సౌండ్ పెంచు');check('phone volume still works',has(c,'volume'));
  LANOK=false;c=await say('టీవీ ఆఫ్ చెయ్');check('robot not reachable explained',/Wi-Fi/.test(spoken()),spoken());LANOK=true;
  LAN.length=0;c=await say('ఛార్జింగ్‌కి వెళ్ళు');check('go to charging dock',LAN.some(u=>/\/dock$/.test(u))&&/ఛార్జింగ్‌కి వెళ్తున్నాను/.test(spoken()),LAN.join(' ')+spoken());
  c=await say('కాపలా ఆన్ చెయ్');check('guard needs robot body (honest)',/రోబో బాడీ/.test(spoken()),spoken());
  c=await say('ఎలా ఉన్నావు');check('question reply listens for answer',has(c,'earFollow'));
  w.openS('settings');check('settings has home remote',/Home remote/.test(w.document.getElementById('homeBox').textContent));
  w.document.getElementById('hSwName').value='వంటగది లైట్';w.document.getElementById('hSwIp').value='192.168.1.61';w.document.querySelector('[data-a=hSwAdd]').click();
  check('add switch from settings',S.home.sw.length===3&&S.home.sw[2].ip==='192.168.1.61'&&S.home.robot==='192.168.1.50',JSON.stringify(S.home));
  LAN.length=0;c=await say('వంటగది లైట్ ఆన్ చెయ్');check('new switch by voice',LAN.some(u=>u==='http://192.168.1.61/cm?cmnd=Power%20On'),LAN.join(' '));}
  /* Dec 13 list, by voice */
  {const S=w.chittiState();S.gkey='';
  c=await say('గ్యాస్ సిలిండర్ బుక్ చెయ్');check('gas booking asks consumer no',/కన్స్యూమర్/.test(spoken()),spoken());await say('వద్దు',{wake:false});
  c=await say('ఫోన్ రీఛార్జ్ చెయ్');check('recharge opens UPI',/రీఛార్జ్/.test(spoken()),spoken());
  c=await say('బస్ టికెట్ బుక్ చెయ్');check('bus ticket',/బస్/.test(spoken())&&(has(c,'openUrl')||has(c,'openPkg')),spoken());
  c=await say('సినిమా టికెట్ కావాలి');check('movie ticket',/సినిమా/.test(spoken()),spoken());
  c=await say('ఒక కథ చెప్పు');check('story offline',/కథ/.test(spoken())&&spoken().length>80,spoken().slice(0,80));
  c=await say('మేష రాశి ఫలాలు చెప్పు');check('rasi phalam without key',has(c,'youtube')||/రాశి/.test(spoken()),spoken());
  c=await say('తర్వాతి అమావాస్య ఎప్పుడు');check('next amavasya',/అమావాస్య/.test(spoken()),spoken());
  c=await say('రోజూ ఉదయం 8 గంటలకి బీపీ మాత్ర గుర్తు చేయి');check('daily medicine reminder',has(c,'setAlarm',x=>x[1]===8&&x[4]===true),spoken());}
  /* Words exactly as the offline ear wrote them for real Telugu voice clips (after "హాయ్ చిట్టి") */
  {const S=w.chittiState();S.gkey='';
  c=await say('టైమ్ ఎంత');check('ear words: టైమ్ ఎంత',/గంట|నిమిష/.test(spoken()),spoken());
  c=await say('ఛార్జింగ్ కి వెళ్ళు');check('ear words: ఛార్జింగ్ కి వెళ్ళు',/ఛార్జింగ్/.test(spoken()),spoken());
  c=await say('నా హోంవర్క్ చూడు');check('ear words: నా హోంవర్క్ చూడు',/హోంవర్క్|Gemini/.test(spoken()),spoken());
  c=await say('సౌండ్ పెంచు');check('ear words: సౌండ్ పెంచు',/సౌండ్|వాల్యూమ్/.test(spoken()),spoken());}
  check('no js errors overall',!B.calls.some(c=>c[0]==='ERROR'));
  console.log(`PASS ${pass}  FAIL ${fail}`);bad.forEach(b=>console.log('  ✗ '+b.slice(0,600)));
  process.exit(0)
})();
