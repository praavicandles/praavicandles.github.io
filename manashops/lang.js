/* Language choice for the Orders app: "te" Telugu, "en" English, "both" (the app as written, default).
   "both" changes nothing on screen. "te" / "en" rewrite screen text only; saved data and messages sent to customers are not touched. */
(function () {
  "use strict";
  var KEY = "mana_lang", lang = null;
  try { lang = localStorage.getItem(KEY); } catch (e) {}
  var TE = /[\u0C00-\u0C7F]/, LAT = /[A-Za-z]{2}/;

  // Telugu -> English
  var T2E = `ఫోన్ "Save password?" అని అడిగితే Save నొక్కండి. తర్వాత తనంతట అదే నింపుతుంది.|If the phone asks "Save password?", tap Save. Next time it fills them itself.
కొత్త passcode పెట్టుకోండి, గుర్తుపెట్టుకోండి.|Choose a new passcode and remember it.
మళ్ళీ ప్రయత్నించు|Try again
WhatsApp order జోడించు|Add WhatsApp order
ఇంకా తయారు చేయాల్సినవి|Still to make
కొత్త + తయారవుతున్న orders లోని items అన్నీ కలిపి.|All items in new and in-progress orders together.
కొత్తది|New
తయారీ మొదలు|Start making
తయారవుతోంది|Being made
Ready అయింది|Ready
Passcode తప్పు.|Wrong passcode.
Login time అయిపోయింది. Passcode మళ్ళీ type చేయండి.|Login expired. Type the passcode again.
చాలా సార్లు తప్పు passcode వచ్చింది. 10 నిమిషాలు ఆగి మళ్ళీ ప్రయత్నించండి.|Too many wrong passcodes. Wait 10 minutes and try again.
చాలా సార్లు తప్పు passcode వచ్చింది. కొన్ని సెకన్లు ఆగి మళ్ళీ ప్రయత్నించండి.|Too many wrong passcodes. Wait a few seconds and try again.
ఈ షాప్‌కి ఇంకా passcode పెట్టలేదు. క్రింద కొత్త passcode పెట్టండి.|This shop has no passcode yet. Set a new one below.
Internet లేదు లేదా server చేరలేదు. కాసేపాగి Refresh నొక్కండి.|No internet or server unreachable. Wait a little and tap Refresh.
సైట్ చూశారు|Visited the site
WhatsApp లో అడిగారు|Asked on WhatsApp
ఏమీ అడగకుండా వెళ్ళారు|Left without asking
Shop ID type చేయండి.|Type the Shop ID.
Passcode type చేయండి.|Type the passcode.
చూస్తోంది…|Checking…
Internet లేదు లేదా server చేరలేదు.|No internet or server unreachable.
10 అంకెల ఫోన్ నంబర్ కావాలి.|A 10-digit phone number is needed.
Save కాలేదు. Internet చూడండి.|Not saved. Check the internet.
Save కాలేదు.|Not saved.
Save కాలేదు. మళ్ళీ ప్రయత్నించండి.|Not saved. Try again.
మార్చలేకపోయాం. మళ్ళీ ప్రయత్నించండి.|Could not change. Try again.
ఫోన్ లాక్ గడువు అయిపోయింది లేదా passcode మారింది. Passcode type చేయండి.|Phone lock expired or passcode changed. Type the passcode.
తర్వాత నుంచి passcode బదులు fingerprint / ఫోన్ PIN తో తెరుచుకుంటుంది. 30 రోజులు, ఈ ఫోన్ లో మాత్రమే.|
Internet లేదు. తర్వాత ప్రయత్నించండి.|No internet. Try later.
కొత్త order వస్తే ఫోన్ లో notification వస్తుంది|You get a phone notification for each new order
ఈ ఫోన్ వేరే షాప్ alerts కి కలిపి ఉంది. ఆ షాప్ లో Logout చేయండి.|This phone gets alerts for another shop. Log out of that shop.
కొత్త order|New order
ఫోన్ లాక్ పని చేయలేదు. Passcode type చేయండి.|Phone lock failed. Type the passcode.
కొత్తవి|New
పంపడానికి|To send
డెలివరీ అయింది|Delivered
డబ్బు రావాలి|To be paid
రద్దు|Cancelled
పేమెంట్ కోసం|Waiting for payment
అన్నీ|All
పాత orders కొన్ని ఇక్కడ లేవు. చివరి 2000 orders మాత్రమే చూపిస్తున్నాం, లెక్కలు కూడా వాటి వరకే.|Some older orders are not shown. Only the latest 2000 are listed and counted.
ఇప్పుడు తయారు చేయాల్సినవి ఏమీ లేవు.|Nothing to make now.
ఇంకా enquiries లేవు.|No enquiries yet.
ఇప్పుడు ఏమీ లేవు.|Nothing now.
ఇంకా orders లేవు|No orders yet
Website లో order వస్తే, లేదా WhatsApp order paste చేస్తే ఇక్కడ కనిపిస్తుంది.|Website orders and pasted WhatsApp orders appear here.
📲 Status పంపు|📲 Send status
రిటర్న్|Return
తిరిగి ఇచ్చిన డబ్బు|Money given back
ఇంకా ఇవ్వకపోతే 0 పెట్టండి.|Put 0 if not given yet.
ఒక order కి ఒక్కసారే return చేయొచ్చు. సేవ్ చేశాక మార్చలేం.|An order can be returned once. It cannot be changed after saving.
కనీసం ఒక item ఎంచుకోండి.|Choose at least one item.
Internet లేదు. మళ్ళీ ప్రయత్నించండి.|No internet. Try again.
మాట్లాడాను|I spoke
Order అయింది|Ordered
ధర సరిగా లేదు.|The price is not right.
మొత్తం|Total
జోడించాం|Added
Refresh అయింది|Refreshed
నిజంగా logout?|Really logout?
నిజంగా Reject|Really reject
నిజంగా cancel|Really cancel
మార్చు|Change
ఫోటో|Photo
పేరు|Name
ధర|Price
కొత్త product|New product
ఏ రకం?|Which category?
＋ కొత్త రకం|＋ New category
కొత్త రకం పేరు|New category name
ఫోటో, పేరు, ధర|Photo, name, price
＋ ఇంకో product|＋ One more product
📷 చాలా ఫోటోలు ఒకేసారి|📷 Many photos at once
పెడుతున్నాం…|Adding…
వెబ్‌సైట్‌లో పెట్టండి|Put on website
అయిపోయింది|Done
＋ ఇంకో product పెట్టండి|＋ Add another product
వెబ్‌సైట్‌లో చూడండి ↗|See on website ↗
మూసేయండి|Close
తీసేయాలా|Remove
పెండింగ్|Pending
డెలివరీ|Delivery
ఇన్వాయిస్|Invoice
పేమెంట్|Payment
వచ్చిన డబ్బు|Money received
ఎలా వచ్చింది|Paid by
తేదీ|Date
అందరూ|Everyone
కొత్తవారు|New customers
ఫాలో-అప్|Follow-up
ఇన్వాయిస్‌లు|Invoices
కస్టమర్లు|Customers
బ్యాలెన్స్|Balance
స్టాక్|Stock
అన్ని ఆర్డర్లు|All orders
＋ కొత్త product పెట్టండి|＋ Add new product
📷 చాలా products ఒకేసారి|📷 Many products at once
ఈ order దొరకలేదు. Refresh చేయండి.|Order not found. Refresh.
Accept చేశారు|Accepted
Reject చేశారు|Rejected
మార్చిన తర్వాత కింద Save changes నొక్కండి.|After changing, tap Save changes below.
ఫోటోలు అన్నీ ఒకేసారి ఎంచుకోండి|Choose all photos at once
ఒక్కో product కి 4 ఫోటోల వరకు.|Up to 4 photos per product.
కస్టమర్ website లో Track లో ఫోన్ + Order ID కొడితే ఈ నంబర్ కనిపిస్తుంది.|The customer sees this number in Track on the website (phone + Order ID).
అన్ని ఆర్డర్లు · count, sales and money received|All orders · count, sales and money received
స్టాక్ · each order lowers it, at 0 the website shows Out of stock|Stock · each order lowers it, at 0 the website shows Out of stock
ఇంకా ఒక్క candle కూడా count చేయలేదు, అందుకే అన్నీ 0 చూపిస్తున్నాయి. ప్రతి candle పక్కన "Count it" నొక్కి, ఎన్ని ఉన్నాయో type చేయండి.|No candle is counted yet, so all show 0. Tap "Count it" next to each and type how many you have.
కస్టమర్ తిరిగి ఇచ్చినవి ఎన్నో + తో ఎంచుకోండి. అవి stock లోకి తిరిగి వెళ్తాయి.|Choose with + how many the customer gave back. They go back into stock.
కారణం (వద్దనుకుంటే ఖాళీ)|Reason (optional)
ఉదా: పగిలిపోయింది|e.g. Broken
కస్టమర్ పంపిన WhatsApp order message ని long-press చేసి Copy చేయండి, ఇక్కడ Paste చేయండి.|Long-press the customer's WhatsApp order message, Copy, and Paste it here.
ఉదాహరణ message పెట్టి చూడు|Try a sample message
Paste చేయగానే ఇక్కడ items కనిపిస్తాయి.|Items appear here when you paste.
Order గా save చేయి|Save as order
ఫోటో మీద నొక్కితే camera లేదా gallery వస్తుంది. ఫోటో లేకపోయినా పెట్టొచ్చు, తర్వాత మార్చొచ్చు.|Tap the photo to open camera or gallery. A photo is optional.
ఒక్కో లైన్‌లో ఒక product: పేరు, ధర|One product per line: name, price
సరిచూసి, ఒక్కసారి నొక్కండి|Check, then tap once
List లేదా Excel sheet నుంచి|From a list or Excel sheet
పెద్ద list లేదా Excel sheet ఉందా?|Have a big list or Excel sheet?
✓ వెబ్‌సైట్‌లో పెట్టండి|✓ Put on website
ఇక్కడ మార్చినవి వెంటనే వెబ్‌సైట్‌లో కనిపిస్తాయి|Changes here show on the website at once
· ఏ folder లో పెట్టాలి|· which folder
· message type అయి వస్తుంది, పంపేది మీరే|· the message is typed in, you press send
· ఫాలో-అప్ రిమైండర్|
· ఏం అడగాలి|
· మీకు మాత్రమే కనిపిస్తుంది|· only you see this
· ఎక్కువగా కొనేవి|
ఇప్పుడే ·|Just now ·
తర్వాత కింద Save changes నొక్కండి.|Then tap Save changes below.
PH:ఉదా: Santa candle|e.g. Santa candle
PH:ఉదా: 150|e.g. 150
కంటే ఎక్కువ కుదరదు.|is the most.
ఇంకా ఇవ్వకపోతే 0 పెట్టండి.|Put 0 if not given yet.
రూ|Rs
ఒకే ఫోన్/బ్రౌజర్ ఎన్నిసార్లు వచ్చినా ఒక్కరిగా లెక్క.|The same phone or browser counts once.
Catalog నుంచి|From catalog
Courier tracking no. add చేయండి|Add courier tracking no.
మీ website (|Every order and custom request a customer places on your website (
) లో కస్టమర్ పెట్టే ప్రతి order, custom request ఇక్కడ నేరుగా వస్తుంది. App open గా ఉంటే ప్రతి 30 సెకన్లకు తనంతట అదే refresh అవుతుంది.|) comes straight here. While the app is open it refreshes every 30 seconds.
లో కస్టమర్ పెట్టే ప్రతి order, custom request ఇక్కడ నేరుగా వస్తుంది. App open గా ఉంటే ప్రతి 30 సెకన్లకు తనంతట అదే refresh అవుతుంది|comes straight here. While the app is open it refreshes every 30 seconds
మీ website|Your website`;

  // English -> Telugu (labels written only in English)
  var E2T = `Orders|ఆర్డర్లు
Orders app · owner|ఆర్డర్ల యాప్ · యజమాని
Website|వెబ్‌సైట్
Passcode|పాస్‌కోడ్
🔑 Passcode|🔑 పాస్‌కోడ్
Logout|బయటికి రండి
Open|తెరువు
Shop ID|షాప్ ID
For the owner only. Your phone can save the Shop ID and passcode (Google Password Manager) and fill them for you next time.|యజమానికి మాత్రమే.
Set new passcode|కొత్త పాస్‌కోడ్ పెట్టండి
New passcode|కొత్త పాస్‌కోడ్
Type it again|మళ్ళీ టైప్ చేయండి
Save new passcode|కొత్త పాస్‌కోడ్ సేవ్ చేయి
Owner dashboard|యజమాని డాష్‌బోర్డ్
Loading…|లోడ్ అవుతోంది…
Home|హోమ్
Products|వస్తువులు
Stock|స్టాక్
Customers|కస్టమర్లు
Invoices|ఇన్వాయిస్‌లు
Settings|సెట్టింగ్స్
More|ఇంకా
Today|ఈరోజు
7 days|7 రోజులు
30 days|30 రోజులు
Website visitors|వెబ్‌సైట్ చూసినవారు
Saw the site|సైట్ చూశారు
Asked on WhatsApp|WhatsApp లో అడిగారు
Left|వెళ్ళిపోయారు
Refresh|రిఫ్రెష్
New|కొత్తవి
Making|తయారీలో
Ready|సిద్ధం
Delivered|డెలివరీ అయింది
To be paid|డబ్బు రావాలి
Cancelled|రద్దు
UPI pending|UPI పెండింగ్
Enquiries|విచారణలు
All|అన్నీ
Paid|డబ్బు వచ్చింది
Due|బాకీ
Cancel|రద్దు చేయి
Delete|తీసేయి
Save|సేవ్ చేయి
Save changes|మార్పులు సేవ్ చేయి
Accept|ఒప్పుకో
Reject|తిరస్కరించు
Call|కాల్
Total|మొత్తం
Return|రిటర్న్
↩ Return|↩ రిటర్న్
Invoice|ఇన్వాయిస్
Add product|వస్తువు చేర్చు
Search|వెతుకు
Back|వెనక్కి
Close|మూసేయి
Live · updated just now|లైవ్ · ఇప్పుడే అప్‌డేట్ అయింది
＋ Product|＋ వస్తువు
Sales|అమ్మకం
Balance|బ్యాలెన్స్
All in stock|స్టాక్ ఉంది
· last 14 days|· గత 14 రోజులు
Live|లైవ్
Order tracking|ఆర్డర్ల స్థితి
View all →|అన్నీ చూడండి →
Top items · this month|ఈ నెలలో ఎక్కువ అమ్మినవి
Stock →|స్టాక్ →
Bulk|పెద్ద ఆర్డర్లు
Cash on Delivery|వస్తువు చేరాక డబ్బు
Not paid|డబ్బు రాలేదు
✓ Accept|✓ ఒప్పుకో
✕ Reject|✕ వద్దు
Shop Orders|షాప్ ఆర్డర్లు
For the owner only. Your phone can save the Shop ID and passcode (Google Password Manager) and fill them for you next time.|యజమానికి మాత్రమే. మీ ఫోన్ Shop ID, పాస్‌కోడ్ సేవ్ చేసుకుని తర్వాత తనే నింపగలదు.
Today|ఈరోజు
· last 14 days|· గత 14 రోజులు
Top items|ఎక్కువ అమ్మినవి
· this month|· ఈ నెల
Total orders|మొత్తం ఆర్డర్లు
This month|ఈ నెల
Last month|గత నెల
All time|మొదటినుంచి
Not delivered|డెలివరీ కానివి
Paid|డబ్బు వచ్చింది
Candles counted|లెక్కించిన క్యాండిల్స్
Low (3 or less)|తక్కువ (3 లోపు)
Out of stock|స్టాక్ అయిపోయింది
Low|తక్కువ
Out|అయిపోయింది
Not counted|లెక్కించలేదు
Count it|లెక్కించు
Tap + / − to change. Type a number to set it. A cancelled order puts its|మార్చడానికి + / − నొక్కండి, లేదా అంకె టైప్ చేయండి.
candles|క్యాండిల్స్
Money given back ₹|తిరిగి ఇచ్చిన డబ్బు ₹
Reason|కారణం
Amount received ₹|వచ్చిన డబ్బు ₹
Paid by|ఎలా వచ్చింది
Cash|నగదు
Bank|బ్యాంక్
Other|ఇతర
Date|తేదీ
Per order|ఒక్కో ఆర్డర్‌కి
Say hi|పలకరించండి
Thank you|ధన్యవాదాలు చెప్పండి
New designs|కొత్త డిజైన్లు
Follow-ups|ఫాలో-అప్‌లు
Done ✓|అయింది ✓
Done|అయింది
Tomorrow|రేపు
1 week|1 వారం
2 weeks|2 వారాలు
1 month|1 నెల
What to follow up|ఏం అడగాలి
Add follow-up|ఫాలో-అప్ చేర్చు
Note|గమనిక
Save note|గమనిక సేవ్ చేయి
Usually buys|ఎక్కువగా కొనేవి
Add new products|కొత్త వస్తువులు చేర్చు
Category for these products|ఈ వస్తువుల రకం
＋ New category…|＋ కొత్త రకం…
Photos|ఫోటోలు
📷 Choose photos|📷 ఫోటోలు ఎంచుకోండి
Names & prices|పేర్లు, ధరలు
One line per photo, in the same order:|ఒక్కో ఫోటోకి ఒక లైన్, అదే వరుసలో:
Name, Price|పేరు, ధర
(description after the price is optional). You can also copy rows from Google Sheets and paste here.|(ధర తర్వాత వివరణ కావాలంటే రాయొచ్చు).
Fill the list ↓|జాబితా నింపు ↓
Upload sheet (CSV)|షీట్ పెట్టండి (CSV)
Get sheet template|షీట్ నమూనా తీసుకోండి
Check & add|సరిచూసి చేర్చండి
Choose photos or fill the list to see your products here.|ఫోటోలు ఎంచుకుంటే లేదా జాబితా నింపితే వస్తువులు ఇక్కడ కనిపిస్తాయి.
＋ Add one more (no photo)|＋ ఇంకొకటి (ఫోటో లేకుండా)
Add products to website|వెబ్‌సైట్‌లో పెట్టండి
Up to 4 photos from different angles. The first is the main photo. Customers see only the photos you add.|వేర్వేరు కోణాల్లో 4 ఫోటోల వరకు. మొదటిది ముఖ్యమైన ఫోటో.
Add photos|ఫోటోలు చేర్చు
0 of 4 photos|4 లో 0 ఫోటోలు
Then tap|తర్వాత నొక్కండి
at the bottom.|కింద.
Type your current passcode, then the new one two times. 8 or more, with both letters and numbers. Other phones will be logged out.|ఇప్పటి పాస్‌కోడ్, తర్వాత కొత్తది రెండుసార్లు టైప్ చేయండి. కనీసం 8, అక్షరాలు అంకెలు రెండూ ఉండాలి. ఇతర ఫోన్లు logout అవుతాయి.
Changes here show on|ఇక్కడ చేసే మార్పులు కనిపించేది
Open website ↗|వెబ్‌సైట్ తెరువు ↗
Categories|రకాలు
Site text|వెబ్‌సైట్ రాతలు
Coupons|కూపన్లు
Add a product|వస్తువు చేర్చు
Add many at once|చాలా ఒకేసారి చేర్చు
Paste a list or upload a sheet|జాబితా paste చేయండి లేదా షీట్ పెట్టండి
Paste a list or upload a sheet →|జాబితా paste చేయండి లేదా షీట్ పెట్టండి →
All categories|అన్ని రకాలు
In stock|స్టాక్ ఉంది
On website|వెబ్‌సైట్‌లో ఉంది
Description & tag|వివరణ, ట్యాగ్
Change name, price, category, stock or photo, then tap|పేరు, ధర, రకం, స్టాక్, ఫోటో మార్చి నొక్కండి
at the bottom. Out of stock = customers see it but can't order. Hidden = not shown on the website.|కింద. స్టాక్ లేదు = కనిపిస్తుంది కానీ ఆర్డర్ చేయలేరు. దాచినవి = వెబ్‌సైట్‌లో కనిపించవు.
Add product|వస్తువు చేర్చు
Category|రకం
Photo, name, price|ఫోటో, పేరు, ధర
Photo|ఫోటో
Name|పేరు
Price ₹|ధర ₹
Add one more|ఇంకొకటి చేర్చు
Pick many photos|చాలా ఫోటోలు ఎంచుకోండి
Tap the photo box to take or choose a photo.|ఫోటో తీయడానికి లేదా ఎంచుకోవడానికి బాక్స్ నొక్కండి.
Order message|ఆర్డర్ మెసేజ్
% off|% తగ్గింపు
₹ off|₹ తగ్గింపు
Its candles go back into stock.|క్యాండిల్స్ మళ్ళీ స్టాక్‌లోకి వస్తాయి.
Delete order|ఆర్డర్ తీసేయి
Payment|పేమెంట్
PH:Courier (Delhivery)|కొరియర్ పేరు
PH:Tracking / AWB no.|ట్రాకింగ్ నంబర్
PH:Search name, phone or order no|పేరు, ఫోన్, ఆర్డర్ నంబర్ వెతకండి
PH:Search candle|క్యాండిల్ వెతకండి
PH:Search products|వస్తువులు వెతకండి
PH:Short description|చిన్న వివరణ
PH:Tag: New, Gift…|ట్యాగ్: కొత్తది, గిఫ్ట్…
PH:e.g. Ask about Christmas gift order|ఉదా: క్రిస్మస్ గిఫ్ట్ ఆర్డర్ అడగండి
PH:Likes, sizes, gift dates, how they pay…|ఇష్టాలు, సైజులు, తేదీలు…`;

  function table(src) { var m = new Map(); src.split("\n").forEach(function (l) { var p = l.split("|"); if (p.length === 2) m.set(p[0].trim(), p[1].trim()); }); return m; }
  var t2e = table(T2E), e2t = table(E2T);
  var long = Array.from(t2e.keys()).filter(function (k) { return k.length >= 9; }).sort(function (a, b) { return b.length - a.length; });

  // English sentences with numbers in them
  var PAT = [[/^\+(.+) today ↑$/, "ఈరోజు +$1 ↑"], [/^This month · New (\d+) · Making (\d+) · Ready (\d+)$/, "ఈ నెల · కొత్తవి $1 · తయారీలో $2 · సిద్ధం $3"],
    [/^This month · Received (.+) · Due (.+)$/, "ఈ నెల · వచ్చింది $1 · బాకీ $2"], [/^Pieces in stock · (\d+) of (\d+) counted$/, "స్టాక్ · $2 లో $1 లెక్కించారు"],
    [/^Due (₹.+)$/, "బాకీ $1"], [/^Follow-up (.+)$/, "ఫాలో-అప్ $1"], [/^(₹\S+) · ordered × (\d+)$/, "$1 · $2 ఆర్డర్ చేశారు"], [/^Repeat ×(\d+)$/, "మళ్ళీ కొన్నారు ×$1"], [/^Spent · (.+)$/, "$1"],
    [/^(\d+) products$/, "$1 వస్తువులు"], [/^(\d+) out of stock$/, "$1 స్టాక్ లేదు"], [/^(\d+) hidden$/, "$1 దాచినవి"], [/^Full (₹.+)$/, "మొత్తం $1"],
    [/^Add to website · (.+)$/, "వెబ్‌సైట్‌లో పెట్టు · $1"], [/^Delete order (.+)\?$/, "$1 ఆర్డర్ తీసేయాలా?"], [/^(.+) · customer since (.+)$/, "$1 · $2 నుంచి కస్టమర్"],
    [/^(.+) · (₹\S+) due$/, "$1 · $2 బాకీ"], [/^(\d+) items · (.+)$/, "$1 వస్తువులు · $2"], [/^(\d+) pcs · (.+)$/, "$1 · $2"]];

  function convert(s) {
    var t = s.trim(); if (!t) return s;
    var lead = s.slice(0, s.indexOf(t)), tail = s.slice(lead.length + t.length);
    var map = lang === "en" ? t2e : e2t;
    if (map.has(t)) return lead + map.get(t) + tail;
    if (lang === "te") for (var i = 0; i < PAT.length; i++) if (PAT[i][0].test(t)) return lead + t.replace(PAT[i][0], PAT[i][1]) + tail;
    // "English · తెలుగు": keep only the chosen side
    if (t.indexOf("·") >= 0 && TE.test(t)) {
      var parts = t.split("·").map(function (x) { return x.trim(); }).filter(Boolean);
      var hasTe = parts.some(function (x) { return TE.test(x); }), hasEn = parts.some(function (x) { return !TE.test(x) && LAT.test(x); });
      if (hasTe && hasEn) {
        var keep = parts.filter(function (x) { return lang === "te" ? (TE.test(x) || !LAT.test(x)) : !TE.test(x); });
        return lead + keep.join(" · ") + tail;
      }
    }
    if (lang === "en" && TE.test(t)) { var out = t; long.forEach(function (k) { if (out.indexOf(k) >= 0) out = out.split(k).join(t2e.get(k)); }); return lead + out + tail; }
    return s;
  }

  var SKIP = "script,style,textarea,input,[data-nolang]";
  function textNode(n) {
    var p = n.parentElement; if (!p || p.closest(SKIP)) return;
    if (p.tagName === "OPTION" && !p.hasAttribute("value")) return; // its text is also the saved value
    var v = n.nodeValue, c;
    // a short Telugu-only subtitle next to English text is just a repeat of it
    if (lang === "en" && v.trim().length <= 30 && TE.test(v) && !LAT.test(v) && p.matches("small,.te,span") && subtitle(p)) c = "";
    else if (lang === "te" && TE.test(v) && p.previousElementSibling && p.previousElementSibling.textContent.trim() === v.trim()) c = "";
    else c = convert(v);
    if (c !== v) n.nodeValue = c;
  }
  function subtitle(el) {
    var par = el.parentElement; if (!par) return false;
    return Array.prototype.some.call(par.childNodes, function (x) { return x !== el && LAT.test(x.textContent || ""); });
  }
  function hint(el) {
    var v = el.getAttribute("placeholder"); if (!v) return;
    var map = lang === "en" ? t2e : e2t, c = map.get("PH:" + v) || map.get(v);
    if (c && c !== v) el.setAttribute("placeholder", c);
  }
  function walk(root) {
    if (root.nodeType === 3) return textNode(root);
    if (root.nodeType !== 1) return;
    if (root.matches("[placeholder]")) hint(root);
    root.querySelectorAll("[placeholder]").forEach(hint);
    var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), n, all = [];
    while ((n = w.nextNode())) all.push(n);
    all.forEach(textNode);
  }

  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} location.reload(); }
  function chooser() {
    var d = document.createElement("div");
    d.id = "lang-pick"; d.setAttribute("data-nolang", ""); d.setAttribute("role", "dialog"); d.setAttribute("aria-label", "Language");
    d.style.cssText = "position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;padding:20px";
    d.innerHTML = '<div style="background:#fff;color:#222;border-radius:16px;padding:20px;width:100%;max-width:340px;text-align:center">' +
      '<h2 style="margin:0 0 14px;font-size:1.15rem">భాష ఎంచుకోండి<br>Choose language</h2></div>';
    [["te", "తెలుగు"], ["en", "English"], ["both", "తెలుగు + English"]].forEach(function (o) {
      var b = document.createElement("button"); b.type = "button"; b.textContent = o[1];
      b.style.cssText = "display:block;width:100%;margin:8px 0;padding:14px;font-size:1.1rem;border-radius:10px;border:2px solid #5B2A86;cursor:pointer;background:" + (lang === o[0] ? "#5B2A86;color:#fff" : "#fff;color:#5B2A86");
      b.onclick = function () { set(o[0]); };
      d.firstChild.appendChild(b);
    });
    document.body.appendChild(d);
  }

  function start() {
    var b = document.createElement("button");
    b.type = "button"; b.id = "lang-btn"; b.textContent = "🌐"; b.title = "Language · భాష"; b.setAttribute("aria-label", "Language"); b.setAttribute("data-nolang", "");
    b.style.cssText = "position:fixed;right:12px;bottom:84px;z-index:900;width:44px;height:44px;border-radius:50%;border:1px solid #bbb;background:#fff;font-size:1.3rem;box-shadow:0 2px 8px rgba(0,0,0,.25);cursor:pointer";
    b.onclick = chooser;
    document.body.appendChild(b);
    if (lang === "te" || lang === "en") {
      walk(document.body);
      new MutationObserver(function (list) {
        list.forEach(function (m) {
          if (m.type === "attributes") hint(m.target);
          else if (m.type === "characterData") textNode(m.target);
          else m.addedNodes.forEach(walk);
        });
      }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ["placeholder"] });
      document.documentElement.lang = lang;
    }
    if (!lang) chooser();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
