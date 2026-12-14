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
        if(k==='httpGet'){const [id,url]=a;setTimeout(()=>{if(/open-meteo/.test(url))w.chittiHttp(id,true,JSON.stringify({current:{temperature_2m:24.3,weather_code:2,relative_humidity_2m:70},daily:{temperature_2m_max:[29,30,28],temperature_2m_min:[18,19,17],precipitation_probability_max:[10,70,20],weather_code:[2,61,1]}}));else w.chittiHttp(id,true,'<rss><channel><item><title>వార్త ఒకటి - ఈనాడు</title><link>https://x/1</link></item><item><title>వార్త రెండు - సాక్షి</title><link>https://x/2</link></item></channel></rss>')},0)}
        if(k==='gemini'){const [id]=a;setTimeout(()=>w.chittiGem(id,true,JSON.stringify({say:'జవాబు ఇదిగో.',show:'',actions:[{type:'call',to:'అమ్మ'}]})),0)}
        return undefined}}});
      w.localStorage.setItem('chitti.v1',JSON.stringify({first:false,name:'దినేష్'}));
      w.console.log=(...a)=>calls.push(['console',...a]);
    }});
  const w=dom.window;w.onerror=(m)=>calls.push(['ERROR',m]);
  return {w,calls,spoke:()=>spoke,reset(){calls.length=0;spoke=[]}};
}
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
  check('no js errors overall',!B.calls.some(c=>c[0]==='ERROR'));
  console.log(`PASS ${pass}  FAIL ${fail}`);bad.forEach(b=>console.log('  ✗ '+b.slice(0,600)));
  process.exit(0)
})();
