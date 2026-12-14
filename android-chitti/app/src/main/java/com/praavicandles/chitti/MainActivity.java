package com.praavicandles.chitti;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.ComponentName;
import android.content.pm.ResolveInfo;
import android.speech.RecognitionService;
import android.database.Cursor;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.AlarmClock;
import android.provider.ContactsContract;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Log;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity implements Ear.Host {
  static final String TAG = "Chitti";
  static volatile MainActivity live;

  WebView web;
  final Handler ui = new Handler(Looper.getMainLooper());
  final ExecutorService net = Executors.newFixedThreadPool(3);

  // Voice in
  SpeechRecognizer sr;
  boolean loopOn = false, listening = false, resumed = false, pageReady = false;
  int errRun = 0, hardRun = 0, quietRun = 0;
  long listenAt = 0;
  boolean gotReady = false;
  final Runnable restart = this::startListen;

  // Voice out
  TextToSpeech tts;
  boolean ttsReady = false, speaking = false;
  String ttsState = "loading";
  float rate = 1f;

  // Photos
  ValueCallback<Uri[]> fileCb;
  Uri camUri;
  static final int REQ_FILE = 41, REQ_PERM = 42, REQ_CONTACT = 43, REQ_SPEECH = 44, REQ_CAM = 45, REQ_LOC = 46;
  android.webkit.PermissionRequest camReq;
  int locWait = -1;

  String pendingSay, pendingKind;

  @Override
  protected void onCreate(Bundle b) {
    super.onCreate(b);
    live = this;
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    Rem.channel(this);
    try { Rem.scheduleAll(this); } catch (Exception ignored) {}
    if (Robot.on(this)) { robotWindow(true); Robot.startService(this); earWanted = true; }
    if (testMode()) try { new java.io.File(getExternalFilesDir(null), "clips").mkdirs(); } catch (Exception ignored) {}
    web = new WebView(this);
    web.setBackgroundColor(Color.rgb(20, 17, 16));
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setAllowFileAccess(true);
    s.setSupportMultipleWindows(false);
    s.setTextZoom(100);
    web.addJavascriptInterface(new Bridge(), "Android");
    web.setWebViewClient(new WebViewClient() {
      @Override
      public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        return route(r.getUrl().toString());
      }

      @SuppressWarnings("deprecation")
      @Override
      public boolean shouldOverrideUrlLoading(WebView v, String url) {
        return route(url);
      }

      @Override
      public void onPageFinished(WebView v, String url) {
        pageReady = true;
        sendTts();
        if (lastMic != null) { final String m = lastMic; lastMic = null; ui.postDelayed(() -> js(m), 300); }
        if (pendingJs != null) { final String c = pendingJs; pendingJs = null; ui.postDelayed(() -> js(c), 2500); }
        sendPerms();
        if (pendingSay != null) {
          js("chittiRemind(" + q(pendingSay) + "," + q(pendingKind) + ")");
          pendingSay = null;
        }
      }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override
      public boolean onConsoleMessage(ConsoleMessage m) {
        Log.i(TAG, "js: " + m.message() + " @" + m.lineNumber());
        return true;
      }

      @Override
      public void onPermissionRequest(android.webkit.PermissionRequest r) {
        ui.post(() -> {
          boolean cam = false;
          for (String x : r.getResources()) if (android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(x)) cam = true;
          if (!cam || !String.valueOf(r.getOrigin()).startsWith("file:")) { r.deny(); return; }
          if (has(Manifest.permission.CAMERA)) { r.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE}); return; }
          camReq = r;
          requestPermissions(new String[]{Manifest.permission.CAMERA}, REQ_CAM);
        });
      }

      @Override
      public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        return chooseFile(cb, p != null && p.isCaptureEnabled());
      }
    });
    initTts();
    loadEar();
    takeIntent(getIntent());
    web.loadUrl("file:///android_asset/index.html");
  }

  boolean route(String url) {
    if (url.startsWith("file:///android_asset/")) return false;
    openUrl(url);
    return true;
  }

  @Override
  protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    setIntent(i);
    takeIntent(i);
    if (pageReady && pendingSay != null) {
      js("chittiRemind(" + q(pendingSay) + "," + q(pendingKind) + ")");
      pendingSay = null;
    }
  }

  String pendingJs = null;

  /** Only for automatic tests on a computer: needs USB debugging and a setting that only adb can make. */
  boolean testMode() { return testMode(this); }

  static boolean testMode(Context c) {
    try {
      return "1".equals(Settings.Global.getString(c.getContentResolver(), "chitti_test"))
          && Settings.Global.getInt(c.getContentResolver(), Settings.Global.ADB_ENABLED, 0) == 1;
    } catch (Exception e) { return false; }
  }

  /** Test only: play a voice clip into the ear, as if someone spoke near the phone. */
  // Test mode only: Android 11 stops adb from copying clips into the app folder, so the app
  // fetches a missing clip from the test computer through adb reverse (127.0.0.1 only).
  java.io.File testClipFile(String name) {
    java.io.File f = new java.io.File(getExternalFilesDir(null), "clips/" + name);
    if (f.length() > 44 || !name.matches("[A-Za-z0-9._-]+")) return f;
    try (java.net.Socket s = new java.net.Socket()) {
      s.connect(new java.net.InetSocketAddress("127.0.0.1", 8765), 3000);
      s.setSoTimeout(8000);
      s.getOutputStream().write(("GET /clips/" + name + " HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n").getBytes("US-ASCII"));
      java.io.InputStream in = new java.io.BufferedInputStream(s.getInputStream());
      java.io.ByteArrayOutputStream head = new java.io.ByteArrayOutputStream();
      int b, m = 0;
      while ((b = in.read()) != -1) { head.write(b); m = (b == '\r' || b == '\n') ? m + 1 : 0; if (m == 4) break; }
      if (!head.toString("US-ASCII").startsWith("HTTP/1.0 200") && !head.toString("US-ASCII").startsWith("HTTP/1.1 200")) { Log.w(TAG, "TEST clip fetch " + name + " not found"); return f; }
      f.getParentFile().mkdirs();
      try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { byte[] buf = new byte[8192]; int n; while ((n = in.read(buf)) > 0) o.write(buf, 0, n); }
      Log.i(TAG, "TEST clip fetched " + name + " " + f.length());
    } catch (Exception e) { Log.w(TAG, "TEST clip fetch " + name + " failed: " + e); }
    return f;
  }

  void testHearClip(String name) {
    if (!testMode()) return;
    new Thread(() -> { final java.io.File cf = testClipFile(name); ui.post(() -> {
      try {
        if (ear == null) { Log.w(TAG, "TEST no ear yet"); return; }
        if (!ear.on()) ear.start();
        int c = ear.feedWav(cf);
        Log.i(TAG, "TEST clip " + name + " chunks " + c + " mode " + ear.mode + (resumed ? "" : " (app behind)"));
      } catch (Exception e) { Log.w(TAG, "TEST clip " + name + " failed: " + e); }
    }); }).start();
  }

  void takeIntent(Intent i) {
    if (i == null) return;
    String b = i.getStringExtra("chitti_js_b64");
    if (b != null) {
      i.removeExtra("chitti_js_b64");
      if (testMode()) {
        try { String code = new String(android.util.Base64.decode(b, android.util.Base64.DEFAULT), StandardCharsets.UTF_8);
          if (pageReady) js(code); else pendingJs = code; } catch (Exception e) { Log.w(TAG, "test js", e); }
      }
    }
    String say = i.getStringExtra("say");
    if (say != null) {
      pendingSay = say;
      pendingKind = i.getStringExtra("kind");
      i.removeExtra("say");
    }
  }

  @Override
  protected void onResume() {
    super.onResume();
    resumed = true;
    live = this;
    sendPerms();
    Robot.clearFrontNotice(this);
    if (earWanted) earOn();
    else if (loopOn) ui.postDelayed(restart, 600);
  }

  @Override
  protected void onPause() {
    super.onPause();
    resumed = false;
    stopListen();
    if (!Robot.on(this)) earOff(); // robot phone: keep listening for హాయ్ చిట్టి even behind another app or with the screen off
  }

  @SuppressWarnings("deprecation")
  void robotWindow(boolean on) {
    if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(on); setTurnScreenOn(on); }
    int f = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD;
    if (on) getWindow().addFlags(f); else getWindow().clearFlags(f);
    if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  }

  // ---------- Chitti's own ears (offline Telugu, no Google screen) ----------
  volatile long muteUntil = 0;
  org.vosk.Model earModel = null;
  Ear ear = null;
  boolean earWanted = false, earFailed = false, awaitCmd = false, follow = false;
  final Runnable earSafety = () -> {
    if (ear == null || !ear.on() || speaking) return;
    if (awaitCmd) { awaitCmd = false; ear.hearCommand(); js("chittiMic('listening')"); }
    else if (ear.mode == 0) { ear.waitWake(); js("chittiMic('wake')"); }
  };

  void loadEar() {
    js("chittiMic('loading')");
    long t0 = System.currentTimeMillis();
    try {
      org.vosk.android.StorageService.unpack(this, "model-te", "model", m -> {
        earModel = m;
        try {
          ear = new Ear(m, this, testMode());
          Log.i(TAG, "EAR ready in " + (System.currentTimeMillis() - t0) + " ms");
          js("window.chittiEar&&chittiEar('ready')");
          if (earWanted && resumed) earOn(); else js("chittiMic('idle')");
        } catch (Exception e) { earBroken("recognizer: " + e); }
      }, e -> earBroken("unpack: " + e));
    } catch (Throwable e) { earBroken("load: " + e); }
  }

  void earBroken(String why) {
    Log.w(TAG, "EAR failed " + why);
    earFailed = true;
    ear = null;
    js("window.chittiEar&&chittiEar('fail')");
    if (earWanted) { loopOn = true; startListen(); } // last resort: the phone's Google listener inside the app
  }

  void earOn() {
    if (ear == null) { if (earFailed && earWanted) { loopOn = true; startListen(); } return; }
    if (!has(Manifest.permission.RECORD_AUDIO)) { js("chittiMic('error:perm')"); return; }
    loopOn = false;
    stopListen();
    ear.start();
    if (ear.mode == 0 && !awaitCmd) ear.waitWake();
    if (!speaking) js("chittiMic('wake')");
  }

  void earOff() { awaitCmd = false; if (ear != null) ear.stop(); }

  void earAfterSpeech() {
    if (ear == null || !ear.on()) return;
    if (awaitCmd) { awaitCmd = false; ear.hearCommand(); js("chittiMic('listening')"); }
    else if (ear.mode == 0) { ear.waitWake(); js("chittiMic('wake')"); }
  }

  @Override public boolean earMuted() { return System.currentTimeMillis() < muteUntil; }

  @Override public void earWake() {
    ui.post(() -> {
      Log.i(TAG, "WOKE");
      follow = false;
      if (!resumed && Robot.on(this)) Robot.front(this, "wake");
      awaitCmd = true;
      js("chittiWoke()");
      ui.removeCallbacks(earSafety);
      ui.postDelayed(earSafety, 2500); // if the voice does not start, listen anyway
    });
  }

  @Override public void earCommand(String text) {
    ui.post(() -> {
      awaitCmd = false;
      follow = false;
      if (!resumed && Robot.on(this)) Robot.front(this, "command"); // wake the screen and come to the front, as for హాయ్ చిట్టి
      js("chittiHeard(" + q(text) + ",true,true)");
      ui.removeCallbacks(earSafety);
      ui.postDelayed(earSafety, 4000); // if nothing is said back, go back to waiting for హాయ్ చిట్టి
    });
  }

  @Override public void earPartial(String text) { ui.post(() -> js("chittiHeard(" + q(text) + ",false)")); }

  @Override public void earQuiet() {
    ui.post(() -> {
      if (follow) { follow = false; Log.i(TAG, "EAR follow-up ended"); if (ear != null && ear.on()) ear.waitWake(); js("chittiMic('wake')"); return; }
      js("chittiMic('nomatch')");
      if (ear != null && ear.on()) ear.waitWake();
    });
  }

  /** Chitti asked a question: after it finishes speaking, hear the answer without needing హాయ్ చిట్టి again. */
  void earFollow() {
    if (ear == null || !ear.on()) return;
    awaitCmd = true;
    follow = true;
    Log.i(TAG, "EAR follow-up after speaking");
    if (!speaking) earAfterSpeech();
  }

  @Override public void earMicFailed() { ui.post(() -> js("chittiMic('error:audio')")); }

  /** Face tap: listen for a command right now, inside the app. */
  void earTap() {
    if (ear == null) { listenTap(); return; }
    try { if (tts != null) tts.stop(); } catch (Exception ignored) {}
    speaking = false;
    muteUntil = 0;
    awaitCmd = false;
    if (!ear.on()) { if (!has(Manifest.permission.RECORD_AUDIO)) { js("chittiMic('error:perm')"); return; } loopOn = false; stopListen(); ear.start(); }
    ear.hearCommand();
    Log.i(TAG, "EAR tap");
    js("chittiMic('listening')");
  }

  @Override
  protected void onDestroy() {
    if (live == this) live = null;
    try { if (sr != null) sr.destroy(); } catch (Exception ignored) {}
    try { if (tts != null) tts.shutdown(); } catch (Exception ignored) {}
    try { if (ear != null) ear.close(); } catch (Exception ignored) {}
    net.shutdownNow();
    super.onDestroy();
  }

  @SuppressWarnings("deprecation")
  @Override
  public void onBackPressed() {
    web.evaluateJavascript("window.chittiBack?chittiBack():false", v -> {
      if (!"true".equals(v) && !Robot.on(this)) moveTaskToBack(true);
    });
  }

  // ---------- JS helpers ----------
  static String q(String s) { return JSONObject.quote(s == null ? "" : s); }

  String lastMic = null;
  void js(String code) {
    // The mic state can change before the page has loaded; keep the newest one and send it when ready.
    if (code.startsWith("chittiMic(") && !pageReady) { lastMic = code; return; }
    ui.post(() -> { if (web != null) web.evaluateJavascript("try{" + code + "}catch(e){console.log('cb '+e)}", null); });
  }

  boolean has(String p) {
    return Build.VERSION.SDK_INT < 23 || checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED;
  }

  void sendPerms() {
    if (!pageReady) return;
    try {
      JSONObject o = new JSONObject();
      o.put("mic", has(Manifest.permission.RECORD_AUDIO));
      o.put("contacts", has(Manifest.permission.READ_CONTACTS));
      o.put("call", has(Manifest.permission.CALL_PHONE));
      o.put("notify", Build.VERSION.SDK_INT < 33 || has(Manifest.permission.POST_NOTIFICATIONS));
      o.put("speech", SpeechRecognizer.isRecognitionAvailable(this));
      js("window.chittiPerms&&chittiPerms(" + o + ")");
    } catch (Exception ignored) {}
  }

  void sendTts() { if (pageReady) js("window.chittiTts&&chittiTts(" + q(ttsState) + ")"); }

  // ---------- Voice out ----------
  void initTts() {
    TextToSpeech.OnInitListener l = st -> {
      if (st != TextToSpeech.SUCCESS) { ttsState = "none"; ttsFailed = true; sendTts(); if (pendingText != null) { pendingText = null; js("chittiSpoke()"); resumeLoop(); } return; }
      ttsReady = true;
      int r = tts.setLanguage(new Locale("te", "IN"));
      ttsState = (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) ? "missing" : "ok";
      if (!ttsState.equals("ok")) {
        // No Telugu voice on this phone yet: use the Indian English voice so Chitti still talks (text is also on screen).
        int r2 = tts.setLanguage(new Locale("en", "IN"));
        if (r2 == TextToSpeech.LANG_MISSING_DATA || r2 == TextToSpeech.LANG_NOT_SUPPORTED) tts.setLanguage(Locale.getDefault());
      }
      Log.i(TAG, "TTS ready: " + ttsState + " engine " + tts.getDefaultEngine());
      tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
          .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
      tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
        @Override public void onStart(String id) {}
        @Override public void onDone(String id) { ui.post(() -> spokeDone(id)); }
        @Override public void onError(String id) { ui.post(() -> spokeDone(id)); }
        @Override public void onStop(String id, boolean interrupted) { ui.post(() -> spokeDone(id)); }
      });
      sendTts();
      if (pendingText != null) { String t = pendingText; pendingText = null; speakNow(t, pendingRate); }
    };
    boolean google = false;
    try { getPackageManager().getPackageInfo("com.google.android.tts", 0); google = true; } catch (Exception ignored) {}
    tts = google ? new TextToSpeech(this, l, "com.google.android.tts") : new TextToSpeech(this, l);
    // If the voice engine never starts (battery saver, no engine), do not leave Chitti waiting forever.
    ui.postDelayed(() -> {
      if (!ttsReady && !ttsFailed) {
        Log.w(TAG, "TTS did not start in 8s");
        ttsFailed = true; ttsState = "none"; sendTts();
        if (pendingText != null) { pendingText = null; speaking = false; js("chittiSpoke()"); resumeLoop(); }
      }
    }, 8000);
  }

  int uttN = 0;
  String lastUtt = "";

  String pendingText = null; float pendingRate = 1f; boolean ttsFailed = false;

  void speakNow(String text, float r) {
    Log.i(TAG, "SPEAK: " + text);
    stopListen();
    if (!ttsReady && !ttsFailed && text != null && !text.trim().isEmpty()) { pendingText = text; pendingRate = r; speaking = true; return; }
    if (!ttsReady || text == null || text.trim().isEmpty()) { speaking = false; js("chittiSpoke()"); resumeLoop(); return; }
    speaking = true;
    muteUntil = Long.MAX_VALUE;
    rate = r;
    tts.setSpeechRate(Math.max(0.6f, Math.min(1.6f, r)));
    lastUtt = "u" + (++uttN);
    Bundle p = new Bundle();
    p.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, 1f);
    int res = tts.speak(text, TextToSpeech.QUEUE_FLUSH, p, lastUtt);
    Log.i(TAG, "TTS speak result " + res + " id " + lastUtt);
    if (res != TextToSpeech.SUCCESS) spokeDone(lastUtt);
  }

  void spokeDone(String id) {
    if (!lastUtt.equals(id) || !speaking) return;
    Log.i(TAG, "SPOKE " + id);
    speaking = false;
    muteUntil = System.currentTimeMillis() + 350; // let the last sound fade before the ears open again
    earAfterSpeech();
    js("chittiSpoke()");
    resumeLoop();
  }

  void resumeLoop() { if (loopOn) { ui.removeCallbacks(restart); ui.postDelayed(restart, 250); } }

  // ---------- Voice in ----------
  final RecognitionListener rl = new RecognitionListener() {
    @Override public void onReadyForSpeech(Bundle p) { gotReady = true; Log.i(TAG, "LISTEN ready tap=" + tapMode); js("chittiMic('listening')"); }
    @Override public void onBeginningOfSpeech() { errRun = 0; hardRun = 0; quietRun = 0; js("chittiMic('hearing')"); }
    @Override public void onRmsChanged(float v) {}
    @Override public void onBufferReceived(byte[] b) {}
    @Override public void onEndOfSpeech() { js("chittiMic('thinking')"); }

    @Override public void onError(int e) {
      listening = false;
      long sinceStart = System.currentTimeMillis() - listenAt;
      boolean quiet = (e == SpeechRecognizer.ERROR_NO_MATCH || e == SpeechRecognizer.ERROR_SPEECH_TIMEOUT);
      // A "no match" that comes back at once (under a second) means the recognizer is not really listening.
      if (quiet && (sinceStart > 1500 || gotReady && sinceStart > 900)) {
        hardRun = 0;
        if (tapMode && !loopOn) {
          // One tap, one listen: nothing was said, so just say so and wait for the next tap.
          tapMode = false;
          quietBeeps(false);
          Log.i(TAG, "LISTEN tap quiet");
          js("chittiMic('nomatch')");
          return;
        }
        quietRun++;
        js("chittiMic('idle')");
        // Quiet room: wait a little longer between rounds so the mic does not flicker on and off.
        if (loopOn) { ui.removeCallbacks(restart); ui.postDelayed(restart, quietRun > 3 ? 1200 : 300); }
        return;
      }
      String tell;
      boolean fresh = true;
      switch (e) {
        case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS: tell = "perm"; break;
        case SpeechRecognizer.ERROR_NETWORK:
        case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
        case SpeechRecognizer.ERROR_SERVER: tell = "net"; fresh = false; break;
        case SpeechRecognizer.ERROR_AUDIO: tell = "audio"; break;
        case SpeechRecognizer.ERROR_RECOGNIZER_BUSY: tell = "busy"; break;
        case 12: case 13: tell = "lang"; break;
        default: tell = "code" + e;
      }
      hardRun++;
      errRun++;
      Log.w(TAG, "speech error " + e + " after " + sinceStart + "ms, run " + hardRun);
      if (fresh) { try { if (sr != null) sr.destroy(); } catch (Exception ignored) {} sr = null; }
      if (e == 12 || e == 13) useGoogle = !useGoogle; // try the other recognizer once
      if (tapMode && !tell.equals("perm")) {
        // The listener inside the app did not work on this tap: use Google's own voice screen once.
        tapMode = false;
        quietBeeps(false);
        Log.i(TAG, "LISTEN tap failed " + tell + ", trying Google voice screen");
        listenDialog();
        return;
      }
      tapMode = false;
      if (tell.equals("perm") || hardRun >= 6) {
        // Stop looping: the face tap still works (it uses Google's own voice screen).
        loopOn = false;
        quietBeeps(false);
        js("chittiMic('error:" + (tell.equals("perm") ? "perm" : "stuck:" + tell) + "')");
        return;
      }
      js("chittiMic('error:" + tell + "')");
      long wait = Math.min(15000, 600L << Math.min(hardRun, 5)); // 1.2s, 2.4s, 4.8s, 9.6s, 15s
      if (loopOn) { ui.removeCallbacks(restart); ui.postDelayed(restart, wait); }
    }

    @Override public void onResults(Bundle r) {
      listening = false;
      tapMode = false;
      ArrayList<String> t = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
      String best = t != null && !t.isEmpty() ? t.get(0) : "";
      if (!best.isEmpty()) js("chittiHeard(" + q(best) + ",true)");
      else js("chittiMic('idle')");
      if (loopOn && !speaking) { ui.removeCallbacks(restart); ui.postDelayed(restart, 1500); }
    }

    @Override public void onPartialResults(Bundle r) {
      ArrayList<String> t = r.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
      if (t != null && !t.isEmpty() && !t.get(0).isEmpty()) js("chittiHeard(" + q(t.get(0)) + ",false)");
    }

    @Override public void onEvent(int type, Bundle p) {}
  };

  void startListen() {
    ui.removeCallbacks(restart);
    if (!resumed || speaking || listening) return;
    if (!has(Manifest.permission.RECORD_AUDIO)) { js("chittiMic('error:perm')"); return; }
    if (!SpeechRecognizer.isRecognitionAvailable(this)) { js("chittiMic('error:none')"); return; }
    try {
      if (sr != null && listening) { try { sr.cancel(); } catch (Exception ignored) {} }
      if (sr == null) {
        ComponentName g = useGoogle ? googleRecognizer() : null;
        sr = g != null ? SpeechRecognizer.createSpeechRecognizer(this, g) : SpeechRecognizer.createSpeechRecognizer(this);
        sr.setRecognitionListener(rl);
      }
      Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "te-IN");
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "te-IN");
      i.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
      i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 3);
      i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, getPackageName());
      i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_COMPLETE_SILENCE_LENGTH_MILLIS, 1400);
      i.putExtra(RecognizerIntent.EXTRA_SPEECH_INPUT_POSSIBLY_COMPLETE_SILENCE_LENGTH_MILLIS, 1200);
      quietBeeps(true);
      gotReady = false;
      listenAt = System.currentTimeMillis();
      sr.startListening(i);
      listening = true;
      Log.i(TAG, "LISTEN start tap=" + tapMode + " google=" + (useGoogle && googleRecognizer() != null));
    } catch (Exception e) {
      Log.w(TAG, "listen", e);
      listening = false;
      try { if (sr != null) sr.destroy(); } catch (Exception ignored) {}
      sr = null;
      hardRun++;
      if (tapMode) { tapMode = false; listenDialog(); return; }
      js("chittiMic('error:code0')");
      if (loopOn && hardRun < 6) ui.postDelayed(restart, 2000);
    }
  }

  boolean useGoogle = true;
  boolean tapMode = false;

  /** Face tap: listen once inside the app. No other app opens. */
  void listenTap() {
    try { if (tts != null) tts.stop(); } catch (Exception ignored) {}
    speaking = false;
    if (sr != null && listening) { try { sr.cancel(); } catch (Exception ignored) {} }
    listening = false;
    hardRun = 0;
    if (!has(Manifest.permission.RECORD_AUDIO)) { js("chittiMic('error:perm')"); return; }
    if (!SpeechRecognizer.isRecognitionAvailable(this)) { Log.i(TAG, "LISTEN tap: no recognizer in phone"); listenDialog(); return; }
    tapMode = true;
    startListen();
  }

  /** The app that shows Google's voice screen. Never Google Translate or any other app that only borrows the mic. */
  String voiceScreenApp() {
    try {
      Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
      List<ResolveInfo> l = getPackageManager().queryIntentActivities(i, 0);
      String other = null;
      for (ResolveInfo r : l) {
        if (r.activityInfo == null) continue;
        String pk = r.activityInfo.packageName;
        if ("com.google.android.googlequicksearchbox".equals(pk)) return pk;
        if (pk.contains("translate") || pk.equals(getPackageName())) continue;
        if (other == null) other = pk;
      }
      return other;
    } catch (Exception e) { return null; }
  }

  /** Google's recognizer understands Telugu best; some phones (Xiaomi, Vivo) set their own as default. */
  ComponentName googleRecognizer() {
    try {
      List<ResolveInfo> l = getPackageManager().queryIntentServices(new Intent(RecognitionService.SERVICE_INTERFACE), 0);
      for (ResolveInfo r : l) {
        if (r.serviceInfo != null && "com.google.android.googlequicksearchbox".equals(r.serviceInfo.packageName))
          return new ComponentName(r.serviceInfo.packageName, r.serviceInfo.name);
      }
    } catch (Exception ignored) {}
    return null;
  }

  /** Google's own voice screen: works even where the background recognizer does not. */
  void listenDialog() {
    stopListen();
    try {
      Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "te-IN");
      i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, "te-IN");
      i.putExtra(RecognizerIntent.EXTRA_PROMPT, "చిట్టి వింటోంది… చెప్పండి");
      String app = voiceScreenApp();
      Log.i(TAG, "VOICE SCREEN app=" + app);
      if (app == null) { js("chittiMic('error:none')"); return; }
      i.setPackage(app);
      startActivityForResult(i, REQ_SPEECH);
      js("chittiMic('dialog')");
    } catch (Exception e) {
      js("chittiMic('error:none')");
    }
  }

  void stopListen() {
    ui.removeCallbacks(restart);
    if (sr != null && listening) { try { sr.cancel(); } catch (Exception ignored) {} }
    listening = false;
    quietBeeps(false);
  }

  boolean muted = false;

  /** The phone plays a short beep each time listening starts; while Chitti listens in a loop we keep those quiet. */
  void quietBeeps(boolean on) {
    if (on == muted) return;
    AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
    if (am == null) return;
    int dir = on ? AudioManager.ADJUST_MUTE : AudioManager.ADJUST_UNMUTE;
    for (int st : new int[]{AudioManager.STREAM_SYSTEM, AudioManager.STREAM_NOTIFICATION}) {
      try { am.adjustStreamVolume(st, dir, 0); } catch (Exception ignored) {}
    }
    muted = on;
  }

  // ---------- Links and apps ----------
  boolean openUrl(String url) {
    try {
      Uri u = Uri.parse(url);
      String sc = u.getScheme() == null ? "" : u.getScheme().toLowerCase(Locale.ROOT);
      Intent i;
      if (sc.equals("tel")) {
        i = new Intent(has(Manifest.permission.CALL_PHONE) ? Intent.ACTION_CALL : Intent.ACTION_DIAL, u);
      } else if (sc.equals("upi")) {
        i = Intent.createChooser(new Intent(Intent.ACTION_VIEW, u), "Pay with");
      } else if (sc.equals("sms") || sc.equals("smsto")) {
        i = new Intent(Intent.ACTION_SENDTO, u);
      } else {
        i = new Intent(Intent.ACTION_VIEW, u);
      }
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      startActivity(i);
      return true;
    } catch (ActivityNotFoundException | SecurityException e) {
      if (url.startsWith("tel:")) {
        try { startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; } catch (Exception ignored) {}
      }
      return false;
    } catch (Exception e) {
      return false;
    }
  }

  boolean youtube(String query) {
    try {
      Intent i = new Intent(Intent.ACTION_SEARCH);
      i.setPackage("com.google.android.youtube");
      i.putExtra("query", query);
      i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
      startActivity(i);
      return true;
    } catch (Exception e) {
      return openUrl("https://www.youtube.com/results?search_query=" + Uri.encode(query));
    }
  }

  String appsJson() {
    JSONArray a = new JSONArray();
    try {
      PackageManager pm = getPackageManager();
      Intent i = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
      List<ResolveInfo> l = pm.queryIntentActivities(i, 0);
      Set<String> seen = new HashSet<>();
      for (ResolveInfo r : l) {
        String p = r.activityInfo.packageName;
        if (!seen.add(p)) continue;
        JSONObject o = new JSONObject();
        o.put("l", String.valueOf(r.loadLabel(pm)));
        o.put("p", p);
        a.put(o);
      }
    } catch (Exception ignored) {}
    return a.toString();
  }

  String contactsJson() {
    JSONArray a = new JSONArray();
    if (!has(Manifest.permission.READ_CONTACTS)) return "null";
    try (Cursor c = getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
        new String[]{ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER},
        null, null, null)) {
      Set<String> seen = new HashSet<>();
      while (c != null && c.moveToNext()) {
        String n = c.getString(0), p = c.getString(1);
        if (n == null || p == null) continue;
        String d = p.replaceAll("\\D", "");
        if (d.length() > 10) d = d.substring(d.length() - 10);
        if (!seen.add(n + "|" + d)) continue;
        JSONObject o = new JSONObject();
        o.put("n", n);
        o.put("p", p);
        a.put(o);
      }
    } catch (Exception e) {
      Log.w(TAG, "contacts", e);
    }
    return a.toString();
  }

  // ---------- Photos ----------
  boolean chooseFile(ValueCallback<Uri[]> cb, boolean cameraFirst) {
    if (fileCb != null) fileCb.onReceiveValue(null);
    fileCb = cb;
    camUri = null;
    Intent cam = null;
    if (Build.VERSION.SDK_INT >= 29) {
      try {
        ContentValues v = new ContentValues();
        v.put(MediaStore.Images.Media.DISPLAY_NAME, "chitti_" + System.currentTimeMillis() + ".jpg");
        v.put(MediaStore.Images.Media.MIME_TYPE, "image/jpeg");
        v.put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Chitti");
        camUri = getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        if (camUri != null) {
          cam = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
          cam.putExtra(MediaStore.EXTRA_OUTPUT, camUri);
          cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
        }
      } catch (Exception e) { camUri = null; }
    }
    Intent gal = new Intent(Intent.ACTION_GET_CONTENT);
    gal.addCategory(Intent.CATEGORY_OPENABLE);
    gal.setType("image/*");
    Intent pick;
    if (cameraFirst && cam != null) {
      pick = Intent.createChooser(cam, "Photo");
      pick.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{gal});
    } else {
      pick = Intent.createChooser(gal, "Photo");
      if (cam != null) pick.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
    }
    try {
      startActivityForResult(pick, REQ_FILE);
      return true;
    } catch (Exception e) {
      fileCb = null;
      return false;
    }
  }

  @Override
  protected void onActivityResult(int req, int res, Intent data) {
    super.onActivityResult(req, res, data);
    if (req == REQ_SPEECH) {
      String best = "";
      if (res == RESULT_OK && data != null) {
        ArrayList<String> t = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (t != null && !t.isEmpty() && t.get(0) != null) best = t.get(0);
      }
      final String fb = best;
      ui.postDelayed(() -> js(fb.isEmpty() ? "chittiMic('idle')" : "chittiHeard(" + q(fb) + ",true,true)"), 300);
      return;
    }
    if (req == REQ_CONTACT) {
      String n = "", p = "";
      if (res == RESULT_OK && data != null && data.getData() != null) {
        try (Cursor c = getContentResolver().query(data.getData(), new String[]{ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER}, null, null, null)) {
          if (c != null && c.moveToFirst()) { n = c.getString(0); p = c.getString(1); }
        } catch (Exception e) { Log.w(TAG, "pick", e); }
      }
      final String fn = n == null ? "" : n, fp = p == null ? "" : p;
      ui.postDelayed(() -> js("window.chittiPicked&&chittiPicked(" + q(fn) + "," + q(fp) + ")"), 400);
      return;
    }
    if (req != REQ_FILE || fileCb == null) return;
    Uri[] out = null;
    if (res == RESULT_OK) {
      if (data != null && data.getData() != null) out = new Uri[]{data.getData()};
      else if (camUri != null) out = new Uri[]{camUri};
    } else if (camUri != null) {
      try { getContentResolver().delete(camUri, null, null); } catch (Exception ignored) {}
    }
    fileCb.onReceiveValue(out);
    fileCb = null;
  }

  // ---------- Permissions ----------
  void askPerms() {
    if (Build.VERSION.SDK_INT < 23) { sendPerms(); return; }
    List<String> want = new ArrayList<>();
    want.add(Manifest.permission.RECORD_AUDIO);
    if (Build.VERSION.SDK_INT >= 33) want.add(Manifest.permission.POST_NOTIFICATIONS);
    List<String> need = new ArrayList<>();
    for (String p : want) if (!has(p)) need.add(p);
    if (need.isEmpty()) { sendPerms(); if (loopOn) startListen(); return; }
    requestPermissions(need.toArray(new String[0]), REQ_PERM);
  }

  @Override
  public void onRequestPermissionsResult(int req, String[] p, int[] g) {
    super.onRequestPermissionsResult(req, p, g);
    if (req == REQ_CAM && camReq != null) {
      final android.webkit.PermissionRequest r = camReq; camReq = null;
      if (has(Manifest.permission.CAMERA)) r.grant(new String[]{android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else r.deny();
      return;
    }
    if (req == REQ_LOC) { int id = locWait; locWait = -1; if (id >= 0) locate(id); return; }
    sendPerms();
    if (earWanted && has(Manifest.permission.RECORD_AUDIO) && ear != null) { earOn(); return; }
    if (loopOn) ui.postDelayed(restart, 400);
  }

  // ---------- Network ----------
  static String readAll(InputStream in) throws Exception {
    if (in == null) return "";
    ByteArrayOutputStream b = new ByteArrayOutputStream();
    byte[] buf = new byte[8192];
    int n;
    while ((n = in.read(buf)) > 0 && b.size() < 2_000_000) b.write(buf, 0, n);
    return b.toString("UTF-8");
  }

  /** Returns {code, body}. */
  static Object[] http(String method, String url, String body, String key) throws Exception {
    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
    c.setConnectTimeout(15000);
    c.setReadTimeout(60000);
    c.setRequestMethod(method);
    c.setRequestProperty("User-Agent", "HiChitti/1.0 (Android)");
    if (key != null) c.setRequestProperty("x-goog-api-key", key);
    if (body != null) {
      c.setDoOutput(true);
      c.setRequestProperty("Content-Type", "application/json; charset=utf-8");
      try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); }
    }
    int code = c.getResponseCode();
    String text = readAll(code >= 400 ? c.getErrorStream() : c.getInputStream());
    c.disconnect();
    return new Object[]{code, text};
  }

  static final String[] MODELS = {"gemini-2.5-flash", "gemini-flash-latest", "gemini-2.0-flash"};

  void gemini(int id, String key, String prompt, String imagesJson) {
    net.execute(() -> {
      String err = "net";
      try {
        JSONArray parts = new JSONArray();
        parts.put(new JSONObject().put("text", prompt));
        JSONArray imgs = new JSONArray(imagesJson == null || imagesJson.isEmpty() ? "[]" : imagesJson);
        for (int i = 0; i < imgs.length(); i++) {
          parts.put(new JSONObject().put("inline_data",
              new JSONObject().put("mime_type", "image/jpeg").put("data", imgs.getString(i))));
        }
        for (String model : MODELS) {
          JSONObject gc = new JSONObject().put("responseMimeType", "application/json").put("temperature", 0.7);
          if (model.equals("gemini-2.5-flash")) gc.put("thinkingConfig", new JSONObject().put("thinkingBudget", 0));
          JSONObject req = new JSONObject()
              .put("contents", new JSONArray().put(new JSONObject().put("role", "user").put("parts", parts)))
              .put("generationConfig", gc);
          Object[] r = http("POST", "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent",
              req.toString(), key.trim());
          int code = (Integer) r[0];
          String body = (String) r[1];
          if (code == 200) {
            JSONObject o = new JSONObject(body);
            JSONArray cands = o.optJSONArray("candidates");
            StringBuilder sb = new StringBuilder();
            if (cands != null && cands.length() > 0) {
              JSONArray ps = cands.getJSONObject(0).optJSONObject("content") == null ? null
                  : cands.getJSONObject(0).getJSONObject("content").optJSONArray("parts");
              if (ps != null) for (int i = 0; i < ps.length(); i++) sb.append(ps.getJSONObject(i).optString("text", ""));
            }
            if (sb.length() == 0) { err = "empty"; break; }
            js("chittiGem(" + id + ",true," + q(sb.toString()) + ")");
            return;
          }
          String low = body.toLowerCase(Locale.ROOT);
          if (code == 400 && (low.contains("api key") || low.contains("api_key"))) { err = "bad_key"; break; }
          if (code == 401 || code == 403) { err = low.contains("location") || low.contains("region") ? "region" : "bad_key"; break; }
          if (code == 429) { err = "quota"; continue; }
          if (code == 404 || code == 400 || code >= 500) { err = code >= 500 ? "busy" : "model"; continue; }
          err = "http" + code;
          break;
        }
      } catch (Exception e) {
        Log.w(TAG, "gemini", e);
        err = "net";
      }
      js("chittiGem(" + id + ",false," + q(err) + ")");
    });
  }

  void httpGet(int id, String url) {
    net.execute(() -> {
      try {
        if (!url.startsWith("https://")) throw new IllegalArgumentException("https only");
        Object[] r = http("GET", url, null, null);
        int code = (Integer) r[0];
        js("chittiHttp(" + id + "," + (code == 200) + "," + q((String) r[1]) + ")");
      } catch (Exception e) {
        js("chittiHttp(" + id + ",false,\"net\")");
      }
    });
  }

  // ---------- Where am I (the phone's own GPS) ----------
  boolean locOk() { return has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION); }

  @SuppressWarnings({"MissingPermission", "deprecation"})
  void locate(int id) {
    if (!locOk()) {
      if (locWait >= 0) { js("chittiLoc(" + id + ",false,'perm')"); return; }
      locWait = id;
      requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
      ui.postDelayed(() -> { if (locWait == id && !locOk()) { locWait = -1; js("chittiLoc(" + id + ",false,'perm')"); } }, 60000);
      return;
    }
    android.location.LocationManager lm = (android.location.LocationManager) getSystemService(LOCATION_SERVICE);
    if (lm == null) { js("chittiLoc(" + id + ",false,'none')"); return; }
    android.location.Location best = null;
    for (String pv : lm.getProviders(true)) {
      try { android.location.Location l = lm.getLastKnownLocation(pv); if (l != null && (best == null || l.getTime() > best.getTime())) best = l; } catch (Exception ignored) {}
    }
    if (best != null && System.currentTimeMillis() - best.getTime() < 10 * 60_000) { placeOf(id, best); return; }
    final android.location.Location old = best;
    final boolean[] done = {false};
    android.location.LocationListener ll = new android.location.LocationListener() {
      @Override public void onLocationChanged(android.location.Location l) { if (done[0]) return; done[0] = true; lm.removeUpdates(this); placeOf(id, l); }
      @Override public void onStatusChanged(String a, int b, Bundle c) {}
      @Override public void onProviderEnabled(String a) {}
      @Override public void onProviderDisabled(String a) {}
    };
    boolean asked = false;
    for (String pv : new String[]{android.location.LocationManager.NETWORK_PROVIDER, android.location.LocationManager.GPS_PROVIDER}) {
      try { if (lm.isProviderEnabled(pv)) { lm.requestLocationUpdates(pv, 0, 0, ll, Looper.getMainLooper()); asked = true; } } catch (Exception ignored) {}
    }
    if (!asked && old == null) { js("chittiLoc(" + id + ",false,'off')"); return; }
    final boolean asked2 = asked;
    ui.postDelayed(() -> {
      if (done[0]) return;
      done[0] = true;
      try { lm.removeUpdates(ll); } catch (Exception ignored) {}
      if (old != null) placeOf(id, old); else js("chittiLoc(" + id + ",false,'" + (asked2 ? "slow" : "off") + "')");
    }, 20000);
  }

  void placeOf(int id, android.location.Location l) {
    net.execute(() -> {
      JSONObject o = new JSONObject();
      try {
        o.put("lat", l.getLatitude()); o.put("lon", l.getLongitude()); o.put("acc", (int) l.getAccuracy());
        try {
          android.location.Geocoder g = new android.location.Geocoder(this, new java.util.Locale("te", "IN"));
          @SuppressWarnings("deprecation") List<android.location.Address> as = g.getFromLocation(l.getLatitude(), l.getLongitude(), 1);
          if (as != null && !as.isEmpty()) {
            android.location.Address a = as.get(0);
            o.put("sub", a.getSubLocality()); o.put("town", a.getLocality()); o.put("district", a.getSubAdminArea());
            o.put("state", a.getAdminArea()); o.put("line", a.getAddressLine(0));
          }
        } catch (Exception e) { Log.w(TAG, "geocoder " + e); }
      } catch (Exception ignored) {}
      Log.i(TAG, "LOC " + o);
      js("chittiLoc(" + id + ",true," + q(o.toString()) + ")");
    });
  }

  void lanGet(int id, String url) {
    net.execute(() -> {
      try {
        Object[] r = Home.get(url, 4000);
        Log.i(TAG, "HOME " + url + " -> " + r[0]);
        js("chittiLan(" + id + "," + ((Integer) r[0] == 200) + "," + q((String) r[1]) + ")");
      } catch (Exception e) {
        Log.i(TAG, "HOME " + url + " failed: " + e);
        js("chittiLan(" + id + ",false," + q(e instanceof SecurityException ? "notlocal" : "noreach") + ")");
      }
    });
  }

  /** Called by ReminderReceiver while Chitti is open, so Chitti also says it aloud. */
  void reminderNow(String msg, String kind) {
    ui.post(() -> { if (resumed && pageReady) js("chittiRemind(" + q(msg) + "," + q(kind) + ")"); });
  }

  // ---------- Bridge for the page ----------
  class Bridge {
    @JavascriptInterface public void speak(String t, float r) { ui.post(() -> speakNow(t, r)); }

    @JavascriptInterface public void stopSpeak() {
      ui.post(() -> {
        try { if (tts != null) tts.stop(); } catch (Exception ignored) {}
        if (speaking) { speaking = false; js("chittiSpoke()"); }
        resumeLoop();
      });
    }

    @JavascriptInterface public void listenLoop(boolean on) {
      ui.post(() -> {
        earWanted = on || Robot.on(MainActivity.this); // the robot phone always listens
        boolean on2 = earWanted;
        if (ear != null || !earFailed) { loopOn = false; stopListen(); if (on2) earOn(); else earOff(); return; }
        loopOn = on; if (on) { hardRun = 0; if (!speaking) startListen(); } else stopListen();
      });
    }

    @JavascriptInterface public boolean earReady() { return ear != null; }

    @JavascriptInterface public void earFollow() { ui.post(MainActivity.this::earFollow); }

    @JavascriptInterface public void locate(int id) { ui.post(() -> MainActivity.this.locate(id)); }

    @JavascriptInterface public void lanGet(int id, String url) { MainActivity.this.lanGet(id, url); }

    @JavascriptInterface public boolean camOk() { return has(Manifest.permission.CAMERA); }

    @JavascriptInterface public String robotInfo() { return Robot.info(MainActivity.this); }

    @JavascriptInterface public void setRobot(boolean on) {
      ui.post(() -> {
        Robot.set(MainActivity.this, on);
        robotWindow(on);
        if (on) { earWanted = true; if (!has(Manifest.permission.RECORD_AUDIO)) askPerms(); else earOn(); }
      });
    }

    @JavascriptInterface public boolean robotStep(String what) { return Robot.step(MainActivity.this, what); }

    @JavascriptInterface public void testHear(String name) { testHearClip(name); }

    @JavascriptInterface public void listenNow() {
      ui.post(() -> {
        try { if (tts != null) tts.stop(); } catch (Exception ignored) {}
        speaking = false;
        if (listening) { try { sr.cancel(); } catch (Exception ignored) {} listening = false; }
        hardRun = 0;
        startListen();
      });
    }

    @JavascriptInterface public void listenDialog() { ui.post(MainActivity.this::listenDialog); }

    @JavascriptInterface public void listenTap() { ui.post(MainActivity.this::earTap); }

    @JavascriptInterface public void stopListening() { ui.post(MainActivity.this::stopListen); }

    @JavascriptInterface public void gemini(int id, String key, String prompt, String imgs) { MainActivity.this.gemini(id, key, prompt, imgs); }

    @JavascriptInterface public void httpGet(int id, String url) { MainActivity.this.httpGet(id, url); }

    @JavascriptInterface public void openUrl(String u) { ui.post(() -> MainActivity.this.openUrl(u)); }

    @JavascriptInterface public void youtube(String qy) { ui.post(() -> MainActivity.this.youtube(qy)); }

    @JavascriptInterface public void call(String num) {
      String d = num == null ? "" : num.replaceAll("[^0-9+]", "");
      if (!d.isEmpty()) ui.post(() -> MainActivity.this.openUrl("tel:" + d));
    }

    @JavascriptInterface public String contacts() { return contactsJson(); }

    @JavascriptInterface public String apps() { return appsJson(); }

    @JavascriptInterface public boolean openPkg(String pkg) {
      try {
        Intent i = getPackageManager().getLaunchIntentForPackage(pkg);
        if (i == null) return false;
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        ui.post(() -> { try { startActivity(i); } catch (Exception ignored) {} });
        return true;
      } catch (Exception e) { return false; }
    }

    @JavascriptInterface public boolean setAlarm(int h, int m, String label, boolean daily) {
      try {
        Intent i = new Intent(AlarmClock.ACTION_SET_ALARM);
        i.putExtra(AlarmClock.EXTRA_HOUR, h);
        i.putExtra(AlarmClock.EXTRA_MINUTES, m);
        i.putExtra(AlarmClock.EXTRA_MESSAGE, label == null ? "Chitti" : label);
        i.putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        i.putExtra(AlarmClock.EXTRA_VIBRATE, true);
        if (daily) {
          ArrayList<Integer> days = new ArrayList<>();
          for (int d = Calendar.SUNDAY; d <= Calendar.SATURDAY; d++) days.add(d);
          i.putExtra(AlarmClock.EXTRA_DAYS, days);
        }
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(i);
        Log.i(TAG, "ALARM set " + h + ":" + m + " daily=" + daily);
        return true;
      } catch (Exception e) { Log.w(TAG, "alarm", e); return false; }
    }

    @JavascriptInterface public boolean setTimer(int sec, String label) {
      try {
        Intent i = new Intent(AlarmClock.ACTION_SET_TIMER);
        i.putExtra(AlarmClock.EXTRA_LENGTH, Math.max(1, sec));
        i.putExtra(AlarmClock.EXTRA_MESSAGE, label == null ? "Chitti" : label);
        i.putExtra(AlarmClock.EXTRA_SKIP_UI, true);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        startActivity(i);
        Log.i(TAG, "TIMER set " + sec);
        return true;
      } catch (Exception e) { Log.w(TAG, "timer", e); return false; }
    }

    @JavascriptInterface public boolean showAlarms() {
      try { startActivity(new Intent(AlarmClock.ACTION_SHOW_ALARMS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); return true; }
      catch (Exception e) { return false; }
    }

    @JavascriptInterface public void syncRem(String json) { Rem.save(MainActivity.this, json); }

    @JavascriptInterface public void copy(String t) {
      ui.post(() -> {
        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
        if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("Chitti", t));
      });
    }

    @JavascriptInterface public void keepOn(boolean on) {
      ui.post(() -> {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      });
    }

    @SuppressWarnings("deprecation")
    @JavascriptInterface public void fullscreen(boolean on) {
      ui.post(() -> {
        int f = View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY;
        getWindow().getDecorView().setSystemUiVisibility(on ? f : 0);
      });
    }

    @JavascriptInterface public void askPerms() { ui.post(MainActivity.this::askPerms); }

    @JavascriptInterface public void installTts() {
      ui.post(() -> {
        try { startActivity(new Intent(TextToSpeech.Engine.ACTION_INSTALL_TTS_DATA).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); }
        catch (Exception e) {
          try { startActivity(new Intent("com.android.settings.TTS_SETTINGS").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) {}
        }
      });
    }

    @JavascriptInterface public void appSettings() {
      ui.post(() -> {
        try {
          startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()))
              .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Exception ignored) {}
      });
    }

    @JavascriptInterface public String version() { return "1.4"; }

    @JavascriptInterface public boolean pickContact() {
      ui.post(() -> {
        try { startActivityForResult(new Intent(Intent.ACTION_PICK, ContactsContract.CommonDataKinds.Phone.CONTENT_URI), REQ_CONTACT); }
        catch (Exception e) { js("window.chittiPicked&&chittiPicked('','')"); }
      });
      return true;
    }

    @JavascriptInterface public boolean torch(boolean on) {
      try {
        android.hardware.camera2.CameraManager cm = (android.hardware.camera2.CameraManager) getSystemService(Context.CAMERA_SERVICE);
        for (String id : cm.getCameraIdList()) {
          Boolean f = cm.getCameraCharacteristics(id).get(android.hardware.camera2.CameraCharacteristics.FLASH_INFO_AVAILABLE);
          if (f != null && f) { cm.setTorchMode(id, on); return true; }
        }
      } catch (Exception e) { Log.w("Chitti", "torch", e); }
      return false;
    }

    @JavascriptInterface public void volume(String dir) {
      ui.post(() -> {
        try {
          AudioManager am = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
          int st = AudioManager.STREAM_MUSIC, max = am.getStreamMaxVolume(st), cur = am.getStreamVolume(st);
          int v = "down".equals(dir) ? Math.max(0, cur - Math.max(1, max / 5)) : "mute".equals(dir) ? 0 : "max".equals(dir) ? max : Math.min(max, cur + Math.max(1, max / 5));
          am.setStreamVolume(st, v, AudioManager.FLAG_SHOW_UI);
        } catch (Exception e) { Log.w("Chitti", "volume", e); }
      });
    }

    @JavascriptInterface public boolean charging() {
      try {
        android.os.BatteryManager bm = (android.os.BatteryManager) getSystemService(Context.BATTERY_SERVICE);
        return bm.isCharging();
      } catch (Exception e) { return false; }
    }

    @JavascriptInterface public int battery() {
      try {
        android.os.BatteryManager bm = (android.os.BatteryManager) getSystemService(Context.BATTERY_SERVICE);
        return bm.getIntProperty(android.os.BatteryManager.BATTERY_PROPERTY_CAPACITY);
      } catch (Exception e) { return -1; }
    }
  }
}
