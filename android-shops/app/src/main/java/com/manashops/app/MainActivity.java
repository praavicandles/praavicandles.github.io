package com.manashops.app;

import android.Manifest;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.pm.PackageManager;
import android.media.AudioManager;
import android.media.ToneGenerator;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.view.View;
import android.view.autofill.AutofillManager;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.fragment.app.FragmentActivity;

import com.google.firebase.messaging.FirebaseMessaging;

import java.lang.ref.WeakReference;

/** Opens one manashops page (a shop's Orders app or the admin). Links outside the app (WhatsApp, phone) open in their own apps.
 *  Photo and sheet pickers ("Choose photos", "Upload sheet") open the phone's gallery / files. */
public class MainActivity extends FragmentActivity {
  private static final String HOME = BuildConfig.HOME;
  private static final String SITE = "https://manashops.vercel.app/";
  private static final int PICK = 41;
  private WebView web;
  private ValueCallback<Uri[]> pending;
  private PhoneLock lock;
  private volatile String page = "";
  private static WeakReference<MainActivity> live = new WeakReference<>(null);

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    if (Build.VERSION.SDK_INT >= 21) getWindow().setStatusBarColor(Color.parseColor(BuildConfig.BAR));
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setAllowFileAccess(false);
    lock = new PhoneLock(this);
    Alerts.channel(this);
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
      requestPermissions(new String[]{ Manifest.permission.POST_NOTIFICATIONS }, 7);
    if (Build.VERSION.SDK_INT >= 26) web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_YES);
    web.addJavascriptInterface(new Bridge(), "ManaApp");
    web.setWebViewClient(new WebViewClient() {
      @Override public void onPageStarted(WebView v, String url, android.graphics.Bitmap icon) { page = url == null ? "" : url; }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return open(r.getUrl()); }
      @SuppressWarnings("deprecation")
      @Override public boolean shouldOverrideUrlLoading(WebView v, String url) { return open(Uri.parse(url)); }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (pending != null) pending.onReceiveValue(null);
        pending = cb;
        String type = "*/*";
        String[] acc = p.getAcceptTypes();
        if (acc != null) for (String a : acc) if (a != null && a.startsWith("image/")) { type = "image/*"; break; }
        Intent i = new Intent(Intent.ACTION_GET_CONTENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType(type);
        if (p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        try { startActivityForResult(Intent.createChooser(i, type.startsWith("image") ? "Choose photos" : "Choose file"), PICK); }
        catch (Exception e) { pending = null; cb.onReceiveValue(null); return false; }
        return true;
      }
    });
    setContentView(web);
    if (state != null) web.restoreState(state); else web.loadUrl(HOME);
  }

  @Override protected void onResume() { super.onResume(); live = new WeakReference<>(this); }
  @Override protected void onPause() { if (live.get() == this) live = new WeakReference<>(null); super.onPause(); }

  /** Send a message to the page (window.manaNative). Safe from any thread. */
  static void tell(String json) {
    MainActivity a = live.get();
    if (a == null) return;
    a.runOnUiThread(() -> { if (a.ours()) a.web.evaluateJavascript("window.manaNative&&window.manaNative(" + json + ")", null); });
  }

  static String q(String s) {
    if (s == null) return "null";
    StringBuilder b = new StringBuilder("\"");
    for (char c : s.toCharArray()) {
      if (c == '"' || c == '\\') b.append('\\').append(c);
      else if (c < 0x20 || c == 0x2028 || c == 0x2029) b.append(String.format("\\u%04x", (int) c));
      else b.append(c);
    }
    return b.append('"').toString();
  }

  /** Phone lock and alerts are offered only to the shop Orders page of manashops.vercel.app. */
  private boolean ours() { return page.startsWith(SITE + "app"); }

  /** What the Orders page can ask the phone. Every call checks that the page is ours. */
  private final class Bridge {
    @JavascriptInterface public boolean hasKey() { return ours() && lock.hasKey(); }
    @JavascriptInterface public String keyInfo() {
      if (!ours() || !lock.hasKey()) return "null";
      return "{\"device\":" + q(lock.device()) + ",\"shop\":" + q(lock.shop()) + "}";
    }
    /** The login worked: let the phone's Autofill (Google Password Manager) offer to save Shop ID + passcode. */
    @JavascriptInterface public void autofillCommit() {
      if (!ours() || Build.VERSION.SDK_INT < 26) return;
      runOnUiThread(() -> { try { AutofillManager af = getSystemService(AutofillManager.class); if (af != null) af.commit(); } catch (Exception ignored) { } });
    }
    @JavascriptInterface public boolean canLock() { return ours() && lock.canLock(); }
    @JavascriptInterface public String label() { return Build.MANUFACTURER + " " + Build.MODEL; }
    @JavascriptInterface public void unlock() {
      if (!ours()) return;
      runOnUiThread(() -> lock.unlock(new PhoneLock.Done() {
        @Override public void ok(String device, String key, String shop) {
          tell("{\"type\":\"unlock\",\"ok\":true,\"device\":" + q(device) + ",\"key\":" + q(key) + ",\"shop\":" + q(shop) + "}");
        }
        @Override public void fail(String why) { tell("{\"type\":\"unlock\",\"ok\":false,\"err\":" + q(why) + "}"); }
      }));
    }
    @JavascriptInterface public void saveKey(String shop, String device, String key) {
      if (!ours() || shop == null || device == null || key == null) return;
      runOnUiThread(() -> lock.save(shop, device, key, new PhoneLock.Done() {
        @Override public void ok(String d, String k, String s) { tell("{\"type\":\"saved\",\"ok\":true,\"device\":" + q(device) + "}"); }
        @Override public void fail(String why) { tell("{\"type\":\"saved\",\"ok\":false,\"device\":" + q(device) + ",\"err\":" + q(why) + "}"); }
      }));
    }
    @JavascriptInterface public void forget() { if (ours()) lock.forget(); }
    @JavascriptInterface public void pushToken() {
      if (!ours()) return;
      try {
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(t -> tell("{\"type\":\"push\",\"token\":" + q(t) + "}"));
      } catch (Exception e) { /* built without Firebase: no alerts */ }
    }
    @JavascriptInterface public void setBadge(int n) {
      if (!ours() || n > 0) return; // the number on the icon comes from the alert itself; 0 clears it
      NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
      if (nm != null) nm.cancelAll();
    }
    @JavascriptInterface public boolean beep() {
      try { new ToneGenerator(AudioManager.STREAM_NOTIFICATION, 80).startTone(ToneGenerator.TONE_PROP_BEEP2, 300); return true; }
      catch (Exception e) { return false; }
    }
  }

  @Override protected void onActivityResult(int req, int res, Intent data) {
    super.onActivityResult(req, res, data);
    if (req != PICK || pending == null) return;
    Uri[] out = null;
    if (res == RESULT_OK && data != null) {
      ClipData clip = data.getClipData();
      if (clip != null && clip.getItemCount() > 0) {
        out = new Uri[clip.getItemCount()];
        for (int k = 0; k < clip.getItemCount(); k++) out[k] = clip.getItemAt(k).getUri();
      } else if (data.getData() != null) out = new Uri[]{ data.getData() };
    }
    pending.onReceiveValue(out);
    pending = null;
  }

  private boolean open(Uri u) {
    String url = u.toString();
    if (url.startsWith(SITE + "app") || url.startsWith(SITE + "admin")) return false;
    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { /* no app for this link */ }
    return true;
  }

  @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }
  @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }
}
