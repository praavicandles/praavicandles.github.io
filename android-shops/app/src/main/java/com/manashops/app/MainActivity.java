package com.manashops.app;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

/** Opens one manashops page (a shop's Orders app or the admin). Links outside the app (WhatsApp, phone) open in their own apps.
 *  Photo and sheet pickers ("Choose photos", "Upload sheet") open the phone's gallery / files. */
public class MainActivity extends Activity {
  private static final String HOME = BuildConfig.HOME;
  private static final String SITE = "https://manashops.vercel.app/";
  private static final int PICK = 41;
  private WebView web;
  private ValueCallback<Uri[]> pending;

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    if (Build.VERSION.SDK_INT >= 21) getWindow().setStatusBarColor(Color.parseColor(BuildConfig.BAR));
    web = new WebView(this);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setAllowFileAccess(false);
    web.setWebViewClient(new WebViewClient() {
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
