/* ---------- Android app layer: voice commands that work without the internet brain ---------- */
//#PURE-START
const TNUM=[['పదకొండు',11],['పన్నెండు',12],['పదమూడు',13],['పద్నాలుగు',14],['పదిహేను',15],['ఇరవై',20],['ముప్పై',30],['ముప్ఫై',30],['నలభై',40],['యాభై',50],['పది',10],['తొమ్మిది',9],['ఎనిమిది',8],['ఏడు',7],['ఆరు',6],['అయిదు',5],['ఐదు',5],['నాలుగు',4],['మూడు',3],['రెండు',2],['ఒకటి',1],['ఒక్క',1],['ఒక',1]];
const STEM=[['పదకొండ',11],['పన్నెండ',12],['ఒంటి',1],['రెండ',2],['మూడ',3],['నాల్గ',4],['నాలుగ',4],['అయిద',5],['ఐద',5],['ఆర',6],['ఏడ',7],['ఎనిమిద',8],['తొమ్మిద',9],['పద',10]];
function numFix(t){t=' '+String(t||'').replace(/[‌‍]/g,'')+' ';
for(const [w,n] of STEM)t=t.replace(new RegExp(w+'ింటి(కి|కు|కీ)?','g'),' '+n+' గంటలకు ');
t=t.replace(/ఒంటి\s*గంట/g,' 1 గంట');
for(const [w,n] of TNUM)t=t.replace(new RegExp('(^|\\s)'+w+'(?=\\s*(గంట|నిమిష|నిముష|సెకన|సెకండ|రోజు|న్నర|ంపావు|కి|కు|:|రూపాయ|రూ|వందల|వంద|వేల|వేయి|వెయ్యి|ఏళ్ళ|సార్లు|\\s|$))','g'),'$1'+n);
t=t.replace(/(\d+)\s*న్నర/g,'$1:30').replace(/(\d+)\s*ంపావు/g,'$1:15').replace(/అర\s*గంట/g,'30 నిమిషాల').replace(/పావు\s*గంట/g,'15 నిమిషాల').replace(/గంటన్నర/g,'90 నిమిషాల');
t=t.replace(/(\d+)\s*(వేలు|వేల|వెయ్యి|వేయి)/g,(m,a)=>String(+a*1000)).replace(/(^|\s)(వెయ్యి|వేయి)(?=\s|$)/g,'$11000').replace(/(\d+)\s*(వందల|వందలు|వంద)/g,(m,a)=>String(+a*100)).replace(/(^|\s)వంద(?=\s|$)/g,'$1100');
return t.replace(/\s+/g,' ').trim()}
const DAILY=/(రోజూ|ప్రతి\s*రోజు|ప్రతిరోజు|రోజు\s*రోజు|డైలీ|daily|every\s*day|ఎవ్రీ\s*డే|నిత్యం)/i;
function parseDur(t){t=numFix(t);let s=0;const g=(re,k)=>{const m=t.match(re);if(m)s+=(+m[1])*k};
g(/(\d+)\s*(గంట|hour|hr)/i,3600);g(/(\d+)\s*(నిమిష|నిముష|min)/i,60);g(/(\d+)\s*(సెకన|సెకండ|sec)/i,1);
if(!s&&/(^|\s)గంట/.test(t))s=3600;return s||null}
/** Clock time in a sentence: {h,m,part,day,daily,rel} or null. */
function parseClock(t,now,isAlarm){t=numFix(t);now=now||new Date();const l=t.toLowerCase();
const rel=l.match(/(\d+)\s*(నిమిషాల|నిముషాల|నిమిషా|గంటల|గంట|min|minutes|hours?)\s*(తర్వాత|తరువాత|లో|later|after)/);
if(rel){const d=new Date(+now+(+rel[1])*(/గంట|hour/.test(rel[2])?3600e3:60e3));return{h:d.getHours(),m:d.getMinutes(),day:d.getDate()!==now.getDate()?1:0,rel:true,daily:false,date:d}}
let h=null,m=0,mm=l.match(/(\d{1,2})[:.](\d{2})/);
if(mm){h=+mm[1];m=+mm[2]}else{mm=l.match(/(\d{1,2})\s*(గంటల|గంటలకు|గంటలకి|గంటకి|గంటకు|గంట|ఓ\s*క్లాక్|o'?\s*clock|am|pm|a\.m|p\.m|కి|కు)/);if(mm){h=+mm[1];const m2=l.slice(l.indexOf(mm[0])+mm[0].length).match(/^\s*(\d{1,2})\s*(నిమిషా|నిముషా|నిమిషాల|min)/);if(m2)m=+m2[1]}}
if(h===null||h>23||m>59)return null;
let part=null;
if(/(ఉదయం|ఉదయాన్నే|పొద్దున|పొద్దునే|ప్రొద్దున|తెల్లవారు|తెల్లారి|వేకువ|morning|(^|\s|\d)am|a\.m)/.test(l))part='am';
else if(/(మధ్యాహ్నం|మధ్యాన్నం|afternoon)/.test(l))part='noon';
else if(/(సాయంత్రం|సాయంకాలం|సాయంత్రము|evening|(^|\s|\d)pm|p\.m)/.test(l))part='pm';
else if(/(రాత్రి|night)/.test(l))part='night';
let H=h;if(h<=12){if(part==='am')H=h===12?0:h;else if(part==='noon')H=h===12?12:(h<=6?h+12:h);else if(part==='pm')H=h===12?12:h+12;else if(part==='night')H=h===12?0:(h<=4?h:h+12)}
const day=/ఎల్లుండి/.test(l)?2:/(రేపు|రేపొద్దున|tomorrow)/.test(l)?1:/(ఈరోజు|ఇవాళ|ఈ\s*రోజు|today)/.test(l)?0:null;
const daily=DAILY.test(l);
if(!part&&h<12&&h>0){if(isAlarm||day)H=h>=5?h:h+12;else{const a=new Date(now);a.setHours(h,m,0,0);const b=new Date(now);b.setHours(h+12,m,0,0);H=a>now?h:b>now?h+12:h}}
const d=new Date(now);d.setSeconds(0,0);d.setHours(H,m);if(day)d.setDate(d.getDate()+day);else if(day===null&&!daily&&d<=now)d.setDate(d.getDate()+1);
return{h:H,m,part,day:day||0,daily,date:d}}
const tPart=h=>h<4?'రాత్రి':h<12?'ఉదయం':h<16?'మధ్యాహ్నం':h<19?'సాయంత్రం':'రాత్రి';
function sayTime(h,m){return `${tPart(h)} ${h%12||12} గంటల${m?' '+m+' నిమిషాల':''}కి`}
function dayWord(d,now){const a=new Date(now);a.setHours(0,0,0,0);const b=new Date(d);b.setHours(0,0,0,0);const n=Math.round((b-a)/864e5);return n===0?'ఈరోజు':n===1?'రేపు':n===2?'ఎల్లుండి':`${b.getDate()}వ తేదీ`}
const ymdS=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');

/* Telugu to English letters, for matching contact and app names */
const TV={'అ':'a','ఆ':'aa','ఇ':'i','ఈ':'ii','ఉ':'u','ఊ':'uu','ఋ':'ru','ఎ':'e','ఏ':'ee','ఐ':'ai','ఒ':'o','ఓ':'oo','ఔ':'au'};
const TC={'క':'k','ఖ':'kh','గ':'g','ఘ':'gh','ఙ':'n','చ':'ch','ఛ':'chh','జ':'j','ఝ':'jh','ఞ':'n','ట':'t','ఠ':'th','డ':'d','ఢ':'dh','ణ':'n','త':'t','థ':'th','ద':'d','ధ':'dh','న':'n','ప':'p','ఫ':'ph','బ':'b','భ':'bh','మ':'m','య':'y','ర':'r','ఱ':'r','ల':'l','ళ':'l','వ':'v','శ':'s','ష':'sh','స':'s','హ':'h','ౘ':'ts','ౙ':'dz'};
const TM={'ా':'aa','ి':'i','ీ':'ii','ు':'u','ూ':'uu','ృ':'ru','ె':'e','ే':'ee','ై':'ai','ొ':'o','ో':'oo','ౌ':'au'};
function tl(s){s=String(s||'');let o='';for(let i=0;i<s.length;i++){const c=s[i],n=s[i+1];
if(TC[c]){o+=TC[c];if(n==='్'){i++}else if(TM[n]){o+=TM[n];i++}else o+='a'}
else if(TV[c])o+=TV[c];else if(c==='ం')o+='n';else if(c==='ః')o+='h';else if(TM[c])o+=TM[c];else if(c==='్'||c==='‌'||c==='‍')continue;else o+=c}
return o.toLowerCase()}
/* A rough sound key, so "రవి", "Ravi" and "Ravee" look alike */
function skel(s){let t=tl(s).toLowerCase().replace(/[^a-z]/g,'');
t=t.replace(/(.)\1+/g,'$1').replace(/([kgcjtdpb])h/g,'$1').replace(/sh/g,'s').replace(/ph/g,'f').replace(/w/g,'v').replace(/z/g,'j').replace(/q/g,'k').replace(/x/g,'ks').replace(/c(?!h)/g,'k').replace(/y$/,'i').replace(/ee|ii/g,'i').replace(/oo|uu/g,'u').replace(/aa/g,'a');
const f=t[0]||'';return f+t.slice(1).replace(/[aeiou]/g,'')}
function lev(a,b){if(a===b)return 0;const m=a.length,n=b.length;if(!m||!n)return m||n;let p=[...Array(n+1).keys()];for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));p=c}return p[n]}
const REL={'అమ్మ':['amma','mom','mummy','mother','maa','mama'],'అమ్మమ్మ':['ammamma','grandma','nanamma'],'నానమ్మ':['nanamma','grandma','ammamma'],'నాన్న':['nanna','dad','daddy','father','papa','nanna garu'],'నాన్నగారు':['nanna','dad','father'],'తాత':['tata','thatha','grandpa','tatayya'],'తాతయ్య':['tatayya','thatha','grandpa','tata'],'అన్న':['anna','brother','annayya','bro'],'అన్నయ్య':['annayya','anna','brother'],'అక్క':['akka','sister','sis'],'తమ్ముడు':['tammudu','thammudu','brother'],'చెల్లి':['chelli','sister','chellelu'],'చెల్లెలు':['chellelu','chelli','sister'],'భార్య':['wife','home','bharya','my wife'],'ఆవిడ':['wife','home'],'భర్త':['husband','hubby','emandi'],'ఏమండీ':['husband','emandi'],'కొడుకు':['son','babu','kodukku'],'కూతురు':['daughter','papa','ammayi'],'మావయ్య':['mavayya','mama','uncle'],'మామయ్య':['mamayya','mama','uncle'],'అత్తయ్య':['attayya','atha','aunty'],'అత్త':['atta','atha','aunty'],'బాబాయ్':['babai','babayi','uncle'],'పిన్ని':['pinni','aunty'],'పెద్దనాన్న':['peddanana','pedda nanna','uncle'],'పెద్దమ్మ':['peddamma','aunty'],'బావ':['bava','bava garu'],'వదిన':['vadina','vadhina'],'డాక్టర్':['doctor','dr'],'ఇల్లు':['home','house','illu']};
const stripName=s=>String(s||'').replace(/[?!.,]/g,' ').replace(/(^|\s)(మా|మన|నా|మీ|ప్లీజ్|please|ఒకసారి|కొంచెం|చిట్టి|హాయ్)(?=\s|$)/g,' ').trim().replace(/(గారికీ|గారికి|గారితో|గారు|గారి|కీ|కీ|కి|కు|కూ|తో|ని|ను)$/,'').trim();
/** Score how well a spoken name matches a saved contact name (0 to 1). */
function nameScore(q,n){q=stripName(q);if(!q||!n)return 0;const nl=String(n).toLowerCase().trim();
const rel=REL[q]||REL[q.replace(/గారు$/,'')];if(rel){for(const r of rel){if(nl===r)return 1;if(nl.split(/\s+/).includes(r))return .95;if(nl.includes(r))return .85}}
if(nl===q.toLowerCase())return 1;
const qt=q.split(/\s+/).filter(Boolean),nt=nl.split(/[\s._-]+/).filter(Boolean);let tot=0;
for(const a of qt){const sa=skel(a),la=tl(a).replace(/[^a-z]/g,'');let best=0;for(const b of nt){const sb=skel(b),lb=tl(b).replace(/[^a-z]/g,'');let s=0;const ra=REL[a]||REL[stripName(a)];
if((la&&lb&&la===lb)||(ra&&ra.includes(lb)))s=1;else if(sa&&sa===sb)s=.92;else if(sa.length>=2&&sb.startsWith(sa))s=.8;else if(sb.length>=2&&sa.startsWith(sb))s=.7;else if(sa&&sb&&sa[0]===sb[0]){const d=lev(sa,sb);const r=1-d/Math.max(sa.length,sb.length);if(r>=.6)s=r*.8}
if(s>best)best=s}tot+=best}
return tot/qt.length}
function bestMatches(q,list,key){const sc=list.map(x=>({x,s:nameScore(q,key(x))})).filter(o=>o.s>=.6).sort((a,b)=>b.s-a.s);if(!sc.length)return[];const top=sc[0].s;return sc.filter(o=>o.s>=top-.04).map(o=>o.x)}
const APPS={'వాట్సాప్':'whatsapp','వాట్సప్':'whatsapp','యూట్యూబ్':'youtube','యూ ట్యూబ్':'youtube','ఫోన్ పే':'phonepe','ఫోన్పే':'phonepe','గూగుల్ పే':'gpay','జీ పే':'gpay','జీపే':'gpay','పేటీఎం':'paytm','పేటియం':'paytm','భీమ్':'bhim','కెమెరా':'camera','గ్యాలరీ':'gallery','ఫోటోలు':'photos','ఫోటోస్':'photos','ఫేస్బుక్':'facebook','ఫేస్ బుక్':'facebook','ఇన్స్టాగ్రామ్':'instagram','ఇన్స్టా':'instagram','క్రోమ్':'chrome','గూగుల్':'google','మ్యాప్స్':'maps','మ్యాప్':'maps','స్విగ్గీ':'swiggy','స్విగ్గి':'swiggy','జొమాటో':'zomato','జోమాటో':'zomato','ఐఆర్సీటీసీ':'irctc','ఐఆర్సిటిసి':'irctc','రైల్వే':'irctc','అమెజాన్':'amazon','ఫ్లిప్కార్ట్':'flipkart','మీషో':'meesho','కాలిక్యులేటర్':'calculator','క్యాలిక్యులేటర్':'calculator','సెట్టింగ్స్':'settings','సెట్టింగ్':'settings','గడియారం':'clock','క్లాక్':'clock','మెసేజెస్':'messages','మెసేజ్లు':'messages','కాంటాక్ట్స్':'contacts','ఫైల్స్':'files','జియో':'jio','ఎయిర్టెల్':'airtel','షేర్చాట్':'sharechat','టెలిగ్రామ్':'telegram','రెడ్బస్':'redbus','ఏపీఎస్ఆర్టీసీ':'apsrtc','హాట్స్టార్':'hotstar','ఆహా':'aha','నెట్ఫ్లిక్స్':'netflix','ప్లే స్టోర్':'play store','ప్లేస్టోర్':'play store','జీమెయిల్':'gmail','మెయిల్':'gmail','క్యాలెండర్':'calendar','ఫోన్':'phone','డయలర్':'phone','రేడియో':'radio','మ్యూజిక్':'music','స్పాటిఫై':'spotify','జియో సావన్':'jiosaavn','స్నాప్చాట్':'snapchat','ట్రూకాలర్':'truecaller','బుక్ మై షో':'bookmyshow','ఓలా':'ola','ఉబర్':'uber','ర్యాపిడో':'rapido','డిజిలాకర్':'digilocker','ఆరోగ్య సేతు':'aarogya'};
const PKG={whatsapp:'com.whatsapp',youtube:'com.google.android.youtube',phonepe:'com.phonepe.app',gpay:'com.google.android.apps.nbu.paisa.user',paytm:'net.one97.paytm',bhim:'in.org.npci.upiapp',chrome:'com.android.chrome',maps:'com.google.android.apps.maps',swiggy:'in.swiggy.android',zomato:'com.application.zomato',irctc:'cris.org.in.prs.ima',amazon:'in.amazon.mShop.android.shopping',flipkart:'com.flipkart.android',meesho:'com.meesho.supply',facebook:'com.facebook.katana',instagram:'com.instagram.android',telegram:'org.telegram.messenger',gmail:'com.google.android.gm','play store':'com.android.vending',photos:'com.google.android.apps.photos',redbus:'in.redbus.android',bookmyshow:'com.bt.bms',hotstar:'in.startv.hotstar',sharechat:'in.mohalla.sharechat'};
const ALIAS={gpay:['google pay','gpay','g pay','tez'],gallery:['gallery','photos'],photos:['photos','gallery'],irctc:['irctc','rail connect','irctc rail'],phone:['phone','dialer','dialler'],messages:['messages','messaging','sms'],clock:['clock','alarm'],jio:['myjio','jio'],music:['music','player'],settings:['settings']};
const PAYAPPS=['com.phonepe.app','com.google.android.apps.nbu.paisa.user','net.one97.paytm','in.org.npci.upiapp'];
function appWord(t){t=String(t||'').replace(/(యాప్|ఆప్|app|అప్లికేషన్|ని|ను)$/,'').replace(/(యాప్|ఆప్|app)(?=\s|$)/g,'').trim();const k=t.replace(/[‌\s]+/g,' ').trim();return APPS[k]||APPS[k.replace(/\s/g,'')]||(/[a-z]/i.test(k)?k.toLowerCase():tl(k).replace(/aa/g,'a').replace(/ii/g,'i').replace(/uu/g,'u'))}
function appFind(name,apps){if(!name)return null;const al=ALIAS[name]||[name];let best=null,bs=0;
for(const a of apps||[]){const l=String(a.l||'').toLowerCase();let s=0;for(const w of al){if(l===w)s=Math.max(s,1);else if(l.startsWith(w)||l.split(/\s+/).includes(w))s=Math.max(s,.9);else if(l.includes(w))s=Math.max(s,.75);else{const d=lev(skel(w),skel(l));const r=1-d/Math.max(skel(w).length,skel(l).length,1);if(r>=.7)s=Math.max(s,r*.8)}}
if(PKG[name]&&a.p===PKG[name])s=Math.max(s,1.1);if(s>bs){bs=s;best=a}}
return bs>=.6?best:null}
const DISH={'బిర్యానీ':'biryani','బిర్యాని':'biryani','పిజ్జా':'pizza','దోశ':'dosa','దోసె':'dosa','ఇడ్లీ':'idli','ఇడ్లి':'idli','చికెన్':'chicken','మటన్':'mutton','పరోటా':'parotta','పరాటా':'paratha','మీల్స్':'meals','భోజనం':'meals','ఫ్రైడ్ రైస్':'fried rice','నూడుల్స్':'noodles','బర్గర్':'burger','ఐస్ క్రీమ్':'ice cream','ఐస్క్రీమ్':'ice cream','కేక్':'cake','టీ':'tea','కాఫీ':'coffee','పూరి':'poori','చపాతి':'chapati','షవర్మా':'shawarma','సమోసా':'samosa','జ్యూస్':'juice','టిఫిన్':'tiffin','ఫిష్':'fish','చేపల కూర':'fish curry','రోటీ':'roti','పన్నీర్':'paneer','గోబీ':'gobi','మంచూరియా':'manchurian'};
const RASI=['మేష','వృషభ','మిథున','కర్కాటక','సింహ','కన్య','తుల','వృశ్చిక','ధనుస్సు','మకర','కుంభ','మీన'];
const PLTE={'విజయవాడ':'vij','బెజవాడ':'vij','విశాఖపట్నం':'vsk','విశాఖ':'vsk','వైజాగ్':'vsk','శ్రీకాకుళం':'skl','విజయనగరం':'vzm','కాకినాడ':'kkd','రాజమండ్రి':'rjy','రాజమహేంద్రవరం':'rjy','ఏలూరు':'elr','మచిలీపట్నం':'mtm','బందరు':'mtm','గుంటూరు':'gnt','ఒంగోలు':'ong','నెల్లూరు':'nlr','తిరుపతి':'tpt','చిత్తూరు':'ctr','కడప':'kdp','కర్నూలు':'knl','అనంతపురం':'atp','హైదరాబాద్':'hyd','వరంగల్':'wgl'};
const YES=/^(అవును|అవ్|అవునవును|సరే|సరె|ఓకే|ok|okay|yes|ya|yeah|చెయ్|చేయి|చెయ్యి|కానివ్వు|పంపు|హా|ఆ|అలాగే|తప్పకుండా)/i;
const NO=/^(వద్దు|లేదు|no|నో|అక్కర్లేదు|ఆగు|వొద్దు|క్యాన్సిల్|cancel)/i;
const VERB='(చెయ్యండి|చెయ్యవా|చేస్తావా|చెయ్యి|చెయ్యు|చేయండి|చేయి|చెయ్|చేయ్|చేయు|చెయ్యు|కలుపు|కలపండి|కొట్టు|పెట్టు|పెట్టండి|పంపు|పంపండి|పంపించు|పంపించండి|ఇవ్వు|చెప్పు|చెప్పండి)';
const CALLW=new RegExp('(ఫోన్|ఫోను|కాల్|కాలు|call|phone|డయల్|dial)\\s*'+VERB+'?','i');
const PLAYV=/(పెట్టు|పెట్టండి|ప్లే|play|వినిపించు|వినిపించండి|వేయి|వెయ్|వెయ్యి|చూపించు|చూపించండి|ఆన్\s*చెయ్|ఆన్\s*చేయి|పెట్టవా)/i;
const MEDIA=/(పాట|పాటలు|సాంగ్|సాంగ్స్|song|ప్రవచనం|ప్రవచనాలు|సుప్రభాతం|భజన|భజనలు|కీర్తన|కీర్తనలు|వీడియో|వీడియోలు|సినిమా|movie|స్తోత్రం|స్తోత్రాలు|చాలీసా|మంత్రం|రైమ్స్|rhymes|కామెడీ|comedy|హరికథ|బుర్రకథ|భక్తి|అష్టకం|సహస్రనామం|గీతలు|music|మ్యూజిక్|జానపద|ట్రైలర్)/i;
const YTW=/(యూట్యూబ్|యూ\s*ట్యూబ్|youtube)\s*(లో|లొ|ద్వారా)?/i;
const OPENW=/(ఓపెన్|open|తెరువు|తెరవు|తెరిచి|తెరవండి|తెరుచు|స్టార్ట్)\s*(చెయ్యి|చేయి|చెయ్|చేయండి|చెయ్యండి|చేయ్|చెయ్యు)?/i;
const WAW=/(వాట్సాప్|వాట్సప్|వాట్స్\s*యాప్|వాట్సాప్‌|whatsapp|వాట్సప్‌)/i;
const MSGW=/(మెసేజ్|మెస్సేజ్|మెసేజి|msg|message|సందేశం)/i;
/** The phone's own Telugu listener sometimes drops or bends a word; put the common ones back. */
function offFix(t){return String(t||'').trim().replace(/^(ఇప్పుడు\s*)?(ఎంత|ఎంతో)(\s*(అయ్యింది|అయింది|ఐంది))?$/,'ఇప్పుడు టైం ఎంత').replace(/^(సమయం|టైం|టైమ్)\s*(ఎంతో|ఎంత)/,'టైం ఎంత')
.replace(/(^|\s)న్యూ(\s|$)/,'$1న్యూస్$2').replace(/^ఎలా ఉన్నా$/,'ఎలా ఉన్నావ్')}
/** Understand a spoken command. Returns a reply object, or null to ask the brain. */
function intent(raw,X){const now=X.now||new Date();let t=offFix(String(raw||'').replace(/[‌‍]/g,'').replace(/[?!।]+/g,' ').replace(/\s+/g,' ').trim());const l=t.toLowerCase();const n=numFix(t);const nl=n.toLowerCase();
if(!t)return null;
if((QZ||X.lesson)&&/(ఆపు|చాలు|ఆపేయ్|stop|ఇక\s*వద్దు|బై)/i.test(l)&&t.length<25){const w=QZ;QZ=null;LESSON=null;return{say:w?`సరే. ${w.n} ప్రశ్నల్లో ${w.ok} సరైనవి. భలే!`:'సరే, పాఠం ఆపాను. మళ్ళీ కావాలంటే పిలవండి.',nofollow:true,mood:'happy'}}
if(/^(ఆపు|ఆగు|ఆపేయ్|ఆపెయ్|stop|చాలు|సైలెంట్|ఊరుకో|ఆపండి|స్టాప్)/i.test(l))return{say:'సరే.',actions:[{type:'stop'}],nofollow:true};
if(QZ&&Date.now()-QZ.t<180000){const a=qzAns(t);if(a)return a}
if(/(థాంక్స్|థ్యాంక్స్|థాంక్యూ|థ్యాంక్యూ|ధన్యవాదాలు|thank)/i.test(l)&&t.length<30)return{say:`మీకు స్వాగతం ${X.name} గారు!`,mood:'happy',nofollow:true};
if(/(నీ పేరు|నీపేరు|your name|ఎవరు నువ్వు|నువ్వు ఎవరు)/i.test(l))return{say:`నా పేరు చిట్టి. మీ ఇంటి రోబోని. ${X.name} గారికి సహాయం చేస్తాను.`,mood:'happy'};
if(/(జోక్|జోకు|జో\s+చెప్పు|నవ్వించు|కామెడీ|joke)/i.test(l)){const J=['టీచర్: నీ ఇంటి పని ఎక్కడ? విద్యార్థి: మా ఇంట్లోనే ఉంది సార్, మీరే రమ్మన్నారు కదా ఇంటి పని అని!','పేషెంట్: డాక్టర్ గారూ, నాకు మతిమరుపు ఎక్కువ. డాక్టర్: ఎప్పటి నుంచి? పేషెంట్: ఏంటి ఎప్పటి నుంచి?','భార్య: ఈ రోజు ఏం వండమంటారు? భర్త: నువ్వు ఏది వండినా నేను తింటాను. భార్య: అయితే రోజూ లాగే బయట నుంచి తెప్పిస్తాను!','అబ్బాయి: నాన్నా, నేను పరీక్షలో పాస్ అయ్యాను దాదాపుగా. నాన్న: దాదాపుగా అంటే? అబ్బాయి: పక్కోడు పాస్ అయ్యాడు, నేను వాడి పక్కనే కూర్చున్నాను!','కస్టమర్: ఈ చేప తాజాదేనా? షాపు అతను: అవును సార్, నిన్నటి నుంచి ఈదుతూనే ఉంది ఐస్ లో!'];return{say:J[Math.floor(Math.random()*J.length)]+' హహహ!'}}
if(/(ఎలా ఉన్నావు|ఎలా ఉన్నావ్|బాగున్నావా|how are you)/i.test(l))return{say:`నేను బాగున్నాను ${X.name} గారు! మీరు ఎలా ఉన్నారు?`,mood:'happy'};
if(/(ఏం చేయగలవు|ఏమి చేయగలవు|ఏం చేస్తావు|what can you do|help me|సహాయం ఏంటి)/i.test(l))return{say:'అలారం, టైమర్, గుర్తులు పెడతాను. ఫోన్ చేస్తాను, వాట్సాప్ మెసేజ్ సిద్ధం చేస్తాను, యూట్యూబ్ లో పాటలు పెడతాను, యాప్స్ తెరుస్తాను, పంచాంగం, వాతావరణం, వార్తలు చెబుతాను. ఏది కావాలన్నా అడగండి.',show:'“హాయ్ చిట్టి” అని పిలిచి ఇలా అడగండి:\n• రేపు ఉదయం 5 గంటలకి అలారం పెట్టు\n• 10 నిమిషాల టైమర్ పెట్టు\n• రోజూ రాత్రి 9 గంటలకి మాత్ర వేసుకోమని గుర్తు చేయి\n• అమ్మకి ఫోన్ చెయ్\n• రవికి వాట్సాప్ లో రేపు వస్తాను అని పంపు\n• ఘంటసాల పాటలు పెట్టు\n• ఫోన్ పే ఓపెన్ చెయ్\n• ఈరోజు పంచాంగం / రాహుకాలం ఎప్పుడు\n• వాతావరణం ఎలా ఉంది\n• వార్తలు చెప్పు\n• కరెంటు బిల్లు కట్టాలి / గ్యాస్ బుక్ చెయ్\n• బ్యాటరీ ఎంత / టార్చ్ ఆన్ చెయ్ / సౌండ్ పెంచు'};
/* Phone controls */
if(/(ఛార్జింగ్|చార్జింగ్|ఛార్జ్|చార్జ్|డాక్|dock|charging|charge)\s*(కి|కు|‌కి|కి\s*వెళ్ళు|దగ్గరకు)?\s*(వెళ్ళు|వెళ్లు|వెళ్ళిపో|వెళ్ళండి|పో|go)/i.test(l))return{run:'dock'};
if(/(కాపలా|గార్డ్|guard|కొత్త\s*వాళ్ళు\s*వస్తే|జంతువులు\s*వస్తే|కుక్కలు\s*వస్తే|వీడియో\s*తీసి\s*(పంపు|చూపించు)|వెళ్ళి\s*(చూసి|వీడియో)|రూమ్\s*(చూడు|చూసి))/i.test(l))return{say:'కాపలా, కొత్త వాళ్ళ ఫోటో, జంతువుల హెచ్చరిక, గదికి వెళ్ళి వీడియో తీయడం నా రోబో బాడీ, కెమెరా, చక్రాలు కలిపాక చేస్తాను. యాప్ లో దారి సిద్ధంగా ఉంది. ఇప్పటికి ఇంకా లేదు.',nofollow:true};
{const h=homeCmd(t,l,numFix(t),X);if(h)return h}
if(/(టార్చ్|torch|ఫ్లాష్\s*లైట్|flashlight|టార్చి)/i.test(l)){const off=/(ఆఫ్|off|ఆపు|తీసెయ్)/i.test(l);return{say:off?'టార్చ్ ఆపాను.':'టార్చ్ వేశాను.',actions:[{type:'torch',on:!off}]}}
if(/(సౌండ్|వాల్యూమ్|volume|శబ్దం|sound)/i.test(l)&&/(పెంచు|ఎక్కువ|పెద్దగా|up|increase|తగ్గించు|తక్కువ|తగ్గు|down|decrease|మ్యూట్|mute|ఫుల్|full)/i.test(l)){const dir=/(తగ్గించు|తక్కువ|తగ్గు|down|decrease)/i.test(l)?'down':/(మ్యూట్|mute)/i.test(l)?'mute':/(ఫుల్|full)/i.test(l)?'max':'up';return{say:dir==='down'?'సౌండ్ తగ్గించాను.':dir==='mute'?'సౌండ్ ఆపాను.':'సౌండ్ పెంచాను.',actions:[{type:'volume',dir}],nofollow:true}}
if(/(బ్యాటరీ|బ్యాటరి|battery|ఛార్జింగ్|చార్జింగ్|charge)/i.test(l)&&!/బిల్లు/.test(l))return{say:'',actions:[{type:'battery'}]};
/* Calculator */
{const m=numFix(t).match(/(\d+(?:\.\d+)?)\s*(ప్లస్|plus|\+|కలిపితే|కూడితే|కలుపు|మైనస్|minus|తీసివేస్తే|తీసేస్తే|ఇంటూ|into|x|×|\*|గుణిస్తే|గుణించు|భాగించు|భాగిస్తే|divided\s*by|\/)\s*(\d+(?:\.\d+)?)/i);
if(m&&/(ఎంత|=|equal|అవుతుంది|ఎన్ని|ఎంతో|చెప్పు|how\s*much|what)/i.test(l)){const a=+m[1],b=+m[3],o=m[2].toLowerCase();let r,w;
if(/(ప్లస్|plus|\+|కలిపితే|కూడితే|కలుపు)/.test(o)){r=a+b;w='ప్లస్'}else if(/(మైనస్|minus|తీసివేస్తే|తీసేస్తే)/.test(o)){r=a-b;w='మైనస్'}else if(/(ఇంటూ|into|x|×|\*|గుణిస్తే|గుణించు)/.test(o)){r=a*b;w='ఇంటూ'}else{if(!b)return{say:'సున్నాతో భాగించలేము.'};r=Math.round(a/b*100)/100;w='భాగించు'}
return{say:`${a} ${w} ${b}, జవాబు ${r}.`,show:`${a} ${o==='x'||o==='*'?'×':m[2]} ${b} = ${r}`}}}
/* Times tables */
if(/(ఎక్కం|ఎక్కాలు|ఎక్కము|table)/i.test(l)){const m=numFix(t).match(/(\d{1,2})/);if(!m)return{say:'ఏ ఎక్కం చెప్పాలి? రెండు నుంచి ఇరవై వరకు చెబుతాను.',pend:{post:' ఎక్కం'}};const k=+m[1];const L=[];for(let i=1;i<=10;i++)L.push(`${k} ఇంటూ ${i}, ${k*i}`);return{say:`${k} ఎక్కం. `+L.join('. ')+'. అయిపోయింది!',show:L.map((x,i)=>`${k} × ${i+1} = ${k*(i+1)}`).join('\n'),mood:'happy'}}
/* Homework, lessons and practice for the children */
if(/(హోం\s*వర్క్|హోమ్\s*వర్క్|హోంవర్క్|హోమ్‌వర్క్|homework|ఇంటి\s*పని\s*(చూడు|చెక్|చూసి|సరిచూడు)|పుస్తకం\s*(చూడు|చెక్\s*చెయ్)|నోట్స్\s*చూడు)/i.test(l)){if(!X.hasKey)return{say:'హోంవర్క్ చూసి సరిచేయాలంటే Settings లో Gemini key ఒక్కసారి పెట్టాలి. ఉచితమే. అప్పటి వరకు లెక్కల క్విజ్, ఎక్కాలు, ఇంగ్లీష్ పదాలు, హిందీ పదాలు నేర్పిస్తాను.',nofollow:true};return{say:'',actions:[{type:'hwcam'}]}}
{const TEACH=/(నేర్పించు|నేర్పు|నేర్పండి|నేర్చుకోవాలి|నేర్చుకుంటా|క్లాస్\s*చెప్పు|క్లాసు\s*చెప్పు|క్లాస్\s*తీసుకో|పాఠం\s*చెప్పు|పాఠాలు\s*చెప్పు|పాఠం\s*నేర్పు|lesson|teach|ప్రాక్టీస్|practice|క్విజ్|quiz|ప్రశ్నలు\s*అడుగు)/i;
if(TEACH.test(l)){const kind=/(లెక్క|గణితం|math|కూడిక|తీసివేత|గుణకారం)/i.test(l)?'math':/(ఇంగ్లీష్|ఇంగ్లిష్|english)/i.test(l)?'en':/(హిందీ|hindi)/i.test(l)?'hi':'';
const drill=/(క్విజ్|quiz|ప్రశ్నలు\s*అడుగు|ప్రాక్టీస్|practice)/i.test(l);
if(kind&&(drill||!X.hasKey))return qzStart(kind);
if(X.hasKey){const topic=t.replace(TEACH,' ').replace(/\s+/g,' ').trim();if(topic.length<2)return{say:'ఏ పాఠం చెప్పాలి? ఉదాహరణకి, భిన్నాలు, మొక్కలు, మన శరీరం.',pend:{post:' పాఠం చెప్పు'}};return{run:'lesson',topic}}
return{say:'పెద్ద పాఠాలు చెప్పాలంటే Settings లో Gemini key ఒక్కసారి పెట్టాలి. ఇప్పుడు లెక్కలు, ఇంగ్లీష్ పదాలు, హిందీ పదాలు నేర్పిస్తాను. ఏది కావాలి?',pend:{post:' నేర్పించు'}}}}
/* Alarm */
const isAlarm=/(అలారం|అలారమ్|alarm|అలార్మ్|నిద్ర\s*లేపు|లేపు|లేపండి|నన్ను\s*లేపు|మేల్కొలుపు)/i.test(l)&&!/(అలారం\s*(ఆపు|తీసెయ్|వద్దు|క్యాన్సిల్|కాన్సిల్|చూపించు|లిస్ట్))/i.test(l);
if(/(అలారం|అలారమ్|alarm)\s*(లు|లన్నీ)?\s*(చూపించు|లిస్ట్|ఏమేమి|ఎన్ని|తీసెయ్|ఆపు|క్యాన్సిల్|కాన్సిల్|డిలీట్)/i.test(l))return{say:'మీ అలారాలు ఫోన్ క్లాక్ లో చూపిస్తున్నాను. అక్కడే ఆపవచ్చు.',actions:[{type:'alarms'}]};
if(isAlarm){const c=parseClock(t,now,true);const sup=/(సుప్రభాతం|suprabhat)/i.test(l);const daily=DAILY.test(l);
if(!c)return{say:'ఏ టైం కి అలారం పెట్టాలి?',pend:{pre:(daily?'రోజూ ':'')+'అలారం '+(sup?'సుప్రభాతం ':'')}};
return{say:`సరే, ${daily?'రోజూ ':dayWord(c.date,now)+' '}${sayTime(c.h,c.m)} అలారం పెట్టాను.${sup?' సుప్రభాతం కూడా పెడతాను.':''}`,mood:'happy',actions:[{type:'alarm',h:c.h,m:c.m,daily,label:sup?'సుప్రభాతం':'చిట్టి అలారం',date:ymdS(c.date)}]}}
/* Timer */
if(/(టైమర్|timer|టైమర్‌|స్టాప్\s*వాచ్)/i.test(l)){const s=parseDur(t);if(!s)return{say:'ఎన్ని నిమిషాల టైమర్?',pend:{pre:'టైమర్ '}};const mm=Math.round(s/60);return{say:`సరే, ${s<60?s+' సెకన్ల':mm>=60&&mm%60===0?mm/60+' గంటల':mm+' నిమిషాల'} టైమర్ పెట్టాను.`,actions:[{type:'timer',seconds:s,label:'చిట్టి టైమర్'}]}}
/* Reminder */
if(/(గుర్తు\s*చే|గుర్తుచే|గుర్తు\s*పెట్టి\s*చెప్పు|రిమైండర్|రిమైండ్|remind|గుర్తు\s*చెయ్)/i.test(l)){const c=parseClock(t,now,false);
const med=/(మందు|మందులు|మాత్ర|మాత్రలు|టాబ్లెట్|tablet|medicine|ఇంజక్షన్|ఇన్సులిన్|బీపీ|షుగర్)/i.test(l),bill=/(బిల్లు|bill|కట్టాలి|ఈఎంఐ|emi|వాయిదా|రెంట్|అద్దె|చీటీ)/i.test(l);
const mon=nl.match(/(ప్రతి\s*నెల|నెల\s*నెలా|ప్రతినెల|every\s*month)\s*(\d{1,2})?/i);const dm=nl.match(/(\d{1,2})\s*(వ|వది|వ\s*తేదీ|తారీఖు|తేదీ)/);
let txt=n.replace(/(\d{1,2})[:.](\d{2})/g,' ').replace(/\d+\s*(గంటలకు|గంటలకి|గంటకి|గంటకు|గంటల|గంట|నిమిషాలకు|నిమిషాలకి|నిమిషాల్లో|నిమిషాలు|నిమిషాల|కి|కు)/g,' ').replace(/(^|\s)(కి|కు|కీ)(?=\s|$)/g,' ').replace(/(తర్వాత|తరువాత)/g,' ').replace(/(ఉదయం|ఉదయాన్నే|పొద్దున|పొద్దునే|తెల్లవారు|మధ్యాహ్నం|సాయంత్రం|రాత్రి|రేపు|ఎల్లుండి|ఈరోజు|ఇవాళ|రోజూ|ప్రతి\s*రోజు|ప్రతిరోజు|ప్రతి\s*నెల|నెల\s*నెలా|తేదీ|తారీఖు)/g,' ').replace(/(నాకు|నన్ను)/g,' ').replace(/(అని)?\s*(గుర్తు\s*చేయండి|గుర్తు\s*చెయ్యండి|గుర్తు\s*చేయి|గుర్తు\s*చెయ్యి|గుర్తు\s*చెయ్|గుర్తుచేయి|గుర్తుచెయ్|గుర్తు\s*పెట్టి\s*చెప్పు|రిమైండర్\s*పెట్టు|రిమైండర్|రిమైండ్\s*చెయ్|remind\s*me)/gi,' ').replace(/\s+/g,' ').trim().replace(/(అని|కి|కు)$/,'').trim();
if(!txt)txt=med?'మందులు వేసుకోవాలి':bill?'బిల్లు కట్టాలి':'గుర్తు';
if(mon||(!c&&dm)){const day=+(mon&&mon[2]||dm&&dm[1]||0);if(!day)return{say:'నెలలో ఏ తేదీకి గుర్తు చేయాలి?',pend:{pre:t+' '}};const h=c?c.h:9,m=c?c.m:0;
return{say:`సరే, ప్రతి నెల ${day}వ తేదీ ${sayTime(h,m)} గుర్తు చేస్తాను: ${txt}.`,actions:[{type:'reminder',text:txt,time:String(h).padStart(2,'0')+':'+String(m).padStart(2,'0'),repeat:'monthly',day,kind:bill?'bill':med?'med':'other'}]}}
if(!c)return{say:'ఏ టైం కి గుర్తు చేయాలి?',pend:{pre:t+' '}};const daily=c.daily;
return{say:`సరే, ${daily?'రోజూ ':c.rel?'':dayWord(c.date,now)+' '}${sayTime(c.h,c.m)} గుర్తు చేస్తాను: ${txt}.`,actions:[{type:'reminder',text:txt,time:String(c.h).padStart(2,'0')+':'+String(c.m).padStart(2,'0'),repeat:daily?'daily':'once',date:ymdS(c.date),kind:med?'med':bill?'bill':'other'}]}}
/* Money: open the UPI app; the user types the PIN */
const amt=(nl.match(/(\d+)\s*(రూపాయలు|రూపాయల|రూపాయి|రూ|rs|rupees|₹)/i)||nl.match(/₹\s*(\d+)/)||[])[1];
if(amt&&/(పంపు|పంపించు|పంపండి|ఇవ్వు|కట్టు|send|pay|పే\s*చెయ్|ట్రాన్స్ఫర్|వెయ్|వేయి)/i.test(l)){const before=n.split(/\d+\s*(రూపాయలు|రూపాయల|రూపాయి|రూ|rs|rupees)/i)[0].replace(/(ఫోన్\s*పే|గూగుల్\s*పే|పేటీఎం|phonepe|gpay|paytm)\s*(లో|ద్వారా)?/gi,' ').trim();const who=stripName(before.split(/\s+/).slice(-2).join(' '));
return{say:'',actions:[{type:'pay',to:who,amount:+amt}]}}
/* Where am I, directions, sharing location */
if(/(ఎక్కడ\s*ఉన్నా(ం|ము|ను|మ్)|ఎక్కడున్నా(ం|ము|ను|మ్)|మనం\s*ఎక్కడ|నేను\s*ఎక్కడ|నా\s*లొకేషన్|నా\s*లోకేషన్|మన\s*లొకేషన్|ఇది\s*ఏ\s*ఊరు|ఏ\s*ఊర్లో|ఏ\s*ఊరిలో|where\s*am\s*i|where\s*are\s*we|my\s*location)/i.test(l)&&!/(లొకేషన్|లోకేషన్|location)\s*(పంపు|పంపించు|షేర్|share|send)/i.test(l))return{run:'where'};
if(/(లొకేషన్|లోకేషన్|location)\s*(ని|ను)?\s*(పంపు|పంపించు|పంపండి|షేర్|share|send)/i.test(l)){const who=stripName(t.replace(/(నా|మన)?\s*(లొకేషన్|లోకేషన్|location)\s*(ని|ను)?\s*(పంపు|పంపించు|పంపండి|షేర్\s*చెయ్|షేర్|share|send)/ig,' ').replace(/\s*(కి|కు|కీ)\s*$/,'').replace(/(వాట్సాప్|whatsapp)\s*(లో)?/ig,' ').trim());return{run:'sendloc',to:who}}
if(/(దారి\s*(చూపించు|చూపు|చెప్పు|చూపించండి)|ఎలా\s*వెళ్(ళ|ల)ాలి|నావిగేట్|navigate|navigation|రూట్\s*చూపించు|మ్యాప్\s*లో\s*దారి)/i.test(l)){let d=t.replace(/(కి|కు)?\s*(దారి\s*(చూపించు|చూపు|చెప్పు|చూపించండి)|ఎలా\s*వెళ్(ళ|ల)ాలి|నావిగేట్\s*చెయ్|నావిగేట్|navigate\s*to|navigate|navigation|రూట్\s*చూపించు|మ్యాప్\s*లో\s*దారి)/ig,' ').replace(/^(మనం|నేను|మా|నాకు)\s+/,'').replace(/\s*(కి|కు|కీ|వరకు)\s*$/,'').trim();
if(d.length<2)return{say:'ఎక్కడికి వెళ్ళాలి?',pend:{post:' కి దారి చూపించు'}};return{say:`${d} కి దారి మ్యాప్స్ లో చూపిస్తున్నాను. Start నొక్కండి.`,actions:[{type:'url',url:'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(d)}]}}
/* Bills and bookings */
if(/(కరెంటు|కరెంట్|విద్యుత్|electricity|current)\s*(బిల్లు|బిల్|bill)/i.test(l))return{say:'',actions:[{type:'powerbill'}]};
if(/(గ్యాస్|gas|సిలిండర్|cylinder|lpg)/i.test(l)&&/(బుక్|book|బుకింగ్|కావాలి|అయిపోయింది|ఆర్డర్)/i.test(l))return{say:'',actions:[{type:'gasbook'}]};
if(/(రీఛార్జ్|రీచార్జ్|recharge|రిచార్జ్)/i.test(l))return{say:'రీఛార్జ్ కోసం UPI యాప్ తెరుస్తున్నాను. Recharge నొక్కి, నెంబర్, ప్లాన్ చూసుకుని, PIN మీరే టైప్ చేయండి.',actions:[{type:'payapp'}]};
if(/(రైలు|ట్రైన్|train|రైల్)\s*(టికెట్|టికెట్లు|ticket|బుక్)/i.test(l)||/(irctc|ఐఆర్సీటీసీ|ఐఆర్సిటిసి)/i.test(l)){if(X.hasKey&&/(నుండి|నుంచి|నుండీ|from|కి\s|కు\s)/.test(l))return null;return{say:'IRCTC తెరుస్తున్నాను. ఎక్కడి నుండి ఎక్కడికి, ఏ తేదీ అని నింపండి. లాగిన్, పేమెంట్, OTP మీరే చేయండి.',actions:[{type:'app',name:'irctc',web:'https://www.irctc.co.in/nget/train-search'}]}}
if(/(pnr|పీఎన్ఆర్|పిఎన్ఆర్)/i.test(l))return{say:'PNR స్టేటస్ పేజీ తెరుస్తున్నాను. PNR నెంబర్ టైప్ చేయండి.',actions:[{type:'url',url:'https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html'}]};
if(/(బస్|bus)\s*(టికెట్|ticket|బుక్)/i.test(l))return{say:'బస్ టికెట్ కోసం తెరుస్తున్నాను. సీటు ఎంచుకుని, పేమెంట్ మీరే చేయండి.',actions:[{type:'app',name:'apsrtc',alt:'redbus',web:'https://www.apsrtconline.in/'}]};
if(/(సినిమా|movie|మూవీ)\s*(టికెట్|ticket|టికెట్లు)/i.test(l))return{say:'సినిమా టికెట్ కోసం తెరుస్తున్నాను. షో, సీటు ఎంచుకుని పేమెంట్ మీరే చేయండి.',actions:[{type:'app',name:'bookmyshow',alt:'district',web:'https://in.bookmyshow.com/'}]};
if(/(ఆర్డర్|order)/i.test(l)&&/(ఫుడ్|food|తినడానికి|భోజనం|బిర్యాని|బిర్యానీ|పిజ్జా|దోశ|ఇడ్లీ|చికెన్|మీల్స్|టిఫిన్|స్విగ్గీ|జొమాటో|swiggy|zomato|పరోటా|బర్గర్|కేక్|ఫ్రైడ్ రైస్|నూడుల్స్|షవర్మా)/i.test(l)){let dish='';for(const k in DISH)if(t.includes(k))dish=DISH[k];return{say:`${dish?dish+' కోసం ':''}ఫుడ్ యాప్ తెరుస్తున్నాను. ధర, అడ్రస్ చూసుకుని ఆర్డర్, పేమెంట్ మీరే చేయండి.`,actions:[{type:'food',dish}]}}
if(/(హాస్పిటల్|ఆసుపత్రి|ఆస్పత్రి|hospital|డాక్టర్|doctor|మెడికల్\s*షాప్|మందుల\s*షాప్|pharmacy|క్లినిక్)/i.test(l)&&/(దగ్గర|దగ్గరలో|ఎక్కడ|near|చూపించు|కావాలి)/i.test(l)){const w=/(మెడికల్|మందుల|pharmacy)/i.test(l)?'medical shop':/క్లినిక్/.test(l)?'clinic':'hospital';return{say:`దగ్గరలోని ${w==='medical shop'?'మెడికల్ షాపులు':w==='clinic'?'క్లినిక్స్':'ఆసుపత్రులు'} మ్యాప్ లో చూపిస్తున్నాను.`,actions:[{type:'url',url:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(w+' near me')}]}}
if(/(పెట్రోల్\s*బంక్|petrol\s*bunk|ఏటీఎం|atm|బ్యాంక్|bank|పోలీస్\s*స్టేషన్)/i.test(l)&&/(దగ్గర|దగ్గరలో|ఎక్కడ|near|చూపించు)/i.test(l)){const w=/(పెట్రోల్|petrol)/i.test(l)?'petrol bunk':/(ఏటీఎం|atm)/i.test(l)?'atm':/పోలీస్/.test(l)?'police station':'bank';return{say:'దగ్గరలోనివి మ్యాప్ లో చూపిస్తున్నాను.',actions:[{type:'url',url:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(w+' near me')}]}}
if(/(దగ్గర\s*(లో|లోని|ల్లో)|దగ్గర్లో|దగ్గరలో|సమీపంలో|nearby|near\s*me|near\s*by)/i.test(l)&&/(ఎక్కడ|చూపించు|ఉన్నాయి|ఉందా|ఉంది|కావాలి|వెతుకు|చూడు|show|find)/i.test(l)&&!CALLW.test(l)){const q=t.replace(/(దగ్గర\s*(లో|లోని|ల్లో)|దగ్గర్లో|దగ్గరలో|సమీపంలో|nearby|near\s*me|near\s*by|మన|ఇక్కడ|ఎక్కడ\s*(ఉన్నాయి|ఉంది)|ఎక్కడ|చూపించు|ఉన్నాయి|ఉందా|ఉంది|కావాలి|వెతుకు|చూడు|show|find)/ig,' ').replace(/\s+/g,' ').trim();if(q.length>1)return{say:`దగ్గరలోని ${q} మ్యాప్స్ లో చూపిస్తున్నాను.`,actions:[{type:'url',url:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q+' near me')}]}}
/* Calls */
if(CALLW.test(l)&&!/(ఫోన్\s*పే|phone\s*pe|ఫోన్‌పే|ఫోన్\s*నంబర్|ఫోన్\s*నెంబర్|ఫోన్\s*ఓపెన్)/i.test(l)){let who=t.replace(CALLW,' ').replace(/(కి|కు)\s*$/,'').trim();
if(/^(ఒక|ఓ|ఒక్క)?\s*$/.test(who))return{say:'ఎవరికి ఫోన్ చేయాలి?',pend:{post:' కి ఫోన్ చెయ్'}};
if(/(108|అంబులెన్స్|ambulance)/i.test(who))return{say:'108 కి ఫోన్ చేస్తున్నాను.',actions:[{type:'call',to:'108'}]};
return{say:'',actions:[{type:'call',to:stripName(who)}]}}
/* WhatsApp */
if(WAW.test(l)||(MSGW.test(l)&&/(పంపు|పెట్టు|పంపించు|పంపండి|చెయ్|send)/i.test(l))){const compose=/(ఉత్తరం|లెటర్|letter|రాసి|రాయి|విషెస్|wishes|శుభాకాంక్షలు|గ్రీటింగ్|కవిత)/i.test(l);
if(compose&&X.hasKey)return null;
const parts=t.split(WAW.test(t)?WAW:MSGW);let before=(parts[0]||'').trim(),after=(parts.slice(2).join(' ')||'').trim();
after=after.replace(/^(లో|లొ|ద్వారా|లోకి|కి|కు)\s*/,'').replace(MSGW,' ').replace(new RegExp('(అని)?\\s*'+VERB+'?\\s*$'),'').replace(/\s+అని\s*$/,'').replace(/(అని)$/,'').trim();
let who=before,msg=after;const ani=before.match(/^(.*)\s+అని\s+(.+)$/);if(ani){msg=ani[1];who=ani[2]}
who=stripName(who.replace(MSGW,' '));
if(compose&&!msg&&/(పుట్టినరోజు|బర్త్\s*డే|birthday)/i.test(l))msg='పుట్టినరోజు శుభాకాంక్షలు! దేవుడు మీకు ఆయురారోగ్యాలు, సంతోషం ఇవ్వాలని కోరుకుంటున్నాను. - '+X.name;
return{say:'',actions:[{type:'whatsapp',to:who,text:msg}]}}
/* Apps */
if(OPENW.test(l)){const name=t.replace(OPENW,' ').replace(/(ని|ను|యాప్ని|యాప్ను)\s*$/,'').trim();if(name){const w=appWord(name);if(/^(పంచాంగం|జాతకం|సెట్టింగ్స్\s*చిట్టి)$/.test(name))return null;return{say:'',actions:[{type:'app',name:w,spoken:name}]}}}
/* YouTube */
if(YTW.test(l)||(MEDIA.test(l)&&PLAYV.test(l))){let q=t.replace(YTW,' ').replace(new RegExp(PLAYV.source+'\\s*$','i'),' ').replace(/(పెట్టు|ప్లే|play|వినిపించు)\s*(చెయ్|చేయి)?\s*$/i,' ').replace(/^(లో|ఒక)\s+/,'').replace(/\s+/g,' ').trim();
if(!q)return{say:'యూట్యూబ్ తెరుస్తున్నాను.',actions:[{type:'app',name:'youtube'}]};
if(/సుప్రభాతం/.test(q)&&!/వెంకటేశ్వర|venkatesw/i.test(q))q='శ్రీ వెంకటేశ్వర సుప్రభాతం';
return{say:`${q} యూట్యూబ్ లో పెడుతున్నాను.`,actions:[{type:'youtube',q}]}}
/* Weather and news */
if(/(వాతావరణం|వాతావరణము|weather|వర్షం\s*(వస్తుందా|పడుతుందా|ఉందా)|వాన\s*(వస్తుందా|పడుతుందా)|టెంపరేచర్|ఉష్ణోగ్రత|ఎండ\s*ఎలా|చలి\s*ఎలా)/i.test(l)){let place=null;for(const k in PLTE)if(t.includes(k))place=PLTE[k];return{run:'weather',place,day:/(రేపు|tomorrow)/i.test(l)?1:/ఎల్లుండి/.test(l)?2:0}}
if(/(వార్తలు|వార్త|న్యూస్|news|హెడ్\s*లైన్స్|హెడ్లైన్స్|headlines)/i.test(l)&&!/(లైవ్|live|వీడియో|ఛానల్)/i.test(l))return{run:'news',sports:/(క్రికెట్|cricket|స్పోర్ట్స్|ఆటలు)/i.test(l)};
/* Horoscope without the brain: daily readings on YouTube */
for(let i=0;i<12;i++)if(t.includes(RASI[i]+' రాశి')||t.includes(RASI[i]+'రాశి')){if(X.hasKey)return null;return{say:`${RASI[i]} రాశి ఈరోజు ఫలాలు యూట్యూబ్ లో పెడుతున్నాను.`,actions:[{type:'youtube',q:`ఈరోజు ${RASI[i]} రాశి ఫలాలు ${now.getDate()} ${['జనవరి','ఫిబ్రవరి','మార్చి','ఏప్రిల్','మే','జూన్','జూలై','ఆగస్టు','సెప్టెంబర్','అక్టోబర్','నవంబర్','డిసెంబర్'][now.getMonth()]}`}]}}
/* Amavasya and pournami */
if(/(అమావాస్య|అమవాస్య|పౌర్ణమి|పున్నమి|ఏకాదశి)/.test(l))return{run:'tithi',which:/(అమావాస్య|అమవాస్య)/.test(l)?29:/ఏకాదశి/.test(l)?10:14};
/* Shopping list and notes */
if(/(లిస్ట్|లిస్టు|జాబితా|list)/i.test(l)){if(/(చెప్పు|చదువు|చూపించు|ఏమున్నాయి|ఏముంది|read)/i.test(l))return{run:'list'};if(/(క్లియర్|తీసెయ్|ఖాళీ|clear|డిలీట్)/i.test(l))return{say:'సరుకుల లిస్ట్ ఖాళీ చేశాను.',actions:[{type:'list_clear'}]};
if(/(రాయి|రాసుకో|యాడ్|add|పెట్టు|చేర్చు|కలుపు|రాయండి)/i.test(l)){let s=t.replace(/(సరుకుల|షాపింగ్|shopping|కిరాణా)?\s*(లిస్ట్‌లో|లిస్ట్\s*లో|లిస్టులో|లిస్ట్\s*కి|జాబితాలో|లిస్ట్|లిస్టు|జాబితా|list)/gi,' ').replace(/(రాసుకో|రాయండి|రాయి|యాడ్\s*చెయ్|యాడ్\s*చేయి|యాడ్|add|పెట్టు|చేర్చు|కలుపు)\s*$/i,' ').replace(/\s+/g,' ').trim();
const items=s.split(/\s*(?:,|మరియు|ఇంకా|and|\s)\s*/).map(x=>x.trim()).filter(x=>x&&x.length>1&&!/^(లో|కి|కు)$/.test(x));if(!items.length)return{say:'ఏం రాయాలి?',pend:{pre:'లిస్ట్ లో ',post:' రాయి'}};return{say:`సరే, ${items.join(', ')} లిస్ట్ లో రాశాను.`,actions:[{type:'list_add',items}]}}}
if(/(నోట్\s*(రాసుకో|రాయి|చేసుకో|పెట్టు)|రాసి\s*పెట్టుకో|గుర్తు\s*పెట్టుకో)/i.test(l)){const s=t.replace(/(నోట్\s*(రాసుకో|రాయి|చేసుకో|పెట్టు)|రాసి\s*పెట్టుకో|గుర్తు\s*పెట్టుకో)/gi,' ').replace(/అని\s*$/,'').trim();if(!s)return{say:'ఏం రాసుకోవాలి?',pend:{pre:'నోట్ రాసుకో '}};return{say:'సరే, రాసుకున్నాను.',actions:[{type:'note',text:s}]}}
/* Health emergency */
if(/(కాపాడండి|కాపాడు|పడిపోయాను|ఛాతీ\s*నొప్పి|గుండె\s*నొప్పి|ఊపిరి\s*ఆడట్లేదు|ఊపిరి\s*ఆడటం\s*లేదు|స్పృహ|సహాయం\s*కావాలి|help\s*me|హెల్ప్)/i.test(l))return{say:'భయపడకండి. 108 అంబులెన్స్ కి ఇప్పుడే ఫోన్ చేయనా?',actions:[{type:'help'}],confirm:{say:'108 కి ఫోన్ చేస్తున్నాను.',actions:[{type:'call',to:'108'}]}};
/* Stories: a few short ones built in, so they work without internet or a key */
if(/(కథ|కధ|story)/i.test(l)&&!/(బుర్రకథ|బుర్ర\s*కథ|వీడియో|యూట్యూబ్|youtube|పాట)/i.test(l)&&(!X.hasKey||/^(\s*(ఒక|ఏదైనా|మంచి|చిన్న|పిల్లలకి|పిల్లల)?\s*(కథ|కధ)\s*(ఒకటి)?\s*(చెప్పు|చెప్పండి|చెప్పవా)?\s*)$/.test(l))){
const ST=['దాహంతో ఉన్న కాకి. ఒక వేసవి రోజు ఒక కాకికి చాలా దాహం వేసింది. ఒక కుండలో కొంచెమే నీళ్ళు కనిపించాయి, ముక్కు అందలేదు. కాకి ఆలోచించి, చిన్న చిన్న రాళ్ళు ఒక్కొక్కటి కుండలో వేసింది. నీళ్ళు పైకి వచ్చాయి, కాకి తృప్తిగా తాగింది. నీతి: ఆలోచిస్తే ఏ కష్టానికైనా దారి దొరుకుతుంది.',
'సింహం, ఎలుక. ఒక సింహం నిద్రపోతుంటే ఒక ఎలుక దాని మీద ఎక్కి ఆడింది. సింహం పట్టుకుంది, ఎలుక వదిలేయమని వేడుకుంది, ఎప్పుడైనా సహాయం చేస్తానంది. సింహం నవ్వి వదిలేసింది. కొన్ని రోజుల తర్వాత సింహం వేటగాడి వలలో చిక్కుకుంది. ఎలుక వచ్చి వల తాళ్ళు కొరికి సింహాన్ని విడిపించింది. నీతి: చిన్నవాళ్ళని చులకన చేయకూడదు.',
'కుందేలు, తాబేలు. కుందేలు తాను వేగంగా పరిగెత్తుతానని గర్వపడింది. తాబేలు పందెం వేద్దామంది. కుందేలు చాలా ముందుకు వెళ్ళి, సమయం ఉందని చెట్టు కింద నిద్రపోయింది. తాబేలు ఆగకుండా నెమ్మదిగా నడిచి ముందుగా గమ్యం చేరింది. నీతి: నెమ్మదిగా అయినా పట్టుదలతో చేసేవాళ్ళే గెలుస్తారు.',
'బంగారు గుడ్డు పెట్టే బాతు. ఒక రైతు దగ్గర రోజూ ఒక బంగారు గుడ్డు పెట్టే బాతు ఉండేది. రైతుకి అత్యాశ పుట్టింది. బాతు కడుపులో గుడ్లన్నీ ఒకేసారి తీసుకుందామని దాన్ని కోశాడు. లోపల ఏమీ లేదు, బాతు కూడా పోయింది. నీతి: అత్యాశ ఉన్నదాన్ని కూడా పోగొడుతుంది.',
'ఐకమత్యమే బలం. ఒక ముసలి రైతు తన నలుగురు కొడుకులు ఎప్పుడూ గొడవ పడటం చూసి బాధపడ్డాడు. ఒక కట్టె కట్ట ఇచ్చి విరగ్గొట్టమన్నాడు, ఎవరూ విరగ్గొట్టలేకపోయారు. తర్వాత ఒక్కొక్క కట్టె ఇస్తే సులువుగా విరిచేశారు. కలిసి ఉంటే మిమ్మల్ని ఎవరూ ఓడించలేరు అన్నాడు తండ్రి. నీతి: ఐకమత్యమే మహాబలం.'];
const i=(now.getMinutes()+now.getSeconds())%ST.length;return{say:'సరే, ఒక కథ చెబుతాను. '+ST[i],mood:'happy'}}
if(X.lesson&&X.hasKey)return{run:'lesson',more:t};
return null}
//#PURE-END

/* ---------- Bridge: Android talks back to the page ---------- */
let NSPK=null,FOLLOW=0,AWT=0,PEND=null,CONFIRM=null,CHOICE=null,LAUNCH=[],INREPLY=false,RSAY=null,KEYTOLD=false,LF={},CONTACTS=null,APPLIST=null,MICST='';
window.chittiSpoke=()=>{clearTimeout(SPKT);const f=NSPK;NSPK=null;f&&f()};
let SPKT=0,SPKN=0;
/* Chitti speaks with the phone's voice and the same words show on screen. If the phone's voice never reports back, Chitti does not get stuck. */
function natSpeak(t,after){SPEAK=true;face('talk');const my=++SPKN;const sd=$('#said');if(sd&&!sd.textContent.includes(t.slice(0,40)))sd.textContent=t;console.log('SAY: '+t);
NSPK=()=>{if(my!==SPKN)return;SPEAK=false;if($('#face').dataset.s==='talk')face('idle');after&&after()};
clearTimeout(SPKT);SPKT=setTimeout(()=>{if(my===SPKN&&SPEAK){console.log('speak watchdog');window.chittiSpoke()}},Math.min(30000,3000+t.length*120));
try{Android.speak(t.replace(/[*_#>`•]/g,' '),+S.rate||1)}catch(e){window.chittiSpoke()}}
if(window.Android&&!S.v12){S.v12=1;S.listen=false;S.hello12=1;try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
if(window.Android&&!S.v14){S.v14=1;S.listen=true;delete S.hello12;S.hello14=1;try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}}
const MICR={audio:'మైక్ ని వేరే యాప్ వాడుతోంది (ఫోన్ కాల్ లేదా వాయిస్ కాల్). అది ఆపితే మళ్ళీ వింటాను.',busy:'మైక్ బిజీగా ఉంది. కొంచెం ఆగి మళ్ళీ వింటాను.',net:'ఇంటర్నెట్ లేదు. తెలుగు వినడానికి ఇంటర్నెట్ కావాలి.',lang:'ఈ ఫోన్ వాయిస్ సర్వీస్ కి తెలుగు రాదు.',none:'ఈ ఫోన్ లో వాయిస్ వినే సర్వీస్ లేదు. Google యాప్ వేయండి.'};
const micReason=e=>MICR[e]||('మైక్ సరిగా తెరుచుకోలేదు (కోడ్ '+e.replace(/\D/g,'')+'). మళ్ళీ ప్రయత్నిస్తున్నాను.');
let MICBAD=false,TAPMISS=0;
function micState(kind,text){let el=$('#micState');if(!el){el=document.createElement('div');el.id='micState';const h=$('#heard');h&&h.parentNode.insertBefore(el,h)}
el.className='ms '+kind;el.textContent=text}
window.chittiMic=st=>{MICST=st;const h=$('#micHint');if(!h)return;
if(st==='listening'||st==='hearing'){MICBAD=false;$('#mic').classList.add('on');micState('on',st==='hearing'?'● మాట వినపడుతోంది…':'● వింటోంది');if(!SPEAK&&!BUSY&&(AWAIT||Date.now()<FOLLOW||PEND||CONFIRM||CHOICE))face('listen');h.textContent=AWAIT||Date.now()<FOLLOW?'వింటున్నాను… చెప్పండి':'“హాయ్ చిట్టి” అని పిలవండి. వింటూనే ఉన్నాను.'}
else if(st==='thinking'){micState('on','● విన్నది అర్థం చేసుకుంటోంది…')}
else if(st==='wake'){MICBAD=false;$('#mic').classList.add('on');micState('on','● “హాయ్ చిట్టి” అనండి, వింటున్నాను');if(!SPEAK&&!BUSY&&$('#face').dataset.s==='listen'&&!AWAIT)face('idle');if(!AWAIT)h.textContent='“హాయ్ చిట్టి” అని పిలవండి. మొహం మీద నొక్కినా వింటాను.'}
else if(st==='nomatch'){AWAIT=false;micState('on','● మాట వినిపించలేదు');h.textContent='మాట వినిపించలేదు. మళ్ళీ “హాయ్ చిట్టి” అనండి.';if($('#face').dataset.s==='listen')face('idle')}
else if(st==='loading'){micState('off','○ చిట్టి చెవులు సిద్ధం అవుతున్నాయి… (మొదటిసారి కొన్ని సెకన్లు)')}
else if(st==='dialog'){micState('on','● Google మైక్ లో చెప్పండి…');h.textContent='తెరపై వచ్చిన Google మైక్ లో చెప్పండి.'}
else if(st.startsWith('error:')){$('#mic').classList.remove('on');let e=st.slice(6);
if(e==='perm'){micState('err','○ మైక్ అనుమతి లేదు');h.textContent='మైక్ అనుమతి లేదు. మైక్ బటన్ నొక్కి Allow నొక్కండి.';if(!micWarn.p){micWarn.p=1;$('#acts').innerHTML=permCard()}return}
if(e.startsWith('stuck:')){MICBAD=true;e=e.slice(6);micState('err','○ వినడం ఆగింది');h.textContent=micReason(e).replace(/ మళ్ళీ ప్రయత్నిస్తున్నాను\.| మళ్ళీ వింటాను\.| అది ఆపితే మళ్ళీ వింటాను\./,'')+' చిట్టి మొహం నొక్కితే Google మైక్ తో వింటాను.';if($('#face').dataset.s==='listen')face('idle');return}
micState('err','○ '+micReason(e));h.textContent=micReason(e);
if(e==='lang'&&!micWarn.l){micWarn.l=1;$('#acts').innerHTML=`<div class="card"><h3>తెలుగు వినడానికి Google యాప్ కావాలి</h3><p>Play Store లో “Google” యాప్ అప్‌డేట్ చేయండి. తర్వాత ఫోన్ Settings › Languages › Voice input లో తెలుగు ఎంచుకోండి.</p><div class="row"><a class="btn p" href="market://details?id=com.google.android.googlequicksearchbox">Update Google app</a></div></div>`}}
else{$('#mic').classList.remove('on');micState('off',S.listen?'○ ఒక్క క్షణం… మళ్ళీ వింటుంది':'○ మాట్లాడాలంటే మొహం నొక్కండి');if($('#face').dataset.s==='listen'&&!AWAIT)face('idle')}};
const micWarn={};
window.chittiWoke=()=>{console.log('WOKE');stopTalk();AWAIT=true;AWT=Date.now()+12000;face('listen');$('#heard').textContent='విన్నది: హాయ్ చిట్టి';$('#micHint').textContent='చెప్పండి… వింటున్నాను';speak('చెప్పండి')};
window.chittiEar=st=>{console.log('EAR '+st);if(st==='fail'&&S.listen)$('#micHint').textContent='ఫోన్ లోపలి వినే ఇంజిన్ తెరుచుకోలేదు. Google తో వింటాను.'};
window.chittiHeard=(text,fin,direct)=>{if(fin)text=offFix(text);$('#heard').textContent='విన్నది: '+text;if(fin)console.log('HEARD: '+text);if(fin){TAPMISS=0;if(direct){AWAIT=true;AWT=Date.now()+5000}onFinal(text)}};
const GQ={};let GID=0;
window.chittiGem=(id,ok,text)=>{const p=GQ[id];if(!p)return;delete GQ[id];ok?p.res({text}):p.rej({code:text})};
window.chittiHttp=(id,ok,text)=>{const p=GQ[id];if(!p)return;delete GQ[id];ok?p.res(text):p.rej({code:'net'})};
const hget=url=>new Promise((res,rej)=>{const id=++GID;GQ[id]={res,rej};Android.httpGet(id,url)});
const b64=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result).split(',')[1]);r.onerror=rej;r.readAsDataURL(blob)});
async function gemini(input,opts){if(!S.gkey)throw{code:'no_key'};const imgs=[];for(const b of (opts&&opts.images)||[])imgs.push(await b64(b));
return new Promise((res,rej)=>{const id=++GID;GQ[id]={res,rej};Android.gemini(id,S.gkey,String(input),JSON.stringify(imgs))})}
gemini.limits=async()=>({images:true});
window.chittiPerms=p=>{PERMS=p;window.robotRefresh&&robotRefresh();if(p.mic){const c=$('#acts [data-a=perm]');if(c){const k=c.closest('.card');k&&k.remove()}}
if(p.mic&&S.listen)Android.listenLoop(true);else if(!S.listen){Android.listenLoop(false);micState('off','○ మాట్లాడాలంటే మొహం నొక్కండి')}};
let PERMS={},PICK=null;
window.chittiPicked=(name,num)=>{const p=PICK;PICK=null;if(!p)return;if(!dig(num)){speak('సరే, ఎవరూ ఎంచుకోలేదు.');return}
const spoken=stripName(p.q)||name;S.family=S.family.filter(f=>dig(f.phone).slice(-10)!==dig(num).slice(-10));S.family.push({name:spoken,rel:'',phone:num,alias:name,photo:''});save();
INREPLY=true;LAUNCH=[];RSAY=null;p.go({n:spoken,p:num});INREPLY=false;const L=LAUNCH;LAUNCH=[];const say=(RSAY||'సరే.')+` ${plain(spoken)} గారిని గుర్తుపెట్టుకున్నాను.`;$('#said').textContent=say;speak(say,()=>L.forEach(f=>f()))};
window.chittiTts=st=>{TTSST=st;if(st==='missing'&&!micWarn.t){micWarn.t=1;$('#acts').innerHTML=`<div class="card"><h3>తెలుగు గొంతు డౌన్‌లోడ్ కావాలి</h3><p>చిట్టి తెలుగులో మాట్లాడాలంటే ఫోన్ లో తెలుగు గొంతు ఉండాలి. కింద బటన్ నొక్కి “Telugu (India)” డౌన్‌లోడ్ చేయండి. ఒక్కసారే.</p><div class="row"><button class="btn p" data-a="ttsGet">Download Telugu voice</button></div></div>`}};
let TTSST='';
window.chittiRemind=(msg,kind)=>{if(Date.now()-(LF[msg]||0)<120000)return;LF[msg]=Date.now();beep();face('alert');reply({say:msg,actions:kind==='alarm'?[{type:'youtube',q:'శ్రీ వెంకటేశ్వర సుప్రభాతం'}]:kind==='bill'?[{type:'powerbill'}]:[]},'')};
window.chittiBack=()=>{if(document.body.classList.contains('robot')){document.body.classList.remove('robot');Android.fullscreen(false);return true}if($('#sheet').classList.contains('open')){A.back();return true}return false};
const permCard=()=>`<div class="card"><h3>చిట్టికి అనుమతులు కావాలి</h3><p><b>మైక్:</b> మీ మాట వినడానికి. <b>నోటిఫికేషన్లు:</b> మందులు, బిల్లుల గుర్తులకి. ఇంకేమీ అడగను.</p><p class="note">ఇవి ఈ ఫోన్ లోనే ఉంటాయి. ఎవరికీ పంపను.</p><div class="row"><button class="btn p big" data-a="perm">అనుమతులు ఇవ్వండి</button><button class="btn" data-a="appSet">Phone settings</button></div></div>`;

/* ---------- Doing things on the phone ---------- */
function later(f){if(INREPLY)LAUNCH.push(f);else f()}
function contacts(){if(CONTACTS)return CONTACTS;try{const j=JSON.parse(Android.contacts());if(j)CONTACTS=j;return j}catch(e){return null}}
function apps(){if(APPLIST)return APPLIST;try{APPLIST=JSON.parse(Android.apps())}catch(e){APPLIST=[]}return APPLIST}
function payApp(){for(const p of PAYAPPS)if(apps().some(a=>a.p===p))return p;return null}
function openApp(pkg){return Android.openPkg(pkg)}
/** Find people by spoken name: family saved in Chitti first, then phone contacts. */
function findPeople(q){q=String(q||'').trim();if(!q)return{list:[],need:false};if(dig(q).length>=3&&dig(q).length===q.replace(/\s/g,'').length)return{list:[{n:q,p:q}],need:false};
const fam=S.family.filter(f=>f.phone).map(f=>({n:f.name,p:f.phone,r:f.rel||'',a:f.alias||''}));const fm=fam.filter(f=>nameScore(q,f.n)>=.8||(f.a&&nameScore(q,f.a)>=.85)||(f.r&&nameScore(q,f.r)>=.9)||(f.r&&stripName(q)===f.r));if(fm.length)return{list:fm,need:false};
const c=contacts();if(!c)return{list:[],need:true};return{list:bestMatches(q,c,x=>x.n).slice(0,4),need:false}}
const plain=s=>String(s||'').replace(/[^\p{L}\p{M}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
function pickOne(q,verb,go){const r=findPeople(q);
if(r.need){PICK={q,go,verb};RSAY=`${plain(q)} ఎవరో కాంటాక్ట్స్ లో ఒక్కసారి నొక్కి చూపించండి. తర్వాత నుండి పేరు చెబితే చాలు.`;later(()=>Android.pickContact());return''}
if(!r.list.length){RSAY=`కాంటాక్ట్స్ లో ${q} దొరకలేదు. పూర్తి పేరు చెప్పండి.`;return''}
const uniq=[];for(const x of r.list)if(!uniq.some(u=>dig(u.p).slice(-10)===dig(x.p).slice(-10)))uniq.push(x);
if(uniq.length===1){go(uniq[0]);return`<div class="card"><h3>${esc(verb)}: ${esc(uniq[0].n)}</h3><p class="note">${esc(uniq[0].p)}</p></div>`}
CHOICE={list:uniq,go};RSAY=`${uniq.map(x=>plain(x.n)).join(', లేదా ')}. ఎవరికి?`;
return`<div class="card"><h3>${esc(verb)}: ఎవరు?</h3><div class="row">${uniq.map((x,i)=>`<button class="btn" data-a="choose" data-i="${i}">${esc(x.n)}</button>`).join('')}</div></div>`}
function natAct(a){const t=a.type;
if(t==='stop'){QZ=null;LESSON=null;later(()=>{});return''}
if(t==='hwcam'){RSAY='సరే, కెమెరా తెరుస్తున్నాను.';later(()=>hwCam());return''}
if(t==='call'){const to=String(a.to||'');if(/^(108|100|101|112|181|1098|1930)$/.test(dig(to))&&dig(to).length<=4){RSAY=`${dig(to)} డయల్ చేశాను. పచ్చ కాల్ బటన్ నొక్కండి.`;later(()=>Android.call(dig(to)));return`<div class="card"><h3>Calling ${esc(dig(to))}</h3></div>`}
return pickOne(to,'Call',x=>{if(!RSAY)RSAY=`${plain(x.n)} గారి నెంబర్ డయల్ చేశాను. పచ్చ కాల్ బటన్ నొక్కండి.`;later(()=>Android.call(x.p))})}
if(t==='whatsapp'){const txt=String(a.text||'');const go=x=>{if(!RSAY)RSAY=txt?`${plain(x.n)} గారికి వాట్సాప్ మెసేజ్ సిద్ధం చేశాను. పంపు బటన్ మీరే నొక్కండి.`:`${plain(x.n)} గారి వాట్సాప్ తెరుస్తున్నాను.`;later(()=>Android.openUrl(wa(x.p,txt)))};
if(!a.to){RSAY='వాట్సాప్ తెరుస్తున్నాను. ఎవరికి పంపాలో ఎంచుకోండి.';later(()=>Android.openUrl(wa('',txt)));return txt?`<div class="card"><h3>WhatsApp message</h3><pre>${esc(txt)}</pre></div>`:''}
const h=pickOne(a.to,'WhatsApp',go);return h+(txt?`<div class="card"><pre>${esc(txt)}</pre><div class="row"><button class="btn" data-a="copy" data-t="${esc(txt)}">Copy</button></div></div>`:'')}
if(t==='youtube'){later(()=>Android.youtube(String(a.q||'')));return`<div class="card"><h3>YouTube: ${esc(a.q)}</h3><div class="row">${A_(YT(a.q),'Open again','p')}</div></div>`}
if(t==='search'){later(()=>Android.openUrl(G(a.q)));return`<div class="card"><h3>Google: ${esc(a.q)}</h3></div>`}
if(t==='url'){later(()=>Android.openUrl(a.url));return''}
if(t==='maps'){later(()=>Android.openUrl(MAP(a.q)));return''}
if(t==='news'){REPLYRUN='news';return''}
if(t==='app'){const ap=apps();let f=appFind(a.name,ap)||(a.alt&&appFind(a.alt,ap));
if(f){if(!RSAY)RSAY=`${f.l} తెరుస్తున్నాను.`;later(()=>openApp(f.p));return''}
if(a.web){later(()=>Android.openUrl(a.web));return''}
if(PKG[a.name]){if(!RSAY)RSAY=`${a.spoken||a.name} యాప్ ఈ ఫోన్ లో లేదు. Play Store లో చూపిస్తున్నాను.`;later(()=>Android.openUrl('market://details?id='+PKG[a.name]));return''}
RSAY=`${a.spoken||a.name} అనే యాప్ ఈ ఫోన్ లో దొరకలేదు.`;return''}
if(t==='alarm'){const ok=Android.setAlarm(+a.h,+a.m,String(a.label||'Chitti'),!!a.daily);if(!ok)RSAY='ఫోన్ క్లాక్ యాప్ అలారం తీసుకోలేదు. క్లాక్ తెరుస్తున్నాను.';
addRem({text:a.label==='సుప్రభాతం'?'సుప్రభాతం':'అలారం',time:String(a.h).padStart(2,'0')+':'+String(a.m).padStart(2,'0'),repeat:a.daily?'daily':'once',date:a.date,kind:'alarm',noNotify:true});
if(!ok)later(()=>Android.showAlarms());return`<div class="card"><h3>Alarm ${esc(hm(new Date(2000,0,1,+a.h,+a.m)))}${a.daily?' every day':''}</h3><p class="note">Set in your phone’s Clock app. It rings even when Chitti is closed.</p><div class="row"><button class="btn" data-a="alarms">See alarms</button></div></div>`}
if(t==='timer'){const ok=Android.setTimer(+a.seconds||60,String(a.label||'Chitti'));if(!ok){startTimer(+a.seconds||60,a.label||'టైమర్')}return`<div class="card"><h3>Timer: ${Math.round((+a.seconds||60)/60)} min</h3><p class="note">${ok?'Running in your phone’s Clock app.':'Runs while Chitti is open.'}</p></div>`}
if(t==='reminder'){const r=addRem(a);if(!r){RSAY='టైం అర్థం కాలేదు. మళ్ళీ చెప్పండి.';return''}if(r.repeat==='daily'){const [hh,mm]=r.time.split(':').map(Number);if(Android.setAlarm(hh,mm,String(r.text).slice(0,40),true)){r.clock=true;save();return`<div class="card"><h3>Every day ${esc(hm(new Date(2000,0,1,hh,mm)))}: ${esc(r.text)}</h3><p class="note">Set as a daily alarm in your phone’s Clock app, so it rings even when Chitti is closed.</p></div>`}}if(PERMS&&PERMS.notify===false)later(()=>Android.askPerms());return`<div class="card"><h3>Reminder: ${esc(r.text)}</h3><p class="note">${esc(remWhen(r))}. The phone rings a notification even when Chitti is closed.</p><div class="row"><button class="btn" data-a="open" data-s="reminders">All reminders</button></div></div>`}
if(t==='torch'){Android.torch(!!a.on);return''}
if(t==='volume'){Android.volume(String(a.dir||'up'));return''}
if(t==='battery'){const b=Android.battery();RSAY=b>=0?`బ్యాటరీ ${b} శాతం ఉంది.${b<20?' ఛార్జింగ్ పెట్టండి.':''}`:'బ్యాటరీ తెలియలేదు.';return''}
if(t==='alarms'){later(()=>Android.showAlarms());return''}
if(t==='list_clear'){S.list=[];save();return''}
if(t==='payapp'){const p=payApp();if(p)later(()=>openApp(p));else{RSAY='ఫోన్ లో PhonePe, Google Pay, Paytm ఏదీ లేదు.';}return''}
if(t==='pay'){const p=payApp();const go=x=>{Android.copy(dig(x.p).slice(-10));if(!RSAY)RSAY=`${plain(x.n)} గారికి ${a.amount} రూపాయలు. ${p?'UPI యాప్ తెరుస్తున్నాను. నెంబర్ కాపీ చేశాను, పేస్ట్ చేసి, పేరు చూసుకుని, PIN మీరే టైప్ చేయండి.':'ఫోన్ లో UPI యాప్ లేదు.'}`;if(p)later(()=>openApp(p))};
if(!a.to){RSAY=`${a.amount} రూపాయలు పంపడానికి UPI యాప్ తెరుస్తున్నాను. PIN మీరే టైప్ చేయండి.`;if(p)later(()=>openApp(p));return''}
return pickOne(a.to,'Pay ₹'+a.amount,go)}
if(t==='powerbill'){const b=S.bill;if(!b.sc){RSAY='మీ కరెంటు సర్వీస్ నెంబర్ చెప్పండి. ఒక్కసారి చెబితే గుర్తు పెట్టుకుంటాను.';PEND={save:'sc'};return''}
Android.copy(b.sc);const p=payApp();RSAY=`సర్వీస్ నెంబర్ ${b.sc.split('').join(' ')} కాపీ చేశాను. ${p?'UPI యాప్ తెరుస్తున్నాను. Electricity నొక్కి, '+b.disc+' ఎంచుకుని, నెంబర్ పేస్ట్ చేయండి. బిల్లు చూసి PIN మీరే టైప్ చేయండి.':'ఫోన్ లో UPI యాప్ లేదు.'}`;if(p)later(()=>openApp(p));
return`<div class="card"><h3>Electricity bill</h3><p>${esc(b.disc)} · Service no. <b>${esc(b.sc)}</b> (copied)</p></div>`}
if(t==='gasbook'){const g=S.gas;const m=`Gas cylinder booking. Consumer no: ${g.cons||''}. Name: ${S.name}`;
if(!g.cons){RSAY='మీ గ్యాస్ కన్స్యూమర్ నెంబర్ చెప్పండి. ఒక్కసారి చెబితే గుర్తు పెట్టుకుంటాను.';PEND={save:'gas'};return''}
if(dig(g.to)){RSAY='గ్యాస్ బుకింగ్ మెసేజ్ వాట్సాప్ లో సిద్ధం చేశాను. పంపు బటన్ మీరే నొక్కండి.';later(()=>Android.openUrl(wa(g.to,m)));return''}
Android.copy(g.cons);const p=payApp();RSAY=`కన్స్యూమర్ నెంబర్ కాపీ చేశాను. ${p?'UPI యాప్ తెరుస్తున్నాను. Book Cylinder లేదా LPG నొక్కి, నెంబర్ పేస్ట్ చేయండి.':''}`;if(p)later(()=>openApp(p));return''}
if(t==='food'){const d=a.dish||'';const sw=apps().find(x=>x.p===PKG.swiggy),zo=apps().find(x=>x.p===PKG.zomato);
if(sw){later(()=>d?Android.openUrl('https://www.swiggy.com/search?query='+enc(d)):openApp(sw.p))}else if(zo){later(()=>openApp(zo.p))}else later(()=>Android.openUrl('https://www.swiggy.com/search?query='+enc(d)));return''}
return undefined}
/* Things that need a quick look on the internet, without the brain */
const WCODE=c=>c===0?'ఆకాశం నిర్మలంగా ఉంది':c<=3?'కొంచెం మేఘాలు ఉన్నాయి':c<=48?'పొగమంచు ఉంది':c<=57?'చిరుజల్లులు':c<=67?'వర్షం':c<=77?'మంచు':c<=82?'జల్లులు పడొచ్చు':'ఉరుములతో వర్షం';
async function runTask(r){const now=new Date();
if(r.run==='weather'){const k=r.place||S.place;let [nm2,la,lo]=PL[k]||pl();let gname='';if(!r.place){const g=await locGet(8000);if(g&&!g.err&&g.lat){la=g.lat;lo=g.lon;gname=g.town||g.sub||g.district||''}}const j=JSON.parse(await hget(`https://api.open-meteo.com/v1/forecast?latitude=${la}&longitude=${lo}&current=temperature_2m,weather_code,relative_humidity_2m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max,weather_code&timezone=Asia%2FKolkata&forecast_days=3`));
const d=j.daily,i=r.day||0,tn=gname||Object.keys(PLTE).find(x=>PLTE[x]===k)||nm2;const rain=d.precipitation_probability_max[i];
let say=i===0?`ఇప్పుడు ${tn} లో ${Math.round(j.current.temperature_2m)} డిగ్రీలు, ${WCODE(j.current.weather_code)}. ఈరోజు ఎక్కువ ${Math.round(d.temperature_2m_max[0])}, తక్కువ ${Math.round(d.temperature_2m_min[0])} డిగ్రీలు.`:`${i===1?'రేపు':'ఎల్లుండి'} ${tn} లో ఎక్కువ ${Math.round(d.temperature_2m_max[i])}, తక్కువ ${Math.round(d.temperature_2m_min[i])} డిగ్రీలు, ${WCODE(d.weather_code[i])}.`;
say+=` వర్షం అవకాశం ${rain} శాతం.${rain>=60?' గొడుగు తీసుకెళ్లండి.':''}`;return{say,rain}}
if(r.run==='news'){const x=await hget(r.sports?'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=te&gl=IN&ceid=IN:te':'https://news.google.com/rss?hl=te&gl=IN&ceid=IN:te');const doc=new DOMParser().parseFromString(x,'text/xml');
const items=[...doc.querySelectorAll('item')].slice(0,6).map(it=>({t:(it.querySelector('title')||{}).textContent||'',l:(it.querySelector('link')||{}).textContent||''})).map(o=>({t:o.t.replace(/\s+-\s+[^-]+$/,'').trim(),l:o.l})).filter(o=>o.t);
if(!items.length)return{say:'ఇప్పుడు వార్తలు అందలేదు.'};return{say:'ముఖ్య వార్తలు. '+items.slice(0,5).map((o,i)=>(i+1)+'. '+o.t).join('. ')+'.',show:items.map((o,i)=>(i+1)+'. '+o.t).join('\n')}}
if(r.run==='list'){return{say:S.list.length?`లిస్ట్ లో ఉన్నవి: ${S.list.join(', ')}.`:'లిస్ట్ ఖాళీగా ఉంది.',actions:S.list.length&&S.shopNo?[]:[]}}
if(r.run==='tithi'){const nmT={29:'అమావాస్య',14:'పౌర్ణమి',10:'ఏకాదశి'}[r.which];for(let i=0;i<40;i++){const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()+i,12);const p=panch(d);const ti=at(p.rise).ti;if(ti===r.which||(r.which===10&&ti===25)){return{say:`తర్వాతి ${nmT} ${dayWord(d,now)==='ఈరోజు'?'ఈరోజే':''} ${d.getDate()} ${MO[d.getMonth()]}, ${WD[d.getDay()]}.`}}}return{say:'తెలియలేదు.'}}
if(r.run==='where'){const g=await locGet(70000);if(g.err)return{say:locErr(g.err)};const parts=[g.sub,g.town,g.district].filter((x,i,a)=>x&&a.indexOf(x)===i);const nm=parts.join(', ');
return{say:nm?`మనం ఇప్పుడు ${nm} దగ్గర ఉన్నాం.${g.state?' '+g.state+'.':''}`:'మన స్థానం దొరికింది, కానీ ఊరి పేరు తెలియలేదు. ఇంటర్నెట్ ఆన్ చేసి మళ్ళీ అడగండి.',show:`${g.line||nm}\n${(+g.lat).toFixed(5)}, ${(+g.lon).toFixed(5)}`}}
if(r.run==='sendloc'){const g=await locGet(70000);if(g.err)return{say:locErr(g.err)};const u=`https://maps.google.com/?q=${(+g.lat).toFixed(6)},${(+g.lon).toFixed(6)}`;return{say:'',actions:[{type:'whatsapp',to:r.to||'',text:`నేను ఇక్కడ ఉన్నాను: ${u}`}]}}
if(r.run==='home')return homeRun(r);
if(r.run==='dock'){const ip=homeIp();if(!ip)return{say:'నాకు ఇంకా చక్రాలు, ఛార్జింగ్ డాక్ కలపలేదు. అవి కలిపాక నేనే వెళ్తాను. ఇప్పటికి ఛార్జర్ పెట్టండి.'};const x=await lan(`http://${ip}/dock`);if(x.ok){DOCKED=true;return{say:'ఛార్జింగ్‌కి వెళ్తున్నాను.'}}return{say:'రోబో బాడీకి అందలేదు. రోబో ఆన్‌లో ఉందా, ఫోన్ అదే Wi-Fi లో ఉందా చూడండి. ఇప్పటికి ఛార్జర్ పెట్టండి.'}}
if(r.run==='lesson'){if(!LESSON||r.topic)LESSON={topic:r.topic||'',h:[]};LESSON.t=Date.now();const k=S.kids||{};LESSON.h.push('Child: '+(r.more||r.topic||''));
const a=await ask(`You are Chitti, a kind and patient Telugu teacher for ${k.name||'a school child'}${k.cls?', class '+k.cls:''}. The child asked to learn: "${LESSON.topic}". Teach it step by step like a good village school teacher. Each turn explain ONE small part in 2-3 short, simple Telugu sentences with an everyday example from village life, then ask ONE small question to check she understood. When she answers, praise a right answer or gently explain a wrong one, then go to the next part. After 4 to 6 parts, sum up in two sentences, set "done": true and do not ask more. If you are not sure of a fact, say so and tell her to ask her parents or teacher. Never scold. Plain words only, no markdown.\nConversation so far:\n${LESSON.h.slice(-12).join('\n')}\nReply with ONLY JSON {"say":"<spoken Telugu>","show":"<short notes of this part>","done":false}`);
LESSON.h.push('Chitti: '+(a.say||''));LESSON.t=Date.now();if(a.done)LESSON=null;return{say:a.say||'',show:a.show||'',follow:!a.done,mood:'happy'}}
return{say:'సరే.'}}
let REPLYRUN=null;
function natMic(){stopTalk();if(PERMS&&PERMS.mic===false){Android.askPerms();return}AWAIT=true;AWT=Date.now()+12000;face('listen');$('#micHint').textContent='వింటున్నాను… చెప్పండి';
Android.listenTap()}
function natStart(){if(S.first){S.first=false;save();$('#acts').innerHTML=permCard();speak(`నమస్తే ${S.name} గారు! నేను చిట్టి. మీ మాట వినడానికి, ఫోన్లు చేయడానికి అనుమతులు అడుగుతాను. Allow నొక్కండి. తర్వాత హాయ్ చిట్టి అని పిలిస్తే చాలు.`,()=>Android.askPerms());return}
if(S.hello14){delete S.hello14;save();setTimeout(()=>speak('నమస్తే '+S.name+' గారు! ఇప్పుడు హాయ్ చిట్టి అని పిలిస్తే చాలు, వెంటనే వింటాను. ఇంటర్నెట్ లేకపోయినా వింటాను.'),800)}
Android.askPerms();Android.listenLoop(!!S.listen);if(!TICK){TICK=setInterval(natTick,60000);setTimeout(natTick,20000)}}
const ORD=[/(మొదటి|ఒకటో|ఫస్ట్|first|1)/i,/(రెండో|రెండవ|సెకండ్|second|2)/i,/(మూడో|మూడవ|థర్డ్|third|3)/i,/(నాలుగో|నాలుగవ|4)/i];
let LASTV=0;
function natHeard(text){LASTV=Date.now();const m=text.match(wake);
if(m){const rest=text.slice(m.index+m[0].length).replace(/^[\s,.!]+/,'');if(rest.replace(/[^\p{L}\p{N}]/gu,'').length>1){AWAIT=false;natGo(rest)}else{stopTalk();AWAIT=true;AWT=Date.now()+12000;speak('చెప్పండి '+S.name+' గారు!',()=>{AWAIT=true;AWT=Date.now()+10000})}return}
const live=(AWAIT&&Date.now()<AWT)||Date.now()<FOLLOW||PEND||CONFIRM||CHOICE;
if(live){AWAIT=false;FOLLOW=0;natGo(text);return}
$('#heard').textContent='విన్నది: '+text+'  (“హాయ్ చిట్టి” అని పిలిస్తేనే చేస్తాను)'}
function natGo(text){const t=text.trim();
if(CHOICE){const c=CHOICE;CHOICE=null;if(NO.test(t)){reply({say:'సరే, వద్దు.',nofollow:true},t);return}
let x=null;ORD.forEach((re,i)=>{if(!x&&re.test(t)&&c.list[i])x=c.list[i]});if(!x){const b=bestMatches(t,c.list,y=>y.n);if(b.length===1)x=b[0];else if(b.length)x=b[0]}
if(!x){CHOICE=c;reply({say:'అర్థం కాలేదు. '+c.list.map(y=>plain(y.n)).join(', లేదా ')+'?'},t);return}
INREPLY=true;LAUNCH=[];RSAY=null;c.go(x);INREPLY=false;const L=LAUNCH;LAUNCH=[];$('#said').textContent=RSAY||'సరే.';speak(RSAY||'సరే.',()=>L.forEach(f=>f()));return}
if(CONFIRM){const c=CONFIRM;CONFIRM=null;if(YES.test(t)){reply(c,t);return}if(NO.test(t)){reply({say:'సరే. అవసరమైతే పిలవండి.',nofollow:true},t);return}}
if(PEND){const p=PEND;PEND=null;if(NO.test(t)){reply({say:'సరే, వద్దు.',nofollow:true},t);return}
if(p.save==='sc'){const d=dig(numFix(t));if(d.length>=6){S.bill.sc=d;save();handle('కరెంటు బిల్లు కట్టాలి');return}reply({say:'నెంబర్ సరిగా వినపడలేదు. Bills స్క్రీన్ లో టైప్ చేయవచ్చు.',actions:[{type:'open',screen:'bills'}]},t);return}
if(p.save==='gas'){const d=dig(numFix(t));if(d.length>=5){S.gas.cons=d;save();handle('గ్యాస్ బుక్ చెయ్');return}reply({say:'నెంబర్ సరిగా వినపడలేదు. Bills స్క్రీన్ లో టైప్ చేయవచ్చు.',actions:[{type:'open',screen:'bills'}]},t);return}
handle((p.pre||'')+t+(p.post||''));return}
handle(t)}

/* ---- v1.4: quizzes, lessons, homework camera, GPS, home remote, robot battery ---- */
let QZ=null,LESSON=null,DOCKED=false,LOWB=0,TICK=null;
const EN=[['నీళ్ళు','Water','వాటర్'],['అన్నం','Rice','రైస్'],['పాలు','Milk','మిల్క్'],['పుస్తకం','Book','బుక్'],['ఇల్లు','House','హౌస్'],['అమ్మ','Mother','మదర్'],['నాన్న','Father','ఫాదర్'],['సూర్యుడు','Sun','సన్'],['చంద్రుడు','Moon','మూన్'],['చెట్టు','Tree','ట్రీ'],['పువ్వు','Flower','ఫ్లవర్'],['పండు','Fruit','ఫ్రూట్'],['కుక్క','Dog','డాగ్'],['పిల్లి','Cat','క్యాట్'],['ఆవు','Cow','కౌ'],['బడి','School','స్కూల్'],['ఎరుపు','Red','రెడ్'],['నీలం','Blue','బ్లూ'],['పచ్చ','Green','గ్రీన్'],['చేయి','Hand','హ్యాండ్'],['కాలు','Leg','లెగ్'],['తల','Head','హెడ్'],['తలుపు','Door','డోర్'],['కిటికీ','Window','విండో'],['మంచం','Bed','బెడ్'],['పెన్ను','Pen','పెన్'],['పాట','Song','సాంగ్'],['గుడ్డు','Egg','ఎగ్'],['చేప','Fish','ఫిష్'],['పక్షి','Bird','బర్డ్'],['వర్షం','Rain','రెయిన్'],['రాత్రి','Night','నైట్'],['ఉదయం','Morning','మార్నింగ్'],['అరటిపండు','Banana','బనానా'],['మామిడిపండు','Mango','మ్యాంగో']];
const HI=[['నీళ్ళు','पानी','పానీ'],['అన్నం','चावल','చావల్'],['పాలు','दूध','దూధ్'],['పుస్తకం','किताब','కితాబ్'],['ఇల్లు','घर','ఘర్'],['అమ్మ','माँ','మా'],['నాన్న','पिता','పితా'],['సూర్యుడు','सूरज','సూరజ్'],['చెట్టు','पेड़','పేడ్'],['పువ్వు','फूल','ఫూల్'],['కుక్క','कुत्ता','కుత్తా'],['ఆవు','गाय','గాయ్'],['చేయి','हाथ','హాథ్'],['కన్ను','आँख','ఆంఖ్'],['తల','सिर','సిర్'],['తలుపు','दरवाज़ा','దర్వాజా'],['మంచి','अच्छा','అచ్ఛా'],['ఎరుపు','लाल','లాల్'],['ఒకటి','एक','ఏక్'],['రెండు','दो','దో'],['మూడు','तीन','తీన్'],['పండు','फल','ఫల్'],['రాత్రి','रात','రాత్'],['రోజు','दिन','దిన్'],['చిన్న','छोटा','ఛోటా'],['పెద్ద','बड़ा','బడా']];
function qzStart(kind){QZ={kind,n:0,ok:0,lv:1,t:Date.now()};const intro=kind==='math'?'సరే, లెక్కల ఆట! నేను అడుగుతాను, మీరు జవాబు చెప్పండి.':kind==='en'?'సరే, ఇంగ్లీష్ పదాల ఆట! తెలుగు పదం చెబుతాను, ఇంగ్లీష్ లో చెప్పండి.':'సరే, హిందీ పదాల ఆట! తెలుగు పదం చెబుతాను, హిందీ లో చెప్పండి.';return{say:intro+' '+qzNext(QZ),follow:true,mood:'happy'}}
function qzNext(q){q.t=Date.now();const R=Math.random;if(q.kind==='math'){const op=q.lv<2?(R()<.5?'+':'-'):['+','-','×'][Math.floor(R()*3)];let a=2+Math.floor(R()*(q.lv<2?10:30)),b=1+Math.floor(R()*(q.lv<2?9:20));if(op==='-'&&b>a)[a,b]=[b,a];if(op==='×'){a=2+Math.floor(R()*9);b=2+Math.floor(R()*9)}q.ans=op==='+'?a+b:op==='-'?a-b:a*b;q.q=`${a} ${op==='+'?'ప్లస్':op==='-'?'మైనస్':'ఇంటూ'} ${b}`;return q.q+' ఎంత?'}
const L=q.kind==='en'?EN:HI;let w,g=0;do{w=L[Math.floor(R()*L.length)]}while(q.w&&w===q.w&&++g<9);q.w=w;return `‘${w[0]}’ ని ${q.kind==='en'?'ఇంగ్లీష్':'హిందీ'} లో ఏమంటారు?`}
function qzAns(t){const q=QZ;const dunno=/(తెలియదు|తెలీదు|తెలియడం\s*లేదు|పాస్|pass|know|నువ్వే\s*చెప్పు)/i.test(t);let ok=false,right;
if(q.kind==='math'){const d=(numFix(t).match(/-?\d+/)||[])[0];if(d===undefined&&!dunno)return null;ok=d!==undefined&&+d===q.ans;right=`${q.q}, ${q.ans}.`}
else{const w=q.w,s=skel(t),a=skel(w[2]);if(!s&&!dunno)return null;ok=!dunno&&(t.toLowerCase().includes(w[1].toLowerCase())||t.includes(w[2])||(s.length>0&&(s.includes(a)||lev(s,a)<=Math.max(1,Math.floor(a.length/3)))));right=`‘${w[0]}’ ని ${w[2]} అంటారు. ${w[2]}.`}
q.n++;if(ok){q.ok++;if(q.ok>=3)q.lv=2}
const head=ok?['భలే! సరైనది.','చాలా బాగుంది!','సూపర్! కరెక్ట్.'][q.n%3]:dunno?'పర్లేదు. '+right:'దాదాపు వచ్చింది. '+right;
if(q.n>=5){QZ=null;return{say:`${head} ఐదు ప్రశ్నల్లో ${q.ok} సరైనవి. ${q.ok>=4?'చాలా బాగా చేశారు!':q.ok>=2?'బాగుంది, ఇంకా ప్రాక్టీస్ చేద్దాం.':'పర్లేదు, మళ్ళీ ఆడదాం.'} మళ్ళీ ఆడాలంటే క్విజ్ అని చెప్పండి.`,mood:'happy',nofollow:true}}
return{say:`${head} తర్వాతి ప్రశ్న. ${qzNext(q)}`,follow:true,mood:ok?'happy':undefined}}
function homeCmd(t,l,n,X){if(/(టార్చ్|torch|ఫ్లాష్|flash)/i.test(l))return null;
const TV=/(టీవీ|టివి|టీ\s*వీ|టి\s*వి|\btv\b|టెలివిజన్)/i,AC=/(ఏసీ|ఏ\s*సీ|ఎసి|\bac\b|ఎయిర్\s*కండిషనర్)/i;
const OFF=/(ఆఫ్|\boff\b|ఆపు|ఆపేయ్|ఆపెయ్|తీసెయ్|తీసేయ్|బంద్|కట్టేయ్|కట్టెయ్|ఆర్పు|ఆర్పేయ్)/i,ON=/(ఆన్|\bon\b|వెయ్|వేయి|వేయ్|వేయండి|పెట్టు|పెట్టండి|తిప్పు|start|స్టార్ట్)/i;
let name=null;const sk=skel(t);for(const nm of (X.sw||[])){const k=skel(nm);if(k&&sk.includes(k)&&(!name||nm.length>name.length))name=nm}
if(name){const off=OFF.test(l);if(!off&&!ON.test(l))return null;return{run:'home',dev:'sw',name,on:!off}}
if(TV.test(l)){if(/(సౌండ్|వాల్యూమ్|volume|శబ్దం)/i.test(l)){const k=/(తగ్గించు|తగ్గు|తక్కువ|down)/i.test(l)?'vol_down':/(మ్యూట్|mute|ఆపు)/i.test(l)?'mute':/(పెంచు|ఎక్కువ|up|పెద్ద)/i.test(l)?'vol_up':'';if(k)return{run:'home',dev:'tv',key:k}}
if(/(ఛానల్|ఛానెల్|చానల్|చానెల్|channel)/i.test(l)){const m=n.match(/(\d{1,4})/);if(m)return{run:'home',dev:'tv',key:'num',num:m[1]};if(/(ముందు|వెనక్కి|previous|back|down)/i.test(l))return{run:'home',dev:'tv',key:'ch_down'};return{run:'home',dev:'tv',key:'ch_up'}}
if(OFF.test(l))return{run:'home',dev:'tv',key:'power',on:false};if(/(ఆన్|\bon\b|స్టార్ట్|start)/i.test(l)||/^(టీవీ|టివి|tv)\s*(పెట్టు|వెయ్|వేయి|పెట్టండి)$/i.test(l))return{run:'home',dev:'tv',key:'power',on:true};return null}
if(AC.test(l)){const m=n.match(/(\d{2})/);const tp=m&&+m[1]>=16&&+m[1]<=30?+m[1]:0;if(OFF.test(l)&&!tp)return{run:'home',dev:'ac',on:false};
const dn=/(తగ్గించు|చల్ల)/i.test(l),up=/పెంచు/.test(l);if(tp||ON.test(l)||dn||up)return{run:'home',dev:'ac',on:true,temp:tp,delta:tp?0:dn?-1:up?1:0};return null}
const g=l.match(/(లైట్|లైటు|బల్బ్|బల్బు|light|ఫ్యాన్|ఫాన్|fan|మోటార్|మోటారు|motor|హీటర్|గీజర్|geyser)/i);
if(g){const off=OFF.test(l);if(!off&&!ON.test(l))return null;return{run:'home',dev:'sw',name:g[1],on:!off}}
return null}
function homeIp(){return String((S.home||{}).robot||'').trim().replace(/^https?:\/\//i,'').replace(/\/+$/,'')}
const NQ={};let NQN=0;
function lan(url,ms){return new Promise(res=>{if(!window.Android||!Android.lanGet){res({ok:false,err:'old'});return}const id=++NQN;const tm=setTimeout(()=>{delete NQ[id];res({ok:false,err:'noreach'})},ms||8000);NQ[id]=v=>{clearTimeout(tm);res(v)};try{Android.lanGet(id,url)}catch(e){clearTimeout(tm);delete NQ[id];res({ok:false,err:'old'})}})}
window.chittiLan=(id,ok,b)=>{const f=NQ[id];if(!f)return;delete NQ[id];f(ok?{ok:true,body:String(b||'')}:{ok:false,err:String(b||'noreach')})};
const LQ={};let LQN=0;
function locGet(ms){return new Promise(res=>{if(!window.Android||!Android.locate){res({err:'old'});return}const id=++LQN;const tm=setTimeout(()=>{delete LQ[id];res({err:'slow'})},ms||25000);LQ[id]=v=>{clearTimeout(tm);res(v)};try{Android.locate(id)}catch(e){clearTimeout(tm);delete LQ[id];res({err:'old'})}})}
window.chittiLoc=(id,ok,d)=>{const f=LQ[id];if(!f)return;delete LQ[id];if(!ok){f({err:String(d||'none')});return}try{f(typeof d==='string'?JSON.parse(d):d)}catch(e){f({err:'none'})}};
function locErr(e){return e==='perm'?'లొకేషన్ అనుమతి కావాలి. Allow నొక్కి మళ్ళీ అడగండి.':e==='off'?'ఫోన్ లో లొకేషన్ (GPS) ఆఫ్ లో ఉంది. పైనుంచి కిందకి లాగి Location ఆన్ చేసి మళ్ళీ అడగండి.':e==='old'?'ఈ పని కోసం కొత్త యాప్ కావాలి.':'GPS దొరకలేదు. కిటికీ దగ్గరకి వెళ్ళి మళ్ళీ అడగండి.'}
async function homeRun(r){const H=S.home||{},ip=homeIp();
const go=async(url,ok)=>{const x=await lan(url);if(x.ok)return{say:ok};if(x.err==='notlocal')return{say:'ఆ అడ్రస్ మన ఇంటి Wi-Fi లోది కాదు. Settings లో Home remote లో సరైన అడ్రస్ పెట్టండి.'};if(x.err==='old')return{say:'ఈ పని కోసం కొత్త యాప్ కావాలి.'};return{say:'అందలేదు. రోబో, స్విచ్ ఆన్‌లో ఉన్నాయా, ఫోన్ అదే Wi-Fi లో ఉందా చూడండి.'}};
if(r.dev==='tv'||r.dev==='ac'){const nm=r.dev==='tv'?'టీవీ':'ఏసీ';if(!ip)return{say:`${nm} రిమోట్ పని రోబో బాడీ లోని IR తో చేస్తాను. అది ఇంకా కలపలేదు. కలిపాక Settings లో Home remote లో రోబో అడ్రస్ పెట్టండి.`,nofollow:true};
const b=encodeURIComponent(r.dev==='tv'?(H.tv||''):(H.ac||''));
if(r.dev==='tv'){if(r.key==='num')return go(`http://${ip}/ir?dev=tv&brand=${b}&key=num&n=${r.num}`,`టీవీ లో ${r.num} ఛానల్ పెట్టాను.`);const said={power:r.on===false?'టీవీ ఆపాను.':'టీవీ ఆన్ చేశాను.',vol_up:'టీవీ సౌండ్ పెంచాను.',vol_down:'టీవీ సౌండ్ తగ్గించాను.',mute:'టీవీ మ్యూట్ చేశాను.',ch_up:'తర్వాతి ఛానల్ పెట్టాను.',ch_down:'ముందు ఛానల్ పెట్టాను.'}[r.key]||'సరే.';return go(`http://${ip}/ir?dev=tv&brand=${b}&key=${r.key}`,said)}
if(r.on===false)return go(`http://${ip}/ac?brand=${b}&power=off`,'ఏసీ ఆపాను.');
let tp=r.temp||(+H.acTemp||24);if(!r.temp&&r.delta)tp=Math.min(30,Math.max(16,tp+r.delta*2));H.acTemp=tp;S.home=H;save();
return go(`http://${ip}/ac?brand=${b}&power=on&temp=${tp}&mode=cool`,`ఏసీ ${tp} డిగ్రీలకి పెట్టాను.`)}
const sw=(H.sw||[]);const k=skel(r.name);let s=sw.find(x=>skel(x.name)===k)||null;
if(!s){const c=sw.filter(x=>skel(x.name).includes(k));if(c.length===1)s=c[0];else if(c.length>1)return{say:`ఏ ${r.name} అని పూర్తిగా చెప్పండి. ఉదాహరణకి, “${c[0].name} ${r.on?'ఆన్':'ఆఫ్'}”. ఉన్నవి: ${c.map(x=>x.name).join(', ')}.`}}
if(!s)return{say:`${r.name} స్విచ్ ఇంకా కలపలేదు. Wi-Fi స్విచ్ పెట్టాక Settings లో Home remote లో దాని పేరు, అడ్రస్ కలపండి.`,nofollow:true};
const word=r.on?'ఆన్ చేశాను':'ఆఫ్ చేశాను';
if(s.type==='robot'){if(!ip)return{say:'Settings లో Home remote లో రోబో అడ్రస్ పెట్టండి.'};return go(`http://${ip}/sw?ch=${s.ch}&on=${r.on?1:0}`,`${s.name} ${word}.`)}
return go(`http://${s.ip}/cm?cmnd=Power${s.ch||''}%20${r.on?'On':'Off'}`,`${s.name} ${word}.`)}
const sleepMs=ms=>new Promise(r=>setTimeout(r,ms));
async function hwCam(){if(!S.gkey){speak('హోంవర్క్ చూడాలంటే Settings లో Gemini key పెట్టాలి.');return}
let st=null;try{st=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:1280},height:{ideal:960}},audio:false})}catch(e){speak('కెమెరా తెరవలేకపోయాను. కెమెరా అనుమతి ఇవ్వండి, లేదా ఫోటో ఎంచుకోండి.');try{A.homework()}catch(_){}return}
const box=document.createElement('div');box.id='hwBox';box.style.cssText='position:fixed;inset:0;z-index:9999;background:#000;display:flex;align-items:center;justify-content:center';
const v=document.createElement('video');v.playsInline=true;v.muted=true;v.autoplay=true;v.srcObject=st;v.style.cssText='width:100%;height:100%;object-fit:contain;transform:scaleX(-1)';
const lab=document.createElement('div');lab.style.cssText='position:absolute;bottom:8%;left:0;right:0;text-align:center;color:#fff;font-size:30px;font-weight:700;text-shadow:0 2px 6px #000';lab.textContent='పుస్తకం చూపించండి';
box.appendChild(v);box.appendChild(lab);document.body.appendChild(box);const done=()=>{try{st.getTracks().forEach(x=>x.stop())}catch(e){}box.remove()};
try{await v.play()}catch(e){}
await new Promise(r=>speak('పుస్తకాన్ని కెమెరా ముందు నిలకడగా పట్టుకోండి.',r));await sleepMs(1500);
for(const w of ['మూడు','రెండు','ఒకటి']){lab.textContent=w;await new Promise(r=>speak(w,r));await sleepMs(250)}
const c=document.createElement('canvas');c.width=v.videoWidth||1280;c.height=v.videoHeight||960;try{c.getContext('2d').drawImage(v,0,0,c.width,c.height)}catch(e){}done();
const blob=await new Promise(r=>{try{c.toBlob(r,'image/jpeg',.85)}catch(e){r(null)}});console.log('HW photo '+(blob?blob.size:0));
if(!blob||!blob.size){speak('ఫోటో రాలేదు. మళ్ళీ హోంవర్క్ చూడు అనండి.');return}
const k=S.kids||{};imgAsk(`You are Chitti, a kind, patient Telugu teacher for ${k.name||'a school child'}${k.cls?' (class '+k.cls+')':''}. This photo is her homework or textbook page held up to the phone's front camera. If it is blurry, dark or not a page, say so kindly and ask her to hold it closer and steadier, then say “హోంవర్క్ చూడు” again. Otherwise check the work: praise what is right, gently explain each mistake step by step with the right answer, in very simple Telugu a child understands. If the page is a lesson, not exercises, explain it simply and ask one small question. If you are not sure about anything, say so and tell her to ask her parents. Never scold. Add {"type":"weak","topic":"..."} for each mistake topic and {"type":"star"} if mostly right.`,[blob],'హోంవర్క్')}
function natTick(){const d=new Date(),h=d.getHours(),day=d.toDateString();
if(h>=6&&h<10&&S.rainDay!==day&&!BUSY){S.rainDay=day;save();runTask({run:'weather',day:0}).then(r=>{if(r&&r.rain>=60&&!BUSY)speak(`ఈరోజు వర్షం అవకాశం ${r.rain} శాతం ఉంది. పొలం పనులు, ఆరబెట్టిన పంట చూసుకోండి.`)}).catch(()=>{})}
let rb={};try{rb=JSON.parse(Android.robotInfo())}catch(e){}if(!rb.robot)return;
const b=Android.battery();let ch=false;try{ch=!!(Android.charging&&Android.charging())}catch(e){}
if(b>=0&&b<=20&&!ch&&Date.now()-LOWB>1800000&&!BUSY){LOWB=Date.now();runTask({run:'dock'}).then(r=>speak(`బ్యాటరీ ${b} శాతం ఉంది. ${r.say}`)).catch(()=>{})}
if(DOCKED&&ch&&b>=98){DOCKED=false;const ip=homeIp();if(ip)lan(`http://${ip}/undock`)}}
window.chittiDbg={get QZ(){return QZ},get LESSON(){return LESSON}};
