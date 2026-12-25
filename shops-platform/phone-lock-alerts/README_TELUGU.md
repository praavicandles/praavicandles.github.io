# ఫోన్ లాక్ + కొత్త order notifications: మీరు చేయాల్సిన స్టెప్స్

ఈ మార్పులో passcode ఫోన్ లో ఎక్కడా save అవ్వదు. ఫోన్ కి ఒక ప్రత్యేక "device key" వస్తుంది, అది fingerprint / face / ఫోన్ PIN తో మాత్రమే తెరుచుకుంటుంది. 30 రోజులు, Logout లేదా passcode మారిస్తే వెంటనే పని ఆగిపోతుంది.

## 1. Firebase (notifications కోసం, ఉచితం)
1. https://console.firebase.google.com లో కొత్త project తయారు చేయండి (పేరు: manashops).
2. Android app ని 3 సార్లు add చేయండి: `com.manashops.orders`, `com.manashops.riyabangles`, `com.manashops.admin`.
3. చివర్లో వచ్చే `google-services.json` download చేయండి (3 apps ఒకే file లో ఉంటాయి).
4. Project settings → Service accounts → "Generate new private key" → ఒక JSON file వస్తుంది. ఇది రహస్యం, ఎవరికీ పంపకండి.

## 2. GitHub secrets (praavicandles.github.io → Settings → Secrets → Actions)
- `GOOGLE_SERVICES_JSON` = google-services.json లోని పూర్తి text.
- `ANDROID_KEYSTORE_B64`, `ANDROID_KEY_PASS` = app sign చేసే key (Claude తయారు చేసే విధానం చెబుతుంది). ఇది ఒకసారి పెడితే, తర్వాత కొత్త APK పాత app మీదే install అవుతుంది, uninstall అక్కర్లేదు.

## 3. Supabase (Claude మీ అనుమతితో చేస్తుంది)
- Edge function `order-push` deploy (Verify JWT = OFF).
- Edge function secrets: `ORDER_PUSH_KEY` (random), `FCM_SERVICE_ACCOUNT` (స్టెప్ 1.4 లోని JSON).
- Vault secrets: `order_push_key` (అదే random), `order_push_url` (function URL).
- `01_apply.sql` live database లో apply (ముందు backup తీసుకుంటుంది). వెనక్కి తీసుకోవాలంటే `01_rollback.sql`.

## 4. ఫోన్ లో
1. పాత Orders app ని ఒకసారి uninstall చేసి, కొత్త APK install చేయండి.
2. "Notifications allow చేయాలా?" అడిగితే Allow.
3. Settings → Apps → Orders → Battery → "Unrestricted" (లేకపోతే కొన్ని ఫోన్లలో notifications ఆలస్యం అవుతాయి).
4. Shop ID + passcode తో login → "ఫోన్ లాక్ తో తెరవాలా?" → అవును → fingerprint/PIN.
5. తర్వాత నుంచి app తెరిస్తే fingerprint అడుగుతుంది. కొత్త order వస్తే పైన notification, app icon మీద count.
