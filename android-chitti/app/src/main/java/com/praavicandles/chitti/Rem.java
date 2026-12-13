package com.praavicandles.chitti;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

/** Reminders saved by the web app, scheduled with AlarmManager so they ring even when Chitti is closed. */
final class Rem {
  static final String PREFS = "chitti";
  static final String CHANNEL = "chitti_rem";

  private Rem() {}

  static void save(Context c, String json) {
    c.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("rem", json == null ? "[]" : json).apply();
    scheduleAll(c);
  }

  /** Next time this reminder should ring, or -1 when it is over. */
  static long nextAt(JSONObject r, long now) {
    try {
      String[] hm = r.optString("time", "").split(":");
      if (hm.length != 2) return -1;
      int h = Integer.parseInt(hm[0].trim()), m = Integer.parseInt(hm[1].trim());
      String rep = r.optString("repeat", "once");
      Calendar c = Calendar.getInstance();
      c.setTimeInMillis(now);
      c.set(Calendar.SECOND, 0);
      c.set(Calendar.MILLISECOND, 0);
      c.set(Calendar.HOUR_OF_DAY, h);
      c.set(Calendar.MINUTE, m);
      long margin = now + 20000;
      if ("daily".equals(rep)) {
        if (c.getTimeInMillis() <= margin) c.add(Calendar.DAY_OF_MONTH, 1);
        return c.getTimeInMillis();
      }
      if ("monthly".equals(rep)) {
        int day = Math.max(1, Math.min(28, r.optInt("day", 1)));
        c.set(Calendar.DAY_OF_MONTH, day);
        if (c.getTimeInMillis() <= margin) c.add(Calendar.MONTH, 1);
        return c.getTimeInMillis();
      }
      String[] d = r.optString("date", "").split("-");
      if (d.length != 3) return -1;
      c.set(Integer.parseInt(d[0]), Integer.parseInt(d[1]) - 1, Integer.parseInt(d[2]), h, m, 0);
      return c.getTimeInMillis() <= margin ? -1 : c.getTimeInMillis();
    } catch (Exception e) {
      return -1;
    }
  }

  static void scheduleAll(Context c) {
    SharedPreferences p = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
    if (am == null) return;
    // Cancel what was scheduled before.
    try {
      JSONArray old = new JSONArray(p.getString("codes", "[]"));
      for (int i = 0; i < old.length(); i++) {
        PendingIntent pi = PendingIntent.getBroadcast(c, old.getInt(i), new Intent(c, ReminderReceiver.class),
            PendingIntent.FLAG_NO_CREATE | PendingIntent.FLAG_IMMUTABLE);
        if (pi != null) { am.cancel(pi); pi.cancel(); }
      }
    } catch (Exception ignored) {}
    JSONArray codes = new JSONArray();
    try {
      JSONArray list = new JSONArray(p.getString("rem", "[]"));
      long now = System.currentTimeMillis();
      for (int i = 0; i < list.length(); i++) {
        JSONObject r = list.getJSONObject(i);
        long at = nextAt(r, now);
        if (at < 0) continue;
        int code = 7000 + i;
        Intent it = new Intent(c, ReminderReceiver.class);
        it.putExtra("msg", r.optString("msg", r.optString("text", "Reminder")));
        it.putExtra("text", r.optString("text", ""));
        it.putExtra("kind", r.optString("kind", "other"));
        PendingIntent pi = PendingIntent.getBroadcast(c, code, it,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        try {
          if (exact) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
          else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (SecurityException se) {
          am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
        codes.put(code);
      }
    } catch (Exception ignored) {}
    p.edit().putString("codes", codes.toString()).apply();
  }

  static void channel(Context c) {
    if (Build.VERSION.SDK_INT < 26) return;
    NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
    if (nm == null || nm.getNotificationChannel(CHANNEL) != null) return;
    NotificationChannel ch = new NotificationChannel(CHANNEL, "Chitti reminders", NotificationManager.IMPORTANCE_HIGH);
    ch.setDescription("Medicines, bills and other reminders from Chitti");
    ch.enableVibration(true);
    ch.setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
        new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
    nm.createNotificationChannel(ch);
  }
}
