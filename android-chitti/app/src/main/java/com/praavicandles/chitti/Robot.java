package com.praavicandles.chitti;

import android.app.KeyguardManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import org.json.JSONObject;

/** Robot phone mode: the phone sits inside the robot body, so Chitti must start and stay in front by itself. */
final class Robot {
  static final String TAG = "Chitti";
  static final String PREFS = "chitti_robot";
  static final String CH = "chitti_ear", CH_FRONT = "chitti_front";

  static boolean on(Context c) { return c.getSharedPreferences(PREFS, 0).getBoolean("robot", false); }

  static void set(Context c, boolean v) {
    c.getSharedPreferences(PREFS, 0).edit().putBoolean("robot", v).apply();
    try {
      c.getPackageManager().setComponentEnabledSetting(new ComponentName(c, "com.praavicandles.chitti.RobotHome"),
          v ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
          PackageManager.DONT_KILL_APP);
    } catch (Exception e) { Log.w(TAG, "home alias", e); }
    if (v) startService(c); else c.stopService(new Intent(c, ChittiService.class));
    Log.i(TAG, "ROBOT mode " + v);
  }

  static void startService(Context c) {
    try {
      Intent i = new Intent(c, ChittiService.class);
      if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
    } catch (Exception e) { Log.w(TAG, "ROBOT service start", e); }
  }

  static boolean isHome(Context c) {
    try {
      Intent h = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
      ResolveInfo r = c.getPackageManager().resolveActivity(h, PackageManager.MATCH_DEFAULT_ONLY);
      return r != null && r.activityInfo != null && c.getPackageName().equals(r.activityInfo.packageName);
    } catch (Exception e) { return false; }
  }

  static boolean battery(Context c) {
    if (Build.VERSION.SDK_INT < 23) return true;
    PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
    return pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName());
  }

  static boolean overlay(Context c) { return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c); }

  static boolean xiaomi() {
    String m = (Build.MANUFACTURER + " " + Build.BRAND).toLowerCase();
    return m.contains("xiaomi") || m.contains("redmi") || m.contains("poco");
  }

  static String info(Context c) {
    JSONObject o = new JSONObject();
    try {
      o.put("robot", on(c));
      o.put("home", isHome(c));
      o.put("battery", battery(c));
      o.put("overlay", overlay(c));
      o.put("xiaomi", xiaomi());
      KeyguardManager km = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
      o.put("lock", km != null && km.isKeyguardSecure());
      o.put("phone", Build.MANUFACTURER + " " + Build.MODEL + " · Android " + Build.VERSION.RELEASE);
    } catch (Exception ignored) {}
    return o.toString();
  }

  /** Opens the phone's own settings page for one setup step. The person taps Allow there. */
  static boolean step(Context c, String what) {
    String p = c.getPackageName();
    Intent[] tries;
    switch (what) {
      case "battery":
        tries = new Intent[]{
            new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, android.net.Uri.parse("package:" + p)),
            new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)};
        break;
      case "home":
        tries = new Intent[]{new Intent(Settings.ACTION_HOME_SETTINGS), new Intent(Settings.ACTION_SETTINGS)};
        break;
      case "overlay":
        tries = new Intent[]{
            new Intent("miui.intent.action.APP_PERM_EDITOR").setClassName("com.miui.securitycenter",
                "com.miui.permcenter.permissions.PermissionsEditorActivity").putExtra("extra_pkgname", p),
            new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, android.net.Uri.parse("package:" + p))};
        if (!xiaomi()) tries = new Intent[]{tries[1]};
        break;
      case "autostart":
        tries = new Intent[]{
            new Intent().setComponent(new ComponentName("com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity")),
            new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + p))};
        break;
      case "lock":
        tries = new Intent[]{new Intent(Settings.ACTION_SECURITY_SETTINGS), new Intent(Settings.ACTION_SETTINGS)};
        break;
      default:
        return false;
    }
    for (Intent i : tries) {
      try { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); c.startActivity(i); return true; } catch (Exception ignored) {}
    }
    return false;
  }

  static void channel(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm == null) return;
    if (nm.getNotificationChannel(CH) == null) {
      NotificationChannel ch = new NotificationChannel(CH, "Chitti listening", NotificationManager.IMPORTANCE_LOW);
      ch.setDescription("Shows while Chitti listens for హాయ్ చిట్టి in robot mode");
      ch.setShowBadge(false);
      nm.createNotificationChannel(ch);
    }
    if (nm.getNotificationChannel(CH_FRONT) == null) {
      NotificationChannel f = new NotificationChannel(CH_FRONT, "Chitti comes to the front", NotificationManager.IMPORTANCE_HIGH);
      f.setSound(null, null);
      f.enableVibration(false);
      f.setShowBadge(false);
      nm.createNotificationChannel(f);
    }
  }

  @SuppressWarnings("deprecation")
  static void wakeScreen(Context c) {
    try {
      PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
      if (pm == null || pm.isInteractive()) return;
      PowerManager.WakeLock w = pm.newWakeLock(PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP, "chitti:wake");
      w.acquire(10_000);
    } catch (Exception e) { Log.w(TAG, "wake screen", e); }
  }

  /** Brings Chitti's face to the front (after power on, on charge, or when someone says హాయ్ చిట్టి). */
  static void front(Context c, String why) {
    wakeScreen(c);
    Intent i = new Intent(c, MainActivity.class)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP)
        .putExtra("robot_why", why);
    try { c.startActivity(i); } catch (Exception e) { Log.w(TAG, "front", e); }
    // Newer Android blocks this from the background unless "Display over other apps" is allowed; a full-screen notice also works.
    if (Build.VERSION.SDK_INT >= 29 && !overlay(c)) {
      try {
        channel(c);
        PendingIntent pi = PendingIntent.getActivity(c, 7, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(c, CH_FRONT)
            .setSmallIcon(R.mipmap.ic_launcher).setContentTitle("చిట్టి").setContentText("చిట్టి వస్తోంది")
            .setFullScreenIntent(pi, true).setContentIntent(pi).setAutoCancel(true)
            .setCategory(Notification.CATEGORY_CALL).build();
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(77, n);
      } catch (Exception e) { Log.w(TAG, "front notice", e); }
    }
    Log.i(TAG, "ROBOT front: " + why);
  }

  static void clearFrontNotice(Context c) {
    try { ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(77); } catch (Exception ignored) {}
  }

  private Robot() {}
}
